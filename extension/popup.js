const $ = id => document.getElementById(id);
let projects = [];
const saved = await chrome.storage.local.get(['server', 'token', 'projectId', 'fullPage']);
if (saved.server) $('server').value = saved.server;
if (saved.token) $('token').value = saved.token;
if (typeof saved.fullPage === 'boolean') $('fullPage').checked = saved.fullPage;

const status = value => {
  $('status').textContent = value;
};
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function serverUrl() {
  const url = new URL($('server').value);
  if (
    url.protocol !== 'http:' ||
    !['127.0.0.1', 'localhost'].includes(url.hostname) ||
    url.port !== '4318' ||
    url.username ||
    url.password
  ) {
    throw new Error('기본 확장은 http://127.0.0.1:4318 또는 http://localhost:4318에 연결합니다.');
  }
  return url.origin;
}

async function request(route, data) {
  const response = await fetch(serverUrl() + route, {
    method: data ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${$('token').value}`,
      ...(data ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(data ? { body: JSON.stringify(data) } : {}),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Studio 연결 실패');
  return result;
}

async function loadImage(dataUrl) {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return createImageBitmap(blob);
}

async function captureFullPage(tab, doc) {
  const dpr = Number(doc.devicePixelRatio) > 0 ? Number(doc.devicePixelRatio) : 1;
  const vpWidth = Math.max(1, Math.round(doc.viewportWidth));
  const vpHeight = Math.max(1, Math.round(doc.viewportHeight));
  const maxHeightByPixels = Math.floor(44000000 / Math.max(1, Math.round(vpWidth * dpr) * dpr));
  const targetHeight = Math.min(Math.round(doc.height), 12000, maxHeightByPixels);

  if (targetHeight <= vpHeight + 2) {
    const screenshot = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
    return {
      screenshot,
      screenshotBounds: {
        x: doc.scrollX || 0,
        y: doc.scrollY || 0,
        width: doc.viewportWidth,
        height: doc.viewportHeight,
      },
    };
  }

  const origX = doc.scrollX || 0;
  const origY = doc.scrollY || 0;
  const positions = [];
  for (let y = 0; y < targetHeight; y += vpHeight) {
    const clamped = Math.min(y, Math.max(0, targetHeight - vpHeight));
    if (!positions.length || positions[positions.length - 1] !== clamped) {
      positions.push(clamped);
    }
    if (clamped + vpHeight >= targetHeight) break;
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(vpWidth * dpr);
  canvas.height = Math.round(targetHeight * dpr);
  const ctx = canvas.getContext('2d');

  // Prepare page for deterministic scroll stitching.
  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => {
      if (!document.getElementById('__audit-scroll-freeze')) {
        const style = document.createElement('style');
        style.id = '__audit-scroll-freeze';
        style.textContent = 'html, body { scroll-behavior: auto !important; }';
        document.head.appendChild(style);
      }
      window.__auditHiddenSticky = [];
    },
  });

  try {
    for (let i = 0; i < positions.length; i += 1) {
      const targetY = positions[i];
      status(`전체 페이지 캡처 중… (${i + 1}/${positions.length})`);

      const [{ result: actualY }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: (y, hideSticky) => {
          if (hideSticky && window.__auditHiddenSticky && !window.__auditHiddenSticky.length) {
            for (const el of document.querySelectorAll('*')) {
              const pos = getComputedStyle(el).position;
              if (pos === 'fixed' || pos === 'sticky') {
                window.__auditHiddenSticky.push([el, el.style.visibility]);
                el.style.visibility = 'hidden';
              }
            }
          }
          window.scrollTo(0, y);
          return window.scrollY;
        },
        args: [targetY, i > 0],
      });

      // Space captures to stay within Chrome's MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND limit.
      await sleep(i === 0 ? 150 : 560);
      const sliceUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
      const bitmap = await loadImage(sliceUrl);
      const drawY = Math.round((Number.isFinite(actualY) ? actualY : targetY) * dpr);
      const drawH = Math.round(vpHeight * dpr);
      ctx.drawImage(bitmap, 0, drawY, canvas.width, drawH);
      bitmap.close();
    }
  } finally {
    await chrome.scripting
      .executeScript({
        target: { tabId: tab.id },
        func: (x, y) => {
          if (Array.isArray(window.__auditHiddenSticky)) {
            for (const [el, prev] of window.__auditHiddenSticky) {
              el.style.visibility = prev;
            }
            delete window.__auditHiddenSticky;
          }
          document.getElementById('__audit-scroll-freeze')?.remove();
          window.scrollTo(x, y);
        },
        args: [origX, origY],
      })
      .catch(() => {});
  }

  return {
    screenshot: canvas.toDataURL('image/png'),
    screenshotBounds: {
      x: 0,
      y: 0,
      width: vpWidth,
      height: targetHeight,
    },
  };
}

async function connect() {
  try {
    status('로컬 Studio 연결 중…');
    projects = (await request('/api/bridge/projects')).projects;
    $('project').replaceChildren(
      ...projects.map(project => new Option(project.name, project.id))
    );
    if (projects.some(project => project.id === saved.projectId)) {
      $('project').value = saved.projectId;
    }
    await chrome.storage.local.set({ server: serverUrl(), token: $('token').value });
    status(
      projects.length
        ? '연결됨. 대상 탭에서 현재 화면을 수집하세요.'
        : 'Studio에서 프로젝트를 먼저 등록하세요.'
    );
  } catch (error) {
    status(error.message);
  }
}

$('connect').addEventListener('click', connect);
$('form').addEventListener('submit', async event => {
  event.preventDefault();
  $('capture').disabled = true;
  try {
    const project = projects.find(project => project.id === $('project').value);
    if (!project) throw new Error('프로젝트를 먼저 선택하세요.');
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || new URL(tab.url).origin !== new URL(project.baseUrl).origin) {
      throw new Error('등록한 프로젝트 URL과 같은 출처의 탭에서 실행하세요.');
    }
    const fullPage = $('fullPage').checked;
    status('DOM·레이아웃·접근성 측정 중…');
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['inspect.generated.js', 'vendor/axe.min.js'],
    });
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: async tokens => {
        const snapshot = globalThis.__auditInspectDom({ tokenRules: tokens });
        let axe;
        try {
          axe = await globalThis.__auditInspectAccessibility();
        } catch (error) {
          axe = { error: error.message };
        }
        return { snapshot, axe };
      },
      args: [project.tokens],
    });

    const capturedImage = fullPage
      ? await captureFullPage(tab, result.snapshot.document)
      : {
          screenshot: await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' }),
          screenshotBounds: {
            x: result.snapshot.document.scrollX || 0,
            y: result.snapshot.document.scrollY || 0,
            width: result.snapshot.document.viewportWidth,
            height: result.snapshot.document.viewportHeight,
          },
        };

    status('Studio로 수집 데이터 전송 중…');
    const capture = await request('/api/bridge/capture', {
      projectId: project.id,
      policyKey: project.policyKey,
      ...result,
      screenshot: capturedImage.screenshot,
      screenshotBounds: capturedImage.screenshotBounds,
      stateLabel: $('state').value,
    });
    await chrome.storage.local.set({ projectId: project.id, fullPage });
    status(`수집 완료 · ${capture.verdict}\nStudio에서 화면 분해·레드라인을 확인하세요.`);
  } catch (error) {
    status(error.message);
  } finally {
    $('capture').disabled = false;
  }
});

if (saved.token) await connect();

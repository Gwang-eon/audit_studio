import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { inspectDom } from './inspect-dom.mjs';
import { sameOriginUrl } from './project.mjs';

function isWslEnvironment() {
  if (process.platform !== 'linux') return false;
  if (process.env.WSL_DISTRO_NAME || process.env.WSL_INTEROP) return true;
  try {
    return /microsoft/i.test(readFileSync('/proc/version', 'utf8'));
  } catch {
    return false;
  }
}

async function isFile(filePath) {
  try {
    return (await stat(filePath)).isFile();
  } catch {
    return false;
  }
}

async function findWslWindowsBrowser() {
  if (process.env.AUDIT_STUDIO_BROWSER_PATH && (await isFile(process.env.AUDIT_STUDIO_BROWSER_PATH))) {
    return process.env.AUDIT_STUDIO_BROWSER_PATH;
  }

  let users = [];
  try {
    const entries = await readdir('/mnt/c/Users', { withFileTypes: true });
    users = entries
      .filter(e => e.isDirectory() && !['Public', 'Default', 'Default User', 'All Users'].includes(e.name))
      .map(e => e.name);
  } catch {}

  // 1. Prefer Windows C: Playwright Chromium cache (newest revision first).
  for (const user of users) {
    const pwRoot = `/mnt/c/Users/${user}/AppData/Local/ms-playwright`;
    try {
      const dirs = (await readdir(pwRoot, { withFileTypes: true }))
        .filter(e => e.isDirectory() && /^chromium-\d+$/.test(e.name))
        .map(e => e.name)
        .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
      for (const dir of dirs) {
        for (const sub of ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe']) {
          const candidate = path.join(pwRoot, dir, sub);
          if (await isFile(candidate)) return candidate;
        }
      }
    } catch {}
  }

  // 2. Fall back to Windows Chrome / Edge on C:.
  const fallbacks = [
    '/mnt/c/Program Files/Google/Chrome/Application/chrome.exe',
    '/mnt/c/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    ...users.map(u => `/mnt/c/Users/${u}/AppData/Local/Google/Chrome/Application/chrome.exe`),
    '/mnt/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/mnt/c/Program Files/Microsoft/Edge/Application/msedge.exe',
  ];
  for (const candidate of fallbacks) {
    if (await isFile(candidate)) return candidate;
  }
  return null;
}

function toWindowsPath(mntPath) {
  const match = mntPath.match(/^\/mnt\/([a-zA-Z])\/(.*)$/);
  if (!match) return mntPath;
  return `${match[1].toUpperCase()}:\\${match[2].replace(/\//g, '\\')}`;
}

async function launchWslWindowsBrowser(chromium, headed) {
  const winExe = await findWslWindowsBrowser();
  if (!winExe) {
    throw new Error(
      'WSL 환경에서는 GPU 보호를 위해 리눅스 Chrome 대신 Windows C: 드라이브의 Playwright/Chrome을 사용합니다. Windows에서 Chrome 또는 `npx playwright install chromium`을 설치하거나 AUDIT_STUDIO_BROWSER_PATH를 지정하세요.'
    );
  }

  const userMatch = winExe.match(/^\/mnt\/c\/Users\/([^/]+)\//);
  const profileBase = userMatch
    ? `/mnt/c/Users/${userMatch[1]}/AppData/Local/Temp`
    : '/mnt/c/Windows/Temp';
  const profileDirMnt = path.join(profileBase, `audit-studio-cdp-${randomUUID().slice(0, 8)}`);
  await mkdir(profileDirMnt, { recursive: true });
  const profileDirWin = toWindowsPath(profileDirMnt);

  const args = [
    '--remote-debugging-port=0',
    '--remote-debugging-address=127.0.0.1',
    '--host-resolver-rules=MAP localhost 127.0.0.1',
    `--user-data-dir=${profileDirWin}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    ...(headed ? [] : ['--headless=new']),
  ];
  const child = spawn(winExe, args, { stdio: ['ignore', 'ignore', 'pipe'] });

  let wsUrl = '';
  child.stderr.on('data', chunk => {
    if (wsUrl) return;
    const match = chunk.toString('utf8').match(/DevTools listening on (ws:\/\/[^\s]+)/);
    if (match) wsUrl = match[1];
  });

  for (let i = 0; i < 60 && !wsUrl; i += 1) {
    if (child.exitCode !== null) break;
    try {
      const activePort = (await readFile(path.join(profileDirMnt, 'DevToolsActivePort'), 'utf8'))
        .trim()
        .split(/\r?\n/);
      if (activePort.length >= 2 && /^\d+$/.test(activePort[0])) {
        wsUrl = `ws://127.0.0.1:${activePort[0]}${activePort[1]}`;
        break;
      }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 150));
  }

  if (!wsUrl) {
    try {
      child.kill();
    } catch {}
    await rm(profileDirMnt, { recursive: true, force: true }).catch(() => {});
    throw new Error(
      `Windows 브라우저(${winExe}) CDP 시작에 실패했습니다. WSL mirrored 네트워크 또는 방화벽 설정을 확인하세요.`
    );
  }

  const browser = await chromium.connectOverCDP(wsUrl);
  const cleanup = async () => {
    try {
      const cdp = await browser.newBrowserCDPSession();
      await cdp.send('Browser.close').catch(() => {});
    } catch {}
    await browser.close().catch(() => {});
    try {
      child.kill();
    } catch {}
    await rm(profileDirMnt, { recursive: true, force: true }).catch(() => {});
  };
  return { browser, cleanup };
}

const require = createRequire(import.meta.url);

export async function inspectAccessibility() {
  const result = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21aa','wcag22aa'] } });
  return {
    violations: result.violations.map(item => ({ id: item.id, help: item.help, description: item.description, impact: item.impact, helpUrl: item.helpUrl, nodes: item.nodes.slice(0, 100).map(node => {
      let rect = null;
      try {
        const el = document.querySelector(node.target.join(' '));
        if (el) { const r = el.getBoundingClientRect(); rect = { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height }; }
      } catch {}
      return { target: node.target, failureSummary: node.failureSummary, rect };
    }) })),
    passes: result.passes.map(({ id, help }) => ({ id, help })),
    incomplete: result.incomplete.map(({ id, help }) => ({ id, help }))
  };
}

const dangerous = /logout|log-out|signout|sign-out|delete|destroy|remove|terminate|unsubscribe|삭제|탈퇴|로그아웃|결제|구매|저장|해지/i;
export function canDiscover(url) {
  return !dangerous.test(new URL(url).pathname);
}

export class BrowserAdapter {
  constructor({ sessionsDir = '' } = {}) {
    this.sessions = new Map();
    this.sessionsDir = sessionsDir;
  }

  sessionFile(projectId) {
    if (!this.sessionsDir || !/^[\w-]+$/.test(String(projectId || ''))) return null;
    return path.join(this.sessionsDir, `${projectId}.json`);
  }

  authFile(projectId) {
    if (!this.sessionsDir || !/^[\w-]+$/.test(String(projectId || ''))) return null;
    return path.join(this.sessionsDir, `${projectId}.auth.json`);
  }

  async hasSavedSession(projectId) {
    const file = this.sessionFile(projectId);
    if (!file) return false;
    try {
      const info = await stat(file);
      return info.isFile();
    } catch {
      return false;
    }
  }

  async loadAuthHeaders(projectId) {
    const file = this.authFile(projectId);
    if (!file) return {};
    try {
      const raw = JSON.parse(await readFile(file, 'utf8'));
      const headers = {};
      if (typeof raw.authorization === 'string' && raw.authorization.trim()) {
        headers.Authorization = raw.authorization.trim();
      }
      if (typeof raw.cookie === 'string' && raw.cookie.trim()) {
        headers.Cookie = raw.cookie.trim();
      }
      if (
        typeof raw.customHeaderName === 'string' &&
        /^[A-Za-z0-9-]+$/.test(raw.customHeaderName.trim()) &&
        typeof raw.customHeaderValue === 'string' &&
        raw.customHeaderValue.trim()
      ) {
        headers[raw.customHeaderName.trim()] = raw.customHeaderValue.trim();
      }
      return headers;
    } catch {
      return {};
    }
  }

  async saveAuthHeaders(projectId, input = {}) {
    const file = this.authFile(projectId);
    if (!file) throw new Error('인증 헤더 저장 경로를 확인할 수 없습니다.');
    const authorization = String(input.authorization || '').trim().slice(0, 4000);
    const cookie = String(input.cookie || '').trim().slice(0, 8000);
    const customHeaderName = String(input.customHeaderName || '').trim().slice(0, 100);
    const customHeaderValue = String(input.customHeaderValue || '').trim().slice(0, 4000);
    if (customHeaderName && !/^[A-Za-z0-9-]+$/.test(customHeaderName)) {
      throw new Error('커스텀 헤더 이름은 영문자·숫자·하이픈만 사용할 수 있습니다.');
    }
    if (!authorization && !cookie && !(customHeaderName && customHeaderValue)) {
      await rm(file, { force: true }).catch(() => {});
      return { saved: false, hasAuthHeaders: false };
    }
    await mkdir(this.sessionsDir, { recursive: true, mode: 0o700 });
    await writeFile(
      file,
      JSON.stringify({ authorization, cookie, customHeaderName, customHeaderValue }, null, 2),
      { mode: 0o600 }
    );
    // Reset cached session so the next capture uses the new headers immediately.
    const existing = this.sessions.get(projectId);
    if (existing) {
      await (existing.cleanup ? existing.cleanup() : existing.browser.close()).catch(() => {});
      this.sessions.delete(projectId);
    }
    return { saved: true, hasAuthHeaders: true };
  }

  async saveSession(project) {
    const existing = this.sessions.get(project.id);
    if (!existing || existing.page.isClosed()) {
      throw new Error('활성 로그인 브라우저가 없습니다. 먼저 "로그인 브라우저 열기"에서 로그인한 뒤 저장하세요.');
    }
    const file = this.sessionFile(project.id);
    if (!file) throw new Error('세션 저장 경로를 확인할 수 없습니다.');
    await mkdir(this.sessionsDir, { recursive: true, mode: 0o700 });
    const state = await existing.context.storageState();
    await writeFile(file, JSON.stringify(state, null, 2), { mode: 0o600 });
    return { saved: true, message: '로그인 세션을 로컬에 안전하게 저장했습니다. 다음 실행에서도 유지됩니다.' };
  }

  async clearSession(projectId) {
    const existing = this.sessions.get(projectId);
    if (existing) {
      await (existing.cleanup ? existing.cleanup() : existing.browser.close()).catch(() => {});
      this.sessions.delete(projectId);
    }
    const file = this.sessionFile(projectId);
    if (file) await rm(file, { force: true }).catch(() => {});
    const authPath = this.authFile(projectId);
    if (authPath) await rm(authPath, { force: true }).catch(() => {});
    return { cleared: true, message: '저장된 로그인 세션과 인증 헤더를 삭제했습니다.' };
  }

  async session(project, headed = false) {
    const existing = this.sessions.get(project.id);
    if (existing && !existing.page.isClosed() && (!headed || existing.headed)) return existing;
    if (existing) {
      await (existing.cleanup ? existing.cleanup() : existing.browser.close()).catch(() => {});
    }
    let chromium;
    try { ({ chromium } = await import('playwright')); }
    catch { throw new Error('Playwright는 선택 기능입니다. npm install playwright 후 npm run browser:install을 실행하거나 브라우저 확장으로 수집하세요.'); }
    let browser;
    let cleanup = null;
    if (isWslEnvironment() && process.env.AUDIT_STUDIO_ALLOW_WSL_LINUX_BROWSER !== '1') {
      ({ browser, cleanup } = await launchWslWindowsBrowser(chromium, headed));
    } else {
      try {
        const launchOpts = {
          headless: !headed,
          ...(process.env.AUDIT_STUDIO_BROWSER_PATH
            ? { executablePath: process.env.AUDIT_STUDIO_BROWSER_PATH }
            : {}),
        };
        browser = await chromium.launch(launchOpts);
      } catch (error) {
        const detail = String(error?.message || '').split('\n')[0];
        throw new Error(
          `측정용 브라우저를 실행하지 못했습니다 (${detail}). npm run browser:install로 설치하거나 브라우저 확장을 사용하세요.`
        );
      }
    }
    const savedStatePath = (await this.hasSavedSession(project.id)) ? this.sessionFile(project.id) : null;
    const extraHTTPHeaders = await this.loadAuthHeaders(project.id);
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      reducedMotion: 'reduce',
      ...(savedStatePath ? { storageState: savedStatePath } : {}),
      ...(Object.keys(extraHTTPHeaders).length ? { extraHTTPHeaders } : {}),
    });
    if (!headed) {
      await context.route('**/*', async route => {
        const request = route.request();
        if (request.isNavigationRequest() && request.frame() === session.page?.mainFrame() && new URL(request.url()).origin !== new URL(project.baseUrl).origin) return route.abort('blockedbyclient');
        return route.continue();
      });
    }
    const page = await context.newPage();
    const session = { browser, context, page, headed, cleanup };
    page.on('dialog', dialog => dialog.dismiss());
    this.sessions.set(project.id, session);
    return session;
  }

  async navigate(project, url, viewport, steps = []) {
    const { page } = await this.session(project);
    await page.setViewportSize(viewport);
    const response = await page.goto(sameOriginUrl(url, project.baseUrl), { waitUntil: 'domcontentloaded', timeout: 20000 });
    sameOriginUrl(page.url(), project.baseUrl);
    if (response && response.status() >= 400) throw new Error(`대상 서버가 HTTP ${response.status()}를 반환했습니다.`);
    // Best-effort SPA stabilization: wait briefly for network idle without failing on SSE/WebSocket apps.
    await page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {});
    const readySelector = project.captureOptions?.readySelector;
    if (typeof readySelector === 'string' && readySelector.trim()) {
      await page.waitForSelector(readySelector.trim(), { state: 'visible', timeout: 8000 }).catch(() => {});
    }
    await page.evaluate(() => Promise.race([document.fonts.ready, new Promise(resolve => setTimeout(resolve, 2000))]));
    for (const step of steps) {
      const element = page.locator(step.selector);
      const safe = await element.evaluate(el => {
        const label = (el.textContent || '') + (el.getAttribute('aria-label') || '');
        const danger = /logout|signout|delete|remove|terminate|submit|삭제|탈퇴|로그아웃|결제|구매|저장|해지/i;
        return !danger.test(label) && !el.matches('button[type="submit"],input,a') && (el.matches('[role="tab"],button[aria-expanded]') || Boolean(el.closest('nav,[role="navigation"],aside')));
      });
      if (!safe) throw new Error('이 동작은 자동 탐색 대상이 아닙니다. 브라우저에서 직접 조작한 뒤 확장으로 수집하세요.');
      await element.click();
      await page.waitForTimeout(200);
      sameOriginUrl(page.url(), project.baseUrl);
    }
    const settleMs = Math.min(5000, Math.max(0, Number(project.captureOptions?.settleMs ?? 350)));
    if (settleMs > 0) await page.waitForTimeout(settleMs);
    return page;
  }

  async capturePage(project, page, requestedUrl, preview) {
    // Prevent infinite Droste mirror nesting when Audit Studio captures itself.
    await page.evaluate(() => {
      const shell = document.querySelector('.audit-shell');
      if (!shell) return;
      for (const frame of shell.querySelectorAll('.capture-frame')) {
        frame.innerHTML =
          '<div style="display:grid;place-items:center;min-height:360px;padding:32px;background:#10131a;color:#93a1b7;font-size:13px;text-align:center;">자기 자신(Audit Studio) 캡처 시 무한 중첩 방지를 위해 내부 미리보기 이미지를 생략했습니다.</div>';
      }
    });
    if (preview) {
      // Only styles generated from registered token rules are accepted by the server.
      await page.addStyleTag({ content: `${preview.selector} { ${preview.property}: ${preview.value} !important; }` });
    }
    const snapshot = await page.evaluate(inspectDom, { tokenRules: project.tokens });
    let axe;
    try {
      await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
      axe = await page.evaluate(inspectAccessibility);
    } catch (error) { axe = { error: error.message }; }
    const height = Math.min(12000, snapshot.document.height);
    const width = Math.min(4000, snapshot.document.width);
    const screenshot = await page.screenshot({ type: 'png', fullPage: true, clip: { x: 0, y: 0, width, height }, animations: 'disabled', timeout: 20000 });
    const reqPath = requestedUrl ? new URL(requestedUrl).pathname : '';
    const landedPath = new URL(snapshot.url).pathname;
    const authPattern = /\/(login|signin|sign-in|auth|sso|oauth)(\/|$)/i;
    const authRedirected =
      Boolean(reqPath) &&
      reqPath !== landedPath &&
      !authPattern.test(reqPath) &&
      authPattern.test(landedPath);
    return {
      snapshot,
      axe,
      screenshot,
      screenshotBounds: { x: 0, y: 0, width, height },
      captureTruncated: snapshot.document.height > height || snapshot.document.width > width,
      authRedirected,
      landedUrl: snapshot.url,
    };
  }

  async capture(project, screen, viewport, preview) {
    const page = await this.navigate(project, screen.url, viewport, screen.steps);
    return this.capturePage(project, page, screen.url, preview);
  }

  async captureCurrentLoginPage(project, viewport = { width: 1440, height: 1000 }) {
    const existing = this.sessions.get(project.id);
    if (!existing || existing.page.isClosed()) {
      throw new Error('열려 있는 로그인 브라우저가 없습니다. 먼저 "로그인 브라우저 열기"에서 로그인하세요.');
    }
    sameOriginUrl(existing.page.url(), project.baseUrl);
    await this.saveSession(project).catch(() => {});
    await existing.page.setViewportSize(viewport);
    await existing.page.waitForTimeout(250);
    return this.capturePage(project, existing.page, existing.page.url());
  }

  async discover(project, { maxPages = 12, depth = 2 }, progress) {
    const queue = [{ url: project.baseUrl, depth: 0 }];
    const visited = new Set();
    const screens = [];
    const errors = [];
    while (queue.length && visited.size < maxPages) {
      const current = queue.shift();
      if (visited.has(current.url) || !canDiscover(current.url)) continue;
      visited.add(current.url);
      progress(`화면 탐색 ${visited.size}/${maxPages}: ${new URL(current.url).pathname}`);
      try {
        const page = await this.navigate(project, current.url, { width: 1440, height: 1000 });
        const snapshot = await page.evaluate(inspectDom, {});
        screens.push({ url: snapshot.url, name: snapshot.title || new URL(snapshot.url).pathname, links: snapshot.links, actions: snapshot.actions });
        if (current.depth < depth) {
          for (const link of snapshot.links.filter(item => item.group === 'navigation')) {
            const url = sameOriginUrl(link.url, project.baseUrl);
            if (queue.length < 100 && !visited.has(url) && canDiscover(url)) queue.push({ url, depth: current.depth + 1 });
          }
        }
      } catch (error) { errors.push({ url: current.url, error: error.message }); }
    }
    if (!screens.length && errors.length) throw new Error(errors[0].error);
    return { screens, errors, limited: queue.length > 0 };
  }

  async login(project, { onSessionSaved } = {}) {
    const { page } = await this.session(project, true);
    const targetOrigin = new URL(project.baseUrl).origin;
    let saveTimer = null;
    const autoSave = () => {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(async () => {
        try {
          if (page.isClosed()) return;
          if (new URL(page.url()).origin !== targetOrigin) return;
          await this.saveSession(project);
          onSessionSaved?.();
        } catch {}
      }, 800);
    };
    page.on('framenavigated', frame => {
      if (frame === page.mainFrame()) autoSave();
    });
    await page.goto(project.loginUrl || project.baseUrl, { waitUntil: 'domcontentloaded', timeout: 20000 });
    return { message: '열린 브라우저에서 로그인하세요. 로그인 후 이동하면 인증 세션이 자동으로 로컬에 저장됩니다.' };
  }

  async close() {
    await Promise.allSettled(
      [...this.sessions.values()].map(session =>
        session.cleanup ? session.cleanup() : session.browser.close()
      )
    );
    this.sessions.clear();
  }
}

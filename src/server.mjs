import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readFile, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { Store, runVerdict } from './store.mjs';
import { sameOriginUrl, readSkill } from './project.mjs';
import { validateSnapshot, evaluateTokens, validatePng } from './capture-validation.mjs';
import { BrowserAdapter } from './browser.mjs';
import { buildAudit, withComparison } from './audit.mjs';
import { evaluateScreenPattern } from './pattern-matcher.mjs';
import {
  SCREEN_PATTERNS,
  SCREEN_PATTERN_GROUPS,
  VERIFICATION_TEMPLATES,
} from './templates.mjs';
import {
  MIME,
  errorWithStatus,
  isAuthorized,
  policyKey,
  readJsonBody,
  sendJson,
} from './routes/http-utils.mjs';
import { handleBridgeRoute } from './routes/bridge.mjs';
import { handleProfilesRoute, resolveEffectivePolicy } from './routes/profiles.mjs';
import { handleProjectsRoute } from './routes/projects.mjs';
import { handleRunsRoute } from './routes/runs.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function addScreen(project, input) {
  const url = sameOriginUrl(input.url, project.baseUrl);
  const steps = input.steps || [];
  if (
    !Array.isArray(steps) ||
    steps.length > 8 ||
    steps.some(step => typeof step.selector !== 'string' || step.selector.length > 500)
  ) {
    throw errorWithStatus('화면 상태 동작을 확인하세요.');
  }
  let screen = project.screens.find(
    item =>
      item.url === url &&
      item.stateLabel === (input.stateLabel || '') &&
      JSON.stringify(item.steps || []) === JSON.stringify(steps)
  );
  if (!screen) {
    screen = {
      id: randomUUID(),
      name: String(input.name || new URL(url).pathname).slice(0, 150),
      url,
      stateLabel: String(input.stateLabel || '').slice(0, 100),
      patternId: String(input.patternId || '').slice(0, 40),
      steps,
      status: 'not-tested',
      lastRunId: null,
    };
    project.screens.push(screen);
  }
  return screen;
}

export async function createApp({
  dataDir = process.env.AUDIT_STUDIO_DATA || path.join(ROOT, '.audit-studio'),
  dev = false,
  browser = new BrowserAdapter({ sessionsDir: path.join(dataDir, 'sessions') }),
  deploymentProfile = process.env.AUDIT_STUDIO_PROFILE || 'local',
} = {}) {
  if (deploymentProfile !== 'local') {
    throw new Error('공유 서버 배포는 아직 지원하지 않습니다. 로컬 profile만 실행할 수 있습니다.');
  }

  const store = await new Store(dataDir).init();
  if (!store.data.token) store.data.token = randomUUID() + randomUUID();
  if (!store.data.skills.some(item => item.source === 'builtin')) {
    const loaded = await readSkill({
      directory: path.join(ROOT, 'skills/ui-ux-redline-audit'),
      name: 'ui-ux-redline-audit',
      role: 'ux-audit',
    });
    store.data.skills.push({
      ...loaded,
      id: 'builtin-ui-ux',
      source: 'builtin',
      description: '실측·디자인 시스템·수동 검증 근거로 개선하는 기본 스킬',
    });
  }
  await store.save();

  const jobs = new Map();
  const projectJobs = new Map();
  const sseClients = new Set();

  function broadcastEvent(type, payload = {}) {
    if (!sseClients.size) return;
    const frame = `event: ${type}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of sseClients) {
      try {
        client.write(frame);
      } catch {
        sseClients.delete(client);
      }
    }
  }

  let vite;
  if (dev) {
    const { createServer } = await import('vite');
    vite = await createServer({
      root: path.join(ROOT, 'web'),
      server: { middlewareMode: true },
      appType: 'spa',
    });
  }

  function runJob(project, operation) {
    if (projectJobs.has(project.id)) {
      throw errorWithStatus('이 프로젝트의 작업이 진행 중입니다.', 409);
    }
    const record = {
      id: randomUUID(),
      projectId: project.id,
      status: 'running',
      message: '작업 시작',
      startedAt: new Date().toISOString(),
    };
    jobs.set(record.id, record);
    projectJobs.set(project.id, record.id);

    Promise.resolve()
      .then(() =>
        operation(message => {
          record.message = message;
        })
      )
      .then(result => {
        record.result = result;
        record.status = 'complete';
        record.message = '완료';
      })
      .catch(error => {
        record.status = 'error';
        record.error = error.message;
        record.message = error.message;
      })
      .finally(() => {
        projectJobs.delete(project.id);
        record.finishedAt = new Date().toISOString();
        if (jobs.size > 100) {
          for (const [id, old] of jobs) {
            if (old.status !== 'running') {
              jobs.delete(id);
              break;
            }
          }
        }
      });

    return record;
  }

  async function saveCapture(project, screen, capture, adapter, extra = {}) {
    sameOriginUrl(capture.snapshot.url, project.baseUrl);
    const effective = resolveEffectivePolicy(project, store.data.profiles);
    const capturedPolicyKey = policyKey(project, effective);
    const projectConfig = structuredClone({
      profileMode: effective.profileMode,
      profileId: effective.profileId,
      tokens: effective.tokens,
      skillIds: project.skillIds,
      libraries: project.libraries.map(lib => ({ name: lib.name, version: lib.version })),
    });

    validateSnapshot(capture.snapshot);
    for (const link of capture.snapshot.links) sameOriginUrl(link.url, project.baseUrl);
    capture.snapshot = {
      ...capture.snapshot,
      tokens: evaluateTokens(
        projectConfig.tokens,
        capture.snapshot.tokens,
        capture.snapshot.elements
      ),
    };

    const imageEvidence = await validatePng(
      capture.screenshot,
      capture.screenshotBounds,
      capture.snapshot.document.devicePixelRatio ?? 1
    );
    if (policyKey(project, resolveEffectivePolicy(project, store.data.profiles)) !== capturedPolicyKey) {
      throw errorWithStatus('수집 중 검수 기준이 변경되었습니다. 다시 수집하세요.', 409);
    }

    if (typeof screen === 'function') screen = screen();
    const id = randomUUID();
    await writeFile(path.join(store.dir, 'captures', `${id}.png`), capture.screenshot, {
      mode: 0o600,
    });

    const stateKey = JSON.stringify({
      label: screen.stateLabel,
      adapter,
      steps: screen.steps,
      tabs: capture.snapshot.actions
        .filter(action => action.selected === 'true' || action.expanded === 'true')
        .map(action => action.selector)
        .sort(),
      preview: extra.previewOf || null,
    });

    const patternMatch = evaluateScreenPattern(
      capture.snapshot,
      screen.patternId || '',
      project.patternOverrides || {}
    );

    const run = buildAudit(capture.snapshot, capture.axe, {
      id,
      projectId: project.id,
      screenId: screen.id,
      profileMode: effective.profileMode,
      profileId: effective.profileId,
      screenPatternId: screen.patternId || '',
      patternMatch,
      viewport: {
        width: capture.snapshot.document.viewportWidth,
        height: capture.snapshot.document.viewportHeight,
      },
      stateKey,
      policyKey: capturedPolicyKey,
      projectConfig,
      allowlist: project.allowlist || [],
      adapter,
      screenshot: `/captures/${id}.png`,
      screenshotBounds: capture.screenshotBounds,
      imageEvidence,
      captureTruncated: capture.captureTruncated || false,
      authRedirected: Boolean(capture.authRedirected),
      ...extra,
    });
    if (capture.authRedirected) {
      run.checks.unshift({
        id: 'auth-redirect',
        name: '로그인 페이지 리다이렉트 감지',
        status: 'review',
        source: 'measurement',
        note: `요청한 화면(${screen.url}) 대신 로그인 페이지(${capture.landedUrl})가 열렸습니다. 사이드바의 "인증 · 로그인"에서 먼저 로그인하세요.`,
      });
      run.verdict = runVerdict(run);
    }

    const previous = [...store.data.runs]
      .reverse()
      .find(
        item =>
          item.screenId === screen.id &&
          !item.previewOf &&
          item.stateKey === run.stateKey &&
          item.viewport.width === run.viewport.width &&
          item.viewport.height === run.viewport.height &&
          item.policyKey === run.policyKey
      );
    withComparison(run, previous);
    store.data.runs.push(run);

    if (!extra.previewOf) {
      screen.lastRunId = run.id;
      screen.status = run.verdict;
    }
    project.connectedAt = new Date().toISOString();
    project.lastAdapter = adapter;
    project.navigation = capture.snapshot.links;
    for (const link of capture.snapshot.links
      .filter(link => link.group === 'navigation')
      .slice(0, 80)) {
      if (!/logout|signout|delete|로그아웃|삭제/i.test(link.url)) {
        addScreen(project, { ...link });
      }
    }

    await store.save(run.id);
    broadcastEvent('capture-received', {
      id: run.id,
      projectId: project.id,
      screenId: screen.id,
      verdict: run.verdict,
      adapter,
    });
    return run;
  }

  const routeContext = {
    store,
    browser,
    projectJobs,
    runJob,
    addScreen,
    saveCapture,
    broadcastEvent,
  };

  const server = http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    const host = req.headers.host || '';
    const origin = req.headers.origin;
    const extensionOrigin =
      origin && /^(?:chrome|edge)-extension:\/\/[a-p]{32}$/.test(origin);
    const allowedOrigin = !origin || origin === `http://${host}` || extensionOrigin;

    try {
      if (!/^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/.test(host) || !allowedOrigin) {
        throw errorWithStatus('허용되지 않은 출처입니다.', 403);
      }

      const url = new URL(req.url, `http://${host}`);

      if (extensionOrigin && url.pathname.startsWith('/api/bridge/')) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        if (req.method === 'OPTIONS') {
          res.writeHead(204);
          res.end();
          return;
        }
      } else if (extensionOrigin) {
        throw errorWithStatus('확장 연결 API만 사용할 수 있습니다.', 403);
      }

      if (
        (req.method !== 'GET' || url.pathname.startsWith('/api/bridge/')) &&
        !isAuthorized(req, store.data.token)
      ) {
        throw errorWithStatus('연결 키가 필요합니다.', 401);
      }

      if (req.method === 'GET' && url.pathname === '/api/events') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
        });
        res.write(': connected\n\n');
        sseClients.add(res);
        const heartbeat = setInterval(() => {
          try {
            res.write(': ping\n\n');
          } catch {
            clearInterval(heartbeat);
            sseClients.delete(res);
          }
        }, 25000);
        heartbeat.unref?.();
        req.on('close', () => {
          clearInterval(heartbeat);
          sseClients.delete(res);
        });
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/state') {
        return sendJson(res, {
          token: store.data.token,
          profiles: store.data.profiles || [],
          projects: store.data.projects,
          skills: store.data.skills,
          runs: store.data.runs.map(({ elements, findings, checks, actions, ...run }) => ({
            ...run,
            findingCount: findings.length,
            verdict: runVerdict({ checks, findings }),
          })),
          adapters: [
            { id: 'extension', label: '브라우저 확장 · 현재 화면 수집' },
            { id: 'playwright', label: 'Playwright · 선택 자동화' },
          ],
          patterns: SCREEN_PATTERNS,
          patternGroups: SCREEN_PATTERN_GROUPS,
          templates: VERIFICATION_TEMPLATES,
        });
      }

      if (req.method === 'GET' && /^\/api\/jobs\/[\w-]+$/.test(url.pathname)) {
        const record = jobs.get(url.pathname.split('/').at(-1));
        if (!record) throw errorWithStatus('작업을 찾을 수 없습니다.', 404);
        return sendJson(res, record);
      }

      if (req.method === 'POST' && url.pathname === '/api/skills') {
        const skill = { id: randomUUID(), ...(await readSkill(await readJsonBody(req))) };
        store.data.skills.push(skill);
        await store.save();
        broadcastEvent('state-changed', { method: 'POST', path: url.pathname });
        return sendJson(res, skill, 201);
      }

      const notifyIfMutated = () => {
        if (req.method !== 'GET' && res.statusCode >= 200 && res.statusCode < 300) {
          broadcastEvent('state-changed', { method: req.method, path: url.pathname });
        }
      };

      if ((await handleBridgeRoute(req, res, url, routeContext)) !== false) {
        notifyIfMutated();
        return;
      }
      if ((await handleProfilesRoute(req, res, url, routeContext)) !== false) {
        notifyIfMutated();
        return;
      }
      if ((await handleProjectsRoute(req, res, url, routeContext)) !== false) {
        notifyIfMutated();
        return;
      }
      if ((await handleRunsRoute(req, res, url, routeContext)) !== false) {
        notifyIfMutated();
        return;
      }

      if (url.pathname.startsWith('/api/')) {
        throw errorWithStatus('API 경로를 찾을 수 없습니다.', 404);
      }
      if (req.method !== 'GET') {
        throw errorWithStatus('허용되지 않은 메서드입니다.', 405);
      }

      let file;
      if (/^\/captures\/[\w-]+\.png$/.test(url.pathname)) {
        file = path.join(store.dir, url.pathname);
      } else if (url.pathname.startsWith('/fixture')) {
        const relative = url.pathname.slice('/fixture'.length) || '/index.html';
        if (
          !['/', '/index.html', '/settings.html', '/empty.html', '/responsive.html'].includes(
            relative
          )
        ) {
          throw errorWithStatus('검증 화면이 없습니다.', 404);
        }
        file = path.join(ROOT, 'tests/fixture', relative === '/' ? 'index.html' : relative);
      } else if (vite) {
        return vite.middlewares(req, res, () => {
          res.writeHead(404);
          res.end();
        });
      } else {
        const relative = decodeURIComponent(url.pathname);
        file = path.resolve(ROOT, 'dist', `.${relative === '/' ? '/index.html' : relative}`);
        if (!file.startsWith(`${path.join(ROOT, 'dist')}${path.sep}`)) {
          throw errorWithStatus('잘못된 파일 경로입니다.', 403);
        }
      }

      try {
        const data = await readFile(file);
        res.writeHead(200, {
          'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
        });
        res.end(data);
      } catch (error) {
        if (error.code === 'ENOENT') {
          throw errorWithStatus(
            '파일이 없습니다. npm run build 후 npm start로 실행하세요.',
            404
          );
        }
        throw error;
      }
    } catch (error) {
      if (!res.headersSent) {
        sendJson(res, { error: error.message }, error.status || 400);
      } else {
        res.end();
      }
    }
  });

  return {
    server,
    store,
    jobs,
    close: async () => {
      for (const client of sseClients) {
        try {
          client.end();
        } catch {}
      }
      sseClients.clear();
      await browser.close();
      await vite?.close();
      await new Promise(resolve => server.close(resolve));
    },
  };
}

if (
  (process.argv[1] &&
    pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) ||
  process.argv[1]?.endsWith('audit-studio.mjs')
) {
  const app = await createApp({ dev: process.argv.includes('--dev') });
  const port = Number(process.env.PORT || 4318);
  app.server.on('error', async error => {
    console.error(
      `Studio 서버 시작 실패: ${error.code || error.message} (127.0.0.1:${port}). 로컬 서버 실행을 허용하는 터미널에서 다시 실행하세요.`
    );
    await app.close();
    process.exitCode = 1;
  });
  app.server.listen(port, '127.0.0.1', () =>
    console.log(`Audit Studio: http://127.0.0.1:${port}`)
  );
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, async () => {
      await app.close();
      process.exit(0);
    });
  }
}

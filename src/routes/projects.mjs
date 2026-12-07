import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { inspectProject, targetUrl, validateTokens } from '../project.mjs';
import { inspectLibrary } from '../library.mjs';
import { handoff, handoffMarkdown } from '../audit.mjs';
import { evaluateScreenPattern } from '../pattern-matcher.mjs';
import { buildActionBrief, buildProjectOverview } from '../ux-insights.mjs';
import { errorWithStatus, MIME, readJsonBody, sendJson } from './http-utils.mjs';
import { resolveEffectivePolicy } from './profiles.mjs';

export async function handleProjectsRoute(req, res, url, ctx) {
  const { store, browser, projectJobs, runJob, addScreen, saveCapture } = ctx;

  if (req.method === 'POST' && url.pathname === '/api/projects') {
    const input = await readJsonBody(req);
    const baseUrl = targetUrl(input.baseUrl);
    const loginUrl =
      typeof input.loginUrl === 'string' && input.loginUrl.trim()
        ? targetUrl(input.loginUrl.trim())
        : '';
    const inventory = await inspectProject(input.directory || '');
    const project = {
      id: randomUUID(),
      name: String(input.name || inventory.name || new URL(baseUrl).host).slice(0, 100),
      baseUrl,
      loginUrl,
      directory: inventory.directory,
      profileMode: input.profileMode === 'inherit' ? 'inherit' : 'standalone',
      profileId: input.profileMode === 'inherit' ? input.profileId || null : null,
      inventory,
      libraries: [],
      skillIds: ['builtin-ui-ux'],
      tokens: [],
      patternOverrides: {},
      allowlist: [],
      screens: [],
      navigation: [],
      connectedAt: null,
      hasSavedSession: false,
      hasAuthHeaders: false,
    };
    addScreen(project, { url: baseUrl, name: '시작 화면' });
    store.data.projects.push(project);
    await store.save();
    return sendJson(res, project, 201);
  }

  const projectMatch = url.pathname.match(/^\/api\/projects\/([\w-]+)(?:\/(.*))?$/);
  if (!projectMatch) return false;

  const project = store.project(projectMatch[1]);
  const action = projectMatch[2];

  if (req.method === 'DELETE' && !action) {
    if (projectJobs.has(project.id)) {
      throw errorWithStatus('검수 작업이 끝난 뒤 프로젝트를 삭제하세요.', 409);
    }
    const removedRuns = store.data.runs.filter(run => run.projectId === project.id);
    store.data.projects = store.data.projects.filter(item => item.id !== project.id);
    store.data.runs = store.data.runs.filter(run => run.projectId !== project.id);
    for (const run of removedRuns) {
      store.persistedRuns?.delete(run.id);
      await rm(path.join(store.dir, 'runs', `${run.id}.json`), { force: true }).catch(() => {});
      await rm(path.join(store.dir, 'captures', `${run.id}.png`), { force: true }).catch(() => {});
    }
    await store.save();
    return sendJson(res, { deleted: true, id: project.id, removedRuns: removedRuns.length });
  }

  if (req.method === 'PATCH' && !action) {
    if (projectJobs.has(project.id)) {
      throw errorWithStatus('검수 작업이 끝난 뒤 기준을 변경하세요.', 409);
    }
    const input = await readJsonBody(req);
    if (input.skillIds) {
      if (
        !Array.isArray(input.skillIds) ||
        input.skillIds.some(id => !store.data.skills.some(skill => skill.id === id))
      ) {
        throw errorWithStatus('등록된 스킬을 선택하세요.');
      }
      project.skillIds = input.skillIds;
    }
    if (input.tokens) {
      project.tokens = validateTokens(input.tokens);
    }
    if (input.profileMode === 'inherit' || input.profileMode === 'standalone') {
      project.profileMode = input.profileMode;
      project.profileId =
        input.profileMode === 'inherit' ? input.profileId || null : null;
    }
    if (input.loginUrl !== undefined) {
      project.loginUrl =
        typeof input.loginUrl === 'string' && input.loginUrl.trim()
          ? targetUrl(input.loginUrl.trim())
          : '';
    }
    if (input.captureOptions && typeof input.captureOptions === 'object') {
      const readySelector =
        typeof input.captureOptions.readySelector === 'string'
          ? input.captureOptions.readySelector.trim().slice(0, 300)
          : '';
      const rawSettle = Number(input.captureOptions.settleMs ?? 350);
      const settleMs = Number.isFinite(rawSettle)
        ? Math.min(5000, Math.max(0, Math.round(rawSettle)))
        : 350;
      project.captureOptions = { readySelector, settleMs };
    }
    await store.save();
    return sendJson(res, project);
  }

  if (req.method === 'GET' && action === 'effective-policy') {
    return sendJson(res, resolveEffectivePolicy(project, store.data.profiles));
  }

  if (req.method === 'POST' && action === 'scan') {
    project.inventory = await inspectProject(project.directory);
    await store.save();
    return sendJson(res, project.inventory);
  }

  if (req.method === 'POST' && action === 'libraries') {
    if (projectJobs.has(project.id)) {
      throw errorWithStatus('검수 작업이 끝난 뒤 라이브러리를 변경하세요.', 409);
    }
    const input = await readJsonBody(req);
    const library = await inspectLibrary(project.directory, input.name);
    project.libraries = [
      ...project.libraries.filter(item => item.name !== library.name),
      library,
    ];
    await store.save();
    return sendJson(res, library);
  }

  if (req.method === 'DELETE' && action?.startsWith('libraries/')) {
    if (projectJobs.has(project.id)) {
      throw errorWithStatus('검수 작업이 끝난 뒤 라이브러리를 변경하세요.', 409);
    }
    const name = decodeURIComponent(action.slice(10));
    project.libraries = project.libraries.filter(lib => lib.name !== name);
    await store.save();
    return sendJson(res, project);
  }

  if (req.method === 'POST' && action === 'screens') {
    const screen = addScreen(project, await readJsonBody(req));
    await store.save();
    return sendJson(res, screen);
  }

  if (req.method === 'PATCH' && action?.startsWith('screens/')) {
    const screenId = action.slice('screens/'.length);
    const screen = project.screens.find(item => item.id === screenId);
    if (!screen) throw errorWithStatus('화면을 찾을 수 없습니다.', 404);
    const input = await readJsonBody(req);
    if (typeof input.patternId === 'string') {
      screen.patternId = input.patternId.slice(0, 40);
    }
    if (typeof input.name === 'string' && input.name.trim()) {
      screen.name = input.name.trim().slice(0, 150);
    }
    let updatedRunId = null;
    if (screen.lastRunId) {
      const lastRun = store.data.runs.find(r => r.id === screen.lastRunId);
      if (lastRun) {
        lastRun.screenPatternId = screen.patternId || '';
        lastRun.patternMatch = evaluateScreenPattern(
          { elements: lastRun.elements },
          screen.patternId || '',
          project.patternOverrides || {}
        );
        updatedRunId = lastRun.id;
      }
    }
    await store.save(updatedRunId);
    return sendJson(res, screen);
  }

  if (req.method === 'POST' && action === 'allowlist') {
    const input = await readJsonBody(req);
    const ruleId = String(input.ruleId || '').trim().slice(0, 160);
    if (!ruleId) throw errorWithStatus('예외 처리할 규칙 ID가 필요합니다.');
    const selector = String(input.selector || '*').trim().slice(0, 300) || '*';
    const reason = String(input.reason || '의도된 디자인/업무 예외').trim().slice(0, 500);
    if (!Array.isArray(project.allowlist)) project.allowlist = [];
    const existing = project.allowlist.find(
      item => item.ruleId === ruleId && item.selector === selector
    );
    const entry = existing || {
      id: randomUUID(),
      ruleId,
      selector,
      reason,
      createdAt: new Date().toISOString(),
    };
    if (!existing) project.allowlist.push(entry);
    else existing.reason = reason;
    await store.save();
    return sendJson(res, { entry, allowlist: project.allowlist }, 201);
  }

  if (req.method === 'DELETE' && action?.startsWith('allowlist/')) {
    const entryId = action.slice('allowlist/'.length);
    project.allowlist = (project.allowlist || []).filter(item => item.id !== entryId);
    await store.save();
    return sendJson(res, { deleted: entryId, allowlist: project.allowlist });
  }

  if (req.method === 'PATCH' && action?.startsWith('pattern-rules/')) {
    const patternId = decodeURIComponent(action.slice('pattern-rules/'.length));
    const input = await readJsonBody(req);
    if (!project.patternOverrides) project.patternOverrides = {};
    project.patternOverrides[patternId] = {
      note: String(input.note || '').slice(0, 1000),
      disabledSlotIds: Array.isArray(input.disabledSlotIds)
        ? input.disabledSlotIds.map(String).slice(0, 20)
        : [],
      disabledLayoutRuleIds: Array.isArray(input.disabledLayoutRuleIds)
        ? input.disabledLayoutRuleIds.map(String).slice(0, 20)
        : [],
      slotSelectors:
        input.slotSelectors && typeof input.slotSelectors === 'object'
          ? Object.fromEntries(
              Object.entries(input.slotSelectors)
                .filter(([, v]) => typeof v === 'string' && v.trim())
                .slice(0, 20)
                .map(([k, v]) => [String(k), v.trim().slice(0, 300)])
            )
          : {},
      customSlots: Array.isArray(input.customSlots)
        ? input.customSlots
            .filter(s => s && typeof s.selector === 'string' && s.selector.trim())
            .slice(0, 10)
            .map((s, idx) => ({
              id: String(s.id || `custom-${idx + 1}`).slice(0, 40),
              label: String(s.label || `커스텀 슬롯 ${idx + 1}`).slice(0, 80),
              selector: s.selector.trim().slice(0, 300),
              required: s.required !== false,
            }))
        : [],
      customLayoutRules: Array.isArray(input.customLayoutRules)
        ? input.customLayoutRules
            .filter(
              r =>
                r &&
                ['above', 'below', 'left-of', 'right-of', 'above-or-left', 'aligned-y'].includes(
                  r.type
                ) &&
                typeof r.fromSelector === 'string' &&
                r.fromSelector.trim() &&
                typeof r.toSelector === 'string' &&
                r.toSelector.trim()
            )
            .slice(0, 15)
            .map((r, idx) => ({
              id: String(r.id || `layout-custom-${idx + 1}`).slice(0, 40),
              label: String(r.label || `커스텀 배치 규칙 ${idx + 1}`).slice(0, 100),
              type: r.type,
              fromSelector: r.fromSelector.trim().slice(0, 300),
              toSelector: r.toSelector.trim().slice(0, 300),
            }))
        : [],
    };

    // Re-evaluate latest runs using this pattern immediately
    let dirtyRunId = null;
    for (const screen of project.screens) {
      if (screen.patternId === patternId && screen.lastRunId) {
        const lastRun = store.data.runs.find(r => r.id === screen.lastRunId);
        if (lastRun) {
          lastRun.patternMatch = evaluateScreenPattern(
            { elements: lastRun.elements },
            patternId,
            project.patternOverrides
          );
          dirtyRunId = lastRun.id;
        }
      }
    }
    await store.save(dirtyRunId);
    return sendJson(res, { patternId, override: project.patternOverrides[patternId] });
  }

  if (req.method === 'POST' && action === 'discover') {
    const input = await readJsonBody(req);
    return sendJson(
      res,
      runJob(project, async progress => {
        const result = await browser.discover(
          project,
          {
            maxPages: Math.min(30, Math.max(1, Number(input.maxPages) || 12)),
            depth: Math.min(3, Math.max(0, Number(input.depth) || 0)),
          },
          progress
        );
        for (const screen of result.screens) addScreen(project, screen);
        project.connectedAt = new Date().toISOString();
        await store.save();
        return result;
      }),
      202
    );
  }

  if (req.method === 'POST' && action === 'login') {
    return sendJson(
      res,
      runJob(project, () =>
        browser.login(project, {
          onSessionSaved: () => {
            project.hasSavedSession = true;
            store.save().catch(() => {});
            ctx.broadcastEvent?.('state-changed', {
              method: 'POST',
              path: `/api/projects/${project.id}/session/save`,
            });
          },
        })
      ),
      202
    );
  }

  if (req.method === 'POST' && action === 'login/capture-current') {
    const input = await readJsonBody(req);
    const width = Math.min(2560, Math.max(320, Number(input.width || 1440)));
    const height = Math.min(2000, Math.max(400, Number(input.height || 1000)));
    return sendJson(
      res,
      runJob(project, async progress => {
        progress('열린 로그인 브라우저의 현재 화면 수집 중');
        const effective = resolveEffectivePolicy(project, store.data.profiles);
        const capture = await browser.captureCurrentLoginPage(
          { ...project, tokens: effective.tokens },
          { width, height }
        );
        project.hasSavedSession = true;
        const screen = addScreen(project, {
          url: capture.snapshot.url,
          name: capture.snapshot.title || new URL(capture.snapshot.url).pathname,
        });
        const run = await saveCapture(project, screen, capture, 'playwright');
        return { runs: [run.id] };
      }),
      202
    );
  }

  if (req.method === 'POST' && action === 'auth-headers') {
    if (typeof browser.saveAuthHeaders !== 'function') {
      throw errorWithStatus('현재 브라우저 어댑터는 인증 헤더 저장을 지원하지 않습니다.', 501);
    }
    const input = await readJsonBody(req);
    const result = await browser.saveAuthHeaders(project.id, input);
    project.hasAuthHeaders = Boolean(result.hasAuthHeaders);
    await store.save();
    return sendJson(res, result);
  }

  if (req.method === 'POST' && action === 'session/save') {
    if (typeof browser.saveSession !== 'function') {
      throw errorWithStatus('현재 브라우저 어댑터는 세션 저장을 지원하지 않습니다.', 501);
    }
    const result = await browser.saveSession(project);
    project.hasSavedSession = true;
    await store.save();
    return sendJson(res, { ...result, hasSavedSession: true });
  }

  if (req.method === 'DELETE' && action === 'session') {
    if (typeof browser.clearSession === 'function') {
      await browser.clearSession(project.id);
    }
    project.hasSavedSession = false;
    project.hasAuthHeaders = false;
    await store.save();
    return sendJson(res, { cleared: true, hasSavedSession: false, hasAuthHeaders: false });
  }

  if (req.method === 'POST' && action === 'capture') {
    const input = await readJsonBody(req);
    const ids = input.screenIds || project.screens.map(screen => screen.id);
    if (!Array.isArray(ids) || ids.length > 30) {
      throw errorWithStatus('최대 30개 화면을 선택하세요.');
    }
    const selected = ids.map(id => project.screens.find(screen => screen.id === id));
    if (selected.some(screen => !screen)) {
      throw errorWithStatus('프로젝트에 등록된 화면을 선택하세요.');
    }
    const width = Number(input.width || 1440);
    const height = Number(input.height || 1000);
    if (
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      width < 320 ||
      width > 2560 ||
      height < 400 ||
      height > 2000
    ) {
      throw errorWithStatus('뷰포트는 너비 320~2560, 높이 400~2000px입니다.');
    }

    return sendJson(
      res,
      runJob(project, async progress => {
        const runs = [];
        const errors = [];
        for (const screen of selected) {
          progress(`실측 ${runs.length + errors.length + 1}/${selected.length}: ${screen.name}`);
          try {
            const effective = resolveEffectivePolicy(project, store.data.profiles);
            const capture = await browser.capture(
              { ...project, tokens: effective.tokens },
              screen,
              { width, height }
            );
            const run = await saveCapture(project, screen, capture, 'playwright');
            runs.push(run.id);
          } catch (error) {
            errors.push({ screenId: screen.id, error: error.message });
          }
        }
        if (!runs.length && errors.length) throw new Error(errors[0].error);
        return { runs, errors };
      }),
      202
    );
  }

  if (req.method === 'GET' && action === 'overview') {
    return sendJson(res, buildProjectOverview(project, store.data.runs));
  }

  if (req.method === 'POST' && action === 'action-brief') {
    const input = await readJsonBody(req);
    const brief = buildActionBrief(project, store.data.runs, {
      audience: input.audience === 'team' ? 'team' : 'agent',
      screenIds: Array.isArray(input.screenIds) ? input.screenIds : undefined,
      ruleIds: Array.isArray(input.ruleIds) ? input.ruleIds : undefined,
    });
    return sendJson(res, brief);
  }

  if (req.method === 'GET' && action === 'handoff') {
    const runId = url.searchParams.get('runId');
    const effective = resolveEffectivePolicy(project, store.data.profiles);
    const runs = store.data.runs.filter(
      run =>
        run.projectId === project.id &&
        (runId
          ? run.id === runId
          : project.screens.some(screen => screen.lastRunId === run.id))
    );
    const bundle = handoff(
      { ...project, tokens: effective.tokens, profileName: effective.profileName },
      runs,
      store.data.skills
    );
    const markdown = url.searchParams.get('format') === 'md';
    res.writeHead(200, {
      'Content-Type': markdown ? 'text/markdown; charset=utf-8' : MIME['.json'],
      'Content-Disposition': `attachment; filename="audit-handoff.${markdown ? 'md' : 'json'}"`,
    });
    res.end(markdown ? handoffMarkdown(bundle) : JSON.stringify(bundle, null, 2));
    return true;
  }

  return false;
}

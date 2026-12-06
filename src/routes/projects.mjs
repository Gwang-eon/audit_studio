import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { inspectProject, targetUrl, validateTokens } from '../project.mjs';
import { inspectLibrary } from '../library.mjs';
import { handoff, handoffMarkdown } from '../audit.mjs';
import { errorWithStatus, MIME, readJsonBody, sendJson } from './http-utils.mjs';

export async function handleProjectsRoute(req, res, url, ctx) {
  const { store, browser, projectJobs, runJob, addScreen, saveCapture } = ctx;

  if (req.method === 'POST' && url.pathname === '/api/projects') {
    const input = await readJsonBody(req);
    const baseUrl = targetUrl(input.baseUrl);
    const inventory = await inspectProject(input.directory || '');
    const project = {
      id: randomUUID(),
      name: String(input.name || inventory.name || new URL(baseUrl).host).slice(0, 100),
      baseUrl,
      directory: inventory.directory,
      inventory,
      libraries: [],
      skillIds: ['builtin-ui-ux'],
      tokens: [],
      screens: [],
      navigation: [],
      connectedAt: null,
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
    await store.save();
    return sendJson(res, project);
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
    await store.save();
    return sendJson(res, screen);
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
    return sendJson(res, runJob(project, () => browser.login(project)), 202);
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
            const capture = await browser.capture(project, screen, { width, height });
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

  if (req.method === 'GET' && action === 'handoff') {
    const runId = url.searchParams.get('runId');
    const runs = store.data.runs.filter(
      run =>
        run.projectId === project.id &&
        (runId
          ? run.id === runId
          : project.screens.some(screen => screen.lastRunId === run.id))
    );
    const bundle = handoff(project, runs, store.data.skills);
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

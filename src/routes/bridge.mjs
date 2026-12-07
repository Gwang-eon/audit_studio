import { sameOriginUrl } from '../project.mjs';
import { errorWithStatus, policyKey, readJsonBody, sendJson } from './http-utils.mjs';
import { resolveEffectivePolicy } from './profiles.mjs';

export async function handleBridgeRoute(req, res, url, ctx) {
  const { store, addScreen, saveCapture } = ctx;

  if (req.method === 'GET' && url.pathname === '/api/bridge/projects') {
    return sendJson(res, {
      projects: store.data.projects.map(project => {
        const effective = resolveEffectivePolicy(project, store.data.profiles);
        return {
          id: project.id,
          name: project.name,
          baseUrl: project.baseUrl,
          tokens: effective.tokens,
          policyKey: policyKey(project, effective),
        };
      }),
    });
  }

  if (req.method === 'POST' && url.pathname === '/api/bridge/capture') {
    const input = await readJsonBody(req);
    const project = store.project(input.projectId);
    const effective = resolveEffectivePolicy(project, store.data.profiles);
    if (input.policyKey !== policyKey(project, effective)) {
      throw errorWithStatus(
        '검수 기준이 변경되었습니다. 확장에서 프로젝트를 다시 불러온 뒤 수집하세요.',
        409
      );
    }

    const snapshot = input.snapshot;
    if (
      !snapshot ||
      !Array.isArray(snapshot.elements) ||
      snapshot.elements.length > 1200 ||
      !Array.isArray(snapshot.actions) ||
      !Array.isArray(snapshot.links) ||
      !Array.isArray(snapshot.tokens) ||
      !Array.isArray(snapshot.smallTargets) ||
      !Number.isFinite(snapshot.document?.viewportWidth) ||
      !Number.isFinite(snapshot.document?.viewportHeight)
    ) {
      throw errorWithStatus('화면 수집 데이터가 올바르지 않습니다.');
    }

    sameOriginUrl(snapshot.url, project.baseUrl);
    const png = Buffer.from(
      String(input.screenshot || '').replace(/^data:image\/png;base64,/, ''),
      'base64'
    );
    if (
      png.length < 24 ||
      png.length > 18000000 ||
      png.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a'
    ) {
      throw errorWithStatus('유효한 PNG 스크린샷이 필요합니다.');
    }

    const screen = () =>
      addScreen(project, {
        url: snapshot.url,
        name: input.name || snapshot.title,
        stateLabel: input.stateLabel,
      });

    const inputBounds = input.screenshotBounds;
    const screenshotBounds =
      inputBounds &&
      typeof inputBounds === 'object' &&
      [inputBounds.x, inputBounds.y, inputBounds.width, inputBounds.height].every(
        v => typeof v === 'number' && Number.isFinite(v)
      )
        ? {
            x: inputBounds.x,
            y: inputBounds.y,
            width: inputBounds.width,
            height: inputBounds.height,
          }
        : {
            x: snapshot.document.scrollX || 0,
            y: snapshot.document.scrollY || 0,
            width: snapshot.document.viewportWidth,
            height: snapshot.document.viewportHeight,
          };

    const run = await saveCapture(
      project,
      screen,
      {
        snapshot,
        axe: input.axe || { error: '접근성 검사 결과 없음' },
        screenshot: png,
        screenshotBounds,
        captureTruncated:
          snapshot.document.height > screenshotBounds.height + 1 ||
          snapshot.document.width > screenshotBounds.width + 1,
      },
      'extension'
    );

    return sendJson(res, { id: run.id, verdict: run.verdict, screenId: run.screenId });
  }

  return false;
}

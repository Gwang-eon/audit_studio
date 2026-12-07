import { randomUUID } from 'node:crypto';
import { runVerdict } from '../store.mjs';
import { analyzeScreenUx } from '../ux-insights.mjs';
import { errorWithStatus, readJsonBody, sendJson } from './http-utils.mjs';
import { resolveEffectivePolicy } from './profiles.mjs';

export async function handleRunsRoute(req, res, url, ctx) {
  const { store, browser, runJob, saveCapture } = ctx;
  const runMatch = url.pathname.match(/^\/api\/runs\/([\w-]+)(?:\/(.*))?$/);
  if (!runMatch) return false;

  const run = store.run(runMatch[1]);
  const action = runMatch[2];

  if (req.method === 'GET' && !action) {
    const project = store.data.projects.find(item => item.id === run.projectId) || null;
    return sendJson(res, {
      ...run,
      verdict: runVerdict(run),
      uxAnalysis: analyzeScreenUx(run, project),
    });
  }

  if (req.method === 'PATCH' && action === 'review') {
    const input = await readJsonBody(req);
    const check = run.checks.find(
      item => item.id === input.checkId && item.source === 'manual'
    );
    if (
      !check ||
      !['pass', 'fail', 'not-applicable', 'not-tested'].includes(input.status) ||
      typeof input.note !== 'string' ||
      !input.note.trim()
    ) {
      throw errorWithStatus('수동 체크 항목과 판정 근거를 입력하세요.');
    }
    Object.assign(check, {
      status: input.status,
      note: input.note.slice(0, 2000),
      reviewedAt: new Date().toISOString(),
    });
    run.verdict = runVerdict(run);
    const screen = store
      .project(run.projectId)
      .screens.find(item => item.lastRunId === run.id);
    if (screen) screen.status = run.verdict;
    await store.save(run.id);
    return sendJson(res, { ...run, uxAnalysis: analyzeScreenUx(run, store.project(run.projectId)) });
  }

  if (req.method === 'POST' && action === 'pins') {
    const input = await readJsonBody(req);
    const element = run.elements.find(item => item.id === input.elementId);
    if (!element || !['P0', 'P1', 'P2'].includes(input.severity) || !input.note?.trim()) {
      throw errorWithStatus('요소·심각도·검수 의견을 입력하세요.');
    }
    run.findings.push({
      id: randomUUID(),
      ruleId: 'manual-pin',
      source: 'manual',
      status: 'review',
      severity: input.severity,
      title: String(input.title || '수동 검수 의견').slice(0, 150),
      selector: element.selector,
      rect: element.rect,
      actual: String(input.note).slice(0, 2000),
      expected: '등록된 검수 스킬과 프로젝트 기준에 따라 검토',
      suggestion: String(input.note).slice(0, 2000),
    });
    run.verdict = runVerdict(run);
    const screen = store
      .project(run.projectId)
      .screens.find(item => item.lastRunId === run.id);
    if (screen) screen.status = run.verdict;
    await store.save(run.id);
    return sendJson(res, run);
  }

  if (req.method === 'PATCH' && action?.startsWith('findings/')) {
    const findingId = action.slice('findings/'.length);
    const finding = run.findings.find(item => item.id === findingId);
    if (!finding) throw errorWithStatus('검수 의견을 찾을 수 없습니다.', 404);
    const input = await readJsonBody(req);
    if (typeof input.remediationNote === 'string') {
      finding.remediationNote = input.remediationNote.slice(0, 2000);
      finding.updatedAt = new Date().toISOString();
    }
    if (input.status && ['open', 'review', 'resolved', 'waived'].includes(input.status)) {
      finding.status = input.status;
    }
    if (input.triage && ['unreviewed', 'confirmed', 'false-positive'].includes(input.triage)) {
      finding.triage = input.triage;
      finding.updatedAt = new Date().toISOString();
      if (typeof input.triageReason === 'string') {
        finding.triageReason = input.triageReason.trim().slice(0, 500);
      }
      if (input.triage === 'false-positive') {
        finding.status = 'waived';
        if (input.addToAllowlist) {
          const project = store.project(run.projectId);
          if (!Array.isArray(project.allowlist)) project.allowlist = [];
          const exists = project.allowlist.some(
            item => item.ruleId === finding.ruleId && item.selector === finding.selector
          );
          if (!exists) {
            project.allowlist.push({
              id: randomUUID(),
              ruleId: finding.ruleId,
              selector: finding.selector,
              reason: finding.triageReason || '오탐/의도된 예외 승인',
              createdAt: new Date().toISOString(),
            });
          }
        }
      } else if (input.triage === 'confirmed' && finding.status === 'waived') {
        finding.status = 'open';
      }
    }
    run.verdict = runVerdict(run);
    const screen = store
      .project(run.projectId)
      .screens.find(item => item.lastRunId === run.id);
    if (screen) screen.status = run.verdict;
    await store.save(run.id);
    return sendJson(res, { ...run, uxAnalysis: analyzeScreenUx(run, store.project(run.projectId)) });
  }

  if (req.method === 'POST' && action === 'preview') {
    const input = await readJsonBody(req);
    const finding = run.findings.find(item => item.id === input.findingId);
    const project = store.project(run.projectId);
    const effective = resolveEffectivePolicy(project, store.data.profiles);
    const token = effective.tokens.find(item => item.id === finding?.ruleId);
    if (
      !finding?.css ||
      !token ||
      finding.css.property !== token.property ||
      finding.css.value !== token.expected ||
      /[{};]/.test(finding.css.value) ||
      /[{}]/.test(finding.css.selector)
    ) {
      throw errorWithStatus('등록된 토큰 기준으로 생성된 CSS만 미리보기할 수 있습니다.');
    }
    const screen = project.screens.find(item => item.id === run.screenId);
    if (!screen) throw errorWithStatus('원본 화면을 찾을 수 없습니다.');

    return sendJson(
      res,
      runJob(project, async () => {
        const capture = await browser.capture(project, screen, run.viewport, finding.css);
        const preview = await saveCapture(project, screen, capture, 'playwright', {
          previewOf: run.id,
        });
        return { runs: [preview.id] };
      }),
      202
    );
  }

  return false;
}

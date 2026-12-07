import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Store } from './store.mjs';
import { targetUrl, validateTokens } from './project.mjs';
import { validateSnapshot, evaluateTokens } from './capture-validation.mjs';
import { BrowserAdapter } from './browser.mjs';
import { buildAudit, handoff, handoffMarkdown } from './audit.mjs';
import { evaluateScreenPattern } from './pattern-matcher.mjs';
import { resolveEffectivePolicy } from './routes/profiles.mjs';

export function parseCliArgs(argv = []) {
  const args = [...argv];
  let command = 'serve';
  if (args[0] && !args[0].startsWith('-')) {
    command = args.shift();
  } else if (args.includes('--help') || args.includes('-h')) {
    command = 'help';
  }

  const options = {};
  for (let i = 0; i < args.length; i += 1) {
    const token = args[i];
    if (!token.startsWith('--')) continue;
    const eqIdx = token.indexOf('=');
    if (eqIdx > 2) {
      options[token.slice(2, eqIdx)] = token.slice(eqIdx + 1);
    } else {
      const key = token.slice(2);
      const next = args[i + 1];
      if (next && !next.startsWith('--')) {
        options[key] = next;
        i += 1;
      } else {
        options[key] = true;
      }
    }
  }
  return { command, options };
}

export function shouldFailExit(verdict, failOn = 'fail') {
  const mode = String(failOn || 'fail').toLowerCase();
  if (mode === 'none') return false;
  if (mode === 'review') return verdict === 'FAIL' || verdict === 'REVIEW';
  return verdict === 'FAIL';
}

export function cliUsage() {
  return [
    'Audit Studio CLI',
    '',
    '사용법:',
    '  audit-studio [serve] [--dev] [--port 4318]',
    '    로컬 Audit Studio 웹 서버를 시작합니다.',
    '',
    '  audit-studio check --url <URL> [옵션]',
    '    Playwright로 대상 URL을 헤드리스 검수하고 리포트를 생성합니다 (CI 게이트 지원).',
    '    옵션:',
    '      --url <URL>           검수할 대상 HTTP(S) URL (필수)',
    '      --name <이름>         프로젝트/리포트 이름',
    '      --width <px>          뷰포트 너비 (기본 1440)',
    '      --height <px>         뷰포트 높이 (기본 1000)',
    '      --tokens <file.json>  레드라인 토큰 규칙 JSON 파일 경로',
    '      --ready <selector>    SPA 준비 완료 CSS 선택자',
    '      --settle <ms>         렌더 안정화 대기 시간 (기본 350)',
    '      --pattern <PAT-XX>    화면 패턴 ID (예: PAT-01)',
    '      --format <md|json>    출력 형식 (기본 md)',
    '      --out <file>          리포트 저장 경로 (미지정 시 표준출력)',
    '      --fail-on <mode>      실패 종료 기준: fail(기본) | review | none',
    '',
    '  audit-studio report [--data <dir>] [--project <id|name>] [--format md|json] [--out <file>]',
    '    기존 .audit-studio 워크스페이스 데이터에서 핸드오프 리포트를 즉시 추출합니다.',
    '',
  ].join('\n');
}

export async function runReportCommand(options = {}) {
  const dataDir = path.resolve(
    String(options.data || process.env.AUDIT_STUDIO_DATA || '.audit-studio')
  );
  const store = await new Store(dataDir).init();
  const projects = store.data.projects || [];
  if (!projects.length) {
    throw new Error(`워크스페이스(${dataDir})에 등록된 프로젝트가 없습니다.`);
  }

  const target = options.project
    ? projects.find(
        p => p.id === options.project || p.name === options.project
      )
    : projects[0];
  if (!target) {
    throw new Error(`프로젝트를 찾을 수 없습니다: ${options.project}`);
  }

  const effective = resolveEffectivePolicy(target, store.data.profiles || []);
  const lastRunIds = new Set(
    (target.screens || []).map(s => s.lastRunId).filter(Boolean)
  );
  let runs = (store.data.runs || []).filter(
    r => r.projectId === target.id && (lastRunIds.size ? lastRunIds.has(r.id) : true)
  );
  if (!runs.length) {
    runs = (store.data.runs || []).filter(r => r.projectId === target.id).slice(-1);
  }

  const bundle = handoff(
    { ...target, tokens: effective.tokens, profileName: effective.profileName },
    runs,
    store.data.skills || []
  );
  const format = options.format === 'json' ? 'json' : 'md';
  const output = format === 'json' ? JSON.stringify(bundle, null, 2) : handoffMarkdown(bundle);

  if (options.out) {
    await writeFile(path.resolve(String(options.out)), output, 'utf8');
  }

  return {
    output,
    format,
    verdicts: bundle.runs.map(r => r.verdict),
    exitCode: 0,
  };
}

export async function runCheckCommand(options = {}, { browser = new BrowserAdapter() } = {}) {
  if (!options.url || typeof options.url !== 'string') {
    throw new Error('--url 옵션이 필요합니다. 예: audit-studio check --url http://localhost:3000');
  }
  const baseUrl = targetUrl(options.url);
  const width = Math.min(2560, Math.max(320, Number(options.width || 1440)));
  const height = Math.min(2000, Math.max(400, Number(options.height || 1000)));
  const settleMs = Math.min(5000, Math.max(0, Number(options.settle ?? 350)));

  let tokens = [];
  if (options.tokens) {
    const raw = JSON.parse(await readFile(path.resolve(String(options.tokens)), 'utf8'));
    tokens = validateTokens(Array.isArray(raw) ? raw : raw.tokens || []);
  }

  const project = {
    id: 'cli-project',
    name: String(options.name || new URL(baseUrl).host),
    baseUrl,
    directory: '',
    tokens,
    libraries: [],
    skillIds: [],
    patternOverrides: {},
    captureOptions: {
      readySelector: typeof options.ready === 'string' ? options.ready : '',
      settleMs,
    },
  };
  const screen = {
    id: 'cli-screen',
    name: project.name,
    url: baseUrl,
    stateLabel: 'cli-check',
    patternId: typeof options.pattern === 'string' ? options.pattern : '',
    steps: [],
  };

  try {
    const capture = await browser.capture(project, screen, { width, height });
    validateSnapshot(capture.snapshot);
    capture.snapshot = {
      ...capture.snapshot,
      tokens: evaluateTokens(tokens, capture.snapshot.tokens, capture.snapshot.elements),
    };
    const patternMatch = evaluateScreenPattern(capture.snapshot, screen.patternId, {});
    const run = buildAudit(capture.snapshot, capture.axe, {
      projectId: project.id,
      screenId: screen.id,
      screenPatternId: screen.patternId,
      patternMatch,
      viewport: { width, height },
      adapter: 'cli-playwright',
      screenshotBounds: capture.screenshotBounds,
      captureTruncated: capture.captureTruncated || false,
    });

    const bundle = handoff(project, [run], []);
    const format = options.format === 'json' ? 'json' : 'md';
    const output = format === 'json' ? JSON.stringify(bundle, null, 2) : handoffMarkdown(bundle);

    if (options.out) {
      await writeFile(path.resolve(String(options.out)), output, 'utf8');
    }

    return {
      output,
      format,
      verdict: run.verdict,
      findingCount: run.findings.length,
      exitCode: shouldFailExit(run.verdict, options['fail-on']) ? 1 : 0,
    };
  } finally {
    await browser.close?.();
  }
}

import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

async function writeAtomic(filePath, content) {
  const temporary = `${filePath}.${randomUUID()}.tmp`;
  await writeFile(temporary, content, { mode: 0o600 });
  await rename(temporary, filePath);
}

export class Store {
  constructor(dir) {
    this.dir = path.resolve(dir);
    this.data = { version: 1, profiles: [], projects: [], skills: [], runs: [] };
    this.queue = Promise.resolve();
    this.persistedRuns = new Set();
  }

  async init() {
    await mkdir(path.join(this.dir, 'captures'), { recursive: true, mode: 0o700 });
    await mkdir(path.join(this.dir, 'runs'), { recursive: true, mode: 0o700 });
    try {
      const raw = JSON.parse(await readFile(path.join(this.dir, 'workspace.json'), 'utf8'));
      const runs = [];
      if (Array.isArray(raw.runIds) && raw.runIds.length) {
        for (const id of raw.runIds) {
          try {
            const run = JSON.parse(
              await readFile(path.join(this.dir, 'runs', `${id}.json`), 'utf8')
            );
            runs.push(run);
            this.persistedRuns.add(id);
          } catch (error) {
            if (error.code !== 'ENOENT') throw error;
          }
        }
      } else if (Array.isArray(raw.runs)) {
        // Legacy single-file workspace.json compatibility
        runs.push(...raw.runs);
      }
      this.data = {
        version: raw.version || 1,
        token: raw.token,
        profiles: Array.isArray(raw.profiles) ? raw.profiles : [],
        projects: Array.isArray(raw.projects) ? raw.projects : [],
        skills: Array.isArray(raw.skills) ? raw.skills : [],
        runs,
      };
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    return this;
  }

  save(dirtyRunId = null) {
    const runsToWrite = [];
    for (const run of this.data.runs) {
      if (run.id === dirtyRunId || !this.persistedRuns.has(run.id)) {
        runsToWrite.push([run.id, JSON.stringify(run, null, 2)]);
      }
    }

    const metadata = JSON.stringify(
      {
        version: this.data.version || 1,
        token: this.data.token,
        profiles: Array.isArray(this.data.profiles) ? this.data.profiles : [],
        projects: this.data.projects,
        skills: this.data.skills,
        runIds: this.data.runs.map(run => run.id),
      },
      null,
      2
    );

    const operation = this.queue
      .catch(() => {})
      .then(async () => {
        for (const [id, payload] of runsToWrite) {
          await writeAtomic(path.join(this.dir, 'runs', `${id}.json`), payload);
          this.persistedRuns.add(id);
        }
        await writeAtomic(path.join(this.dir, 'workspace.json'), metadata);
      });

    this.queue = operation;
    return operation;
  }

  project(id) {
    const project = this.data.projects.find(item => item.id === id);
    if (!project) {
      throw Object.assign(new Error('프로젝트를 찾을 수 없습니다.'), { status: 404 });
    }
    return project;
  }

  run(id) {
    const run = this.data.runs.find(item => item.id === id);
    if (!run) {
      throw Object.assign(new Error('검수 기록을 찾을 수 없습니다.'), { status: 404 });
    }
    return run;
  }
}

export function verdict(checks = []) {
  // Legacy records without freshness remain historical results. Explicitly stale
  // or unknown results never count as a current pass or failure.
  const current = item => !item.freshness || item.freshness === 'current';
  if (checks.some(item => current(item) && item.status === 'fail')) return 'FAIL';
  if (
    !checks.length ||
    checks.some(item => !current(item) || !['pass', 'not-applicable'].includes(item.status))
  ) {
    return 'REVIEW';
  }
  if (checks.every(item => item.status === 'not-applicable')) return 'NOT_APPLICABLE';
  return 'PASS';
}

export function runVerdict(run) {
  return verdict([
    ...run.checks,
    ...run.findings
      .filter(item => item.status !== 'resolved' && item.status !== 'waived')
      .map(item => ({ status: item.status === 'open' ? 'fail' : 'review' })),
  ]);
}

export function compareRuns(previous, current) {
  if (!previous) return { comparable: false, reason: '첫 검수입니다.', items: [] };
  if (
    !previous.projectId ||
    previous.projectId !== current.projectId ||
    previous.screenId !== current.screenId ||
    previous.url !== current.url ||
    JSON.stringify(previous.viewport) !== JSON.stringify(current.viewport) ||
    previous.stateKey !== current.stateKey ||
    previous.policyKey !== current.policyKey
  ) {
    return {
      comparable: false,
      reason: 'URL·화면 상태·뷰포트·검수 정책이 같은 실행만 비교합니다.',
      items: [],
    };
  }

  const key = item =>
    JSON.stringify([
      item.ruleId,
      item.instanceKey ? ['instance', item.instanceKey] : ['selector', item.selector],
    ]);

  const fingerprintFields = [
    'roleRef',
    'dataSeed',
    'theme',
    'density',
    'locale',
    'browserFingerprint',
    'fontFingerprint',
  ];
  const sameFingerprint = fingerprintFields.every(
    field =>
      previous.comparisonContext?.[field] &&
      previous.comparisonContext[field] === current.comparisonContext?.[field]
  );

  const currentKeys = new Set(current.findings.map(key));
  const previousKeys = new Set(previous.findings.map(key));

  return {
    comparable: true,
    items: [
      ...current.findings.map(item => ({
        id: item.id,
        selector: item.selector,
        ruleId: item.ruleId,
        change: previousKeys.has(key(item)) ? 'remaining' : 'new',
      })),
      ...previous.findings
        .filter(item => !currentKeys.has(key(item)))
        .map(item => ({
          id: item.id,
          selector: item.selector,
          ruleId: item.ruleId,
          change:
            sameFingerprint &&
            item.instanceKey &&
            current.changeEvidence?.reference &&
            current.checks.some(
              check =>
                check.id === item.ruleId &&
                check.status === 'pass' &&
                (!check.freshness || check.freshness === 'current')
            ) &&
            current.elements.filter(el => el.instanceKey === item.instanceKey).length === 1 &&
            current.measurements?.some(
              measurement =>
                measurement.ruleId === item.ruleId &&
                measurement.instanceKey === item.instanceKey &&
                measurement.pass === true
            )
              ? 'resolved'
              : 'needs-review',
        })),
    ],
  };
}

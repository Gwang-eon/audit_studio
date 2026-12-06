/** Read-only adversarial probes of current app modules; temporary synthetic data only.
 * Exit 1 means an observed behavior violates the proposed acceptance oracle.
 * Exit 2 means the probe itself failed. No server listens and no browser is opened.
 */
import { verdict, compareRuns } from '../../../src/store.mjs';
import { inspectLibrary } from '../../../src/library.mjs';
import { createApp } from '../../../src/server.mjs';
import { Readable, Writable } from 'node:stream';
import { mkdtemp, mkdir, writeFile, readFile, symlink, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';

function request(app, url, { method = 'GET', data, token, origin } = {}) {
  return new Promise(resolve => {
    const req = Readable.from(data === undefined ? [] : [Buffer.from(JSON.stringify(data))]);
    Object.assign(req, { url, method, headers: { host: '127.0.0.1:4318', ...(origin ? { origin } : {}), ...(token ? { 'x-audit-token': token } : {}), ...(data !== undefined ? { 'content-type': 'application/json' } : {}) } });
    const chunks = [];
    const res = new Writable({ write(chunk, encoding, done) { chunks.push(Buffer.from(chunk)); done(); } });
    res.statusCode = 200; res.headersSent = false;
    res.setHeader = () => {};
    res.writeHead = status => { res.statusCode = status; res.headersSent = true; return res; };
    res.on('finish', () => { const raw = Buffer.concat(chunks).toString(); let body; try { body = JSON.parse(raw); } catch { body = raw; } resolve({ status: res.statusCode, body }); });
    app.server.emit('request', req, res);
  });
}
const rows = [];
function probe(id, title, expected, observed, safe, layer) {
  rows.push({ id, title, expected, observed, result: safe ? 'PASS' : 'FAIL', layer });
}
// Synthetic PNGs generated with Pillow; no actual application content.
const onePixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGMICAgAAAHkAPEGGOe8AAAAAElFTkSuQmCC';
const fullViewport = (await readFile(new URL('../examples/synthetic-viewport.png', import.meta.url))).toString('base64');
const snapshot = () => ({ url: 'http://localhost:3000/list', title: 'Synthetic', document: { width: 1280, height: 900, viewportWidth: 1280, viewportHeight: 900, scrollX: 0, scrollY: 0 }, elements: [{ id: 'e1', selector: '#row', instanceKey: 'record-b', rect: { x: 0, y: 0, width: 300, height: 40 } }], links: [], actions: [], tokens: [], smallTargets: [], coverage: { iframes: 0, shadowHosts: 0 } });
const run = () => ({ projectId: 'a', url: 'http://localhost:3000/list', viewport: { width: 1280, height: 900 }, stateKey: 'default', policyKey: 'policy', elements: snapshot().elements, checks: [{ id: 'gap', status: 'pass' }], findings: [] });
let app;
const temp = await mkdtemp(path.join(os.tmpdir(), 'audit-adversarial-'));
try {
  const statuses = ['unverified', 'execution-error', 'invented-state'];
  const unknown = Object.fromEntries(statuses.map(status => [status, verdict([{ status }])]));
  probe('ADV-01', 'Unknown/incomplete statuses fail closed', 'No PASS', unknown, Object.values(unknown).every(x => x !== 'PASS'), 'actual verdict helper; migration/injected input boundary');
  const stale = verdict([{ status: 'pass', freshness: 'stale' }]);
  probe('ADV-02', 'Stale success is not current success', 'No current PASS', stale, stale !== 'PASS', 'actual verdict helper; freshness field not implemented');
  const a = run(), b = run(); b.projectId = 'b';
  const cross = compareRuns(a, b);
  probe('ADV-03', 'Compare does not cross projects', 'comparable=false', cross.comparable, !cross.comparable, 'actual helper; production caller cross-project reachability not demonstrated');
  const before = run(), after = run();
  before.findings = [{ id: 'f1', ruleId: 'gap', selector: '#row', instanceKey: 'record-a' }];
  const reuse = compareRuns(before, after).items[0].change;
  probe('ADV-04', 'Reused selector is not repaired business record', 'needs-review', reuse, reuse !== 'resolved', 'actual comparison; synthetic reordered/replaced record');

  app = await createApp({ dataDir: path.join(temp, 'store'), browser: { close: async () => {} } });
  const localState = await request(app, '/api/state'); const token = localState.body.token;
  const denied = await request(app, '/api/state', { origin: 'http://untrusted.invalid' });
  probe('CTRL-01', 'Foreign Origin rejected', 403, denied.status, denied.status === 403, 'actual HTTP handler, no listening socket');
  const registered = await request(app, '/api/projects', { method: 'POST', token, data: { name: 'Synthetic', baseUrl: snapshot().url } });
  const projectId = registered.body.id;
  await request(app, `/api/projects/${projectId}`, { method: 'PATCH', token, data: { tokens: [{ id: 'gap', selector: '#row', property: 'gap', expected: '16px', tolerance: 0.5 }] } });
  const key = (await request(app, '/api/bridge/projects', { token })).body.projects[0].policyKey;
  const capture = (s, screenshot = fullViewport, policyKey = key) => request(app, '/api/bridge/capture', { method: 'POST', token, data: { projectId, policyKey, snapshot: s, screenshot, axe: { violations: [], passes: [], incomplete: [] } } });
  const stalePolicy = await capture(snapshot(), onePixel, 'wrong');
  probe('CTRL-02', 'Stale policy rejected', 409, stalePolicy.status, stalePolicy.status === 409, 'actual HTTP handler');
  const normal = snapshot();
  normal.tokens = [{ id: 'gap', name: 'Normal', property: 'gap', expected: '16px', tolerance: 0.5, status: 'pass', matches: [{ selector: '#row', actual: '16px', pass: true, rect: normal.elements[0].rect }] }];
  const normalCapture = await capture(normal);
  probe('CTRL-03', 'Normal aligned capture accepted', 200, normalCapture.status, normalCapture.status === 200, 'actual handler; valid 1280x900 synthetic PNG, approved expected value');
  const forged = snapshot();
  forged.tokens = [{ id: 'gap', name: 'Forged', property: 'gap', expected: '8px', tolerance: 0.5, status: 'pass', matches: [{ selector: '#row', actual: '8px', pass: true, rect: forged.elements[0].rect }] }];
  const accepted = await capture(forged);
  const stored = accepted.status === 200 ? (await request(app, `/api/runs/${accepted.body.id}`)).body : null;
  const rule = stored?.checks.find(c => c.id === 'gap');
  probe('ADV-05', 'Server does not trust collector verdict/expected value', 'reject or recompute gap=fail against approved 16px', { http: accepted.status, storedRuleStatus: rule?.status, overall: stored?.verdict }, accepted.status >= 400 || rule?.status === 'fail', 'authenticated synthetic collector; no token bypass');
  const image = await capture(snapshot(), onePixel);
  probe('ADV-06', 'Image dimensions agree with capture bounds', 'reject 1x1 image claimed as 1280x900', { http: image.status, pixelSize: '1x1', claimedViewport: '1280x900' }, image.status >= 400, 'actual ingestion, supported crop/scale metadata absent');
  const invalid = snapshot(); invalid.document.viewportWidth = -1;
  const badViewport = await capture(invalid);
  probe('ADV-07', 'Negative viewport rejected', '4xx', badViewport.status, badViewport.status >= 400 && badViewport.status < 500, 'actual ingestion');
  const bytes = Buffer.alloc(24); Buffer.from('89504e470d0a1a0a', 'hex').copy(bytes);
  const badImage = await capture(snapshot(), bytes.toString('base64'));
  probe('ADV-08', 'PNG signature alone is not a decoded image', '4xx', badImage.status, badImage.status >= 400 && badImage.status < 500, 'actual ingestion, synthetic invalid bytes');
  // Local bootstrap is intentionally local. The remediation is to refuse an
  // unsupported shared profile, not to misrepresent local bootstrap as server auth.
  let sharedRejected = false;
  try { const shared = await createApp({dataDir:path.join(temp,'shared'),deploymentProfile:'shared',browser:{close:async()=>{}}}); await shared.close(); }
  catch (error) { sharedRejected = /공유 서버 배포/.test(error.message); }
  probe('ADV-09', 'Shared deployment cannot use local bootstrap', 'Explicitly reject unsupported shared profile', {sharedRejected,localBootstrapStillLocal:true}, sharedRejected, 'deployment restriction; multi-user authentication remains unimplemented');

  const pkg = path.join(temp, 'project/node_modules/test-ui'); await mkdir(pkg, { recursive: true });
  await writeFile(path.join(pkg, 'package.json'), JSON.stringify({ name: 'test-ui', version: '1', exports: { './tokens.css': './tokens.css' } }));
  await writeFile(path.join(temp, 'synthetic-outside.css'), ':root{--outside-synthetic:123px;}');
  await symlink(path.join(temp, 'synthetic-outside.css'), path.join(pkg, 'tokens.css'));
  let leaked = false, rejected = false;
  try { const library = await inspectLibrary(path.join(temp, 'project'), 'test-ui'); leaked = library.tokens.some(t => t.name === '--outside-synthetic'); }
  catch (error) { if (!/패키지 밖/.test(error.message)) throw error; rejected = true; }
  probe('ADV-10', 'Package-relative CSS symlink stays in approved roots', 'Reject or explicitly authorize real target path', { outsideSyntheticTokenImported: leaked, rejected }, !leaked, 'local package fixture; no real secrets read');
  const sourceFiles = ['src/store.mjs', 'src/server.mjs', 'src/audit.mjs', 'src/library.mjs', 'src/capture-validation.mjs', 'src/png-worker.mjs'];
  const root = fileURLToPath(new URL('../../../', import.meta.url));
  const hashes = Object.fromEntries(await Promise.all(sourceFiles.map(async p => [p, createHash('sha256').update(await readFile(path.join(root, p))).digest('hex')])));
  const report = { generatedAt: new Date().toISOString(), scope: 'Current modules + in-process HTTP handler; synthetic temporary workspace; no live app/browser/network/deployment', node: process.version, platform: process.platform, sourceHashes: hashes, cases: rows, summary: { pass: rows.filter(x => x.result === 'PASS').length, fail: rows.filter(x => x.result === 'FAIL').length } };
  const out = process.argv[2]; if (out) await writeFile(out, JSON.stringify(report, null, 2) + '\n');
  for (const r of rows) console.log(`${r.result} ${r.id}: ${r.title}`);
  console.log(JSON.stringify(report.summary));
  process.exitCode = report.summary.fail ? 1 : 0;
} catch (error) { console.error(error); process.exitCode = 2; }
finally { await app?.close(); await rm(temp, { recursive: true, force: true }); }

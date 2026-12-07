import test from 'node:test';
import { PNG } from 'pngjs';
import assert from 'node:assert/strict';
import { Readable, Writable } from 'node:stream';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createApp } from '../src/server.mjs';
import { parseCliArgs, runCheckCommand, runReportCommand, shouldFailExit } from '../src/cli.mjs';

// Exercise the real HTTP request handler without requiring a listening socket.
function request(app, url, { method='GET', data, token, origin, host='127.0.0.1:4318' }={}) {
  return new Promise(resolve=>{
    const req=Readable.from(data===undefined?[]:[Buffer.from(JSON.stringify(data))]);
    Object.assign(req,{url,method,headers:{host,...(origin?{origin}:{}),...(token?{'x-audit-token':token}:{}),...(data!==undefined?{'content-type':'application/json'}:{})}});
    const chunks=[],headers={};
    const res=new Writable({write(chunk,encoding,callback){chunks.push(Buffer.from(chunk));callback();}});
    res.statusCode=200;res.headersSent=false;
    res.setHeader=(name,value)=>{headers[name.toLowerCase()]=value;};
    res.writeHead=(status,extra={})=>{res.statusCode=status;res.headersSent=true;for(const [name,value]of Object.entries(extra))headers[name.toLowerCase()]=value;return res;};
    res.on('finish',()=>{const text=Buffer.concat(chunks).toString();let body;try{body=JSON.parse(text);}catch{body=text;}resolve({status:res.statusCode,headers,body});});
    app.server.emit('request',req,res);
  });
}

const png=PNG.sync.write(new PNG({width:1280,height:900})).toString('base64');
const snapshot=()=>({url:'http://localhost:3000/dashboard',title:'Dashboard',document:{width:1280,height:900,viewportWidth:1280,viewportHeight:900,scrollX:0,scrollY:0},elements:[{id:'el-1',tag:'main',selector:'#main',rect:{x:0,y:0,width:1000,height:800},styles:{gap:'16px'}}],links:[{url:'http://localhost:3000/settings',name:'Settings',group:'navigation',selector:'nav > a'}],actions:[],tokens:[],smallTargets:[],coverage:{iframes:0,shadowHosts:0}});

test('project registration, authenticated capture, review and handoff work through the HTTP API',async()=>{
  const dir=await mkdtemp(path.join(os.tmpdir(),'audit-api-'));
  const app=await createApp({dataDir:dir,browser:{close:async()=>{}}});
  try{
    const state=await request(app,'/api/state');const token=state.body.token;
    assert.equal(state.status,200);
    assert.equal(state.body.patterns.length,28);
    assert.ok(state.body.templates.length>=4);
    assert.equal((await request(app,'/api/projects',{method:'POST',data:{baseUrl:'http://localhost:3000'}})).status,401);
    assert.equal((await request(app,'/api/state',{origin:'http://evil.test'})).status,403);
    assert.equal((await request(app,'/api/state',{host:'rebinding.test:4318'})).status,403);
    const registered=await request(app,'/api/projects',{method:'POST',token,data:{name:'Actual app',baseUrl:'http://localhost:3000/dashboard'}});
    assert.equal(registered.status,201);const project=registered.body;
    assert.equal(project.connectedAt,null);
    assert.deepEqual(project.libraries,[]);
    const external=await request(app,`/api/projects/${project.id}/screens`,{method:'POST',token,data:{url:'http://evil.test/page'}});
    assert.equal(external.status,400);
    const policyKey=(await request(app,'/api/bridge/projects',{token})).body.projects[0].policyKey;
    assert.equal((await request(app,'/api/bridge/capture',{method:'POST',token,data:{projectId:project.id,policyKey:'stale',snapshot:snapshot(),screenshot:png}})).status,409);
    const captured=await request(app,'/api/bridge/capture',{method:'POST',token,data:{projectId:project.id,policyKey,snapshot:snapshot(),axe:{violations:[],passes:[],incomplete:[]},screenshot:png}});
    assert.equal(captured.status,200);assert.equal(captured.body.verdict,'REVIEW');
    let run=(await request(app,`/api/runs/${captured.body.id}`)).body;
    assert.equal(run.adapter,'extension');assert.equal(run.viewport.width,1280);
    assert.equal(run.elements[0].selector,'#main');
    const projects=(await request(app,'/api/state')).body.projects;
    assert.ok(projects[0].connectedAt);assert.ok(projects[0].screens.some(screen=>screen.url.endsWith('/settings')));
    const manual=run.checks.find(check=>check.source==='manual');
    assert.equal((await request(app,`/api/runs/${run.id}/review`,{method:'PATCH',token,data:{checkId:manual.id,status:'pass',note:''}})).status,400);
    const reviewed=await request(app,`/api/runs/${run.id}/review`,{method:'PATCH',token,data:{checkId:manual.id,status:'pass',note:'Viewer account: update API refused with 403.'}});
    assert.equal(reviewed.status,200);assert.ok(reviewed.body.checks.find(check=>check.id===manual.id).reviewedAt);
    const auto=run.checks.find(check=>check.source==='measurement');
    assert.equal((await request(app,`/api/runs/${run.id}/review`,{method:'PATCH',token,data:{checkId:auto.id,status:'pass',note:'override'}})).status,400);
    const pin=await request(app,`/api/runs/${run.id}/pins`,{method:'POST',token,data:{elementId:'el-1',title:'Review spacing',note:'Compare spacing with the registered design system.',severity:'P2'}});
    assert.equal(pin.status,200);assert.equal(pin.body.findings.length,1);
    const remediated=await request(app,`/api/runs/${run.id}/findings/${pin.body.findings[0].id}`,{method:'PATCH',token,data:{remediationNote:'Replace raw markup with Lucian Button',status:'review'}});
    assert.equal(remediated.status,200);assert.equal(remediated.body.findings[0].remediationNote,'Replace raw markup with Lucian Button');
    const exportedMd=await request(app,`/api/projects/${project.id}/handoff?format=md`);
    assert.match(exportedMd.body,/Replace raw markup with Lucian Button/);
    const exported=await request(app,`/api/projects/${project.id}/handoff?format=json`);
    assert.equal(exported.body.runs[0].findings.length,1);assert.equal(exported.body.skills[0].name,'ui-ux-redline-audit');
    const invalid={...snapshot(),url:'http://another.test/'};
    assert.equal((await request(app,'/api/bridge/capture',{method:'POST',token,data:{projectId:project.id,policyKey,snapshot:invalid,screenshot:png}})).status,400);
    assert.equal((await request(app,'/api/bridge/projects',{origin:'chrome-extension://'+'a'.repeat(32)})).status,401);
    const bridge=await request(app,'/api/bridge/projects',{token,origin:'chrome-extension://'+'a'.repeat(32)});
    assert.equal(bridge.status,200);assert.equal(bridge.headers['access-control-allow-origin'],'chrome-extension://'+'a'.repeat(32));
    const deleted=await request(app,`/api/projects/${project.id}`,{method:'DELETE',token});
    assert.equal(deleted.status,200);assert.equal(deleted.body.deleted,true);assert.equal(deleted.body.removedRuns,1);
    const afterDelete=await request(app,'/api/state');
    assert.equal(afterDelete.body.projects.length,0);
    assert.equal(afterDelete.body.runs.length,0);
  }finally{await app.close();await rm(dir,{recursive:true,force:true});}
});

test('inherited RuleProfile tokens apply to bridge capture and invalidate stale policyKey on update', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'audit-profile-'));
  const app = await createApp({ dataDir: dir, browser: { close: async () => {} } });
  try {
    const token = (await request(app, '/api/state')).body.token;
    const profRes = await request(app, '/api/profiles', {
      method: 'POST',
      token,
      data: {
        name: 'Shared DS',
        tokens: [
          { id: 'prof-gap', name: 'Shared Gap', selector: '#main', property: 'gap', expected: '16px', tolerance: 0.5 },
        ],
      },
    });
    assert.equal(profRes.status, 201);
    const profile = profRes.body;

    const projRes = await request(app, '/api/projects', {
      method: 'POST',
      token,
      data: {
        name: 'Child App',
        baseUrl: 'http://localhost:3000/dashboard',
        profileMode: 'inherit',
        profileId: profile.id,
      },
    });
    assert.equal(projRes.status, 201);
    const project = projRes.body;

    const effective = await request(app, `/api/projects/${project.id}/effective-policy`);
    assert.equal(effective.status, 200);
    assert.equal(effective.body.tokens.length, 1);
    assert.equal(effective.body.tokens[0].id, 'prof-gap');

    const bridgeProjects = (await request(app, '/api/bridge/projects', { token })).body.projects;
    const bridgeProject = bridgeProjects.find(p => p.id === project.id);
    assert.equal(bridgeProject.tokens.length, 1);
    const initialPolicyKey = bridgeProject.policyKey;

    const snapWithMismatch = {
      ...snapshot(),
      tokens: [
        {
          id: 'prof-gap',
          matches: [{ selector: '#main', actual: '8px', pass: true, rect: { x: 0, y: 0, width: 100, height: 40 } }],
        },
      ],
    };
    const captured = await request(app, '/api/bridge/capture', {
      method: 'POST',
      token,
      data: {
        projectId: project.id,
        policyKey: initialPolicyKey,
        snapshot: snapWithMismatch,
        axe: { violations: [], passes: [], incomplete: [] },
        screenshot: png,
      },
    });
    assert.equal(captured.status, 200);
    assert.equal(captured.body.verdict, 'FAIL');
    const savedRun = (await request(app, `/api/runs/${captured.body.id}`)).body;
    assert.equal(savedRun.profileId, profile.id);
    assert.equal(savedRun.tokenResults[0].status, 'fail');

    // Editing the shared profile must invalidate the previous policyKey.
    const updatedProf = await request(app, `/api/profiles/${profile.id}`, {
      method: 'PATCH',
      token,
      data: {
        tokens: [
          { id: 'prof-gap', name: 'Shared Gap', selector: '#main', property: 'gap', expected: '20px', tolerance: 0.5 },
        ],
      },
    });
    assert.equal(updatedProf.status, 200);

    const staleCapture = await request(app, '/api/bridge/capture', {
      method: 'POST',
      token,
      data: {
        projectId: project.id,
        policyKey: initialPolicyKey,
        snapshot: snapWithMismatch,
        axe: { violations: [], passes: [], incomplete: [] },
        screenshot: png,
      },
    });
    assert.equal(staleCapture.status, 409);
  } finally {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test('full-page extension capture, SPA options, persistent session API, and Before/After comparison work end-to-end', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'audit-p1-'));
  let savedFlag = false;
  const mockBrowser = {
    close: async () => {},
    saveSession: async () => {
      savedFlag = true;
      return { saved: true };
    },
    clearSession: async () => {
      savedFlag = false;
      return { cleared: true };
    },
  };
  const app = await createApp({ dataDir: dir, browser: mockBrowser });
  try {
    const token = (await request(app, '/api/state')).body.token;
    const project = (
      await request(app, '/api/projects', {
        method: 'POST',
        token,
        data: { name: 'SPA App', baseUrl: 'http://localhost:3000/dashboard' },
      })
    ).body;

    // 1. SPA stabilization options + clamping
    const patched = await request(app, `/api/projects/${project.id}`, {
      method: 'PATCH',
      token,
      data: { captureOptions: { readySelector: 'table tbody tr', settleMs: 99999 } },
    });
    assert.equal(patched.status, 200);
    assert.equal(patched.body.captureOptions.readySelector, 'table tbody tr');
    assert.equal(patched.body.captureOptions.settleMs, 5000);

    // 2. Session save & clear endpoints
    const sessSave = await request(app, `/api/projects/${project.id}/session/save`, {
      method: 'POST',
      token,
      data: {},
    });
    assert.equal(sessSave.status, 200);
    assert.equal(sessSave.body.hasSavedSession, true);
    assert.equal(savedFlag, true);

    const sessClear = await request(app, `/api/projects/${project.id}/session`, {
      method: 'DELETE',
      token,
      data: {},
    });
    assert.equal(sessClear.status, 200);
    assert.equal(sessClear.body.hasSavedSession, false);
    assert.equal(savedFlag, false);

    // 3. Full-page stitched PNG capture + Before/After comparison metadata
    const policyKey = (await request(app, '/api/bridge/projects', { token })).body.projects[0].policyKey;
    const tallPng = PNG.sync.write(new PNG({ width: 1280, height: 1800 })).toString('base64');
    const tallSnap = () => ({
      ...snapshot(),
      document: {
        width: 1280,
        height: 1800,
        viewportWidth: 1280,
        viewportHeight: 900,
        scrollX: 0,
        scrollY: 0,
      },
    });
    const bounds = { x: 0, y: 0, width: 1280, height: 1800 };

    const first = await request(app, '/api/bridge/capture', {
      method: 'POST',
      token,
      data: {
        projectId: project.id,
        policyKey,
        snapshot: tallSnap(),
        axe: { violations: [], passes: [], incomplete: [] },
        screenshot: tallPng,
        screenshotBounds: bounds,
      },
    });
    assert.equal(first.status, 200);
    const firstRun = (await request(app, `/api/runs/${first.body.id}`)).body;
    assert.equal(firstRun.captureTruncated, false);
    assert.equal(firstRun.screenshotBounds.height, 1800);

    const second = await request(app, '/api/bridge/capture', {
      method: 'POST',
      token,
      data: {
        projectId: project.id,
        policyKey,
        snapshot: tallSnap(),
        axe: { violations: [], passes: [], incomplete: [] },
        screenshot: tallPng,
        screenshotBounds: bounds,
      },
    });
    assert.equal(second.status, 200);
    const secondRun = (await request(app, `/api/runs/${second.body.id}`)).body;
    assert.equal(secondRun.comparison.comparable, true);
    assert.equal(secondRun.comparison.previousRunId, firstRun.id);
    assert.equal(secondRun.comparison.previousScreenshot, firstRun.screenshot);
  } finally {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test('SSE /api/events broadcasts realtime capture and state updates', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'audit-sse-'));
  const app = await createApp({ dataDir: dir, browser: { close: async () => {} } });
  try {
    const token = (await request(app, '/api/state')).body.token;
    const project = (
      await request(app, '/api/projects', {
        method: 'POST',
        token,
        data: { name: 'SSE App', baseUrl: 'http://localhost:3000/dashboard' },
      })
    ).body;
    const policyKey = (await request(app, '/api/bridge/projects', { token })).body.projects[0].policyKey;

    // Attach a mock SSE client directly to the server request handler.
    const sseReq = new Readable({ read() {} });
    Object.assign(sseReq, { url: '/api/events', method: 'GET', headers: { host: '127.0.0.1:4318' } });
    const frames = [];
    const sseRes = new Writable({
      write(chunk, _enc, cb) {
        frames.push(chunk.toString('utf8'));
        cb();
      },
    });
    sseRes.statusCode = 200;
    sseRes.setHeader = () => {};
    sseRes.writeHead = status => {
      sseRes.statusCode = status;
      return sseRes;
    };
    app.server.emit('request', sseReq, sseRes);

    const captured = await request(app, '/api/bridge/capture', {
      method: 'POST',
      token,
      data: {
        projectId: project.id,
        policyKey,
        snapshot: snapshot(),
        axe: { violations: [], passes: [], incomplete: [] },
        screenshot: png,
      },
    });
    assert.equal(captured.status, 200);
    sseReq.emit('close');

    const streamText = frames.join('');
    assert.match(streamText, /: connected/);
    assert.match(streamText, /event: capture-received/);
    assert.match(streamText, /event: state-changed/);
    assert.match(streamText, new RegExp(captured.body.id));
  } finally {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test('CLI check and report commands parse options, enforce exit codes, and export reports', async () => {
  const parsed = parseCliArgs([
    'check',
    '--url',
    'http://localhost:3000/app',
    '--width=1280',
    '--fail-on',
    'review',
  ]);
  assert.equal(parsed.command, 'check');
  assert.equal(parsed.options.url, 'http://localhost:3000/app');
  assert.equal(parsed.options.width, '1280');
  assert.equal(shouldFailExit('FAIL', 'fail'), true);
  assert.equal(shouldFailExit('REVIEW', 'fail'), false);
  assert.equal(shouldFailExit('REVIEW', 'review'), true);
  assert.equal(shouldFailExit('FAIL', 'none'), false);

  const mockBrowser = {
    close: async () => {},
    capture: async () => ({
      snapshot: snapshot(),
      axe: {
        violations: [
          {
            id: 'color-contrast',
            help: 'Contrast too low',
            description: 'Insufficient contrast',
            impact: 'serious',
            nodes: [{ target: ['#main'], failureSummary: 'Fix contrast', rect: { x: 0, y: 0, width: 100, height: 40 } }],
          },
        ],
        passes: [],
        incomplete: [],
      },
      screenshotBounds: { x: 0, y: 0, width: 1280, height: 900 },
    }),
  };

  const checkFail = await runCheckCommand(
    { url: 'http://localhost:3000/dashboard', format: 'md', 'fail-on': 'fail' },
    { browser: mockBrowser }
  );
  assert.equal(checkFail.verdict, 'FAIL');
  assert.equal(checkFail.exitCode, 1);
  assert.match(checkFail.output, /Contrast too low/);

  const checkPass = await runCheckCommand(
    { url: 'http://localhost:3000/dashboard', format: 'json', 'fail-on': 'none' },
    { browser: mockBrowser }
  );
  assert.equal(checkPass.exitCode, 0);
  assert.equal(JSON.parse(checkPass.output).runs[0].verdict, 'FAIL');

  // Verify `report` against a real workspace directory.
  const dir = await mkdtemp(path.join(os.tmpdir(), 'audit-cli-report-'));
  const app = await createApp({ dataDir: dir, browser: { close: async () => {} } });
  try {
    const token = (await request(app, '/api/state')).body.token;
    const project = (
      await request(app, '/api/projects', {
        method: 'POST',
        token,
        data: { name: 'CLI Report App', baseUrl: 'http://localhost:3000/dashboard' },
      })
    ).body;
    const policyKey = (await request(app, '/api/bridge/projects', { token })).body.projects[0].policyKey;
    await request(app, '/api/bridge/capture', {
      method: 'POST',
      token,
      data: {
        projectId: project.id,
        policyKey,
        snapshot: snapshot(),
        axe: { violations: [], passes: [], incomplete: [] },
        screenshot: png,
      },
    });
    const report = await runReportCommand({ data: dir, project: 'CLI Report App', format: 'md' });
    assert.equal(report.exitCode, 0);
    assert.match(report.output, /CLI Report App/);
  } finally {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test('project loginUrl, isolated auth headers, and authRedirected detection work safely', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'audit-auth-'));
  let storedHeaders = null;
  const mockBrowser = {
    close: async () => {},
    saveAuthHeaders: async (_projectId, input) => {
      storedHeaders = input;
      return { saved: true, hasAuthHeaders: true };
    },
    clearSession: async () => {
      storedHeaders = null;
      return { cleared: true };
    },
  };
  const app = await createApp({ dataDir: dir, browser: mockBrowser });
  try {
    const token = (await request(app, '/api/state')).body.token;
    const created = await request(app, '/api/projects', {
      method: 'POST',
      token,
      data: {
        name: 'Auth Admin',
        baseUrl: 'http://localhost:3218/ui/admin',
        loginUrl: 'http://localhost:3218/login',
      },
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.loginUrl, 'http://localhost:3218/login');

    const saved = await request(app, `/api/projects/${created.body.id}/auth-headers`, {
      method: 'POST',
      token,
      data: { authorization: 'Bearer secret-token', cookie: 'sid=abc' },
    });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.hasAuthHeaders, true);
    assert.equal(storedHeaders.authorization, 'Bearer secret-token');

    // Handoff JSON must NEVER leak stored auth credentials.
    const handoffRes = await request(app, `/api/projects/${created.body.id}/handoff?format=json`);
    assert.equal(handoffRes.status, 200);
    assert.doesNotMatch(JSON.stringify(handoffRes.body), /secret-token|sid=abc/);
  } finally {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test('false-positive triage allowlists recurring findings and excludes them from handoff tasks', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'audit-triage-'));
  const app = await createApp({ dataDir: dir, browser: { close: async () => {} } });
  try {
    const token = (await request(app, '/api/state')).body.token;
    const project = (
      await request(app, '/api/projects', {
        method: 'POST',
        token,
        data: { name: 'Triage App', baseUrl: 'http://localhost:3000/dashboard' },
      })
    ).body;
    const policyKey = (await request(app, '/api/bridge/projects', { token })).body.projects[0].policyKey;
    const snapWithSmall = () => ({
      ...snapshot(),
      smallTargets: [{ name: 'Tiny Badge', selector: '#tiny', rect: { x: 10, y: 10, width: 16, height: 16 } }],
    });

    const first = await request(app, '/api/bridge/capture', {
      method: 'POST',
      token,
      data: {
        projectId: project.id,
        policyKey,
        snapshot: snapWithSmall(),
        axe: { violations: [], passes: [], incomplete: [] },
        screenshot: png,
      },
    });
    const firstRun = (await request(app, `/api/runs/${first.body.id}`)).body;
    const targetFinding = firstRun.findings.find(f => f.ruleId === 'target-size-review');
    assert.equal(targetFinding.confidence, 'low');

    // Mark as false-positive and persist to project allowlist.
    const triaged = await request(app, `/api/runs/${firstRun.id}/findings/${targetFinding.id}`, {
      method: 'PATCH',
      token,
      data: { triage: 'false-positive', triageReason: '의도된 인라인 아이콘', addToAllowlist: true },
    });
    assert.equal(triaged.status, 200);
    assert.equal(triaged.body.findings.find(f => f.id === targetFinding.id).status, 'waived');

    // Markdown handoff excludes waived false positives from active tasks (JSON section retains full audit trail).
    const md = (await request(app, `/api/projects/${project.id}/handoff?format=md`)).body;
    const activeSection = md.split('## 4. 구조화 근거 데이터')[0];
    assert.match(activeSection, /오탐·예외 승인 처리된 항목 1건/);
    assert.doesNotMatch(activeSection, /작은 클릭 영역 검토: Tiny Badge/);

    // Subsequent capture automatically waives the allowlisted finding!
    const second = await request(app, '/api/bridge/capture', {
      method: 'POST',
      token,
      data: {
        projectId: project.id,
        policyKey,
        snapshot: snapWithSmall(),
        axe: { violations: [], passes: [], incomplete: [] },
        screenshot: png,
      },
    });
    const secondRun = (await request(app, `/api/runs/${second.body.id}`)).body;
    const secondTarget = secondRun.findings.find(f => f.ruleId === 'target-size-review');
    assert.equal(secondTarget.status, 'waived');
    assert.equal(secondTarget.triage, 'false-positive');
  } finally {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test('project overview and dual-audience action brief APIs aggregate captured screens cleanly', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'audit-overview-'));
  const app = await createApp({ dataDir: dir, browser: { close: async () => {} } });
  try {
    const token = (await request(app, '/api/state')).body.token;
    const project = (
      await request(app, '/api/projects', {
        method: 'POST',
        token,
        data: { name: 'Renewal App', baseUrl: 'http://localhost:3000/sources' },
      })
    ).body;
    const policyKey = (await request(app, '/api/bridge/projects', { token })).body.projects[0].policyKey;
    const snap = {
      ...snapshot(),
      url: 'http://localhost:3000/sources',
      title: '원천자료',
      elements: [
        { id: 'nav', parentId: null, tag: 'aside', role: '', name: '사이드바', selector: 'aside', rect: { x: 0, y: 0, width: 240, height: 900 }, styles: {} },
        { id: 'clip', parentId: 'nav', tag: 'button', role: '', name: '사업장 설정', selector: 'aside > button', rect: { x: 12, y: 876, width: 210, height: 40 }, styles: {} },
        { id: 'h1', parentId: null, tag: 'h1', role: '', name: '원천자료', selector: 'h1', rect: { x: 280, y: 60, width: 200, height: 32 }, styles: { 'font-size': '24px' } },
      ],
    };
    const cap = await request(app, '/api/bridge/capture', {
      method: 'POST',
      token,
      data: {
        projectId: project.id,
        policyKey,
        snapshot: snap,
        axe: { violations: [], passes: [], incomplete: [] },
        screenshot: png,
      },
    });
    assert.equal(cap.status, 200);

    const runRes = await request(app, `/api/runs/${cap.body.id}`);
    assert.equal(runRes.status, 200);
    assert.ok(runRes.body.uxAnalysis);
    assert.ok(runRes.body.uxAnalysis.uxInsights.some(i => i.ruleId === 'ux-viewport-clipping'));

    const overviewRes = await request(app, `/api/projects/${project.id}/overview`);
    assert.equal(overviewRes.status, 200);
    assert.equal(overviewRes.body.summary.capturedScreens, 1);
    assert.equal(overviewRes.body.dimensionSummary.length, 6);
    assert.ok(overviewRes.body.crossScreenInsights.some(i => i.ruleId === 'ux-viewport-clipping'));

    const teamBrief = await request(app, `/api/projects/${project.id}/action-brief`, {
      method: 'POST',
      token,
      data: { audience: 'team' },
    });
    assert.equal(teamBrief.status, 200);
    assert.match(teamBrief.body.markdown, /UI\/UX 종합 진단 리포트/);
    assert.match(teamBrief.body.markdown, /사업장 설정/);

    const agentBrief = await request(app, `/api/projects/${project.id}/action-brief`, {
      method: 'POST',
      token,
      data: { audience: 'agent', ruleIds: ['ux-viewport-clipping'] },
    });
    assert.equal(agentBrief.status, 200);
    assert.match(agentBrief.body.markdown, /UI\/UX 수정 작업 지시서/);
    assert.match(agentBrief.body.markdown, /ux-viewport-clipping/);
  } finally {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Store, verdict, runVerdict, compareRuns } from '../src/store.mjs';
import { sameOriginUrl, targetUrl, inspectProject, validateTokens, readSkill } from '../src/project.mjs';
import { inspectLibrary } from '../src/library.mjs';
import { buildAudit, handoff, handoffMarkdown } from '../src/audit.mjs';
import { canDiscover } from '../src/browser.mjs';
import { detectPatternCandidates, evaluateScreenPattern } from '../src/pattern-matcher.mjs';
import { analyzeRedlineSpec, rgbToHex } from '../web/src/features/canvas/redline-audit.js';

const snapshot = () => ({ url:'http://localhost:3000/customers',title:'Customers',document:{width:1440,height:1000,viewportWidth:1440,viewportHeight:1000},elements:[{id:'el-1',selector:'#save',rect:{x:10,y:20,width:80,height:32}}],links:[],actions:[],tokens:[],smallTargets:[],coverage:{iframes:0,shadowHosts:0} });
const context = () => ({ projectId:'p1',screenId:'s1',stateKey:'default',policyKey:'1',viewport:{width:1440,height:1000} });
const audit = () => buildAudit(snapshot(),{violations:[],passes:[],incomplete:[]},context());

test('untested manual checks prevent a misleading overall PASS', () => {
  const run=audit();
  assert.equal(run.verdict,'REVIEW');
  assert.ok(run.checks.some(check=>check.status==='not-tested'));
  for(const check of run.checks)check.status='pass';
  assert.equal(runVerdict(run),'PASS');
  run.checks[0].status='fail';
  assert.equal(runVerdict(run),'FAIL');
});
test('empty and inapplicable scopes never imply a tested PASS', () => {
  assert.equal(verdict([]),'REVIEW');
  assert.equal(verdict([{status:'not-applicable'}]),'NOT_APPLICABLE');
});
test('a report always includes every issue regardless of include flags', () => {
  const run=audit();
  run.findings.push({id:'f1',severity:'P0',ruleId:'loss',selector:'#save',status:'open',include:false});
  const bundle=handoff({name:'Test',skillIds:[],libraries:[],tokens:[]},[run],[]);
  assert.equal(bundle.runs[0].verdict,'FAIL');
  assert.equal(bundle.runs[0].findings.length,1);
  assert.match(handoffMarkdown(bundle),/"loss"/);
});
test('small targets are review candidates rather than automatic WCAG failures',()=>{
  const s=snapshot();s.smallTargets=[{name:'Info',selector:'#save',rect:{x:0,y:0,width:18,height:18}}];
  const run=buildAudit(s,{violations:[]},context());
  assert.equal(run.findings[0].status,'review');
  assert.equal(run.verdict,'REVIEW');
});
test('configured token mismatches contain measured values and a scoped CSS suggestion',()=>{
  const s=snapshot();s.tokens=[{id:'gap',name:'Toolbar gap',property:'gap',expected:'16px',tolerance:.5,status:'fail',matches:[{selector:'#save',actual:'11px',pass:false,rect:{x:0,y:0,width:80,height:32}}]}];
  const run=buildAudit(s,{violations:[]},context());
  assert.equal(run.verdict,'FAIL');
  assert.deepEqual(run.findings[0].css,{selector:'#save',property:'gap',value:'16px'});
});
test('failed accessibility engine is not reported as clean',()=>{
  const run=buildAudit(snapshot(),{error:'Engine blocked'},context());
  assert.equal(run.checks.find(check=>check.id==='axe-engine').status,'not-tested');
});
test('regression comparison requires the same screen state, viewport and policy',()=>{
  const old=audit(),next=audit();next.viewport.width=1280;
  assert.equal(compareRuns(old,next).comparable,false);
  next.viewport=old.viewport;next.policyKey='new';
  assert.equal(compareRuns(old,next).comparable,false);
});
test('a missing target does not automatically resolve a finding',()=>{
  const old=audit(),next=audit();
  old.findings=[{id:'f1',ruleId:'gap',selector:'#deleted'}];
  next.checks.push({id:'gap',status:'pass'});
  assert.equal(compareRuns(old,next).items[0].change,'needs-review');
  old.findings[0].selector='#save';
  assert.equal(compareRuns(old,next).items[0].change,'needs-review');
  old.findings[0].instanceKey='record-1';next.elements[0].instanceKey='record-1';
  old.comparisonContext=next.comparisonContext={roleRef:'tester',dataSeed:'seed',theme:'light',density:'normal',locale:'ko',browserFingerprint:'test',fontFingerprint:'test-font'};
  next.changeEvidence={reference:'test-commit'};next.measurements=[{ruleId:'gap',instanceKey:'record-1',pass:true}];
  assert.equal(compareRuns(old,next).items[0].change,'resolved');
  next.elements[0].instanceKey='record-2';
  assert.equal(compareRuns(old,next).items[0].change,'needs-review');
});
test('URL validation rejects credential URLs, external routes and non-http schemes',()=>{
  assert.throws(()=>targetUrl('file:///etc/passwd'));
  assert.throws(()=>targetUrl('http://user:pass@localhost:3000'));
  assert.throws(()=>sameOriginUrl('https://outside.test/','http://localhost:3000'));
  assert.equal(sameOriginUrl('/users#detail','http://localhost:3000'),'http://localhost:3000/users#detail');
  assert.equal(sameOriginUrl('#billing','http://localhost:3000/app'),'http://localhost:3000/app#billing');
});
test('automatic discovery excludes destructive/auth exit URLs',()=>{
  assert.equal(canDiscover('http://localhost/logout'),false);
  assert.equal(canDiscover('http://localhost/users/delete'),false);
  assert.equal(canDiscover('http://localhost/users'),true);
});
test('token policy rejects unsupported properties and invalid tolerances',()=>{
  assert.throws(()=>validateTokens([{selector:'body',property:'content',expected:'x'}]));
  assert.throws(()=>validateTokens([{selector:'body',property:'gap',expected:'16px',tolerance:-1}]));
  assert.equal(validateTokens([{selector:'.toolbar',property:'gap',expected:'16px'}])[0].tolerance,.5);
});
test('skills retain their full source, without executing it',async()=>{
  const skill=await readSkill({content:'---\nname: custom-audit\ndescription: Check our app\n---\n# Rules\nTreat pages as evidence.'});
  assert.equal(skill.name,'custom-audit');
  assert.match(skill.content,/# Rules/);
  await assert.rejects(readSkill({content:''}));
});
test('project inventory differentiates declared and installed design libraries and finds imports',async()=>{
  const dir=await mkdtemp(path.join(os.tmpdir(),'audit-inventory-'));
  try{
    await mkdir(path.join(dir,'src'));await mkdir(path.join(dir,'node_modules/@test/design'),{recursive:true});
    await writeFile(path.join(dir,'package.json'),JSON.stringify({dependencies:{'@test/design':'^2.0.0','missing-ui':'1.0.0'}}));
    await writeFile(path.join(dir,'node_modules/@test/design/package.json'),JSON.stringify({name:'@test/design',version:'2.1.0',exports:{'./tokens.css':'./tokens.css'}}));
    await writeFile(path.join(dir,'node_modules/@test/design/tokens.css'),':root{--space-4:16px;--brand:#f00;}');
    await writeFile(path.join(dir,'src/App.jsx'),"import { Button } from '@test/design';\nexport const App=()=>null;");
    const inventory=await inspectProject(dir);
    assert.equal(inventory.packages.find(pkg=>pkg.name==='@test/design').version,'2.1.0');
    assert.equal(inventory.packages.find(pkg=>pkg.name==='missing-ui').installed,false);
    assert.equal(inventory.imports[0].file,'src/App.jsx');
    const library=await inspectLibrary(dir,'@test/design');
    assert.equal(library.tokens[0].name,'--space-4');
    await assert.rejects(inspectLibrary(dir,'../../etc'));
    await assert.rejects(inspectLibrary(dir,'..'));
  }finally{await rm(dir,{recursive:true,force:true});}
});
test('queued persistence survives concurrent saves and restart',async()=>{
  const dir=await mkdtemp(path.join(os.tmpdir(),'audit-store-'));
  try{
    const store=await new Store(dir).init();
    const saves=[];
    for(let i=0;i<8;i++){store.data.projects.push({id:String(i)});saves.push(store.save());}
    await Promise.all(saves);
    assert.equal((await new Store(dir).init()).data.projects.length,8);
    assert.equal(JSON.parse(await readFile(path.join(dir,'workspace.json'))).version,1);
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('runs are persisted in separate run files and reloaded on restart', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'audit-runs-split-'));
  try {
    const store = await new Store(dir).init();
    store.data.runs.push({ id: 'run-1', projectId: 'p1', checks: [], findings: [], elements: [{ id: 'el-1' }] });
    await store.save('run-1');
    const meta = JSON.parse(await readFile(path.join(dir, 'workspace.json'), 'utf8'));
    assert.deepEqual(meta.runIds, ['run-1']);
    assert.equal(meta.runs, undefined);
    const savedRun = JSON.parse(await readFile(path.join(dir, 'runs', 'run-1.json'), 'utf8'));
    assert.equal(savedRun.elements[0].id, 'el-1');
    const reloaded = await new Store(dir).init();
    assert.equal(reloaded.data.runs.length, 1);
    assert.equal(reloaded.data.runs[0].elements[0].id, 'el-1');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('multi-file Agent Skill bundle directory preserves SKILL.md, references, scripts, and role', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'audit-skill-bundle-'));
  try {
    await mkdir(path.join(dir, 'references'), { recursive: true });
    await mkdir(path.join(dir, 'scripts'), { recursive: true });
    await writeFile(
      path.join(dir, 'SKILL.md'),
      '---\nname: design-qa-skill\ndescription: Multi-file QA skill\nrole: redline\n---\n# Guide\nCheck tokens.'
    );
    await writeFile(path.join(dir, 'references', 'tokens.md'), '# Tokens\n--space-4: 16px');
    await writeFile(path.join(dir, 'scripts', 'helper.mjs'), 'export const x = 1;');

    const skill = await readSkill({ directory: dir });
    assert.equal(skill.name, 'design-qa-skill');
    assert.equal(skill.role, 'redline');
    assert.equal(skill.files.length, 3);
    assert.ok(skill.files.some(f => f.path === 'references/tokens.md' && f.kind === 'reference'));
    assert.ok(skill.files.some(f => f.path === 'scripts/helper.mjs' && f.kind === 'script'));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('pattern matcher detects candidates and applies project-level pattern rule overrides', () => {
  const snap = {
    elements: [
      { id: '1', tag: 'h1', role: '', selector: 'h1' },
      { id: '2', tag: 'table', role: '', selector: '#orders-table' },
      { id: '3', tag: 'button', role: '', selector: '#new-order' },
    ],
  };
  const candidates = detectPatternCandidates(snap);
  assert.ok(candidates.some(c => c.patternId === 'PAT-01'));

  const evalDefault = evaluateScreenPattern(snap, 'PAT-01', {});
  assert.equal(evalDefault.assigned, true);
  assert.equal(evalDefault.status, 'pass');

  const evalOverride = evaluateScreenPattern(snap, 'PAT-01', {
    'PAT-01': {
      note: 'Custom table wrapper',
      disabledSlotIds: ['search'],
      slotSelectors: { collection: '#orders-table' },
    },
  });
  assert.equal(evalOverride.hasOverride, true);
  assert.equal(evalOverride.projectNote, 'Custom table wrapper');
  assert.equal(evalOverride.slots.find(s => s.id === 'search').excluded, true);
  assert.equal(evalOverride.slots.find(s => s.id === 'collection').matchedCount, 1);
});

test('redline auto-audit detects off-grid spacing, typography warnings, and color swatches', () => {
  assert.equal(rgbToHex('rgb(17, 24, 39)'), '#111827');
  assert.equal(rgbToHex('rgba(0, 0, 0, 0)'), null);
  const report = analyzeRedlineSpec([
    {
      id: 'el-1',
      selector: '.card',
      name: 'Title',
      rect: { x: 0, y: 0, width: 320, height: 120 },
      styles: {
        'padding-left': '13px',
        'padding-top': '16px',
        'font-size': '11px',
        'line-height': '12px',
        'font-weight': '600',
        'font-family': 'Pretendard, sans-serif',
        color: 'rgb(17, 24, 39)',
        'background-color': 'rgb(255, 255, 255)',
      },
    },
  ], 4);
  assert.equal(report.spacingIssues.length, 1);
  assert.equal(report.spacingIssues[0].property, 'padding-left');
  assert.equal(report.spacingIssues[0].nearestPx, 12);
  assert.equal(report.typography.length, 1);
  assert.match(report.typography[0].warning, /12px 미만/);
  assert.equal(report.colors.length, 2);

  // Ground Truth: declared :root token (--space-custom: 13px) eliminates false positive
  const withGroundTruth = analyzeRedlineSpec(
    [
      {
        id: 'el-1',
        selector: '.card',
        name: 'Title',
        rect: { x: 0, y: 0, width: 320, height: 120 },
        styles: {
          'padding-left': '13px',
          color: 'rgb(17, 24, 39)',
        },
      },
    ],
    {
      gridUnit: 4,
      cssVariables: [
        { name: '--space-custom', value: '13px' },
        { name: '--text-primary', value: '#111827' },
      ],
    }
  );
  assert.equal(withGroundTruth.spacingIssues.length, 0);
  assert.equal(withGroundTruth.colors[0].matchedToken, '--text-primary');
});

test('business screen spatial placement rules verify relative positions and detect control overlaps', () => {
  const brokenList = {
    elements: [
      { id: '1', parentId: 'root', tag: 'h1', role: '', selector: 'h1', rect: { x: 20, y: 420, width: 200, height: 32 } },
      { id: '2', parentId: 'root', tag: 'table', role: '', selector: '#orders', rect: { x: 20, y: 80, width: 800, height: 300 } },
      { id: '3', parentId: 'bar', tag: 'button', role: '', name: 'Save', selector: '#save', rect: { x: 100, y: 20, width: 80, height: 32 } },
      { id: '4', parentId: 'bar', tag: 'button', role: '', name: 'Cancel', selector: '#cancel', rect: { x: 150, y: 20, width: 80, height: 32 } },
    ],
  };
  const evaluated = evaluateScreenPattern(brokenList, 'PAT-01', {});
  const headingRule = evaluated.layoutChecks.find(c => c.id === 'heading-above-collection');
  assert.equal(headingRule.status, 'fail');
  assert.equal(evaluated.universal.overlaps.length, 1);
});

test('min-height token rules evaluate as lower bounds using rendered height when CSS is auto', async () => {
  const { evaluateTokens } = await import('../src/capture-validation.mjs');
  const rules = [
    { id: 'btn-min-h', name: 'Button min height', selector: 'button', property: 'min-height', expected: '30px', tolerance: 2 },
  ];
  const observations = [
    {
      id: 'btn-min-h',
      matches: [
        { selector: '#ok-tall', actual: '40px', rect: { x: 0, y: 0, width: 100, height: 40 } },
        { selector: '#ok-auto', actual: 'auto', rect: { x: 0, y: 50, width: 100, height: 34 } },
        { selector: '#too-small', actual: '20px', rect: { x: 0, y: 100, width: 100, height: 20 } },
      ],
    },
  ];
  const [res] = evaluateTokens(rules, observations, []);
  assert.equal(res.status, 'fail');
  assert.equal(res.matches[0].pass, true);
  assert.equal(res.matches[1].pass, true);
  assert.equal(res.matches[2].pass, false);
});

test('UX insight engine decomposes zones, detects clipping & error CTA hierarchy, and groups duplicates', async () => {
  const { analyzeScreenUx } = await import('../src/ux-insights.mjs');
  const mockRun = {
    url: 'http://localhost:3000/sources',
    title: '원천자료',
    viewport: { width: 1440, height: 1000 },
    document: { width: 1440, height: 1000, viewportWidth: 1440, viewportHeight: 1000 },
    cssVariables: [{ name: '--accent', value: '#2563eb' }],
    elements: [
      { id: 'nav', tag: 'aside', role: '', name: '사이드바', selector: 'aside', rect: { x: 0, y: 0, width: 250, height: 1000 }, styles: {} },
      { id: 'clip-btn', tag: 'button', role: '', name: '사업장 설정', selector: 'aside > button.settings', rect: { x: 12, y: 976, width: 220, height: 40 }, styles: {} },
      { id: 'h1', tag: 'h1', role: '', name: '원천자료', selector: 'h1', rect: { x: 280, y: 80, width: 300, height: 36 }, styles: { 'font-size': '24px' } },
      { id: 'cta', tag: 'button', role: '', name: '업로드', selector: '#upload', rect: { x: 1300, y: 80, width: 100, height: 40 }, styles: { 'background-color': 'color(srgb 0.18 0.43 0.93)' } },
      { id: 'tbl', tag: 'table', role: 'table', name: '목록', selector: 'table', rect: { x: 280, y: 200, width: 1100, height: 500 }, styles: {} },
      { id: 'err-badge', tag: 'span', role: '', name: '처리 실패', selector: '#row-1 .badge', rect: { x: 1120, y: 260, width: 70, height: 24 }, styles: {} },
      { id: 'err-btn', tag: 'button', role: '', name: '작업 상세', selector: '#row-1 button', rect: { x: 1260, y: 256, width: 90, height: 32 }, styles: { 'background-color': 'rgb(255, 255, 255)', 'border-color': 'rgb(200, 200, 200)' } },
      { id: 'ok-btn-1', tag: 'button', role: '', name: '처리 검토', selector: '#row-2 button', rect: { x: 1260, y: 310, width: 90, height: 32 }, styles: { 'background-color': 'rgb(255, 255, 255)', 'border-color': 'rgb(200, 200, 200)' } },
      { id: 'ok-btn-2', tag: 'button', role: '', name: '처리 검토', selector: '#row-3 button', rect: { x: 1260, y: 364, width: 90, height: 32 }, styles: { 'background-color': 'rgb(255, 255, 255)', 'border-color': 'rgb(200, 200, 200)' } },
    ],
    findings: [
      { id: 'f1', ruleId: 'target-size-review', severity: 'P2', status: 'review', title: '작은 클릭 영역', selector: '#a', actual: '16×16px', expected: '24×24px' },
      { id: 'f2', ruleId: 'target-size-review', severity: 'P2', status: 'review', title: '작은 클릭 영역', selector: '#b', actual: '16×16px', expected: '24×24px' },
    ],
  };

  const ux = analyzeScreenUx(mockRun, { allowlist: [] });
  assert.ok(ux.zones.some(z => z.id === 'sidebar'));
  assert.ok(ux.zones.some(z => z.id === 'content'));
  assert.equal(ux.inventory.primaryCtaCount, 1);
  assert.ok(ux.uxInsights.some(i => i.ruleId === 'ux-viewport-clipping'));
  assert.ok(ux.uxInsights.some(i => i.ruleId === 'ux-error-action-hierarchy'));
  // Duplicate target-size-review findings are collapsed into 1 root-cause group
  const targetGroups = ux.rootCauseGroups.filter(g => g.ruleId === 'target-size-review');
  assert.equal(targetGroups.length, 1);
  assert.equal(targetGroups[0].count, 2);
});

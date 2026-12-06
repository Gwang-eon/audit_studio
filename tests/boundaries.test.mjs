import test from 'node:test';
import assert from 'node:assert/strict';
import { PNG } from 'pngjs';
import { mkdtemp, mkdir, writeFile, symlink, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { verdict, compareRuns } from '../src/store.mjs';
import { evaluateTokens, validatePng, validateSnapshot } from '../src/capture-validation.mjs';
import { inspectLibrary } from '../src/library.mjs';
import { createApp } from '../src/server.mjs';

test('unknown, stale, frozen and incomplete results never imply a current pass', () => {
  for (const status of ['unverified','execution-error','invented','candidate','not-run']) assert.equal(verdict([{status}]),'REVIEW');
  for (const freshness of ['stale','unknown','frozen']) assert.equal(verdict([{status:'pass',freshness}]),'REVIEW');
  assert.equal(verdict([{status:'fail',freshness:'stale'}]),'REVIEW');
  assert.equal(verdict([{status:'fail',freshness:'current'},{status:'unverified'}]),'FAIL');
});
test('comparison rejects cross-project runs even with identical URLs', () => {
  const a={projectId:'a',url:'http://localhost',viewport:{width:100,height:100},stateKey:'a',policyKey:'p',findings:[],elements:[],checks:[]};
  assert.equal(compareRuns(a,{...a,projectId:'b'}).comparable,false);
});
test('token evaluation ignores collector expected/pass and leaves missing obligations untested', () => {
  const rules=[{id:'gap',property:'gap',expected:'16px',tolerance:.5}];
  const observed=[{id:'gap',expected:'8px',status:'pass',matches:[{selector:'#a',actual:'8px',pass:true,rect:{x:0,y:0,width:1,height:1}}]}];
  assert.equal(evaluateTokens(rules,observed)[0].status,'fail');
  assert.equal(evaluateTokens(rules,[])[0].status,'not-tested');
  assert.throws(()=>evaluateTokens(rules,[...observed,...observed]));
  assert.throws(()=>evaluateTokens(rules,[{id:'unregistered',matches:[]}]));
});
test('PNG decoding verifies bytes, CRC, bounds and DPR, and rejects excessive dimensions before decoding', async () => {
  const png=PNG.sync.write(new PNG({width:20,height:10}));
  const bounds={x:0,y:0,width:10,height:5};
  assert.equal((await validatePng(png,bounds,2)).validated,true);
  await assert.rejects(validatePng(png,bounds,1),/크기/);
  await assert.rejects(validatePng(png,{...bounds,width:-1},2));
  const corrupt=Buffer.from(png);corrupt[corrupt.length-1]^=1;
  await assert.rejects(validatePng(corrupt,bounds,2),/디코딩/);
  const bomb=Buffer.from(png);bomb.writeUInt32BE(100000,16);bomb.writeUInt32BE(100000,20);
  await assert.rejects(validatePng(bomb,{...bounds,width:100000,height:100000},1),/픽셀 한도/);
  await assert.rejects(validatePng(Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),Buffer.alloc(16)]),bounds,2));
});
test('negative or nonfinite viewport is rejected before storage', () => {
  const s={elements:[],links:[],actions:[],tokens:[],smallTargets:[],document:{width:100,height:100,viewportWidth:-1,viewportHeight:100},coverage:{iframes:0,shadowHosts:0}};
  assert.throws(()=>validateSnapshot(s));s.document.viewportWidth=NaN;assert.throws(()=>validateSnapshot(s));
  s.document.viewportWidth=100;assert.doesNotThrow(()=>validateSnapshot(s));
});
test('shared server profile cannot start with local bootstrap authentication', async () => {
  await assert.rejects(createApp({deploymentProfile:'shared'}),/공유 서버 배포/);
});
test('library importer rejects CSS symlinks escaping the package root', async () => {
  const dir=await mkdtemp(path.join(os.tmpdir(),'audit-path-'));
  try {
    const root=path.join(dir,'node_modules/test-ui');await mkdir(root,{recursive:true});
    await writeFile(path.join(root,'package.json'),JSON.stringify({name:'test-ui',version:'1',exports:{'./tokens.css':'./tokens.css'}}));
    await writeFile(path.join(dir,'outside.css'),':root{--outside:1px;}');
    await symlink(path.join(dir,'outside.css'),path.join(root,'tokens.css'));
    await assert.rejects(inspectLibrary(dir,'test-ui'),/패키지 밖/);
  } finally {await rm(dir,{recursive:true,force:true});}
});

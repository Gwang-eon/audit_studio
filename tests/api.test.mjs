import test from 'node:test';
import { PNG } from 'pngjs';
import assert from 'node:assert/strict';
import { Readable, Writable } from 'node:stream';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createApp } from '../src/server.mjs';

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

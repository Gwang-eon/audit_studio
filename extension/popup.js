const $ = id => document.getElementById(id);
let projects = [];
const saved = await chrome.storage.local.get(['server','token','projectId']);
if (saved.server) $('server').value = saved.server;
if (saved.token) $('token').value = saved.token;
const status = value => { $('status').textContent = value; };
function serverUrl() {
  const url = new URL($('server').value);
  if (url.protocol !== 'http:' || !['127.0.0.1','localhost'].includes(url.hostname) || url.port !== '4318' || url.username || url.password) throw new Error('기본 확장은 http://127.0.0.1:4318 또는 http://localhost:4318에 연결합니다.');
  return url.origin;
}
async function request(route, data) {
  const response = await fetch(serverUrl() + route, { method: data ? 'POST' : 'GET', headers: { Authorization: `Bearer ${$('token').value}`, ...(data ? {'Content-Type':'application/json'} : {}) }, ...(data ? {body:JSON.stringify(data)} : {}) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Studio 연결 실패');
  return result;
}
async function connect() {
  try {
    status('로컬 Studio 연결 중…');
    projects = (await request('/api/bridge/projects')).projects;
    $('project').replaceChildren(...projects.map(project => new Option(project.name, project.id)));
    if (projects.some(project => project.id === saved.projectId)) $('project').value = saved.projectId;
    await chrome.storage.local.set({server:serverUrl(),token:$('token').value});
    status(projects.length ? '연결됨. 대상 탭에서 현재 화면을 수집하세요.' : 'Studio에서 프로젝트를 먼저 등록하세요.');
  } catch (error) { status(error.message); }
}
$('connect').addEventListener('click', connect);
$('form').addEventListener('submit', async event => {
  event.preventDefault();
  $('capture').disabled = true;
  try {
    const project = projects.find(project => project.id === $('project').value);
    if (!project) throw new Error('프로젝트를 먼저 선택하세요.');
    const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
    if (!tab?.id || new URL(tab.url).origin !== new URL(project.baseUrl).origin) throw new Error('등록한 프로젝트 URL과 같은 출처의 탭에서 실행하세요.');
    status('DOM·레이아웃·접근성 측정 중…');
    await chrome.scripting.executeScript({target:{tabId:tab.id},files:['inspect.generated.js','vendor/axe.min.js']});
    const [{result}] = await chrome.scripting.executeScript({target:{tabId:tab.id},func:async tokens => {
      const snapshot = globalThis.__auditInspectDom({tokenRules:tokens});
      let axe;
      try { axe = await globalThis.__auditInspectAccessibility(); } catch(error) { axe = {error:error.message}; }
      return {snapshot,axe};
    },args:[project.tokens]});
    const screenshot = await chrome.tabs.captureVisibleTab(tab.windowId,{format:'png'});
    const capture = await request('/api/bridge/capture',{projectId:project.id,policyKey:project.policyKey,...result,screenshot,stateLabel:$('state').value});
    await chrome.storage.local.set({projectId:project.id});
    status(`수집 완료 · ${capture.verdict}\nStudio에서 화면 분해·레드라인을 확인하세요.`);
  } catch(error) { status(error.message); }
  finally { $('capture').disabled = false; }
});
if (saved.token) await connect();

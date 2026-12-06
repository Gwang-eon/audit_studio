let authToken = '';

export function isTauriRuntime() {
  return typeof window !== 'undefined' && Boolean(window.__TAURI_INTERNALS__);
}

export function setAuthToken(nextToken) {
  authToken = nextToken || '';
}

export function getAuthToken() {
  return authToken;
}

export async function apiCall(url, data, method = 'POST') {
  const isGet = data === undefined;
  const resolvedMethod = isGet ? 'GET' : method;

  if (isTauriRuntime()) {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke('api_dispatch', {
      method: resolvedMethod,
      path: url,
      body: isGet ? null : data,
    });
  }

  const response = await fetch(url, {
    method: resolvedMethod,
    headers: isGet
      ? {}
      : { 'Content-Type': 'application/json', 'X-Audit-Token': authToken },
    ...(isGet ? {} : { body: JSON.stringify(data) }),
  });
  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.error || '요청에 실패했습니다.');
  }
  return result;
}

export async function pickDirectory(title = '폴더 선택') {
  if (!isTauriRuntime()) return null;
  const { open } = await import('@tauri-apps/plugin-dialog');
  const selected = await open({ directory: true, multiple: false, title });
  return typeof selected === 'string' ? selected : null;
}

export async function subscribeCaptureEvents(onCapture) {
  if (!isTauriRuntime()) return () => {};
  const { listen } = await import('@tauri-apps/api/event');
  return listen('capture-received', event => {
    onCapture(event.payload);
  });
}

export const LABELS = {
  FAIL: '수정 필요',
  REVIEW: '검토 필요',
  PASS: '검증 통과',
  NOT_APPLICABLE: '해당 없음',
  'not-tested': '미검증',
  pass: '통과',
  fail: '실패',
  review: '검토',
  pending: '재검증 대기',
  'not-applicable': '해당 없음',
};

export function formatNumber(value) {
  return Math.round(value * 10) / 10;
}

export function formatDate(value) {
  return new Date(value).toLocaleString('ko-KR', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

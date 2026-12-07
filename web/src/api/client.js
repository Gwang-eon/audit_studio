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

export async function fetchHandoffMarkdown({ projectId, runId = '' }) {
  const query = `format=md${runId ? `&runId=${encodeURIComponent(runId)}` : ''}`;
  if (isTauriRuntime()) {
    const result = await apiCall(`/api/projects/${projectId}/handoff?${query}`);
    return result?.markdown || '';
  }
  const res = await fetch(`/api/projects/${projectId}/handoff?${query}`);
  if (!res.ok) throw new Error('내보내기 문서를 불러오지 못했습니다.');
  return res.text();
}

export async function exportHandoff({ projectId, format = 'md', runId = '' }) {
  if (isTauriRuntime()) {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const targetPath = await save({
      title: format === 'json' ? '검수 데이터(JSON) 저장' : '보정 요청 문서(Markdown) 저장',
      defaultPath: `audit-handoff.${format}`,
      filters: [
        format === 'json'
          ? { name: 'JSON', extensions: ['json'] }
          : { name: 'Markdown', extensions: ['md'] },
      ],
    });
    if (!targetPath) return { cancelled: true };
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke('export_handoff_file', {
      projectId,
      format,
      runId: runId || null,
      targetPath,
    });
  }

  const href = `/api/projects/${projectId}/handoff?format=${encodeURIComponent(format)}${
    runId ? `&runId=${encodeURIComponent(runId)}` : ''
  }`;
  const link = document.createElement('a');
  link.href = href;
  link.download = `audit-handoff.${format}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  return { saved: true };
}

export async function exportCapturePng({ runId, screenshotUrl }) {
  if (isTauriRuntime()) {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const targetPath = await save({
      title: '화면 캡처(PNG) 저장',
      defaultPath: `audit-capture-${runId}.png`,
      filters: [{ name: 'PNG Image', extensions: ['png'] }],
    });
    if (!targetPath) return { cancelled: true };
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke('export_capture_png', { runId, targetPath });
  }

  const link = document.createElement('a');
  link.href = screenshotUrl;
  link.download = `audit-capture-${runId}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  return { saved: true };
}

export async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand('copy');
  textarea.remove();
  return true;
}

export async function saveExportFile(content, filename, ext = 'md') {
  const mime = ext === 'json' ? 'application/json;charset=utf-8' : 'text/markdown;charset=utf-8';
  const blob = new Blob([content], { type: mime });
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
  return { saved: true };
}

export async function subscribeCaptureEvents(onCapture) {
  if (!isTauriRuntime()) return () => {};
  const { listen } = await import('@tauri-apps/api/event');
  return listen('capture-received', event => {
    onCapture(event.payload);
  });
}

export async function subscribeWorkspaceEvents({ onCapture, onStateChange } = {}) {
  if (isTauriRuntime()) {
    const unlisten = await subscribeCaptureEvents(payload => onCapture?.(payload));
    // Lightweight fallback sync for extension captures hitting the local Node sidecar on port 4318.
    const timer = setInterval(() => {
      if (!document.hidden) onStateChange?.({ source: 'tauri-sync' });
    }, 8000);
    return () => {
      clearInterval(timer);
      unlisten();
    };
  }

  if (typeof EventSource === 'undefined') return () => {};
  const source = new EventSource('/api/events');
  const handleCapture = event => {
    try {
      onCapture?.(JSON.parse(event.data));
    } catch {}
  };
  const handleState = event => {
    try {
      onStateChange?.(JSON.parse(event.data));
    } catch {
      onStateChange?.({});
    }
  };
  source.addEventListener('capture-received', handleCapture);
  source.addEventListener('state-changed', handleState);
  return () => {
    source.removeEventListener('capture-received', handleCapture);
    source.removeEventListener('state-changed', handleState);
    source.close();
  };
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
  waived: '오탐·예외',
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

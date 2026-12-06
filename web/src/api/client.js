let authToken = '';

export function setAuthToken(nextToken) {
  authToken = nextToken || '';
}

export function getAuthToken() {
  return authToken;
}

export async function apiCall(url, data, method = 'POST') {
  const isGet = data === undefined;
  const response = await fetch(url, {
    method: isGet ? 'GET' : method,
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

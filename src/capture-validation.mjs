import { Worker } from 'node:worker_threads';
import { createHash } from 'node:crypto';

const invalid = message => Object.assign(new Error(message), { status: 422 });
const finite = value => typeof value === 'number' && Number.isFinite(value);
const positive = value => finite(value) && value > 0;
const rectValid = r => r && [r.x, r.y, r.width, r.height].every(finite) && r.width >= 0 && r.height >= 0;
let decoders = 0;

export function validateSnapshot(snapshot) {
  if (!snapshot || !['elements', 'links', 'actions', 'tokens', 'smallTargets'].every(key => Array.isArray(snapshot[key])) || snapshot.elements.length > 1200 || snapshot.tokens.length > 100 || snapshot.actions.length > 2000 || snapshot.links.length > 2000 || snapshot.smallTargets.length > 100) throw invalid('화면 수집 데이터의 형식 또는 개수 제한을 확인하세요.');
  const d = snapshot.document;
  if (!d || ![d.width, d.height, d.viewportWidth, d.viewportHeight].every(positive) || d.viewportWidth > 16000 || d.viewportHeight > 16000 || ![d.scrollX ?? 0, d.scrollY ?? 0].every(finite) || !positive(d.devicePixelRatio ?? 1) || (d.devicePixelRatio ?? 1) > 8) throw invalid('뷰포트·문서 크기·배율은 허용 범위의 양수여야 합니다.');
  if (!snapshot.coverage || !['iframes', 'shadowHosts'].every(k => Number.isInteger(snapshot.coverage[k]) && snapshot.coverage[k] >= 0)) throw invalid('DOM 수집 범위가 필요합니다.');
  if (snapshot.actions.some(a => !a || typeof a.selector !== 'string') || snapshot.links.some(l => !l || typeof l.url !== 'string')) throw invalid('메뉴·링크 형식을 확인하세요.');
  const ids = new Set();
  for (const el of snapshot.elements) {
    if (!el || typeof el.id !== 'string' || ids.has(el.id) || typeof el.selector !== 'string' || !rectValid(el.rect)) throw invalid('요소 ID·선택자·측정 좌표를 확인하세요.');
    ids.add(el.id);
  }
  if (snapshot.smallTargets.some(t => !rectValid(t.rect)) || snapshot.tokens.some(t => !t || typeof t.id !== 'string' || !Array.isArray(t.matches) || t.matches.length > 100 || t.matches.some(m => !rectValid(m.rect) || typeof m.selector !== 'string' || typeof m.actual !== 'string'))) throw invalid('측정 결과 형식을 확인하세요.');
}

// Only the registered rule defines expected values, tolerances and status.
export function evaluateTokens(rules = [], observations = [], elements = []) {
  const observed = new Map();
  for (const entry of observations) {
    if (observed.has(entry.id)) throw invalid('중복된 규칙 측정입니다.');
    observed.set(entry.id, entry);
  }
  if (observations.some(o => !rules.some(r => r.id === o.id))) throw invalid('등록되지 않은 규칙 측정입니다.');
  return rules.map(rule => {
    const entry = observed.get(rule.id);
    if (!entry || !entry.matches.length) return { ...rule, status: 'not-tested', reason: '측정 근거가 없습니다.', matches: [] };
    const matches = entry.matches.map(m => {
      const px = /^-?\d*\.?\d+px$/;
      const rawActual = m.actual.trim();
      const expected = rule.expected.trim();
      const element = elements.filter(e => e.selector === m.selector);
      const isMinBound = rule.property === 'min-height' || rule.property === 'min-width';
      const isMaxBound = rule.property === 'max-height' || rule.property === 'max-width';
      // For min/max dimension rules, fall back to actual rendered box when computed CSS is 'auto'/'none'/'0px'.
      let effectiveActual = rawActual;
      if ((isMinBound || isMaxBound) && (!px.test(rawActual) || parseFloat(rawActual) === 0)) {
        const rendered = rule.property.endsWith('height') ? m.rect?.height : m.rect?.width;
        if (typeof rendered === 'number' && Number.isFinite(rendered) && rendered > 0) {
          effectiveActual = `${Math.round(rendered * 100) / 100}px`;
        }
      }
      let pass;
      if (px.test(effectiveActual) && px.test(expected)) {
        const actualNum = parseFloat(effectiveActual);
        const expectedNum = parseFloat(expected);
        if (isMinBound) {
          pass = actualNum >= expectedNum - rule.tolerance;
        } else if (isMaxBound) {
          pass = actualNum <= expectedNum + rule.tolerance;
        } else {
          pass = Math.abs(actualNum - expectedNum) <= rule.tolerance;
        }
      } else {
        pass = effectiveActual === expected;
      }
      return {
        selector: m.selector,
        actual: effectiveActual,
        rawActual,
        rect: m.rect,
        instanceKey: element.length === 1 ? element[0].instanceKey || null : null,
        pass,
      };
    });
    // Truncation is a collector assertion, not proof of exhaustive coverage.
    return { ...rule, matches, truncated: Boolean(entry.truncated), status: matches.some(m => !m.pass) ? 'fail' : entry.truncated ? 'review' : 'pass', measurementSource: 'collector-observed/server-evaluated' };
  });
}

export async function validatePng(bytes, bounds, scale = 1) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 33 || bytes.length > 18000000 || bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' || bytes.toString('ascii', 12, 16) !== 'IHDR' || bytes.readUInt32BE(8) !== 13) throw invalid('유효한 PNG 파일이 필요합니다.');
  if (!rectValid(bounds) || !positive(bounds.width) || !positive(bounds.height) || !positive(scale) || scale > 8) throw invalid('이미지 좌표와 배율을 확인하세요.');
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
  if (!width || !height || width * height > 48000000 || width !== Math.round(bounds.width * scale) || height !== Math.round(bounds.height * scale)) throw invalid('PNG 크기가 캡처 좌표·배율과 다르거나 픽셀 한도를 초과합니다.');
  if (decoders >= 2) throw Object.assign(new Error('이미지 검증 중입니다. 잠시 후 다시 수집하세요.'), { status: 429 });
  decoders++;
  try {
    await new Promise((resolve, reject) => {
      const worker = new Worker(new URL('./png-worker.mjs', import.meta.url), { workerData: bytes, resourceLimits: { maxOldGenerationSizeMb: 256 } });
      let settled = false;
      const finish = error => { if (settled) return; settled = true; clearTimeout(timer); worker.terminate().finally(() => { error ? reject(error) : resolve(); }); };
      const timer = setTimeout(() => finish(invalid('PNG 검증 시간이 초과되었습니다.')), 5000);
      worker.once('message', data => finish(data.error ? invalid(data.error) : null));
      worker.once('error', () => finish(invalid('PNG 검증 작업이 실패했습니다.')));
      worker.once('exit', () => { if (!settled) finish(invalid('PNG 검증이 완료되지 않았습니다.')); });
    });
    return { width, height, scale, sha256: createHash('sha256').update(bytes).digest('hex'), validated: true };
  } finally { decoders--; }
}

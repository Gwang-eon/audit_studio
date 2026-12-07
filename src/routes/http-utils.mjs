import { createHash, timingSafeEqual } from 'node:crypto';

export const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
};

export function policyKey(project, effectivePolicy = null) {
  const tokens = effectivePolicy ? effectivePolicy.tokens : project.tokens;
  const profileId = effectivePolicy ? effectivePolicy.profileId : project.profileId || null;
  const patternRules = effectivePolicy
    ? effectivePolicy.patternRules
    : project.patternRules || {};
  return createHash('sha256')
    .update(
      JSON.stringify({
        profileId,
        tokens,
        patternRules,
        skillIds: project.skillIds,
        libraries: (project.libraries || []).map(lib => [lib.name, lib.version]),
      })
    )
    .digest('hex')
    .slice(0, 16);
}

export function errorWithStatus(message, status = 400) {
  return Object.assign(new Error(message), { status });
}

export function sendJson(res, value, status = 200) {
  res.writeHead(status, {
    'Content-Type': MIME['.json'],
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(value));
}

export async function readJsonBody(req) {
  if (!req.headers['content-type']?.startsWith('application/json')) {
    throw errorWithStatus('JSON 요청이 필요합니다.', 415);
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 25000000) {
      throw errorWithStatus('수집 데이터가 25MB를 초과합니다.', 413);
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw errorWithStatus('JSON 형식이 올바르지 않습니다.');
  }
}

export function isAuthorized(req, token) {
  const value =
    req.headers['x-audit-token'] ||
    req.headers.authorization?.replace(/^Bearer /, '') ||
    '';
  const a = Buffer.from(value);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

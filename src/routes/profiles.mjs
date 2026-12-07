import { randomUUID } from 'node:crypto';
import { validateTokens } from '../project.mjs';
import { errorWithStatus, readJsonBody, sendJson } from './http-utils.mjs';

export function resolveEffectivePolicy(project, profiles = []) {
  const mode = project?.profileMode === 'inherit' ? 'inherit' : 'standalone';
  const linked =
    mode === 'inherit' && project?.profileId
      ? profiles.find(item => item.id === project.profileId) || null
      : null;

  const tokens = linked && Array.isArray(linked.tokens) ? [...linked.tokens] : [];
  for (const pt of Array.isArray(project?.tokens) ? project.tokens : []) {
    const idx = pt?.id ? tokens.findIndex(item => item.id === pt.id) : -1;
    if (idx >= 0) tokens[idx] = pt;
    else tokens.push(pt);
  }

  const patternRules = {
    ...(linked?.patternRules || {}),
    ...(project?.patternRules || {}),
  };

  return {
    profileMode: mode,
    profileId: linked ? linked.id : null,
    profileName: linked ? linked.name : null,
    libraries: linked?.libraries || [],
    tokens,
    patternRules,
    skillPath: project?.skillPath || linked?.skillPath || null,
  };
}

export async function handleProfilesRoute(req, res, url, ctx) {
  const { store } = ctx;
  if (!Array.isArray(store.data.profiles)) store.data.profiles = [];

  if (req.method === 'GET' && url.pathname === '/api/profiles') {
    return sendJson(res, { profiles: store.data.profiles });
  }

  if (req.method === 'POST' && url.pathname === '/api/profiles') {
    const input = await readJsonBody(req);
    const name = String(input.name || '').trim();
    if (!name) throw errorWithStatus('프로필 이름이 필요합니다.', 400);

    const now = new Date().toISOString();
    const profile = {
      id: `prof_${randomUUID().slice(0, 10)}`,
      name,
      description: String(input.description || '').trim(),
      libraries: Array.isArray(input.libraries)
        ? input.libraries.map(item => String(item).trim()).filter(Boolean)
        : [],
      tokens: Array.isArray(input.tokens) ? validateTokens(input.tokens) : [],
      patternRules:
        input.patternRules && typeof input.patternRules === 'object' ? input.patternRules : {},
      skillPath: input.skillPath ? String(input.skillPath).trim() : null,
      createdAt: now,
      updatedAt: now,
    };

    store.data.profiles.push(profile);
    await store.save();
    return sendJson(res, profile, 201);
  }

  const match = url.pathname.match(/^\/api\/profiles\/([\w-]+)$/);
  if (!match) return false;
  const profileId = match[1];
  const profile = store.data.profiles.find(item => item.id === profileId);
  if (!profile) throw errorWithStatus('프로필을 찾을 수 없습니다.', 404);

  if (req.method === 'PATCH') {
    const input = await readJsonBody(req);
    if (typeof input.name === 'string' && input.name.trim()) profile.name = input.name.trim();
    if (typeof input.description === 'string') profile.description = input.description.trim();
    if (Array.isArray(input.libraries)) {
      profile.libraries = input.libraries.map(item => String(item).trim()).filter(Boolean);
    }
    if (Array.isArray(input.tokens)) profile.tokens = validateTokens(input.tokens);
    if (input.patternRules && typeof input.patternRules === 'object') {
      profile.patternRules = input.patternRules;
    }
    if (input.skillPath !== undefined) {
      profile.skillPath = input.skillPath ? String(input.skillPath).trim() : null;
    }
    profile.updatedAt = new Date().toISOString();
    await store.save();
    return sendJson(res, profile);
  }

  if (req.method === 'DELETE') {
    store.data.profiles = store.data.profiles.filter(item => item.id !== profileId);
    for (const project of store.data.projects) {
      if (project.profileId === profileId) {
        project.profileMode = 'standalone';
        project.profileId = null;
      }
    }
    await store.save();
    return sendJson(res, { deleted: profileId });
  }

  return false;
}

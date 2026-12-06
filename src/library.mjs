import { readdir, realpath, open, stat } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';

export async function inspectLibrary(directory, name) {
  if (!/^(?:@[a-z0-9][a-z0-9_.-]*\/)?[a-z0-9][a-z0-9_.-]*$/i.test(name)) throw new Error('올바른 npm 패키지명을 입력하세요.');
  if (!directory) throw new Error('라이브러리를 확인할 프로젝트 폴더를 먼저 등록하세요.');
  const root = await realpath(path.join(directory, 'node_modules', name));
  const within = file => file === root || file.startsWith(`${root}${path.sep}`);
  async function safeRead(file, limit) {
    const canonical = await realpath(file);
    if (!within(canonical)) throw new Error('패키지 밖의 파일은 읽을 수 없습니다. 승인된 패키지 경로를 사용하세요.');
    const handle = await open(canonical, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
    try {
      const info = await handle.stat();
      const resolvedAfterOpen = await realpath(canonical);
      const linked = await stat(canonical);
      if (!within(resolvedAfterOpen) || info.ino !== linked.ino || info.dev !== linked.dev || !info.isFile() || info.size > limit) throw new Error('패키지 파일의 경로·형식·크기 검증에 실패했습니다.');
      const content = await handle.readFile('utf8');
      if (Buffer.byteLength(content) > limit) throw new Error('패키지 파일 크기가 제한을 초과합니다.');
      return content;
    } finally { await handle.close(); }
  }
  let manifest;
  try { manifest = JSON.parse(await safeRead(path.join(root, 'package.json'), 200000)); }
  catch { throw new Error(`${name}이 대상 프로젝트의 node_modules에 설치되어 있지 않습니다.`); }
  const cssFiles = Object.entries(manifest.exports || {}).filter(([key]) => key.endsWith('.css')).flatMap(([key, value]) => {
    const file = typeof value === 'string' ? value : value?.default || value?.import;
    return typeof file === 'string' ? [{ export: key, file }] : [];
  });
  if (typeof manifest.style === 'string' && manifest.style.endsWith('.css')) cssFiles.push({ export: 'package.style', file: manifest.style });
  const tokens = [];
  for (const entry of cssFiles.slice(0, 8)) {
    const full = path.resolve(root, entry.file);
    if (!within(full)) throw new Error('패키지 밖의 CSS 경로는 허용되지 않습니다.');
    const css = await safeRead(full, 1000000);
    for (const match of css.slice(0, 1000000).matchAll(/(--[\w-]+)\s*:\s*([^;{}]+);/g)) {
      if (!tokens.some(token => token.name === match[1]) && tokens.length < 300) tokens.push({ name: match[1], value: match[2].trim(), source: entry.export });
    }
  }
  // Component exports are read from type declarations; package code is never executed.
  const symbols = new Set();
  let typesScanned = 0;
  async function types(dir, depth = 0) {
    if (depth > 5 || symbols.size > 400 || typesScanned >= 500) return;
    let entries;
    try { if (!within(await realpath(dir))) throw new Error('패키지 밖 타입 경로입니다.'); entries = await readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries.slice(0, 250)) {
      if (entry.isSymbolicLink()) continue;
      const file = path.join(dir, entry.name);
      if (entry.isDirectory() && entry.name !== 'node_modules') await types(file, depth + 1);
      else if (entry.name.endsWith('.d.ts')) {
        if (typesScanned++ >= 500) return;
        const source = await safeRead(file, 300000);
        for (const match of source.matchAll(/export\s+(?:declare\s+)?(?:function|const|class)\s+([A-Z]\w*)/g)) symbols.add(match[1]);
        for (const match of source.matchAll(/export\s*\{([^}]+)\}/g)) {
          for (const symbol of match[1].split(',')) {
            if (/^\s*type\s/.test(symbol)) continue;
            const name = symbol.trim().split(/\s+as\s+/).at(-1);
            if (/^[A-Z]\w*$/.test(name) && !/Props$/.test(name)) symbols.add(name);
          }
        }
      }
    }
  }
  const typeRoots = new Set(['dist']);
  for (const typeFile of [manifest.types, manifest.typings, ...Object.values(manifest.exports || {}).map(value => value?.types)].filter(value => typeof value === 'string')) typeRoots.add(path.dirname(typeFile));
  for (const dir of typeRoots) {
    const full = path.resolve(root, dir);
    if (full === path.resolve(root) || full.startsWith(`${path.resolve(root)}${path.sep}`)) await types(full);
  }
  return { name, version: manifest.version, installed: true, description: manifest.description, exports: Object.keys(manifest.exports || {}), tokens, components: [...symbols].sort(), typesScanned, registeredAt: new Date().toISOString() };
}

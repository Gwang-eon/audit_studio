import { readFile, readdir, realpath, stat } from 'node:fs/promises';
import path from 'node:path';

const OMIT = new Set(['node_modules', '.git', '.next', '.nuxt', '.audit-studio', 'dist', 'build', 'coverage', 'vendor', 'output']);
const CODE = /\.(?:[cm]?[jt]sx?|vue|svelte|html|css|scss)$/;
const DESIGN = /(?:^@(?:radix-ui|mui|chakra-ui|mantine|headlessui|fluentui|adobe|heroui|nextui)|antd|shadcn|tailwind|bootstrap|daisyui|vuetify|primevue|lucide|design|(?:^|[-/])ui(?:$|[-/]))/i;

export function targetUrl(value, base) {
  const url = new URL(value, base);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('인증정보를 포함하지 않은 HTTP(S) URL을 입력하세요.');
  return url.href;
}

export function sameOriginUrl(value, base) {
  const url = new URL(targetUrl(value, base));
  if (url.origin !== new URL(base).origin) throw new Error('연결한 프로젝트와 같은 출처의 화면만 등록할 수 있습니다.');
  return url.href;
}

const SKILL_ALLOWED_EXT = /\.(?:md|txt|json|ya?ml|mjs|cjs|js|ts|jsx|tsx|py|sh|css)$/i;
const SKILL_ROLES = new Set(['general', 'ux-audit', 'redline', 'markup-fix', 'a11y', 'design-system']);

function parseSkillFrontmatter(content) {
  const meta = String(content || '').match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const field = key =>
    meta?.[1].match(new RegExp(`^${key}:\\s*(.+)$`, 'm'))?.[1].replace(/^['"]|['"]$/g, '').trim();
  return {
    name: field('name'),
    description: field('description'),
    role: field('role'),
  };
}

export async function readSkillDirectory(directory) {
  const root = await realpath(directory);
  const files = [];
  let totalBytes = 0;

  async function walk(dir, depth = 0) {
    if (depth > 4 || files.length >= 40) return;
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (OMIT.has(entry.name) || entry.name.startsWith('.') || entry.isSymbolicLink()) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(full, depth + 1);
      } else if (SKILL_ALLOWED_EXT.test(entry.name)) {
        if (files.length >= 40) return;
        const info = await stat(full);
        if (info.size > 150000 || totalBytes + info.size > 600000) continue;
        const content = await readFile(full, 'utf8');
        totalBytes += info.size;
        const rel = path.relative(root, full).split(path.sep).join('/');
        files.push({
          path: rel,
          kind: rel.startsWith('scripts/')
            ? 'script'
            : rel.startsWith('references/')
              ? 'reference'
              : rel.startsWith('assets/')
                ? 'asset'
                : rel.toLowerCase() === 'skill.md'
                  ? 'entrypoint'
                  : 'file',
          size: info.size,
          content,
        });
      }
    }
  }

  await walk(root);
  if (!files.length) throw new Error('스킬 폴더에서 읽을 수 있는 파일(SKILL.md, .md, .js 등)을 찾지 못했습니다.');
  return { root, files };
}

export async function readSkill({ name, role, content, filePath, directory, files }) {
  let bundleFiles = [];
  let mainContent = content || '';
  let source = 'uploaded';

  if (directory) {
    const loaded = await readSkillDirectory(directory);
    bundleFiles = loaded.files;
    source = loaded.root;
    const entry =
      bundleFiles.find(f => f.path.toLowerCase() === 'skill.md') ||
      bundleFiles.find(f => /\.md$/i.test(f.path)) ||
      bundleFiles[0];
    mainContent = entry?.content || '';
  } else if (Array.isArray(files) && files.length) {
    if (files.length > 40) throw new Error('스킬 번들은 최대 40개 파일까지 등록할 수 있습니다.');
    let totalBytes = 0;
    for (const item of files) {
      const rel = String(item?.path || '').replace(/^\/+/, '').replace(/\\/g, '/');
      const body = typeof item?.content === 'string' ? item.content : '';
      if (!rel || rel.includes('..') || !SKILL_ALLOWED_EXT.test(rel)) continue;
      const size = Buffer.byteLength(body, 'utf8');
      if (size > 150000 || totalBytes + size > 600000) {
        throw new Error('스킬 번들 파일 크기 제한(개별 150KB, 전체 600KB)을 초과했습니다.');
      }
      totalBytes += size;
      bundleFiles.push({
        path: rel,
        kind: rel.startsWith('scripts/')
          ? 'script'
          : rel.startsWith('references/')
            ? 'reference'
            : rel.startsWith('assets/')
              ? 'asset'
              : rel.toLowerCase().endsWith('skill.md')
                ? 'entrypoint'
                : 'file',
        size,
        content: body,
      });
    }
    if (!bundleFiles.length) throw new Error('지원되는 스킬 파일(.md, .js, .mjs, .json, .py 등)이 필요합니다.');
    const entry =
      bundleFiles.find(f => f.path.toLowerCase().endsWith('skill.md')) ||
      bundleFiles.find(f => /\.md$/i.test(f.path)) ||
      bundleFiles[0];
    mainContent = mainContent || entry.content;
    source = 'bundle-upload';
  } else if (filePath) {
    if (!SKILL_ALLOWED_EXT.test(filePath)) throw new Error('지원되는 스킬 파일을 선택하세요.');
    if ((await stat(filePath)).size > 150000) throw new Error('스킬은 150KB 이하로 등록하세요.');
    mainContent = await readFile(filePath, 'utf8');
    bundleFiles = [{ path: path.basename(filePath), kind: 'entrypoint', size: Buffer.byteLength(mainContent, 'utf8'), content: mainContent }];
    source = filePath;
  }

  if (typeof mainContent !== 'string' || !mainContent.trim() || mainContent.length > 150000) {
    throw new Error('스킬 본문이 필요합니다. (최대 150KB)');
  }

  if (!bundleFiles.length) {
    bundleFiles = [{ path: 'SKILL.md', kind: 'entrypoint', size: Buffer.byteLength(mainContent, 'utf8'), content: mainContent }];
  }

  const parsed = parseSkillFrontmatter(mainContent);
  const resolvedRole = SKILL_ROLES.has(role) ? role : SKILL_ROLES.has(parsed.role) ? parsed.role : 'general';

  return {
    name: name || parsed.name || path.basename(directory || filePath || '사용자 검수 스킬', '.md'),
    description: parsed.description || '사용자가 등록한 검수 지침',
    role: resolvedRole,
    content: mainContent,
    files: bundleFiles,
    source,
    registeredAt: new Date().toISOString(),
  };
}

export async function inspectProject(directory) {
  if (!directory) return { directory: '', packages: [], filesScanned: 0, imports: [], truncated: false };
  const root = await realpath(directory);
  let manifest = {};
  try { manifest = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const declared = { ...manifest.dependencies, ...manifest.devDependencies, ...manifest.peerDependencies };
  const packages = [];
  for (const [name, requested] of Object.entries(declared)) {
    const installedFile = path.join(root, 'node_modules', name, 'package.json');
    let installed;
    try { installed = JSON.parse(await readFile(installedFile, 'utf8')); } catch {}
    packages.push({ name, requested, version: installed?.version || null, installed: Boolean(installed), designCandidate: DESIGN.test(name), exports: installed?.exports ? Object.keys(installed.exports).slice(0, 40) : [], imports: [] });
  }
  const imports = [];
  let filesScanned = 0;
  let truncated = false;
  async function walk(dir, depth = 0) {
    if (depth > 9 || filesScanned >= 1000) { truncated = true; return; }
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (OMIT.has(entry.name) || entry.name.startsWith('.') || entry.isSymbolicLink()) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(full, depth + 1);
      else if (CODE.test(entry.name)) {
        if (filesScanned >= 1000) { truncated = true; return; }
        filesScanned++;
        if ((await stat(full)).size > 400000) continue;
        const source = await readFile(full, 'utf8');
        for (const match of source.matchAll(/(?:import|export)\s+([^;]*?)\s+from\s*['"]([^'"]+)['"]/g)) {
          const hit = { file: path.relative(root, full).split(path.sep).join('/'), line: source.slice(0, match.index).split('\n').length, symbols: match[1].trim().slice(0, 500), specifier: match[2] };
          imports.push(hit);
          const pkg = packages.find(item => hit.specifier === item.name || hit.specifier.startsWith(`${item.name}/`));
          if (pkg && pkg.imports.length < 100) pkg.imports.push(hit);
        }
      }
    }
  }
  await walk(root);
  return { directory: root, name: manifest.name, packages, filesScanned, imports: imports.slice(0, 300), truncated };
}

export function validateTokens(tokens) {
  if (!Array.isArray(tokens) || tokens.length > 100) throw new Error('토큰 규칙은 최대 100개입니다.');
  const allowed = new Set(['gap', 'row-gap', 'column-gap', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'width', 'height', 'min-height', 'font-size', 'line-height', 'border-radius', 'color', 'background-color']);
  return tokens.map((token, index) => {
    if (!token.selector || token.selector.length > 500 || !allowed.has(token.property) || typeof token.expected !== 'string' || token.expected.length > 100) throw new Error(`토큰 규칙 ${index + 1}의 선택자·속성·기준값을 확인하세요.`);
    if (!Number.isFinite(Number(token.tolerance ?? 0.5)) || Number(token.tolerance ?? 0.5) < 0) throw new Error('허용 오차는 0 이상의 숫자여야 합니다.');
    return { id: token.id || `token-${index + 1}`, name: token.name || `${token.property} 기준`, selector: token.selector, property: token.property, expected: token.expected, tolerance: Number(token.tolerance ?? 0.5) };
  });
}

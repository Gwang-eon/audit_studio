import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'src-tauri', 'backend-dist');

await rm(OUT_DIR, { recursive: true, force: true });
await mkdir(path.join(OUT_DIR, 'node_modules'), { recursive: true });

await writeFile(
  path.join(OUT_DIR, 'package.json'),
  JSON.stringify(
    {
      name: '@local/audit-studio-backend',
      private: true,
      type: 'module',
    },
    null,
    2
  ) + '\n',
  'utf8'
);

await cp(path.join(ROOT, 'src'), path.join(OUT_DIR, 'src'), { recursive: true });
await cp(path.join(ROOT, 'skills'), path.join(OUT_DIR, 'skills'), { recursive: true });

for (const pkg of ['pngjs', 'axe-core']) {
  await cp(path.join(ROOT, 'node_modules', pkg), path.join(OUT_DIR, 'node_modules', pkg), {
    recursive: true,
  });
}

console.log('Prepared src-tauri/backend-dist/ for Tauri single-engine bundle.');

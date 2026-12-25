import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';
import { generateIcons } from './generate-icon.mjs';

const root = process.cwd();
const outDir = path.join(root, 'dist-electron');
const resourcesDir = path.join(root, 'resources');

fs.mkdirSync(outDir, { recursive: true });

if (
  !fs.existsSync(path.join(resourcesDir, 'icon.png')) ||
  !fs.existsSync(path.join(resourcesDir, 'icon.ico'))
) {
  const { pngPath, icoPath } = generateIcons(resourcesDir);
  console.log(`[icon] generated ${path.basename(pngPath)}, ${path.basename(icoPath)}`);
}

await Promise.all([
  build({
    entryPoints: [path.join(root, 'electron', 'main.ts')],
    outfile: path.join(outDir, 'main.cjs'),
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    external: ['electron'],
    sourcemap: false,
    logLevel: 'info',
  }),
  build({
    entryPoints: [path.join(root, 'electron', 'preload.ts')],
    outfile: path.join(outDir, 'preload.cjs'),
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    external: ['electron'],
    sourcemap: false,
    logLevel: 'info',
  }),
]);

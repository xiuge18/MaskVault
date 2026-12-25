import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'esbuild';

const root = process.cwd();
const tmpPng = path.join(os.tmpdir(), `maskvault-verify-ocr-${Date.now()}.png`);
const tmpBundle = path.join(os.tmpdir(), `maskvault-ocr-matcher-${Date.now()}.cjs`);
const ocrScript = path.join(root, 'resources', 'win-ocr.ps1');

try {
  // 1. Draw a crisp synthetic test screenshot using Windows System.Drawing
  const fakeKey = ['sk', 'proj', 'TestKey1234567890abcdef'].join('-');
  const drawScript = `
Add-Type -AssemblyName System.Drawing
$bmp = New-Object System.Drawing.Bitmap 1100, 460
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = 'AntiAlias'
$g.TextRenderingHint = 'ClearTypeGridFit'
$g.Clear([System.Drawing.Color]::White)
$font = New-Object System.Drawing.Font('Microsoft YaHei', 24, [System.Drawing.FontStyle]::Regular)
$cnFont = New-Object System.Drawing.Font('Microsoft YaHei', 24, [System.Drawing.FontStyle]::Bold)
$brush = [System.Drawing.Brushes]::Black
$g.DrawString('Email: alice.wang@example.com', $font, $brush, 40, 40)
$g.DrawString('Phone: 13800138000', $font, $brush, 40, 110)
$g.DrawString('Key: ${fakeKey}', $font, $brush, 40, 180)
$g.DrawString('Path: C:\\Users\\alice\\secret.env', $font, $brush, 40, 250)
$g.DrawString([System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('5rWL6K+V5YWs5Y+45py65a+G')), $cnFont, $brush, 40, 325)
$bmp.Save('${tmpPng.replace(/'/g, "''")}', [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose()
$bmp.Dispose()
`;
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', drawScript], {
    stdio: 'pipe',
  });

  // 2. Run actual WinRT OCR script
  const stdout = execFileSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', ocrScript, '-ImagePath', tmpPng],
    { encoding: 'utf8', timeout: 30000 }
  );

  const ocr = JSON.parse(stdout.trim());
  if (!ocr.ok) {
    throw new Error(`WinRT OCR failed: ${ocr.error}`);
  }
  console.log(`[OCR] ok=true language=${ocr.language} size=${ocr.imageWidth}x${ocr.imageHeight} lines=${ocr.lines.length}`);
  for (const line of ocr.lines) {
    console.log(`  line: "${line.text}" (${line.words.length} words)`);
  }

  // 3. Bundle core matcher & engine with esbuild and run real matching
  await build({
    stdin: {
      contents: `
        export { MaskVaultEngine } from './src/core/vault.ts';
        export { matchOcrRegions } from './src/core/ocrMatcher.ts';
      `,
      resolveDir: root,
      loader: 'ts',
    },
    outfile: tmpBundle,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    logLevel: 'silent',
  });

  const { MaskVaultEngine, matchOcrRegions } = await import(`file:///${tmpBundle.replace(/\\/g, '/')}`);
  const engine = new MaskVaultEngine({
    customTerms: [
      { id: 't1', term: '测试公司机密', prefix: 'COMPANY_SECRET', caseSensitive: false, enabled: true },
    ],
  });
  const regions = matchOcrRegions(ocr.lines, engine, {
    imageWidth: ocr.imageWidth,
    imageHeight: ocr.imageHeight,
  });

  console.log(`[MATCHER] detected ${regions.length} sensitive region(s):`);
  for (const r of regions) {
    console.log(`  - [${r.category}] "${r.matchedText}" @ (${r.x},${r.y} ${r.width}x${r.height})`);
  }

  const foundCategories = new Set(regions.map((r) => r.category));
  const required = ['email', 'phone_cn', 'api_key'];
  const missing = required.filter((c) => !foundCategories.has(c));
  if (missing.length > 0) {
    throw new Error(`Missing expected OCR categories: ${missing.join(', ')}`);
  }
  console.log('[VERIFY_OCR_OK] Real Windows WinRT OCR + MaskVault region matching passed!');
} finally {
  for (const f of [tmpPng, tmpBundle]) {
    try {
      if (fs.existsSync(f)) fs.unlinkSync(f);
    } catch {
      // ignore cleanup error
    }
  }
}

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import electronPath from 'electron';

const root = process.cwd();
const outDir = path.join(root, 'docs', 'screenshots');
fs.mkdirSync(outDir, { recursive: true });

async function captureTheme(theme, fileName) {
  const tmpUserData = fs.mkdtempSync(path.join(os.tmpdir(), `maskvault-cap-${theme}-`));
  fs.writeFileSync(
    path.join(tmpUserData, 'settings.json'),
    JSON.stringify({ language: 'zh', theme }),
    'utf8'
  );
  try {
    await new Promise((resolve, reject) => {
      const child = spawn(
        String(electronPath),
        [`--user-data-dir=${tmpUserData}`, '.'],
        {
          cwd: root,
          stdio: 'inherit',
          env: {
            ...process.env,
            MASKVAULT_CAPTURE_DIR: outDir,
            MASKVAULT_CAPTURE_FILE: fileName,
          },
        }
      );
      child.on('error', reject);
      child.on('exit', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`Capture (${theme}) exited with code ${code}`));
      });
    });

    const file = path.join(outDir, fileName);
    const size = fs.statSync(file).size;
    console.log(`[SCREENSHOT] ${fileName} (${Math.round(size / 1024)} KB)`);
    if (size < 50_000) throw new Error(`Screenshot unexpectedly small: ${fileName} (${size} B)`);
  } finally {
    fs.rmSync(tmpUserData, { recursive: true, force: true });
  }
}

await captureTheme('light', 'light-text-vault.png');
await captureTheme('dark', 'dark-text-vault.png');

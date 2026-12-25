import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { OcrResponse } from '../src/core/types';

function runPowerShellOcr(scriptPath: string, imagePath: string): Promise<OcrResponse> {
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        scriptPath,
        '-ImagePath',
        imagePath,
      ],
      {
        encoding: 'utf8',
        timeout: 30000,
        maxBuffer: 10 * 1024 * 1024,
        windowsHide: true,
      },
      (error, stdout, stderr) => {
        const raw = (stdout || '').trim();
        if (raw) {
          try {
            const parsed = JSON.parse(raw) as OcrResponse;
            resolve(parsed);
            return;
          } catch {
            // Fall through to error return
          }
        }
        resolve({
          ok: false,
          error:
            error?.message ||
            (stderr || '').trim() ||
            'Windows OCR returned an empty or invalid response.',
        });
      }
    );
  });
}

export async function analyzeImageFile(
  imagePath: string,
  scriptPath: string
): Promise<OcrResponse> {
  if (!fs.existsSync(scriptPath)) {
    return { ok: false, error: `OCR script missing: ${scriptPath}` };
  }
  return runPowerShellOcr(scriptPath, imagePath);
}

export async function analyzeImageDataUrl(
  dataUrl: string,
  scriptPath: string
): Promise<OcrResponse> {
  const match = /^data:image\/(png|jpeg|jpg|webp|bmp);base64,(.+)$/i.exec(dataUrl);
  if (!match) {
    return { ok: false, error: 'Unsupported image data URL format.' };
  }
  const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
  const buf = Buffer.from(match[2], 'base64');
  const tmpName = `maskvault-ocr-${crypto.randomUUID()}.${ext}`;
  const tmpPath = path.join(os.tmpdir(), tmpName);

  try {
    fs.writeFileSync(tmpPath, buf);
    return await analyzeImageFile(tmpPath, scriptPath);
  } finally {
    try {
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch {
      // Best-effort cleanup
    }
  }
}

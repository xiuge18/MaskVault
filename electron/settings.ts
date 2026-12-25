import fs from 'node:fs';
import path from 'node:path';
import { AppSettings } from '../src/core/types';

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'zh',
  theme: 'light',
  ruleOverrides: {},
  customTerms: [],
  maskStyle: 'blur',
  maskIntensity: 10,
  autoClearMinutes: 0,
  hotkeys: {
    enabled: true,
    redactClipboard: 'CommandOrControl+Alt+M',
    restoreClipboard: 'CommandOrControl+Alt+R',
    screenshotRedact: 'CommandOrControl+Alt+S',
  },
};

const VALID_AUTO_CLEAR = new Set([0, 15, 30, 60]);

export function loadSettings(userDataPath: string): AppSettings {
  const filePath = path.join(userDataPath, 'settings.json');
  try {
    if (!fs.existsSync(filePath)) return structuredClone(DEFAULT_SETTINGS);
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      language: parsed.language === 'en' ? 'en' : 'zh',
      theme:
        parsed.theme === 'dark' || parsed.theme === 'system'
          ? parsed.theme
          : 'light',
      ruleOverrides:
        parsed.ruleOverrides && typeof parsed.ruleOverrides === 'object'
          ? parsed.ruleOverrides
          : {},
      customTerms: Array.isArray(parsed.customTerms) ? parsed.customTerms : [],
      maskStyle:
        parsed.maskStyle === 'mosaic' || parsed.maskStyle === 'solid'
          ? parsed.maskStyle
          : 'blur',
      maskIntensity:
        typeof parsed.maskIntensity === 'number'
          ? Math.max(1, Math.min(20, Math.round(parsed.maskIntensity)))
          : 10,
      autoClearMinutes:
        typeof parsed.autoClearMinutes === 'number' &&
        VALID_AUTO_CLEAR.has(parsed.autoClearMinutes)
          ? parsed.autoClearMinutes
          : 0,
      hotkeys: {
        enabled: parsed.hotkeys?.enabled !== false,
        redactClipboard:
          typeof parsed.hotkeys?.redactClipboard === 'string' &&
          parsed.hotkeys.redactClipboard.trim()
            ? parsed.hotkeys.redactClipboard.trim()
            : DEFAULT_SETTINGS.hotkeys.redactClipboard,
        restoreClipboard:
          typeof parsed.hotkeys?.restoreClipboard === 'string' &&
          parsed.hotkeys.restoreClipboard.trim()
            ? parsed.hotkeys.restoreClipboard.trim()
            : DEFAULT_SETTINGS.hotkeys.restoreClipboard,
        screenshotRedact:
          typeof parsed.hotkeys?.screenshotRedact === 'string' &&
          parsed.hotkeys.screenshotRedact.trim()
            ? parsed.hotkeys.screenshotRedact.trim()
            : DEFAULT_SETTINGS.hotkeys.screenshotRedact,
      },
    };
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

export function saveSettings(userDataPath: string, settings: AppSettings): void {
  const filePath = path.join(userDataPath, 'settings.json');
  fs.mkdirSync(userDataPath, { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(settings, null, 2), 'utf8');
}

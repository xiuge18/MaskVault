import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  Notification,
  shell,
  Tray,
} from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { matchOcrRegions } from '../src/core/ocrMatcher';
import {
  AppSettings,
  CustomTerm,
  SensitiveRegion,
  ShortcutStatus,
  ThemeMode,
  ToastPayload,
} from '../src/core/types';
import { MaskVaultEngine } from '../src/core/vault';
import { analyzeImageDataUrl } from './ocr';
import { loadSettings, saveSettings } from './settings';

const isSmokeTest = process.env.MASKVAULT_SMOKE_TEST === '1';
const captureDir = process.env.MASKVAULT_CAPTURE_DIR || '';
const isHeadlessMode = isSmokeTest || Boolean(captureDir);

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let settings: AppSettings;
let vault: MaskVaultEngine;
let shortcutStatuses: ShortcutStatus[] = [];
let autoClearTimer: NodeJS.Timeout | null = null;
let snipPollTimer: NodeJS.Timeout | null = null;

function stopSnipPoll(): void {
  if (snipPollTimer) {
    clearInterval(snipPollTimer);
    snipPollTimer = null;
  }
}

function clearAutoClearTimer(): void {
  if (autoClearTimer) {
    clearTimeout(autoClearTimer);
    autoClearTimer = null;
  }
}

function touchVaultActivity(): void {
  clearAutoClearTimer();
  const mins = settings?.autoClearMinutes ?? 0;
  if (!mins || mins <= 0 || !vault || vault.getSnapshot().totalEntries === 0) return;
  autoClearTimer = setTimeout(() => {
    autoClearTimer = null;
    if (vault.getSnapshot().totalEntries === 0) return;
    vault.clear();
    emitVaultUpdated();
    notifyToast({
      type: 'info',
      message:
        settings.language === 'zh'
          ? `空闲已超过 ${mins} 分钟，已自动销毁内存中的脱敏映射`
          : `Vault auto-cleared after ${mins} min of inactivity`,
    });
  }, mins * 60 * 1000);
}

function hashClipboardImage(): string {
  const img = clipboard.readImage();
  if (img.isEmpty()) return '';
  return crypto.createHash('sha1').update(img.toPNG()).digest('hex');
}

function resolveResourcePath(...segments: string[]): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'resources', ...segments);
  }
  return path.join(app.getAppPath(), 'resources', ...segments);
}

function getOcrScriptPath(): string {
  return resolveResourcePath('win-ocr.ps1');
}

function getIconPath(): string {
  const ico = resolveResourcePath('icon.ico');
  if (fs.existsSync(ico)) return ico;
  return resolveResourcePath('icon.png');
}

function emitToRenderer(channel: string, payload?: unknown): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function notifyToast(toast: ToastPayload, osTitle?: string): void {
  emitToRenderer('app:toast', toast);
  if (osTitle && Notification.isSupported() && (!mainWindow || !mainWindow.isFocused())) {
    try {
      new Notification({
        title: osTitle,
        body: toast.message,
        silent: true,
      }).show();
    } catch {
      // Ignore notification errors
    }
  }
}

function emitVaultUpdated(): void {
  emitToRenderer('vault:updated', vault.getSnapshot());
  updateTrayMenu();
}

function showAndFocusWindow(navigateTo?: 'text' | 'screenshot' | 'settings'): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow();
  }
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  if (navigateTo) {
    emitToRenderer('app:navigate', navigateTo);
  }
}

function handleRedactClipboard(): void {
  const raw = clipboard.readText();
  if (!raw || !raw.trim()) {
    notifyToast(
      {
        type: 'info',
        message: settings.language === 'zh' ? '剪贴板里没有可脱敏的文本' : 'Clipboard has no text to redact',
      },
      'MaskVault'
    );
    return;
  }
  const result = vault.redact(raw);
  if (result.matchesFound === 0) {
    notifyToast(
      {
        type: 'info',
        message:
          settings.language === 'zh'
            ? '未在剪贴板中检测到敏感信息'
            : 'No sensitive data detected in clipboard',
      },
      'MaskVault'
    );
    return;
  }
  clipboard.writeText(result.redactedText);
  touchVaultActivity();
  emitVaultUpdated();
  notifyToast(
    {
      type: 'success',
      message:
        settings.language === 'zh'
          ? `已脱敏剪贴板中的 ${result.matchesFound} 处敏感信息（新增 ${result.newEntries} 条映射）`
          : `Redacted ${result.matchesFound} sensitive item(s) in clipboard (${result.newEntries} new)`,
    },
    'MaskVault'
  );
}

function handleRestoreClipboard(): void {
  const raw = clipboard.readText();
  if (!raw || !raw.trim()) {
    notifyToast(
      {
        type: 'info',
        message: settings.language === 'zh' ? '剪贴板里没有可还原的文本' : 'Clipboard has no text to restore',
      },
      'MaskVault'
    );
    return;
  }
  const result = vault.restore(raw);
  if (result.replacedCount === 0) {
    notifyToast(
      {
        type: 'warning',
        message:
          settings.language === 'zh'
            ? '剪贴板中未找到当前会话匹配的占位符'
            : 'No matching session placeholders found in clipboard',
      },
      'MaskVault'
    );
    return;
  }
  clipboard.writeText(result.restoredText);
  touchVaultActivity();
  notifyToast(
    {
      type: 'success',
      message:
        settings.language === 'zh'
          ? `已无损还原剪贴板中的 ${result.replacedCount} 处占位符`
          : `Restored ${result.replacedCount} placeholder(s) in clipboard`,
    },
    'MaskVault'
  );
}

function handleScreenshotFromClipboard(): void {
  const img = clipboard.readImage();
  if (img.isEmpty()) {
    showAndFocusWindow('screenshot');
    notifyToast(
      {
        type: 'info',
        message:
          settings.language === 'zh'
            ? '剪贴板里没有图片，已打开截图打码页'
            : 'No image in clipboard — opened Screenshot Redactor',
      },
      'MaskVault'
    );
    return;
  }
  const dataUrl = img.toDataURL();
  showAndFocusWindow('screenshot');
  emitToRenderer('screenshot:incoming', dataUrl);
}

function registerHotkeys(): ShortcutStatus[] {
  globalShortcut.unregisterAll();
  const defs: Array<{ id: ShortcutStatus['id']; accelerator: string; handler: () => void }> = [
    {
      id: 'redactClipboard',
      accelerator: settings.hotkeys.redactClipboard,
      handler: handleRedactClipboard,
    },
    {
      id: 'restoreClipboard',
      accelerator: settings.hotkeys.restoreClipboard,
      handler: handleRestoreClipboard,
    },
    {
      id: 'screenshotRedact',
      accelerator: settings.hotkeys.screenshotRedact,
      handler: handleScreenshotFromClipboard,
    },
  ];

  shortcutStatuses = defs.map((d) => {
    if (!settings.hotkeys.enabled || !d.accelerator) {
      return { id: d.id, accelerator: d.accelerator, registered: false };
    }
    try {
      const ok = globalShortcut.register(d.accelerator, d.handler);
      return { id: d.id, accelerator: d.accelerator, registered: ok };
    } catch {
      return { id: d.id, accelerator: d.accelerator, registered: false };
    }
  });

  return shortcutStatuses;
}

function updateTrayMenu(): void {
  if (!tray) return;
  const zh = settings.language === 'zh';
  const count = vault.getSnapshot().totalEntries;
  const menu = Menu.buildFromTemplate([
    {
      label: zh ? `打开 MaskVault（${count} 条映射）` : `Open MaskVault (${count} mappings)`,
      click: () => showAndFocusWindow(),
    },
    { type: 'separator' },
    {
      label: zh ? '一键脱敏剪贴板' : 'Redact Clipboard',
      click: handleRedactClipboard,
    },
    {
      label: zh ? '一键还原剪贴板' : 'Restore Clipboard',
      click: handleRestoreClipboard,
    },
    {
      label: zh ? '截图离线智能打码' : 'Screenshot Redactor',
      click: handleScreenshotFromClipboard,
    },
    { type: 'separator' },
    {
      label: zh ? '销毁会话映射表' : 'Destroy Session Vault',
      click: () => {
        clearAutoClearTimer();
        vault.clear();
        emitVaultUpdated();
        notifyToast({
          type: 'info',
          message: zh ? '已清空内存中的全部脱敏映射' : 'All in-memory vault mappings cleared',
        });
      },
    },
    {
      label: zh ? '退出 MaskVault' : 'Quit MaskVault',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
  tray.setToolTip(
    zh ? `MaskVault — 离线隐私脱敏（${count} 条内存映射）` : `MaskVault — Offline Privacy Vault (${count} mappings)`
  );
}

function createTray(): void {
  const iconFile = resolveResourcePath('icon.png');
  const icon = fs.existsSync(iconFile)
    ? nativeImage.createFromPath(iconFile).resize({ width: 16, height: 16 })
    : nativeImage.createEmpty();
  tray = new Tray(icon);
  tray.on('click', () => showAndFocusWindow());
  updateTrayMenu();
}

function getWindowBgColor(mode: ThemeMode): string {
  const isDark =
    mode === 'dark' || (mode === 'system' && nativeTheme.shouldUseDarkColors);
  return isDark ? '#141517' : '#F5F6F8';
}

function createMainWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 780,
    minWidth: 960,
    minHeight: 640,
    show: !isHeadlessMode,
    frame: false,
    backgroundColor: getWindowBgColor(settings.theme),
    icon: getIconPath(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  mainWindow.on('close', (event) => {
    if (!isQuitting && !isHeadlessMode && tray) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  if (captureDir) {
    const timer = setTimeout(() => {
      console.error('[CAPTURE_FAIL] Timeout waiting for screenshot capture');
      app.exit(1);
    }, 25000);

    mainWindow.webContents.once('did-finish-load', async () => {
      try {
        fs.mkdirSync(captureDir, { recursive: true });
        await new Promise((r) => setTimeout(r, 900));

        // Load demo sample and redact it so screenshots showcase real highlighted tokens + RAM vault
        await mainWindow!.webContents.executeJavaScript(`(() => {
          const btns = Array.from(document.querySelectorAll('button'));
          const demoBtn = btns.find((b) => /载入示例|Load Demo/.test(b.textContent || ''));
          if (demoBtn) demoBtn.click();
        })()`);
        await new Promise((r) => setTimeout(r, 300));
        await mainWindow!.webContents.executeJavaScript(`(() => {
          const btns = Array.from(document.querySelectorAll('button'));
          const redactBtn = btns.find((b) => /一键脱敏|Redact/.test(b.textContent || ''));
          if (redactBtn) redactBtn.click();
        })()`);

        // Wait until highlighted tokens are actually rendered AND CSS transitions finish
        await mainWindow!.webContents.executeJavaScript(`new Promise((resolve) => {
          const start = Date.now();
          const check = () => {
            if (document.querySelectorAll('.token-pill').length >= 6 || Date.now() - start > 6000) {
              setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 600))), 200);
            } else {
              setTimeout(check, 100);
            }
          };
          check();
        })`);

        // Wait for transient toast to auto-dismiss so screenshots look spotless
        await mainWindow!.webContents.executeJavaScript(`(() => {
          const toast = document.querySelector('.toast');
          if (toast) toast.remove();
        })()`);
        await mainWindow!.webContents.executeJavaScript(`new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 300))))`);

        const targetFile = process.env.MASKVAULT_CAPTURE_FILE || 'light-text-vault.png';
        const img = await mainWindow!.webContents.capturePage();
        fs.writeFileSync(path.join(captureDir, targetFile), img.toPNG());

        clearTimeout(timer);
        console.log(`[CAPTURE_OK] file=${targetFile}`);
        isQuitting = true;
        app.exit(0);
      } catch (err) {
        clearTimeout(timer);
        console.error('[CAPTURE_FAIL]', err);
        app.exit(1);
      }
    });
  } else if (isSmokeTest) {
    const timer = setTimeout(() => {
      console.error('[SMOKE_FAIL] Timeout waiting for renderer mount');
      app.exit(1);
    }, 15000);

    mainWindow.webContents.on('render-process-gone', (_e, details) => {
      clearTimeout(timer);
      console.error('[SMOKE_FAIL] Renderer process gone:', details.reason);
      app.exit(1);
    });

    mainWindow.webContents.on('did-fail-load', (_e, code, desc) => {
      clearTimeout(timer);
      console.error(`[SMOKE_FAIL] did-fail-load (${code}): ${desc}`);
      app.exit(1);
    });

    mainWindow.webContents.once('did-finish-load', async () => {
      try {
        await new Promise((r) => setTimeout(r, 800));
        const check = (await mainWindow!.webContents.executeJavaScript(
          `(() => ({
            rootChildren: document.getElementById('root')?.children.length || 0,
            hasBridge: typeof window.maskvault === 'object',
            title: document.title,
            theme: document.documentElement.dataset.theme || ''
          }))()`
        )) as { rootChildren: number; hasBridge: boolean; title: string; theme: string };
        clearTimeout(timer);
        if (check.rootChildren > 0 && check.hasBridge) {
          console.log(
            `[SMOKE_OK] title=${check.title} rootChildren=${check.rootChildren} hasBridge=${check.hasBridge} theme=${check.theme}`
          );
          isQuitting = true;
          app.exit(0);
        } else {
          console.error('[SMOKE_FAIL] Invalid mount state:', JSON.stringify(check));
          app.exit(1);
        }
      } catch (err) {
        clearTimeout(timer);
        console.error('[SMOKE_FAIL] JS check error:', err);
        app.exit(1);
      }
    });
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('app:getVersion', () => app.getVersion());

  // Vault operations
  ipcMain.handle('vault:redact', (_e, text: string) => {
    const res = vault.redact(String(text ?? ''));
    touchVaultActivity();
    emitVaultUpdated();
    return res;
  });

  ipcMain.handle('vault:restore', (_e, text: string) => {
    touchVaultActivity();
    return vault.restore(String(text ?? ''));
  });

  ipcMain.handle('vault:getSnapshot', () => {
    return vault.getSnapshot();
  });

  ipcMain.handle('vault:removeEntry', (_e, placeholder: string) => {
    const removed = vault.removePlaceholder(String(placeholder ?? ''));
    if (removed) {
      if (vault.getSnapshot().totalEntries === 0) clearAutoClearTimer();
      emitVaultUpdated();
    }
    return vault.getSnapshot();
  });

  ipcMain.handle('vault:clear', () => {
    clearAutoClearTimer();
    vault.clear();
    emitVaultUpdated();
    return vault.getSnapshot();
  });

  ipcMain.handle('vault:getRules', () => {
    return vault.getRules().map(({ patterns: _patterns, ...rest }) => rest);
  });

  // Settings & hotkeys
  ipcMain.handle('settings:get', () => {
    return { settings, shortcutStatuses };
  });

  ipcMain.handle('settings:update', (_e, patch: Partial<AppSettings>) => {
    if (patch.language === 'zh' || patch.language === 'en') {
      settings.language = patch.language;
    }
    if (patch.theme === 'light' || patch.theme === 'dark' || patch.theme === 'system') {
      settings.theme = patch.theme;
      nativeTheme.themeSource = settings.theme;
      mainWindow?.setBackgroundColor(getWindowBgColor(settings.theme));
    }
    if (patch.ruleOverrides && typeof patch.ruleOverrides === 'object') {
      settings.ruleOverrides = { ...settings.ruleOverrides, ...patch.ruleOverrides };
      vault.applyRuleOverrides(settings.ruleOverrides);
    }
    if (Array.isArray(patch.customTerms)) {
      settings.customTerms = patch.customTerms as CustomTerm[];
      vault.setCustomTerms(settings.customTerms);
    }
    if (patch.maskStyle === 'blur' || patch.maskStyle === 'mosaic' || patch.maskStyle === 'solid') {
      settings.maskStyle = patch.maskStyle;
    }
    if (typeof patch.maskIntensity === 'number') {
      settings.maskIntensity = Math.max(1, Math.min(20, Math.round(patch.maskIntensity)));
    }
    if (typeof patch.autoClearMinutes === 'number') {
      settings.autoClearMinutes = [0, 15, 30, 60].includes(patch.autoClearMinutes)
        ? patch.autoClearMinutes
        : 0;
      touchVaultActivity();
    }
    if (patch.hotkeys && typeof patch.hotkeys === 'object') {
      settings.hotkeys = { ...settings.hotkeys, ...patch.hotkeys };
      registerHotkeys();
    }
    saveSettings(app.getPath('userData'), settings);
    updateTrayMenu();
    return { settings, shortcutStatuses };
  });

  // Clipboard helpers
  ipcMain.handle('clipboard:readText', () => clipboard.readText());
  ipcMain.handle('clipboard:writeText', (_e, text: string) => {
    clipboard.writeText(String(text ?? ''));
    return true;
  });
  ipcMain.handle('clipboard:readImage', () => {
    const img = clipboard.readImage();
    if (img.isEmpty()) return null;
    const size = img.getSize();
    return {
      dataUrl: img.toDataURL(),
      width: size.width,
      height: size.height,
    };
  });
  ipcMain.handle('clipboard:writeImage', (_e, dataUrl: string) => {
    const img = nativeImage.createFromDataURL(String(dataUrl ?? ''));
    if (img.isEmpty()) return false;
    clipboard.writeImage(img);
    return true;
  });

  // Launch Windows Snipping Tool (ms-screenclip:) and wait for a new clipboard image
  ipcMain.handle('screenshot:triggerSnip', async () => {
    stopSnipPoll();
    const initialHash = hashClipboardImage();
    const startedAt = Date.now();
    try {
      await shell.openExternal('ms-screenclip:');
    } catch {
      return { started: false };
    }
    mainWindow?.minimize();

    snipPollTimer = setInterval(() => {
      if (Date.now() - startedAt > 35000) {
        stopSnipPoll();
        return;
      }
      const img = clipboard.readImage();
      if (img.isEmpty()) return;
      const currentHash = crypto.createHash('sha1').update(img.toPNG()).digest('hex');
      if (currentHash && currentHash !== initialHash) {
        stopSnipPoll();
        const dataUrl = img.toDataURL();
        showAndFocusWindow('screenshot');
        emitToRenderer('screenshot:incoming', dataUrl);
      }
    }, 400);

    return { started: true };
  });

  // Native Windows WinRT OCR + Sensitive Region matching
  ipcMain.handle('ocr:analyze', async (_e, dataUrl: string) => {
    const ocr = await analyzeImageDataUrl(String(dataUrl ?? ''), getOcrScriptPath());
    if (!ocr.ok || !ocr.lines) {
      return { ok: false, error: ocr.error || 'OCR failed', regions: [] as SensitiveRegion[] };
    }
    const regions = matchOcrRegions(ocr.lines, vault, {
      imageWidth: ocr.imageWidth,
      imageHeight: ocr.imageHeight,
      padding: 4,
    });
    return {
      ok: true,
      language: ocr.language,
      imageWidth: ocr.imageWidth,
      imageHeight: ocr.imageHeight,
      lineCount: ocr.lines.length,
      regions,
    };
  });

  // File dialogs
  ipcMain.handle('file:openImage', async () => {
    if (!mainWindow) return null;
    const res = await dialog.showOpenDialog(mainWindow, {
      title: settings.language === 'zh' ? '选择需要打码的截图' : 'Select Screenshot to Redact',
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp'] }],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const filePath = res.filePaths[0];
    const ext = path.extname(filePath).toLowerCase().replace('.', '') || 'png';
    const mime = ext === 'jpg' ? 'jpeg' : ext;
    const buf = fs.readFileSync(filePath);
    return {
      name: path.basename(filePath),
      dataUrl: `data:image/${mime};base64,${buf.toString('base64')}`,
    };
  });

  ipcMain.handle('file:saveImage', async (_e, dataUrl: string) => {
    if (!mainWindow) return { saved: false };
    const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const res = await dialog.showSaveDialog(mainWindow, {
      title: settings.language === 'zh' ? '导出脱敏截图' : 'Export Redacted Screenshot',
      defaultPath: `maskvault-${ts}.png`,
      filters: [{ name: 'PNG Image', extensions: ['png'] }],
    });
    if (res.canceled || !res.filePath) return { saved: false };
    const m = /^data:image\/png;base64,(.+)$/i.exec(String(dataUrl ?? ''));
    if (!m) return { saved: false, error: 'Invalid PNG data URL' };
    fs.writeFileSync(res.filePath, Buffer.from(m[1], 'base64'));
    return { saved: true, path: res.filePath };
  });

  // Window controls
  ipcMain.handle('window:minimize', () => mainWindow?.minimize());
  ipcMain.handle('window:toggleMaximize', () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      return false;
    }
    mainWindow.maximize();
    return true;
  });
  ipcMain.handle('window:hideToTray', () => {
    if (tray) {
      mainWindow?.hide();
    } else {
      isQuitting = true;
      app.quit();
    }
  });
  ipcMain.handle('window:isMaximized', () => mainWindow?.isMaximized() ?? false);
}

const gotLock = isHeadlessMode ? true : app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showAndFocusWindow();
  });

  app.whenReady().then(() => {
    app.setAppUserModelId('io.maskvault.desktop');
    settings = loadSettings(app.getPath('userData'));
    nativeTheme.themeSource = settings.theme;
    vault = new MaskVaultEngine({
      ruleOverrides: settings.ruleOverrides,
      customTerms: settings.customTerms,
    });

    registerIpcHandlers();
    createMainWindow();
    if (!isHeadlessMode) {
      createTray();
      registerHotkeys();
    }
  });

  app.on('will-quit', () => {
    stopSnipPoll();
    clearAutoClearTimer();
    globalShortcut.unregisterAll();
    if (vault) vault.clear();
  });

  app.on('window-all-closed', () => {
    if (isHeadlessMode || isQuitting || process.platform !== 'darwin') {
      if (isHeadlessMode || !tray) {
        app.quit();
      }
    }
  });
}

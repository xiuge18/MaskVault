import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppSettings,
  RedactionResult,
  RestoreResult,
  RuleCategory,
  SensitiveRegion,
  ShortcutStatus,
  ToastPayload,
  VaultSnapshot,
} from '../src/core/types';

export interface RuleDescriptor {
  id: Exclude<RuleCategory, 'custom'>;
  prefix: string;
  labelZh: string;
  labelEn: string;
  descriptionZh: string;
  descriptionEn: string;
  example: string;
  priority: number;
  enabledByDefault: boolean;
  enabled: boolean;
}

export interface OcrAnalyzeResult {
  ok: boolean;
  language?: string;
  imageWidth?: number;
  imageHeight?: number;
  lineCount?: number;
  regions: SensitiveRegion[];
  error?: string;
}

export interface MaskVaultApi {
  getAppVersion(): Promise<string>;
  redact(text: string): Promise<RedactionResult>;
  restore(text: string): Promise<RestoreResult>;
  getVaultSnapshot(): Promise<VaultSnapshot>;
  removeVaultEntry(placeholder: string): Promise<VaultSnapshot>;
  clearVault(): Promise<VaultSnapshot>;
  getRules(): Promise<RuleDescriptor[]>;
  getSettings(): Promise<{ settings: AppSettings; shortcutStatuses: ShortcutStatus[] }>;
  updateSettings(
    patch: Partial<AppSettings>
  ): Promise<{ settings: AppSettings; shortcutStatuses: ShortcutStatus[] }>;
  readClipboardText(): Promise<string>;
  writeClipboardText(text: string): Promise<boolean>;
  readClipboardImage(): Promise<{ dataUrl: string; width: number; height: number } | null>;
  writeClipboardImage(dataUrl: string): Promise<boolean>;
  triggerScreenSnip(): Promise<{ started: boolean }>;
  analyzeScreenshot(dataUrl: string): Promise<OcrAnalyzeResult>;
  openImageFile(): Promise<{ name: string; dataUrl: string } | null>;
  saveImageFile(dataUrl: string): Promise<{ saved: boolean; path?: string; error?: string }>;
  minimizeWindow(): Promise<void>;
  toggleMaximizeWindow(): Promise<boolean>;
  hideWindowToTray(): Promise<void>;
  isWindowMaximized(): Promise<boolean>;
  onVaultUpdated(cb: (snapshot: VaultSnapshot) => void): () => void;
  onIncomingScreenshot(cb: (dataUrl: string) => void): () => void;
  onNavigate(cb: (tab: 'text' | 'screenshot' | 'settings') => void): () => void;
  onToast(cb: (toast: ToastPayload) => void): () => void;
}

const api: MaskVaultApi = {
  getAppVersion: () => ipcRenderer.invoke('app:getVersion'),
  redact: (text) => ipcRenderer.invoke('vault:redact', text),
  restore: (text) => ipcRenderer.invoke('vault:restore', text),
  getVaultSnapshot: () => ipcRenderer.invoke('vault:getSnapshot'),
  removeVaultEntry: (placeholder) => ipcRenderer.invoke('vault:removeEntry', placeholder),
  clearVault: () => ipcRenderer.invoke('vault:clear'),
  getRules: () => ipcRenderer.invoke('vault:getRules'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  readClipboardText: () => ipcRenderer.invoke('clipboard:readText'),
  writeClipboardText: (text) => ipcRenderer.invoke('clipboard:writeText', text),
  readClipboardImage: () => ipcRenderer.invoke('clipboard:readImage'),
  writeClipboardImage: (dataUrl) => ipcRenderer.invoke('clipboard:writeImage', dataUrl),
  triggerScreenSnip: () => ipcRenderer.invoke('screenshot:triggerSnip'),
  analyzeScreenshot: (dataUrl) => ipcRenderer.invoke('ocr:analyze', dataUrl),
  openImageFile: () => ipcRenderer.invoke('file:openImage'),
  saveImageFile: (dataUrl) => ipcRenderer.invoke('file:saveImage', dataUrl),
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  toggleMaximizeWindow: () => ipcRenderer.invoke('window:toggleMaximize'),
  hideWindowToTray: () => ipcRenderer.invoke('window:hideToTray'),
  isWindowMaximized: () => ipcRenderer.invoke('window:isMaximized'),
  onVaultUpdated: (cb) => {
    const listener = (_e: Electron.IpcRendererEvent, snap: VaultSnapshot) => cb(snap);
    ipcRenderer.on('vault:updated', listener);
    return () => ipcRenderer.removeListener('vault:updated', listener);
  },
  onIncomingScreenshot: (cb) => {
    const listener = (_e: Electron.IpcRendererEvent, dataUrl: string) => cb(dataUrl);
    ipcRenderer.on('screenshot:incoming', listener);
    return () => ipcRenderer.removeListener('screenshot:incoming', listener);
  },
  onNavigate: (cb) => {
    const listener = (_e: Electron.IpcRendererEvent, tab: 'text' | 'screenshot' | 'settings') =>
      cb(tab);
    ipcRenderer.on('app:navigate', listener);
    return () => ipcRenderer.removeListener('app:navigate', listener);
  },
  onToast: (cb) => {
    const listener = (_e: Electron.IpcRendererEvent, toast: ToastPayload) => cb(toast);
    ipcRenderer.on('app:toast', listener);
    return () => ipcRenderer.removeListener('app:toast', listener);
  },
};

contextBridge.exposeInMainWorld('maskvault', api);

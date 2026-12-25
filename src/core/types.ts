export type RuleCategory =
  | 'private_key'
  | 'connection_string'
  | 'webhook_url'
  | 'jwt'
  | 'api_key'
  | 'secret_assignment'
  | 'email'
  | 'id_card_cn'
  | 'bank_card'
  | 'phone_cn'
  | 'ip_address'
  | 'user_path'
  | 'custom';

export type AppLanguage = 'zh' | 'en';
export type ThemeMode = 'light' | 'dark' | 'system';
export type MaskStyle = 'blur' | 'mosaic' | 'solid';

export interface RedactionRule {
  id: Exclude<RuleCategory, 'custom'>;
  prefix: string;
  labelZh: string;
  labelEn: string;
  descriptionZh: string;
  descriptionEn: string;
  example: string;
  priority: number; // lower number = higher priority
  enabledByDefault: boolean;
  patterns: RulePattern[];
}

export interface RulePattern {
  regex: RegExp;
  captureGroup?: number; // redact only this capture group if specified
  validate?: (value: string) => boolean;
}

export interface CustomTerm {
  id: string;
  term: string;
  prefix?: string;
  caseSensitive: boolean;
  enabled: boolean;
}

export interface RedactionMatch {
  start: number;
  end: number;
  value: string;
  category: RuleCategory;
  prefix: string;
  priority: number;
}

export interface VaultEntry {
  placeholder: string;
  original: string;
  category: RuleCategory;
  prefix: string;
  count: number;
  createdAt: number;
}

export interface RedactionResult {
  redactedText: string;
  matchesFound: number;
  newEntries: number;
  reusedEntries: number;
  countsByCategory: Partial<Record<RuleCategory, number>>;
}

export interface RestoreResult {
  restoredText: string;
  replacedCount: number;
  unresolvedPlaceholders: string[];
}

export interface VaultSnapshot {
  entries: VaultEntry[];
  totalEntries: number;
  totalOccurrences: number;
}

export interface OcrWord {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface OcrLine {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  words: OcrWord[];
}

export interface OcrResponse {
  ok: boolean;
  language?: string;
  imageWidth?: number;
  imageHeight?: number;
  lines?: OcrLine[];
  error?: string;
}

export interface SensitiveRegion {
  id: string;
  category: RuleCategory | 'manual';
  prefix: string;
  matchedText: string;
  x: number;
  y: number;
  width: number;
  height: number;
  enabled: boolean;
  manual: boolean;
}

export interface HotkeyConfig {
  enabled: boolean;
  redactClipboard: string;
  restoreClipboard: string;
  screenshotRedact: string;
}

export interface ShortcutStatus {
  id: 'redactClipboard' | 'restoreClipboard' | 'screenshotRedact';
  accelerator: string;
  registered: boolean;
}

export interface AppSettings {
  language: AppLanguage;
  theme: ThemeMode;
  ruleOverrides: Record<string, boolean>;
  customTerms: CustomTerm[];
  maskStyle: MaskStyle;
  maskIntensity: number; // 1..20
  autoClearMinutes: number; // 0 = off, 15 | 30 | 60
  hotkeys: HotkeyConfig;
}

export interface ToastPayload {
  type: 'success' | 'info' | 'warning' | 'error';
  message: string;
}

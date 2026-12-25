import type { AppLanguage, MaskStyle, RuleCategory } from '../core/types';

export const CATEGORY_LABELS: Record<
  RuleCategory | 'manual',
  { zh: string; en: string; lightColor: string; darkColor: string }
> = {
  private_key: { zh: '私钥证书', en: 'Private Key', lightColor: '#E11D48', darkColor: '#FB7185' },
  connection_string: { zh: '连接串', en: 'Conn String', lightColor: '#BE123C', darkColor: '#FDA4AF' },
  webhook_url: { zh: 'Webhook 地址', en: 'Webhook', lightColor: '#C2410C', darkColor: '#FB923C' },
  jwt: { zh: 'JWT 令牌', en: 'JWT Token', lightColor: '#D97706', darkColor: '#FBBF24' },
  api_key: { zh: 'API 密钥', en: 'API Key', lightColor: '#DC2626', darkColor: '#F87171' },
  secret_assignment: { zh: '凭证/密码', en: 'Secret', lightColor: '#EA580C', darkColor: '#FB923C' },
  email: { zh: '电子邮箱', en: 'Email', lightColor: '#0284C7', darkColor: '#38BDF8' },
  id_card_cn: { zh: '身份证号', en: 'CN ID Card', lightColor: '#A21CAF', darkColor: '#E879F9' },
  bank_card: { zh: '银行卡号', en: 'Bank Card', lightColor: '#0F766E', darkColor: '#2DD4BF' },
  phone_cn: { zh: '手机号码', en: 'CN Phone', lightColor: '#6D28D9', darkColor: '#A78BFA' },
  ip_address: { zh: 'IP 地址', en: 'IPv4', lightColor: '#0369A1', darkColor: '#60A5FA' },
  user_path: { zh: '用户路径', en: 'User Path', lightColor: '#059669', darkColor: '#34D399' },
  custom: { zh: '自定义词', en: 'Custom', lightColor: '#B45309', darkColor: '#FCD34D' },
  manual: { zh: '手动框选', en: 'Manual Box', lightColor: '#475569', darkColor: '#94A3B8' },
};

export function getCategoryColor(
  category: RuleCategory | 'manual',
  resolvedTheme: 'light' | 'dark'
): string {
  const meta = CATEGORY_LABELS[category] ?? CATEGORY_LABELS.manual;
  return resolvedTheme === 'dark' ? meta.darkColor : meta.lightColor;
}

export const MASK_STYLE_LABELS: Record<MaskStyle, { zh: string; en: string }> = {
  blur: { zh: '高斯模糊', en: 'Gaussian Blur' },
  mosaic: { zh: '像素马赛克', en: 'Mosaic' },
  solid: { zh: '纯黑遮罩', en: 'Solid Bar' },
};

export function t(lang: AppLanguage) {
  const zh = lang === 'zh';
  return {
    appName: 'MaskVault',
    offlineBadge: zh ? '100% 离线 · 仅存内存' : '100% Offline · RAM Only',
    vaultCount: (n: number) => (zh ? `${n} 条映射` : `${n} mapped`),
    navText: zh ? '文本脱敏台' : 'Text Vault',
    navScreenshot: zh ? '截图打码' : 'Screenshot',
    navSettings: zh ? '规则与快捷键' : 'Rules & Keys',
    destroyVault: zh ? '销毁全部映射' : 'Destroy Vault',
    hideToTray: zh ? '最小化到托盘' : 'Hide to tray',
    themeLight: zh ? '浅色' : 'Light',
    themeDark: zh ? '深色' : 'Dark',
    themeSystem: zh ? '自动' : 'Auto',
    toggleTheme: zh ? '切换明暗主题' : 'Toggle theme',

    // Text vault view
    textTitle: zh ? '可逆文本脱敏台' : 'Reversible Text Vault',
    textSubtitle: zh
      ? '在本地把密钥、邮箱、手机号、路径等替换成占位符，拿到 AI 回复后再一键无损还原。'
      : 'Replace secrets, emails, phones, and paths locally with placeholders, then restore AI replies losslessly.',
    btnPaste: zh ? '粘贴剪贴板' : 'Paste',
    btnRedact: zh ? '一键脱敏' : 'Redact',
    btnRestore: zh ? '一键还原' : 'Restore',
    btnCopy: zh ? '复制结果' : 'Copy Output',
    btnUseAsInput: zh ? '回填左侧' : 'Use as Input',
    btnDemo: zh ? '载入示例' : 'Load Demo',
    btnClearInput: zh ? '清空' : 'Clear',
    vaultSearchPlaceholder: zh ? '筛选占位符或内容…' : 'Filter placeholders…',
    fileLoaded: (name: string) => (zh ? `已载入本地文件：${name}` : `Loaded local file: ${name}`),
    fileTooLarge: zh ? '文件超过 2 MB，请截取片段后拖入' : 'File exceeds 2 MB limit',
    inputLabel: zh ? '原文 / AI 回复（含占位符）' : 'Original Text / AI Reply',
    inputPlaceholder: zh
      ? '在此粘贴或拖入 .env / .log / .json / 代码文件，按 Ctrl+Enter 快速脱敏…'
      : 'Paste or drop .env / .log / .json / code files, press Ctrl+Enter to redact…',
    outputLabel: zh ? '处理结果' : 'Output',
    outputPlaceholder: zh
      ? '点击「一键脱敏」或「一键还原」后，结果会显示在这里。'
      : 'Click Redact or Restore to see your processed text here.',
    viewHighlight: zh ? '高亮视图' : 'Highlight',
    viewRaw: zh ? '纯文本' : 'Raw',
    vaultPanelTitle: zh ? '会话映射表' : 'Session Vault',
    vaultRamNote: zh ? '仅驻留易失内存，退出即毁' : 'Volatile RAM only · wiped on exit',
    vaultEmpty: zh
      ? '当前会话还没有脱敏映射。脱敏后可在这里查看占位符、临时窥视原文或单独移除。'
      : 'No mappings in this session yet. Redact text to inspect, peek, or remove placeholders.',
    statMatches: (n: number) => (zh ? `命中 ${n} 处` : `${n} matches`),
    statNew: (n: number) => (zh ? `新增 ${n}` : `${n} new`),
    statReused: (n: number) => (zh ? `复用 ${n}` : `${n} reused`),
    statRestored: (n: number) => (zh ? `已还原 ${n} 处` : `${n} restored`),
    statUnresolved: (n: number) => (zh ? `${n} 个未匹配占位符` : `${n} unresolved`),
    copied: zh ? '已复制到剪贴板' : 'Copied to clipboard',
    nothingToProcess: zh ? '请先输入或粘贴文本' : 'Please enter or paste text first',
    noSensitiveFound: zh ? '未检测到需要脱敏的敏感信息' : 'No sensitive items detected',
    vaultCleared: zh ? '已销毁内存中的全部映射' : 'Cleared all in-memory vault mappings',

    // Screenshot view
    shotTitle: zh ? '截图离线智能打码' : 'Offline Screenshot Redactor',
    shotSubtitle: zh
      ? '调用 Windows 原生离线 OCR 引擎定位敏感信息，点击任意框切换打码或放行，全程零上传。'
      : 'Uses native Windows offline OCR to locate sensitive text. Click any box to toggle redaction — zero uploads.',
    btnFromClipboard: zh ? '从剪贴板导入' : 'From Clipboard',
    btnSnipScreen: zh ? '系统截图' : 'Snip Screen',
    btnOpenImage: zh ? '选择图片' : 'Open Image',
    btnRescan: zh ? '重新识别' : 'Rescan OCR',
    btnClearImage: zh ? '清空图片' : 'Clear Image',
    snipStarted: zh ? '已唤起 Windows 截图工具，框选后将自动导入' : 'Snipping Tool opened — selection will load automatically',
    snipFailed: zh ? '未能唤起系统截图工具，请按 Win+Shift+S 后粘贴' : 'Could not launch Snipping Tool — press Win+Shift+S and paste',
    btnManualMode: zh ? '手动框选' : 'Manual Box',
    btnSelectMode: zh ? '点击切换' : 'Toggle Mode',
    btnUndoManual: zh ? '撤销手动框' : 'Undo Box',
    btnMaskAll: zh ? '全部打码' : 'Mask All',
    btnUnmaskAll: zh ? '全部放行' : 'Unmask All',
    btnCopyImage: zh ? '复制脱敏图' : 'Copy Image',
    btnExportPng: zh ? '导出 PNG' : 'Export PNG',
    dropTitle: zh ? '拖入截图、按 Ctrl+V 粘贴，或从剪贴板导入' : 'Drop a screenshot, press Ctrl+V, or import from clipboard',
    dropDesc: zh
      ? '支持 PNG / JPG / WebP · 识别完全在 Windows 本地执行，临时文件自动销毁'
      : 'PNG / JPG / WebP · Recognition runs locally via Windows OCR; temp files auto-deleted',
    scanning: zh ? '正在调用 Windows 离线 OCR 扫描中…' : 'Scanning with Windows offline OCR…',
    ocrReady: (lang: string, lines: number) =>
      zh ? `离线 OCR · ${lang} · ${lines} 行` : `Offline OCR · ${lang} · ${lines} lines`,
    regionsTitle: zh ? '敏感区域列表' : 'Detected Regions',
    regionsEmpty: zh ? '暂未检测到敏感区域，可在左侧切换「手动框选」自行添加。' : 'No regions detected yet. Use Manual Box to add custom masks.',
    styleLabel: zh ? '打码样式' : 'Mask Style',
    intensityLabel: zh ? '遮挡强度' : 'Intensity',
    noClipboardImg: zh ? '剪贴板里没有图片' : 'No image found in clipboard',
    imgCopied: zh ? '脱敏图片已复制到剪贴板' : 'Redacted image copied to clipboard',
    imgExported: (p: string) => (zh ? `已导出到 ${p}` : `Exported to ${p}`),

    // Settings view
    settingsTitle: zh ? '规则、词库与快捷键' : 'Rules, Watchwords & Shortcuts',
    settingsSubtitle: zh
      ? '仅非敏感偏好设置保存在本地 settings.json，脱敏映射原文永不落盘。'
      : 'Only non-sensitive preferences are saved locally in settings.json. Secret originals never touch disk.',
    builtInRulesTitle: zh ? '内置识别规则' : 'Built-in Detection Rules',
    customTermsTitle: zh ? '自定义敏感词库' : 'Custom Watchwords',
    customTermPlaceholder: zh ? '输入公司名、项目代号、内部域名…' : 'Company name, codename, internal domain…',
    customPrefixPlaceholder: zh ? '占位符前缀 (如 COMPANY)' : 'Prefix (e.g. COMPANY)',
    caseSensitive: zh ? '区分大小写' : 'Case sensitive',
    btnAddTerm: zh ? '添加词条' : 'Add Term',
    noCustomTerms: zh ? '尚未添加自定义敏感词。' : 'No custom watchwords added yet.',
    hotkeysTitle: zh ? '全局快捷键' : 'Global Shortcuts',
    hotkeysEnable: zh ? '启用系统全局快捷键' : 'Enable system global shortcuts',
    hotkeyRecording: zh ? '按下新组合键… (Esc 取消)' : 'Press keys… (Esc to cancel)',
    hotkeyClickToEdit: zh ? '点击录制自定义快捷键' : 'Click to record custom shortcut',
    hotkeyReset: zh ? '恢复默认' : 'Reset Defaults',
    hotkeyNeedModifier: zh ? '请至少包含 Ctrl / Alt / Shift 之一' : 'Include at least Ctrl, Alt, or Shift',
    autoClearLabel: zh ? '空闲自动销毁内存映射' : 'Auto-destroy idle vault',
    autoClearOff: zh ? '关闭' : 'Off',
    autoClearMin: (m: number) => (zh ? `${m} 分钟` : `${m}m`),
    hotkeyRedact: zh ? '一键脱敏剪贴板' : 'Redact clipboard',
    hotkeyRestore: zh ? '一键还原剪贴板' : 'Restore clipboard',
    hotkeyShot: zh ? '导入剪贴板截图打码' : 'Screenshot redactor',
    hotkeyOk: zh ? '已注册' : 'Active',
    hotkeyFail: zh ? '未启用或被占用' : 'Inactive / conflict',
    privacyTitle: zh ? '隐私与离线架构承诺' : 'Privacy & Offline Guarantee',
    privacyItems: zh
      ? [
          '零网络请求：生产环境 CSP 锁定 connect-src \'none\'，不含任何统计、遥测或在线字体。',
          '零敏感落盘：脱敏映射表仅存易失内存，关闭退出或点击销毁即刻清空。',
          '原生离线 OCR：直接调用 Windows 11 系统级 Windows.Media.Ocr，识别完毕立即删除临时文件。',
          '开源可审计：MIT 协议，Electron 上下文隔离与严格沙箱模式运行。',
        ]
      : [
          'Zero network access: production CSP enforces connect-src \'none\' with no telemetry or remote fonts.',
          'Zero secret persistence: vault mappings live strictly in volatile RAM and clear on exit or destroy.',
          'Native offline OCR: calls Windows 11 Windows.Media.Ocr directly and deletes temp images immediately.',
          'Open & auditable: MIT licensed, running under Electron contextIsolation and sandbox mode.',
        ],
  };
}

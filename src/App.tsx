import { useCallback, useEffect, useState } from 'react';
import type { RuleDescriptor } from '../electron/preload';
import { RulesSettingsView } from './components/RulesSettingsView';
import { ScreenshotRedactorView } from './components/ScreenshotRedactorView';
import { NavTab, Sidebar } from './components/Sidebar';
import { TextVaultView } from './components/TextVaultView';
import { TitleBar } from './components/TitleBar';
import type {
  AppLanguage,
  AppSettings,
  CustomTerm,
  MaskStyle,
  ShortcutStatus,
  ThemeMode,
  ToastPayload,
  VaultSnapshot,
} from './core/types';
import { t } from './i18n/messages';

const INITIAL_SETTINGS: AppSettings = {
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

export function App() {
  const [appVersion, setAppVersion] = useState<string>('0.2.0');
  const [activeTab, setActiveTab] = useState<NavTab>('text');
  const [settings, setSettings] = useState<AppSettings>(INITIAL_SETTINGS);
  const [shortcutStatuses, setShortcutStatuses] = useState<ShortcutStatus[]>([]);
  const [rules, setRules] = useState<RuleDescriptor[]>([]);
  const [vaultSnapshot, setVaultSnapshot] = useState<VaultSnapshot>({
    entries: [],
    totalEntries: 0,
    totalOccurrences: 0,
  });
  const [incomingImage, setIncomingImage] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastPayload | null>(null);
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    window.matchMedia('(prefers-color-scheme: dark)').matches
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme: 'light' | 'dark' =
    settings.theme === 'system' ? (systemDark ? 'dark' : 'light') : settings.theme;

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
  }, [resolvedTheme]);

  const showToast = useCallback((payload: ToastPayload) => {
    setToast(payload);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  const refreshRules = useCallback(async () => {
    const list = await window.maskvault.getRules();
    setRules(list);
  }, []);

  useEffect(() => {
    void (async () => {
      const [ver, cfg, snap, ruleList] = await Promise.all([
        window.maskvault.getAppVersion(),
        window.maskvault.getSettings(),
        window.maskvault.getVaultSnapshot(),
        window.maskvault.getRules(),
      ]);
      setAppVersion(ver);
      setSettings(cfg.settings);
      setShortcutStatuses(cfg.shortcutStatuses);
      setVaultSnapshot(snap);
      setRules(ruleList);
    })();

    const offVault = window.maskvault.onVaultUpdated((snap) => setVaultSnapshot(snap));
    const offShot = window.maskvault.onIncomingScreenshot((dataUrl) => {
      setActiveTab('screenshot');
      setIncomingImage(dataUrl);
    });
    const offNav = window.maskvault.onNavigate((tab) => setActiveTab(tab));
    const offToast = window.maskvault.onToast((payload) => showToast(payload));

    return () => {
      offVault();
      offShot();
      offNav();
      offToast();
    };
  }, [showToast]);

  const updateSettings = async (patch: Partial<AppSettings>) => {
    const res = await window.maskvault.updateSettings(patch);
    setSettings(res.settings);
    setShortcutStatuses(res.shortcutStatuses);
    if (patch.ruleOverrides) {
      await refreshRules();
    }
  };

  const handleChangeLanguage = (language: AppLanguage) => {
    void updateSettings({ language });
  };

  const handleChangeTheme = (theme: ThemeMode) => {
    setSettings((prev) => ({ ...prev, theme }));
    void updateSettings({ theme });
  };

  const handleQuickToggleTheme = () => {
    handleChangeTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
  };

  const handleToggleRule = (ruleId: string, enabled: boolean) => {
    void updateSettings({
      ruleOverrides: { ...settings.ruleOverrides, [ruleId]: enabled },
    });
  };

  const handleUpdateCustomTerms = (customTerms: CustomTerm[]) => {
    void updateSettings({ customTerms });
  };

  const handleToggleHotkeys = (enabled: boolean) => {
    void updateSettings({ hotkeys: { ...settings.hotkeys, enabled } });
  };

  const handleUpdateHotkeyAccel = (
    id: ShortcutStatus['id'],
    accelerator: string
  ) => {
    void updateSettings({ hotkeys: { ...settings.hotkeys, [id]: accelerator } });
  };

  const handleResetHotkeys = () => {
    void updateSettings({
      hotkeys: {
        ...settings.hotkeys,
        redactClipboard: 'CommandOrControl+Alt+M',
        restoreClipboard: 'CommandOrControl+Alt+R',
        screenshotRedact: 'CommandOrControl+Alt+S',
      },
    });
  };

  const handleUpdateAutoClear = (autoClearMinutes: number) => {
    void updateSettings({ autoClearMinutes });
  };

  const handleUpdateMaskPrefs = (maskStyle: MaskStyle, maskIntensity: number) => {
    setSettings((prev) => ({ ...prev, maskStyle, maskIntensity }));
    void updateSettings({ maskStyle, maskIntensity });
  };

  const handleClearVault = async () => {
    const snap = await window.maskvault.clearVault();
    setVaultSnapshot(snap);
    showToast({ type: 'info', message: t(settings.language).vaultCleared });
  };

  return (
    <div className="app-shell">
      <TitleBar
        language={settings.language}
        appVersion={appVersion}
        vaultCount={vaultSnapshot.totalEntries}
        resolvedTheme={resolvedTheme}
        onQuickToggleTheme={handleQuickToggleTheme}
      />
      <div className="app-body">
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          language={settings.language}
          onChangeLanguage={handleChangeLanguage}
          themeMode={settings.theme}
          onChangeTheme={handleChangeTheme}
          vaultCount={vaultSnapshot.totalEntries}
          onClearVault={() => void handleClearVault()}
        />
        <main className="main-content">
          {activeTab === 'text' && (
            <TextVaultView
              language={settings.language}
              resolvedTheme={resolvedTheme}
              vaultSnapshot={vaultSnapshot}
              onVaultSnapshot={setVaultSnapshot}
              onToast={showToast}
            />
          )}
          {activeTab === 'screenshot' && (
            <ScreenshotRedactorView
              language={settings.language}
              resolvedTheme={resolvedTheme}
              maskStyle={settings.maskStyle}
              maskIntensity={settings.maskIntensity}
              incomingImage={incomingImage}
              onConsumeIncomingImage={() => setIncomingImage(null)}
              onUpdateMaskPrefs={handleUpdateMaskPrefs}
              onToast={showToast}
            />
          )}
          {activeTab === 'settings' && (
            <RulesSettingsView
              language={settings.language}
              resolvedTheme={resolvedTheme}
              rules={rules}
              settings={settings}
              shortcutStatuses={shortcutStatuses}
              onToggleRule={handleToggleRule}
              onUpdateCustomTerms={handleUpdateCustomTerms}
              onToggleHotkeys={handleToggleHotkeys}
              onUpdateHotkeyAccel={handleUpdateHotkeyAccel}
              onResetHotkeys={handleResetHotkeys}
              onUpdateAutoClear={handleUpdateAutoClear}
              onToast={showToast}
            />
          )}
        </main>
      </div>

      {toast && <div className={`toast ${toast.type}`}>{toast.message}</div>}
    </div>
  );
}

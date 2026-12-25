import { KeyRound, Minus, Moon, ShieldCheck, Square, Sun, X } from 'lucide-react';
import type { AppLanguage } from '../core/types';
import { t } from '../i18n/messages';

interface TitleBarProps {
  language: AppLanguage;
  appVersion: string;
  vaultCount: number;
  resolvedTheme: 'light' | 'dark';
  onQuickToggleTheme: () => void;
}

export function TitleBar({
  language,
  appVersion,
  vaultCount,
  resolvedTheme,
  onQuickToggleTheme,
}: TitleBarProps) {
  const s = t(language);

  return (
    <header className="titlebar">
      <div className="titlebar-left">
        <div className="brand-badge">
          <ShieldCheck size={14} strokeWidth={2.4} />
        </div>
        <span className="brand-name">{s.appName}</span>
        <span className="brand-version">v{appVersion}</span>
        <span className="offline-pill">
          <span className="offline-dot" />
          {s.offlineBadge}
        </span>
      </div>

      <div className="titlebar-right">
        <span className="vault-chip">
          <KeyRound size={11} />
          {s.vaultCount(vaultCount)}
        </span>
        <button
          className="win-btn"
          title={s.toggleTheme}
          onClick={onQuickToggleTheme}
        >
          {resolvedTheme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
        </button>
        <button
          className="win-btn"
          title="Minimize"
          onClick={() => void window.maskvault.minimizeWindow()}
        >
          <Minus size={14} />
        </button>
        <button
          className="win-btn"
          title="Maximize"
          onClick={() => void window.maskvault.toggleMaximizeWindow()}
        >
          <Square size={12} />
        </button>
        <button
          className="win-btn close"
          title={s.hideToTray}
          onClick={() => void window.maskvault.hideWindowToTray()}
        >
          <X size={15} />
        </button>
      </div>
    </header>
  );
}

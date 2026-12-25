import {
  FileText,
  Flame,
  Image as ImageIcon,
  Monitor,
  Moon,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import type { AppLanguage, ThemeMode } from '../core/types';
import { t } from '../i18n/messages';

export type NavTab = 'text' | 'screenshot' | 'settings';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  language: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
  themeMode: ThemeMode;
  onChangeTheme: (mode: ThemeMode) => void;
  vaultCount: number;
  onClearVault: () => void;
}

export function Sidebar({
  activeTab,
  onSelectTab,
  language,
  onChangeLanguage,
  themeMode,
  onChangeTheme,
  vaultCount,
  onClearVault,
}: SidebarProps) {
  const s = t(language);

  return (
    <aside className="sidebar">
      <nav className="nav-list">
        <button
          className={`nav-item ${activeTab === 'text' ? 'active' : ''}`}
          onClick={() => onSelectTab('text')}
        >
          <FileText size={16} />
          <span>{s.navText}</span>
        </button>
        <button
          className={`nav-item ${activeTab === 'screenshot' ? 'active' : ''}`}
          onClick={() => onSelectTab('screenshot')}
        >
          <ImageIcon size={16} />
          <span>{s.navScreenshot}</span>
        </button>
        <button
          className={`nav-item ${activeTab === 'settings' ? 'active' : ''}`}
          onClick={() => onSelectTab('settings')}
        >
          <SlidersHorizontal size={16} />
          <span>{s.navSettings}</span>
        </button>
      </nav>

      <div className="sidebar-footer">
        <button
          className="btn btn-danger btn-sm"
          disabled={vaultCount === 0}
          onClick={onClearVault}
        >
          <Flame size={14} />
          <span>{s.destroyVault}</span>
        </button>
        <div className="control-group" role="group" aria-label={s.toggleTheme}>
          <button
            className={`control-group-btn ${themeMode === 'light' ? 'active' : ''}`}
            onClick={() => onChangeTheme('light')}
            title={s.themeLight}
          >
            <Sun size={12} />
            <span>{s.themeLight}</span>
          </button>
          <button
            className={`control-group-btn ${themeMode === 'dark' ? 'active' : ''}`}
            onClick={() => onChangeTheme('dark')}
            title={s.themeDark}
          >
            <Moon size={12} />
            <span>{s.themeDark}</span>
          </button>
          <button
            className={`control-group-btn ${themeMode === 'system' ? 'active' : ''}`}
            onClick={() => onChangeTheme('system')}
            title={s.themeSystem}
          >
            <Monitor size={12} />
            <span>{s.themeSystem}</span>
          </button>
        </div>
        <div className="control-group">
          <button
            className={`control-group-btn ${language === 'zh' ? 'active' : ''}`}
            onClick={() => onChangeLanguage('zh')}
          >
            中文
          </button>
          <button
            className={`control-group-btn ${language === 'en' ? 'active' : ''}`}
            onClick={() => onChangeLanguage('en')}
          >
            EN
          </button>
        </div>
      </div>
    </aside>
  );
}

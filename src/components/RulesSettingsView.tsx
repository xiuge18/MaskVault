import { useState } from 'react';
import { CheckCircle2, Keyboard, Plus, ShieldCheck, Tag, Trash2 } from 'lucide-react';
import type { RuleDescriptor } from '../../electron/preload';
import type { AppLanguage, AppSettings, CustomTerm, ShortcutStatus } from '../core/types';
import { getCategoryColor, t } from '../i18n/messages';

interface RulesSettingsViewProps {
  language: AppLanguage;
  resolvedTheme: 'light' | 'dark';
  rules: RuleDescriptor[];
  settings: AppSettings;
  shortcutStatuses: ShortcutStatus[];
  onToggleRule: (ruleId: string, enabled: boolean) => void;
  onUpdateCustomTerms: (terms: CustomTerm[]) => void;
  onToggleHotkeys: (enabled: boolean) => void;
}

function formatAccel(accel: string): string {
  return accel
    .replace('CommandOrControl', 'Ctrl')
    .replace(/\+/g, ' + ');
}

export function RulesSettingsView({
  language,
  resolvedTheme,
  rules,
  settings,
  shortcutStatuses,
  onToggleRule,
  onUpdateCustomTerms,
  onToggleHotkeys,
}: RulesSettingsViewProps) {
  const s = t(language);
  const [termInput, setTermInput] = useState('');
  const [prefixInput, setPrefixInput] = useState('CUSTOM');
  const [caseSensitive, setCaseSensitive] = useState(false);

  const handleAddTerm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = termInput.trim();
    if (!cleaned) return;
    const next: CustomTerm = {
      id: `term_${Date.now()}`,
      term: cleaned,
      prefix: prefixInput.trim() || 'CUSTOM',
      caseSensitive,
      enabled: true,
    };
    onUpdateCustomTerms([...settings.customTerms, next]);
    setTermInput('');
  };

  const handleDeleteTerm = (id: string) => {
    onUpdateCustomTerms(settings.customTerms.filter((item) => item.id !== id));
  };

  const shortcutLabels: Record<ShortcutStatus['id'], string> = {
    redactClipboard: s.hotkeyRedact,
    restoreClipboard: s.hotkeyRestore,
    screenshotRedact: s.hotkeyShot,
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <div className="view-header">
        <div>
          <h1 className="view-title">{s.settingsTitle}</h1>
          <p className="view-subtitle">{s.settingsSubtitle}</p>
        </div>
      </div>

      <div className="settings-scroll">
        <section className="settings-card">
          <h2 className="section-title">
            <ShieldCheck size={16} style={{ color: 'var(--emerald)' }} />
            <span>{s.privacyTitle}</span>
          </h2>
          <ul className="privacy-list">
            {s.privacyItems.map((item, idx) => (
              <li key={idx} className="privacy-item">
                <CheckCircle2 size={15} className="privacy-check-icon" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="settings-card">
          <div className="rule-top" style={{ marginBottom: 10 }}>
            <h2 className="section-title" style={{ marginBottom: 0 }}>
              <Keyboard size={16} style={{ color: 'var(--sky)' }} />
              <span>{s.hotkeysTitle}</span>
            </h2>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
              <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                {s.hotkeysEnable}
              </span>
              <button
                type="button"
                className={`switch ${settings.hotkeys.enabled ? 'on' : ''}`}
                onClick={() => onToggleHotkeys(!settings.hotkeys.enabled)}
              />
            </label>
          </div>
          <div>
            {shortcutStatuses.map((sc) => (
              <div key={sc.id} className="hotkey-row">
                <div>
                  <div style={{ fontWeight: 500 }}>{shortcutLabels[sc.id]}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="kbd">{formatAccel(sc.accelerator)}</span>
                  <span className={`pill ${sc.registered ? 'pill-emerald' : 'pill-amber'}`}>
                    {sc.registered ? s.hotkeyOk : s.hotkeyFail}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="settings-card">
          <h2 className="section-title">
            <Tag size={16} style={{ color: 'var(--amber)' }} />
            <span>{s.customTermsTitle}</span>
          </h2>
          <form className="term-form" onSubmit={handleAddTerm}>
            <input
              type="text"
              className="text-input"
              style={{ flex: 2, minWidth: 200 }}
              placeholder={s.customTermPlaceholder}
              value={termInput}
              onChange={(e) => setTermInput(e.target.value)}
            />
            <input
              type="text"
              className="text-input"
              style={{ flex: 1, minWidth: 140 }}
              placeholder={s.customPrefixPlaceholder}
              value={prefixInput}
              onChange={(e) => setPrefixInput(e.target.value)}
            />
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12,
                color: 'var(--text-secondary)',
              }}
            >
              <input
                type="checkbox"
                checked={caseSensitive}
                onChange={(e) => setCaseSensitive(e.target.checked)}
              />
              {s.caseSensitive}
            </label>
            <button type="submit" className="btn btn-primary">
              <Plus size={14} />
              <span>{s.btnAddTerm}</span>
            </button>
          </form>

          {settings.customTerms.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>{s.noCustomTerms}</div>
          ) : (
            <div className="term-list">
              {settings.customTerms.map((item) => (
                <div key={item.id} className="term-chip">
                  <span className="pill pill-amber">{item.prefix || 'CUSTOM'}</span>
                  <span style={{ fontFamily: 'var(--font-mono)' }}>{item.term}</span>
                  <button
                    type="button"
                    className="btn btn-icon btn-danger"
                    style={{ width: 22, height: 22 }}
                    onClick={() => handleDeleteTerm(item.id)}
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="settings-card">
          <h2 className="section-title">
            <span>{s.builtInRulesTitle}</span>
          </h2>
          <div className="rules-grid">
            {rules.map((rule) => {
              const color = getCategoryColor(rule.id, resolvedTheme);
              return (
                <div key={rule.id} className={`rule-card ${rule.enabled ? '' : 'disabled'}`}>
                  <div className="rule-top">
                    <div className="rule-title">
                      <span className="region-dot" style={{ background: color }} />
                      <span>{language === 'zh' ? rule.labelZh : rule.labelEn}</span>
                    </div>
                    <button
                      type="button"
                      className={`switch ${rule.enabled ? 'on' : ''}`}
                      onClick={() => onToggleRule(rule.id, !rule.enabled)}
                    />
                  </div>
                  <div className="rule-desc">
                    {language === 'zh' ? rule.descriptionZh : rule.descriptionEn}
                  </div>
                  <div className="rule-example">{rule.example}</div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}

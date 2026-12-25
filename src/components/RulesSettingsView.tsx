import { useEffect, useState } from 'react';
import { CheckCircle2, Keyboard, Plus, RotateCcw, ShieldCheck, Tag, Trash2 } from 'lucide-react';
import type { RuleDescriptor } from '../../electron/preload';
import type { AppLanguage, AppSettings, CustomTerm, ShortcutStatus, ToastPayload } from '../core/types';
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
  onUpdateHotkeyAccel: (id: ShortcutStatus['id'], accelerator: string) => void;
  onResetHotkeys: () => void;
  onUpdateAutoClear: (minutes: number) => void;
  onToast: (toast: ToastPayload) => void;
}

function eventToAccelerator(e: KeyboardEvent): string | null {
  const key = e.key;
  if (['Control', 'Alt', 'Shift', 'Meta'].includes(key)) return null;
  const mods: string[] = [];
  if (e.ctrlKey || e.metaKey) mods.push('CommandOrControl');
  if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift');
  if (mods.length === 0) return 'NO_MOD';

  let normKey = key.length === 1 ? key.toUpperCase() : key;
  if (key === ' ') normKey = 'Space';
  return `${mods.join('+')}+${normKey}`;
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
  onUpdateHotkeyAccel,
  onResetHotkeys,
  onUpdateAutoClear,
  onToast,
}: RulesSettingsViewProps) {
  const s = t(language);
  const [termInput, setTermInput] = useState('');
  const [prefixInput, setPrefixInput] = useState('CUSTOM');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [recordingId, setRecordingId] = useState<ShortcutStatus['id'] | null>(null);

  useEffect(() => {
    if (!recordingId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setRecordingId(null);
        return;
      }
      const accel = eventToAccelerator(e);
      if (!accel) return;
      if (accel === 'NO_MOD') {
        onToast({ type: 'warning', message: s.hotkeyNeedModifier });
        return;
      }
      onUpdateHotkeyAccel(recordingId, accel);
      setRecordingId(null);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [recordingId, onUpdateHotkeyAccel, onToast, s.hotkeyNeedModifier]);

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
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={onResetHotkeys}
              >
                <RotateCcw size={12} />
                <span>{s.hotkeyReset}</span>
              </button>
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
          </div>
          <div>
            {shortcutStatuses.map((sc) => {
              const isRecording = recordingId === sc.id;
              return (
                <div key={sc.id} className="hotkey-row">
                  <div>
                    <div style={{ fontWeight: 500 }}>{shortcutLabels[sc.id]}</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <button
                      type="button"
                      className={`kbd kbd-btn ${isRecording ? 'recording' : ''}`}
                      title={s.hotkeyClickToEdit}
                      onClick={() => setRecordingId(isRecording ? null : sc.id)}
                    >
                      {isRecording ? s.hotkeyRecording : formatAccel(sc.accelerator)}
                    </button>
                    <span className={`pill ${sc.registered ? 'pill-emerald' : 'pill-amber'}`}>
                      {sc.registered ? s.hotkeyOk : s.hotkeyFail}
                    </span>
                  </div>
                </div>
              );
            })}
            <div className="hotkey-row" style={{ marginTop: 4 }}>
              <div style={{ fontWeight: 500 }}>{s.autoClearLabel}</div>
              <div className="segmented">
                {[0, 15, 30, 60].map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`seg-btn ${settings.autoClearMinutes === m ? 'active' : ''}`}
                    onClick={() => onUpdateAutoClear(m)}
                  >
                    {m === 0 ? s.autoClearOff : s.autoClearMin(m)}
                  </button>
                ))}
              </div>
            </div>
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

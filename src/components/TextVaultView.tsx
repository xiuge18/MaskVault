import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ClipboardPaste,
  Copy,
  Eye,
  EyeOff,
  Flame,
  RotateCcw,
  Shield,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { DEMO_SAMPLE_EN, DEMO_SAMPLE_ZH } from '../core/demoSample';
import type {
  AppLanguage,
  RedactionResult,
  RestoreResult,
  ToastPayload,
  VaultSnapshot,
} from '../core/types';
import { CATEGORY_LABELS, getCategoryColor, t } from '../i18n/messages';

interface TextVaultViewProps {
  language: AppLanguage;
  resolvedTheme: 'light' | 'dark';
  vaultSnapshot: VaultSnapshot;
  onVaultSnapshot: (snap: VaultSnapshot) => void;
  onToast: (toast: ToastPayload) => void;
}

function maskOriginal(value: string): string {
  if (value.length <= 6) return '•'.repeat(value.length);
  return `${value.slice(0, 3)}${'•'.repeat(Math.min(10, value.length - 6))}${value.slice(-3)}`;
}

export function TextVaultView({
  language,
  resolvedTheme,
  vaultSnapshot,
  onVaultSnapshot,
  onToast,
}: TextVaultViewProps) {
  const s = t(language);
  const [inputText, setInputText] = useState('');
  const [outputText, setOutputText] = useState('');
  const [viewMode, setViewMode] = useState<'highlight' | 'raw'>('highlight');
  const [lastRedact, setLastRedact] = useState<RedactionResult | null>(null);
  const [lastRestore, setLastRestore] = useState<RestoreResult | null>(null);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [focusedPlaceholder, setFocusedPlaceholder] = useState<string | null>(null);
  const [vaultQuery, setVaultQuery] = useState('');
  const [fileDragOver, setFileDragOver] = useState(false);

  const entryMap = useMemo(() => {
    const map = new Map(vaultSnapshot.entries.map((e) => [e.placeholder, e]));
    return map;
  }, [vaultSnapshot.entries]);

  const filteredEntries = useMemo(() => {
    const q = vaultQuery.trim().toLowerCase();
    if (!q) return vaultSnapshot.entries;
    return vaultSnapshot.entries.filter(
      (e) =>
        e.placeholder.toLowerCase().includes(q) ||
        e.original.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q)
    );
  }, [vaultSnapshot.entries, vaultQuery]);

  const handleFileDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setFileDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      onToast({ type: 'warning', message: s.fileTooLarge });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setInputText(reader.result);
        onToast({ type: 'info', message: s.fileLoaded(file.name) });
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  const handlePaste = async () => {
    const text = await window.maskvault.readClipboardText();
    if (text) {
      setInputText(text);
    } else {
      onToast({ type: 'info', message: s.nothingToProcess });
    }
  };

  const handleRedact = async () => {
    if (!inputText.trim()) {
      onToast({ type: 'info', message: s.nothingToProcess });
      return;
    }
    const res = await window.maskvault.redact(inputText);
    setOutputText(res.redactedText);
    setLastRedact(res);
    setLastRestore(null);
    if (res.matchesFound === 0) {
      onToast({ type: 'info', message: s.noSensitiveFound });
    } else {
      onToast({
        type: 'success',
        message: `${s.statMatches(res.matchesFound)} · ${s.statNew(res.newEntries)} · ${s.statReused(res.reusedEntries)}`,
      });
    }
  };

  const handleRestore = async () => {
    if (!inputText.trim()) {
      onToast({ type: 'info', message: s.nothingToProcess });
      return;
    }
    const res = await window.maskvault.restore(inputText);
    setOutputText(res.restoredText);
    setLastRestore(res);
    setLastRedact(null);
    onToast({
      type: res.replacedCount > 0 ? 'success' : 'warning',
      message: s.statRestored(res.replacedCount),
    });
  };

  const handleCopy = async () => {
    if (!outputText) return;
    await window.maskvault.writeClipboardText(outputText);
    onToast({ type: 'success', message: s.copied });
  };

  const handleDemo = () => {
    setInputText(language === 'zh' ? DEMO_SAMPLE_ZH : DEMO_SAMPLE_EN);
    setOutputText('');
    setLastRedact(null);
    setLastRestore(null);
  };

  const toggleReveal = (placeholder: string) => {
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(placeholder)) next.delete(placeholder);
      else next.add(placeholder);
      return next;
    });
  };

  const handleRemoveEntry = async (placeholder: string) => {
    const snap = await window.maskvault.removeVaultEntry(placeholder);
    onVaultSnapshot(snap);
  };

  const handleClearVault = async () => {
    const snap = await window.maskvault.clearVault();
    onVaultSnapshot(snap);
    setRevealed(new Set());
    onToast({ type: 'info', message: s.vaultCleared });
  };

  const renderHighlighted = (text: string) => {
    const parts: React.ReactNode[] = [];
    const re = /<[A-Z][A-Z0-9_]*_\d+>/g;
    let cursor = 0;
    let match: RegExpExecArray | null;
    let key = 0;

    while ((match = re.exec(text)) !== null) {
      if (match.index > cursor) {
        parts.push(<span key={`t_${key++}`}>{text.slice(cursor, match.index)}</span>);
      }
      const token = match[0];
      const entry = entryMap.get(token);
      if (entry) {
        const meta = CATEGORY_LABELS[entry.category] ?? CATEGORY_LABELS.custom;
        const color = getCategoryColor(entry.category, resolvedTheme);
        parts.push(
          <span
            key={`p_${key++}`}
            className="token-pill"
            title={language === 'zh' ? meta.zh : meta.en}
            style={{
              backgroundColor: `${color}${resolvedTheme === 'dark' ? '22' : '16'}`,
              borderColor: `${color}${resolvedTheme === 'dark' ? '55' : '44'}`,
              color,
            }}
            onClick={() => setFocusedPlaceholder(token)}
          >
            {token}
          </span>
        );
      } else {
        parts.push(
          <span key={`u_${key++}`} className="token-pill token-pill-unresolved">
            {token}
          </span>
        );
      }
      cursor = match.index + token.length;
    }
    if (cursor < text.length) {
      parts.push(<span key={`t_${key++}`}>{text.slice(cursor)}</span>);
    }
    return parts;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <div className="view-header">
        <div>
          <h1 className="view-title">{s.textTitle}</h1>
          <p className="view-subtitle">{s.textSubtitle}</p>
        </div>
        <div className="status-pills">
          {lastRedact && (
            <>
              <span className="pill pill-violet">{s.statMatches(lastRedact.matchesFound)}</span>
              <span className="pill pill-emerald">{s.statNew(lastRedact.newEntries)}</span>
              {lastRedact.reusedEntries > 0 && (
                <span className="pill">{s.statReused(lastRedact.reusedEntries)}</span>
              )}
            </>
          )}
          {lastRestore && (
            <>
              <span className="pill pill-emerald">{s.statRestored(lastRestore.replacedCount)}</span>
              {lastRestore.unresolvedPlaceholders.length > 0 && (
                <span className="pill pill-amber">
                  {s.statUnresolved(lastRestore.unresolvedPlaceholders.length)}
                </span>
              )}
            </>
          )}
        </div>
      </div>

      <div className="toolbar">
        <div className="toolbar-group">
          <button className="btn btn-primary" onClick={() => void handleRedact()}>
            <Shield size={15} />
            <span>{s.btnRedact}</span>
          </button>
          <button className="btn btn-cyan" onClick={() => void handleRestore()}>
            <RotateCcw size={15} />
            <span>{s.btnRestore}</span>
          </button>
          <button className="btn" onClick={() => void handlePaste()}>
            <ClipboardPaste size={14} />
            <span>{s.btnPaste}</span>
          </button>
          <button className="btn" onClick={() => void handleCopy()} disabled={!outputText}>
            <Copy size={14} />
            <span>{s.btnCopy}</span>
          </button>
          <button
            className="btn"
            disabled={!outputText}
            onClick={() => {
              setInputText(outputText);
              setOutputText('');
            }}
          >
            <ArrowLeftRight size={14} />
            <span>{s.btnUseAsInput}</span>
          </button>
        </div>

        <div className="toolbar-group">
          <button className="btn btn-sm" onClick={handleDemo}>
            <Sparkles size={13} />
            <span>{s.btnDemo}</span>
          </button>
          <button
            className="btn btn-sm"
            onClick={() => {
              setInputText('');
              setOutputText('');
              setLastRedact(null);
              setLastRestore(null);
            }}
          >
            {s.btnClearInput}
          </button>
        </div>
      </div>

      <div className="text-workspace">
        <section
          className={`panel ${fileDragOver ? 'drop-active' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setFileDragOver(true);
          }}
          onDragLeave={() => setFileDragOver(false)}
          onDrop={handleFileDrop}
        >
          <div className="panel-header">
            <span>{s.inputLabel}</span>
            <span className="pill">{inputText.length} chars</span>
          </div>
          <textarea
            className="code-textarea"
            spellCheck={false}
            placeholder={s.inputPlaceholder}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                void handleRedact();
              }
            }}
          />
        </section>

        <section className="panel">
          <div className="panel-header">
            <span>{s.outputLabel}</span>
            <div className="segmented">
              <button
                className={`seg-btn ${viewMode === 'highlight' ? 'active' : ''}`}
                onClick={() => setViewMode('highlight')}
              >
                {s.viewHighlight}
              </button>
              <button
                className={`seg-btn ${viewMode === 'raw' ? 'active' : ''}`}
                onClick={() => setViewMode('raw')}
              >
                {s.viewRaw}
              </button>
            </div>
          </div>
          <div className="output-view">
            {!outputText ? (
              <span className="output-empty">{s.outputPlaceholder}</span>
            ) : viewMode === 'highlight' ? (
              renderHighlighted(outputText)
            ) : (
              outputText
            )}
          </div>
        </section>

        <aside className="panel">
          <div className="panel-header">
            <span>
              {s.vaultPanelTitle} ({vaultSnapshot.totalEntries})
            </span>
            <button
              className="btn btn-icon btn-danger"
              title={s.destroyVault}
              disabled={vaultSnapshot.totalEntries === 0}
              onClick={() => void handleClearVault()}
            >
              <Flame size={13} />
            </button>
          </div>
          {vaultSnapshot.entries.length >= 4 && (
            <div className="vault-search-wrap">
              <input
                type="text"
                className="text-input vault-search"
                placeholder={s.vaultSearchPlaceholder}
                value={vaultQuery}
                onChange={(e) => setVaultQuery(e.target.value)}
              />
            </div>
          )}
          <div className="vault-list">
            {vaultSnapshot.entries.length === 0 ? (
              <div className="vault-empty">
                <p>{s.vaultEmpty}</p>
                <p className="vault-ram-note">{s.vaultRamNote}</p>
              </div>
            ) : (
              filteredEntries.map((entry) => {
                const color = getCategoryColor(entry.category, resolvedTheme);
                const isRevealed = revealed.has(entry.placeholder);
                return (
                  <div
                    key={entry.placeholder}
                    className={`vault-item ${focusedPlaceholder === entry.placeholder ? 'highlighted' : ''}`}
                    onClick={() => setFocusedPlaceholder(entry.placeholder)}
                  >
                    <div className="vault-item-top">
                      <span className="vault-placeholder" style={{ color }}>
                        {entry.placeholder}
                      </span>
                      <div className="vault-item-actions">
                        <span className="vault-count">×{entry.count}</span>
                        <button
                          className="btn btn-icon"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleReveal(entry.placeholder);
                          }}
                          title="Peek / Hide"
                        >
                          {isRevealed ? <EyeOff size={12} /> : <Eye size={12} />}
                        </button>
                        <button
                          className="btn btn-icon btn-danger"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleRemoveEntry(entry.placeholder);
                          }}
                          title="Remove"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                    <div className="vault-original">
                      {isRevealed ? entry.original : maskOriginal(entry.original)}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

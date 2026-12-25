import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckSquare,
  Clipboard,
  Copy,
  Download,
  FolderOpen,
  MousePointerClick,
  ScanSearch,
  Scissors,
  Square,
  Trash2,
  Undo2,
  UploadCloud,
} from 'lucide-react';
import type { AppLanguage, MaskStyle, SensitiveRegion, ToastPayload } from '../core/types';
import { CATEGORY_LABELS, getCategoryColor, MASK_STYLE_LABELS, t } from '../i18n/messages';

interface ScreenshotRedactorViewProps {
  language: AppLanguage;
  resolvedTheme: 'light' | 'dark';
  maskStyle: MaskStyle;
  maskIntensity: number;
  incomingImage: string | null;
  onConsumeIncomingImage: () => void;
  onUpdateMaskPrefs: (style: MaskStyle, intensity: number) => void;
  onToast: (toast: ToastPayload) => void;
}

interface DrawBox {
  startX: number;
  startY: number;
  currX: number;
  currY: number;
}

function applyMaskToCanvas(
  ctx: CanvasRenderingContext2D,
  sourceImg: HTMLImageElement,
  region: SensitiveRegion,
  style: MaskStyle,
  intensity: number
) {
  const rx = Math.max(0, Math.round(region.x));
  const ry = Math.max(0, Math.round(region.y));
  const rw = Math.min(sourceImg.naturalWidth - rx, Math.round(region.width));
  const rh = Math.min(sourceImg.naturalHeight - ry, Math.round(region.height));
  if (rw <= 1 || rh <= 1) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(rx, ry, rw, rh);
  ctx.clip();

  if (style === 'solid') {
    ctx.fillStyle = '#090d14';
    ctx.fillRect(rx, ry, rw, rh);
  } else if (style === 'mosaic') {
    const block = Math.max(4, Math.round(intensity * 1.4));
    const sw = Math.max(1, Math.ceil(rw / block));
    const sh = Math.max(1, Math.ceil(rh / block));
    const tmp = document.createElement('canvas');
    tmp.width = sw;
    tmp.height = sh;
    const tctx = tmp.getContext('2d');
    if (tctx) {
      tctx.imageSmoothingEnabled = false;
      tctx.drawImage(sourceImg, rx, ry, rw, rh, 0, 0, sw, sh);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tmp, 0, 0, sw, sh, rx, ry, rw, rh);
      ctx.imageSmoothingEnabled = true;
    }
  } else {
    // True two-pass Gaussian blur using two offscreen canvases to avoid self-draw bleed
    const blurPx = Math.max(3, intensity * 1.35);
    const pad = Math.ceil(blurPx * 2);
    const sx = Math.max(0, rx - pad);
    const sy = Math.max(0, ry - pad);
    const sw = Math.min(sourceImg.naturalWidth - sx, rw + pad * 2);
    const sh = Math.min(sourceImg.naturalHeight - sy, rh + pad * 2);

    const pass1 = document.createElement('canvas');
    pass1.width = sw;
    pass1.height = sh;
    const p1 = pass1.getContext('2d');
    const pass2 = document.createElement('canvas');
    pass2.width = sw;
    pass2.height = sh;
    const p2 = pass2.getContext('2d');
    if (p1 && p2) {
      p1.filter = `blur(${blurPx}px)`;
      p1.drawImage(sourceImg, sx, sy, sw, sh, 0, 0, sw, sh);
      p1.filter = 'none';
      p2.filter = `blur(${Math.round(blurPx * 0.7)}px)`;
      p2.drawImage(pass1, 0, 0);
      p2.filter = 'none';
      ctx.drawImage(pass2, rx - sx, ry - sy, rw, rh, rx, ry, rw, rh);
    }
  }
  ctx.restore();
}

export function ScreenshotRedactorView({
  language,
  resolvedTheme,
  maskStyle,
  maskIntensity,
  incomingImage,
  onConsumeIncomingImage,
  onUpdateMaskPrefs,
  onToast,
}: ScreenshotRedactorViewProps) {
  const s = t(language);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [regions, setRegions] = useState<SensitiveRegion[]>([]);
  const [scanning, setScanning] = useState(false);
  const [ocrInfo, setOcrInfo] = useState<{ language: string; lines: number } | null>(null);
  const [manualMode, setManualMode] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [drawBox, setDrawBox] = useState<DrawBox | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const runOcrScan = useCallback(
    async (dataUrl: string) => {
      setScanning(true);
      try {
        const res = await window.maskvault.analyzeScreenshot(dataUrl);
        if (!res.ok) {
          onToast({ type: 'error', message: res.error || 'OCR failed' });
          return;
        }
        setOcrInfo({
          language: res.language || 'win-ocr',
          lines: res.lineCount || 0,
        });
        setRegions((prev) => {
          const manualOnly = prev.filter((r) => r.manual);
          return [...res.regions, ...manualOnly];
        });
      } finally {
        setScanning(false);
      }
    },
    [onToast]
  );

  const loadNewImage = useCallback(
    (dataUrl: string) => {
      setImageDataUrl(dataUrl);
      setRegions([]);
      setOcrInfo(null);
      const img = new Image();
      img.onload = () => {
        imgRef.current = img;
        void runOcrScan(dataUrl);
      };
      img.src = dataUrl;
    },
    [runOcrScan]
  );

  useEffect(() => {
    if (incomingImage) {
      loadNewImage(incomingImage);
      onConsumeIncomingImage();
    }
  }, [incomingImage, loadNewImage, onConsumeIncomingImage]);

  // Global Ctrl+V paste support while on Screenshot view
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            const reader = new FileReader();
            reader.onload = () => {
              if (typeof reader.result === 'string') {
                loadNewImage(reader.result);
              }
            };
            reader.readAsDataURL(file);
            e.preventDefault();
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [loadNewImage]);

  // Render interactive preview canvas (with outline guides)
  const renderCanvas = useCallback(
    (target: HTMLCanvasElement, includeOverlays: boolean) => {
      const img = imgRef.current;
      if (!img) return;
      target.width = img.naturalWidth;
      target.height = img.naturalHeight;
      const ctx = target.getContext('2d');
      if (!ctx) return;

      ctx.drawImage(img, 0, 0);

      for (const region of regions) {
        if (region.enabled) {
          applyMaskToCanvas(ctx, img, region, maskStyle, maskIntensity);
        }
      }

      if (includeOverlays) {
        for (const region of regions) {
          const color = getCategoryColor(region.category, resolvedTheme);
          const isHover = hoveredId === region.id;
          ctx.save();
          ctx.lineWidth = isHover ? 3 : 2;
          if (region.enabled) {
            ctx.strokeStyle = isHover ? '#ffffff' : color;
            ctx.setLineDash([]);
          } else {
            ctx.strokeStyle = resolvedTheme === 'dark' ? '#34d399' : '#059669';
            ctx.setLineDash([6, 4]);
          }
          ctx.strokeRect(region.x, region.y, region.width, region.height);
          ctx.restore();
        }

        if (drawBox) {
          const x = Math.min(drawBox.startX, drawBox.currX);
          const y = Math.min(drawBox.startY, drawBox.currY);
          const w = Math.abs(drawBox.currX - drawBox.startX);
          const h = Math.abs(drawBox.currY - drawBox.startY);
          ctx.save();
          ctx.fillStyle = 'rgba(59, 91, 219, 0.2)';
          ctx.strokeStyle = resolvedTheme === 'dark' ? '#5c7cfa' : '#3b5bdb';
          ctx.lineWidth = 2;
          ctx.fillRect(x, y, w, h);
          ctx.strokeRect(x, y, w, h);
          ctx.restore();
        }
      }
    },
    [regions, maskStyle, maskIntensity, hoveredId, drawBox, resolvedTheme]
  );

  useEffect(() => {
    if (canvasRef.current && imgRef.current && imageDataUrl) {
      renderCanvas(canvasRef.current, true);
    }
  }, [renderCanvas, imageDataUrl]);

  const toImageCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const findRegionAt = (x: number, y: number): SensitiveRegion | undefined => {
    for (let i = regions.length - 1; i >= 0; i--) {
      const r = regions[i];
      if (x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height) {
        return r;
      }
    }
    return undefined;
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pt = toImageCoords(e);
    if (manualMode) {
      setDrawBox({ startX: pt.x, startY: pt.y, currX: pt.x, currY: pt.y });
      return;
    }
    const hit = findRegionAt(pt.x, pt.y);
    if (hit) {
      setRegions((prev) =>
        prev.map((r) => (r.id === hit.id ? { ...r, enabled: !r.enabled } : r))
      );
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pt = toImageCoords(e);
    if (drawBox) {
      setDrawBox({ ...drawBox, currX: pt.x, currY: pt.y });
      return;
    }
    const hit = findRegionAt(pt.x, pt.y);
    setHoveredId(hit?.id ?? null);
  };

  const handleMouseUp = () => {
    if (!drawBox) return;
    const x = Math.min(drawBox.startX, drawBox.currX);
    const y = Math.min(drawBox.startY, drawBox.currY);
    const width = Math.abs(drawBox.currX - drawBox.startX);
    const height = Math.abs(drawBox.currY - drawBox.startY);
    setDrawBox(null);
    if (width >= 8 && height >= 8) {
      const newBox: SensitiveRegion = {
        id: `manual_${Date.now()}`,
        category: 'manual',
        prefix: 'MANUAL',
        matchedText: `${Math.round(width)}×${Math.round(height)}`,
        x: Math.round(x),
        y: Math.round(y),
        width: Math.round(width),
        height: Math.round(height),
        enabled: true,
        manual: true,
      };
      setRegions((prev) => [...prev, newBox]);
    }
  };

  const exportFlattenedPng = (): string | null => {
    if (!imgRef.current) return null;
    const clean = document.createElement('canvas');
    renderCanvas(clean, false);
    return clean.toDataURL('image/png');
  };

  const handleFromClipboard = async () => {
    const res = await window.maskvault.readClipboardImage();
    if (!res) {
      onToast({ type: 'info', message: s.noClipboardImg });
      return;
    }
    loadNewImage(res.dataUrl);
  };

  const handleSnipScreen = async () => {
    const res = await window.maskvault.triggerScreenSnip();
    onToast({
      type: res.started ? 'info' : 'warning',
      message: res.started ? s.snipStarted : s.snipFailed,
    });
  };

  const handleClearImage = () => {
    setImageDataUrl(null);
    imgRef.current = null;
    setRegions([]);
    setOcrInfo(null);
    setHoveredId(null);
    setDrawBox(null);
  };

  const handleDeleteRegion = (id: string) => {
    setRegions((prev) => prev.filter((r) => r.id !== id));
  };

  const handleOpenFile = async () => {
    const res = await window.maskvault.openImageFile();
    if (res?.dataUrl) loadNewImage(res.dataUrl);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        loadNewImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCopyImage = async () => {
    const png = exportFlattenedPng();
    if (!png) return;
    const ok = await window.maskvault.writeClipboardImage(png);
    if (ok) onToast({ type: 'success', message: s.imgCopied });
  };

  const handleSaveImage = async () => {
    const png = exportFlattenedPng();
    if (!png) return;
    const res = await window.maskvault.saveImageFile(png);
    if (res.saved && res.path) {
      onToast({ type: 'success', message: s.imgExported(res.path) });
    }
  };

  const handleUndoManual = () => {
    setRegions((prev) => {
      for (let i = prev.length - 1; i >= 0; i--) {
        if (prev[i].manual) {
          return [...prev.slice(0, i), ...prev.slice(i + 1)];
        }
      }
      return prev;
    });
  };

  const hasManual = regions.some((r) => r.manual);
  const maskedCount = regions.filter((r) => r.enabled).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <div className="view-header">
        <div>
          <h1 className="view-title">{s.shotTitle}</h1>
          <p className="view-subtitle">{s.shotSubtitle}</p>
        </div>
        {ocrInfo && (
          <span className="pill pill-emerald">{s.ocrReady(ocrInfo.language, ocrInfo.lines)}</span>
        )}
      </div>

      <div className="toolbar">
        <div className="toolbar-group">
          <button className="btn btn-primary" onClick={() => void handleSnipScreen()}>
            <Scissors size={14} />
            <span>{s.btnSnipScreen}</span>
          </button>
          <button className="btn" onClick={() => void handleFromClipboard()}>
            <Clipboard size={14} />
            <span>{s.btnFromClipboard}</span>
          </button>
          <button className="btn" onClick={() => void handleOpenFile()}>
            <FolderOpen size={14} />
            <span>{s.btnOpenImage}</span>
          </button>
          <button
            className="btn"
            disabled={!imageDataUrl || scanning}
            onClick={() => imageDataUrl && void runOcrScan(imageDataUrl)}
          >
            <ScanSearch size={14} />
            <span>{s.btnRescan}</span>
          </button>
          {imageDataUrl && (
            <button className="btn btn-sm" onClick={handleClearImage}>
              {s.btnClearImage}
            </button>
          )}
        </div>

        <div className="toolbar-group">
          <button
            className={`btn btn-sm ${!manualMode ? 'btn-active' : ''}`}
            onClick={() => setManualMode(false)}
          >
            <MousePointerClick size={13} />
            <span>{s.btnSelectMode}</span>
          </button>
          <button
            className={`btn btn-sm ${manualMode ? 'btn-active' : ''}`}
            onClick={() => setManualMode(true)}
          >
            <Square size={13} />
            <span>{s.btnManualMode}</span>
          </button>
          <button
            className="btn btn-sm"
            disabled={!hasManual}
            onClick={handleUndoManual}
          >
            <Undo2 size={13} />
            <span>{s.btnUndoManual}</span>
          </button>
        </div>
      </div>

      <div className="shot-workspace">
        <section
          className="panel"
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
        >
          <div className={`canvas-stage ${dragOver ? 'drag-over' : ''}`}>
            {scanning && (
              <div className="scan-overlay">
                <div className="spinner" />
                <span>{s.scanning}</span>
              </div>
            )}
            {!imageDataUrl ? (
              <div className="drop-zone">
                <div className="drop-icon">
                  <UploadCloud size={26} />
                </div>
                <div style={{ fontWeight: 600, fontSize: 15 }}>{s.dropTitle}</div>
                <div style={{ color: 'var(--text-secondary)', fontSize: 12.5 }}>{s.dropDesc}</div>
                <div className="toolbar-group" style={{ marginTop: 6 }}>
                  <button className="btn btn-primary" onClick={() => void handleFromClipboard()}>
                    <Clipboard size={14} />
                    <span>{s.btnFromClipboard}</span>
                  </button>
                  <button className="btn" onClick={() => void handleOpenFile()}>
                    <FolderOpen size={14} />
                    <span>{s.btnOpenImage}</span>
                  </button>
                </div>
              </div>
            ) : (
              <canvas
                ref={canvasRef}
                className="redactor-canvas"
                style={{ cursor: manualMode ? 'crosshair' : 'pointer' }}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={() => {
                  setHoveredId(null);
                  setDrawBox(null);
                }}
              />
            )}
          </div>
        </section>

        <aside className="panel">
          <div className="control-section">
            <div className="control-label">
              <span>{s.styleLabel}</span>
            </div>
            <div className="style-grid">
              {(['blur', 'mosaic', 'solid'] as MaskStyle[]).map((st) => (
                <button
                  key={st}
                  className={`style-btn ${maskStyle === st ? 'active' : ''}`}
                  onClick={() => onUpdateMaskPrefs(st, maskIntensity)}
                >
                  {language === 'zh' ? MASK_STYLE_LABELS[st].zh : MASK_STYLE_LABELS[st].en}
                </button>
              ))}
            </div>
            {maskStyle !== 'solid' && (
              <>
                <div className="control-label" style={{ marginTop: 4 }}>
                  <span>{s.intensityLabel}</span>
                  <span style={{ fontFamily: 'var(--font-mono)' }}>{maskIntensity}</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={20}
                  value={maskIntensity}
                  className="range-slider"
                  onChange={(e) => onUpdateMaskPrefs(maskStyle, Number(e.target.value))}
                />
              </>
            )}
          </div>

          <div className="panel-header">
            <span>
              {s.regionsTitle} ({maskedCount}/{regions.length})
            </span>
            <div className="toolbar-group" style={{ gap: 4 }}>
              <button
                className="btn btn-sm"
                style={{ padding: '2px 7px', fontSize: 11 }}
                disabled={regions.length === 0}
                onClick={() => setRegions((prev) => prev.map((r) => ({ ...r, enabled: true })))}
              >
                {s.btnMaskAll}
              </button>
              <button
                className="btn btn-sm"
                style={{ padding: '2px 7px', fontSize: 11 }}
                disabled={regions.length === 0}
                onClick={() => setRegions((prev) => prev.map((r) => ({ ...r, enabled: false })))}
              >
                {s.btnUnmaskAll}
              </button>
            </div>
          </div>

          <div className="vault-list">
            {regions.length === 0 ? (
              <div className="vault-empty">{s.regionsEmpty}</div>
            ) : (
              regions.map((region) => {
                const meta = CATEGORY_LABELS[region.category] ?? CATEGORY_LABELS.manual;
                const color = getCategoryColor(region.category, resolvedTheme);
                return (
                  <div
                    key={region.id}
                    className={`region-item ${region.enabled ? 'masked' : ''}`}
                    onMouseEnter={() => setHoveredId(region.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    onClick={() =>
                      setRegions((prev) =>
                        prev.map((r) =>
                          r.id === region.id ? { ...r, enabled: !r.enabled } : r
                        )
                      )
                    }
                  >
                    <div className="region-meta">
                      <div className="region-cat" style={{ color }}>
                        <span className="region-dot" style={{ background: color }} />
                        <span>{language === 'zh' ? meta.zh : meta.en}</span>
                      </div>
                      <div className="region-text">{region.matchedText}</div>
                    </div>
                    {region.manual && (
                      <button
                        type="button"
                        className="btn btn-icon btn-danger"
                        title="Delete"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteRegion(region.id);
                        }}
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                    <CheckSquare size={16} className="region-check" />
                  </div>
                );
              })
            )}
          </div>

          <div className="shot-actions-footer">
            <button
              className="btn btn-primary"
              disabled={!imageDataUrl}
              onClick={() => void handleCopyImage()}
            >
              <Copy size={14} />
              <span>{s.btnCopyImage}</span>
            </button>
            <button
              className="btn btn-cyan"
              disabled={!imageDataUrl}
              onClick={() => void handleSaveImage()}
            >
              <Download size={14} />
              <span>{s.btnExportPng}</span>
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}

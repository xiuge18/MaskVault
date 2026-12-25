import { OcrLine, OcrWord, SensitiveRegion } from './types';
import { MaskVaultEngine } from './vault';

interface MappedText {
  text: string;
  charToWord: OcrWord[];
}

function buildRawMapped(words: OcrWord[]): MappedText {
  let text = '';
  const charToWord: OcrWord[] = [];
  for (let i = 0; i < words.length; i++) {
    if (i > 0) {
      text += ' ';
      charToWord.push(words[i]);
    }
    const w = words[i];
    for (let c = 0; c < w.text.length; c++) {
      text += w.text[c];
      charToWord.push(w);
    }
  }
  return { text, charToWord };
}

/**
 * WinRT OCR (especially zh-Hans-CN) often inserts spaces around punctuation
 * and between characters/digits, e.g. "alice @ example . com" or "138 0013 8000".
 * Build a compacted representation while keeping a 1:1 map back to each OcrWord.
 */
function buildCompactedMapped(words: OcrWord[]): MappedText {
  let text = '';
  const charToWord: OcrWord[] = [];
  const shouldKeepSpace = (prevChar: string, nextChar: string): boolean => {
    if (!prevChar || !nextChar) return false;
    // Strip spaces around URL/email/path/key punctuation
    if (/[@.\-_:\/\\=]/.test(prevChar) || /[@.\-_:\/\\=]/.test(nextChar)) {
      return false;
    }
    // Strip spaces between digits (split phone/ID/IP numbers)
    if (/\d/.test(prevChar) && /\d/.test(nextChar)) {
      return false;
    }
    // Strip spaces between CJK characters
    if (/[\u4e00-\u9fff]/.test(prevChar) && /[\u4e00-\u9fff]/.test(nextChar)) {
      return false;
    }
    // Strip spaces between CJK and ASCII word chars
    if (
      (/[\u4e00-\u9fff]/.test(prevChar) && /[A-Za-z0-9]/.test(nextChar)) ||
      (/[A-Za-z0-9]/.test(prevChar) && /[\u4e00-\u9fff]/.test(nextChar))
    ) {
      return false;
    }
    return true;
  };

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (i > 0 && w.text.length > 0 && text.length > 0) {
      const prevChar = text[text.length - 1];
      const nextChar = w.text[0];
      if (shouldKeepSpace(prevChar, nextChar)) {
        text += ' ';
        charToWord.push(w);
      }
    }
    for (let c = 0; c < w.text.length; c++) {
      text += w.text[c];
      charToWord.push(w);
    }
  }
  return { text, charToWord };
}

/**
 * Fully whitespace-free view used as a third pass for fragmented API keys / tokens
 * where OCR inserts arbitrary spaces inside a single token.
 */
function buildNoSpaceMapped(words: OcrWord[]): MappedText {
  let text = '';
  const charToWord: OcrWord[] = [];
  for (const w of words) {
    for (let c = 0; c < w.text.length; c++) {
      const ch = w.text[c];
      if (/\s/.test(ch)) continue;
      text += ch;
      charToWord.push(w);
    }
  }
  return { text, charToWord };
}

/**
 * WinRT OCR (zh-Hans-CN) occasionally reads ASCII 'k' as 'l<' or 'I<',
 * and emits fullwidth punctuation such as '＠', '。', '：', '－'.
 * Normalize those ONLY for screenshot region matching while mapping every
 * character strictly back to its source OcrWord bounding box.
 */
function buildFuzzyOcrMapped(words: OcrWord[]): MappedText {
  let text = '';
  const charToWord: OcrWord[] = [];

  for (const w of words) {
    let normalized = w.text
      .replace(/[＠]/g, '@')
      .replace(/[。．]/g, '.')
      .replace(/[：]/g, ':')
      .replace(/[－—–]/g, '-')
      .replace(/[＿]/g, '_')
      .replace(/[／]/g, '/')
      .replace(/[＼]/g, '\\')
      .replace(/[lI1|]</g, 'k');

    for (let c = 0; c < normalized.length; c++) {
      const ch = normalized[c];
      if (/\s/.test(ch)) continue;
      text += ch;
      charToWord.push(w);
    }
  }
  return { text, charToWord };
}

function unionWordsRect(
  words: OcrWord[],
  padding = 4,
  imageWidth?: number,
  imageHeight?: number
): { x: number; y: number; width: number; height: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const w of words) {
    minX = Math.min(minX, w.x);
    minY = Math.min(minY, w.y);
    maxX = Math.max(maxX, w.x + w.width);
    maxY = Math.max(maxY, w.y + w.height);
  }

  let x = Math.max(0, minX - padding);
  let y = Math.max(0, minY - padding);
  let right = maxX + padding;
  let bottom = maxY + padding;

  if (imageWidth && imageWidth > 0) right = Math.min(imageWidth, right);
  if (imageHeight && imageHeight > 0) bottom = Math.min(imageHeight, bottom);

  return {
    x: Math.round(x),
    y: Math.round(y),
    width: Math.max(1, Math.round(right - x)),
    height: Math.max(1, Math.round(bottom - y)),
  };
}

function computeIoU(a: SensitiveRegion, b: SensitiveRegion): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  const interW = Math.max(0, x2 - x1);
  const interH = Math.max(0, y2 - y1);
  const inter = interW * interH;
  if (inter === 0) return 0;
  const areaA = a.width * a.height;
  const areaB = b.width * b.height;
  const minArea = Math.min(areaA, areaB);
  return minArea > 0 ? inter / minArea : 0;
}

export function matchOcrRegions(
  lines: OcrLine[],
  engine: MaskVaultEngine,
  options?: {
    imageWidth?: number;
    imageHeight?: number;
    padding?: number;
  }
): SensitiveRegion[] {
  const padding = options?.padding ?? 4;
  const regions: SensitiveRegion[] = [];
  let seq = 1;

  for (const line of lines) {
    if (!line.words || line.words.length === 0) continue;

    const views: Array<{ mapped: MappedText; tightOnly: boolean }> = [
      { mapped: buildRawMapped(line.words), tightOnly: false },
      { mapped: buildCompactedMapped(line.words), tightOnly: false },
      { mapped: buildNoSpaceMapped(line.words), tightOnly: true },
      { mapped: buildFuzzyOcrMapped(line.words), tightOnly: true },
    ];

    for (const view of views) {
      const matches = engine.findMatches(view.mapped.text);
      for (const m of matches) {
        // Skip noisy single-word matches in the no-space fallback unless it's a high-signal pattern
        if (
          view.tightOnly &&
          !['api_key', 'jwt', 'webhook_url', 'email', 'phone_cn', 'id_card_cn', 'bank_card', 'connection_string', 'custom', 'user_path', 'ip_address'].includes(
            m.category
          )
        ) {
          continue;
        }

        const matchedWordsSet = new Set<OcrWord>();
        for (let i = m.start; i < m.end; i++) {
          const w = view.mapped.charToWord[i];
          if (w) matchedWordsSet.add(w);
        }
        if (matchedWordsSet.size === 0) continue;

        const rect = unionWordsRect(
          Array.from(matchedWordsSet),
          padding,
          options?.imageWidth,
          options?.imageHeight
        );

        const candidate: SensitiveRegion = {
          id: `ocr_${seq++}`,
          category: m.category,
          prefix: m.prefix,
          matchedText: m.value,
          ...rect,
          enabled: true,
          manual: false,
        };

        // Deduplicate heavily overlapping regions across raw/compacted/no-space passes
        const existingIdx = regions.findIndex(
          (r) => r.category === candidate.category && computeIoU(r, candidate) > 0.65
        );
        if (existingIdx !== -1) {
          if (candidate.matchedText.length > regions[existingIdx].matchedText.length) {
            regions[existingIdx] = { ...candidate, id: regions[existingIdx].id };
          }
          continue;
        }

        const sameTextOverlap = regions.findIndex((r) => computeIoU(r, candidate) > 0.85);
        if (sameTextOverlap !== -1) {
          continue;
        }

        regions.push(candidate);
      }
    }
  }

  return regions;
}

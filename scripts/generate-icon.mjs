import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SIZE = 256;

// Pure-JS CRC32 table for valid PNG chunks
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function clamp(v, min = 0, max = 1) {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function roundedBoxSDF(px, py, cx, cy, hw, hh, r) {
  const dx = Math.abs(px - cx) - hw + r;
  const dy = Math.abs(py - cy) - hh + r;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
}

// Shield SDF (symmetric around x=0.5, top flat-ish curve, pointed bottom)
function shieldSDF(x, y) {
  const px = Math.abs(x - 0.5);
  const topY = 0.16;
  const midY = 0.50;
  const botY = 0.86;
  const halfW = 0.30;

  if (y < topY) {
    // Upper edge slight crown
    const crown = topY + 0.04 * (px / halfW) * (px / halfW);
    return Math.hypot(Math.max(0, px - halfW), crown - y);
  }
  if (y <= midY) {
    const t = (y - topY) / (midY - topY);
    const widthAtY = halfW - 0.015 * t;
    const dSide = px - widthAtY;
    const dTop = topY - y;
    return Math.max(dSide, dTop);
  }
  // Tapered bottom curve
  const t = clamp((y - midY) / (botY - midY));
  const widthAtY = (halfW - 0.015) * Math.pow(Math.max(0, 1 - t), 0.72);
  const dSide = px - widthAtY;
  const dBot = y - botY;
  return Math.max(dSide, dBot);
}

function encodePNG(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter type 0
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function wrapICO(pngBuffer, size) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // ICO type
  header.writeUInt16LE(1, 4); // 1 image

  const entry = Buffer.alloc(16);
  entry[0] = size >= 256 ? 0 : size;
  entry[1] = size >= 256 ? 0 : size;
  entry[2] = 0; // color palette
  entry[3] = 0; // reserved
  entry.writeUInt16LE(1, 4); // color planes
  entry.writeUInt16LE(32, 6); // bpp
  entry.writeUInt32LE(pngBuffer.length, 8);
  entry.writeUInt32LE(22, 12); // offset

  return Buffer.concat([header, entry, pngBuffer]);
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const aa = 1.5 / size;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = (px + 0.5) / size;
      const y = (py + 0.5) / size;

      // Outer rounded squircle badge
      const dBadge = roundedBoxSDF(x, y, 0.5, 0.5, 0.45, 0.45, 0.22);
      const badgeAlpha = 1 - smoothstep(-aa, aa, dBadge);
      if (badgeAlpha <= 0) continue;

      // Deep obsidian-violet radial/diagonal gradient background
      const gradT = clamp(0.15 + 0.7 * (0.55 * x + 0.45 * y));
      let r = mix(15, 24, gradT);
      let g = mix(20, 18, gradT);
      let b = mix(36, 52, gradT);

      // Subtle ambient glow behind shield
      const glowDist = Math.hypot(x - 0.5, y - 0.48);
      const glow = Math.exp(-glowDist * glowDist * 11) * 0.45;
      r = mix(r, 124, glow * 0.7);
      g = mix(g, 92, glow * 0.5);
      b = mix(b, 255, glow);

      // Cyan subtle rim highlight
      const rim = smoothstep(-0.028, -0.008, dBadge) * (1 - smoothstep(-0.008, aa, dBadge));
      const rimColorT = clamp(x * 0.7 + (1 - y) * 0.3);
      r = mix(r, mix(124, 34, rimColorT), rim * 0.65);
      g = mix(g, mix(92, 211, rimColorT), rim * 0.65);
      b = mix(b, mix(255, 238, rimColorT), rim * 0.65);

      // Shield outer shape
      const dShield = shieldSDF(x, y);
      const shieldMask = 1 - smoothstep(-aa, aa, dShield);
      if (shieldMask > 0) {
        const st = clamp((x - 0.2) * 0.9 + (y - 0.16) * 0.6);
        const sr = mix(124, 34, st);
        const sg = mix(92, 211, st);
        const sb = mix(255, 238, st);

        // Inner dark cutout for clean thick-stroke shield feel
        const dInner = shieldSDF(x, y) + 0.045;
        const innerMask = 1 - smoothstep(-aa, aa, dInner);

        // Shield gradient fill
        r = mix(r, sr, shieldMask * 0.96);
        g = mix(g, sg, shieldMask * 0.96);
        b = mix(b, sb, shieldMask * 0.96);

        if (innerMask > 0) {
          const ir = mix(13, 19, gradT);
          const ig = mix(18, 25, gradT);
          const ib = mix(32, 46, gradT);
          r = mix(r, ir, innerMask * 0.95);
          g = mix(g, ig, innerMask * 0.95);
          b = mix(b, ib, innerMask * 0.95);
        }
      }

      // Keyhole glyph (circle + tapered slot) inside shield
      const dHoleCircle = Math.hypot(x - 0.5, y - 0.44) - 0.072;
      const slotHalfW = mix(0.032, 0.048, clamp((y - 0.44) / 0.17));
      const dHoleSlot = roundedBoxSDF(x, y, 0.5, 0.555, slotHalfW, 0.08, 0.018);
      const dKeyhole = Math.min(dHoleCircle, dHoleSlot);
      const holeMask = 1 - smoothstep(-aa, aa, dKeyhole);
      if (holeMask > 0) {
        const kt = clamp((y - 0.36) / 0.30);
        r = mix(r, mix(210, 56, kt), holeMask);
        g = mix(g, mix(200, 224, kt), holeMask);
        b = mix(b, mix(255, 245, kt), holeMask);
      }

      // Small "scan bar" horizontal redaction accent across bottom of shield
      const dBar = roundedBoxSDF(x, y, 0.5, 0.44, 0.026, 0.008, 0.004);
      const barMask = 1 - smoothstep(-aa, aa, dBar);
      if (barMask > 0) {
        r = mix(r, 15, barMask * 0.35);
        g = mix(g, 20, barMask * 0.35);
        b = mix(b, 36, barMask * 0.35);
      }

      const idx = (py * size + px) * 4;
      rgba[idx] = Math.round(clamp(r / 255) * 255);
      rgba[idx + 1] = Math.round(clamp(g / 255) * 255);
      rgba[idx + 2] = Math.round(clamp(b / 255) * 255);
      rgba[idx + 3] = Math.round(badgeAlpha * 255);
    }
  }

  return rgba;
}

export function generateIcons(outDir = path.resolve(process.cwd(), 'resources')) {
  fs.mkdirSync(outDir, { recursive: true });
  const pngPath = path.join(outDir, 'icon.png');
  const icoPath = path.join(outDir, 'icon.ico');
  const rgba = renderIcon(SIZE);
  const pngBuf = encodePNG(SIZE, SIZE, rgba);
  const icoBuf = wrapICO(pngBuf, SIZE);
  fs.writeFileSync(pngPath, pngBuf);
  fs.writeFileSync(icoPath, icoBuf);
  return { pngPath, icoPath };
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/')}`) {
  const { pngPath, icoPath } = generateIcons();
  console.log(`Generated ${pngPath} and ${icoPath}`);
}

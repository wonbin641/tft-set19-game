/**
 * 외부 네이티브 의존성 없이 순수 Node.js(zlib)로
 * TFT 세트 19: 프리즘 투어 전용 헥스테크 크라운/프리즘 육각형 ICO(32/64/256) 및 PNG(256) 생성
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tbl[n] = c >>> 0;
  }
  return tbl;
})();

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
  const tag = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([tag, data])), 0);
  return Buffer.concat([len, tag, data, crc]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, pngChunk("IHDR", ihdr), pngChunk("IDAT", idat), pngChunk("IEND", Buffer.alloc(0))]);
}

function sdRoundedBox(x, y, bx, by, r) {
  const qx = Math.abs(x) - bx + r;
  const qy = Math.abs(y) - by + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function sdHexagon(px, py, r) {
  let x = Math.abs(px);
  let y = Math.abs(py);
  const kx = -0.866025404;
  const ky = 0.5;
  const kz = 0.577350269;
  const dot = 2 * Math.min(kx * x + ky * y, 0);
  x -= dot * kx;
  y -= dot * ky;
  x -= Math.max(-kz * r, Math.min(kz * r, x));
  y -= r;
  return Math.hypot(x, y) * Math.sign(y);
}

function mix(a, b, t) {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function renderTftIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const aa = 1.5 / size;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const nx = (px + 0.5) / size - 0.5;
      const ny = (py + 0.5) / size - 0.5;

      const dBox = sdRoundedBox(nx, ny, 0.46, 0.46, 0.11);
      const boxAlpha = Math.max(0, Math.min(1, 0.5 - dBox / aa));
      if (boxAlpha <= 0) continue;

      const gradT = (nx + ny + 1) * 0.5;
      let r = mix(9, 26, gradT);
      let g = mix(14, 24, gradT);
      let b = mix(28, 52, gradT);

      // 프리즘 외곽 링
      const dBorder = Math.abs(dBox + 0.022) - 0.013;
      const borderMask = Math.max(0, Math.min(1, 0.5 - dBorder / aa));
      if (borderMask > 0) {
        const angle = (Math.atan2(ny, nx) + Math.PI) / (2 * Math.PI);
        const pr = angle < 0.5 ? mix(56, 244, angle * 2) : mix(244, 250, (angle - 0.5) * 2);
        const pg = angle < 0.5 ? mix(189, 114, angle * 2) : mix(114, 204, (angle - 0.5) * 2);
        const pb = angle < 0.5 ? mix(248, 182, angle * 2) : mix(182, 21, (angle - 0.5) * 2);
        r = mix(r, pr, borderMask * 0.9);
        g = mix(g, pg, borderMask * 0.9);
        b = mix(b, pb, borderMask * 0.9);
      }

      // 중앙 전장 육각형 타일
      const dHex = sdHexagon(nx, ny, 0.32);
      const hexFill = Math.max(0, Math.min(1, 0.5 - dHex / aa));
      if (hexFill > 0) {
        r = mix(r, 20, hexFill * 0.65);
        g = mix(g, 38, hexFill * 0.65);
        b = mix(b, 68, hexFill * 0.65);
      }
      const hexRing = Math.abs(dHex) - 0.022;
      const hexMask = Math.max(0, Math.min(1, 0.5 - hexRing / aa));
      if (hexMask > 0) {
        r = mix(r, 245, hexMask * 0.95);
        g = mix(g, 196, hexMask * 0.95);
        b = mix(b, 75, hexMask * 0.95);
      }

      // 중앙 3성 크라운/T 심볼 (골드 + 시안 보석)
      const dTopBar = sdRoundedBox(nx, ny + 0.11, 0.18, 0.042, 0.015);
      const dStem = sdRoundedBox(nx, ny - 0.04, 0.05, 0.15, 0.015);
      const dGlyph = Math.min(dTopBar, dStem);
      const glyphMask = Math.max(0, Math.min(1, 0.5 - dGlyph / aa));
      if (glyphMask > 0) {
        r = mix(r, 253, glyphMask);
        g = mix(g, 213, glyphMask);
        b = mix(b, 92, glyphMask);
      }

      // 상단 3성 다이아몬드 별 3개
      const stars = [
        [-0.12, -0.21, 0.036],
        [0, -0.24, 0.048],
        [0.12, -0.21, 0.036],
      ];
      for (const [sx, sy, sr] of stars) {
        const dStar = Math.abs(nx - sx) + Math.abs(ny - sy) - sr;
        const sm = Math.max(0, Math.min(1, 0.5 - dStar / aa));
        if (sm > 0) {
          r = mix(r, 103, sm);
          g = mix(g, 232, sm);
          b = mix(b, 249, sm);
        }
      }

      const idx = (py * size + px) * 4;
      buf[idx] = Math.round(r);
      buf[idx + 1] = Math.round(g);
      buf[idx + 2] = Math.round(b);
      buf[idx + 3] = Math.round(boxAlpha * 255);
    }
  }

  return encodePng(size, size, buf);
}

function buildIcoFromPngs(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);

  const dirs = [];
  let offset = 6 + entries.length * 16;
  for (const { size, png } of entries) {
    const dir = Buffer.alloc(16);
    dir[0] = size >= 256 ? 0 : size;
    dir[1] = size >= 256 ? 0 : size;
    dir[2] = 0;
    dir[3] = 0;
    dir.writeUInt16LE(1, 4);
    dir.writeUInt16LE(32, 6);
    dir.writeUInt32LE(png.length, 8);
    dir.writeUInt32LE(offset, 12);
    dirs.push(dir);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirs, ...entries.map((e) => e.png)]);
}

const buildDir = path.join(ROOT, "build");
fs.mkdirSync(buildDir, { recursive: true });

const png32 = renderTftIcon(32);
const png64 = renderTftIcon(64);
const png180 = renderTftIcon(180);
const png192 = renderTftIcon(192);
const png256 = renderTftIcon(256);
const png512 = renderTftIcon(512);
const ico = buildIcoFromPngs([
  { size: 32, png: png32 },
  { size: 64, png: png64 },
  { size: 256, png: png256 },
]);

fs.writeFileSync(path.join(buildDir, "icon.ico"), ico);
fs.writeFileSync(path.join(buildDir, "icon.png"), png256);

const publicDir = path.join(ROOT, "public");
fs.mkdirSync(publicDir, { recursive: true });
fs.writeFileSync(path.join(publicDir, "apple-touch-icon.png"), png180);
fs.writeFileSync(path.join(publicDir, "pwa-192.png"), png192);
fs.writeFileSync(path.join(publicDir, "pwa-512.png"), png512);
console.log(
  `TFT 세트 19 아이콘 생성 완료: build/icon.ico (${ico.length}B), PWA 아이콘(180/192/512) 생성 완료`,
);

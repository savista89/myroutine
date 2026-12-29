// Writes splash/launch-<w>x<h>.png: the app icon centered on white, one file per iPhone screen size.
// iOS shows these (via <link rel="apple-touch-startup-image">) while a home-screen app is starting.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const outDir = fileURLToPath(new URL('../splash/', import.meta.url));
mkdirSync(outDir, { recursive: true });

// [CSS width, CSS height, device pixel ratio]
export const SCREENS = [
  [440, 956, 3], [430, 932, 3], [428, 926, 3], [414, 896, 3], [414, 896, 2], [414, 736, 3],
  [402, 874, 3], [393, 852, 3], [390, 844, 3], [375, 812, 3], [375, 667, 2], [320, 568, 2],
];
const ICON = 88; const RADIUS = 22; // CSS px, must match #splash img in index.html
const BG = [143, 212, 164]; const FG = [255, 255, 255];
const CHECK = [[0.28, 0.52], [0.44, 0.68], [0.74, 0.34]];

const seg = (px, py, [ax, ay], [bx, by]) => {
  const dx = bx - ax; const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
};
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]);
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};
// 0..1 coverage of a rounded square of side `s` centered in a local 0..s box
const roundedCover = (x, y, s, r) => {
  const cx = Math.min(Math.max(x, r), s - r); const cy = Math.min(Math.max(y, r), s - r);
  return Math.max(0, Math.min(1, r - Math.hypot(x - cx, y - cy) + 0.5));
};

function png(w, h, dpr) {
  const s = ICON * dpr; const r = RADIUS * dpr; const half = s * 0.065;
  const x0 = Math.round((w - s) / 2); const y0 = Math.round((h - s) / 2);
  const rows = [];
  for (let y = 0; y < h; y++) {
    const row = Buffer.alloc(1 + w * 3, 255); row[0] = 0;
    if (y >= y0 && y < y0 + s) {
      for (let x = x0; x < x0 + s; x++) {
        const lx = x - x0 + 0.5; const ly = y - y0 + 0.5;
        const cover = roundedCover(lx, ly, s, r);
        if (cover === 0) continue;
        const d = Math.min(seg(lx, ly, CHECK[0].map((v) => v * s), CHECK[1].map((v) => v * s)),
          seg(lx, ly, CHECK[1].map((v) => v * s), CHECK[2].map((v) => v * s)));
        const a = Math.max(0, Math.min(1, half - d + 0.5));
        for (let c = 0; c < 3; c++) {
          const icon = BG[c] * (1 - a) + FG[c] * a;
          row[1 + x * 3 + c] = Math.round(icon * cover + 255 * (1 - cover));
        }
      }
    }
    rows.push(row);
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head),
    chunk('IDAT', deflateSync(Buffer.concat(rows), { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const links = [];
for (const [cw, ch, dpr] of SCREENS) {
  const name = `launch-${cw * dpr}x${ch * dpr}.png`;
  writeFileSync(outDir + name, png(cw * dpr, ch * dpr, dpr));
  links.push(`  <link rel="apple-touch-startup-image" href="splash/${name}" media="(device-width: ${cw}px) and (device-height: ${ch}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: portrait)">`);
}
writeFileSync(outDir + 'links.html', links.join('\n') + '\n');
console.log(`wrote ${SCREENS.length} launch images`);

// Helpers for the demo seed: small SVG illustrations, text documents and a tiny PNG signature.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';

/** Builds a small valid PNG (white, with a hand-drawn looking ink stroke) and returns it as a data URL. */
function makeSignaturePng(): string {
  const w = 120;
  const h = 40;
  const raw = Buffer.alloc((w * 3 + 1) * h, 255);
  for (let y = 0; y < h; y++) raw[y * (w * 3 + 1)] = 0; // filter type 0
  const plot = (x: number, y: number) => {
    for (let dy = 0; dy < 2; dy++)
      for (let dx = 0; dx < 2; dx++) {
        const px = x + dx;
        const py = y + dy;
        if (px < 0 || py < 0 || px >= w || py >= h) continue;
        const o = py * (w * 3 + 1) + 1 + px * 3;
        raw[o] = 20;
        raw[o + 1] = 40;
        raw[o + 2] = 110;
      }
  };
  for (let x = 6; x < w - 6; x++) {
    const y = Math.round(h / 2 + Math.sin(x / 5) * 9 * Math.sin(x / 23 + 0.4) + (x > 70 ? (x - 70) * 0.12 : 0));
    plot(x, Math.min(h - 3, Math.max(1, y)));
  }
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  return `data:image/png;base64,${png.toString('base64')}`;
}

export const SIGNATURE_PNG_DATA_URL = makeSignaturePng();

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export class AssetWriter {
  readonly dir: string;
  constructor(cwd: string = process.cwd()) {
    this.dir = resolve(cwd, process.env.UPLOAD_DIR || 'uploads', 'seed');
    mkdirSync(this.dir, { recursive: true });
  }
  /** Writes a file and returns its public URL. */
  write(file: string, content: string): string {
    writeFileSync(join(this.dir, file), content, 'utf8');
    return `/uploads/seed/${file}`;
  }
}

/** Simple landscape scene: sky, hills, lawn, a tree or two, a paved area and a caption. */
export function siteSvg(project: string, label: string, variant: number): string {
  const hue = variant % 2 === 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420">
  <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe8f3"/><stop offset="1" stop-color="#f4f1e4"/></linearGradient></defs>
  <rect width="640" height="420" fill="url(#sky)"/>
  <circle cx="${hue ? 520 : 110}" cy="70" r="30" fill="#f6dc8c"/>
  <path d="M0 230 Q160 160 320 215 T640 200 V420 H0Z" fill="#7fae6b"/>
  <path d="M0 290 Q200 240 400 285 T640 270 V420 H0Z" fill="#5f9a54"/>
  <rect x="${hue ? 90 : 340}" y="300" width="230" height="70" rx="4" fill="#d9c9a3"/>
  <g stroke="#b7a57c" stroke-width="2"><path d="M${hue ? 90 : 340} 335h230M${hue ? 148 : 398} 300v70M${hue ? 205 : 455} 300v70M${hue ? 263 : 513} 300v70"/></g>
  <rect x="${hue ? 470 : 70}" y="190" width="10" height="70" fill="#6b4f2f"/>
  <circle cx="${hue ? 475 : 75}" cy="170" r="44" fill="#3f7a3a"/>
  <circle cx="${hue ? 505 : 105}" cy="195" r="30" fill="#4d8c46"/>
  <rect x="0" y="372" width="640" height="48" fill="#2f4f2f" opacity="0.9"/>
  <text x="20" y="394" font-family="Segoe UI, Arial, sans-serif" font-size="16" fill="#ffffff" font-weight="600">${esc(project)}</text>
  <text x="20" y="412" font-family="Segoe UI, Arial, sans-serif" font-size="12" fill="#dfe9d0">${esc(label)}</text>
</svg>
`;
}

/** Plan view with dimension lines and a title block. */
export function drawingSvg(project: string, widthM: number, depthM: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="440" viewBox="0 0 640 440">
  <rect width="640" height="440" fill="#fbfaf5"/>
  <rect x="8" y="8" width="624" height="424" fill="none" stroke="#3b3b3b" stroke-width="2"/>
  <rect x="110" y="70" width="380" height="240" fill="#eadfc4" stroke="#3b3b3b" stroke-width="2"/>
  <g stroke="#b9a77c" stroke-width="1"><path d="M110 130H490M110 190H490M110 250H490M205 70V310M300 70V310M395 70V310"/></g>
  <ellipse cx="170" cy="110" rx="30" ry="24" fill="#8fbf7f" stroke="#3b6b3b"/>
  <rect x="380" y="220" width="90" height="70" fill="#c9d7b6" stroke="#3b6b3b"/>
  <g stroke="#a33" stroke-width="1.2" fill="#a33" font-family="Segoe UI, Arial, sans-serif" font-size="12">
    <path d="M110 336H490M110 330v12M490 330v12"/>
    <text x="270" y="354" stroke="none">${widthM.toFixed(1)} m</text>
    <path d="M532 70V310M526 70h12M526 310h12"/>
    <text x="540" y="195" stroke="none">${depthM.toFixed(1)} m</text>
  </g>
  <rect x="330" y="372" width="290" height="50" fill="none" stroke="#3b3b3b"/>
  <text x="340" y="392" font-family="Segoe UI, Arial, sans-serif" font-size="13" font-weight="700" fill="#222">Construction drawing</text>
  <text x="340" y="411" font-family="Segoe UI, Arial, sans-serif" font-size="12" fill="#222">${esc(project)}</text>
  <text x="24" y="40" font-family="Segoe UI, Arial, sans-serif" font-size="14" fill="#222">Plan view 1:100</text>
  <path d="M590 60l10-24 10 24-10-6z" fill="#3b3b3b"/><text x="594" y="78" font-family="Segoe UI, Arial, sans-serif" font-size="11" fill="#222">N</text>
</svg>
`;
}

export function billOfQuantities(project: string, rows: { posNo: string; title: string; unit: string; qty: number }[]): string {
  const lines = rows.map((r) => `${r.posNo.padEnd(8)} ${r.title.padEnd(48)} ${String(r.qty).padStart(9)} ${r.unit}`);
  return ['Bill of quantities', project, '='.repeat(72), 'Pos.     Service position                                    Quantity Unit', '-'.repeat(72), ...lines, '-'.repeat(72), 'Source: GrünERP (synced)', ''].join('\n');
}

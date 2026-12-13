// Builds optimised web images from assets/originals into assets/img.
//   npm run images
// - every photo -> WebP at its original size (photos are never upscaled)
// - logo -> assets/images/aps-logo.png, an exact copy of the company logo (never recoloured or stretched)
// - favicon.ico, favicon-32, apple-touch-icon and app icon from the logo's triangle mark
// - og-image.jpg (1200x630): a real project photo with the logo on a white panel
import sharp from 'sharp';
import { readdir, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(root, 'assets/originals');
const OUT = path.join(root, 'assets/img');
const LOGO_DIR = path.join(root, 'assets/images');
const NAVY = '#052986';

await mkdir(OUT, { recursive: true });
await mkdir(LOGO_DIR, { recursive: true });

// Source files that are not gallery photos.
const SKIP = new Set(['logo', 'hero-banner']);
const files = (await readdir(SRC)).filter((f) => /\.(jpe?g|png)$/i.test(f));
for (const f of files) {
  const name = f.replace(/\.(jpe?g|png)$/i, '');
  if (SKIP.has(name)) continue;
  await sharp(path.join(SRC, f)).webp({ quality: 80, effort: 6 }).toFile(path.join(OUT, `${name}.webp`));
}

// Logo: exact copy (280 x 226, transparent background). Used everywhere the logo appears.
const logoSrc = path.join(SRC, 'logo.png');
await sharp(logoSrc).png({ compressionLevel: 9 }).toFile(path.join(LOGO_DIR, 'aps-logo.png'));

// Icons from the triangle mark (the part of the logo above the wordmark), on white.
const mark = await sharp(logoSrc).extract({ left: 40, top: 0, width: 196, height: 152 }).png().toBuffer();
async function icon(size, ratio) {
  const inner = Math.round(size * ratio);
  const m = await sharp(mark).resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background: '#ffffff' } })
    .composite([{ input: m, gravity: 'center' }]).png().toBuffer();
}
await writeFile(path.join(OUT, 'favicon-32.png'), await icon(32, 0.94));
await writeFile(path.join(OUT, 'apple-touch-icon.png'), await icon(180, 0.76));
await writeFile(path.join(OUT, 'icon-512.png'), await icon(512, 0.76));

// favicon.ico (16, 32 and 48 px, PNG-encoded entries) served from the site root.
{
  const sizes = [16, 32, 48];
  const pngs = await Promise.all(sizes.map((s) => icon(s, 0.94)));
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(sizes.length, 4);
  const dir = Buffer.alloc(16 * sizes.length);
  let offset = 6 + dir.length;
  sizes.forEach((s, i) => {
    const e = i * 16;
    dir.writeUInt8(s, e); dir.writeUInt8(s, e + 1); dir.writeUInt8(0, e + 2); dir.writeUInt8(0, e + 3);
    dir.writeUInt16LE(1, e + 4); dir.writeUInt16LE(32, e + 6);
    dir.writeUInt32LE(pngs[i].length, e + 8); dir.writeUInt32LE(offset, e + 12);
    offset += pngs[i].length;
  });
  await writeFile(path.join(root, 'favicon.ico'), Buffer.concat([header, dir, ...pngs]));
}

// Open Graph image: a real APS project photo with the logo on a white panel and a navy band.
{
  const W = 1200, H = 630;
  const panel = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="420" height="400"><rect width="420" height="400" rx="16" fill="#ffffff"/></svg>`);
  const band = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="70"><polygon points="0,0 760,0 710,70 0,70" fill="${NAVY}"/></svg>`);
  const logo = await sharp(logoSrc).resize({ width: 340 }).toBuffer();
  await sharp(path.join(SRC, 'hero-glass-staircase.jpg'))
    .resize(W, H, { fit: 'cover' })
    .composite([
      { input: panel, left: 60, top: 80 },
      { input: logo, left: 100, top: 140 },
      { input: band, left: 0, top: H - 70 },
    ])
    .jpeg({ quality: 84, mozjpeg: true })
    .toFile(path.join(OUT, 'og-image.jpg'));
}

console.log(`Built ${files.length - SKIP.size} photos, the logo, icons and og-image`);

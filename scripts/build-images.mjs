// Builds optimised web images from assets/originals into assets/img.
//   npm run images
// - every photo -> WebP at its original size (photos are never upscaled)
// - logo -> original colour logo plus a reversed "light" version for dark backgrounds
// - favicon / apple-touch icon from the logo mark
// - og-image.jpg (1200x630) for social sharing
import sharp from 'sharp';
import { readdir, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(root, 'assets/originals');
const OUT = path.join(root, 'assets/img');
const WHITE = [0xff, 0xff, 0xff];
const LIGHT_GREY = [0xc9, 0xcc, 0xd6];

await mkdir(OUT, { recursive: true });

const files = (await readdir(SRC)).filter((f) => /\.(jpe?g|png)$/i.test(f));
for (const f of files) {
  const name = f.replace(/\.(jpe?g|png)$/i, '');
  if (name === 'logo' || name === 'hero-banner') continue;
  await sharp(path.join(SRC, f)).webp({ quality: 80, effort: 6 }).toFile(path.join(OUT, `${name}.webp`));
}

// Logo: the original colour logo (for light backgrounds) and a reversed version for dark
// backgrounds (blue becomes white, grey becomes a light grey).
const logoSrc = path.join(SRC, 'logo.png');
await sharp(logoSrc).png().toFile(path.join(OUT, 'logo.png'));
await sharp(logoSrc).webp({ quality: 92, alphaQuality: 100 }).toFile(path.join(OUT, 'logo.webp'));
const { data, info } = await sharp(logoSrc).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const out = Buffer.alloc(info.width * info.height * 4);
for (let i = 0; i < data.length; i += 4) {
  const [r, , b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
  const col = b - r > 40 ? WHITE : LIGHT_GREY; // blue -> white, grey -> light grey
  out[i] = col[0]; out[i + 1] = col[1]; out[i + 2] = col[2]; out[i + 3] = a;
}
const light = sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } });
await light.clone().png().toFile(path.join(OUT, 'logo-light.png'));
await light.clone().webp({ quality: 92, alphaQuality: 100 }).toFile(path.join(OUT, 'logo-light.webp'));

// Hero background: the building photo from the company banner (its right-hand side, without the text).
await sharp(path.join(SRC, 'hero-banner.png'))
  .extract({ left: 548, top: 0, width: 672, height: 622 })
  .webp({ quality: 84, effort: 6 })
  .toFile(path.join(OUT, 'hero-house.webp'));

// Horizontal version of the same logo for the header: the mark on the left, the wordmark on the right.
{
  const MARK_H = 152;
  const markImg = await sharp(logoSrc).extract({ left: 40, top: 0, width: 196, height: MARK_H }).png().toBuffer();
  const textH = 82;
  const textImg = await sharp(logoSrc).extract({ left: 0, top: 154, width: info.width, height: 64 })
    .resize({ height: textH, kernel: 'lanczos3' }).png().toBuffer();
  const textW = (await sharp(textImg).metadata()).width;
  const W = 196 + 18 + textW;
  const H = MARK_H;
  const lockup = sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: markImg, left: 0, top: 0 }, { input: textImg, left: 196 + 18, top: H - textH - 8 }]);
  const buf = await lockup.png().toBuffer();
  const trimmed = await sharp(buf).trim({ threshold: 1 }).png().toBuffer();
  await sharp(trimmed).png().toFile(path.join(OUT, 'logo-h.png'));
  await sharp(trimmed).webp({ quality: 92, alphaQuality: 100 }).toFile(path.join(OUT, 'logo-h.webp'));
  const m = await sharp(trimmed).metadata();
  console.log(`logo-h ${m.width}x${m.height}`);
}

// Favicon / app icons from the triangle mark (the part of the logo above the wordmark).
const mark = await sharp(logoSrc).extract({ left: 40, top: 0, width: 196, height: 152 }).png().toBuffer();
for (const [size, file] of [[32, 'favicon-32.png'], [180, 'apple-touch-icon.png'], [512, 'icon-512.png']]) {
  const inner = Math.round(size * (size === 32 ? 0.94 : 0.76));
  const m = await sharp(mark).resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: '#ffffff' } })
    .composite([{ input: m, gravity: 'center' }]).png().toFile(path.join(OUT, file));
}

// Open Graph image: the company banner.
await sharp(path.join(SRC, 'hero-banner.png'))
  .resize(1200, 630, { fit: 'cover', position: 'left' })
  .flatten({ background: '#ffffff' })
  .jpeg({ quality: 84, mozjpeg: true })
  .toFile(path.join(OUT, 'og-image.jpg'));

console.log(`Built ${files.length} images into assets/img`);

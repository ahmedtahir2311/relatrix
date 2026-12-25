// Renders the SVG sources in design/ to PNG/ICO and copies the app icons
// into apps/web. Run from the repo root after changing a source:
//
//   pnpm design:export
//
// Text is drawn with whatever fonts the machine has: install Inter first for
// exact wordmarks.
import sharp from 'sharp';
import { mkdir, writeFile, copyFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const appDir = join(root, 'apps/web/src/app');

/** Renders an SVG at a target width, keeping the aspect ratio. */
async function png(src, width, out) {
  const meta = await sharp(src).metadata();
  const density = Math.ceil((72 * width) / meta.width);
  await mkdir(dirname(out), { recursive: true });
  await sharp(src, { density }).resize({ width }).png({ compressionLevel: 9 }).toFile(out);
  console.log('wrote', out.slice(root.length + 1));
}

/** An .ico holding one PNG per size (supported by every current browser). */
async function ico(src, sizes, out) {
  const images = await Promise.all(
    sizes.map((s) => sharp(src, { density: Math.ceil((72 * s) / 64) }).resize(s, s).png().toBuffer()),
  );
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach((img, i) => {
    const e = 6 + 16 * i;
    header.writeUInt8(sizes[i] >= 256 ? 0 : sizes[i], e);
    header.writeUInt8(sizes[i] >= 256 ? 0 : sizes[i], e + 1);
    header.writeUInt16LE(1, e + 4); // colour planes
    header.writeUInt16LE(32, e + 6); // bits per pixel
    header.writeUInt32LE(img.length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += img.length;
  });
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, Buffer.concat([header, ...images]));
  console.log('wrote', out.slice(root.length + 1));
}

const mark = join(here, 'brand/logo/relatrix-mark.svg');
const square = join(here, 'icons/app-icon-square.svg');

// Brand exports, for slides, docs and anyone without an SVG editor
for (const w of [512, 1024]) await png(mark, w, join(here, `brand/logo/exports/relatrix-mark-${w}.png`));
for (const name of ['relatrix-logo-on-dark', 'relatrix-logo-on-light']) {
  await png(join(here, `brand/logo/${name}.svg`), 928, join(here, `brand/logo/exports/${name}.png`));
}

// App icons
await ico(mark, [16, 32, 48], join(here, 'icons/exports/favicon.ico'));
for (const s of [192, 512]) await png(square, s, join(here, `icons/exports/icon-${s}.png`));
await png(square, 180, join(here, 'icons/exports/apple-icon.png'));

// Social card
await png(join(here, 'social/og-image.svg'), 1200, join(here, 'social/exports/og-image.png'));

// Into the web app: Next.js picks these up by file name (app/favicon.ico,
// app/icon.svg, app/apple-icon.png) and writes the <link> tags itself
await copyFile(join(here, 'icons/exports/favicon.ico'), join(appDir, 'favicon.ico'));
await copyFile(mark, join(appDir, 'icon.svg'));
await copyFile(join(here, 'icons/exports/apple-icon.png'), join(appDir, 'apple-icon.png'));
// The card shown when a public page is shared
await copyFile(join(here, 'social/exports/og-image.png'), join(appDir, 'opengraph-image.png'));
// For the app's own UI (the sidebar logo)
await mkdir(join(root, 'apps/web/public/brand'), { recursive: true });
await copyFile(mark, join(root, 'apps/web/public/brand/relatrix-mark.svg'));
console.log('copied favicon.ico, icon.svg, apple-icon.png, opengraph-image.png and public/brand/relatrix-mark.svg into apps/web');

// Rasterises the brand images of the app into assets/images.
// Usage: node scripts/build-icons.mjs [file …]   (no arguments: every image; otherwise only the named ones)
//
// The drawing is the site's own (web repo: app/icon.tsx, app/apple-icon.tsx, components/logo.tsx,
// lib/logo-font.ts; see docs/spec/08-design-system.md §7): the app icon is the single letter «Ш» of the
// lockup, white, Montserrat Black (900), on a plate of the flat brand colour #16C79F with the glyph at
// 60 % of the plate. There is no logo image anywhere on the site, so the icons are drawn here from the font.
// The splash is the mark of the app's own launch screen (src/ui/launch-art.tsx): «Ш» of three strokes and a base in
// the mint gradient on a tile of glass, from the same numbers (src/ui/internal/launch-mark.json) and with the
// colours of src/theme/colors.ts, so the launch screen takes over from it without a jump.
//
// Glyphs are centered by their ink box (measured), not by the line box, so the letter sits optically in
// the middle. Playwright is only used as a canvas with real font shaping; `require('playwright')`
// resolves from the global install, it is not a dependency of this project.
import { Buffer } from 'node:buffer';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'assets', 'images');
const fontPath = join(root, 'node_modules', '@expo-google-fonts', 'montserrat', '900Black', 'Montserrat_900Black.ttf');

const BRAND = '#16C79F'; // LOGO_BRAND
const WHITE = '#FFFFFF';
const LETTER = 'Ш';
/** Colours of the splash tile per scheme: `lensTop` / `lensBottom` / `glassLine` over `pageBg`, `shadows.lens`. */
const SPLASH = {
  light: { page: '#f4f6f6', top: 'rgba(255,255,255,0.97)', bottom: 'rgba(255,255,255,0.6)', rim: 'rgba(255,255,255,0.9)', shadow: '0 1px 2px rgba(10,10,10,0.1), 0 8px 18px rgba(22,176,126,0.22)' },
  dark: { page: '#0b0c0e', top: 'rgba(255,255,255,0.2)', bottom: 'rgba(255,255,255,0.06)', rim: 'rgba(255,255,255,0.14)', shadow: '0 1px 2px rgba(10,10,10,0.1), 0 8px 18px rgba(22,176,126,0.22)' },
};
const ACCENT = ['#5ac8ea', '#36e0a4'];

/**
 * Every image the app config points at.
 * - `plate`: fill of the canvas (null = transparent); `radius`: corner radius as a share of the side.
 * - `letter`: font size of «Ш» as a share of the side.
 * - `glyphFit`: instead of `letter`, the larger side of the ink box of «Ш» as a share of the side (tight crop).
 * - `mark`: the launch mark for this colour scheme; the side of the picture is `splashSide` pt, which is also
 *   `imageWidth` of expo-splash-screen in app.json.
 */
const IMAGES = [
  // iOS / store icon: full bleed, no transparency, no pre-rounded corners (the OS rounds it).
  { file: 'icon.png', size: 1024, plate: BRAND, radius: 0, letter: 0.6 },
  // Android adaptive icon: only the central 66 % of the 108dp canvas is always visible, so the glyph is
  // scaled by the same factor to look like the iOS icon (0.6 × 0.667 ≈ 0.4).
  { file: 'android-icon-foreground.png', size: 1024, plate: null, radius: 0, letter: 0.4 },
  { file: 'android-icon-background.png', size: 1024, plate: BRAND, radius: 0 },
  // Themed icons: Android tints the alpha channel of the same glyph.
  { file: 'android-icon-monochrome.png', size: 1024, plate: null, radius: 0, letter: 0.4 },
  // Android notification small icon (status bar and shade): drawn from the alpha channel only, so a white
  // glyph on transparent — without it Android falls back to the opaque launcher icon, a solid blob. 96 px
  // is the xxxhdpi size of the 24 dp icon (the expo-notifications plugin scales it to the other densities);
  // the glyph fills the 22 dp live area of that canvas (88 px), not the adaptive-icon safe zone.
  { file: 'notification-icon.png', size: 96, plate: null, radius: 0, glyphFit: 88 / 96 },
  // Web favicon: the site's favicon composition (radius ≈ 22 %, glyph ≈ 60 %).
  { file: 'favicon.png', size: 196, plate: BRAND, radius: 7 / 32, letter: 19 / 32 },
  { file: 'splash-icon.png', size: 1024, mark: 'light' },
  { file: 'splash-icon-dark.png', size: 1024, mark: 'dark' },
];

const fontBase64 = (await readFile(fontPath)).toString('base64');
await mkdir(outDir, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
await page.setContent(`<!doctype html><html><head><style>
  @font-face { font-family: "Logo"; font-weight: 900; src: url(data:font/ttf;base64,${fontBase64}) format("truetype"); }
  body { margin: 0; font-family: "Logo"; font-weight: 900; }
</style></head><body>Ш</body></html>`);
await page.evaluate(() => document.fonts.load('900 100px "Logo"', 'ШБЗШкола'));

const only = process.argv.slice(2);
const unknown = only.filter((file) => !IMAGES.some((image) => image.file === file));
if (unknown.length > 0) throw new Error(`unknown image(s): ${unknown.join(', ')}`);
const selected = only.length > 0 ? IMAGES.filter((image) => only.includes(image.file)) : IMAGES;

/** The launch mark as `LaunchMark` draws it, on a transparent square of `splashSide` pt. */
async function drawMark(image) {
  const mark = JSON.parse(await readFile(join(root, 'src', 'ui', 'internal', 'launch-mark.json'), 'utf8'));
  const { tile, tileRadius, glyph, splashSide } = mark;
  const colour = SPLASH[image.mark];
  const gap = (glyph.width - 3 * glyph.stem) / 2;
  const gradient = `linear-gradient(90deg, ${ACCENT[0]}, ${ACCENT[1]})`;
  const strokes = [0, 1, 2]
    .map((index) => index * (glyph.stem + gap))
    .map((left) => `<i style="left:${left}px;top:0;width:${glyph.stem}px;height:${glyph.height - glyph.base / 2}px;border-radius:${glyph.radius}px ${glyph.radius}px 0 0;background:${gradient};background-size:${glyph.width}px 100%;background-position:${-left}px 0"></i>`)
    .join('');
  const context = await browser.newContext({ viewport: { width: splashSide, height: splashSide }, deviceScaleFactor: image.size / splashSide });
  const sheet = await context.newPage();
  await sheet.setContent(`<!doctype html><style>
    html, body { margin: 0; background: transparent; }
    i, b, div { position: absolute; display: block; box-sizing: border-box; }
    .tile { left: ${(splashSide - tile) / 2}px; top: ${(splashSide - tile) / 2}px; width: ${tile}px; height: ${tile}px; border-radius: ${tileRadius}px;
      background: linear-gradient(${colour.top}, ${colour.bottom}), ${colour.page}; box-shadow: ${colour.shadow}; }
    .rim { inset: 0; border-radius: inherit; border: 0.67px solid ${colour.rim}; }
    .glyph { left: ${(tile - glyph.width) / 2}px; top: ${(tile - glyph.height) / 2}px; width: ${glyph.width}px; height: ${glyph.height}px; }
    .base { left: 0; right: 0; bottom: 0; height: ${glyph.base}px; border-radius: 0 0 ${glyph.radius}px ${glyph.radius}px; background: ${gradient}; }
  </style><div class="tile"><div class="rim"></div><div class="glyph">${strokes}<b class="base"></b></div></div>`);
  const png = await sheet.screenshot({ type: 'png', omitBackground: true });
  await context.close();
  return png;
}

for (const image of selected) {
  if (image.mark) {
    await writeFile(join(outDir, image.file), await drawMark(image));
    console.log(`wrote assets/images/${image.file} (${image.size}×${image.size})`);
    continue;
  }
  const dataUrl = await page.evaluate(
    ({ image, colors, text }) => {
      const { size } = image;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, size, size);
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';

      if (image.plate) {
        ctx.fillStyle = image.plate;
        ctx.beginPath();
        ctx.roundRect(0, 0, size, size, image.radius * size);
        ctx.fill();
      }

      // Left/top of the pen position that centers the ink box of `string` on the canvas.
      const centered = (string) => {
        const m = ctx.measureText(string);
        const inkWidth = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
        const inkHeight = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
        return {
          x: (size - inkWidth) / 2 + m.actualBoundingBoxLeft,
          y: (size - inkHeight) / 2 + m.actualBoundingBoxAscent,
          inkWidth,
        };
      };

      if (image.letter || image.glyphFit) {
        let fontSize = image.letter * size;
        if (image.glyphFit) {
          // Scale a probe so the larger side of the ink box spans the requested share.
          ctx.font = '900 100px "Logo"';
          const m = ctx.measureText(text.letter);
          const ink = Math.max(m.actualBoundingBoxLeft + m.actualBoundingBoxRight, m.actualBoundingBoxAscent + m.actualBoundingBoxDescent);
          fontSize = (100 * image.glyphFit * size) / ink;
        }
        ctx.font = `900 ${fontSize}px "Logo"`;
        ctx.fillStyle = colors.white;
        const at = centered(text.letter);
        ctx.fillText(text.letter, at.x, at.y);
      }

      // Left in the document so an opaque image can be captured as a screenshot (see below).
      canvas.style.display = 'block';
      document.body.replaceChildren(canvas);
      return canvas.toDataURL('image/png');
    },
    {
      image,
      colors: { white: WHITE },
      text: { letter: LETTER },
    },
  );
  // A canvas always encodes RGBA. Full-bleed opaque images (the store icon must have no alpha channel)
  // are captured as a page screenshot instead, which Chromium encodes as plain RGB.
  const opaque = Boolean(image.plate) && image.radius === 0;
  let png;
  if (opaque) {
    await page.setViewportSize({ width: image.size, height: image.size });
    png = await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: image.size, height: image.size } });
  } else {
    png = Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
  }
  await writeFile(join(outDir, image.file), png);
  console.log(`wrote assets/images/${image.file} (${image.size}×${image.size})`);
}

await browser.close();

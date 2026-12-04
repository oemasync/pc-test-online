// Renders the PNG app icons from public/favicon.svg.
//
//   node scripts/generate-icons.mjs                 # favicon.png, icon-192/512.png,
//                                                   # icon-maskable-192/512.png
//   node scripts/generate-icons.mjs --shots <dir>   # also write icon-64.png + icon-512.png there
//
// The `any` icons are the source SVG as drawn: a rounded graphite frame with the pulse
// mark centred. The `maskable` icons are a different composition, not a re-scale: the
// Android launcher crops the icon to a circle or squircle, so the artwork has to sit
// inside the 80% safe circle (radius 0.4 x size) and the background has to bleed to
// every edge. They are therefore a full-bleed graphite background with no rounded
// frame (the OS supplies the shape) and the pulse mark scaled into the safe zone.
//
// ImageMagick (`magick`), rsvg-convert and sharp are not installed on the build
// host, so this renders with the Chromium that Playwright already provides as a
// dev dependency. Each SVG is drawn edge to edge in a page of exactly the target
// size and captured pixel for pixel.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SVG = path.join(ROOT, 'public', 'favicon.svg');

const args = process.argv.slice(2);
const shotsIndex = args.indexOf('--shots');
const SHOTS = shotsIndex >= 0 ? args[shotsIndex + 1] : undefined;
if (shotsIndex >= 0 && !SHOTS) {
    throw new Error('--shots needs a directory argument');
}

const svg = readFileSync(SVG, 'utf8');

// The maskable mark is the `any` icon's pulse path, re-expressed in its own 24x24
// viewBox and placed by the caller. Keeping the path data here (rather than
// re-parsing favicon.svg) means the two compositions cannot drift apart silently:
// there is one pulse, drawn twice at different scales.
const PULSE_PATH = 'M2.5 12.5h4l2.2-5.5 3.6 11 2.8-8 1.6 2.5h4.8';

// Full-bleed graphite, matching the favicon's brand-fill gradient, with no frame:
// a maskable icon is cropped by the launcher, so any rounded corner or border
// would be cut through and read as an artefact.
function maskableSvg(size) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512" role="img" aria-label="PC Test Online"><defs><linearGradient id="brand-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f3f46" /><stop offset="1" stop-color="#18181b" /></linearGradient></defs><rect width="512" height="512" fill="url(#brand-fill)" /><svg x="153.6" y="153.6" width="204.8" height="204.8" viewBox="0 0 24 24" fill="none"><path d="${PULSE_PATH}" stroke="#fafafa" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" /></svg></svg>`;
}

const targets = [
    { size: 32, out: path.join(ROOT, 'public', 'favicon.png'), svg },
    { size: 192, out: path.join(ROOT, 'public', 'icon-192.png'), svg },
    { size: 512, out: path.join(ROOT, 'public', 'icon-512.png'), svg },
    { size: 192, out: path.join(ROOT, 'public', 'icon-maskable-192.png'), svg: maskableSvg(192) },
    { size: 512, out: path.join(ROOT, 'public', 'icon-maskable-512.png'), svg: maskableSvg(512) },
];
if (SHOTS) {
    targets.push({ size: 64, out: path.join(SHOTS, 'icon-64.png'), svg });
    targets.push({ size: 512, out: path.join(SHOTS, 'icon-512.png'), svg });
    targets.push({
        size: 512,
        out: path.join(SHOTS, 'icon-maskable-512.png'),
        svg: maskableSvg(512),
    });
}

const browser = await chromium.launch();
try {
    for (const { size, out, svg: source } of targets) {
        const page = await browser.newPage({
            viewport: { width: size, height: size },
            deviceScaleFactor: 1,
        });
        await page.setContent(
            `<style>html,body{margin:0;padding:0;background:transparent}svg{display:block;width:100%;height:100%}</style>${source}`
        );
        await page.screenshot({ path: out, omitBackground: true });
        await page.close();
        console.log(`rendered ${out} (${size}x${size})`);
    }
} finally {
    await browser.close();
}

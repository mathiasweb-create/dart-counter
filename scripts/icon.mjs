// Erzeugt das App-Symbol: eine Dartscheibe. Aufruf: node scripts/icon.mjs
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT ?? 'playwright');

const cx = 256, cy = 256, step = (2 * Math.PI) / 20;
const pt = (r, a) => `${(cx + r * Math.sin(a)).toFixed(1)} ${(cy - r * Math.cos(a)).toFixed(1)}`;
const cell = (r1, r2, i) => {
  const [a, b] = [(i - 0.5) * step, (i + 0.5) * step];
  return `M${pt(r2, a)}A${r2} ${r2} 0 0 1 ${pt(r2, b)}L${pt(r1, b)}A${r1} ${r1} 0 0 0 ${pt(r1, a)}Z`;
};
const every = (r1, r2, odd) => Array.from({ length: 10 }, (_, i) => cell(r1, r2, i * 2 + odd)).join('');
const DARK = '#2c2e2c', SISAL = '#e8d5a6', RED = '#b8402f';
const shape = [
  [DARK, every(48, 200, 0)], [SISAL, every(48, 200, 1)],
  [RED, every(118, 140, 0) + every(178, 200, 0)], ['#f3f2ed', every(118, 140, 1) + every(178, 200, 1)],
].map(([c, d]) => `<path fill="${c}" d="${d}"/>`).join('')
  + `<circle cx="256" cy="256" r="44" fill="${SISAL}"/><circle cx="256" cy="256" r="22" fill="${RED}"/>`;
const svg = (rx, scale) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="${rx}" fill="#0d0e0d"/><g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${shape}</g></svg>`;

writeFileSync('public/icons/icon.svg', svg(112, 1.02));
const browser = await chromium.launch();
for (const [name, size, rx, scale] of [['icon-192', 192, 112, 1.02], ['icon-512', 512, 112, 1.02], ['icon-maskable-512', 512, 0, 0.8], ['apple-touch-icon', 180, 0, 1.02]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg(rx, scale)}`);
  await page.screenshot({ path: `public/icons/${name}.png`, omitBackground: true });
}
await browser.close();

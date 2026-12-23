import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const iconsDir = path.join(root, 'public', 'icons');
const publicDir = path.join(root, 'public');

/**
 * Marca original da Vigília: uma chama suspensa no arco de uma torre de vigia.
 * O mesmo desenho alimenta o favicon, o ícone PWA e o símbolo usado na interface.
 */
function emblemSvg({ maskable = false } = {}) {
  const backdrop = maskable
    ? '<rect width="512" height="512" fill="url(#bg)"/>'
    : '<rect width="512" height="512" rx="112" fill="url(#bg)"/>';
  const group = maskable ? '<g transform="translate(30.72 30.72) scale(0.88)">' : '<g>';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="Vigília">
  <defs>
    <radialGradient id="bg" cx="50%" cy="34%" r="78%">
      <stop offset="0" stop-color="#16263d"/>
      <stop offset="0.55" stop-color="#0a111e"/>
      <stop offset="1" stop-color="#05080e"/>
    </radialGradient>
    <linearGradient id="brass" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f2dba4"/>
      <stop offset="0.5" stop-color="#d2ad68"/>
      <stop offset="1" stop-color="#98713a"/>
    </linearGradient>
    <linearGradient id="flame" x1="0.5" y1="0" x2="0.5" y2="1">
      <stop offset="0" stop-color="#fbe7b4"/>
      <stop offset="0.48" stop-color="#e9b765"/>
      <stop offset="1" stop-color="#bf5d3c"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="#e6b86a" stop-opacity="0.4"/>
      <stop offset="1" stop-color="#e6b86a" stop-opacity="0"/>
    </radialGradient>
  </defs>
  ${backdrop}
  ${group}
    <circle cx="256" cy="256" r="204" fill="url(#glow)"/>
    <circle cx="256" cy="256" r="188" fill="none" stroke="url(#brass)" stroke-opacity="0.55" stroke-width="3"/>
    <path d="M196 366V248c0-38 26-68 60-68s60 30 60 68v118" fill="none" stroke="url(#brass)" stroke-width="10" stroke-linecap="round"/>
    <path d="M174 366h164" stroke="url(#brass)" stroke-width="10" stroke-linecap="round"/>
    <path d="M214 366v-28h84v28" fill="none" stroke="#d2ad68" stroke-opacity="0.34" stroke-width="4"/>
    <path d="M256 190c-4 34-40 52-36 92 3 30 21 48 36 52 15-4 33-22 36-52 4-40-32-58-36-92Z" fill="url(#flame)"/>
    <path d="M256 270c2 14 10 22 8 36-2 10-6 15-8 17-2-2-6-7-8-17-2-14 6-22 8-36Z" fill="#fff3d2" fill-opacity="0.72"/>
    <circle cx="256" cy="154" r="7" fill="#f2dba4"/>
    <path d="M256 132v10M256 166v10M234 154h10M268 154h10" stroke="#e6c98a" stroke-width="4" stroke-linecap="round" opacity="0.8"/>
  </g>
</svg>`;
}

function faviconSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs>
    <radialGradient id="bg" cx="50%" cy="34%" r="78%">
      <stop offset="0" stop-color="#16263d"/>
      <stop offset="0.6" stop-color="#0a111e"/>
      <stop offset="1" stop-color="#05080e"/>
    </radialGradient>
    <linearGradient id="brass" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f2dba4"/>
      <stop offset="1" stop-color="#a47b41"/>
    </linearGradient>
    <linearGradient id="flame" x1="0.5" y1="0" x2="0.5" y2="1">
      <stop offset="0" stop-color="#fbe7b4"/>
      <stop offset="0.5" stop-color="#e9b765"/>
      <stop offset="1" stop-color="#bf5d3c"/>
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="14" fill="url(#bg)"/>
  <path d="M20 47V31c0-7.5 5-13.5 12-13.5S44 23.5 44 31v16" fill="none" stroke="url(#brass)" stroke-width="2.8" stroke-linecap="round"/>
  <path d="M16 47h32" stroke="url(#brass)" stroke-width="2.8" stroke-linecap="round"/>
  <path d="M32 20c-1 7-8 11-7 19 .6 6 4.4 9.6 7 10.4 2.6-.8 6.4-4.4 7-10.4 1-8-6-12-7-19Z" fill="url(#flame)"/>
  <circle cx="32" cy="13.5" r="1.6" fill="#f2dba4"/>
</svg>`;
}

async function main() {
  await mkdir(iconsDir, { recursive: true });

  const standard = Buffer.from(emblemSvg());
  const maskable = Buffer.from(emblemSvg({ maskable: true }));

  await sharp(standard).resize(192, 192).png().toFile(path.join(iconsDir, 'icon-192.png'));
  await sharp(standard).resize(512, 512).png().toFile(path.join(iconsDir, 'icon-512.png'));
  await sharp(standard).resize(180, 180).png().toFile(path.join(iconsDir, 'apple-touch-icon.png'));
  await sharp(maskable).resize(512, 512).png().toFile(path.join(iconsDir, 'icon-maskable-512.png'));
  await writeFile(path.join(publicDir, 'favicon.svg'), faviconSvg(), 'utf8');

  console.log('Ícones PWA e favicon gerados em public/.');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

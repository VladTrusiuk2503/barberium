import sharp from 'sharp';
import toIco from 'to-ico';
import { writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const publicDir = join(__dirname, '..', 'public');

const sourceLogo = process.argv[2]
  ?? 'C:/Users/VladT/.cursor/projects/d-BarberSaaSProject/assets/c__Users_VladT_AppData_Roaming_Cursor_User_workspaceStorage_35c040e9607ee4cb85b48b2ed2a5091c_images_Generated_image-6d3991ad-16cf-47e1-b4d8-7f0029fa9863.png';

const trimmed = await sharp(sourceLogo)
  .trim({ threshold: 12 })
  .png()
  .toBuffer();

const trimmedMeta = await sharp(trimmed).metadata();
const iconSize = trimmedMeta.height;
const iconCropWidth = Math.min(iconSize, trimmedMeta.width);

const iconBuffer = await sharp(trimmed)
  .extract({ left: 0, top: 0, width: iconCropWidth, height: iconSize })
  .resize(iconSize, iconSize, { fit: 'cover', position: 'left' })
  .png()
  .toBuffer();

const fullLogoBuffer = await sharp(trimmed)
  .resize({ height: 128, withoutEnlargement: false })
  .png()
  .toBuffer();

const fullLogoLargeBuffer = await sharp(trimmed)
  .resize({ height: 256, withoutEnlargement: false })
  .png()
  .toBuffer();

const faviconSvg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" role="img" aria-label="Barberium">
  <defs>
    <linearGradient id="pole" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#2e93ff"/>
      <stop offset="50%" stop-color="#ffffff"/>
      <stop offset="100%" stop-color="#2e93ff"/>
    </linearGradient>
  </defs>
  <rect width="120" height="120" rx="22" fill="#050f1e"/>
  <rect x="0" y="0" width="20" height="120" rx="6" fill="url(#pole)"/>
  <text x="68" y="78" font-family="Inter, system-ui, -apple-system, sans-serif" font-size="56" font-weight="700" fill="#ffffff" text-anchor="middle">B</text>
</svg>`;

async function writeIcon(name, size) {
  await sharp(iconBuffer)
    .resize(size, size)
    .png()
    .toFile(join(publicDir, name));
}

await sharp(fullLogoBuffer).toFile(join(publicDir, 'barberiumlogo.png'));
await sharp(fullLogoLargeBuffer).toFile(join(publicDir, 'full_logo_barberium.png'));

writeFileSync(join(publicDir, 'favicon.svg'), faviconSvg);

await writeIcon('favicon-96x96.png', 96);
await writeIcon('apple-touch-icon.png', 180);
await writeIcon('web-app-manifest-192x192.png', 192);
await writeIcon('web-app-manifest-512x512.png', 512);

const icoSizes = [16, 32, 48];
const icoBuffers = await Promise.all(
  icoSizes.map((size) => sharp(iconBuffer).resize(size, size).png().toBuffer()),
);
writeFileSync(join(publicDir, 'favicon.ico'), await toIco(icoBuffers));

console.log('Brand assets generated:');
console.log(`  Full logo: ${trimmedMeta.width}x${trimmedMeta.height} -> barberiumlogo.png, full_logo_barberium.png`);
console.log(`  Icon crop: ${iconSize}x${iconSize}`);
console.log('  Favicons: favicon.svg, favicon-96x96.png, favicon.ico, apple-touch-icon.png, web-app-manifest-*.png');

/**
 * Rasterize proof SVGs to PNG for marketing pages.
 * Run: node scripts/generate-proof-pngs.mjs
 */
import { readFile, writeFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const proofDir = join(__dirname, '..', 'client', 'public', 'proof');

const files = [
  'pricing-plan.svg',
  'export-data.svg',
  'booking-live.svg',
  'setup-services.svg',
  'setup-masters.svg',
  'import-appointments.svg',
  'email-reminders.svg',
  'noshow-stripe.svg',
  'qr-login.svg',
];

async function main() {
  const clientRoot = join(__dirname, '..', 'client');
  process.chdir(clientRoot);
  const { default: sharp } = await import('sharp');

  for (const svgName of files) {
    const svgPath = join(proofDir, svgName);
    const pngName = svgName.replace(/\.svg$/, '.png');
    const pngPath = join(proofDir, pngName);
    try {
      const svg = await readFile(svgPath);
      const png = await sharp(svg, { density: 144 })
        .resize({ width: 640 })
        .png({ compressionLevel: 9 })
        .toBuffer();
      await writeFile(pngPath, png);
      console.log('OK', pngName);
    } catch (err) {
      console.warn('SKIP', svgName, err.message);
    }
  }
}

main();

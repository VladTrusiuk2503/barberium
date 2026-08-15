const sharp = require('sharp');
const path = require('path');
const fs = require('fs');

async function loadRgba(imgPath) {
  return sharp(imgPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
}

function isBackground(r, g, b, a) {
  return a < 16 || (r > 245 && g > 245 && b > 245);
}

function analyzeLogo(data, width, height, channels) {
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  let sumX = 0;
  let sumY = 0;
  let count = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * channels;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      if (!isBackground(r, g, b, a)) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
        sumX += x;
        sumY += y;
        count++;
      }
    }
  }

  if (!count) throw new Error('No logo pixels found');

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
    centroidX: sumX / count,
    centroidY: sumY / count,
    count,
  };
}

async function extractLogo(source) {
  const { data, info } = await loadRgba(source);
  const { width, height, channels } = info;
  const box = analyzeLogo(data, width, height, channels);

  // Crop tightly, then make white transparent
  const cropped = Buffer.alloc(box.width * box.height * 4);
  for (let y = 0; y < box.height; y++) {
    for (let x = 0; x < box.width; x++) {
      const sx = box.minX + x;
      const sy = box.minY + y;
      const si = (sy * width + sx) * channels;
      const di = (y * box.width + x) * 4;
      const r = data[si];
      const g = data[si + 1];
      const b = data[si + 2];
      const a = data[si + 3];
      if (isBackground(r, g, b, a)) {
        cropped[di] = 0;
        cropped[di + 1] = 0;
        cropped[di + 2] = 0;
        cropped[di + 3] = 0;
      } else {
        cropped[di] = r;
        cropped[di + 1] = g;
        cropped[di + 2] = b;
        cropped[di + 3] = a;
      }
    }
  }

  const png = await sharp(cropped, {
    raw: { width: box.width, height: box.height, channels: 4 },
  })
    .png()
    .toBuffer();

  // Centroid relative to cropped logo
  const centroidInCrop = {
    x: box.centroidX - box.minX,
    y: box.centroidY - box.minY,
  };

  return { png, box, centroidInCrop };
}

async function makeIcon({ logoPng, box, centroidInCrop, outPath, size, bg, contentScale }) {
  const maxDim = Math.max(box.width, box.height);
  const target = Math.round(size * contentScale);
  const scale = target / maxDim;
  const logoW = Math.round(box.width * scale);
  const logoH = Math.round(box.height * scale);

  // Place so the visual centroid lands on the canvas center
  const centroidX = centroidInCrop.x * scale;
  const centroidY = centroidInCrop.y * scale;
  let left = Math.round(size / 2 - centroidX);
  let top = Math.round(size / 2 - centroidY);

  // Keep a little margin so nothing clips the canvas
  const margin = Math.round(size * 0.06);
  left = Math.min(Math.max(left, margin - Math.round(logoW * 0.05)), size - logoW - margin + Math.round(logoW * 0.05));
  top = Math.min(Math.max(top, margin - Math.round(logoH * 0.05)), size - logoH - margin + Math.round(logoH * 0.05));

  // Prefer true centroid placement when it fits with safe padding
  const idealLeft = Math.round(size / 2 - centroidX);
  const idealTop = Math.round(size / 2 - centroidY);
  const fits =
    idealLeft >= margin * 0.5 &&
    idealTop >= margin * 0.5 &&
    idealLeft + logoW <= size - margin * 0.5 &&
    idealTop + logoH <= size - margin * 0.5;
  if (fits) {
    left = idealLeft;
    top = idealTop;
  }

  const resized = await sharp(logoPng)
    .resize(logoW, logoH, { fit: 'fill' })
    .png()
    .toBuffer();

  await sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: bg,
    },
  })
    .composite([{ input: resized, left, top }])
    .png()
    .toFile(outPath);

  console.log(
    `Wrote ${path.basename(outPath)} (${size}x${size}, logo ${logoW}x${logoH} at ${left},${top}; centroid→${Math.round(size / 2)},${Math.round(size / 2)})`
  );
}

(async () => {
  const root = path.join(__dirname, '..');
  const source =
    fs.existsSync(path.join(root, 'Barberium Icon 5b - transparent.png'))
      ? path.join(root, 'Barberium Icon 5b - transparent.png')
      : path.join(root, 'Barberium Icon 5b - 2048 white bg.png');
  const publicDir = path.join(root, 'public');
  const white = { r: 255, g: 255, b: 255, alpha: 1 };

  const { png: logoPng, box, centroidInCrop } = await extractLogo(source);
  console.log('Source content box:', box);
  console.log('Centroid in crop:', centroidInCrop);
  console.log(
    'Box center vs centroid delta:',
    {
      dx: centroidInCrop.x - box.width / 2,
      dy: centroidInCrop.y - box.height / 2,
    }
  );

  const common = { logoPng, box, centroidInCrop };

  await makeIcon({
    ...common,
    outPath: path.join(publicDir, 'web-app-manifest-512x512.png'),
    size: 512,
    bg: white,
    contentScale: 0.68,
  });
  await makeIcon({
    ...common,
    outPath: path.join(publicDir, 'web-app-manifest-192x192.png'),
    size: 192,
    bg: white,
    contentScale: 0.68,
  });
  await makeIcon({
    ...common,
    outPath: path.join(publicDir, 'apple-touch-icon.png'),
    size: 180,
    bg: white,
    contentScale: 0.74,
  });
  await makeIcon({
    ...common,
    outPath: path.join(publicDir, 'favicon-96x96.png'),
    size: 96,
    bg: white,
    contentScale: 0.74,
  });
  await makeIcon({
    ...common,
    outPath: path.join(publicDir, 'loading-icon.png'),
    size: 512,
    bg: white,
    contentScale: 0.74,
  });

  // favicon.svg from 512 white icon
  const svgSrc = await fs.promises.readFile(
    path.join(publicDir, 'web-app-manifest-512x512.png')
  );
  const b64 = svgSrc.toString('base64');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><image width="512" height="512" href="data:image/png;base64,${b64}"/></svg>\n`;
  fs.writeFileSync(path.join(publicDir, 'favicon.svg'), svg);

  // favicon.ico from 32x32
  await makeIcon({
    ...common,
    outPath: path.join(publicDir, 'favicon-32-temp.png'),
    size: 32,
    bg: white,
    contentScale: 0.74,
  });
  await sharp(path.join(publicDir, 'favicon-32-temp.png')).toFile(
    path.join(publicDir, 'favicon.ico')
  );
  fs.unlinkSync(path.join(publicDir, 'favicon-32-temp.png'));

  console.log('Done');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

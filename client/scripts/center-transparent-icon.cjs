const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const src =
  'C:/Users/VladT/.cursor/projects/d-BarberSaaSProject/assets/c__Users_VladT_AppData_Roaming_Cursor_User_workspaceStorage_35c040e9607ee4cb85b48b2ed2a5091c_images_Barberium_Icon_5b_-_transparent-d8eac563-ad9f-49a4-ba47-d4ddc4e5e1eb.png';

function isLogo(r, g, b, a) {
  return a >= 16 && !(r < 20 && g < 20 && b < 20);
}

async function extract(source) {
  const { data, info } = await sharp(source)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  let sumX = 0;
  let sumY = 0;
  let n = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * channels;
      if (!isLogo(data[i], data[i + 1], data[i + 2], data[i + 3])) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      sumX += x;
      sumY += y;
      n++;
    }
  }

  const box = {
    minX,
    minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
    centroidX: sumX / n - minX,
    centroidY: sumY / n - minY,
  };

  const cropped = Buffer.alloc(box.width * box.height * 4);
  for (let y = 0; y < box.height; y++) {
    for (let x = 0; x < box.width; x++) {
      const si = ((minY + y) * width + (minX + x)) * channels;
      const di = (y * box.width + x) * 4;
      if (isLogo(data[si], data[si + 1], data[si + 2], data[si + 3])) {
        cropped[di] = data[si];
        cropped[di + 1] = data[si + 1];
        cropped[di + 2] = data[si + 2];
        cropped[di + 3] = data[si + 3];
      }
    }
  }

  const png = await sharp(cropped, {
    raw: { width: box.width, height: box.height, channels: 4 },
  })
    .png()
    .toBuffer();

  return { png, box };
}

async function makeIcon({ logoPng, box, outPath, size, bg, contentScale }) {
  const maxDim = Math.max(box.width, box.height);
  const target = Math.round(size * contentScale);
  const scale = target / maxDim;
  const logoW = Math.round(box.width * scale);
  const logoH = Math.round(box.height * scale);
  const left = Math.round(size / 2 - box.centroidX * scale);
  const top = Math.round(size / 2 - box.centroidY * scale);
  const resized = await sharp(logoPng)
    .resize(logoW, logoH, { fit: 'fill' })
    .png()
    .toBuffer();

  await sharp({
    create: { width: size, height: size, channels: 4, background: bg },
  })
    .composite([{ input: resized, left, top }])
    .png()
    .toFile(outPath);

  console.log('Wrote', path.basename(outPath), { logoW, logoH, left, top });
}

(async () => {
  const root = path.join(__dirname, '..');
  const publicDir = path.join(root, 'public');
  const outTransparent = path.join(root, 'Barberium Icon 5b - transparent.png');
  const { png, box } = await extract(src);
  console.log('box', box);

  await makeIcon({
    logoPng: png,
    box,
    outPath: outTransparent,
    size: 1024,
    bg: { r: 0, g: 0, b: 0, alpha: 0 },
    contentScale: 0.72,
  });

  const white = { r: 255, g: 255, b: 255, alpha: 1 };
  const common = { logoPng: png, box };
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

  const svgSrc = await fs.promises.readFile(
    path.join(publicDir, 'web-app-manifest-512x512.png')
  );
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">' +
    '<image width="512" height="512" href="data:image/png;base64,' +
    svgSrc.toString('base64') +
    '"/></svg>\n';
  fs.writeFileSync(path.join(publicDir, 'favicon.svg'), svg);

  const { data, info } = await sharp(outTransparent)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let sumX = 0;
  let sumY = 0;
  let n = 0;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const i = (y * info.width + x) * info.channels;
      if (isLogo(data[i], data[i + 1], data[i + 2], data[i + 3])) {
        sumX += x;
        sumY += y;
        n++;
      }
    }
  }
  console.log('centered transparent centroid', [sumX / n, sumY / n], 'target', [
    info.width / 2,
    info.height / 2,
  ]);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, '../dist');
const require = createRequire(import.meta.url);
const { version } = require('../package.json');

const spaIndexPath = path.join(distDir, 'index.html');
const appIndexPath = path.join(distDir, 'app.html');
const homeIndexPath = path.join(distDir, 'home/index.html');

const SPA_SHELL_ROUTES = [
  'login',
  'onboarding',
  'forgot-password',
  'reset-password',
  'email-preferences',
  'schedule',
  'settings',
  'finance',
  'clients',
  'masters',
  'services',
  'locations',
  'reports',
  'discounts',
  'notifications',
  'superadmin',
  'holidays',
  'stripe-settings',
  'export',
  'import',
  'embed-widget',
  'online-booking-page',
  'masters-qr',
  'master',
  'notifications/optout',
];

// Nested CRM paths must have their own index.html on the CDN. A hard reload
// (PWA Update) requests the full URL from the host; without a shell, Render
// serves the marketing 404 page. Dynamic :id segments still need SW
// navigateFallback / Dashboard rewrites.
const NESTED_SPA_SHELL_ROUTES = [
  'master/login',
  'master/dashboard',
  'master/schedule',
  'settings/manage-locations',
  'settings/create-location',
  'clients/new',
  'masters/new',
  'services/new',
  'locations/new',
  'discounts/new',
];

function copySpaShellToRoute(route) {
  const targetDir = path.join(distDir, route);
  fs.mkdirSync(targetDir, { recursive: true });
  fs.copyFileSync(appIndexPath, path.join(targetDir, 'index.html'));
}

async function fetchStaticSpaPaths() {
  const apiUrl = process.env.VITE_API_URL || process.env.API_URL || 'https://api.barberium.app';
  const response = await fetch(`${apiUrl}/api/BookingPage/static-spa-paths`, {
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  return response.json();
}

async function generateDynamicSpaShells() {
  try {
    const {
      businessSlugs = [],
      bookingPaths = [],
      bookingSlugs = [],
      qrIdentifiers = [],
    } = await fetchStaticSpaPaths();
    let generated = 0;

    for (const businessSlug of businessSlugs) {
      if (!businessSlug || typeof businessSlug !== 'string') continue;
      copySpaShellToRoute(`online-booking/${businessSlug}`);
      copySpaShellToRoute(`booking-widget/${businessSlug}`);
      generated += 2;
    }

    for (const path of bookingPaths) {
      const businessSlug = path?.businessSlug;
      const locationSlug = path?.locationSlug;
      if (!businessSlug || !locationSlug) continue;
      copySpaShellToRoute(`online-booking/${businessSlug}/${locationSlug}`);
      copySpaShellToRoute(`booking-widget/${businessSlug}/${locationSlug}`);
      generated += 2;
    }

    for (const slug of bookingSlugs) {
      if (!slug || typeof slug !== 'string') continue;
      copySpaShellToRoute(`online-booking/${slug}`);
      copySpaShellToRoute(`booking-widget/${slug}`);
      generated += 2;
    }

    for (const identifier of qrIdentifiers) {
      if (!identifier || typeof identifier !== 'string') continue;
      copySpaShellToRoute(`qr-login/${identifier}`);
      generated += 1;
    }

    console.log(
      `prepare-static-root: generated ${generated} dynamic SPA shells ` +
        `(${businessSlugs.length} business, ${bookingPaths.length} location paths, ${bookingSlugs.length} legacy slugs, ${qrIdentifiers.length} QR)`
    );
  } catch (error) {
    console.warn(
      `prepare-static-root: skipped dynamic SPA shells (${error.message}). ` +
        'Configure Render rewrites from render.yaml or redeploy after the API endpoint is live.'
    );
  }
}

if (!fs.existsSync(spaIndexPath)) {
  console.error('prepare-static-root: dist/index.html not found. Run vite build first.');
  process.exit(1);
}

if (!fs.existsSync(homeIndexPath)) {
  console.error('prepare-static-root: dist/home/index.html not found.');
  process.exit(1);
}

fs.renameSync(spaIndexPath, appIndexPath);
fs.copyFileSync(homeIndexPath, spaIndexPath);
const notFoundSource = path.join(distDir, '404/index.html');
const notFoundTarget = path.join(distDir, '404.html');
if (fs.existsSync(notFoundSource)) {
  fs.copyFileSync(notFoundSource, notFoundTarget);
} else {
  fs.copyFileSync(appIndexPath, notFoundTarget);
}

function patchServiceWorkerPrecache() {
  const swPath = path.join(distDir, 'sw.js');
  if (!fs.existsSync(swPath)) {
    console.warn('prepare-static-root: sw.js not found, skipping precache patch');
    return;
  }

  let sw = fs.readFileSync(swPath, 'utf8');
  const spaIndexMatch = sw.match(/\{url:"index\.html",revision:"([^"]+)"\}/);
  if (!spaIndexMatch) {
    console.warn('prepare-static-root: index.html not found in sw.js precache');
    return;
  }

  const spaRevision = spaIndexMatch[1];
  sw = sw.replace(
    `{url:"index.html",revision:"${spaRevision}"}`,
    `{url:"app.html",revision:"${spaRevision}"}`
  );

  const homeMatch = sw.match(/\{url:"home\/index\.html",revision:"([^"]+)"\}/);
  if (homeMatch) {
    const homeRevision = homeMatch[1];
    sw = sw.replace(
      `{url:"app.html",revision:"${spaRevision}"}`,
      `{url:"app.html",revision:"${spaRevision}"},{url:"index.html",revision:"${homeRevision}"}`
    );
  }

  fs.writeFileSync(swPath, sw, 'utf8');
  console.log('prepare-static-root: patched sw.js precache (index.html -> app.html)');
}

patchServiceWorkerPrecache();

const staticRoutes = [...SPA_SHELL_ROUTES, ...NESTED_SPA_SHELL_ROUTES];
for (const route of staticRoutes) {
  copySpaShellToRoute(route);
}

await generateDynamicSpaShells();

function readBuildId() {
  const buildIdPath = path.join(__dirname, '../.build-id');
  if (fs.existsSync(buildIdPath)) {
    return fs.readFileSync(buildIdPath, 'utf8').trim();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

const buildId = readBuildId();
const versionJsonPath = path.join(distDir, 'version.json');
fs.writeFileSync(
  versionJsonPath,
  JSON.stringify({ version, buildId }, null, 2) + '\n',
  'utf8'
);

const headersPath = path.join(distDir, '_headers');
const cacheControl = '  Cache-Control: no-cache, no-store, must-revalidate';
fs.writeFileSync(
  headersPath,
  [
    '/sw.js',
    cacheControl,
    '',
    '/workbox-*.js',
    cacheControl,
    '',
    '/app.html',
    cacheControl,
    '',
    '/version.json',
    cacheControl,
    '',
  ].join('\n'),
  'utf8'
);

console.log(
  `prepare-static-root: root is static home; SPA shell at /app.html, ` +
    `${staticRoutes.length} route folders, version.json (buildId=${buildId}), _headers, and 404.html fallback`
);

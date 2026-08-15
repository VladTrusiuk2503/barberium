import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  OG_IMAGE,
  SITE_ORIGIN,
  STATIC_SEO_PAGES,
  SITEMAP_PATHS,
  TWITTER_SITE,
} from './static-seo-config.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(__dirname, '../public');

const SEO_START = '<!-- barberium-seo:start -->';
const SEO_END = '<!-- barberium-seo:end -->';

const FAVICON_VERSION = '4';
const FAVICON_LINKS = [
  `<link rel="icon" type="image/svg+xml" href="/favicon.svg?v=${FAVICON_VERSION}">`,
  `<link rel="icon" type="image/png" sizes="96x96" href="/favicon-96x96.png?v=${FAVICON_VERSION}">`,
  `<link rel="shortcut icon" href="/favicon.ico?v=${FAVICON_VERSION}">`,
  `<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v=${FAVICON_VERSION}">`,
  `<link rel="manifest" href="/site.webmanifest?v=${FAVICON_VERSION}">`,
].join('\n');

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeJsonLd(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

/**
 * @param {import('./static-seo-config.mjs').STATIC_SEO_PAGES[string]} seo
 */
export function buildSeoHeadBlock(seo) {
  const canonical = `${SITE_ORIGIN}${seo.path}`;
  const ogTitle = seo.ogTitle || seo.title;
  const ogDescription = seo.ogDescription || seo.description;
  const robots = seo.robots || 'index,follow';
  const canonicalTag =
    seo.canonical === false ? '' : `<link rel="canonical" href="${canonical}">`;

  const jsonLdScripts = (seo.jsonLd || [])
    .map(
      (ld) =>
        `<script type="application/ld+json">${escapeJsonLd(ld)}</script>`
    )
    .join('\n');

  return [
    SEO_START,
    `<title>${escapeHtml(seo.title)}</title>`,
    `<meta name="description" content="${escapeHtml(seo.description)}">`,
    `<meta name="robots" content="${robots}">`,
    FAVICON_LINKS,
    canonicalTag,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="Barberium">`,
    `<meta property="og:title" content="${escapeHtml(ogTitle)}">`,
    `<meta property="og:description" content="${escapeHtml(ogDescription)}">`,
    `<meta property="og:url" content="${canonical}">`,
    `<meta property="og:image" content="${OG_IMAGE}">`,
    `<meta property="og:locale" content="en_US">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:site" content="${TWITTER_SITE}">`,
    `<meta name="twitter:title" content="${escapeHtml(ogTitle)}">`,
    `<meta name="twitter:description" content="${escapeHtml(ogDescription)}">`,
    `<meta name="twitter:image" content="${OG_IMAGE}">`,
    jsonLdScripts,
    SEO_END,
  ]
    .filter(Boolean)
    .join('\n');
}

function stripSeoBlock(html) {
  const re = new RegExp(
    `${SEO_START.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s\\S]*?${SEO_END.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\n?`,
    'g'
  );
  return html.replace(re, '');
}

function injectIntoHtmlHead(html, seoBlock) {
  let next = stripSeoBlock(html);
  next = next.replace(/<title>[^<]*<\/title>\s*/gi, '');
  next = next.replace(/<meta\s+name="description"[^>]*>\s*/gi, '');

  const viewport = /<meta\s+name="viewport"[^>]*>\s*/i;
  if (viewport.test(next)) {
    return next.replace(viewport, (m) => `${m}${seoBlock}\n`);
  }

  const charset = /<meta\s+charset="[^"]*"[^>]*>\s*/i;
  if (charset.test(next)) {
    return next.replace(charset, (m) => `${m}${seoBlock}\n`);
  }

  return next.replace(/<head([^>]*)>/i, `<head$1>\n${seoBlock}\n`);
}

function extractBundlerTemplate(html) {
  const openTag = '<script type="__bundler/template">';
  const start = html.indexOf(openTag);
  if (start === -1) return null;
  const contentStart = start + openTag.length;
  const end = html.indexOf('</script>', contentStart);
  if (end === -1) return null;
  return {
    raw: html.slice(contentStart, end).trim(),
    replaceRange: [start, end + '</script>'.length],
  };
}

function injectIntoBundlerTemplate(template, seoBlock) {
  let next = stripSeoBlock(template);
  next = next.replace(/<title>[^<]*<\/title>\s*/i, '');

  const viewport =
    /<meta name="viewport" content="width=device-width, initial-scale=1">/i;
  if (viewport.test(next)) {
    return next.replace(viewport, (m) => `${m}\n${seoBlock}`);
  }

  const headOpen = /<head[^>]*>/i;
  if (headOpen.test(next)) {
    return next.replace(headOpen, (m) => `${m}\n${seoBlock}`);
  }

  return next;
}

function patchFile(relativePath, seo) {
  const filePath = path.join(publicDir, relativePath);
  if (!fs.existsSync(filePath)) {
    console.warn(`inject-static-seo: skip missing ${relativePath}`);
    return;
  }

  const seoBlock = buildSeoHeadBlock(seo);
  let html = fs.readFileSync(filePath, 'utf8');
  const isBundler = html.includes('type="__bundler/template"');

  if (isBundler) {
    html = injectIntoHtmlHead(html, seoBlock);
    const templateInfo = extractBundlerTemplate(html);
    if (templateInfo) {
      const template = JSON.parse(templateInfo.raw);
      const patchedTemplate = injectIntoBundlerTemplate(template, seoBlock);
      const serialized = JSON.stringify(patchedTemplate).replace(/<\//g, '<\\/');
      const newScript = `<script type="__bundler/template">${serialized}</script>`;
      html = `${html.slice(0, templateInfo.replaceRange[0])}${newScript}${html.slice(templateInfo.replaceRange[1])}`;
    }
  } else {
    html = injectIntoHtmlHead(html, seoBlock);
    if (!/lang="/i.test(html)) {
      html = html.replace(/<html/i, '<html lang="en"');
    }
  }

  fs.writeFileSync(filePath, html, 'utf8');
  console.log(`inject-static-seo: ${relativePath} → ${seo.path}`);
}

function writeRobotsTxt() {
  const content = `User-agent: *
Allow: /

Disallow: /login
Disallow: /onboarding
Disallow: /forgot-password
Disallow: /reset-password
Disallow: /email-preferences
Disallow: /schedule
Disallow: /settings
Disallow: /finance
Disallow: /clients
Disallow: /masters
Disallow: /services
Disallow: /locations
Disallow: /reports
Disallow: /discounts
Disallow: /notifications
Disallow: /superadmin
Disallow: /holidays
Disallow: /stripe-settings
Disallow: /export
Disallow: /embed-widget
Disallow: /masters-qr
Disallow: /master
Disallow: /app.html
Disallow: /api/
Disallow: /online-booking/
Disallow: /booking-widget/
Disallow: /qr-login/
Disallow: /demo/

Sitemap: ${SITE_ORIGIN}/sitemap.xml
`;
  fs.writeFileSync(path.join(publicDir, 'robots.txt'), content, 'utf8');
  console.log('inject-static-seo: wrote robots.txt');
}

function writeSitemapXml() {
  const today = new Date().toISOString().slice(0, 10);
  const urls = SITEMAP_PATHS.map((pagePath) => {
    const priority = pagePath === '/' ? '1.0' : pagePath.startsWith('/features') || pagePath === '/pricing' ? '0.8' : '0.7';
  const changefreq = pagePath === '/' ? 'weekly' : 'monthly';
    return `  <url>
    <loc>${SITE_ORIGIN}${pagePath}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`;
  });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`;
  fs.writeFileSync(path.join(publicDir, 'sitemap.xml'), xml, 'utf8');
  console.log(`inject-static-seo: wrote sitemap.xml (${urls.length} URLs)`);
}

for (const [relativePath, seo] of Object.entries(STATIC_SEO_PAGES)) {
  patchFile(relativePath, seo);
}

writeRobotsTxt();
writeSitemapXml();

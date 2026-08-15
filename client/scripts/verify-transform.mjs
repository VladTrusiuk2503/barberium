import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const publicDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');

function extractTemplate(html) {
  const openTag = '<script type="__bundler/template">';
  const start = html.indexOf(openTag);
  if (start === -1) return null;
  const contentStart = start + openTag.length;
  const end = html.indexOf('</script>', contentStart);
  return JSON.parse(html.slice(contentStart, end).trim());
}

function sectionOrder(tpl) {
  const order = [];
  const re = /data-screen-label="([^"]+)"/g;
  let m;
  while ((m = re.exec(tpl))) order.push(m[1]);
  // find media section position relative to labels
  return order;
}

function mediaPos(tpl) {
  // index (char) of media section vs hero/body/cta
  const media = tpl.indexOf('data-barberium-media="1"');
  const hero = tpl.search(/data-screen-label="Hero"/);
  const cta = tpl.search(/data-screen-label="CTA"/);
  const footer = tpl.search(/<footer[\s>]/);
  return { media, hero, cta, footer };
}

function check(rel) {
  const html = fs.readFileSync(path.join(publicDir, rel), 'utf8');
  const tpl = extractTemplate(html);
  const pos = mediaPos(tpl);
  return {
    rel,
    sizeKB: Math.round(html.length / 1024),
    stickyHeader: html.includes('.site-header{position:fixed!important;}'),
    mobileCtaCorner: html.includes('.nav-cta{align-self:stretch!important'),
    uncropped: html.includes('object-fit:contain!important'),
    noWhiteFooterBar: !tpl.includes('class="footer-bottom-bar"'),
    footerRowInside: tpl.includes('data-barberium-footer-bottom="1"'),
    noRightsReserved: !tpl.includes('All rights reserved'),
    hasMedia: pos.media >= 0,
    mediaAfterHero: pos.media > pos.hero,
    mediaBeforeCta: pos.cta < 0 ? 'noCTA' : pos.media < pos.cta,
    ctaBeforeFooter: pos.cta < 0 ? 'noCTA' : pos.cta < pos.footer,
    order: sectionOrder(tpl).join('>'),
  };
}

for (const p of [
  'home/index.html',
  'instruction/index.html',
  'features/scheduling/index.html',
  'features/clients/index.html',
]) {
  console.log(JSON.stringify(check(p), null, 1));
}

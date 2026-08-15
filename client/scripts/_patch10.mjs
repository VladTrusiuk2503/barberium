import fs from 'fs';
import path from 'path';

const ROOT = 'd:/BarberSaaSProject';
const PUBLIC = path.join(ROOT, 'client/public');

function readTpl(filePath) {
  const t = fs.readFileSync(filePath, 'utf8');
  const tag = '<script type="__bundler/template">';
  const s = t.indexOf(tag) + tag.length;
  const e = t.indexOf('</script>', s);
  return { t, tag, s, e, tpl: JSON.parse(t.slice(s, e)) };
}

function writeTpl(filePath, ctx, tpl) {
  const json = JSON.stringify(tpl).replace(/<\//g, '<\\/');
  fs.writeFileSync(filePath, ctx.t.slice(0, ctx.s) + json + ctx.t.slice(ctx.e), 'utf8');
}

function applyTrialReplacements(text) {
  let out = text;
  const pairs = [
    ['Yes. 30 days, full feature access, no credit card required. Longer than the 14-day trial most competitors offer.', 'Yes. 14 days, full feature access, no credit card required.'],
    ['30-day free trial', '14-day free trial'],
    ['30-day trial', '14-day trial'],
    ['30 days free', '14 days free'],
    ['30 days, full feature access', '14 days, full feature access'],
    ['After 30 days you subscribe', 'After 14 days you subscribe'],
    ['start the 30-day trial', 'start the 14-day trial'],
    ['Full access for 30 days', 'Full access for 14 days'],
    ['Start free trial — 30 days', 'Start free trial — 14 days'],
    ['New accounts receive a 30-day free trial', 'New accounts receive a 14-day free trial'],
    ['<strong>30-day free trial</strong>', '<strong>14-day free trial</strong>'],
    ['offers a <strong>30-day free trial</strong>', 'offers a <strong>14-day free trial</strong>'],
  ];
  for (const [from, to] of pairs) out = out.split(from).join(to);
  return out;
}

function walkIndexHtml(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkIndexHtml(p, acc);
    else if (e.name === 'index.html') acc.push(p);
  }
  return acc;
}

// --- instruction: remove step 4, renumber ---
const instPath = path.join(PUBLIC, 'instruction/index.html');
const inst = readTpl(instPath);
const step4 =
  `<div class="step-row">
      <div style="width:44px;height:44px;border-radius:12px;background:var(--accent);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:18px;">4</div>
      <div>
        <div style="font-weight:600;font-size:13px;color:var(--accent);text-transform:uppercase;letter-spacing:0.05em;margin-bottom:8px;">Define when you're open</div>
        <h2 style="font-weight:700;font-size:21px;color:var(--ink);margin:0 0 10px;">Set working hours</h2>
        <p style="font-size:15.5px;line-height:1.65;color:var(--text);margin:0;">Set shop hours and individual barber schedules. Add days off and holidays so clients only see real availability. Nothing kills trust faster than booking a slot that doesn't exist.</p>
      <div class="step-media" data-barberium-step-media="1"><img src="/proof/setup-masters.png" alt="Barberium setup step" loading="lazy"></div></div>
    </div>

    `;
if (!inst.tpl.includes(step4)) {
  console.error('instruction step 4 block not found');
  process.exit(1);
}
inst.tpl = inst.tpl.replace(step4, '');
inst.tpl = inst.tpl.replace('font-size:18px;">7</div>', 'font-size:18px;">6</div>');
inst.tpl = inst.tpl.replace('font-size:18px;">6</div>', 'font-size:18px;">5</div>');
inst.tpl = inst.tpl.replace('font-size:18px;">5</div>', 'font-size:18px;">4</div>');
writeTpl(instPath, inst, inst.tpl);

// --- pricing: remove api-access image ---
const pricePath = path.join(PUBLIC, 'pricing/index.html');
const price = readTpl(pricePath);
const apiBlock =
  '<div class="glow-media" style="width:100%;max-width:460px;aspect-ratio:16/10;margin-top:32px;"><img src="/proof/api-access.png" alt="Barberium" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block;"></div>';
if (!price.tpl.includes(apiBlock)) {
  console.error('pricing api-access block not found');
  process.exit(1);
}
price.tpl = price.tpl.replace(apiBlock, '');
writeTpl(pricePath, price, price.tpl);

// --- trial copy across all static pages (full file: meta + template) ---
let htmlCount = 0;
for (const file of walkIndexHtml(PUBLIC)) {
  const rel = path.relative(PUBLIC, file).replace(/\\/g, '/');
  if (rel === 'privacy/index.html') continue; // "respond within 30 days" — not trial
  const before = fs.readFileSync(file, 'utf8');
  const after = applyTrialReplacements(before);
  if (after !== before) {
    fs.writeFileSync(file, after, 'utf8');
    htmlCount++;
  }
}

console.log('OK | instruction step4 removed | pricing api-access removed | trial updated in', htmlCount, 'pages');

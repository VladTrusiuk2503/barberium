import fs from 'fs';
function tpl(path) {
  const t = fs.readFileSync(path, 'utf8');
  const tag = '<script type="__bundler/template">';
  const s = t.indexOf(tag) + tag.length;
  const e = t.indexOf('</script>', s);
  return JSON.parse(t.slice(s, e));
}

const inst = tpl('d:/BarberSaaSProject/client/public/instruction/index.html');
const wh = inst.indexOf('Set working hours');
console.log('=== INSTRUCTION working hours @', wh, '===');
console.log(inst.slice(wh - 200, wh + 1200));

const price = tpl('d:/BarberSaaSProject/client/public/pricing/index.html');
const api = price.indexOf('api-access');
console.log('\n=== PRICING api-access @', api, '===');
console.log(price.slice(api - 400, api + 600));

const home = tpl('d:/BarberSaaSProject/client/public/home/index.html');
const trials = [...home.matchAll(/30[- ]day|30 days|free trial/gi)].map(m => m[0]);
console.log('\n=== HOME trial mentions ===', [...new Set(trials)]);
const idx = home.indexOf('30 days');
if (idx >= 0) console.log(home.slice(idx-80, idx+200));

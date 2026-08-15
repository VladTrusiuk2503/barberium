import fs from 'fs';
function tpl(path) {
  const t = fs.readFileSync(path, 'utf8');
  const tag = '<script type="__bundler/template">';
  const s = t.indexOf(tag) + tag.length;
  const e = t.indexOf('</script>', s);
  return JSON.parse(t.slice(s, e));
}
const inst = tpl('d:/BarberSaaSProject/client/public/instruction/index.html');
const start = inst.indexOf('class="step-row"');
let i = start, n = 0;
while ((i = inst.indexOf('class="step-row"', i)) >= 0 && n < 12) {
  n++;
  const end = inst.indexOf('</div>\n\n    <div class="step-row">', i);
  const chunk = end > i ? inst.slice(i, end) : inst.slice(i, inst.indexOf('</section>', i));
  const h2 = chunk.match(/<h2[^>]*>([^<]+)<\/h2>/)?.[1];
  const num = chunk.match(/font-size:18px;">(\d+)<\/div>/)?.[1];
  console.log('Step', num, ':', h2);
  i += 20;
}

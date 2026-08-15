import fs from 'fs';
function patchTpl(rel, fn) {
  const filePath = `d:/BarberSaaSProject/${rel}`;
  const t = fs.readFileSync(filePath, 'utf8');
  const tag = '<script type="__bundler/template">';
  const s = t.indexOf(tag) + tag.length;
  const e = t.indexOf('</script>', s);
  let tpl = JSON.parse(t.slice(s, e));
  tpl = fn(tpl);
  const json = JSON.stringify(tpl).replace(/<\//g, '<\\/');
  fs.writeFileSync(filePath, t.slice(0, s) + json + t.slice(e), 'utf8');
}

patchTpl('client/public/alternatives/booksy/index.html', tpl =>
  tpl.replace('30 days, no credit card', '14 days, no credit card')
);
patchTpl('client/public/features/index.html', tpl =>
  tpl.replace('Try every feature free for 30 days', 'Try every feature free for 14 days')
);
console.log('patched booksy + features/index leftovers');

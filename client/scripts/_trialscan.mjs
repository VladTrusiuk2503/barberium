import fs from 'fs';
import path from 'path';

const root = 'd:/BarberSaaSProject/client/public';
function walk(dir, acc=[]) {
  for (const e of fs.readdirSync(dir, {withFileTypes:true})) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (e.name === 'index.html') acc.push(p);
  }
  return acc;
}

for (const file of walk(root)) {
  const t = fs.readFileSync(file, 'utf8');
  const m = t.match(/30[- ]day|30 days|30-day/gi);
  if (m) console.log(file.replace(/\\/g,'/').split('client/public/')[1], m.length, [...new Set(m)]);
}

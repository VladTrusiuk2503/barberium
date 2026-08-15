import fs from 'fs';
for (const f of ['client/public/alternatives/booksy/index.html','client/public/features/index.html']) {
  const t = fs.readFileSync('d:/BarberSaaSProject/'+f,'utf8');
  const i = t.indexOf('30 day');
  console.log(f, '->', t.slice(i-60, i+120));
}
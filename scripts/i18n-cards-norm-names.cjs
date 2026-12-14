// รอบรวมสุดท้าย: ชื่อ Ultimate-X, Siegwurm, Trigger Counter (รันหลัง norm2.cjs)
const fs = require('fs');
const DIR = 'apps/web/src/i18n/cards/';
const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.json'));
const data = Object.fromEntries(files.map((f) => [f, JSON.parse(fs.readFileSync(DIR + f, 'utf8'))]));
const TEXT = [
  [/\bSeek[- ]?[Ww]o(?:o)?rm\b|\bSeek-Woom\b/g, 'Siegwurm'],
  [/before the hit result takes effect/g, 'before the hit takes effect'],
  [/treated as a Guard\b/g, 'treated as Guard'],
];
const rename = new Map();
let hits = 0;
for (const j of Object.values(data)) for (const c of Object.values(j)) {
  let n = c.name;
  for (const [re, to] of TEXT) n = n.replace(re, to);
  // อัลติเมท X → Ultimate-X (มีขีดเสมอ)
  if (/อัลติเมท/.test(c.th)) n = n.replace(/\bUltimate (?=[A-Z])/g, 'Ultimate-');
  if (n !== c.name) { rename.set(c.name, n); c.name = n; hits++; }
}
const olds = [...rename.keys()].sort((a, b) => b.length - a.length);
let eff = 0;
for (const j of Object.values(data)) for (const c of Object.values(j)) {
  c.effects = (c.effects ?? []).map((t) => {
    if (!t) return t;
    let s = t;
    for (const [re, to] of TEXT) s = s.replace(re, to);
    for (const o of olds) s = s.split(o).join(rename.get(o));
    if (s !== t) eff++;
    return s;
  });
}
for (const [f, j] of Object.entries(data)) fs.writeFileSync(DIR + f, JSON.stringify(j, null, 2) + '\n');
console.log('names', hits, 'effects', eff);

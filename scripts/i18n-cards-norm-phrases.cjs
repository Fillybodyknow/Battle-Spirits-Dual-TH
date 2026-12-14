// ทำคำให้สม่ำเสมอทุกไฟล์คำแปล (มาตรฐานใน style-guide ข้อ 1b) · รันซ้ำได้
const fs = require('fs');
const DIR = 'apps/web/src/i18n/cards/';
const TEAMS = ['Shiny Heart', 'Absolute', 'Twilight Gothic', 'Pretty Animals', 'Legend Doll', 'Sacred Swords', 'Hyakka Ryouran'];
const RULES = [
  [/\b(Ultra Shield|Heavy Shield|Spirit Soul): ([A-Za-z/∞ ]+?) - /g, '$1: $2 — '],
  [/\(U Trigger: Put (?:the top 1 card|1 card from the top|the top card) (?:from|of) your opponent's deck (?:into|to) the trash\./g, "(U Trigger: Put the top card of your opponent's deck into the trash."],
  [/\bby (?:an|the) opponent's effect\b/g, 'by an opposing effect'],
  [/\bby your opponent's effect\b(?!s)/g, 'by an opposing effect'],
  [/\bby (?:your|the) opponent's effects\b/g, 'by opposing effects'],
  ...TEAMS.map((t) => [new RegExp(`\b${t} team (Spirit|Ultimate|Brave|Nexus|Magic|card)`, 'g'), `Team ${t} $1`]),
];
const count = {};
for (const f of fs.readdirSync(DIR).filter((f) => f.endsWith('.json'))) {
  const raw = fs.readFileSync(DIR + f, 'utf8');
  const j = JSON.parse(raw);
  for (const c of Object.values(j)) {
    c.effects = (c.effects ?? []).map((t) => {
      if (!t) return t;
      let s = t;
      RULES.forEach(([re, to], i) => { const n = s.replace(re, to); if (n !== s) count[i] = (count[i] ?? 0) + 1; s = n; });
      return s;
    });
  }
  const out = JSON.stringify(j, null, 2) + '\n';
  if (out !== raw) fs.writeFileSync(DIR + f, out);
}
console.log('rule hits', JSON.stringify(count));

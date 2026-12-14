#!/usr/bin/env node
/**
 * งานแปลการ์ดภาษาอังกฤษ (docs/plans/i18n-english/)
 *
 *   node scripts/i18n-cards.mjs status                  ความคืบหน้าต่อชุด
 *   node scripts/i18n-cards.mjs export <set> [out.json]  ใบงานให้ผู้แปล (ข้อความไทย + บริบท) · ไม่ใส่ out = พิมพ์ออกจอ
 *   node scripts/i18n-cards.mjs check [set…]            ตรวจคำแปลกับข้อความไทย (error = ต้องแก้ · warn = ให้คนดู)
 *   node scripts/i18n-cards.mjs families                 รายชื่อเผ่า/ทีม/ไทป์/เงื่อนไขอัญเชิญที่ยังไม่มีใน en/families.ts
 *
 * คำแปล: apps/web/src/i18n/cards/<set>.json = { [cardNo]: { th, name, effects: string[] } }
 * effects[i] ↔ def.effects[i].text (ไม่ใส่ [Lv] / คีย์เวิร์ดหัวบรรทัด: หน้าเว็บวาดให้)
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'packages/cards/data');
const EN_DIR = join(ROOT, 'apps/web/src/i18n/cards');
const THAI = /[฀-๿]/;

const sets = () =>
  readdirSync(DATA)
    .filter((f) => f.endsWith('.json') && !f.includes('deck') && f !== 'sample-set.json')
    .map((f) => f.replace(/\.json$/, ''));
const cardsOf = (set) => {
  const j = JSON.parse(readFileSync(join(DATA, `${set}.json`), 'utf8'));
  return (Array.isArray(j) ? j : j.cards).filter((c) => !/-\d+$/.test(c.cardNo)); // ต่างอาร์ตใช้คำแปลใบแรก
};
/** คำแปลของชุด: <set>.json + ไฟล์แบ่งส่วน <set>.<part>.json (ชุดใหญ่แบ่งให้ผู้แปลหลายคน) */
const enOf = (set) => {
  const out = {};
  if (!existsSync(EN_DIR)) return out;
  for (const f of readdirSync(EN_DIR).filter((f) => f === `${set}.json` || (f.startsWith(`${set}.`) && f.endsWith('.json'))))
    Object.assign(out, JSON.parse(readFileSync(join(EN_DIR, f), 'utf8')));
  return out;
};

const [cmd, ...args] = process.argv.slice(2);

if (cmd === 'status') {
  let done = 0, total = 0;
  for (const s of sets()) {
    const cs = cardsOf(s), en = enOf(s);
    const n = cs.filter((c) => en[c.cardNo]).length;
    done += n; total += cs.length;
    if (cs.length) console.log(`${s.padEnd(8)} ${String(n).padStart(4)}/${cs.length}`);
  }
  console.log(`รวม ${done}/${total}`);
} else if (cmd === 'export') {
  const [set, out] = args;
  const en = enOf(set);
  const sheet = cardsOf(set).map((c) => ({
    cardNo: c.cardNo,
    type: c.type,
    th: c.name,
    family: c.family,
    ...(c.summonCondition?.text ? { summonCondition: c.summonCondition.text } : {}),
    effects: (c.effects ?? []).map((e) => ({ ...(e.levels ? { levels: e.levels } : {}), ...(e.keyword ? { keyword: e.keyword } : {}), ...(e.timing ? { timing: e.timing } : {}), ...(e.side ? { side: e.side } : {}), ...(e.whileBraved ? { braved: true } : {}), text: e.text })),
    ...(en[c.cardNo] ? { done: true } : {}),
  }));
  const json = JSON.stringify(sheet, null, 1);
  if (out) writeFileSync(out, json);
  else console.log(json);
} else if (cmd === 'check') {
  const list = args.length ? args : sets().filter((s) => Object.keys(enOf(s)).length);
  let errs = 0, warns = 0;
  const nums = (s) => (s.match(/\d+/g) ?? []).sort().join(',');
  // "สามารถ" แบบผู้เล่นเลือก (ไม่ใช่ "สปิริตนี้สามารถ…ได้" / "จะสามารถ…")
  const mayTh = (s) => (s.match(/(?<!(?:สปิริต|อัลติเมท|เบรฟ|เน็กซัส|การ์ด|ตัว)นี้|จะ|ไม่|ที่)สามารถ/g) ?? []).length;
  const mayEn = (s) => (s.match(/\byou can\b/gi) ?? []).length;
  // ไม่นับป้ายจังหวะ/หัวบรรทัดที่ภาษาอังกฤษใส่วงเล็บเพิ่มตามคู่มือ ([Your Attack Step], [Braved] …)
  const TIMING = /^\[(?:Your|Opponent's|Either|Any|Braved|Soul Burst|Flash|Main|LV|Lv|รวมร่าง)/;
  const brackets = (s) => (s.match(/\[[^\]]+\]/g) ?? []).filter((b) => !TIMING.test(b)).length;
  for (const set of list) {
    const en = enOf(set);
    const byNo = new Map(cardsOf(set).map((c) => [c.cardNo, c]));
    for (const [no, e] of Object.entries(en)) {
      const c = byNo.get(no);
      const say = (lvl, msg) => { console.log(`${lvl === 'E' ? 'ERROR' : 'warn '} ${set} ${no} ${c?.name ?? ''}: ${msg}`); lvl === 'E' ? errs++ : warns++; };
      if (!c) { say('E', 'ไม่มีการ์ดรหัสนี้ในชุด'); continue; }
      if (e.th !== c.name) say('E', `th ไม่ตรงชื่อการ์ด (${e.th})`);
      if (!e.name || THAI.test(e.name)) say('E', `name ว่าง/มีภาษาไทย: ${e.name}`);
      const th = (c.effects ?? []).map((x) => x.text);
      if ((e.effects ?? []).length !== th.length) { say('E', `จำนวนบรรทัด ${e.effects?.length ?? 0} ≠ ${th.length}`); continue; }
      e.effects.forEach((t, i) => {
        if (t == null) return;
        if (THAI.test(t)) say('E', `บรรทัด ${i}: มีภาษาไทย`);
        if (nums(t) !== nums(th[i])) say('W', `บรรทัด ${i}: ตัวเลขไม่ตรง [${nums(th[i])}] → [${nums(t)}]`);
        if (mayTh(th[i]) !== mayEn(t)) say('W', `บรรทัด ${i}: "สามารถ" ${mayTh(th[i])} ≠ "You can" ${mayEn(t)}`);
        if (brackets(th[i]) !== brackets(t)) say('W', `บรรทัด ${i}: [ ] ${brackets(th[i])} ≠ ${brackets(t)}`);
        if (/เพื่อ/.test(th[i]) && !/\bto\b/.test(t)) say('W', `บรรทัด ${i}: มี "เพื่อ" แต่ไม่มี "to"`);
        for (const [a, b] of [['หลังจากเอฟเฟกต์นี้ทำงาน', 'After this effect resolves'], ['หลังจากนั้น', 'Then'], ['เมื่อเป็นเช่นนั้น', 'If you do'], ['ในเทิร์นนี้', 'This turn'], ['ในการต่อสู้นี้', 'This battle'], ['แทน', 'instead']])
          if (th[i].includes(a) && !new RegExp(b, 'i').test(t)) say('W', `บรรทัด ${i}: "${a}" ไม่มี "${b}"`);
      });
    }
    const missing = [...byNo.keys()].filter((no) => !en[no]);
    if (missing.length) console.log(`(${set}: ยังไม่แปล ${missing.length} ใบ)`);
  }
  console.log(`\nerror ${errs} · warn ${warns}`);
  process.exit(errs ? 1 : 0);
} else if (cmd === 'families') {
  const src = readFileSync(join(ROOT, 'apps/web/src/i18n/en/families.ts'), 'utf8');
  const need = new Map();
  for (const s of sets()) for (const c of cardsOf(s)) {
    for (const f of [...(c.family ?? []), ...(c.teams ?? []), ...(c.magicTypes ?? [])]) need.set(f, (need.get(f) ?? 0) + 1);
    if (c.summonCondition?.text) need.set(c.summonCondition.text, (need.get(c.summonCondition.text) ?? 0) + 1);
  }
  const missing = [...need].filter(([k]) => !src.includes(`'${k}'`)).sort((a, b) => b[1] - a[1]);
  for (const [k, n] of missing) console.log(`${n}\t${k}`);
  console.log(`ยังไม่มี ${missing.length}/${need.size}`);
} else {
  console.log('ใช้: status | export <set> [out] | check [set…] | families');
}

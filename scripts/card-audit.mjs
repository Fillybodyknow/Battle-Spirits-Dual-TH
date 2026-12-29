// เทียบข้อมูลการ์ดในเกมกับเว็บทางการ (แผน + วิธีอ่านผล: docs/plans/card-audit/README.md)
//   node scripts/card-audit.mjs            ทุกใบ (หน้าที่เคยดึงแล้วอ่านจากแคช)
//   node scripts/card-audit.mjs BS37-X03 … เฉพาะรหัสที่ระบุ
//   --offline ไม่ดึงเว็บเลย
// ผล: .card-audit/result.json · แคชหน้าเว็บ .card-audit/pages/ (ทั้งโฟลเดอร์อยู่ใน .gitignore ห้าม commit เนื้อหาเว็บเขา)
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const OUT = join(ROOT, '.card-audit');
const PAGES = join(OUT, 'pages');
const DATA = join(ROOT, 'packages/cards/data');
mkdirSync(PAGES, { recursive: true });
const args = process.argv.slice(2);
const offline = args.includes('--offline');
const only = args.filter((a) => !a.startsWith('--'));

const COLOR = { 赤: 'red', 紫: 'purple', 緑: 'green', 白: 'white', 黄: 'yellow', 青: 'blue', 極: 'ultimate' };
const TYPE = { スピリット: 'spirit', アルティメット: 'ultimate', ブレイヴ: 'brave', ネクサス: 'nexus', マジック: 'magic' };

/** รหัสในเกม → รหัสทางการที่เป็นไปได้ (ลองตามลำดับ) */
export function officialCodes(cardNo) {
  // รหัสที่แปลงตามกฎไม่ได้ หาด้วยการค้นชื่อแล้วจดไว้ที่ scripts/card-audit-codes.json
  const fixed = JSON.parse(readFileSync(join(import.meta.dirname, 'card-audit-codes.json'), 'utf8'));
  if (fixed[cardNo]) return [fixed[cardNo]];
  const [set, rest0] = [cardNo.slice(0, cardNo.indexOf('-')), cardNo.slice(cardNo.indexOf('-') + 1)];
  const rest = rest0.replace(/-2$/, '');
  const m = /^([A-Z]*)(\d+)([A-Z]?)$/.exec(rest);
  if (!m) return [`${set}-${rest}`];
  const [, r, n, tail] = m;
  if (set === 'PX') return [`PX${n}`, `PX-${n}`];
  const list = [];
  if (/^(C|U|R|M|P)$/.test(r)) list.push(`${set}-${n}`, `${set}-${r}${n}`);
  else if (/^(X|XX)$/.test(r)) list.push(`${set}-${r}${n}${tail}`, `${set}-${n}${tail}`);
  else if (/^(C|R|M|U)RV$/.test(r)) list.push(`${set}-RV${n}`);
  else if (r === 'XRVX') list.push(`${set}-RVX${n}`, `${set}-XRV${n}`, `${set}-RV-X${n}`, `${set}-RVX${n.slice(-1)}`);
  else if (/CP$/.test(r)) list.push(`${set}-CP${n}`);
  else if (r === 'XDD') list.push(`${set}-DD${n}`);
  else if (r === 'PD') list.push(`${set}-D${n}`, `${set}-PD${n}`);
  else list.push(`${set}-${rest}`);
  if (/^PX\d/.test(set)) list.push(set);
  if (set === 'P') list.push(`P${n}`);
  return [...new Set(list)];
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** หน้ารายใบ (null = ไม่มีการ์ดรหัสนี้) */
async function page(code) {
  const file = join(PAGES, `${code}.html`);
  if (existsSync(file)) return readFileSync(file, 'utf8') || null;
  if (offline) return undefined;
  for (let i = 0; i < 4; i++) {
    try {
      const res = await fetch(`https://www.battlespirits.com/cardlist/detail_iframe.php?card_no=${code}`, { redirect: 'manual', signal: AbortSignal.timeout(30000) });
      if (res.status === 200 || res.status === 302) {
        const html = res.status === 200 ? await res.text() : '';
        const ok = html.includes('カテゴリー') ? html : '';
        writeFileSync(file, ok);
        return ok || null;
      }
    } catch { /* ลองใหม่ */ }
    await sleep(1500 * (i + 1));
  }
  return undefined;
}

const decode = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&#0?39;/g, "'");
const ICON = { red: '赤', pup: '紫', purple: '紫', green: '緑', white: '白', yellow: '黄', blue: '青', ultimate: '極', ult: '極' };
const strip = (s) => decode(s.replace(/<img[^>]*ico_([a-z]+)[^>]*>/g, (_, c) => `[${ICON[c] ?? c}]`).replace(/<br\s*\/?>/g, '\n').replace(/<\/p>/g, '\n').replace(/<[^>]+>/g, '')).replace(/[ \t]*\n\s*/g, '\n').trim();

export function parse(html) {
  const field = {};
  for (const m of html.matchAll(/<dt class="detailColListTerm">([^<]*)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/g)) field[m[1].trim()] ??= m[2];
  const colors = [...(field['属性'] ?? '').matchAll(/>\s*([赤紫緑白黄青極])\s*</g)].map((m) => COLOR[m[1]]);
  const reduction = {};
  for (const m of (field['軽減コスト'] ?? '').matchAll(/alt="([^"]*)"/g)) reduction[COLOR[m[1]] ?? m[1]] = (reduction[COLOR[m[1]] ?? m[1]] ?? 0) + 1;
  const levels = [];
  const brave = [];
  for (const m of (field['BP/コア'] ?? '').matchAll(/alt="([^"]*)">\s*<span class="bpCoreVal">([\s\S]*?)<\/span>\s*<span class="bpCoreLevel">([\s\S]*?)<\/span>/g)) {
    const val = strip(m[2]);
    const lv = /LV(\d)/i.exec(m[1]);
    if (lv) levels.push({ level: +lv[1], cores: strip(m[3]) === '' ? null : +strip(m[3]), bp: val === '' || val === '-' ? null : +val });
    else brave.push(val);
  }
  return {
    code: /class="cardNum">([^<]*)/.exec(html)?.[1].trim(),
    rarity: /class="cardRarity">([^<]*)/.exec(html)?.[1].trim(),
    name: strip(/class="cardName">([\s\S]*?)<\/h2>/.exec(html)?.[1] ?? ''),
    type: TYPE[strip(field['カテゴリー'] ?? '')] ?? strip(field['カテゴリー'] ?? ''),
    colors, cost: Number(strip(field['コスト'] ?? '')), reduction, levels, brave,
    family: strip(field['系統'] ?? '').split(/[・\n]/).map((s) => s.trim()).filter((s) => s && s !== '-'),
    text: strip(field['能力・効果'] ?? ''),
  };
}

const key = (o) => Object.keys(o).filter((k) => o[k]).sort().map((k) => `${k}${o[k]}`).join(' ');
/** ช่องที่ไม่ตรง: { ช่อง: [ในเกม, ทางการ] } */
export function compare(c, o) {
  const diff = {};
  const put = (k, a, b) => { if (String(a) !== String(b)) diff[k] = [a, b]; };
  put('type', c.type, o.type);
  put('cost', c.cost, o.cost);
  put('colors', [...c.colors].sort().join(' '), [...o.colors].sort().join(' '));
  put('reduction', key(c.reduction ?? {}), key(o.reduction));
  if (c.type !== 'magic') {
    const nexus = c.type === 'nexus';
    // เว็บมักไม่แสดง Lv1 ที่ใช้ 0 คอร์ของเน็กซัส
    const f = (l) => l.filter((x) => !(nexus && x.level === 1 && !x.cores)).map((x) => `Lv${x.level}/${x.cores ?? '?'}${nexus ? '' : `/${x.bp ?? '?'}`}`).join(' ');
    put('levels', f(c.levels ?? []), f(o.levels));
  }
  if (c.braveCondition?.bp != null) put('braveBp', [`+${c.braveCondition.bp}`, c.braveCondition.left ? `+${c.braveCondition.left.bp}` : ''].filter(Boolean).join(' '), c.braveCondition.left && o.brave.length === 1 ? `${o.brave[0]} ${o.brave[0]}` : o.brave.join(' '));
  put('familyCount', (c.family ?? []).length, o.family.length);
  return diff;
}

const cards = readdirSync(DATA).filter((f) => f.endsWith('.json') && !f.endsWith('-deck.json') && f !== 'sample-set.json')
  .flatMap((f) => { const j = JSON.parse(readFileSync(join(DATA, f), 'utf8')); return Array.isArray(j) ? j : j.cards; })
  .filter((c) => c.set && (only.length === 0 || only.includes(c.cardNo)));

const result = [];
let next = 0;
async function worker() {
  while (next < cards.length) {
    const c = cards[next++];
    let best = null;
    let failed = false;
    for (const code of officialCodes(c.cardNo)) {
      const html = await page(code);
      if (html === undefined) failed = true;
      if (!html) continue;
      const o = parse(html);
      const diff = compare(c, o);
      // เดารหัสแล้วเจอใบอื่นได้: เลือกตัวที่ต่างน้อยสุด
      const wrong = ['type', 'cost', 'colors', 'levels', 'reduction'].filter((k) => diff[k]).length;
      if (!best || wrong < best.wrong) best = { code, diff, wrong, official: o };
      if (wrong === 0) break;
    }
    result.push(best
      ? { cardNo: c.cardNo, name: c.name, status: best.wrong >= 3 || best.diff.type ? 'suspect' : Object.keys(best.diff).length ? 'diff' : 'same', ...best }
      : { cardNo: c.cardNo, name: c.name, status: failed ? 'error' : 'missing' });
    if (result.length % 200 === 0) console.log(`${result.length}/${cards.length}`);
  }
}
await Promise.all(Array.from({ length: 4 }, worker));
result.sort((a, b) => a.cardNo.localeCompare(b.cardNo));
writeFileSync(join(OUT, only.length ? 'result-part.json' : 'result.json'), JSON.stringify(result, null, 1));
const count = {};
for (const r of result) count[r.status] = (count[r.status] ?? 0) + 1;
console.log(count);
if (only.length) for (const r of result) console.log(r.cardNo, r.name, r.status, r.code ?? '', r.official?.name ?? '', JSON.stringify(r.diff ?? {}));

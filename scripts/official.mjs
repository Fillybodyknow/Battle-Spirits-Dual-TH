// อ่านเว็บการ์ดทางการญี่ปุ่น (วิธีเพิ่มการ์ด: docs/plans/card-audit/ADD-CARDS.md)
//   npm run official -- list SJ16             รหัสการ์ดที่ค้นเจอ
//   npm run official -- card SJ16-01 …        ข้อมูล + ข้อความ + Q&A ของการ์ด
//   npm run official -- faq 転醒 バースト         ค้น Q&A (ทุกคำต้องอยู่ในข้อเดียวกัน · รับเลข Q ได้)
//   npm run official -- image SJ16-01 …       โหลดภาพลง .card-audit/img/
// แคชที่ .card-audit/ (อยู่ใน .gitignore · ห้าม commit เนื้อหาเว็บเขา) · --fresh = ดึงใหม่
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = join(import.meta.dirname, '..', '.card-audit');
const SITE = 'https://www.battlespirits.com';
const argv = process.argv.slice(2);
const fresh = argv.includes('--fresh');
const [mode, ...args] = argv.filter((a) => a !== '--fresh');

async function get(url, file, binary = false) {
  if (!fresh && existsSync(file)) return readFileSync(file, binary ? undefined : 'utf8');
  mkdirSync(join(file, '..'), { recursive: true });
  for (let i = 0; i < 3; i++) {
    let res;
    try {
      res = await fetch(url, { signal: AbortSignal.timeout(30000) });
      const body = Buffer.from(await res.arrayBuffer());
      if (res.ok) {
        writeFileSync(file, body);
        return binary ? body : body.toString('utf8');
      }
      if (res.status !== 429 && res.status < 500) throw new Error(`HTTP ${res.status} ${url}`);
    } catch (e) {
      if (i === 2 || (res && !res.ok && res.status !== 429 && res.status < 500)) throw e;
    }
    await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
  }
  throw new Error(`ดึงไม่สำเร็จ ${url}`);
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'", '#039': "'" };
const text = (h) =>
  h
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, '')
    .replace(/<img[^>]*alt="([^"]*)"[^>]*>/g, '$1 ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#?\w+);/g, (m, k) => ENT[k] ?? m)
    .replace(/\s+/g, ' ');
const hash = (s) => createHash('md5').update(s).digest('hex');

if (mode === 'list' && args.length === 1) {
  const html = await get(`${SITE}/cardlist/?search=true&freewords=${encodeURIComponent(args[0])}`, join(OUT, 'search', `${hash(args[0])}.html`));
  const codes = [...new Set([...html.matchAll(/card_no=([^"'&<>]+)/g)].map((m) => decodeURIComponent(m[1])))];
  console.log(codes.length ? codes.join('\n') : 'ไม่พบการ์ด');
} else if (mode === 'card' && args.length) {
  for (const code of args) {
    const html = await get(`${SITE}/cardlist/detail_iframe.php?card_no=${encodeURIComponent(code)}`, join(OUT, 'pages', `${code}.html`));
    // เว็บตอบ 200 แม้ไม่มีการ์ด
    if (!html.includes('カテゴリー')) console.log(`\n### ${code}: ไม่พบการ์ดรหัสนี้`);
    else console.log(`\n### ${code}\n${text(html.slice(Math.max(0, html.search(/<body/)))).replace(/ (?=カテゴリー|能力・効果|Q\d{2,6} )/g, '\n')}`);
  }
} else if (mode === 'faq' && args.length) {
  const q = /^Q\d+$/i.test(args[0]) ? args[0].toUpperCase() : args[0];
  const t = text(await get(`${SITE}/faq/list.php?freeword=${encodeURIComponent(q)}&format=eternal`, join(OUT, 'faq', `${hash(q)}.html`)));
  const all = t.split(/(?=Q\d{2,6} )/).slice(1);
  const hit = all.filter((x) => args.slice(1).every((w) => x.includes(w)));
  console.log(`ในหน้าแรกมี ${all.length} ข้อ ตรงทุกคำ ${hit.length} ข้อ`);
  for (const x of hit) console.log(`\n${x.trim()}`);
} else if (mode === 'image' && args.length) {
  for (const code of args) {
    const file = join(OUT, 'img', `${code}.webp`);
    const b = await get(`${SITE}/images/cardlist/${encodeURIComponent(code)}.webp`, file, true);
    console.log(`${file} (${Math.round(b.length / 1024)} KB)`);
  }
} else {
  console.log('ใช้: npm run official -- list <ต้นรหัส> | card <รหัส…> | faq <คำญี่ปุ่น…> | image <รหัส…>');
  process.exitCode = 1;
}

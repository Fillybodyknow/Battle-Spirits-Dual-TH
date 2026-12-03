// โพสต์ changelog ของเวอร์ชันใหม่เข้าห้อง "อัปเดตเกม" ใน Discord (GitHub Actions เรียกหลัง deploy สำเร็จ)
//   DISCORD_UPDATE_WEBHOOK = Webhook ของห้องอัปเดตเกม (GitHub Secret · ไม่ตั้ง = ข้าม)
//   SITE_URL = ลิงก์เว็บ (ใส่ในโพสต์)
//   PREV_VERSION = เวอร์ชันที่อยู่บนเว็บก่อน deploy (version.json) · ไม่มี = เทียบกับ changelog ของ commit ก่อนหน้า
// โพสต์เฉพาะเวอร์ชันที่ใหม่กว่านั้น (รัน deploy ซ้ำ = ไม่โพสต์ซ้ำ)
// ทดสอบในเครื่อง: node scripts/post-update.mjs --dry (พิมพ์ข้อความที่จะส่ง ไม่ส่งจริง)
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const FILE = 'apps/web/src/changelog.ts';
const dry = process.argv.includes('--dry');
const webhook = process.env.DISCORD_UPDATE_WEBHOOK ?? '';
const site = process.env.SITE_URL ?? '';

/**
 * อ่านรายการ changelog จากข้อความไฟล์ (ไฟล์นี้ไม่ import อะไร: อ่านด้วยการหาข้อความแบบเดียวกับ vite.config)
 * ตัดเป็นช่วงตามตำแหน่ง "version:" ของแต่ละรายการ แล้วอ่าน date / items ในช่วงนั้นเท่านั้น
 * (เดิมใช้ regex ข้ามบรรทัด: รายการที่ items อยู่บรรทัดเดียวลามไปรวมกับรายการถัดไป)
 */
function parse(src) {
  const body = src.slice(src.indexOf('export const CHANGELOG'));
  const starts = [...body.matchAll(/version:\s*'([^']+)'/g)];
  return starts.map((m, i) => {
    const seg = body.slice(m.index, i + 1 < starts.length ? starts[i + 1].index : body.length);
    const date = /date:\s*'([^']+)'/.exec(seg)?.[1] ?? '';
    const itemsAt = seg.indexOf('items:');
    const strings = itemsAt < 0 ? [] : [...seg.slice(itemsAt).matchAll(/'((?:[^'\\]|\\.)*)'/g)].map((x) => x[1].replace(/\\'/g, "'"));
    return { version: m[1], date, items: strings };
  });
}

const cmp = (a, b) => {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
};

const now = parse(readFileSync(FILE, 'utf8'));
if (!now.length) {
  console.log('อ่าน changelog ไม่ได้: ข้าม');
  process.exit(0);
}
let prevTop = /^\d+\.\d+\.\d+$/.test(process.env.PREV_VERSION ?? '') ? process.env.PREV_VERSION : null;
if (!prevTop) try {
  const prev = parse(execSync(`git show HEAD~1:${FILE}`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  prevTop = prev[0]?.version ?? null;
} catch {
  console.log('ไม่มี commit ก่อนหน้าให้เทียบ: โพสต์เฉพาะเวอร์ชันบนสุด');
}
const fresh = (prevTop ? now.filter((e) => cmp(e.version, prevTop) > 0) : now.slice(0, 1)).slice(0, 3).reverse();
if (fresh.length === 0) {
  console.log(`เวอร์ชันไม่เปลี่ยน (${now[0].version}): ไม่โพสต์`);
  process.exit(0);
}

const kind = (v, prev) => {
  if (!prev) return 'อัปเดต';
  const [a, b] = [v.split('.').map(Number), prev.split('.').map(Number)];
  return a[0] !== b[0] ? 'อัปเดตใหญ่' : a[1] !== b[1] ? 'อัปเดต' : 'แก้ไข';
};
const thDate = (d) => {
  const [y, mo, da] = d.split('-').map(Number);
  const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  return `${da} ${months[mo - 1]} ${y + 543}`;
};
/**
 * จัดรายการให้อ่านง่ายใน Discord: แยกหมวด (embed fields) · หัวข้อก่อน ":" เป็นตัวหนา · ข้อย่อยที่คั่นด้วย " · " ขึ้นบรรทัดใหม่
 */
const GROUPS = [
  { key: 'new', name: '🆕 ของใหม่' },
  { key: 'fix', name: '🛠️ แก้บั๊ก / แก้การ์ด' },
  { key: 'improve', name: '✨ ปรับปรุง' },
  { key: 'notice', name: '⚠️ สำคัญ' },
];
const groupOf = (t) =>
  /^เวอร์ชันหลักเปลี่ยน/.test(t) ? 'notice' : /^(แก้บั๊ก|แก้การ์ด|แก้คำ|แก้\s*:)/.test(t) ? 'fix' : /^(การ์ดชุดใหม่|การ์ดใหม่|เพิ่ม|ใหม่)/.test(t) ? 'new' : 'improve';
const formatItem = (t) => {
  const body = t.replace(/^(แก้บั๊ก|แก้การ์ด|แก้)\s*:\s*/, '');
  const m = body.match(/^([^:]{2,140}):\s*([\s\S]+)$/);
  const [head, rest] = m ? [`**${m[1].trim()}**`, m[2]] : ['', body];
  // แยกข้อย่อยที่ " · " เฉพาะที่อยู่นอกวงเล็บ
  const parts = [];
  let depth = 0;
  let buf = '';
  for (let i = 0; i < rest.length; i++) {
    const ch = rest[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    if (depth === 0 && rest.startsWith(' · ', i)) {
      parts.push(buf.trim());
      buf = '';
      i += 2;
      continue;
    }
    buf += ch;
  }
  if (buf.trim()) parts.push(buf.trim());
  const first = head ? `${head} — ${parts[0] ?? ''}` : (parts[0] ?? '');
  return [`• ${first}`, ...parts.slice(1).map((x) => `  ◦ ${x}`)].join('\n');
};
/** แบ่งค่า field ไม่ให้เกิน 1024 ตัวอักษร (ตัดที่ขอบรายการ) */
const chunks = (lines) => {
  const out = [];
  let cur = '';
  for (const l of lines) {
    const piece = l.length > 1000 ? l.slice(0, 1000) + '…' : l;
    if (cur && cur.length + piece.length + 2 > 1024) {
      out.push(cur);
      cur = piece;
    } else cur = cur ? `${cur}\n\n${piece}` : piece;
  }
  if (cur) out.push(cur);
  return out;
};
let before = prevTop;
const embeds = fresh.map((e) => {
  const k = kind(e.version, before);
  before = e.version;
  const fields = [];
  for (const g of GROUPS) {
    const lines = e.items.filter((t) => groupOf(t) === g.key).map(formatItem);
    chunks(lines).forEach((value, i) => fields.push({ name: i === 0 ? g.name : `${g.name} (ต่อ)`, value }));
  }
  return {
    title: `${k} v${e.version}`,
    ...(site ? { url: site } : {}),
    fields: fields.slice(0, 25),
    color: k === 'อัปเดตใหญ่' ? 0xf59e0b : k === 'อัปเดต' ? 0x38bdf8 : 0x94a3b8,
    footer: { text: `Battle Eternal Duel · ${thDate(e.date)}` },
  };
});
/**
 * Discord: ข้อความละไม่เกิน 10 embed และตัวอักษรใน embed รวมกันไม่เกิน 6000 · embed ละ field ไม่เกิน 25
 * → แตก embed ที่ยาวเป็นหลายอัน (หัวเรื่อง "(ต่อ)") แล้วรวมใส่ข้อความทีละไม่เกิน LIMIT
 * 85.0.0: ข้อความไทย ~4100 ตัวอักษร (ต่ำกว่า 6000) ถูกตอบ 413 Request entity too large แต่ ~2400 ผ่าน → จำกัดที่ 2500 + ส่งไม่ผ่าน 413 = แตกทีละ field ส่งใหม่
 */
const LIMIT = 2500;
const size = (e) => (e.title ?? '').length + (e.footer?.text ?? '').length + (e.fields ?? []).reduce((n, x) => n + x.name.length + x.value.length, 0);
const parts = embeds.flatMap((e) => {
  const out = [];
  let cur = { ...e, fields: [] };
  for (const fl of e.fields) {
    if (cur.fields.length && (size(cur) + fl.name.length + fl.value.length > LIMIT || cur.fields.length >= 25)) {
      out.push(cur);
      cur = { ...e, title: `${e.title} (ต่อ)`, fields: [] };
    }
    cur.fields.push(fl);
  }
  out.push(cur);
  return out;
});
const messages = [];
for (const e of parts) {
  const last = messages[messages.length - 1];
  if (last && last.length < 10 && last.reduce((n, x) => n + size(x), 0) + size(e) <= LIMIT) last.push(e);
  else messages.push([e]);
}
const payloads = messages.map((list, i) => ({
  username: 'อัปเดตเกม · Battle Eternal Duel',
  // ลิงก์เว็บอยู่ข้อความแรกเท่านั้น
  content: i === 0 && site ? `เปิดเกมใหม่เพื่อรับอัปเดต (หรือกดปุ่มอัปเดตที่ขึ้นในเกม) · ${site}` : '',
  embeds: list,
  allowed_mentions: { parse: [] },
}));

if (dry) {
  console.log(JSON.stringify(payloads, null, 2));
  console.log(`ข้อความ ${payloads.length} ข้อความ · ขนาด embed: ${payloads.map((x) => x.embeds.reduce((n, e) => n + size(e), 0)).join(', ')}`);
  process.exit(0);
}
if (!webhook.startsWith('https://')) {
  console.log('ยังไม่ได้ตั้ง DISCORD_UPDATE_WEBHOOK: ข้าม');
  process.exit(0);
}
const post = (payload) => fetch(webhook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
for (const payload of payloads) {
  let res = await post(payload);
  // ใหญ่เกิน: แตกเป็นข้อความละ 1 field แล้วส่งใหม่ (ข้อความแรกยังมีลิงก์เว็บ)
  if (res.status === 413) {
    const small = payload.embeds.flatMap((e) => e.fields.map((fl, i) => ({ ...e, title: i === 0 ? e.title : `${e.title} (ต่อ)`, fields: [fl] })));
    for (let i = 0; i < small.length; i++) {
      res = await post({ ...payload, content: i === 0 ? payload.content : '', embeds: [small[i]] });
      if (!res.ok) break;
    }
  }
  if (!res.ok) {
    console.log(`::warning::โพสต์อัปเดตเข้า Discord ไม่สำเร็จ (${res.status}): ${(await res.text()).slice(0, 300)}`);
    process.exit(0);
  }
}
console.log(`โพสต์อัปเดต ${fresh.map((e) => e.version).join(', ')} เข้า Discord แล้ว`);

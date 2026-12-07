// ภาพใบขอบคุณโดเนท (satori → SVG → resvg → PNG) แล้วโพสต์ลง Discord
// รันจาก GitHub Actions (.github/workflows/donate-card.yml) เมื่อ server/easydonate.ts สั่ง workflow (workflow_dispatch)
//
// ทดสอบในเครื่อง (ไม่โพสต์): cd scripts/donate-card && npm install --no-package-lock
//   node render.mjs --out card.png --name "น้องใจดี" --amount 100 --message "สู้ ๆ"
// ภาพตัวอย่างในหน้า /donate/ (สร้างใหม่เมื่อแก้แบบภาพ):
//   node render.mjs --out ../../apps/web/public/donate/preview.png --width 720 --name "ผู้ใจดี" --amount 100 --message "ขอให้เกมนี้อยู่ไปนาน ๆ นะครับ" --time 2026-12-07T05:00:00Z
// โพสต์จริง: ตั้ง DISCORD_DONATE_WEBHOOK + ข้อมูลโดเนทจาก GITHUB_EVENT_PATH (inputs ของ workflow) หรือ --name/--amount/--message
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SITE = 'https://battle-eternal-duel.app';

// ---------- ข้อมูลโดเนท ----------
const arg = (k) => {
  const i = process.argv.indexOf(`--${k}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
function loadDonation() {
  let p = {};
  if (process.env.GITHUB_EVENT_PATH && fs.existsSync(process.env.GITHUB_EVENT_PATH)) {
    const ev = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
    p = ev.inputs ?? {};
  }
  return {
    // inputs ของ workflow_dispatch เป็น string เสมอ (ช่องว่าง = '') → ใช้ || ให้ค่าว่างได้ค่าเริ่มต้น
    name: arg('name') || p.name || 'ผู้ไม่ประสงค์ออกนาม',
    amount: Number(arg('amount') || p.amount || 0),
    message: arg('message') || p.message || '',
    time: arg('time') || p.time || new Date().toISOString(),
    referenceNo: p.referenceNo || '',
  };
}

/** ฟอนต์มีแค่ไทย + ละติน: ตัดตัวอื่น (อีโมจิ ฯลฯ) ออกจากภาพ ไม่งั้นขึ้นเป็นกล่องว่าง */
export const forImage = (s) =>
  String(s ?? '')
    .replace(/[^ -ɏ฀-๿‐-‧‰-⁞]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();

/** วันที่ไทย (เวลาไทย, พ.ศ.) เช่น 7 ธันวาคม 2569 */
const thaiDate = (iso) => new Date(iso).toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'long', year: 'numeric' });

// ---------- รูปโปรไฟล์ในเกม: ผู้โดเนทใส่ Player ID (เช่น 832-410-658) ในข้อความ ----------
const REPO = 'Fillybodyknow/Battle-Spirits-Dual-TH';
export const PLAYER_ID = /(?<!\d)(\d{3}-\d{3}-\d{3})(?!\d)/;
/** Player ID จาก uid: ต้องเหมือน playerId() ใน apps/web/src/account/account.ts */
export function playerId(uid) {
  let h = 2166136261;
  for (let i = 0; i < uid.length; i++) h = Math.imul(h ^ uid.charCodeAt(i), 16777619) >>> 0;
  const n = String(h % 1_000_000_000).padStart(9, '0');
  return `${n.slice(0, 3)}-${n.slice(3, 6)}-${n.slice(6)}`;
}
/** ข้อความที่แสดงในภาพ: ตัด Player ID ออก (ใช้หารูปแล้ว) */
export const withoutPlayerId = (message) => String(message ?? '').replace(PLAYER_ID, ' ').replace(/\s+/g, ' ').trim();

/**
 * Player ID ในข้อความ → รูปโปรไฟล์ในเกม (ภาพการ์ดที่ผู้เล่นเลือก) เป็น PNG data URI
 * ฐานข้อมูลอ่านได้เฉพาะคนล็อกอิน: สมัครบัญชีไม่ระบุตัวตนชั่วคราว (Firebase Auth REST) อ่านแล้วลบบัญชีทิ้ง
 * ids/<Player ID> = uid (ตรวจ playerId(uid) ซ้ำ กันคนจอง ID ของคนอื่น) → profiles/<uid>.avatar = รหัสการ์ด → ภาพจาก repo
 * ไม่มี ID / หาไม่เจอ / ผิดพลาด = null (ใช้โลโก้เกม) · ไม่ทำให้การโพสต์ล้ม
 */
export async function lookupAvatar(message, env = process.env) {
  const m = PLAYER_ID.exec(String(message ?? ''));
  if (!m) return null;
  const pid = m[1];
  const key = env.FIREBASE_API_KEY;
  const db = (env.FIREBASE_DATABASE_URL ?? '').replace(/\/+$/, '');
  if (!key || !db) {
    console.log('ไม่ได้ตั้งค่า Firebase: ใช้โลโก้เกม');
    return null;
  }
  let token = '';
  try {
    const su = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ returnSecureToken: true }),
    });
    const sj = await su.json().catch(() => ({}));
    token = sj.idToken ?? '';
    // เหตุผลจาก Firebase (เช่น API_KEY_HTTP_REFERRER_BLOCKED = คีย์จำกัดเว็บไซต์ / ADMIN_ONLY_OPERATION = ปิด Anonymous sign-in)
    if (!token) throw new Error(`signUp ${su.status} ${sj.error?.message ?? ''}`);
    const get = async (p) => {
      const r = await fetch(`${db}/${p}.json?auth=${encodeURIComponent(token)}`);
      return r.ok ? r.json() : null;
    };
    const uid = await get(`ids/${pid}`);
    if (typeof uid !== 'string' || playerId(uid) !== pid) {
      console.log('ไม่พบ Player ID', pid);
      return null;
    }
    const prof = await get(`profiles/${encodeURIComponent(uid)}`);
    const cardNo = typeof prof?.avatar === 'string' ? prof.avatar : '';
    if (!/^[A-Za-z0-9]+(-[A-Za-z0-9]+)+$/.test(cardNo)) {
      console.log('ผู้เล่นยังไม่ได้ตั้งรูปโปรไฟล์', pid);
      return null;
    }
    const folder = cardNo.split('-')[0];
    const raw = `https://raw.githubusercontent.com/${REPO}/main/assets/images`;
    for (const url of [`${raw}/card-thumbs/${folder}/${cardNo}.webp`, ...['webp', 'png', 'jpg', 'jpeg'].map((ext) => `${raw}/cards/${folder}/${cardNo}.${ext}`)]) {
      const r = await fetch(url);
      if (!r.ok) continue;
      // satori อ่าน webp ไม่ได้ → แปลงเป็น PNG กว้าง 480
      const { default: sharp } = await import('sharp');
      const { data, info } = await sharp(Buffer.from(await r.arrayBuffer())).resize({ width: 480 }).png().toBuffer({ resolveWithObject: true });
      console.log('รูปโปรไฟล์', pid, cardNo);
      return { src: 'data:image/png;base64,' + data.toString('base64'), w: info.width, h: info.height };
    }
    console.log('ไม่พบภาพการ์ด', cardNo);
    return null;
  } catch (e) {
    console.log('หารูปโปรไฟล์ไม่สำเร็จ:', e instanceof Error ? e.message : e);
    return null;
  } finally {
    // ลบบัญชีชั่วคราว (ไม่ให้บัญชีไม่ระบุตัวตนสะสมทุกครั้งที่มีคนโดเนท)
    if (token)
      await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${encodeURIComponent(key)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ idToken: token }),
      }).catch(() => {});
  }
}

// ---------- ภาพ ----------
const F = path.join(HERE, 'node_modules/@fontsource/noto-sans-thai/files/');
const fonts = [400, 600, 800, 900].flatMap((w) => [
  { name: 'Thai', data: fs.readFileSync(`${F}noto-sans-thai-thai-${w}-normal.woff`), weight: w },
  { name: 'Latin', data: fs.readFileSync(`${F}noto-sans-thai-latin-${w}-normal.woff`), weight: w },
]);
const icon = 'data:image/png;base64,' + fs.readFileSync(path.join(HERE, '../../apps/web/public/icons/icon-512.png')).toString('base64');

const h = (type, style, ...children) => ({ type, props: { style: { display: 'flex', ...style }, children: children.flat() } });
const img = (src, style) => ({ type: 'img', props: { src, style } });

const W = 1200, H = 800;
// สีธีมแอป: พื้นกรมท่าเข้ม · ฟ้า sky (ขอบ/เพชร) · แดงกุหลาบ (ฝั่งสนามบน) · ทองอำพัน (ป้ายเลเวล/วงโลโก้)
const RED = '#be123c', RED2 = '#4c0519', GOLD = '#f59e0b', GOLD2 = '#fcd34d', INK = '#e2e8f0', SKY = '#7dd3fc', SKY2 = '#38bdf8';
const HEX = 'M50 4 L90 27 L90 73 L50 96 L10 73 L10 27 Z';

/** หกเหลี่ยมเส้นขอบ (ลายพื้นหลัง) */
const hex = (size, color) => ({ type: 'svg', props: { width: size, height: size, viewBox: '0 0 100 100', children: [{ type: 'path', props: { d: HEX, fill: 'none', stroke: color, 'stroke-width': 2 } }] } });
/** เพชรหกเหลี่ยมเล็ก (ลายประดับ) */
const gem = (size, color) => ({ type: 'svg', props: { width: size, height: size, viewBox: '0 0 100 100', children: [{ type: 'path', props: { d: HEX, fill: color, stroke: GOLD, 'stroke-width': 6 } }] } });

/** ความกว้างโดยประมาณ (ไม่นับสระบน/ล่าง วรรณยุกต์) */
const width = (t) => [...t].filter((c) => !/[ัิ-ฺ็-๎]/.test(c)).length;
const cut = (t, max) => {
  let s = t;
  while (width(s) > max) s = [...s].slice(0, -1).join('');
  return s === t ? t : s.trimEnd() + '…';
};

/** avatar = รูปโปรไฟล์ในเกมจาก lookupAvatar (ไม่มี = โลโก้เกม) */
export function card({ name, amount, message, time }, avatar = null) {
  const amt = Number(amount).toLocaleString('th-TH', { maximumFractionDigits: 2 });
  const shown = cut(`คุณ${forImage(name) || 'ผู้ใจดี'}`, 30);
  const nameSize = width(shown) <= 12 ? 44 : width(shown) <= 18 ? 38 : width(shown) <= 24 ? 31 : 26;
  const amtSize = amt.length <= 6 ? 78 : amt.length <= 9 ? 66 : 54;
  const msg = cut(forImage(withoutPlayerId(message)), 90);
  return h(
    'div',
    { width: W, height: H, position: 'relative', fontFamily: 'Latin, Thai', color: INK, background: 'linear-gradient(160deg, #0a0f22 0%, #12214a 55%, #0b1226 100%)' },
    // หกเหลี่ยมจาง ๆ พื้นหลัง (ลายเดียวกับตราเกม)
    h('div', { position: 'absolute', right: -120, top: -60, opacity: 0.1 }, hex(520, SKY)),
    h('div', { position: 'absolute', right: 300, bottom: -180, opacity: 0.07 }, hex(380, SKY)),
    // กรอบสองชั้น: ฟ้า + ทอง
    h('div', { position: 'absolute', left: 18, top: 18, right: 18, bottom: 18, border: '2px solid rgba(125,211,252,0.55)', borderRadius: 18 }),
    h('div', { position: 'absolute', left: 30, top: 30, right: 30, bottom: 30, border: '1.5px solid rgba(251,191,36,0.45)', borderRadius: 12 }),
    // สายสะพายแดงซ้าย
    h('div', { position: 'absolute', left: 120, top: 0, width: 260, height: 330, background: `linear-gradient(180deg, ${RED} 0%, ${RED2} 100%)`, boxShadow: '0 8px 24px rgba(0,0,0,0.5)' },
      h('div', { position: 'absolute', left: 14, top: 0, width: 6, height: 330, background: GOLD2 }),
      h('div', { position: 'absolute', right: 14, top: 0, width: 6, height: 330, background: GOLD2 }),
    ),
    // วงทองตรงกลางซ้าย + โลโก้เกม
    h('div', { position: 'absolute', left: 70, top: 170, width: 360, height: 360, borderRadius: 999, background: `linear-gradient(135deg, #fde68a, ${GOLD} 50%, #b45309)`, alignItems: 'center', justifyContent: 'center', boxShadow: '0 0 40px rgba(56,189,248,0.35)' },
      h('div', { width: 326, height: 326, borderRadius: 999, background: 'radial-gradient(circle at 50% 40%, #1e3a8a, #0b1430 75%)', alignItems: 'center', justifyContent: 'center' },
        avatar
          ? // รูปโปรไฟล์: ครอปแบบเดียวกับ AvatarImg ในแอป (กว้าง 160% เลื่อนซ้าย 30% ขึ้น 18%)
            h('div', { position: 'relative', width: 326, height: 326, borderRadius: 999, overflow: 'hidden' },
              img(avatar.src, { position: 'absolute', left: -98, top: -59, width: 522, height: Math.round((522 * avatar.h) / avatar.w) }),
            )
          : img(icon, { width: 250, height: 250, borderRadius: 50 }),
      ),
    ),
    // เพชรใต้วงกลม + วันที่
    h('div', { position: 'absolute', left: 120, top: 560, width: 260, justifyContent: 'center', gap: 18, alignItems: 'center' }, gem(26, SKY2), gem(40, RED), gem(26, SKY2)),
    h('div', { position: 'absolute', left: 90, top: 620, width: 320, justifyContent: 'center', fontSize: 22, fontWeight: 600, color: '#93c5fd' }, thaiDate(time)),
    // ฝั่งขวา
    h('div', { position: 'absolute', left: 470, top: 60, width: 680, flexDirection: 'column', alignItems: 'center' },
      h('div', { fontSize: 50, fontWeight: 900, color: '#f8fafc', letterSpacing: 1, textShadow: '0 0 18px rgba(56,189,248,0.7)' }, 'Battle Eternal Duel'),
      h('div', { fontSize: 30, fontWeight: 600, color: GOLD2, marginTop: 2 }, 'ขอขอบพระคุณ'),
      // ริบบิ้นชื่อ
      h('div', { marginTop: 26, alignItems: 'center', gap: 14 },
        gem(30, GOLD2),
        h('div', { minWidth: 470, maxWidth: 540, height: 92, borderRadius: 999, background: `linear-gradient(180deg, ${RED} 0%, ${RED2} 100%)`, border: `4px solid ${GOLD}`, alignItems: 'center', justifyContent: 'center', padding: '0 34px', boxShadow: '0 0 22px rgba(190,18,60,0.55)' },
          h('div', { fontSize: nameSize, fontWeight: 800, color: '#fff1f2' }, shown),
        ),
        gem(30, GOLD2),
      ),
      h('div', { marginTop: 30, fontSize: 27, fontWeight: 600, color: '#cbd5e1' }, 'ร่วมสนับสนุนค่าเซิร์ฟเวอร์และการพัฒนาเกม'),
      h('div', { fontSize: 27, fontWeight: 600, color: '#cbd5e1' }, 'ให้ผู้เล่นทุกคนได้ดวลกันต่อไป'),
      h('div', { marginTop: 22, alignItems: 'baseline', gap: 18 },
        h('div', { fontSize: 46, fontWeight: 800 }, 'จำนวนเงิน'),
        h('div', { fontSize: amtSize, fontWeight: 900, color: GOLD2, textShadow: '0 0 20px rgba(245,158,11,0.6)' }, amt),
        h('div', { fontSize: 46, fontWeight: 800 }, 'บาท'),
      ),
      msg ? h('div', { marginTop: 8, maxWidth: 600, fontSize: 24, color: '#94a3b8', justifyContent: 'center', textAlign: 'center' }, `“${msg}”`) : null,
    ),
    // คำอวยพรท้ายภาพ
    h('div', { position: 'absolute', left: 60, right: 60, bottom: 46, flexDirection: 'column', alignItems: 'center', fontSize: 19, color: '#94a3b8' },
      h('div', { fontWeight: 600, color: '#cbd5e1' }, 'ขออานิสงส์แห่งการสนับสนุนครั้งนี้ ดลบันดาลให้ท่านจั่วได้การ์ดที่ต้องการทุกเทิร์น'),
      h('div', {}, 'เบิร์สเปิดถูกจังหวะ ไลฟ์ไม่หมดก่อนคู่แข่ง และชนะทุกการดวลตลอดไปเทอญ'),
    ),
  );
}

/** width: ความกว้างภาพที่ได้ (ค่าเริ่มต้น 1200 · ภาพตัวอย่างในหน้า /donate/ ใช้เล็กกว่า) */
export async function renderPng(d, width = W, avatar = null) {
  const svg = await satori(card(d, avatar), { width: W, height: H, fonts });
  return new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng();
}

/** โพสต์ภาพลง Discord · ไม่ใส่ข้อความจากผู้โดเนทเป็นตัวหนังสือ (อยู่ในภาพแล้ว) + ปิด @ ทุกแบบ */
async function postDiscord(hook, png, d) {
  const form = new FormData();
  form.append('payload_json', JSON.stringify({
    username: 'สนับสนุน · Battle Eternal Duel',
    avatar_url: `${SITE}/icons/icon-192.png`,
    allowed_mentions: { parse: [] },
    attachments: [{ id: 0, filename: 'thanks.png', description: `ขอบคุณผู้สนับสนุน ${Number(d.amount).toLocaleString('th-TH')} บาท` }],
  }));
  form.append('files[0]', new Blob([png], { type: 'image/png' }), 'thanks.png');
  const res = await fetch(hook, { method: 'POST', body: form });
  if (!res.ok) throw new Error(`Discord ${res.status}: ${await res.text()}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const d = loadDonation();
  if (!(d.amount > 0)) throw new Error('ไม่มีจำนวนเงิน');
  const png = await renderPng(d, Number(arg('width') ?? W), await lookupAvatar(d.message));
  const out = arg('out');
  if (out) {
    fs.writeFileSync(out, png);
    console.log('เขียนภาพ', out, png.length, 'bytes');
  } else {
    const hook = process.env.DISCORD_DONATE_WEBHOOK;
    if (!hook) throw new Error('ไม่ได้ตั้ง DISCORD_DONATE_WEBHOOK');
    await postDiscord(hook, png, d);
    console.log('โพสต์ Discord แล้ว', d.referenceNo);
  }
}

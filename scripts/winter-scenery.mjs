// สร้างภาพพื้นหลังธีมฤดูหนาว: node scripts/winter-scenery.mjs → apps/web/src/season/winter-scenery.svg
// ภูเขาหิมะ + ต้นสน 3 ระยะ (ไกล = เล็ก จาง กลืนหมอก · กลาง · ใกล้ = ใหญ่ เข้ม อยู่ริมจอ) · แสงจันทร์มาจากซ้ายบน:
// ซ้ายของต้นสว่าง ขวาเป็นเงา กิ่งชั้นบนทอดเงาลงชั้นล่าง หิมะเกาะหลังกิ่ง เงาต้นทอดไปทางขวาบนหิมะ
import { writeFileSync } from 'node:fs';

let r = 20270101;
const rnd = () => ((r = (r * 1103515245 + 12345) % 2147483648) / 2147483648);
const f = (v) => String(Math.round(v * 10) / 10);
const pt = (x, y) => `${f(x)} ${f(y)}`;

const PAL = {
  far: { lit: '#4d7a9c', mid: '#3d6589', dark: '#305377', under: '#2a4a6c', snowL: '#b9d3ea', snowR: '#86a8c9', trunk: '#2a4666', tiers: 5, snow: 0.8 },
  mid: { lit: '#357078', mid: '#1f4d5e', dark: '#123349', under: '#0d2639', snowL: '#e3f0fb', snowR: '#8fb0d0', trunk: '#1d2c3d', tiers: 6, snow: 0.95 },
  near: { lit: '#2f6a66', mid: '#174048', dark: '#0a2230', under: '#061822', snowL: '#f7fbff', snowR: '#89a9ca', trunk: '#2a2430', tiers: 7, snow: 1 },
};

/** ต้นสน 1 แบบ: โคนอยู่ที่ 0,0 สูง 100 · วาดชั้นล่างก่อน ชั้นบนทับ */
function tree(id, p) {
  const n = p.tiers;
  let out = `<g id="${id}"><path d="M-2.6 -14L-3.4 1Q0 2.4 3.4 1L2.6 -14Z" fill="${p.trunk}"/><path d="M.4 -14L.6 1.7L3.4 1L2.6 -14Z" fill="#000" opacity=".3"/>`;
  for (let k = n - 1; k >= 0; k--) {
    const t = k / (n - 1);
    const top = -100 + 74 * Math.max(0, t - 0.09) ** 0.95;
    const bot = -80 + 72 * t;
    const L = -(6.5 + 22 * t) * (0.92 + rnd() * 0.16);
    const R = (6.5 + 22 * t) * (0.92 + rnd() * 0.16);
    const h = bot - top;
    // ขอบล่างเป็นพู่กิ่ง: ปลายกิ่งห้อย สลับสั้นยาว
    const teeth = 5 + Math.round(t * 4);
    const edge = [];
    for (let i = 0; i <= teeth; i++) {
      const u = i / teeth;
      const x = L + (R - L) * u;
      const bow = Math.sin(u * Math.PI) * h * 0.13;
      edge.push([x, bot + bow + (i === 0 || i === teeth ? 0 : rnd() * 2.2)]);
    }
    let low = '';
    for (let i = 1; i <= teeth; i++) {
      const [x0, y0] = edge[i - 1];
      const [x1, y1] = edge[i];
      low += `Q${pt((x0 + x1) / 2, Math.min(y0, y1) - 2.6 - t * 1.6)} ${pt(x1, y1)}`;
    }
    const side = (x) => `Q${pt(x * 0.36, top + h * 0.62)} ${pt(x, bot)}`;
    const back = `Q${pt(R * 0.36, top + h * 0.62)} ${pt(0, top)}Z`;
    // เงาใต้ชั้นนี้ ทอดลงชั้นถัดไป
    if (k < n - 1) out += `<path d="M${pt(L * 0.86, bot)}Q${pt(2, bot + h * 0.42)} ${pt(R * 0.95, bot + 1)}L0 ${f(bot - 4)}Z" fill="${p.under}" opacity=".75"/>`;
    out += `<path d="M${pt(0, top)}${side(L)}${low}${back}" fill="url(#g-${id[0]})"/>`;
    // หิมะบนหลังกิ่ง: ซ้ายหนา (รับแสง) ขวาบาง (ในเงา)
    const cap = (x, thick, fill, op) => {
      const a = `M${pt(0, top)}${side(x)}`;
      const m = [
        [x * 0.8, bot - h * 0.02 * thick],
        [x * 0.66, bot - h * 0.17 * thick],
        [x * 0.5, bot - h * 0.06 * thick],
        [x * 0.36, bot - h * 0.3 * thick],
        [x * 0.2, bot - h * 0.2 * thick],
        [x * 0.08, bot - h * 0.5 * thick],
      ];
      return `<path d="${a}L${m.map((q) => pt(...q)).join('L')}Z" fill="${fill}" opacity="${f(op * 100) / 100}"/>`;
    };
    out += cap(R, 1.6, p.snowR, p.snow * 0.75) + cap(L, 1, p.snowL, p.snow);
    // แผ่นหิมะบนกิ่งด้านหน้า: เยื้องซ้าย/ขวาสลับชั้น ขอบล่างไม่เรียบ (ฝั่งขวา = สีเงา)
    for (let c = 0; k > 0 && c < (k > n / 2 ? 2 : 1); c++) {
      const u = ((k + c) % 2 ? -0.42 : 0.16) + rnd() * 0.24;
      const cx = u * (u < 0 ? -L : R);
      const w = (R - L) * (0.07 + rnd() * 0.07);
      const y = bot - h * (0.06 + rnd() * 0.1);
      const tilt = u * h * 0.16;
      out += `<path d="M${pt(cx - w, y - tilt + 1)}Q${pt(cx - w * 0.3, y - h * 0.13)} ${pt(cx + w, y + tilt + 1)}L${pt(cx + w * 0.55, y + tilt + 1.9)}L${pt(cx + w * 0.2, y + 1)}L${pt(cx - w * 0.25, y + 2.4)}L${pt(cx - w * 0.6, y - tilt + 1.2)}Z" fill="${u < 0.1 ? p.snowL : p.snowR}" opacity="${f(p.snow * 88) / 100}"/>`;
    }
  }
  return `${out}</g>`;
}

const defs = [
  ...Object.entries(PAL).map(([k, p]) => `<linearGradient id="g-${k[0]}"><stop offset="0" stop-color="${p.lit}"/><stop offset=".48" stop-color="${p.mid}"/><stop offset="1" stop-color="${p.dark}"/></linearGradient>`),
  '<linearGradient id="mist" x2="0" y2="1"><stop offset="0" stop-color="#9cc3e6" stop-opacity="0"/><stop offset="1" stop-color="#9cc3e6" stop-opacity=".42"/></linearGradient>',
  '<linearGradient id="hill" x2="0" y2="1"><stop offset="0" stop-color="#2c4f7c"/><stop offset="1" stop-color="#4a76a3"/></linearGradient>',
  '<linearGradient id="snow1" x2="0" y2="1"><stop offset="0" stop-color="#a9c8e4"/><stop offset="1" stop-color="#d3e5f5"/></linearGradient>',
  '<linearGradient id="snow2" x2="0" y2="1"><stop offset="0" stop-color="#dcebf8"/><stop offset="1" stop-color="#f4f9fe"/></linearGradient>',
  tree('f1', PAL.far), tree('f2', PAL.far),
  tree('m1', PAL.mid), tree('m2', PAL.mid), tree('m3', PAL.mid),
  tree('n1', PAL.near), tree('n2', PAL.near),
].join('');

/** วางต้นไม้ + เงาบนพื้น · h = ความสูงจริง */
const put = (id, x, y, h, flat = 1) => {
  const s = h / 100;
  const shade = id[0] === 'f' ? '' : `<path d="M${pt(x - 9 * s, y)}Q${pt(x + 26 * s, y - 5 * s)} ${pt(x + 72 * s, y + 7 * s)}Q${pt(x + 26 * s, y + 9 * s)} ${pt(x - 9 * s, y)}Z" fill="#3f6590" opacity="${id[0] === 'n' ? 0.38 : 0.3}"/>`;
  return `${shade}<use href="#${id}" transform="translate(${pt(x, y)}) scale(${f(s * flat * 100) / 100} ${f(s * 100) / 100})"/>`;
};

// แนวไกล: ถี่ ๆ บนเนิน
let far = '';
for (let i = 0; i < 58; i++) {
  const x = i * 28 + rnd() * 20 - 10;
  far += put(rnd() < 0.5 ? 'f1' : 'f2', x, 250 + Math.sin(x / 130) * 7 + rnd() * 5, 30 + rnd() * 24);
}
// แนวกลาง: จับกลุ่ม มีช่องว่าง · เรียงตามความใกล้ (y มาก = ทับ)
const mids = [];
for (const [cx, n] of [[70, 3], [235, 3], [405, 2], [560, 3], [745, 2], [905, 3], [1075, 2], [1225, 3], [1390, 3], [1545, 3]]) {
  for (let i = 0; i < n; i++) mids.push([cx + (i - (n - 1) / 2) * 40 + rnd() * 14, 286 + rnd() * 13, 62 + rnd() * 42, `m${1 + Math.floor(rnd() * 3)}`]);
}
mids.sort((a, b) => a[1] - b[1]);
const mid = mids.map(([x, y, h, id]) => put(id, x, y, h)).join('');
// แนวใกล้: ใหญ่ อยู่ริมซ้าย/ขวา = กรอบภาพ ไม่บังเมนูกลางจอ
const near = [['n2', 118, 326, 128], ['n1', 34, 340, 190], ['n1', 1486, 328, 134], ['n2', 1572, 342, 200]].map((a) => put(...a)).join('');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 360">
<!-- สร้างจาก scripts/winter-scenery.mjs (แก้ที่สคริปต์แล้วรันใหม่) -->
<defs>${defs}</defs>
<path d="M0 360L0 170L120 110L230 175L360 60L470 150L560 120L700 40L830 160L930 100L1050 170L1180 70L1300 150L1420 95L1530 160L1600 130L1600 360Z" fill="#3a5f8f"/>
<path d="M120 110L230 175L210 260L150 200ZM360 60L470 150L440 260L385 150ZM700 40L830 160L800 270L735 150ZM930 100L1050 170L1010 260L955 170ZM1180 70L1300 150L1270 260L1210 160ZM1420 95L1530 160L1500 260L1445 170Z" fill="#2b4b78" opacity=".7"/>
<path d="M360 60L320 95L345 92L362 110L380 90L405 100ZM700 40L655 85L685 80L700 100L722 78L750 88ZM1180 70L1140 108L1165 104L1182 120L1200 100L1225 108ZM120 110L95 128L118 126L132 138L150 125ZM1420 95L1395 118L1418 115L1430 128L1448 113Z" fill="#e0f2fe" opacity=".9"/>
<path d="M0 360L0 235C160 200 280 250 430 215C580 180 700 240 860 210C1020 180 1140 235 1300 205C1430 182 1520 220 1600 200L1600 360Z" fill="url(#hill)"/>
${far}
<rect y="200" width="1600" height="90" fill="url(#mist)"/>
<path d="M0 360L0 276C200 258 380 286 600 270C820 254 1000 288 1220 272C1400 258 1520 278 1600 268L1600 360Z" fill="url(#snow1)"/>
${mid}
<path d="M0 360L0 318C240 304 460 330 720 316C980 302 1220 330 1600 312L1600 360Z" fill="url(#snow2)"/>
${near}
</svg>
`;
writeFileSync(new URL('../apps/web/src/season/winter-scenery.svg', import.meta.url), svg);
console.log('winter-scenery.svg', (svg.length / 1024).toFixed(1), 'KB');

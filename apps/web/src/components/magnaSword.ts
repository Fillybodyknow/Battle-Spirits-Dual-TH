/**
 * ดาบของแม็กนาไมเซอร์ (วาดเองทั้งหมด ตามลักษณะในภาพการ์ด: ทองหนาสองโทน สลักข้าวหลามตัด + อักขระ โกร่งปีก อัญมณีส้มแดง 3 เม็ด)
 * สองชั้น: โลหะ (วาดทับ) + แสง (บวกแสง: ร่องกลางม่วง ลายสลัก คมดาบ อัญมณี ออร่า)
 */
import { clamp, ease, mix, rnd, sprite, TAU, type Pt } from './finisherKit';

/** ภาพดาบ: ด้ามซ้าย → ปลายขวา · โกร่งอยู่ที่ GX ปลายอยู่ที่ TX */
const SW = 900;
export const SH = 380;
export const GX = 150;
export const TX = 880;
const LEN = TX - GX;
const MID = SH / 2;

/** โครงใบ [k, ครึ่งความกว้าง, ความโค้งของช่วงก่อนหน้า] (เจ้าของโปรเจกต์ส่งภาพทรงอ้างอิง): โคนบานมีเงี่ยงสองคู่ → ใบแคบขนานยาว (~1:15) → ปลายหัวหอก */
const OUTLINE = [
  [0, 20, 1],
  [0.15, 23, 1],
  [0.2, 41, 2.2],
  [0.214, 31, 0.6],
  [0.235, 29, 1],
  [0.287, 53, 2.2],
  [0.303, 37, 0.55],
  [0.38, 24, 0.5],
  [0.84, 23, 1],
  [0.868, 31, 1.6],
  [1, 0, 1.25],
] as const;
/** ใบช่วงขนานเริ่มที่ k นี้ */
const BODY = 0.38;
/** ครึ่งความกว้างใบดาบ (k: 0 = โกร่ง → 1 = ปลาย) */
export const half = (k: number) => {
  const i = Math.max(1, OUTLINE.findIndex(([x]) => k <= x));
  const [x0, h0] = OUTLINE[i - 1]!;
  const [x1, h1, p] = OUTLINE[i]!;
  return mix(h0, h1, clamp((k - x0) / (x1 - x0)) ** p);
};
/** โกร่งทั้งชุด (ปีก สัน อัญมณี) วาดด้วยหน่วยเดิมแล้วย่อเข้าหา GX */
const GUARD_X = 0.6;
const GUARD_Y = 0.8;
const guard = (g: G, draw: () => void) => {
  g.save();
  g.translate(GX, 0);
  g.scale(GUARD_X, GUARD_Y);
  g.translate(-GX, 0);
  draw();
  g.restore();
};

/** อัญมณี 3 เม็ด (x จากโกร่ง, ระยะจากกลาง, ครึ่งยาว, ครึ่งกว้าง, เอียง): เม็ดกลาง + ดวงตาคู่ */
const GEM_SHAPES = [
  [8, 0, 27, 12, 0],
  [92, -16, 22, 6, 0.16],
  [92, 16, 22, 6, -0.16],
] as const;
/** ตำแหน่งอัญมณีบนใบดาบ (k, ระยะข้างในหน่วยภาพ) */
export const GEMS = GEM_SHAPES.map(([x, y]) => ({ k: (x * GUARD_X) / LEN, side: y * GUARD_Y }));

type G = CanvasRenderingContext2D;
const poly = (g: G, pts: readonly Pt[], close = true) => {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  if (close) g.closePath();
};
const EDGE_N = 500;
const at = (k: number) => Math.round(k * EDGE_N);
/** ขอบใบดาบด้านเดียว (side −1 = บน) ย่อเข้า inset */
const edge = (side: number, inset: number): Pt[] =>
  Array.from({ length: EDGE_N + 1 }, (_, i) => {
    const k = i / EDGE_N;
    return [GX + k * LEN - inset * 0.9 * ease((k - 0.87) / 0.13), side * Math.max(0, half(k) - inset)];
  });
const bladePath = (g: G) => poly(g, [...edge(-1, 0), ...edge(1, 0).reverse()]);
const linear = (g: G, x0: number, y0: number, x1: number, y1: number, stops: readonly (readonly [number, string])[]) => {
  const l = g.createLinearGradient(x0, y0, x1, y1);
  for (const [k, c] of stops) l.addColorStop(k, c);
  return l;
};
/** ปีกโกร่งข้างเดียว (วาดครึ่งล่าง แล้วกลับด้านอีกข้าง) */
const wing = (g: G) => {
  g.beginPath();
  g.moveTo(GX - 34, 8);
  g.quadraticCurveTo(GX - 40, 32, GX - 80, 56);
  g.quadraticCurveTo(GX - 34, 58, GX + 2, 49);
  g.quadraticCurveTo(GX + 4, 74, GX - 22, 100);
  g.quadraticCurveTo(GX + 50, 86, GX + 92, 54);
  g.quadraticCurveTo(GX + 130, 44, GX + 206, 38);
  g.lineTo(GX + 150, 8);
  g.closePath();
};
const hollow = (g: G) => {
  g.beginPath();
  g.moveTo(GX - 10, 32);
  g.quadraticCurveTo(GX + 8, 48, GX + 46, 56);
  g.quadraticCurveTo(GX + 84, 47, GX + 104, 35);
  g.quadraticCurveTo(GX + 50, 42, GX - 10, 32);
  g.closePath();
};
/** สันกลางโกร่ง: หัวลูกศรทองทาบลงบนใบ */
const CREST: readonly Pt[] = [[GX - 46, -14], [GX + 2, -24], [GX + 84, -30], [GX + 136, -21], [GX + 220, 0], [GX + 136, 21], [GX + 84, 30], [GX + 2, 24], [GX - 46, 14]];
const crest = (g: G) => poly(g, CREST);
const gem = (g: G, i: number, grow = 0) => {
  const [x, y, a, b, r] = GEM_SHAPES[i]!;
  g.save();
  g.translate(GX + x, y);
  g.rotate(r);
  if (i) {
    g.beginPath();
    g.moveTo(-a - grow, 0);
    g.quadraticCurveTo(0, -(b + grow) * 2, a + grow, 0);
    g.quadraticCurveTo(0, (b + grow) * 2, -a - grow, 0);
  } else poly(g, [[-a - grow, 0], [0, -b - grow], [a + grow, 0], [0, b + grow]]);
  g.restore();
};
/** ลายสลักแถวเดียวในร่องกลาง: ข้าวหลามตัดร้อยโซ่สลับอักขระเหลี่ยม + เถาโค้งที่โคนใบ */
const glyphs = (g: G, vines = true) => {
  g.beginPath();
  const s = 5.4;
  for (let i = 0; i < 10; i++) {
    const x = GX + LEN * (BODY + 0.035) + i * 31;
    if (i % 3 === 2) {
      g.moveTo(x + s, -s * 0.8);
      g.lineTo(x - s, -s * 0.8);
      g.lineTo(x - s, s * 0.8);
      g.lineTo(x + s, s * 0.8);
      g.lineTo(x + s, 0);
      g.lineTo(x, 0);
    } else {
      g.moveTo(x - s * 1.5, 0);
      g.lineTo(x, -s);
      g.lineTo(x + s * 1.5, 0);
      g.lineTo(x, s);
      g.closePath();
    }
    if (i < 9) {
      g.moveTo(x + s * 1.9, 0);
      g.lineTo(x + 31 - s * 1.9, 0);
    }
  }
  for (const y of vines ? [-1, 1] : []) {
    const x = GX + LEN * 0.2;
    g.moveTo(x, 5 * y);
    g.bezierCurveTo(x + 26, 8 * y, x + 34, 22 * y, x + 56, 32 * y);
    g.moveTo(x + 30, 11 * y);
    g.bezierCurveTo(x + 50, 6 * y, x + 70, 10 * y, x + 78, 19 * y);
    g.moveTo(x + 62, 9 * y);
    g.quadraticCurveTo(x + 88, 4 * y, x + 118, 7 * y);
  }
};

/** ร่องกลางใบ (w = ครึ่งความกว้าง) */
const groovePath = (g: G, w: number) =>
  poly(g, [[GX + LEN * (BODY - 0.03), 0], [GX + LEN * BODY, -w], [GX + LEN * 0.83, -w], [GX + LEN * 0.9, 0], [GX + LEN * 0.83, w], [GX + LEN * BODY, w]]);

export const metalSprite = () =>
  sprite(SW, SH, (g) => {
    g.translate(0, MID);
    g.lineJoin = 'round';
    // ด้าม: พันม่วงเข้ม ปลอกทอง
    g.fillStyle = linear(g, 0, -15, 0, 15, [[0, '#6d4aa8'], [0.4, '#33205c'], [1, '#150a2e']]);
    g.fillRect(26, -8, GX - 46, 16);
    g.fillStyle = 'rgba(214,168,82,0.85)';
    for (let x = 34; x < GX - 38; x += 15) poly(g, [[x, -8], [x + 4, -8], [x + 10, 8], [x + 6, 8]]), g.fill();
    g.fillStyle = linear(g, 0, -22, 0, 22, [[0, '#fff0bd'], [0.45, '#d59f3f'], [1, '#6b3f12']]);
    poly(g, [[2, 0], [18, -15], [34, -11], [34, 11], [18, 15]]);
    g.fill();

    // ความหนา: แผ่นเดียวกันเลื่อนลงใต้ใบ (เห็นเป็นสันด้านล่าง)
    g.save();
    g.translate(0, 4.5);
    bladePath(g);
    g.fillStyle = linear(g, GX, 0, TX, 0, [[0, '#12070f'], [0.5, '#3a2038'], [0.8, '#1e0f1e'], [1, '#6b4a5c']]);
    g.fill();
    g.restore();
    // ใบดาบ 4 ระนาบ: คมบนรับไฟ / หน้าบนโค้งขึ้นหาสัน / หน้าล่างตกเงา / คมล่างรับแสงม่วงสะท้อนจากพื้น
    const plane = (s: number, inset: number, fill: CanvasGradient) => {
      poly(g, [...edge(s, inset), [TX, 0], [GX, 0]]);
      g.fillStyle = fill;
      g.fill();
    };
    plane(-1, 0, linear(g, GX, 0, TX, 0, [[0, '#a87c3c'], [0.24, '#f4dc9f'], [0.34, '#fffbea'], [0.44, '#dcb96f'], [0.62, '#fff3cc'], [0.72, '#fffdf4'], [0.82, '#e2c27c'], [1, '#ffffff']]));
    plane(1, 0, linear(g, 0, 14, 0, 25, [[0, '#1d0e12'], [0.45, '#4a2a2a'], [0.8, '#6f4a9a'], [1, '#a583ff']]));
    plane(-1, 8, linear(g, 0, -17, 0, -4, [[0, '#8a6230'], [0.35, '#b98f4b'], [0.75, '#e8cc88'], [1, '#fff4cf']]));
    plane(1, 8, linear(g, 0, 4, 0, 17, [[0, '#4a2d18'], [0.3, '#6e4a24'], [0.8, '#9a7339'], [1, '#b98e4c']]));
    g.save();
    bladePath(g);
    g.clip();
    // แถบสะท้อนพาดเฉียง (โลหะขัด)
    for (const [k, w, col] of [
      [0.3, 0.05, 'rgba(255,250,228,0.4)'],
      [0.41, 0.1, 'rgba(40,18,14,0.3)'],
      [0.56, 0.03, 'rgba(255,250,228,0.34)'],
      [0.66, 0.07, 'rgba(255,250,228,0.3)'],
      [0.79, 0.07, 'rgba(40,18,14,0.28)'],
    ] as const) {
      const x = GX + k * LEN;
      const d = w * LEN;
      poly(g, [[x + 26, -60], [x + 26 + d, -60], [x - 26 + d, 60], [x - 26, 60]]);
      g.fillStyle = linear(g, x - 10, 0, x + d + 10, 0, [[0, col.replace(/[\d.]+\)$/, '0)')], [0.5, col], [1, col.replace(/[\d.]+\)$/, '0)')]]);
      g.fill();
    }
    // รอยขัด/รอยฟันเก่าตามยาว
    for (let i = 0; i < 170; i++) {
      const x = GX + rnd(i, 1) * LEN;
      const y = (rnd(i, 2) - 0.5) * 100;
      g.strokeStyle = i % 2 ? `rgba(255,248,220,${0.05 + 0.13 * rnd(i, 4)})` : `rgba(38,18,10,${0.06 + 0.16 * rnd(i, 4)})`;
      g.lineWidth = 0.6 + 1.1 * rnd(i, 5);
      poly(g, [[x, y], [x + 18 + 90 * rnd(i, 3) ** 2, y + (rnd(i, 6) - 0.5) * 5]], false);
      g.stroke();
    }
    // เงาโกร่งตกบนใบ
    g.fillStyle = linear(g, GX + 70, 0, GX + 180, 0, [[0, 'rgba(14,4,24,0.95)'], [0.45, 'rgba(14,4,24,0.55)'], [1, 'rgba(14,4,24,0)']]);
    g.fillRect(GX, -MID, 300, SH);
    g.restore();
    // สันหักเหลี่ยม: เส้นเงาคู่เส้นไฮไลต์
    for (const s of [-1, 1]) {
      const ln = edge(s, 8).slice(0, at(0.975));
      g.save();
      g.translate(0, 1.4);
      poly(g, ln, false);
      g.strokeStyle = 'rgba(38,16,12,0.75)';
      g.lineWidth = 2;
      g.stroke();
      g.restore();
      poly(g, ln, false);
      g.strokeStyle = s < 0 ? 'rgba(255,252,236,0.95)' : 'rgba(255,220,160,0.55)';
      g.lineWidth = 1.5;
      g.stroke();
    }
    // ขอบคมบนขาวจัด
    poly(g, edge(-1, 1).slice(at(0.19)), false);
    g.strokeStyle = 'rgba(255,255,250,0.9)';
    g.lineWidth = 2;
    g.stroke();
    // ร่องกลางลึก: ปากร่องบนมืด ปากร่องล่างรับแสง
    groovePath(g, 10.5);
    g.fillStyle = 'rgba(255,240,196,0.85)';
    g.fill();
    g.save();
    g.translate(0, -1.6);
    groovePath(g, 9.4);
    g.fillStyle = '#12051f';
    g.fill();
    g.restore();
    // ลายสลัก: ร่องเข้ม + ขอบล่างรับแสง
    g.save();
    g.translate(0, 1.8);
    glyphs(g);
    g.strokeStyle = 'rgba(255,246,214,0.35)';
    g.lineWidth = 2;
    g.stroke();
    g.restore();
    glyphs(g);
    g.strokeStyle = '#3d1f5c';
    g.lineWidth = 2;
    g.stroke();

    guard(g, () => {
    // โกร่งปีก: แผ่นหนา (ชั้นเงาใต้) → หน้าแผ่นสองเหลี่ยมต่อใบ → ขอบลบมุม → ช่องครามฝังลึก
    for (const s of [1, -1]) {
      const top = s < 0;
      g.save();
      g.translate(0, 8);
      g.scale(1, s);
      g.shadowColor = 'rgba(8,2,16,0.9)';
      g.shadowBlur = 14;
      wing(g);
      g.fillStyle = '#2a1420';
      g.fill();
      g.restore();
      g.save();
      g.scale(1, s);
      wing(g);
      g.fillStyle = top ? linear(g, 0, 10, 0, 100, [[0, '#7a5628'], [0.35, '#c39c56'], [0.7, '#f3dca2'], [1, '#fffaf0']]) : linear(g, 0, 10, 0, 100, [[0, '#8e6936'], [0.4, '#6d4a26'], [0.8, '#41281c'], [1, '#5d4080']]);
      g.fill();
      g.save();
      g.clip();
      // ครึ่งใบที่หันหนีไฟ (สันพาดจากโคนไปปลายแหลม)
      g.fillStyle = top ? 'rgba(84,48,20,0.5)' : 'rgba(18,6,16,0.5)';
      poly(g, [[GX - 80, 56], [GX + 34, 34], [GX + 60, 0], [GX - 50, 0]]);
      g.fill();
      poly(g, [[GX - 22, 100], [GX + 70, 44], [GX + 20, 30], [GX - 4, 50]]);
      g.fill();
      for (const [x, y, x2, y2] of [
        [GX - 80, 56, GX + 34, 34],
        [GX - 22, 100, GX + 70, 44],
      ] as const) {
        poly(g, [[x, y], [x2, y2]], false);
        g.strokeStyle = top ? 'rgba(255,252,236,0.85)' : 'rgba(214,176,116,0.6)';
        g.lineWidth = 1.8;
        g.stroke();
      }
      // ขอบลบมุม
      wing(g);
      g.strokeStyle = top ? 'rgba(255,253,240,0.9)' : 'rgba(150,118,220,0.6)';
      g.lineWidth = 6;
      g.stroke();
      g.restore();
      wing(g);
      g.strokeStyle = 'rgba(44,20,20,0.9)';
      g.lineWidth = 1.6;
      g.stroke();
      // ช่องคราม
      hollow(g);
      g.fillStyle = linear(g, 0, 32, 0, 60, top ? [[0, '#3f34a8'], [1, '#0d0726']] : [[0, '#0d0726'], [1, '#3f34a8']]);
      g.fill();
      g.save();
      g.clip();
      g.strokeStyle = 'rgba(214,208,255,0.85)';
      g.lineWidth = 1.8;
      for (let i = 0; i < 4; i++) {
        poly(g, [[GX + 4 + i * 22, 32], [GX + 16 + i * 22, 42], [GX + 13 + i * 22, 48], [GX + 28 + i * 22, 62]], false);
        g.stroke();
      }
      g.restore();
      hollow(g);
      g.strokeStyle = top ? '#fff0c0' : '#b08a52';
      g.lineWidth = 2;
      g.stroke();
      g.restore();
    }
    // สันโกร่ง: หลังคานูนเจียรเหลี่ยม (แต่ละหน้าคนละโทน) ซ้อนเหนือปีก
    g.save();
    g.shadowColor = 'rgba(8,2,16,0.95)';
    g.shadowBlur = 16;
    g.shadowOffsetY = 7;
    crest(g);
    g.fillStyle = '#2a1420';
    g.fill();
    g.restore();
    const tones = [
      ['#c9a25a', '#f7e2ab', '#fff9e6', '#e3c384'],
      ['#6b4824', '#8f6a36', '#5a3a20', '#a27a42'],
    ];
    for (const [r, s] of [
      [0, -1],
      [1, 1],
    ] as const)
      for (let i = 0; i < 4; i++) {
        const [x0, y0] = CREST[i]!;
        const [x1, y1] = CREST[i + 1]!;
        poly(g, [[x0, s * Math.abs(y0)], [x1, s * Math.abs(y1)], [x1, 0], [x0, 0]]);
        g.fillStyle = linear(g, 0, 0, 0, s * 30, r ? [[0, tones[1]![i]!], [1, '#3a2218']] : [[0, tones[0]![i]!], [1, '#b98e4c']]);
        g.fill();
        g.strokeStyle = r ? 'rgba(30,14,12,0.6)' : 'rgba(120,80,34,0.5)';
        g.lineWidth = 1;
        g.stroke();
      }
    poly(g, [[GX - 46, 0], [GX + 220, 0]], false);
    g.strokeStyle = 'rgba(255,253,240,0.95)';
    g.lineWidth = 2.2;
    g.stroke();
    poly(g, CREST.slice(0, 5), false);
    g.stroke();
    // อัญมณี: เบ้าลึก → เหลี่ยมเจียร → ประกาย
    for (let i = 0; i < 3; i++) {
      gem(g, i, 6);
      g.fillStyle = '#1c0a18';
      g.fill();
      g.strokeStyle = 'rgba(255,240,196,0.8)';
      g.lineWidth = 1.4;
      g.stroke();
      gem(g, i);
      const [x, y, a, b, r] = GEM_SHAPES[i]!;
      g.save();
      g.clip();
      g.translate(GX + x, y);
      g.rotate(r);
      const face = (pts: readonly Pt[], col: string) => {
        poly(g, pts);
        g.fillStyle = col;
        g.fill();
      };
      const bb = b * (i ? 2 : 1);
      face([[-a, 0], [0, -bb], [0, 0]], '#ff8a2a');
      face([[0, -bb], [a, 0], [0, 0]], '#ffc163');
      face([[-a, 0], [0, bb], [0, 0]], '#8c1605');
      face([[0, bb], [a, 0], [0, 0]], '#d43a0c');
      face([[-a * 0.4, 0], [0, -bb * 0.42], [a * 0.4, 0], [0, bb * 0.42]], '#ffdf9a');
      g.restore();
    }
    });
  });

export const swordGlowSprite = () =>
  sprite(SW, SH, (g) => {
    g.translate(0, MID);
    g.lineJoin = 'round';
    /** เงาเรืองอย่างเดียว: วาดรูปนอกภาพแล้วให้เงาตกในภาพ (วาดครั้งเดียวตอนเริ่มฉาก) */
    const halo = (path: () => void, color: string, blur: number, times = 1) => {
      g.save();
      g.shadowColor = color;
      g.shadowBlur = blur;
      g.shadowOffsetX = SW * 2;
      g.translate(-SW * 2, 0);
      g.fillStyle = '#000';
      for (let i = 0; i < times; i++) {
        path();
        g.fill();
      }
      g.restore();
    };
    halo(() => bladePath(g), 'rgba(140,60,255,0.75)', 26);
    halo(() => bladePath(g), 'rgba(168,85,247,0.7)', 9);
    for (const s of [1, -1]) {
      g.save();
      g.scale(1, s);
      halo(() => guard(g, () => wing(g)), 'rgba(140,60,255,0.5)', 16);
      g.restore();
    }
    // ข้างในใบ: เว้นให้เห็นเนื้อทอง
    g.globalCompositeOperation = 'destination-out';
    g.globalAlpha = 0.93;
    bladePath(g);
    g.fill();
    for (const s of [1, -1]) {
      g.save();
      g.scale(1, s);
      guard(g, () => wing(g));
      g.fill();
      g.restore();
    }
    g.globalAlpha = 1;
    guard(g, () => crest(g));
    g.fill();
    g.globalCompositeOperation = 'lighter';
    // คมดาบร้อน
    for (const s of [-1, 1]) {
      poly(g, edge(s, 1).slice(at(0.2)), false);
      g.strokeStyle = 'rgba(255,170,60,0.2)';
      g.lineWidth = 4;
      g.stroke();
      g.strokeStyle = 'rgba(255,236,190,0.6)';
      g.lineWidth = 1.4;
      g.stroke();
    }
    // ร่องกลาง + ลายสลักเรืองม่วง
    const groove = () => groovePath(g, 9);
    halo(groove, 'rgba(80,20,230,0.35)', 8);
    groove();
    g.fillStyle = 'rgba(70,30,200,0.28)';
    g.fill();
    glyphs(g, false);
    g.strokeStyle = 'rgba(90,30,240,0.35)';
    g.lineWidth = 5;
    g.stroke();
    g.strokeStyle = 'rgba(150,110,255,0.95)';
    g.lineWidth = 1.7;
    g.stroke();
    for (let i = 0; i < 3; i++) {
      halo(() => guard(g, () => gem(g, i)), 'rgba(255,90,20,0.8)', 14);
      const [x, y] = GEM_SHAPES[i]!;
      g.beginPath();
      g.arc(GX + x * GUARD_X + 2, y * GUARD_Y, 2.8, 0, TAU);
      g.fillStyle = 'rgba(255,236,190,0.9)';
      g.fill();
    }
  });

/** เงาของดาบทั้งเล่ม (ฟุ้ง) */
export const shadowSprite = () =>
  sprite(SW, SH, (g) => {
    g.translate(-SW * 2, MID);
    g.shadowColor = 'rgba(6,1,14,0.95)';
    g.shadowBlur = 16;
    g.shadowOffsetX = SW * 2;
    g.fillStyle = '#000';
    bladePath(g);
    g.fill();
    for (const s of [1, -1]) {
      g.save();
      g.scale(1, s);
      guard(g, () => wing(g));
      g.fill();
      g.restore();
    }
    g.fillRect(4, -10, GX, 20);
  });

/** แสงวาวเฉียงบนผิวใบ: pos = ตำแหน่งตามใบ (0 = โกร่ง → 1 = ปลาย) · ครึ่งบนแรงกว่าครึ่งล่าง (คนละระนาบ จังหวะเหลื่อมกัน) */
export const sheenPainter = () => {
  const cv = document.createElement('canvas');
  cv.width = SW;
  cv.height = SH;
  const g = cv.getContext('2d')!;
  return (pos: number) => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, SW, SH);
    g.translate(0, MID);
    for (const [s, shift, k] of [
      [-1, 0, 0.75],
      [1, -0.16, 0.4],
    ] as const) {
      const x = GX + (pos + shift) * LEN;
      if (x < GX + LEN * BODY - 20 || x > TX + 90) continue;
      g.save();
      poly(g, [...edge(s, 0).slice(at(BODY)), [GX + LEN * BODY, 0]]);
      g.clip();
      g.transform(1, 0, -0.5, 1, 0, 0);
      g.fillStyle = linear(g, x - 70, 0, x + 70, 0, [[0, 'rgba(255,214,140,0)'], [0.42, `rgba(255,226,160,${k * 0.45})`], [0.5, `rgba(255,252,236,${k})`], [0.58, `rgba(255,226,160,${k * 0.45})`], [1, 'rgba(255,214,140,0)']]);
      g.fillRect(x - 70, -MID, 140, SH);
      g.restore();
    }
    return cv;
  };
};

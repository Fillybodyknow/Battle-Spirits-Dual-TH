/**
 * FX ธาตุของการโจมตี (แผน: docs/plans/element-fx/README.md)
 * ฉากวิ่งชน (Charge ใน Fx.tsx) ส่งการ์ดที่วิ่ง + เวลาแต่ละช่วงมา → วาดบน canvas สองชั้น (หลังการ์ด z41 / หน้าการ์ด z43)
 *  - ชาร์จ (LIFT → WIND): พลังของธาตุก่อตัวรอบการ์ด (แทนลูกแสงขาว)
 *  - พุ่ง (WIND → HIT): หางของธาตุตามการ์ด (แทนหางควัน)
 *  - ชน (HIT): ปะทะของธาตุ ตรงขอบหน้าการ์ด (โจมตีเข้าไลฟ์ = ไม่วาด ใช้ระเบิดไลฟ์แบบเดิม)
 * ธรรมดา vs Big: จำนวน/ขนาด/ชั้นของ FX ต่างกัน · กราฟิกต่ำ (effects().blur ปิด) = อนุภาคน้อยลง
 * ความนุ่ม: ทุกอนุภาคเฟดเข้า/ออก ช่วงชีวิตสุ่ม ขยับด้วย easing (ไม่มีอะไรโผล่/หายทันที)
 */
import { performance } from '../fxClock';
import { useEffect, useRef, useState } from 'react';
import { effects, flashScale } from '../gfx';
import type { AttackElement } from '../sfx';
import { pixiBurst as pixiBurstAt, pixiCanvasPair, pixiFxEnabled, pixiFxReady, preloadPixiFx } from './PixiFx';

/** kill = Big ทำลายผู้ป้องกัน: แสงวาบสั้น/เล็กลง ไม่บังท่ากระเด็นของการ์ดที่ถูกชน (ภาพการ์ดถูกทำลายเฉพาะธาตุ) */
export type ElementImpactMode = 'full' | 'weak' | 'none' | 'kill';

type Props = {
  follow: React.RefObject<HTMLDivElement | null>;
  element: AttackElement;
  big: boolean;
  /** เวลา (ms นับจาก mount) ของแต่ละช่วง: ลุก · เริ่มพุ่ง · ชน */
  lift: number;
  wind: number;
  hit: number;
  /** full = ปะทะเต็ม (ชนะ/เสมอ) · weak = ผู้โจมตีแพ้ฝ่ายเดียว (ย่อลง) · none = โจมตีเข้าไลฟ์ (ใช้ระเบิดไลฟ์เดิม) */
  impact: ElementImpactMode;
  /**
   * แอนิเมชันของการ์ดที่วิ่ง: ใช้เวลาของมัน (currentTime) แทนนาฬิกาของ FX เอง
   * เครื่องยุ่ง = แอนิเมชันการ์ดเริ่มช้ากว่าตัวจับเวลา → เดิมปะทะเกิดกลางทางก่อนการ์ดถึงเป้า (เจ้าของโปรเจกต์รายงาน)
   */
  clock?: React.RefObject<Animation | null>;
  /** จุดชน (พิกัดเดียวกับ position: fixed ของฉากวิ่งชน) · ปะทะเกิดตรงนี้เสมอ แม้เฟรมข้ามจังหวะชนไป (เครื่องช้า) */
  impactAt?: React.RefObject<{ x: number; y: number } | null>;
  /** ความกว้าง/สูงการ์ดตั้งตรง (px ของหน้าเว็บ) */
  w: number;
  h: number;
};

/** สีย้อมการ์ดที่วิ่งตอนชาร์จ (แทนสีขาวเดิม) + แสงเรืองรอบการ์ด */
export const ELEMENT_TINT: Record<AttackElement, { card: string; halo: string }> = {
  Fire: { card: 'radial-gradient(circle, #fff1d0 0%, #ffb054 50%, #ff5a14 100%)', halo: '0 0 42px 16px rgba(255,120,30,0.95), 0 0 16px 4px rgba(255,214,140,0.9)' },
  Water: { card: 'radial-gradient(circle, #f0fbff 0%, #8fd8ff 55%, #2b8fe0 100%)', halo: '0 0 40px 14px rgba(60,160,255,0.95), 0 0 16px 4px rgba(200,240,255,0.9)' },
  Wind: { card: 'radial-gradient(circle, #f4fff2 0%, #9cf0a8 55%, #2fbf6a 100%)', halo: '0 0 40px 14px rgba(70,220,130,0.95), 0 0 16px 4px rgba(220,255,225,0.9)' },
  Light: { card: 'radial-gradient(circle, #ffffff 0%, #f1f6ff 55%, #cfe0ff 100%)', halo: '0 0 40px 14px rgba(220,235,255,0.95), 0 0 16px 4px rgba(255,255,255,0.9)' },
  Dark: { card: 'radial-gradient(circle, #f2e6ff 0%, #b27cf0 55%, #5a2a9e 100%)', halo: '0 0 40px 14px rgba(150,70,240,0.95), 0 0 16px 4px rgba(230,200,255,0.9)' },
  Divine: { card: 'radial-gradient(circle, #fffbe8 0%, #ffe07a 55%, #f0b020 100%)', halo: '0 0 40px 14px rgba(255,210,70,0.95), 0 0 16px 4px rgba(255,250,210,0.9)' },
};

/** ธาตุที่มี FX แล้ว (ที่เหลือใช้ FX แบบเดิมไปก่อน) */
export const ELEMENT_FX_READY: ReadonlySet<AttackElement> = new Set<AttackElement>(['Fire', 'Water', 'Wind', 'Dark', 'Light', 'Divine']);

// ---------------------------------------------------------------- sprites

const spriteCache = new Map<string, HTMLCanvasElement>();
/** ก้อนแสงนุ่ม (radial gradient) ตามจุดสี [ตำแหน่ง 0..1, สี] · แคชตามคีย์ */
function blob(key: string, stops: [number, string][], size = 64): HTMLCanvasElement {
  const hit = spriteCache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) gr.addColorStop(o, col);
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  spriteCache.set(key, c);
  return c;
}

/** แสงวาบขาวทอง (การ์ดแตกแบบทั่วไป) */
const PLAIN_CORE = () => blob('plain-core', [[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,252,235,0.9)'], [0.6, 'rgba(255,225,150,0.4)'], [1, 'rgba(255,200,100,0)']]);

/** ไฟ: แกนขาวเหลือง → เปลวส้ม → ถ่านแดง → ควัน (ไล่ตามอายุ) */
const FIRE = {
  core: () => blob('fire-core', [[0, 'rgba(255,255,240,1)'], [0.3, 'rgba(255,236,150,0.95)'], [0.6, 'rgba(255,170,40,0.45)'], [1, 'rgba(255,120,0,0)']]),
  flame: () => blob('fire-flame', [[0, 'rgba(255,220,120,0.95)'], [0.35, 'rgba(255,140,30,0.75)'], [0.7, 'rgba(230,60,10,0.3)'], [1, 'rgba(180,20,0,0)']]),
  ember: () => blob('fire-ember', [[0, 'rgba(255,120,40,0.9)'], [0.45, 'rgba(200,40,10,0.5)'], [1, 'rgba(120,10,0,0)']]),
  smoke: () => blob('fire-smoke', [[0, 'rgba(60,40,36,0.5)'], [0.5, 'rgba(40,28,26,0.25)'], [1, 'rgba(20,14,12,0)']]),
};

/** น้ำ: แกนขาวฟ้า → สายน้ำฟ้า → น้ำเงินเข้ม → ละอองน้ำ */
const WATER = {
  core: () => blob('water-core', [[0, 'rgba(245,255,255,1)'], [0.3, 'rgba(190,240,255,0.95)'], [0.6, 'rgba(90,190,255,0.45)'], [1, 'rgba(30,120,255,0)']]),
  flame: () => blob('water-body', [[0, 'rgba(180,235,255,0.95)'], [0.35, 'rgba(70,175,255,0.75)'], [0.7, 'rgba(25,105,230,0.3)'], [1, 'rgba(10,60,190,0)']]),
  ember: () => blob('water-tail', [[0, 'rgba(60,150,255,0.85)'], [0.45, 'rgba(20,80,200,0.45)'], [1, 'rgba(10,40,140,0)']]),
  smoke: () => blob('water-mist', [[0, 'rgba(215,240,255,0.45)'], [0.5, 'rgba(180,220,255,0.22)'], [1, 'rgba(160,210,255,0)']]),
};

/** ลม: แกนขาวใส → เขียวมรกตอ่อน → มรกตเข้ม → ไอลมขาวจาง */
const WIND = {
  core: () => blob('wind-core', [[0, 'rgba(250,255,250,1)'], [0.3, 'rgba(215,255,228,0.9)'], [0.6, 'rgba(120,235,165,0.4)'], [1, 'rgba(50,200,120,0)']]),
  flame: () => blob('wind-body', [[0, 'rgba(225,255,235,0.85)'], [0.35, 'rgba(130,240,175,0.55)'], [0.7, 'rgba(50,190,115,0.22)'], [1, 'rgba(20,140,80,0)']]),
  ember: () => blob('wind-tail', [[0, 'rgba(90,220,145,0.7)'], [0.45, 'rgba(40,170,100,0.35)'], [1, 'rgba(20,120,70,0)']]),
  smoke: () => blob('wind-mist', [[0, 'rgba(235,255,240,0.4)'], [0.5, 'rgba(200,245,215,0.18)'], [1, 'rgba(190,240,210,0)']]),
};
/** ความมืด: แกนม่วงอ่อนเกือบขาว → ม่วงแดง → ม่วงเข้ม · เงา = ดำม่วง (วาดทับแบบปกติ ไม่บวกแสง) */
const DARK = {
  core: () => blob('dark-core', [[0, 'rgba(250,235,255,1)'], [0.3, 'rgba(225,160,255,0.9)'], [0.6, 'rgba(160,60,230,0.45)'], [1, 'rgba(90,20,160,0)']]),
  flame: () => blob('dark-body', [[0, 'rgba(210,130,255,0.85)'], [0.35, 'rgba(150,60,220,0.55)'], [0.7, 'rgba(90,25,160,0.22)'], [1, 'rgba(50,10,100,0)']]),
  ember: () => blob('dark-tail', [[0, 'rgba(170,70,240,0.75)'], [0.45, 'rgba(100,30,170,0.4)'], [1, 'rgba(50,10,100,0)']]),
  smoke: () => blob('dark-shade', [[0, 'rgba(16,4,28,0.88)'], [0.45, 'rgba(30,8,50,0.6)'], [0.75, 'rgba(45,12,75,0.25)'], [1, 'rgba(50,14,85,0)']]),
};
/** สีเส้นความมืด (แกนม่วงแดงสว่าง / ขอบม่วง / ตัวเงาดำม่วง) */
const DARK_LINE = { core: 'rgba(245,200,255,1)', mid: 'rgba(190,90,255,1)', glow: 'rgba(150,50,230,1)', body: 'rgba(14,4,24,1)' } as const;
/** ทรงกลมความมืด: หนามคริสตัลม่วงแดงสด */
const ORB_SPIKE = { core: 'rgba(255,200,250,1)', main: 'rgba(240,70,220,1)', glow: 'rgba(200,40,200,1)' } as const;
/** สุ่มแบบคงที่ตามเลข (หนามแต่ละแท่งได้มุม/ความยาวเดิมทุกเฟรม) */
const hash1 = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** เด้งเกินแล้วกลับ (0..1 → 0..1 · k = แรงเด้ง) */
function backOut(u: number, k = 1.7) {
  const x = Math.min(1, Math.max(0, u)) - 1;
  return 1 + (k + 1) * x * x * x + k * x * x;
}

/**
 * ก้อนพลังงานความมืด (เจ้าของโปรเจกต์: เดิมดูเป็นลูกบอลกลม ๆ ไม่ใช่ก้อนพลังงาน)
 *  ขอบไม่กลมเป๊ะ กระเพื่อมตลอด (ผลรวมคลื่นหลายความถี่) · ตัวโปร่งแสง (เห็นสนามลาง ๆ) · ข้างในพลาสมาปั่นป่วน (ก้อนแสง/ก้อนมืดหมุนสวนกัน)
 *  + เส้นพลังงานแวบ · ขอบเรืองแบบแสงไฟฟ้า (สว่างไม่เท่ากันรอบวง กระพริบ) · เปลวพลังงานพลิ้วออกจากผิว · แกนขาวเต้น · ไม่มีจุดเงาสะท้อนแบบลูกบอล
 * dim 0..1 = มืดลงตอนจะแตก · tm = เวลา (ms) ของก้อนนี้
 */
function drawOrb(g: CanvasRenderingContext2D, x: number, y: number, R: number, alpha: number, core: number, _sheen: number, dim: number, tm: number) {
  if (alpha <= 0.002 || R <= 1) return;
  const N = 56;
  const rAt = (th: number) => R * (1 + 0.05 * Math.sin(3 * th + tm / 260) + 0.032 * Math.sin(5 * th - tm / 170 + 1.3) + 0.02 * Math.sin(9 * th + tm / 110 + 2.1));
  const outline = (k = 1) => {
    g.beginPath();
    for (let i = 0; i <= N; i++) {
      const th = (i / N) * Math.PI * 2;
      const r = rAt(th) * k;
      if (i) g.lineTo(x + Math.cos(th) * r, y + Math.sin(th) * r);
      else g.moveTo(x + Math.cos(th) * r, y + Math.sin(th) * r);
    }
    g.closePath();
  };
  const glowS = DARK.flame();
  const darkS = DARK.smoke();
  g.save();
  // เรืองรอบนอก (เต้น)
  g.globalCompositeOperation = 'lighter';
  const hr = R * (1.5 + 0.08 * Math.sin(tm / 110));
  const halo = g.createRadialGradient(x, y, R * 0.7, x, y, hr);
  halo.addColorStop(0, 'rgba(170,60,240,0.5)');
  halo.addColorStop(0.5, 'rgba(140,40,220,0.2)');
  halo.addColorStop(1, 'rgba(120,30,200,0)');
  g.globalAlpha = alpha * (1 - dim * 0.6);
  g.fillStyle = halo;
  g.beginPath();
  g.arc(x, y, hr, 0, Math.PI * 2);
  g.fill();
  // ตัวก้อน: โปร่งแสง กลางม่วงเข้มโปร่ง → ขอบม่วงสว่างกว่า (พลังงานหนาที่ขอบ)
  g.globalCompositeOperation = 'source-over';
  const body = g.createRadialGradient(x, y, R * 0.1, x, y, R * 1.05);
  // ทึบ (ในคลิปอ้างอิงเป็นก้อนสีทึบ · เจ้าของโปรเจกต์ · เดิมโปร่งแสง)
  body.addColorStop(0, `rgb(${Math.round(115 - 55 * dim)},${Math.round(40 - 25 * dim)},${Math.round(195 - 90 * dim)})`);
  body.addColorStop(0.6, `rgb(${Math.round(68 - 30 * dim)},${Math.round(16 - 8 * dim)},${Math.round(130 - 60 * dim)})`);
  body.addColorStop(0.92, 'rgb(40,8,82)');
  body.addColorStop(1, 'rgb(70,20,130)');
  g.globalAlpha = alpha;
  g.fillStyle = body;
  outline();
  g.fill();
  // ข้างใน: พลาสมาปั่นป่วน (ก้อนแสงม่วง + ก้อนมืด หมุนสวนกันคนละรัศมี) + เส้นพลังงานแวบ · ตัดให้อยู่ในก้อน
  g.save();
  outline(0.98);
  g.clip();
  for (let j = 0; j < 9; j++) {
    const a = (tm / (520 + j * 90)) * (j % 2 ? -1 : 1) + j * 2.1;
    const rr = R * (0.15 + 0.08 * (j % 5) + 0.05 * Math.sin(tm / 300 + j));
    const sz = R * (0.7 + 0.25 * Math.sin(tm / 240 + j * 1.3));
    const bx = x + Math.cos(a) * rr;
    const by = y + Math.sin(a) * rr;
    if (j % 3 === 2) {
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = alpha * (0.35 + 0.25 * dim);
      g.drawImage(darkS, bx - sz / 2, by - sz / 2, sz, sz);
    } else {
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = alpha * 0.28 * (1 - dim * 0.7);
      g.drawImage(glowS, bx - sz / 2, by - sz / 2, sz, sz);
    }
  }
  // เส้นพลังงาน: โค้งสั้นสว่างแวบขึ้นแล้วหาย (คนละตำแหน่งตามรอบเวลา)
  g.globalCompositeOperation = 'lighter';
  g.lineCap = 'round';
  for (let j = 0; j < 6; j++) {
    const cyc = (tm / 340 + j / 6) % 1;
    const seed = Math.floor(tm / 340 + j / 6) * 7.7 + j;
    const a0 = hash1(seed) * Math.PI * 2;
    const r0 = R * (0.25 + 0.55 * hash1(seed + 1));
    const span = 0.6 + 0.8 * hash1(seed + 2);
    g.globalAlpha = alpha * Math.sin(Math.PI * cyc) * 0.4 * (1 - dim * 0.8);
    g.strokeStyle = 'rgba(200,130,255,1)';
    g.lineWidth = R * 0.02;
    g.beginPath();
    for (let k = 0; k <= 6; k++) {
      const ff = k / 6;
      const aa = a0 + span * ff;
      const rj = r0 * (1 + 0.12 * Math.sin(ff * 9 + seed));
      if (k) g.lineTo(x + Math.cos(aa) * rj, y + Math.sin(aa) * rj);
      else g.moveTo(x + Math.cos(aa) * rj, y + Math.sin(aa) * rj);
    }
    g.stroke();
  }
  g.restore();
  // ขอบเรืองแบบแสงไฟฟ้า: สว่างไม่เท่ากันรอบวง + กระพริบ (วาดทีละช่วง)
  g.globalCompositeOperation = 'lighter';
  g.lineCap = 'round';
  for (let i = 0; i < N; i++) {
    const t0 = (i / N) * Math.PI * 2;
    const t1 = ((i + 1) / N) * Math.PI * 2;
    const fl = 0.5 + 0.5 * Math.sin(t0 * 6 + tm / 55) * Math.sin(t0 * 2.5 - tm / 90);
    const r0 = rAt(t0);
    const r1 = rAt(t1);
    for (const [col, wd, al] of [[DARK_LINE.glow, 0.16, 0.3], [ORB_SPIKE.main, 0.05, 0.55], [ORB_SPIKE.core, 0.016, 0.75]] as const) {
      g.globalAlpha = alpha * al * (0.35 + 0.65 * fl) * (1 - dim * 0.5);
      g.strokeStyle = col;
      g.lineWidth = R * wd;
      g.beginPath();
      g.moveTo(x + Math.cos(t0) * r0, y + Math.sin(t0) * r0);
      g.lineTo(x + Math.cos(t1) * r1, y + Math.sin(t1) * r1);
      g.stroke();
    }
  }
  // เปลวพลังงานพลิ้วออกจากผิว (ลิ้นแสงโค้งสั้น ๆ เกิด-ยืด-จาง ไหลไปตามการหมุน)
  for (let j = 0; j < 14; j++) {
    const cyc = (tm / 420 + j / 14) % 1;
    const seed = Math.floor(tm / 420 + j / 14) * 3.3 + j * 1.7;
    const th = hash1(seed) * Math.PI * 2 + cyc * 0.5;
    const rb = rAt(th);
    const L = R * (0.12 + 0.18 * hash1(seed + 4)) * Math.sin(Math.PI * cyc);
    const pts: [number, number][] = [];
    for (let k = 0; k <= 5; k++) {
      const ff = k / 5;
      const aa = th + ff * 0.35;
      const rr = rb + L * ff;
      pts.push([x + Math.cos(aa) * rr, y + Math.sin(aa) * rr]);
    }
    for (let k = 0; k < 5; k++) {
      const ff = 1 - k / 5;
      g.globalAlpha = alpha * Math.sin(Math.PI * cyc) * 0.75 * ff * (1 - dim);
      g.strokeStyle = k < 2 ? ORB_SPIKE.core : ORB_SPIKE.main;
      g.lineWidth = R * 0.035 * ff;
      g.beginPath();
      g.moveTo(pts[k]![0], pts[k]![1]);
      g.lineTo(pts[k + 1]![0], pts[k + 1]![1]);
      g.stroke();
    }
  }
  // แกนขาวเรืองตรงกลาง (เต้นเป็นจังหวะ)
  if (core > 0.002) {
    const cr = R * (0.42 + 0.05 * Math.sin(tm / 95));
    const cg = g.createRadialGradient(x, y, 0, x, y, cr);
    cg.addColorStop(0, 'rgba(255,255,255,1)');
    cg.addColorStop(0.3, 'rgba(240,200,255,0.8)');
    cg.addColorStop(1, 'rgba(160,80,240,0)');
    g.globalAlpha = alpha * core * (0.85 + 0.15 * Math.sin(tm / 70));
    g.fillStyle = cg;
    g.beginPath();
    g.arc(x, y, cr, 0, Math.PI * 2);
    g.fill();
  }
  // ประกายเล็ก ๆ วนรอบผิว
  for (let i = 0; i < 12; i++) {
    const a = (tm / 650) * (1 + (i % 3) * 0.35) * (i % 2 ? 1 : -1) + i * 0.52;
    const r = rAt(a) * (1.06 + 0.07 * Math.sin(tm / 210 + i * 1.9));
    const sz = R * (0.018 + 0.012 * Math.sin(tm / 90 + i));
    g.globalAlpha = alpha * 0.85 * (1 - dim);
    g.fillStyle = i % 3 ? ORB_SPIKE.main : ORB_SPIKE.core;
    g.beginPath();
    g.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, Math.max(0.6, sz), 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}
/**
 * หนามคริสตัลรอบขอบทรงกลม: แต่ละแท่งพุ่งไม่พร้อมกัน (หน่วงสุ่ม) · พุ่งแบบเด้งเกิน → ค้าง (นานต่างกัน) → หดแบบเร่ง · ปลายส่ายเบา ๆ · ประกายที่ปลายตอนพุ่งสุด
 * age = ms นับจากเริ่มพุ่ง
 */
function drawSpikes(g: CanvasRenderingContext2D, x: number, y: number, R: number, n: number, age: number, alpha: number, rot: number, seed: number) {
  if (alpha <= 0.002 || age <= 0) return;
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const la = age - hash1(seed + i * 2.9) * 110;
    if (la <= 0) continue;
    const grow = backOut(Math.min(1, la / 150), 2.2);
    const holdEnd = 170 + hash1(seed + i * 4.3) * 150;
    const ret = la > holdEnd ? easeIn(Math.min(1, (la - holdEnd) / 220)) : 0;
    const ext = grow * (1 - ret);
    if (ext <= 0.002) continue;
    const a = rot + (i / n) * Math.PI * 2 + (hash1(seed + i) - 0.5) * 0.5 + Math.sin(age / 70 + i) * 0.035 * (1 - ret);
    const L = R * (0.55 + 0.6 * hash1(seed + i * 7.3)) * ext;
    const r0 = R * (0.78 + 0.12 * hash1(seed + i * 3.1));
    const bw = R * 0.04 * (0.7 + 0.6 * hash1(seed + i * 5.7)) * (1 - 0.4 * ret);
    const cs = Math.cos(a);
    const sn = Math.sin(a);
    const bx = x + cs * r0;
    const by = y + sn * r0;
    const tx = x + cs * (r0 + L);
    const ty = y + sn * (r0 + L);
    for (const [col, k, al] of [[ORB_SPIKE.glow, 1.9, 0.35], [ORB_SPIKE.main, 1, 0.95], [ORB_SPIKE.core, 0.35, 0.9]] as const) {
      g.globalAlpha = alpha * al;
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(bx - sn * bw * k, by + cs * bw * k);
      g.lineTo(tx, ty);
      g.lineTo(bx + sn * bw * k, by - cs * bw * k);
      g.closePath();
      g.fill();
    }
    // ประกายที่ปลายตอนพุ่งออก
    if (la < 280) {
      const pr = R * 0.09 * (1 - la / 280);
      const pg = g.createRadialGradient(tx, ty, 0, tx, ty, pr * 2.5);
      pg.addColorStop(0, 'rgba(255,235,255,1)');
      pg.addColorStop(1, 'rgba(240,90,230,0)');
      g.globalAlpha = alpha * (1 - la / 280);
      g.fillStyle = pg;
      g.beginPath();
      g.arc(tx, ty, pr * 2.5, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.restore();
}
/** แสง: ขาวบริสุทธิ์ → ทองอ่อน → ฟ้าจาง (สีรุ้งเฉพาะตอนหักเหผ่านผลึก) */
const LIGHT = {
  core: () => blob('light-core', [[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,252,235,0.95)'], [0.6, 'rgba(255,236,180,0.45)'], [1, 'rgba(255,225,150,0)']]),
  flame: () => blob('light-body', [[0, 'rgba(255,255,250,0.9)'], [0.35, 'rgba(255,245,215,0.55)'], [0.7, 'rgba(225,235,255,0.2)'], [1, 'rgba(200,220,255,0)']]),
  ember: () => blob('light-tail', [[0, 'rgba(235,245,255,0.75)'], [0.45, 'rgba(200,225,255,0.35)'], [1, 'rgba(180,210,255,0)']]),
  smoke: () => blob('light-mist', [[0, 'rgba(255,252,240,0.35)'], [0.5, 'rgba(250,245,230,0.15)'], [1, 'rgba(245,240,225,0)']]),
};
const LIGHT_LINE = { core: 'rgba(255,255,255,1)', gold: 'rgba(255,232,165,1)', sky: 'rgba(195,225,255,1)' } as const;
/** สีรุ้งจาง (แสงหักเหผ่านผลึก) */
const rainbow = (h: number, l = 82) => `hsl(${((h % 360) + 360) % 360},100%,${l}%)`;
/** ประกายแฉก (n แฉก ยาวสลับสั้น) + แกนเรือง · ext 0..1 = ความยาวแฉก */
function drawStarBurst(g: CanvasRenderingContext2D, x: number, y: number, R: number, n: number, rot: number, alpha: number, ext = 1) {
  if (alpha <= 0.002 || R <= 0.5 || ext <= 0.002) return;
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.globalCompositeOperation = 'lighter';
  const core = LIGHT.core();
  g.globalAlpha = alpha * 0.9;
  g.drawImage(core, -R * 0.55, -R * 0.55, R * 1.1, R * 1.1);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const L = R * (i % 2 ? 0.55 : 1) * ext;
    const bw = R * (i % 2 ? 0.05 : 0.075);
    const cs = Math.cos(a);
    const sn = Math.sin(a);
    for (const [col, k, al] of [[LIGHT_LINE.gold, 2.2, 0.35], [LIGHT_LINE.core, 1, 1]] as const) {
      g.globalAlpha = alpha * al;
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(-sn * bw * k, cs * bw * k);
      g.lineTo(cs * L, sn * L);
      g.lineTo(sn * bw * k, -cs * bw * k);
      g.lineTo(-cs * bw * k * 1.5, -sn * bw * k * 1.5);
      g.closePath();
      g.fill();
    }
  }
  g.restore();
}
/** ผลึกปริซึม: หกเหลี่ยมยาวปลายแหลม ตัวใสขาว ขอบสีรุ้ง (hue) + เส้นเหลี่ยมกลาง */
function drawPrism(g: CanvasRenderingContext2D, x: number, y: number, size: number, rot: number, alpha: number, hue: number) {
  if (alpha <= 0.002 || size <= 0.3) return;
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  const L = size;
  const Wd = size * 0.38;
  const path = () => {
    g.beginPath();
    g.moveTo(L, 0);
    g.lineTo(L * 0.35, -Wd);
    g.lineTo(-L * 0.55, -Wd * 0.8);
    g.lineTo(-L, 0);
    g.lineTo(-L * 0.55, Wd * 0.8);
    g.lineTo(L * 0.35, Wd);
    g.closePath();
  };
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = alpha * 0.35;
  g.fillStyle = 'rgba(235,245,255,1)';
  path();
  g.fill();
  g.globalAlpha = alpha * 0.95;
  g.strokeStyle = rainbow(hue);
  g.lineWidth = Math.max(0.8, size * 0.09);
  g.lineJoin = 'round';
  path();
  g.stroke();
  g.globalAlpha = alpha * 0.8;
  g.strokeStyle = LIGHT_LINE.core;
  g.lineWidth = Math.max(0.6, size * 0.05);
  g.beginPath();
  g.moveTo(L * 0.9, 0);
  g.lineTo(-L * 0.9, 0);
  g.stroke();
  g.restore();
}
/** ศักดิ์สิทธิ์: ขาวครีม → ทอง → อำพัน (อุ่น ต่างจากขาวเย็นของ Light) */
const DIVINE = {
  core: () => blob('divine-core', [[0, 'rgba(255,253,240,1)'], [0.3, 'rgba(255,238,180,0.95)'], [0.6, 'rgba(255,200,90,0.45)'], [1, 'rgba(240,160,40,0)']]),
  flame: () => blob('divine-body', [[0, 'rgba(255,240,190,0.9)'], [0.35, 'rgba(255,205,100,0.6)'], [0.7, 'rgba(235,160,50,0.22)'], [1, 'rgba(210,130,30,0)']]),
  ember: () => blob('divine-tail', [[0, 'rgba(255,195,90,0.75)'], [0.45, 'rgba(225,145,40,0.35)'], [1, 'rgba(190,110,20,0)']]),
  smoke: () => blob('divine-dust', [[0, 'rgba(255,235,170,0.4)'], [0.5, 'rgba(250,215,130,0.16)'], [1, 'rgba(240,200,110,0)']]),
};
const GOLD = { hi: 'rgba(255,250,225,1)', gold: 'rgba(255,210,95,1)', deep: 'rgba(235,165,45,1)' } as const;
/** ขนนก: ก้านโค้ง + แพขนสองข้าง (ครีมทอง ขอบนุ่ม) · พลิกไปมาด้วยการบีบแกนกว้าง (flip) = หมุนในอากาศแบบ 3 มิติ */
function drawFeather(g: CanvasRenderingContext2D, x: number, y: number, size: number, rot: number, flip: number, alpha: number) {
  if (alpha <= 0.002 || size <= 0.4) return;
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(0.3 + 0.7 * Math.abs(Math.cos(flip)), 1);
  const L = size;
  const Wd = size * 0.32;
  const vane = () => {
    g.beginPath();
    g.moveTo(0, -L);
    g.bezierCurveTo(Wd * 1.1, -L * 0.6, Wd * 1.05, L * 0.3, Wd * 0.15, L * 0.75);
    g.lineTo(0, L * 0.6);
    g.lineTo(-Wd * 0.15, L * 0.75);
    g.bezierCurveTo(-Wd * 1.05, L * 0.3, -Wd * 0.95, -L * 0.55, 0, -L);
    g.closePath();
  };
  const gr = g.createLinearGradient(0, -L, 0, L);
  gr.addColorStop(0, 'rgba(255,252,240,1)');
  gr.addColorStop(0.6, 'rgba(255,228,160,1)');
  gr.addColorStop(1, 'rgba(240,185,80,0.6)');
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = alpha * 0.35;
  g.fillStyle = GOLD.gold;
  g.beginPath();
  g.ellipse(0, 0, Wd * 1.6, L * 1.15, 0, 0, Math.PI * 2);
  g.fill();
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = alpha * 0.92;
  g.fillStyle = gr;
  vane();
  g.fill();
  // ก้าน + ริ้วขนเฉียง
  g.globalAlpha = alpha * 0.8;
  g.strokeStyle = 'rgba(215,150,50,1)';
  g.lineWidth = Math.max(0.6, size * 0.05);
  g.beginPath();
  g.moveTo(0, -L * 0.95);
  g.quadraticCurveTo(Wd * 0.12, 0, 0, L * 1.05);
  g.stroke();
  g.globalAlpha = alpha * 0.35;
  g.lineWidth = Math.max(0.5, size * 0.025);
  for (let i = 1; i <= 4; i++) {
    const yy = -L * 0.75 + (i / 5) * L * 1.3;
    g.beginPath();
    g.moveTo(0, yy);
    g.lineTo(Wd * 0.8, yy - L * 0.18);
    g.moveTo(0, yy);
    g.lineTo(-Wd * 0.8, yy - L * 0.18);
    g.stroke();
  }
  g.restore();
}
/** วงรัศมีทอง: วงรีบาง (มุมมองเอียง · tilt = แกนยาว) เรืองนุ่ม + จุดแสงวิ่งรอบวง */
function drawHalo(g: CanvasRenderingContext2D, x: number, y: number, R: number, tilt: number, squash: number, alpha: number, tm: number, thick = 1) {
  if (alpha <= 0.002 || R <= 0.5) return;
  g.save();
  g.translate(x, y);
  g.rotate(tilt);
  g.scale(1, squash);
  g.globalCompositeOperation = 'lighter';
  for (const [col, wd, al] of [[GOLD.deep, 0.22, 0.3], [GOLD.gold, 0.09, 0.85], [GOLD.hi, 0.03, 1]] as const) {
    g.globalAlpha = alpha * al;
    g.strokeStyle = col;
    g.lineWidth = R * wd * thick / Math.max(0.3, squash * 0.5 + 0.5);
    g.beginPath();
    g.arc(0, 0, R, 0, Math.PI * 2);
    g.stroke();
  }
  for (let i = 0; i < 3; i++) {
    const a = tm / 380 + (i / 3) * Math.PI * 2;
    g.globalAlpha = alpha;
    g.fillStyle = GOLD.hi;
    g.beginPath();
    g.arc(Math.cos(a) * R, Math.sin(a) * R, R * 0.06, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}
/** วงอักขระทองลายโค้ง (วงพิธี): วงคู่ + แถบคลื่นโค้งระหว่างวง + อักขระโค้ง (ครึ่งวง/ตะขอ) รอบวง · แบนตามพื้น · หมุน */
function drawRuneCircle(g: CanvasRenderingContext2D, x: number, y: number, R: number, rot: number, alpha: number, squash = 0.34) {
  if (alpha <= 0.002 || R <= 1) return;
  g.save();
  g.translate(x, y);
  g.scale(1, squash);
  g.globalCompositeOperation = 'lighter';
  g.lineCap = 'round';
  for (const [rr, wd, col] of [[1, 0.035, GOLD.gold], [0.8, 0.022, GOLD.hi], [0.45, 0.025, GOLD.gold]] as const) {
    g.globalAlpha = alpha * 0.85;
    g.strokeStyle = col;
    g.lineWidth = R * wd;
    g.beginPath();
    g.arc(0, 0, R * rr, 0, Math.PI * 2);
    g.stroke();
  }
  // แถบคลื่นโค้งระหว่างวงนอก (หมุนตาม rot)
  g.globalAlpha = alpha * 0.7;
  g.strokeStyle = GOLD.gold;
  g.lineWidth = R * 0.018;
  g.beginPath();
  for (let i = 0; i <= 96; i++) {
    const a = rot + (i / 96) * Math.PI * 2;
    const rr = R * (0.9 + 0.045 * Math.sin(a * 12));
    if (i) g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  g.stroke();
  // อักขระโค้ง (หมุนสวน): ครึ่งวงเล็ก + ตะขอ สลับกัน
  for (let i = 0; i < 12; i++) {
    const a = -rot * 0.7 + (i / 12) * Math.PI * 2;
    const cx = Math.cos(a) * R * 0.625;
    const cy = Math.sin(a) * R * 0.625;
    g.globalAlpha = alpha * 0.85;
    g.strokeStyle = i % 2 ? GOLD.hi : GOLD.gold;
    g.lineWidth = R * 0.02;
    g.beginPath();
    if (i % 2) g.arc(cx, cy, R * 0.055, a, a + Math.PI);
    else {
      g.arc(cx, cy, R * 0.045, a + Math.PI * 0.5, a + Math.PI * 1.8);
      g.lineTo(cx + Math.cos(a) * R * 0.07, cy + Math.sin(a) * R * 0.07);
    }
    g.stroke();
  }
  g.restore();
}
/** ปีกแสงทอง: ขนปีกหลัก 6 เส้นกางเป็นพัดจากโคน (ยาวไล่ระดับ) · side = ซ้าย/ขวา · open 0..1 · flap = มุมกระพือ */
function drawWing(g: CanvasRenderingContext2D, x: number, y: number, baseAng: number, side: number, size: number, open: number, flap: number, alpha: number) {
  if (alpha <= 0.002 || size <= 1 || open <= 0.01) return;
  g.save();
  g.translate(x, y);
  g.rotate(baseAng);
  g.scale(side, 1);
  g.globalCompositeOperation = 'lighter';
  g.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const f = i / 5;
    const a = (-0.25 - f * 1.15) * open + flap * (0.6 + 0.4 * f);
    const L = size * (0.55 + 0.45 * Math.sin(Math.PI * (0.3 + 0.6 * f))) * (0.6 + 0.4 * open);
    const ex = Math.cos(a) * L;
    const ey = Math.sin(a) * L;
    const mx = Math.cos(a + 0.18) * L * 0.55;
    const my = Math.sin(a + 0.18) * L * 0.55;
    for (const [col, wd, al] of [[GOLD.deep, 0.16, 0.3], [GOLD.gold, 0.08, 0.7], [GOLD.hi, 0.025, 0.95]] as const) {
      g.globalAlpha = alpha * al * (1 - f * 0.25);
      g.strokeStyle = col;
      g.lineWidth = size * wd * (1 - 0.35 * f);
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(mx, my, ex, ey);
      g.stroke();
    }
  }
  g.restore();
}
/** สีเส้นลม (แกนขาวใส / ขอบมรกต / เรืองมรกตเข้ม) */
const WIND_LINE = { core: 'rgba(245,255,248,1)', mid: 'rgba(150,245,190,1)', glow: 'rgba(50,200,120,1)' } as const;

/**
 * ใบไม้ (วาดเป็นรูปทรง ไม่ใช่ภาพ): ใบรีปลายแหลม + เส้นกลางใบ · พลิกไปมาด้วยการบีบแกนกว้าง (scaleX = cos) = ใบหมุนในอากาศแบบ 3 มิติ
 * shade 0..1 = เขียวอ่อน → มรกตเข้ม
 */
function drawLeaf(g: CanvasRenderingContext2D, x: number, y: number, size: number, rot: number, flip: number, shade: number, alpha: number) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(0.25 + 0.75 * Math.abs(Math.cos(flip)), 1);
  g.globalAlpha = alpha;
  // ด้านหน้า/หลังใบสว่างต่างกัน (พลิกแล้วเห็นอีกด้าน)
  const front = Math.cos(flip) >= 0;
  const r = Math.round(120 - 70 * shade + (front ? 30 : 0));
  const gg = Math.round(235 - 50 * shade + (front ? 15 : 0));
  const b = Math.round(150 - 60 * shade + (front ? 20 : 0));
  g.fillStyle = `rgb(${r},${gg},${b})`;
  g.beginPath();
  g.moveTo(0, -size);
  g.quadraticCurveTo(size * 0.62, -size * 0.2, 0, size);
  g.quadraticCurveTo(-size * 0.62, -size * 0.2, 0, -size);
  g.fill();
  g.strokeStyle = front ? 'rgba(235,255,235,0.7)' : 'rgba(30,110,60,0.6)';
  g.lineWidth = Math.max(0.6, size * 0.08);
  g.beginPath();
  g.moveTo(0, -size * 0.85);
  g.lineTo(0, size * 0.95);
  g.stroke();
  g.restore();
}

/**
 * สไตล์ FX ตอนโจมตีของแต่ละธาตุ: ภาพอนุภาค (แกน/ตัว/หาง/ควัน) + ทิศลอย + สีสะเก็ด/วงคลื่น/ขอบจอ
 * rise: 1 = ลอยขึ้น (เปลวไฟ) · ติดลบ = ตกลง (ละอองน้ำ) · splash = ตอนชนมีน้ำกระเซ็น + วงคลื่นน้ำ 3 วง
 */
type FxStyle = {
  sprites: () => { core: HTMLCanvasElement; flame: HTMLCanvasElement; ember: HTMLCanvasElement; smoke: HTMLCanvasElement };
  rise: number;
  spark: [string, string];
  ring: string;
  vignette: [string, string];
  /** ควันเข้ม (ไฟ) วาดทับปกติ · ละอองสว่าง (น้ำ) วาดแบบบวกแสง */
  smokeOp: GlobalCompositeOperation;
  splash?: boolean;
};
const FX_STYLE: Partial<Record<AttackElement, FxStyle>> = {
  Fire: { sprites: () => ({ core: FIRE.core(), flame: FIRE.flame(), ember: FIRE.ember(), smoke: FIRE.smoke() }), rise: 1, spark: ['rgba(255,245,200,1)', 'rgba(255,170,60,1)'], ring: 'rgba(255,190,90,1)', vignette: ['rgba(255,90,0,0)', 'rgba(255,70,0,0.5)'], smokeOp: 'source-over' },
  Water: { sprites: () => ({ core: WATER.core(), flame: WATER.flame(), ember: WATER.ember(), smoke: WATER.smoke() }), rise: -0.7, spark: ['rgba(235,250,255,1)', 'rgba(110,200,255,1)'], ring: 'rgba(150,220,255,1)', vignette: ['rgba(0,120,255,0)', 'rgba(20,110,255,0.45)'], smokeOp: 'lighter', splash: true },
  Wind: { sprites: () => ({ core: WIND.core(), flame: WIND.flame(), ember: WIND.ember(), smoke: WIND.smoke() }), rise: 0.2, spark: ['rgba(245,255,248,1)', 'rgba(140,240,180,1)'], ring: 'rgba(175,250,205,1)', vignette: ['rgba(40,200,110,0)', 'rgba(30,190,100,0.42)'], smokeOp: 'lighter' },
  Dark: { sprites: () => ({ core: DARK.core(), flame: DARK.flame(), ember: DARK.ember(), smoke: DARK.smoke() }), rise: 0.25, spark: ['rgba(250,225,255,1)', 'rgba(195,100,255,1)'], ring: 'rgba(200,120,255,1)', vignette: ['rgba(40,0,70,0)', 'rgba(30,0,55,0.6)'], smokeOp: 'source-over' },
  Light: { sprites: () => ({ core: LIGHT.core(), flame: LIGHT.flame(), ember: LIGHT.ember(), smoke: LIGHT.smoke() }), rise: 0.3, spark: ['rgba(255,255,255,1)', 'rgba(255,230,160,1)'], ring: 'rgba(255,240,195,1)', vignette: ['rgba(255,250,230,0)', 'rgba(255,245,215,0.45)'], smokeOp: 'lighter' },
  Divine: { sprites: () => ({ core: DIVINE.core(), flame: DIVINE.flame(), ember: DIVINE.ember(), smoke: DIVINE.smoke() }), rise: 0.6, spark: ['rgba(255,250,225,1)', 'rgba(255,200,80,1)'], ring: 'rgba(255,215,110,1)', vignette: ['rgba(255,220,120,0)', 'rgba(255,205,90,0.42)'], smokeOp: 'lighter' },
};

/** เส้นโค้งเรียวจากหัว (หนา สว่าง) → หาง (บาง จาง) ตามจุดที่ให้ · glow = เรืองกว้างใต้เส้น */
function taperLine(g: CanvasRenderingContext2D, pts: [number, number][], width: number, alpha: number, glow = true) {
  const n = pts.length - 1;
  if (n < 1 || alpha <= 0.002) return;
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const f = 1 - i / n;
    const [x0, y0] = pts[i]!;
    const [x1, y1] = pts[i + 1]!;
    if (glow) {
      g.globalAlpha = alpha * f * 0.28;
      g.strokeStyle = WIND_LINE.glow;
      g.lineWidth = width * (0.5 + 1.6 * f);
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.stroke();
    }
    g.globalAlpha = alpha * Math.pow(f, 0.8);
    g.strokeStyle = i < n * 0.35 ? WIND_LINE.core : WIND_LINE.mid;
    g.lineWidth = width * (0.25 + 0.75 * f);
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
  }
}

// ---------------------------------------------------------------- particles

type Part = {
  /** จุดเริ่ม (px canvas) */
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** แรงหน่วง (ต่อวินาที) · แรงลอยขึ้น/ตกลง (px/s²) */
  drag: number;
  lift: number;
  born: number;
  life: number;
  size: number;
  /** ขนาดตามอายุ: โต → หด */
  grow: number;
  a: number;
  /** ชนิดการวาด */
  /** wrap = เปลวที่ยึดติดตัวการ์ด (ตำแหน่งคิดจากการ์ดทุกเฟรม: r0 = ตำแหน่งตามแนวการ์ด × สูง · th0 = ด้านข้าง × กว้าง · spin = ระยะไหลไปท้าย) */
  /** drop = หยดน้ำ (เม็ดกลม + ไฮไลต์ + หางตามทิศที่วิ่ง) · bubble = ฟองอากาศ (วงใส ลอยขึ้น) */
  /** leaf = ใบไม้ปลิว (พลิก/ส่าย · r0 มี = หมุนวนรอบการ์ดแบบ orbit) · slash = ใบมีดลมตัดผ่านจุดชน (th0 = มุม · size = ความยาว) · gust = เส้นลมโค้งหมุนกางออก (th0 = มุมเริ่ม · spin = ทิศหมุน) */
  /** orb = ทรงกลมความมืดที่จุดชน (ก่อตัว + หนามคริสตัล + ค้าง r0 ms แล้วหดหาย · ไม่ทำลาย) */
  kind: 'flame' | 'spark' | 'smoke' | 'orbit' | 'ring' | 'flash' | 'wrap' | 'drop' | 'bubble' | 'leaf' | 'slash' | 'gust' | 'orb' | 'shard' | 'twinkle' | 'ray' | 'star' | 'prism' | 'geo' | 'beam' | 'whiteout' | 'feather' | 'skybeam' | 'rune' | 'petal' | 'crown' | 'wave';
  layer: 0 | 1;
  /** orbit: รัศมี/มุมเริ่ม/ความเร็วหมุน · ring: ความหนา */
  r0?: number;
  th0?: number;
  spin?: number;
  /** ใบไม้: มุมเริ่ม · ความเร็วหมุน (rad/s) · ความเร็วพลิก · เฉดสี */
  rot?: number;
  vr?: number;
  flip?: number;
  shade?: number;
};

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const easeOut = (u: number) => 1 - Math.pow(1 - u, 3);
const easeIn = (u: number) => u * u;
/** เข้า-ออกนุ่ม (0..1 → 0..1) */
const smooth = (u: number) => {
  const x = Math.max(0, Math.min(1, u));
  return x * x * (3 - 2 * x);
};
/** เฟดเข้าเร็ว เฟดออกนุ่ม (ไม่มีอะไรโผล่/หายทันที) */
const fadeEnv = (u: number, inFrac = 0.12) => (u < inFrac ? u / inFrac : Math.pow(1 - (u - inFrac) / (1 - inFrac), 1.4));

export function ElementFx({ follow, element, big, lift, wind, hit, impact, clock, impactAt, w, h }: Props) {
  const back = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = back.current;
    const cv2 = front.current;
    if (!cv || !cv2) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    // เปิด "ระเบิดแบบใหม่ (WebGL)" = วาดคำสั่งเดิมผ่าน Pixi (ตัวแปลงคำสั่ง canvas) · ยังไม่พร้อม/ปิด = canvas เดิม
    if (pixiFxEnabled()) preloadPixiFx();
    // Pixi: แสงเรือง (bloom) ตามขนาดการ์ด · กราฟิกต่ำ = ไม่มี
    const pair = pixiFxEnabled() && pixiFxReady() ? pixiCanvasPair(cv, cv2, dpr, effects().blur ? Math.max(6, w * 0.09) : 0, big ? 0.75 : 0.55) : null;
    const g0 = (pair ? pair.back : cv.getContext('2d')) as CanvasRenderingContext2D | null;
    const g1 = (pair ? pair.front : cv2.getContext('2d')) as CanvasRenderingContext2D | null;
    if (!g0 || !g1) return;
    /** กราฟิกต่ำ = อนุภาคน้อยลง */
    // Pixi (WebGL) รับอนุภาคได้มากกว่า = แน่นขึ้น
    const q = effects().blur ? (pair ? 1.35 : 1) : 0.4;
    const flashK = flashScale();
    const parts: Part[] = [];
    const t0 = performance.now();
    let raf = 0;
    let prev: [number, number] | null = null;
    let dir: [number, number] = [0, -1];
    /** ทิศหัวการ์ด (หันไปหาเป้า): ช่วงชาร์จการ์ดถอยหลัง = ตรงข้ามทิศที่ขยับ · ช่วงพุ่ง = ทิศที่พุ่ง */
    let aim: [number, number] | null = null;
    /** สะสมเศษการปล่อยปลอกไฟ */
    let sheathAcc = 0;
    let center: [number, number] = [0, 0];
    let impactDone = impact === 'none';
    /** แสงย้อมขอบจอ (Big ตอนชน) */
    let vignetteAt = -1;
    /** สะสมเศษการปล่อยอนุภาค (อัตราไม่เป็นจำนวนเต็มต่อเฟรม) */
    let emitAcc = 0;
    /** หางตอนพุ่ง: ประทับเปลวไฟตามเส้นทางทุก ๆ ระยะเท่ากัน (ต่อเนื่องเสมอ ไม่ขึ้นกับจำนวนเฟรม) · ระยะที่ประทับไปแล้ว / ระยะทางรวม */
    let stampDist = 0;
    let pathLen = 0;
    let last = t0;
    const st = FX_STYLE[element] ?? FX_STYLE.Fire!;
    const sprite = st.sprites();
    /** แรงลอยของเปลว/ละออง (ไฟลอยขึ้น · น้ำตกลง) */
    const R = st.rise;
    /** น้ำ: รูปทรงเฉพาะ (วงน้ำวน / ผิวน้ำห่อการ์ด / คลื่นหัวเรือ / สายน้ำเรียบ / มงกุฎน้ำกระเซ็น) แทนก้อนแสงแบบไฟ (เจ้าของโปรเจกต์: เดิมดูเหมือนไฟสีฟ้า) */
    const water = element === 'Water';
    /** ลม: รูปทรงเฉพาะ (เส้นลมหมุนวน / ริ้วลมพันการ์ด / ใบมีดลมจันทร์เสี้ยว / ริ้วลมถักเป็นเกลียว / ใบไม้) */
    const air = element === 'Wind';
    /** ธาตุที่วาดรูปทรงเอง (ไม่ใช้ก้อนเปลวแบบไฟ) */
    /** ความมืด: รูปทรงเฉพาะ (ควันเงาถูกดูดเข้า / หลุมดำ / เปลวเงา / หนวดเงา / หัวลูกศรเงา / กรงเล็บ / ยุบเข้าแล้วระเบิด) */
    const dark = element === 'Dark';
    /** แสง: รูปทรงเฉพาะ (ประกายแฉก / เส้นแสงบรรจบ / วงเรขาคณิต / เสาแสง / ขอบการ์ดเรือง / ผลึกปริซึม / ลำแสงตรงคม) */
    const lite = element === 'Light';
    /** ศักดิ์สิทธิ์: รูปทรงเฉพาะ (ขนนก / รัศมี / วงอักขระลายโค้ง / ปีกแสง / ลำแสงจากฟ้า) */
    const div = element === 'Divine';
    const shaped = water || air || dark || lite || div;
    /** สายน้ำ / ริ้วลมตอนพุ่ง: ตำแหน่งการ์ดย้อนหลัง (วาดเป็นเส้นเรียบต่อเนื่อง) */
    const wpath: { x: number; y: number; t: number }[] = [];
    /** ใบไม้หลุดตามทาง: สะสมระยะ (ปล่อยสม่ำเสมอตามระยะทาง ไม่ขึ้นกับจำนวนเฟรม) */
    let leafDist = 0;
    /** ใบไม้หมุนวนตอนชาร์จ: สะสมเศษการปล่อย */
    let leafAcc = 0;
    /** สร้างใบไม้ (ค่าสุ่มรวมที่เดียว) */
    const leaf = (now: number, x: number, y: number, vx: number, vy: number, size: number, life: number, extra: Partial<Part> = {}): Part => ({
      kind: 'leaf', layer: Math.random() < 0.65 ? 1 : 0, x, y, vx, vy, drag: 1.6, lift: size * 2.2, born: now, life, size, grow: 0, a: 1,
      rot: rand(0, Math.PI * 2), vr: rand(-1, 1) * rand(3, 7), flip: rand(5, 11), shade: Math.random(), ...extra,
    });

    const spawnImpact = (now: number, ix: number, iy: number, k: number) => {
      const weak = impact === 'weak';
      // kill: ปะทะย่อลง (การ์ดที่ถูกชนกระเด็นให้เห็น · ระเบิดใหญ่ไปอยู่ตอนการ์ดแตกแทน)
      const s = impact === 'kill' ? 0.95 : (weak ? 0.65 : 1.2) * (big ? 1.55 : 1);
      const kill = impact === 'kill';
      // ความมืด: แสงวาบขาวชมพู + ทรงกลมความมืดครอบเป้า (หนามคริสตัลพุ่งรอบขอบแล้วหด)
      //  kill (Big ทำลาย) = ทรงกลม/หนามไปอยู่ในภาพการ์ดถูกทำลาย (CardShatter dark) · ที่นี่แค่แสงวาบ
      //  ปกติ = ทรงกลมเล็กแวบเดียว หนามไม่กี่แท่ง · Big ไม่ทำลาย = ทรงกลมใหญ่ ค้างครู่หนึ่งแล้วหด
      if (dark) {
        parts.push({ kind: 'flash', layer: 1, x: ix, y: iy, vx: 0, vy: 0, drag: 0, lift: 0, born: now, life: big ? 420 : 300, size: w * k * (big ? 2.6 : 1.6) * (weak ? 0.7 : 1), grow: 1, a: 0.6 * Math.max(0.35, flashK) });
        if (!kill) parts.push({ kind: 'orb', layer: 1, x: ix, y: iy, vx: 0, vy: 0, drag: 0, lift: 0, born: now + 20, life: big && !weak ? 860 : 480, size: w * k * (big && !weak ? 1.07 : weak ? 0.6 : 0.8), grow: 0, a: 1, r0: big && !weak ? 380 : 110, spin: big && !weak ? 14 : 7, th0: rand(0, 100) });
        // เปลือกเงาแตกเป็นเศษกระจาย (หมุน หน่วงลง แล้วจาง)
        const ns = Math.round((weak ? 5 : big ? 12 : 7) * q) + 3;
        for (let i = 0; i < ns; i++) {
          const a = rand(0, Math.PI * 2);
          const sp = w * k * rand(1.8, 3.6) * (big ? 1.2 : 1);
          parts.push({ kind: 'shard', layer: 1, x: ix, y: iy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 2.6, lift: w * k * 0.8, born: now + rand(0, 30), life: rand(480, 760), size: w * k * rand(0.06, 0.12) * (big ? 1.2 : 1), grow: 0, a: 1, rot: rand(0, Math.PI * 2), vr: rand(-9, 9), shade: Math.random() });
        }
        // วงคลื่นกระแทกม่วง (Big 2 วง)
        if (!weak) for (const d of big ? [0, 110] : [0]) parts.push({ kind: 'ring', layer: 0, x: ix, y: iy, vx: 0, vy: 0, drag: 0, lift: 0, born: now + 40 + d, life: 520, size: w * k * (big ? 2.4 : 1.5), grow: 1, a: 0.75, r0: w * k * 0.06 });
      }
      // แสง: ประกายแฉกดาวขยายออกแบบเด้ง (หมุนช้า) + วงแสงบาง · Big = ลำแสงหลายทิศ + ผลึกแตกกระจาย (สีรุ้งจาง) + วงเรขาคณิตแผ่ออก
      if (lite) {
        parts.push({ kind: 'star', layer: 1, x: ix, y: iy, vx: 0, vy: 0, drag: 0, lift: 0, born: now, life: big ? 640 : 420, size: w * k * (kill ? 1.2 : big ? 2.0 : 1.4) * (weak ? 0.7 : 1), grow: 0, a: 1, spin: big ? 12 : 8, th0: rand(0, Math.PI) });
        if (!weak) parts.push({ kind: 'ring', layer: 0, x: ix, y: iy, vx: 0, vy: 0, drag: 0, lift: 0, born: now + 30, life: 520, size: w * k * (big ? 2.2 : 1.5), grow: 1, a: 0.8, r0: w * k * 0.035 });
        const nt = Math.round((weak ? 6 : big ? 16 : 10) * q) + 3;
        for (let i = 0; i < nt; i++) {
          const a = rand(0, Math.PI * 2);
          const sp = w * k * rand(1.5, 3.5) * (big ? 1.3 : 1);
          parts.push({ kind: 'twinkle', layer: 1, x: ix, y: iy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 2.6, lift: 0, born: now + rand(0, 90), life: rand(380, 620), size: w * k * rand(0.08, 0.15), grow: 0, a: 1, rot: rand(0, Math.PI), vr: rand(-4, 4) });
        }
        if (big && !weak) {
          // จอวาบขาวสั้น ๆ + ลำแสงยาวพุ่งออกรอบทิศ (ยืดเร็ว หมุนช้า แล้วจาง · ไม่พร้อมกัน)
          const nb = kill ? 4 : 6;
          const b0 = rand(0, Math.PI);
          for (let i = 0; i < nb; i++) parts.push({ kind: 'beam', layer: 1, x: ix, y: iy, vx: 0, vy: 0, drag: 0, lift: 0, born: now + rand(0, 70), life: rand(400, 560), size: w * k * rand(1.4, 2) * (kill ? 0.8 : 1), grow: 0, a: 1, th0: b0 + (i / nb) * Math.PI * 2 + rand(-0.15, 0.15), spin: rand(-0.3, 0.3) });
          const np = Math.round(16 * q) + 5;
          for (let i = 0; i < np; i++) {
            const a = (i / np) * Math.PI * 2 + rand(-0.2, 0.2);
            const sp = w * k * rand(2, 4.2);
            parts.push({ kind: 'prism', layer: 1, x: ix, y: iy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 2.3, lift: w * k * 0.6, born: now + rand(0, 50), life: rand(560, 860), size: w * k * rand(0.08, 0.15), grow: 0, a: 1, rot: a, vr: rand(-7, 7), shade: Math.random() });
          }
          for (const [d, sc] of [[0, 1], [90, 1.25]] as const) parts.push({ kind: 'geo', layer: 0, x: ix, y: iy, vx: 0, vy: 0, drag: 0, lift: 0, born: now + d, life: 680, size: w * k * (kill ? 1.8 : 2.6) * sc, grow: 0, a: 1, th0: rand(0, Math.PI), spin: d ? -1 : 1 });
        }
      }
      // ศักดิ์สิทธิ์: วงรัศมีทองแผ่ออก + ขนนกระเบิดออกรอบทิศ (ลอยแล้วร่วงช้า ๆ) · Big = ลำแสงทองจากฟ้าตกลงที่เป้า + วงอักขระทองแผ่ออก + จอวาบทอง
      if (div) {
        if (!weak) for (const d of big ? [0, 100] : [0]) parts.push({ kind: 'ring', layer: 0, x: ix, y: iy, vx: 0, vy: 0, drag: 0, lift: 0, born: now + d, life: 560, size: w * k * (big ? 2.3 : 1.6), grow: 1, a: 0.85, r0: w * k * 0.05 });
        const nf = Math.round((weak ? 6 : kill ? 10 : big ? 22 : 12) * q) + 3;
        for (let i = 0; i < nf; i++) {
          const a = (i / nf) * Math.PI * 2 + rand(-0.3, 0.3);
          const sp = w * k * rand(1.6, 3.4) * (big ? 1.2 : 1);
          parts.push({ kind: 'feather', layer: 1, x: ix, y: iy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - w * k * 0.6, drag: 2.6, lift: w * k * 0.7, born: now + rand(0, 70), life: rand(800, 1250), size: w * k * rand(0.1, 0.16) * (big ? 1.15 : 1), grow: 0, a: 1, rot: a + Math.PI / 2, vr: rand(-3, 3), flip: rand(4, 8) });
        }
        if (big && !weak) {
          parts.push({ kind: 'skybeam', layer: 1, x: ix, y: iy, vx: 0, vy: 0, drag: 0, lift: 0, born: now - 60, life: kill ? 520 : 720, size: w * k * (kill ? 1.1 : 1.5), grow: 0, a: 1 });
          parts.push({ kind: 'rune', layer: 0, x: ix, y: iy, vx: 0, vy: 0, drag: 0, lift: 0, born: now + 30, life: kill ? 600 : 820, size: w * k * (kill ? 1.4 : 1.9), grow: 0, a: 1, th0: rand(0, Math.PI) });
        }
      }
      // แสงวาบแกนกลาง: ขยายเร็วแล้วจาง
      parts.push({ kind: 'flash', layer: 1, x: ix, y: iy, vx: 0, vy: 0, drag: 0, lift: 0, born: now, life: kill ? 240 : big ? 520 : 380, size: w * k * (kill ? 0.9 : 1.5) * s, grow: 1, a: (kill ? 0.75 : 0.95) * Math.max(0.35, flashK) });
      // น้ำ: มงกุฎน้ำกระเซ็น = สายน้ำพุ่งโค้งออกเป็นวงแล้วร่วง (หยดน้ำมีหาง)
      if (water) {
        const nj = Math.round((weak ? 18 : big ? 70 : 42) * q) + 8;
        for (let i = 0; i < nj; i++) {
          const a = (i / nj) * Math.PI * 2 + rand(-0.15, 0.15);
          const sp = w * k * rand(2.5, 5.5) * s;
          parts.push({ kind: 'drop', layer: 1, x: ix, y: iy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - w * k * rand(1.5, 3) * s, drag: 1.6, lift: w * k * 9, born: now + rand(0, 30), life: rand(480, 820), size: w * k * rand(0.03, 0.06) * s, grow: 0, a: 1 });
        }
        // โดมน้ำสว่างขยายออก (แผ่นน้ำกระแทก) + ไอน้ำฟุ้ง
        parts.push({ kind: 'flame', layer: 1, x: ix, y: iy, vx: 0, vy: 0, drag: 0, lift: 0, born: now, life: big ? 520 : 400, size: w * k * (big ? 2.4 : 1.6) * s, grow: 0.9, a: 0.85 });
        const nm = Math.round((big ? 12 : 6) * q) + 2;
        for (let i = 0; i < nm; i++) {
          const a = rand(0, Math.PI * 2);
          const sp = w * k * rand(0.6, 1.6) * s;
          parts.push({ kind: 'smoke', layer: 1, x: ix, y: iy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 1.4, lift: -w * k * 0.2, born: now + rand(40, 160), life: rand(700, 1100), size: w * k * rand(0.8, 1.3) * s, grow: 1, a: rand(0.6, 0.9) });
        }
      }
      // ลม: ใบมีดลมตัดผ่านจุดชน (ปกติ = กากบาท 2 เส้น · Big = หลายเส้น) + เส้นลมโค้งหมุนกางออก + ใบไม้ระเบิดออกรอบทิศ + ไอลมฟุ้ง
      if (air) {
        const base = rand(0, Math.PI);
        const ns = weak ? 2 : kill ? 3 : big ? 6 : 2;
        for (let i = 0; i < ns; i++) {
          // กากบาท: เส้นแรกสองเส้นตั้งฉากกัน · เส้นที่เหลือกระจายมุม (ไล่จังหวะทีละเส้น = ฟันต่อเนื่อง)
          const th = i < 2 ? base + i * (Math.PI / 2) + rand(-0.12, 0.12) : base + rand(0, Math.PI);
          parts.push({ kind: 'slash', layer: 1, x: ix + rand(-0.08, 0.08) * w * k, y: iy + rand(-0.08, 0.08) * w * k, vx: 0, vy: 0, drag: 0, lift: 0, born: now + (i < 2 ? i * 45 : 60 + (i - 2) * 38), life: rand(340, 420) * (big ? 1.15 : 1), size: w * k * rand(2.1, 2.6) * s, grow: 0, a: 1, th0: th });
        }
        const ng = weak ? 3 : big ? 9 : 5;
        for (let i = 0; i < ng; i++) {
          parts.push({ kind: 'gust', layer: i % 3 === 0 ? 0 : 1, x: ix, y: iy, vx: 0, vy: 0, drag: 0, lift: 0, born: now + rand(0, 90), life: rand(480, 680) * (big ? 1.2 : 1), size: w * k * rand(1.3, 2.2) * s, grow: 0, a: rand(0.75, 1), th0: rand(0, Math.PI * 2), spin: (i % 2 ? -1 : 1) * rand(2.2, 3.6) });
        }
        const nl = Math.round((weak ? 6 : kill ? 10 : big ? 30 : 14) * q) + 3;
        for (let i = 0; i < nl; i++) {
          const a = (i / nl) * Math.PI * 2 + rand(-0.3, 0.3);
          const sp = w * k * rand(2.2, 4.6) * s;
          parts.push(leaf(now + rand(0, 50), ix, iy, Math.cos(a) * sp, Math.sin(a) * sp - w * k * 0.6, w * k * rand(0.07, 0.12) * (big ? 1.15 : 1), rand(700, 1150)));
        }
        const nm = Math.round((big ? 9 : 5) * q) + 2;
        for (let i = 0; i < nm; i++) {
          const a = rand(0, Math.PI * 2);
          const sp = w * k * rand(0.8, 1.9) * s;
          parts.push({ kind: 'smoke', layer: 1, x: ix, y: iy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 1.5, lift: 0, born: now + rand(20, 120), life: rand(600, 950), size: w * k * rand(0.9, 1.4) * s, grow: 1.1, a: rand(0.5, 0.8) });
        }
      }
      // ไฟ: ดอกเพลิง = เปลวไฟโค้งเรียวพุ่งออกรอบทิศ (ไม่พร้อมกัน · เด้ง · ปลายม้วนขึ้น) + วงคลื่นความร้อน
      if (element === 'Fire') {
        const np = weak ? 6 : kill ? 10 : big ? 12 : 9;
        const base = rand(0, Math.PI * 2);
        for (let i = 0; i < np; i++) parts.push({ kind: 'petal', layer: 1, x: ix, y: iy, vx: 0, vy: 0, drag: 0, lift: 0, born: now + rand(0, 80), life: rand(520, 720), size: w * k * (big ? 1.7 : 1.2) * (weak ? 0.7 : 1) * rand(0.8, 1.15), grow: 0, a: 1, th0: base + (i / np) * Math.PI * 2 + rand(-0.15, 0.15), spin: Math.random() < 0.5 ? -1 : 1 });
        if (!weak) parts.push({ kind: 'ring', layer: 0, x: ix, y: iy, vx: 0, vy: 0, drag: 0, lift: 0, born: now + 20, life: 480, size: w * k * (big ? 2.4 : 1.7), grow: 1, a: 0.85, r0: w * k * 0.07 });
      }
      // น้ำ: มงกุฎน้ำ = ยอดน้ำแหลมพุ่งเป็นวงรอบจุดชน (ปลายมีหยด · พุ่งแล้วยุบกลับ ไม่พร้อมกัน) + วงคลื่นน้ำหนามันวาวแผ่ออก
      if (water) {
        const nc = weak ? 8 : kill ? 11 : big ? 14 : 10;
        const base = rand(0, Math.PI * 2);
        for (let i = 0; i < nc; i++) parts.push({ kind: 'crown', layer: 1, x: ix, y: iy, vx: 0, vy: 0, drag: 0, lift: 0, born: now + rand(0, 70), life: rand(520, 700), size: w * k * (big ? 1.25 : 0.9) * (weak ? 0.7 : 1) * rand(0.75, 1.15), grow: 0, a: 1, th0: base + (i / nc) * Math.PI * 2 + rand(-0.12, 0.12), r0: w * k * (big ? 0.3 : 0.22) });
        if (!weak) parts.push({ kind: 'wave', layer: 0, x: ix, y: iy, vx: 0, vy: 0, drag: 0, lift: 0, born: now + 40, life: 640, size: w * k * (big ? 2.2 : 1.6), grow: 0, a: 1 });
      }
      // วงไฟแตกออก (เปลวไฟพุ่งออกเป็นวง หน่วงลงแล้วลอยขึ้น)
      const n = shaped ? 0 : Math.round((weak ? 14 : kill ? 16 : big ? 40 : 24) * q) + 4;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rand(-0.2, 0.2);
        const sp = w * k * rand(2.2, 3.6) * s;
        parts.push({ kind: 'flame', layer: 1, x: ix, y: iy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 4.2, lift: -w * k * 0.9 * R, born: now + rand(0, 40), life: rand(420, 700) * (big ? 1.25 : 1), size: w * k * rand(0.32, 0.5) * s, grow: 0.6, a: rand(0.75, 1) });
      }
      // สะเก็ด: เส้นสว่างพุ่งออกแรง ตกลงเล็กน้อย
      // ลม: สะเก็ด = เส้นลมขาวมรกตสั้น ๆ พุ่งออก (น้อยกว่าไฟ)
      const m = water || dark ? 0 : Math.round((weak ? 8 : big ? 34 : 18) * (air ? 0.6 : 1) * q) + 2;
      for (let i = 0; i < m; i++) {
        const a = rand(0, Math.PI * 2);
        const sp = w * k * rand(4, 8) * s;
        parts.push({ kind: 'spark', layer: 1, x: ix, y: iy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 2.4, lift: w * k * 2.2, born: now, life: rand(380, 760), size: w * k * rand(0.05, 0.09), grow: 0, a: 1 });
      }
      // ควันลอยขึ้นช้า ๆ หลังไฟ (ไม่หายเกลี้ยงทันที)
      const sm = Math.round((big ? 10 : 5) * q) + 1;
      for (let i = 0; i < sm; i++) {
        const a = rand(0, Math.PI * 2);
        const sp = w * k * rand(0.4, 1);
        parts.push({ kind: 'smoke', layer: 0, x: ix + Math.cos(a) * w * k * 0.3, y: iy + Math.sin(a) * w * k * 0.3, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 1.2, lift: -w * k * 0.6 * Math.abs(R), born: now + rand(80, 200), life: rand(900, 1400), size: w * k * rand(0.7, 1.1) * s, grow: 1.2, a: rand(0.5, 0.8) });
      }
      // น้ำ: วงคลื่นน้ำ 3 วงจากจุดชน (ทุกขนาด · Big ใหญ่กว่า)
      if (st.splash && !weak) for (const d of [0, 90, 190]) parts.push({ kind: 'ring', layer: 0, x: ix, y: iy, vx: 0, vy: 0, drag: 0, lift: 0, born: now + d, life: 620, size: w * k * (big ? 2.6 : 1.8), grow: 1, a: 0.7, r0: w * k * 0.05 });
      // Big: คลื่นกระแทก 2 วง + ย้อมขอบจอสีธาตุ
      if (big && !weak) {
        for (const d of [0, 110]) parts.push({ kind: 'ring', layer: 1, x: ix, y: iy, vx: 0, vy: 0, drag: 0, lift: 0, born: now + d, life: 560, size: w * k * 3.2, grow: 1, a: 0.85, r0: w * k * 0.09 });
        // แสง: ไม่ย้อมขอบจอ (เจ้าของโปรเจกต์ให้เอาออก 2026-12-16)
        if (!lite) vignetteAt = now;
      }
    };

    /**
     * น้ำ: วาดรูปทรงต่อเนื่องที่ยึดกับการ์ด (ไม่ใช่อนุภาค)
     *  ชาร์จ = วงน้ำวนเส้นโค้ง 3 เส้นหมุนรอบการ์ด (เร็วขึ้น/หนาขึ้นจนพุ่ง)
     *  ห่อการ์ด = ผิวน้ำบาง ๆ รอบตัวการ์ด + เส้นสะท้อนแสงเป็นคลื่นวิ่งจากหัวไปท้าย
     *  หัวการ์ด = คลื่นหัวเรือ: แผ่นน้ำโค้งแตกออกสองข้างหัวการ์ด (ตอนพุ่ง)
     *  หาง = สายน้ำเรียบต่อเนื่องตามทางที่พุ่ง (หนาที่การ์ด เรียวไปท้าย) + ไฮไลต์ขาววิ่งตามสาย
     */
    const drawWater = (t: number, now: number) => {
      const k = cv.width / (cv.getBoundingClientRect().width || 1);
      const W = w * k;
      const H = h * k;
      const [cx, cy] = center;
      // ---- สายน้ำ (ใต้การ์ด) ----
      const LIFE = big ? 460 : 380;
      while (wpath.length && now - wpath[0]!.t > LIFE) wpath.shift();
      if (wpath.length > 1) {
        g0.globalCompositeOperation = 'lighter';
        g0.lineCap = 'round';
        g0.lineJoin = 'round';
        // แบ่งแต่ละช่วงเป็นท่อนสั้น ๆ (เวลาไล่ต่อเนื่อง) = หางเรียว/จางนุ่มแม้เฟรมห่าง (ไม่เป็นปล้อง)
        const segs: { a: { x: number; y: number }; b: { x: number; y: number }; t: number }[] = [];
        for (let i = 1; i < wpath.length; i++) {
          const p0 = wpath[i - 1]!;
          const p1 = wpath[i]!;
          const n = Math.max(1, Math.min(12, Math.ceil(Math.hypot(p1.x - p0.x, p1.y - p0.y) / (W * 0.22))));
          for (let j = 0; j < n; j++) {
            const f0 = j / n;
            const f1 = (j + 1) / n;
            segs.push({ a: { x: p0.x + (p1.x - p0.x) * f0, y: p0.y + (p1.y - p0.y) * f0 }, b: { x: p0.x + (p1.x - p0.x) * f1, y: p0.y + (p1.y - p0.y) * f1 }, t: p0.t + (p1.t - p0.t) * f1 });
          }
        }
        for (let i = 0; i < segs.length; i++) {
          const { a, b } = segs[i]!;
          const u = Math.min(1, Math.max(0, (now - segs[i]!.t) / LIFE));
          const wd = W * (big ? 0.58 : 0.46) * (1 - u * 0.7);
          // แสงเรืองกว้างรอบสาย
          g0.globalAlpha = Math.pow(1 - u, 1.4) * 0.35;
          g0.strokeStyle = 'rgba(60,160,255,1)';
          g0.lineWidth = wd * 2.1;
          g0.beginPath();
          g0.moveTo(a.x, a.y);
          g0.lineTo(b.x, b.y);
          g0.stroke();
          g0.globalAlpha = Math.pow(1 - u, 1.2) * 0.85;
          g0.strokeStyle = 'rgba(40,130,240,1)';
          g0.lineWidth = wd;
          g0.beginPath();
          g0.moveTo(a.x, a.y);
          g0.lineTo(b.x, b.y);
          g0.stroke();
          g0.globalAlpha = Math.pow(1 - u, 1.2) * 0.8;
          g0.strokeStyle = 'rgba(150,225,255,1)';
          g0.lineWidth = wd * 0.45;
          g0.stroke();
          // ไฮไลต์ขาวกะพริบวิ่งตามสาย (คลื่นแสงบนผิวน้ำ)
          g0.globalAlpha = Math.pow(1 - u, 1.5) * (0.55 + 0.45 * Math.sin(i * 1.3 - now / 40));
          g0.strokeStyle = 'rgba(255,255,255,1)';
          g0.lineWidth = wd * 0.12;
          g0.stroke();
        }
      }
      if (!aim) return;
      const ang = Math.atan2(aim[1], aim[0]);
      // ---- ชาร์จ: วงน้ำวน ----
      // ก่อตัวนุ่ม → ตอนเริ่มพุ่ง ยุบเข้าหาการ์ดพร้อมจาง (พลังถูกดูดเข้าการ์ด) ไม่หายวับ
      if (t >= lift - 80 && t < wind + 180) {
        const grow = easeOut(Math.max(0, Math.min(1, (t - (lift - 80)) / (wind - lift + 80))));
        const col = t > wind ? easeIn(Math.min(1, (t - wind) / 180)) : 0;
        const ue = grow * (1 - col);
        const rr = W * (big ? 1.25 : 0.95) * (1.15 - 0.15 * grow) * (1 - 0.55 * col);
        g1.save();
        g1.translate(cx, cy);
        g1.scale(1, 1.25);
        g1.globalCompositeOperation = 'lighter';
        g1.lineCap = 'round';
        for (let j = 0; j < 5; j++) {
          const base = (t / 1000) * (4 + 6 * ue) * (j % 2 ? -0.8 : 1) + (j * Math.PI * 2) / 5;
          const span = 1.2 + 0.6 * ue;
          // แต่ละเส้นวาดเป็นท่อนเรียวจากหัวไปหาง
          for (let s2 = 0; s2 < 8; s2++) {
            const a0 = base + (span * s2) / 8;
            const a1 = base + (span * (s2 + 1)) / 8;
            const f = 1 - s2 / 8;
            const rj = rr * (1 - 0.07 * j);
            // เรืองกว้าง + เส้นแกนสว่าง
            g1.globalAlpha = ue * f * 0.35;
            g1.strokeStyle = 'rgba(60,160,255,1)';
            g1.lineWidth = W * (big ? 0.2 : 0.15) * (0.4 + 0.6 * f);
            g1.beginPath();
            g1.arc(0, 0, rj, a0, a1);
            g1.stroke();
            g1.globalAlpha = ue * f * 0.95;
            g1.strokeStyle = s2 < 2 ? 'rgba(235,250,255,1)' : 'rgba(110,200,255,1)';
            g1.lineWidth = W * (big ? 0.1 : 0.08) * (0.4 + 0.6 * f);
            g1.beginPath();
            g1.arc(0, 0, rj, a0, a1);
            g1.stroke();
          }
        }
        g1.restore();
      }
      // ---- ห่อการ์ด: ผิวน้ำ + เส้นคลื่นวิ่งหัว→ท้าย ----
      if (t >= lift && t < hit + 220) {
        const ramp = t < wind ? 0.7 * smooth((t - lift) / (wind - lift)) : t < hit ? 0.7 + 0.3 * smooth((t - wind) / Math.max(1, hit - wind)) : 1 - smooth((t - hit) / 220);
        g1.save();
        g1.translate(cx, cy);
        g1.rotate(ang - Math.PI / 2);
        g1.globalCompositeOperation = 'lighter';
        // ผิวน้ำ: กรอบมนรอบการ์ดสีฟ้าใส
        g1.globalAlpha = 0.42 * ramp;
        g1.fillStyle = 'rgba(80,170,255,1)';
        const rw = W * (big ? 0.7 : 0.62);
        const rh = H * (big ? 0.66 : 0.6);
        g1.beginPath();
        g1.ellipse(0, 0, rw, rh, 0, 0, Math.PI * 2);
        g1.fill();
        g1.globalAlpha = 0.7 * ramp;
        g1.strokeStyle = 'rgba(190,240,255,1)';
        g1.lineWidth = W * 0.035;
        g1.stroke();
        // เส้นสะท้อนแสงเป็นคลื่น (3 เส้น วิ่งจากหัว (+y) ไปท้าย)
        g1.strokeStyle = 'rgba(230,250,255,1)';
        g1.lineWidth = W * 0.022;
        for (let j = 0; j < 3; j++) {
          const ph = ((now / 260 + j / 3) % 1) * 2 - 1;
          const yy = -ph * rh * 0.9;
          g1.globalAlpha = ramp * 0.7 * (1 - Math.abs(ph) * 0.7);
          g1.beginPath();
          for (let s2 = 0; s2 <= 12; s2++) {
            const xx = -rw * 0.8 + (rw * 1.6 * s2) / 12;
            const y2 = yy + Math.sin(s2 * 0.9 + now / 70) * H * 0.025;
            if (s2) g1.lineTo(xx, y2);
            else g1.moveTo(xx, y2);
          }
          g1.stroke();
        }
        g1.restore();
      }
      // ---- หัวการ์ด: คลื่นหัวเรือ (ตอนพุ่ง) ----
      if (t >= wind - 120 && t < hit + 220) {
        const uu = t < hit ? smooth((t - (wind - 120)) / 120) : 1 - smooth((t - hit) / 220);
        /** คลื่นค่อย ๆ กางออกตอนเริ่ม */
        const unfold = 0.45 + 0.55 * uu;
        g1.save();
        g1.translate(cx + aim[0] * H * 0.42, cy + aim[1] * H * 0.42);
        g1.rotate(ang);
        g1.globalCompositeOperation = 'lighter';
        for (const sd of [-1, 1]) {
          // แผ่นน้ำโค้ง: จากปลายหัว → ออกข้างและไปทางท้าย
          const spread = W * (big ? 1.35 : 1.05) * unfold;
          const back = H * (big ? 1.0 : 0.8) * unfold;
          const gr = g1.createLinearGradient(0, 0, -back, sd * spread);
          gr.addColorStop(0, 'rgba(240,252,255,0.95)');
          gr.addColorStop(0.5, 'rgba(110,200,255,0.6)');
          gr.addColorStop(1, 'rgba(40,130,240,0)');
          g1.globalAlpha = uu;
          g1.fillStyle = gr;
          g1.beginPath();
          g1.moveTo(W * 0.08, 0);
          g1.quadraticCurveTo(-back * 0.15, sd * spread * 0.55, -back, sd * spread);
          g1.quadraticCurveTo(-back * 0.45, sd * spread * 0.45, -W * 0.15, sd * W * 0.12);
          g1.closePath();
          g1.fill();
        }
        // แกนแสงขาวฟ้าที่หัว (หัวดาวหางน้ำ)
        const L = H * (big ? 0.95 : 0.8);
        const Wd = W * (big ? 1.4 : 1.2);
        g1.globalAlpha = 0.9 * uu;
        g1.drawImage(sprite.flame, -L * 0.55, -Wd / 2, L, Wd);
        g1.globalAlpha = 0.85 * uu;
        g1.drawImage(sprite.core, -L * 0.2, -Wd * 0.35, L * 0.55, Wd * 0.7);
        g1.restore();
        // ละอองพ่นจากปลายคลื่นสองข้าง
        if (t < hit && Math.random() < 0.9 * q) {
          for (const sd of [-1, 1]) {
            const px = -aim[1] * sd;
            const py = aim[0] * sd;
            const hx = cx + aim[0] * H * 0.3 + px * W * 0.6;
            const hy = cy + aim[1] * H * 0.3 + py * W * 0.6;
            const v = W * rand(1.5, 3);
            parts.push({ kind: 'drop', layer: 1, x: hx, y: hy, vx: px * v - aim[0] * W, vy: py * v - aim[1] * W, drag: 1.8, lift: W * 7, born: now, life: rand(300, 520), size: W * rand(0.025, 0.045), grow: 0, a: 1 });
          }
        }
      }
    };

    /**
     * ลม: วาดรูปทรงต่อเนื่องที่ยึดกับการ์ด (ทุกชั้นเฟดเข้า/ออกด้วย smooth · ไม่มีอะไรโผล่/หายทันที)
     *  ชาร์จ = เส้นลมบางโค้งหมุนวนรอบการ์ด (Big = วงพายุหลายชั้นหมุนสวนกัน + วงพายุแบนใต้การ์ด) · หมุนเร็วขึ้นจนพุ่ง แล้วถูกดูดเข้าการ์ด
     *  ห่อการ์ด = ริ้วลมใสพันรอบการ์ดเป็นเกลียว (ด้านหน้าสว่าง ด้านหลังจาง = เห็นเป็นเกลียว 3 มิติ) · Big หนาขึ้น + แสงเขียวอ่อนตามขอบ
     *  หัวการ์ด = ใบมีดลมรูปจันทร์เสี้ยวนำหน้า (Big ซ้อน 3 ชั้น ไล่ตามกันเล็กน้อย)
     *  หาง = ริ้วลมหลายเส้นถักเป็นเกลียวรอบเส้นทางที่พุ่ง เรียวไปท้าย + ใบไม้หลุดตามหลัง
     */
    const drawWind = (t: number, now: number) => {
      const k = cv.width / (cv.getBoundingClientRect().width || 1);
      const W = w * k;
      const H = h * k;
      const [cx, cy] = center;
      // ---- หาง: ริ้วลมถักเป็นเกลียว (ใต้การ์ด) ----
      const LIFE = big ? 520 : 430;
      while (wpath.length && now - wpath[0]!.t > LIFE) wpath.shift();
      if (wpath.length > 1) {
        // จุดตามทางแบบละเอียด (ช่วงละไม่เกิน 0.18 W) พร้อมทิศตั้งฉาก
        const pts: { x: number; y: number; t: number; nx: number; ny: number; d: number }[] = [];
        let acc = 0;
        // ข้ามจุดซ้ำ (ทุกเฟรมจดจุดก่อนหน้าซ้ำ): ช่วงยาวศูนย์ = ไม่มีทิศตั้งฉาก → เส้นกระโดดเข้าแกน (เคยเป็นขดสปริง)
        let p0 = wpath[0]!;
        let first = true;
        for (let i = 1; i < wpath.length; i++) {
          const p1 = wpath[i]!;
          const dx = p1.x - p0.x;
          const dy = p1.y - p0.y;
          const L = Math.hypot(dx, dy);
          if (L < W * 0.02) continue;
          const n = Math.max(1, Math.min(14, Math.ceil(L / (W * 0.18))));
          for (let j = first ? 0 : 1; j <= n; j++) {
            const f = j / n;
            pts.push({ x: p0.x + dx * f, y: p0.y + dy * f, t: p0.t + (p1.t - p0.t) * f, nx: -dy / L, ny: dx / L, d: acc + L * f });
          }
          first = false;
          acc += L;
          p0 = p1;
        }
        g0.globalCompositeOperation = 'lighter';
        // เรืองเขียวจาง ๆ ตามทาง (เนื้อลม)
        g0.lineCap = 'round';
        for (let i = 1; i < pts.length; i++) {
          const u = Math.min(1, Math.max(0, (now - pts[i]!.t) / LIFE));
          g0.globalAlpha = Math.pow(1 - u, 1.6) * 0.1;
          g0.strokeStyle = WIND_LINE.glow;
          g0.lineWidth = W * (big ? 0.6 : 0.45) * (1 - u * 0.6);
          g0.beginPath();
          g0.moveTo(pts[i - 1]!.x, pts[i - 1]!.y);
          g0.lineTo(pts[i]!.x, pts[i]!.y);
          g0.stroke();
        }
        // ริ้วลม: แต่ละเส้นส่ายรอบทาง (เฟสต่างกัน = ถักเป็นเกลียว) · ความกว้างเกลียวหดไปทางหัว
        const strands = big ? 5 : 3;
        const amp = W * (big ? 0.42 : 0.34);
        for (let sI = 0; sI < strands; sI++) {
          const ph = (sI / strands) * Math.PI * 2;
          for (let i = 1; i < pts.length; i++) {
            const a = pts[i - 1]!;
            const b = pts[i]!;
            const u = Math.min(1, Math.max(0, (now - b.t) / LIFE));
            const head = Math.min(1, (acc - b.d) / (W * 1.2));
            const off = (p: typeof a) => Math.sin(p.d / (W * (big ? 0.9 : 1.1)) + ph - now / 90) * amp * (0.25 + 0.75 * Math.min(1, (acc - p.d) / (W * 1.2)));
            const oa = off(a);
            const ob = off(b);
            // ด้านหน้าของเกลียว (cos > 0) สว่างกว่า
            const front = 0.55 + 0.45 * Math.cos(b.d / (W * (big ? 0.9 : 1.1)) + ph - now / 90);
            g0.globalAlpha = Math.pow(1 - u, 1.3) * (0.35 + 0.65 * head) * front;
            g0.strokeStyle = u < 0.3 ? WIND_LINE.core : WIND_LINE.mid;
            g0.lineWidth = W * (big ? 0.06 : 0.048) * (1 - u * 0.7);
            g0.beginPath();
            g0.moveTo(a.x + a.nx * oa, a.y + a.ny * oa);
            g0.lineTo(b.x + b.nx * ob, b.y + b.ny * ob);
            g0.stroke();
          }
        }
      }
      if (!aim) return;
      const ang = Math.atan2(aim[1], aim[0]);
      // ---- ชาร์จ: เส้นลมหมุนวน ----
      if (t >= lift - 100 && t < wind + 200) {
        const grow = smooth((t - (lift - 100)) / (wind - lift + 100));
        // ตอนพุ่ง: ยุบเข้าหาการ์ดพร้อมจาง (ถูกดูดเข้าการ์ด)
        const col = t > wind ? smooth((t - wind) / 200) : 0;
        const ue = grow * (1 - col);
        if (ue > 0.002) {
          const speed = 3 + 7 * easeIn(grow);
          g1.save();
          g1.translate(cx, cy);
          g1.globalCompositeOperation = 'lighter';
          // Big: วงพายุแบนใต้การ์ด (เส้นเกลียวหลายเส้นบนวงรีแบน หมุนเร็ว) วาดชั้นหลังการ์ด
          if (big) {
            g0.save();
            g0.translate(cx, cy + H * 0.38);
            g0.scale(1, 0.32);
            g0.globalCompositeOperation = 'lighter';
            for (let j = 0; j < 6; j++) {
              const rr = W * (0.55 + 0.22 * j) * (1 - 0.5 * col);
              const base = (t / 1000) * speed * (j % 2 ? -1.15 : 1) + j * 1.7;
              const pts: [number, number][] = [];
              for (let s2 = 0; s2 <= 10; s2++) {
                const a2 = base + (1.6 * s2) / 10;
                // เกลียว: รัศมีหดเข้าทีละนิดตามเส้น
                const r2 = rr * (1 - 0.18 * (s2 / 10));
                pts.push([Math.cos(a2) * r2, Math.sin(a2) * r2]);
              }
              taperLine(g0, pts, W * 0.1, ue * 0.85);
            }
            g0.restore();
          }
          // เส้นลมบางรอบการ์ด (Big = 3 ชั้นหมุนสวนกัน)
          const rings = big ? 3 : 1;
          const per = big ? 3 : 4;
          for (let r = 0; r < rings; r++) {
            const rr = W * (big ? 0.95 + 0.28 * r : 0.92) * (1.12 - 0.12 * grow) * (1 - 0.55 * col);
            const dirn = r % 2 ? -1 : 1;
            for (let j = 0; j < per; j++) {
              const base = (t / 1000) * speed * dirn * (1 - 0.12 * r) + (j * Math.PI * 2) / per + r * 0.9;
              const span = 0.9 + 0.7 * grow;
              const pts: [number, number][] = [];
              for (let s2 = 0; s2 <= 10; s2++) {
                // หัวเส้นนำ หางตามหลัง (ตามทิศหมุน)
                const a2 = base - dirn * (span * s2) / 10;
                // เส้นลมไม่เป็นวงกลมเป๊ะ: ส่ายเข้าออกเล็กน้อย
                const r2 = rr * (1 + 0.06 * Math.sin(a2 * 3 + t / 120 + j));
                pts.push([Math.cos(a2) * r2, Math.sin(a2) * r2 * 1.22]);
              }
              taperLine(g1, pts, W * (big ? 0.075 : 0.06), ue * (big ? 0.9 : 0.85));
            }
          }
          g1.restore();
        }
      }
      // ---- ห่อการ์ด: ริ้วลมพันเป็นเกลียว ----
      if (t >= lift && t < hit + 240) {
        const ramp = t < wind ? 0.65 * smooth((t - lift) / (wind - lift)) : t < hit ? 0.65 + 0.35 * smooth((t - wind) / Math.max(1, hit - wind)) : 1 - smooth((t - hit) / 240);
        if (ramp > 0.002) {
          g1.save();
          g1.translate(cx, cy);
          g1.rotate(ang - Math.PI / 2);
          g1.globalCompositeOperation = 'lighter';
          const rw = W * (big ? 0.66 : 0.6);
          const rh = H * (big ? 0.62 : 0.56);
          // Big: แสงเขียวอ่อนตามขอบ (วงรีจาง ๆ)
          if (big) {
            g1.globalAlpha = 0.3 * ramp;
            g1.strokeStyle = WIND_LINE.mid;
            g1.lineWidth = W * 0.05;
            g1.beginPath();
            g1.ellipse(0, 0, rw * 1.02, rh * 1.02, 0, 0, Math.PI * 2);
            g1.stroke();
            g1.globalAlpha = 0.16 * ramp;
            g1.fillStyle = WIND_LINE.glow;
            g1.fill();
          }
          // ริ้วลม: เกลียวพันรอบการ์ด (ตามแนวยาวการ์ด) เลื่อนจากหัว (+y) ไปท้ายตลอด
          const ribbons = big ? 3 : 2;
          const turns = 1.6;
          for (let r = 0; r < ribbons; r++) {
            const ph = (r / ribbons) * Math.PI * 2 + now / 110;
            const N = 22;
            let px = 0;
            let py = 0;
            for (let s2 = 0; s2 <= N; s2++) {
              const f = s2 / N;
              const yy = rh * (1 - 2 * f);
              const th = f * turns * Math.PI * 2 + ph;
              const xx = Math.sin(th) * rw;
              if (s2) {
                // ด้านหน้าการ์ด (cos > 0) = สว่าง · ด้านหลัง = จางมาก
                const front = Math.cos(th);
                const edge = Math.sin(Math.PI * f);
                g1.globalAlpha = ramp * edge * (front > 0 ? 0.25 + 0.65 * front : 0.12);
                g1.strokeStyle = front > 0.5 ? WIND_LINE.core : WIND_LINE.mid;
                g1.lineWidth = W * (big ? 0.06 : 0.042) * (0.5 + 0.5 * Math.max(0, front));
                g1.lineCap = 'round';
                g1.beginPath();
                g1.moveTo(px, py);
                g1.lineTo(xx, yy);
                g1.stroke();
              }
              px = xx;
              py = yy;
            }
          }
          g1.restore();
        }
      }
      // ---- หัวการ์ด: ใบมีดลมจันทร์เสี้ยว (ตอนพุ่ง) ----
      if (t >= wind - 140 && t < hit + 240) {
        const uu = t < hit ? smooth((t - (wind - 140)) / 140) : 1 - smooth((t - hit) / 240);
        if (uu > 0.002) {
          const layers = big ? 3 : 1;
          for (let lI = layers - 1; lI >= 0; lI--) {
            // ชั้นหลังไล่ตามหลังเล็กน้อย + เล็กลง + จางลง · สั่นพลิ้วเบา ๆ
            const back = H * (0.42 - 0.16 * lI);
            const wob = Math.sin(now / 55 + lI * 1.7) * W * 0.03;
            const R = W * (big ? 0.95 : 0.85) * (1 - 0.14 * lI) * (0.6 + 0.4 * uu);
            g1.save();
            g1.translate(cx + aim[0] * back - aim[1] * wob, cy + aim[1] * back + aim[0] * wob);
            g1.rotate(ang);
            g1.globalCompositeOperation = 'lighter';
            // จันทร์เสี้ยว: โค้งนอก (นูนไปทางหน้า) ลบโค้งใน = ใบมีดบางปลายแหลมสองข้าง
            const thick = R * (big ? 0.32 : 0.28);
            const gr = g1.createLinearGradient(thick, 0, -R * 0.6, 0);
            gr.addColorStop(0, 'rgba(255,255,255,1)');
            gr.addColorStop(0.35, 'rgba(190,255,215,0.85)');
            gr.addColorStop(1, 'rgba(60,200,120,0)');
            g1.globalAlpha = uu * (1 - 0.3 * lI);
            g1.fillStyle = gr;
            g1.beginPath();
            g1.moveTo(-R * 0.55, -R);
            g1.quadraticCurveTo(thick * 2.2, 0, -R * 0.55, R);
            g1.quadraticCurveTo(thick * 0.2, 0, -R * 0.55, -R);
            g1.closePath();
            g1.fill();
            // ขอบคมสว่าง
            g1.globalAlpha = uu * 0.9 * (1 - 0.35 * lI);
            g1.strokeStyle = WIND_LINE.core;
            g1.lineWidth = W * 0.018;
            g1.beginPath();
            g1.moveTo(-R * 0.55, -R);
            g1.quadraticCurveTo(thick * 2.2, 0, -R * 0.55, R);
            g1.stroke();
            g1.restore();
          }
          // แกนแสงใสที่หัว (เบากว่าไฟ: ลมใส)
          const L = H * (big ? 0.8 : 0.66);
          const Wd = W * (big ? 1.2 : 1.0);
          g1.save();
          g1.translate(cx + aim[0] * H * 0.36, cy + aim[1] * H * 0.36);
          g1.rotate(ang);
          g1.globalCompositeOperation = 'lighter';
          g1.globalAlpha = 0.55 * uu;
          g1.drawImage(sprite.core, -L * 0.3, -Wd * 0.35, L * 0.6, Wd * 0.7);
          g1.restore();
          // เส้นลมสั้น ๆ พัดผ่านข้างหัวการ์ดไปทางท้าย (ความรู้สึกเร็ว)
          if (t < hit && Math.random() < 0.7 * q) {
            const sd = Math.random() < 0.5 ? -1 : 1;
            const px = -aim[1] * sd;
            const py = aim[0] * sd;
            const hx = cx + aim[0] * H * rand(0.1, 0.45) + px * W * rand(0.45, 0.8);
            const hy = cy + aim[1] * H * rand(0.1, 0.45) + py * W * rand(0.45, 0.8);
            const v = W * rand(3.5, 6);
            parts.push({ kind: 'spark', layer: 1, x: hx, y: hy, vx: -aim[0] * v, vy: -aim[1] * v, drag: 3, lift: 0, born: now, life: rand(180, 300), size: W * rand(0.02, 0.035), grow: 0, a: 1 });
          }
        }
      }
    };

    /**
     * ความมืด = ทรงกลมความมืด (ตามวิดีโออ้างอิงของเจ้าของโปรเจกต์ · แทน Poison)
     *  ชาร์จ-พุ่ง = เปลือกเงาม่วงมันวาวรูปหยดห่อการ์ด (หัวมน เรียวไปท้าย) · Big + ริ้วเงาแบบผ้าหลายเส้นลากตาม (แบน พลิ้ว บิดตัว · ไม่ใช่หนวด)
     *  ปกติ = เปลือกเล็กกว่า ริ้วจาง 2 เส้นสั้น ๆ
     */
    const drawDark = (t: number, now: number) => {
      const k = cv.width / (cv.getBoundingClientRect().width || 1);
      const W = w * k;
      const H = h * k;
      const [cx, cy] = center;
      // ---- ริ้วเงาแบบผ้า (ใต้การ์ด) ----
      const LIFE = big ? 520 : 360;
      while (wpath.length && now - wpath[0]!.t > LIFE) wpath.shift();
      if (wpath.length > 1) {
        const pts: { x: number; y: number; t: number; nx: number; ny: number; d: number }[] = [];
        let p0 = wpath[0]!;
        let first = true;
        let acc = 0;
        for (let i = 1; i < wpath.length; i++) {
          const p1 = wpath[i]!;
          const dx = p1.x - p0.x;
          const dy = p1.y - p0.y;
          const L = Math.hypot(dx, dy);
          if (L < W * 0.02) continue;
          const n = Math.max(1, Math.min(14, Math.ceil(L / (W * 0.15))));
          for (let j = first ? 0 : 1; j <= n; j++) {
            const ff = j / n;
            pts.push({ x: p0.x + dx * ff, y: p0.y + dy * ff, t: p0.t + (p1.t - p0.t) * ff, nx: -dy / L, ny: dx / L, d: acc + L * ff });
          }
          first = false;
          acc += L;
          p0 = p1;
        }
        const strands = big ? 6 : 3;
        for (let sI = 0; sI < strands; sI++) {
          const ph = sI * 1.9 + 0.7;
          const spd = 95 + (sI % 3) * 35;
          const amp = W * (big ? 0.42 : 0.25) * (sI % 2 ? 1 : 0.7);
          const wl = W * (big ? 1.4 : 1.2) * (1 + sI * 0.15);
          const off = (p: (typeof pts)[number]) => Math.sin(p.d / wl + ph - now / spd) * amp * Math.min(1, (acc - p.d) / (W * 1.4));
          // ผ้าบิด: ความกว้างตาม |cos| ของเฟส (ด้านแบนหันมา = กว้าง · ด้านสันหันมา = บาง) + ด้านหน้าผ้ามีไฮไลต์ม่วงแดง
          const tw = (p: (typeof pts)[number]) => Math.cos(p.d / (wl * 0.7) + ph * 1.3 - now / 140);
          for (let pass = 0; pass < 2; pass++) {
            for (let i = 1; i < pts.length; i++) {
              const a = pts[i - 1]!;
              const b = pts[i]!;
              const u = Math.min(1, Math.max(0, (now - b.t) / LIFE));
              const twist = tw(b);
              // เรียวปลาย: ตามเวลา (u → 1 = แคบจนหมด) และตามระยะจากจุดเริ่มทาง (ปลายแรกไม่ตัดทื่อ)
              const tip = Math.pow(1 - u, 0.9) * smooth((b.d - pts[0]!.d) / (W * 1.1));
              const wd = W * (big ? 0.38 : 0.18) * (0.4 + 0.6 * Math.abs(twist)) * tip;
              const oa = off(a);
              const ob = off(b);
              g0.lineCap = 'round';
              if (pass === 0) {
                g0.globalCompositeOperation = 'source-over';
                g0.globalAlpha = Math.pow(1 - u, 1.2) * (big ? 0.9 : 0.6) * Math.min(1, tip * 2);
                g0.strokeStyle = 'rgba(40,10,75,1)';
                g0.lineWidth = wd;
              } else {
                if (twist < 0.2) continue;
                g0.globalCompositeOperation = 'lighter';
                g0.globalAlpha = Math.pow(1 - u, 1.4) * twist * (big ? 0.8 : 0.5) * Math.min(1, tip * 2);
                g0.strokeStyle = ORB_SPIKE.main;
                g0.lineWidth = Math.max(0.8, wd * 0.18);
              }
              g0.beginPath();
              g0.moveTo(a.x + a.nx * oa, a.y + a.ny * oa);
              g0.lineTo(b.x + b.nx * ob, b.y + b.ny * ob);
              g0.stroke();
            }
          }
        }
      }
      if (!aim) return;
      const ang = Math.atan2(aim[1], aim[0]);
      // ---- เงามืดรองใต้เปลวพลังงาน (หลังการ์ด): ก้อนเงาไหลไปท้าย พลิ้วตามเวลา ----
      // (เปลวพลังงานห่อการ์ดเอง = อนุภาค wrap แบบเดียวกับไฟ ใช้ภาพม่วง · เดิมเป็นเปลือกรูปหยด เจ้าของโปรเจกต์: ดูเป็นหยดน้ำ)
      if (t >= lift - 60 && t < hit + 200) {
        const al = t < wind ? 0.6 * smooth((t - (lift - 60)) / (wind - lift + 60)) : t < hit ? 0.6 + 0.2 * smooth((t - wind) / Math.max(1, hit - wind)) : 0.8 * (1 - smooth((t - hit) / 200));
        for (let j = 0; j < 5; j++) {
          const f2 = j / 4;
          const back = H * (0.05 + 0.55 * f2);
          const wob = Math.sin(now / 110 + j * 1.4) * W * 0.12 * f2;
          const sz = W * (big ? 1.9 : 1.55) * (1 - 0.35 * f2) * (0.92 + 0.08 * Math.sin(now / 90 + j));
          g0.globalCompositeOperation = 'source-over';
          g0.globalAlpha = al * (0.75 - 0.4 * f2);
          g0.drawImage(sprite.smoke, cx - aim[0] * back - aim[1] * wob - sz / 2, cy - aim[1] * back + aim[0] * wob - sz / 2, sz, sz);
        }
      }
    };

    /**
     * แสง: วาดรูปทรงต่อเนื่องที่ยึดกับการ์ด (ทุกชั้นเฟดเข้า/ออก · ก่อตัวแบบเด้ง · เคลื่อนไหวตลอด)
     *  ชาร์จ (Big) = วงเรขาคณิต 2 ชั้นหมุนสวนกันใต้การ์ด + เสาแสงส่องลงจากด้านบน · (ประกาย/เส้นแสงบรรจบ = อนุภาค twinkle / ray)
     *  ห่อการ์ด = ขอบการ์ดเรืองขาวคม + แสงวิ่งรอบขอบ 2 จุด · Big + ผลึกเล็กเกาะรอบขอบ หักเหสีรุ้งจาง ๆ
     *  หัวการ์ด = แฉกดาว 4 แฉก (Big 8 แฉก) หมุนช้า เต้นเบา ๆ
     *  หาง = ลำแสงตรงคมปลายเรียว (Big 3 เส้นขนาน) + ประกายหลุดตามหลัง
     */
    /**
     * ศักดิ์สิทธิ์: วาดรูปทรงต่อเนื่องที่ยึดกับการ์ด (ก่อตัวแบบเด้ง · เคลื่อนไหวตลอด · ปลายเรียว)
     *  ชาร์จ = รัศมีทองหลังการ์ด (ปกติ) · Big = วงอักขระทอง 2 ชั้นหมุนสวนใต้การ์ด · ขนนก = อนุภาค feather
     *  ห่อการ์ด = เปลวทองนุ่ม (อนุภาค wrap ภาพทอง) · Big + ปีกแสงทองคู่กางจากข้างการ์ด กระพือช้า ๆ
     *  หัวการ์ด = วงรัศมีทองนำหน้า (Big 2 วงหมุนสวน)
     *  หาง = ริ้วแสงทองนุ่มปลายเรียว + ขนนกหลุด · Big กว้างขึ้น + เงาปีกทิ้งตามทาง
     */
    const drawDivine = (t: number, now: number) => {
      const k = cv.width / (cv.getBoundingClientRect().width || 1);
      const W = w * k;
      const H = h * k;
      const [cx, cy] = center;
      // ---- หาง: ริ้วแสงทองนุ่ม ----
      const LIFE = big ? 500 : 400;
      while (wpath.length && now - wpath[0]!.t > LIFE) wpath.shift();
      if (wpath.length > 1) {
        const pts: { x: number; y: number; t: number; nx: number; ny: number; d: number }[] = [];
        let p0 = wpath[0]!;
        let first = true;
        let acc = 0;
        for (let i = 1; i < wpath.length; i++) {
          const p1 = wpath[i]!;
          const dx = p1.x - p0.x;
          const dy = p1.y - p0.y;
          const L = Math.hypot(dx, dy);
          if (L < W * 0.02) continue;
          const n = Math.max(1, Math.min(12, Math.ceil(L / (W * 0.18))));
          for (let j = first ? 0 : 1; j <= n; j++) {
            const ff = j / n;
            pts.push({ x: p0.x + dx * ff, y: p0.y + dy * ff, t: p0.t + (p1.t - p0.t) * ff, nx: -dy / L, ny: dx / L, d: acc + L * ff });
          }
          first = false;
          acc += L;
          p0 = p1;
        }
        g0.globalCompositeOperation = 'lighter';
        g0.lineCap = 'round';
        for (let pass = 0; pass < 3; pass++) {
          for (let i = 1; i < pts.length; i++) {
            const a = pts[i - 1]!;
            const b = pts[i]!;
            const u = Math.min(1, Math.max(0, (now - b.t) / LIFE));
            const tip = Math.pow(1 - u, 1.1) * smooth((b.d - pts[0]!.d) / (W * 1.1));
            if (tip <= 0.003) continue;
            // ริ้วนุ่ม: ส่ายเบา ๆ เป็นคลื่นยาว
            const wv = (p: typeof a) => Math.sin(p.d / (W * 1.6) - now / 160) * W * 0.06;
            g0.globalAlpha = pass === 0 ? tip * 0.25 : pass === 1 ? tip * 0.6 : Math.min(1, tip * 1.4);
            g0.strokeStyle = pass === 0 ? GOLD.deep : pass === 1 ? GOLD.gold : GOLD.hi;
            g0.lineWidth = W * (big ? [0.8, 0.32, 0.07] : [0.55, 0.22, 0.05])[pass]! * tip;
            g0.beginPath();
            g0.moveTo(a.x + a.nx * wv(a), a.y + a.ny * wv(a));
            g0.lineTo(b.x + b.nx * wv(b), b.y + b.ny * wv(b));
            g0.stroke();
          }
        }
      }
      if (!aim) return;
      const ang = Math.atan2(aim[1], aim[0]);
      // ---- ชาร์จ: รัศมีหลังการ์ด / Big วงอักขระใต้การ์ด ----
      if (t >= lift - 120 && t < wind + 260) {
        const grow = backOut((t - (lift - 120)) / (wind - lift + 120), 1.6);
        const col = t > wind ? smooth((t - wind) / 260) : 0;
        const ue = Math.min(1, Math.max(0, (t - (lift - 120)) / 160)) * (1 - col);
        if (ue > 0.002) {
          if (big) {
            drawRuneCircle(g0, cx, cy + H * 0.4, W * 1.35 * grow, (t / 1000) * 0.9, ue);
            drawRuneCircle(g0, cx, cy + H * 0.4, W * 0.9 * grow, -(t / 1000) * 1.4, ue * 0.85);
          }
          // รัศมีทองหลังการ์ด (เต้นเบา ๆ · ลอยขึ้นลงช้า ๆ)
          drawHalo(g0, cx, cy - H * 0.05 + Math.sin(t / 260) * H * 0.02, W * (big ? 0.95 : 0.8) * grow * (1 + 0.03 * Math.sin(t / 90)), 0, 1, ue * 0.8, t, 0.8);
        }
      }
      // ---- Big: ปีกแสงทองคู่กางจากข้างการ์ด กระพือช้า ๆ (ชาร์จ → พุ่ง) ----
      if (big && t >= lift && t < hit + 260) {
        const open = backOut(Math.min(1, (t - lift) / (wind - lift + 60)), 1.4);
        const al = t < hit ? Math.min(1, (t - lift) / 160) : 1 - smooth((t - hit) / 260);
        const flap = Math.sin(now / 170) * 0.22;
        const back = ang + Math.PI;
        for (const sd of [-1, 1]) {
          const px = cx - aim[1] * sd * W * 0.35 - aim[0] * H * 0.05;
          const py = cy + aim[0] * sd * W * 0.35 - aim[1] * H * 0.05;
          drawWing(g0, px, py, back - sd * 0.15, -sd, W * 1.5, open, flap, al);
        }
      }
      // ---- หัวการ์ด: วงรัศมีทองนำหน้า (ตอนพุ่ง · ตั้งฉากกับทิศพุ่ง) ----
      if (t >= wind - 120 && t < hit + 220) {
        const uu = t < hit ? backOut((t - (wind - 120)) / 160, 2) : 1 - smooth((t - hit) / 220);
        if (uu > 0.002) {
          const hx = cx + aim[0] * H * 0.62;
          const hy = cy + aim[1] * H * 0.62;
          const R = W * (big ? 0.62 : 0.5) * Math.max(0, uu);
          drawHalo(g1, hx, hy, R, ang, 0.35, Math.min(1, uu), now);
          if (big) drawHalo(g1, hx + aim[0] * W * 0.18, hy + aim[1] * W * 0.18, R * 0.72, ang + Math.sin(now / 200) * 0.25, 0.32, Math.min(1, uu) * 0.85, -now);
          drawStarBurst(g1, hx, hy, R * 0.5, 4, now / 600, Math.min(1, uu) * 0.6, 1);
        }
      }
    };

    const drawLight = (t: number, now: number) => {
      const k = cv.width / (cv.getBoundingClientRect().width || 1);
      const W = w * k;
      const H = h * k;
      const [cx, cy] = center;
      // ---- หาง: ลำแสงตรงคม ----
      const LIFE = big ? 420 : 340;
      while (wpath.length && now - wpath[0]!.t > LIFE) wpath.shift();
      if (wpath.length > 1) {
        const pts: { x: number; y: number; t: number; nx: number; ny: number; d: number }[] = [];
        let p0 = wpath[0]!;
        let first = true;
        let acc = 0;
        for (let i = 1; i < wpath.length; i++) {
          const p1 = wpath[i]!;
          const dx = p1.x - p0.x;
          const dy = p1.y - p0.y;
          const L = Math.hypot(dx, dy);
          if (L < W * 0.02) continue;
          const n = Math.max(1, Math.min(12, Math.ceil(L / (W * 0.2))));
          for (let j = first ? 0 : 1; j <= n; j++) {
            const ff = j / n;
            pts.push({ x: p0.x + dx * ff, y: p0.y + dy * ff, t: p0.t + (p1.t - p0.t) * ff, nx: -dy / L, ny: dx / L, d: acc + L * ff });
          }
          first = false;
          acc += L;
          p0 = p1;
        }
        const lines = big ? [-1, 0, 1] : [0];
        g0.globalCompositeOperation = 'lighter';
        g0.lineCap = 'round';
        for (const ln of lines) {
          const off = ln * W * 0.24;
          for (let pass = 0; pass < 2; pass++) {
            for (let i = 1; i < pts.length; i++) {
              const a = pts[i - 1]!;
              const b = pts[i]!;
              const u = Math.min(1, Math.max(0, (now - b.t) / LIFE));
              // ปลายเรียวทั้งสองด้าน (ตามเวลา + ตามระยะจากจุดเริ่ม) · เส้นข้างสั้นกว่าเส้นกลาง
              const tip = Math.pow(1 - u, ln ? 1.4 : 0.9) * smooth((b.d - pts[0]!.d) / (W * 0.9));
              if (tip <= 0.003) continue;
              g0.globalAlpha = pass ? Math.min(1, tip * 1.6) : tip * 0.35;
              g0.strokeStyle = pass ? LIGHT_LINE.core : ln ? LIGHT_LINE.sky : LIGHT_LINE.gold;
              g0.lineWidth = W * (pass ? (ln ? 0.03 : 0.055) : ln ? 0.14 : 0.24) * tip;
              g0.beginPath();
              g0.moveTo(a.x + a.nx * off, a.y + a.ny * off);
              g0.lineTo(b.x + b.nx * off, b.y + b.ny * off);
              g0.stroke();
            }
          }
        }
      }
      if (!aim) return;
      const ang = Math.atan2(aim[1], aim[0]);
      // ---- ชาร์จ (Big): วงเรขาคณิตใต้การ์ด + เสาแสงส่องลง ----
      if (big && t >= lift - 120 && t < wind + 240) {
        const grow = backOut((t - (lift - 120)) / (wind - lift + 120), 1.5);
        const col = t > wind ? smooth((t - wind) / 240) : 0;
        const ue = Math.min(1, Math.max(0, (t - (lift - 120)) / 160)) * (1 - col);
        if (ue > 0.002) {
          g0.save();
          g0.translate(cx, cy + H * 0.4);
          g0.scale(1, 0.34);
          g0.globalCompositeOperation = 'lighter';
          g0.lineJoin = 'round';
          for (const [n, rr, dir, col2] of [[6, 1.15, 1, LIGHT_LINE.gold], [8, 0.85, -1, LIGHT_LINE.core]] as const) {
            const R = W * rr * grow;
            const rot = (t / 1000) * 1.2 * dir;
            g0.globalAlpha = ue * 0.8;
            g0.strokeStyle = col2;
            g0.lineWidth = W * 0.035;
            g0.beginPath();
            for (let i = 0; i <= n; i++) {
              const a = rot + (i / n) * Math.PI * 2;
              if (i) g0.lineTo(Math.cos(a) * R, Math.sin(a) * R);
              else g0.moveTo(Math.cos(a) * R, Math.sin(a) * R);
            }
            g0.stroke();
            // ขีดบอกจังหวะรอบวง (วงอักขระแสง)
            for (let i = 0; i < n * 2; i++) {
              const a = -rot + (i / (n * 2)) * Math.PI * 2;
              g0.globalAlpha = ue * 0.6 * (0.6 + 0.4 * Math.sin(t / 90 + i));
              g0.beginPath();
              g0.moveTo(Math.cos(a) * R * 1.08, Math.sin(a) * R * 1.08);
              g0.lineTo(Math.cos(a) * R * 1.18, Math.sin(a) * R * 1.18);
              g0.stroke();
            }
          }
          g0.restore();
          // ลำแสงสั้นส่องลงที่การ์ด (เหนือการ์ดพอประมาณ · ไม่ใช่จากขอบจอ: ลดให้เท่าธาตุอื่น)
          const bw = W * (0.95 + 0.08 * Math.sin(t / 70)) * Math.min(1, grow);
          const top = cy - H * 1.7;
          const gr = g1.createLinearGradient(cx, top, cx, cy);
          gr.addColorStop(0, 'rgba(255,250,230,0)');
          gr.addColorStop(0.7, 'rgba(255,248,225,0.3)');
          gr.addColorStop(1, 'rgba(255,255,255,0.5)');
          g1.globalCompositeOperation = 'lighter';
          g1.globalAlpha = ue * 0.65;
          g1.fillStyle = gr;
          g1.beginPath();
          g1.moveTo(cx - bw * 0.3, top);
          g1.lineTo(cx + bw * 0.3, top);
          g1.lineTo(cx + bw / 2, cy);
          g1.lineTo(cx - bw / 2, cy);
          g1.closePath();
          g1.fill();
        }
      }
      // ---- ห่อการ์ด: ขอบเรืองขาวคม + แสงวิ่งรอบขอบ (+ Big ผลึกเกาะขอบ) ----
      if (t >= lift && t < hit + 220) {
        const ramp = t < wind ? 0.6 * smooth((t - lift) / (wind - lift)) : t < hit ? 0.6 + 0.4 * smooth((t - wind) / Math.max(1, hit - wind)) : 1 - smooth((t - hit) / 220);
        if (ramp > 0.002) {
          g1.save();
          g1.translate(cx, cy);
          g1.rotate(ang - Math.PI / 2);
          const hw = W * 0.53;
          const hh = H * 0.53;
          // จุดบนขอบสี่เหลี่ยม ตามสัดส่วนเส้นรอบรูป 0..1
          const per = (f2: number): [number, number] => {
            const P = 4 * (hw + hh);
            let d = (((f2 % 1) + 1) % 1) * P;
            if (d < 2 * hw) return [-hw + d, -hh];
            d -= 2 * hw;
            if (d < 2 * hh) return [hw, -hh + d];
            d -= 2 * hh;
            if (d < 2 * hw) return [hw - d, hh];
            d -= 2 * hw;
            return [-hw, hh - d];
          };
          g1.globalCompositeOperation = 'lighter';
          g1.lineJoin = 'round';
          for (const [col, wd, al] of [[LIGHT_LINE.gold, 0.12, 0.3], [LIGHT_LINE.core, 0.025, 0.9]] as const) {
            g1.globalAlpha = ramp * al * (0.85 + 0.15 * Math.sin(now / 80));
            g1.strokeStyle = col;
            g1.lineWidth = W * wd;
            g1.strokeRect(-hw, -hh, hw * 2, hh * 2);
          }
          // แสงวิ่งรอบขอบ 2 จุด (หัวสว่าง หางเรียว)
          for (const off of [0, 0.5]) {
            const head = now / 520 + off;
            for (let j = 0; j < 10; j++) {
              const [x0, y0] = per(head - j * 0.012);
              const [x1, y1] = per(head - (j + 1) * 0.012);
              const ff = 1 - j / 10;
              g1.globalAlpha = ramp * ff;
              g1.strokeStyle = j < 2 ? LIGHT_LINE.core : LIGHT_LINE.gold;
              g1.lineWidth = W * 0.06 * ff;
              g1.lineCap = 'round';
              g1.beginPath();
              g1.moveTo(x0, y0);
              g1.lineTo(x1, y1);
              g1.stroke();
            }
          }
          // Big: ผลึกเล็กเกาะรอบขอบ ชี้ออกนอก (แต่ละชิ้นโผล่ไม่พร้อมกัน · ส่ายเบา ๆ · สีรุ้งไล่ตามเวลา)
          if (big) {
            for (let i = 0; i < 12; i++) {
              const f2 = i / 12 + 0.04;
              const [px, py] = per(f2);
              const pop = backOut(Math.min(1, Math.max(0, (t - lift - hash1(i + 3) * 160) / 180)), 2);
              const outA = Math.atan2(py, px) + Math.sin(now / 150 + i) * 0.15;
              drawPrism(g1, px + Math.cos(outA) * W * 0.06, py + Math.sin(outA) * W * 0.06, W * 0.11 * pop, outA, ramp * Math.min(1, pop), now * 0.25 + i * 30);
            }
          }
          g1.restore();
        }
      }
      // ---- หัวการ์ด: แฉกดาว (ตอนพุ่ง) ----
      if (t >= wind - 120 && t < hit + 200) {
        const uu = t < hit ? backOut((t - (wind - 120)) / 160, 2) : 1 - smooth((t - hit) / 200);
        if (uu > 0.002) {
          const R = W * (big ? 0.95 : 0.7) * (0.9 + 0.1 * Math.sin(now / 60));
          const hx = cx + aim[0] * H * 0.5;
          const hy = cy + aim[1] * H * 0.5;
          drawStarBurst(g1, hx, hy, R, big ? 8 : 4, ang + now / (big ? 700 : 900), Math.min(1, uu), Math.max(0, uu));
        }
      }
    };

    const step = (now: number) => {
      const box = cv.getBoundingClientRect();
      if (cv.width !== Math.round(box.width * dpr)) {
        cv.width = Math.round(box.width * dpr);
        cv.height = Math.round(box.height * dpr);
        cv2.width = cv.width;
        cv2.height = cv.height;
      }
      const k = cv.width / (box.width || 1);
      const el = follow.current;
      const ct = clock?.current?.currentTime;
      const t = typeof ct === 'number' ? ct : now - t0;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      // ตามการ์ดตลอดฉาก (เดิมเฉพาะก่อนชน + 120 ms: เครื่องช้า เฟรมข้ามช่วงนั้น = ไฟค้างกลางทาง + ไม่มีปะทะ)
      if (el) {
        const r = el.getBoundingClientRect();
        const cx = (r.left + r.width / 2 - box.left) * k;
        const cy = (r.top + r.height / 2 - box.top) * k;
        center = [cx, cy];
        const W = w * k;
        if (prev) {
          const dx = cx - prev[0];
          const dy = cy - prev[1];
          const d = Math.hypot(dx, dy);
          if (d > W * 0.02 && t >= wind - 20) dir = [dx / d, dy / d];
          if (t >= wind - 20 && d > W * 0.02) aim = dir;
          else if (t < wind - 20 && t > lift && d > W * 0.003) aim = [-dx / d, -dy / d];
          // ---- พุ่ง: เปลวไฟตามทางที่การ์ดผ่าน (หนาที่หัว เรียว/มอดไปทางท้าย) ----
          if (div && t >= wind - 10 && t <= hit + 30 && d > W * 0.03) {
            // ริ้วแสงทอง: จดตำแหน่ง (วาดตอนวาด) + ขนนกหลุดลอยตามหลัง
            wpath.push({ x: prev[0], y: prev[1], t: now - 8 }, { x: cx, y: cy, t: now });
            const nx = -dy / d;
            const ny = dx / d;
            leafDist += d;
            const SPACE = W * (big ? 0.45 : 0.75) / Math.max(0.5, q);
            while (leafDist >= SPACE) {
              leafDist -= SPACE;
              const side = rand(-1, 1);
              parts.push({ kind: 'feather', layer: Math.random() < 0.5 ? 1 : 0, x: cx - (dx / d) * W * 0.4 + nx * side * W * 0.45, y: cy - (dy / d) * W * 0.4 + ny * side * W * 0.45, vx: nx * side * W * 0.6 - (dx / d) * W * 0.6, vy: ny * side * W * 0.6 - (dy / d) * W * 0.6, drag: 2, lift: W * 0.6, born: now, life: rand(700, 1050), size: W * rand(0.08, 0.13) * (big ? 1.15 : 1), grow: 0, a: 1, rot: Math.atan2(dy, dx) + rand(-0.6, 0.6), vr: rand(-3, 3), flip: rand(4, 8) });
            }
          } else if (lite && t >= wind - 10 && t <= hit + 30 && d > W * 0.03) {
            // ลำแสง: จดตำแหน่ง (วาดตอนวาด) + ประกายหลุดตามหลัง · Big = ผลึกเล็กหลุดหมุนแล้วจาง + วงเรขาคณิตทิ้งไว้ทุก ๆ ระยะ
            wpath.push({ x: prev[0], y: prev[1], t: now - 8 }, { x: cx, y: cy, t: now });
            const nx = -dy / d;
            const ny = dx / d;
            const ns = Math.min(big ? 5 : 3, Math.round((d / W) * (big ? 2 : 1.3) * q) + 1);
            for (let i = 0; i < ns; i++) {
              const f = Math.random();
              const side = rand(-1, 1);
              const px = prev[0] + dx * f + nx * side * W * 0.4;
              const py = prev[1] + dy * f + ny * side * W * 0.4;
              if (big && Math.random() < 0.35) parts.push({ kind: 'prism', layer: 0, x: px, y: py, vx: nx * side * W * 0.8 - (dx / d) * W * 0.5, vy: ny * side * W * 0.8 - (dy / d) * W * 0.5, drag: 2, lift: W * 0.5, born: now, life: rand(380, 600), size: W * rand(0.06, 0.1), grow: 0, a: 1, rot: rand(0, Math.PI * 2), vr: rand(-8, 8), shade: Math.random() });
              else parts.push({ kind: 'twinkle', layer: 0, x: px, y: py, vx: nx * side * W * 0.5, vy: ny * side * W * 0.5, drag: 2, lift: 0, born: now, life: rand(300, 520), size: W * rand(0.06, 0.12), grow: 0, a: 1, rot: rand(0, Math.PI), vr: rand(-4, 4) });
            }
          } else if (dark && t >= wind - 10 && t <= hit + 30 && d > W * 0.03) {
            // ริ้วเงาแบบผ้า: จดตำแหน่ง (วาดตอนวาด)
            wpath.push({ x: prev[0], y: prev[1], t: now - 8 }, { x: cx, y: cy, t: now });
          } else if (air && t >= wind - 10 && t <= hit + 30 && d > W * 0.03) {
            // ริ้วลม: จดตำแหน่ง (วาดเป็นเกลียวตอนวาด) + ใบไม้หลุดตามหลังทุก ๆ ระยะเท่ากัน + ไอลมจาง ๆ
            wpath.push({ x: prev[0], y: prev[1], t: now - 8 }, { x: cx, y: cy, t: now });
            const nx = -dy / d;
            const ny = dx / d;
            const SPACE = W * (big ? 0.5 : 0.8) / Math.max(0.5, q);
            leafDist += d;
            while (leafDist >= SPACE) {
              leafDist -= SPACE;
              const f = Math.random();
              const side = Math.random() < 0.5 ? -1 : 1;
              const v = W * rand(0.6, 1.8);
              parts.push(leaf(now, prev[0] + dx * f + nx * side * W * rand(0.1, 0.4), prev[1] + dy * f + ny * side * W * rand(0.1, 0.4), nx * side * v - (dx / d) * W * 0.9, ny * side * v - (dy / d) * W * 0.9, W * rand(0.06, 0.1) * (big ? 1.15 : 1), rand(600, 950)));
            }
            if (Math.random() < 0.6) {
              const f = Math.random();
              parts.push({ kind: 'smoke', layer: 0, x: prev[0] + dx * f, y: prev[1] + dy * f, vx: -(dx / d) * W * 0.5, vy: -(dy / d) * W * 0.5, drag: 1.5, lift: 0, born: now, life: rand(380, 620), size: W * rand(0.8, 1.2) * (big ? 1.2 : 1), grow: 0.9, a: 0.28 });
            }
          } else if (water && t >= wind - 10 && t <= hit + 30 && d > W * 0.03) {
            // สายน้ำ: จดตำแหน่ง (วาดเป็นเส้นเรียบตอนวาด) + หยดน้ำสะบัดหลุดจากขอบแล้วร่วง
            wpath.push({ x: prev[0], y: prev[1], t: now - 8 }, { x: cx, y: cy, t: now });
            const nx = -dy / d;
            const ny = dx / d;
            const nd = Math.min(big ? 18 : 11, Math.round((d / W) * (big ? 7 : 4.5) * q) + 2);
            // ไอน้ำฟุ้งตามทาง (เพิ่มเนื้อสายน้ำ)
            for (let i = 0; i < (big ? 3 : 2); i++) {
              const f = Math.random();
              parts.push({ kind: 'smoke', layer: 0, x: prev[0] + dx * f, y: prev[1] + dy * f, vx: -(dx / d) * W * 0.4, vy: -(dy / d) * W * 0.4, drag: 1.5, lift: 0, born: now, life: rand(420, 700), size: W * rand(0.8, 1.2) * (big ? 1.2 : 1), grow: 0.8, a: 0.7 });
            }
            for (let i = 0; i < nd; i++) {
              const f = Math.random();
              const side = Math.random() < 0.5 ? -1 : 1;
              const ex = prev[0] + dx * f + nx * side * W * 0.22;
              const ey = prev[1] + dy * f + ny * side * W * 0.22;
              const v = W * rand(0.8, 2.2);
              parts.push({ kind: 'drop', layer: 1, x: ex, y: ey, vx: nx * side * v - (dx / d) * W * 0.6, vy: ny * side * v - (dy / d) * W * 0.6, drag: 1.5, lift: W * 7, born: now, life: rand(360, 620), size: W * rand(0.02, 0.04), grow: 0, a: 1 });
            }
          } else if (t >= wind - 10 && t <= hit + 30 && d > W * 0.03) {
            // ประทับเปลวไฟทุก ๆ SPACING ตามเส้นทาง (สม่ำเสมอ) · เกาะขอบบน/ล่างสลับกันเล็กน้อย = เปลวพลิ้ว
            const SPACING = W * (q < 1 ? 0.16 : 0.09);
            // ความกว้างหาง (เจ้าของโปรเจกต์กำหนด): Big = 0.24 · Normal เล็กกว่าเล็กน้อย (ไม่เล็กมาก) · แคบกว่าการ์ดทั้งคู่
            const spread = W * (big ? 0.24 : 0.2);
            const nx = -dy / d;
            const ny = dx / d;
            pathLen += d;
            while (stampDist + SPACING <= pathLen) {
              stampDist += SPACING;
              const f = 1 - (pathLen - stampDist) / d;
              const bx = prev[0] + dx * f;
              const by = prev[1] + dy * f;
              for (let j = 0; j < (big ? 2 : 1); j++) {
                const lat = rand(-1, 1) * spread * (0.4 + 0.6 * Math.random());
                const back = W * rand(0.5, 1.3);
                parts.push({ kind: 'flame', layer: 0, x: bx + nx * lat, y: by + ny * lat, vx: (-dx / d) * back + nx * lat * 1.2, vy: (-dy / d) * back + ny * lat * 1.2, drag: 3, lift: -W * 0.8 * R, born: now - (1 - f) * 16, life: rand(300, 480) * (big ? 1.3 : 1), size: W * (big ? rand(0.55, 0.74) : rand(0.48, 0.64)), grow: 0.6, a: rand(0.75, 1) });
              }
            }
            // สะเก็ดเล็กปลิวท้าย
            const sp = Math.round((big ? 5 : 2) * q);
            for (let i = 0; i < sp; i++) {
              const a = Math.atan2(-dy, -dx) + rand(-0.6, 0.6);
              const v = W * rand(2, 4.5);
              parts.push({ kind: 'spark', layer: 1, x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 2.5, lift: W * 1.2, born: now, life: rand(250, 480), size: W * rand(0.035, 0.06), grow: 0, a: 1 });
            }
          }
        }
        prev = [cx, cy];
        // ---- ปลอกไฟห่อตัวการ์ดถึงหัว (ชั้นหน้าการ์ด · เจ้าของโปรเจกต์ส่งภาพตัวอย่าง): ก่อตัวตอนชาร์จ → แรงสุดตอนพุ่ง → หยุดตอนชน ----
        // เปลวเกิดรอบตัวการ์ด หนาที่หัว แล้วไหลย้อนไปทางท้าย · โปร่งพอให้เห็นภาพการ์ด
        if ((!shaped || dark || div) && aim && t >= lift - 40 && t < hit + 20) {
          const ramp = t < wind ? 0.35 + 0.45 * easeIn(Math.max(0, (t - lift) / (wind - lift))) : 1;
          sheathAcc += (big ? 420 : 260) * Math.max(0.5, q) * ramp * dt;
          while (sheathAcc >= 1) {
            sheathAcc -= 1;
            // ยึดติดตัวการ์ด: เกิดค่อนไปทางหัว (+0.55 = เลยหัวไปนิด) แล้วไหลไปท้าย · ด้านข้างกว้างกว่าการ์ดเล็กน้อย
            const a0 = 0.62 - Math.pow(Math.random(), 1.6) * 0.95;
            parts.push({ kind: 'wrap', layer: 1, x: 0, y: 0, vx: 0, vy: 0, drag: 0, lift: 0, born: now, life: rand(180, 320) * (big ? 1.15 : 1), size: W * rand(0.42, 0.68) * (big ? 1.25 : 1), grow: 0.4, a: rand(0.45, 0.7) * (t >= wind ? 1 : 0.75) * ramp, r0: a0, th0: (Math.random() * 2 - 1) * (big ? 0.62 : 0.52), spin: rand(0.35, 0.7) });
          }
        }
        // ---- ชาร์จ: สะเก็ดไฟหมุนวนเข้าหาการ์ด (ยิ่งใกล้พุ่งยิ่งถี่) ----
        if (t >= lift - 80 && t < wind) {
          const u = Math.max(0, (t - (lift - 80)) / (wind - lift + 80));
          const rate = (big ? 220 : 120) * Math.max(0.5, q) * (0.25 + 0.75 * easeIn(u)); // ต่อวินาที
          emitAcc += rate * dt;
          while (emitAcc >= 1) {
            emitAcc -= 1;
            if (water) {
              // ฟองอากาศรอบการ์ด ลอยขึ้นช้า ๆ (ถี่น้อยกว่าสะเก็ดไฟ)
              // หยดน้ำหมุนวนเข้าหาการ์ด (ใช้ทาง orbit ด้วยภาพหยดน้ำ)
              parts.push({ kind: 'orbit', layer: Math.random() < 0.6 ? 1 : 0, x: cx, y: cy, vx: 0, vy: 0, drag: 0, lift: 0, born: now, life: rand(420, 680), size: W * rand(0.14, 0.24) * (big ? 1.25 : 1), grow: 0.4, a: 1, r0: W * rand(0.85, 1.25) * (big ? 1.5 : 1), th0: rand(0, Math.PI * 2), spin: rand(2.6, 4) });
              if (Math.random() < 0.45) {
                const ang = rand(0, Math.PI * 2);
                const rr = W * rand(0.4, 1.1) * (big ? 1.3 : 1);
                parts.push({ kind: 'bubble', layer: 1, x: cx + Math.cos(ang) * rr, y: cy + Math.sin(ang) * rr * 1.2, vx: rand(-0.2, 0.2) * W, vy: -W * rand(0.4, 0.9), drag: 0.5, lift: 0, born: now, life: rand(500, 850), size: W * rand(0.035, 0.08), grow: 0.3, a: 0.9 });
              }
              continue;
            }
            if (div) {
              // ศักดิ์สิทธิ์: ขนนกหมุนวนรอบการ์ด (ปกติ = ร่วงลงช้า ๆ · Big = หมุนเป็นเกลียวขึ้น) + ประกายทองเล็ก ๆ
              const r = Math.random();
              if (r < (big ? 0.42 : 0.22)) parts.push({ kind: 'feather', layer: Math.random() < 0.5 ? 1 : 0, x: 0, y: 0, vx: 0, vy: 0, drag: 0, lift: 0, born: now, life: rand(700, 1000), size: W * rand(0.09, 0.14) * (big ? 1.15 : 1), grow: 0, a: 1, rot: rand(0, Math.PI * 2), vr: rand(-2.5, 2.5), flip: rand(4, 7), r0: W * rand(0.8, 1.2) * (big ? 1.35 : 1), th0: rand(0, Math.PI * 2), spin: rand(1.6, 2.6) });
              else if (r < 0.55) parts.push({ kind: 'twinkle', layer: 1, x: 0, y: 0, vx: 0, vy: 0, drag: 0, lift: 0, born: now, life: rand(320, 520), size: W * rand(0.06, 0.1), grow: 0, a: 1, rot: rand(0, Math.PI), vr: rand(-3, 3), r0: W * rand(0.45, 1.1) * (big ? 1.3 : 1), th0: rand(0, Math.PI * 2) });
              continue;
            }
            if (lite) {
              // แสง: ประกายระยิบรอบการ์ด (เกิด-โต-หรี่ ไม่พร้อมกัน) + เส้นแสงบางบรรจบเข้าการ์ด
              const r = Math.random();
              if (r < 0.32) parts.push({ kind: 'twinkle', layer: Math.random() < 0.6 ? 1 : 0, x: 0, y: 0, vx: 0, vy: 0, drag: 0, lift: 0, born: now, life: rand(320, 560), size: W * rand(0.07, 0.14) * (big ? 1.2 : 1), grow: 0, a: 1, rot: rand(0, Math.PI), vr: rand(-3, 3), r0: W * rand(0.45, 1.2) * (big ? 1.3 : 1), th0: rand(0, Math.PI * 2) });
              else if (r < 0.5) parts.push({ kind: 'ray', layer: 1, x: 0, y: 0, vx: 0, vy: 0, drag: 0, lift: 0, born: now, life: rand(360, 560), size: W * rand(0.4, 0.7), grow: 0, a: 1, r0: W * rand(1.4, 2.1) * (big ? 1.3 : 1), th0: rand(0, Math.PI * 2) });
              continue;
            }
            if (dark) {
              // ความมืด: ประกายม่วงเล็ก ๆ หมุนวนเข้าเปลือกเงา (บางเบา)
              if (Math.random() < 0.3) parts.push({ kind: 'orbit', layer: Math.random() < 0.5 ? 1 : 0, x: cx, y: cy, vx: 0, vy: 0, drag: 0, lift: 0, born: now, life: rand(420, 680), size: W * rand(0.1, 0.16) * (big ? 1.2 : 1), grow: 0.4, a: 0.8, r0: W * rand(0.9, 1.3) * (big ? 1.4 : 1), th0: rand(0, Math.PI * 2), spin: rand(2.8, 4.2) });
              continue;
            }
            if (air) {
              // ลม: ประกายใสเล็ก ๆ หมุนวนเข้าหาการ์ด (บางกว่าไฟ: ลมต้องใส ไม่ทึบ)
              if (Math.random() < 0.35) parts.push({ kind: 'orbit', layer: Math.random() < 0.6 ? 1 : 0, x: cx, y: cy, vx: 0, vy: 0, drag: 0, lift: 0, born: now, life: rand(420, 680), size: W * rand(0.12, 0.2) * (big ? 1.2 : 1), grow: 0.4, a: 0.8, r0: W * rand(0.85, 1.25) * (big ? 1.5 : 1), th0: rand(0, Math.PI * 2), spin: rand(2.8, 4.2) });
              continue;
            }
            const r0 = W * rand(0.8, 1.25) * (big ? 1.5 : 1);
            parts.push({ kind: 'orbit', layer: Math.random() < 0.55 ? 1 : 0, x: cx, y: cy, vx: 0, vy: 0, drag: 0, lift: 0, born: now, life: rand(420, 680), size: W * rand(0.22, 0.36) * (big ? 1.25 : 1), grow: 0.5, a: 1, r0, th0: rand(0, Math.PI * 2), spin: rand(2.2, 3.6) });
          }
          // ลม: ใบไม้ปลิวหมุนวนรอบการ์ด (ปกติ 2–3 ใบ · Big = หมุนเป็นเกลียวขึ้น หลายใบ)
          if (air) {
            leafAcc += ((big ? 14 : 3) / Math.max(0.15, (wind - lift + 80) / 1000)) * Math.max(0.5, q) * dt;
            while (leafAcc >= 1) {
              leafAcc -= 1;
              parts.push(leaf(now, cx, cy, 0, 0, W * rand(0.07, 0.11) * (big ? 1.15 : 1), rand(650, 950), { layer: Math.random() < 0.55 ? 1 : 0, r0: W * rand(0.9, 1.3) * (big ? 1.45 : 1), th0: rand(0, Math.PI * 2), spin: rand(2.4, 3.6) * (big ? 1 : 0.8) }));
            }
          }
          // Big: เปลวไฟลุกรอบขอบการ์ด (ลอยขึ้น)
          if (!shaped && big && Math.random() < 0.9 * q * (0.3 + 0.7 * u)) {
            const side = Math.random();
            const ex = cx + (side < 0.5 ? rand(-0.5, 0.5) * W : (side < 0.75 ? -0.5 : 0.5) * W);
            const ey = cy + (side < 0.5 ? (Math.random() < 0.5 ? -0.5 : 0.5) * h * k : rand(-0.5, 0.5) * h * k);
            parts.push({ kind: 'flame', layer: 0, x: ex, y: ey, vx: rand(-0.2, 0.2) * W, vy: -W * rand(0.6, 1.2) * R, drag: 1.5, lift: -W * 1.5 * R, born: now, life: rand(380, 620), size: W * rand(0.35, 0.55), grow: 0.8, a: rand(0.6, 0.9) });
          }
        }
      }
      // ---- ชน: ที่จุดชนที่คำนวณจากเป้า (ไม่อ่านจากตำแหน่งการ์ดในเฟรมนั้น) ----
      if (!impactDone && t >= hit) {
        impactDone = true;
        const p = impactAt?.current;
        // พิกัด fixed → canvas: canvas คลุมทั้งกรอบอ้างอิง (inset-0) · สเกลตามขนาด layout (ไม่ใช่ขนาดที่เห็นหลังย่อทั้งหน้า)
        const kl = cv.width / (cv.clientWidth || 1);
        if (p) spawnImpact(now, p.x * kl, p.y * kl, k);
        else spawnImpact(now, center[0] + dir[0] * h * k * 0.55, center[1] + dir[1] * h * k * 0.55, k);
      }

      g0.clearRect(0, 0, cv.width, cv.height);
      g1.clearRect(0, 0, cv2.width, cv2.height);
      // แกนพลังที่ตัวการ์ด (หลังการ์ด + เรืองทับเบา ๆ ข้างหน้า): ค่อย ๆ สว่างระหว่างชาร์จ → จางเร็วหลังพุ่ง
      if (t >= lift - 80 && t < hit + 200) {
        const u = t < wind ? easeOut(Math.max(0, (t - (lift - 80)) / (wind - lift + 80))) : 1 - easeOut(Math.min(1, (t - wind) / (hit + 200 - wind)));
        const flick = 0.88 + 0.12 * Math.sin(t / 37) * Math.sin(t / 23);
        const R = w * k * (big ? 2.3 : 1.6) * (0.6 + 0.4 * u) * flick;
        g0.globalCompositeOperation = 'lighter';
        // ลม: แกนพลังจางกว่า (ลมใส ไม่ให้ก้อนแสงกลบเส้นลม)
        g0.globalAlpha = (air ? 0.55 : dark ? 0.6 : 0.85) * u;
        g0.drawImage(sprite.core, center[0] - R, center[1] - R, R * 2, R * 2);
        g1.globalCompositeOperation = 'lighter';
        g1.globalAlpha = (air ? 0.12 : 0.22) * u;
        g1.drawImage(sprite.flame, center[0] - R * 0.7, center[1] - R * 0.7, R * 1.4, R * 1.4);
      }
      if (water) drawWater(t, now);
      if (air) drawWind(t, now);
      if (dark) drawDark(t, now);
      if (lite) drawLight(t, now);
      if (div) drawDivine(t, now);
      // หัวลูกไฟ: แกนสว่างที่หัวการ์ด (ก่อตัวปลายชาร์จ → เต็มที่ตอนพุ่ง → จางหลังชน)
      if (!shaped && aim && t >= wind - 120 && t < hit + 140) {
        const u = t < wind ? (t - (wind - 120)) / 120 : t < hit ? 1 : 1 - (t - hit) / 140;
        const flick = 0.85 + 0.15 * Math.sin(t / 19);
        const uu = Math.max(0, Math.min(1, u));
        // หัวดาวหาง: เปลวรีครอบหัวการ์ด (ยาวตามทิศพุ่ง กว้างกว่าการ์ด) + แกนขาวที่ปลายหัว
        const L = h * k * (big ? 0.95 : 0.8) * flick;
        const Wd = w * k * (big ? 1.45 : 1.25) * flick;
        const hx = center[0] + aim[0] * h * k * 0.3;
        const hy = center[1] + aim[1] * h * k * 0.3;
        g1.save();
        g1.translate(hx, hy);
        g1.rotate(Math.atan2(aim[1], aim[0]));
        g1.globalCompositeOperation = 'lighter';
        g1.globalAlpha = 0.85 * uu;
        g1.drawImage(sprite.flame, -L / 2, -Wd / 2, L, Wd);
        g1.globalAlpha = 0.8 * uu;
        g1.drawImage(sprite.core, -L * 0.15, -Wd * 0.38, L * 0.62, Wd * 0.76);
        g1.restore();
      }
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i]!;
        const age = now - p.born;
        if (age < 0) continue;
        const u = age / p.life;
        if (u >= 1) {
          parts.splice(i--, 1);
          continue;
        }
        const g = p.layer ? g1 : g0;
        const s = age / 1000;
        // ตำแหน่งแบบมีแรงหน่วง: x = v(1-e^{-ct})/c
        const damp = p.drag > 0 ? (1 - Math.exp(-p.drag * s)) / p.drag : s;
        let x = p.x + p.vx * damp;
        let y = p.y + p.vy * damp + 0.5 * p.lift * s * s;
        const env = fadeEnv(u);
        if (p.kind === 'drop') {
          // หยดน้ำ: หางตามทิศที่วิ่ง (เส้นฟ้า) + เม็ดกลมขาวฟ้า + จุดไฮไลต์
          const vx = p.vx * Math.exp(-p.drag * s);
          const vy = p.vy * Math.exp(-p.drag * s) + p.lift * s;
          const sv = Math.hypot(vx, vy) || 1;
          const L = Math.min(w * k * 0.35, sv * 0.035);
          g.globalCompositeOperation = 'lighter';
          g.globalAlpha = env;
          g.strokeStyle = 'rgba(90,180,255,0.8)';
          g.lineWidth = p.size * 1.3;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x - (vx / sv) * L, y - (vy / sv) * L);
          g.stroke();
          g.fillStyle = 'rgba(215,245,255,1)';
          g.beginPath();
          g.arc(x, y, p.size, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = 'rgba(255,255,255,1)';
          g.beginPath();
          g.arc(x - p.size * 0.35, y - p.size * 0.35, p.size * 0.35, 0, Math.PI * 2);
          g.fill();
          continue;
        }
        if (p.kind === 'orb') {
          // ทรงกลมความมืดที่จุดชน: โตแบบเด้งเกิน → หนามพุ่งไม่พร้อมกัน → ค้าง r0 ms (หายใจ) → หดแบบเร่งพร้อมจาง (ไม่ทำลาย = ไม่แตก)
          const grow = backOut(Math.min(1, age / 150), 1.6);
          const hold = p.r0!;
          const out = age > 150 + hold ? smooth((age - 150 - hold) / (p.life - 150 - hold)) : 0;
          const R = p.size * (0.25 + 0.75 * grow) * (1 - 0.65 * easeIn(out));
          drawOrb(g, x, y, R, 1 - out, 0.9 * (1 - out), -2.3, out * 0.5, age);
          drawSpikes(g, x, y, R, p.spin!, age - 40, 1 - out, age / 2000, p.th0!);
          continue;
        }
        if (p.kind === 'feather') {
          // ขนนก: r0 = หมุนวนรอบการ์ด (ปกติร่วงลง · Big ลอยขึ้นเป็นเกลียว) · ไม่มี = ลอยตามแรง ส่ายซ้ายขวาแล้วร่วงช้า ๆ
          let fx2 = x;
          let fy2 = y;
          if (p.r0 !== undefined) {
            const th = p.th0! + p.spin! * s;
            const rr = p.r0 * (1 - 0.25 * u);
            fx2 = center[0] + Math.cos(th) * rr;
            fy2 = center[1] + Math.sin(th) * rr * 0.45 + (big ? -h * k * 0.6 * smooth(u) : h * k * 0.35 * smooth(u));
          } else fx2 += Math.sin(age / 210 + p.rot!) * w * k * 0.1 * Math.min(1, s * 3);
          const al = Math.min(1, u / 0.12) * (u > 0.7 ? 1 - smooth((u - 0.7) / 0.3) : 1);
          drawFeather(g, fx2, fy2, p.size, p.rot! + p.vr! * s + Math.sin(age / 180) * 0.3, p.flip! * s, al);
          continue;
        }
        if (p.kind === 'skybeam') {
          // ลำแสงทองจากฟ้า: ตกลงจากขอบบนจอถึงเป้าเร็ว (easeIn) → ค้าง (เต้น) → บางลงและจาง
          const fall = easeIn(Math.min(1, u / 0.18));
          const al = u < 0.45 ? 1 : 1 - smooth((u - 0.45) / 0.55);
          const bw = p.size * (1 - 0.5 * smooth(u)) * (0.92 + 0.08 * Math.sin(age / 40));
          // เริ่มเหนือเป้าพอประมาณ (ไม่ใช่จากขอบจอ: ลดให้เท่าธาตุอื่น)
          const top = Math.max(0, y - p.size * 2.2);
          const bot = top + (y - top) * fall;
          const gr = g.createLinearGradient(x, top, x, Math.max(top + 1, bot));
          gr.addColorStop(0, 'rgba(255,225,140,0)');
          gr.addColorStop(0.6, 'rgba(255,230,160,0.55)');
          gr.addColorStop(1, 'rgba(255,252,235,0.95)');
          g.globalCompositeOperation = 'lighter';
          g.globalAlpha = al * Math.max(0.5, flashK);
          g.fillStyle = gr;
          g.beginPath();
          g.moveTo(x - bw * 0.3, top);
          g.lineTo(x + bw * 0.3, top);
          g.lineTo(x + bw / 2, bot);
          g.lineTo(x - bw / 2, bot);
          g.closePath();
          g.fill();
          continue;
        }
        if (p.kind === 'rune') {
          // วงอักขระทองแผ่ออกตามพื้น (โตแบบเด้ง · หมุน) แล้วจาง
          const R = p.size * backOut(Math.min(1, u / 0.3), 1.6);
          const al = Math.min(1, u / 0.06) * (u > 0.5 ? 1 - smooth((u - 0.5) / 0.5) : 1);
          drawRuneCircle(g, x, y, R, p.th0! + age / 700, al);
          continue;
        }
        if (p.kind === 'petal') {
          // กลีบเปลวไฟ: ยืดออกแบบเด้ง → ปลายม้วนขึ้น (ตามจอ) ขณะค้าง → บางลงแล้วจาง · โคนขาวเหลือง ปลายส้มแดงจาง
          const ext = backOut(Math.min(1, u / 0.3), 1.8);
          const al = u < 0.45 ? 1 : 1 - smooth((u - 0.45) / 0.55);
          const L = p.size * ext;
          const a = p.th0!;
          // ม้วนขึ้น: ปลายเบนเข้าหาทิศขึ้นบนจอ (-y) ตามเวลา · ข้างไหนม้วนตาม spin
          const up2 = -Math.PI / 2;
          const da = Math.atan2(Math.sin(up2 - a), Math.cos(up2 - a));
          const tipA = a + da * 0.45 * smooth(u * 1.4) + p.spin! * 0.25 * u;
          const bw = p.size * 0.13 * (1 - 0.5 * u);
          const tx = x + Math.cos(tipA) * L;
          const ty = y + Math.sin(tipA) * L;
          const mx = x + Math.cos(a) * L * 0.55;
          const my = y + Math.sin(a) * L * 0.55;
          const nx2 = -Math.sin(a);
          const ny2 = Math.cos(a);
          g.globalCompositeOperation = 'lighter';
          const gr = g.createLinearGradient(x, y, tx, ty);
          gr.addColorStop(0, 'rgba(255,250,215,1)');
          gr.addColorStop(0.35, 'rgba(255,190,70,0.95)');
          gr.addColorStop(0.75, 'rgba(255,100,20,0.6)');
          gr.addColorStop(1, 'rgba(200,40,0,0)');
          g.globalAlpha = al;
          g.fillStyle = gr;
          g.beginPath();
          g.moveTo(x + nx2 * bw * 0.5, y + ny2 * bw * 0.5);
          g.quadraticCurveTo(mx + nx2 * bw, my + ny2 * bw, tx, ty);
          g.quadraticCurveTo(mx - nx2 * bw, my - ny2 * bw, x - nx2 * bw * 0.5, y - ny2 * bw * 0.5);
          g.closePath();
          g.fill();
          // เรืองตามลำ (ก้อนแสงไฟนุ่ม 2 จุด)
          g.globalAlpha = al * 0.5;
          const gs = p.size * 0.35;
          g.drawImage(sprite.flame, mx - gs / 2, my - gs / 2, gs, gs);
          g.globalAlpha = al * 0.35;
          g.drawImage(sprite.ember, tx - gs * 0.4, ty - gs * 0.4, gs * 0.8, gs * 0.8);
          continue;
        }
        if (p.kind === 'crown') {
          // ยอดน้ำ: โคนอยู่บนวงรอบจุดชน พุ่งออกแบบเด้ง → ยุบกลับแบบเร่ง · ปลายมีหยดน้ำ (หลุดลอยออกต่อเล็กน้อยตอนยุบ)
          const rise = u < 0.4 ? backOut(u / 0.4, 1.6) : 1 - easeIn((u - 0.4) / 0.6);
          const al = Math.min(1, u / 0.08) * (u > 0.75 ? 1 - smooth((u - 0.75) / 0.25) : 1);
          const a = p.th0!;
          const cs = Math.cos(a);
          const sn = Math.sin(a);
          const bx = x + cs * p.r0!;
          const by = y + sn * p.r0! * 0.85;
          const L = p.size * Math.max(0, rise);
          const tx = bx + cs * L;
          const ty = by + sn * L * 0.85 - L * 0.25;
          const bw = p.size * 0.1;
          g.globalCompositeOperation = 'lighter';
          const gr = g.createLinearGradient(bx, by, tx, ty);
          gr.addColorStop(0, 'rgba(40,130,240,0.7)');
          gr.addColorStop(0.6, 'rgba(120,200,255,0.9)');
          gr.addColorStop(1, 'rgba(235,250,255,1)');
          g.globalAlpha = al;
          g.fillStyle = gr;
          g.beginPath();
          g.moveTo(bx - sn * bw, by + cs * bw);
          g.lineTo(tx, ty);
          g.lineTo(bx + sn * bw, by - cs * bw);
          g.closePath();
          g.fill();
          // ไฮไลต์ตามยอด
          g.globalAlpha = al * 0.8;
          g.strokeStyle = 'rgba(255,255,255,1)';
          g.lineWidth = Math.max(0.6, bw * 0.25);
          g.beginPath();
          g.moveTo(bx - sn * bw * 0.3, by + cs * bw * 0.3);
          g.lineTo(tx, ty);
          g.stroke();
          // หยดที่ปลาย: ตอนยุบ = หลุดลอยต่อออกไป
          const fly = u > 0.4 ? easeOut((u - 0.4) / 0.6) : 0;
          const dx2 = bx + cs * p.size * (1 + 0.35 * fly);
          const dy2 = by + (sn * 0.85 - 0.25) * p.size * (1 + 0.35 * fly) + fly * p.size * 0.3;
          const dr = p.size * 0.07 * (1 - 0.4 * fly);
          g.globalAlpha = al * (u < 0.3 ? u / 0.3 : 1);
          g.fillStyle = 'rgba(215,245,255,1)';
          g.beginPath();
          g.arc(u > 0.4 ? dx2 : tx, u > 0.4 ? dy2 : ty, dr, 0, Math.PI * 2);
          g.fill();
          continue;
        }
        if (p.kind === 'wave') {
          // วงคลื่นน้ำหนา: แผ่ออก (easeOut) บางลงพร้อมจาง · ไฮไลต์มันวาวเป็นโค้งสั้นฝั่งบน
          const R = p.size * (0.2 + 0.8 * easeOut(u));
          const al = Math.min(1, u / 0.06) * Math.pow(1 - u, 1.3);
          const th = p.size * 0.12 * (1 - 0.7 * u);
          g.globalCompositeOperation = 'lighter';
          g.globalAlpha = al * 0.55;
          g.strokeStyle = 'rgba(40,130,240,1)';
          g.lineWidth = th;
          g.beginPath();
          g.ellipse(x, y, R, R * 0.82, 0, 0, Math.PI * 2);
          g.stroke();
          g.globalAlpha = al * 0.9;
          g.strokeStyle = 'rgba(160,220,255,1)';
          g.lineWidth = th * 0.35;
          g.stroke();
          g.globalAlpha = al;
          g.strokeStyle = 'rgba(255,255,255,1)';
          g.lineWidth = th * 0.15;
          g.beginPath();
          g.ellipse(x, y, R, R * 0.82, 0, Math.PI * 1.1, Math.PI * 1.6);
          g.stroke();
          continue;
        }
        if (p.kind === 'twinkle') {
          // ประกาย 4 แฉก: โตแบบเด้ง → หรี่ลง · หมุนช้า · r0 = ติดกับการ์ด (มุม th0)
          const tx = p.r0 !== undefined ? center[0] + Math.cos(p.th0!) * p.r0 : x;
          const ty = p.r0 !== undefined ? center[1] + Math.sin(p.th0!) * p.r0 * 1.1 : y;
          const sc = backOut(Math.min(1, u / 0.3), 2.2) * (1 - easeIn(Math.max(0, (u - 0.45) / 0.55)));
          drawStarBurst(g, tx, ty, p.size * sc, 4, p.rot! + p.vr! * s, Math.min(1, sc * 1.2), 1);
          continue;
        }
        if (p.kind === 'ray') {
          // เส้นแสงบรรจบ: วิ่งเข้าหาการ์ดแบบเร่ง · ยาวแล้วสั้นลงเมื่อใกล้ · จางเข้า-ออก
          const r1 = p.r0! * (1 - easeIn(u));
          const L = p.size * (1 - u * 0.7);
          const cs = Math.cos(p.th0!);
          const sn = Math.sin(p.th0!);
          const al = Math.sin(Math.PI * u);
          g.globalCompositeOperation = 'lighter';
          g.lineCap = 'round';
          for (const [col, wd, aa] of [[LIGHT_LINE.gold, 0.06, 0.35], [LIGHT_LINE.core, 0.018, 1]] as const) {
            g.globalAlpha = al * aa;
            g.strokeStyle = col;
            g.lineWidth = w * k * wd;
            g.beginPath();
            g.moveTo(center[0] + cs * (r1 + L), center[1] + sn * (r1 + L));
            g.lineTo(center[0] + cs * r1, center[1] + sn * r1);
            g.stroke();
          }
          continue;
        }
        if (p.kind === 'star') {
          // ประกายแฉกดาวตอนชน: ขยายแบบเด้ง + หมุน · ค้างสั้น ๆ แล้วจาง
          const ext = backOut(Math.min(1, u / 0.28), 1.8);
          const al = u < 0.4 ? 1 : 1 - smooth((u - 0.4) / 0.6);
          drawStarBurst(g, x, y, p.size * (0.85 + 0.15 * ext), p.spin!, p.th0! + u * 0.7, al, ext);
          continue;
        }
        if (p.kind === 'prism') {
          drawPrism(g, x, y, p.size * (1 - 0.3 * u), p.rot! + p.vr! * s * Math.exp(-p.drag * s * 0.4), env, p.shade! * 360 + age * 0.3);
          continue;
        }
        if (p.kind === 'beam') {
          // ลำแสงยาวพุ่งออก: สามเหลี่ยมเรียวจากจุดชน ยืดเร็ว (easeOut) → ค้าง → บางลงและจาง · หมุนช้า
          const ext = easeOut(Math.min(1, u / 0.25));
          const al = u < 0.35 ? 1 : 1 - smooth((u - 0.35) / 0.65);
          const L = p.size * ext;
          const a = p.th0! + p.spin! * u;
          const bw = w * k * 0.09 * (1 - 0.6 * u);
          g.save();
          g.translate(x, y);
          g.rotate(a);
          g.globalCompositeOperation = 'lighter';
          for (const [col, kk, aa] of [[LIGHT_LINE.gold, 2.4, 0.3], [LIGHT_LINE.core, 1, 0.9]] as const) {
            const gr = g.createLinearGradient(0, 0, L, 0);
            gr.addColorStop(0, col);
            gr.addColorStop(1, 'rgba(255,240,200,0)');
            g.globalAlpha = al * aa;
            g.fillStyle = gr;
            g.beginPath();
            g.moveTo(0, -bw * kk);
            g.lineTo(L, 0);
            g.lineTo(0, bw * kk);
            g.closePath();
            g.fill();
          }
          g.restore();
          continue;
        }
        if (p.kind === 'whiteout') {
          // จอวาบขาวทั้งจอ: ขึ้นเร็ว ลงนุ่ม
          g.globalCompositeOperation = 'lighter';
          g.globalAlpha = p.a * (u < 0.12 ? u / 0.12 : Math.pow(1 - (u - 0.12) / 0.88, 1.6));
          g.fillStyle = 'rgba(255,250,235,1)';
          g.fillRect(0, 0, cv2.width, cv2.height);
          continue;
        }
        if (p.kind === 'geo') {
          // วงเรขาคณิต (หกเหลี่ยม + วงกลม) แผ่ออก หมุน · บางลงพร้อมจาง
          const R = p.size * easeOut(u);
          const al = Math.min(1, u / 0.08) * Math.pow(1 - u, 1.4);
          const rot = p.th0! + u * 0.9 * p.spin!;
          g.globalCompositeOperation = 'lighter';
          g.lineJoin = 'round';
          g.globalAlpha = al * 0.85;
          g.strokeStyle = LIGHT_LINE.gold;
          g.lineWidth = w * k * 0.05 * (1 - 0.6 * u);
          g.beginPath();
          for (let i = 0; i <= 6; i++) {
            const a = rot + (i / 6) * Math.PI * 2;
            if (i) g.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R * 0.9);
            else g.moveTo(x + Math.cos(a) * R, y + Math.sin(a) * R * 0.9);
          }
          g.stroke();
          g.globalAlpha = al * 0.6;
          g.strokeStyle = LIGHT_LINE.core;
          g.lineWidth = w * k * 0.02;
          g.beginPath();
          g.ellipse(x, y, R * 0.8, R * 0.72, 0, 0, Math.PI * 2);
          g.stroke();
          continue;
        }
        if (p.kind === 'shard') {
          // เศษเปลือกเงา: สามเหลี่ยมบิดเบี้ยว ตัวม่วงดำ ขอบม่วงแดง หมุนตามความเร็ว
          g.save();
          g.translate(x, y);
          g.rotate(p.rot! + p.vr! * s * Math.exp(-p.drag * s * 0.5));
          const sz = p.size * (1 - 0.3 * u);
          g.beginPath();
          g.moveTo(sz, 0);
          g.lineTo(-sz * 0.6, sz * (0.5 + p.shade! * 0.4));
          g.lineTo(-sz * 0.4, -sz * 0.55);
          g.closePath();
          g.globalCompositeOperation = 'source-over';
          g.globalAlpha = env * 0.95;
          g.fillStyle = 'rgba(45,12,85,1)';
          g.fill();
          g.globalCompositeOperation = 'lighter';
          g.globalAlpha = env * 0.85;
          g.strokeStyle = ORB_SPIKE.main;
          g.lineWidth = Math.max(0.8, sz * 0.12);
          g.stroke();
          g.restore();
          continue;
        }
        if (p.kind === 'leaf') {
          // ใบไม้: หมุน + พลิก + ส่ายไปข้าง ๆ (ปลิวในลม) · r0 = หมุนวนเข้าหาการ์ดแบบเกลียว (Big ลอยขึ้นด้วย)
          let lx = x;
          let ly = y;
          if (p.r0 !== undefined) {
            const rr = p.r0 * (1 - 0.75 * easeIn(u));
            const th = p.th0! + p.spin! * s * (1 + u * 1.5);
            lx = center[0] + Math.cos(th) * rr;
            ly = center[1] + Math.sin(th) * rr * 0.55 - (big ? h * k * 0.5 * smooth(u) : 0);
          } else {
            const sway = Math.sin(age / 160 + p.rot!) * w * k * 0.12 * Math.min(1, s * 3);
            lx += sway;
          }
          drawLeaf(g, lx, ly, p.size, p.rot! + p.vr! * s, p.flip! * s, p.shade!, env);
          continue;
        }
        if (p.kind === 'slash') {
          // ใบมีดลม: เส้นคมพาดผ่านจุดชน ยืดออกเร็ว (easeOut) → บางลงแล้วจาง · แกนขาว + ขอบมรกต
          const ext = easeOut(Math.min(1, u / 0.35));
          const fade = u < 0.35 ? 1 : 1 - smooth((u - 0.35) / 0.65);
          const L = p.size * ext;
          const th = p.th0!;
          const cs = Math.cos(th);
          const sn = Math.sin(th);
          // ยืดจากด้านหนึ่งไปอีกด้าน (ฟันผ่าน ไม่ใช่โผล่ทั้งเส้น)
          const x0 = x - cs * p.size * 0.5;
          const y0 = y - sn * p.size * 0.5;
          const x1 = x0 + cs * L;
          const y1 = y0 + sn * L;
          const tail = Math.max(0, L - p.size * 0.75) ;
          const xs = x0 + cs * tail;
          const ys = y0 + sn * tail;
          g.globalCompositeOperation = 'lighter';
          g.lineCap = 'round';
          g.globalAlpha = fade * 0.4;
          g.strokeStyle = WIND_LINE.glow;
          g.lineWidth = w * k * 0.12 * (1 - 0.5 * u);
          g.beginPath();
          g.moveTo(xs, ys);
          g.lineTo(x1, y1);
          g.stroke();
          g.globalAlpha = fade * 0.9;
          g.strokeStyle = WIND_LINE.mid;
          g.lineWidth = w * k * 0.05 * (1 - 0.5 * u);
          g.stroke();
          g.globalAlpha = fade;
          g.strokeStyle = WIND_LINE.core;
          g.lineWidth = w * k * 0.02 * (1 - 0.4 * u);
          g.stroke();
          continue;
        }
        if (p.kind === 'gust') {
          // เส้นลมโค้ง: รัศมีกางออก (easeOut) + หมุนช้าลงเรื่อย ๆ · ความยาวโค้งหดตอนท้าย
          const rr = p.size * (0.15 + 0.85 * easeOut(u));
          const a0 = p.th0! + p.spin! * (1 - Math.exp(-2.5 * s)) / 2.5;
          const span = 1.4 * (1 - 0.5 * u);
          const pts: [number, number][] = [];
          for (let j = 0; j <= 10; j++) {
            const a2 = a0 - Math.sign(p.spin!) * (span * j) / 10;
            pts.push([x + Math.cos(a2) * rr, y + Math.sin(a2) * rr * 0.85]);
          }
          g.globalCompositeOperation = 'lighter';
          taperLine(g, pts, w * k * 0.07 * (1 - 0.5 * u), p.a * (u < 0.12 ? u / 0.12 : Math.pow(1 - (u - 0.12) / 0.88, 1.3)));
          continue;
        }
        if (p.kind === 'bubble') {
          // ฟองอากาศ: วงใสขอบฟ้า + ไฮไลต์ · ส่ายเล็กน้อยขณะลอย
          const bx = x + Math.sin(age / 90 + p.size) * w * k * 0.04;
          const rr = p.size * (1 + p.grow * u);
          g.globalCompositeOperation = 'lighter';
          g.globalAlpha = env * 0.85;
          g.strokeStyle = 'rgba(170,230,255,1)';
          g.lineWidth = Math.max(1, rr * 0.18);
          g.beginPath();
          g.arc(bx, y, rr, 0, Math.PI * 2);
          g.stroke();
          g.fillStyle = 'rgba(255,255,255,0.9)';
          g.beginPath();
          g.arc(bx - rr * 0.35, y - rr * 0.35, rr * 0.25, 0, Math.PI * 2);
          g.fill();
          continue;
        }
        if (p.kind === 'wrap') {
          if (!aim) continue;
          // ตำแหน่งจากการ์ดตอนนี้: ไหลจากหัวไปท้าย + พลิ้วด้านข้างเล็กน้อย
          const H = h * k;
          const W = w * k;
          const al = (p.r0! - p.spin! * easeOut(u)) * H;
          const lt = p.th0! * W * (1 + 0.25 * u) + Math.sin(age / 40 + p.r0! * 9) * W * 0.04;
          const wx = center[0] + aim[0] * al - aim[1] * lt;
          const wy = center[1] + aim[1] * al + aim[0] * lt;
          const sz = p.size * (1 + p.grow * Math.sin(Math.min(1, u * 1.6) * Math.PI * 0.5)) * (1 - 0.5 * easeIn(u));
          g.globalCompositeOperation = 'lighter';
          g.globalAlpha = p.a * env;
          g.drawImage(u < 0.3 ? sprite.core : u < 0.7 ? sprite.flame : sprite.ember, wx - sz / 2, wy - sz / 2, sz, sz);
          continue;
        }
        if (p.kind === 'orbit') {
          // หมุนวนเข้าหาแกน (ตามการ์ดที่ขยับ): รัศมีหดแบบเร่งเข้า
          const rr = p.r0! * (1 - easeIn(u));
          const th = p.th0! + p.spin! * s * (1 + u * 2);
          x = center[0] + Math.cos(th) * rr;
          y = center[1] + Math.sin(th) * rr * 0.85;
          const img = u < 0.55 ? sprite.ember : sprite.core;
          const sz = p.size * (1 + p.grow * Math.sin(u * Math.PI));
          g.globalCompositeOperation = 'lighter';
          g.globalAlpha = p.a * env;
          g.drawImage(img, x - sz / 2, y - sz / 2, sz, sz);
          continue;
        }
        if (p.kind === 'flash') {
          const sz = p.size * (0.35 + 0.65 * easeOut(Math.min(1, u * 3)));
          g.globalCompositeOperation = 'lighter';
          g.globalAlpha = p.a * (u < 0.1 ? u / 0.1 : Math.pow(1 - u, 2));
          g.drawImage(sprite.core, x - sz, y - sz, sz * 2, sz * 2);
          continue;
        }
        if (p.kind === 'ring') {
          const rr = p.size * easeOut(u);
          g.globalCompositeOperation = 'lighter';
          g.globalAlpha = p.a * Math.pow(1 - u, 1.6) * Math.min(1, u / 0.08);
          g.strokeStyle = st.ring;
          g.lineWidth = p.r0! * (1 - u * 0.7);
          g.beginPath();
          g.ellipse(x, y, rr, rr * 0.82, 0, 0, Math.PI * 2);
          g.stroke();
          continue;
        }
        if (p.kind === 'spark') {
          // เส้นตามทิศความเร็วตอนนี้ (ยาวตอนเร็ว สั้นลงเมื่อช้า)
          const vx = p.vx * Math.exp(-p.drag * s);
          const vy = p.vy * Math.exp(-p.drag * s) + p.lift * s;
          const L = Math.min(w * k * 0.6, Math.hypot(vx, vy) * 0.035);
          const sp = Math.hypot(vx, vy) || 1;
          g.globalCompositeOperation = 'lighter';
          g.globalAlpha = env;
          g.strokeStyle = u < 0.4 ? st.spark[0] : st.spark[1];
          g.lineWidth = p.size * (1 - u * 0.6);
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x - (vx / sp) * L, y - (vy / sp) * L);
          g.stroke();
          continue;
        }
        if (p.kind === 'smoke') {
          const sz = p.size * (1 + p.grow * u);
          g.globalCompositeOperation = st.smokeOp;
          g.globalAlpha = p.a * env * 0.8;
          g.drawImage(sprite.smoke, x - sz / 2, y - sz / 2, sz, sz);
          continue;
        }
        // flame: ขาวเหลือง (ใหม่) → ส้ม → แดง → ควันจาง ๆ
        const sz = p.size * (1 + p.grow * Math.sin(Math.min(1, u * 1.6) * Math.PI * 0.5)) * (1 - 0.55 * easeIn(u));
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = p.a * env;
        g.drawImage(u < 0.22 ? sprite.core : u < 0.6 ? sprite.flame : sprite.ember, x - sz / 2, y - sz / 2, sz, sz);
        if (u > 0.55) {
          g.globalCompositeOperation = st.smokeOp;
          g.globalAlpha = p.a * env * 0.35;
          g.drawImage(sprite.smoke, x - sz * 0.6, y - sz * 0.6, sz * 1.2, sz * 1.2);
        }
      }
      // Big: ขอบจอย้อมสีไฟ แล้วจาง (ทั้งจอ ไม่ใช่เฉพาะจุดชน)
      if (vignetteAt >= 0) {
        const u = (now - vignetteAt) / 650;
        // ยังไม่ถึงเวลา (ความมืด: ย้อมขอบจอหลังยุบเข้า) = ข้าม · globalAlpha ติดลบถูกเมินแล้วค่าเดิมค้าง
        if (u < 0) {
          // รอ
        } else if (u < 1) {
          const gr = g1.createRadialGradient(cv2.width / 2, cv2.height / 2, Math.min(cv2.width, cv2.height) * 0.35, cv2.width / 2, cv2.height / 2, Math.hypot(cv2.width, cv2.height) * 0.55);
          gr.addColorStop(0, st.vignette[0]);
          gr.addColorStop(1, st.vignette[1]);
          g1.globalCompositeOperation = 'source-over';
          g1.globalAlpha = (u < 0.15 ? u / 0.15 : Math.pow(1 - (u - 0.15) / 0.85, 1.5)) * Math.max(0.3, flashK);
          g1.fillStyle = gr;
          g1.fillRect(0, 0, cv2.width, cv2.height);
        } else vignetteAt = -1;
      }
      g0.globalAlpha = 1;
      g1.globalAlpha = 1;
      if (parts.length > 0 || t < hit + 300 || vignetteAt >= 0) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      pair?.release();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <>
      <canvas ref={back} className="pointer-events-none fixed inset-0 z-[41] h-full w-full" />
      <canvas ref={front} className="pointer-events-none fixed inset-0 z-[43] h-full w-full" />
    </>
  );
}

// ---------------------------------------------------------------- ภาพการ์ดถูกทำลาย (Big)

/** ธาตุที่มีภาพการ์ดถูกทำลายเฉพาะแล้ว (ที่เหลือใช้ภาพแตกแบบเดิม) */
export const ELEMENT_DESTROY_READY: ReadonlySet<AttackElement> = new Set<AttackElement>(['Fire', 'Water', 'Wind', 'Dark', 'Light', 'Divine']);
export type ShatterVariant = 'fire' | 'plain' | 'water' | 'wind' | 'dark' | 'light' | 'divine';
/** เวลาของภาพการ์ดถูกทำลาย (ms นับจากเริ่มภาพ · จาก elementGhostTimes ใน store = เดินตามเสียงระเบิดจริง) */
export type ElementGhostTimes = { crack: number; ignite: number; peak: number; end: number; pops: number[]; total: number };

// ---------------------------------------------------------------- รอยร้าวแบบช่องหลายเหลี่ยม (Voronoi)

type Pt = [number, number];
/** ตัดรูปหลายเหลี่ยมด้วยครึ่งระนาบ (จุดที่ใกล้ a มากกว่า b) */
function clipHalf(poly: Pt[], a: Pt, b: Pt): Pt[] {
  const mx = (a[0] + b[0]) / 2;
  const my = (a[1] + b[1]) / 2;
  const nx = b[0] - a[0];
  const ny = b[1] - a[1];
  const side = (p: Pt) => (p[0] - mx) * nx + (p[1] - my) * ny; // < 0 = ฝั่ง a
  const out: Pt[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]!;
    const q = poly[(i + 1) % poly.length]!;
    const sp = side(p);
    const sq = side(q);
    if (sp <= 0) out.push(p);
    if ((sp < 0 && sq > 0) || (sp > 0 && sq < 0)) {
      const t = sp / (sp - sq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  return out;
}
/**
 * แบ่งการ์ด w×h เป็นช่องหลายเหลี่ยม (Voronoi จากจุดสุ่มแบบกระจายทั่วใบ ไม่มีจุดศูนย์กลาง) + เส้นร้าวหยักเล็กน้อย + รอยร้าวแตกแขนงสั้น ๆ
 * เส้นร้าวที่ใช้ร่วมกันของสองช่องหยักเหมือนกัน (สุ่มจากพิกัดปลายเส้น) · ไม่วาดเส้นตามขอบการ์ด
 */
function crackPattern(w: number, h: number, cols: number, rows: number) {
  const seeds: Pt[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) seeds.push([((c + 0.15 + Math.random() * 0.7) / cols) * w, ((r + 0.15 + Math.random() * 0.7) / rows) * h]);
  const box: Pt[] = [[0, 0], [w, 0], [w, h], [0, h]];
  const cells = seeds.map((s, i) => seeds.reduce<Pt[]>((poly, o, j) => (i === j ? poly : clipHalf(poly, s, o)), box));
  const hash = (x: number, y: number) => {
    const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
    return v - Math.floor(v);
  };
  const onBorder = (p: Pt) => p[0] < 0.5 || p[1] < 0.5 || p[0] > w - 0.5 || p[1] > h - 0.5;
  const seen = new Set<string>();
  const lines: string[] = [];
  const jag = Math.min(w, h) * 0.035;
  for (const poly of cells) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!;
      const b = poly[(i + 1) % poly.length]!;
      if (onBorder(a) && onBorder(b) && (Math.abs(a[0] - b[0]) < 0.5 || Math.abs(a[1] - b[1]) < 0.5)) continue;
      const [p, q] = a[0] + a[1] < b[0] + b[1] ? [a, b] : [b, a];
      const key = `${p[0].toFixed(1)},${p[1].toFixed(1)},${q[0].toFixed(1)},${q[1].toFixed(1)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      // หยักตามแนวตั้งฉาก 3 จุด (เหมือนกันทั้งสองช่อง)
      const dx = q[0] - p[0];
      const dy = q[1] - p[1];
      const len = Math.hypot(dx, dy) || 1;
      const pts: Pt[] = [p];
      for (const f of [0.28, 0.55, 0.78]) {
        const o = (hash(p[0] + f, q[1] - f) - 0.5) * 2 * jag;
        pts.push([p[0] + dx * f - (dy / len) * o, p[1] + dy * f + (dx / len) * o]);
      }
      pts.push(q);
      lines.push(pts.map((x) => `${x[0].toFixed(1)},${x[1].toFixed(1)}`).join(' '));
      // รอยแตกแขนงสั้น ๆ จากกลางเส้นบางเส้น
      if (hash(q[0], p[1]) > 0.55) {
        const m = pts[2]!;
        const ang = Math.atan2(dy, dx) + (hash(p[1], q[0]) > 0.5 ? 1 : -1) * (0.6 + hash(q[1], p[0]) * 0.7);
        const L = len * (0.2 + hash(m[0], m[1]) * 0.25);
        lines.push(`${m[0].toFixed(1)},${m[1].toFixed(1)} ${(m[0] + Math.cos(ang) * L * 0.55 + jag * 0.3).toFixed(1)},${(m[1] + Math.sin(ang) * L * 0.55).toFixed(1)} ${(m[0] + Math.cos(ang) * L).toFixed(1)},${(m[1] + Math.sin(ang) * L).toFixed(1)}`);
      }
    }
  }
  return { cells, lines, seeds };
}

/**
 * สีระเบิดของการ์ดถูกทำลาย: มาตรฐาน (ไม่ใช่ Big) = ขาว + ขอบฟ้าอมเขียว (วิดีโอตัวอย่างของเจ้าของโปรเจกต์ · ไม่ขึ้นกับธาตุ)
 * Big = เฉพาะธาตุ (เจ้าของโปรเจกต์กำหนด) · เพิ่มธาตุใหม่ = เพิ่มชุดสีที่นี่ + ของเสริมใน CardShatter
 */
type BurstPalette = { rim: string; core: () => HTMLCanvasElement; halo: () => HTMLCanvasElement; ring: () => HTMLCanvasElement; ringOp: GlobalCompositeOperation };
const paletteBlobs = (key: string, rim: string) => ({
  core: () => blob(`burst-core-${key}`, [[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,253,248,0.95)'], [0.6, `rgba(${rim},0.5)`], [1, `rgba(${rim},0)`]]),
  halo: () => blob(`burst-halo-${key}`, [[0, `rgba(${rim},0.55)`], [0.5, `rgba(${rim},0.35)`], [1, `rgba(${rim},0)`]]),
});
const BURST: Record<ShatterVariant, BurstPalette> = {
  // ศักดิ์สิทธิ์: ขอบทอง · วงแสงทอง
  divine: { rim: '255,205,90', ...paletteBlobs('divine', '255,205,90'), ring: () => blob('divine-ring', [[0, 'rgba(255,220,130,0)'], [0.66, 'rgba(255,220,130,0)'], [0.82, 'rgba(255,225,145,0.6)'], [1, 'rgba(255,225,145,0)']]), ringOp: 'lighter' },
  // แสง: ขอบทองอ่อน · วงแสงขาวทอง
  light: { rim: '255,232,165', ...paletteBlobs('light', '255,232,165'), ring: () => blob('light-ring', [[0, 'rgba(255,245,215,0)'], [0.66, 'rgba(255,245,215,0)'], [0.82, 'rgba(255,248,225,0.6)'], [1, 'rgba(255,248,225,0)']]), ringOp: 'lighter' },
  // ความมืด: ขอบม่วง · วงแสงม่วงกระจาย
  dark: { rim: '190,90,255', ...paletteBlobs('dark', '190,90,255'), ring: () => blob('orb-ring', [[0, 'rgba(200,80,240,0)'], [0.66, 'rgba(200,80,240,0)'], [0.82, 'rgba(210,100,250,0.5)'], [1, 'rgba(210,100,250,0)']]), ringOp: 'lighter' },
  // ลม: ขอบมรกตอ่อน · วงลมใสสว่าง
  wind: { rim: '110,235,160', ...paletteBlobs('wind', '110,235,160'), ring: () => blob('gust-ring', [[0, 'rgba(215,255,228,0)'], [0.66, 'rgba(215,255,228,0)'], [0.82, 'rgba(225,255,235,0.55)'], [1, 'rgba(225,255,235,0)']]), ringOp: 'lighter' },
  plain: { rim: '150,240,225', ...paletteBlobs('plain', '150,240,225'), ring: () => DUST_RING(), ringOp: 'source-over' },
  // ไฟ: ขอบส้มแดง · วงควันไฟสีเข้ม
  // น้ำ: ขอบฟ้าน้ำเงิน · วงละอองน้ำสว่าง
  water: { rim: '90,180,255', ...paletteBlobs('water', '90,180,255'), ring: () => blob('splash-ring', [[0, 'rgba(200,235,255,0)'], [0.62, 'rgba(200,235,255,0)'], [0.8, 'rgba(210,240,255,0.6)'], [1, 'rgba(210,240,255,0)']]), ringOp: 'lighter' },
  fire: { rim: '255,120,30', ...paletteBlobs('fire', '255,120,30'), ring: () => blob('smoke-ring', [[0, 'rgba(40,24,18,0)'], [0.6, 'rgba(40,24,18,0)'], [0.8, 'rgba(50,30,22,0.6)'], [1, 'rgba(50,30,22,0)']]), ringOp: 'source-over' },
};
/** รอยไหม้บนช่องหลังระเบิด */
const SCORCH = () => blob('scorch', [[0, 'rgba(70,38,20,0.85)'], [0.5, 'rgba(110,60,30,0.5)'], [1, 'rgba(120,70,40,0)']]);
/** รอยเขม่าบนช่อง (มาตรฐาน · เจ้าของโปรเจกต์กำหนด 2026-12-15: ไม่ใช่น้ำตาลส้ม ภาพรวมต้องเป็นขาว + ฟ้าอมเขียว) */
const SOOT = () => blob('soot', [[0, 'rgba(28,32,36,0.8)'], [0.5, 'rgba(45,52,58,0.45)'], [1, 'rgba(60,68,74,0)']]);
/** วงฝุ่นนุ่ม (วงแหวนจาง ๆ) */
const DUST_RING = () => blob('dust-ring', [[0, 'rgba(220,235,210,0)'], [0.62, 'rgba(220,235,210,0)'], [0.8, 'rgba(225,240,215,0.55)'], [1, 'rgba(225,240,215,0)']]);

/**
 * การ์ดบนสนามถูกทำลาย = มาตรฐานเดียวทุกใบ (ตามวิดีโอตัวอย่างของเจ้าของโปรเจกต์)
 *  crack (ตอนชน / เริ่มภาพ): รอยร้าวช่องหลายเหลี่ยม ~12 ช่องขึ้นทั่วใบทันที (เส้นดำบาง) · การ์ดอยู่กับที่ (ไม่กระเด็น)
 *  crack → peak: มาตรฐาน = หมองโทนเย็น + แสงฟ้าอมเขียวซึมตามรอยร้าว · fire = ไหม้ส้มน้ำตาล + ไฟลุกบนการ์ดตรงจุดชน · water = ชุ่มน้ำ
 *  peak: พองตัว → ระเบิด แสงบานขาวขอบฟ้าอมเขียว (สีมาตรฐานทุกใบ) + เส้นแหลมแบบเศษกระจก + เศษดำก้อนเล็กจำนวนมากพุ่งขึ้นไกล หมุนช้า ๆ
 *        + วงฝุ่นนุ่ม ๆ ตามพื้น + รอยค้างบนช่องแล้วค่อย ๆ จาง (มาตรฐาน = เขม่าเทาดำ · ภาพรวมห้ามมีส้ม)
 * variant fire = Big ธาตุไฟ: ไฟลุกบนการ์ดตรงจุดชนระหว่างรอ + สะเก็ดไฟตามเสียงปะทุ · ตัวระเบิดเหมือนกันทุกใบ
 */
export function CardShatter({ start, times, w, h, rotDeg, push, face, variant }: { start: number; times: ElementGhostTimes; w: number; h: number; rotDeg: number; push?: [number, number]; face: () => React.ReactNode; variant: ShatterVariant }) {
  const fire = variant === 'fire';
  const water = variant === 'water';
  const plain = variant === 'plain';
  const air = variant === 'wind';
  const dk = variant === 'dark';
  const lt = variant === 'light';
  const dv = variant === 'divine';
  const pal = BURST[variant];
  // รอยร้าว ~12 ช่อง + รอยแตกแขนงสั้น ๆ
  const [pat] = useState(() => crackPattern(w, h, 3, 4));
  // Big ลม: การ์ดถูกตัดเป็นริ้วเฉียงตามแนวลม (เส้นตัดเอียงลง SLOPE ต่อความกว้างการ์ด)
  const [strips] = useState(() => {
    if (!air) return [];
    const N = 5;
    const SLOPE = w * 0.45;
    const yl = (i: number) => -SLOPE + (i * (h + SLOPE)) / N;
    const pct = (x: number, y: number) => `${((x / w) * 100).toFixed(2)}% ${((y / h) * 100).toFixed(2)}%`;
    return Array.from({ length: N }, (_, i) => ({
      clip: `polygon(${pct(0, yl(i))}, ${pct(w, yl(i) + SLOPE)}, ${pct(w, yl(i + 1) + SLOPE)}, ${pct(0, yl(i + 1))})`,
      // เส้นตัดด้านล่างของริ้ว (พิกัดจากกลางการ์ด) = ใบมีดลมฟันผ่าน
      cut: i < N - 1 ? ([[-w / 2, yl(i + 1) - h / 2], [w / 2, yl(i + 1) + SLOPE - h / 2]] as [Pt, Pt]) : null,
      // จุดกลางริ้ว (พิกัดจากกลางการ์ด) · ใช้คำนวณทิศแยกตัว
      mid: (yl(i) + yl(i + 1) + SLOPE) / 2 - h / 2,
    }));
  });
  const stripRefs = useRef<(HTMLDivElement | null)[]>([]);
  /** ขอบ canvas รอบการ์ด: พอให้แสงบาน/เศษ/วงฝุ่นไม่ถูกตัดเป็นขอบเหลี่ยม */
  // ความมืด: ทรงกลม + แสงวาบชมพูใหญ่กว่าการ์ดมาก (เดิมถูกตัดเป็นกรอบสี่เหลี่ยม)
  const MB = Math.round(Math.max(w, h) * (variant === 'light' || variant === 'divine' ? 4.6 : variant === 'dark' ? 2.9 : 1.6));
  const wholeRef = useRef<HTMLDivElement>(null);
  const crackRef = useRef<SVGSVGElement>(null);
  const glowRef = useRef<SVGGElement>(null);
  const charRef = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const top = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = cv.current;
    const c2 = top.current;
    const g = c?.getContext('2d');
    const g2 = c2?.getContext('2d');
    const whole = wholeRef.current;
    const crack = crackRef.current;
    const glow = glowRef.current;
    const char = charRef.current;
    if (!c || !c2 || !g || !g2 || !whole || !crack || !glow || !char) return;
    const { crack: crackAt, peak, end } = times;
    const wait = Math.max(1, peak - crackAt);
    const anims: Animation[] = [];
    const at0 = Math.max(0, start + crackAt);
    // ทดลอง (ตั้งค่า "ระเบิดแบบใหม่ (WebGL)"): Big ทุกธาตุ จังหวะระเบิดวาดด้วย PixiJS (PixiFx.ts · สูตรต่อธาตุ RECIPE) · โหลดตอนนี้ให้ทันตอน peak · ไม่ทัน = วาดแบบเดิม
    // ของประจำธาตุนอกจังหวะระเบิด (ริ้วการ์ดลม · ทรงกลมมืด · ผลึกแสง · ลำแสง/วงอักขระศักดิ์สิทธิ์) ยังวาดที่นี่ตามเดิม
    const pixiOn = variant !== 'plain' && pixiFxEnabled();
    if (pixiOn) void preloadPixiFx();
    /** ระเบิดนี้ Pixi วาดแทน (ข้ามเศษ/แสงบาน/รอยไหม้บน canvas ของภาพนี้) */
    let pixiBurst = false;
    // ---- ร้าวทันที (การ์ดอยู่กับที่) ----
    anims.push(crack.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1, delay: at0, fill: 'both' }));
    // ---- ไหม้เป็นสีส้มน้ำตาลเข้ม + ไฟซึมตามรอยร้าว จนถึงระเบิด ----
    // มาตรฐาน: หมองลงโทนเย็นพอให้รอยร้าวฟ้าอมเขียวเด่น (ไม่ไหม้ส้ม · เจ้าของโปรเจกต์กำหนด 2026-12-15)
    anims.push(char.animate([{ opacity: 0 }, { opacity: plain ? 0.25 : 0.35, offset: 0.1 }, { opacity: plain ? 0.6 : 0.9 }], { duration: wait, delay: at0, fill: 'both', easing: 'ease-in' }));
    anims.push(glow.animate([{ opacity: 0 }, { opacity: 0.4, offset: 0.08 }, { opacity: 1 }], { duration: wait, delay: at0, fill: 'both', easing: 'ease-in' }));
    // ---- ระเบิด: พองตัวสั้น ๆ + ขาวจ้า แล้วการ์ดหายไปในแสง ----
    const SWELL = 90;
    // ความมืด: การ์ดในทรงกลมมืดลงระหว่างรอ (ทรงกลมทับอยู่ เห็นลาง ๆ)
    if (dk) anims.push(whole.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(0.55)' }], { duration: wait, delay: at0, easing: 'ease-in', fill: 'both' }));
    // ลม: สว่างขึ้นน้อยกว่า (ริ้วการ์ดที่ถูกตัดต้องยังเห็นเป็นภาพการ์ด)
    else anims.push(whole.animate([{ transform: 'scale(1)', filter: 'brightness(1)' }, { transform: `scale(${air ? 1.03 : 1.07})`, filter: `brightness(${air ? 1.5 : 2.4})` }], { duration: SWELL, delay: Math.max(0, start + peak - SWELL), easing: 'cubic-bezier(.5,0,1,1)', fill: 'forwards' }));
    anims.push(whole.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1, delay: start + peak, fill: 'forwards' }));
    // ---- Big ลม: ริ้วการ์ดแยกออกตามรอยตัด แล้วปลิวหมุนเป็นเกลียวขึ้นบนจอ (คีย์เฟรมละเอียด ค่าจากฟังก์ชันนุ่ม = ไม่กระตุก) ----
    if (air) {
      const a = (-rotDeg * Math.PI) / 180;
      const upv: Pt = [Math.sin(a), -Math.cos(a)];
      // ทิศตั้งฉากกับรอยตัด (รอยตัดเอียงลงไปทางขวา)
      const cutLen = Math.hypot(w, w * 0.45);
      const nrm: Pt = [-(w * 0.45) / cutLen, w / cutLen];
      const along: Pt = [w / cutLen, (w * 0.45) / cutLen];
      const DUR = Math.max(900, end - peak + 500);
      strips.forEach((_, i) => {
        const el = stripRefs.current[i];
        if (!el) return;
        const mid = (i - (strips.length - 1) / 2) / strips.length;
        const dirn = i % 2 ? -1 : 1;
        const ph = i * 1.3;
        const frames: Keyframe[] = [];
        const NK = 16;
        for (let j = 0; j <= NK; j++) {
          const u = j / NK;
          // แยกตัว (ช่วงแรก: ริ้วเลื่อนห่างกันตามแนวตั้งฉาก + สไลด์ตามแนวตัดสลับข้าง)
          const sep = easeOut(Math.min(1, u / 0.18));
          const sx = nrm[0] * mid * h * 0.35 * sep + along[0] * dirn * w * 0.12 * sep;
          const sy = nrm[1] * mid * h * 0.35 * sep + along[1] * dirn * w * 0.12 * sep;
          // เกลียวขึ้น: ลอยขึ้นตามจอ (เร่งนุ่ม) + ส่ายวนข้าง ๆ (รัศมีกว้างขึ้นเรื่อย ๆ)
          const lift2 = smooth(Math.max(0, (u - 0.08) / 0.92));
          const rise = h * 1.5 * lift2;
          const sw = Math.sin(ph + u * Math.PI * 2.2) * w * 0.55 * lift2;
          const x = sx + upv[0] * rise + -upv[1] * sw;
          const y = sy + upv[1] * rise + upv[0] * sw;
          const rot = dirn * (8 + 300 * lift2);
          const sc = 1 - 0.55 * lift2;
          const op = u < 0.55 ? 1 : 1 - smooth((u - 0.55) / 0.45);
          frames.push({ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${rot.toFixed(1)}deg) scale(${sc.toFixed(3)})`, opacity: op, offset: u });
        }
        anims.push(el.animate(frames, { duration: DUR, delay: start + peak, fill: 'forwards', easing: 'linear' }));
      });
    }
    // ---- canvas: ใต้การ์ด = แสงบาน/วงฝุ่น/รอยไหม้ · เหนือการ์ด = เศษดำ/เส้นแหลม/ไฟบนการ์ด ----
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const k of [c, c2]) {
      k.width = Math.round((w + MB * 2) * dpr);
      k.height = Math.round((h + MB * 2) * dpr);
    }
    const q = effects().blur ? 1 : 0.5;
    const flashK = flashScale();
    // ทิศบนจอ ในพิกัดของการ์ด (การ์ดอาจหมุน 90/180): เศษพุ่งขึ้นจริงบนจอ
    const a = (-rotDeg * Math.PI) / 180;
    const up: Pt = [Math.sin(a), -Math.cos(a)];
    // จุดชน (ขอบการ์ดฝั่งที่ถูกชน) ในพิกัดการ์ด · ไม่มีทิศ = กลางใบ
    const contact: Pt = (() => {
      if (!push) return [0, 0];
      const px = push[0] * Math.cos(a) - push[1] * Math.sin(a);
      const py = push[0] * Math.sin(a) + push[1] * Math.cos(a);
      return [-px * w * 0.42, -py * h * 0.42];
    })();
    const pops = [...times.pops];
    type Chunk = { x: number; y: number; vx: number; vy: number; rot: number; spin: number; born: number; life: number; pts: number[]; shade: number };
    /** grav = แรงโน้มถ่วง (px/s² ลงตามจอ: หยดน้ำ) */
    /** leaf = ใบไม้ (Big ลม): orbit = หมุนวนรอบการ์ด (th/r/spin) · ไม่มี = ปลิวเป็นเกลียวขึ้นจากจุดระเบิด */
    type Bit = { kind: 'flame' | 'spark' | 'drop' | 'mist' | 'leaf' | 'shade'; x: number; y: number; vx: number; vy: number; born: number; life: number; size: number; grav?: number; rot?: number; vr?: number; flip?: number; shade?: number; th?: number; r?: number; spin?: number; orbit?: boolean };
    const chunks: Chunk[] = [];
    const bits: Bit[] = [];
    const fsp = dv ? { core: DIVINE.core(), flame: DIVINE.flame(), ember: DIVINE.ember() } : lt ? { core: LIGHT.core(), flame: LIGHT.flame(), ember: LIGHT.ember() } : water ? { core: WATER.core(), flame: WATER.flame(), ember: WATER.ember() } : dk ? { core: DARK.core(), flame: DARK.flame(), ember: DARK.ember() } : air ? { core: WIND.core(), flame: WIND.flame(), ember: WIND.ember() } : { core: FIRE.core(), flame: FIRE.flame(), ember: FIRE.ember() };
    const R0 = Math.max(w, h);
    const leafBit = (now: number, extra: Partial<Bit>): Bit => ({ kind: 'leaf', x: 0, y: 0, vx: 0, vy: 0, born: now, life: 900, size: w * (0.07 + Math.random() * 0.05), rot: Math.random() * 6.3, vr: (Math.random() - 0.5) * 12, flip: 5 + Math.random() * 6, shade: Math.random(), ...extra });
    const mistSprite = WATER.smoke();
    // นาฬิกาเดียวกับแอนิเมชันของรอยร้าว/การ์ด (Web Animations)
    const clock = c.animate([{ opacity: 1 }, { opacity: 1 }], { duration: 1e6 });
    anims.push(clock);
    const t0 = performance.now();
    let raf = 0;
    let blasted = -1;
    let lastFlame = 0;
    const step = (now: number) => {
      const ct = clock.currentTime;
      const t = (typeof ct === 'number' ? ct : now - t0) - start;
      for (const [k, gg] of [[c, g], [c2, g2]] as const) {
        gg.setTransform(1, 0, 0, 1, 0, 0);
        gg.clearRect(0, 0, k.width, k.height);
        gg.setTransform(dpr, 0, 0, dpr, (w / 2 + MB) * dpr, (h / 2 + MB) * dpr);
      }
      // ---- Fire: ไฟลุกบนการ์ดตรงจุดชน ระหว่างรอระเบิด (ลุกแรงขึ้นเรื่อย ๆ) ----
      if (fire && t >= crackAt && t < peak && now - lastFlame > 28 / q) {
        lastFlame = now;
        const u = (t - crackAt) / wait;
        for (let i = 0; i < 1 + Math.round(u * 2); i++)
          bits.push({ kind: 'flame', x: contact[0] + (Math.random() - 0.5) * w * 0.5, y: contact[1] + (Math.random() - 0.5) * w * 0.25, vx: up[0] * w * 0.9, vy: up[1] * w * 0.9, born: now, life: 260 + Math.random() * 200, size: w * (0.22 + 0.2 * u + Math.random() * 0.12) });
      }
      // ---- Water: หยดน้ำไหลหยดจากจุดชน ระหว่างรอระเบิด (ถี่ขึ้นเรื่อย ๆ) ----
      if (water && t >= crackAt && t < peak && now - lastFlame > 45 / q) {
        lastFlame = now;
        const u = (t - crackAt) / wait;
        for (let i = 0; i < 1 + Math.round(u * 2); i++)
          bits.push({ kind: 'drop', x: contact[0] + (Math.random() - 0.5) * w * 0.6, y: contact[1] + (Math.random() - 0.5) * w * 0.2, vx: (Math.random() - 0.5) * w * 0.4, vy: 0, born: now, life: 380 + Math.random() * 260, size: w * (0.025 + Math.random() * 0.03), grav: w * 6 });
      }
      // ---- Divine: วงอักขระทองปรากฏใต้การ์ด (โตแบบเด้ง หมุน) + ผงทองเริ่มลอยจากการ์ด → แตก: ลำแสงทองจากฟ้าตกลงที่การ์ด + การ์ดสลายเป็นผงทองลอยขึ้นพร้อมขนนก ----
      if (dv && t >= crackAt && t < peak + 900) {
        const u = Math.min(1, (t - crackAt) / wait);
        const out = t > peak ? smooth((t - peak) / 700) : 0;
        const ua = Math.atan2(up[1], up[0]);
        // วงอักขระใต้การ์ด (ตามพื้นจอ)
        g.save();
        g.rotate(ua + Math.PI / 2);
        drawRuneCircle(g, 0, h * 0.42, h * 0.95 * backOut(Math.min(1, u * 1.6), 1.6) * (1 + 0.25 * easeOut(out)), t / 900, (1 - out) * Math.min(1, u * 3));
        g.restore();
        // ผงทองลอยขึ้นจากการ์ด (ถี่ขึ้นเรื่อย ๆ)
        if (t < peak && now - lastFlame > (90 - 50 * u) / q) {
          lastFlame = now;
          bits.push({ kind: 'mist', x: (Math.random() - 0.5) * w * 0.8, y: (Math.random() - 0.5) * h * 0.8, vx: up[0] * w * (0.4 + Math.random() * 0.4), vy: up[1] * w * (0.4 + Math.random() * 0.4), born: now, life: 600 + Math.random() * 400, size: w * (0.06 + Math.random() * 0.05) });
        }
        if (t >= peak) {
          // ลำแสงทองจากฟ้าตกลงที่การ์ด (มาจากด้านบนจอ)
          const e = t - peak;
          const fall = easeIn(Math.min(1, e / 140));
          const al = e < 260 ? 1 : 1 - smooth((e - 260) / 500);
          const L = h * 1.8;
          g2.save();
          g2.rotate(ua - Math.PI / 2 + Math.PI);
          const bw = w * (1.3 - 0.5 * smooth(e / 700)) * (0.94 + 0.06 * Math.sin(e / 40));
          const top = -L;
          const bot = top + (L + h * 0.2) * fall;
          const gr = g2.createLinearGradient(0, top, 0, bot);
          gr.addColorStop(0, 'rgba(255,225,140,0)');
          gr.addColorStop(0.6, 'rgba(255,230,160,0.5)');
          gr.addColorStop(1, 'rgba(255,252,235,0.95)');
          g2.globalCompositeOperation = 'lighter';
          g2.globalAlpha = al * Math.max(0.5, flashK);
          g2.fillStyle = gr;
          g2.beginPath();
          g2.moveTo(-bw * 0.3, top);
          g2.lineTo(bw * 0.3, top);
          g2.lineTo(bw / 2, bot);
          g2.lineTo(-bw / 2, bot);
          g2.closePath();
          g2.fill();
          g2.restore();
        }
      }
      // ---- Light: การ์ดกลายเป็นผลึก (แถบแสงกวาดผ่านใบซ้ำ ๆ + ประกายสีรุ้งที่มุมรอยร้าว ระยิบไม่พร้อมกัน) → ระเบิด: เสาแสงพุ่งขึ้นตามจอ ----
      if (lt && t >= crackAt && t < peak + 520) {
        const u = Math.min(1, (t - crackAt) / wait);
        if (t < peak) {
          const al = smooth(Math.min(1, u * 2));
          // แถบแสงกวาดเฉียงผ่านใบ (ตัดให้อยู่ในการ์ด)
          g2.save();
          g2.beginPath();
          g2.rect(-w / 2, -h / 2, w, h);
          g2.clip();
          const sw = ((t / 380) % 1) * 2 - 0.5;
          const gx = -w / 2 + sw * w * 1.6;
          const gr = g2.createLinearGradient(gx - w * 0.3, -h / 2, gx + w * 0.3, h / 2);
          gr.addColorStop(0, 'rgba(255,255,255,0)');
          gr.addColorStop(0.5, 'rgba(255,255,255,0.75)');
          gr.addColorStop(1, 'rgba(255,255,255,0)');
          g2.globalCompositeOperation = 'lighter';
          g2.globalAlpha = al * 0.8;
          g2.fillStyle = gr;
          g2.fillRect(-w / 2, -h / 2, w, h);
          g2.restore();
          // ประกายสีรุ้งที่จุดตัดรอยร้าว (แต่ละจุดระยิบคนละจังหวะ)
          for (let i = 0; i < pat.seeds.length; i++) {
            const [sx, sy] = pat.seeds[i]!;
            const tw = Math.max(0, Math.sin(t / 110 + hash1(i) * 6.3));
            const R = w * 0.09 * tw * al;
            if (R < 0.5) continue;
            g2.globalCompositeOperation = 'lighter';
            g2.globalAlpha = tw * al;
            g2.fillStyle = rainbow(i * 47 + t * 0.2, 85);
            g2.beginPath();
            g2.arc(sx - w / 2, sy - h / 2, R * 0.35, 0, Math.PI * 2);
            g2.fill();
            drawStarBurst(g2, sx - w / 2, sy - h / 2, R, 4, t / 400 + i, tw * al * 0.9, 1);
          }
        } else {
          // เสาแสงพุ่งขึ้นตามจอ: ยืดเร็ว (easeOut) → ค้าง → จาง
          const e = t - peak;
          const ext = easeOut(Math.min(1, e / 160));
          const al = e < 200 ? 1 : 1 - smooth((e - 200) / 320);
          const L = h * 1.8 * ext;
          const ua = Math.atan2(up[1], up[0]);
          g2.save();
          g2.rotate(ua - Math.PI / 2 + Math.PI);
          const bw = w * (1.0 - 0.45 * smooth(e / 520)) * (0.95 + 0.05 * Math.sin(e / 40));
          const gr = g2.createLinearGradient(0, 0, 0, -L);
          gr.addColorStop(0, 'rgba(255,255,255,0.95)');
          gr.addColorStop(0.5, 'rgba(255,245,215,0.5)');
          gr.addColorStop(1, 'rgba(255,240,200,0)');
          g2.globalCompositeOperation = 'lighter';
          g2.globalAlpha = al * Math.max(0.5, flashK);
          g2.fillStyle = gr;
          g2.beginPath();
          g2.moveTo(-bw / 2, 0);
          g2.lineTo(bw / 2, 0);
          g2.lineTo(bw * 0.2, -L);
          g2.lineTo(-bw * 0.2, -L);
          g2.closePath();
          g2.fill();
          // ประกายลอยขึ้นตามเสา (คนละความเร็ว)
          for (let i = 0; i < 12; i++) {
            const fy = ((e / (300 + (i % 3) * 80) + i / 12) % 1);
            drawStarBurst(g2, Math.sin(e / 90 + i * 2.3) * bw * 0.3, -L * fy, w * (0.08 + 0.06 * hash1(i + 9)), 4, e / 200 + i, al * Math.sin(Math.PI * fy), 1);
          }
          g2.restore();
        }
      }
      // ---- Dark (ทรงกลมความมืด · ตามวิดีโออ้างอิง): ก่อตัวแบบเด้งครอบการ์ด + หนามพุ่งไม่พร้อมกัน → ค้าง (หายใจ · กระแสพลังหมุนข้างใน · ประกายวนรอบ) ดูดเส้นเงาเป็นเกลียว
      //  → หดเข้าเล็กน้อย (เตรียมตัว) + ขอบลอกเป็นริ้วเคียวทีละริ้ว หมุนวน → แตกตอนเสียงระเบิด: วงคลื่น 2 วง + ริ้วเคียวหมุนกระเด็นออก ----
      if (dk && t >= crackAt && t < peak + 520) {
        // เจ้าของโปรเจกต์: เดิม 1.4 ใหญ่ไปหน่อย
        const RO = h * 1.15;
        const sheen = Math.atan2(up[1], up[0]) - 0.8;
        const e0 = t - crackAt;
        const grow = backOut(Math.min(1, e0 / 160), 1.6);
        const PEEL = 300;
        const peel = t > peak - PEEL ? smooth((t - (peak - PEEL)) / PEEL) : 0;
        const R = RO * (0.25 + 0.75 * grow) * (1 - 0.22 * easeIn(peel));
        if (t < peak) {
          // แสงวาบชมพูขาวตอนก่อตัว (แผ่กว้างแล้วจาง)
          if (e0 < 280) {
            const fu = e0 / 280;
            g2.globalCompositeOperation = 'lighter';
            g2.globalAlpha = (fu < 0.15 ? fu / 0.15 : 1 - smooth((fu - 0.15) / 0.85)) * 0.85 * Math.max(0.45, flashK);
            const fr = RO * (1.4 + 0.5 * easeOut(fu));
            const fg = g2.createRadialGradient(0, 0, RO * 0.3, 0, 0, fr);
            fg.addColorStop(0, 'rgba(255,230,250,1)');
            fg.addColorStop(0.5, 'rgba(240,150,230,0.6)');
            fg.addColorStop(1, 'rgba(220,120,220,0)');
            g2.fillStyle = fg;
            g2.beginPath();
            g2.arc(0, 0, fr, 0, Math.PI * 2);
            g2.fill();
          }
          // เส้นเงาถูกดูดเป็นเกลียวเข้าขอบ (ช่วงค้าง · โค้งตามการหมุน · หัวสว่างหางมืด)
          if (e0 > 260) {
            const inA = Math.min(1, (e0 - 260) / 200);
            g2.lineCap = 'round';
            for (let j = 0; j < 9; j++) {
              const cyc = ((t / 480 + j / 9) % 1);
              const a0 = j * 0.7 + Math.floor(t / 480 + j / 9) * 2.3;
              const pts: [number, number][] = [];
              for (let k2 = 0; k2 <= 5; k2++) {
                const v = Math.max(0, cyc - k2 * 0.05);
                const rr = R * (2.2 - 1.2 * easeIn(v));
                const aa = a0 + v * 1.4;
                pts.push([Math.cos(aa) * rr, Math.sin(aa) * rr]);
              }
              const al = Math.sin(Math.PI * cyc) * inA;
              for (let k2 = 0; k2 < 5; k2++) {
                const ff = 1 - k2 / 5;
                g2.globalCompositeOperation = 'source-over';
                g2.globalAlpha = al * 0.75 * ff;
                g2.strokeStyle = 'rgba(55,15,100,1)';
                g2.lineWidth = w * 0.045 * ff;
                g2.beginPath();
                g2.moveTo(pts[k2]![0], pts[k2]![1]);
                g2.lineTo(pts[k2 + 1]![0], pts[k2 + 1]![1]);
                g2.stroke();
                if (k2 === 0) {
                  g2.globalCompositeOperation = 'lighter';
                  g2.globalAlpha = al * 0.6;
                  g2.strokeStyle = ORB_SPIKE.main;
                  g2.lineWidth = w * 0.012;
                  g2.stroke();
                }
              }
            }
          }
          drawOrb(g2, 0, 0, R, 1, 0.95 * (1 - 0.5 * peel), sheen, peel, e0);
          drawSpikes(g2, 0, 0, R, 16, e0 - 40, 1, e0 / 2500, 3.7);
        }
        // ริ้วเคียว: ลอกจากขอบทีละริ้ว (หน่วงต่างกัน · หมุนคนละความเร็ว · เอียงเป็นวงรี) → แตกแล้วหมุนกระเด็นออกพร้อมจาง
        if (peel > 0) {
          const after = t > peak ? smooth((t - peak) / 520) : 0;
          for (let j = 0; j < 7; j++) {
            const pj = smooth((peel - j * 0.06) / (1 - j * 0.06));
            if (pj <= 0) continue;
            const spd = 5 + (j % 3) * 2.2;
            const base = j * 0.9 + (t / 1000) * (spd + 8 * after) + 0.4;
            const rr = RO * (0.92 + 0.2 * pj + (1.2 + 0.25 * (j % 3)) * easeOut(after));
            const span = (1.1 + 0.4 * hash1(j)) * pj * (1 - 0.45 * after);
            const tilt = 0.82 + 0.18 * Math.sin(j * 1.3 + t / 300);
            g2.save();
            g2.rotate(j * 0.45);
            g2.scale(1, tilt);
            g2.lineCap = 'round';
            for (let k2 = 0; k2 < 9; k2++) {
              const ff = 1 - k2 / 9;
              g2.globalCompositeOperation = 'source-over';
              g2.globalAlpha = pj * (1 - after) * ff * 0.95;
              g2.strokeStyle = 'rgba(25,5,50,1)';
              g2.lineWidth = w * 0.2 * ff * (1 - 0.55 * after);
              g2.beginPath();
              g2.arc(0, 0, rr, base - (span * k2) / 9, base - (span * (k2 + 1)) / 9, true);
              g2.stroke();
            }
            g2.globalCompositeOperation = 'lighter';
            g2.globalAlpha = pj * (1 - after) * 0.7;
            g2.strokeStyle = ORB_SPIKE.main;
            g2.lineWidth = w * 0.025;
            g2.beginPath();
            g2.arc(0, 0, rr + w * 0.04, base - span * 0.65, base, false);
            g2.stroke();
            g2.restore();
          }
        }
        // แตก: วงคลื่นม่วงแดง 2 วงแผ่ออก (บางลงพร้อมจาง)
        if (t >= peak) {
          for (const [d, col, wd] of [[0, 'rgba(240,110,235,1)', 0.12], [100, 'rgba(160,70,240,1)', 0.08]] as const) {
            const ru = (t - peak - d) / 480;
            if (ru <= 0 || ru >= 1) continue;
            g2.globalCompositeOperation = 'lighter';
            g2.globalAlpha = Math.min(1, ru / 0.08) * Math.pow(1 - ru, 1.5) * 0.85;
            g2.strokeStyle = col;
            g2.lineWidth = h * wd * (1 - 0.7 * ru);
            g2.beginPath();
            g2.ellipse(0, 0, RO * (0.3 + 1.9 * easeOut(ru)), RO * (0.3 + 1.9 * easeOut(ru)) * 0.9, 0, 0, Math.PI * 2);
            g2.stroke();
          }
        }
      }
      // ---- Wind: ลมหมุนวนรอบการ์ดแรงขึ้นเรื่อย ๆ + ใบไม้หมุนวน ระหว่างรอระเบิด (หลังระเบิด = กางออกแล้วจาง) ----
      if (air && t >= crackAt && t < peak + 260) {
        const u = Math.min(1, (t - crackAt) / wait);
        const out = t > peak ? smooth((t - peak) / 260) : 0;
        const al = smooth(Math.min(1, u * 2.5)) * (1 - out);
        g2.globalCompositeOperation = 'lighter';
        for (let j = 0; j < 4; j++) {
          const rr = R0 * (0.62 + 0.08 * j) * (1 + 0.5 * easeOut(out));
          const base = (t / 1000) * (3 + 6 * u) * (j % 2 ? -1 : 1) + j * 1.6;
          const pts: [number, number][] = [];
          for (let k2 = 0; k2 <= 10; k2++) {
            const a2 = base - (j % 2 ? -1 : 1) * ((1 + 0.6 * u) * k2) / 10;
            pts.push([Math.cos(a2) * rr * 0.78, Math.sin(a2) * rr * 0.62]);
          }
          taperLine(g2, pts, w * 0.05, al * 0.85);
        }
        if (t < peak && now - lastFlame > 140 / q) {
          lastFlame = now;
          bits.push(leafBit(now, { orbit: true, th: Math.random() * 6.3, r: R0 * (0.55 + Math.random() * 0.2), spin: (2.5 + Math.random()) * (Math.random() < 0.5 ? -1 : 1), life: 700 + Math.random() * 300 }));
        }
      }
      // ---- Wind: ใบมีดลมฟันตามรอยตัดก่อนการ์ดแยกเป็นริ้ว (ยืดผ่านทั้งเส้นเร็ว ๆ แล้วจาง) ----
      if (air && t >= peak - 130 && t < peak + 260) {
        g2.globalCompositeOperation = 'lighter';
        g2.lineCap = 'round';
        strips.forEach((sp, i) => {
          if (!sp.cut) return;
          const tt = t - (peak - 130) - i * 22;
          if (tt < 0) return;
          const ext = easeOut(Math.min(1, tt / 110));
          const fade = tt < 150 ? 1 : 1 - smooth((tt - 150) / 220);
          if (fade <= 0) return;
          const [[x0, y0], [x1, y1]] = sp.cut;
          const ex = x0 + (x1 - x0) * 1.15 * ext - (x1 - x0) * 0.075;
          const ey = y0 + (y1 - y0) * 1.15 * ext - (y1 - y0) * 0.075;
          const sx = x0 - (x1 - x0) * 0.075;
          const sy = y0 - (y1 - y0) * 0.075;
          for (const [col, wd, al] of [[WIND_LINE.glow, 0.09, 0.45], [WIND_LINE.mid, 0.04, 0.9], [WIND_LINE.core, 0.016, 1]] as const) {
            g2.globalAlpha = fade * al;
            g2.strokeStyle = col;
            g2.lineWidth = w * wd;
            g2.beginPath();
            g2.moveTo(sx, sy);
            g2.lineTo(ex, ey);
            g2.stroke();
          }
        });
      }
      // เสียงปะทุ (Big): สะเก็ดไฟ / ละอองน้ำจากจุดชน
      while (pops.length && t >= pops[0]!) {
        pops.shift();
        for (let i = 0; i < 6; i++) {
          const ang = Math.random() * Math.PI * 2;
          const v = w * (1.5 + Math.random() * 2);
          bits.push({ kind: 'spark', x: contact[0], y: contact[1], vx: Math.cos(ang) * v + up[0] * w, vy: Math.sin(ang) * v + up[1] * w, born: now, life: 300 + Math.random() * 300, size: w * 0.04 });
        }
      }
      // ---- ระเบิด: เศษดำก้อนเล็กจำนวนมาก (พุ่งขึ้นเป็นหลัก ไกล หมุนช้า) ----
      if (blasted < 0 && t >= peak && pixiOn && pixiFxReady()) {
        // ตำแหน่ง/ขนาดจริงบนจอ (กระดานอาจย่อ · การ์ดนอน = กรอบสลับกว้าง/สูง)
        const r = whole.getBoundingClientRect();
        const side = Math.round(rotDeg / 90) % 2 !== 0;
        const vw = side ? r.height : r.width;
        const vh = side ? r.width : r.height;
        // ขนาดตอนพองตัวเต็มที่ (ไฟ/น้ำ/แสง/ศักดิ์สิทธิ์ 1.07 · ลม 1.03 · มืดไม่พอง) → ขนาดการ์ดปกติ
        const sw = dk ? 1 : air ? 1.03 : 1.07;
        if (pixiBurstAt(variant as Exclude<ShatterVariant, 'plain'>, r.left + r.width / 2, r.top + r.height / 2, vw / sw, vh / sw, q, Math.max(0, times.total - peak))) {
          blasted = now;
          pixiBurst = true;
        }
      }
      if (blasted < 0 && t >= peak) {
        blasted = now;
        const n = Math.round((air ? 8 : dk ? 5 : dv ? 4 : 20) * q) + (air || dk || dv ? 3 : 6);
        for (let i = 0; i < n; i++) {
          const sx = (Math.random() - 0.5) * w * 0.8;
          const sy = (Math.random() - 0.5) * h * 0.8;
          const d = Math.hypot(sx, sy) || 1;
          const sp = w * (2.2 + Math.random() * 3.2);
          // ออกจากกลาง + เอนขึ้นบนจอ
          const bias = 0.55 + Math.random() * 0.5;
          const vx = (sx / d) * sp * 0.75 + up[0] * sp * bias;
          const vy = (sy / d) * sp * 0.75 + up[1] * sp * bias;
          const r = w * (0.05 + Math.random() * 0.1);
          const m = 4 + Math.floor(Math.random() * 3);
          const pts: number[] = [];
          for (let k = 0; k < m; k++) {
            const ang = (k / m) * Math.PI * 2 + Math.random() * 0.5;
            const rr = r * (0.55 + Math.random() * 0.6);
            pts.push(Math.cos(ang) * rr, Math.sin(ang) * rr * (0.5 + Math.random() * 0.6));
          }
          chunks.push({ x: sx, y: sy, vx, vy, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 7, born: now, life: 650 + Math.random() * 450, pts, shade: 18 + Math.random() * 22 });
        }
        // Big น้ำ: น้ำกระเซ็นเป็นวง (หยดน้ำร่วงตามแรงโน้มถ่วง) + ละอองน้ำฟุ้ง
        if (water) {
          const nd = Math.round(56 * q) + 10;
          for (let i = 0; i < nd; i++) {
            const ang = Math.random() * Math.PI * 2;
            const v = w * (2 + Math.random() * 3);
            bits.push({ kind: 'drop', x: Math.cos(ang) * w * 0.2, y: Math.sin(ang) * h * 0.2, vx: Math.cos(ang) * v + up[0] * w * 1.5, vy: Math.sin(ang) * v + up[1] * w * 1.5, born: now, life: 650 + Math.random() * 500, size: w * (0.035 + Math.random() * 0.05), grav: w * 7 });
          }
          for (let i = 0; i < Math.round(12 * q) + 4; i++) {
            const ang = Math.random() * Math.PI * 2;
            const v = w * (0.6 + Math.random() * 1.2);
            bits.push({ kind: 'mist', x: Math.cos(ang) * w * 0.25, y: Math.sin(ang) * h * 0.25, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, born: now, life: 800 + Math.random() * 600, size: w * (0.9 + Math.random() * 0.7) });
          }
        }
        // Big ศักดิ์สิทธิ์: การ์ดสลายเป็นผงทองลอยขึ้นเป็นสาย (ส่ายเบา ๆ) + ขนนกกระจายแล้วลอยลง
        if (dv) {
          for (let i = 0; i < Math.round(46 * q) + 12; i++) {
            const sx = (Math.random() - 0.5) * w;
            const sy = (Math.random() - 0.5) * h;
            const v = w * (0.6 + Math.random() * 1.4);
            bits.push({ kind: 'mist', x: sx, y: sy, vx: up[0] * v + (Math.random() - 0.5) * w * 0.6, vy: up[1] * v + (Math.random() - 0.5) * w * 0.6, born: now + Math.random() * 220, life: 900 + Math.random() * 700, size: w * (0.05 + Math.random() * 0.06) });
          }
          for (let i = 0; i < Math.round(12 * q) + 4; i++) {
            const ang = Math.random() * Math.PI * 2;
            const v = w * (1.2 + Math.random() * 1.8);
            bits.push({ kind: 'leaf', x: 0, y: 0, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, born: now + Math.random() * 80, life: 1100 + Math.random() * 500, size: w * (0.13 + Math.random() * 0.07), rot: ang, vr: (Math.random() - 0.5) * 5, flip: 4 + Math.random() * 4, th: ang, r: R0 * 0.1, spin: (Math.random() - 0.5) * 1.5 });
          }
        }
        // Big แสง: สะเก็ดขาวทองพุ่งออก
        if (lt) {
          for (let i = 0; i < Math.round(16 * q) + 6; i++) {
            const ang = Math.random() * Math.PI * 2;
            const v = w * (1.8 + Math.random() * 2.6);
            bits.push({ kind: 'spark', x: 0, y: 0, vx: Math.cos(ang) * v + up[0] * w, vy: Math.sin(ang) * v + up[1] * w, born: now, life: 380 + Math.random() * 380, size: w * 0.035 });
          }
        }
        // Big ความมืด: สะเก็ดม่วงแดงพุ่งออกจากทรงกลมที่แตก
        if (dk) {
          for (let i = 0; i < Math.round(18 * q) + 6; i++) {
            const ang = Math.random() * Math.PI * 2;
            const v = w * (1.8 + Math.random() * 2.6);
            bits.push({ kind: 'spark', x: Math.cos(ang) * h * 0.3, y: Math.sin(ang) * h * 0.3, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, born: now, life: 380 + Math.random() * 380, size: w * 0.035 });
          }
        }
        // Big ลม: ใบไม้ระเบิดออกแล้วปลิวเป็นเกลียวขึ้นพร้อมริ้วการ์ด + เส้นลมขาวพุ่งออก
        if (air) {
          const nl = Math.round(26 * q) + 8;
          for (let i = 0; i < nl; i++) bits.push(leafBit(now, { th: (i / nl) * Math.PI * 2 + Math.random() * 0.4, r: R0 * (0.1 + Math.random() * 0.3), spin: (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 2), life: 1000 + Math.random() * 600, size: w * (0.07 + Math.random() * 0.06) }));
          for (let i = 0; i < Math.round(12 * q) + 4; i++) {
            const ang = Math.random() * Math.PI * 2;
            const v = w * (2 + Math.random() * 2.5);
            bits.push({ kind: 'spark', x: 0, y: 0, vx: Math.cos(ang) * v + up[0] * w, vy: Math.sin(ang) * v + up[1] * w, born: now, life: 300 + Math.random() * 300, size: w * 0.03 });
          }
        }
        // Big ไฟ: เปลวไฟระเบิดเป็นวงออกจากการ์ด + สะเก็ดไฟลอยค้าง
        if (fire) {
          const nf = Math.round(18 * q) + 6;
          for (let i = 0; i < nf; i++) {
            const ang = (i / nf) * Math.PI * 2 + Math.random() * 0.3;
            const v = w * (2 + Math.random() * 1.4);
            bits.push({ kind: 'flame', x: Math.cos(ang) * w * 0.15, y: Math.sin(ang) * h * 0.15, vx: Math.cos(ang) * v + up[0] * w * 0.4, vy: Math.sin(ang) * v + up[1] * w * 0.4, born: now, life: 380 + Math.random() * 220, size: w * (0.32 + Math.random() * 0.22) });
          }
          for (let i = 0; i < Math.round(14 * q) + 4; i++) {
            const ang = Math.random() * Math.PI * 2;
            const v = w * (1 + Math.random() * 2.2);
            bits.push({ kind: 'spark', x: 0, y: 0, vx: Math.cos(ang) * v + up[0] * w * 1.2, vy: Math.sin(ang) * v + up[1] * w * 1.2, born: now, life: 500 + Math.random() * 500, size: w * 0.035 });
          }
        }
      }
      if (blasted >= 0 && !pixiBurst) {
        const e = now - blasted;
        // รอยไหม้บนช่อง (ใต้สุด) ค้างแล้วค่อย ๆ จาง
        // มาตรฐาน: เขม่าเทาดำ สั้นกว่าแสงบาน (ไม่ให้สีรอยไหม้เด่นกว่าแสงขาวฟ้าอมเขียว)
        const su = e / (plain ? 600 : 950);
        if (su < 1) {
          g.globalCompositeOperation = 'source-over';
          g.globalAlpha = (su < 0.1 ? su / 0.1 : 1 - Math.pow((su - 0.1) / 0.9, 1.5)) * (plain ? 0.6 : 0.75);
          const S = Math.max(w, h) * 1.05;
          g.drawImage(plain ? SOOT() : SCORCH(), -S / 2, -S / 2 * 0.9, S, S * 0.9);
        }
        // วงฝุ่นนุ่ม ๆ แผ่ตามพื้น (~2 เท่าการ์ด)
        const du = (e - 60) / 560;
        if (du > 0 && du < 1) {
          const R = Math.max(w, h) * (0.6 + 1.5 * easeOut(du));
          g.globalCompositeOperation = pal.ringOp;
          g.globalAlpha = (1 - du) * 0.8;
          g.drawImage(pal.ring(), -R, -R * 0.85, R * 2, R * 1.7);
        }
        // แสงบานขาวขอบฟ้าอมเขียว: จ้าสุด ~130 ms แล้วจาง
        // มาตรฐาน: จ้าค้างนานขึ้น (สีหลักที่ตาจำได้ = ขาว + ฟ้าอมเขียว)
        const bu = e / (plain ? 620 : 420);
        if (bu < 1) {
          const S = Math.max(w, h) * (air ? 1.15 : 1.45) * (0.7 + 0.3 * easeOut(Math.min(1, bu * 4)));
          const hold = plain ? 0.4 : air ? 0.15 : 0.3;
          // ลม: แสงบานจางกว่า (ไม่บังริ้วการ์ดที่ถูกตัด)
          const al = Math.max(0.45, flashK) * (air ? 0.6 : 1) * (bu < hold ? 1 : Math.pow(1 - (bu - hold) / (1 - hold), 1.6));
          g.globalCompositeOperation = 'lighter';
          g.globalAlpha = al * 0.85;
          g.drawImage(pal.halo(), -S * 0.75, -S * 0.75, S * 1.5, S * 1.5);
          g.globalAlpha = al;
          g.drawImage(pal.core(), -S / 2, -S / 2, S, S);
          // แกนขาวทับบนเศษ (ช่วงแรกสุด: เศษโผล่ออกจากแสง)
          g2.globalCompositeOperation = 'lighter';
          g2.globalAlpha = al * Math.max(0, 1 - bu * 3);
          g2.drawImage(pal.core(), -S * 0.35, -S * 0.35, S * 0.7, S * 0.7);
        }
        // เส้นแหลมแบบเศษกระจก ขาว→ฟ้าอมเขียว พุ่งออกรอบทิศ อยู่สั้น
        const nu = e / 230;
        if (nu < 1) {
          g2.globalCompositeOperation = 'lighter';
          const n = 16;
          for (let i = 0; i < n; i++) {
            const ang = (i / n) * Math.PI * 2 + ((i * 2.399) % 1) * 0.4;
            const L = Math.max(w, h) * (0.6 + ((i * 0.618) % 1) * 0.7);
            const r0 = Math.max(w, h) * (0.15 + 0.9 * easeOut(nu));
            const len = L * 0.45 * (1 - nu * 0.5);
            g2.save();
            g2.rotate(ang);
            const gr = g2.createLinearGradient(r0, 0, r0 + len, 0);
            gr.addColorStop(0, `rgba(${pal.rim},0)`);
            gr.addColorStop(0.4, 'rgba(255,255,255,0.95)');
            gr.addColorStop(1, `rgba(${pal.rim},0)`);
            g2.globalAlpha = 1 - nu;
            g2.fillStyle = gr;
            const W0 = w * 0.018;
            g2.beginPath();
            g2.moveTo(r0, 0);
            g2.lineTo(r0 + len * 0.4, -W0);
            g2.lineTo(r0 + len, 0);
            g2.lineTo(r0 + len * 0.4, W0);
            g2.closePath();
            g2.fill();
            g2.restore();
          }
        }
      }
      // เศษดำ: หน่วงเล็กน้อย ลอยต่อไกล หมุนช้า จางตอนท้าย
      for (let i = 0; i < chunks.length; i++) {
        const k = chunks[i]!;
        const age = now - k.born;
        const u = age / k.life;
        if (u >= 1) {
          chunks.splice(i--, 1);
          continue;
        }
        const s = age / 1000;
        const damp = (1 - Math.exp(-1.6 * s)) / 1.6;
        const x = k.x + k.vx * damp;
        const y = k.y + k.vy * damp;
        g2.save();
        g2.translate(x, y);
        g2.rotate(k.rot + k.spin * s);
        g2.globalCompositeOperation = 'source-over';
        g2.globalAlpha = u < 0.7 ? 1 : 1 - (u - 0.7) / 0.3;
        g2.fillStyle = `rgb(${k.shade},${k.shade - 4},${k.shade + 4})`;
        g2.beginPath();
        for (let p = 0; p < k.pts.length; p += 2) (p ? g2.lineTo(k.pts[p]!, k.pts[p + 1]!) : g2.moveTo(k.pts[p]!, k.pts[p + 1]!));
        g2.closePath();
        // แสง: เศษเป็นผลึกใส (เรืองขาว ขอบสีรุ้งไล่ตามเวลา) แทนเศษดำ
        if (lt) {
          g2.globalCompositeOperation = 'lighter';
          g2.fillStyle = 'rgba(235,245,255,0.45)';
          g2.fill();
          g2.strokeStyle = rainbow(k.shade * 9 + age * 0.4);
          g2.lineWidth = w * 0.014;
          g2.stroke();
        } else g2.fill();
        // Big ไฟ: เศษเป็นถ่านไหม้ ขอบไฟเรือง (ค่อย ๆ มอด)
        if (fire) {
          g2.globalCompositeOperation = 'lighter';
          g2.globalAlpha *= 1 - u * 0.8;
          g2.strokeStyle = 'rgba(255,120,30,1)';
          g2.lineWidth = w * 0.014;
          g2.stroke();
        }
        // Big ความมืด: เศษเงาขอบม่วงแดงเรือง
        if (dk) {
          g2.globalCompositeOperation = 'lighter';
          g2.globalAlpha *= 0.85 * (1 - u * 0.6);
          g2.strokeStyle = 'rgba(200,110,255,1)';
          g2.lineWidth = w * 0.012;
          g2.stroke();
        }
        // Big ลม: ขอบเศษเรืองมรกตอ่อน
        if (air) {
          g2.globalCompositeOperation = 'lighter';
          g2.globalAlpha *= 0.8 * (1 - u * 0.6);
          g2.strokeStyle = 'rgba(150,245,190,1)';
          g2.lineWidth = w * 0.01;
          g2.stroke();
        }
        // Big น้ำ: เศษเปียก ขอบเงาน้ำ
        if (water) {
          g2.globalCompositeOperation = 'lighter';
          g2.globalAlpha *= 0.8 * (1 - u * 0.6);
          g2.strokeStyle = 'rgba(140,215,255,1)';
          g2.lineWidth = w * 0.01;
          g2.stroke();
        }
        g2.restore();
      }
      // ไฟ/สะเก็ดบนการ์ด (Fire)
      for (let i = 0; i < bits.length; i++) {
        const b = bits[i]!;
        const age = now - b.born;
        // ยังไม่ถึงเวลาเกิด (ตั้งเวลาไว้ข้างหน้า) = ข้าม · ไม่งั้นขนาด/ความทึบติดลบ (createRadialGradient พัง)
        if (age < 0) continue;
        const u = age / b.life;
        if (u >= 1) {
          bits.splice(i--, 1);
          continue;
        }
        const s = age / 1000;
        const dmp = (1 - Math.exp(-3 * s)) / 3;
        const gv = (b.grav ?? 0) * 0.5 * s * s;
        const x = b.x + b.vx * dmp - up[0] * gv;
        const y = b.y + b.vy * dmp - up[1] * gv;
        g2.globalCompositeOperation = 'lighter';
        g2.globalAlpha = fadeEnv(u, 0.12);
        if (b.kind === 'drop') {
          // หยดน้ำ: หางตามทิศที่วิ่ง + เม็ดกลมขาวฟ้า + จุดไฮไลต์
          const vx = b.vx * Math.exp(-3 * s);
          const vy = b.vy * Math.exp(-3 * s);
          const gvx = -up[0] * (b.grav ?? 0) * s;
          const gvy = -up[1] * (b.grav ?? 0) * s;
          const tx = vx + gvx;
          const ty = vy + gvy;
          const sv = Math.hypot(tx, ty) || 1;
          const L = Math.min(w * 0.3, sv * 0.035);
          g2.strokeStyle = 'rgba(90,180,255,0.8)';
          g2.lineWidth = b.size * 1.3;
          g2.lineCap = 'round';
          g2.beginPath();
          g2.moveTo(x, y);
          g2.lineTo(x - (tx / sv) * L, y - (ty / sv) * L);
          g2.stroke();
          g2.fillStyle = 'rgba(215,245,255,1)';
          g2.beginPath();
          g2.arc(x, y, b.size, 0, Math.PI * 2);
          g2.fill();
          g2.fillStyle = 'rgba(255,255,255,1)';
          g2.beginPath();
          g2.arc(x - b.size * 0.35, y - b.size * 0.35, b.size * 0.35, 0, Math.PI * 2);
          g2.fill();
          continue;
        }
        if (b.kind === 'shade') {
          // ควันเงา: ขอบม่วงเรือง + ตัวดำม่วง · โตขึ้นแล้วสลาย
          const sz = b.size * (1 + u * 0.9);
          const env = fadeEnv(u, 0.15);
          g2.globalCompositeOperation = 'lighter';
          g2.globalAlpha = env * 0.4;
          g2.drawImage(fsp.flame, x - sz * 0.62, y - sz * 0.62, sz * 1.24, sz * 1.24);
          g2.globalCompositeOperation = 'source-over';
          g2.globalAlpha = env * 0.8;
          g2.drawImage(DARK.smoke(), x - sz / 2, y - sz / 2, sz, sz);
          continue;
        }
        if (b.kind === 'leaf') {
          // ใบไม้: orbit = หมุนวนรอบการ์ด · ไม่ใช่ = กางออกจากกลางแล้วลอยเป็นเกลียวขึ้นบนจอ
          const th = b.th! + b.spin! * s * (b.orbit ? 1 : 1 - 0.3 * u);
          let lx: number;
          let ly: number;
          if (b.orbit) {
            lx = Math.cos(th) * b.r! * 0.85;
            ly = Math.sin(th) * b.r! * 0.65;
          } else {
            const rr = b.r! + R0 * 0.75 * easeOut(Math.min(1, u * 1.6));
            const rise = R0 * 1.4 * smooth(u);
            lx = Math.cos(th) * rr + up[0] * rise;
            ly = Math.sin(th) * rr * 0.6 + up[1] * rise;
          }
          g2.globalCompositeOperation = 'source-over';
          // ศักดิ์สิทธิ์ใช้ทางเดียวกัน แต่วาดเป็นขนนก
          if (dv) drawFeather(g2, lx, ly, b.size, b.rot! + b.vr! * s, b.flip! * s, fadeEnv(u, 0.15));
          else drawLeaf(g2, lx, ly, b.size, b.rot! + b.vr! * s, b.flip! * s, b.shade!, fadeEnv(u, 0.15));
          continue;
        }
        if (b.kind === 'mist') {
          const sz = b.size * (1 + u * 0.8);
          g2.globalAlpha = fadeEnv(u, 0.1) * 0.7;
          g2.drawImage(mistSprite, x - sz / 2, y - sz / 2, sz, sz);
          continue;
        }
        if (b.kind === 'spark') {
          g2.strokeStyle = dv ? (u < 0.4 ? 'rgba(255,250,225,1)' : 'rgba(255,200,80,1)') : lt ? (u < 0.4 ? 'rgba(255,255,255,1)' : 'rgba(255,230,160,1)') : water ? (u < 0.4 ? 'rgba(235,250,255,1)' : 'rgba(110,200,255,1)') : dk ? (u < 0.4 ? 'rgba(250,225,255,1)' : 'rgba(195,100,255,1)') : air ? (u < 0.4 ? 'rgba(245,255,248,1)' : 'rgba(140,240,180,1)') : u < 0.4 ? 'rgba(255,240,190,1)' : 'rgba(255,150,50,1)';
          g2.lineWidth = b.size;
          g2.lineCap = 'round';
          g2.beginPath();
          g2.moveTo(x, y);
          g2.lineTo(x - b.vx * 0.03, y - b.vy * 0.03);
          g2.stroke();
          continue;
        }
        const sz = b.size * (1 - 0.5 * u);
        g2.drawImage(u < 0.3 ? fsp.core : u < 0.65 ? fsp.flame : fsp.ember, x - sz / 2, y - sz / 2, sz, sz);
      }
      g.globalAlpha = 1;
      g2.globalAlpha = 1;
      if (t < Math.max(times.total, end) || chunks.length || bits.length) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      for (const x of anims) x.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const lineEls = pat.lines.map((pts, i) => <polyline key={i} points={pts} />);
  const canvasStyle = { left: -MB, top: -MB, width: w + MB * 2, height: h + MB * 2 };
  return (
    <>
      {/* ใต้การ์ด: แสงบาน / วงฝุ่น / รอยไหม้ */}
      <canvas ref={cv} className="pointer-events-none absolute" style={canvasStyle} />
      {/* ทั้งใบ (ก่อนระเบิด) + รอยร้าว */}
      <div ref={wholeRef} className="absolute inset-0">
        {face()}
        {/* ไหม้เป็นสีส้มน้ำตาลเข้ม (คูณสีทับหน้าการ์ด) · ใต้รอยร้าว */}
        {/* ระหว่างรอ: ไหม้ส้มน้ำตาล (มาตรฐาน/ไฟ) · Big น้ำ = ชุ่มน้ำ น้ำเงินเข้ม */}
        <div ref={charRef} className="absolute inset-0 rounded-lg" style={{ opacity: 0, mixBlendMode: 'multiply', background: dv ? 'radial-gradient(circle, rgba(255,248,225,1) 0%, rgba(250,220,160,1) 55%, rgba(225,180,110,1) 100%)' : lt ? 'radial-gradient(circle, rgba(245,250,255,1) 0%, rgba(205,225,245,1) 55%, rgba(165,195,230,1) 100%)' : water ? 'radial-gradient(circle, rgba(170,215,255,1) 0%, rgba(80,140,220,1) 55%, rgba(30,70,150,1) 100%)' : dk ? 'radial-gradient(circle, rgba(215,190,240,1) 0%, rgba(130,90,175,1) 55%, rgba(55,28,90,1) 100%)' : air ? 'radial-gradient(circle, rgba(232,255,240,1) 0%, rgba(165,225,190,1) 55%, rgba(85,150,115,1) 100%)' : plain ? 'radial-gradient(circle, rgba(225,245,240,1) 0%, rgba(150,195,195,1) 55%, rgba(80,115,125,1) 100%)' : 'radial-gradient(circle, rgba(255,170,90,1) 0%, rgba(215,110,45,1) 55%, rgba(140,60,25,1) 100%)' }} />
        <svg ref={crackRef} viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 h-full w-full overflow-hidden rounded-lg" style={{ opacity: 0 }}>
          {/* ไฟซึมตามรอย (ใต้เส้นดำ) */}
          <g ref={glowRef} fill="none" stroke={dv ? 'rgba(255,215,110,0.95)' : lt ? 'rgba(225,242,255,0.95)' : water ? 'rgba(120,215,255,0.85)' : dk ? 'rgba(200,110,255,0.9)' : air ? 'rgba(150,255,195,0.9)' : plain ? 'rgba(150,240,225,0.9)' : 'rgba(255,120,20,0.85)'} strokeWidth={Math.max(2, w * 0.026)} strokeLinejoin="round" strokeLinecap="round" style={{ opacity: 0 }}>
            {lineEls}
          </g>
          {/* เส้นร้าว: ขอบสว่างบาง ๆ + เส้นดำ */}
          <g fill="none" stroke="rgba(255,255,255,0.32)" strokeWidth={Math.max(1.2, w * 0.014)} strokeLinejoin="round" strokeLinecap="round" transform={`translate(${(w * 0.006).toFixed(2)},${(w * 0.006).toFixed(2)})`}>
            {lineEls}
          </g>
          <g fill="none" stroke="rgba(10,6,4,0.97)" strokeWidth={Math.max(1, w * 0.011)} strokeLinejoin="round" strokeLinecap="round">
            {lineEls}
          </g>
        </svg>
      </div>
      {/* Big ลม: ริ้วการ์ดที่ถูกตัด (ซ่อนจนถึงจังหวะระเบิด) · มีรอยร้าวต่อจากใบเดิม */}
      {strips.map((sp, i) => (
        <div key={i} ref={(el) => { stripRefs.current[i] = el; }} className="absolute inset-0" style={{ opacity: 0, clipPath: sp.clip, willChange: 'transform, opacity' }}>
          {face()}
          <svg viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 h-full w-full overflow-hidden rounded-lg">
            <g fill="none" stroke="rgba(10,6,4,0.9)" strokeWidth={Math.max(1, w * 0.011)} strokeLinejoin="round" strokeLinecap="round">
              {lineEls}
            </g>
          </svg>
        </div>
      ))}
      {/* เหนือการ์ด: เศษดำ / เส้นแหลม / ไฟบนการ์ด */}
      <canvas ref={top} className="pointer-events-none absolute" style={canvasStyle} />
    </>
  );
}

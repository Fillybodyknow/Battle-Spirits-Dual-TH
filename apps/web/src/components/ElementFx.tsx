/**
 * FX ธาตุของการโจมตี (แผน: docs/plans/element-fx/README.md)
 * ฉากวิ่งชน (Charge ใน Fx.tsx) ส่งการ์ดที่วิ่ง + เวลาแต่ละช่วงมา → วาดบน canvas สองชั้น (หลังการ์ด z41 / หน้าการ์ด z43)
 *  - ชาร์จ (LIFT → WIND): พลังของธาตุก่อตัวรอบการ์ด (แทนลูกแสงขาว)
 *  - พุ่ง (WIND → HIT): หางของธาตุตามการ์ด (แทนหางควัน)
 *  - ชน (HIT): ปะทะของธาตุ ตรงขอบหน้าการ์ด (โจมตีเข้าไลฟ์ = ไม่วาด ใช้ระเบิดไลฟ์แบบเดิม)
 * ธรรมดา vs Big: จำนวน/ขนาด/ชั้นของ FX ต่างกัน · กราฟิกต่ำ (effects().blur ปิด) = อนุภาคน้อยลง
 * ความนุ่ม: ทุกอนุภาคเฟดเข้า/ออก ช่วงชีวิตสุ่ม ขยับด้วย easing (ไม่มีอะไรโผล่/หายทันที)
 */
import { useEffect, useRef, useState } from 'react';
import { effects, flashScale } from '../gfx';
import type { AttackElement } from '../sfx';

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
export const ELEMENT_FX_READY: ReadonlySet<AttackElement> = new Set<AttackElement>(['Fire', 'Water']);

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
};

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
  kind: 'flame' | 'spark' | 'smoke' | 'orbit' | 'ring' | 'flash' | 'wrap' | 'drop' | 'bubble';
  layer: 0 | 1;
  /** orbit: รัศมี/มุมเริ่ม/ความเร็วหมุน · ring: ความหนา */
  r0?: number;
  th0?: number;
  spin?: number;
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
    const g0 = cv?.getContext('2d');
    const g1 = cv2?.getContext('2d');
    if (!cv || !cv2 || !g0 || !g1) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    /** กราฟิกต่ำ = อนุภาคน้อยลง */
    const q = effects().blur ? 1 : 0.4;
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
    /** สายน้ำตอนพุ่ง: ตำแหน่งการ์ดย้อนหลัง (วาดเป็นเส้นเรียบต่อเนื่อง) */
    const wpath: { x: number; y: number; t: number }[] = [];

    const spawnImpact = (now: number, ix: number, iy: number, k: number) => {
      const weak = impact === 'weak';
      // kill: ปะทะย่อลง (การ์ดที่ถูกชนกระเด็นให้เห็น · ระเบิดใหญ่ไปอยู่ตอนการ์ดแตกแทน)
      const s = impact === 'kill' ? 0.95 : (weak ? 0.65 : 1.2) * (big ? 1.55 : 1);
      // แสงวาบแกนกลาง: ขยายเร็วแล้วจาง
      const kill = impact === 'kill';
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
      // วงไฟแตกออก (เปลวไฟพุ่งออกเป็นวง หน่วงลงแล้วลอยขึ้น)
      const n = water ? 0 : Math.round((weak ? 14 : kill ? 16 : big ? 40 : 24) * q) + 4;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rand(-0.2, 0.2);
        const sp = w * k * rand(2.2, 3.6) * s;
        parts.push({ kind: 'flame', layer: 1, x: ix, y: iy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 4.2, lift: -w * k * 0.9 * R, born: now + rand(0, 40), life: rand(420, 700) * (big ? 1.25 : 1), size: w * k * rand(0.32, 0.5) * s, grow: 0.6, a: rand(0.75, 1) });
      }
      // สะเก็ด: เส้นสว่างพุ่งออกแรง ตกลงเล็กน้อย
      const m = water ? 0 : Math.round((weak ? 8 : big ? 34 : 18) * q) + 2;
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
        vignetteAt = now;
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
          if (water && t >= wind - 10 && t <= hit + 30 && d > W * 0.03) {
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
        if (!water && aim && t >= lift - 40 && t < hit + 20) {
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
            const r0 = W * rand(0.8, 1.25) * (big ? 1.5 : 1);
            parts.push({ kind: 'orbit', layer: Math.random() < 0.55 ? 1 : 0, x: cx, y: cy, vx: 0, vy: 0, drag: 0, lift: 0, born: now, life: rand(420, 680), size: W * rand(0.22, 0.36) * (big ? 1.25 : 1), grow: 0.5, a: 1, r0, th0: rand(0, Math.PI * 2), spin: rand(2.2, 3.6) });
          }
          // Big: เปลวไฟลุกรอบขอบการ์ด (ลอยขึ้น)
          if (!water && big && Math.random() < 0.9 * q * (0.3 + 0.7 * u)) {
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
        g0.globalAlpha = 0.85 * u;
        g0.drawImage(sprite.core, center[0] - R, center[1] - R, R * 2, R * 2);
        g1.globalCompositeOperation = 'lighter';
        g1.globalAlpha = 0.22 * u;
        g1.drawImage(sprite.flame, center[0] - R * 0.7, center[1] - R * 0.7, R * 1.4, R * 1.4);
      }
      if (water) drawWater(t, now);
      // หัวลูกไฟ: แกนสว่างที่หัวการ์ด (ก่อตัวปลายชาร์จ → เต็มที่ตอนพุ่ง → จางหลังชน)
      if (!water && aim && t >= wind - 120 && t < hit + 140) {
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
        if (u < 1) {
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
    return () => cancelAnimationFrame(raf);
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
export const ELEMENT_DESTROY_READY: ReadonlySet<AttackElement> = new Set<AttackElement>(['Fire', 'Water']);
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
const BURST: Record<'plain' | 'fire' | 'water', BurstPalette> = {
  plain: { rim: '150,240,225', ...paletteBlobs('plain', '150,240,225'), ring: () => DUST_RING(), ringOp: 'source-over' },
  // ไฟ: ขอบส้มแดง · วงควันไฟสีเข้ม
  // น้ำ: ขอบฟ้าน้ำเงิน · วงละอองน้ำสว่าง
  water: { rim: '90,180,255', ...paletteBlobs('water', '90,180,255'), ring: () => blob('splash-ring', [[0, 'rgba(200,235,255,0)'], [0.62, 'rgba(200,235,255,0)'], [0.8, 'rgba(210,240,255,0.6)'], [1, 'rgba(210,240,255,0)']]), ringOp: 'lighter' },
  fire: { rim: '255,120,30', ...paletteBlobs('fire', '255,120,30'), ring: () => blob('smoke-ring', [[0, 'rgba(40,24,18,0)'], [0.6, 'rgba(40,24,18,0)'], [0.8, 'rgba(50,30,22,0.6)'], [1, 'rgba(50,30,22,0)']]), ringOp: 'source-over' },
};
/** รอยไหม้บนช่องหลังระเบิด */
const SCORCH = () => blob('scorch', [[0, 'rgba(70,38,20,0.85)'], [0.5, 'rgba(110,60,30,0.5)'], [1, 'rgba(120,70,40,0)']]);
/** วงฝุ่นนุ่ม (วงแหวนจาง ๆ) */
const DUST_RING = () => blob('dust-ring', [[0, 'rgba(220,235,210,0)'], [0.62, 'rgba(220,235,210,0)'], [0.8, 'rgba(225,240,215,0.55)'], [1, 'rgba(225,240,215,0)']]);

/**
 * การ์ดบนสนามถูกทำลาย = มาตรฐานเดียวทุกใบ (ตามวิดีโอตัวอย่างของเจ้าของโปรเจกต์)
 *  crack (ตอนชน / เริ่มภาพ): รอยร้าวช่องหลายเหลี่ยม ~12 ช่องขึ้นทั่วใบทันที (เส้นดำบาง) · การ์ดอยู่กับที่ (ไม่กระเด็น)
 *  crack → peak: การ์ดค่อย ๆ ไหม้เป็นสีส้มน้ำตาลเข้ม + ไฟซึมตามรอยร้าว (fire = มีไฟลุกบนการ์ดตรงจุดชนด้วย)
 *  peak: พองตัว → ระเบิด แสงบานขาวขอบฟ้าอมเขียว (สีมาตรฐานทุกใบ) + เส้นแหลมแบบเศษกระจก + เศษดำก้อนเล็กจำนวนมากพุ่งขึ้นไกล หมุนช้า ๆ
 *        + วงฝุ่นนุ่ม ๆ ตามพื้น + รอยไหม้ค้างบนช่องแล้วค่อย ๆ จาง
 * variant fire = Big ธาตุไฟ: ไฟลุกบนการ์ดตรงจุดชนระหว่างรอ + สะเก็ดไฟตามเสียงปะทุ · ตัวระเบิดเหมือนกันทุกใบ
 */
export function CardShatter({ start, times, w, h, rotDeg, push, face, variant }: { start: number; times: ElementGhostTimes; w: number; h: number; rotDeg: number; push?: [number, number]; face: () => React.ReactNode; variant: 'fire' | 'plain' | 'water' }) {
  const fire = variant === 'fire';
  const water = variant === 'water';
  const pal = BURST[variant];
  // รอยร้าว ~12 ช่อง + รอยแตกแขนงสั้น ๆ
  const [pat] = useState(() => crackPattern(w, h, 3, 4));
  /** ขอบ canvas รอบการ์ด: พอให้แสงบาน/เศษ/วงฝุ่นไม่ถูกตัดเป็นขอบเหลี่ยม */
  const MB = Math.round(Math.max(w, h) * 1.6);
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
    // ---- ร้าวทันที (การ์ดอยู่กับที่) ----
    anims.push(crack.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1, delay: at0, fill: 'both' }));
    // ---- ไหม้เป็นสีส้มน้ำตาลเข้ม + ไฟซึมตามรอยร้าว จนถึงระเบิด ----
    anims.push(char.animate([{ opacity: 0 }, { opacity: 0.35, offset: 0.1 }, { opacity: 0.9 }], { duration: wait, delay: at0, fill: 'both', easing: 'ease-in' }));
    anims.push(glow.animate([{ opacity: 0 }, { opacity: 0.4, offset: 0.08 }, { opacity: 1 }], { duration: wait, delay: at0, fill: 'both', easing: 'ease-in' }));
    // ---- ระเบิด: พองตัวสั้น ๆ + ขาวจ้า แล้วการ์ดหายไปในแสง ----
    const SWELL = 90;
    anims.push(whole.animate([{ transform: 'scale(1)', filter: 'brightness(1)' }, { transform: 'scale(1.07)', filter: 'brightness(2.4)' }], { duration: SWELL, delay: Math.max(0, start + peak - SWELL), easing: 'cubic-bezier(.5,0,1,1)', fill: 'forwards' }));
    anims.push(whole.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1, delay: start + peak, fill: 'forwards' }));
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
    type Bit = { kind: 'flame' | 'spark' | 'drop' | 'mist'; x: number; y: number; vx: number; vy: number; born: number; life: number; size: number; grav?: number };
    const chunks: Chunk[] = [];
    const bits: Bit[] = [];
    const fsp = water ? { core: WATER.core(), flame: WATER.flame(), ember: WATER.ember() } : { core: FIRE.core(), flame: FIRE.flame(), ember: FIRE.ember() };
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
      if (blasted < 0 && t >= peak) {
        blasted = now;
        const n = Math.round(20 * q) + 6;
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
      if (blasted >= 0) {
        const e = now - blasted;
        // รอยไหม้บนช่อง (ใต้สุด) ค้างแล้วค่อย ๆ จาง
        const su = e / 950;
        if (su < 1) {
          g.globalCompositeOperation = 'source-over';
          g.globalAlpha = (su < 0.1 ? su / 0.1 : 1 - Math.pow((su - 0.1) / 0.9, 1.5)) * 0.75;
          const S = Math.max(w, h) * 1.05;
          g.drawImage(SCORCH(), -S / 2, -S / 2 * 0.9, S, S * 0.9);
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
        const bu = e / 420;
        if (bu < 1) {
          const S = Math.max(w, h) * 1.45 * (0.7 + 0.3 * easeOut(Math.min(1, bu * 4)));
          const al = Math.max(0.45, flashK) * (bu < 0.3 ? 1 : Math.pow(1 - (bu - 0.3) / 0.7, 1.6));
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
        g2.fill();
        // Big ไฟ: เศษเป็นถ่านไหม้ ขอบไฟเรือง (ค่อย ๆ มอด)
        if (fire) {
          g2.globalCompositeOperation = 'lighter';
          g2.globalAlpha *= 1 - u * 0.8;
          g2.strokeStyle = 'rgba(255,120,30,1)';
          g2.lineWidth = w * 0.014;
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
        if (b.kind === 'mist') {
          const sz = b.size * (1 + u * 0.8);
          g2.globalAlpha = fadeEnv(u, 0.1) * 0.7;
          g2.drawImage(mistSprite, x - sz / 2, y - sz / 2, sz, sz);
          continue;
        }
        if (b.kind === 'spark') {
          g2.strokeStyle = water ? (u < 0.4 ? 'rgba(235,250,255,1)' : 'rgba(110,200,255,1)') : u < 0.4 ? 'rgba(255,240,190,1)' : 'rgba(255,150,50,1)';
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
        <div ref={charRef} className="absolute inset-0 rounded-lg" style={{ opacity: 0, mixBlendMode: 'multiply', background: water ? 'radial-gradient(circle, rgba(170,215,255,1) 0%, rgba(80,140,220,1) 55%, rgba(30,70,150,1) 100%)' : 'radial-gradient(circle, rgba(255,170,90,1) 0%, rgba(215,110,45,1) 55%, rgba(140,60,25,1) 100%)' }} />
        <svg ref={crackRef} viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 h-full w-full overflow-hidden rounded-lg" style={{ opacity: 0 }}>
          {/* ไฟซึมตามรอย (ใต้เส้นดำ) */}
          <g ref={glowRef} fill="none" stroke={water ? 'rgba(120,215,255,0.85)' : 'rgba(255,120,20,0.85)'} strokeWidth={Math.max(2, w * 0.026)} strokeLinejoin="round" strokeLinecap="round" style={{ opacity: 0 }}>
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
      {/* เหนือการ์ด: เศษดำ / เส้นแหลม / ไฟบนการ์ด */}
      <canvas ref={top} className="pointer-events-none absolute" style={canvasStyle} />
    </>
  );
}

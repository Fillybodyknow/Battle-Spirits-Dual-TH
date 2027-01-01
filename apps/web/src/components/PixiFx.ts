/**
 * ชั้นเอฟเฟกต์ PixiJS (ทดลอง · แผน docs/plans/element-fx/): canvas WebGL แผ่นเดียวซ้อนทั้งจอ
 * ใช้กับจังหวะระเบิดของการ์ดถูกทำลาย Big ทุกธาตุ (CardShatter ส่งต่อมาที่ peak) · ช่วงร้าว/ไหม้/พองตัว และของประจำธาตุนอกจังหวะระเบิด
 * (ริ้วการ์ดของลม · ทรงกลมมืด · ผลึกแสง · ลำแสง/วงอักขระของศักดิ์สิทธิ์) ยังเป็น CardShatter เดิม
 * - ไฟ = RECIPE (แบบที่เจ้าของโปรเจกต์อนุมัติ 2026-12-16) · ธาตุอื่น = BUILD ท่าเฉพาะธาตุ (อนุมัติ 2026-12-16: น้ำ มงกุฎน้ำ + วงคลื่น · ลม ทอร์นาโด ·
 *   มืด หลุมดำยุบแล้วระเบิด (ไม่มีหนวดเงา) · แสง ผลึกแตก + แสงแฉก · ศักดิ์สิทธิ์ เสาแสงทอง + ผงทองลอยขึ้น)
 * - เปิดในตั้งค่า → กราฟิก "ระเบิดแบบใหม่ (WebGL)" (gfx().pixiFx · ค่าเริ่มต้นปิด) หรือ localStorage `bs-fx-pixi` = '1' (เครื่องมืออัด GIF)
 * - pixi.js โหลดแบบ lazy (dynamic import) ตอนฉากเริ่ม: ไม่เพิ่มขนาดหน้าแรก
 * - โหลดไม่ทัน / WebGL ใช้ไม่ได้ = CardShatter วาดระเบิดเอง (แบบเดิม)
 * - ไม่มีอะไรให้วาด = หยุด ticker (ไม่กิน GPU ตอนว่าง)
 * พิกัด: px ของหน้าเว็บ (getBoundingClientRect ที่ index.html แปลงให้แล้ว) · canvas อยู่ใน portalRoot() ขนาดเท่ากรอบแอป
 */
import { fxRate } from '../fxClock';
import type { Application, Container, Graphics, Particle, ParticleContainer, Sprite, Texture } from 'pixi.js';
import { elementFx, gfx, isNewGen } from '../gfx';
import { portalRoot } from '../portal';
import { effectivePixelRatio, guardContextLoss } from './newgen/Stage';
import { PixiCanvas2D } from './PixiCanvas';

export const pixiFxEnabled = (): boolean => {
  // ตั้งค่า → กราฟิก → เอฟเฟกต์ธาตุ = Canvas: ไม่ใช้ Pixi เลย (ฉากวาดด้วย canvas 2D แบบเดิม)
  if (elementFx() === 'canvas') return false;
  if (gfx().pixiFx || isNewGen()) return true;
  try {
    return localStorage.getItem('bs-fx-pixi') === '1';
  } catch {
    return false;
  }
};

/** ธาตุที่ Pixi วาดระเบิดได้ (ชื่อเดียวกับ ShatterVariant ใน ElementFx.tsx) */
export type PixiBurstKind = 'fire' | 'water' | 'wind' | 'dark' | 'light' | 'divine';

type Pixi = typeof import('pixi.js');
/**
 * kind: 1 ก้อนแสง/เปลว (สีไล่ตาม ramp) · 2 เศษเล็ก · 3 ถ่าน/ผง (สีไล่ตาม ramp, จางท้าย) · 4 เศษช่องการ์ด · 5 ควัน/ละออง
 *       6 เส้นแหลม (ยืดตามทิศ) · 7 หยดน้ำ (ยืดตามทิศ ตกด้วยแรงโน้มถ่วง) · 8 ใบไม้ (หมุนเกลียวขึ้นรอบจุดระเบิด) · 9 ขนนก (ส่ายแล้วลอยลง)
 */
type P = {
  p: Particle;
  layer: ParticleContainer;
  vx: number;
  vy: number;
  vr: number;
  age: number;
  life: number;
  kind: number;
  s0: number;
  s1: number;
  drag: number;
  grav: number;
  ramp?: number[];
  /** ใบไม้: จุดหมุน / มุม / รัศมี / ความเร็วเชิงมุม / ความเร็วลอยขึ้น */
  cx?: number;
  cy?: number;
  th?: number;
  r?: number;
  spin?: number;
  rise?: number;
  base?: number;
  /** วงโคจร: อัตราส่วนแกนตั้ง (0.45 = วงรีแนบพื้น) · หันตามทิศที่หมุน (เส้นลม) */
  ell?: number;
  tangent?: boolean;
  /** ชนิดภาพ (ใบไม้ = ม้วนพลิก) */
  tex?: 'leaf';
  /** ดูดเข้า (kind 10): จุดเริ่ม */
  sx?: number;
  sy?: number;
};
/** ระเบิดเฉพาะธาตุ (น้ำ/ลม/มืด/แสง/ศักดิ์สิทธิ์): ของที่วาดใหม่ทุกเฟรม · step คืน true = จบ */
type Custom = { age: number; step: (bt: number, s: number) => boolean; destroy: () => void };
type Burst = { x: number; y: number; w: number; h: number; age: number; flash: Sprite; ring: Sprite; dust: Graphics; scorch: Sprite | null; scorchMs: number; rc: Recipe };

type Layer = {
  PIXI: Pixi;
  app: Application;
  root: Container;
  under: Container;
  smoke: ParticleContainer;
  smokeAdd: ParticleContainer;
  debris: ParticleContainer;
  add: ParticleContainer;
  over: Container;
  tex: { soft: Texture; smoke: Texture; chunk: Texture; streak: Texture; ring: Texture; scorch: Texture; stain: Texture; leaf: Texture; feather: Texture; tri: Texture; beam: Texture };
  parts: P[];
  bursts: Burst[];
  customs: Custom[];
  /** ชั้นหลังการ์ด (z 41 · FX ธาตุตอนโจมตีส่วนที่อยู่ใต้การ์ด) · วาดพร้อมชั้นหน้าในทุก tick */
  back: Application;
  /** ElementFx ที่กำลังใช้ (ระหว่างนี้ ticker ทำงานตลอด) */
  holds: number;
};

let layer: Layer | null = null;
let loading: Promise<Layer | null> | null = null;
let failed = false;

function canvasTex(PIXI: Pixi, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): Texture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  return PIXI.Texture.from(c);
}
function softTex(PIXI: Pixi, size: number, stops: [number, string][]): Texture {
  return canvasTex(PIXI, size, size, (g) => {
    const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    for (const [o, col] of stops) gr.addColorStop(o, col);
    g.fillStyle = gr;
    g.fillRect(0, 0, size, size);
  });
}
function rectTex(PIXI: Pixi, w: number, h: number, soft = false): Texture {
  return canvasTex(PIXI, w, h, (g) => {
    if (soft) {
      const gr = g.createLinearGradient(0, 0, w, 0);
      gr.addColorStop(0, 'rgba(255,255,255,0)');
      gr.addColorStop(0.7, 'rgba(255,255,255,1)');
      gr.addColorStop(1, 'rgba(255,255,255,0.2)');
      g.fillStyle = gr;
    } else g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
  });
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
function mix(c1: number, c2: number, t: number): number {
  const r = lerp((c1 >> 16) & 255, (c2 >> 16) & 255, t);
  const g = lerp((c1 >> 8) & 255, (c2 >> 8) & 255, t);
  const b = lerp(c1 & 255, c2 & 255, t);
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
}
function ramp(stops: number[], t: number): number {
  const x = Math.max(0, Math.min(0.9999, t)) * (stops.length - 1);
  const i = Math.floor(x);
  return mix(stops[i]!, stops[i + 1]!, x - i);
}

/**
 * สูตรระเบิดต่อธาตุ (จำนวน = ที่คุณภาพสูง · ต่ำ = ×0.5)
 * blob = ก้อนแสงหลัก · spark = ถ่าน/ผง (grav < 0 = ลอยขึ้น) · debris = เศษเล็ก · streak = เส้นแหลม · smoke = วงควัน/ละออง (smokeAdd = เรืองแสง)
 * stain = รอยบนช่อง (null = ไม่มี) · dust = วงฝุ่นแนบพื้น
 */
type Recipe = {
  flash: [number, number];
  ring: number;
  blob: { n: number; ramp: number[]; up: number };
  spark: { n: number; ramp: number[]; grav: number } | null;
  debris: { n: number; tint: number; cells: boolean };
  streak: { n: number; tint: number };
  smoke: { n: number; tint: number; add: boolean } | null;
  stain: { tint: number; alpha: number; fire?: boolean } | null;
  dust: number;
};
/** สูตรของไฟ (ธาตุอื่นใช้ BUILD ด้านล่าง: ท่าเฉพาะธาตุ) */
const RECIPE: Record<'fire', Recipe> = {
  // ไฟ: แบบที่อนุมัติแล้ว (ลูกไฟ ถ่านลุกตก เศษดำพุ่งไกล เส้นแหลม วงควัน รอยไหม้)
  fire: {
    flash: [0xfff2d0, 0xff5a10],
    ring: 0xff6a1a,
    blob: { n: 260, ramp: [0xfff6c0, 0xffc040, 0xff7a18, 0xd8300c, 0x3a0e06], up: 120 },
    spark: { n: 160, ramp: [0xffffe0, 0xffd060, 0xff8020, 0x802008], grav: 900 },
    debris: { n: 220, tint: 0x140a06, cells: true },
    streak: { n: 40, tint: 0xffe0a0 },
    smoke: { n: 46, tint: 0x2a1a14, add: false },
    stain: { tint: 0xffffff, alpha: 0.85, fire: true },
    dust: 0x8a6a50,
  },
};

/** เริ่มโหลด (เรียกตอนฉากเริ่ม ให้ทันจังหวะระเบิด) · คืน null = ใช้ไม่ได้ */
export function preloadPixiFx(): Promise<Layer | null> {
  if (layer) return Promise.resolve(layer);
  if (failed) return Promise.resolve(null);
  loading ??= (async () => {
    try {
      const PIXI = await import('pixi.js');
      const host = document.createElement('div');
      host.className = 'pointer-events-none fixed inset-0 z-[43]';
      portalRoot().appendChild(host);
      const app = new PIXI.Application();
      // อัตราพิกเซลจริง (มือถือ: หน้าเว็บถูกย่อทั้งหน้า · DPR ตรง ๆ = วาดเกินจอ) · newgen/Stage.ts
      await app.init({ resizeTo: host, backgroundAlpha: 0, antialias: true, resolution: effectivePixelRatio(host), autoDensity: true, preference: 'webgl' });
      app.canvas.style.pointerEvents = 'none';
      host.appendChild(app.canvas);
      const root = new PIXI.Container();
      app.stage.addChild(root);
      const under = new PIXI.Container();
      const pc = () => new PIXI.ParticleContainer({ dynamicProperties: { position: true, vertex: true, rotation: true, color: true } });
      const smoke = pc();
      const smokeAdd = pc();
      smokeAdd.blendMode = 'add';
      const debris = pc();
      const add = pc();
      add.blendMode = 'add';
      const over = new PIXI.Container();
      root.addChild(under, smoke, smokeAdd, debris, add, over);
      const tex = {
        soft: softTex(PIXI, 128, [[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,0.6)'], [1, 'rgba(255,255,255,0)']]),
        smoke: softTex(PIXI, 128, [[0, 'rgba(255,255,255,0.55)'], [0.6, 'rgba(255,255,255,0.25)'], [1, 'rgba(255,255,255,0)']]),
        chunk: rectTex(PIXI, 8, 6),
        streak: rectTex(PIXI, 64, 6, true),
        ring: softTex(PIXI, 256, [[0, 'rgba(255,255,255,0)'], [0.55, 'rgba(255,255,255,0)'], [0.75, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]),
        scorch: softTex(PIXI, 256, [[0, 'rgba(20,8,4,0.95)'], [0.55, 'rgba(40,16,6,0.6)'], [1, 'rgba(0,0,0,0)']]),
        // รอยบนช่องสีกลาง (ย้อมตามธาตุด้วย tint)
        stain: softTex(PIXI, 256, [[0, 'rgba(255,255,255,1)'], [0.55, 'rgba(255,255,255,0.6)'], [1, 'rgba(255,255,255,0)']]),
        // ใบไม้: ทรงหยดเรียว + เส้นกลางใบ (ย้อมสีด้วย tint)
        leaf: canvasTex(PIXI, 48, 24, (g) => {
          g.fillStyle = '#ffffff';
          g.beginPath();
          g.moveTo(2, 12);
          g.quadraticCurveTo(22, -4, 46, 12);
          g.quadraticCurveTo(22, 28, 2, 12);
          g.fill();
          g.strokeStyle = 'rgba(120,120,120,0.7)';
          g.lineWidth = 1.5;
          g.beginPath();
          g.moveTo(4, 12);
          g.lineTo(44, 12);
          g.stroke();
        }),
        // ขนนก: ก้านกลาง + ขนนุ่มสองข้าง
        feather: canvasTex(PIXI, 64, 24, (g) => {
          const gr = g.createLinearGradient(0, 0, 64, 0);
          gr.addColorStop(0, 'rgba(255,255,255,0.15)');
          gr.addColorStop(0.5, 'rgba(255,255,255,0.95)');
          gr.addColorStop(1, 'rgba(255,255,255,0.55)');
          g.fillStyle = gr;
          g.beginPath();
          g.moveTo(2, 12);
          g.bezierCurveTo(18, 1, 46, 1, 62, 12);
          g.bezierCurveTo(46, 23, 18, 23, 2, 12);
          g.fill();
          g.strokeStyle = 'rgba(255,255,255,1)';
          g.lineWidth = 1.2;
          g.beginPath();
          g.moveTo(0, 12);
          g.lineTo(62, 12);
          g.stroke();
        }),
      };
      // เศษกระจก/ผลึกสามเหลี่ยม: ขอบสว่าง ด้านในจางกว่า
      (tex as Layer['tex']).tri = canvasTex(PIXI, 32, 32, (g) => {
        g.beginPath();
        g.moveTo(16, 1);
        g.lineTo(31, 30);
        g.lineTo(2, 24);
        g.closePath();
        g.fillStyle = 'rgba(255,255,255,0.55)';
        g.fill();
        g.strokeStyle = 'rgba(255,255,255,1)';
        g.lineWidth = 2;
        g.stroke();
      });
      // ลำแสง: สว่างกลางแนวนอน จางขอบ · จางลงด้านบน
      (tex as Layer['tex']).beam = canvasTex(PIXI, 64, 256, (g) => {
        const gx = g.createLinearGradient(0, 0, 64, 0);
        gx.addColorStop(0, 'rgba(255,255,255,0)');
        gx.addColorStop(0.5, 'rgba(255,255,255,1)');
        gx.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gx;
        g.fillRect(0, 0, 64, 256);
        g.globalCompositeOperation = 'destination-in';
        const gy = g.createLinearGradient(0, 0, 0, 256);
        gy.addColorStop(0, 'rgba(0,0,0,0)');
        gy.addColorStop(0.7, 'rgba(0,0,0,0.85)');
        gy.addColorStop(1, 'rgba(0,0,0,1)');
        g.fillStyle = gy;
        g.fillRect(0, 0, 64, 256);
      });
      const backHost = document.createElement('div');
      backHost.className = 'pointer-events-none fixed inset-0 z-[41]';
      portalRoot().appendChild(backHost);
      const back = new PIXI.Application();
      await back.init({ resizeTo: backHost, backgroundAlpha: 0, antialias: true, resolution: effectivePixelRatio(backHost), autoDensity: true, preference: 'webgl', autoStart: false });
      back.canvas.style.pointerEvents = 'none';
      backHost.appendChild(back.canvas);
      back.ticker.stop();
      const L: Layer = { PIXI, app, root, under, smoke, smokeAdd, debris, add, over, tex: tex as Layer['tex'], parts: [], bursts: [], customs: [], back, holds: 0 };
      app.ticker.add((tk) => {
        update(L, tk.deltaMS * fxRate());
        back.render();
      });
      app.ticker.stop();
      // context หลุด (เบราว์เซอร์ตัดเมื่อ WebGL เยอะเกิน) = ซ่อนแผ่นขาว + เลิกใช้ Pixi รอบนี้ (ฉากกลับไปวาดแบบเดิม)
      const drop = () => {
        failed = true;
        if (layer === L) layer = null;
      };
      for (const cv of [app.canvas, back.canvas]) {
        guardContextLoss(cv, undefined, false);
        cv.addEventListener('webglcontextlost', drop);
      }
      layer = L;
      return L;
    } catch {
      failed = true;
      return null;
    }
  })();
  return loading;
}

/** พร้อมวาดทันทีไหม (ยังโหลดอยู่ = ไม่พร้อม → ใช้ภาพแบบเดิม) */
export const pixiFxReady = (): boolean => !!layer;

function spawn(L: Layer, layerC: ParticleContainer, tex: Texture, kind: number, x: number, y: number, vx: number, vy: number, life: number, s0: number, s1: number, tint: number, drag: number, grav: number, rot = 0, vr = 0, extra?: Partial<P>) {
  const p = new L.PIXI.Particle({ texture: tex, x, y, anchorX: 0.5, anchorY: 0.5, scaleX: s0, scaleY: s0, tint, alpha: kind === 8 || kind === 9 ? 0 : 1, rotation: rot });
  layerC.addParticle(p);
  L.parts.push({ p, layer: layerC, vx, vy, vr, age: 0, life, kind, s0, s1, drag, grav, ...extra });
}

// ---------------------------------------------------------------- ระเบิดเฉพาะธาตุ (เจ้าของโปรเจกต์อนุมัติแนวคิด 2026-12-16: แต่ละธาตุท่าไม่ซ้ำกัน ไม่ใช่ลูกไฟเปลี่ยนสี)
type Builder = (L: Layer, x: number, y: number, w: number, h: number, q: number, holdMs: number) => void;
const RND = (a: number, b: number) => a + Math.random() * (b - a);
/** แสงวาบสั้น ๆ ตรงจุดระเบิด (ทุกธาตุ · เล็กกว่าไฟ) */
function quickFlash(L: Layer, x: number, y: number, w: number, tint: number, ms: number, size: number): Sprite {
  const f = new L.PIXI.Sprite(L.tex.soft);
  f.anchor.set(0.5);
  f.blendMode = 'add';
  f.position.set(x, y);
  f.tint = tint;
  f.width = f.height = w * size;
  L.over.addChild(f);
  f.alpha = 1;
  (f as Sprite & { ms?: number }).ms = ms;
  return f;
}
const fadeFlash = (f: Sprite, bt: number, ms: number, grow: number, w: number, size: number) => {
  const u = Math.min(1, bt / ms);
  f.alpha = 1 - u;
  f.width = f.height = w * size * (1 + grow * u);
};

const BUILD: Record<Exclude<PixiBurstKind, 'fire'>, Builder> = {
  // น้ำ: มงกุฎน้ำพุ่งขึ้นเป็นวง → หยดน้ำโค้งร่วง · วงคลื่นซ้อนหลายวงแผ่บนพื้นช่อง · ละอองต่ำ ๆ · รอยเปียก
  water(L, x, y, w, h, q, holdMs) {
    const k = w / 220;
    const kd = Math.max(k, 0.6);
    const n = (c: number) => Math.max(1, Math.round(c * q));
    const { tex } = L;
    // มงกุฎ: หยดน้ำออกจากขอบวงรอบการ์ด พุ่งขึ้นเป็นม่านแล้วโค้งร่วง
    const nc = n(90);
    for (let i = 0; i < nc; i++) {
      const a = (i / nc) * Math.PI * 2 + RND(-0.05, 0.05);
      const ox = Math.cos(a) * w * 0.45;
      const oy = Math.sin(a) * w * 0.18;
      spawn(L, L.add, tex.soft, 7, x + ox, y + oy, Math.cos(a) * RND(120, 320) * k, -RND(900, 1500) * k, RND(900, 1300), RND(0.1, 0.18) * kd, RND(0.06, 0.1) * kd, mix(0xffffff, 0x8fd0ff, RND(0.2, 0.7)), 0.5, 2600 * k);
    }
    // กระเซ็นข้าง (ต่ำ ไกล)
    for (let i = 0; i < n(70); i++) {
      const a = Math.random() * Math.PI * 2;
      spawn(L, L.add, tex.soft, 7, x, y, Math.cos(a) * RND(500, 1100) * k, -RND(150, 500) * k, RND(600, 1000), RND(0.08, 0.13) * kd, 0.05 * kd, mix(0xffffff, 0x6cc0ff, RND(0.3, 0.9)), 0.9, 2400 * k);
    }
    // ละอองต่ำ ๆ ลอยฟุ้งรอบช่อง
    for (let i = 0; i < n(14); i++) {
      const a = Math.random() * Math.PI * 2;
      spawn(L, L.smoke, tex.smoke, 5, x + Math.cos(a) * w * 0.55, y + Math.sin(a) * w * 0.25, Math.cos(a) * RND(80, 200) * k, -RND(10, 40) * k, RND(1100, 1600), RND(0.4, 0.6) * k, RND(1, 1.5) * k, 0x9fc8ee, 1.4, -10 * k, RND(0, 6), RND(-0.4, 0.4));
    }
    const flash = quickFlash(L, x, y, w, 0xe6f6ff, 220, 2.2);
    const stain = new L.PIXI.Sprite(tex.stain);
    stain.anchor.set(0.5);
    stain.tint = 0x0a1a34;
    stain.position.set(x, y);
    stain.width = w * 1.7;
    stain.height = h * 1.1;
    L.under.addChild(stain);
    const g = new L.PIXI.Graphics();
    L.under.addChild(g);
    L.customs.push({
      age: 0,
      step(bt) {
        fadeFlash(flash, bt, 220, 0.6, w, 2.2);
        // วงคลื่น 4 วง เว้นจังหวะ แผ่ออกบนพื้นช่องแล้วจาง
        g.clear();
        for (let i = 0; i < 4; i++) {
          const t = bt - i * 140;
          if (t < 0 || t > 1100) continue;
          const u = t / 1100;
          const r = w * (0.45 + 1.6 * (1 - (1 - u) * (1 - u)));
          g.ellipse(x, y, r, r * 0.55).stroke({ width: Math.max(1.5, 4 * kd * (1 - u)), color: i % 2 ? 0xffffff : 0x9ad8ff, alpha: 0.75 * (1 - u) });
        }
        const fadeAt = holdMs - 400;
        stain.alpha = bt < fadeAt ? 0.5 : Math.max(0, 0.5 * (1 - (bt - fadeAt) / 400));
        return bt > Math.max(holdMs, 1600);
      },
      destroy() {
        flash.destroy();
        stain.destroy();
        g.destroy();
      },
    });
  },

  // ลม: ทอร์นาโด (เส้นลมโค้งหมุนเกลียวพุ่งขึ้น กรวยกว้างขึ้นตามความสูง) ดูดใบไม้กับเศษการ์ดขึ้นไป · คลื่นลมวงรีแนบพื้น
  wind(L, x, y, w, h, q, holdMs) {
    const k = w / 220;
    const kd = Math.max(k, 0.6);
    const n = (c: number) => Math.max(1, Math.round(c * q));
    const { tex } = L;
    const H = Math.max(w, h);
    // เส้นลม: หมุนเร็ว ยกขึ้น วงกว้างขึ้น (กรวย)
    for (let i = 0; i < n(130); i++) {
      const th = Math.random() * Math.PI * 2;
      spawn(L, L.add, tex.streak, 8, x, y, 0, 0, RND(800, 1300), RND(1.3, 2.2) * kd, RND(1.8, 2.8) * kd, mix(0xffffff, 0x9ff5c4, RND(0, 0.6)), 0, 0, 0, 0, {
        cx: x,
        cy: y + RND(-0.1, 0.3) * H,
        th,
        r: H * RND(0.18, 0.35),
        base: H * RND(0.9, 1.6),
        spin: 8 + RND(0, 4),
        rise: RND(600, 1000) * k,
        ell: 0.32,
        tangent: true,
      });
    }
    // ใบไม้ + เศษการ์ด ถูกดูดหมุนขึ้นไปด้วย
    for (let i = 0; i < n(46); i++) {
      const th = Math.random() * Math.PI * 2;
      spawn(L, L.debris, tex.leaf, 8, x, y, 0, 0, RND(1100, 1700), RND(0.35, 0.6) * kd, RND(0.25, 0.4) * kd, mix(0x2f9a52, 0xb8f07a, Math.random()), 0, 0, th, RND(-8, 8), {
        cx: x,
        cy: y,
        th,
        r: H * RND(0.15, 0.3),
        base: H * RND(0.7, 1.3),
        spin: 7 + RND(0, 3),
        rise: RND(300, 600) * k,
        ell: 0.32,
        tex: 'leaf',
      });
    }
    for (let i = 0; i < n(30); i++) {
      const th = Math.random() * Math.PI * 2;
      spawn(L, L.debris, tex.chunk, 8, x, y, 0, 0, RND(900, 1400), RND(1.2, 2.4) * kd, RND(0.6, 1.2) * kd, 0x2a3a30, 0, 0, th, RND(-10, 10), { cx: x, cy: y, th, r: H * 0.2, base: H * RND(0.6, 1), spin: 8, rise: RND(350, 650) * k, ell: 0.32 });
    }
    const flash = quickFlash(L, x, y, w, 0xeafff2, 200, 1.6);
    const g = new L.PIXI.Graphics();
    L.under.addChild(g);
    L.customs.push({
      age: 0,
      step(bt) {
        fadeFlash(flash, bt, 200, 0.4, w, 1.6);
        // คลื่นลมราบกับพื้น 2 วง (เร็ว) + เส้นลมโค้งสั้น ๆ รอบฐาน
        g.clear();
        for (let i = 0; i < 2; i++) {
          const t = bt - i * 120;
          if (t < 0 || t > 600) continue;
          const u = t / 600;
          const r = H * (0.4 + 1.8 * (1 - (1 - u) * (1 - u)));
          g.ellipse(x, y + H * 0.15, r, r * 0.28).stroke({ width: Math.max(1.5, 3 * kd * (1 - u)), color: 0xdcffe8, alpha: 0.6 * (1 - u) });
        }
        return bt > Math.max(1300, holdMs * 0.6);
      },
      destroy() {
        flash.destroy();
        g.destroy();
      },
    });
  },

  // ความมืด: ยุบเข้าก่อน (อนุภาครอบ ๆ ถูกดูดเข้าแกนดำขอบม่วง) → ระเบิดออกเป็นวงแหวน + สะเก็ดม่วงแดง + เศษดำ + ควันดำลอยขึ้นเป็นสาย (ไม่มีหนวดเงา: เจ้าของโปรเจกต์ไม่เอา 2026-12-16) · รอยมืด
  dark(L, x, y, w, h, q, holdMs) {
    const k = w / 220;
    const kd = Math.max(k, 0.6);
    const n = (c: number) => Math.max(1, Math.round(c * q));
    const { tex } = L;
    const H = Math.max(w, h);
    const IMPL = 230;
    // ดูดเข้า
    for (let i = 0; i < n(110); i++) {
      const a = Math.random() * Math.PI * 2;
      const r = H * RND(0.9, 2.1);
      const sx = x + Math.cos(a) * r;
      const sy = y + Math.sin(a) * r * 0.75;
      spawn(L, L.add, tex.streak, 10, sx, sy, 0, 0, IMPL * RND(0.8, 1), RND(0.6, 1) * kd, RND(0.3, 0.5) * kd, mix(0xffffff, 0xc060ff, RND(0.3, 0.9)), 0, 0, 0, 0, { sx, sy, cx: x, cy: y });
    }
    const core = new L.PIXI.Sprite(tex.soft);
    core.anchor.set(0.5);
    core.tint = 0x000000;
    core.position.set(x, y);
    L.over.addChild(core);
    const rim = new L.PIXI.Sprite(tex.ring);
    rim.anchor.set(0.5);
    rim.blendMode = 'add';
    rim.tint = 0xb050ff;
    rim.position.set(x, y);
    L.over.addChild(rim);
    const stain = new L.PIXI.Sprite(tex.stain);
    stain.anchor.set(0.5);
    stain.tint = 0x14061f;
    stain.position.set(x, y);
    stain.width = w * 1.9;
    stain.height = h * 1.2;
    stain.alpha = 0;
    L.under.addChild(stain);
    let exploded = false;
    L.customs.push({
      age: 0,
      step(bt) {
        // แกนดำโตขึ้นระหว่างดูด แล้วหดหายหลังระเบิด
        const cu = bt < IMPL ? bt / IMPL : Math.max(0, 1 - (bt - IMPL) / 380);
        core.width = core.height = w * (0.4 + 1.1 * cu);
        core.alpha = 0.95 * cu;
        rim.width = rim.height = w * (0.55 + 1.2 * cu) * (bt < IMPL ? 1 : 1 + (bt - IMPL) / 160);
        rim.alpha = bt < IMPL ? 0.5 + 0.5 * cu : Math.max(0, 1 - (bt - IMPL) / 520);
        if (!exploded && bt >= IMPL) {
          exploded = true;
          // ระเบิดออก: สะเก็ดม่วงแดง + เศษดำ + ควันดำลอยขึ้นเป็นสาย
          for (let i = 0; i < n(110); i++) {
            const a = Math.random() * Math.PI * 2;
            spawn(L, L.add, tex.soft, 3, x, y, Math.cos(a) * RND(400, 1200) * k, Math.sin(a) * RND(400, 1200) * k, RND(500, 1000), RND(0.06, 0.12) * kd, 0.02 * kd, 0xff70e0, 2.4, 0, 0, 0, { ramp: [0xffe0ff, 0xff70e0, 0xc030c0, 0x400840] });
          }
          for (let i = 0; i < n(120); i++) {
            const a = Math.random() * Math.PI * 2;
            spawn(L, L.debris, tex.chunk, 2, x, y, Math.cos(a) * RND(300, 1000) * k, Math.sin(a) * RND(300, 1000) * k - 200 * k, RND(900, 1600), RND(0.5, 1.3) * kd, RND(0.4, 1) * kd, 0x0a0410, 1, 900 * k, RND(0, 6), RND(-12, 12));
          }
          for (let i = 0; i < n(40); i++) {
            spawn(L, L.smoke, tex.smoke, 5, x + RND(-w / 2, w / 2), y + RND(-h / 3, h / 3), RND(-40, 40) * k, -RND(80, 220) * k, RND(1500, 2300), RND(0.5, 0.8) * k, RND(1.6, 2.6) * k, 0x16081f, 1, -60 * k, RND(0, 6), RND(-0.5, 0.5));
          }
        }
        const fadeAt = holdMs - 400;
        stain.alpha = bt < IMPL ? 0 : bt < fadeAt ? 0.7 : Math.max(0, 0.7 * (1 - (bt - fadeAt) / 400));
        return bt > Math.max(holdMs, IMPL + 900);
      },
      destroy() {
        core.destroy();
        rim.destroy();
        stain.destroy();
      },
    });
  },

  // แสง: การ์ดแตกเป็นเศษกระจกสามเหลี่ยมหมุนกระจาย วาวแสงที่ขอบ · แสงแฉกดาว (lens flare) · เส้นแสงสีรุ้งพุ่งออก · ไม่มีควัน/เศษดำ
  light(L, x, y, w, h, q) {
    const k = w / 220;
    const kd = Math.max(k, 0.6);
    const n = (c: number) => Math.max(1, Math.round(c * q));
    const { tex } = L;
    for (let i = 0; i < n(80); i++) {
      const sx = RND(-w / 2, w / 2);
      const sy = RND(-h / 2, h / 2);
      const a = Math.atan2(sy, sx) + RND(-0.5, 0.5);
      const sp = RND(250, 950) * k;
      spawn(L, L.add, tex.tri, 12, x + sx, y + sy, Math.cos(a) * sp, Math.sin(a) * sp - 150 * k, RND(900, 1500), RND(0.35, 0.9) * kd, RND(0.25, 0.6) * kd, 0xffffff, 1.6, 700 * k, RND(0, 6), RND(-9, 9), { th: RND(0, 6) });
    }
    const HUES = [0xff7a9a, 0xffd060, 0x80ffa8, 0x70d0ff, 0xb890ff];
    for (let i = 0; i < n(30); i++) {
      const a = (i / n(30)) * Math.PI * 2 + RND(-0.08, 0.08);
      spawn(L, L.add, tex.streak, 6, x, y, Math.cos(a) * RND(900, 1600) * k, Math.sin(a) * RND(900, 1600) * k, RND(300, 520), RND(1.6, 2.8) * kd, 0.3 * kd, mix(0xffffff, HUES[i % 5]!, 0.6), 3, 0, a);
    }
    for (let i = 0; i < n(70); i++) {
      const a = Math.random() * Math.PI * 2;
      spawn(L, L.add, tex.soft, 3, x, y, Math.cos(a) * RND(200, 700) * k, Math.sin(a) * RND(200, 700) * k, RND(600, 1200), RND(0.04, 0.08) * kd, 0.01, mix(0xffffff, HUES[i % 5]!, 0.45), 2.2, 0);
    }
    const flash = quickFlash(L, x, y, w, 0xffffff, 320, 2.6);
    // แสงแฉก: ยาวแนวนอน · สั้นแนวตั้ง · ทแยงจาง
    const flare = [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4].map((rot, i) => {
      const sp = new L.PIXI.Sprite(tex.streak);
      sp.anchor.set(0.5);
      sp.blendMode = 'add';
      sp.position.set(x, y);
      sp.rotation = rot;
      sp.tint = i < 2 ? 0xffffff : 0xfff0c0;
      L.over.addChild(sp);
      // ข้อตกลง element-fx: ห้ามเลนส์แฟลร์ยาวพาดจอ · ของทุกอย่างอยู่รอบตัวการ์ด (ไม่เกิน ~2.2 เท่า)
      return { sp, len: [2.2, 1.6, 1.2, 1.2][i]! };
    });
    const halo = new L.PIXI.Sprite(tex.ring);
    halo.anchor.set(0.5);
    halo.blendMode = 'add';
    halo.tint = 0xfff4d0;
    halo.position.set(x, y);
    L.over.addChild(halo);
    L.customs.push({
      age: 0,
      step(bt) {
        fadeFlash(flash, bt, 320, 0.5, w, 2.6);
        const u = Math.min(1, bt / 650);
        for (const f of flare) {
          f.sp.width = w * f.len * (0.6 + 0.6 * Math.sqrt(u));
          f.sp.height = Math.max(3, w * 0.09 * (1 - u * 0.6));
          f.sp.alpha = (1 - u) * (1 - u);
          f.sp.rotation += 0.0006 * bt;
        }
        halo.width = halo.height = w * (1 + 3 * u);
        halo.alpha = Math.max(0, 1 - bt / 500);
        return bt > 700;
      },
      destroy() {
        flash.destroy();
        for (const f of flare) f.sp.destroy();
        halo.destroy();
      },
    });
  },

  // ศักดิ์สิทธิ์: ไม่ระเบิด = ชำระล้าง: การ์ดสลายเป็นผงทองหมุนเกลียวขึ้นเป็นเสาแสง · วงรัศมีทองแผ่ช้า ๆ · ขนนกร่วงนุ่ม ๆ · รอยแสงทองจาง
  divine(L, x, y, w, h, q, holdMs) {
    const k = w / 220;
    const kd = Math.max(k, 0.6);
    const n = (c: number) => Math.max(1, Math.round(c * q));
    const { tex } = L;
    const H = Math.max(w, h);
    for (let i = 0; i < n(170); i++) {
      const th = Math.random() * Math.PI * 2;
      spawn(L, L.add, tex.soft, 8, x, y, 0, 0, RND(1100, 2000), RND(0.05, 0.11) * kd, RND(0.02, 0.05) * kd, mix(0xffffff, 0xffcc50, RND(0.2, 0.9)), 0, 0, 0, 0, {
        cx: x + RND(-w / 3, w / 3),
        cy: y + RND(-h / 3, h / 3),
        th,
        r: w * RND(0.05, 0.35),
        base: w * RND(0.25, 0.55),
        spin: (Math.random() < 0.5 ? -1 : 1) * RND(2.5, 4.5),
        rise: RND(260, 560) * k,
        ell: 0.35,
      });
    }
    for (let i = 0; i < n(26); i++) {
      const a = Math.random() * Math.PI * 2;
      spawn(L, L.smokeAdd, tex.feather, 9, x, y - H * 0.2, Math.cos(a) * RND(200, 500) * k, Math.sin(a) * RND(200, 500) * k - 250 * k, RND(1500, 2200), RND(0.5, 0.8) * kd, RND(0.45, 0.7) * kd, mix(0xffffff, 0xffe6a0, RND(0, 0.6)), 2.4, 110 * k, a, RND(-2, 2), { th: RND(0, 6) });
    }
    const flash = quickFlash(L, x, y, w, 0xfff3d0, 420, 2);
    const beam = new L.PIXI.Sprite(tex.beam);
    beam.anchor.set(0.5, 1);
    beam.blendMode = 'add';
    beam.tint = 0xffd77a;
    beam.position.set(x, y + h * 0.4);
    L.over.addChild(beam);
    const halos = [0, 260].map(() => {
      const s = new L.PIXI.Sprite(tex.ring);
      s.anchor.set(0.5);
      s.blendMode = 'add';
      s.tint = 0xffd878;
      s.position.set(x, y);
      L.over.addChild(s);
      return s;
    });
    const glow = new L.PIXI.Sprite(tex.stain);
    glow.anchor.set(0.5);
    glow.blendMode = 'add';
    glow.tint = 0x6a4a10;
    glow.position.set(x, y);
    glow.width = w * 1.8;
    glow.height = h * 1.1;
    L.under.addChild(glow);
    L.customs.push({
      age: 0,
      step(bt) {
        fadeFlash(flash, bt, 420, 0.3, w, 2);
        // เสาแสง: ขึ้นเร็ว ค้าง แล้วหรี่ลงและบางลง
        const bu = Math.min(1, bt / 1400);
        beam.width = w * (1.1 - 0.6 * bu);
        // ข้อตกลง element-fx: เสาแสงสูงไม่เกิน ~2.2 เท่าการ์ด (ไม่มีของระดับทั้งจอ)
        beam.height = h * 2.2;
        beam.alpha = bt < 150 ? bt / 150 : Math.max(0, 1 - (bt - 150) / 1250) * 0.9;
        halos.forEach((s, i) => {
          const t = Math.max(0, bt - i * 260);
          const u = Math.min(1, t / 1500);
          s.width = s.height = w * (1 + 3 * (1 - (1 - u) * (1 - u)));
          s.alpha = t <= 0 ? 0 : 0.7 * (1 - u);
        });
        const fadeAt = holdMs - 400;
        glow.alpha = bt < fadeAt ? 0.6 : Math.max(0, 0.6 * (1 - (bt - fadeAt) / 400));
        return bt > Math.max(holdMs, 1600);
      },
      destroy() {
        flash.destroy();
        beam.destroy();
        for (const s of halos) s.destroy();
        glow.destroy();
      },
    });
  },
};

/**
 * ระเบิด Big ธาตุ ที่ตำแหน่งการ์ด (px ของหน้าเว็บ · กลางการ์ด) · w/h = ขนาดการ์ด (ตั้งตรง) · q = คุณภาพ (gfx: 1 / 0.5)
 * scorchMs = รอยบนช่องค้างนานเท่าไร (ตามเวลาที่เหลือของฉาก) · คืน false = ยังไม่พร้อม (ให้วาดแบบเดิม)
 */
export function pixiBurst(kind: PixiBurstKind, x: number, y: number, w: number, h: number, q: number, scorchMs: number): boolean {
  const L = layer;
  if (!L) return false;
  if (kind !== 'fire') {
    BUILD[kind](L, x, y, w, h, q, Math.max(900, scorchMs));
    L.app.ticker.start();
    return true;
  }
  const rc = RECIPE[kind];
  // ค่าในสูตรออกแบบที่การ์ดกว้าง 220 px: ย่อ/ขยายความเร็ว ขนาด ตามการ์ดจริง
  const k = w / 220;
  // เศษ/เส้นแหลม/หยดน้ำชิ้นเล็ก: ไม่ย่อตามการ์ดเต็มที่ (การ์ดบนกระดานกว้าง ~70 px = k 0.3 → เหลือ 1–2 px มองไม่เห็น)
  const kd = Math.max(k, 0.6);
  const R = (a: number, b: number) => a + Math.random() * (b - a);
  const n = (c: number) => Math.max(1, Math.round(c * q));
  const { tex } = L;
  // ก้อนแสง/เปลวหลัก
  for (let i = 0; i < n(rc.blob.n); i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = R(80, 620) * k;
    spawn(L, L.add, tex.soft, 1, x + R(-w / 3, w / 3), y + R(-h / 3, h / 3), Math.cos(a) * sp, Math.sin(a) * sp - rc.blob.up * k, R(500, 1100), R(0.25, 0.6) * k, R(0.9, 1.8) * k, rc.blob.ramp[0]!, 2.6, -rc.blob.up * k, 0, 0, { ramp: rc.blob.ramp });
  }
  // ถ่าน/ผง/สะเก็ด
  if (rc.spark) {
    const sk = rc.spark;
    for (let i = 0; i < n(sk.n); i++) {
      // ลอยขึ้น (grav < 0) = ออกรอบทิศ เอนขึ้น · ตก = พุ่งขึ้นครึ่งบนแล้วร่วง
      const a = sk.grav < 0 ? Math.random() * Math.PI * 2 : sk.grav === 0 ? Math.random() * Math.PI * 2 : R(-Math.PI, 0) + R(-0.4, 0.4);
      const sp = R(250, 900) * k * (sk.grav < 0 ? 0.55 : 1);
      spawn(L, L.add, tex.soft, 3, x + R(-w / 2.5, w / 2.5), y + R(-h / 2.5, h / 2.5), Math.cos(a) * sp, Math.sin(a) * sp, R(900, 1800), R(0.05, 0.11) * kd, 0.02 * kd, sk.ramp[0]!, sk.grav === 0 ? 2.2 : 0.9, sk.grav * k, 0, 0, { ramp: sk.ramp });
    }
  }
  // เศษเล็กจำนวนมากพุ่งขึ้นไกล
  for (let i = 0; i < n(rc.debris.n); i++) {
    const a = R(-Math.PI * 0.95, -Math.PI * 0.05);
    const sp = R(300, 1300) * k;
    spawn(L, L.debris, tex.chunk, 2, x + R(-w / 2, w / 2), y + R(-h / 2, h / 2), Math.cos(a) * sp, Math.sin(a) * sp, R(1000, 2000), R(0.4, 1.3) * kd, R(0.4, 1.3) * kd, rc.debris.tint, 0.6, 1500 * k, R(0, 6), R(-14, 14));
  }
  // เส้นแหลม (ยืดตามทิศ)
  for (let i = 0; i < n(rc.streak.n); i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = R(700, 1500) * k;
    spawn(L, L.add, tex.streak, 6, x, y, Math.cos(a) * sp, Math.sin(a) * sp, R(260, 480), R(1.2, 2.4) * kd, 0.2 * kd, rc.streak.tint, 3.5, 0, a);
  }
  // วงควัน / ละออง
  if (rc.smoke) {
    const sm = rc.smoke;
    const ns = n(sm.n);
    for (let i = 0; i < ns; i++) {
      const a = (i / ns) * Math.PI * 2 + R(-0.1, 0.1);
      const sp = R(120, 260) * k;
      spawn(L, sm.add ? L.smokeAdd : L.smoke, tex.smoke, 5, x + Math.cos(a) * 40 * k, y + Math.sin(a) * 30 * k, Math.cos(a) * sp, Math.sin(a) * sp * 0.7 - 30 * k, R(1400, 2200), R(0.8, 1.2) * k, R(2.2, 3.4) * k, sm.tint, 1.6, -40 * k, R(0, 6), R(-0.6, 0.6));
    }
  }
  // เศษช่องการ์ด ~12 ชิ้น (ตาราง 3×4)
  if (rc.debris.cells)
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 3; c++) {
        const mx = (c - 1) * (w / 3);
        const my = (r - 1.5) * (h / 4);
        const a = Math.atan2(my, mx) + R(-0.3, 0.3);
        const sp = R(350, 800) * k;
        spawn(L, L.debris, tex.chunk, 4, x + mx, y + my, Math.cos(a) * sp, Math.sin(a) * sp - 300 * k, R(900, 1400), R(3, 5) * kd, R(1, 2) * kd, mix(rc.debris.tint, 0x2a120a, 0.5), 1.2, 1400 * k, R(0, 6), R(-10, 10));
      }
  // แสงบาน / วงแสง / วงฝุ่น / รอยบนช่อง
  const S = L.PIXI.Sprite;
  let scorch: Sprite | null = null;
  if (rc.stain) {
    scorch = new S(rc.stain.fire ? tex.scorch : tex.stain);
    scorch.anchor.set(0.5);
    scorch.tint = rc.stain.tint;
    scorch.position.set(x, y + 10 * k);
    scorch.width = w * 1.9;
    scorch.height = h * 1.15;
    scorch.alpha = rc.stain.alpha;
    L.under.addChild(scorch);
  }
  const dust = new L.PIXI.Graphics();
  L.under.addChild(dust);
  const flash = new S(tex.soft);
  flash.anchor.set(0.5);
  flash.blendMode = 'add';
  flash.position.set(x, y);
  const ring = new S(tex.ring);
  ring.anchor.set(0.5);
  ring.blendMode = 'add';
  ring.position.set(x, y);
  ring.tint = rc.ring;
  L.over.addChild(flash, ring);
  L.bursts.push({ x, y, w, h, age: 0, flash, ring, dust, scorch, scorchMs: Math.max(900, scorchMs), rc });
  L.app.ticker.start();
  return true;
}

/** เดิม (Big ไฟ) · คงไว้ให้ผู้เรียกเก่า */
export const pixiFireBurst = (x: number, y: number, w: number, h: number, q: number, scorchMs: number) => pixiBurst('fire', x, y, w, h, q, scorchMs);

function update(L: Layer, dt: number) {
  const s = dt / 1000;
  for (let i = L.customs.length - 1; i >= 0; i--) {
    const c = L.customs[i]!;
    c.age += dt;
    if (c.step(c.age, s)) {
      c.destroy();
      L.customs.splice(i, 1);
    }
  }
  for (let i = L.bursts.length - 1; i >= 0; i--) {
    const b = L.bursts[i]!;
    b.age += dt;
    const bt = b.age;
    const k = b.w / 220;
    // แสงบาน: กลางสว่าง ขอบสีธาตุ
    b.flash.alpha = Math.max(0, 1 - bt / 380);
    b.flash.scale.set((2 + bt / 60) * k);
    b.flash.tint = mix(b.rc.flash[0], b.rc.flash[1], Math.min(1, bt / 300));
    b.ring.alpha = Math.max(0, 1 - bt / 520);
    b.ring.scale.set((1 + bt / 90) * k);
    // วงฝุ่น
    b.dust.clear();
    const rr = (60 + bt * 0.55) * k;
    if (bt < 900) b.dust.ellipse(b.x, b.y + b.h * 0.35, rr * 1.6, rr * 0.35).stroke({ width: 10 * k, color: b.rc.dust, alpha: Math.max(0, 0.45 * (1 - bt / 900)) });
    // รอยบนช่องค้างจนฉากจบ แล้วจาง
    if (b.scorch && b.rc.stain) {
      const a0 = b.rc.stain.alpha;
      const fadeAt = b.scorchMs - 400;
      b.scorch.alpha = bt < fadeAt ? Math.max(a0 * 0.4, a0 - bt / 4000) : Math.max(0, a0 * 0.4 * (1 - (bt - fadeAt) / 400));
    }
    if (bt > Math.max(b.scorchMs, 900)) {
      b.flash.destroy();
      b.ring.destroy();
      b.dust.destroy();
      b.scorch?.destroy();
      L.bursts.splice(i, 1);
    }
  }
  for (let i = L.parts.length - 1; i >= 0; i--) {
    const q = L.parts[i]!;
    q.age += dt;
    const u = q.age / q.life;
    if (u >= 1) {
      q.layer.removeParticle(q.p);
      L.parts[i] = L.parts[L.parts.length - 1]!;
      L.parts.pop();
      continue;
    }
    const sc = lerp(q.s0, q.s1, u);
    if (q.kind === 8) {
      // วงโคจรเกลียวขึ้น (ใบไม้ · เส้นลมทอร์นาโด · ผงทอง): หมุนรอบจุด รัศมีกว้างขึ้นเรื่อย ๆ + ลอยขึ้น
      q.th! += q.spin! * s;
      const rad = q.r! + (q.base! - q.r!) * Math.min(1, u * 1.6);
      q.cy! -= q.rise! * s;
      const ell = q.ell ?? 0.45;
      q.p.x = q.cx! + Math.cos(q.th!) * rad;
      q.p.y = q.cy! + Math.sin(q.th!) * rad * ell;
      if (q.tangent) {
        // หันตามทิศที่หมุน (เส้นลม) · ด้านหลังของวง = จางกว่า
        q.p.rotation = Math.atan2(Math.cos(q.th!) * ell * Math.sign(q.spin!), -Math.sin(q.th!) * Math.sign(q.spin!));
        q.p.scaleX = sc;
        q.p.scaleY = sc * 0.5;
        const back = Math.sin(q.th!) < 0 ? 0.45 : 1;
        q.p.alpha = back * (u < 0.1 ? u / 0.1 : u > 0.65 ? (1 - u) / 0.35 : 1);
      } else {
        q.p.rotation += q.vr * s;
        q.p.scaleX = sc;
        q.p.scaleY = q.tex === 'leaf' ? sc * Math.sin(q.age / 90 + q.th!) : sc;
        q.p.alpha = u < 0.08 ? u / 0.08 : u > 0.7 ? (1 - u) / 0.3 : 1;
      }
      continue;
    }
    if (q.kind === 10) {
      // ดูดเข้า (หลุมดำ): จากจุดเริ่มเร่งเข้ากลาง หันหัวเข้ากลาง ยืดยาวขึ้นตอนใกล้
      const e = u * u * u;
      q.p.x = q.sx! + (q.cx! - q.sx!) * e;
      q.p.y = q.sy! + (q.cy! - q.sy!) * e;
      q.p.rotation = Math.atan2(q.cy! - q.sy!, q.cx! - q.sx!);
      q.p.scaleX = sc * (1 + 2.5 * e);
      q.p.scaleY = sc * 0.5;
      q.p.alpha = u < 0.2 ? u / 0.2 : 1 - e * 0.6;
      continue;
    }
    const dragK = Math.exp(-q.drag * s);
    q.vx *= dragK;
    q.vy = q.vy * dragK + q.grav * s;
    if (q.kind === 9) {
      // ขนนก: ส่ายซ้ายขวาขณะลอยลง
      q.th! += s * 3;
      q.p.x += (q.vx + Math.sin(q.th!) * 60) * s;
      q.p.y += q.vy * s;
      q.p.rotation = Math.sin(q.th!) * 0.6 + q.vr * u;
      q.p.scaleX = sc;
      q.p.scaleY = sc * (0.6 + 0.4 * Math.abs(Math.cos(q.th!)));
      q.p.alpha = u < 0.1 ? u / 0.1 : u > 0.65 ? (1 - u) / 0.35 : 1;
      continue;
    }
    q.p.x += q.vx * s;
    q.p.y += q.vy * s;
    q.p.rotation += q.vr * s;
    if (q.kind === 12) {
      // เศษผลึก: หมุน + วาวแสงเป็นจังหวะ (สีรุ้งอ่อนตามมุม)
      q.p.scaleX = sc * (0.4 + 0.6 * Math.abs(Math.cos(q.age / 70 + q.th!)));
      q.p.scaleY = sc;
      const glint = 0.55 + 0.45 * Math.sin(q.age / 45 + q.th! * 3);
      q.p.alpha = glint * (u > 0.7 ? (1 - u) / 0.3 : 1);
      q.p.tint = mix(0xffffff, [0xffb0c8, 0xfff0a0, 0xb0ffd0, 0xa8e0ff, 0xd8b8ff][Math.floor(q.age / 90 + q.th! * 5) % 5]!, 0.35 * (1 - glint));
      continue;
    }
    if (q.kind === 6 || q.kind === 7) {
      q.p.rotation = Math.atan2(q.vy, q.vx);
      q.p.scaleX = sc * (q.kind === 6 ? 2.4 : 1.8);
      q.p.scaleY = sc * (q.kind === 6 ? 0.6 : 0.7);
    } else {
      q.p.scaleX = sc;
      q.p.scaleY = sc;
    }
    if (q.kind === 1) {
      q.p.tint = ramp(q.ramp!, u);
      q.p.alpha = u < 0.15 ? u / 0.15 : 1 - (u - 0.15) / 0.85;
    } else if (q.kind === 3) {
      if (q.ramp) q.p.tint = ramp(q.ramp, u);
      q.p.alpha = 1 - u * u;
    } else if (q.kind === 5) q.p.alpha = 0.7 * (1 - u);
    else if (q.kind === 6) q.p.alpha = 1 - u;
    else if (q.kind === 7) q.p.alpha = u > 0.6 ? (1 - u) / 0.4 : 1;
    else q.p.alpha = u > 0.7 ? (1 - u) / 0.3 : 1;
  }
  // ว่าง = หยุดวาด (เคลียร์ภาพค้างเฟรมสุดท้ายก่อน)
  if (L.parts.length === 0 && L.bursts.length === 0 && L.customs.length === 0 && L.holds === 0) {
    L.app.render();
    L.back.render();
    L.app.ticker.stop();
  }
}

/**
 * FX ธาตุตอนโจมตี (ElementFx) วาดผ่าน Pixi: คืนตัวแปลงคำสั่ง canvas 2D สองชั้น (หลังการ์ด z 41 / หน้าการ์ด z 43)
 * dpr = อัตราส่วน px canvas เดิมต่อ px หน้าเว็บ · release() ตอนฉากจบ · ยังไม่พร้อม = null (ใช้ canvas เดิม)
 */
export function pixiCanvasPair(
  backCanvas: HTMLCanvasElement,
  frontCanvas: HTMLCanvasElement,
  dpr: number,
  /** แสงเรือง (bloom): px รัศมีเบลอบนหน้าเว็บ · 0 = ไม่มี (กราฟิกต่ำ) */
  glowPx = 0,
  glowAlpha = 0.7,
): { back: PixiCanvas2D; front: PixiCanvas2D; release: () => void } | null {
  const L = layer;
  if (!L) return null;
  const mk = (stage: Container, cv: HTMLCanvasElement, glowK: number) => {
    const c = new L.PIXI.Container();
    c.scale.set(1 / dpr);
    stage.addChild(c);
    // ชั้นแสงเรือง: ของที่บวกแสงถูกส่งซ้ำมาที่นี่ → เบลอที่ความละเอียดต่ำ (ถูก) แล้วบวกทับของจริง
    let glow: Container | null = null;
    if (glowPx > 0) {
      glow = new L.PIXI.Container();
      glow.scale.set(1 / dpr);
      const blur = new L.PIXI.BlurFilter({ strength: glowPx, quality: 3, resolution: 0.25 });
      blur.blendMode = 'add';
      glow.filters = [blur];
      glow.alpha = glowAlpha * glowK;
      stage.addChild(glow);
    }
    return { c, glow, ctx: new PixiCanvas2D(L.PIXI, c, cv, glow) };
  };
  // ชั้นหน้าการ์ดเรืองเบากว่า (ไม่ให้แสงกลบภาพการ์ดที่กำลังพุ่ง)
  const b = mk(L.back.stage, backCanvas, 1);
  const f = mk(L.app.stage, frontCanvas, 0.4);
  L.holds++;
  L.app.ticker.start();
  let done = false;
  return {
    back: b.ctx,
    front: f.ctx,
    release() {
      if (done) return;
      done = true;
      b.ctx.destroy();
      f.ctx.destroy();
      b.c.destroy();
      f.c.destroy();
      b.glow?.destroy();
      f.glow?.destroy();
      L.holds--;
    },
  };
}

/**
 * ของใช้ร่วมของท่าปิดเกมเฉพาะใบ (finishers.ts): ฟังก์ชันเวลา + ภาพแสงที่วาดไว้ก่อน + props ของฉาก
 * ภาพบน canvas ของทุกฉากต้องเป็นฟังก์ชันของเวลาในแอนิเมชันการ์ด (FINAL BLOW ทำให้ช้าลง = ฉากช้าตามพอดี) · ห้าม shadowBlur บน canvas เต็มจอ
 */
import type { ReactNode } from 'react';
import type { FinisherId } from '../finishers';

export interface FinisherHit {
  x: number;
  y: number;
  anim: Animation;
  /** เวลาในแอนิเมชันที่ถึงเป้า */
  time: number;
  /** ทิศที่แรงมาถึงเป้า (rad) · ท่าฟัน = แนวรอยฟัน ฝั่ง + โดนก่อน */
  dir: number;
  /** จุดที่วางไลฟ์คอร์ (ไม่ใส่ = x, y) */
  at?: Pt;
}

export interface FinisherProps {
  id: FinisherId;
  /** ช่องของการ์ดบนสนาม (กลาง) + ขนาดตั้งตรง */
  cx: number;
  cy: number;
  w: number;
  h: number;
  /** กลางเป้า */
  target: { x: number; y: number };
  delay: number;
  startLying: boolean;
  endLying: boolean;
  /** สีเจ็มทั้งหมดของการโจมตี (hex) + ภาพ */
  gems: { hex: string; img?: string }[];
  /** สีของอิมาจินแต่ละฝั่ง (ไม่มี = ทอง) */
  limbs: { left?: string; right?: string };
  /** จำนวน U Trigger ที่ฮิต (ท่าปิดเกมด้วยเอฟเฟกต์ของแม็กนาไมเซอร์) */
  hits?: number;
  /** แสดงการ์ดบนสนามจนถึงคิว */
  hidden: boolean;
  /** ศรทะลวงดารา: การ์ดที่ศรเจาะก่อนถึงไลฟ์ (ช่องเดิมบนสนาม · ขนาดตั้งตรง · flip = กลับหัว (การ์ดฝั่งตรงข้ามของจอ)) */
  victim?: { cx: number; cy: number; w: number; h: number; lying: boolean; img?: string; flip: boolean; face: ReactNode };
  onStart: (hit: FinisherHit) => void;
  onSwap: () => void;
  onDone: () => void;
  children: ReactNode;
}

export type Pt = [number, number];
export const TAU = Math.PI * 2;
export const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const ease = (v: number) => {
  const x = clamp(v);
  return x * x * (3 - 2 * x);
};
/** 0 → 1 ระหว่าง a → b */
export const seg = (t: number, a: number, b: number) => ease((t - a) / (b - a));
export const lin = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const outCubic = (v: number) => 1 - (1 - clamp(v)) ** 3;
/** เลยเป้าเล็กน้อยแล้วกลับ */
export const outBack = (v: number, s = 1.5) => {
  const x = clamp(v) - 1;
  return 1 + (s + 1) * x * x * x + s * x * x;
};
/** แรงกระตุก: พุ่งขึ้นเร็ว (สูงสุด 1 ที่ peak) แล้วคลาย */
export const kick = (t: number, peak: number) => (t <= 0 ? 0 : (t / peak) * Math.exp(1 - t / peak));
/** เลขสุ่มคงที่ต่อดัชนี (ภาพเดิมทุกเฟรม) */
export const rnd = (i: number, k = 0) => {
  const v = Math.sin(i * 127.1 + k * 311.7 + 17.3) * 43758.5453;
  return v - Math.floor(v);
};

export const sprite = (w: number, h: number, paint: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d')!);
  return c;
};
export const glowSprite = (rgb: string, core = 0.16) =>
  sprite(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(core, `rgba(${rgb},0.85)`);
    r.addColorStop(0.42, `rgba(${rgb},0.24)`);
    r.addColorStop(0.7, `rgba(${rgb},0.06)`);
    r.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
  });
/** เส้นแสงเรียวหัวสว่าง (หัวอยู่ขวา): เรืองนุ่มทั้งแนวขวางและท้าย */
export const streakSprite = (rgb: string) =>
  sprite(256, 64, (g) => {
    const im = g.createImageData(256, 64);
    const [r, gr, b] = rgb.split(',').map(Number) as [number, number, number];
    for (let y = 0; y < 64; y++)
      for (let x = 0; x < 256; x++) {
        const k = x / 255;
        const env = Math.pow(k, 1.6) * ease((1 - k) / 0.07);
        const v = (y - 31.5) / 32;
        const wide = Math.exp(-((v / (0.12 + 0.24 * k)) ** 2)) * (1 - v * v);
        const hot = Math.exp(-((v / (0.03 + 0.07 * k)) ** 2));
        const o = (y * 256 + x) * 4;
        const a = clamp((wide * 0.55 + hot * 0.75) * env);
        const w = clamp(hot * env * 1.2);
        im.data[o] = mix(r, 255, w);
        im.data[o + 1] = mix(gr, 253, w);
        im.data[o + 2] = mix(b, 235, w);
        im.data[o + 3] = a * 255;
      }
    g.putImageData(im, 0, 0);
  });
export const rgbOf = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',');

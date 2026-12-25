/**
 * ท่าปิดเกมของ เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน (REVIVAL): "ศรปิดดาราจักร"
 * สนามมืด การ์ดเหวี่ยงตัวลอยขึ้น → กลุ่มดาวคนยิงธนู → ดาวหมุนเข้าที่เป็นคันธนูพลังงาน → เจ็ม + แสงรอบสนามถูกดูดมาหลอมเป็นศรแสงทอง
 * → ง้างจนสุด กล้องดันเข้า → ปล่อย ศรทะลุวงเวท → ระเบิดแสงทองที่เป้า
 *
 * เจ้าของโปรเจกต์กำหนด (2026-12-25): ศร = พลังงานเรืองแสงสีทอง ห้ามเป็นรูปทึบมีขอบ · ห้ามเคลื่อนไหวแข็ง
 * → ทุกชิ้นวาดด้วยแสงซ้อน (lighter) ไม่มีเส้นขอบ · ท่าการ์ด กล้อง คันธนู มาจากฟังก์ชันเวลาเดียวกัน (pose / cam / pull) ไม่แยกเป็นคีย์เฟรมหยาบ
 *
 * ภาพบน canvas เป็นฟังก์ชันของเวลาในแอนิเมชันการ์ด: FINAL BLOW ทำแอนิเมชันการ์ดช้าลง = ฉากนี้ช้าตามพอดี
 * แสงเรือง = ภาพที่วาดไว้ก่อน / รูปซ้อนหลายชั้น (ห้าม shadowBlur บน canvas เต็มจอ)
 */
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { FINISHER_MS, SAGITTO_MS as M } from '../finishers';
import { flashScale, lightFx, shakeScale } from '../gfx';

export interface FinisherHit {
  x: number;
  y: number;
  anim: Animation;
  /** เวลาในแอนิเมชันที่ศรถึงเป้า */
  time: number;
}

interface Props {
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
  /** แสดงการ์ดบนสนามจนถึงคิว */
  hidden: boolean;
  onStart: (hit: FinisherHit) => void;
  onSwap: () => void;
  onDone: () => void;
  children: ReactNode;
}

type Pt = [number, number];
const TAU = Math.PI * 2;
const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = (v: number) => {
  const x = clamp(v);
  return x * x * (3 - 2 * x);
};
/** 0 → 1 ระหว่าง a → b */
const seg = (t: number, a: number, b: number) => ease((t - a) / (b - a));
const lin = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const outCubic = (v: number) => 1 - (1 - clamp(v)) ** 3;
/** เลยเป้าเล็กน้อยแล้วกลับ */
const outBack = (v: number, s = 1.5) => {
  const x = clamp(v) - 1;
  return 1 + (s + 1) * x * x * x + s * x * x;
};
/** แรงกระตุก: พุ่งขึ้นเร็ว (สูงสุด 1 ที่ peak) แล้วคลาย */
const kick = (t: number, peak: number) => (t <= 0 ? 0 : (t / peak) * Math.exp(1 - t / peak));
/** เลขสุ่มคงที่ต่อดัชนี (ภาพเดิมทุกเฟรม) */
const rnd = (i: number, k = 0) => {
  const v = Math.sin(i * 127.1 + k * 311.7 + 17.3) * 43758.5453;
  return v - Math.floor(v);
};

/** กลุ่มดาวคนยิงธนู (ขวาง, หน้า) หน่วย = ครึ่งความยาวคันธนู · เรียงจากปลายซ้ายไปปลายขวาของคันธนูที่จะกลายเป็น */
const STARS: Pt[] = [
  [-1.02, -0.42],
  [-0.66, -0.12],
  [-0.78, 0.34],
  [-0.36, 0.56],
  [-0.14, 0.2],
  [0.06, 0.74],
  [0.36, 0.46],
  [0.3, -0.06],
  [0.62, -0.36],
  [0.92, 0.08],
  [1.06, -0.46],
];
/** เส้นเสริมของกลุ่มดาว (หายไปตอนกลายเป็นคันธนู) */
const EXTRA: Pt[] = [
  [1, 4],
  [4, 7],
  [6, 9],
  [2, 4],
];

const sprite = (w: number, h: number, paint: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d')!);
  return c;
};
const glowSprite = (rgb: string, core = 0.16) =>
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
/** ดาวแฉก: แฉกจางหายที่ปลาย (ขยายใหญ่ได้ไม่เห็นขอบภาพ) */
const starSprite = () =>
  sprite(320, 320, (g) => {
    g.globalCompositeOperation = 'lighter';
    g.drawImage(glowSprite('255,214,120'), 80, 80, 160, 160);
    g.translate(160, 160);
    for (const [a, len, w] of [
      [0, 158, 5],
      [Math.PI / 2, 158, 5],
      [Math.PI / 4, 62, 4],
      [-Math.PI / 4, 62, 4],
    ] as const) {
      g.save();
      g.rotate(a);
      const f = g.createLinearGradient(-len, 0, len, 0);
      f.addColorStop(0, 'rgba(255,200,90,0)');
      f.addColorStop(0.3, 'rgba(255,224,150,0.55)');
      f.addColorStop(0.5, 'rgba(255,255,255,1)');
      f.addColorStop(0.7, 'rgba(255,224,150,0.55)');
      f.addColorStop(1, 'rgba(255,200,90,0)');
      g.fillStyle = f;
      g.beginPath();
      g.moveTo(-len, 0);
      g.quadraticCurveTo(0, -w, len, 0);
      g.quadraticCurveTo(0, w, -len, 0);
      g.fill();
      g.restore();
    }
  });
/** เส้นแสงเรียวหัวสว่าง (หัวอยู่ขวา): เรืองนุ่มทั้งแนวขวางและท้าย */
const streakSprite = (rgb: string) =>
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
/** หัวศรพลังงาน: ใบแสงขอบคม ใจกลางขาวร้อน ขอบฟุ้งออกเป็นทอง (ปลายอยู่ขวาที่ x = HW-30) · ไม่มีเส้นขอบ */
const HW = 420;
const HH = 280;
const headSprite = () =>
  sprite(HW, HH, (g) => {
    const im = g.createImageData(HW, HH);
    const tip = HW - 30;
    // แสง = ผลรวมของใบ (เรียวไปปลาย) + ปีกคู่กวาดไปหลัง
    const wing: Pt[] = [];
    for (let i = 0; i <= 26; i++) {
      const k = i / 26;
      wing.push([mix(tip - 118, 40, k), 18 + 92 * Math.pow(k, 1.25)]);
    }
    for (let y = 0; y < HH; y++)
      for (let x = 0; x < HW; x++) {
        const v = Math.abs(y - HH / 2 + 0.5);
        // ใบ: กว้างสุดที่ 70% นับจากปลาย
        const q = (tip - x) / 200;
        const half = q <= 0 ? 0 : q < 0.68 ? 40 * Math.pow(q / 0.68, 0.8) : 40 * (1 - ease((q - 0.68) / 0.62)) + 3;
        const d = v - half;
        const inside = q > 0 && q < 1.5 ? 1 : 0;
        const fade = q > 1 ? Math.exp(-(q - 1) * 3) : 1;
        const beyond = q <= 0 ? Math.hypot(tip - x, v) : Math.max(0, d);
        let e = (d < 0 ? 0.42 : 0.62 * Math.exp(-beyond / 7) + 0.22 * Math.exp(-beyond / 34)) * fade;
        if (inside && d < 0) e += (0.02 + 0.55 * Math.exp(d / 4)) * fade;
        e += 1.1 * Math.exp(-((v / 5) ** 2)) * (q > 0 ? 1 : Math.exp(q * 40)) * Math.exp(-Math.max(0, q - 0.4) * 0.7);
        let best = 1e9;
        let bk = 0;
        for (let i = 0; i < wing.length; i++) {
          const dd = (x - wing[i]![0]) ** 2 + (v - wing[i]![1]) ** 2;
          if (dd < best) {
            best = dd;
            bk = i / 26;
          }
        }
        const wd = Math.sqrt(best);
        const wt = 1 - bk;
        e += (0.95 * Math.exp(-((wd / (3 + 9 * wt)) ** 2)) + 0.2 * Math.exp(-wd / 14)) * Math.pow(wt, 0.7) * ease(bk / 0.12 + 0.3);
        // ขอบภาพจางเป็นศูนย์
        e *= ease(x / 60) * ease((HW - x) / 26) * ease((HH / 2 - v) / 30);
        const o = (y * HW + x) * 4;
        const hot = clamp((e - 0.55) / 0.75);
        im.data[o] = 255;
        im.data[o + 1] = mix(mix(120, 196, clamp(e * 2)), 253, hot);
        im.data[o + 2] = mix(mix(16, 56, clamp(e * 2)), 232, hot);
        im.data[o + 3] = clamp(e) * 255;
      }
    g.putImageData(im, 0, 0);
  });
const rgbOf = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',');

export function SagittoFinisher(p: Props) {
  const cardRef = useRef<HTMLDivElement>(null);
  const auraRef = useRef<HTMLDivElement>(null);
  const darkRef = useRef<HTMLDivElement>(null);
  const skyRef = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    const el = cardRef.current!;
    const canvas = front.current!;
    const sky = skyRef.current!;
    const low = lightFx();
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    const boardW = darkRef.current!.clientWidth || W;
    const { target } = p;
    const END = FINISHER_MS.sagitto.end;

    // ---- ที่ยืนยิง: กลางสนามฝั่งผู้โจมตี หันหัวไปหาเป้า ----
    const down = target.y > p.cy ? 1 : -1;
    const S = { x: mix(p.cx, boardW / 2, 0.8), y: H / 2 - down * H * 0.25 };
    const dist = Math.hypot(target.x - S.x, target.y - S.y) || 1;
    const u = { x: (target.x - S.x) / dist, y: (target.y - S.y) / dist };
    const n = { x: -u.y, y: u.x };
    const ang = Math.atan2(u.y, u.x);
    const scale = Math.min(1.9, (H * 0.27) / p.h);
    const aim = (Math.atan2(-down * u.x, Math.abs(u.y)) * 180) / Math.PI;
    const L = Math.min(boardW * 0.27, H * 0.36);
    const G = p.h * scale * 0.5 + L * 0.1;

    // ---- ฟังก์ชันเวลาของทั้งฉาก ----
    const rel = (t: number) => t - M.release;
    /** ง้างสาย: ดึงพรวดครึ่งแรก → ฝืนแรงจนสุด · ปล่อย = ดีดเลยแล้วสั่นหาย */
    const pull = (t: number) => {
      const r = rel(t);
      if (r >= 0) return Math.exp(-r / 150) * Math.cos(r / 30);
      return 0.56 * outCubic(lin(t, M.draw + 180, M.draw + 640)) + 0.44 * ease(lin(t, M.draw + 560, M.freeze + 60));
    };
    /** แรงเกร็ง (การ์ด/ศรสั่น) เพิ่มขึ้นตอนใกล้สุด */
    const strain = (t: number) => (rel(t) >= 0 ? 0 : lin(t, M.draw + 500, M.freeze) ** 2 * (1 - 0.75 * seg(t, M.freeze, M.freeze + 120)));
    /** กล้อง: ดันเข้าช้า ๆ ตลอดการง้าง → ปล่อยแล้วกระชากออก */
    const cam = (t: number) => {
      const r = rel(t);
      const push = 0.05 * seg(t, 0, 900) + 0.07 * seg(t, M.draw, M.freeze) + 0.1 * lin(t, M.freeze - 200, M.release);
      if (r < 0) return 1 + push;
      return 1 + 0.22 * Math.exp(-r / 55) - 0.05 * kick(r, 130);
    };
    /** กล้องไถล (px ตามแนวยิง): ยืนต่ำ → ระหว่างง้างเลื่อนขึ้นให้หางศรไม่ตกขอบจอ → ปล่อยแล้วไถลตามศร · ศรถึงเป้า = 0 (ตรงจุดชนพอดี) */
    const pan = (t: number) => {
      const r = rel(t);
      const up = H * 0.11 * seg(t, M.draw + 100, M.freeze);
      return r < 0 ? up : (up * Math.exp(-r / 150) - L * 0.16 * kick(r, 110)) * (1 - seg(t, M.hit - 130, M.hit));
    };

    // ---- การ์ด: ท่าจากฟังก์ชันเดียว ----
    const pose = (t: number) => {
      const r = rel(t);
      const d = pull(t);
      const rise = outBack(lin(t, 0, 880), 1.25);
      const home = seg(t, M.hit + 1000, END);
      const on = rise * (1 - home);
      const swing = Math.sin(lin(t, 0, 880) * Math.PI);
      const float = seg(t, 700, 1100) * (1 - home) * (r < 0 ? 1 - 0.8 * seg(t, M.draw, M.freeze) : seg(r, 300, 900));
      const back = r < 0 ? 0.13 * d : 0.36 * kick(r, 85);
      const jit = strain(t) * 2.2;
      const fwd = -L * back + Math.sin(t / 330) * 7 * float + jit * Math.sin(t * 0.21);
      const lat = L * 0.3 * swing + Math.sin(t / 470) * 6 * float + jit * Math.sin(t * 0.29 + 1);
      const c = mix(1, cam(t), on);
      const f = fwd * on * c + pan(t) * on;
      const l = lat * c * (1 - home);
      const sc = mix(1, scale, on) * c * (1 + 0.05 * (r < 0 ? d : 0) + 0.06 * kick(r, 70));
      // เอนหลังตามแรงดึง → สะบัดไปข้างหน้าตอนปล่อย
      const pitch = (r < 0 ? 24 * d : -34 * kick(r, 70)) + 26 * swing;
      const yaw = -52 * swing + 7 * Math.sin(t / 520) * float - 9 * (r < 0 ? d : 0);
      const lying = 90 * (1 - ease(lin(t, 0, 520))) * (p.startLying ? 1 : 0) + 90 * home * (p.endLying ? 1 : 0);
      const roll = lying + aim * on - 11 * swing + 1.6 * Math.sin(t / 410) * float;
      return `translate(${((S.x - p.cx) * on + n.x * l + u.x * f).toFixed(2)}px,${((S.y - p.cy) * on + n.y * l + u.y * f).toFixed(2)}px) perspective(900px) rotate3d(${n.x},${n.y},0,${pitch.toFixed(2)}deg) rotate3d(${u.x},${u.y},0,${yaw.toFixed(2)}deg) rotate(${roll.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
    };
    const FR = Math.round(END / 20);
    const anim = el.animate(
      Array.from({ length: FR + 1 }, (_, i) => ({ transform: pose((i / FR) * END), opacity: 1 })),
      { duration: END, delay: p.delay, easing: 'linear', fill: p.hidden ? 'forwards' : 'both' },
    );
    p.onStart({ x: target.x, y: target.y, anim, time: p.delay + M.hit });

    // กระดานขยับตามกล้อง (เบากว่าฉากหน้า = มีมิติ) · จบก่อนกระทบ ให้จอสั่นของ FINAL BLOW ทำต่อ
    const main = document.querySelector<HTMLElement>('main');
    const sk = shakeScale();
    let board: Animation | undefined;
    const origin0 = main?.style.transformOrigin ?? '';
    let camOn: ReturnType<typeof setTimeout> | undefined;
    const endCam = () => {
      if (main) main.style.transformOrigin = origin0;
    };
    if (main && sk > 0 && !low) {
      const r = main.getBoundingClientRect();
      camOn = setTimeout(() => {
        main.style.transformOrigin = `${S.x - r.left}px ${S.y - r.top}px`;
        board = main.animate(
          Array.from({ length: 61 }, (_, i) => {
            const t = (i / 60) * M.hit;
            const z = 1 + (cam(t) - 1) * 0.55 * sk * (1 - seg(t, M.hit - 90, M.hit));
            const s = strain(t) * sk;
            return { transform: `translate(${(Math.sin(i * 5.1) * 1.6 * s).toFixed(2)}px,${(Math.cos(i * 4.3) * 1.6 * s).toFixed(2)}px) scale(${z.toFixed(4)})` };
          }),
          { duration: M.hit },
        );
        board.onfinish = board.oncancel = endCam;
      }, p.delay);
    }

    const off = (ms: number) => ms / END;
    const fade = (node: HTMLElement | null, frames: [number, number][]) =>
      node?.animate(
        frames.map(([ms, opacity]) => ({ opacity, offset: off(ms), easing: 'ease-in-out' })),
        { duration: END, delay: p.delay, fill: 'both' },
      );
    const layers = [
      fade(darkRef.current, [[0, 0], [700, 0.84], [M.draw, 0.86], [M.freeze, 0.95], [M.release, 0.96], [M.hit, 0.86], [M.hit + 520, 0.7], [END - 200, 0], [END, 0]]),
      fade(sky, [[0, 0], [900, 1], [M.hit, 0.9], [M.hit + 700, 0.5], [END - 300, 0], [END, 0]]),
      fade(auraRef.current, [[0, 0], [M.rise, 0.4], [M.draw, 0.5], [M.freeze, 1], [M.release + 120, 1], [M.hit + 500, 0.3], [END - 300, 0], [END, 0]]),
    ];

    // ---- ภาพแสงที่วาดไว้ก่อน ----
    const star = starSprite();
    const gold = glowSprite('255,190,60');
    const orange = glowSprite('255,120,24');
    const streak = streakSprite('255,170,40');
    const head = headSprite();
    const sideRgb = { l: rgbOf(p.limbs.left ?? '#fbbf24'), r: rgbOf(p.limbs.right ?? '#fbbf24') };
    const sideGlow = { l: glowSprite(sideRgb.l), r: glowSprite(sideRgb.r) };
    const gemGlow = p.gems.map((g) => glowSprite(rgbOf(g.hex)));
    const gemImg = p.gems.map((g) => {
      if (!g.img) return null;
      const im = new Image();
      im.src = g.img;
      return im;
    });
    sky.width = W;
    sky.height = H;
    {
      const c = sky.getContext('2d')!;
      c.beginPath();
      c.rect(0, 0, boardW, H);
      c.clip();
      const count = low ? 70 : 260;
      for (let i = 0; i < count; i++) {
        const big = i % 16 === 0;
        const s = big ? 18 + rnd(i, 3) * 16 : 3 + rnd(i, 4) * 6;
        c.globalAlpha = 0.25 + rnd(i, 5) * 0.65;
        c.drawImage(big ? star : gold, rnd(i, 1) * boardW - s / 2, rnd(i, 2) * H - s / 2, s, s);
      }
    }

    // ---- ฉากหน้า ----
    const res = low ? 0.6 : Math.min(window.devicePixelRatio || 1, Math.sqrt(2_600_000 / Math.max(1, W * H)), 1.5);
    canvas.width = Math.round(W * res);
    canvas.height = Math.round(H * res);
    const c = canvas.getContext('2d')!;
    const pt = (lat: number, fwd: number): Pt => [S.x + n.x * lat + u.x * fwd, S.y + n.y * lat + u.y * fwd];
    const blob = (img: CanvasImageSource, x: number, y: number, size: number, a: number) => {
      if (a <= 0.004 || size <= 0) return;
      c.globalAlpha = Math.min(1, a);
      c.drawImage(img, x - size / 2, y - size / 2, size, size);
    };
    /** เส้นแสงเรียว: หัวที่ (x, y) หันตามมุม a */
    const dart = (x: number, y: number, a: number, len: number, thick: number, al: number) => {
      if (al <= 0.004 || len <= 1) return;
      c.save();
      c.globalAlpha = Math.min(1, al);
      c.translate(x, y);
      c.rotate(a);
      c.drawImage(streak, -len, -thick / 2, len, thick);
      c.restore();
    };
    /** ใบแสงตามเส้นกลาง: ซ้อนหลายชั้น กว้างจาง → แคบสว่าง (ไม่มีขอบ) */
    const blade = (mid: Pt[], width: (k: number) => number, rgb: string, al: number, soft = 1) => {
      if (al <= 0.004 || mid.length < 2) return;
      const N = mid.length - 1;
      const nor = mid.map((_, i): Pt => {
        const a = mid[Math.max(0, i - 1)]!;
        const b = mid[Math.min(N, i + 1)]!;
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
      });
      for (const [m, col, o] of [
        [4.2 * soft, `rgb(${rgb})`, 0.06],
        [2.9 * soft, `rgb(${rgb})`, 0.09],
        [1.9, `rgb(${rgb})`, 0.17],
        [1.15, '#ffc84a', 0.4],
        [0.62, '#ffe9a8', 0.6],
        [0.26, '#fffdf2', 1],
      ] as const) {
        c.globalAlpha = Math.min(1, al * o);
        c.fillStyle = col;
        c.beginPath();
        for (let i = 0; i <= N; i++) {
          const w = width(i / N) * m;
          const x = mid[i]![0] + nor[i]![0] * w;
          const y = mid[i]![1] + nor[i]![1] * w;
          if (i) c.lineTo(x, y);
          else c.moveTo(x, y);
        }
        for (let i = N; i >= 0; i--) {
          const w = width(i / N) * m;
          c.lineTo(mid[i]![0] - nor[i]![0] * w, mid[i]![1] - nor[i]![1] * w);
        }
        c.closePath();
        c.fill();
      }
    };
    /** เส้นพลังงานบาง (หลายชั้น) */
    const wire = (pts: Pt[], w: number, al: number, rgb = '255,180,50') => {
      if (al <= 0.004 || pts.length < 2) return;
      c.lineJoin = 'round';
      c.lineCap = 'round';
      c.beginPath();
      pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      for (const [m, s, o] of [
        [7, `rgb(${rgb})`, 0.1],
        [3.4, `rgb(${rgb})`, 0.24],
        [1, '#fff6d8', 0.95],
      ] as const) {
        c.globalAlpha = Math.min(1, al * o);
        c.strokeStyle = s;
        c.lineWidth = w * m;
        c.stroke();
      }
    };
    /** วงเวทขวางทางยิง (วงรีแบนตามแนวยิง) */
    const ring = (fwd: number, r: number, al: number, spin: number, w = 2) => {
      if (al <= 0.004 || r <= 0) return;
      const [x, y] = pt(0, fwd);
      c.save();
      c.translate(x, y);
      c.rotate(ang);
      c.scale(0.26, 1);
      for (const [m, s, o] of [
        [7, '#ff9a1f', 0.12],
        [3, '#ffc84a', 0.3],
        [1, '#fff6d8', 0.9],
      ] as const) {
        c.globalAlpha = Math.min(1, al * o);
        c.strokeStyle = s;
        c.lineWidth = w * m;
        for (let i = 0; i < 3; i++) {
          c.beginPath();
          c.arc(0, 0, r, spin + (i * TAU) / 3, spin + (i * TAU) / 3 + 1.75);
          c.stroke();
        }
        c.lineWidth = w * m * 0.6;
        c.beginPath();
        c.arc(0, 0, r * 0.8, 0, TAU);
        c.stroke();
      }
      c.restore();
    };

    /** เส้นกลางคันธนู: s = -1 (ปลายซ้าย) → 1, d = ง้าง, o = กางออก (0 = หุบไปข้างหลัง) */
    const bow = (s: number, d: number, o = 1): Pt => {
      const a = Math.abs(s);
      return [
        L * s * (1 - 0.15 * d * a) * mix(0.35, 1, o),
        G - L * 0.55 * Math.pow(a, 1.8) * (1 + 0.42 * d) + L * 0.2 * ease((a - 0.74) / 0.26) - L * 0.05 * Math.exp(-((s / 0.12) ** 2)) - L * 0.75 * (1 - o) * a,
      ];
    };
    const nGem = Math.max(1, Math.min(6, p.gems.length));
    const arrowScale = 1 + (nGem - 1) * 0.08;
    const arrowLen = L * 1.05 * arrowScale;
    const nockOf = (d: number, o: number) => bow(1, d, o)[1] - L * 0.46 * d;

    const gemsIn = p.gems.slice(0, 12);
    const absorbAt = gemsIn.map((_, i) => M.draw + 420 + (i / Math.max(1, gemsIn.length)) * 560);
    const SUCK = low ? 24 : 90;
    const DUST = low ? 36 : 130;
    const SPIKE = low ? 14 : 30;
    /** หัวศรบนทางบิน */
    const from = nockOf(1, 1) + arrowLen;
    const FLY = M.hit - M.release;
    const flight = (t: number) => Math.pow(lin(t, M.release, M.hit), 1.35);

    /** ศรพลังงาน: หัวที่ระยะ headF ยาว len · build = หลอมถึงไหน */
    const energyArrow = (headF: number, len: number, build: number, al: number, ft: number, power: number, flying: number) => {
      const tipF = headF - len * (1 - build);
      const body = len * build;
      const tailF = tipF - body;
      const [hx, hy] = pt(0, tipF);
      const sc = arrowScale * (0.92 + 0.08 * Math.sin(ft / 60)) * (1 + power * 0.25);
      // แสงฟุ้งตลอดลำ
      for (let i = 0; i < 6; i++) {
        const [x, y] = pt(0, mix(tailF, tipF, (i + 0.6) / 6));
        blob(orange, x, y, L * 0.34 * sc, 0.13 * al * build);
      }
      // แกนกลาง
      dart(hx, hy, ang, body * 1.02, 64 * sc, al * 0.9);
      // ลำแสงทึบเท่ากันตลอดก้าน (เห็นเป็นศรแม้อยู่บนการ์ด)
      blade([pt(0, tailF), pt(0, mix(tailF, tipF, 0.35)), pt(0, mix(tailF, tipF, 0.7)), pt(0, tipF - len * 0.08 * build)], (k) => (4.2 + 1.8 * k) * sc, '255,150,30', al * build);
      // เกลียวพลังงานสามเส้นพันรอบแกน ไหลไปทางหัว
      const N = low ? 16 : 34;
      for (let s = 0; s < 3; s++) {
        const pts: Pt[] = [];
        for (let i = 0; i <= N; i++) {
          const k = i / N;
          const amp = (5 + 13 * Math.sin(k * Math.PI)) * sc * (1 + power * 0.7) * (1 - 0.55 * flying);
          pts.push(pt(Math.sin(k * 10 - ft / 75 + (s * TAU) / 3) * amp, mix(tailF, tipF - len * 0.1 * build, k)));
        }
        wire(pts, 1.1, al * build * (0.45 + 0.25 * Math.sin(ft / 90 + s * 2)));
      }
      // ขนหาง = เปลวแสงพลิ้ว
      for (const side of [-1, 1]) {
        for (let j = 0; j < 3; j++) {
          const root = tailF + body * (0.06 + j * 0.085);
          const wave = Math.sin(ft / 130 + j * 1.4 + side) * 0.18;
          const reach = L * (0.15 - j * 0.022) * sc * (1 - 0.45 * flying);
          const mid: Pt[] = [];
          for (let i = 0; i <= 9; i++) {
            const k = i / 9;
            mid.push(pt(side * reach * Math.pow(k, 1.25) * (1 + wave * k), root + L * 0.1 - L * (0.24 + 0.14 * flying) * k));
          }
          blade(mid, (k) => 4.6 * sc * Math.sin(Math.PI * Math.min(1, 0.18 + k * 0.82)), '255,140,30', al * build * 0.7);
        }
      }
      // หัว
      const hk = ease((build - 0.62) / 0.38);
      if (hk > 0) {
        const w = L * 0.78 * sc * mix(0.6, 1, hk) * (1 + 0.3 * flying);
        const h = L * 0.54 * sc * mix(0.3, 1, hk) * (1 - 0.3 * flying);
        c.save();
        c.globalAlpha = Math.min(1, al * hk);
        c.translate(hx, hy);
        c.rotate(ang);
        c.drawImage(head, (-w * (HW - 30)) / HW, -h / 2, w, h);
        c.restore();
      }
      blob(gold, hx, hy, L * (0.14 + 0.1 * power) * sc, 0.6 * al);
    };

    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const t = Number(anim.currentTime ?? 0) - p.delay;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, canvas.width, canvas.height);
      if (t <= 0 || t >= END) return;
      const z = cam(t);
      const slide = pan(t);
      c.setTransform(res * z, 0, 0, res * z, res * (S.x + u.x * slide - S.x * z), res * (S.y + u.y * slide - S.y * z));
      c.globalCompositeOperation = 'lighter';
      const r = rel(t);
      const h = t - M.hit;
      // เวลาของพลังงาน: ช้าลงมากตอนกลั้นหายใจ (ไม่หยุดสนิท)
      const hold = clamp((t - M.freeze) / (M.release - M.freeze));
      const ft = t < M.freeze ? t : M.freeze + hold * (M.release - M.freeze) * 0.22 + Math.max(0, r);
      const d = pull(t);
      const jx = strain(t) * 1.8 * Math.sin(t * 0.23);
      const open = outBack(lin(t, M.bow + 60, M.draw + 60), 1.9);
      const gone = seg(t, M.hit + 420, M.hit + 900);
      const bowA = seg(t, M.draw - 380, M.draw - 40) * (1 - gone);
      let pulse = 0;
      for (const a of absorbAt) pulse += t > a ? Math.exp(-(t - a) / 130) : 0;
      pulse = Math.min(1.2, pulse) + 0.8 * strain(t);

      // ---- กลุ่มดาว: ดาวหมุนวนเข้าที่บนคันธนู ----
      const pos = STARS.map(([x, y], i): Pt => {
        const k = lin(t, M.bow + Math.abs(i - 5) * 26, M.draw - 120 + Math.abs(i - 5) * 26);
        const m = outBack(k, 1.1);
        const b = bow(-1 + i * 0.2, d, open);
        const curl = Math.sin(k * Math.PI) * L * 0.28 * (i < 5 ? -1 : 1);
        const drift = Math.sin(t / 600 + i) * 6 * (1 - k);
        return pt(mix(x * L, b[0], m) + curl + drift, mix(y * L * 0.92, b[1], m) - curl * 0.5 * (i < 5 ? -1 : 1));
      });
      const lineA = 1 - seg(t, M.bow + 120, M.draw - 60);
      const link = (a: Pt, b: Pt, k: number, al: number) => {
        if (k <= 0 || al <= 0.01) return;
        const e: Pt = [mix(a[0], b[0], k), mix(a[1], b[1], k)];
        wire([a, e], 1.3, al);
        if (k < 1) dart(e[0], e[1], Math.atan2(b[1] - a[1], b[0] - a[0]), 90, 22, al);
        else {
          const q = (t / 520 + a[0] * 0.01) % 1;
          blob(gold, mix(a[0], b[0], q), mix(a[1], b[1], q), 22, al * Math.sin(q * Math.PI));
        }
      };
      for (let i = 0; i < 10; i++) link(pos[i]!, pos[i + 1]!, outCubic(lin(t, M.lines + i * 42, M.lines + i * 42 + 190)), lineA);
      EXTRA.forEach(([a, b], i) => link(pos[a]!, pos[b]!, outCubic(lin(t, M.lines + 160 + i * 60, M.lines + 360 + i * 60)), lineA * 0.8));

      // ---- วงเวทเรียงตามทางยิง: ก่อตัวระหว่างง้าง · ศรทะลุ = แตกออก ----
      [0.3, 0.52, 0.74].forEach((k, i) => {
        const born = seg(t, 2420 + i * 170, 2760 + i * 170);
        const pass = M.release + FLY * Math.pow(lin(dist * k, from, dist), 1 / 1.35);
        const q = lin(t, pass, pass + 380);
        ring(dist * k, L * (0.4 - i * 0.07) * outBack(born) * (1 + 1.5 * outCubic(q)), born * (0.75 + 0.25 * Math.sin(ft / 90 + i)) * (1 - q) ** 1.6, ft / (420 - i * 60) * (i % 2 ? -1 : 1), 1.6 + 5 * q * (1 - q));
      });

      // ---- คันธนูพลังงาน ----
      if (bowA > 0) {
        for (const side of [-1, 1] as const) {
          const rgb = side < 0 ? sideRgb.l : sideRgb.r;
          const spr = side < 0 ? sideGlow.l : sideGlow.r;
          const N = low ? 14 : 28;
          const mid = Array.from({ length: N + 1 }, (_, i): Pt => pt(...bow((side * i) / N, d, open)));
          for (let i = 1; i <= 5; i++) {
            const g = mid[Math.round((i / 5) * N)]!;
            blob(spr, g[0], g[1], L * 0.5, bowA * (0.16 + 0.12 * d + 0.1 * pulse));
          }
          // ปีกเปลวแสง: แผ่นกว้างลู่ตามลำไปทางปลาย ซ้อนกันแบบปีกมังกร (ห้ามเป็นเส้นบางเรียงถี่ = ดูเป็นขนตา)
          for (let j = 0; j < 3; j++) {
            const k0 = 0.1 + j * 0.2;
            const span = 0.52 - j * 0.07;
            const lift = L * (0.3 - j * 0.055) * open * (1 + 0.3 * d + 0.12 * pulse - 0.75 * kick(r, 90)) * (1 + 0.07 * Math.sin(ft / 240 - j));
            const plume: Pt[] = [];
            for (let i = 0; i <= 12; i++) {
              const q = i / 12;
              const b = bow(side * Math.min(1, k0 + span * q), d, open);
              // ยกตัวออกจากลำแล้วเชิดปลาย
              const up = lift * Math.pow(q, 1.5);
              plume.push(pt(b[0] + side * up * 0.34, b[1] + up + Math.sin(ft / 150 + q * 5 + j) * 3 * q));
            }
            blade(plume, (q) => (13 - j * 2.4) * Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + q * 0.9)), 0.8) * (1 - 0.55 * q), rgb, bowA * 0.42, 1.2);
          }
          blade(mid, (q) => (1.6 + 5.4 * Math.pow(1 - q, 0.6) + 2.4 * Math.exp(-(((q - 0.46) / 0.16) ** 2))) * (1 + 0.18 * pulse), rgb, bowA, 1.3);
          // เส้นพลังงานเลื้อยรอบลำ
          for (let s = 0; s < 2; s++)
            wire(
              mid.map(([x, y], i): Pt => {
                const q = i / N;
                const w = Math.sin(q * 13 - ft / 110 + s * Math.PI) * (4 + 9 * Math.sin(q * Math.PI));
                return [x + u.x * w, y + u.y * w];
              }),
              0.9,
              bowA * 0.5,
              rgb,
            );
        }
        // สายแสง + คลื่นสั่นหลังปล่อย
        const a = bow(-1, d, open);
        const b = bow(1, d, open);
        const nf = nockOf(d, open);
        const buzz = r > 0 ? Math.exp(-r / 260) * 16 : 0;
        const str: Pt[] = [];
        for (let i = 0; i <= 24; i++) {
          const q = i / 24;
          const m = q < 0.5 ? q * 2 : 2 - q * 2;
          str.push(pt(mix(a[0], b[0], q) + (m === 1 ? jx : 0), mix(a[1], nf, m) + Math.sin(q * Math.PI * 5) * Math.sin(t / 9) * buzz));
        }
        wire(str, 1.2 + 0.6 * d, bowA * open);
        const g = pt(...bow(0, d, open));
        blob(gold, g[0], g[1], L * (0.24 + 0.2 * pulse), 0.6 * bowA);
      }
      pos.forEach(([x, y], i) => {
        const pop = outBack(lin(t, 300 + i * 40, 600 + i * 40), 2.4);
        const flash = kick(t - (300 + i * 40), 130) * (t < 1500 ? 1 : 0);
        const tw = 0.82 + 0.18 * Math.sin(ft / 150 + i * 2.1);
        blob(star, x, y, (mix(62, 30, seg(t, M.bow, M.draw)) + flash * 70) * Math.max(0, pop) * tw, clamp(pop) * (1 - gone));
      });

      // ---- พลังรอบสนามถูกดูดเข้าศร ----
      const build = seg(t, M.draw + 260, 2700);
      const nockF = nockOf(d, open);
      const tipF = nockF + arrowLen;
      if (t > M.draw && r < 0) {
        for (let i = 0; i < SUCK; i++) {
          const born = mix(M.draw, M.freeze - 260, rnd(i, 1));
          const q = lin(ft, born, born + 420 + rnd(i, 2) * 260);
          if (q <= 0 || q >= 1) continue;
          const a0 = rnd(i, 3) * TAU;
          const R = L * (0.9 + rnd(i, 4) * 1.3);
          const goal = mix(nockF, tipF, 0.15 + 0.7 * rnd(i, 5));
          const at = (k: number): Pt => {
            const rr = R * (1 - k * k * k);
            const aa = a0 + 1.5 * k * k;
            return pt(Math.cos(aa) * rr, goal + Math.sin(aa) * rr);
          };
          const now = at(q);
          const prev = at(Math.max(0, q - 0.03));
          const sp = Math.hypot(now[0] - prev[0], now[1] - prev[1]);
          dart(now[0], now[1], Math.atan2(now[1] - prev[1], now[0] - prev[0]), 16 + sp * 5, 10 + 6 * rnd(i, 6), Math.min(1, q * 4) * 0.8);
        }
      }
      // ---- เจ็ม: โคจรแล้วเหวี่ยงเข้าไปหลอมในศร ----
      gemsIn.forEach((_, i) => {
        const born = M.draw - 320 + i * 45;
        const inAt = absorbAt[i]!;
        if (t < born || t > inAt) return;
        const at = (tt: number): Pt => {
          const k = lin(tt, inAt - 460, inAt);
          const k3 = k * k * k;
          const a0 = (i / gemsIn.length) * TAU + (tt - born) / 300 + k * k * 3.2;
          const R = L * 0.66 * outBack(lin(tt, born, born + 380)) * (1 - k3);
          return pt(Math.cos(a0) * R, mix(L * 0.05, mix(nockF, tipF, 0.5), k3) + Math.sin(a0) * R * 0.62);
        };
        for (let j = low ? 6 : 14; j > 0; j--) {
          const [x, y] = at(Math.max(born, t - j * 13));
          blob(gemGlow[i]!, x, y, 60 * (1 - j / 16), 0.32 * (1 - j / 16));
        }
        const [x, y] = at(t);
        const k = lin(t, inAt - 460, inAt);
        blob(gemGlow[i]!, x, y, 110, 0.75);
        const im = gemImg[i];
        if (im?.complete && im.naturalWidth) {
          c.globalCompositeOperation = 'source-over';
          blob(im, x, y, 46 * (1 - k * 0.55), 1 - k * k);
          c.globalCompositeOperation = 'lighter';
        }
      });

      // ---- ศร ----
      if (build > 0 && h < 640) {
        const f = flight(t);
        const flying = r >= 0 ? Math.min(1, r / 60) : 0;
        const headF = r >= 0 ? mix(from, dist, f) : tipF;
        const len = r >= 0 ? Math.max(arrowLen, Math.min(dist * 0.62, arrowLen * (1 + 1.1 * flying))) : arrowLen;
        const a = build > 0.02 ? clamp(build * 3) * (1 - seg(h, 380, 620)) : 0;
        c.save();
        c.translate(n.x * jx, n.y * jx);
        energyArrow(headF, len, r >= 0 ? 1 : build, a, ft, Math.min(1, pulse * 0.6) + flying * 0.3, flying);
        c.restore();
        // กลั้นหายใจ: ประกายปลายศรบานช้า ๆ + เส้นเล็ง
        const hk = seg(t, M.freeze - 40, M.freeze + 140) * (1 - seg(t, M.release, M.release + 70));
        if (hk > 0) {
          const [hx, hy] = pt(0, headF);
          const g = Math.sin(clamp(hold * 1.05) * Math.PI);
          blob(star, hx, hy, L * (0.3 + 0.95 * g), hk);
          const e = pt(0, mix(headF, dist, outCubic(hold * 1.6)));
          wire([[hx, hy], e], 0.6, 0.55 * hk);
          blob(star, target.x, target.y, 150 * g, hk);
        }
      }

      // ---- ปล่อย: คลื่นกระแทก + ทางแสงเกลียว + ละอองดาว ----
      if (r >= 0) {
        const f = flight(t);
        const g = pt(0, G);
        const q = lin(r, 0, 460);
        blob(gold, g[0], g[1], L * (0.8 + 1.7 * outCubic(q)), 0.95 * (1 - q) ** 2.2);
        ring(G, L * (0.2 + 1.15 * outCubic(q)), (1 - q) ** 1.8, r / 200, 3);
        for (let i = 0; i < SPIKE; i++) {
          // แสงแตกจากสายไปด้านหลัง/ข้าง
          const a0 = ang + Math.PI + (rnd(i, 11) - 0.5) * 3.6;
          const R = L * (0.25 + rnd(i, 12) * 1.1) * outCubic(q);
          dart(g[0] + Math.cos(a0) * R, g[1] + Math.sin(a0) * R, a0, L * 0.3 * (1 - q), 12, (1 - q) ** 1.5);
        }
        const wakeA = (1 - seg(h, 120, 700)) * Math.min(1, r / 50);
        const N = low ? 26 : 64;
        for (let s = 0; s < 3; s++) {
          const pts: Pt[] = [];
          for (let i = 0; i <= N; i++) {
            const k = (i / N) * f;
            const age = Math.max(0, t - (M.release + FLY * Math.pow(k, 1 / 1.35)));
            const amp = (7 + age * 0.14) * (0.4 + 0.6 * Math.sin(Math.min(1, k * 1.3) * Math.PI));
            pts.push(pt(Math.sin(k * 17 + (s * TAU) / 3 - age / 120) * amp, mix(from, dist, k)));
          }
          wire(pts, 1.5, wakeA * 0.6);
        }
        for (let i = 0; i < DUST; i++) {
          const k = (i + rnd(i, 9)) / DUST;
          const age = t - (M.release + FLY * Math.pow(k, 1 / 1.35));
          const life = 300 + rnd(i, 6) * 700;
          if (age < 0 || age > life) continue;
          const v = age / life;
          const a0 = rnd(i, 1) * TAU + age / 260;
          const sp = (12 + 105 * outCubic(v) * (0.4 + rnd(i, 3))) * arrowScale;
          const [x, y] = pt(Math.cos(a0) * sp, mix(from, dist, k) + Math.sin(a0) * sp * 0.4 - 50 * v);
          const sz = i % 5 === 0;
          blob(sz ? star : i % 2 ? gold : orange, x, y, (sz ? 34 : 26) * (1 - v * 0.7), 0.9 * (1 - v));
        }
      }

      // ---- กระทบ: แสงทองปริออกจากจุดชน (ช้าตาม FINAL BLOW) → ระเบิดเต็มตอนปล่อยสโลว์ ----
      if (h >= 0) {
        const grow = outCubic(h / 430);
        const boom = lin(h, 500, 1080);
        const B = outCubic(boom);
        const live = 1 - seg(h, 560, 1000);
        const { x: tx, y: ty } = target;
        const breathe = 1 + 0.05 * Math.sin(h / 11);
        blob(orange, tx, ty, L * (0.6 + 2.6 * grow + 2.4 * B) * breathe, 0.85 * live);
        blob(gold, tx, ty, L * (0.4 + 1.7 * grow + 2.2 * B) * breathe, live);
        blob(gold, tx, ty, L * (0.3 + 0.7 * grow), live);
        for (let i = 0; i < SPIKE; i++) {
          const a0 = (i / SPIKE) * TAU + (rnd(i, 21) - 0.5) * 0.3 + h * 0.00035 * (i % 2 ? 1 : -1);
          const len = L * (0.35 + 1.5 * rnd(i, 22) ** 1.6) * (0.25 + 0.75 * outCubic((h - rnd(i, 23) * 120) / 380)) * (1 + 1.2 * B);
          const mid: Pt[] = [];
          for (let k = 0; k <= 6; k++) mid.push([tx + Math.cos(a0 + 0.05 * k * 0.3) * len * (k / 6), ty + Math.sin(a0 + 0.05 * k * 0.3) * len * (k / 6)]);
          blade(mid, (k) => (2 + 5 * rnd(i, 24)) * (1 - k) ** 1.2, '255,140,30', live * (h > rnd(i, 23) * 120 ? 0.75 : 0));
        }
        // รอยแตกเป็นรูปกลุ่มดาว แผ่จากจุดชน
        const net = STARS.map(([x, y]): Pt => [tx + (n.x * x + u.x * (y - 0.2)) * L * 1.25 * grow, ty + (n.y * x + u.y * (y - 0.2)) * L * 1.25 * grow]);
        const na = live * seg(h, 60, 240);
        for (let i = 0; i < 10; i++) wire([net[i]!, net[i + 1]!], 1.2, na * 0.8);
        EXTRA.forEach(([a, b]) => wire([net[a]!, net[b]!], 1, na * 0.6));
        net.forEach(([x, y], i) => blob(star, x, y, 44 + 16 * Math.sin(h / 14 + i), na));
        if (boom > 0) {
          blob(gold, tx, ty, L * 5.2 * B, 0.9 * flashScale() * (1 - boom) ** 1.4);
          for (let i = 0; i < (low ? 30 : 110); i++) {
            const a0 = rnd(i, 31) * TAU;
            const R = L * (0.2 + 2.6 * rnd(i, 32)) * B;
            const x = tx + Math.cos(a0) * R;
            const y = ty + Math.sin(a0) * R + 60 * boom * boom;
            if (i % 3) dart(x, y, a0, L * 0.28 * (1 - boom), 12, (1 - boom) * 1.2);
            else blob(star, x, y, 20 + 34 * rnd(i, 33) * (1 - boom), 1 - boom);
          }
        }
      }
      // คันธนูสลายเป็นละอองดาวลอยขึ้น
      if (gone > 0 && gone < 1) {
        for (let i = 0; i < (low ? 24 : 90); i++) {
          const b = bow(-1 + rnd(i, 1) * 2, 0);
          const [x, y] = pt(b[0] + Math.sin(gone * 3 + i) * 50 * gone, b[1] + (0.2 + rnd(i, 3)) * 170 * gone);
          blob(i % 4 ? gold : star, x, y, 10 + rnd(i, 4) * 26, Math.sin(gone * Math.PI) * 0.9);
        }
      }
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
    };
    raf = requestAnimationFrame(draw);
    const swap = setTimeout(p.onSwap, p.delay);
    anim.onfinish = p.onDone;
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(swap);
      clearTimeout(camOn);
      board?.cancel();
      anim.onfinish = null;
      anim.cancel();
      for (const a of layers) a?.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <div
        ref={darkRef}
        className="pointer-events-none fixed inset-y-0 left-0 right-[var(--sidebar)] z-[41]"
        style={{ opacity: 0, background: 'radial-gradient(ellipse at 50% 55%, #1a0f2e 0%, #0a0716 55%, #020108 100%)' }}
      />
      <canvas ref={skyRef} className="pointer-events-none fixed inset-0 z-[41] h-full w-full" style={{ opacity: 0 }} />
      <div
        ref={cardRef}
        className="pointer-events-none fixed z-[42] rounded-lg"
        style={{ left: p.cx - p.w / 2, top: p.cy - p.h / 2, width: p.w, height: p.h, ...(p.hidden ? { opacity: 0 } : {}) }}
      >
        <div ref={auraRef} className="absolute inset-0 rounded-lg" style={{ opacity: 0, boxShadow: '0 0 34px 10px rgba(251,191,36,0.85), 0 0 90px 24px rgba(234,88,12,0.45)' }} />
        {p.children}
      </div>
      <canvas ref={front} className="pointer-events-none fixed inset-0 z-[43] h-full w-full" />
    </>
  );
}

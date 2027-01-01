/**
 * ภาพการ์ดที่ถูกทิ้งแตกเป็นเสี่ยง + ดวงวิญญาณลง Trash (ฉากทิ้งเด็ค / ทิ้งจากมือ) วาดบน canvas แผ่นเดียวทั้งฉาก
 * (เดิม = DOM ต่อใบ: เศษ 6–12 ชั้นที่ตัดด้วย clip-path + เส้นร้าว SVG + แสงเรือง → หลายสิบชั้นพร้อมกัน iPad/มือถือกระตุก · 2026-12-27)
 * เวลา/ท่าทางเท่าเดิม: สั่น + ร้าว MILL_GHOST.brk → เศษกระเด็น 650 ms → ดวงวิญญาณลอยลง Trash จนครบ MILL_GHOST.total
 */
import { performance } from '../fxClock';
import { useEffect, useRef } from 'react';
import { cardThumb } from '../assets';
import { effects, lightFx } from '../gfx';
import type { Foil } from '@bs/cards';
import { MILL_GHOST } from '../store';
import { ease, lin, mix, sprite } from './finisherKit';

type Box = { x: number; y: number; w: number; h: number };
type Pt = readonly [number, number];
/** จุดบนขอบการ์ดที่รอยร้าวไปถึง (%) เรียงรอบใบ + จุดศูนย์กลางรอยร้าว */
export const SHARD_EDGE: [number, number][] = [
  [0, 0], [38, 0], [72, 0], [100, 0], [100, 34], [100, 70], [100, 100], [62, 100], [28, 100], [0, 100], [0, 64], [0, 28],
];
export const SHARD_CENTER: [number, number] = [52, 46];

const SHARD_MS = 650;
/** แสงของดวงวิญญาณ (ขาว + ฟ้าอมเขียว = มาตรฐานการ์ดถูกทำลาย) */
const SOUL_R = 64;
let soul: HTMLCanvasElement | null = null;
const soulSprite = () =>
  (soul ??= sprite(SOUL_R * 2, SOUL_R * 2, (g) => {
    const r = g.createRadialGradient(SOUL_R, SOUL_R, 0, SOUL_R, SOUL_R, SOUL_R);
    r.addColorStop(0, '#f0fdfa');
    r.addColorStop(0.2, 'rgba(150,240,225,1)');
    r.addColorStop(0.42, 'rgba(150,240,225,0.55)');
    r.addColorStop(1, 'rgba(150,240,225,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, SOUL_R * 2, SOUL_R * 2);
  }));

interface Shard {
  pts: Pt[];
  /** ตำแหน่งในแผ่นรวมเศษ (พิกเซล) */
  sx: number;
  /** กรอบของเศษในการ์ด (px) */
  x: number;
  y: number;
  w: number;
  h: number;
  tx: number;
  ty: number;
  rot: number;
}
interface CardParts {
  face: HTMLCanvasElement;
  /** เศษทุกชิ้นเรียงแถวเดียวในภาพเดียว */
  sheet: HTMLCanvasElement;
  shards: Shard[];
}

/** ท่าสั่นก่อนแตก: เวลา, x, y, องศา, ขยาย */
const SHAKE = [
  [0, 0, 0, 0, 1],
  [0.15, -5, 1, -2, 1],
  [0.35, 5, -1, 2, 1],
  [0.55, -4, 0, -1, 1],
  [0.8, 3, 0, 0, 1.03],
  [1, 0, 0, 0, 1.04],
] as const;

function shakeAt(p: number): [number, number, number, number] {
  let i = 0;
  while (i < SHAKE.length - 2 && p > SHAKE[i + 1]![0]) i++;
  const a = SHAKE[i]!;
  const b = SHAKE[i + 1]!;
  const k = lin(p, a[0], b[0]);
  return [mix(a[1], b[1], k), mix(a[2], b[2], k), (mix(a[3], b[3], k) * Math.PI) / 180, mix(a[4], b[4], k)];
}

/** ตัดภาพการ์ด + เศษทุกชิ้นไว้ก่อน (ระหว่างที่การ์ดค้างให้อ่าน) */
/** ฟอยแบบนิ่งบนภาพเศษ (หน้าตาคู่กับ .gfoil ใน index.css) */
function paintFoil(g: CanvasRenderingContext2D, w: number, h: number, foil: Foil) {
  const lg = g.createLinearGradient(0, 0, w, h);
  if (foil === 'rainbow') ['255,90,140', '255,235,120', '120,255,190', '110,170,255', '220,120,255'].forEach((c, i) => lg.addColorStop(i / 4, `rgba(${c},0.3)`));
  else [0.1, 0.34, 0.12, 0.34, 0.1].forEach((a, i) => lg.addColorStop(i / 4, `rgba(236,244,255,${a})`));
  g.fillStyle = lg;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = lg;
  g.lineWidth = w * 0.08;
  g.strokeRect(0, 0, w, h);
}

function cutCard(img: HTMLImageElement, w: number, h: number, res: number, edge: Pt[], foil?: Foil): CardParts {
  const face = sprite(Math.ceil(w * res), Math.ceil(h * res), (g) => {
    g.scale(res, res);
    g.beginPath();
    g.roundRect?.(0, 0, w, h, 8);
    if (!g.roundRect) g.rect(0, 0, w, h);
    g.clip();
    const k = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, (w - img.naturalWidth * k) / 2, (h - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
    if (foil && effects().foil !== 'off') paintFoil(g, w, h, foil);
  });
  const [cx, cy] = SHARD_CENTER;
  let sx = 0;
  const shards = edge.map(([x, y], i): Shard => {
    const [nx, ny] = edge[(i + 1) % edge.length]!;
    const pts = [[cx, cy], [x, y], [nx, ny]].map(([a, b]) => [(a! / 100) * w, (b! / 100) * h] as const);
    const bx = Math.min(...pts.map((p) => p[0]));
    const by = Math.min(...pts.map((p) => p[1]));
    const bw = Math.max(...pts.map((p) => p[0])) - bx;
    const bh = Math.max(...pts.map((p) => p[1])) - by;
    const ang = Math.atan2((y + ny) / 2 - cy, (x + nx) / 2 - cx);
    const dist = 70 + ((i * 29) % 50);
    const from = sx;
    sx += Math.ceil(bw * res) + 2;
    return {
      pts,
      sx: from,
      x: bx,
      y: by,
      w: bw,
      h: bh,
      tx: Math.cos(ang) * dist,
      ty: Math.sin(ang) * dist + 30,
      rot: ((i % 2 ? 1 : -1) * (25 + ((i * 17) % 40)) * Math.PI) / 180,
    };
  });
  const sheet = sprite(sx, Math.ceil(h * res), (g) => {
    for (const c of shards) {
      g.save();
      g.translate(c.sx, 0);
      g.scale(res, res);
      g.translate(-c.x, -c.y);
      g.beginPath();
      c.pts.forEach((p, k) => (k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
      g.clip();
      g.drawImage(face, 0, 0, w, h);
      g.restore();
    }
  });
  return { face, sheet, shards };
}

/** รอยร้าววิ่งจากกลางไปขอบ (แสงส้มจางใต้เส้นขาว) · รวมเส้นที่หนาเท่ากันเป็นเส้นทางเดียว */
function drawCracks(g: CanvasRenderingContext2D, w: number, h: number, t: number, edge: Pt[]) {
  const [cx, cy] = SHARD_CENTER;
  for (const glow of [true, false])
    for (const thick of [true, false]) {
      g.beginPath();
      edge.forEach(([x, y], i) => {
        if ((i % 3 === 0) !== thick) return;
        const p = 1 - (1 - lin(t, 60 + (i % 6) * 30, 280 + (i % 6) * 30)) ** 2;
        if (p <= 0) return;
        const mx = (cx + x) / 2 + (i % 2 ? 4 : -4);
        const my = (cy + y) / 2 + (i % 3 ? -3 : 3);
        const at = (a: number, b: number): [number, number] => [(a / 100) * w, (b / 100) * h];
        const k1 = Math.min(1, p * 2);
        const k2 = Math.max(0, p * 2 - 1);
        g.moveTo(...at(cx, cy));
        g.lineTo(...at(mix(cx, mx, k1), mix(cy, my, k1)));
        if (k2 > 0) g.lineTo(...at(mix(mx, x, k2), mix(my, y, k2)));
      });
      g.strokeStyle = glow ? 'rgba(251,146,60,0.55)' : '#fff';
      g.lineWidth = glow ? (thick ? 4 : 3) : thick ? 1.4 : 0.8;
      g.stroke();
    }
}

/**
 * @param startedAt เวลา (performance.now) ที่แต่ละใบเริ่มแตก · ยังไม่ถึงคิว = undefined (MillFx เป็นคนตั้ง พร้อมกับเอาการ์ด DOM ออก)
 * @param cutAt เริ่มตัดภาพเศษเมื่อไร (ms หลังฉากขึ้น) = การ์ดบินมาครบแล้ว ไม่แย่งเวลาช่วงบิน
 * @param ready ใบที่ตัดภาพเสร็จแล้ว (ใบที่ไม่มีภาพ/โหลดไม่ทัน MillFx ใช้ Ghost แบบ DOM แทน)
 */
export function MillBreak({ slots, cardNos, foils, owner, startedAt, ready, cutAt }: { slots: Box[]; cardNos: (string | undefined)[]; foils: (Foil | undefined)[]; owner: string; startedAt: (number | undefined)[]; ready: boolean[]; cutAt: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    const g = cv?.getContext('2d');
    if (!cv || !g || !slots.length) return;
    const low = lightFx();
    const edge = low ? SHARD_EDGE.filter((_, i) => i % 2 === 0) : SHARD_EDGE;
    const trashEl = document.querySelector<HTMLElement>(`[data-trash="${owner}"]`);
    const tr = trashEl?.getBoundingClientRect();
    const first = slots[0]!;
    const last = slots.at(-1)!;
    const goal = tr ? { x: tr.left + tr.width / 2, y: tr.top + tr.height / 2 } : { x: first.x, y: first.y + 60 };
    // แคนวาสเฉพาะบริเวณที่ใช้: แถวการ์ด (+ ระยะเศษกระเด็น) ถึง Trash
    const PAD = 150;
    const x0 = Math.max(0, Math.min(first.x - PAD, goal.x - 90));
    const y0 = Math.max(0, Math.min(first.y - PAD, goal.y - 90));
    const W = Math.min(window.innerWidth, Math.max(last.x + last.w + PAD, goal.x + 90)) - x0;
    const H = Math.min(window.innerHeight, Math.max(first.y + first.h + PAD, goal.y + 90)) - y0;
    const res = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt((low ? 1_000_000 : 2_000_000) / Math.max(1, W * H)));
    cv.style.left = `${x0}px`;
    cv.style.top = `${y0}px`;
    cv.style.width = `${W}px`;
    cv.style.height = `${H}px`;
    cv.width = Math.round(W * res);
    cv.height = Math.round(H * res);
    const parts: (CardParts | undefined)[] = [];
    // ทีละใบต่อเฟรม ไม่รวมกันเป็นก้อนเดียว
    const todo: { i: number; img: HTMLImageElement }[] = [];
    cardNos.forEach((no, i) => {
      const src = no && cardThumb(no);
      if (!src) return;
      const img = new Image();
      img.src = src;
      img.decode().then(() => todo.push({ i, img }), () => {});
    });
    const glow = soulSprite();
    const popped = new Set<number>();
    const born = performance.now();
    let raf = 0;
    let dirty = false;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const now = performance.now();
      const job = now - born > cutAt ? todo.shift() : undefined;
      if (job && startedAt[job.i] === undefined) {
        const s = slots[job.i]!;
        parts[job.i] = cutCard(job.img, s.w, s.h, res, edge, foils[job.i]);
        ready[job.i] = true;
      }
      const on = startedAt.some((a, i) => a !== undefined && ready[i] && now - a < MILL_GHOST.total + 100);
      if (!on && !dirty) return;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, cv.width, cv.height);
      dirty = on;
      const base = () => g.setTransform(res, 0, 0, res, -x0 * res, -y0 * res);
      slots.forEach((s, i) => {
        const a = startedAt[i];
        const p = parts[i];
        if (a === undefined || !p) return;
        const t = now - a;
        const mx = s.x + s.w / 2;
        const my = s.y + s.h / 2;
        if (t < MILL_GHOST.brk) {
          const [dx, dy, rot, sc] = shakeAt(t / MILL_GHOST.brk);
          base();
          g.translate(mx + dx, my + dy);
          g.rotate(rot);
          g.scale(sc, sc);
          g.translate(-s.w / 2, -s.h / 2);
          g.globalAlpha = 1;
          g.drawImage(p.face, 0, 0, s.w, s.h);
          g.globalAlpha = 0.25 * lin(t, 0, 120);
          g.fillStyle = '#f43f5e';
          g.fillRect(1, 1, s.w - 2, s.h - 2);
          g.globalAlpha = lin(t, 0, 120);
          drawCracks(g, s.w, s.h, t, edge);
          return;
        }
        const k = 1 - (1 - lin(t, MILL_GHOST.brk, MILL_GHOST.brk + SHARD_MS)) ** 3.3;
        if (k < 0.995)
          for (const c of p.shards) {
            base();
            g.translate(mx + c.tx * k, my + c.ty * k);
            g.rotate(c.rot * k);
            const sc = mix(1, 0.55, k);
            g.scale(sc, sc);
            g.globalAlpha = 1 - k;
            g.drawImage(p.sheet, c.sx, 0, c.w * res, c.h * res, c.x - s.w / 2, c.y - s.h / 2, c.w, c.h);
          }
        // ดวงวิญญาณ + หางแสง ลอยโค้งลง Trash
        base();
        const dur = MILL_GHOST.total - MILL_GHOST.brk;
        const dx = goal.x - mx;
        const dy = goal.y - my;
        for (let n = 2; n >= 0; n--) {
          const q = (t - MILL_GHOST.brk - n * 55) / dur;
          if (q <= 0 || q >= 1) continue;
          let x = 0;
          let y = 0;
          let sc: number;
          let al = 1;
          if (q < 0.16) {
            const e = ease(q / 0.16);
            sc = 1.35 * e;
            al = e;
          } else if (q < 0.28) {
            const e = ease((q - 0.16) / 0.12);
            y = -10 * e;
            sc = mix(1.35, 1, e);
          } else if (q < 0.62) {
            const e = ease((q - 0.28) / 0.34);
            x = dx * 0.4 * e;
            y = mix(-10, dy * 0.4 - 90, e);
            sc = mix(1, 1.05, e);
          } else {
            const e = ease((q - 0.62) / 0.38);
            x = mix(dx * 0.4, dx, e);
            y = mix(dy * 0.4 - 90, dy, e);
            sc = mix(1.05, 0.35, e);
            al = mix(1, 0.3, e);
          }
          const r = ((34 - n * 9) / 2 + 20 - n * 6) * sc;
          g.globalAlpha = al;
          g.drawImage(glow, mx + x - r, my + y - r, r * 2, r * 2);
        }
        // Trash รับดวงวิญญาณ: วาบบนแคนวาส + ขยับด้วย transform (ไม่ใช้ filter: Safari วาดกองการ์ดใหม่ทุกเฟรม)
        const f = lin(t, MILL_GHOST.total - 220, MILL_GHOST.total + 80);
        if (f > 0 && f < 1) {
          const r = 52;
          g.globalAlpha = Math.sin(f * Math.PI) * 0.7;
          g.drawImage(glow, goal.x - r, goal.y - r, r * 2, r * 2);
        }
        if (t > MILL_GHOST.total - 120 && !popped.has(i)) {
          popped.add(i);
          trashEl?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.04)', offset: 0.3 }, { transform: 'scale(1)' }], { duration: 450, easing: 'ease-out' });
        }
      });
      g.globalAlpha = 1;
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      // Safari เก็บหน่วยความจำของแคนวาสไว้จนกว่าจะย่อเอง
      cv.width = cv.height = 0;
      for (const p of parts) if (p) for (const c of [p.face, p.sheet]) c.width = c.height = 0;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <canvas ref={ref} data-mill-break className="pointer-events-none fixed" style={{ zIndex: 41 + slots.length, left: 0, top: 0, width: 1, height: 1 }} />;
}


/**
 * ท่าปิดเกมที่สองของ สี่ขุนนางมารแห่งดินนรก แม็กนาไมเซอร์ (BS38-X02): "ดาวธุลีดับชีวา"
 * เล่นเมื่อไลฟ์คู่แข่งหมดด้วยเอฟเฟกต์ Double Hit ของการ์ดใบนี้ (ไม่ใช่การโจมตี = ท่าดาบใน MagnaFinisher.tsx)
 * ปักดาบลงพื้น → พลังจากใบที่ฮิต (2–3 ดวง) + หินรอบสนามลอยมาอัดเป็นดาวดำขอบม่วงทอง → โตเป็นจังหวะ → ยุบเหลือจุดเดียว เงียบ
 * → ยิงลำแสงดำแกนขาวใส่ไลฟ์ (การ์ดถอยหลังด้วยแรงถีบ) → ไลฟ์ถูกดูดยุบ → ระเบิดตรงจังหวะปล่อยสโลว์
 * ข้อตกลงเดียวกับท่าอื่น: ภาพเป็นฟังก์ชันของเวลาในแอนิเมชันการ์ด · หลังโดน แรงกระแทกเดินด้วยเวลาจริง (hr) ไม่คลานตามสโลว์
 */
import { useLayoutEffect, useRef } from 'react';
import { FINISHER_MS, MAGNA_HOLD, STAR_MS as M } from '../finishers';
import { flashScale, lightFx, shakeScale } from '../gfx';
import { clamp, ease, glowSprite, kick, lin, mix, outBack, outCubic, rnd, seg, sprite, streakSprite, TAU, type FinisherProps, type Pt } from './finisherKit';
import { RING_AT, shardSprite, waveSprite } from './MagnaFinisher';
import { GX, metalSprite, SH, sheenPainter, swordGlowSprite, TX } from './magnaSword';

/** ผิวดาว: ก้อนหินดำแตกเป็นแผ่น ร่องเรืองม่วง → ทอง (หมุนได้: แสงเงาอยู่แผ่นแยก) */
const crustSprite = (D: number) =>
  sprite(D, D, (g) => {
    const im = g.createImageData(D, D);
    const N = 34;
    const seeds = Array.from({ length: N }, (_, i) => {
      const z = 1 - (2 * (i + 0.5)) / N;
      const a = i * 2.39996 + rnd(i, 1) * 0.8;
      const q = Math.sqrt(1 - z * z);
      return [Math.cos(a) * q, Math.sin(a) * q, z] as const;
    });
    for (let y = 0; y < D; y++)
      for (let x = 0; x < D; x++) {
        const px = (x - D / 2 + 0.5) / (D / 2 - 2);
        const py = (y - D / 2 + 0.5) / (D / 2 - 2);
        const d2 = px * px + py * py;
        if (d2 >= 1) continue;
        const pz = Math.sqrt(1 - d2);
        let a = 9;
        let b = 9;
        let id = 0;
        for (let i = 0; i < N; i++) {
          const s = seeds[i]!;
          const d = (px - s[0]) ** 2 + (py - s[1]) ** 2 + (pz - s[2]) ** 2;
          if (d < a) {
            b = a;
            a = d;
            id = i;
          } else if (d < b) b = d;
        }
        const e = Math.sqrt(b) - Math.sqrt(a);
        const vein = Math.exp(-e / 0.035);
        const glow = Math.exp(-e / 0.12);
        const tone = 16 + 26 * rnd(id, 5) + 12 * rnd(x, y);
        const o = (y * D + x) * 4;
        im.data[o] = clamp((tone * 0.9 + 110 * glow + 200 * vein) / 255) * 255;
        im.data[o + 1] = clamp((tone * 0.62 + 34 * glow + 150 * vein) / 255) * 255;
        im.data[o + 2] = clamp((tone * 1.35 + 190 * glow * (1 - vein) + 70 * vein) / 255) * 255;
        im.data[o + 3] = 255 * clamp((1 - Math.sqrt(d2)) * (D / 4));
      }
    g.putImageData(im, 0, 0);
  });
/** แสงเงาของดาว (ไม่หมุน): มืดลงไปทางขวาล่าง + ขอบม่วงสว่างด้านซ้ายบน */
const shadeSprite = (D: number) =>
  sprite(D, D, (g) => {
    const im = g.createImageData(D, D);
    for (let y = 0; y < D; y++)
      for (let x = 0; x < D; x++) {
        const px = (x - D / 2 + 0.5) / (D / 2 - 2);
        const py = (y - D / 2 + 0.5) / (D / 2 - 2);
        const d = Math.hypot(px, py);
        if (d >= 1) continue;
        const lit = clamp(0.5 - (px * 0.55 + py * 0.75) * 0.62);
        const rim = Math.pow(d, 7) * (0.25 + 0.95 * lit);
        const dark = (1 - lit) ** 1.2 * 0.95;
        const o = (y * D + x) * 4;
        im.data[o] = 205 * rim;
        im.data[o + 1] = 140 * rim;
        im.data[o + 2] = 255 * rim;
        im.data[o + 3] = 255 * clamp(Math.max(dark, rim)) * clamp((1 - d) * (D / 4));
      }
    g.putImageData(im, 0, 0);
  });
/** ลำแสง: แกนขาว → ปลอกดำ → ขอบทอง → ม่วงฟุ้ง · ขอบขรุขระไหลต่อกันได้ตามแนวยาว */
const beamSprite = (BW: number, BH: number) =>
  sprite(BW, BH, (g) => {
    const im = g.createImageData(BW, BH);
    const wave = (x: number, s: number) => [2, 5, 9, 16].reduce((a, k, i) => a + Math.sin((x / BW) * TAU * k + rnd(k, s) * TAU) / (i + 1.4), 0) / 1.9;
    for (let x = 0; x < BW; x++) {
      const w1 = [wave(x, 1), wave(x, 2)];
      const w2 = [wave(x, 3), wave(x, 4)];
      for (let y = 0; y < BH; y++) {
        const s = y < BH / 2 ? 0 : 1;
        const v = Math.abs(y - BH / 2 + 0.5) / (BH / 2);
        const core = 0.1 + 0.03 * w1[s]!;
        const hull = 0.5 + 0.07 * w2[s]!;
        const white = ease((core - v) / 0.05 + 0.5);
        const gold = Math.exp(-(((v - hull) / 0.035) ** 2)) + 0.6 * Math.exp(-(((v - core - 0.03) / 0.03) ** 2));
        const haze = v > hull ? Math.exp(-(v - hull) / 0.15) * ease((1 - v) / 0.3) : 0;
        const body = v < hull ? 1 : 0;
        const o = (y * BW + x) * 4;
        const grain = body * 22 * (0.5 + 0.5 * wave(x * 1, y % 7));
        im.data[o] = clamp((mix(10 + grain, 255, white) + 255 * gold + 150 * haze) / 255) * 255;
        im.data[o + 1] = clamp((mix(3, 250, white) + 190 * gold + 60 * haze) / 255) * 255;
        im.data[o + 2] = clamp((mix(26 + grain * 2, 240, white) + 90 * gold + 255 * haze) / 255) * 255;
        im.data[o + 3] = 255 * clamp(body + gold + haze * 0.85);
      }
    }
    g.putImageData(im, 0, 0);
  });

const PURPLE = '168,85,247';

export function MagnaStar(p: FinisherProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const auraRef = useRef<HTMLDivElement>(null);
  const darkRef = useRef<HTMLDivElement>(null);
  const ground = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    const el = cardRef.current!;
    const canvas = front.current!;
    const floor = ground.current!;
    const low = lightFx();
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    const boardW = darkRef.current!.clientWidth || W;
    // จุดรับลำแสงอยู่ในจอเต็มวง (เป้าจริงชิดขอบบน/ล่าง หลุมดำกับระเบิดจะถูกตัดครึ่ง)
    const edge = Math.min(boardW * 0.27, H * 0.36) * 0.3;
    const target = { x: p.target.x, y: Math.max(edge, Math.min(H - edge, p.target.y)) };
    const END = FINISHER_MS.magnaStar.end;
    const hits = Math.max(2, Math.min(3, p.hits ?? 2));

    // ---- ที่ยืนยิง: กลางสนามฝั่งผู้โจมตี หันหัวไปหาเป้า ----
    const down = target.y > p.cy ? 1 : -1;
    const S = { x: mix(p.cx, boardW / 2, 0.8), y: H / 2 - down * H * 0.345 };
    const dist = Math.hypot(target.x - S.x, target.y - S.y) || 1;
    const u = { x: (target.x - S.x) / dist, y: (target.y - S.y) / dist };
    const n = { x: -u.y, y: u.x };
    const ang = Math.atan2(u.y, u.x);
    const scale = Math.min(1.8, (H * 0.225) / p.h);
    const aim = (Math.atan2(-down * u.x, Math.abs(u.y)) * 180) / Math.PI;
    const L = Math.min(boardW * 0.27, H * 0.36);
    const cw = p.w * scale;
    const ch = p.h * scale;
    const pt = (lat: number, fwd: number): Pt => [S.x + n.x * lat + u.x * fwd, S.y + n.y * lat + u.y * fwd];
    /** ปากกระบอก: ชิดหน้าการ์ด (การ์ดถอยเกือบสุดขอบ = ลำแสงยาว · เจ้าของโปรเจกต์ขอ) */
    const Cm = pt(0, ch * 0.5 + L * 0.13);
    /** ที่ก่อดาว: ห่างออกไปให้ดาวไม่ทับการ์ด แล้วถูกดึงกลับมาที่ปากกระบอกตอนยุบ */
    const Cs = pt(0, ch * 0.5 + L * 0.4);
    /** ศูนย์กลางดาว ณ เฟรมนี้ (ตั้งใหม่ทุกเฟรมใน draw) */
    const C: Pt = [Cs[0], Cs[1]];
    const T: Pt = [target.x, target.y];
    const reach = Math.hypot(T[0] - Cm[0], T[1] - Cm[1]);
    const rel = (t: number) => t - M.release;
    const FLY = M.hit - M.release;

    // ---- ฟังก์ชันเวลา ----
    const beat = (t: number) => M.pulses.reduce((a, at, i) => a + kick(t - at, 34) * (0.6 + i * 0.3), 0);
    const plant = (t: number) => kick(t - M.plant, 38);
    const grow = (t: number) => lin(t, M.cores[0]!, M.pulses[2]! + 60);
    /** ยุบเหลือจุดเดียว: บวมนิดก่อนแล้วหดวูบ */
    const fall = (t: number) => lin(t, M.pulses[2]! + 160, M.hush);
    const hush = (t: number) => seg(t, M.hush - 30, M.hush + 30);
    const R0 = L * 0.27;
    const starR = (t: number) => {
      const f = fall(t);
      const g = 0.2 * seg(t, M.cores[0]!, M.cores[0]! + 160) + 0.8 * grow(t) ** 1.1;
      return R0 * (g * (1 + 0.16 * beat(t) + 0.12 * Math.sin(Math.min(1, f * 2.5) * Math.PI) * (f < 0.4 ? 1 : 0)) * (1 - ease(f) ** 1.4) + 0.05 * seg(t, M.cores[0]!, M.cores[0]! + 100));
    };
    const strain = (t: number) => (rel(t) >= 0 ? 0 : grow(t) ** 2 * (1 - hush(t)));
    const cam = (t: number) => {
      const r = rel(t);
      const push = 0.05 * seg(t, 0, 700) + 0.07 * grow(t) + 0.03 * beat(t) + 0.04 * plant(t) + 0.05 * ease(fall(t));
      return r < 0 ? 1 + push : 1 + push * Math.exp(-r / 90) - 0.03 * kick(r, 60);
    };

    // ---- การ์ด ----
    const pose = (t: number) => {
      const r = rel(t);
      const rise = outBack(lin(t, 0, 560), 0.8);
      const home = seg(t, M.hit + 1050, END);
      const on = rise * (1 - home);
      // แรงถีบ: ไถลถอยหลังทันทีที่ยิง แล้วค่อยดึงตัวกลับ
      const recoil = r < 0 ? 0 : outCubic(r / 150) * (1 - 0.7 * seg(t, M.hit + 480, M.hit + 1000));
      const brace = seg(t, M.pulses[0]! - 200, M.pulses[2]!) * (r < 0 ? 1 : 0);
      const drop = L * 0.5 * Math.sin(lin(t, 0, M.plant) * Math.PI) * 0.35;
      const j = strain(t) * 2.4;
      const c = mix(1, cam(t), on);
      const fwd = (drop - L * 0.04 * brace - L * 0.12 * recoil + j * Math.sin(t * 0.21)) * c * on;
      const lat = j * Math.sin(t * 0.27 + 1) * c * on;
      const sc = mix(1, scale, on) * c * (1 + 0.12 * Math.sin(lin(t, 0, M.plant) * Math.PI) - 0.05 * plant(t) - 0.03 * brace + 0.05 * kick(r, 50));
      const pitch = -14 * plant(t) + 12 * brace + 26 * kick(r, 60) * (1 - home) + 18 * Math.sin(lin(t, 0, M.plant) * Math.PI);
      const lying = 90 * (1 - ease(lin(t, 0, 420))) * (p.startLying ? 1 : 0) + 90 * home * (p.endLying ? 1 : 0);
      const roll = lying + aim * on + 1.4 * Math.sin(t / 430) * on;
      return `translate(${((S.x - p.cx) * on + n.x * lat + u.x * fwd).toFixed(2)}px,${((S.y - p.cy) * on + n.y * lat + u.y * fwd).toFixed(2)}px) perspective(900px) rotate3d(${n.x},${n.y},0,${pitch.toFixed(2)}deg) rotate(${roll.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
    };
    const FR = Math.round(END / 10);
    const anim = el.animate(
      Array.from({ length: FR + 1 }, (_, i) => ({ transform: pose((i / FR) * END), opacity: 1 })),
      { duration: END, delay: p.delay, easing: 'linear', fill: p.hidden ? 'forwards' : 'both' },
    );
    p.onStart({ x: target.x, y: target.y, anim, time: p.delay + M.hit, dir: ang });

    // ---- กระดาน: ซูม + สั่น จบก่อนกระทบ ----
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
        const F = Math.round(M.hit / 25);
        board = main.animate(
          Array.from({ length: F + 1 }, (_, i) => {
            const t = (i / F) * M.hit;
            const off = 1 - seg(t, M.hit - 60, M.hit);
            const z = 1 + (cam(t) - 1) * 0.5 * sk * off;
            const s = (12 * plant(t) + 4 * strain(t) + 8 * beat(t) + 16 * kick(rel(t), 40) * off) * sk;
            return { transform: `translate(${(Math.sin(i * 2.3) * s).toFixed(2)}px,${(Math.cos(i * 2.9) * s).toFixed(2)}px) scale(${z.toFixed(4)})` };
          }),
          { duration: M.hit },
        );
        board.onfinish = board.oncancel = endCam;
      }, p.delay);
    }
    const fade = (node: HTMLElement | null, frames: [number, number][]) =>
      node?.animate(
        frames.map(([ms, opacity]) => ({ opacity, offset: ms / END, easing: 'ease-in-out' })),
        { duration: END, delay: p.delay, fill: 'both' },
      );
    const layers = [
      fade(darkRef.current, [[0, 0], [450, 0.8], [M.pulses[2]!, 0.9], [M.hush, 0.98], [M.release, 0.98], [M.hit, 0.84], [M.hit + 560, 0.66], [END - 250, 0], [END, 0]]),
      fade(auraRef.current, [[0, 0], [M.plant, 0.5], [M.pulses[2]!, 0.95], [M.hush, 0.25], [M.release + 40, 1], [M.hit + 560, 0.3], [END - 300, 0], [END, 0]]),
    ];

    // ---- ภาพที่วาดไว้ก่อน ----
    const violet = glowSprite(PURPLE);
    const deep = glowSprite('109,40,217', 0.1);
    const gold = glowSprite('255,190,70');
    const waveV = waveSprite('140,60,255');
    const waveG = waveSprite('255,160,50');
    const streakV = streakSprite('178,95,255');
    const streakG = streakSprite('255,180,60');
    const crust = crustSprite(low ? 120 : 200);
    const shade = shadeSprite(low ? 120 : 200);
    const beamImg = low ? beamSprite(256, 80) : beamSprite(448, 140);
    const metal = metalSprite();
    const shine = swordGlowSprite();
    const sheen = sheenPainter();
    const crystals = [1, 2, 3, 4].map((i) => shardSprite(i, true));
    const rocks = [11, 12, 13, 14].map((i) => shardSprite(i, false));

    const base = Math.min(window.devicePixelRatio || 1, Math.sqrt(2_600_000 / Math.max(1, W * H)), 1.5);
    const res = low ? 0.6 : base;
    canvas.width = Math.round(W * res);
    canvas.height = Math.round(H * res);
    const resB = low ? 0.5 : Math.min(1, base * 0.8);
    floor.width = Math.round(W * resB);
    floor.height = Math.round(H * resB);
    const fc = canvas.getContext('2d')!;
    const bc = floor.getContext('2d')!;
    let c = fc;

    const blob = (img: CanvasImageSource, x: number, y: number, size: number, a: number) => {
      if (a <= 0.004 || size <= 0) return;
      c.globalAlpha = Math.min(1, a);
      c.drawImage(img, x - size / 2, y - size / 2, size, size);
    };
    const put = (img: CanvasImageSource, x: number, y: number, rot: number, w: number, h: number, al: number, ox = 0.5) => {
      if (al <= 0.004 || w <= 0.5 || h <= 0.2) return;
      c.save();
      c.globalAlpha = Math.min(1, al);
      c.translate(x, y);
      c.rotate(rot);
      c.drawImage(img, -w * ox, -h / 2, w, h);
      c.restore();
    };
    /** เส้นแสง: หัวอยู่ที่ (x, y) */
    const dart = (img: CanvasImageSource, x: number, y: number, a: number, len: number, thick: number, al: number) => put(img, x, y, a, len, thick, al, 1);
    const chip = (img: CanvasImageSource, x: number, y: number, size: number, rot: number, al: number) => {
      c.globalCompositeOperation = 'source-over';
      put(img, x, y, rot, size, size, al);
      c.globalCompositeOperation = 'lighter';
    };
    const ring = (o: Pt, rad: number, al: number, img: CanvasImageSource) => blob(img, o[0], o[1], (rad * 2) / RING_AT, al);
    const cut = (pts: Pt[], k: number): Pt[] => {
      const f = clamp(k) * (pts.length - 1);
      const i = Math.floor(f);
      const out = pts.slice(0, i + 1);
      const a = pts[i]!;
      const b = pts[i + 1];
      if (b) out.push([mix(a[0], b[0], f - i), mix(a[1], b[1], f - i)]);
      return out;
    };
    const line = (pts: Pt[], w: number, al: number, col: string) => {
      c.globalAlpha = Math.min(1, al);
      c.strokeStyle = col;
      c.lineWidth = w;
      c.beginPath();
      pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.stroke();
    };
    /** รอยร้าวบนพื้น: ร่องมืด + แสงลอดขึ้นมา */
    const crack = (pts: Pt[], k: number, w: number, al: number, heat: number) => {
      if (k <= 0 || al <= 0.01) return;
      const q = cut(pts, k);
      c.globalCompositeOperation = 'source-over';
      line(q, w * 5, al * 0.85, '#07020f');
      c.globalCompositeOperation = 'lighter';
      line(q, w * 6, al * heat * 0.1, 'rgb(126,34,206)');
      line(q, w * 2.6, al * heat * 0.24, 'rgb(140,50,225)');
      line(q, w * 0.9, al * heat * 0.6, '#b477f5');
    };
    const jag = (x: number, y: number, a: number, len: number, seed: number, steps = 7): Pt[] => {
      const out: Pt[] = [[x, y]];
      for (let i = 1; i <= steps; i++) {
        const dir = a + (rnd(seed, i) - 0.5) * 1.15;
        const [px, py] = out[i - 1]!;
        out.push([px + (Math.cos(dir) * len) / steps, py + (Math.sin(dir) * len) / steps]);
      }
      return out;
    };

    // ---- ดาบปักพื้นข้างการ์ด ----
    // ปลายดาบชี้ลงล่างของจอเสมอ (ฝ่ายตรงข้ามยิงก็ไม่กลับหัว) · ฝั่งบน: เลื่อนจุดปักลงมาให้ด้ามไม่พ้นจอ
    const G = down > 0 ? pt(cw * 1.7, H * 0.325) : pt(cw * 1.32, -ch * 0.1);
    const swordDir = Math.PI / 2 + 0.14 * Math.sign(G[0] - S.x) * -1;
    const SL = L * 1.12;
    const BURY = 0.84;
    const drawSword = (t: number, al: number) => {
      const q = lin(t, M.plant - 210, M.plant);
      if (q <= 0 || al <= 0) return;
      const s = SL / (TX - GX);
      const up = L * 1.5 * (1 - q * q) + 3 * Math.sin(t / 9) * Math.exp(-Math.max(0, t - M.plant) / 90) * (t > M.plant ? 1 : 0);
      const x = G[0] - Math.cos(swordDir) * up;
      const y = G[1] - Math.sin(swordDir) * up;
      // ใบที่จมพื้นไม่วาด (ตอนยังไม่ถึงพื้น = เห็นเต็มใบ)
      const len = GX + (TX - GX) * Math.min(1.03, BURY + up / SL);
      c.save();
      c.translate(x, y);
      c.rotate(swordDir);
      const ox = -(GX + (TX - GX) * BURY) * s;
      const lay = (img: CanvasImageSource, a: number) => {
        c.globalAlpha = clamp(a);
        c.drawImage(img, 0, 0, len, SH, ox, (-SH * s) / 2, len * s, SH * s);
      };
      c.globalCompositeOperation = 'source-over';
      lay(metal, al * q);
      c.globalCompositeOperation = 'lighter';
      lay(shine, al * (0.6 + 0.5 * grow(t) + 0.5 * beat(t)) * (1 - 0.6 * hush(t)));
      if (!low) lay(sheen(0.5 + 0.35 * Math.sin(t / 420)), al * 0.7);
      c.restore();
      // โคนที่ปัก: แสงลอดจากพื้น + กองหิน
      const k = t - M.plant;
      if (k > 0) {
        blob(violet, G[0], G[1], L * (0.4 + 0.12 * beat(t)), 0.8 * al);
        blob(gold, G[0], G[1], L * 0.17, 0.6 * al);
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * TAU + rnd(i, 21);
          const R = L * (0.05 + 0.05 * rnd(i, 22)) * outCubic(k / 160);
          chip(rocks[i % 4]!, G[0] + Math.cos(a) * R, G[1] + Math.sin(a) * R * 0.7, L * (0.045 + 0.05 * rnd(i, 23)), a, al);
        }
      }
    };

    // ---- รอยร้าวจากโคนดาบ + ใต้ดาว + แนวยิง ----
    const NC = low ? 8 : 14;
    const cracks = Array.from({ length: NC }, (_, i) => {
      const a = ((i + rnd(i, 40) * 0.6) / NC) * TAU;
      const main0 = jag(G[0], G[1], a, L * (0.7 + 0.9 * rnd(i, 41)), i + 50);
      const knot = main0[3]!;
      return { main: main0, twig: jag(knot[0], knot[1], a + (rnd(i, 42) > 0.5 ? 0.8 : -0.8), L * 0.34, i + 90, 4) };
    });
    const under = Array.from({ length: low ? 6 : 11 }, (_, i) => jag(C[0], C[1], ((i + rnd(i, 44) * 0.7) / (low ? 6 : 11)) * TAU, L * (0.5 + 0.5 * rnd(i, 45)), i + 130, 6));
    const TN = 24;
    const trench: Pt[] = Array.from({ length: TN + 1 }, (_, i) => [mix(Cm[0], T[0], i / TN) + n.x * (i % TN ? rnd(i * 7 + 3, 46) - 0.5 : 0) * L * 0.065, mix(Cm[1], T[1], i / TN) + n.y * (i % TN ? rnd(i * 7 + 3, 46) - 0.5 : 0) * L * 0.065]);
    const spurs = Array.from({ length: low ? 8 : 18 }, (_, i) => {
      const k = 1 + Math.floor((i / (low ? 8 : 18)) * (TN - 2));
      const side = i % 2 ? 1 : -1;
      return { k: k / TN, pts: jag(trench[k]![0], trench[k]![1], ang + side * (0.7 + 0.6 * rnd(i, 47)), L * (0.2 + 0.35 * rnd(i, 48)), i + 170, 5) };
    });
    const crater = Array.from({ length: low ? 7 : 13 }, (_, i) => jag(T[0], T[1], ((i + rnd(i, 200) * 0.7) / (low ? 7 : 13)) * TAU, L * (0.5 + 0.7 * rnd(i, 201)), i + 210, 6));

    // ---- หินที่ลอยเข้าไปอัดเป็นดาว: หมุนวนเป็นจาน (แกน n กว้าง แกน u แบน = มีใกล้/ไกล) ----
    const NR = low ? 34 : 120;
    const bits = Array.from({ length: NR }, (_, i) => ({
      born: M.cores[0]! - 40 + (M.pulses[2]! - M.cores[0]! - 380) * rnd(i, 60),
      life: 460 + 320 * rnd(i, 61),
      a: rnd(i, 62) * TAU,
      R: L * (0.75 + 1.05 * rnd(i, 63)),
      size: L * (0.03 + 0.085 * rnd(i, 64) ** 2.4),
      img: (i % 3 ? rocks : crystals)[i % 4]!,
      turn: 2.6 + 1.6 * rnd(i, 65),
    }));
    const swirl = (a: number, R: number): Pt => [C[0] + n.x * Math.cos(a) * R + u.x * Math.sin(a) * R * 0.42, C[1] + n.y * Math.cos(a) * R + u.y * Math.sin(a) * R * 0.42];

    // ---- พลังจากใบที่ฮิต: มาจากกลางจอ (ฉาก U Trigger) ----
    const orbFrom = Array.from({ length: hits }, (_, i): Pt => [boardW / 2 + (i - (hits - 1) / 2) * L * 0.75, H / 2 + down * L * 0.55]);
    const orbs = Array.from({ length: hits }, (_, i) => ({ at: M.cores[i]!, a0: (i / hits) * TAU + 0.4 }));
    const orbPos = (i: number, t: number): { p: Pt; front: boolean; k: number } => {
      const o = orbs[i]!;
      const k = lin(t, o.at - 420, o.at);
      const a = o.a0 + (t - o.at) / 230;
      const orbit = Math.max(starR(t) * 1.75, L * 0.02) + L * 0.05 * (1 - fall(t));
      const q = swirl(a, orbit);
      const e = k * k * (3 - 2 * k);
      const f = orbFrom[i]!;
      const bow = Math.sin(k * Math.PI) * L * 0.3 * (i % 2 ? 1 : -1);
      return { p: [mix(f[0], q[0], e) + n.x * bow, mix(f[1], q[1], e) + n.y * bow], front: Math.sin(a) < 0, k };
    };

    /** จานแสงรอบดาว: half −1 = ครึ่งไกล (หลังดาว) / 1 = ครึ่งใกล้ */
    const disc = (R: number, half: -1 | 1, al: number, t: number) => {
      if (R < 2 || al < 0.01) return;
      c.save();
      c.translate(C[0], C[1]);
      c.rotate(ang + Math.PI / 2 + 0.16);
      c.beginPath();
      c.rect(-R * 3, half < 0 ? -R * 3 : 0, R * 6, R * 3);
      c.clip();
      c.scale(1, 0.34);
      for (const [img, m, o, sp] of [
        [waveV, 2.05, 0.95, 260],
        [waveG, 1.62, 0.9, -190],
      ] as const) {
        c.save();
        c.rotate(t / sp);
        c.globalAlpha = Math.min(1, al * o);
        const d = (R * m * 2) / RING_AT;
        c.drawImage(img, -d / 2, -d / 2, d, d);
        c.restore();
      }
      c.restore();
    };
    const drawStar = (t: number, al: number) => {
      const R = starR(t);
      if (R < 0.6 || al <= 0) return;
      const hot = grow(t);
      const b = beat(t);
      blob(deep, C[0], C[1], R * 7, al * (0.55 + 0.3 * b));
      blob(violet, C[0], C[1], R * 4.2, al * (0.5 + 0.4 * b));
      disc(R, -1, al * (0.35 + 0.65 * hot), t);
      c.globalCompositeOperation = 'source-over';
      put(crust, C[0], C[1], t / 520, R * 2, R * 2, al);
      put(shade, C[0], C[1], 0, R * 2, R * 2, al);
      c.globalCompositeOperation = 'lighter';
      // ร่องลาวาร้อนขึ้นตามชีพจร
      put(crust, C[0], C[1], t / 520, R * 2, R * 2, al * (0.12 + 0.55 * b + 0.3 * hot ** 3));
      disc(R, 1, al * (0.35 + 0.65 * hot), t);
    };

    // ---- ลำแสง ----
    const drawBeam = (clock: number, len: number, wide: number, al: number) => {
      if (al <= 0.01 || len <= 2) return;
      c.save();
      c.translate(C[0], C[1]);
      c.rotate(ang);
      c.beginPath();
      c.rect(0, -L * 2, len, L * 4);
      c.clip();
      // แสงฟุ้งรอบลำ
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = clamp(al * 0.85);
      c.drawImage(violet, -len * 0.25, -wide * 2.1, len * 1.5, wide * 4.2);
      const tile = L * 1.5;
      const x0 = ((clock * 5.2) % tile) - tile;
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = clamp(al);
      for (let x = x0; x < len; x += tile) c.drawImage(beamImg, x, -wide, tile + 1, wide * 2);
      // แกนไหลซ้อนอีกชั้น เร็วกว่า
      c.globalCompositeOperation = 'lighter';
      const x1 = ((clock * 8.5) % (tile * 1.7)) - tile * 1.7;
      c.globalAlpha = clamp(al * 0.22);
      for (let x = x1; x < len; x += tile * 1.7) c.drawImage(beamImg, x, -wide * 0.72, tile * 1.7 + 1, wide * 1.44);
      c.restore();
      // เส้นแสงแล่นตามลำ + สะเก็ดเกลียวรอบลำ
      for (let i = 0; i < (low ? 14 : 44); i++) {
        const q = (rnd(i, 70) + clock / (150 + 140 * rnd(i, 71))) % 1;
        const k = q * len;
        const a = rnd(i, 72) * TAU + q * 7;
        const off = (Math.sin(a) < 0 ? -1 : 1) * wide * (0.62 + 0.75 * rnd(i, 73));
        dart(i % 3 ? streakV : streakG, C[0] + u.x * k + n.x * off, C[1] + u.y * k + n.y * off, ang, L * (0.25 + 0.35 * rnd(i, 74)), 6 + 5 * (Math.cos(a) + 1), al * Math.sin(q * Math.PI) * 0.7);
      }
    };

    const flash = flashScale();
    let hr = -1;
    let last = 0;
    let jolts: Animation[] = [];
    /** จอกระแทกไปตามแนวยิง (เวลาจริง ไม่ช้าตาม FINAL BLOW) */
    const jolt = () => {
      if (!sk) return;
      const amp = [40, -26, 18, -12, 7, -4, 0].map((v) => v * sk * (low ? 0.6 : 1));
      const at = (v: number, i: number) => [u.x * v + (i % 2 ? 0.35 : -0.35) * n.x * v, u.y * v + (i % 2 ? 0.35 : -0.35) * n.y * v].map((x) => `${x.toFixed(1)}px`);
      const opt = { duration: 620, easing: 'ease-out' } as const;
      jolts = [el, canvas, floor].map((q) => q.animate([{ translate: '0 0' }, ...amp.map((v, i) => ({ translate: at(v, i).join(' '), offset: 0.05 + (i / 6) * 0.95 }))], opt));
      if (main) jolts.push(main.animate([{ transform: 'none' }, ...amp.map((v, i) => ({ transform: `translate(${at(v, i).join(',')}) scale(${(1 + 0.05 * sk * Math.exp(-i / 1.6)).toFixed(4)})`, offset: 0.05 + (i / 6) * 0.95 }))], opt));
      for (const a of jolts) (a as Animation & { _noSlow?: boolean })._noSlow = true;
    };

    // ส่งภาพทุกแผ่นเข้าการ์ดจอก่อนฉากเริ่ม (ไม่งั้นสะดุดตอนวาดดาบ/ลำแสงครั้งแรก)
    const all = [violet, deep, gold, waveV, waveG, streakV, streakG, crust, shade, beamImg, metal, shine, ...(low ? [] : [sheen(0.5)]), ...crystals, ...rocks];
    let warmed = 0;
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const t = Number(anim.currentTime ?? 0) - p.delay;
      for (const [k, cv] of [
        [bc, floor],
        [fc, canvas],
      ] as const) {
        k.setTransform(1, 0, 0, 1, 0, 0);
        k.globalAlpha = 1;
        k.clearRect(0, 0, cv.width, cv.height);
      }
      if (t <= 0 && warmed < all.length) {
        const img = all[warmed++]!;
        for (const k of [bc, fc]) {
          k.globalAlpha = 0.004;
          k.drawImage(img, 0, 0, 8, 8);
        }
      }
      if (t <= 0 || t >= END) return;
      const r = rel(t);
      const pull = ease(fall(t)) ** 1.5;
      C[0] = mix(Cs[0], Cm[0], pull);
      C[1] = mix(Cs[1], Cm[1], pull);
      const h = t - M.hit;
      if (h >= 0) {
        const now = performance.now();
        if (hr < 0) {
          hr = 0;
          jolt();
        } else hr += Math.min(30, now - last);
        last = now;
      }
      const split = h - MAGNA_HOLD;
      const out = seg(h, 700, 1350);
      const z = cam(t);
      for (const [k, q] of [
        [bc, resB],
        [fc, res],
      ] as const) {
        k.setTransform(q * z, 0, 0, q * z, q * S.x * (1 - z), q * S.y * (1 - z));
        k.globalCompositeOperation = 'lighter';
        k.lineJoin = 'miter';
      }
      const g = grow(t);
      const b = beat(t);
      /** ลำแสงยังอยู่ไหม: เดินเวลาจริงหลังโดน */
      const beamClock = r < 0 ? 0 : hr < 0 ? r : FLY + hr;
      const beamA = r < 0 ? 0 : hr < 0 ? 1 : 1 - seg(hr, 620, 860);

      // ================ พื้น (ใต้การ์ด) ================
      c = bc;
      const lit = clamp(0.5 + 0.7 * plant(t) + 0.4 * g + 0.6 * b);
      blob(deep, S.x, S.y, L * 2.6, 0.45 * seg(t, 200, 700) * (1 - out) * lit);
      blob(deep, C[0], C[1], L * 3, 0.5 * g * (1 - out) * (1 - 0.6 * hush(t)));
      const k0 = outCubic(lin(t, M.plant, M.plant + 380)) * 0.7 + 0.3 * g;
      for (const k of cracks) {
        crack(k.main, t < M.plant ? 0 : k0, 1.5, 1 - out, lit);
        crack(k.twig, lin(t, M.plant + 200, M.plant + 700), 1, 1 - out, lit);
      }
      for (const q of under) crack(q, g, 1.3, 1 - out, lit);
      // แนวยิงไถพื้น
      if (r > 0) {
        const f = hr < 0 ? lin(r, 0, FLY) : 1;
        const cool = hr < 0 ? 1 : 0.35 + 0.65 * Math.exp(-Math.max(0, hr - 500) / 700);
        const shut = 1 - seg(h, 760, 1300);
        for (const q of spurs) if (f > q.k) crack(q.pts, hr < 0 ? 0.4 : outCubic(hr / 260), 1.3, shut, 0.9);
        const part = cut(trench, f);
        c.globalCompositeOperation = 'source-over';
        line(part, L * 0.085, 0.9 * shut, '#08020f');
        c.globalCompositeOperation = 'lighter';
        line(part, L * 0.14, 0.2 * shut * cool, 'rgb(126,34,206)');
        line(part, L * 0.05, 0.5 * shut * cool, 'rgb(130,50,210)');
        line(part, L * 0.016, 0.9 * shut * cool, 'rgb(255,190,90)');
      }
      if (hr >= 0) {
        const heat = 0.55 + 1.3 * Math.exp(-hr / 420);
        for (const q of crater) crack(q, outCubic(hr / 190), 2.2, 1 - seg(h, 700, 1250), heat);
      }

      // ================ หน้าการ์ด ================
      c = fc;
      // ดาบปัก: คลื่นกระแทก + หินกระเด็น
      const pk = t - M.plant;
      if (pk > 0 && pk < 620) {
        const v = pk / 620;
        const e = outCubic(v);
        ring(G, L * (0.15 + 1.5 * e), (1 - v) ** 1.7, waveV);
        blob(gold, G[0], G[1], L * (0.5 + 0.9 * e), 0.9 * (1 - v) ** 3);
        blob(violet, G[0], G[1], L * (1 + 1.6 * e), (1 - v) ** 2);
        for (let i = 0; i < (low ? 10 : 26); i++) {
          const a = rnd(i, 80) * TAU;
          const R = L * (0.1 + (0.3 + 0.8 * rnd(i, 81)) * e);
          chip((i % 3 ? rocks : crystals)[i % 4]!, G[0] + Math.cos(a) * R, G[1] + Math.sin(a) * R - L * 0.25 * Math.sin(v * Math.PI), L * (0.03 + 0.07 * rnd(i, 82)) * (1 + 0.8 * Math.sin(v * Math.PI)), a + v * 6, 1 - v * v);
        }
      }
      drawSword(t, 1 - seg(h, 620, 950));

      // หินวนเข้าไปอัดเป็นดาว (ไกลก่อน ดาวคั่น แล้วใกล้)
      const rockAt = (front: boolean) => {
        for (const q of bits) {
          const v = (t - q.born) / q.life;
          if (v <= 0 || v >= 1) continue;
          const pull = v ** 1.7;
          const a = q.a + q.turn * pull + v * 0.5;
          if (Math.sin(a) < 0 !== front) continue;
          const R = mix(q.R, starR(t) * 0.9, pull);
          const [x, y] = swirl(a, R);
          const near = 1 + 0.45 * (front ? 1 : -0.6) * Math.abs(Math.sin(a));
          const [bx, by] = swirl(a - 0.16, R * 1.03);
          dart(streakV, x, y, Math.atan2(y - by, x - bx), Math.hypot(x - bx, y - by) * 2.6 * pull, q.size * 0.9, v * 0.6);
          chip(q.img, x, y, q.size * near * Math.min(1, v * 5) * (1 - 0.45 * pull), q.a + v * 6, 1);
        }
      };
      const orbAt = (front: boolean) => {
        for (let i = 0; i < hits; i++) {
          const o = orbPos(i, t);
          if (o.k <= 0 || r > 0 || o.front !== front) continue;
          const pop = kick(t - orbs[i]!.at, 40);
          const [bx, by] = orbPos(i, t - 22).p;
          const sz = L * (0.2 + 0.14 * (1 - o.k)) * (1 + pop) * (1 - 0.75 * fall(t));
          dart(streakG, o.p[0], o.p[1], Math.atan2(o.p[1] - by, o.p[0] - bx), Math.hypot(o.p[0] - bx, o.p[1] - by) * 4 + 4, sz * 0.5, 0.95);
          blob(gold, o.p[0], o.p[1], sz * 1.5, o.k * 3);
          blob(violet, o.p[0], o.p[1], sz * 2.4, o.k * 1.2);
        }
      };
      if (r < 0) {
        rockAt(false);
        orbAt(false);
        drawStar(t, 1);
        rockAt(true);
        orbAt(true);
        // ใบที่ฮิตถึงดาว / ชีพจร: วงพลังหดเข้า → กระแทกออก
        orbs.forEach((o) => {
          const v = (t - o.at) / 300;
          if (v > 0 && v < 1) ring(C, L * (0.1 + 0.55 * outCubic(v)), (1 - v) ** 1.8, waveG);
        });
        M.pulses.forEach((at, i) => {
          const pre = lin(t, at - 150, at);
          const v = (t - at) / 380;
          if (pre > 0 && v < 0) ring(C, L * mix(1.7, 0.3, pre * pre), 0.5 * pre, waveV);
          if (v >= 0 && v < 1) {
            ring(C, L * (0.3 + (0.8 + 0.35 * i) * outCubic(v)), (1 - v) ** 1.6, i === 2 ? waveG : waveV);
            blob(violet, C[0], C[1], L * (1.4 + 1.6 * outCubic(v)), 0.8 * (1 - v) ** 2);
          }
        });
        // เส้นพลังพุ่งเข้าดาว ถี่ขึ้นเรื่อย ๆ · ตอนยุบ = ทุกอย่างถูกดูดเข้าจุดเดียว
        const f = fall(t);
        const suck = Math.max(0.6 * g, 1.2 * Math.sin(Math.min(1, f) * Math.PI)) * (1 - hush(t));
        for (let i = 0; i < (low ? 24 : 90); i++) {
          if (rnd(i, 90) > 0.25 + suck) continue;
          const q = (rnd(i, 91) + t / (280 + 200 * rnd(i, 92))) % 1;
          const a = rnd(i, 93) * TAU;
          const R = L * (0.5 + 1.7 * rnd(i, 94)) * (1 - q * q) + starR(t);
          dart(i % 4 ? streakV : streakG, C[0] + Math.cos(a) * R, C[1] + Math.sin(a) * R, a + Math.PI, L * (0.15 + 0.5 * q), 14, Math.sin(q * Math.PI) * suck);
        }
        if (f > 0 && f < 1) ring(C, L * mix(1.9, 0.04, ease(f)), 0.6 * Math.sin(f * Math.PI), waveG);
        // เงียบ: เหลือจุดสว่างจุดเดียว สั่นถี่
        const s = hush(t);
        if (s > 0) {
          const tw = 0.85 + 0.15 * Math.sin(t / 7);
          blob(violet, C[0], C[1], L * 0.5 * tw, s);
          blob(gold, C[0], C[1], L * 0.16, s);
          for (const q of [0, 1, 2, 3]) dart(streakG, C[0], C[1], ang + (q * Math.PI) / 2 + Math.PI, L * (q % 2 ? 0.55 : 0.28) * tw * seg(t, M.hush, M.release), 12, s);
        }
      }

      // ================ ยิง ================
      if (beamA > 0) {
        const f = hr < 0 ? lin(r, 0, FLY) ** 0.85 : 1;
        const len = reach * f;
        const swell = hr < 0 ? 0.7 + 0.5 * kick(r, 45) : (1 + 0.45 * Math.exp(-hr / 130)) * (1 - 0.25 * seg(hr, 200, 620));
        const wide = L * 0.25 * swell * (1 + 0.05 * Math.sin(beamClock / 13)) * (0.15 + 0.85 * beamA);
        drawBeam(beamClock, len, wide, beamA);
        // ปากกระบอก
        const m = Math.exp(-beamClock / 220);
        const flick = 0.9 + 0.1 * Math.sin(beamClock / 11);
        blob(violet, C[0], C[1], L * (1.5 + 1.8 * m) * flick, beamA);
        blob(gold, C[0], C[1], L * (0.75 + 1.3 * m) * flick, beamA);
        for (let i = 0; i < (low ? 14 : 38); i++) {
          const q = (rnd(i, 100) + beamClock / 210) % 1;
          const a = ang + Math.PI + (rnd(i, 101) - 0.5) * 2.7;
          const R = L * (0.15 + 0.95 * rnd(i, 102)) * outCubic(q);
          dart(i % 3 ? streakV : streakG, C[0] + Math.cos(a) * R, C[1] + Math.sin(a) * R, a, L * 0.35 * (1 - q), 15, (1 - q) * beamA);
        }
        // หัวลำแสง: คลื่นหน้า
        if (hr < 0) {
          const e: Pt = [C[0] + u.x * len, C[1] + u.y * len];
          blob(gold, e[0], e[1], L * 0.9, 1);
          blob(violet, e[0], e[1], L * 1.5, 1);
          for (const s of [-1, 1]) dart(streakV, e[0], e[1], ang + s * 0.45, L * 0.8, 40, 0.9);
        }
      }
      // วงแรงถีบ 2 วงคร่อมลำแสง
      if (r > 0)
        for (const [born, far] of [
          [0, 0.12],
          [70, 0.4],
        ] as const) {
          const v = lin(beamClock, born, born + 460);
          if (v <= 0 || v >= 1) continue;
          const o: Pt = [C[0] + u.x * reach * far, C[1] + u.y * reach * far];
          put(waveV, o[0], o[1], ang, L * (0.25 + 0.55 * outCubic(v)), L * (0.8 + 2.2 * outCubic(v)), (1 - v) ** 1.5);
        }

      // ================ ที่ไลฟ์ ================
      if (hr >= 0) {
        // เฟรมปะทะ: ดำวูบ เหลือแต่ลำแสง
        const black = flash < 1 ? 0 : 1 - seg(hr, 40, 78);
        if (black > 0) {
          c.save();
          c.setTransform(1, 0, 0, 1, 0, 0);
          c.globalCompositeOperation = 'source-over';
          c.globalAlpha = 0.9 * black;
          c.fillStyle = '#05010d';
          c.fillRect(0, 0, boardW * res, H * res);
          c.restore();
          c.globalCompositeOperation = 'lighter';
          drawBeam(beamClock, reach, L * 0.33, 1);
          blob(violet, C[0], C[1], L * 1.5, black);
          blob(gold, C[0], C[1], L * 0.95, black);
        }
        const pop = Math.exp(-Math.max(0, hr - 50) / 130) * seg(hr, 38, 62) * flash;
        blob(violet, T[0], T[1], L * 8, 0.8 * pop);
        blob(gold, T[0], T[1], L * 4, 0.9 * pop);
        // ลำแสงกดที่ไลฟ์: แสงบาน + สะเก็ดย้อนกลับ
        blob(violet, T[0], T[1], L * (2.2 + 0.2 * Math.sin(hr / 14)), beamA);
        blob(gold, T[0], T[1], L * (1.15 + 0.12 * Math.sin(hr / 9)), beamA);
        for (let i = 0; i < (low ? 24 : 84); i++) {
          const q = (rnd(i, 110) + hr / (190 + 160 * rnd(i, 111))) % 1;
          const a = ang + Math.PI + (rnd(i, 112) - 0.5) * 4.4;
          const R = L * (0.12 + 1.5 * rnd(i, 113)) * outCubic(q);
          dart(i % 3 ? streakG : streakV, T[0] + Math.cos(a) * R, T[1] + Math.sin(a) * R, a, L * (0.3 + 0.5 * rnd(i, 114)) * (1 - q), 18 * (1 - 0.5 * q), (1 - q) * beamA);
        }
        for (const [born, big, img] of [
          [10, 2.6, waveG],
          [150, 2, waveV],
          [330, 1.6, waveV],
        ] as const) {
          const v = lin(hr, born, born + 620);
          if (v > 0 && v < 1) ring(T, L * big * outCubic(v), (1 - v) ** 1.4, img);
        }
        // เศษกระเด็นออก แล้วถูกดูดกลับเข้าหลุม → ระเบิดเป่าออกอีกครั้ง
        const suck = seg(hr, 760, 2900);
        const late = Math.max(0, split) / 220;
        for (let i = 0; i < (low ? 18 : 62); i++) {
          const a = rnd(i, 120) * TAU + 2.4 * suck ** 2;
          const far = L * (0.35 + 1.5 * rnd(i, 121));
          const R = far * outCubic(hr / 480) * (1 - 0.8 * suck) + L * 1.7 * late * (0.4 + rnd(i, 122));
          const sz = L * (0.035 + 0.12 * rnd(i, 123) ** 3) * (1 + 0.5 * late) * (1 - 0.35 * suck);
          chip((i % 3 ? rocks : crystals)[i % 4]!, T[0] + Math.cos(a) * R, T[1] + Math.sin(a) * R, sz, rnd(i, 124) * TAU + hr / 420 + late * 3, 1 - late);
        }
        // ไลฟ์ยุบเป็นหลุมดำ
        const tense = seg(hr, 700, 1500) * (1 - lin(split, -36, 0));
        if (tense > 0 && split < 0) {
          const pulse = 1 + 0.06 * Math.sin(hr / 60) + 0.25 * lin(h, 0, MAGNA_HOLD);
          const R = L * 0.2 * tense * pulse;
          blob(deep, T[0], T[1], R * 9, 0.8 * tense);
          for (let i = 0; i < (low ? 26 : 90); i++) {
            const q = (rnd(i, 130) + hr / (520 + 420 * rnd(i, 131))) % 1;
            const a = rnd(i, 132) * TAU + 2.6 * q * q;
            const d = mix(L * (0.8 + 0.9 * rnd(i, 133)), R, q ** 1.5);
            dart(i % 4 ? streakV : streakG, T[0] + Math.cos(a) * d, T[1] + Math.sin(a) * d, a + Math.PI - 0.7 * (1 - q), L * (0.12 + 0.4 * q), 12, Math.sin(q * Math.PI) * tense);
          }
          c.save();
          c.globalCompositeOperation = 'source-over';
          c.globalAlpha = tense;
          c.fillStyle = '#030008';
          c.beginPath();
          c.arc(T[0], T[1], R, 0, TAU);
          c.fill();
          c.restore();
          put(waveG, T[0], T[1], hr / 300, (R * 2.16) / RING_AT, (R * 2.16) / RING_AT, tense);
          put(waveV, T[0], T[1], ang + 1.3 + hr / 2400, (R * 5.4) / RING_AT, (R * 1.5) / RING_AT, tense);
        }
        // ระเบิด: ตรงกับระเบิดไลฟ์ (FINISHER_BLAST)
        if (split > 0) {
          const v = lin(split, 0, 640);
          const B = outCubic(v);
          const f = mix(1, flash, 0.6);
          ring(T, L * 3.6 * B, (1 - v) ** 1.3, waveG);
          ring(T, L * 2.5 * outCubic(lin(split, 90, 640)), (1 - v) ** 1.3 * seg(split, 90, 130), waveV);
          blob(violet, T[0], T[1], L * (1.2 + 4.6 * B), 0.85 * (1 - v) ** 1.3 * f);
          blob(gold, T[0], T[1], L * (0.6 + 2.6 * B), 0.9 * (1 - v) ** 1.9 * f);
          for (let i = 0; i < (low ? 26 : 90); i++) {
            const a = rnd(i, 140) * TAU;
            const R = L * (0.2 + 2.2 * rnd(i, 141)) * B;
            dart(i % 2 ? streakV : streakG, T[0] + Math.cos(a) * R, T[1] + Math.sin(a) * R, a, L * 0.45 * (1 - v), 15, (1 - v) * 1.3);
          }
          // ธุลีร่วงลง
          for (let i = 0; i < (low ? 26 : 110); i++) {
            const q = (split - 80 - 120 * rnd(i, 150)) / (700 + 520 * rnd(i, 151));
            if (q <= 0 || q >= 1) continue;
            const a = rnd(i, 152) * TAU;
            const R = L * (0.2 + 1.6 * rnd(i, 153)) * outCubic(q * 2.4);
            const x = T[0] + Math.cos(a) * R + Math.sin(q * 7 + i) * 14;
            const y = T[1] + Math.sin(a) * R * 0.75 + L * 0.75 * q * q;
            blob(i % 3 ? violet : gold, x, y, 22, (1 - lin(q, 0.1, 0.55)) * 0.8);
            c.globalCompositeOperation = 'source-over';
            c.globalAlpha = (1 - q) * 0.85;
            c.fillStyle = i % 2 ? '#a99bb8' : '#5d4d70';
            const sz = 2 + 3.2 * rnd(i, 154);
            c.fillRect(x - sz / 2, y - sz / 2, sz, sz);
            c.globalCompositeOperation = 'lighter';
          }
        }
      }
      for (const k of [bc, fc]) {
        k.globalAlpha = 1;
        k.globalCompositeOperation = 'source-over';
      }
    };
    raf = requestAnimationFrame(draw);
    const swap = setTimeout(p.onSwap, p.delay);
    anim.onfinish = p.onDone;
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(swap);
      clearTimeout(camOn);
      board?.cancel();
      for (const a of jolts) a.cancel();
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
        style={{ opacity: 0, background: 'radial-gradient(ellipse at 50% 55%, #1f0f33 0%, #0b0515 55%, #020006 100%)' }}
      />
      <canvas ref={ground} className="pointer-events-none fixed inset-0 z-[41] h-full w-full" />
      <div
        ref={cardRef}
        data-ng-dom=""
        className="pointer-events-none fixed z-[42] rounded-lg"
        style={{ left: p.cx - p.w / 2, top: p.cy - p.h / 2, width: p.w, height: p.h, ...(p.hidden ? { opacity: 0 } : {}) }}
      >
        <div ref={auraRef} className="absolute inset-0 rounded-lg" style={{ opacity: 0, boxShadow: '0 0 34px 10px rgba(168,85,247,0.85), 0 0 90px 24px rgba(88,28,135,0.5)' }} />
        {p.children}
      </div>
      <canvas ref={front} className="pointer-events-none fixed inset-0 z-[43] h-full w-full" />
    </>
  );
}

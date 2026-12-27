/**
 * ท่าปิดเกมของ สี่ขุนนางมารแห่งดินนรก แม็กนาไมเซอร์ (BS38-X02): "ดาบเดียวคืนธุลี"
 * สนามมืดโทนม่วง พื้นร้าว → ผนึกหกเหลี่ยม 3 ดวงติดทีละดวง (Triple U Trigger) → แตกเป็นเศษผลึก/หิน หมุนมาหลอมเป็นดาบทองยักษ์ ผนึก 3 ดวงกลายเป็นอัญมณี 3 เม็ดบนโกร่ง
 * → เงื้อสุด ชาร์จพลัง 3 จังหวะ → เงียบวูบ → ฟันครั้งเดียว โดนไลฟ์ = จอดำวูบ + รอยฟันขาวผ่าจอ + คลื่นกระแทก (วิ่งตามเวลาจริง ไม่ช้าตาม FINAL BLOW) แนวฟันผ่าพื้นไปถึงไลฟ์ → รอยเส้นบางค้างอยู่ (ช่วงจอสโลว์) → แยกออกระเบิดม่วงทอง เศษร่วงเป็นเถ้า
 *
 * ข้อตกลงเดียวกับซาจิตโต้ (เจ้าของโปรเจกต์กำหนด): ดาบ = ดาบทองในภาพการ์ด (magnaSword.ts · เจ้าของโปรเจกต์เลือกแบบ A) มีพลังม่วงเรือง · ห้ามเคลื่อนไหวแข็ง · มาแค่การ์ดเอก
 * ทุกอย่างเป็นฟังก์ชันของเวลาในแอนิเมชันการ์ด (FINAL BLOW ทำให้ช้าลง = ฉากช้าตาม)
 */
import { useLayoutEffect, useRef } from 'react';
import { FINISHER_MS, MAGNA_HOLD, MAGNA_MS as M } from '../finishers';
import { flashScale, lightFx, shakeScale } from '../gfx';
import { clamp, ease, glowSprite, kick, lin, mix, outBack, outCubic, rnd, seg, sprite, streakSprite, TAU, type FinisherHit, type FinisherProps, type Pt } from './finisherKit';
import { GEMS, GX, half, metalSprite, SH, shadowSprite, sheenPainter, swordGlowSprite, TX } from './magnaSword';

/** ปล่อย → คมดาบผ่านไลฟ์ (ms) / พื้นเริ่มแยกหลังปล่อยกี่ ms */
const SWING = M.hit - M.release;
const RIFT = 90;
/** ระยะบนใบดาบที่ฟันโดนไลฟ์ (0 = โกร่ง → 1 = ปลาย) */
const BITE = 0.78;

/** เศษผลึก / หิน: เหลี่ยมมีแสงด้านเดียว */
export const shardSprite = (seed: number, crystal: boolean, colors?: string[]) =>
  sprite(72, 72, (g) => {
    g.translate(36, 36);
    const n = crystal ? 5 : 6;
    const pts: Pt[] = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * TAU + (rnd(seed, i) - 0.5) * 0.7;
      const r = 17 + 13 * rnd(seed, i + 9);
      return [Math.cos(a) * r * (crystal ? 0.55 : 0.95), Math.sin(a) * r * (crystal ? 1.12 : 0.9)];
    });
    const mid: Pt = [(rnd(seed, 30) - 0.5) * 9, (rnd(seed, 31) - 0.5) * 12];
    const tones = colors ?? (crystal ? ['#f0d9ff', '#c084fc', '#8b3fe0', '#5b1fa8', '#a855f7'] : ['#8d7a9c', '#5c4b6b', '#3a2d49', '#2a1f38', '#4b3c5b', '#6d5a7e']);
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % n]!;
      g.fillStyle = tones[i % tones.length]!;
      g.strokeStyle = g.fillStyle;
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(mid[0], mid[1]);
      g.lineTo(a[0], a[1]);
      g.lineTo(b[0], b[1]);
      g.closePath();
      g.fill();
      g.stroke();
    });
  });

/** คลื่นกระแทก: ขอบนอกคม ด้านในฟุ้งเป็นริ้วตามแนวรัศมี (ขอบวงอยู่ที่ RING_AT ของภาพ) */
export const RING_AT = 0.88;
export const waveSprite = (rgb: string) =>
  sprite(320, 320, (g) => {
    const im = g.createImageData(320, 320);
    const [cr, cg, cb] = rgb.split(',').map(Number) as [number, number, number];
    const rays = Array.from({ length: 181 }, (_, i) => 0.35 + 0.65 * rnd(i % 180, 7));
    for (let y = 0; y < 320; y++)
      for (let x = 0; x < 320; x++) {
        const d = Math.hypot(x - 159.5, y - 159.5) / 160;
        if (d > 1 || d < 0.3) continue;
        const a = ((Math.atan2(y - 159.5, x - 159.5) + Math.PI) / TAU) * 180;
        const i = Math.floor(a) % 180;
        const ray = mix(rays[i]!, rays[i + 1]!, ease(a - Math.floor(a)));
        const e = d - RING_AT;
        const rim = Math.exp(-((e / (e > 0 ? 0.022 : 0.03)) ** 2));
        const tail = e < 0 ? Math.exp(e / (0.05 + 0.13 * ray)) * 0.55 * ray : Math.exp(-e / 0.03) * 0.5;
        const o = (y * 320 + x) * 4;
        const w = clamp(rim * 0.95) * 0.62;
        im.data[o] = mix(cr, 255, w);
        im.data[o + 1] = mix(cg, 250, w);
        im.data[o + 2] = mix(cb, 240, w);
        im.data[o + 3] = 255 * clamp(rim * (0.3 + 0.7 * ray) + tail) * ease((d - 0.3) / 0.25) * ease((1 - d) / 0.04);
      }
    g.putImageData(im, 0, 0);
  });
/** รอยฟันยักษ์: เสี้ยวแหลมสองปลาย แกนขาว → ทอง → ม่วง ไล่เนียน */
const slashSprite = () =>
  sprite(384, 96, (g) => {
    const im = g.createImageData(384, 96);
    for (let y = 0; y < 96; y++)
      for (let x = 0; x < 384; x++) {
        const k = (x - 191.5) / 192;
        const wd = (1 - k * k) ** 1.15;
        const v = Math.abs(y - 47.5) / 48 / Math.max(0.02, wd);
        if (v >= 1) continue;
        const o = (y * 384 + x) * 4;
        const white = ease((0.42 - v) / 0.2);
        const gold = ease((0.62 - v) / 0.24);
        im.data[o] = mix(mix(132, 255, gold), 255, white);
        im.data[o + 1] = mix(mix(48, 186, gold), 253, white);
        im.data[o + 2] = mix(mix(246, 84, gold), 244, white);
        im.data[o + 3] = 255 * ease((1 - v) / 0.62);
      }
    g.putImageData(im, 0, 0);
  });

const PURPLE = '168,85,247';
const GOLD = '255,190,70';

export function MagnaFinisher(p: FinisherProps) {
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
    const { target } = p;
    const END = FINISHER_MS.magna.end;

    // ---- ที่ยืนฟัน: กลางสนามฝั่งผู้โจมตี หันหัวไปหาเป้า ----
    const down = target.y > p.cy ? 1 : -1;
    const S = { x: mix(p.cx, boardW / 2, 0.8), y: H / 2 - down * H * 0.27 };
    const dist = Math.hypot(target.x - S.x, target.y - S.y) || 1;
    const u = { x: (target.x - S.x) / dist, y: (target.y - S.y) / dist };
    const n = { x: -u.y, y: u.x };
    const ang = Math.atan2(u.y, u.x);
    const scale = Math.min(1.9, (H * 0.27) / p.h);
    const aim = (Math.atan2(-down * u.x, Math.abs(u.y)) * 180) / Math.PI;
    const L = Math.min(boardW * 0.27, H * 0.36);
    const cw = p.w * scale;
    const ch = p.h * scale;
    /** ความยาวใบดาบ (โกร่ง → ปลาย) */
    const BL = Math.min(L * 1.62, dist * 0.9);

    const pt = (lat: number, fwd: number): Pt => [S.x + n.x * lat + u.x * fwd, S.y + n.y * lat + u.y * fwd];
    const rel = (t: number) => t - M.release;
    const last = M.seals[2]!;

    // ---- ฟังก์ชันเวลาของทั้งฉาก ----
    /** ฟัน 0 → 1 (1 = คมดาบอยู่บนไลฟ์): ออกตัวหนักแล้วเร่งจนเร็วสุดตอนโดน */
    const POW = 2.2;
    /** ใบดาบออกตัวช้ากว่ามือกี่ ms (มือ + ตัวพุ่งนำ ใบดาบสะบัดตาม = ไม่ใช่เข็มนาฬิกาหมุน) */
    const LAG = 20;
    const swing = (t: number) => Math.pow(lin(t, M.release + LAG, M.hit), POW);
    /** ตัวการ์ด + มือที่กำดาบ: พุ่งทันทีที่ปล่อย */
    const HAND = 1.35;
    const hand = (t: number) => Math.pow(lin(t, M.release, M.hit), HAND);
    /** หลังโดน: ไหลต่อด้วยความเร็วเดิมแล้วค่อยหมดแรง (ห้ามหยุดกึกที่เป้า = แข็ง) · คืนค่าเป็นสัดส่วนของช่วงก่อนโดน */
    const follow = (t: number, tau: number, pow = HAND) => (t <= M.hit ? 0 : ((pow * tau) / SWING) * (1 - Math.exp(-(t - M.hit) / tau)));
    /** มุมดาบเทียบแนวไปหาเป้า (rad, + = ไปทางขวาของการ์ด) */
    const windup = (t: number) => {
      const up = 0.2 + 0.035 * Math.sin(t / 260);
      const lift = lin(t, M.raise, M.freeze);
      // โยกไปหน้านิดก่อนเหวี่ยงขึ้น · นิ่งแล้วยังง้างต่อช้า ๆ
      return up - 0.16 * Math.sin(Math.min(1, lift * 2.2) * Math.PI) * (lift < 0.46 ? 1 : 0) + (1.72 - up) * ease((lift - 0.12) / 0.88) + 0.17 * ease(lin(t, M.freeze, M.release));
    };
    const A0 = windup(M.release);
    const theta = (t: number) => (rel(t) < 0 ? windup(t) : A0 * (1 - swing(t) - follow(t, 42, POW)));
    /** ความเร็วเหวี่ยง 0–1 (ใบดาบ = เหล็กตรง ห้ามงอ: เจ้าของโปรเจกต์ทักว่าดูนุ่ม · ความแรงมาจากจังหวะ + ภาพซ้อน + แสงโค้ง) */
    const speed = (t: number) => clamp(Math.abs(theta(t) - theta(t - 16)) / 0.22);
    /** ชาร์จ 0 → 1 (ง้างสุด → เงียบวูบก่อนฟัน) + ชีพจร 3 จังหวะ */
    const charge = (t: number) => lin(t, M.freeze - 80, M.hush);
    const hush = (t: number) => seg(t, M.hush, M.hush + 45);
    const beat = (t: number) => M.pulses.reduce((a, at, i) => a + kick(t - at, 26) * (0.55 + i * 0.25), 0);
    const strain = (t: number) => (rel(t) >= 0 ? 0 : (0.5 * seg(t, M.raise + 120, M.freeze) + 1.5 * charge(t) ** 1.5) * (1 - hush(t)));
    /** แรงกระแทกของผนึกแต่ละดวง (หนักขึ้นเรื่อย ๆ) */
    const thump = (t: number) => M.seals.reduce((a, at, i) => a + kick(t - at, 34) * (0.5 + i * 0.25), 0);
    const cam = (t: number) => {
      const r = rel(t);
      const push = 0.05 * seg(t, 0, 900) + 0.05 * seg(t, M.shatter, M.raise) + 0.07 * seg(t, M.raise, M.release) + 0.022 * thump(t) + 0.05 * charge(t) ** 2 + 0.022 * beat(t);
      if (r < 0) return 1 + push;
      return 1 + 0.17 * Math.exp(-((r / 170) ** 2)) + 0.05 * seg(r, 70, SWING) * (1 - seg(t, M.hit + 420, M.hit + 900));
    };
    /** แนวฟันอยู่ห่างที่ยืนเท่าไร: ถอยเข้าหาสนามจากเป้า (เป้าชิดขอบจอ รอยฟันจะตกขอบ) */
    const end = dist - L * 0.12;
    /** โกร่งดาบตอนโดน: การ์ดพุ่งเข้าไปจนใบดาบช่วง BITE อยู่บนไลฟ์พอดี */
    const reach = end - BL * BITE;
    /** จุดโกร่งดาบ */
    const pivotAt = (t: number): [number, number] => {
      const lift = seg(t, M.raise, M.freeze);
      const fwd0 = mix(ch * 0.22, -ch * 0.1 - L * 0.1, lift);
      const s = hand(t);
      // มือวาดโค้งออกข้างตัว ไม่ลากผ่านหน้าการ์ด
      return [mix(cw * 0.56, cw * 0.14, s) + cw * 0.3 * Math.sin(s * Math.PI) - cw * 0.5 * follow(t, 36), mix(fwd0, reach, s) + ch * 0.1 * follow(t, 32) + (rel(t) < 0 ? 5 * Math.sin(t / 330) * (1 - lift) : 0)];
    };

    // ---- การ์ด ----
    const pose = (t: number) => {
      const r = rel(t);
      const s = hand(t);
      const rise = outBack(lin(t, 0, 820), 0.9);
      const home = seg(t, M.hit + 1000, END);
      const on = rise * (1 - home);
      const lift = seg(t, M.raise, M.freeze);
      // ลำตัวนำดาบ: บิดออกก่อน ดาบตามมาทีหลัง
      const body = r < 0 ? 0 : ease(lin(r, 0, SWING * 0.7));
      const wind = lift * (1 - body);
      const after = follow(t, 48);
      const float = seg(t, 700, 1100) * (1 - home) * (r < 0 ? 1 - lift : seg(t, M.hit + 420, M.hit + 900));
      const jit = strain(t) * 1.6;
      const back = -L * 0.17 * wind - L * 0.05 * seg(t, M.freeze, M.release) * (1 - body);
      const dash = r < 0 ? 0 : (reach - ch * 0.55) * (s + 0.1 * after);
      const c = mix(1, cam(t), on);
      const fwd = (back + dash + Math.sin(t / 380) * 5 * float + jit * Math.sin(t * 0.2)) * c * on;
      const lat = (cw * (-0.1 * wind + 0.12 * body * (1 - s) - 0.16 * after) + jit * Math.sin(t * 0.27 + 1)) * c * on;
      // ย่อตัวตอนง้าง → ยืดตัวตอนพุ่ง
      const sc = mix(1, scale, on) * c * (1 + 0.025 * thump(t) - 0.05 * wind + 0.12 * Math.sin(body * Math.PI) + 0.06 * s * (1 - home));
      const pitch = 20 * wind - 30 * Math.sin(body * Math.PI) - 8 * s * (1 - home) + 20 * Math.sin(lin(t, 0, 820) * Math.PI);
      const yaw = 30 * wind - 38 * body * (1 - home) * (1 - 0.6 * seg(t, M.hit + 200, M.hit + 700)) + 4 * Math.sin(t / 560) * float;
      const lying = 90 * (1 - ease(lin(t, 0, 520))) * (p.startLying ? 1 : 0) + 90 * home * (p.endLying ? 1 : 0);
      const roll = lying + aim * on + 13 * wind - (15 * body + 9 * after) * (1 - home) * (1 - 0.7 * seg(t, M.hit + 250, M.hit + 800)) + 1.2 * Math.sin(t / 470) * float;
      return `translate(${((S.x - p.cx) * on + n.x * lat + u.x * fwd).toFixed(2)}px,${((S.y - p.cy) * on + n.y * lat + u.y * fwd).toFixed(2)}px) perspective(900px) rotate3d(${n.x},${n.y},0,${pitch.toFixed(2)}deg) rotate3d(${u.x},${u.y},0,${yaw.toFixed(2)}deg) rotate(${roll.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
    };
    const FR = Math.round(END / 9);
    const anim = el.animate(
      Array.from({ length: FR + 1 }, (_, i) => ({ transform: pose((i / FR) * END), opacity: 1 })),
      { duration: END, delay: p.delay, easing: 'linear', fill: p.hidden ? 'forwards' : 'both' },
    );
    const hit: FinisherHit = { x: target.x, y: target.y, anim, time: p.delay + M.hit, dir: ang };
    p.onStart(hit);

    // กระดาน: ซูมตามกล้อง + กระแทกตามผนึก/ดาบ · จบก่อนกระทบ ให้จอสั่นของ FINAL BLOW ทำต่อ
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
            const z = 1 + (cam(t) - 1) * 0.55 * sk * (1 - seg(t, M.hit - 90, M.hit));
            const s = (6 * thump(t) + 2.6 * strain(t) + 7 * beat(t) + 10 * kick(rel(t) - RIFT, 40) * (1 - seg(t, M.hit - 60, M.hit))) * sk;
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
      fade(darkRef.current, [[0, 0], [650, 0.82], [M.shatter, 0.84], [M.freeze, 0.95], [M.release, 0.96], [M.hit, 0.86], [M.hit + 560, 0.66], [END - 250, 0], [END, 0]]),
      fade(auraRef.current, [[0, 0], [M.seals[0]!, 0.35], [M.shatter, 0.6], [M.freeze, 0.7], [M.hush, 1], [M.release + 150, 1], [M.hit + 560, 0.3], [END - 300, 0], [END, 0]]),
    ];

    // ---- ภาพที่วาดไว้ก่อน ----
    const violet = glowSprite(PURPLE);
    const deep = glowSprite('109,40,217', 0.1);
    const gold = glowSprite(GOLD);
    const waveV = waveSprite('140,60,255');
    const waveG = waveSprite('255,160,50');
    const slashImg = slashSprite();
    const streakV = streakSprite('178,95,255');
    const streakG = streakSprite('255,180,60');
    const metal = metalSprite();
    const shine = swordGlowSprite();
    const shade = shadowSprite();
    const sheen = sheenPainter();
    const amber = glowSprite('255,96,24');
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
    /** ผืนที่กำลังวาด (พื้นใต้การ์ด / หน้าการ์ด) */
    let c = fc;

    const blob = (img: CanvasImageSource, x: number, y: number, size: number, a: number) => {
      if (a <= 0.004 || size <= 0) return;
      c.globalAlpha = Math.min(1, a);
      c.drawImage(img, x - size / 2, y - size / 2, size, size);
    };
    const dart = (img: CanvasImageSource, x: number, y: number, a: number, len: number, thick: number, al: number) => {
      if (al <= 0.004 || len <= 1) return;
      c.save();
      c.globalAlpha = Math.min(1, al);
      c.translate(x, y);
      c.rotate(a);
      c.drawImage(img, -len, -thick / 2, len, thick);
      c.restore();
    };
    const chip = (img: CanvasImageSource, x: number, y: number, size: number, rot: number, al: number) => {
      if (al <= 0.01 || size <= 0.5) return;
      c.save();
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = Math.min(1, al);
      c.translate(x, y);
      c.rotate(rot);
      c.drawImage(img, -size / 2, -size / 2, size, size);
      c.restore();
    };
    /** เส้นแสงหลายชั้น */
    const wire = (pts: Pt[], w: number, al: number, rgb = PURPLE, core = '#f6e9ff') => {
      if (al <= 0.004 || pts.length < 2) return;
      c.lineJoin = 'round';
      c.lineCap = 'round';
      c.beginPath();
      pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      for (const [m, s, o] of [
        [8, `rgb(${rgb})`, 0.12],
        [3.6, `rgb(${rgb})`, 0.3],
        [1, core, 0.95],
      ] as const) {
        c.globalAlpha = Math.min(1, al * o);
        c.strokeStyle = s;
        c.lineWidth = w * m;
        c.stroke();
      }
    };
    /** ตัดเส้นหลายจุดให้เหลือความยาว k (0–1) */
    const cut = (pts: Pt[], k: number): Pt[] => {
      const f = clamp(k) * (pts.length - 1);
      const i = Math.floor(f);
      const out = pts.slice(0, i + 1);
      const a = pts[i]!;
      const b = pts[i + 1];
      if (b) out.push([mix(a[0], b[0], f - i), mix(a[1], b[1], f - i)]);
      return out;
    };
    /** รอยร้าวบนพื้น: ร่องมืด + แสงม่วงลอดขึ้นมา */
    const crack = (pts: Pt[], k: number, w: number, al: number, heat: number) => {
      if (k <= 0 || al <= 0.01) return;
      const part = cut(pts, k);
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = al * 0.85;
      c.strokeStyle = '#07020f';
      c.lineWidth = w * 5;
      c.lineJoin = 'miter';
      c.lineCap = 'butt';
      c.beginPath();
      part.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.stroke();
      c.globalCompositeOperation = 'lighter';
      // แสงลอดจากร่อง: ม่วงเข้ม ไม่ขาวจ้า (ขาว = ดูเป็นสายฟ้า)
      wire(part, w * 0.9, al * heat * 0.6, '126,34,206', '#a35cf0');
    };

    // ---- เส้นรอยร้าวรอบที่ยืน (คงที่ทั้งฉาก) ----
    const jag = (x: number, y: number, a: number, len: number, seed: number, steps = 7): Pt[] => {
      const out: Pt[] = [[x, y]];
      let dir = a;
      for (let i = 1; i <= steps; i++) {
        dir = a + (rnd(seed, i) - 0.5) * 1.15;
        const [px, py] = out[i - 1]!;
        out.push([px + (Math.cos(dir) * len) / steps, py + (Math.sin(dir) * len) / steps]);
      }
      return out;
    };
    const NC = low ? 9 : 15;
    const cracks = Array.from({ length: NC }, (_, i) => {
      const a = ((i + rnd(i, 40) * 0.6) / NC) * TAU;
      const r0 = Math.min(cw, ch) * 0.3;
      const main = jag(S.x + Math.cos(a) * r0, S.y + Math.sin(a) * r0, a, L * (0.75 + 0.75 * rnd(i, 41)), i + 50);
      const knot = main[3]!;
      return { main, twig: jag(knot[0], knot[1], a + (rnd(i, 42) > 0.5 ? 0.8 : -0.8), L * 0.36, i + 90, 4), born: 260 + rnd(i, 43) * 260 };
    });

    // ---- ผนึก 3 ดวงล้อมการ์ด ----
    const HR = L * 0.3;
    const seals = [pt(-L * 0.92, L * 0.02), pt(L * 0.92, L * 0.02), pt(0, L * 0.98)];
    const hex = (x: number, y: number, r: number, rot: number, step = 1): Pt[] => {
      const out: Pt[] = [];
      for (let i = 0; i <= 6; i++) out.push([x + Math.cos(rot + (i * step * TAU) / 6) * r, y + Math.sin(rot + (i * step * TAU) / 6) * r]);
      return out;
    };
    const seal = (i: number, t: number) => {
      const at = M.seals[i]!;
      const [x, y] = seals[i]!;
      const q = lin(t, at - 190, at);
      if (q <= 0) return;
      const age = t - at;
      const off = lin(t, M.shatter, M.shatter + 210);
      const al = (age < 0 ? 0.5 * q : 1) * (1 - off) ** 1.5;
      // ลงมาทาบพื้น: ใหญ่ → พอดี แล้วกระแทก
      const r = HR * (age < 0 ? mix(1.7, 1, q * q) : 1 + 0.07 * kick(age, 40) + 0.45 * outCubic(off));
      const spin = ang + (i % 2 ? -1 : 1) * t * 0.0005;
      const charge = 0.75 + 0.25 * Math.sin(t / 95 + i) + 0.8 * seg(t, last + 90, M.shatter);
      if (al > 0.01) {
        blob(deep, x, y, r * 3.4, al * 0.55 * charge);
        blob(violet, x, y, r * 1.5, al * 0.3 * charge);
        wire(hex(x, y, r, spin), 2.6, al);
        wire(hex(x, y, r * 0.84, spin), 0.8, al * 0.7, GOLD, '#fff3cf');
        wire(hex(x, y, r * 0.84, spin, 2).slice(0, 4), 1, al * 0.85);
        wire(hex(x, y, r * 0.84, spin + TAU / 6, 2).slice(0, 4), 1, al * 0.85);
        wire(hex(x, y, r * 0.34, -spin * 2), 1.2, al * 0.9, GOLD, '#fff3cf');
        for (const [hx, hy] of hex(x, y, r, spin).slice(0, 6)) blob(gold, hx, hy, r * 0.32, al * 0.8);
      }
      if (age >= 0 && age < 520) {
        // กระแทก: วาบ + คลื่นหกเหลี่ยมกระจาย + เศษหินเด้ง
        const v = age / 520;
        const e = outCubic(v);
        blob(violet, x, y, r * (2.2 + 2 * e), (1 - v) ** 2);
        blob(gold, x, y, r * (1 + 0.8 * e), (1 - v) ** 3);
        wire(hex(x, y, r * (1 + 1.5 * e), spin), 3 * (1 - v), (1 - v) ** 1.6);
        for (let j = 0; j < (low ? 6 : 14); j++) {
          const a = rnd(j + i * 20, 1) * TAU;
          const R = r * (0.9 + (0.5 + rnd(j, 2)) * e);
          chip(rocks[j % 4]!, x + Math.cos(a) * R, y + Math.sin(a) * R, (10 + 14 * rnd(j, 3)) * (1 + 0.9 * Math.sin(v * Math.PI)), a + v * 5, 1 - v * v);
        }
        c.globalCompositeOperation = 'lighter';
      }
    };

    // ---- เศษที่หมุนมาหลอมเป็นดาบ ----
    const NS = low ? 34 : 110;
    const bits = Array.from({ length: NS }, (_, i) => {
      const k = rnd(i, 60);
      const born = M.shatter + rnd(i, 61) * 160;
      return { from: seals[i % 3]!, a: rnd(i, 62) * TAU, r: HR * (0.3 + 0.75 * rnd(i, 63)), k, born, end: M.shatter + 330 + k * 430 + rnd(i, 64) * 70, size: 13 + 24 * rnd(i, 65) ** 2, img: (i % 4 ? crystals : rocks)[i % 4 === 0 ? (i >> 2) % 4 : i % 4]!, curl: (i % 2 ? 1 : -1) * (0.5 + rnd(i, 66)) };
    });
    const buildAt = (t: number) => lin(t, M.shatter + 300, M.shatter + 800);

    // ---- แนวฟันบนพื้น ----
    const f0 = -ch * 0.1;
    const cutAt = pt(0, end);
    const RN = 26;
    const riftMid: Pt[] = Array.from({ length: RN + 1 }, (_, i) => pt((i === RN || i === 0 ? 0 : (rnd(i, 70) - 0.5) * L * 0.012), mix(f0, end, i / RN)));
    /** ขอบแนวผ่าสองข้างหยาบไม่เท่ากัน เปลี่ยนช้า ๆ (สุ่มทุกจุด = ฟันเลื่อย ดูเป็นสายฟ้า) */
    const rough = (i: number, side: number) => {
      const j = Math.floor(i / 4);
      return mix(0.55 + 0.75 * rnd(j, 73 + side), 0.55 + 0.75 * rnd(j + 1, 73 + side), ease((i % 4) / 4)) + (rnd(i, 75 + side) - 0.5) * 0.14;
    };
    const riftT = (t: number) => Math.pow(lin(t, M.release + RIFT, M.hit), 1.25);
    const riftPass = (k: number) => M.release + RIFT + (M.hit - M.release - RIFT) * Math.pow(k, 0.8);
    const twigs = Array.from({ length: low ? 6 : 12 }, (_, i) => {
      const j = 2 + Math.floor((i / 12) * (RN - 3) * (low ? 2 : 1));
      const side = i % 2 ? 1 : -1;
      return { k: j / RN, pts: jag(riftMid[j]![0], riftMid[j]![1], ang + side * (0.65 + 0.5 * rnd(i, 71)), L * (0.22 + 0.32 * rnd(i, 72)), i + 130, 5) };
    });
    /** รอยฟันที่ไลฟ์: เฉียงตัดแนวฟัน */
    const slashA = ang + 1.38;
    hit.dir = slashA;
    // กล้องของฉากซูมค้างอยู่หลังโดน แนวฟันบนจอจึงเลยจุดในฉากออกไป: วางคอร์ตรงที่เห็นบนจอ (ดาบผ่ากลางเม็ดพอดี)
    const zoom = cam(M.hit + 150);
    hit.at = [S.x + (cutAt[0] - S.x) * zoom, S.y + (cutAt[1] - S.y) * zoom];
    const sd = { x: Math.cos(slashA), y: Math.sin(slashA) };
    const sn = { x: -sd.y, y: sd.x };
    const SLASH = L * 1.25;

    /** อัญมณีเม็ดที่ i ติดเมื่อไร */
    const gemAt = (i: number) => M.shatter + 640 + i * 130;
    /** ดาบเต็มเล่ม: โกร่งที่ piv หันมุม a · build = หลอมถึงไหน */
    const drawSword = (piv: Pt, a: number, build: number, al: number, power: number, ft: number, ghost = false, light = 0) => {
      const s = BL / (TX - GX);
      const len = GX + (TX - GX + 24) * build;
      c.save();
      c.translate(piv[0], piv[1]);
      c.rotate(a);
      const wide = s * (1 + 0.05 * power);
      const lay = (layer: 0 | 1, alpha: number) => {
        c.globalAlpha = Math.min(1, alpha);
        c.drawImage(layer ? shine : metal, 0, 0, len, SH, -GX * s, (-SH / 2) * wide, len * s, SH * wide);
      };
      if (ghost) {
        // ภาพซ้อนตามหลัง: โลหะจาง ๆ อย่างเดียว
        c.globalCompositeOperation = 'lighter';
        lay(0, al);
        c.restore();
        return;
      }
      c.globalCompositeOperation = 'source-over';
      // เงาตกบนการ์ด/สนาม (ทิศบนจอคงที่ ไม่หมุนตามดาบ) = ดาบลอยอยู่เหนือพื้น
      const sx = 0.03 * BL;
      const sy = 0.055 * BL;
      c.globalAlpha = Math.min(1, al * 0.75);
      c.drawImage(shade, 0, 0, len, SH, -GX * s + sx * Math.cos(a) + sy * Math.sin(a), (-SH / 2) * wide - sx * Math.sin(a) + sy * Math.cos(a), len * s, SH * wide);
      lay(0, al);
      c.globalCompositeOperation = 'lighter';
      lay(1, al * (0.72 + 0.4 * power));
      // แสงวาววิ่งบนผิวตามมุมดาบ
      if (!low) {
        c.globalAlpha = Math.min(1, al * 0.8);
        c.drawImage(sheen(light), 0, 0, len, SH, -GX * s, (-SH / 2) * wide, len * s, SH * wide);
      }
      // เปลวพลังงานเลียคมดาบ ไหลไปทางปลาย
      const N = low ? 10 : 26;
      for (let i = 0; i < N; i++) {
        const q = (rnd(i, 80) + ft / (900 + 500 * rnd(i, 81))) % 1;
        if (q > build) continue;
        const side = i % 2 ? 1 : -1;
        const y = side * (half(q) + 6 + 12 * rnd(i, 82) * Math.sin(q * Math.PI)) * s;
        dart(i % 3 ? streakV : streakG, q * BL, y, side * 0.1, BL * (0.1 + 0.1 * rnd(i, 83)), 15, al * Math.sin(q * Math.PI) * (0.3 + 0.35 * power));
      }
      // หัวหลอม: ปลายที่กำลังก่อตัวร้อนจัด
      if (build < 1) {
        const x = BL * build;
        c.save();
        c.translate(x, 0);
        c.scale(0.4, 1);
        blob(gold, 0, 0, BL * 0.42, al);
        blob(violet, 0, 0, BL * 0.62, al * 0.8);
        c.restore();
      }
      c.restore();
    };

    /** ทางที่คมดาบผ่าน (รวมที่ฟันเลยไป): ถี่ตามมุมที่กวาด */
    const ARC = low ? 30 : 60;
    const arcSpan = Array.from({ length: ARC + 1 }, (_, i) => {
      const s = i / ARC;
      const at = s < 0.62 ? M.release + LAG + (SWING - LAG) * Math.pow(s / 0.62, 1 / POW) : M.hit - 40 * Math.log(1 - 0.93 * ((s - 0.62) / 0.38));
      return { at, a: ang + theta(at), piv: pt(...pivotAt(at)) };
    });
    type Blade = { a: number; piv: Pt };
    const bladePt = (q: Blade, k: number, y = 0): Pt => {
      const x = BL * k;
      return [q.piv[0] + Math.cos(q.a) * x - Math.sin(q.a) * y, q.piv[1] + Math.sin(q.a) * x + Math.cos(q.a) * y];
    };
    /** เสี้ยวแสงกว้างเลยปลายดาบเท่าไร + โทน */
    const OUT = 1.16;
    const arcTone = sprite(256, 4, (g) => {
      const l = g.createLinearGradient(0, 0, 256, 0);
      for (const [k, col] of [
        [0, 'rgba(90,30,220,0)'],
        [0.3, 'rgba(118,44,235,0.12)'],
        [0.55, 'rgba(190,84,190,0.26)'],
        [0.74, 'rgba(255,160,54,0.6)'],
        [0.88, 'rgba(255,214,130,0.92)'],
        [0.95, 'rgba(255,252,240,1)'],
        [1, 'rgba(255,226,150,0)'],
      ] as const)
        l.addColorStop(k, col);
      g.fillStyle = l;
      g.fillRect(0, 0, 256, 4);
    });

    /** รอยฟันยักษ์: กลาง o ทิศ d ยาวครึ่ง len กว้างครึ่ง w */
    const lens = (o: Pt, d: { x: number; y: number }, len: number, w: number, al: number) => {
      if (al <= 0.004 || w <= 0.3) return;
      c.save();
      c.globalAlpha = Math.min(1, al);
      c.translate(o[0], o[1]);
      c.rotate(Math.atan2(d.y, d.x));
      c.drawImage(slashImg, -len, -w, len * 2, w * 2);
      c.restore();
    };
    /** วงคลื่นกระแทก */
    const ring = (o: Pt, rad: number, al: number, img: CanvasImageSource) => blob(img, o[0], o[1], (rad * 2) / RING_AT, al);
    /** ออร่าเปลวพลังหุ้มใบดาบ: ขอบหยักไหลไปทางปลาย ยาวเลยปลายดาบเมื่อแรง (โปร่ง: เห็นใบดาบเพรียวข้างใน) */
    const flame = (piv: Pt, a: number, amp: number, over: number, tt: number, al: number) => {
      if (al <= 0.01) return;
      const s = BL / (TX - GX);
      const M0 = low ? 18 : 40;
      c.save();
      c.translate(piv[0], piv[1]);
      c.rotate(a);
      for (const [m, col, o] of [
        [1, 'rgb(76,22,190)', 0.38],
        [0.72, 'rgb(96,36,220)', 0.32],
        [0.46, 'rgb(130,66,250)', 0.32],
        [0.24, 'rgb(176,120,255)', 0.34],
      ] as const) {
        c.beginPath();
        c.moveTo(BL * 0.12, 0);
        for (const side of [-1, 1])
          for (let i = 0; i <= M0; i++) {
            const k = side < 0 ? i / M0 : 1 - i / M0;
            const x = 0.12 + (0.88 + over * m) * k;
            const lick = 0.55 + 0.3 * Math.sin(k * 21 - tt / 34 + side) + 0.28 * Math.sin(k * 47 - tt / 19 + side * 2.4);
            const body = half(Math.min(0.86, x)) * s * Math.min(1, (1 - k) * 5);
            c.lineTo(BL * x, side * (body + amp * m * Math.max(0, lick) * Math.sin(Math.PI * Math.min(1, 0.12 + 0.88 * k)) ** 0.7));
          }
        c.closePath();
        c.globalAlpha = Math.min(1, al * o);
        c.fillStyle = col;
        c.fill();
      }
      // ลิ้นไฟนุ่ม ๆ สะบัดออกจากขอบ
      for (let i = 0; i < (low ? 14 : 44); i++) {
        const q = (rnd(i, 330) + tt / (170 + 150 * rnd(i, 331))) % 1;
        const side = i % 2 ? 1 : -1;
        const x = 0.16 + 0.8 * rnd(i, 332) + 0.16 * q;
        dart(i % 5 ? streakV : streakG, BL * (x + 0.1), side * (half(Math.min(0.86, x)) * s + amp * (0.2 + 1.1 * q)), side * (0.22 + 0.3 * rnd(i, 333)), BL * (0.13 + 0.15 * rnd(i, 334)), 12 + amp * 0.7, al * Math.sin(q * Math.PI) * 0.8);
      }
      c.restore();
    };
    /** รอยร้าวรอบจุดที่ฟันโดน + หินที่ปลิวใส่กล้อง */
    const crater = Array.from({ length: low ? 7 : 13 }, (_, i) => jag(cutAt[0], cutAt[1], ((i + rnd(i, 200) * 0.7) / (low ? 7 : 13)) * TAU, L * (0.55 + 0.75 * rnd(i, 201)), i + 210, 6));
    const flash = flashScale();
    /** เวลาจริงตอนคมดาบถึงไลฟ์: แรงกระแทกวิ่งตามนาฬิกาจริง (ฉากสโลว์เหลือ 10% ทันทีที่โดน = ระเบิดคลาน ไม่มีแรง) */
    let hr = -1;
    let hitLast = 0;
    let jolts: Animation[] = [];
    const jolt = () => {
      if (!sk) return;
      const amp = [38, -26, 18, -12, 7, -4, 0].map((v) => v * sk * (low ? 0.6 : 1));
      const at = (v: number, i: number) => `${(-sd.x * v + (i % 2 ? 0.3 : -0.3) * sn.x * v).toFixed(1)}px,${(-sd.y * v + (i % 2 ? 0.3 : -0.3) * sn.y * v).toFixed(1)}px`;
      const opt = { duration: 560, easing: 'ease-out' } as const;
      jolts = [el, canvas, floor].map((q) => q.animate([{ translate: '0 0' }, ...amp.map((v, i) => ({ translate: at(v, i).replace(',', ' '), offset: 0.05 + (i / 6) * 0.95 }))], opt));
      if (main) jolts.push(main.animate([{ transform: 'none' }, ...amp.map((v, i) => ({ transform: `translate(${at(v, i)}) scale(${(1 + 0.05 * sk * Math.exp(-i / 1.6)).toFixed(4)})`, offset: 0.05 + (i / 6) * 0.95 }))], opt));
      // FINAL BLOW ห้ามทำให้จอสั่นช้า
      for (const a of jolts) (a as Animation & { _noSlow?: boolean })._noSlow = true;
    };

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
      if (t <= 0 || t >= END) return;
      const z = cam(t);
      const r = rel(t);
      const h = t - M.hit;
      /** ms จริงหลังคมดาบโดน (−1 = ยัง) · เฟรมที่ค้างนับไม่เกิน 30 ms (เฟรมปะทะต้องได้เห็นเสมอ) */
      if (h >= 0) {
        const at = performance.now();
        if (hr < 0) {
          hr = 0;
          jolt();
        } else hr += Math.min(30, at - hitLast);
        hitLast = at;
      }
      // เวลาของใบดาบ: หลังโดน = ค้างที่ไลฟ์แวบหนึ่งแล้วฟันเลยผ่านด้วยเวลาจริง (ไม่คลานตามสโลว์ของ FINAL BLOW)
      const tv = h < 0 ? t : M.hit + Math.max(h, hr - 34);
      const ck = charge(t) * (r < 0 ? 1 - hush(t) : 0);
      const bt = beat(t);
      for (const [k, q] of [
        [bc, resB],
        [fc, res],
      ] as const) {
        k.setTransform(q * z, 0, 0, q * z, q * S.x * (1 - z), q * S.y * (1 - z));
        k.globalCompositeOperation = 'lighter';
      }
      const hold = lin(t, M.pulses[2]!, M.release);
      // เวลาของพลังงาน: เกือบหยุดตอนนิ่ง
      const ft = t < M.hush ? t : M.hush + Math.max(0, r);
      const out = seg(h, 700, 1350);

      // ================ พื้น (ใต้การ์ด) ================
      c = bc;
      const lit = clamp(0.55 + 0.2 * Math.sin(ft / 160) + 0.5 * thump(t) + 0.35 * seg(t, M.shatter, M.freeze) + 0.5 * ck + 0.6 * bt);
      blob(deep, S.x, S.y, L * 3.1, 0.5 * seg(t, 200, 800) * (1 - out) * lit);
      for (const k of cracks) {
        const g = outCubic(lin(t, k.born, k.born + 420)) * 0.62 + 0.38 * lin(t, M.seals[0]!, last + 60);
        crack(k.main, g, 1.5, 1 - out, lit);
        crack(k.twig, lin(t, M.seals[1]!, M.seals[1]! + 200), 1, 1 - out, lit);
      }
      for (let i = 0; i < 3; i++) seal(i, t);
      // แนวฟัน
      if (r > RIFT) {
        const f = riftT(t);
        const shut = 1 - seg(h, 760, 1300);
        const upto = Math.max(1, Math.ceil(f * RN));
        const wAt = (i: number, side: number) => {
          const k = i / RN;
          const age = t - riftPass(k);
          return L * 0.068 * (0.5 + 0.5 * Math.sin(Math.PI * (0.15 + 0.75 * k))) * rough(i, side) * outCubic(age / 130) * (i === 0 ? 0.2 : 1) * shut;
        };
        const shape = (m: number) => {
          c.beginPath();
          for (let i = 0; i <= upto; i++) {
            const [x, y] = riftMid[i]!;
            const w = i === upto && f < 1 ? 0 : wAt(i, 0) * m;
            if (i) c.lineTo(x + n.x * w, y + n.y * w);
            else c.moveTo(x, y);
          }
          for (let i = upto; i >= 0; i--) {
            const [x, y] = riftMid[i]!;
            const w = i === upto && f < 1 ? 0 : wAt(i, 1) * m;
            c.lineTo(x - n.x * w, y - n.y * w);
          }
          c.closePath();
        };
        for (const tw of twigs) crack(tw.pts, lin(t, riftPass(tw.k), riftPass(tw.k) + 130), 1.2, shut, 0.9);
        for (let i = 0; i <= upto; i += 2) blob(violet, riftMid[i]![0], riftMid[i]![1], L * 0.5, 0.34 * shut * clamp((t - riftPass(i / RN)) / 60));
        c.globalCompositeOperation = 'source-over';
        c.globalAlpha = 1;
        c.fillStyle = '#0a0216';
        shape(1.5);
        c.fill();
        c.globalCompositeOperation = 'lighter';
        const glow = 0.8 + 0.2 * Math.sin(ft / 40);
        for (const [m, col, o] of [
          [1.1, 'rgb(118,32,200)', 0.7],
          [0.7, 'rgb(150,50,190)', 0.5],
          [0.42, 'rgb(255,150,30)', 0.75],
          [0.2, 'rgb(255,226,150)', 0.95],
        ] as const) {
          // แกนทองทาทับ (บวกแสงกับม่วง = ออกขาวชมพู)
          c.globalCompositeOperation = m < 0.5 ? 'source-over' : 'lighter';
          c.globalAlpha = o * glow * shut;
          c.fillStyle = col;
          shape(m);
          c.fill();
        }
        c.globalCompositeOperation = 'lighter';
      }

      // พื้นใต้ไลฟ์แตกออกจากจุดที่ดาบลง
      if (hr >= 0) {
        const g = outCubic(hr / 190);
        const heat = 0.55 + 1.3 * Math.exp(-hr / 420);
        for (let i = 0; i < crater.length; i++) crack(crater[i]!, g, 2.2, 1 - seg(h, 700, 1250), heat);
      }

      // ================ หน้าการ์ด ================
      c = fc;
      // ---- ชาร์จ: หินลอยขึ้นจากพื้น สั่นตามแรง → ถูกเป่ากระจายตอนปล่อยดาบ ----
      if (ck > 0 || (r > -120 && r < 420)) {
        const up = r < 0 ? charge(t) : 1;
        const blow = outCubic(Math.max(0, r) / 420);
        for (let i = 0; i < (low ? 12 : 34); i++) {
          const g = ease((up - 0.35 * rnd(i, 220)) / 0.65);
          if (g <= 0) continue;
          const a = rnd(i, 221) * TAU;
          const R = L * (0.42 + 0.75 * rnd(i, 222) + 1.5 * blow * (0.4 + rnd(i, 223)));
          const x = S.x + Math.cos(a) * R + 2.4 * ck * Math.sin(t * 0.31 + i * 5);
          const y = S.y + Math.sin(a) * R * 0.85 - (30 + 60 * rnd(i, 224)) * g * (1 - blow) - 10 * bt;
          const sz = (12 + 24 * rnd(i, 225) ** 2) * (0.7 + 0.6 * g + 0.5 * blow);
          chip((i % 3 ? rocks : crystals)[i % 4]!, x, y, sz, a + t * 0.0016 * (i % 2 ? 1 : -1) + blow * 5, g * (1 - blow ** 2));
        }
        c.globalCompositeOperation = 'lighter';
      }
      // ปล่อยดาบ: พื้นใต้เท้าระเบิด ดีดตัวพุ่งออกไป
      if (r > 0 && r < 420) {
        const v = r / 420;
        blob(deep, S.x, S.y, L * (1.2 + 2.4 * outCubic(v)), 0.9 * (1 - v) ** 2);
        ring([S.x, S.y], L * (0.3 + 1.9 * outCubic(v)), 0.8 * (1 - v) ** 1.8, waveV);
        for (let i = 0; i < (low ? 14 : 40); i++) {
          const a = rnd(i, 230) * TAU;
          const R = L * (0.3 + 1.6 * rnd(i, 231)) * outCubic(v * 1.4);
          dart(i % 4 ? streakV : streakG, S.x + Math.cos(a) * R, S.y + Math.sin(a) * R, a, L * 0.42 * (1 - v), 20, (1 - v) ** 1.5);
        }
      }
      // ฝุ่น/สะเก็ดลอยขึ้นจากพื้นที่ร้าว
      const mote = seg(t, 400, 900) * (1 - out);
      for (let i = 0; i < (low ? 14 : 46); i++) {
        const q = (rnd(i, 1) + ft / (1500 + 900 * rnd(i, 2))) % 1;
        const a = rnd(i, 3) * TAU;
        const R = L * (0.45 + 0.95 * rnd(i, 4));
        blob(i % 4 ? violet : gold, S.x + Math.cos(a) * R + Math.sin(q * 6 + i) * 8, S.y + Math.sin(a) * R * 0.9 - 70 * q, 7 + 9 * rnd(i, 5), mote * Math.sin(q * Math.PI) * 0.75);
      }

      const build = buildAt(t);
      const swordA = seg(t, M.shatter + 260, M.shatter + 420) * (1 - seg(h, 150, 300));
      const th = theta(tv);
      const [pl, pf] = pivotAt(tv);
      const jx = strain(t) * 1.5 * Math.sin(t * 0.23);
      const piv = pt(pl + jx, pf);
      const dirA = ang + th;
      const now: Blade = { a: dirA, piv };
      const onBlade = (k: number, side = 0): Pt => bladePt(now, k, side);

      // เศษผนึกหมุนเข้าหาใบดาบ
      let pulse = 0;
      if (t > M.shatter && t < M.raise + 60) {
        const boom = lin(t, M.shatter, M.shatter + 420);
        for (const [x, y] of seals) {
          blob(violet, x, y, HR * (2 + 2.6 * outCubic(boom)), (1 - boom) ** 2);
          blob(gold, x, y, HR * (0.8 + 1.4 * outCubic(boom)), (1 - boom) ** 3);
        }
        for (let i = 0; i < NS; i++) {
          const b = bits[i]!;
          if (t < b.born) continue;
          if (t > b.end) {
            const age = t - b.end;
            pulse += Math.exp(-age / 90);
            const [x, y] = onBlade(b.k);
            if (age < 170) blob(i % 3 ? violet : gold, x, y, 70 * (1 - age / 170), 0.7 * (1 - age / 170));
            continue;
          }
          const at = (tt: number): Pt => {
            const q = lin(tt, b.born, b.end);
            const e = q * q * (0.35 + 0.65 * q);
            const burst = outCubic(q * 2.2) * L * 0.2;
            const x0 = b.from[0] + Math.cos(b.a) * (b.r + burst);
            const y0 = b.from[1] + Math.sin(b.a) * (b.r + burst);
            const [gx, gy] = onBlade(b.k);
            const bow = Math.sin(q * Math.PI) * L * 0.42 * b.curl * e ** 0.4;
            const dx = gx - x0;
            const dy = gy - y0;
            const dl = Math.hypot(dx, dy) || 1;
            return [mix(x0, gx, e) - (dy / dl) * bow, mix(y0, gy, e) + (dx / dl) * bow];
          };
          const q = lin(t, b.born, b.end);
          const [x, y] = at(t);
          const [bx, by] = at(t - 16);
          const sp = Math.hypot(x - bx, y - by);
          dart(streakV, x, y, Math.atan2(y - by, x - bx), 10 + sp * 5, b.size * 0.9, q * 0.9);
          chip(b.img, x, y, b.size * (1 + 0.5 * Math.sin(q * Math.PI)) * (1 - 0.45 * q), b.a + t * 0.009 * b.curl, 1);
          c.globalCompositeOperation = 'lighter';
          blob(violet, x, y, b.size * 1.9, 0.35 + 0.4 * q);
        }
      }
      pulse = Math.min(1, pulse * 0.22);

      // แสงโค้งตามทางฟัน (ใต้ดาบ): เสี้ยวจันทร์ หัวกว้างติดคมดาบ หางเรียวหาย
      if (r >= 0 && h < 700) {
        for (let i = 0; i < ARC; i++) {
          const a = arcSpan[i]!;
          if (tv < a.at) break;
          const b = arcSpan[i + 1]!;
          const head: Blade = tv < b.at ? now : b;
          const wide0 = Math.exp(-(tv - a.at) / 105);
          const wide1 = Math.exp(-Math.max(0, tv - b.at) / 105);
          const al = Math.min(1, 1.35 * wide1) * seg(i, 0, ARC * 0.12) * (1 - seg(tv - M.hit, 130, 300));
          if (al < 0.05) continue;
          // ไล่สีตามรัศมีจากโกร่ง: ม่วงโปร่งด้านใน → ทอง → ขาวที่ขอบนอก
          const in0 = OUT - 0.92 * wide0;
          const in1 = OUT - 0.92 * wide1;
          const [x0, y0] = bladePt(a, OUT);
          const [x1, y1] = bladePt(head, OUT);
          const [xi, yi] = bladePt(head, Math.min(in0, in1, OUT - 0.02));
          // แผ่นไล่สีที่วาดไว้ก่อน ทาบตามแนวใบดาบ (gradient ใหม่ทุกชิ้นทุกเฟรม = เฟรมตกช่วงเหวี่ยง)
          const len = Math.hypot(x1 - xi, y1 - yi);
          const wd = Math.hypot(x1 - x0, y1 - y0) + 0.01;
          c.save();
          c.globalAlpha = al;
          c.transform((x1 - xi) / len, (y1 - yi) / len, (x0 - x1) / wd, (y0 - y1) / wd, xi, yi);
          // วาดทับ (ไม่บวกแสง) + เหลื่อมกันนิด: รอยต่อระหว่างชิ้นไม่สว่างเป็นเส้น
          c.globalCompositeOperation = 'source-over';
          c.drawImage(arcTone, 0, -0.6, len, wd + 1.6);
          c.restore();
        }
        // ลมดาบ: เส้นแสงฉีกออกตามแนวสัมผัสของทางฟัน
        for (let i = 0; i < (low ? 18 : 60); i++) {
          const a = arcSpan[Math.floor(rnd(i, 290) * ARC * 0.92)]!;
          const v = (tv - a.at) / (110 + 130 * rnd(i, 291));
          if (v <= 0 || v >= 1) continue;
          const [x, y] = bladePt(a, 0.55 + 0.75 * rnd(i, 292));
          const dir = a.a - Math.PI / 2;
          const go = L * 0.75 * outCubic(v);
          dart(i % 3 ? streakG : streakV, x + Math.cos(dir) * go, y + Math.sin(dir) * go, dir, L * (0.3 + 0.5 * rnd(i, 293)) * (1 - 0.6 * v), 18, 1 - v);
        }
        // เส้นความเร็วทั้งจอ พุ่งเข้าหาเป้า
        const rush = seg(r, SWING * 0.4, SWING * 0.8) * (1 - seg(h, 0, 25));
        if (rush > 0)
          for (let i = 0; i < (low ? 16 : 46); i++) {
            const a = ((i + rnd(i, 300)) / (low ? 16 : 46)) * TAU;
            const q = (rnd(i, 301) + t / 150) % 1;
            const R = L * mix(3.4, 1.1, q);
            dart(i % 3 ? streakV : streakG, cutAt[0] + Math.cos(a) * R, cutAt[1] + Math.sin(a) * R, a + Math.PI, L * 0.9, 12, 0.6 * rush * Math.sin(q * Math.PI));
          }
      }

      if (swordA > 0) {
        const power = Math.min(1.7, pulse + (0.6 * seg(t, M.raise, M.freeze) + 0.5 * charge(t)) * (r < 0 ? 1 : Math.exp(-Math.max(0, h) / 260)) + 0.5 * bt);
        const mid = onBlade(0.5);
        if (ck > 0) {
          // พลังจากรอบสนามถูกดูดเข้าใบดาบ ถี่และแรงขึ้นเรื่อย ๆ
          for (let i = 0; i < (low ? 30 : 130); i++) {
            if (rnd(i, 240) > 0.3 + 0.7 * ck) continue;
            const q = (rnd(i, 241) + t / (300 + 240 * rnd(i, 242))) % 1;
            const [gx, gy] = onBlade(0.12 + 0.86 * rnd(i, 243));
            const a = rnd(i, 244) * TAU;
            const R = L * (0.7 + 1.5 * rnd(i, 245)) * (1 - q * q);
            dart(i % 4 ? streakV : streakG, gx + Math.cos(a) * R, gy + Math.sin(a) * R, a + Math.PI, L * (0.2 + 0.6 * q) * (0.6 + 0.6 * ck), 20 + 16 * q * ck, Math.sin(q * Math.PI) * (0.5 + 0.8 * ck));
          }
          // แก่นพลังกลางใบสว่างขึ้นเรื่อย ๆ
          blob(violet, mid[0], mid[1], L * (0.9 + 1.5 * ck), 0.5 * ck * (0.85 + 0.15 * Math.sin(t / 17)));
          // ประจุแลบจากใบดาบ (เปลี่ยนรูปทุก ~50ms)
          const n0 = Math.floor(t / 50);
          for (let i = 0; i < (low ? 2 : 6); i++) {
            if (rnd(n0, 250 + i) > 0.25 + 0.6 * ck) continue;
            const o = onBlade(0.2 + 0.8 * rnd(n0, 260 + i));
            wire(jag(o[0], o[1], rnd(n0, 270 + i) * TAU, L * (0.2 + 0.4 * rnd(n0, 280 + i)), n0 + i * 31, 6), 1.3, 0.75 * ck, '139,70,255', '#e6d8ff');
          }
        }
        // ชีพจร: วงพลังหดเข้าหาดาบ → กระแทกออก
        M.pulses.forEach((at, i) => {
          const pre = lin(t, at - 130, at);
          const age = t - at;
          if (pre > 0 && age < 0) ring(mid, L * mix(1.5, 0.2, pre * pre), 0.5 * pre, waveV);
          if (age >= 0 && age < 340) {
            const v = age / 340;
            const big = 0.75 + 0.3 * i;
            blob(violet, mid[0], mid[1], L * big * (1.5 + 1.5 * outCubic(v)), (1 - v) ** 2);
            blob(gold, mid[0], mid[1], L * big * 0.9, (1 - v) ** 4);
            ring(mid, L * big * (0.2 + 0.95 * outCubic(v)), (1 - v) ** 1.8, i === 2 ? waveG : waveV);
          }
        });
        // ออร่าเปลวพลัง: โตตามชาร์จ ยาวเลยปลายดาบตอนเหวี่ยง · เงียบวูบ = หดเข้าใบดาบ
        const sp = r > 0 ? clamp(r / 60) * Math.exp(-Math.max(0, h) / 38) : 0;
        flame(piv, dirA, BL * (0.03 + 0.1 * ck + 0.05 * bt + 0.13 * sp), 0.1 * ck + 0.12 * bt + 0.3 * sp, ft, swordA * clamp(1.1 * ck + 0.4 * bt + 1.2 * sp));
        for (let i = 1; i <= 4; i++) {
          const k = (i / 4) * build;
          blob(deep, ...onBlade(k * 0.92), BL * 0.5, swordA * (0.16 + 0.12 * power));
        }
        // ภาพซ้อนตามหลังตอนเหวี่ยง (เบลอตามการเคลื่อนไหว)
        if (r > 0 && !low)
          for (let g = 4; g > 0; g--) {
            const tt = tv - g * 8;
            if (tt > M.release) drawSword(pt(...pivotAt(tt)), ang + theta(tt), 1, swordA * 0.15 * (5 - g) * speed(tv), 0, ft, true);
          }
        drawSword(piv, dirA, build, swordA, power, ft, false, 0.62 + 0.3 * Math.sin(t / 420) - th * 0.42);
        // ผนึก 3 ดวง → อัญมณี 3 เม็ด: ติดวาบทีละเม็ดตอนยกดาบ แล้วคุอยู่
        GEMS.forEach((q, i) => {
          const age = t - gemAt(i);
          if (age < 0) return;
          const [x, y] = onBlade(q.k, q.side * (BL / (TX - GX)));
          const pop = Math.exp(-age / 110);
          blob(amber, x, y, BL * (0.1 + 0.3 * pop), swordA * (0.28 + 0.6 * pop + 0.12 * power));
          dart(streakG, x, y, dirA + Math.PI / 2, BL * 0.5 * pop, 12, swordA * pop);
        });
        // นิ่ง: แสงวิ่งตามคมดาบไปถึงปลายครั้งเดียว
        if (hold > 0 && r < 60) {
          const g = ease(hold * 1.15);
          const [x, y] = onBlade(g, 0);
          const e = onBlade(g, -half(Math.min(0.97, g)) * (BL / (TX - GX)));
          const a = Math.sin(clamp(hold * 1.05) * Math.PI) * (r < 0 ? 1 : 0);
          blob(gold, x, y, BL * 0.3, 0.5 * a);
          dart(streakG, e[0], e[1], dirA, BL * 0.34, 30, a);
          blob(gold, e[0], e[1], BL * 0.2, a);
          const tipK = seg(hold, 0.74, 0.92) * (1 - seg(r, 0, 40));
          const [tx, ty] = onBlade(1);
          for (const s of [0, 1, 2, 3]) {
            const a0 = (s * Math.PI) / 2;
            const ln = BL * (s % 2 ? 0.2 : 0.34) * tipK;
            dart(streakG, tx, ty, a0, ln, 14, tipK);
          }
          blob(gold, tx, ty, BL * 0.26 * tipK, tipK);
        }
      }

      // ดาบถึงพื้น: คลื่นกระแทก + หินกระเด็น
      if (r > RIFT) {
        const v = lin(r, RIFT, RIFT + 520);
        const e = outCubic(v);
        const [x, y] = pt(0, mix(f0, end, 0.42));
        blob(deep, x, y, L * (1 + 2.2 * e), 0.8 * (1 - v) ** 2.2);
        blob(gold, x, y, L * (0.35 + 0.9 * e), 0.5 * (1 - v) ** 3);
        // แสงพุ่งออกสองข้างแนวฟัน + ก้อนหินลอยขึ้นหากล้องแล้วตก
        const f = riftT(t);
        const ND = low ? 26 : 84;
        for (let i = 0; i < ND; i++) {
          const k = (i + rnd(i, 90)) / ND;
          if (k > f) break;
          const age = t - riftPass(k);
          const life = 380 + 460 * rnd(i, 91);
          if (age > life) continue;
          const w = age / life;
          const side = i % 2 ? 1 : -1;
          const go = L * (0.05 + (0.12 + 0.5 * rnd(i, 92)) * outCubic(w));
          const o = pt(side * go, mix(f0, end, k) + L * 0.12 * w);
          if (i % 3) chip((i % 5 ? rocks : crystals)[i % 4]!, o[0], o[1], (9 + 24 * rnd(i, 93) ** 2) * (1 + 1.3 * Math.sin(w * Math.PI)), rnd(i, 94) * 6 + w * 7 * side, 1 - w ** 3);
          c.globalCompositeOperation = 'lighter';
          if (i % 3 !== 1) dart(i % 2 ? streakV : streakG, o[0], o[1], ang + side * (1.25 - 0.4 * rnd(i, 95)), L * 0.26 * (1 - w), 13, (1 - w) ** 1.5);
        }
        // หัวแนวฟันที่กำลังวิ่ง
        if (f < 1) {
          const [hx, hy] = pt(0, mix(f0, end, f));
          dart(streakG, hx, hy, ang, L * 0.7, 46, 1);
          blob(gold, hx, hy, L * 0.4, 1);
        }
      }

      // ดาบสลายเป็นเถ้าแสงทันทีที่ฟันเสร็จ (เหลือแต่แนวฟันบนพื้นให้เห็นตลอดช่วงค้าง)
      const gone = lin(h, 140, 760);
      if (gone > 0 && gone < 1) {
        for (let i = 0; i < (low ? 34 : 120); i++) {
          const k = rnd(i, 140);
          const q = lin(gone, 0.12 * k, 0.12 * k + 0.45 + 0.4 * rnd(i, 143));
          const side = (rnd(i, 141) - 0.5) * 2;
          const [x, y] = onBlade(k, side * (34 + 90 * outCubic(q)));
          blob(i % 3 ? gold : violet, x + Math.sin(q * 5 + i) * 10 * q, y + L * 0.16 * q * q, (9 + 15 * rnd(i, 142)) * (1 - q * 0.6), Math.min(1, q * 9) * (1 - q) * 0.95);
        }
      }

      // ================ แรงกระแทก (เวลาจริง ไม่ช้าตามสโลว์) ================
      if (hr >= 0 && h < MAGNA_HOLD + 200) {
        const o = cutAt;
        // เฟรมปะทะ: จอดำวูบเดียว เหลือแต่รอยฟันขาว → วาบขาวม่วงแล้วจาง
        const black = flash < 1 ? 0 : 1 - seg(hr, 48, 84);
        if (black > 0) {
          c.save();
          c.setTransform(1, 0, 0, 1, 0, 0);
          c.globalCompositeOperation = 'source-over';
          c.globalAlpha = 0.94 * black;
          c.fillStyle = '#05010d';
          c.fillRect(0, 0, boardW * res, H * res);
          c.restore();
        }
        c.globalCompositeOperation = 'lighter';
        const pop = Math.exp(-Math.max(0, hr - 60) / 120) * seg(hr, 45, 70) * flash;
        blob(violet, o[0], o[1], L * 9, 0.8 * pop);
        blob(gold, o[0], o[1], L * 4.4, 0.9 * pop);
        // รอยฟันยักษ์ผ่าทั้งจอ: หนาเต็มแรงแล้วเรียวลง
        const gl = SLASH * (1.3 + 1.7 * outCubic(hr / 110));
        const gw = L * (0.34 * Math.exp(-hr / 130) + 0.02) * (1 - seg(hr, 420, 760));
        lens(o, sd, gl * 1.15, gw * 1.7, 1);
        lens(o, sd, gl * 1.05, gw * 0.9, 0.9 * Math.exp(-hr / 160));
        // ใบดาบอยู่เหนือจอดำและรอยฟัน: เห็นว่าคมดาบผ่านไลฟ์ไปจริง ๆ
        if (hr < 260) {
          if (!low) for (let g = 3; g > 0; g--) drawSword(pt(...pivotAt(tv - g * 9)), ang + theta(tv - g * 9), 1, 0.22 * (4 - g) * speed(tv), 0, ft, true);
          drawSword(piv, dirA, 1, 1 - seg(hr, 170, 260), 1.2, ft, false, 1);
          c.globalCompositeOperation = 'lighter';
        }
        // หนามแสงพุ่งจากจุดชน (ส่วนใหญ่ไปตามทางฟัน)
        const sv = hr / 460;
        if (sv < 1)
          for (let i = 0; i < (low ? 18 : 52); i++) {
            const fan = i % 3 ? slashA + (i % 2 ? Math.PI : 0) + (rnd(i, 310) - 0.5) * 1.1 : rnd(i, 311) * TAU;
            const R = L * (0.1 + 0.9 * outCubic(sv) * rnd(i, 312));
            dart(i % 4 ? streakG : streakV, o[0] + Math.cos(fan) * R, o[1] + Math.sin(fan) * R, fan + Math.PI, L * (0.9 + 1.9 * rnd(i, 313)) * outCubic(hr / 90), (16 + 40 * rnd(i, 314)) * (1 - sv), (1 - sv) ** 1.3);
          }
        // คลื่นกระแทก 2 วง
        for (const [born, big, img] of [
          [20, 3, waveG],
          [150, 2.1, waveV],
        ] as const) {
          const v = lin(hr, born, born + 640);
          if (v > 0 && v < 1) ring(o, L * big * outCubic(v), (1 - v) ** 1.4, img);
        }
        // เศษพุ่งใส่กล้อง แล้วลอยค้างในสโลว์ → ถูกระเบิดลูกหลังเป่าต่อ
        const fling = outCubic(hr / 420);
        const late = Math.max(0, h - MAGNA_HOLD) / 200;
        for (let i = 0; i < (low ? 16 : 54); i++) {
          const a = i % 3 ? slashA + Math.PI + (rnd(i, 320) - 0.5) * 2.3 : rnd(i, 321) * TAU;
          const R = L * (0.25 + 1.75 * rnd(i, 322)) * (0.82 * fling + 0.25 * lin(h, 0, MAGNA_HOLD) + 1.4 * late);
          const sz = (11 + 44 * rnd(i, 323) ** 3) * (0.7 + 0.7 * fling + late);
          chip((i % 3 ? rocks : crystals)[i % 4]!, o[0] + Math.cos(a) * R, o[1] + Math.sin(a) * R + L * 0.08 * lin(h, 0, MAGNA_HOLD), sz, rnd(i, 324) * TAU + (4 * fling + h / 260) * (i % 2 ? 1 : -1), 1 - late);
        }
        c.globalCompositeOperation = 'lighter';
      }

      // ================ ที่ไลฟ์ ================
      if (h > -18) {
        const [tx, ty] = cutAt;
        const split = h - MAGNA_HOLD;
        const along = (k: number, side = 0): Pt => [tx + sd.x * SLASH * k + sn.x * side, ty + sd.y * SLASH * k + sn.y * side];
        /** รอยเปิดตามคมดาบที่กวาดผ่าน: ขวา → ซ้าย */
        const tail = mix(1, -1, ease(lin(h, -18, 62)));
        const open = split < 0 ? 0 : outCubic(split / 90);
        const live = 1 - seg(split, 130, 420);
        const tense = lin(h, 60, MAGNA_HOLD);
        // รอยร้าวแตกแขนงจากเส้น ค่อย ๆ ลามระหว่างค้าง
        for (let i = 0; i < (low ? 8 : 16); i++) {
          const k = ((i + 0.5) / (low ? 8 : 16)) * 2 - 1;
          const side = i % 2 ? 1 : -1;
          const o = along(k * 0.86);
          const pts = jag(o[0], o[1], slashA + side * (1.1 + 0.8 * rnd(i, 100)), L * (0.18 + 0.4 * rnd(i, 101)) * (1 - 0.55 * Math.abs(k)), i + 170, 5);
          const g = lin(h, 90 + 220 * rnd(i, 102), 230 + 220 * rnd(i, 102));
          if (g > 0) wire(cut(pts, g), 0.7 + 0.4 * tense, live * (0.3 + 0.5 * tense), '255,150,50', '#ffd98a');
        }
        blob(violet, tx, ty, L * (0.5 + 1.1 * tense), live * (0.25 + 0.55 * tense));
        // ตัวรอยฟัน: เรียวแหลมสองปลาย บางเฉียบ → แยกออก
        const thin = 2.4 + 0.5 * Math.sin(h / 6) + 2.6 * tense + 9 * kick(h + 18, 30);
        const midK = (1 + tail) / 2;
        const w = thin + L * 0.17 * open;
        for (const [m, col, o] of [
          [6, 'rgb(147,51,234)', 0.13],
          [3, 'rgb(192,90,255)', 0.26],
          [1.6, 'rgb(255,196,90)', 0.5],
          [0.8, '#fffaf0', 1],
        ] as const) {
          c.globalAlpha = o * live;
          c.fillStyle = col;
          const wm = open > 0 ? thin * m + L * 0.17 * open * mix(1, m, 0.12) : w * m;
          c.beginPath();
          c.moveTo(...along(tail));
          c.quadraticCurveTo(...along(midK, wm), ...along(1));
          c.quadraticCurveTo(...along(midK, -wm), ...along(tail));
          c.fill();
        }
        // คมดาบกัดไลฟ์: ประกายที่จุดสัมผัสวิ่งตามรอย + สะเก็ดพุ่งไปตามทางฟัน
        const bite = 1 - seg(h, 40, 95);
        if (bite > 0) {
          const [bx, by] = along(tail);
          blob(gold, bx, by, L * 0.75, bite);
          blob(violet, bx, by, L * 1.3, 0.7 * bite);
          for (let i = 0; i < 4; i++) dart(streakG, bx, by, slashA + (i * Math.PI) / 2, L * (i % 2 ? 0.34 : 0.75), 22, bite);
        }
        for (let i = 0; i < (low ? 24 : 80); i++) {
          const k = 1 - 2 * rnd(i, 150);
          const born = -18 + 80 * ((1 - k) / 2);
          const q = lin(h, born, born + 130 + 230 * rnd(i, 151));
          if (q <= 0 || q >= 1) continue;
          const o = along(k * 0.8);
          const a0 = slashA + Math.PI + (rnd(i, 152) - 0.5) * 1.7;
          const R = L * (0.25 + 1.15 * rnd(i, 153) ** 1.5) * outCubic(q);
          dart(i % 3 ? streakG : streakV, o[0] + Math.cos(a0) * R, o[1] + Math.sin(a0) * R, a0, L * 0.3 * (1 - q), 14, (1 - q) * 1.4);
        }
        // สะเก็ดไหลออกจากรอยระหว่างค้าง
        for (let i = 0; i < (low ? 12 : 40); i++) {
          const q = (rnd(i, 110) + h / (170 + 160 * rnd(i, 111))) % 1;
          const side = i % 2 ? 1 : -1;
          const o = along((rnd(i, 112) * 2 - 1) * 0.85, side * L * 0.3 * q * (0.3 + tense));
          blob(i % 3 ? gold : violet, o[0], o[1], 13 * (1 - q * 0.6), live * lin(h, 60, 110) * (1 - q) * (split < 0 ? 0.9 : 0));
        }
        // แยกออก: ระเบิดม่วงทอง + ผลึกกระเด็น
        if (split > 0) {
          const b = lin(split, 0, 620);
          const B = outCubic(b);
          ring(cutAt, L * 3.6 * B, (1 - b) ** 1.3, waveG);
          lens(cutAt, sd, SLASH * 2.6, L * 0.6 * Math.exp(-split / 110), 1);
          blob(violet, tx, ty, L * (1.2 + 4.6 * B), 0.85 * (1 - b) ** 1.3 * mix(1, flashScale(), 0.6));
          blob(gold, tx, ty, L * (0.6 + 2.6 * B), 0.9 * (1 - b) ** 1.9 * mix(1, flashScale(), 0.6));
          for (let i = 0; i < (low ? 26 : 90); i++) {
            // พุ่งออกตั้งฉากกับรอยฟันเป็นหลัก
            const side = i % 2 ? 1 : -1;
            const a0 = slashA + side * (Math.PI / 2 + (rnd(i, 120) - 0.5) * 1.9);
            const o = along((rnd(i, 121) * 2 - 1) * 0.8);
            const R = L * (0.15 + 2.1 * rnd(i, 122)) * B;
            const x = o[0] + Math.cos(a0) * R;
            const y = o[1] + Math.sin(a0) * R + 90 * b * b;
            if (i % 3) dart(i % 2 ? streakV : streakG, x, y, a0, L * 0.34 * (1 - b), 14, (1 - b) * 1.3);
            else {
              chip((i % 2 ? crystals : rocks)[i % 4]!, x, y, (12 + 30 * rnd(i, 123)) * (1 + 0.6 * (1 - b)), a0 + b * 6 * side, 1 - b ** 3);
              c.globalCompositeOperation = 'lighter';
            }
          }
        }
        // เถ้าธุลีร่วงกลับสู่ดิน
        const ash = h - MAGNA_HOLD - 90;
        if (ash > 0) {
          for (let i = 0; i < (low ? 30 : 130); i++) {
            const life = 700 + 560 * rnd(i, 130);
            const q = (ash - 120 * rnd(i, 131)) / life;
            if (q <= 0 || q >= 1) continue;
            const a0 = rnd(i, 132) * TAU;
            const R = L * (0.2 + 1.5 * rnd(i, 133)) * outCubic(q * 2.4);
            const x = tx + Math.cos(a0) * R + Math.sin(q * 7 + i) * 14;
            const y = ty + Math.sin(a0) * R * 0.75 + L * 0.75 * q * q;
            const hot = 1 - lin(q, 0.1, 0.5);
            if (hot > 0) blob(i % 3 ? violet : gold, x, y, 20, hot * 0.8);
            c.globalCompositeOperation = 'source-over';
            c.globalAlpha = (1 - q) * 0.85;
            c.fillStyle = i % 2 ? '#a99bb8' : '#5d4d70';
            const sz = 2 + 3.2 * rnd(i, 134);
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
        style={{ opacity: 0, background: 'radial-gradient(ellipse at 50% 60%, #241038 0%, #0d0618 55%, #030108 100%)' }}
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

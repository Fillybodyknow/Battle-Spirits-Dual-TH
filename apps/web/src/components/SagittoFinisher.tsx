/**
 * ท่าปิดเกมของ เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน (REVIVAL): "ศรปิดดาราจักร"
 * สนามมืด การ์ดเหวี่ยงตัวลอยขึ้น → กลุ่มดาวคนยิงธนู → ดาวหมุนเข้าที่เป็นคันธนูพลังงาน → เจ็ม + แสงรอบสนามถูกดูดมาหลอมเป็นศรแสงทอง
 * → ง้างจนสุด กล้องดันเข้า → ปล่อย ศรทะลุวงเวท → ระเบิดแสงทองที่เป้า
 *
 * เจ้าของโปรเจกต์กำหนด (2026-12-25): ศร = พลังงานเรืองแสงสีทอง ห้ามเป็นรูปทึบมีขอบ · ห้ามเคลื่อนไหวแข็ง
 * → ทุกชิ้นวาดด้วยแสงซ้อน (lighter) ไม่มีเส้นขอบ · ท่าการ์ด กล้อง คันธนู มาจากฟังก์ชันเวลาเดียวกัน (pose / cam / pull) ไม่แยกเป็นคีย์เฟรมหยาบ
 *
 * id 'sagittoPierce' = ศรทะลวงดารา (ไลฟ์หมดด้วยเอฟเฟกต์ "เมื่อโจมตี" · เจ้าของโปรเจกต์ 2026-12-28): ง้างรวด → ศรเจาะการ์ดที่ถูกทำลาย
 * → การ์ดแตกเป็นละอองดาวถูกดูดเข้าศร → ศรใหญ่ขึ้นออกตัวรอบสอง ทะลุไลฟ์ → ฝนศรดาวตก (โค้ดเฉพาะท่านี้อยู่ใต้ `if (pierce)`)
 *
 * ภาพบน canvas เป็นฟังก์ชันของเวลาในแอนิเมชันการ์ด: FINAL BLOW ทำแอนิเมชันการ์ดช้าลง = ฉากนี้ช้าตามพอดี
 * แสงเรือง = ภาพที่วาดไว้ก่อน / รูปซ้อนหลายชั้น (ห้าม shadowBlur บน canvas เต็มจอ)
 */
import { useLayoutEffect, useRef } from 'react';
import { FINISHER_MS, PIERCE_MS, SAGITTO_HIT, SAGITTO_MS } from '../finishers';
import { flashScale, lightFx, shakeScale } from '../gfx';
import { clamp, ease, glowSprite, kick, lin, mix, outBack, outCubic, rgbOf, rnd, seg, sprite, streakSprite, TAU, type FinisherProps, type Pt } from './finisherKit';
import { ARCHER, BAND, GALAXY_AT, galaxySprite, innerSprite, outerSprite, signSprite, type Paint } from './sagittoWheel';
import { RING_AT, shardSprite, waveSprite } from './MagnaFinisher';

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
/** หัวศรพลังงาน: ใบแสงขอบคม ใจกลางขาวร้อน ขอบฟุ้งออกเป็นทอง (ปลายอยู่ขวาที่ x = HW-30) · ไม่มีเส้นขอบ */
const HW = 420;
const HH = 280;
let headImg: HTMLCanvasElement | null = null;
/** วาดครั้งเดียวต่อการเปิดแอป ทีละแถบ (คำนวณทุกจุด = หนัก) */
function* headSprite(done: (img: HTMLCanvasElement) => void): Paint {
  if (!headImg) {
    const cv = sprite(HW, HH, () => {});
    const g = cv.getContext('2d')!;
    const im = g.createImageData(HW, HH);
    const tip = HW - 30;
    // แสง = ผลรวมของใบ (เรียวไปปลาย) + ปีกคู่กวาดไปหลัง
    const wing: Pt[] = [];
    for (let i = 0; i <= 26; i++) {
      const k = i / 26;
      wing.push([mix(tip - 118, 40, k), 18 + 92 * Math.pow(k, 1.25)]);
    }
    for (let y = 0; y < HH; y++) {
      if (y % 20 === 19) yield;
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
    }
    g.putImageData(im, 0, 0);
    headImg = cv;
  }
  done(headImg);
}
/** การ์ดที่ถูกเจาะแตกเป็นกี่ชิ้น (แนวนอน × แนวตั้ง) */
const GRID = [7, 9] as const;

export function SagittoFinisher(p: FinisherProps) {
  const victimRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const auraRef = useRef<HTMLDivElement>(null);
  const darkRef = useRef<HTMLDivElement>(null);
  const skyRef = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);
  const wheelRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = cardRef.current!;
    const canvas = front.current!;
    const sky = skyRef.current!;
    const low = lightFx();
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    const boardW = darkRef.current!.clientWidth || W;
    const { target } = p;
    const pierce = p.id === 'sagittoPierce';
    const M = pierce ? PIERCE_MS : SAGITTO_MS;
    const X = PIERCE_MS;
    const END = FINISHER_MS[p.id].end;
    /** ระเบิด · ซูเปอร์โนวา (ms หลังกระทบ) */
    const { boom: HOLD, nova: NOVA } = SAGITTO_HIT;

    // ---- ที่ยืนยิง: กลางสนามฝั่งผู้โจมตี หันหัวไปหาเป้า ----
    const down = target.y > p.cy ? 1 : -1;
    const S = { x: mix(p.cx, boardW / 2, 0.8), y: H / 2 - down * H * 0.3 };
    const dist = Math.hypot(target.x - S.x, target.y - S.y) || 1;
    const u = { x: (target.x - S.x) / dist, y: (target.y - S.y) / dist };
    const n = { x: -u.y, y: u.x };
    const ang = Math.atan2(u.y, u.x);
    const scale = Math.min(1.9, (H * 0.25) / p.h);
    const aim = (Math.atan2(-down * u.x, Math.abs(u.y)) * 180) / Math.PI;
    const L = Math.min(boardW * 0.27, H * 0.36);
    const G = p.h * scale * 0.5 + L * 0.1;
    /** ระยะยิงในฉาก: ไกลกว่าจอหลายเท่า กล้องวิ่งตามศรไป (dist = ระยะบนจอ) */
    const D = dist * 6;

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
    /** หัวศรบนทางบิน */
    const from = nockOf(1, 1) + arrowLen;

    // ---- ฟังก์ชันเวลาของทั้งฉาก ----
    const rel = (t: number) => t - M.release;
    /** จังหวะง้างทั้งสาม: แรงกระตุกตอนกระชากสาย (เบา → หนัก) */
    const beat = (t: number) => M.pulls.reduce((a, at, i) => a + (0.55 + 0.35 * i) * kick(t - at, 55), 0);
    /** พลังสะสม 0 → 1 ขึ้นเป็นขั้นตามจังหวะง้าง */
    const charge = (t: number) => M.pulls.reduce((a, at) => a + outCubic(lin(t, at, at + 260)) / 3, 0);
    /** ง้างสาย: กระชาก 3 ครั้ง ค้างฝืนระหว่างครั้ง · ปล่อย = ดีดเลยแล้วสั่นหาย */
    const pull = (t: number) => {
      const r = rel(t);
      if (r >= 0) return Math.exp(-r / 150) * Math.cos(r / 30);
      return M.pulls.reduce((a, at, i) => a + [0.34, 0.33, 0.33][i]! * outBack(lin(t, at - 30, at + 230), 2.2), 0) - 0.02 * Math.sin(t / 60) * lin(t, M.pulls[0], M.freeze) * (1 - seg(t, M.freeze, M.freeze + 80));
    };
    /** แรงเกร็ง (การ์ด/ศรสั่น) เพิ่มขึ้นตอนใกล้สุด */
    const strain = (t: number) => (rel(t) >= 0 ? 0 : (0.25 * charge(t) + 0.75 * lin(t, M.pulls[1], M.freeze) ** 2 + 0.9 * beat(t)) * (1 - 0.9 * seg(t, M.freeze, M.freeze + 90)));
    /** กล้อง: ดันเข้าช้า ๆ ตลอดการง้าง → ปล่อยแล้วกระชากออก */
    const cam = (t: number) => {
      const r = rel(t);
      const push = 0.05 * seg(t, 0, 900) + 0.1 * charge(t) + 0.045 * beat(t) + 0.07 * lin(t, M.freeze, M.release);
      if (r < 0) return 1 + push;
      const near = pierce ? 0.2 * kick(t - X.pierce, 50) + 0.14 * seg(t, X.pierce, X.relaunch - 80) * (1 - seg(t, X.relaunch, X.relaunch + 110)) + 0.16 * kick(t - X.burst, 60) - 0.09 * kick(t - X.relaunch, 90) : 0;
      return 1 + (0.22 * Math.exp(-r / 55) - 0.07 * kick(r, 130) + near) * (1 - seg(t, M.hit - 150, M.hit));
    };
    /** กล้องไถล (px ตามแนวยิง): ยืนต่ำ → ระหว่างง้างเลื่อนขึ้นให้หางศรไม่ตกขอบจอ → ปล่อยแล้วไถลตามศร · ศรถึงเป้า = 0 (ตรงจุดชนพอดี) */
    const pan = (t: number) => {
      const r = rel(t);
      const up = H * 0.11 * seg(t, M.draw + 100, M.freeze);
      return r < 0 ? up : (up * Math.exp(-r / 150) - L * 0.16 * kick(r, 110)) * (1 - seg(t, M.hit - 130, M.hit));
    };

    const FLY = M.hit - M.release;
    /** ศรทะลวงดารา: ศรถึงการ์ดที่ K1 ของทาง ดันไปถึง K2 ระหว่างดูดพลัง แล้วออกตัวรอบสอง */
    const K1 = 0.4;
    const K2 = 0.41;
    const flight = (t: number) => {
      if (!pierce) return Math.pow(lin(t, M.release, M.hit), 1.35);
      if (t < X.pierce) return K1 * Math.pow(lin(t, X.release, X.pierce), 1.35);
      if (t < X.relaunch) return mix(K1, K2, lin(t, X.pierce, X.relaunch));
      return mix(K2, 1, Math.pow(lin(t, X.relaunch, X.hit), 1.6));
    };
    /** ศรผ่านจุด k ของทาง (0 → 1) ตอนไหน */
    const passAt = (k: number) => {
      if (!pierce) return M.release + FLY * Math.pow(k, 1 / 1.35);
      if (k <= K1) return X.release + (X.pierce - X.release) * Math.pow(k / K1, 1 / 1.35);
      if (k <= K2) return mix(X.pierce, X.relaunch, (k - K1) / (K2 - K1));
      return X.relaunch + (X.hit - X.relaunch) * Math.pow((k - K2) / (1 - K2), 1 / 1.6);
    };
    /** ศรทะลวงดารา: หัวศรอยู่ตรงไหนบนจอ (px ตามแนวยิงจาก S) · กล้องคำนวณย้อนจากค่านี้ */
    const tipOnScreen = (t: number) => {
      if (t < X.pierce) return mix(from * cam(X.release), dist * 0.52, lin(t, X.release, X.pierce));
      if (t < X.relaunch) return dist * (mix(0.52, 0.6, outCubic(lin(t, X.pierce, X.relaunch - 200))) - 0.07 * seg(t, X.relaunch - 190, X.relaunch));
      return dist * mix(0.53, 1, Math.pow(lin(t, X.relaunch, X.hit), 1.7));
    };
    /** กล้องวิ่งตามศร: เลื่อนไปแล้วกี่ px (การ์ด/คันธนูหลุดไปข้างหลัง · กลับมาตอนการ์ดเดินทางกลับช่อง) */
    const chase = (t: number) => {
      if (!pierce) return (D - dist) * Math.pow(flight(t), 1.12);
      return t <= X.release ? 0 : mix(from, D, flight(t)) * cam(t) - tipOnScreen(t);
    };
    /** การ์ดที่จะถูกเจาะ: กลางการ์ดบนจอ (px ตามแนวยิง) + ขนาดเทียบของจริง · อยู่ไกล = เล็ก → พุ่งเข้ามาตามกล้อง */
    const victimAt = (t: number): [number, number] => {
      const q = lin(t, X.release, X.pierce) ** 2;
      return [t < X.pierce ? mix(dist * 0.72, dist * 0.52 + pan(X.pierce) - L * 0.24, q) : tipOnScreen(t) + pan(t) - L * 0.24, mix(0.84, 1, q)];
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
      const back = r < 0 ? 0.13 * d : 0.62 * kick(r, 80);
      const jit = strain(t) * 2.2;
      const fwd = -L * back + Math.sin(t / 330) * 7 * float + jit * Math.sin(t * 0.21);
      const lat = L * 0.3 * swing + Math.sin(t / 470) * 6 * float + jit * Math.sin(t * 0.29 + 1);
      const c = mix(1, cam(t), on);
      const f = fwd * on * c + pan(t) * on - Math.min(chase(t), dist + H) * (1 - home);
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
    p.onStart({ x: target.x, y: target.y, anim, time: p.delay + M.hit, dir: Math.atan2(u.y, u.x) });

    // การ์ดที่ถูกเจาะ: ถูกดึงจากช่องเดิมมาลอยขวางทางยิง สั่นตอนถูกเล็ง → หายตอนแตก (เศษวาดบน canvas)
    const v = p.victim;
    /** ขนาดเต็มของการ์ดตอนถูกเจาะ */
    const vh = Math.min(H * 0.3, dist * 0.46);
    const vw = v ? (vh * v.w) / v.h : vh * 0.68;
    if (v && victimRef.current) {
      const N = Math.round(X.burst / 16);
      const node = victimRef.current;
      const fly = node.animate(
        Array.from({ length: N + 1 }, (_, i) => {
          const t = (i / N) * X.burst;
          const go = ease(lin(t, 180, 960));
          const [f, k] = victimAt(t);
          const fear = 0.5 * seg(t, X.pulls[0], X.freeze) + (t > X.pierce ? 3 * Math.exp(-(t - X.pierce) / 160) + 1.6 * lin(t, X.pierce, X.burst) : 0);
          const x = mix(v.cx, S.x + u.x * f, go) + Math.sin(t * 0.9) * 2.4 * fear;
          const y = mix(v.cy, S.y + u.y * f, go) - Math.sin(go * Math.PI) * H * 0.03 + Math.cos(t * 0.77) * 2.4 * fear;
          const s = mix(1, (vh / v.h) * k, go) * (1 + 0.1 * kick(t - X.pierce, 40));
          const roll = (v.lying ? 90 : 0) * (1 - go) + aim * go + Math.sin(go * Math.PI) * 14 + Math.sin(t / 380) * 1.6 * go * (t < X.release ? 1 : 0);
          return { transform: `translate(${(x - v.cx).toFixed(2)}px,${(y - v.cy).toFixed(2)}px) rotate(${roll.toFixed(2)}deg) scale(${s.toFixed(4)})`, filter: `brightness(${(1 + 1.6 * kick(t - X.pierce, 40) + 1.4 * lin(t, X.burst - 110, X.burst)).toFixed(2)})`, opacity: i === N ? 0 : 1 };
        }),
        { duration: X.burst, delay: p.delay, fill: 'both' },
      );
      fly.onfinish = () => {
        node.style.visibility = 'hidden';
      };
    }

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
          Array.from({ length: 121 }, (_, i) => {
            const t = (i / 120) * M.hit;
            const z = 1 + (cam(t) - 1) * 0.55 * sk * (1 - seg(t, M.hit - 90, M.hit));
            const s = strain(t) * 1.5 * sk;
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
      fade(darkRef.current, [[0, 0], [700, 0.84], [M.draw, 0.86], [M.freeze, 0.95], [M.release, 0.97], [M.release + 90, 1], [M.hit - 110, 1], [M.hit, 0.86], [M.hit + 200, 0.8], [M.hit + NOVA - 40, 0.94], [M.hit + NOVA + 480, 0.86], [END - 60, 0], [END, 0]]),
      fade(sky, [[0, 0], [900, 1], [M.hit, 0.9], [M.hit + 700, 0.5], [END - 300, 0], [END, 0]]),
      fade(auraRef.current, [[0, 0], [M.rise, 0.4], [M.draw, 0.5], [M.freeze, 1], [M.release + 120, 1], [M.hit + 500, 0.3], [END - 300, 0], [END, 0]]),
    ];

    // ---- ภาพแสงที่วาดไว้ก่อน ----
    const star = starSprite();
    const gold = glowSprite('255,190,60');
    const orange = glowSprite('255,120,24');
    const streak = streakSprite('255,170,40');
    let head: HTMLCanvasElement | null = null;
    const wave = waveSprite('255,150,40');
    const rocks = [1, 2, 3, 4].map((i) => shardSprite(i + 40, false, ['#c98a4a', '#7a4a26', '#3d2414', '#2a180e', '#59351c', '#94602f']));
    /** เสาแสง: ขอบฟุ้งสองข้าง หัวท้ายจาง */
    const pillar = sprite(256, 64, (g) => {
      const v = g.createLinearGradient(0, 0, 0, 64);
      for (const [k, col] of [[0, 'rgba(255,130,20,0)'], [0.25, 'rgba(255,160,40,0.4)'], [0.42, 'rgba(255,226,140,0.95)'], [0.5, '#fff'], [0.58, 'rgba(255,226,140,0.95)'], [0.75, 'rgba(255,160,40,0.4)'], [1, 'rgba(255,130,20,0)']] as const) v.addColorStop(k, col);
      g.fillStyle = v;
      g.fillRect(0, 0, 256, 64);
      g.globalCompositeOperation = 'destination-in';
      const e = g.createLinearGradient(0, 0, 256, 0);
      for (const [k, a] of [[0, 0], [0.3, 0.9], [0.62, 1], [1, 0]] as const) e.addColorStop(k, `rgba(0,0,0,${a})`);
      g.fillStyle = e;
      g.fillRect(0, 0, 256, 64);
    });
    /** เวลาจริงตั้งแต่กระทบ (ไม่คลานตามสโลว์ของ FINAL BLOW) */
    let hr = -1;
    let lastNow = 0;
    const sideRgb = { l: rgbOf(p.limbs.left ?? '#fbbf24'), r: rgbOf(p.limbs.right ?? '#fbbf24') };
    const sideGlow = { l: glowSprite(sideRgb.l), r: glowSprite(sideRgb.r) };
    const gemGlow = p.gems.map((g) => glowSprite(rgbOf(g.hex)));
    const gemImg = p.gems.map((g) => {
      if (!g.img) return null;
      const im = new Image();
      im.src = g.img;
      return im;
    });
    /** ภาพการ์ดที่ถูกเจาะ (ไว้แตกเป็นเศษ) + เศษ: มุมสี่จุดของแต่ละชิ้นเป็นสัดส่วนของการ์ด */
    const vImg = v?.img ? Object.assign(new Image(), { src: v.img }) : null;
    const [GX, GY] = low ? ([4, 5] as const) : GRID;
    const corner = (x: number, y: number): Pt => [(x + (x % GX ? (rnd(x * 13 + y, 201) - 0.5) * 0.75 : 0)) / GX - 0.5, (y + (y % GY ? (rnd(x * 13 + y, 202) - 0.5) * 0.75 : 0)) / GY - 0.5];
    const shards = Array.from({ length: pierce ? GX * GY : 0 }, (_, i) => {
      const x = i % GX;
      const y = Math.floor(i / GX);
      const pts = [corner(x, y), corner(x + 1, y), corner(x + 1, y + 1), corner(x, y + 1)];
      return { pts, mid: [pts.reduce((a, q) => a + q[0] / 4, 0), pts.reduce((a, q) => a + q[1] / 4, 0)] as Pt };
    });
    /** แผ่นรูปการ์ดขอบฟุ้ง: ใช้ลบแสงที่ทับหน้าการ์ด */
    const veil = sprite(96, 132, (g) => {
      for (let i = 0; i < 6; i++) {
        g.fillStyle = `rgba(0,0,0,${i === 5 ? 1 : 0.22})`;
        g.beginPath();
        g.roundRect(i * 1.6, i * 1.6, 96 - i * 3.2, 132 - i * 3.2, 9);
        g.fill();
      }
    });
    /** ศรทะลวงดารา: กันแสงไม่ให้ทับการ์ดผู้ยิงกับการ์ดที่ถูกเล็งระหว่างง้าง (เจ้าของโปรเจกต์ทัก 2026-12-28: มองไม่เห็นการ์ด) */
    const keepCards = (t: number, own: number, foe: number) => {
      const wipe = (fwd: number, w: number, hh: number, a: number) => {
        if (a <= 0.004) return;
        c.save();
        c.translate(S.x + u.x * fwd, S.y + u.y * fwd);
        c.rotate((aim * Math.PI) / 180);
        c.globalAlpha = a;
        c.drawImage(veil, -w * 0.53, -hh * 0.53, w * 1.06, hh * 1.06);
        c.restore();
      };
      c.save();
      c.setTransform(res, 0, 0, res, 0, 0);
      c.globalCompositeOperation = 'destination-out';
      const z = scale * cam(t);
      wipe(-L * 0.13 * pull(t) * cam(t) + pan(t), p.w * z, p.h * z, own * seg(t, 700, 900) * (1 - lin(t, X.release, X.release + 60)));
      if (v) {
        const [vf, vk] = victimAt(t);
        wipe(vf, vw * vk, vh * vk, foe * seg(t, 800, 1000) * (1 - lin(t, X.pierce - 40, X.pierce)));
      }
      c.restore();
    };
    /** รอยร้าวทองบนการ์ดจากรูกลางใบ (สัดส่วนของการ์ด) */
    const fissures = Array.from({ length: 11 }, (_, i) => {
      const a = (i / 11) * TAU + (rnd(i, 211) - 0.5) * 0.4;
      return Array.from({ length: 7 }, (_, k): Pt => {
        const q = k / 6;
        const w = a + (rnd(i * 7 + k, 212) - 0.5) * 0.5 * q;
        const R = q * (0.42 + 0.2 * rnd(i, 213));
        return [clamp(0.5 + Math.cos(w) * R * 1.1) - 0.5, clamp(0.5 + Math.sin(w) * R) - 0.5];
      });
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

    const gemsIn = p.gems.slice(0, 12);
    const absorbAt = gemsIn.map((_, i) => M.pulls[Math.min(2, Math.floor((i * 3) / Math.max(1, gemsIn.length)))]! - 10 + (i % 4) * 45);
    const SUCK = low ? 36 : 170;
    const DUST = low ? 90 : 440;
    const SPIKE = low ? 14 : 30;
    /** รอยแตกรอบตัวการ์ดตอนง้าง (ขวาง, หน้า) · เส้นที่ i แตกในจังหวะ i % 3 ยาวขึ้นทุกจังหวะ */
    const cracks = Array.from({ length: low ? 9 : 21 }, (_, i) => {
      const a = (i / (low ? 9 : 21)) * TAU + (rnd(i, 81) - 0.5) * 0.35;
      const R = L * (0.75 + 0.35 * (i % 3) + 0.4 * rnd(i, 82));
      return Array.from({ length: 8 }, (_, k): Pt => {
        const q = 0.24 + (k / 7) * 0.76;
        const w = a + (rnd(i * 9 + k, 83) - 0.5) * 0.24;
        return [Math.cos(w) * R * q, Math.sin(w) * R * q * 0.7];
      });
    });
    /** ร่องไฟที่พื้นตามทางยิง: (ขวาง, k ของทาง) + กิ่ง */
    const RIFT_N = low ? 60 : 128;
    const rift = Array.from({ length: RIFT_N + 1 }, (_, i): Pt => [(rnd(i, 51) - 0.5) * L * 0.09, i / RIFT_N]);
    const twigs = Array.from({ length: low ? 26 : 84 }, (_, i) => {
      const at = 1 + Math.floor(rnd(i, 52) * (RIFT_N - 1));
      const side = i % 2 ? 1 : -1;
      const reach = L * (0.12 + 0.3 * rnd(i, 53));
      return { at, pts: [0, 0.35, 0.7, 1].map((k): Pt => [side * reach * k + (rnd(i * 5 + k * 10, 54) - 0.5) * L * 0.05 * k, (rnd(i, 55) - 0.25) * reach * 0.8 * k]) };
    });

    /** ศรหนา/สว่างขึ้นตามพลังสะสม (เงียบวูบ = บีบเหลือเส้นคม · ปล่อย = เต็มแรง) */
    let boost = 1;
    /** ศรพลังงาน: หัวที่ระยะ headF ยาว len · build = หลอมถึงไหน */
    const energyArrow = (headF: number, len: number, build: number, al: number, ft: number, power: number, flying: number) => {
      const tipF = headF - len * (1 - build);
      const body = len * build;
      const tailF = tipF - body;
      const [hx, hy] = pt(0, tipF);
      const sc = arrowScale * (0.92 + 0.08 * Math.sin(ft / 60)) * (1 + power * 0.25) * boost;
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
        if (head) c.drawImage(head, (-w * (HW - 30)) / HW, -h / 2, w, h);
        c.restore();
      }
      blob(gold, hx, hy, L * (0.14 + 0.1 * power) * sc, 0.6 * al);
    };

    // ---- วงล้อ 12 ราศีหลังการ์ด: ภาพวาดไว้ก่อน แค่หมุน/ย่อขยายทุกเฟรม ----
    const wheelR = Math.min(H * 0.385, boardW * 0.42);
    // ต่ำพอให้ราศีธนูที่ล็อกบนสุดไม่ทับไลฟ์
    const wheelAt = G * 0.3;
    const wheel = wheelRef.current!;
    const wq = low ? 0.6 : Math.min(window.devicePixelRatio || 1, 1.25);
    const lay = (img: HTMLCanvasElement, size: number) => {
      Object.assign(img.style, { position: 'absolute', left: `${-size / 2}px`, top: `${-size / 2}px`, width: `${size}px`, height: `${size}px`, willChange: 'transform, opacity' });
      wheel.appendChild(img);
      return img;
    };
    const [outerImg, outerPaint] = outerSprite(Math.round(wheelR * 2 * wq), low);
    const outer = lay(outerImg, wheelR * 2);
    const inner = lay(innerSprite(Math.round(wheelR * 2 * wq)), wheelR * 2);
    const signSize = wheelR * 0.34;
    const signs = Array.from({ length: 12 }, (_, i) => ({
      dim: lay(signSprite(i, Math.round(signSize * wq), false), signSize),
      lit: lay(signSprite(i, Math.round(signSize * wq), true), signSize),
      // จังหวะละ 4 ราศี ไล่รอบวง · ราศีธนูติดเป็นดวงสุดท้าย
      at: M.pulls[Math.floor(((i - ARCHER + 11) % 12) / 4)]! + (((i - ARCHER + 11) % 12) % 4) * 55,
    }));
    /** วงล้อล็อก: ราศีธนูชี้ไปทางเป้า */
    const LOCK = M.pulls[2] + 230;
    const wheelTurn = (t: number) =>
      ang - (ARCHER / 12) * TAU - (1.1 * (1 - ease(lin(t, 500, LOCK))) + M.pulls.reduce((a, at) => a + 0.52 * (1 - outBack(lin(t, at - 20, at + 250), 1.6)), 0));
    const signPos = (i: number, t: number): Pt => {
      const a = wheelTurn(t) + (i / 12) * TAU;
      return [S.x + u.x * wheelAt + Math.cos(a) * wheelR * BAND, S.y + u.y * wheelAt + Math.sin(a) * wheelR * BAND];
    };
    let galaxy: HTMLCanvasElement | null = null;
    // ภาพใหญ่วาดทีละส่วน เฟรมละส่วน ตามลำดับที่ใช้ (วงล้อ → หัวศร → ดาราจักร) · รวมทีเดียวตอนเริ่ม = ฉากค้างครึ่งวินาที
    const paints: Paint[] = [outerPaint, headSprite((i) => (head = i)), galaxySprite(low, (i) => (galaxy = i))];
    let warmed = false;

    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const t = Number(anim.currentTime ?? 0) - p.delay;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, canvas.width, canvas.height);
      if (paints[0]?.next().done) paints.shift();
      if (t <= 0 || t >= END) return;
      // ส่งดาราจักรเข้าการ์ดจอก่อนถึงซูเปอร์โนวา
      if (galaxy && !warmed) {
        warmed = true;
        c.globalAlpha = 0.004;
        c.drawImage(galaxy, 0, 0, 8, 8);
      }
      const z = cam(t);
      const slide = pan(t) - chase(t);
      c.setTransform(res * z, 0, 0, res * z, res * (S.x + u.x * slide - S.x * z), res * (S.y + u.y * slide - S.y * z));
      c.globalCompositeOperation = 'lighter';
      const r = rel(t);
      const h = t - M.hit;
      // วงล้อ: ผุดตอนกลุ่มดาวขึ้น → ปล่อยศร = ขยายพุ่งออกแล้วหาย
      {
        const show = seg(t, 520, 1150) * (1 - lin(r, 0, 260));
        wheel.style.opacity = String(show * (r < 0 ? 0.5 + 0.32 * charge(t) + 0.3 * beat(t) - 0.25 * seg(t, M.freeze, M.freeze + 160) : 1));
        if (show > 0) {
          const s = z * mix(0.72, 1, outBack(lin(t, 520, 1200), 1.3)) * (1 + 0.035 * beat(t)) * (1 + 1.3 * outCubic(lin(r, 0, 300)));
          const f = slide + wheelAt * z;
          wheel.style.transform = `translate(${(S.x + u.x * f).toFixed(1)}px,${(S.y + u.y * f).toFixed(1)}px) scale(${s.toFixed(4)})`;
          const turn = wheelTurn(t);
          outer.style.transform = `rotate(${turn.toFixed(4)}rad)`;
          inner.style.transform = `rotate(${(-turn * 1.6 + t / 2600).toFixed(4)}rad)`;
          signs.forEach((sg, i) => {
            const a = turn + (i / 12) * TAU;
            const on = lin(t, sg.at, sg.at + 110);
            const pop = kick(t - sg.at, 90);
            const chief = i === ARCHER ? 0.35 * seg(t, LOCK - 60, LOCK + 120) + 0.35 * kick(t - LOCK, 90) : 0;
            const at = `translate(${(Math.cos(a) * wheelR * BAND).toFixed(1)}px,${(Math.sin(a) * wheelR * BAND).toFixed(1)}px) rotate(${(a + Math.PI / 2).toFixed(4)}rad)`;
            sg.dim.style.transform = at;
            sg.dim.style.opacity = String(1 - on);
            sg.lit.style.transform = `${at} scale(${(1 + 0.45 * pop + chief).toFixed(3)})`;
            sg.lit.style.opacity = String(on);
          });
        }
      }
      if (h >= 0) {
        const now = performance.now();
        hr = hr < 0 ? 0 : hr + Math.min(30, now - lastNow);
        lastNow = now;
        // ปล่อยสโลว์: ขึ้นเหนือแผ่นมืดของ FINAL BLOW (z 60) ไม่งั้นเสาแสงหมองครึ่งจอ
        if (h >= HOLD && front.current) front.current.style.zIndex = '61';
      }
      // เวลาของพลังงาน: ช้าลงมากตอนกลั้นหายใจ (ไม่หยุดสนิท)
      const hold = clamp((t - M.freeze) / (M.release - M.freeze));
      const ft = t < M.freeze ? t : M.freeze + hold * (M.release - M.freeze) * 0.22 + Math.max(0, r);
      const d = pull(t);
      const lv = charge(t);
      const hush = r < 0 ? seg(t, M.freeze, M.freeze + 160) : 0;
      boost = pierce && r >= 0 ? 1.35 + 1.15 * seg(t, X.burst + 120, X.relaunch - 60) + 0.5 * kick(t - X.relaunch, 70) + 0.3 * kick(t - X.pierce, 60) : r >= 0 ? 1.75 : (pierce ? 0.62 : 1) * (0.72 + 0.78 * lv + 0.22 * beat(t)) * (1 - 0.45 * hush);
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

      // ---- พื้นใต้การ์ดรับแรงง้าง: รอยแตกลามทีละจังหวะ + คลื่นอัดเข้าแล้วกระแทกออก + หินลอย ----
      const groundA = (r < 0 ? 1 - 0.65 * hush : 1) * (1 - seg(r, 200, 420));
      if (t > M.pulls[0] - 260 && groundA > 0) {
        const o = pt(0, L * 0.12);
        blob(orange, o[0], o[1], L * (1.2 + 1.7 * lv + 0.5 * beat(t)), groundA * (0.3 * lv + 0.4 * beat(t)));
        for (const [i, cr] of cracks.entries()) {
          const at = M.pulls[i % 3]!;
          const g = outCubic(lin(t, at, at + 200));
          if (g <= 0) continue;
          const n0 = Math.max(2, Math.ceil(g * (cr.length - 1)) + 1);
          wire(cr.slice(0, n0).map(([x, y]) => pt(x, y + L * 0.12)), 1.5 + 0.9 * lv + 2 * beat(t), groundA * (0.45 + 0.4 * beat(t)), '255,110,20');
        }
        M.pulls.forEach((at, i) => {
          const g = pt(0, G);
          const into = lin(t, at - 230, at);
          const out = lin(t, at, at + 420);
          const put = (R: number, al: number) => {
            const s = R / RING_AT;
            c.globalAlpha = Math.min(1, Math.max(0, al));
            c.drawImage(wave, g[0] - s, g[1] - s, s * 2, s * 2);
          };
          if (into > 0 && into < 1) put(L * mix(1.7 + 0.25 * i, 0.15, into * into), 0.6 * into);
          if (out > 0 && out < 1) {
            put(L * (0.15 + (1.5 + 0.55 * i) * outCubic(out)), (0.65 + 0.15 * i) * (1 - out) ** 1.5);
            blob(star, g[0], g[1], L * (1.3 + 0.5 * i) * (1 - out) ** 2, (1 - out) ** 2);
          }
        });
        // หินหลุดจากพื้นลอยขึ้นสูงขึ้นทีละจังหวะ → ปล่อยศร = ถูกกวาดออก
        c.globalCompositeOperation = 'source-over';
        for (let i = 0; i < (low ? 12 : 40); i++) {
          const at = M.pulls[i % 3]! + rnd(i, 91) * 120;
          const up = outCubic(lin(t, at, at + 900));
          if (up <= 0) continue;
          const side = rnd(i, 92) < 0.5 ? -1 : 1;
          const blown = r > 0 ? outCubic(lin(r, 0, 320)) : 0;
          const [x, y] = pt(side * L * (0.42 + 1.0 * rnd(i, 93) + 1.1 * blown), L * (rnd(i, 94) * 1.0 - 0.45) - L * 0.7 * blown);
          const s = (20 + 46 * rnd(i, 95) ** 2) * outBack(lin(t, at, at + 200));
          c.save();
          c.globalAlpha = 0.95 * (1 - blown);
          c.translate(x + Math.sin(t / 17 + i) * strain(t) * 1.5, y - (26 + 60 * rnd(i, 96)) * up - 5 * Math.sin(ft / 260 + i));
          c.rotate(rnd(i, 97) * TAU + (side * ft) / 900);
          c.drawImage(rocks[i % 4]!, -s / 2, -s / 2, s, s);
          c.restore();
        }
        c.globalCompositeOperation = 'lighter';
      }

      // ---- ราศีที่ติดแล้วส่งแสงเข้าศร · ล็อกครบ = ลำแสงจากราศีธนูลงหัวศร ----
      if (r < 0 && t > M.pulls[0]) {
        const goal = pt(0, G + L * 0.1);
        signs.forEach((sg, i) => {
          for (let j = 0; j < 3; j++) {
            const q = lin(t, sg.at + 40 + j * 70, sg.at + 400 + j * 70);
            if (q <= 0 || q >= 1) continue;
            const o = signPos(i, t);
            const k = q * q;
            dart(mix(o[0], goal[0], k), mix(o[1], goal[1], k), Math.atan2(goal[1] - o[1], goal[0] - o[0]), L * (0.12 + 0.45 * q), 20 - j * 4, Math.sin(q * Math.PI) ** 0.6);
          }
        });
        const lk = seg(t, LOCK, LOCK + 140) * (1 - 0.6 * hush);
        if (lk > 0) {
          const o = signPos(ARCHER, t);
          wire([o, goal], 2 + 3 * kick(t - LOCK, 100), lk * 0.55, '255,150,30');
          blob(star, o[0], o[1], L * (0.35 + 0.9 * kick(t - LOCK, 90)), lk);
        }
      }

      // ---- กล้องวิ่งตามศร: เส้นความเร็วสองข้างทาง ----
      if (r > 0 && h < 120) {
        const leg = pierce ? (t < X.relaunch ? 0.8 * Math.sin(Math.PI * lin(t, X.release - 40, X.pierce + 60)) : 1.25 * Math.sin(Math.PI * Math.min(1, 0.15 + 0.7 * lin(t, X.relaunch, X.hit)))) : Math.sin(Math.PI * Math.min(1, 0.12 + 0.8 * lin(t, M.release, M.hit)));
        const v = leg * (1 - seg(h, 0, 120));
        for (let i = 0; i < (low ? 70 : 280); i++) {
          const side = i % 2 ? 1 : -1;
          const [x, y] = pt(side * boardW * (0.05 + 0.5 * rnd(i, 101)), mix(-dist * 0.2, D + dist * 0.4, rnd(i, 102)));
          dart(x, y, ang, L * (1.1 + 2.4 * rnd(i, 103)) * v, 5 + 13 * rnd(i, 104), v * (0.25 + 0.5 * rnd(i, 105)));
        }
      }

      // ---- วงเวทเรียงตามทางยิง: ก่อตัวระหว่างง้าง · ศรทะลุ = แตกออก ----
      [0.085, 0.118, 0.165, 0.23, 0.31, 0.4, 0.5, 0.61, 0.73, 0.86].forEach((k, i) => {
        const born = seg(t, M.pulls[Math.min(i, 2)]! - 40, M.pulls[Math.min(i, 2)]! + 280);
        const pass = passAt(lin(D * k, from, D));
        const q = lin(t, pass, pass + 380);
        ring(D * k, L * (0.42 - (i % 3) * 0.05) * outBack(born) * (1 + 1.5 * outCubic(q)), born * (0.75 + 0.25 * Math.sin(ft / 90 + i)) * (1 - q) ** 1.6, ft / (420 - i * 45) * (i % 2 ? -1 : 1), 1.6 + 5 * q * (1 - q));
      });

      // พื้นแตก วงเวท ลำแสงราศี อยู่หลังการ์ดทั้งสองใบ
      if (pierce) keepCards(t, 1, 1);

      // ---- คันธนูพลังงาน ----
      if (bowA > 0) {
        for (const side of [-1, 1] as const) {
          const rgb = side < 0 ? sideRgb.l : sideRgb.r;
          const spr = side < 0 ? sideGlow.l : sideGlow.r;
          const N = low ? 14 : 28;
          const mid = Array.from({ length: N + 1 }, (_, i): Pt => pt(...bow((side * i) / N, d, open)));
          for (let i = 1; i <= 5; i++) {
            const g = mid[Math.round((i / 5) * N)]!;
            blob(spr, g[0], g[1], L * 0.5, bowA * (0.16 + 0.12 * d + 0.1 * pulse) * (1 - 0.6 * hush));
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
      const build = 0.42 * seg(t, M.pulls[0] - 120, M.pulls[0] + 240) + 0.38 * seg(t, M.pulls[1] - 60, M.pulls[1] + 200) + 0.2 * seg(t, M.pulls[2] - 60, M.pulls[2] + 180);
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
        const born = M.draw - 420 + i * 45;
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

      // ---- ปล่อย: คลื่นกระแทก + ทางแสงเกลียว + ละอองดาว ----
      if (r >= 0) {
        const f = flight(t);
        const g = pt(0, G);
        const q = lin(r, 0, 460);
        blob(gold, g[0], g[1], L * (0.8 + 1.7 * outCubic(q)), 0.95 * (1 - q) ** 2.2);
        ring(G, L * (0.2 + 1.15 * outCubic(q)), (1 - q) ** 1.8, r / 200, 3);
        {
          const s = (L * (0.3 + 1.9 * outCubic(lin(r, 0, 380)))) / RING_AT;
          c.globalAlpha = 0.9 * (1 - lin(r, 0, 380)) ** 1.5;
          c.drawImage(wave, g[0] - s, g[1] - s, s * 2, s * 2);
        }
        for (let i = 0; i < SPIKE; i++) {
          // แสงแตกจากสายไปด้านหลัง/ข้าง
          const a0 = ang + Math.PI + (rnd(i, 11) - 0.5) * 3.6;
          const R = L * (0.25 + rnd(i, 12) * 1.1) * outCubic(q);
          dart(g[0] + Math.cos(a0) * R, g[1] + Math.sin(a0) * R, a0, L * 0.3 * (1 - q), 12, (1 - q) ** 1.5);
        }
        const wakeA = (1 - seg(h, 120, 700)) * Math.min(1, r / 50);
        const N = low ? 110 : 240;
        for (let s = 0; s < 3; s++) {
          const pts: Pt[] = [];
          for (let i = 0; i <= N; i++) {
            const k = (i / N) * f;
            const age = Math.max(0, t - (passAt(k)));
            const amp = (7 + age * 0.14) * (0.4 + 0.6 * Math.sin(Math.min(1, k * 1.3) * Math.PI));
            pts.push(pt(Math.sin(k * 80 + (s * TAU) / 3 - age / 120) * amp, mix(from, D, k)));
          }
          wire(pts, 1.5, wakeA * 0.6);
        }
        for (let i = 0; i < DUST; i++) {
          const k = (i + rnd(i, 9)) / DUST;
          const age = t - (passAt(k));
          const life = 300 + rnd(i, 6) * 700;
          if (age < 0 || age > life) continue;
          const v = age / life;
          const a0 = rnd(i, 1) * TAU + age / 260;
          const sp = (12 + 105 * outCubic(v) * (0.4 + rnd(i, 3))) * arrowScale;
          const [x, y] = pt(Math.cos(a0) * sp, mix(from, D, k) + Math.sin(a0) * sp * 0.4 - 50 * v);
          const sz = i % 5 === 0;
          blob(sz ? star : i % 2 ? gold : orange, x, y, (sz ? 34 : 26) * (1 - v * 0.7), 0.9 * (1 - v));
        }
      }

      const boom = lin(h, HOLD, HOLD + 760);
      const B = outCubic(boom);
      // ---- ร่องไฟผ่าพื้นตามทางยิง: ขาวร้อน → ส้ม → ปะทุอีกครั้งตอนระเบิด ----
      if (r > 0) {
        const f = flight(t);
        const riftA = 1 - seg(h, NOVA, NOVA + 580);
        const flare = boom > 0 ? (1 - boom) ** 1.5 : 0;
        if (riftA > 0) {
          const at = (q: Pt): Pt => pt(q[0], mix(G + L * 0.1, D, q[1]));
          const line = rift.filter((q) => q[1] <= f).map(at);
          wire(line, 3.2 + 5 * flare, riftA * (0.75 + 0.25 * Math.sin(r / 40)), '255,110,20');
          for (const tw of twigs) {
            const root = rift[tw.at]!;
            if (root[1] > f) continue;
            const g = outCubic(lin(t, passAt(root[1]), passAt(root[1]) + 170));
            const o = at(root);
            wire(tw.pts.map(([lx, fy]): Pt => [o[0] + (n.x * lx + u.x * fy) * g, o[1] + (n.y * lx + u.y * fy) * g]), 1.3 + 2 * flare, riftA * 0.7, '255,110,20');
          }
          // ม่านไฟลุกจากร่อง
          for (let i = 1; i < rift.length; i++) {
            if (rift[i]![1] > f) break;
            const o = at(rift[i]!);
            blob(orange, o[0], o[1], L * (0.2 + 0.07 * Math.sin(r / 50 + i * 2) + 0.4 * flare), riftA * (0.24 + 0.6 * flare));
          }
        }
        // หินถูกแรงศรดีดออกสองข้างทาง
        c.globalCompositeOperation = 'source-over';
        for (let i = 0; i < (low ? 40 : 190); i++) {
          const k = 0.12 + 0.86 * rnd(i, 61);
          const age = t - (passAt(k)) + Math.max(0, Math.min(hr, 900) - Math.max(0, h)) * 0.45;
          const life = 620 + 520 * rnd(i, 62);
          if (age < 0 || age > life) continue;
          const v = age / life;
          const side = i % 2 ? 1 : -1;
          const [x, y] = pt(side * L * (0.06 + (0.35 + 0.85 * rnd(i, 63)) * outCubic(v)), mix(G, D, k) + L * 0.22 * rnd(i, 64) * v);
          const sz = (14 + 30 * rnd(i, 65) ** 2) * (1 - 0.4 * v);
          c.save();
          c.globalAlpha = 1 - v * v;
          c.translate(x, y - Math.sin(v * Math.PI) * 26);
          c.rotate(rnd(i, 66) * TAU + side * v * 7);
          c.drawImage(rocks[i % 4]!, -sz / 2, -sz / 2, sz, sz);
          c.restore();
        }
        c.globalCompositeOperation = 'lighter';
      }

      // ---- ศรทะลวงดารา: การ์ดที่ถูกเล็ง → ถูกเจาะ → แตกเป็นละอองดาวไหลวนเข้าศร → ศรออกตัวรอบสอง ----
      if (pierce && t < X.hit) {
        const [vf, vk] = victimAt(t);
        const at = (lat: number, fwd: number): Pt => [S.x + n.x * lat + u.x * fwd, S.y + n.y * lat + u.y * fwd];
        const [vx, vy] = at(0, vf);
        const tilt = (aim * Math.PI) / 180 + (v?.flip ? Math.PI : 0);
        const tip = r >= 0 ? tipOnScreen(t) + pan(t) : 0;
        c.save();
        c.setTransform(res, 0, 0, res, 0, 0);
        // วงเล็ง: หมุนบีบเข้า ล็อกพร้อมวงล้อ
        const aimA = seg(t, 760, 1100) * (1 - lin(t, X.pierce, X.pierce + 60));
        if (aimA > 0) {
          const lock = outBack(lin(t, X.pulls[0], LOCK), 1.4);
          const R = vh * mix(1.05, 0.62, lock) * vk * (1 + 0.12 * kick(t - LOCK, 70));
          blob(gold, vx, vy, R * 3.2, aimA * (0.1 + 0.1 * lv));
          c.save();
          c.translate(vx, vy);
          for (const [m, s, o] of [[8, '#ff9a1f', 0.14], [3.2, '#ffc84a', 0.34], [1.2, '#fff6d8', 0.95]] as const) {
            c.strokeStyle = s;
            c.globalAlpha = aimA * o;
            c.lineWidth = 1.7 * m;
            for (let i = 0; i < 4; i++) {
              const a0 = (i * TAU) / 4 + (1 - lock) * 2.6 + Math.PI / 4;
              c.beginPath();
              c.arc(0, 0, R, a0 - 0.5, a0 + 0.5);
              c.stroke();
              c.beginPath();
              c.arc(0, 0, R * 1.14, -a0 - 0.22, -a0 + 0.22);
              c.stroke();
              c.beginPath();
              c.moveTo(Math.cos(a0) * R * 0.86, Math.sin(a0) * R * 0.86);
              c.lineTo(Math.cos(a0) * R * 1.2, Math.sin(a0) * R * 1.2);
              c.stroke();
            }
          }
          c.restore();
          // ไม่มีการ์ดให้เจาะ (ออกจากสนามไปก่อนแล้ว): ดาวนำทางแทน
          if (!v) blob(star, vx, vy, vh * 0.8 * vk * (1 + 0.1 * Math.sin(t / 60)), aimA);
        }
        const pq = t - X.pierce;
        if (pq >= 0) {
          // เจาะ: วาบ + คลื่นอัด + ประกายพุ่งทะลุหลังการ์ด + รอยร้าวทอง
          const snap = Math.exp(-pq / 75);
          blob(star, vx, vy, vh * 1.9 * snap, snap);
          const w0 = (vh * (0.2 + 1.5 * outCubic(pq / 380))) / RING_AT;
          c.globalAlpha = 0.95 * (1 - lin(pq, 0, 380)) ** 1.4;
          c.drawImage(wave, vx - w0, vy - w0, w0 * 2, w0 * 2);
          for (let i = 0; i < SPIKE * 2; i++) {
            const q = lin(pq, 0, 240 + 260 * rnd(i, 221));
            const a = ang + (rnd(i, 222) - 0.5) * 1.5;
            const R = vh * (0.2 + 1.5 * rnd(i, 223)) * outCubic(q);
            dart(vx + Math.cos(a) * R, vy + Math.sin(a) * R, a, vh * 0.42 * (1 - q), 13, (1 - q) * 1.2);
          }
          const crackK = outCubic(lin(pq, 10, X.burst - X.pierce - 40));
          const broke = t - X.burst;
          if (broke < 0 && v) {
            for (const fs of fissures) {
              const n0 = Math.max(2, Math.ceil(crackK * 6) + 1);
              wire(
                fs.slice(0, n0).map(([x, y]): Pt => [vx + (Math.cos(tilt) * x * vw - Math.sin(tilt) * y * vh), vy + (Math.sin(tilt) * x * vw + Math.cos(tilt) * y * vh)]),
                1.5 + 1.6 * crackK,
                0.55 + 0.45 * crackK,
                '255,140,30',
              );
            }
            blob(star, vx, vy, vh * (0.35 + 0.5 * crackK), 0.9);
          }
          // แตก: เศษภาพจริงกระจายออก แล้วถูกดูดวนเข้าศรจนกลายเป็นแสง
          if (broke >= 0) {
            const flash = Math.exp(-broke / 110);
            blob(gold, vx, vy, vh * (1.6 + 2.4 * outCubic(broke / 300)), 0.95 * flashScale() * flash);
            blob(star, vx, vy, vh * 2.6 * flash, flash);
            for (const lag of [0, 90]) {
              const q = lin(broke, lag, lag + 460);
              const w1 = (vh * (0.3 + 2.1 * outCubic(q))) / RING_AT;
              c.globalAlpha = q > 0 ? 0.95 * (1 - q) ** 1.5 : 0;
              c.drawImage(wave, vx - w1, vy - w1, w1 * 2, w1 * 2);
            }
            const span = X.relaunch - X.burst;
            /** ทางของเศษ/ละออง: ดีดออก → โค้งวนกลับเข้าลำศร */
            const path = (sx: number, sy: number, seed: number, b: number): Pt => {
              const out = outCubic(lin(b, 0, 340));
              const back = lin(b, 190 + 170 * rnd(seed, 231), span - 40);
              const k = back * back * (2.2 - 1.2 * back);
              const a0 = Math.atan2(sy, sx) + (rnd(seed, 232) - 0.5) * 0.7;
              const R0 = Math.hypot(sx, sy) + vh * (0.3 + 0.75 * rnd(seed, 233)) * out;
              const R = R0 * (1 - k);
              const a = a0 + 2.7 * k;
              const goal = at(0, tip - arrowLen * (0.05 + 0.8 * rnd(seed, 234)) * k - L * 0.24 * (1 - k));
              return [goal[0] + Math.cos(a) * R, goal[1] + Math.sin(a) * R];
            };
            const ready = vImg?.complete && vImg.naturalWidth > 0;
            shards.forEach((sh, i) => {
              const mx = Math.cos(tilt) * sh.mid[0] * vw - Math.sin(tilt) * sh.mid[1] * vh;
              const my = Math.sin(tilt) * sh.mid[0] * vw + Math.cos(tilt) * sh.mid[1] * vh;
              const [x, y] = path(mx, my, i, broke);
              const k = lin(broke, 190, span - 40);
              const s = 1 - 0.85 * k * k;
              if (ready && v && k < 0.9) {
                c.save();
                c.globalCompositeOperation = 'source-over';
                c.globalAlpha = 1 - lin(k, 0.35, 0.85);
                c.translate(x, y);
                c.rotate(tilt + (rnd(i, 241) - 0.5) * 7 * outCubic(broke / 500) * (0.5 + k));
                c.scale(s * Math.cos(broke / (90 + 60 * rnd(i, 242))) || 0.01, s);
                c.beginPath();
                sh.pts.forEach(([qx, qy], j) => {
                  const lx = (qx - sh.mid[0]) * vw;
                  const ly = (qy - sh.mid[1]) * vh;
                  if (j) c.lineTo(lx, ly);
                  else c.moveTo(lx, ly);
                });
                c.closePath();
                c.save();
                c.clip();
                c.drawImage(vImg, (-0.5 - sh.mid[0]) * vw, (-0.5 - sh.mid[1]) * vh, vw, vh);
                c.restore();
                c.globalCompositeOperation = 'lighter';
                c.globalAlpha = (1 - k) * 0.9;
                c.strokeStyle = '#ffc04a';
                c.lineWidth = 2;
                c.stroke();
                c.restore();
              }
              // เย็นตัวกลับเป็นดาว: ยิ่งใกล้ศรยิ่งสว่าง
              blob(i % 3 ? gold : star, x, y, vh * (0.1 + 0.16 * k) * (1 - 0.5 * lin(k, 0.85, 1)), Math.min(1, 0.35 + k) * (1 - lin(broke, span - 40, span)));
            });
            for (let i = 0; i < (low ? 46 : 260); i++) {
              const sx = (rnd(i, 251) - 0.5) * vw;
              const sy = (rnd(i, 252) - 0.5) * vh;
              const b = broke - 90 * rnd(i, 253);
              if (b <= 0) continue;
              const a = path(sx, sy, i + 300, b);
              const z0 = path(sx, sy, i + 300, Math.max(0, b - 26));
              const sp = Math.hypot(a[0] - z0[0], a[1] - z0[1]);
              const end = 1 - lin(b, span - 90, span - 40);
              if (end > 0) dart(a[0], a[1], Math.atan2(a[1] - z0[1], a[0] - z0[0]), 10 + sp * 2.4, 7 + 8 * rnd(i, 254), 0.95 * end);
            }
            // ศรอิ่มพลัง: แสงเต้นที่หัวถี่ขึ้นเรื่อย ๆ
            const full = lin(broke, 260, span);
            const [hx, hy] = at(0, tip);
            blob(gold, hx, hy, L * (0.7 + 1.1 * full), 0.8 * full * (1 - lin(t, X.relaunch, X.relaunch + 200)));
            blob(star, hx, hy, L * (0.4 + 0.9 * full) * (1 + 0.18 * Math.sin((broke * broke) / 9000)), full * (1 - lin(t, X.relaunch + 60, X.relaunch + 260)));
          }
        }
        // ออกตัวรอบสอง: กำแพงเสียงแตกเป็นวงรีขวางทาง
        const go = t - X.relaunch;
        if (go >= 0) {
          const [ox, oy] = at(0, dist * 0.53 - arrowLen * 0.5);
          blob(star, ox, oy, L * 3 * Math.exp(-go / 90), Math.exp(-go / 90));
          c.save();
          c.translate(ox, oy);
          c.rotate(ang);
          for (let i = 0; i < 4; i++) {
            const q = lin(go, i * 45, i * 45 + 330);
            if (q <= 0 || q >= 1) continue;
            const R = (L * (0.25 + (1.7 - i * 0.25) * outCubic(q))) / RING_AT;
            c.globalAlpha = (1 - q) ** 1.3;
            c.save();
            c.translate(L * (0.5 * i - 0.2 + 0.5 * q), 0);
            c.scale(0.34, 1);
            c.drawImage(wave, -R, -R, R * 2, R * 2);
            c.restore();
          }
          c.restore();
        }
        c.restore();
      }

      // ---- ศร ----
      if (build > 0 && h < HOLD + 260) {
        const f = flight(t);
        const flying = r >= 0 ? Math.min(1, r / 60) : 0;
        const headF = r >= 0 ? (pierce ? mix(from, D, f) + dist * 1.9 * lin(hr, 0, 190) : mix(from, D + L * 0.07, f)) : tipF;
        const len = r >= 0 ? Math.max(arrowLen, Math.min(dist * 0.62, arrowLen * (1 + 1.1 * flying))) : arrowLen;
        const a = build > 0.02 ? clamp(build * 3) * (1 - seg(h, HOLD + 20, HOLD + 240)) : 0;
        c.save();
        // ปักแล้ว: ก้านสั่นถี่คลายลง แล้วฝืนสั่นอีกก่อนแตก (เวลาจริง)
        const quiver = hr >= 0 ? 9 * Math.exp(-hr / 160) * Math.sin(hr / 6) : jx;
        c.translate(n.x * quiver, n.y * quiver);
        energyArrow(headF, len, r >= 0 ? 1 : build, a, ft, Math.min(1, pulse * 0.6) + flying * 0.3, flying);
        c.restore();
        // ศรพาดบนการ์ดผู้ยิงแบบโปร่ง
        if (pierce && r < X.pierce - X.release) keepCards(t, 0.62, 0.75);
        // กลั้นหายใจ: ประกายปลายศรบานช้า ๆ + เส้นเล็ง
        const hk = seg(t, M.freeze - 40, M.freeze + 140) * (1 - seg(t, M.release, M.release + 70));
        if (hk > 0) {
          const [hx, hy] = pt(0, headF);
          const g = Math.sin(clamp(hold * 1.05) * Math.PI);
          blob(star, hx, hy, L * (0.3 + 0.95 * g), hk);
          const e = pt(0, mix(headF, dist, outCubic(hold * 1.6)));
          wire([[hx, hy], e], 0.9, 0.7 * hk);
          blob(star, target.x, target.y, 150 * g, hk);
        }
      }

      // ---- กระทบ: ไม่มีลูกกลมบังไลฟ์ · รอยร้าวรูปกลุ่มดาวลามออกจากจุดปัก → เสาแสงทอง ----
      if (h >= 0) {
        // กล้องเลื่อนไปแล้ว: ตำแหน่งในฉากของไลฟ์ (บนจอ = target)
        const [tx, ty] = pt(0, D);
        /** วงคลื่น: ขอบอยู่ที่รัศมี R */
        const shock = (R: number, al: number, sq = 1) => {
          if (al <= 0.004) return;
          c.save();
          c.globalAlpha = Math.min(1, al);
          c.translate(tx, ty);
          c.rotate(ang);
          c.scale(sq, 1);
          const s = R / RING_AT;
          c.drawImage(wave, -s, -s, s * 2, s * 2);
          c.restore();
        };
        // ชน: วาบสั้น คลื่นแรก ประกายพุ่งเลยไปด้านหลังไลฟ์
        const snap = Math.exp(-hr / 70);
        blob(star, tx, ty, L * 1.9 * snap, snap);
        shock(L * (0.25 + 1.5 * outCubic(hr / 420)), 0.9 * (1 - lin(hr, 0, 420)) ** 1.4, 0.8);
        for (let i = 0; i < SPIKE; i++) {
          const v = lin(hr, 0, 260 + 320 * rnd(i, 71));
          const a0 = ang + (rnd(i, 72) - 0.5) * 2.3;
          const R = L * (0.15 + 1.35 * rnd(i, 73)) * outCubic(v);
          dart(tx + Math.cos(a0) * R, ty + Math.sin(a0) * R, a0, L * 0.3 * (1 - v), 13, (1 - v) * 1.2);
        }
        // ศรทะลวงดารา: ทะลุไลฟ์ไปแล้ว เหลือทางแสงค้างกับวงกำแพงเสียงเรียงตามแนวยิง
        if (pierce) {
          const left = Math.exp(-hr / 900) * (1 - seg(h, NOVA - 120, NOVA));
          c.save();
          c.translate(tx, ty);
          c.rotate(ang);
          for (const [m, al] of [[1.5, 0.3], [0.6, 0.7], [0.22, 1]] as const) {
            c.globalAlpha = Math.min(1, al * left);
            c.drawImage(pillar, -dist * 1.6, -L * 0.2 * m, dist * 2.8, L * 0.4 * m);
          }
          for (let i = 0; i < 5; i++) {
            const q = lin(hr, i * 45, i * 45 + 900);
            if (q <= 0 || q >= 1) continue;
            const R = (L * (0.18 + (0.95 - i * 0.12) * outCubic(q))) / RING_AT;
            c.globalAlpha = (1 - q) ** 1.2;
            c.save();
            c.translate(-L * (0.42 * i - 0.1), 0);
            c.scale(0.3, 1);
            c.drawImage(wave, -R, -R, R * 2, R * 2);
            c.restore();
          }
          c.restore();
        }
        // รอยร้าวรูปกลุ่มดาว: ลามทีละเส้นระหว่างศรปักค้าง
        const spread = clamp(hr / 620);
        const na = pierce ? 0 : (1 - seg(h, NOVA - 260, NOVA)) * (1 + B);
        const net = STARS.map(([x, y]): Pt => [tx + (n.x * x + u.x * (y - 0.2)) * L * 1.15 * (1 + 0.5 * B), ty + (n.y * x + u.y * (y - 0.2)) * L * 1.15 * (1 + 0.5 * B)]);
        const crackTo = (a: Pt, b: Pt, k: number, seed: number, w: number) => {
          if (k <= 0) return;
          const pts: Pt[] = [];
          const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
          for (let i = 0; i <= 5; i++) {
            const q = (i / 5) * k;
            const o = i % 5 ? (rnd(seed, i) - 0.5) * len * 0.12 : 0;
            pts.push([mix(a[0], b[0], q) + (o * (b[1] - a[1])) / len, mix(a[1], b[1], q) - (o * (b[0] - a[0])) / len]);
          }
          wire(pts, w, na * 0.85, '255,130,24');
        };
        for (let i = 0; i < STARS.length; i++) if (i % 2 === 0) crackTo([tx, ty], net[i]!, outCubic(lin(spread, 0, 0.45)), i + 80, 1.8);
        for (let i = 0; i < 10; i++) crackTo(net[i]!, net[i + 1]!, outCubic(lin(spread, 0.3 + Math.abs(i - 5) * 0.06, 0.6 + Math.abs(i - 5) * 0.06)), i + 95, 1.5);
        net.forEach(([x, y], i) => blob(star, x, y, (40 + 12 * Math.sin(hr / 40 + i)) * outBack(lin(spread, 0.35, 0.6)), na));
        // ระเบิด (คลื่นแผ่ช้า ๆ ตลอดสโลว์): เสาแสงพุ่งตลอดแนวยิง + คลื่นสองชั้น + ดาวกระจาย
        if (boom > 0) {
          const beam = (1 - boom) ** 1.6 * (1 - seg(h, NOVA - 170, NOVA - 20));
          const wide = L * (0.16 + 0.5 * Math.min(1, boom * 6)) * (0.3 + 0.7 * beam);
          c.save();
          c.translate(tx, ty);
          c.rotate(ang);
          for (const [m, al] of [[1.9, 0.35], [1, 0.75], [0.4, 1]] as const) {
            c.globalAlpha = Math.min(1, al * beam * (0.55 + 0.45 * flashScale()));
            c.drawImage(pillar, -dist * 1.5, (-wide * m) / 2, dist * 2.6, wide * m);
          }
          c.restore();
          blob(star, tx, ty, L * (1.2 + 2.2 * B), beam);
          shock(L * (0.3 + 2.7 * B), 0.95 * beam);
          shock(L * (0.2 + 1.7 * outCubic(lin(boom, 0.12, 1))), 0.7 * (boom > 0.12 ? beam : 0));
          for (let i = 0; i < (low ? 34 : 130); i++) {
            const a0 = rnd(i, 31) * TAU;
            const R = L * (0.25 + 2.7 * rnd(i, 32)) * B;
            const x = tx + Math.cos(a0) * R;
            const y = ty + Math.sin(a0) * R + 60 * boom * boom;
            if (i % 3) dart(x, y, a0, L * 0.3 * (1 - boom), 13, (1 - boom) * 1.2);
            else blob(star, x, y, 24 + 40 * rnd(i, 33) * (1 - boom), 1 - boom);
          }
        }
      }
      // ---- ซูเปอร์โนวา: แสงยุบเหลือจุดเดียว → ระเบิดเป็นวงแหวนดาราจักรกวาดทั้งจอ → กลุ่มดาวคนยิงธนูค้างบนฟ้า ----
      if (h > NOVA - 230) {
        const [tx, ty] = pt(0, D);
        const suck = lin(h, NOVA - 230, NOVA);
        if (suck < 1) {
          for (let i = 0; i < (low ? 26 : 90); i++) {
            const q = lin(suck, rnd(i, 111) * 0.4, 1);
            if (q <= 0) continue;
            const a = rnd(i, 112) * TAU + q * 0.9;
            const R = L * (0.9 + 2 * rnd(i, 113)) * (1 - q * q);
            dart(tx + Math.cos(a) * R, ty + Math.sin(a) * R, a + Math.PI, L * (0.12 + 0.5 * q), 12, 0.9 * q);
          }
          blob(star, tx, ty, L * mix(1.6, 0.25, suck), suck);
        }
        const v = lin(h, NOVA, NOVA + 760);
        if (v > 0) {
          const V = outCubic(v);
          const fadeN = 1 - v * v;
          const reach = Math.hypot(boardW, H) * 1.05;
          blob(gold, tx, ty, L * (2 + 7 * V), 0.85 * flashScale() * (1 - lin(v, 0, 0.45)) ** 1.6);
          blob(star, tx, ty, L * (3.4 - 1.4 * V), (1 - v) ** 2);
          // วงแหวนดาราจักรสองระนาบ หมุนคลี่ออก
          for (const [tilt, sq, m, al] of [[-0.35, 0.42, 1, 1], [0.5, 0.3, 0.72, 0.65]] as const) {
            const s = (reach * m * mix(0.04, 1, V)) / GALAXY_AT;
            c.save();
            c.globalAlpha = Math.min(1, al * fadeN * 1.5);
            c.translate(tx, ty);
            c.rotate(ang + Math.PI / 2 + tilt);
            c.scale(1, sq);
            c.rotate(-1.4 * V);
            if (galaxy) c.drawImage(galaxy, -s, -s, s * 2, s * 2);
            c.rotate(0.5);
            if (galaxy) c.drawImage(galaxy, -s * 0.8, -s * 0.8, s * 1.6, s * 1.6);
            c.restore();
          }
          const s = (reach * V) / RING_AT;
          c.globalAlpha = Math.min(1, fadeN * 1.4);
          c.drawImage(wave, tx - s, ty - s, s * 2, s * 2);
          c.drawImage(wave, tx - s * 0.62, ty - s * 0.62, s * 1.24, s * 1.24);
          for (let i = 0; i < (low ? 36 : 140); i++) {
            const a = rnd(i, 121) * TAU;
            const R = reach * (0.1 + 0.9 * rnd(i, 122)) * V;
            dart(tx + Math.cos(a) * R, ty + Math.sin(a) * R, a, L * (0.25 + 0.7 * rnd(i, 123)) * (1 - v), 8 + 12 * rnd(i, 124), fadeN);
          }
        }
        // ศรทะลวงดารา: ฝนศรดาวตกพุ่งข้ามสนามไปตามทางที่ศรเปิดไว้
        if (pierce) {
          const back = D - dist;
          for (let i = 0; i < (low ? 16 : 64); i++) {
            const st = NOVA + 20 + 440 * rnd(i, 261);
            const q = lin(h, st, st + 250);
            if (q <= 0 || h > st + 480) continue;
            const lat = (rnd(i, 262) - 0.5) * boardW * 0.92;
            const land = dist * (0.45 + 0.68 * rnd(i, 263));
            const s = 0.55 + 0.75 * rnd(i, 264);
            const [x, y] = pt(lat, back + mix(-dist * 0.75, land, q));
            if (q < 1) {
              dart(x, y, ang, L * 1.7 * s, 30 * s, 1);
              c.save();
              c.translate(x, y);
              c.rotate(ang);
              c.globalAlpha = 1;
              const w = L * 0.46 * s;
              if (head) c.drawImage(head, -w * 0.93, -w * 0.345, w, w * 0.69);
              c.restore();
            } else {
              const e = lin(h, st + 250, st + 480);
              blob(star, x, y, L * 0.95 * s * (1 - e), 1 - e);
              const R = (L * (0.1 + 0.5 * outCubic(e)) * s) / RING_AT;
              c.globalAlpha = 0.85 * (1 - e) ** 1.4;
              c.drawImage(wave, x - R, y - R, R * 2, R * 2);
            }
          }
        }
        // กลุ่มดาวคนยิงธนูใหญ่กลางจอ
        const k = lin(h, NOVA + 60, NOVA + 380);
        const ka = 1 - seg(h, NOVA + 640, NOVA + 980);
        if (!pierce && k > 0 && ka > 0) {
          const mid = (D * 2 - dist) / 2 + dist * 0.12;
          const big = L * 1.5;
          const net = STARS.map(([x, y]): Pt => {
            const e = pt(x * big, mid + y * big);
            const m = outCubic(lin(k, 0, 0.75));
            return [mix(tx, e[0], m), mix(ty, e[1], m)];
          });
          const la = ka * seg(k, 0.5, 1);
          for (let i = 0; i < 10; i++) wire([net[i]!, net[i + 1]!], 1.7, la * 0.85);
          EXTRA.forEach(([a, q]) => wire([net[a]!, net[q]!], 1.4, la * 0.6));
          net.forEach(([x, y], i) => blob(star, x, y, 86 + 26 * Math.sin(h / 60 + i * 2), ka));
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
      wheel.replaceChildren();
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
      <div ref={wheelRef} className="pointer-events-none fixed top-0 left-0 z-[41]" style={{ opacity: 0 }} />
      <div
        ref={cardRef}
        data-ng-dom=""
        className="pointer-events-none fixed z-[42] rounded-lg"
        style={{ left: p.cx - p.w / 2, top: p.cy - p.h / 2, width: p.w, height: p.h, ...(p.hidden ? { opacity: 0 } : {}) }}
      >
        <div ref={auraRef} className="absolute inset-0 rounded-lg" style={{ opacity: 0, boxShadow: '0 0 34px 10px rgba(251,191,36,0.85), 0 0 90px 24px rgba(234,88,12,0.45)' }} />
        {p.children}
      </div>
      {p.victim && (
        <div
          ref={victimRef}
          data-ng-dom=""
          className="pointer-events-none fixed z-[42] rounded-lg"
          style={{ left: p.victim.cx - p.victim.w / 2, top: p.victim.cy - p.victim.h / 2, width: p.victim.w, height: p.victim.h, willChange: 'transform' }}
        >
          {p.victim.face}
        </div>
      )}
      <canvas ref={front} className="pointer-events-none fixed inset-0 z-[43] h-full w-full" />
    </>
  );
}

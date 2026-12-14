import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { sfx } from '../sfx';
import { flashScale, shakeScale } from '../gfx';
import { CASUAL_PREFIX, db, pregameTimeout, PREGAME_CHOOSE_MS, PREGAME_GRACE_MS, useGame, type Fx, type IntroSide } from '../store';
import { CardFace } from './CardFace';
import { playerId } from '../account/account';
import { cardArt, IMG } from '../assets';
import { coverOf, DiamondAvatar } from './SeatAvatar';
import { LevelChip } from './LevelBadge';
import { ConnectingTag } from './CasualSearch';
import { isEn, t } from '../i18n';

/** ลายบนเหรียญ: แกนคอร์หกเหลี่ยม + วงแหวน (ด้านทอง = หัว, ด้านเทา = ก้อย) */
export function CoinFace({ gold }: { gold: boolean }) {
  const ink = gold ? '#7c4a03' : '#334155';
  const hi = gold ? '#fff7cc' : '#f8fafc';
  return (
    <div
      className="absolute inset-0 flex items-center justify-center rounded-full"
      style={{
        background: gold
          ? 'radial-gradient(circle at 35% 30%, #fffbe6 0%, #fde68a 18%, #f5b72a 48%, #c27c0e 78%, #8a5208 100%)'
          : 'radial-gradient(circle at 35% 30%, #ffffff 0%, #e2e8f0 18%, #a3afc0 50%, #6b7789 78%, #3f4856 100%)',
        boxShadow: `inset 0 0 0 6px ${gold ? '#b8740c' : '#5b6575'}, inset 0 0 0 10px ${hi}55, inset 0 0 0 16px ${gold ? '#d99a1e' : '#8792a3'}, inset 0 -10px 24px rgba(0,0,0,0.35)`,
        backfaceVisibility: 'hidden',
        transform: gold ? 'none' : 'rotateX(180deg)',
      }}
    >
      <svg viewBox="0 0 100 100" className="h-[62%] w-[62%]" style={{ filter: `drop-shadow(0 1px 0 ${hi})` }}>
        <circle cx="50" cy="50" r="44" fill="none" stroke={ink} strokeWidth="2.5" strokeDasharray="4 5" opacity="0.7" />
        <polygon points="50,14 81,32 81,68 50,86 19,68 19,32" fill="none" stroke={ink} strokeWidth="5" strokeLinejoin="round" />
        <polygon points="50,28 68,39 68,61 50,72 32,61 32,39" fill={ink} opacity="0.85" />
        <polygon points="50,36 60,42 50,48 40,42" fill={hi} opacity="0.8" />
        {[0, 60, 120, 180, 240, 300].map((a) => (
          <line key={a} x1="50" y1="14" x2="50" y2="6" stroke={ink} strokeWidth="3" strokeLinecap="round" transform={`rotate(${a} 50 50)`} />
        ))}
      </svg>
    </div>
  );
}

type Phase = 'ready' | 'link' | 'vs' | 'coin' | 'result' | 'choose' | 'final' | 'warp' | 'setup' | 'gate' | 'kaiho';
/** ช่วงก่อนเลือก (ms นับจากต้นฉาก ไม่รวม READY): ประตูเชื่อมต่อ → VS → เหรียญ → ผล → เลือก */
const AT = { vs: 1300, coin: 2900, result: 4600, choose: 5700 };
/** READY ก่อนประตูเชื่อมต่อ (โหมดอื่น · Casual Match แสดง READY ในหน้าค้นหาคู่แล้ว) */
const READY_MS = 900;
/** เวลาหลังเลือกผู้เริ่มก่อนแล้ว (ms นับจากตอนเลือก): ประกาศ → น้ำวนขยาย → วาร์ป → ประกอบกระดาน → GATE OPEN → KAIHO!! */
/** reveal = ช่องวงกลมเปิดเห็นสนาม (กระดานเริ่มประกอบ) · setup = จบวาร์ป */
const AFTER = { grow: 900, warp: 1500, board: 4400, reveal: 5050, setup: 6100, gate: 6600, kaiho: 7500, end: 8750 };
/** KAIHO!! กระแทกลงที่ ~35% ของแอนิเมชัน 0.46 วิ (จุดที่เสียง kaiho ต้องลง) */
const KAIHO_HIT = 160;

/**
 * สถานะแอนิเมชันประกอบกระดาน ใส่ไว้ที่ <html data-board-setup>
 * pre = ซ่อนกระดานไว้ระหว่างฉากเปิด, run = เล่นแอนิเมชันประกอบกระดาน (ดู index.css)
 */
/** ช่วงเปิดอุโมงค์: สนามซูมจากไกลเข้ามา (<html data-intro-zoom> → [data-game-main] ใน index.css) */
function setIntroZoom(on: boolean) {
  const el = document.documentElement;
  if (on) el.dataset.introZoom = '1';
  else delete el.dataset.introZoom;
}
function setBoardSetup(v: 'pre' | 'run' | null) {
  const el = document.documentElement;
  if (v) el.dataset.boardSetup = v;
  else delete el.dataset.boardSetup;
}
const COIN_FLIGHT = 1700;
/** จุดดังที่สุดของเสียง coin (ms นับจากต้นไฟล์) ให้ตรงกับจังหวะเหรียญตก */
const COIN_SFX_HIT = 780;

const ACCENT = { left: '#38bdf8', right: '#f43f5e' } as const;
const MATE_ACCENT = { left: '#a78bfa', right: '#fb923c' } as const;

/** ฉากหลังอวกาศ: ฟ้าซ้าย / แดงขวา + ดาว */
function IntroBackdrop() {
  const stars = useMemo(
    () => Array.from({ length: 110 }, (_, i) => ({ x: (i * 47.3) % 100, y: (i * 29.9) % 100, s: 1 + (i % 3), d: (i % 9) * 0.35, c: (i * 47.3) % 100 < 50 ? '#93c5fd' : '#fda4af' })),
    [],
  );
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#05040c]">
      <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse at 0% 100%, rgba(37,99,235,0.55), transparent 55%), radial-gradient(ellipse at 100% 100%, rgba(225,29,72,0.55), transparent 55%), radial-gradient(ellipse at 50% 40%, rgba(15,10,40,0.2), rgba(0,0,0,0.6) 80%)' }} />
      {stars.map((st, i) => (
        <span key={i} className="absolute rounded-full" style={{ left: `${st.x}%`, top: `${st.y}%`, width: st.s, height: st.s, background: st.c, opacity: 0.7, animation: `cs-twinkle 2.8s ${st.d}s ease-in-out infinite` }} />
      ))}
    </div>
  );
}

/** ประตูเชื่อมต่อกลางจอ (ก่อน VS): ข้าวหลามตัดหมุนสามมิติ ขาว → แดง → เขียว (ตราคอร์) → ฟ้าใหญ่ + คลื่นกระแทกทุกครั้งที่เปลี่ยนสี แล้วกลายเป็นน้ำวน */
function LinkGate() {
  const core = (
    <svg viewBox="0 0 100 100" className="absolute inset-[22%]" fill="none" stroke="#ecfeff" strokeWidth="5" strokeLinejoin="round">
      <polygon points="50,18 78,34 78,66 50,82 22,66 22,34" />
      <polygon points="50,36 63,44 63,58 50,66 37,58 37,44" fill="#ecfeff" opacity="0.85" />
    </svg>
  );
  const diamond = (cls: string, style: CSSProperties, inner?: ReactNode) => (
    <div className={`absolute top-[44%] left-1/2 ${cls}`} style={{ translate: '-50% -50%', transformStyle: 'preserve-3d', animation: style.animation }}>
      {/* ความหนา: แผ่นหลังสีเข้มเยื้องลึกลงไป */}
      <div className="absolute inset-0 rotate-45" style={{ background: '#0b1020', transform: 'translateZ(-14px) rotate(45deg)', opacity: 0.85 }} />
      <div className="absolute inset-0 rotate-45" style={{ background: style.background, boxShadow: style.boxShadow, border: style.border }} />
      <div className="absolute inset-0" style={{ transform: 'translateZ(10px)' }}>
        {inner}
      </div>
    </div>
  );
  const shock = (color: string, delay: number) => (
    <div className="absolute top-[44%] left-1/2 h-40 w-40 rounded-full border-4" style={{ borderColor: color, boxShadow: `0 0 30px ${color}, inset 0 0 20px ${color}`, opacity: 0, transform: 'translate(-50%, -50%) rotateX(62deg)', animation: `intro-shock 0.6s ${delay}ms ease-out both` }} />
  );
  return (
    <div className="absolute inset-0" style={{ transformStyle: 'preserve-3d' }}>
      {shock('#fb7185', 300)}
      {shock('#4ade80', 510)}
      {shock('#60a5fa', 740)}
      {diamond('h-14 w-14', { background: 'linear-gradient(135deg,#f8fafc,#94a3b8)', boxShadow: '0 0 18px #fff', animation: 'intro-link-a 1.3s ease-out both' })}
      {diamond('h-24 w-24', { background: 'linear-gradient(135deg,#fb7185,#9f1239)', boxShadow: '0 0 28px #f43f5e', animation: 'intro-link-b 1.3s ease-out both' })}
      {diamond('h-32 w-32', { background: 'linear-gradient(135deg,#4ade80,#047857)', boxShadow: '0 0 34px #22c55e', animation: 'intro-link-c 1.3s ease-out both' }, core)}
      {diamond(
        'h-[min(30vh,240px)] w-[min(30vh,240px)]',
        { background: 'radial-gradient(circle, rgba(34,211,238,0.95), rgba(37,99,235,0.95) 55%, rgba(30,27,75,0.95))', boxShadow: '0 0 50px #3b82f6, inset 0 0 30px rgba(165,243,252,0.8)', border: '3px solid #93c5fd', animation: 'intro-link-d 1.3s ease-out both' },
        <>
          <div className="absolute inset-[24%] rotate-45 border-2 border-cyan-100/80 bg-teal-300/50" style={{ boxShadow: '0 0 24px #5eead4' }} />
          {core}
        </>,
      )}
    </div>
  );
}

/**
 * น้ำวนพลังงานกลางจอ (ตามวิดีโออ้างอิง) วาดบน canvas แบนตรงกลางเสมอ (ไม่เอียงสามมิติ: ชั้นที่ต่างระดับลึกทำให้ศูนย์กลางเลื่อนหนีกัน):
 * - จานแสงม่วง: เส้นวงหยักบาง ๆ หลายสิบเส้นซ้อนแน่น รูปทรงบิดไปมาตลอด วงในหมุนเร็วกว่าวงนอก (บิดเป็นเกลียว)
 * - แกนกลางเรืองขาว-ม่วง · แสงโค้งสว่างขนาดใหญ่ (หัวหนาหางเรียว) กวาดวนรอบกลาง · จุดแสงเขียวรอบขอบ
 * - grow = กล้องพุ่งเข้าน้ำวนก่อนวาร์ป
 */
function Vortex({ grow, children }: { grow?: boolean; children?: ReactNode }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let S = 0;
    const resize = () => {
      S = cv.clientWidth;
      cv.width = cv.height = Math.round(S * dpr);
    };
    resize();
    const RING_COLORS = ['#c084fc', '#e879f9', '#818cf8', '#f472b6', '#a78bfa', '#60a5fa', '#d946ef'];
    const N = 34;
    // รูปทรงเปลี่ยนต่อเนื่องจากวงในไปวงนอก (ซ้อนขนานกัน ไม่ตัดกันมั่ว)
    const rings = Array.from({ length: N }, (_, i) => ({ k: i / (N - 1), c: RING_COLORS[i % RING_COLORS.length]!, ph: (i / (N - 1)) * 1.4 }));
    /** แสงโค้ง (แขนเกลียว): รัศมีหัว → ปลาย (สัดส่วน) · ความยาว (เรเดียน) · ความเร็ว · มุมเริ่ม (กระจายรอบวง) · ความหนา · สี */
    const arcs = [
      { r0: 0.2, r1: 0.78, len: 2.5, v: 2.2, a: 0, w: 1, c: '#67e8f9' },
      { r0: 0.3, r1: 0.95, len: 2.2, v: 1.9, a: 2.1, w: 0.85, c: '#c4b5fd' },
      { r0: 0.15, r1: 0.6, len: 2.0, v: 2.6, a: 4.2, w: 0.75, c: '#a5f3fc' },
      { r0: 0.45, r1: 1.0, len: 1.6, v: 1.6, a: 1.0, w: 0.6, c: '#f0abfc' },
    ];
    const dots = Array.from({ length: 46 }, (_, i) => ({ a: (i / 46) * Math.PI * 2 + Math.random() * 0.1, r: 1.02 + Math.random() * 0.12, s: 1 + Math.random() * 1.6, tw: Math.random() * 6 }));
    /** รูปทรงวงหยัก (สัดส่วนของรัศมี) ที่มุม a เวลา t · k = วงใน (0) → วงนอก (1) */
    const shape = (a: number, t: number, k: number, ph: number) =>
      1 + (0.35 + 0.65 * k) * (0.075 * Math.sin(5 * a + 0.9 * t + ph * 0.2) + 0.045 * Math.sin(3 * a - 0.7 * t + ph) + 0.025 * Math.sin(7 * a + 1.3 * t));
    const t0 = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const t = (now - t0) / 1000;
      if (cv.clientWidth !== S) resize();
      const c = S / 2;
      const R = S * 0.43;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, S, S);
      ctx.translate(c, c);
      // จานแสงพื้นหลัง (สว่างกลาง จางออกขอบ)
      ctx.globalCompositeOperation = 'source-over';
      const pulse = 1 + 0.06 * Math.sin(t * 4.2);
      const bg = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 1.08);
      bg.addColorStop(0, 'rgba(221,214,254,0.95)');
      bg.addColorStop(0.12 * pulse, 'rgba(139,92,246,0.8)');
      bg.addColorStop(0.4, 'rgba(126,34,206,0.55)');
      bg.addColorStop(0.78, 'rgba(88,28,135,0.4)');
      bg.addColorStop(1, 'rgba(76,29,149,0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(0, 0, R * 1.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      // เส้นวงหยักซ้อนแน่น (วงในหมุนเร็วกว่า = บิดเป็นเกลียว)
      ctx.lineWidth = 1.4;
      for (const rg of rings) {
        const rr = R * (0.16 + 0.84 * rg.k);
        const rot = t * (1.2 - 0.8 * rg.k) + rg.k * 1.1;
        ctx.strokeStyle = rg.c;
        ctx.globalAlpha = 0.4 + 0.4 * (1 - Math.abs(rg.k - 0.6));
        ctx.beginPath();
        for (let j = 0; j <= 96; j++) {
          const a = (j / 96) * Math.PI * 2;
          const r = rr * shape(a, t, rg.k, rg.ph);
          const x = r * Math.cos(a + rot);
          const y = r * Math.sin(a + rot);
          if (j === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      // แสงโค้งสว่าง: หัวหนา → หางเรียว · หางม้วนเข้าหากลางเล็กน้อย (เกลียว) · ชั้นเรืองกว้างใต้แกนขาว
      ctx.lineCap = 'round';
      for (const ar of arcs) {
        const head = ar.a + ar.v * t;
        const SEG = 32;
        for (const pass of [0, 1]) {
          for (let s = 0; s < SEG; s++) {
            const u0 = s / SEG;
            const u1 = (s + 1) / SEG;
            const p = (u: number) => {
              const a = head - ar.len * u;
              const r = R * (ar.r0 + (ar.r1 - ar.r0) * u) * shape(a, t, 0.5, 0);
              return [r * Math.cos(a), r * Math.sin(a)] as const;
            };
            const [x0, y0] = p(u0);
            const [x1, y1] = p(u1);
            // หนากลางเส้น แหลมหัว-ท้าย (ทรงจันทร์เสี้ยว)
            const taper = Math.sin(Math.PI * (u0 + u1) * 0.5) ** 0.9;
            ctx.strokeStyle = pass ? '#ffffff' : ar.c;
            ctx.globalAlpha = pass ? 0.85 * taper : 0.4 * taper;
            ctx.lineWidth = (pass ? 0.032 : 0.11) * R * ar.w * taper + 0.5;
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.lineTo(x1, y1);
            ctx.stroke();
          }
        }
      }
      // แกนกลางขาวร้อน
      const cg = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.3 * pulse);
      cg.addColorStop(0, 'rgba(255,255,255,0.8)');
      cg.addColorStop(0.3, 'rgba(199,210,254,0.45)');
      cg.addColorStop(1, 'rgba(129,140,248,0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.3 * pulse, 0, Math.PI * 2);
      ctx.fill();
      // จุดแสงเขียวรอบขอบ (โคจรช้า ๆ ตามรูปทรงขอบ)
      ctx.fillStyle = '#6ee7b7';
      for (const d of dots) {
        const a = d.a + t * 0.35;
        const r = R * d.r * shape(a, t, 1, 0);
        ctx.globalAlpha = 0.45 + 0.45 * Math.sin(t * 3 + d.tw);
        ctx.beginPath();
        ctx.arc(r * Math.cos(a), r * Math.sin(a), d.s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div className="absolute top-[44%] left-1/2 h-[min(62vh,540px)] w-[min(62vh,540px)]" style={{ animation: grow ? 'intro-vortex-grow 0.9s cubic-bezier(.6,0,.9,.5) both' : 'intro-vortex-in 0.8s cubic-bezier(.2,.9,.3,1) both' }}>
      {/* เรืองรอบน้ำวน */}
      <div className="absolute inset-[-12%] rounded-full" style={{ background: 'radial-gradient(circle, rgba(139,92,246,0.35), rgba(76,29,149,0.12) 55%, transparent 70%)' }} />
      <canvas ref={ref} className="absolute inset-0 h-full w-full" />
      {children}
    </div>
  );
}

/** "ตัวละคร" ของผู้เล่น: การ์ดรูปโปรไฟล์ยืนเป็นโฮโลแกรมบนแท่นแสง (โผล่มาจากไกล · ส่ายตัวสามมิติ) · pose = หมุนตัวตอนประกาศผู้เริ่มก่อน */
function Figure({ side, avatar, pose }: { side: 'left' | 'right'; avatar?: string; pose: boolean }) {
  const left = side === 'left';
  const accent = ACCENT[side];
  const art = cardArt(avatar || coverOf());
  return (
    <div className={`absolute top-[33%] ${left ? 'left-[15%]' : 'right-[15%]'} w-[min(13vw,176px)]`} style={{ transformStyle: 'preserve-3d', animation: `${left ? 'intro-fig-in-left' : 'intro-fig-in-right'} 0.75s cubic-bezier(.2,.9,.3,1) both` }}>
      {/* แท่นแสง (เงาหดตามจังหวะลอย) */}
      <div className="absolute -bottom-[12%] left-1/2 h-[18%] w-[150%] rounded-[50%]" style={{ translate: '-50% 0', background: `radial-gradient(ellipse, ${accent}aa, transparent 70%)`, animation: 'fig-shadow 3.4s ease-in-out infinite' }} />
      <div className="absolute -bottom-[10%] left-1/2 h-[12%] w-[120%] rounded-[50%] border-2" style={{ translate: '-50% 0', borderColor: `${accent}cc`, boxShadow: `0 0 18px ${accent}`, animation: 'intro-pulse 1.8s ease-in-out infinite' }} />
      <div style={{ perspective: '700px', animation: 'home-float 3.4s ease-in-out infinite' }}>
        <div
          className="relative aspect-square w-full overflow-hidden rounded-[14%]"
          style={{ boxShadow: `0 0 0 2px ${accent}cc, 0 0 26px ${accent}99, 0 20px 40px rgba(0,0,0,0.7)`, animation: pose ? 'intro-fig-pose 0.9s ease-in-out both' : `${left ? 'fig-sway-l' : 'fig-sway-r'} 3.8s ease-in-out infinite alternate` }}
        >
          {/* รูปโปรไฟล์ = ตัดเฉพาะภาพบนการ์ด (ไม่โชว์การ์ดเต็มใบ · ตัดแบบเดียวกับ AvatarImg) */}
          {art ? <img src={art} alt="" draggable={false} className="absolute top-[-18%] left-[-30%] w-[160%] max-w-none" /> : <div className="h-full w-full" style={{ background: `radial-gradient(circle, ${accent}66, #020617 75%)` }} />}
          <div className="absolute inset-0 rounded-[14%]" style={{ boxShadow: `inset 0 0 0 2px ${accent}, inset 0 0 22px ${accent}aa` }} />
          {/* เส้นโฮโลแกรม + ประกาย */}
          <div className="absolute inset-0 opacity-40" style={{ background: `repeating-linear-gradient(0deg, ${accent}55 0 1px, transparent 1px 4px)` }} />
          <div className="absolute inset-0" style={{ background: 'linear-gradient(115deg, transparent 35%, rgba(255,255,255,0.3) 50%, transparent 65%)', backgroundSize: '250% 100%', animation: 'intro-sheen 2.8s ease-in-out infinite' }} />
        </div>
      </div>
    </div>
  );
}

/** ป้ายเลเวลมุมบน + เส้น HUD ลากเข้ากลางจอ */
function CornerBadge({ side, level, leaving }: { side: 'left' | 'right'; level?: number; leaving: boolean }) {
  const left = side === 'left';
  const accent = ACCENT[side];
  return (
    <div className={`pointer-events-none absolute top-[4%] ${left ? 'left-0' : 'right-0'} w-[40%]`} style={{ animation: leaving ? `${left ? 'intro-out-left' : 'intro-out-right'} 0.5s ease-in both` : 'fx-fade-in 0.5s 0.3s ease-out both' }}>
      <svg className="absolute top-[54px] h-16 w-full" viewBox="0 0 400 64" preserveAspectRatio="none" fill="none" stroke="rgba(203,213,225,0.4)" strokeWidth="1.2" style={{ transform: left ? undefined : 'scaleX(-1)' }}>
        <path d="M0 6 H70 L120 56 H400" />
      </svg>
      <div className={`absolute top-0 ${left ? 'left-[7%]' : 'right-[7%]'} flex h-[72px] w-[72px] items-center justify-center`}>
        <div className="absolute inset-[10%] rotate-45 border-2 bg-slate-950/90" style={{ borderColor: accent, boxShadow: `0 0 18px ${accent}99, inset 0 0 14px ${accent}55` }} />
        <div className="relative flex flex-col items-center leading-none">
          <span className="text-[10px] font-black tracking-widest" style={{ color: accent }}>
            LV
          </span>
          <span className="text-2xl font-black text-white">{level ?? '–'}</span>
        </div>
      </div>
    </div>
  );
}

/** ป้ายผู้เล่นมุมล่าง + กองเด็ค (หลังการ์ด: ไม่เผยเด็คก่อนดวล) */
function Plate({ side, name, avatar, uid, level, mate, leaving }: { side: 'left' | 'right'; name: string; avatar?: string; uid?: string; level?: number; mate?: IntroSide['mate']; leaving: boolean }) {
  const left = side === 'left';
  const accent = ACCENT[side];
  const mateAccent = MATE_ACCENT[side];
  return (
    <div
      className={`absolute bottom-[7%] ${left ? 'left-[3%]' : 'right-[3%]'} flex w-[32%] items-end gap-3 ${left ? '' : 'flex-row-reverse'}`}
      style={{ animation: leaving ? `${left ? 'intro-out-left' : 'intro-out-right'} 0.5s ease-in both` : `${left ? 'intro-in-left' : 'intro-in-right'} 0.55s 0.15s cubic-bezier(.2,.9,.3,1) both` }}
    >
      {/* กองเด็ค */}
      <div className="relative mb-1 aspect-[63/88] w-[min(6vw,84px)] shrink-0">
        {[2, 1, 0].map((k) => (
          <div key={k} className="absolute inset-0 overflow-hidden rounded-[6%]" style={{ transform: `translate(${(left ? -1 : 1) * k * 3}px, ${-k * 3}px)`, boxShadow: `0 0 0 1px ${accent}88, 0 8px 18px rgba(0,0,0,0.6)` }}>
            <img src={IMG.cardBack} alt="" draggable={false} className="h-full w-full object-cover" />
          </div>
        ))}
        {mate && (
          <div className={`absolute top-[-14%] ${left ? 'left-[55%]' : 'right-[55%]'} aspect-[63/88] w-[80%] overflow-hidden rounded-[6%]`} style={{ boxShadow: `0 0 0 1px ${mateAccent}99, 0 8px 18px rgba(0,0,0,0.6)` }}>
            <img src={IMG.cardBack} alt="" draggable={false} className="h-full w-full object-cover" />
          </div>
        )}
      </div>
      <div className="relative min-w-0 flex-1">
        <div className="h-[3px] w-full" style={{ background: `linear-gradient(${left ? '90deg' : '270deg'}, ${accent}, transparent)`, boxShadow: `0 0 12px ${accent}` }} />
        <div className={`flex items-center gap-3 bg-gradient-to-r py-2.5 ${left ? 'from-slate-950/90 to-transparent pl-3' : 'flex-row-reverse from-transparent to-slate-950/90 pr-3'}`}>
          <DiamondAvatar cardNo={avatar || coverOf()} accent={accent} className={`h-12 w-12 ${left ? 'mr-1' : 'ml-1'}`} />
          <div className={`min-w-0 ${left ? 'text-left' : 'text-right'}`}>
            <div className={`flex items-center gap-2 ${left ? '' : 'flex-row-reverse'}`}>
              {level ? <LevelChip level={level} className="text-sm" /> : null}
              <div className="truncate text-lg font-black text-white drop-shadow">{name}</div>
            </div>
            {uid && (
              <div className="text-xs tracking-wider" style={{ color: `${accent}cc` }}>
                Player ID: {playerId(uid)}
              </div>
            )}
          </div>
        </div>
        {/* 2VS2: คนที่สองของทีม */}
        {mate && (
          <div className={`flex items-center gap-2 py-1 ${left ? 'pl-5' : 'flex-row-reverse pr-5'}`}>
            <DiamondAvatar cardNo={mate.avatar || coverOf()} accent={mateAccent} className="h-8 w-8" />
            <div className={`flex items-center gap-2 ${left ? '' : 'flex-row-reverse'}`}>
              {mate.level ? <LevelChip level={mate.level} className="text-xs" /> : null}
              <div className="text-sm font-black text-white/90 drop-shadow">{mate.name}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** ความยาวช่วงวาร์ป (ms) */
const WARP_MS = 4200;

/** ภาพลูกแสงสำเร็จรูป (วาดครั้งเดียว แล้ว drawImage ย่อ/ขยาย = เร็ว) · soft = ก้อนฟุ้ง (ระยะชัด: ใกล้กล้อง) */
function glowSprite(color: string, soft: boolean): HTMLCanvasElement {
  const s = soft ? 128 : 64;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  if (soft) {
    gr.addColorStop(0, 'rgba(255,255,255,0.35)');
    gr.addColorStop(0.25, `${color}cc`);
    gr.addColorStop(0.55, `${color}44`);
    gr.addColorStop(1, `${color}00`);
  } else {
    gr.addColorStop(0, '#ffffff');
    gr.addColorStop(0.16, 'rgba(255,255,255,0.9)');
    gr.addColorStop(0.4, color);
    gr.addColorStop(0.68, `${color}66`);
    gr.addColorStop(1, `${color}00`);
  }
  g.fillStyle = gr;
  g.fillRect(0, 0, s, s);
  return c;
}

/** เส้นแสงทรงเลนส์ (แหลมหัวท้าย แกนสว่าง ขอบเรือง) วาดแนวนอน 256×32 แล้วหมุน/ยืดตอนวาด */
function lensSprite(color: string, soft: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 32;
  const g = c.getContext('2d')!;
  g.setTransform(1, 0, 0, 32 / 256, 0, 0);
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  if (soft) {
    gr.addColorStop(0, `${color}aa`);
    gr.addColorStop(0.5, `${color}33`);
    gr.addColorStop(1, `${color}00`);
  } else {
    gr.addColorStop(0, '#ffffff');
    gr.addColorStop(0.22, color);
    gr.addColorStop(0.55, `${color}55`);
    gr.addColorStop(1, `${color}00`);
  }
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 256);
  return c;
}

/**
 * ช่วงวาร์ป (ตามวิดีโออ้างอิง) วาดบน canvas เป็นอุโมงค์สามมิติจริง (x/y/z ฉายเข้ากล้อง):
 * - เส้นแสงทรงเลนส์ในผนังอุโมงค์พุ่งจากไกลออกไปขอบจอ: ไกล = ประกายเล็กกลางจอ (กลางจอมืด) · ใกล้ = ยาวหนาเรือง ·
 *   ลำแสงยาวบาง + ลำแสงกว้างจาง ๆ · กล้องหมุนเอียง + ซูมช้า ๆ
 * - ดาวหางแดง/ฟ้า (ตามวิดีโอ): หัวดาวหางพุ่งเข้ามาจากขอบจอ แล้ววนรอบกลางจอ (ห่างกลางเล็กน้อย) ·
 *   หัวทิ้งลูกแสงไว้ในอวกาศ กล้องพุ่งไปข้างหน้า = ลูกแสงเข้าใกล้กล้อง โตขึ้น ฟุ้งขึ้น แล้วหลุดขอบจอ → หางเป็นสายลูกปัดโค้งเป็นเกลียว
 * - reveal: เจาะรูวงกลมกลางอุโมงค์ (mask) รูโตพร้อมสนามที่ซูมเข้ามา ส่วนนอกรูยังเป็นอุโมงค์
 */
function Warp({ reveal }: { reveal: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let w = 0;
    let h = 0;
    const resize = () => {
      w = cv.clientWidth;
      h = cv.clientHeight;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    };
    resize();
    const T = WARP_MS / 1000;
    const WHITE = glowSprite('#ffffff', false);
    /** ดาวหาง: สี · เวลาที่หัวพุ่งเข้ามาจากขอบจอ · มุมเริ่ม (แดงเข้าจากบน ฟ้าเข้าจากล่างขวา ตามวิดีโอ) */
    const COMET = [
      { core: glowSprite('#ff3b55', false), soft: glowSprite('#ff3b55', true), enter: 0.45, a0: -Math.PI / 2 },
      { core: glowSprite('#5b5dff', false), soft: glowSprite('#5b5dff', true), enter: 0.45, a0: Math.PI / 2 },
    ];
    const POOL = ['#2563eb', '#7c3aed', '#0891b2', '#4f46e5'].map((c) => glowSprite(c, true));
    const HUES = ['#22d3ee', '#38bdf8', '#3b82f6', '#22d3ee', '#818cf8', '#38bdf8', '#c4b5fd'];
    const LENS = HUES.map((c) => lensSprite(c, false));
    const BEAMS = ['#1d4ed8', '#4338ca', '#0e7490', '#2563eb'].map((c) => lensSprite(c, true));
    const ZFAR = 22;
    /** เส้นแสงทรงเลนส์: มุม a · รัศมีผนัง R · ระยะ z · ความยาว len · ความหนา wd */
    const needles = Array.from({ length: 95 }, (_, i) => ({ a: Math.random() * Math.PI * 2, R: 1.1 + Math.random() * 2.4, z: 0.4 + Math.random() * ZFAR, len: 1.2 + Math.random() * 2.2, wd: 0.7 + Math.random() * 0.6, img: LENS[i % LENS.length]! }));
    /** ลำแสงยาวบาง (สว่าง พาดยาวจากใกล้กลางจอถึงขอบ) */
    const rays = Array.from({ length: 14 }, () => ({ a: Math.random() * Math.PI * 2, R: 1 + Math.random() * 1.6, z: 1 + Math.random() * ZFAR, len: 5 + Math.random() * 5 }));
    /** ลำแสงกว้างจาง ๆ */
    const beams = Array.from({ length: 7 }, (_, i) => ({ a: (i / 7) * Math.PI * 2 + Math.random(), R: 2 + Math.random() * 1.5, z: 1 + i * 3, len: 6 + Math.random() * 4, img: BEAMS[i % BEAMS.length]! }));
    const pools = Array.from({ length: 5 }, (_, i) => ({ a: (i / 5) * Math.PI * 2 + 0.4, R: 1.6 + (i % 2) * 0.8, z: 3 + i * 4, img: POOL[i % POOL.length]! }));
    /** ลูกแสงของหางดาวหาง: อยู่กับที่ในอวกาศ (มุม a · รัศมี R · ระยะ z) */
    type Bead = { a: number; R: number; z: number; big: boolean; c: number };
    let beads: Bead[] = [];
    const emitAcc = [0, 0];
    let seq = 0;
    const released = [false, false];
    const t0 = performance.now();
    let last = t0;
    let raf = 0;
    /** ความเร็วกล้อง (หน่วยระยะ/วิ): เส้นแสง · ลูกแสงดาวหาง (หลุดขอบจอใน ~0.5 วิ = หางกวาด ~100°) */
    const V_NEEDLE = 6;
    const V_BEAD = 14;
    /** หัวดาวหาง: ระยะที่วน · รัศมีวน · ความเร็ววน (ทวนเข็มบนจอ ~1.5 วิ/รอบ ตามวิดีโอ) · ลูกแสงต่อวิ */
    const Z_HEAD = 8.5;
    const R_HEAD = 1.3;
    const SPIN = -4.2;
    const RATE = 30;
    /** หัวดาวหางหยุดปล่อยลูกแสงก่อนจบ แล้วไหลออกไปพร้อมหาง */
    const STOP = T - 0.75;
    const headAt = (c: number, t: number) => {
      const cm = COMET[c]!;
      const k = Math.max(0, Math.min(1, (t - cm.enter) / 0.5));
      const ease = 1 - (1 - k) ** 3;
      return {
        a: cm.a0 + SPIN * (t - cm.enter),
        // พุ่งเข้ามาจากขอบจอ: เริ่มนอกจอ (รัศมีกว้าง ระยะใกล้) แล้วโค้งลึกเข้าไปวนรอบกลาง
        R: R_HEAD + 2.6 * (1 - ease),
        z: 3 + (Z_HEAD - 3) * ease,
      };
    };
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = (now - t0) / 1000;
      if (cv.clientWidth !== w || cv.clientHeight !== h) resize();
      const p = Math.min(1, t / T);
      const ease = p * p * (3 - 2 * p);
      const f = 0.62 * Math.max(w, h) * (1 + 0.12 * ease);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#02030a';
      ctx.fillRect(0, 0, w, h);
      ctx.translate(w / 2, h / 2);
      ctx.rotate(-0.45 * ease);
      const base = ctx.getTransform();
      ctx.globalCompositeOperation = 'lighter';
      // ก้อนแสงฟุ้งสีไหลผ่าน
      for (const pl of pools) {
        pl.z -= V_NEEDLE * 0.5 * dt;
        if (pl.z < 0.6) pl.z += ZFAR - 2;
        const r = (pl.R * f) / pl.z;
        const size = (2.6 * f) / pl.z;
        ctx.globalAlpha = Math.min(1, (ZFAR - pl.z) / 6) * 0.28;
        ctx.drawImage(pl.img, r * Math.cos(pl.a) - size / 2, r * Math.sin(pl.a) - size / 2, size, size);
      }
      /** วาดภาพทรงเลนส์จากระยะ z1 (ใกล้) ถึง z2 (ไกล) ตามแนวรัศมีมุม a */
      const lens = (img: HTMLCanvasElement, a: number, R: number, z1: number, z2: number, width: number, alpha: number) => {
        const r1 = (R * f) / z1;
        const r2 = (R * f) / z2;
        ctx.setTransform(base);
        ctx.rotate(a);
        ctx.globalAlpha = alpha;
        // ขยายภาพเกินความยาวเส้นเล็กน้อย (ภาพจางที่ปลาย) ให้ปลายแหลมตรงตำแหน่งจริง
        const pad = (r1 - r2) * 0.12;
        ctx.drawImage(img, r2 - pad, -width / 2, r1 - r2 + pad * 2, width);
      };
      for (const b of beams) {
        b.z -= V_NEEDLE * 0.8 * dt;
        if (b.z < 0.5) {
          b.z += ZFAR;
          b.a = Math.random() * Math.PI * 2;
        }
        const fade = Math.min(1, (ZFAR - b.z) / 6) * Math.min(1, b.z / 1.2);
        lens(b.img, b.a, b.R, b.z, b.z + b.len, Math.min(260, (0.9 * f) / b.z), 0.35 * fade);
      }
      for (const n of needles) {
        n.z -= V_NEEDLE * dt;
        if (n.z < 0.35) {
          n.z += ZFAR;
          n.a = Math.random() * Math.PI * 2;
        }
        // ไกล = ประกายเล็กจาง (กลางจอมืด) · ใกล้ = ยาวหนาสว่าง
        const fade = Math.min(1, (ZFAR - n.z) / 11) ** 1.5;
        lens(n.img, n.a, n.R, n.z, n.z + n.len, Math.min(46, (0.2 * n.wd * f) / n.z), 0.95 * fade);
      }
      for (const r of rays) {
        r.z -= V_NEEDLE * 1.2 * dt;
        if (r.z < 0.6) {
          r.z += ZFAR;
          r.a = Math.random() * Math.PI * 2;
        }
        const fade = Math.min(1, (ZFAR - r.z) / 6);
        lens(LENS[4]!, r.a, r.R, r.z, r.z + r.len, Math.min(7, (0.03 * f) / r.z) + 2.5, 0.8 * fade);
      }
      ctx.setTransform(base);
      // ดาวหาง: หัวปล่อยลูกแสงทิ้งไว้ในอวกาศ (หยุดก่อนจบ ให้หางไหลพ้นจอ)
      for (let c = 0; c < 2; c++) {
        const cm = COMET[c]!;
        if (t < cm.enter) continue;
        if (t > STOP) {
          // หัวหยุดวน = กลายเป็นลูกแสงลูกสุดท้ายไหลออกไปพร้อมหาง
          if (!released[c]) {
            released[c] = true;
            const hd = headAt(c, STOP);
            beads.push({ a: hd.a, R: hd.R, z: hd.z, big: true, c });
          }
          continue;
        }
        emitAcc[c]! += dt * RATE;
        while (emitAcc[c]! >= 1) {
          emitAcc[c]! -= 1;
          seq++;
          // ลูกแสงที่ปล่อยระหว่างเฟรม: ย้อนเวลาให้ตำแหน่งต่อเนื่อง ไม่กองเป็นก้อน
          const back = emitAcc[c]! / RATE;
          const hd = headAt(c, t - back);
          beads.push({ a: hd.a, R: hd.R, z: hd.z - V_BEAD * back, big: seq % 3 === 0, c });
        }
      }
      beads = beads.filter((b) => (b.z -= V_BEAD * dt) > 0.45);
      // ดาวหางผสมแบบ screen (ซ้อนกันใกล้กล้อง = ขาวร้อน แต่ยังเห็นสี)
      ctx.globalCompositeOperation = 'screen';
      const drawBall = (cm: (typeof COMET)[number], a: number, R: number, z: number, d: number, head: boolean) => {
        const r = (R * f) / z;
        const x = r * Math.cos(a);
        const y = r * Math.sin(a);
        const size = (d * f) / z;
        if (size > 900) return;
        // ระยะชัด: ใกล้กล้อง (z เล็ก) = ฟุ้งใหญ่ แกนจาง · ไกล = ลูกปัดคม
        const near = Math.max(0, Math.min(1, (3.2 - z) / 2.4));
        ctx.globalAlpha = 0.95 - 0.6 * near;
        ctx.drawImage(cm.core, x - size / 2, y - size / 2, size, size);
        const ss = size * (1.6 + 1.4 * near);
        ctx.globalAlpha = 0.22 + 0.5 * near;
        ctx.drawImage(cm.soft, x - ss / 2, y - ss / 2, ss, ss);
        if (head) {
          // หัวดาวหาง: แกนขาวร้อน + แสงฟุ้งรอบหัว
          const hs = size * 0.75;
          ctx.globalAlpha = 1;
          ctx.drawImage(WHITE, x - hs / 2, y - hs / 2, hs, hs);
          const gs = size * 2.6;
          ctx.globalAlpha = 0.35;
          ctx.drawImage(cm.soft, x - gs / 2, y - gs / 2, gs, gs);
        }
      };
      for (const b of beads) drawBall(COMET[b.c]!, b.a, b.R, b.z, b.big ? 0.72 : 0.58, false);
      for (let c = 0; c < 2; c++) {
        const cm = COMET[c]!;
        if (t < cm.enter || t > STOP) continue;
        const hd = headAt(c, t);
        drawBall(cm, hd.a, hd.R, hd.z, 0.78, true);
      }
      ctx.globalAlpha = 1;
      // ขอบมืดรอบจอ
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.5)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* reveal: เจาะรูวงกลมกลางอุโมงค์ (mask) รูโตขึ้นเรื่อย ๆ = เห็นสนามข้างใน ส่วนนอกรูยังเป็นอุโมงค์ */}
      <div className={`absolute inset-0 overflow-hidden ${reveal ? 'warp-holed' : ''}`}>
        <canvas ref={ref} className="absolute inset-0 h-full w-full" style={{ animation: 'warp-in 0.35s ease-out both' }} />
      </div>
      {/* ขอบรู + เงาโค้งด้านในรู (สนามดูโป่งเป็นลูกกลมตอนยังไกล) · ขนาดโตพร้อมรูด้วยจังหวะเดียวกัน */}
      {reveal && (
        <div
          className="absolute top-1/2 left-1/2 h-[4vmax] w-[4vmax] rounded-full"
          style={{ background: 'radial-gradient(circle closest-side, rgba(191,219,254,0.18) 0%, transparent 35%, rgba(2,6,23,0.15) 62%, rgba(2,6,23,0.7) 90%, rgba(147,197,253,0.95) 96%, rgba(59,130,246,0.35) 99%, transparent 100%)', animation: 'warp-ring 0.9s cubic-bezier(.55,0,.8,.45) both' }}
        />
      )}
    </div>
  );
}

/** แถบข้อความกลางจอ (ผลเสี่ยง / ให้เลือก / ประกาศผู้เริ่มก่อน): เส้นบน-ล่างยาวเกือบเต็มจอ พื้นเข้มตรงกลาง */
function Strip({ children, top = '58%' }: { children: ReactNode; top?: string }) {
  return (
    <div className="absolute inset-x-0 z-10" style={{ top }}>
      <div className="mx-auto w-[70%]" style={{ animation: 'intro-strip 0.45s cubic-bezier(.2,.9,.3,1) both' }}>
        <div className="h-px bg-gradient-to-r from-transparent via-sky-300/70 to-transparent" />
        <div className="flex flex-col items-center gap-3 bg-gradient-to-r from-transparent via-slate-950/85 to-transparent py-4">{children}</div>
        <div className="h-px bg-gradient-to-r from-transparent via-sky-300/70 to-transparent" />
      </div>
    </div>
  );
}

/** ปุ่มในแถบเลือก: ขอบขาวมน + มุมซ้ายเฉียงสีเขียวมะนาว (แบบปุ่มยกเลิกในหน้าค้นหาคู่) */
function StripButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative h-11 w-56 overflow-hidden rounded-full border border-white/70 bg-black/70 text-lg font-black tracking-wide text-lime-300 transition hover:border-lime-300 hover:bg-lime-300/10 hover:text-lime-200"
    >
      <span className="absolute top-0 left-0 h-full w-5 -skew-x-[30deg] bg-lime-300/90 transition group-hover:w-7" style={{ marginLeft: '-8px' }} />
      {label}
    </button>
  );
}

/** ฉากเปิดเกม: (READY) → ประตูเชื่อมต่อ → VS → โยนเหรียญ → ผล → คนชนะเลือกเริ่มก่อน/หลัง → ประกาศผู้เริ่มก่อน → น้ำวนขยาย → วาร์ป → GATE OPEN → KAIHO!! */
export function MatchIntro({ fx, onDone }: { fx: Extract<Fx, { kind: 'intro' }>; onDone: () => void }) {
  const pregame = useGame((s) => s.pregame);
  const online = useGame((s) => s.online);
  const chooseFirst = useGame((s) => s.chooseFirst);
  // Casual Match: READY แสดงไปแล้วในหน้าค้นหาคู่ = เริ่มที่ประตูเชื่อมต่อเลย
  const [skipReady] = useState(() => !!online?.code.startsWith(CASUAL_PREFIX));
  const o = skipReady ? 0 : READY_MS;
  const [phase, setPhase] = useState<Phase>(skipReady ? 'link' : 'ready');
  const [landed, setLanded] = useState(false);
  /** ถึงช่วงเลือกแล้ว (ค้างเป็น true ตลอด) */
  const [reached, setReached] = useState(false);
  /** น้ำวนขยายเต็มจอก่อนวาร์ป */
  const [grow, setGrow] = useState(false);
  /** ช่วงท้ายวาร์ป: เปิดช่องเห็นสนาม (กระดานเริ่มประกอบ) */
  const [reveal, setReveal] = useState(false);
  const chosen = pregame?.chosen ?? null;

  // ซ่อนกระดานไว้ตลอดฉากเปิด แล้วค่อยประกอบตอนช่วง setup (ออกจากฉาก = แสดงกระดานปกติ)
  useEffect(() => {
    setBoardSetup('pre');
    return () => (setBoardSetup(null), setIntroZoom(false));
  }, []);
  useEffect(() => {
    if (reveal || phase === 'setup' || phase === 'gate' || phase === 'kaiho') setBoardSetup('run');
  }, [phase, reveal]);

  // ช่วงก่อนเลือก: เวลาตายตัว
  useEffect(() => {
    const timers = [
      ...(skipReady ? [] : [setTimeout(() => (setPhase('link'), sfx('swish')), o)]),
      setTimeout(() => sfx('place'), o + 450),
      setTimeout(() => sfx('buff'), o + 700),
      setTimeout(() => (setPhase('vs'), sfx('whoosh')), o + AT.vs),
      setTimeout(() => sfx('impact'), o + AT.vs + 250),
      setTimeout(() => (setPhase('coin'), sfx('swish')), o + AT.coin),
      // เสียงเหรียญ: จุดเหรียญตกพื้นในไฟล์อยู่ที่ ~COIN_SFX_HIT → เริ่มก่อนเหรียญตกเท่านั้น
      setTimeout(() => sfx('coin'), o + AT.coin + COIN_FLIGHT - COIN_SFX_HIT),
      setTimeout(() => (setLanded(true), sfx('impact'), sfx(fx.heads ? 'buff' : 'fade', 120)), o + AT.coin + COIN_FLIGHT),
      setTimeout(() => setPhase('result'), o + AT.result),
      setTimeout(() => (setPhase('choose'), setReached(true)), o + AT.choose),
    ];
    sfx(skipReady ? 'swish' : 'step');
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // เลือกแล้ว (และถึงช่วงเลือกแล้ว): ประกาศผู้เริ่มก่อน → น้ำวนขยาย → วาร์ป → GATE OPEN → KAIHO!! → จบ
  // ผูกกับค่าที่ไม่กลับเป็นเท็จ: ไม่งั้นพอเปลี่ยนช่วง ตัวจับเวลาจะถูกยกเลิก
  const afterChoose = reached && chosen !== null;
  useEffect(() => {
    if (!afterChoose) return;
    setPhase('final');
    sfx('buff');
    const timers = [
      setTimeout(() => (setGrow(true), sfx('swish')), AFTER.grow),
      // เสียงวาร์ปเฉพาะ (introWarp: ครอบทั้งช่วง + ช่องเปิดที่ AFTER.reveal - AFTER.warp) · ไม่ใช้เสียงหวือ/ลม (เจ้าของโปรเจกต์: ฟังเหมือนใบพัด)
      setTimeout(() => (setPhase('warp'), sfx('introWarp')), AFTER.warp),
      // กระดานเริ่มประกอบหลังม่านวาร์ป (มองไม่เห็น) → เปิดช่องวงกลมแล้วเห็นสนามเกือบเสร็จ
      setTimeout(() => setBoardSetup('run'), AFTER.board),
      setTimeout(() => (setReveal(true), setIntroZoom(true)), AFTER.reveal),
      setTimeout(() => sfx('place'), AFTER.reveal + 200),
      setTimeout(() => sfx('draw'), AFTER.reveal + 650),
      setTimeout(() => setPhase('setup'), AFTER.setup),
      setTimeout(() => (setPhase('gate'), sfx('duelStart')), AFTER.gate),
      // kaiho.wav ดังสุดที่ ~0.16 วิของไฟล์ = ตรงจังหวะทุบ (KAIHO_HIT) พอดี จึงเริ่มเล่นพร้อมป้าย
      setTimeout(() => (setPhase('kaiho'), sfx('kaiho')), AFTER.kaiho),
      setTimeout(onDone, AFTER.end),
    ];
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [afterChoose]);

  const stage = phase === 'vs' || phase === 'coin' || phase === 'result' || phase === 'choose' || phase === 'final';
  const tone = fx.heads ? '#facc15' : '#cbd5e1';
  const winner = pregame?.winner ?? 'p1';
  // ผู้ชม: บอกชื่อผู้เล่นจากห้อง (ไม่พูดกับ "คุณ")
  const spec = !!online?.spectator;
  // ดวลกับบอท: เรา = ชื่อที่ตั้ง · บอท = ชื่อคู่แข่งของด่าน
  const { botSeat, botName, playerName } = useGame.getState();
  const seatName = (p: string) =>
    spec
      ? (online?.names[p as 'p1' | 'p2'] ?? (p === 'p1' ? t('ผู้เล่น 1') : t('ผู้เล่น 2')))
      : botSeat && !online
        ? p === botSeat
          ? (botName ?? t('บอท'))
          : playerName
        : p === 'p1'
          ? t('ผู้เล่น 1')
          : t('ผู้เล่น 2');
  // ข้อความ: ออนไลน์พูดกับ "คุณ" / เครื่องเดียวบอกชื่อผู้เล่น
  const winText = online && !spec ? (fx.heads ? t('คุณชนะการเสี่ยง!') : t('คู่แข่งชนะการเสี่ยง')) : t('{name} ชนะการเสี่ยง!', { name: seatName(winner) });
  // ประกาศผู้เริ่มก่อน: [คนพูดถึง][คำเน้นสีเหลือง]
  const first: [string, string] | null =
    chosen === null ? null : online && !spec ? [t('คุณ'), chosen === online.me ? t('เริ่มก่อน') : t('เริ่มทีหลัง')] : [seatName(chosen), isEn ? 'Goes First' : 'เริ่มก่อน'] // อังกฤษ: บุรุษที่ 3 (คีย์ไทยเดียวกับปุ่ม);
  // ดวลกับบอท: บอทเลือกเอง (bot/vsBot.ts) ไม่แสดงปุ่มให้กดแทน
  const iChoose = online ? !online.spectator && online.me === winner : !(botSeat && botSeat === winner);
  // มือเริ่มต้นของเรา: กติกาทางการจั่ว 4 ใบก่อนเป่ายิ้งฉุบเลือกเริ่มก่อน/หลัง (Game Setup ข้อ 5→6) = ดูมือได้ระหว่างเลือก
  // (มือไม่ขึ้นกับผู้เริ่มก่อน: createGame จั่วก่อนกำหนดผู้เริ่ม) · เครื่องเดียวสองคนไม่แสดง (เห็นมือกันเอง) · ผู้ชมไม่แสดง
  const handOwner = online ? (spec ? null : online.me) : botSeat ? (botSeat === 'p1' ? 'p2' : 'p1') : null;
  const gs = useGame((s) => s.state);
  const myHand = handOwner ? gs.players[handOwner].hand.map((id) => gs.cards[id]!.cardNo) : [];

  // ออนไลน์: เลือกภายใน 10 วิ หมดเวลา = สุ่ม (คนเลือกเขียนเองตอนหมดเวลา · ฝั่งที่รอเขียนแทนหลังเผื่ออีกนิด เผื่อคนเลือกหลุด)
  const timed = !!online && !spec && phase === 'choose' && chosen === null;
  const [left, setLeft] = useState(PREGAME_CHOOSE_MS / 1000);
  useEffect(() => {
    if (!timed) return;
    const t0 = Date.now();
    const limit = PREGAME_CHOOSE_MS + (iChoose ? 0 : PREGAME_GRACE_MS);
    const iv = setInterval(() => {
      const e = Date.now() - t0;
      setLeft(Math.max(0, Math.ceil((PREGAME_CHOOSE_MS - e) / 1000)));
      if (e >= limit) {
        clearInterval(iv);
        pregameTimeout();
      }
    }, 200);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timed]);

  // ข้ามฉาก: ก่อนเลือก = ไปที่ช่วงเลือกเลย / เลือกแล้ว = จบฉาก
  const skip = () => {
    if (chosen === null) {
      setLanded(true);
      setPhase('choose');
      setReached(true);
    } else onDone();
  };

  const leaving = phase === 'final';
  const showFigures = phase === 'link' || stage;
  const connecting = phase === 'link' || phase === 'final';

  return (
    <div className="fixed inset-0 z-[70] overflow-hidden select-none">
      {/* พื้นหลังฉาก (หายตอนประกอบกระดาน/DUEL ให้เห็นกระดาน) */}
      {phase !== 'setup' && phase !== 'gate' && phase !== 'kaiho' && !reveal && <IntroBackdrop />}
      {/* เส้นสแกน */}
      <div className="pointer-events-none absolute inset-0 z-[5] opacity-40" style={{ background: 'repeating-linear-gradient(0deg, rgba(255,255,255,0.05) 0 1px, transparent 1px 4px)' }} />

      {phase === 'ready' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
          <div className="text-sm font-bold tracking-[0.8em] text-sky-300/80" style={{ animation: 'fx-slide-up 0.5s ease-out both' }}>
            BATTLE ETERNAL DUEL
          </div>
          <div className="text-8xl font-black italic text-white" style={{ textShadow: '0 0 28px rgba(186,230,253,0.9), 0 0 2px #fff', animation: `intro-ready ${READY_MS + 200}ms ease-out both` }}>
            READY
          </div>
        </div>
      )}

      {/* โลกสามมิติ (ประตู / ตัวละคร / น้ำวน): กล้องลอยขยับช้า ๆ = ฉากมีมิติ · ป้าย HUD อยู่นอกกล้อง (แบนติดจอ) */}
      {(phase === 'link' || showFigures || stage) && (
        <div className="pointer-events-none absolute inset-0" style={{ perspective: '1400px' }}>
          <div className="absolute inset-0" style={{ transformStyle: 'preserve-3d', animation: 'intro-cam 8s ease-in-out infinite alternate' }}>
            {phase === 'link' && <LinkGate />}
            {showFigures && (
              <>
                <Figure side="left" avatar={fx.left.avatar} pose={leaving} />
                <Figure side="right" avatar={fx.right.avatar} pose={leaving} />
              </>
            )}
            {stage && (
              <Vortex grow={grow}>
                {/* ตัวเลขนับถอยหลังกลางน้ำวน (ช่วงเลือก · ออนไลน์) */}
                {timed && (
                  <div key={left} className="absolute inset-0 flex items-center justify-center text-[7rem] font-black text-white/90 italic" style={{ textShadow: '0 0 26px rgba(196,181,253,0.95), 0 4px 0 #6d28d9, 0 7px 14px rgba(0,0,0,0.6)', animation: 'intro-count 1s ease-out both' }}>
                    {left}
                  </div>
                )}
              </Vortex>
            )}
          </div>
        </div>
      )}

      {stage && (
        <>
          <CornerBadge side="left" level={fx.left.level} leaving={leaving} />
          <CornerBadge side="right" level={fx.right.level} leaving={leaving} />
          <Plate side="left" name={fx.left.name} avatar={fx.left.avatar} uid={fx.left.uid} level={fx.left.level} mate={fx.left.mate} leaving={leaving} />
          <Plate side="right" name={fx.right.name} avatar={fx.right.avatar} uid={fx.right.uid} level={fx.right.level} mate={fx.right.mate} leaving={leaving} />
          {phase === 'vs' && (
            <div
              className="pointer-events-none absolute top-[44%] left-1/2 text-[9rem] font-black italic text-white"
              // ตัวอักษรนูน (ชั้นเงาไล่สีลงด้านล่าง) + เรืองแสง
              style={{ textShadow: '0 1px 0 #e0e7ff, 0 2px 0 #c7d2fe, 0 3px 0 #a5b4fc, 0 4px 0 #818cf8, 0 5px 0 #6366f1, 0 6px 0 #4f46e5, 0 7px 0 #4338ca, 0 12px 18px rgba(0,0,0,0.6), 0 0 34px rgba(196,181,253,0.9)', animation: 'intro-vs 1.6s cubic-bezier(.2,1.1,.4,1) both' }}
            >
              VS
            </div>
          )}
          {(phase === 'coin' || phase === 'result') && (
            <div className="absolute top-[44%] left-1/2 -translate-x-1/2 -translate-y-1/2" style={{ perspective: '800px' }}>
              <div style={{ animation: landed && phase !== 'coin' ? undefined : `intro-coin-arc ${COIN_FLIGHT}ms cubic-bezier(.25,.6,.35,1) both` }}>
                <div
                  className="relative h-28 w-28"
                  style={{
                    transformStyle: 'preserve-3d',
                    ['--spin' as string]: fx.heads ? '2160deg' : '2340deg',
                    ...(landed && phase !== 'coin'
                      ? { transform: `rotateX(${fx.heads ? 0 : 180}deg)` }
                      : { animation: `coin-spin ${COIN_FLIGHT}ms cubic-bezier(.2,.75,.3,1) both` }),
                  }}
                >
                  <CoinFace gold />
                  <CoinFace gold={false} />
                </div>
              </div>
              {landed && phase === 'coin' && (
                <div className="absolute top-1/2 left-1/2 h-80 w-80 rounded-full" style={{ background: `radial-gradient(circle, ${tone}66, transparent 62%)`, animation: 'coin-burst 0.9s ease-out both' }} />
              )}
            </div>
          )}
          {phase === 'result' && (
            <Strip>
              <div className="flex items-baseline gap-4">
                <span className="text-xs font-bold tracking-[0.5em]" style={{ color: tone }}>
                  {fx.heads ? t('ออกหัว') : t('ออกก้อย')}
                </span>
                <span className="text-3xl font-black text-white" style={{ textShadow: `0 0 18px ${tone}aa` }}>
                  {winText}
                </span>
              </div>
            </Strip>
          )}
          {phase === 'choose' && chosen === null && (
            <Strip>
              {iChoose ? (
                <>
                  <div className="text-lg font-bold text-white">{online ? t('เลือกว่าจะเริ่มก่อนหรือเริ่มทีหลัง') : t('{name} เลือกว่าจะเริ่มก่อนหรือเริ่มทีหลัง', { name: seatName(winner) })}</div>
                  <div className="flex gap-5">
                    <StripButton label={t('เริ่มก่อน')} onClick={() => chooseFirst(true)} />
                    <StripButton label={t('เริ่มทีหลัง')} onClick={() => chooseFirst(false)} />
                  </div>
                  {timed && <div className="text-xs text-slate-300">{t('หมดเวลา = สุ่มให้')}</div>}
                </>
              ) : (
                <div className="flex items-center gap-3 text-xl font-bold text-slate-200">
                  <span className="h-5 w-5 animate-spin rounded-full border-2 border-sky-300/30 border-t-sky-300" />
                  {t('{name}กำลังเลือกว่าจะเริ่มก่อนหรือเริ่มทีหลัง…', { name: spec ? seatName(winner) : t('คู่แข่ง') })}
                </div>
              )}
            </Strip>
          )}
          {phase === 'final' && first && (
            <Strip>
              <div className="text-3xl font-black text-white">
                {first[0]}
                <span className="ml-2 text-yellow-300" style={{ textShadow: '0 0 18px rgba(250,204,21,0.7)' }}>
                  {first[1]}
                </span>
              </div>
            </Strip>
          )}
          {(phase === 'result' || phase === 'choose' || phase === 'final') && myHand.length > 0 && (
            <div data-intro-hand className="absolute inset-x-0 bottom-5 z-10 flex flex-col items-center gap-1.5" style={{ animation: leaving ? 'intro-fade-out 0.6s ease-in both' : 'fx-slide-up 0.4s ease-out both' }}>
              <div className="text-xs font-bold tracking-[0.3em] text-sky-200/80">{t('มือเริ่มต้นของคุณ')}</div>
              <div className="flex gap-2">
                {myHand.map((no, i) => (
                  <div key={i} className="h-[126px] w-[90px] overflow-hidden rounded-md shadow-lg shadow-black/60 ring-1 ring-white/20">
                    <CardFace def={db.get(no)} size="sm" />
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {connecting && <ConnectingTag className="absolute right-8 bottom-6 z-20" />}

      {phase === 'warp' && <Warp reveal={reveal} />}

      {/* GATE OPEN: แสงแนวนอนตรงกลาง แล้วคำว่า GATE / OPEN แยกออกจากกลางเหมือนประตูเปิด */}
      {phase === 'gate' && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/35">
          <div className="absolute inset-x-0 top-1/2 h-[3px] bg-[linear-gradient(90deg,transparent,rgba(165,243,252,0.95)_30%,#fff_50%,rgba(165,243,252,0.95)_70%,transparent)] shadow-[0_0_24px_rgba(103,232,249,0.9)]" style={{ animation: 'intro-gate-seam 0.9s ease-out both' }} />
          <div className="relative flex items-center text-[7.5rem] leading-none font-black tracking-[0.08em] italic text-white select-none" style={{ textShadow: '0 0 28px rgba(103,232,249,0.85)' }}>
            <span style={{ animation: 'intro-gate-l 0.7s cubic-bezier(.2,.9,.3,1) both' }}>GATE</span>
            <span className="w-[0.45em]" />
            <span style={{ animation: 'intro-gate-r 0.7s cubic-bezier(.2,.9,.3,1) both' }}>OPEN</span>
          </div>
        </div>
      )}

      {/* KAIHO!!: ตัวอักษรใหญ่ทุบลงจอ + แสงวาบ + จอสั่น (ตามตั้งค่า กราฟิก → จอสั่น / แสงวาบ) */}
      {phase === 'kaiho' && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/45" style={{ animation: `intro-fade-out ${AFTER.end - AFTER.kaiho}ms ease-in both` }}>
          <div className="absolute inset-0 bg-white" style={{ opacity: 0, animation: `intro-kaiho-flash 0.5s ${KAIHO_HIT}ms ease-out both`, ['--flash' as string]: flashScale() }} />
          <div style={{ animation: `intro-kaiho-shake 0.42s ${KAIHO_HIT}ms linear both`, ['--shake' as string]: shakeScale() }}>
            <div className="relative text-[11rem] leading-none font-black tracking-tight italic select-none" style={{ animation: 'intro-kaiho 0.46s cubic-bezier(.55,0,.3,1) both' }}>
              <span className="absolute inset-0 text-cyan-300/70" style={{ transform: 'translate(-9px, 3px)', animation: 'intro-rgb 0.9s ease-out both' }}>
                KAIHO!!
              </span>
              <span className="absolute inset-0 text-rose-400/70" style={{ transform: 'translate(9px, -3px)', animation: 'intro-rgb 0.9s ease-out both reverse' }}>
                KAIHO!!
              </span>
              <span className="relative text-white/90" style={{ WebkitTextStroke: '2px rgba(255,255,255,0.9)', textShadow: '0 0 40px rgba(255,255,255,0.7)' }}>
                KAIHO!!
              </span>
            </div>
          </div>
        </div>
      )}

      {phase !== 'choose' && (
        <button type="button" onClick={skip} className="absolute top-4 left-1/2 z-20 -translate-x-1/2 rounded-full bg-white/10 px-4 py-1.5 text-xs font-bold text-white/80 ring-1 ring-white/20 backdrop-blur hover:bg-white/20">
          {t('ข้าม')} ▸▸
        </button>
      )}
    </div>
  );
}

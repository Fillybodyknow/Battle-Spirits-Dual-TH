import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { sfx, sfxHit } from '../sfx';
import { SnowLayer } from './SeasonFx';
import { effects, flashScale, shakeScale } from '../gfx';
import { CASUAL_PREFIX, db, pregameTimeout, PREGAME_CHOOSE_MS, PREGAME_GRACE_MS, useGame, type Fx, type IntroSide } from '../store';
import { CardFace } from './CardFace';
import { playerId } from '../account/account';
import { cardArt, GEM_IMG, IMG } from '../assets';
import { coverOf, DiamondAvatar } from './SeatAvatar';
import { LevelChip } from './LevelBadge';
import { RankMedal, rankName, useRankPts } from './RankMedal';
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

type Phase = 'ready' | 'link' | 'vs' | 'coin' | 'result' | 'choose' | 'final' | 'gate' | 'kaiho';
/** ช่วงก่อนเลือก (ms นับจากต้นฉาก ไม่รวม READY): ประตูเชื่อมต่อ → VS → เหรียญ → ผล → เลือก */
const AT = { vs: 1300, coin: 2900, result: 4600, choose: 5700 };
/** READY ก่อนประตูเชื่อมต่อ (โหมดอื่น · Casual Match แสดง READY ในหน้าค้นหาคู่แล้ว) */
const READY_MS = 900;
/** เวลาหลังเลือกผู้เริ่มก่อนแล้ว (ms นับจากตอนเลือก): ประกาศ → ประตูหกสี (GateSequence · ช่วงย่อยใน GATE_T) → KAIHO!! */
/** collapse = น้ำวนยุบเข้ากลาง + จอมืดลง (เชื่อมเข้าฉากประตู · เจ้าของโปรเจกต์: เดิมตัดฉากทันที) */
const AFTER = { collapse: 450, gate: 1100 };
/** KAIHO!! กระแทกลงที่ ~35% ของแอนิเมชัน 0.46 วิ (จุดที่เสียง kaiho ต้องลง) */
const KAIHO_HIT = 160;

/**
 * สถานะแอนิเมชันประกอบกระดาน ใส่ไว้ที่ <html data-board-setup>
 * pre = ซ่อนกระดานไว้ระหว่างฉากเปิด, run = เล่นแอนิเมชันประกอบกระดาน (ดู index.css)
 */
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
    // เครื่องไม่แรง (ชุดกราฟิกต่ำ/กลาง): ความละเอียด 1x + เส้นวงน้อยลง + ไม่ใช้เงาเบลอ
    const lite = !effects().bgMotion;
    const dpr = lite ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    let S = 0;
    const resize = () => {
      S = cv.clientWidth;
      cv.width = cv.height = Math.round(S * dpr);
    };
    resize();
    const RING_COLORS = ['#c084fc', '#e879f9', '#818cf8', '#f472b6', '#a78bfa', '#60a5fa', '#d946ef'];
    const N = lite ? 20 : 34;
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
        const STEPS = lite ? 56 : 96;
        for (let j = 0; j <= STEPS; j++) {
          const a = (j / STEPS) * Math.PI * 2;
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
    <div className="absolute top-[44%] left-1/2 h-[min(62vh,540px)] w-[min(62vh,540px)]" style={{ animation: grow ? 'intro-vortex-collapse 0.55s cubic-bezier(.45,0,.55,1) both' : 'intro-vortex-in 0.8s cubic-bezier(.2,.9,.3,1) both' }}>
      {/* เรืองรอบน้ำวน */}
      <div className="absolute inset-[-12%] rounded-full" style={{ background: 'radial-gradient(circle, rgba(139,92,246,0.35), rgba(76,29,149,0.12) 55%, transparent 70%)' }} />
      <canvas ref={ref} className="absolute inset-0 h-full w-full" />
      {children}
    </div>
  );
}

/** "ตัวละคร" ของผู้เล่น: การ์ดรูปโปรไฟล์ยืนเป็นโฮโลแกรมบนแท่นแสง (โผล่มาจากไกล · ส่ายตัวสามมิติ) · pose = หมุนตัวตอนประกาศผู้เริ่มก่อน */
function Figure({ side, avatar, pose, mate }: { side: 'left' | 'right'; avatar?: string; pose: boolean; /** 2VS2: เพื่อนร่วมทีม = เล็กกว่า ยืนด้านนอกของรูปหลัก (ตำแหน่ง = MATE_FIG ใน GateSequence) */ mate?: boolean }) {
  const left = side === 'left';
  const accent = ACCENT[side];
  const art = cardArt(avatar || coverOf());
  const place = mate ? `top-[41%] ${left ? 'left-[3%]' : 'right-[3%]'} w-[min(9vw,122px)] opacity-90` : `top-[33%] ${left ? 'left-[15%]' : 'right-[15%]'} w-[min(13vw,176px)]`;
  return (
    <div className={`absolute ${place}`} style={{ transformStyle: 'preserve-3d', animation: `${left ? 'intro-fig-in-left' : 'intro-fig-in-right'} 0.75s cubic-bezier(.2,.9,.3,1) ${mate ? '0.18s' : '0s'} both` }}>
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
function CornerBadge({ side, level, leaving, rankUid, season }: { side: 'left' | 'right'; level?: number; leaving: boolean; /** เกมแรงก์: เหรียญขั้นแทนป้าย LV */ rankUid?: string; season?: string }) {
  const left = side === 'left';
  const accent = ACCENT[side];
  const rankPts = useRankPts(rankUid, season);
  if (season && rankUid) {
    return (
      <div className={`pointer-events-none absolute top-[3%] ${left ? 'left-0' : 'right-0'} w-[40%]`} style={{ animation: leaving ? `${left ? 'intro-out-left' : 'intro-out-right'} 0.5s ease-in both` : 'fx-fade-in 0.5s 0.3s ease-out both' }}>
        <svg className="absolute top-[70px] h-24 w-full" viewBox="0 0 400 96" preserveAspectRatio="none" fill="none" stroke="rgba(203,213,225,0.4)" strokeWidth="1.2" style={{ transform: left ? undefined : 'scaleX(-1)' }}>
          <path d="M0 6 H60 L150 90 H400" />
        </svg>
        <div className={`absolute top-0 ${left ? 'left-[5%]' : 'right-[5%]'} flex flex-col items-center`}>
          {rankPts === null ? <div className="h-[140px] w-[140px]" /> : <RankMedal pts={rankPts} size={140} className="drop-shadow-[0_0_18px_rgba(0,0,0,0.8)]" />}
          {rankPts !== null && <div className="-mt-1 text-sm font-black tracking-wide text-white/90 drop-shadow">{rankName(rankPts)}</div>}
        </div>
      </div>
    );
  }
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

/** ฉากประตู (หลังประกาศผู้เริ่มก่อน · แทนฉากวาร์ปเดิม · เจ้าของโปรเจกต์: "รวม A กับ B" แบบอลังการ Dark Fantasy): เวลา ms นับจากเริ่มช่วง gate */
// ช้าลงราว 1.5 เท่า (เจ้าของโปรเจกต์ 86.9.0: เดิมเร็วเกินไป ~4.75 วิ)
// เจ็มห่างกันเม็ดละ 0.12 วิ · ประตูเปิดเร็ว 0.6 วิ (เจ้าของโปรเจกต์ 86.9.0)
// จังหวะกลาง ~1.1 เท่าของชุดเร็ว (เจ้าของโปรเจกต์ 86.9.0: ช้าลงนิด แล้วเร็วขึ้นอีกนิด)
const GATE_T = { clash: 880, circle: 1045, gems: 1595, gemStep: 128, chains: 2475, seam: 2970, crack: 3080, shatter: 3795, open: 3960, openEnd: 4620, lines: 4125, kaiho: 5610, end: 7370 } as const;
/** 6 สีของ Battle Spirits = อัญมณี 6 เม็ดบนกรอบประตู (ติดไฟทีละเม็ด) */
const GATE_COLORS = ['#ef4444', '#a855f7', '#22c55e', '#f1f5f9', '#facc15', '#38bdf8'];
/** ภาพเจ็มจริงของเกม (assets/images/app/gem_symbol) ตามลำดับสีเดียวกับ GATE_COLORS */
const GATE_GEMS = ['red', 'purple', 'green', 'white', 'yellow', 'blue'];

/** สุ่มแบบกำหนด seed (ลาย/รอยร้าวเหมือนเดิมทุกครั้ง) */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/**
 * ประตูผนึก Dark Fantasy → แสงวาดเส้นสนาม (canvas เต็มจอ · เส้นสนามวัดจากแผ่นสนามจริง [data-mat] และช่องลูก):
 * 1) โซลคอร์ฟ้า/แดงจากสองฝั่งพุ่งชนกลางจอ: แสงวาบ + สายฟ้าแตกแขนง + จอสั่น
 * 2) วงเวทย์อักขระสองชั้นหมุนสวนกันหลังประตู · กรอบหกเหลี่ยมทองสัมฤทธิ์ก่อตัว · อัญมณี 6 สีที่มุมติดไฟทีละเม็ด
 * 3) บานออบซิเดียนลายทอง + ตราคอร์ · โซ่สองเส้นไขว้ตรึงบาน · GATE OPEN (ทอง/แดงเลือด) · รอยร้าวลาวาลามจากรอยต่อ
 * 4) โซ่ขาดเป็นเสี่ยง (จอสั่น) → บานแยก ลำแสงพุ่งหมุน เถ้าไฟระเบิด กล้องพุ่งผ่านประตู → สนามจริงประกอบตัว
 * 5) เปลวทองวิ่งวาดขอบแผ่นสนาม/ช่องต่าง ๆ ไล่จากกลางออกไป 6) KAIHO!! = เศษผลึก 6 สี + ประกายไฟ
 * ตลอดฉาก: หมอกแดงเข้ม/ม่วงลอยช้า ๆ + เถ้าไฟลอยขึ้น
 */
/** 2VS2: ศูนย์กลางรูปเพื่อนร่วมทีมในฉากน้ำวน (สัดส่วนจอ · ตรงกับ Figure mate) */
const MATE_FIG = { x: 0.075, y: 0.48 };

function GateSequence({ kaiho, mates }: { kaiho: boolean; /** 2VS2: ฝั่งที่มีเพื่อนร่วมทีม = โซลคอร์ลูกที่สองพุ่งออกจากรูปนั้น */ mates?: { left: boolean; right: boolean } }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const kaihoAt = useRef<number | null>(null);
  useEffect(() => {
    if (kaiho && kaihoAt.current === null) kaihoAt.current = performance.now();
  }, [kaiho]);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    // เครื่องไม่แรง (ชุดกราฟิกต่ำ/กลาง = ไม่มีฉากหลังเคลื่อนไหว): ความละเอียด 1x + ไม่ใช้เงาเบลอ + ตัดหมอก + อนุภาคน้อยลง
    const lite = !effects().bgMotion;
    const dpr = lite ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    const SB = (n: number) => (lite ? 0 : n);
    // เรืองแสงรอบเส้น: แทน ctx.shadowBlur (เบราว์เซอร์เบลอทั้งภาพทุกเฟรมตามความละเอียดจอ = ช้ามากบนจอใหญ่
    // ผู้เล่นรายงาน 86.9.1: FPS 200 → 10–20 · วัด 2560×1440 DPR 1.5: shadowBlur 26 FPS · ไม่มี 117 FPS)
    // = วาดเส้นเดิมซ้ำกว้างขึ้นจาง ๆ ในสีเรือง 2 ชั้นก่อนเส้นจริง (halo = ความกว้างของแสง · 0 = ไม่เรือง)
    let halo = 0;
    let haloC = '#000';
    const hs = () => {
      if (halo > 0) {
        const w = ctx.lineWidth;
        const st = ctx.strokeStyle;
        const a = ctx.globalAlpha;
        ctx.strokeStyle = haloC;
        ctx.lineWidth = w + halo * 1.1;
        ctx.globalAlpha = a * 0.11;
        ctx.stroke();
        ctx.lineWidth = w + halo * 0.45;
        ctx.globalAlpha = a * 0.22;
        ctx.stroke();
        ctx.lineWidth = w;
        ctx.globalAlpha = a;
        ctx.strokeStyle = st;
      }
      ctx.stroke();
    };
    let W = 0;
    let H = 0;
    const resize = () => {
      W = cv.clientWidth;
      H = cv.clientHeight;
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
    };
    resize();
    const box = cv.getBoundingClientRect();
    const rnd = seeded(7);
    // ภาพโซลคอร์จริง = ตรากลางประตู
    const soulImg = new Image();
    soulImg.src = IMG.soulCore;
    // ภาพเจ็มจริง (โหลดครั้งเดียว · ยังโหลดไม่เสร็จ = วาดแค่แสง)
    const gemImgs = GATE_GEMS.map((c) => {
      const im = new Image();
      if (GEM_IMG[c]) im.src = GEM_IMG[c]!;
      return im;
    });
    const shakeK = shakeScale();
    // เส้นสนาม: แผ่นสนามทั้งสองฝั่ง + ช่องลูก (กระดานซ่อนด้วย opacity เท่านั้น ตำแหน่งจึงถูก)
    // มุมจริงบนจอของแต่ละช่อง: สนามเอียงสามมิติ (กรอบสี่เหลี่ยมครอบไม่ตรงขอบ) → วางจุดเล็ก 4 มุมในช่องชั่วคราวแล้ววัด (เจ้าของโปรเจกต์ 86.9.0: แสงไม่เอียงตามสนาม)
    type Seg = { pts: { x: number; y: number }[]; d: number };
    const segs: Seg[] = [];
    document.querySelectorAll<HTMLElement>('[data-mat]').forEach((mat) => {
      for (const el of [mat, ...(Array.from(mat.children) as HTMLElement[])]) {
        if (el.offsetWidth < 30 || el.offsetHeight < 20) continue;
        const pos = el.style.position;
        if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
        const marks = [[0, 0], [100, 0], [100, 100], [0, 100]].map(([x, y]) => {
          const m = document.createElement('div');
          Object.assign(m.style, { position: 'absolute', left: x + '%', top: y + '%', width: '0px', height: '0px', pointerEvents: 'none' });
          el.appendChild(m);
          return m;
        });
        const pts = marks.map((m) => {
          const r = m.getBoundingClientRect();
          return { x: r.left - box.left, y: r.top - box.top };
        });
        marks.forEach((m) => m.remove());
        el.style.position = pos;
        const mx = pts.reduce((a, p) => a + p.x, 0) / 4;
        const my = pts.reduce((a, p) => a + p.y, 0) / 4;
        segs.push({ pts, d: Math.hypot(mx - W / 2, my - H * 0.46) });
      }
    });
    const maxD = Math.max(1, ...segs.map((g) => g.d));
    // อักขระวงเวทย์: ขีดเส้นสุ่ม 3–4 เส้นในกรอบเล็ก (ไม่ใช้ตัวอักษรพิเศษ: บางเครื่องไม่มีฟอนต์)
    const glyphs = Array.from({ length: 16 }, () => Array.from({ length: 3 + Math.floor(rnd() * 2) }, () => [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]));
    // รอยร้าวลาวาบนบาน: กิ่งจากรอยต่อออกไปทางซ้าย/ขวา (หน่วยเป็นสัดส่วนของรัศมี)
    type Crack = { pts: { x: number; y: number }[] };
    const cracks: Crack[] = [];
    for (const sgn of [-1, 1])
      for (let i = 0; i < 5; i++) {
        let x = 0;
        let y = (rnd() - 0.5) * 1.3;
        const pts = [{ x, y }];
        for (let k = 0; k < 5; k++) {
          x += sgn * (0.08 + rnd() * 0.12);
          y += (rnd() - 0.5) * 0.18;
          pts.push({ x, y });
        }
        cracks.push({ pts });
      }
    // หมอก / เถ้าไฟ / เศษโซ่ / เศษผลึก
    const fog = Array.from({ length: 7 }, (_, i) => ({ x: rnd(), y: 0.3 + rnd() * 0.8, r: 0.35 + rnd() * 0.3, vx: (rnd() - 0.5) * 0.02, c: i % 2 ? '90,10,20' : '45,10,60' }));
    // ซากวิหารร้างเป็นเงาดำ 3 ชั้น (ไกล → ใกล้): เสาหักซ้าย/ขวา + ซุ้มโค้งพังด้านบน + โซ่ห้อย (สัดส่วนของจอ)
    type Pillar = { x: number; w: number; top: number; layer: number; jag: number[] };
    const pillars: Pillar[] = [];
    for (const [layer, n] of [[0, 5], [1, 3], [2, 2]] as const)
      for (let i = 0; i < n; i++) {
        const side = i % 2 ? 1 : -1;
        const x = 0.5 + side * (0.3 + rnd() * 0.2 + layer * 0.04);
        pillars.push({ x, w: 0.035 + layer * 0.02 + rnd() * 0.02, top: 0.08 + rnd() * 0.35 - layer * 0.05, layer, jag: Array.from({ length: 5 }, () => rnd()) });
      }
    const hanging = Array.from({ length: 6 }, (_, i) => ({ x: 0.08 + (i / 5) * 0.84 + (rnd() - 0.5) * 0.05, len: 0.08 + rnd() * 0.22, sway: rnd() * 6 }));
    const LAYER_FILL = ['#0d0508', '#08030a', '#030103'];
    const bgCv = document.createElement('canvas');
    const ruinCv = document.createElement('canvas');
    const vigCv = document.createElement('canvas');
    let bakedW = 0;
    let bakedH = 0;
    const bake = (cx: number, cy: number) => {
      bakedW = W;
      bakedH = H;
      for (const c of [bgCv, ruinCv, vigCv]) {
        c.width = Math.max(1, Math.round(W));
        c.height = Math.max(1, Math.round(H));
      }
      // ดำสนิท แดงเลือดหมูเฉพาะกลางจอ
      const b1 = bgCv.getContext('2d')!;
      const bg = b1.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.7);
      bg.addColorStop(0, 'rgb(38,5,9)');
      bg.addColorStop(0.35, 'rgb(12,2,5)');
      bg.addColorStop(1, 'rgb(0,0,0)');
      b1.fillStyle = bg;
      b1.fillRect(0, 0, W, H);
      // ซากวิหาร: ซุ้มโค้งพัง + เสาหัก + โซ่ห้อย
      const r1 = ruinCv.getContext('2d')!;
      for (let layer = 0; layer < 3; layer++) {
        r1.fillStyle = LAYER_FILL[layer]!;
        if (layer === 0) {
          r1.beginPath();
          r1.moveTo(-10, H * 0.42);
          r1.quadraticCurveTo(W * 0.5, -H * 0.42, W * 0.62, H * 0.02);
          r1.lineTo(W * 0.6, H * 0.07);
          r1.quadraticCurveTo(W * 0.5, -H * 0.28, W * 0.07, H * 0.44);
          r1.closePath();
          r1.fill();
          r1.beginPath();
          r1.moveTo(W * 0.7, H * 0.05);
          r1.quadraticCurveTo(W * 0.92, H * 0.12, W + 10, H * 0.42);
          r1.lineTo(W * 0.93, H * 0.44);
          r1.quadraticCurveTo(W * 0.86, H * 0.2, W * 0.69, H * 0.11);
          r1.closePath();
          r1.fill();
        }
        for (const p of pillars) {
          if (p.layer !== layer) continue;
          const x0 = (p.x - p.w / 2) * W;
          const x1 = (p.x + p.w / 2) * W;
          const top = p.top * H;
          r1.beginPath();
          r1.moveTo(x0, H + 20);
          r1.lineTo(x0, top + p.jag[0]! * 30);
          for (let j = 1; j < 4; j++) r1.lineTo(x0 + (x1 - x0) * (j / 4), top + p.jag[j]! * 40 - (j % 2) * 18);
          r1.lineTo(x1, top + p.jag[4]! * 30);
          r1.lineTo(x1, H + 20);
          r1.closePath();
          r1.fill();
          r1.fillRect(x0 - (x1 - x0) * 0.15, H * 0.72, (x1 - x0) * 1.3, H * 0.025);
        }
      }
      r1.strokeStyle = '#120a0c';
      r1.lineWidth = 3;
      for (const c of hanging) {
        const x = c.x * W;
        const y1 = c.len * H;
        for (let y = 0; y < y1; y += 9) {
          r1.beginPath();
          r1.ellipse(x, y, (y / 9) % 2 ? 2 : 4, 5, 0, 0, Math.PI * 2);
          r1.stroke();
        }
      }
      // ขอบจอมืด
      const v1 = vigCv.getContext('2d')!;
      const vg = v1.createRadialGradient(cx, cy, Math.min(W, H) * 0.32, cx, cy, Math.max(W, H) * 0.72);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.85)');
      v1.fillStyle = vg;
      v1.fillRect(0, 0, W, H);
    };
    // ฟ้าแลบไกล ๆ (เวลา ms · ฝั่ง)
    const flashes = [{ at: 450, x: 0.15 }, { at: 1700, x: 0.85 }, { at: 2950, x: 0.3 }];
    // เศษหิน/ฝุ่นร่วงช่วงพื้นสั่นก่อนเปิด · เปลวไฟเล็กบนเส้นสนาม
    type Rock = { x: number; y: number; vy: number; vx: number; r: number; rot: number; vr: number; dust: boolean };
    let rocks: Rock[] = [];
    type Flame = { x: number; y: number; vy: number; life: number; max: number; r: number };
    let flames: Flame[] = [];
    // ผิวหินเก่าบนบาน: รอยแตกลายงาบาง ๆ (สัดส่วนของรัศมี) + จุดสึก
    const stoneCracks = Array.from({ length: 14 }, () => {
      let x = (rnd() - 0.5) * 1.6;
      let y = (rnd() - 0.5) * 1.6;
      return Array.from({ length: 4 }, () => {
        x += (rnd() - 0.5) * 0.3;
        y += (rnd() - 0.5) * 0.3;
        return { x, y };
      });
    });
    const pits = Array.from({ length: 40 }, () => ({ x: (rnd() - 0.5) * 1.7, y: (rnd() - 0.5) * 1.7, r: 0.004 + rnd() * 0.012 }));
    // ควันดำพวยพุ่งจากรอยร้าวลาวาก่อนประตูเปิด
    type Smoke = { x: number; y: number; vx: number; vy: number; r: number; life: number; max: number };
    let smoke: Smoke[] = [];
    let lockBits: P[] = [];
    let lockDone = false;
    type P = { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number; c: string; rot?: number; vr?: number };
    let embers: P[] = [];
    let chainBits: P[] = [];
    let shards: P[] = [];
    let emberAcc = 0;
    let burstDone = false;
    let shatterDone = false;
    let shardsDone = false;
    const trail: { a: { x: number; y: number }[]; b: { x: number; y: number }[] } = { a: [], b: [] };
    const mateTrail: { x: number; y: number }[][] = [[], []];
    const hexPts = (cx: number, cy: number, R: number, rot = 0) => Array.from({ length: 6 }, (_, k) => ({ x: cx + R * Math.cos(((-90 + 60 * k + rot) * Math.PI) / 180), y: cy + R * Math.sin(((-90 + 60 * k + rot) * Math.PI) / 180) }));
    const path = (pts: { x: number; y: number }[]) => {
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
    };
    const clamp = (v: number) => Math.max(0, Math.min(1, v));
    const eOut = (v: number) => 1 - Math.pow(1 - v, 3);
    const eIn = (v: number) => v * v * v;
    const eInOut = (v: number) => (v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2);
    // แสงเรือง = ภาพสำเร็จรูปต่อสี (วาดครั้งเดียว แล้ว drawImage ย่อ/ขยาย) · เดิมสร้าง gradient ทุกอนุภาคทุกเฟรม = หนักมากบนเครื่องไม่แรง
    const sprites = new Map<string, HTMLCanvasElement>();
    const sprite = (c: string, core: string) => {
      const key = c + '|' + core;
      let sp = sprites.get(key);
      if (!sp) {
        sp = document.createElement('canvas');
        sp.width = sp.height = 64;
        const g2 = sp.getContext('2d')!;
        const gr = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
        gr.addColorStop(0, core);
        gr.addColorStop(0.3, c);
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        g2.fillStyle = gr;
        g2.fillRect(0, 0, 64, 64);
        sprites.set(key, sp);
      }
      return sp;
    };
    const glow = (x: number, y: number, r: number, c: string, a = 1, core = 'rgba(255,255,255,1)') => {
      if (a <= 0 || r <= 0) return;
      ctx.globalAlpha = Math.min(1, a);
      ctx.drawImage(sprite(c, core), x - r, y - r, r * 2, r * 2);
      ctx.globalAlpha = 1;
    };
    /** สายฟ้าแตกแขนงจาก (x,y) ไปทางมุม a ยาว len */
    const bolt = (x: number, y: number, a: number, len: number, w: number, alpha: number, depth = 0) => {
      let px = x;
      let py = y;
      const n = 7;
      ctx.beginPath();
      ctx.moveTo(px, py);
      for (let i = 1; i <= n; i++) {
        const k = i / n;
        const jx = (Math.random() - 0.5) * len * 0.18;
        const jy = (Math.random() - 0.5) * len * 0.18;
        const nx = x + Math.cos(a) * len * k + jx;
        const ny = y + Math.sin(a) * len * k + jy;
        ctx.lineTo(nx, ny);
        if (depth < 1 && Math.random() < 0.3) {
          ctx.stroke();
          bolt(nx, ny, a + (Math.random() - 0.5) * 1.4, len * 0.45, w * 0.6, alpha, depth + 1);
          ctx.beginPath();
          ctx.moveTo(nx, ny);
        }
        px = nx;
        py = ny;
      }
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = 'rgba(254,226,226,1)';
      haloC = '#f87171';
      halo = SB(16);
      ctx.lineWidth = w;
      hs();
      halo = 0;
      ctx.globalAlpha = 1;
      void px;
      void py;
    };
    /** โซ่: ห่วงวงรีเรียงตามเส้นจาก p ไป q */
    const chain = (p: { x: number; y: number }, q: { x: number; y: number }, link: number, alpha: number) => {
      const len = Math.hypot(q.x - p.x, q.y - p.y);
      const ang = Math.atan2(q.y - p.y, q.x - p.x);
      const n = Math.floor(len / (link * 1.5));
      ctx.globalAlpha = alpha;
      const lg = ctx.createLinearGradient(0, -link * 0.4, 0, link * 0.4);
      lg.addColorStop(0, '#94a3b8');
      lg.addColorStop(0.5, '#e2e8f0');
      lg.addColorStop(1, '#334155');
      for (let i = 0; i <= n; i++) {
        const k = i / n;
        ctx.save();
        ctx.translate(p.x + (q.x - p.x) * k, p.y + (q.y - p.y) * k);
        ctx.rotate(ang);
        ctx.beginPath();
        if (i % 2) ctx.ellipse(0, 0, link, link * 0.42, 0, 0, Math.PI * 2);
        else ctx.ellipse(0, 0, link, link * 0.14, 0, 0, Math.PI * 2);
        ctx.strokeStyle = lg;
        ctx.lineWidth = link * 0.28;
        ctx.stroke();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      return n;
    };
    let shakeUntil = 0;
    let shakeAmp = 0;
    const kick = (now: number, amp: number, ms: number) => {
      if (shakeK <= 0) return;
      shakeUntil = now + ms;
      shakeAmp = amp * shakeK;
    };
    const t0 = performance.now();
    let last = t0;
    let raf = 0;
    let clashDone = false;
    let boltsUntil = 0;
    const frame = (now: number) => {
      const t = now - t0;
      const dt = Math.min(50, now - last) / 1000;
      last = now;
      if (cv.clientWidth !== W || cv.clientHeight !== H) resize();
      const cx = W / 2;
      const cy = H * 0.46;
      const R = Math.min(W, H) * 0.3;
      // จอสั่น (ตามตั้งค่า กราฟิก → จอสั่น)
      let sx = 0;
      let sy = 0;
      if (now < shakeUntil) {
        const k = (shakeUntil - now) / 400;
        sx = (Math.random() - 0.5) * 2 * shakeAmp * k;
        sy = (Math.random() - 0.5) * 2 * shakeAmp * k;
      }
      // พื้นสั่นเบา ๆ ต่อเนื่อง (แรงขึ้นเรื่อย ๆ) ระหว่างรอยร้าวลาม → ประตูเปิด
      if (t >= GATE_T.crack && t < GATE_T.open && shakeK > 0) {
        const r = 2 + 6 * clamp((t - GATE_T.crack) / (GATE_T.open - GATE_T.crack));
        sx += (Math.random() - 0.5) * r * shakeK;
        sy += (Math.random() - 0.5) * r * shakeK;
      }
      if (textRef.current) textRef.current.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
      ctx.setTransform(dpr, 0, 0, dpr, sx * dpr, sy * dpr);
      ctx.clearRect(-50, -50, W + 100, H + 100);
      // ฉากมืดแดงเลือด/ดำจนประตูเปิด แล้วจางให้เห็นสนามจริง
      const veil = 1 - clamp((t - GATE_T.open) / (GATE_T.openEnd - GATE_T.open));
      // ต่อจากจอดำของฉากเลือก: ทุกอย่างในฉากประตูค่อย ๆ ปรากฏช่วงแรก
      const fadeIn = clamp(t / 350);
      if (veil > 0) {
        // ฉากหลัง + ซากวิหาร = ภาพสำเร็จรูป (บาง่าย: วาดครั้งเดียว) · ฟ้าแลบวาดคั่นกลางด้วยภาพแสงเรือง
        if (bakedW !== W || bakedH !== H) bake(cx, cy);
        ctx.globalAlpha = veil;
        ctx.drawImage(bgCv, 0, 0, W, H);
        ctx.globalAlpha = 1;
        for (const fl of flashes) {
          const k = (t - fl.at) / 260;
          if (k < 0 || k > 1) continue;
          const a = (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85) * veil;
          glow(fl.x * W, H * 0.1, W * 0.6, 'rgba(120,40,140,1)', 0.6 * a, 'rgba(196,120,255,1)');
        }
        ctx.globalAlpha = veil;
        ctx.drawImage(ruinCv, 0, 0, W, H);
        ctx.globalAlpha = 1;
        // หมอกลอย (เครื่องไม่แรง = ไม่มี)
        if (!lite)
          for (const f of fog) {
            f.x += f.vx * dt;
            const fx = ((f.x % 1) + 1) % 1;
            glow(fx * W, f.y * H, f.r * W, `rgba(${f.c},0.5)`, 0.35 * veil, `rgba(${f.c},0.6)`);
          }
      }
      if (t >= GATE_T.crack && t < GATE_T.open + 200 && Math.random() < (lite ? 0.25 : 0.6)) {
        const dust = Math.random() < 0.5;
        rocks.push({ x: Math.random() * W, y: -10, vy: 80 + Math.random() * 160, vx: (Math.random() - 0.5) * 40, r: dust ? 6 + Math.random() * 10 : 1.5 + Math.random() * 3.5, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 8, dust });
      }
      rocks = rocks.filter((r) => r.y < H + 30);
      for (const r of rocks) {
        r.vy += (r.dust ? 120 : 900) * dt;
        r.x += r.vx * dt;
        r.y += r.vy * dt;
        r.rot += r.vr * dt;
        ctx.globalAlpha = r.dust ? 0.12 : 0.85;
        ctx.fillStyle = r.dust ? '#6b5a60' : '#2a2226';
        ctx.save();
        ctx.translate(r.x, r.y);
        ctx.rotate(r.rot);
        ctx.beginPath();
        if (r.dust) ctx.arc(0, 0, r.r, 0, Math.PI * 2);
        else {
          ctx.moveTo(-r.r, -r.r * 0.6);
          ctx.lineTo(r.r * 0.8, -r.r);
          ctx.lineTo(r.r, r.r * 0.7);
          ctx.lineTo(-r.r * 0.6, r.r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'lighter';
      // เถ้าไฟลอยขึ้นตลอดฉาก (ช่วงประตูเปิด = ระเบิดจากกลาง)
      emberAcc += dt * (t < GATE_T.kaiho ? (lite ? 14 : 40) : lite ? 5 : 12);
      while (emberAcc >= 1) {
        emberAcc -= 1;
        embers.push({ x: Math.random() * W, y: H + 10, vx: (Math.random() - 0.5) * 30, vy: -(60 + Math.random() * 120), life: 0, max: 2.5 + Math.random() * 2, r: 1 + Math.random() * 2.2, c: Math.random() < 0.7 ? '#fb923c' : '#fde68a' });
      }
      if (!burstDone && t >= GATE_T.open) {
        burstDone = true;
        for (let i = 0; i < (lite ? 60 : 160); i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 200 + Math.random() * 900;
          embers.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 0.8 + Math.random() * 1.2, r: 1.5 + Math.random() * 3, c: Math.random() < 0.5 ? '#fbbf24' : '#f97316' });
        }
      }
      embers = embers.filter((e) => (e.life += dt) < e.max);
      for (const e of embers) {
        e.vx *= 1 - 0.8 * dt;
        e.vy = e.vy * (1 - 0.6 * dt) - 20 * dt;
        e.x += e.vx * dt + Math.sin((e.life + e.r) * 3) * 12 * dt;
        e.y += e.vy * dt;
        const a = Math.sin(Math.PI * (e.life / e.max));
        glow(e.x, e.y, e.r * 4, e.c, a * 0.9, 'rgba(255,247,237,1)');
      }
      // ต่อจากน้ำวนที่ยุบ: จุดแสงม่วงกลางจอค่อย ๆ ดับ
      if (t < 450) glow(cx, cy, R * 0.5 * (1 - t / 450) + 6, '#a78bfa', 1 - t / 450);
      // 1) โซลคอร์สองลูกพุ่งเข้ากลาง
      if (t < GATE_T.clash + 40) {
        const u = eIn(clamp(t / GATE_T.clash));
        const arcH = Math.sin(Math.PI * u) * H * 0.14;
        // ออกจากตำแหน่งรูปโปรไฟล์ของสองฝั่งในฉากก่อนหน้า (ซ้าย/ขวา) = ต่อเนื่องจากฉากเลือก
        const a = { x: W * 0.215 + (cx - W * 0.215) * u, y: H * 0.42 + (cy - H * 0.42) * u - arcH };
        const b = { x: W * 0.785 + (cx - W * 0.785) * u, y: H * 0.42 + (cy - H * 0.42) * u - arcH };
        trail.a.push(a);
        trail.b.push(b);
        if (trail.a.length > 16) (trail.a.shift(), trail.b.shift());
        trail.a.forEach((p, i) => glow(p.x, p.y, 8 + i * 1.6, '#38bdf8', (i / trail.a.length) * 0.55));
        trail.b.forEach((p, i) => glow(p.x, p.y, 8 + i * 1.6, '#f43f5e', (i / trail.b.length) * 0.55));
        glow(a.x, a.y, 38, '#38bdf8');
        glow(b.x, b.y, 38, '#f43f5e');
        // 2VS2: เพื่อนร่วมทีมส่งโซลคอร์ลูกเล็กตามมา (ช้ากว่านิด · โค้งต่ำกว่า) รวมกันที่จุดชนเดียวกัน
        for (const [k, on, x0, c] of [[0, mates?.left, MATE_FIG.x, '#38bdf8'], [1, mates?.right, 1 - MATE_FIG.x, '#f43f5e']] as const) {
          if (!on) continue;
          const um = eIn(clamp((t - 90) / (GATE_T.clash - 90)));
          const m = { x: W * x0 + (cx - W * x0) * um, y: H * MATE_FIG.y + (cy - H * MATE_FIG.y) * um - Math.sin(Math.PI * um) * H * 0.08 };
          const tr = mateTrail[k]!;
          tr.push(m);
          if (tr.length > 12) tr.shift();
          tr.forEach((p, i) => glow(p.x, p.y, 6 + i * 1.2, c, (i / tr.length) * 0.45));
          glow(m.x, m.y, 26, c, 0.9);
        }
      }
      if (!clashDone && t >= GATE_T.clash) {
        clashDone = true;
        boltsUntil = now + 360;
        kick(now, 14, 420);
      }
      // แสงวาบ + คลื่นกระแทก + สายฟ้า
      if (t >= GATE_T.clash && t < GATE_T.clash + 775) {
        const u = (t - GATE_T.clash) / 775;
        glow(cx, cy, R * (0.5 + 1.1 * u), '#fecaca', (1 - u) * 0.95);
        ctx.strokeStyle = `rgba(254,202,202,${1 - u})`;
        ctx.lineWidth = 4 * (1 - u) + 1;
        ctx.beginPath();
        ctx.arc(cx, cy, R * 2 * eOut(u), 0, Math.PI * 2);
        ctx.stroke();
      }
      if (now < boltsUntil) for (let i = 0; i < 5; i++) bolt(cx, cy, (i / 5) * Math.PI * 2 + Math.random() * 0.6, R * (0.9 + Math.random() * 0.7), 2.5, (boltsUntil - now) / 360);
      // 2–4) วงเวทย์ + ประตู (ช่วงเปิด: ขยายเข้าหากล้องและจาง)
      if (t >= GATE_T.clash && t < GATE_T.openEnd + 200) {
        const open = eInOut(clamp((t - GATE_T.open) / (GATE_T.openEnd - GATE_T.open)));
        const push = 1 + 1.8 * eIn(clamp((t - GATE_T.open - 100) / (GATE_T.openEnd - GATE_T.open)));
        const fade = 1 - clamp((t - GATE_T.open - 245) / 460);
        const grow = eOut(clamp((t - GATE_T.clash) / (GATE_T.gems - GATE_T.clash)));
        const Rr = R * grow * push;
        // วงเวทย์อักขระสองชั้น หมุนสวนกัน
        const circA = clamp((t - GATE_T.circle) / 300) * fade;
        if (circA > 0) {
          for (const [rk, dir, n] of [[1.42, 1, 16], [1.62, -1, 24]] as const) {
            const rr = Rr * rk;
            const rot = (dir * t) / 2400;
            ctx.globalAlpha = circA * 0.85;
            ctx.strokeStyle = '#b45309';
            haloC = '#dc2626';
            halo = SB(14);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(cx, cy, rr, 0, Math.PI * 2);
            hs();
            ctx.beginPath();
            ctx.arc(cx, cy, rr + 14, 0, Math.PI * 2);
            hs();
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 1.6;
            for (let i = 0; i < n; i++) {
              const ang = rot + (i / n) * Math.PI * 2;
              ctx.save();
              ctx.translate(cx + Math.cos(ang) * (rr + 7), cy + Math.sin(ang) * (rr + 7));
              ctx.rotate(ang + Math.PI / 2);
              const gph = glyphs[i % glyphs.length]!;
              ctx.beginPath();
              for (const [x1, y1, x2, y2] of gph) {
                ctx.moveTo(x1! * 10, y1! * 10);
                ctx.lineTo(x2! * 10, y2! * 10);
              }
              hs();
              ctx.restore();
            }
          }
          halo = 0;
          ctx.globalAlpha = 1;
        }
        const pts = hexPts(cx, cy, Rr);
        // แสงหลังบาน + ลำแสงพุ่งหมุน (เห็นตอนบานแยก)
        if (open > 0) {
          const lg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Rr * 1.1);
          lg.addColorStop(0, `rgba(255,255,255,${fade})`);
          lg.addColorStop(0.45, `rgba(253,230,138,${0.75 * fade})`);
          lg.addColorStop(1, 'rgba(220,38,38,0)');
          ctx.fillStyle = lg;
          path(pts);
          ctx.fill();
          for (let i = 0; i < 14; i++) {
            const a = (i / 14) * Math.PI * 2 + t / 900;
            const wdt = 0.05 + (i % 3) * 0.025;
            const L = Math.max(W, H) * 1.2 * open;
            ctx.globalAlpha = 0.35 * fade * open;
            const rg = ctx.createLinearGradient(cx, cy, cx + Math.cos(a) * L, cy + Math.sin(a) * L);
            rg.addColorStop(0, 'rgba(255,251,235,1)');
            rg.addColorStop(1, 'rgba(251,146,60,0)');
            ctx.fillStyle = rg;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx + Math.cos(a - wdt) * L, cy + Math.sin(a - wdt) * L);
            ctx.lineTo(cx + Math.cos(a + wdt) * L, cy + Math.sin(a + wdt) * L);
            ctx.closePath();
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
        // บานออบซิเดียน (วาดทับ)
        const doorA = clamp((t - GATE_T.clash - 150) / 300) * fade;
        if (doorA > 0) {
          ctx.globalCompositeOperation = 'source-over';
          // บานพับที่ขอบนอกของแต่ละบาน: บานหมุนเข้าด้านใน = หดความกว้างเข้าหาบานพับ + มืดลง (ดูหนักและมีมิติ)
          const hingeOff = Rr * Math.cos(Math.PI / 6);
          for (const sgn of [-1, 1]) {
            const half = sgn < 0 ? [pts[0]!, pts[5]!, pts[4]!, pts[3]!] : [pts[0]!, pts[1]!, pts[2]!, pts[3]!];
            ctx.save();
            ctx.globalAlpha = doorA;
            const hx = cx + sgn * hingeOff;
            ctx.translate(hx, cy);
            ctx.scale(Math.max(0.04, 1 - open * 0.96), 1 + open * 0.08);
            ctx.translate(-hx, -cy);
            path(half);
            const mg = ctx.createLinearGradient(cx + sgn * Rr, cy - Rr, cx, cy + Rr);
            mg.addColorStop(0, '#120e12');
            mg.addColorStop(0.5, '#2a2327');
            mg.addColorStop(1, '#0d0a0c');
            ctx.fillStyle = mg;
            ctx.fill();
            ctx.clip();
            // ผิวหินเก่า: รอยแตกลายงา (เส้นมืด + ขอบสว่างนิด) + จุดสึก
            ctx.lineWidth = 1.2;
            for (const c of stoneCracks) {
              ctx.strokeStyle = 'rgba(0,0,0,0.7)';
              ctx.beginPath();
              c.forEach((p, i) => (i ? ctx.lineTo(cx + p.x * Rr, cy + p.y * Rr) : ctx.moveTo(cx + p.x * Rr, cy + p.y * Rr)));
              ctx.stroke();
              ctx.strokeStyle = 'rgba(148,130,140,0.18)';
              ctx.beginPath();
              c.forEach((p, i) => (i ? ctx.lineTo(cx + p.x * Rr + 1, cy + p.y * Rr + 1) : ctx.moveTo(cx + p.x * Rr + 1, cy + p.y * Rr + 1)));
              ctx.stroke();
            }
            ctx.fillStyle = 'rgba(0,0,0,0.45)';
            for (const p of pits) {
              ctx.beginPath();
              ctx.arc(cx + p.x * Rr, cy + p.y * Rr, p.r * Rr, 0, Math.PI * 2);
              ctx.fill();
            }
            // ลายทอง (หม่น เก่า): หกเหลี่ยมซ้อน + เส้นรัศมี + ตราคอร์
            ctx.strokeStyle = 'rgba(161,98,7,0.5)';
            ctx.lineWidth = 1.6;
            for (const k of [0.8, 0.62]) {
              path(hexPts(cx, cy, Rr * k));
              ctx.stroke();
            }
            ctx.beginPath();
            for (let k = 0; k < 6; k++) {
              const p = hexPts(cx, cy, Rr * 0.8)[k]!;
              const q = hexPts(cx, cy, Rr * 0.34)[k]!;
              ctx.moveTo(p.x, p.y);
              ctx.lineTo(q.x, q.y);
            }
            ctx.stroke();
            // ตรงกลางไม่โล่ง (เจ้าของโปรเจกต์ 86.9.0): ดาวหกแฉกทองหมุนช้า + วงอักขระรอบตรา + เพชรประดับปลายเส้นรัศมี + ตราโซลคอร์จริง
            const spin = t / 5200;
            ctx.strokeStyle = 'rgba(251,191,36,0.75)';
            ctx.lineWidth = 2;
            for (const off of [0, 60]) {
              const tri = [0, 120, 240].map((d) => {
                const a = ((d + off - 90) * Math.PI) / 180 + spin;
                return { x: cx + Math.cos(a) * Rr * 0.58, y: cy + Math.sin(a) * Rr * 0.58 };
              });
              path(tri);
              ctx.stroke();
            }
            ctx.beginPath();
            ctx.arc(cx, cy, Rr * 0.58, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(217,119,6,0.5)';
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.fillStyle = '#f59e0b';
            for (let k = 0; k < 6; k++) {
              const q = hexPts(cx, cy, Rr * 0.8, 30)[k]!;
              const ds = Rr * 0.028;
              ctx.beginPath();
              ctx.moveTo(q.x, q.y - ds * 1.6);
              ctx.lineTo(q.x + ds, q.y);
              ctx.lineTo(q.x, q.y + ds * 1.6);
              ctx.lineTo(q.x - ds, q.y);
              ctx.closePath();
              ctx.fill();
            }
            // วงอักขระรอบตรา (หมุนสวน)
            const rr2 = Rr * 0.4;
            ctx.strokeStyle = 'rgba(251,191,36,0.9)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(cx, cy, rr2, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(cx, cy, rr2 - Rr * 0.07, 0, Math.PI * 2);
            ctx.stroke();
            for (let i = 0; i < 12; i++) {
              const a = -spin * 1.6 + (i / 12) * Math.PI * 2;
              ctx.save();
              ctx.translate(cx + Math.cos(a) * (rr2 - Rr * 0.035), cy + Math.sin(a) * (rr2 - Rr * 0.035));
              ctx.rotate(a + Math.PI / 2);
              ctx.beginPath();
              for (const [x1, y1, x2, y2] of glyphs[i % glyphs.length]!) {
                ctx.moveTo(x1! * Rr * 0.05, y1! * Rr * 0.05);
                ctx.lineTo(x2! * Rr * 0.05, y2! * Rr * 0.05);
              }
              ctx.stroke();
              ctx.restore();
            }
            // ตราโซลคอร์ (แสงแดงเต้นด้านหลัง)
            const beat = 1 + 0.08 * Math.sin(t / 160);
            const emb = ctx.createRadialGradient(cx, cy, 0, cx, cy, Rr * 0.3 * beat);
            emb.addColorStop(0, 'rgba(254,202,202,0.9)');
            emb.addColorStop(0.5, 'rgba(185,28,28,0.7)');
            emb.addColorStop(1, 'rgba(69,10,10,0)');
            ctx.fillStyle = emb;
            ctx.beginPath();
            ctx.arc(cx, cy, Rr * 0.3 * beat, 0, Math.PI * 2);
            ctx.fill();
            if (soulImg.complete && soulImg.naturalWidth > 0) {
              const ss = Rr * 0.4;
              ctx.drawImage(soulImg, cx - ss / 2, cy - ss / 2, ss, ss);
            }
            // รอยร้าวลาวา (ลามจากรอยต่อ)
            const cr = clamp((t - GATE_T.crack) / (GATE_T.shatter - GATE_T.crack));
            if (cr > 0) {
              ctx.globalCompositeOperation = 'lighter';
              ctx.strokeStyle = '#fb923c';
              haloC = '#f97316';
              halo = SB(12);
              ctx.lineWidth = 2.2;
              for (const c of cracks) {
                if (Math.sign(c.pts[1]!.x) !== sgn) continue;
                const n = Math.max(1, Math.round((c.pts.length - 1) * cr));
                ctx.beginPath();
                ctx.moveTo(cx + c.pts[0]!.x * Rr, cy + c.pts[0]!.y * Rr * 0.8);
                for (let i = 1; i <= n; i++) ctx.lineTo(cx + c.pts[i]!.x * Rr, cy + c.pts[i]!.y * Rr * 0.8);
                hs();
              }
              halo = 0;
              ctx.globalCompositeOperation = 'source-over';
            }
            if (open > 0) {
              ctx.fillStyle = `rgba(0,0,0,${0.7 * open})`;
              ctx.fillRect(cx - Rr * 1.2, cy - Rr * 1.2, Rr * 2.4, Rr * 2.4);
            }
            ctx.restore();
          }
          // กรอบหกเหลี่ยมทองสัมฤทธิ์ (หนา สองชั้น)
          ctx.globalAlpha = doorA;
          ctx.lineJoin = 'round';
          ctx.strokeStyle = '#3f1d0b';
          ctx.lineWidth = 16;
          path(pts);
          ctx.stroke();
          const fg = ctx.createLinearGradient(cx - Rr, cy - Rr, cx + Rr, cy + Rr);
          // ทองเก่าขึ้นสนิมเขียว (ไม่เงาใหม่)
          fg.addColorStop(0, '#d6b25e');
          fg.addColorStop(0.3, '#6b4f1d');
          fg.addColorStop(0.5, '#4d6b52');
          fg.addColorStop(0.72, '#a07a2c');
          fg.addColorStop(1, '#3f3215');
          ctx.strokeStyle = fg;
          ctx.lineWidth = 7;
          path(pts);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(214,178,94,0.45)';
          ctx.lineWidth = 1.5;
          path(hexPts(cx, cy, Rr * 0.92));
          ctx.stroke();
          // เขาแหลมโค้งออกที่มุมบนซ้าย/ขวาของกรอบ (ทองดำนูน)
          {
            const bronze = ctx.createLinearGradient(cx, cy - Rr * 1.2, cx, cy - Rr * 0.6);
            bronze.addColorStop(0, '#b08a3e');
            bronze.addColorStop(0.5, '#4a3517');
            bronze.addColorStop(1, '#1f160a');
            for (const k of [1, 5]) {
              const p = pts[k]!;
              const dx = p.x - cx;
              const dy = p.y - cy;
              const L = Math.hypot(dx, dy) || 1;
              const ux = dx / L;
              const uy = dy / L;
              ctx.beginPath();
              ctx.moveTo(p.x - uy * Rr * 0.05, p.y + ux * Rr * 0.05);
              ctx.quadraticCurveTo(p.x + ux * Rr * 0.3, p.y + uy * Rr * 0.3 - Rr * 0.05, p.x + ux * Rr * 0.32, p.y + uy * Rr * 0.12 - Rr * 0.28);
              ctx.quadraticCurveTo(p.x + ux * Rr * 0.12, p.y + uy * Rr * 0.12 - Rr * 0.05, p.x + uy * Rr * 0.05, p.y - ux * Rr * 0.05);
              ctx.closePath();
              ctx.fillStyle = bronze;
              ctx.fill();
              ctx.strokeStyle = 'rgba(214,178,94,0.6)';
              ctx.stroke();
            }
          }
          ctx.globalAlpha = 1;
          // โซ่ไขว้ตรึงบาน (ขาดตอน shatter)
          const chainA = clamp((t - GATE_T.chains) / 200);
          if (chainA > 0 && t < GATE_T.shatter) {
            chain(pts[5]!, pts[2]!, Rr * 0.09, chainA);
            chain(pts[1]!, pts[4]!, Rr * 0.09, chainA);
          }
          // ตราผนึกเวทย์ที่จุดไขว้ของโซ่ (แทนแม่กุญแจ · เจ้าของโปรเจกต์: กุญแจไม่เข้าธีม):
          // เหรียญเหล็กดำขอบทองหม่น + ดาวหกแฉกและอักขระเรืองแดงหมุนช้า · ร้าวเรืองแดงตอนพื้นสั่น · แตกก่อนโซ่ขาด 0.15 วิ
          const lockAt = GATE_T.shatter - 150;
          if (chainA > 0 && t < lockAt) {
            const sr = Rr * 0.17;
            const lc = clamp((t - GATE_T.crack) / (lockAt - GATE_T.crack));
            const spinS = t / 1800;
            ctx.globalAlpha = chainA;
            // แผ่นเหรียญเหล็ก
            const md = ctx.createRadialGradient(cx - sr * 0.3, cy - sr * 0.3, sr * 0.1, cx, cy, sr);
            md.addColorStop(0, '#3a3236');
            md.addColorStop(0.7, '#1a1416');
            md.addColorStop(1, '#0a0708');
            ctx.fillStyle = md;
            ctx.beginPath();
            ctx.arc(cx, cy, sr, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#8a6a2a';
            ctx.lineWidth = 3;
            ctx.stroke();
            ctx.strokeStyle = 'rgba(138,106,42,0.6)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(cx, cy, sr * 0.8, 0, Math.PI * 2);
            ctx.stroke();
            // ดาวหกแฉก + อักขระเรืองแดง (เต้นแรงขึ้นตอนใกล้แตก)
            ctx.globalCompositeOperation = 'lighter';
            const pulse = 0.65 + 0.35 * Math.sin(t / (lc > 0 ? 70 : 260));
            ctx.strokeStyle = `rgba(239,68,68,${(0.75 + 0.25 * lc) * pulse})`;
            haloC = '#dc2626';
            halo = SB(10);
            ctx.lineWidth = 1.8;
            for (const off of [0, 60]) {
              path([0, 120, 240].map((d) => {
                const a = ((d + off - 90) * Math.PI) / 180 + spinS;
                return { x: cx + Math.cos(a) * sr * 0.62, y: cy + Math.sin(a) * sr * 0.62 };
              }));
              hs();
            }
            ctx.beginPath();
            for (let i = 0; i < 8; i++) {
              const a = -spinS * 1.5 + (i / 8) * Math.PI * 2;
              const gx = cx + Math.cos(a) * sr * 0.9;
              const gy = cy + Math.sin(a) * sr * 0.9;
              for (const [x1, y1, x2, y2] of glyphs[i % glyphs.length]!) {
                ctx.moveTo(gx + x1! * sr * 0.16, gy + y1! * sr * 0.16);
                ctx.lineTo(gx + x2! * sr * 0.16, gy + y2! * sr * 0.16);
              }
            }
            hs();
            // รอยร้าวลาวาบนเหรียญ (ช่วงพื้นสั่น)
            if (lc > 0) {
              ctx.strokeStyle = `rgba(251,146,60,${0.5 + 0.5 * lc})`;
              ctx.lineWidth = 2;
              ctx.beginPath();
              for (let i = 0; i < 5; i++) {
                const a = (i / 5) * Math.PI * 2 + 0.4;
                ctx.moveTo(cx, cy);
                ctx.lineTo(cx + Math.cos(a) * sr * lc * 0.6 + Math.sin(i * 7) * sr * 0.08, cy + Math.sin(a) * sr * lc * 0.6);
                ctx.lineTo(cx + Math.cos(a + 0.2) * sr * lc, cy + Math.sin(a + 0.2) * sr * lc);
              }
              hs();
              glow(cx, cy, sr * (0.6 + lc), '#ea580c', lc * 0.6);
            }
            halo = 0;
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = 1;
          }
          if (!lockDone && t >= lockAt && t < GATE_T.open) {
            lockDone = true;
            kick(now, 10, 300);
            for (let i = 0; i < 18; i++) {
              const a = Math.random() * Math.PI * 2;
              const sp = 250 + Math.random() * 500;
              lockBits.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 200, life: 0, max: 0.9 + Math.random() * 0.4, r: Rr * (0.02 + Math.random() * 0.03), c: Math.random() < 0.6 ? '#2a2226' : '#b91c1c', rot: Math.random() * 6, vr: (Math.random() - 0.5) * 16 });
            }
          }
          if (!shatterDone && t >= GATE_T.shatter) {
            shatterDone = true;
            kick(now, 18, 450);
            for (const [p, q] of [[pts[5]!, pts[2]!], [pts[1]!, pts[4]!]] as const)
              for (let i = 0; i <= 14; i++) {
                const k = i / 14;
                const x = p.x + (q.x - p.x) * k;
                const y = p.y + (q.y - p.y) * k;
                const a = Math.atan2(y - cy, x - cx) + (Math.random() - 0.5) * 0.8;
                const sp = 300 + Math.random() * 600;
                chainBits.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 150, life: 0, max: 1 + Math.random() * 0.5, r: Rr * 0.05, c: '#cbd5e1', rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14 });
              }
          }
          // อัญมณี 6 สีที่มุม: เบ้าทอง → ติดไฟทีละเม็ด
          for (let k = 0; k < 6; k++) {
            const p = pts[k]!;
            const lit = clamp((t - GATE_T.gems - k * GATE_T.gemStep) / 120);
            ctx.globalAlpha = doorA;
            ctx.fillStyle = '#1c1917';
            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(p.x, p.y, Rr * 0.12, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.globalAlpha = 1;
            // แสงรอบเจ็มวาดก่อน แล้วภาพเจ็มทับด้านบน (ภาพเจ็มชัดเสมอ ไม่ถูกแสงกลบ)
            if (lit > 0) {
              ctx.globalCompositeOperation = 'lighter';
              glow(p.x, p.y, Rr * 0.22 * (1 + lit), GATE_COLORS[k]!, lit * doorA * 0.45, GATE_COLORS[k]!);
              ctx.globalCompositeOperation = 'source-over';
            }
            // ภาพเจ็มจริงในเบ้า: ก่อนติดไฟ = มืดจาง · ติดไฟ = สว่างเต็ม + เด้งขยายนิด
            const im = gemImgs[k]!;
            if (im.complete && im.naturalWidth > 0) {
              ctx.globalCompositeOperation = 'source-over';
              const gs = Rr * 0.2 * (1 + 0.25 * Math.sin(Math.PI * Math.min(1, lit)));
              const gh = gs * (im.naturalHeight / im.naturalWidth);
              ctx.globalAlpha = doorA * (0.35 + 0.65 * lit);
              ctx.drawImage(im, p.x - gs / 2, p.y - gh / 2, gs, gh);
              ctx.globalAlpha = 1;
            }
            if (lit > 0) {
              ctx.globalCompositeOperation = 'lighter';
              const fl = 1 - clamp((t - GATE_T.gems - k * GATE_T.gemStep - 100) / 350);
              if (fl > 0) {
                glow(p.x, p.y, Rr * 0.45 * fl, GATE_COLORS[k]!, fl * 0.8);
                ctx.globalAlpha = fl;
                ctx.strokeStyle = '#fff';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(p.x - Rr * 0.3 * fl, p.y);
                ctx.lineTo(p.x + Rr * 0.3 * fl, p.y);
                ctx.moveTo(p.x, p.y - Rr * 0.3 * fl);
                ctx.lineTo(p.x, p.y + Rr * 0.3 * fl);
                ctx.stroke();
                ctx.globalAlpha = 1;
              }
              ctx.globalCompositeOperation = 'source-over';
            }
          }
          ctx.globalCompositeOperation = 'lighter';
          // รอยต่อเรืองแสงลาวา (ก่อนเปิด)
          const seam = clamp((t - GATE_T.seam) / 250) * (1 - open);
          if (seam > 0) {
            const sg = ctx.createLinearGradient(cx, cy - Rr, cx, cy + Rr);
            sg.addColorStop(0, 'rgba(251,146,60,0)');
            sg.addColorStop(0.5, `rgba(255,237,213,${seam})`);
            sg.addColorStop(1, 'rgba(251,146,60,0)');
            ctx.fillStyle = sg;
            ctx.fillRect(cx - 3 - 12 * seam, cy - Rr, 6 + 24 * seam, Rr * 2);
          }
        }
      }
      // ควันดำพวยจากรอยร้าวลาวา (รอยร้าวลาม → ประตูเปิด) · จางไปพร้อมฉากมืด
      if (t >= GATE_T.crack && t < GATE_T.open && Math.random() < (lite ? 0.3 : 0.7)) {
        const c = cracks[Math.floor(Math.random() * cracks.length)]!;
        const p = c.pts[Math.floor(Math.random() * c.pts.length)]!;
        const R0 = Math.min(W, H) * 0.3;
        smoke.push({ x: cx + p.x * R0, y: cy + p.y * R0 * 0.8, vx: (Math.random() - 0.5) * 20, vy: -(25 + Math.random() * 45), r: 8 + Math.random() * 10, life: 0, max: 1.4 + Math.random() * 0.8 });
      }
      smoke = smoke.filter((m) => (m.life += dt) < m.max);
      ctx.globalCompositeOperation = 'source-over';
      for (const m of smoke) {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        m.r += 22 * dt;
        const a = Math.sin(Math.PI * (m.life / m.max)) * 0.45 * (1 - clamp((t - GATE_T.open) / 500));
        glow(m.x, m.y, m.r, 'rgba(8,5,7,0.8)', a, 'rgba(8,5,7,1)');
      }
      // เศษกุญแจ
      lockBits = lockBits.filter((c) => (c.life += dt) < c.max);
      for (const c of lockBits) {
        c.vy += 1100 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.rot! += c.vr! * dt;
        ctx.save();
        ctx.globalAlpha = 1 - c.life / c.max;
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot!);
        ctx.fillStyle = c.c;
        ctx.fillRect(-c.r, -c.r * 0.6, c.r * 2, c.r * 1.2);
        ctx.restore();
      }
      // เศษโซ่
      chainBits = chainBits.filter((c) => (c.life += dt) < c.max);
      ctx.globalCompositeOperation = 'source-over';
      for (const c of chainBits) {
        c.vy += 1100 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.rot! += c.vr! * dt;
        ctx.save();
        ctx.globalAlpha = 1 - c.life / c.max;
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot!);
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = c.r * 0.3;
        ctx.beginPath();
        ctx.ellipse(0, 0, c.r, c.r * 0.42, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.globalCompositeOperation = 'lighter';
      // 5) เปลวทองวาดเส้นสนาม: ไล่จากกลางออกไป แต่ละช่องลากขอบรอบตัว แล้วจาง
      if (t >= GATE_T.lines && t < GATE_T.kaiho + 500) {
        const gone = 1 - clamp((t - GATE_T.kaiho + 200) / 600);
        for (const g of segs) {
          const st = GATE_T.lines + (g.d / maxD) * 825;
          const u = eOut(clamp((t - st) / 715));
          if (u <= 0) continue;
          const corners = [...g.pts, g.pts[0]!];
          let per = 0;
          for (let i = 0; i < 4; i++) per += Math.hypot(corners[i + 1]!.x - corners[i]!.x, corners[i + 1]!.y - corners[i]!.y);
          let left = per * u;
          let head = corners[0]!;
          const drawn: { a: { x: number; y: number }; b: { x: number; y: number } }[] = [];
          ctx.beginPath();
          ctx.moveTo(head.x, head.y);
          for (let i = 0; i < 4 && left > 0; i++) {
            const a = corners[i]!;
            const b = corners[i + 1]!;
            const sl = Math.hypot(b.x - a.x, b.y - a.y);
            const k = Math.min(1, left / sl);
            head = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
            ctx.lineTo(head.x, head.y);
            drawn.push({ a, b: head });
            left -= sl;
          }
          ctx.globalAlpha = gone * 0.85;
          ctx.strokeStyle = '#ea580c';
          haloC = '#dc2626';
          halo = SB(18);
          ctx.lineWidth = 5;
          hs();
          ctx.strokeStyle = '#fde68a';
          halo = SB(6);
          ctx.lineWidth = 1.6;
          hs();
          halo = 0;
          // เปลวเล็ก ๆ ลุกตามเส้นที่วาดแล้ว
          if (gone > 0.3 && flames.length < (lite ? 140 : 420))
            for (let n = 0; n < 2; n++) {
              const sgm = drawn[Math.floor(Math.random() * drawn.length)];
              if (!sgm) break;
              const k = Math.random();
              flames.push({ x: sgm.a.x + (sgm.b.x - sgm.a.x) * k, y: sgm.a.y + (sgm.b.y - sgm.a.y) * k, vy: -(30 + Math.random() * 60), life: 0, max: 0.35 + Math.random() * 0.4, r: 3 + Math.random() * 4 });
            }
          if (u < 1) glow(head.x, head.y, 18, '#f97316', gone);
        }
        ctx.globalAlpha = 1;
      }
      flames = flames.filter((fl) => (fl.life += dt) < fl.max);
      for (const fl of flames) {
        fl.y += fl.vy * dt;
        fl.x += Math.sin((fl.life + fl.r) * 18) * 14 * dt;
        const k = fl.life / fl.max;
        glow(fl.x, fl.y, fl.r * (1.6 - k), k < 0.4 ? '#fbbf24' : '#ea580c', (1 - k) * 0.9, 'rgba(255,247,237,1)');
      }
      // 6) KAIHO!!: เศษผลึก 6 สี + ประกายไฟ กระจายจากกลาง (นับจากตอนป้ายทุบลง)
      const ka = kaihoAt.current;
      if (ka !== null) {
        const kt = now - ka;
        if (!shardsDone && kt >= KAIHO_HIT) {
          shardsDone = true;
          kick(now, 12, 380);
          // ประกายไฟ + เศษถ่านโทนทอง/ส้ม/แดงเลือด (เจ้าของโปรเจกต์: เศษเพชรหลายสีดูเหมือนกระดาษโปรยงานปาร์ตี้)
          const SPARK = ['#fde68a', '#fbbf24', '#f97316', '#dc2626'];
          shards = Array.from({ length: lite ? 50 : 120 }, (_, i) => {
            const ang = Math.random() * Math.PI * 2;
            const sp = 420 + Math.random() * 900;
            const ash = i % 5 === 0;
            return { x: cx, y: cy, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 120, life: 0, max: ash ? 1.6 : 0.7 + Math.random() * 0.6, r: ash ? 2 + Math.random() * 3 : 1.2 + Math.random() * 1.8, c: ash ? '#1a1214' : SPARK[i % SPARK.length]! };
          });
        }
        shards = shards.filter((s) => (s.life += dt) < s.max);
        for (const s of shards) {
          const ash = s.c === '#1a1214';
          s.vy += (ash ? 200 : 700) * dt;
          s.vx *= 1 - (ash ? 2.2 : 1.4) * dt;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          const k = 1 - s.life / s.max;
          if (ash) {
            // เศษถ่านลอยร่วงช้า ๆ
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = k * 0.8;
            ctx.fillStyle = s.c;
            ctx.fillRect(s.x - s.r, s.y - s.r * 0.6, s.r * 2, s.r * 1.2);
            ctx.globalCompositeOperation = 'lighter';
            continue;
          }
          // ประกายไฟ = เส้นสั้นตามทิศที่พุ่ง (หางยาวตามความเร็ว)
          const len = Math.min(40, Math.hypot(s.vx, s.vy) * 0.03);
          const ang = Math.atan2(s.vy, s.vx);
          ctx.globalAlpha = k;
          ctx.strokeStyle = s.c;
          ctx.lineWidth = s.r;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(s.x - Math.cos(ang) * len, s.y - Math.sin(ang) * len);
          ctx.stroke();
          glow(s.x, s.y, s.r * 4, s.c, k * 0.7, 'rgba(255,247,237,1)');
        }
        ctx.globalAlpha = 1;
      }
      ctx.globalCompositeOperation = 'source-over';
      if (veil > 0 && bakedW) {
        ctx.globalAlpha = veil;
        ctx.drawImage(vigCv, 0, 0, W, H);
        ctx.globalAlpha = 1;
      }
      if (fadeIn < 1) {
        ctx.fillStyle = `rgba(0,0,0,${1 - fadeIn})`;
        ctx.fillRect(-50, -50, W + 100, H + 100);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div className="pointer-events-none absolute inset-0">
      <canvas ref={ref} className="absolute inset-0 h-full w-full" />
      {/* GATE OPEN (ทองบนแดงเลือด) บนรอยต่อบาน · บานแยก = คำแยกออกตามบาน */}
      <div ref={textRef} className="absolute inset-0">
        <div className="absolute inset-x-0 flex items-center justify-center" style={{ top: '46%', transform: 'translateY(-50%)' }}>
          <div
            className="relative flex items-center text-[6.5rem] leading-none font-black tracking-[0.12em]"
            style={{ fontFamily: 'Georgia, "Times New Roman", serif', color: '#fde68a', textShadow: '0 0 26px rgba(220,38,38,0.95), 0 0 60px rgba(127,29,29,0.9), 0 3px 0 #78350f, 0 6px 0 #451a03', opacity: 0, animation: `gate-word-in 0.45s ${GATE_T.seam + 50}ms cubic-bezier(.2,1.2,.4,1) forwards` }}
          >
            <span style={{ animation: `gate-word-l 0.6s ${GATE_T.open}ms cubic-bezier(.5,0,.8,.5) forwards` }}>GATE</span>
            <span className="w-[0.45em]" />
            <span style={{ animation: `gate-word-r 0.6s ${GATE_T.open}ms cubic-bezier(.5,0,.8,.5) forwards` }}>OPEN</span>
          </div>
        </div>
      </div>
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
  /** น้ำวนยุบ + จอมืดลง ก่อนเข้าฉากประตู */
  const [collapse, setCollapse] = useState(false);
  const chosen = pregame?.chosen ?? null;

  // ซ่อนกระดานไว้ตลอดฉากเปิด แล้วค่อยประกอบตอนช่วง setup (ออกจากฉาก = แสดงกระดานปกติ)
  useEffect(() => {
    setBoardSetup('pre');
    return () => setBoardSetup(null);
  }, []);
  useEffect(() => {
    if (phase === 'kaiho') setBoardSetup('run');
  }, [phase]);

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
      // ประตูผนึก: โซลคอร์พุ่งชน → อัญมณี 6 สีติดไฟทีละเม็ด (เสียงคอร์) → GATE OPEN → โซ่ขาด → บานแยก (สนามประกอบตัว) → เปลวทองวาดเส้นสนาม → KAIHO!!
      setTimeout(() => (setCollapse(true), sfx('swish')), AFTER.collapse),
      setTimeout(() => (setPhase('gate'), sfx('gateDrone')), AFTER.gate),
      // โซลคอร์สองฝั่งชนกันกลางจอ: เสียงพลังงานปะทะ (เดิม impact = การ์ดกระแทกโต๊ะ ไม่เข้ากับภาพ · เจ้าของโปรเจกต์ 2026-12-16)
      // sfxHit: ไฟล์ที่มีเสียงพุ่งเข้ามานำหน้า เริ่มเล่นก่อนให้จุดชน (SFX_HIT_AT) ตรง GATE_T.clash
      setTimeout(() => sfxHit('soulClash', GATE_T.clash), AFTER.gate),
      ...Array.from({ length: 6 }, (_, k) => setTimeout(() => sfx('core'), AFTER.gate + GATE_T.gems + k * GATE_T.gemStep + 60)),
      setTimeout(() => sfx('gateGrind'), AFTER.gate + GATE_T.crack),
      setTimeout(() => sfx('chainBreak'), AFTER.gate + GATE_T.shatter - 150),
      setTimeout(() => (sfx('shatter'), sfx('chainBreak')), AFTER.gate + GATE_T.shatter),
      setTimeout(() => sfx('duelStart'), AFTER.gate + GATE_T.seam),
      setTimeout(() => (setBoardSetup('run'), sfx('whoosh'), sfx('gateOpen')), AFTER.gate + GATE_T.open),
      setTimeout(() => sfx('place'), AFTER.gate + GATE_T.lines + 300),
      // kaiho.wav ดังสุดที่ ~0.16 วิของไฟล์ = ตรงจังหวะทุบ (KAIHO_HIT) พอดี จึงเริ่มเล่นพร้อมป้าย
      setTimeout(() => (setPhase('kaiho'), sfx('kaiho')), AFTER.gate + GATE_T.kaiho),
      setTimeout(onDone, AFTER.gate + GATE_T.end),
    ];
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [afterChoose]);

  const stage = phase === 'vs' || phase === 'coin' || phase === 'result' || phase === 'choose' || phase === 'final';
  const tone = fx.heads ? '#facc15' : '#cbd5e1';
  const winner = pregame?.winner ?? 'p1';
  // ผู้ชม: บอกชื่อผู้เล่นจากห้อง (ไม่พูดกับ "คุณ")
  const spec = !!online?.spectator;
  // เกมแรงก์ (รอบแรก): เหรียญขั้นของทั้งสองฝ่ายที่มุมบน
  const rankedSeason = online?.setup?.round === 1 ? online.setup.ranked?.season : undefined;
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
      {phase !== 'gate' && phase !== 'kaiho' && <IntroBackdrop />}
      {/* ธีมเทศกาล: หิมะตกในฉากเปิด (components/SeasonFx.tsx) */}
      <SnowLayer z={6} density={0.8} />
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
                {fx.left.mate && <Figure side="left" mate avatar={fx.left.mate.avatar} pose={leaving} />}
                {fx.right.mate && <Figure side="right" mate avatar={fx.right.mate.avatar} pose={leaving} />}
                <Figure side="left" avatar={fx.left.avatar} pose={leaving} />
                <Figure side="right" avatar={fx.right.avatar} pose={leaving} />
              </>
            )}
            {stage && (
              <Vortex grow={collapse}>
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
          <CornerBadge side="left" level={fx.left.level} leaving={leaving} rankUid={fx.left.uid} season={rankedSeason} />
          <CornerBadge side="right" level={fx.right.level} leaving={leaving} rankUid={fx.right.uid} season={rankedSeason} />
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

      {/* เชื่อมเข้าฉากประตู: จอค่อย ๆ มืดลงทับฉากเลือก (ฉากประตูเริ่มจากมืดแล้วค่อยสว่าง) */}
      {collapse && phase === 'final' && <div className="pointer-events-none absolute inset-0 z-[15] bg-black" style={{ animation: 'fx-fade-in 0.3s ease-in 0.35s both' }} />}

      {connecting && <ConnectingTag className="absolute right-8 bottom-6 z-20" />}

      {(phase === 'gate' || phase === 'kaiho') && <GateSequence kaiho={phase === 'kaiho'} mates={{ left: !!fx.left.mate, right: !!fx.right.mate }} />}

      {/* KAIHO!!: ตัวอักษรใหญ่ทุบลงจอ + แสงวาบ + จอสั่น (ตามตั้งค่า กราฟิก → จอสั่น / แสงวาบ) */}
      {phase === 'kaiho' && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/45" style={{ animation: `intro-fade-out ${GATE_T.end - GATE_T.kaiho}ms ease-in both` }}>
          <div className="absolute inset-0 bg-white" style={{ opacity: 0, animation: `intro-kaiho-flash 0.5s ${KAIHO_HIT}ms ease-out both`, ['--flash' as string]: flashScale() }} />
          <div style={{ animation: `intro-kaiho-shake 0.42s ${KAIHO_HIT}ms linear both`, ['--shake' as string]: shakeScale() }}>
            <div className="relative text-[11rem] leading-none font-black tracking-tight italic select-none" style={{ animation: 'intro-kaiho 0.46s cubic-bezier(.55,0,.3,1) both' }}>
              <span className="absolute inset-0 text-amber-300/70" style={{ transform: 'translate(-9px, 3px)', animation: 'intro-rgb 0.9s ease-out both' }}>
                KAIHO!!
              </span>
              <span className="absolute inset-0 text-red-600/70" style={{ transform: 'translate(9px, -3px)', animation: 'intro-rgb 0.9s ease-out both reverse' }}>
                KAIHO!!
              </span>
              <span className="relative text-amber-50" style={{ WebkitTextStroke: '2px rgba(254,243,199,0.95)', textShadow: '0 0 40px rgba(220,38,38,0.85), 0 0 80px rgba(127,29,29,0.8)' }}>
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

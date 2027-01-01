/**
 * BS30 Advent (煌臨) · แบบตามวิดีโออ้างอิงของเจ้าของโปรเจกต์ (86.7.6)
 *  - AdventFx: ฉาก Advent 3 ช่วง (เวลาใน store: ADVENT_CALL_MS / fx.mid / ADVENT_LAND_MS · keyframes `adv-a-*` / `adv-b-*` / `adv-l-*` ใน index.css)
 *      a  ป้ายเลือกรอบร่างต้นขยายออก · ร่างต้นกลายเป็นแผ่นแสงขาวทอง → ลำแสงแคบพุ่งขึ้นจนสุดขอบจอ (เอียงเข้าหากลางจอเล็กน้อย)
 *      b  ตัดมาที่การ์ด Advent กลางจอ: จอวาบ การ์ดขาวจ้าแล้วสีค่อยกลับ + ริบบิ้นแสงวงรีใหญ่หมุนผ่าน + ละอองทอง → ค้างนิ่ง
 *         X-Rare ขึ้นไปที่เล่น Cut-in = Cut-in เล่นแทนช่วงนี้ (fx summon ใน store)
 *      l  ซูมเข้ากล้อง → เอียงโฉบลง → ลอยเหนือร่างต้น (มีเงาที่พื้น) → วางลง: การ์ดวาบขาว + แสงทองจากช่อง · ร่างต้นหายไปตอนวาง
 *    ตลอดฉาก การ์ดเดิม (ร่างต้น) แสดงทับช่องเป้า (เสื่อมสภาพ = นอน 90° ตามบนสนาม) จนการ์ดใหม่วางลง
 *  - AdventDetachFx: ถอดการ์ดข้างใต้ (ทิ้งการ์ด Advent ต้นทาง) = การ์ดบนสนามวาบ → การ์ดต้นทางเลื่อนออกจากใต้การ์ด → บินลงแทรช (หางแสงทอง · วงแสงรอบการ์ด) → แทรชวนแสงฟ้า
 *  - AdventPickBar: ยกเลิกการเลือกร่างต้นเองเมื่อจังหวะเปลี่ยน (คำแนะนำ + ปุ่มยกเลิก = แถบกลาง PromptBar)
 */
import { setTimeout } from '../fxClock';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { cardName } from '../i18n/cards';
import { createPortal } from 'react-dom';
import { portalRoot } from '../portal';
import { adventUsable, adventTargets } from '@bs/engine';
import { ADVENT_CALL_MS, ADVENT_DETACH_MS, ADVENT_LAND_MS, db, layoutRect, useGame, viewPlayer, type Fx } from '../store';
import { CardFace } from './CardFace';
import { sfx } from '../sfx';
import { flashScale, shakeScale, shakeTarget } from '../gfx';

/** จังหวะวางลง (สัดส่วนของช่วง l) */
const SLAM = 0.8;
const RAINBOW = ['#f87171', '#fbbf24', '#a3e635', '#22d3ee', '#818cf8', '#e879f9'];

type Geo = { cx: number; cy: number; w: number; h: number; lying: boolean; vw: number; vh: number };

/** การ์ดใหญ่กลางจอ + ระยะไปถึงร่างต้น (ใช้ทั้งตอนวาดและท่าบิน) */
function centerLayout(geo: Geo, upside: boolean) {
  const BW = Math.round(Math.min(300, geo.vh * 0.6 * (geo.w / geo.h)));
  const BH = Math.round(BW * (geo.h / geo.w));
  const mx = geo.vw / 2;
  const my = geo.vh / 2 - 20;
  return { BW, BH, mx, my, tx: geo.cx - mx, ty: geo.cy - my, ts: geo.w / BW, rot: (geo.lying ? 90 : 0) + (upside ? 180 : 0), hover: Math.round(geo.h * 0.45) };
}

/** ท่าบินใช้ Web Animations API (ค่าเป็น px) ให้การ์ดจอทำแทน */
const LAYER: CSSProperties = { willChange: 'transform, opacity' };

// ---- ท่าบินแบบเป็นธรรมชาติ: สุ่มจุดตามเส้นโค้ง (bezier) แล้วส่งให้ Web Animations API เป็น keyframe ถี่ ๆ (ระหว่างจุด = linear)
type Pt = { x: number; y: number };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const bez = (p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt => {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
};
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const outC = (t: number) => 1 - Math.pow(1 - t, 3);
const inC = (t: number) => t * t * t;
/** ท่าการ์ด: ตำแหน่ง · หมุนระนาบ · เอียง 3 มิติ · ขนาด */
type Pose = { x: number; y: number; r: number; rx: number; ry: number; s: number };
const poseTf = (p: Pose, k = 1) => `perspective(1400px) translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) rotate(${p.r.toFixed(2)}deg) rotateX(${p.rx.toFixed(2)}deg) rotateY(${p.ry.toFixed(2)}deg) scale(${(p.s / k).toFixed(4)})`;
/** สุ่มจุด n ช่วงระหว่าง offset a → b ด้วยฟังก์ชันท่า (u = 0..1 ในช่วงนั้น) */
function sample(out: Keyframe[], a: number, b: number, n: number, pose: (u: number) => Pose, k = 1, from = 1) {
  for (let i = from; i <= n; i++) out.push({ offset: lerp(a, b, i / n), transform: poseTf(pose(i / n), k) });
}

function viewport() {
  const root = portalRoot();
  return { vw: root.clientWidth || window.innerWidth, vh: root.clientHeight || window.innerHeight };
}

function shake(amount: number, ms: number) {
  const k = shakeScale() * amount;
  const el = shakeTarget();
  if (k > 0 && el)
    el.animate(
      [[0, 0], [-8, 5], [6, -4], [-3, 2], [0, 0]].map(([x, y]) => ({ transform: `translate(${x! * k}px,${y! * k}px)` })),
      { duration: ms, easing: 'ease-out' },
    );
}

export function AdventFx({ fx, onDone }: { fx: Extract<Fx, { kind: 'advent' }>; onDone: () => void }) {
  const [geo, setGeo] = useState<Geo | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  // ช่วง l: ซูมเข้ากล้อง → เอียงโฉบลง (เร่ง) → ลอยเหนือร่างต้น (ชะลอ) → ทิ้งตัววางลง (เร่ง) · ความเร็วต่อเนื่องทุกรอยต่อ
  useEffect(() => {
    const el = cardRef.current;
    if (!geo || !el) return;
    const c = centerLayout(geo, fx.owner !== viewPlayer(useGame.getState()));
    // ช่วง b จบที่ scale 1.06 (กล่องในของการ์ด) → กล่องนอกหารออก ให้ขนาดรวมต่อเนื่อง
    const k = fx.cut ? 1 : 1.06;
    // 0–0.1 ง้างตัว (ถอยขึ้นเล็กน้อย + ขยาย) → 0.1–0.58 บินโค้งลงมา (เอียง 3 มิติกลางทาง) → 0.58–0.7 ลอยค้างเหนือร่างต้น (ยกตัวนิด) → 0.7–0.8 ทิ้งตัวลง → 0.8–1 ยุบแล้วเด้งเข้าที่
    const hover: Pt = { x: c.tx, y: c.ty - c.hover };
    const len = Math.hypot(hover.x, hover.y) || 1;
    let n: Pt = { x: -hover.y / len, y: hover.x / len };
    if (n.y < 0) n = { x: -n.x, y: -n.y }; // โค้งลงทางล่างจอ (แบบคลิปอ้างอิง)
    const arc = Math.min(220, len * 0.35 + 70);
    const p0: Pt = { x: -hover.x * 0.05, y: -hover.y * 0.05 - 14 };
    const p1: Pt = { x: hover.x * 0.2 + n.x * arc, y: hover.y * 0.2 + n.y * arc };
    const p2: Pt = { x: hover.x * 0.78 + n.x * arc * 0.5, y: hover.y * 0.78 + n.y * arc * 0.5 };
    const side = hover.x >= 0 ? 1 : -1;
    const rHover = c.rot + 6 * side;
    const sHover = c.ts * 1.3;
    const start: Pose = { x: 0, y: 0, r: 0, rx: 0, ry: 0, s: k };
    const wind: Pose = { x: p0.x, y: p0.y, r: -3 * side, rx: 4, ry: 0, s: k * 1.1 };
    const lift: Pose = { x: hover.x, y: hover.y - c.hover * 0.12, r: rHover - 2 * side, rx: 0, ry: 0, s: sHover * 1.03 };
    const land: Pose = { x: c.tx, y: c.ty, r: c.rot, rx: 0, ry: 0, s: c.ts };
    const frames: Keyframe[] = [{ offset: 0, opacity: 1, transform: poseTf(start, k) }];
    sample(frames, 0, 0.1, 4, (u) => {
      const e = inOut(u);
      return { x: lerp(0, wind.x, e), y: lerp(0, wind.y, e), r: lerp(0, wind.r, e), rx: lerp(0, wind.rx, e), ry: 0, s: lerp(k, wind.s, e) };
    }, k);
    sample(frames, 0.1, 0.58, 18, (u) => {
      const e = inOut(u);
      const p = bez(p0, p1, p2, hover, e);
      const w = Math.sin(Math.PI * e);
      return { x: p.x, y: p.y, r: lerp(wind.r, rHover, e) - 24 * side * w, rx: lerp(wind.rx, 0, e) - 14 * w, ry: 22 * side * w, s: lerp(wind.s, sHover, outC(e)) };
    }, k);
    sample(frames, 0.58, 0.7, 4, (u) => {
      const e = inOut(u);
      return { x: hover.x, y: lerp(hover.y, lift.y, e), r: lerp(rHover, lift.r, e), rx: 0, ry: 0, s: lerp(sHover, lift.s, e) };
    }, k);
    sample(frames, 0.7, SLAM, 5, (u) => {
      const e = inC(u);
      return { x: lerp(lift.x, land.x, e), y: lerp(lift.y, land.y, e), r: lerp(lift.r, land.r, e), rx: 0, ry: 0, s: lerp(lift.s, land.s, e) };
    }, k);
    // ยุบ → เด้ง → เข้าที่
    frames.push({ offset: 0.85, transform: poseTf({ ...land, s: c.ts * 0.965 }, k) });
    frames.push({ offset: 0.91, transform: poseTf({ ...land, s: c.ts * 1.02 }, k) });
    frames.push({ offset: 0.96, transform: poseTf({ ...land, s: c.ts * 0.996 }, k) });
    frames.push({ offset: 1, opacity: 1, transform: poseTf(land, k) });
    const a = el.animate(frames, { duration: ADVENT_LAND_MS, delay: Math.max(0, fx.delay) + ADVENT_CALL_MS + fx.mid, fill: 'forwards' });
    return () => a.cancel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo]);
  useEffect(() => {
    const D = Math.max(0, fx.delay);
    const go = () => {
      const r = layoutRect(document.querySelector(`[data-field-card="${fx.cardId}"] [data-card-face]`));
      if (!r) {
        onDone();
        return;
      }
      // layoutRect = ขนาดการ์ดตั้งตรง (ไม่นับการหมุน) · นอน = ดูจากสถานะเสื่อมสภาพของการ์ด
      const lying = useGame.getState().state.cards[fx.cardId]?.state === 'exhausted';
      setGeo({ cx: r.x + r.w / 2, cy: r.y + r.h / 2, w: r.w, h: r.h, lying, ...viewport() });
    };
    const landAt = D + ADVENT_CALL_MS + fx.mid;
    const timers = [
      setTimeout(go, 0),
      setTimeout(() => sfx('magic'), D),
      setTimeout(() => sfx('whoosh'), D + ADVENT_CALL_MS * 0.36),
      ...(fx.cut ? [] : [setTimeout(() => sfx('activate'), D + ADVENT_CALL_MS)]),
      setTimeout(() => sfx('swish'), landAt + ADVENT_LAND_MS * 0.08),
      setTimeout(() => sfx('whoosh'), landAt + ADVENT_LAND_MS * 0.66),
      setTimeout(() => {
        // ลงสนาม = เสียงเดียวกับอัญเชิญการ์ดจากมือ (place · การ์ดหนัก = bigdamage ด้วย)
        if (fx.xrare) sfx('bigdamage');
        sfx('place');
        shake(0.6, 280);
      }, landAt + ADVENT_LAND_MS * SLAM),
      setTimeout(onDone, landAt + ADVENT_LAND_MS),
    ];
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!geo) return null;
  const upside = fx.owner !== viewPlayer(useGame.getState());
  const D = Math.max(0, fx.delay);
  const A = ADVENT_CALL_MS;
  const M = fx.mid;
  const L = ADVENT_LAND_MS;
  const tB = D + A;
  const tL = D + A + M;
  const slamAt = tL + L * SLAM;
  const x = !!fx.xrare;
  const def = db.get(fx.cardNo);
  /** หมุนหน้าการ์ดให้ตรงกับบนสนาม (เสื่อมสภาพ = นอน · ฝั่งคู่แข่ง = กลับหัว) */
  const fieldRot = `${geo.lying ? 'rotate(90deg)' : ''} ${upside ? 'rotate(180deg)' : ''}`.trim() || 'none';
  /** ขนาดที่เห็นบนสนาม (นอน = กว้าง/สูงสลับกัน) */
  const seenW = geo.lying ? geo.h : geo.w;
  const seenH = geo.lying ? geo.w : geo.h;
  const flash = 0.75 * flashScale();
  /** การ์ดใหญ่กลางจอ */
  const { BW, BH, mx, my } = centerLayout(geo, upside);
  /** กล่องขนาดการ์ดตั้งตรง วางกึ่งกลางที่เป้า */
  const box = (extra: CSSProperties = {}): CSSProperties => ({ position: 'absolute', left: geo.cx - geo.w / 2, top: geo.cy - geo.h / 2, width: geo.w, height: geo.h, ...extra });
  /** กล่องขนาดที่เห็นบนสนาม (นอน = กว้าง) */
  const seen = (pad: number, extra: CSSProperties = {}): CSSProperties => ({ position: 'absolute', left: geo.cx - seenW / 2 - pad, top: geo.cy - seenH / 2 - pad, width: seenW + pad * 2, height: seenH + pad * 2, ...extra });
  // ลำแสงพุ่งขึ้น: เอียงเข้าหากลางจอเล็กน้อย ยาวจนพ้นขอบบน
  const top = geo.cy - seenH * 0.35;
  const tilt = 0;
  const beamLen = top + 80;
  const gold = 'rgba(253,224,71,0.95)';
  const beamBg = x
    ? `linear-gradient(to top, #fff, ${RAINBOW.map((c, i) => `${c} ${12 + i * 15}%`).join(', ')})`
    : 'linear-gradient(to top, #fff, rgba(254,240,138,0.98) 25%, rgba(253,224,71,0.9) 70%, rgba(255,251,235,0.95))';
  const motes = Array.from({ length: 34 }, (_, i) => {
    const a = (i * 137.5 * Math.PI) / 180;
    const d = 0.35 + ((i * 37) % 100) / 160;
    return {
      x: Math.cos(a) * geo.vw * 0.5 * d,
      y: Math.sin(a) * geo.vh * 0.5 * d,
      drift: ((i * 29) % 60) - 30,
      delay: (i * 53) % 420,
      size: 3 + (i % 4),
      color: x ? RAINBOW[i % RAINBOW.length]! : i % 3 ? '#fde68a' : '#fffbeb',
    };
  });
  const ribbon = Math.round(geo.vw * 1.15);
  const swirls = [
    { tilt: -16, r0: 0, k: 0.3 },
    { tilt: 22, r0: 140, k: 0.24 },
    { tilt: 74, r0: 260, k: 0.2 },
  ];
  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[46] overflow-hidden">
      {/* จอมืดลงเล็กน้อยตั้งแต่ต้น (เน้นที่ร่างต้น) · จางออกตอนการ์ดลง */}
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(circle at ${geo.cx}px ${geo.cy}px, rgba(0,0,0,0) 0, rgba(0,0,0,0.5) 460px)`,
          opacity: 0,
          animation: `adv-dim-in ${Math.round(A * 0.3)}ms ease-out ${D}ms both, adv-dim-out ${Math.round(L * 0.3)}ms ease-in ${slamAt}ms forwards`,
        }}
      />

      {/* ---------------- a: แสงโพยพุ่งจากร่างต้น → พุ่งขึ้นสุดขอบจอ ---------------- */}
      {/* ออร่ารอบร่างต้น */}
      <div
        className="absolute rounded-full"
        style={{ left: geo.cx - geo.h, top: geo.cy - geo.h, width: geo.h * 2, height: geo.h * 2, background: 'radial-gradient(circle, rgba(255,251,235,0.9) 0, rgba(253,224,71,0.5) 30%, rgba(251,191,36,0) 62%)', opacity: 0, animation: `adv-a-aura ${A}ms ease-out ${D}ms both` }}
      />
      {/* ลำแสงจากร่างต้นพุ่งขึ้นจนพ้นขอบบน (แกนแคบ + หมอกแสงกว้าง) */}
      <div className="absolute h-0 w-0" style={{ left: geo.cx, top, transform: `rotate(${tilt}deg)` }}>
        <div className="absolute bottom-0 rounded-full" style={{ left: -seenW * 0.75, width: seenW * 1.5, height: beamLen, background: 'linear-gradient(to top, rgba(255,251,235,0.7), rgba(253,224,71,0.35) 40%, rgba(253,224,71,0))', filter: 'blur(10px)', transformOrigin: '50% 100%', ...LAYER, opacity: 0, animation: `adv-a-haze ${A}ms ease-out ${D}ms both` }} />
        <div className="absolute bottom-0 rounded-[40%]" style={{ left: -seenW * 0.36, width: seenW * 0.72, height: beamLen, background: beamBg, boxShadow: `0 0 34px 14px ${x ? 'rgba(196,181,253,0.65)' : 'rgba(253,224,71,0.7)'}`, filter: 'blur(5px)', transformOrigin: '50% 100%', ...LAYER, opacity: 0, animation: `adv-a-beam ${A}ms cubic-bezier(.3,.6,.3,1) ${D}ms both` }} />
      </div>
      {/* การ์ดเดิม (ร่างต้น) ค้างที่ช่องเป้า จนการ์ดใหม่วางลง · กลายเป็นแผ่นแสงขาวทอง */}
      <div style={seen(0, { transformOrigin: '50% 100%', ...LAYER, animation: `adv-a-lift ${A}ms ease-in ${D}ms both` })}>
        <div className="relative" style={{ position: 'absolute', left: (seenW - geo.w) / 2, top: (seenH - geo.h) / 2, width: geo.w, height: geo.h, transform: fieldRot }}>
          <CardFace def={db.get(fx.oldCardNo)} size="sm" foil={fx.oldFoil} />
          <div className="absolute inset-0 rounded-lg" style={{ background: 'radial-gradient(circle at 50% 45%, #fff 0, #fffbeb 55%, rgba(253,224,71,0.9) 100%)', boxShadow: `0 0 0 2px #fff, 0 0 26px 10px ${gold}`, opacity: 0, animation: `adv-a-glow ${A}ms ease-out ${D}ms both` }} />
        </div>
      </div>
      {/* ป้ายเลือกรอบร่างต้นขยายออกแล้วจาง */}
      <div className="rounded-lg border-[3px] border-amber-100" style={seen(4, { boxShadow: `0 0 14px 3px ${gold}`, opacity: 0, animation: `adv-a-mark ${A}ms ease-out ${D}ms both` })} />

      {/* ---------------- b: การ์ด Advent กลางจอ (ไม่มี Cut-in) ---------------- */}
      {!fx.cut && (
        <>
          <div className="absolute inset-0 bg-slate-950/45" style={{ opacity: 0, animation: `adv-dim-in 120ms ease-out ${tB}ms both, adv-dim-out ${Math.round(L * 0.5)}ms ease-in ${tL}ms forwards` }} />
          {/* คลื่นแสงขยายออกตอนตัดมา */}
          {[0, 1].map((i) => (
            <div
              key={i}
              className="absolute rounded-full border-[6px] border-amber-50"
              style={{ left: mx - BH, top: my - BH, width: BH * 2, height: BH * 2, filter: 'blur(3px)', boxShadow: `0 0 40px 10px ${x ? 'rgba(196,181,253,0.6)' : 'rgba(253,224,71,0.6)'}`, opacity: 0, animation: `adv-b-wave ${M}ms ease-out ${tB + i * 110}ms both` }}
            />
          ))}
          {/* ริบบิ้นแสงวงรีใหญ่ 3 เส้น หมุนผ่านแล้วจาง */}
          {swirls.map((w, i) => (
            <div key={i} className="absolute h-0 w-0" style={{ left: mx, top: my, transform: `rotate(${w.tilt}deg) scaleY(${w.k})` }}>
              <div className="absolute h-0 w-0" style={{ transform: `rotate(${w.r0}deg)` }}>
              <div
                className="absolute rounded-full border-[34px] border-transparent"
                style={{
                  left: -ribbon / 2,
                  top: -ribbon / 2,
                  width: ribbon,
                  height: ribbon,
                  borderTopColor: x ? RAINBOW[i * 2]! : 'rgba(255,255,255,0.95)',
                  borderRightColor: x ? RAINBOW[i * 2 + 1]! : 'rgba(254,249,195,0.55)',
                  filter: 'blur(4px)',
                  ...LAYER,
                  opacity: 0,
                  animation: `adv-b-swirl ${M}ms cubic-bezier(.2,.6,.4,1) ${tB}ms both`,
                }}
              />
              </div>
            </div>
          ))}
          {/* ละอองแสง */}
          {motes.map((p, i) => (
            <span
              key={i}
              className="absolute rounded-full"
              style={{ left: mx + p.x, top: my + p.y, width: p.size, height: p.size, background: p.color, boxShadow: `0 0 9px 3px ${p.color}`, opacity: 0, animation: `adv-b-mote ${Math.round(M * 0.6)}ms ease-out ${tB + p.delay}ms both` }}
            />
          ))}
          {/* ADVENT + ชื่อ (ใต้การ์ด) */}
          <div className="absolute flex flex-col items-center" style={{ left: mx - 300, width: 600, top: my + BH / 2 + 12, opacity: 0, animation: `adv-b-text ${M}ms ease-out ${tB}ms both` }}>
            <div className={`rounded-full bg-slate-950/80 px-4 py-1 text-sm font-bold ring-1 ${x ? 'text-fuchsia-100 ring-fuchsia-300/70' : 'text-amber-100 ring-amber-300/70'}`}>
              <span className={`mr-2 font-black tracking-[0.3em] ${x ? 'text-sky-200' : 'text-amber-300'}`}>ADVENT</span>
              {cardName(def)}
            </div>
          </div>
          <div className="absolute inset-0" style={{ opacity: flash }}>
            <div className="absolute inset-0 bg-amber-50" style={{ opacity: 0, animation: `adv-b-flash ${M}ms ease-out ${tB}ms both` }} />
          </div>
        </>
      )}

      {/* ---------------- l: เงา / แสงที่ช่องตอนวางลง ---------------- */}
      <div className="rounded-lg bg-black" style={seen(-2, { filter: 'blur(10px)', opacity: 0, animation: `adv-l-shadow ${L}ms linear ${tL}ms both` })} />
      <div className="absolute" style={{ left: geo.cx - seenW / 2, top: geo.cy + seenH / 2 - seenH * 2.6, width: seenW, height: seenH * 2.6, background: 'linear-gradient(to top, rgba(253,224,71,0.75), rgba(253,224,71,0.25) 50%, rgba(253,224,71,0))', filter: 'blur(4px)', transformOrigin: '50% 100%', opacity: 0, animation: `adv-l-pillar ${L}ms ease-out ${tL}ms both` }} />

      {/* ---------------- การ์ด Advent: กลางจอ (b) → โยนลงไปวางบนร่างต้น (l) ---------------- */}
      <div ref={cardRef} className="absolute" style={{ left: mx - BW / 2, top: my - BH / 2, width: BW, height: BH, ...LAYER, opacity: fx.cut ? 0 : 1 }}>
        <div className="h-full w-full" style={fx.cut ? undefined : { animation: `adv-b-float ${M}ms ease-in-out ${tB}ms both` }}>
        <div className="relative h-full w-full rounded-xl" style={{ ...(fx.cut ? {} : { opacity: 0, animation: `adv-b-card ${M}ms ease-out ${tB}ms both` }), boxShadow: x ? '0 0 0 2px rgba(255,255,255,0.8), 0 0 30px 8px rgba(167,139,250,0.6), 0 18px 40px rgba(0,0,0,0.55)' : '0 0 0 2px rgba(255,251,235,0.75), 0 0 26px 6px rgba(253,224,71,0.5), 0 18px 40px rgba(0,0,0,0.55)' }}>
          <CardFace def={def} size="md" foil={fx.foil} />
          {/* ตอนตัดมา: ขาวจ้าแล้วสีค่อยกลับ */}
          {!fx.cut && <div className="absolute inset-0 rounded-xl bg-white" style={{ opacity: 0, animation: `adv-b-white ${M}ms ease-out ${tB}ms both` }} />}
          {/* ตอนวางลง: วาบขาว */}
          <div className="absolute inset-0 rounded-xl bg-white" style={{ opacity: 0, animation: `adv-l-white ${L}ms ease-out ${tL}ms both` }} />
        </div>
        </div>
      </div>

      {/* วางลง: กรอบแสงทองที่ช่อง + วงแสง */}
      <div className="rounded-xl border-4 border-amber-200" style={seen(8, { boxShadow: '0 0 26px 8px rgba(253,224,71,0.9), inset 0 0 22px 6px rgba(253,224,71,0.7)', opacity: 0, animation: `adv-l-zone ${L}ms ease-out ${tL}ms both` })} />
      <div
        className="absolute rounded-full border-4"
        style={{ left: geo.cx - seenH * 0.6, top: geo.cy - seenH * 0.6, width: seenH * 1.2, height: seenH * 1.2, borderColor: x ? '#c4b5fd' : 'rgba(253,224,71,0.95)', boxShadow: '0 0 26px rgba(253,224,71,0.85)', opacity: 0, animation: `adv-l-ring ${L}ms ease-out ${tL}ms both` }}
      />
    </div>,
    portalRoot(),
  );
}

type DGeo = { hx: number; hy: number; w: number; h: number; lying: boolean; gx: number; gy: number; gw: number; gh: number };

/** ถอดการ์ดข้างใต้ (ทิ้งการ์ด Advent ต้นทาง): การ์ดบนสนามวาบ → การ์ดต้นทางเลื่อนออกจากใต้การ์ด → บินลงแทรช */
export function AdventDetachFx({ fx, onDone }: { fx: Extract<Fx, { kind: 'advDetach' }>; onDone: () => void }) {
  const [geo, setGeo] = useState<DGeo | null>(null);
  const srcRef = useRef<HTMLDivElement>(null);
  // เลื่อนออกจากใต้การ์ด (ชะลอจนหยุด) → บินลงแทรช (ค่อย ๆ เร่งแล้วชะลอ · หางแสงใช้เส้นโค้งเดียวกัน) → จางเข้าแทรช
  useEffect(() => {
    const el = srcRef.current;
    if (!geo || !el) return;
    const dx = geo.gx - geo.hx;
    const dy = geo.gy - geo.hy;
    const dist = Math.hypot(dx, dy) || 1;
    const out = (geo.lying ? geo.h : geo.w) * 0.62;
    const ox = (dx / dist) * out;
    const oy = (dy / dist) * out * 0.5 - geo.h * 0.12;
    const or = dx >= 0 ? 9 : -9;
    const gs = Math.min(1, (geo.gh * 0.92) / geo.h);
    const side = dx >= 0 ? 1 : -1;
    const home: Pose = { x: 0, y: 0, r: 0, rx: 0, ry: 0, s: 0.96 };
    const outP: Pose = { x: ox, y: oy, r: or, rx: 0, ry: 0, s: 1.03 };
    const gy: Pose = { x: dx, y: dy, r: 0, rx: 0, ry: 0, s: gs };
    const frames: Keyframe[] = [
      { offset: 0, opacity: 0, transform: poseTf(home) },
      { offset: 0.18, opacity: 0, transform: poseTf(home) },
    ];
    // เลื่อนออกจากใต้การ์ด: ชะลอจนหยุด + ส่ายเกินแล้วกลับ
    sample(frames, 0.18, 0.42, 8, (u) => {
      const e = outC(u);
      return { x: ox * e, y: oy * e, r: or * (e + 0.35 * Math.sin(Math.PI * u)), rx: 0, ry: -8 * side * Math.sin(Math.PI * u), s: lerp(0.96, outP.s, e) };
    });
    frames.splice(3, 0, { offset: 0.22, opacity: 1 });
    // บินโค้งลงแทรช (ยกขึ้นเล็กน้อยกลางทาง · เอียง 3 มิติ)
    const q0: Pt = { x: ox, y: oy };
    const q3: Pt = { x: dx, y: dy };
    const q1: Pt = { x: lerp(ox, dx, 0.3), y: lerp(oy, dy, 0.3) - 40 };
    const q2: Pt = { x: lerp(ox, dx, 0.72), y: lerp(oy, dy, 0.72) - 26 };
    sample(frames, 0.42, 0.74, 14, (u) => {
      const e = inOut(u);
      const p = bez(q0, q1, q2, q3, e);
      const w = Math.sin(Math.PI * e);
      return { x: p.x, y: p.y, r: lerp(or, 0, e) + 8 * side * w, rx: -10 * w, ry: 24 * side * w, s: lerp(outP.s, gs, e) };
    });
    // ถึงแทรช: เด้งนิดแล้วยุบหายเข้าไป
    frames.push({ offset: 0.8, opacity: 1, transform: poseTf({ ...gy, s: gs * 1.05 }) });
    frames.push({ offset: 0.86, opacity: 1, transform: poseTf(gy), easing: 'ease-in' });
    frames.push({ offset: 1, opacity: 0, transform: poseTf({ ...gy, r: 6 * side, s: gs * 0.55 }) });
    const a = el.animate(frames, { duration: ADVENT_DETACH_MS, delay: Math.max(0, fx.delay), fill: 'both' });
    return () => a.cancel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo]);
  useEffect(() => {
    const D = Math.max(0, fx.delay);
    const T = ADVENT_DETACH_MS;
    const go = () => {
      const r = layoutRect(document.querySelector(`[data-field-card="${fx.cardId}"] [data-card-face]`));
      const g = layoutRect(document.querySelector(`[data-trash="${fx.owner}"]`));
      if (!r || !g) {
        onDone();
        return;
      }
      const lying = useGame.getState().state.cards[fx.cardId]?.state === 'exhausted';
      setGeo({ hx: r.x + r.w / 2, hy: r.y + r.h / 2, w: r.w, h: r.h, lying, gx: g.x + g.w / 2, gy: g.y + g.h / 2, gw: g.w, gh: g.h });
    };
    const timers = [
      setTimeout(go, 0),
      setTimeout(() => sfx('activate'), D),
      setTimeout(() => sfx('whoosh'), D + T * 0.42),
      setTimeout(() => sfx('place'), D + T * 0.74),
      setTimeout(onDone, D + T),
    ];
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!geo) return null;
  const T = ADVENT_DETACH_MS;
  const D = Math.max(0, fx.delay);
  const upside = fx.owner !== viewPlayer(useGame.getState());
  const fieldRot = `${geo.lying ? 'rotate(90deg)' : ''} ${upside ? 'rotate(180deg)' : ''}`.trim() || 'none';
  const seenW = geo.lying ? geo.h : geo.w;
  const seenH = geo.lying ? geo.w : geo.h;
  const dx = geo.gx - geo.hx;
  const dy = geo.gy - geo.hy;
  const dist = Math.hypot(dx, dy) || 1;
  // เลื่อนออกจากใต้การ์ดไปทางแทรช (ครึ่งการ์ด) แล้วบินเข้าแทรช
  const out = seenW * 0.62;
  const vars = {
    '--ox': `${(dx / dist) * out}px`,
    '--oy': `${(dy / dist) * out * 0.5 - geo.h * 0.12}px`,
    '--or': `${dx >= 0 ? 9 : -9}deg`,
    '--gx': `${dx}px`,
    '--gy': `${dy}px`,
    '--gs': String(Math.min(1, (geo.gh * 0.92) / geo.h)),
  } as CSSProperties;
  const box: CSSProperties = { position: 'absolute', left: geo.hx - geo.w / 2, top: geo.hy - geo.h / 2, width: geo.w, height: geo.h };
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  const ring = Math.max(seenW, seenH) * 1.35;
  const gy = Math.max(geo.gw, geo.gh) * 1.1;
  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[46] overflow-hidden" style={vars}>
      {/* แสงทองพุ่งขึ้นจากการ์ดตอนเอฟเฟกต์ทำงาน */}
      <div className="absolute" style={{ left: geo.hx - seenW * 0.5, top: geo.hy + seenH / 2 - seenH * 2.2, width: seenW, height: seenH * 2.2, background: 'linear-gradient(to top, rgba(253,224,71,0.7), rgba(253,224,71,0.2) 55%, rgba(253,224,71,0))', filter: 'blur(4px)', transformOrigin: '50% 100%', opacity: 0, animation: `adv-d-column ${T}ms ease-out ${D}ms both` }} />
      {/* หางแสงทองจากการ์ดไปแทรช */}
      <div className="absolute h-0 w-0" style={{ left: geo.hx, top: geo.hy, transform: `rotate(${angle}deg)` }}>
        <div className="absolute top-[-9px] left-0 h-[18px] origin-left rounded-full" style={{ width: dist, background: 'linear-gradient(to right, rgba(253,224,71,0), rgba(253,224,71,0.55) 40%, rgba(254,249,195,0.95))', filter: 'blur(3px)', opacity: 0, animation: `adv-d-trail ${T}ms ease-out ${D}ms both` }} />
      </div>
      {/* การ์ดต้นทาง: เลื่อนออกจากใต้การ์ด → บินลงแทรช */}
      <div ref={srcRef} style={{ ...box, ...LAYER, opacity: 0 }}>
        <div className="relative h-full w-full rounded-lg" style={{ transform: upside ? 'rotate(180deg)' : undefined, boxShadow: '0 6px 16px rgba(0,0,0,0.55)' }}>
          <CardFace def={db.get(fx.sourceNo)} size="sm" foil={fx.sourceFoil} />
          <div className="absolute -inset-[3px] rounded-lg border-[3px] border-cyan-200" style={{ boxShadow: '0 0 16px 4px rgba(34,211,238,0.85)', opacity: 0, animation: `adv-d-srcglow ${T}ms ease-out ${D}ms both` }} />
        </div>
      </div>
      {/* การ์ดบนสนาม (ทับการ์ดต้นทางช่วงที่ยังอยู่ข้างใต้) · วาบตอนเอฟเฟกต์ทำงาน */}
      <div style={{ ...box, animation: `adv-d-host ${T}ms linear ${D}ms both` }}>
        <div className="relative h-full w-full" style={{ transform: fieldRot }}>
          <CardFace def={db.get(fx.hostNo)} size="sm" foil={fx.hostFoil} />
          <div className="absolute inset-0 rounded-lg" style={{ background: 'radial-gradient(circle, #fff 0, rgba(255,251,235,0.9) 60%, rgba(253,224,71,0.8))', opacity: 0, animation: `adv-d-hostflash ${T}ms ease-out ${D}ms both` }} />
        </div>
      </div>
      {/* วงแสงทองหมุนรอบการ์ด */}
      <div
        className="absolute rounded-full border-[5px] border-transparent"
        style={{ left: geo.hx - ring / 2, top: geo.hy - ring / 2, width: ring, height: ring, borderTopColor: 'rgba(253,224,71,0.95)', borderLeftColor: 'rgba(254,240,138,0.6)', borderBottomColor: 'rgba(253,224,71,0.85)', filter: 'blur(1px) drop-shadow(0 0 8px rgba(253,224,71,0.9))', opacity: 0, animation: `adv-d-ring ${T}ms ease-out ${D}ms both` }}
      />
      {/* แทรชวนแสงฟ้าตอนการ์ดลง */}
      <div
        className="absolute rounded-full border-[6px] border-transparent"
        style={{ left: geo.gx - gy / 2, top: geo.gy - gy / 2, width: gy, height: gy, borderTopColor: '#67e8f9', borderRightColor: 'rgba(34,211,238,0.5)', borderBottomColor: '#22d3ee', background: 'radial-gradient(circle, rgba(30,64,175,0.55) 0, rgba(34,211,238,0.2) 55%, rgba(34,211,238,0) 70%)', filter: 'drop-shadow(0 0 10px rgba(34,211,238,0.9))', opacity: 0, animation: `adv-d-gy ${T}ms ease-out ${D}ms both` }}
      />
    </div>,
    portalRoot(),
  );
}

/** ตอนเลือกร่างต้น (store.adventPick): คำแนะนำ + ปุ่มยกเลิกอยู่ในแถบกลาง (PromptBar ใน Controls.tsx) · ตัวนี้แค่ยกเลิกเองเมื่อจังหวะเปลี่ยน (Flash จบ / การ์ดออกจากมือ) */
export function AdventPickBar() {
  const pick = useGame((s) => s.adventPick);
  const ok = useGame((s) => {
    const ap = s.adventPick;
    const owner = ap ? s.state.cards[ap]?.owner : undefined;
    return !!ap && !!owner && adventUsable(s.state, db, owner, ap) && adventTargets(s.state, db, owner, ap).length > 0;
  });
  useEffect(() => {
    if (pick && !ok) useGame.getState().cancelAdvent();
  }, [pick, ok]);
  return null;
}

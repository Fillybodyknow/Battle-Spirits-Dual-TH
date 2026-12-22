/**
 * รอยร้าวของแผ่นสนามฝั่งที่แพ้ (FINAL BLOW → หน้าผลการดวล) · เจ้าของโปรเจกต์ขอ 2026-12-17:
 * เดิม = เส้นสว่างตรง ๆ 2 ชุดคนละจุดศูนย์กลาง (ดูเป็นเส้นลวด) → ตอนนี้ลวดลายเดียวกับรอยร้าวตามไลฟ์ (Cracks.tsx):
 * เส้นหยักถี่ · กว้างที่จุดกระทบแล้วเรียวถึงปลาย · เป็นร่องมืด (ขอบด้านหนึ่งรับแสง อีกด้านเป็นเงา) · ก้นร่องเรืองแดง · มีกิ่งรอยร้าวเส้นผม
 * ชุดเดียว จากจุดที่โดนตีจริง: FINAL BLOW ร้าวออกถึงราว 70% (stage 1) → หน้าผลการดวลร้าวต่อจากเดิมจนสุดแผ่น + กว้างขึ้น (stage 2) แล้วแตก
 * ลามออกด้วยหน้ากากวงกลมที่ขยายจากจุดกระทบ (Web Animations: สโลว์โมชันของ FINAL BLOW ที่ปรับ playbackRate ทั้งหน้าก็ช้าตามด้วย)
 */
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { fieldThemeOf } from "./newgen/fieldThemes";
import { isNewGen } from "../gfx";
import { useGame } from "../store";

type Pt = [number, number];
const f1 = (n: number) => n.toFixed(1);
const line = (pts: Pt[]) =>
  `M${pts.map(([x, y]) => `${f1(x)} ${f1(y)}`).join("L")}`;

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Ray {
  pts: Pt[];
  /** ความกว้างสัมพัทธ์ตามแนว (1 ที่จุดกระทบ → 0 ที่ปลาย) */
  taper: number[];
  hairs: Pt[][];
}

/** แนวร้าวพุ่งออกจากจุดกระทบรอบทิศ (เส้นหยักแบบเดียวกับ makeFault ใน Cracks.tsx) */
function makeRays(
  seed: number,
  w: number,
  h: number,
  ox: number,
  oy: number,
): Ray[] {
  const r = rng(seed);
  const n = 9;
  const far = Math.max(
    Math.hypot(ox, oy),
    Math.hypot(w - ox, oy),
    Math.hypot(ox, h - oy),
    Math.hypot(w - ox, h - oy),
  );
  const rays: Ray[] = [];
  for (let i = 0; i < n; i++) {
    const dir = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.5;
    const len = far * (0.65 + r() * 0.45);
    const pts: Pt[] = [[ox, oy]];
    let a = dir;
    let px = ox;
    let py = oy;
    for (let d = 0; d < len;) {
      a += (r() - 0.5) * 0.75;
      a += (dir - a) * 0.22;
      const step = 12 + r() * 16;
      px += Math.cos(a) * step;
      py += Math.sin(a) * step;
      d += step;
      pts.push([px, py]);
      if (px < -40 || px > w + 40 || py < -40 || py > h + 40) break;
    }
    const m = pts.length;
    const taper = pts.map(
      (_, k) =>
        Math.pow(1 - k / Math.max(1, m - 1), 0.7) *
        (k === 0 ? 1 : 0.8 + r() * 0.4),
    );
    const hairs: Pt[][] = [];
    const hn = 2 + Math.floor(r() * 3);
    for (let hh = 0; hh < hn; hh++) {
      const k = 2 + Math.floor(r() * Math.max(1, m - 4));
      const [bx, by] = pts[Math.min(k, m - 1)]!;
      const [cx, cy] = pts[Math.min(k + 1, m - 1)]!;
      let ha =
        Math.atan2(cy - by, cx - bx) + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.7);
      const hp: Pt[] = [[bx, by]];
      let qx = bx;
      let qy = by;
      const steps = 2 + Math.floor(r() * 4);
      for (let s = 0; s < steps; s++) {
        ha += (r() - 0.5) * 0.8;
        const st = 10 + r() * 18;
        qx += Math.cos(ha) * st;
        qy += Math.sin(ha) * st;
        hp.push([qx, qy]);
      }
      hairs.push(hp);
    }
    rays.push({ pts, taper, hairs });
  }
  return rays;
}

/** ร่องร้าวที่ความกว้าง w: รูปเหว + ขอบสองฝั่ง (แบบ gap() ใน Cracks.tsx) */
function gap(ray: Ray, w: number) {
  const L: Pt[] = [];
  const R: Pt[] = [];
  const n = ray.pts.length;
  ray.pts.forEach(([x, y], i) => {
    const [nx, ny] = ray.pts[Math.min(i + 1, n - 1)]!;
    const [bx, by] = ray.pts[Math.max(i - 1, 0)]!;
    const dx = nx - bx;
    const dy = ny - by;
    const d = Math.hypot(dx, dy) || 1;
    const half = (w * ray.taper[i]!) / 2;
    L.push([x - (dy / d) * half, y + (dx / d) * half]);
    R.push([x + (dy / d) * half, y - (dx / d) * half]);
  });
  return {
    L,
    R,
    shape: `${line(L)}L${[...R]
      .reverse()
      .map(([x, y]) => `${f1(x)} ${f1(y)}`)
      .join("L")}Z`,
  };
}

/** seed ของลายร้าวตามฝั่ง (FINAL BLOW กับหน้าผลการดวลใช้ลายเดียวกัน) */
export const defeatSeed = (loser: string) => (loser === "p1" ? 7101 : 8231);

/**
 * รอยร้าวที่วาด "ในแผ่นสนาม" ของผู้แพ้ (portal เข้า [data-mat]): เอียงตามกระดาน + ตัดตามขอบมนของแผ่นเอง
 * (เดิมวาดในกรอบสี่เหลี่ยมบนจอ: กระดานเอียง = แผ่นฝั่งไกลเป็นคางหมู ร้าวเลยขอบแผ่น · เจ้าของโปรเจกต์เห็น)
 * screen = จุดกระทบบนจอ (px) · ไม่มี = ใช้จุดเดิมของ FINAL BLOW (หน้าผลการดวล) · แผ่นคู่แข่งหมุน 180° = แปลงเป็นพิกัดของแผ่น
 */
export function MatCracks({
  loser,
  screen,
  width,
  from,
  to,
  delay,
  dur,
}: {
  loser: string;
  screen?: { x: number; y: number } | null;
  width: number;
  from: number;
  to: number;
  delay: number;
  dur: number;
}) {
  const [mat] = useState(() =>
    document.querySelector<HTMLElement>(`[data-mat="${loser}"]`),
  );
  const [origin] = useState(() => {
    if (!mat || !screen) return defeatOrigin(loser);
    const r = mat.getBoundingClientRect();
    let ox = Math.min(1, Math.max(0, (screen.x - r.left) / r.width));
    let oy = Math.min(1, Math.max(0, (screen.y - r.top) / r.height));
    if (mat.classList.contains("mat-top")) {
      ox = 1 - ox;
      oy = 1 - oy;
    }
    setDefeatOrigin(loser, ox, oy);
    return { ox, oy };
  });
  // สนามธีม (NewGen + สนามแบบใหม่) = สนามพังยับทั้งครึ่งด้วยลายพังของธีมเอง (fieldDamage.ts) แทนเส้นร้าว · เจ้าของโปรเจกต์ 2026-12-22
  const [themed] = useState(() => {
    if (!mat || !isNewGen()) return false;
    try {
      return !!fieldThemeOf(mat.classList.contains("mat-top") ? "top" : "bottom", useGame.getState().state.mode === "2v2").zones;
    } catch {
      return false;
    }
  });
  if (!mat || themed) return null;
  return createPortal(
    <div className="pointer-events-none absolute inset-0 z-[45] overflow-hidden rounded-xl">
      <DefeatCracks
        w={mat.offsetWidth}
        h={mat.offsetHeight}
        origin={origin}
        seed={defeatSeed(loser)}
        width={width}
        from={from}
        to={to}
        delay={delay}
        dur={dur}
      />
    </div>,
    mat,
  );
}

/** จุดกระทบของ FINAL BLOW บนจอ (สัดส่วนในกรอบของแผ่นบนจอ · แผ่นคู่แข่งกลับด้านแล้ว) ให้แสงวาบของหน้าผลการดวลอยู่ที่เดียวกัน */
export function defeatScreenOrigin(loser: string): { ox: number; oy: number } {
  const o = defeatOrigin(loser);
  const top = document
    .querySelector(`[data-mat="${loser}"]`)
    ?.classList.contains("mat-top");
  return top ? { ox: 1 - o.ox, oy: 1 - o.oy } : o;
}

/** จุดกระทบล่าสุดของ FINAL BLOW (สัดส่วนในแผ่นของผู้แพ้) · หน้าผลการดวลร้าวต่อจากจุดเดิม */
let lastOrigin: { loser: string; ox: number; oy: number } | null = null;
export function setDefeatOrigin(loser: string, ox: number, oy: number) {
  lastOrigin = { loser, ox, oy };
}
export function defeatOrigin(loser: string): { ox: number; oy: number } {
  return lastOrigin && lastOrigin.loser === loser
    ? lastOrigin
    : { ox: 0.5, oy: 0.5 };
}

/**
 * รอยร้าวบนแผ่นขนาด w×h · origin = สัดส่วน (0–1) · ลามจาก from → to (สัดส่วนของรัศมีที่ไกลสุด) ภายใน dur ms หลัง delay ms
 * width = ความกว้างร่องที่จุดกระทบ (px) · seed เดิม + จุดเดิม = ลายเดิม (ต่อเนื่องจาก FINAL BLOW ไปหน้าผล)
 */
export function DefeatCracks({
  w,
  h,
  origin,
  seed,
  width,
  from,
  to,
  delay,
  dur,
}: {
  w: number;
  h: number;
  origin: { ox: number; oy: number };
  seed: number;
  width: number;
  from: number;
  to: number;
  delay: number;
  dur: number;
}) {
  const ox = origin.ox * w;
  const oy = origin.oy * h;
  const rays = useMemo(
    () => makeRays(seed, w, h, ox, oy),
    [seed, w, h, ox, oy],
  );
  const far = useMemo(
    () =>
      Math.max(
        Math.hypot(ox, oy),
        Math.hypot(w - ox, oy),
        Math.hypot(ox, h - oy),
        Math.hypot(w - ox, h - oy),
      ) + 50,
    [w, h, ox, oy],
  );
  const revealRef = useRef<SVGCircleElement>(null);
  const id = useMemo(
    () => `dc-${seed}-${Math.random().toString(36).slice(2, 8)}`,
    [seed],
  );
  useLayoutEffect(() => {
    const el = revealRef.current;
    if (!el?.animate) return;
    const a = el.animate(
      [
        { transform: `scale(${Math.max(0.001, from)})` },
        { transform: `scale(${to})` },
      ],
      {
        duration: dur,
        delay,
        easing: "cubic-bezier(.2,.8,.25,1)",
        fill: "both",
      },
    );
    return () => a.cancel();
  }, [from, to, delay, dur]);
  return (
    // ร้าวเฉพาะในแผ่นของผู้แพ้ (ตัดตามขอบมนของแผ่น · เดิม overflow-visible ร้าวเลยลงแผ่นผู้ชนะ)
    <svg
      className="pointer-events-none absolute inset-0 h-full w-full overflow-hidden rounded-xl"
      viewBox={`0 0 ${w} ${h}`}
      aria-hidden="true"
    >
      <defs>
        <mask
          id={id}
          maskUnits="userSpaceOnUse"
          x={-60}
          y={-60}
          width={w + 120}
          height={h + 120}
        >
          <circle
            ref={revealRef}
            cx={ox}
            cy={oy}
            r={far}
            fill="#fff"
            style={{
              transformOrigin: `${ox}px ${oy}px`,
              transformBox: "view-box",
            }}
          />
        </mask>
      </defs>
      <g mask={`url(#${id})`}>
        {rays.map((ray, i) => {
          const g = gap(ray, width);
          const core = gap(ray, width * 0.38);
          return (
            <g key={i}>
              {/* ฝุ่น/เงารอบร่อง */}
              <path
                d={line(ray.pts)}
                fill="none"
                stroke="rgba(0,0,0,0.45)"
                strokeWidth={width * 1.6}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* รอยร้าวเส้นผม */}
              {ray.hairs.map((hp, j) => (
                <g key={j}>
                  <path
                    d={line(hp)}
                    fill="none"
                    stroke="rgba(2,6,23,0.85)"
                    strokeWidth={1.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d={line(hp.map(([x, y]) => [x + 0.8, y + 0.8] as Pt))}
                    fill="none"
                    stroke="rgba(255,255,255,0.18)"
                    strokeWidth={0.6}
                    strokeLinecap="round"
                  />
                </g>
              ))}
              {/* เหวมืด + ก้นร่องเรืองแดง */}
              <path d={g.shape} fill="#03050b" />
              <path d={core.shape} fill="rgba(244,63,94,0.55)" />
              {/* ขอบรับแสง / ขอบเงา */}
              <path
                d={line(g.L)}
                fill="none"
                stroke="rgba(255,255,255,0.5)"
                strokeWidth={1.1}
                strokeLinejoin="round"
              />
              <path
                d={line(g.R)}
                fill="none"
                stroke="rgba(0,0,0,0.75)"
                strokeWidth={1.1}
                strokeLinejoin="round"
              />
            </g>
          );
        })}
        {/* จุดกระทบ: แอ่งยุบ */}
        <circle cx={ox} cy={oy} r={width * 1.4} fill="#03050b" />
        <circle cx={ox} cy={oy} r={width * 0.8} fill="rgba(244,63,94,0.6)" />
      </g>
    </svg>
  );
}

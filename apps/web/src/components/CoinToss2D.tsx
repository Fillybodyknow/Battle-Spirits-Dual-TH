/**
 * เหรียญเสี่ยงทายแบบ Legacy (canvas 2D แผ่นเดียว · มือถือ/iPad และเมื่อสร้าง WebGL ไม่ได้): การเคลื่อนไหวเดียวกับ CoinToss3D
 * หน้าเหรียญวาดเก็บเป็นภาพก่อน แล้ววางเอียงด้วย affine (เหรียญอยู่ไกลกล้อง เพอร์สเปกทีฟในตัวเหรียญแทบไม่ต่าง) + ขอบหยักหนา + แสงเลื่อนตามมุม
 * เคยทำด้วย DOM 3D ซ้อนชั้น = จอค้าง 0.2–0.45 วิ ตอนวาดครั้งแรก · ห้ามใช้ shadowBlur
 */
import { useEffect, useRef } from 'react';
import { CAM, COIN, COIN_HALF, coinPose, FLOOR_Y, mul, type Mat3 } from './coinMotion';

/** ความสูงที่กล้องเห็น ณ ระยะเหรียญ (หน่วยรัศมี) */
const VIEW_H = 2 * CAM.dist * Math.tan((CAM.fov * Math.PI) / 360);
const COS = Math.cos(CAM.pitch);
const SIN = Math.sin(CAM.pitch);
/** โลก → กล้อง */
const VIEW: Mat3 = [1, 0, 0, 0, COS, -SIN, 0, SIN, COS];
const TAU = Math.PI * 2;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

type G = CanvasRenderingContext2D;
const poly = (g: G, pts: number[][]) => {
  g.beginPath();
  pts.forEach(([x, y]) => g.lineTo(x!, y!));
  g.closePath();
};
const hex = (r: number) => Array.from({ length: 6 }, (_, i) => [Math.cos(-Math.PI / 2 + (i * TAU) / 6) * r, Math.sin(-Math.PI / 2 + (i * TAU) / 6) * r]);

/** ลายบนหน้าเหรียญ (รัศมี 100): หัว = แกนคอร์ในแสงรัศมี · ก้อย = จันทร์เสี้ยวคู่โอบดาว */
function motif(g: G, heads: boolean) {
  for (let i = 0; i < 48; i++) {
    g.beginPath();
    g.arc(Math.cos((i * TAU) / 48) * 79, Math.sin((i * TAU) / 48) * 79, 1.7, 0, TAU);
    g.fill();
  }
  if (heads) {
    for (let i = 0; i < 24; i++) {
      const a = (i * TAU) / 24 - Math.PI / 2;
      const r = i % 2 ? 58 : 68;
      const w = 0.055;
      poly(g, [[Math.cos(a - w) * 46, Math.sin(a - w) * 46], [Math.cos(a) * r, Math.sin(a) * r], [Math.cos(a + w) * 46, Math.sin(a + w) * 46]]);
      g.fill();
    }
    poly(g, hex(38));
    g.lineWidth = 6;
    g.lineJoin = 'round';
    g.stroke();
    poly(g, hex(27));
    g.fill();
  } else {
    for (const sg of [1, -1]) {
      g.beginPath();
      g.arc(0, 0, 62, sg > 0 ? -1.15 : Math.PI - 1.15, sg > 0 ? 1.15 : Math.PI + 1.15);
      g.quadraticCurveTo(sg * 60, 0, Math.cos(sg > 0 ? -1.15 : Math.PI - 1.15) * 62, Math.sin(sg > 0 ? -1.15 : Math.PI - 1.15) * 62);
      g.fill();
    }
    poly(g, Array.from({ length: 16 }, (_, i) => [Math.cos((i * TAU) / 16 - Math.PI / 2) * (i % 4 === 0 ? 34 : i % 2 ? 8 : 16), Math.sin((i * TAU) / 16 - Math.PI / 2) * (i % 4 === 0 ? 34 : i % 2 ? 8 : 16)]));
    g.fill();
  }
}

function faceImage(heads: boolean) {
  const N = 384;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  const [hi, mid, low, deep] = heads ? ['#fff3b8', '#f7b92f', '#b96f0b', '#6f4104'] : ['#ffffff', '#b9c4d8', '#6e7a92', '#353e52'];
  g.translate(N / 2, N / 2);
  g.scale(N / 200, N / 200);
  const ring = (r: number, fill: string | CanvasGradient) => {
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.fillStyle = fill;
    g.fill();
  };
  const lin = (a: string, b: string, r: number) => {
    const l = g.createLinearGradient(-r * 0.6, -r, r * 0.6, r);
    l.addColorStop(0, a);
    l.addColorStop(1, b);
    return l;
  };
  // ขอบยก: ด้านนอกรับแสงบน · ร่องในกลับทิศ = ดูนูน
  ring(100, lin(hi!, low!, 100));
  ring(93, lin(mid!, low!, 93));
  ring(89, lin(deep!, hi!, 89));
  const r = g.createRadialGradient(-30, -38, 6, 0, 0, 100);
  r.addColorStop(0, hi!);
  r.addColorStop(0.35, mid!);
  r.addColorStop(1, low!);
  ring(86.5, r);
  // ลายนูน: เงาเยื้องล่าง → แสงเยื้องบน → ตัวลาย
  for (const [d, col] of [[2.2, deep], [-1.6, '#ffffff'], [0, null]] as const) {
    g.save();
    g.translate(d * 0.6, d);
    const f = col ?? lin(hi!, mid!, 62);
    g.fillStyle = f;
    g.strokeStyle = f;
    motif(g, heads);
    g.restore();
  }
  if (heads)
    // เหลี่ยมเจียระไนของแกนคอร์
    hex(25).forEach((p, i, a) => {
      poly(g, [[0, 0], p, a[(i + 1) % 6]!]);
      g.fillStyle = ['#e09a1c', '#a8640c', '#8a5208', '#c98414', '#ffe690', '#fffbe0'][i]!;
      g.fill();
    });
  return c;
}

export function CoinToss2D({ heads, startAt }: { heads: boolean; startAt: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const g = c.getContext('2d')!;
    const faces = [faceImage(true), faceImage(false)];
    const tone = heads ? '251,191,36' : '165,180,252';
    // เศษแสงตอนดีด/กระทบพื้น (มุม · ความเร็ว · ความสูง)
    const sparks = Array.from({ length: 26 }, (_, i) => [i * 2.39996, 0.5 + ((i * 37) % 17) / 17, 0.5 + ((i * 53) % 19) / 19] as const);
    let W = 0;
    let H = 0;
    const size = () => {
      const r = Math.min(2, window.devicePixelRatio || 1);
      W = c.width = Math.round(c.clientWidth * r);
      H = c.height = Math.round(c.clientHeight * r);
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(c);
    let raf = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const t = (import.meta.env.DEV ? (window as unknown as { __coinT?: number }).__coinT : undefined) ?? now - startAt;
      if (t < 0) return;
      const s = H / VIEW_H;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, W, H);
      /** จุดในโลก → จอ + อัตราขยาย */
      const at = (x: number, y: number, z: number) => {
        const zc = y * SIN + z * COS;
        const k = (CAM.dist / (CAM.dist - zc)) * s;
        return [W / 2 + x * k, H * 0.44 - (y * COS - z * SIN) * k, k] as const;
      };
      const intro = clamp(t / 90);
      const lift = clamp((t - COIN.lift) / (COIN.faced - COIN.lift));
      // ——— พื้น (วงกลมบนพื้น = วงรี) ———
      const [fx, fy, fk] = at(0, FLOOR_Y, 0);
      const ell = (x: number, y: number, r: number) => {
        g.beginPath();
        g.ellipse(x, y, r * fk, r * fk * SIN, 0, 0, TAU);
      };
      const fa = intro * (1 - 0.75 * lift);
      g.save();
      g.translate(fx, fy);
      g.scale(1, SIN);
      const glow = g.createRadialGradient(0, 0, 0, 0, 0, 2.4 * fk);
      glow.addColorStop(0, `rgba(${tone},${0.22 * fa})`);
      glow.addColorStop(1, `rgba(${tone},0)`);
      g.fillStyle = glow;
      g.fillRect(-2.4 * fk, -2.4 * fk, 4.8 * fk, 4.8 * fk);
      g.restore();
      g.lineWidth = Math.max(1, 0.03 * s);
      g.strokeStyle = `rgba(${tone},${0.6 * fa})`;
      ell(fx, fy, 2.1);
      g.stroke();
      g.lineWidth *= 1.6;
      g.strokeStyle = `rgba(167,139,250,${0.55 * fa})`;
      g.setLineDash([0.34 * s, 0.26 * s]);
      g.lineDashOffset = -t * 0.0006 * s;
      ell(fx, fy, 2.45);
      g.stroke();
      g.setLineDash([]);
      // ——— เงาเหรียญ ———
      const p = coinPose(t, heads);
      const high = Math.max(0, p.y - FLOOR_Y - COIN_HALF);
      const [sx, sy] = at(p.x, FLOOR_Y, p.z);
      g.save();
      g.translate(sx, sy);
      g.scale(1, SIN);
      const sr = fk * (1.05 + high * 0.25);
      const sh = g.createRadialGradient(0, 0, sr * 0.3, 0, 0, sr);
      sh.addColorStop(0, `rgba(5,2,20,${0.85 * Math.exp(-high * 0.6) * intro})`);
      sh.addColorStop(1, 'rgba(5,2,20,0)');
      g.fillStyle = sh;
      g.fillRect(-sr, -sr, sr * 2, sr * 2);
      g.restore();
      // ——— คลื่น + เศษแสง ———
      g.globalCompositeOperation = 'lighter';
      [COIN.launch, COIN.hit, COIN.hit2].forEach((h, i) => {
        const f = (t - h) / 620;
        if (f <= 0 || f >= 1) return;
        const pow = i === 2 ? 0.6 : 1;
        const r = (0.7 + 3.6 * (1 - (1 - f) ** 2.4)) * (i === 2 ? 0.75 : 1);
        const a = (1 - f) ** 2 * pow;
        for (const [w, k] of [[0.34, 0.16], [0.16, 0.35], [0.05, 0.9]] as const) {
          g.lineWidth = w * s;
          g.strokeStyle = `rgba(${tone},${a * k})`;
          ell(fx, fy, r);
          g.stroke();
        }
        const e = f * 0.62;
        for (const [an, v, u] of sparks) {
          const y = FLOOR_Y + 5 * u * e - 9 * e * e;
          if (y < FLOOR_Y) continue;
          const [x, yy] = at(Math.cos(an) * (0.5 + v * 3 * e), y, Math.sin(an) * (0.5 + v * 3 * e));
          g.fillStyle = `rgba(255,236,190,${(1 - f) * pow})`;
          g.beginPath();
          g.arc(x, yy, 0.035 * s * (1 - f * 0.6), 0, TAU);
          g.fill();
        }
      });
      g.globalCompositeOperation = 'source-over';
      // ——— เหรียญ ———
      const v = mul(VIEW, p.m);
      const [cx, cy, ck] = at(p.x, p.y, p.z);
      const k = ck * clamp(t / 80);
      const nx = v[2]!;
      const ny = v[5]!;
      const nz = v[8]!;
      // หน้าที่หันหากล้อง (คิดทิศมองจากตำแหน่งเหรียญ)
      const vx = -p.x;
      const vy = -(p.y * COS - p.z * SIN);
      const vz = CAM.dist - (p.y * SIN + p.z * COS);
      const sg = nx * vx + ny * vy + nz * vz >= 0 ? 1 : -1;
      const plane = (o: number) => g.setTransform(v[0]! * k, -v[3]! * k, v[1]! * k, -v[4]! * k, cx + nx * o * k, cy - ny * o * k);
      const disc = (r: number) => {
        g.beginPath();
        g.arc(0, 0, r, 0, TAU);
      };
      // ขอบหนา: แผ่นซ้อนจากด้านไกลมาใกล้ + เส้นหยักรอบขอบ
      const steps = 10;
      for (let i = 0; i < steps; i++) {
        const o = sg * COIN_HALF * (-1 + (2 * i) / (steps - 1));
        const gold = o > 0;
        plane(o);
        disc(1);
        g.fillStyle = gold ? '#8f560a' : '#566178';
        g.fill();
        g.lineWidth = 0.035;
        g.strokeStyle = gold ? '#ffd866' : '#e3e9f5';
        g.setLineDash([TAU / 144, TAU / 144]);
        disc(0.985);
        g.stroke();
        g.setLineDash([]);
      }
      plane(sg * COIN_HALF);
      g.save();
      disc(1);
      g.clip();
      g.scale(1, -sg);
      g.drawImage(faces[sg > 0 ? 0 : 1]!, -1, -1, 2, 2);
      // แสงตกกระทบ + แถบวาวเลื่อนตามทิศหน้าเหรียญ (วาดในพิกัดจอ)
      const lx = nx * sg;
      const ly = ny * sg;
      const lit = ly * 0.6 + nz * sg * 0.62 - lx * 0.25;
      g.setTransform(1, 0, 0, 1, cx, cy);
      g.fillStyle = `rgba(24,12,52,${clamp(0.42 - 0.55 * lit, 0, 0.45)})`;
      g.fillRect(-1.2 * k, -1.2 * k, 2.4 * k, 2.4 * k);
      g.rotate(-0.5);
      const sweep = t > COIN.faced - 120 ? -2.6 + ((t - COIN.faced + 120) / 640) * 5.2 : 0;
      const bx = (lx * 2.4 + ly * 1.8 - 0.5 + sweep) * k;
      const bw = 0.5 * k;
      const b = g.createLinearGradient(bx - bw, 0, bx + bw, 0);
      b.addColorStop(0, 'rgba(255,255,255,0)');
      b.addColorStop(0.5, 'rgba(255,255,255,0.62)');
      b.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = b;
      g.fillRect(bx - bw, -1.4 * k, bw * 2, 2.8 * k);
      g.restore();
      g.setTransform(1, 0, 0, 1, 0, 0);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <canvas ref={ref} data-coin-2d className="pointer-events-none absolute inset-0 h-full w-full" />;
}

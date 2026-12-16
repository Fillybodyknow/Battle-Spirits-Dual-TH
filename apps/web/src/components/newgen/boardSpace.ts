/**
 * NewGen: พิกัดของกระดาน (แผน docs/plans/threejs-board/ ขั้น 2)
 * - "ระนาบกระดาน" = พิกัด px ภายใน .board-tilt ก่อนเอียง (layout ของ DOM เดิมเป็นต้นทางตำแหน่ง)
 * - full: เมทริกซ์ระนาบ → px ของ host (รวมย่อกระดาน BoardFit / จอสั่น / ซูมกระแทก + เอียงกระดาน CSS perspective rotateX ทั้งช่วง transition)
 *   = ฉาก WebGL เอียงด้วยเมทริกซ์เดียวกับ CSS ทุกพิกเซล (กล้อง orthographic + เมทริกซ์ projective ในวัตถุ)
 * - toPlane: px บนจอ → ระนาบ (homography ผกผันของ full ที่ z = 0) ใช้หาตำแหน่งการ์ด DOM ในระนาบ
 */

export type BoardSpace = {
  /** ระนาบกระดาน → px ของ host (y ลง) */
  full: DOMMatrix;
  /** px ของ host → ระนาบ */
  toPlane: (x: number, y: number) => [number, number];
  /** อัตราย่อรวมด้านนอก (BoardFit ฯลฯ) */
  k: number;
  tiltEl: HTMLElement;
};

/** อ่านค่า px แรก/สองจาก "x y" ของ transform-origin */
function origin(s: string): [number, number] {
  const [a, b] = s.split(" ");
  return [parseFloat(a ?? "0") || 0, parseFloat(b ?? "0") || 0];
}

const csCache = new WeakMap<Element, CSSStyleDeclaration>();
/** getComputedStyle แบบเก็บอ็อบเจกต์ไว้ (อ็อบเจกต์เป็นแบบ live: อ่านค่าใหม่ได้ทุกเฟรม ไม่ต้องสร้างใหม่) */
export function cs(el: Element): CSSStyleDeclaration {
  let c = csCache.get(el);
  if (!c) {
    c = getComputedStyle(el);
    csCache.set(el, c);
  }
  return c;
}

export function boardSpace(hostRect: DOMRect): BoardSpace | null {
  const tiltEl = document.querySelector<HTMLElement>(".board-tilt");
  const parent = tiltEl?.parentElement;
  if (!tiltEl || !parent || parent.offsetWidth === 0) return null;
  const pr = parent.getBoundingClientRect();
  const k = pr.width / parent.offsetWidth;
  const st = cs(tiltEl);
  const tr = st.transform;
  const M = tr && tr !== "none" ? new DOMMatrix(tr) : new DOMMatrix();
  const [ox, oy] = origin(st.transformOrigin);
  // .board-tilt เต็มกล่องแม่ (data-shake: flex-col มีลูกเดียว) = มุมซ้ายบนของระนาบตรงกับมุมของกล่องแม่บนจอ
  const full = new DOMMatrix()
    .translate(pr.left - hostRect.left, pr.top - hostRect.top)
    .scale(k, k, 1)
    .translate(ox, oy)
    .multiply(M)
    .translate(-ox, -oy);
  // homography ของระนาบ z = 0: [X Y W] = H [x y 1]
  const h = [
    full.m11,
    full.m21,
    full.m41,
    full.m12,
    full.m22,
    full.m42,
    full.m14,
    full.m24,
    full.m44,
  ];
  const [a, b, c, d, e, f, g, i, j] = h as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const A = e * j - f * i;
  const B = -(d * j - f * g);
  const C = d * i - e * g;
  const det = a * A + b * B + c * C;
  const inv = [
    A,
    -(b * j - c * i),
    b * f - c * e,
    B,
    a * j - c * g,
    -(a * f - c * d),
    C,
    -(a * i - b * g),
    a * e - b * d,
  ].map((v) => v / (det || 1));
  const toPlane = (x: number, y: number): [number, number] => {
    const X = inv[0]! * x + inv[1]! * y + inv[2]!;
    const Y = inv[3]! * x + inv[4]! * y + inv[5]!;
    const W = inv[6]! * x + inv[7]! * y + inv[8]!;
    return [X / W, Y / W];
  };
  return { full, toPlane, k, tiltEl };
}

/** ค่าที่สะสมจาก element ขึ้นไปจนถึง .board-tilt (ไม่รวม): ความทึบ, มุมหมุน (องศา), อัตราย่อ, ความสว่าง (filter brightness) */
export type Chain = {
  opacity: number;
  rot: number;
  scale: number;
  bright: number;
  hidden: boolean;
};

const chainCache = new WeakMap<Element, Element[]>();
function ancestors(el: Element, stop: Element): Element[] {
  let list = chainCache.get(el);
  if (list && list.every((x) => x.isConnected)) return list;
  list = [];
  for (let a: Element | null = el; a && a !== stop; a = a.parentElement)
    list.push(a);
  chainCache.set(el, list);
  return list;
}

const BRIGHT = /brightness\(([\d.]+)\)/;
type Own = { op: number; rot: number; scale: number; bright: number };
/**
 * ค่าของ element แต่ละตัว (ไม่รวมบรรพบุรุษ) จำไว้ภายในเฟรมเดียว: การ์ดหลายใบมีบรรพบุรุษร่วมกัน (แถว / แผ่นสนาม / กระดาน)
 * อ่าน getComputedStyle + แปลง transform ซ้ำทุกใบ = หนักบนมือถือ (วัดบน vivo: chainOf ~5% ของเวลาทั้งฉากโจมตี)
 * ล้างเองหลังงานที่ทำต่อเนื่องจบ (microtask) = เฟรมถัดไปอ่านใหม่เสมอ
 */
const ownMemo = new Map<Element, Own>();
function ownOf(a: Element): Own {
  let o = ownMemo.get(a);
  if (o) return o;
  if (ownMemo.size === 0) queueMicrotask(() => ownMemo.clear());
  const s = cs(a);
  o = { op: 1, rot: 0, scale: 1, bright: 1 };
  const op = parseFloat(s.opacity);
  if (!Number.isNaN(op)) o.op = op;
  if (s.rotate && s.rotate !== "none") o.rot += parseFloat(s.rotate) || 0;
  if (s.scale && s.scale !== "none") o.scale *= parseFloat(s.scale) || 1;
  const t = s.transform;
  if (t && t !== "none") {
    const m = new DOMMatrixReadOnly(t);
    o.rot += (Math.atan2(m.b, m.a) * 180) / Math.PI;
    o.scale *= Math.hypot(m.a, m.b);
  }
  const f = s.filter;
  if (f && f !== "none") {
    const mb = BRIGHT.exec(f);
    if (mb) o.bright *= parseFloat(mb[1]!) || 1;
  }
  ownMemo.set(a, o);
  return o;
}
export function chainOf(el: Element, stop: Element): Chain {
  const out: Chain = { opacity: 1, rot: 0, scale: 1, bright: 1, hidden: false };
  const first = cs(el);
  if (first.visibility === "hidden" || first.display === "none")
    out.hidden = true;
  for (const a of ancestors(el, stop)) {
    const o = ownOf(a);
    out.opacity *= o.op;
    out.rot += o.rot;
    out.scale *= o.scale;
    out.bright *= o.bright;
  }
  if (out.opacity < 0.005) out.hidden = true;
  return out;
}

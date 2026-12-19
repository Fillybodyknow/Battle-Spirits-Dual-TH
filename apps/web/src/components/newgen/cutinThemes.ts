/**
 * ธีมประจำสีของ Cut-in แบบ NewGen (CutIn3D.tsx) · ธีมเดิมของแบบ Legacy (Fx.tsx CutInTheme)
 * - การ์ด + พลังธาตุที่ก่อตัว/ระเบิดรอบการ์ด = 3 มิติ (โลก) · **ฉากหลัง = ภาพแบน 2D เต็มจอ** ติดกล้อง ไม่ขยับตามมุมกล้อง
 *   (เจ้าของโปรเจกต์ 2026-12-18: พื้นเอียง 3 มิติไม่เข้ากัน · ขอฉากหลังแบน · โปร่งให้เห็นสนาม) → ชั้นแบน = screenPlane / camera-space sprites
 * - จังหวะหลังทุบตามคลิปอ้างอิงของเจ้าของโปรเจกต์ (ทุกธาตุโครงเดียวกัน · เวลาอ้างอิง "a" นับจากทุบ ยืดตามความยาวฉาก):
 *   a 0 สายฟ้าขาวครั้งที่ 1 · 0–250 ธาตุบานหลังตัว · 50–450 เส้นพลังโค้งโคจรรอบตัว · ~370 สายฟ้าครั้งที่ 2 (พีค)
 *   · 420–800 เส้นโค้งเหวี่ยงออกนอกจอ · 450–จบ ธาตุพาดผ่านจอแล้วจาง
 * - แต่ละธีม: สีฉากหลัง/แสงขอบ/สีรอยก่อตัว + build(ctx) คืน frame(t, dt) ที่ขยับของของธีมเอง (การ์ด กล้อง แสงวาบ = CutIn3D)
 */
import type * as THREE_NS from "three";
import { Bolts, clamp01, easeIn, easeOut, GLSL_NOISE, glowBlend, makeCrescent, makeRibbon, Sprites, span, type Part, type Ramp, type Strip, type Textures } from "./cutinKit";
import type { Three } from "./Stage";

export type ThemeCtx = {
  THREE: Three;
  scene: THREE_NS.Scene;
  /** ชั้นแบนเต็มจอติดกล้องนี้ (camera.add) · พิกัดใน camera space (z ลบ = หน้ากล้อง) */
  camera: THREE_NS.PerspectiveCamera;
  tex: Textures;
  /** สุ่มแบบกำหนดได้ */
  r: () => number;
  /** ความยาวฉาก / จังหวะทุบ (ms) */
  dur: number;
  S: number;
  special: boolean;
  /** จำนวนอนุภาคตามระดับกราฟิก */
  n: (full: number) => number;
  /** ขนาดภาพการ์ด (ครึ่งกว้าง/ครึ่งสูง) + จุดกลางแนวตั้ง ในหน่วยโลก · ภาพโหลดเสร็จแล้วค่าเปลี่ยนได้ = เรียกทุกเฟรม */
  frame: () => { hw: number; hh: number; cy: number };
  /**
   * จังหวะพิเศษจากฉากที่เรียกธีม (ตอนนี้ IDOL ใช้: ฉาก ON STAGE! X-Rare · newgen/OnStage3D)
   * dim(t) 0..1 = ไฟเวทีดับ (สปอตไลต์/หมอก/พื้นเวที) · unify(t) 0..1 = ไฟเชียร์ทั้งฮอลล์เปลี่ยนเป็นสีเดียวกันแล้วโบกพร้อมกัน
   */
  cue?: { dim?: (t: number) => number; unify?: (t: number) => number };
};

export type ThemeRun = {
  /** t = ms ตั้งแต่เริ่มฉาก · dt = ms ตั้งแต่เฟรมก่อน · คืนค่าแสงขอบการ์ดของเฟรมนี้ (0..1+) + แสงวาบเพิ่ม (สายฟ้าครั้งที่ 2) */
  frame: (t: number, dt: number) => { rim: number; flash?: number };
  dispose: () => void;
};

export type Theme3D = {
  /** สีกลางฉากหลัง / ขอบฉาก / แสงขอบการ์ด / แสงวาบตอนทุบ / แสงเรืองหลังการ์ด */
  back: string;
  edge: string;
  rim: string;
  flash: string;
  glow: string;
  /** ความทึบฉากหลัง [กลาง, ขอบ] (ไม่ใส่ = 0.68 / 0.86 · ธีมที่ต้องเห็นสนามชัดใส่น้อยลง) */
  backAlpha?: [number, number];
  /** ความแรงแสงเรืองหลังการ์ด (ไม่ใส่ = 1 · ธีมที่ไม่อยากให้ทั้งจอถูกย้อมสีใส่น้อยลง) */
  glowAmt?: number;
  /** ก่อตัว: สีแถบเรืองตรงรอยที่ภาพกำลังเผย / ความคล้ำของรอย (ไฟ = ไหม้) */
  reveal: { burn: string; char: number; mode?: "burn" | "water" | "ice" };
  /** จังหวะการ์ดโผล่ + กระแทกของธาตุนี้ (ไม่ใส่ = แบบไฟ) */
  slam?: SlamStyle;
  build: (c: ThemeCtx) => ThemeRun;
};

/**
 * จังหวะโผล่/กระแทกของการ์ด · CutIn3D อ่านค่านี้
 * (เจ้าของโปรเจกต์ 2026-12-18: **จังหวะโผล่ต่างกันชัดตามธาตุ · จังหวะกระแทกต่างกันแค่เล็กน้อย** → ธาตุใหม่ใช้ `...IMPACT` แล้วปรับนิดเดียว)
 * - emerge(c, t) = ท่าการ์ดตอนโผล่ (c = 0..1 ถึงจุดทุบ · t = ms) · ต้องจบที่ท่าปกติ (ทุกค่า 0 · sx/sy 1) ตอน c = 1
 *   ให้ดูมีชีวิต: แบ่งช่วง (รอ/เตรียม → เคลื่อน → เกิน/ย่อตัวก่อนทุบ) + ยืด-หดตามความเร็ว + ส่ายเล็ก ๆ (เจ้าของโปรเจกต์: "ไม่แข็งเกินไป")
 * - keys = ขนาดการ์ดหลังทุบ [สัดส่วนของความยาวฉาก, ขนาด]
 * - kick = ท่าดีดหลังทุบ: osc > 0 = โยกแบบหน่วง (sin × exp) · osc 0 = พุ่งครั้งเดียวแล้วกลับ (ถึงสุดที่ ms)
 * - shake = กล้องสั่น (fx/fy = ความถี่แกน x/y ต่อ ms · ax/ay = น้ำหนักแกน · roll = หมุน)
 * - flash / bright = แสงวาบทั้งจอ / ความสว่างการ์ดตอนทุบ (ค่าเริ่ม, ms ที่จางลง)
 */
export type Pose = { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; sx?: number; sy?: number };
export type SlamStyle = {
  emerge: (c: number, t: number) => Pose;
  keys: [number, number][];
  kick?: { x?: number; z?: number; rz?: number; ms: number; osc: number };
  shake: { ms: number; amp: number; fx: number; fy: number; ax: number; ay: number; roll: number };
  flash: [number, number];
  bright: [number, number];
  /** การ์ดนิ่งตอนทุบ: ไม่ส่ายเล็ก ๆ หลังทุบ (ใช้คู่กับ keys เรียบ / ไม่มี kick / shake.amp 0) */
  steady?: boolean;
};

/** จังหวะกระแทกกลาง (ทุกธาตุ): พุ่งเข้าหากล้องสั้น ๆ · ขยายเกินแล้วเด้งกลับ · กล้องสั่น · วาบ */
const IMPACT = {
  keys: [
    [0, 0.88],
    [0.03, 1.08],
    [0.07, 0.98],
    [0.12, 1.02],
    [0.2, 1],
  ] as [number, number][],
  kick: { z: 0.22, ms: 60, osc: 0 },
  shake: { ms: 460, amp: 0.075, fx: 0.11, fy: 0.137, ax: 1, ay: 0.7, roll: 0.45 },
  flash: [0.45, 100] as [number, number],
  bright: [0.9, 110] as [number, number],
};

/** ย่อตัวนิดหนึ่งก่อนทุบ (สูดพลัง) → 1 ตอนทุบ */
const inhale = (c: number) => 1 - 0.035 * Math.sin(span(c, 0.86, 1) * Math.PI);

/**
 * การ์ด "เกิด" กลางฉาก (เจ้าของโปรเจกต์ 2026-12-18: ไม่ลอยมาจากที่อื่น · ต่างกันที่วัตถุดิบของธาตุ = ธีม + ลายเผยภาพ)
 * ท่าการ์ดจึงขยับแค่เล็กน้อยให้ดูมีชีวิต: ไฟ = สั่นระริกตามเปลวไฟ · น้ำ = โยกตามระลอกน้ำ · ทุกธาตุย่อตัวนิดหนึ่งก่อนทุบ
 */
export const SLAM_FIRE: SlamStyle = {
  ...IMPACT,
  emerge: (c, t) => {
    const flick = Math.sin(t * 0.031) * Math.sin(t * 0.019 + 1.3);
    const k = inhale(c);
    return { rz: 0.006 * flick * c, sx: k, sy: k * (1 + 0.008 * flick * c) };
  },
};

export const SLAM_WATER: SlamStyle = {
  ...IMPACT,
  emerge: (c, t) => {
    const w = Math.sin(t * 0.012) * c;
    const k = inhale(c);
    return { rz: 0.012 * Math.sin(t * 0.007) * c, sx: k * (1 + 0.012 * w), sy: k * (1 - 0.012 * w) };
  },
  kick: { rz: -0.025, ms: 260, osc: 0.022 },
  shake: { ...IMPACT.shake, fx: 0.085, fy: 0.105 },
};

const R = (r: () => number, a: number, b: number) => a + r() * (b - a);

/** เวลาหลังทุบ (ms จริง) → เวลาอ้างอิงของคลิป (a) · ฉากยาวกว่าคลิป = ยืดออก (ไม่เกิน 1.6 เท่า) */
export function refClock(S: number, dur: number) {
  const k = Math.min(1.6, Math.max(1, (dur * 0.86 - S) / 1300));
  return (t: number) => (t - S) / k;
}

// ---------------------------------------------------------------- ชั้นแบนเต็มจอ

/** ครึ่งความสูง/กว้างของภาพที่ระยะ z หน้ากล้อง */
export function viewAt(camera: THREE_NS.PerspectiveCamera, z: number) {
  const hh = z * Math.tan(((camera.fov / 2) * Math.PI) / 180);
  return { hh, hw: hh * camera.aspect };
}

const PLANE_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/**
 * แผ่นภาพแบนเต็มจอติดกล้องที่ระยะ z (หลังการ์ด) · บวกแสง (additive) ทับฉากหลังสีพื้น (opaque = ทับแบบปกติ)
 * uniform ที่ใส่ให้เอง: uAspect (กว้าง/สูง) · uC = กลางการ์ดบนจอ (uv 0..1) · fit() เรียกทุกเฟรม
 */
function screenPlane(THREE: Three, camera: THREE_NS.PerspectiveCamera, frag: string, uniforms: Record<string, { value: unknown }>, z: number, order = -9, opaque = false) {
  const u = { ...uniforms, uAspect: { value: 1 }, uC: { value: new THREE.Vector2(0.5, 0.5) } };
  // opaque = ทับแบบปกติ (บังสนามได้ · เช่นผ้าไหมม่วงทึบ) · ไม่งั้น = บวกแสง
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: PLANE_VERT, fragmentShader: frag, transparent: true, depthWrite: false, depthTest: false, ...(opaque ? { blending: THREE.NormalBlending } : glowBlend(THREE)) });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.position.z = -z;
  mesh.renderOrder = order;
  camera.add(mesh);
  const v = new THREE.Vector3();
  return {
    mesh,
    u,
    fit: () => {
      const { hh, hw } = viewAt(camera, z);
      mesh.scale.set(hw * 2.04, hh * 2.04, 1);
      u.uAspect.value = camera.aspect;
      // กลางการ์ด (จุดกำเนิดของโลก) บนจอ
      v.set(0, 0, 0).project(camera);
      u.uC.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5);
    },
  };
}

/** แผ่นภาพในโลก (หลังการ์ด) หันหากล้อง · บวกแสง · การ์ดบังได้ */
function worldPlane(THREE: Three, frag: string, uniforms: Record<string, { value: unknown }>, w: number, h: number, order = -3) {
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: PLANE_VERT, fragmentShader: frag, transparent: true, depthWrite: false, depthTest: true, ...glowBlend(THREE) });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.renderOrder = order;
  return { mesh, mat };
}

/**
 * เส้นพลังโค้งโคจรรอบการ์ด (ทุกธาตุใช้ได้ · ตามคลิปอ้างอิง): วงรีเอียง (ส่วนหน้าผ่านหน้าการ์ด ส่วนหลังถูกการ์ดบัง)
 * ค่อย ๆ วาดตัวเองยาวขึ้น → โคจร → เหวี่ยงออกนอกจอ (fling) แล้วจาง
 */
type Orbit = {
  s: Strip;
  t0: number;
  phi: number;
  spd: number;
  rad: number;
  k: number;
  depth: number;
  roll: number;
  len: number;
  w: number;
  fling: number;
  far: number;
  yo: number;
};

function orbitPoints(o: Orbit, a: number, buf: Float32Array, m: number) {
  const age = a - o.t0;
  const grow = easeOut(span(age, 0, 220));
  const fl = easeIn(span(a, o.fling, o.fling + 380));
  const rad = o.rad * (0.75 + 0.25 * easeOut(span(age, 0, 320))) + o.far * fl;
  const head = o.phi + o.spd * age * (1 + 0.8 * fl);
  const L = o.len * (0.25 + 0.75 * grow);
  const cr = Math.cos(o.roll);
  const sr = Math.sin(o.roll);
  for (let i = 0; i < m; i++) {
    const b = head - L * (1 - i / (m - 1)) * Math.sign(o.spd);
    const x = Math.cos(b) * rad;
    const y = Math.sin(b) * rad * o.k;
    const z = Math.sin(b) * rad * o.depth;
    buf[i * 3] = x * cr - y * sr;
    buf[i * 3 + 1] = x * sr + y * cr + o.yo;
    buf[i * 3 + 2] = z;
  }
  return { op: span(age, 0, 90) * (1 - span(a, o.fling + 200, o.fling + 480)) };
}

// ---------------------------------------------------------------- ไฟ (แดง)

/** ฉากหลังไฟ (แบน · โปร่ง): แสงอุ่นรอบการ์ด + เส้นแดงบางพาดแนวนอน (ช่วงต้น) + วาบตอนทุบ */
const FIRE_BACK = /* glsl */ `
uniform float uTime;
uniform float uHeat;
uniform float uLines;
uniform float uFlash;
uniform float uAspect;
uniform vec2 uC;
varying vec2 vUv;
${GLSL_NOISE}
void main() {
  vec2 p = (vUv - uC) * vec2(uAspect, 1.0);
  float r = length(p);
  vec3 c = vec3(0.42, 0.07, 0.0) * uHeat * exp(-r * 1.7);
  // เส้นแดงบาง: แถวสุ่ม เส้นขาดเป็นช่วง ไหลไปขวา
  float row = floor(vUv.y * 120.0);
  float on = step(0.9, hash(vec2(row, 3.1)));
  float seg = smoothstep(0.55, 0.75, noise(vec2(vUv.x * 4.0 * uAspect - uTime * 0.0016 + row * 7.0, row)));
  float thin = 1.0 - abs(fract(vUv.y * 120.0) - 0.5) * 2.0;
  c += vec3(0.75, 0.06, 0.02) * on * seg * thin * uLines;
  c += vec3(1.0, 0.5, 0.2) * uFlash * exp(-r * 2.4);
  gl_FragColor = vec4(c, 1.0);
}`;

/** ไฟบานหลังตัวการ์ด (ลายพู่กัน): ลิ้นไฟรอบทิศ ยาวขึ้นด้านบน · แกนเหลืองขาว → ส้ม → แดงที่ปลาย · มีร่องมืดแบบฝีแปรง */
const FIRE_BLOOM = /* glsl */ `
uniform float uGrow;
uniform float uTime;
uniform float uOp;
uniform float uSeed;
varying vec2 vUv;
${GLSL_NOISE}
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float r = length(p * vec2(1.0, 0.9));
  vec2 d = p / (r + 1e-4);
  float n = fbm(d * 2.3 + vec2(uSeed, -uTime * 0.0009));
  float n2 = fbm(d * 5.5 + p * 1.2 + vec2(-uTime * 0.0017, uSeed));
  float up = 0.5 + 0.5 * d.y;
  float reach = uGrow * (0.18 + 0.62 * n * n * 1.6 + 0.22 * n2 + 0.14 * up);
  float a = 1.0 - smoothstep(reach * 0.7, reach, r);
  float heat = 1.0 - smoothstep(0.0, max(reach, 0.01), r);
  vec3 c = mix(vec3(0.7, 0.07, 0.01), vec3(1.0, 0.45, 0.05), smoothstep(0.08, 0.5, heat));
  c = mix(c, vec3(1.0, 0.82, 0.4), smoothstep(0.6, 0.98, heat));
  float gaps = fbm(vec2(d.x * 3.0 + r * 2.5, d.y * 3.0 - r * 2.5 - uTime * 0.0012) + uSeed);
  a *= 0.25 + 0.85 * smoothstep(0.38, 0.62, gaps);
  gl_FragColor = vec4(c, clamp(a, 0.0, 1.0) * uOp);
}`;

/** ควันไฟแดงไหลผ่านจอแนวนอน (ลายพู่กัน · ท้ายฉาก): แถบควันยืดยาว ไหลไปขวา ขอบเป็นเส้นขนแปรง · หนาที่ข้างจอ บางกลางจอ */
const FIRE_SMOKE = /* glsl */ `
uniform float uTime;
uniform float uAmt;
uniform float uAspect;
uniform vec2 uC;
varying vec2 vUv;
${GLSL_NOISE}
void main() {
  vec2 q = vUv * vec2(uAspect, 1.0);
  vec2 s = vec2(q.x * 0.9 - uTime * 0.00042, q.y * 3.6);
  float w = fbm(s + vec2(fbm(s * 0.8 + uTime * 0.00015) * 1.6, 0.0));
  float band = smoothstep(0.54, 0.66, w);
  float f = noise(vec2(q.x * 2.5 - uTime * 0.0006, q.y * 46.0));
  band *= 0.4 + 0.75 * f;
  vec2 p = (vUv - uC) * vec2(uAspect, 1.0);
  float side = 0.35 + 0.65 * smoothstep(0.12, 0.6, abs(p.x));
  vec3 c = mix(vec3(0.6, 0.06, 0.01), vec3(1.0, 0.38, 0.06), smoothstep(0.66, 0.9, w));
  gl_FragColor = vec4(c, band * uAmt * side);
}`;

const FLAME_RING: Ramp = [
  [1, 1, 0.85, 1],
  [1, 0.8, 0.3, 0.85],
  [1, 0.4, 0.05, 0.55],
  [0.5, 0.08, 0.01, 0],
];
const EMBER: Ramp = [
  [1, 1, 0.8, 1],
  [1, 0.7, 0.25, 1],
  [1, 0.35, 0.05, 0.8],
  [0.6, 0.1, 0.02, 0],
];

/**
 * ไฟ (ปรับตามคลิปอ้างอิง 2026-12-18):
 * ชาร์จ = กรอบการ์ดเปล่าเรือง · เปลวไฟ 3 สายหมุนวนรอบแล้วรัดเข้าหากรอบ · ภาพเผยจากขอบแบบกระดาษไหม้ (เจ้าของโปรเจกต์ OK แล้ว)
 * ทุบ = สายฟ้าขาว + ไฟบานหลังการ์ด (ลายพู่กัน) + สะเก็ดไฟ · ริบบิ้นไฟเสี้ยวโคจรรอบการ์ด · สายฟ้าครั้งที่ 2
 * → ริบบิ้นเหวี่ยงออกนอกจอ → ควันแดงไหลผ่านจอแล้วจาง · ฉากหลัง = แสงอุ่นจาง ๆ (ไม่มีลาวาแล้ว)
 */
export const FIRE: Theme3D = {
  slam: SLAM_FIRE,
  back: "#4a1206",
  edge: "#050101",
  rim: "#ff7a1a",
  flash: "#ffb070",
  glow: "#ff6a1a",
  reveal: { burn: "#ffa23a", char: 0.75 },
  build: ({ THREE, scene, camera, tex, r, dur, S, special, n, frame }) => {
    const A = refClock(S, dur);
    const bg = screenPlane(THREE, camera, FIRE_BACK, { uTime: { value: 0 }, uHeat: { value: 0 }, uLines: { value: 0 }, uFlash: { value: 0 } }, 9);
    const fu = bg.u as unknown as Record<"uTime" | "uHeat" | "uLines" | "uFlash", { value: number }>;
    const smoke = screenPlane(THREE, camera, FIRE_SMOKE, { uTime: { value: 0 }, uAmt: { value: 0 } }, 8, -8);
    const su = smoke.u as unknown as Record<"uTime" | "uAmt", { value: number }>;
    // ไฟบานหลังการ์ด (โลก)
    const bloomU = { uGrow: { value: 0 }, uTime: { value: 0 }, uOp: { value: 0 }, uSeed: { value: r() * 50 } };
    const bloom = worldPlane(THREE, FIRE_BLOOM, bloomU, 2.7, 2.7);
    bloom.mesh.position.set(0, -0.08, -0.45);
    scene.add(bloom.mesh);
    // ริบบิ้นไฟเสี้ยวโคจร
    const orbits: Orbit[] = [];
    const nRib = special ? 7 : 5;
    for (let i = 0; i < nRib; i++) {
      const s = makeRibbon(THREE, "#fff2b0", "#ff8a14", "#b01204", r() * 40 + i * 9);
      scene.add(s.mesh);
      const dir = i % 2 ? -1 : 1;
      orbits.push({
        s,
        t0: 30 + i * (special ? 55 : 70) + R(r, 0, 40),
        phi: (i / nRib) * Math.PI * 2 + R(r, -0.4, 0.4),
        spd: dir * R(r, 0.0042, 0.0065),
        rad: R(r, 0.68, 0.9),
        k: R(r, 1.05, 1.35),
        depth: R(r, 0.45, 0.8),
        roll: R(r, -0.45, 0.45),
        len: R(r, 1.5, 2.3),
        w: R(r, 0.15, 0.24),
        fling: R(r, 400, 470),
        far: R(r, 1.3, 2.0),
        yo: R(r, -0.12, 0.02),
      });
    }
    const M = 36;
    const buf = new Float32Array(M * 3);
    const bolts = new Bolts(THREE, scene, r, "#a8e4ff");
    // อนุภาคโลก (รอบการ์ด)
    const fire = new Sprites(THREE, tex.soft, 600, true, 3);
    const sparks = new Sprites(THREE, tex.soft, 500, true, 5);
    scene.add(fire.mesh, sparks.mesh);
    // ถ่านไฟลอย (ติดกล้อง)
    const embers = new Sprites(THREE, tex.soft, 400, true, 4);
    camera.add(embers.mesh);
    const end = dur * 0.86;
    let burst = false;
    let zap2 = 0;
    const acc = { ember: 0 };
    // ถ่านไฟลอยขึ้นจากขอบล่างจอ (บางลูกใกล้กล้อง = ใหญ่ เบลอ ผ่านหน้าการ์ด)
    const ember = () => {
      const near = r() < 0.15;
      const z = near ? R(r, 1.4, 2.2) : R(r, 4, 8);
      const { hh, hw } = viewAt(camera, z);
      embers.add({ x: R(r, -hw, hw), y: R(r, -hh * 1.05, hh * 0.3), z: -z, vx: R(r, 0.02, 0.15) * z, vy: R(r, 0.1, 0.3) * z, life: R(r, 1200, 2400), s0: R(r, 0.01, 0.02) * z, s1: 0.003 * z, drag: 0.3, wob: 0.05 * z, stretch: 0.5, ramp: EMBER });
    };
    const boom = () => {
      // สะเก็ดไฟพุ่ง (บางเส้นพุ่งเข้าหากล้อง)
      for (let i = 0; i < n(special ? 150 : 100); i++) {
        const th = r() * Math.PI * 2;
        const ph = R(r, -0.6, 1.1);
        const sp = R(r, 2.5, 7);
        sparks.add({ x: 0, y: R(r, -0.3, 0.1), z: 0, vx: Math.cos(th) * Math.cos(ph) * sp, vy: Math.sin(ph) * sp, vz: Math.sin(th) * Math.cos(ph) * sp + (r() < 0.25 ? R(r, 1, 3) : 0), life: R(r, 450, 1100), s0: R(r, 0.02, 0.04), s1: 0.007, drag: 2.4, gy: -1.2, stretch: 0.12, ramp: EMBER });
      }
      bolts.zap(6, 0.6, 1.7);
    };
    return {
      frame: (t, dt) => {
        bg.fit();
        smoke.fit();
        fu.uTime.value = t;
        su.uTime.value = t;
        bloomU.uTime.value = t;
        const charge = span(t, 0, S);
        const after = t - S;
        const a = A(t);
        const out = span(t, end, dur);
        let flash = 0;
        // ฉากหลัง: แสงอุ่นรอบการ์ด · เส้นแดงพาดช่วงต้น · วาบตอนทุบ
        if (after < 0) {
          fu.uHeat.value = 0.2 + 0.45 * charge * charge;
          fu.uLines.value = 0.6 * charge;
        } else {
          fu.uHeat.value = (0.35 + 0.6 * Math.exp(-a / 300) + 0.15 * span(a, 300, 700) - 0.2 * span(a, 800, 1300)) * (1 - out);
          fu.uLines.value = 0.6 * (1 - span(a, 300, 600));
          fu.uFlash.value = 0.6 * Math.max(0, 1 - after / 200);
        }
        // เปลวไฟ 3 สายหมุนรอบการ์ดตอนชาร์จ (ระนาบเดียวกับการ์ด) วงแคบลงจนแนบกรอบตอนทุบ · ทิ้งหางไฟ + สะเก็ด
        if (after < 0) {
          const c = charge;
          const tight = easeOut(c);
          // วงไฟรัดเข้าจนพอดีกรอบภาพการ์ด (ภาพวาดครึ่งบน = แผ่นกว้างกว่าการ์ด)
          const fr = frame();
          const rx = fr.hw * 2.9 + (fr.hw * 1.12 - fr.hw * 2.9) * tight;
          const ry = fr.hh * 2.5 + (fr.hh * 1.12 - fr.hh * 2.5) * tight;
          const cy = fr.cy;
          const per = Math.max(1, Math.round((n(special ? 1500 : 1150) * dt) / 1000 / 3));
          for (let h = 0; h < 3; h++) {
            const a0 = t * 0.0105 + (h * Math.PI * 2) / 3;
            for (let i = 0; i < per; i++) {
              const an = a0 - (i / per) * 0.0105 * dt;
              fire.add({ x: Math.cos(an) * rx + R(r, -0.02, 0.02), y: cy + Math.sin(an) * ry + R(r, -0.02, 0.02), z: R(r, -0.05, 0.05), vx: R(r, -0.15, 0.15), vy: R(r, 0, 0.35), life: R(r, 200, 340), s0: R(r, 0.15, 0.24) * (0.6 + 0.4 * c), s1: 0.1, drag: 1, ramp: FLAME_RING });
            }
            if (r() < 0.5) sparks.add({ x: Math.cos(a0) * rx, y: cy + Math.sin(a0) * ry, z: 0, vx: -Math.sin(a0) * 1.2 + R(r, -0.4, 0.4), vy: Math.cos(a0) * 1.2 + R(r, -0.2, 0.6), vz: R(r, -0.3, 0.6), life: R(r, 300, 600), s0: 0.025, s1: 0.006, drag: 2, gy: 0.5, stretch: 0.1, ramp: EMBER });
          }
        }
        if (!burst && t >= S) {
          burst = true;
          boom();
        }
        // สายฟ้าครั้งที่ 2 (พีค): ใหญ่กว่า + ซ้ำอีกชุดเร็ว ๆ
        if (after >= 0 && zap2 < 2 && a >= 370 + zap2 * 70) {
          bolts.zap(zap2 ? 5 : 8, 0.7, 2.3);
          zap2++;
        }
        if (after >= 0 && a >= 370 && a < 470) flash = 0.35 * (1 - (a - 370) / 100);
        // ไฟบานหลังการ์ด: บานเร็ว → ค้าง (ลิ้นไฟขยับ) → หดจาง
        if (after >= 0) {
          bloomU.uGrow.value = 0.25 + 0.75 * easeOut(span(a, 0, 260)) + 0.12 * span(a, 370, 700);
          bloomU.uOp.value = 0.72 * span(a, 0, 60) * (1 - 0.6 * span(a, 750, 1100)) * (1 - out);
        }
        // ริบบิ้นไฟเสี้ยว
        for (const o of orbits) {
          if (after < 0 || a < o.t0) {
            o.s.hide();
            continue;
          }
          const { op } = orbitPoints(o, a, buf, M);
          (o.s.mat.uniforms.uOp as { value: number }).value = op * (1 - out);
          (o.s.mat.uniforms.uTime as { value: number }).value = t;
          const fl = span(a, o.fling, o.fling + 380);
          const w = o.w * (1 + 1.6 * fl);
          o.s.set(buf, M, (u) => w * Math.sin(Math.PI * Math.pow(u, 0.75)) ** 0.8);
        }
        // ตัวปล่อยต่อเนื่อง (อัตราต่อวินาที)
        const s = dt / 1000;
        acc.ember += s * (t < end ? n(after < 0 ? 25 : 45) : 0);
        while (acc.ember >= 1) {
          acc.ember--;
          ember();
        }
        // ควันแดงไหลผ่านจอ (ท้ายฉาก)
        su.uAmt.value = after < 0 ? 0 : clamp01(span(a, 430, 650) * (1 - 0.35 * span(a, 900, 1300))) * (1 - out) * 0.95;
        for (const p of [fire, sparks, embers]) p.update(dt, t);
        bolts.update(dt);
        // แสงขอบการ์ด: ชาร์จค่อย ๆ ร้อน · ค้าง = สั่นแบบเปลวไฟ
        const flick = 0.75 + 0.25 * Math.sin(t * 0.031) * Math.sin(t * 0.017 + 1.3);
        return { rim: after < 0 ? charge * 0.6 : (0.55 + 0.6 * Math.exp(-after / 300)) * flick * (1 - out), flash };
      },
      dispose: () => {
        orbits.forEach((o) => o.s.dispose());
        bolts.dispose();
        bloom.mat.dispose();
      },
    };
  },
};

// ---------------------------------------------------------------- น้ำ (ฟ้า)

/**
 * ฉากหลังน้ำ (แบน · โปร่ง): แสงน้ำเงินลึกรอบการ์ด + เส้นความเร็วสีฟ้าพุ่งออกจากกลางการ์ด (สุ่มชุดใหม่ทุก ~90 ms)
 * + ระลอกวงน้ำขยายออกจากการ์ด (uRip1/uRip2 = อายุระลอก ms · ลบ = ยังไม่เกิด) + วาบตอนทุบ
 */
const WATER_BACK = /* glsl */ `
uniform float uTime;
uniform float uDeep;
uniform float uRays;
uniform float uFlash;
uniform float uRip1;
uniform float uRip2;
uniform float uAspect;
uniform vec2 uC;
varying vec2 vUv;
${GLSL_NOISE}
float ripple(float r, float age, float ang) {
  if (age < 0.0) return 0.0;
  float R = age * 0.0016;
  float w = 0.012 + age * 0.00003;
  float wob = 0.012 * sin(ang * 7.0 + age * 0.01);
  float ring = exp(-pow((r - R - wob) / w, 2.0)) + 0.45 * exp(-pow((r - R * 0.8 - wob) / (w * 0.7), 2.0));
  return ring * (1.0 - smoothstep(300.0, 900.0, age));
}
void main() {
  vec2 p = (vUv - uC) * vec2(uAspect, 1.0);
  float r = length(p);
  float ang = atan(p.y, p.x);
  vec3 c = vec3(0.02, 0.12, 0.38) * uDeep * exp(-r * 1.5);
  // เส้นความเร็ว: แบ่งมุมเป็นช่องแคบ · บางช่องติด · เส้นบางกลางช่อง · เริ่มห่างจากกลางการ์ดแล้วยาวออกนอกจอ
  float a01 = ang / 6.2832 + 0.5;
  float N = 220.0;
  float cell = floor(a01 * N);
  float tick = floor(uTime / 90.0);
  float h = hash(vec2(cell, tick));
  float on = step(0.955, h);
  float thin = 1.0 - smoothstep(0.0, 0.5, abs(fract(a01 * N) - 0.5) * 2.0 * (0.6 + r));
  float st = 0.18 + 0.25 * hash(vec2(cell, tick + 7.0));
  float seg = smoothstep(st, st + 0.08, r) * (1.0 - smoothstep(st + 0.5 + h * 0.6, st + 0.7 + h * 0.6, r));
  c += vec3(0.2, 0.7, 1.0) * on * thin * seg * uRays;
  c += vec3(0.35, 0.8, 1.0) * (ripple(r, uRip1, ang) + 0.8 * ripple(r, uRip2, ang + 2.0));
  c += vec3(0.55, 0.85, 1.0) * uFlash * exp(-r * 2.4);
  gl_FragColor = vec4(c, 1.0);
}`;

/**
 * วังน้ำวนหลังการ์ด (ลายพู่กัน · ตัวเอกของธีมน้ำ): แขนเกลียวลอการิทึมหลายแขน หมุนเร็วที่กลาง ช้าที่ขอบ
 * สว่างเป็นวงรอบการ์ด (กลางมืดกว่า = อ่านเป็นน้ำวนล้อมตัว) · uTwist = เกลียวแน่นตอนชาร์จ → คลายออกหลังทุบ
 */
const WATER_SWIRL = /* glsl */ `
uniform float uGrow;
uniform float uTime;
uniform float uOp;
uniform float uSeed;
uniform float uSpin;
varying vec2 vUv;
${GLSL_NOISE}
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float r = length(p * vec2(1.0, 0.9));
  float ang = atan(p.y, p.x);
  float lr = log(r + 0.02);
  float arm = ang * 4.0 + lr * 9.0 + uSpin;
  float pert = fbm(vec2(ang * 1.5 + uSeed, lr * 3.0 - uTime * 0.001)) * 2.2;
  float s = sin(arm + pert);
  float strand = smoothstep(0.1, 0.85, s);
  float fib = noise(vec2(arm * 6.0, r * 40.0));
  float reach = uGrow * (0.85 + 0.2 * fbm(vec2(ang * 2.0, uSeed)));
  float edge = 1.0 - smoothstep(reach * 0.75, reach, r);
  float ring = smoothstep(0.12, 0.5, r / max(reach, 0.01));
  float a = edge * (0.15 + 0.85 * strand * (0.55 + 0.45 * fib)) * (0.35 + 0.65 * ring);
  float crest = smoothstep(0.75, 1.0, s) * ring;
  vec3 c = mix(vec3(0.01, 0.06, 0.28), vec3(0.04, 0.32, 0.9), strand);
  c = mix(c, vec3(0.5, 0.92, 1.0), crest * 0.85);
  gl_FragColor = vec4(c, clamp(a, 0.0, 1.0) * uOp);
}`;

const BUBBLE: Ramp = [
  [0.7, 0.95, 1, 0],
  [0.55, 0.9, 1, 0.9],
  [0.3, 0.75, 1, 0.7],
  [0.1, 0.4, 0.9, 0],
];
const SHARD: Ramp = [
  [0.6, 1, 1, 0],
  [0.35, 0.95, 1, 1],
  [0.15, 0.75, 0.95, 0.85],
  [0.05, 0.4, 0.8, 0],
];

/** แขนน้ำวน: ริบบิ้นเกลียว (หางอยู่ใน หัวอยู่นอก) หมุนรอบการ์ดแล้วคลายตัวออกเรื่อย ๆ จนพ้นขอบจอ · ไม่เหวี่ยงทีเดียวแบบไฟ */
type Arm = { s: Strip; t0: number; phi: number; spd: number; r0: number; grow: number; L: number; w: number; tilt: number };

function armPoints(o: Arm, a: number, buf: Float32Array, m: number) {
  const age = a - o.t0;
  const head = o.phi + o.spd * age;
  const L = o.L * (0.3 + 0.7 * easeOut(span(age, 0, 260)));
  const R = o.r0 + o.grow * age * age * 1e-6 + 0.25 * easeOut(span(age, 0, 300));
  const sg = Math.sign(o.spd);
  for (let i = 0; i < m; i++) {
    const u = i / (m - 1);
    const b = head - L * (1 - u) * sg;
    const rr = R * (0.55 + 0.45 * u);
    buf[i * 3] = Math.cos(b) * rr;
    buf[i * 3 + 1] = Math.sin(b) * rr * 1.08 - 0.04;
    buf[i * 3 + 2] = Math.sin(b) * rr * o.tilt;
  }
  return span(age, 0, 80) * (1 - span(R, 2.2, 3.2));
}

/**
 * น้ำ (ตามคลิปอ้างอิงสีฟ้า · แก้ 2026-12-18 หลังเจ้าของโปรเจกต์ว่า "เหมือนสีแดง"):
 * ไฟ = พลังบานออก + ริบบิ้นวงรีเหวี่ยงทีเดียว + ควันพาดแนวนอน · **น้ำ = ทุกอย่างหมุนเป็นน้ำวน**
 * ชาร์จ = น้ำวนก่อตัวหลังการ์ด (เกลียวแน่น หมุนเร็ว) + หยดน้ำถูกดูดวนเข้าหาการ์ด + เส้นความเร็วสวนเข้า
 * ทุบ = สายฟ้า + ระลอกวงน้ำขยายออก + น้ำวนบานใหญ่ล้อมตัว + ละอองน้ำ · แขนน้ำวนหมุนคลายออก · สายฟ้าครั้งที่ 2 + ระลอกที่ 2
 * ท้าย = แขนน้ำวนคลายพ้นจอ · ฟองน้ำลอยขึ้น / เศษคริสตัล แล้วจาง
 */
export const WATER: Theme3D = {
  slam: SLAM_WATER,
  back: "#06223f",
  edge: "#01040a",
  rim: "#5ad1ff",
  flash: "#bfeaff",
  glow: "#2a8cff",
  reveal: { burn: "#7fdcff", char: 0, mode: "water" },
  build: ({ THREE, scene, camera, tex, r, dur, S, special, n, frame }) => {
    const A = refClock(S, dur);
    const bg = screenPlane(THREE, camera, WATER_BACK, { uTime: { value: 0 }, uDeep: { value: 0 }, uRays: { value: 0 }, uFlash: { value: 0 }, uRip1: { value: -1 }, uRip2: { value: -1 } }, 9);
    const wu = bg.u as unknown as Record<"uTime" | "uDeep" | "uRays" | "uFlash" | "uRip1" | "uRip2", { value: number }>;
    const swirlU = { uGrow: { value: 0 }, uTime: { value: 0 }, uOp: { value: 0 }, uSeed: { value: r() * 50 }, uSpin: { value: 0 } };
    const swirl = worldPlane(THREE, WATER_SWIRL, swirlU, 3.6, 3.6);
    swirl.mesh.position.set(0, -0.05, -0.5);
    scene.add(swirl.mesh);
    // แขนน้ำวน (หมุนทางเดียวกันหมด = น้ำวน)
    const arms: Arm[] = [];
    const nArm = special ? 7 : 5;
    for (let i = 0; i < nArm; i++) {
      const s = makeRibbon(THREE, "#e6fbff", "#38c8ff", "#0a4fb5", r() * 40 + i * 9);
      scene.add(s.mesh);
      arms.push({
        s,
        t0: 20 + i * (special ? 45 : 60) + R(r, 0, 30),
        phi: (i / nArm) * Math.PI * 2 + R(r, -0.3, 0.3),
        spd: R(r, 0.006, 0.0085),
        r0: R(r, 0.5, 0.7),
        grow: R(r, 1.2, 1.9),
        L: R(r, 1.8, 2.6),
        w: R(r, 0.09, 0.15),
        tilt: R(r, 0.15, 0.35),
      });
    }
    const M = 36;
    const buf = new Float32Array(M * 3);
    const bolts = new Bolts(THREE, scene, r, "#a8e4ff");
    // ชาร์จ: สายน้ำ 2 สายพันเป็นเกลียวรอบกรอบการ์ด (ขดที่แกนคือขอบกรอบ · พันหน้า-หลังการ์ด) รัดแน่นเข้าเรื่อย ๆ
    const CM = 180;
    const cbuf = new Float32Array(CM * 3);
    const coils = [0, 1].map((h) => {
      const st = makeRibbon(THREE, "#effcff", "#4fd0ff", "#0b5bc4", r() * 40 + 70 + h * 13, 2, CM + 4);
      scene.add(st.mesh);
      return { s: st, ph: h * Math.PI, dir: h ? -1 : 1 };
    });
    const spray = new Sprites(THREE, tex.soft, 600, true, 5);
    // ผิวน้ำแตก: เศษผิวน้ำปลิวออกจากหน้าการ์ดตอนทุบ (โลก)
    const shell = new Sprites(THREE, tex.shard, 160, true, 6);
    scene.add(spray.mesh, shell.mesh);
    // ฟองน้ำ / เศษคริสตัล (ติดกล้อง)
    const bubbles = new Sprites(THREE, tex.soft, 300, true, 4);
    const shards = new Sprites(THREE, tex.shard, 120, true, 4);
    camera.add(bubbles.mesh, shards.mesh);
    const end = dur * 0.86;
    let burst = false;
    let zap2 = 0;
    let spin = 0;
    const acc = { bub: 0, shard: 0 };
    // จุดบนเกลียว: เดินรอบกรอบ (วงรีรอบภาพ) มุม b · ขดรอบขอบกรอบ 6 รอบต่อหนึ่งรอบกรอบ รัศมีขด rho
    const coilAt = (b: number, ph: number, rho: number, fr: { hw: number; hh: number; cy: number }, out: Float32Array, i: number) => {
      const rx = fr.hw * 1.06;
      const ry = fr.hh * 1.06;
      // เวกเตอร์ตั้งฉากออกนอกวงรี
      let nx = Math.cos(b) * ry;
      let ny = Math.sin(b) * rx;
      const nl = Math.hypot(nx, ny) || 1;
      nx /= nl;
      ny /= nl;
      const q = b * 6 + ph;
      out[i * 3] = Math.cos(b) * rx + nx * rho * Math.cos(q);
      out[i * 3 + 1] = fr.cy + Math.sin(b) * ry + ny * rho * Math.cos(q);
      out[i * 3 + 2] = rho * 2.4 * Math.sin(q);
    };
    const bubble = () => {
      const near = r() < 0.15;
      const z = near ? R(r, 1.4, 2.2) : R(r, 3.5, 7);
      const { hh, hw } = viewAt(camera, z);
      bubbles.add({ x: R(r, -hw, hw), y: R(r, -hh, hh * 0.6), z: -z, vx: R(r, -0.03, 0.03) * z, vy: R(r, 0.08, 0.2) * z, life: R(r, 1000, 2000), s0: R(r, 0.008, 0.02) * z, s1: R(r, 0.01, 0.024) * z, drag: 0.2, wob: 0.04 * z, ramp: BUBBLE });
    };
    const shard = () => {
      const z = R(r, 2.5, 6);
      const { hh, hw } = viewAt(camera, z);
      const th = r() * Math.PI * 2;
      shards.add({ x: R(r, -hw, hw), y: R(r, -hh, hh), z: -z, vx: Math.cos(th) * 0.04 * z, vy: Math.sin(th) * 0.04 * z, life: R(r, 700, 1300), s0: R(r, 0.02, 0.035) * z, s1: R(r, 0.015, 0.03) * z, rot: R(r, 0, 6.28), vr: R(r, -2, 2), asp: R(r, 2.2, 3.2), drag: 0.5, ramp: SHARD });
    };
    const boom = () => {
      // ละอองน้ำสาดออกเป็นวง (หมุนตามน้ำวน)
      for (let i = 0; i < n(special ? 150 : 100); i++) {
        const th = r() * Math.PI * 2;
        const sp = R(r, 2.5, 6);
        spray.add({ x: Math.cos(th) * 0.3, y: Math.sin(th) * 0.35, z: R(r, -0.1, 0.2), vx: (Math.cos(th) - Math.sin(th) * 0.6) * sp, vy: (Math.sin(th) + Math.cos(th) * 0.6) * sp, vz: r() < 0.25 ? R(r, 1, 3) : 0, life: R(r, 400, 900), s0: R(r, 0.02, 0.035), s1: 0.006, drag: 2.6, gy: -1.5, stretch: 0.14, ramp: BUBBLE });
      }
      for (let i = 0; i < n(special ? 14 : 9); i++) shard();
      // ผิวน้ำบนหน้าการ์ดแตกเป็นเศษ ปลิวออกจากกลาง (กลางแตกก่อน = ตามลายแตกใน shader)
      const fr = frame();
      for (let i = 0; i < n(special ? 110 : 80); i++) {
        const u = R(r, -1, 1);
        const v = R(r, -1, 1);
        const sp = R(r, 1.2, 3.2);
        shell.add({ x: u * fr.hw, y: fr.cy + v * fr.hh, z: 0.03, vx: u * sp + R(r, -0.3, 0.3), vy: v * sp * 0.8 + R(r, 0, 0.6), vz: R(r, 0.6, 2.4), life: R(r, 380, 800), s0: R(r, 0.035, 0.07), s1: 0.01, rot: R(r, 0, 6.28), vr: R(r, -9, 9), asp: R(r, 1.4, 2.6), drag: 1.8, gy: -2.4, ramp: SHARD });
      }
      // สายน้ำที่พันกรอบสาดออก
      for (let i = 0; i < n(80); i++) {
        const b = r() * Math.PI * 2;
        const sp = R(r, 1.5, 4);
        spray.add({ x: Math.cos(b) * fr.hw * 1.06, y: fr.cy + Math.sin(b) * fr.hh * 1.06, z: R(r, -0.15, 0.15), vx: Math.cos(b) * sp, vy: Math.sin(b) * sp, vz: R(r, -0.5, 1.5), life: R(r, 350, 700), s0: R(r, 0.02, 0.035), s1: 0.006, drag: 2.4, gy: -1.6, stretch: 0.14, ramp: BUBBLE });
      }
      bolts.zap(6, 0.6, 1.7);
    };
    return {
      frame: (t, dt) => {
        bg.fit();
        wu.uTime.value = t;
        swirlU.uTime.value = t;
        const charge = span(t, 0, S);
        const after = t - S;
        const a = A(t);
        const out = span(t, end, dur);
        let flash = 0;
        // น้ำวน: หมุนเร็วตอนชาร์จ (เร่งขึ้น) → หลังทุบหมุนช้าลงเรื่อย ๆ
        const w = after < 0 ? 0.004 + 0.01 * charge : 0.014 * Math.exp(-a / 500) + 0.002;
        spin -= w * dt;
        swirlU.uSpin.value = spin;
        if (after < 0) {
          swirlU.uGrow.value = 0.2 + 0.4 * easeOut(charge);
          swirlU.uOp.value = 0.3 * charge;
          wu.uDeep.value = 0.25 + 0.45 * charge * charge;
          wu.uRays.value = 0.3 * charge * charge;
        } else {
          swirlU.uGrow.value = 0.6 + 0.4 * easeOut(span(a, 0, 300)) + 0.12 * span(a, 370, 800);
          swirlU.uOp.value = (0.55 + 0.4 * Math.exp(-a / 250)) * (1 - 0.55 * span(a, 800, 1200)) * (1 - out);
          wu.uDeep.value = (0.5 + 0.5 * Math.exp(-a / 300) - 0.2 * span(a, 800, 1300)) * (1 - out);
          wu.uRays.value = (0.2 + 0.75 * Math.exp(-a / 220) + 0.4 * span(a, 370, 420) * (1 - span(a, 420, 650))) * (1 - 0.7 * span(a, 650, 1100)) * (1 - out);
          wu.uFlash.value = 0.55 * Math.max(0, 1 - after / 200);
          wu.uRip1.value = after;
          wu.uRip2.value = a >= 370 ? (a - 370) * 1.3 : -1;
        }
        const s = dt / 1000;
        // ชาร์จ: สายน้ำพันเกลียวรอบกรอบ · ยาวขึ้นจนครบรอบ รัดแน่นเข้า · ทุบ = หายไป (กลายเป็นละอองที่สาดออก)
        {
          const fr = frame();
          const op = after < 0 ? span(charge, 0, 0.12) : 0;
          for (const cl of coils) {
            if (op <= 0) {
              cl.s.hide();
              continue;
            }
            const head = cl.ph + cl.dir * t * 0.0042;
            const L = Math.PI * 2 * (0.25 + 0.75 * easeOut(span(charge, 0, 0.85)));
            const rho = 0.2 - 0.13 * easeOut(charge);
            for (let i = 0; i < CM; i++) coilAt(head - cl.dir * L * (1 - i / (CM - 1)), cl.ph, rho, fr, cbuf, i);
            (cl.s.mat.uniforms.uOp as { value: number }).value = op;
            (cl.s.mat.uniforms.uTime as { value: number }).value = t;
            cl.s.set(cbuf, CM, (u) => 0.042 * (0.4 + 0.6 * Math.sin(Math.PI * Math.min(1, u * 1.05)) ** 0.5) * (0.7 + 0.5 * charge));
          }
          // ละอองเล็ก ๆ หลุดจากสายน้ำ
          if (after < 0 && r() < 0.6) {
            const b = r() * Math.PI * 2;
            spray.add({ x: Math.cos(b) * fr.hw * 1.1, y: fr.cy + Math.sin(b) * fr.hh * 1.1, z: R(r, -0.1, 0.1), vx: Math.cos(b) * 0.5, vy: Math.sin(b) * 0.5, life: R(r, 250, 450), s0: 0.02, s1: 0.005, drag: 1.5, gy: -1, ramp: BUBBLE });
          }
        }
        if (!burst && t >= S) {
          burst = true;
          boom();
        }
        if (after >= 0 && zap2 < 2 && a >= 370 + zap2 * 70) {
          bolts.zap(zap2 ? 5 : 8, 0.7, 2.3);
          zap2++;
        }
        if (after >= 0 && a >= 370 && a < 470) flash = 0.35 * (1 - (a - 370) / 100);
        // แขนน้ำวน
        for (const o of arms) {
          if (after < 0 || a < o.t0) {
            o.s.hide();
            continue;
          }
          const op = armPoints(o, a, buf, M);
          (o.s.mat.uniforms.uOp as { value: number }).value = op * (1 - out);
          (o.s.mat.uniforms.uTime as { value: number }).value = t;
          const k = 1 + 0.6 * span(a - o.t0, 0, 800);
          o.s.set(buf, M, (u) => o.w * k * Math.pow(u, 0.6) * Math.sin(Math.PI * Math.min(1, u * 1.08)) ** 0.5);
        }
        acc.bub += s * (after >= 0 && t < end ? n(a > 300 ? 55 : 25) : 0);
        while (acc.bub >= 1) {
          acc.bub--;
          bubble();
        }
        acc.shard += s * (after >= 0 && a > 300 && t < end ? n(special ? 12 : 8) : 0);
        while (acc.shard >= 1) {
          acc.shard--;
          shard();
        }
        for (const p of [spray, shell, bubbles, shards]) p.update(dt, t);
        bolts.update(dt);
        // แสงขอบการ์ด: ระลอกน้ำ (สั่นช้า ๆ)
        const ripple = 0.8 + 0.2 * Math.sin(t * 0.012);
        return { rim: after < 0 ? charge * 0.6 : (0.5 + 0.6 * Math.exp(-after / 300)) * ripple * (1 - out), flash };
      },
      dispose: () => {
        arms.forEach((o) => o.s.dispose());
        coils.forEach((c) => c.s.dispose());
        bolts.dispose();
        swirl.mat.dispose();
      },
    };
  },
};

// ---------------------------------------------------------------- มืด (ม่วง)

/** ฉากหลังมืด (แบน · โปร่ง): แสงม่วงลึกรอบการ์ด + วาบตอนทุบ */
const DARK_BACK = /* glsl */ `
uniform float uDeep;
uniform float uFlash;
uniform float uAspect;
uniform vec2 uC;
varying vec2 vUv;
void main() {
  vec2 p = (vUv - uC) * vec2(uAspect, 1.0);
  float r = length(p);
  vec3 c = vec3(0.16, 0.03, 0.32) * uDeep * exp(-r * 1.6);
  c += vec3(0.75, 0.55, 1.0) * uFlash * exp(-r * 2.4);
  gl_FragColor = vec4(c, 1.0);
}`;

/**
 * วงเวทย์ (แผ่นนอนบนพื้นใต้การ์ด · บวกแสง): วงแหวนซ้อน + แถบอักษรรูนหมุนสวนกัน + ดาวหกแฉก
 * uOpen 0→1 = วงขยายออก + เส้นวาดตัวเองไล่รอบวง · uFlare = สว่างวาบตอนทุบ
 */
const DARK_CIRCLE = /* glsl */ `
uniform float uOpen;
uniform float uTime;
uniform float uOp;
uniform float uFlare;
varying vec2 vUv;
${GLSL_NOISE}
float ring(float r, float R, float w) { return 1.0 - smoothstep(0.0, w, abs(r - R)); }
float tri(vec2 p, float R, float rot, float w) {
  float d = 0.0;
  for (int k = 0; k < 3; k++) {
    float th = rot + float(k) * 2.0944;
    vec2 n = vec2(cos(th), sin(th));
    d = max(d, 1.0 - smoothstep(0.0, w, abs(dot(p, n) - R * 0.5)));
  }
  return d * step(length(p), R + 0.02);
}
void main() {
  float op = max(uOpen, 0.001);
  vec2 p = (vUv - 0.5) * 2.0 / (0.35 + 0.65 * op);
  float r = length(p);
  if (r > 1.08) discard;
  float a = atan(p.y, p.x);
  float a01 = fract(a / 6.2832 + 0.25);
  // เส้นวาดตัวเองไล่รอบวง (ทวนเข็ม) ตามความเปิดของวง
  float draw = step(a01, uOpen * 1.15);
  float w = 0.012;
  float L = ring(r, 0.98, w) + ring(r, 0.9, w * 0.7) + ring(r, 0.62, w) + ring(r, 0.55, w * 0.7);
  // แถบอักษรรูน (หมุนตามเข็ม) ระหว่างวง 0.9–0.62 · วงใน (หมุนทวน)
  float ra = a + uTime * 0.0006;
  float cell = floor(ra / 6.2832 * 36.0);
  float fx = fract(ra / 6.2832 * 36.0);
  float fy = (r - 0.66) / 0.2;
  // อักษรรูนแต่ละช่อง = ขีดตั้ง / ขีดนอน / ขีดเฉียง สุ่มประกอบกัน (ออกแบบเอง ไม่ใช่อักษรจริง)
  float g1 = hash(vec2(cell, 1.0));
  float g2 = hash(vec2(cell, 2.0));
  float g3 = hash(vec2(cell, 3.0));
  float inB = step(0.08, fy) * step(fy, 0.92) * step(0.18, fx) * step(fx, 0.82);
  float sv = 1.0 - smoothstep(0.05, 0.1, abs(fx - 0.35 - 0.3 * g3));
  float sh = 1.0 - smoothstep(0.05, 0.11, abs(fy - 0.25 - 0.5 * g1));
  float sd = 1.0 - smoothstep(0.05, 0.1, abs((fx - 0.5) - (fy - 0.5) * (g2 > 0.5 ? 1.0 : -1.0)));
  float rune = max(sv * step(0.3, g1), max(sh * step(0.45, g2), sd * step(0.55, g3))) * inB * 0.7;
  float star = tri(p, 0.55, -uTime * 0.0009, w) + tri(p, 0.55, -uTime * 0.0009 + 1.0472, w);
  float ticks = step(0.92, fract((a - uTime * 0.0004) / 6.2832 * 72.0)) * step(0.9, r) * step(r, 0.98);
  float lines = (L + rune + star * 0.8 + ticks) * draw;
  float glow = exp(-abs(r - 0.6) * 6.0) * 0.12 * uOpen;
  vec3 c = vec3(0.62, 0.3, 1.0) * lines * (1.2 + 1.5 * uFlare) + vec3(0.45, 0.15, 0.9) * glow;
  c += vec3(0.9, 0.8, 1.0) * lines * uFlare * 0.6;
  gl_FragColor = vec4(c, clamp(lines + glow, 0.0, 1.0) * uOp);
}`;

/** ความมืดใต้วงเวทย์ (บังแสง · NormalBlending): หลุมดำกลางวง ขอบม่วงจาง */
const DARK_VOID = /* glsl */ `
uniform float uDark;
uniform float uTime;
varying vec2 vUv;
${GLSL_NOISE}
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float r = length(p) + (fbm(p * 3.0 + uTime * 0.0006) - 0.5) * 0.18;
  float a = (1.0 - smoothstep(0.25, 0.62 * uDark + 0.05, r)) * uDark;
  vec3 c = mix(vec3(0.0), vec3(0.12, 0.02, 0.22), smoothstep(0.1, 0.6, r));
  gl_FragColor = vec4(c, a * 0.9);
}`;

/**
 * ควันมืด (ตามคลิปอ้างอิง · ตัวหลักของพื้นหลังธีมมืด) 2 ชั้น · ทับแบบปกติ (สนามมืดลงตรงควัน ไม่ย้อมทั้งจอ):
 * 1) ออร่าม่วงสดแนบรอบการ์ด มีริ้วพุ่งออก (uCore)
 * 2) สายควันม่วงโปร่งแสงยาว ๆ ไหลออกด้านข้างเกือบแนวนอน (บางสายเฉียงขึ้น) พลิ้วเป็นคลื่น · ซ้อนกันหลายชั้น เห็นสนามผ่านได้
 *    uGrow 0→1 = สายควันยืดออกจากหลังการ์ดถึงขอบจอ · ไหลออกตามเวลาตลอด
 * uCard / uHalf = กลางการ์ด / ครึ่งขนาดการ์ด (หน่วยเดียวกับ p)
 */
const DARK_SMOKE = /* glsl */ `
uniform float uTime;
uniform float uGrow;
uniform float uCore;
uniform float uAmt;
uniform float uAspect;
uniform vec2 uC;
uniform vec2 uCard;
uniform vec2 uHalf;
varying vec2 vUv;
${GLSL_NOISE}
// สายควัน 1 สาย คืน (ความทึบ, ริ้วสว่าง): ang = มุมแกนสาย · ซ้าย/ขวาเยื้อง ยาว หนา ไม่เท่ากัน (ไม่เป็นภาพกระจก)
// ขอบขาดรุ่งริ่งแบบควัน · ในสายมีรอยพับ (ร่องมืด + ริ้วสว่างบาง ๆ ตามแนวไหล)
vec2 tendril(vec2 p, float ang, float y0, float ph, float L, float t) {
  float cs = cos(ang), sn = sin(ang);
  vec2 q = vec2(cs * p.x + sn * p.y, -sn * p.x + cs * p.y);
  float ax = abs(q.x);
  float sd = q.x < 0.0 ? 7.3 : 0.0;
  float side = q.x < 0.0 ? 1.0 : -1.0;
  float flow = ax * 1.4 - t * 0.55;
  // แนวกลางสาย: เยื้องคนละข้าง + โค้งขึ้น/ลงตามระยะ + คลื่นพลิ้ว
  float bend = (noise(vec2(ph * 1.7, sd)) - 0.5) * 0.5;
  float yc = y0 + side * (noise(vec2(ph, 3.0)) - 0.5) * 0.14 + bend * ax * ax + 0.025 * sin(ax * 6.0 - t * 2.4 + ph + sd) + (noise(vec2(flow, ph + sd)) - 0.5) * 0.16 * ax;
  float w = (0.018 + 0.085 * ax) * (0.55 + 0.8 * noise(vec2(flow * 0.6, ph + sd + 2.0)));
  float d = (q.y - yc) / w;
  // ขอบขาดรุ่งริ่ง: ระยะจากแกนบิดด้วย noise ถี่
  float rag = noise(vec2(flow * 4.0, q.y * 26.0 + ph)) - 0.5;
  float dd = abs(d) + rag * 0.9;
  float body = 1.0 - smoothstep(0.55, 1.15, dd);
  // รอยพับ: ร่องมืดสลับตามขวางสาย + ริ้วสว่างบาง ๆ ไหลตามแนวสาย
  float fold = sin(d * 4.2 + noise(vec2(flow * 1.3, ph)) * 5.0);
  float shade = 0.55 + 0.45 * fold;
  float hl = smoothstep(0.82, 1.0, fold) * smoothstep(0.35, 0.75, noise(vec2(flow * 3.0, d * 2.0 + ph)));
  float puff = smoothstep(0.2, 0.6, noise(vec2(flow * 1.6 + ph, sd + ph * 0.3)));
  float len = L * uGrow * (0.65 + 0.7 * noise(vec2(ph * 3.1, sd)));
  float reach = 1.0 - smoothstep(len * 0.6, len, ax + rag * 0.08);
  float a = body * mix(0.55, 1.0, puff) * reach;
  return vec2(a * shade, a * hl);
}
void main() {
  vec2 p = (vUv - uC) * vec2(uAspect, 1.0) * 1.02;
  float t = uTime * 0.001;
  vec2 k = p - uCard;
  // ซ้อนแบบโปร่งแสง (ทีละสาย) · hi = ริ้วสว่างรวม
  float acc = 0.0;
  float hi = 0.0;
  vec2 x;
  x = tendril(k, 0.08, -0.04, 0.0, 1.15, t);  acc += x.x * (1.0 - acc); hi = max(hi, x.y);
  x = tendril(k, -0.2, 0.17, 1.7, 1.0, t);    acc += x.x * (1.0 - acc); hi = max(hi, x.y);
  x = tendril(k, 0.3, -0.26, 3.1, 0.9, t);    acc += x.x * (1.0 - acc); hi = max(hi, x.y);
  x = tendril(k, -0.42, -0.12, 8.2, 0.75, t); acc += x.x * (1.0 - acc); hi = max(hi, x.y);
  x = tendril(k, 1.25, 0.03, 5.9, 0.6, t);    acc += x.x * (1.0 - acc); hi = max(hi, x.y);
  // ออร่าแนบการ์ด: ระยะจากขอบสี่เหลี่ยมการ์ด + ริ้วพุ่งออกตามมุม
  vec2 dq = abs(k) - uHalf;
  float dr = max(length(max(dq, 0.0)) + min(max(dq.x, dq.y), 0.0), 0.0);
  float an = atan(k.y, k.x);
  float stri = noise(vec2(an * 8.0 + 20.0, length(k) * 3.0 - t * 1.2));
  float core = exp(-dr * (45.0 - 28.0 * stri)) * uCore;
  // ตัวควันม่วงเข้ม (ส่วนหนาเข้มกว่า) + ริ้วสว่างม่วงอ่อน (ตามคลิปอ้างอิง)
  vec3 smoke = mix(vec3(0.2, 0.04, 0.48), vec3(0.09, 0.012, 0.26), smoothstep(0.3, 0.9, acc));
  smoke = mix(smoke, vec3(0.7, 0.4, 1.0), clamp(hi * 1.2, 0.0, 1.0));
  vec3 aura = mix(vec3(0.05, 0.005, 0.13), vec3(0.19, 0.03, 0.46), stri);
  float as = min(acc * 1.1 + hi * 0.3, 0.95);
  float ac = core * 0.9;
  vec3 c = mix(smoke, aura, ac / max(as + ac, 1e-3));
  gl_FragColor = vec4(c, (1.0 - (1.0 - as) * (1.0 - ac)) * uAmt);
}`;

const MOTE: Ramp = [
  [0.8, 0.6, 1, 0],
  [0.75, 0.5, 1, 1],
  [0.55, 0.3, 1, 0.8],
  [0.3, 0.1, 0.7, 0],
];
const WISP: Ramp = [
  [0.4, 0.15, 0.8, 0],
  [0.5, 0.2, 0.95, 0.35],
  [0.3, 0.08, 0.6, 0.25],
  [0.1, 0.02, 0.25, 0],
];

/** มืด = โผล่ขึ้นจากความมืดใต้วงเวทย์: การ์ดค่อย ๆ ลอยขึ้นจากใต้วง (ระยะสั้น · ไม่ใช่ลอยมาจากนอกจอ) ช้าลงเมื่อใกล้ทุบ · กระแทก = แบบกลาง */
export const SLAM_DARK: SlamStyle = {
  ...IMPACT,
  flash: [0.28, 90],
  // การ์ดไม่กระตุกตอนทุบ (เจ้าของโปรเจกต์ 2026-12-18 · ตามคลิปอ้างอิง): ไม่เด้งขนาด ไม่พุ่งเข้ากล้อง ไม่ส่าย กล้องไม่สั่น · พลังมาจากฉากหลังแทน
  keys: [
    [0, 1],
    [1, 1],
  ],
  kick: undefined,
  shake: { ...IMPACT.shake, amp: 0 },
  steady: true,
  emerge: (c) => {
    const rise = 1 - easeOut(c);
    return { y: -0.24 * rise };
  },
};

/**
 * มืด (ม่วง · ตามคลิปอ้างอิง + แบบของเจ้าของโปรเจกต์ 2026-12-18):
 * ชาร์จ = วงเวทย์บนพื้นใต้การ์ดเปิดออก (ขยาย + เส้นวาดตัวเองรอบวง + รูนหมุน) · กลางวงเป็นความมืด · หมอกม่วงลอยขึ้นจากวง
 *   การ์ดโผล่ขึ้นจากความมืดใต้วงเวทย์ (ภาพเผยจากกลางออกไปขอบ ขอบรอยเป็นหมึกมืด)
 * ทุบ = สายฟ้า + วงเวทย์วาบแล้วหายเร็ว + จุดแสงม่วงกระจาย + เส้นแสงสั้นพุ่งออก · ออร่าม่วงแนบการ์ด + สายควันม่วงโปร่งแสงไหลออกด้านข้างถึงขอบจอ (ตัวหลักตามคลิปอ้างอิง)
 * · สายฟ้าครั้งที่ 2 · ท้าย = ควันพลิ้ว + จุดแสงลอย
 */
export const DARK: Theme3D = {
  slam: SLAM_DARK,
  // ฉากหลังเกือบเป็นกลาง (คลิปอ้างอิงไม่ย้อมสนามเป็นม่วง · ม่วงมาจากควัน)
  back: "#0c0a0e",
  // สนามมืดลงพอประมาณ (คลิปอ้างอิงยังเห็นสนามชัด · ควันม่วงต้องเด่นบนสนาม)
  backAlpha: [0.42, 0.62],
  // แสงเรืองใหญ่หลังการ์ดย้อมทั้งจอเป็นม่วงจนสายควันกลืน (คลิปอ้างอิงไม่มี) → เหลือนิดเดียว
  glowAmt: 0.25,
  edge: "#020005",
  rim: "#b46bff",
  flash: "#d9b0ff",
  glow: "#3a1288",
  reveal: { burn: "#c08bff", char: 0.9 },
  build: ({ THREE, scene, camera, tex, r, dur, S, special, n, frame }) => {
    const A = refClock(S, dur);
    const bg = screenPlane(THREE, camera, DARK_BACK, { uDeep: { value: 0 }, uFlash: { value: 0 } }, 9);
    const du = bg.u as unknown as Record<"uDeep" | "uFlash", { value: number }>;
    const smokeU = { uTime: { value: 0 }, uAmt: { value: 0 }, uGrow: { value: 0 }, uCore: { value: 0 }, uCard: { value: new THREE.Vector2() }, uHalf: { value: new THREE.Vector2(0.3, 0.2) } };
    const drape = screenPlane(THREE, camera, DARK_SMOKE, smokeU, 8, -8, true);
    const su = smokeU;
    const pa = new THREE.Vector3();
    const pb = new THREE.Vector3();
    // กลาง/ครึ่งขนาดการ์ดบนจอ (หน่วยเดียวกับ p ใน DARK_SMOKE)
    const fitCard = () => {
      const fr = frame();
      pa.set(-fr.hw, fr.cy - fr.hh, 0).project(camera);
      pb.set(fr.hw, fr.cy + fr.hh, 0).project(camera);
      const asp = camera.aspect * 1.02;
      const c0 = drape.u.uC.value as THREE_NS.Vector2;
      su.uCard.value.set(((pa.x + pb.x) / 4 + 0.5 - c0.x) * asp, ((pa.y + pb.y) / 4 + 0.5 - c0.y) * 1.02);
      su.uHalf.value.set(((pb.x - pa.x) / 4) * asp, ((pb.y - pa.y) / 4) * 1.02);
    };
    // วงเวทย์ + ความมืด: แผ่นนอนเอียงเข้าหากล้อง ใต้ขอบล่างของภาพ
    const TILT = -1.05;
    const circleU = { uOpen: { value: 0 }, uTime: { value: 0 }, uOp: { value: 0 }, uFlare: { value: 0 } };
    const circle = worldPlane(THREE, DARK_CIRCLE, circleU, 2.4, 2.4, -2);
    circle.mesh.rotation.x = TILT;
    const voidU = { uDark: { value: 0 }, uTime: { value: 0 } };
    const voidMat = new THREE.ShaderMaterial({ uniforms: voidU, vertexShader: PLANE_VERT, fragmentShader: DARK_VOID, transparent: true, depthWrite: false, depthTest: true });
    const voidMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.0), voidMat);
    voidMesh.rotation.x = TILT;
    voidMesh.renderOrder = -4;
    scene.add(voidMesh, circle.mesh);
    const bolts = new Bolts(THREE, scene, r, "#a8e4ff");
    const wisps = new Sprites(THREE, tex.smoke, 260, true, 3);
    const motes = new Sprites(THREE, tex.soft, 500, true, 5);
    scene.add(wisps.mesh, motes.mesh);
    const drift = new Sprites(THREE, tex.soft, 300, true, 4);
    camera.add(drift.mesh);
    const end = dur * 0.86;
    let burst = false;
    let zap2 = 0;
    const acc = { wisp: 0, mote: 0, drift: 0 };
    const place = () => {
      const fr = frame();
      const y = fr.cy - fr.hh * 0.72;
      return { fr, y, R: Math.max(fr.hw * 0.78, 0.5) };
    };
    // จุดแสงลอยในจอ (ติดกล้อง)
    const driftOne = () => {
      const z = R(r, 2.5, 7);
      const { hh, hw } = viewAt(camera, z);
      drift.add({ x: R(r, -hw, hw), y: R(r, -hh, hh), z: -z, vx: R(r, -0.03, 0.03) * z, vy: R(r, 0.01, 0.06) * z, life: R(r, 900, 1800), s0: R(r, 0.01, 0.022) * z, s1: R(r, 0.006, 0.014) * z, drag: 0.2, wob: 0.02 * z, ramp: MOTE });
    };
    const boom = () => {
      const { y, R: cr } = place();
      for (let i = 0; i < n(special ? 140 : 100); i++) {
        const th = r() * Math.PI * 2;
        const sp = R(r, 1.2, 4.2);
        motes.add({ x: Math.cos(th) * cr * 0.4, y: y + R(r, 0, 0.9), z: Math.sin(th) * cr * 0.3, vx: Math.cos(th) * sp, vy: R(r, 0.3, 2.5), vz: Math.sin(th) * sp * 0.6, life: R(r, 700, 1500), s0: R(r, 0.04, 0.09), s1: 0.02, drag: 2.6, ramp: MOTE });
      }
      // เส้นแสงสั้นพุ่งออก (ส่วนใหญ่ไปด้านข้าง)
      for (let i = 0; i < n(special ? 40 : 28); i++) {
        const th = (r() < 0.5 ? 0 : Math.PI) + R(r, -0.5, 0.5);
        const sp = R(r, 4, 8);
        motes.add({ x: Math.cos(th) * cr * 0.6, y: y + R(r, 0.2, 1.4), z: R(r, -0.2, 0.3), vx: Math.cos(th) * sp, vy: Math.sin(th) * sp, life: R(r, 250, 500), s0: R(r, 0.012, 0.02), s1: 0.006, drag: 2.2, stretch: 0.22, ramp: MOTE });
      }
      bolts.zap(6, 0.6, 1.7);
    };
    return {
      frame: (t, dt) => {
        bg.fit();
        drape.fit();
        fitCard();
        su.uTime.value = t;
        circleU.uTime.value = t;
        voidU.uTime.value = t;
        const charge = span(t, 0, S);
        const after = t - S;
        const a = A(t);
        const out = span(t, end, dur);
        let flash = 0;
        const { y, R: cr } = place();
        circle.mesh.position.set(0, y, -0.05);
        circle.mesh.scale.setScalar(cr * 1.05);
        voidMesh.position.set(0, y + 0.003, -0.04);
        voidMesh.scale.setScalar(cr * 1.05);
        if (after < 0) {
          circleU.uOpen.value = easeOut(span(charge, 0, 0.7));
          circleU.uOp.value = span(charge, 0, 0.08);
          voidU.uDark.value = easeOut(span(charge, 0.15, 0.8));
          du.uDeep.value = 0.15 + 0.35 * charge * charge;
        } else {
          circleU.uOpen.value = 1 + 0.25 * easeOut(span(a, 0, 400));
          circleU.uFlare.value = Math.exp(-a / 180) + 0.5 * span(a, 370, 400) * Math.exp(-Math.max(0, a - 400) / 150);
          circleU.uOp.value = (1 - span(a, 40, 200)) * (1 - out);
          voidU.uDark.value = 1 - span(a, 0, 500);
          du.uDeep.value = 0.3 * Math.exp(-a / 200) * (1 - out);
          du.uFlash.value = 0.22 * Math.max(0, 1 - after / 160);
        }
        const s = dt / 1000;
        // หมอกม่วงลอยขึ้นจากวง (ชาร์จ → ค้างจาง ๆ)
        acc.wisp += s * (t < end ? n(after < 0 ? 40 + 50 * charge : 18) : 0);
        while (acc.wisp >= 1) {
          acc.wisp--;
          const th = r() * Math.PI * 2;
          const rr = R(r, 0.1, 0.8) * cr;
          wisps.add({ x: Math.cos(th) * rr, y: y + 0.02, z: Math.sin(th) * rr * 0.4 - 0.05, vx: R(r, -0.08, 0.08), vy: R(r, 0.35, 0.8), life: R(r, 700, 1200), s0: R(r, 0.15, 0.3), s1: R(r, 0.35, 0.55), rot: R(r, 0, 6.28), vr: R(r, -0.8, 0.8), drag: 0.4, wob: 0.05, ramp: WISP });
        }
        // ประกายรูนลอยขึ้นจากเส้นวง
        acc.mote += s * (after < 0 ? n(70) * charge : 0);
        while (acc.mote >= 1) {
          acc.mote--;
          const th = r() * Math.PI * 2;
          motes.add({ x: Math.cos(th) * cr * 0.9, y: y + 0.01, z: Math.sin(th) * cr * 0.35 - 0.05, vy: R(r, 0.4, 1.1), vx: R(r, -0.05, 0.05), life: R(r, 400, 800), s0: R(r, 0.02, 0.035), s1: 0.006, drag: 0.6, ramp: MOTE });
        }
        acc.drift += s * (after >= 0 && t < end ? n(30) : 0);
        while (acc.drift >= 1) {
          acc.drift--;
          driftOne();
        }
        if (!burst && t >= S) {
          burst = true;
          boom();
        }
        if (after >= 0 && zap2 < 2 && a >= 370 + zap2 * 70) {
          bolts.zap(zap2 ? 5 : 8, 0.7, 2.3);
          zap2++;
        }
        if (after >= 0 && a >= 370 && a < 470) flash = 0.18 * (1 - (a - 370) / 100);
        // ควันมืด: ออร่าขึ้นทันทีตอนทุบ · สายควันยืดออกด้านข้างถึงขอบจอใน ~0.7 วิ แล้วไหลพลิ้วต่อ · จางตอนจบ
        su.uGrow.value = after < 0 ? 0 : 0.1 + 0.9 * easeOut(span(a, 0, 700));
        su.uCore.value = after < 0 ? 0 : easeOut(span(a, 0, 120)) * (0.85 + 0.15 * Math.sin(t * 0.006));
        su.uAmt.value = after < 0 ? 0 : span(a, 0, 60) * (1 - out);
        for (const p of [wisps, motes, drift]) p.update(dt, t);
        bolts.update(dt);
        const pulse = 0.82 + 0.18 * Math.sin(t * 0.008);
        return { rim: after < 0 ? charge * 0.55 : (0.5 + 0.55 * Math.exp(-after / 300)) * pulse * (1 - out), flash };
      },
      dispose: () => {
        bolts.dispose();
        circle.mat.dispose();
        voidMat.dispose();
        voidMesh.geometry.dispose();
      },
    };
  },
};

// ---------------------------------------------------------------- ลม (เขียว)

/**
 * ฉากหลังลม (ชั้นแบนเต็มจอ · บวกแสง): แสงเขียวกลมหลังตัว + ริ้วรัศมีแบบแสงอาทิตย์ · เส้นความเร็วพุ่งออกจากกลาง
 * · หมอกเขียวเป็นแถบแนวนอนไหลผ่านจอ (ลมพัด) · แสงวาบ
 */
const WIND_BACK = /* glsl */ `
uniform float uTime;
uniform float uGlow;
uniform float uRays;
uniform float uMist;
uniform float uFlash;
uniform float uAspect;
uniform vec2 uC;
varying vec2 vUv;
${GLSL_NOISE}
void main() {
  vec2 p = (vUv - uC) * vec2(uAspect, 1.0);
  float r = length(p);
  float ang = atan(p.y, p.x);
  vec2 dir = p / max(r, 1e-4);
  float t = uTime * 0.001;
  // แสงเขียวกลมหลังตัว + ริ้วรัศมี (ไม่มีรอยต่อ: noise ตามทิศ)
  float sb = noise(dir * 9.0 + 4.0) * 0.6 + noise(dir * 23.0 + 9.0) * 0.4;
  vec3 c = vec3(0.03, 0.4, 0.09) * uGlow * exp(-r * 3.4) * (0.5 + 0.8 * sb);
  c += vec3(0.12, 0.62, 0.18) * uGlow * exp(-r * 6.5) * 0.55;
  // เส้นความเร็ว: แบ่งมุมเป็นช่องแคบ · บางช่องติด · เส้นบางกลางช่อง
  float a01 = ang / 6.2832 + 0.5;
  float N = 200.0;
  float cell = floor(a01 * N);
  float tick = floor(uTime / 90.0);
  float h = hash(vec2(cell, tick));
  float on = step(0.95, h);
  float thin = 1.0 - smoothstep(0.0, 0.5, abs(fract(a01 * N) - 0.5) * 2.0 * (0.6 + r));
  float st = 0.16 + 0.25 * hash(vec2(cell, tick + 7.0));
  float seg = smoothstep(st, st + 0.08, r) * (1.0 - smoothstep(st + 0.5 + h * 0.6, st + 0.7 + h * 0.6, r));
  c += vec3(0.25, 0.95, 0.35) * on * thin * seg * uRays;
  // หมอกลมแนวนอน: แถบนุ่มยาวตามแกน x ไหลไปทางขวา
  float m = fbm(vec2(p.x * 0.8 - t * 0.9, p.y * 6.5));
  float band = smoothstep(0.52, 0.85, m) * (0.45 + 0.55 * noise(vec2(p.x * 2.2 - t * 1.6, p.y * 3.0 + 5.0)));
  c += vec3(0.05, 0.26, 0.09) * band * uMist * (0.4 + 0.6 * exp(-r * 1.2));
  c += vec3(0.6, 1.0, 0.7) * uFlash * exp(-r * 2.4);
  gl_FragColor = vec4(c, 1.0);
}`;

const LEAF_IN: Ramp = [
  [0.45, 0.9, 0.35, 0],
  [0.45, 0.9, 0.35, 1],
  [0.4, 0.85, 0.3, 1],
  [0.4, 0.85, 0.3, 1],
  [0.4, 0.85, 0.3, 1],
];
const LEAF_OUT: Ramp = [
  [0.45, 0.9, 0.35, 1],
  [0.4, 0.85, 0.3, 1],
  [0.3, 0.7, 0.25, 0.8],
  [0.2, 0.5, 0.15, 0],
];
const LEAF_FLY: Ramp = [
  [0.55, 0.95, 0.4, 0],
  [0.5, 0.92, 0.35, 0.95],
  [0.4, 0.85, 0.3, 0.9],
  [0.3, 0.7, 0.25, 0],
];
const GUST: Ramp = [
  [0.6, 1, 0.35, 0],
  [0.5, 1, 0.35, 0.9],
  [0.35, 0.95, 0.3, 0.6],
  [0.2, 0.7, 0.2, 0],
];

/** ลม = การ์ดยืนกลางทอร์นาโดใบไม้: ส่ายตามแรงลมเล็กน้อย · ย่อตัวก่อนทุบ · กระแทก = แบบกลาง */
export const SLAM_WIND: SlamStyle = {
  ...IMPACT,
  emerge: (c, t) => {
    const k = inhale(c);
    return { rz: 0.012 * Math.sin(t * 0.011) * c, sx: k, sy: k };
  },
};

/** ใบมีดลม: เส้นโค้งรอบจุดกลางการ์ด (รัศมี R · มุมกลาง phi · กว้าง span rad) · z เอียงเล็กน้อย = โค้งรอบตัว */
function arcPoints(cy: number, R: number, ry: number, phi: number, sp: number, tilt: number, buf: Float32Array, m: number) {
  for (let i = 0; i < m; i++) {
    const b = phi - sp / 2 + (sp * i) / (m - 1);
    buf[i * 3] = Math.cos(b) * R;
    buf[i * 3 + 1] = cy + Math.sin(b) * R * ry;
    buf[i * 3 + 2] = Math.sin(b) * R * tilt;
  }
}

type Blade = { s: Strip; t0: number; life: number; phi: number; turn: number; r0: number; r1: number; sp: number; w: number; ry: number; tilt: number };

/**
 * ลม (เขียว · ตามคลิปอ้างอิงสีเขียว + แบบของเจ้าของโปรเจกต์ 2026-12-18):
 * ชาร์จ = ทอร์นาโดใบไม้หมุนรอบการ์ด (เร่งขึ้นเรื่อย ๆ · ใบหน้าการ์ดบังภาพบางส่วน) + สายลมบางพันเป็นวงรอบตัว · ภาพเผยจากกลาง
 * ทุบ = สายฟ้า + ใบไม้ทั้งหมดปลิวออกเผยการ์ด + เส้นความเร็วเขียวพุ่งออก + แสงเขียวกลมหลังตัวบาน
 * หลังทุบ (ตามคลิปอ้างอิง) = เส้นโค้งบางสีเหลืองเขียวซ้อนกันแบบขนนกปาดรอบตัว (a 250–750) · ใบมีดลมเสี้ยวจันทร์สีเขียวอมฟ้า
 *   โคจรรอบตัวตามเข็มนาฬิกาพร้อมขยายวงออกจนพ้นจอ ข้างละ 2 ชิ้นซ้อน (a 470–1000) · ลมกระโชกเส้นเรียวพุ่งผ่านจอ · หมอกเขียวแนวนอน
 *   · ใบไม้ปลิวผ่านจอ · สายฟ้าครั้งที่ 2 (ผลึก/สายฝนในคลิปอ้างอิงเป็นภาพของการ์ดใบนั้น ไม่ใช่เอฟเฟกต์)
 */
export const WIND: Theme3D = {
  slam: SLAM_WIND,
  back: "#040d07",
  edge: "#010603",
  backAlpha: [0.74, 0.9],
  rim: "#7dffae",
  flash: "#d8ffe2",
  glow: "#1fc456",
  glowAmt: 0.3,
  reveal: { burn: "#a6ffbe", char: 0 },
  build: ({ THREE, scene, camera, tex, r, dur, S, special, n, frame }) => {
    const A = refClock(S, dur);
    const bg = screenPlane(THREE, camera, WIND_BACK, { uTime: { value: 0 }, uGlow: { value: 0 }, uRays: { value: 0 }, uMist: { value: 0 }, uFlash: { value: 0 } }, 9);
    const wu = bg.u as unknown as Record<"uTime" | "uGlow" | "uRays" | "uMist" | "uFlash", { value: number }>;
    const bolts = new Bolts(THREE, scene, r, "#b8ffd6");
    // ทอร์นาโดใบไม้ (โลก · ทับแบบปกติ = ใบไม้ทึบ) · ชาร์จ = ขยับเองทุกเฟรม · ทุบ = ปล่อยให้ปลิวตามฟิสิกส์
    const leaves = new Sprites(THREE, tex.leaf, 260, false, 6);
    const flyers = new Sprites(THREE, tex.leaf, 80, false, 4);
    const streaks = new Sprites(THREE, tex.soft, 200, true, 5);
    scene.add(leaves.mesh, streaks.mesh);
    // ติดกล้อง: ลมกระโชก / ใบไม้ปลิวผ่านจอ
    const gusts = new Sprites(THREE, tex.soft, 120, true, 4);
    camera.add(gusts.mesh, flyers.mesh);
    type Tw = { p: Part; th: number; y: number; spd: number; rs: number };
    const tw: Tw[] = [];
    const nLeaf = n(special ? 120 : 85);
    for (let i = 0; i < nLeaf; i++) {
      leaves.add({ life: S + 400, s0: R(r, 0.045, 0.075), s1: R(r, 0.045, 0.075), asp: 2, rot: R(r, 0, 6.28), ramp: LEAF_IN });
      tw.push({ p: leaves.parts[leaves.parts.length - 1]!, th: R(r, 0, Math.PI * 2), y: R(r, -1.05, 1.05), spd: R(r, 0.8, 1.25), rs: R(r, 1.05, 1.35) });
    }
    // สายลมบางพันรอบตัว (ชาร์จ)
    const WM = 40;
    const wbuf = new Float32Array(WM * 3);
    const winds = [-0.6, 0.05, 0.65].map((h, i) => {
      const st = makeRibbon(THREE, "#f2fff4", "#7dffa8", "#1a8a3c", r() * 40 + i * 11, 6, WM + 2);
      st.mat.uniforms.uRough!.value = 0.35;
      scene.add(st.mesh);
      return { s: st, h, ph: R(r, 0, 6.28), spd: R(r, 0.9, 1.2) };
    });
    // ใบมีดลมหลังทุบ: เส้นโค้งบางแบบขนนก (กลุ่มละ 3 เส้นขนาน) + พระจันทร์เสี้ยวหนา 2 ข้าง
    const BM = 36;
    const bbuf = new Float32Array(BM * 3);
    const blades: Blade[] = [];
    const feather = (t0: number, phi: number, turn: number, r0: number, r1: number) => {
      for (let k = 0; k < 3; k++) {
        const st = makeRibbon(THREE, "#fdffd8", "#a8ff52", "#2f8f1a", r() * 40 + blades.length * 7, 5, BM + 2);
        st.mat.uniforms.uRough!.value = 0.2;
        scene.add(st.mesh);
        blades.push({ s: st, t0: t0 + k * 18, life: 460, phi: phi - k * 0.05 * Math.sign(turn), turn, r0: r0 + k * 0.05, r1: r1 + k * 0.07, sp: R(r, 0.9, 1.2), w: 0.016 - k * 0.003, ry: 1.05, tilt: 0.15 });
      }
    };
    feather(250, 2.3, 1.6, 0.75, 1.5);
    feather(320, 0.75, -1.5, 0.8, 1.6);
    feather(430, 3.6, 1.5, 0.9, 1.8);
    feather(520, -0.4, -1.4, 0.95, 1.9);
    if (special) feather(600, 1.6, 1.7, 1.0, 2.0);
    // ใบมีดเสี้ยวจันทร์ (ตามคลิปอ้างอิงทีละเฟรม · เวลา a = เวลาคลิป):
    // เกิดเป็นเส้นบางชิดตัว → หนาขึ้นเร็ว · ทั้งคู่โคจรรอบตัวตามเข็มนาฬิกาพร้อมขยายวงออก (ซ้ายลอยขึ้นซ้ายบน · ขวาลงขวาล่าง)
    // ด้านโค้งนอกหันออกจากตัวตลอด · ข้างละ 2 ชิ้นซ้อน (ใน = เล็ก/บาง เกิดทีหลัง) · ซ้าย-ขวาไม่สมมาตร · อยู่ราว 0.4 วิแล้วหลุดออกนอกจอ
    type Cres = { s: Strip; t0: number; life: number; th0: number; sc: number; p0: number; p1: number; w: number };
    const cres: Cres[] = [];
    const blade = (t0: number, th0: number, sc: number, p0: number, p1: number, w: number) => {
      const st = makeCrescent(THREE, "#d8fff2", "#12ffb0", "#058a55", r() * 40 + cres.length * 7, 5, BM + 2);
      scene.add(st.mesh);
      cres.push({ s: st, t0, life: R(r, 380, 440), th0, sc, p0, p1, w });
    };
    // ชิ้นนอก (ใหญ่ หนา) · ชิ้นใน (เล็ก บาง ชิดตัว)
    blade(470, Math.PI + 0.2, 1, 0.8, 2.1, 1);
    blade(495, 0.15, 1.05, 0.82, 2.15, 1);
    blade(540, Math.PI + 0.02, 0.62, 0.55, 1.4, 0.6);
    blade(570, -0.04, 0.6, 0.53, 1.35, 0.6);
    if (special) {
      blade(660, Math.PI + 0.45, 0.85, 0.7, 1.6, 0.85);
      blade(690, 0.4, 0.85, 0.7, 1.6, 0.85);
    }
    const end = dur * 0.86;
    let burst = false;
    let zap2 = 0;
    const acc = { gust: 0, fly: 0 };
    // ติดกล้อง: สุ่มตำแหน่งในจอที่ระยะ z
    const gust = (big = false) => {
      const z = R(r, 2.5, 6);
      const { hh, hw } = viewAt(camera, z);
      const dirn = r() < 0.5 ? 1 : -1;
      const ang = R(r, -0.35, 0.35);
      const sp = R(r, 2.5, 4) * z;
      gusts.add({ x: -dirn * hw * R(r, 0.3, 1.1), y: R(r, -hh * 0.8, hh * 0.9), z: -z, vx: Math.cos(ang) * sp * dirn, vy: Math.sin(ang) * sp, life: R(r, 280, 480), s0: (big ? 0.016 : 0.01) * z, s1: 0.004 * z, drag: 0.6, stretch: 1.3, ramp: GUST });
    };
    const flyOne = () => {
      const z = R(r, 2, 5);
      const { hh, hw } = viewAt(camera, z);
      const dirn = r() < 0.5 ? 1 : -1;
      flyers.add({ x: -dirn * hw * 1.05, y: R(r, -hh * 0.7, hh * 0.8), z: -z, vx: dirn * R(r, 0.5, 0.9) * z, vy: R(r, -0.1, 0.15) * z, life: R(r, 1200, 1800), s0: R(r, 0.012, 0.018) * z, s1: R(r, 0.012, 0.018) * z, asp: 2, rot: R(r, 0, 6.28), vr: R(r, -5, 5), wob: 0.1 * z, ramp: LEAF_FLY });
    };
    const boom = () => {
      const fr = frame();
      // ใบไม้ทอร์นาโดปลิวออก (หมุนตามทิศวน + พุ่งออกจากกลาง)
      for (const o of tw) {
        const p = o.p;
        const sp = R(r, 1.6, 3.6);
        const c = Math.cos(o.th);
        const s = Math.sin(o.th);
        p.vx = c * sp - s * sp * 0.7;
        p.vy = o.y * sp * 0.45 + R(r, -0.3, 0.8);
        p.vz = s * sp + c * sp * 0.7;
        p.drag = 1.1;
        p.gy = -0.4;
        p.vr = R(r, -9, 9);
        p.age = 0;
        p.life = R(r, 600, 1000);
        p.ramp = LEAF_OUT;
      }
      tw.length = 0;
      // เส้นลมพุ่งออกจากหลังการ์ด
      for (let i = 0; i < n(special ? 60 : 42); i++) {
        const th = r() * Math.PI * 2;
        const sp = R(r, 4, 8);
        streaks.add({ x: Math.cos(th) * fr.hw * 0.5, y: fr.cy + Math.sin(th) * fr.hh * 0.5, z: R(r, -0.3, 0.2), vx: Math.cos(th) * sp, vy: Math.sin(th) * sp * 0.8, life: R(r, 250, 500), s0: R(r, 0.014, 0.022), s1: 0.006, drag: 2.2, stretch: 0.25, ramp: GUST });
      }
      bolts.zap(6, 0.6, 1.7);
    };
    return {
      frame: (t, dt) => {
        bg.fit();
        wu.uTime.value = t;
        const charge = span(t, 0, S);
        const after = t - S;
        const a = A(t);
        const out = span(t, end, dur);
        let flash = 0;
        const fr = frame();
        if (after < 0) {
          wu.uGlow.value = 0.35 * charge;
          wu.uMist.value = 0.35 * charge;
          wu.uRays.value = 0.25 * charge * charge;
          // ทอร์นาโด: หมุนเร็วขึ้นเรื่อย ๆ · รัดเข้าหาการ์ดเล็กน้อย
          const w = (0.004 + 0.012 * charge) * dt;
          for (const o of tw) {
            o.th += w * o.spd;
            const rs = o.rs - 0.12 * charge;
            const p = o.p;
            p.x = Math.cos(o.th) * fr.hw * rs;
            p.z = Math.sin(o.th) * 0.42 * rs;
            p.y = fr.cy + o.y * fr.hh + 0.04 * Math.sin(o.th * 2 + o.y * 3);
            p.rot += 0.004 * dt * o.spd;
            p.vx = p.vy = p.vz = 0;
          }
          for (const wd of winds) {
            const head = wd.ph + t * 0.009 * wd.spd * (0.6 + 0.8 * charge);
            const L = 1.3 + 0.8 * charge;
            for (let i = 0; i < WM; i++) {
              const b = head - L * (1 - i / (WM - 1));
              wbuf[i * 3] = Math.cos(b) * fr.hw * 1.22;
              wbuf[i * 3 + 1] = fr.cy + wd.h * fr.hh + 0.05 * Math.sin(b * 2);
              wbuf[i * 3 + 2] = Math.sin(b) * 0.48;
            }
            (wd.s.mat.uniforms.uOp as { value: number }).value = 0.75 * span(charge, 0.05, 0.3);
            (wd.s.mat.uniforms.uTime as { value: number }).value = t;
            wd.s.set(wbuf, WM, (u) => 0.03 * Math.sin(Math.PI * u) ** 0.7);
          }
        } else {
          for (const wd of winds) wd.s.hide();
          wu.uGlow.value = (0.85 + 0.6 * Math.exp(-a / 250)) * (1 - out);
          wu.uRays.value = (0.2 + 0.8 * Math.exp(-a / 220) + 0.35 * span(a, 370, 420) * (1 - span(a, 420, 650))) * (1 - 0.7 * span(a, 650, 1100)) * (1 - out);
          wu.uMist.value = (0.5 + 0.35 * span(a, 250, 700)) * (1 - out);
          wu.uFlash.value = 0.5 * Math.max(0, 1 - after / 200);
        }
        if (!burst && t >= S) {
          burst = true;
          boom();
        }
        if (after >= 0 && zap2 < 2 && a >= 370 + zap2 * 70) {
          bolts.zap(zap2 ? 5 : 8, 0.7, 2.3);
          zap2++;
        }
        if (after >= 0 && a >= 370 && a < 470) flash = 0.3 * (1 - (a - 370) / 100);
        // ใบมีดลม
        for (const o of blades) {
          const age = a - o.t0;
          if (after < 0 || age < 0 || age > o.life) {
            o.s.hide();
            continue;
          }
          const u = age / o.life;
          const R0 = o.r0 * fr.hw;
          const R1 = o.r1 * fr.hw;
          const Rr = R0 + (R1 - R0) * easeOut(u);
          const phi = o.phi + o.turn * easeOut(u);
          arcPoints(fr.cy, Rr, o.ry, phi, o.sp * (0.6 + 0.4 * easeOut(span(age, 0, 120))), o.tilt, bbuf, BM);
          const op = span(age, 0, 60) * (1 - span(u, 0.7, 1)) * (1 - out);
          (o.s.mat.uniforms.uOp as { value: number }).value = op;
          (o.s.mat.uniforms.uTime as { value: number }).value = t;
          o.s.set(bbuf, BM, (v) => o.w * Math.sin(Math.PI * v) ** 0.8);
        }
        for (const o of cres) {
          const age = a - o.t0;
          if (after < 0 || age < 0 || age > o.life) {
            o.s.hide();
            continue;
          }
          const u = age / o.life;
          // โคจรตามเข็มนาฬิกา (มุมลดลง) + ขยายวง (เร่งท้าย) บนวงรีรอบการ์ด
          const th = o.th0 - 0.6 * easeOut(u);
          const rho = o.p0 + (o.p1 - o.p0) * (u * 0.35 + u * u * 0.65);
          const px = Math.cos(th) * fr.hw * rho;
          const py = Math.sin(th) * fr.hh * rho * 1.25;
          const phi = Math.atan2(py, px);
          // เสี้ยวจันทร์: โค้งแคบกว่าวงโคจร · โตขึ้น · บางตอนเกิดแล้วหนาขึ้นเร็ว
          const Rc = fr.hh * o.sc * (0.56 + 0.3 * easeOut(u));
          const wMax = fr.hh * 0.26 * o.sc * o.w * (0.15 + 0.85 * easeOut(span(u, 0, 0.3)));
          const sp = 2.1 * (0.6 + 0.4 * easeOut(span(u, 0, 0.25)));
          const wf = (q: number) => wMax * Math.sin(Math.PI * q) ** 0.85;
          const ox = px - Math.cos(phi) * Rc;
          const oy = fr.cy + py - Math.sin(phi) * Rc;
          for (let i = 0; i < BM; i++) {
            const q = i / (BM - 1);
            const b = phi - sp / 2 + sp * q;
            const rr = Rc - wf(q) / 2;
            bbuf[i * 3] = ox + Math.cos(b) * rr;
            bbuf[i * 3 + 1] = oy + Math.sin(b) * rr;
            bbuf[i * 3 + 2] = 0.05;
          }
          (o.s.mat.uniforms.uOp as { value: number }).value = span(age, 0, 40) * (1 - span(u, 0.78, 1)) * (1 - out);
          o.s.set(bbuf, BM, wf);
        }
        const s = dt / 1000;
        const live = after >= 0 && t < end;
        acc.gust += s * (live ? n(a < 900 ? 7 : 3) : 0);
        while (acc.gust >= 1) {
          acc.gust--;
          gust();
        }
        acc.fly += s * (live ? n(5) : 0);
        while (acc.fly >= 1) {
          acc.fly--;
          flyOne();
        }
        for (const p of [leaves, flyers, streaks, gusts]) p.update(dt, t);
        bolts.update(dt);
        const sway = 0.85 + 0.15 * Math.sin(t * 0.009);
        return { rim: after < 0 ? charge * 0.55 : (0.5 + 0.55 * Math.exp(-after / 300)) * sway * (1 - out), flash };
      },
      dispose: () => {
        winds.forEach((w) => w.s.dispose());
        blades.forEach((b) => b.s.dispose());
        cres.forEach((c) => c.s.dispose());
        bolts.dispose();
      },
    };
  },
};

// ---------------------------------------------------------------- ศักดิ์สิทธิ์ (เหลือง)

/**
 * ฉากหลังศักดิ์สิทธิ์ (ชั้นแบนเต็มจอ · บวกแสง · ตามคลิปอ้างอิง divine): วงแหวนแสงขาวอมพีชใหญ่หลังตัว + วงนอกจาง
 * + เส้นรัศมีสีรุ้งจาง ๆ ในวง · ลูกแสงฟ้าเบลอที่ขอบจอซ้าย-ขวา (+ แดงมุมขวาบนช่วงหลัง) · เส้นแสงบางพุ่งออกจากกลาง
 * · ชาร์จ = ลำแสงจากฟ้าลงมาที่การ์ด
 */
const HOLY_BACK = /* glsl */ `
uniform float uTime;
uniform float uGlow;
uniform float uRing;
uniform float uRingR;
uniform float uOrbs;
uniform float uRed;
uniform float uRays;
uniform float uBeam;
uniform float uFlash;
uniform float uAspect;
uniform vec2 uC;
varying vec2 vUv;
${GLSL_NOISE}
float orb(vec2 q, vec2 c, float s) {
  vec2 d = q - c;
  return exp(-dot(d, d) / (s * s));
}
void main() {
  vec2 p = (vUv - uC) * vec2(uAspect, 1.0);
  float r = length(p);
  float ang = atan(p.y, p.x);
  vec2 dir = p / max(r, 1e-4);
  float t = uTime * 0.001;
  vec3 c = vec3(0.4, 0.22, 0.05) * uGlow * exp(-r * 4.0);
  // วงแหวนแสง: เส้นสว่าง + ฮาโลนุ่ม · วงนอกจาง
  float R = uRingR;
  float d = r - R;
  vec3 rc = vec3(1.0, 0.8, 0.58);
  c += rc * (exp(-d * d / 0.0011) * 0.6 + exp(-d * d / 0.008) * 0.16) * uRing;
  float d2 = r - R * 1.3;
  c += rc * exp(-d2 * d2 / 0.002) * 0.14 * uRing;
  // เส้นรัศมีสีรุ้งจาง ๆ นอกวงแหวนไปทางขอบจอ (คลิปอ้างอิง: เห็นแค่ริมจอ)
  float band = smoothstep(R * 1.15, R * 1.7, r);
  float st = smoothstep(0.6, 0.92, noise(dir * 46.0 + 3.0));
  vec3 rb = 0.55 + 0.45 * cos(6.2832 * (ang / 6.2832 * 3.0 + vec3(0.0, 0.33, 0.67)));
  c += rb * st * band * 0.1 * uRing;
  // ลูกแสงฟ้าอมเขียวเบลอ (teal) หลายลูกหลายขนาดที่ขอบ/มุมจอ + แดงมุมขวาบน
  // ตำแหน่งนับจากขอบจอจริง (จอกว้าง ±uAspect/2) ให้อยู่ในจอเสมอ
  float ex = uAspect * 0.5;
  float ob = orb(p, vec2(-ex + 0.1, 0.28 + 0.02 * sin(t * 1.1)), 0.15) + 0.75 * orb(p, vec2(-ex + 0.16, -0.3), 0.13)
    + orb(p, vec2(ex - 0.12, 0.3), 0.14) + 0.85 * orb(p, vec2(ex - 0.14, -0.27 + 0.02 * cos(t * 1.3)), 0.15)
    + 0.5 * orb(p, vec2(-ex + 0.32, 0.46), 0.1);
  c += vec3(0.0, 0.32, 0.46) * ob * uOrbs;
  c += vec3(0.8, 0.18, 0.08) * orb(p, vec2(ex - 0.3, 0.4), 0.1) * uRed;
  // เส้นแสงบางพุ่งออกจากกลาง (ช่องมุมแคบ · บางช่องติด)
  float a01 = ang / 6.2832 + 0.5;
  float N = 160.0;
  float cell = floor(a01 * N);
  float tick = floor(uTime / 110.0);
  float h = hash(vec2(cell, tick));
  float thin = 1.0 - smoothstep(0.0, 0.45, abs(fract(a01 * N) - 0.5) * 2.0 * (0.5 + r));
  float seg = smoothstep(0.35, 0.5, r) * (1.0 - smoothstep(0.9 + h * 0.5, 1.2 + h * 0.5, r));
  c += vec3(1.0, 0.95, 0.85) * step(0.965, h) * thin * seg * uRays;
  // ลำแสงจากฟ้า (ชาร์จ): เสากว้างจากขอบบนลงมาถึงการ์ด · แสงไหลลงระยิบ
  float bw = 0.16 + 0.05 * sin(t * 7.0);
  float beam = exp(-p.x * p.x / (bw * bw)) * smoothstep(-0.25, 0.15, p.y);
  float sh = 0.65 + 0.35 * noise(vec2(p.x * 18.0, p.y * 4.0 + t * 6.0));
  c += vec3(1.0, 0.82, 0.45) * beam * sh * uBeam + vec3(1.0, 0.95, 0.85) * exp(-p.x * p.x / (bw * bw * 0.12)) * smoothstep(-0.2, 0.2, p.y) * uBeam * 0.6;
  c += vec3(1.0, 0.94, 0.78) * uFlash * exp(-r * 2.2);
  gl_FragColor = vec4(c, 1.0);
}`;

const GOLD: Ramp = [
  [1, 0.85, 0.4, 0],
  [1, 0.9, 0.5, 1],
  [1, 0.78, 0.3, 0.9],
  [0.9, 0.55, 0.15, 0],
];
const HOT: Ramp = [
  [1, 0.95, 0.8, 0],
  [1, 0.97, 0.88, 1],
  [1, 0.9, 0.7, 0.9],
  [1, 0.8, 0.5, 0],
];
const STAR_GOLD: Ramp = [
  [1, 0.95, 0.75, 0],
  [1, 0.97, 0.85, 1],
  [1, 0.9, 0.6, 0.7],
  [1, 0.8, 0.4, 0],
];
const STAR_CYAN: Ramp = [
  [0.7, 0.95, 1, 0],
  [0.8, 0.97, 1, 1],
  [0.5, 0.85, 1, 0.7],
  [0.3, 0.6, 1, 0],
];

/**
 * ศักดิ์สิทธิ์ (เหลือง · ตามคลิปอ้างอิง divine + แบบของเจ้าของโปรเจกต์ "ลำแสงจากฟ้า + ผงทอง" 2026-12-18):
 * ชาร์จ = ลำแสงทองจากฟ้าลงมาที่การ์ด + ผงทองไหลลงตามลำแสงและวนเข้าหาการ์ด · ภาพเผยจากกลาง
 * ทุบ = สายฟ้า + ผงทองกระจายออก + วงแหวนแสงขาวอมพีชบานจากหลังการ์ด
 * หลังทุบ (คลิปอ้างอิง) = วงแหวนค้าง (เส้นรัศมีสีรุ้งจาง ๆ ในวง) · ลูกแสงขาวร้อน 8 ลูกเรียงรอบตัวกะพริบ (a 300–1200)
 *   · ลูกแสงฟ้าเบลอที่ขอบจอ (แดงมุมขวาบน a 700–1150) · ดาวประกายสี่แฉกทอง/ฟ้าขึ้นหายทั่วจอ · เส้นแสงบางพุ่งออก (a 700–950) · สายฟ้าครั้งที่ 2
 */
/** ศักดิ์สิทธิ์ = นิ่งแบบม่วง (เจ้าของโปรเจกต์ 2026-12-18: ไม่ต้องมีจังหวะการ์ดกระตุก): ไม่เด้ง/ไม่สั่น/ไม่ส่าย · ลอยขึ้นจากใต้เล็กน้อยตอนก่อตัว */
export const SLAM_HOLY: SlamStyle = {
  ...IMPACT, flash: [0.28, 90],
  keys: [[0, 1], [1, 1]], kick: undefined, shake: { ...IMPACT.shake, amp: 0 }, steady: true,
  emerge: (c) => {
    const rise = 1 - easeOut(c);
    return { y: -0.2 * rise };
  },
};

export const HOLY: Theme3D = {
  slam: SLAM_HOLY,
  back: "#120c03",
  edge: "#020100",
  backAlpha: [0.74, 0.9],
  rim: "#ffe08a",
  flash: "#fff6d8",
  glow: "#ffb52e",
  glowAmt: 0.18,
  reveal: { burn: "#fff0b0", char: 0 },
  build: ({ THREE, scene, camera, tex, r, dur, S, special, n, frame }) => {
    const A = refClock(S, dur);
    const bg = screenPlane(THREE, camera, HOLY_BACK, { uTime: { value: 0 }, uGlow: { value: 0 }, uRing: { value: 0 }, uRingR: { value: 0.3 }, uOrbs: { value: 0 }, uRed: { value: 0 }, uRays: { value: 0 }, uBeam: { value: 0 }, uFlash: { value: 0 } }, 9);
    const hu = bg.u as unknown as Record<"uTime" | "uGlow" | "uRing" | "uRingR" | "uOrbs" | "uRed" | "uRays" | "uBeam" | "uFlash", { value: number }>;
    const bolts = new Bolts(THREE, scene, r, "#fff2c0");
    const dust = new Sprites(THREE, tex.soft, 320, true, 6);
    const orbs = new Sprites(THREE, tex.soft, 16, true, 7);
    scene.add(dust.mesh, orbs.mesh);
    const stars = new Sprites(THREE, tex.star, 60, true, 5);
    camera.add(stars.mesh);
    // ลูกแสงขาวร้อนเรียงรอบตัว (เกิดหลังทุบ · ขยับตามกรอบการ์ดทุกเฟรม)
    const NO = special ? 10 : 8;
    const ring: { p: Part; th: number; ph: number }[] = [];
    let ringMade = false;
    const end = dur * 0.86;
    let burst = false;
    let zap2 = 0;
    const acc = { dust: 0, star: 0 };
    const fallDust = () => {
      const fr = frame();
      // ไหลลงตามลำแสง (กลางบน) หรือวนเข้าหาการ์ดจากรอบ ๆ
      if (r() < 0.55) {
        dust.add({ x: R(r, -0.25, 0.25), y: fr.cy + fr.hh * R(r, 1.3, 2.2), z: R(r, -0.2, 0.3), vx: R(r, -0.1, 0.1), vy: -R(r, 2, 3.5), life: R(r, 450, 700), s0: R(r, 0.035, 0.06), s1: 0.015, drag: 0.5, stretch: 0.05, ramp: GOLD });
      } else {
        const th = r() * Math.PI * 2;
        const rr = R(r, 1.3, 1.8);
        const x = Math.cos(th) * fr.hw * rr;
        const y = fr.cy + Math.sin(th) * fr.hh * rr;
        dust.add({ x, y, z: R(r, -0.2, 0.3), vx: -x * 1.6 - Math.sin(th) * 1.2, vy: -(y - fr.cy) * 1.6 + Math.cos(th) * 1.2, life: R(r, 450, 650), s0: R(r, 0.03, 0.05), s1: 0.012, drag: 1.2, ramp: GOLD });
      }
    };
    const starOne = (big = false) => {
      // อยู่หน้าการ์ด (กล้องห่างการ์ด ~3.2) · ค่อนไปทางรอบวงแหวน
      const z = R(r, 1.4, 2.6);
      const { hh, hw } = viewAt(camera, z);
      const sz = (big ? R(r, 0.2, 0.28) : R(r, 0.09, 0.16)) * z;
      const th = r() * Math.PI * 2;
      const rr = R(r, 0.55, 1.05);
      stars.add({ x: Math.cos(th) * hw * rr * 0.8, y: Math.sin(th) * hh * rr * 0.95, z: -z, life: R(r, 280, 520), s0: sz * 0.4, s1: sz, rot: R(r, -0.15, 0.15), ramp: r() < 0.3 ? STAR_CYAN : STAR_GOLD });
    };
    const boom = () => {
      const fr = frame();
      for (let i = 0; i < n(special ? 110 : 80); i++) {
        const th = r() * Math.PI * 2;
        const sp = R(r, 1.5, 5);
        dust.add({ x: Math.cos(th) * fr.hw * 0.4, y: fr.cy + Math.sin(th) * fr.hh * 0.4, z: R(r, -0.2, 0.3), vx: Math.cos(th) * sp, vy: Math.sin(th) * sp, life: R(r, 400, 900), s0: R(r, 0.02, 0.04), s1: 0.006, drag: 2.2, gy: -0.3, ramp: GOLD });
      }
      for (let i = 0; i < n(5); i++) starOne(true);
      bolts.zap(6, 0.6, 1.7);
    };
    return {
      frame: (t, dt) => {
        bg.fit();
        hu.uTime.value = t;
        const charge = span(t, 0, S);
        const after = t - S;
        const a = A(t);
        const out = span(t, end, dur);
        const fr = frame();
        let flash = 0;
        if (after < 0) {
          hu.uBeam.value = 0.85 * easeOut(charge);
          hu.uGlow.value = 0.4 * charge;
        } else {
          hu.uBeam.value = 0.6 * Math.exp(-a / 90) * (1 - out);
          hu.uGlow.value = (0.35 + 0.4 * Math.exp(-a / 250)) * (1 - out);
          hu.uRing.value = easeOut(span(a, 0, 260)) * (1 - span(a, 1050, 1300)) * (1 - out);
          hu.uRingR.value = 0.36 + 0.2 * easeOut(span(a, 0, 300));
          hu.uOrbs.value = span(a, 60, 260) * (1 - out);
          hu.uRed.value = span(a, 700, 850) * (1 - span(a, 1000, 1150)) * (1 - out);
          hu.uRays.value = span(a, 680, 730) * (1 - span(a, 850, 980)) * (1 - out);
          hu.uFlash.value = 0.3 * Math.max(0, 1 - after / 160);
        }
        if (!burst && t >= S) {
          burst = true;
          boom();
        }
        if (after >= 0 && zap2 < 2 && a >= 370 + zap2 * 70) {
          bolts.zap(zap2 ? 5 : 8, 0.7, 2.3);
          zap2++;
        }
        if (after >= 0 && a >= 370 && a < 470) flash = 0.3 * (1 - (a - 370) / 100);
        // ลูกแสงรอบตัว
        if (!ringMade && after >= 0 && a >= 300) {
          ringMade = true;
          for (let i = 0; i < NO; i++) {
            orbs.add({ life: 99999, s0: 0.1, s1: 0.1, ramp: HOT });
            ring.push({ p: orbs.parts[orbs.parts.length - 1]!, th: (i / NO) * Math.PI * 2 + R(r, -0.15, 0.15), ph: R(r, 0, 6.28) });
          }
        }
        const ro = span(a, 300, 420) * (1 - span(a, 1050, 1250)) * (1 - out);
        for (const o of ring) {
          const p = o.p;
          p.x = Math.cos(o.th) * fr.hw * 0.98;
          p.y = fr.cy + Math.sin(o.th) * fr.hh * 1.02;
          p.z = 0.12;
          p.vx = p.vy = p.vz = 0;
          p.age = 0.3 * p.life;
          const pulse = 0.75 + 0.25 * Math.sin(t * 0.018 + o.ph);
          p.s0 = p.s1 = 0.32 * pulse * ro + 1e-4;
        }
        const s = dt / 1000;
        acc.dust += s * (after < 0 ? n(special ? 150 : 110) * (0.4 + charge) : 0);
        while (acc.dust >= 1) {
          acc.dust--;
          fallDust();
        }
        acc.star += s * (after >= 0 && t < end ? n(a < 1000 ? 28 : 12) : 0);
        while (acc.star >= 1) {
          acc.star--;
          starOne(r() < 0.35);
        }
        for (const p of [dust, orbs, stars]) p.update(dt, t);
        bolts.update(dt);
        return { rim: after < 0 ? charge * 0.6 : (0.5 + 0.55 * Math.exp(-after / 300)) * (1 - out), flash };
      },
      dispose: () => {
        bolts.dispose();
      },
    };
  },
};

// ---------------------------------------------------------------- น้ำแข็ง (ขาว)

/**
 * ฉากหลังน้ำแข็ง (ชั้นแบนเต็มจอ · บวกแสง · ไม่มีคลิปอ้างอิง ออกแบบเอง): แสงฟ้าขาวเย็นหลังตัว + ลายผลึกหกแฉกจาง ๆ
 * · วงคลื่นความเย็นขยายตอนทุบ (uWave) · หมอกเย็นลอยต่ำ · แสงวาบ
 */
const ICE_BACK = /* glsl */ `
uniform float uTime;
uniform float uGlow;
uniform float uHex;
uniform float uWave;
uniform float uMist;
uniform float uFlash;
uniform float uFrost;
uniform float uFrostBreak;
uniform float uAurora;
uniform float uStorm;
uniform float uBliz;
uniform float uAspect;
uniform vec2 uC;
varying vec2 vUv;
${GLSL_NOISE}
void main() {
  vec2 p = (vUv - uC) * vec2(uAspect, 1.0);
  float r = length(p);
  float ang = atan(p.y, p.x);
  float t = uTime * 0.001;
  vec3 c = vec3(0.16, 0.36, 0.6) * uGlow * exp(-r * 2.6) + vec3(0.45, 0.65, 0.85) * uGlow * exp(-r * 7.0) * 0.5;
  // เมฆหนาวไหลวน (fbm เลื่อน + บิดรอบกลาง · บิดแรงขึ้นตามระยะ = ม้วนเป็นเกลียวนุ่ม ไม่หมุนทั้งแผ่น)
  float sw = ang + t * 0.55 + r * 1.8 + 0.6 * fbm(p * 2.0 + t * 0.3);
  vec2 cq = vec2(cos(sw), sin(sw)) * r * 2.2;
  float cl = fbm(cq + vec2(t * 0.45, -t * 0.2)) * fbm(p * 3.0 - vec2(t * 0.6, t * 0.25));
  c += vec3(0.1, 0.24, 0.42) * smoothstep(0.12, 0.6, cl) * uGlow * 1.9;
  // เกล็ดหิมะยักษ์หลังการ์ด: หกแฉก + กิ่ง · หมุนแบบโยกช้า-เร็ว + หายใจ (ขยาย/หด) + แฉกพลิ้วตามคลื่น (ไม่หมุนแข็งทื่อ)
  float rot = t * 0.3 + 0.35 * sin(t * 0.8);
  r *= 1.0 + 0.07 * sin(t * 1.7);
  float wv = 0.06 * sin(r * 14.0 - t * 2.4) * smoothstep(0.1, 0.4, r);
  float a6 = abs(fract((ang + rot + wv) / 1.0472 + 0.5) - 0.5) * 1.0472 * r;
  float spoke = exp(-a6 * a6 / 0.00012) * smoothstep(0.06, 0.16, r) * smoothstep(0.75, 0.35, r);
  float br = abs(fract(r * 7.0 - t * 0.6) - 0.5);
  float twig = exp(-pow(a6 - br * 0.12, 2.0) / 0.00008) * smoothstep(0.12, 0.25, r) * smoothstep(0.7, 0.3, r);
  float pulse = 0.75 + 0.25 * sin(t * 5.0 - r * 12.0);
  c += vec3(0.55, 0.82, 1.0) * (spoke + twig * 0.7) * uHex * pulse;
  r = length(p);
  // พายุหิมะ (ชาร์จ): เส้นหิมะเป็นเกลียวพุ่งเข้าหากลาง
  float sa = ang - 1.4 * log(r + 0.05);
  float sid = floor(sa / 6.2832 * 70.0);
  float sf = fract(sa / 6.2832 * 70.0);
  float sh = hash(vec2(sid, 3.0));
  float dash = fract(log(r + 0.05) * 1.6 + t * (1.4 + sh) + sh * 7.0);
  float st = exp(-pow(sf - 0.5, 2.0) / 0.006) * smoothstep(0.0, 0.25, dash) * smoothstep(0.6, 0.25, dash) * step(0.55, sh);
  c += vec3(0.75, 0.9, 1.0) * st * smoothstep(0.12, 0.35, r) * uStorm * 0.55;
  // พายุหิมะ (หลังทุบ): เกล็ดเฉียงพัดผ่านทั้งจอ 2 ชั้น · ลมเป็นระลอก (แรง-เบา) + กระแสบิดเป็นม้วน
  for (int k = 0; k < 2; k++) {
    float fk = float(k);
    vec2 bq = (vUv * vec2(uAspect, 1.0)) * (9.0 + fk * 7.0);
    bq = mat2(0.94, -0.34, 0.34, 0.94) * bq;
    bq += 1.3 * vec2(fbm(bq * 0.12 + vec2(t * 0.6, fk)), fbm(bq * 0.12 - vec2(fk, t * 0.5)) - 0.5);
    bq.x += t * (5.0 + fk * 4.0) + 1.6 * sin(t * 1.1 + fk * 2.0);
    bq.y += t * (1.0 + fk) + 0.8 * sin(t * 1.7 + fk);
    vec2 bi = floor(bq);
    vec2 bf = fract(bq) - 0.5;
    float bh = hash(bi + fk * 9.1);
    bf += (vec2(hash(bi + 2.3), hash(bi + 5.1)) - 0.5) * 0.6;
    float fl = exp(-(bf.x * bf.x / 0.02 + bf.y * bf.y / 0.0008)) * step(0.6, bh);
    c += vec3(0.8, 0.92, 1.0) * fl * uBliz * (0.35 + fk * 0.25);
  }
  // วงคลื่นความเย็น (ขอบหยักผลึก)
  float wr = uWave * 1.25;
  float jag = 0.012 * (noise(vec2(ang * 9.0, 2.0)) - 0.5);
  float dw = r - wr + jag;
  c += vec3(0.75, 0.92, 1.0) * exp(-dw * dw / 0.0012) * (1.0 - uWave) * step(0.001, uWave) * 1.1;
  // หมอกเย็นลอยต่ำ ไหลเป็นม้วน
  float m = fbm(vec2(p.x * 1.2 - t * 0.45, p.y * 3.5 + t * 0.15) + 0.5 * fbm(p * 2.5 - t * 0.3));
  c += vec3(0.2, 0.32, 0.45) * smoothstep(0.4, 0.85, m) * smoothstep(0.15, -0.45, p.y) * uMist * 1.2;
  // แสงออโรร่าเหนือการ์ด (หลังทุบ): ม่านแสงพลิ้ว ฟ้าอมเขียว → ม่วง
  float ax = p.x * 1.3 + 0.3 * fbm(vec2(p.x * 1.5, t * 0.15));
  float cur = pow(0.5 + 0.5 * sin(ax * 6.0 + t * 0.7 + fbm(vec2(ax * 2.0, t * 0.2)) * 4.0), 3.0);
  float band = smoothstep(0.02, 0.28, p.y) * exp(-max(0.0, p.y - 0.32) * 4.0);
  vec3 aCol = mix(vec3(0.1, 0.75, 0.8), vec3(0.5, 0.35, 1.0), smoothstep(0.12, 0.48, p.y));
  c += aCol * cur * band * uAurora * 0.4 * (0.5 + 0.5 * fbm(vec2(p.x * 4.0, p.y * 2.0 - t * 0.4)));
  // ฝ้าน้ำแข็งเกาะขอบจอ ลามเข้ามาไม่เกิน ~15% (uFrost) · ทุบ = แตกเป็นแผ่นเหลี่ยมแล้วหลุดหาย (uFrostBreak)
  vec2 q = vUv * vec2(uAspect, 1.0);
  float e = min(min(vUv.x, 1.0 - vUv.x) * uAspect, min(vUv.y, 1.0 - vUv.y));
  float fn = fbm(q * 5.0);
  float reach = uFrost * 0.15;
  float fe = e - reach + (fn - 0.5) * 0.1;
  float dens = smoothstep(0.01, -0.06, fe);
  // ลายผลึก: ridged noise หลายสเกล (เส้นกิ่งแตกแขนง)
  float r1 = 1.0 - abs(noise(q * 18.0) * 2.0 - 1.0);
  float r2 = 1.0 - abs(noise(q * 42.0 + 3.1) * 2.0 - 1.0);
  float r3 = 1.0 - abs(noise(q * 95.0 + 7.7) * 2.0 - 1.0);
  float vein = pow(r1, 14.0) * 0.3 + pow(r2, 16.0) * 0.28 + pow(r3, 18.0) * 0.22;
  // แผ่นเหลี่ยม (Voronoi) ตอนแตก
  vec2 g = q * 9.0;
  vec2 gi = floor(g);
  float d1 = 9.0;
  float d2 = 9.0;
  vec2 cid = gi;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 o = vec2(float(i), float(j));
      vec2 pt = o + vec2(hash(gi + o), hash(gi + o + 4.3));
      float d = length(g - gi - pt);
      if (d < d1) { d2 = d1; d1 = d; cid = gi + o; } else if (d < d2) { d2 = d; }
    }
  }
  float gone = step(hash(cid + 1.7) * 0.75 + 0.1, uFrostBreak);
  float crackL = (1.0 - smoothstep(0.0, 0.03, d2 - d1)) * step(0.001, uFrostBreak) * (1.0 - uFrostBreak);
  float frost = dens * (0.1 + 0.12 * fn + 0.45 * vein) * (1.0 - gone);
  c += vec3(0.55, 0.8, 1.0) * frost + vec3(0.85, 0.96, 1.0) * dens * crackL * (1.0 - gone) * 0.45;
  c += vec3(0.8, 0.92, 1.0) * uFlash * exp(-r * 2.2);
  gl_FragColor = vec4(c, 1.0);
}`;

const ICE_GEM: Ramp = [
  [0.75, 0.92, 1, 1],
  [0.8, 0.94, 1, 1],
  [0.8, 0.94, 1, 1],
  [0.75, 0.92, 1, 1],
];
const ICE_BIT: Ramp = [
  [0.9, 0.97, 1, 1],
  [0.8, 0.93, 1, 0.95],
  [0.6, 0.82, 1, 0.7],
  [0.45, 0.7, 0.95, 0],
];
const SNOW: Ramp = [
  [0.95, 0.98, 1, 0],
  [0.95, 0.98, 1, 0.85],
  [0.9, 0.96, 1, 0.8],
  [0.85, 0.93, 1, 0],
];
const GLINT: Ramp = [
  [0.8, 0.95, 1, 0],
  [0.95, 1, 1, 1],
  [0.7, 0.9, 1, 0.4],
  [0.5, 0.8, 1, 0],
];

/** น้ำแข็ง = ย่อตัวก่อนทุบ · กระแทกแบบกลาง (ก้อนน้ำแข็งแตก = มีแรงกระแทก) */
export const SLAM_ICE: SlamStyle = {
  ...IMPACT, flash: [0.2, 80], bright: [0.35, 90],
  emerge: (c) => {
    const k = inhale(c);
    return { sx: k, sy: k };
  },
};

/**
 * น้ำแข็ง (ขาว · ออกแบบเอง ตามแบบของเจ้าของโปรเจกต์ "ผลึกน้ำแข็งงอกเป็นก้อนแล้วแตก" · ไม่มีคลิปอ้างอิง):
 * ชาร์จ = ภาพเผยจากกลางเป็นก้อนน้ำแข็ง (ฝ้าขาวฟ้า + เหลี่ยมผลึก: reveal mode "ice") + ผลึกน้ำแข็งงอกยาวขึ้นรอบขอบการ์ด
 *   + ลายผลึกหกแฉกจาง ๆ หลังตัว
 * ทุบ = ก้อนน้ำแข็งแตกเป็นเหลี่ยมจากกลางออก (uBreak) + ผลึกรอบตัวแตกกระเด็น + เศษน้ำแข็ง/ผงน้ำแข็งพุ่ง + วงคลื่นความเย็น + สายฟ้าฟ้าซีด
 * หลังทุบ = หิมะร่วงช้า · ประกายน้ำแข็งระยิบทั่วจอ · หมอกเย็นลอยต่ำ · สายฟ้าครั้งที่ 2
 */
export const ICE: Theme3D = {
  slam: SLAM_ICE,
  back: "#071321",
  edge: "#01040a",
  rim: "#bfe9ff",
  flash: "#eef9ff",
  glow: "#6ec8ff",
  glowAmt: 0.35,
  reveal: { burn: "#d6f3ff", char: 0, mode: "ice" },
  build: ({ THREE, scene, camera, tex, r, dur, S, special, n, frame }) => {
    const A = refClock(S, dur);
    const bg = screenPlane(THREE, camera, ICE_BACK, { uTime: { value: 0 }, uGlow: { value: 0 }, uHex: { value: 0 }, uWave: { value: 0 }, uMist: { value: 0 }, uFlash: { value: 0 }, uFrost: { value: 0 }, uFrostBreak: { value: 0 }, uAurora: { value: 0 }, uStorm: { value: 0 }, uBliz: { value: 0 } }, 9);
    const iu = bg.u as unknown as Record<"uTime" | "uGlow" | "uHex" | "uWave" | "uMist" | "uFlash" | "uFrost" | "uFrostBreak" | "uAurora" | "uStorm" | "uBliz", { value: number }>;
    const bolts = new Bolts(THREE, scene, r, "#d8f4ff");
    const crystals = new Sprites(THREE, tex.gem, 80, true, 7);
    const bits = new Sprites(THREE, tex.shard, 260, true, 7);
    const dust = new Sprites(THREE, tex.soft, 240, true, 6);
    scene.add(crystals.mesh, bits.mesh, dust.mesh);
    const snow = new Sprites(THREE, tex.soft, 160, true, 4);
    const glints = new Sprites(THREE, tex.star, 40, true, 5);
    // เศษน้ำแข็งใหญ่พุ่งเข้าหาจอตอนแตก (อยู่หน้าการ์ด)
    const flyers = new Sprites(THREE, tex.shard, 40, true, 8);
    camera.add(snow.mesh, glints.mesh, flyers.mesh);
    // ลมหนาว (หลังทุบ): ริบบิ้นบางสีขาวฟ้า ม้วนรอบการ์ดแล้วคลายออก ทยอยเกิดเป็นระลอก (ให้พื้นหลังพลิ้วเท่าสีอื่น)
    // ต่างจากน้ำ: บางกว่า ซีดกว่า หมุนช้ากว่า เอียงหลายระนาบ + เกล็ดหิมะหลุดตามหาง
    const gusts: Arm[] = [];
    const nGust = special ? 9 : 7;
    for (let i = 0; i < nGust; i++) {
      const s = makeRibbon(THREE, "#ffffff", "#bfe8ff", "#3a78b8", r() * 40 + i * 13 + 200);
      scene.add(s.mesh);
      gusts.push({
        s,
        t0: i * (special ? 70 : 90) + R(r, 0, 40),
        phi: (i / nGust) * Math.PI * 2 + R(r, -0.4, 0.4),
        spd: R(r, 0.0032, 0.0048) * (i % 3 === 2 ? -1 : 1),
        r0: R(r, 1.05, 1.35),
        grow: R(r, 0.25, 0.45),
        L: R(r, 2.2, 3.2),
        w: R(r, 0.035, 0.06),
        tilt: R(r, -0.45, 0.45),
      });
    }
    const GM = 40;
    const gbuf = new Float32Array(GM * 3);
    // เสาผลึกยักษ์หลังการ์ด (งอกเป็นรัศมีจากกลาง) + พายุหิมะหมุนวนเข้าหาการ์ด
    const pillars = new Sprites(THREE, tex.gem, 24, true, 5);
    const vortex = new Sprites(THREE, tex.soft, 260, true, 6);
    scene.add(pillars.mesh, vortex.mesh);
    type Pl = { p: Part; th: number; len: number; t0: number };
    const pls: Pl[] = [];
    const NP = special ? 12 : 9;
    for (let i = 0; i < NP; i++) {
      pillars.add({ life: 99999, s0: 0.001, s1: 0.001, asp: 3.2, ramp: ICE_GEM });
      pls.push({ p: pillars.parts[pillars.parts.length - 1]!, th: ((i + R(r, -0.25, 0.25)) / NP) * Math.PI * 2 + 0.3, len: R(r, 1.05, 1.6) * (i % 2 ? 0.75 : 1), t0: R(r, 0.1, 0.5) });
    }
    type Vx = { p: Part; th: number; rad: number; w: number };
    let vxs: Vx[] = [];
    // ผลึกรอบขอบการ์ด: ชี้ออกจากกลาง · งอกตามเวลาเกิดของแต่ละอัน
    type Cr = { p: Part; u: number; side: number; out: number; len: number; t0: number; tilt: number };
    const crs: Cr[] = [];
    const NC = n(special ? 48 : 36);
    for (let i = 0; i < NC; i++) {
      crystals.add({ life: 99999, s0: 0.001, s1: 0.001, asp: 3, ramp: ICE_GEM });
      // ตำแหน่งบนเส้นรอบการ์ด (u 0..1 รอบสี่เหลี่ยม)
      // เป็นกลุ่มละ ~3 แท่ง (ตำแหน่งชิดกัน · ยาวต่างกัน · บานออกเป็นพัด) · โคนฝังในขอบการ์ด
      const g = Math.floor(i / 3);
      const k = i % 3;
      crs.push({ p: crystals.parts[crystals.parts.length - 1]!, u: ((g + 0.5) / Math.ceil(NC / 3) + R(r, -0.012, 0.012) + 1) % 1, side: 0, out: -R(r, 0.04, 0.09), len: R(r, 0.07, 0.2) * (k === 1 ? 1.35 : 1), t0: R(r, 0.05, 0.55), tilt: (k - 1) * 0.42 + R(r, -0.12, 0.12) });
    }
    const perim = (u: number, hw: number, hh: number) => {
      // เดินรอบสี่เหลี่ยมตามสัดส่วนความยาวด้าน · คืนจุด + ทิศชี้ออก
      const L = 4 * (hw + hh);
      let d = u * L;
      if (d < 2 * hw) return { x: -hw + d, y: hh, nx: 0, ny: 1 };
      d -= 2 * hw;
      if (d < 2 * hh) return { x: hw, y: hh - d, nx: 1, ny: 0 };
      d -= 2 * hh;
      if (d < 2 * hw) return { x: hw - d, y: -hh, nx: 0, ny: -1 };
      d -= 2 * hw;
      return { x: -hw, y: -hh + d, nx: -1, ny: 0 };
    };
    const end = dur * 0.86;
    let burst = false;
    let zap2 = 0;
    const acc = { snow: 0, glint: 0, vortex: 0 };
    const snowOne = (y0?: number) => {
      const z = R(r, 1.6, 5);
      const { hh, hw } = viewAt(camera, z);
      snow.add({ x: R(r, -hw, hw), y: y0 ?? R(r, -hh, hh), z: -z, vx: R(r, -0.03, 0.03) * z, vy: -R(r, 0.04, 0.09) * z, life: R(r, 1400, 2400), s0: R(r, 0.004, 0.009) * z, s1: R(r, 0.004, 0.009) * z, wob: 0.03 * z, ramp: SNOW });
    };
    const glintOne = () => {
      const z = R(r, 1.4, 2.6);
      const { hh, hw } = viewAt(camera, z);
      const sz = R(r, 0.05, 0.11) * z;
      const th = r() * Math.PI * 2;
      const rr = R(r, 0.45, 1.05);
      glints.add({ x: Math.cos(th) * hw * rr * 0.8, y: Math.sin(th) * hh * rr * 0.95, z: -z, life: R(r, 220, 420), s0: sz * 0.3, s1: sz, rot: R(r, -0.3, 0.3), ramp: GLINT });
    };
    const boom = () => {
      const fr = frame();
      // เสาผลึกแตก: กระเด็นออก + พุ่งเข้าหากล้อง
      for (const c of pls) {
        const p = c.p;
        const sp = R(r, 1.5, 3);
        p.vx = Math.cos(c.th) * sp;
        p.vy = Math.sin(c.th) * sp;
        p.vz = R(r, 2, 4);
        p.vr = R(r, -6, 6);
        p.drag = 1.2;
        p.gy = -1;
        p.age = 0;
        p.life = R(r, 380, 600);
        p.ramp = ICE_BIT;
      }
      pls.length = 0;
      // พายุหิมะถูกดูดหายเข้าก้อน
      for (const v of vxs) v.p.life = v.p.age + 60;
      vxs = [];
      // เศษใหญ่พุ่งเข้าหาจอ
      for (let i = 0; i < n(special ? 16 : 11); i++) {
        const z = R(r, 1.8, 2.7);
        const { hh, hw } = viewAt(camera, z);
        const th = r() * Math.PI * 2;
        const rr = R(r, 0.3, 0.6);
        flyers.add({ x: Math.cos(th) * hw * rr, y: Math.sin(th) * hh * rr, z: -z, vx: Math.cos(th) * R(r, 0.8, 1.8) * z, vy: Math.sin(th) * R(r, 0.8, 1.8) * z, vz: R(r, 1.2, 2.2), life: R(r, 380, 600), s0: R(r, 0.03, 0.05) * z, s1: R(r, 0.07, 0.12) * z, rot: R(r, 0, 6.28), vr: R(r, -7, 7), drag: 0.6, ramp: ICE_BIT });
      }
      // ผลึกรอบตัวแตกกระเด็น (ปล่อยตามฟิสิกส์)
      for (const c of crs) {
        const p = c.p;
        const pe = perim(c.u, fr.hw, fr.hh);
        const sp = R(r, 2, 4.5);
        p.vx = (pe.nx + R(r, -0.4, 0.4)) * sp;
        p.vy = (pe.ny + R(r, -0.4, 0.4)) * sp;
        p.vz = R(r, -1, 2);
        p.vr = R(r, -8, 8);
        p.drag = 1.6;
        p.gy = -1.2;
        p.age = 0;
        p.life = R(r, 450, 750);
        p.ramp = ICE_BIT;
      }
      crs.length = 0;
      // เศษน้ำแข็งจากก้อนที่แตก
      for (let i = 0; i < n(special ? 150 : 110); i++) {
        const x = R(r, -fr.hw, fr.hw);
        const y = fr.cy + R(r, -fr.hh, fr.hh);
        const th = Math.atan2(y - fr.cy, x) + R(r, -0.5, 0.5);
        const sp = R(r, 1.8, 5.5);
        bits.add({ x, y, z: R(r, 0, 0.4), vx: Math.cos(th) * sp, vy: Math.sin(th) * sp, vz: R(r, 0.5, 3), life: R(r, 400, 850), s0: R(r, 0.02, 0.05), s1: 0.008, rot: R(r, 0, 6.28), vr: R(r, -12, 12), drag: 1.8, gy: -2, ramp: ICE_BIT });
      }
      for (let i = 0; i < n(80); i++) {
        const th = r() * Math.PI * 2;
        const sp = R(r, 1, 3.5);
        dust.add({ x: Math.cos(th) * fr.hw * 0.6, y: fr.cy + Math.sin(th) * fr.hh * 0.6, z: R(r, -0.2, 0.3), vx: Math.cos(th) * sp, vy: Math.sin(th) * sp, life: R(r, 400, 800), s0: R(r, 0.02, 0.04), s1: R(r, 0.05, 0.09), drag: 2.4, ramp: SNOW });
      }
      for (let i = 0; i < n(40); i++) snowOne();
      bolts.zap(6, 0.6, 1.7);
    };
    return {
      frame: (t, dt) => {
        bg.fit();
        iu.uTime.value = t;
        const charge = span(t, 0, S);
        const after = t - S;
        const a = A(t);
        const out = span(t, end, dur);
        const fr = frame();
        let flash = 0;
        if (after < 0) {
          iu.uGlow.value = 0.45 * charge;
          iu.uHex.value = 0.7 * easeOut(charge);
          iu.uMist.value = 0.3 * charge;
          iu.uFrost.value = easeOut(span(charge, 0.05, 1));
          iu.uStorm.value = span(charge, 0, 0.3);
          // เสาผลึกยักษ์งอกจากหลังการ์ด
          for (const c of pls) {
            const g = easeOut(span(charge, c.t0, Math.min(1, c.t0 + 0.45)));
            const L = c.len * g * fr.hh;
            const p = c.p;
            const d = fr.hh * 0.35 + L * 0.5;
            p.x = Math.cos(c.th) * d * 1.25;
            p.y = fr.cy + Math.sin(c.th) * d;
            p.z = -0.7;
            p.vx = p.vy = p.vz = 0;
            p.rot = c.th - Math.PI / 2;
            p.s0 = p.s1 = L / 3.2 + 1e-4;
            p.age = 0.5 * p.life;
          }
          // พายุหิมะ: เกิดรอบนอก หมุนวน (ตามเข็ม) แล้วถูกดูดเข้าหาการ์ด เร็วขึ้นเมื่อใกล้
          const sdt = dt / 1000;
          acc.vortex += sdt * n(special ? 120 : 90) * (0.4 + 0.6 * charge);
          while (acc.vortex >= 1) {
            acc.vortex--;
            vortex.add({ x: 0, y: fr.cy, z: R(r, -0.4, 0.5), life: R(r, 700, 1100), s0: R(r, 0.012, 0.025), s1: R(r, 0.006, 0.012), drag: 0, stretch: 0.06, ramp: SNOW });
            vxs.push({ p: vortex.parts[vortex.parts.length - 1]!, th: r() * Math.PI * 2, rad: R(r, 1.2, 2) * fr.hh, w: R(r, 1.6, 2.6) });
          }
          vxs = vxs.filter((v) => v.p.age < v.p.life && v.rad > fr.hh * 0.12);
          for (const v of vxs) {
            const k = v.rad / fr.hh;
            v.th -= (v.w / (k + 0.35)) * sdt;
            v.rad *= Math.exp(-sdt * (1.1 + 1.2 * charge));
            const nx = Math.cos(v.th) * v.rad * 1.3;
            const ny = fr.cy + Math.sin(v.th) * v.rad;
            if (sdt > 0) {
              v.p.vx = (nx - v.p.x) / sdt;
              v.p.vy = (ny - v.p.y) / sdt;
            }
            if (v.p.age === 0) {
              v.p.x = nx;
              v.p.y = ny;
              v.p.vx = v.p.vy = 0;
            }
          }
          // ผลึกงอก: ยาวขึ้นตามเวลา (เริ่มคนละจังหวะ) · ชี้ออก + เอียงเล็กน้อย
          for (const c of crs) {
            const g = easeOut(span(charge, c.t0, Math.min(1, c.t0 + 0.4)));
            const pe = perim(c.u, fr.hw, fr.hh);
            const L = c.len * g * (fr.hh * 2.2);
            const ang = Math.atan2(pe.ny, pe.nx) + c.tilt;
            const p = c.p;
            p.x = pe.x + Math.cos(ang) * (L * 0.5 + c.out);
            p.y = fr.cy + pe.y + Math.sin(ang) * (L * 0.5 + c.out);
            p.z = 0.06;
            p.vx = p.vy = p.vz = 0;
            p.rot = ang - Math.PI / 2;
            p.s0 = p.s1 = (L / 3) * 1.1 + 1e-4;
            p.age = 0.5 * p.life;
          }
        } else {
          iu.uGlow.value = (0.55 + 0.5 * Math.exp(-a / 250)) * (1 - out);
          iu.uHex.value = (0.4 + 0.5 * Math.exp(-a / 300)) * (1 - out);
          iu.uWave.value = a < 600 ? easeOut(span(a, 0, 600)) : 0;
          iu.uMist.value = (0.45 + 0.2 * span(a, 200, 800)) * (1 - out);
          iu.uFlash.value = 0.25 * Math.max(0, 1 - after / 150);
          iu.uFrost.value = 1;
          iu.uStorm.value = Math.max(0, 1 - after / 200);
          iu.uBliz.value = span(a, 100, 500) * (1 - out);
          iu.uFrostBreak.value = span(after, 0, 380);
          iu.uAurora.value = span(a, 150, 750) * (1 - out);
        }
        if (!burst && t >= S) {
          burst = true;
          boom();
        }
        if (after >= 0 && zap2 < 2 && a >= 370 + zap2 * 70) {
          bolts.zap(zap2 ? 5 : 8, 0.7, 2.3);
          zap2++;
        }
        if (after >= 0 && a >= 370 && a < 470) flash = 0.3 * (1 - (a - 370) / 100);
        const s = dt / 1000;
        const live = after >= 0 && t < end;
        acc.snow += s * (live ? n(special ? 30 : 22) : 0);
        while (acc.snow >= 1) {
          acc.snow--;
          snowOne(viewAt(camera, 3).hh * 1.15);
        }
        acc.glint += s * (live ? n(a < 1000 ? 14 : 7) : 0);
        while (acc.glint >= 1) {
          acc.glint--;
          glintOne();
        }
        // ลมหนาว: ริบบิ้นม้วนคลาย + หิมะหลุดจากหัวริบบิ้น
        for (const o of gusts) {
          if (after < 0 || a < o.t0) {
            o.s.hide();
            continue;
          }
          const op = armPoints(o, a, gbuf, GM);
          (o.s.mat.uniforms.uOp as { value: number }).value = op * 0.8 * (1 - out);
          (o.s.mat.uniforms.uTime as { value: number }).value = t;
          const k = 1 + 0.8 * span(a - o.t0, 0, 900);
          o.s.set(gbuf, GM, (u) => o.w * k * Math.pow(u, 0.5) * Math.sin(Math.PI * Math.min(1, u * 1.05)) ** 0.6);
          if (op > 0.2 && t < end && r() < 0.35) {
            const j = GM - 1 - Math.floor(r() * 8);
            dust.add({ x: gbuf[j * 3]!, y: gbuf[j * 3 + 1]!, z: gbuf[j * 3 + 2]!, vx: R(r, -0.2, 0.2), vy: R(r, -0.3, 0.05), life: R(r, 500, 900), s0: R(r, 0.012, 0.022), s1: 0.004, drag: 0.8, wob: 0.03, ramp: SNOW });
          }
        }
        // หิมะลอยตามลมเป็นระลอก (แรง-เบา + ม้วน) แทนการตกตรง ๆ
        if (after >= 0) {
          const gw = 0.55 + 0.45 * Math.sin(t * 0.0021) + 0.25 * Math.sin(t * 0.0047 + 1.3);
          for (const p of snow.parts) {
            const z = -p.z;
            const f = (Math.sin(p.y * 2.2 / z + t * 0.003 + p.seed) * 0.6 + gw) * z;
            p.vx += (f * 0.35 - p.vx) * Math.min(1, s * 2.5);
            p.vy += Math.cos(p.x * 1.8 / z + t * 0.0025 + p.seed) * 0.06 * z * s * 6;
          }
        }
        for (const p of [crystals, bits, dust, snow, glints, flyers, pillars, vortex]) p.update(dt, t);
        bolts.update(dt);
        return { rim: after < 0 ? charge * 0.6 : (0.5 + 0.5 * Math.exp(-after / 300)) * (1 - out), flash };
      },
      dispose: () => {
        gusts.forEach((o) => o.s.dispose());
        bolts.dispose();
      },
    };
  },
};

// ---------------------------------------------------------------- ไอดอล (เผ่า [ดีว่า])

/**
 * ฉากหลังคอนเสิร์ต (ชั้นแบนเต็มจอ · บวกแสง · ออกแบบเอง ตามแบบที่เจ้าของโปรเจกต์เลือก "ผสม": เวทีคอนเสิร์ต + ดาว/โน้ต/ริบบิ้นรอบการ์ด):
 * สปอตไลต์ 6 ดวงจากขอบบน (uConv = ส่ายมารวมที่การ์ด · 0 = ส่ายอิสระตามจังหวะ) · แท่งไฟเชียร์ 2 แถวโบกจากขอบล่าง (uCrowd)
 * · หมอกเวทีสีชมพูม่วง · แสงวาบ (คลื่นเสียงวงแหวนเอาออกแล้ว: เจ้าของโปรเจกต์ 2026-12-18)
 */
const IDOL_BACK = /* glsl */ `
uniform float uTime;
uniform float uGlow;
uniform float uSpot;
uniform float uConv;
uniform float uCrowd;
uniform float uWave;
uniform float uWave2;
uniform float uFlash;
uniform float uStage;
uniform float uAspect;
uniform vec2 uC;
varying vec2 vUv;
${GLSL_NOISE}
vec3 pal(float h) {
  return 0.6 + 0.4 * cos(6.2832 * (h + vec3(0.0, 0.33, 0.67)));
}
void main() {
  vec2 p = (vUv - uC) * vec2(uAspect, 1.0);
  float r = length(p);
  float t = uTime * 0.001;
  float ex = uAspect * 0.5;
  // หมอกเวที: ชมพูม่วงหลังตัว + ม่วงเข้มทั้งจอ (ไหลช้า)
  float haze = 0.6 + 0.4 * fbm(vec2(p.x * 2.0 + t * 0.2, p.y * 3.0 - t * 0.15));
  vec3 c = vec3(0.42, 0.08, 0.34) * uGlow * exp(-r * 3.0) + vec3(0.12, 0.04, 0.22) * uGlow * 0.7 * haze;
  // เวที (เจ้าของโปรเจกต์ 2026-12-18 "ไหนเวที"): พื้นวงรีใต้การ์ด (หลังการ์ด = ซ่อนส่วนหลัง) · ขอบหน้าเป็นเส้นไฟพาสเทลไล่สี
  // · หน้าเวทีเป็นแถบไฟ LED วิ่ง · วงแสงสปอตไลต์ตกบนพื้นเคลื่อนช้า ๆ
  {
    float rx = ex * 0.82;
    float cyS = -0.315;
    float ry = 0.085;
    vec2 sp = vec2(p.x / rx, (p.y - cyS) / ry);
    float sd = length(sp);
    float floorM = smoothstep(1.0, 0.96, sd);
    float sheen = 0.5 + 0.5 * fbm(vec2(p.x * 6.0 + t * 0.3, p.y * 20.0));
    c += vec3(0.16, 0.07, 0.22) * floorM * (0.6 + 0.4 * sheen) * uStage;
    for (int j = 0; j < 3; j++) {
      float fj = float(j);
      vec2 pc = vec2(rx * 0.6 * sin(t * (0.5 + fj * 0.13) + fj * 2.1), cyS + ry * 0.25 * cos(t * 0.7 + fj));
      vec2 dq = (p - pc) / vec2(rx * 0.22, ry * 0.55);
      c += pal(fj * 0.33 + 0.78) * exp(-dot(dq, dq)) * floorM * 0.35 * uStage;
    }
    float front = step(sp.y, 0.15);
    float rim = exp(-pow(sd - 1.0, 2.0) / 0.0009) * front;
    c += pal(p.x / rx * 0.5 + t * 0.15) * rim * 0.9 * uStage;
    float fy = cyS - ry * sqrt(max(0.0, 1.0 - sp.x * sp.x));
    float face = step(abs(p.x), rx) * smoothstep(fy + 0.002, fy - 0.004, p.y) * smoothstep(fy - 0.05, fy - 0.035, p.y);
    float led = smoothstep(0.35, 0.0, abs(fract(p.x * 55.0) - 0.5)) * smoothstep(0.012, 0.0, abs(p.y - (fy - 0.02)));
    float run = 0.55 + 0.45 * sin(p.x * 14.0 - t * 6.0);
    c += vec3(0.08, 0.03, 0.12) * face * uStage + pal(p.x * 2.0 - t * 0.4) * led * run * face * 0.9 * uStage;
  }
  // สปอตไลต์ / ไฟเชียร์ = sprite ติดกล้องใน IDOL.build (วาดใน shader แล้วเป็นแท่งแข็ง/บล็อกเหลี่ยม · เจ้าของโปรเจกต์ 2026-12-18)
  c += vec3(1.0, 0.86, 0.96) * uFlash * exp(-r * 2.2);
  gl_FragColor = vec4(c, 1.0);
}`;

/** สีพาสเทลของไอดอล (ชมพู ฟ้า เหลือง ม่วง เขียวมิ้นต์) */
const IDOL_COLS: [number, number, number][] = [
  [1, 0.55, 0.82],
  [0.55, 0.85, 1],
  [1, 0.9, 0.45],
  [0.78, 0.6, 1],
  [0.6, 1, 0.82],
];
const fadeRamp = ([r0, g0, b0]: [number, number, number], peak = 1): Ramp => [
  [r0, g0, b0, 0],
  [r0, g0, b0, peak],
  [r0, g0, b0, peak * 0.9],
  [r0, g0, b0, 0],
];
const IDOL_RAMPS = IDOL_COLS.map((c) => fadeRamp(c));
const IDOL_SOFT = IDOL_COLS.map((c) => fadeRamp(c, 0.75));
const IDOL_WHITE: Ramp = [
  [1, 0.95, 1, 0],
  [1, 0.98, 1, 1],
  [1, 0.9, 0.98, 0.8],
  [1, 0.8, 0.95, 0],
];

/** ไอดอล = ขึ้นเวทีแบบเด้งดึ๋ง: ขยายจากเล็กนิดหนึ่ง + ยืด-หดตามจังหวะ · กระแทกเบา (ไม่สั่นแรง) */
export const SLAM_IDOL: SlamStyle = {
  ...IMPACT,
  flash: [0.32, 100],
  bright: [0.6, 110],
  shake: { ...IMPACT.shake, amp: 0.035 },
  kick: { z: 0.16, ms: 70, osc: 0 },
  emerge: (c, t) => {
    const k = 0.9 + 0.1 * easeOut(c);
    const bob = Math.sin(t * 0.02) * (1 - c) * 0.02;
    return { sx: k * (1 + bob), sy: k * (1 - bob) };
  },
};

/**
 * ไอดอล (เผ่า [ดีว่า] · ออกแบบเอง ตามแบบที่เจ้าของโปรเจกต์เลือก "ผสมทั้งสองแบบ" 2026-12-18):
 * ชาร์จ = ไฟเวทีสลัว สปอตไลต์ส่ายมารวมที่การ์ด + ดาว/โน้ตเพลงวนดูดเข้าหาการ์ด
 * ทุบ = หัวใจ/ดาว/กระดาษพลุระเบิดออก (กระดาษพุ่งเข้าจอ)
 * หลังทุบ = สปอตไลต์แยกส่ายตามจังหวะ · แท่งไฟเชียร์โบกจากขอบล่าง · ริบบิ้นพาสเทลโคจรรอบการ์ด · กระดาษพลุร่วงพลิ้ว
 *   · โน้ตเพลงลอยขึ้น · ประกายดาว · จังหวะที่สอง (a ~370) = วงแหวนเสียงอีกชุด + หัวใจเด้ง
 */
export const IDOL: Theme3D = {
  // เจ้าของโปรเจกต์ 2026-12-18 "FX เยอะเกินไป": ลดกระดาษพลุ/หัวใจ/ดาว/ประกาย/ริบบิ้นลงราว 1/2–2/3 · แท่งไฟเชียร์จางลง
  slam: SLAM_IDOL,
  back: "#14051c",
  edge: "#030006",
  backAlpha: [0.72, 0.9],
  rim: "#ffb3e6",
  flash: "#fff0fa",
  glow: "#ff5fc8",
  glowAmt: 0.25,
  reveal: { burn: "#ffd6f2", char: 0 },
  build: ({ THREE, scene, camera, tex, r, dur, S, special, n, frame, cue }) => {
    const A = refClock(S, dur);
    const dimAt = cue?.dim ?? (() => 0);
    const unifyAt = cue?.unify ?? (() => 0);
    /** สีไฟเชียร์ตอนเป็นสีเดียวทั้งฮอลล์ (ชมพู) */
    const UNI: readonly [number, number, number] = [1, 0.42, 0.78];
    const bg = screenPlane(THREE, camera, IDOL_BACK, { uTime: { value: 0 }, uGlow: { value: 0 }, uSpot: { value: 0 }, uConv: { value: 1 }, uCrowd: { value: 0 }, uWave: { value: 0 }, uWave2: { value: 0 }, uFlash: { value: 0 }, uStage: { value: 0 } }, 9);
    const iu = bg.u as unknown as Record<"uTime" | "uGlow" | "uSpot" | "uConv" | "uCrowd" | "uWave" | "uWave2" | "uFlash" | "uStage", { value: number }>;
    // รอบการ์ด (โลก)
    const stars = new Sprites(THREE, tex.star5, 160, true, 7);
    const notes = new Sprites(THREE, tex.note, 120, true, 7);
    const hearts = new Sprites(THREE, tex.heart, 90, true, 7);
    scene.add(stars.mesh, notes.mesh, hearts.mesh);
    // หน้าจอ (ติดกล้อง): กระดาษพลุ (ทึบ) + ประกาย
    const confetti = new Sprites(THREE, tex.paper, 260, false, 8);
    const glints = new Sprites(THREE, tex.star, 40, true, 5);
    camera.add(confetti.mesh, glints.mesh);
    // สปอตไลต์ (หลังการ์ด · ติดกล้อง): ลำแสงวงรียาวฟุ้ง + จุดกำเนิดสว่างเหนือขอบจอ · ไฟเชียร์ = แท่งแสงนุ่มโบกจากขอบล่าง
    const flat = (c: readonly [number, number, number], al: number): Ramp => [0, 1, 2, 3].map(() => [c[0], c[1], c[2], al] as [number, number, number, number]);
    const BEAM_Z = 6;
    const PEN_Z = 5;
    const beams = new Sprites(THREE, tex.soft, 24, true, 2);
    // ผู้ชม: เงาศีรษะเรียงแถวขอบล่าง (ทึบ) · ไฟเชียร์ = แสงเรืองสี (นุ่ม) + แกนแท่งสีขาวอมสี
    const heads = new Sprites(THREE, tex.soft, 40, false, 3);
    const pens = new Sprites(THREE, tex.soft, 90, true, 4);
    const cores = new Sprites(THREE, tex.stick, 90, true, 5);
    camera.add(beams.mesh, heads.mesh, pens.mesh, cores.mesh);
    const BEAM_COLS = [
      [1, 0.75, 0.92],
      [0.8, 0.85, 1],
      [1, 0.9, 0.8],
      [0.9, 0.78, 1],
      [0.75, 0.95, 1],
      [1, 0.8, 0.85],
    ] as const;
    // 6 ดวง (เจ้าของโปรเจกต์ 2026-12-18: เพิ่มอีก 2)
    const bms = [-0.85, -0.52, -0.18, 0.18, 0.52, 0.85].map((x, i) => {
      const mk = () => {
        beams.add({ life: 99999, s0: 0.001, s1: 0.001, ramp: flat(BEAM_COLS[i]!, 0) });
        return beams.parts[beams.parts.length - 1]!;
      };
      return { beam: mk(), core: mk(), src: mk(), x, ph: R(r, 0, 6.28), col: BEAM_COLS[i]! };
    });
    const NHEAD = n(special ? 22 : 18);
    const hds = Array.from({ length: NHEAD }, (_, i) => {
      heads.add({ life: 99999, s0: 0.001, s1: 0.001, ramp: flat([0.03, 0.01, 0.05], 0) });
      return { p: heads.parts[heads.parts.length - 1]!, x: ((i + R(r, 0.25, 0.75)) / NHEAD) * 2 - 1, sz: R(r, 0.85, 1.15), ph: R(r, 0, 6.28) };
    });
    const NPEN = n(special ? 34 : 26);
    const pls = Array.from({ length: NPEN }, (_, i) => {
      const c = IDOL_COLS[Math.floor(r() * IDOL_COLS.length)]!;
      pens.add({ life: 99999, s0: 0.001, s1: 0.001, ramp: flat(c, 0) });
      cores.add({ life: 99999, s0: 0.001, s1: 0.001, ramp: flat(c, 0) });
      return { p: pens.parts[pens.parts.length - 1]!, core: cores.parts[cores.parts.length - 1]!, x: ((i + R(r, 0.2, 0.8)) / NPEN) * 2 - 1, dy: R(r, -0.04, 0.03), len: R(r, 0.15, 0.21), ph: R(r, 0, 6.28), sp: R(r, 0.9, 1.15), col: c };
    });
    // ริบบิ้นพาสเทลโคจรรอบการ์ดแล้วคลายออก (ใช้ armPoints ร่วมกับน้ำ/น้ำแข็ง)
    const RIB = [
      ["#ffffff", "#ff9ad8", "#b3247a"],
      ["#ffffff", "#8fdcff", "#2a63c9"],
      ["#fffbe0", "#ffe27a", "#d08a12"],
      ["#ffffff", "#c9a2ff", "#5d2fc4"],
    ] as const;
    const ribs: Arm[] = [];
    const nRib = special ? 4 : 3;
    for (let i = 0; i < nRib; i++) {
      const c = RIB[i % RIB.length]!;
      const s = makeRibbon(THREE, c[0], c[1], c[2], r() * 40 + i * 17 + 300);
      scene.add(s.mesh);
      ribs.push({
        s,
        t0: 30 + i * (special ? 80 : 100) + R(r, 0, 40),
        phi: (i / nRib) * Math.PI * 2 + R(r, -0.3, 0.3),
        spd: R(r, 0.0035, 0.005) * (i % 2 ? -1 : 1),
        r0: R(r, 0.95, 1.2),
        grow: R(r, 0.3, 0.5),
        L: R(r, 2, 2.8),
        w: R(r, 0.05, 0.08),
        tilt: R(r, -0.4, 0.4),
      });
    }
    const RM = 40;
    const rbuf = new Float32Array(RM * 3);
    const col = () => IDOL_RAMPS[Math.floor(r() * IDOL_RAMPS.length)]!;
    const soft = () => IDOL_SOFT[Math.floor(r() * IDOL_SOFT.length)]!;
    const end = dur * 0.86;
    let burst = false;
    let beat2 = false;
    const acc = { swirl: 0, fall: 0, note: 0, glint: 0, heart: 0 };
    // ชาร์จ: ดาว/โน้ตเกิดรอบนอก หมุนวนดูดเข้าหาการ์ด
    type Sw = { p: Part; th: number; rad: number; w: number };
    let sws: Sw[] = [];
    const confettiOne = (burstOut: boolean) => {
      const z = R(r, 1.5, 2.7);
      const { hh, hw } = viewAt(camera, z);
      const sz = R(r, 0.018, 0.03) * z;
      if (burstOut) {
        const th = r() * Math.PI * 2;
        const sp = R(r, 0.5, 1.5) * z;
        confetti.add({ x: Math.cos(th) * hw * 0.08, y: Math.sin(th) * hh * 0.08, z: -z, vx: Math.cos(th) * sp, vy: Math.sin(th) * sp + 0.25 * z, life: R(r, 1200, 2000), s0: sz, s1: sz, rot: R(r, 0, 6.28), vr: R(r, -6, 6), drag: 1.4, gy: -0.35 * z, wob: 0.02 * z, ramp: col() });
      } else {
        confetti.add({ x: R(r, -hw, hw), y: hh * 1.08, z: -z, vx: R(r, -0.05, 0.05) * z, vy: -R(r, 0.08, 0.16) * z, life: R(r, 1800, 2600), s0: sz, s1: sz, rot: R(r, 0, 6.28), vr: R(r, -4, 4), drag: 0.2, wob: 0.04 * z, ramp: col() });
      }
    };
    const noteUp = () => {
      const fr = frame();
      const side = r() < 0.5 ? -1 : 1;
      const x = side * fr.hw * R(r, 1.05, 1.6);
      notes.add({ x, y: fr.cy + R(r, -fr.hh, fr.hh * 0.3), z: R(r, -0.3, 0.4), vx: side * R(r, 0.02, 0.12), vy: R(r, 0.25, 0.5), life: R(r, 1100, 1700), s0: R(r, 0.06, 0.09), s1: R(r, 0.08, 0.12), rot: R(r, -0.4, 0.4), vr: R(r, -0.6, 0.6), asp: 1.5, drag: 0.3, wob: 0.06, ramp: soft() });
    };
    const glintOne = () => {
      const z = R(r, 1.4, 2.6);
      const { hh, hw } = viewAt(camera, z);
      const sz = R(r, 0.06, 0.12) * z;
      glints.add({ x: R(r, -hw, hw) * 0.9, y: R(r, -hh * 0.6, hh) * 0.9, z: -z, life: R(r, 240, 420), s0: sz * 0.3, s1: sz, rot: R(r, -0.3, 0.3), ramp: IDOL_WHITE });
    };
    const heartPop = (count: number, sp0: number, sp1: number) => {
      const fr = frame();
      for (let i = 0; i < count; i++) {
        const th = r() * Math.PI * 2;
        const sp = R(r, sp0, sp1);
        hearts.add({ x: Math.cos(th) * fr.hw * 0.5, y: fr.cy + Math.sin(th) * fr.hh * 0.5, z: R(r, 0, 0.5), vx: Math.cos(th) * sp, vy: Math.sin(th) * sp + 0.3, life: R(r, 600, 1100), s0: R(r, 0.05, 0.09), s1: R(r, 0.09, 0.16), rot: R(r, -0.4, 0.4), vr: R(r, -1.5, 1.5), drag: 2, gy: 0.2, ramp: col() });
      }
    };
    const boom = () => {
      const fr = frame();
      // ดาวที่วนอยู่ = ระเบิดออกเป็นประกาย
      for (const v of sws) v.p.life = v.p.age + 60;
      sws = [];
      for (let i = 0; i < n(special ? 32 : 22); i++) {
        const th = r() * Math.PI * 2;
        const sp = R(r, 1.5, 4.5);
        stars.add({ x: Math.cos(th) * fr.hw * 0.4, y: fr.cy + Math.sin(th) * fr.hh * 0.4, z: R(r, -0.2, 0.5), vx: Math.cos(th) * sp, vy: Math.sin(th) * sp, vz: R(r, 0, 1.5), life: R(r, 500, 950), s0: R(r, 0.05, 0.09), s1: 0.015, rot: R(r, 0, 6.28), vr: R(r, -5, 5), drag: 2.2, ramp: r() < 0.4 ? IDOL_WHITE : col() });
      }
      heartPop(n(special ? 9 : 6), 1.4, 3.5);
      for (let i = 0; i < n(special ? 36 : 26); i++) confettiOne(true);
    };
    return {
      frame: (t, dt) => {
        bg.fit();
        iu.uTime.value = t;
        const charge = span(t, 0, S);
        const after = t - S;
        const a = A(t);
        const out = span(t, end, dur);
        const fr = frame();
        const s = dt / 1000;
        let flash = 0;
        if (after < 0) {
          iu.uGlow.value = 0.4 * charge;
          iu.uSpot.value = 0.9 * easeOut(charge);
          iu.uConv.value = easeOut(span(charge, 0.2, 1));
          iu.uStage.value = easeOut(charge);
        } else {
          iu.uStage.value = 1 - out;
          iu.uGlow.value = (0.45 + 0.35 * Math.exp(-a / 300)) * (1 - out);
          iu.uSpot.value = (0.75 + 0.35 * Math.exp(-a / 200)) * (1 - out);
          iu.uConv.value = 1 - easeOut(span(a, 120, 650));
          iu.uCrowd.value = 0.7 * easeOut(span(a, 120, 520)) * (1 - out);
          iu.uWave.value = span(a, 0, 750);
          iu.uWave2.value = a >= 370 ? span(a, 370, 1050) : 0;
          iu.uFlash.value = 0.3 * Math.max(0, 1 - after / 150);
        }
        const dim = dimAt(t);
        const uni = unifyAt(t);
        if (dim > 0) {
          iu.uSpot.value *= 1 - dim;
          iu.uGlow.value *= 1 - 0.85 * dim;
          iu.uStage.value *= 1 - 0.7 * dim;
        }
        // ชาร์จ: ดาว/โน้ตหมุนวนเข้าหาการ์ด (ทวนเข็ม · เร็วขึ้นเมื่อใกล้)
        if (after < 0) {
          acc.swirl += s * n(special ? 90 : 60);
          while (acc.swirl >= 1) {
            acc.swirl--;
            const isNote = r() < 0.35;
            const sp = isNote ? notes : stars;
            sp.add({ x: 0, y: fr.cy, z: R(r, -0.3, 0.5), life: R(r, 500, 800), s0: isNote ? 0.07 : 0.05, s1: isNote ? 0.05 : 0.025, rot: R(r, 0, 6.28), vr: R(r, -4, 4), asp: isNote ? 1.5 : 1, drag: 0, ramp: col() });
            sws.push({ p: sp.parts[sp.parts.length - 1]!, th: r() * Math.PI * 2, rad: R(r, 1.3, 2) * fr.hh, w: R(r, 2, 3.2) });
          }
          sws = sws.filter((v) => v.p.age < v.p.life && v.rad > fr.hh * 0.15);
          for (const v of sws) {
            v.th += (v.w / (v.rad / fr.hh + 0.3)) * s;
            v.rad *= Math.exp(-s * 3.2);
            const nx = Math.cos(v.th) * v.rad * 1.3;
            const ny = fr.cy + Math.sin(v.th) * v.rad;
            if (v.p.age === 0) {
              v.p.x = nx;
              v.p.y = ny;
            } else if (s > 0) {
              v.p.vx = (nx - v.p.x) / s;
              v.p.vy = (ny - v.p.y) / s;
            }
          }
        }
        if (!burst && t >= S) {
          burst = true;
          boom();
        }
        // จังหวะที่สอง: หัวใจเด้งอีกชุด + วาบเบา
        if (!beat2 && after >= 0 && a >= 370) {
          beat2 = true;
          heartPop(n(special ? 4 : 3), 0.8, 2);
        }
        if (after >= 0 && a >= 370 && a < 460) flash = 0.2 * (1 - (a - 370) / 90);
        // ริบบิ้นพาสเทล
        for (const o of ribs) {
          if (after < 0 || a < o.t0) {
            o.s.hide();
            continue;
          }
          const op = armPoints(o, a, rbuf, RM);
          (o.s.mat.uniforms.uOp as { value: number }).value = op * 0.85 * (1 - out);
          (o.s.mat.uniforms.uTime as { value: number }).value = t;
          const k = 1 + 0.6 * span(a - o.t0, 0, 800);
          o.s.set(rbuf, RM, (u) => o.w * k * Math.pow(u, 0.55) * Math.sin(Math.PI * Math.min(1, u * 1.05)) ** 0.6);
        }
        // กระดาษพลุพลิ้ว: แผ่นกระดาษหมุนรอบแกนตัวเอง = ความสูงยืด-หดตามมุม
        for (const p of confetti.parts) p.asp = 0.12 + 0.88 * Math.abs(Math.sin(t * 0.011 + p.seed * 3));
        const live = after >= 0 && t < end;
        acc.fall += s * (live ? n(special ? 20 : 14) : 0);
        while (acc.fall >= 1) {
          acc.fall--;
          confettiOne(false);
        }
        acc.note += s * (live && a > 150 ? n(special ? 4 : 3) : 0);
        while (acc.note >= 1) {
          acc.note--;
          noteUp();
        }
        acc.glint += s * (live ? n(a < 900 ? 7 : 3) : 0);
        while (acc.glint >= 1) {
          acc.glint--;
          glintOne();
        }
        acc.heart += s * 0;
        while (acc.heart >= 1) {
          acc.heart--;
          heartPop(1, 0.3, 0.8);
        }
        // สปอตไลต์: ตอนชาร์จเล็งมารวมที่การ์ด → หลังทุบแยกส่ายช้า ๆ
        {
          const { hh, hw } = viewAt(camera, BEAM_Z);
          const spotA = (after < 0 ? easeOut(charge) : (0.75 + 0.25 * Math.exp(-a / 250)) * (1 - out)) * (1 - dim);
          const conv = after < 0 ? easeOut(span(charge, 0.2, 1)) : 1 - easeOut(span(a, 150, 700));
          for (const b of bms) {
            const ox = b.x * hw * 0.85;
            const oy = hh * 1.08;
            const aim = Math.atan2(-ox, oy + hh * 0.05);
            const swing = aim * 0.45 + 0.3 * Math.sin(t * 0.0007 * (1 + b.x * 0.2) + b.ph);
            const th = swing + (aim - swing) * conv;
            const L = hh * 2.1;
            const W = hh * 0.42;
            const p = b.beam;
            p.x = ox + Math.sin(th) * L * 0.5;
            p.y = oy - Math.cos(th) * L * 0.5;
            p.z = -BEAM_Z;
            p.vx = p.vy = p.vz = 0;
            p.rot = th;
            p.s0 = p.s1 = W;
            p.asp = L / W;
            p.age = 0;
            p.ramp = flat(b.col, 0.85 * spotA);
            // แกนลำแสง: แคบ สว่าง ขาวอมสี
            const k = b.core;
            k.x = p.x;
            k.y = p.y;
            k.z = -BEAM_Z;
            k.vx = k.vy = k.vz = 0;
            k.rot = th;
            k.s0 = k.s1 = W * 0.3;
            k.asp = L / (W * 0.3);
            k.age = 0;
            k.ramp = flat([0.5 + 0.5 * b.col[0], 0.5 + 0.5 * b.col[1], 0.5 + 0.5 * b.col[2]], 0.45 * spotA);
            const g = b.src;
            g.x = ox;
            g.y = oy - hh * 0.04;
            g.z = -BEAM_Z;
            g.vx = g.vy = g.vz = 0;
            g.s0 = g.s1 = hh * 0.32;
            g.age = 0;
            g.ramp = flat(b.col, 0.9 * spotA);
          }
        }
        // ไฟเชียร์: แท่งแสงนุ่มหลายสีโบกซ้าย-ขวาจากใต้ขอบล่าง (คนละจังหวะเล็กน้อย)
        {
          const { hh, hw } = viewAt(camera, PEN_Z);
          const crowd = after < 0 ? 0 : 0.85 * easeOut(span(a, 120, 520)) * (1 - out);
          // เงาศีรษะผู้ชม (โยกขึ้นลงเบา ๆ ตามจังหวะ)
          for (const h of hds) {
            const p = h.p;
            const sz = hh * 0.17 * h.sz;
            p.x = h.x * hw;
            p.y = -hh * 1.0 + sz * 0.15 + Math.abs(Math.sin(t * 0.0045 + h.ph)) * hh * 0.012;
            p.z = -PEN_Z;
            p.vx = p.vy = p.vz = 0;
            p.s0 = p.s1 = sz;
            p.asp = 1.1;
            p.age = 0;
            p.ramp = flat([0.03, 0.01, 0.05], 0.92 * Math.min(1, crowd * 1.4));
          }
          for (const q of pls) {
            // สีเดียวทั้งฮอลล์ = โบกพร้อมกัน (ความเร็ว/เฟสเข้าหากัน)
            const ang = 0.42 * Math.sin(t * 0.0045 * (q.sp + (1 - q.sp) * uni) + q.ph * (1 - uni));
            const qc: [number, number, number] = [q.col[0] + (UNI[0] - q.col[0]) * uni, q.col[1] + (UNI[1] - q.col[1]) * uni, q.col[2] + (UNI[2] - q.col[2]) * uni];
            const len = q.len * hh * 0.85;
            // มือชูแท่งจากระหว่างศีรษะ: ฐานสูงกว่าขอบล่างนิดหนึ่ง
            const bx = q.x * hw;
            const by = -hh * 0.93 + q.dy * hh;
            const cx = bx + Math.sin(ang) * len * 0.5;
            const cy = by + Math.cos(ang) * len * 0.5;
            const tw = crowd * (0.85 + 0.15 * Math.sin(t * 0.003 + q.ph));
            const p = q.p;
            p.x = cx;
            p.y = cy;
            p.z = -PEN_Z;
            p.vx = p.vy = p.vz = 0;
            p.rot = -ang;
            p.s0 = p.s1 = len / 2.2;
            p.asp = 2.6;
            p.age = 0;
            p.ramp = flat(qc, 0.55 * tw * (1 + 0.5 * uni));
            const k = q.core;
            k.x = cx;
            k.y = cy;
            k.z = -PEN_Z + 0.01;
            k.vx = k.vy = k.vz = 0;
            k.rot = -ang;
            k.s0 = k.s1 = len / 3.6;
            k.asp = 4;
            k.age = 0;
            k.ramp = flat([0.6 + 0.4 * qc[0], 0.6 + 0.4 * qc[1], 0.6 + 0.4 * qc[2]], tw);
          }
        }
        for (const p of [stars, notes, hearts, confetti, glints, beams, heads, pens, cores]) p.update(dt, t);
        const pulse = 0.85 + 0.15 * Math.sin(t * 0.0126);
        return { rim: after < 0 ? charge * 0.6 : (0.5 + 0.5 * Math.exp(-after / 300)) * pulse * (1 - out), flash };
      },
      dispose: () => {
        ribs.forEach((o) => o.s.dispose());
      },
    };
  },
};

export const THEMES_3D: Partial<Record<string, Theme3D>> = { fire: FIRE, water: WATER, dark: DARK, wind: WIND, holy: HOLY, ice: ICE, idol: IDOL };

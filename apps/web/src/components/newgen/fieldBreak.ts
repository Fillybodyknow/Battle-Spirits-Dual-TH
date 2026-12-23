/**
 * แอนิเมชันตอนสนามพัง (NewGen): 1) ภาพพื้นไล่จากเดิม → พังแล้ว ออกจากจุดที่โดน (ARENA_SHOW_FRAG breaking)
 * 2) เศษกระเด็นของแต่ละธีม (ไฟล์นี้) = แผ่นเล็ก ๆ หลายร้อยชิ้นในวัตถุเดียว ตำแหน่งคำนวณใน shader จากเวลา (ไม่มีงานต่อเฟรมบน CPU)
 *   ซากหิน = ก้อนหิน + ฝุ่น · ป่า = ใบไม้ + ดิน · หิมะ = เศษน้ำแข็ง + ละอองหิมะ · กรงพิธี = ผลึกม่วงลอยขึ้น · วิหาร = ทรายพุ่ง + ทอง · ภูเขาไฟ = ลาวากระเด็น + ถ่านไฟ · แกรนด์โรโล = อิฐ + ฝุ่นทอง
 */
import type * as THREE_NS from 'three';
import { keepShader, releaseMaterial } from './Stage';

/** ต่อธีม (ตามเลข shader): ระยะเวลา (วิ) · ความเร็วแนวพัง (หน่วย/วิ) · ธีมใหม่ต้องเพิ่ม + ท่าใน ARENA_SHOW_FRAG */
export const BREAK_POP: readonly (readonly [number, number])[] = [
  [1.7, 900],
  [2.4, 430],
  [1.6, 1900],
  [2.0, 720],
  [2.8, 300],
  [3.2, 460],
  [2.0, 760],
  [2.1, 1100],
  [2.6, 520],
  [2.4, 700],
  [2.6, 640],
  [2.4, 520],
  [2.3, 600],
  [2.2, 680],
  [2.2, 620],
  [2.2, 640],
  [2.2, 620],
  [2.3, 560],
  [2.3, 580],
];

interface Debris {
  /** สีชิ้น 2 สี · สีฝุ่น · สีประกาย */
  a: number[];
  b: number[];
  dust: number[];
  spark: number[];
  /** แรงดีดขึ้น · กระจายออก · แรงโน้มถ่วง · ขนาดชิ้น · ความยาว (1 = จัตุรัส) · 1 = เรืองแสงเอง · สัดส่วนฝุ่น / ประกาย */
  up: number;
  out: number;
  grav: number;
  size: number;
  long: number;
  glow: number;
  puff: number;
  sparks: number;
  /** ตัดมุม: 0 = ก้อนเหลี่ยมแบบอิฐ · 1 = แหลมแบบเศษน้ำแข็ง/ใบไม้ */
  cut: number;
}
const DEBRIS: Debris[] = [
  { a: [0.78, 0.78, 0.76], b: [0.42, 0.42, 0.44], dust: [0.72, 0.68, 0.62], spark: [1, 0.95, 0.85], up: 330, out: 330, grav: 900, size: 8.5, long: 1.05, glow: 0, puff: 0.22, sparks: 0, cut: 0.35 },
  { a: [0.42, 0.58, 0.2], b: [0.32, 0.21, 0.12], dust: [0.36, 0.27, 0.17], spark: [0.8, 1, 0.4], up: 230, out: 250, grav: 330, size: 7.5, long: 1.9, glow: 0, puff: 0.2, sparks: 0.05, cut: 1 },
  { a: [0.9, 0.98, 1], b: [0.5, 0.82, 0.98], dust: [0.86, 0.93, 1], spark: [0.75, 0.95, 1], up: 300, out: 400, grav: 800, size: 7.5, long: 1.9, glow: 0.35, puff: 0.26, sparks: 0.18, cut: 1.15 },
  { a: [0.62, 0.42, 1], b: [0.22, 0.17, 0.4], dust: [0.34, 0.16, 0.6], spark: [0.8, 0.6, 1], up: 130, out: 190, grav: -30, size: 8.5, long: 1.1, glow: 0.4, puff: 0.18, sparks: 0.24, cut: 0.1 },
  { a: [0.86, 0.72, 0.48], b: [0.56, 0.42, 0.26], dust: [0.86, 0.72, 0.48], spark: [1, 0.82, 0.36], up: 260, out: 250, grav: 620, size: 6.5, long: 1.2, glow: 0, puff: 0.42, sparks: 0.12, cut: 0.5 },
  { a: [1, 0.36, 0.05], b: [0.16, 0.12, 0.12], dust: [0.2, 0.15, 0.15], spark: [1, 0.62, 0.2], up: 420, out: 280, grav: 820, size: 7.5, long: 1.3, glow: 0.55, puff: 0.16, sparks: 0.4, cut: 0.6 },
  { a: [0.88, 0.75, 0.54], b: [0.6, 0.46, 0.3], dust: [0.86, 0.76, 0.58], spark: [1, 0.84, 0.42], up: 320, out: 310, grav: 880, size: 8, long: 1.55, glow: 0, puff: 0.24, sparks: 0.1, cut: 0 },
  { a: [0.62, 0.7, 0.8], b: [0.24, 0.3, 0.4], dust: [0.2, 0.23, 0.29], spark: [0.5, 0.92, 1], up: 360, out: 380, grav: 900, size: 8, long: 1.8, glow: 0, puff: 0.2, sparks: 0.42, cut: 0.45 },
  { a: [0.95, 0.96, 0.98], b: [0.72, 0.76, 0.84], dust: [0.62, 0.8, 0.95], spark: [0.55, 0.85, 1], up: 300, out: 320, grav: 860, size: 8.5, long: 1.5, glow: 0, puff: 0.32, sparks: 0.3, cut: 0.6 },
  { a: [0.42, 0.36, 0.7], b: [0.12, 0.1, 0.22], dust: [0.45, 0.25, 0.85], spark: [1, 0.85, 0.5], up: 120, out: 240, grav: -60, size: 8.5, long: 1.2, glow: 0.35, puff: 0.2, sparks: 0.36, cut: 0.4 },
  { a: [0.75, 0.14, 0.1], b: [0.42, 0.4, 0.38], dust: [0.28, 0.22, 0.2], spark: [1, 0.55, 0.15], up: 260, out: 300, grav: 360, size: 8, long: 1.6, glow: 0.2, puff: 0.24, sparks: 0.34, cut: 1 },
  { a: [0.32, 0.28, 0.28], b: [0.95, 0.68, 0.22], dust: [0.26, 0.2, 0.18], spark: [1, 0.55, 0.15], up: 320, out: 280, grav: 760, size: 8.5, long: 1.6, glow: 0.35, puff: 0.26, sparks: 0.4, cut: 0.9 },
  { a: [0.2, 0.2, 0.26], b: [0.8, 0.62, 0.32], dust: [0.2, 0.18, 0.22], spark: [1, 0.2, 0.28], up: 300, out: 300, grav: 720, size: 9, long: 1.5, glow: 0.4, puff: 0.24, sparks: 0.42, cut: 1 },
  // มิติภาพลวงตา: เศษกระจกเงินสีรุ้งลอยขึ้นช้า ๆ + ประกายฟ้า/ม่วง
  { a: [0.92, 0.95, 1], b: [0.62, 0.55, 0.95], dust: [0.7, 0.78, 1], spark: [0.5, 0.92, 1], up: 160, out: 260, grav: -40, size: 8, long: 1.7, glow: 0.4, puff: 0.2, sparks: 0.45, cut: 1.1 },
  // เมืองดิสโทเปีย: ก้อนคอนกรีต + ฝุ่นเทาเข้ม + ประกายไฟแดง
  { a: [0.34, 0.33, 0.37], b: [0.16, 0.15, 0.18], dust: [0.2, 0.19, 0.22], spark: [1, 0.25, 0.35], up: 320, out: 310, grav: 860, size: 8.5, long: 1.2, glow: 0.15, puff: 0.26, sparks: 0.5, cut: 0.35 },
  // จักรพรรดิเทพ: เศษแกรนิต/เกราะขาว + ชิ้นทอง + ฝุ่นขาว + ประกายไฟกลไกฟ้า
  { a: [0.93, 0.92, 0.89], b: [0.82, 0.64, 0.3], dust: [0.86, 0.85, 0.82], spark: [0.45, 0.78, 1], up: 300, out: 300, grav: 820, size: 8, long: 1.3, glow: 0.12, puff: 0.24, sparks: 0.42, cut: 0.5 },
  // ไชนิ่งฮาท: เศษกระจกฟ้า + โลหะม่วง + ประกายชมพู/ฟ้า
  { a: [0.6, 0.88, 1], b: [0.58, 0.34, 0.82], dust: [0.7, 0.55, 0.9], spark: [1, 0.55, 0.85], up: 300, out: 300, grav: 760, size: 7.5, long: 1.3, glow: 0.3, puff: 0.22, sparks: 0.5, cut: 0.8 },
  // จอมมารสวรรค์: เศษเกราะดำอมม่วงขอบเรือง + ฝุ่นม่วงเข้ม + ประกาย 6 สีเด่นม่วง/แดง
  { a: [0.62, 0.36, 0.95], b: [0.13, 0.1, 0.18], dust: [0.24, 0.17, 0.32], spark: [1, 0.4, 0.7], up: 320, out: 300, grav: 820, size: 9, long: 1.3, glow: 0.45, puff: 0.24, sparks: 0.45, cut: 0.6 },
  // สุสานผีอมตะ: เศษหินห้องใต้ดิน + ชิ้นกระดูก + ฝุ่นม่วงเทา + ประกายไฟวิญญาณ
  { a: [0.86, 0.82, 0.72], b: [0.32, 0.3, 0.38], dust: [0.32, 0.28, 0.38], spark: [0.7, 0.5, 1], up: 300, out: 300, grav: 820, size: 8, long: 1.4, glow: 0.1, puff: 0.28, sparks: 0.4, cut: 0.5 },
];

const VERT = /* glsl */ `
attribute vec4 aR;   // สุ่ม 4 ค่าต่อชิ้น
attribute vec2 aK;   // ชนิด (0 ชิ้น · 1 ฝุ่น · 2 ประกาย) · สุ่ม
uniform float uAge; uniform float uSev; uniform vec4 uMove; uniform vec2 uSize; uniform float uDraw;
varying vec2 vP; varying float vA; varying vec4 vR; varying float vK; varying float vLit;
void main() {
  float late = aR.w * 0.16; float t = max(uAge - late, 0.0); float an = aR.x * 6.2831853; vec2 dir = vec2(cos(an), sin(an));
  float pw = 0.55 + 0.7 * uSev; float sp = (0.25 + 0.95 * aR.y) * uMove.y * pw; float v0 = (0.35 + 0.8 * aR.z) * uMove.x * pw; float g = uMove.z;
  float life = 1.5 + 0.9 * aR.w; vec2 q = position.xy; vec2 c = dir * (8.0 + 46.0 * uSev * aR.z); float z = 0.0; vec2 off;
  vK = aK.x;
  if (aK.x < 0.5) {
    // ตกถึงพื้น = หยุด (แรงโน้มถ่วงติดลบ = ลอยขึ้นช้า ๆ)
    float tl = g > 1.0 ? 2.0 * v0 / g : 1e3; float tt = min(t, tl); float dr = (1.0 - exp(-2.2 * tt)) / 2.2;
    c += dir * sp * dr; z = g > 1.0 ? v0 * tt - 0.5 * g * tt * tt : v0 * dr * 1.4 - 0.5 * g * tt * tt;
    float sz = uSize.x * (0.35 + 1.15 * aR.w * aR.w) * (0.7 + 0.6 * uSev); float spin = (aK.y - 0.5) * 16.0 * tt + an; float flip = cos(spin * 1.3 + aR.y * 6.0);
    off = vec2(q.x * uSize.y, q.y * (0.55 + 0.45 * abs(flip))) * sz; vLit = 0.72 + 0.4 * flip; float cs = cos(spin), sn = sin(spin); off = mat2(cs, sn, -sn, cs) * off;
    vA = smoothstep(0.0, 0.04, t) * (1.0 - smoothstep(life * 0.62, life, t));
  } else if (aK.x < 1.5) {
    float dr = (1.0 - exp(-2.6 * t)) / 2.6; c += dir * sp * 0.75 * dr; z = v0 * 0.22 * dr; float sz = (26.0 + 44.0 * aR.w) * (0.6 + 0.8 * uSev) * (0.4 + 1.1 * (1.0 - exp(-2.4 * t))); off = q * sz; vLit = 1.0;
    vA = smoothstep(0.0, 0.08, t) * exp(-t * 1.9) * 0.55;
  } else {
    float dr = (1.0 - exp(-1.8 * t)) / 1.8; c += dir * sp * 1.25 * dr + vec2(sin(t * 5.0 + an * 3.0), 0.0) * 5.0; z = max(0.0, v0 * 1.1 * dr - 0.25 * max(g, 0.0) * t * t); off = q * (1.6 + 2.6 * aR.w) * 2.0; vLit = 1.0;
    vA = smoothstep(0.0, 0.04, t) * (1.0 - smoothstep(0.4, life * 0.8, t)) * (0.6 + 0.4 * sin(t * 24.0 + an * 9.0));
  }
  if (aK.y > uDraw * (0.4 + 0.6 * uSev)) vA = 0.0;
  // ของสูง = เลื่อนขึ้นบนภาพ (มุมมองเดียวกับพื้นที่วาดไว้)
  vP = q; vR = aR; vec2 p = c + off - vec2(0.0, z * 0.72);
  gl_Position = vA <= 0.003 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * modelViewMatrix * vec4(p, 0.0, 1.0);
}`;
const FRAG = /* glsl */ `
precision highp float;
varying vec2 vP; varying float vA; varying vec4 vR; varying float vK; varying float vLit;
uniform vec3 uCa; uniform vec3 uCb; uniform vec3 uCd; uniform vec3 uCs; uniform float uGlow; uniform float uAge; uniform float uCut;
void main() {
  vec3 c; float a; float add = 0.0;
  if (vK < 0.5) {
    // ก้อนหลายเหลี่ยม: ตัดมุมไม่เท่ากัน + หน้าสว่าง/มืด
    vec2 p = vP; float d = max(abs(p.x), abs(p.y)) - 0.92;
    for (int i = 0; i < 4; i++) { float an = float(i) * 1.5708 + 0.785 + (fract(vR.x * 7.0 + float(i) * 0.37) - 0.5) * 0.9; d = max(d, dot(p, vec2(cos(an), sin(an))) - (mix(1.18, 0.62, uCut) + 0.45 * fract(vR.y * 5.0 + float(i) * 0.61))); }
    a = 1.0 - smoothstep(-0.10, 0.0, d); float face = step(0.0, p.y + p.x * (vR.z - 0.5) * 0.9 - 0.25); c = mix(uCa, uCb, step(0.55, vR.y) * 0.75 + face * 0.3) * vLit * (1.0 - 0.35 * smoothstep(-0.28, -0.06, d));
    // ลาวา / น้ำแข็ง / ผลึก เรืองเอง แล้วเย็นลง
    float g = uGlow * step(vR.y, 0.55); c += uCa * g * exp(-uAge * 0.9) * 0.9; add = g * 0.35;
  } else if (vK < 1.5) { float r = length(vP); a = exp(-r * r * 3.4) * smoothstep(1.0, 0.6, r); c = uCd * (0.9 + 0.2 * vP.y * -1.0); }
  else { float r = length(vP); a = exp(-r * r * 4.0) * smoothstep(1.0, 0.5, r); c = uCs * 1.4; add = 1.0; }
  a *= vA; gl_FragColor = vec4(c * a, a * (1.0 - add));
}`;

export interface BreakBurst {
  mesh: THREE_NS.Mesh;
  /** เดินเวลา (วิ) · false = จบแล้ว */
  tick: (age: number) => boolean;
  dispose: () => void;
}

/** เศษกระเด็นจากจุดที่โดน 1 จุด (วางที่จุดนั้นบนระนาบ · หน่วย = px ของแผ่นสนาม) */
export function createBurst(THREE: typeof THREE_NS, shader: number, sev: number, seed: number, light: boolean): BreakBurst {
  const s = DEBRIS[shader] ?? DEBRIS[0]!;
  const n = light ? 60 : 190;
  let r = (Math.floor(seed * 977) ^ 0x9e3779b9) >>> 0;
  const rnd = () => {
    r = (Math.imul(r ^ (r >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0;
    return ((r ^ (r >>> 13)) >>> 0) / 4294967296;
  };
  const geo = new THREE.InstancedBufferGeometry();
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  const R = new Float32Array(n * 4);
  const K = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 4; k++) R[i * 4 + k] = rnd();
    // ฝุ่นก่อน (อยู่ใต้เศษ) · ประกายท้ายสุด
    const f = i / n;
    K[i * 2] = f < s.puff ? 1 : f > 1 - s.sparks ? 2 : 0;
    K[i * 2 + 1] = rnd();
  }
  geo.setAttribute('aR', new THREE.InstancedBufferAttribute(R, 4));
  geo.setAttribute('aK', new THREE.InstancedBufferAttribute(K, 2));
  geo.instanceCount = n;
  const v = (c: number[]) => ({ value: new THREE.Vector3(c[0], c[1], c[2]) });
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uAge: { value: 0 }, uSev: { value: sev }, uMove: { value: new THREE.Vector4(s.up, s.out, s.grav, 0) }, uSize: { value: new THREE.Vector2(s.size, s.long) }, uDraw: { value: 1 }, uCa: v(s.a), uCb: v(s.b), uCd: v(s.dust), uCs: v(s.spark), uGlow: { value: s.glow }, uCut: { value: s.cut } },
  });
  keepShader(mat);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.matrixAutoUpdate = false;
  mesh.frustumCulled = false;
  return {
    mesh,
    tick: (age) => {
      mat.uniforms.uAge!.value = age;
      return age < 2.6;
    },
    dispose: () => {
      geo.dispose();
      releaseMaterial(mat);
    },
  };
}

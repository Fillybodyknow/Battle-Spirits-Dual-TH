/**
 * ธีม "แท่นผนึกคอร์" ของหน้าทดลองเปิดซอง (เจ้าของโปรเจกต์ 2026-12-20: คงคอนเซ็ปต์การลุ้น แต่ภาพ/FX/UI ต้องต่างจากเกมอื่น)
 * ใช้ร่วมกันระหว่าง PackLineup3D (ซองลอยเป็นวงรอบแท่น) และ PackOpen3D (ปลดผนึกซอง)
 * - ห้องผนึก CHAMBER_FRAG (ติดกล้อง): ผนังหกเหลี่ยมจาง ๆ + เงาผลึก · uLines = กระแสพลังหมุนวนช่วงปลดผนึก
 * - วงเวทหกเหลี่ยมบนพื้น makeAltar + ผลึกคอร์ลอยรอบห้อง · ช่องฝังคอร์ = มุมหน้า 3 มุมของหกเหลี่ยม (SLOTS)
 * - คอร์ makeCore = แผ่นหันหากล้อง ย้อมสีตามระดับ (ฟ้า / ทอง / โซลคอร์แดง / รุ้งวนสี)
 * - เปลือกผลึก SHELL_FRAG (ซองที่ซ่อนระดับ) + เศษผลึก Shards
 */
import type * as THREE_NS from 'three';
import { makeGlow } from './cutinKit';
import { GLSL_UTIL, HEX, PH, PW, VERT } from './packMesh';

type Three = typeof THREE_NS;

/** ระดับพื้น (ก้นซอง) */
export const FLOOR_Y = -PH / 2 - 0.02;
/** กล้องช่วงซองอยู่บนแท่น: สูงมองลงเห็นวงเวท (ฉากเรียงซองจบที่ท่านี้) */
export const ALTAR_CAM = { y: 0.55, look: -0.02 };
/** กลางวงเวท + ครึ่งความกว้าง */
const ALTAR_Z = -0.42;
const ALTAR_R = 1;
const SLOT_R = 0.762;
/** ช่องฝังคอร์ตามลำดับ: หน้าซ้าย · หน้าขวา · หน้ากลาง */
export const SLOTS = [150, 30, 90].map((d) => {
  const a = (d * Math.PI) / 180;
  return { x: Math.cos(a) * SLOT_R, y: FLOOR_Y + 0.05, z: ALTAR_Z + Math.sin(a) * SLOT_R };
});
export const ALTAR_CENTER = { x: 0, y: FLOOR_Y, z: ALTAR_Z };
/** ความสูงของคอร์บอกระดับเหนือกลางซอง (เทียบขนาดซอง 1) */
export const CORE_ABOVE = PH / 2 + 0.13;
/** ขนาดซองตอนอยู่บนแท่น (เหลือที่ให้คอร์เหนือซอง + วงเวทด้านล่าง) */
export const PACK_S = 0.86;

/** สีคอร์ใบ้: ฟ้า / ทอง / โซลคอร์แดง */
export const CORE_HINT = [0x5cb4ff, 0xffc445, 0xff3348] as const;

/** ห้องผนึก (ติดกล้อง · ระยะไกลสุด) */
export const CHAMBER_FRAG = /* glsl */ `
uniform vec3 uCol;
uniform vec3 uLineCol;
uniform float uRb;
uniform float uTime;
uniform float uAspect;
uniform float uLines;
uniform float uDim;
uniform float uBurst;
varying vec2 vUv;
${GLSL_UTIL}
${HEX}
/** เงาผลึกเป็นแท่งแหลม: คืนความสูงของยอดที่ตำแหน่ง x */
float shard(float x, float n, float seed) {
  float c = floor(x * n);
  float f = fract(x * n) - 0.5;
  float h = hash(vec2(c, seed));
  // ยอดเยื้องซ้าย/ขวา แต่ขอบช่องสูง 0 เสมอ (ไม่มีรอยตัดตรงระหว่างแท่ง)
  float o = (h - 0.5) * 0.5;
  return (0.3 + 0.7 * h) * (f < o ? (f + 0.5) / (o + 0.5) : (0.5 - f) / (0.5 - o));
}
void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  float r = length(p - vec2(0.0, 0.03));
  vec3 deep = vec3(0.012, 0.016, 0.045);
  vec3 c = mix(vec3(0.05, 0.065, 0.16), deep, smoothstep(0.0, 0.85, r));
  c += uCol * exp(-r * r * 5.0) * 0.2;
  // ผนังหกเหลี่ยม: ช่องสว่างวาบเป็นจังหวะ
  vec4 hx = hexGrid(p * 7.0 + vec2(0.0, uTime * 0.00003));
  float e = smoothstep(0.43, 0.5, hexD(hx.xy));
  float tw = pow(0.5 + 0.5 * sin(uTime * 0.0011 + hash(hx.zw) * 40.0), 6.0);
  float wall = smoothstep(0.15, 0.75, r);
  c += (uCol * 0.5 + vec3(0.08, 0.1, 0.2)) * (e * 0.16 + tw * 0.07) * wall;
  // แท่งผลึกสองชั้นที่ขอบล่าง / บน (สูงขึ้นใกล้ขอบจอ)
  float side = 0.05 + 0.34 * smoothstep(0.35, 1.0, abs(p.x) / (uAspect * 0.5));
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    float h1 = shard(vUv.x + fi * 0.37, 13.0 + fi * 8.0, 3.0 + fi) * side * (1.0 - 0.35 * fi);
    float h2 = shard(vUv.x + 0.21 + fi * 0.17, 11.0 + fi * 7.0, 8.0 + fi) * side * 0.75 * (1.0 - 0.35 * fi);
    float d1 = h1 - vUv.y;
    float d2 = h2 - (1.0 - vUv.y);
    float d = max(d1, d2);
    float in1 = smoothstep(0.0, 0.003, d);
    float rim = exp(-abs(d) * 90.0);
    vec3 body = mix(vec3(0.02, 0.03, 0.075), vec3(0.05, 0.07, 0.17), fi) + uCol * 0.06;
    c = mix(c, body, in1 * 0.85);
    c += (uCol * 0.6 + vec3(0.1, 0.13, 0.25)) * rim * 0.35;
  }
  // กระแสพลังหมุนวนเข้าหาแท่น (ช่วงปลดผนึก)
  if (uLines > 0.0) {
    float a = atan(p.y, p.x) / 6.2832;
    float lr = log(r + 0.04);
    float tw1 = a + lr * 0.55 - uTime * 0.00035;
    float s1 = noise(vec2(fract(tw1) * 46.0, lr * 2.2 + uTime * 0.0035));
    float s2 = noise(vec2(fract(tw1 + 0.5) * 46.0, lr * 2.2 + uTime * 0.0035));
    // ไร้รอยต่อที่มุม 0: ผสมสองชุดที่เลื่อนครึ่งรอบ
    float m = abs(fract(tw1) - 0.5) * 2.0;
    float st = mix(s1, s2, smoothstep(0.6, 1.0, m));
    st = pow(st, 4.0) * 2.6;
    // รุ้ง = แค่เหลือบบนสีหลัก (เต็มสีทั้งจอ = ฉูดฉาด)
    vec3 lc = mix(uLineCol, rainbow(a + lr * 0.3 - uTime * 0.0002), uRb * 0.5);
    vec3 v = deep + lc * (0.1 + st) * smoothstep(0.0, 0.3, r) + vec3(1.0) * pow(st, 2.0) * 0.22 + lc * exp(-r * 5.0) * 0.9;
    c = mix(c, v, uLines);
  }
  c += uCol * uBurst * 0.45;
  c *= 1.0 - 0.75 * uDim;
  gl_FragColor = vec4(c, 1.0);
}`;

/** วงเวทหกเหลี่ยม (พื้น และวงผนึกที่ล้อมซองตอนปลด) */
export const CIRCLE_FRAG = /* glsl */ `
uniform vec3 uCol;
uniform float uRb;
uniform float uAmt;
uniform float uCharge;
uniform float uLock;
uniform float uWave;
uniform float uTime;
varying vec2 vUv;
${GLSL_UTIL}
${HEX}
float ln(float d, float w) {
  float aa = max(w, fwidth(d) * 1.1);
  return 1.0 - smoothstep(0.0, aa, abs(d));
}
void main() {
  vec2 q = (vUv - 0.5) * 2.0;
  float r = length(q);
  if (r > 1.0) discard;
  float a = atan(q.y, q.x) / 6.2832;
  float spin = uTime * 0.00002;
  float g = ln(r - 0.965, 0.012) + 0.6 * ln(r - 0.87, 0.007);
  // ขีดรอบวง: หมุนช้า ๆ · ปลดผนึก = หมุนล็อกเข้าที่
  float tk = fract((a + spin + uLock * 0.25) * 48.0);
  float longT = step(0.75, hash(vec2(floor((a + spin + uLock * 0.25) * 48.0), 2.0)));
  g += step(0.35, tk) * step(tk, 0.62) * smoothstep(0.88, 0.885, r) * smoothstep(mix(0.92, 0.955, longT), mix(0.915, 0.95, longT), r) * 0.8;
  float h1 = hexD(q);
  g += ln(h1 - 0.66, 0.011);
  float h2 = hexD(rot2(0.5236 + spin * 14.0 - uLock * 1.0472) * q);
  g += 0.8 * ln(h2 - 0.55, 0.008);
  float h3 = hexD(rot2(-spin * 20.0 + uLock * 2.0944) * q);
  g += 0.7 * ln(h3 - 0.34, 0.008) + 0.4 * ln(h3 - 0.3, 0.005);
  // เส้นเชื่อมช่องคอร์ → กลางวง สว่างตามพลังที่สะสม
  float sp = abs(sin((a - 0.0833) * 6.2832 * 3.0)) * r;
  g += (1.0 - smoothstep(0.0, 0.02, sp)) * step(0.34, r) * step(r, 0.74) * (0.2 + 0.9 * uCharge);
  float wv = ln(r - uWave, 0.05) * (1.0 - uWave) * step(0.001, uWave) * 1.6;
  float fill = exp(-r * 3.2) * (0.12 + 0.75 * uCharge) + 0.05 * (1.0 - r);
  vec3 tint = mix(uCol, rainbow(a * 2.0 + r * 0.6 - uTime * 0.0003), uRb);
  vec3 c = tint * (g * (0.5 + 0.8 * uCharge) + fill + wv) + vec3(1.0) * (g * 0.18 + wv * 0.4) * (0.4 + uCharge);
  gl_FragColor = vec4(c * uAmt, 1.0);
}`;

/** เปลือกผลึกหุ้มซอง: uGrow ก่อตัวจากล่างขึ้นบน · uCrack รอยร้าวเรืองสีจริง */
const SHELL_W = PW * 1.2;
const SHELL_H = PH * 1.14;
const SHELL_FRAG = /* glsl */ `
uniform vec3 uCol;
uniform float uRb;
uniform float uGrow;
uniform float uCrack;
uniform float uTime;
varying vec2 vUv;
${GLSL_UTIL}
${HEX}
void main() {
  vec2 p = (vUv - 0.5) * vec2(${SHELL_W.toFixed(3)}, ${SHELL_H.toFixed(3)});
  vec2 b = vec2(${((SHELL_W / 2) * 0.96).toFixed(3)}, ${((SHELL_H / 2) * 0.97).toFixed(3)});
  vec2 ap = abs(p);
  float d = max(max(ap.x - b.x, ap.y - b.y), (ap.x + ap.y - b.x - b.y + 0.16) * 0.7071);
  if (d > 0.0) discard;
  float front = mix(-b.y - 0.05, b.y + 0.05, uGrow) + 0.07 * (noise(vec2(p.x * 9.0, 2.0)) - 0.5);
  if (p.y > front) discard;
  vec4 hx = hexGrid(p * 4.2 + 0.35 * vec2(noise(p * 5.0), noise(p * 5.0 + 9.0)));
  float id = hash(hx.zw);
  // เหลี่ยมในช่อง: แต่ละช่องเอียงรับแสงต่างกัน
  float fac = 0.5 + 0.5 * dot(normalize(hx.xy + 0.001), vec2(cos(id * 6.28), sin(id * 6.28)));
  vec3 ice = mix(vec3(0.16, 0.26, 0.5), vec3(0.72, 0.88, 1.0), fac * 0.55 + 0.35 * id);
  float edge = smoothstep(0.42, 0.5, hexD(hx.xy));
  float rim = smoothstep(-0.05, 0.0, d);
  float tip = exp(-(front - p.y) * 22.0) * (1.0 - step(0.999, uGrow));
  vec3 c = ice + vec3(1.0) * (edge * 0.25 + rim * 0.6 + tip);
  float alpha = 0.52 + 0.2 * id + 0.3 * rim + tip * 0.5;
  // รอยร้าว: ขอบช่องที่ถึงคิวแตก เรืองสีของระดับจริง
  float on = smoothstep(id - 0.1, id, uCrack * 1.1);
  vec3 tint = mix(uCol, rainbow(p.x * 0.8 + p.y * 0.6 + uTime * 0.0006), uRb);
  float cr = smoothstep(0.36, 0.48, hexD(hx.xy)) * on;
  c = mix(c, tint * 1.5 + vec3(0.35), cr);
  c += tint * uCrack * uCrack * 0.5;
  gl_FragColor = vec4(c, clamp(alpha + cr, 0.0, 1.0));
}`;

/** ภาพคอร์: ผลึกหกเหลี่ยมเจียระไน สีเทา-ขาว (ย้อมสีด้วย material.color) · rainbow = หลายสีในเม็ดเดียว (ระดับรุ้ง: ไม่วนสีทั้งเม็ด เพราะช่วงที่เป็นฟ้าจะเหมือนซองธรรมดา) */
export function coreTexture(THREE: Three, rainbow = false): THREE_NS.CanvasTexture {
  const S = 128;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d')!;
  const pt = (rad: number, i: number): [number, number] => {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    return [S / 2 + Math.cos(a) * rad, S / 2 + Math.sin(a) * rad];
  };
  const R = 58;
  const r = 34;
  // เหลี่ยมรอบนอก 6 ด้าน: แสงจากบนซ้าย
  const tone = [0.78, 0.5, 0.34, 0.42, 0.72, 1];
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    g.moveTo(...pt(R, i));
    g.lineTo(...pt(R, i + 1));
    g.lineTo(...pt(r, i + 1));
    g.lineTo(...pt(r, i));
    g.closePath();
    const v = Math.round(255 * tone[i]!);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fill();
  }
  const top = g.createLinearGradient(S * 0.3, S * 0.25, S * 0.7, S * 0.8);
  top.addColorStop(0, '#ffffff');
  top.addColorStop(0.5, '#d4d4d4');
  top.addColorStop(1, '#8c8c8c');
  g.beginPath();
  for (let i = 0; i < 6; i++) g.lineTo(...pt(r, i));
  g.closePath();
  g.fillStyle = top;
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = 2;
  g.stroke();
  g.beginPath();
  for (let i = 0; i < 6; i++) g.lineTo(...pt(R, i));
  g.closePath();
  g.lineWidth = 4;
  g.stroke();
  if (rainbow) {
    const cg = g.createConicGradient(-Math.PI / 2, S / 2, S / 2);
    ['#ff4d6d', '#ffb02e', '#ffe94d', '#4dff9d', '#4dc3ff', '#b36bff', '#ff4d6d'].forEach((c, i) => cg.addColorStop(i / 6, c));
    g.globalCompositeOperation = 'source-atop';
    g.globalAlpha = 0.68;
    g.fillStyle = cg;
    g.fillRect(0, 0, S, S);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

export type Core = {
  mesh: THREE_NS.Mesh;
  glow: THREE_NS.Mesh;
  /** วาง + ย้อมสี · rb = รุ้งหลายสี · op 0..1 */
  set: (x: number, y: number, z: number, size: number, op: number, t: number) => void;
  tint: (hex: number, rb?: boolean) => void;
  order: (n: number) => void;
};

/** คอร์หนึ่งเม็ด (แผ่นภาพ + แสงเรือง) */
export function makeCore(THREE: Three, scene: THREE_NS.Object3D, coreTex: THREE_NS.Texture, soft: THREE_NS.Texture): Core {
  const mat = new THREE.MeshBasicMaterial({ map: coreTex, transparent: true, opacity: 0, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  const gl = makeGlow(THREE, soft, '#ffffff', 1);
  scene.add(gl.mesh, mesh);
  const rbTex = coreTex.userData.rainbow as THREE_NS.Texture | undefined;
  return {
    mesh,
    glow: gl.mesh,
    tint: (hex, rainbow = false) => {
      const rb = rainbow && !!rbTex;
      mat.map = rb ? rbTex : coreTex;
      if (rb) mat.color.set(0xffffff);
      else mat.color.set(hex).lerp(new THREE.Color(0xffffff), 0.12);
      gl.mat.color.set(hex);
    },
    order: (n) => {
      mesh.renderOrder = n;
      gl.mesh.renderOrder = n - 0.1;
    },
    set: (x, y, z, size, op, t) => {
      mesh.visible = gl.mesh.visible = op > 0.005;
      if (!mesh.visible) return;
      mesh.position.set(x, y, z);
      mesh.scale.setScalar(size);
      mat.opacity = op;
      gl.mesh.position.set(x, y, z - 0.005);
      gl.mesh.scale.setScalar(size * 2.9);
      gl.mat.opacity = op * (0.6 + 0.12 * Math.sin(t * 0.005 + x * 7));
    },
  };
}

export type Altar = {
  u: Record<'uCol' | 'uRb' | 'uAmt' | 'uCharge' | 'uLock' | 'uWave' | 'uTime', THREE_NS.IUniform>;
  coreTex: THREE_NS.Texture;
  /** คลื่นแสงแผ่จากกลางวง */
  pulse: (t: number) => void;
  update: (t: number) => void;
  /** ผลึกคอร์ลอยรอบห้อง: ความชัด 0..1 */
  ambient: (op: number) => void;
};

const circleUniforms = (THREE: Three) => ({ uCol: { value: new THREE.Color(0x5cb4ff) }, uRb: { value: 0 }, uAmt: { value: 1 }, uCharge: { value: 0 }, uLock: { value: 0 }, uWave: { value: 0 }, uTime: { value: 0 } });
/** แผ่นวงเวท (วางนอนหรือตั้งเองตามที่ใช้) */
export function makeCircle(THREE: Three, half: number) {
  const u = circleUniforms(THREE);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(half * 2, half * 2),
    new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: CIRCLE_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
  );
  return { mesh, u };
}

/** วงเวทบนพื้น + คอร์ลอยรอบห้อง */
export function makeAltar(THREE: Three, scene: THREE_NS.Scene, soft: THREE_NS.Texture, bag: THREE_NS.Texture[], r: () => number): Altar {
  const { mesh, u } = makeCircle(THREE, ALTAR_R);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(ALTAR_CENTER.x, ALTAR_CENTER.y, ALTAR_CENTER.z);
  mesh.renderOrder = -5;
  scene.add(mesh);
  const coreTex = coreTexture(THREE);
  const rbTex = coreTexture(THREE, true);
  coreTex.userData.rainbow = rbTex;
  bag.push(coreTex, rbTex);
  const amb = Array.from({ length: 12 }, (_, i) => {
    const c = makeCore(THREE, scene, coreTex, soft);
    c.tint(0x4f7fd8);
    c.order(-6);
    return { c, a: (i / 12) * Math.PI * 2 + r() * 0.4, rad: 1.7 + 1.3 * r(), y: -0.45 + 1.5 * r(), s: 0.05 + 0.07 * r(), sp: 0.00004 + 0.00004 * r(), ph: r() * 6 };
  });
  let waveAt = -1;
  let ambOp = 1;
  return {
    u,
    coreTex,
    pulse: (t) => (waveAt = t),
    ambient: (op) => (ambOp = op),
    update: (t) => {
      u.uTime.value = t;
      const k = waveAt < 0 ? 1 : (t - waveAt) / 620;
      u.uWave.value = k >= 1 ? 0 : 0.02 + 0.98 * (1 - (1 - k) ** 2);
      for (const o of amb) {
        const a = o.a + t * o.sp;
        const z = -1.1 + Math.sin(a) * o.rad * 0.8;
        // อยู่หลังแท่นเท่านั้น (ไม่ลอยบังซอง/การ์ด)
        o.c.set(Math.cos(a) * o.rad, o.y + 0.05 * Math.sin(t * 0.0009 + o.ph), Math.min(-0.5, z), o.s, (z < -0.4 ? 0.75 : 0.35) * ambOp, t);
      }
    },
  };
}

/** เปลือกผลึกหุ้มซอง (วางทับตำแหน่งซองเอง) */
export function makeShell(THREE: Three) {
  const u = { uCol: { value: new THREE.Color(0xffc445) }, uRb: { value: 0 }, uGrow: { value: 0 }, uCrack: { value: 0 }, uTime: { value: 0 } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(SHELL_W, SHELL_H), new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: SHELL_FRAG, transparent: true, depthWrite: false }));
  mesh.renderOrder = 3;
  mesh.visible = false;
  return { mesh, u };
}

/** เศษผลึกกระเด็น (เหลี่ยมเล็ก ๆ หมุนร่วง) */
export class Shards {
  mesh: THREE_NS.InstancedMesh;
  private parts: { p: THREE_NS.Vector3; v: THREE_NS.Vector3; e: THREE_NS.Euler; w: THREE_NS.Vector3; s: number; age: number; life: number }[] = [];
  private dummy: THREE_NS.Object3D;
  private THREE: Three;
  private cap: number;
  private mat: THREE_NS.MeshBasicMaterial;
  constructor(THREE: Three, cap: number) {
    this.THREE = THREE;
    this.cap = cap;
    this.mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
    this.mesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.06), this.mat, cap);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.count = 0;
    for (let i = 0; i < cap; i++) this.mesh.setColorAt(i, new THREE.Color(1, 1, 1));
    this.dummy = new THREE.Object3D();
  }
  /** แตกจากพื้นที่ w×h รอบ (x, y) */
  burst(x: number, y: number, z: number, w: number, h: number, n: number, r: () => number, color: (i: number) => THREE_NS.Color) {
    const { THREE } = this;
    for (let i = 0; i < n && this.parts.length < this.cap; i++) {
      const px = (r() - 0.5) * w;
      const py = (r() - 0.5) * h;
      const k = 1.5 + 2.2 * r();
      this.mesh.setColorAt(this.parts.length, color(i));
      this.parts.push({
        p: new THREE.Vector3(x + px, y + py, z + 0.05 * r()),
        v: new THREE.Vector3((px / w) * k * 2.2, (py / h) * k * 1.8 + 0.5, 0.2 + 1.1 * r()),
        e: new THREE.Euler(r() * 6, r() * 6, r() * 6),
        w: new THREE.Vector3((r() - 0.5) * 12, (r() - 0.5) * 12, (r() - 0.5) * 12),
        s: 0.5 + 1.3 * r(),
        age: 0,
        life: 700 + 500 * r(),
      });
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  update(dt: number) {
    const s = dt / 1000;
    let live = 0;
    this.parts.forEach((q, i) => {
      q.age += dt;
      const k = Math.min(1, q.age / q.life);
      if (k < 1) live++;
      q.v.multiplyScalar(Math.exp(-1.6 * s));
      q.v.y -= 2.4 * s;
      q.p.addScaledVector(q.v, s);
      q.e.x += q.w.x * s;
      q.e.y += q.w.y * s;
      q.e.z += q.w.z * s;
      this.dummy.position.copy(q.p);
      this.dummy.rotation.copy(q.e);
      this.dummy.scale.setScalar(q.s * (1 - k * k));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    });
    if (live === 0) this.parts.length = 0;
    this.mesh.count = this.parts.length;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** ฉากแทรก: ชิ้นเจ็มหกเหลี่ยมบินมาต่อกันเป็นภาพการ์ดเด่น แล้วแตกออก (uMs = ms ของฉาก) */
export const GEM_CUT_MS = 1700;
export const GEM_CUT_FRAG = /* glsl */ `
uniform sampler2D uArt;
uniform float uArtHas;
uniform float uArtAsp;
uniform float uCut;
uniform float uAspect;
uniform float uMs;
uniform float uTime;
varying vec2 vUv;
${GLSL_UTIL}
${HEX}
const float N = 8.0;
void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  float r = length(p);
  float a = atan(p.y, p.x) / 6.2832;
  float dark = smoothstep(0.0, 160.0, uMs);
  float fin = smoothstep(${(GEM_CUT_MS - 160).toFixed(1)}, ${GEM_CUT_MS.toFixed(1)}, uMs);
  vec3 tint = rainbow(a * 2.0 + r * 0.5 - uTime * 0.0003);
  // หลังเจ็ม: รัศมีเหลี่ยม
  float ray = pow(0.5 + 0.5 * sin(a * 6.2832 * 12.0 + uTime * 0.0006), 5.0);
  float gather = smoothstep(150.0, 700.0, uMs);
  vec3 c = tint * (ray * 0.2 + exp(-r * 3.0) * 0.4) * gather;
  // รูปทรงรวม = เจ็มหกเหลี่ยมใหญ่
  vec4 hx = hexGrid(p * N);
  vec2 cc = p - hx.xy / N;
  float big = hexD(cc) ;
  if (big < 0.44) {
    float rnd = hash(hx.zw + 3.0);
    float t0 = 170.0 + 520.0 * (big / 0.44) * 0.7 + 190.0 * rnd;
    float k = clamp((uMs - t0) / 170.0, 0.0, 1.0);
    k = 1.0 - pow(1.0 - k, 3.0);
    float t1 = ${(GEM_CUT_MS - 420).toFixed(1)} + 260.0 * (1.0 - big / 0.44) * 0.6 + 120.0 * rnd;
    float o = clamp((uMs - t1) / 150.0, 0.0, 1.0);
    float size = 0.5 * k * (1.0 - o);
    float d = hexD(hx.xy);
    if (size > 0.01 && d < size) {
      float pr = clamp(uMs / ${GEM_CUT_MS.toFixed(1)}, 0.0, 1.0);
      vec2 q = p + normalize(cc + 0.0001) * (1.0 - k) * 0.25;
      vec3 art;
      if (uCut > 0.5) {
        float h = 1.05 + 0.06 * pr;
        vec4 s = texture2D(uArt, 0.5 + q / vec2(h * uArtAsp, h));
        art = mix(tint * 0.3, s.rgb, s.a * uArtHas);
      } else {
        float s = 1.06 - 0.07 * pr;
        vec2 uv = clamp(0.5 + q / vec2(s * 1.28, s), 0.0, 1.0);
        art = mix(tint * 0.3, texture2D(uArt, mix(vec2(0.1, 0.45), vec2(0.9, 0.9), uv)).rgb, uArtHas);
      }
      // เหลี่ยมเจียระไน: แต่ละชิ้นสว่างไม่เท่ากัน · รอยต่อค่อย ๆ หาย
      float settle = smoothstep(800.0, 1050.0, uMs) * (1.0 - smoothstep(${(GEM_CUT_MS - 480).toFixed(1)}, ${(GEM_CUT_MS - 400).toFixed(1)}, uMs));
      art *= mix(0.8 + 0.45 * rnd, 1.0, settle * 0.8);
      float seam = smoothstep(size - 0.07, size, d);
      c = art + (tint + vec3(0.5)) * seam * mix(1.0, 0.1, settle);
      c += (tint + vec3(0.6)) * (1.0 - k) * 1.4;
    }
  }
  // ขอบเจ็มใหญ่ + วาบตอนต่อครบ
  float done = smoothstep(780.0, 860.0, uMs) * (1.0 - smoothstep(${(GEM_CUT_MS - 420).toFixed(1)}, ${(GEM_CUT_MS - 300).toFixed(1)}, uMs));
  c += (tint * 1.3 + vec3(0.4)) * exp(-abs(hexD(p) - 0.475) * 120.0) * done;
  c += vec3(1.0) * exp(-max(0.0, uMs - 820.0) / 90.0) * step(820.0, uMs) * 0.55 * exp(-r * 1.2);
  gl_FragColor = vec4(c, dark * (1.0 - fin));
}`;

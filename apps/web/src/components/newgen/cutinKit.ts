/**
 * ชุดเครื่องมือของ Cut-in แบบ NewGen (CutIn3D.tsx): ฉาก perspective ทึบของตัวเอง วาดผ่านตัววาด WebGL ร่วม (Stage.ts shared · ห้ามสร้าง context เพิ่ม)
 * - หน่วยโลก: การ์ดสูง 1 (กว้าง 0.716) ตั้งที่จุดกำเนิด · พื้นอยู่ใต้ขอบล่างการ์ด (FLOOR_Y)
 * - shader ทุกตัวเขียนสีตรง ๆ (ไม่แปลง color space: ตัววาดร่วมใช้กับ FxMirror ด้วย ห้ามเปลี่ยนค่าของตัววาด)
 * - อนุภาค = แผ่นหันหากล้อง (instanced) อัปเดตบน CPU ทุกเฟรม · ทดสอบความลึกกับการ์ด (อยู่หลังการ์ด = ถูกบัง)
 */
import { FOIL_GLSL, foilUniforms } from "./foilShader";
import type * as THREE_NS from "three";
import type { Three } from "./Stage";

export const CARD_W = 0.716;
export const CARD_H = 1;
export const FLOOR_Y = -0.53;

/** สุ่มแบบกำหนดได้ (ภาพเหมือนกันทุกครั้งที่เล่นซ้ำ · เครื่องมืออัด GIF เทียบได้) */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
/** 0..1 ระหว่าง a..b */
export const span = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
export const easeOut = (x: number) => 1 - (1 - x) ** 3;
export const easeIn = (x: number) => x * x * x;
export const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

/**
 * บวกแสง (เปลว/แสงเรือง/อนุภาคเรือง) ที่ไม่เพิ่มความทึบ: ฉากหลังโปร่งให้เห็นสนาม (เจ้าของโปรเจกต์ 2026-12-18)
 * AdditiveBlending ของ three บวก alpha ด้วย = แสงเต็มจอทำให้ทั้งจอทึบ → สีบวกตาม alpha ของต้นทาง · alpha ปลายทางคงเดิม
 * (บนพื้นโปร่ง สีเกิน alpha = ตัวประกอบภาพของเบราว์เซอร์บวกแสงทับสนามให้เอง)
 */
export function glowBlend(THREE: Three) {
  return {
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  } as const;
}

// ---------------------------------------------------------------- textures

function canvasTex(THREE: Three, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

export type Textures = { soft: THREE_NS.Texture; smoke: THREE_NS.Texture; flame: THREE_NS.Texture; chunk: THREE_NS.Texture; shard: THREE_NS.Texture; leaf: THREE_NS.Texture; gem: THREE_NS.Texture; star: THREE_NS.Texture; note: THREE_NS.Texture; heart: THREE_NS.Texture; star5: THREE_NS.Texture; paper: THREE_NS.Texture; stick: THREE_NS.Texture; dispose: () => void };

export function makeTextures(THREE: Three): Textures {
  const radial = (stops: [number, string][]) =>
    canvasTex(THREE, 128, 128, (g) => {
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      for (const [o, c] of stops) gr.addColorStop(o, c);
      g.fillStyle = gr;
      g.fillRect(0, 0, 128, 128);
    });
  const soft = radial([
    [0, "rgba(255,255,255,1)"],
    [0.3, "rgba(255,255,255,0.65)"],
    [1, "rgba(255,255,255,0)"],
  ]);
  // ควัน: ก้อนนุ่มขอบไม่กลม (วงซ้อนหลายวง)
  const smoke = canvasTex(THREE, 128, 128, (g) => {
    const r = rng(7);
    for (let i = 0; i < 9; i++) {
      const x = 40 + r() * 48;
      const y = 40 + r() * 48;
      const rad = 22 + r() * 24;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, "rgba(255,255,255,0.35)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, 128, 128);
    }
  });
  // เปลวไฟ: หยดน้ำกลับหัว (ฐานกว้างสว่าง ปลายเรียว)
  const flame = canvasTex(THREE, 64, 128, (g) => {
    const gr = g.createRadialGradient(32, 92, 2, 32, 80, 60);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(0.45, "rgba(255,255,255,0.55)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(32, 2);
    g.bezierCurveTo(52, 50, 62, 84, 50, 110);
    g.quadraticCurveTo(32, 128, 14, 110);
    g.bezierCurveTo(2, 84, 12, 50, 32, 2);
    g.fill();
  });
  // เศษหิน/ถ่าน: เหลี่ยมทึบ
  const chunk = canvasTex(THREE, 32, 32, (g) => {
    g.fillStyle = "#fff";
    g.beginPath();
    g.moveTo(6, 4);
    g.lineTo(27, 9);
    g.lineTo(29, 26);
    g.lineTo(10, 29);
    g.lineTo(3, 17);
    g.closePath();
    g.fill();
  });
  // เศษคริสตัล (น้ำ/ลม): ข้าวหลามตัดยาว แกนกลางสว่าง ขอบจาง
  const shard = canvasTex(THREE, 32, 96, (g) => {
    const gr = g.createLinearGradient(0, 0, 32, 0);
    gr.addColorStop(0, "rgba(255,255,255,0.25)");
    gr.addColorStop(0.5, "rgba(255,255,255,1)");
    gr.addColorStop(1, "rgba(255,255,255,0.25)");
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(16, 2);
    g.lineTo(29, 40);
    g.lineTo(16, 94);
    g.lineTo(3, 40);
    g.closePath();
    g.fill();
  });
  // ใบไม้ (ลม): ใบรีปลายแหลมสองข้าง + เส้นกลางใบเข้มกว่า (สีมาจาก ramp ของอนุภาค)
  const leaf = canvasTex(THREE, 32, 64, (g) => {
    g.fillStyle = "#fff";
    g.beginPath();
    g.moveTo(16, 2);
    g.bezierCurveTo(31, 18, 30, 46, 16, 62);
    g.bezierCurveTo(2, 46, 1, 18, 16, 2);
    g.fill();
    g.strokeStyle = "rgba(120,120,120,1)";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(16, 6);
    g.lineTo(16, 60);
    g.stroke();
  });
  // ผลึก (ลม): หกเหลี่ยมยาวปลายแหลม · หน้าตัดซ้ายสว่าง ขวาเข้ม เส้นสันกลางขาว
  const gem = canvasTex(THREE, 32, 96, (g) => {
    const poly = (pts: number[], c: string) => {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(pts[0]!, pts[1]!);
      for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i]!, pts[i + 1]!);
      g.closePath();
      g.fill();
    };
    poly([16, 1, 16, 95, 3, 74, 3, 22], "rgba(255,255,255,0.95)");
    poly([16, 1, 29, 22, 29, 74, 16, 95], "rgba(150,150,150,0.9)");
    poly([16, 1, 22, 22, 22, 74, 16, 95, 10, 74, 10, 22], "rgba(220,220,220,0.95)");
    g.strokeStyle = "#fff";
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(16, 3);
    g.lineTo(16, 93);
    g.stroke();
  });
  // ดาวประกายสี่แฉก (ศักดิ์สิทธิ์): จุดกลางสว่าง + แฉกยาวบาง 4 ทิศ + แฉกเฉียงสั้น (วาดทีละพิกเซล)
  const star = canvasTex(THREE, 128, 128, (g) => {
    const im = g.createImageData(128, 128);
    for (let y = 0; y < 128; y++) {
      for (let x = 0; x < 128; x++) {
        const dx = (x - 63.5) / 64;
        const dy = (y - 63.5) / 64;
        const r = Math.hypot(dx, dy);
        const arm = (a: number, b: number, len: number) => Math.exp(-Math.abs(b) * 34) * Math.max(0, 1 - Math.abs(a) / len) ** 1.1;
        const q = 0.7071;
        let v = Math.exp(-r * 9) + 0.35 * Math.exp(-r * 3.5);
        v += arm(dx, dy, 1) + arm(dy, dx, 1);
        v += 0.45 * (arm((dx + dy) * q, (dx - dy) * q, 0.45) + arm((dx - dy) * q, (dx + dy) * q, 0.45));
        const i = (y * 128 + x) * 4;
        im.data[i] = im.data[i + 1] = im.data[i + 2] = 255;
        im.data[i + 3] = Math.round(255 * Math.min(1, v * 1.3) * Math.max(0, 1 - r ** 4));
      }
    }
    g.putImageData(im, 0, 0);
  });
  // ไอดอล (เผ่า [ดีว่า]): โน้ตเพลง / หัวใจ / ดาวห้าแฉก / กระดาษพลุ · รูปทรงขาว (สีมาจาก ramp) ขอบนุ่มด้วย blur เล็กน้อย
  const shape = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) =>
    canvasTex(THREE, w, h, (g) => {
      g.filter = "blur(1px)";
      g.fillStyle = "#fff";
      draw(g);
    });
  const note = shape(64, 96, (g) => {
    g.save();
    g.translate(22, 74);
    g.rotate(-0.35);
    g.beginPath();
    g.ellipse(0, 0, 15, 10.5, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
    g.fillRect(33, 14, 5, 62);
    g.beginPath();
    g.moveTo(38, 14);
    g.bezierCurveTo(58, 24, 58, 40, 48, 56);
    g.bezierCurveTo(52, 42, 48, 33, 38, 31);
    g.closePath();
    g.fill();
  });
  const heart = shape(64, 64, (g) => {
    g.beginPath();
    g.moveTo(32, 57);
    g.bezierCurveTo(4, 38, 4, 9, 20, 9);
    g.bezierCurveTo(28, 9, 32, 15, 32, 21);
    g.bezierCurveTo(32, 15, 36, 9, 44, 9);
    g.bezierCurveTo(60, 9, 60, 38, 32, 57);
    g.fill();
  });
  const star5 = shape(64, 64, (g) => {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? 12.5 : 30;
      g.lineTo(32 + Math.cos(a) * rr, 33 + Math.sin(a) * rr);
    }
    g.closePath();
    g.fill();
  });
  const paper = shape(16, 16, (g) => g.fillRect(2, 2, 12, 12));
  // แท่งไฟเชียร์: แคปซูลยาวขอบมน (แกนสว่าง)
  const stick = shape(16, 64, (g) => {
    g.beginPath();
    g.roundRect(4, 3, 8, 58, 4);
    g.fill();
  });
  const all = [soft, smoke, flame, chunk, shard, leaf, gem, star, note, heart, star5, paper, stick];
  return { soft, smoke, flame, chunk, shard, leaf, gem, star, note, heart, star5, paper, stick, dispose: () => all.forEach((t) => t.dispose()) };
}

// ---------------------------------------------------------------- sprites (อนุภาค)

/** สีไล่ตามอายุ: [r,g,b,a] หลายจุด เว้นระยะเท่ากัน */
export type Ramp = readonly (readonly [number, number, number, number])[];

export type Part = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  s0: number;
  s1: number;
  rot: number;
  vr: number;
  /** สัดส่วนสูง/กว้าง (เปลวไฟ = ยาว) */
  asp: number;
  /** แรงหน่วง (ต่อวินาที) */
  drag: number;
  /** แรงโน้มถ่วง/ลอยตัว (หน่วยต่อวินาที²: ลบ = ตก) */
  gy: number;
  ramp: Ramp;
  /** ยืดตามความเร็ว (เส้นประกาย) · 0 = แผ่นกลม */
  stretch: number;
  /** ส่ายข้าง (เปลวไฟ/ควัน) */
  wob: number;
  seed: number;
};

const SPRITE_VERT = /* glsl */ `
attribute vec3 iPos;
attribute vec4 iCol;
attribute vec3 iSRA;
attribute vec4 iVel;
varying vec2 vUv;
varying vec4 vCol;
void main() {
  vUv = uv;
  vCol = iCol;
  vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
  vec2 c = position.xy;
  float s = iSRA.x;
  if (iVel.w > 0.0) {
    vec2 d = (modelViewMatrix * vec4(iVel.xyz, 0.0)).xy;
    float L = length(d);
    if (L > 1e-5) {
      d /= L;
      vec2 n = vec2(-d.y, d.x);
      mv.xy += d * c.y * s * (1.0 + iVel.w * L) + n * c.x * s * 0.35;
    } else mv.xy += c * s * 0.35;
  } else {
    float cr = cos(iSRA.y), sr = sin(iSRA.y);
    vec2 q = vec2(c.x, c.y * iSRA.z) * s;
    mv.xy += vec2(q.x * cr - q.y * sr, q.x * sr + q.y * cr);
  }
  gl_Position = projectionMatrix * mv;
}`;

const SPRITE_FRAG = /* glsl */ `
uniform sampler2D uTex;
varying vec2 vUv;
varying vec4 vCol;
void main() {
  vec4 t = texture2D(uTex, vUv);
  gl_FragColor = vec4(t.rgb * vCol.rgb, t.a * vCol.a);
}`;

export class Sprites {
  mesh: THREE_NS.Mesh;
  parts: Part[] = [];
  private cap: number;
  private aPos: THREE_NS.InstancedBufferAttribute;
  private aCol: THREE_NS.InstancedBufferAttribute;
  private aSRA: THREE_NS.InstancedBufferAttribute;
  private aVel: THREE_NS.InstancedBufferAttribute;
  private geo: THREE_NS.InstancedBufferGeometry;

  constructor(THREE: Three, tex: THREE_NS.Texture, cap: number, additive: boolean, order: number) {
    this.cap = cap;
    const plane = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = plane.index;
    geo.setAttribute("position", plane.getAttribute("position"));
    geo.setAttribute("uv", plane.getAttribute("uv"));
    const mk = (n: number) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n);
      a.setUsage(THREE.DynamicDrawUsage);
      return a;
    };
    this.aPos = mk(3);
    this.aCol = mk(4);
    this.aSRA = mk(3);
    this.aVel = mk(4);
    geo.setAttribute("iPos", this.aPos);
    geo.setAttribute("iCol", this.aCol);
    geo.setAttribute("iSRA", this.aSRA);
    geo.setAttribute("iVel", this.aVel);
    geo.instanceCount = 0;
    this.geo = geo;
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTex: { value: tex } },
      vertexShader: SPRITE_VERT,
      fragmentShader: SPRITE_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      ...(additive ? glowBlend(THREE) : { blending: THREE.NormalBlending }),
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
  }

  add(p: Partial<Part> & { life: number; ramp: Ramp }) {
    if (this.parts.length >= this.cap) return;
    this.parts.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, s0: 0.1, s1: 0.1, rot: 0, vr: 0, asp: 1, drag: 0, gy: 0, stretch: 0, wob: 0, seed: Math.random() * 100, ...p });
  }

  update(dt: number, time: number) {
    const s = dt / 1000;
    const P = this.aPos.array as Float32Array;
    const C = this.aCol.array as Float32Array;
    const S = this.aSRA.array as Float32Array;
    const V = this.aVel.array as Float32Array;
    let n = 0;
    const keep: Part[] = [];
    for (const p of this.parts) {
      p.age += dt;
      if (p.age >= p.life) continue;
      keep.push(p);
      const k = Math.exp(-p.drag * s);
      p.vx *= k;
      p.vy *= k;
      p.vz *= k;
      p.vy += p.gy * s;
      const wx = p.wob ? Math.sin(time * 0.006 + p.seed) * p.wob : 0;
      p.x += (p.vx + wx) * s;
      p.y += p.vy * s;
      p.z += p.vz * s;
      p.rot += p.vr * s;
      const u = p.age / p.life;
      // สีไล่ตามอายุ
      const r = p.ramp;
      const f = u * (r.length - 1);
      const i = Math.min(r.length - 2, Math.floor(f));
      const w = f - i;
      const a = r[i]!;
      const b = r[i + 1] ?? a;
      P[n * 3] = p.x;
      P[n * 3 + 1] = p.y;
      P[n * 3 + 2] = p.z;
      C[n * 4] = a[0] + (b[0] - a[0]) * w;
      C[n * 4 + 1] = a[1] + (b[1] - a[1]) * w;
      C[n * 4 + 2] = a[2] + (b[2] - a[2]) * w;
      C[n * 4 + 3] = a[3] + (b[3] - a[3]) * w;
      S[n * 3] = p.s0 + (p.s1 - p.s0) * u;
      S[n * 3 + 1] = p.rot;
      S[n * 3 + 2] = p.asp;
      V[n * 4] = p.vx;
      V[n * 4 + 1] = p.vy;
      V[n * 4 + 2] = p.vz;
      V[n * 4 + 3] = p.stretch;
      n++;
    }
    this.parts = keep;
    this.geo.instanceCount = n;
    for (const a of [this.aPos, this.aCol, this.aSRA, this.aVel]) {
      a.needsUpdate = true;
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * a.itemSize);
    }
  }
}

// ---------------------------------------------------------------- strips (ริบบิ้น / สายฟ้า)

const STRIP_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/** noise ร่วมของ shader ลายพู่กัน */
export const GLSL_NOISE = /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * noise(p);
    p = p * 2.03 + 17.1;
    a *= 0.5;
  }
  return s;
}`;

/**
 * ริบบิ้นลายพู่กัน (ตามคลิปอ้างอิงของเจ้าของโปรเจกต์ 2026-12-18: เส้นโค้งพลังธาตุแบบภาพวาด หัวหนาหางเรียว ขอบขรุขระ มีเส้นขนแปรง)
 * vUv.x = 0 หาง → 1 หัว · vUv.y = ข้าง 0..1 · สี หาง→กลาง→หัว + แกนกลางร้อนขึ้น
 */
const RIBBON_FRAG = /* glsl */ `
uniform vec3 uHead;
uniform vec3 uMid;
uniform vec3 uTail;
uniform float uOp;
uniform float uSeed;
uniform float uTime;
uniform float uRough;
varying vec2 vUv;
${GLSL_NOISE}
void main() {
  float u = vUv.x;
  float v = abs(vUv.y * 2.0 - 1.0);
  float n1 = noise(vec2(u * 7.0 + uSeed - uTime * 0.0012, vUv.y * 2.5 + uSeed));
  float n2 = noise(vec2(u * 26.0 + uSeed * 1.7, vUv.y * 9.0));
  float edge = 0.5 + 0.45 * n1;
  float a = 1.0 - smoothstep(edge - 0.3, edge, v);
  a *= mix(1.0, 0.45 + 0.75 * n2, uRough);
  a *= smoothstep(0.0, 0.35, u) * (1.0 - smoothstep(0.9, 1.0, u));
  vec3 c = u < 0.5 ? mix(uTail, uMid, u * 2.0) : mix(uMid, uHead, u * 2.0 - 1.0);
  c = mix(c, uHead, (1.0 - v) * (1.0 - v) * 0.6 * u);
  gl_FragColor = vec4(c, clamp(a, 0.0, 1.0) * uOp);
}`;

/** สายฟ้า: แกนขาว ขอบสีจาง (uEdge) */
const BOLT_FRAG = /* glsl */ `
uniform vec3 uEdge;
uniform float uOp;
varying vec2 vUv;
void main() {
  float v = abs(vUv.y * 2.0 - 1.0);
  float core = 1.0 - smoothstep(0.0, 0.45, v);
  float a = 1.0 - smoothstep(0.35, 1.0, v);
  gl_FragColor = vec4(mix(uEdge, vec3(1.0), core), a * uOp);
}`;

/**
 * แถบเส้น (ริบบิ้น/สายฟ้า) จากจุดหลายจุด · ความกว้างตั้งฉากกับทิศเส้นในระนาบ XY (กล้องมองเกือบตรงแกน z)
 * set() ทุกเฟรม · บวกแสงแบบ glowBlend · ทดสอบความลึก (หลังการ์ด = ถูกบัง)
 */
export class Strip {
  mesh: THREE_NS.Mesh;
  mat: THREE_NS.ShaderMaterial;
  private geo: THREE_NS.BufferGeometry;
  private P: Float32Array;
  private U: Float32Array;
  private cap: number;

  constructor(THREE: Three, cap: number, frag: string, uniforms: Record<string, { value: unknown }>, order: number) {
    this.cap = cap;
    this.P = new Float32Array(cap * 2 * 3);
    this.U = new Float32Array(cap * 2 * 2);
    const idx: number[] = [];
    for (let i = 0; i < cap - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const geo = new THREE.BufferGeometry();
    const pa = new THREE.BufferAttribute(this.P, 3);
    pa.setUsage(THREE.DynamicDrawUsage);
    const ua = new THREE.BufferAttribute(this.U, 2);
    ua.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("position", pa);
    geo.setAttribute("uv", ua);
    geo.setIndex(idx);
    geo.setDrawRange(0, 0);
    this.geo = geo;
    this.mat = new THREE.ShaderMaterial({ uniforms, vertexShader: STRIP_VERT, fragmentShader: frag, transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, ...glowBlend(THREE) });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
  }

  /** pts = x,y,z ต่อกัน (m จุด) · width(u) = ความกว้างที่ตำแหน่ง u (0 หาง → 1 หัว) */
  set(pts: ArrayLike<number>, m: number, width: (u: number) => number) {
    m = Math.min(m, this.cap);
    const P = this.P;
    const U = this.U;
    for (let i = 0; i < m; i++) {
      const a = Math.max(0, i - 1);
      const b = Math.min(m - 1, i + 1);
      let tx = pts[b * 3]! - pts[a * 3]!;
      let ty = pts[b * 3 + 1]! - pts[a * 3 + 1]!;
      const L = Math.hypot(tx, ty) || 1;
      tx /= L;
      ty /= L;
      const u = m > 1 ? i / (m - 1) : 0;
      const w = width(u) / 2;
      const x = pts[i * 3]!;
      const y = pts[i * 3 + 1]!;
      const z = pts[i * 3 + 2]!;
      P.set([x - ty * w, y + tx * w, z, x + ty * w, y - tx * w, z], i * 6);
      U.set([u, 0, u, 1], i * 4);
    }
    const pa = this.geo.getAttribute("position") as THREE_NS.BufferAttribute;
    const ua = this.geo.getAttribute("uv") as THREE_NS.BufferAttribute;
    pa.needsUpdate = true;
    ua.needsUpdate = true;
    this.geo.setDrawRange(0, Math.max(0, m - 1) * 6);
  }

  hide() {
    this.geo.setDrawRange(0, 0);
  }

  dispose() {
    this.geo.dispose();
    this.mat.dispose();
  }
}

/**
 * ใบมีดลมเสี้ยวจันทร์ (ตามคลิปอ้างอิงสีเขียว): vUv.y 0 = ขอบใน → 1 = ขอบนอก (เส้นโค้งทวนเข็มนาฬิกา)
 * ขอบนอก = เส้นสว่าง · เข้าด้านในจางเป็นเขียวเข้ม ขอบในขรุขระ · ลายพู่กันตามแนวยาว · หัวท้ายแหลมด้วยความกว้างของเส้น
 */
const CRESCENT_FRAG = /* glsl */ `
uniform vec3 uRim;
uniform vec3 uBody;
uniform vec3 uDeep;
uniform float uOp;
uniform float uSeed;
varying vec2 vUv;
${GLSL_NOISE}
void main() {
  float u = vUv.x;
  float v = vUv.y;
  float s1 = noise(vec2(u * 4.0 + uSeed, v * 12.0));
  float s2 = noise(vec2(u * 18.0 + uSeed * 1.3, v * 34.0));
  float rag = 0.3 * noise(vec2(u * 10.0 + uSeed * 2.1, 3.7));
  float a = smoothstep(rag, rag + 0.35, v) * (0.7 + 0.3 * s1) * (0.8 + 0.2 * s2);
  float rim = smoothstep(0.7, 0.9, v) * (1.0 - smoothstep(0.96, 1.0, v));
  vec3 c = mix(uDeep, uBody, smoothstep(0.15, 0.75, v));
  c = mix(c, uRim, rim);
  a = max(a, rim);
  gl_FragColor = vec4(c, clamp(a, 0.0, 1.0) * uOp);
}`;

export function makeCrescent(THREE: Three, rim: string, body: string, deep: string, seed: number, order = 5, cap = 40) {
  return new Strip(THREE, cap, CRESCENT_FRAG, {
    uRim: { value: new THREE.Color(rim) },
    uBody: { value: new THREE.Color(body) },
    uDeep: { value: new THREE.Color(deep) },
    uOp: { value: 0 },
    uSeed: { value: seed },
  }, order);
}

export function makeRibbon(THREE: Three, head: string, mid: string, tail: string, seed: number, order = 2, cap = 40) {
  return new Strip(THREE, cap, RIBBON_FRAG, {
    uHead: { value: new THREE.Color(head) },
    uMid: { value: new THREE.Color(mid) },
    uTail: { value: new THREE.Color(tail) },
    uOp: { value: 0 },
    uSeed: { value: seed },
    uTime: { value: 0 },
    uRough: { value: 0.8 },
  }, order);
}

/**
 * สายฟ้าขาวแตกรอบการ์ด (ทุกธาตุในคลิปอ้างอิง: ครั้งที่ 1 ตอนทุบ · ครั้งที่ 2 = จุดพีค ใหญ่กว่า)
 * เส้นหยักมุมแหลมสั้น ๆ หลายเส้นรอบตัวการ์ด ค้าง ~2–4 เฟรมแล้วกะพริบหาย
 */
export class Bolts {
  private list: { s: Strip; age: number; life: number; w: number }[] = [];
  private r: () => number;
  constructor(THREE: Three, scene: THREE_NS.Object3D, r: () => number, edge: string, count = 16) {
    this.r = r;
    for (let i = 0; i < count; i++) {
      const s = new Strip(THREE, 14, BOLT_FRAG, { uEdge: { value: new THREE.Color(edge) }, uOp: { value: 0 } }, 30);
      scene.add(s.mesh);
      this.list.push({ s, age: 0, life: 0, w: 0 });
    }
  }

  /** k = จำนวนเส้น · rad = รัศมีที่เกิด (รอบการ์ด) · big = ยาว/หนากว่า */
  zap(k: number, rad: number, big = 1) {
    const r = this.r;
    let used = 0;
    for (const b of this.list) {
      if (used >= k) break;
      if (b.age < b.life) continue;
      used++;
      const th = r() * Math.PI * 2;
      // เกิดทับตัวการ์ด/รอบขอบ (แบบคลิปอ้างอิง: แตกเปรี๊ยะบนตัวมอนสเตอร์)
      let x = Math.cos(th) * rad * (0.25 + 0.75 * r()) * 0.85;
      let y = Math.sin(th) * rad * (0.25 + 0.75 * r()) - 0.04;
      const z = 0.04 + r() * 0.12;
      let dir = r() * Math.PI * 2;
      const m = 5 + Math.floor(r() * 4);
      const pts: number[] = [];
      for (let i = 0; i < m; i++) {
        pts.push(x, y, z);
        // หยักมุมแหลม: หักซ้าย/ขวาสลับกัน
        dir += (i % 2 ? 1 : -1) * (1.6 + r() * 0.9) + (r() - 0.5) * 0.6;
        const len = (0.03 + r() * 0.04) * big;
        x += Math.cos(dir) * len;
        y += Math.sin(dir) * len;
      }
      b.w = (0.011 + r() * 0.008) * big;
      const w = b.w;
      b.s.set(pts, m, (u) => w * (0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, u * 1.2))));
      b.age = 0;
      b.life = 70 + r() * 80;
    }
  }

  update(dt: number) {
    for (const b of this.list) {
      b.age += dt;
      const u = b.age / Math.max(1, b.life);
      const on = b.age < b.life;
      if (!on) b.s.hide();
      // กะพริบ: สว่างเต็มแล้วสลับจาง
      (b.s.mat.uniforms.uOp as { value: number }).value = on ? (u < 0.5 ? 1 : 0.35 + 0.65 * ((Math.floor(b.age / 33) % 2) as number)) : 0;
    }
  }

  dispose() {
    this.list.forEach((b) => b.s.dispose());
  }
}

// ---------------------------------------------------------------- card

const CARD_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/**
 * หน้าการ์ด: ผิวด้าน (เจ้าของโปรเจกต์ไม่เอาความเงา) · แสงขอบสีธาตุซึมเข้าขอบใน · แสงปาดหน้าการ์ดครั้งเดียวตอนทุบ
 * ก่อตัว (เจ้าของโปรเจกต์เลือกแบบ "ก่อตัวจากธาตุ"): uFrame = เส้นกรอบเรืองก่อนมีภาพ · uReveal 0..1 = ภาพเผยจากขอบเข้าหากลาง
 *   ขอบเขตเป็นลายสุ่ม (noise) + แถบเรืองสี uBurn ตรงรอยที่กำลังเผย + รอยไหม้คล้ำด้านใน (uChar)
 */
const CARD_FRAG = /* glsl */ `
uniform sampler2D uTex;
uniform float uReveal;
uniform float uFrame;
uniform vec3 uBurn;
uniform float uChar;
uniform float uHas;
uniform float uBright;
uniform float uOp;
uniform vec3 uRim;
uniform float uRimAmt;
uniform float uSheen;
uniform vec3 uSheenCol;
uniform float uMode;
uniform float uBreak;
uniform float uTime;
varying vec2 vUv;
${FOIL_GLSL}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// ผิวน้ำ (ธีมน้ำ uMode 1): ก่อนทุบ = ภาพใต้ผิวน้ำ (ระลอกบิดภาพ + ย้อมฟ้า + แสงน้ำ) · ทุบ = ผิวน้ำแตกเป็นเซลล์ (uBreak 0→1) เหลือภาพจริง
// คืน x = เปียก (1 = ยังเป็นผิวน้ำ) · y = เส้นร้าวที่กำลังแตก
vec2 waterCells(vec2 uv) {
  if (uMode < 0.5 || uBreak >= 0.999) return vec2(0.0);
  vec2 g = uv * vec2(5.0, 7.0);
  vec2 ip = floor(g);
  vec2 fp = fract(g);
  float d1 = 9.0;
  float d2 = 9.0;
  vec2 cid = vec2(0.0);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 o = vec2(float(i), float(j));
      vec2 pt = o + vec2(hash(ip + o), hash(ip + o + 3.7));
      float d = length(pt - fp);
      if (d < d1) { d2 = d1; d1 = d; cid = ip + o; } else if (d < d2) { d2 = d; }
    }
  }
  // แตกจากกลางออกไปขอบ (เซลล์กลางแตกก่อน) + สุ่มนิดหน่อย
  vec2 cc = (cid + 0.5) / vec2(5.0, 7.0) - 0.5;
  float order = length(cc) * 1.1 + hash(cid + 1.3) * 0.35;
  float wet = 1.0 - step(order, uBreak * 1.0);
  // น้ำแข็ง (uMode 2): เส้นสันเหลี่ยมผลึกเห็นตลอดที่ยังแข็ง · น้ำ = เห็นเฉพาะตอนกำลังแตก
  float crack = (1.0 - smoothstep(0.0, uMode > 1.5 ? 0.035 : 0.05, d2 - d1)) * (uMode > 1.5 ? 1.0 : step(0.001, uBreak));
  return vec2(wet, crack * wet);
}
vec2 waterWarp(vec2 uv, float wet) {
  // น้ำแข็ง = หักเหคงที่ต่อเหลี่ยม · น้ำ = ระลอก
  if (uMode > 1.5) return uv + wet * 0.012 * (vec2(hash(floor(uv * vec2(5.0, 7.0))), hash(floor(uv * vec2(5.0, 7.0)) + 2.1)) - 0.5);
  return uv + wet * 0.011 * vec2(sin(uv.y * 38.0 + uTime * 0.008), cos(uv.x * 30.0 + uTime * 0.0065));
}
vec3 waterTint(vec3 c, vec2 uv, vec2 w) {
  if (w.x <= 0.0) return c;
  if (uMode > 1.5) {
    // ก้อนน้ำแข็ง: ฝ้าขาวฟ้า + ภาพจางลง + ประกายเกล็ด + เส้นสันเหลี่ยมสว่าง
    float fr = noise(uv * vec2(14.0, 18.0)) * 0.6 + noise(uv * vec2(40.0, 52.0)) * 0.4;
    float gl = pow(noise(uv * vec2(60.0, 80.0) + uTime * 0.0004), 14.0);
    vec3 ic = mix(c * 0.85, vec3(0.7, 0.87, 1.0), 0.24 + 0.14 * fr) + vec3(1.0) * gl * 1.2;
    return mix(c, ic, w.x) + vec3(0.85, 0.96, 1.0) * w.y * 0.9;
  }
  float cau = pow(1.0 - abs(noise(uv * vec2(6.0, 8.0) + vec2(uTime * 0.0006, -uTime * 0.0004)) * 2.0 - 1.0), 10.0);
  vec3 wc = mix(c * 0.75, vec3(0.08, 0.4, 0.85), 0.3) + vec3(0.55, 0.9, 1.0) * cau * 0.2;
  return mix(c, wc, w.x) + uBurn * w.y * 2.2;
}
void main() {
  vec2 w = waterCells(vUv);
  vec3 c = uHas > 0.5 ? texture2D(uTex, waterWarp(vUv, w.x)).rgb : vec3(0.06, 0.07, 0.1);
  c = foilShade(c, vec2(vUv.x, 1.0 - vUv.y), vec2(0.716, 1.0));
  c = waterTint(c, vUv, w);
  float e = min(min(vUv.x, 1.0 - vUv.x) * 1.4, min(vUv.y, 1.0 - vUv.y));
  float rim = (1.0 - smoothstep(0.0, 0.07, e)) * uRimAmt;
  c = c * uBright + uRim * rim;
  float d = (vUv.x * 0.62 + (1.0 - vUv.y) * 0.38) - uSheen;
  c += uSheenCol * exp(-d * d * 260.0) * 0.45;
  float a = 1.0;
  if (uReveal < 0.999) {
    float nz = noise(vUv * vec2(7.0, 10.0)) * 0.6 + noise(vUv * vec2(19.0, 26.0)) * 0.4;
    // เผยจากกลางออกไปขอบ (เจ้าของโปรเจกต์ 2026-12-18 · เดิมจากขอบเข้ากลาง) · m = ระยะจากกลาง 0..~1
    float m = length((vUv - 0.5) * vec2(1.0, 0.72)) * 1.62 + (nz - 0.5) * 0.22;
    float th = uReveal * 1.2 - 0.1;
    float shown = 1.0 - smoothstep(th - 0.004, th + 0.004, m);
    float band = (1.0 - smoothstep(0.0, 0.06, abs(m - th))) * step(0.001, uReveal);
    float ch = 1.0 - smoothstep(0.0, 0.08, th - m);
    float frame = (1.0 - smoothstep(0.0, 0.014, e)) * uFrame;
    c = c * shown * (1.0 - uChar * ch) + uBurn * (band * 2.2 + frame * 1.6);
    a = max(shown, max(band, frame));
    if (a < 0.01) discard;
  }
  gl_FragColor = vec4(c, a * uOp);
}`;

/** ขอบหนา/หลังการ์ด: โผล่เมื่อภาพเผยเกือบครบ (ระหว่างก่อตัวเห็นแค่หน้าการ์ดที่กำลังเผย) */
const EDGE_FRAG = /* glsl */ `
uniform vec3 uRim;
uniform float uRimAmt;
uniform float uOp;
uniform float uReveal;
void main() {
  float solid = smoothstep(0.85, 1.0, uReveal);
  if (solid < 0.01) discard;
  gl_FragColor = vec4(mix(vec3(0.08, 0.08, 0.1), uRim, clamp(uRimAmt, 0.0, 1.0) * 0.8), uOp * solid);
}`;

export type Card = {
  mesh: THREE_NS.Mesh;
  u: { uTex: { value: THREE_NS.Texture | null }; uHas: { value: number }; uBright: { value: number }; uOp: { value: number }; uRim: { value: THREE_NS.Color }; uRimAmt: { value: number }; uSheen: { value: number }; uSheenCol: { value: THREE_NS.Color }; uReveal: { value: number }; uFrame: { value: number }; uBurn: { value: THREE_NS.Color }; uChar: { value: number }; uMode: { value: number }; uBreak: { value: number }; uTime: { value: number }; uFoil: { value: number }; uFoilGain: { value: number }; uFoilT: { value: number } };
  dispose: () => void;
};

function roundedCard(THREE: Three, w: number, h: number, th: number) {
  const r = Math.min(w, h) * 0.065;
  const x0 = -w / 2;
  const y0 = -h / 2;
  const shape = new THREE.Shape();
  shape.moveTo(x0 + r, y0);
  shape.lineTo(x0 + w - r, y0);
  shape.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
  shape.lineTo(x0 + w, y0 + h - r);
  shape.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h);
  shape.lineTo(x0 + r, y0 + h);
  shape.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r);
  shape.lineTo(x0, y0 + r);
  shape.quadraticCurveTo(x0, y0, x0 + r, y0);
  const g = new THREE.ExtrudeGeometry(shape, { depth: th, bevelEnabled: false, curveSegments: 8 });
  g.translate(0, 0, -th / 2);
  // ฝาล่าง (หลัง) ครึ่งแรก + ฝาบน (หน้า) ครึ่งหลัง · ด้านข้าง = กลุ่ม 1 (เหมือน ThreeFx.cardGeometry)
  const caps = g.groups[0]!;
  const sides = g.groups[1]!;
  const half = caps.count / 2;
  g.clearGroups();
  g.addGroup(caps.start, half, 2);
  g.addGroup(caps.start + half, half, 1);
  g.addGroup(sides.start, sides.count, 0);
  const pos = g.getAttribute("position");
  const uv = g.getAttribute("uv");
  for (let i = caps.start; i < caps.start + caps.count; i++) {
    const u = (pos.getX(i) - x0) / w;
    const v = (pos.getY(i) - y0) / h;
    uv.setXY(i, i < caps.start + half ? 1 - u : u, v);
  }
  uv.needsUpdate = true;
  return g;
}

/** การ์ด 3 มิติ (มีความหนา) · ภาพย่อก่อน (มักอยู่ในแคช) แล้วสลับเป็นภาพเต็ม */
export function makeCard(THREE: Three, thumb: string | undefined, art: string | undefined, rim: string): Card {
  const u: Card["u"] = {
    ...foilUniforms(),
    uTex: { value: null },
    uHas: { value: 0 },
    uBright: { value: 1 },
    uOp: { value: 0 },
    uRim: { value: new THREE.Color(rim) },
    uRimAmt: { value: 0 },
    uSheen: { value: -2 },
    uSheenCol: { value: new THREE.Color(0xffffff) },
    uReveal: { value: 1 },
    uFrame: { value: 0 },
    uBurn: { value: new THREE.Color(rim) },
    uChar: { value: 0 },
    uMode: { value: 0 },
    uBreak: { value: 1 },
    uTime: { value: 0 },
  };
  const face = new THREE.ShaderMaterial({ uniforms: u, vertexShader: CARD_VERT, fragmentShader: CARD_FRAG, transparent: true });
  const edge = new THREE.ShaderMaterial({ uniforms: u, vertexShader: CARD_VERT, fragmentShader: EDGE_FRAG, transparent: true });
  const back = new THREE.ShaderMaterial({ uniforms: u, vertexShader: CARD_VERT, fragmentShader: EDGE_FRAG, transparent: true });
  const mesh = new THREE.Mesh(roundedCard(THREE, CARD_W, CARD_H, 0.014), [edge, face, back]);
  mesh.renderOrder = 0;
  const texes: THREE_NS.Texture[] = [];
  let full = false;
  const load = (url: string | undefined, isFull: boolean) => {
    if (!url) return;
    new THREE.TextureLoader().load(url, (t) => {
      texes.push(t);
      if (full && !isFull) return;
      t.colorSpace = THREE.NoColorSpace;
      t.anisotropy = 4;
      u.uTex.value = t;
      u.uHas.value = 1;
      if (isFull) full = true;
    });
  };
  load(thumb !== art ? thumb : undefined, false);
  load(art ?? thumb, true);
  return {
    mesh,
    u,
    dispose: () => {
      texes.forEach((t) => t.dispose());
    },
  };
}

/**
 * ตัวละครที่ตัดพื้นหลังแล้ว (assets/images/cutin) แทนการ์ดเต็มใบ · แผ่นแบน (ไม่มีความหนา)
 * ก่อตัว: กรอบเรือง (uFrame) แล้วเผยจากกลางออกไปขอบ (ลายสุ่ม + แถบเรืองสี uBurn + รอยไหม้คล้ำ · น้ำ = ผิวน้ำแล้วแตกตอนทุบ) · ขอบล่าง (ที่ภาพการ์ดถูกกล่องข้อความตัด) จางกลืนกับธาตุ
 * แสงขอบสีธาตุตามขอบตัวละคร (เทียบ alpha รอบจุด)
 */
const CUT_FRAG = /* glsl */ `
uniform sampler2D uTex;
uniform float uReveal;
uniform vec3 uBurn;
uniform float uChar;
uniform float uHas;
uniform float uBright;
uniform float uOp;
uniform vec3 uRim;
uniform float uRimAmt;
uniform float uSheen;
uniform vec3 uSheenCol;
uniform vec2 uPx;
uniform vec4 uCrop;
uniform vec4 uFade;
// มุมโค้ง (หน่วย = ความสูงแผ่น · 0 = มุมเหลี่ยมแบบเดิม) · การ์ดเต็มใบ (เจ้าของโปรเจกต์ 2026-12-19: มุมดูแหลม)
uniform float uRound;
uniform float uFrame;
uniform float uMode;
uniform float uBreak;
uniform float uTime;
varying vec2 vUv;
${FOIL_GLSL}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// ผิวน้ำ (ธีมน้ำ uMode 1): ก่อนทุบ = ภาพใต้ผิวน้ำ (ระลอกบิดภาพ + ย้อมฟ้า + แสงน้ำ) · ทุบ = ผิวน้ำแตกเป็นเซลล์ (uBreak 0→1) เหลือภาพจริง
// คืน x = เปียก (1 = ยังเป็นผิวน้ำ) · y = เส้นร้าวที่กำลังแตก
vec2 waterCells(vec2 uv) {
  if (uMode < 0.5 || uBreak >= 0.999) return vec2(0.0);
  vec2 g = uv * vec2(5.0, 7.0);
  vec2 ip = floor(g);
  vec2 fp = fract(g);
  float d1 = 9.0;
  float d2 = 9.0;
  vec2 cid = vec2(0.0);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 o = vec2(float(i), float(j));
      vec2 pt = o + vec2(hash(ip + o), hash(ip + o + 3.7));
      float d = length(pt - fp);
      if (d < d1) { d2 = d1; d1 = d; cid = ip + o; } else if (d < d2) { d2 = d; }
    }
  }
  // แตกจากกลางออกไปขอบ (เซลล์กลางแตกก่อน) + สุ่มนิดหน่อย
  vec2 cc = (cid + 0.5) / vec2(5.0, 7.0) - 0.5;
  float order = length(cc) * 1.1 + hash(cid + 1.3) * 0.35;
  float wet = 1.0 - step(order, uBreak * 1.0);
  // น้ำแข็ง (uMode 2): เส้นสันเหลี่ยมผลึกเห็นตลอดที่ยังแข็ง · น้ำ = เห็นเฉพาะตอนกำลังแตก
  float crack = (1.0 - smoothstep(0.0, uMode > 1.5 ? 0.035 : 0.05, d2 - d1)) * (uMode > 1.5 ? 1.0 : step(0.001, uBreak));
  return vec2(wet, crack * wet);
}
vec2 waterWarp(vec2 uv, float wet) {
  // น้ำแข็ง = หักเหคงที่ต่อเหลี่ยม · น้ำ = ระลอก
  if (uMode > 1.5) return uv + wet * 0.012 * (vec2(hash(floor(uv * vec2(5.0, 7.0))), hash(floor(uv * vec2(5.0, 7.0)) + 2.1)) - 0.5);
  return uv + wet * 0.011 * vec2(sin(uv.y * 38.0 + uTime * 0.008), cos(uv.x * 30.0 + uTime * 0.0065));
}
vec3 waterTint(vec3 c, vec2 uv, vec2 w) {
  if (w.x <= 0.0) return c;
  if (uMode > 1.5) {
    // ก้อนน้ำแข็ง: ฝ้าขาวฟ้า + ภาพจางลง + ประกายเกล็ด + เส้นสันเหลี่ยมสว่าง
    float fr = noise(uv * vec2(14.0, 18.0)) * 0.6 + noise(uv * vec2(40.0, 52.0)) * 0.4;
    float gl = pow(noise(uv * vec2(60.0, 80.0) + uTime * 0.0004), 14.0);
    vec3 ic = mix(c * 0.85, vec3(0.7, 0.87, 1.0), 0.24 + 0.14 * fr) + vec3(1.0) * gl * 1.2;
    return mix(c, ic, w.x) + vec3(0.85, 0.96, 1.0) * w.y * 0.9;
  }
  float cau = pow(1.0 - abs(noise(uv * vec2(6.0, 8.0) + vec2(uTime * 0.0006, -uTime * 0.0004)) * 2.0 - 1.0), 10.0);
  vec3 wc = mix(c * 0.75, vec3(0.08, 0.4, 0.85), 0.3) + vec3(0.55, 0.9, 1.0) * cau * 0.2;
  return mix(c, wc, w.x) + uBurn * w.y * 2.2;
}
void main() {
  vec2 w = waterCells(vUv);
  vec2 tuv = mix(uCrop.xy, uCrop.zw, waterWarp(vUv, w.x));
  vec4 tx = texture2D(uTex, tuv);
  // ขอบภาพ (ที่ภาพการ์ดถูกตัด) จางทุกด้าน · ล่าง = จางยาว (กล่องข้อความตัดตัวละคร)
  float a = tx.a * uHas * smoothstep(0.0, uFade.z, vUv.y) * smoothstep(0.0, uFade.x, vUv.x) * smoothstep(0.0, uFade.y, 1.0 - vUv.x) * smoothstep(0.0, uFade.w, 1.0 - vUv.y);
  if (uRound > 0.0) {
    // ระยะถึงขอบสี่เหลี่ยมมุมมน (สัดส่วนแผ่นจริงจากขนาดภาพ) · ตรงขอบตรง = 1 · ตรงมุม = จางตามส่วนโค้ง
    float asp = ((uCrop.z - uCrop.x) / uPx.x) / ((uCrop.w - uCrop.y) / uPx.y);
    vec2 q = vec2(vUv.x * asp, vUv.y);
    vec2 cq = clamp(q, vec2(uRound), vec2(asp - uRound, 1.0 - uRound));
    vec2 dq = q - cq;
    if (dq.x != 0.0 && dq.y != 0.0) a *= smoothstep(0.0, uRound * 0.9, uRound - length(dq));
  }
  // ระยะถึงขอบแผ่น (0 ขอบ → 0.5 กลาง) · กรอบเรืองตอนก่อตัว = เส้นตามขอบแผ่น
  float e = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
  float frame = (1.0 - smoothstep(0.0, 0.012, e)) * uFrame;
  if (a < 0.004 && frame < 0.01) discard;
  vec2 o = uPx * 5.0;
  float around = (texture2D(uTex, tuv + vec2(o.x, 0.0)).a + texture2D(uTex, tuv - vec2(o.x, 0.0)).a + texture2D(uTex, tuv + vec2(0.0, o.y)).a + texture2D(uTex, tuv - vec2(0.0, o.y)).a) * 0.25;
  float edge = clamp((1.0 - around) * 2.5, 0.0, 1.0);
  vec3 c = waterTint(foilShade(tx.rgb, vec2(tuv.x, 1.0 - tuv.y), 1.0 / uPx), vUv, w) * uBright + uRim * edge * uRimAmt * 1.4;
  float d = (vUv.x * 0.62 + (1.0 - vUv.y) * 0.38) - uSheen;
  c += uSheenCol * exp(-d * d * 260.0) * 0.4;
  if (uReveal < 0.999) {
    // เผยจากกลางออกไปขอบ (ลายสุ่ม · เจ้าของโปรเจกต์ 2026-12-18) · แถบเรืองสีธาตุตรงรอย · ไฟ = รอยไหม้คล้ำ (uChar)
    float nz = noise(vUv * vec2(8.0, 10.0)) * 0.6 + noise(vUv * vec2(21.0, 27.0)) * 0.4;
    float m = length(vUv - 0.5) * 1.42 + (nz - 0.5) * 0.22;
    float th = uReveal * 1.2 - 0.1;
    float shown = 1.0 - smoothstep(th - 0.004, th + 0.004, m);
    float band = (1.0 - smoothstep(0.0, 0.06, abs(m - th))) * step(0.001, uReveal);
    float ch = 1.0 - smoothstep(0.0, 0.08, th - m);
    c = c * shown * (1.0 - uChar * ch) + uBurn * (band * 2.4 + frame * 1.6);
    a = max(a * max(shown, band), frame);
    if (a < 0.01) discard;
  }
  gl_FragColor = vec4(c, a * uOp);
}`;

/**
 * ส่วนภาพวาดของการ์ด (เหนือแถบชื่อ · ภาพการ์ด 697×1016: ภาพวาดลงถึง ~y 575 = 0.566 · กรอบเงินข้าง ~2%)
 * เจ้าของโปรเจกต์ 2026-12-18 "เอามาไม่หมด": เดิมครอปถึง 0.53 + จางขอบล่าง 30% ของแผ่น → เอาภาพวาดเต็มส่วน + จางขอบแค่พอเนียน
 */
// ล่าง 0.565 → 0.6 (เจ้าของโปรเจกต์ 2026-12-18 เลือกแบบ 1: ยาวลงถึงใต้แถบชื่อการ์ด · แถบชื่อการ์ดซ่อนหลังป้ายชื่อ · กว้างเท่าเดิม)
export const ART_CROP = [0.025, 0.014, 0.975, 0.6] as const;
export const ART_FADE = [0.04, 0.04, 0.1, 0.025] as const;
/**
 * การ์ดเต็มใบ: ตัดขอบแบบเดียวกับภาพวาดครึ่งบน (ซ้าย/ขวา/บนเท่า ART_CROP + จางขอบกลืนกับฉาก · ไม่ใช่การ์ดขอบโค้ง)
 * ล่างตัดเหนือเจ็ม (เจ็มเริ่ม ~0.85 ของความสูงภาพ · เจ้าของโปรเจกต์ 2026-12-19 "ตัดขอบล่างจนไม่เห็นเจม" · เดิม 0.965)
 */
export const FULL_CROP = [0.025, 0.014, 0.975, 0.84] as const;
export const FULL_FADE = [0.04, 0.04, 0.05, 0.02] as const;
/** ความสูงแผ่นการ์ดเต็มใบ (การ์ดเดิมสูง 1 · ขยายตามที่เจ้าของโปรเจกต์ขอ) */
export const FULL_H = 1.2;
/** มุมโค้งของการ์ดเต็มใบ (หน่วยความสูงแผ่น) · มุมจางเป็นเส้นโค้ง ไม่แหลม */
export const FULL_ROUND = 0.07;

/** ความสูงของตัวละคร (หน่วยโลก: การ์ดสูง 1) · ความกว้างตามสัดส่วนภาพ */
/** ความสูงแผ่นภาพตัวละครตัดพื้นหลัง (เจ้าของโปรเจกต์ขอให้เล็กลง 2026-12-18: 1.4 → 1.2) */
export const CUT_H = 1.2;
/** ความสูงแผ่นภาพวาดครึ่งบนของการ์ด (เล็กกว่าภาพตัวละคร · เจ้าของโปรเจกต์ขอให้เล็กลง 2026-12-18) */
export const ART_H = 1.22;

/**
 * crop = ส่วนของภาพที่ใช้ (x0, y0, x1, y1 นับจากมุมซ้ายบน 0..1 · ไม่ใส่ = ทั้งภาพ) · fade = ความกว้างขอบจาง ซ้าย ขวา ล่าง บน (สัดส่วนของแผ่น)
 * ภาพตัวละคร = ทั้งภาพ จางสั้น · ภาพวาดครึ่งบนของการ์ด (ART_CROP) = ครอปจากการ์ดเต็มใบ จางยาวกว่า
 */
export function makeCutout(THREE: Three, url: string, rim: string, crop: readonly [number, number, number, number] = [0, 0, 1, 1], fade: readonly [number, number, number, number] = [0.07, 0.07, 0.22, 0.03], height = CUT_H, round = 0): Card {
  const u = {
    ...foilUniforms(),
    uTex: { value: null as THREE_NS.Texture | null },
    uHas: { value: 0 },
    uBright: { value: 1 },
    uOp: { value: 0 },
    uRim: { value: new THREE.Color(rim) },
    uRimAmt: { value: 0 },
    uSheen: { value: -2 },
    uSheenCol: { value: new THREE.Color(0xffffff) },
    uReveal: { value: 1 },
    uFrame: { value: 0 },
    uBurn: { value: new THREE.Color(rim) },
    uChar: { value: 0 },
    uMode: { value: 0 },
    uBreak: { value: 1 },
    uTime: { value: 0 },
    uPx: { value: new THREE.Vector2(1 / 512, 1 / 512) },
    // uv ของ three: v = 0 ล่าง (ภาพพลิกตอนโหลด)
    uCrop: { value: new THREE.Vector4(crop[0], 1 - crop[3], crop[2], 1 - crop[1]) },
    uFade: { value: new THREE.Vector4(...fade) },
    uRound: { value: round },
  };
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: CARD_VERT, fragmentShader: CUT_FRAG, transparent: true, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(height * 1.28, height), mat);
  mesh.renderOrder = 0;
  let tex: THREE_NS.Texture | null = null;
  new THREE.TextureLoader().load(url, (t) => {
    tex = t;
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = 4;
    const img = t.image as { width: number; height: number };
    mesh.geometry.dispose();
    mesh.geometry = new THREE.PlaneGeometry((height * img.width * (crop[2] - crop[0])) / (img.height * (crop[3] - crop[1])), height);
    u.uPx.value.set(1 / img.width, 1 / img.height);
    u.uTex.value = t;
    u.uHas.value = 1;
  });
  return {
    mesh,
    u: u as unknown as Card["u"],
    dispose: () => {
      tex?.dispose();
      mesh.geometry.dispose();
      mat.dispose();
    },
  };
}

// ---------------------------------------------------------------- backdrop / name / flash

const PLANE_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vW;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

/** ฉากหลังโปร่ง (เห็นสนามด้านหลัง · เจ้าของโปรเจกต์ 2026-12-18): กลางจอย้อมสีธาตุ → ขอบดำ · uPulse = วาบตอนทุบ · ความทึบ uA (กลาง) → uAE (ขอบ) */
const BACK_FRAG = /* glsl */ `
uniform vec3 uIn;
uniform vec3 uOut;
uniform float uAmt;
uniform float uPulse;
uniform float uA;
uniform float uAE;
varying vec2 vUv;
void main() {
  vec2 p = (vUv - vec2(0.5, 0.52)) * vec2(1.6, 1.0);
  float r = length(p);
  float k = smoothstep(0.0, 0.62, r);
  vec3 c = mix(uIn * (uAmt + uPulse), uOut, k);
  gl_FragColor = vec4(c, mix(uA, uAE, k));
}`;

export function makeBackdrop(THREE: Three, inner: string, outer: string) {
  const u = { uIn: { value: new THREE.Color(inner) }, uOut: { value: new THREE.Color(outer) }, uAmt: { value: 0 }, uPulse: { value: 0 }, uA: { value: 0.68 }, uAE: { value: 0.86 } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(34, 20), new THREE.ShaderMaterial({ uniforms: u, vertexShader: PLANE_VERT, fragmentShader: BACK_FRAG, depthWrite: false, transparent: true }));
  mesh.position.set(0, 0.4, -7);
  mesh.renderOrder = -10;
  return { mesh, u };
}

/** แสงวาบทั้งจอ (ติดกล้อง) */
export function makeFlash(THREE: Three, color: string) {
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity: 0, depthTest: false, depthWrite: false, ...glowBlend(THREE) });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.position.z = -0.1;
  mesh.renderOrder = 50;
  return { mesh, mat };
}

/** แผ่นแสงนุ่ม (แสงเรืองหลังการ์ด ฯลฯ) */
export function makeGlow(THREE: Three, tex: THREE_NS.Texture, color: string, size: number) {
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(color), transparent: true, opacity: 0, depthWrite: false, ...glowBlend(THREE) });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  mesh.renderOrder = -4;
  return { mesh, mat };
}

/** รัศมีสีรุ้งหลังการ์ด (XX / XV): ลำแสงบางหลายเส้นหมุนช้า */
export function makeRainbow(THREE: Three, tex: THREE_NS.Texture) {
  const group = new THREE.Group();
  const cols = [0xf43f5e, 0xfacc15, 0x22c55e, 0x38bdf8, 0xa855f7];
  const mats: THREE_NS.MeshBasicMaterial[] = [];
  for (let i = 0; i < 20; i++) {
    const mat = new THREE.MeshBasicMaterial({ map: tex, color: cols[i % 5], transparent: true, opacity: 0, depthWrite: false, ...glowBlend(THREE) });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 7), mat);
    m.geometry.translate(0, 3.5, 0);
    m.rotation.z = (i / 20) * Math.PI * 2;
    m.renderOrder = -5;
    group.add(m);
    mats.push(mat);
  }
  group.position.z = -1.2;
  return { group, mats };
}

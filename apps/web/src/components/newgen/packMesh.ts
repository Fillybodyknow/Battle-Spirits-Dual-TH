/**
 * ของที่ฉากทดลองเปิดซองใช้ร่วมกัน (PackLineup3D = เรียงซองก่อนเปิด · PackOpen3D = เปิดซองทีละซอง)
 * - ซองฟอยล์ออกแบบเอง (ไม่ใช้ภาพซองจริง): ไล่สีตามชุด + ลายฟอยล์ + หยักซีล + หน้าต่างภาพการ์ดเด่น + ตัวหนังสือ
 *   uDis = ส่วนบนของซองสลายเป็นแสง (ลากขึ้น/แตะ · แทนการฉีกแนวนอนเดิม) · uLeak = แสงรุ้งลอดขอบซีล (มี X ขึ้นไป)
 *   uRefl = เงาสะท้อนบนพื้น (แผ่นกลับหัวใต้พื้น จางลงตามความสูง)
 * - ฉากเวที (STAGE_FRAG ติดกล้อง): ฟ้ามืด + เมฆแสงสีตามระดับด้านบน + เส้นขอบฟ้าสว่าง + พื้นเงามันมีเส้นตาราง
 *   uLines = เส้นแสงแนวตั้งวิ่งขึ้นทั้งจอ (ช่วงเปิดซอง) สี uLineCol
 * ภาพอ้างอิงลำดับฉากจากเจ้าของโปรเจกต์ (เกมอื่น) = ใช้แค่จังหวะ/ฟีล · หน้าตาออกแบบเอง
 */
import type * as THREE_NS from 'three';

export const PW = 0.92;
export const PH = 1.36;
/** เส้นแบ่งฝาซอง (สัดส่วนจากล่าง) */
export const TEAR_Y = 0.87;
export const FOV = 34;
export const CAM_DIST = 3.2;

export const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

export const GLSL_UTIL = /* glsl */ `
float roundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec3 rainbow(float a) { return 0.5 + 0.5 * cos(6.2832 * (a + vec3(0.0, 0.33, 0.67))); }
`;

const PACK_FRAG = /* glsl */ `
uniform sampler2D uArt;
uniform float uArtHas;
uniform sampler2D uLogo;
uniform vec3 uCol;
uniform vec3 uCol2;
uniform float uTime;
uniform vec2 uTilt;
uniform float uDis;
uniform float uY0;
uniform float uY1;
uniform float uOp;
uniform float uAll;
uniform float uLeak;
uniform float uRefl;
varying vec2 vUv;
${GLSL_UTIL}
void main() {
  vec2 p = vec2(vUv.x, mix(uY0, uY1, vUv.y));
  // หยักซีล (ฟันเลื่อย) บน/ล่าง
  float teeth = abs(fract(p.x * 26.0) - 0.5) * 0.012;
  if (p.y > 0.992 - teeth || p.y < 0.008 + teeth) discard;
  // ส่วนบนสลายเป็นแสง: เส้นสลายเลื่อนลงจากขอบบนถึงเส้นฝาซอง (ขอบหยักตาม noise)
  float cut = 1.0 - uDis * (1.0 - ${TEAR_Y.toFixed(3)} + 0.015) + 0.012 * (noise(vec2(p.x * 18.0, uTime * 0.004)) - 0.5);
  if (uDis > 0.0 && p.y > cut) discard;
  float seal = step(0.955, p.y) + step(p.y, 0.045);
  vec3 base = mix(uCol2, uCol, smoothstep(0.0, 1.0, p.y));
  float k = (p.x * 0.9 + p.y * 0.5) * 3.0 + uTilt.x * 2.2 + uTilt.y * 1.4 + uTime * 0.00015;
  float streak = pow(0.5 + 0.5 * sin(k * 6.2832), 6.0);
  vec3 foil = mix(vec3(1.0), rainbow(k * 0.5), 0.35 + 0.4 * uAll);
  vec3 c = base * (0.75 + 0.35 * noise(p * vec2(40.0, 60.0))) + foil * streak * 0.32;
  vec2 cc = p - vec2(0.5, 0.52);
  float rays = 0.5 + 0.5 * sin(atan(cc.y, cc.x) * 18.0 + uTime * 0.0004);
  c += uCol * rays * 0.08;
  vec2 wq = (p - vec2(0.5, 0.52)) * vec2(${PW.toFixed(3)}, ${PH.toFixed(3)});
  float wd = roundBox(wq, vec2(0.36, 0.27), 0.04);
  if (wd < 0.0) {
    vec2 wuv = vec2(0.5 + wq.x / 0.72 * 0.86, 0.46 + (wq.y / 0.54 + 0.5) * 0.44);
    vec3 art = texture2D(uArt, wuv).rgb;
    c = mix(c * 0.35, art, uArtHas) + foil * streak * 0.12;
  }
  float frame = 1.0 - smoothstep(0.0, 0.008, abs(wd + 0.004));
  c = mix(c, vec3(1.0, 0.84, 0.45) * (0.8 + 0.4 * streak), frame);
  c *= 1.0 - seal * 0.25 * (0.5 + 0.5 * sin(p.y * 900.0));
  c += seal * foil * 0.12;
  vec4 lg = texture2D(uLogo, p);
  c = mix(c, lg.rgb, lg.a);
  // ส่วนบนที่กำลังสลาย: ขาวสว่างขึ้นใกล้เส้นสลาย + ทั้งฝาซองเรือง
  if (uDis > 0.0) {
    float near = 1.0 - smoothstep(0.0, 0.05, cut - p.y);
    float capK = smoothstep(${TEAR_Y.toFixed(3)} - 0.03, ${TEAR_Y.toFixed(3)} + 0.02, p.y);
    c = mix(c, vec3(1.0, 0.97, 0.9), clamp(near * 0.95 + capK * uDis * 0.6, 0.0, 1.0));
  } else {
    // รอยประบอกตำแหน่งเปิด
    float ty = abs(p.y - ${TEAR_Y.toFixed(3)});
    float dash = step(0.5, fract(p.x * 30.0)) * (1.0 - smoothstep(0.0, 0.003, ty));
    c = mix(c, vec3(1.0), dash * 0.3);
  }
  if (uLeak > 0.0) {
    float e = min(min(p.x, 1.0 - p.x) * 1.4, min(abs(p.y - 0.045), abs(p.y - 0.955)));
    float lm = exp(-e * e / 0.0005);
    c += rainbow(p.x * 1.5 + p.y * 0.7 - uTime * 0.0009) * lm * uLeak * 1.6;
  }
  float a = uOp;
  if (uRefl > 0.5) {
    // เงาสะท้อน: ส่วนใกล้พื้น (ล่างของซอง) เห็นชัดสุด จางขึ้นไป
    a *= 0.3 * (1.0 - smoothstep(0.0, 0.5, p.y));
    c *= 0.75;
  }
  gl_FragColor = vec4(c, a);
}`;

/** ฉากเวที + เส้นแสงแนวตั้ง (ติดกล้อง · ระยะไกลสุด) */
export const STAGE_FRAG = /* glsl */ `
uniform vec3 uCol;
uniform vec3 uLineCol;
uniform float uTime;
uniform float uAspect;
uniform float uHorizon;
uniform float uLines;
uniform float uDim;
uniform float uBurst;
varying vec2 vUv;
${GLSL_UTIL}
void main() {
  vec2 uv = vUv;
  float hz = uHorizon;
  vec3 c;
  if (uv.y > hz) {
    // ฟ้า: ม่วงน้ำเงินเข้ม + เมฆแสงสีตามระดับที่ขอบบน
    float h = (uv.y - hz) / (1.0 - hz);
    c = mix(vec3(0.08, 0.05, 0.18), vec3(0.02, 0.02, 0.06), h * 0.6);
    float cl = noise(vec2(uv.x * uAspect * 2.2 + uTime * 0.00004, uv.y * 3.0)) * 0.6 + noise(vec2(uv.x * uAspect * 5.0 - uTime * 0.00006, uv.y * 7.0)) * 0.4;
    c += uCol * smoothstep(0.35, 1.0, h) * (0.35 + 0.65 * cl) * 0.85;
    // แสงฟุ้งเหนือขอบฟ้า
    c += uCol * exp(-(uv.y - hz) * 9.0) * 0.25;
  } else {
    // พื้นเงามัน: เข้มลงด้านหน้า + เส้นตารางจาง ๆ ตามมุมมอง
    float d = (hz - uv.y) / hz;
    c = mix(vec3(0.07, 0.04, 0.14), vec3(0.015, 0.01, 0.03), smoothstep(0.0, 1.0, d));
    float depth = 1.0 / max(0.02, d);
    float gx = abs(fract((uv.x - 0.5) * uAspect * depth * 0.9) - 0.5);
    float gz = abs(fract(depth * 0.35 - uTime * 0.00005) - 0.5);
    float grid = (1.0 - smoothstep(0.0, 0.03 * depth, gx)) * 0.5 + (1.0 - smoothstep(0.0, 0.05, gz)) * 0.35;
    c += vec3(0.35, 0.3, 0.75) * grid * 0.07 * smoothstep(0.0, 0.15, d);
    c += uCol * exp(-d * 6.0) * 0.12;
  }
  // เส้นขอบฟ้าสว่าง
  float hl = exp(-pow((uv.y - hz) / 0.004, 2.0)) + 0.35 * exp(-pow((uv.y - hz) / 0.03, 2.0));
  c += mix(vec3(0.9, 0.9, 1.0), uCol, 0.35) * hl * (0.75 - 0.4 * abs(uv.x - 0.5));
  // เส้นแสงแนวตั้งวิ่งขึ้น (ช่วงเปิดซอง)
  if (uLines > 0.0) {
    float x = uv.x * uAspect;
    float col = floor(x * 42.0);
    float fx = fract(x * 42.0);
    float on = step(0.45, hash(vec2(col, 3.0)));
    float w = 0.08 + 0.2 * hash(vec2(col, 7.0));
    float line = exp(-pow((fx - 0.5) / w, 2.0)) * on;
    float sp = 0.0006 + 0.0012 * hash(vec2(col, 11.0));
    float run = fract(uv.y * (0.6 + hash(vec2(col, 5.0))) - uTime * sp);
    float seg = smoothstep(0.0, 0.25, run) * (1.0 - smoothstep(0.55, 1.0, run));
    vec3 bgL = mix(vec3(0.02, 0.03, 0.16), uLineCol * 0.45, 0.6);
    vec3 lc = bgL + uLineCol * line * (0.4 + 1.4 * seg) + vec3(1.0) * line * seg * 0.35;
    c = mix(c, lc, uLines);
  }
  c += uCol * uBurst * 0.5;
  c *= 1.0 - 0.75 * uDim;
  gl_FragColor = vec4(c, 1.0);
}`;

/** ตัวหนังสือบนซอง (canvas 2D) */
export function logoTexture(THREE: typeof THREE_NS, set: string, count: number): THREE_NS.CanvasTexture {
  const W = 512;
  const H = Math.round((W * PH) / PW);
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d')!;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const shadow = (txt: string, x: number, y: number, font: string, fill: string, sh = 'rgba(0,0,0,0.55)') => {
    g.font = font;
    g.fillStyle = sh;
    g.fillText(txt, x + 3, y + 4);
    g.fillStyle = fill;
    g.fillText(txt, x, y);
  };
  shadow('BATTLE ETERNAL DUEL', W / 2, H * 0.095, '800 30px "Segoe UI", Arial, sans-serif', '#fff7e0');
  const grad = g.createLinearGradient(0, H * 0.75, 0, H * 0.86);
  grad.addColorStop(0, '#fff6d0');
  grad.addColorStop(0.5, '#ffd36b');
  grad.addColorStop(1, '#f59e0b');
  shadow(set === 'ALL' ? 'ALL SETS' : set, W / 2, H * 0.185, `900 ${set === 'ALL' ? 70 : 88}px "Segoe UI", Arial, sans-serif`, '#ffffff');
  g.font = '900 46px "Segoe UI", Arial, sans-serif';
  g.fillStyle = 'rgba(0,0,0,0.6)';
  g.fillText('BOOSTER PACK', W / 2 + 3, H * 0.81 + 4);
  g.fillStyle = grad;
  g.fillText('BOOSTER PACK', W / 2, H * 0.81);
  shadow(`${count} CARDS`, W / 2, H * 0.885, '700 26px "Segoe UI", Arial, sans-serif', '#fff7e0');
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

export type PackUniforms = {
  uArt: { value: THREE_NS.Texture | null };
  uArtHas: { value: number };
  uLogo: { value: THREE_NS.Texture };
  uCol: { value: THREE_NS.Color };
  uCol2: { value: THREE_NS.Color };
  uTime: { value: number };
  uTilt: { value: THREE_NS.Vector2 };
  uDis: { value: number };
  uY0: { value: number };
  uY1: { value: number };
  uOp: { value: number };
  uAll: { value: number };
  uLeak: { value: number };
  uRefl: { value: number };
};

export type PackMesh = {
  /** ซอง (จุดกลาง = กลางซอง) */
  group: THREE_NS.Group;
  /** เงาสะท้อน (วางเองใต้พื้น: setFloor) */
  refl: THREE_NS.Group;
  /** ตัวซอง + ฝาซอง (ฝาซองสลายด้วย uDis) */
  parts: PackUniforms[];
  reflParts: PackUniforms[];
  /** ตั้งค่าทุกส่วน (ซอง + เงา) */
  set: (f: (u: PackUniforms) => void) => void;
  /** วางเงาสะท้อนตามตำแหน่ง/ขนาดซองตอนนี้ · floorY = ระดับพื้น (โลก) */
  syncRefl: (floorY: number) => void;
};

/** สร้างซอง (ภาพหน้าซองโหลดเอง · texture ใส่ใน bag ให้ผู้เรียกทิ้ง) */
export function makePack(THREE: typeof THREE_NS, o: { set: string; count: number; color: string; color2: string; cover?: string; logo: THREE_NS.Texture; bag: THREE_NS.Texture[] }): PackMesh {
  const col = new THREE.Color(o.color);
  const col2 = new THREE.Color(o.color2);
  const mkU = (y0: number, y1: number, refl: number): PackUniforms => ({
    uArt: { value: null },
    uArtHas: { value: 0 },
    uLogo: { value: o.logo },
    uCol: { value: col.clone() },
    uCol2: { value: col2.clone() },
    uTime: { value: 0 },
    uTilt: { value: new THREE.Vector2() },
    uDis: { value: 0 },
    uY0: { value: y0 },
    uY1: { value: y1 },
    uOp: { value: 1 },
    uAll: { value: o.set === 'ALL' ? 1 : 0 },
    uLeak: { value: 0 },
    uRefl: { value: refl },
  });
  const mkPart = (u: PackUniforms, y0: number, y1: number) => {
    const h = PH * (y1 - y0);
    const g = new THREE.PlaneGeometry(PW, h);
    g.translate(0, -PH / 2 + PH * y0 + h / 2, 0);
    return new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: PACK_FRAG, transparent: true, depthWrite: false }));
  };
  const parts = [mkU(0, TEAR_Y, 0), mkU(TEAR_Y, 1, 0)];
  const reflParts = [mkU(0, TEAR_Y, 1), mkU(TEAR_Y, 1, 1)];
  const group = new THREE.Group();
  group.add(mkPart(parts[0]!, 0, TEAR_Y), mkPart(parts[1]!, TEAR_Y, 1));
  const refl = new THREE.Group();
  refl.add(mkPart(reflParts[0]!, 0, TEAR_Y), mkPart(reflParts[1]!, TEAR_Y, 1));
  refl.renderOrder = -1;
  if (o.cover) {
    new THREE.TextureLoader().load(o.cover, (t) => {
      o.bag.push(t);
      t.colorSpace = THREE.NoColorSpace;
      t.anisotropy = 4;
      for (const u of [...parts, ...reflParts]) {
        u.uArt.value = t;
        u.uArtHas.value = 1;
      }
    });
  }
  return {
    group,
    refl,
    parts,
    reflParts,
    set: (f) => [...parts, ...reflParts].forEach(f),
    syncRefl: (floorY) => {
      // กลับหัวรอบระดับพื้น (เฉพาะแกน y · ไม่เอียงตาม rx ของซอง)
      const p = group.position;
      const s = group.scale.x;
      refl.position.set(p.x, 2 * floorY - p.y, p.z);
      refl.rotation.set(0, group.rotation.y, -group.rotation.z);
      refl.scale.set(s, -s, s);
      refl.visible = group.visible;
      reflParts.forEach((u, i) => {
        const src = parts[i]!;
        u.uTime.value = src.uTime.value;
        u.uTilt.value.copy(src.uTilt.value);
        u.uDis.value = src.uDis.value;
        u.uOp.value = src.uOp.value;
        u.uLeak.value = src.uLeak.value * 0.5;
      });
    },
  };
}

/** เส้นขอบฟ้าบนจอ (0 ล่าง … 1 บน) ของพื้นที่ระดับ floorY */
export function horizonOf(THREE: typeof THREE_NS, camera: THREE_NS.PerspectiveCamera, floorY: number): number {
  const v = new THREE.Vector3(0, floorY, -60).project(camera);
  return Math.min(0.95, Math.max(0.05, v.y * 0.5 + 0.5));
}

/** สีเมฆ/เส้นแสงตามระดับดีสุดในซอง (rank 0 C … 5 XX) */
export function tierColors(rank: number): { cloud: number; line: number; rainbow: boolean } {
  if (rank >= 4) return { cloud: 0xff9be0, line: 0xb07bff, rainbow: true };
  if (rank >= 3) return { cloud: 0xffb84a, line: 0xffc24a, rainbow: false };
  return { cloud: 0x6e8cff, line: 0x3d6bff, rainbow: false };
}

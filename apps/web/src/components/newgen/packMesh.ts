/**
 * ซองฟอยล์ + ค่าที่ฉากทดลองเปิดซองใช้ร่วมกัน (PackLineup3D = เลือกซอง · PackOpen3D = เปิดซองทีละซอง · ห้อง/วงเวท/คอร์ = packAltar.ts)
 * - ซองออกแบบเอง (ไม่ใช้ภาพซองจริง): ไล่สีตามชุด + ลายฟอยล์ + หยักซีล + หน้าต่างภาพการ์ดเด่น + ตัวหนังสือ
 *   uDis = รอยต่อหกเหลี่ยมเรือง (ลาก/แตะปลดผนึก) · uBreak = ซองแตกเป็นช่อง · uLeak = แสงรุ้งลอดขอบซีล (มี X ขึ้นไป)
 *   uTier = ฟอยล์ของทั้งซองตามระดับที่เผยแล้ว 0 ธรรมดา · 1 ทอง · 2 โฮโลแกรมรุ้ง (เจ้าของโปรเจกต์ 2027-01-01: แค่คอร์เหนือซองไม่เด่นพอ)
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

export const HEX = /* glsl */ `
/** ตารางหกเหลี่ยม: xy = ตำแหน่งในช่อง · zw = รหัสช่อง */
vec4 hexGrid(vec2 p) {
  const vec2 s = vec2(1.0, 1.7320508);
  vec4 c = floor(vec4(p, p - vec2(0.5, 0.8660254)) / s.xyxy) + 0.5;
  vec4 h = vec4(p - c.xy * s, p - (c.zw + 0.5) * s);
  return dot(h.xy, h.xy) < dot(h.zw, h.zw) ? vec4(h.xy, c.xy) : vec4(h.zw, c.zw + 0.5);
}
/** ระยะหกเหลี่ยม (0 กลาง · 0.5 ขอบช่อง) มุมชี้ขึ้น */
float hexD(vec2 p) {
  p = abs(p);
  return max(dot(p, vec2(0.5, 0.8660254)), p.x);
}
mat2 rot2(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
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
uniform float uWhite;
uniform float uBreak;
uniform float uRefl;
uniform float uTier;
varying vec2 vUv;
${GLSL_UTIL}
${HEX}
void main() {
  vec2 p = vec2(vUv.x, mix(uY0, uY1, vUv.y));
  // หยักซีล (ฟันเลื่อย) บน/ล่าง
  float teeth = abs(fract(p.x * 26.0) - 0.5) * 0.012;
  if (p.y > 0.992 - teeth || p.y < 0.008 + teeth) discard;
  float seal = step(0.955, p.y) + step(p.y, 0.045);
  vec3 base = mix(uCol2, uCol, smoothstep(0.0, 1.0, p.y));
  // เนื้อฟอยล์ตามระดับ: ทอง = โลหะทองไล่แสง · รุ้ง = โฮโลแกรมทั้งใบ (เหลี่ยมหกเหลี่ยมเหลื่อมสี)
  float gold = clamp(uTier, 0.0, 1.0) * (1.0 - clamp(uTier - 1.0, 0.0, 1.0));
  float holo = clamp(uTier - 1.0, 0.0, 1.0);
  float facet = 0.0;
  if (uTier > 0.0) {
    vec4 fx = hexGrid((p - 0.5) * vec2(${PW.toFixed(3)}, ${PH.toFixed(3)}) * 9.0);
    facet = hash(fx.zw);
    float sh = 0.5 + 0.5 * sin((p.x * 0.8 + p.y * 1.3) * 5.0 + uTilt.x * 3.0 + facet * 0.8);
    base = mix(base, mix(vec3(0.5, 0.25, 0.02), vec3(1.0, 0.76, 0.24), sh), gold * 0.92);
    base = mix(base, rainbow(p.x * 0.55 + p.y * 0.75 + facet * 0.16 + uTilt.x * 0.4 - uTime * 0.00012) * 0.8 + 0.06, holo * 0.92);
    // ใต้ตัวหนังสือบน/ล่าง = เข้มลง ให้อ่านออกบนพื้นทอง/รุ้ง
    base *= 1.0 - 0.55 * smoothstep(0.3, 0.16, p.y) - 0.3 * smoothstep(0.76, 0.84, p.y);
  }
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
  c = mix(c, mix(vec3(1.0, 0.84, 0.45), vec3(1.0), holo) * (0.8 + 0.4 * streak), frame);
  c *= 1.0 - seal * 0.25 * (0.5 + 0.5 * sin(p.y * 900.0));
  c += seal * foil * 0.12;
  if (uTier > 0.0) {
    // แสงกวาดเฉียงผ่านทั้งซองเป็นจังหวะ + เกล็ดวิบวับ
    float sw = fract(uTime * 0.00042) * 2.6 - 0.8;
    float band = exp(-pow((p.x * 0.7 + p.y - sw) * 9.0, 2.0));
    float glint = pow(0.5 + 0.5 * sin(uTime * 0.004 + facet * 60.0), 24.0);
    c += mix(vec3(1.0, 0.88, 0.55), vec3(1.0), holo) * (band * 0.6 + glint * 0.35 * (wd < 0.0 ? 0.25 : 1.0));
  }
  vec4 lg = texture2D(uLogo, p);
  c = mix(c, lg.rgb, lg.a);
  // ปลดผนึก: รอยต่อหกเหลี่ยมเรืองจากกลางซองออกไป (uDis) แล้วซองแตกเป็นช่อง ๆ (uBreak)
  if (uDis > 0.0 || uBreak > 0.0) {
    vec2 hp = (p - 0.5) * vec2(${PW.toFixed(3)}, ${PH.toFixed(3)});
    vec4 hx = hexGrid(hp * 8.0);
    float hd = hexD(hx.xy);
    float dc = length(hp);
    float reach = uDis * 1.05;
    float seam = smoothstep(0.36, 0.49, hd) * (1.0 - smoothstep(reach - 0.22, reach, dc));
    c += (uCol * 0.5 + vec3(0.65)) * seam * (0.6 + 0.7 * uDis);
    c = mix(c, vec3(1.0), 0.35 * uDis * uDis * exp(-dc * 2.0));
    if (uBreak > 0.0) {
      float k = (uBreak * 1.3 - hash(hx.zw) * 0.45 - dc * 0.55) / 0.25;
      if (k > 1.0 || (k > 0.0 && hd > 0.5 * (1.0 - k))) discard;
      c = mix(c, vec3(1.0), clamp(k * 2.0 + uBreak * 0.5, 0.0, 1.0));
    }
  }
  if (uLeak > 0.0) {
    float e = min(min(p.x, 1.0 - p.x) * 1.4, min(abs(p.y - 0.045), abs(p.y - 0.955)));
    float lm = exp(-e * e / 0.0005);
    c += rainbow(p.x * 1.5 + p.y * 0.7 - uTime * 0.0009) * lm * uLeak * 1.6;
  }
  c = mix(c, vec3(1.0), uWhite);
  float a = uOp;
  if (uRefl > 0.5) {
    // เงาสะท้อน: ส่วนใกล้พื้น (ล่างของซอง) เห็นชัดสุด จางขึ้นไป
    a *= 0.3 * (1.0 - smoothstep(0.0, 0.5, p.y));
    c *= 0.75;
  }
  gl_FragColor = vec4(c, a);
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
  /** วาบขาวทั้งซอง (ตอนเผยระดับ) */
  uWhite: { value: number };
  /** ซองแตกเป็นช่องหกเหลี่ยม 0..1 */
  uBreak: { value: number };
  uRefl: { value: number };
  /** ฟอยล์ตามระดับ 0 ธรรมดา · 1 ทอง · 2 รุ้ง */
  uTier: { value: number };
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
    uWhite: { value: 0 },
    uBreak: { value: 0 },
    uRefl: { value: refl },
    uTier: { value: 0 },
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
        u.uWhite.value = src.uWhite.value;
        u.uTier.value = src.uTier.value;
      });
    },
  };
}

/** สีเมฆ/เส้นแสงตามระดับดีสุดในซอง (rank 0 C … 5 XX) */
export function tierColors(rank: number): { cloud: number; line: number; rainbow: boolean } {
  if (rank >= 4) return { cloud: 0xff9be0, line: 0xb07bff, rainbow: true };
  if (rank >= 3) return { cloud: 0xffb84a, line: 0xffc24a, rainbow: false };
  return { cloud: 0x6e8cff, line: 0x3d6bff, rainbow: false };
}

/** ระดับที่เห็น (0 ธรรมดา · 1 ทอง · 2 รุ้ง) → rank ของ tierColors */
export const TIER_RANK = [0, 3, 4] as const;

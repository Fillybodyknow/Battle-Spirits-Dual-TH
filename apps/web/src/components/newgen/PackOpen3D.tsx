/**
 * ทดลองเปิดซองการ์ด แบบ NewGen (three.js · เจ้าของโปรเจกต์ 2026-12-19: หน้าทดลองเฉพาะ dev + ลิงก์ซ่อน · ทำ NewGen เลย · เพิ่มลูกเล่นทั้ง 10 ข้อ)
 * ออกแบบเอง (ไม่ใช้ภาพซองจริง): ซองฟอยล์สีตามชุด + ภาพการ์ดเด่นของชุด + รหัสชุด
 * ธีม "แท่นผนึกคอร์" (packAltar.ts · เจ้าของโปรเจกต์ 2026-12-20: คงลำดับการลุ้น แต่ภาพ/FX ต้องเป็นของเราเอง)
 *  0. บทลุ้นก่อนเปิด (phase 'show' · planPackShow): คอร์ 3 เม็ดพุ่งมาฝังช่องของวงเวท (ฟ้า / ทอง / โซลคอร์แดง) → ซองที่ซ่อนระดับ: เปลือกผลึกก่อตัวหุ้มซอง
 *     รอยร้าวเรืองสีจริง แล้วแตก → ฉากแทรก: ชิ้นเจ็มหกเหลี่ยมต่อกันเป็นภาพการ์ดเด่น · แตะ = ข้ามทั้งช่วง
 *     ก่อนเผย ห้ามมีอะไรในฉากบอกระดับจริง (สีห้อง/วงเวท/คอร์เหนือซองใช้ tierNow)
 *  1. ซองลอยกลางจอ (เอียงตามเมาส์ · ฟอยล์วิบวับ) · ในซองมี X ขึ้นไป = ซองสั่นเป็นพัก ๆ + แสงรุ้งลอดตามขอบซีล
 *     (ซองธรรมดามีโอกาส 25% สั่นหลอก แต่ไม่มีแสงลอด)
 *  2. ลาก (ทิศไหนก็ได้) / แตะ = ปลดผนึก: วงผนึกล้อมซองหมุนล็อกเข้าที่ + รอยต่อหกเหลี่ยมเรืองทั่วซอง → คอร์เหนือซองพุ่งเข้ากลางซอง → ซองแตกเป็นละออง
 *     ฉากหลัง = กระแสพลังหมุนวน (สีตามระดับดีสุด)
 *  3. แสงพุ่งตามระดับสูงสุดในซอง: ธรรมดา = แสงขาวทอง · M = ลำแสงทอง · X = เสาแสงรุ้ง + ฉากหลังเปลี่ยนสีวน · XX = ฟ้าแตกเป็นเส้นแสงทั่วจอ
 *  4. การ์ดพุ่งขึ้นจากกลางวงเวท โค้งไปลงแถวทีละใบ + ประกายวิ่งผ่านทั้งแถว · ไม่หมุน (เจ้าของโปรเจกต์ 2026-12-19/20)
 *     หลังการ์ดเรืองตามระดับใบนั้น (R ฟ้าจาง · M ทอง · X รุ้ง · XX รุ้ง + ประกายลอยขึ้น)
 *  5. แตะ = หงาย · รูดผ่าน = หงายทุกใบที่ผ่าน · R = วงแสงฟ้าขยาย · M = การ์ดเด้ง + วงแหวนทองหมุน + เศษทองร่วง
 *  6. X ขึ้นไป = ฉากหงายใหญ่ + ธีมตามสีของการ์ด (ชุดเดียวกับ Cut-in NewGen: THEMES_3D · ดีว่า = เวทีไอดอล)
 *  7. XX: จอมืดสนิท การ์ดลอยสูงสะสมพลังนานกว่า → หงายแล้วแตกแสงเป็นปีกรุ้ง + กล้องหมุนรอบการ์ด
 *  8. ฟอย: แสงกวาด + เสียงวิ้ง · ฟอยรุ้งมีป้าย FOIL ลอยบนการ์ด · การ์ดที่ได้ครั้งแรกในหน้านี้ = ป้าย NEW
 *  9. หงายครบ = ใบหายากสุดยกขึ้นกลางพัด + แสงหลัง
 * 10. collect (เพิ่มค่า) = การ์ดบินรวมเข้าสมุดด้านซ้าย (ไม่หมุน) แล้วเรียก onCollected (หน้าค่อยไปซองถัดไป/ปิด)
 * หมวด (เจ้าของโปรเจกต์ 2026-12-19 "แยกหมวด"): PackCard.group = แถว (0 ชุดที่เลือก · 1 ทุกชุด) + ป้ายหัวแถว groupLabels · เว้นระยะระหว่างแถว
 * ควบคุมจากหน้า: flipAll (เพิ่มค่า = หงายที่เหลือทั้งหมดทีละใบ) · onPhase / onReveal บอกสถานะให้หน้า (ป้าย/สถิติ)
 */
import { useEffect, useRef } from 'react';
import type * as THREE_NS from 'three';
import { hasSfxFile, sfx } from '../../sfx';
import { easeIn, easeInOut, easeOut, makeGlow, makeRainbow, makeTextures, type Ramp, rng, span, Sprites } from './cutinKit';
import { THEMES_3D, type ThemeRun } from './cutinThemes';
import type { PackShow, PackTier } from '../../packs/packLogic';
import { ALTAR_CAM, ALTAR_CENTER, CHAMBER_FRAG, CORE_ABOVE, CORE_HINT, FLOOR_Y, GEM_CUT_FRAG, GEM_CUT_MS, makeAltar, makeCircle, makeCore, makeShell, PACK_S, Shards, SLOTS } from './packAltar';
import { CAM_DIST, FOV, logoTexture, makePack, PH, PW, TIER_RANK, tierColors, VERT } from './packMesh';
import { createStage, loadThree, type Stage } from './Stage';

export type PackCard = {
  cardNo: string;
  rarity: 'C' | 'U' | 'R' | 'M' | 'X' | 'XX';
  foil?: 'white' | 'rainbow';
  thumb?: string;
  art?: string;
  /** ธีม Cut-in (fire / water / … / idol) สำหรับฉากหงาย X ขึ้นไป */
  theme?: string;
  /** ได้ครั้งแรกในหน้านี้ (ป้าย NEW) */
  fresh?: boolean;
  /** หมวด = แถว (0, 1, …) · ไม่ใส่ = แบ่งแถวเองตามจำนวน */
  group?: number;
};
/** show = บทลุ้นก่อนเปิด (แตะ = ข้าม) */
export type PackPhase = 'show' | 'pack' | 'opening' | 'fan' | 'done' | 'collect';

const CW = 0.716;
const CH = 1;
/** ฉีกจนสุดแล้วหยุดก่อนแสงพุ่ง (ms) */
const PAUSE_MS = 300;
/** บทลุ้น (ms): ระยะห่างคอร์แต่ละเม็ด / เวลาบิน */
const CORE_GAP = 290;
const CORE_FLY = 430;
/** เปลือกผลึก: ก่อตัว → ร้าว → (UP_CHARGE) แตก */
const SHELL_GROW = 320;
const UP_CHARGE = 820;
const UP_MS = 1380;
/** ประกายวิ่งผ่านแถว: ใช้เวลา / เว้นรอบ */
const GLINT_MS = 620;
const GLINT_EVERY = 3600;
const FLIP_MS = 420;
/** การ์ดพุ่งจากวงเวทลงแถว (ms นับจากซองแตก) */
const LAND0 = 380;
const LAND_GAP = 90;
const LAND_MS = 580;
const landEnd = (i: number) => LAND0 + i * LAND_GAP + LAND_MS;

/** ฉากหงายใหญ่ (ms): เข้ากลางจอ / หงาย / ค้าง / กลับ · XX สะสมพลังและค้างนานกว่า */
type BigT = { inn: number; flip: number; hold: number; back: number; total: number };
const BIG_X: BigT = { inn: 520, flip: 300, hold: 1400, back: 420, total: 2640 };
const BIG_XX: BigT = { inn: 900, flip: 340, hold: 1800, back: 460, total: 3500 };

const ROUND = /* glsl */ `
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

/** หน้าการ์ด: ภาพ + ฟอย (uFoil 1 ขาว · 2 รุ้ง) + แสงปาด + ขอบเรือง */
const FACE_FRAG = /* glsl */ `
uniform sampler2D uTex;
uniform float uHas;
uniform float uOp;
uniform float uFoil;
uniform float uTime;
uniform vec2 uTilt;
uniform float uSheen;
uniform vec3 uSheenCol;
uniform vec3 uGlowCol;
uniform float uGlow;
uniform float uBright;
varying vec2 vUv;
${ROUND}
void main() {
  vec2 q = (vUv - 0.5) * vec2(${CW.toFixed(3)}, 1.0);
  float d = roundBox(q, vec2(${(CW / 2).toFixed(3)}, 0.5), 0.034);
  float a = 1.0 - smoothstep(-0.002, 0.002, d);
  if (a < 0.01) discard;
  vec3 c = mix(vec3(0.12, 0.14, 0.2), texture2D(uTex, vUv).rgb, uHas) * uBright;
  if (uFoil > 1.5) {
    // ฟอยรุ้ง: แถบรุ้งเฉียงเลื่อนตามมุมเอียง + เกล็ดประกาย
    float k = (vUv.x * 0.8 + vUv.y * 0.6) * 2.2 + uTilt.x * 1.6 + uTilt.y * 1.2 + uTime * 0.00012;
    float m = 0.15 + 0.1 * sin(k * 6.2832 * 1.3 + 1.0);
    c = mix(c, c * 0.7 + rainbow(k) * 0.6, m);
    float sp = pow(noise(vUv * vec2(90.0, 126.0) + uTilt * 9.0), 26.0);
    c += vec3(1.0) * sp * 1.3;
  } else if (uFoil > 0.5) {
    // ฟอยขาว: แสงเงินเป็นแถบวิ่งตามมุมเอียง + เม็ดเงิน
    float k = vUv.x * 0.7 - vUv.y * 0.7 + uTilt.x * 1.3 - uTilt.y * 0.8 + uTime * 0.0001;
    float band = pow(0.5 + 0.5 * sin(k * 10.0), 8.0);
    c = mix(c, vec3(dot(c, vec3(0.3, 0.5, 0.2))), 0.12) + vec3(0.85, 0.92, 1.0) * band * 0.38;
    c += vec3(0.9, 0.95, 1.0) * pow(noise(vUv * vec2(110.0, 150.0) + uTilt * 6.0), 18.0) * 1.4;
  }
  float s = (vUv.x * 0.62 + (1.0 - vUv.y) * 0.38) - uSheen;
  c += uSheenCol * exp(-s * s * 220.0) * 0.55;
  float edge = 1.0 - smoothstep(0.0, 0.03, -d);
  c += uGlowCol * edge * uGlow;
  gl_FragColor = vec4(c, a * uOp);
}`;

/** หลังการ์ด: ภาพหลังการ์ด + แสงบอกระดับวิ่งรอบขอบ (uHintRb = สีรุ้ง) + เรืองทั้งใบ (uCharge) */
const BACK_FRAG = /* glsl */ `
uniform sampler2D uTex;
uniform float uHas;
uniform float uOp;
uniform float uTime;
uniform vec3 uHintCol;
uniform float uHint;
uniform float uHintRb;
uniform float uCharge;
varying vec2 vUv;
${ROUND}
void main() {
  vec2 q = (vUv - 0.5) * vec2(${CW.toFixed(3)}, 1.0);
  float d = roundBox(q, vec2(${(CW / 2).toFixed(3)}, 0.5), 0.034);
  float a = 1.0 - smoothstep(-0.002, 0.002, d);
  if (a < 0.01) discard;
  vec3 c = mix(vec3(0.1, 0.12, 0.22), texture2D(uTex, vUv).rgb, uHas);
  float ang = atan(q.y, q.x) / 6.2832;
  vec3 hc = mix(uHintCol, rainbow(ang * 2.0 - uTime * 0.0006), uHintRb);
  float edge = 1.0 - smoothstep(0.0, 0.045, -d);
  float run = pow(0.5 + 0.5 * cos(6.2832 * (ang * 2.0 - uTime * 0.0009)), 5.0);
  float pulse = 0.65 + 0.35 * sin(uTime * 0.006);
  c += hc * edge * uHint * (0.55 + 1.1 * run) * pulse;
  c += hc * uHint * 0.1 * pulse;
  c = mix(c, c + hc * 0.9 + vec3(0.3), uCharge * (0.6 + 0.4 * sin(uTime * 0.05)));
  gl_FragColor = vec4(c, a * uOp);
}`;

/** XX: ฟ้าแตกเป็นเส้นแสงทั่วจอ (เซลล์ร้าว + เส้นร้าวรัศมีจากปากซอง · ลามออกตาม uR) */
const CRACK_FRAG = /* glsl */ `
uniform float uAmt;
uniform float uR;
uniform float uAspect;
uniform vec2 uO;
uniform float uTime;
varying vec2 vUv;
${ROUND}
void main() {
  vec2 q = (vUv - uO) * vec2(uAspect, 1.0);
  float r = length(q);
  vec2 g = vUv * vec2(uAspect, 1.0) * 4.5;
  vec2 ip = floor(g);
  vec2 fp = fract(g);
  float d1 = 9.0;
  float d2 = 9.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 o = vec2(float(i), float(j));
      vec2 pt = o + vec2(hash(ip + o), hash(ip + o + 3.7));
      float d = length(pt - fp);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
    }
  }
  float edge = 1.0 - smoothstep(0.0, 0.05, d2 - d1);
  float ang = atan(q.y, q.x);
  float rad = pow(1.0 - abs(fract(ang * 2.4 + noise(vec2(r * 5.0, ang * 3.0)) * 0.7) * 2.0 - 1.0), 46.0);
  float lines = max(edge * 0.75, rad);
  float front = smoothstep(uR, uR - 0.2, r);
  float rim = exp(-pow((r - uR) / 0.05, 2.0)) * 0.6;
  vec3 col = mix(vec3(1.0), rainbow(r * 0.7 + ang * 0.15 - uTime * 0.0006), 0.6);
  gl_FragColor = vec4(col * (lines * front + rim) * uAmt * 1.6, 1.0);
}`;

/** วงแหวนแสง (R = วงฟ้าขยาย · M = วงทองเส้นประหมุน) */
const RING_FRAG = /* glsl */ `
uniform vec3 uCol;
uniform float uOp;
uniform float uDash;
uniform float uW;
uniform float uTime;
varying vec2 vUv;
void main() {
  vec2 q = vUv - 0.5;
  float d = length(q) * 2.0;
  float band = 1.0 - smoothstep(0.0, uW, abs(d - 0.86));
  float ang = atan(q.y, q.x);
  float dash = mix(1.0, smoothstep(0.35, 0.5, abs(fract(ang * 3.8197 + uTime * 0.0005) - 0.5) * 2.0) * 1.2, uDash);
  gl_FragColor = vec4(uCol * band * dash * uOp, 1.0);
}`;

/** ปีกแสงรุ้ง (XX) · uv.x 0 = รากปีก (ข้างการ์ด) → 1 ปลายปีก */
const WING_FRAG = /* glsl */ `
uniform float uAmt;
uniform float uTime;
varying vec2 vUv;
${ROUND}
void main() {
  vec2 p = vec2(vUv.x, vUv.y - 0.35);
  float r = length(vec2(p.x, p.y * 0.9));
  float ang = atan(p.y, p.x);
  float shape = (1.0 - smoothstep(0.6, 1.0, r)) * smoothstep(-0.7, -0.2, ang) * (1.0 - smoothstep(0.9, 1.3, ang));
  float feathers = 0.5 + 0.5 * sin(ang * 20.0);
  float streak = pow(0.5 + 0.5 * sin(r * 26.0 - uTime * 0.012), 3.0);
  vec3 c = rainbow(r * 0.9 + ang * 0.25 - uTime * 0.0005) * (feathers * 0.8 + streak * 0.5);
  float a = shape * (0.35 + 0.65 * feathers) * uAmt * (1.0 - r * 0.55);
  gl_FragColor = vec4(c * a, 1.0);
}`;

const RAINBOW_RAMP = (h: number): Ramp => {
  const c = [0.5 + 0.5 * Math.cos(6.2832 * h), 0.5 + 0.5 * Math.cos(6.2832 * (h + 0.33)), 0.5 + 0.5 * Math.cos(6.2832 * (h + 0.67))] as const;
  return [
    [c[0], c[1], c[2], 0],
    [c[0], c[1], c[2], 1],
    [c[0], c[1], c[2], 0.7],
    [c[0], c[1], c[2], 0],
  ];
};
const solidRamp = (r: number, g: number, b: number, a = 1): Ramp => [
  [r, g, b, 0],
  [r, g, b, a],
  [r, g, b, a * 0.7],
  [r, g, b, 0],
];
const WHITE = solidRamp(1, 1, 1);
const GOLD = solidRamp(1, 0.82, 0.35);
const CYAN = solidRamp(0.45, 0.85, 1);

const RANK: Record<PackCard['rarity'], number> = { C: 0, U: 1, R: 2, M: 3, X: 4, XX: 5 };

/** สีแสงบอกระดับ (หลังการ์ด) · null = ไม่เรือง */
function hintOf(r: PackCard['rarity']): { col: number; amt: number; rb: number } | null {
  if (r === 'R') return { col: 0x6cc8ff, amt: 0.35, rb: 0 };
  if (r === 'M') return { col: 0xffc94a, amt: 0.75, rb: 0 };
  if (r === 'X') return { col: 0xffffff, amt: 0.95, rb: 1 };
  if (r === 'XX') return { col: 0xffffff, amt: 1.2, rb: 1 };
  return null;
}
const isBig = (r: PackCard['rarity']) => r === 'X' || r === 'XX';

/** ป้ายลอยบนการ์ด (NEW / FOIL) */
function labelTexture(THREE: typeof THREE_NS, text: string, kind: 'new' | 'foil'): THREE_NS.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 96;
  const g = cv.getContext('2d')!;
  const r = 30;
  g.beginPath();
  g.moveTo(r + 6, 8);
  g.arcTo(250, 8, 250, 88, r);
  g.arcTo(250, 88, 6, 88, r);
  g.arcTo(6, 88, 6, 8, r);
  g.arcTo(6, 8, 250, 8, r);
  g.closePath();
  const grad = g.createLinearGradient(0, 0, 256, 0);
  if (kind === 'new') {
    grad.addColorStop(0, '#ff3d6e');
    grad.addColorStop(1, '#ff8a3d');
  } else {
    ['#ff5fa2', '#ffd65f', '#5fffb0', '#5fc8ff', '#b05fff'].forEach((c, i) => grad.addColorStop(i / 4, c));
  }
  g.fillStyle = grad;
  g.fill();
  g.lineWidth = 6;
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.stroke();
  g.font = '900 56px "Segoe UI", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = kind === 'new' ? '#ffffff' : '#1e1b2e';
  g.fillText(text, 128, 52);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** ป้ายหัวแถวหมวด (ชิปสีซ้าย + ข้อความ · ชิดซ้าย) */
function groupLabelTexture(THREE: typeof THREE_NS, text: string, hue: string): { tex: THREE_NS.CanvasTexture; aspect: number } {
  const cv = document.createElement('canvas');
  const g0 = cv.getContext('2d')!;
  const font = '800 40px "Segoe UI", "Leelawadee UI", Tahoma, sans-serif';
  g0.font = font;
  const w = Math.ceil(g0.measureText(text).width) + 70;
  cv.width = w;
  cv.height = 64;
  const g = cv.getContext('2d')!;
  g.fillStyle = 'rgba(0,0,0,0.55)';
  g.beginPath();
  g.roundRect(0, 4, w, 56, 14);
  g.fill();
  g.fillStyle = hue;
  g.beginPath();
  g.roundRect(12, 16, 10, 32, 5);
  g.fill();
  g.font = font;
  g.textBaseline = 'middle';
  g.fillStyle = '#ffffff';
  g.fillText(text, 36, 34);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { tex, aspect: w / 64 };
}

function loadTex(THREE: typeof THREE_NS, urls: (string | undefined)[], onTex: (t: THREE_NS.Texture) => void, bag: THREE_NS.Texture[]) {
  let best = -1;
  urls.forEach((url, i) => {
    if (!url) return;
    new THREE.TextureLoader().load(url, (t) => {
      bag.push(t);
      if (i < best) return;
      best = i;
      t.colorSpace = THREE.NoColorSpace;
      t.anisotropy = 4;
      onTex(t);
    });
  });
}

type Label = { mesh: THREE_NS.Mesh; mat: THREE_NS.MeshBasicMaterial };

type CardObj = {
  data: PackCard;
  group: THREE_NS.Group;
  fu: Record<string, THREE_NS.IUniform>;
  bu: Record<string, THREE_NS.IUniform>;
  glow: { mesh: THREE_NS.Mesh; mat: THREE_NS.MeshBasicMaterial };
  /** ตำแหน่งในพัด */
  home: { x: number; y: number; rz: number; s: number };
  /** ตอนพุ่งออกจากซอง: ลำดับในพัดเหนือปากซอง (x = ช่อง −…+) + สุ่มความสูง + ทิศหมุนตอนร่อนลง */
  apex: { x: number; y: number; spin: number };
  landed: boolean;
  /** จังหวะเริ่มหงาย (ms ของฉาก) · null = ยังคว่ำ */
  flipAt: number | null;
  big: BigT | null;
  /** ฉากหงายใหญ่: ตัดช่วงค้างให้สั้นลง (แตะระหว่างค้าง) */
  holdCut: number | null;
  revealed: boolean;
  revealAt: number;
  tilt: { x: number; y: number };
  labels: Label[];
};

type FxRing = { mesh: THREE_NS.Mesh; u: Record<string, THREE_NS.IUniform>; t0: number; life: number; s0: number; s1: number; op: number; follow?: CardObj };

export function PackOpen3D({ cards, show, cutArt, slideIn, groupLabels, fromLineup, set, cover, color, color2, back, flipAll, collect, onPhase, onReveal, onInspect, onCollected, onFail }: {
  cards: PackCard[];
  show: PackShow;
  /** ภาพในฉากแทรก (cut = ตัดพื้นหลังแล้ว) */
  cutArt?: { url: string; cut: boolean };
  /** ซองถัดไปของชุด: เลื่อนเข้าจากขวา */
  slideIn?: boolean;
  /** ป้ายหัวแถวของแต่ละหมวด (ตาม PackCard.group) */
  groupLabels?: string[];
  /** ต่อจากฉากเรียงซอง (ซองอยู่กลางเวทีแล้ว: ไม่มีท่าเข้า) */
  fromLineup?: boolean;
  set: string;
  /** ภาพการ์ดหน้าซอง */
  cover?: string;
  /** สีซอง (บน / ล่าง) */
  color: string;
  color2: string;
  back: string;
  /** เพิ่มค่า = หงายที่เหลือทั้งหมด */
  flipAll: number;
  /** เพิ่มค่า = เก็บการ์ดเข้าสมุด (หลังหงายครบ) → onCollected */
  collect: number;
  onPhase: (p: PackPhase) => void;
  onReveal: (i: number, c: PackCard) => void;
  onInspect: (c: PackCard) => void;
  onCollected: () => void;
  onFail: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const flipAllRef = useRef(flipAll);
  const flipAllSeen = useRef(flipAll);
  flipAllRef.current = flipAll;
  const collectRef = useRef(collect);
  const collectSeen = useRef(collect);
  collectRef.current = collect;
  const cb = useRef({ onPhase, onReveal, onInspect, onCollected, onFail });
  cb.current = { onPhase, onReveal, onInspect, onCollected, onFail };

  useEffect(() => {
    const el = host.current;
    if (!el) return cb.current.onFail();
    const t0 = performance.now();
    let st: Stage | null = null;
    let dead = false;
    const cleanups: (() => void)[] = [];
    void (async () => {
      let THREE: Awaited<ReturnType<typeof loadThree>>;
      try {
        THREE = await loadThree();
      } catch {
        return cb.current.onFail();
      }
      if (dead) return;
      const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 60);
      let frame: ((t: number, dt: number, W: number, H: number) => void) | null = null;
      let last = 0;
      st = await createStage(
        el,
        (now, s) => {
          if (!frame) return false;
          const t = now - t0;
          frame(t, last ? Math.min(50, t - last) : 16, s.W, s.H);
          last = t;
          return true;
        },
        { camera },
      );
      if (!st) return cb.current.onFail();
      if (dead) {
        st.dispose();
        return;
      }
      const scene = st.scene;
      scene.add(camera);
      const r = rng(Math.floor(Math.random() * 1e9));
      const tex = makeTextures(THREE);
      const bag: THREE_NS.Texture[] = [];
      const col = new THREE.Color(color);
      const col2 = new THREE.Color(color2);
      const best = cards.reduce((m, c) => Math.max(m, RANK[c.rarity]), 0);
      /** ซองลุ้น: จริง (มี X ขึ้นไป) / หลอก 25% (สั่นอย่างเดียว) */
      const tease: 'real' | 'decoy' | null = best >= RANK.X ? 'real' : r() < 0.25 ? 'decoy' : null;
      cleanups.push(() => {
        tex.dispose();
        bag.forEach((t) => t.dispose());
      });
      const tanH = Math.tan(((FOV / 2) * Math.PI) / 180);
      const visH = 2 * CAM_DIST * tanH;

      // ---------------------------------------------------------------- ฉากหลัง (ติดกล้อง)
      /** ระดับที่เผยแล้ว (เริ่ม = ที่เห็นตอนเรียงซอง) */
      let tierNow: PackTier = show.shown;
      const tc = tierColors(TIER_RANK[tierNow]);
      const cloudCol = new THREE.Color(tc.cloud);
      const bgU = { uCol: { value: cloudCol.clone() }, uLineCol: { value: new THREE.Color(tc.line) }, uTime: { value: 0 }, uRb: { value: tierNow === 2 ? 1 : 0 }, uAspect: { value: 1 }, uLines: { value: 0 }, uDim: { value: 0 }, uBurst: { value: 0 } };
      const bg = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: bgU, vertexShader: VERT, fragmentShader: CHAMBER_FRAG, depthWrite: false, depthTest: false }));
      bg.position.z = -20;
      bg.renderOrder = -10;
      camera.add(bg);
      const flashMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
      const flash = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flashMat);
      flash.position.z = -0.2;
      flash.renderOrder = 60;
      camera.add(flash);
      // XX: ฟ้าแตก (ติดกล้อง ใต้การ์ด: depthTest ปิด + ลำดับต่ำกว่าการ์ด)
      const crackU = { uAmt: { value: 0 }, uR: { value: 0 }, uAspect: { value: 1 }, uO: { value: new THREE.Vector2(0.5, 0.6) }, uTime: { value: 0 } };
      const crack = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: crackU, vertexShader: VERT, fragmentShader: CRACK_FRAG, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
      crack.position.z = -15;
      crack.renderOrder = -9;
      crack.visible = best >= RANK.XX;
      camera.add(crack);
      // ฉากหงายใหญ่: แผ่นมืดกั้นระหว่างพัดกับการ์ดที่มากลางจอ
      const shadeMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false });
      const shade = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), shadeMat);
      shade.position.z = 0.32;
      shade.renderOrder = 2;
      scene.add(shade);
      const dust = new Sprites(THREE, tex.soft, 60, true, -6);
      scene.add(dust.mesh);
      let dustAcc = 0;

      // ---------------------------------------------------------------- ซอง
      const logo = logoTexture(THREE, set, cards.length);
      bag.push(logo);
      const pk3 = makePack(THREE, { set, count: cards.length, color, color2, cover, logo, bag });
      const pack = pk3.group;
      scene.add(pack);
      // แท่น: วงเวทบนพื้น + คอร์เหนือซองบอกระดับที่เผยแล้ว + วงผนึกล้อมซองตอนปลด
      const altar = makeAltar(THREE, scene, tex.soft, bag, r);
      const tierCore = makeCore(THREE, scene, altar.coreTex, tex.soft);
      tierCore.order(7);
      const tintTier = (k: PackTier) => tierCore.tint(k === 2 ? 0xff9be0 : CORE_HINT[k], k === 2);
      tintTier(tierNow);
      const seal = makeCircle(THREE, 1);
      seal.mesh.renderOrder = 4;
      scene.add(seal.mesh);
      // คอร์ใบ้ระดับ: พุ่งมาฝังช่องของวงเวท
      const cores = show.bolts.map((tier, i) => {
        const core = makeCore(THREE, scene, altar.coreTex, tex.soft);
        core.tint(CORE_HINT[tier]);
        const slot = SLOTS[i % SLOTS.length]!;
        core.order(slot.z > 0 ? 5 : -2);
        const side = i % 2 ? 1 : -1;
        return { tier, core, slot, from: { x: side * (1.9 + 0.5 * r()), y: 1.25, z: -0.6 }, via: { x: slot.x * 1.4 + side * 0.5, y: 0.95, z: 0.5 }, flying: false, fired: false };
      });
      // เปลือกผลึก + เศษ (ตอนเผยระดับ)
      const shell = makeShell(THREE);
      scene.add(shell.mesh);
      const shards = new Shards(THREE, 130);
      scene.add(shards.mesh);
      // ฉากแทรก (ติดกล้อง ทับทุกอย่าง)
      const cutU = { uArt: { value: null as THREE_NS.Texture | null }, uArtHas: { value: 0 }, uArtAsp: { value: 1 }, uCut: { value: cutArt?.cut ? 1 : 0 }, uAspect: { value: 1 }, uMs: { value: 0 }, uTime: { value: 0 } };
      const cutPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: cutU, vertexShader: VERT, fragmentShader: GEM_CUT_FRAG, transparent: true, depthWrite: false, depthTest: false }));
      cutPlane.position.z = -0.21;
      cutPlane.renderOrder = 55;
      cutPlane.visible = false;
      camera.add(cutPlane);
      if (show.cutin && cutArt)
        loadTex(
          THREE,
          [cutArt.url],
          (x) => {
            const im = x.image as { width: number; height: number };
            cutU.uArt.value = x;
            cutU.uArtHas.value = 1;
            cutU.uArtAsp.value = im.width / Math.max(1, im.height);
          },
          bag,
        );
      const packGlow = makeGlow(THREE, tex.soft, color, 3.2);
      packGlow.mesh.position.z = -0.4;
      scene.add(packGlow.mesh);
      const mouthGlow = makeGlow(THREE, tex.soft, '#fff4d6', 1.6);
      mouthGlow.mesh.scale.set(1, 0.45, 1);
      mouthGlow.mesh.renderOrder = 5;
      scene.add(mouthGlow.mesh);
      // ละอองแสงลอยขึ้นจากเส้นที่ซองกำลังสลาย
      const motes = new Sprites(THREE, tex.soft, 140, true, 6);
      scene.add(motes.mesh);

      // ---------------------------------------------------------------- การ์ด
      const objs: CardObj[] = cards.map((data, i) => {
        const h = hintOf(data.rarity);
        const fu: Record<string, THREE_NS.IUniform> = {
          uTex: { value: null },
          uHas: { value: 0 },
          uOp: { value: 1 },
          uFoil: { value: data.foil === 'rainbow' ? 2 : data.foil === 'white' ? 1 : 0 },
          uTime: { value: 0 },
          uTilt: { value: new THREE.Vector2() },
          uSheen: { value: -2 },
          uSheenCol: { value: new THREE.Color(0xffffff) },
          uGlowCol: { value: new THREE.Color(h?.col ?? 0xffffff) },
          uGlow: { value: 0 },
          uBright: { value: 1 },
        };
        const bu: Record<string, THREE_NS.IUniform> = {
          uTex: { value: null },
          uHas: { value: 0 },
          uOp: { value: 1 },
          uTime: { value: 0 },
          uHintCol: { value: new THREE.Color(h?.col ?? 0xffffff) },
          uHint: { value: 0 },
          uHintRb: { value: h?.rb ?? 0 },
          uCharge: { value: 0 },
        };
        const geo = new THREE.PlaneGeometry(CW, CH);
        const front = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: fu, vertexShader: VERT, fragmentShader: FACE_FRAG, transparent: true, depthWrite: false }));
        const rear = new THREE.Mesh(geo.clone(), new THREE.ShaderMaterial({ uniforms: bu, vertexShader: VERT, fragmentShader: BACK_FRAG, transparent: true, depthWrite: false }));
        rear.rotation.y = Math.PI;
        rear.position.z = -0.001;
        front.userData.idx = i;
        rear.userData.idx = i;
        const group = new THREE.Group();
        group.add(front, rear);
        group.visible = false;
        scene.add(group);
        // ป้ายบนหน้าการ์ด (ลูกของการ์ด: หันหลัง = มองไม่เห็นเอง)
        const labels: Label[] = [];
        const addLabel = (text: string, kind: 'new' | 'foil', x: number) => {
          const t = labelTexture(THREE, text, kind);
          bag.push(t);
          const mat = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0 });
          const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.1), mat);
          mesh.position.set(x, CH / 2 + 0.035, 0.004);
          mesh.scale.setScalar(0.01);
          group.add(mesh);
          labels.push({ mesh, mat });
        };
        if (data.fresh) addLabel('NEW', 'new', CW / 2 - 0.12);
        if (data.foil === 'rainbow') addLabel('FOIL', 'foil', -CW / 2 + 0.12);
        const glow = makeGlow(THREE, tex.soft, h ? `#${new THREE.Color(h.col).getHexString()}` : '#ffffff', 1.6);
        scene.add(glow.mesh);
        loadTex(
          THREE,
          [data.thumb, data.art],
          (t) => {
            fu.uTex!.value = t;
            fu.uHas!.value = 1;
          },
          bag,
        );
        const n = cards.length;
        return {
          data,
          group,
          fu,
          bu,
          glow,
          home: { x: 0, y: 0, rz: 0, s: 1 },
          apex: { x: i - (n - 1) / 2, y: 0.04 * r(), spin: r() < 0.5 ? -1 : 1 },
          landed: false,
          flipAt: null,
          big: data.rarity === 'XX' ? BIG_XX : data.rarity === 'X' ? BIG_X : null,
          holdCut: null,
          revealed: false,
          revealAt: 0,
          tilt: { x: 0, y: 0 },
          labels,
        };
      });
      loadTex(
        THREE,
        [back],
        (t) => {
          for (const o of objs) {
            o.bu.uTex!.value = t;
            o.bu.uHas!.value = 1;
          }
        },
        bag,
      );
      const rainbow = makeRainbow(THREE, tex.soft);
      rainbow.group.position.z = 0.2;
      scene.add(rainbow.group);
      const ring = makeGlow(THREE, tex.soft, '#ffffff', 1);
      ring.mesh.renderOrder = 8;
      scene.add(ring.mesh);
      const sparks = new Sprites(THREE, tex.star, 200, true, 9);
      const stars = new Sprites(THREE, tex.star5, 120, true, 9);
      scene.add(sparks.mesh, stars.mesh);
      // ปีกแสง (XX)
      const wingU = { uAmt: { value: 0 }, uTime: { value: 0 } };
      const wingGeo = new THREE.PlaneGeometry(2.2, 1.9);
      wingGeo.translate(1.1, 0.25, 0);
      const wingMat = new THREE.ShaderMaterial({ uniforms: wingU, vertexShader: VERT, fragmentShader: WING_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      const wingR = new THREE.Mesh(wingGeo, wingMat);
      const wingL = new THREE.Mesh(wingGeo, wingMat);
      wingR.renderOrder = 3;
      wingL.renderOrder = 3;
      wingR.visible = wingL.visible = false;
      scene.add(wingR, wingL);
      // วงแหวน (R / M)
      const fxRings: FxRing[] = [];
      const addRing = (o: CardObj, colr: number, dash: boolean, life: number, s0: number, s1: number, op: number, w: number) => {
        const u: Record<string, THREE_NS.IUniform> = { uCol: { value: new THREE.Color(colr) }, uOp: { value: 0 }, uDash: { value: dash ? 1 : 0 }, uW: { value: w }, uTime: { value: 0 } };
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: RING_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        mesh.renderOrder = 1;
        scene.add(mesh);
        fxRings.push({ mesh, u, t0: now, life, s0, s1, op, follow: o });
      };

      // ---------------------------------------------------------------- ธีม Cut-in ตามสี (ฉากหงาย X ขึ้นไป)
      let themeLive: { run: ThemeRun; added: THREE_NS.Object3D[]; obj: CardObj } | null = null;
      const startTheme = (o: CardObj) => {
        const th = o.data.theme ? THEMES_3D[o.data.theme] : undefined;
        if (!th || !o.big) return;
        stopTheme();
        const before = new Set<THREE_NS.Object3D>([...scene.children, ...camera.children]);
        const T = o.big;
        const run = th.build({
          THREE,
          scene,
          camera,
          tex,
          r,
          dur: T.total,
          S: T.inn + T.flip * 0.5,
          special: o.data.rarity === 'XX',
          n: (full) => Math.max(1, Math.round(full * 0.8)),
          frame: () => ({ hw: (CW / 2) * bigScale(o), hh: 0.5 * bigScale(o), cy: o.group.position.y }),
        });
        const added = [...scene.children, ...camera.children].filter((c) => !before.has(c));
        themeLive = { run, added, obj: o };
      };
      const stopTheme = () => {
        if (!themeLive) return;
        themeLive.run.dispose();
        for (const c of themeLive.added) {
          c.parent?.remove(c);
          c.traverse((x) => {
            const m = x as THREE_NS.Mesh;
            m.geometry?.dispose();
            const mat = m.material as THREE_NS.Material | THREE_NS.Material[] | undefined;
            (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((mm) => mm.dispose());
          });
        }
        themeLive = null;
      };
      cleanups.push(stopTheme);

      // ---------------------------------------------------------------- ตำแหน่งพัด (ตามสัดส่วนจอ)
      let aspect = 1;
      // แถว: ตามหมวด (group) · ไม่มีหมวด = เกิน 6 ใบแบ่ง 2 แถว
      const grouped = cards.some((c) => c.group != null);
      const rowOf: number[] = [];
      const posInRow: number[] = [];
      const rowSize: number[] = [];
      /** มีหมวด = แถวเดียว แต่ละหมวดคั่นด้วยช่องว่าง GROUP_GAP ช่อง (เจ้าของโปรเจกต์ 2026-12-19: เรียงต่อกันไม่ขึ้นบรรทัดใหม่) */
      const GROUP_GAP = 0.5;
      const groupCount = grouped ? Math.max(...cards.map((c) => c.group ?? 0)) + 1 : 0;
      if (grouped) {
        let slot = 0;
        let prev = cards[0]?.group ?? 0;
        cards.forEach((c, i) => {
          if ((c.group ?? 0) !== prev) slot += GROUP_GAP;
          prev = c.group ?? 0;
          rowOf[i] = 0;
          posInRow[i] = slot++;
        });
        rowSize[0] = slot;
      } else {
        const autoRows = cards.length > 6 ? 2 : 1;
        const autoPer = Math.ceil(cards.length / autoRows);
        cards.forEach((_, i) => {
          const row = autoRows === 1 ? 0 : Math.floor(i / autoPer);
          rowOf[i] = row;
          posInRow[i] = rowSize[row] ?? 0;
          rowSize[row] = (rowSize[row] ?? 0) + 1;
        });
      }
      const rowCount = Math.max(1, rowSize.length);
      const rowMax = Math.max(1, ...rowSize.map((v) => v ?? 0));
      /** ระยะเพิ่มระหว่างแถวสำหรับป้ายหัวแถว */
      const LABEL_GAP = grouped ? 0.16 : 0;
      const rowY: number[] = [];
      let rowScale = 1;
      const layout = () => {
        const visW = visH * aspect;
        const gap = 1.12;
        const s = Math.min(rowCount === 1 ? 1.08 : 0.78, (visW * 0.9) / (rowMax * CW * gap), (visH * 0.8 - LABEL_GAP * rowCount) / (rowCount * CH * 1.06));
        rowScale = s;
        const pitch = CH * s * 1.06 + LABEL_GAP;
        for (let row = 0; row < rowCount; row++) rowY[row] = (rowCount === 1 ? -0.02 : ((rowCount - 1) / 2 - row) * pitch) - LABEL_GAP * 0.35;
        objs.forEach((o, i) => {
          const row = rowOf[i]!;
          const k = posInRow[i]! - ((rowSize[row] ?? 1) - 1) / 2;
          o.home = { x: k * CW * s * gap, y: rowY[row]!, rz: 0, s };
        });
        // ป้ายหัวหมวด: เหนือการ์ดใบแรกของหมวด ชิดขอบซ้าย (ย่อตามขนาดการ์ด)
        groupLabelMeshes.forEach((gl) => {
          if (!gl) return;
          const o = objs[gl.first]!;
          const left = o.home.x - (CW * s) / 2;
          const h = Math.min(0.085, 0.11 * s);
          gl.mesh.scale.set(h * gl.aspect, h, 1);
          gl.mesh.position.set(left + (h * gl.aspect) / 2, o.home.y + (CH * s) / 2 + h * 1.05, 0.02);
        });
      };
      // ป้ายหัวแถว
      const groupLabelMeshes: { mesh: THREE_NS.Mesh; mat: THREE_NS.MeshBasicMaterial; aspect: number; first: number }[] = [];
      if (grouped && groupLabels) {
        for (let g = 0; g < groupCount; g++) {
          const text = groupLabels[g];
          const first = cards.findIndex((c) => (c.group ?? 0) === g);
          if (!text || first < 0) continue;
          const { tex: gt, aspect: ga } = groupLabelTexture(THREE, text, g === 0 ? color : '#c4b5fd');
          bag.push(gt);
          const mat = new THREE.MeshBasicMaterial({ map: gt, transparent: true, depthWrite: false, opacity: 0 });
          const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
          mesh.renderOrder = 1;
          scene.add(mesh);
          groupLabelMeshes[g] = { mesh, mat, aspect: ga, first };
        }
      }
      /** ขนาดการ์ดตอนหงายใหญ่ (ไม่ขึ้นกับขนาดในแถว: แถวเดียว 8 ใบ = การ์ดในแถวเล็ก) */
      const bigScale = (_o: CardObj) => Math.min(1.02, (visH * aspect * 0.5) / CW);

      // ---------------------------------------------------------------- อินพุต
      // ---------------------------------------------------------------- บทลุ้น: ลำดับเวลา (ms นับจากเฟรมแรก)
      const SQ0 = fromLineup ? 120 : 620;
      let sqEnd = SQ0 + (show.bolts.length ? (show.bolts.length - 1) * CORE_GAP + CORE_FLY + 280 : 0);
      const ups = show.upgrades.map((to) => {
        const at = sqEnd;
        sqEnd += UP_MS;
        return { to, at, done: false, grown: false };
      });
      const cutAt = show.cutin ? sqEnd : -1;
      let cutSfx = false;
      if (show.cutin) sqEnd += GEM_CUT_MS;
      const hasShow = !!(show.bolts.length || show.upgrades.length || show.cutin);
      /** เวลาของบทลุ้นที่เริ่ม (เฟรมแรก) · ข้าม = เลื่อนไปจุดจบ */
      let sq0 = -1;
      let sqSkip = 0;
      const toTier = (k: PackTier) => {
        tierNow = k;
        const c = tierColors(TIER_RANK[k]);
        cloudCol.set(c.cloud);
        bgU.uLineCol.value.set(c.line);
        tintTier(k);
      };
      const skipShow = () => {
        if (sq0 < 0) return;
        sqSkip = Math.max(sqSkip, sqEnd - (now - sq0));
        cores.forEach((b) => (b.fired = true));
        ups.forEach((u) => (u.done = true));
        cutSfx = true;
        toTier(show.tier);
      };
      let packFrom = 0;
      let phase: PackPhase = hasShow ? 'show' : 'pack';
      const setPhase = (p: PackPhase) => {
        if (phase === p) return;
        phase = p;
        cb.current.onPhase(p);
      };
      let tear = 0;
      let tearShown = 0;
      let tearAuto: number | null = null;
      /** จังหวะแสงพุ่ง (ฉีกจนสุด + PAUSE_MS) · -1 = ยังไม่ฉีกครบ */
      let openAt = -1;
      let drag: { x: number; y: number; moved: boolean } | null = null;
      const ptr = { x: 0, y: 0, in: false };
      let now = 0;
      const ray = new THREE.Raycaster();
      const pickables = () => objs.flatMap((o) => (o.group.visible ? (o.group.children.slice(0, 2) as THREE_NS.Object3D[]) : []));
      const ndc = (e: PointerEvent) => {
        const b = el.getBoundingClientRect();
        return new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
      };
      const hitAt = (v: THREE_NS.Vector2): number | null => {
        ray.setFromCamera(v, camera);
        const h = ray.intersectObjects(pickables(), false)[0];
        return h ? (h.object.userData.idx as number) : null;
      };
      const hit = (e: PointerEvent): number | null => hitAt(ndc(e));
      /** จุดบนระนาบหน้าพัด (ประกายตามรอยรูด) */
      const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.15);
      const worldAt = (v: THREE_NS.Vector2) => {
        ray.setFromCamera(v, camera);
        return ray.ray.intersectPlane(plane, new THREE.Vector3());
      };
      /** ฉากหงายใหญ่ที่กำลังเล่น (ห้ามหงายใบอื่นซ้อน) */
      const bigBusy = () => objs.find((o) => o.big && o.flipAt != null && now - o.flipAt < bigEnd(o) - o.big.back);
      const bigEnd = (o: CardObj) => {
        const T = o.big!;
        const hold = o.holdCut != null ? Math.max(0, o.holdCut - T.inn - T.flip) : T.hold;
        return T.inn + T.flip + hold + T.back;
      };
      const flip = (o: CardObj) => {
        if (o.flipAt != null || bigBusy()) return false;
        o.flipAt = now;
        sfx(o.big ? 'whoosh' : 'draw');
        if (o.big) startTheme(o);
        return true;
      };
      /** คิวหงายจากการรูด (ฉากใหญ่ X ขึ้นไปเล่นทีละใบ · ใบอื่นที่รูดผ่านระหว่างนั้นรอต่อคิว) */
      const swipeQueue: CardObj[] = [];
      const flipOrQueue = (o: CardObj) => {
        if (o.flipAt != null || swipeQueue.includes(o)) return;
        if (swipeQueue.length || bigBusy()) swipeQueue.push(o);
        else flip(o);
      };
      let swipe: { x: number; y: number; moved: boolean; last: THREE_NS.Vector2; tapRevealed: number | null } | null = null;
      const packWidthPx = () => (PW / (visH * aspect)) * el.clientWidth;
      const down = (e: PointerEvent) => {
        ptr.in = true;
        if (phase === 'show') return skipShow();
        if (phase === 'pack' && tearAuto == null && openAt < 0) {
          drag = { x: e.clientX, y: e.clientY, moved: false };
          el.setPointerCapture(e.pointerId);
          return;
        }
        if (phase !== 'fan' && phase !== 'done') return;
        const big = bigBusy();
        if (big) {
          // แตะระหว่างค้าง = ข้ามไปช่วงกลับที่
          const into = now - big.flipAt!;
          if (into > big.big!.inn + big.big!.flip + 200 && big.holdCut == null) big.holdCut = into;
          return;
        }
        const v = ndc(e);
        const i = hitAt(v);
        const o = i != null ? objs[i]! : null;
        // แตะ = หงายทันที · ใบที่หงายแล้ว = ดูรายละเอียดตอนปล่อย (ถ้าไม่ได้รูด)
        swipe = { x: e.clientX, y: e.clientY, moved: false, last: v, tapRevealed: o?.revealed ? i : null };
        el.setPointerCapture(e.pointerId);
        if (o && o.flipAt == null) flipOrQueue(o);
      };
      const move = (e: PointerEvent) => {
        const v = ndc(e);
        ptr.x = v.x;
        ptr.y = v.y;
        ptr.in = true;
        if (drag && phase === 'pack') {
          const dx = e.clientX - drag.x;
          const dy = e.clientY - drag.y;
          if (Math.abs(dx) > 6 || Math.abs(dy) > 6) drag.moved = true;
          // ลากทิศไหนก็ได้ = วงผนึกหมุนตามระยะ
          tear = Math.max(tear, Math.min(1, Math.hypot(dx, dy) / (packWidthPx() * 0.6)));
          if (tear >= 1) finishTear();
        } else if (phase === 'fan' || phase === 'done') {
          if (swipe) {
            if (Math.hypot(e.clientX - swipe.x, e.clientY - swipe.y) > 8) swipe.moved = true;
            // รูด: ไล่ตรวจตามเส้นจากจุดก่อนหน้า (เมาส์/นิ้วเร็วไม่ข้ามการ์ด)
            const steps = Math.max(1, Math.ceil(v.distanceTo(swipe.last) / 0.02));
            for (let k = 1; k <= steps; k++) {
              const p = swipe.last.clone().lerp(v, k / steps);
              const j = hitAt(p);
              if (j != null && objs[j]!.flipAt == null) flipOrQueue(objs[j]!);
            }
            if (swipe.moved) {
              const w = worldAt(v);
              if (w) for (let k = 0; k < 2; k++) sparks.add({ x: w.x + (r() - 0.5) * 0.04, y: w.y + (r() - 0.5) * 0.04, z: w.z, vx: (r() - 0.5) * 0.3, vy: (r() - 0.5) * 0.3 + 0.1, life: 380 + 200 * r(), s0: 0.04, s1: 0.005, drag: 2, ramp: k ? WHITE : GOLD });
            }
            swipe.last = v;
          }
          const i = hit(e);
          el.style.cursor = i != null ? 'pointer' : '';
        } else if (phase === 'pack') el.style.cursor = 'grab';
      };
      const up = () => {
        if (swipe) {
          const sw = swipe;
          swipe = null;
          if (!sw.moved && sw.tapRevealed != null) cb.current.onInspect(objs[sw.tapRevealed]!.data);
          return;
        }
        if (!drag) return;
        const d = drag;
        drag = null;
        if (phase !== 'pack') return;
        if (!d.moved || tear > 0.35) tearAuto = now;
        else tear = 0;
      };
      const leave = () => (ptr.in = false);
      const finishTear = () => {
        if (openAt >= 0) return;
        tear = 1;
        tearAuto = null;
        drag = null;
        openAt = now + PAUSE_MS;
        altar.pulse(now);
        // ช่วงอัดพลังมีเสียง sealTurn อยู่แล้ว · sealBreak ดังตั้งแต่ต้นไฟล์ = เล่นตรงจังหวะซองแตก
        if (hasSfxFile('sealBreak')) sfx('sealBreak', PAUSE_MS);
        else {
          sfx('whoosh');
          sfx('flash', PAUSE_MS);
        }
        sfx('cardsRise', PAUSE_MS + LAND0);
        setPhase('opening');
        if (best >= RANK.M) sfx('destinyDraw', PAUSE_MS);
      };
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', leave);
      cleanups.push(() => {
        el.removeEventListener('pointerdown', down);
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', up);
        el.removeEventListener('pointercancel', up);
        el.removeEventListener('pointerleave', leave);
      });

      /** ประกายระเบิดรอบจุด */
      const burst = (x: number, y: number, z: number, n: number, ramp: (i: number) => Ramp, speed: number, size: number) => {
        for (let i = 0; i < n; i++) {
          const th = r() * Math.PI * 2;
          const sp = speed * (0.4 + 0.6 * r());
          sparks.add({ x, y, z, vx: Math.cos(th) * sp, vy: Math.sin(th) * sp, vz: (r() - 0.3) * sp * 0.5, life: 500 + 500 * r(), s0: size, s1: size * 0.2, drag: 2.2, stretch: 0.25, ramp: ramp(i) });
        }
      };

      /** ลำดับของ "หงายทั้งหมด": ระดับ → ฟอย */
      const flipOrder = (o: CardObj) => Math.max(0, RANK[o.data.rarity] - RANK.U) * 3 + (o.data.foil === 'rainbow' ? 2 : o.data.foil ? 1 : 0);
      let glintFrom = -1;
      let sealTurned = false;
      let shake = 0;
      let flipQueueAt = 0;
      let doneAt = -1;
      let bestIdx = -1;
      let collectAt = -1;
      let collectedSent = false;
      let openBurstDone = false;
      const tmpCol = new THREE.Color();
      const camNormal = new THREE.Vector3();
      const camOrbit = new THREE.Vector3();
      const look = new THREE.Vector3();
      frame = (t, dt, W, H) => {
        now = t;
        if (W > 0 && H > 0 && Math.abs(camera.aspect - W / H) > 1e-4) {
          camera.aspect = W / H;
          aspect = camera.aspect;
          camera.updateProjectionMatrix();
          const fh = 0.2 * tanH * 2.2;
          flash.scale.set(fh * camera.aspect, fh, 1);
          const uh = 0.21 * tanH * 2.02;
          cutPlane.scale.set(uh * camera.aspect, uh, 1);
          cutU.uAspect.value = camera.aspect;
          const bh = 20 * tanH * 2.1;
          bg.scale.set(bh * camera.aspect, bh, 1);
          const ch = 15 * tanH * 2.1;
          crack.scale.set(ch * camera.aspect, ch, 1);
          bgU.uAspect.value = camera.aspect;
          crackU.uAspect.value = camera.aspect;
          layout();
        }
        bgU.uTime.value = t;

        // ฝุ่นแสงลอยช้า ๆ
        dustAcc += (dt / 1000) * 6;
        while (dustAcc >= 1) {
          dustAcc--;
          const vh = 2 * 4 * tanH;
          dust.add({ x: (r() * 2 - 1) * vh * aspect * 0.5, y: -vh * 0.55, z: -1 - r() * 1.5, vy: 0.08 + 0.12 * r(), vx: (r() - 0.5) * 0.04, life: 6000 + 3000 * r(), s0: 0.02 + 0.03 * r(), s1: 0.01, ramp: solidRamp(col.r * 0.6 + 0.4, col.g * 0.6 + 0.4, col.b * 0.6 + 0.4), wob: 0.3 });
        }

        // ------------------------------------------------------------ บทลุ้นก่อนเปิด
        if (sq0 < 0) sq0 = t;
        const sq = t - sq0 + sqSkip;
        let white = 0;
        let pop = 1;
        let upFlash = 0;
        let charged = 0;
        cores.forEach((b, i) => {
          const k = span(sq, SQ0 + i * CORE_GAP, SQ0 + i * CORE_GAP + CORE_FLY);
          const e = k * k * (1.6 - 0.6 * k);
          const q = 1 - e;
          const x = q * q * b.from.x + 2 * q * e * b.via.x + e * e * b.slot.x;
          const y = q * q * b.from.y + 2 * q * e * b.via.y + e * e * b.slot.y;
          const z = q * q * b.from.z + 2 * q * e * b.via.z + e * e * b.slot.z;
          // ฝังแล้ว = ค้างในช่อง · ซองแตก = ดับไปกับวงเวท
          const fade = openAt >= 0 && t > openAt ? 1 - span(t, openAt, openAt + 350) : 1;
          const land = k >= 1 ? Math.exp(-(sq - SQ0 - i * CORE_GAP - CORE_FLY) / 160) : 0;
          b.core.set(x, y + (k >= 1 ? 0.012 * Math.sin(t * 0.003 + i * 2) : 0), z, 0.13 + 0.05 * (1 - e) + 0.07 * land, (k > 0 ? 1 : 0) * fade, t);
          if (k > 0 && k < 1 && r() < dt / 14) {
            tmpCol.set(CORE_HINT[b.tier]);
            motes.add({ x, y, z: z - 0.01, vx: (r() - 0.5) * 0.2, vy: (r() - 0.5) * 0.2, life: 380, s0: 0.09, s1: 0.01, ramp: solidRamp(tmpCol.r, tmpCol.g, tmpCol.b) });
          }
          if (k > 0 && !b.flying) {
            b.flying = true;
            if (!b.fired) sfx('coreFly');
          }
          if (k >= 1) charged++;
          if (k >= 1 && !b.fired) {
            b.fired = true;
            sfx(b.tier === 2 ? 'coreSetSoul' : b.tier === 1 ? 'coreSetGold' : 'coreSet');
            altar.pulse(t);
            tmpCol.set(CORE_HINT[b.tier]);
            for (let j = 0; j < 18; j++) {
              const th = Math.PI * 2 * r();
              const sp = 0.5 + 0.9 * r();
              sparks.add({ x: b.slot.x, y: b.slot.y, z: b.slot.z, vx: Math.cos(th) * sp, vy: 0.4 + 1.3 * r(), vz: Math.sin(th) * sp * 0.6, gy: -2.2, life: 420 + 380 * r(), s0: 0.045, s1: 0.01, drag: 1, ramp: j % 4 ? solidRamp(tmpCol.r, tmpCol.g, tmpCol.b) : WHITE });
            }
            if (b.tier === 2) shake = Math.max(shake, 0.4);
          }
        });
        shell.mesh.visible = false;
        let shellShake = 0;
        for (const u of ups) {
          const a = sq - u.at;
          if (a < 0 || a >= UP_MS || phase !== 'show') continue;
          if (a < UP_CHARGE) {
            // เปลือกผลึกก่อตัวจากล่างขึ้นบน → ร้าวเรืองสีจริง สั่นถี่ขึ้น
            const cr = easeIn(span(a, SHELL_GROW + 60, UP_CHARGE));
            shell.mesh.visible = true;
            if (!u.grown) {
              u.grown = true;
              sfx('crystalGrow');
            }
            shell.u.uGrow.value = easeInOut(span(a, 0, SHELL_GROW));
            shell.u.uCrack.value = cr;
            shell.u.uCol.value.set(u.to === 2 ? 0xff6fd0 : CORE_HINT[1]);
            shell.u.uRb.value = u.to === 2 ? 1 : 0;
            shell.u.uTime.value = t;
            shellShake = cr;
          } else {
            const b = a - UP_CHARGE;
            white = 0.7 * Math.exp(-b / 120);
            pop = 1 + 0.14 * Math.exp(-b / 110);
            upFlash = 0.4 * Math.exp(-b / 120);
            if (!u.done) {
              u.done = true;
              toTier(u.to);
              sfx('crystalBreak');
              altar.pulse(t);
              shake = Math.max(shake, 0.6);
              const ice = [new THREE.Color(0xbfe2ff), new THREE.Color(0x7fb2f0), new THREE.Color(0xffffff)];
              shards.burst(0, pack.position.y, 0.08, PW * 1.15, PH * 1.1, u.to === 2 ? 64 : 48, r, (j) => (j % 4 === 3 ? (u.to === 2 ? new THREE.Color().setHSL(r(), 0.9, 0.7) : new THREE.Color(0xffd76a)) : ice[j % 3]!));
              burst(0, 0, 0.1, u.to === 2 ? 40 : 26, (j) => (u.to === 2 ? RAINBOW_RAMP(j / 12) : j % 3 ? GOLD : WHITE), 2.2, 0.045);
            }
          }
        }
        const cms = cutAt >= 0 && phase === 'show' ? sq - cutAt : -1;
        cutPlane.visible = cms >= 0 && cms < GEM_CUT_MS;
        if (cutPlane.visible) {
          cutU.uMs.value = cms;
          cutU.uTime.value = t;
          if (!cutSfx) {
            cutSfx = true;
            if (hasSfxFile('gemMosaic')) sfx('gemMosaic');
            else {
              sfx('swish', 120);
              sfx('destinyDraw', 320);
            }
          }
        }
        if (phase === 'show' && sq >= sqEnd) {
          packFrom = t;
          setPhase('pack');
        }
        // ห้อง / วงเวท เปลี่ยนตามระดับที่เผย
        bgU.uCol.value.lerp(cloudCol, Math.min(1, dt / 160));
        bgU.uRb.value = tierNow === 2 ? 1 : 0;
        tmpCol.set(tierNow === 2 ? 0xff9be0 : CORE_HINT[tierNow]);
        (altar.u.uCol.value as THREE_NS.Color).lerp(tmpCol, Math.min(1, dt / 140));
        altar.u.uRb.value = tierNow === 2 ? 1 : 0;
        const chargeTo = 0.12 + 0.2 * charged + 0.4 * tear;

        // ------------------------------------------------------------ ซอง
        const tiltX = ptr.in ? ptr.x : Math.sin(t * 0.0007) * 0.4;
        const tiltY = ptr.in ? ptr.y : Math.cos(t * 0.0009) * 0.3;
        if (phase === 'pack' && tearAuto != null) {
          tear = Math.min(1, tear + dt / 380);
          if (tear >= 1) finishTear();
        }
        const pausing = openAt >= 0 && t < openAt;
        const ot = openAt >= 0 && !pausing ? t - openAt : -1;
        // ยืนบนเวที (ต่อจากฉากเรียงซอง = อยู่แล้ว · เปิดเดี่ยว = ค่อย ๆ ปรากฏ) · เปิดแล้ว = จมลงเล็กน้อยแล้วจาง
        const intro = fromLineup ? 1 : easeOut(span(t, 0, 600));
        pack.position.set(slideIn ? (1 - easeOut(span(t, 0, 520))) * visH * aspect * 0.7 : 0, 0.03 + 0.012 * Math.sin(t * 0.0016), 0);
        pack.scale.setScalar(PACK_S * (slideIn ? 1 : 0.92 + 0.08 * intro) * pop);
        if (shellShake > 0) pack.position.x += 0.016 * shellShake * Math.sin(t * 0.11);
        shell.mesh.position.copy(pack.position).setZ(0.03);
        shell.mesh.rotation.copy(pack.rotation);
        shell.mesh.scale.setScalar(PACK_S);
        pack.rotation.set(-tiltY * 0.08, tiltX * 0.22, 0);
        // ลุ้น: สั่นเป็นพัก ๆ (จริง = ทุกรอบ + แสงรุ้งลอด · หลอก = รอบเว้นรอบ ไม่มีแสง)
        let leak = 0;
        const pt = t - packFrom - (hasShow ? 350 : 900);
        if (phase === 'pack' && tease && pt > 0) {
          const cyc = Math.floor(pt / 1900);
          const cp = pt % 1900;
          const on = tease === 'real' || cyc % 2 === 1;
          const env = on && cp < 360 ? Math.sin((Math.PI * cp) / 360) : 0;
          const amp = tease === 'real' ? 1 : 0.7;
          pack.rotation.z += 0.07 * env * amp * Math.sin(t * 0.09);
          pack.position.x += 0.018 * env * amp * Math.sin(t * 0.07);
          if (tease === 'real') leak = (0.25 + 0.75 * env) * (best >= RANK.XX ? 1.3 : 1);
        }
        // ลากฉีก = ซองสั่นเล็กน้อย · ฉีกครบ = สั่นแรง (อัดพลังก่อนพุ่ง)
        if (phase === 'pack' && tear > 0) pack.position.x += 0.006 * Math.sin(t * 0.08) * tear;
        if (pausing) {
          const k = span(t, openAt - PAUSE_MS, openAt);
          pack.position.x += 0.014 * k * Math.sin(t * 0.13);
          pack.position.y += 0.01 * k * Math.sin(t * 0.17);
          if (tease === 'real') leak = 1.2 + k;
        }
        const packOp = ot < 480 ? 1 : 0;
        pack.visible = packOp > 0;
        for (const u of pk3.parts) {
          u.uTime.value = t;
          u.uTilt.value.set(tiltX * 0.5 + pack.rotation.y, tiltY * 0.5);
          u.uWhite.value = white;
          u.uTier.value = tierNow;
          u.uDis.value = tear;
          u.uBreak.value = ot < 0 ? 0 : span(ot, 0, 440);
          u.uOp.value = (ot < 0 ? 1 : packOp) * intro;
          u.uLeak.value = leak * (ot < 0 ? 1 : 0);
        }
        if (tear > 0 && !sealTurned) {
          sealTurned = true;
          sfx('sealTurn');
        }
        const pk = pausing ? span(t, openAt - PAUSE_MS, openAt) : 0;
        // วงผนึกล้อมซอง: หมุนตามการลาก → ล็อกเข้าที่ → ขยายแตกออก
        const sealK = ot < 0 ? easeOut(Math.min(1, tear * 1.4)) : 1;
        seal.mesh.visible = tear > 0 && ot < 420;
        seal.mesh.position.set(pack.position.x, pack.position.y, 0.1);
        seal.mesh.scale.setScalar(0.62 + 0.26 * sealK + (ot < 0 ? 0 : 2.2 * easeOut(span(ot, 0, 420))));
        seal.u.uTime.value = t;
        seal.u.uCol.value.copy(tmpCol);
        seal.u.uRb.value = tierNow === 2 ? 1 : 0;
        seal.u.uLock.value = tear + 0.5 * easeInOut(pk);
        seal.u.uCharge.value = 0.2 * tear + 0.8 * pk;
        seal.u.uAmt.value = (0.15 + 0.85 * sealK) * (ot < 0 ? 1 : 1 - span(ot, 60, 420));
        altar.u.uLock.value = tear + 0.5 * easeInOut(pk);
        altar.u.uCharge.value += (chargeTo - (altar.u.uCharge.value as number)) * Math.min(1, dt / 90);
        altar.u.uAmt.value = (ot < 0 ? 1 : 1 - 0.55 * span(ot, 900, 1500)) * intro;
        altar.ambient(ot < 0 ? 1 : 1 - 0.6 * span(ot, 900, 1500));
        altar.update(t);
        // คอร์เหนือซอง = กุญแจ: ปลดผนึกแล้วพุ่งเข้ากลางซอง
        {
          const dive = easeIn(pk);
          const y0 = pack.position.y + CORE_ABOVE * pack.scale.y + 0.012 * Math.sin(t * 0.003);
          const inShell = shell.mesh.visible ? 1 - 0.75 * span(shell.u.uGrow.value, 0.5, 1) : 1;
          tierCore.set(pack.position.x, y0 + (pack.position.y - y0) * dive, 0.12, 0.15 * (1 + 0.8 * dive) * (1 + (pop - 1) * 3), intro * inShell * (ot < 0 ? 1 : 0), t);
        }
        // ละอองจากรอยผนึก / ตอนซองแตก
        if ((tear > 0 && ot < 0) || (ot >= 0 && ot < 380)) {
          const many = ot >= 0 ? 5 : 1;
          for (let k = 0; k < many; k++) {
            const th = r() * Math.PI * 2;
            const rr = ot >= 0 ? 0.1 + 0.5 * r() : 0.3 + 0.4 * r();
            motes.add({ x: pack.position.x + Math.cos(th) * rr * 0.8, y: pack.position.y + Math.sin(th) * rr * 1.2, z: 0.1, vx: Math.cos(th + 1.2) * 0.5 * (ot >= 0 ? 2 : 0.6), vy: Math.sin(th + 1.2) * 0.5 * (ot >= 0 ? 2 : 0.6) + 0.2, life: 500 + 400 * r(), s0: 0.04 + 0.04 * r(), s1: 0.005, drag: 1, ramp: k % 2 ? WHITE : solidRamp(bgU.uLineCol.value.r, bgU.uLineCol.value.g, bgU.uLineCol.value.b) });
          }
        }
        packGlow.mesh.position.copy(pack.position).setZ(-0.4);
        packGlow.mat.opacity = (0.3 * intro + 0.35 * tear) * (ot < 0 ? 1 : 1 - span(ot, 0, 500)) + leak * 0.12;
        // แสงกลางซอง: อัดแน่นช่วงหยุด → ระเบิดตอนซองแตก
        mouthGlow.mesh.position.set(pack.position.x, pack.position.y, 0.11);
        mouthGlow.mat.opacity = ot < 0 ? 0.2 * tear + 0.95 * pk : 0.95 * Math.exp(-ot / 200);
        mouthGlow.mesh.scale.setScalar(ot < 0 ? 0.4 + 0.4 * pk : 0.8 + 0.8 * span(ot, 0, 300));
        bgU.uBurst.value = ot < 0 ? 0.15 * tear + 0.25 * pk : (best >= RANK.X ? 1.1 : 0.8) * Math.exp(-ot / 450);
        flashMat.opacity = Math.max(upFlash, ot >= 0 ? (best >= RANK.XX ? 0.7 : 0.42) * Math.exp(-ot / 120) : 0);
        if (ot >= 0 && !openBurstDone) {
          openBurstDone = true;
          burst(0, pack.position.y, 0.1, best >= RANK.X ? 60 : 40, (i) => (best >= RANK.X ? RAINBOW_RAMP(i / 12) : i % 3 ? GOLD : WHITE), 2.4, 0.05);
          if (best >= RANK.X) shake = best >= RANK.XX ? 1.3 : 0.7;
        }
        // กระแสพลังหมุนวน: ขึ้นตามการปลดผนึก → เต็มช่วงซองแตก → จางเมื่อการ์ดลงแถว
        const linesTarget = ot < 0 ? Math.min(1, tear * 0.55 + (pausing ? 0.6 : 0)) : 1 - span(ot, 650, 1250);
        bgU.uLines.value += (linesTarget - bgU.uLines.value) * Math.min(1, dt / 90);
        // X ขึ้นไป: ฉากหลังเปลี่ยนสีวนแล้วกลับสีชุด
        if (best >= RANK.X && ot >= 0) {
          const k = span(ot, 0, 200) * (1 - span(ot, 1700, 2400));
          tmpCol.setHSL((t * 0.00045) % 1, 0.85, 0.55);
          bgU.uCol.value.copy(cloudCol).lerp(tmpCol, k);
        }
        // XX: ฟ้าแตก
        if (crack.visible) {
          const v = new THREE.Vector3(0, pack.position.y, 0).project(camera);
          crackU.uO.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5);
          crackU.uTime.value = t;
          crackU.uAmt.value = ot < 0 ? 0 : span(ot, 0, 80) * (1 - span(ot, 800, 1600));
          crackU.uR.value = ot < 0 ? 0 : 2.4 * easeOut(span(ot, 0, 650));
        }

        // ------------------------------------------------------------ การ์ด
        let dim = 0;
        let shadeOp = 0;
        let rainAmt = 0;
        let ringK = -1;
        let wing: { x: number; y: number; z: number; s: number; amt: number } | null = null;
        let orbit: { k: number; a: number; x: number; y: number; z: number } | null = null;
        const n = objs.length;
        // collect (หลังหงายครบ)
        if (collectRef.current !== collectSeen.current) {
          collectSeen.current = collectRef.current;
          if (collectAt < 0) {
            collectAt = t;
            setPhase('collect');
            sfx('packCollect');
          }
        }
        // คิวจากการรูด: ทีละใบ (X ขึ้นไปรอฉากใหญ่จบ)
        if (swipeQueue.length && t >= flipQueueAt && !bigBusy()) {
          const next = swipeQueue.shift()!;
          if (next.flipAt == null) {
            flip(next);
            flipQueueAt = t + (next.big ? 0 : 90);
          }
        }
        // หงายทั้งหมด: ทีละใบ (X ขึ้นไปรอฉากใหญ่จบ)
        if (flipAllRef.current !== flipAllSeen.current && (phase === 'fan' || phase === 'done')) {
          if (t >= flipQueueAt && !bigBusy()) {
            // ใบธรรมดาก่อน เก็บใบเรืองแสงไว้ท้าย (ต่ำ → สูง · เท่ากัน = ซ้ายไปขวา)
            const next = objs.filter((o) => o.flipAt == null).sort((a, b) => flipOrder(a) - flipOrder(b))[0];
            if (next) {
              flip(next);
              flipQueueAt = t + (next.big ? 0 : 170);
            } else flipAllSeen.current = flipAllRef.current;
          }
        }
        objs.forEach((o, i) => {
          const g = o.group;
          // พุ่งขึ้นจากกลางวงเวท โค้งขึ้นแล้วลงแถวทีละใบ (ตั้งตรงตลอด ไม่หมุน)
          const L = LAND0 + i * LAND_GAP;
          const u2 = ot < 0 ? 0 : easeInOut(span(ot, L, L + LAND_MS));
          const flying = ot >= L && u2 < 1;
          g.visible = ot >= L;
          const q2 = 1 - u2;
          let x = 2 * q2 * u2 * (o.home.x * 0.3) + u2 * u2 * o.home.x;
          let y = q2 * q2 * (ALTAR_CENTER.y + 0.12) + 2 * q2 * u2 * (o.home.y + 0.75) + u2 * u2 * o.home.y;
          let z = q2 * q2 * ALTAR_CENTER.z + 2 * q2 * u2 * 0.35;
          let s = o.home.s * (0.16 + 0.84 * easeOut(u2));
          if (flying && u2 > 0.02 && r() < dt / 22) motes.add({ x, y: y - 0.3 * s, z: z - 0.02, vy: -0.15, life: 420, s0: 0.07 * s + 0.02, s1: 0.01, ramp: solidRamp(bgU.uLineCol.value.r, bgU.uLineCol.value.g, bgU.uLineCol.value.b) });
          let ry = Math.PI;
          let rz = 0;
          let rx = 0;
          if (!o.landed && ot >= L + LAND_MS) {
            o.landed = true;
            // ไม่มีเสียงการ์ดลง (เจ้าของโปรเจกต์ 2026-12-19)
            burst(o.home.x, o.home.y - 0.45 * o.home.s, 0.05, 6, () => solidRamp(1, 1, 1, 0.5), 0.6, 0.03);
          }
          // สว่างจ้าตอนพุ่ง แล้วค่อยเห็นหลังการ์ด
          let charge = ot < 0 ? 0 : 2 * (1 - span(ot, L + 160, L + LAND_MS));
          let bright = 1;
          if (o.flipAt != null) {
            const ft = t - o.flipAt;
            if (!o.big) {
              const k = span(ft, 0, FLIP_MS);
              ry = Math.PI * (1 - easeInOut(k));
              z += 0.22 * Math.sin(Math.PI * k);
              s *= 1 + 0.06 * Math.sin(Math.PI * k);
              if (ft >= FLIP_MS * 0.5 && !o.revealed) reveal(o, i);
              // M: เด้ง
              if (o.revealed && o.data.rarity === 'M') {
                const b = t - o.revealAt;
                if (b < 700) {
                  y += 0.16 * Math.sin(Math.PI * Math.min(1, b / 320)) * (b < 320 ? 1 : Math.exp(-(b - 320) / 120));
                  s *= 1 + 0.08 * Math.exp(-b / 200) * Math.sin(b * 0.02 + 0.5);
                }
              }
            } else {
              // ฉากหงายใหญ่
              const T = o.big;
              const xx = o.data.rarity === 'XX';
              const hold = o.holdCut != null ? Math.max(0, o.holdCut - T.inn - T.flip) : T.hold;
              const tBack = T.inn + T.flip + hold;
              const kin = easeInOut(span(ft, 0, T.inn * 0.7));
              const kback = easeInOut(span(ft, tBack, tBack + T.back));
              const cs = bigScale(o);
              const fa = ft - (T.inn + T.flip * 0.5);
              // XX: ลอยสูงตอนสะสมพลัง → หงายแล้วค่อยลงกลางจอ
              const cy = xx ? 0.02 + 0.26 * easeOut(span(ft, 0, T.inn)) - 0.22 * easeInOut(span(fa, 0, 600)) : 0.02;
              const cz = 0.55;
              const m = kin * (1 - kback);
              const sx = x;
              const sy = y;
              const sz = z;
              const ss = s;
              x = sx + (0 - sx) * m;
              y = sy + (cy - sy) * m + 0.1 * Math.sin(Math.PI * kback);
              z = sz + (cz - sz) * m;
              s = ss + (cs - ss) * m;
              const kf = span(ft, T.inn, T.inn + T.flip);
              ry = Math.PI * (1 - easeOut(kf));
              rz *= 1 - m;
              rx *= 1 - m;
              // สะสมพลัง: สั่นถี่ขึ้น + หลังการ์ดเรืองขาว (XX สั่นแรงและนานกว่า)
              if (ft < T.inn) {
                const c = span(ft, T.inn * 0.3, T.inn);
                charge = c * c;
                const a = xx ? 0.02 : 0.012;
                x += a * c * Math.sin(ft * 0.9);
                y += a * 0.8 * c * Math.cos(ft * 1.1);
                if (xx && r() < dt / 30) {
                  const th = r() * Math.PI * 2;
                  sparks.add({ x: x + Math.cos(th) * 1.2, y: y + Math.sin(th) * 0.9, z: z, vx: -Math.cos(th) * 2.2, vy: -Math.sin(th) * 1.7, life: 520, s0: 0.03, s1: 0.06, stretch: 0.4, ramp: RAINBOW_RAMP(r()) });
                }
              }
              const darkK = easeOut(span(ft, 0, xx ? 500 : 300)) * (1 - span(ft, tBack, tBack + T.back));
              dim = Math.max(dim, darkK);
              shadeOp = Math.max(shadeOp, darkK * (xx ? 0.94 : 0.5));
              if (fa >= 0 && !o.revealed) {
                reveal(o, i);
                shake = xx ? 1.4 : 1;
                burst(x, y, z + 0.1, xx ? 90 : 46, (j) => RAINBOW_RAMP(j / 13), xx ? 3.8 : 3.2, 0.07);
                for (let j = 0; j < (xx ? 30 : 12); j++) {
                  const th = r() * Math.PI * 2;
                  stars.add({ x, y, z: z + 0.1, vx: Math.cos(th) * 1.6, vy: Math.sin(th) * 1.6 + 0.4, gy: -1.2, life: 1200 + 600 * r(), s0: 0.08, s1: 0.04, rot: r() * 6, vr: (r() - 0.5) * 5, drag: 1.2, ramp: j % 2 ? GOLD : WHITE });
                }
              }
              if (fa >= 0) {
                flashMat.opacity = Math.max(flashMat.opacity, (xx ? 0.85 : 0.7) * Math.exp(-fa / 170));
                ringK = fa;
                rainAmt = Math.max(rainAmt, (themeLive && !xx ? 0.4 : 1) * span(fa, 0, 250) * (1 - kback));
                bright = 1 + 0.5 * Math.exp(-fa / 220);
                y += 0.015 * Math.sin(fa * 0.004) * (1 - kback);
                if (xx && fa < hold && r() < dt / 40) {
                  stars.add({ x: x + (r() - 0.5) * 1.6, y: y + 0.9, z: z - 0.2, vy: -0.5, vx: (r() - 0.5) * 0.2, life: 1400, s0: 0.05, s1: 0.03, rot: r() * 6, vr: 3, ramp: GOLD });
                }
                if (xx) {
                  wing = { x, y, z: z - 0.06, s, amt: easeOut(span(fa, 0, 420)) * (1 - kback) };
                  orbit = { k: m, a: 0.5 * easeInOut(span(fa, 0, hold)) * (1 - kback), x, y, z };
                }
              }
              if (fa >= 0 && fa < 900) o.fu.uSheen!.value = -0.4 + (fa / 700) * 1.9;
              // ธีมตามสี: นาฬิกาของธีม (ตัดช่วงค้าง = เร่งให้จบพร้อมช่วงกลับ)
              if (themeLive && themeLive.obj === o) {
                let tt = ft;
                if (o.holdCut != null && ft > o.holdCut) tt = o.holdCut + ((ft - o.holdCut) * (T.total - o.holdCut)) / Math.max(1, T.back);
                const fx = themeLive.run.frame(Math.min(tt, T.total), dt);
                flashMat.opacity = Math.max(flashMat.opacity, fx.flash ?? 0);
                if (ft >= bigEnd(o)) stopTheme();
              }
            }
          }
          // ป้าย NEW / FOIL เด้งขึ้นหลังหงาย
          if (o.revealed) {
            const b = t - o.revealAt - 150;
            const pop = b < 0 ? 0 : Math.min(1, b / 220);
            const sc = pop * (1 + 0.25 * Math.sin(Math.PI * pop)) + 0.01;
            for (const lb of o.labels) {
              lb.mesh.scale.setScalar(sc);
              lb.mat.opacity = pop;
              lb.mesh.position.y = CH / 2 + 0.035 + 0.01 * Math.sin(t * 0.004 + i);
            }
          }
          // เอียงตามเมาส์ (ใบที่หงายแล้ว)
          if (o.revealed && collectAt < 0) {
            const near = ptr.in ? Math.max(0, 1 - Math.hypot(ptr.x * aspect * 0.98 - x / 1.15, ptr.y - y / 1.0) / 0.6) : 0;
            const tx = near * (ptr.y - y * 0.5) * -0.35;
            const ty = near * (ptr.x * aspect - x) * 0.35;
            o.tilt.x += (tx - o.tilt.x) * Math.min(1, dt / 90);
            o.tilt.y += (ty - o.tilt.y) * Math.min(1, dt / 90);
            rx += o.tilt.x;
            ry += o.tilt.y;
            if (near > 0.3) z += 0.06 * near;
          }
          // ใบหายากสุด: ยกขึ้นกลางพัด + แสงหลัง (หลังหงายครบ)
          let bestK = 0;
          if (i === bestIdx && doneAt >= 0) {
            bestK = easeOut(span(t, doneAt, doneAt + 500));
            y += 0.08 * bestK;
            z += 0.28 * bestK;
            s *= 1 + 0.08 * bestK;
          }
          // เก็บเข้าสมุด (บินไปซ้ายบน หมุน ย่อ จาง)
          let op = 1;
          if (collectAt >= 0) {
            const c = easeIn(span(t, collectAt + i * 60, collectAt + i * 60 + 480));
            const tx = -visH * aspect * 0.5 - 0.4;
            const ty = visH * 0.22;
            x += (tx - x) * c;
            y += (ty - y) * c + 0.25 * Math.sin(Math.PI * c);
            z += 0.2 * Math.sin(Math.PI * c);
            s *= 1 - 0.75 * c;
            op = 1 - span(c, 0.75, 1);
          }
          g.position.set(x, y, z);
          g.rotation.set(rx, ry, rz);
          g.scale.setScalar(s);
          // ฉากหงายใหญ่: การ์ดต้องวาดทับแผ่นมืด (shade renderOrder 2 · การ์ดไม่เขียน depth = ลำดับวาดตัดสิน · เจ้าของโปรเจกต์รายงาน "การ์ดมืด")
          const lift = flying ? 4 : o.big && o.flipAt != null && t - o.flipAt < bigEnd(o) ? 6 : 0;
          if (g.children[0]!.renderOrder !== lift) g.children.forEach((c) => (c.renderOrder = lift));
          const h = hintOf(o.data.rarity);
          const hintIn = ot < 0 ? 0 : span(ot, L + LAND_MS, L + LAND_MS + 450);
          o.bu.uTime!.value = t;
          o.bu.uHint!.value = (h?.amt ?? 0) * hintIn;
          o.bu.uCharge!.value = charge;
          o.bu.uOp!.value = op;
          o.fu.uOp!.value = op;
          o.fu.uTime!.value = t;
          o.fu.uTilt!.value.set(o.tilt.y * 2 + x * 0.3, o.tilt.x * 2);
          o.fu.uBright!.value = bright;
          o.fu.uGlow!.value = o.revealed && h ? h.amt * 0.35 * (0.7 + 0.3 * Math.sin(t * 0.004 + i)) : 0;
          // ฟอย: แสงกวาด (รุ้งวนสี)
          if (o.revealed && o.data.foil && !o.big) {
            const b = t - o.revealAt;
            if (b < 900) o.fu.uSheen!.value = -0.4 + (b / 650) * 1.9;
            if (o.data.foil === 'rainbow') (o.fu.uSheenCol!.value as THREE_NS.Color).setHSL((b * 0.0012) % 1, 1, 0.6);
          }
          // แสงเรืองหลังการ์ด
          o.glow.mesh.position.set(x, y, z - 0.08);
          o.glow.mesh.scale.setScalar(s * (o.big && o.flipAt != null ? 1.6 : 1) * (1 + 0.5 * bestK));
          const hint = o.revealed ? 0.5 + 0.6 * bestK : 0.8 * hintIn;
          o.glow.mat.opacity = (h ? h.amt * 0.32 * hint * (0.75 + 0.25 * Math.sin(t * 0.005 + i * 1.7)) : 0.25 * bestK) * op;
          // XX ที่ยังคว่ำ: ประกายลอยขึ้นจากการ์ด
          if (o.data.rarity === 'XX' && !o.revealed && o.landed && r() < dt / 120) {
            sparks.add({ x: x + (r() - 0.5) * CW * s, y: y - 0.3 * s, z: z + 0.05, vy: 0.5 + 0.4 * r(), life: 900, s0: 0.04, s1: 0.01, stretch: 0.3, ramp: RAINBOW_RAMP(r()) });
          }
        });
        // ป้ายหัวแถว: ขึ้นเมื่อใบแรกของแถวลงพัด · จางตอนเก็บเข้าสมุด
        groupLabelMeshes.forEach((gl) => {
          if (!gl) return;
          const inK = ot < 0 ? 0 : span(ot, LAND0 + gl.first * LAND_GAP + LAND_MS, LAND0 + gl.first * LAND_GAP + LAND_MS + 400);
          gl.mat.opacity = inK * (collectAt >= 0 ? 1 - span(t, collectAt, collectAt + 300) : 1);
        });
        if (phase === 'opening' && ot >= landEnd(n - 1) + 100) {
          setPhase('fan');
          glintFrom = t;
          sfx('rowGlint');
        }
        // ประกายวิ่งผ่านทั้งแถว (ยังไม่หงายสักใบ = วิ่งซ้ำเป็นพัก ๆ ชวนให้แตะ)
        if (phase === 'fan' && glintFrom >= 0 && objs.every((o) => o.flipAt == null)) {
          const gk = ((t - glintFrom) % GLINT_EVERY) / GLINT_MS;
          if (gk < 1) {
            const a = objs[0]!.home;
            const b = objs[n - 1]!.home;
            const gx = a.x - CW * a.s * 0.5 + (b.x - a.x + CW * a.s) * gk;
            for (let k = 0; k < 2; k++) sparks.add({ x: gx + (r() - 0.5) * 0.1, y: a.y + (r() - 0.5) * CH * a.s * 0.7, z: 0.12, vx: 0.25 * r(), vy: (r() - 0.5) * 0.15, life: 320 + 420 * r(), s0: 0.03 + 0.06 * r(), s1: 0.005, drag: 1.5, ramp: k ? WHITE : CYAN });
          }
        }
        if (phase === 'fan' && objs.every((o) => o.revealed) && !bigBusy() && doneAt < 0) {
          doneAt = t;
          // ใบหายากสุด (ระดับ → ฟอย → ลำดับ)
          let bi = 0;
          objs.forEach((o, i) => {
            const a = RANK[o.data.rarity] * 3 + (o.data.foil === 'rainbow' ? 2 : o.data.foil ? 1 : 0);
            const b = RANK[objs[bi]!.data.rarity] * 3 + (objs[bi]!.data.foil === 'rainbow' ? 2 : objs[bi]!.data.foil ? 1 : 0);
            if (a > b) bi = i;
          });
          bestIdx = bi;
          setPhase('done');
        }
        if (collectAt >= 0 && !collectedSent && t > collectAt + (n - 1) * 60 + 560) {
          collectedSent = true;
          cb.current.onCollected();
        }
        bgU.uDim.value += (dim - bgU.uDim.value) * Math.min(1, dt / 80);
        shadeMat.opacity += (shadeOp - shadeMat.opacity) * Math.min(1, dt / 70);
        // วงแสง + รัศมีรุ้ง (ฉากหงายใหญ่)
        if (ringK >= 0) {
          const k = span(ringK, 0, 650);
          ring.mesh.position.set(0, 0.02, 0.4);
          ring.mesh.scale.setScalar(0.4 + 4.5 * easeOut(k));
          ring.mat.opacity = 0.9 * (1 - k);
        } else ring.mat.opacity = 0;
        rainbow.group.rotation.z = t * 0.0003;
        rainbow.group.position.set(0, 0.02, 0.2);
        rainbow.mats.forEach((mm, i) => (mm.opacity = rainAmt * 0.7 * (0.6 + 0.4 * Math.sin(t * 0.004 + i))));
        // ปีกแสง (XX)
        const w = wing as { x: number; y: number; z: number; s: number; amt: number } | null;
        wingR.visible = wingL.visible = !!w && w.amt > 0.01;
        if (w) {
          wingU.uAmt.value = w.amt;
          wingU.uTime.value = t;
          const sc = w.s * (0.35 + 0.65 * w.amt);
          wingR.position.set(w.x + (CW / 2) * w.s * 0.7, w.y, w.z);
          wingL.position.set(w.x - (CW / 2) * w.s * 0.7, w.y, w.z);
          wingR.scale.set(sc, sc, 1);
          wingL.scale.set(-sc, sc, 1);
          wingR.rotation.z = 0.08 * Math.sin(t * 0.004);
          wingL.rotation.z = -0.08 * Math.sin(t * 0.004);
        }
        // วงแหวน R / M
        for (let k = fxRings.length - 1; k >= 0; k--) {
          const fr = fxRings[k]!;
          const a = (t - fr.t0) / fr.life;
          if (a >= 1) {
            scene.remove(fr.mesh);
            fr.mesh.geometry.dispose();
            (fr.mesh.material as THREE_NS.Material).dispose();
            fxRings.splice(k, 1);
            continue;
          }
          const p = fr.follow ? fr.follow.group.position : new THREE.Vector3();
          fr.mesh.position.set(p.x, p.y, p.z - 0.05);
          fr.mesh.scale.setScalar(fr.s0 + (fr.s1 - fr.s0) * easeOut(a));
          fr.u.uOp!.value = fr.op * Math.min(1, a * 6) * (1 - easeIn(a));
          fr.u.uTime!.value = t;
          fr.mesh.rotation.z = (t - fr.t0) * 0.002;
        }

        // ------------------------------------------------------------ กล้อง (XX = หมุนรอบการ์ด)
        const cxp = (ptr.in ? ptr.x : 0) * 0.08;
        const cyp = (ptr.in ? ptr.y : 0) * 0.05;
        let ox = 0;
        let oy = 0;
        if (shake > 0) {
          shake = Math.max(0, shake - dt / 380);
          const k = shake * shake * 0.035;
          ox = k * Math.sin(t * 0.09);
          oy = k * Math.sin(t * 0.11 + 1.7);
        }
        // อยู่บนแท่น = มองลงเห็นวงเวท · ซองแตก = ลดลงระดับการ์ด
        const fk = ot < 0 ? 0 : easeInOut(span(ot, 250, 1150));
        camNormal.set(cxp + ox, ALTAR_CAM.y + (0.05 - ALTAR_CAM.y) * fk + cyp + oy, CAM_DIST);
        look.set(ox * 0.5, ALTAR_CAM.look * (1 - fk) + oy * 0.5, 0);
        const ob = orbit as { k: number; a: number; x: number; y: number; z: number } | null;
        if (ob && ob.k > 0) {
          const D = CAM_DIST - ob.z;
          camOrbit.set(ob.x + Math.sin(ob.a) * D + ox, ob.y + 0.05 + oy, ob.z + Math.cos(ob.a) * D);
          camNormal.lerp(camOrbit, ob.k);
          look.lerp(new THREE.Vector3(ob.x, ob.y, ob.z), ob.k);
        }
        camera.position.copy(camNormal);
        camera.lookAt(look);
        dust.update(dt, t);
        sparks.update(dt, t);
        stars.update(dt, t);
        motes.update(dt, t);
        shards.update(dt);
      };

      const reveal = (o: CardObj, i: number) => {
        o.revealed = true;
        o.revealAt = now;
        cb.current.onReveal(i, o.data);
        const { x, y, z } = o.group.position;
        if (o.big) sfx('xrare');
        else if (o.data.rarity === 'M') {
          sfx('revealMaster');
          addRing(o, 0xffc94a, true, 1300, 1.0 * o.home.s, 1.45 * o.home.s, 1.1, 0.06);
          burst(x, y, z + 0.1, 18, () => GOLD, 1.8, 0.045);
          // เศษทองร่วงจากเหนือการ์ด
          for (let k = 0; k < 22; k++) stars.add({ x: x + (r() - 0.5) * CW * o.home.s * 1.4, y: y + 0.6 + r() * 0.3, z: z + 0.15, vx: (r() - 0.5) * 0.15, vy: -0.2 - 0.3 * r(), gy: -0.6, life: 1300 + 500 * r(), s0: 0.03 + 0.02 * r(), s1: 0.02, rot: r() * 6, vr: (r() - 0.5) * 6, ramp: GOLD });
        } else if (o.data.rarity === 'R') {
          sfx('revealRare');
          addRing(o, 0x6cc8ff, false, 650, 0.5 * o.home.s, 1.9 * o.home.s, 1.2, 0.1);
          burst(x, y, z + 0.1, 10, () => CYAN, 1.3, 0.035);
        }
        if (o.data.foil) {
          sfx('buff', 80);
          burst(x, y, z + 0.1, 12, (j) => (o.data.foil === 'rainbow' ? RAINBOW_RAMP(j / 12) : WHITE), 1.1, 0.03);
        }
      };
      cb.current.onPhase(phase);
    })();
    return () => {
      dead = true;
      cleanups.forEach((f) => f());
      st?.dispose();
    };
    // ฉากเดียวต่อหนึ่งซอง (หน้าเปลี่ยน key เมื่อเปิดซองใหม่)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <div ref={host} className="absolute inset-0 touch-none select-none" />;
}

/**
 * ON STAGE! แบบ NewGen (เจ้าของโปรเจกต์เลือกแบบ A "เวทีคอนเสิร์ต 3 มิติ" 2026-12-19):
 * เวทีเดียวกับ Cut-in ดีว่า (ธีม IDOL ใน cutinThemes: ฉากหลังคอนเสิร์ต สปอตไลต์ ไฟเชียร์ ดาว/โน้ต/หัวใจ/กระดาษพลุ)
 *  ม่านกำมะหยี่แดงปิดอยู่ (สปอตไลต์ส่ายบนผ้า + แสงลอดรอยต่อ) → ม่านแหวกออกสองข้าง (ผ้ารวบเป็นจีบ ชายล่างถูกรวบสูงกว่า)
 *  → เสาแสงพุ่งจากพื้นเวที การ์ด 3 มิติลอยขึ้นในท่าหลังการ์ด → หมุนโชว์หน้าตรงจังหวะ REVEAL (= จังหวะทุบของธีม IDOL: ดาว/หัวใจ/กระดาษพลุระเบิด)
 *  → ค้างบนเวที (ไฟเชียร์โบก) → ท้ายฉากการ์ดจางที่กลางจอ (การ์ดบินลงสนามจาก center)
 * ฉบับรวม Cut-in (punchAt · NewGen + X-Rare: เจ้าของโปรเจกต์ 2026-12-19 "รวมเป็นฉากเดียว" + เลือกไคลแมกซ์แบบ A "ไฟดับ สปอตไลต์ดวงเดียว"
 *  · เดิมการ์ดพุ่งเข้าหาจอ = ไม่เข้ากับธีมไอดอล): หลังเผยหน้า ไฟทั้งเวทีดับวูบ → สปอตไลต์ดวงเดียวส่องลงที่การ์ด (จังหวะ punchAt · เสียง Cut-in ดีว่า)
 *  → การ์ดกระโดดหมุนหนึ่งรอบแล้วโพสค้าง → วงหัวใจพาสเทลขยายออก + แฟลชกล้องคนดูแวบทั่วฮอลล์ + ไฟเชียร์เปลี่ยนเป็นสีเดียวโบกพร้อมกัน
 *  เจ้าของโปรเจกต์ 2026-12-19 "มาช้าไป + อยากให้โดดเด่นกว่า On Stage ปกติ": ไม่หมุนเผยหน้าก่อนแล้ว = หลังการ์ดลอยขึ้นเร็ว ๆ → ไฟดับ → สปอตไลต์ → หมุน 1.5 รอบเผยหน้าในสปอตไลต์
 *  (revealAt = จังหวะลงโพส = punchAt + HOP_MS) · ของเฉพาะ X-Rare: แสงลอดม่านสีรุ้ง · ฝนดาวทองตอนลงโพส · รัศมีรุ้งเข้มขึ้น
 * เวลาตาม ON_STAGE_* ใน store · ป้าย ON STAGE! / ชื่อการ์ด = DOM ใน IdolFx (OnStage) · สร้างไม่ได้ = onFail → ฉาก Legacy
 */
import { performance } from '../../fxClock';
import { foilTick, sceneFoil, sceneFoilT } from './foilShader';
import { useEffect, useRef } from 'react';
import { CARD_H, easeIn, easeInOut, easeOut, makeBackdrop, Sprites, type Ramp, makeCard, makeFlash, makeGlow, makeRainbow, makeTextures, rng, span } from './cutinKit';
import { IDOL } from './cutinThemes';
import type * as THREE_NS from 'three';
import { createStage, loadThree, type Stage, type Three } from './Stage';

const FOV = 34;
const CAM_DIST = 3.2;
/** ม่าน: แผ่นติดกล้องที่ระยะนี้ (หน้าการ์ดเสมอ) */
const CURTAIN_Z = 1.6;

const PLANE_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/**
 * ม่านสองข้าง + ระบายทองด้านบน (แผ่นเดียวเต็มจอ)
 * uOpen 0 = ปิด → 1 = รวบไว้ขอบจอ · ผ้าในแต่ละข้างใช้พิกัด u (0 ขอบนอก → 1 ขอบใน) = จีบถี่ขึ้นเองเมื่อรวบ
 * uSpot = สปอตไลต์ส่ายบนผ้า (ก่อนเปิด) · uSeam = แสงลอดรอยต่อ · uLit = แสงเวทีจากด้านหน้าหลังเปิด
 */
const CURTAIN_FRAG = /* glsl */ `
uniform float uOpen;
uniform float uSpot;
uniform float uSeam;
uniform float uLit;
uniform float uTime;
uniform float uAspect;
uniform float uOp;
uniform float uRainbow;
varying vec2 vUv;
float hash(float n) { return fract(sin(n) * 43758.5453); }
vec3 velvet(float u, float y, float folds) {
  // จีบผ้า: โคไซน์หลายความถี่ (ไม่สม่ำเสมอ) · สันจีบสว่าง ร่องจีบมืด
  float f = u * folds;
  float w = 0.5 + 0.5 * cos(f * 6.2832 + 0.6 * sin(f * 1.7 + y * 2.0));
  float w2 = 0.5 + 0.5 * cos(f * 12.566 + 1.3);
  float shade = 0.28 + 0.62 * pow(w, 1.4) + 0.12 * w2;
  vec3 deep = vec3(0.22, 0.01, 0.03);
  vec3 mid = vec3(0.62, 0.05, 0.09);
  vec3 hi = vec3(0.95, 0.32, 0.36);
  vec3 c = mix(deep, mid, smoothstep(0.2, 0.75, shade));
  c = mix(c, hi, smoothstep(0.82, 1.05, shade) * 0.55);
  // มืดลงที่ชายล่าง/บนสุด
  c *= 0.55 + 0.45 * smoothstep(0.0, 0.35, y) * (1.0 - 0.35 * smoothstep(0.75, 1.0, y));
  return c;
}
void main() {
  vec2 p = vUv;
  float y = p.y;
  float x = p.x;
  // ระบายทอง (ส่วนบน 10%): คลื่นโค้งห้อยลง + ขอบทอง
  float valY = 0.9 - 0.025 * (0.5 + 0.5 * cos(x * uAspect * 6.2832 * 3.0));
  // ขอบในของม่าน: ปิด = กลางจอ · เปิด = เหลือแถบที่ขอบจอ · ชายล่างถูกรวบมากกว่า (เชือกรวบม่าน)
  float o = uOpen;
  float pull = o * (0.9 + 0.08 * (1.0 - smoothstep(0.15, 0.85, y)));
  float hw2 = 0.5 * (1.0 - pull) + 0.004;
  float swayL = 0.01 * sin(uTime * 0.004 + y * 4.0) * o * (1.0 - o) * 4.0;
  vec3 col = vec3(0.0);
  float a = 0.0;
  float uL = x / hw2;
  float uR = (1.0 - x) / hw2;
  if (y < valY) {
    if (x < hw2 + swayL) {
      col = velvet(uL, y, 7.0);
      // ขอบในเข้มเป็นเงา
      col *= 0.6 + 0.4 * smoothstep(1.0, 0.85, uL);
      a = 1.0;
    } else if (x > 1.0 - hw2 - swayL) {
      col = velvet(uR + 0.37, y, 7.0);
      col *= 0.6 + 0.4 * smoothstep(1.0, 0.85, uR);
      a = 1.0;
    }
    // สปอตไลต์วงรีส่ายบนผ้า (ก่อนเปิด) · รวมกลางเมื่อใกล้เปิด
    if (a > 0.0 && uSpot > 0.0) {
      vec2 q = vec2((x - 0.5) * uAspect, y - 0.45);
      float lit = 0.0;
      for (int i = 0; i < 3; i++) {
        float fi = float(i);
        vec2 c0 = vec2(0.42 * uAspect * sin(uTime * (0.0011 + fi * 0.0003) + fi * 2.2) * (1.0 - uSeam * 0.8), 0.12 * cos(uTime * 0.0013 + fi));
        vec2 d = (q - c0) / vec2(0.2, 0.26);
        lit += exp(-dot(d, d) * 1.6);
      }
      col += vec3(1.0, 0.78, 0.62) * lit * 0.55 * uSpot * col.r * 2.2;
    }
    // แสงลอดรอยต่อตรงกลาง
    float seam = exp(-pow((x - 0.5) * uAspect / 0.012, 2.0)) * uSeam * (1.0 - o);
    // X-Rare: แสงลอดเป็นสีรุ้งไล่ตามความสูง (วิ่งขึ้น)
    vec3 rb = 0.6 + 0.4 * cos(6.2832 * (y * 1.5 - uTime * 0.0008 + vec3(0.0, 0.33, 0.67)));
    col += mix(vec3(1.0, 0.86, 0.5), rb * 1.3, uRainbow) * seam * 1.6;
    a = max(a, seam);
    // แสงเวทีจากด้านหน้าบนผ้าที่รวบไว้
    col *= 1.0 + 0.5 * uLit;
  } else {
    // ระบาย: กำมะหยี่แดงจีบแนวนอน + ขอบทองด้านล่าง
    float k = 0.5 + 0.5 * cos(x * uAspect * 6.2832 * 3.0);
    col = vec3(0.45, 0.03, 0.07) * (0.55 + 0.45 * k);
    float trim = smoothstep(0.012, 0.0, abs(y - valY - 0.008));
    float shine = 0.6 + 0.4 * sin(x * 40.0 - uTime * 0.002);
    col = mix(col, vec3(1.0, 0.78, 0.3) * shine, trim);
    // พู่ทองห้อยตามจังหวะคลื่น
    a = 1.0;
  }
  // ระบายมีเงาทอดลงเล็กน้อย
  float shadow = smoothstep(valY - 0.05, valY, y) * step(y, valY) * 0.45;
  col *= 1.0 - shadow;
  gl_FragColor = vec4(col, a * uOp);
}`;

/** เสาแสงจากพื้นเวที (ลิฟต์ขึ้นเวที) */
const PILLAR_FRAG = /* glsl */ `
uniform float uAmt;
uniform float uTime;
varying vec2 vUv;
void main() {
  float x = abs(vUv.x - 0.5) * 2.0;
  float core = exp(-x * x * 18.0);
  float soft = exp(-x * x * 3.5);
  float fall = pow(1.0 - vUv.y, 1.6);
  float flick = 0.85 + 0.15 * sin(uTime * 0.03 + vUv.y * 30.0);
  vec3 c = vec3(1.0, 0.85, 0.95) * core * 1.2 + vec3(1.0, 0.45, 0.8) * soft * 0.55;
  gl_FragColor = vec4(c * fall * flick * uAmt, 1.0);
}`;

/** สปอตไลต์ดวงเดียวจากด้านบน (กรวยแสง: แคบบน กว้างล่าง) */
const SPOT_FRAG = /* glsl */ `
uniform float uAmt;
varying vec2 vUv;
void main() {
  float w = mix(1.0, 0.16, vUv.y);
  float x = abs(vUv.x - 0.5) * 2.0 / w;
  float edge = 1.0 - smoothstep(0.7, 1.0, x);
  float core = exp(-x * x * 4.0);
  float fall = 0.55 + 0.45 * vUv.y;
  vec3 c = vec3(1.0, 0.95, 0.88) * (edge * 0.16 + core * 0.3) * fall;
  gl_FragColor = vec4(c * uAmt, 1.0);
}`;

/** สีพาสเทลวงหัวใจ (ชมพู ฟ้า เหลือง ม่วง) */
const HEART_RAMPS: Ramp[] = [
  [1, 0.55, 0.82],
  [0.55, 0.85, 1],
  [1, 0.9, 0.45],
  [0.78, 0.6, 1],
].map(([r, g, b]) => [
  [r!, g!, b!, 0],
  [r!, g!, b!, 1],
  [r!, g!, b!, 0.85],
  [r!, g!, b!, 0],
]);
const FLASH_RAMP: Ramp = [
  [1, 1, 1, 0],
  [1, 1, 1, 1],
  [1, 0.97, 0.94, 0.5],
  [1, 1, 1, 0],
];

/** วัสดุของฉากเวที (ใช้ทั้งฉากจริงและการแปล shader ไว้ก่อน: cutinWarm.ts) */
type Uniforms = Record<string, THREE_NS.IUniform>;
const STAGE_MAT = {
  pillar: (THREE: Three, uniforms: Uniforms) => new THREE.ShaderMaterial({ uniforms, vertexShader: PLANE_VERT, fragmentShader: PILLAR_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  curtain: (THREE: Three, uniforms: Uniforms) => new THREE.ShaderMaterial({ uniforms, vertexShader: PLANE_VERT, fragmentShader: CURTAIN_FRAG, transparent: true, depthWrite: false, depthTest: false }),
  spot: (THREE: Three, uniforms: Uniforms) => new THREE.ShaderMaterial({ uniforms, vertexShader: PLANE_VERT, fragmentShader: SPOT_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
};
export const stageMaterials = (THREE: Three) => Object.values(STAGE_MAT).map((make) => make(THREE, {}));

export function OnStage3D({ thumb, art, foil, back, dur, curtainAt, revealAt, handoffAt, punchAt, special, rich, seed, onFail }: {
  thumb?: string;
  art?: string;
  /** ใบนี้เป็นฟอย */
  foil?: string | undefined;
  /** ภาพหลังการ์ด */
  back: string;
  dur: number;
  /** สัดส่วนเวลา: ม่านเริ่มเปิด / หมุนเผยหน้า (= จังหวะทุบของธีม) / ส่งต่อการ์ดลงสนาม */
  curtainAt: number;
  revealAt: number;
  handoffAt: number;
  /** ฉบับรวม Cut-in: จังหวะการ์ดพุ่งเข้าหากล้อง (ไม่ใส่ = ฉากขึ้นเวทีอย่างเดียว) */
  punchAt?: number;
  special: boolean;
  rich: boolean;
  seed: number;
  onFail: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return onFail();
    const t0 = performance.now();
    let st: Stage | null = null;
    let dead = false;
    const cleanups: (() => void)[] = [];
    void (async () => {
      let THREE: Awaited<ReturnType<typeof loadThree>>;
      try {
        THREE = await loadThree();
      } catch {
        return onFail();
      }
      if (dead) return;
      const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 60);
      let frame: ((t: number, dt: number, W: number, H: number) => void) | null = null;
      let last = 0;
      st = await createStage(
        el,
        (_, s) => {
          if (!frame) return false;
          const t = performance.now() - t0;
          foilTick();
          frame(t, last ? Math.min(50, t - last) : 16, s.W, s.H);
          last = t;
          return true;
        },
        { shared: true, camera },
      );
      if (!st) return onFail();
      if (dead) {
        st.dispose();
        return;
      }
      const scene = st.scene;
      scene.add(camera);
      const C = dur * curtainAt;
      const S = dur * revealAt;
      const H0 = dur * handoffAt;
      const P = punchAt != null ? dur * punchAt : null;
      /** ไฟดับก่อนสปอตไลต์ติด (ms) · กระโดดหมุน (ms) */
      const DARK_MS = 280;
      const HOP_MS = 560;
      /** ไฟเวทีดับ: ดับวูบก่อนสปอตไลต์ → ค้างสลัว (เน้นการ์ด) → ค่อยกลับ */
      const dimAt = (t: number) => {
        if (P == null) return 0;
        if (t < P) return easeIn(span(t, P - DARK_MS, P - 40));
        return 1 - 0.2 * span(t, P, P + 200) - 0.5 * easeInOut(span(t, P + 1000, P + 1500));
      };
      const unifyAt = (t: number) => (P == null ? 0 : easeInOut(span(t, P + 150, P + 600)));
      /** การ์ดลอยขึ้นเสร็จ (ฉบับ Cut-in = ก่อนไฟดับ · ปกติ = จังหวะเผยหน้า) */
      const R = P != null ? P - DARK_MS : S;
      const r = rng(seed);
      const q = rich ? 1 : 0.45;
      const tex = makeTextures(THREE);
      // ฉากหลังทึบ (ใต้ฉากคอนเสิร์ต)
      const bd = makeBackdrop(THREE, IDOL.back, IDOL.edge);
      [bd.u.uA.value, bd.u.uAE.value] = [0.92, 0.97];
      bd.mesh.position.set(0, 0, -12);
      camera.add(bd.mesh);
      // การ์ด: หน้า (ภาพการ์ด) + หลัง (หลังการ์ด หมุน 180° ซ้อนด้านหลัง)
      const group = new THREE.Group();
      const front = makeCard(THREE, thumb, art, IDOL.rim);
      Object.assign(front.u, sceneFoil(foil, 0.85));
      const rear = makeCard(THREE, back, back, IDOL.rim);
      rear.mesh.rotation.y = Math.PI;
      rear.mesh.position.z = -0.002;
      group.add(front.mesh, rear.mesh);
      scene.add(group);
      const glow = makeGlow(THREE, tex.soft, IDOL.glow, 3.4);
      glow.mesh.position.set(0, 0.05, -0.6);
      scene.add(glow.mesh);
      const rainbow = special ? makeRainbow(THREE, tex.soft) : null;
      if (rainbow) scene.add(rainbow.group);
      const flash = makeFlash(THREE, IDOL.flash);
      camera.add(flash.mesh);
      // เสาแสงจากพื้น
      const pu = { uAmt: { value: 0 }, uTime: { value: 0 } };
      const pillar = new THREE.Mesh(
        new THREE.PlaneGeometry(1.1, 3.2),
        STAGE_MAT.pillar(THREE, pu),
      );
      pillar.geometry.translate(0, 1.6, 0);
      pillar.position.set(0, -0.62, -0.25);
      pillar.renderOrder = -3;
      scene.add(pillar);
      // ม่าน (ติดกล้อง ทับทุกอย่างในฉากยกเว้นกระดาษพลุ/แสงวาบ)
      const cu = { uRainbow: { value: 0 }, uOpen: { value: 0 }, uSpot: { value: 0 }, uSeam: { value: 0 }, uLit: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1 }, uOp: { value: 1 } };
      const curtain = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        STAGE_MAT.curtain(THREE, cu),
      );
      curtain.position.z = -CURTAIN_Z;
      curtain.renderOrder = 7.5;
      camera.add(curtain);
      // เวทีคอนเสิร์ตของ Cut-in ดีว่า: จังหวะทุบ = หมุนเผยหน้า · การ์ด = กึ่งกลางโลก
      const run = IDOL.build({ THREE, scene, camera, tex, r, dur, S, special, n: (full) => Math.max(1, Math.round(full * q)), frame: () => ({ hw: 0.358, hh: CARD_H / 2, cy: 0 }), cue: { dim: dimAt, unify: unifyAt } });
      // ฉบับ Cut-in: สปอตไลต์ดวงเดียว + วงแสงบนพื้น + วงหัวใจ + แฟลชกล้องคนดู
      const su = { uAmt: { value: 0 } };
      const spot = new THREE.Mesh(
        new THREE.PlaneGeometry(1.9, 3.6),
        STAGE_MAT.spot(THREE, su),
      );
      spot.position.set(0, 1.05, -0.35);
      spot.renderOrder = -2;
      const pool = makeGlow(THREE, tex.soft, '#fff1d6', 1.5);
      pool.mesh.scale.set(1.3, 0.32, 1);
      pool.mesh.position.set(0, -0.58, -0.2);
      const hearts = new Sprites(THREE, tex.heart, 40, true, 6);
      const flashes = new Sprites(THREE, tex.star, 40, true, 6);
      if (P != null) {
        scene.add(spot, pool.mesh, hearts.mesh);
        camera.add(flashes.mesh);
      }
      let heartsOut = false;
      let flashAcc = 0;
      // X-Rare: ฝนดาวทองตอนลงโพส (ติดกล้อง)
      const goldRain = new Sprites(THREE, tex.star5, 80, true, 6);
      if (P != null) camera.add(goldRain.mesh);
      let rainAcc = 0;
      const GOLD: Ramp = [
        [1, 0.85, 0.35, 0],
        [1, 0.92, 0.55, 1],
        [1, 0.8, 0.3, 0.8],
        [1, 0.7, 0.2, 0],
      ];
      cleanups.push(() => {
        run.dispose();
        tex.dispose();
        front.dispose();
        rear.dispose();
      });
      for (const c of [front, rear]) {
        c.u.uReveal.value = 1;
        c.u.uFrame.value = 0;
      }
      const end = dur * 0.86;
      frame = (t, dt, W, H) => {
        front.u.uFoilT.value = sceneFoilT(t, P ?? S);
        if (W > 0 && H > 0 && Math.abs(camera.aspect - W / H) > 1e-4) {
          camera.aspect = W / H;
          camera.updateProjectionMatrix();
          const hh = 0.1 * Math.tan(((FOV / 2) * Math.PI) / 180) * 2.2;
          flash.mesh.scale.set(hh * camera.aspect, hh, 1);
          // ม่านคลุมทั้งจอพอดี (เผื่อขอบ)
          const ch = CURTAIN_Z * Math.tan(((FOV / 2) * Math.PI) / 180) * 2 * 1.04;
          curtain.scale.set(ch * camera.aspect, ch, 1);
          cu.uAspect.value = camera.aspect;
        }
        const fx = run.frame(t, dt);
        const after = t - S;
        const out = span(t, end, dur);

        // ---------------------------------------------------- ม่าน
        cu.uTime.value = t;
        const open = easeInOut(span(t, C, C + (R - C) * 0.8));
        cu.uOpen.value = open;
        cu.uSpot.value = easeOut(span(t, 0, C * 0.5)) * (1 - span(t, C, C + 300));
        cu.uSeam.value = easeIn(span(t, C * 0.45, C)) * (1 - open);
        cu.uRainbow.value = P != null ? 1 : 0;
        cu.uLit.value = 0.6 * span(after, 0, 400) * (1 - out);
        cu.uOp.value = 1 - out;

        // ---------------------------------------------------- เสาแสง + การ์ดลอยขึ้น/หมุน
        const rise = easeOut(span(t, C + (R - C) * 0.25, R - (R - C) * 0.12));
        pu.uTime.value = t;
        pu.uAmt.value =
          0.9 * span(t, C + (R - C) * 0.15, C + (R - C) * 0.4) * (P != null ? 1 - span(t, R, R + 150) : 1 - span(t, S - 80, S + 500)) + (after >= 0 && P == null ? 0.6 * Math.exp(-after / 250) * (1 - out) : 0);
        // ลอยจากใต้พื้นเวที (ไกล + ต่ำ) → กึ่งกลาง · เด้งเหนือจุดเล็กน้อยตอนเผยหน้า
        let y = -1.35 + 1.35 * rise;
        let z = -0.5 * (1 - rise);
        let ry = Math.PI;
        let sc = 0.82 + 0.18 * rise;
        // หมุนโชว์หน้า: ครึ่งรอบสุดท้ายก่อนถึงจังหวะเผย (หมุนต่อทางเดิม = π → 2π)
        const spin = P != null ? 0 : span(t, S - (S - C) * 0.32, S);
        ry = Math.PI + Math.PI * easeInOut(spin);
        let bright = 1;
        let op = span(t, C + (R - C) * 0.22, C + (R - C) * 0.4);
        // ฉบับ Cut-in: ไฟดับ (การ์ดมืดลง) → สปอตไลต์ติด → กระโดดหมุน 1.5 รอบ (หลัง → หน้า) → ลงโพสที่จังหวะเผยหน้า (S)
        if (P != null && t >= R && after < 0) {
          const pa = t - P;
          if (pa < 0) bright = 1 - 0.6 * easeIn(span(t, R, P - 40));
          else {
            const h = span(pa, 0, HOP_MS);
            y = 0.18 * Math.sin(Math.PI * easeOut(h)) * (1 - h * h);
            ry = Math.PI + 3 * Math.PI * easeInOut(h);
            z = 0.1 * Math.sin(Math.PI * h);
            bright = 1.05 + 0.35 * Math.exp(-pa / 160);
          }
        }
        if (after >= 0) {
          const a = after;
          // เด้งเหมือนธีมไอดอล: ขยายเกินแล้วยุบกลับ
          sc = 1 + 0.07 * Math.exp(-a / 180) * Math.cos(a * 0.02);
          y = 0.04 * Math.exp(-a / 260) + 0.015 * Math.sin(t * 0.0022) * span(a, 200, 600);
          z = 0.12 * Math.exp(-a / 220);
          bright = P != null ? 1.05 + 0.3 * Math.exp(-a / 140) : 1 + 0.7 * Math.exp(-a / 140);
          const hold = span(t, S, end);
          ry = 2 * Math.PI - 0.06 + 0.12 * easeInOut(hold);
          if (P != null) z = 0.06 * Math.exp(-a / 200);
          // ส่งต่อ: จางที่กลางจอตามจังหวะการ์ดบิน (Legacy จาง 0.86–0.92)
          op = 1 - span(t, H0, H0 + dur * 0.06);
        }
        group.position.set(0, y, z);
        const pose = P != null && t >= P + HOP_MS ? 0.07 * Math.exp(-(t - P - HOP_MS) / 500) * Math.cos((t - P - HOP_MS) * 0.006) : 0;
        group.rotation.set(0, ry, 0.03 * Math.sin(t * 0.004) * (1 - rise) + pose);
        group.scale.setScalar(sc);
        for (const c of [front, rear]) {
          c.u.uTime.value = t;
          c.u.uOp.value = op;
          c.u.uBright.value = bright;
          c.u.uRimAmt.value = after >= 0 ? fx.rim : 0.6 * rise;
        }
        // แสงปาดหน้าการ์ดหลังเผย · X-Rare มีรอบทองซ้ำ
        front.u.uSheen.value = after < 0 ? -2 : -0.4 + (after / 600) * 1.9;
        const gold = P != null ? P + HOP_MS - 150 : S + 700;
        if (special && t > gold + 150 && t < gold + 850) {
          front.u.uSheen.value = -0.4 + ((t - gold - 150) / 700) * 1.9;
          front.u.uSheenCol.value.set(0xfde047);
        }

        // ---------------------------------------------------- กล้อง: ไกลมองม่าน → ดันเข้าตอนเปิด → ค้างดันเข้าช้า
        const push = easeInOut(span(t, C, S));
        const dist = CAM_DIST + 0.45 * (1 - push) - 0.3 * easeOut(span(t, S, dur));
        const swing = (special ? 0.08 : 0.05) * (easeInOut(span(t, S, dur)) - 0.5);
        let cx = Math.sin(swing) * dist;
        let cy = 0.12 + 0.1 * (1 - push);
        let roll = 0;
        // จอสั่น: ฉบับ Cut-in = แรงตอนพุ่ง (เผยหน้าสั่นเบา) · ฉาก X-Rare เดิม = ตอนเผยหน้า
        // ฉบับ Cut-in: ไม่สั่นแรง (ธีมไอดอล) · เด้งเบา ๆ ตอนลงโพส
        const hit = P != null ? P + HOP_MS : S;
        const ha = t - hit;
        const shMs = P != null ? 300 : 520;
        if (special && ha >= 0 && ha < shMs) {
          const k = (1 - ha / shMs) ** 2 * (P != null ? 0.02 : 0.05);
          cx += k * Math.sin(ha * 0.09);
          cy += k * 0.7 * Math.sin(ha * 0.11 + 1.7);
          roll = k * 0.25 * Math.sin(ha * 0.08);
        }
        camera.position.set(cx, cy, Math.cos(swing) * dist);
        camera.lookAt(0, 0.02, 0);
        camera.rotateZ(roll);

        // ---------------------------------------------------- ฉากหลัง / แสง
        bd.u.uAmt.value = 0.35 * (1 - out);
        bd.u.uPulse.value = after >= 0 ? 0.5 * Math.exp(-after / 220) : 0;
        glow.mat.opacity = 0.3 * (after < 0 ? rise * 0.6 : 0.6 + 0.4 * Math.exp(-after / 300)) * (1 - out);
        const pa = P != null ? t - P : -1;
        flash.mat.opacity = (after >= 0 ? (P != null ? 0.4 : special ? 0.75 : 0.45) * Math.exp(-after / 160) : 0) + (pa >= 0 ? 0.12 * Math.exp(-pa / 120) : 0) + (fx.flash ?? 0);
        if (P != null) {
          // สปอตไลต์: ติดทันที (กะพริบนิดหนึ่ง) · ค้าง · จางตอนจบฉาก
          const on = pa < 0 ? 0 : pa < 90 ? (pa < 30 || pa > 55 ? 1 : 0.4) : 1;
          su.uAmt.value = on * (1 - 0.35 * easeInOut(span(t, P + 1000, P + 1500))) * (1 - out);
          pool.mat.opacity = 0.75 * su.uAmt.value;
          glow.mat.opacity *= 1 - 0.7 * dimAt(t);
          // ลงโพส = วงหัวใจขยายออก
          if (!heartsOut && pa >= HOP_MS) {
            heartsOut = true;
            const N = rich ? 18 : 10;
            for (let i = 0; i < N; i++) {
              const th = (i / N) * Math.PI * 2;
              const sp = 1.5;
              hearts.add({ x: Math.cos(th) * 0.25, y: Math.sin(th) * 0.3, z: 0.15, vx: Math.cos(th) * sp, vy: Math.sin(th) * sp * 0.85, life: 900, s0: 0.07, s1: 0.13, rot: th - Math.PI / 2 + Math.PI, drag: 2.6, ramp: HEART_RAMPS[i % HEART_RAMPS.length]! });
            }
          }
          // แฟลชกล้องคนดู: จุดแสงขาวสั้น ๆ แวบทั่วฮอลล์ (ส่วนล่าง/ข้าง)
          if (pa >= 250 && t < end) {
            flashAcc += (dt / 1000) * (rich ? 16 : 8);
            while (flashAcc >= 1) {
              flashAcc--;
              const zz = 2.6;
              const hh = zz * Math.tan(((FOV / 2) * Math.PI) / 180);
              const hw = hh * camera.aspect;
              const sz = (0.08 + 0.08 * r()) * zz;
              const fy = -hh * (0.15 + 0.8 * r());
              flashes.add({ x: (r() * 2 - 1) * hw * 0.95, y: fy, z: -zz, life: 90 + 80 * r(), s0: sz * 0.6, s1: sz, rot: r() * 0.6, ramp: FLASH_RAMP });
            }
          }
          // ฝนดาวทอง: ร่วงจากขอบบนทั่วจอหลังลงโพส
          if (after >= 0 && after < 1100) {
            rainAcc += (dt / 1000) * (rich ? 26 : 12);
            while (rainAcc >= 1) {
              rainAcc--;
              const zz = 2.2;
              const hh = zz * Math.tan(((FOV / 2) * Math.PI) / 180);
              const hw = hh * camera.aspect;
              const sz = (0.035 + 0.035 * r()) * zz;
              goldRain.add({ x: (r() * 2 - 1) * hw, y: hh * 1.05, z: -zz, vx: (r() - 0.5) * 0.1, vy: -(0.5 + 0.5 * r()) * zz * 0.5, life: 1300 + 500 * r(), s0: sz, s1: sz * 0.6, rot: r() * 6.28, vr: (r() - 0.5) * 4, ramp: GOLD });
            }
          }
          hearts.update(dt, t);
          flashes.update(dt, t);
          goldRain.update(dt, t);
        }
        if (rainbow) {
          rainbow.group.rotation.z = t * 0.00025;
          const rt = t - (P ?? S);
          const ra = rt < 0 ? 0 : (P != null ? 0.8 : 0.5) * span(rt, 0, 300) * (1 - out);
          rainbow.mats.forEach((mm, i) => (mm.opacity = ra * (0.6 + 0.4 * Math.sin(t * 0.004 + i))));
        }
      };
    })();
    return () => {
      dead = true;
      cleanups.forEach((f) => f());
      st?.dispose();
    };
    // ฉากเดียวต่อการ์ดหนึ่งใบ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <div ref={host} className="pointer-events-none absolute inset-0" />;
}

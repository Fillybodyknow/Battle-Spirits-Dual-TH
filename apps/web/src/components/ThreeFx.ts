/**
 * ชั้น three.js (ทดลอง): การ์ดลงสนามเป็นแผ่น 3 มิติจริง (ความหนา · แสงสะท้อนบนผิวเคลือบ · เงาจริงตกบนกระดาน)
 * - ทางบิน/ขนาด/เวลาเดียวกับแบบเดิมทุกเฟรม: Fx.tsx ส่ง playPose().at มาให้ · เสียง/แรงกระแทกตรงจังหวะเดิม
 * - เพิ่มท่าแบบ lab (เจ้าของโปรเจกต์เลือกจาก GIF lab-three-heavy 2026-12-16 · เฉพาะแบบ 3D: แบบเดิมยังไม่เอียงตามข้อตกลง 86.9.1):
 *   ระหว่างบินเอียงตัวไปทางทิศที่บิน (เห็นขอบหนา + แสงวิ่งบนผิว) + เงยเล็กน้อย → ลอยนิ่งเหนือช่อง (เดิมโยกเร็วครบรอบใน ~0.1 วิ = ดูสั่น) → ทิ้งตัวลงกลับมาราบ
 * - กล้อง perspective ตั้งให้ระนาบ z = 0 ตรงกับพิกเซลของหน้าเว็บพอดี → การ์ดที่วางราบทับช่องบนกระดาน (DOM) ตรงตำแหน่ง
 *   "ใหญ่ขึ้น" ของท่าบิน (scale s) = ยกสูงขึ้นจริงตามแกน z (ภาพใหญ่ขึ้นตามมุมมอง · เงาห่างออกและจางลง)
 * - เงา: ระนาบใสที่รับเงาอย่างเดียว (ShadowMaterial) ทับทั้งจอ
 * - เปิดในตั้งค่า → กราฟิก "การ์ดลงสนามแบบ 3D" (gfx().threeFx · ค่าเริ่มต้นปิด) หรือ localStorage `bs-fx-three` = '1'
 * - three.js โหลดแบบ lazy · ยังโหลดไม่เสร็จ / WebGL ใช้ไม่ได้ = ใช้แบบเดิม (DOM) · ไม่มีการ์ดบิน = หยุดวาด
 * พิกัด: px ของหน้าเว็บ (getBoundingClientRect ที่ index.html แปลงให้แล้ว) · canvas อยู่ใน portalRoot() ขนาดเท่ากรอบแอป
 */
import { performance } from '../fxClock';
import { foilMaterial, foilTick } from './newgen/foilShader';
import type * as THREE_NS from 'three';
import { gfx, isNewGen } from '../gfx';
import { portalRoot } from '../portal';
import { effectivePixelRatio, guardContextLoss } from './newgen/Stage';

export type ThreePose = { x: number; y: number; r: number; s: number };

export const threeFxEnabled = (): boolean => {
  if (gfx().threeFx || isNewGen()) return true;
  try {
    return localStorage.getItem('bs-fx-three') === '1';
  } catch {
    return false;
  }
};

type T = typeof THREE_NS;
type Flight = {
  mesh: THREE_NS.Mesh;
  mats: THREE_NS.Material[];
  start: number;
  total: number;
  /** เริ่มบิน (ก่อนหน้านี้ = ซ่อน) */
  delay: number;
  w: number;
  h: number;
  upside: boolean;
  pose: (u: number) => ThreePose;
  /** ความหนา */
  th: number;
  /** ภาพหน้าการ์ดโหลดเสร็จ */
  ready: boolean;
  heavy: boolean;
  /** วงฝุ่นตอนแตะพื้น (สร้างตอนแตะ) */
  dust: THREE_NS.Mesh | null;
  /** ตำแหน่งช่องปลายทาง (พิกัดฉาก) */
  land: { x: number; y: number } | null;
  /** แผ่นล่องหนบังวงฝุ่นตรงการ์ดบนสนาม */
  occ: THREE_NS.Group | null;
};
/** การ์ดพลิกเปิดหน้าตอนจั่ว (Draw Step) */
type Draw = { mesh: THREE_NS.Mesh; mats: THREE_NS.Material[]; glow: THREE_NS.Mesh | null; start: number; total: number; flipEnd: number; k: number; tier: number; cx: number; cy: number };

/** ฉากที่วาดในชั้นนี้ด้วย (BraveLink3D): frame คืน false = จบ (เก็บกวาดด้วย dispose) */
export type LayerActor = { frame: (now: number) => boolean; dispose: () => void };

export type Layer = {
  THREE: T;
  host: HTMLDivElement;
  renderer: THREE_NS.WebGLRenderer;
  scene: THREE_NS.Scene;
  camera: THREE_NS.PerspectiveCamera;
  light: THREE_NS.DirectionalLight;
  shadowPlane: THREE_NS.Mesh;
  edgeMat: THREE_NS.Material;
  backTex: THREE_NS.Texture;
  texCache: Map<string, Promise<THREE_NS.Texture>>;
  flights: Flight[];
  draws: Draw[];
  actors: LayerActor[];
  /** แสงเรืองหลังการ์ด (วงกลมนุ่ม ย้อมสี) */
  glowTex: THREE_NS.Texture;
  W: number;
  H: number;
  D: number;
  running: boolean;
};

const FOV = 30;
let layer: Layer | null = null;
let loading: Promise<Layer | null> | null = null;
let failed = false;

function layout(L: Layer) {
  const W = L.host.clientWidth || window.innerWidth;
  const H = L.host.clientHeight || window.innerHeight;
  if (W === L.W && H === L.H) return;
  L.W = W;
  L.H = H;
  // ระยะกล้องที่ทำให้ระนาบ z = 0 กว้างเท่าจอพอดี (1 หน่วย = 1 px)
  L.D = H / 2 / Math.tan(((FOV / 2) * Math.PI) / 180);
  L.camera.aspect = W / H;
  L.camera.near = 1;
  L.camera.far = L.D * 3;
  L.camera.position.set(0, 0, L.D);
  L.camera.lookAt(0, 0, 0);
  L.camera.updateProjectionMatrix();
  L.renderer.setSize(W, H, false);
  L.renderer.domElement.style.width = `${W}px`;
  L.renderer.domElement.style.height = `${H}px`;
  L.shadowPlane.scale.set(W * 1.5, H * 1.5, 1);
  // แสงหลัก: ซ้ายบนค่อนมาทางผู้เล่น (เงาตกขวาล่างของการ์ด)
  L.light.position.set(-W * 0.25, H * 0.35, L.D * 0.9);
  const sc = L.light.shadow.camera;
  sc.left = -W;
  sc.right = W;
  sc.top = H;
  sc.bottom = -H;
  sc.near = 1;
  sc.far = L.D * 3;
  sc.updateProjectionMatrix();
}

/** เริ่มโหลด (เรียกตอนเข้าเกม / เปิดสวิตช์) · คืน null = ใช้ไม่ได้ */
export function preloadThreeFx(backUrl: string): Promise<Layer | null> {
  if (layer) return Promise.resolve(layer);
  if (failed) return Promise.resolve(null);
  loading ??= (async () => {
    try {
      const THREE = await import('three');
      const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js');
      const host = document.createElement('div');
      host.className = 'pointer-events-none fixed inset-0 z-[41]';
      portalRoot().appendChild(host);
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      // อัตราพิกเซลจริง (มือถือ: หน้าเว็บถูกย่อทั้งหน้า · DPR ตรง ๆ = วาดเกินจอ) · newgen/Stage.ts
      renderer.setPixelRatio(effectivePixelRatio(host));
      renderer.setClearColor(0x000000, 0);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.NeutralToneMapping;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.domElement.style.pointerEvents = 'none';
      host.appendChild(renderer.domElement);
      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environmentIntensity = 0.6;
      const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 10);
      scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x202030, 0.9));
      const light = new THREE.DirectionalLight(0xffffff, 1.6);
      light.castShadow = true;
      light.shadow.mapSize.set(2048, 2048);
      light.shadow.radius = 6;
      light.shadow.bias = -0.0004;
      scene.add(light, light.target);
      const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.42, depthWrite: false }));
      shadowPlane.receiveShadow = true;
      // วาดก่อนแผ่นล่องหน (-2) = เงาไม่ถูกบัง · วงฝุ่น (0) วาดทีหลัง = ถูกบัง
      shadowPlane.renderOrder = -3;
      scene.add(shadowPlane);
      const edgeMat = new THREE.MeshStandardMaterial({ color: 0xe8e2d6, roughness: 0.7 });
      const backTex = await new THREE.TextureLoader().loadAsync(backUrl);
      backTex.colorSpace = THREE.SRGBColorSpace;
      const gc = document.createElement('canvas');
      gc.width = gc.height = 128;
      const gg = gc.getContext('2d')!;
      const gr = gg.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.45, 'rgba(255,255,255,0.45)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      gg.fillStyle = gr;
      gg.fillRect(0, 0, 128, 128);
      const glowTex = new THREE.CanvasTexture(gc);
      const L: Layer = { THREE, host, renderer, scene, camera, light, shadowPlane, edgeMat, backTex, texCache: new Map(), flights: [], draws: [], actors: [], glowTex, W: 0, H: 0, D: 1, running: false };
      layout(L);
      // ต้องวาดสักครั้งให้ shader คอมไพล์ก่อนฉากจริง (ไม่งั้นเฟรมแรกของฉากแรกกระตุก)
      renderer.compile(scene, camera);
      // context หลุด = ซ่อนแผ่นขาว + เลิกใช้แบบ 3D รอบนี้ (การ์ดกลับไปบินแบบ DOM)
      guardContextLoss(renderer.domElement, undefined, false);
      renderer.domElement.addEventListener('webglcontextlost', () => {
        failed = true;
        if (layer === L) layer = null;
      });
      layer = L;
      return L;
    } catch {
      failed = true;
      return null;
    }
  })();
  return loading;
}

export const threeFxReady = (): boolean => !!layer;

/** ชั้นที่พร้อมวาด (จัดขนาดล่าสุดแล้ว) · null = ยังโหลดไม่เสร็จ / ใช้ไม่ได้ */
export function threeLayer(): Layer | null {
  if (layer) layout(layer);
  return layer;
}

/**
 * แผ่นการ์ดมุมมน (แทน BoxGeometry ที่มุมเหลี่ยม = มุมขาวของภาพสแกนโผล่ · เจ้าของโปรเจกต์ทัก 2026-12-17)
 * กลุ่มวัสดุเข้ากับ array เดิม [ขอบ ×4, หน้า, หลัง]: ขอบ = 0 · หน้า (+z) = 4 · หลัง (-z) = 5 · uv ของหน้า/หลัง = 0..1 ทั้งใบ
 */
export function cardGeometry(THREE: T, w: number, h: number, th: number): THREE_NS.BufferGeometry {
  // สร้างใหม่ต่อใบ (จบฉากแล้ว geometry ถูก dispose ทิ้งพร้อมการ์ด)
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
  const g = new THREE.ExtrudeGeometry(shape, { depth: th, bevelEnabled: false, curveSegments: 6 });
  g.translate(0, 0, -th / 2);
  // ฝา (กลุ่ม 0) = ฝาล่าง (หลัง, z ต่ำ) ครึ่งแรก + ฝาบน (หน้า) ครึ่งหลัง · ด้านข้าง = กลุ่ม 1
  const caps = g.groups[0]!;
  const sides = g.groups[1]!;
  const half = caps.count / 2;
  g.clearGroups();
  g.addGroup(caps.start, half, 5);
  g.addGroup(caps.start + half, half, 4);
  g.addGroup(sides.start, sides.count, 0);
  // uv ของฝา: พิกัดในรูป → 0..1 ทั้งใบ (หลัง: กลับซ้ายขวาเหมือนด้าน -z ของกล่อง)
  const pos = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  for (let i = caps.start; i < caps.start + caps.count; i++) {
    const u = (pos.getX(i) - x0) / w;
    const v = (pos.getY(i) - y0) / h;
    uv.setXY(i, i < caps.start + half ? 1 - u : u, v);
  }
  uv.needsUpdate = true;
  g.computeVertexNormals();
  return g;
}

export function faceTex(L: Layer, url: string): Promise<THREE_NS.Texture> {
  let p = L.texCache.get(url);
  if (!p) {
    p = new L.THREE.TextureLoader().loadAsync(url).then((t) => {
      t.colorSpace = L.THREE.SRGBColorSpace;
      t.anisotropy = L.renderer.capabilities.getMaxAnisotropy();
      return t;
    });
    // แคชไม่เกิน ~72 ภาพ (การ์ดในเด็ค 2 ฝั่ง)
    if (L.texCache.size > 72) {
      const first = L.texCache.keys().next().value;
      if (first) L.texCache.delete(first);
    }
    L.texCache.set(url, p);
  }
  return p;
}

/**
 * การ์ดลงสนามแบบ 3D · w/h = ขนาดช่องปลายทาง (px) · pose(u) = ท่าบิน (ตรงกับแบบเดิม) · delay/total ms
 * คืน false = ใช้ไม่ได้ (ให้ใช้แบบเดิม) · ภาพการ์ดยังโหลดไม่เสร็จ = ซ่อนไว้จนโหลดเสร็จ (ภาพย่อ 360px ส่วนใหญ่อยู่ในแคชแล้ว)
 */
export function threePlayFlight(opts: { faceUrl: string; foil?: string | undefined; w: number; h: number; delay: number; total: number; upside: boolean; heavy: boolean; pose: (u: number) => ThreePose }): boolean {
  const L = layer;
  if (!L) return false;
  layout(L);
  const { THREE } = L;
  const th = Math.max(1.2, opts.w * 0.022);
  // ผิวด้าน เงาวาวน้อย (เจ้าของโปรเจกต์ 2026-12-17: เดิม roughness 0.32 metalness 0.12 clearcoat 0.7 = เงาวาวเกิน)
  const faceMat = foilMaterial(new THREE.MeshPhysicalMaterial({ roughness: 0.75, metalness: 0, clearcoat: 0.08, clearcoatRoughness: 0.6, envMapIntensity: 0.25 }), opts.foil, opts.w, opts.h);
  const backMat = new THREE.MeshStandardMaterial({ map: L.backTex, roughness: 0.5 });
  // BoxGeometry: +x, -x, +y, -y, +z (หน้า = หันหากล้อง), -z (หลัง)
  const mesh = new THREE.Mesh(cardGeometry(THREE, opts.w, opts.h, th), [L.edgeMat, L.edgeMat, L.edgeMat, L.edgeMat, faceMat, backMat]);
  mesh.castShadow = true;
  mesh.visible = false;
  L.scene.add(mesh);
  const f: Flight = { mesh, mats: [faceMat, backMat], start: performance.now(), total: opts.total, delay: opts.delay, w: opts.w, h: opts.h, upside: opts.upside, pose: opts.pose, th, ready: false, heavy: opts.heavy, dust: null, land: null, occ: null };
  void faceTex(L, opts.faceUrl).then((t) => {
    faceMat.map = t;
    faceMat.needsUpdate = true;
    f.ready = true;
  });
  L.flights.push(f);
  start(L);
  return true;
}

/**
 * จั่วการ์ด (Draw Step): การ์ดแผ่น 3 มิติพลิกจากหลังการ์ดเปิดหน้ากลางจอ · เวลา/ขนาดเท่าแบบเดิม (DrawReveal ใน Fx.tsx)
 * cx/cy = กลางการ์ด (px หน้าเว็บ) · w/h = ขนาดตอนเปิดหน้าเต็มที่ · k = ขยายจากการ์ดที่ลอยอยู่ (tier.scale) · total = tier.ms · flipMs = DRAW_FLIP_MS
 * ระดับ (tier 0 C/U · 1 R · 2 M · 3 X ขึ้นไป): R ขึ้นไป = โยกเบา ๆ ให้แสงวิ่งบนผิว + แสงเรืองหลังการ์ด · X ขึ้นไป = ผิวเหลือบรุ้งแบบฟอย (iridescence)
 * คืน false = ใช้ไม่ได้ (ให้ใช้แบบเดิม)
 */
export function threeDrawReveal(opts: { foil?: string | undefined; thumbUrl?: string; artUrl?: string; cx: number; cy: number; w: number; h: number; k: number; total: number; flipMs: number; tier: number; glow?: string }): boolean {
  const L = layer;
  if (!L || !(opts.thumbUrl || opts.artUrl)) return false;
  layout(L);
  const { THREE } = L;
  const th = Math.max(2, opts.w * 0.02);
  // การ์ดใหญ่กลางจอ: แสงสะท้อนจากผิวเคลือบต้องบาง (แรงเกิน = แถบขาวบังข้อความบนการ์ด)
  // ผิวด้าน ไม่มีเงาวาว (เจ้าของโปรเจกต์ 2026-12-17: "ตอน Draw Card เอาความเงาวาวออก" · เดิมมี clearcoat / sheen ระดับ R+ / ผิวเหลือบรุ้งระดับ X+)
  // ระดับความหายากยังแยกด้วยแสงเรืองหลังการ์ด (glow) + วงแสง/ประกายของฉากเดิม
  const faceMat = foilMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 0.15 }), opts.foil, opts.w, opts.h);
  const backMat = new THREE.MeshStandardMaterial({ map: L.backTex, roughness: 1, metalness: 0, envMapIntensity: 0.15 });
  const mesh = new THREE.Mesh(cardGeometry(THREE, opts.w, opts.h, th), [L.edgeMat, L.edgeMat, L.edgeMat, L.edgeMat, faceMat, backMat]);
  mesh.position.set(opts.cx - L.W / 2, L.H / 2 - opts.cy, 0);
  mesh.rotation.y = Math.PI;
  mesh.scale.setScalar(1 / opts.k);
  mesh.renderOrder = 1;
  L.scene.add(mesh);
  // ภาพหน้า: ภาพย่อก่อน (มักอยู่ในแคช) แล้วสลับเป็นภาพเต็มเมื่อโหลดเสร็จ (การ์ดใหญ่กลางจอ)
  const apply = (t: THREE_NS.Texture) => {
    faceMat.map = t;
    faceMat.needsUpdate = true;
  };
  if (opts.thumbUrl) void faceTex(L, opts.thumbUrl).then((t) => !faceMat.map && apply(t));
  if (opts.artUrl && opts.artUrl !== opts.thumbUrl) void faceTex(L, opts.artUrl).then(apply);
  let glow: THREE_NS.Mesh | null = null;
  if (opts.glow) {
    // วางไกลหลังการ์ด (การ์ดโยกเอียงแล้วต้องไม่ทะลุแผ่นนี้ = เคยเป็นแสงขาวรูปลิ่มบนการ์ด) · ขยายชดเชยมุมมองให้ขนาดบนจอเท่าเดิม
    const back = opts.w * 1.5;
    const comp = (L.D + back) / L.D;
    glow = new THREE.Mesh(new THREE.PlaneGeometry(opts.w * 1.9 * comp, opts.h * 1.6 * comp), new THREE.MeshBasicMaterial({ map: L.glowTex, color: new THREE.Color(opts.glow), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.position.set((opts.cx - L.W / 2) * comp, (L.H / 2 - opts.cy) * comp, -back);
    L.scene.add(glow);
  }
  L.draws.push({ mesh, mats: [faceMat, backMat], glow, start: performance.now(), total: opts.total, flipEnd: opts.flipMs / opts.total, k: opts.k, tier: opts.tier, cx: opts.cx, cy: opts.cy });
  // ซ้อนเหนือพื้นมืดของฉากจั่ว (z 45) ระหว่างมีการ์ดพลิก
  L.host.style.zIndex = '46';
  start(L);
  return true;
}

function drawFrame(L: Layer, now: number) {
  for (let i = L.draws.length - 1; i >= 0; i--) {
    const d = L.draws[i]!;
    const t = now - d.start;
    if (t >= d.total) {
      L.scene.remove(d.mesh);
      d.mesh.geometry.dispose();
      for (const m of d.mats) m.dispose();
      if (d.glow) {
        L.scene.remove(d.glow);
        d.glow.geometry.dispose();
        (d.glow.material as THREE_NS.Material).dispose();
      }
      L.draws.splice(i, 1);
      continue;
    }
    // เวลาจริง แบ่งช่วงตาม keyframe เดียวกับแบบเดิม (พลิก = DRAW_FLIP_MS เต็ม · เดิม ease รวมบีบเหลือครึ่ง = เร็วไป)
    const u = t / d.total;
    const f1 = d.flipEnd * 0.5;
    const f2 = d.flipEnd;
    const f3 = Math.min(0.95, d.flipEnd + 0.12);
    const ik = 1 / d.k;
    let sc: number;
    let ry: number;
    if (u < f1) {
      const e = Math.pow(u / f1, 2);
      sc = ik + ((1 + ik) / 2 - ik) * e;
      ry = Math.PI - (Math.PI / 2) * e;
    } else if (u < f2) {
      const e = 1 - Math.pow(1 - (u - f1) / (f2 - f1), 2);
      sc = (1 + ik) / 2 + (1.06 - (1 + ik) / 2) * e;
      ry = (Math.PI / 2) * (1 - e);
    } else if (u < f3) {
      const e = (u - f2) / (f3 - f2);
      sc = 1.06 - 0.06 * e;
      ry = 0;
    } else {
      sc = 1;
      ry = 0;
    }
    // R ขึ้นไป: โยกเบา ๆ หลังเปิดหน้า (แสงวิ่งบนผิว / ฟอยเปลี่ยนสีตามมุม)
    const after = Math.max(0, t - d.total * f2);
    const wob = d.tier >= 1 ? Math.min(1, after / 250) : 0;
    d.mesh.rotation.set(Math.sin(after / 520) * 0.1 * wob, ry + Math.sin(after / 700 + 1) * 0.16 * wob, 0);
    d.mesh.scale.setScalar(sc);
    if (d.glow) {
      const ga = u < f1 ? 0 : Math.min(1, (u - f1) / (f2 - f1));
      (d.glow.material as THREE_NS.MeshBasicMaterial).opacity = 0.75 * ga * (0.85 + 0.15 * Math.sin(t / 160));
      d.glow.scale.setScalar(sc);
    }
  }
}

/** โหลดภาพหน้าการ์ดรอไว้ (การ์ดบนสนาม/ในมือ): ฉากแรกของการ์ดใบนั้นไม่ต้องรอภาพ = ไม่หายแวบตอนเริ่ม */
export function warmFaces(urls: string[]): void {
  if (layer) for (const u of urls) void faceTex(layer, u).catch(() => undefined);
}

export const startThreeLayer = (L: Layer) => start(L);

function start(L: Layer) {
  if (L.running) return;
  L.running = true;
  L.renderer.setAnimationLoop(() => frame(L));
}

function frame(L: Layer) {
  foilTick();
  layout(L);
  const now = performance.now();
  const { W, H, D } = L;
  drawFrame(L, now);
  if (L.draws.length === 0) L.host.style.zIndex = '';
  for (let i = L.flights.length - 1; i >= 0; i--) {
    const f = L.flights[i]!;
    const t = now - f.start - f.delay;
    // วงฝุ่นแบบ lab: วงแหวนบางสีฟ้าอ่อนแผ่ออกบนพื้นรอบช่องตอนแตะพื้น (slam = 0.8) แล้วจางใน 600 ms · ค้างหลังการ์ดเข้าที่ได้
    if (f.dust || (t >= f.total * 0.8 && f.land === null && f.ready)) {
      if (!f.dust) {
        const p = f.pose(1);
        f.land = { x: p.x - W / 2, y: H / 2 - p.y };
        const r = Math.max(f.w, f.h) * 0.55;
        f.dust = new L.THREE.Mesh(new L.THREE.RingGeometry(r * 0.955, r, 96), new L.THREE.MeshBasicMaterial({ color: 0xb8c8ff, transparent: true, opacity: 0, depthWrite: false }));
        f.dust.position.set(f.land.x, f.land.y, 0.5);
        L.scene.add(f.dust);
        // การ์ดบนสนามเป็น HTML ใต้ canvas: วางแผ่นล่องหน (เขียนแค่ความลึก ไม่วาดสี) ทับตำแหน่งการ์ดทุกใบ (รวมใบที่เพิ่งลง: แบบ 3D หายแล้วเหลือการ์ดจริงบนช่อง)
        // → วงฝุ่นบนพื้นถูกบัง = ดูเหมือนลอดใต้การ์ด (เงาของการ์ดที่บินวาดก่อน จึงยังตกทับการ์ดอื่นได้ · การ์ด 3D เป็นของทึบ วาดก่อน ไม่ถูกบัง)
        f.occ = new L.THREE.Group();
        // transparent = อยู่ในกลุ่มวาดของโปร่งใส (ของทึบวาดก่อนเสมอ) → เรียงตาม renderOrder: เงา (-3) → แผ่นนี้ (-2) → วงฝุ่น (0)
        const occMat = new L.THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, depthWrite: true });
        for (const el of document.querySelectorAll<HTMLElement>('[data-field-card] > div:first-child')) {
          const r = el.getBoundingClientRect();
          if (r.width < 4 || r.height < 4) continue;
          const o = new L.THREE.Mesh(new L.THREE.PlaneGeometry(r.width, r.height), occMat);
          o.position.set(r.left + r.width / 2 - W / 2, H / 2 - (r.top + r.height / 2), 1);
          o.renderOrder = -2;
          f.occ.add(o);
        }
        L.scene.add(f.occ);
      }
      const hit = (t - f.total * 0.8) / 600;
      const m = f.dust.material as THREE_NS.MeshBasicMaterial;
      m.opacity = Math.max(0, 1 - hit) * (f.heavy ? 0.5 : 0.3);
      f.dust.scale.setScalar(1 + Math.max(0, hit) * (f.heavy ? 1.6 : 1.1));
    }
    if (t >= f.total * 0.8 + 600 && t >= f.total) {
      if (f.dust) {
        L.scene.remove(f.dust);
        f.dust.geometry.dispose();
        (f.dust.material as THREE_NS.Material).dispose();
      }
      if (f.occ) {
        L.scene.remove(f.occ);
        for (const o of f.occ.children as THREE_NS.Mesh[]) o.geometry.dispose();
        ((f.occ.children[0] as THREE_NS.Mesh | undefined)?.material as THREE_NS.Material | undefined)?.dispose();
      }
      // จบ: การ์ดจริงบนกระดานแสดงต่อ (Fx.tsx) · เก็บกวาด
      L.scene.remove(f.mesh);
      f.mesh.geometry.dispose();
      for (const m of f.mats) m.dispose();
      L.flights.splice(i, 1);
      continue;
    }
    f.mesh.visible = t >= 0 && t < f.total && f.ready;
    if (!f.mesh.visible) continue;
    const p = f.pose(Math.max(0, t / f.total));
    // ขนาดบนจอ s = ยกสูง z ตามมุมมอง: s = D / (D - z) · ตำแหน่งบนจอคงที่ = ชดเชยด้วย (D - z) / D
    const s = Math.max(0.2, p.s);
    const z = D * (1 - 1 / s);
    const k = (D - z) / D;
    f.mesh.position.set((p.x - W / 2) * k, (H / 2 - p.y) * k, z + f.th / 2);
    // ท่าเอียงแบบ lab (ช่วงบิน 0.1–0.58 · ลอย 0.58–0.7 · ทิ้งตัว 0.7–0.8 กลับราบ)
    const u = Math.max(0, t / f.total);
    let bank = 0;
    let pitch = 0;
    if (u > 0.1 && u < 0.58) {
      const e = (u - 0.1) / 0.48;
      // sin² = เริ่ม/จบนุ่ม (ไม่กระตุกตอนเข้า-ออกช่วงบิน)
      const w = Math.sin(Math.PI * e) ** 2;
      // เอียงไปทางที่บิน มากน้อยตามระยะแนวนอนของทั้งเที่ยว (ค่าเดียวตลอดเที่ยว)
      // เดิมดูทิศใหม่ทุกเฟรม: ลงช่องที่อยู่ตรงเหนือมือพอดี = ทิศสลับซ้าย/ขวาทุกเฟรม การ์ดสั่น (เจ้าของโปรเจกต์แจ้ง 2026-12-20)
      const dx = f.pose(0.58).x - f.pose(0.1).x;
      bank = w * 0.42 * Math.max(-1, Math.min(1, dx / (f.w * 2)));
      pitch = w * 0.25;
    }
    // ลำดับ: เอียงรอบแกนของการ์ดเองก่อน แล้วหมุนในระนาบจอ (จอ y ลง = กลับทิศ) · การ์ดฝั่งคู่แข่งกลับหัว 180°
    f.mesh.rotation.set(pitch, bank, (-(p.r + (f.upside ? 180 : 0)) * Math.PI) / 180, 'ZYX');
  }
  for (let i = L.actors.length - 1; i >= 0; i--) {
    const a = L.actors[i]!;
    if (a.frame(now)) continue;
    L.actors.splice(i, 1);
    a.dispose();
  }
  L.renderer.render(L.scene, L.camera);
  if (L.flights.length === 0 && L.draws.length === 0 && L.actors.length === 0) {
    L.renderer.setAnimationLoop(null);
    L.running = false;
    L.renderer.clear();
  }
}

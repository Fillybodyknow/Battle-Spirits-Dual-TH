/**
 * NewGen (แผน docs/plans/threejs-board/): แคนวาส WebGL ของ three.js ที่วางทับ/ใต้กระดาน DOM
 * - กล้อง orthographic: 1 หน่วย = 1 px ของกรอบที่วาง (host) · แกน y ลงล่าง (ตรงกับ getBoundingClientRect)
 * - three.js โหลดแบบ lazy · สร้าง WebGL ไม่ได้ / context หลุดซ้ำ = markNewGenFailed() → แอปกลับไปใช้ Legacy เอง
 * - ลูปวาดเรียก frame(t) ทุกเฟรมขณะแท็บเปิดอยู่ · frame คืน false = ฉากไม่เปลี่ยน ข้ามการวาดเฟรมนั้น (ประหยัดแบต)
 */
import type * as THREE_NS from "three";
import { markNewGenFailed, resScale } from "../../gfx";

export type Three = typeof THREE_NS;

/**
 * อัตราพิกเซลจริงของแคนวาส = DPR × ระดับซูมของหน้า (visualViewport) × การย่อของกรอบที่วาง (#app / BoardFit) · สูงสุด 2
 * (มือถือ: index.html ย่อทั้งหน้าให้พอดีจอ → ใช้ DPR ตรง ๆ = วาดเกินจอจริง ~2.5 เท่าของพิกเซล ·
 *  วัดบน vivo V60 Lite: แคนวาส 3808 px บนจอ 2392 px = 35 FPS → อัตราจริง 1.26 = 59 FPS)
 */
export function effectivePixelRatio(host?: Element | null): number {
  const dpr = window.devicePixelRatio || 1;
  const vv = window.visualViewport?.scale ?? 1;
  let k = 1;
  if (host instanceof HTMLElement && host.offsetWidth > 0) {
    const w = host.getBoundingClientRect().width;
    if (w > 0) k = w / host.offsetWidth;
  }
  // มือถือที่ไม่สน meta viewport: index.html ย่อทั้งหน้าด้วย CSS zoom บน <html> แล้วแปลง getBoundingClientRect ÷ zoom
  // (k ข้างบน = 1) → ต้องคูณ zoom เอง ไม่งั้นแคนวาสใหญ่กว่าจอจริงราว 1.6 เท่า (vivo: 3808 แทน 2392 px = FPS ตกเหลือ ~37)
  const z = parseFloat(document.documentElement.style.zoom || '1');
  const zoom = z > 0 && z <= 1 ? z : 1;
  // เครื่องช้า: ลดความละเอียดตาม resScale (gfx.ts) · มีผลภายใน ~1.5 วิ (layout ตรวจซ้ำ)
  return Math.max(0.75, Math.min(2, dpr * vv * k * zoom)) * resScale();
}

/**
 * จอเร็วกว่า 60 Hz: วาดทุก ๆ N เฟรมของจอ (144 → 72, 240 → 60 · 75/90 = ทุกเฟรม) · หารลงตัวเสมอ = จังหวะสม่ำเสมอ ไม่กระตุก
 * dt = ช่วงห่างระหว่างเฟรมของจอ (ค่ากลางที่วัดได้)
 */
export const frameStride = (dt: number): number => Math.max(1, Math.floor(1000 / 60 / dt + 0.1));

export type Stage = {
  THREE: Three;
  renderer: THREE_NS.WebGLRenderer;
  scene: THREE_NS.Scene;
  camera: THREE_NS.OrthographicCamera;
  /** ขนาด host (px) ตอนนี้ */
  W: number;
  H: number;
  /**
   * ตัววาดร่วมเท่านั้น: กรอบที่มีของจริงในเฟรมนี้ (px ของ host) · ตั้งใน frame()
   * = วาด/ล้าง/คัดลอกเฉพาะกรอบนี้ (การ์ดในฉากกินที่ส่วนเล็กของจอ: วาดทั้งจอทุกเฟรม = มือถือเสียแรงเปล่า) · ไม่ตั้ง = ทั้งจอ
   */
  region?: { x: number; y: number; w: number; h: number } | null;
  dispose: () => void;
};

let threeMod: Promise<Three> | null = null;
/** โหลด three.js ครั้งเดียว (ThreeFx ก็ import ตัวเดียวกัน: vite รวมเป็นไฟล์เดียว) */
export const loadThree = (): Promise<Three> => (threeMod ??= import("three"));

/** context หลุดกี่ครั้งในรอบนี้ (มือถือสลับแอป) · เกิน = เลิกใช้ NewGen */
let lostCount = 0;
const MAX_LOST = 2;
/** หลุดแล้วไม่กลับมาภายในเวลานี้ = เลิกใช้ NewGen (กลับ Legacy: การ์ดใน DOM กลับมาแสดง) */
const RESTORE_WAIT_MS = 1500;

/**
 * แคนวาส WebGL ที่ถูกเบราว์เซอร์ตัดทิ้ง (context lost) แสดงเป็นแผ่นสีขาว + ไอคอนหน้าเศร้าที่มุม ทับทั้งกระดาน
 * (ผู้เล่นรายงาน 86.10.1 "บอร์ดบิน": คอมจอกว้าง + S23 Ultra · Chrome ตัดแคนวาสที่เก่าที่สุดเมื่อมี WebGL เกินจำนวนที่ยอม)
 * → ซ่อนแคนวาสทันทีที่หลุด · กลับมา = แสดง + วาดใหม่ · ไม่กลับมาใน RESTORE_WAIT_MS = markNewGenFailed()
 */
export function guardContextLoss(canvas: HTMLCanvasElement, onRestored?: () => void, giveUp = true): () => void {
  let timer = 0;
  const onLost = (e: Event) => {
    e.preventDefault();
    canvas.style.visibility = "hidden";
    if (++lostCount > MAX_LOST) markNewGenFailed();
    if (giveUp) {
      clearTimeout(timer);
      timer = window.setTimeout(markNewGenFailed, RESTORE_WAIT_MS);
    }
  };
  const onBack = () => {
    clearTimeout(timer);
    canvas.style.visibility = "";
    onRestored?.();
  };
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onBack);
  return () => {
    clearTimeout(timer);
    canvas.removeEventListener("webglcontextlost", onLost);
    canvas.removeEventListener("webglcontextrestored", onBack);
  };
}

/**
 * ตัววาด WebGL ตัวเดียวที่ชั้นฉาก (FxMirror) ใช้ร่วมกัน: วาดแล้วคัดลอกภาพลงแคนวาส 2D ของแต่ละชั้น
 * (เดิมชั้นละ context = ฉากใหม่ที่ z ไม่ซ้ำสร้างเพิ่มเรื่อย ๆ ไม่ปล่อยจนจบเกม → เกินจำนวนที่ Chrome ยอม → กระดานถูกตัด = จอขาว)
 */
let shared: { renderer: THREE_NS.WebGLRenderer; lost: boolean } | null = null;
/**
 * shader ที่เคยแปลแล้วต้องไม่ถูกลบ: three.js ลบ program ทันทีที่ไม่มี material ใช้ (dispose ครบทุกตัว)
 * → ฉากถัดไป (ท่าพุ่งโจมตี / เศษสนามพัง) ต้องแปล shader ใหม่กลางฉาก = มือถือค้าง ~100–200 ms ทุกครั้ง (วัดบน vivo V60 Lite)
 * keepShader(mat) ตอนสร้าง · releaseMaterial(mat) แทน mat.dispose(): ตัวแรกของแต่ละ shader ถูกเก็บไว้ (ล้างภาพที่อ้างอยู่) ไม่ dispose
 */
const keptShaders = new Map<string, THREE_NS.ShaderMaterial>();
export function keepShader(mat: THREE_NS.ShaderMaterial): void {
  const k = `${mat.vertexShader}\0${mat.fragmentShader}`;
  if (!keptShaders.has(k)) keptShaders.set(k, mat);
}
export function releaseMaterial(mat: THREE_NS.Material): void {
  const sm = mat as THREE_NS.ShaderMaterial;
  if (sm.isShaderMaterial && keptShaders.get(`${sm.vertexShader}\0${sm.fragmentShader}`) === sm) {
    for (const u of Object.values(sm.uniforms)) if (u.value && (u.value as THREE_NS.Texture).isTexture) u.value = null;
    return;
  }
  mat.dispose();
}

function sharedRenderer(THREE: Three) {
  if (shared) return shared;
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "high-performance" });
  // build จริง: ไม่ถามผลแปล shader (getProgramParameter / InfoLog = รอการ์ดจอแบบหยุดรอ · three.js แนะนำปิดใน production)
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  renderer.setClearColor(0x000000, 0);
  const sh = { renderer, lost: false };
  const cv = renderer.domElement;
  cv.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    sh.lost = true;
  });
  cv.addEventListener("webglcontextrestored", () => {
    sh.lost = false;
    // โปรแกรมเดิมหายไปกับ context: แปลไว้ก่อนใหม่ได้
    warmed.clear();
  });
  shared = sh;
  return sh;
}

/** ฉากที่แปล shader ไว้แล้ว → วัสดุที่เก็บไว้ (ห้าม dispose: three ลบโปรแกรมเมื่อไม่มีวัสดุใช้) */
const warmed = new Map<string, THREE_NS.Material[]>();
/**
 * แปล shader ของฉากที่ใช้ตัววาดร่วมไว้ก่อนฉากจริง (เบื้องหลัง ไม่วาด ไม่ส่งภาพขึ้นการ์ดจอ)
 * build = ใส่ของลง scene / camera แบบเดียวกับฉากจริง (วัสดุ + ชนิด geometry ต้องตรง ไม่งั้นได้คนละโปรแกรม)
 */
export async function warmShared(key: string, build: (THREE: Three, scene: THREE_NS.Scene, camera: THREE_NS.PerspectiveCamera) => void): Promise<void> {
  if (warmed.has(key)) return;
  const THREE = await loadThree();
  const { renderer, lost } = sharedRenderer(THREE);
  if (lost || warmed.has(key)) return;
  const mats: THREE_NS.Material[] = [];
  warmed.set(key, mats);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 60);
  scene.add(camera);
  build(THREE, scene, camera);
  scene.traverse((o) => {
    const m = (o as THREE_NS.Mesh).material as THREE_NS.Material | THREE_NS.Material[] | undefined;
    if (m) for (const x of Array.isArray(m) ? m : [m]) if (!mats.includes(x)) mats.push(x);
  });
  await renderer.compileAsync(scene, camera);
  for (const m of mats) {
    // อ่านรายการ uniform ไว้ด้วย (ไม่งั้นรอการ์ดจออีกรอบตอนฉากเริ่ม) · ทีละวัสดุ คืนตัววาดให้เกมระหว่างกัน
    (renderer.properties.get(m) as { currentProgram?: { getUniforms: () => unknown; getAttributes: () => unknown } }).currentProgram?.getUniforms();
    // ภาพที่สร้างไว้ไม่ต้องใช้แล้ว: ปล่อยอ้างอิง
    const u = (m as THREE_NS.ShaderMaterial).uniforms;
    if (u) for (const v of Object.values(u)) if ((v.value as THREE_NS.Texture | null)?.isTexture) v.value = null;
    await new Promise((ok) => setTimeout(ok, 0));
  }
}

/**
 * สร้างแคนวาสใน host (ขนาดเท่า host · ตาม resize เอง) แล้วเริ่มลูปวาด
 * frame(t, stage): อัปเดตฉาก · คืน true = ต้องวาดเฟรมนี้
 * จอเร็วกว่า 60 Hz = วาดไม่ทุกเฟรม (frameStride) ยกเว้น opts.everyFrame
 * opts.shared: ใช้ตัววาดร่วม (ชั้นฉากที่มีได้หลายชั้น) · ไม่ใส่ = context ของตัวเอง (กระดาน)
 */
export async function createStage(
  host: HTMLElement,
  frame: (t: number, st: Stage) => boolean,
  opts: { shared?: boolean; camera?: THREE_NS.Camera; /** วาดทุกเฟรมของจอ (ชั้นที่ต้องขยับพร้อม DOM: กระดาน / FxMirror) */ everyFrame?: boolean } = {},
): Promise<Stage | null> {
  let THREE: Three;
  try {
    THREE = await loadThree();
  } catch {
    markNewGenFailed();
    return null;
  }
  if (!host.isConnected) return null;
  let renderer: THREE_NS.WebGLRenderer;
  let sh: { renderer: THREE_NS.WebGLRenderer; lost: boolean } | null = null;
  try {
    if (opts.shared) {
      sh = sharedRenderer(THREE);
      renderer = sh.renderer;
    } else {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        premultipliedAlpha: true,
        powerPreference: "high-performance",
      });
      renderer.debug.checkShaderErrors = import.meta.env.DEV;
      renderer.setClearColor(0x000000, 0);
    }
  } catch {
    markNewGenFailed();
    return null;
  }
  let dprNow = effectivePixelRatio(host);
  if (!sh) renderer.setPixelRatio(dprNow);
  // ตัววาดร่วม: แคนวาสของชั้นนี้เป็น 2D (ไม่นับเป็น WebGL) รับภาพที่คัดลอกมา
  const canvas = sh ? document.createElement("canvas") : renderer.domElement;
  const g2 = sh ? canvas.getContext("2d") : null;
  canvas.style.position = "absolute";
  canvas.style.inset = "0";
  canvas.style.pointerEvents = "none";
  host.appendChild(canvas);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, 1, 0, -1, -1000, 1000);
  const st: Stage = {
    THREE,
    renderer,
    scene,
    camera,
    W: 0,
    H: 0,
    dispose: () => {},
  };

  let ratioCheck = 0;
  const layout = (t: number) => {
    // อัตราพิกเซลเปลี่ยน (หมุนจอ / ซูม / ย่อกระดาน) ตรวจทุก ~1.5 วิ (การอ่าน = บังคับคำนวณเลย์เอาต์)
    if (t - ratioCheck > 1500 || host.clientWidth !== st.W) {
      ratioCheck = t;
      const r = effectivePixelRatio(host);
      if (Math.abs(r - dprNow) > 0.05) {
        dprNow = r;
        if (!sh) renderer.setPixelRatio(r);
        st.W = 0;
      }
    }
    const W = host.clientWidth;
    const H = host.clientHeight;
    if (W === st.W && H === st.H) return false;
    st.W = W;
    st.H = H;
    if (sh) {
      canvas.width = Math.max(1, Math.round(W * dprNow));
      canvas.height = Math.max(1, Math.round(H * dprNow));
    } else renderer.setSize(W, H, false);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    // กล้องของผู้เรียกเอง (ฉาก perspective เช่น Cut-in): ผู้เรียกจัดสัดส่วนเองใน frame (อ่าน st.W / st.H)
    if (opts.camera) return true;
    // พิกัดฉาก: x = px จากซ้าย, y = -(px จากบน) (วัตถุใช้ toScene ใน Floor)
    camera.left = 0;
    camera.right = W;
    camera.top = 0;
    camera.bottom = -H;
    camera.updateProjectionMatrix();
    return true;
  };
  layout(0);

  /** กรอบที่วาดไว้เฟรมก่อน (px ของแคนวาส) · null = ทั้งจอ */
  let prevRect: [number, number, number, number] | null = null;
  const draw = () => {
    if (!sh) {
      renderer.render(scene, opts.camera ?? camera);
      return;
    }
    if (!g2) return;
    if (prevRect) g2.clearRect(prevRect[0], prevRect[1], prevRect[2], prevRect[3]);
    else g2.clearRect(0, 0, canvas.width, canvas.height);
    if (sh.lost) return;
    // ตัววาดร่วม: ตั้งขนาดตามชั้นนี้ → วาด → คัดลอก (ภายในงานเดียวกัน = ยังอ่านภาพได้โดยไม่ต้อง preserveDrawingBuffer)
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    if (size.x !== canvas.width || size.y !== canvas.height) {
      renderer.setPixelRatio(1);
      renderer.setSize(canvas.width, canvas.height, false);
    }
    const rg = st.region;
    if (!rg) {
      renderer.render(scene, opts.camera ?? camera);
      g2.drawImage(renderer.domElement, 0, 0);
      prevRect = null;
      return;
    }
    // เฉพาะกรอบ: ล้างกรอบเฟรมก่อน (ส่วนที่เหลือของแคนวาสว่างอยู่แล้ว) · วาดด้วย scissor · คัดลอกเฉพาะกรอบ
    const k = canvas.width / Math.max(1, st.W);
    const x0 = Math.max(0, Math.floor(rg.x * k) - 2);
    const y0 = Math.max(0, Math.floor(rg.y * k) - 2);
    const x1 = Math.min(canvas.width, Math.ceil((rg.x + rg.w) * k) + 2);
    const y1 = Math.min(canvas.height, Math.ceil((rg.y + rg.h) * k) + 2);
    if (x1 <= x0 || y1 <= y0) {
      prevRect = [0, 0, 0, 0];
      return;
    }
    renderer.setScissorTest(true);
    renderer.setScissor(x0, canvas.height - y1, x1 - x0, y1 - y0);
    renderer.render(scene, opts.camera ?? camera);
    renderer.setScissorTest(false);
    g2.drawImage(renderer.domElement, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
    prevRect = [x0, y0, x1 - x0, y1 - y0];
  };

  let raf = 0;
  let alive = true;
  let lost = false;
  let prevT = 0;
  let tickN = 0;
  let stride = 1;
  let gaps: number[] = [];
  const loop = (t: number) => {
    if (!alive) return;
    raf = requestAnimationFrame(loop);
    if (lost || document.hidden) return;
    if (!opts.everyFrame) {
      if (prevT) gaps.push(t - prevT);
      prevT = t;
      if (gaps.length >= 20) {
        stride = frameStride(Math.max(1, gaps.sort((a, b) => a - b)[10]!));
        gaps = [];
      }
      if (++tickN % stride !== 0) return;
    }
    const resized = layout(t);
    if (frame(t, st) || resized) draw();
  };
  raf = requestAnimationFrame(loop);

  // context ของตัวเองหลุด = ซ่อนแผ่นขาว · กลับมา = วาดใหม่ทั้งฉาก (st.W = 0 → layout ถือว่าเปลี่ยนขนาด)
  const unguard = sh
    ? () => {}
    : guardContextLoss(canvas, () => {
        lost = false;
        st.W = 0;
      });
  if (!sh) canvas.addEventListener("webglcontextlost", () => (lost = true));

  st.dispose = () => {
    alive = false;
    cancelAnimationFrame(raf);
    unguard();
    scene.traverse((o) => {
      const m = o as THREE_NS.Mesh;
      m.geometry?.dispose();
      const mat = m.material as
        THREE_NS.Material | THREE_NS.Material[] | undefined;
      (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose());
    });
    // ตัววาดร่วมใช้ต่อในชั้นอื่น/เกมหน้า: ไม่ปิด
    if (!sh) renderer.dispose();
    canvas.remove();
  };
  return st;
}

/**
 * NewGen (แผน docs/plans/threejs-board/): แคนวาส WebGL ของ three.js ที่วางทับ/ใต้กระดาน DOM
 * - กล้อง orthographic: 1 หน่วย = 1 px ของกรอบที่วาง (host) · แกน y ลงล่าง (ตรงกับ getBoundingClientRect)
 * - three.js โหลดแบบ lazy · สร้าง WebGL ไม่ได้ / context หลุดซ้ำ = markNewGenFailed() → แอปกลับไปใช้ Legacy เอง
 * - ลูปวาดเรียก frame(t) ทุกเฟรมขณะแท็บเปิดอยู่ · frame คืน false = ฉากไม่เปลี่ยน ข้ามการวาดเฟรมนั้น (ประหยัดแบต)
 */
import type * as THREE_NS from "three";
import { markNewGenFailed } from "../../gfx";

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
  return Math.max(0.75, Math.min(2, dpr * vv * k * zoom));
}

export type Stage = {
  THREE: Three;
  renderer: THREE_NS.WebGLRenderer;
  scene: THREE_NS.Scene;
  camera: THREE_NS.OrthographicCamera;
  /** ขนาด host (px) ตอนนี้ */
  W: number;
  H: number;
  dispose: () => void;
};

let threeMod: Promise<Three> | null = null;
/** โหลด three.js ครั้งเดียว (ThreeFx ก็ import ตัวเดียวกัน: vite รวมเป็นไฟล์เดียว) */
export const loadThree = (): Promise<Three> => (threeMod ??= import("three"));

/** context หลุดกี่ครั้งในรอบนี้ (มือถือสลับแอป) · เกิน = เลิกใช้ NewGen */
let lostCount = 0;
const MAX_LOST = 2;

/**
 * สร้างแคนวาสใน host (ขนาดเท่า host · ตาม resize เอง) แล้วเริ่มลูปวาด
 * frame(t, stage): อัปเดตฉาก · คืน true = ต้องวาดเฟรมนี้
 */
export async function createStage(
  host: HTMLElement,
  frame: (t: number, st: Stage) => boolean,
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
  try {
    renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
      powerPreference: "high-performance",
    });
  } catch {
    markNewGenFailed();
    return null;
  }
  renderer.setClearColor(0x000000, 0);
  let dprNow = effectivePixelRatio(host);
  renderer.setPixelRatio(dprNow);
  const canvas = renderer.domElement;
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
    // อัตราพิกเซลเปลี่ยน (หมุนจอ / ซูม / ย่อกระดาน) ตรวจทุก ~0.5 วิ
    if (t - ratioCheck > 500) {
      ratioCheck = t;
      const r = effectivePixelRatio(host);
      if (Math.abs(r - dprNow) > 0.05) {
        dprNow = r;
        renderer.setPixelRatio(r);
        st.W = 0;
      }
    }
    const W = host.clientWidth;
    const H = host.clientHeight;
    if (W === st.W && H === st.H) return false;
    st.W = W;
    st.H = H;
    renderer.setSize(W, H, false);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    // พิกัดฉาก: x = px จากซ้าย, y = -(px จากบน) (วัตถุใช้ toScene ใน Floor)
    camera.left = 0;
    camera.right = W;
    camera.top = 0;
    camera.bottom = -H;
    camera.updateProjectionMatrix();
    return true;
  };
  layout(0);

  let raf = 0;
  let alive = true;
  let lost = false;
  const loop = (t: number) => {
    if (!alive) return;
    raf = requestAnimationFrame(loop);
    if (lost || document.hidden) return;
    const resized = layout(t);
    if (frame(t, st) || resized) renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(loop);

  const onLost = (e: Event) => {
    e.preventDefault();
    lost = true;
    if (++lostCount > MAX_LOST) markNewGenFailed();
  };
  const onRestored = () => {
    lost = false;
  };
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);

  st.dispose = () => {
    alive = false;
    cancelAnimationFrame(raf);
    canvas.removeEventListener("webglcontextlost", onLost);
    canvas.removeEventListener("webglcontextrestored", onRestored);
    scene.traverse((o) => {
      const m = o as THREE_NS.Mesh;
      m.geometry?.dispose();
      const mat = m.material as
        THREE_NS.Material | THREE_NS.Material[] | undefined;
      (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose());
    });
    renderer.dispose();
    canvas.remove();
  };
  return st;
}

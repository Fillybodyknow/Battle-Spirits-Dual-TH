/**
 * แปล shader ของฉาก Cut-in / ON STAGE! ไว้ก่อนฉากแรก (Shader Warm-up)
 * - เดิมแปลตอนฉากเริ่ม = ครั้งแรกของแต่ละสีค้าง 70–430 ms (วัด 2026-12-26 บน Iris Xe · เวลาเกือบทั้งหมดคือรอการ์ดจอแปล shader)
 * - สร้างฉากของธีมนั้นแบบไม่วาด → แปลเบื้องหลังด้วยตัววาดร่วม (warmShared ใน Stage.ts) แล้วเก็บวัสดุไว้ = ฉากจริงใช้โปรแกรมเดิม ไม่แปลซ้ำ
 * - ธีม = เฉพาะสีของการ์ด X-Rare ขึ้นไปที่อยู่ในเกมนี้ · ทำทีละธีมตอนไม่มีฉากเล่น (ตัวเรียก = FxLayer ใน Fx.tsx)
 * - ธีมใหม่ใน THEMES_3D ได้เอง · วัสดุที่สร้างทีหลังใน frame() (ไม่ใช่ตอน build) ไม่ถูกแปลไว้
 */
import { holdProbe } from '../../gfx';
import { CARD_H, CARD_W, FULL_CROP, FULL_FADE, FULL_H, FULL_ROUND, makeBackdrop, makeCard, makeCutout, makeFlash, makeGlow, makeRainbow, makeTextures, rng } from './cutinKit';
import { THEMES_3D } from './cutinThemes';
import { stageMaterials } from './OnStage3D';
import { warmShared } from './Stage';

/** ภาพใส 1×1 (ไม่ต้องโหลดภาพการ์ดจริงเพื่อแปล shader) */
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/** theme = คีย์ของ THEMES_3D · 'onstage' = ของที่ฉาก ON STAGE! มีเพิ่มจากธีมไอดอล */
export async function warmCutIn(theme: string): Promise<void> {
  const th = THEMES_3D[theme === 'onstage' ? 'idol' : theme];
  if (!th) return;
  const release = holdProbe();
  try {
    await warmShared(`cutin:${theme}`, (THREE, scene, camera) => {
      const tex = makeTextures(THREE);
      const back = makeBackdrop(THREE, th.back, th.edge);
      const flash = makeFlash(THREE, th.flash);
      camera.add(back.mesh, flash.mesh);
      const glow = makeGlow(THREE, tex.soft, th.glow, 3.6);
      const card = theme === 'onstage' ? makeCard(THREE, BLANK, BLANK, th.rim) : makeCutout(THREE, BLANK, th.rim, FULL_CROP, FULL_FADE, FULL_H, FULL_ROUND);
      scene.add(glow.mesh, card.mesh, makeRainbow(THREE, tex.soft).group);
      if (theme === 'onstage') for (const mat of Object.values(stageMaterials(THREE))) scene.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat));
      th.build({ THREE, scene, camera, tex, r: rng(1), dur: 3000, S: 1000, special: true, n: (full) => full, frame: () => ({ hw: CARD_W / 2, hh: CARD_H / 2, cy: 0 }) });
    });
  } catch {
    // แปลไว้ก่อนไม่ได้ = ฉากแปลเองตอนเริ่มแบบเดิม
  } finally {
    release();
  }
}

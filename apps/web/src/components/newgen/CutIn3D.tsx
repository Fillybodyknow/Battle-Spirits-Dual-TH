/**
 * Cut-in อัญเชิญ X-Rare แบบ NewGen: ฉาก 3 มิติทึบเต็มฉาก (การ์ดมีความหนา + กล้องจริง + พื้น + อนุภาคหน้า/หลังการ์ด)
 * - ธีมประจำสีเดิมของ Legacy (Fx.tsx CutInTheme) แต่วาดใหม่ใน WebGL: cutinThemes.ts · ของที่ทุกธีมใช้: cutinKit.ts
 * - เวลาเท่าแบบเดิม (CUTIN_MS · ทุบที่ CUTIN_SLAM) · ป้ายชื่อ/แถบดำ/คลิกข้าม = DOM ของ SummonCutIn เหมือนเดิม
 * - วาดผ่านตัววาด WebGL ร่วม (createStage shared) = ไม่เพิ่ม context · สร้างไม่ได้ = onFail → SummonCutIn กลับไปฉาก Legacy
 * - ท้ายฉากการ์ดยุบลงกลางจอ (การ์ดบินลงสนามรับช่วงต่อจาก boardCenter เหมือนเดิม)
 */
import { performance } from '../../fxClock';
import { foilTick, sceneFoil, sceneFoilT } from "./foilShader";
import { useEffect, useRef } from "react";
import { ART_CROP, ART_FADE, ART_H, CARD_H, CARD_W, clamp01, easeIn, easeInOut, easeOut, FULL_CROP, FULL_FADE, FULL_H, FULL_ROUND, makeBackdrop, makeCard, makeCutout, makeFlash, makeGlow, makeRainbow, makeTextures, rng, span } from "./cutinKit";
import { createStage, loadThree, type Stage } from "./Stage";
import { SLAM_FIRE, THEMES_3D } from "./cutinThemes";

/** ธีมที่มีแบบ NewGen แล้ว (ที่เหลือใช้ฉาก Legacy) */
export const hasCutIn3D = (theme: string | null): boolean => !!theme && !!THEMES_3D[theme];

const FOV = 34;
/** ตำแหน่งกล้องตอนค้าง: การ์ดสูงราว 54% ของจอ (เท่าแบบเดิม 54vh) */
const CAM_DIST = 3.2;
const CAM_Y = 0.16;
/** การ์ดอยู่เหนือกลางจอเล็กน้อย (ป้ายชื่ออยู่ใต้การ์ด: ช่องว่างใน SummonCutIn) */
const LOOK_Y = -0.17;
/** ตำแหน่งแนวตั้งของแผ่นภาพวาดครึ่งบน (หน่วยโลก) */
// ขอบบนคงที่ (~0.535) · ART_H 1.22 + ครอปถึง 0.6 = ยาวลงล่างจนคลุมกรอบล่าง ความกว้างเท่าเดิม (เจ้าของโปรเจกต์ 2026-12-18)
export const ART_Y = -0.075;
/** การ์ดเต็มใบ (แผ่นภาพจางขอบแบบภาพวาดครึ่งบน · FULL_CROP): เลื่อนลง ไม่ชนขอบบนจอ · ป้ายชื่อเลื่อนลงตาม (SummonCutIn) */
export const FULL_Y = -0.12;

export function CutIn3D({ theme, thumb, art, cutout, artCrop, foil, dur, slam, special, rich, seed, onFail }: {
  theme: string;
  thumb?: string;
  art?: string;
  /** ภาพตัวละครตัดพื้นหลัง (assets/images/cutin) · มี = ใช้แทนการ์ดเต็มใบ */
  cutout?: string;
  /** ใช้เฉพาะภาพวาดครึ่งบนของการ์ด (ตัดกล่องข้อความ) แทนการ์ดเต็มใบ */
  artCrop?: boolean;
  /** ใบนี้เป็นฟอย */
  foil?: string | undefined;
  dur: number;
  slam: number;
  special: boolean;
  rich: boolean;
  seed: number;
  onFail: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current;
    const th = THEMES_3D[theme];
    if (!el || !th) return onFail();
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
      const S = dur * slam;
      const r = rng(seed);
      const q = rich ? 1 : 0.45;
      const tex = makeTextures(THREE);
      const back = makeBackdrop(THREE, th.back, th.edge);
      if (th.backAlpha) [back.u.uA.value, back.u.uAE.value] = th.backAlpha;
      const card = cutout ? makeCutout(THREE, cutout, th.rim) : artCrop && (art ?? thumb) ? makeCutout(THREE, (art ?? thumb)!, th.rim, ART_CROP, ART_FADE, ART_H) : art ?? thumb ? makeCutout(THREE, (art ?? thumb)!, th.rim, FULL_CROP, FULL_FADE, FULL_H, FULL_ROUND) : makeCard(THREE, thumb, art, th.rim);
      Object.assign(card.u, sceneFoil(foil));
      const glow = makeGlow(THREE, tex.soft, th.glow, 3.6);
      glow.mesh.position.set(0, 0.05, -0.6);
      const flash = makeFlash(THREE, th.flash);
      camera.add(flash.mesh);
      const rainbow = special ? makeRainbow(THREE, tex.soft) : null;
      // ฉากหลังติดกล้อง (ภาพแบน ไม่ขยับตามมุมกล้อง)
      back.mesh.position.set(0, 0, -12);
      camera.add(back.mesh);
      scene.add(glow.mesh, card.mesh);
      card.u.uBurn.value.set(th.reveal.burn);
      card.u.uChar.value = th.reveal.char;
      if (rainbow) scene.add(rainbow.group);
      card.u.uMode.value = th.reveal.mode === "water" ? 1 : th.reveal.mode === "ice" ? 2 : 0;
      // ขนาดภาพการ์ดให้ธีม (แผ่นภาพ = PlaneGeometry ที่เปลี่ยนตามภาพหลังโหลด · การ์ดเต็มใบ = ขนาดการ์ด)
      const baseY0 = cutout ? 0 : artCrop ? ART_Y : FULL_Y;
      const frameSize = () => {
        const p = (card.mesh.geometry as { parameters?: { width?: number; height?: number } }).parameters;
        return p?.width && p.height ? { hw: p.width / 2, hh: p.height / 2, cy: baseY0 } : { hw: CARD_W / 2, hh: CARD_H / 2, cy: baseY0 };
      };
      const run = th.build({ THREE, scene, camera, tex, r, dur, S, special, n: (full) => Math.max(1, Math.round(full * q)), frame: frameSize });
      cleanups.push(() => {
        run.dispose();
        tex.dispose();
        card.dispose();
      });
      // ภาพวาดครึ่งบน: แผ่นกว้างกว่าการ์ด → เลื่อนลง ไม่ชนขอบบนจอ (ป้ายชื่อเลื่อนลงตาม: SummonCutIn)
      const baseY = cutout ? 0 : artCrop ? ART_Y : FULL_Y;
      // จังหวะโผล่/กระแทกของธาตุ (cutinThemes SlamStyle) · พิเศษ = สั่นนาน/แรงขึ้น
      const sl = th.slam ?? SLAM_FIRE;
      const shakeMs = sl.shake.ms * (special ? 1.2 : 1);
      const shakeAmp = sl.shake.amp * (special ? 1.45 : 1);
      const kick = (after: number) => {
        const k = sl.kick;
        if (!k) return 0;
        if (k.osc > 0) return Math.exp(-after / k.ms) * Math.sin(after * k.osc);
        const f = after / k.ms;
        return f * Math.exp(1 - f);
      };
      const end = dur * 0.86;
      frame = (t, dt, W, H) => {
        card.u.uFoilT.value = sceneFoilT(t, S);
        if (W > 0 && H > 0 && Math.abs(camera.aspect - W / H) > 1e-4) {
          camera.aspect = W / H;
          camera.updateProjectionMatrix();
          // แสงวาบติดกล้องต้องคลุมทั้งจอ
          const hh = 0.1 * Math.tan(((FOV / 2) * Math.PI) / 180) * 2.2;
          flash.mesh.scale.set(hh * camera.aspect, hh, 1);
        }
        const after = t - S;
        const fx = run.frame(t, dt);
        card.u.uTime.value = t;
        // น้ำ: ผิวน้ำแตกเป็นภาพจริงตอนทุบ (ไม่ใช่น้ำ = 1 เสมอ)
        card.u.uBreak.value = card.u.uMode.value > 0.5 ? (after < 0 ? 0 : span(after, 0, 260)) : 1;

        // ---------------------------------------------------- การ์ด
        // ชาร์จ (ก่อตัวจากธาตุ): การ์ดรออยู่กลางฉากเป็นกรอบเรือง → ภาพเผยจากขอบเข้าหากลาง (ธีมใส่พลังธาตุรอบ ๆ) · ทุบ = ภาพครบ + เด้งเข้าหากล้อง
        const m = card.mesh;
        let sc = 1;
        let sx = 1;
        let sy = 1;
        let bright = 1;
        let op = 1;
        if (after < 0) {
          const c = t / S;
          // ไม่มีเส้นกรอบเรือง (เจ้าของโปรเจกต์ 2026-12-18) · ภาพเกิดจากกลางอย่างเดียว
          card.u.uFrame.value = 0;
          // เผยเร็วขึ้น (เดิม 0.25–1 แบบเร่ง) ให้เห็นท่าโผล่ของธาตุตลอดทาง
          const rv = span(c, 0.1, 0.82);
          card.u.uReveal.value = rv * rv * (3 - 2 * rv);
          // ท่าโผล่ของธาตุ (ใกล้ทุบ = เข้าหาระยะ -0.2 → 0 ของเดิม)
          const f = sl.emerge(c, t);
          m.position.set(f.x ?? 0, baseY + (f.y ?? 0), -0.2 * (1 - c) + (f.z ?? 0));
          m.rotation.set(f.rx ?? 0, f.ry ?? 0, f.rz ?? 0);
          sx = f.sx ?? 1;
          sy = f.sy ?? 1;
          sc = 0.96 + 0.04 * c;
          op = 1;
          bright = 1.3;
        } else {
          card.u.uReveal.value = 1;
          card.u.uFrame.value = 0;
          // เด้งหลังทุบ (เท่าคีย์เฟรมเดิม fx-ci-card: 0.88 → 1.08 → 0.98 → 1.02 → 1)
          const a = after / dur;
          const keys = sl.keys;
          sc = 1;
          for (let i = 0; i < keys.length - 1; i++) {
            const [ka, va] = keys[i]!;
            const [kb, vb] = keys[i + 1]!;
            if (a >= ka && a <= kb) sc = va + (vb - va) * easeInOut((a - ka) / (kb - ka));
          }
          bright = 1 + sl.bright[0] * Math.exp(-after / sl.bright[1]);
          const hold = span(t, S, end);
          const kv = kick(after);
          const kk = sl.kick;
          m.position.set((kk?.x ?? 0) * kv, baseY + 0.018 * Math.sin(t * 0.0022) * hold, (kk?.z ?? 0) * kv);
          m.rotation.set(0, -0.06 + 0.12 * easeInOut(hold), (sl.steady ? 0 : 0.012 * Math.exp(-after / 200) * Math.sin(after * 0.05)) + (kk?.rz ?? 0) * kv);
          if (t > end) {
            const o = span(t, end, dur);
            sc *= 1 - 0.18 * easeIn(o);
            op = 1 - o;
            bright += 0.8 * o;
          }
        }
        m.scale.set(sc * sx, sc * sy, sc);
        card.u.uBright.value = bright;
        card.u.uOp.value = op;
        card.u.uRimAmt.value = fx.rim;
        // แสงปาดหน้าการ์ดหลังทุบ (ครั้งเดียว · XX/XV มีรอบทอง)
        card.u.uSheen.value = after < 0 ? -2 : -0.4 + (after / 600) * 1.9;
        if (special && t > dur * 0.55 && t < dur * 0.55 + 700) {
          card.u.uSheen.value = -0.4 + ((t - dur * 0.55) / 700) * 1.9;
          card.u.uSheenCol.value.set(0xfde047);
        }

        // ---------------------------------------------------- กล้อง
        // ชาร์จ: เลื่อนกล้องเข้าหาการ์ดตรง ๆ · ค้าง: ส่ายช้า (เห็นความหนาการ์ด/ระยะลึกของอนุภาค) · ทุบ: สั่นแรงแล้วจางลง
        // ค้าง = ซูมเข้าช้าต่อเนื่องจนจบ (ตามคลิปอ้างอิง) · ส่ายน้อย (ฉากหลังแบน)
        const swing = (special ? 0.09 : 0.06) * (easeInOut(span(t, S, dur)) - 0.5);
        const pull = after < 0 ? 1 - easeOut(t / S) : 0;
        const dist = CAM_DIST + 0.75 * pull - 0.38 * easeOut(span(t, S, dur));
        let cx = Math.sin(swing) * dist;
        let cy = CAM_Y + 0.12 * pull;
        const cz = Math.cos(swing) * dist;
        let roll = 0;
        if (after >= 0 && after < shakeMs) {
          const k = (1 - after / shakeMs) ** 2 * shakeAmp;
          const sh = sl.shake;
          cx += k * sh.ax * Math.sin(after * sh.fx);
          cy += k * sh.ay * Math.sin(after * sh.fy + 1.7);
          roll = k * sh.roll * Math.sin(after * sh.fx * 0.82 + 0.5);
        }
        camera.position.set(cx, cy, cz);
        camera.lookAt(0, LOOK_Y, 0);
        camera.rotateZ(roll);

        // ---------------------------------------------------- ฉากหลัง / แสง / รุ้ง
        back.u.uAmt.value = (0.35 + 0.65 * clamp01(t / S)) * (1 - 0.6 * span(t, end, dur));
        back.u.uPulse.value = after >= 0 ? 0.7 * Math.exp(-after / 220) : 0;
        glow.mat.opacity = (th.glowAmt ?? 1) * (after < 0 ? 0.4 * (t / S) : 0.55 + 0.45 * Math.exp(-after / 300)) * (1 - span(t, end, dur)) * (0.85 + 0.15 * Math.sin(t * 0.013));
        flash.mat.opacity = (after >= 0 ? sl.flash[0] * Math.exp(-after / sl.flash[1]) : 0.15 * span(t, S * 0.7, S)) + (fx.flash ?? 0);
        if (rainbow) {
          rainbow.group.rotation.z = t * 0.00025;
          const a = after < 0 ? 0 : 0.5 * span(after, 0, 300) * (1 - span(t, end, dur));
          rainbow.mats.forEach((mm, i) => (mm.opacity = a * (0.6 + 0.4 * Math.sin(t * 0.004 + i))));
        }
      };
    })();
    return () => {
      dead = true;
      cleanups.forEach((f) => f());
      st?.dispose();
    };
    // ฉากเดียวต่อการ์ดหนึ่งใบ (ไม่สร้างใหม่ระหว่างฉาก)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <div ref={host} className="pointer-events-none absolute inset-0" />;
}


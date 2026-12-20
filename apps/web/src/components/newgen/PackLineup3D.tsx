/**
 * เลือกซองก่อนเปิด (เปิดหลายซอง): ซองลอยเป็นวงรอบแท่นผนึก (ธีม packAltar.ts · เจ้าของโปรเจกต์ 2026-12-20 แทนแถวซองยืนบนเวที)
 * เหนือซองแต่ละใบมีคอร์บอกระดับที่เห็น (ฟ้า / ทอง / รุ้ง · บทลุ้นอาจซ่อนระดับจริงไว้)
 * ปัดซ้าย-ขวา / ล้อเมาส์ = หมุนวง · แตะซอง = เปิดซองนั้นก่อน · open (เพิ่มค่า) = เปิดซองที่อยู่หน้าสุด · ไม่แตะเลย = วงหมุนช้า ๆ เอง
 * เลือกแล้ว: ซองอื่นจมลงวงเวท · ซองที่เลือกลอยมากลางแท่น (ท่าเดียวกับต้นฉาก PackOpen3D) → onPick(index)
 */
import { useEffect, useRef } from 'react';
import type * as THREE_NS from 'three';
import { sfx } from '../../sfx';
import { easeInOut, easeOut, makeTextures, rng, span, Sprites } from './cutinKit';
import { ALTAR_CAM, CHAMBER_FRAG, type Core, CORE_ABOVE, CORE_HINT, makeAltar, makeCore, PACK_S } from './packAltar';
import { CAM_DIST, FOV, logoTexture, makePack, PW, tierColors, VERT } from './packMesh';
import { createStage, loadThree, type Stage } from './Stage';

export function PackLineup3D({ packs, set, cover, color, color2, cardCount, open, onPick, onFail }: {
  /** ระดับที่เห็นของแต่ละซอง (บทลุ้น: ซองดีอาจซ่อนไว้ · rank 0 C … 5 XX) · null = เปิดไปแล้ว (ไม่แสดง) */
  packs: (number | null)[];
  set: string;
  cover?: string;
  color: string;
  color2: string;
  cardCount: number;
  /** เพิ่มค่า = เปิดซองแรกที่เหลือ */
  open: number;
  onPick: (index: number) => void;
  onFail: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const openRef = useRef(open);
  const openSeen = useRef(open);
  openRef.current = open;
  const cb = useRef({ onPick, onFail });
  cb.current = { onPick, onFail };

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
      cleanups.push(() => {
        tex.dispose();
        bag.forEach((t) => t.dispose());
      });
      const tanH = Math.tan(((FOV / 2) * Math.PI) / 180);
      const visH = 2 * CAM_DIST * tanH;
      const bestAll = Math.max(0, ...packs.map((p) => p ?? 0));
      const tc = tierColors(bestAll);
      const bgU = { uCol: { value: new THREE.Color(tc.cloud) }, uLineCol: { value: new THREE.Color(tc.line) }, uRb: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1 }, uLines: { value: 0 }, uDim: { value: 0 }, uBurst: { value: 0 } };
      const bg = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: bgU, vertexShader: VERT, fragmentShader: CHAMBER_FRAG, depthWrite: false, depthTest: false }));
      bg.position.z = -20;
      bg.renderOrder = -10;
      camera.add(bg);
      const altar = makeAltar(THREE, scene, tex.soft, bag, r);
      const dust = new Sprites(THREE, tex.soft, 60, true, -6);
      scene.add(dust.mesh);
      let dustAcc = 0;

      const logo = logoTexture(THREE, set, cardCount);
      bag.push(logo);
      type P = { idx: number; mesh: ReturnType<typeof makePack>; core: Core; hover: number };
      const live = packs.map((rank, idx) => ({ rank, idx })).filter((p) => p.rank != null) as { rank: number; idx: number }[];
      const items: P[] = live.map(({ rank, idx }) => {
        const mesh = makePack(THREE, { set, count: cardCount, color, color2, cover, logo, bag });
        scene.add(mesh.group);
        mesh.group.children.forEach((c) => (c.userData.idx = idx));
        const core = makeCore(THREE, scene, altar.coreTex, tex.soft);
        core.tint(rank >= 4 ? 0xff9be0 : rank >= 3 ? CORE_HINT[1] : CORE_HINT[0], rank >= 4);
        return { idx, mesh, core, hover: 0 };
      });
      const N = items.length;
      const STEP = (Math.PI * 2) / Math.max(1, N);
      let aspect = 1;
      /** มุมหมุนของวง: ซองที่ i อยู่หน้าสุดเมื่อ spin = -i·STEP */
      let spin = 0;
      let spinTo = 0;
      let touched = false;
      const frontIdx = () => ((Math.round(-spinTo / STEP) % N) + N) % N;

      // ---------------------------------------------------------------- อินพุต
      const ray = new THREE.Raycaster();
      const ndc = (e: PointerEvent) => {
        const b = el.getBoundingClientRect();
        return new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
      };
      const hit = (e: PointerEvent): number | null => {
        ray.setFromCamera(ndc(e), camera);
        const h = ray.intersectObjects(
          items.flatMap((it) => it.mesh.group.children),
          false,
        )[0];
        return h ? (h.object.userData.idx as number) : null;
      };
      let hoverIdx: number | null = null;
      let pickAt = -1;
      let picked: P | null = null;
      let pickSent = false;
      const ptr = { x: 0, y: 0, in: false };
      let drag: { x: number; from: number; moved: boolean; hit: number | null } | null = null;
      const pick = (idx: number) => {
        if (pickAt >= 0) return;
        picked = items.find((it) => it.idx === idx) ?? null;
        if (!picked) return;
        pickAt = now;
        altar.pulse(now);
        sfx('packPick');
      };
      const move = (e: PointerEvent) => {
        const v = ndc(e);
        ptr.x = v.x;
        ptr.y = v.y;
        ptr.in = true;
        if (drag && pickAt < 0) {
          const dx = e.clientX - drag.x;
          if (Math.abs(dx) > 8) drag.moved = true;
          if (drag.moved) {
            touched = true;
            // ลากเต็มความกว้าง ~ ครึ่งวง (มุมเพิ่ม = ซองเลื่อนไปทางซ้ายของผู้ดู)
            spinTo = drag.from - (dx / Math.max(1, el.clientWidth)) * Math.PI * 1.3;
          }
        }
        hoverIdx = pickAt < 0 && !drag?.moved ? hit(e) : null;
        el.style.cursor = drag?.moved ? 'grabbing' : hoverIdx != null ? 'pointer' : 'grab';
      };
      const down = (e: PointerEvent) => {
        drag = { x: e.clientX, from: spinTo, moved: false, hit: hit(e) };
        el.setPointerCapture(e.pointerId);
      };
      const snap = () => (spinTo = Math.round(spinTo / STEP) * STEP);
      const up = () => {
        const d = drag;
        drag = null;
        if (!d || pickAt >= 0) return;
        if (d.moved) {
          snap();
          sfx('packSpin');
        } else if (d.hit != null) pick(d.hit);
      };
      const wheel = (e: WheelEvent) => {
        if (pickAt >= 0 || Math.abs(e.deltaY) + Math.abs(e.deltaX) < 4) return;
        touched = true;
        spinTo = Math.round(spinTo / STEP) * STEP - Math.sign(e.deltaY || e.deltaX) * STEP;
        sfx('packSpin');
      };
      const leave = () => {
        ptr.in = false;
        hoverIdx = null;
      };
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', leave);
      el.addEventListener('wheel', wheel, { passive: true });
      cleanups.push(() => {
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerdown', down);
        el.removeEventListener('pointerup', up);
        el.removeEventListener('pointercancel', up);
        el.removeEventListener('pointerleave', leave);
        el.removeEventListener('wheel', wheel);
      });

      let now = 0;
      const PICK_MS = 750;
      frame = (t, dt, W, H) => {
        now = t;
        if (W > 0 && H > 0 && Math.abs(camera.aspect - W / H) > 1e-4) {
          camera.aspect = W / H;
          aspect = camera.aspect;
          camera.updateProjectionMatrix();
          const bh = 20 * tanH * 2.1;
          bg.scale.set(bh * camera.aspect, bh, 1);
          bgU.uAspect.value = camera.aspect;
        }
        bgU.uTime.value = t;
        if (openRef.current !== openSeen.current) {
          openSeen.current = openRef.current;
          const f = items[frontIdx()];
          if (f) pick(f.idx);
        }
        dustAcc += (dt / 1000) * 6;
        while (dustAcc >= 1) {
          dustAcc--;
          const vh = 2 * 4 * tanH;
          dust.add({ x: (r() * 2 - 1) * vh * aspect * 0.5, y: -vh * 0.4, z: -1 - r() * 1.5, vy: 0.08 + 0.12 * r(), life: 6000, s0: 0.02 + 0.03 * r(), s1: 0.01, ramp: [[0.8, 0.8, 1, 0], [0.8, 0.8, 1, 0.8], [0.8, 0.8, 1, 0.5], [0.8, 0.8, 1, 0]], wob: 0.3 });
        }
        const pt = pickAt >= 0 ? t - pickAt : -1;
        // ไม่แตะเลย = วงหมุนช้า ๆ · แตะแล้วหยุดที่ซองหน้าสุด
        if (!touched && pt < 0 && N > 1) spinTo -= dt * 0.00011;
        spin += (spinTo - spin) * Math.min(1, dt / 110);
        const rx = Math.min(1.5, visH * aspect * 0.42);
        const rz = 1.15;
        const depth: { it: P; z: number }[] = [];
        items.forEach((it, i) => {
          const intro = easeOut(span(t, 45 * i, 45 * i + 620));
          it.hover += ((hoverIdx === it.idx ? 1 : 0) - it.hover) * Math.min(1, dt / 90);
          const a = Math.PI / 2 - (spin + i * STEP) - (1 - intro) * 1.6;
          const near = 0.5 + 0.5 * Math.sin(a);
          let x = Math.cos(a) * rx * (0.35 + 0.65 * intro);
          let z = -0.75 + Math.sin(a) * rz;
          let s = 0.4 + 0.1 * near + 0.03 * it.hover;
          let y = 0.02 + 0.22 * (1 - near) + 0.035 * Math.sin(t * 0.0013 + i * 1.9) + 0.04 * it.hover - (1 - intro) * 0.5;
          let op = intro;
          let coreOp = intro;
          if (pt >= 0) {
            const k = easeInOut(span(pt, 120, PICK_MS));
            if (it === picked) {
              x += (0 - x) * k;
              y += (0.03 - y) * k;
              z += (0 - z) * k;
              s += (PACK_S - s) * k;
            } else {
              // ซองอื่นจมลงวงเวทกลางแท่น (ย่อ + จาง)
              const q = easeInOut(span(pt, i * 22, i * 22 + 420));
              x += (0 - x) * q;
              y += (-0.66 - y) * q;
              z += (-0.2 - z) * q;
              s *= 1 - 0.9 * q;
              op *= 1 - span(q, 0.55, 1);
              coreOp = op;
            }
          }
          it.mesh.group.position.set(x, y, z);
          it.mesh.group.scale.setScalar(s);
          it.mesh.group.rotation.set(0, pt < 0 ? -x * 0.12 + (ptr.in ? ptr.x * 0.1 * it.hover : 0) : 0, 0);
          const shade = 0.55 + 0.45 * near;
          it.mesh.parts.forEach((u) => {
            u.uTime.value = t;
            u.uTilt.value.set(ptr.x * 0.4 + x * 0.3, ptr.y * 0.3);
            u.uOp.value = op * (pt >= 0 && it === picked ? 1 : shade);
          });
          it.core.set(x, y + CORE_ABOVE * s + 0.012 * Math.sin(t * 0.003 + i), z + 0.01, 0.15 * (0.35 + 0.65 * s) * (pt >= 0 && it === picked ? 1 : 1.25), coreOp, t);
          depth.push({ it, z });
        });
        // วัตถุโปร่งใสไม่เขียนความลึก: ลำดับวาดตามระยะ (ไกลก่อน)
        depth.sort((p, q) => p.z - q.z).forEach(({ it }, k) => {
          it.mesh.group.children.forEach((c) => (c.renderOrder = k));
          it.core.order(k + 0.5);
        });
        altar.u.uCharge.value = 0.15 + (pt >= 0 ? 0.35 * Math.sin(Math.PI * span(pt, 0, PICK_MS)) : 0);
        altar.update(t);
        if (pt >= PICK_MS + 50 && !pickSent && picked) {
          pickSent = true;
          cb.current.onPick(picked.idx);
        }
        // ท่ากล้อง: ถอยหลังสูงกว่า → (หลังเลือก) ท่าเดียวกับต้นฉาก PackOpen3D
        const ck = pt < 0 ? 0 : easeInOut(span(pt, 120, PICK_MS));
        const px = (ptr.in && pt < 0 ? ptr.x : 0) * 0.08;
        camera.position.set(px * (1 - ck), 0.95 * (1 - ck) + ALTAR_CAM.y * ck, (CAM_DIST + 0.75) * (1 - ck) + CAM_DIST * ck);
        camera.lookAt(0, -0.02 * (1 - ck) + ALTAR_CAM.look * ck, -0.3 * (1 - ck));
        dust.update(dt, t);
      };
    })();
    return () => {
      dead = true;
      cleanups.forEach((f) => f());
      st?.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <div ref={host} className="absolute inset-0 touch-none select-none" />;
}

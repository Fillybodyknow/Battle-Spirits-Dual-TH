/**
 * เรียงซองก่อนเปิด (เปิดหลายซอง · เจ้าของโปรเจกต์ 2026-12-19 ส่งภาพอ้างอิงลำดับฉาก · หน้าตาออกแบบเอง)
 * ซองทั้งหมดยืนบนเวทีพื้นเงา 2 แถว (แถวหลังสูงกว่า/ไกลกว่า) + เงาสะท้อน · กรอบเรืองหลังซองบอกใบดีสุดในซอง (ทอง = M · รุ้ง = X ขึ้นไป) ให้ลุ้นก่อนเปิด
 * ชี้ = ซองยกขึ้น · แตะ = เปิดซองนั้นก่อน · open (เพิ่มค่า) = เปิดซองแรกที่ยังไม่เปิด
 * กล้องอยู่สูงมองลงเล็กน้อย (แถวหลังเห็นสูงกว่าตามระยะ) · เลือกแล้วกล้องเลื่อนเป็นท่าเดียวกับ PackOpen3D
 * เลือกแล้ว: ซองอื่นเลื่อนออกข้างจอทีละซอง · ซองที่เลือกเลื่อนมากลางเวที (ท่าเดียวกับต้นฉาก PackOpen3D) → onPick(index)
 */
import { useEffect, useRef } from 'react';
import type * as THREE_NS from 'three';
import { sfx } from '../../sfx';
import { easeInOut, easeOut, makeTextures, rng, span, Sprites } from './cutinKit';
import { CAM_DIST, FOV, GLSL_UTIL, horizonOf, logoTexture, makePack, PH, PW, STAGE_FRAG, tierColors, VERT } from './packMesh';
import { createStage, loadThree, type Stage } from './Stage';

/** กรอบเรืองหลังซอง (uRb 1 = รุ้งวิ่ง) */
const FRAME_FRAG = /* glsl */ `
uniform vec3 uCol;
uniform float uRb;
uniform float uAmt;
uniform float uTime;
varying vec2 vUv;
${GLSL_UTIL}
void main() {
  vec2 q = (vUv - 0.5) * vec2(${(PW * 1.18).toFixed(3)}, ${(PH * 1.1).toFixed(3)});
  float d = roundBox(q, vec2(${((PW * 1.02) / 2).toFixed(3)}, ${((PH * 1.01) / 2).toFixed(3)}), 0.03);
  float edge = exp(-pow(max(d, 0.0) / 0.03, 2.0)) * step(-0.01, d);
  float halo = exp(-max(d, 0.0) / 0.06) * step(-0.01, d) * 0.5;
  float ang = atan(q.y, q.x) / 6.2832;
  vec3 c = mix(uCol, rainbow(ang * 2.0 - uTime * 0.0005), uRb);
  float run = 0.75 + 0.25 * sin(ang * 12.566 - uTime * 0.004);
  gl_FragColor = vec4(c * (edge * 1.3 + halo) * run * uAmt, 1.0);
}`;

export function PackLineup3D({ packs, set, cover, color, color2, cardCount, open, onPick, onFail }: {
  /** ระดับดีสุดของแต่ละซอง (rank 0 C … 5 XX) · null = เปิดไปแล้ว (ไม่แสดง) */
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
      const FLOOR_Y = -PH / 2 - 0.01;
      const bestAll = Math.max(0, ...packs.map((p) => p ?? 0));
      const tc = tierColors(bestAll);
      const bgU = { uCol: { value: new THREE.Color(tc.cloud) }, uLineCol: { value: new THREE.Color(tc.line) }, uTime: { value: 0 }, uAspect: { value: 1 }, uHorizon: { value: 0.5 }, uLines: { value: 0 }, uDim: { value: 0 }, uBurst: { value: 0 } };
      const bg = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: bgU, vertexShader: VERT, fragmentShader: STAGE_FRAG, depthWrite: false, depthTest: false }));
      bg.position.z = -20;
      bg.renderOrder = -10;
      camera.add(bg);
      const dust = new Sprites(THREE, tex.soft, 60, true, -6);
      scene.add(dust.mesh);
      let dustAcc = 0;

      const logo = logoTexture(THREE, set, cardCount);
      bag.push(logo);
      type P = { idx: number; mesh: ReturnType<typeof makePack>; frame: THREE_NS.Mesh; fu: Record<string, THREE_NS.IUniform>; home: { x: number; y: number; z: number; s: number }; hover: number; out: number };
      const live = packs.map((rank, idx) => ({ rank, idx })).filter((p) => p.rank != null) as { rank: number; idx: number }[];
      const items: P[] = live.map(({ rank, idx }) => {
        const mesh = makePack(THREE, { set, count: cardCount, color, color2, cover, logo, bag });
        scene.add(mesh.group, mesh.refl);
        const fu: Record<string, THREE_NS.IUniform> = { uCol: { value: new THREE.Color(rank >= 3 ? 0xffc94a : 0xffffff) }, uRb: { value: rank >= 4 ? 1 : 0 }, uAmt: { value: rank >= 3 ? 1 : 0 }, uTime: { value: 0 } };
        const frame = new THREE.Mesh(new THREE.PlaneGeometry(PW * 1.18, PH * 1.1), new THREE.ShaderMaterial({ uniforms: fu, vertexShader: VERT, fragmentShader: FRAME_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        frame.renderOrder = -1;
        frame.visible = rank >= 3;
        scene.add(frame);
        mesh.group.children.forEach((c) => (c.userData.idx = idx));
        return { idx, mesh, frame, fu, home: { x: 0, y: 0, z: 0, s: 1 }, hover: 0, out: 0 };
      });

      let aspect = 1;
      const layout = () => {
        const n = items.length;
        const rows = n > 5 ? 2 : 1;
        const per = Math.ceil(n / rows);
        const visW = visH * aspect;
        const s = Math.min(0.5, (visW * 0.95) / (per * PW * 1.22));
        items.forEach((it, i) => {
          const row = rows === 1 ? 0 : Math.floor(i / per);
          const inRow = rows === 1 ? n : row === 0 ? per : n - per;
          const k = i - row * per - (inRow - 1) / 2;
          // แถวหลัง (row 0) ไกลกว่า เยื้องครึ่งช่อง · ทุกซองยืนบนพื้นเดียวกัน
          const z = rows === 2 && row === 0 ? -2.2 : 0;
          const ss = s * (z < 0 ? 1.15 : 1);
          it.home = { x: k * PW * ss * 1.22 * (z < 0 ? 1.25 : 1), y: FLOOR_Y + (PH * ss) / 2, z, s: ss };
        });
      };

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
      const pick = (idx: number) => {
        if (pickAt >= 0) return;
        picked = items.find((it) => it.idx === idx) ?? null;
        if (!picked) return;
        pickAt = now;
        sfx('swish');
      };
      const move = (e: PointerEvent) => {
        const v = ndc(e);
        ptr.x = v.x;
        ptr.y = v.y;
        ptr.in = true;
        hoverIdx = pickAt < 0 ? hit(e) : null;
        el.style.cursor = hoverIdx != null ? 'pointer' : '';
      };
      const down = (e: PointerEvent) => {
        const i = hit(e);
        if (i != null) pick(i);
      };
      const leave = () => {
        ptr.in = false;
        hoverIdx = null;
      };
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerleave', leave);
      cleanups.push(() => {
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerdown', down);
        el.removeEventListener('pointerleave', leave);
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
          bgU.uHorizon.value = horizonOf(THREE, camera, FLOOR_Y);
          layout();
        }
        bgU.uTime.value = t;
        if (openRef.current !== openSeen.current) {
          openSeen.current = openRef.current;
          if (items[0]) pick(items[0].idx);
        }
        dustAcc += (dt / 1000) * 6;
        while (dustAcc >= 1) {
          dustAcc--;
          const vh = 2 * 4 * tanH;
          dust.add({ x: (r() * 2 - 1) * vh * aspect * 0.5, y: -vh * 0.4, z: -1 - r() * 1.5, vy: 0.08 + 0.12 * r(), life: 6000, s0: 0.02 + 0.03 * r(), s1: 0.01, ramp: [[0.8, 0.8, 1, 0], [0.8, 0.8, 1, 0.8], [0.8, 0.8, 1, 0.5], [0.8, 0.8, 1, 0]], wob: 0.3 });
        }
        const pt = pickAt >= 0 ? t - pickAt : -1;
        const visW = visH * aspect;
        items.forEach((it, i) => {
          const intro = easeOut(span(t, 60 * i, 60 * i + 500));
          it.hover += ((hoverIdx === it.idx ? 1 : 0) - it.hover) * Math.min(1, dt / 90);
          let { x, y, z, s } = it.home;
          y += (1 - intro) * -0.25 + 0.05 * it.hover;
          let op = intro;
          if (pt >= 0) {
            if (it === picked) {
              // ซองที่เลือก: เลื่อนมากลางเวที (ขนาด/ตำแหน่งเดียวกับต้นฉาก PackOpen3D)
              const k = easeInOut(span(pt, 150, PICK_MS));
              x += (0 - x) * k;
              y += (0 - y) * k;
              z += (0 - z) * k;
              s += (1 - s) * k;
            } else {
              // ซองอื่น: เลื่อนออกข้างจอทีละซอง
              const order = items.indexOf(it);
              const k = easeInOut(span(pt, order * 35, order * 35 + 450));
              const dir = it.home.x >= 0 ? 1 : -1;
              x += dir * visW * 0.75 * k;
              op *= 1 - span(k, 0.6, 1);
            }
          }
          it.mesh.group.position.set(x, y, z);
          it.mesh.group.scale.setScalar(s);
          it.mesh.group.rotation.set(0, ptr.in && pt < 0 ? ptr.x * 0.12 * it.hover : 0, 0);
          it.mesh.set((u) => {
            u.uTime.value = t;
            u.uTilt.value.set(ptr.x * 0.4 + x * 0.3, ptr.y * 0.3);
          });
          it.mesh.parts.forEach((u) => (u.uOp.value = op));
          it.mesh.syncRefl(FLOOR_Y);
          it.frame.position.set(x, y, z - 0.02);
          it.frame.scale.setScalar(s);
          it.fu.uTime!.value = t;
          it.fu.uAmt!.value = (it.frame.visible ? 1 : 0) * op * (pt >= 0 && it === picked ? 1 - span(pt, 150, PICK_MS) : 1) * (0.8 + 0.2 * Math.sin(t * 0.004 + i));
        });
        if (pt >= PICK_MS + 50 && !pickSent && picked) {
          pickSent = true;
          cb.current.onPick(picked.idx);
        }
        // ท่ากล้อง: สูงมองลง → (หลังเลือก) ท่าเดียวกับ PackOpen3D
        const ck = pt < 0 ? 0 : easeInOut(span(pt, 150, PICK_MS));
        const px = (ptr.in && pt < 0 ? ptr.x : 0) * 0.06;
        camera.position.set(px, 0.95 * (1 - ck) + 0.05 * ck, (CAM_DIST + 0.9) * (1 - ck) + CAM_DIST * ck);
        camera.lookAt(0, -0.08 * (1 - ck), -0.5 * (1 - ck));
        bgU.uHorizon.value = horizonOf(THREE, camera, FLOOR_Y);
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

/**
 * เบรฟ / อิมาจินเบรฟแบบ NewGen: การ์ดแผ่น 3 มิติ + เส้นพลังเชื่อม + คลื่นแสงรอบขอบผู้รวมร่าง (ท่า = bravePose.ts)
 * วาดในชั้นเดียวกับการ์ดลงสนาม (ThreeFx: กล้องตรงพิกเซลหน้าเว็บ · เงาจริงตกบนกระดาน) ไม่สร้าง WebGL เพิ่ม
 * - ผู้รวมร่างเป็นภาพของกระดาน (อยู่ใต้ canvas นี้) → แผ่นล่องหนเขียนแค่ความลึก ณ ตำแหน่งผู้รวมร่าง = เบรฟที่อยู่ลึกกว่าถูกบัง ดูสอดเข้าใต้การ์ดจริง
 * - เอนตามทิศที่เคลื่อน (ขอบนำกดลง) คิดจากความเร็วจริงของท่า · อยู่ใกล้พื้น = ราบ
 * - สีเส้น/คลื่น/ประกาย = สีของเบรฟ · ถอด = เส้นยืดแล้วขาดกลาง
 */
import { performance } from '../../fxClock';
import type * as THREE_NS from 'three';
import { foilMaterial } from './foilShader';
import { cardGeometry, faceTex, startThreeLayer, threeLayer } from '../ThreeFx';
import { BRAVE_DOCK, BRAVE_MS, BRAVE_SNAP, type BraveMotion, type BravePose } from './bravePose';

const STRANDS = 3;
const SEG = 28;
/** เอฟเฟกต์ที่ค้างหลังการ์ดเข้าที่ (คลื่น/ประกายจางหมด) */
const TAIL = 420;
/** การ์ด 3 มิติค้างรอการ์ดจริงบนกระดานกลับมาแสดง (ms) · สวม = อยู่ใต้ผู้รวมร่าง ไม่บังป้ายใคร ค้างได้นานกว่า */
const HOLD = { equip: 260, other: 110 };
const WAVE_MS = 400;
const SPARK_MS = 460;
const FLASH_MS = 190;

const THREAD_VERT = /* glsl */ `
attribute float aU;
attribute float aV;
attribute float aS;
varying vec3 vP;
void main() {
  vP = vec3(aU, aV, aS);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
/** aU = ตามเส้น 0..1 · aV = ข้ามเส้น -1..1 · uGap = ช่องขาดกลางเส้น */
const THREAD_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uColor2;
uniform float uAmt;
uniform float uGap;
uniform float uTime;
uniform float uFlash;
varying vec3 vP;
void main() {
  float u = vP.x;
  float across = 1.0 - abs(vP.y);
  float body = smoothstep(0.0, 0.7, across);
  float core = smoothstep(0.62, 1.0, across);
  // แสงไหลเข้าหาผู้รวมร่าง
  float flow = 0.62 + 0.38 * sin(u * 16.0 - uTime * 0.016 + vP.z * 2.1);
  float ends = smoothstep(0.0, 0.1, u) * smoothstep(1.0, 0.9, u);
  float cut = uGap <= 0.0 ? 1.0 : smoothstep(uGap * 0.5, uGap * 0.5 + 0.12, abs(u - 0.5));
  vec3 c = mix(uColor, uColor2, u) * body * flow + vec3(1.0) * core * (0.55 + uFlash);
  vec3 o = c * uAmt * ends * cut * (1.0 + uFlash);
  gl_FragColor = vec4(o, min(1.0, max(o.r, max(o.g, o.b))) * 0.7);
}`;

const WAVE_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
/** (แสงบวกบน canvas โปร่งใสแบบ premultiplied: alpha ต้องตามความสว่าง ไม่งั้นพื้นแผ่นแสงเป็นสีดำทับกระดาน) คลื่นแสงวิ่งจากจุดที่เบรฟแตะ ไปตามขอบการ์ด (+ แถบจางบนหน้าการ์ด) */
const WAVE_FRAG = /* glsl */ `
uniform vec2 uSize;
uniform vec2 uCard;
uniform vec2 uFrom;
uniform vec3 uColor;
uniform float uP;
varying vec2 vUv;
float sdRB(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
void main() {
  vec2 p = (vUv - 0.5) * uSize;
  float d = sdRB(p, uCard * 0.5, min(uCard.x, uCard.y) * 0.07);
  float reach = length(uCard) * 1.25;
  float front = uP * reach;
  float r = length(p - uFrom);
  float behind = smoothstep(front + 6.0, front - 10.0, r);
  float head = exp(-pow((r - front) / 20.0, 2.0));
  float fade = 1.0 - smoothstep(0.45, 1.0, uP);
  float line = exp(-abs(d) * 0.5);
  float halo = exp(-max(d, 0.0) * 0.11) * step(0.0, d);
  float face = step(d, 0.0) * head * 0.16;
  float edge = (line * 1.15 + halo * 0.42) * (behind * 0.55 + head * 0.9);
  vec3 c = uColor * (edge * 1.5 + face * 2.2) + vec3(1.0) * line * head * 1.1;
  vec3 o = c * fade;
  gl_FragColor = vec4(o, min(1.0, max(o.r, max(o.g, o.b))) * 0.7);
}`;

type Rect = { x: number; y: number; w: number; h: number };
export type BraveLinkOpts = {
  kind: BraveMotion;
  faceUrl: string;
  /** ใบนี้เป็นฟอย */
  foil?: string | undefined;
  /** ขนาดปลายทาง (ตั้งตรง) */
  w: number;
  h: number;
  delay: number;
  /** การ์ดฝั่งคู่แข่ง (กลับหัว) */
  upside: boolean;
  at: (u: number) => BravePose;
  color: string;
  color2: string;
  /** ตัวที่เส้นพลังผูกอยู่ (ผู้รวมร่าง / อิมาจิน) · วัดใหม่ทุกเฟรมเพราะการ์ดในแถวขยับหลีก */
  anchor: () => Rect | null;
  /** แสดงการ์ดตั้งแต่ก่อนเริ่ม (การ์ดที่อยู่บนสนามแล้ว ไม่ให้หายวับระหว่างรอคิว) */
  holdStart: boolean;
  /** ภาพการ์ดพร้อมแล้ว (วาด 3 มิติเฟรมแรก): ซ่อนแบบ DOM ที่แสดงแทนระหว่างโหลด */
  onShown: () => void;
  /** ความสว่างตอนจบ (การ์ดเสื่อมสภาพบนกระดานมืดกว่า) */
  dim: number;
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const ease = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** เริ่มฉาก · คืน null = วาด 3 มิติไม่ได้ (ให้ใช้แบบ DOM) · คืนฟังก์ชัน = เก็บกวาดก่อนจบ (กดข้าม) */
export function playBraveLink(o: BraveLinkOpts): (() => void) | null {
  const L = threeLayer();
  if (!L) return null;
  const { THREE } = L;
  const total = BRAVE_MS[o.kind];
  const dock = BRAVE_DOCK[o.kind] * total;
  const snap = BRAVE_SNAP * total;
  const joins = o.kind === 'equip' || o.kind === 'link';
  const parts = o.kind === 'detach' || o.kind === 'unlink';
  const under = o.kind === 'equip' || o.kind === 'detach';
  const add = THREE.AdditiveBlending;
  const group = new THREE.Group();
  L.scene.add(group);

  // การ์ด
  const th = Math.max(1.2, o.w * 0.022);
  const faceMat = foilMaterial(new THREE.MeshPhysicalMaterial({ roughness: 0.75, metalness: 0, clearcoat: 0.08, clearcoatRoughness: 0.6, envMapIntensity: 0.25 }), o.foil, o.w, o.h);
  const backMat = new THREE.MeshStandardMaterial({ map: L.backTex, roughness: 0.5 });
  const card = new THREE.Mesh(cardGeometry(THREE, o.w, o.h, th), [L.edgeMat, L.edgeMat, L.edgeMat, L.edgeMat, faceMat, backMat]);
  card.castShadow = true;
  card.visible = false;
  group.add(card);
  let ready = false;
  void faceTex(L, o.faceUrl).then((tex) => {
    faceMat.map = tex;
    faceMat.needsUpdate = true;
    ready = true;
    requestAnimationFrame(() => o.onShown());
  });

  // แผ่นล่องหนของผู้รวมร่าง: ใต้ระนาบเงา (0) เหนือเบรฟที่สอดอยู่ (UNDER) · ของทึบ วาดก่อนการ์ด
  const occ = under ? new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ colorWrite: false })) : null;
  if (occ) {
    occ.renderOrder = -10;
    occ.visible = false;
    group.add(occ);
  }

  // เส้นพลัง
  const nv = STRANDS * (SEG + 1) * 2;
  const pos = new Float32Array(nv * 3);
  const aU = new Float32Array(nv);
  const aV = new Float32Array(nv);
  const aS = new Float32Array(nv);
  const idx: number[] = [];
  for (let k = 0, i = 0; k < STRANDS; k++)
    for (let j = 0; j <= SEG; j++)
      for (const v of [-1, 1]) {
        aU[i] = j / SEG;
        aV[i] = v;
        aS[i] = k;
        if (j < SEG && v === -1) idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
        i++;
      }
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  tg.setAttribute('aU', new THREE.BufferAttribute(aU, 1));
  tg.setAttribute('aV', new THREE.BufferAttribute(aV, 1));
  tg.setAttribute('aS', new THREE.BufferAttribute(aS, 1));
  tg.setIndex(idx);
  const tMat = new THREE.ShaderMaterial({
    vertexShader: THREAD_VERT,
    fragmentShader: THREAD_FRAG,
    uniforms: { uColor: { value: new THREE.Color(o.color) }, uColor2: { value: new THREE.Color(o.color2) }, uAmt: { value: 0 }, uGap: { value: 0 }, uTime: { value: 0 }, uFlash: { value: 0 } },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: add,
    premultipliedAlpha: true,
  });
  const threads = new THREE.Mesh(tg, tMat);
  threads.frustumCulled = false;
  threads.renderOrder = 6;
  threads.visible = false;
  group.add(threads);

  // คลื่นแสงรอบขอบ
  const wMat = new THREE.ShaderMaterial({
    vertexShader: WAVE_VERT,
    fragmentShader: WAVE_FRAG,
    uniforms: { uSize: { value: new THREE.Vector2(1, 1) }, uCard: { value: new THREE.Vector2(1, 1) }, uFrom: { value: new THREE.Vector2() }, uColor: { value: new THREE.Color(o.color) }, uP: { value: 0 } },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: add,
    premultipliedAlpha: true,
  });
  const wave = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), wMat);
  wave.renderOrder = 5;
  wave.visible = false;
  group.add(wave);

  // ประกาย
  const N = joins ? 34 : 22;
  const sp = new Float32Array(N * 3);
  const vel = Array.from({ length: N }, (_, i) => {
    const a = (i / N) * Math.PI * 2 + (i % 3) * 0.4;
    const v = 0.09 + ((i * 37) % 11) / 62;
    return { x: Math.cos(a) * v, y: Math.sin(a) * v };
  });
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const sMat = new THREE.PointsMaterial({ map: L.glowTex, color: new THREE.Color(o.color).lerp(new THREE.Color('#ffffff'), 0.45), size: Math.max(9, o.w * 0.13), sizeAttenuation: false, transparent: true, opacity: 0, depthTest: false, depthWrite: false, blending: add });
  const sparks = new THREE.Points(sg, sMat);
  sparks.frustumCulled = false;
  sparks.renderOrder = 7;
  sparks.visible = false;
  group.add(sparks);

  // แสงวาบตรงจุดชน / จุดที่เส้นขาด
  const fMat = new THREE.MeshBasicMaterial({ map: L.glowTex, color: new THREE.Color(o.color).lerp(new THREE.Color('#ffffff'), 0.6), transparent: true, opacity: 0, depthTest: false, depthWrite: false, blending: add });
  const flash = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), fMat);
  flash.renderOrder = 8;
  flash.visible = false;
  group.add(flash);

  const start = performance.now();
  let burstAt: { x: number; y: number } | null = null;
  let lastAnchor: Rect | null = null;

  const frame = (now: number): boolean => {
    const t = now - start - o.delay;
    if (t >= total + TAIL) return false;
    const { W, H, D } = L;
    const X = (x: number) => x - W / 2;
    const Y = (y: number) => H / 2 - y;
    const u = clamp(t / total, 0, 1);
    const p = o.at(u);
    const a = (lastAnchor = o.anchor() ?? lastAnchor);

    // การ์ด: ยกสูงตามมุมมอง ชดเชยให้ตำแหน่ง/ขนาดบนจอเท่าท่าที่กำหนด (z ทำให้ใหญ่ขึ้นเอง)
    // ค้างต่ออีกนิดหลังจบ: รอการ์ดจริงบนกระดานกลับมาแสดงก่อน ไม่งั้นกะพริบหายหนึ่งเฟรม
    card.visible = ready && t < total + (o.kind === 'equip' ? HOLD.equip : HOLD.other) && (t >= 0 || o.holdStart);
    if (card.visible) {
      const k = (D - p.z) / D;
      card.position.set(X(p.x) * k, Y(p.y) * k, p.z + th / 2);
      card.scale.set(p.s, p.s, 1);
      // ความเร็วเฉลี่ยช่วงสั้น ๆ → เอนตัว (ขอบนำกดลง) · ใกล้พื้น/ใต้การ์ด = ราบ
      const dt = 45 / total;
      const q0 = o.at(clamp(u - dt, 0, 1));
      const q1 = o.at(clamp(u + dt, 0, 1));
      const vx = (q1.x - q0.x) / 90;
      const vy = (q1.y - q0.y) / 90;
      const lift = clamp(p.z / 26, 0, 1);
      card.rotation.set(clamp(vy * 0.14, -0.36, 0.36) * lift, clamp(vx * 0.15, -0.42, 0.42) * lift, (-(p.r + (o.upside ? 180 : 0)) * Math.PI) / 180, 'XYZ');
      faceMat.color.setScalar(1 - (1 - o.dim) * ease(0.7, 1, u));
    }

    if (occ) {
      occ.visible = !!a && card.visible;
      if (a && occ.visible) {
        occ.scale.set(a.w, a.h, 1);
        occ.position.set(X(a.x + a.w / 2), Y(a.y + a.h / 2), -1.5);
      }
    }

    // เส้นพลัง: จากขอบการ์ดที่เคลื่อน → ตัวที่ผูก
    const amt = joins ? ease(0.3, 0.44, u) * (1 - ease(BRAVE_DOCK[o.kind] - 0.01, BRAVE_DOCK[o.kind] + 0.09, u)) : parts ? ease(0, 0.1, u) * (1 - ease(BRAVE_SNAP + 0.02, BRAVE_SNAP + 0.2, u)) : 0;
    threads.visible = !!a && amt > 0.01 && t >= 0 && t < total;
    if (a && threads.visible) {
      const bx = a.x + a.w / 2;
      const by = a.y + a.h / 2;
      const dx = bx - p.x;
      const dy = by - p.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const wide = o.h * 0.2;
      // ปลายเส้นห่างกันเข้ามาเมื่อใกล้แตะ
      const loose = clamp(len / (o.h * 1.1), 0.25, 1) * (joins ? 1 - 0.75 * ease(0.44, 0.62, u) : 1 - 0.75 * ease(0, BRAVE_SNAP, u));
      let i = 0;
      for (let k = 0; k < STRANDS; k++) {
        const off = k - (STRANDS - 1) / 2;
        const bend = (off * 0.9 + 0.35 * Math.sin(t * 0.0042 + k * 2.1)) * wide * loose;
        for (let j = 0; j <= SEG; j++) {
          const v = j / SEG;
          const arc = Math.sin(Math.PI * v);
          const ripple = Math.sin(v * 9 - t * 0.012 + k * 1.7) * 2.2 * arc;
          const cx = p.x + dx * v + nx * (off * wide * 0.55 * (1 - v * 0.5) + bend * arc + ripple);
          const cy = p.y + dy * v + ny * (off * wide * 0.55 * (1 - v * 0.5) + bend * arc + ripple);
          const hw = (k === 1 ? 8 : 5.5) * (0.5 + 0.5 * arc);
          for (const e of [-1, 1]) {
            pos[i * 3] = X(cx + nx * hw * e);
            pos[i * 3 + 1] = Y(cy + ny * hw * e);
            pos[i * 3 + 2] = 2;
            i++;
          }
        }
      }
      tg.attributes.position!.needsUpdate = true;
      tMat.uniforms.uAmt!.value = amt;
      tMat.uniforms.uTime!.value = t;
      tMat.uniforms.uGap!.value = parts ? ease(BRAVE_SNAP, BRAVE_SNAP + 0.18, u) * 1.1 : 0;
      tMat.uniforms.uFlash!.value = joins ? ease(0.46, BRAVE_DOCK[o.kind] - 0.04, u) * 1.1 : Math.exp(-Math.pow((t - snap) / 70, 2)) * 0.8;
    }

    // คลื่นแสง: สวม = รอบผู้รวมร่าง · อิมาจิน = รอบผู้รวมร่างที่เพิ่งเข้าที่
    const wt = (t - dock) / WAVE_MS;
    wave.visible = joins && wt >= 0 && wt < 1;
    if (wave.visible) {
      const end = o.at(1);
      const lying = Math.abs(end.r % 180) === 90;
      const box: Rect | null = o.kind === 'equip' ? a : { x: end.x - (lying ? o.h : o.w) / 2, y: end.y - (lying ? o.w : o.h) / 2, w: lying ? o.h : o.w, h: lying ? o.w : o.h };
      if (box) {
        const pad = 46;
        const mx = box.x + box.w / 2;
        const my = box.y + box.h / 2;
        wave.scale.set(box.w + pad * 2, box.h + pad * 2, 1);
        wave.position.set(X(mx), Y(my), 1);
        wMat.uniforms.uSize!.value.set(box.w + pad * 2, box.h + pad * 2);
        wMat.uniforms.uCard!.value.set(box.w, box.h);
        const src = o.kind === 'equip' ? end : a ? { x: a.x + a.w / 2, y: a.y + a.h / 2 } : end;
        wMat.uniforms.uFrom!.value.set(clamp(src.x - mx, -box.w / 2, box.w / 2), -clamp(src.y - my, -box.h / 2, box.h / 2));
        wMat.uniforms.uP!.value = 1 - Math.pow(1 - wt, 1.7);
      }
    }

    // ประกาย: จุดที่แตะ (สวม) / จุดที่เส้นขาด (ถอด)
    const st = t - (joins ? dock : snap);
    sparks.visible = (joins || parts) && st >= 0 && st < SPARK_MS && !!a;
    if (sparks.visible && a) {
      burstAt ??= { x: clamp(p.x, a.x, a.x + a.w) * 0.6 + p.x * 0.4, y: clamp(p.y, a.y, a.y + a.h) * 0.6 + p.y * 0.4 };
      const ft = st / FLASH_MS;
      flash.visible = ft < 1;
      if (flash.visible) {
        flash.position.set(X(burstAt.x), Y(burstAt.y), 4);
        flash.scale.setScalar(o.h * (joins ? 1.9 : 1.2) * (0.55 + 0.45 * Math.sqrt(ft)));
        fMat.opacity = (1 - ft) * (joins ? 0.95 : 0.7);
      }
      const drag = (1 - Math.exp(-st / 190)) * 190;
      for (let i = 0; i < N; i++) {
        sp[i * 3] = X(burstAt.x + vel[i]!.x * drag * 4.4);
        sp[i * 3 + 1] = Y(burstAt.y + vel[i]!.y * drag * 4.4 + (st * st) / 22000);
        sp[i * 3 + 2] = 3;
      }
      sg.attributes.position!.needsUpdate = true;
      sMat.opacity = Math.pow(1 - st / SPARK_MS, 1.4) * 0.95;
    }
    else flash.visible = false;
    return true;
  };

  const dispose = () => {
    L.scene.remove(group);
    card.geometry.dispose();
    faceMat.dispose();
    backMat.dispose();
    for (const m of [occ, threads, wave, sparks, flash] as (THREE_NS.Mesh | THREE_NS.Points | null)[]) {
      if (!m) continue;
      m.geometry.dispose();
      (m.material as THREE_NS.Material).dispose();
    }
  };
  const actor = { frame, dispose };
  L.actors.push(actor);
  startThreeLayer(L);
  return () => {
    const i = L.actors.indexOf(actor);
    if (i < 0) return;
    L.actors.splice(i, 1);
    dispose();
  };
}

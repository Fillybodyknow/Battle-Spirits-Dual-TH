/**
 * เหรียญเสี่ยงทาย 3 มิติ (NewGen · เจ้าของโปรเจกต์ 2026-12-30: "ไม่แข็ง + มีมิติ" · ออกแบบเอง)
 * เหรียญกลึงจริง (ขอบนูน + ลายนูน + ร่องข้าง) ผิวโลหะสะท้อนไฟตามมุมที่หมุน · พื้นแสงกระเพื่อมตอนกระทบ + ประกาย
 * การเคลื่อนไหว = coinMotion.ts (ใช้ร่วมกับแบบ Legacy) · สร้างไม่ได้ = onFail → CoinToss2D
 */
import { useEffect, useRef } from 'react';
import type * as THREE_NS from 'three';
import { CAM, COIN, COIN_HALF, coinPose, FLOOR_Y } from '../coinMotion';
import { flashScale } from '../../gfx';
import { glowBlend, rng } from './cutinKit';
import { createStage, loadThree, warmShared, type Stage, type Three } from './Stage';

/** ลายนูนของเหรียญ (ขาว = นูน): หัว = แกนคอร์หกเหลี่ยมในแสงรัศมี · ก้อย = จันทร์เสี้ยวคู่โอบดาว */
function reliefTex(THREE: Three, heads: boolean) {
  const N = 512;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  g.fillStyle = '#4a4a4a';
  g.fillRect(0, 0, N, N);
  g.translate(N / 2, N / 2);
  const poly = (n: number, r: number, a0 = -Math.PI / 2) => {
    g.beginPath();
    for (let i = 0; i < n; i++) g.lineTo(Math.cos(a0 + (i * 2 * Math.PI) / n) * r, Math.sin(a0 + (i * 2 * Math.PI) / n) * r);
    g.closePath();
  };
  // วงลูกปัดรอบใน
  g.fillStyle = '#c8c8c8';
  for (let i = 0; i < 60; i++) {
    g.beginPath();
    g.arc(Math.cos((i * Math.PI) / 30) * 206, Math.sin((i * Math.PI) / 30) * 206, 5, 0, 7);
    g.fill();
  }
  g.strokeStyle = '#9a9a9a';
  g.lineWidth = 5;
  g.beginPath();
  g.arc(0, 0, 186, 0, 7);
  g.stroke();
  if (heads) {
    for (let i = 0; i < 24; i++) {
      g.save();
      g.rotate((i * Math.PI) / 12);
      g.fillStyle = i % 2 ? '#7a7a7a' : '#a8a8a8';
      g.beginPath();
      g.moveTo(-9, -118);
      g.lineTo(0, i % 2 ? -150 : -176);
      g.lineTo(9, -118);
      g.fill();
      g.restore();
    }
    g.lineJoin = 'round';
    g.strokeStyle = '#ffffff';
    g.lineWidth = 17;
    poly(6, 104);
    g.stroke();
    // แกนคอร์: เหลี่ยมเจียระไน 6 หน้า ลาดจากยอดกลางลงขอบ (แต่ละหน้ารับแสงคนละมุม)
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 3;
      const mid = a + Math.PI / 6;
      const lg = g.createLinearGradient(0, 0, Math.cos(mid) * 68, Math.sin(mid) * 68);
      lg.addColorStop(0, '#ffffff');
      lg.addColorStop(1, '#505050');
      g.fillStyle = lg;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(Math.cos(a) * 78, Math.sin(a) * 78);
      g.lineTo(Math.cos(a + Math.PI / 3) * 78, Math.sin(a + Math.PI / 3) * 78);
      g.fill();
    }
    g.fillStyle = '#ffffff';
    poly(6, 26);
    g.fill();
  } else {
    for (const s of [1, -1]) {
      g.save();
      g.scale(s, 1);
      g.fillStyle = '#e6e6e6';
      g.beginPath();
      g.arc(0, 0, 150, -1.25, 1.25);
      g.quadraticCurveTo(86, 70, 84, 0);
      g.quadraticCurveTo(86, -70, 47, -142);
      g.fill();
      g.restore();
    }
    g.fillStyle = '#ffffff';
    g.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 8;
      const r = i % 2 ? 24 : i % 4 ? 46 : 78;
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.fill();
  }
  // ขอบลายมน (แสงไล่ตามขอบ ไม่คมเป็นกระดาษตัด)
  const b = document.createElement('canvas');
  b.width = b.height = N;
  const h = b.getContext('2d')!;
  h.filter = 'blur(2.2px)';
  h.drawImage(c, 0, 0);
  const t = new THREE.CanvasTexture(b);
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

const COIN_VERT = /* glsl */ `
varying vec3 vO; varying vec3 vN; varying vec3 vNo; varying vec3 vW;
void main() {
  vO = position; vNo = normal;
  vN = mat3(modelMatrix) * normal;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

/** ผิวโลหะ: สะท้อน "ห้องไฟ" ที่คำนวณในตัว (ซอฟต์บ็อกซ์ + ไฟแถบ + แสงน้ำวนม่วงฟ้าด้านล่าง) = เงาวิ่งตามการหมุน */
const COIN_FRAG = /* glsl */ `
uniform sampler2D uHead; uniform sampler2D uTail; uniform mat3 uRot; uniform float uGlint; uniform float uSpin;
varying vec3 vO; varying vec3 vN; varying vec3 vNo; varying vec3 vW;
float hAt(vec2 p, bool head) { vec2 uv = p * 0.5 / 0.86 + 0.5; return head ? texture2D(uHead, uv).r : texture2D(uTail, uv).r; }
vec3 room(vec3 d) {
  float up = d.y * 0.5 + 0.5;
  vec3 c = mix(vec3(0.16, 0.12, 0.28), vec3(0.46, 0.46, 0.52), smoothstep(0.05, 0.9, up));
  c += vec3(1.0, 0.97, 0.9) * 0.95 * smoothstep(0.55, 0.97, dot(d, normalize(vec3(-0.45, 0.8, 0.5))));
  c += vec3(0.85, 0.93, 1.0) * 1.1 * smoothstep(0.11, 0.0, abs(d.x - 0.55 + d.y * 0.25)) * smoothstep(-0.3, 0.3, d.z);
  c += vec3(0.55, 0.38, 1.0) * 0.85 * smoothstep(0.25, -0.75, d.y);
  c += vec3(0.25, 0.75, 1.0) * 0.55 * smoothstep(0.7, 1.0, dot(d, normalize(vec3(0.8, -0.35, 0.4))));
  return c;
}
void main() {
  vec3 n = normalize(vNo);
  float r = length(vO.xy);
  bool head = vO.z > 0.0;
  float relief = 0.55; float ao = 1.0;
  if (abs(n.z) > 0.9 && r < 0.86) {
    // ก้อย: กลับแกน y (พลิกเหรียญรอบแกนนอน = ลายตั้งตรง)
    vec2 p = head ? vO.xy : vec2(vO.x, -vO.y);
    float e = 0.0045;
    relief = hAt(p, head);
    vec2 g = vec2(hAt(p + vec2(e, 0.0), head) - hAt(p - vec2(e, 0.0), head), hAt(p + vec2(0.0, e), head) - hAt(p - vec2(0.0, e), head));
    // ริ้วขัดเงาเป็นวงจาง ๆ
    float br = sin(r * 420.0) * 0.012;
    vec2 rd = vO.xy / max(r, 0.001);
    if (!head) g.y = -g.y;
    n = normalize(vec3(-g * 1.9 + rd * (br + r * 0.10), sign(n.z)));
    ao = mix(0.62, 1.08, smoothstep(0.2, 0.75, relief));
  } else if (abs(n.z) < 0.45) {
    // ร่องข้างเหรียญ (หมุนเร็ว = เบลอ)
    float a = atan(vO.y, vO.x);
    float k = sin(a * 90.0);
    n = normalize(n + vec3(-vO.y, vO.x, 0.0) * k * 0.55 * (1.0 - uSpin * 0.7));
    ao = 0.82 + 0.18 * k;
  }
  n = normalize(uRot * n);
  vec3 v = normalize(cameraPosition - vW);
  vec3 c = room(reflect(-v, n));
  float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);
  vec3 gold = vec3(1.0, 0.70, 0.24); vec3 silver = vec3(0.80, 0.88, 1.0);
  vec3 tone = mix(silver, gold, smoothstep(-0.012, 0.012, vO.z));
  vec3 col = tone * (c * 1.2 + 0.2) * ao + tone * fres * 0.35;
  // กดแสงจ้า: ลายบนหน้าเหรียญยังอ่านออกตอนไฟเข้าตรง ๆ
  col = col / (1.0 + 0.32 * max(max(col.r, col.g), col.b)) * 1.18;
  // ไฮไลต์ล้นเป็นขาว (โลหะมันจริงไม่อิ่มสีตลอด)
  float l = max(max(col.r, col.g), col.b);
  col = mix(col, vec3(l), smoothstep(0.85, 1.7, l) * 0.5);
  // แสงกวาดผ่านหน้าเหรียญตอนโชว์ผล
  float sw = (vO.x + vO.y * (head ? 0.45 : -0.45)) - uGlint;
  col += (tone * 0.5 + 0.5) * exp(-sw * sw * 26.0) * 0.85 * (0.35 + relief);
  gl_FragColor = vec4(min(col, vec3(1.0)), 1.0);
}`;

const FLOOR_FRAG = /* glsl */ `
uniform float uT; uniform float uOp; uniform vec3 uTone; uniform vec4 uHits; uniform vec2 uPos; uniform float uHigh;
varying vec2 vUv;
void main() {
  vec2 p = (vUv - 0.5) * 12.0;
  float r = length(p);
  float a = 0.0;
  // วงแสงของพื้น (หมุนช้า) + คลื่นตอนดีด/กระทบ
  float ang = atan(p.y, p.x);
  a += 0.42 * smoothstep(0.045, 0.0, abs(r - 2.15));
  a += 0.30 * smoothstep(0.10, 0.0, abs(r - 2.5)) * step(0.0, sin(ang * 18.0 + uT * 0.0012));
  a += 0.10 * smoothstep(2.2, 0.0, r);
  for (int i = 0; i < 3; i++) {
    float at = i == 0 ? uHits.x : i == 1 ? uHits.y : uHits.z;
    float q = (uT - at) / 620.0;
    if (q > 0.0 && q < 1.0) {
      float s = i == 2 ? 0.7 : 1.0;
      float rr = (0.6 + 4.6 * (1.0 - pow(1.0 - q, 2.4))) * (0.65 + 0.35 * s);
      a += s * (1.0 - q) * (1.0 - q) * (1.3 * exp(-pow((r - rr) / 0.11, 2.0)) + 0.5 * exp(-pow((r - rr * 0.72) / 0.07, 2.0)) + 0.8 * exp(-r * r * 0.5) * (1.0 - q));
    }
  }
  // เงาเหรียญบนพื้นแสง: เข้มเมื่อใกล้พื้น
  float sh = exp(-dot(p - uPos, p - uPos) / (0.9 + uHigh * 1.4)) * exp(-uHigh * 0.7);
  a *= 1.0 - 0.8 * sh;
  a *= smoothstep(6.0, 4.2, r) * uOp;
  gl_FragColor = vec4(mix(uTone, vec3(1.0), clamp(a - 0.6, 0.0, 0.7)), clamp(a, 0.0, 1.0));
}`;

/** ประกาย: เม็ดกระเด็นตามแรงโน้มถ่วง (คำนวณจากเวลาในตัว shader) */
const SPARK_VERT = /* glsl */ `
attribute vec3 aDir; attribute vec3 aInfo; uniform float uT; uniform float uPx; varying float vA;
void main() {
  float q = (uT - aInfo.x) / aInfo.y;
  float s = (uT - aInfo.x) / 1000.0;
  vec3 p = position + aDir * s * (1.0 - 0.25 * s) + vec3(0.0, -7.0 * s * s, 0.0);
  p.y = max(p.y, ${FLOOR_Y.toFixed(2)});
  vA = q < 0.0 || q > 1.0 ? 0.0 : (1.0 - q);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = vA <= 0.0 ? 0.0 : aInfo.z * uPx * (0.4 + 0.6 * vA) / -mv.z;
}`;
const SPARK_FRAG = /* glsl */ `
uniform vec3 uTone; varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = (exp(-d * d * 14.0) + 0.35 * exp(-d * d * 3.5)) * smoothstep(1.0, 0.7, d) * vA;
  gl_FragColor = vec4(mix(uTone, vec3(1.0), exp(-d * d * 14.0) * 0.8), a);
}`;

/** พาธหน้าตัดเหรียญ: หน้าเว้าตื้น → ขอบนูน → ข้างมน */
const PROFILE: [number, number][] = [[0, 0.05], [0.84, 0.05], [0.88, 0.078], [0.9, 0.085], [0.955, 0.085], [0.985, 0.074], [1, 0.05]];

function build(THREE: Three) {
  const uCoin = { uHead: { value: reliefTex(THREE, true) }, uTail: { value: reliefTex(THREE, false) }, uRot: { value: new THREE.Matrix3() }, uGlint: { value: -9 }, uSpin: { value: 0 } };
  const pts = [...PROFILE, ...[...PROFILE].reverse().map(([r, z]) => [r, -z] as [number, number])];
  // หน้าแบน / ร่องข้างต้องมีเหลี่ยมคม: แยกเป็นท่อน ไม่ให้ normal เฉลี่ยข้ามมุม
  const cuts = [[0, 1], [1, 3], [3, 4], [4, 6], [6, 7], [7, 9], [9, 10], [10, 12], [12, 13]] as const;
  const mat = new THREE.ShaderMaterial({ vertexShader: COIN_VERT, fragmentShader: COIN_FRAG, uniforms: uCoin, side: THREE.DoubleSide });
  const coin = new THREE.Group();
  for (const [a, b] of cuts) {
    const geo = new THREE.LatheGeometry(pts.slice(a, b + 1).map(([r, z]) => new THREE.Vector2(r, z)), 96);
    geo.rotateX(Math.PI / 2);
    // LatheGeometry: normal ชี้ออก/เข้าตามทิศของเส้น → บังคับให้ชี้ออกจากกลางเหรียญ
    const n = geo.attributes.normal!;
    const p = geo.attributes.position!;
    for (let i = 0; i < n.count; i++) {
      const out = n.getX(i) * p.getX(i) + n.getY(i) * p.getY(i) + n.getZ(i) * p.getZ(i) * 8;
      if (out < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    }
    coin.add(new THREE.Mesh(geo, mat));
  }
  coin.matrixAutoUpdate = false;

  const uFloor = { uT: { value: 0 }, uOp: { value: 0 }, uTone: { value: new THREE.Color('#a78bfa') }, uHits: { value: new THREE.Vector4(COIN.launch, COIN.hit, COIN.hit2, 0) }, uPos: { value: new THREE.Vector2() }, uHigh: { value: 0 } };
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 12),
    new THREE.ShaderMaterial({ vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, fragmentShader: FLOOR_FRAG, uniforms: uFloor, transparent: true, depthWrite: false, ...glowBlend(THREE) }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = FLOOR_Y;

  const r = rng(77);
  const pos: number[] = [];
  const dir: number[] = [];
  const info: number[] = [];
  const burst = (at: number, n: number, x: number, power: number) => {
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const v = power * (0.4 + r() * 0.9);
      pos.push(x + Math.cos(a) * 0.5, FLOOR_Y + 0.05, Math.sin(a) * 0.5);
      dir.push(Math.cos(a) * v, power * (0.5 + r() * 0.9), Math.sin(a) * v);
      info.push(at + r() * 30, 380 + r() * 420, 0.1 + r() * 0.16);
    }
  };
  burst(COIN.launch, 34, 0, 3.2);
  burst(COIN.hit, 60, -0.35, 4.4);
  burst(COIN.hit2, 26, 0, 2.6);
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  sg.setAttribute('aDir', new THREE.Float32BufferAttribute(dir, 3));
  sg.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 3));
  const uSpark = { uT: { value: 0 }, uPx: { value: 1 }, uTone: { value: new THREE.Color('#ffd36b') } };
  const sparks = new THREE.Points(sg, new THREE.ShaderMaterial({ vertexShader: SPARK_VERT, fragmentShader: SPARK_FRAG, uniforms: uSpark, transparent: true, depthWrite: false, ...glowBlend(THREE) }));
  sparks.frustumCulled = false;
  return { coin, floor, sparks, uCoin, uFloor, uSpark };
}

const smooth = (t: number, a: number, b: number) => {
  const x = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};

export function CoinToss3D({ heads, startAt, onFail }: { heads: boolean; /** performance.now() ตอนเริ่มฉากเหรียญ */ startAt: number; onFail: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const fail = useRef(onFail);
  fail.current = onFail;
  useEffect(() => {
    const el = host.current!;
    let st: Stage | null = null;
    let dead = false;
    let kit: ReturnType<typeof build> | null = null;
    let cam: THREE_NS.PerspectiveCamera | null = null;
    void (async () => {
      // แปล shader ไว้ก่อนระหว่างฉาก VS (ไม่สะดุดตอนเหรียญเริ่ม)
      await warmShared('coin', (T, scene) => {
        const k = build(T);
        scene.add(k.floor, k.coin, k.sparks);
      });
      const THREE = await loadThree();
      if (dead) return;
      cam = new THREE.PerspectiveCamera(CAM.fov, 1, 0.5, 60);
      cam.position.set(0, Math.sin(CAM.pitch) * CAM.dist, Math.cos(CAM.pitch) * CAM.dist);
      cam.lookAt(0, 0, 0);
      const rx = new THREE.Matrix4();
      const frame = (now: number, s: Stage) => {
        if (!kit || !cam) return false;
        // ทดสอบ (dev): หยุดเวลาไว้ที่จังหวะที่ต้องการ
        const t = (import.meta.env.DEV ? (window as unknown as { __coinT?: number }).__coinT : undefined) ?? now - startAt;
        cam.aspect = s.W / Math.max(1, s.H);
        // กึ่งกลางฉากอยู่ที่ 44% ของความสูง (ตรงกับน้ำวน)
        cam.setViewOffset(s.W, s.H, 0, s.H * 0.06, s.W, s.H);
        kit.coin.visible = kit.floor.visible = kit.sparks.visible = t >= 0;
        if (t < 0) return true;
        const p = coinPose(t, heads);
        const m = p.m;
        rx.set(m[0], m[1], m[2], p.x, m[3], m[4], m[5], p.y, m[6], m[7], m[8], p.z, 0, 0, 0, 1);
        kit.coin.matrix.copy(rx).scale(grow.setScalar(Math.max(0.001, smooth(t, 0, 80))));
        kit.coin.matrixWorldNeedsUpdate = true;
        kit.uCoin.uRot.value.set(...m);
        kit.uCoin.uSpin.value = t > COIN.launch && t < COIN.hit2 ? 1 : 0;
        kit.uCoin.uGlint.value = -1.8 + 3.6 * smooth(t, COIN.faced - 120, COIN.faced + 520);
        const lift = smooth(t, COIN.lift, COIN.faced);
        kit.uFloor.uT.value = t;
        kit.uFloor.uOp.value = smooth(t, 0, 90) * (1 - 0.75 * lift) * flashScale() ** 0.5;
        kit.uFloor.uPos.value.set(p.x, -p.z);
        kit.uFloor.uHigh.value = Math.max(0, p.y - FLOOR_Y - COIN_HALF);
        kit.uSpark.uT.value = t;
        kit.uSpark.uPx.value = (s.renderer.getDrawingBufferSize(size).y / Math.tan((CAM.fov * Math.PI) / 360)) * 0.5;
        return true;
      };
      const size = new THREE.Vector2();
      const grow = new THREE.Vector3();
      st = await createStage(el, frame, { shared: true, camera: cam });
      if (!st) return fail.current();
      if (dead) return st.dispose();
      kit = build(THREE);
      if (heads) kit.uFloor.uTone.value.set('#fbbf24').lerp(new THREE.Color('#a78bfa'), 0.55);
      else kit.uFloor.uTone.value.set('#a5b4fc');
      st.scene.add(kit.floor, kit.coin, kit.sparks);
    })().catch(() => !dead && fail.current());
    return () => {
      dead = true;
      kit?.uCoin.uHead.value.dispose();
      kit?.uCoin.uTail.value.dispose();
      st?.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <div ref={host} data-coin3d className="pointer-events-none absolute inset-0" />;
}

/**
 * ของประกอบฉาก 3 มิติจริงของพื้นอารีนา (วัตถุแยกจากภาพพื้นที่วาดไว้ · เจ้าของโปรเจกต์ 2026-12-22)
 * พื้นอารีนาเป็นภาพจากแผนที่ความสูง (arena.ts) = ทุกจุดต้องต่อกับพื้น ทำของ "ลอย" ไม่ได้ → ของที่ลอยอยู่วาดที่นี่เป็นโมเดลจริง
 * ตอนนี้: จักรวาล (shader 9) = อุกกาบาต · มิติภาพลวงตา (shader 13) = เกาะลอยฟ้า + ผลึกเรืองแสง · เมืองดิสโทเปีย (shader 14) = โดรนสอดแนม
 *        แอตแลนเทีย (shader 8) = แมงกะพรุนเรืองแสง (ระฆังพองหด + หนวดพลิ้ว · โปร่งแสง) + ฝูงปลาว่ายวน
 *        เซ็นโงคุ (shader 10) = กลีบซากุระปลิวตามลม (ทั้งกระดาน) + ลูกไฟลอยขึ้นจากสวนที่ไหม้ (นอกสนาม)
 *        แกรนด์โรโล (shader 6) = เศษเสาหินทรายมีมอสลอยหมุนช้า (นอกสนาม) + หิ่งห้อยลอยวน (ทั้งกระดาน บางลงในลาน)
 *        ซากเมืองอนาคต (shader 7) = แผงโฮโลแกรมลอยหมุนช้าเหนือเมืองชั้นบน + ประกายข้อมูลสีฟ้าลอยขึ้น
 *        ดินแดนมังกร (shader 11) = หินลาวาลอยหมุนเหนือสันปากปล่อง (รอยแตกเรืองลาวา) + เถ้าถ่านลุกไฟลอยขึ้น
 *        มรดกราชันย์ (shader 12) = ดาบศึกปลายชี้ลงลอยหมุนช้าเหนือลานพิธี + ประกายทองลอยขึ้น
 * ชิ้นที่ "ล่องลอย" (aDrift): เลื่อนตามความเร็วคงที่ วนกลับเมื่อครบรอบ จางเข้า/ออกที่ปลายรอบ = ไม่เห็นรอยวน
 * หมุน/ลอยขึ้นลงช้า ๆ เฉพาะกราฟิกระดับสูง (effects().bgMotion)
 *
 * มุมมอง: ใช้การฉายแบบเดียวกับพื้น (SHADE_FRAG ใน arena.ts) = ของสูง z เลื่อนขึ้นบนจอ 0.72·z และแผ่ออกจากกลางกระดาน 0.42·z·(x/ครึ่งกว้าง)
 * → วางในพิกัดระนาบของผังที่วาด (lay) แล้วกระดานย่อ/เลื่อนตามภาพพื้นด้วย place() เดียวกัน
 * ความลึกระหว่างชิ้น = depth buffer (ค่า z ของเราเองใกล้ระนาบไกล: การ์ด/แผ่นอื่นไม่ใช้ depthTest จึงไม่โดนบัง)
 * ต้องเป็น transparent: three วาดของทึบก่อนของโปร่งใสทั้งหมด (ไม่สน renderOrder) → พื้นอารีนา (โปร่งใส) จะทับมิด
 * เพิ่มของให้ธีมอื่น: ชนิดรูปทรงใน SHAPES + ตำแหน่งใน PLAN (ตามเลข shader)
 */
import type * as THREE_NS from 'three';
import { arenaRef, type ArenaLayout } from './arena';

export type ArenaProps = {
  key: string;
  meshes: THREE_NS.Mesh[];
  /** เวลา (วิ) · anim = หมุน/ลอย (กราฟิกระดับสูง) */
  setTime: (t: number, anim: boolean) => void;
  dispose: () => void;
};

// ---------- สุ่มแบบกำหนดผลได้ (ผังเดียวกัน = ชิ้นเดิมทุกครั้ง) ----------
const h1 = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const h2 = (a: number, b: number) => h1(a * 12.9898 + b * 78.233);
const n3 = (x: number, y: number, z: number) => {
  // value noise 3 มิติแบบนุ่ม
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const s = (t: number) => t * t * (3 - 2 * t);
  const u = s(fx), v = s(fy), w = s(fz);
  const c = (a: number, b: number, d: number) => h1(a * 7.13 + b * 157.7 + d * 113.3);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(
    l(l(c(ix, iy, iz), c(ix + 1, iy, iz), u), l(c(ix, iy + 1, iz), c(ix + 1, iy + 1, iz), u), v),
    l(l(c(ix, iy, iz + 1), c(ix + 1, iy, iz + 1), u), l(c(ix, iy + 1, iz + 1), c(ix + 1, iy + 1, iz + 1), u), v),
    w,
  );
};
const mix3 = (a: readonly number[], b: readonly number[], t: number) => [a[0]! + (b[0]! - a[0]!) * t, a[1]! + (b[1]! - a[1]!) * t, a[2]! + (b[2]! - a[2]!) * t];

/** ระยะถึงกล่อง / กล่องมุมมน (เหมือน sdB / sdR ใน arena.ts) */
const sdB = (px: number, py: number, bx: number, by: number) => {
  const dx = Math.abs(px) - bx, dy = Math.abs(py) - by;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0);
};
const sdR = (px: number, py: number, bx: number, by: number, r: number) => sdB(px, py, bx - r, by - r) - r;

/** ระยะถึงกรอบสี่เหลี่ยมตัดมุม (เหมือน sdCham ใน arena.ts) */
const sdCham = (px: number, py: number, bx: number, by: number, c: number) => {
  const x = Math.abs(px), y = Math.abs(py);
  return Math.max(Math.max(x - bx, y - by), (x + y - bx - by + c) * 0.7071);
};

const VERT = /* glsl */ `
attribute vec3 aCenter;   // กลางชิ้น (พิกัดระนาบ px) · z = ความสูงลอย
attribute vec4 aAxis;     // แกนหมุน + ความเร็ว (rad/วิ) · แผ่นเงา: w = รัศมี
attribute vec3 aMisc;     // เฟส · ระยะลอยขึ้นลง · ระดับอ้างอิงของการฉาย (px · arenaRef ของฝั่งนั้น)
attribute vec3 aCol;      // สีผิว
attribute vec2 aSG;       // ความมืดหลุม · แสงในตัว
attribute vec4 aFx;       // หนวดพลิ้ว (px) · สะบัดตามแนวรัศมี (หางปลา px) · พองหด (สัดส่วน) · ความทึบ
attribute vec4 aDrift;    // ล่องลอย: ความเร็ว xyz (px/วิ) · w = ความยาวรอบ (วิ · 0 = อยู่กับที่)
uniform float uTime; uniform float uAnim; uniform float uCx; uniform float uHw; uniform float uShadow;
varying vec3 vN; varying vec3 vCol; varying vec2 vSG; varying vec3 vD; varying float vA; varying float vTwo;
vec3 rotA(vec3 p, vec3 a, float ang) { float c = cos(ang), s = sin(ang); return p * c + cross(a, p) * s + a * dot(a, p) * (1.0 - c); }
void main() {
  float t = uTime * uAnim;
  float ang = aAxis.w * t + aMisc.x * 6.2832;
  float bob = sin(t * 0.55 + aMisc.x * 6.2832) * aMisc.y;
  vec3 w;
  if (uShadow > 0.5) {
    // เงาตกบนพื้น (ระนาบ z = 0): แผ่นวงรีเลื่อนไปทางตรงข้ามแสงตามความสูง · ยิ่งลอยสูงเงายิ่งกว้างและจาง
    vec3 L = normalize(vec3(-0.46, -0.58, 0.72)); float zc = aCenter.z + bob;
    w = vec3(aCenter.xy - L.xy / L.z * zc + position.xy * vec2(1.15, 0.85) * aAxis.w * (1.0 + zc * 0.004), 0.0);
    vA = 1.0 / (1.0 + zc * 0.012); vN = position;
  } else {
    // ท่าในตัวชิ้น (ก่อนหมุน): ระฆังพองหด · หนวดพลิ้วตามความยาว · หางปลาสะบัดตั้งฉากกับทิศว่าย (= แนวรัศมีของวงว่าย)
    float ph = aMisc.x * 6.2832; float pl = sin(t * 1.8 + ph);
    vec3 q = position;
    q.xy *= 1.0 + aFx.z * pl; q.z *= 1.0 - aFx.z * pl * 0.8;
    q.x += sin(t * 1.3 + ph + position.z * 0.06) * aFx.x;
    q.y += cos(t * 1.1 + ph + position.z * 0.05) * aFx.x * 0.6;
    float rl = length(q.xy);
    if (rl > 0.001) q.xy += q.xy / rl * sin(t * 7.0 + ph * 3.0 + rl * 0.3) * aFx.y;
    vec3 p = rotA(q, aAxis.xyz, ang); vN = rotA(normal, aAxis.xyz, ang);
    w = aCenter + p; w.z += bob; vA = aFx.w;
    if (aDrift.w > 0.0) {
      // เลื่อนไปตามลม + ส่ายข้างช้า ๆ · ครบรอบ = กลับจุดเริ่ม (จางหายก่อน)
      float c = fract(t / aDrift.w + aMisc.x);
      w += aDrift.xyz * (c - 0.5) * aDrift.w;
      float sw = length(aDrift.xy) * 0.9;
      w.x += sin(t * 0.7 + ph * 2.0) * sw; w.y += cos(t * 0.5 + ph) * sw * 0.5;
      vA *= smoothstep(0.0, 0.18, c) * (1.0 - smoothstep(0.8, 1.0, c));
    }
  }
  vCol = aCol; vSG = aSG; vTwo = aDrift.w > 0.0 ? 1.0 : 0.0;
  float ox = (w.x - uCx) / uHw * 0.42;
  vD = normalize(vec3(-ox, 0.72, 1.0));
  float zr = w.z - aMisc.z;
  vec2 s = vec2(w.x + ox * zr, w.y - 0.72 * zr);
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(s, 0.0, 1.0);
  // ใกล้ผู้ดู (สูง / ล่างจอ) = z น้อย · อยู่ไกลค่อนระนาบไกล ไม่ชนของอื่น
  float dz = 0.97 - clamp(dot(w, vD) * 0.000012, -0.02, 0.02);
  clip.z = dz * clip.w;
  gl_Position = clip;
}`;

const FRAG = /* glsl */ `
precision highp float;
uniform vec3 uSun; uniform vec3 uAmb; uniform vec3 uRim; uniform float uShadow; uniform float uShadowA;
varying vec3 vN; varying vec3 vCol; varying vec2 vSG; varying vec3 vD; varying float vA; varying float vTwo;
void main() {
  if (uShadow > 0.5) { float r = length(vN.xy); float a = (1.0 - smoothstep(0.3, 1.0, r)) * uShadowA * vA; gl_FragColor = vec4(0.0, 0.0, 0.0, a); return; }
  vec3 N = normalize(vN);
  // แผ่นบาง (กลีบ) เห็นได้ทั้งสองหน้า = กลับ normal ให้หันหาผู้ดูเสมอ (ไม่งั้นหน้าหลังมืดสนิท)
  if (vTwo > 0.5 && dot(N, vD) < 0.0) N = -N;
  vec3 L = normalize(vec3(-0.46, -0.58, 0.72));
  float dif = max(dot(N, L), 0.0);
  vec3 alb = vCol * (1.0 - 0.62 * vSG.x);
  vec3 col = alb * (uAmb * (0.55 + 0.45 * max(N.z, 0.0)) + uSun * dif * 1.25) + vCol * vSG.y;
  float rim = pow(1.0 - clamp(dot(N, vD), 0.0, 1.0), 3.0);
  col += uRim * rim * 0.45;
  gl_FragColor = vec4(col, min(1.0, vA + rim * 0.35));
}`;

type Shape = { p: Float32Array; nm: Float32Array; sh: Float32Array; n: number; fx?: Float32Array };

/** ผิวโค้งจาก icosphere: P(ทิศ) = จุดบนผิว · S(ทิศ) = ความมืด · normal จากผลต่างบนผิว (เรียบ ไม่เห็นเหลี่ยม) */
function surface(THREE: typeof THREE_NS, detail: number, P: (x: number, y: number, z: number) => [number, number, number], S: (x: number, y: number, z: number) => number): Shape {
  const base = new THREE.IcosahedronGeometry(1, detail);
  const pos = base.attributes.position as THREE_NS.BufferAttribute;
  const n = pos.count;
  const p = new Float32Array(n * 3), nm = new Float32Array(n * 3), sh = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const q = P(x, y, z);
    p.set(q, i * 3);
    sh[i] = S(x, y, z);
    const t1 = Math.abs(z) < 0.9 ? [-y, x, 0] : [0, -z, y];
    const tl = Math.hypot(t1[0]!, t1[1]!, t1[2]!) || 1;
    const a = [t1[0]! / tl, t1[1]! / tl, t1[2]! / tl];
    const b = [y * a[2]! - z * a[1]!, z * a[0]! - x * a[2]!, x * a[1]! - y * a[0]!];
    const e = 0.04;
    const pa = P(x + a[0]! * e, y + a[1]! * e, z + a[2]! * e), pb = P(x + b[0]! * e, y + b[1]! * e, z + b[2]! * e);
    const u = [pa[0] - q[0], pa[1] - q[1], pa[2] - q[2]], v = [pb[0] - q[0], pb[1] - q[1], pb[2] - q[2]];
    let cx = u[1]! * v[2]! - u[2]! * v[1]!, cy = u[2]! * v[0]! - u[0]! * v[2]!, cz = u[0]! * v[1]! - u[1]! * v[0]!;
    if (cx * q[0] + cy * q[1] + cz * q[2] < 0) { cx = -cx; cy = -cy; cz = -cz; }
    const cl = Math.hypot(cx, cy, cz) || 1;
    nm.set([cx / cl, cy / cl, cz / cl], i * 3);
  }
  base.dispose();
  return { p, nm, sh, n };
}

/** หินอุกกาบาต: บิดผิวด้วย noise + หลุมขอบนูน (หน่วย = รัศมี 1) */
function rockShape(THREE: typeof THREE_NS, seed: number, detail: number): Shape {
  const craters = Array.from({ length: 3 + Math.floor(h1(seed * 3.1) * 4) }, (_, i) => {
    const a = h2(seed, i * 2.1) * Math.PI * 2, b = Math.acos(2 * h2(seed + 9, i * 3.7) - 1);
    return { d: [Math.sin(b) * Math.cos(a), Math.sin(b) * Math.sin(a), Math.cos(b)] as const, r: 0.18 + 0.32 * h2(seed + 4, i) ** 2 };
  });
  const sq = [0.9 + 0.35 * h1(seed * 5.3), 0.85 + 0.3 * h1(seed * 7.7), 0.8 + 0.3 * h1(seed * 2.9)];
  const R = (x: number, y: number, z: number): [number, number] => {
    const l = Math.hypot(x, y, z) || 1;
    x /= l; y /= l; z /= l;
    let r = 1 + (n3(x * 1.8 + seed, y * 1.8, z * 1.8) - 0.5) * 0.45 + (n3(x * 5 + seed, y * 5, z * 5) - 0.5) * 0.12;
    let shade = 0;
    for (const c of craters) {
      const k = Math.acos(Math.max(-1, Math.min(1, x * c.d[0] + y * c.d[1] + z * c.d[2]))) / c.r;
      if (k < 1) { r -= (1 - k * k) * 0.55 * c.r; shade = Math.max(shade, 0.35 + (1 - k) * 0.55); }
      else if (k < 1.4) r += Math.sin(((k - 1) / 0.4) * Math.PI) * 0.06 * c.r * 2.0;
    }
    return [r, shade];
  };
  return surface(
    THREE,
    detail,
    (x, y, z) => {
      const l = Math.hypot(x, y, z) || 1;
      const [r] = R(x, y, z);
      return [(x / l) * r * sq[0]!, (y / l) * r * sq[1]!, (z / l) * r * sq[2]!];
    },
    (x, y, z) => R(x, y, z)[1],
  );
}

/** เกาะลอยฟ้า: หน้าบนแบนเป็นเนินเตี้ย · ข้างล่างเป็นหินกลับหัวเรียวแหลม ขรุขระ (หน่วย = รัศมี 1) · ความมืด = 1 ที่หน้าบน (ใช้แยกสีผิว) */
function islandShape(THREE: typeof THREE_NS, seed: number, detail: number): Shape {
  const P = (x: number, y: number, z: number): [number, number, number] => {
    const l = Math.hypot(x, y, z) || 1;
    x /= l; y /= l; z /= l;
    const r = 1 + (n3(x * 2.2 + seed, y * 2.2, z * 2.2) - 0.5) * 0.35;
    if (z >= 0) return [x * r, y * r, 0.12 + z * 0.16 + (n3(x * 4 + seed, y * 4, 3) - 0.5) * 0.06];
    const k = -z; // 0 ขอบ → 1 ปลายแหลม
    const taper = Math.pow(1 - k, 1.25) * (1 + (n3(x * 6 + seed, y * 6, z * 6) - 0.5) * 0.5);
    return [x * r * Math.max(0.04, taper + 0.02), y * r * Math.max(0.04, taper + 0.02), -k * (1.5 + h1(seed) * 0.8) * (1 + (n3(x * 3, y * 3 + seed, 1) - 0.5) * 0.3)];
  };
  return surface(THREE, detail, P, (x, y, z) => (z / (Math.hypot(x, y, z) || 1) > 0.08 ? 1 : 0));
}

/** ผลึกแปดเหลี่ยมยืดสูง (หน้าเรียบเป็นเหลี่ยม) */
function crystalShape(THREE: typeof THREE_NS, seed: number): Shape {
  const g = new THREE.OctahedronGeometry(1, 0);
  const pos = g.attributes.position as THREE_NS.BufferAttribute;
  const sz = 1.7 + h1(seed) * 0.8;
  for (let i = 0; i < pos.count; i++) pos.setXYZ(i, pos.getX(i) * 0.55, pos.getY(i) * 0.55, pos.getZ(i) * sz);
  g.computeVertexNormals();
  const nmA = g.attributes.normal as THREE_NS.BufferAttribute;
  const n = pos.count;
  const out: Shape = { p: new Float32Array(pos.array as Float32Array), nm: new Float32Array(nmA.array as Float32Array), sh: new Float32Array(n), n };
  g.dispose();
  return out;
}

/** โดรนสอดแนม: จานแบนลำตัวเหล็ก · วงไฟแดงรอบขอบ (เห็นจากมุมกล้องด้านบน) + โดมกลางสีอ่อน */
function droneShape(THREE: typeof THREE_NS): Shape {
  return surface(THREE, 1, (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, (z / l) * 0.38]; }, () => 0);
}

/** ต่อรูปทรงหลายชิ้นเป็นชิ้นเดียว (geometry ของ three ในนี้ไม่มี index = ต่ออาร์เรย์ได้ตรง ๆ) */
function joinShapes(list: Shape[]): Shape {
  const n = list.reduce((a, g) => a + g.n, 0);
  const out: Shape = { p: new Float32Array(n * 3), nm: new Float32Array(n * 3), sh: new Float32Array(n), n, fx: new Float32Array(n * 4) };
  let o = 0;
  for (const g of list) {
    out.p.set(g.p, o * 3);
    out.nm.set(g.nm, o * 3);
    out.sh.set(g.sh, o);
    if (g.fx) out.fx!.set(g.fx, o * 4);
    else for (let i = 0; i < g.n; i++) out.fx![(o + i) * 4 + 3] = 1;
    o += g.n;
  }
  return out;
}

/** แถบบาง (หนวด) ห้อยลงจาก (x0,y0,z0) ยาว len · สองแผ่นไขว้ให้เห็นจากทุกมุม · fx: พลิ้วมากขึ้นตามระยะจากโคน */
function ribbon(x0: number, y0: number, z0: number, len: number, wid: number, seg: number, curl: number, alpha: number): Shape {
  const tri: number[] = [], nor: number[] = [], fx: number[] = [];
  for (const [dx, dy] of [[1, 0], [0, 1]] as const) {
    for (let k = 0; k < seg; k++) {
      const a = k / seg, b = (k + 1) / seg;
      // ม้วนเล็กน้อยเป็นเกลียว · เรียวลงที่ปลาย
      const at = (u: number, sd: number): [number, number, number] => {
        const wv = wid * (1 - u * 0.8) * sd;
        return [x0 + Math.sin(u * 5 + curl) * u * 0.18 + dx * wv, y0 + Math.cos(u * 4 + curl) * u * 0.12 + dy * wv, z0 - u * len];
      };
      const p1 = at(a, -1), p2 = at(a, 1), p3 = at(b, 1), p4 = at(b, -1);
      for (const [p, u] of [[p1, a], [p2, a], [p3, b], [p1, a], [p3, b], [p4, b]] as const) {
        tri.push(...p);
        nor.push(dy, dx, 0.3);
        fx.push(Math.pow(u, 1.3) * 0.22, 0, 0, alpha);
      }
    }
  }
  const n = tri.length / 3;
  return { p: new Float32Array(tri), nm: new Float32Array(nor), sh: new Float32Array(n), n, fx: new Float32Array(fx) };
}

/** แมงกะพรุน: ระฆังโดมขอบหยัก (พองหด · โปร่งแสง) + หนวดรอบขอบ + แขนกลางยาว · หนวดอยู่ก่อนระฆังในอาร์เรย์ = วาดก่อน มองทะลุระฆังเห็น */
function jellyShape(THREE: typeof THREE_NS, seed: number, detail: number): Shape {
  const bell = surface(
    THREE,
    detail,
    (x, y, z) => {
      const l = Math.hypot(x, y, z) || 1;
      x /= l; y /= l; z /= l;
      const sc = 1 + 0.045 * Math.cos(8 * Math.atan2(y, x) + seed) * Math.max(0, 1 - Math.abs(z) * 4);
      if (z >= 0) return [x * sc, y * sc, z * 0.78];
      // ใต้ระฆังเว้าขึ้นเล็กน้อย
      return [x * sc * 0.96, y * sc * 0.96, 0.1 * (1 + z)];
    },
    () => 0,
  );
  bell.fx = new Float32Array(bell.n * 4);
  for (let i = 0; i < bell.n; i++) bell.fx.set([0, 0, 0.07, 0.5], i * 4);
  const parts: Shape[] = [];
  const K = 8;
  for (let k = 0; k < K; k++) {
    const a = (k / K) * Math.PI * 2 + h1(seed + k) * 0.3;
    parts.push(ribbon(Math.cos(a) * 0.78, Math.sin(a) * 0.78, 0.02, 1.7 + h2(seed, k) * 0.9, 0.035, 8, a * 3, 0.55));
  }
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.4;
    parts.push(ribbon(Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0.06, 1.2 + h2(seed + 3, k) * 0.5, 0.09, 8, a, 0.7));
  }
  return joinShapes([...parts, bell]);
}

/** ฝูงปลา: ปลาตัวเล็กหลายตัวกระจุกเป็นแนวโค้งบนวงรัศมี ~1 หันหัวไปทางที่วงหมุน (หมุนรอบแกนตั้งด้วยความเร็วบวก) · หางสะบัดด้วย aFx.y */
function schoolShape(THREE: typeof THREE_NS, seed: number): Shape {
  const body = surface(THREE, 1, (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; }, () => 0);
  const fish: Shape[] = [];
  const N = 7 + Math.floor(h1(seed) * 4);
  const arc = 0.9 + h1(seed * 3) * 0.7;
  for (let i = 0; i < N; i++) {
    const a = (h2(seed, i) - 0.5) * arc;
    const R = 0.7 + h2(seed + 1, i) * 0.35, zz = (h2(seed + 2, i) - 0.5) * 0.3;
    const L = 0.13 + h2(seed + 3, i) * 0.05;
    const cx = Math.cos(a) * R, cy = Math.sin(a) * R;
    const hx = -Math.sin(a), hy = Math.cos(a); // ทิศว่าย (สัมผัสวง)
    const rx = Math.cos(a), ry = Math.sin(a); // ข้างลำตัว (แนวรัศมี)
    const n = body.n;
    const g: Shape = { p: new Float32Array(n * 3 + 9), nm: new Float32Array(n * 3 + 9), sh: new Float32Array(n + 3), n: n + 3, fx: new Float32Array((n + 3) * 4) };
    for (let v = 0; v < n; v++) {
      const bx = body.p[v * 3]!, by = body.p[v * 3 + 1]!, bz = body.p[v * 3 + 2]!;
      // ลำตัวรูปกระสวย: ยาวตามแกน bx (หัว = +) แบนข้าง
      const taper = 1 - Math.max(0, -bx) * 0.45;
      const fl = bx * L, sd = by * L * 0.32 * taper, up = bz * L * 0.4 * taper;
      g.p.set([cx + hx * fl + rx * sd, cy + hy * fl + ry * sd, zz + up], v * 3);
      g.nm.set([hx * body.nm[v * 3]! * 0.4 + rx * body.nm[v * 3 + 1]!, hy * body.nm[v * 3]! * 0.4 + ry * body.nm[v * 3 + 1]!, body.nm[v * 3 + 2]!], v * 3);
      g.sh[v] = bz > 0.35 ? 1 : 0; // หลังปลา = สีเข้ม
      g.fx!.set([0, Math.max(0, -bx) * L * 0.25, 0, 1], v * 4);
    }
    // ครีบหาง: สามเหลี่ยมตั้งที่ท้ายลำตัว
    const tx = cx - hx * L, ty = cy - hy * L;
    g.p.set([tx, ty, zz, tx - hx * L * 0.55, ty - hy * L * 0.55, zz + L * 0.35, tx - hx * L * 0.55, ty - hy * L * 0.55, zz - L * 0.35], n * 3);
    for (let v = 0; v < 3; v++) {
      g.nm.set([rx, ry, 0.2], (n + v) * 3);
      g.sh[n + v] = 1;
      g.fx!.set([0, v === 0 ? L * 0.2 : L * 0.5, 0, 1], (n + v) * 4);
    }
    fish.push(g);
  }
  return joinShapes(fish);
}

/** กลีบซากุระ: แผ่นบางรูปไข่ โคนเรียวแหลม ปลายกว้างมีรอยเว้ากลาง โค้งเป็นแอ่งเล็กน้อย · หน่วย = ยาว 1 (กลางกลีบที่ 0) */
function petalShape(seed: number): Shape {
  const K = 24, W = 0.3 + h1(seed) * 0.08;
  const at = (i: number): [number, number] => {
    const th = (i / K) * Math.PI * 2 - Math.PI; // -π..π · 0 = ปลายกลีบ
    let x = 0.5 + 0.5 * Math.cos(th);
    const y = W * Math.sin(th) * Math.pow(x, 0.5); // โคน (x 0) แคบ
    x -= 0.17 * Math.exp(-Math.pow(th / 0.2, 2)); // รอยเว้าที่ปลาย
    return [x - 0.5, y];
  };
  const cup = (x: number, y: number) => -0.14 * (y / W) * (y / W) + 0.04 * x;
  const tri: number[] = [], nor: number[] = [];
  for (let i = 0; i < K; i++) {
    for (const [x, y] of [[0.05, 0], at(i), at(i + 1)] as [number, number][]) {
      tri.push(x, y, cup(x, y));
      nor.push(-0.04, (0.28 * y) / (W * W), 1);
    }
  }
  const n = tri.length / 3;
  const fx = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) fx[i * 4 + 3] = 0.92;
  return { p: new Float32Array(tri), nm: new Float32Array(nor), sh: new Float32Array(n), n, fx };
}

/** เศษเสาหิน: ทรงกระบอกมีร่องรอบเสา ยอดหักขรุขระ (หน่วย = รัศมีเสา ~0.45 สูง ~2.3) · ความมืด 1 = หน้าบนมีมอส */
function pillarShape(THREE: typeof THREE_NS, seed: number): Shape {
  const top = (x: number, y: number) => 0.85 + (n3(x * 2.2 + seed, y * 2.2, 3) - 0.5) * 0.7;
  const P = (x: number, y: number, z: number): [number, number, number] => {
    const l = Math.hypot(x, y, z) || 1;
    x /= l; y /= l; z /= l;
    const ang = Math.atan2(y, x), c = Math.cos(ang), sn = Math.sin(ang);
    const cap = Math.min(1, Math.sqrt(Math.max(0, 1 - z * z)) * 2.4); // ปลายทั้งสองข้างแบน
    const r = 0.45 * cap * (1 + 0.06 * Math.cos(ang * 12)) * (1 + (n3(c * 3 + seed, sn * 3, z * 2) - 0.5) * 0.12);
    const zz = z >= 0 ? z * top(c, sn) * 1.2 : z * 1.1;
    return [c * r, sn * r, zz];
  };
  return surface(THREE, 2, P, (x, y, z) => (z / (Math.hypot(x, y, z) || 1) > 0.62 ? 1 : 0));
}

/** แผงโฮโลแกรม: แผ่นตั้งบาง (ระนาบ x-z) กว้าง 2 สูง 1.2 · พื้นในโปร่งจาง + แถบข้อมูลแนวนอน + กรอบสว่าง · ความมืด = 1 ที่กรอบ/แถบ (ใช้แยกสี) */
function holoShape(seed: number): Shape {
  const tri: number[] = [], nor: number[] = [], sh: number[] = [], fx: number[] = [];
  const quad = (x0: number, z0: number, x1: number, z1: number, y: number, bright: number, alpha: number) => {
    // เอนหน้าแผงหาผู้ดู (ระนาบที่มี normal (0, 0.6, 0.8)) · y = ระยะเลื่อนไปหน้าแผง (กรอบ/แถบอยู่หน้าพื้นใน)
    for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z0], [x1, z1], [x0, z1]] as const) { tri.push(x, -0.8 * z - y * 0.6, 0.6 * z - y * 0.8); nor.push(0, 0.6, 0.8); sh.push(bright); fx.push(0, 0, 0, alpha); }
  };
  const W = 1, H = 0.6, T = 0.05;
  quad(-W, -H, W, H, 0, 0, 0.3); // พื้นใน
  quad(-W + 0.1, H - 0.26, -W + 0.9, H - 0.1, -0.01, 1, 0.9); // หัวเรื่อง
  for (let i = 0; i < 5; i++) { const z = H - 0.42 - i * 0.16; const len = 0.5 + h2(seed, i) * 1.1; quad(-W + 0.12, z - 0.045, -W + 0.12 + len, z + 0.045, -0.01, 1, 0.8); }
  // กราฟแท่งมุมขวาล่าง
  for (let i = 0; i < 4; i++) { const x = W - 0.62 + i * 0.13; const hb = 0.12 + h2(seed + 7, i) * 0.4; quad(x, -H + 0.12, x + 0.08, -H + 0.12 + hb, -0.01, 1, 0.85); }
  quad(-W, H - T, W, H, -0.02, 1, 0.95); quad(-W, -H, W, -H + T, -0.02, 1, 0.95); // กรอบ
  quad(-W, -H, -W + T, H, -0.02, 1, 0.95); quad(W - T, -H, W, H, -0.02, 1, 0.95);
  const n = tri.length / 3;
  return { p: new Float32Array(tri), nm: new Float32Array(nor), sh: new Float32Array(sh), n, fx: new Float32Array(fx) };
}

/** ดาบศึกลอย: ใบดาบปลายแหลมชี้ลง (แกน z: ปลาย -1 → โคน 0.5) + กระบังทอง + ด้ามพันหนัง + ปุ่มท้ายทอง · ความมืด: 0 = เหล็ก · 1 = ทอง · 0.5 = ด้าม */
function bladeShape(seed: number): Shape {
  const tri: number[] = [], nor: number[] = [], sh: number[] = [];
  const face = (a: number[], b: number[], c: number[], s: number) => {
    const u = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!], v = [c[0]! - a[0]!, c[1]! - a[1]!, c[2]! - a[2]!];
    let nx = u[1]! * v[2]! - u[2]! * v[1]!, ny = u[2]! * v[0]! - u[0]! * v[2]!, nz = u[0]! * v[1]! - u[1]! * v[0]!;
    const cx = (a[0]! + b[0]! + c[0]!) / 3, cy = (a[1]! + b[1]! + c[1]!) / 3;
    if (nx * cx + ny * cy < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const l = Math.hypot(nx, ny, nz) || 1;
    for (const p of [a, b, c]) { tri.push(...p); nor.push(nx / l, ny / l, nz / l); sh.push(s); }
  };
  const box = (w: number, d: number, z0: number, z1: number, s: number) => {
    const v = (x: number, y: number, z: number) => [x * w, y * d, z];
    const q = (a: number[], b: number[], c: number[], e: number[]) => { face(a, b, c, s); face(a, c, e, s); };
    q(v(-1, -1, z0), v(1, -1, z0), v(1, -1, z1), v(-1, -1, z1));
    q(v(-1, 1, z0), v(1, 1, z0), v(1, 1, z1), v(-1, 1, z1));
    q(v(-1, -1, z0), v(-1, 1, z0), v(-1, 1, z1), v(-1, -1, z1));
    q(v(1, -1, z0), v(1, 1, z0), v(1, 1, z1), v(1, -1, z1));
    q(v(-1, -1, z1), v(1, -1, z1), v(1, 1, z1), v(-1, 1, z1));
    q(v(-1, -1, z0), v(1, -1, z0), v(1, 1, z0), v(-1, 1, z0));
  };
  const W = 0.1 + h1(seed) * 0.05, T = 0.025;
  // ใบดาบ: หน้าตัดข้าวหลามตัด (สันกลาง) · ปลายแหลม
  const tip = [0, 0, -1], z0 = -0.72, z1 = 0.5;
  const ring = (z: number, s: number) => [[s * W, 0, z], [0, T, z], [-s * W, 0, z], [0, -T, z]];
  const lo = ring(z0, 1), hi = ring(z1, 1);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    face(lo[i]!, lo[j]!, hi[j]!, 0); face(lo[i]!, hi[j]!, hi[i]!, 0);
    face(tip, lo[j]!, lo[i]!, 0);
  }
  box(0.36 + h1(seed * 3) * 0.12, 0.06, 0.5, 0.58, 1); // กระบัง
  box(0.04, 0.04, 0.58, 0.9, 0.5); // ด้าม
  box(0.075, 0.075, 0.9, 0.98, 1); // ปุ่มท้าย
  const n = tri.length / 3;
  return { p: new Float32Array(tri), nm: new Float32Array(nor), sh: new Float32Array(sh), n };
}

/** ลูกไฟ: ก้อนกลมเล็กเรืองแสง (พองหดเบา ๆ = กระพริบ) */
function emberShape(THREE: typeof THREE_NS): Shape {
  const g = surface(THREE, 0, (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; }, () => 0);
  g.fx = new Float32Array(g.n * 4);
  for (let i = 0; i < g.n; i++) g.fx.set([0, 0, 0.35, 0.95], i * 4);
  return g;
}

type Kind = 'rock' | 'rockS' | 'island' | 'crystal' | 'drone' | 'jelly' | 'school' | 'petal' | 'ember' | 'pillar' | 'firefly' | 'holo' | 'mote' | 'lavaRock' | 'cinder' | 'blade' | 'goldMote';
type Piece = { x: number; y: number; z: number; r: number; seed: number; kind: Kind; ref: number };

/** แผนการวางของแต่ละธีม (หน่วยของธีม): ขนาดช่องตาราง · โอกาสมี · ระยะห่างลานขั้นต่ำ · รัศมี · ความสูงลอย */
type Layer = { kind: Kind; C: number; keep: number; clear: number; r: [number, number]; z: (r: number, u: number) => number; patch?: number };
const PLAN: Record<number, { pit: (lx: number, ly: number, hx: number, hy: number) => number; layers: Layer[] }> = {
  9: {
    // ขอบวงรีเดียวกับ pit() ของ SURF[9]
    pit: (lx, ly, hx, hy) => { const Rx = (hx + 30) * 1.3055, Ry = (hy + 26) * 1.3055; const k = (Math.abs(lx / Rx) ** 2.6 + Math.abs(ly / Ry) ** 2.6) ** (1 / 2.6); return k > 1e-4 ? ((k - 1) * Math.hypot(lx, ly)) / k : -Ry; },
    layers: [
      { kind: 'rock', C: 120, keep: 0.62, clear: 76, r: [22, 44], z: (r, u) => r * 1.3 + 16 + u * 26 },
      { kind: 'rockS', C: 54, keep: 0.4, clear: 58, r: [6, 15], z: (r, u) => r * 1.3 + 16 + u * 26, patch: 0.38 },
    ],
  },
  14: {
    // หลุมระเบิดเดียวกับ pit() ของ SURF[14] (ไม่รวม noise ±40 · clear เผื่อไว้แล้ว)
    pit: (lx, ly, hx, hy) => Math.min(sdB(lx, ly, hx + 26, hy + 20) - 4, sdR(lx, ly, hx + 84, hy + 66, 120)),
    layers: [{ kind: 'drone', C: 150, keep: 0.4, clear: 70, r: [13, 18], z: (_r, u) => 80 + u * 70 }],
  },
  8: {
    // ขอบทรงสนามกีฬา (เหมือน pit() ของ SURF[8] ใน arena.ts)
    pit: (lx, ly, hx, hy) => { const R = hy + 34, Rx = R * 0.5, cx = Math.max(hx + 24 - Rx * Math.sqrt(Math.max(1 - ((hy + 10) / R) ** 2, 0)), 0); const px = Math.max(Math.abs(lx) - cx, 0), py = Math.abs(ly); const k = Math.hypot(px / Rx, py / R); return k > 1e-4 ? ((k - 1) * Math.hypot(px, py)) / k : -R; },
    layers: [
      // แมงกะพรุนลอยสูง (หนวดห้อยลงยาว ~2 เท่ารัศมี) · ฝูงปลาว่ายต่ำเหนือพื้นทะเล
      { kind: 'jelly', C: 170, keep: 0.5, clear: 80, r: [16, 28], z: (r, u) => r * 2.4 + 50 + u * 60 },
      { kind: 'school', C: 230, keep: 0.5, clear: 40, r: [44, 70], z: (_r, u) => 58 + u * 30 },
    ],
  },
  7: {
    // แผงโฮโลแกรมเหนือเมืองชั้นบน (พ้นร่องพลังงาน) · ประกายข้อมูลลอยขึ้นจากร่องพลังงานและเมือง
    pit: (lx, ly, hx, hy) => sdCham(lx, ly, hx + 26, hy + 20, 30),
    layers: [
      { kind: 'holo', C: 140, keep: 0.5, clear: 100, r: [20, 32], z: (r, u) => r * 0.9 + 74 + u * 30 },
      { kind: 'mote', C: 60, keep: 0.45, clear: 40, r: [1.6, 2.6], z: (_r, u) => 40 + u * 30 },
    ],
  },
  6: {
    // เศษเสาลอยเหนือที่ราบรอบนอก (สูงกว่าเนิน ~44–62 + ตัวเสา) · หิ่งห้อยลอยต่ำทั่วกระดาน
    pit: (lx, ly, hx, hy) => sdCham(lx, ly, hx + 34, hy + 26, 60),
    layers: [
      { kind: 'pillar', C: 125, keep: 0.55, clear: 112, r: [18, 28], z: (r, u) => r * 1.4 + 86 + u * 40 },
      { kind: 'firefly', C: 70, keep: 0.4, clear: -1e6, r: [1.8, 2.8], z: (_r, u) => 30 + u * 40 },
      { kind: 'firefly', C: 58, keep: 0.5, clear: 60, r: [2, 3], z: (_r, u) => 70 + u * 40, patch: 0.4 },
    ],
  },
  10: {
    // กลีบปลิวได้ทั้งกระดาน (ลอยต่ำกว่าการ์ด = การ์ดบังเอง) แต่บางลงในลาน · ลูกไฟเกิดเฉพาะนอกสนาม (สวนที่ไหม้)
    pit: (lx, ly, hx, hy) => sdCham(lx, ly, hx + 20, hy + 14, 0),
    layers: [
      { kind: 'petal', C: 64, keep: 0.42, clear: -1e6, r: [8, 12], z: (_r, u) => 70 + u * 70 },
      { kind: 'petal', C: 52, keep: 0.5, clear: 40, r: [9, 14], z: (_r, u) => 80 + u * 80 },
      { kind: 'ember', C: 70, keep: 0.4, clear: 70, r: [3, 4.6], z: (_r, u) => 60 + u * 30, patch: 0.42 },
    ],
  },
  11: {
    // ปากปล่องเดียวกับ pit() ของ SURF[11] (ไม่รวม noise ±48) · หินลาวาลอยหมุนเหนือสันปากปล่อง (สูงกว่าสัน ~68) · เถ้าถ่านลุกไฟลอยขึ้นจากลาวาทั้งกระดาน (บางลงในลาน)
    pit: (lx, ly, hx, hy) => Math.min(sdR(lx, ly, hx + 24, hy + 18, 30), sdR(lx, ly, hx + 96, hy + 74, 160)),
    layers: [
      { kind: 'lavaRock', C: 110, keep: 0.6, clear: 34, r: [20, 38], z: (r, u) => r * 1.3 + 90 + u * 40 },
      { kind: 'cinder', C: 40, keep: 0.55, clear: 6, r: [3, 5], z: (_r, u) => 40 + u * 30 },
      { kind: 'cinder', C: 64, keep: 0.45, clear: -1e6, r: [2.4, 4], z: (_r, u) => 50 + u * 40, patch: 0.4 },
    ],
  },
  12: {
    // ป้อมดาวเดียวกับ pit() ของ SURF[12] · ดาบศึกปลายชี้ลงลอยหมุนช้าเหนือลานพิธี (สูง UP 46 + เสา) · ประกายทองลอยขึ้นช้า ๆ
    pit: (lx, ly, hx, hy) => {
      const Cx = hx + 30, Cy = hy + 24, ax = Math.abs(lx), ay = Math.abs(ly), B = 86;
      let d = sdR(lx, ly, Cx, Cy, 22);
      d = Math.min(d, (Math.abs(ax - Cx) + Math.abs(ay - Cy) - B) * 0.7071);
      d = Math.min(d, (ax + Math.abs(ay - Cy) - B) * 0.7071);
      return Math.min(d, (Math.abs(ax - Cx) + ay - B) * 0.7071);
    },
    layers: [
      { kind: 'blade', C: 120, keep: 0.65, clear: 30, r: [40, 56], z: (r, u) => r * 1.05 + 96 + u * 40 },
      { kind: 'goldMote', C: 46, keep: 0.55, clear: 10, r: [2.6, 4], z: (_r, u) => 50 + u * 30 },
    ],
  },
  13: {
    // ขอบหกเหลี่ยมเดียวกับ hexD() ของ SURF[13]
    pit: (lx, ly, hx, hy) => { const ax = Math.abs(lx), ay = Math.abs(ly); const W = 0.866 * (hx + 30) + 0.5 * (hy + 26); return Math.max(ay - (hy + 34), ax * 0.866 + ay * 0.5 - W); },
    layers: [
      { kind: 'island', C: 190, keep: 0.6, clear: 110, r: [34, 62], z: (r, u) => r * 1.6 + 40 + u * 40 },
      { kind: 'crystal', C: 66, keep: 0.42, clear: 70, r: [6, 13], z: (r, u) => r * 3 + 50 + u * 70, patch: 0.3 },
    ],
  },
};

/** ตำแหน่งของฝั่งหนึ่ง (พิกัดระนาบ) · ตารางคงที่ตามพิกัดของธีม = ผังเดิมได้ชิ้นเดิม */
function piecesOf(lay: ArenaLayout, side: 'top' | 'bottom'): Piece[] {
  const plan = PLAN[lay[side].theme.shader];
  if (!plan) return [];
  const { board, mid, scale: S, view } = lay;
  const sign = side === 'top' ? -1 : 1;
  const cx = board.x + board.w / 2;
  const hx = board.w / 2 / S, hy = (side === 'top' ? mid - board.y : board.y + board.h - mid) / S;
  const out: Piece[] = [];
  plan.layers.forEach((L, li) => {
    for (let gx = -14; gx <= 14; gx++)
      for (let gy = 0; gy <= 12; gy++) {
        const seed = gx * 31.7 + gy * 17.3 + li * 500 + (side === 'top' ? 1000 : 0);
        if (h1(seed) > L.keep) continue;
        const lx = (gx + 0.5 + (h2(seed, 1) - 0.5) * 0.4) * L.C, ly = (gy + 0.5 + (h2(seed, 2) - 0.5) * 0.4) * L.C;
        if (plan.pit(lx, ly, hx, hy) < L.clear) continue;
        if (L.patch !== undefined && n3(lx * 0.004 + 12, ly * 0.004, li) < L.patch) continue;
        const r = L.r[0] + h2(seed, 3) * (L.r[1] - L.r[0]);
        const x = cx + lx * S * sign, y = mid + ly * S * sign;
        if (x < view.x - 80 * S || x > view.x + view.w + 80 * S || y < view.y - 80 * S || y > view.y + view.h + 160 * S) continue;
        out.push({ x, y, z: L.z(r, h2(seed, 4)) * S, r: r * S, seed, kind: L.kind, ref: arenaRef(lay[side].theme.shader) * S });
      }
  });
  return out;
}

/** สร้างของประกอบฉากของผังนี้ (null = ธีมทั้งสองฝั่งไม่มี) */
export function buildArenaProps(THREE: typeof THREE_NS, lay: ArenaLayout, key: string, light: boolean): ArenaProps | null {
  const pieces = [...piecesOf(lay, 'top'), ...piecesOf(lay, 'bottom')];
  if (pieces.length === 0) return null;
  const theme = (PLAN[lay.bottom.theme.shader] ? lay.bottom : lay.top).theme;
  const mirage = theme.shader === 13;
  const sea = theme.shader === 8;
  const dys = theme.shader === 14;
  const sengoku = theme.shader === 10;
  const rolo = theme.shader === 6;
  const ruins = theme.shader === 7;
  const dragon = theme.shader === 11;
  const king = theme.shader === 12;
  // รูปทรงต้นแบบหมุนเวียน (สร้างเร็ว) · ความละเอียด icosphere 2 = ~960 จุดต่อชิ้น (3 = ช้าลงบนเครื่องสเปกต่ำโดยแทบไม่เห็นต่าง · วัด 2026-12-22)
  const shapes: Record<Kind, Shape[]> = { rock: [], rockS: [], island: [], crystal: [], drone: [], jelly: [], school: [], petal: [], ember: [], pillar: [], firefly: [], holo: [], mote: [], lavaRock: [], cinder: [], blade: [], goldMote: [] };
  const want = new Set(pieces.map((p) => p.kind));
  if (want.has('rock')) shapes.rock = Array.from({ length: 6 }, (_, i) => rockShape(THREE, i * 13.7 + 3, 2));
  if (want.has('rockS')) shapes.rockS = Array.from({ length: 4 }, (_, i) => rockShape(THREE, i * 7.1 + 50, 1));
  if (want.has('island')) shapes.island = Array.from({ length: 4 }, (_, i) => islandShape(THREE, i * 9.3 + 21, light ? 1 : 2));
  if (want.has('drone')) shapes.drone = [droneShape(THREE)];
  if (want.has('jelly')) shapes.jelly = Array.from({ length: 3 }, (_, i) => jellyShape(THREE, i * 4.7 + 2, light ? 1 : 2));
  if (want.has('school')) shapes.school = Array.from({ length: 3 }, (_, i) => schoolShape(THREE, i * 6.3 + 5));
  if (want.has('petal')) shapes.petal = Array.from({ length: 4 }, (_, i) => petalShape(i * 3.3 + 1));
  if (want.has('ember') || want.has('firefly') || want.has('mote') || want.has('cinder') || want.has('goldMote')) shapes.ember = shapes.firefly = shapes.mote = shapes.cinder = shapes.goldMote = [emberShape(THREE)];
  if (want.has('lavaRock')) shapes.lavaRock = Array.from({ length: 4 }, (_, i) => rockShape(THREE, i * 11.3 + 70, light ? 1 : 2));
  if (want.has('blade')) shapes.blade = Array.from({ length: 3 }, (_, i) => bladeShape(i * 4.1 + 3));
  if (want.has('holo')) shapes.holo = Array.from({ length: 4 }, (_, i) => holoShape(i * 5.7 + 2));
  if (want.has('pillar')) shapes.pillar = Array.from({ length: 4 }, (_, i) => pillarShape(THREE, i * 8.9 + 4));
  if (want.has('crystal')) shapes.crystal = Array.from({ length: 3 }, (_, i) => crystalShape(THREE, i * 5.1 + 7));
  let total = 0;
  const pick = pieces.map((r) => {
    const list = shapes[r.kind];
    const g = list[Math.floor(h1(r.seed * 2.3) * list.length)]!;
    total += g.n;
    return g;
  });
  const P = new Float32Array(total * 3), N = new Float32Array(total * 3), C = new Float32Array(total * 3), A = new Float32Array(total * 4), M = new Float32Array(total * 3), CO = new Float32Array(total * 3), SG = new Float32Array(total * 2), FX = new Float32Array(total * 4), DR = new Float32Array(total * 4);
  let o = 0;
  pieces.forEach((r, k) => {
    const g = pick[k]!;
    const tint = h2(r.seed, 13);
    let ax = [0, 0, 1], spd = 0, bob = r.r * (0.12 + 0.12 * h2(r.seed, 12));
    let drift = [0, 0, 0, 0];
    const S = lay.scale;
    if (r.kind === 'petal') {
      // กลีบ: ตีลังกาบนแกนสุ่ม · ลมพัดไปขวาและเข้าหาผู้ดู ร่วงลงช้า ๆ
      const a = h2(r.seed, 7) * Math.PI * 2, b = Math.acos(2 * h2(r.seed, 8) - 1);
      ax = [Math.sin(b) * Math.cos(a), Math.sin(b) * Math.sin(a), Math.cos(b)];
      spd = (1.2 + 1.6 * h2(r.seed, 9)) * (h2(r.seed, 10) < 0.5 ? -1 : 1);
      bob = 0;
      const v = 0.8 + 0.5 * h2(r.seed, 14);
      drift = [24 * v * S, 7 * v * S, -9 * v * S, 9 + 5 * h2(r.seed, 15)];
    } else if (r.kind === 'firefly') {
      // หิ่งห้อย: ลอยวนช้า ๆ ทิศสุ่ม · กะพริบด้วยการจางเข้า-ออกของรอบ
      spd = 0; bob = r.r * 2.5;
      const a = h2(r.seed, 7) * Math.PI * 2, v = 5 + 5 * h2(r.seed, 14);
      drift = [Math.cos(a) * v * S, Math.sin(a) * v * S * 0.7, (h2(r.seed, 8) - 0.5) * 6 * S, 5 + 4 * h2(r.seed, 15)];
    } else if (r.kind === 'holo') {
      // แผงโฮโลแกรม: ไม่หมุน (หันหน้าหาผู้ดูเสมอ · เอียงซ้าย/ขวาเล็กน้อยด้วยเฟส) ลอยขึ้นลงเบา ๆ
      spd = 0;
      bob = r.r * 0.14;
    } else if (r.kind === 'mote') {
      // ประกายข้อมูล: ลอยขึ้นตรง ๆ เร็วปานกลาง เอียงนิดหน่อย
      spd = 0; bob = 0;
      const v = 0.8 + 0.5 * h2(r.seed, 14);
      drift = [(h2(r.seed, 7) - 0.5) * 6 * S, (h2(r.seed, 8) - 0.5) * 4 * S, 18 * v * S, 4 + 3 * h2(r.seed, 15)];
    } else if (r.kind === 'pillar') {
      // เศษเสา: เอียงตามแกนสุ่ม หมุนช้ามาก ลอยขึ้นลงเบา ๆ
      const a = h2(r.seed, 7) * Math.PI * 2, b = 0.5 + h2(r.seed, 8) * 0.9;
      ax = [Math.sin(b) * Math.cos(a), Math.sin(b) * Math.sin(a), Math.cos(b)];
      spd = 0.07 * (0.6 + h2(r.seed, 9)) * (h2(r.seed, 10) < 0.5 ? -1 : 1);
      bob = r.r * 0.18;
    } else if (r.kind === 'cinder') {
      // เถ้าถ่านลุกไฟ: ลอยขึ้นเร็วจากความร้อน ส่ายตามลมร้อน · รอบสั้น
      spd = 0; bob = 0;
      const v = 0.8 + 0.6 * h2(r.seed, 14);
      drift = [(h2(r.seed, 7) - 0.5) * 10 * S, (h2(r.seed, 8) - 0.5) * 5 * S, 26 * v * S, 3.5 + 2.5 * h2(r.seed, 15)];
    } else if (r.kind === 'goldMote') {
      // ประกายทอง: ลอยขึ้นช้า ๆ ส่ายเบา
      spd = 0; bob = 0;
      const v = 0.7 + 0.5 * h2(r.seed, 14);
      drift = [(h2(r.seed, 7) - 0.5) * 5 * S, (h2(r.seed, 8) - 0.5) * 3 * S, 11 * v * S, 6 + 4 * h2(r.seed, 15)];
    } else if (r.kind === 'blade') {
      // ดาบศึก: ชี้ลงเกือบตรง (เอียงเล็กน้อย) หมุนรอบแกนตัวเองช้า ๆ ลอยขึ้นลง
      const a = h2(r.seed, 7) * Math.PI * 2, b = 0.12 * h2(r.seed, 8);
      ax = [Math.sin(b) * Math.cos(a), Math.sin(b) * Math.sin(a), Math.cos(b)];
      spd = 0.35 * (0.6 + h2(r.seed, 9)) * (h2(r.seed, 10) < 0.5 ? -1 : 1);
      bob = r.r * 0.12;
    } else if (r.kind === 'ember') {
      // ลูกไฟ: ลอยขึ้นและเอียงตามลม · รอบสั้น
      spd = 0; bob = 0;
      const v = 0.7 + 0.6 * h2(r.seed, 14);
      drift = [7 * v * S, -2 * S, 20 * v * S, 4.5 + 3 * h2(r.seed, 15)];
    } else if (r.kind === 'rock' || r.kind === 'rockS' || r.kind === 'lavaRock') {
      // อุกกาบาต / หินลาวา: หมุนรอบแกนสุ่ม · ก้อนเล็กหมุนเร็วกว่า
      const a = h2(r.seed, 7) * Math.PI * 2, b = Math.acos(2 * h2(r.seed, 8) - 1);
      ax = [Math.sin(b) * Math.cos(a), Math.sin(b) * Math.sin(a), Math.cos(b)];
      spd = (r.kind === 'rockS' ? 0.25 : r.kind === 'lavaRock' ? 0.14 : 0.1) * (0.5 + h2(r.seed, 9)) * (h2(r.seed, 10) < 0.5 ? -1 : 1);
    } else if (r.kind === 'island') {
      // เกาะลอย: หมุนรอบแกนตั้งช้ามาก ลอยขึ้นลงเบา ๆ
      spd = 0.03 * (h2(r.seed, 10) < 0.5 ? -1 : 1);
      bob = r.r * 0.08;
    } else if (r.kind === 'jelly') {
      // แมงกะพรุน: หมุนช้ามาก ลอยขึ้นลงช้าและสูง
      spd = 0.12 * (h2(r.seed, 10) < 0.5 ? -1 : 1);
      bob = r.r * 0.45;
    } else if (r.kind === 'school') {
      // ฝูงปลา: ว่ายวนรอบจุดกลาง (ความเร็วบวกเสมอ = หันหัวตามทิศ)
      spd = 0.16 + 0.12 * h2(r.seed, 9);
      bob = r.r * 0.06;
    } else if (r.kind === 'drone') {
      // โดรน: หมุนรอบแกนตั้ง ลอยขึ้นลงเบา ๆ
      spd = 0.6 * (h2(r.seed, 10) < 0.5 ? -1 : 1);
      bob = r.r * 0.5;
    } else {
      // ผลึก: เอียงเล็กน้อย หมุนรอบแกนตั้ง ลอยขึ้นลงชัด
      const tl = 0.25 * (h2(r.seed, 7) - 0.5);
      ax = [Math.sin(tl), 0, Math.cos(tl)];
      spd = 0.5 * (0.6 + h2(r.seed, 9)) * (h2(r.seed, 10) < 0.5 ? -1 : 1);
      bob = r.r * 0.7;
    }
    for (let i = 0; i < g.n; i++) {
      const j = o + i;
      P[j * 3] = g.p[i * 3]! * r.r;
      P[j * 3 + 1] = g.p[i * 3 + 1]! * r.r;
      P[j * 3 + 2] = g.p[i * 3 + 2]! * r.r;
      N.set([g.nm[i * 3]!, g.nm[i * 3 + 1]!, g.nm[i * 3 + 2]!], j * 3);
      C.set([r.x, r.y, r.z], j * 3);
      A.set([ax[0]!, ax[1]!, ax[2]!, spd], j * 4);
      M.set([r.kind === 'holo' ? 1 + (h2(r.seed, 11) - 0.5) * 0.08 : h2(r.seed, 11), bob, r.ref], j * 3);
      DR.set(drift, j * 4);
      // ท่าในตัวชิ้น: หน่วยในรูปทรง = รัศมี 1 → คูณรัศมีจริง (ความทึบไม่คูณ)
      if (g.fx) FX.set([g.fx[i * 4]! * r.r, g.fx[i * 4 + 1]! * r.r, g.fx[i * 4 + 2]!, g.fx[i * 4 + 3]!], j * 4);
      else FX[j * 4 + 3] = 1;
      let col: number[], shade = g.sh[i]!, glow = 0;
      if (r.kind === 'rock' || r.kind === 'rockS') col = mix3([0.3, 0.27, 0.27], [0.58, 0.53, 0.49], tint);
      else if (r.kind === 'lavaRock') {
        // บะซอลต์ดำ · หลุม/รอยแตก = ลาวาเรืองส้มเหลือง (ลึกสุดสว่างสุด)
        const hot = shade > 0.3;
        col = hot ? mix3([1.0, 0.3, 0.05], [1.0, 0.78, 0.3], Math.min(1, (shade - 0.3) * 1.6)) : mix3([0.1, 0.085, 0.08], [0.22, 0.18, 0.16], tint);
        glow = hot ? 0.9 + shade * 0.6 : 0; shade = 0;
      } else if (r.kind === 'cinder') {
        col = tint < 0.35 ? [1.0, 0.22, 0.04] : tint < 0.75 ? [1.0, 0.45, 0.08] : [1.0, 0.75, 0.25];
        glow = 1.3; shade = 0;
      } else if (r.kind === 'goldMote') {
        col = tint < 0.5 ? [1.0, 0.82, 0.38] : [1.0, 0.92, 0.6];
        glow = 1.2; shade = 0;
      } else if (r.kind === 'blade') {
        // เหล็กเงินสันสว่าง · กระบัง/ปุ่มท้าย = ทองโบราณ · ด้าม = หนังแดงเข้ม
        col = shade > 0.75 ? [0.86, 0.68, 0.32] : shade > 0.25 ? [0.42, 0.08, 0.08] : mix3([0.62, 0.66, 0.74], [0.86, 0.9, 0.96], tint);
        glow = shade > 0.75 ? 0.12 : shade > 0.25 ? 0 : 0.08; shade = 0;
      }
      else if (r.kind === 'island') {
        // หน้าบน = ทุ่งผลึกสีฟ้าอมม่วงพาสเทล · ข้างล่าง = หินม่วงเทา ปลายเข้ม มีสายแร่ฟ้าเรือง
        const top = shade > 0.5;
        const zz = g.p[i * 3 + 2]!;
        const vein = !top && n3(g.p[i * 3]! * 5 + r.seed, g.p[i * 3 + 1]! * 5, zz * 3) > 0.68;
        const tn = n3(g.p[i * 3]! * 3 + r.seed, g.p[i * 3 + 1]! * 3, 7);
        const spark = top && n3(g.p[i * 3]! * 9 + r.seed, g.p[i * 3 + 1]! * 9, 2) > 0.74;
        col = top ? (spark ? [0.7, 0.95, 1.0] : mix3(mix3([0.32, 0.56, 0.88], [0.54, 0.4, 0.88], tint), [0.7, 0.78, 0.98], tn * 0.5)) : vein ? [0.55, 0.9, 1.0] : mix3([0.52, 0.48, 0.66], [0.3, 0.28, 0.42], Math.min(1, -zz / 1.8));
        glow = spark ? 0.6 : top ? 0.08 : vein ? 0.55 : 0;
        shade = 0;
      } else if (r.kind === 'jelly') {
        // ระฆัง: ฟ้าน้ำแข็ง / ม่วงชมพู เรืองในตัว ยอดสว่าง ขอบหยักมีจุดไฟ · หนวด = สีเดียวกันอ่อนลง
        const zz = g.p[i * 3 + 2]!;
        const base = tint < 0.55 ? [0.3, 0.82, 1.0] : [0.85, 0.42, 1.0];
        if (zz < -0.02) { col = base; glow = 0.7; }
        else {
          const rr = Math.hypot(g.p[i * 3]!, g.p[i * 3 + 1]!);
          const dot = zz < 0.12 && rr > 0.9 && Math.cos(16 * Math.atan2(g.p[i * 3 + 1]!, g.p[i * 3]!)) > 0.6;
          col = dot ? [1, 1, 1] : mix3(base, [0.9, 1, 1], Math.max(0, zz) * 0.3);
          glow = dot ? 1.3 : 0.5 + Math.max(0, zz) * 0.3;
        }
        shade = 0;
      } else if (r.kind === 'school') {
        // ปลาเงินหลังฟ้าเข้ม / ปลาเหลืองส้มเขตร้อน (ทั้งฝูงสีเดียว) · ท้องสว่าง
        const back = shade > 0.5;
        col = tint < 0.6 ? (back ? [0.2, 0.36, 0.5] : [0.78, 0.88, 0.92]) : back ? [0.9, 0.5, 0.12] : [1.0, 0.86, 0.36];
        glow = back ? 0.05 : 0.18;
        shade = 0;
      } else if (r.kind === 'petal') {
        // ชมพูซากุระ: โคนเข้มกว่าเล็กน้อย ปลายเกือบขาว · เรืองในตัวพอให้ไม่กลายเป็นม่วงใต้แสงจันทร์
        const tip = Math.min(1, Math.max(0, g.p[i * 3]! + 0.5));
        col = mix3(tint < 0.5 ? [0.96, 0.62, 0.74] : [0.98, 0.74, 0.82], [1, 0.93, 0.96], tip * 0.7);
        glow = 0.42; shade = 0;
      } else if (r.kind === 'firefly') {
        col = tint < 0.5 ? [0.82, 1.0, 0.34] : [1.0, 0.92, 0.42];
        glow = 1.2; shade = 0;
      } else if (r.kind === 'holo') {
        // ฟ้าไซเบอร์ · กรอบ/แถบข้อมูลสว่างกว่าพื้นใน · บางแผงอมเขียวน้ำทะเล
        const base = tint < 0.6 ? [0.2, 0.75, 1.0] : [0.4, 0.6, 1.0];
        col = shade > 0.5 ? mix3(base, [0.8, 0.98, 1], 0.45) : mix3(base, [0.05, 0.2, 0.35], 0.4);
        glow = shade > 0.5 ? 1.6 : 0.9; shade = 0;
      } else if (r.kind === 'mote') {
        col = tint < 0.6 ? [0.35, 0.9, 1.0] : [0.7, 0.95, 1.0];
        glow = 1.3; shade = 0;
      } else if (r.kind === 'pillar') {
        // หินทรายสีเดียวกับปราสาท · หน้าบนหัก = มอสเขียว · ร่องเสาเข้มเล็กน้อย
        const moss = shade > 0.5;
        const ang = Math.atan2(g.p[i * 3 + 1]!, g.p[i * 3]!);
        const fl = 0.88 + 0.12 * Math.cos(ang * 12);
        col = moss ? mix3([0.24, 0.4, 0.15], [0.5, 0.62, 0.24], n3(g.p[i * 3]! * 6 + r.seed, g.p[i * 3 + 1]! * 6, 1)) : mix3([0.58, 0.47, 0.33], [0.86, 0.76, 0.58], tint).map((c) => c * fl);
        shade = 0;
      } else if (r.kind === 'ember') {
        col = tint < 0.5 ? [1.0, 0.36, 0.08] : [1.0, 0.52, 0.14];
        glow = 1.25; shade = 0;
      } else if (r.kind === 'drone') {
        const zz = g.p[i * 3 + 2]!; const rr = Math.hypot(g.p[i * 3]!, g.p[i * 3 + 1]!);
        const ring = Math.abs(zz) < 0.12 && rr > 0.85; const dome = zz > 0.3;
        col = ring ? [1.0, 0.18, 0.3] : dome ? [0.46, 0.48, 0.56] : [0.24, 0.24, 0.3];
        glow = ring ? 1.2 : 0; shade = 0;
      } else {
        col = tint < 0.5 ? [0.5, 0.9, 1.0] : [0.76, 0.6, 1.0];
        glow = 0.5;
      }
      CO.set(col, j * 3);
      SG.set([shade, glow], j * 2);
    }
    o += g.n;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  geo.setAttribute('aCenter', new THREE.BufferAttribute(C, 3));
  geo.setAttribute('aAxis', new THREE.BufferAttribute(A, 4));
  geo.setAttribute('aMisc', new THREE.BufferAttribute(M, 3));
  geo.setAttribute('aCol', new THREE.BufferAttribute(CO, 3));
  geo.setAttribute('aSG', new THREE.BufferAttribute(SG, 2));
  geo.setAttribute('aFx', new THREE.BufferAttribute(FX, 4));
  geo.setAttribute('aDrift', new THREE.BufferAttribute(DR, 4));
  // เงา: แผ่นวงรี 2 สามเหลี่ยมต่อชิ้น
  const cnt = pieces.length * 6;
  const sp = new Float32Array(cnt * 3), sc = new Float32Array(cnt * 3), sa = new Float32Array(cnt * 4), sm = new Float32Array(cnt * 3), sco = new Float32Array(cnt * 3), ssg = new Float32Array(cnt * 2);
  const quad = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
  pieces.forEach((r, k) => {
    const bob = r.kind === 'island' ? r.r * 0.08 : r.kind === 'crystal' ? r.r * 0.7 : r.kind === 'jelly' ? r.r * 0.45 : r.kind === 'school' ? r.r * 0.06 : r.r * (0.12 + 0.12 * h2(r.seed, 12));
    // ฝูงปลากระจายเป็นวง = ไม่มีเงาก้อนเดียว · แมงกะพรุนโปร่งแสง = เงาเล็ก
    const sr = r.kind === 'school' || r.kind === 'petal' || r.kind === 'ember' || r.kind === 'firefly' || r.kind === 'mote' || r.kind === 'cinder' || r.kind === 'goldMote' ? 0 : r.kind === 'blade' ? r.r * 0.3 : r.kind === 'holo' ? r.r * 0.35 : r.kind === 'pillar' ? r.r * 0.6 : r.kind === 'crystal' ? r.r * 0.6 : r.kind === 'jelly' ? r.r * 0.7 : r.r;
    quad.forEach(([x, y], j) => {
      const i = k * 6 + j;
      sp.set([x!, y!, 0], i * 3);
      sc.set([r.x, r.y, r.z], i * 3);
      sa.set([0, 0, 1, sr], i * 4);
      sm.set([h2(r.seed, 11), bob, r.ref], i * 3);
    });
  });
  const sgeo = new THREE.BufferGeometry();
  sgeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  sgeo.setAttribute('aCenter', new THREE.BufferAttribute(sc, 3));
  sgeo.setAttribute('aAxis', new THREE.BufferAttribute(sa, 4));
  sgeo.setAttribute('aMisc', new THREE.BufferAttribute(sm, 3));
  sgeo.setAttribute('aCol', new THREE.BufferAttribute(sco, 3));
  sgeo.setAttribute('aSG', new THREE.BufferAttribute(ssg, 2));
  sgeo.setAttribute('aFx', new THREE.BufferAttribute(new Float32Array(cnt * 4), 4));
  sgeo.setAttribute('aDrift', new THREE.BufferAttribute(new Float32Array(cnt * 4), 4));
  const cx = lay.board.x + lay.board.w / 2;
  const uni = () => ({
    uTime: { value: 0 },
    uAnim: { value: 0 },
    uCx: { value: cx },
    uHw: { value: lay.board.w / 2 },
    uSun: { value: new THREE.Vector3(...theme.sun) },
    uAmb: { value: new THREE.Vector3(...theme.ambient) },
    uRim: { value: mirage ? new THREE.Vector3(0.55, 0.85, 1.0) : sea ? new THREE.Vector3(0.4, 0.95, 1.0) : dys ? new THREE.Vector3(0.9, 0.2, 0.35) : sengoku ? new THREE.Vector3(1.0, 0.7, 0.8) : rolo ? new THREE.Vector3(1.0, 0.88, 0.6) : ruins ? new THREE.Vector3(0.4, 0.9, 1.0) : dragon ? new THREE.Vector3(1.0, 0.45, 0.15) : king ? new THREE.Vector3(1.0, 0.85, 0.5) : new THREE.Vector3(0.5, 0.36, 0.95) },
    uShadow: { value: 0 },
    // ท้องฟ้าความฝันสว่าง = เงาจางกว่าอวกาศ
    uShadowA: { value: mirage ? 0.3 : sea ? 0.35 : rolo ? 0.4 : ruins ? 0.3 : king ? 0.4 : 0.6 },
  });
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: uni(), transparent: true, depthTest: true, depthWrite: true, side: THREE.DoubleSide });
  const smat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...uni(), uShadow: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false });
  const mesh = new THREE.Mesh(geo, mat);
  const shadow = new THREE.Mesh(sgeo, smat);
  for (const m of [shadow, mesh]) {
    m.matrixAutoUpdate = false;
    m.frustumCulled = false;
  }
  shadow.renderOrder = -1.9;
  mesh.renderOrder = -1.8;
  return {
    key,
    meshes: [shadow, mesh],
    setTime: (t, anim) => {
      for (const m of [mat, smat]) {
        m.uniforms.uTime!.value = t;
        m.uniforms.uAnim!.value = anim ? 1 : 0;
      }
    },
    dispose: () => {
      geo.dispose();
      sgeo.dispose();
      mat.dispose();
      smat.dispose();
    },
  };
}

/**
 * สนาม NewGen แบบ "อารีนา" (Field Accessories · เจ้าของโปรเจกต์ 2026-12-21 · ส่งภาพแนวทาง 6 ธีม)
 * พื้นทั้งจอ (ในแอ่ง + รอบนอก) วาดครั้งเดียวลงภาพ (bakeArena) แล้วทุกเฟรมแค่อ่านภาพนั้น (ARENA_SHOW_FRAG) = ลายละเอียดได้โดยไม่กินเครื่อง
 * ขั้นการวาด:
 *   1. SURF: แต่ละธีมให้ "ความสูง / สีผิว / แสงในตัว" ของทุกจุด (ความสูงจริง หน่วย = px ของระนาบก่อนย่อ · พื้นแอ่ง 0 · ขอบแอ่ง ≈ RIM เท่ากันทุกธีม)
 *   2. SHADE: ยิงรังสีเอียงแบบมองจากฝั่งผู้เล่นลงบนแผนที่ความสูง → เห็นหน้าผนัง/ข้างก้อนหินตามจริง + เงาทอด + มุมอับแสง + แสงจากของเรืองแสง
 * (วาดความลึกลงภาพ ไม่ใช่ผนัง 3 มิติแยกชิ้น → เห็นความลึกทั้งตอนเอียงกระดานและไม่เอียง และรูปขอบแอ่งเป็นรูปไหนก็ได้)
 * พิกัดของธีม (l): จุดกำเนิด = กลางเส้นแบ่งสนาม · y ชี้ไปหาผู้เล่นฝั่งนั้น · ฝั่งบนหมุน 180° (เหมือนแผ่นสนาม)
 * ออกแบบลายเองทั้งหมด (ภาพของเจ้าของโปรเจกต์ใช้เป็นแนวบรรยากาศ / ความลึก / ความละเอียดของรอยแตก)
 */
import type * as THREE_NS from 'three';
import type { FieldTheme } from './fieldThemes';

export type Rect = { x: number; y: number; w: number; h: number };
export type ArenaHalf = { theme: FieldTheme; /** ช่อง Field (พิกัดระนาบ) */ field: Rect | null; /** ช่องข้าง (เด็ค/แทรช/ไลฟ์ ฯลฯ) */ slots: Rect[]; /** โซนสปิริต / เน็กซัส / นอกมือ / เพลง (ธีมที่มี zones · null = ไม่มีโซนนั้น) */ zones?: (Rect | null)[] };
export type ArenaLayout = {
  /** ส่วนของระนาบที่วาดลงภาพ (คลุมทั้งจอ) */
  view: Rect;
  /** กรอบรวมของแผ่นสนามสองฝั่ง */
  board: Rect;
  /** y ของเส้นกลาง */
  mid: number;
  /** อัตราย่อของแผ่นสนาม */
  scale: number;
  top: ArenaHalf;
  bottom: ArenaHalf;
};
export type ArenaBake = { color: THREE_NS.WebGLRenderTarget; emis: THREE_NS.WebGLRenderTarget; view: Rect; dispose: () => void };

const MAX_SLOTS = 6;

const COMMON = /* glsl */ `
precision highp float;
precision highp int;
// จำนวนรอบลูปมาจาก uniform: ตัวแปล shader ของ Windows (D3D) คลี่ลูปที่รู้จำนวนรอบออกทั้งหมด = แปลนานเกือบ 10 วิ
uniform int uN3; uniform int uN5; uniform int uN9; uniform int uN25;
float h11(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 h22(vec2 p) { float n = h21(p); return vec2(n, h21(p + n + 7.31)); }
float vn(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) { float v = 0.0, a = 0.5; mat2 m = mat2(0.8, 0.6, -0.6, 0.8); for (int i = 0; i < uN5; i++) { v += a * vn(p); p = m * p * 2.03 + 17.1; a *= 0.5; } return v; }
`;

const SURF_LIB = /* glsl */ `
varying vec2 vUv;
uniform vec2 uOrigin;
uniform vec2 uSpan;
uniform float uS;
uniform vec2 uCtr;      // กลางเส้นแบ่งสนาม (ระนาบ)
uniform float uSign;    // 1 = ฝั่งล่าง · -1 = ฝั่งบน (หมุน 180°)
uniform vec2 uHalf;     // ครึ่งกว้างของกระดาน, ระยะเส้นกลาง → ขอบนอกแผ่นสนาม
uniform vec4 uField;    // ช่อง Field: กลาง x, y, ครึ่งกว้าง, ครึ่งสูง
uniform vec4 uSlots[${MAX_SLOTS}];
uniform vec4 uZone[4];  // โซนในช่อง Field: สปิริต / เน็กซัส / นอกมือ / เพลง (ธีมที่มี zones)
uniform vec3 uRail;      // สีรางแบ่งสองฝั่ง
uniform float uOut;     // 0 = ความสูง · 1 = สี · 2 = แสงในตัว
#define RIM 24.0
#define C3(r, g, b) (vec3(r, g, b) / 255.0)

float sat(float x) { return clamp(x, 0.0, 1.0); }
float line(float d, float w) { return 1.0 - smoothstep(w * 0.5, w * 0.5 + 1.1, abs(d)); }
float sdB(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
float sdR(vec2 p, vec2 b, float r) { return sdB(p, b - r) - r; }
float sdCham(vec2 p, vec2 b, float c) { p = abs(p); return max(max(p.x - b.x, p.y - b.y), (p.x + p.y - b.x - b.y + c) * 0.7071); }
float sdOct(vec2 p, float r) { p = abs(p); return max(max(p.x, p.y), (p.x + p.y) * 0.7071) - r; }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
// voronoi: x = ระยะถึงขอบเซลล์ (จริง) · y = ระยะถึงจุดกลาง · z,w = เลขสุ่มของเซลล์
vec4 voro(vec2 x) {
  vec2 n = floor(x), f = fract(x); vec2 mg = vec2(0.0), mr = vec2(0.0); float md = 8.0;
  for (int k = 0; k < uN9; k++) {
    vec2 g = vec2(float(k - (k / 3) * 3 - 1), float(k / 3 - 1)); vec2 r = g + 0.1 + 0.8 * h22(n + g) - f; float d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = g; }
  }
  float F1 = sqrt(md); md = 8.0;
  for (int k = 0; k < uN25; k++) {
    vec2 g = mg + vec2(float(k - (k / 5) * 5 - 2), float(k / 5 - 2)); vec2 r = g + 0.1 + 0.8 * h22(n + g) - f;
    if (dot(mr - r, mr - r) > 0.0001) md = min(md, dot(0.5 * (mr + r), normalize(r - mr)));
  }
  return vec4(md, F1, h21(n + mg + 3.3), h21(n + mg + 8.8));
}
vec2 warp(vec2 p, float f, float a) { return p + (vec2(vn(p * f), vn(p * f + 31.7)) - 0.5) * a; }
// รอยร้าว: เส้นขอบเซลล์ที่บิดตามเสียงรบกวน ขาดเป็นช่วง กว้างไม่เท่ากัน · คืน 0..1
float cracks(vec2 p, float sc, float w, float keep) {
  vec2 q = warp(p, 0.06, 11.0); q = warp(q, 0.25, 2.6);
  float e = voro(q / sc).x * sc;
  float m = smoothstep(1.0 - keep, 1.25 - keep, fbm(p / sc * 0.9 + 5.0) + 0.12);
  float ww = w * (0.35 + 1.1 * vn(p * 0.05)) * m;
  return (1.0 - smoothstep(ww * 0.4, ww + 0.7, e)) * step(0.02, m);
}
// รอยร้าว 3 ชั้นในลูปเดียว (เรียก cracks ที่เดียว = แปล shader เร็ว) · a/b/c = เลื่อนตำแหน่ง, ขนาดช่อง, ความกว้าง, ความถี่ (≤ 0 = ไม่มี)
vec3 crack3(vec2 l, vec4 a, vec4 b, vec4 c) {
  vec3 o = vec3(0.0);
  for (int i = 0; i < uN3; i++) {
    vec4 q = i == 0 ? a : i == 1 ? b : c;
    if (q.w <= 0.0) continue;
    float v = cracks(l + q.x, q.y, q.z, q.w);
    if (i == 0) o.x = v; else if (i == 1) o.y = v; else o.z = v;
  }
  return o;
}
// รอยฟันเฉียง (ร่องยาวพาดแผ่นหิน)
float gash(vec2 p, float seed) {
  float r = 0.0;
  for (int i = 0; i < uN3; i++) {
    float k = seed * 37.0 + float(i) * 5.7;
    if (h11(k) < 0.25) continue;
    vec2 q = rot(0.72 + h11(k + 1.0) * 0.45) * (p + (vec2(vn(p * 0.045 + k), vn(p * 0.045 + k + 9.0)) - 0.5) * 14.0);
    float o = (h11(k + 2.0) - 0.5) * 95.0;
    float w = (0.7 + 2.1 * h11(k + 3.0)) * (0.35 + 0.9 * vn(q * vec2(0.03, 0.2) + k));
    r = max(r, 1.0 - smoothstep(w * 0.5, w + 0.8, abs(q.y - o)));
  }
  return r;
}
// ก้อนหินเรียงตามขอบแอ่ง: s = ระยะตามขอบ · คืน ระยะถึงรอยต่อ (px) · id
float joint(float s, float len, float seed, out float id) {
  float g = s / len + seed * 3.17; float i = floor(g); float f = g - i;
  float a = 0.28 * (h11(i + seed) - 0.5), b = 1.0 + 0.28 * (h11(i + 1.0 + seed) - 0.5);
  if (f < a) { id = i - 1.0; return (a - f) * len; }
  if (f > b) { id = i + 1.0; return (f - b) * len; }
  id = i; return min(f - a, b - f) * len;
}
// แผ่นหินรองช่อง: ช่อง Field = 6 คอลัมน์ × 2 แถว (แถวใน = สปิริต สูงกว่า) · ช่องข้าง = ช่องละแผ่น
// คืน 0 = ไม่มี · 1 = แผ่นในสนาม · 2 = แผ่นช่องข้าง · lp = พิกัดจากกลางแผ่น · hs = ครึ่งขนาด · id = เลขสุ่ม · ci = จุดตัดของตาราง (ไว้วางหมุด)
float cellAt(vec2 l, out vec2 lp, out vec2 hs, out float id, out vec2 ci) {
  lp = vec2(0.0); hs = vec2(1.0); id = 0.0; ci = vec2(99.0);
  vec2 q = l - uField.xy + uField.zw; vec2 sz = 2.0 * uField.zw;
  if (sz.x > 1.0 && q.x > 0.0 && q.y > 0.0 && q.x < sz.x && q.y < sz.y) {
    float cw = sz.x / 6.0; float r1 = sz.y * 0.54;
    float row = q.y < r1 ? 0.0 : 1.0; float cx = floor(q.x / cw);
    hs = vec2(cw, row < 0.5 ? r1 : sz.y - r1) * 0.5;
    lp = vec2(q.x - (cx + 0.5) * cw, q.y - (row < 0.5 ? r1 * 0.5 : r1 + hs.y));
    id = h11(cx * 3.7 + row * 17.3 + 1.9);
    ci = vec2(q.x < cw * 0.5 || q.x > sz.x - cw * 0.5 ? 99.0 : mod(q.x + cw * 0.5, cw) - cw * 0.5, q.y - r1);
    return 1.0;
  }
  for (int i = 0; i < ${MAX_SLOTS}; i++) {
    vec4 s = uSlots[i];
    if (s.z < 1.0) continue;
    vec2 d = l - s.xy;
    if (abs(d.x) < s.z + 5.0 && abs(d.y) < s.w + 5.0) { lp = d; hs = s.zw + 5.0; id = h11(float(i) * 7.7 + 40.0); return 2.0; }
  }
  return 0.0;
}
// ตำแหน่งตามแนวขอบ (ใช้เรียงก้อนหินขอบ)
float along(vec2 l) { vec2 a = abs(l) - uHalf; return a.x > a.y ? l.y : l.x; }
`;

/** ผิวของแต่ละธีม: void surf(l, out h ความสูง, out a สี, out e แสงในตัว) */
const SURF: Record<number, string> = {
  // ---------------------------------------------------------------- 0 ซากหินแตก
  0: /* glsl */ `
float pit(vec2 l) {
  float d = sdR(l, uHalf + vec2(30.0, 26.0), 34.0);
  return d + (fbm(l * 0.02) - 0.5) * 20.0 + (vn(l * 0.07) - 0.5) * 7.0;
}
void surf(vec2 l, out float h, out vec3 a, out vec3 e) {
  e = vec3(0.0);
  float d = pit(l);
  vec2 lp = vec2(0.0), hs = vec2(1.0), ci = vec2(99.0); float id = 0.0, k = 0.0;
  if (d < 0.0) k = cellAt(l, lp, hs, id, ci);
  bool I = d < 0.0;
  vec3 CK = crack3(l, I ? vec4(90.0, 17.0, 1.0, 0.3) : vec4(0.0, 24.0, 2.4, 0.7), I ? vec4(id * 300.0, 58.0, 1.8, 0.44) : vec4(55.0, 58.0, 4.0, 0.75), I ? vec4(id * 70.0, 17.0, 0.8, 0.24) : vec4(0.0));
  float n1 = fbm(l * 0.008 + 3.0), n2 = fbm(l * 0.045), n3 = fbm(l * 0.22);
  if (d < 0.0) {
    // พื้นดินปูหินแผ่นไม่เป็นรูป
    vec4 v = voro(warp(l, 0.03, 14.0) / 44.0);
    float gap = 1.0 - smoothstep(1.0, 4.0, v.x * 44.0);
    a = mix(C3(84.0, 74.0, 68.0), C3(136.0, 122.0, 110.0), n2 * 0.65 + v.z * 0.35) * (0.78 + 0.44 * n3);
    a *= 1.0 - 0.55 * gap;
    h = (1.0 - gap) * (1.6 + v.w * 1.6) + n2 * 2.0 + n3;
    float ck = CK.x; h -= ck * 1.5; a *= 1.0 - 0.4 * ck;
    if (k > 0.5) {
      float ed = sdR(lp, hs - (k > 1.5 ? 1.0 : 9.0), 9.0) + (fbm(l * 0.06 + id * 9.0) - 0.5) * 15.0 + (vn(l * 0.3) - 0.5) * 3.0;
      float in_ = 1.0 - smoothstep(-1.6, 0.6, ed);
      if (in_ > 0.0) {
        float g = gash(lp, id); float c1 = CK.y; float c2 = CK.z;
        float pit_ = smoothstep(0.60, 0.70, fbm(warp(l, 0.12, 7.0) * 0.075 + id * 5.0)) * 0.6;
        float bev = smoothstep(-9.0, 0.0, ed);
        vec3 st = mix(C3(142.0, 144.0, 148.0), C3(212.0, 212.0, 206.0), sat(n2 * 0.9 + id * 0.3)) * (0.84 + 0.3 * n3);
        st = mix(st, C3(150.0, 152.0, 128.0), smoothstep(0.55, 0.75, n1 + n2 * 0.25) * 0.5);
        float dk = max(max(g, c1), c2 * 0.7);
        st *= (1.0 - 0.68 * dk) * (1.0 - 0.3 * pit_) * (1.0 - 0.15 * bev);
        a = mix(a, st, in_);
        h = mix(h, 9.0 + n2 * 1.8 + n3 * 0.9 - bev * bev * 4.0 - g * 5.0 - c1 * 4.0 - c2 * 1.8 - pit_ * 1.5, in_);
      }
    }
    // หญ้าขึ้นตามขอบแอ่ง
    float ms = smoothstep(-34.0, -2.0, d) * smoothstep(0.45, 0.62, fbm(l * 0.018 + 40.0));
    a = mix(a, mix(C3(52.0, 78.0, 34.0), C3(118.0, 146.0, 62.0), vn(l * 0.35)), ms * 0.85); h += ms * vn(l * 0.35) * 4.0;
  } else {
    // ขอบ: ก้อนหินมนเรียงซ้อน แล้วเป็นพื้นหินแผ่นใหญ่แตก สลับน้ำหมอก
    vec4 c = voro(warp(l, 0.04, 8.0) / 27.0);
    float cob = 1.0 - smoothstep(34.0, 46.0, d + (n2 - 0.5) * 26.0);
    float dome = sqrt(sat(c.x * 2.6)) * (1.0 - 0.35 * smoothstep(0.2, 0.7, c.y));
    vec3 ca = mix(C3(102.0, 110.0, 108.0), C3(168.0, 174.0, 168.0), c.z * 0.6 + n2 * 0.4) * (0.42 + 0.58 * dome) * (0.8 + 0.4 * n3);
    float ch = RIM - 10.0 + dome * (11.0 + c.w * 4.0) + n3 * 1.6;
    vec4 b = voro(warp(l + 500.0, 0.012, 40.0) / 118.0);
    float slab = step(0.4, b.z) * smoothstep(3.0, 8.0, b.x * 128.0);
    float c1 = CK.x, c2 = CK.y;
    vec3 sa = mix(C3(108.0, 112.0, 106.0), C3(164.0, 166.0, 154.0), n2) * (1.0 - 0.62 * max(c1, c2)) * (0.8 + 0.4 * n3);
    float water = smoothstep(0.0, 1.0, (1.0 - slab)) * smoothstep(48.0, 90.0, d);
    vec3 ga = mix(C3(56.0, 60.0, 48.0), C3(92.0, 92.0, 72.0), n3);
    vec3 wa = mix(C3(48.0, 84.0, 98.0), C3(142.0, 180.0, 196.0), fbm(warp(l, 0.01, 50.0) * 0.012));
    a = mix(ga, wa, water * 0.9); h = 11.0 + n3 * 2.0 * (1.0 - water) - water * 7.0;
    a = mix(a, sa, slab); h = mix(h, 20.0 + b.w * 9.0 - c1 * 3.0 - c2 * 6.0 + n2 * 3.0, slab);
    a = mix(a, ca, cob); h = mix(h, ch, cob);
    float ms = smoothstep(0.5, 0.6, fbm(l * 0.013 + 11.0) + (0.5 - dome) * 0.1) * (1.0 - water * 0.5);
    vec4 lf = voro(l / vec2(7.0, 5.0));
    a = mix(a, mix(C3(42.0, 66.0, 26.0), C3(124.0, 156.0, 58.0), lf.z * 0.6 + n3 * 0.4), ms * 0.92); h += ms * (3.0 + lf.z * 6.0 * smoothstep(0.7, 0.1, lf.y));
  }
}`,
  // ---------------------------------------------------------------- 1 ป่า
  1: /* glsl */ `
float pit(vec2 l) {
  float t = sat(abs(l.y) / uHalf.y);
  return sdR(l, uHalf + vec2(24.0 + 44.0 * (1.0 - t * t), 24.0), 50.0);
}
vec3 leaf(vec2 l, float n) { return mix(C3(34.0, 62.0, 22.0), C3(138.0, 158.0, 62.0), n); }
void surf(vec2 l, out float h, out vec3 a, out vec3 e) {
  e = vec3(0.0);
  float d = pit(l);
  vec2 lp = vec2(0.0), hs = vec2(1.0), ci = vec2(99.0); float id = 0.0, k = 0.0;
  if (d < 0.0) k = cellAt(l, lp, hs, id, ci);
  bool I = d < 0.0;
  vec3 CK = crack3(l, I ? vec4(id * 200.0, 52.0, 1.6, 0.34) : vec4(0.0, 26.0, 1.6, 0.4), I ? vec4(id * 90.0, 16.0, 0.8, 0.2) : vec4(0.0), vec4(0.0));
  float n1 = fbm(l * 0.009 + 3.0), n2 = fbm(l * 0.045), n3 = fbm(l * 0.25);
  float gr = smoothstep(0.42, 0.62, n1 * 0.8 + n2 * 0.32);
  vec3 dirt = mix(C3(142.0, 104.0, 56.0), C3(190.0, 156.0, 98.0), n2) * (0.8 + 0.4 * n3);
  vec3 grass = leaf(l, n2 * 0.7 + n3 * 0.45 - 0.1);
  if (d < 0.0) {
    a = mix(dirt, grass, gr); h = gr * (1.0 + n3 * 3.0) + n2 * 1.5;
    if (k > 0.5) {
      float wn = (n2 - 0.5) * 3.0;
      // แผ่นฐานสี่เหลี่ยม ขอบบิ่น
      float bs = sdR(lp, hs - 2.5, 3.0) + (vn(l * 0.12 + id * 7.0) - 0.5) * 3.0;
      float bIn = 1.0 - smoothstep(-1.2, 0.4, bs);
      vec3 st = mix(C3(154.0, 142.0, 112.0), C3(204.0, 194.0, 164.0), sat(n2 * 0.7 + id * 0.4)) * (0.82 + 0.34 * n3);
      float R = min(hs.x, hs.y) - 13.0;
      float sh = 3.0 - smoothstep(-5.0, 0.0, bs) * 1.6; float dk = 0.0;
      if (k < 1.5) {
        // มุมสลักสามเหลี่ยม + แท่นแปดเหลี่ยมยกสูง ร่องซ้อน + ใบไม้สี่แฉกกลางแผ่น
        float oc = sdOct(lp, R) + wn * 0.3;
        float up = 1.0 - smoothstep(-2.6, 0.4, oc); sh += up * 5.0;
        dk = max(dk, line(oc - 3.5, 1.6));
        dk = max(dk, line(sdOct(lp, R - 11.0), 2.0) * 0.9);
        float an = atan(lp.y, lp.x); float rr = length(lp);
        float petal = rr - (R * 0.33 + R * 0.19 * cos(an * 4.0));
        dk = max(dk, line(petal, 1.9)); dk = max(dk, line(abs(lp.x) - abs(lp.y), 1.3) * step(rr, R * 0.33) * 0.8);
        dk = max(dk, line(sdB(rot(0.7854) * lp, vec2(R * 0.60)), 1.4) * step(petal, 900.0) * step(0.0, petal) * 0.8);
      } else dk = max(dk, line(bs + 8.0, 1.8));
      float c1 = CK.x, c2 = CK.y;
      dk = dk * (0.55 + 0.6 * n2); 
      st *= (1.0 - 0.42 * dk) * (1.0 - 0.6 * max(c1, c2 * 0.7)); sh += n2 * 1.2 + n3 * 0.5 - dk * 2.2 - c1 * 3.0 - c2 * 1.2;
      // มอสเกาะ/ดินกลบบางส่วน
      float ms = smoothstep(0.56, 0.68, fbm(l * 0.024 + id * 2.0) + smoothstep(-16.0, 0.0, bs) * 0.13);
      st = mix(st, grass * 1.05, ms * 0.85); sh += ms * n3 * 2.5;
      float bury = smoothstep(0.60, 0.72, fbm(l * 0.019 + 77.0)); 
      a = mix(a, st, bIn * (1.0 - bury * 0.7)); h = mix(h, sh, bIn);
    }
  } else {
    float id1, id2; float s = along(l);
    float j1 = joint(s, 36.0, 1.0, id1), j2 = joint(s, 46.0, 5.0, id2);
    a = mix(dirt, grass, smoothstep(0.35, 0.55, n1 * 0.7 + n2 * 0.4)); h = 7.0 + n2 * 4.0 + gr * n3 * 4.0;
    // ทางเดินหินก้อนเล็กกระจาย
    vec2 pg = rot(0.05) * l / 25.0; vec2 pi = floor(pg); vec2 pf = fract(pg) - 0.5; vec2 jt = h22(pi) - 0.5;
    float pv = step(0.52, h21(pi + 9.0) + (1.0 - sat((d - 40.0) / 160.0)) * 0.16);
    float pd = sdR(rot(jt.x * 0.35) * (pf - jt * 0.12), vec2(0.36 + jt.y * 0.12, 0.36), 0.05) * 25.0 + (n3 - 0.5) * 2.5;
    float pIn = pv * (1.0 - smoothstep(-1.2, 0.4, pd));
    a = mix(a, mix(C3(158.0, 148.0, 118.0), C3(206.0, 198.0, 170.0), h21(pi)) * (0.8 + 0.4 * n3), pIn); h = mix(h, 12.0 + jt.y * 3.0, pIn);
    // กำแพงก้อนหินสองชั้น (ชั้นนอกเตี้ยกว่า พังเป็นช่วง)
    float b2 = step(0.3, h11(id2 + 3.0)); float w2 = (1.0 - smoothstep(48.0, 50.0, d)) * b2 * smoothstep(0.6, 2.4, j2) ;
    vec3 ba = mix(C3(148.0, 142.0, 122.0), C3(212.0, 206.0, 186.0), n2);
    a = mix(a, ba * (0.72 + 0.3 * h11(id2)) * (0.8 + 0.4 * n3), w2); h = mix(h, 15.0 + h11(id2 + 1.0) * 3.0, w2);
    float w1 = 1.0 - smoothstep(27.0, 29.0, d); float bv = min(min(j1, 28.0 - d), d + 3.0);
    vec3 b1 = ba * (0.8 + 0.3 * h11(id1 + 7.0)) * (0.8 + 0.4 * n3); float jn = smoothstep(0.4, 2.0, j1);
    float ck = CK.x;
    b1 *= (0.35 + 0.65 * jn) * (1.0 - 0.5 * ck);
    a = mix(a, b1, w1); h = mix(h, RIM - 6.0 * (1.0 - jn) + (h11(id1) - 0.5) * 4.0 - 2.5 * (1.0 - smoothstep(0.0, 5.0, bv)) - ck * 2.0, w1);
    float ms = smoothstep(0.56, 0.66, fbm(l * 0.02 + 21.0)); a = mix(a, grass, ms * 0.85); h += ms * n3 * 4.0;
    // พุ่มไม้รอบนอก
    float tr = d - 118.0 - (n1 - 0.5) * 190.0;
    if (tr > 0.0) {
      vec4 t1 = voro(l / 62.0), t2 = voro(warp(l, 0.1, 6.0) / 13.0), t3 = voro(l / 5.0);
      float dm = 1.0 - sat(t1.y * 0.95);
      float hh = 28.0 + 22.0 * dm + 9.0 * (1.0 - t2.y) + 3.0 * (1.0 - t3.y);
      vec3 ta = mix(C3(18.0, 46.0, 26.0), C3(78.0, 132.0, 52.0), sat(dm * 0.45 + (1.0 - t2.y) * 0.35 + t3.z * 0.3 - 0.12));
      float tq = tr + (t1.z - 0.5) * 26.0 + (t2.z - 0.5) * 14.0; float in_ = smoothstep(0.0, 4.0, tq); a = mix(a, ta * (0.55 + 0.45 * smoothstep(0.0, 26.0, tq)), in_); h = mix(h, mix(12.0, hh, sqrt(sat(tq / 40.0))), in_);
    }
  }
}`,
  // ---------------------------------------------------------------- 2 ป่าหิมะ
  2: /* glsl */ `
float pit(vec2 l) {
  float bay = 46.0 * sat((uHalf.y * 0.62 - abs(l.y)) / 46.0);
  float d = max(sdCham(l, uHalf + vec2(26.0 + bay, 24.0), 0.0), (abs(l.x) + abs(l.y) - uHalf.x - uHalf.y - 14.0) * 0.7071);
  return d + (fbm(l * 0.03) - 0.5) * 9.0;
}
void surf(vec2 l, out float h, out vec3 a, out vec3 e) {
  e = vec3(0.0);
  float d = pit(l);
  vec2 lp = vec2(0.0), hs = vec2(1.0), ci = vec2(99.0); float id = 0.0, k = 0.0;
  if (d < 0.0) k = cellAt(l, lp, hs, id, ci);
  bool I = d < 0.0;
  vec3 CK = crack3(l, I ? vec4(id * 210.0, 54.0, 1.6, 0.34) : vec4(0.0), vec4(0.0), vec4(0.0));
  float n1 = fbm(l * 0.008 + 9.0), n2 = fbm(l * 0.04), n3 = fbm(l * 0.22);
  float soft = fbm(warp(l, 0.02, 24.0) * 0.016);
  vec3 snow = mix(C3(146.0, 182.0, 218.0), C3(238.0, 246.0, 250.0), sat(soft * 1.25 - 0.05 + (n3 - 0.5) * 0.25));
  if (d < 0.0) {
    float bare = smoothstep(0.52, 0.66, fbm(l * 0.02 + 60.0));
    a = mix(snow, mix(C3(104.0, 116.0, 120.0), C3(168.0, 166.0, 138.0), n2), bare * 0.6); h = 1.5 + soft * 3.5 * (1.0 - bare) + n3;
    if (k > 0.5) {
      float bs = sdR(lp, hs - 2.5, 4.0) + (vn(l * 0.12) - 0.5) * 2.5; float bIn = 1.0 - smoothstep(-1.2, 0.4, bs);
      vec3 st = mix(C3(96.0, 122.0, 134.0), C3(158.0, 176.0, 172.0), sat(n2 * 0.8 + id * 0.3)) * (0.8 + 0.38 * n3);
      float sh = 3.0 - smoothstep(-5.0, 0.0, bs) * 1.5, dk = 0.0; float R = min(hs.x, hs.y) - 12.0;
      if (k < 1.5) {
        // แท่นกลมสลักผลึกหิมะหกแฉก
        float rr = length(lp); float up = 1.0 - smoothstep(R - 2.6, R + 0.4, rr); sh += up * 5.0;
        dk = max(line(rr - R - 3.0, 1.5), line(rr - R + 9.0, 2.0));
        float an = atan(lp.y, lp.x); float sa = abs(mod(an + 0.5236, 1.0472) - 0.5236);
        vec2 q = vec2(cos(sa), sin(sa)) * rr;
        dk = max(dk, line(q.y, 2.0) * step(rr, R - 14.0));
        for (int i = 0; i < 3; i++) { float o = R * (0.26 + 0.18 * float(i)); vec2 b = rot(1.0472) * (q - vec2(o, 0.0)); dk = max(dk, line(b.y, 1.6) * step(0.0, b.x) * step(b.x, R * (0.24 - 0.04 * float(i)))); }
      } else dk = line(bs + 8.0, 1.8);
      float c1 = CK.x;
      st *= (1.0 - 0.45 * dk) * (1.0 - 0.55 * c1); sh += n2 - dk * 2.2 - c1 * 3.0;
      // หิมะกองทับบางส่วน (หนาที่ขอบแผ่น)
      float pile = smoothstep(0.50, 0.63, fbm(warp(l, 0.03, 16.0) * 0.021 + id * 0.6) + smoothstep(-20.0, 0.0, bs) * 0.14);
      st = mix(st, snow * 1.02, pile * 0.93); sh += pile * 2.6;
      a = mix(a, st, bIn); h = mix(h, sh, bIn);
    }
  } else {
    float id1; float s = along(l); float j1 = joint(s, 66.0, 2.0, id1);
    a = snow; h = 11.0 + soft * 11.0 + n3;
    // ขอบหินก้อนยาว หิมะคลุมหลัง
    float w1 = 1.0 - smoothstep(25.0, 28.0, d); float jn = smoothstep(0.4, 2.6, j1);
    vec3 st = mix(C3(98.0, 126.0, 152.0), C3(162.0, 186.0, 204.0), n2 * 0.6 + h11(id1) * 0.4) * (0.4 + 0.6 * jn) * (0.82 + 0.36 * n3);
    float cap = smoothstep(0.40, 0.52, fbm(l * 0.03 + 8.0) + smoothstep(2.0, 14.0, d) * 0.16);
    st = mix(st, snow * 1.03, cap * jn);
    a = mix(a, st, w1); h = mix(h, RIM - 7.0 * (1.0 - jn) + cap * 3.0 + (h11(id1 + 4.0) - 0.5) * 3.0, w1);
    // ต้นสนมองจากบน: กิ่งแฉก ปลายมีหิมะ
    for (int k = 0; k < uN9; k++) {
      vec2 g = floor(l / 118.0) + vec2(float(k - (k / 3) * 3 - 1), float(k / 3 - 1)); vec2 r2 = h22(g + 2.0); vec2 c = (g + 0.25 + 0.5 * r2) * 118.0;
      if (h21(g + 5.0) < 0.22 || pit(c) < 92.0) continue;
      vec2 q = l - c; float rr = length(q); float R = 46.0 + 26.0 * r2.x; float an = atan(q.y, q.x) + r2.y * 6.0;
      float tw = rr + 7.0 * abs(sin(an * 5.0 + rr * 0.05)) + 5.0 * vn(vec2(an * 9.0, rr * 0.14)) + 3.0 * vn(l * 0.4);
      if (tw < R) {
        float lay = fract(tw / 13.0); float t = 1.0 - tw / R;
        float hh = 18.0 + t * 42.0 + lay * 5.0;
        if (hh > h) { h = hh; a = mix(C3(14.0, 44.0, 58.0), C3(52.0, 98.0, 92.0), t * 0.6 + (1.0 - lay) * 0.3); a = mix(a, snow, smoothstep(0.55, 0.95, lay + (vn(l * 0.12) - 0.5) * 0.9) * 0.85); }
      }
    }
  }
  // ตะเกียงอุ่นรอบสนาม
  for (int i = 0; i < 5; i++) {
    float fi = float(i); vec2 c = i == 0 ? vec2(-uHalf.x - 128.0, uHalf.y * 0.42) : i == 1 ? vec2(uHalf.x + 132.0, uHalf.y * 0.30) : i == 2 ? vec2(-uHalf.x * 0.62, uHalf.y + 64.0) : i == 3 ? vec2(uHalf.x * 0.46, uHalf.y + 66.0) : vec2(uHalf.x + 40.0, 40.0);
    vec2 q = l - c; float rr = length(q);
    e += C3(255.0, 176.0, 72.0) * (0.34 * exp(-rr * rr / 3400.0));
    if (rr < 9.0) { a = rr < 4.5 ? C3(255.0, 240.0, 190.0) : C3(52.0, 44.0, 40.0); h = max(h, 26.0 - rr * 0.6); if (rr < 4.5) e += C3(255.0, 214.0, 130.0) * 0.9; }
  }
}`,
  // ---------------------------------------------------------------- 3 กรงพิธีกรรม
  3: /* glsl */ `
float pit(vec2 l) {
  float bay = 58.0 * sat((uHalf.y * 0.46 - abs(l.y)) / 26.0);
  return max(sdB(l, uHalf + vec2(24.0 + bay, 24.0)), (abs(l.x) + abs(l.y) - uHalf.x - uHalf.y - 12.0) * 0.7071);
}
void surf(vec2 l, out float h, out vec3 a, out vec3 e) {
  e = vec3(0.0);
  float d = pit(l);
  vec2 lp = vec2(0.0), hs = vec2(1.0), ci = vec2(99.0); float id = 0.0, k = 0.0;
  if (d < 0.0) k = cellAt(l, lp, hs, id, ci);
  bool I = d < 0.0;
  vec3 CK = crack3(l, I ? vec4(0.0, 38.0, 1.5, 0.45) : vec4(0.0, 36.0, 2.2, 0.55), I ? vec4(id * 200.0, 54.0, 1.5, 0.32) : vec4(33.0, 34.0, 1.6, 0.4), I ? vec4(id * 80.0, 15.0, 0.7, 0.18) : vec4(0.0));
  float n1 = fbm(l * 0.008 + 5.0), n2 = fbm(l * 0.04), n3 = fbm(l * 0.24);
  vec3 lo = C3(74.0, 77.0, 90.0), hi = C3(152.0, 156.0, 170.0);
  if (d < 0.0) {
    // พื้นหินชนวนปูสลับ
    vec2 g = l / vec2(74.0, 38.0); g.x += 0.5 * mod(floor(g.y), 2.0); vec2 gi = floor(g), gf = (0.5 - abs(fract(g) - 0.5)) * vec2(74.0, 38.0);
    float sm = 1.0 - smoothstep(0.5, 2.0, min(gf.x, gf.y));
    float ck = CK.x;
    a = mix(lo, hi, sat(n2 * 0.6 + h21(gi) * 0.25)) * (0.8 + 0.4 * n3) * (1.0 - 0.5 * max(sm, ck)); h = h21(gi + 2.0) * 1.2 + n2 * 1.4 - sm * 2.0 - ck * 1.6;
    if (k > 0.5) {
      float bs = sdB(lp, hs - 2.5) + (vn(l * 0.1) - 0.5) * 1.2; float bIn = 1.0 - smoothstep(-1.0, 0.2, bs);
      float R = min(hs.x, hs.y); vec2 p = lp; float dk = line(bs + 9.0, 2.2);
      float blk = id;
      if (k < 1.5) {
        // บล็อกเรียงกังหันรอบแผ่นกลาง
        vec2 u = hs - 13.0; float m = min(u.x, u.y) * 0.42; vec2 q = p; float cs = sdB(q, vec2(m));
        dk = max(dk, line(cs, 2.0));
        float ins = step(sdB(p, u + 1.0), 0.0) * step(0.0, cs);
        float arms = max(max(line(q.y + m, 2.0) * step(-m, q.x), line(q.y - m, 2.0) * step(q.x, m)), max(line(q.x - m, 2.0) * step(-m, q.y), line(q.x + m, 2.0) * step(q.y, m)));
        dk = max(dk, arms * ins);
        float half_ = max(line(q.x - m * 0.2 - (id - 0.5) * 20.0, 1.5) * step(m, abs(q.y)), line(q.y + m * 0.15 - (id - 0.5) * 16.0, 1.5) * step(m, abs(q.x)));
        dk = max(dk, half_ * ins * 0.8);
        blk = h21(floor(q / m) + id * 7.0);
        // อักขระเล็กกลางบางแผ่น เรืองม่วงจาง
        if (id > 0.62) { float rr = length(q); float gl = max(line(rr - m * 0.58, 1.4), line(sdB(rot(0.7854) * q, vec2(m * 0.33)), 1.4)); e += C3(150.0, 108.0, 255.0) * gl * 0.34 * bIn; dk = max(dk, gl * 0.6); }
      }
      float c1 = CK.y, c2 = CK.z;
      vec3 st = mix(lo * 1.12, hi * 1.08, sat(n2 * 0.65 + blk * 0.42)) * (0.82 + 0.34 * n3) * (1.0 - 0.52 * dk) * (1.0 - 0.5 * max(c1, c2 * 0.7));
      a = mix(a, st, bIn); h = mix(h, 5.5 + blk * 0.9 + n2 * 1.2 - smoothstep(-4.0, 0.0, bs) * 2.4 - dk * 2.6 - c1 * 2.6 - c2, bIn);
    }
  } else {
    float id1; float j1 = joint(along(l), 104.0, 2.0, id1);
    // พื้นรอบนอกมืด + ก้อนหินเหลี่ยมใหญ่ล้มเอียง
    vec4 b = voro(warp(l, 0.01, 30.0) / 34.0); float gp = 1.0 - smoothstep(0.5, 3.0, b.x * 34.0);
    a = mix(lo * 0.72, hi * 0.66, b.z * 0.5 + n2 * 0.5) * (0.8 + 0.4 * n3) * (1.0 - 0.5 * gp); h = 9.0 + b.w * 3.0 - gp * 3.0 + n2 * 2.0;
    float ms = smoothstep(0.58, 0.68, fbm(l * 0.014 + 71.0)); a = mix(a, mix(C3(24.0, 44.0, 38.0), C3(62.0, 88.0, 58.0), n3), ms * 0.75); h += ms * n3 * 4.0;
    vec4 r = voro(l / 112.0 + 4.0); vec2 rq = l - vec2(0.0);
    vec2 gc = vec2(uHalf.x + 140.0, uHalf.y * 0.72), gc2 = vec2(-uHalf.x - 140.0, uHalf.y * 0.72);
    float free = min(length(l - gc), length(l - gc2)) - 84.0;
    float big = step(0.42, r.z) * smoothstep(3.0, 6.0, r.x * 112.0 - 8.0) * smoothstep(46.0, 52.0, d) * step(0.0, free);
    float tilt = dot(l * 0.018, vec2(cos(r.w * 6.28), sin(r.w * 6.28))); float ck = CK.x;
    a = mix(a, mix(lo * 0.9, hi * 0.95, r.w * 0.5 + n2 * 0.4) * (0.8 + 0.4 * n3) * (1.0 - 0.5 * ck), big); h = mix(h, 30.0 + r.w * 16.0 + sin(tilt) * 9.0 - ck * 3.0, big);
    // ขอบแอ่งหินขัด มีร่องคู่
    float w1 = 1.0 - smoothstep(25.0, 26.0, d); float jn = smoothstep(0.4, 1.8, j1); float gv = max(line(d - 8.0, 2.0), line(d - 19.0, 1.4));
    float ck2 = CK.y;
    vec3 st = mix(lo * 1.15, hi * 1.12, n2 * 0.6 + h11(id1) * 0.3) * (0.82 + 0.36 * n3) * (0.45 + 0.55 * jn) * (1.0 - 0.45 * gv) * (1.0 - 0.45 * ck2);
    a = mix(a, st, w1); h = mix(h, RIM - 4.0 * (1.0 - jn) - gv * 2.5 - ck2 * 2.0 - 2.5 * (1.0 - smoothstep(0.0, 3.0, d)), w1);
    // วงอักขระสลักบนพื้น + ผลึกม่วงสี่มุม
    for (int i = 0; i < 2; i++) {
      vec2 q = l - (i == 0 ? gc : gc2); float rr = length(q), an = atan(q.y, q.x);
      float pl = sdR(q, vec2(76.0), 6.0); float pIn = (1.0 - smoothstep(-1.0, 0.5, pl)) * step(28.0, d);
      a = mix(a, mix(lo, hi, n2) * (0.75 + 0.4 * n3) * (1.0 - 0.4 * line(pl + 7.0, 2.0)), pIn); h = mix(h, 17.0 - line(pl + 7.0, 2.0) * 2.0, pIn);
      float ring = max(max(line(rr - 60.0, 2.0), line(rr - 40.0, 1.8)), line(rr - 24.0, 1.2));
      float sg = floor((an + 3.1416) / 6.2832 * 26.0); float sf = fract((an + 3.1416) / 6.2832 * 26.0) - 0.5; vec2 gq = vec2(sf * rr * 0.2417, rr - 50.0);
      float ru = max(line(gq.x - (h11(sg) - 0.5) * 5.0, 1.4), line(gq.y - (h11(sg + 3.0) - 0.5) * 9.0, 1.4)) * step(abs(gq.x), 4.4) * step(abs(gq.y), 6.5);
      float st6 = 0.0; for (int k6 = 0; k6 < 4; k6++) { vec2 z = rot(0.7854 * float(k6)) * q; st6 = max(st6, line(abs(z.y) - 17.0, 1.0)); } st6 *= step(rr, 40.0);
      float gl = max(max(ring, ru), st6 * 0.8) * pIn;
      e += C3(140.0, 118.0, 255.0) * gl * 0.72 + C3(96.0, 64.0, 220.0) * 0.20 * exp(-rr * rr / 5200.0);
      for (int m = 0; m < 4; m++) {
        vec2 c = vec2(m < 2 ? -70.0 : 70.0, mod(float(m), 2.0) < 0.5 ? -70.0 : 70.0); vec2 z = q - c; float cr = sdOct(rot(0.4) * z, 0.0);
        if (cr < 11.0) { float t = 1.0 - cr / 11.0; h = max(h, 18.0 + t * 40.0); a = mix(C3(74.0, 40.0, 160.0), C3(200.0, 160.0, 255.0), t); e += C3(140.0, 84.0, 255.0) * (0.25 + 0.5 * t); }
      }
    }
  }
}`,
  // ---------------------------------------------------------------- 4 วิหารทะเลทราย
  4: /* glsl */ `
float pit(vec2 l) {
  float d = sdB(l, uHalf + vec2(22.0, 24.0));
  d = min(d, sdB(l, vec2(uHalf.x + 46.0, uHalf.y * 0.76)));
  return min(d, sdB(l, vec2(uHalf.x + 74.0, uHalf.y * 0.40)));
}
vec3 gold(float n) { return mix(C3(150.0, 100.0, 22.0), C3(250.0, 202.0, 72.0), n); }
void surf(vec2 l, out float h, out vec3 a, out vec3 e) {
  e = vec3(0.0);
  float d = pit(l);
  vec2 lp = vec2(0.0), hs = vec2(1.0), ci = vec2(99.0); float id = 0.0, k = 0.0;
  if (d < 0.0) k = cellAt(l, lp, hs, id, ci);
  bool I = d < 0.0;
  vec3 CK = crack3(l, I ? vec4(id * 200.0, 58.0, 1.7, 0.32) : vec4(0.0, 20.0, 1.6, 0.5), I ? vec4(id * 80.0, 16.0, 0.8, 0.2) : vec4(60.0, 32.0, 1.8, 0.5), vec4(0.0));
  float n1 = fbm(l * 0.007 + 5.0), n2 = fbm(l * 0.04), n3 = fbm(l * 0.24);
  float worn = smoothstep(0.30, 0.52, fbm(l * 0.05 + 12.0));
  vec3 sand = mix(C3(150.0, 116.0, 74.0), C3(214.0, 178.0, 122.0), sat(n1 * 0.6 + n2 * 0.5)) * (0.86 + 0.28 * n3);
  vec3 s0 = C3(140.0, 112.0, 78.0), s1 = C3(200.0, 170.0, 122.0);
  if (d < 0.0) {
    vec2 g = l / 58.0; vec2 gi = floor(g), gf = (0.5 - abs(fract(g) - 0.5)) * 58.0; float sm = 1.0 - smoothstep(0.4, 1.8, min(gf.x, gf.y));
    a = mix(s0 * 0.8, s1 * 0.84, sat(n2 * 0.7 + h21(gi) * 0.25)) * (0.82 + 0.36 * n3) * (1.0 - 0.45 * sm); h = n2 * 1.4 - sm * 1.6 + h21(gi);
    // แถบก้างปลาฝังทองข้างกระดาน/แนวเส้นกลาง
    if (abs(l.x) > uHalf.x + 6.0 || abs(l.y) < 26.0) {
      vec2 q = vec2(l.x, l.y); float zg = abs(fract(q.x / 22.0) - 0.5) * 22.0; float hb = fract((q.y + zg) / 9.0);
      float hg = smoothstep(0.08, 0.2, hb) * (1.0 - smoothstep(0.8, 0.92, hb)); float gd = step(0.5, h11(floor((q.y + zg) / 9.0) * 1.7 + floor(q.x / 11.0) * 0.37));
      vec3 hc = mix(s1 * 0.9, gold(n2), gd * worn * 0.85) * (0.8 + 0.4 * n3); a = mix(a * 0.55, hc, hg); h += hg * 2.4;
    }
    if (k > 0.5) {
      vec2 nb = hs - 3.0; float nt = k < 1.5 ? 15.0 : 9.0;
      float bs = min(min(sdB(lp, nb - vec2(0.0, nt)), sdB(lp, nb - vec2(nt, 0.0))), sdB(lp, nb - nt * 0.5)) + (vn(l * 0.14) - 0.5) * 2.0;
      float bIn = 1.0 - smoothstep(-1.0, 0.3, bs);
      float c1 = CK.x, c2 = CK.y;
      float t2 = 1.0 - smoothstep(-9.0, -7.4, bs); float dk = line(bs + 4.5, 1.4); float gd = 0.0;
      if (k < 1.5) {
        // ทองฝัง: วงแปดเหลี่ยมหนา + บั้งสี่ทิศ + มุม
        float R = min(hs.x, hs.y) - 20.0; float oc = sdOct(lp, R * 0.66);
        vec2 q = abs(lp); 
        gd = max(gd, smoothstep(-7.0, -6.0, oc) * (1.0 - smoothstep(-1.0, 0.0, oc)));
        float ch = abs(q.x + q.y - R * 1.18); gd = max(gd, (1.0 - smoothstep(2.6, 3.6, ch)) * step(R * 0.30, min(q.x, q.y)));
        vec2 z = q.x > q.y ? q.xy : q.yx; float tv = z.x - R * 0.74 - z.y * 0.9; gd = max(gd, (1.0 - smoothstep(2.0, 3.0, abs(tv))) * step(z.x, R + 3.0) * step(z.y, R * 0.28));
        dk = max(dk, line(oc + 11.0, 1.2)); dk = max(dk, line(oc - 3.0, 1.2));
      } else gd = 1.0 - smoothstep(1.4, 2.4, abs(bs + 13.0));
      float leaf = gd * worn * (1.0 - c1);
      vec3 st = mix(s0, s1, sat(n2 * 0.75 + id * 0.3)) * (0.82 + 0.34 * n3) * (1.0 - 0.4 * dk) * (1.0 - 0.55 * max(c1, c2 * 0.7)) * (1.0 - 0.22 * gd);
      st = mix(st, gold(sat(n2 * 0.7 + n3 * 0.5)), leaf);
      a = mix(a, st, bIn); h = mix(h, 4.0 + t2 * 3.4 + n2 * 1.2 - dk * 1.6 - gd * 1.3 - c1 * 3.0 - c2 * 1.2 - smoothstep(-3.0, 0.0, bs) * 1.6, bIn);
      // หมุดหินสี่เหลี่ยมที่จุดตัดตาราง
      if (k < 1.5) { float sd = sdB(ci, vec2(8.5)); float si = 1.0 - smoothstep(-1.0, 0.3, sd); a = mix(a, s1 * (0.75 + 0.35 * n3) * (1.0 - 0.5 * line(sd + 4.0, 1.2)), si); h = mix(h, 10.0 - line(sd + 4.0, 1.2) * 2.0, si); }
    }
    float dr = smoothstep(0.56, 0.72, fbm(warp(l, 0.015, 40.0) * 0.012 + 33.0)) * 0.8; a = mix(a, sand, dr * 0.8); h += dr * 1.4;
  } else {
    float id1; float j1 = joint(along(l), 78.0, 2.0, id1);
    float rip = sin(dot(warp(l, 0.012, 50.0), vec2(0.10, 0.24))) * 0.5 + 0.5;
    a = sand * (0.93 + 0.1 * rip); h = 12.0 + n1 * 11.0 + rip * 0.9;
    // เศษหิน + เสาหัก
    vec4 r = voro(warp(l, 0.03, 12.0) / 52.0); float rk = step(0.66, r.z) * smoothstep(0.0, 1.0, (0.15 + r.w * 0.22 - r.y) * 20.0) * smoothstep(30.0, 36.0, d);
    vec4 r2 = voro(l / 12.0); float fk = max(rk, step(0.83, r2.z) * smoothstep(0.0, 1.0, (0.3 - r2.y) * 8.0) * smoothstep(0.5, 0.6, n2 + 0.05));
    float ck = CK.x;
    a = mix(a, mix(s0 * 0.8, s1 * 0.95, n2) * (0.8 + 0.4 * n3) * (1.0 - 0.45 * ck), fk); h = mix(h, rk > 0.5 ? 27.0 + r.w * 16.0 + (n2 - 0.5) * 16.0 - ck * 3.0 : 17.0 + r2.w * 3.0, fk);
    for (int j = 0; j <= 1; j++) for (int i = 0; i <= 1; i++) {
      vec2 g = floor(l / 190.0 - 0.5) + vec2(float(i), float(j)); vec2 rr2 = h22(g + 12.0); vec2 c = (g + 0.3 + 0.4 * rr2 ) * 190.0; if (pit(c) < 78.0) continue;
      vec2 q = rot(rr2.x * 3.0) * (l - c); float base = sdB(q, vec2(33.0)); float cr = length(q) + 1.4 * cos(atan(q.y, q.x) * 12.0) - 23.0;
      if (base < 0.0) { h = max(h, 20.0 - line(base + 5.0, 1.6) * 2.0); a = mix(s0, s1, n2) * (0.8 + 0.4 * n3) * (1.0 - 0.4 * line(base + 5.0, 1.6)); }
      if (cr < 0.0) { h = 46.0 + (vn(l * 0.09 + rr2.x * 9.0) - 0.5) * 24.0 + n3 * 3.0; a = mix(s0 * 0.85, s1, n2 * 0.7 + n3 * 0.3); }
    }
    float sb = smoothstep(0.66, 0.72, fbm(l * 0.02 + 91.0)); vec4 lf = voro(l / 6.0); a = mix(a, mix(C3(74.0, 78.0, 42.0), C3(150.0, 150.0, 84.0), lf.z), sb * 0.9); h += sb * (2.0 + lf.z * 9.0);
    // ขอบแอ่งสองขั้น ฝังบั้งทองเป็นช่วง
    float w1 = 1.0 - smoothstep(35.0, 36.0, d); float jn = smoothstep(0.4, 2.0, j1); float stp = smoothstep(12.0, 13.2, d);
    float s = along(l); float cv = abs(fract((s + abs(d - 24.0) * 1.0) / 26.0) - 0.5) * 26.0; float gd = (1.0 - smoothstep(2.6, 3.6, cv)) * step(16.0, d) * step(d, 32.0) * step(0.45, h11(id1 + 2.0)) * worn;
    float ck2 = CK.y;
    vec3 st = mix(s0, s1 * 1.05, sat(n2 * 0.6 + h11(id1) * 0.35)) * (0.82 + 0.36 * n3) * (0.45 + 0.55 * jn) * (1.0 - 0.45 * ck2);
    st = mix(st, gold(n2), gd * 0.9); a = mix(a, st, w1); h = mix(h, mix(13.0, RIM, stp) - 4.0 * (1.0 - jn) - ck2 * 2.4 - gd * 1.0, w1);
  }
}`,
  // ---------------------------------------------------------------- 5 ภูเขาไฟ
  5: /* glsl */ `
float pit(vec2 l) {
  float d = sdCham(l, uHalf + vec2(38.0, 32.0), 34.0);
  vec4 v = voro(l / 50.0 + 2.0);
  return d + (v.z - 0.5) * 22.0;
}
vec3 heat(float t) { return t < 0.5 ? mix(C3(150.0, 18.0, 0.0), C3(255.0, 92.0, 10.0), t * 2.0) : mix(C3(255.0, 92.0, 10.0), C3(255.0, 226.0, 120.0), t * 2.0 - 1.0); }
void surf(vec2 l, out float h, out vec3 a, out vec3 e) {
  e = vec3(0.0);
  float d = pit(l);
  vec2 lp = vec2(0.0), hs = vec2(1.0), ci = vec2(99.0); float id = 0.0, k = 0.0;
  if (d < 0.0) k = cellAt(l, lp, hs, id, ci);
  bool I = d < 0.0;
  vec3 CK = crack3(l, I ? vec4(id * 200.0, 50.0, 2.0, 0.42) : vec4(0.0, 28.0, 1.8, 0.45), I ? vec4(id * 80.0, 16.0, 0.8, 0.26) : vec4(0.0), vec4(0.0));
  float n1 = fbm(l * 0.008 + 5.0), n2 = fbm(l * 0.04), n3 = fbm(l * 0.24);
  float hot = smoothstep(0.36, 0.66, fbm(l * 0.011 + 21.0));
  vec3 lo = C3(46.0, 42.0, 48.0), hi = C3(108.0, 100.0, 108.0);
  if (d < 0.0) {
    vec4 v = voro(warp(l, 0.03, 12.0) / 34.0); float gp = 1.0 - smoothstep(0.6, 3.0, v.x * 34.0);
    a = mix(lo * 0.9, hi * 0.85, sat(n2 * 0.6 + v.z * 0.35)) * (0.78 + 0.44 * n3) * (1.0 - 0.5 * gp); h = v.w * 1.8 + n2 * 2.0 - gp * 2.4;
    float lv = gp * smoothstep(0.5, 0.75, hot * 0.6 + n2 * 0.5); e += heat(0.45 + 0.4 * n2) * lv * 0.8;
    if (k > 0.5) {
      float bs = sdB(lp, hs - 2.5) + (vn(l * 0.13) - 0.5) * 2.4; float bIn = 1.0 - smoothstep(-1.0, 0.3, bs);
      float gv = 0.0, thin = 0.0;
      float wv = (vn(l * 0.08 + id * 5.0) - 0.5) * 2.4;
      if (k < 1.5) {
        // ร่องลาวา: ข้าวหลามตัดชนขอบ + สี่เหลี่ยมใน + ตัดมุม
        vec2 u = hs - 6.0; float dm = (abs(lp.x) / u.x + abs(lp.y) / u.y - 1.0) * min(u.x, u.y) * 0.7071;
        gv = line(dm + wv, 3.4 + 2.0 * vn(l * 0.05)); float iq = sdB(lp, u * 0.47); gv = max(gv, line(iq + wv, 2.8));
        thin = max(line(dm + 9.0, 1.0) * 0.6, line(bs + 5.0, 1.2));
      } else gv = line(bs + 11.0 + wv, 2.2);
      float c1 = CK.x, c2 = CK.y;
      vec3 st = mix(lo * 1.1, hi, sat(n2 * 0.75 + id * 0.35)) * (0.78 + 0.42 * n3) * (1.0 - 0.7 * gv) * (1.0 - 0.4 * thin) * (1.0 - 0.55 * max(c1, c2 * 0.7));
      a = mix(a, st, bIn); h = mix(h, 6.5 + n2 * 1.8 + n3 * 0.6 - gv * 4.0 - thin * 1.2 - c1 * 3.0 - c2 * 1.4 - smoothstep(-4.0, 0.0, bs) * 2.2, bIn);
      float ht = smoothstep(0.30, 0.72, fbm(l * 0.02 + id * 11.0)); e *= 1.0 - bIn;
      e += (heat(0.22 + 0.62 * ht) * gv * (0.28 + 0.75 * ht) + heat(0.35) * c1 * hot * 0.45) * bIn;
    }
  } else {
    float id1, id2; float s = along(l); float rowi = d < 17.0 ? 0.0 : 1.0; float j1 = joint(s + rowi * 21.0, 42.0, 2.0 + rowi, id1);
    // ลาวาไหล + เกาะหินดำขดเป็นชั้น
    vec2 wq = warp(warp(l, 0.012, 70.0), 0.035, 22.0); float f = fbm(wq * 0.011 + 3.0); float rock = smoothstep(0.44, 0.475, f + sat(1.0 - (d - 30.0) / 46.0) * 0.18);
    float flow = fbm(wq * 0.045 + 9.0); vec4 cr = voro(warp(l, 0.05, 10.0) / 22.0); float crust = smoothstep(0.03, 0.30, cr.x + (n3 - 0.5) * 0.12) * smoothstep(0.36, 0.50, flow);
    vec3 la = heat(sat(0.30 + (0.52 - flow) * 2.2 + (n2 - 0.5) * 0.7 + (n3 - 0.5) * 0.25)); 
    a = mix(C3(60.0, 14.0, 6.0), C3(34.0, 24.0, 26.0), crust); h = 6.0 + crust * 2.5;
    e += la * (1.0 - rock) * mix(0.95, 0.07, crust);
    float ter = floor((f - 0.44) * 34.0); float tf = fract((f - 0.44) * 34.0); vec4 fc = voro(l / 17.0);
    vec3 ra = mix(lo * 0.95, hi * vec3(0.92, 0.84, 0.95), sat(n2 * 0.6 + fc.z * 0.35)) * (0.76 + 0.45 * n3) * (0.6 + 0.4 * smoothstep(0.0, 0.12, fc.x));
    a = mix(a, ra, rock); h = mix(h, 15.0 + clamp(ter, 0.0, 5.0) * 4.5 + smoothstep(0.0, 0.3, tf) * 4.0 + fc.w * 3.5, rock);
    // กำแพงอิฐหินสองแถว
    float w1 = 1.0 - smoothstep(33.0, 35.0, d + (n2 - 0.5) * 6.0); float bd = min(j1, min(abs(d - 17.0), d + 4.0)); float jn = smoothstep(0.4, 2.8, bd);
    float ck = CK.x;
    vec3 st = mix(C3(66.0, 56.0, 68.0), C3(134.0, 120.0, 134.0), sat(n2 * 0.6 + h11(id1) * 0.4)) * (0.78 + 0.42 * n3) * (0.35 + 0.65 * jn) * (1.0 - 0.45 * ck);
    a = mix(a, st, w1); h = mix(h, RIM - rowi * 3.0 - 6.0 * (1.0 - jn) + (h11(id1 + 6.0) - 0.5) * 4.0 - ck * 2.0, w1); e *= 1.0 - w1;
    e += heat(0.3) * w1 * (1.0 - jn) * smoothstep(0.6, 0.75, fbm(l * 0.02 + 80.0)) * 0.6;
  }
}`,
  // ---------------------------------------------------------------- 6 แกรนด์โรโล (โซน: แท่นสปิริต / ลานเน็กซัส / นอกมือ / เพลง แทนตารางช่อง)
  6: /* glsl */ `
float hexL(vec2 p, vec2 b) { p = abs(p); return max(p.y - b.y, (p.x - b.x) * 0.866 + p.y * 0.5); }
float pit(vec2 l) {
  float d = sdCham(l, uHalf + vec2(34.0, 26.0), 60.0);
  return min(d, sdCham(l, vec2(uHalf.x + 62.0, uHalf.y * 0.42), 30.0));
}
vec3 gold(float n) { return mix(C3(138.0, 92.0, 24.0), C3(244.0, 200.0, 92.0), n); }
// อัญมณีหกสีรอบตราคอร์ (แดง ม่วง เขียว ขาว เหลือง ฟ้า)
vec3 gem(float i) { return i < 0.5 ? C3(196.0, 40.0, 40.0) : i < 1.5 ? C3(128.0, 58.0, 178.0) : i < 2.5 ? C3(40.0, 142.0, 74.0) : i < 3.5 ? C3(214.0, 220.0, 226.0) : i < 4.5 ? C3(232.0, 190.0, 44.0) : C3(46.0, 118.0, 206.0); }
// หอคอยกลม: x = ระยะจากขอบหอ · yz = พิกัดจากกลางหอ
vec3 tower(vec2 l, float R) {
  vec2 a = vec2(abs(l.x), l.y);
  vec2 p1 = a - (uHalf + vec2(18.0, 12.0)), p2 = a - vec2(uHalf.x + 74.0, uHalf.y * 0.42 + 6.0);
  float d1 = length(p1) - R, d2 = length(p2) - R * 0.8;
  return d1 < d2 ? vec3(d1, p1) : vec3(d2, p2);
}
void surf(vec2 l, out float h, out vec3 a, out vec3 e) {
  e = vec3(0.0);
  float d = pit(l); bool I = d < 0.0;
  // โซนใกล้สุด: 0 สปิริต · 1 เน็กซัส · 2 นอกมือ · 3 เพลง · 4 ช่องข้าง
  float zd = 1e4; float zk = -1.0; vec2 zp = vec2(0.0), zh = vec2(1.0);
  if (I) {
    vec2 p = l - uZone[0].xy; vec2 b = uZone[0].zw; float q = b.x > 1.0 ? hexL(p, b) : 1e4; if (q < zd) { zd = q; zk = 0.0; zp = p; zh = b; }
    p = l - uZone[1].xy; b = uZone[1].zw; if (b.x > 1.0) {
      q = max(sdB(p, b), (abs(p.x) - p.y - b.x - b.y + 30.0) * 0.7071);
      q = min(q, sdB(vec2(abs(p.x) - b.x + 9.0, p.y - b.y + 12.0), vec2(14.0)));
      if (q < zd) { zd = q; zk = 1.0; zp = p; zh = b; } }
    p = l - uZone[2].xy; b = uZone[2].zw; if (b.x > 1.0) { q = sdCham(p, b, 34.0); if (q < zd) { zd = q; zk = 2.0; zp = p; zh = b; } }
    p = l - uZone[3].xy; b = uZone[3].zw; if (b.x > 1.0) { q = sdR(p, b, min(b.x, b.y) * 0.96); if (q < zd) { zd = q; zk = 3.0; zp = p; zh = b; } }
    for (int i = 0; i < 6; i++) { vec4 s = uSlots[i]; if (s.z < 1.0) continue; q = sdCham(l - s.xy, s.zw + 5.0, 15.0); if (q < zd) { zd = q; zk = 4.0; zp = l - s.xy; zh = s.zw; } }
  }
  vec3 CK = crack3(l, I ? vec4(zk * 130.0 + 20.0, 74.0, 1.5, 0.26) : vec4(0.0, 26.0, 1.6, 0.4), I ? vec4(60.0, 24.0, 0.9, 0.2) : vec4(0.0), vec4(0.0));
  float n1 = fbm(l * 0.008 + 3.0), n2 = fbm(l * 0.045), n3 = fbm(l * 0.24);
  vec3 s0 = C3(150.0, 122.0, 86.0), s1 = C3(218.0, 192.0, 146.0);
  vec4 lf = voro(l / vec2(7.0, 6.0));
  vec3 grass = mix(C3(46.0, 84.0, 34.0), C3(142.0, 164.0, 66.0), sat(lf.z * 0.45 + n2 * 0.6)) * (0.8 + 0.4 * n3);
  if (I) {
    // ลานหินทราย: อิฐก่อสลับแถว
    float ry = floor(l.y / 30.0); float gx = l.x / 62.0 + 0.5 * mod(ry, 2.0) + h11(ry) * 0.2; float bi = h21(vec2(floor(gx), ry));
    vec2 gf = vec2((0.5 - abs(fract(gx) - 0.5)) * 62.0, (0.5 - abs(fract(l.y / 30.0) - 0.5)) * 30.0);
    float sm = 1.0 - smoothstep(0.5, 2.2, min(gf.x, gf.y) + (n3 - 0.5) * 1.6);
    a = mix(s0 * 0.72, s1 * 0.74, sat(n2 * 0.6 + bi * 0.4)) * (0.82 + 0.36 * n3) * (1.0 - 0.5 * sm);
    h = 1.6 + bi * 1.4 + n2 * 1.2 - sm * 2.0 - CK.y * 1.2; a *= 1.0 - 0.4 * CK.y;
    float ms = smoothstep(0.55, 0.70, n1 * 0.7 + n2 * 0.4 + smoothstep(-46.0, -4.0, d) * 0.12); a = mix(a, grass * 0.9, ms * 0.8); h += ms * lf.z * 2.6;
    if (zk > -0.5) {
      float wob = (vn(l * 0.16) - 0.5) * 1.5; float zz = zd + wob;
      float in_ = 1.0 - smoothstep(-1.0, 0.4, zz);
      float gd = 0.0, dk = 0.0, up = 0.0; vec3 en = vec3(0.0); float ea = 0.0;
      vec3 st = mix(s0, s1, sat(n2 * 0.7 + 0.22)) * (0.84 + 0.3 * n3);
      float base = 6.0;
      if (zk < 0.5) {
        // แท่นสปิริต: สองขั้น ขอบทอง + ตราคอร์หกเหลี่ยมฝังอัญมณีหกสี + เส้นปีกไปหาปลายแท่น
        base = 8.0; up = 1.0 - smoothstep(-15.0, -13.4, zz);
        gd = smoothstep(-24.0, -23.0, zz) * (1.0 - smoothstep(-19.6, -18.6, zz));
        dk = max(line(zz + 28.5, 1.4), line(zz + 7.0, 1.2));
        float R = min(zh.y * 0.62, 92.0); vec2 ph = abs(zp); float hx = max(ph.y * 0.866 + ph.x * 0.5, ph.x) - R; // หกเหลี่ยมปลายบน-ล่าง
        gd = max(gd, 1.0 - smoothstep(1.7, 2.7, abs(hx))); dk = max(dk, max(line(hx - 6.5, 1.2), line(hx + 7.0, 1.2)));
        gd = max(gd, 1.0 - smoothstep(1.0, 2.0, abs(hx + R * 0.52)));
        float an = atan(zp.y, zp.x), rr = length(zp); float sa = an / 1.0471975; float si = floor(sa + 0.5); float da = (sa - si) * 1.0471975;
        vec2 gp = vec2(rr * cos(da) - R * 0.76, rr * sin(da));
        dk = max(dk, line(gp.y, 1.4) * step(rr, R * 0.44) * step(R * 0.12, rr));
        float g1 = (abs(gp.x) * 0.72 + abs(gp.y)) - R * 0.105;
        gd = max(gd, 1.0 - smoothstep(1.2, 2.0, abs(g1 - 1.8))); ea = 1.0 - smoothstep(-0.6, 0.4, g1); en = gem(mod(si + 6.0, 6.0)) * (0.62 + 0.6 * smoothstep(0.0, -5.0, gp.y + gp.x * 0.4));
        float cr = max(ph.y * 0.866 + ph.x * 0.5, ph.x) - R * 0.17; gd = max(gd, 1.0 - smoothstep(1.4, 2.2, abs(cr)));
        float c2 = 1.0 - smoothstep(-0.6, 0.4, cr + 3.0); if (c2 > 0.0) { en = C3(96.0, 190.0, 232.0) * (0.7 + 0.5 * smoothstep(4.0, -8.0, zp.x + zp.y)); ea = max(ea, c2); }
        // ปีก
        float wx = ph.x - R - 16.0; float wl = zh.x - R - 70.0; float tp = sat(wx / wl);
        if (wx > 0.0 && wx < wl) { float ww = mix(17.0, 1.0, tp); gd = max(gd, 1.0 - smoothstep(0.9, 1.9, abs(ph.y - ww))); dk = max(dk, line(ph.y - ww * 0.45, 1.3)); 
          float dm = abs(mod(wx, 74.0) - 37.0) + ph.y - 6.0 * (1.0 - tp * 0.6); gd = max(gd, 1.0 - smoothstep(0.0, 1.0, dm)); }
      } else if (zk < 1.5) {
        // ลานเน็กซัส: อิฐกำแพงปราสาท ใบเสมารอบขอบ + ซุ้มประตูแกะร่องกลางลาน
        float r2 = floor(zp.y / 19.0); float bx = zp.x / 40.0 + 0.5 * mod(r2, 2.0); vec2 bf = vec2((0.5 - abs(fract(bx) - 0.5)) * 40.0, (0.5 - abs(fract(zp.y / 19.0) - 0.5)) * 19.0);
        float bs = (1.0 - smoothstep(0.5, 1.6, min(bf.x, bf.y))) * step(zz, -15.0);
        st = mix(C3(134.0, 124.0, 106.0), C3(196.0, 184.0, 156.0), sat(n2 * 0.6 + h21(vec2(floor(bx), r2)) * 0.35)) * (0.84 + 0.3 * n3);
        float s = abs(zp.y) - zh.y > abs(zp.x) - zh.x ? zp.x : zp.y; float mer = smoothstep(0.06, 0.12, abs(fract(s / 30.0) - 0.5) * 2.0 - 0.32);
        up = (1.0 - smoothstep(-0.5, 0.5, zz)) * smoothstep(-13.4, -12.4, zz) * (0.45 + 0.75 * mer) - 0.35 * (1.0 - smoothstep(-13.4, -12.4, zz));
        dk = bs * 0.8; base = 6.5; gd = 1.0 - smoothstep(1.0, 1.9, abs(zz + 19.0));
        vec2 q = zp - vec2(0.0, 8.0); float T = min(zh.y * 0.62, 56.0);
        float arch = q.y > 0.0 ? abs(q.x) - T * 0.34 : length(q) - T * 0.34; arch = max(arch, q.y - T * 0.55);
        float body = sdB(q - vec2(0.0, -T * 0.08), vec2(T * 0.62, T * 0.63)); float tw = sdB(vec2(abs(q.x) - T * 0.86, q.y + T * 0.16), vec2(T * 0.22, T * 0.71)); 
        float cas = min(body, tw); dk = max(dk, max(line(cas, 2.0), line(arch, 2.0) * step(cas, 1.0)));
      } else if (zk < 2.5) {
        // นอกมือ: แผ่นมรกตตัดมุม + ลายพัดการ์ด
        base = 6.0; up = 1.0 - smoothstep(-9.0, -7.6, zz); gd = max(1.0 - smoothstep(1.3, 2.3, abs(zz + 13.0)), 0.0);
        st = mix(st, mix(C3(30.0, 84.0, 66.0), C3(74.0, 146.0, 112.0), sat(n2 * 0.8 + n3 * 0.2)) * (0.85 + 0.3 * n3), step(zz, -16.0) * 0.86);
        for (int i = 0; i < 3; i++) { float k = float(i) - 1.0; vec2 q = rot(k * 0.34) * (zp - vec2(0.0, 34.0)) + vec2(0.0, 36.0); float cd = sdR(q, vec2(17.0, 25.0), 3.0); gd = max(gd, (1.0 - smoothstep(0.5, 1.4, abs(cd))) * 0.8); }
      } else if (zk < 3.5) {
        // เพลง: จานวงกลมซ้อนวง (คลื่นเสียง) + ตัวโน้ต
        base = 6.0; up = 1.0 - smoothstep(-9.0, -7.6, zz); gd = 1.0 - smoothstep(1.3, 2.3, abs(zz + 13.0));
        st = mix(st, mix(C3(34.0, 70.0, 116.0), C3(84.0, 138.0, 186.0), sat(n2 * 0.8 + n3 * 0.2)) * (0.85 + 0.3 * n3), step(zz, -16.0) * 0.84);
        dk = max(dk, max(line(zz + 24.0, 1.2), max(line(zz + 32.0, 1.2), line(zz + 40.0, 1.2))) * 0.8);
        vec2 q = zp - vec2(-3.0, 0.0); float nt = min(length((q - vec2(-6.0, 17.0)) * vec2(0.8, 1.1)) - 7.0, min(sdB(q - vec2(0.6, -3.0), vec2(1.6, 20.0)), sdB(rot(-0.5) * (q - vec2(8.0, -17.0)), vec2(9.0, 2.6)))); gd = max(gd, 1.0 - smoothstep(-0.5, 0.8, nt));
      } else {
        base = 4.5; up = 1.0 - smoothstep(-6.0, -4.8, zz); gd = 1.0 - smoothstep(0.8, 1.7, abs(zz + 2.4));
      }
      float worn = smoothstep(0.24, 0.44, fbm(l * 0.05 + 12.0)); gd *= mix(0.45, 1.0, worn);
      float ck = max(CK.x, CK.y * 0.5) * (1.0 - ea);
      st *= (1.0 - 0.45 * dk) * (1.0 - 0.52 * ck) * (0.82 + 0.18 * smoothstep(0.0, -4.0, zz));
      st = mix(st, gold(sat(n2 * 0.7 + n3 * 0.5)), gd * 0.92); st = mix(st, en, ea * 0.9);
      a = mix(a, st, in_);
      h = mix(h, base + up * (zk > 0.5 && zk < 1.5 ? 9.0 : 5.0) + n2 * 1.0 + n3 * 0.4 - dk * 1.7 + gd * 0.7 + ea * 1.6 - ck * 2.4 - smoothstep(-2.5, 0.0, zz) * 1.6, in_);
      e += en * ea * 0.10 * in_;
      // เงาดินชิดฐานแท่น
      a *= mix(1.0, 0.72, (1.0 - in_) * smoothstep(9.0, 0.0, zd));
    }
  } else {
    // ทุ่งหญ้า + ทางหินทราย + คูน้ำสีฟ้า + พุ่มไม้ + ซากเสา
    float road = 1.0 - smoothstep(30.0, 37.0, abs(l.y) + (n2 - 0.5) * 14.0);
    float mo = d + (n1 - 0.5) * 34.0 + (n2 - 0.5) * 10.0;
    a = mix(grass, mix(s0, s1, n2) * 0.8, smoothstep(0.56, 0.70, n1 + (n2 - 0.5) * 0.3) * 0.75); h = 15.0 + n1 * 12.0 + lf.z * 3.4 * smoothstep(0.8, 0.1, lf.y);
    float bank = smoothstep(50.0, 57.0, mo) * (1.0 - smoothstep(112.0, 119.0, mo)); float wt = smoothstep(57.0, 63.0, mo) * (1.0 - smoothstep(106.0, 112.0, mo));
    vec4 pb = voro(l / 15.0); vec3 pc = mix(s0 * 0.75, s1 * 0.95, pb.z) * (0.55 + 0.45 * smoothstep(0.02, 0.2, pb.x));
    a = mix(a, pc, bank); h = mix(h, 15.0 + pb.w * 4.0, bank);
    float rip = fbm(warp(l, 0.02, 40.0) * vec2(0.03, 0.05)); vec3 wa = mix(C3(38.0, 104.0, 138.0), C3(128.0, 196.0, 214.0), smoothstep(0.35, 0.7, rip));
    a = mix(a, wa, wt); h = mix(h, 3.0 + rip * 1.5, wt);
    if (road > 0.0) { float bx = abs(fract(l.x / 44.0) - 0.5) * 44.0, by = abs(fract(l.y / 22.0 + 0.5) - 0.5) * 22.0; float jn = smoothstep(0.4, 2.0, min(22.0 - bx, 11.0 - by));
      float edge = smoothstep(26.0, 27.5, abs(l.y)); a = mix(a, mix(s0, s1, n2 * 0.7 + h21(vec2(floor(l.x / 44.0), floor(l.y / 22.0 + 0.5))) * 0.3) * 0.88 * (0.5 + 0.5 * jn), road); h = mix(h, 20.0 + edge * 5.0 - 2.0 * (1.0 - jn), road); }
    for (int j = 0; j <= 1; j++) for (int i = 0; i <= 1; i++) {
      vec2 g = floor(l / 104.0 - 0.5) + vec2(float(i), float(j)); vec2 r2 = h22(g + 5.0); vec2 c = (g + 0.25 + 0.5 * r2) * 104.0; float cd = pit(c); if (cd < 158.0 || abs(c.y) < 74.0) continue;
      vec2 q = l - c; float R = 27.0 + r2.x * 24.0; float r = length(q) + (n2 - 0.5) * 13.0 + (n3 - 0.5) * 6.0;
      if (r2.y > 0.2) { if (r < R) { float t = sqrt(max(1.0 - r * r / (R * R), 0.0)); h = max(h, 19.0 + t * (22.0 + 12.0 * r2.x) + (lf.z - 0.5) * 7.0); a = mix(C3(24.0, 58.0, 30.0), C3(120.0, 152.0, 58.0), sat(t * 0.55 + lf.z * 0.4)) * (0.55 + 0.45 * smoothstep(0.75, 0.1, lf.y)); } }
      else { float cr = length(q) + 1.2 * cos(atan(q.y, q.x) * 12.0) - 19.0; if (sdB(q, vec2(27.0)) < 0.0) { h = 22.0; a = mix(s0, s1, n2) * 0.9; } if (cr < 0.0) { h = 46.0 + (vn(l * 0.09) - 0.5) * 20.0; a = mix(s0, s1, n2 * 0.7 + n3 * 0.3); } }
    }
    // กำแพงปราสาท: ทางเดินบนกำแพง + ใบเสมาริมนอก
    float w1 = 1.0 - smoothstep(39.0, 40.0, d); float s = along(l); float id1; float j1 = joint(s, 46.0, 2.0, id1);
    float jn = smoothstep(0.4, 2.0, min(j1, abs(d - 14.0))); float mer = smoothstep(0.0, 0.08, abs(fract(s / 32.0) - 0.5) * 2.0 - 0.42); float par = smoothstep(27.0, 28.0, d);
    vec3 st = mix(s0 * 0.94, s1, sat(n2 * 0.55 + h11(id1) * 0.4)) * (0.82 + 0.34 * n3) * (0.52 + 0.48 * mix(jn, 1.0, par)) * (1.0 - 0.45 * CK.x);
    float trim = 1.0 - smoothstep(1.2, 2.2, abs(d - 4.0)); st = mix(st, gold(n2), trim * 0.85);
    a = mix(a, st, w1); h = mix(h, RIM - 1.0 - 2.0 * (1.0 - jn) * (1.0 - par) + par * (3.0 + 12.0 * mer) - CK.x * 2.0, w1);
  }
  // หอคอยมุมกำแพง: เชิงเทินหิน + หลังคากรวยกระเบื้องฟ้า ยอดทอง
  float TR = 47.0; vec3 tw = tower(l, TR); float td = tw.x; if (td < 0.0 && zd > 2.0) {
    float r = length(tw.yz), R = r - td; float an = atan(tw.z, tw.y); float roof = R - 12.0;
    float mer = smoothstep(0.0, 0.12, abs(fract(an * 14.0 / 6.2831853) - 0.5) * 2.0 - 0.42);
    a = mix(s0, s1, sat(n2 * 0.6 + 0.25)) * (0.84 + 0.3 * n3); h = 38.0 + smoothstep(-7.0, -6.2, td) * 7.0 * mer;
    if (r < roof) { float t = 1.0 - r / roof; float row = fract(r / 6.0); float seg = abs(fract(an * 22.0 / 6.2831853 + 0.5 * mod(floor(r / 6.0), 2.0)) - 0.5) * 2.0;
      h = 40.0 + t * 28.0; a = mix(C3(28.0, 70.0, 112.0), C3(74.0, 140.0, 184.0), sat(n2 * 0.6 + h21(vec2(floor(r / 6.0), floor(an * 3.5))) * 0.4)) * (0.62 + 0.38 * smoothstep(0.0, 0.3, row)) * (0.75 + 0.25 * smoothstep(1.0, 0.75, seg));
      a = mix(a, gold(0.75), max(1.0 - smoothstep(3.6, 4.6, r), 1.0 - smoothstep(0.8, 1.6, abs(r - roof + 2.0)))); }
  }
}`,
};

const surfFrag = (id: number) => /* glsl */ `${COMMON}${SURF_LIB}${SURF[id] ?? SURF[0]}
void main() {
  vec2 l = (uOrigin + vUv * uSpan - uCtr) / uS * uSign;
  float h; vec3 a; vec3 e;
  surf(l, h, a, e);
  // รางหินแบ่งสองฝั่ง: พาดตลอดแนวตามระดับพื้น
  float r = abs(l.y);
  if (r < 7.0) {
    float id; float j = joint(l.x, 150.0, 4.0, id); float t = smoothstep(0.3, 1.6, j);
    h += (1.0 - smoothstep(4.0, 6.0, r)) * (4.0 - 2.0 * (1.0 - t)); 
    a = mix(a, uRail * (0.72 + 0.5 * fbm(l * vec2(0.03, 0.2))) * (0.5 + 0.5 * t), 1.0 - smoothstep(4.4, 6.0, r)); e *= smoothstep(4.0, 7.0, r);
  }
  float in_ = 1.0 - smoothstep(-0.5, 0.5, pit(l));
  if (uOut < 0.5) gl_FragColor = vec4(h, in_, 0.0, 1.0);
  else if (uOut < 1.5) gl_FragColor = vec4(clamp(a, 0.0, 1.0), 1.0);
  else gl_FragColor = vec4(clamp(e, 0.0, 1.0), 1.0);
}`;

const SHADE_FRAG = /* glsl */ `${COMMON}
varying vec2 vUv;
uniform sampler2D uH;
uniform sampler2D uA;
uniform sampler2D uE;
uniform vec2 uOrigin;
uniform vec2 uSpan;
uniform float uS;
uniform vec2 uCtr;
uniform vec2 uHalf;
uniform float uOut;
uniform vec3 uSunT; uniform vec3 uSunB;   // สีแสงหลัก (ฝั่งบน / ล่าง)
uniform vec3 uAmbT; uniform vec3 uAmbB;   // แสงรอบทิศ
uniform vec2 uShadow;                     // ความเข้มเงา (ฝั่งบน, ล่าง) 0–1
uniform vec3 uFogT; uniform vec3 uFogB;   // สีที่ขอบจอกลืนไป
#define HM 72.0
float H(vec2 uv) { return texture2D(uH, uv).r; }
void main() {
  vec2 k = uS / uSpan;                    // หน่วยของธีม → uv
  vec2 p = uOrigin + vUv * uSpan;
  vec2 l = (p - uCtr) / uS;
  // มองจากฝั่งผู้เล่น: ของสูงเลื่อนขึ้นบน และแผ่ออกจากกลางจอ → ไล่ตามรังสีจากสูงลงต่ำจนชนพื้นผิว
  vec2 V = vec2(l.x / uHalf.x * 0.42, -0.72);
  float z = HM, pz = HM, ph = 0.0, hh = 0.0;
  for (int i = 0; i < 73; i++) {
    hh = H(vUv - V * z * k);
    if (hh >= z) break;
    pz = z; ph = hh; z -= 1.0;
  }
  float t = clamp((pz - ph) / max((pz - ph) + (hh - z), 0.001), 0.0, 1.0);
  z = mix(pz, z, t);
  vec2 uv = vUv - V * z * k;
  float h0 = H(uv);
  vec3 emis = texture2D(uE, uv).rgb;
  vec2 q = (uOrigin + uv * uSpan - uCtr) / uS;
  vec2 e = 1.2 * k;
  vec2 g = vec2(H(uv + vec2(e.x, 0.0)) - H(uv - vec2(e.x, 0.0)), H(uv + vec2(0.0, e.y)) - H(uv - vec2(0.0, e.y))) / 2.4;
  float steep = smoothstep(1.6, 4.0, length(g));
  if (uOut > 0.5) { gl_FragColor = vec4(emis, texture2D(uH, uv).g); return; }
  vec3 alb = texture2D(uA, uv).rgb;
  // หน้าผนัง: ชั้นหินแนวนอน + รอยขรุขระตามความสูง (สีบนภาพผิวถูกยืดตามแนวดิ่ง)
  if (steep > 0.0) {
    vec2 tn = normalize(vec2(-g.y, g.x) + 1e-5); float s = dot(q, tn);
    float n = vn(vec2(s * 0.16, z * 0.45)) * 0.5 + vn(vec2(s * 0.5, z * 1.1)) * 0.3;
    alb = mix(alb, texture2D(uA, uv + normalize(g + 1e-5) * 4.0 * k).rgb * (0.62 + 0.62 * n), steep * 0.85);
  }
  vec3 N = normalize(vec3(-g * 0.9, 1.0));
  vec3 L = normalize(vec3(-0.46, -0.58, 0.72));
  float dif = max(dot(N, L), 0.0) / L.z;
  // เงาทอด (ขอบนุ่มตามระยะ)
  float sh = 1.0; vec2 ld = L.xy / L.z;
  for (int i = 1; i <= 30; i++) {
    float a = float(i) * 1.35; float b = H(uv + ld * a * k) - (z + a + 0.5);
    sh = min(sh, 1.0 - clamp(b / (1.0 + a * 0.16), 0.0, 1.0));
  }
  // มุมอับแสง 3 รัศมี
  float ao = 0.0;
  for (int i = 0; i < 24; i++) {
    float fi = float(i); float an = fi * 2.39996; float r = i < 8 ? 3.0 : i < 16 ? 9.0 : 22.0;
    ao += clamp((H(uv + vec2(cos(an), sin(an)) * r * k) - z) / r, 0.0, 1.0) * (i < 8 ? 0.8 : 1.0);
  }
  ao = exp(-ao / 24.0 * 2.3);
  // แสงจากของเรืองแสงใกล้ ๆ
  vec3 gl = vec3(0.0);
  for (int i = 0; i < 28; i++) { float fi = float(i) + 0.5; float an = fi * 2.39996; float r = sqrt(fi / 28.0) * 44.0; gl += texture2D(uE, uv + vec2(cos(an), sin(an)) * r * k).rgb * (1.0 - r / 60.0); }
  gl /= 12.0;
  float tb = smoothstep(-3.0, 3.0, l.y);
  float sk = mix(uShadow.x, uShadow.y, tb);
  sh = mix(1.0, sh, sk); ao = mix(1.0, ao, sk); dif = mix(mix(1.0, dif, 0.55), dif, sk);
  vec3 sun = mix(uSunT, uSunB, tb), amb = mix(uAmbT, uAmbB, tb), fog = mix(uFogT, uFogB, tb);
  vec3 col = alb * (amb * ao * (0.8 + 0.2 * N.z) + sun * dif * sh * mix(1.0, ao, 0.35));
  col += (alb + 0.06) * gl * 0.9;
  // ห่างกระดาน = กลืนไปกับบรรยากาศ
  vec2 o = max(abs(l) - uHalf - 40.0, 0.0);
  float far = 1.0 - exp(-dot(o, o) / 52000.0);
  col = mix(col, fog * (0.5 + 0.9 * dot(col, vec3(0.33))), far * 0.72);
  gl_FragColor = vec4(col, 1.0);
}`;

/** แสดงพื้นจากภาพที่วาดไว้ · แสงในตัวกระเพื่อมช้า ๆ (ลาวา / อักขระ / ตะเกียง) */
export const ARENA_SHOW_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uColor;
uniform sampler2D uEmis;
uniform float uTime;
uniform float uMotion;
uniform float uOpacity;
void main() {
  vec3 col = texture2D(uColor, vUv).rgb;
  vec3 em = texture2D(uEmis, vUv).rgb;
  float p = 0.88 + uMotion * 0.12 * sin(uTime * 1.5 + vUv.x * 17.0 + sin(vUv.y * 13.0 + uTime * 0.6) * 2.0);
  col = col + em * p * (1.0 - 0.35 * col);
  gl_FragColor = vec4(col, 1.0) * uOpacity;
}`;

/** shader ที่แปลแล้วของตัววาดแต่ละตัว: เก็บไว้ใช้ซ้ำ (เปลี่ยนขนาดจอ / กลับมาธีมเดิม = วาดใหม่ได้ใน ~0.3 วิ ไม่ต้องแปลอีก) */
const kept = new WeakMap<THREE_NS.WebGLRenderer, Map<string, THREE_NS.ShaderMaterial>>();

const BAKE_VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/**
 * วาดพื้นทั้งสนามลงภาพ (ครั้งเดียวต่อขนาด/ธีม) · แปล shader เบื้องหลัง (compileAsync) + วาดทีละแถบ แถบละเฟรม = เกมไม่ค้างระหว่างวาด
 * alive() = false (กระดานปิด / มีรอบใหม่กว่า) = เลิกกลางทาง คืน null
 * · maxW = ความกว้างภาพสูงสุด · pxPerUnit = พิกเซลจริงต่อ 1 px ของระนาบ
 */
export async function bakeArena(THREE: typeof THREE_NS, renderer: THREE_NS.WebGLRenderer, lay: ArenaLayout, pxPerUnit: number, maxW: number, alive: () => boolean = () => true): Promise<ArenaBake | null> {
  const { view, board, mid, scale: S } = lay;
  // แผนที่ความสูงต้องใช้ภาพแบบ half float
  if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) throw new Error('no half float target');
  const cap = Math.min(maxW, renderer.capabilities.maxTextureSize);
  const res = Math.min(pxPerUnit, cap / view.w, cap / view.h);
  const W = Math.max(64, Math.round(view.w * res));
  const H = Math.max(64, Math.round(view.h * res));
  const rt = (float: boolean, mip: boolean) =>
    new THREE.WebGLRenderTarget(W, H, {
      type: float ? THREE.HalfFloatType : THREE.UnsignedByteType,
      depthBuffer: false,
      minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: mip,
      anisotropy: mip ? Math.min(4, renderer.capabilities.getMaxAnisotropy()) : 1,
    });
  const hT = rt(true, false);
  const aT = rt(false, false);
  const eT = rt(false, false);
  const color = rt(false, true);
  const emis = rt(false, true);
  const cx = board.x + board.w / 2;
  const v2 = (x: number, y: number) => ({ value: new THREE.Vector2(x, y) });
  const v3 = (c: readonly number[]) => ({ value: new THREE.Vector3(c[0], c[1], c[2]) });
  const loops = { uN3: { value: 3 }, uN5: { value: 5 }, uN9: { value: 9 }, uN25: { value: 25 } };
  const scene = new THREE.Scene();
  const cam = new THREE.Camera();
  const mats = kept.get(renderer) ?? new Map<string, THREE_NS.ShaderMaterial>();
  kept.set(renderer, mats);
  const keep = (key: string, p: THREE_NS.ShaderMaterialParameters): THREE_NS.ShaderMaterial => {
    let m = mats.get(key);
    if (!m) mats.set(key, (m = new THREE.ShaderMaterial(p)));
    else for (const [k, u] of Object.entries(p.uniforms ?? {})) m.uniforms[k]!.value = u.value;
    return m;
  };
  const targets = [hT, aT, eT, color, emis];
  const drop = (list: THREE_NS.WebGLRenderTarget[]) => list.forEach((x) => x.dispose());
  /** วาดลงภาพทีละแถบ (แถบละเฟรม) · คืนตัววาดให้กระดานทุกครั้ง */
  const paint = async (target: THREE_NS.WebGLRenderTarget, bands: number, setOut: () => void): Promise<boolean> => {
    target.scissorTest = true;
    for (let i = 0; i < bands; i++) {
      if (!alive()) return false;
      // ตั้งก่อนวาดทุกแถบ: วัสดุใช้ร่วมกันระหว่างรอบ (kept) · รอบที่ถูกเลิกกลางทางเคยเปลี่ยนค่านี้ทับรอบใหม่ = พื้นแบนไม่มีความลึก
      setOut();
      const a = Math.round((H * i) / bands);
      const b = Math.round((H * (i + 1)) / bands);
      target.scissor.set(0, a, W, b - a);
      const prev = renderer.getRenderTarget();
      const auto = renderer.autoClear;
      const mip = target.texture.generateMipmaps;
      target.texture.generateMipmaps = mip && i === bands - 1;
      renderer.autoClear = false;
      renderer.setRenderTarget(target);
      renderer.render(scene, cam);
      renderer.setRenderTarget(prev);
      renderer.autoClear = auto;
      target.texture.generateMipmaps = mip;
      await new Promise<void>((ok) => (document.hidden ? setTimeout(ok, 16) : requestAnimationFrame(() => ok())));
    }
    return true;
  };

  /** แปล shader เบื้องหลัง · ต้องตั้งปลายทางเป็นภาพก่อน (three แยกโปรแกรมตามปลายทาง: ไม่ตั้ง = แปลซ้ำอีกรอบตอนวาด) */
  const compile = (): Promise<unknown> => {
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(color);
    const p = renderer.compileAsync(scene, cam);
    renderer.setRenderTarget(prev);
    return p;
  };

  // ขั้น 1: ผิวของแต่ละฝั่ง (แถบครึ่งบน / ครึ่งล่างของภาพ)
  const midV = Math.min(1, Math.max(0, (mid - view.y) / view.h));
  const halves = [
    { half: lay.top, sign: -1, v0: 0, v1: midV, hh: mid - board.y },
    { half: lay.bottom, sign: 1, v0: midV, v1: 1, hh: board.y + board.h - mid },
  ];
  const strips = halves.map(({ half, sign, v0, v1, hh }) => {
    const loc = (r: Rect | null) =>
      r ? new THREE.Vector4(((r.x + r.w / 2 - cx) / S) * sign, ((r.y + r.h / 2 - mid) / S) * sign, r.w / 2 / S, r.h / 2 / S) : new THREE.Vector4();
    const mat = keep(`${half.theme.shader}:${sign}`, {
      vertexShader: BAKE_VERT,
      fragmentShader: surfFrag(half.theme.shader),
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        ...loops,
        uOrigin: v2(view.x, view.y),
        uSpan: v2(view.w, view.h),
        uS: { value: S },
        uCtr: v2(cx, mid),
        uSign: { value: sign },
        uHalf: v2(board.w / 2 / S, hh / S),
        uField: { value: loc(half.field) },
        uSlots: { value: Array.from({ length: MAX_SLOTS }, (_, i) => loc(half.slots[i] ?? null)) },
        uZone: { value: Array.from({ length: 4 }, (_, i) => loc(half.zones?.[i] ?? null)) },
        uRail: v3(half.theme.rail),
        uOut: { value: 0 },
      },
    });
    const g = new THREE.PlaneGeometry(2, 2);
    // แถบแนวนอนของภาพ: v (0 = บนของระนาบ) → ตำแหน่งในภาพเดียวกัน (ภาพเก็บ v ตรงกับระนาบ ไม่กลับหัว)
    const pos = g.attributes.position as THREE_NS.BufferAttribute;
    const uv = g.attributes.uv as THREE_NS.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const v = pos.getY(i) > 0 ? v1 : v0;
      pos.setY(i, v * 2 - 1);
      uv.setXY(i, pos.getX(i) > 0 ? 1 : 0, v);
    }
    const mesh = new THREE.Mesh(g, mat);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { mesh, mat, g };
  });
  await compile();
  let ok = true;
  for (const [out, target] of [hT, aT, eT].entries()) {
    ok = await paint(target, 6, () => {
      for (const s of strips) s.mat.uniforms.uOut!.value = out;
    });
    if (!ok) break;
  }
  for (const s of strips) {
    scene.remove(s.mesh);
    s.g.dispose();
  }
  if (!ok) {
    drop(targets);
    return null;
  }

  // ขั้น 2: ลงแสงเงา
  const tt = lay.top.theme;
  const tb = lay.bottom.theme;
  const shade = keep('shade', {
    vertexShader: BAKE_VERT,
    fragmentShader: SHADE_FRAG,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uH: { value: hT.texture },
      uA: { value: aT.texture },
      uE: { value: eT.texture },
      uOrigin: v2(view.x, view.y),
      uSpan: v2(view.w, view.h),
      ...loops,
      uS: { value: S },
      uCtr: v2(cx, mid),
      uHalf: v2(board.w / 2 / S, board.h / 2 / S),
      uOut: { value: 0 },
      uSunT: v3(tt.sun),
      uSunB: v3(tb.sun),
      uAmbT: v3(tt.ambient),
      uAmbB: v3(tb.ambient),
      uShadow: v2(tt.shadow ?? 1, tb.shadow ?? 1),
      uFogT: v3(tt.fog),
      uFogB: v3(tb.fog),
    },
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), shade);
  quad.frustumCulled = false;
  scene.add(quad);
  await compile();
  for (const [out, target] of [color, emis].entries()) {
    ok = await paint(target, 6, () => {
      shade.uniforms.uOut!.value = out;
    });
    if (!ok) break;
  }
  quad.geometry.dispose();
  drop([hT, aT, eT]);
  if (!ok) {
    drop([color, emis]);
    return null;
  }
  return {
    color,
    emis,
    view,
    dispose: () => {
      color.dispose();
      emis.dispose();
    },
  };
}

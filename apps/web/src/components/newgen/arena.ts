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
import { MAX_HITS, type FieldHit } from '../../fieldDamage';
import { wreckGlsl } from './arenaDamage';

export type Rect = { x: number; y: number; w: number; h: number };
export type ArenaHalf = { theme: FieldTheme; /** ช่อง Field (พิกัดระนาบ) */ field: Rect | null; /** ช่องข้าง (เด็ค/แทรช/ไลฟ์ ฯลฯ) */ slots: Rect[]; /** โซนสปิริต / เน็กซัส / นอกมือ / เพลง (ธีมที่มี zones · null = ไม่มีโซนนั้น) */ zones?: (Rect | null)[]; /** จุดที่สนามพัง (fieldDamage.ts) */ hits?: FieldHit[] };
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
export type ArenaBake = { color: { texture: THREE_NS.Texture }; emis: { texture: THREE_NS.Texture }; view: Rect; dispose: () => void };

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
vec2 gVc;               // กลางเซลล์ล่าสุดของ voro (หน่วยเดียวกับ x)
vec4 voro(vec2 x) {
  vec2 n = floor(x), f = fract(x); vec2 mg = vec2(0.0), mr = vec2(0.0); float md = 8.0;
  for (int k = 0; k < uN9; k++) {
    vec2 g = vec2(float(k - (k / 3) * 3 - 1), float(k / 3 - 1)); vec2 r = g + 0.1 + 0.8 * h22(n + g) - f; float d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = g; }
  }
  float F1 = sqrt(md); md = 8.0; gVc = x + mr;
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
#define GW (uHalf.x * 0.13)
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
  vec2 p3 = a - vec2(GW + 30.0, uHalf.y + 34.0);
  float d1 = length(p1) - R, d2 = length(p2) - R * 0.8, d3 = length(p3) - R * 0.74;
  vec3 r = d1 < d2 ? vec3(d1, p1) : vec3(d2, p2);
  return d3 < r.x ? vec3(d3, p3) : r;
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
        base = 11.0; up = 1.0 - smoothstep(-15.0, -13.4, zz);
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
        up = (1.0 - smoothstep(-0.5, 0.5, zz)) * smoothstep(-13.4, -12.4, zz) * (0.3 + 0.5 * mer);
        dk = bs * 0.8; base = 16.0; gd = 1.0 - smoothstep(1.0, 1.9, abs(zz + 19.0));
        vec2 q = zp - vec2(0.0, 8.0); float T = min(zh.y * 0.62, 56.0);
        float arch = q.y > 0.0 ? abs(q.x) - T * 0.34 : length(q) - T * 0.34; arch = max(arch, q.y - T * 0.55);
        float body = sdB(q - vec2(0.0, -T * 0.08), vec2(T * 0.62, T * 0.63)); float tw = sdB(vec2(abs(q.x) - T * 0.86, q.y + T * 0.16), vec2(T * 0.22, T * 0.71)); 
        float cas = min(body, tw); dk = max(dk, max(line(cas, 2.0), line(arch, 2.0) * step(cas, 1.0)));
      } else if (zk < 2.5) {
        // นอกมือ: แผ่นมรกตตัดมุม + ลายพัดการ์ด
        base = 11.0; up = 1.0 - smoothstep(-9.0, -7.6, zz); gd = max(1.0 - smoothstep(1.3, 2.3, abs(zz + 13.0)), 0.0);
        st = mix(st, mix(C3(30.0, 84.0, 66.0), C3(74.0, 146.0, 112.0), sat(n2 * 0.8 + n3 * 0.2)) * (0.85 + 0.3 * n3), step(zz, -16.0) * 0.86);
        for (int i = 0; i < 3; i++) { float k = float(i) - 1.0; vec2 q = rot(k * 0.34) * (zp - vec2(0.0, 34.0)) + vec2(0.0, 36.0); float cd = sdR(q, vec2(17.0, 25.0), 3.0); gd = max(gd, (1.0 - smoothstep(0.5, 1.4, abs(cd))) * 0.8); }
      } else if (zk < 3.5) {
        // เพลง: จานวงกลมซ้อนวง (คลื่นเสียง) + ตัวโน้ต
        base = 11.0; up = 1.0 - smoothstep(-9.0, -7.6, zz); gd = 1.0 - smoothstep(1.3, 2.3, abs(zz + 13.0));
        st = mix(st, mix(C3(34.0, 70.0, 116.0), C3(84.0, 138.0, 186.0), sat(n2 * 0.8 + n3 * 0.2)) * (0.85 + 0.3 * n3), step(zz, -16.0) * 0.84);
        dk = max(dk, max(line(zz + 24.0, 1.2), max(line(zz + 32.0, 1.2), line(zz + 40.0, 1.2))) * 0.8);
        vec2 q = zp - vec2(-3.0, 0.0); float nt = min(length((q - vec2(-6.0, 17.0)) * vec2(0.8, 1.1)) - 7.0, min(sdB(q - vec2(0.6, -3.0), vec2(1.6, 20.0)), sdB(rot(-0.5) * (q - vec2(8.0, -17.0)), vec2(9.0, 2.6)))); gd = max(gd, 1.0 - smoothstep(-0.5, 0.8, nt));
      } else {
        base = 11.0; up = 1.0 - smoothstep(-6.0, -4.8, zz); gd = 1.0 - smoothstep(0.8, 1.7, abs(zz + 2.4));
      }
      float worn = smoothstep(0.24, 0.44, fbm(l * 0.05 + 12.0)); gd *= mix(0.45, 1.0, worn);
      float ck = max(CK.x, CK.y * 0.5) * (1.0 - ea);
      st *= (1.0 - 0.45 * dk) * (1.0 - 0.52 * ck) * (0.82 + 0.18 * smoothstep(0.0, -4.0, zz));
      st = mix(st, gold(sat(n2 * 0.7 + n3 * 0.5)), gd * 0.92); st = mix(st, en, ea * 0.9);
      a = mix(a, st, in_);
      h = mix(h, base + up * (zk > 0.5 && zk < 1.5 ? 9.0 : 5.0) + n2 * 1.0 + n3 * 0.4 - dk * 1.7 + gd * 0.7 + ea * 1.6 - ck * 2.4 - smoothstep(-2.5, 0.0, zz) * 1.6, in_);
      e += en * ea * 0.10 * in_;
      // เงาดินชิดฐานแท่น
      a *= mix(1.0, 0.62, (1.0 - in_) * smoothstep(12.0, 0.0, zd));
    }
  } else {
    // ทุ่งหญ้า + ทางหินทราย + คูน้ำสีฟ้า + พุ่มไม้ + ซากเสา
    float road = 1.0 - smoothstep(30.0, 37.0, abs(l.y) + (n2 - 0.5) * 14.0);
    float mo = d + (n1 - 0.5) * 34.0 + (n2 - 0.5) * 10.0;
    // พ้นคูน้ำ = หน้าผาขึ้นที่ราบสูงทันที (สูงกว่าแท่นโซน 16 และกำแพง · เจ้าของโปรเจกต์สั่ง 2026-12-22) แล้วไต่ต่อถึงขอบจอ
    float rise = smoothstep(114.0, 134.0, mo); float hg = mix(15.0 + n1 * 10.0, 44.0 + n1 * 7.0 + smoothstep(134.0, 260.0, mo) * 11.0, rise);
    a = mix(grass, mix(s0, s1, n2) * 0.8, smoothstep(0.56, 0.70, n1 + (n2 - 0.5) * 0.3) * 0.75) * (0.86 + 0.2 * rise); h = hg + lf.z * 3.4 * smoothstep(0.8, 0.1, lf.y);
    float bank = smoothstep(50.0, 57.0, mo) * (1.0 - smoothstep(112.0, 119.0, mo)); float wt = smoothstep(57.0, 63.0, mo) * (1.0 - smoothstep(106.0, 112.0, mo));
    vec4 pb = voro(l / 15.0); vec3 pc = mix(s0 * 0.75, s1 * 0.95, pb.z) * (0.55 + 0.45 * smoothstep(0.02, 0.2, pb.x));
    a = mix(a, pc, bank); h = mix(h, 15.0 + pb.w * 4.0, bank);
    // หน้าผาริมคูน้ำ = ชั้นหินทราย (ไม่ใช่หญ้ายืด) · ขอบบนมีหญ้าห้อย
    { float cf = smoothstep(0.03, 0.22, rise) * (1.0 - smoothstep(0.82, 0.97, rise));
      float band = fract(hg / 6.0 + n2 * 0.6); vec3 rk = mix(C3(96.0, 78.0, 56.0), C3(176.0, 150.0, 112.0), sat(n2 * 0.5 + h11(floor(hg / 6.0 + n2 * 0.6)) * 0.45)) * (0.62 + 0.38 * smoothstep(0.0, 0.25, band));
      a = mix(a, rk, cf * (1.0 - smoothstep(0.7, 0.9, rise) * 0.6)); }
    float rip = fbm(warp(l, 0.02, 40.0) * vec2(0.03, 0.05)); vec3 wa = mix(C3(38.0, 104.0, 138.0), C3(128.0, 196.0, 214.0), smoothstep(0.35, 0.7, rip));
    a = mix(a, wa, wt); h = mix(h, 3.0 + rip * 1.5, wt);
    if (road > 0.0) { float bx = abs(fract(l.x / 44.0) - 0.5) * 44.0, by = abs(fract(l.y / 22.0 + 0.5) - 0.5) * 22.0; float jn = smoothstep(0.4, 2.0, min(22.0 - bx, 11.0 - by));
      float edge = smoothstep(26.0, 27.5, abs(l.y)); a = mix(a, mix(s0, s1, n2 * 0.7 + h21(vec2(floor(l.x / 44.0), floor(l.y / 22.0 + 0.5))) * 0.3) * 0.88 * (0.5 + 0.5 * jn), road); h = mix(h, mix(20.0, hg - 5.0, rise) + edge * 5.0 - 2.0 * (1.0 - jn), road); }
    for (int j = 0; j <= 1; j++) for (int i = 0; i <= 1; i++) {
      vec2 g = floor(l / 104.0 - 0.5) + vec2(float(i), float(j)); vec2 r2 = h22(g + 5.0); vec2 c = (g + 0.25 + 0.5 * r2) * 104.0; float cd = pit(c); if (cd < 158.0 || abs(c.y) < 74.0) continue;
      vec2 q = l - c; float R = 27.0 + r2.x * 24.0; float r = length(q) + (n2 - 0.5) * 13.0 + (n3 - 0.5) * 6.0;
      if (r2.y > 0.2) { if (r < R) { float t = sqrt(max(1.0 - r * r / (R * R), 0.0)); h = max(h, min(hg + 3.0 + t * (10.0 + 6.0 * r2.x) + (lf.z - 0.5) * 5.0, 70.0)); a = mix(C3(24.0, 58.0, 30.0), C3(120.0, 152.0, 58.0), sat(t * 0.55 + lf.z * 0.4)) * (0.55 + 0.45 * smoothstep(0.75, 0.1, lf.y)); } }
      else { float cr = length(q) + 1.2 * cos(atan(q.y, q.x) * 12.0) - 19.0; if (sdB(q, vec2(27.0)) < 0.0) { h = hg + 4.0; a = mix(s0, s1, n2) * 0.9; } if (cr < 0.0) { h = min(hg + 13.0 + (vn(l * 0.09) - 0.5) * 10.0, 70.0); a = mix(s0, s1, n2 * 0.7 + n3 * 0.3); } }
    }
    // สะพานชักหน้าประตู: แผ่นไม้ข้ามคูน้ำ + โซ่สองข้าง
    // ประตูกลางขอบบน/ล่าง (มาตรฐาน Ref ข้อ 4): สะพานชักข้ามคูน้ำ → ทางหินขึ้นเนิน
    float gx = abs(l.x), gate = (1.0 - smoothstep(GW - 6.0, GW - 4.0, gx)) * step(uHalf.y, l.y);
    if (gate > 0.0) { float br = 1.0 - smoothstep(112.0, 124.0, mo); float pl = abs(fract(l.y / 9.0) - 0.5) * 9.0; float sd = smoothstep(GW - 13.0, GW - 11.0, gx);
      vec3 wd = mix(C3(92.0, 60.0, 34.0), C3(150.0, 106.0, 62.0), sat(n2 * 0.7 + h11(floor(l.y / 9.0)) * 0.3)) * (0.7 + 0.3 * smoothstep(0.3, 1.4, pl));
      float bx2 = abs(fract(l.x / 30.0) - 0.5) * 30.0, by2 = abs(fract(l.y / 18.0) - 0.5) * 18.0; vec3 rd = mix(s0, s1, n2 * 0.7 + 0.2) * 0.86 * (0.55 + 0.45 * smoothstep(0.4, 1.8, min(15.0 - bx2, 9.0 - by2)));
      a = mix(a, mix(rd, mix(wd, C3(70.0, 66.0, 62.0), sd), br), gate); h = mix(h, mix(hg - 3.0, 21.0 + sd * 2.0, br), gate); }
    // กำแพงปราสาท: ทางเดินบนกำแพง + ใบเสมาริมนอก
    float w1 = 1.0 - smoothstep(39.0, 40.0, d); float s = along(l); float id1; float j1 = joint(s, 46.0, 2.0, id1);
    float jn = smoothstep(0.4, 2.0, min(j1, abs(d - 14.0))); float mer = smoothstep(0.0, 0.08, abs(fract(s / 32.0) - 0.5) * 2.0 - 0.42); float par = smoothstep(27.0, 28.0, d);
    vec3 st = mix(s0 * 0.94, s1, sat(n2 * 0.55 + h11(id1) * 0.4)) * (0.82 + 0.34 * n3) * (0.52 + 0.48 * mix(jn, 1.0, par)) * (1.0 - 0.45 * CK.x);
    float trim = 1.0 - smoothstep(1.2, 2.2, abs(d - 4.0)); st = mix(st, gold(n2), trim * 0.85);
    a = mix(a, st, w1); h = mix(h, RIM - 1.0 - 2.0 * (1.0 - jn) * (1.0 - par) + par * (3.0 + 12.0 * mer) - CK.x * 2.0, w1);
    // ช่องประตูผ่านกำแพง: ทางหินลาดจากลานขึ้นไปสะพาน · ซุ้มทองที่ปากประตู
    if (gate > 0.0 && w1 > 0.0) { float gk = gate * w1; vec3 pv = mix(s0, s1, n2 * 0.6 + 0.25) * (0.7 + 0.3 * n3);
      a = mix(a, mix(pv, gold(n2), 1.0 - smoothstep(1.2, 2.2, abs(gx - GW + 9.0))), gk); h = mix(h, mix(5.0, 21.0, smoothstep(2.0, 38.0, d)), gk); }
  }
  // หอคอยมุมกำแพง: เชิงเทินหิน + หลังคากรวยกระเบื้องฟ้า ยอดทอง
  float TR = 47.0; vec3 tw = tower(l, TR); float td = tw.x; if (td < 0.0 && zd > 2.0) {
    float r = length(tw.yz), R = r - td; float an = atan(tw.z, tw.y); float roof = R - 12.0;
    float mer = smoothstep(0.0, 0.12, abs(fract(an * 14.0 / 6.2831853) - 0.5) * 2.0 - 0.42);
    a = mix(s0, s1, sat(n2 * 0.6 + 0.25)) * (0.84 + 0.3 * n3); h = 38.0 + smoothstep(-7.0, -6.2, td) * 7.0 * mer;
    if (r < roof) { float t = 1.0 - r / roof; float row = fract(r / 6.0); float seg = abs(fract(an * 22.0 / 6.2831853 + 0.5 * mod(floor(r / 6.0), 2.0)) - 0.5) * 2.0;
      h = 40.0 + t * 28.0; a = mix(C3(28.0, 70.0, 112.0), C3(74.0, 140.0, 184.0), sat(n2 * 0.6 + h21(vec2(floor(r / 6.0), floor(an * 3.5))) * 0.4)) * (0.62 + 0.38 * smoothstep(0.0, 0.3, row)) * (0.75 + 0.25 * smoothstep(1.0, 0.75, seg));
      a = mix(a, gold(0.75), max(1.0 - smoothstep(3.6, 4.6, r), 1.0 - smoothstep(0.8, 1.6, abs(r - roof + 2.0)))); }
    // ยอดหอ = กระถางไฟทอง (แหล่งแสงประจำมุม · มาตรฐาน Ref ข้อ 2)
    e += C3(255.0, 170.0, 70.0) * (1.0 - smoothstep(2.0, 6.0, r)) * 0.8;
  }
  // เส้นกลาง = คานหินขอบทองพาดทั้งกว้าง ทะลุกำแพงออกไปสะพานข้างปราสาท (กลางคาน = รางรวม uRail)
  { float r = abs(l.y); if (r < 11.0 && d < 125.0) { float k = (1.0 - smoothstep(10.0, 11.0, r)) * (1.0 - smoothstep(115.0, 125.0, d));
      float bi = h11(floor(l.x / 38.0)); float jn = smoothstep(0.4, 1.8, abs(fract(l.x / 38.0) - 0.5) * 38.0);
      vec3 bm = mix(s0 * 0.85, s1 * 0.95, sat(n2 * 0.5 + bi * 0.4)) * (0.6 + 0.4 * jn); bm = mix(bm, gold(n2), 1.0 - smoothstep(1.0, 2.0, abs(r - 8.4)));
      a = mix(a, bm, k); h = mix(h, 26.0 - smoothstep(8.0, 11.0, r) * 3.0 - (1.0 - jn) * 0.8, k); e *= 1.0 - k; } }
  // ของสูงชิดขอบภาพพื้นที่วาดไว้ = ฉายแล้วเลยขอบภาพ → ยืดเป็นริ้ว: ลดระดับลงเฉพาะริมภาพ (เหมือน SURF[10])
  if (!I) { vec2 eu = min(vUv, 1.0 - vUv) * uSpan / uS; float eb = min(eu.x, eu.y); h = mix(min(h, 22.0), h, smoothstep(6.0, 60.0, eb)); }
}`,
  // ---------------------------------------------------------------- 7 ซากเมืองอนาคต
  7: /* glsl */ `
#define GW (uHalf.x * 0.13)
float hexL(vec2 p, vec2 b) { p = abs(p); return max(p.y - b.y, (p.x - b.x) * 0.866 + p.y * 0.5); }
float pit(vec2 l) {
  float d = sdCham(l, uHalf + vec2(26.0, 20.0), 30.0);
  d = min(d, sdCham(l, vec2(uHalf.x + 60.0, uHalf.y * 0.36), 20.0));                          // อ่าวด้านข้าง
  return min(d, sdCham(l - vec2(0.0, uHalf.y), vec2(uHalf.x * 0.42, 40.0), 18.0));            // ท่าเทียบด้านหลัง
}
const vec3 CY = vec3(0.22, 0.86, 1.0);
// เสาพลังงานหกเหลี่ยม: x = ระยะจากขอบ · yz = พิกัดจากกลางเสา
vec3 pylon(vec2 l, float R) {
  vec2 a = vec2(abs(l.x), l.y);
  vec2 p1 = a - (uHalf + vec2(14.0, 10.0)), p2 = a - vec2(uHalf.x + 66.0, uHalf.y * 0.36 + 4.0);
  vec2 p3 = a - vec2(GW + 22.0, uHalf.y + 62.0);
  float d1 = hexL(p1, vec2(R * 1.155, R)), d2 = hexL(p2, vec2(R * 0.92, R * 0.8)), d3 = hexL(p3, vec2(R * 0.7, R * 0.6));
  vec3 r = d1 < d2 ? vec3(d1, p1) : vec3(d2, p2);
  return d3 < r.x ? vec3(d3, p3) : r;
}
void surf(vec2 l, out float h, out vec3 a, out vec3 e) {
  e = vec3(0.0);
  float d = pit(l); bool I = d < 0.0;
  float zd = 1e4; float zk = -1.0; vec2 zp = vec2(0.0), zh = vec2(1.0);
  if (I) {
    vec2 p = l - uZone[0].xy; vec2 b = uZone[0].zw; float q;
    if (b.x > 1.0) { q = min(sdCham(p, vec2(b.x, b.y - 15.0), 40.0), sdCham(p, vec2(b.x * 0.36, b.y), 15.0)); if (q < zd) { zd = q; zk = 0.0; zp = p; zh = b; } }
    p = l - uZone[1].xy; b = uZone[1].zw; if (b.x > 1.0) { q = max(sdB(p, b), abs(p.x + p.y * 0.30) * 0.958 - (b.x - 22.0) * 0.958); if (q < zd) { zd = q; zk = 1.0; zp = p; zh = b; } }
    p = l - uZone[2].xy; b = uZone[2].zw; if (b.x > 1.0) { q = hexL(p, vec2(min(b.x * 1.04, b.y * 1.155), b.y)); if (q < zd) { zd = q; zk = 2.0; zp = p; zh = b; } }
    p = l - uZone[3].xy; b = uZone[3].zw; if (b.x > 1.0) { q = length(p) - min(b.x, b.y); if (q < zd) { zd = q; zk = 3.0; zp = p; zh = b; } }
    for (int i = 0; i < 6; i++) { vec4 s = uSlots[i]; if (s.z < 1.0) continue; vec2 pp = l - s.xy, hh = s.zw + 5.0; q = max(sdB(pp, hh), (pp.x - pp.y - hh.x - hh.y + 22.0) * 0.7071); q = max(q, (pp.y - pp.x - hh.x - hh.y + 22.0) * 0.7071); if (q < zd) { zd = q; zk = 4.0; zp = pp; zh = s.zw; } }
  }
  vec3 CK = crack3(l, I ? vec4(zk * 130.0 + 20.0, 96.0, 1.1, 0.16) : vec4(0.0, 44.0, 1.8, 0.42), vec4(0.0), vec4(0.0));
  float n1 = fbm(l * 0.008 + 3.0), n2 = fbm(l * 0.045), n3 = fbm(l * 0.24); float br = vn(l * vec2(0.035, 1.1)) * 0.6 + vn(l * vec2(0.09, 2.3)) * 0.4; // เหล็กขัดลาย
  vec3 s0 = C3(48.0, 60.0, 80.0), s1 = C3(136.0, 152.0, 174.0); vec3 rust = mix(C3(74.0, 46.0, 34.0), C3(142.0, 92.0, 58.0), n3);
  if (I) {
    // พื้นแผ่นเหล็กขันหมุด สลับตะแกรงระบาย
    vec2 sz = vec2(92.0, 46.0); float ry = floor(l.y / sz.y); float gx = l.x / sz.x + 0.5 * mod(ry, 2.0); vec2 ci = vec2(floor(gx), ry); float bi = h21(ci + 3.0);
    vec2 f = (vec2(fract(gx), fract(l.y / sz.y)) - 0.5) * sz; vec2 ed = sz * 0.5 - abs(f); float em = min(ed.x, ed.y);
    float seam = 1.0 - smoothstep(0.6, 2.0, em); float riv = 1.0 - smoothstep(1.6, 2.6, length(ed - 6.5)); float gr = step(0.80, bi) * step(5.0, em); float bars = smoothstep(0.25, 0.45, abs(fract(f.x / 7.0) - 0.5) * 2.0 - 0.1);
    a = mix(s0 * 0.86, s1 * 0.62, sat(n2 * 0.45 + bi * 0.45)) * (0.80 + 0.36 * br) * (1.0 - 0.6 * seam) * (1.0 + 0.35 * riv); a *= 1.0 - gr * (1.0 - bars) * 0.72;
    h = 1.4 + bi * 1.2 - seam * 2.2 + riv * 1.2 - gr * (1.0 - bars) * 3.6;
    // สายพลังงานฝังพื้น (ขาดเป็นช่วง)
    float tr = line(abs(f.y) - 11.0, 1.6) * step(0.34, bi) * step(bi, 0.52); e += CY * tr * 0.34 * smoothstep(0.35, 0.6, n1 + 0.12); a = mix(a, s0 * 0.5, tr);
    float rs = smoothstep(0.58, 0.74, n1 * 0.55 + n2 * 0.5); a = mix(a, rust * 0.85, rs * 0.62); 
    if (zk > -0.5) {
      float in_ = 1.0 - smoothstep(-1.0, 0.4, zd); float gl = 0.0, dk = 0.0, up = 0.0, lt = 0.0; float base = 6.0; vec3 st = mix(s0 * 1.05, s1, sat(n2 * 0.55 + 0.28)) * (0.82 + 0.30 * br);
      if (zk < 0.5) {
        // ลานสปิริต: ดาดฟ้าเหล็กสองขั้น + เตาพลังงานกลางลาน + ลูกศรรันเวย์
        base = 11.0; up = 1.0 - smoothstep(-13.0, -11.4, zd); gl = line(zd + 17.5, 1.8); dk = max(line(zd + 22.0, 1.3), line(zd + 6.0, 1.2));
        float R = min(zh.y * 0.62, 92.0); float r = length(zp), an = atan(zp.y, zp.x); float sg = abs(fract(an / 6.2831853 * 6.0 + 0.5) - 0.5) * 2.0;   // ช่องว่างของวงแหวน
        float arc = step(0.16, sg); gl = max(gl, line(r - R, 2.6) * arc); dk = max(dk, max(line(r - R - 7.0, 1.5), line(r - R + 9.0, 1.3)));
        float tk = step(0.62, abs(fract(an / 6.2831853 * 60.0) - 0.5) * 2.0) * step(R * 0.76, r) * step(r, R * 0.84); dk = max(dk, tk * 0.8);
        gl = max(gl, line(r - R * 0.56, 1.8) * step(0.3, abs(fract(an / 6.2831853 * 3.0 + 0.25) - 0.5) * 2.0));
        // แกนกลาง: คอร์หกเหลี่ยมเหลี่ยมเพชร + เซลล์พลังงานหกช่องรอบ ๆ
        float sa = floor(an / 1.0471975 + 0.5) * 1.0471975; vec2 q = vec2(r * cos(an - sa), r * sin(an - sa)); float tri = max(abs(q.x - R * 0.40) - R * 0.045, abs(q.y) - R * 0.135);
        lt = max(lt, 1.0 - smoothstep(-0.6, 0.5, tri)); float co = max(abs(zp.y) * 0.866 + abs(zp.x) * 0.5, abs(zp.x)) - R * 0.21; float fc = max(abs(zp.y) * 0.866 + abs(zp.x) * 0.5, abs(zp.x)) - R * 0.11; dk = max(dk, line(fc, 1.2) * 0.8); lt = max(lt, 1.0 - smoothstep(-0.6, 0.5, co)); dk = max(dk, max(line(tri - 3.5, 1.2), line(co - 5.0, 1.6)));
        // รันเวย์: ลูกศรหันออก
        float wx = abs(zp.x) - R - 26.0, wl = zh.x - R - 78.0;
        if (wx > 0.0 && wx < wl) { float t = wx / wl; float cv = mod(wx + abs(zp.y) * 0.9, 46.0) - 23.0; float on = step(abs(zp.y), 17.0); dk = max(dk, (1.0 - smoothstep(4.0, 5.2, abs(cv))) * on * 0.62); gl = max(gl, line(abs(zp.y) - 23.0, 1.4) * (1.0 - t * 0.7) * 0.8); }
        st = mix(st, st * C3(190.0, 214.0, 255.0), 0.45);
      } else if (zk < 1.5) {
        // ลานเน็กซัส: ห้องเครื่อง ครีบระบายความร้อน + แถบเตือนสองปลาย
        base = 18.0; up = (1.0 - smoothstep(-9.0, -7.8, zd)) * -0.4; float fx = fract((zp.x + zp.y * 0.30) / 24.0); float fin = smoothstep(0.10, 0.18, fx) * (1.0 - smoothstep(0.82, 0.90, fx));
        dk = max(dk, (1.0 - fin) * step(zd, -12.0) * 0.72); st = mix(st, mix(C3(38.0, 52.0, 76.0), C3(96.0, 116.0, 146.0), sat(n2 * 0.6 + fract(sin(floor((zp.x + zp.y * 0.3) / 24.0) * 12.9) * 43758.5) * 0.4)) * (0.82 + 0.3 * br), step(zd, -11.0) * 0.85);
        gl = max(line(zd + 10.0, 1.6), line(abs(zp.y) - zh.y * 0.48, 1.3) * step(zd, -14.0) * step(0.3, h11(floor((zp.x + zp.y * 0.3) / 24.0) + 5.0)));
        float hz = step(zh.x - 70.0, abs(zp.x + zp.y * 0.3)) * step(zd, -13.0); float sp = step(0.5, fract((zp.x * sign(zp.x) + zp.y) / 22.0)); st = mix(st, mix(C3(30.0, 32.0, 40.0), C3(206.0, 160.0, 52.0) * (0.7 + 0.3 * n3), sp), hz * 0.82 * smoothstep(0.30, 0.44, n2 + 0.06)); dk *= 1.0 - hz; gl *= 1.0 - hz;
      } else if (zk < 2.5) {
        // นอกมือ: แท่นฉายโฮโลแกรมหกเหลี่ยม
        base = 11.0; up = 1.0 - smoothstep(-8.0, -6.8, zd); gl = line(zd + 11.5, 1.8); float m = step(zd, -15.0); st = mix(st, mix(C3(12.0, 40.0, 66.0), C3(30.0, 88.0, 118.0), sat(n2)) , m * 0.9);
        vec2 hq = vec2(zp.x * 1.1547, zp.y) / 17.0; float g3 = min(min(abs(fract(zp.y / 15.0) - 0.5), abs(fract((zp.y * 0.5 + zp.x * 0.866) / 15.0) - 0.5)), abs(fract((zp.y * 0.5 - zp.x * 0.866) / 15.0) - 0.5)) * 15.0; e += CY * (1.0 - smoothstep(0.4, 1.3, g3)) * m * 0.16 * in_;
        for (int i = 0; i < uN3; i++) { float k = float(i) - 1.0; vec2 q = rot(k * 0.30) * (zp - vec2(0.0, 32.0)) + vec2(0.0, 34.0); gl = max(gl, (1.0 - smoothstep(0.6, 1.5, abs(sdCham(q, vec2(16.0, 24.0), 5.0)))) * (k == 0.0 ? 1.0 : 0.55)); }
      } else if (zk < 3.5) {
        // เพลง: ลำโพงกลม แท่งอีควอไลเซอร์รอบวง
        base = 11.0; up = 1.0 - smoothstep(-8.0, -6.8, zd); gl = line(zd + 11.5, 1.8); float r = length(zp), R = min(zh.x, zh.y); float an = atan(zp.y, zp.x) / 6.2831853 * 36.0; float id = floor(an); float bh = R * (0.50 + 0.24 * h11(id + 2.0));
        float bar = step(0.24, fract(an)) * step(R * 0.46, r) * step(r, bh); lt = bar * 0.8; st = mix(st, C3(24.0, 32.0, 50.0) * (0.8 + 0.4 * br), step(zd, -15.0) * 0.85); float cone = step(r, R * 0.38); dk = max(dk, cone * (0.35 + 0.4 * step(0.5, fract(r / 6.0)))); gl = max(gl, line(r - R * 0.38, 1.6));
      } else {
        base = 11.0; up = 1.0 - smoothstep(-5.5, -4.4, zd); vec2 cq = zh + 1.0 - abs(zp); gl = line(zd + 2.6, 1.6) * step(min(cq.x, cq.y), 30.0) * step(max(cq.x, cq.y), 34.0); st *= 0.72;
      }
      float worn = smoothstep(0.26, 0.42, fbm(l * 0.05 + 12.0)); float flk = mix(0.18, 1.0, worn);                  // ไฟบางช่วงดับ
      float ck = CK.x; st *= (1.0 - 0.55 * dk) * (1.0 - 0.45 * ck) * (0.80 + 0.20 * smoothstep(0.0, -4.0, zd)); st = mix(st, rust, smoothstep(0.62, 0.78, n1 * 0.45 + n2 * 0.55 + smoothstep(-16.0, 0.0, zd) * 0.10) * 0.55);
      st = mix(st, mix(C3(18.0, 46.0, 66.0), C3(150.0, 236.0, 255.0), flk), max(gl, lt * 0.9)); a = mix(a, st, in_);
      h = mix(h, base + up * 5.0 - dk * 1.8 - gl * 1.2 + lt * 1.0 - ck * 2.0 - smoothstep(-2.5, 0.0, zd) * 1.6 + n3 * 0.3, in_);
      e = e * (1.0 - in_ * step(zk, 1.5)) + CY * max(gl, lt * 0.75) * flk * 0.52 * in_; a *= mix(1.0, 0.6, (1.0 - in_) * smoothstep(12.0, 0.0, zd));
    }
  } else {
    // เมืองร้างมองจากฟ้า: ตึกสูงหัก ถนนร้าว ซากเหล็ก
    vec2 C = vec2(158.0, 142.0); vec2 q0 = l + vec2(40.0, 20.0); vec2 g = floor(q0 / C); vec2 r2 = h22(g + 9.0); vec2 q = q0 - (g + 0.5) * C; vec2 hb = C * 0.5 - vec2(17.0 + 12.0 * r2.x, 15.0 + 12.0 * r2.y);
    float road = max(abs(q.x) - C.x * 0.5, abs(q.y) - C.y * 0.5) + 15.0; vec3 asp = mix(C3(36.0, 44.0, 58.0), C3(88.0, 98.0, 116.0), n2 * 0.7 + n3 * 0.3);
    a = asp * (1.0 - 0.6 * CK.x); h = 4.0 + n2 * 3.0 - CK.x * 2.5; vec2 ro = C * 0.5 - abs(q); float dash = max(line(ro.x, 1.8) * step(0.5, fract(l.y / 22.0)), line(ro.y, 1.8) * step(0.5, fract(l.x / 22.0))); a = mix(a, C3(150.0, 158.0, 168.0), dash * 0.55 * smoothstep(0.35, 0.55, n2));
    float cd = pit((g + 0.5) * C - vec2(40.0, 20.0)); float bd = sdB(q, hb);
    float rub = smoothstep(0.44, 0.60, n1 + (n2 - 0.5) * 0.4); vec4 rb = voro(l / 15.0); a = mix(a, mix(s0 * 0.7, s1 * 0.72, rb.z) * (0.5 + 0.5 * smoothstep(0.02, 0.2, rb.x)), rub * 0.85); h += rub * (2.0 + rb.w * 8.0);
    if (cd > 70.0) {
      // ช่องละ 1–2 ตึก (ตรอกแคบคั่น) · สูงต่ำต่างกันชัด: เตี้ย / กลาง / ตึกสูง (+ เมืองชั้นบน 26 = 36–72)
      vec2 qb = q, hbb = hb; float sid = 0.0;
      if (h11(g.x * 5.3 + g.y * 2.9) > 0.42) { sid = q.x < 0.0 ? -1.0 : 1.0; float w = hb.x - 5.0; hbb = vec2(w * 0.5, hb.y); qb = vec2(q.x - sid * (5.0 + w * 0.5), q.y); }
      vec2 gi = g * 2.0 + vec2(sid, 0.0); float tier = h21(gi + 17.0), rr = h21(gi + 23.0), r3 = h21(gi + 41.0);
      float ht = tier < 0.34 ? 3.0 + 4.0 * rr : tier < 0.72 ? 10.0 + 6.0 * rr : 20.0 + 6.0 * rr;
      float bd = sdB(qb, hbb); float mn = min(hbb.x, hbb.y);
      float cut = (dot(qb, vec2(cos(r3 * 40.0), sin(r3 * 40.0))) + (n2 - 0.5) * mn * 0.7 + (vn(l * 0.22 + 7.0) - 0.5) * 16.0 + mn * 0.2) * step(0.5, h21(gi + 31.0)) * step(0.34, tier); float gone = smoothstep(0.0, 1.5, cut);   // ยอดตึกที่หักพัง (รอยหักหยัก)
      // ตึกที่ล้ำเข้าแถบลดความสูงริมภาพ (ท้าย surf) = ไม่สร้างทั้งหลัง (เป็นลานซาก) · ไม่งั้นหลังคาถูกลดทีละน้อยจนดูเอียงลาด (เจ้าของโปรเจกต์ทัก 2026-12-22)
      vec2 uvc = vUv - qb * uSign * uS / uSpan; vec2 euc = min(uvc, 1.0 - uvc) * uSpan / uS; float ebc = min(euc.x - hbb.x, euc.y - hbb.y);
      if (bd < 0.0 && ebc > 46.0 && pit(l - qb) - length(hbb) > 68.0) {   // ทั้งหลังต้องอยู่บนเมืองชั้นบน (พ้นทางลาด 57–66) ไม่งั้นยกครึ่งหลัง = เอียง
        float par = 1.0 - smoothstep(-6.0, -5.0, bd); vec2 u = qb / 24.0; vec2 ui = floor(u); float ac = step(0.66, h21(ui + gi * 5.0)); vec2 uf = abs(fract(u) - 0.5); float bx = ac * step(max(uf.x, uf.y), 0.32) * step(bd, -13.0); float fan = 1.0 - smoothstep(4.6, 5.6, length((fract(u) - 0.5) * 24.0));
        vec3 rf = mix(s0 * 1.1, s1 * 1.0, sat(n2 * 0.45 + rr * 0.6)) * (0.8 + 0.3 * n3) * mix(1.14, 0.84, par); rf = mix(rf, s1 * 1.05 * (1.0 - fan * 0.6), bx);
        float hr = ht + (1.0 - par) * 4.0 + bx * 5.0; float lamp = (1.0 - smoothstep(1.6, 2.8, length(abs(qb) - hbb + 9.0))) * step(0.5, rr);
        // ดาดฟ้า: ลานจอด ฮ. (ตึกกลาง) · แท็งก์น้ำ · เสาอากาศไฟแดง + จานดาวเทียม (ตึกสูง) · ท่อพาดดาดฟ้า
        float hp = step(0.34, tier) * step(tier, 0.72) * step(0.84, rr) * step(length(qb), 26.0); float hl = max(line(length(qb) - 22.0, 2.2), max(line(abs(qb.x) - 6.0, 2.6) * step(abs(qb.y), 10.0), line(qb.y, 2.6) * step(abs(qb.x), 6.0)));
        rf = mix(rf, C3(196.0, 206.0, 216.0), hp * hl * 0.85); rf = mix(rf, C3(44.0, 50.0, 62.0), hp * (1.0 - hl) * 0.35); bx *= 1.0 - hp;
        vec2 tq = qb - hbb * vec2(0.45, -0.42) * (r3 < 0.5 ? 1.0 : -1.0); float tr = length(tq); float tk = step(tr, 10.0) * step(0.3, r3) * (1.0 - hp) * step(20.0, mn);
        rf = mix(rf, mix(C3(118.0, 104.0, 88.0), rust, smoothstep(4.0, 9.0, tr)) * (0.75 + 0.3 * step(0.5, fract(tr / 3.0))), tk); hr += tk * (8.0 - smoothstep(8.5, 10.0, tr) * 2.0);
        float tall = step(0.72, tier); vec2 aq = qb - hbb * vec2(-0.5, 0.5) * (r3 < 0.5 ? 1.0 : -1.0); float ar = length(aq);
        float mast = tall * (1.0 - smoothstep(2.0, 3.0, ar)); float guy = tall * step(ar, 12.0) * line(abs(aq.x) - abs(aq.y), 0.7) * 0.6;
        rf = mix(rf, C3(170.0, 176.0, 186.0), max(mast, guy)); hr += mast * 22.0 * (1.0 - ar / 6.0) + guy * 2.0; e += vec3(1.0, 0.16, 0.10) * tall * (1.0 - smoothstep(0.8, 2.4, ar)) * 1.2;
        vec2 dq = qb + hbb * vec2(-0.4, 0.45) * (r3 < 0.5 ? 1.0 : -1.0); float dr = length(dq); float dish = tall * step(dr, 9.0);
        rf = mix(rf, C3(200.0, 206.0, 214.0) * (0.7 + 0.4 * (dr / 9.0)), dish); hr += dish * (3.0 + dr * dr / 81.0 * 4.0);
        float pipe = line(qb.y - hbb.y * 0.15 * (rr < 0.5 ? 1.0 : -1.0), 2.4) * step(bd, -6.0) * step(0.45, r3) * (1.0 - hp) * (1.0 - tk) * (1.0 - dish);
        rf = mix(rf, mix(C3(96.0, 104.0, 116.0), rust, step(0.6, n2)), pipe); hr += pipe * 3.0;
        // รอยหัก: เปิดชั้นแค่ 1–2 ชั้นริมรอย แล้วยุบลงเป็นกองซาก (ไม่ไล่ขั้นทั้งหลัง = ไม่ดูเป็นทางลาด · เจ้าของโปรเจกต์ทัก 2026-12-22)
        float st1 = step(cut, 10.0), st2 = step(cut, 19.0) * (1.0 - st1); float heap = 1.0 - st1 - st2;
        float fl = st1 * (ht - 8.0) + st2 * max(ht - 17.0, 6.0) + heap * (4.0 + rb.w * 7.0 + n3 * 3.0);
        vec3 slabC = mix(s0 * 0.62, mix(s1 * 0.8, rust, step(0.62, n1 + n2 * 0.2)), 0.5 + 0.3 * n3);
        vec3 heapC = mix(s0 * 0.6, s1 * 0.72, rb.z) * (0.45 + 0.55 * smoothstep(0.02, 0.2, rb.x)); heapC = mix(heapC, rust * 0.8, step(0.7, rb.z) * 0.6);
        vec3 fc = mix(slabC, heapC, heap); float slab = 1.0 - heap;
        vec2 rq = abs(fract(qb / 5.0) - 0.5) * 5.0; float edgeB = (step(cut, 3.5) + step(10.0, cut) * step(cut, 13.5)); float reb = (1.0 - smoothstep(0.5, 1.0, length(rq))) * edgeB * step(0.0, cut);
        fc = mix(fc, C3(92.0, 52.0, 34.0), reb);
        a = mix(rf, fc, gone); h = min(mix(hr, fl + reb * 6.0, gone), 31.5); e += CY * lamp * 0.6 * (1.0 - gone) + vec3(1.0, 0.62, 0.25) * gone * heap * smoothstep(0.72, 0.84, vn(l * 0.05 + 50.0)) * 0.45;
        // ไฟนีออนขอบดาดฟ้า (ตึกสูง + บางหลัง) · ช่องแสงหลังคากระจกไฟส้ม (บ้านที่ยังมีคนอยู่)
        float neon = line(bd + 2.0, 1.3) * (1.0 - gone) * max(tall, step(0.8, rr)) * smoothstep(0.3, 0.45, fbm(l * 0.03 + 9.0));
        a = mix(a, C3(150.0, 236.0, 255.0), neon); e += (r3 < 0.62 ? CY : vec3(1.0, 0.36, 0.7)) * neon * 0.8;
        vec2 sq = abs(fract(qb / 14.0) - 0.5) * 14.0; float sky = step(sq.x, 4.5) * step(sq.y, 4.5) * step(bd, -10.0) * step(0.55, h21(floor(qb / 14.0) + gi * 3.0)) * step(0.34, tier) * step(tier, 0.72) * (1.0 - hp) * (1.0 - tk) * (1.0 - gone) * step(rr, 0.62);
        a = mix(a, C3(255.0, 190.0, 110.0), sky * 0.8); e += vec3(1.0, 0.58, 0.24) * sky * 0.55;
        // ขอบดาดฟ้า = หน้าตึกที่มองเห็น: ธงให้ SHADE วาดหน้าต่าง (ตึกพังเปิดชั้นไม่มีไฟ)
        FAC = (1.0 - gone) * (r3 < 0.62 ? 1.0 : 0.5);
      }
    }
    // เมืองชั้นบน (มาตรฐาน Ref: รอบนอกสูงกว่าลาน · เจ้าของโปรเจกต์ 2026-12-22): พ้นร่องสายพลังงานแล้วยกทั้งเมืองขึ้น 40 (ถนน 44 > สันกำแพงสนาม 29–32 · เริ่มชิดร่องให้เห็นที่ขอบล่างจอ: เจ้าของโปรเจกต์ทัก 2026-12-22) · หน้าตั้ง = กำแพงกันดินคอนกรีตแผ่น ไฟเส้นฟ้า
    { float up2 = smoothstep(57.0, 66.0, d); float wf = smoothstep(56.0, 58.0, d) * (1.0 - smoothstep(64.0, 67.0, d));
      float pn = abs(fract(along(l) / 40.0) - 0.5) * 40.0; float bd2 = fract(h / 7.0);
      vec3 cw = mix(C3(56.0, 66.0, 84.0), C3(118.0, 130.0, 150.0), sat(n2 * 0.5 + 0.3)) * (0.6 + 0.4 * smoothstep(0.0, 0.2, bd2)) * (0.7 + 0.3 * smoothstep(0.5, 2.0, pn));
      a = mix(a, cw, wf); e += CY * line(d - 65.5, 1.6) * 0.45 * smoothstep(0.35, 0.5, fbm(l * 0.02 + 4.0)); h = h + up2 * 40.0; }
    // (เดิมมีแถวตึกริมเมืองวางช่องเท่ากันรอบสนาม = เรียงเป็นแถวดูแปลก · เจ้าของโปรเจกต์ 2026-12-22 → ใช้ผังบล็อกเมืองด้านบนขยายเข้ามาถึงริมเมืองแทน)
    // ประตูกลางขอบบน/ล่าง (มาตรฐาน Ref ข้อ 4): สะพานเหล็กข้ามร่องพลังงาน → ทางลาดขึ้นเมืองชั้นบน
    float gx = abs(l.x), gate = (1.0 - smoothstep(GW - 6.0, GW - 4.0, gx)) * step(uHalf.y, l.y);
    // ร่องสายพลังงานรอบฐาน
    float tr = smoothstep(43.0, 46.0, d) * (1.0 - smoothstep(55.0, 58.0, d)); a = mix(a, C3(20.0, 28.0, 42.0) * (0.7 + 0.5 * n3), tr); h = mix(h, 2.0, tr * (1.0 - gate)); float pw = line(d - 50.0 + (n2 - 0.5) * 3.0, 3.0); float on = smoothstep(0.40, 0.52, fbm(l * 0.012 + 31.0)); a = mix(a, C3(70.0, 150.0, 180.0), pw * 0.7); h += pw * 3.0; e += CY * pw * on * 0.62;
    if (gate > 0.0 && d > 40.0) { float gs = abs(fract(l.y / 8.0) - 0.5) * 8.0; float sd = smoothstep(GW - 14.0, GW - 12.0, gx);
      vec3 gp = mix(s0 * 0.7, s1 * 0.8, n2 * 0.6) * (0.6 + 0.4 * smoothstep(0.4, 1.4, gs)); gp = mix(gp, mix(C3(28.0, 30.0, 38.0), C3(210.0, 162.0, 50.0), step(0.5, fract((l.y + gx) / 14.0))), sd);
      a = mix(a, gp, gate); h = mix(h, 24.0 + smoothstep(52.0, 68.0, d) * 20.0 + sd * 2.0, gate); e = mix(e, CY * line(gx - GW + 13.0, 1.4) * 0.5, gate); }
    // ผนังกั้นเหล็ก: แผ่นบังคับข้อต่อ ช่องระบาย แถบเตือน ไฟเส้น
    float w1 = 1.0 - smoothstep(41.0, 42.0, d); float s = along(l); float id1; float j1 = joint(s, 74.0, 2.0, id1); float jn = smoothstep(0.6, 2.4, j1); float outb = smoothstep(23.0, 24.5, d); float rr = h11(id1 + 1.0);
    vec3 st = mix(s0, s1, sat(n2 * 0.4 + rr * 0.42 + 0.14)) * (0.80 + 0.32 * br) * (0.45 + 0.55 * jn); float vent = step(0.62, rr) * step(28.0, d) * step(d, 37.0) * step(9.0, j1) * step(0.5, fract(s / 6.0)); st *= 1.0 - 0.65 * vent;
    float hz = step(rr, 0.26) * step(9.0, d) * step(d, 19.0) * step(5.0, j1); st = mix(st, mix(C3(28.0, 30.0, 38.0), C3(210.0, 162.0, 50.0) * (0.7 + 0.3 * n3), step(0.5, fract((s + d) / 16.0))), hz * 0.85 * smoothstep(0.28, 0.42, n2 + 0.05));
    float ls = line(d - 5.0, 2.0) * step(6.0, j1); float lon = smoothstep(0.30, 0.42, fbm(l * 0.02 + 8.0)); st = mix(st, mix(s0 * 0.6, C3(160.0, 240.0, 255.0), lon), ls); st = mix(st, rust, smoothstep(0.60, 0.74, n1 * 0.5 + n2 * 0.5) * 0.6 * (1.0 - ls));
    a = mix(a, st, w1); h = mix(h, RIM - 2.0 * (1.0 - jn) + outb * (5.0 + 3.0 * step(0.5, rr)) - vent * 3.0 - ls * 1.4, w1); e = mix(e, CY * ls * lon * 0.55, w1);
    // ช่องประตูกันระเบิดผ่านผนัง: ทางลาดจากลาน 5 → 24 · ขอบแถบเตือน + กรอบไฟฟ้า
    if (gate > 0.0 && w1 > 0.0) { float gk = gate * w1; float sd = smoothstep(GW - 14.0, GW - 12.0, gx); vec3 pv = mix(s0 * 0.8, s1 * 0.7, n2 * 0.6 + 0.2) * (0.75 + 0.3 * br);
      pv = mix(pv, mix(C3(28.0, 30.0, 38.0), C3(210.0, 162.0, 50.0), step(0.5, fract((l.y + gx) / 14.0))), sd);
      a = mix(a, pv, gk); h = mix(h, mix(5.0, 24.0, smoothstep(2.0, 40.0, d)) + sd * 2.0, gk); e = mix(e, CY * line(gx - GW + 13.0, 1.4) * 0.6, gk); }
  }
  // เสาพลังงานหกเหลี่ยมตามมุม: ฐานเหล็ก + แกนเรืองแสง
  vec3 tw = pylon(l, 40.0); float td = tw.x; if (td < 0.0 && zd > 2.0) {
    float R = 40.0; float r = length(tw.yz); a = mix(s0, s1, sat(n2 * 0.4 + 0.38)) * (0.80 + 0.3 * br); h = 36.0 + smoothstep(-6.0, -8.0, td) * 12.0; float sm = line(td + 7.0, 1.6); a *= 1.0 - 0.6 * sm;
    float an = atan(tw.z, tw.y); float rib = step(0.5, fract(an / 6.2831853 * 12.0)); float ring = step(td, -12.0) * step(-22.0, td); a *= 1.0 - ring * rib * 0.5; h -= ring * rib * 3.0;
    float co = smoothstep(-22.5, -24.0, td); a = mix(a, C3(150.0, 236.0, 255.0), co * 0.85); h += co * 8.0 * (1.0 - r / R); e = CY * (co * 0.62 + line(td + 23.0, 1.6) * 0.5);
  }
  // เส้นกลาง = คานเหล็กพาดทั้งกว้าง ทะลุผนังออกไปเมืองชั้นบน · ไฟเส้นฟ้าสองข้างคาน (กลางคาน = รางรวม uRail)
  { float r = abs(l.y); if (r < 11.0) { float k = 1.0 - smoothstep(10.0, 11.0, r); float hg = d > 0.0 ? mix(26.0, max(h, 26.0), smoothstep(56.0, 70.0, d)) : 26.0;
      float jn = smoothstep(0.4, 1.8, abs(fract(l.x / 46.0) - 0.5) * 46.0); float riv = 1.0 - smoothstep(1.2, 2.0, length(vec2(abs(fract(l.x / 46.0) - 0.5) * 46.0 - 6.0, r - 7.0)));
      vec3 bm = mix(s0 * 0.9, s1 * 0.8, sat(n2 * 0.5 + 0.2)) * (0.75 + 0.3 * br) * (0.6 + 0.4 * jn) * (1.0 + 0.3 * riv);
      float lt = line(r - 8.8, 1.0); bm = mix(bm, C3(150.0, 236.0, 255.0), lt);
      a = mix(a, bm, k); h = mix(h, hg - smoothstep(8.0, 11.0, r) * 3.0 - (1.0 - jn) * 0.8, k); e = mix(e, CY * lt * 0.5, k); } }
  // ของสูงชิดขอบภาพพื้นที่วาดไว้ = ฉายแล้วเลยขอบภาพ → ยืดเป็นริ้ว: ลดระดับลงเฉพาะริมภาพ (เหมือน SURF[10])
  if (!I) { vec2 eu = min(vUv, 1.0 - vUv) * uSpan / uS; float eb = min(eu.x, eu.y); h = min(h, 16.0 + max(eb - 3.0, 0.0) * 1.3); }   // ธีมนี้: เพดานริมภาพไล่ตามระยะถึงขอบ (ของที่สูงกว่าเพดานฉายเลยขอบภาพ = ริ้ว) · เมืองชั้นบน 44 ยังสูงกว่ากำแพงสนามจนเกือบถึงขอบ
}`,
  // ---------------------------------------------------------------- 8 อาณาจักรแอตแลนเทีย (นครใต้ทะเล)
  // เอกลักษณ์ (เจ้าของโปรเจกต์ 2026-12-22): ทั้งจอโทนฟ้าอมเขียวใต้น้ำ · แสงระยิบใต้น้ำ (caustics) ทาบทุกที่ · ขอบโซนเรืองฟ้าน้ำทะเล
  // รอบนอก = พื้นทรายก้นทะเล ปะการัง ฟองอากาศ ลำแสงจากผิวน้ำ เสาโบราณจม · มุม = หอยมุกยักษ์ไข่มุกเรือง · โซนวางการ์ดเรียบ (ลายฝัง)
  8: /* glsl */ `
// ขอบสนามทรงสนามกีฬา (อัฒจันทร์): ขอบบน/ล่างตรง · ปลายซ้าย/ขวาโค้งรี (กว้าง stadRx · สูง stadR) รอบจุด (±stadCx(), 0) · ครอบมุมช่องข้างพอดี
// (ปลายโค้งรีแบน: ครึ่งวงกลมเต็มรัศมีโป่งเลยจอ ข้างสนามเป็นพื้นโล่ง)
float stadR() { return uHalf.y + 34.0; }
float stadRx() { return stadR() * 0.5; }
float stadCx() { float R = stadR(), py = (uHalf.y + 10.0) / R; return max(uHalf.x + 24.0 - stadRx() * sqrt(max(1.0 - py * py, 0.0)), 0.0); }
float pit(vec2 l) { vec2 p = vec2(max(abs(l.x) - stadCx(), 0.0), abs(l.y)); float k = length(p / vec2(stadRx(), stadR())); return k > 1e-4 ? (k - 1.0) * length(p) / k : -stadR(); }
// ระยะตามแนวขอบอัฒจันทร์ (ใช้วางเสา/ทางเดิน)
float periS(vec2 l) { float cx = stadCx(); float ax = abs(l.x); if (ax <= cx) return l.x; float an = atan(abs(l.y) / stadR(), (ax - cx) / stadRx()); return sign(l.x) * (cx + (stadR() + stadRx()) * 0.5 * (1.5707963 - an)); }
#define AQ C3(90.0, 236.0, 240.0)
vec3 marble(vec2 p, float n2, float n3) {
  vec2 q = warp(p, 0.02, 40.0); float v = abs(sin(q.x * 0.045 + q.y * 0.02 + fbm(q * 0.03) * 6.0)); float vein = 1.0 - smoothstep(0.0, 0.07, v);
  vec3 c = mix(C3(204.0, 222.0, 224.0), C3(240.0, 248.0, 246.0), n2) * (0.9 + 0.12 * n3);
  return mix(c, C3(96.0, 150.0, 168.0), vein * 0.55);
}
vec3 gold(float n) { return mix(C3(150.0, 112.0, 40.0), C3(250.0, 220.0, 130.0), n); }
vec3 silver(float n) { return mix(C3(110.0, 140.0, 150.0), C3(220.0, 240.0, 242.0), n); }
vec3 lapis(float n) { return mix(C3(6.0, 40.0, 84.0), C3(20.0, 110.0, 160.0), n); }
// แสงระยิบใต้น้ำ: ตาข่ายเส้นสว่างจากขอบเซลล์ voronoi สองชั้น · 0..1
float caust(vec2 p) {
  vec2 q = warp(p, 0.012, 26.0);
  float a = voro(q / 30.0).x * 30.0, b = voro(q / 19.0 + 7.3).x * 19.0;
  float c1 = 1.0 - smoothstep(0.4, 3.2 + 2.0 * vn(p * 0.02), a), c2 = 1.0 - smoothstep(0.3, 2.2, b);
  return sat(c1 * 0.85 + c2 * 0.55);
}
// หอยมุกยักษ์มุมสนาม: x = ระยะจากขอบ · yz = พิกัดจากกลาง
vec3 clam(vec2 l, float R) {
  vec2 a = vec2(abs(l.x), l.y);
  vec2 p1 = a - (vec2(stadCx(), 0.0) + vec2(stadRx() + 68.0, stadR() + 68.0) * 0.7071), p2 = a - vec2(0.0, stadR() + 68.0);
  float d1 = length(p1) - R, d2 = length(p2) - R * 0.7;
  return d1 < d2 ? vec3(d1, p1) : vec3(d2, p2);
}
void surf(vec2 l, out float h, out vec3 a, out vec3 e) {
  e = vec3(0.0);
  float d = pit(l); bool I = d < 0.0;
  float zd = 1e4; float zk = -1.0; vec2 zp = vec2(0.0), zh = vec2(1.0);
  if (I) {
    vec2 p = l - uZone[0].xy; vec2 b = uZone[0].zw; float q;
    if (b.x > 1.0) { q = sdR(p, b, min(b.y, 90.0)); if (q < zd) { zd = q; zk = 0.0; zp = p; zh = b; } }
    p = l - uZone[1].xy; b = uZone[1].zw; if (b.x > 1.0) { q = sdR(p, b, 18.0); if (q < zd) { zd = q; zk = 1.0; zp = p; zh = b; } }
    p = l - uZone[2].xy; b = uZone[2].zw; if (b.x > 1.0) { vec2 pp = p - vec2(0.0, b.y * 0.12); q = max(sdR(pp, vec2(b.x, b.y * 0.9), 14.0), length(pp * vec2(1.0, 0.8) - vec2(0.0, -b.y * 0.55)) - b.x * 1.25); if (q < zd) { zd = q; zk = 2.0; zp = p; zh = b; } }
    p = l - uZone[3].xy; b = uZone[3].zw; if (b.x > 1.0) { q = length(p * vec2(1.0, b.x / b.y)) - b.x; q = min(q, length(p) - min(b.x, b.y)); if (q < zd) { zd = q; zk = 3.0; zp = p; zh = b; } }
    for (int i = 0; i < 6; i++) { vec4 s = uSlots[i]; if (s.z < 1.0) continue; q = sdR(l - s.xy, s.zw + 5.0, 12.0); if (q < zd) { zd = q; zk = 4.0; zp = l - s.xy; zh = s.zw; } }
  }
  vec3 CK = crack3(l, I ? vec4(zk * 130.0 + 20.0, 110.0, 0.9, 0.12) : vec4(0.0, 46.0, 1.4, 0.3), vec4(0.0), vec4(0.0));
  float n1 = fbm(l * 0.008 + 3.0), n2 = fbm(l * 0.045), n3 = fbm(l * 0.24);
  float cs = caust(l);
  if (I) {
    // ลานหินอ่อนปูทแยงใต้น้ำ (ขาวอมฟ้า/เขียวน้ำทะเล) เส้นทองคั่น · ตะไคร่ทะเลจับเป็นหย่อม
    vec2 r = rot(0.7854) * l / 38.0; vec2 c = floor(r); vec2 f = fract(r) - 0.5; float chk = mod(c.x + c.y, 2.0); float edg = 0.5 - max(abs(f.x), abs(f.y));
    a = mix(marble(l, n2, n3), marble(l + 300.0, n2, n3) * vec3(0.36, 0.62, 0.68), chk) * 0.9;
    float gl = 1.0 - smoothstep(0.012, 0.03, edg); a = mix(a, gold(n3), gl * 0.75); h = 1.4 + chk * 0.3 - gl * 0.6 + n3 * 0.4 - CK.x * 1.0; a *= 1.0 - 0.35 * CK.x;
    float alg = smoothstep(0.58, 0.72, fbm(l * 0.018 + 50.0)) * (1.0 - gl); a = mix(a, C3(40.0, 110.0, 96.0) * (0.8 + 0.4 * n3), alg * 0.4);
    // ทางเดินโมเสกน้ำเงินลึกพาดกลาง ขอบเรืองฟ้า
    float cp = 1.0 - smoothstep(30.0, 32.0, abs(l.x)); float cpe = line(abs(l.x) - 28.0, 2.0);
    float mz = step(0.12, min(fract(l.x / 7.0), fract(l.y / 7.0))); a = mix(a, lapis(n2 * 0.6 + 0.3 + h21(floor(l / 7.0)) * 0.25) * (0.75 + 0.25 * mz), cp * 0.92); a = mix(a, AQ * 0.8, cpe); e += AQ * cpe * 0.35; h += cp * 0.8;
    if (zk > -0.5) {
      float in_ = 1.0 - smoothstep(-1.0, 0.4, zd); float gd = 0.0, dk = 0.0, up = 0.0, wa = 0.0, gw = 0.0; float base = 11.0; vec3 st = marble(l * 1.3 + 77.0, n2, n3);
      if (zk < 0.5) {
        // แท่นสปิริต: ขอบเงิน + วงทอง + ดาว 8 แฉกฝังโมเสกน้ำทะเล + ตรีศูลทอง (ลายฝังเรียบ)
        base = 11.0; up = 1.0 - smoothstep(-14.0, -12.6, zd); gd = line(zd + 18.0, 2.2); st *= mix(vec3(1.0), vec3(0.82, 0.94, 0.96), step(zd, -14.0)); dk = max(line(zd + 24.0, 1.2), line(zd + 6.0, 1.2));
        float R = min(zh.y * 0.66, 90.0); float rr = length(zp), an = atan(zp.y, zp.x);
        float s8 = cos(an * 8.0); float star = rr - R * (0.42 + 0.16 * s8); float inl = 1.0 - smoothstep(-0.6, 0.6, star);
        st = mix(st, lapis(sat(n2 * 0.7 + 0.2)) * (0.9 + 0.5 * smoothstep(R * 0.5, 0.0, rr)), inl * 0.95); gd = max(gd, line(star, 2.2)); gd = max(gd, line(rr - R * 0.72, 2.0)); dk = max(dk, line(rr - R * 0.78, 1.1));
        gw = max(gw, inl * smoothstep(R * 0.45, 0.0, rr) * 0.5); gw = max(gw, line(rr - R * 0.6, 1.6) * 0.8);
        float tri = max(abs(zp.x) - 2.2, abs(zp.y) - R * 0.34); tri = min(tri, max(abs(abs(zp.x) - 9.0) - 1.6, abs(zp.y + R * 0.18) - R * 0.16)); tri = min(tri, max(abs(zp.x) - 10.5, abs(zp.y - R * 0.05) - 1.6)); gd = max(gd, 1.0 - smoothstep(-0.4, 0.6, tri));
        // ลายคลื่นสองปีก
        float wx = abs(zp.x) - R - 18.0; if (wx > 0.0 && wx < zh.x - R - 50.0) { float wv = sin(wx * 0.22) * 5.0; gd = max(gd, line(zp.y - wv, 1.6) * 0.9); gw = max(gw, line(zp.y + wv, 1.4) * 0.7); }
      } else if (zk < 1.5) {
        // ลานเน็กซัส: พื้นหินเงินลายคลื่น + วงฝังทองไส้ฟ้าเรียงแถว (เรียบ ไม่มีเสา)
        base = 11.0; up = 1.0 - smoothstep(-9.0, -7.8, zd); st = mix(st, silver(n2 * 0.6 + 0.3) * 0.92, step(zd, -12.0) * 0.6);
        float wv = sin(zp.x * 0.09 + sin(zp.y * 0.2) * 1.5); dk = max(dk, line(fract(zp.y / 20.0 + wv * 0.15) - 0.5, 0.12) * step(zd, -12.0) * 0.35);
        float cx = mod(zp.x + 15.0, 30.0) - 15.0; float yy = abs(zp.y) - zh.y + 9.0; float rr = length(vec2(cx, yy)); if (abs(zp.x) < zh.x - 10.0) { gd = max(gd, line(rr - 5.0, 1.2)); float en = 1.0 - smoothstep(3.2, 4.2, rr); st = mix(st, lapis(0.5), en); gw = max(gw, en * 0.7); }
        gd = max(gd, line(zd + 13.0, 1.6));
      } else if (zk < 2.5) {
        // นอกมือ: โล่หลวงน้ำทะเล ขอบทอง
        up = 1.0 - smoothstep(-8.0, -6.8, zd); gd = line(zd + 11.0, 2.0); float m = step(zd, -14.0); st = mix(st, lapis(n2 * 0.6 + 0.25), m * 0.9);
        dk = max(dk, line(zp.x, 1.2) * m * 0.5); for (int i = 0; i < 3; i++) { float k = float(i) - 1.0; vec2 q = rot(k * 0.3) * (zp - vec2(0.0, 30.0)) + vec2(0.0, 32.0); float sl = (1.0 - smoothstep(0.6, 1.5, abs(sdR(q, vec2(15.0, 22.0), 3.0)))) * (k == 0.0 ? 1.0 : 0.6); gd = max(gd, sl); gw = max(gw, sl * 0.5); }
      } else if (zk < 3.5) {
        // เพลง: เปลือกหอยเชลล์ทองฝังบนโมเสกน้ำทะเล (เรียบ ไม่เป็นอ่าง)
        up = 1.0 - smoothstep(-8.0, -6.8, zd); gd = line(zd + 11.0, 2.0); float R = min(zh.x, zh.y); wa = step(zd, -15.0);
        float an = atan(zp.y, zp.x); float rib = abs(fract(an / 6.2831853 * 14.0) - 0.5); vec2 sq = zp - vec2(0.0, R * 0.25); float sh = length(sq * vec2(1.0, 1.25)) - R * 0.5;
        float shell = (1.0 - smoothstep(-0.6, 0.6, sh)) * step(sq.y, R * 0.12); gd = max(gd, shell * (0.6 + 0.4 * step(0.18, rib)));
        st = mix(st, mix(lapis(0.3), C3(40.0, 150.0, 170.0), smoothstep(0.35, 0.75, fbm(zp * 0.06 + 4.0))), wa * (1.0 - shell)); gw = max(gw, wa * (1.0 - shell) * 0.25);
      } else {
        base = 11.0; up = 1.0 - smoothstep(-5.5, -4.4, zd); gd = line(zd + 2.6, 1.6);
      }
      // แสงของพื้นลาน (เส้นเรืองทางเดินกลาง) ไม่ทะลุขึ้นมาบนแท่น
      e *= 1.0 - in_;
      // ขอบโซนเรืองฟ้าน้ำทะเล (เอกลักษณ์ของธีม)
      float rimG = line(zd + 3.0, 2.4); gw = max(gw, rimG);
      float worn = smoothstep(0.24, 0.42, fbm(l * 0.05 + 12.0)); gd *= mix(0.55, 1.0, worn); float ck = CK.x;
      st *= (1.0 - 0.45 * dk) * (1.0 - 0.45 * ck) * (0.84 + 0.16 * smoothstep(0.0, -4.0, zd));
      st = mix(st, zk < 0.5 || zk > 1.5 ? gold(sat(n2 * 0.7 + n3 * 0.5)) : silver(sat(n2 * 0.6 + n3 * 0.5)), gd * 0.92); st = mix(st, AQ, gw * 0.75); a = mix(a, st, in_);
      h = mix(h, base + up * 5.0 - dk * 1.6 + gd * 0.8 - ck * 2.0 - smoothstep(-2.5, 0.0, zd) * 1.6 + n3 * 0.3, in_);
      e += (C3(255.0, 220.0, 140.0) * gd * 0.05 + AQ * gw * 0.42) * in_; a *= mix(1.0, 0.7, (1.0 - in_) * smoothstep(9.0, 0.0, zd));
    }
    // แสงระยิบใต้น้ำทาบทั่วลาน
    a += AQ * cs * 0.05; e += AQ * cs * 0.03;
  } else {
    // อัฒจันทร์จมใต้ทะเล (ขอบสนามทรงสนามกีฬา · เจ้าของโปรเจกต์ 2026-12-22: แต่ละธีมต้องมีรูปทรงขอบของตัวเอง): จากขอบลานออกไป
    // ขั้นที่นั่งหินอ่อน 6 ขั้นวนรอบ (0–48 · สูง 7→40) มีทางเดินบันไดพรมน้ำเงินตัดขึ้นเป็นช่วง → ทางเดินแนวเสาโค้งตามวง (48–80) → ราวกันตก → ลานทะเลชั้นบน 46
    const float TER = 46.0;
    float s = periS(l);
    vec2 wq = warp(l, 0.012, 30.0); float rp = sin(dot(wq, vec2(0.10, 0.06)) + fbm(wq * 0.02) * 5.0); float rip = smoothstep(-0.2, 1.0, rp);
    vec3 sand = mix(C3(64.0, 108.0, 110.0), C3(150.0, 178.0, 158.0), sat(n2 * 0.7 + rip * 0.3)) * (0.88 + 0.16 * n3);
    a = sand; h = TER + rip * 1.4 + n2 * 2.5 + fbm(l * 0.01 + 4.0) * 2.5;
    float t = dot(l, vec2(0.94, 0.34)); float shaft = pow(sat(0.5 + 0.5 * sin(t * 0.011 + vn(vec2(t * 0.003, 3.0)) * 4.0)), 6.0) * (0.6 + 0.4 * vn(l * 0.004));
    a += C3(70.0, 170.0, 180.0) * shaft * 0.12; e += C3(80.0, 200.0, 210.0) * shaft * 0.08;
    a += AQ * cs * 0.10; e += AQ * cs * 0.07;
    float onT = smoothstep(86.0, 92.0, d);
    // ลานทะเลชั้นบน: แผ่นหินอ่อนจมทราย · ปะการัง · สาหร่าย · ฟอง
    float ruin = smoothstep(0.5, 0.58, fbm(l * 0.006 + 21.0)) * onT;
    if (ruin > 0.0) { vec4 pv = voro(warp(l, 0.04, 6.0) / 34.0); float slab = smoothstep(0.03, 0.09, pv.x) * step(0.25, pv.z); float bev = smoothstep(0.03, 0.2, pv.x);
      vec3 mb = marble(l * 1.4, n2, n3) * vec3(0.7, 0.88, 0.9) * (0.55 + 0.45 * bev) * (0.8 + 0.3 * pv.w); a = mix(a, mb, ruin * slab * 0.9); h += ruin * slab * (1.0 + bev * 2.0); }
    vec4 cv = voro(l / 60.0); vec2 cq = (l - gVc * 60.0); float crr = length(cq); float can = atan(cq.y, cq.x);
    float CR = 13.0 + cv.w * 16.0; float fing = CR * (0.55 + 0.45 * abs(cos(can * (2.5 + floor(cv.w * 3.0)) + cv.z * 6.0)));
    float coral = step(0.5, cv.z) * onT * (1.0 - smoothstep(fing - 1.0, fing + 0.5, crr));
    if (coral > 0.0) {
      vec3 cc = cv.w < 0.33 ? C3(236.0, 110.0, 140.0) : cv.w < 0.66 ? C3(250.0, 150.0, 80.0) : C3(170.0, 110.0, 230.0);
      float tip = smoothstep(fing * 0.5, fing, crr); a = mix(a, cc * (0.65 + 0.5 * tip) * (0.85 + 0.3 * n3), coral); h = mix(h, TER + 3.0 + (1.0 - crr / CR) * 11.0 + tip * 2.0, coral);
      float glow = step(0.85, cv.z); e += mix(C3(255.0, 120.0, 200.0), AQ, step(0.5, cv.w)) * coral * glow * (0.25 + 0.35 * tip);
    }
    vec2 kg = floor(l / 38.0); vec2 kr = h22(kg + 9.0); vec2 kq = l - (kg + kr) * 38.0; kq = rot(kr.x * 6.28) * kq; float kelp = (1.0 - smoothstep(2.0, 4.0, abs(kq.x + sin(kq.y * 0.2) * 3.0))) * step(abs(kq.y), 14.0 + kr.y * 10.0) * step(0.72, kr.y) * onT;
    a = mix(a, C3(30.0, 96.0, 70.0) * (0.8 + 0.3 * vn(kq * 0.3)), kelp * 0.85); h = mix(h, TER + 1.5, kelp);
    vec2 bg = floor(l / 16.0); vec2 br = h22(bg + 41.0); float bR = 1.6 + br.y * 2.6; float bd = length(l - (bg + 0.25 + br * 0.5) * 16.0) - bR;
    float bub = step(0.9, br.x) * onT; float bring = line(bd, 0.9) * bub; float bhi = (1.0 - smoothstep(0.0, bR * 0.4, length(l - (bg + 0.25 + br * 0.5) * 16.0 + vec2(bR * 0.35)))) * bub;
    a = mix(a, C3(210.0, 250.0, 255.0), (bring * 0.7 + bhi) * 0.8); e += C3(170.0, 240.0, 255.0) * (bring * 0.35 + bhi * 0.6);
    // ขั้นที่นั่งหินอ่อน 6 ขั้นวนรอบอัฒจันทร์: หน้าขั้นมืด จมูกขั้นทอง · ขั้นแรกมีแถบเรืองฟ้า · ทางเดินบันไดพรมน้ำเงินตัดขึ้นทุก 230
    float seat = 1.0 - smoothstep(47.0, 48.0, d);
    if (seat > 0.0) {
      float k = floor(d / 8.0); float sf = fract(d / 8.0); float ai = abs(fract(s / 230.0) - 0.5) * 230.0; float aisle = 1.0 - smoothstep(10.0, 11.5, ai);
      vec3 mb = marble(vec2(s * 0.8, d * 2.0) + 13.0, n2, n3) * vec3(0.8, 0.94, 0.96) * (0.66 + 0.34 * smoothstep(0.0, 0.35, sf)) * (0.9 + 0.1 * k / 5.0);
      mb = mix(mb, gold(n2), (1.0 - smoothstep(0.0, 0.1, sf)) * 0.8);
      float sh = 7.0 + k * 6.6;
      // ทางเดินบันได: ขั้นถี่ ลาดต่อเนื่อง · พรมน้ำเงินลึก ขอบเงิน
      vec3 ac = mix(lapis(0.35 + 0.2 * n2), silver(n3), smoothstep(7.0, 8.5, ai)); float ah = 7.0 + d * 0.69 - fract(d / 3.0) * 1.4;
      a = mix(a, mix(mb, ac, aisle), seat); h = mix(h, mix(sh, ah, aisle), seat);
      float glow1 = line(d - 1.5, 1.6) * (1.0 - aisle); a = mix(a, AQ, glow1 * 0.8); e = mix(e, AQ * glow1 * 0.6 + AQ * cs * 0.04, seat);
    }
    // ทางเดินแนวเสาโค้ง: พื้นหินอ่อนลายคลื่น · เสาโรมันตามแนววง ทุก 84 (บางต้นหัก) · ราวกันตกเงินที่ขอบนอก
    float prom = smoothstep(47.0, 48.0, d) * (1.0 - smoothstep(86.0, 87.0, d));
    if (prom > 0.0) {
      float wv = sin(s * 0.08 + sin(d * 0.2) * 1.2); vec3 pv = marble(vec2(s, d) * 1.1 + 70.0, n2, n3) * vec3(0.82, 0.95, 0.97) * (0.85 + 0.15 * wv);
      pv = mix(pv, lapis(0.5), line(d - 64.0, 1.6) * 0.8);
      float rail = smoothstep(80.0, 81.0, d); float bs = abs(fract(s / 8.0) - 0.5) * 8.0; float bal = (1.0 - smoothstep(2.0, 3.0, bs)) * rail;
      a = mix(a, mix(pv, silver(n3) * 0.95, rail), prom); h = mix(h, 41.0 + rail * (3.0 + bal * 3.0), prom); e = mix(e, AQ * line(d - 64.0, 1.6) * 0.3, prom);
      float cid = floor(s / 84.0 + 0.5); vec2 cq2 = vec2((fract(s / 84.0 + 0.5) - 0.5) * 84.0, d - 63.0); float cr = length(cq2); float an = atan(cq2.y, cq2.x);
      float flute = 0.5 + 0.5 * cos(an * 20.0); float body = cr - (11.0 - flute * 0.8); float broke = step(0.66, h11(cid * 3.7 + 1.0)); float onC = 1.0 - smoothstep(-0.6, 0.6, body);
      if (onC > 0.0) {
        float tp = broke > 0.5 ? 50.0 + (vn(cq2 * 0.5 + cid) - 0.5) * 8.0 : 62.0 + h11(cid) * 6.0; float rr = sat(1.0 - cr / 11.0);
        vec3 cc = marble(cq2 * 3.0 + cid * 40.0, n2, n3) * vec3(0.78, 0.92, 0.94) * (0.7 + 0.35 * flute) * (0.75 + 0.3 * rr);
        if (broke < 0.5) { cc = mix(cc, gold(0.7), sat(line(cr - 8.5, 2.0) + line(cr - 4.5, 1.4)) * 0.85); } else { cc = mix(cc, cc * 0.7, smoothstep(0.4, 0.8, vn(cq2 * 0.6))); }
        cc = mix(cc, C3(40.0, 120.0, 100.0), smoothstep(0.6, 0.75, fbm(cq2 * 0.3 + cid)) * 0.5);
        a = mix(a, cc, onC); h = mix(h, tp + rr * 3.0, onC); e = mix(e, AQ * cs * 0.05, onC); }
      a *= 1.0 - (1.0 - smoothstep(11.0, 19.0, length(cq2 - vec2(6.0, 6.0)))) * (1.0 - onC) * 0.3;
    }
  }
  // หอยมุกยักษ์มุมสนาม: เปลือกหอยเชลล์ซี่แผ่ ขอบหยัก ไข่มุกเรืองแสงกลาง
  vec3 cw = clam(l, 46.0); float fd = cw.x; if (fd < 0.0 && zd > 2.0) {
    vec2 q = cw.yz; float r = length(q), R = r - fd; float an = atan(q.y, q.x);
    float rib = abs(fract(an / 6.2831853 * 18.0) - 0.5) * 2.0; float edge = r - R * (0.92 + 0.06 * cos(an * 18.0));
    vec3 shellC = mix(C3(150.0, 120.0, 170.0), C3(236.0, 214.0, 232.0), sat(r / R * 0.8 + 0.2)) * (0.75 + 0.3 * rib);
    a = shellC; h = 44.0 + (1.0 - r / R) * 10.0 + rib * 2.5; a = mix(a, gold(0.8), line(edge, 2.0)); if (edge > 0.0) { a *= 0.7; h -= 4.0; }
    float ins = 1.0 - smoothstep(R * 0.5, R * 0.56, r); a = mix(a, mix(C3(246.0, 226.0, 240.0), C3(200.0, 240.0, 246.0), fbm(q * 0.1 + 3.0)), ins); h = mix(h, 48.0, ins);
    float pr = R * 0.26; float pd = length(q - vec2(0.0, -R * 0.06)); if (pd < pr) { float tt = sqrt(1.0 - (pd * pd) / (pr * pr)); a = mix(C3(190.0, 236.0, 246.0), C3(255.0, 255.0, 255.0), tt); h = 52.0 + tt * 14.0; e += mix(AQ, C3(240.0, 255.0, 255.0), tt) * (0.55 + 0.4 * tt); }
    e += AQ * (1.0 - smoothstep(pr, pr * 2.2, pd)) * 0.35;
  }
  // เส้นกลาง = คานหินอ่อนขอบทอง พาดทั้งกว้าง ทะลุขอบลานแล้วไต่ขึ้นไปตามขั้นอัฒจันทร์ · ร่องกลางคานเป็นสายน้ำเรืองฟ้า (กลางคาน = รางรวม uRail)
  { float r = abs(l.y); if (r < 11.0) { float k = 1.0 - smoothstep(10.0, 11.0, r); float hg = d > 0.0 ? mix(26.0, max(h + 1.0, 26.0), smoothstep(0.0, 6.0, d)) : 26.0;
      float jn = smoothstep(0.4, 1.8, abs(fract(l.x / 40.0) - 0.5) * 40.0);
      vec3 bm = marble(l * 1.2 + 61.0, n2, n3) * vec3(0.82, 0.94, 0.96) * (0.62 + 0.38 * jn); bm = mix(bm, gold(n2), 1.0 - smoothstep(1.0, 2.0, abs(r - 8.6)));
      float ch = line(r - 5.2, 1.0); bm = mix(bm, AQ, ch * 0.85);
      a = mix(a, bm, k); h = mix(h, hg - smoothstep(8.0, 11.0, r) * 3.0 - (1.0 - jn) * 0.8, k); e = mix(e, AQ * (ch * 0.45 + cs * 0.04), k); } }
  // ริมภาพ (เจ้าของโปรเจกต์ 2026-12-22: ไม่เอาทางลาดลง): แถบริมภาพเป็นทรายเรียบสูงเท่าลานทะเล (ยกนิดหนึ่ง) ไม่มีปะการัง/เสา
  // ส่วนที่ฉายเลยขอบภาพ = ยืดจากแถวริมสุด (ทรายสีเดียว) จึงดูเป็นพื้นราบต่อไป ไม่เป็นริ้วของสูง
  if (!I) { vec2 eu = min(vUv, 1.0 - vUv) * uSpan / uS; float eb = min(eu.x, eu.y); float fl = smoothstep(8.0, 34.0, eb);
    h = mix(48.0, h, fl); a = mix(C3(92.0, 136.0, 130.0) * (0.92 + 0.12 * n3), a, fl); e *= fl; }
}`,
  // ---------------------------------------------------------------- 9 สนามประลองจักรวาล
  9: /* glsl */ `
// ขอบสนามวงรี (เจ้าของโปรเจกต์ 2026-12-22: แต่ละธีมมีรูปทรงขอบของตัวเอง): วงรีกำลัง 2.6 ผ่านมุมช่องข้างพอดี (ตัวคูณ 2^(1/2.6))
vec2 ellR() { return (uHalf + vec2(30.0, 26.0)) * 1.3055; }
float pit(vec2 l) { vec2 R = ellR(); vec2 q = abs(l) / R; float k = pow(pow(q.x, 2.6) + pow(q.y, 2.6), 1.0 / 2.6); return k > 1e-4 ? (k - 1.0) * length(l) / k : -R.y; }
// ระยะตามแนวขอบวงรี (วางท่อนวงแหวน)
float periE(vec2 l) { vec2 R = ellR(); return atan(l.y / R.y, l.x / R.x) * (R.x + R.y) * 0.5; }
vec3 star(float n) { return mix(C3(170.0, 120.0, 40.0), C3(255.0, 226.0, 140.0), n); }
// ห้วงอวกาศ: เนบิวลา + ดาว (ค่าแสงในตัว)
vec3 space(vec2 l, out vec3 em) {
  vec2 q = warp(l, 0.004, 120.0); float n = fbm(q * 0.006 + 7.0), m = fbm(q * 0.012 + 31.0);
  vec3 neb = mix(C3(40.0, 14.0, 70.0), C3(30.0, 60.0, 140.0), smoothstep(0.35, 0.75, m)) * smoothstep(0.35, 0.8, n);
  vec3 c = C3(4.0, 4.0, 14.0) + neb * 0.9;
  vec2 g = floor(l / 9.0); vec2 r = h22(g + 17.0); float st = step(0.93, r.x) * (1.0 - smoothstep(0.6, 1.6, length(fract(l / 9.0) * 9.0 - 1.0 - r * 7.0)));
  em = neb * 0.55 + mix(C3(180.0, 200.0, 255.0), C3(255.0, 230.0, 180.0), r.y) * st * 0.9;
  return c + em * 0.3;
}
// ดาวเคราะห์ลอยไกล ๆ: x = ระยะถึงขอบ · yz = พิกัดจากกลาง · w = รัศมี
vec4 planet(vec2 l) {
  vec2 C = vec2(360.0, 300.0); vec2 g = floor((l + vec2(90.0, 40.0)) / C); vec2 r = h22(g + 11.0); vec2 c = (g + 0.5) * C - vec2(90.0, 40.0) + (r - 0.5) * 160.0;
  float R = 26.0 + r.y * 40.0; vec2 q = l - c; return vec4(length(q) - R, q, R) * step(0.45, r.x) + vec4(1e4, 0.0, 0.0, 1.0) * (1.0 - step(0.45, r.x));
}
// เสาผลึกโคจรตามมุม
vec3 pylon(vec2 l, float R) {
  vec2 a = vec2(abs(l.x), l.y);
  vec2 C = uHalf + vec2(30.0, 26.0); vec2 p1 = a - (C + normalize(C) * 31.0), p2 = a - vec2(1e5);
  float d1 = length(p1) - R, d2 = length(p2) - R * 0.75;
  return d1 < d2 ? vec3(d1, p1) : vec3(d2, p2);
}
void surf(vec2 l, out float h, out vec3 a, out vec3 e) {
  e = vec3(0.0);
  float d = pit(l); bool I = d < 0.0;
  float zd = 1e4; float zk = -1.0; vec2 zp = vec2(0.0), zh = vec2(1.0);
  if (I) {
    vec2 p = l - uZone[0].xy; vec2 b = uZone[0].zw; float q;
    if (b.x > 1.0) { q = sdCham(p, b, min(b.y * 0.9, 70.0)); if (q < zd) { zd = q; zk = 0.0; zp = p; zh = b; } }
    p = l - uZone[1].xy; b = uZone[1].zw; if (b.x > 1.0) { q = sdCham(p, b, 26.0); if (q < zd) { zd = q; zk = 1.0; zp = p; zh = b; } }
    p = l - uZone[2].xy; b = uZone[2].zw; if (b.x > 1.0) { q = (abs(p.x) / b.x + abs(p.y) / b.y - 1.0) * min(b.x, b.y) * 0.7; q = max(q, sdB(p, b)); if (q < zd) { zd = q; zk = 2.0; zp = p; zh = b; } }
    p = l - uZone[3].xy; b = uZone[3].zw; if (b.x > 1.0) { q = length(p) - min(b.x, b.y); if (q < zd) { zd = q; zk = 3.0; zp = p; zh = b; } }
    for (int i = 0; i < 6; i++) { vec4 s = uSlots[i]; if (s.z < 1.0) continue; q = sdCham(l - s.xy, s.zw + 5.0, 10.0); if (q < zd) { zd = q; zk = 4.0; zp = l - s.xy; zh = s.zw; } }
  }
  vec3 CK = crack3(l, I ? vec4(zk * 130.0 + 20.0, 100.0, 0.9, 0.14) : vec4(0.0), vec4(0.0), vec4(0.0));
  float n1 = fbm(l * 0.008 + 3.0), n2 = fbm(l * 0.045), n3 = fbm(l * 0.24);
  const float LIFT = 22.0;   // ลานลอยสูงเหนือห้วงอวกาศ
  vec3 em;
  if (I) {
    // พื้นแผ่นหินดำเงา ลายกระเบื้องหกเหลี่ยม เส้นพลังงานม่วง/ทองขาดเป็นช่วง
    vec2 tq = l / vec2(56.0, 42.0); vec2 cell = floor(tq); vec2 tf = (fract(tq) - 0.5) * vec2(56.0, 42.0); float ci = h21(cell + 5.0);
    float e1 = min(28.0 - abs(tf.x), 21.0 - abs(tf.y)); float seam = 1.0 - smoothstep(0.6, 2.0, e1);
    a = mix(C3(14.0, 14.0, 30.0), C3(44.0, 40.0, 76.0), sat(n2 * 0.6 + ci * 0.4)) * (0.85 + 0.3 * n3); a *= 1.0 - 0.5 * seam;
    h = LIFT + 1.2 + ci * 0.8 - seam * 1.6 - CK.x * 1.2; a *= 1.0 - 0.4 * CK.x;
    float flow = smoothstep(0.42, 0.55, fbm(l * 0.01 + 40.0)); e += mix(C3(140.0, 80.0, 255.0), C3(255.0, 200.0, 110.0), step(0.6, ci)) * seam * flow * 0.35;
    // จุดดาวระยิบในหิน
    vec2 sg = floor(l / 6.0); vec2 sr = h22(sg + 3.0); float sp = step(0.97, sr.x) * (1.0 - smoothstep(0.2, 1.0, length(fract(l / 6.0) * 6.0 - 1.0 - sr * 4.0))); e += C3(200.0, 210.0, 255.0) * sp * 0.5;
    if (zk > -0.5) {
      float in_ = 1.0 - smoothstep(-1.0, 0.4, zd); float gd = 0.0, dk = 0.0, up = 0.0, gl = 0.0; float base = 6.0;
      vec3 st = mix(C3(20.0, 18.0, 44.0), C3(56.0, 48.0, 100.0), sat(n2 * 0.7 + 0.2)) * (0.85 + 0.3 * n3);
      if (zk < 0.5) {
        // แท่นสปิริต: วงโคจรซ้อน + ดาวฤกษ์กลาง + กลุ่มดาวเชื่อมจุด
        base = 8.0; up = 1.0 - smoothstep(-13.0, -11.6, zd); gd = line(zd + 17.0, 2.0); dk = line(zd + 23.0, 1.2);
        float R = min(zh.y * 0.7, 92.0); float rr = length(zp * vec2(0.62, 1.0)), an = atan(zp.y, zp.x);
        for (int i = 0; i < 3; i++) { float k = float(i); float rad = R * (0.5 + 0.28 * k); float ring = line(length(zp * vec2(0.62 - k * 0.08, 1.0)) - rad, 1.3); gl = max(gl, ring * (0.6 + 0.4 * step(0.25, abs(fract(an / 6.2831853 * (3.0 + k * 2.0)) - 0.5)))); }
        float core = length(zp) - R * 0.16; gd = max(gd, line(core, 2.0)); float glow = exp(-dot(zp, zp) / (R * R * 0.02)); st = mix(st, C3(255.0, 220.0, 150.0), glow * 0.85); e += C3(255.0, 200.0, 120.0) * glow * 0.9;
        for (int i = 0; i < 6; i++) { vec2 pa = (h22(vec2(float(i), 3.0)) - 0.5) * vec2(zh.x * 1.7, zh.y * 1.4); vec2 pb = (h22(vec2(float(i) + 1.0, 3.0)) - 0.5) * vec2(zh.x * 1.7, zh.y * 1.4); vec2 ab = pb - pa; float t = sat(dot(zp - pa, ab) / dot(ab, ab)); float ln = line(length(zp - pa - ab * t), 1.0); float dot0 = 1.0 - smoothstep(2.0, 3.5, length(zp - pa)); if (abs(pa.x) > R * 1.2) { gl = max(gl, ln * 0.55); gd = max(gd, dot0); } }
      } else if (zk < 1.5) {
        // ลานเน็กซัส: แผนที่ดาว (ตารางพิกัด + เส้นวงโคจร)
        base = 6.5; up = (1.0 - smoothstep(-9.0, -7.8, zd)) * -0.4; gd = line(zd + 10.0, 1.6);
        float grid = max(line((fract(zp.x / 26.0) - 0.5) * 26.0, 0.8), line((fract(zp.y / 26.0) - 0.5) * 26.0, 0.8)) * step(zd, -12.0); gl = max(gl, grid * 0.35);
        float orb = line(length((zp - vec2(zh.x * 0.3, 0.0)) * vec2(0.5, 1.0)) - zh.y * 0.6, 1.2) * step(zd, -12.0); gl = max(gl, orb * 0.8);
      } else if (zk < 2.5) {
        // นอกมือ: ผลึกข้าวหลามตัดม่วง
        up = 1.0 - smoothstep(-8.0, -6.8, zd); gd = line(zd + 10.0, 1.8); float m = step(zd, -13.0); st = mix(st, mix(C3(60.0, 20.0, 120.0), C3(150.0, 90.0, 240.0), sat(n2 + zp.y / zh.y * 0.3)), m * 0.85); e += C3(130.0, 70.0, 255.0) * m * 0.12;
        for (int i = 0; i < 3; i++) { float k = float(i) - 1.0; vec2 q = rot(k * 0.3) * (zp - vec2(0.0, 30.0)) + vec2(0.0, 32.0); gl = max(gl, (1.0 - smoothstep(0.6, 1.5, abs(sdR(q, vec2(14.0, 21.0), 3.0)))) * (k == 0.0 ? 1.0 : 0.55)); }
      } else if (zk < 3.5) {
        // เพลง: จานคลื่นวงโคจร
        up = 1.0 - smoothstep(-8.0, -6.8, zd); gd = line(zd + 10.0, 1.8); float r = length(zp), R = min(zh.x, zh.y);
        for (int i = 1; i <= 3; i++) gl = max(gl, line(r - R * (0.2 + 0.18 * float(i)), 1.2) * (0.5 + 0.5 * step(0.3, abs(fract(atan(zp.y, zp.x) / 6.2831853 * float(i + 2)) - 0.5))));
        float pl = length(zp - vec2(R * 0.56, 0.0) * mat2(cos(1.0), sin(1.0), -sin(1.0), cos(1.0))) - 5.0; gd = max(gd, 1.0 - smoothstep(-0.5, 0.5, pl));
      } else {
        base = 4.5; up = 1.0 - smoothstep(-5.5, -4.4, zd); gd = line(zd + 2.6, 1.4);
      }
      float worn = smoothstep(0.26, 0.42, fbm(l * 0.05 + 12.0)); float ck = CK.x;
      st *= (1.0 - 0.45 * dk) * (1.0 - 0.45 * ck) * (0.82 + 0.18 * smoothstep(0.0, -4.0, zd));
      st = mix(st, star(sat(n2 * 0.7 + n3 * 0.5)), gd * 0.92); st = mix(st, C3(170.0, 130.0, 255.0), gl * 0.85); a = mix(a, st, in_);
      h = mix(h, LIFT + base + up * 5.0 - dk * 1.5 + gd * 0.6 - ck * 2.0 - smoothstep(-2.5, 0.0, zd) * 1.6 + n3 * 0.3, in_);
      e = e * (1.0 - in_ * 0.6) + (C3(150.0, 100.0, 255.0) * gl * mix(0.3, 0.55, worn) + C3(255.0, 200.0, 110.0) * gd * 0.12) * in_; a *= mix(1.0, 0.7, (1.0 - in_) * smoothstep(9.0, 0.0, zd));
    }
  } else {
    // นอกลาน (เจ้าของโปรเจกต์ 2026-12-22: ขอบสนามแต่ละธีมไม่ซ้ำ · ในสนามต่ำกว่านอกสนาม): ลานจมอยู่กลาง "วงแหวนโคจร" 3 ชั้นที่สูงขึ้นทีละชั้น
    // ชั้นใน 0–26 = ขอบเกราะต่อเนื่องสองขั้น (สูงกว่าลาน) · ช่องห้วงอวกาศ · ชั้นสอง 36–54 วงแหวนแผ่นอักขระแตกเป็นท่อน · ชั้นสาม 64–78 วงทองบางแตกห่าง · ไกลออกไป = ห้วงอวกาศ ดาวเคราะห์ (อุกกาบาต = arenaProps)
    a = space(l, em); e = em; h = 0.0;
    vec4 pl = planet(l); if (pl.x < 0.0 && d > 90.0) { vec2 q = pl.yz / pl.w; float t = sqrt(max(0.0, 1.0 - dot(q, q))); float lit = sat(0.25 + dot(vec3(q, t), normalize(vec3(-0.5, -0.6, 0.6)))); float band = fbm(vec2(q.y * 6.0, q.x * 1.5) + pl.w); vec3 pc = mix(mix(C3(60.0, 40.0, 120.0), C3(200.0, 140.0, 90.0), step(0.5, h11(pl.w))), C3(230.0, 220.0, 255.0), band * 0.4); a = pc * (0.2 + 0.9 * lit); h = 4.0 + t * 8.0; e = pc * 0.05; }
    float s = periE(l);
    // ชั้นใน: ขอบเกราะสองขั้น (0–12 สูง LIFT+10 · 12–26 สูง LIFT+16) แผ่นยาวลบมุม รอยต่อเรืองม่วง ขอบทอง
    float w1 = 1.0 - smoothstep(25.5, 26.5, d);
    if (w1 > 0.0) {
      float tier = step(12.0, d); float fd = tier > 0.5 ? d - 12.0 : d; float TW = tier > 0.5 ? 14.0 : 12.0;
      float PL = tier > 0.5 ? 40.0 : 62.0; float ps = fract(s / PL + tier * 0.5) * PL; float pid = h11(floor(s / PL + tier * 0.5) + tier * 9.0);
      float eb = min(min(ps, PL - ps), min(fd, TW - fd)); float bev = smoothstep(0.5, 4.0, eb); float seam = 1.0 - smoothstep(0.6, 1.8, eb);
      vec3 wall = mix(C3(20.0, 18.0, 38.0), C3(74.0, 66.0, 116.0), sat(n2 * 0.4 + pid * 0.3 + bev * 0.3)) * (0.5 + 0.5 * bev);
      float trim = line(eb - 2.6, 0.9); wall = mix(wall, star(n3), trim * 0.8 * (1.0 - tier * 0.5));
      wall = mix(wall, C3(130.0, 80.0, 255.0), seam * 0.8);
      a = wall; h = LIFT + (tier > 0.5 ? 16.0 : 10.0) + bev * 2.0 - seam * 2.5; e = C3(140.0, 90.0, 255.0) * seam * 0.7 + C3(255.0, 200.0, 110.0) * trim * 0.12;
    }
    // ช่องห้วงอวกาศระหว่างวง: แสงเนบิวลาเรืองจาง ๆ
    float gap1 = smoothstep(26.0, 30.0, d) * (1.0 - smoothstep(32.0, 36.0, d)); e += C3(120.0, 80.0, 255.0) * gap1 * 0.18;
    // ชั้นสอง: วงแหวนแผ่นอักขระลอย แตกเป็นท่อน ท่อนละ ~150 ช่องว่าง 26 · ผิวบนเส้นอักขระเรืองกลางวง · ขอบทอง
    { float L = 150.0; float u = fract(s / L) * L; float sid = floor(s / L); float on = step(26.0, u) * step(36.0, d) * step(d, 54.0) * step(0.12, h11(sid * 2.7 + 5.0));
      if (on > 0.0) { float eb = min(min(u - 26.0, L - u), min(d - 36.0, 54.0 - d)); float bev = smoothstep(0.5, 4.0, eb);
        vec3 rc = mix(C3(28.0, 24.0, 52.0), C3(86.0, 76.0, 132.0), sat(n2 * 0.5 + h11(sid) * 0.3 + bev * 0.3)) * (0.55 + 0.45 * bev);
        float rune = line(d - 45.0, 1.6) * step(0.3, abs(fract(s / 24.0) - 0.5) * 2.0); float tr = line(eb - 2.4, 0.9);
        rc = mix(rc, C3(180.0, 130.0, 255.0), rune * 0.9); rc = mix(rc, star(n3), tr * 0.85);
        a = rc; h = LIFT + 24.0 + bev * 2.5 + (h11(sid + 3.0) - 0.5) * 4.0; e = C3(150.0, 100.0, 255.0) * rune * 0.6 + C3(255.0, 200.0, 110.0) * tr * 0.15; } }
    // ชั้นสาม: วงทองบาง แตกห่างกว่า (ท่อนละ ~110 ช่องว่าง 40)
    { float L = 110.0; float u = fract(s / L + 0.37) * L; float sid = floor(s / L + 0.37); float on = step(40.0, u) * step(64.0, d) * step(d, 78.0) * step(0.2, h11(sid * 1.9 + 41.0));
      if (on > 0.0) { float eb = min(min(u - 40.0, L - u), min(d - 64.0, 78.0 - d)); float bev = smoothstep(0.5, 3.5, eb);
        vec3 gc = star(sat(n2 * 0.6 + bev * 0.4)) * (0.55 + 0.45 * bev); float dots = line(length(vec2((fract(s / 18.0) - 0.5) * 18.0, d - 71.0)) - 2.0, 1.0);
        gc = mix(gc, C3(230.0, 210.0, 255.0), dots); a = gc; h = LIFT + 32.0 + bev * 2.0; e = C3(255.0, 200.0, 110.0) * (0.08 + dots * 0.4); } }
    // ริมภาพ: ห้วงอวกาศ (ต่ำ) อยู่แล้ว · วงแหวนที่ชิดขอบภาพค่อย ๆ จบลง ไม่ฉายเลยขอบเป็นริ้ว (ในเกมแถบนี้อยู่นอกจอ)
    { vec2 eu = min(vUv, 1.0 - vUv) * uSpan / uS; float eb2 = min(eu.x, eu.y); float fl = smoothstep(6.0, 28.0, eb2); h *= fl; a = mix(space(l, em), a, fl); e = mix(em, e, fl); }
  }
  // เสาผลึกโคจรตามมุม
  vec3 tw = pylon(l, 36.0); float td = tw.x; if (td < 0.0 && zd > 2.0) {
    float r = length(tw.yz), R = r - td; float base2 = smoothstep(-6.0, -8.0, td); a = mix(C3(30.0, 26.0, 50.0), C3(80.0, 70.0, 120.0), n2) * (0.8 + 0.3 * n3); h = LIFT + 24.0 + base2 * 6.0;
    float cr = sdOct(rot(0.4) * tw.yz, R * 0.42); if (cr < 0.0) { float t = 1.0 - (-cr) / (R * 0.42); a = mix(C3(120.0, 70.0, 230.0), C3(230.0, 210.0, 255.0), 1.0 - t); h = LIFT + 34.0 + (1.0 - t) * 14.0; e = C3(150.0, 100.0, 255.0) * (0.5 + 0.5 * (1.0 - t)); }
    float orb = line(r - R * 0.75, 1.6); a = mix(a, star(0.8), orb); e += C3(255.0, 210.0, 120.0) * orb * 0.4;
  }
}`,
  // ---------------------------------------------------------------- 10 สมรภูมิเซ็นโงคุ
  10: /* glsl */ `
float pit(vec2 l) {
  float d = sdB(l, uHalf + vec2(30.0, 22.0)) - 6.0;
  return min(d, sdB(l - vec2(0.0, uHalf.y + 18.0), vec2(uHalf.x * 0.26, 40.0)) - 4.0);
}
vec3 crimson(float n) { return mix(C3(96.0, 10.0, 14.0), C3(196.0, 34.0, 34.0), n); }
vec3 agold(float n) { return mix(C3(120.0, 86.0, 30.0), C3(214.0, 176.0, 92.0), n); }
// มิตสึโดโมเอะ (ตราลูกน้ำสามตัวหมุน) · คืนระยะ (ลบ = ใน)
float tomoe(vec2 p, float R) {
  float d = 1e3;
  for (int i = 0; i < 3; i++) { vec2 q = rot(2.0943951 * float(i)) * p; float hd = length(q - vec2(0.0, R * 0.42)) - R * 0.3; float tail = max(length(q - vec2(R * 0.18, R * 0.2)) - R * 0.5, -(length(q - vec2(R * 0.34, R * 0.1)) - R * 0.42)); tail = max(tail, -q.x + R * 0.02); d = min(d, min(hd, max(tail, length(q) - R * 0.78))); }
  return d;
}
// สระเงาจันทร์ในสวนนอกหมู่หลังคา: x = ระยะถึงขอบสระ · yz = พิกัดจากกลาง
vec3 pond(vec2 l) { vec2 q = l - vec2(uHalf.x + 205.0, uHalf.y * 0.42); vec2 qq = q * vec2(1.3, 0.85); return vec3(length(qq) - 74.0 + (fbm(l * 0.02) - 0.5) * 24.0, q); }
// โคมหิน (โทโร) ริมระเบียงด้านใน: x = ระยะถึงกลางโคม · yz = พิกัดจากกลางโคม
vec3 lantern(vec2 l) {
  vec2 a = vec2(abs(l.x), abs(l.y)); float best = 1e4; vec2 bq = vec2(0.0);
  for (int i = 0; i < 2; i++) { float t = float(i); vec2 p1 = vec2(mix(uHalf.x * 0.3, uHalf.x * 0.72, t), uHalf.y + 2.0); vec2 p2 = vec2(uHalf.x + 6.0, mix(uHalf.y * 0.3, uHalf.y * 0.75, t));
    float d1 = length(a - p1), d2 = length(a - p2); if (d1 < best) { best = d1; bq = a - p1; } if (d2 < best) { best = d2; bq = a - p2; } }
  return vec3(best, bq);
}
// เสื่อทาทามิปูแบบจริง: บล็อกสลับ [สองผืนนอนซ้อนกัน] / [สองผืนตั้งเคียงกัน] = ไม่มีมุมสี่ผืนชนกัน
// x = ระยะถึงขอบผืน · y = พิกัดตามแนวยาว (ลายสาน) · z = ระยะถึงขอบยาว (ผ้าขอบ เฮริ) · w = เลขผืน (+100 = ผืนตั้ง)
vec4 tatami(vec2 p, vec2 b) {
  float H = 2.0 * b.y, W = 2.0 * b.x; float n = max(1.0, floor(W / H + 0.5)); float bw = W / n;
  float x = p.x + b.x, y = p.y + b.y; float bi = min(floor(x / bw), n - 1.0); float fx = x - bi * bw;
  vec2 q; vec2 hs; float id;
  if (mod(bi, 2.0) < 0.5) { float r = step(H * 0.5, y); q = vec2(fx - bw * 0.5, y - (r + 0.5) * H * 0.5); hs = vec2(bw * 0.5, H * 0.25); id = bi * 2.0 + r; }
  else { float c = step(bw * 0.5, fx); q = vec2(fx - (c + 0.5) * bw * 0.5, y - H * 0.5); hs = vec2(bw * 0.25, H * 0.5); id = bi * 2.0 + c; }
  vec2 e = hs - abs(q); bool hz = hs.x > hs.y;
  return vec4(min(e.x, e.y), hz ? q.x : q.y, hz ? e.y : e.x, id + (hz ? 0.0 : 100.0));
}
void surf(vec2 l, out float h, out vec3 a, out vec3 e) {
  e = vec3(0.0);
  float d = pit(l); bool I = d < 0.0;
  float zd = 1e4; float zk = -1.0; vec2 zp = vec2(0.0), zh = vec2(1.0);
  float tb = 1e4; vec2 tq = vec2(0.0); float tL = 1.0;
  if (I) {
    vec2 p = l - uZone[0].xy; vec2 b = uZone[0].zw; float q;
    if (b.x > 1.0) { q = sdB(p, b) - 1.0; if (q < zd) { zd = q; zk = 0.0; zp = p; zh = b; } }
    p = l - uZone[1].xy; b = uZone[1].zw; if (b.x > 1.0) { q = sdB(p, b) - 1.0; if (q < zd) { zd = q; zk = 1.0; zp = p; zh = b; } }
    p = l - uZone[2].xy; b = uZone[2].zw; if (b.x > 1.0) { q = sdB(p, b) - 1.0; if (q < zd) { zd = q; zk = 2.0; zp = p; zh = b; } }
    p = l - uZone[3].xy; b = uZone[3].zw; if (b.x > 1.0) { q = length(p) - min(b.x, b.y); if (q < zd) { zd = q; zk = 3.0; zp = p; zh = b; } }
    for (int i = 0; i < 6; i++) { vec4 s = uSlots[i]; if (s.z < 1.0) continue; q = sdB(l - s.xy, s.zw + 2.0); if (q < zd) { zd = q; zk = 4.0; zp = l - s.xy; zh = s.zw + 2.0; }
      // คานโทริอิ (คาสะงิ) พาดเหนือช่องข้างทุกช่อง (ด้านเส้นกลาง) = ทางเดินซุ้มโทริอิเรียงกัน
      vec2 tc = l - (s.xy - vec2(0.0, s.w + 7.0)); float L = s.z + 13.0; float u = tc.x / L; float bd = max(abs(tc.x) - L, abs(tc.y + u * u * 3.5) - 3.0 - 1.6 * u * u);
      if (bd < tb) { tb = bd; tq = tc; tL = L; } }
  }
  vec3 CK = crack3(l, I ? vec4(zk * 130.0 + 20.0, 84.0, 1.0, 0.16) : vec4(0.0, 40.0, 1.4, 0.35), vec4(0.0), vec4(0.0));
  float n1 = fbm(l * 0.008 + 3.0), n2 = fbm(l * 0.045), n3 = fbm(l * 0.24);
  // กลีบซากุระร่วง (ลานด้านใน + สวน)
  vec2 pg = floor(l / 6.0); vec2 pr = h22(pg + 31.0); vec2 pq = rot(pr.y * 6.28) * (l - (pg + 0.2 + 0.6 * pr) * 6.0);
  float drift = smoothstep(0.44, 0.72, fbm(l * 0.012 + 23.0));          // กลีบกองเป็นแนวตามลม
  float pet = (1.0 - smoothstep(-0.3, 0.5, length(pq * vec2(1.0, 1.7)) - 1.1 - pr.y * 0.7)) * step(0.74 - drift * 0.5, pr.x);
  vec3 petc = mix(C3(236.0, 180.0, 198.0), C3(255.0, 234.0, 242.0), pr.y);
  if (I) {
    // ลานวัด: มอสเขียวเข้มยามค่ำ สลับหย่อมดินอัด
    vec3 moss = mix(C3(24.0, 38.0, 36.0), C3(54.0, 76.0, 60.0), sat(n2 * 0.6 + n3 * 0.5)); vec3 soil = mix(C3(46.0, 42.0, 44.0), C3(84.0, 76.0, 72.0), n3);
    float pat = smoothstep(0.42, 0.62, fbm(l * 0.018 + 9.0)); a = mix(moss, soil, pat * 0.75); h = 1.0 + n3 * 0.7 + (1.0 - pat) * 0.8 - CK.x * 1.2; a *= 1.0 - 0.35 * CK.x;
    // หินเหยียบ (โทบิอิชิ)
    vec2 sg = floor(l / 36.0); vec2 sr = h22(sg + 5.0); vec2 sq = l - (sg + 0.3 + 0.4 * sr) * 36.0; float sd2 = length(sq * vec2(1.0, 1.25)) - (8.0 + sr.y * 6.0) + (vn(l * 0.15) - 0.5) * 3.0;
    float stone = (1.0 - smoothstep(-0.5, 0.5, sd2)) * step(0.5, sr.x); a = mix(a, mix(C3(66.0, 68.0, 80.0), C3(126.0, 128.0, 140.0), vn(l * 0.2)) * (0.75 + 0.3 * smoothstep(0.0, 6.0, -sd2)), stone); h = mix(h, 3.2, stone);
    a = mix(a, petc * 0.9, drift * 0.3 * smoothstep(0.3, 0.7, vn(l * 0.3))); a = mix(a, petc, pet * 0.9); h += pet * 0.3; e += C3(255.0, 140.0, 178.0) * (pet * 0.1 + drift * 0.02);
    // ระเบียงไม้ (เอ็นงาวะ) รอบลาน: แผ่นไม้ยาวขนานขอบ ขัดเงา · ขั้นหินด้านใน
    if (d > -34.0) {
      float s = along(l); float bi = floor(d / 6.5); float idb; float jt = joint(s + h11(bi) * 90.0, 96.0, bi, idb);
      float gr = vn(vec2(s * 0.03, d * 1.4) + bi * 7.0); vec3 wood = mix(C3(50.0, 32.0, 24.0), C3(104.0, 70.0, 48.0), sat(gr * 0.7 + h11(idb + bi) * 0.3));
      wood *= (1.0 - 0.5 * line(fract(d / 6.5) - 0.5, 0.05)) * (1.0 - 0.5 * (1.0 - smoothstep(0.3, 1.2, jt))); wood += C3(60.0, 70.0, 100.0) * 0.12 * smoothstep(0.5, 0.9, gr);
      float step0 = smoothstep(-34.0, -33.0, d) * (1.0 - smoothstep(-29.0, -28.0, d)); vec3 grn = mix(C3(70.0, 72.0, 82.0), C3(118.0, 120.0, 130.0), n3);
      float ew = smoothstep(-28.5, -27.5, d); a = mix(a, grn, step0); h = mix(h, 10.0, step0); a = mix(a, wood, ew); h = mix(h, 20.0 - line(fract(d / 6.5) - 0.5, 0.05) * 0.6, ew);
    }
    // แสงโคมหินส่องพื้น
    float lz = lantern(l).x; float glow = exp(-lz * lz / 5200.0); a = mix(a, a * C3(255.0, 196.0, 130.0) * 1.35, glow * 0.6); e += C3(255.0, 150.0, 70.0) * glow * 0.3;
    if (zk > -0.5) {
      float in_ = 1.0 - smoothstep(-1.0, 0.4, zd); vec3 st; float hz;
      if (zk < 0.5) {
        // สปิริต: เสื่อทาทามิ ขอบธรณีไม้ลงรัก มุมเหล็กทอง
        float fr = 10.0;
        if (zd > -fr) {
          vec2 ed = zh - abs(zp); float alongE = ed.x < ed.y ? zp.y : zp.x; float gr = vn(vec2(alongE * 0.05, zd * 0.7));
          st = mix(C3(34.0, 20.0, 14.0), C3(80.0, 46.0, 28.0), gr) * (0.75 + 0.35 * smoothstep(-fr, -fr + 3.0, zd) * (1.0 - smoothstep(-3.0, 0.0, zd)));
          float cor = step(ed.x, 22.0) * step(ed.y, 22.0); st = mix(st, agold(0.5 + 0.4 * n3), cor * (0.85 - 0.4 * line(ed.x - ed.y, 1.2)));
          hz = 7.4 - smoothstep(-2.0, 0.0, zd) * 1.2;
        } else {
          vec4 t = tatami(zp, zh - fr); bool vert = t.w > 99.0; float mid = h11(mod(t.w, 100.0) * 3.1 + 7.0);
          float wv = 0.5 + 0.5 * sin(t.y * 1.85); float me = vn(vec2(t.y * 0.5, (vert ? zp.x : zp.y) * 0.08) + mid * 9.0);
          st = mix(C3(120.0, 112.0, 62.0), C3(178.0, 164.0, 96.0), sat(mid * 0.45 + me * 0.35 + n2 * 0.25)) * (0.82 + 0.18 * wv) * (vert ? 0.84 : 1.0);
          st += C3(90.0, 110.0, 160.0) * 0.06 * wv;   // แสงจันทร์บนเส้นใยต้นกก
          float heri = 1.0 - smoothstep(8.0, 9.0, t.z); vec2 hp = vec2(t.y, t.z); float dia = line(fract((hp.x + hp.y * 1.6) / 9.0) - 0.5, 0.12) * line(fract((hp.x - hp.y * 1.6) / 9.0) - 0.5, 0.12);
          vec3 cloth = mix(C3(14.0, 16.0, 34.0), C3(30.0, 34.0, 66.0), n3); cloth = mix(cloth, agold(0.65), step(2.0, t.z) * step(t.z, 7.0) * dia * 0.8); cloth *= 1.0 - 0.5 * line(t.z - 8.4, 0.8);
          st = mix(st, cloth, heri); float seam = 1.0 - smoothstep(0.0, 1.4, t.x); st *= 1.0 - 0.55 * seam;
          hz = 6.6 + wv * 0.25 - seam * 0.9 + heri * 0.3;
        }
      } else if (zk < 1.5) {
        // เน็กซัส: สวนหินทรายคราด (คาเรซันซุย) ขอบหินตัดแท่ง · เกาะมอสแบนสองเกาะ คราดวงรอบเกาะ
        float fr = 8.0;
        if (zd > -fr) {
          vec2 ed = zh - abs(zp); float per = ed.x < ed.y ? zp.y : zp.x; float idk; float jt = joint(per + 400.0, 34.0, 4.0, idk);
          st = mix(C3(64.0, 68.0, 82.0), C3(132.0, 136.0, 150.0), sat(h11(idk) * 0.6 + n3 * 0.4)) * (0.55 + 0.45 * smoothstep(0.3, 1.6, jt)); st *= 1.0 - 0.4 * CK.x;
          hz = 7.6 - (1.0 - smoothstep(0.3, 1.6, jt)) * 1.4 - smoothstep(-2.0, 0.0, zd) * 1.0;
        } else {
          vec2 c1 = vec2(-zh.x * 0.56, -zh.y * 0.1), c2 = vec2(zh.x * 0.48, zh.y * 0.2); float r1 = zh.y * 0.36, r2 = zh.y * 0.27;
          float wob = (vn(zp * 0.07) - 0.5) * 9.0; float d1 = length((zp - c1) * vec2(0.78, 1.0)) - r1 + wob, d2 = length((zp - c2) * vec2(0.82, 1.0)) - r2 + wob; float di = min(d1, d2);
          float ring = sin(di * 1.0472); float strt = sin(zp.y * 1.0472 + 0.6); float rk = di < 26.0 ? ring : strt;
          float g = 0.5 + 0.5 * rk; st = mix(C3(128.0, 134.0, 152.0), C3(188.0, 194.0, 210.0), sat(n3 * 0.5 + 0.35)) * (0.74 + 0.26 * g); hz = 6.0 + g * 0.8;
          if (di < 0.0) {
            float isl = 1.0 - smoothstep(-1.0, 0.0, di); vec3 mc = mix(C3(24.0, 48.0, 36.0), C3(62.0, 96.0, 58.0), sat(n2 * 0.6 + vn(zp * 0.3) * 0.4));
            vec2 sc = d1 < d2 ? zp - c1 : zp - c2; float sr2 = (d1 < d2 ? r1 : r2) * 0.42; float sd3 = length(sc * vec2(0.85, 1.0)) - sr2 + (vn(zp * 0.12) - 0.5) * 6.0;
            vec3 rc = mix(C3(70.0, 72.0, 84.0), C3(136.0, 138.0, 150.0), vn(zp * 0.25)) * (0.7 + 0.35 * smoothstep(0.0, 8.0, -sd3)); float rock = 1.0 - smoothstep(-0.5, 0.5, sd3);
            st = mix(st, mix(mc, rc, rock), isl); hz = mix(hz, 6.8 + rock * 0.8, isl);
          }
        }
      } else if (zk < 2.5) {
        // นอกมือ: เบาะซาบุตงผ้าม่วงบนพื้นไม้ ปลายมุมพู่ทอง
        vec2 cb = zh - 9.0; float cd = sdR(zp, cb, 16.0);
        st = mix(C3(40.0, 26.0, 20.0), C3(76.0, 50.0, 34.0), vn(vec2(zp.x * 0.04, zp.y * 0.9))) * (1.0 - 0.45 * line(fract(zp.y / 12.0) - 0.5, 0.06)); hz = 5.8;
        if (cd < 0.0) {
          float k = sat(-cd / 26.0); float lit = sat(0.6 + dot(normalize(zp + 1e-3), vec2(-0.55, -0.83)) * 0.35 * (1.0 - k)); float wv = vn(zp * vec2(0.9, 0.2));
          st = mix(C3(46.0, 22.0, 62.0), C3(116.0, 70.0, 140.0), lit * (0.75 + 0.25 * k)) * (0.9 + 0.1 * wv); st *= 1.0 - 0.45 * line(cd + 3.0, 1.2);
          float tuft = (1.0 - smoothstep(1.5, 2.5, length(zp))) + line(length(zp) - 5.0, 0.8) * 0.6; st = mix(st, agold(0.7), sat(tuft));
          hz = 6.2 + k * 1.4 - line(cd + 3.0, 1.2) * 0.3;
        }
        float tas = length(abs(zp) - cb + 3.0) - 4.0; float tz = 1.0 - smoothstep(-0.5, 0.5, tas); st = mix(st, agold(0.55 + 0.4 * vn(zp * 0.8)), tz); hz = mix(hz, 7.4, tz);
      } else if (zk < 3.5) {
        // เพลง: หน้ากลองไทโกะ หนังวัว หมุดทองรอบขอบ ตรามิตสึโดโมเอะดำ
        float R = min(zh.x, zh.y); float r = length(zp); float ang = atan(zp.y, zp.x);
        vec3 hide = mix(C3(168.0, 140.0, 104.0), C3(222.0, 200.0, 160.0), sat(vn(zp * 0.06) * 0.5 + n3 * 0.4)) * (1.0 - 0.35 * smoothstep(R * 0.55, R - 10.0, r));
        st = hide; float tm = tomoe(zp, R * 0.52); st = mix(st, C3(22.0, 18.0, 18.0), 1.0 - smoothstep(-0.6, 0.6, tm)); hz = 6.8;
        float rim = smoothstep(R - 10.0, R - 9.0, r); vec3 body = mix(C3(70.0, 30.0, 20.0), C3(136.0, 64.0, 36.0), vn(vec2(ang * 30.0, r * 0.3))); st = mix(st, body, rim); hz = mix(hz, 7.6, rim);
        float tk = (1.0 - smoothstep(1.4, 2.4, length(vec2((fract(ang / 0.2094) - 0.5) * 0.2094 * (R - 13.0), r - (R - 13.0))))); st = mix(st, agold(0.8), tk); hz += tk * 0.6;
      } else {
        // ช่องข้าง: พื้นไม้ฮิโนกิใต้ซุ้มโทริอิ กรอบลงรักแดงชาด
        float fr = 4.0; vec3 wood = mix(C3(116.0, 90.0, 62.0), C3(170.0, 138.0, 96.0), sat(vn(vec2(zp.x * 0.04, zp.y * 0.7)) * 0.7 + h11(floor(zp.y / 14.0)) * 0.3)) * 0.8;
        wood *= 1.0 - 0.5 * line(fract(zp.y / 14.0) - 0.5, 0.05); st = mix(wood, crimson(0.45 + 0.3 * n3), smoothstep(-fr - 0.5, -fr + 0.5, zd)); st *= 1.0 - 0.4 * CK.x;
        hz = 5.6 + smoothstep(-fr - 0.5, -fr + 0.5, zd) * 1.2;
      }
      a = mix(a, st, in_); h = mix(h, hz + 10.0, in_); a *= mix(1.0, 0.6, (1.0 - in_) * smoothstep(12.0, 0.0, zd));   // แท่นสูง 16 (= arenaRef) · เงาอับที่ตีนแท่น
    }
    // คานโทริอิ: ดำลงรัก ขอบล่างแดงชาด ปลายหุ้มทอง
    if (tb < 0.6 && zd > 0.5) {
      float u = tq.x / tL; float yy = tq.y + u * u * 3.5; float k = 1.0 - smoothstep(-0.6, 0.6, tb);
      vec3 bc = mix(C3(16.0, 14.0, 16.0), C3(64.0, 60.0, 66.0), sat(0.5 - yy * 0.18)); bc = mix(bc, crimson(0.6), smoothstep(0.4, 1.2, yy)); bc = mix(bc, agold(0.8), step(tL - 4.0, abs(tq.x)));
      a = mix(a, bc, k); h = mix(h, 32.0 + (1.0 - abs(u)) * 2.0 - yy * 0.5, k); e *= 1.0 - k;
    }
  } else {
    // หมู่หลังคาวัดล้อมลาน: ผนังโชจิเรืองแสงไฟจากด้านใน → หลังคากระเบื้องโค้งดำ สันหลังคาขาว
    float s = along(l);
    if (d < 9.0) {
      float pil = step(abs((fract(s / 92.0) - 0.5) * 92.0), 3.5); float kg = max(line(fract(s / 11.0) - 0.5, 0.1), line(d - 4.5, 1.0)); float fd = max(line(d - 0.5, 1.2), line(d - 8.5, 1.2));
      vec3 paper = mix(C3(236.0, 214.0, 170.0), C3(255.0, 236.0, 196.0), n2); vec3 wd = C3(46.0, 30.0, 22.0);
      a = mix(paper, wd, sat(max(kg, fd) + pil)); h = 30.0 + pil * 6.0; e = C3(255.0, 176.0, 96.0) * (1.0 - sat(max(kg, fd) + pil)) * 0.7;
    } else if (d < 86.0) {
      float rd = (d - 9.0) / 77.0; float rh = 1.0 - abs(rd - 0.5) * 2.0; float face = step(0.5, rd);
      float tile = 0.5 + 0.5 * cos(fract(s / 10.0) * 6.2831853); float row = fract((d - 9.0) / 11.0); float lip = 1.0 - smoothstep(0.0, 0.18, row);
      vec3 rf = mix(C3(26.0, 30.0, 40.0), C3(86.0, 94.0, 116.0), sat(tile * 0.65 + n3 * 0.25)) * (0.62 + 0.38 * smoothstep(0.0, 0.5, row)) * mix(1.0, 0.72, face);
      rf = mix(rf, C3(22.0, 24.0, 30.0), lip * 0.6); rf *= 1.0 - 0.3 * CK.x;
      float rdg = 1.0 - smoothstep(4.0, 5.0, abs(d - 47.5)); vec3 rc = mix(C3(30.0, 32.0, 38.0), C3(196.0, 200.0, 210.0), line(abs(d - 47.5) - 2.2, 0.9)); rf = mix(rf, rc, rdg);
      vec2 ab = abs(l) - uHalf; float hip = line(ab.x - ab.y, 5.0) * step(0.0, min(ab.x, ab.y)); rf = mix(rf, C3(36.0, 38.0, 46.0), hip * 0.85);
      float eave = 1.0 - smoothstep(0.0, 3.0, d - 9.0); rf = mix(rf, C3(14.0, 14.0, 18.0), eave * 0.6);
      rf = mix(rf, petc * 0.75, pet * 0.55); a = rf; h = RIM + 12.0 + rh * 16.0 + tile * 0.8 + rdg * 2.5 + hip * 2.0; e = C3(255.0, 170.0, 90.0) * eave * 0.12;
    } else {
      // สวนซากุระยามค่ำ: กรวดคราด สระสะท้อนจันทร์ ค่ายไหม้ไกล ๆ
      float rk = fbm(l * 0.012 + 4.0); float wave = sin((d + (rk - 0.5) * 40.0) * 0.55) * 0.5 + 0.5;
      a = mix(C3(56.0, 62.0, 84.0), C3(110.0, 116.0, 140.0), sat(wave * 0.5 + n2 * 0.5)) * (0.82 + 0.25 * n3); h = 52.0 + wave * 3.0 + n3 * 0.6;   // ลานสวนยกสูงเสมอสันหลังคา (สัน ~54 · เจ้าของโปรเจกต์ 2026-12-22)
      a *= 1.0 - 0.35 * smoothstep(100.0, 86.0, d);
      vec3 pd = pond(l); if (pd.x < 8.0) {
        float inn = 1.0 - smoothstep(-1.0, 1.0, pd.x); float rip = sin(pd.z * 0.9 + fbm(pd.yz * 0.05) * 6.0);
        vec3 water = mix(C3(6.0, 10.0, 26.0), C3(20.0, 30.0, 62.0), smoothstep(0.3, 0.8, fbm(pd.yz * 0.02 + 5.0)));
        vec2 mq = pd.yz - vec2(4.0, -16.0); float mr = length(mq * vec2(1.0, 0.85)); float moon = (1.0 - smoothstep(22.0, 25.0, mr)) * (0.75 + 0.25 * step(0.0, rip));
        float halo = exp(-mr * mr / 5200.0); float glint = smoothstep(0.85, 1.0, rip) * exp(-mr * mr / 16000.0);
        water = mix(water, C3(236.0, 236.0, 214.0), moon * 0.9) + C3(120.0, 140.0, 200.0) * (halo * 0.35 + glint * 0.5);
        float bank = line(pd.x + 2.0, 5.0) * smoothstep(0.3, 0.7, vn(l * 0.08)); vec3 stn = mix(C3(50.0, 54.0, 66.0), C3(110.0, 114.0, 128.0), vn(l * 0.1));
        a = mix(a, water, inn); a = mix(a, stn, bank); h = mix(h, 49.0, inn); h = max(h, 49.0 + bank * 8.0);
        e += (C3(255.0, 250.0, 220.0) * moon * 0.55 + C3(110.0, 130.0, 200.0) * (halo * 0.25 + glint * 0.35)) * inn;
      }
      float burn = smoothstep(0.6, 0.7, fbm(l * 0.005 + 70.0)) * smoothstep(150.0, 200.0, d) * step(0.0, pd.x - 20.0);
      if (burn > 0.0) { float fl = fbm(l * 0.06 + 3.0); float flame = smoothstep(0.45, 0.75, fl) * burn; a = mix(a, C3(20.0, 14.0, 12.0), burn * 0.8); a = mix(a, mix(C3(200.0, 50.0, 10.0), C3(255.0, 210.0, 100.0), smoothstep(0.6, 0.85, fl)), flame); h += flame * 4.0; e += mix(C3(255.0, 70.0, 10.0), C3(255.0, 200.0, 90.0), smoothstep(0.6, 0.85, fl)) * flame * 1.1 + C3(255.0, 90.0, 20.0) * burn * 0.18; }
      vec2 eg = floor(l / 13.0); vec2 er = h22(eg + 77.0); float ember = step(0.94, er.x) * (1.0 - smoothstep(0.4, 1.4, length(l - (eg + 0.2 + er * 0.6) * 13.0))) * smoothstep(120.0, 170.0, d);
      a = mix(a, C3(255.0, 170.0, 60.0), ember); e += C3(255.0, 140.0, 40.0) * ember * 1.2;
      a = mix(a, petc * 0.85, max(pet * 0.9, drift * 0.4)); e += C3(255.0, 150.0, 185.0) * pet * 0.05;
    }
    // ต้นซากุระ (มองจากบน): พุ่มดอกเป็นก้อนเมฆสีชมพูอ่อนต่อกันเป็นผืนรอบสวน ล้นทับชายคาด้านนอก · ช่อดอกเล็กซ้อนกันเป็นปุย · กิ่งดำโผล่ตามช่อง
    // แสงจันทร์สีฟ้าทำให้ชมพูกลายเป็นม่วง = ใส่แสงชมพูในตัวชดเชย
    { vec3 pd2 = pond(l);
      float cl = fbm(warp(l, 0.04, 8.0) * 0.032 + 11.0); float c2 = vn(warp(l, 0.1, 3.0) * 0.11 + 7.0); float fl = vn(l * 0.5 + 3.0);
      float cov = fbm(l * 0.0065 + 40.0) + smoothstep(92.0, 240.0, d) * 0.4 + (cl - 0.5) * 0.4 + (c2 - 0.5) * 0.12;
      float gate = smoothstep(90.0, 98.0, d) * smoothstep(6.0, 30.0, pd2.x); float rag = (fl - 0.5) * 0.14 + (vn(l * 0.22 + 9.0) - 0.5) * 0.08;
      float cv = smoothstep(0.49, 0.53, cov + rag) * gate;
      // พรมกลีบใต้ร่มไม้: ยิ่งใกล้พุ่มยิ่งชมพูหนา
      float near = smoothstep(0.34, 0.5, cov) * gate * (1.0 - cv); a = mix(a, petc * 0.88, near * (0.45 + 0.4 * vn(l * 0.35 + 4.0))); e += C3(255.0, 140.0, 178.0) * near * 0.05;
      if (cv > 0.0) {
        float depth = sat((cov - 0.51) / 0.25); float puff = sat((cl - 0.5) * 1.6 + 0.5); float mott = fbm(l * 0.018 + 60.0);
        vec3 c = mix(C3(206.0, 118.0, 150.0), C3(250.0, 190.0, 210.0), sat(puff * 0.6 + mott * 0.5)); c = mix(c, C3(255.0, 234.0, 242.0), smoothstep(0.62, 0.9, puff * 0.6 + c2 * 0.3 + fl * 0.15) * 0.8);
        c *= 0.8 + 0.2 * c2;
        // ช่อดอกเป็นกระจุกเล็ก ๆ: ด้านที่รับแสงจันทร์ขาวอมชมพู ด้านเงาชมพูเข้ม + จุดดอกละเอียด
        vec2 bl2 = rot(0.6) * warp(l, 0.08, 4.0); vec2 bg = floor(bl2 / 5.0); vec2 br2 = h22(bg + 13.0); vec2 bq = bl2 - (bg + 0.15 + 0.7 * br2) * 5.0; float bd2 = length(bq); float brr = 1.6 + 1.6 * h11(bg.x * 7.1 + bg.y * 3.3);
        float bloom = (1.0 - smoothstep(brr - 1.2, brr + 0.4, bd2)) * step(0.12, br2.x); float blit = sat(0.5 - dot(bq, vec2(0.6, 0.8)) * 0.3);
        c = mix(c * 0.8, mix(c * 1.08, C3(255.0, 240.0, 246.0), 0.35 * blit), bloom); c = mix(c, C3(255.0, 246.0, 250.0), step(0.8, vn(l * 1.3)) * 0.45);
        float bl = abs(vn(warp(l, 0.03, 18.0) * 0.035 + 5.0) - 0.5); float branch = (1.0 - smoothstep(0.01, 0.022, bl)) * (1.0 - smoothstep(0.25, 0.4, puff)) * smoothstep(0.15, 0.4, depth);
        c = mix(c, C3(54.0, 34.0, 34.0), branch * 0.9); c *= 1.0 - 0.25 * (1.0 - smoothstep(0.0, 0.15, depth));
        a = mix(a, c, cv); h = mix(h, 59.0 + depth * 5.0 + puff * 3.0 + bloom * 1.0 - branch * 1.5, sat((cov - 0.45) / 0.16) * gate);   // ความสูงไล่ช้ากว่าสี = ขอบพุ่มไม่เป็นขั้นแหลม (ไม่ยืดเป็นริ้วตอนฉาย)
        e = mix(e, C3(255.0, 140.0, 178.0) * (0.24 + 0.18 * puff) * (1.0 - branch), cv);
      }
    }
  }
  // เส้นกลาง = คานไม้ลงรักพาดทั้งกว้าง ทะลุหลังคาออกนอกสนาม (กลางคานสีชาดจากรางรวม uRail)
  { float r = abs(l.y); if (r < 10.0) { float k = 1.0 - smoothstep(9.0, 10.0, r); vec3 bc = mix(C3(22.0, 16.0, 16.0), C3(70.0, 54.0, 48.0), vn(vec2(l.x * 0.04, r * 0.5)));
      bc = mix(bc, agold(0.7), line(fract(l.x / 160.0) - 0.5, 0.02) * step(r, 8.0)); a = mix(a, bc, k); h = mix(h, max(h + 3.0, 26.0) - smoothstep(6.5, 10.0, r) * 2.5, k); e *= 1.0 - k; } }
  // หอมุม (โชโร) 4 มุมบนหมู่หลังคา: หลังคาปิรามิดสองชั้น ขอบปูนขาว ยอดทอง
  { vec2 tq = abs(l) - (uHalf + vec2(78.0, 70.0)); float m = max(abs(tq.x), abs(tq.y));
    // แสงโคมใต้ชายคาหอ (มุม = แหล่งแสงตามมาตรฐาน)
    float tg = exp(-pow(max(m - 50.0, 0.0), 2.0) / 120.0) * step(50.0, m) * step(m, 66.0); e += C3(255.0, 170.0, 90.0) * tg * 0.35; a = mix(a, a * C3(255.0, 200.0, 140.0) * 1.3, tg * 0.6);
    if (m < 50.0) { float tier = step(m, 28.0); float t = tier > 0.5 ? (28.0 - m) / 28.0 : (50.0 - m) / 22.0; bool sx = abs(tq.x) > abs(tq.y); float side = sx ? tq.y : tq.x;
      float tile = 0.5 + 0.5 * cos(fract(side / 7.0) * 6.2831853); vec3 rc = mix(C3(40.0, 46.0, 60.0), C3(120.0, 128.0, 150.0), tile * 0.6 + n3 * 0.25) * (sx ? 0.72 : 1.05);
      rc *= 0.75 + 0.25 * smoothstep(0.0, 0.25, fract(t * (tier > 0.5 ? 4.0 : 3.0)));
      rc = mix(rc, C3(150.0, 40.0, 34.0), line(m - 48.5, 2.6) + line(m - 27.0, 2.2)); rc = mix(rc, C3(226.0, 226.0, 232.0), line(abs(tq.x) - abs(tq.y), 2.4));
      float fin = 1.0 - smoothstep(4.0, 5.5, m); rc = mix(rc, agold(0.9), fin); rc = mix(rc, agold(0.7), line(m - 9.0, 1.2));
      a = rc; h = (tier > 0.5 ? 58.0 + t * 8.0 : 46.0 + t * 9.0) + fin * 3.0; e = vec3(0.0); } }
  // ลานสวนสูงชิดขอบภาพพื้นที่วาดไว้ = ฉายแล้วเลยขอบภาพ → ยืดเป็นริ้ว: ลดระดับลงเฉพาะริมภาพ
  if (!I) { vec2 eu = min(vUv, 1.0 - vUv) * uSpan / uS; float eb = min(eu.x, eu.y); h = mix(min(h, 22.0), h, smoothstep(6.0, 60.0, eb)); }
  // โคมหิน: หมวกหินแปดเหลี่ยม ยอดหยดน้ำ · แสงไฟลอดรอบหมวก
  { vec3 lt = lantern(l); if (lt.x < 18.0) { vec2 q = lt.yz; float cd = sdOct(q, 9.0); float ang = atan(q.y, q.x);
      float halo = exp(-max(cd, 0.0) * max(cd, 0.0) / 14.0) * step(0.0, cd); e += C3(255.0, 190.0, 100.0) * halo * 0.9; a = mix(a, C3(255.0, 210.0, 140.0), halo * 0.5);
      if (cd < 0.0) { float rib = line(fract(ang / 0.7854 + 0.5) - 0.5, 0.06); float hj = 1.0 - smoothstep(2.4, 3.2, length(q));
        a = mix(C3(64.0, 66.0, 74.0), C3(126.0, 128.0, 136.0), sat(vn(q * 0.6) * 0.6 + 0.3 - cd * 0.04)) * (1.0 - 0.35 * rib); a = mix(a, C3(150.0, 152.0, 160.0), hj); h = 30.0 - cd * 0.7 + hj * 3.0; e = vec3(0.0); } } }
}`,
  // ---------------------------------------------------------------- 11 ดินแดนมังกร (ภูเขาไฟรังมังกร: บะซอลต์ดำ ลาวาเรือง ทะเลลาวา กระดูกมังกร · ลายมังกรกางปีกเส้นลาวาบนแท่น)
  11: /* glsl */ `
// ขอบปล่องภูเขาไฟรูปทรงอิสระ (เจ้าของโปรเจกต์ 2026-12-22: แต่ละธีมมีรูปทรงขอบของตัวเอง): ก้อนรูปทรงไม่สม่ำเสมอ (noise ความถี่ต่ำ ±40) รวมกับกรอบที่ครอบช่องทั้งหมด (ช่องอยู่ในลานเสมอ)
float pit(vec2 l) {
  float core = sdR(l, uHalf + vec2(24.0, 18.0), 30.0);
  float blob = sdR(l, uHalf + vec2(96.0, 74.0), 160.0) + (fbm(l * 0.006 + 5.0) - 0.5) * 96.0 + (fbm(l * 0.03 + 9.0) - 0.5) * 16.0;
  return min(core, blob);
}
vec3 dgold(float n) { return mix(C3(130.0, 84.0, 24.0), C3(250.0, 204.0, 92.0), n); }
vec3 crim(float n) { return mix(C3(66.0, 12.0, 14.0), C3(178.0, 44.0, 32.0), n); }
const vec3 IVORY = vec3(0.86, 0.81, 0.69);
vec3 lava(float n) { return mix(C3(170.0, 26.0, 4.0), C3(255.0, 206.0, 90.0), sat(n)); }
// ทะเลลาวารอบภูเขาไฟ (เจ้าของโปรเจกต์ส่งภาพอ้างอิง 2026-12-22): ก้อนหินใหญ่ทรงหนาเป็นเกาะ ๆ · ร่องกว้างระหว่างก้อน = ลาวาสว่าง (กลางเหลือง ขอบส้มแดง)
// ขอบหินที่ติดลาวาไหม้แดงเรือง · ผิวหินมีรอยแตกย่อย · em = แสงในตัว
vec3 lavaSea(vec2 l, out float hv, out vec3 em) {
  vec2 wq = warp(l, 0.006, 70.0); wq = warp(wq, 0.03, 10.0);
  vec4 iv = voro(wq / 150.0); float ed = iv.x * 150.0 + (fbm(l * 0.03 + 7.0) - 0.5) * 34.0;   // ระยะถึงขอบเกาะหิน (px) ขอบขรุขระ
  float W = 8.0 + 30.0 * smoothstep(0.35, 0.75, vn(l * 0.006 + 3.0));                         // ครึ่งความกว้างร่องลาวา (บางช่วงเป็นแอ่งกว้าง)
  float rockM = smoothstep(W - 1.0, W + 1.5, ed);
  float t = sat(1.0 - ed / W);                                              // 1 = กลางร่องลาวา
  vec3 molten = lava(0.2 + 0.75 * t * t + 0.15 * (fbm(wq * 0.05 + 2.0) - 0.5));
  // ผิวหิน: ทรงโดม สูงขึ้นเข้าหากลาง · รอยแตกย่อย · ด้านบนหมุนแสงตาม normal จำลอง
  vec4 sv = voro(warp(l, 0.05, 4.0) / 20.0); float crk = 1.0 - smoothstep(0.02, 0.07, sv.x);
  float dome = smoothstep(W, W + 70.0, ed); float bump = fbm(l * 0.06 + iv.z * 9.0);
  vec2 gd = vec2(fbm(l * 0.06 + vec2(0.4, 0.0) + iv.z * 9.0) - bump, fbm(l * 0.06 + vec2(0.0, 0.4) + iv.z * 9.0) - bump);
  float lit = sat(0.55 + dot(gd, vec2(-1.0, -1.2)) * 6.0) * (0.55 + 0.45 * dome);
  vec3 rock = mix(C3(14.0, 12.0, 12.0), C3(76.0, 64.0, 60.0), sat(lit * 0.85 + iv.w * 0.15)) * (1.0 - 0.6 * crk);
  float scorch = 1.0 - smoothstep(W, W + 20.0, ed); rock = mix(rock, C3(110.0, 30.0, 12.0), scorch * 0.55);
  vec3 c = mix(molten, rock, rockM); hv = mix(0.0, 6.0 + dome * (18.0 + 12.0 * iv.w) + bump * 6.0 - crk * 1.5, rockM);
  float skin = smoothstep(0.62, 0.72, fbm(wq * 0.04 + 9.0)) * (1.0 - rockM) * (1.0 - t * 0.7); c = mix(c, C3(60.0, 20.0, 10.0), skin * 0.6);
  float crackLava = crk * step(0.82, sv.w) * rockM; c = mix(c, lava(0.4), crackLava * 0.7);
  em = molten * (0.55 + 0.5 * t) * (1.0 - rockM) * (1.0 - skin * 0.7) + C3(255.0, 70.0, 10.0) * scorch * rockM * 0.35 + lava(0.4) * crackLava * 0.4;
  return c;
}
float dseg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float t = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * t); }
// นอกสนาม: กองสมบัติในถ้ำ (เหรียญทอง อัญมณี) บนพื้นหินมืด
vec3 hoard(vec2 l, out float hv, out vec3 em) {
  float n = fbm(l * 0.012 + 3.0), m = fbm(l * 0.05 + 7.0);
  float pile = smoothstep(0.38, 0.72, n);
  vec4 cn = voro(l / 5.0); vec2 lc = l / 5.0 - gVc; float rad = 0.36 + 0.12 * cn.z; float cr = length(lc);
  float coin = 1.0 - smoothstep(rad - 0.04, rad, cr); float rim = smoothstep(rad - 0.16, rad - 0.07, cr) * coin; float emb = line((cr - rad * 0.45) * 30.0, 2.0) * coin;
  vec2 dir = vec2(cos(cn.w * 6.2832), sin(cn.w * 6.2832)); float sheen = 0.5 + 0.5 * dot(lc / max(rad, 0.01), dir);
  vec3 rock = mix(C3(24.0, 20.0, 22.0), C3(62.0, 54.0, 52.0), m);
  vec3 g = mix(C3(70.0, 42.0, 12.0), dgold(0.25 + 0.6 * sheen + 0.15 * cn.z) * (0.85 + 0.35 * rim) * (1.0 - 0.25 * emb), coin);
  vec3 c = mix(rock, g, pile); hv = 2.0 + pile * (8.0 + 7.0 * n) + coin * pile * (0.6 + rim * 0.5 + (sheen - 0.5) * 0.8);
  float gem = step(0.965, cn.w) * coin * pile;
  vec3 gc = cn.z < 0.33 ? C3(225.0, 30.0, 40.0) : (cn.z < 0.66 ? C3(40.0, 110.0, 235.0) : C3(40.0, 200.0, 110.0));
  c = mix(c, gc, gem); hv += gem * 1.5; em = gc * gem * 0.3 + C3(255.0, 170.0, 60.0) * pile * 0.03;
  return c;
}
// รูปปั้นหัวมังกรตามมุม: x = ระยะถึงขอบ · yz = พิกัดจากกลาง
vec3 statue(vec2 l, float R) {
  vec2 a = vec2(abs(l.x), l.y);
  vec2 p1 = a - (uHalf + vec2(20.0, 16.0)), p2 = a - vec2(uHalf.x + 58.0, -uHalf.y * 0.2);
  float d1 = length(p1) - R, d2 = length(p2) - R * 0.7;
  return d1 < d2 ? vec3(d1, p1) : vec3(d2, p2);
}
void surf(vec2 l, out float h, out vec3 a, out vec3 e) {
  e = vec3(0.0);
  float d = pit(l); bool I = d < 0.0;
  float zd = 1e4; float zk = -1.0; vec2 zp = vec2(0.0), zh = vec2(1.0);
  if (I) {
    vec2 p = l - uZone[0].xy; vec2 b = uZone[0].zw; float q;
    if (b.x > 1.0) { q = sdR(p, b, min(b.y, 60.0)) + (vn(p * 0.08) - 0.5) * 3.0; if (q < zd) { zd = q; zk = 0.0; zp = p; zh = b; } }
    p = l - uZone[1].xy; b = uZone[1].zw; if (b.x > 1.0) { q = sdR(p, b, 22.0); if (q < zd) { zd = q; zk = 1.0; zp = p; zh = b; } }
    p = l - uZone[2].xy; b = uZone[2].zw; if (b.x > 1.0) { q = sdOct(p * vec2(min(b.x, b.y) / b.x, min(b.x, b.y) / b.y), min(b.x, b.y)); q = max(q, sdB(p, b)); if (q < zd) { zd = q; zk = 2.0; zp = p; zh = b; } }
    p = l - uZone[3].xy; b = uZone[3].zw; if (b.x > 1.0) { q = length(p) - min(b.x, b.y); if (q < zd) { zd = q; zk = 3.0; zp = p; zh = b; } }
    for (int i = 0; i < 6; i++) { vec4 s = uSlots[i]; if (s.z < 1.0) continue; q = sdR(l - s.xy, s.zw + 5.0, 14.0); if (q < zd) { zd = q; zk = 4.0; zp = l - s.xy; zh = s.zw; } }
  }
  vec3 CK = crack3(l, I ? vec4(zk * 130.0 + 20.0, 80.0, 1.2, 0.22) : vec4(0.0, 34.0, 2.0, 0.5), vec4(0.0), vec4(0.0));
  float n1 = fbm(l * 0.008 + 3.0), n2 = fbm(l * 0.045), n3 = fbm(l * 0.24);
  const float LIFT = 22.0;
  if (I) {
    // พื้นหินบะซอลต์ปูแผ่นใหญ่ แทรกหินแดง · รอยกรงเล็บสามเส้น · รอยไหม้จากไฟมังกร
    vec4 fv = voro(warp(l, 0.02, 10.0) / 46.0); float jt = smoothstep(0.015, 0.06, fv.x);
    vec3 stone = mix(C3(30.0, 26.0, 28.0), C3(78.0, 70.0, 70.0), sat(n2 * 0.5 + fv.z * 0.5)) * (0.85 + 0.25 * n3);
    stone = mix(stone, C3(90.0, 36.0, 26.0) * (0.8 + 0.3 * n3), step(0.86, fv.w) * 0.5);
    float lv = smoothstep(0.58, 0.7, fbm(l * 0.012 + 33.0)) * (1.0 - smoothstep(0.01, 0.035, fv.x));
    a = mix(stone * (0.45 + 0.55 * jt), lava(0.4 + 0.5 * n3), lv); e += lava(0.5 + 0.4 * n3) * lv * 0.5; h = LIFT + 1.0 + jt * 1.4 + n3 * 0.5 - CK.x * 1.4; a *= 1.0 - 0.4 * CK.x;
    vec4 cv = voro(l / 150.0);
    if (cv.w > 0.5) { vec2 cp = rot(cv.z * 6.2832) * (l - gVc * 150.0); float cl = 0.0;
      for (int i = -1; i <= 1; i++) cl = max(cl, line(cp.y - float(i) * 9.0 - cp.x * 0.08, 2.6) * (1.0 - smoothstep(26.0, 40.0, abs(cp.x))));
      a *= 1.0 - 0.6 * cl; h -= cl * 2.0; }
    float sc = smoothstep(0.62, 0.8, fbm(l * 0.01 + 17.0)); a = mix(a, C3(14.0, 10.0, 10.0), sc * 0.55);
    // แสงลาวาสะท้อนขึ้นพื้นใกล้ขอบลาน
    float rimHeat = smoothstep(-60.0, 0.0, d); a = mix(a, a * C3(255.0, 150.0, 100.0) * 1.3, rimHeat * 0.35); e += C3(255.0, 80.0, 20.0) * rimHeat * 0.06;
    if (zk > -0.5) {
      float in_ = 1.0 - smoothstep(-1.0, 0.4, zd); float gd = 0.0, dk = 0.0, up = 0.0; float base = 6.0; e *= 1.0 - in_;
      vec3 st = mix(C3(30.0, 26.0, 30.0), C3(70.0, 62.0, 62.0), sat(n2 * 0.6 + 0.2)) * (0.85 + 0.25 * n3);
      if (zk < 0.5) {
        // แท่นสปิริต: ลายมังกรตะวันตกกางปีก "สลักฝังทอง" ลงพื้นแท่นหิน (เจ้าของโปรเจกต์: มังกรตัวนูนนอนบนช่องสปิริตดูแปลก)
        // = ใช้รูปทรงเดิมคำนวณ sil (เนื้อลาย = หินเข้มอมแดง เว้าลงเล็กน้อย) + inl (เส้นขอบ/กระดูก/เขา/เล็บ = ฝังทอง) · ตาเท่านั้นที่เรืองจาง ๆ
        base = 8.0; up = 1.0 - smoothstep(-13.0, -11.6, zd); gd = line(zd + 16.0, 2.0); dk = max(line(zd + 22.0, 1.2), line(zd + 6.0, 1.2));
        vec3 st0 = st; float up0 = up; float sil = 0.0, inl = 0.0, eyeG = 0.0, vein0 = 0.0;
        float Y = min(zh.y, 110.0); vec2 q = zp + vec2(0.0, Y * 0.04); float ax = abs(q.x); vec2 m = vec2(ax, q.y);
        float S = min(zh.x - 30.0, Y * 3.5);
        // ---- ปีก: พัดจากข้อมือ W ไปปลายนิ้ว ขอบหลังเว้าเป็นช่วง ๆ (เยื่อ) · กระดูกแขนโค้ง ไหล่ → ศอก → ข้อมือ
        vec2 Sh = vec2(26.0, Y * 0.22), E = vec2(0.16 * S, Y * 0.66), W = vec2(0.4 * S, Y * 0.74);
        vec2 P[6] = vec2[6](vec2(S, Y * 0.28), vec2(0.86 * S, -Y * 0.3), vec2(0.64 * S, -Y * 0.62), vec2(0.43 * S, -Y * 0.7), vec2(26.0, -Y * 0.26), Sh);
        vec2 wv = m - W; float wr = length(wv), wa = atan(wv.y, wv.x); float mem = 0.0, edgeT = 1.0;
        for (int i = 0; i < 5; i++) {
          vec2 A = P[i] - W, B = P[i + 1] - W; float aA = atan(A.y, A.x), aB = atan(B.y, B.x);
          if (wa <= aA && wa > aB) { float t = (aA - wa) / (aA - aB); float sc = i < 3 ? 0.26 : (i == 3 ? 0.16 : 0.0);
            float rE = mix(length(A), length(B), t) * (1.0 - sc * sin(t * 3.1416)) + (vn(m * 0.12) - 0.5) * 3.0 * sc * 4.0;
            mem = 1.0 - smoothstep(-0.8, 0.8, wr - rE); edgeT = sat(wr / max(rE, 1.0)); }
        }
        float hole = step(0.87, vn(m * 0.07 + 3.0)) * step(0.7, edgeT) * step(m.x, S * 0.95); mem *= 1.0 - hole;
        float bone = min(dseg(m, Sh, E), dseg(m, E, W)); float bw = 4.6;
        for (int i = 0; i < 4; i++) { vec2 T = P[i]; float tt = sat(dot(m - W, T - W) / dot(T - W, T - W)); float fb = dseg(m, W, T) - mix(3.4, 0.9, tt) + 3.4; bone = min(bone, fb); }
        float thumb = dseg(m, W, W + vec2(-6.0, 14.0)) - 1.6; float bon2 = 1.0 - smoothstep(bw - 1.0, bw, bone + 1.4);
        float vein = (1.0 - smoothstep(0.0, 1.4, abs(fract(wa * 9.0 + vn(m * 0.05) * 0.5) - 0.5) * 6.0)) * mem * 0.35;
        vec3 mc = mix(crim(0.5 + 0.25 * n2), C3(26.0, 8.0, 10.0), pow(edgeT, 1.6)) * (1.0 - vein);
        st = mix(st, mc, mem); up += mem * (1.2 + (1.0 - edgeT) * 1.2); sil = max(sil, mem); inl = max(inl, mem * (1.0 - mem) * 3.5); vein0 = vein;
        st = mix(st, mix(C3(70.0, 40.0, 32.0), C3(200.0, 150.0, 104.0), sat(1.0 - (bone + 1.4) / bw)), bon2); up += bon2 * 2.2; inl = max(inl, bon2);
        float tc = 1.0 - smoothstep(-0.5, 0.5, thumb); st = mix(st, IVORY, tc); up += tc * 2.0; inl = max(inl, tc);
        // ---- ลำตัว: อกกว้าง สะโพก คอหนา หัวทรงลิ่ม หางหนาโค้งมีหนาม ขาหน้าขาหลังกางเล็บ
        float chest = (length((q - vec2(0.0, Y * 0.12)) / vec2(33.0, Y * 0.36)) - 1.0) * 28.0;
        float hips = (length((q - vec2(0.0, -Y * 0.3)) / vec2(23.0, Y * 0.22)) - 1.0) * 20.0;
        vec2 hc = vec2(0.0, Y * 0.66); float neck = dseg(q, vec2(0.0, Y * 0.3), hc) - mix(16.0, 11.0, sat((q.y - Y * 0.3) / (Y * 0.36)));
        float hy = q.y - hc.y; float hw = mix(19.0, 6.0, sat((hy + 4.0) / 32.0)); float head = max(ax - hw, abs(hy - 11.0) - 17.0);
        float tt2 = sat((-q.y - Y * 0.38) / (Y * 0.36)); float tx = 26.0 * sin(tt2 * 3.0); float tail = abs(q.x - tx) - mix(15.0, 2.0, tt2); tail = max(tail, q.y + Y * 0.36); tail = max(tail, -q.y - Y * 0.74);
        float legs = min(dseg(m, vec2(22.0, Y * 0.2), vec2(42.0, Y * 0.42)), dseg(m, vec2(18.0, -Y * 0.3), vec2(38.0, -Y * 0.5))) - 7.0;
        float body = min(min(min(chest, hips), min(neck, head)), min(tail, legs)); float bon = 1.0 - smoothstep(-0.6, 0.6, body);
        // เกล็ด: เซลล์เล็ก ร่องลาวาเรืองจาง ๆ · แผ่นท้องกลางลำตัว
        vec4 sv = voro(q / 3.6); float seam = 1.0 - smoothstep(0.02, 0.09, sv.x); float scD = smoothstep(0.0, 0.35, sv.x); float rim2 = sat(-body / 9.0);
        vec3 bc = mix(C3(22.0, 10.0, 12.0), C3(104.0, 24.0, 20.0), sat(sv.z * 0.4 + rim2 * 0.45)) * (0.55 + 0.45 * scD) * (0.75 + 0.45 * rim2);
        float belly = (1.0 - smoothstep(5.0, 8.0, ax)) * step(min(chest, min(hips, neck)), 0.0); float plate = step(0.5, fract(q.y / 6.0));
        bc = mix(bc, mix(C3(150.0, 60.0, 20.0), C3(230.0, 130.0, 40.0), plate), belly * 0.85);
        bc = mix(bc, C3(200.0, 60.0, 20.0), seam * 0.22 * rim2 * (1.0 - belly));
        st = mix(st, bc, bon); up += bon * (2.0 + rim2 * 3.0); sil = max(sil, bon); inl = max(inl, line(body, 1.8)); float bodyIn = bon * (1.0 - belly);
        // หนามหลังเป็นสามเหลี่ยมตามแนวกลางตัว คอ หาง
        float spn = fract(q.y / 9.0); float spike = ax - (1.0 - spn) * 4.5; float onSp = step(spike, 0.0) * step(-0.5, min(min(chest, hips), min(neck, tail)) * -1.0) * step(q.y, hc.y - 8.0);
        st = mix(st, IVORY * (0.55 + 0.45 * (1.0 - spn)), onSp); up += onSp * 2.5; inl = max(inl, onSp);
        for (int i = -1; i <= 1; i += 2) { float fi = float(i);
          // เขายาวโค้งไปหลัง 2 ท่อน + เขาเล็กข้างแก้ม
          float horn = min(dseg(q, hc + vec2(fi * 10.0, 2.0), hc + vec2(fi * 23.0, -12.0)) - 4.2, dseg(q, hc + vec2(fi * 23.0, -12.0), hc + vec2(fi * 28.0, -36.0)) - 2.4);
          horn = min(horn, dseg(q, hc + vec2(fi * 12.0, 10.0), hc + vec2(fi * 19.0, 6.0)) - 1.6);
          float hon = 1.0 - smoothstep(-0.5, 0.5, horn); st = mix(st, IVORY * (0.75 + 0.25 * sat(-horn / 3.0)), hon); up += hon * 3.5; inl = max(inl, hon);
          // ตาเรียวเฉียงสีเหลืองเรือง
          vec2 ep = rot(fi * 0.5) * (q - hc - vec2(fi * 8.0, 9.0)); float eye = max(abs(ep.x) - 4.2, abs(ep.y) - 1.4); float eon = 1.0 - smoothstep(-0.4, 0.4, eye);
          st = mix(st, C3(255.0, 230.0, 90.0), eon); eyeG = max(eyeG, eon * 0.9 + (1.0 - smoothstep(0.0, 4.0, eye)) * 0.3);
          // เล็บ: ขาหน้า + ขาหลัง 3 นิ้ว
          for (int f2 = -1; f2 <= 1; f2++) { float ff = float(f2);
            float c1 = dseg(m, vec2(42.0, Y * 0.42), vec2(42.0 + ff * 6.0 + 3.0, Y * 0.42 + 11.0)) - 1.7; float c2 = dseg(m, vec2(38.0, -Y * 0.5), vec2(42.0 + ff * 6.0, -Y * 0.5 - 11.0)) - 1.7;
            float con = (1.0 - smoothstep(-0.5, 0.5, min(c1, c2))) * step(0.0, q.x * fi); st = mix(st, IVORY, con); up += con * 1.5; inl = max(inl, con); }
        }
        // ปากพ่นไฟเบา ๆ (แสงจากปลายจมูก)
        // หัวกะโหลกทับปลายหาง: ปลายหางเป็นใบมีดหนาม
        vec2 tp = q - vec2(26.0 * sin(3.0), -Y * 0.74); float blade = abs(tp.x) * 0.7 + abs(tp.y + 3.0) - 8.0; float bln = 1.0 - smoothstep(-0.5, 0.5, blade); st = mix(st, C3(60.0, 24.0, 22.0), bln); up += bln * 3.0; sil = max(sil, bln); inl = max(inl, line(blade, 1.6));
        // แปลงเป็นลายสลัก: เนื้อ = หินเข้มอมแดง (ปีกมีเส้นเลือดจาง ๆ · ตัวมีลายเกล็ดจาง ๆ) เว้าลง · เส้น = ทองฝัง นูนนิดเดียว
        vec3 cut = mix(st0 * 0.62, crim(0.22) * 0.75, 0.38) * (1.0 - vein0 * 0.6 * (1.0 - bodyIn)) * (1.0 - seam * 0.25 * bodyIn);
        st = mix(st0, cut * 0.7, sil); st = mix(st, lava(0.45 + 0.4 * n3), inl * 0.95); st = mix(st, C3(255.0, 230.0, 120.0), eyeG * 0.8);
        up = up0 - sil * 0.3 + inl * 0.2; e += lava(0.5 + 0.3 * n3) * inl * 0.55 + C3(255.0, 200.0, 80.0) * eyeG * 0.6;
      } else if (zk < 1.5) {
        // ลานเน็กซัส: ลายตราข้าวหลามตัดแดงสลับดำ หมุดทองตามมุม (แบบธงตระกูลอัศวิน)
        base = 6.5; up = (1.0 - smoothstep(-9.0, -7.8, zd)) * -0.4; gd = line(zd + 9.0, 1.8);
        vec2 dq = vec2(zp.x / 26.0 + zp.y / 18.0, zp.x / 26.0 - zp.y / 18.0); vec2 di = floor(dq), df = fract(dq); float inner = step(zd, -12.0);
        st = mix(st, mix(crim(0.22 + 0.3 * n2), C3(30.0, 26.0, 30.0) * (0.85 + 0.3 * n3), mod(di.x + di.y, 2.0)), inner * 0.9);
        float ed = min(min(df.x, 1.0 - df.x), min(df.y, 1.0 - df.y)); dk = max(dk, (1.0 - smoothstep(0.02, 0.06, ed)) * inner * 0.6);
        float stud = 1.0 - smoothstep(0.08, 0.12, length(abs(df - 0.5) - 0.5)); gd = max(gd, stud * inner); up += stud * inner * 1.2;
      } else if (zk < 2.5) {
        // นอกมือ: พื้นเรียบ (วางการ์ด) · ลายสลักฝังทองรูปไข่มังกรบนรัง แบบเดียวกับลายบนแท่นสปิริต ไม่มีของนูน (เจ้าของโปรเจกต์: โซนวางการ์ดที่มีของวางอยู่ดูแปลก)
        up = 1.0 - smoothstep(-8.0, -6.8, zd); gd = line(zd + 10.0, 1.8); float R = min(zh.x, zh.y); float inner = step(zd, -13.0);
        vec2 eq = (zp - vec2(0.0, R * 0.08)) / vec2(R * 0.3, R * 0.4); float el = length(eq); float ein = 1.0 - smoothstep(0.98, 1.02, el);
        st = mix(st, mix(st * 0.62, crim(0.22) * 0.75, 0.4), ein * inner);
        float inl = line((el - 1.0) * R * 0.3, 1.8);
        vec4 ev = voro(zp / 9.0); inl = max(inl, (1.0 - smoothstep(0.02, 0.07, ev.x)) * smoothstep(0.55, 0.7, fbm(zp * 0.04 + 9.0)) * step(el, 0.9) * 0.9);
        vec2 np = zp - vec2(0.0, -R * 0.36); for (int i = 0; i < 3; i++) { float fi = float(i); inl = max(inl, line(np.y + fi * 6.0 - abs(np.x) * (0.18 + fi * 0.06) + R * 0.02, 1.6) * step(abs(np.x), R * (0.56 - fi * 0.06)) * step(0.97, el)); }
        st = mix(st, lava(0.45 + 0.4 * n3), inl * inner); up += inl * inner * 0.2 - ein * inner * 0.3; e += lava(0.5) * inl * inner * 0.45;
      } else if (zk < 3.5) {
        // เพลง: พื้นเรียบ (วางการ์ด) · ลายสลักฝังทองรูปเหรียญรัศมี ตรงกลางฝังหินแดงเรียบ
        up = 1.0 - smoothstep(-8.0, -6.8, zd); float r = length(zp), R = min(zh.x, zh.y), an = atan(zp.y, zp.x);
        gd = max(max(line(r - R * 0.72, 2.0), line(r - R * 0.62, 1.4)), line(zd + 6.0, 2.0));
        float ray = line((fract(an * 16.0 / 6.2831853) - 0.5) * r * 6.2831853 / 16.0, 1.6) * step(R * 0.36, r) * step(r, R * 0.58); gd = max(gd, ray * 0.9);
        float boss = 1.0 - smoothstep(-0.5, 0.5, r - R * 0.3); st = mix(st, mix(st * 0.62, crim(0.4) * 0.8, 0.6), boss); gd = max(gd, line(r - R * 0.3, 1.6)); up -= boss * 0.3;
      } else {
        base = 4.5; up = 1.0 - smoothstep(-5.5, -4.4, zd); gd = line(zd + 2.6, 1.4);
      }
      float worn = smoothstep(0.24, 0.42, fbm(l * 0.05 + 12.0)); gd *= mix(0.6, 1.0, worn); float ck = CK.x; float rimL = line(zd + 3.0, 2.4);
      st *= (1.0 - 0.45 * dk) * (1.0 - 0.45 * ck) * (0.82 + 0.18 * smoothstep(0.0, -4.0, zd)); st = mix(st, dgold(sat(n2 * 0.7 + n3 * 0.5)), gd * 0.92); st = mix(st, lava(0.6), rimL * 0.85); a = mix(a, st, in_); e += lava(0.55) * rimL * 0.5 * in_;
      h = mix(h, LIFT + base + up * 5.0 - dk * 1.5 + gd * 0.6 - ck * 2.0 - smoothstep(-2.5, 0.0, zd) * 1.4 + n3 * 0.3, in_); a *= mix(1.0, 0.7, (1.0 - in_) * smoothstep(9.0, 0.0, zd));
    }
  } else {
    // ปล่องภูเขาไฟ (เจ้าของโปรเจกต์ 2026-12-22: ขอบสนามแต่ละธีมไม่ซ้ำ · ในสนามต่ำกว่านอกสนาม): ลานอยู่ก้นปล่อง
    // ร่องลาวารอบฐาน (0–9) → ผนังปล่องเสาหินบะซอลต์หกเหลี่ยมไต่สูง (9–34) → สันขอบปล่องหยักขรุขระ (34–62 · สูงสุด) → ทุ่งหินลาวาบนที่สูง (ลาดลงเล็กน้อย ยังสูงกว่าลาน) มีธารลาวาไหลออก
    vec3 em; float hv; vec3 sea = lavaSea(l, hv, em);
    float ridge = fbm(l * 0.018 + 4.0); float pk = vn(l * 0.05 + 11.0);
    // ทุ่งหินลาวาบนที่สูง: ใช้ลายทะเลลาวาแต่ยกทั้งผืน (ร่องลาวา 40 · หิน 44–58)
    a = sea; e = em; h = 40.0 + hv * 0.5;
    // สันขอบปล่อง: ยอดหินหยักไม่เท่ากัน ผิวบะซอลต์ดำ ไหม้แดงที่ปลาย
    float rim = smoothstep(30.0, 38.0, d) * (1.0 - smoothstep(56.0 + ridge * 18.0, 70.0 + ridge * 18.0, d));
    if (rim > 0.0) { vec4 rv = voro(warp(l, 0.04, 8.0) / 16.0); float crag = smoothstep(0.02, 0.3, rv.x);
      vec3 rc = mix(C3(18.0, 15.0, 16.0), C3(84.0, 72.0, 70.0), sat(crag * 0.6 + n3 * 0.4)) * (0.6 + 0.4 * crag);
      rc = mix(rc, C3(120.0, 34.0, 14.0), smoothstep(0.7, 0.95, pk) * 0.5);
      a = mix(a, rc, rim); h = mix(h, 50.0 + ridge * 10.0 + pk * 8.0 + crag * 4.0, rim); e *= 1.0 - rim * 0.8; }
    // ผนังปล่อง: เสาหินบะซอลต์หกเหลี่ยม (columnar basalt) สูงขึ้นทีละเสาจากฐานถึงสัน · รอยต่อเสาร้อนแดง
    float wall = smoothstep(7.0, 10.0, d) * (1.0 - smoothstep(32.0, 38.0, d));
    if (wall > 0.0) { vec4 hv2 = voro(l / 9.0); float jt = 1.0 - smoothstep(0.02, 0.07, hv2.x); float k = sat((d - 9.0) / 25.0);
      vec3 bc = mix(C3(22.0, 20.0, 22.0), C3(70.0, 62.0, 62.0), sat(hv2.w * 0.6 + n3 * 0.3)) * (1.0 - 0.6 * jt); bc = mix(bc, lava(0.3), jt * step(0.6, hv2.z) * 0.6);
      float ch = LIFT + 6.0 + k * 26.0 + hv2.w * 5.0 - jt * 3.0;
      a = mix(a, bc, wall); h = mix(h, ch, wall); e = mix(e, lava(0.35) * jt * step(0.6, hv2.z) * 0.4, wall); }
    // ร่องลาวารอบฐานปล่อง: ลาวาไหลวน · ม่านลาวาตกจากสันเป็นช่วง ๆ
    float moat = 1.0 - smoothstep(8.0, 10.0, d); float fl = fbm(vec2(along(l) * 0.03, d * 0.2) + 3.0);
    a = mix(a, lava(0.35 + 0.5 * fl), moat); h = mix(h, LIFT - 2.0 + fl * 1.5, moat); e = mix(e, lava(0.45 + 0.4 * fl) * 0.85, moat);
    // สายลาวาไหลลงผนังปล่องเป็นบางช่วง (สายไหลคดเคี้ยว ไม่เป็นลายทาง)
    float fs2 = along(l) + (vn(vec2(d * 0.08, along(l) * 0.01)) - 0.5) * 10.0; float fall = step(0.7, vn(vec2(along(l) * 0.015, 7.0))) * smoothstep(8.0, 12.0, d) * (1.0 - smoothstep(28.0, 36.0, d)) * (1.0 - smoothstep(1.5, 3.5, abs(fract(fs2 / 23.0) - 0.5) * 23.0));
    a = mix(a, lava(0.55 + 0.3 * n3), fall * 0.85); e += lava(0.65) * fall * 0.55; h -= fall * 1.5;
    // โครงกระดูกมังกรนอนบนทุ่งหินข้างสนาม
    float bx = abs(l.x) - (uHalf.x + 150.0); float by = abs(l.y);
    if (by < uHalf.y * 0.8 && abs(bx) < 80.0 && d > 70.0) {
      float cx = bx - sin(l.y * 0.012 + sign(l.x)) * 10.0; float vy = l.y / 15.0; float vi = floor(vy), vf = fract(vy) - 0.5;
      float vert = length(vec2(cx / 8.5, vf * 15.0 / 6.0)) - 1.0; float vt = sat(-vert); float von = 1.0 - smoothstep(-0.08, 0.08, vert);
      float ry = l.y / 30.0; float ri = floor(ry); float fy = (fract(ry) - 0.5) * 30.0; float ax2 = abs(cx); float rl = 50.0 + 16.0 * h11(ri * 3.1 + sign(cx));
      float broken = step(0.8, h11(ri * 7.7 + sign(cx) * 2.0)) * step(rl * 0.55, ax2);
      float rd = abs(fy - ax2 * ax2 * 0.0055); float rw = mix(3.6, 1.2, sat(ax2 / rl)); float rt = sat(1.0 - rd / rw) * step(6.0, ax2) * (1.0 - smoothstep(rl - 4.0, rl, ax2)) * (1.0 - broken);
      float ron = step(0.001, rt); float cyl = sqrt(max(vt, rt));
      float bo = max(von, ron) * (1.0 - smoothstep(uHalf.y * 0.66, uHalf.y * 0.8, by));
      vec3 bc = IVORY * (0.5 + 0.55 * cyl) * (0.85 + 0.2 * n3); bc = mix(bc, C3(120.0, 100.0, 76.0), smoothstep(0.55, 0.8, n3) * 0.5);
      a = mix(a, bc, bo); h = mix(h, max(h, 50.0) + 3.0 + cyl * 5.0 + von * 3.0, bo); e *= 1.0 - bo; e += C3(255.0, 90.0, 20.0) * bo * 0.05;
    }
    // ริมภาพ (ไม่ลาดลง): แถบริมภาพเป็นหินเรียบสูงเท่าทุ่งหิน · ส่วนที่ฉายเลยขอบยืดจากแถวริมสุด = พื้นราบต่อไป (ในเกมอยู่นอกจอ)
    { vec2 eu = min(vUv, 1.0 - vUv) * uSpan / uS; float eb = min(eu.x, eu.y); float fe = smoothstep(8.0, 34.0, eb);
      h = mix(46.0, h, fe); a = mix(C3(40.0, 34.0, 34.0) * (0.85 + 0.3 * n3), a, fe); e *= fe; }
  }
  if (!I) { vec2 eg = floor(l / 12.0); vec2 er = h22(eg + 51.0); float ember = step(0.92, er.x) * (1.0 - smoothstep(0.3, 1.2, length(l - (eg + 0.2 + er * 0.6) * 12.0))) * smoothstep(30.0, 60.0, d); a = mix(a, C3(255.0, 190.0, 80.0), ember); e += C3(255.0, 150.0, 40.0) * ember * 1.2; }
  // มุมลาน: แท่นหินเหลี่ยม + กรงเล็บมังกรสีทองกำลูกแก้วไฟ (มองจากบน)
  vec3 sw = statue(l, 40.0); float sdd = sw.x; if (sdd < 0.0 && zd > 2.0) {
    vec2 q = sw.yz; float R = length(q) - sdd;
    a = mix(C3(40.0, 36.0, 38.0), C3(90.0, 82.0, 80.0), n2); h = LIFT + 20.0;
    float pl = sdR(q, vec2(R * 0.72), R * 0.12); float pon = 1.0 - smoothstep(-0.5, 0.5, pl);
    a = mix(a, mix(C3(58.0, 52.0, 54.0), C3(112.0, 102.0, 98.0), n3) * (0.85 + 0.2 * smoothstep(0.0, -6.0, pl)), pon); h += pon * 6.0;
    float tr = line(pl + 3.0, 2.2) * pon; a = mix(a, dgold(0.7), tr); h += tr;
    float orb = length(q) - R * 0.42; float oon = 1.0 - smoothstep(-0.6, 0.6, orb); float ot = sat(-orb / (R * 0.42));
    float hl = 1.0 - smoothstep(0.0, R * 0.14, length(q - vec2(-R * 0.12, R * 0.12)));
    a = mix(a, mix(C3(150.0, 20.0, 10.0), C3(255.0, 150.0, 60.0), ot * ot) + vec3(hl * 0.5), oon); h = mix(h, LIFT + 26.0 + sqrt(ot) * 12.0, oon); e += mix(C3(255.0, 60.0, 10.0), C3(255.0, 170.0, 70.0), ot) * oon * (0.4 + 0.4 * ot);
    e += C3(255.0, 90.0, 20.0) * (1.0 - smoothstep(0.0, R * 0.25, orb)) * (1.0 - oon) * 0.25;
    // กรงเล็บ 4 นิ้วโค้งแนบลูกแก้ว: โคนนิ้ว (ข้อ) อยู่นอกลูกแก้ว ปลายเล็บเรียวแหลมสีกระดูก
    float qr = length(q), qa = atan(q.y, q.x);
    for (int k = 0; k < 4; k++) { float an = 0.785 + float(k) * 1.5708; float da = qa - an; da = da - 6.2832 * floor((da + 3.1416) / 6.2832);
      float t = sat((R * 0.6 - qr) / (R * 0.42)); float off = da * qr - t * t * R * 0.1;
      float wdt = mix(4.2, 0.8, t); float tal = max(abs(off) - wdt, max(qr - R * 0.62, R * 0.17 - qr)); float ton = 1.0 - smoothstep(-0.5, 0.5, tal);
      float knuck = length(q - vec2(cos(an), sin(an)) * R * 0.6) - 5.0; float kon = 1.0 - smoothstep(-0.5, 0.5, knuck);
      float sh = sat(-tal / wdt); vec3 tc = mix(dgold(0.45 + 0.45 * sh), IVORY * (0.7 + 0.3 * sh), smoothstep(0.55, 0.8, t));
      a = mix(a, tc, ton); a = mix(a, dgold(0.5 + 0.4 * sat(-knuck / 5.0)), kon); h = mix(h, LIFT + 36.0 + sh * 3.0 + (1.0 - t) * 4.0, max(ton, kon)); e *= 1.0 - max(ton, kon); }
  }
}`,
  // ---------------------------------------------------------------- 12 มรดกราชันย์ (Legacy of the Clash King: ลานพิธีโบราณผสมเทคโนโลยี · แดงเข้ม / น้ำเงินกรมท่า / ทองโบราณ / หินดำ)
  12: /* glsl */ `
// ขอบป้อมดาวแปดแฉก (เจ้าของโปรเจกต์ 2026-12-22: แต่ละธีมมีรูปทรงขอบของตัวเอง): กรอบครอบช่อง + แฉกป้อมข้าวหลามตัดยื่นออก 8 จุด
// (4 มุม · กลางขอบบน/ล่าง · ปลายเส้นกลางซ้าย/ขวา) = ขอบหักเข้าออกแบบป้อมปราการรูปดาว
#define BST 86.0
vec2 fortC() { return uHalf + vec2(30.0, 24.0); }
float pit(vec2 l) {
  vec2 C = fortC(); vec2 a = abs(l); float d = sdR(l, C, 22.0);
  d = min(d, (abs(a.x - C.x) + abs(a.y - C.y) - BST) * 0.7071);
  d = min(d, (abs(a.x) + abs(a.y - C.y) - BST) * 0.7071);
  d = min(d, (abs(a.x - C.x) + abs(a.y) - BST) * 0.7071);
  return d;
}
vec3 agold(float n) { return mix(C3(108.0, 78.0, 34.0), C3(218.0, 180.0, 104.0), n); }
vec3 navy(float n) { return mix(C3(12.0, 18.0, 38.0), C3(42.0, 60.0, 104.0), n); }
const vec3 CRIM_E = vec3(0.72, 0.08, 0.12);
vec3 dstone(float n) { return mix(C3(30.0, 30.0, 36.0), C3(84.0, 82.0, 90.0), n); }
// ลายวงจรโบราณ: เส้นตรง/หักศอกตามตาราง + จุดต่อ (ฝังทองบนหิน)
float circuit(vec2 p, float sc, float w) {
  vec2 c = floor(p / sc), f = (fract(p / sc) - 0.5) * sc; float r = h21(c + 7.0), r2 = h21(c + 19.0); float sx = r2 < 0.5 ? 1.0 : -1.0;
  float ln = r < 0.35 ? line(f.y, w) : (r < 0.7 ? line(f.x, w) : max(line(f.y, w) * step(0.0, f.x * sx), line(f.x, w) * step(0.0, f.y * sx)));
  ln *= step(0.5, h21(c + 31.0)); float node = (1.0 - smoothstep(w + 0.6, w + 1.8, length(f))) * step(0.55, r2);
  return max(ln, node);
}
// เสาไฟพลังงานตามมุม (เสาเหลี่ยมยอดผลึกแดง)
vec3 pylon(vec2 l) {
  vec2 a = vec2(abs(l.x), abs(l.y)) - (fortC() + vec2(BST * 0.5 + 22.0)); return vec3(sdB(a, vec2(22.0)), a);
}
void surf(vec2 l, out float h, out vec3 a, out vec3 e) {
  e = vec3(0.0);
  float d = pit(l); bool I = d < 0.0;
  float zd = 1e4; float zk = -1.0; vec2 zp = vec2(0.0), zh = vec2(1.0);
  if (I) {
    vec2 p = l - uZone[0].xy; vec2 b = uZone[0].zw; float q;
    if (b.x > 1.0) { q = sdR(p, b, min(b.y * 0.3, 26.0)); if (q < zd) { zd = q; zk = 0.0; zp = p; zh = b; } }
    p = l - uZone[1].xy; b = uZone[1].zw; if (b.x > 1.0) { q = sdR(p, b, 8.0); if (q < zd) { zd = q; zk = 1.0; zp = p; zh = b; } }
    p = l - uZone[2].xy; b = uZone[2].zw; if (b.x > 1.0) { q = sdOct(p * vec2(min(b.x, b.y) / b.x, min(b.x, b.y) / b.y), min(b.x, b.y)); q = max(q, sdB(p, b)); if (q < zd) { zd = q; zk = 2.0; zp = p; zh = b; } }
    p = l - uZone[3].xy; b = uZone[3].zw; if (b.x > 1.0) { q = length(p) - min(b.x, b.y); if (q < zd) { zd = q; zk = 3.0; zp = p; zh = b; } }
    for (int i = 0; i < 6; i++) { vec4 s = uSlots[i]; if (s.z < 1.0) continue; q = sdR(l - s.xy, s.zw + 5.0, 8.0); if (q < zd) { zd = q; zk = 4.0; zp = l - s.xy; zh = s.zw; } }
  }
  vec3 CK = crack3(l, I ? vec4(zk * 130.0 + 20.0, 80.0, 1.2, 0.22) : vec4(0.0, 34.0, 2.0, 0.5), vec4(0.0), vec4(0.0));
  float n1 = fbm(l * 0.008 + 3.0), n2 = fbm(l * 0.045), n3 = fbm(l * 0.24);
  const float LIFT = 22.0;
  if (I) {
    // ลานพิธี: แผ่นหินดำก้อนใหญ่เรียงแบบสลับแนว · ลายวงจรทองโบราณจาง ๆ · ร่องบางเส้นมีพลังงานแดงไหล
    vec2 bs = vec2(96.0, 48.0); float row = floor(l.y / bs.y); vec2 bp = vec2(l.x + mod(row, 2.0) * bs.x * 0.5, l.y); vec2 bi = floor(bp / bs), bf = fract(bp / bs) * bs;
    float jd = min(min(bf.x, bs.x - bf.x), min(bf.y, bs.y - bf.y)); float jt = smoothstep(0.8, 2.6, jd); float bid = h21(bi + 3.0);
    vec3 stone = dstone(sat(n2 * 0.5 + bid * 0.35 + 0.1)) * (0.86 + 0.22 * n3); stone = mix(stone, navy(0.4 + n3 * 0.4), step(0.8, bid) * 0.7);
    a = stone * (0.4 + 0.6 * jt); h = LIFT + 1.0 + jt * 1.6 + n3 * 0.4 - CK.x * 1.4; a *= 1.0 - 0.4 * CK.x;
    float cir = circuit(l + 13.0, 24.0, 1.4) * smoothstep(0.45, 0.65, fbm(l * 0.006 + 21.0)) * jt; a = mix(a, agold(0.4 + 0.3 * n3), cir * 0.7); h += cir * 0.2;
    if (zk > -0.5) {
      float in_ = 1.0 - smoothstep(-1.0, 0.4, zd); float gd = 0.0, dk = 0.0, up = 0.0, en = 0.0; float base = 6.0;
      vec3 st = navy(0.35 + 0.3 * n2) * (0.86 + 0.2 * n3);
      if (zk < 0.5) {
        // แท่นสปิริต (พื้นเรียบ): หินน้ำเงินกรมท่า ขอบทองสองชั้น + เส้นพลังงานแดงด้านใน · กลางแท่นตรามงกุฎ + ดาบไขว้ฝังทอง · ลายวงจรทองแผ่ไปสองข้าง
        base = 8.0; up = 1.0 - smoothstep(-13.0, -11.6, zd); gd = max(line(zd + 16.0, 2.2), line(zd + 4.0, 1.4)); en = line(zd + 21.0, 2.8);
        float Y = zh.y; vec2 q = zp; float ax = abs(q.x);
        float cr = circuit(q + vec2(5.0, 9.0), 22.0, 1.1) * step(Y * 0.95, ax) * step(zd, -26.0) * smoothstep(0.55, 0.7, fbm(q * 0.02 + 6.0)); gd = max(gd, cr * 0.5);
        float hx = line(abs(q.y) - Y * 0.42, 1.2) * step(Y * 0.95, ax) * step(zd, -26.0); gd = max(gd, hx * 0.6);
        // ตรา: วงแหวนคู่ + ดาบไขว้ + มงกุฎ
        float R = Y * 0.78; float rr = length(q);
        gd = max(gd, max(line(rr - R, 2.0), line(rr - R * 0.88, 1.2))); float disc = 1.0 - smoothstep(R * 0.88 - 0.5, R * 0.88 + 0.5, rr); st = mix(st, navy(0.15), disc * 0.6);
        for (int i = -1; i <= 1; i += 2) { vec2 sp = rot(float(i) * 0.62) * q; float blade = max(abs(sp.x) - mix(3.2, 0.6, sat((sp.y + R * 0.2) / (R * 0.95))), abs(sp.y - R * 0.28) - R * 0.5);
          float guard = sdB(sp - vec2(0.0, -R * 0.24), vec2(11.0, 1.6)); float grip = sdB(sp - vec2(0.0, -R * 0.38), vec2(1.8, R * 0.13)); float pom = length(sp - vec2(0.0, -R * 0.53)) - 3.0;
          float sw = min(min(blade, guard), min(grip, pom)); gd = max(gd, line(sw, 1.4)); st = mix(st, navy(0.6), (1.0 - smoothstep(-0.5, 0.5, sw)) * 0.6); }
        vec2 cp = q - vec2(0.0, R * 0.1); float band = sdB(cp - vec2(0.0, -R * 0.16), vec2(R * 0.36, R * 0.07));
        float tri = 1.0 - abs(fract(cp.x / (R * 0.3) + 0.5) - 0.5) * 2.0; float y0 = -R * 0.09; float crown = max(max(abs(cp.x) - R * 0.36, y0 - cp.y), cp.y - (y0 + R * (0.08 + 0.28 * tri)));
        crown = min(crown, band); float con = 1.0 - smoothstep(-0.5, 0.5, crown); st = mix(st, mix(st, CRIM_E * 0.55, 0.7), con); gd = max(gd, line(crown, 1.6));
        float jew = length(cp - vec2(0.0, -R * 0.16)) - 4.0; float jon = 1.0 - smoothstep(-0.5, 0.5, jew); st = mix(st, CRIM_E, jon); e += C3(230.0, 30.0, 40.0) * jon * 0.35;
      } else if (zk < 1.5) {
        // ลานเน็กซัส (พื้นเรียบ): แผงน้ำเงินกรมท่า มีแถวอักษรโบราณฝังทอง
        base = 6.5; up = (1.0 - smoothstep(-9.0, -7.8, zd)) * -0.4; gd = line(zd + 9.0, 1.8); en = line(zd + 13.0, 2.2);
        vec2 gq = zp / vec2(22.0, 28.0); vec2 gi = floor(gq), gf = (fract(gq) - 0.5) * vec2(22.0, 28.0); float gr = h21(gi + 5.0);
        float gl = max(line(gf.x - (gr - 0.5) * 6.0, 1.3) * step(abs(gf.y), 6.0), line(gf.y - (h21(gi + 9.0) - 0.5) * 8.0, 1.3) * step(abs(gf.x), 4.0));
        gl = max(gl, (1.0 - smoothstep(1.4, 2.4, length(gf - vec2(3.0, -4.0) * sign(gr - 0.5)))) * step(0.6, gr));
        gd = max(gd, gl * step(zd, -15.0) * step(0.72, h21(gi + 2.0)) * 0.55);
      } else if (zk < 2.5) {
        // นอกมือ (พื้นเรียบ): ตราหกเหลี่ยมซ้อน ฝังทอง แกนกลางผลึกแดงแบน
        up = 1.0 - smoothstep(-8.0, -6.8, zd); gd = line(zd + 10.0, 1.8); en = line(zd + 14.0, 2.2); float R = min(zh.x, zh.y);
        vec2 hp = abs(zp); float hx2 = max(hp.x * 0.866 + hp.y * 0.5, hp.y);
        gd = max(gd, max(line(hx2 - R * 0.52, 1.8), line(hx2 - R * 0.42, 1.2))); vec2 rp = rot(0.5236) * zp; vec2 rh = abs(rp); float hx3 = max(rh.x * 0.866 + rh.y * 0.5, rh.y);
        gd = max(gd, line(hx3 - R * 0.28, 1.4)); float core = 1.0 - smoothstep(-0.5, 0.5, hx3 - R * 0.17); st = mix(st, CRIM_E * 0.8, core); e += C3(230.0, 30.0, 40.0) * core * 0.25;
        for (int i = 0; i < 6; i++) { vec2 sp = rot(float(i) * 1.0472) * zp; gd = max(gd, line(sp.x, 1.2) * step(R * 0.3, sp.y) * step(sp.y, R * 0.42)); }
      } else if (zk < 3.5) {
        // เพลง (พื้นเรียบ): หน้าปัดดาราศาสตร์โบราณ วงทอง ขีดบอกมุม เข็มสองเข็ม
        up = 1.0 - smoothstep(-8.0, -6.8, zd); float r = length(zp), R = min(zh.x, zh.y), an = atan(zp.y, zp.x); en = line(zd + 12.0, 2.2);
        gd = max(max(line(r - R * 0.74, 2.0), line(r - R * 0.5, 1.4)), line(zd + 6.0, 2.0));
        float tick = line((fract(an * 24.0 / 6.2831853) - 0.5) * r * 6.2831853 / 24.0, 1.2) * step(R * 0.62, r) * step(r, R * 0.74); gd = max(gd, tick);
        vec2 h1 = rot(0.6) * zp, h2 = rot(-1.9) * zp; gd = max(gd, max(line(h1.x, 1.6) * step(0.0, h1.y) * step(h1.y, R * 0.46), line(h2.x, 1.2) * step(0.0, h2.y) * step(h2.y, R * 0.6)));
        float hub = 1.0 - smoothstep(-0.5, 0.5, r - 5.0); st = mix(st, CRIM_E, hub); e += C3(230.0, 30.0, 40.0) * hub * 0.3;
      } else {
        base = 4.5; up = 1.0 - smoothstep(-5.5, -4.4, zd); gd = line(zd + 2.6, 1.4);
      }
      float ck = CK.x;
      st *= (1.0 - 0.45 * dk) * (1.0 - 0.45 * ck) * (0.84 + 0.16 * smoothstep(0.0, -4.0, zd)); st = mix(st, agold(sat(0.35 + n2 * 0.5 + n3 * 0.3)), gd * 0.92);
      st = mix(st, mix(CRIM_E, C3(255.0, 120.0, 120.0), en * 0.4), en * 0.9); e += C3(255.0, 30.0, 45.0) * en * 0.65 * in_;
      a = mix(a, st, in_);
      h = mix(h, LIFT + base + up * 5.0 - dk * 1.5 + gd * 0.4 - ck * 2.0 - smoothstep(-2.5, 0.0, zd) * 1.4 + n3 * 0.3, in_); a *= mix(1.0, 0.7, (1.0 - in_) * smoothstep(9.0, 0.0, zd));
    }
  } else {
    // ลานพิธีชั้นล่าง: แผ่นหินใหญ่ลดหลั่น เศษซาก เสาโบราณหัก (ยืน/ล้ม) · ร่องพลังงานแดงจากเสามุม
    vec2 tq = l / 70.0; vec2 ti = floor(tq), tf = fract(tq) * 70.0; float tj = smoothstep(0.8, 3.0, min(min(tf.x, 70.0 - tf.x), min(tf.y, 70.0 - tf.y)));
    float tb = smoothstep(0.8, 6.0, min(min(tf.x, 70.0 - tf.x), min(tf.y, 70.0 - tf.y)));
    a = dstone(sat(n2 * 0.45 + h21(ti) * 0.35)) * (0.4 + 0.5 * tb) * (0.8 + 0.25 * n3); h = 2.0 + tb * 3.0 + n3 * 0.6 + h21(ti + 4.0) * 5.0 - (1.0 - tj) * 2.0;
    a = mix(a, C3(140.0, 10.0, 26.0), (1.0 - tj) * step(0.8, h21(ti + 13.0)) * 0.7); e += C3(230.0, 20.0, 40.0) * (1.0 - tj) * step(0.8, h21(ti + 13.0)) * 0.3;
    a = mix(a, navy(0.3 + 0.3 * n3) * (0.5 + 0.4 * tj), step(0.82, h21(ti + 9.0)) * 0.7);
    vec4 rb = voro(l / 9.0); float rub = smoothstep(0.6, 0.75, fbm(l * 0.015 + 31.0)) * (1.0 - smoothstep(0.0, 0.45, rb.y)); a = mix(a, dstone(0.25 + rb.z * 0.5) * 0.8, rub); h += rub * (2.0 + rb.w * 4.0);
    // เสาโบราณ: วงกลมมีร่องเสา (ยืน สูงไม่เท่ากัน ยอดหัก) หรือท่อนเสาล้มนอนยาว
    vec4 pc = voro(l / 130.0); vec2 pv = l - gVc * 130.0; float far = smoothstep(40.0, 70.0, d);
    if (pc.w > 2.0 && far > 0.0) { float pr = length(pv); float fl = 0.5 + 0.5 * cos(atan(pv.y, pv.x) * 16.0); float col = pr - (17.0 - fl * 1.2);
      float pon = (1.0 - smoothstep(-0.6, 0.6, col)) * far; float top = 14.0 + pc.z * 16.0 + (vn(pv * 0.3) - 0.5) * 6.0;
      a = mix(a, dstone(0.6 + 0.25 * fl + n3 * 0.15) * (0.85 + 0.25 * sat(-col / 6.0)), pon); a = mix(a, agold(0.6), line(pr - 19.0, 1.6) * far * step(pr, 22.0) * 0.8); h = mix(h, top, pon); }
    else if (pc.w < -1.0 && far > 0.0) { vec2 fp = rot(pc.z * 6.2832) * pv; float lg = sdR(fp, vec2(64.0, 14.0), 13.0); float lon = (1.0 - smoothstep(-0.6, 0.6, lg)) * far;
      float rnd = sqrt(sat(1.0 - (fp.y / 14.0) * (fp.y / 14.0))); a = mix(a, dstone(0.5 + 0.35 * rnd) * (0.8 + 0.25 * step(0.5, fract(fp.y / 3.5))), lon); h = mix(h, 4.0 + rnd * 12.0, lon); }
    // ลานพิธีชั้นบน (เจ้าของโปรเจกต์ 2026-12-22: ในสนามต่ำกว่านอกสนาม): ยกพื้น/เสาทั้งผืนขึ้น UP · ไม่มีหุบเหวแล้ว
    const float UP = 46.0; h += UP;
    // ---- รอบนอก (เจ้าของโปรเจกต์: เดิมธรรมดาไป) ----
    // ร่องพลังงานแดงแผ่ออกจากลานเป็นรัศมี (ตั้งฉากกับกำแพง) ขอบทอง ความสว่างไม่เท่ากันตลอดเส้น
    // เว้นที่รอบดาบยักษ์และวงผนึก: ไม่มีร่องพลังงาน/เสามาทับ (เจ้าของโปรเจกต์: ดาบทับเสาดูแปลก)
    vec2 lm = l.x < 0.0 ? -l : l; vec2 swp = (lm - vec2(uHalf.x + 128.0, uHalf.y * 0.46)) / 1.45; float Lsw = uHalf.y * 0.3;
    float clr = max(1.0 - smoothstep(0.0, 10.0, sdB(swp - vec2(0.0, -0.225 * Lsw - 37.0), vec2(54.0, 0.775 * Lsw + 41.0))), 1.0 - smoothstep(88.0, 100.0, length(lm - vec2(uHalf.x + 128.0, -uHalf.y * 0.46))));
    float sA = along(l); float cs = abs(fract(sA / 96.0) - 0.5) * 96.0; float reach = step(30.0, d) * (1.0 - smoothstep(150.0, 172.0, d)) * (1.0 - clr);
    float chan = (1.0 - smoothstep(3.0, 4.2, cs)) * reach; float chE = line(cs - 5.2, 1.4) * reach; float pulse = 0.5 + 0.5 * sin(d * 0.07 + h11(floor(sA / 96.0 + 0.5)) * 6.0);
    a = mix(a, mix(C3(140.0, 8.0, 22.0), C3(255.0, 110.0, 100.0), pulse * 0.6), chan); h -= chan * 1.5; e += C3(230.0, 20.0, 40.0) * chan * (0.3 + 0.4 * pulse);
    a = mix(a, agold(0.6), chE * 0.85); h += chE * 0.6;
    // แนวเสาหินใหญ่ (colonnade) ระหว่างร่องพลังงาน: เสามีร่อง หัวเสาวงทอง · บางต้นหักเหลือตอ
    float ps = (fract(sA / 96.0 + 0.5) - 0.5) * 96.0; vec2 pv2 = vec2(ps, d - 78.0); float pr2 = length(pv2); float pid = h11(floor(sA / 96.0 + 0.5) + 17.0);
    float flt = 0.5 + 0.5 * cos(atan(pv2.y, pv2.x) * 16.0); float colD = pr2 - (16.0 - flt * 1.2); float con2 = (1.0 - smoothstep(-0.6, 0.6, colD)) * step(clr, 0.01);
    if (con2 > 0.0) { bool broke = pid > 0.72; float tp = broke ? UP + 8.0 + (vn(pv2 * 0.4) - 0.5) * 6.0 : UP + 22.0;
      vec3 cc = dstone(0.55 + 0.25 * flt + n3 * 0.1) * (0.85 + 0.2 * sat(-colD / 6.0)); if (!broke) { cc = mix(cc, agold(0.65 + 0.25 * n3), line(pr2 - 12.5, 2.4)); cc = mix(cc, CRIM_E, 1.0 - smoothstep(4.0, 5.0, pr2)); e += C3(230.0, 20.0, 40.0) * (1.0 - smoothstep(4.0, 5.0, pr2)) * 0.5 * con2; }
      a = mix(a, cc, con2); h = mix(h, tp, con2); }
    float shadowRing = (1.0 - smoothstep(16.0, 24.0, pr2)) * (1.0 - con2) * step(clr, 0.01); a *= 1.0 - shadowRing * 0.35;
    // วงผนึกโบราณบนพื้น (ฝั่งตรงข้ามกับดาบ): วงทองซ้อน อักษรรอบวง ดาวหกแฉก แสงพลังงานน้ำเงิน
    { vec2 sp = (l.x < 0.0 ? -l : l) - vec2(uHalf.x + 128.0, -uHalf.y * 0.46); float sr = length(sp), san = atan(sp.y, sp.x); float SR = 84.0;
      if (sr < SR + 6.0) { float ins = 1.0 - smoothstep(SR - 1.0, SR + 1.0, sr); a = mix(a, mix(a, navy(0.25), 0.7), ins);
        float rg = max(max(line(sr - SR, 2.4), line(sr - SR * 0.86, 1.6)), line(sr - SR * 0.52, 1.8));
        float rn = line((fract(san * 36.0 / 6.2832) - 0.5) * sr * 6.2832 / 36.0, 1.4) * step(SR * 0.88, sr) * step(sr, SR * 0.97) * step(0.3, h11(floor(san * 36.0 / 6.2832) + 3.0));
        float hx = 0.0; for (int i = 0; i < 6; i++) { vec2 q2 = rot(float(i) * 1.0472) * sp; hx = max(hx, line(q2.y - SR * 0.26, 1.6) * step(abs(q2.x), SR * 0.45)); }
        float core = 1.0 - smoothstep(SR * 0.12, SR * 0.14, sr); float glow = max(rg, max(rn, hx));
        a = mix(a, agold(0.6 + 0.3 * n3), glow * 0.9); a = mix(a, C3(90.0, 140.0, 255.0), core * 0.8); h += glow * 0.4;
        e += C3(50.0, 100.0, 255.0) * (glow * 0.18 + core * 0.5 + ins * 0.03); } }
    // ขอบลาน: กำแพงหินดำ ขอบทอง แถบพลังงานแดงเรือง (สถาปัตยกรรมขับด้วยพลังงาน)
    // ขอบลาน (ของธีมนี้เอง · เจ้าของโปรเจกต์: ห้ามเหมือนกำแพงหินก่อของดินแดนมังกร): ขั้นบันไดหินขัดเงา 3 ชั้นตรงเป๊ะ
    // ขอบขั้นแถบทอง · หน้าตั้งของขั้นมีเส้นพลังงานแดงเรืองตลอดแนว · ขั้นบนสุด = เชิงเทิน (ก้อนตั้งเว้นช่อง) ฝังผลึกแดง
    float s = along(l); float WB = 60.0;
    if (d < WB) {
      e = vec3(0.0); float TW = 20.0; float tier = floor(d / TW); float fd = d - tier * TW;
      float top = LIFT + 8.0 + tier * 9.0;   // ไต่ขึ้นออกด้านนอก (เดิมลดหลั่นลง)
      float pan = abs(fract(s / 64.0 + tier * 0.5) - 0.5) * 64.0; float seam = 1.0 - smoothstep(0.4, 1.4, pan);
      vec3 pc = mix(dstone(sat(0.28 + n2 * 0.3 + h11(floor(s / 64.0 + tier * 0.5) + tier * 7.0) * 0.2)), navy(0.3), step(1.0, tier) * 0.35) * (0.8 + 0.25 * smoothstep(0.0, 6.0, fd));
      pc = mix(pc, C3(10.0, 10.0, 16.0), seam * 0.8);
      float riser = smoothstep(1.4, 3.0, fd);             // หน้าตั้งขึ้นจากขั้นล่าง (ด้านในของขั้น) หันเข้าหาลาน
      float gEdge = line(fd - 4.0, 1.6); float rLine = line(fd - 1.6, 1.4);
      pc = mix(pc, agold(0.55 + 0.35 * n3), gEdge * 0.9); pc = mix(pc, mix(CRIM_E, C3(255.0, 110.0, 110.0), 0.35), rLine);
      float hh = top - (1.0 - riser) * 4.0 + gEdge * 0.8;
      // เชิงเทินบนขั้นในสุด: ก้อนตั้งเว้นช่อง ทุก 52 หน่วย ขอบทอง · หน้าก้อนฝังผลึกแดง
      float mer = 0.0; if (tier > 1.5) { float ms = abs(fract(s / 52.0) - 0.5) * 52.0; mer = step(ms, 15.0) * step(4.0, fd) * step(fd, 16.0);
        float mb = min(15.0 - ms, min(fd - 4.0, 16.0 - fd)); float mbev = smoothstep(0.0, 3.0, mb);
        pc = mix(pc, dstone(0.5 + 0.3 * mbev + n3 * 0.1) * (0.7 + 0.3 * mbev), mer); hh = mix(hh, top + 14.0 + mbev * 2.0, mer);
        float gem = (1.0 - smoothstep(2.4, 3.4, length(vec2(ms, fd - 10.0)))) * mer; pc = mix(pc, agold(0.7), line(mb - 2.0, 1.0) * mer * 0.8); pc = mix(pc, C3(255.0, 70.0, 80.0), gem); e += C3(255.0, 30.0, 45.0) * gem * 0.9; }
      a = pc; h = hh; e += C3(255.0, 30.0, 45.0) * rLine * 0.75;
      float trim = line(d - 2.0, 2.2); a = mix(a, agold(0.55 + 0.35 * n3), trim * 0.9); h += trim * 1.0;
    }
    // บัลลังก์ราชันย์ (มองจากบน): ฐานขั้นบันได 3 ชั้น · พนักหลังสูงยอดแหลมแบบมงกุฎ · ที่วางแขน · เบาะแดง · ผลึกพลังงานบนพนัก
    // ดาบตำนานยักษ์ของราชันย์ (มองจากบน): ใบดาบเรียวมีร่องกลางสลักอักษรพลังงานแดง · กระบังทองปลายงอน · ด้ามพันลาย · ปุ่มท้ายด้ามฝังผลึกแดง · พื้นรอบดาบแตกร้าว
    { vec2 p = ((l.x < 0.0 ? -l : l) - vec2(uHalf.x + 128.0, uHalf.y * 0.46)) / 1.45; float Ls = uHalf.y * 0.3;
      float tb = sat((p.y + Ls) / (Ls * 1.55)); float bw2 = mix(15.0, 2.0, pow(tb, 1.6)); float blade = max(abs(p.x) - bw2, max(-(p.y + Ls), p.y - Ls * 0.55));
      float guard = sdR(p - vec2(0.0, -Ls - 6.0), vec2(44.0 - abs(p.x) * 0.0, 6.0), 4.0); float gtip = length(vec2(abs(p.x) - 44.0, p.y + Ls - 2.0)) - 6.0; guard = min(guard, gtip);
      float grip = sdB(p - vec2(0.0, -Ls - 34.0), vec2(6.0, 24.0)); float pom = length(p - vec2(0.0, -Ls - 64.0)) - 10.0;
      float crater = length(p * vec2(1.0, 0.45)) - Ls * 0.62; float cr2 = 1.0 - smoothstep(-20.0, 0.0, crater);
      vec4 cv2 = voro(p / 14.0); a = mix(a, a * (0.55 + 0.45 * smoothstep(0.02, 0.1, cv2.x)), cr2); h -= cr2 * 1.5;
      float bon = 1.0 - smoothstep(-0.5, 0.5, blade); float ridge = sat(1.0 - abs(p.x) / max(bw2, 0.5));
      vec3 steel = mix(C3(70.0, 74.0, 86.0), C3(176.0, 182.0, 196.0), ridge * 0.8 + n3 * 0.2);
      float fuller = line(p.x, 2.4) * step(p.y, Ls * 0.2); float rune = fuller * step(0.45, fract(p.y / 11.0)) * step(0.2, h11(floor(p.y / 11.0)));
      steel = mix(steel, C3(40.0, 40.0, 50.0), fuller * 0.6); steel = mix(steel, C3(255.0, 70.0, 80.0), rune); e += C3(230.0, 20.0, 40.0) * rune * 0.6 * bon;
      a = mix(a, steel, bon); h = mix(h, UP + 8.0 + ridge * 8.0, bon);
      float gon = 1.0 - smoothstep(-0.5, 0.5, guard); a = mix(a, agold(0.5 + 0.4 * sat(-guard / 6.0)), gon); a = mix(a, CRIM_E * 0.9, (1.0 - smoothstep(4.5, 5.5, length(p - vec2(0.0, -Ls - 6.0)))) * gon); h = mix(h, UP + 18.0 + sat(-guard / 5.0) * 4.0, gon);
      float gpn = 1.0 - smoothstep(-0.5, 0.5, grip); a = mix(a, mix(C3(60.0, 14.0, 18.0), C3(130.0, 34.0, 36.0), step(0.5, fract((p.y + p.x * 0.6) / 5.0))), gpn); h = mix(h, UP + 14.0, gpn);
      float pon = 1.0 - smoothstep(-0.5, 0.5, pom); float pg = 1.0 - smoothstep(-0.5, 0.5, length(p - vec2(0.0, -Ls - 64.0)) - 5.0);
      a = mix(a, agold(0.7), pon); a = mix(a, C3(255.0, 80.0, 90.0), pg); e += C3(230.0, 20.0, 40.0) * pg * 0.7; h = mix(h, UP + 18.0 + pg * 3.0, pon);
      e *= 1.0; }
  }
  // ริมภาพ (ไม่ลาดลง): แถบริมภาพเป็นพื้นหินเรียบสูงเท่าลานชั้นบน · ส่วนที่ฉายเลยขอบยืดจากแถวริมสุด = พื้นราบต่อไป (ในเกมอยู่นอกจอ)
  if (!I) { vec2 eu = min(vUv, 1.0 - vUv) * uSpan / uS; float eb = min(eu.x, eu.y); float fe = smoothstep(8.0, 34.0, eb);
    h = mix(50.0, h, fe); a = mix(dstone(0.3 + 0.1 * n3), a, fe); e *= fe; }
  // เสาพลังงานตามมุม: เสาเหลี่ยมยอดปิรามิด ขอบทอง ยอดผลึกแดงเรือง
  vec3 py = pylon(l); if (py.x < 0.0 && zd > 2.0) { vec2 p = py.yz; float m = max(abs(p.x), abs(p.y)); float t = 1.0 - m / 22.0;
    a = dstone(0.35 + t * 0.4 + n3 * 0.1) * (0.75 + 0.3 * step(abs(p.x), abs(p.y))); h = LIFT + 34.0 + t * 30.0;
    a = mix(a, agold(0.65), max(line(m - 20.0, 1.6), line(abs(p.x) - abs(p.y), 1.0)) * 0.85);
    float cry = 1.0 - smoothstep(5.0, 6.5, m); a = mix(a, C3(255.0, 110.0, 110.0), cry); e = mix(e, C3(255.0, 40.0, 50.0), cry * 0.9); h = mix(h, LIFT + 70.0, cry); }
}`,
  // ---------------------------------------------------------------- 13 มิติภาพลวงตา (Mirage Dimension: ท้องฟ้าความฝันพาสเทล ลานกระจกเงินสีรุ้ง ผลึกปริซึมแตกตัวลอยหาย · ของลอย = arenaProps.ts)
  13: /* glsl */ `
// ขอบแอ่งกระจกหกเหลี่ยม (เจ้าของโปรเจกต์ 2026-12-22: แต่ละธีมมีรูปทรงขอบของตัวเอง): ขอบบน/ล่างตรง · ปลายซ้าย/ขวาแหลม ผ่านมุมช่องข้าง
// + รอยหยักผลึกแตกตามขอบ (voronoi) · hexD = หกเหลี่ยมเรียบ (ใช้วัดระยะชั้นนอก)
float hexD(vec2 l) { vec2 a = abs(l); float W = 0.866 * (uHalf.x + 30.0) + 0.5 * (uHalf.y + 26.0); return max(a.y - (uHalf.y + 34.0), a.x * 0.866 + a.y * 0.5 - W); }
float pit(vec2 l) { float d = hexD(l); vec4 v = voro(l / 26.0); return d + (v.z - 0.5) * 10.0 * smoothstep(-30.0, 0.0, d); }
#define MCY C3(110.0, 232.0, 255.0)
#define MVI C3(176.0, 132.0, 255.0)
vec3 msil(float n) { return mix(C3(150.0, 160.0, 200.0), C3(232.0, 236.0, 252.0), sat(n)); }
// สีรุ้งจาง ๆ แบบผิวมุก
vec3 irid(float n) { return 0.5 + 0.5 * cos(6.2832 * (n + vec3(0.0, 0.33, 0.67))); }
// ท้องฟ้าความฝัน: หมอกฟ้าอ่อนไล่ม่วง + ก้อนเมฆ + ประกายระยิบ
vec3 dream(vec2 l, out vec3 em) {
  vec2 q = warp(l, 0.003, 140.0); float n = fbm(q * 0.0035 + 4.0), m = fbm(q * 0.009 + 17.0);
  vec3 c = mix(C3(70.0, 100.0, 190.0), C3(140.0, 100.0, 210.0), smoothstep(0.3, 0.75, n));
  float cloud = smoothstep(0.55, 0.8, m) * (0.6 + 0.4 * fbm(q * 0.03 + 3.0)); c = mix(c, C3(214.0, 222.0, 250.0), cloud * 0.6);
  vec2 g = floor(l / 11.0); vec2 r = h22(g + 29.0); float sp = step(0.95, r.x) * (1.0 - smoothstep(0.3, 1.3, length(fract(l / 11.0) * 11.0 - 1.5 - r * 8.0)));
  em = mix(MCY, MVI, r.y) * sp * 0.7 + C3(160.0, 190.0, 255.0) * cloud * 0.06;
  return c;
}
// สามเหลี่ยมที่เป็นไปไม่ได้ (Penrose): แถบสามเหลี่ยมหนา แบ่ง 3 หน้าเฉดต่างกัน รอยต่อหน้าเฉียงจากมุมใน = ลวงตา · คืนระยะ (ลบ = ใน)
float sdTri(vec2 p, float r) { const float k = 1.7320508; p.x = abs(p.x) - r; p.y = p.y + r / k; if (p.x + k * p.y > 0.0) p = vec2(p.x - k * p.y, -k * p.x - p.y) / 2.0; p.x -= clamp(p.x, -2.0 * r, 0.0); return -length(p) * sign(p.y); }
float penrose(vec2 p, float R, out float face, out float seam) {
  float outer = sdTri(p, R), inner = sdTri(p, R * 0.5); float band = max(outer, -inner);
  float an = atan(p.y, p.x) + 3.14159; face = floor(an / 2.0943951); seam = 0.0;
  for (int i = 0; i < 3; i++) { vec2 q = rot(2.0943951 * float(i)) * p; vec2 c = vec2(0.0, R * 0.5 * 1.1547); vec2 dir = normalize(vec2(1.0, -0.5)); float sd = abs(dot(q - c, vec2(-dir.y, dir.x))); float along2 = dot(q - c, dir); seam = max(seam, line(sd, 1.4) * step(0.0, along2) * step(band, 0.0)); }
  return band;
}
void surf(vec2 l, out float h, out vec3 a, out vec3 e) {
  e = vec3(0.0);
  float d = pit(l); bool I = d < 0.0;
  float zd = 1e4; float zk = -1.0; vec2 zp = vec2(0.0), zh = vec2(1.0);
  if (I) {
    vec2 p = l - uZone[0].xy; vec2 b = uZone[0].zw; float q;
    if (b.x > 1.0) { q = sdR(p, b, min(b.y * 0.5, 40.0)); if (q < zd) { zd = q; zk = 0.0; zp = p; zh = b; } }
    p = l - uZone[1].xy; b = uZone[1].zw; if (b.x > 1.0) { q = sdR(p, b, 14.0); if (q < zd) { zd = q; zk = 1.0; zp = p; zh = b; } }
    p = l - uZone[2].xy; b = uZone[2].zw; if (b.x > 1.0) { q = sdOct(p * vec2(min(b.x, b.y) / b.x, min(b.x, b.y) / b.y), min(b.x, b.y)); q = max(q, sdB(p, b)); if (q < zd) { zd = q; zk = 2.0; zp = p; zh = b; } }
    p = l - uZone[3].xy; b = uZone[3].zw; if (b.x > 1.0) { q = length(p) - min(b.x, b.y); if (q < zd) { zd = q; zk = 3.0; zp = p; zh = b; } }
    for (int i = 0; i < 6; i++) { vec4 s = uSlots[i]; if (s.z < 1.0) continue; q = sdR(l - s.xy, s.zw + 5.0, 10.0); if (q < zd) { zd = q; zk = 4.0; zp = l - s.xy; zh = s.zw; } }
  }
  vec3 CK = crack3(l, I ? vec4(zk * 130.0 + 20.0, 100.0, 0.9, 0.14) : vec4(0.0), vec4(0.0), vec4(0.0));
  float n1 = fbm(l * 0.008 + 3.0), n2 = fbm(l * 0.045), n3 = fbm(l * 0.24);
  const float LIFT = 22.0;
  vec3 em;
  if (I) {
    // ลานกระจกเงิน: แผ่นสามเหลี่ยมเรียงสลับ (ไม่ซ้ำธีมอื่น) ผิวมุกสีรุ้งจาง ๆ สะท้อนท้องฟ้า · รอยต่อเรืองฟ้า
    vec2 tq = vec2(l.x / 46.0 + l.y / 80.0, l.y / 40.0); vec2 ti = floor(tq), tf = fract(tq); float up = step(tf.x, tf.y);
    float te = min(min(tf.x, 1.0 - tf.y), abs(tf.x - tf.y) * 0.7071); float seam = 1.0 - smoothstep(0.012, 0.035, te); float tid = h21(ti * 2.0 + up);
    vec3 refl = dream(l * 0.55 + vec2(40.0, 260.0), em);
    a = mix(msil(0.3 + 0.35 * tid + 0.15 * n3) * vec3(0.9, 0.9, 1.0), refl, 0.4) + (irid(n2 * 1.5 + tid * 0.4) - 0.5) * 0.14;
    a *= 1.0 - seam * 0.35; e += MCY * seam * smoothstep(0.4, 0.7, fbm(l * 0.01 + 8.0)) * 0.35;
    h = LIFT + 1.2 + tid * 0.6 - seam * 1.2 - CK.x * 1.2; a = mix(a, MCY * 0.7, CK.x * 0.5); e += MCY * CK.x * 0.25;
    if (zk > -0.5) {
      float in_ = 1.0 - smoothstep(-1.0, 0.4, zd); float gd = 0.0, dk = 0.0, upz = 0.0, gl = 0.0; float base = 6.0;
      vec3 st = mix(C3(150.0, 162.0, 214.0), C3(196.0, 204.0, 240.0), n2) * (0.9 + 0.12 * n3);
      if (zk < 0.5) {
        // แท่นสปิริต: แผ่นมุกเงิน ขอบเงิน + เส้นแสงฟ้า · กลาง = สามเหลี่ยมที่เป็นไปไม่ได้ฝังเงิน/ม่วง · วงคลื่นภาพลวงแผ่สองข้าง (ลายเรียบ)
        base = 8.0; upz = 1.0 - smoothstep(-13.0, -11.6, zd); gd = line(zd + 15.0, 2.0); gl = line(zd + 21.0, 2.4);
        float R = min(zh.y * 0.7, 70.0); float face, seam; float pr = penrose(zp, R, face, seam); float pin = 1.0 - smoothstep(-0.6, 0.6, pr);
        vec3 fc = face < 0.5 ? C3(150.0, 120.0, 240.0) : face < 1.5 ? C3(100.0, 160.0, 240.0) : C3(196.0, 176.0, 255.0);
        st = mix(st, fc, pin * 0.92); gd = max(gd, max(line(pr, 1.6), seam));
        float rr = length(zp * vec2(0.6, 1.0)); float ring = line(fract(rr / 18.0) - 0.5, 0.08) * step(R * 0.9, length(zp)) * step(zd, -26.0) * (1.0 - smoothstep(zh.x * 0.5, zh.x * 0.95, abs(zp.x)));
        gl = max(gl, ring * 0.5);
      } else if (zk < 1.5) {
        // ลานเน็กซัส: ข้าวหลามตัดกระจกสะท้อนกลับด้าน (ลายสีรุ้งสลับ)
        base = 6.5; upz = (1.0 - smoothstep(-9.0, -7.8, zd)) * -0.4; gd = line(zd + 9.0, 1.8); gl = line(zd + 13.0, 1.8);
        vec2 dq = vec2(zp.x / 22.0 + zp.y / 16.0, zp.x / 22.0 - zp.y / 16.0); vec2 di = floor(dq), df = fract(dq); float inner = step(zd, -14.0);
        st = mix(st, mix(msil(0.6), irid(h21(di) * 0.6 + 0.2) * 0.5 + 0.45, mod(di.x + di.y, 2.0) * 0.6), inner);
        float ed = min(min(df.x, 1.0 - df.x), min(df.y, 1.0 - df.y)); gd = max(gd, (1.0 - smoothstep(0.02, 0.06, ed)) * inner * 0.6);
      } else if (zk < 2.5) {
        // นอกมือ: พระจันทร์เสี้ยว + ดาวฝังเงิน บนพื้นม่วงอ่อน
        upz = 1.0 - smoothstep(-8.0, -6.8, zd); gd = line(zd + 10.0, 1.8); gl = line(zd + 14.0, 1.6); float R = min(zh.x, zh.y); float inner = step(zd, -13.0);
        st = mix(st, mix(C3(150.0, 130.0, 220.0), C3(190.0, 176.0, 240.0), n2), inner * 0.8);
        float moon = max(length(zp) - R * 0.42, -(length(zp - vec2(R * 0.16, R * 0.1)) - R * 0.36)); gd = max(gd, (1.0 - smoothstep(-0.6, 0.6, moon)) * inner);
        for (int i = 0; i < 3; i++) { vec2 sp = zp - (h22(vec2(float(i), 5.0)) - 0.5) * R * 1.1; float s4 = abs(sp.x) * abs(sp.y); gd = max(gd, (1.0 - smoothstep(4.0, 9.0, s4 + dot(sp, sp) * 0.6)) * inner); }
      } else if (zk < 3.5) {
        // เพลง: วงคลื่นเสียงซ้อน (ระลอกภาพลวง) + ตัวโน้ตสลักเงิน
        upz = 1.0 - smoothstep(-8.0, -6.8, zd); float r = length(zp), R = min(zh.x, zh.y); gd = line(zd + 6.0, 2.0); gl = line(zd + 11.0, 1.6);
        for (int i = 1; i <= 4; i++) gl = max(gl, line(r - R * (0.16 + 0.15 * float(i)) - sin(atan(zp.y, zp.x) * 6.0) * R * 0.02, 2.0) * (1.0 - 0.15 * float(i)));
        float note = min(length((zp - vec2(-R * 0.06, -R * 0.08)) * vec2(1.0, 1.4)) - R * 0.09, max(abs(zp.x - R * 0.02) - 1.4, abs(zp.y - R * 0.12) - R * 0.2)); gd = max(gd, 1.0 - smoothstep(-0.5, 0.5, note));
      } else {
        base = 4.5; upz = 1.0 - smoothstep(-5.5, -4.4, zd); gd = line(zd + 2.6, 1.4);
      }
      float rimG = line(zd + 3.0, 2.4); gl = max(gl, rimG);
      float ck = CK.x; st *= (1.0 - 0.45 * dk) * (1.0 - 0.45 * ck) * (0.84 + 0.16 * smoothstep(0.0, -4.0, zd));
      st = mix(st, msil(sat(0.6 + n2 * 0.4)), gd * 0.92); st = mix(st, mix(MCY, MVI, smoothstep(-1.0, 1.0, sin(zp.x * 0.01 + zp.y * 0.02))), gl * 0.75);
      a = mix(a, st, in_); e = e * (1.0 - in_ * 0.7) + mix(MCY, MVI, 0.3) * gl * 0.45 * in_;
      h = mix(h, LIFT + base + upz * 5.0 - dk * 1.5 + gd * 0.5 - ck * 2.0 - smoothstep(-2.5, 0.0, zd) * 1.4 + n3 * 0.3, in_); a *= mix(1.0, 0.75, (1.0 - in_) * smoothstep(9.0, 0.0, zd));
    }
  } else {
    // นอกแอ่ง (ในสนามต่ำกว่านอกสนาม): แนวแท่งผลึกปริซึมสูงล้อมรอบ (0–34) → ที่ราบผลึกมุกสูงกว่าลาน (34+) มีกอผลึกใหญ่ · รอยแตกเผยแสงท้องฟ้าความฝัน
    const float PLAT = 44.0;
    // รอบนอก (เจ้าของโปรเจกต์ 2026-12-22: "รอบนอกยังว่าง" · รอบ 3: กระจกใส): แผ่นกระจกหกเหลี่ยมใสสีรุ้งลอยเป็นขั้นไต่ขึ้นสู่ท้องฟ้า
    // เห็นท้องฟ้าความฝันทะลุผ่านแผ่น (สีแผ่น = ท้องฟ้าใต้แผ่น + เหลือบรุ้ง) ขอบบางสว่าง · ยิ่งห่างแอ่งยิ่งสูง
    vec3 rem; vec3 sky = dream(l * 0.7 + 40.0, rem);
    a = sky * 0.72; h = LIFT + 6.0; e = rem * 0.8;
    vec2 hq = l / 30.0; vec2 hr = vec2(1.0, 1.7320508); vec2 ha = mod(hq, hr) - hr * 0.5, hb = mod(hq - hr * 0.5, hr) - hr * 0.5; vec2 hg = dot(ha, ha) < dot(hb, hb) ? ha : hb; vec2 hid = hq - hg;
    float hx = max(abs(hg.x) * 0.5 + abs(hg.y) * 0.866, abs(hg.x)); float r1 = h21(floor(hid * 2.0 + 0.5) + 7.0), r2 = h21(floor(hid * 2.0 + 0.5) + 19.0);
    float cd = pit(hid * 30.0);
    float tile = (1.0 - smoothstep(0.40, 0.43, hx)) * step(0.12, r1) * smoothstep(60.0, 80.0, cd);
    if (tile > 0.0) {
      float edge = 1.0 - smoothstep(0.035, 0.07, 0.43 - hx);
      vec3 tc = sky * 1.08 + irid(r2 + hx * 0.8 + n2 * 0.3) * 0.22 + vec3(0.05);
      tc = mix(tc, mix(vec3(1.0), irid(r2 * 2.0 + 0.2), 0.3), edge * 0.85);
      a = mix(a, tc, tile); h = mix(h, PLAT - 6.0 + min(cd - 60.0, 120.0) * 0.12 + r1 * 10.0 + edge * 0.8, tile);
      e = mix(e, rem * 0.6 + irid(r2 + 0.1) * edge * 0.35 + mix(MCY, MVI, r2) * 0.05, tile);
    }
    // กรอบกระจกซ้อนมิติ (รอบ 3: ใสจริง): กรอบหกเหลี่ยม 4 ชั้นหมุนเหลื่อมกัน แต่ละกรอบเป็นบันไดไม่รู้จบ 16 ขั้น (กรอบติดกันไต่สวนทิศ)
    // เนื้อกรอบ = กระจกใส เห็นท้องฟ้าด้านล่างทะลุ + เหลือบรุ้ง · ขอบเงินบางสว่างเหลือบสีรุ้งตามมุม · รอยต่อขั้นเป็นเส้นแสง
    // พื้นระหว่างกรอบ = กระจกเงา มีเงาสะท้อนกลับหัวของขอบกรอบ (จาง ๆ เลื่อนออกด้านนอก)
    if (d < 76.0) {
      vec3 gem2; vec3 gsky = dream(vec2(l.x, -l.y) * 0.6 + 120.0, gem2);
      float gapOn = 1.0 - smoothstep(68.0, 76.0, d);
      a = mix(a, gsky * 0.82, gapOn); h = mix(h, LIFT + 6.0, gapOn); e = mix(e, gem2 * 0.8, gapOn);
      float shade = 0.0, refl = 0.0; vec3 reflC = vec3(0.0);
      for (int k = 0; k < 4; k++) {
        float fk = float(k); float ang = (fk - 1.5) * 0.035 * (mod(fk, 2.0) < 0.5 ? 1.0 : -1.0);
        vec2 rl = rot(ang) * l; float dk = hexD(rl) - (11.0 + fk * 17.0);
        float an = atan(rl.y, rl.x) / 6.2831853 + 0.5;
        // เงาสะท้อนกลับหัว: ขอบกรอบปรากฏซ้ำจาง ๆ เลื่อนออกด้านนอก 9 หน่วย
        float rd = abs(dk - 9.0); float rr2 = (1.0 - smoothstep(5.6, 7.4, rd)) * (1.0 - (1.0 - smoothstep(4.0, 5.6, rd)));
        refl = max(refl, rr2); reflC = irid(an * 3.0 + fk * 0.2) * 0.6 + 0.4;
        shade = max(shade, (1.0 - smoothstep(0.0, 8.0, dk - 7.0)) * step(7.0, dk) * 0.35);
        float band = 1.0 - smoothstep(6.8, 7.8, abs(dk));
        if (band > 0.0) {
          float dir = mod(fk, 2.0) < 0.5 ? 1.0 : -1.0; float u = fract(an * dir + fk * 0.13);
          float stepI = floor(u * 16.0); float sf = fract(u * 16.0); float seam = 1.0 - smoothstep(0.0, 0.05, sf);
          float rim = (1.0 - smoothstep(0.9, 2.0, 7.0 - abs(dk))) * band;                   // ขอบบางสองข้าง
          vec3 under; vec3 below = dream(l * 0.7 + 40.0 + vec2(0.0, 18.0), under);            // ท้องฟ้าใต้กรอบ (เห็นทะลุ)
          vec3 glass = below * 1.12 + irid(an * 2.0 + fk * 0.25 + stepI / 16.0) * 0.18 + vec3(0.06, 0.07, 0.1);
          vec3 rimC = mix(vec3(1.0), irid(an * 4.0 + fk * 0.3), 0.4);
          vec3 fc = mix(glass, rimC, rim); fc = mix(fc, vec3(1.0), seam * 0.75);
          float base = LIFT + 12.0 + fk * 8.0 + stepI * 1.1;
          a = mix(a, fc, band); h = mix(h, base + rim * 2.5 + seam * 0.4, band);
          e = mix(e, under * 0.5 + rimC * rim * 0.45 + vec3(1.0) * seam * 0.4 + mix(MCY, MVI, fk / 3.0) * 0.06, band);
          shade = 0.0; refl = 0.0;
        }
      }
      a *= 1.0 - shade * gapOn; a = mix(a, reflC, refl * 0.35 * gapOn); e += reflC * refl * 0.12 * gapOn;
      float trim = line(d - 1.0, 2.0); a = mix(a, msil(0.9), trim * 0.9); e += MCY * trim * 0.3;
    }
    // ริมภาพ (ไม่ลาดลง): แถบริมภาพเป็นที่ราบผลึกมุกเรียบ · ส่วนที่ฉายเลยขอบยืดจากแถวริมสุด = พื้นราบต่อไป (ในเกมอยู่นอกจอ)
    { vec2 eu = min(vUv, 1.0 - vUv) * uSpan / uS; float eb = min(eu.x, eu.y); float fe = smoothstep(8.0, 34.0, eb);
      h = mix(PLAT + 2.0, h, fe); a = mix(msil(0.6 + 0.2 * n3), a, fe); e *= fe; }
  }
}`,
  // ---------------------------------------------------------------- 14 เมืองดิสโทเปีย (Dystopian City: เมืองเปียกฝนยามค่ำ คอนกรีตเปียก แอ่งน้ำสะท้อนนีออนแดง/ม่วง · แบริเออร์แตกเหล็กเส้นโผล่ · ตึกสูง · ของลอย = โดรน arenaProps.ts)
  14: /* glsl */ `
// ขอบหลุมระเบิดกลางเมือง (เจ้าของโปรเจกต์ 2026-12-22: แต่ละธีมมีรูปทรงขอบของตัวเอง): รูปทรงอิสระหักเหลี่ยมแบบคอนกรีตแตก
// = min(กรอบครอบช่อง, ก้อนหลุม + noise ความถี่ต่ำ + เหลี่ยมจาก voronoi) · ช่องอยู่ในลานเสมอ
float pit(vec2 l) {
  float core = sdB(l, uHalf + vec2(26.0, 20.0)) - 4.0;
  float blob = sdR(l, uHalf + vec2(84.0, 66.0), 120.0) + (fbm(l * 0.007 + 8.0) - 0.5) * 80.0 + (voro(l / 46.0).z - 0.5) * 22.0;
  return min(core, blob);
}
#define DCR C3(255.0, 40.0, 70.0)
#define DVI C3(150.0, 60.0, 255.0)
vec3 conc(float n) { return mix(C3(26.0, 25.0, 30.0), C3(74.0, 72.0, 80.0), sat(n)); }
vec3 steel(float n) { return mix(C3(40.0, 42.0, 50.0), C3(110.0, 114.0, 126.0), sat(n)); }
// แอ่งน้ำบนพื้นเปียก: คืนความเข้มแอ่ง (0–1) · ref = แสงนีออนสะท้อนเป็นเส้นยาวแนวตั้ง
float puddle(vec2 l, out vec3 ref) {
  float m = smoothstep(0.56, 0.64, fbm(l * 0.012 + 40.0) + (vn(l * 0.08) - 0.5) * 0.06);
  float st = pow(vn(vec2(l.x * 0.06, l.y * 0.006) + 9.0), 3.0); float st2 = pow(vn(vec2(l.x * 0.045 + 30.0, l.y * 0.005)), 4.0);
  ref = (DCR * st * 0.9 + DVI * st2 * 0.8) * m;
  return m;
}
// แผ่นเหล็กลายกันลื่น (diamond plate)
float plate(vec2 p) { vec2 q = mod(p, 12.0) - 6.0; vec2 r = rot(0.785) * (q - vec2(sign(q.x) * 0.0, 0.0)); float a = length(r * vec2(1.0, 3.0)) - 2.6; vec2 q2 = mod(p + 6.0, 12.0) - 6.0; vec2 r2 = rot(-0.785) * q2; float b = length(r2 * vec2(1.0, 3.0)) - 2.6; return min(a, b); }
// ตึกรอบนอก: ตารางบล็อก · x = ระยะถึงขอบตึก (ลบ = ในตึก) · y = ความสูง · z = เลขสุ่ม · w = สภาพ (> 0.82 = หลังคาพัง)
vec4 tower(vec2 l, out vec2 tp) {
  vec2 C = vec2(150.0, 140.0); vec2 g = floor(l / C); vec2 r = h22(g + 61.0); vec2 c = (g + 0.5) * C + (r - 0.5) * 24.0; vec2 hs = vec2(44.0 + r.x * 22.0, 40.0 + r.y * 20.0);
  tp = l - c; float d = sdB(tp, hs); return vec4(d, 40.0 + h21(g + 7.0) * 46.0, h21(g + 3.0), h21(g + 19.0));
}
void surf(vec2 l, out float h, out vec3 a, out vec3 e) {
  e = vec3(0.0);
  float d = pit(l); bool I = d < 0.0;
  float zd = 1e4; float zk = -1.0; vec2 zp = vec2(0.0), zh = vec2(1.0);
  if (I) {
    vec2 p = l - uZone[0].xy; vec2 b = uZone[0].zw; float q;
    if (b.x > 1.0) { q = sdB(p, b) - 2.0; q = max(q, (abs(p.x) + abs(p.y) - b.x - b.y + 22.0) * 0.7071); if (q < zd) { zd = q; zk = 0.0; zp = p; zh = b; } }
    p = l - uZone[1].xy; b = uZone[1].zw; if (b.x > 1.0) { q = sdB(p, b) - 1.0; if (q < zd) { zd = q; zk = 1.0; zp = p; zh = b; } }
    p = l - uZone[2].xy; b = uZone[2].zw; if (b.x > 1.0) { q = sdOct(p * vec2(min(b.x, b.y) / b.x, min(b.x, b.y) / b.y), min(b.x, b.y)); q = max(q, sdB(p, b)); if (q < zd) { zd = q; zk = 2.0; zp = p; zh = b; } }
    p = l - uZone[3].xy; b = uZone[3].zw; if (b.x > 1.0) { q = length(p) - min(b.x, b.y); if (q < zd) { zd = q; zk = 3.0; zp = p; zh = b; } }
    for (int i = 0; i < 6; i++) { vec4 s = uSlots[i]; if (s.z < 1.0) continue; q = sdB(l - s.xy, s.zw + 5.0) - 1.0; if (q < zd) { zd = q; zk = 4.0; zp = l - s.xy; zh = s.zw; } }
  }
  vec3 CK = crack3(l, I ? vec4(zk * 130.0 + 20.0, 90.0, 1.2, 0.26) : vec4(0.0, 40.0, 1.6, 0.4), vec4(0.0), vec4(0.0));
  float n1 = fbm(l * 0.008 + 3.0), n2 = fbm(l * 0.045), n3 = fbm(l * 0.24);
  vec3 ref;
  if (I) {
    // พื้นคอนกรีตเปียก: แผ่นใหญ่ รอยต่อ คราบน้ำมัน · แอ่งน้ำสะท้อนนีออน · เส้นทาสีแดงซีดแบบพื้นโรงงาน
    vec2 bs = vec2(120.0, 80.0); vec2 bi = floor(l / bs), bf = fract(l / bs) * bs; float jd = min(min(bf.x, bs.x - bf.x), min(bf.y, bs.y - bf.y)); float jt = smoothstep(0.8, 2.4, jd);
    a = conc(0.35 + 0.3 * n2 + h21(bi) * 0.2) * (0.8 + 0.3 * n3) * (0.45 + 0.55 * jt); h = 1.0 + jt * 1.2 + n3 * 0.5 - CK.x * 1.4; a *= 1.0 - 0.5 * CK.x;
    float oil = smoothstep(0.62, 0.72, fbm(l * 0.03 + 7.0)); a = mix(a, a * 0.5 + (vec3(0.5) + 0.5 * cos(6.28 * (n3 + vec3(0.0, 0.33, 0.67)))) * 0.04, oil * 0.6);
    float paint = line(abs(l.x) - uHalf.x * 0.92, 5.0) * smoothstep(0.3, 0.6, fbm(l * 0.05 + 3.0)); a = mix(a, C3(150.0, 140.0, 110.0), paint * 0.25);
    float pm = puddle(l, ref); a = mix(a, C3(8.0, 8.0, 14.0) + ref * 0.5, pm * 0.85); e += ref * 0.35; h -= pm * 0.6;
    if (zk > -0.5) {
      float in_ = 1.0 - smoothstep(-1.0, 0.4, zd); float gd = 0.0, dk = 0.0, upz = 0.0, neon = 0.0; float base = 6.0;
      float pl = plate(zp); vec3 st = steel(0.3 + 0.3 * n2) * (0.85 + 0.25 * n3) * (1.0 + (1.0 - smoothstep(-0.4, 0.4, pl)) * 0.3);
      float rust = smoothstep(0.66, 0.8, fbm(zp * 0.03 + 5.0)); st = mix(st, C3(70.0, 46.0, 34.0), rust * 0.3);
      if (zk < 0.5) {
        // แท่นสปิริต: แผ่นเหล็กกันลื่น ขอบแดงเข้ม · กลาง = ตราเฟืองหักเส้นนีออน (ลายเรียบ) · แถบเตือนจาง ๆ สองข้าง
        base = 8.0; upz = 1.0 - smoothstep(-12.0, -10.6, zd); gd = line(zd + 14.0, 2.0); neon = line(zd + 19.0, 2.6);
        float R = min(zh.y * 0.62, 66.0); float r = length(zp), an = atan(zp.y, zp.x);
        float tooth = step(0.5, fract(an / 6.2832 * 10.0)); float outerR = R * (0.78 + 0.14 * tooth); float broke = step(0.1, abs(fract(an / 6.2832 + 0.07) - 0.5));
        float band = step(R * 0.5, r) * step(r, outerR) * broke; st = mix(st, steel(0.62 + 0.2 * n3) * (0.85 + 0.2 * tooth), band); gd = max(gd, line(r - outerR, 1.6) * broke); dk = max(dk, line(r - R * 0.5, 1.4) * broke);
        neon = max(neon, line(r - R * 0.42, 2.0) * broke);
        float slash = line((rot(0.6) * zp).x, 3.0) * step(r, R * 0.75);
        neon = max(neon, slash); st = mix(st, C3(14.0, 12.0, 18.0), (1.0 - smoothstep(R * 0.42, R * 0.46, r)) * 0.7);
        float chev = step(0.5, fract((zp.x + zp.y) / 16.0)) * step(zh.x - 40.0, abs(zp.x)) * step(zd, -20.0); st = mix(st, mix(C3(30.0, 28.0, 32.0), C3(120.0, 24.0, 38.0), chev), step(zh.x - 40.0, abs(zp.x)) * step(zd, -20.0) * 0.5);
      } else if (zk < 1.5) {
        // ลานเน็กซัส: ตะแกรงระบายอากาศ (ร่องขนาน) ไฟม่วงลอดจากใต้
        base = 6.5; upz = (1.0 - smoothstep(-9.0, -7.8, zd)) * -0.4; gd = line(zd + 8.0, 1.8); neon = line(zd + 12.0, 1.8);
        float slot = step(abs(fract(zp.x / 9.0) - 0.5) * 9.0, 2.0) * step(zd, -15.0); st = mix(st, C3(8.0, 6.0, 14.0), slot); e += DVI * slot * 0.25 * in_; dk = max(dk, slot * 0.3);
      } else if (zk < 2.5) {
        // นอกมือ: แผ่นหกเหลี่ยมยึดน็อต + บั้งเตือนแดง
        upz = 1.0 - smoothstep(-8.0, -6.8, zd); gd = line(zd + 9.0, 1.8); neon = line(zd + 13.0, 1.8); float R = min(zh.x, zh.y);
        vec2 hp = abs(zp); float hx = max(hp.x * 0.866 + hp.y * 0.5, hp.y); gd = max(gd, line(hx - R * 0.5, 1.6));
        for (int i = 0; i < 6; i++) { vec2 q2 = rot(float(i) * 1.0472) * zp; gd = max(gd, 1.0 - smoothstep(1.6, 2.6, length(q2 - vec2(0.0, R * 0.6)))); }
        float ch = line(abs(zp.x) * 0.8 - zp.y - R * 0.05, 3.0) * step(abs(zp.x), R * 0.3); float ch2 = line(abs(zp.x) * 0.8 - zp.y + R * 0.15, 3.0) * step(abs(zp.x), R * 0.3); neon = max(neon, max(ch, ch2));
      } else if (zk < 3.5) {
        // เพลง: ตะแกรงลำโพง (รูเจาะเรียงวง) ไฟม่วงวงใน
        upz = 1.0 - smoothstep(-8.0, -6.8, zd); float r = length(zp), R = min(zh.x, zh.y); gd = line(zd + 6.0, 2.0); neon = line(r - R * 0.3, 2.0);
        float ring = floor(r / 7.0); float an = atan(zp.y, zp.x); float cnt = max(6.0, ring * 6.0); float hole = 1.0 - smoothstep(1.4, 2.2, length(vec2(fract(r / 7.0) - 0.5, fract(an / 6.2832 * cnt) - 0.5) * vec2(7.0, r * 6.2832 / cnt)));
        st = mix(st, C3(6.0, 5.0, 10.0), hole * step(R * 0.36, r) * step(r, R * 0.8));
      } else {
        base = 4.5; upz = 1.0 - smoothstep(-5.5, -4.4, zd); gd = line(zd + 2.6, 1.4);
      }
      float rimN = line(zd + 3.0, 2.2); neon = max(neon, rimN);
      float flick = 0.75 + 0.25 * step(0.2, vn(zp * 0.02 + 3.0));
      float ck = CK.x; st *= (1.0 - 0.45 * dk) * (1.0 - 0.45 * ck) * (0.84 + 0.16 * smoothstep(0.0, -4.0, zd));
      st = mix(st, steel(0.75 + 0.2 * n3), gd * 0.85); st = mix(st, mix(DCR, C3(255.0, 150.0, 170.0), neon * 0.3), neon * 0.9 * flick);
      a = mix(a, st, in_); e = e * (1.0 - in_ * 0.8) + DCR * neon * 0.6 * flick * in_;
      h = mix(h, base + upz * 5.0 - dk * 1.5 + gd * 0.5 - ck * 2.0 - smoothstep(-2.5, 0.0, zd) * 1.4 + n3 * 0.3, in_); a *= mix(1.0, 0.7, (1.0 - in_) * smoothstep(9.0, 0.0, zd));
    }
  } else {
    // นอกหลุม (ในสนามต่ำกว่านอกสนาม): ผนังหลุม = แผ่นคอนกรีตแตกยกตัวเอียงขึ้นเป็นสันปากหลุม (0–40) → ระดับถนนเมือง ST (สูงกว่าลาน)
    const float ST = 34.0;   // ระดับถนน = สันปากหลุม (เจ้าของโปรเจกต์ 2026-12-22: ยกพื้นนอกหลุมให้เท่าขอบสนาม)
    // ถนนเปียก: แอ่งน้ำสะท้อนนีออน · รอยร้าวแตกแผ่ออกจากหลุม
    a = conc(0.15 + 0.2 * n2) * (0.8 + 0.3 * n3); h = ST;
    float pm = puddle(l + 77.0, ref); a = mix(a, C3(6.0, 6.0, 12.0) + ref * 0.55, pm * 0.85); e += ref * 0.4;
    vec4 cr = voro(warp(l, 0.02, 10.0) / 34.0); float crk = (1.0 - smoothstep(0.01, 0.04, cr.x)) * (1.0 - smoothstep(40.0, 140.0, d)); a = mix(a, C3(8.0, 7.0, 10.0), crk * 0.8); h -= crk * 2.0;
    // ตึกสูง: หลังคาคอนกรีต ขอบหลังคา เครื่องปรับอากาศ เสาอากาศไฟแดง · บางตึกหลังคาพังเห็นโครงเหล็ก · ป้ายนีออน
    vec2 tp; vec4 tw = tower(l, tp);
    if (tw.x < 0.0 && d > 90.0) {
      float H = max(tw.y, ST + 14.0); float edgeR = 1.0 - smoothstep(2.0, 5.0, -tw.x);
      vec3 roof = conc(0.3 + 0.25 * tw.z + n3 * 0.2) * (0.75 + 0.25 * vn(tp * 0.1));
      vec2 ac = mod(tp + 8.0, 22.0) - 11.0; float acb = step(max(abs(ac.x), abs(ac.y)), 5.0) * step(0.55, h21(floor((tp + 8.0) / 22.0) + tw.z * 9.0)) * step(-tw.x, 40.0) * step(6.0, -tw.x);
      roof = mix(roof, steel(0.5), acb); float hh = H + acb * 4.0 + edgeR * 2.0;
      roof = mix(roof, conc(0.55), edgeR);
      float ant = (1.0 - smoothstep(1.2, 2.4, length(tp - vec2(10.0, -8.0) * (tw.z - 0.5) * 3.0))) * step(0.4, tw.z); roof = mix(roof, C3(255.0, 40.0, 60.0), ant); hh += ant * 14.0; e = DCR * ant * 1.2;
      a = roof; h = min(hh, 71.0);
    } else if (tw.x < 6.0 && d > 90.0) {
      float sign2 = step(0.55, h21(floor(tp / 18.0) + tw.z)) * (1.0 - smoothstep(0.0, 6.0, tw.x)); vec3 nc = mix(DVI, DCR, step(0.5, tw.z));
      a = mix(a, nc, sign2 * 0.8); e += nc * sign2 * 0.7; a *= 0.6;
    }
    // รั้วตาข่าย + เสาไฟเตือนแดงทุก 88 บนถนนรอบปากหลุม
    float s = along(l);
    { float fd2 = abs(d - 54.0); float mesh = max(line(fract((s + d) / 5.0) - 0.5, 0.12), line(fract((s - d) / 5.0) - 0.5, 0.12)) * step(fd2, 1.5) * step(0.25, h11(floor(s / 60.0) + 4.0));
      a = mix(a, steel(0.4), mesh * 0.7); h = max(h, ST + mesh * 12.0);
      float ps = (fract(s / 88.0) - 0.5) * 88.0; vec2 pq = vec2(ps, d - 54.0); float post = 1.0 - smoothstep(1.4, 2.4, length(pq)); float lamp = 1.0 - smoothstep(0.0, 1.6, length(pq));
      a = mix(a, steel(0.3), post); h = max(h, ST + post * 26.0); a = mix(a, DCR, lamp); e += DCR * (lamp * 1.4 + exp(-dot(pq, pq) / 300.0) * 0.25); }
    // ผนังหลุม: แผ่นคอนกรีตแตกเป็นก้อน ยกตัวเอียงขึ้นตามระยะ → สันปากหลุมสูงกว่าถนน · ร่องระหว่างก้อนลึกมืด บางร่องเรืองแดง (ไฟยังคุ) · เหล็กเส้นโผล่ที่ขอบก้อน · เขม่าไหม้ด้านในหลุม
    if (d < 46.0) {
      vec4 sv = voro(warp(l, 0.025, 6.0) / 21.0); float k = sat(d / 36.0); float gap = 1.0 - smoothstep(0.02, 0.07, sv.x);
      float lift = mix(5.0, ST, pow(k, 0.85)) + (sv.w - 0.5) * 9.0 + smoothstep(0.05, 0.4, sv.x) * 3.0;   // ก้อนยกเอียง: กลางก้อนนูน
      vec3 sc = conc(0.32 + sv.z * 0.35 + n3 * 0.2) * (0.65 + 0.35 * smoothstep(0.02, 0.25, sv.x));
      sc = mix(sc, C3(18.0, 14.0, 16.0), (1.0 - k) * 0.55);                                                     // เขม่าไหม้ใกล้ก้นหลุม
      float paint = step(0.94, sv.z) * line(fract((l.x + l.y) / 9.0) - 0.5, 0.25) * step(0.1, sv.x);           // เศษเส้นจราจรเหลืองบนแผ่นถนนที่ยกขึ้น
      sc = mix(sc, C3(170.0, 150.0, 60.0) * 0.7, paint * 0.5);
      float rb = line(fract(atan(l.y, l.x) * 40.0) - 0.5, 0.2) * (1.0 - smoothstep(0.02, 0.06, sv.x)) * step(0.5, sv.w);   // เหล็กเส้นโผล่ตามรอยแตก
      vec3 wc = mix(sc, C3(8.0, 6.0, 8.0), gap * 0.85); wc = mix(wc, C3(110.0, 56.0, 34.0), rb);
      float wh = lift - gap * 10.0 + rb * 7.0;
      float hot = gap * step(0.72, sv.z) * (1.0 - k * 0.5);
      float blend = 1.0 - smoothstep(38.0, 46.0, d + (sv.w - 0.5) * 6.0);                                        // ขอบปากหลุมหยักต่อกับถนน
      a = mix(a, wc, blend); h = mix(h, wh, blend); e = mix(e, DCR * hot * 0.55 + C3(255.0, 120.0, 40.0) * hot * 0.2, blend);
      float trim = line(d - 1.0, 2.0); a = mix(a, steel(0.6), trim * 0.6);
    }
    // ริมภาพ (ไม่ลาดลง): แถบริมภาพเป็นถนนเรียบ · ส่วนที่ฉายเลยขอบยืดจากแถวริมสุด = พื้นราบต่อไป (ในเกมอยู่นอกจอ)
    { vec2 eu = min(vUv, 1.0 - vUv) * uSpan / uS; float eb = min(eu.x, eu.y); float fe = smoothstep(8.0, 34.0, eb);
      h = mix(ST, h, fe); a = mix(conc(0.18 + 0.1 * n3), a, fe); e *= fe; }
  }
}`,
};

/**
 * ผิวคำนวณครั้งเดียว ได้ทั้งความสูง/สี/แสง: อัดลงภาพเดียว (RGBA32UI) แล้วแกะเป็น 3 ภาพด้วย shader เล็ก ๆ = เบากว่าคำนวณผิว 3 รอบ ~3 เท่า (เครื่องสเปกต่ำ)
 * ห้ามใช้หลายปลายทางพร้อมกัน (MRT): Windows แปล shader ใหม่ตอนวาดครั้งแรก = ภาพค้าง ~3 วิ (วัดแล้ว 2026-12-21)
 */
const UNPACK_FRAG = /* glsl */ `
precision highp float; precision highp int; precision highp usampler2D;
layout(location = 0) out highp vec4 o0;
uniform usampler2D uP; uniform int uPart;
void main() {
  uvec4 q = texelFetch(uP, ivec2(gl_FragCoord.xy), 0);
  o0 = uPart == 0 ? vec4(uintBitsToFloat(q.x), uintBitsToFloat(q.w), 0.0, 1.0) : vec4(vec3((uvec3(uPart == 1 ? q.y : q.z) >> uvec3(0u, 8u, 16u)) & 255u) / 255.0, uPart == 1 ? float(q.y >> 24) / 255.0 : 1.0);
}`;
const surfFrag = (id: number) => /* glsl */ `${COMMON}
layout(location = 0) out highp uvec4 o0; uint pack8(vec3 v) { uvec3 q = uvec3(clamp(v, 0.0, 1.0) * 255.0 + 0.5); return q.x | (q.y << 8) | (q.z << 16); }
float FAC = 0.0;   // หน้าตึกมีหน้าต่าง: 0 ไม่มี · 0.5 ไฟส้ม · 1 ไฟฟ้า (SHADE_FRAG วาดหน้าต่างบนผนังชัน)
${SURF_LIB}${SURF[id] ?? SURF[0]}${wreckGlsl(id)}
float fin(float x) { return ((floatBitsToUint(x) >> 23u) & 255u) == 255u ? 0.0 : x; }
void main() {
  vec2 l = (uOrigin + vUv * uSpan - uCtr) / uS * uSign;
  float h; vec3 a; vec3 e;
  // พัง: อ่านลายของธีมจากตำแหน่งที่ชิ้นพื้นเลื่อนไป แล้วแก้ความสูง/สี
  vec2 l0 = l; if (uHitN > 0) l0 = breakAt(l);
  surf(l0, h, a, e);
  if (uHitN > 0) wreck(l, h, a, e);
  // รางหินแบ่งสองฝั่ง: พาดตลอดแนวตามระดับพื้น
  float r = abs(l.y);
  if (r < 7.0) {
    float id; float j = joint(l.x, 150.0, 4.0, id); float t = smoothstep(0.3, 1.6, j);
    h += (1.0 - smoothstep(4.0, 6.0, r)) * (4.0 - 2.0 * (1.0 - t)); 
    a = mix(a, uRail * (0.72 + 0.5 * fbm(l * vec2(0.03, 0.2))) * (0.5 + 0.5 * t), 1.0 - smoothstep(4.4, 6.0, r)); e *= smoothstep(4.0, 7.0, r);
  }
  float in_ = 1.0 - smoothstep(-0.5, 0.5, pit(l));
  // กันค่าเสีย (NaN จาก pow/sqrt ค่าติดลบในลายบางธีม): จุดเดียวลามทั้งภาพตอนย่อภาพ (mipmap) = พื้นหายทั้งแผ่น
  // (isnan ถูกตัดทิ้งบน D3D: ตรวจจากบิตเลขชี้กำลังแทน)
  h = fin(h); a = vec3(fin(a.x), fin(a.y), fin(a.z)); e = vec3(fin(e.x), fin(e.y), fin(e.z));
  o0 = uvec4(floatBitsToUint(h), pack8(a) | (uint(clamp(FAC, 0.0, 1.0) * 255.0 + 0.5) << 24), pack8(e), floatBitsToUint(in_));
}`;

/**
 * ระดับอ้างอิงของการฉาย (หน่วยความสูงของธีม) = ความสูงพื้นในช่องข้าง (เด็ค/แทรช/ไลฟ์ ฯลฯ) → ภาพพื้นตรงช่องอยู่ตรงกับกล่องบนกระดานพอดี
 * (เจ้าของโปรเจกต์เห็น 2026-12-22: ธีมที่ลานยกสูง 22 หน่วย ทั้งลานเลื่อนขึ้นจากกล่องจริง ~15–20px · ธีมอื่น ~5px)
 * ของสูงกว่านี้เลื่อนขึ้น / ต่ำกว่า (ห้วงอวกาศ ทะเลลาวา เหว) เลื่อนลง · ใช้ใน SHADE_FRAG และ arenaProps.ts
 */
export function arenaRef(shader: number): number {
  return shader === 9 || shader === 11 || shader === 12 || shader === 13 ? 31 : shader === 10 || shader === 6 || shader === 7 || shader === 8 ? 16 : 9;
}

const SHADE_FRAG = /* glsl */ `${COMMON}
uniform float uOut;
uniform vec2 uRef;    // ระดับอ้างอิงของการฉาย (ฝั่งบน, ล่าง) · arenaRef()   // 0 = ภาพลงแสงแล้ว · 1 = แสงในตัว
varying vec2 vUv;
uniform sampler2D uH;
uniform sampler2D uA;
uniform sampler2D uE;
uniform vec2 uOrigin;
uniform vec2 uSpan;
uniform float uS;
uniform vec2 uCtr;
uniform vec2 uHalf;
uniform vec3 uSunT; uniform vec3 uSunB;   // สีแสงหลัก (ฝั่งบน / ล่าง)
uniform vec3 uAmbT; uniform vec3 uAmbB;   // แสงรอบทิศ
uniform vec2 uShadow;                     // ความเข้มเงา (ฝั่งบน, ล่าง) 0–1
uniform vec3 uFogT; uniform vec3 uFogB;   // สีที่ขอบจอกลืนไป
uniform int uSteps;                       // 73 = ถึงพื้น 0 · มากกว่า = ลงไปถึงก้นหลุม (สนามพัง)
#define HM 72.0
float H(vec2 uv) { return texture2D(uH, uv).r; }
void main() {
  vec2 k = uS / uSpan;                    // หน่วยของธีม → uv
  vec2 p = uOrigin + vUv * uSpan;
  vec2 l = (p - uCtr) / uS;
  // มองจากฝั่งผู้เล่น: ของสูงเลื่อนขึ้นบน และแผ่ออกจากกลางจอ → ไล่ตามรังสีจากสูงลงต่ำจนชนพื้นผิว
  vec2 V = vec2(l.x / uHalf.x * 0.42, -0.72);
  float ref = mix(uRef.x, uRef.y, smoothstep(-3.0, 3.0, l.y));
  float z = HM, pz = HM, ph = 0.0, hh = 0.0;
  for (int i = 0; i < uSteps; i++) {
    hh = H(vUv - V * (z - ref) * k);
    if (hh >= z) break;
    pz = z; ph = hh; z -= 1.0;
  }
  float t = clamp((pz - ph) / max((pz - ph) + (hh - z), 0.001), 0.0, 1.0);
  z = mix(pz, z, t);
  vec2 uv = vUv - V * (z - ref) * k;
  float h0 = H(uv);
  vec3 emis = texture2D(uE, uv).rgb;
  vec2 q = (uOrigin + uv * uSpan - uCtr) / uS;
  vec2 e = 1.2 * k;
  vec2 g = vec2(H(uv + vec2(e.x, 0.0)) - H(uv - vec2(e.x, 0.0)), H(uv + vec2(0.0, e.y)) - H(uv - vec2(0.0, e.y))) / 2.4;
  float steep = smoothstep(1.6, 4.0, length(g));
  if (uOut > 0.5) { gl_FragColor = vec4(emis, texture2D(uH, uv).g); return; }
  vec3 alb = texture2D(uA, uv).rgb;
  // หน้าผนัง: ชั้นหินแนวนอน + รอยขรุขระตามความสูง (สีบนภาพผิวถูกยืดตามแนวดิ่ง)
  vec3 winE = vec3(0.0);
  if (steep > 0.0) {
    vec2 tn = normalize(vec2(-g.y, g.x) + 1e-5); float s = dot(q, tn);
    float n = vn(vec2(s * 0.16, z * 0.45)) * 0.5 + vn(vec2(s * 0.5, z * 1.1)) * 0.3;
    vec4 top = texture2D(uA, uv + normalize(g + 1e-5) * 4.0 * k);
    alb = mix(alb, top.rgb * (0.62 + 0.62 * n), steep * 0.85);
    // หน้าตึก (ธง FAC จาก surf): แถวหน้าต่าง · บางบานไฟยังติด
    if (top.a > 0.2) {
      float fz = fract(z / 6.0), fs = fract(s / 7.0); vec2 wc = vec2(floor(s / 7.0), floor(z / 6.0));
      float win = step(0.30, fz) * step(fz, 0.78) * step(0.18, fs) * step(fs, 0.82);
      float hs = fract(sin(dot(wc, vec2(12.9898, 78.233))) * 43758.5453);
      float hb = fract(sin(dot(floor(wc / vec2(3.0, 2.0)), vec2(41.3, 17.9))) * 24634.63);
      float lit = win * step(0.58 - 0.22 * step(0.6, hb), hs);
      vec3 wcol = top.a > 0.75 ? vec3(0.30, 0.82, 1.0) : vec3(1.0, 0.60, 0.26);
      float st = steep * smoothstep(0.2, 0.5, top.a);
      // ผนังมืดกว่าดาดฟ้าชัด + ขอบพื้นแต่ละชั้นสว่าง = อ่านเป็นผนังตั้ง (ไม่กลืนกับดาดฟ้าจนดูเป็นทางลาด · เจ้าของโปรเจกต์ทัก 2026-12-22)
      alb *= mix(1.0, 0.46, st); alb = mix(alb, alb * 1.9, (1.0 - smoothstep(0.08, 0.16, fz)) * st);
      alb = mix(alb, alb * 0.32, win * st * 0.85);
      winE = wcol * lit * st * (0.55 + 0.45 * hs);
    }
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
  col += (alb + 0.06) * gl * 0.9 + winE;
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
// ช่วงสนามกำลังพัง (uAge > 0): ภาพเดิม → ภาพที่พังแล้ว ไล่ออกจากจุดที่โดน · แต่ละธีม (uHit.w) มีท่าของตัวเอง (BREAK_MS / BREAK_SPEED ใน fieldBreak.ts)
uniform float uAge;
uniform sampler2D uColor2;
uniform sampler2D uEmis2;
uniform vec4 uHit[4];     // จุดที่โดน (uv) · ความแรง · ธีม
uniform vec2 uPop[16];     // ต่อธีม: ระยะเวลา (วิ) · ความเร็วแนวพัง (หน่วย/วิ)
uniform float uMid;       // เส้นกลางสนาม (uv) · แนวพังไม่ข้ามไปฝั่งที่ไม่ได้โดน
uniform vec2 uUnits;      // ขนาดภาพเป็นหน่วยของธีม
float bh(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float bn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(bh(i), bh(i + vec2(1.0, 0.0)), f.x), mix(bh(i + vec2(0.0, 1.0)), bh(i + vec2(1.0, 1.0)), f.x), f.y); }
void breaking(inout vec3 col, inout vec3 em) {
  vec3 c2 = texture2D(uColor2, vUv).rgb, e2 = texture2D(uEmis2, vUv).rgb; vec2 l = vUv * uUnits;
  float chg = clamp(length(c2 - col) * 2.6 + length(e2 - em) * 1.4, 0.0, 1.0);   // จุดที่ภาพเปลี่ยนจริง = จุดที่พัง
  float best = -1e4; vec4 H = uHit[0]; float R = 0.0; int st = 0; vec2 T = vec2(1.0);
  for (int i = 0; i < 4; i++) {
    vec4 h = uHit[i]; if (h.z <= 0.0 || (h.y - uMid) * (vUv.y - uMid) < 0.0) continue;
    int s = int(h.w + 0.5); vec2 tm = uPop[s]; vec2 q = l - h.xy * uUnits; float r = length(q); float j = 0.0;
    if (s == 0) j = bn(l * 0.035) * 130.0; else if (s == 1) j = (bn(l * 0.02) - 0.3) * 190.0 + bn(l * 0.09) * 50.0; else if (s == 2) j = bh(floor(vec2(atan(q.y, q.x) * 3.0, 4.0))) * 60.0;
    else if (s == 3) j = bh(floor(mat2(0.93, -0.37, 0.37, 0.93) * l / 30.0)) * 210.0; else if (s == 4) j = (sin(atan(q.y, q.x) * 2.0 + r * 0.03) * 0.5 + 0.5) * 70.0; else if (s == 5) j = bn(l * 0.05) * 150.0;
    else if (s == 7) j = bh(floor(l / 46.0)) * 170.0;
    else if (s == 8) j = (bn(l * 0.03) - 0.2) * 160.0;
    else if (s == 9) j = bh(floor(l / 36.0)) * 140.0;
    else if (s == 10) j = bn(l * 0.04) * 150.0;
    else if (s == 11) j = (bn(l * 0.025) - 0.3) * 170.0;
    else if (s == 12) j = bh(floor(vec2(l.x + mod(floor(l.y / 48.0), 2.0) * 48.0, l.y) / vec2(96.0, 48.0))) * 190.0;
    else if (s == 13) j = bh(floor(vec2(l.x / 46.0 + l.y / 80.0, l.y / 40.0))) * 200.0;
    else if (s == 14) j = bh(floor(l / vec2(120.0, 80.0))) * 200.0;
    else j = bh(floor(l / vec2(42.0, 21.0))) * 230.0;
    float f = tm.y * uAge - r - j; if (f > best) { best = f; H = h; R = r; st = s; T = tm; }
  }
  if (best < -9e3) { col = mix(col, c2, step(0.4, uAge)); em = mix(em, e2, step(0.4, uAge)); return; }
  // ซากเมืองอนาคต: ภาพฉายรวน (แถบแนวนอนเหลื่อม) ก่อนแผ่นเหล็กฉีก
  float dt = best / T.y;                                      // เวลาตั้งแต่แนวพังผ่านจุดนี้
  float end = smoothstep(T.x - 0.45, T.x - 0.05, uAge);      // ท้ายฉาก = ภาพใหม่ทั้งผืน
  float soft = st == 4 ? 0.35 : st == 1 ? 0.16 : 0.05; float rv = max(smoothstep(0.0, soft, dt), end);
  float fr = exp(-dt * dt / (st == 4 ? 0.05 : st == 2 ? 0.004 : 0.012)) * step(-0.4, dt) * (1.0 - end) * exp(-R / (120.0 + 260.0 * H.z)) * (0.35 + 0.65 * chg);
  float after = dt > 0.0 ? 1.0 - end : 0.0; float n = bn(l * 0.05 + uAge * 0.8); vec3 add = vec3(0.0);
  col = mix(col, c2, rv); em = mix(em, e2, rv);
  if (st == 0) { float d = after * exp(-dt * 2.4) * chg; col = mix(col, vec3(0.74, 0.71, 0.66), d * 0.7 * n + fr * 0.45); }
  else if (st == 1) { col = mix(col, vec3(0.30, 0.21, 0.12), fr * 0.6); add += vec3(0.45, 0.62, 0.16) * chg * after * exp(-dt * 3.0) * 0.35; }
  else if (st == 2) { add += vec3(0.55, 0.9, 1.0) * (fr * (0.5 + chg) + chg * after * exp(-dt * 2.6) * 0.75); }
  else if (st == 3) { float fl = step(0.45, bh(floor(l / 30.0) + floor(uAge * 16.0))); add += vec3(0.56, 0.30, 1.0) * (fr * 0.9 + chg * after * exp(-dt * 2.0) * (0.4 + 0.6 * fl)); }
  else if (st == 4) { float w = after * exp(-dt * 1.6); col = mix(col, vec3(0.80, 0.66, 0.42) * (0.75 + 0.5 * n), clamp(fr * 0.55 + w * chg * 0.75, 0.0, 0.9)); }
  else if (st == 5) { float heat = chg * after * exp(-dt * 1.35); add += mix(vec3(1.0, 0.26, 0.03), vec3(1.0, 0.86, 0.5), clamp(heat * 1.3 - 0.35, 0.0, 1.0)) * (heat * 1.25 + fr * 0.55); }
  else if (st == 14) { float w = after * exp(-dt * 1.6) * chg; add += mix(vec3(1.0, 0.16, 0.28), vec3(0.6, 0.25, 1.0), n) * (w * 0.55 + fr * 0.5) + vec3(1.0, 0.7, 0.4) * fr * 0.25; col = mix(col, vec3(0.05, 0.05, 0.07), after * exp(-dt * 2.4) * chg * 0.45); }
  else if (st == 13) { float w = after * exp(-dt * 1.5) * chg; add += mix(vec3(0.43, 0.9, 1.0), vec3(0.7, 0.52, 1.0), n) * (w * 0.6 + fr * 0.6); col = mix(col, vec3(0.92, 0.94, 1.0), fr * 0.35); }
  else if (st == 12) { float w = after * exp(-dt * 1.4) * chg; add += mix(vec3(1.0, 0.1, 0.16), vec3(1.0, 0.75, 0.6), n * n) * (w * 0.7 + fr * 0.55); col = mix(col, vec3(0.05, 0.05, 0.08), after * exp(-dt * 2.4) * chg * 0.4); }
  else if (st == 11) { float w = after * exp(-dt * 1.3) * chg; add += mix(vec3(1.0, 0.35, 0.06), vec3(1.0, 0.8, 0.35), n) * (w * 0.7 + fr * 0.55); col = mix(col, vec3(0.08, 0.06, 0.06), after * exp(-dt * 2.2) * chg * 0.45); }
  else if (st == 10) { float w = after * exp(-dt * 1.4) * chg; add += mix(vec3(1.0, 0.3, 0.05), vec3(1.0, 0.75, 0.3), n) * (w * 0.8 + fr * 0.5); col = mix(col, vec3(0.1, 0.06, 0.05), after * exp(-dt * 2.5) * chg * 0.4); }
  else if (st == 9) { float w = after * exp(-dt * 1.4) * chg; add += vec3(0.55, 0.35, 1.0) * (fr * 0.7 + w * 0.6) + vec3(1.0, 0.85, 0.5) * fr * 0.25; }
  else if (st == 8) { float w = after * exp(-dt * 1.5) * chg; col = mix(col, vec3(0.80, 0.90, 0.98), fr * 0.4); add += vec3(0.2, 0.55, 0.9) * (w * 0.5 + fr * 0.35); }
  else if (st == 7) { float gb = step(0.62, bh(vec2(floor(l.y / 7.0), floor(uAge * 22.0)))) * exp(-uAge * 2.6) * exp(-R / (160.0 + 320.0 * H.z)); float arcs = step(0.5, bh(vec2(floor(uAge * 24.0), 3.0))) * chg * after * exp(-dt * 1.7); em *= 1.0 - 0.8 * step(0.5, bh(vec2(floor(uAge * 18.0), 9.0))) * exp(-uAge * 1.8) * exp(-R / 420.0); col = mix(col, vec3(0.10, 0.13, 0.18), after * exp(-dt * 2.2) * chg * 0.5); add += vec3(0.25, 0.85, 1.0) * (gb * 0.30 + fr * 0.6 + arcs * 0.5) + vec3(1.0, 0.5, 0.15) * chg * after * exp(-dt * 3.2) * 0.45; }
  else { float d = after * exp(-dt * 3.0) * chg; col = mix(col, vec3(0.90, 0.80, 0.60), d * 0.55 + fr * 0.28); add += vec3(1.0, 0.76, 0.32) * fr * 0.35; }
  // แสงวาบที่จุดโดน
  add += vec3(1.0, 0.95, 0.85) * exp(-uAge * 9.0) * exp(-R / (40.0 + 70.0 * H.z)) * 0.8;
  col += add * (1.0 - 0.4 * col);
}
void main() {
  vec3 col = texture2D(uColor, vUv).rgb;
  vec3 em = texture2D(uEmis, vUv).rgb;
  if (uAge > 0.0) breaking(col, em);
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
 * · patch = สนามพังเพิ่มฝั่งเดียว (ผังเดิม): คัดลอกภาพเดิมแล้ววาดใหม่เฉพาะครึ่งนั้น
 * · maxW = ความกว้างภาพสูงสุด · pxPerUnit = พิกเซลจริงต่อ 1 px ของระนาบ
 */
export async function bakeArena(THREE: typeof THREE_NS, renderer: THREE_NS.WebGLRenderer, lay: ArenaLayout, pxPerUnit: number, maxW: number, alive: () => boolean = () => true, patch?: { from: ArenaBake; side: 'top' | 'bottom' }): Promise<ArenaBake | null> {
  const { view, board, mid, scale: S } = lay;
  // แผนที่ความสูงต้องใช้ภาพแบบ half float
  if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) throw new Error('no half float target');
  const cap = Math.min(maxW, renderer.capabilities.maxTextureSize);
  const res = Math.min(pxPerUnit, cap / view.w, cap / view.h);
  const W = Math.max(64, Math.round(view.w * res));
  const H = Math.max(64, Math.round(view.h * res));
  const rt = (mip: boolean, over: THREE_NS.RenderTargetOptions = {}) =>
    new THREE.WebGLRenderTarget(W, H, {
      depthBuffer: false,
      minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: mip,
      anisotropy: mip ? Math.min(4, renderer.capabilities.getMaxAnisotropy()) : 1,
      ...over,
    });
  const packed = rt(false, { type: THREE.UnsignedIntType, format: THREE.RGBAIntegerFormat, internalFormat: 'RGBA32UI', minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const hT = rt(false, { type: THREE.HalfFloatType });
  const aT = rt(false);
  const eT = rt(false);
  const color = rt(true);
  const emis = rt(true);
  const drop = (...l: THREE_NS.WebGLRenderTarget[]) => l.forEach((x) => x.dispose());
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
  const midV = Math.min(1, Math.max(0, (mid - view.y) / view.h));
  // ช่วงแถวที่ต้องวาด (ของสูง/เงาข้ามเส้นกลางได้ ~80 หน่วย · ขั้นผิวต้องกว้างกว่าขั้นแสงอีกเท่าตัว)
  const pad = (80 * S * res) | 0;
  const rows = (k: number): [number, number] => (!patch ? [0, H] : patch.side === 'top' ? [0, Math.min(H, Math.ceil(midV * H) + pad * k)] : [Math.max(0, Math.floor(midV * H) - pad * k), H]);
  /**
   * วาดลงภาพทีละแถบ (แถบละเฟรม) · คืนตัววาดให้กระดานทุกครั้ง
   * แถบเริ่มเล็ก แล้วปรับตามเฟรมจริง: ลื่น = แถบใหญ่ขึ้น (เสร็จไว) · เฟรมเกิน ~24 ms = แถบเล็กลงครึ่งหนึ่ง (เครื่องสเปกต่ำไม่กระตุกกลางฉากโจมตี)
   */
  let band = patch ? 1 / 8 : 1 / 6;
  const paint = async (target: THREE_NS.WebGLRenderTarget, [r0, r1]: [number, number], setOut: () => void, whole = false): Promise<boolean> => {
    target.scissorTest = true;
    for (let y = r0; y < r1; ) {
      if (!alive()) return false;
      // ตั้งก่อนวาดทุกแถบ: วัสดุใช้ร่วมกันระหว่างรอบ (kept)
      setOut();
      const y1 = whole ? r1 : Math.min(r1, y + Math.max(16, Math.ceil((r1 - r0) * band)));
      target.scissor.set(0, y, W, y1 - y);
      const prev = renderer.getRenderTarget();
      const auto = renderer.autoClear;
      const mip = target.texture.generateMipmaps;
      target.texture.generateMipmaps = mip && y1 === r1 && !whole;
      renderer.autoClear = false;
      renderer.setRenderTarget(target);
      renderer.render(scene, cam);
      renderer.setRenderTarget(prev);
      renderer.autoClear = auto;
      target.texture.generateMipmaps = mip;
      y = y1;
      const t0 = performance.now();
      await new Promise<void>((ok) => (document.hidden ? setTimeout(ok, 16) : requestAnimationFrame(() => ok())));
      const dt = performance.now() - t0;
      if (dt > 24) band = Math.max(1 / 24, band / 2);
      else if (dt < 18) band = Math.min(patch ? 1 / 4 : 1 / 3, band * 1.3);
    }
    // ภาพย่อ (mipmap) สร้างเองหลังวาดครบทุกแถบ: ให้ three สร้างตอนแถบสุดท้าย (scissor) = การ์ดจอมือถือบางรุ่น (Mali · vivo V60 Lite)
    // ได้ภาพย่อดำทั้งแผ่น → ความละเอียดแคนวาสลดลง (gfx resScale) = พื้นสนามมืดเหลือแถบสว่างแถบเดียว (ผู้เล่นเห็น "แถบดำ" · 2026-12-23)
    if (target.texture.generateMipmaps && !whole) {
      const gl = renderer.getContext();
      const wt = (renderer.properties.get(target.texture) as { __webglTexture?: WebGLTexture }).__webglTexture;
      if (wt) {
        renderer.state.bindTexture(gl.TEXTURE_2D, wt);
        gl.generateMipmap(gl.TEXTURE_2D);
        renderer.state.unbindTexture();
      }
    }
    return true;
  };

  /** แปล shader เบื้องหลัง · ต้องตั้งปลายทางเป็นภาพก่อน (three แยกโปรแกรมตามปลายทาง: ไม่ตั้ง = แปลซ้ำอีกรอบตอนวาด) */
  const compile = (target: THREE_NS.WebGLRenderTarget): Promise<unknown> => {
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    const p = renderer.compileAsync(scene, cam);
    renderer.setRenderTarget(prev);
    return p;
  };

  // ขั้น 1: ผิวของแต่ละฝั่ง (แถบครึ่งบน / ครึ่งล่างของภาพ)
  const halves = [
    { half: lay.top, sign: -1, v0: 0, v1: midV, hh: mid - board.y },
    { half: lay.bottom, sign: 1, v0: midV, v1: 1, hh: board.y + board.h - mid },
  ];
  const strips = halves.map(({ half, sign, v0, v1, hh }) => {
    const loc = (r: Rect | null) =>
      r ? new THREE.Vector4(((r.x + r.w / 2 - cx) / S) * sign, ((r.y + r.h / 2 - mid) / S) * sign, r.w / 2 / S, r.h / 2 / S) : new THREE.Vector4();
    const mat = keep(`${half.theme.shader}:${sign}`, {
      glslVersion: THREE.GLSL3,
      blending: THREE.NoBlending,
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
        uHits: { value: Array.from({ length: MAX_HITS }, (_, i) => { const q = half.hits?.[i]; return q ? new THREE.Vector4((q.x * board.w) / 2 / S, (q.y * hh) / S, q.sev, q.seed) : new THREE.Vector4(); }) },
        uHitN: { value: Math.min(MAX_HITS, half.hits?.length ?? 0) },
        uWorst: { value: Math.max(0, ...(half.hits ?? []).map((q) => q.sev)) },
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
  await compile(packed);
  let ok = await paint(packed, rows(2), () => {});
  for (const s of strips) {
    scene.remove(s.mesh);
    s.g.dispose();
  }
  if (!ok) {
    drop(packed, hT, aT, eT, color, emis);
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
      uSteps: { value: (lay.top.hits?.length ?? 0) + (lay.bottom.hits?.length ?? 0) > 0 ? 101 : 73 },
      uSunT: v3(tt.sun),
      uSunB: v3(tb.sun),
      uAmbT: v3(tt.ambient),
      uAmbB: v3(tb.ambient),
      uShadow: v2(tt.shadow ?? 1, tb.shadow ?? 1),
      uFogT: v3(tt.fog),
      uFogB: v3(tb.fog),
      uRef: v2(arenaRef(tt.shader), arenaRef(tb.shader)),
    },
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), shade);
  quad.frustumCulled = false;
  scene.add(quad);
  // แกะผิวที่อัดไว้เป็น 3 ภาพ (เบามาก: วาดทั้งช่วงในเฟรมเดียว)
  const unpack = keep('unpack', { glslVersion: THREE.GLSL3, blending: THREE.NoBlending, vertexShader: BAKE_VERT, fragmentShader: UNPACK_FRAG, depthTest: false, depthWrite: false, uniforms: { uP: { value: packed.texture }, uPart: { value: 0 } } });
  quad.material = unpack;
  await compile(hT);
  for (const [part, target] of [hT, aT, eT].entries()) {
    ok =
      ok &&
      (await paint(target, rows(2), () => {
        unpack.uniforms.uPart!.value = part;
      }, true));
  }
  unpack.uniforms.uP!.value = null;
  packed.dispose();
  if (patch) {
    const copy = keep('copy', { blending: THREE.NoBlending, vertexShader: BAKE_VERT, fragmentShader: `varying vec2 vUv; uniform sampler2D uTex; void main() { gl_FragColor = texture2D(uTex, vUv); }`, depthTest: false, depthWrite: false, uniforms: { uTex: { value: null } } });
    quad.material = copy;
    await compile(color);
    for (const [src, target] of [[patch.from.color, color], [patch.from.emis, emis]] as const) {
      ok =
        ok &&
        (await paint(target, [0, H], () => {
          copy.uniforms.uTex!.value = src.texture;
        }, true));
    }
    copy.uniforms.uTex!.value = null;
  }
  quad.material = shade;
  await compile(color);
  for (const [out, target] of [color, emis].entries()) {
    ok =
      ok &&
      (await paint(target, rows(1), () => {
        shade.uniforms.uOut!.value = out;
      }));
  }
  quad.geometry.dispose();
  drop(hT, aT, eT);
  if (!ok) {
    drop(color, emis);
    return null;
  }
  return {
    color,
    emis,
    view,
    dispose: () => drop(color, emis),
  };
}

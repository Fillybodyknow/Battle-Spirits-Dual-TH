/**
 * สนามพัง (NewGen): แต่ละธีมพังคนละแบบ · ต่อจากผิวของธีม (SURF ใน arena.ts) ก่อนลงแสงเงา = หลุมลึกจริง ชิ้นพื้นเลื่อน/เอียงพร้อมลายเดิม
 *   0 ซากหิน: แผ่นหินแตกเป็นก้อน เอียง ทรุด · 1 ป่า: แผ่นดินแยก เห็นดินกับรากไม้ · 2 หิมะ: น้ำแข็งแตกเป็นใยแมงมุม เห็นน้ำดำ + แพน้ำแข็ง
 *   3 กรงพิธี: พื้นหลุดเป็นบล็อกลอยเหนือห้วงม่วง · 4 วิหารทราย: ทรายดูดเป็นหลุมกรวย · 5 ภูเขาไฟ: เปลือกแตก ลาวาผุด · 6 แกรนด์โรโล: อิฐหลุดเป็นก้อน เห็นฐานราก + พลังคอร์รั่ว
 *   7 ซากเมืองอนาคต: แผ่นเหล็กฉีกงอ เขม่าไหม้ เห็นท่อ/สายไฟมีประกาย
 *   8 แอตแลนเทีย: หินอ่อนแตกเป็นแผ่นเอียงจม น้ำทะเลซึมขึ้นเต็มหลุม
 *   9 สนามประลองจักรวาล: แผ่นหินหลุดลอยหาย เห็นห้วงอวกาศข้างใต้ ขอบรูเรืองม่วง
 *   10 เซ็นโงคุ: หินแตก ดินไหม้เป็นหลุม ถ่านไฟคุ ใบเมเปิลไหม้
 *   11 ดินแดนมังกร: หินแยกเป็นร่องลึก ผลึกมรกตเรืองแสงงอกขึ้น
 * uHits = จุดกระแทก (x, y พิกัดธีม, ความแรง 0–1, seed) · uWorst = ความแรงสูงสุด (ไลฟ์เหลือน้อย = พื้นทั้งผืนเริ่มพัง ไม่ใช่แค่จุดที่โดน)
 * ธีมใหม่ต้องเพิ่มที่นี่ด้วย: vec2 breakAt(l) = ตำแหน่งที่อ่านลายเดิม (ชิ้นที่เลื่อน) · void wreck(l, h, a, e) = แก้ความสูง/สี/แสง
 */
import { MAX_HITS } from '../../fieldDamage';

const LIB = /* glsl */ `
uniform vec4 uHits[${MAX_HITS}];
uniform int uHitN;
uniform float uWorst;
float gM, gC, gR, gSev, gSeed; vec2 gQ;      // ความเสียหายรวม 0–1 · รอยแตกแฉก · ระยะ/เวกเตอร์จากจุดที่แรงสุด
vec4 gV; vec2 gCtr; float gMc; float gBrk;    // ชิ้นที่แตก: ข้อมูลเซลล์ · กลางชิ้น · ความเสียหายที่กลางชิ้น · 1 = ชิ้นนี้หลุดแล้ว
float patches(vec2 p) { return smoothstep(0.6, 1.0, uWorst) * 0.62 * smoothstep(0.52, 0.80, vn(p * 0.013 + 71.0)); }
float inside(vec2 p) { vec2 o = max(abs(p) - uHalf, 0.0); return 1.0 - smoothstep(20.0, 90.0, length(o)); }
float mAt(vec2 p) {
  float m = patches(p);
  for (int i = 0; i < uHitN; i++) { vec4 t = uHits[i]; m = max(m, 1.0 - length(p - t.xy) / mix(46.0, 168.0, t.z)); }
  return m * inside(p);
}
// n = จำนวนแฉก · len = ยาวสุด · wid = กว้างสุด · jag = ความหยัก
void hitField(vec2 l, float n, float len, float wid, float jag) {
  gM = patches(l); gC = 0.0; gR = 1e4; gQ = vec2(1e4); gSev = uWorst; gSeed = 0.0;
  vec2 w = (vec2(vn(l * 0.04), vn(l * 0.04 + 31.7)) - 0.5) * jag + (vec2(vn(l * 0.13 + 3.0), vn(l * 0.13 + 19.0)) - 0.5) * min(jag * 0.4, 9.0);
  for (int i = 0; i < uHitN; i++) {
    vec4 t = uHits[i]; vec2 q = l - t.xy; float r = length(q + w * 0.5); float m = 1.0 - r / mix(46.0, 168.0, t.z);
    if (r / mix(46.0, 168.0, t.z) < gR) { gR = r / mix(46.0, 168.0, t.z); gQ = q; gSev = t.z; gSeed = t.w; }
    gM = max(gM, m);
    vec2 qw = q + w * smoothstep(0.0, 70.0, r); float nn = n + floor(t.z * 3.0); float k = atan(qw.y, qw.x) / 6.2831853 * nn + t.w; float id = mod(floor(k), nn);
    float c = 0.5 + (h11(id + t.w) - 0.5) * 0.6; float da = (fract(k) - c) * 6.2831853 / nn; float L = len * (0.3 + 0.7 * h11(id * 3.1 + t.w)) * (0.3 + t.z);
    float ww = wid * (0.25 + t.z) * (1.0 - sat(r / L)); gC = max(gC, (1.0 - smoothstep(ww * 0.45, ww + 0.8, abs(r * sin(clamp(da, -1.5, 1.5))))) * step(0.05, ww));
  }
  float s = inside(l); gM *= s; gC *= s;
}
// ชิ้นแตกแบบหลายเหลี่ยม ขนาด sc · keep = ชิ้นที่ทนอยู่ได้
void shards(vec2 l, float sc, float wob, float hard) {
  gV = voro(warp(l, 0.04, wob) / sc); gCtr = gVc * sc; gMc = mAt(gCtr); gBrk = step(gV.z * hard + 0.10, gMc);
}
vec2 slide(vec2 l, float mv, float turn) { vec2 r = h22(gV.zw * 91.0) - 0.5; return gBrk < 0.5 ? l : gCtr + rot(r.x * turn * gMc) * (l - gCtr) + r * mv * gMc; }
float tilt(vec2 l, float k) { float an = gV.w * 6.2831853; return dot(l - gCtr, vec2(cos(an), sin(an))) * k * gMc * gBrk; }
`;

const WRECK: Record<number, string> = {
  0: /* glsl */ `
vec2 breakAt(vec2 l) { hitField(l, 5.0, 340.0, 9.0, 34.0); shards(l, 31.0, 8.0, 0.62); return slide(l, 30.0, 1.1); }
void wreck(vec2 l, inout float h, inout vec3 a, inout vec3 e) {
  float n = vn(l * 0.3); vec3 soil = mix(C3(40.0, 34.0, 30.0), C3(86.0, 72.0, 60.0), n);
  float gap = gBrk * (1.0 - smoothstep(1.5, 4.5 + 5.0 * gMc, gV.x * 31.0)); float gone = gBrk * step(0.62, gMc) * step(gV.w, 0.45);
  h += gBrk * ((gV.w - 0.42) * 26.0 * gMc) + tilt(l, 0.42); a *= 1.0 - 0.18 * gBrk * gV.z;
  float dn = max(gap, gone); h = mix(h, -6.0 - 14.0 * gMc + n * 4.0, dn); a = mix(a, soil, dn); e *= 1.0 - dn;
  h -= gC * 13.0; a = mix(a, soil * 0.6, gC * 0.9);
  float dust = smoothstep(0.0, 0.5, gM) * (1.0 - dn) * smoothstep(0.35, 0.7, vn(l * 0.05 + 5.0)); a = mix(a, C3(176.0, 166.0, 150.0) * (0.7 + 0.4 * n), dust * 0.4);
}`,
  1: /* glsl */ `
vec2 breakAt(vec2 l) { hitField(l, 3.0, 520.0, 26.0, 56.0); shards(l, 52.0, 14.0, 0.95); return slide(l, 16.0, 0.4); }
void wreck(vec2 l, inout float h, inout vec3 a, inout vec3 e) {
  float n = vn(l * 0.22), n2 = vn(l * 0.05 + 4.0) * 0.6 + vn(l * 0.11 + 14.0) * 0.4; vec3 soil = mix(C3(48.0, 32.0, 20.0), C3(118.0, 84.0, 52.0), sat(n * 0.5 + n2 * 0.6));
  float op = sat(max(gC, smoothstep(0.44, 0.60, gM + (n2 - 0.5) * 0.4)));
  h += gBrk * gMc * (4.0 + 12.0 * gV.w) + tilt(l, 0.25);
  float lip = sat(smoothstep(0.02, 0.34, gM + (n2 - 0.5) * 0.4)) * (1.0 - op); a = mix(a, soil * 1.15, lip * 0.62); h += lip * n * 5.0;
  float dp = max(gC, smoothstep(0.5, 1.0, gM + (n2 - 0.5) * 0.4)); h = mix(h, 2.0 - dp * 17.0 + n * 3.0, op); a = mix(a, soil * (1.2 - 0.5 * dp), op); e *= 1.0 - op;
  // รากไม้พาดข้ามรอยแยก
  vec2 rq = warp(l, 0.02, 60.0); float v1 = vn(rq * vec2(0.012, 0.045) + 7.0), v2 = vn(rq.yx * vec2(0.016, 0.05) + 27.0); float px = max(abs(dFdx(l.x)), 0.01);
  float r1 = abs(v1 - 0.5) / max(length(vec2(dFdx(v1), dFdy(v1))) / px, 0.012), r2 = abs(v2 - 0.5) / max(length(vec2(dFdx(v2), dFdy(v2))) / px, 0.012);
  float rw = 2.0 + 2.6 * vn(l * 0.02 + 3.0); float rt = min(r1, r2 * 1.5) / rw; float on = smoothstep(0.10, 0.34, max(gM, gC * 0.6)) * (1.0 - smoothstep(0.85, 1.05, rt));
  if (on > 0.0) { float t = sqrt(sat(1.0 - rt)); h = mix(h, max(h, -1.0) + 6.0 * t, on); a = mix(a, mix(C3(70.0, 48.0, 30.0), C3(158.0, 122.0, 80.0), t * 0.7 + n * 0.3), on); }
  vec4 lf = voro(l / 8.0); float gr = lip * step(0.62, lf.z); a = mix(a, mix(C3(58.0, 88.0, 34.0), C3(150.0, 168.0, 70.0), lf.w), gr * 0.8); h += gr * 3.0;
}`,
  2: /* glsl */ `
vec2 breakAt(vec2 l) { hitField(l, 10.0, 470.0, 3.6, 12.0); shards(l, 38.0, 0.0, 0.66); return slide(l, 22.0, 0.7); }
void wreck(vec2 l, inout float h, inout vec3 a, inout vec3 e) {
  float n = vn(l * 0.12); float ed = gV.x * 38.0; vec3 ice = C3(206.0, 236.0, 250.0);
  // ใยแมงมุม: แฉกตรง + วงซ้อน
  float r = length(gQ); float rg = 9.0 + 26.0 * gSev; float ring = (1.0 - smoothstep(0.8, 2.2, abs(fract(r / rg + 0.25 * vn(l * 0.05)) - 0.5) * rg)) * smoothstep(1.75, 0.9, gR) * step(gR, 1.75) * step(0.42, h21(vec2(floor(r / rg), floor(atan(gQ.y, gQ.x) * 1.6) + gSeed)));
  float cr = max(gC, ring * 0.7); h -= cr * 3.0; a = mix(a, ice, cr * 0.8); e += C3(90.0, 190.0, 240.0) * cr * (0.10 + 0.22 * gSev);
  h += tilt(l, 0.34) + gBrk * gMc * (gV.w - 0.3) * 12.0;
  float open = gBrk * smoothstep(0.30, 0.46, gMc); float floe = step(0.34, gV.w); float wat = open * max(1.0 - floe, 1.0 - smoothstep(3.0 + 5.0 * gMc, 4.2 + 5.0 * gMc, ed));
  float rip = fbm(l * vec2(0.05, 0.09)); vec3 deep = mix(C3(6.0, 22.0, 46.0), C3(30.0, 92.0, 134.0), smoothstep(0.4, 0.75, rip));
  // หน้าตัดน้ำแข็ง: ขอบฟ้าใส
  float rim = gBrk * (1.0 - wat) * (1.0 - smoothstep(1.0, 8.0, ed - 3.0 - 5.0 * gMc * open)); a = mix(a, mix(C3(112.0, 196.0, 228.0), ice, n), rim * 0.85); e += C3(60.0, 170.0, 220.0) * rim * 0.12;
  h = mix(h, -9.0 + rip * 2.0, wat); a = mix(a, deep, wat); e *= 1.0 - wat * 0.8;
}`,
  3: /* glsl */ `
vec2 breakAt(vec2 l) {
  hitField(l, 5.0, 420.0, 7.0, 40.0); float sc = 30.0; vec2 q = rot(0.38) * l / sc; vec2 c = floor(q); vec2 f = fract(q) - 0.5;
  gCtr = rot(-0.38) * ((c + 0.5) * sc); gMc = mAt(gCtr); vec2 r = h22(c + 3.0); gBrk = step(r.x * 0.62 + 0.08, gMc); float tn = (r.y - 0.5) * 1.5 * gMc * gBrk; float shr = 0.5 - 0.17 * gMc;
  vec2 g = rot(tn) * f; gV = vec4((shr - max(abs(g.x), abs(g.y))) * sc, 0.0, r); return gBrk < 0.5 ? l : gCtr + rot(-0.38) * g * sc;
}
void wreck(vec2 l, inout float h, inout vec3 a, inout vec3 e) {
  float in_ = smoothstep(-0.6, 0.6, gV.x); float vo = gBrk * max(1.0 - in_, step(0.72, gMc) * step(gV.w, 0.3)); float fl = gBrk * (1.0 - vo);
  h += fl * (3.0 + 30.0 * gMc * gV.w); float eg = fl * (1.0 - smoothstep(1.0, 3.6, gV.x)); a = mix(a, C3(150.0, 128.0, 226.0), eg * 0.55); e += C3(120.0, 80.0, 255.0) * eg * 0.35;
  // ห้วงว่างใต้พื้น: หมอกม่วง + เส้นพลังแตกแขนง
  float fg = fbm(warp(l, 0.03, 40.0) * 0.035 + 11.0); float bolt = 1.0 - smoothstep(0.0, 0.035, abs(fbm(warp(l, 0.05, 26.0) * 0.04 + 40.0) - 0.47));
  h = mix(h, -18.0, vo); a = mix(a, C3(18.0, 10.0, 38.0), vo); e = mix(e, C3(92.0, 38.0, 190.0) * smoothstep(0.3, 0.8, fg) * 0.75 + C3(206.0, 170.0, 255.0) * bolt * 0.9, vo);
  float c = gC * (1.0 - vo); h -= c * 9.0; a *= 1.0 - 0.8 * c; e += C3(150.0, 92.0, 255.0) * c * (0.35 + 0.6 * gSev);
}`,
  4: /* glsl */ `
vec2 breakAt(vec2 l) { hitField(l, 5.0, 330.0, 11.0, 44.0); shards(l, 42.0, 6.0, 0.9); return slide(l, 14.0, 0.5); }
void wreck(vec2 l, inout float h, inout vec3 a, inout vec3 e) {
  float n = vn(l * 0.35), n2 = fbm(l * 0.03 + 2.0); float M = gM + (n2 - 0.5) * 0.22 * step(0.001, gM);
  // แผ่นหินรอบหลุมเอียงไหลลงไปหากลางหลุม
  vec2 dir = normalize(gQ + 1e-4); h += gBrk * gMc * (dot(l - gCtr, dir) * 0.5 - 3.0);
  float sand = max(smoothstep(0.16, 0.36, M), gC * 0.9); float r = length(gQ + (vec2(vn(l * 0.03), vn(l * 0.03 + 9.0)) - 0.5) * 26.0);
  float an = atan(gQ.y, gQ.x); float rip = sin(r * 0.52 + an * 2.0 + n2 * 7.0) * 0.5 + 0.5; float dep = smoothstep(0.2, 1.0, M);
  vec3 sc = mix(C3(150.0, 112.0, 66.0), C3(232.0, 198.0, 138.0), sat(rip * 0.45 + n * 0.3 + n2 * 0.3)) * (1.0 - 0.62 * dep * dep);
  // ชิ้นหินที่ยังโผล่พ้นทราย
  float up = step(0.8, gV.z) * smoothstep(3.0, 6.0, gV.x * 42.0) * (1.0 - smoothstep(0.55, 0.8, M)); sand *= 1.0 - up * 0.92;
  float bank = smoothstep(0.02, 0.2, M) * (1.0 - smoothstep(0.24, 0.5, M));
  h = mix(h + bank * 5.0, 7.0 - dep * 28.0 + rip * 2.2 + n, sand); a = mix(a, sc, sand); e *= 1.0 - sand;
  a = mix(a, C3(214.0, 184.0, 128.0) * (0.75 + 0.35 * n), bank * 0.5 * (1.0 - sand));
  vec4 g = voro(l / 13.0); float gf = step(0.9, g.z) * step(g.y, 0.26) * smoothstep(0.05, 0.3, M); a = mix(a, C3(250.0, 206.0, 96.0), gf); h += gf * 2.0; e += C3(120.0, 80.0, 20.0) * gf * 0.4;
}`,
  5: /* glsl */ `
vec2 breakAt(vec2 l) { hitField(l, 6.0, 430.0, 9.0, 36.0); shards(l, 33.0, 10.0, 0.6); return slide(l, 16.0, 0.6); }
void wreck(vec2 l, inout float h, inout vec3 a, inout vec3 e) {
  float n = vn(l * 0.3), n2 = fbm(l * 0.04 + 6.0); float M = gM + (n2 - 0.5) * 0.3 * step(0.001, gM); vec3 ash = C3(30.0, 26.0, 28.0) * (0.7 + 0.7 * n);
  a = mix(a, ash, smoothstep(0.0, 0.4, M) * 0.72); h += gBrk * gMc * (gV.w * 14.0 - 2.0) + tilt(l, 0.32);
  float gp = gBrk * (1.0 - smoothstep(1.5, 4.0 + 5.0 * gMc, gV.x * 33.0)); float ht = max(gp * (0.4 + 0.6 * gMc), gC);
  h -= ht * 9.0; a *= 1.0 - 0.7 * ht; e = mix(e, heat(sat(0.25 + 0.5 * ht * gSev + 0.3 * n2)) * (0.55 + 0.5 * gSev), smoothstep(0.25, 0.9, ht));
  // ปล่อง: วงหินพอก + บ่อลาวามีสะเก็ดดำลอย
  float cone = smoothstep(0.40, 0.54, M) * (1.0 - smoothstep(0.60, 0.68, M)); h += cone * (9.0 + 13.0 * gSev + n * 4.0); a = mix(a, ash * 1.4, cone * 0.8); e *= 1.0 - cone * 0.75;
  float pool = smoothstep(0.62, 0.69, M); vec4 c = voro(warp(l, 0.05, 14.0) / 19.0); float crust = smoothstep(0.10, 0.24, c.x) * step(0.45, c.z);
  h = mix(h, 1.0 + crust * 2.0, pool); a = mix(a, mix(C3(120.0, 30.0, 6.0), ash, crust), pool); e = mix(e, heat(sat(0.45 + 0.5 * n2 + 0.3 * (M - 0.7))) * (1.0 - 0.86 * crust), pool);
}`,
  6: /* glsl */ `
vec2 breakAt(vec2 l) {
  hitField(l, 5.0, 360.0, 6.0, 30.0); vec2 sz = vec2(42.0, 21.0); float ry = floor(l.y / sz.y); float gx = l.x / sz.x + 0.5 * mod(ry, 2.0); vec2 c = vec2(floor(gx), ry); vec2 f = (vec2(fract(gx), fract(l.y / sz.y)) - 0.5) * sz;
  gCtr = (c + 0.5 - vec2(0.5 * mod(ry, 2.0), 0.0)) * sz; gMc = mAt(gCtr); vec2 r = h22(c + 13.0); gBrk = step(r.x * 0.72 + 0.09, gMc); float tn = (r.y - 0.5) * 1.6 * gMc * gBrk; vec2 g = rot(tn) * (f + (h22(c + 40.0) - 0.5) * 12.0 * gMc * gBrk);
  vec2 b = sz * 0.5 - 0.8 - 2.6 * gMc - abs(g) + (vn(l * 0.25) - 0.5) * 3.0; gV = vec4(min(b.x, b.y), 0.0, r); return gBrk < 0.5 ? l : gCtr + g;
}
void wreck(vec2 l, inout float h, inout vec3 a, inout vec3 e) {
  float n = vn(l * 0.28), n2 = fbm(l * 0.05 + 8.0); float in_ = smoothstep(-0.5, 0.7, gV.x); float gone = step(gV.w, 0.16 + gMc * 0.62); float ho = gBrk * max(1.0 - in_, gone); float lo = gBrk * (1.0 - ho);
  // อิฐที่ยังเหลือ: งัดขึ้น/ทรุด เอียงคนละทาง หน้าตัดหินสด
  h += lo * ((gV.w - 0.45) * 22.0 * gMc) + lo * dot(l - gCtr, vec2(cos(gV.z * 6.28), sin(gV.z * 6.28))) * 0.4 * gMc; float eg = lo * (1.0 - smoothstep(0.8, 3.4, gV.x)); a = mix(a, C3(236.0, 214.0, 172.0) * (0.8 + 0.3 * n), eg * 0.6); a *= 1.0 - 0.16 * lo * gV.z;
  // ฐานรากใต้ลาน: ขั้นอิฐเก่า เศษหิน และพลังคอร์หกสีที่รั่วออกมาเมื่อพังหนัก
  float dep = smoothstep(0.1, 0.9, gMc); vec4 rb = voro(l / 11.0); vec3 fd = mix(C3(62.0, 46.0, 34.0), C3(136.0, 108.0, 76.0), sat(n * 0.4 + rb.z * 0.6)) * (0.55 + 0.45 * smoothstep(0.02, 0.2, rb.x)) * (1.0 - 0.4 * dep);
  h = mix(h, 0.0 - dep * 17.0 + rb.w * 5.0 * smoothstep(0.7, 0.2, rb.y), ho); a = mix(a, fd, ho); e *= 1.0 - ho;
  float vein = 1.0 - smoothstep(0.0, 0.04, abs(fbm(warp(l, 0.04, 24.0) * 0.03 + 60.0) - 0.48)); vec3 cc = gem(floor(h11(floor(gSeed)) * 5.99)); e += cc * vein * ho * smoothstep(0.35, 0.8, gMc) * smoothstep(0.45, 0.85, gSev) * 0.95;
  h -= gC * 8.0 * (1.0 - ho); a *= 1.0 - 0.72 * gC * (1.0 - ho);
  float dust = smoothstep(0.0, 0.35, gM) * (1.0 - ho) * smoothstep(0.4, 0.7, n2); a = mix(a, C3(214.0, 194.0, 156.0) * (0.72 + 0.35 * n), dust * 0.45);
}`,
  // เหล็ก: แผ่นพื้นฉีก งอขึ้นรอบจุดชน เขม่าไหม้ เห็นชั้นท่อ/สายไฟด้านล่าง
  7: /* glsl */ `
vec2 breakAt(vec2 l) {
  hitField(l, 4.0, 300.0, 5.0, 16.0); vec2 sz = vec2(46.0, 46.0); vec2 c = floor(l / sz); vec2 f = l - (c + 0.5) * sz; gCtr = (c + 0.5) * sz; gMc = mAt(gCtr); vec2 r = h22(c + 17.0); gBrk = step(r.x * 0.70 + 0.10, gMc);
  float tn = (r.y - 0.5) * 0.9 * gMc * gBrk; vec2 g = rot(tn) * (f + (h22(c + 50.0) - 0.5) * 10.0 * gMc * gBrk); vec2 b = sz * 0.5 - 1.0 - 4.0 * gMc - abs(g); float jag = (vn(l * 0.16) - 0.5) * 9.0 * gMc; gV = vec4(min(b.x, b.y) + jag, 0.0, r); return gBrk < 0.5 ? l : gCtr + g;
}
void wreck(vec2 l, inout float h, inout vec3 a, inout vec3 e) {
  float n = vn(l * 0.3), n2 = fbm(l * 0.05 + 8.0); float in_ = smoothstep(-0.5, 0.7, gV.x); float gone = step(gV.w, gMc * 0.80 - 0.10); float ho = gBrk * max(1.0 - in_, gone); float lo = gBrk * (1.0 - ho);
  // แผ่นที่เหลือ: ด้านใกล้จุดชนงอขึ้น
  vec2 dir = normalize(gQ + 1e-4); float bend = sat(0.5 - dot(l - gCtr, dir) / 46.0); h += lo * (bend * bend * 34.0 * gMc + (gV.w - 0.6) * 6.0); float eg = lo * (1.0 - smoothstep(0.8, 3.2, gV.x)); a = mix(a, C3(196.0, 214.0, 232.0), eg * 0.55);
  float soot = smoothstep(0.0, 0.7, gM + (n2 - 0.5) * 0.4 * step(0.001, gM)); a *= 1.0 - soot * 0.62 * (1.0 - eg); e *= 1.0 - soot * 0.75;
  // ชั้นล่าง: ท่อเรียงแนว + สายไฟขาดมีประกาย
  float dep = smoothstep(0.1, 0.9, gMc); float lay = step(0.5, vn(l * 0.02 + 90.0)); float t = lay > 0.5 ? l.y : l.x; float pf = fract(t / 13.0) - 0.5; float pr = sqrt(sat(1.0 - pf * pf * 5.2)); float pid = h11(floor(t / 13.0) + lay * 7.0);
  vec3 pc = mix(C3(22.0, 28.0, 40.0), mix(C3(70.0, 84.0, 104.0), C3(120.0, 76.0, 50.0), step(0.72, pid)), pr) * (0.7 + 0.4 * n); h = mix(h, -4.0 - dep * 15.0 + pr * 7.0, ho); a = mix(a, pc, ho); e *= 1.0 - ho;
  float wv = 1.0 - smoothstep(0.0, 0.045, abs(fbm(warp(l, 0.05, 30.0) * 0.035 + 60.0) - 0.48)); e += (CY * wv * (0.45 + 0.5 * gSev) + C3(255.0, 120.0, 40.0) * smoothstep(0.62, 0.95, gMc) * n * 0.30) * ho * smoothstep(0.15, 0.6, gMc);
  // รอยฉีก: ขอบยังแดงจากความร้อน
  float c = gC * (1.0 - ho); h -= c * 8.0; a *= 1.0 - 0.8 * c; e += mix(C3(255.0, 110.0, 30.0), CY, step(0.5, n2)) * c * 0.22 * gSev;
}`,
  // หินอ่อน: แตกเป็นแผ่นใหญ่ขอบคม เอียงจม · น้ำทะเลซึมขึ้นเต็มหลุม (อาณาจักรกำลังจม)
  8: /* glsl */ `
vec2 breakAt(vec2 l) { hitField(l, 6.0, 380.0, 4.0, 10.0); shards(l, 40.0, 3.0, 0.7); return slide(l, 12.0, 0.5); }
void wreck(vec2 l, inout float h, inout vec3 a, inout vec3 e) {
  float n = vn(l * 0.2), n2 = fbm(l * 0.04 + 5.0); float ed = gV.x * 40.0;
  h += tilt(l, 0.45) - gBrk * gMc * (4.0 + 10.0 * gV.w);
  float rim = gBrk * (1.0 - smoothstep(0.8, 3.0, ed)); a = mix(a, C3(250.0, 252.0, 255.0), rim * 0.6);
  float flood = gBrk * max(step(gV.w, gMc * 0.75 - 0.1), 1.0 - smoothstep(2.0 + 5.0 * gMc, 3.0 + 5.0 * gMc, ed));
  float M = gM + (n2 - 0.5) * 0.3 * step(0.001, gM); float pool = smoothstep(0.55, 0.7, M); flood = max(flood, pool);
  float rip = fbm(warp(l, 0.03, 20.0) * 0.06 + 2.0); vec3 water = mix(C3(6.0, 28.0, 66.0), C3(50.0, 140.0, 190.0), smoothstep(0.35, 0.8, rip));
  h = mix(h, -6.0 - 6.0 * gMc + rip * 1.5, flood); a = mix(a, water, flood); e = mix(e, C3(30.0, 120.0, 200.0) * smoothstep(0.5, 0.85, rip) * 0.3, flood);
  float wet = smoothstep(0.0, 0.5, M) * (1.0 - flood); a = mix(a, a * vec3(0.86, 0.92, 1.0), wet * 0.6);
  float c = gC * (1.0 - flood); h -= c * 6.0; a = mix(a, C3(40.0, 90.0, 140.0), c * 0.8); e += C3(60.0, 160.0, 230.0) * c * 0.12 * gSev;
}`,
  // ลานลอย: แผ่นหินหลุดลอยหายไป เปิดให้เห็นห้วงอวกาศข้างใต้ (ดาว + เนบิวลา) ขอบรูเรืองพลังงานม่วง
  9: /* glsl */ `
vec2 breakAt(vec2 l) { hitField(l, 5.0, 360.0, 5.0, 22.0); shards(l, 36.0, 6.0, 0.62); return slide(l, 18.0, 0.8); }
void wreck(vec2 l, inout float h, inout vec3 a, inout vec3 e) {
  float n2 = fbm(l * 0.04 + 9.0); float ed = gV.x * 36.0;
  h += gBrk * gMc * (gV.w * 10.0 - 3.0) + tilt(l, 0.3);
  float gone = gBrk * max(step(gV.w, gMc * 0.8 - 0.1), 1.0 - smoothstep(2.0 + 6.0 * gMc, 3.0 + 6.0 * gMc, ed));
  float M = gM + (n2 - 0.5) * 0.3 * step(0.001, gM); gone = max(gone, smoothstep(0.6, 0.72, M));
  vec3 em; vec3 sp = space(l * 1.7 + 300.0, em);
  h = mix(h, 0.0, gone); a = mix(a, sp, gone); e = mix(e, em * 1.2, gone);
  float rim = (1.0 - gone) * gBrk * (1.0 - smoothstep(0.5, 4.0, ed)); e += C3(160.0, 100.0, 255.0) * rim * (0.4 + 0.5 * gSev); a = mix(a, C3(190.0, 160.0, 255.0), rim * 0.4);
  float c = gC * (1.0 - gone); h -= c * 6.0; a *= 1.0 - 0.8 * c; e += C3(150.0, 90.0, 255.0) * c * (0.3 + 0.5 * gSev);
}`,
  // หินแตกเป็นก้อน ดินไหม้เป็นหลุม ถ่านไฟคุแดง เขม่ารอบหลุม
  10: /* glsl */ `
vec2 breakAt(vec2 l) { hitField(l, 5.0, 340.0, 7.0, 30.0); shards(l, 30.0, 9.0, 0.66); return slide(l, 16.0, 0.6); }
void wreck(vec2 l, inout float h, inout vec3 a, inout vec3 e) {
  float n = vn(l * 0.3), n2 = fbm(l * 0.05 + 3.0); float ed = gV.x * 30.0;
  h += gBrk * gMc * (gV.w * 10.0 - 3.0) + tilt(l, 0.35);
  float soot = smoothstep(0.0, 0.7, gM + (n2 - 0.5) * 0.4 * step(0.001, gM)); a *= 1.0 - soot * 0.55;
  float hole = gBrk * max(step(gV.w, gMc * 0.7 - 0.1), 1.0 - smoothstep(1.5 + 4.0 * gMc, 2.5 + 4.0 * gMc, ed)); float M = gM + (n2 - 0.5) * 0.3 * step(0.001, gM); hole = max(hole, smoothstep(0.6, 0.72, M));
  vec4 c = voro(warp(l, 0.06, 8.0) / 9.0); float ember = smoothstep(0.55, 0.9, c.z) * (1.0 - smoothstep(0.05, 0.25, c.x)) * (0.5 + 0.5 * gSev);
  h = mix(h, -6.0 - 10.0 * gMc + c.w * 3.0, hole); a = mix(a, mix(C3(24.0, 14.0, 10.0), C3(70.0, 40.0, 26.0), c.w) * (0.6 + 0.4 * n), hole); e = mix(e, mix(C3(200.0, 40.0, 6.0), C3(255.0, 170.0, 60.0), c.z) * ember * 0.8, hole);
  float cr = gC * (1.0 - hole); h -= cr * 7.0; a *= 1.0 - 0.8 * cr; e += C3(255.0, 90.0, 20.0) * cr * 0.25 * gSev;
  vec4 lf = voro(l / 9.0); float burnt = step(0.88, lf.z) * (1.0 - smoothstep(0.2, 0.32, lf.y)) * smoothstep(0.05, 0.4, gM) * (1.0 - hole); a = mix(a, C3(150.0, 30.0, 20.0), burnt * 0.8);
}`,
  // หินแยกเป็นร่องลึก ผลึกมรกตเรืองแสงงอกขึ้นจากรอยแยก
  11: /* glsl */ `
vec2 breakAt(vec2 l) { hitField(l, 4.0, 400.0, 12.0, 40.0); shards(l, 40.0, 10.0, 0.75); return slide(l, 12.0, 0.4); }
void wreck(vec2 l, inout float h, inout vec3 a, inout vec3 e) {
  float n2 = fbm(l * 0.05 + 6.0); float ed = gV.x * 40.0;
  h += gBrk * gMc * (gV.w * 9.0 - 4.0) + tilt(l, 0.3);
  float gap = gBrk * (1.0 - smoothstep(1.5, 3.5 + 6.0 * gMc, ed)); float gp = max(gap, gC); h -= gp * 14.0; a = mix(a, C3(30.0, 24.0, 18.0), gp * 0.85);
  // ไฟมังกร: รอยไหม้ดำรอบหลุม + ทองหลอมเรืองไหลในรอยแยก
  float M = gM + (n2 - 0.5) * 0.4 * step(0.001, gM); float burn = smoothstep(0.15, 0.8, M); a = mix(a, C3(20.0, 15.0, 14.0), burn * 0.75);
  float molten = max(gp, smoothstep(0.75, 0.95, M) * 0.8) * (0.55 + 0.45 * n2); h -= molten * 2.0;
  a = mix(a, mix(C3(255.0, 110.0, 24.0), C3(255.0, 214.0, 110.0), n2), molten * 0.85); e += mix(C3(255.0, 80.0, 16.0), C3(255.0, 200.0, 90.0), n2) * molten * (0.4 + 0.45 * gSev);
}`,
  12: /* glsl */ `
vec2 breakAt(vec2 l) { hitField(l, 4.0, 400.0, 12.0, 40.0); shards(l, 46.0, 10.0, 0.8); return slide(l, 12.0, 0.4); }
void wreck(vec2 l, inout float h, inout vec3 a, inout vec3 e) {
  float n2 = fbm(l * 0.05 + 6.0); float ed = gV.x * 46.0;
  h += gBrk * gMc * (gV.w * 9.0 - 4.0) + tilt(l, 0.3);
  float gap = gBrk * (1.0 - smoothstep(1.5, 3.5 + 6.0 * gMc, ed)); float gp = max(gap, gC); h -= gp * 14.0; a = mix(a, C3(14.0, 12.0, 18.0), gp * 0.85);
  // พลังงานโบราณรั่ว: รอบหลุมไหม้ดำ · รอยแยกมีพลังงานแดงเข้มเรือง · วงจรทองช็อตเป็นจุด
  float M = gM + (n2 - 0.5) * 0.4 * step(0.001, gM); a = mix(a, a * 0.4, smoothstep(0.2, 0.85, M) * 0.75);
  float en = max(gp, smoothstep(0.8, 0.95, M) * 0.7) * (0.6 + 0.4 * n2); a = mix(a, mix(C3(190.0, 14.0, 30.0), C3(255.0, 160.0, 150.0), n2 * n2), en * 0.85);
  e += mix(C3(220.0, 16.0, 36.0), C3(255.0, 130.0, 120.0), n2) * en * (0.45 + 0.4 * gSev);
}`,
  // กระจกแตกเป็นแผ่นสามเหลี่ยม ร่วงหายเผยท้องฟ้าความฝันข้างใต้ ขอบรอยแตกเรืองฟ้า/ม่วง
  13: /* glsl */ `
vec2 breakAt(vec2 l) { hitField(l, 5.0, 380.0, 6.0, 20.0); shards(l, 38.0, 6.0, 0.6); return slide(l, 16.0, 0.7); }
void wreck(vec2 l, inout float h, inout vec3 a, inout vec3 e) {
  float n2 = fbm(l * 0.04 + 9.0); float ed = gV.x * 38.0;
  h += gBrk * gMc * (gV.w * 10.0 - 3.0) + tilt(l, 0.3);
  float gone = gBrk * max(step(gV.w, gMc * 0.8 - 0.1), 1.0 - smoothstep(2.0 + 6.0 * gMc, 3.0 + 6.0 * gMc, ed));
  float M = gM + (n2 - 0.5) * 0.3 * step(0.001, gM); gone = max(gone, smoothstep(0.6, 0.72, M));
  vec3 em; vec3 sk = dream(l * 1.4 + 300.0, em);
  h = mix(h, 0.0, gone); a = mix(a, sk, gone); e = mix(e, em, gone);
  float rim = (1.0 - gone) * gBrk * (1.0 - smoothstep(0.5, 4.0, ed)); e += mix(MCY, MVI, n2) * rim * (0.45 + 0.4 * gSev); a = mix(a, C3(230.0, 240.0, 255.0), rim * 0.5);
  float c = gC * (1.0 - gone); h -= c * 6.0; a = mix(a, a * 0.6, c); e += MCY * c * (0.3 + 0.4 * gSev);
}`,
  // คอนกรีตแตกเป็นหลุม เหล็กเส้นโผล่ น้ำขังในหลุมสะท้อนนีออน ประกายไฟแดงจากสายไฟขาด
  14: /* glsl */ `
vec2 breakAt(vec2 l) { hitField(l, 4.0, 400.0, 12.0, 40.0); shards(l, 40.0, 10.0, 0.8); return slide(l, 12.0, 0.4); }
void wreck(vec2 l, inout float h, inout vec3 a, inout vec3 e) {
  float n2 = fbm(l * 0.05 + 6.0); float ed = gV.x * 40.0;
  h += gBrk * gMc * (gV.w * 9.0 - 4.0) + tilt(l, 0.3);
  float gap = gBrk * (1.0 - smoothstep(1.5, 3.5 + 6.0 * gMc, ed)); float gp = max(gap, gC); h -= gp * 14.0; a = mix(a, C3(10.0, 9.0, 12.0), gp * 0.85);
  float rebar = line(fract((l.x + l.y) / 7.0) - 0.5, 0.1) * gp; a = mix(a, C3(100.0, 50.0, 34.0), rebar); h += rebar * 8.0;
  float M = gM + (n2 - 0.5) * 0.4 * step(0.001, gM); float pool = smoothstep(0.7, 0.85, M); vec3 ref; float pm = puddle(l, ref); a = mix(a, C3(6.0, 6.0, 12.0) + ref * 0.6 + DVI * 0.08, pool * 0.85); h -= pool * 4.0;
  float spark = gp * step(0.86, n2) ; e += mix(DCR, C3(255.0, 200.0, 150.0), n2) * (spark * 0.6 + gp * 0.15) * (0.5 + 0.5 * gSev);
}`,
  // แกรนิตขาวแตกเป็นแผ่นหลายเหลี่ยม เผยชั้นเฟืองทองเหลืองใต้พื้น (หยุดนิ่ง) + ประกายไฟกลไกฟ้า
  15: /* glsl */ `
vec2 breakAt(vec2 l) { hitField(l, 5.0, 400.0, 4.5, 30.0); shards(l, 44.0, 8.0, 0.75); return slide(l, 12.0, 0.45); }
void wreck(vec2 l, inout float h, inout vec3 a, inout vec3 e) {
  float n2 = fbm(l * 0.05 + 6.0); float ed = gV.x * 44.0;
  h += gBrk * gMc * (gV.w * 9.0 - 4.0) + tilt(l, 0.3);
  float gone = gBrk * step(gV.w, gMc * 0.75 - 0.15);
  float M = gM + (n2 - 0.5) * 0.4 * step(0.001, gM); gone = max(gone, smoothstep(0.72, 0.86, M));
  // ขอบชิ้นที่แตก = รอยร้าวบางแบบเดียวกับแฉกร้าว (ไม่เป็นช่องดำหนา)
  float ckl = max(gC, gBrk * (1.0 - smoothstep(0.6, 1.4 + 1.5 * gMc, ed))) * (1.0 - gone); h -= ckl * 3.0; a = mix(a, C3(72.0, 76.0, 88.0), ckl * 0.85); e += MB * ckl * (0.25 + 0.5 * step(0.55, vn(l * 0.08 + 3.0))) * (0.5 + 0.5 * gSev);
  vec2 gc = floor(l / 30.0); vec2 gf = (fract(l / 30.0) - 0.5) * 30.0 + (h22(gc) - 0.5) * 8.0; float R = 9.0 + h21(gc + 4.0) * 5.0;
  float gd = gearD(rot(h21(gc) * 6.28) * gf, R, 10.0, 2.5); float gin = 1.0 - smoothstep(-0.5, 0.5, gd); float hub = 1.0 - smoothstep(2.0, 3.0, length(gf));
  vec3 under = mix(C3(38.0, 44.0, 60.0), mix(C3(110.0, 78.0, 34.0), C3(190.0, 146.0, 70.0), n2) * (0.7 + 0.3 * sat(-gd / 4.0)), gin); under = mix(under, C3(40.0, 40.0, 46.0), hub);
  h = mix(h, -4.0 - 8.0 * gMc + gin * 4.0, gone); a = mix(a, under, gone); e = mix(e, vec3(0.0), gone);
  float spark = gone * (1.0 - gin) * step(0.8, h21(floor(l / 6.0) + 9.0)); e += MB * spark * 0.7 * (0.5 + 0.5 * gSev);
  float rim = (1.0 - gone) * gBrk * (1.0 - smoothstep(0.5, 3.0, ed)); a = mix(a, a * 0.7, rim); e += MB * rim * 0.25 * gSev;
  float soot = smoothstep(0.15, 0.8, M) * (1.0 - gone); a = mix(a, a * 0.55, soot * 0.6);
}`,
  // พื้นโลหะ/กระจกแตกเป็นแผ่นยุบ เห็นโครงสีม่วงเข้มกับสายไฟฟ้าเรือง · ประกายไฟช็อตชมพู
  16: /* glsl */ `
vec2 breakAt(vec2 l) { hitField(l, 5.0, 380.0, 4.5, 26.0); shards(l, 40.0, 8.0, 0.75); return slide(l, 12.0, 0.45); }
void wreck(vec2 l, inout float h, inout vec3 a, inout vec3 e) {
  float n2 = fbm(l * 0.05 + 6.0); float ed = gV.x * 40.0;
  h += gBrk * gMc * (gV.w * 9.0 - 4.0) + tilt(l, 0.3);
  float gone = gBrk * step(gV.w, gMc * 0.75 - 0.15);
  float M = gM + (n2 - 0.5) * 0.4 * step(0.001, gM); gone = max(gone, smoothstep(0.72, 0.86, M));
  float ckl = max(gC, gBrk * (1.0 - smoothstep(0.6, 1.4 + 1.5 * gMc, ed))) * (1.0 - gone); h -= ckl * 3.0; a = mix(a, C3(64.0, 52.0, 66.0), ckl * 0.85); e += PK * ckl * (0.15 + 0.4 * step(0.6, vn(l * 0.08 + 3.0))) * (0.5 + 0.5 * gSev);
  vec2 sf = abs(fract(l / 24.0) - 0.5) * 24.0; float beam = 1.0 - smoothstep(2.0, 3.0, min(sf.x, sf.y)); vec3 under = mix(C3(22.0, 14.0, 40.0), C3(96.0, 64.0, 150.0) * (0.7 + 0.3 * n2), beam); float wire = line(fract((l.x - l.y) / 11.0) - 0.5, 0.08) * (1.0 - beam); under = mix(under, CY * 0.8, wire);
  h = mix(h, -4.0 - 8.0 * gMc + beam * 4.0, gone); a = mix(a, under, gone); e = mix(e, vec3(0.0), gone);
  float spark = gone * (1.0 - beam) * step(0.82, h21(floor(l / 6.0) + 9.0)); e += mix(PK, vec3(1.0), 0.4) * spark * 0.7 * (0.5 + 0.5 * gSev) + CY * gone * wire * 0.5;
  float soot = smoothstep(0.15, 0.8, M) * (1.0 - gone); a = mix(a, a * 0.6, soot * 0.6);
}`,
  // จอมมารสวรรค์: แผ่นเกราะแตกหลุดร่วงลงเมฆ เห็นช่องโหว่มองลงไปถึงพายุม่วงข้างล่าง (สายฟ้าม่วงขาว) · ขอบรูเรืองม่วงแดง
  17: /* glsl */ `
vec2 breakAt(vec2 l) { hitField(l, 5.0, 400.0, 4.5, 30.0); shards(l, 46.0, 9.0, 0.75); return slide(l, 12.0, 0.45); }
void wreck(vec2 l, inout float h, inout vec3 a, inout vec3 e) {
  float n2 = fbm(l * 0.05 + 6.0); float ed = gV.x * 46.0;
  h += gBrk * gMc * (gV.w * 9.0 - 4.0) + tilt(l, 0.3);
  float gone = gBrk * step(gV.w, gMc * 0.75 - 0.15);
  float M = gM + (n2 - 0.5) * 0.4 * step(0.001, gM); gone = max(gone, smoothstep(0.72, 0.86, M));
  float ckl = max(gC, gBrk * (1.0 - smoothstep(0.6, 1.4 + 1.5 * gMc, ed))) * (1.0 - gone); h -= ckl * 3.0; a = mix(a, C3(50.0, 24.0, 60.0), ckl * 0.85); e += PV * ckl * (0.3 + 0.5 * step(0.55, vn(l * 0.08 + 3.0))) * (0.5 + 0.5 * gSev);
  float cl = fbm(l * 0.012 + 50.0); float bolt = 1.0 - smoothstep(0.0, 0.03, abs(fbm(l * 0.03 + 9.0) - 0.5));
  vec3 under = mix(C3(14.0, 8.0, 26.0), C3(90.0, 70.0, 130.0), smoothstep(0.35, 0.8, cl)) + mix(PV, vec3(1.0), 0.5) * bolt * 0.6;
  h = mix(h, -10.0 - 8.0 * gMc + cl * 4.0, gone); a = mix(a, under, gone); e = mix(e, PV * bolt * 0.7, gone);
  float rim = (1.0 - gone) * gBrk * (1.0 - smoothstep(0.5, 3.5, ed)); a = mix(a, mix(a, C3(200.0, 60.0, 140.0), 0.7), rim); e += mix(PV, RD, 0.4) * rim * (0.5 + 0.5 * gSev);
  float soot = smoothstep(0.15, 0.8, M) * (1.0 - gone); a = mix(a, a * 0.55, soot * 0.6);
}`,
  // สุสานผีอมตะ: พื้นหินทรุดเป็นหลุม เห็นเหวมืดมีไฟวิญญาณม่วง/ฟ้าลุกขึ้นมา · ขอบหลุมเรืองม่วงจาง · มีกระดูกโผล่ในหลุม
  18: /* glsl */ `
vec2 breakAt(vec2 l) { hitField(l, 5.0, 380.0, 4.5, 28.0); shards(l, 42.0, 8.0, 0.75); return slide(l, 12.0, 0.45); }
void wreck(vec2 l, inout float h, inout vec3 a, inout vec3 e) {
  float n2 = fbm(l * 0.05 + 6.0); float ed = gV.x * 42.0;
  h += gBrk * gMc * (gV.w * 9.0 - 4.0) + tilt(l, 0.3);
  float gone = gBrk * step(gV.w, gMc * 0.75 - 0.15);
  float M = gM + (n2 - 0.5) * 0.4 * step(0.001, gM); gone = max(gone, smoothstep(0.72, 0.86, M));
  float ckl = max(gC, gBrk * (1.0 - smoothstep(0.6, 1.4 + 1.5 * gMc, ed))) * (1.0 - gone); h -= ckl * 3.0; a = mix(a, C3(30.0, 24.0, 40.0), ckl * 0.85); e += PU * ckl * (0.2 + 0.4 * step(0.6, vn(l * 0.08 + 3.0))) * (0.5 + 0.5 * gSev);
  float fl = fbm(l * 0.05 + vec2(0.0, 7.0)); float flame = smoothstep(0.5, 0.8, fl); float bn2 = step(0.86, vn(l * 0.12 + 40.0));
  vec3 under = mix(C3(8.0, 4.0, 14.0), mix(PU, SC, n2) * 0.8, flame); under = mix(under, bone(0.3), bn2 * 0.7);
  h = mix(h, -8.0 - 8.0 * gMc + flame * 3.0 + bn2 * 2.0, gone); a = mix(a, under, gone); e = mix(e, mix(PU, SC, n2) * flame * 0.8, gone);
  float rim = (1.0 - gone) * gBrk * (1.0 - smoothstep(0.5, 3.0, ed)); a = mix(a, a * 0.6, rim); e += PU * rim * 0.3 * gSev;
  float soot = smoothstep(0.15, 0.8, M) * (1.0 - gone); a = mix(a, a * 0.55, soot * 0.6);
}`,
};

/** ต่อท้ายผิวของธีม (ใช้ voro / vn / heat / gem ของธีมนั้นได้) */
export const wreckGlsl = (id: number) => `${LIB}${WRECK[id] ?? WRECK[0]}`;

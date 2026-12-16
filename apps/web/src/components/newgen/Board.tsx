/**
 * NewGen (แผน docs/plans/threejs-board/): พื้นสนาม + การ์ดบนสนามวาดด้วย WebGL ใต้กระดาน DOM
 *
 * ขั้น 1 — พื้นสนาม: shader เลียนแบบชั้น CSS ของ PlayerMat (พื้นไล่สี, ลายเส้น, วงกลาง, แสงกวาด, กรอบทองหมุน, ออร่า, ขอบหนา, เงา)
 *   = แทนชั้น CSS ที่ขยับ/ซ้อนกันหลายชั้น ต้นเหตุการ์ดจอมือถือวาดไม่ทันจนกระพริบ (ผู้เล่นรายงาน 86.9.2)
 * ขั้น 2 — การ์ด: ภาพการ์ดทุกใบบนแผ่นสนาม (img[data-ng-img] ใน [data-mat]: การ์ดในสนาม, เบรฟ, ช่องเด็ค/เบิร์ส/แทรช) = แผ่น 3 มิติมีความหนา + เงา
 *   ภาพใน DOM ถูกซ่อน (index.css html.gfx-newgen) แต่โครง/ป้าย/ปุ่ม/คอร์/จุดแตะยังเป็น DOM ตำแหน่งเดิม → Fx / บทเรียน / การลาก ใช้ได้เหมือนเดิม
 *
 * ตำแหน่ง: วัดจาก DOM ทุกเฟรม แล้วแปลงเป็นพิกัด "ระนาบกระดาน" (boardSpace.ts) · วาดผ่านเมทริกซ์เดียวกับ CSS ของ .board-tilt
 *   = เอียงกระดานแล้วฉากตรงกับ DOM ทุกพิกเซล (รวมช่วง transition) · มุมหมุน/ความทึบ/ความสว่าง อ่านจาก computed style (ตามแอนิเมชัน CSS เอง)
 */
import { useEffect, useRef } from "react";
import type * as THREE_NS from "three";
import { IMG } from "../../assets";
import { effects } from "../../gfx";
import { boardSpace, chainOf, cs, type BoardSpace } from "./boardSpace";
import { createStage, type Stage } from "./Stage";

/** ระยะเผื่อรอบแผ่นสนาม (px ของระนาบ) สำหรับเงาตกบนโต๊ะ / ขอบหนา / แสงเรือง */
const MARGIN = 40;

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// ---------------------------------------------------------------- พื้นสนาม
const FLOOR_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec2 uSize;     // ขนาดแผ่น (px ของระนาบ)
uniform float uM;       // ระยะเผื่อรอบแผ่น
uniform float uS;       // อัตราย่อของแผ่น (ฉากเปิดเกม)
uniform float uAA;      // ความกว้างขอบนุ่ม (= 1 px บนจอ)
uniform float uTop;     // 1 = แผ่นคู่แข่ง (หมุน 180°)
uniform float uActive;  // ตาของผู้เล่นนี้: กรอบทองวิ่งรอบ + ขอบหนาสีทอง
uniform float uAura;    // แสงฝั่งที่ต้องตัดสินใจ (ฉายจากขอบนอก)
uniform float uTime;    // วินาที
uniform float uMotion;  // แสงกวาด / กรอบวิ่ง (gfx matMotion)
uniform float uOpacity;
uniform sampler2D uImg;
uniform float uHasImg;
uniform float uImgAspect;

const float PI = 3.14159265;

float sdRB(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
vec4 over(vec4 dst, vec3 c, float a) {
  return vec4(c * a + dst.rgb * (1.0 - a), a + dst.a * (1.0 - a));
}
vec3 hex(float r, float g, float b) { return vec3(r, g, b) / 255.0; }
float cover(float d, float aa) { return clamp(0.5 - d / aa, 0.0, 1.0); }

void main() {
  vec2 full = uSize + 2.0 * uM;
  // ระนาบกระดาน y ลง: uv.y = 1 อยู่ขอบล่างของแผ่น
  vec2 p = vUv * full - uM;
  vec2 hs = uSize * 0.5;
  vec2 c = p - hs;
  float r = 12.0 * uS;
  float aa = uAA;
  bool act = uActive > 0.5;
  vec4 col = vec4(0.0);

  float ds = sdRB(c - vec2(0.0, 22.0 * uS), hs, r);
  col = over(col, vec3(0.0), 0.75 * (1.0 - smoothstep(-14.0 * uS, 14.0 * uS, ds)));
  float d = sdRB(c, hs, r);
  if (act) col = over(col, hex(250.0, 204.0, 21.0), 0.25 * (1.0 - smoothstep(0.0, 24.0 * uS, d)) * step(0.0, d));

  if (!act) col = over(col, hex(148.0, 163.0, 184.0), 0.18 * cover(sdRB(c - vec2(0.0, 9.0 * uS), hs, r), aa));
  col = over(col, act ? hex(15.0, 12.0, 4.0) : hex(10.0, 15.0, 26.0), cover(sdRB(c - vec2(0.0, 8.0 * uS), hs, r), aa));
  col = over(col, act ? hex(28.0, 23.0, 7.0) : hex(17.0, 24.0, 39.0), cover(sdRB(c - vec2(0.0, 6.0 * uS), hs, r), aa));
  col = over(col, act ? hex(42.0, 34.0, 10.0) : hex(23.0, 32.0, 51.0), cover(sdRB(c - vec2(0.0, 4.0 * uS), hs, r), aa));
  col = over(col, act ? hex(58.0, 47.0, 11.0) : hex(30.0, 41.0, 59.0), cover(sdRB(c - vec2(0.0, 2.0 * uS), hs, r), aa));

  float inside = cover(d, aa);
  if (inside > 0.0) {
    vec2 o = uTop > 0.5 ? uSize - p : p;
    vec2 ou = o / uSize;
    vec3 base;
    if (uHasImg > 0.5) {
      float ma = uSize.x / uSize.y;
      vec2 iu = ou;
      if (ma > uImgAspect) iu.y = 0.5 + (iu.y - 0.5) * uImgAspect / ma;
      else iu.x = 0.5 + (iu.x - 0.5) * ma / uImgAspect;
      base = texture2D(uImg, vec2(iu.x, 1.0 - iu.y)).rgb * 0.55;
    } else {
      vec2 ctr = vec2(0.5, uTop > 0.5 ? 0.6 : 0.4);
      vec2 rad = 1.41421356 * vec2(max(ctr.x, 1.0 - ctr.x), max(ctr.y, 1.0 - ctr.y));
      float t = length((ou - ctr) / rad);
      vec3 c0 = uTop > 0.5 ? hex(59.0, 29.0, 58.0) : hex(23.0, 52.0, 90.0);
      vec3 c1 = uTop > 0.5 ? hex(36.0, 22.0, 41.0) : hex(20.0, 34.0, 61.0);
      vec3 c2 = uTop > 0.5 ? hex(17.0, 11.0, 24.0) : hex(10.0, 16.0, 32.0);
      base = t < 0.45 ? mix(c0, c1, t / 0.45) : mix(c1, c2, clamp((t - 0.45) / 0.55, 0.0, 1.0));
      float sp = 26.0 * uS;
      float l1 = mod(dot(o, vec2(0.8660254, 0.5)), sp);
      float l2 = mod(dot(o, vec2(-0.8660254, 0.5)), sp);
      base = mix(base, vec3(1.0), 0.025 * (step(l1, uS) + step(l2, uS)));
      vec3 rc = uTop > 0.5 ? hex(253.0, 164.0, 175.0) : hex(125.0, 211.0, 252.0);
      vec3 gc = uTop > 0.5 ? hex(244.0, 63.0, 94.0) : hex(56.0, 189.0, 248.0);
      float cr = length(o - uSize * 0.5) - 208.0 * uS;
      base = mix(base, rc, 0.10 * (1.0 - smoothstep(0.0, uS * 1.2, abs(cr))));
      base = mix(base, gc, (uTop > 0.5 ? 0.12 : 0.14) * step(cr, 0.0) * (1.0 - smoothstep(0.0, 80.0 * uS, -cr)));
      float tv = length((ou - 0.5) / 0.70710678);
      base = mix(base, vec3(0.0), 0.55 * smoothstep(0.55, 1.0, tv));
    }
    float tl = length((ou - vec2(0.5, 0.0)) / vec2(0.7, 0.8));
    float la = tl < 0.45 ? mix(0.15, 0.04, tl / 0.45) : mix(0.04, 0.0, clamp((tl - 0.45) / 0.3, 0.0, 1.0));
    base = mix(base, vec3(1.0), la);
    base = mix(base, vec3(0.0), 0.55 * clamp((ou.y - 0.35) / 0.65, 0.0, 1.0));
    if (uAura > 0.5) {
      float y = 1.0 - ou.y;
      float a = y < 0.45 ? mix(0.38, 0.14, y / 0.45) : mix(0.14, 0.0, clamp((y - 0.45) / 0.35, 0.0, 1.0));
      float pulse = mix(0.75, 1.0, 0.5 - 0.5 * cos(2.0 * PI * uTime / 2.6));
      vec3 ac = (uTop > 0.5 ? hex(244.0, 63.0, 94.0) : hex(56.0, 189.0, 248.0)) * a * pulse;
      base = 1.0 - (1.0 - base) * (1.0 - ac);
    }
    if (uMotion > 0.5) {
      float sx = ou.x * uSize.x / uSize.y * 0.6 + ou.y * 0.16;
      float cpos = mix(-0.4, 1.4, 0.5 - 0.5 * cos(2.0 * PI * uTime / 9.0));
      base = mix(base, vec3(1.0), 0.06 * exp(-pow((sx - cpos) / 0.09, 2.0)));
    }
    base = mix(base, vec3(1.0), 0.14 * (1.0 - smoothstep(0.0, 1.5 * uS, o.y)));
    if (!act) base = mix(base, vec3(0.0), 0.5 * (1.0 - smoothstep(0.0, 10.0 * uS, uSize.y - o.y)) * 0.6);
    col = over(col, base, inside);

    float band = inside * (1.0 - smoothstep(2.0 * uS - aa * 0.5, 2.0 * uS + aa * 0.5, -d));
    if (!act) col = over(col, hex(100.0, 116.0, 139.0), 0.3 * band);
    else {
      float ang = fract(atan(c.x, -c.y) / (2.0 * PI) - (uMotion > 0.5 ? uTime / 4.0 : 0.0));
      vec3 g1 = hex(250.0, 204.0, 21.0);
      vec3 g2 = hex(253.0, 230.0, 138.0);
      float ga = ang < 0.25 ? 1.0 - ang / 0.25 : ang < 0.5 ? 0.0 : ang < 0.75 ? (ang - 0.5) / 0.25 : 1.0;
      vec3 gcol = ang < 0.5 ? g1 : mix(g2, g1, (ang - 0.75) / 0.25 * step(0.75, ang));
      col = over(col, gcol, ga * band);
    }
  }
  gl_FragColor = col * uOpacity;
}`;

// ---------------------------------------------------------------- การ์ด
/** หน้าการ์ด (+z) = ภาพ + มุมมน + แสงสะท้อนจาง ๆ · ด้านข้าง = ขอบหนาสีเข้ม */
const CARD_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform float uHasTex;
uniform vec2 uSize;     // ขนาดการ์ด (px ของระนาบ)
uniform float uAA;
uniform float uBright;
uniform float uOpacity;
uniform float uSide;    // 1 = ด้านข้าง (ขอบหนา)
uniform vec4 uRing;     // เส้นขอบรอบการ์ด (เบรฟที่รวมร่าง: ring-2 emerald · a = 0 = ไม่มี) วาดชิดขอบด้านใน
float sdRB(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
void main() {
  if (uSide > 0.5) {
    gl_FragColor = vec4(vec3(0.07, 0.08, 0.11) * uBright, 1.0) * uOpacity;
    return;
  }
  vec2 p = vUv * uSize;
  float d = sdRB(p - uSize * 0.5, uSize * 0.5, min(uSize.x, uSize.y) * 0.075);
  float a = clamp(0.5 - d / uAA, 0.0, 1.0);
  vec3 col = uHasTex > 0.5 ? texture2D(uTex, vec2(vUv.x, 1.0 - vUv.y)).rgb : vec3(0.06, 0.07, 0.1);
  // แสงสะท้อนผิวเคลือบ: มุมซ้ายบนสว่างขึ้นเล็กน้อย · ขอบมืดลงนิด (มีความลึก)
  vec2 u = vUv;
  col += vec3(1.0) * 0.07 * smoothstep(0.75, 0.0, length(u - vec2(0.15, 0.1)));
  col *= 1.0 - 0.18 * smoothstep(-6.0, 0.0, d);
  col *= uBright;
  if (uRing.a > 0.0) col = mix(col, uRing.rgb, uRing.a * (1.0 - smoothstep(2.0 - uAA * 0.5, 2.0 + uAA * 0.5, -d)));
  gl_FragColor = vec4(col, 1.0) * a * uOpacity;
}`;

/** ขอบกองการ์ด (แทน PileEdge ของ DOM): แผ่นซ้อนยื่นลงล่างของจอ uDepth px · เส้นขอบจางทุกชั้น */
const PILE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec2 uSize;    // ขนาดรวม (การ์ด + ความหนาของกอง)
uniform float uDepth;
uniform float uAA;
uniform vec3 uColor;
uniform float uOpacity;
float sdRB(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
void main() {
  vec2 p = vUv * uSize;
  vec2 card = vec2(uSize.x, uSize.y - uDepth);
  float r = min(card.x, card.y) * 0.075;
  // แผ่นล่างสุด (ยื่นลง uDepth) รวมกับแผ่นบน = เห็นเป็นขอบหนา
  float d = sdRB(p - vec2(uSize.x * 0.5, uDepth + card.y * 0.5), card * 0.5, r);
  float d2 = sdRB(p - vec2(uSize.x * 0.5, card.y * 0.5 + uDepth * 0.5), vec2(card.x * 0.5, (card.y + uDepth) * 0.5), r);
  float a = clamp(0.5 - min(d, d2) / uAA, 0.0, 1.0);
  // เส้นชั้นการ์ดจาง ๆ ตามแนวนอนในส่วนที่ยื่น
  float layer = step(card.y, p.y) * (0.5 + 0.5 * step(0.5, fract(p.y)));
  vec3 col = mix(uColor, vec3(0.58, 0.64, 0.72), 0.18 * layer);
  gl_FragColor = vec4(col, 1.0) * a * uOpacity;
}`;

/** พื้นหลังกล่องที่ครอบการ์ด: ช่องบนแผ่นสนาม (.slot-frame) / แอ่ง Field (.field-well) · เลียนแบบ index.css (พื้น + เงาด้านใน) */
const PANEL_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec2 uSize;
uniform float uR;
uniform float uAA;
uniform float uKind;    // 0 = ช่อง, 1 = แอ่ง Field, 2 = พื้นหลังกล่องอื่นที่ครอบการ์ด (สีเดียว = uTint)
uniform float uTop;
uniform vec4 uTint;     // แอ่ง Field: สีพื้นตอนลากการ์ดมาปล่อย (a = 0 = ไม่มี)
uniform float uAura;    // แอ่ง Field: แสงฝั่งที่ต้องตัดสินใจ (ไล่สีจากขอบนอก + ขอบเรือง + เส้นแสงลอย · Board.tsx ng-field-aura)
uniform vec3 uAuraCol;
uniform float uTime;
uniform float uVh;      // 1vh (px ของระนาบ): เส้นแสงลอยขึ้น 34vh
uniform float uOpacity;
float sdRB(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
vec4 over(vec4 dst, vec3 c, float a) {
  return vec4(c * a + dst.rgb * (1.0 - a), a + dst.a * (1.0 - a));
}
void main() {
  vec2 p = vUv * uSize;
  float d = sdRB(p - uSize * 0.5, uSize * 0.5, uR);
  float inside = clamp(0.5 - d / uAA, 0.0, 1.0);
  if (inside <= 0.0) discard;
  vec2 o = uTop > 0.5 ? uSize - p : p;
  float oy = o.y / uSize.y;
  vec4 col = vec4(0.0);
  if (uKind < 0.5) {
    // linear-gradient(180deg, rgba(15,23,42,.85), rgba(2,6,23,.75))
    vec3 c = mix(vec3(15.0, 23.0, 42.0), vec3(2.0, 6.0, 23.0), oy) / 255.0;
    col = over(col, c, mix(0.85, 0.75, oy));
    // เงาด้านใน: inset 0 6px 14px rgba(0,0,0,.9) + inset 0 2px 2px rgba(0,0,0,.7)
    col = over(col, vec3(0.0), 0.9 * (1.0 - smoothstep(0.0, 14.0, o.y + 2.0)) * 0.8);
    col = over(col, vec3(0.0), 0.7 * (1.0 - smoothstep(0.0, 3.0, o.y)));
    col = over(col, vec3(1.0), 0.12 * (1.0 - smoothstep(0.0, 1.5, uSize.y - o.y)));
  } else if (uKind < 1.5) {
    col = over(col, vec3(0.0), 0.15);
    if (uTint.a > 0.0) col = over(col, uTint.rgb, uTint.a);
    // inset 0 6px 16px rgba(0,0,0,.7) + inset 0 2px 3px rgba(0,0,0,.6)
    col = over(col, vec3(0.0), 0.7 * (1.0 - smoothstep(0.0, 16.0, o.y + 2.0)) * 0.8);
    col = over(col, vec3(0.0), 0.6 * (1.0 - smoothstep(0.0, 4.0, o.y)));
    if (uAura > 0.5) {
      // ไล่สีจากขอบนอก (ขอบล่างของแอ่งในพิกัดของแผ่น): .55 → .24 (45%) → .08 (75%) → 0 (98%) · กระพริบ 2.6 วิ · screen
      float y = 1.0 - oy;
      float a = y < 0.45 ? mix(0.55, 0.24, y / 0.45) : y < 0.75 ? mix(0.24, 0.08, (y - 0.45) / 0.3) : mix(0.08, 0.0, clamp((y - 0.75) / 0.23, 0.0, 1.0));
      float pulse = mix(0.75, 1.0, 0.5 - 0.5 * cos(6.2831853 * uTime / 2.6));
      float yb = uSize.y - o.y;
      // ขอบนอกเป็นเส้นแสง + เรืองด้านใน (inset 0 -3px / inset 0 -26px 40px -18px / inset 0 0 22px)
      a += 0.85 * (1.0 - smoothstep(0.0, 3.0, yb));
      a += 0.75 * exp(-yb / 14.0) * 0.6;
      float edge = min(min(o.x, uSize.x - o.x), min(o.y, yb));
      a += 0.35 * exp(-edge / 9.0);
      vec3 add = uAuraCol * clamp(a, 0.0, 1.2) * pulse;
      // เส้นแสงลอย 16 เส้น (FIELD_STREAKS ใน Board.tsx: ตำแหน่ง/ความยาว/จังหวะเดียวกัน)
      for (int i = 0; i < 16; i++) {
        float fi = float(i);
        float left = mod(fi * 6.3 + mod(fi, 3.0) * 5.0 + 2.0, 98.0) / 100.0;
        float delay = mod(fi * 0.41, 3.0);
        float dur = 2.0 + mod(fi, 4.0) * 0.45;
        float h = 36.0 + mod(fi * 17.0, 50.0);
        if (uTime < delay) continue;
        float t = fract((uTime - delay) / dur);
        float e = t * t * (1.0 + 0.4 * (1.0 - t));          // ease-in โดยประมาณ
        float off = 34.0 * uVh * e;
        float py = (yb - off) / h;                            // 0..1 ตามความยาวเส้น
        if (py < 0.0 || py > 1.0) continue;
        float prof = 1.0 - abs(py * 2.0 - 1.0);
        float dx = abs(o.x - left * uSize.x - 1.0);
        float core = 1.0 - smoothstep(0.6, 1.4, dx);
        float glow = exp(-dx * dx / 32.0) * 0.9;
        float op = t < 0.15 ? t / 0.15 : 1.0 - (t - 0.15) / 0.85;
        add += uAuraCol * 0.9 * prof * max(core, glow) * op;
      }
      col.rgb = 1.0 - (1.0 - col.rgb) * (1.0 - clamp(add, 0.0, 1.0));
      col.a = max(col.a, min(1.0, max(add.r, max(add.g, add.b))));
    }
  }
  if (uKind > 1.5) col = over(col, uTint.rgb, uTint.a);
  gl_FragColor = col * inside * uOpacity;
}`;

/** เงานุ่มใต้การ์ด */
const SHADOW_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec2 uSize;   // ขนาดแผ่นเงา (รวมระยะฟุ้ง)
uniform float uBlur;
uniform float uOpacity;
float sdRB(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
void main() {
  vec2 p = vUv * uSize - uSize * 0.5;
  float d = sdRB(p, uSize * 0.5 - uBlur, 6.0);
  float a = 0.55 * (1.0 - smoothstep(-uBlur * 0.6, uBlur, d));
  gl_FragColor = vec4(0.0, 0.0, 0.0, a) * uOpacity;
}`;

type FloorMesh = {
  mesh: THREE_NS.Mesh;
  mat: THREE_NS.ShaderMaterial;
  seen: boolean;
};
type PanelMesh = FloorMesh;
/** รอยร้าวตามไลฟ์ (FieldCracks) = SVG → ภาพ → พื้นผิว · key = ข้อความ SVG ล่าสุดที่ส่งไปแปลง */
type CrackMesh = FloorMesh & { key: string; tex: THREE_NS.Texture | null };

/**
 * กล่อง DOM ที่ครอบภาพการ์ดและมีพื้นหลัง (เช่น กรอบช่องเน็กซัส / โซนนอกมือ / เพลง) อยู่เหนือแคนวาส = ทับการ์ดจนมืด (เจ้าของโปรเจกต์ทัก 2026-12-17)
 * → จดสีพื้นไว้ที่ data-ng-bg แล้วทำพื้น DOM โปร่ง (index.css html.gfx-newgen .ng-lift-bg) · ฉากวาดพื้นนั้นแทนใต้การ์ด (PANEL_FRAG kind 2)
 * ทำครั้งเดียวต่อกล่อง (สีที่เปลี่ยนทีหลังไม่ตาม) · ไม่รวมกล่องที่ฉากวาดเองอยู่แล้ว (.slot-frame / .field-well / data-ng-face)
 */
const colorProbe = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d", { willReadFrequently: true }) : null;
const colorCache = new Map<string, string | null>();
/** สี CSS ใด ๆ (รวม oklch ของ Tailwind v4) → "r,g,b,a" (a = 0 = ไม่มีสี → null) */
function cssRgba(c: string): string | null {
  if (!c || c === "transparent" || c === "rgba(0, 0, 0, 0)") return null;
  if (colorCache.has(c)) return colorCache.get(c)!;
  let out: string | null = null;
  if (colorProbe) {
    colorProbe.clearRect(0, 0, 1, 1);
    colorProbe.fillStyle = "#000";
    colorProbe.fillStyle = c;
    colorProbe.fillRect(0, 0, 1, 1);
    const d = colorProbe.getImageData(0, 0, 1, 1).data;
    const a = d[3]! / 255;
    // getImageData คืนค่าแบบ un-premultiplied
    if (a > 0.01) out = `${d[0]},${d[1]},${d[2]},${a.toFixed(3)}`;
  }
  colorCache.set(c, out);
  return out;
}
function liftBackgrounds(img: Element) {
  const mat = img.closest("[data-mat]");
  for (let a = img.parentElement; a && a !== mat; a = a.parentElement) {
    if (a.dataset.ngBg !== undefined || a.hasAttribute("data-ng-face") || a.classList.contains("slot-frame") || a.classList.contains("field-well")) continue;
    const col = cssRgba(cs(a).backgroundColor);
    if (!col) continue;
    a.dataset.ngBg = col;
    a.classList.add("ng-lift-bg");
  }
}

/** z-index ของกล่องนี้ในบริบทการซ้อน (ไม่ได้กำหนด = 0 = ตามลำดับ DOM) */
function zOf(el: Element): number {
  const s = cs(el);
  if (s.position === "static" || s.zIndex === "auto") return 0;
  return parseInt(s.zIndex, 10) || 0;
}
/**
 * เรียงภาพการ์ดตามลำดับที่เบราว์เซอร์วาด: เทียบ z-index ของกล่องแรกที่แยกทางกัน (บรรพบุรุษคนละกล่อง) · เท่ากัน = ลำดับ DOM
 * (ใกล้เคียง CSS stacking พอสำหรับกระดาน: z-index ซ้อนในกล่องเดียวกัน)
 */
function paintOrder(imgs: HTMLImageElement[], stop: Element): HTMLImageElement[] {
  const chains = new Map<Element, Element[]>();
  const chainOfEl = (el: Element) => {
    let c = chains.get(el);
    if (!c) {
      c = [];
      for (let a: Element | null = el; a && a !== stop; a = a.parentElement) c.push(a);
      c.reverse();
      chains.set(el, c);
    }
    return c;
  };
  const idx = new Map(imgs.map((im, i) => [im, i] as const));
  return [...imgs].sort((a, b) => {
    const ca = chainOfEl(a);
    const cb = chainOfEl(b);
    let i = 0;
    while (i < ca.length && i < cb.length && ca[i] === cb[i]) i++;
    if (i < ca.length && i < cb.length) {
      const d = zOf(ca[i]!) - zOf(cb[i]!);
      if (d !== 0) return d;
    }
    return idx.get(a)! - idx.get(b)!;
  });
}

/** ขนาดภาพตัวหนังสือ "สนาม / Field" (px ของระนาบ) */
const MARK_W = 320;
const MARK_H = 120;
/** ตัวหนังสือกลางแอ่ง Field วาดลง canvas ด้วยฟอนต์/ข้อความจาก DOM (ng-field-mark: ภาษาตามที่ตั้ง) */
function markTexture(THREE: typeof import("three"), el: HTMLElement): THREE_NS.Texture {
  const k = 2;
  const cv = document.createElement("canvas");
  cv.width = MARK_W * k;
  cv.height = MARK_H * k;
  const g = cv.getContext("2d")!;
  g.scale(k, k);
  g.textAlign = "center";
  g.textBaseline = "middle";
  const [small, big] = [...el.children] as HTMLElement[];
  if (small) {
    const s = getComputedStyle(small);
    g.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    g.fillStyle = "rgba(255,255,255,0.15)";
    const txt = small.textContent ?? "";
    // tracking 0.4em: วางทีละตัว
    const sp = parseFloat(s.fontSize) * 0.4;
    const chars = [...txt];
    const widths = chars.map((c) => g.measureText(c).width + sp);
    let x = MARK_W / 2 - widths.reduce((a, b) => a + b, 0) / 2;
    g.textAlign = "left";
    chars.forEach((c, i) => {
      g.fillText(c, x, MARK_H / 2 - 36);
      x += widths[i]!;
    });
    g.textAlign = "center";
  }
  if (big) {
    const s = getComputedStyle(big);
    g.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    g.fillStyle = "rgba(0,0,0,0.3)";
    g.fillText(big.textContent ?? "", MARK_W / 2, MARK_H / 2 + 12);
    g.fillStyle = "rgba(255,255,255,0.10)";
    g.fillText(big.textContent ?? "", MARK_W / 2, MARK_H / 2 + 10);
  }
  return new THREE.CanvasTexture(cv);
}

/** ภาพ SVG/โปร่งใส วางบนแผ่น (สีแบบ premultiplied) */
const IMAGE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform float uOpacity;
void main() {
  vec4 c = texture2D(uTex, vec2(vUv.x, 1.0 - vUv.y));
  gl_FragColor = vec4(c.rgb * c.a, c.a) * uOpacity;
}`;
type CardMesh = {
  mesh: THREE_NS.Mesh;
  front: THREE_NS.ShaderMaterial;
  side: THREE_NS.ShaderMaterial;
  shadow: THREE_NS.Mesh;
  shadowMat: THREE_NS.ShaderMaterial;
  /** กองการ์ด (เด็ค/แทรช): ขอบซ้อนใต้การ์ดบนสุด */
  pile: THREE_NS.Mesh;
  pileMat: THREE_NS.ShaderMaterial;
  seen: boolean;
};

/** ความหนาการ์ด / ระยะเงา (px ของระนาบ) */
const THICK = 3;
const SHADOW_DY = 7;
const SHADOW_BLUR = 9;

export function NewGenBoard() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let stage: Stage | null = null;
    let disposed = false;
    const floors = new Map<Element, FloorMesh>();
    const cards = new Map<Element, CardMesh>();
    const panels = new Map<Element, PanelMesh>();
    const cracks = new Map<Element, CrackMesh>();
    const marks = new Map<Element, FloorMesh>();
    const textures = new Map<string, THREE_NS.Texture>();
    let imgTex: THREE_NS.Texture | null = null;
    let imgAspect = 1;
    const t0 = performance.now();

    /** ระนาบ → ฉาก (y ของฉากขึ้นบน) × ตำแหน่งวัตถุในระนาบ */
    const place = (
      st: Stage,
      sp: BoardSpace,
      mesh: THREE_NS.Object3D,
      cx: number,
      cy: number,
      w: number,
      h: number,
      depth: number,
      z: number,
      rotDeg: number,
    ) => {
      const local = new DOMMatrix()
        .translate(cx, cy, z)
        .rotate(0, 0, rotDeg)
        .scale(w, h, depth);
      const full = new DOMMatrix()
        .scale(1, -1, 1)
        .multiply(sp.full)
        .multiply(local);
      mesh.matrix.fromArray(full.toFloat32Array());
      mesh.matrixWorldNeedsUpdate = true;
    };

    /**
     * พื้นผิวภาพการ์ด: วาดลง canvas ขนาดพอดีกับที่แสดงจริง (เบราว์เซอร์ย่อภาพคุณภาพสูง) แล้วไม่ใช้ mipmap = คมเท่าแบบเดิม
     * (ภาพย่อ 360 px ให้การ์ดจอย่อเองด้วย mipmap = เบลอ) · ส่ง img ตรง ๆ แล้วหลังการ์ดออกดำ จึงผ่าน canvas เสมอ
     * แคชตาม src + ขนาด (ปัดขึ้นทีละ 32 px · สูงสุด 512)
     */
    const texFor = (st: Stage, img: HTMLImageElement, wantW: number): THREE_NS.Texture | null => {
      const src = img.currentSrc || img.src;
      if (!src || !img.complete || img.naturalWidth === 0) return null;
      const tw = Math.min(512, img.naturalWidth, Math.max(32, Math.ceil(wantW / 32) * 32));
      const key = `${src}|${tw}`;
      let tx = textures.get(key);
      if (!tx) {
        const cv = document.createElement("canvas");
        cv.width = tw;
        cv.height = Math.max(1, Math.round((img.naturalHeight / img.naturalWidth) * tw));
        const g = cv.getContext("2d");
        if (g) {
          g.imageSmoothingEnabled = true;
          g.imageSmoothingQuality = "high";
          g.drawImage(img, 0, 0, cv.width, cv.height);
        }
        tx = new st.THREE.CanvasTexture(cv);
        // ไม่ตั้ง SRGBColorSpace: shader ที่เขียนเองไม่แปลงกลับเป็น sRGB ตอนวาด → อ่านค่าสีตรง ๆ แล้ววาดตรง ๆ (ตั้งแล้วภาพการ์ดมืด · เจ้าของโปรเจกต์ทัก)
        tx.generateMipmaps = false;
        tx.minFilter = st.THREE.LinearFilter;
        tx.magFilter = st.THREE.LinearFilter;
        textures.set(key, tx);
      }
      return tx;
    };

    /**
     * อ่านตำแหน่ง/สไตล์จาก DOM เฉพาะตอนมีอะไรเปลี่ยน (อ่านทุกเฟรม = บังคับคำนวณสไตล์/เลย์เอาต์ทั้งหน้า: หนักบนมือถือ)
     * เปลี่ยน = DOM ของเกมถูกแก้ (MutationObserver) / มีแอนิเมชันที่ไม่วนซ้ำกำลังเล่น (transition, จอสั่น, Fx แบบ el.animate) /
     * เมาส์ขยับ / ย่อขยาย / เลื่อนจอ / ฉากเปิดเกม · ไม่เปลี่ยน = ใช้ตำแหน่งเดิม อัปเดตแค่เวลาของแอนิเมชันใน shader
     */
    let dirtyUntil = 0;
    const markDirty = (ms = 120) => {
      dirtyUntil = Math.max(dirtyUntil, performance.now() + ms);
    };
    markDirty(1000);
    const root = el.parentElement ?? document.body;
    // เฉพาะที่เปลี่ยนในกระดาน หรือ element ที่ครอบกระดาน: DOM ของฉาก Fx (นอกกระดาน) เปลี่ยนทุกจังหวะระหว่างฉากโจมตี
    // ถ้านับด้วย = อ่านกระดานใหม่ทั้งหมดทุกเฟรมตลอดฉาก (มือถือเฟรมสะดุด)
    const mo = new MutationObserver((recs) => {
      const tilt = lastSp?.tiltEl;
      if (!tilt || !tilt.isConnected) return markDirty(120);
      for (const r of recs) {
        const tg = r.target;
        if (tilt.contains(tg) || tg.contains(tilt)) return markDirty(120);
      }
    });
    mo.observe(root, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: [
        "class",
        "style",
        "data-acting",
        "data-aura",
        "data-ng-pile",
        "src",
      ],
    });
    const onMove = () => markDirty(150);
    const onResize = () => markDirty(400);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("resize", onResize);
    document.addEventListener("scroll", onResize, {
      capture: true,
      passive: true,
    });
    /** แอนิเมชันที่ไม่วนซ้ำกำลังเล่นอยู่ไหม · เป้าหมายของแอนิเมชันที่วนไม่จบ (เช่น หลังการ์ดเบิร์สที่จางเป็นจังหวะ) */
    const animState = () => {
      let finite = false;
      const loops = new Set<Element>();
      // แอนิเมชันของฉาก Fx ที่อยู่นอกกระดาน (การ์ดบิน ป้าย แสง) ไม่ขยับอะไรบนกระดาน: ไม่ต้องอ่านกระดานใหม่ทุกเฟรม
      // (ฉากโจมตีบนมือถือ: เคยอ่านใหม่ทุกเฟรมตลอดฉาก = เฟรมสะดุด) · นับเฉพาะที่อยู่ในกระดาน หรือครอบกระดาน (จอสั่น)
      const tilt = lastSp?.tiltEl ?? null;
      for (const a of document.getAnimations()) {
        if (a.playState !== "running") continue;
        const end = a.effect?.getComputedTiming().endTime;
        const tg = (a.effect as KeyframeEffect | null)?.target;
        if (end === Infinity) {
          if (tg) loops.add(tg);
        } else if (!finite && (!tg || !tilt || !tilt.isConnected || tilt.contains(tg) || tg.contains(tilt))) finite = true;
      }
      return { finite, loops };
    };
    /** การ์ดที่ความทึบขยับตามแอนิเมชันวนไม่จบ: อ่านความทึบใหม่ทุกเฟรม */
    let live: { img: HTMLImageElement; cm: CardMesh }[] = [];
    let lastSp: BoardSpace | null = null;
    let lastHr = "";

    const frame = (t: number, st: Stage): boolean => {
      const { THREE, scene } = st;
      const hr = el.getBoundingClientRect();
      const hrKey = `${hr.left},${hr.top},${hr.width},${hr.height}`;
      if (hrKey !== lastHr) {
        lastHr = hrKey;
        markDirty(200);
      }
      const anim = animState();
      const full =
        anim.finite ||
        performance.now() < dirtyUntil ||
        !!document.documentElement.dataset.boardSetup ||
        !lastSp;
      const time = (t - t0) / 1000;
      if (!full) {
        // กระดานนิ่ง: เดินเวลาของแสงกวาด/กรอบหมุน/ออร่า + ความทึบของการ์ดที่จางเป็นจังหวะ
        const motion = effects().matMotion ? 1 : 0;
        for (const m of floors.values()) {
          m.mat.uniforms.uTime!.value = time;
          m.mat.uniforms.uMotion!.value = motion;
        }
        // แอ่ง Field: ออร่า (กระพริบ + เส้นแสงลอย) เดินตามเวลา
        for (const m of panels.values()) m.mat.uniforms.uTime!.value = time;
        for (const { img, cm } of live) {
          if (!lastSp || !img.isConnected) continue;
          const ch = chainOf(img, lastSp.tiltEl);
          const op = ch.hidden ? 0 : ch.opacity;
          cm.front.uniforms.uOpacity!.value =
            cm.side.uniforms.uOpacity!.value =
            cm.shadowMat.uniforms.uOpacity!.value =
            cm.pileMat.uniforms.uOpacity!.value =
              op;
        }
        return true;
      }
      const sp = boardSpace(hr);
      lastSp = sp;
      live = [];
      for (const m of floors.values()) m.seen = false;
      for (const m of cards.values()) m.seen = false;
      for (const m of panels.values()) m.seen = false;
      if (sp) {
        if (IMG.playmat && !imgTex) {
          imgTex = new THREE.TextureLoader().load(IMG.playmat, (tx) => {
            const im = tx.image as HTMLImageElement;
            imgAspect = im.width / Math.max(1, im.height);
          });
          // อ่านค่าสีตรง ๆ (ดูหมายเหตุที่พื้นผิวการ์ด)
        }
        const aa = 1 / Math.max(0.3, sp.k);
        const motion = effects().matMotion ? 1 : 0;

        // พื้นสนาม
        for (const mat of document.querySelectorAll<HTMLElement>(
          "[data-mat]",
        )) {
          let fm = floors.get(mat);
          if (!fm) {
            const sm = new THREE.ShaderMaterial({
              vertexShader: VERT,
              fragmentShader: FLOOR_FRAG,
              transparent: true,
              premultipliedAlpha: true,
              depthTest: false,
              depthWrite: false,
              side: THREE.DoubleSide,
              uniforms: {
                uSize: { value: new THREE.Vector2() },
                uM: { value: 0 },
                uS: { value: 1 },
                uAA: { value: 1 },
                uTop: { value: 0 },
                uActive: { value: 0 },
                uAura: { value: 0 },
                uTime: { value: 0 },
                uMotion: { value: 1 },
                uOpacity: { value: 1 },
                uImg: { value: null },
                uHasImg: { value: 0 },
                uImgAspect: { value: 1 },
              },
            });
            const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sm);
            mesh.matrixAutoUpdate = false;
            mesh.frustumCulled = false;
            mesh.renderOrder = 0;
            scene.add(mesh);
            fm = { mesh, mat: sm, seen: false };
            floors.set(mat, fm);
          }
          fm.seen = true;
          const ch = chainOf(mat, sp.tiltEl);
          const r = mat.getBoundingClientRect();
          const [cx, cy] = sp.toPlane(
            r.left - hr.left + r.width / 2,
            r.top - hr.top + r.height / 2,
          );
          const s = ch.scale;
          const w = mat.offsetWidth * s;
          const h = mat.offsetHeight * s;
          const M = MARGIN * s;
          const u = fm.mat.uniforms;
          (u.uSize!.value as THREE_NS.Vector2).set(w, h);
          u.uM!.value = M;
          u.uS!.value = s;
          u.uAA!.value = aa;
          u.uTop!.value = mat.classList.contains("mat-top") ? 1 : 0;
          u.uActive!.value = mat.dataset.acting ? 1 : 0;
          u.uAura!.value = mat.dataset.aura ? 1 : 0;
          u.uTime!.value = time;
          u.uMotion!.value = motion;
          u.uOpacity!.value = ch.hidden ? 0 : ch.opacity;
          u.uImg!.value = imgTex;
          u.uHasImg!.value = imgTex ? 1 : 0;
          u.uImgAspect!.value = imgAspect;
          // แผ่นคู่แข่งหมุน 180° = สี่เหลี่ยมเดิม (shader ใช้พิกัดของแผ่นเองแล้ว) · ไม่หมุน mesh
          place(st, sp, fm.mesh, cx, cy, w + 2 * M, h + 2 * M, 1, 0, 0);
        }

        // รอยร้าวตามไลฟ์: เหนือพื้นสนาม ใต้กล่องช่อง/การ์ด · แปลง SVG ใหม่เฉพาะตอนเนื้อหาเปลี่ยน (ภาพใหม่โหลดเสร็จค่อยสลับ = ไม่กระพริบ)
        for (const m of cracks.values()) m.seen = false;
        for (const svg of document.querySelectorAll<SVGSVGElement>('[data-mat] svg[data-ng-cracks]')) {
          const box = svg.getBoundingClientRect();
          const host2 = svg.parentElement as HTMLElement | null;
          if (!host2 || box.width === 0) continue;
          let cm = cracks.get(svg);
          if (!cm) {
            const sm = new THREE.ShaderMaterial({
              vertexShader: VERT,
              fragmentShader: IMAGE_FRAG,
              transparent: true,
              premultipliedAlpha: true,
              depthTest: false,
              depthWrite: false,
              side: THREE.DoubleSide,
              uniforms: { uTex: { value: null }, uOpacity: { value: 1 } },
            });
            const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sm);
            mesh.matrixAutoUpdate = false;
            mesh.frustumCulled = false;
            mesh.renderOrder = 0.5;
            scene.add(mesh);
            cm = { mesh, mat: sm, seen: false, key: '', tex: null };
            cracks.set(svg, cm);
          }
          cm.seen = true;
          const ch = chainOf(host2, sp.tiltEl);
          const w = host2.offsetWidth * ch.scale;
          const h = host2.offsetHeight * ch.scale;
          const key = `${Math.round(w)}x${Math.round(h)}:${svg.innerHTML}`;
          if (key !== cm.key) {
            cm.key = key;
            const clone = svg.cloneNode(true) as SVGSVGElement;
            clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
            clone.setAttribute('width', String(Math.round(w)));
            clone.setAttribute('height', String(Math.round(h)));
            clone.removeAttribute('class');
            const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' }));
            const im = new Image();
            const target = cm;
            im.onload = () => {
              URL.revokeObjectURL(url);
              if (target.key !== key || !cracks.has(svg)) return;
              const k2 = Math.min(2, window.devicePixelRatio || 1);
              const cv = document.createElement('canvas');
              cv.width = Math.max(1, Math.round(w * k2));
              cv.height = Math.max(1, Math.round(h * k2));
              cv.getContext('2d')?.drawImage(im, 0, 0, cv.width, cv.height);
              target.tex?.dispose();
              target.tex = new THREE.CanvasTexture(cv);
              target.mat.uniforms.uTex!.value = target.tex;
              markDirty(50);
            };
            im.onerror = () => URL.revokeObjectURL(url);
            im.src = url;
          }
          const r = host2.getBoundingClientRect();
          const [cx, cy] = sp.toPlane(r.left - hr.left + r.width / 2, r.top - hr.top + r.height / 2);
          cm.mesh.visible = !!cm.tex;
          cm.mat.uniforms.uOpacity!.value = ch.hidden ? 0 : ch.opacity;
          place(st, sp, cm.mesh, cx, cy, w, h, 1, 0.05, ch.rot);
        }
        for (const [k, m] of cracks) {
          if (m.seen) continue;
          scene.remove(m.mesh);
          m.mesh.geometry.dispose();
          m.mat.dispose();
          m.tex?.dispose();
          cracks.delete(k);
        }

        // กล่องที่ครอบการ์ด (ใต้การ์ดทุกใบ เหนือพื้นสนาม)
        let pOrder = 1;
        for (const box of document.querySelectorAll<HTMLElement>(
          "[data-mat] .slot-frame, [data-mat] .field-well, [data-mat] [data-ng-bg]",
        )) {
          if (box.offsetWidth === 0) continue;
          let pm = panels.get(box);
          if (!pm) {
            const sm = new THREE.ShaderMaterial({
              vertexShader: VERT,
              fragmentShader: PANEL_FRAG,
              transparent: true,
              premultipliedAlpha: true,
              depthTest: false,
              depthWrite: false,
              side: THREE.DoubleSide,
              uniforms: {
                uSize: { value: new THREE.Vector2() },
                uR: { value: 8 },
                uAA: { value: 1 },
                uKind: { value: 0 },
                uTop: { value: 0 },
                uTint: { value: new THREE.Vector4() },
                uAura: { value: 0 },
                uAuraCol: { value: new THREE.Vector3() },
                uTime: { value: 0 },
                uVh: { value: 8 },
                uOpacity: { value: 1 },
              },
            });
            const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sm);
            mesh.matrixAutoUpdate = false;
            mesh.frustumCulled = false;
            scene.add(mesh);
            pm = { mesh, mat: sm, seen: false };
            panels.set(box, pm);
          }
          pm.seen = true;
          const ch = chainOf(box, sp.tiltEl);
          const r = box.getBoundingClientRect();
          const [cx, cy] = sp.toPlane(
            r.left - hr.left + r.width / 2,
            r.top - hr.top + r.height / 2,
          );
          const w = box.offsetWidth * ch.scale;
          const h = box.offsetHeight * ch.scale;
          const field = box.classList.contains("field-well");
          const lifted = box.dataset.ngBg;
          const u = pm.mat.uniforms;
          (u.uSize!.value as THREE_NS.Vector2).set(w, h);
          u.uR!.value = lifted ? (parseFloat(cs(box).borderTopLeftRadius) || 0) * ch.scale : (field ? 6 : 8) * ch.scale;
          u.uAA!.value = aa;
          u.uKind!.value = lifted ? 2 : field ? 1 : 0;
          u.uTop!.value = box.closest(".mat-top") ? 1 : 0;
          // ลากการ์ดมาปล่อยบนสนาม: พื้นเหลือง (Board.tsx PlayerMat: bg-yellow-300/15)
          (u.uTint!.value as THREE_NS.Vector4).set(
            253 / 255,
            224 / 255,
            71 / 255,
            field && box.className.includes("bg-yellow-300") ? 0.15 : 0,
          );
          if (lifted) {
            const [lr, lg, lb, la] = lifted.split(",").map(Number) as [number, number, number, number];
            (u.uTint!.value as THREE_NS.Vector4).set(lr / 255, lg / 255, lb / 255, la);
          }
          u.uOpacity!.value = ch.hidden ? 0 : ch.opacity;
          const top = !!box.closest(".mat-top");
          u.uAura!.value = field && box.closest<HTMLElement>("[data-mat]")?.dataset.aura ? 1 : 0;
          (u.uAuraCol!.value as THREE_NS.Vector3).set(top ? 244 / 255 : 56 / 255, top ? 63 / 255 : 189 / 255, top ? 94 / 255 : 248 / 255);
          u.uTime!.value = time;
          u.uVh!.value = window.innerHeight / 100 / Math.max(0.3, sp.k);
          pm.mesh.renderOrder = pOrder;
          pOrder += 0.01;
          // ตัวหนังสือ "สนาม / Field" กลางแอ่ง (ใต้การ์ด)
          if (field) {
            const mk = box.querySelector<HTMLElement>(":scope > .ng-field-mark");
            if (mk) {
              let mm = marks.get(box);
              if (!mm) {
                const sm2 = new THREE.ShaderMaterial({
                  vertexShader: VERT,
                  fragmentShader: IMAGE_FRAG,
                  transparent: true,
                  premultipliedAlpha: true,
                  depthTest: false,
                  depthWrite: false,
                  side: THREE.DoubleSide,
                  uniforms: { uTex: { value: markTexture(THREE, mk) }, uOpacity: { value: 1 } },
                });
                const mesh2 = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sm2);
                mesh2.matrixAutoUpdate = false;
                mesh2.frustumCulled = false;
                scene.add(mesh2);
                mm = { mesh: mesh2, mat: sm2, seen: false };
                marks.set(box, mm);
              }
              mm.seen = true;
              mm.mesh.renderOrder = pOrder;
              pOrder += 0.01;
              mm.mat.uniforms.uOpacity!.value = ch.hidden ? 0 : ch.opacity;
              place(st, sp, mm.mesh, cx, cy, MARK_W * ch.scale, MARK_H * ch.scale, 1, 0.12, ch.rot);
            }
          }
          // หมุน 180° (แผ่นคู่แข่ง) = สี่เหลี่ยมเดิม · shader ใช้พิกัดของกล่องเอง
          place(
            st,
            sp,
            pm.mesh,
            cx,
            cy,
            w,
            h,
            1,
            0.1,
            ch.rot % 180 === 0 ? 0 : ch.rot,
          );
        }

        // การ์ด: ลำดับการวาดแบบ CSS (z-index ของกล่องที่ซ้อนกัน แล้วลำดับ DOM) · เบรฟอยู่หลังการ์ดหลัก ฯลฯ
        // (เดิมใช้ลำดับ DOM อย่างเดียว: กลุ่มอิมาจิน [ซ้าย z-2][อิมาจิน z-1][ขวา z-2] = อิมาจินทับผู้รวมร่างขวา · เจ้าของโปรเจกต์ทัก 86.10.0)
        let order = 10;
        for (const img of paintOrder(
          [...document.querySelectorAll<HTMLImageElement>("[data-mat] img[data-ng-img]")],
          sp.tiltEl,
        )) {
          const face =
            (img.closest("[data-ng-face]") as HTMLElement | null) ?? img;
          if (face.offsetWidth === 0) continue;
          const ch = chainOf(img, sp.tiltEl);
          let cm = cards.get(img);
          if (!cm) {
            const mk = (side: number) =>
              new THREE.ShaderMaterial({
                vertexShader: VERT,
                fragmentShader: CARD_FRAG,
                transparent: true,
                premultipliedAlpha: true,
                depthTest: false,
                depthWrite: false,
                side: THREE.DoubleSide,
                uniforms: {
                  uTex: { value: null },
                  uHasTex: { value: 0 },
                  uSize: { value: new THREE.Vector2() },
                  uAA: { value: 1 },
                  uBright: { value: 1 },
                  uOpacity: { value: 1 },
                  uSide: { value: side },
                  uRing: { value: new THREE.Vector4() },
                },
              });
            const front = mk(0);
            const side = mk(1);
            // BoxGeometry: +x, -x, +y, -y, +z (หน้าการ์ด), -z
            // ไม่ใช้ depth test: วาดตามลำดับกลุ่ม → ด้านหลัง/ด้านข้างก่อน หน้าการ์ด (+z) วาดหลังสุด
            const geo = new THREE.BoxGeometry(1, 1, 1);
            geo.clearGroups();
            for (const i of [5, 0, 1, 2, 3, 4]) geo.addGroup(i * 6, 6, i);
            const mesh = new THREE.Mesh(geo, [
              side,
              side,
              side,
              side,
              front,
              side,
            ]);
            mesh.matrixAutoUpdate = false;
            mesh.frustumCulled = false;
            const shadowMat = new THREE.ShaderMaterial({
              vertexShader: VERT,
              fragmentShader: SHADOW_FRAG,
              transparent: true,
              premultipliedAlpha: true,
              depthTest: false,
              depthWrite: false,
              side: THREE.DoubleSide,
              uniforms: {
                uSize: { value: new THREE.Vector2() },
                uBlur: { value: SHADOW_BLUR },
                uOpacity: { value: 1 },
              },
            });
            const shadow = new THREE.Mesh(
              new THREE.PlaneGeometry(1, 1),
              shadowMat,
            );
            shadow.matrixAutoUpdate = false;
            shadow.frustumCulled = false;
            const pileMat = new THREE.ShaderMaterial({
              vertexShader: VERT,
              fragmentShader: PILE_FRAG,
              transparent: true,
              premultipliedAlpha: true,
              depthTest: false,
              depthWrite: false,
              side: THREE.DoubleSide,
              uniforms: {
                uSize: { value: new THREE.Vector2() },
                uDepth: { value: 0 },
                uAA: { value: 1 },
                uColor: { value: new THREE.Color() },
                uOpacity: { value: 1 },
              },
            });
            const pile = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), pileMat);
            pile.matrixAutoUpdate = false;
            pile.frustumCulled = false;
            scene.add(shadow);
            scene.add(pile);
            scene.add(mesh);
            cm = {
              mesh,
              front,
              side,
              shadow,
              shadowMat,
              pile,
              pileMat,
              seen: false,
            };
            cards.set(img, cm);
          }
          cm.seen = true;
          liftBackgrounds(img);
          // ขนาดที่เห็นจริงบนจอ (px จริง) = กว้างในระนาบ × ย่อกระดาน × ความละเอียดจอ
          const tx = texFor(st, img, face.offsetWidth * ch.scale * sp.k * Math.min(2, window.devicePixelRatio || 1));
          const r = face.getBoundingClientRect();
          const [cx, cy] = sp.toPlane(
            r.left - hr.left + r.width / 2,
            r.top - hr.top + r.height / 2,
          );
          const w = face.offsetWidth * ch.scale;
          const h = face.offsetHeight * ch.scale;
          const op = ch.hidden ? 0 : ch.opacity;
          const th = THICK * ch.scale;
          for (const m of [cm.front, cm.side]) {
            const u = m.uniforms;
            u.uTex!.value = tx;
            u.uHasTex!.value = tx ? 1 : 0;
            (u.uSize!.value as THREE_NS.Vector2).set(w, h);
            u.uAA!.value = aa;
            u.uBright!.value = ch.bright;
            u.uOpacity!.value = op;
          }
          // เบรฟที่รวมร่าง: วงเขียว (ring-2 emerald-300) ของ DOM อยู่เหนือแคนวาส = ทับการ์ดหลัก → วาดในฉากแทน (index.css ปิดวง DOM)
          // ตอนเป็นเป้าให้เลือก (ring-4 fuchsia) ยังใช้วง DOM (ต้องเห็นชัดเสมอ)
          const braveBox = img.closest<HTMLElement>("[data-brave-card]");
          (cm.front.uniforms.uRing!.value as THREE_NS.Vector4).set(110 / 255, 231 / 255, 183 / 255, braveBox && !braveBox.classList.contains("ring-4") ? 1 : 0);
          cm.shadowMat.uniforms.uOpacity!.value = op;
          (cm.shadowMat.uniforms.uSize!.value as THREE_NS.Vector2).set(
            w + 2 * SHADOW_BLUR,
            h + 2 * SHADOW_BLUR,
          );
          // กองการ์ด: แผ่นซ้อน (PileEdge) อยู่ในกล่องเดียวกับกล่องที่เลื่อนการ์ดบนสุดขึ้น
          const pileEl =
            face.parentElement?.parentElement?.querySelector<HTMLElement>(
              ":scope > [data-ng-pile]",
            );
          const depth = pileEl ? Number(pileEl.dataset.ngPile) * ch.scale : 0;
          cm.mesh.visible = cm.shadow.visible = op > 0.005;
          cm.pile.visible = cm.mesh.visible && depth > 0;
          cm.shadow.renderOrder = order++;
          cm.pile.renderOrder = order++;
          cm.mesh.renderOrder = order++;
          place(
            st,
            sp,
            cm.shadow,
            cx,
            cy + (SHADOW_DY * ch.scale + depth),
            w + 2 * SHADOW_BLUR,
            h + 2 * SHADOW_BLUR + depth,
            1,
            0.5,
            ch.rot,
          );
          if (depth > 0) {
            const pu = cm.pileMat.uniforms;
            (pu.uSize!.value as THREE_NS.Vector2).set(w, h + depth);
            pu.uDepth!.value = depth;
            pu.uAA!.value = aa;
            (pu.uColor!.value as THREE_NS.Color).set(
              pileEl?.dataset.ngPileFace ? 0x1e293b : 0x0f172a,
            );
            pu.uOpacity!.value = op;
            // กองยื่นลงล่างของจอเสมอ (การ์ดบนสุดถูกยกขึ้น depth px)
            place(st, sp, cm.pile, cx, cy + depth / 2, w, h + depth, 1, 0.3, 0);
          }
          place(st, sp, cm.mesh, cx, cy, w, h, th, th / 2 + 0.6, ch.rot);
          if (
            anim.loops.size > 0 &&
            img.closest("[data-mat]") &&
            [...anim.loops].some((x) => x.contains(img))
          )
            live.push({ img, cm });
        }
      }
      for (const [k, m] of floors) {
        if (m.seen) continue;
        scene.remove(m.mesh);
        m.mesh.geometry.dispose();
        m.mat.dispose();
        floors.delete(k);
      }
      for (const [k, m] of panels) {
        if (m.seen) continue;
        scene.remove(m.mesh);
        m.mesh.geometry.dispose();
        m.mat.dispose();
        panels.delete(k);
        const mm = marks.get(k);
        if (mm) {
          scene.remove(mm.mesh);
          mm.mesh.geometry.dispose();
          (mm.mat.uniforms.uTex!.value as THREE_NS.Texture | null)?.dispose();
          mm.mat.dispose();
          marks.delete(k);
        }
      }
      for (const [k, m] of cards) {
        if (m.seen) continue;
        scene.remove(m.mesh, m.shadow, m.pile);
        m.mesh.geometry.dispose();
        m.shadow.geometry.dispose();
        m.pile.geometry.dispose();
        m.pileMat.dispose();
        m.front.dispose();
        m.side.dispose();
        m.shadowMat.dispose();
        cards.delete(k);
      }
      // ภาพที่ไม่มีการ์ดใช้แล้ว (เช่น สลับภาพย่อ → ภาพเต็ม) คืนหน่วยความจำการ์ดจอ
      if (textures.size > 80) {
        const used = new Set<THREE_NS.Texture>();
        for (const m of cards.values())
          if (m.front.uniforms.uTex!.value)
            used.add(m.front.uniforms.uTex!.value as THREE_NS.Texture);
        for (const [k, tx] of textures)
          if (!used.has(tx)) (tx.dispose(), textures.delete(k));
      }
      return true;
    };

    void createStage(el, frame).then((st) => {
      if (!st) return;
      // วัตถุใช้เมทริกซ์ projective ของ CSS (มี w): ขยายช่วงลึกของกล้องไม่ให้ถูกตัด
      st.camera.near = -1e5;
      st.camera.far = 1e5;
      st.camera.updateProjectionMatrix();
      if (disposed) st.dispose();
      else stage = st;
    });
    return () => {
      disposed = true;
      mo.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("scroll", onResize, { capture: true });
      imgTex?.dispose();
      for (const tx of textures.values()) tx.dispose();
      stage?.dispose();
    };
  }, []);
  return (
    <div
      ref={host}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0"
    />
  );
}

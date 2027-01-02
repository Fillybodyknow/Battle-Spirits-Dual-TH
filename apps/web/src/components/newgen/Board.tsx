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
import { useGame } from "../../store";
import { prefs } from "../../prefs";
import { effects, holdProbe, idleFrameMs, lightFx, resScale } from "../../gfx";
import { boardSpace, chainOf, cs, type BoardSpace } from "./boardSpace";
import { cardCanvas } from "./cardBitmap";
import { createStage, type Stage } from "./Stage";
import { fieldThemeOf } from "./fieldThemes";
import { ARENA_SHOW_FRAG, bakeArena, type ArenaBake, type ArenaLayout, type Rect } from "./arena";
import { buildArenaProps, type ArenaProps } from "./arenaProps";
import { slowNow } from "../../slowClock";
import { FOIL_GLSL, foilKind, foilTick, foilUniforms } from "./foilShader";
import { BREAK_POP, createBurst, type BreakBurst } from "./fieldBreak";
import { damagePending, fieldHits, hitSig, type FieldHit } from "../../fieldDamage";

/** ระยะเผื่อรอบแผ่นสนาม (px ของระนาบ) สำหรับเงาตกบนโต๊ะ / ขอบหนา / แสงเรือง */
const MARGIN = 40;

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// ---------------------------------------------------------------- พื้นสนาม

/**
 * แผ่นสนาม: ลายพื้นทั้งหมดอยู่ในภาพของอารีนา (arena.ts · uReady = 1) · ที่นี่วาดแค่กรอบทอง/แสงฝั่ง/แสงกวาด ทับด้านบน
 * ระหว่างภาพยังวาดไม่เสร็จ = พื้นสีเรียบของธีม · มีไฟล์ playmat = แสดงภาพนั้นแทน
 */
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
uniform float uReady;   // 1 = ภาพพื้นของอารีนาพร้อมแล้ว
uniform vec3 uBase;     // สีพื้นระหว่างรอ
uniform vec3 uLine;     // เส้นขอบแผ่น (สีธีม)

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

  // ทั้งกระดานลึกลงไปในพื้น (เจ้าของโปรเจกต์ 2026-12-21): ไม่มีเงาใต้แผ่น/ขอบหนาแบบแผ่นยกลอย · ขอบแอ่งวาดในภาพอารีนา
  float d = sdRB(c, hs, r);
  if (act) col = over(col, hex(250.0, 204.0, 21.0), 0.25 * (1.0 - smoothstep(0.0, 24.0 * uS, d)) * step(0.0, d));

  float inside = cover(d, aa);
  if (inside > 0.0) {
    vec2 o = uTop > 0.5 ? uSize - p : p;
    vec2 ou = o / uSize;
    vec3 base = uBase;
    float ba = 1.0 - uReady;
    if (uHasImg > 0.5) {
      float ma = uSize.x / uSize.y;
      vec2 iu = ou;
      if (ma > uImgAspect) iu.y = 0.5 + (iu.y - 0.5) * uImgAspect / ma;
      else iu.x = 0.5 + (iu.x - 0.5) * ma / uImgAspect;
      base = texture2D(uImg, vec2(iu.x, 1.0 - iu.y)).rgb * 0.55;
      ba = 1.0;
    }
    col = over(col, base, inside * ba);
    vec3 add = vec3(0.0);
    if (uAura > 0.5) {
      float y = 1.0 - ou.y;
      float a = y < 0.45 ? mix(0.26, 0.10, y / 0.45) : mix(0.10, 0.0, clamp((y - 0.45) / 0.35, 0.0, 1.0));
      float pulse = mix(0.75, 1.0, 0.5 - 0.5 * cos(2.0 * PI * uTime / 2.6));
      add += (uTop > 0.5 ? hex(244.0, 63.0, 94.0) : hex(56.0, 189.0, 248.0)) * a * pulse;
    }
    if (uMotion > 0.5) {
      float sx = ou.x * uSize.x / uSize.y * 0.6 + ou.y * 0.16;
      float cpos = mix(-0.4, 1.4, 0.5 - 0.5 * cos(2.0 * PI * uTime / 9.0));
      add += 0.05 * exp(-pow((sx - cpos) / 0.09, 2.0));
    }
    col.rgb += add * inside * (1.0 - 0.5 * col.rgb);

    float band = inside * (1.0 - smoothstep(2.0 * uS - aa * 0.5, 2.0 * uS + aa * 0.5, -d));
    if (!act) col = over(col, uLine, 0.16 * band);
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
${FOIL_GLSL}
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
  col = foilShade(col, vUv, uSize);
  // แสงสะท้อนผิวเคลือบ: มุมซ้ายบนสว่างขึ้นเล็กน้อย · ขอบมืดลงนิด (มีความลึก)
  vec2 u = vUv;
  col += vec3(1.0) * 0.07 * smoothstep(0.75, 0.0, length(u - vec2(0.15, 0.1)));
  // ขอบมืดกว้างตามขนาดการ์ด (เดิม 6 px คงที่ = การ์ดเล็ก เช่น เน็กซัส มืดเกือบทั้งใบ · เจ้าของโปรเจกต์ทัก 2026-12-21)
  col *= 1.0 - 0.18 * smoothstep(-min(6.0, min(uSize.x, uSize.y) * 0.05), 0.0, d);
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
uniform float uCut;     // ธีมที่แยกโซน: ช่องข้างตัดมุม (px) · แอ่ง Field ไม่มีเส้นขอบสี่เหลี่ยม
uniform vec3 uLine;     // เส้นขอบช่อง Field (สีธีมของฝั่งนี้)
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
  if (uCut > 0.0 && uKind < 0.5) { vec2 cq = abs(p - uSize * 0.5); d = max(d, (cq.x + cq.y - uSize.x * 0.5 - uSize.y * 0.5 + uCut) * 0.7071); }
  float inside = clamp(0.5 - d / uAA, 0.0, 1.0);
  if (inside <= 0.0) discard;
  vec2 o = uTop > 0.5 ? uSize - p : p;
  float oy = o.y / uSize.y;
  vec4 col = vec4(0.0);
  if (uKind < 0.5) {
    // ช่องข้าง (เด็ค / แทรช / ไลฟ์ ฯลฯ): ฟิล์มมืดโปร่ง เห็นแผ่นหินของธีมข้างใต้ แต่ตัวหนังสือยังอ่านออก
    col = over(col, vec3(7.0, 8.0, 12.0) / 255.0, mix(0.74, 0.68, oy));
    col = over(col, vec3(0.0), 0.4 * (1.0 - smoothstep(0.0, 9.0, p.y)));
    col = over(col, vec3(0.0), 0.18 * ((1.0 - smoothstep(0.0, 6.0, p.x)) + (1.0 - smoothstep(0.0, 6.0, uSize.x - p.x))));
    col = over(col, uLine, 0.22 * smoothstep(-1.6, -0.4, d));
  } else if (uKind < 1.5) {
    // ช่อง Field: เห็นลายพื้นของธีมเต็ม ๆ + เส้นขอบสีธีมจาง ๆ
    if (uTint.a > 0.0) col = over(col, uTint.rgb, uTint.a);
    float edge = min(min(p.x, uSize.x - p.x), min(p.y, uSize.y - p.y));
    if (uCut <= 0.0) col = over(col, uLine, 0.18 * (1.0 - smoothstep(0.0, 1.5, edge)));
    if (uAura > 0.5) {
      // ไล่สีจากขอบนอก (ขอบล่างของแอ่งในพิกัดของแผ่น): .55 → .24 (45%) → .08 (75%) → 0 (98%) · กระพริบ 2.6 วิ · screen
      float y = 1.0 - oy;
      float a = 0.62 * (y < 0.45 ? mix(0.55, 0.24, y / 0.45) : y < 0.75 ? mix(0.24, 0.08, (y - 0.45) / 0.3) : mix(0.08, 0.0, clamp((y - 0.75) / 0.23, 0.0, 1.0)));
      float pulse = mix(0.75, 1.0, 0.5 - 0.5 * cos(6.2831853 * uTime / 2.6));
      float yb = uSize.y - o.y;
      // ขอบนอกเป็นเส้นแสง + เรืองด้านใน (inset 0 -3px / inset 0 -26px 40px -18px / inset 0 0 22px)
      a += 0.85 * (1.0 - smoothstep(0.0, 3.0, yb));
      a += 0.75 * exp(-yb / 14.0) * 0.6;
      float edge = min(min(o.x, uSize.x - o.x), min(o.y, yb));
      a += 0.35 * exp(-edge / 9.0);
      // ธีมที่แยกโซน: ไม่มีกรอบสี่เหลี่ยม = แสงนุ่มจากขอบนอก จางหายก่อนถึงขอบแอ่ง
      if (uCut > 0.0) a = 0.30 * smoothstep(0.75, 0.0, y) * smoothstep(0.0, 90.0, min(o.x, uSize.x - o.x)) * smoothstep(0.0, 34.0, yb);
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
 * → จดสีพื้นไว้ที่ data-ng-bg แล้วทำพื้น DOM โปร่ง (index.css html.gfx-newgen [data-ng-bg] · ไม่ใช้ class: React เขียน className ใหม่ตอนกรอบเปลี่ยน = class หาย พื้นดำกลับมาทับเน็กซัสให้มืด) · ฉากวาดพื้นนั้นแทนใต้การ์ด (PANEL_FRAG kind 2)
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
  }
}

/** ข้อความในภาพรอยร้าว จำไว้ 400 ms (แปลง SVG เป็นข้อความทุกเฟรม = หนัก · รอยร้าวเปลี่ยนตอนไลฟ์ลดเท่านั้น) */
const crackMemo = new WeakMap<Element, { at: number; text: string }>();
function crackText(svg: Element, now: number): string {
  let m = crackMemo.get(svg);
  if (!m || now - m.at > 400) crackMemo.set(svg, (m = { at: now, text: svg.innerHTML }));
  return m.text;
}

/** ระดับการอ่านกระดานต่อเฟรม (ดู readNow ใน NewGenBoard) */
const CAMERA = 1;
const CARDS = 2;
const ALL = 3;
/** กล่องที่ฉากวาดนอกจากการ์ด: ขยับ/เปลี่ยน = ต้องอ่านทั้งกระดาน */
const STRUCT = "[data-mat], .slot-frame, .field-well, [data-ng-bg], svg[data-ng-cracks]";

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
/** 2VS2 / 1VS2 (ใช้สนามแบบเดิม) */
const isTeam = () => useGame.getState().state.mode === "2v2";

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
  /** ชื่อการ์ดของพื้นผิวตอนนี้ (img.alt): ภาพเต็มยังเตรียมไม่เสร็จ = ใช้ภาพเดิมของใบเดียวกันต่อ */
  name: string;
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
    if (import.meta.env.DEV || import.meta.env.VITE_PERF_HOOKS) Object.assign(window, { __ngDebug: { cards: () => cards, panels: () => panels } });
    const cracks = new Map<Element, CrackMesh>();
    const marks = new Map<Element, FloorMesh>();
    /** พื้นอารีนาทั้งจอ (arena.ts): ภาพที่วาดไว้ + กรอบแผ่นสนามตอนที่วาด (กระดานย่อ/เลื่อน = ยืดภาพตาม ไม่วาดใหม่) */
    let arena: { mesh: THREE_NS.Mesh; mat: THREE_NS.ShaderMaterial } | null = null;
    /** hits = ความเสียหายที่อยู่ในภาพนี้แล้ว · lay/px/maxW = ใช้วาดซ้ำเมื่อสนามพังเพิ่ม (ผังเดิม) */
    type Hits = { top: FieldHit[]; bottom: FieldHit[] };
    type Baked = { bake: ArenaBake; key: string; board: Rect; res: number; hits: Hits; lay: ArenaLayout; px: number; maxW: number };
    let baked: Baked | null = null;
    /** ภาพพื้นที่เก็บไว้ (ล่าสุดก่อน · รวม baked) */
    let bakes: Baked[] = [];
    let cardGeo: THREE_NS.BoxGeometry | null = null;
    let firstBake = false;
    let arenaShow: Promise<{ mesh: THREE_NS.Mesh; mat: THREE_NS.ShaderMaterial }> | null = null;
    /** ภาพพื้นพร้อมครั้งแรกเมื่อไร (จางเข้า 0.6 วิ) */
    let arenaAt = 0;
    const arenaIn = () => (arenaAt ? Math.min(1, (performance.now() - arenaAt) / 600) : 0);
    /** รอบวาดที่กำลังทำ (เลขเปลี่ยน = รอบเก่าเลิก) · wantKey/wantAt = รูปแบบที่ต้องการ + เริ่มนิ่งเมื่อไร */
    let bakeRun = 0;
    let baking = "";
    let wantKey = "";
    let wantAt = 0;
    let arenaFailed = false;
    /** ตั้งค่า "สนามแบบเดิม" (prefs.zonedField ปิด) = ไม่วาดพื้นอารีนาเลย: แผ่นสนามพื้นเรียบ แบ่งฝั่งฟ้า/แดงแบบดั้งเดิม (เจ้าของโปรเจกต์ 2026-12-22) */
    const plainField = () => !prefs().zonedField;

    /**
     * สนามพัง (fieldDamage.ts): ไลฟ์ลดใน state = วาดภาพที่พังแล้วเตรียมไว้ (next) ระหว่างท่าโจมตียังเล่นอยู่
     * → ไลฟ์ที่แสดงลด (ระเบิดดาเมจ) = เศษกระเด็น + ภาพไล่จากเดิมเป็นพัง (uAge) → จบแล้วภาพใหม่แทนภาพเดิม
     */
    let next: { bake: ArenaBake; hits: Hits; sig: string } | null = null;
    let dmgBaking = false;
    let breakAt = 0;
    let breakMs = 0;
    let bursts: { b: BreakBurst; at: number }[] = [];
    /** เศษของความเสียหายชุดนี้กระเด็นไปแล้ว */
    let burstSig = "";
    /** เก็บไว้ตลอด (ทิ้ง = shader ที่แปลไว้หายด้วย) */
    let warmBurst: BreakBurst | null = null;
    /** ของประกอบฉาก 3 มิติจริงของพื้น (อุกกาบาตลอย ฯลฯ · arenaProps.ts) ของผังที่แสดงอยู่ */
    let props: ArenaProps | null = null;
    /** ผู้เล่นของแผ่นสนามแต่ละฝั่ง + จุดบนภาพที่วาดไว้ → ระนาบตอนนี้ (อ่านพร้อมกระดาน) */
    let matPlayer: { top?: "p1" | "p2"; bottom?: "p1" | "p2" } = {};
    let toNow: (x: number, y: number) => [number, number] = (x, y) => [x, y];
    const targetHits = (): Hits => {
      const s = useGame.getState().state;
      return { top: matPlayer.top ? fieldHits(s, matPlayer.top) : [], bottom: matPlayer.bottom ? fieldHits(s, matPlayer.bottom) : [] };
    };
    const sigOf = (h: Hits) => `${hitSig(h.top)}|${hitSig(h.bottom)}`;
    /** จุดที่พังเพิ่มจากภาพที่แสดงอยู่ (พิกัดเดียวกับ lay) */
    const newHits = (bk: Baked, to: Hits) =>
      (["top", "bottom"] as const).flatMap((side) => {
        const old = new Set(bk.hits[side].map((h) => hitSig([h])));
        const { board, mid } = bk.lay;
        const sign = side === "top" ? -1 : 1;
        const hh = side === "top" ? mid - board.y : board.y + board.h - mid;
        return to[side]
          .filter((h) => !old.has(hitSig([h])))
          .map((h) => ({ h, sign, shader: bk.lay[side].theme.shader, x: board.x + board.w / 2 + (sign * h.x * board.w) / 2, y: mid + sign * h.y * hh }));
      }).slice(-4);
    const dropBursts = (st: Stage) => {
      for (const { b } of bursts) {
        st.scene.remove(b.mesh);
        placed.delete(b.mesh);
        b.dispose();
      }
      bursts = [];
    };
    /** ภาพที่พังแล้วแทนภาพเดิม · ผังอื่นที่เก็บไว้เก่าแล้ว = ทิ้ง */
    const commitDamage = () => {
      const bk = baked as Baked | null;
      if (!bk || !next || !arena) return;
      for (const x of bakes) if (x !== bk) x.bake.dispose();
      const old = bk.bake;
      baked = { ...bk, bake: next.bake, hits: next.hits };
      bakes = [baked];
      const u = arena.mat.uniforms;
      u.uColor!.value = next.bake.color.texture;
      u.uEmis!.value = next.bake.emis.texture;
      u.uColor2!.value = u.uEmis2!.value = null;
      u.uAge!.value = 0;
      old.dispose();
      next = null;
      breakAt = 0;
    };
    /** เดินเรื่องสนามพังทุกเฟรม · คืน true = กำลังมีภาพเคลื่อนไหว (ต้องวาดทุกเฟรม) */
    const stepDamage = (st: Stage, motion: number): boolean => {
      const now = slowNow(); // ช้าตามสโลว์โมชันของ FINAL BLOW
      const bk = baked as Baked | null;
      if (!bk || !arena || arenaFailed) return false;
      let busy = false;
      if (bursts.length) {
        busy = true;
        let live2 = false;
        for (const { b, at } of bursts) live2 = b.tick((now - at) / 1000) || live2;
        if (!live2) dropBursts(st);
      }
      if (breakAt) {
        const age = now - breakAt;
        if (age < breakMs) arena.mat.uniforms.uAge!.value = Math.max(0.001, age / 1000);
        else commitDamage();
        return true;
      }
      const want = targetHits();
      const sig = sigOf(want);
      if (next && next.sig !== sig) {
        next.bake.dispose();
        next = null;
      }
      if (sig === sigOf(bk.hits)) return busy;
      const waiting = (matPlayer.top && damagePending[matPlayer.top]) || (matPlayer.bottom && damagePending[matPlayer.bottom]);
      const fresh = newHits(bk, want);
      // ความเสียหายลดลง (เกมใหม่ / ย้อน) = เปลี่ยนภาพเลย
      const worse = want.top.length >= bk.hits.top.length && want.bottom.length >= bk.hits.bottom.length && fresh.length > 0;
      const show = worse && motion > 0;
      if (!waiting && show && burstSig !== sig) {
        burstSig = sig;
        if (lastSp)
          for (const f of fresh) {
            const b = createBurst(st.THREE, f.shader, f.h.sev, f.h.seed, lightFx());
            b.mesh.renderOrder = 5000;
            st.scene.add(b.mesh);
            const [x, y] = toNow(f.x, f.y);
            place(st, lastSp, b.mesh, x, y, bk.lay.scale, bk.lay.scale, 1, 0.1, 0);
            b.tick(0);
            bursts.push({ b, at: now });
          }
        busy = true;
      }
      if (next) {
        if (waiting) return busy;
        if (!show) {
          commitDamage();
          return true;
        }
        const u = arena.mat.uniforms;
        const { view, scale } = bk.lay;
        u.uMid!.value = (bk.lay.mid - view.y) / view.h;
        u.uColor2!.value = next.bake.color.texture;
        u.uEmis2!.value = next.bake.emis.texture;
        (u.uUnits!.value as THREE_NS.Vector2).set(view.w / scale, view.h / scale);
        (u.uHit!.value as THREE_NS.Vector4[]).forEach((v, i) => {
          const f = fresh[i];
          if (f) v.set((f.x - view.x) / view.w, (f.y - view.y) / view.h, f.h.sev, f.shader);
          else v.set(0, 0, 0, 0);
        });
        breakAt = now;
        breakMs = Math.max(...fresh.map((f) => (BREAK_POP[f.shader] ?? BREAK_POP[0]!)[0])) * 1000;
        u.uAge!.value = 0.001;
        return true;
      }
      if (!dmgBaking && !baking) {
        dmgBaking = true;
        const run = ++bakeRun;
        const release = holdProbe();
        const dt = hitSig(want.top) !== hitSig(bk.hits.top);
        const db = hitSig(want.bottom) !== hitSig(bk.hits.bottom);
        const lay: ArenaLayout = { ...bk.lay, top: { ...bk.lay.top, hits: want.top }, bottom: { ...bk.lay.bottom, hits: want.bottom } };
        void bakeArena(st.THREE, st.renderer, lay, bk.px, bk.maxW, () => !disposed && run === bakeRun, dt && db ? undefined : { from: bk.bake, side: dt ? "top" : "bottom" })
          .then((b) => {
            if (b) next = { bake: b, hits: want, sig };
          })
          .catch(() => {
            arenaFailed = true;
          })
          .finally(() => {
            release();
            dmgBaking = false;
          });
      }
      return busy;
    };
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
      let p = placed.get(mesh);
      if (!p) placed.set(mesh, (p = { cx, cy, w, h, depth, z, c: 1, s: 0 }));
      p.cx = cx;
      p.cy = cy;
      p.w = w;
      p.h = h;
      p.depth = depth;
      p.z = z;
      const a = (rotDeg * Math.PI) / 180;
      p.c = Math.cos(a);
      p.s = Math.sin(a);
      applyPlace(sp, mesh, p);
    };
    type Placed = { cx: number; cy: number; w: number; h: number; depth: number; z: number; c: number; s: number };
    /** ตำแหน่งบนระนาบล่าสุดของวัตถุแต่ละชิ้น: จอสั่น/เอียงกระดาน = คูณเมทริกซ์ใหม่อย่างเดียว ไม่ต้องอ่าน DOM */
    const placed = new Map<THREE_NS.Object3D, Placed>();
    let camSrc: DOMMatrix | null = null;
    let cam: Float32Array = new Float32Array(16);
    /** mesh.matrix = กลับแกน y × กระดาน → จอ × (เลื่อน · หมุน · ขนาด) · คูณเอง (DOMMatrix ทีละชิ้นช้าบนมือถือ) */
    const applyPlace = (sp: BoardSpace, mesh: THREE_NS.Object3D, p: Placed) => {
      if (camSrc !== sp.full) {
        camSrc = sp.full;
        cam = sp.full.toFloat32Array();
        for (const i of [1, 5, 9, 13]) cam[i] = -cam[i]!;
      }
      const e = mesh.matrix.elements;
      for (let i = 0; i < 4; i++) {
        const X = cam[i]!;
        const Y = cam[i + 4]!;
        const Z = cam[i + 8]!;
        e[i] = (X * p.c + Y * p.s) * p.w;
        e[i + 4] = (Y * p.c - X * p.s) * p.h;
        e[i + 8] = Z * p.depth;
        e[i + 12] = X * p.cx + Y * p.cy + Z * p.z + cam[i + 12]!;
      }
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
        const cv = cardCanvas(img, tw, () => readSoon(0));
        if (!cv) return null;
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
    /**
     * สิ่งที่ต้องทำเฟรมถัดไป: 0 = ไม่มี · CAMERA = กระดานขยับทั้งแผ่น (จอสั่น / เอียง) คูณเมทริกซ์ใหม่ ·
     * CARDS = อ่านเฉพาะการ์ด · ALL = อ่านทั้งกระดาน (แผ่นสนาม ช่อง พื้นอารีนา รอยร้าว + การ์ด)
     */
    let readNow = 0;
    /** อ่านทั้งกระดานเมื่อถึงเวลา (เปลี่ยนหลายครั้งติดกัน = รวมเป็นครั้งเดียว) */
    let readAt = Infinity;
    const readSoon = (ms: number) => {
      readAt = Math.min(readAt, performance.now() + ms);
    };
    /**
     * element ที่ตำแหน่ง/สไตล์ของมันมีผลกับสิ่งที่ฉากวาด (การ์ด กล่องช่อง แผ่นสนาม รอยร้าว + ทุกกล่องที่ครอบ) · สร้างใหม่ทุกครั้งที่อ่านกระดาน
     * ป้าย / แสง / ตัวเลขที่ขยับอยู่บนการ์ดไม่อยู่ในนี้ = ไม่ต้องอ่านกระดานใหม่ (มือถือ: เคยอ่านทุกเฟรมตลอดฉากโจมตี = เหลือ ~10 FPS)
     */
    let watched = new Set<Element>();
    const watch = (x: Element) => {
      for (let a: Element | null = x; a && !watched.has(a); a = a.parentElement) watched.add(a);
    };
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
        const tg = r.target as Element;
        const own = watched.has(tg);
        if (!own && !tilt.contains(tg)) continue;
        const crack = tg.closest("svg[data-ng-cracks]");
        if (crack) crackMemo.delete(crack);
        if (own) lifted = new WeakSet();
        // การ์ด/กล่องที่วาดเปลี่ยนเอง หรือมีของใหม่: อ่านเฟรมนี้ (ระหว่าง transition = animState อ่านให้ทุกเฟรม)
        if (crack || (own && r.type === "attributes" && tg.matches(STRUCT))) readNow = ALL;
        else if (!tilt.contains(tg)) readNow = Math.max(readNow, CAMERA);
        else if (own || r.type === "childList") readNow = Math.max(readNow, CARDS);
        // ผังของช่องอาจขยับตาม: อ่านทั้งกระดานอีกครั้งหลังเลย์เอาต์นิ่ง
        readSoon(own || r.type === "childList" ? 120 : 200);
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
    const onLoad = () => readSoon(0);
    // เมาส์ชี้การ์ด (:hover): transition = animState อ่านให้เอง · ที่เปลี่ยนทันที = อ่านตามห่าง ๆ · นิ้วไม่มี hover = ไม่ต้องอ่าน
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "mouse") readSoon(80);
    };
    const onResize = () => markDirty(400);
    // ภาพการ์ดโหลดเสร็จทีหลัง (event load ไม่ลอยขึ้น = ฟังแบบ capture)
    root.addEventListener("load", onLoad, true);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("resize", onResize);
    document.addEventListener("scroll", onResize, {
      capture: true,
      passive: true,
    });
    /** แอนิเมชันที่ไม่วนซ้ำกำลังเล่นอยู่ไหม · เป้าหมายของแอนิเมชันที่วนไม่จบ (เช่น หลังการ์ดเบิร์สที่จางเป็นจังหวะ) */
    const animState = () => {
      let finite = 0;
      const loops: Element[] = [];
      const tilt = lastSp?.tiltEl;
      // แอนิเมชันของฉาก Fx ที่อยู่นอกกระดาน (การ์ดบิน ป้าย แสง) ไม่ขยับอะไรบนกระดาน: ไม่ต้องอ่านกระดานใหม่ทุกเฟรม
      // (ฉากโจมตีบนมือถือ: เคยอ่านใหม่ทุกเฟรมตลอดฉาก = เฟรมสะดุด) · นับเฉพาะที่อยู่ในกระดาน หรือครอบกระดาน (จอสั่น)
      // และเฉพาะ element ที่ครอบสิ่งที่วาด (watched) · แอนิเมชันของ ::before/::after ไม่ขยับตัว element เอง
      for (const a of document.getAnimations()) {
        const ef = a.effect as KeyframeEffect | null;
        const tg = ef?.target;
        if (!tg || ef.pseudoElement || !watched.has(tg) || a.playState !== "running") continue;
        if (ef.getComputedTiming().endTime === Infinity) loops.push(tg);
        else if (finite < ALL)
          finite = Math.max(
            finite,
            !tilt ? ALL : tg.contains(tilt) ? CAMERA : tg.matches(STRUCT) || tg.querySelector(STRUCT) || tg.parentElement?.querySelector("[data-ng-bg]") ? ALL : CARDS,
          );
      }
      return { finite, loops };
    };
    /** การ์ดที่ความทึบขยับตามแอนิเมชันวนไม่จบ: อ่านความทึบใหม่ทุกเฟรม */
    /** การ์ดที่ตรวจพื้นหลังของกล่องที่ครอบแล้ว (ตรวจซ้ำเมื่อการ์ดย้ายกล่อง = img ใหม่ หรือทุก ~1 วิ) */
    let lifted = new WeakSet<Element>();
    let liftedAt = 0;
    let live: { img: HTMLImageElement; cm: CardMesh }[] = [];
    let lastSp: BoardSpace | null = null;
    let lastHr = "";
    let lastW = 0;
    let lastH = 0;
    let lastDraw = 0;
    let lastMotion = -1;
    let wasFinite = 0;

    /** ผังของแผ่นสนาม + กล่องช่องที่วาดอยู่ (อ่านหลังเลย์เอาต์ที่การอ่านการ์ดต้องคำนวณอยู่แล้ว = ถูก) */
    let lastLayout = "";
    const layoutKey = () => {
      let k = "";
      for (const m of [floors, panels])
        for (const x of m.keys()) {
          const b = x as HTMLElement;
          k += `${b.offsetTop},${b.offsetLeft},${b.offsetWidth},${b.offsetHeight};`;
        }
      return k;
    };

    const frame = (t: number, st: Stage): boolean => {
      const { THREE, scene } = st;
      const hr = el.getBoundingClientRect();
      const hrKey = `${hr.left},${hr.top},${hr.width},${hr.height}`;
      if (hrKey !== lastHr) {
        lastHr = hrKey;
        // ขยับอย่างเดียว (จอสั่น) = ผังเดิม · ขนาดเปลี่ยน = อ่านใหม่
        if (Math.abs(hr.width - lastW) > 0.5 || Math.abs(hr.height - lastH) > 0.5) markDirty(200);
        else readNow = Math.max(readNow, CAMERA);
        lastW = hr.width;
        lastH = hr.height;
      }
      const motion = effects().matMotion ? 1 : 0;
      if (motion !== lastMotion) {
        lastMotion = motion;
        markDirty(200);
      }
      const breaking = stepDamage(st, motion);
      const anim = animState();
      const nowMs = performance.now();
      // แอนิเมชันเพิ่งจบ: อ่านท่าสุดท้ายอีกครั้ง
      if (wasFinite > anim.finite) {
        readNow = Math.max(readNow, wasFinite);
        if (wasFinite > CAMERA) readSoon(50);
      }
      wasFinite = anim.finite;
      let level =
        nowMs >= readAt ||
        nowMs < dirtyUntil ||
        !!document.documentElement.dataset.boardSetup ||
        !lastSp
          ? ALL
          : Math.max(anim.finite, readNow);
      // อ่านเฉพาะการ์ด แต่ช่องขยับ/สูงเปลี่ยนไปพร้อมกัน (แถบกลางสูงไม่เท่าเดิม): อ่านทั้งกระดานเฟรมนี้เลย
      // (รอ readSoon = กรอบช่องตามการ์ดไม่ทัน ~0.1–0.2 วิ เลื่อนกันได้ ~20 px)
      if (level === CARDS && layoutKey() !== lastLayout) level = ALL;
      // ปิดแสงเคลื่อนไหว = เวลาหยุดที่จังหวะออร่าสว่างสุด (ไม่งั้นแสงกระโดดทุกครั้งที่กระดานวาดใหม่)
      const time = motion ? (t - t0) / 1000 : 1.3;
      foilTick();
      /** เดินเวลาของแสงกวาด/กรอบหมุน/ออร่า */
      const tick = () => {
        if (arena) {
          arena.mat.uniforms.uTime!.value = time;
          arena.mat.uniforms.uMotion!.value = motion;
        }
        for (const m of floors.values()) {
          m.mat.uniforms.uTime!.value = time;
          m.mat.uniforms.uMotion!.value = motion;
        }
        // แอ่ง Field: ออร่า (กระพริบ + เส้นแสงลอย) เดินตามเวลา
        for (const m of panels.values()) m.mat.uniforms.uTime!.value = time;
        // หมุน/ลอยเฉพาะกราฟิกระดับสูง (ชุดสูงวาดกระดานทุกเฟรมอยู่แล้ว = ไม่เพิ่มภาระ)
        props?.setTime((t - t0) / 1000, effects().bgMotion);
      };
      if (level === CAMERA) {
        readNow = 0;
        const sp = boardSpace(hr);
        if (sp) {
          lastSp = sp;
          for (const [mesh, p] of placed) applyPlace(sp, mesh, p);
          tick();
          lastDraw = t;
          return true;
        }
      }
      if (level < CARDS) {
        // กระดานนิ่ง: วาดเท่าที่ชุดกราฟิกต้องการ (gfx.ts idleFrameMs · ชุดต่ำ = ไม่วาดเลย ภาพเดิมค้างอยู่บนแคนวาส)
        // การ์ดที่ความทึบขยับวนตลอด (live) ยังต้องวาด ~30 เฟรม
        // ระหว่างฉาก FX บนชุดกลาง/ต่ำ: แสงของพื้นเดินช้าลง (สายตาอยู่ที่ฉาก) เก็บเวลาไว้ให้ฉาก
        const base = idleFrameMs();
        const amb = base > 20 && useGame.getState().fx.length > 0 ? Math.max(base, 100) : base;
        const every = live.length > 0 ? Math.min(1000 / 30, amb) : amb;
        if (!breaking && t - lastDraw < every - 2) return false;
        lastDraw = t;
        tick();
        // ความทึบของการ์ดที่จางเป็นจังหวะ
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
      const all = level === ALL;
      readNow = 0;
      lastDraw = t;
      if (nowMs >= readAt) readAt = Infinity;
      if (all) watched = new Set();
      else tick();
      const sp = boardSpace(hr);
      lastSp = sp;
      if (sp) watch(sp.tiltEl);
      live = [];
      if (nowMs - liftedAt > 1000) {
        liftedAt = nowMs;
        lifted = new WeakSet();
      }
      for (const m of cards.values()) m.seen = false;
      if (all) {
        for (const m of floors.values()) m.seen = false;
        for (const m of panels.values()) m.seen = false;
      }
      const aa = sp ? 1 / Math.max(0.3, sp.k) : 1;
      if (sp && !all) {
        // จอสั่นพร้อมการ์ดขยับ: แผ่นสนาม/ช่องใช้ตำแหน่งเดิม คูณเมทริกซ์ใหม่
        for (const [mesh, p] of placed) applyPlace(sp, mesh, p);
      }
      if (sp && all) {
        if (IMG.playmat && !imgTex) {
          imgTex = new THREE.TextureLoader().load(IMG.playmat, (tx) => {
            const im = tx.image as HTMLImageElement;
            imgAspect = im.width / Math.max(1, im.height);
            markDirty(200);
          });
          // อ่านค่าสีตรง ๆ (ดูหมายเหตุที่พื้นผิวการ์ด)
        }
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
                uReady: { value: 0 },
                uBase: { value: new THREE.Vector3() },
                uLine: { value: new THREE.Vector3() },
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
          watch(mat);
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
          {
            const side = mat.classList.contains("mat-top") ? "top" : "bottom";
            const th = fieldThemeOf(side, isTeam());
            u.uReady!.value = plainField() ? 0 : arenaIn();
            (u.uBase!.value as THREE_NS.Vector3).set(...th.fog);
            (u.uLine!.value as THREE_NS.Vector3).set(...th.line);
          }
          // แผ่นคู่แข่งหมุน 180° = สี่เหลี่ยมเดิม (shader ใช้พิกัดของแผ่นเองแล้ว) · ไม่หมุน mesh
          place(st, sp, fm.mesh, cx, cy, w + 2 * M, h + 2 * M, 1, 0, 0);
        }

        // พื้นอารีนา: ตำแหน่งแผ่นสนาม/ช่องต่าง ๆ จาก DOM → วาดภาพ (ครั้งแรก / ธีมหรือเลย์เอาต์เปลี่ยน) → แสดงใต้แผ่นสนาม
        {
          const rectOf = (x: HTMLElement, scale: number): Rect => {
            const r = x.getBoundingClientRect();
            const [cx, cy] = sp.toPlane(r.left - hr.left + r.width / 2, r.top - hr.top + r.height / 2);
            const w = x.offsetWidth * scale;
            const h = x.offsetHeight * scale;
            return { x: cx - w / 2, y: cy - h / 2, w, h };
          };
          const sides = { top: [] as { rect: Rect; el: HTMLElement; scale: number }[], bottom: [] as { rect: Rect; el: HTMLElement; scale: number }[] };
          let op = 0;
          for (const m of document.querySelectorAll<HTMLElement>("[data-mat]")) {
            if (m.offsetWidth === 0) continue;
            const ch = chainOf(m, sp.tiltEl);
            op = Math.max(op, ch.hidden ? 0 : ch.opacity);
            sides[m.classList.contains("mat-top") ? "top" : "bottom"].push({ rect: rectOf(m, ch.scale), el: m, scale: ch.scale });
          }
          matPlayer = { top: sides.top[0]?.el.dataset.mat as "p1" | "p2" | undefined, bottom: sides.bottom[0]?.el.dataset.mat as "p1" | "p2" | undefined };
          const all = [...sides.top, ...sides.bottom];
          if (plainField()) {
            if (arena) arena.mesh.visible = false;
            if (props) for (const m of props.meshes) m.visible = false;
          }
          if (sides.top.length && sides.bottom.length && !arenaFailed && !plainField()) {
            const x0 = Math.min(...all.map((m) => m.rect.x));
            const y0 = Math.min(...all.map((m) => m.rect.y));
            const board: Rect = {
              x: x0,
              y: y0,
              w: Math.max(...all.map((m) => m.rect.x + m.rect.w)) - x0,
              h: Math.max(...all.map((m) => m.rect.y + m.rect.h)) - y0,
            };
            const scale = all[0]!.scale;
            const mid = (Math.max(...sides.top.map((m) => m.rect.y + m.rect.h)) + Math.min(...sides.bottom.map((m) => m.rect.y))) / 2;
            const zonesOf = (side: "top" | "bottom"): (Rect | null)[] | undefined => {
              const theme = fieldThemeOf(side, isTeam());
              if (!theme.zones) return undefined;
              const m = sides[side][0]!;
              const found = ["spirit", "nexus", "outside", "song"].map((z) => m.el.querySelector<HTMLElement>(`[data-ng-zone="${z}"]`));
              if (found[0]) return found.map((x) => (x && x.offsetWidth > 0 ? rectOf(x, m.scale) : null));
              return undefined;
            };
            const half = (side: "top" | "bottom") => {
              const boxes = sides[side].flatMap((m) => [...m.el.querySelectorAll<HTMLElement>(".slot-frame, .field-well")].filter((x) => x.offsetWidth > 0).map((x) => ({ well: x.classList.contains("field-well"), rect: rectOf(x, m.scale) })));
              return { theme: fieldThemeOf(side, isTeam()), field: boxes.find((b) => b.well)?.rect ?? null, slots: boxes.filter((b) => !b.well).map((b) => b.rect), zones: zonesOf(side) };
            };
            const top = half("top");
            const bottom = half("bottom");
            // ส่วนของระนาบที่มองเห็นบนจอ (มุมจอ 4 มุม) · จำกัดไม่ให้กว้างเกินเมื่อเอียงมาก
            const cs4 = ([[0, 0], [hr.width, 0], [0, hr.height], [hr.width, hr.height]] as const).map(([x, y]) => sp.toPlane(x, y));
            const lim = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
            const vx0 = lim(Math.min(...cs4.map((c) => c[0])), board.x - board.w * 0.9, board.x);
            const vx1 = lim(Math.max(...cs4.map((c) => c[0])), board.x + board.w, board.x + board.w * 1.9);
            const vy0 = lim(Math.min(...cs4.map((c) => c[1])), board.y - board.h * 0.9, board.y);
            const vy1 = lim(Math.max(...cs4.map((c) => c[1])), board.y + board.h, board.y + board.h * 1.9);
            // กุญแจ = ธีม + ตำแหน่งช่องเทียบกับกระดาน (ปัดทีละ 3 px · ไม่ขึ้นกับการย่อของฉากเปิดเกม)
            const rel = (q: Rect | null) => (q ? [q.x - board.x, q.y - board.y, q.w, q.h].map((v) => Math.round(v / scale / 3)).join(",") : "-");
            const key = [top, bottom].map((q) => `${q.theme.id}:${rel(q.field)}:${q.slots.map(rel).join(";")}:${(q.zones ?? []).map(rel).join(";")}`).join("|") + `|${rel(board)}`;
            const res = sp.k * scale * (st.renderer.getPixelRatio() / resScale());
            // ผังนี้เคยวาดแล้ว (แถบกลางสูงไม่เท่ากันระหว่างเมนสเต็ป/การต่อสู้ = ช่องขยับ ~12 px ไปมาทั้งเกม) = สลับภาพทันที
            const cur = baked as Baked | null;
            if (cur && cur.key !== key) {
              const hit = bakes.find((b) => b.key === key && res <= b.res * 1.35);
              if (hit) {
                baked = hit;
                bakes = [hit, ...bakes.filter((b) => b !== hit)];
                if (arena) {
                  arena.mat.uniforms.uColor!.value = hit.bake.color.texture;
                  arena.mat.uniforms.uEmis!.value = hit.bake.emis.texture;
                }
              }
            }
            const bk = baked as Baked | null;
            const mx = bk ? board.w / bk.board.w : 1;
            const my = bk ? board.h / bk.board.h : 1;
            const shown: Rect | null = bk ? { x: board.x + (bk.bake.view.x - bk.board.x) * mx, y: board.y + (bk.bake.view.y - bk.board.y) * my, w: bk.bake.view.w * mx, h: bk.bake.view.h * my } : null;
            if (bk) toNow = (x, y) => [board.x + (x - bk.board.x) * mx, board.y + (y - bk.board.y) * my];
            const covers = !!shown && shown.x <= vx0 + 2 && shown.y <= vy0 + 2 && shown.x + shown.w >= vx1 - 2 && shown.y + shown.h >= vy1 - 2;
            const need = !bk || bk.key !== key || !covers || res > bk.res * 1.35;
            const want = need ? `${key}#${Math.round(res * 10)}#${Math.round((vx1 - vx0) / scale / 60)}` : "";
            const now = performance.now();
            if (want !== wantKey) {
              wantKey = want;
              wantAt = now;
            }
            // รอเลย์เอาต์นิ่งก่อน (ฉากเปิด / กำลังเอียงกระดาน / ย่อหน้าต่าง) แล้วค่อยวาด
            // มีภาพเดิมแสดงอยู่ = รอจนไม่มีฉากเล่นด้วย (วาดพื้นใหม่กลางฉากโจมตี = มือถือเหลือ ~10 FPS)
            if (want && want !== baking && !dmgBaking && !next && now - wantAt > (bk ? 600 : 60) && (!bk || useGame.getState().fx.length === 0)) {
              baking = want;
              const run = ++bakeRun;
              const release = holdProbe();
              const px = board.w * 0.04;
              // ล่างเผื่อเพิ่ม: ของสูงที่อยู่ต่ำกว่าขอบจอโผล่ขึ้นมาในภาพ (มองเฉียง)
              const view: Rect = { x: vx0 - px, y: vy0 - px, w: vx1 - vx0 + px * 2, h: vy1 - vy0 + px * 2 + 40 * scale };
              // ใช้ความเสียหายที่แสดงอยู่ (ที่ยังไม่แสดง = stepDamage จัดการต่อ)
              const hits = bk ? bk.hits : targetHits();
              const lay: ArenaLayout = { view, board, mid, scale, top: { ...top, hits: hits.top }, bottom: { ...bottom, hits: hits.bottom } };
              const maxW = lightFx() ? 1600 : window.matchMedia("(pointer: coarse)").matches ? 2048 : 3072;
              // แปล shader ที่ใช้แสดงพื้นไปพร้อมกับวาดภาพ (แปลตอนแสดงครั้งแรก = จอค้างราว 2 วินาที)
              const shown0 = (arenaShow ??= (async () => {
                const am = new THREE.ShaderMaterial({
                  vertexShader: VERT,
                  fragmentShader: ARENA_SHOW_FRAG,
                  transparent: true,
                  premultipliedAlpha: true,
                  depthTest: false,
                  depthWrite: false,
                  side: THREE.DoubleSide,
                  uniforms: { uColor: { value: null }, uEmis: { value: null }, uTime: { value: 0 }, uMotion: { value: 1 }, uOpacity: { value: 1 }, uAge: { value: 0 }, uColor2: { value: null }, uEmis2: { value: null }, uHit: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uPop: { value: Array.from({ length: 24 }, (_, i) => new THREE.Vector2(...(BREAK_POP[i] ?? BREAK_POP[0]!))) }, uUnits: { value: new THREE.Vector2(1, 1) }, uMid: { value: 0.5 } },
                });
                const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), am);
                mesh.matrixAutoUpdate = false;
                mesh.frustumCulled = false;
                mesh.renderOrder = -2;
                mesh.visible = false;
                const box = new THREE.Scene();
                box.add(mesh);
                await st.renderer.compileAsync(box, st.camera);
                box.remove(mesh);
                return { mesh, mat: am };
              })());
              void bakeArena(THREE, st.renderer, lay, res / scale, maxW, () => !disposed && run === bakeRun)
                .then(async (b) => {
                  if (!b) return;
                  const ready = await shown0;
                  if (disposed || run !== bakeRun) return b.dispose();
                  firstBake = !baked;
                  baked = { bake: b, key, board, res, hits, lay, px: res / scale, maxW };
                  // เก็บผังที่ใช้ล่าสุดไว้สลับ (2 ผัง) · ผังเดียวกันที่วาดใหม่ = แทนที่
                  const keep: Baked[] = [baked, ...bakes.filter((x) => x.key !== key)].slice(0, 2);
                  for (const x of bakes) if (!keep.includes(x)) x.bake.dispose();
                  bakes = keep;
                  arenaAt ||= performance.now();
                  if (!arena) {
                    arena = ready;
                    scene.add(ready.mesh);
                    // แปล shader ของเศษกระเด็นไว้ก่อน (แปลตอนโดนครั้งแรก = ภาพสะดุด)
                    const warm = createBurst(THREE, 0, 0, 1, true);
                    const box = new THREE.Scene();
                    box.add(warm.mesh);
                    void st.renderer.compileAsync(box, st.camera).catch(() => undefined);
                    warmBurst = warm;
                  }
                  arena.mat.uniforms.uColor!.value = b.color.texture;
                  arena.mat.uniforms.uEmis!.value = b.emis.texture;
                })
                .catch((err) => {
                  if (import.meta.env.DEV) console.warn("arena bake failed", err);
                  arenaFailed = true; // การ์ดจอวาดไม่ได้ = ใช้พื้นสีเรียบของธีม
                })
                .finally(() => {
                  release();
                  if (run === bakeRun) baking = "";
                  // ครั้งแรก = ภาพค่อย ๆ ขึ้น (arenaIn) · ครั้งต่อไป = สลับเฉย ๆ
                  if (firstBake) markDirty(900);
                  else readNow = ALL;
                });
            }
            // นัดอ่านซ้ำด้วย readSoon (ไม่ใช่ markDirty): เฟรมค้างยาวกว่าช่วง markDirty = ไม่มีใครอ่านอีก พื้นธีมไม่ขึ้นเลย
            if (want) readSoon(bk ? 150 : 80);
            if (arena && shown) {
              const u = arena.mat.uniforms;
              u.uOpacity!.value = op * arenaIn();
              // ภาพพื้นค่อย ๆ ขึ้น: อ่านกระดานต่อทุกเฟรมจนขึ้นเต็ม (เดิมพึ่ง markDirty อย่างเดียว · เฟรมช้า/กระดานนิ่ง = ค้างที่ ~1% พื้นหายทั้งแผ่น · เจอ 2026-12-22)
              if (arenaIn() < 1) {
                readNow = ALL;
                markDirty(60);
              }
              u.uTime!.value = time;
              u.uMotion!.value = motion;
              place(st, sp, arena.mesh, shown.x + shown.w / 2, shown.y + shown.h / 2, shown.w, shown.h, 1, 0, 0);
              arena.mesh.visible = true;
              // ของ 3 มิติของผังเดียวกับภาพพื้น: สร้างใหม่เมื่อสลับผัง · ย่อ/เลื่อนตามภาพพื้น
              if (bk && props?.key !== bk.key) {
                if (props) for (const m of props.meshes) { scene.remove(m); placed.delete(m); }
                props?.dispose();
                props = buildArenaProps(THREE, bk.lay, bk.key, lightFx());
                if (props) for (const m of props.meshes) scene.add(m);
              }
              if (props && bk) {
                props.setTime((t - t0) / 1000, effects().bgMotion);
                for (const m of props.meshes) {
                  place(st, sp, m, board.x - bk.board.x * mx, board.y - bk.board.y * my, mx, my, 1, 0, 0);
                  m.visible = arena.mesh.visible;
                }
              }
            }
          }
        }

        // รอยร้าวตามไลฟ์: เหนือพื้นสนาม ใต้กล่องช่อง/การ์ด · แปลง SVG ใหม่เฉพาะตอนเนื้อหาเปลี่ยน (ภาพใหม่โหลดเสร็จค่อยสลับ = ไม่กระพริบ)
        for (const m of cracks.values()) m.seen = false;
        // พื้นอารีนาวาดความเสียหายเองแล้ว (stepDamage) · ภาพ SVG = สำรองเมื่อการ์ดจอวาดพื้นอารีนาไม่ได้
        for (const svg of arenaFailed || plainField() ? document.querySelectorAll<SVGSVGElement>('[data-mat] svg[data-ng-cracks]') : []) {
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
          watch(svg);
          const ch = chainOf(host2, sp.tiltEl);
          const w = host2.offsetWidth * ch.scale;
          const h = host2.offsetHeight * ch.scale;
          const key = `${Math.round(w)}x${Math.round(h)}:${crackText(svg, nowMs)}`;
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
          placed.delete(m.mesh);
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
                uCut: { value: 0 },
                uLine: { value: new THREE.Vector3() },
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
          watch(box);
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
          u.uCut!.value = box.closest("[data-mat]")?.querySelector("[data-ng-zone]") ? 15 * ch.scale : 0;
          (u.uLine!.value as THREE_NS.Vector3).set(...fieldThemeOf(box.closest(".mat-top") ? "top" : "bottom", isTeam()).line);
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

      }
      if (sp) {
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
                  ...foilUniforms(),
                },
              });
            const front = mk(0);
            const side = mk(1);
            // BoxGeometry: +x, -x, +y, -y, +z (หน้าการ์ด), -z
            // ไม่ใช้ depth test: วาดตามลำดับกลุ่ม → ด้านหลัง/ด้านข้างก่อน หน้าการ์ด (+z) วาดหลังสุด
            // ทุกใบใช้รูปทรงเดียวกัน · ด้านหลัง/ข้าง 5 ด้านรวมเป็นคำสั่งวาดเดียว (เดิมใบละ 6 คำสั่ง: หนักบนมือถือ)
            if (!cardGeo) {
              cardGeo = new THREE.BoxGeometry(1, 1, 1);
              const ix = [...cardGeo.index!.array];
              cardGeo.setIndex([5, 0, 1, 2, 3, 4].flatMap((f) => ix.slice(f * 6, f * 6 + 6)));
              cardGeo.clearGroups();
              cardGeo.addGroup(0, 30, 0);
              cardGeo.addGroup(30, 6, 1);
            }
            const mesh = new THREE.Mesh(cardGeo, [side, front]);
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
              name: "",
              seen: false,
            };
            cards.set(img, cm);
          }
          cm.seen = true;
          watch(img);
          if (!lifted.has(img)) {
            lifted.add(img);
            liftBackgrounds(img);
          }
          // ขนาดที่เห็นจริงบนจอ (px จริง) = กว้างในระนาบ × ย่อกระดาน × ความละเอียดจอ
          // ภาพเต็มยังเตรียมไม่เสร็จ = ใช้ภาพเดิมของใบนี้ไปก่อน
          const tx =
            texFor(st, img, face.offsetWidth * ch.scale * sp.k * Math.min(2, window.devicePixelRatio || 1)) ??
            (cm.name === img.alt ? (cm.front.uniforms.uTex!.value as THREE_NS.Texture | null) : null);
          cm.name = img.alt;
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
          cm.front.uniforms.uFoil!.value = foilKind(face);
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
            anim.loops.some((x) => x.contains(img))
          )
            live.push({ img, cm });
        }
      }
      for (const [k, m] of floors) {
        if (m.seen) continue;
        scene.remove(m.mesh);
        placed.delete(m.mesh);
        m.mesh.geometry.dispose();
        m.mat.dispose();
        floors.delete(k);
      }
      for (const [k, m] of panels) {
        if (m.seen) continue;
        scene.remove(m.mesh);
        placed.delete(m.mesh);
        m.mesh.geometry.dispose();
        m.mat.dispose();
        panels.delete(k);
        const mm = marks.get(k);
        if (mm) {
          scene.remove(mm.mesh);
          placed.delete(mm.mesh);
          mm.mesh.geometry.dispose();
          (mm.mat.uniforms.uTex!.value as THREE_NS.Texture | null)?.dispose();
          mm.mat.dispose();
          marks.delete(k);
        }
      }
      if (all) lastLayout = layoutKey();
      for (const [k, m] of cards) {
        if (m.seen) continue;
        scene.remove(m.mesh, m.shadow, m.pile);
        for (const o of [m.mesh, m.shadow, m.pile]) placed.delete(o);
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

    void createStage(el, frame, { everyFrame: true }).then((st) => {
      if (!st) return;
      // วัตถุใช้เมทริกซ์ projective ของ CSS (มี w): ขยายช่วงลึกของกล้องไม่ให้ถูกตัด
      st.camera.near = -1e5;
      st.camera.far = 1e5;
      st.camera.updateProjectionMatrix();
      // context หลุดแล้วกลับมา: ภาพพื้นหายไปด้วย → วาดใหม่
      st.renderer.domElement.addEventListener("webglcontextrestored", () => {
        baked = null;
        bakes = [];
        baking = "";
        bakeRun++;
        next = null;
        breakAt = 0;
        if (arena) arena.mat.uniforms.uAge!.value = 0;
        if (arena) arena.mesh.visible = false;
        if (props) for (const m of props.meshes) m.visible = false;
        markDirty(500);
      });
      if (disposed) st.dispose();
      else stage = st;
    });
    return () => {
      disposed = true;
      mo.disconnect();
      root.removeEventListener("load", onLoad, true);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("scroll", onResize, { capture: true });
      for (const b of bakes) b.bake.dispose();
      next?.bake.dispose();
      warmBurst?.dispose();
      props?.dispose();
      for (const { b } of bursts) b.dispose();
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

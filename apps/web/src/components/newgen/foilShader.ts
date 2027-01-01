/**
 * ฟอยของการ์ดระหว่างเกมใน NewGen (กระดาน Board.tsx + ฉาก FxMirror.tsx) · หน้าตาคู่กับ .gfoil ใน index.css (มือ / กระดานแบบเดิม)
 * ใบไหนเป็นฟอย = data-ng-foil บนกรอบการ์ด (CardFace) · ปิด/หยุดนิ่งตามตั้งค่า "ฟอย" (effects.foil)
 */
import type * as THREE_NS from "three";
import { effects } from "../../gfx";

/** col = สีภาพการ์ด · u = ตำแหน่งบนการ์ด (0–1, y ลง) · kind 1 = ฟอยขาว, 2 = ฟอยรุ้ง */
export const FOIL_GLSL = /* glsl */ `
uniform float uFoil;
uniform float uFoilT;
uniform float uFoilGain; // ความเข้ม (ฉากกลางจอ เช่น Cut-in เข้มกว่ากระดาน)
uniform float uFoilOn;  // 0 = ปิด, 1 = นิ่ง, 2 = เคลื่อนไหว
float foilLine(float x) { return 1.0 - smoothstep(0.02, 0.07, abs(fract(x) - 0.5)); }
vec3 foilShade(vec3 col, vec2 u, vec2 size) {
  if (uFoil < 0.5 || uFoilOn < 0.5) return col;
  float asp = size.y / size.x;
  vec2 p = vec2(u.x, u.y * asp);
  float s = p.x * 0.9 + p.y * 0.42;
  float anim = step(1.5, uFoilOn);
  float ph = smoothstep(0.0, 1.0, clamp((mod(uFoilT, 4.5) / 4.5 - 0.15) / 0.5, 0.0, 1.0));
  float b = (s - mix(-0.5, 2.0, ph)) / 0.15;
  b = exp(-b * b) * anim;
  float e = min(min(u.x, 1.0 - u.x), min(p.y, asp - p.y));
  float edge = 1.0 - smoothstep(0.04, 0.06, e);
  if (uFoil > 1.5) {
    vec3 rb = 0.5 + 0.5 * cos(6.28318 * (s * 0.8 + uFoilT * 0.06 * anim + vec3(0.0, 0.33, 0.67)));
    float ln = max(foilLine(p.y * 8.0), max(foilLine((p.x * 0.866 + p.y * 0.5) * 8.0), foilLine((p.x * 0.866 - p.y * 0.5) * 8.0)));
    vec3 src = rb * (0.11 + 0.36 * edge + 0.36 * b + ln * (0.07 + 0.3 * b)) * uFoilGain;
    return min(col / (1.0 - min(src, vec3(0.72))) + rb * 0.035 + b * 0.05, vec3(1.0));
  }
  float st = 0.5 + 0.5 * sin(s * 42.0 - uFoilT * 0.8 * anim);
  return mix(col, vec3(0.93, 0.96, 1.0), min((0.03 + 0.1 * st * st + 0.3 * edge + 0.32 * b) * uFoilGain, 0.6));
}`;

/** uniform ที่ทุกใบใช้ร่วมกัน (เรียก foilTick ทุกครั้งที่วาด) */
const time = { value: 0 };
const on = { value: 1 };
export const foilUniforms = () => ({ uFoil: { value: 0 }, uFoilGain: { value: 1 }, uFoilT: time, uFoilOn: on });
/** ฉากการ์ดกลางจอ (Cut-in / ON STAGE!): แถบแสงวิ่งผ่านการ์ดหลังจังหวะเผย (t − at ms) + เข้มขึ้น · มีนาฬิกาของตัวเอง ไม่ใช้ร่วมกับกระดาน */
export const sceneFoil = (foil: string | undefined, gain = 1.6) => ({ uFoil: { value: foilNum(foil) }, uFoilGain: { value: gain }, uFoilT: { value: 0 } });
export const sceneFoilT = (t: number, at: number): number => Math.max(0, 0.675 + ((t - at) / 1000) * 1.9);
/** 4500 วิ = ครบรอบพอดีทุกจังหวะ (ไม่กระตุกตอนวนกลับ) */
export function foilTick(): void {
  time.value = (performance.now() / 1000) % 4500;
  const f = effects().foil;
  on.value = f === "off" ? 0 : f === "static" ? 1 : 2;
}
export const foilNum = (f: string | undefined): number => (f === "rainbow" ? 2 : f === "white" ? 1 : 0);
export const foilKind = (face: HTMLElement): number => foilNum(face.dataset.ngFoil);
/**
 * ใส่ฟอยให้วัสดุมีแสงของ three (การ์ดลงสนาม / จั่ว / สวมเบรฟ) · ใส่ทุกใบรวมใบธรรมดา (uFoil 0) = shader ตัวเดียว ไม่แปลใหม่กลางฉาก
 * ภาพในวัสดุแบบนี้เป็นสีเชิงเส้น: แปลงเป็นสีบนจอก่อนคิดฟอย แล้วแปลงกลับ
 */
export function foilMaterial<M extends THREE_NS.Material>(mat: M, foil: string | undefined, w: number, h: number): M {
  const u = { ...foilUniforms(), uFoilSize: { value: [w, h] } };
  u.uFoil.value = foilNum(foil);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform vec2 uFoilSize;\n${FOIL_GLSL}`)
      .replace(
        "#include <map_fragment>",
        "#include <map_fragment>\n#ifdef USE_MAP\n  if (uFoil > 0.5) diffuseColor.rgb = pow(foilShade(pow(diffuseColor.rgb, vec3(0.4545)), vec2(vMapUv.x, 1.0 - vMapUv.y), uFoilSize), vec3(2.2));\n#endif",
      );
  };
  mat.customProgramCacheKey = () => "card-foil";
  return mat;
}

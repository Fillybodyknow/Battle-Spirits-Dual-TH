/**
 * NewGen ขั้น 3 (แผน docs/plans/threejs-board/): การ์ดในฉาก FX วาดด้วย WebGL (แผ่นมุมมน + ขอบหนา) แทนภาพ DOM
 *
 * วิธี: ฉาก FX เดิม (Fx.tsx / AdventFx / IdolFx / NegateFx …) ยังเป็นตัวกำหนดท่าทั้งหมด (WAAPI / CSS) — ระบบนี้แค่ "วาดภาพการ์ด" แทน
 * - การ์ดที่วาด = img[data-ng-img] (CardFace / CardBack) ใต้ [data-ng-fx] (ฉากที่ติดป้ายไว้) · ไม่ใช่บนแผ่นสนาม (นั่นคือ Board.tsx)
 * - ตำแหน่ง: จุดวัด 4 มุม (span ศูนย์พิกเซลที่มุมของ [data-ng-face]) → getBoundingClientRect = มุมบนจอจริงรวมทุก transform / perspective
 *   → homography สี่เหลี่ยมหน่วย → มุมทั้งสี่ = วาดภาพแบบ perspective ถูกต้องเท่า CSS
 * - ลำดับชั้น: แคนวาสแยกตาม z-index ของฉาก (z-42 ของท่าพุ่งโจมตี ฯลฯ) วางก่อน FxLayer ใน DOM = อยู่ใต้ฉากที่ z เท่ากัน
 *   → ชั้นแสงที่ซ้อนในการ์ด (แสงขาวจ้า / วงเรือง / สีเทาตอนแพ้) ยังเป็น DOM อยู่เหนือภาพการ์ดตามเดิม
 * - ภาพ DOM ซ่อนเฉพาะใบที่วาดได้ (คลาส ng-mirrored · index.css) · ใบที่ถูกตัด/มาสก์ (clip-path / mask) ในเฟรมนั้น = ปล่อยให้ DOM วาดเอง
 */
import { useEffect, useRef } from "react";
import type * as THREE_NS from "three";
import { chainOf, cs } from "./boardSpace";
import { cardCanvas } from "./cardBitmap";
import { FOIL_GLSL, foilKind, foilTick, foilUniforms } from "./foilShader";
import { createStage, keepShader, releaseMaterial, type Stage } from "./Stage";

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/** หน้าการ์ด (uEdge = 0) / ขอบหนาใต้การ์ด (uEdge = 1): มุมมน · ไม่มีเงาวาว (เจ้าของโปรเจกต์ไม่เอาความเงา) */
const FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform float uHasTex;
uniform vec2 uSize;
uniform float uBright;
uniform float uOpacity;
uniform float uEdge;
${FOIL_GLSL}
float sdRB(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
void main() {
  vec2 p = vUv * uSize;
  float d = sdRB(p - uSize * 0.5, uSize * 0.5, min(uSize.x, uSize.y) * 0.07);
  float aa = max(fwidth(d), 0.5);
  float a = clamp(0.5 - d / aa, 0.0, 1.0);
  vec3 col;
  if (uEdge > 0.5) col = vec3(0.06, 0.07, 0.1);
  else {
    col = uHasTex > 0.5 ? texture2D(uTex, vUv).rgb : vec3(0.06, 0.07, 0.1);
    col = foilShade(col, vec2(vUv.x, 1.0 - vUv.y), uSize);
    col *= 1.0 - 0.12 * smoothstep(-5.0, 0.0, d);
    col *= uBright;
  }
  gl_FragColor = vec4(col, 1.0) * a * uOpacity;
}`;

type Item = {
  img: HTMLImageElement;
  face: HTMLElement;
  z: number;
  corners: [number, number][];
  op: number;
  bright: number;
  tex: THREE_NS.Texture | null;
  w: number;
  h: number;
};
type Mesh = {
  face: THREE_NS.Mesh;
  edge: THREE_NS.Mesh;
  mats: THREE_NS.ShaderMaterial[];
  seen: boolean;
};
type Level = {
  host: HTMLDivElement;
  stage: Stage | null;
  meshes: Map<HTMLImageElement, Mesh>;
  loading: boolean;
  wasAny: boolean;
};

/** z-index ของฉากที่การ์ดอยู่ (ตัวที่อยู่นอกสุดที่ตั้ง z-index) + ตัวนั้น (หยุดอ่านความทึบ/ตัด ที่นั่น) */
const zCache = new WeakMap<Element, { z: number; root: HTMLElement }>();
function stackOf(img: Element): { z: number; root: HTMLElement } | null {
  const hit = zCache.get(img);
  if (hit && hit.root.isConnected) return hit;
  let found: { z: number; root: HTMLElement } | null = null;
  for (
    let a = img.parentElement;
    a && a !== document.body;
    a = a.parentElement
  ) {
    if (a.id === "app") break;
    const z = cs(a).zIndex;
    if (z !== "auto" && cs(a).position !== "static")
      found = { z: Number(z) || 0, root: a };
  }
  if (found) zCache.set(img, found);
  return found;
}

/** ถูกตัด/มาสก์อยู่ (ระหว่าง img กับรากของฉาก) = วาดเป็นสี่เหลี่ยมเต็มใบไม่ได้ */
function clipped(img: Element, root: Element): boolean {
  // เริ่มที่แม่ของ img: img เองถูก clip-path ซ่อน (ng-mirrored) อยู่แล้ว
  for (
    let a: Element | null = img.parentElement;
    a && a !== root.parentElement;
    a = a.parentElement
  ) {
    const s = cs(a);
    if (
      (s.clipPath && s.clipPath !== "none") ||
      (s.maskImage && s.maskImage !== "none") ||
      ((s as CSSStyleDeclaration & { webkitMaskImage?: string })
        .webkitMaskImage ?? "none") !== "none"
    )
      return true;
  }
  return false;
}

/**
 * มีกล่องที่มีพื้นหลัง (ทึบหรือโปร่งแสง) ครอบการ์ดอยู่ (ระหว่างกรอบการ์ดถึงรากของฉาก) = แคนวาสที่อยู่ใต้ฉากถูกพื้นนั้นบัง/ทำให้มืด
 * → ไม่วาด ปล่อย DOM (เช่น มือเริ่มต้นในฉากเปิดเกม: พื้นหลังทึบของฉาก · เจ้าของโปรเจกต์ทัก)
 */
function insideBackground(face: Element, root: Element): boolean {
  for (
    let a: Element | null = face.parentElement;
    a && a !== root.parentElement;
    a = a.parentElement
  ) {
    const s = cs(a);
    if (s.backgroundImage && s.backgroundImage !== "none") return true;
    const c = s.backgroundColor;
    if (
      c &&
      c !== "transparent" &&
      c !== "rgba(0, 0, 0, 0)" &&
      !/\/\s*0\)$|,\s*0\)$/.test(c)
    )
      return true;
  }
  return false;
}

/**
 * ในฉากเดียวกัน มีของที่มองเห็นได้ถูกวาด "ก่อน" การ์ด (ลำดับใน DOM ก่อนหน้า ไม่ใช่กล่องที่ครอบการ์ด) = แบบเดิมอยู่ใต้การ์ด
 * แต่แคนวาสอยู่ใต้ทั้งฉาก → ของพวกนี้จะทับการ์ด (เช่น ฉาก Chain: จอสลัว + เส้นโซ่ · เจ้าของโปรเจกต์ทัก) → ไม่วาด ปล่อย DOM
 * นับ: พื้นหลัง (สี/ภาพ), svg, canvas, img ที่ยังแสดงอยู่ · ไม่นับ box-shadow (แสงเรืองรอบการ์ดวาดนอกกรอบ ไม่ทับภาพ)
 */
function paintedBefore(face: Element, root: Element): boolean {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
  for (
    let n = walker.nextNode() as Element | null;
    n;
    n = walker.nextNode() as Element | null
  ) {
    if (n === face) return false;
    if (n.contains(face)) continue;
    const s = cs(n);
    if (s.display === "none" || s.visibility === "hidden" || s.opacity === "0")
      continue;
    const tag = n.tagName;
    if (
      tag === "svg" ||
      tag === "CANVAS" ||
      (tag === "IMG" && !n.classList.contains("ng-mirrored"))
    )
      return true;
    if (s.backgroundImage && s.backgroundImage !== "none") return true;
    const c = s.backgroundColor;
    if (
      c &&
      c !== "transparent" &&
      c !== "rgba(0, 0, 0, 0)" &&
      !/\/\s*0\)$|,\s*0\)$/.test(c)
    )
      return true;
  }
  return false;
}

/** มีชั้นไหน (ตั้งแต่กรอบการ์ดถึงรากของฉาก) ตั้ง backface-visibility: hidden = ด้านหลังของแผ่นนั้นไม่แสดง */
function backHidden(face: Element, root: Element): boolean {
  for (
    let a: Element | null = face;
    a && a !== root.parentElement;
    a = a.parentElement
  ) {
    if (cs(a).backfaceVisibility === "hidden") return true;
  }
  return false;
}

/** จุดวัด 4 มุมของกรอบการ์ด (สร้างครั้งเดียว) */
function probes(face: HTMLElement): HTMLElement[] {
  let ps = [...face.querySelectorAll<HTMLElement>(":scope > i[data-ng-probe]")];
  if (ps.length === 4) return ps;
  ps.forEach((p) => p.remove());
  ps = (["0 0", "100% 0", "100% 100%", "0 100%"] as const).map((pos) => {
    const i = document.createElement("i");
    i.dataset.ngProbe = "";
    const [l, t] = pos.split(" ");
    i.style.cssText = `position:absolute;left:${l};top:${t};width:0;height:0;pointer-events:none`;
    face.appendChild(i);
    return i;
  });
  return ps;
}

/** homography สี่เหลี่ยมหน่วย (u,v) → มุม p0 ซ้ายบน, p1 ขวาบน, p2 ขวาล่าง, p3 ซ้ายล่าง (Heckbert) */
function squareToQuad(
  p: [number, number][],
): [number, number, number, number, number, number, number, number] {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = p as [
    [number, number],
    [number, number],
    [number, number],
    [number, number],
  ];
  const dx1 = x1 - x2,
    dx2 = x3 - x2,
    dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2,
    dy2 = y3 - y2,
    dy3 = y0 - y1 + y2 - y3;
  if (Math.abs(dx3) < 1e-6 && Math.abs(dy3) < 1e-6)
    return [x1 - x0, x3 - x0, x0, y1 - y0, y3 - y0, y0, 0, 0];
  const det = dx1 * dy2 - dx2 * dy1 || 1e-6;
  const g = (dx3 * dy2 - dx2 * dy3) / det;
  const h = (dx1 * dy3 - dx3 * dy1) / det;
  return [
    x1 - x0 + g * x1,
    x3 - x0 + h * x3,
    x0,
    y1 - y0 + g * y1,
    y3 - y0 + h * y3,
    y0,
    g,
    h,
  ];
}

export function NewGenFxMirror() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = box.current;
    if (!container) return;
    const levels = new Map<number, Level>();
    const textures = new Map<string, THREE_NS.Texture>();
    let alive = true;
    let scanAt = -1;
    let items: Item[] = [];
    const verdicts = new WeakMap<Element, { at: number; ok: boolean; back: boolean }>();
    const mirrored = new Set<HTMLImageElement>();

    const texFor = (
      THREE: typeof import("three"),
      img: HTMLImageElement,
      wantW: number,
    ): THREE_NS.Texture | null => {
      const src = img.currentSrc || img.src;
      if (!src || !img.complete || img.naturalWidth === 0) return null;
      const tw = Math.min(
        1024,
        img.naturalWidth,
        Math.max(64, Math.ceil(wantW / 64) * 64),
      );
      const key = `${src}|${tw}`;
      let tx = textures.get(key);
      if (!tx) {
        // ภาพเต็มยังเตรียมไม่เสร็จ = ปล่อยภาพ DOM แสดงไปก่อน
        const cv = cardCanvas(img, tw);
        if (!cv) return null;
        tx = new THREE.CanvasTexture(cv);
        tx.generateMipmaps = false;
        tx.minFilter = THREE.LinearFilter;
        textures.set(key, tx);
        if (textures.size > 60) {
          const first = textures.keys().next().value;
          if (first) {
            textures.get(first)?.dispose();
            textures.delete(first);
          }
        }
      }
      return tx;
    };

    /** อ่านการ์ดในฉาก FX ทั้งหมดครั้งเดียวต่อเฟรม (ทุกแคนวาสใช้ผลเดียวกัน) */
    const scan = (t: number, THREE: typeof import("three")) => {
      if (t === scanAt) return;
      scanAt = t;
      items = [];
      // กรอบอ้างอิง = แคนวาส (fixed inset 0) · container เป็น display: contents (ไม่มีกรอบ)
      const host = (
        levels.values().next().value?.host ?? document.body
      ).getBoundingClientRect();
      const now = new Set<HTMLImageElement>();
      for (const img of document.querySelectorAll<HTMLImageElement>(
        "[data-ng-fx] img[data-ng-img]",
      )) {
        if (img.closest("[data-mat], [data-ng-dom]")) continue; // data-ng-dom = การ์ดที่พุ่งเร็วมาก (ท่าปิดเกม): ภาพ WebGL ตามกรอบ DOM ไม่ทัน เห็นพื้นดำ → DOM วาดเอง
        const face =
          (img.closest("[data-ng-face]") as HTMLElement | null) ?? null;
        if (!face || face.offsetWidth === 0) continue;
        const st = stackOf(face);
        if (!st) continue;
        // เงื่อนไขของฉากที่ครอบ (ตัด / พื้นหลัง / ของที่วาดก่อน) ไล่อ่านสไตล์ทั้งฉาก = หนัก → ตรวจซ้ำทุก ~120 ms ต่อใบ
        let v = verdicts.get(img);
        if (!v || t - v.at > 120) {
          const ok = !(
            clipped(img, st.root) ||
            insideBackground(face, st.root) ||
            paintedBefore(face, st.root)
          );
          v = { at: t, ok, back: ok && backHidden(face, st.root) };
          verdicts.set(img, v);
        }
        if (!v.ok) continue;
        const ch = chainOf(img, st.root.parentElement ?? document.body);
        if (ch.hidden) {
          now.add(img);
          continue;
        }
        const corners = probes(face).map((p) => {
          const r = p.getBoundingClientRect();
          return [r.left - host.left, r.top - host.top] as [number, number];
        });
        // ด้านที่หันหลัง (พลิกด้วย rotateY + backface-visibility: hidden เช่น การ์ดเบิร์ส/เมจิคพลิกเปิด · การ์ดจั่ว):
        // มุมเรียงทวนเข็ม = หันหลัง → DOM ไม่วาดแผ่นนี้ ฉากก็ไม่วาด (เดิมวาดทั้งหน้าและหลัง หลังการ์ดทับ · เจ้าของโปรเจกต์ทัก)
        if (v.back) {
          const [[x0, y0], [x1, y1], , [x3, y3]] = corners as [
            [number, number],
            [number, number],
            [number, number],
            [number, number],
          ];
          if ((x1 - x0) * (y3 - y0) - (y1 - y0) * (x3 - x0) <= 0) {
            now.add(img);
            continue;
          }
        }
        const wPx = Math.hypot(
          corners[1]![0] - corners[0]![0],
          corners[1]![1] - corners[0]![1],
        );
        const tex = texFor(
          THREE,
          img,
          wPx * Math.min(2, window.devicePixelRatio || 1),
        );
        if (!tex) continue;
        now.add(img);
        items.push({
          img,
          face,
          z: st.z,
          corners,
          op: ch.opacity,
          bright: ch.bright,
          tex,
          w: face.offsetWidth,
          h: face.offsetHeight,
        });
      }
      // ใบที่วาดได้ = ซ่อนภาพ DOM · ใบที่หลุดจากเงื่อนไข = คืนภาพ DOM
      const faceOf = (img: HTMLImageElement) => img.closest("[data-ng-face]");
      for (const img of now)
        if (!mirrored.has(img))
          (img.classList.add("ng-mirrored"),
            faceOf(img)?.classList.add("ng-mirrored-face"));
      for (const img of mirrored)
        if (!now.has(img))
          (img.classList.remove("ng-mirrored"),
            faceOf(img)?.classList.remove("ng-mirrored-face"));
      mirrored.clear();
      for (const img of now) mirrored.add(img);
      // ชั้นใหม่ (z ที่ยังไม่มีแคนวาส)
      for (const it of items) if (!levels.has(it.z)) addLevel(it.z);
    };

    const frameFor =
      (lv: Level, z: number) =>
      (t: number, st: Stage): boolean => {
        const { THREE, scene } = st;
        scan(t, THREE);
        foilTick();
        for (const m of lv.meshes.values()) m.seen = false;
        let order = 0;
        let any = false;
        // กรอบรวมของการ์ดในชั้นนี้ (Stage วาด/คัดลอกเฉพาะกรอบนี้)
        let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
        for (const it of items) {
          if (it.z !== z) continue;
          any = true;
          for (const [cx, cy] of it.corners) {
            if (cx < bx0) bx0 = cx;
            if (cx > bx1) bx1 = cx;
            if (cy < by0) by0 = cy;
            if (cy > by1) by1 = cy;
          }
          let m = lv.meshes.get(it.img);
          if (!m) {
            const mk = (edge: number) =>
              new THREE.ShaderMaterial({
                vertexShader: VERT,
                fragmentShader: FRAG,
                transparent: true,
                premultipliedAlpha: true,
                depthTest: false,
                depthWrite: false,
                side: THREE.DoubleSide,
                uniforms: {
                  uTex: { value: null },
                  uHasTex: { value: 0 },
                  uSize: { value: new THREE.Vector2() },
                  uBright: { value: 1 },
                  uOpacity: { value: 1 },
                  uEdge: { value: edge },
                  ...foilUniforms(),
                },
              });
            const fm = mk(0);
            const em = mk(1);
            keepShader(fm);
            const face = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), fm);
            const edge = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), em);
            for (const o of [face, edge]) {
              o.matrixAutoUpdate = false;
              o.frustumCulled = false;
              scene.add(o);
            }
            m = { face, edge, mats: [fm, em], seen: false };
            lv.meshes.set(it.img, m);
          }
          m.seen = true;
          const [a, b, c, d, e, f, g, h] = squareToQuad(it.corners);
          // ระนาบหน่วยของ PlaneGeometry: x,y ∈ [-0.5, 0.5] (y ขึ้น) → u = x + 0.5, v = 0.5 - y → homography → px (y ลง) → ฉาก (y ขึ้น)
          const H = new st.THREE.Matrix4().set(
            a,
            b,
            0,
            c,
            d,
            e,
            0,
            f,
            0,
            0,
            1,
            0,
            g,
            h,
            0,
            1,
          );
          const A = new st.THREE.Matrix4().set(
            1,
            0,
            0,
            0.5,
            0,
            -1,
            0,
            0.5,
            0,
            0,
            1,
            0,
            0,
            0,
            0,
            1,
          );
          const flip = new st.THREE.Matrix4().makeScale(1, -1, 1);
          m.face.matrix.copy(flip).multiply(H).multiply(A);
          // ขอบหนา: แผ่นเดียวกันเลื่อนลงล่างของจอ (ความหนาตามขนาดที่เห็น ~2.2%)
          const wPx = Math.hypot(
            it.corners[1]![0] - it.corners[0]![0],
            it.corners[1]![1] - it.corners[0]![1],
          );
          const down = Math.max(1.5, wPx * 0.022);
          m.edge.matrix
            .copy(new st.THREE.Matrix4().makeTranslation(0, -down, 0))
            .multiply(m.face.matrix);
          m.face.matrixWorldNeedsUpdate = m.edge.matrixWorldNeedsUpdate = true;
          for (const mat of m.mats) {
            const u = mat.uniforms;
            u.uTex!.value = it.tex;
            u.uHasTex!.value = it.tex ? 1 : 0;
            (u.uSize!.value as THREE_NS.Vector2).set(it.w, it.h);
            u.uBright!.value = it.bright;
            u.uOpacity!.value = it.op;
          }
          m.mats[0]!.uniforms.uFoil!.value = foilKind(it.face);
          m.edge.renderOrder = order++;
          m.face.renderOrder = order++;
        }
        for (const [k, m] of lv.meshes) {
          if (m.seen) continue;
          scene.remove(m.face, m.edge);
          m.face.geometry.dispose();
          m.edge.geometry.dispose();
          m.mats.forEach(releaseMaterial);
          lv.meshes.delete(k);
        }
        // เผื่อขอบหนาใต้การ์ด (~2.2% ของความกว้าง) + ขอบนุ่ม
        const pad = 6 + (bx1 - bx0) * 0.04;
        st.region = any ? { x: bx0 - pad, y: by0 - pad, w: bx1 - bx0 + pad * 2, h: by1 - by0 + pad * 2 } : { x: 0, y: 0, w: 0, h: 0 };
        // ไม่มีการ์ดในชั้นนี้: วาดว่างครั้งเดียว (ล้างภาพเก่า) แล้วหยุดวาด
        const draw = any || lv.wasAny;
        // ชั้นว่าง = ซ่อน (แคนวาสโปร่งเต็มจอที่ว่างก็ยังให้การ์ดจอซ้อนภาพทุกเฟรม)
        if (any !== lv.wasAny || lv.host.style.visibility === "") lv.host.style.visibility = any ? "visible" : "hidden";
        lv.wasAny = any;
        return draw;
      };

    const addLevel = (z: number) => {
      const host = document.createElement("div");
      host.style.cssText = `position:fixed;inset:0;pointer-events:none;z-index:${z}`;
      // เรียงตาม z ใน container (ทุกตัวอยู่ก่อน FxLayer = ใต้ฉากที่ z เท่ากัน)
      container.appendChild(host);
      const lv: Level = {
        host,
        stage: null,
        meshes: new Map(),
        loading: true,
        wasAny: false,
      };
      levels.set(z, lv);
      void createStage(host, frameFor(lv, z), { shared: true, everyFrame: true }).then((st) => {
        if (!alive) return st?.dispose();
        lv.stage = st;
        lv.loading = false;
      });
    };

    // ชั้นแรก (z ที่พบบ่อยที่สุด: ท่าพุ่งโจมตี) สร้างรอไว้ = ฉากแรกไม่ต้องรอโหลด three.js
    addLevel(42);
    return () => {
      alive = false;
      for (const lv of levels.values()) {
        lv.stage?.dispose();
        lv.host.remove();
      }
      for (const img of mirrored)
        (img.classList.remove("ng-mirrored"),
          img.closest("[data-ng-face]")?.classList.remove("ng-mirrored-face"));
      for (const tx of textures.values()) tx.dispose();
    };
  }, []);
  return <div ref={box} aria-hidden="true" className="contents" />;
}

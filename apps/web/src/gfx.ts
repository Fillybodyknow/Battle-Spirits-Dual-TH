/**
 * ตั้งค่ากราฟิก (แบบเกม PC): ชุดคุณภาพ + ตัวเลือกย่อย + ความสบายตา
 *
 * - ชุดคุณภาพ (quality) คุมเฉพาะ "เอฟเฟกต์ตกแต่ง" (ของที่ขยับวนตลอด: แรงเครื่องส่วนใหญ่อยู่ตรงนี้)
 *   แก้ตัวเลือกย่อยเอง = กลายเป็น 'custom' · 'auto' = สูง หรือ ต่ำ ถ้าเครื่องช้า/ระบบขอลดการเคลื่อนไหว
 * - ความสบายตา (จอสั่น, แสงวาบ) และแสดง FPS ตั้งแยก ไม่ขึ้นกับชุดคุณภาพ
 * - ผลทาง CSS = คลาส gfx-* บน <html> (index.css) · จอสั่น/แสงวาบอ่านค่าจาก gfx() ใน Fx.tsx
 *
 * auto: เฝ้าดูเฟรมเรตระหว่างเล่นช่วงแรก (ราว 2 นาที) ช่วง 2 วินาทีที่ได้ไม่ถึง 30 เฟรม ครบ 2 ครั้ง = เครื่องช้า
 * → ใช้ชุดต่ำ และจำไว้ (เครื่องช้ามักไหวตอนกระดานนิ่ง แต่กระตุกตอน Flash/ต่อสู้ จึงต้องวัดระหว่างเล่นจริง)
 */
import { useEffect, useState } from 'react';

export type Quality = 'auto' | 'low' | 'medium' | 'high' | 'custom';
export type FoilMode = 'anim' | 'static' | 'off';
export interface Effects {
  /** ฉากหลังเคลื่อนไหว (ออโรร่า + อนุภาคลอย) */
  bgMotion: boolean;
  /** กรอบเรืองแสงวิ่งรอบสนามตาผู้เล่น + แสงกวาดสนาม */
  matMotion: boolean;
  /** แสงเรือง/ปุ่มกระพริบ และของที่วนตลอด (false = ค้างไว้ที่จังหวะสว่าง) */
  glowPulse: boolean;
  /** ฟอยการ์ด */
  foil: FoilMode;
  /** เบลอพื้นหลังหน้าต่าง/แผง */
  blur: boolean;
}
export interface GfxSettings {
  quality: Quality;
  /** ค่าของชุด 'custom' */
  custom: Effects;
  shake: 'on' | 'light' | 'off';
  flash: 'on' | 'low';
  showFps: boolean;
  /** ทดลอง: ระเบิดการ์ดถูกทำลาย Big ไฟ วาดด้วย PixiJS (WebGL) · components/PixiFx.ts */
  pixiFx: boolean;
  /** ทดลอง: การ์ดลงสนามเป็นแผ่น 3 มิติด้วย three.js · components/ThreeFx.ts */
  threeFx: boolean;
}
export type Renderer = 'legacy' | 'newgen';

export const PRESETS: Record<'low' | 'medium' | 'high', Effects> = {
  high: { bgMotion: true, matMotion: true, glowPulse: true, foil: 'anim', blur: true },
  // กลาง: ตัดตัวที่กินเครื่องสูง (ฉากหลัง + แสงกระพริบ) แต่เก็บกรอบวิ่งรอบสนามและเบลอไว้
  medium: { bgMotion: false, matMotion: true, glowPulse: false, foil: 'static', blur: true },
  low: { bgMotion: false, matMotion: false, glowPulse: false, foil: 'static', blur: false },
};

const KEY = 'bs-gfx';
/** ผลวัดของ auto: เครื่องนี้ช้า */
const SLOW_KEY = 'bs-gfx-slow';
const DEFAULTS: GfxSettings = { quality: 'auto', custom: PRESETS.high, shake: 'on', flash: 'on', showFps: false, pixiFx: false, threeFx: false };

const read = (k: string): string | null => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* ไม่มี storage: ใช้แค่ในรอบนี้ */
  }
};

function load(): GfxSettings {
  try {
    const raw = JSON.parse(read(KEY) ?? 'null') as Partial<GfxSettings> | null;
    if (raw && typeof raw === 'object') {
      // โหมดแสดงผลย้ายไปเก็บแยกเครื่อง (RENDERER_KEY) · ค่าเก่าในชุดนี้ (ช่วงทดสอบ 86.10.0) ไม่ใช้แล้ว
      delete (raw as { renderer?: unknown }).renderer;
      return { ...DEFAULTS, ...raw, custom: { ...PRESETS.high, ...(raw.custom ?? {}) } };
    }
  } catch {
    /* ค่าเสีย: ใช้ค่าเริ่มต้น */
  }
  return { ...DEFAULTS };
}

let settings = load();
let slow = read(SLOW_KEY) === '1';
/** เพิ่งเปลี่ยนเป็นชุดต่ำให้อัตโนมัติในรอบนี้ (ขึ้นป้ายบอกผู้เล่น) */
let autoJustLowered = false;
const listeners = new Set<() => void>();

// สร้าง MediaQueryList ครั้งเดียว (เรียก matchMedia ใหม่ทุกครั้ง = แพง: ถูกเรียกทุกเฟรมและทุกครั้งที่วาดการ์ด)
const reducedMotionMq = typeof window !== 'undefined' ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : undefined;
const reducedMotion = () => !!reducedMotionMq?.matches;
/** ชุดที่ auto เลือกตอนนี้ */
const coarseMq = typeof window !== 'undefined' ? window.matchMedia?.('(pointer: coarse)') : undefined;
const anyFineMq = typeof window !== 'undefined' ? window.matchMedia?.('(any-pointer: fine)') : undefined;
const touchOnly = () => !!coarseMq?.matches && !anyFineMq?.matches;
/** auto: เครื่องช้า/ขอลดการเคลื่อนไหว = ต่ำ · จอสัมผัส (มือถือ, iPad) = กลาง · คอม = สูง */
export const autoPreset = (): 'low' | 'medium' | 'high' => (slow || reducedMotion() ? 'low' : touchOnly() ? 'medium' : 'high');

/** ค่าเอฟเฟกต์ที่ใช้จริงตอนนี้ */
export function effects(): Effects {
  const q = settings.quality;
  return q === 'custom' ? settings.custom : PRESETS[q === 'auto' ? autoPreset() : q];
}
export const gfx = () => settings;
/** ชุดกราฟิก "ต่ำ" (เลือกเอง หรือ auto ลดให้) = ฉากที่เกิดครั้งเดียวก็ใช้แบบเบาด้วย (เศษการ์ดน้อยลง ฯลฯ) */
export const lightFx = (): boolean => settings.quality === 'low' || (settings.quality === 'auto' && autoPreset() === 'low');

/**
 * โหมดแสดงผล (แผน docs/plans/threejs-board/): legacy = DOM/CSS แบบเดิม · newgen = กระดาน/ฉากวาดด้วย WebGL (three.js) · newgen เปิด pixiFx / threeFx ให้เอง
 * เก็บแยกเครื่อง (ไม่ซิงก์ตามบัญชี: คอมกับมือถือคนละแบบได้) · ไม่เคยเลือก = อัตโนมัติ: คอม (เมาส์) ที่มี WebGL2 = NewGen · จอสัมผัส = Legacy (มีป้ายชวนลอง)
 * (เจ้าของโปรเจกต์สั่ง 86.10.0: เปิดเป็นค่าเริ่มต้นเฉพาะคอมก่อน มือถือยังวัดได้แค่เครื่องเดียว)
 */
const RENDERER_KEY = 'bs-renderer';
/** ป้ายชวนลอง NewGen ในเกม (จอสัมผัส) ขึ้นแล้ว */
const NEWGEN_TIP_KEY = 'bs-newgen-tip';
let rendererPick: Renderer | null = (() => {
  const v = read(RENDERER_KEY);
  return v === 'legacy' || v === 'newgen' ? v : null;
})();
let webgl2: boolean | null = null;
function hasWebgl2(): boolean {
  if (webgl2 !== null) return webgl2;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    webgl2 = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    webgl2 = false;
  }
  return webgl2;
}
/** ค่าอัตโนมัติของเครื่องนี้ */
export const autoRenderer = (): Renderer => (typeof window === 'undefined' || touchOnly() || !hasWebgl2() ? 'legacy' : 'newgen');
/** โหมดที่เลือกไว้ (ไม่เคยเลือก = อัตโนมัติ) */
export const rendererNow = (): Renderer => rendererPick ?? autoRenderer();
export const rendererChosen = () => rendererPick !== null;
export function setRenderer(r: Renderer) {
  rendererPick = r;
  write(RENDERER_KEY, r);
  apply();
}
export const newgenTipSeen = () => read(NEWGEN_TIP_KEY) === '1';
export function markNewgenTipSeen() {
  write(NEWGEN_TIP_KEY, '1');
  apply();
}

/** NewGen สร้าง WebGL ไม่ได้ในรอบนี้ (เครื่องไม่รองรับ / context หลุดซ้ำ) = ใช้ Legacy · ป้ายบอกในตั้งค่า */
let newgenFailed = false;
/** ใช้โหมด NewGen อยู่ตอนนี้ไหม */
export const isNewGen = () => rendererNow() === 'newgen' && !newgenFailed;
export const newgenUnavailable = () => newgenFailed;
/** Stage (components/newgen) แจ้งว่า WebGL ใช้ไม่ได้ → กลับ Legacy จนโหลดหน้าใหม่ */
export function markNewGenFailed() {
  if (newgenFailed) return;
  newgenFailed = true;
  apply();
}

function apply() {
  if (typeof document !== 'undefined') {
    const e = effects();
    const c = document.documentElement.classList;
    c.toggle('gfx-bg-static', !e.bgMotion);
    c.toggle('gfx-mat-static', !e.matMotion);
    c.toggle('gfx-glow-static', !e.glowPulse);
    // ออร่าฝั่งที่ต้องตัดสินใจ (TurnAura / แสงบนแผ่นสนาม): แสงนิ่ง ไม่มีเส้นแสงลอย (index.css gfx-aura-static)
    c.toggle('gfx-aura-static', !e.glowPulse);
    c.toggle('gfx-foil-static', e.foil === 'static');
    c.toggle('gfx-foil-off', e.foil === 'off');
    c.toggle('gfx-no-blur', !e.blur);
    c.toggle('gfx-newgen', isNewGen());
  }
  listeners.forEach((f) => f());
}

function save(next: GfxSettings) {
  settings = next;
  write(KEY, JSON.stringify(next));
  autoJustLowered = false;
  apply();
}

export function setQuality(q: Quality) {
  // เปลี่ยนไป custom ตรง ๆ: เริ่มจากค่าที่ใช้อยู่ตอนนี้
  save({ ...settings, quality: q, custom: q === 'custom' && settings.quality !== 'custom' ? effects() : settings.custom });
}
/** แก้ตัวเลือกย่อย = ชุดกำหนดเอง */
export function setEffect<K extends keyof Effects>(k: K, v: Effects[K]) {
  save({ ...settings, quality: 'custom', custom: { ...effects(), [k]: v } });
}
export function setComfort(next: Partial<Pick<GfxSettings, 'shake' | 'flash' | 'showFps' | 'pixiFx' | 'threeFx'>> & { renderer?: Renderer }) {
  const { renderer, ...rest } = next;
  if (renderer) setRenderer(renderer);
  if (Object.keys(rest).length > 0) save({ ...settings, ...rest });
}
/**
 * FX ธาตุตอนโจมตี + ระเบิดการ์ดถูกทำลายบน NewGen (ตั้งค่า → กราฟิก → เอฟเฟกต์ธาตุ · เจ้าของโปรเจกต์ 2026-12-23):
 * webgl = PixiJS (แสงเรือง + อนุภาคเต็ม) · canvas = canvas 2D แบบเดิม (ไม่มี WebGL เพิ่มอีก 2 ชั้น · vivo V60 Lite ฉากโจมตี 35 → 40 FPS)
 * ตั้งแยกแต่ละเครื่อง (ไม่ซิงก์ตามบัญชี เหมือนโหมดแสดงผล) · ไม่เคยเลือก = จอสัมผัส (มือถือ/แท็บเล็ต) Canvas · คอม WebGL
 */
const EFX_KEY = 'bs-element-fx';
export function elementFx(): 'webgl' | 'canvas' {
  const v = read(EFX_KEY);
  return v === 'webgl' || v === 'canvas' ? v : touchOnly() ? 'canvas' : 'webgl';
}
export function setElementFx(v: 'webgl' | 'canvas') {
  write(EFX_KEY, v);
  apply();
}
/** คืนค่าเริ่มต้นทั้งหมด (รวมลืมผลวัดว่าเครื่องช้า) */
export function resetGfx() {
  slow = false;
  resStep = 0;
  resLocked = false;
  try {
    localStorage.removeItem(RES_KEY);
    localStorage.removeItem(SLOW_KEY);
    localStorage.removeItem(EFX_KEY);
  } catch {
    /* ไม่มี storage */
  }
  save({ ...DEFAULTS });
}

/** อ่านการตั้งค่ากราฟิกจาก localStorage ใหม่ (ซิงก์บัญชีเขียนค่าจากเครื่องอื่นลงมา) */
export function reloadGfx() {
  settings = load();
  apply();
}

/** เรียกครั้งเดียวตอนเปิดแอป */
export function installGfx() {
  apply();
}

/** ช่วงละ 2 วินาที: ไม่ถึง FPS_THRESHOLD = ช่วงกระตุก · ครบ BAD_WINDOWS = เครื่องช้า · เฝ้าดูไม่เกิน MAX_WINDOWS ช่วง */
const FPS_THRESHOLD = 30;
const WINDOW_MS = 2000;
const BAD_WINDOWS = 2;
const MAX_WINDOWS = 60;
let probing = false;
/** งานเตรียมฉากที่ทำครั้งเดียวกำลังทำอยู่กี่งาน (วาดพื้นสนาม NewGen · แปล shader): เฟรมตกช่วงนี้ไม่ใช่เครื่องช้า = ไม่นับ */
let probeHolds = 0;
export const holdProbe = (): (() => void) => {
  let on = true;
  probeHolds++;
  return () => {
    if (on) probeHolds--;
    on = false;
  };
};
/**
 * ความละเอียดของแคนวาส NewGen (กระดาน + ฉาก) เทียบกับจอจริง: เฟรมตก = ลดทีละขั้น (ตัวหนังสือ/ปุ่ม/คอร์เป็น DOM คมเท่าเดิม)
 * · เฉพาะคุณภาพ อัตโนมัติ / ต่ำ (เลือก กลาง / สูง / กำหนดเอง = ไม่แตะ) · ลดแล้วเฟรมไม่ดีขึ้น (ไม่ได้ติดที่การ์ดจอ) = คืนเต็ม แล้วเลิกลดในรอบนี้
 * · จำต่อเครื่อง RES_KEEP_MS แล้วลองเต็มใหม่ (กันเครื่องที่แค่กระตุกชั่วคราวค้างที่ภาพไม่คม)
 */
const RES_STEPS = [1, 0.75, 0.6] as const;
const RES_KEY = 'bs-gfx-res';
const RES_KEEP_MS = 3 * 24 * 3600 * 1000;
const RES_FPS = 45;
let resStep = (() => {
  const [n, at] = (read(RES_KEY) ?? '').split('@').map(Number);
  return n && RES_STEPS[n] && at && Date.now() - at < RES_KEEP_MS ? n : 0;
})();
let resLocked = false;
/** เฟรมเรตช่วงที่ทำให้ลดขั้นแรก (ไว้เทียบว่าลดแล้วดีขึ้นไหม) */
let resFrom = 0;
const resAllowed = () => settings.quality === 'auto' || settings.quality === 'low';
export const resScale = (): number => (resAllowed() ? RES_STEPS[resStep]! : 1);
function setRes(step: number) {
  resStep = step;
  write(RES_KEY, `${step}@${Date.now()}`);
}

/**
 * กระดานนิ่ง (ไม่มีอะไรขยับนอกจากแสงที่วนตลอด) วาดถี่แค่ไหน: ปิดแสงเคลื่อนไหว (ชุดต่ำ) = ไม่ต้องวาด (Infinity) ·
 * ชุดกลาง = ทุก 33 ms · อื่น ๆ = ไม่เกิน ~60 เฟรม
 */
export function idleFrameMs(): number {
  if (!effects().matMotion) return Infinity;
  return (settings.quality === 'auto' ? autoPreset() : settings.quality) === 'medium' ? 1000 / 30 : 1000 / 60;
}

/** เฝ้าดูเฟรมเรตระหว่างอยู่บนกระดาน: ตกซ้ำ = ลดความละเอียด NewGen ก่อน (ถึง 60%) → ยังไม่ถึง 30 (auto) = ใช้ชุดต่ำและจำไว้ · คืนตัวหยุด */
export function probeGfx(): () => void {
  if (probing || typeof requestAnimationFrame === 'undefined') return () => {};
  probing = true;
  let raf = 0;
  let windows = 0;
  let bad = 0;
  /** ช่วงที่เฟรมตกล่าสุด (นับ 2 ใน 5 ช่วงท้าย) */
  let resBad: { at: number; fps: number }[] = [];
  let n = 0;
  let frames = 0;
  let start = performance.now();
  const tick = (t: number) => {
    raf = requestAnimationFrame(tick);
    if (probeHolds > 0) {
      frames = 0;
      start = t;
      return;
    }
    frames++;
    if (t - start < WINDOW_MS) return;
    const span = t - start;
    const fps = (frames * 1000) / span;
    frames = 0;
    start = t;
    if (document.hidden || span >= WINDOW_MS * 2) return;
    n++;
    if (isNewGen() && resAllowed() && !resLocked) {
      if (fps < RES_FPS) resBad.push({ at: n, fps });
      resBad = resBad.filter((b) => n - b.at < 5);
      if (resBad.length < BAD_WINDOWS) return;
      const avg = resBad.reduce((s, b) => s + b.fps, 0) / resBad.length;
      resBad = [];
      bad = 0;
      if (resStep === 0) resFrom = avg;
      if (resStep < RES_STEPS.length - 1) setRes(resStep + 1);
      else {
        // ลดสุดแล้วยังตก: ไม่ช่วยเลย = คืนเต็ม · ช่วยบ้าง = คงไว้ แล้วให้ขั้นถัดไป (ชุดต่ำ) จัดการ
        resLocked = true;
        if (resFrom > 0 && avg < resFrom * 1.1) setRes(0);
      }
      return;
    }
    if (settings.quality !== 'auto' || autoPreset() === 'low' || windows >= MAX_WINDOWS) return; // ผู้เล่นเลือกเอง / ลดแล้ว / ดูพอแล้ว
    windows++;
    if (fps < FPS_THRESHOLD && ++bad >= BAD_WINDOWS) {
      slow = true;
      write(SLOW_KEY, '1');
      autoJustLowered = true;
      apply();
    }
  };
  raf = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(raf);
    probing = false;
  };
}

/** ค่าที่ใช้กับ Fx: แรงจอสั่น (0 = ไม่สั่น) / ความแรงแสงวาบเต็มจอ */
export const shakeScale = () => (settings.shake === 'off' ? 0 : settings.shake === 'light' ? 0.4 : 1);
/** ชั้นกระดานที่ใช้จอสั่น (App.tsx: data-shake อยู่ใน main · main เองใช้ซูมกระแทก: คนละ element = การ์ดจอทำแทนได้ทั้งคู่) */
export const shakeTarget = () => document.querySelector('[data-shake]') ?? document.querySelector('main');
export const flashScale = () => (settings.flash === 'low' ? 0.3 : 1);

export function useGfx() {
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick((n) => n + 1);
    listeners.add(f);
    return () => void listeners.delete(f);
  }, []);
  return {
    settings,
    newgen: isNewGen(),
    renderer: rendererNow(),
    rendererChosen: rendererChosen(),
    newgenTipSeen: newgenTipSeen(),
    newgenUnavailable: newgenFailed,
    effects: effects(),
    autoPreset: autoPreset(),
    autoJustLowered,
    dismissNotice: () => {
      autoJustLowered = false;
      apply();
    },
  };
}

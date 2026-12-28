/**
 * ภาษาของหน้าเว็บ (TH / EN) · แผน: docs/plans/i18n-english/
 *
 * หลัก:
 * - ข้อความไทยในโค้ด = คีย์ · `t('ข้อความไทย')` คืนคำแปลอังกฤษเมื่อเลือก EN (ไม่มีคำแปล = ไทยเดิม)
 *   ตัวแปรใช้ `{ชื่อ}`: `t('จั่ว {n} ใบ', { n })` (ห้ามต่อสตริง/ template literal ใน t: เทสต์ i18n.test.ts หาคีย์จากตัวอักษรตรง ๆ)
 * - แปลตอนแสดงผลเท่านั้น: ข้อความที่ใช้เป็นข้อมูล (เทียบค่า / ส่งให้ engine / ออนไลน์ / localStorage) ห้ามผ่าน t()
 * - ข้อความที่มาจาก engine / สคริปต์การ์ด (label ของตัวเลือก, prompt) = `tr()`: ตรงตัวก่อน แล้วลองรูปแบบ (RUNTIME_PATTERNS)
 * - เปลี่ยนภาษา = โหลดหน้าใหม่ (ทุกจุดอ่านภาษาตอน render ไม่ต้องมี hook)
 * - ภาษาเก็บต่อเครื่อง (`bs-lang`) ไม่ซิงก์บัญชี: หน้าไตเติลก่อนล็อกอินต้องรู้ภาษาแล้ว · ค่าเริ่มต้น = ไทย
 */
import { EN } from './en';
import { RUNTIME_EXACT, RUNTIME_PATTERNS, spiritOnlyPrompt } from './en/runtime';
import { replaceCardNames } from './cards';

export type Lang = 'th' | 'en';
export const LANG_KEY = 'bs-lang';

/**
 * เปิดให้ผู้เล่นเลือกภาษาหรือยัง · แปลการ์ดครบแล้ว = เปิดบนเว็บจริง (เจ้าของโปรเจกต์สั่ง 2026-12-14)
 * ปิด (false) = เว็บจริงเป็นไทยเสมอ + ซ่อนปุ่มสลับภาษา
 */
export const LANG_SWITCH: boolean = true;

function readLang(): Lang {
  if (!LANG_SWITCH) return 'th';
  try {
    const v = localStorage.getItem(LANG_KEY);
    if (v === 'en' || v === 'th') return v;
  } catch {
    /* โหมดส่วนตัว */
  }
  return 'th';
}

/** ภาษาปัจจุบัน (คงที่ตลอดรอบที่เปิดหน้า) */
export const lang: Lang = readLang();
export const isEn = lang === 'en';

if (typeof document !== 'undefined') document.documentElement.lang = lang;

/** เปลี่ยนภาษาแล้วโหลดหน้าใหม่ */
export function setLang(next: Lang) {
  if (next === lang) return;
  try {
    localStorage.setItem(LANG_KEY, next);
  } catch {
    /* เก็บไม่ได้ = ใช้ไม่ได้ข้ามรอบ */
  }
  location.reload();
}

type Vars = Record<string, string | number>;

const fill = (s: string, vars?: Vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s);

const missing = new Set<string>();
function warnMissing(s: string) {
  if (!import.meta.env?.DEV || missing.has(s)) return;
  missing.add(s);
  console.warn('[i18n] ยังไม่มีคำแปล:', s);
}

/** ข้อความ UI ที่เขียนในโค้ดหน้าเว็บ */
export function t(th: string, vars?: Vars): string {
  if (!isEn) return fill(th, vars);
  const en = EN[th];
  if (en === undefined) warnMissing(th);
  return fill(en ?? th, vars);
}

/** ข้อความที่มาจาก engine / สคริปต์การ์ด (สร้างตอนเล่น: มีชื่อการ์ด/ตัวเลขปน) */
export function tr(th: string): string {
  if (!isEn || !th) return th;
  return replaceCardNames(trRaw(th));
}

function trRaw(th: string): string {
  const hit = lookup(th);
  if (hit !== undefined) return hit;
  const spirits = spiritOnlyPrompt(th, lookup);
  if (spirits !== undefined) return spirits;
  warnMissing(th);
  return th;
}

function lookup(th: string): string | undefined {
  const exact = RUNTIME_EXACT[th] ?? EN[th];
  if (exact !== undefined) return exact;
  for (const [re, to] of RUNTIME_PATTERNS) {
    const m = re.exec(th);
    if (m) return typeof to === 'string' ? fill(to, m.groups) : to(m);
  }
  return undefined;
}

/**
 * ทุก t('ข้อความไทย') ในโค้ดหน้าเว็บต้องมีคำแปลอังกฤษ + คำแปลไม่มีตัวอักษรไทยหลุด + ตัวแปร {x} ตรงกัน
 * (เพิ่ม t() ใหม่แล้วลืมใส่คำแปล = เทสต์นี้ล้ม)
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { EN } from './en';
import { RUNTIME_EXACT } from './en/runtime';

const SRC = join(__dirname, '..');
const THAI = /[\u0E00-\u0E7F]/;
/** ชื่อภาษาแสดงเป็นภาษาของตัวเอง */
const NATIVE_OK = new Set(['ไทย']);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === 'i18n' ? [] : files(p);
    return /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : [];
  });
}

function keysIn(src: string): string[] {
  const out: string[] = [];
  const re = /\bt\(\s*(['"])((?:\\.|(?!\1).)*)\1/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) out.push(m[2]!.replace(/\\n/g, '\n').replace(/\\(['"\\])/g, '$1'));
  return out;
}

const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('i18n', () => {
  it('t() ทุกจุดมีคำแปล', () => {
    const missing: string[] = [];
    for (const f of files(SRC)) for (const k of keysIn(readFileSync(f, 'utf8'))) if (THAI.test(k) && EN[k] === undefined) missing.push(`${f.slice(SRC.length + 1)}: ${k}`);
    expect(missing).toEqual([]);
  });

  it('คำแปลไม่มีภาษาไทยหลุด และตัวแปรตรงกัน', () => {
    const bad: string[] = [];
    for (const [k, v] of Object.entries({ ...EN, ...RUNTIME_EXACT })) {
      if (THAI.test(v) && !NATIVE_OK.has(v)) bad.push(`ไทยหลุด: ${k} → ${v}`);
      if (vars(k).join() !== vars(v).join()) bad.push(`ตัวแปรไม่ตรง: ${k} → ${v}`);
    }
    expect(bad).toEqual([]);
  });
});

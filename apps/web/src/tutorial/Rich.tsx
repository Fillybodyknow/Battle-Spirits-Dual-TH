/**
 * ข้อความบทเรียนแบบมีสัญลักษณ์ (ใช้ภาพเดียวกับบนการ์ด/กระดาน)
 *   [[core]] [[soul]] [[life]] [[gem]] [[reduce]] = รูปในบรรทัด · [[main]] [[flash]] [[burst]] = ป้ายจังหวะ · *คำ* = ตัวเน้นสีทอง
 * ขนาดเป็น em ทั้งหมด: ตามขนาดตัวอักษรของกล่อง (จอสัมผัสขยายเอง)
 */
import type { ReactNode } from 'react';
import { GEM_IMG, IMG, REDUCE_IMG } from '../assets';

const SYMBOL: Record<string, string | undefined> = { core: IMG.core, soul: IMG.soulCore, life: IMG.core, gem: GEM_IMG.red, reduce: REDUCE_IMG.red };
const TIMING: Record<string, { label: string; cls: string }> = {
  main: { label: 'Main', cls: 'bg-sky-500 text-white' },
  flash: { label: 'Flash', cls: 'bg-amber-400 text-slate-950' },
  burst: { label: 'Burst', cls: 'bg-rose-500 text-white' },
};

export function Rich({ text }: { text: string }): ReactNode {
  return text.split(/(\[\[\w+\]\]|\*[^*\n]+\*)/g).map((part, i) => {
    const token = part.match(/^\[\[(\w+)\]\]$/)?.[1];
    if (token && SYMBOL[token]) return <img key={i} src={SYMBOL[token]} alt={token} draggable={false} className="mx-[0.1em] inline-block h-[1.35em] w-auto align-[-0.3em]" />;
    if (token && TIMING[token])
      return (
        <span key={i} className={`mx-[0.15em] inline-block rounded-[0.25em] px-[0.4em] text-[0.82em] leading-[1.5] font-black ${TIMING[token].cls}`}>
          {TIMING[token].label}
        </span>
      );
    if (part.length > 2 && part.startsWith('*') && part.endsWith('*')) return <b key={i} className="font-black text-amber-300">{part.slice(1, -1)}</b>;
    return part;
  });
}

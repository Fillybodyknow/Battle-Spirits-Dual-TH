/**
 * แตะช่อง Reserve = กางแผง Core เม็ดใหญ่ (เจ้าของโปรเจกต์ 2026-12-21: Core ซ้อนกันในช่อง กดยากทั้งนิ้วและเมาส์)
 * จอสัมผัส = ทุกครั้ง · เมาส์ = เฉพาะตอน Core ซ้อนกัน (CoreHeap data-crowded)
 * แตะ/ลากทีละเม็ดได้เหมือนบนกระดาน · แตะนอกแผง = ปิด แล้วการแตะนั้นยังทำงานตามปกติ · ระหว่างลาก = แผงหลบ
 */
import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { t } from '../i18n';
import { portalRoot } from '../portal';
import { useGame } from '../store';
import { lastInputWasTouch } from '../touch';
import { Core } from './Core';

export function CorePicker({ cores, anchor, title = 'Reserve', onClose }: { cores: string[]; anchor: HTMLElement; /** ชื่อที่หัวแผง (การ์ดบนสนาม = ชื่อการ์ด) */ title?: string; onClose: () => void }) {
  const all = useGame((s) => s.state.cores);
  const dragging = useGame((s) => !!s.dragging);
  const picked = useGame((s) => cores.filter((c) => s.selectedCores.includes(c) || !!s.playCores?.marks[c]).length);
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const tap = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tap')) || 48;
  const cell = lastInputWasTouch() ? Math.round(Math.max(42, tap * 0.74)) : 38;
  const gap = Math.round(cell * 0.14);
  const cols = Math.max(4, Math.min(cores.length, Math.floor((window.innerWidth * 0.46) / (cell + gap)), Math.ceil(cores.length / 2)));
  const sorted = [...cores].sort((a, b) => Number(all[b]?.isSoul) - Number(all[a]?.isSoul));

  // วางบนครึ่งสนามคู่แข่ง: การ์ดของเรา (ปลายทางของ Core) กับช่อง Reserve ไม่ถูกบัง · ไม่ล้นจอ
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const mine = (anchor.closest('[data-mat]') ?? anchor).getBoundingClientRect();
    const other = document.querySelector('[data-mat].mat-top')?.getBoundingClientRect();
    const floor = other && other.bottom < mine.top + 8 ? other.bottom : mine.top;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const fit = (left: number, top: number) => ({ left: Math.max(8, Math.min(window.innerWidth - w - 8, left)), top: Math.max(8, Math.min(window.innerHeight - h - 8, top)) });
    const at = fit(mine.left, floor - 6 - h);
    // จอเล็ก: ทับแผงเล่นการ์ด/แผงอัญเชิญ (ปุ่มยืนยัน) = ไปอยู่ข้างช่อง Reserve แทน
    const panels = [...document.querySelectorAll('[data-tutorial="play-panel"], [data-summon-panel]')].map((x) => x.getBoundingClientRect());
    const hitAt = (p: { left: number; top: number }) => panels.some((r) => r.width > 0 && r.left < p.left + w && r.right > p.left && r.top < p.top + h && r.bottom > p.top);
    const slot = anchor.getBoundingClientRect();
    // การ์ดบนสนามอยู่กลางจอ: ข้างการ์ดอาจยังทับแผง (ปุ่มยืนยันโดนบัง) = ลองใต้การ์ด / ซ้าย / มุมล่างของสนามเรา
    const spots = [at, fit(slot.right + 8, slot.bottom - h), fit(slot.left - w - 8, slot.bottom - h), fit(slot.left, slot.bottom + 8), fit(mine.left, mine.bottom - h), fit(mine.right - w, mine.bottom - h)];
    setPos(spots.find((p) => !hitAt(p)) ?? spots[1]!);
  }, [anchor, cores.length, cell]);

  useLayoutEffect(() => {
    const down = (e: PointerEvent) => {
      const at = e.target as Node;
      if (!box.current?.contains(at) && !anchor.contains(at)) onClose();
    };
    document.addEventListener('pointerdown', down, true);
    return () => document.removeEventListener('pointerdown', down, true);
  }, [anchor, onClose]);

  return createPortal(
    <div
      ref={box}
      data-core-picker
      className="fixed z-[43] rounded-2xl border border-sky-300/60 bg-slate-950/92 p-3 shadow-[0_10px_40px_rgba(0,0,0,0.75)]"
      style={{ left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? 'visible' : 'hidden', opacity: dragging ? 0 : 1, pointerEvents: dragging ? 'none' : 'auto', '--core-pick': `${cell}px` } as React.CSSProperties}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="mb-2 flex items-center justify-between gap-3 text-slate-100" style={{ fontSize: Math.max(15, tap * 0.3) }}>
        <span className="max-w-[11em] truncate font-bold">
          {title} {picked > 0 ? t('· เลือก {n}/{all}', { n: picked, all: cores.length }) : cores.length}
        </span>
        <button type="button" onClick={onClose} className="rounded-lg bg-slate-700 px-4 font-bold" style={{ minHeight: tap * 0.8 }}>
          {t('ปิด')}
        </button>
      </div>
      <div className="grid justify-items-center" style={{ gridTemplateColumns: `repeat(${cols}, ${cell}px)`, gap }}>
        {sorted.map((id) => (
          <Core key={id} coreId={id} size="pick" board noFlip />
        ))}
      </div>
    </div>,
    portalRoot(),
  );
}

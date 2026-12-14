/**
 * หน้าต่างยืนยัน / แจ้งเตือนในแอป (แทน confirm() / alert() ของเบราว์เซอร์ · หน้าตาเข้ากับเกม · ใช้กับจอสัมผัสได้)
 *   const ok = await askConfirm('ยอมแพ้เกมนี้?', { confirm: 'ยอมแพ้', danger: true });
 *   await notice('ออกจากห้องออนไลน์ก่อนดวลกับบอท');
 * วาง <ConfirmHost /> ครั้งเดียวใน App (ลอยอยู่ใน portalRoot() เหนือทุกอย่าง)
 */
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { create } from 'zustand';
import { BTN } from './Modal';
import { portalRoot } from '../portal';
import { t } from '../i18n';

interface Ask {
  id: number;
  message: string;
  /** null = แจ้งเตือน (ปุ่มเดียว) */
  cancel: string | null;
  confirm: string;
  danger?: boolean;
  resolve: (ok: boolean) => void;
}

const useAsk = create<{ queue: Ask[] }>(() => ({ queue: [] }));
let seq = 0;

function push(a: Omit<Ask, 'id' | 'resolve'>): Promise<boolean> {
  return new Promise((resolve) => useAsk.setState((s) => ({ queue: [...s.queue, { ...a, id: ++seq, resolve }] })));
}

/** ถามยืนยัน: true = ยืนยัน · false = ยกเลิก (กด Esc / แตะพื้นหลัง = ยกเลิก) */
export function askConfirm(message: string, opts: { confirm?: string; cancel?: string; danger?: boolean } = {}): Promise<boolean> {
  return push({ message, confirm: opts.confirm ?? t('ยืนยัน'), cancel: opts.cancel ?? t('ยกเลิก'), ...(opts.danger ? { danger: true } : {}) });
}

/** แจ้งเตือน (ปุ่มตกลงปุ่มเดียว) */
export function notice(message: string): Promise<void> {
  return push({ message, confirm: t('ตกลง'), cancel: null }).then(() => undefined);
}

export function ConfirmHost() {
  const cur = useAsk((s) => s.queue[0]);
  const okRef = useRef<HTMLButtonElement>(null);
  const close = (ok: boolean) => {
    if (!cur) return;
    useAsk.setState((s) => ({ queue: s.queue.slice(1) }));
    cur.resolve(ok);
  };
  useEffect(() => {
    if (!cur) return;
    okRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close(cur.cancel === null);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        close(true);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur?.id]);
  if (!cur) return null;
  return createPortal(
    <div data-confirm-dialog className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/65 p-6" onClick={() => close(cur.cancel === null)}>
      <div role="dialog" aria-modal="true" className="hud-panel flex w-full max-w-md flex-col gap-5 rounded-xl p-5" onClick={(e) => e.stopPropagation()}>
        <div className="whitespace-pre-line text-base leading-relaxed text-slate-100">{cur.message}</div>
        <div className="flex justify-end gap-2">
          {cur.cancel !== null && (
            <button type="button" className={BTN.ghost} onClick={() => close(false)}>
              {cur.cancel}
            </button>
          )}
          <button
            ref={okRef}
            type="button"
            className={cur.danger ? 'rounded-lg bg-rose-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-rose-500' : BTN.primary}
            onClick={() => close(true)}
          >
            {cur.confirm}
          </button>
        </div>
      </div>
    </div>,
    portalRoot(),
  );
}

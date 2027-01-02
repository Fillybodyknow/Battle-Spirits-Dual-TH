import { useState } from 'react';
import { createPortal } from 'react-dom';
import { BETA } from '../beta';
import { lang, t } from '../i18n';
import { portalRoot } from '../portal';
import { BTN, Modal } from './Modal';

export const betaLastDay = (): string => (BETA ? BETA.lastDay[lang] : '');

/** ป้าย OPEN BETA (แตะ = เงื่อนไขของช่วงเบต้า) */
export function BetaBadge() {
  const [open, setOpen] = useState(false);
  if (!BETA) return null;
  return (
    <>
      <button type="button" data-beta onClick={() => setOpen(true)} className="rounded-full border border-amber-300/60 bg-slate-950/80 px-3 py-1.5 text-xs font-black whitespace-nowrap text-amber-200 hover:border-amber-200 hover:text-white">
        OPEN BETA
      </button>
      {open &&
        createPortal(
          <Modal front title="Open Beta" subtitle={t('ถึงวันที่ {d}', { d: betaLastDay() })} onClose={() => setOpen(false)}>
            <p className="text-sm leading-relaxed text-slate-200">{t('ช่วงนี้เปิดให้ทุกคนช่วยลองระบบใหม่ก่อนเปิดจริง ผลการเล่นจะถูกใช้ปรับสมดุลการ์ด ราคา และรางวัล')}</p>
            <div className="grid gap-3 text-sm sm:grid-cols-2">
              <div className="rounded-lg border border-rose-300/30 bg-rose-500/10 p-3">
                <div className="font-bold text-rose-200">{t('ล้างเมื่อจบเบต้า')}</div>
                <div className="mt-1 leading-relaxed text-slate-200">{t('Eternal Coin, Seal Ticket, Spirit Dust, การ์ดในคอลเลกชัน, จดหมาย และแรงก์')}</div>
              </div>
              <div className="rounded-lg border border-emerald-300/30 bg-emerald-500/10 p-3">
                <div className="font-bold text-emerald-200">{t('ยังอยู่เหมือนเดิม')}</div>
                <div className="mt-1 leading-relaxed text-slate-200">{t('บัญชี, ชื่อ, เพื่อน, เลเวล และเด็คที่จัดไว้')}</div>
              </div>
            </div>
            <p className="text-sm text-slate-300">{t('เจอปัญหาแจ้งได้จากปุ่มแจ้งปัญหาในเกม')}</p>
            <div className="flex justify-end">
              <button type="button" className={BTN.primary} onClick={() => setOpen(false)}>
                {t('เข้าใจแล้ว')}
              </button>
            </div>
          </Modal>,
          portalRoot(),
        )}
    </>
  );
}

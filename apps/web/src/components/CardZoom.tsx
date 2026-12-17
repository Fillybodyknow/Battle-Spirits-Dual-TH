import { useState } from 'react';
import { createPortal } from 'react-dom';
import { db, useGame } from '../store';
import { portalRoot } from '../portal';
import { setTouchInspected } from '../touch';
import { t } from '../i18n';
import { CardFace } from './CardFace';
import { CardInspector } from './CardInspector';

/**
 * ซูมการ์ดแบบ Master Duel (ข้อเสนอผู้เล่น · จอสัมผัส): กดค้างที่การ์ด = หน้าซูมเต็มจอ
 * ซ้าย = ภาพการ์ดใบใหญ่ (แตะ = ดูภาพเต็มใบ) · ขวา = แผงรายละเอียดเดิม (CardInspector) ขยายตัวหนังสือ
 * แตะพื้นหลัง / ✕ = ปิด · บนคอมยังใช้แผงลอยมุมซ้ายบนตามเดิม
 * ขนาดเป็น px ของหน้าเว็บ: บนมือถือหน้าเว็บกว้าง ~1280 px ย่อให้พอดีจอ (สคริปต์ viewport ใน index.html) → ตัวหนังสือต้องใหญ่กว่าปกติ
 */
export function CardZoom({ cardId }: { cardId: string }) {
  const card = useGame((s) => s.state.cards[cardId]);
  const [full, setFull] = useState(false);
  if (!card) return null;
  const def = db.get(card.cardNo);
  const close = () => setTouchInspected(null);
  return createPortal(
    <div
      data-card-zoom={cardId}
      className="fixed inset-0 z-[80] flex items-stretch gap-6 bg-slate-950/85 p-5 backdrop-blur-[2px]"
      style={{ animation: 'fx-fade-in 0.12s ease-out both' }}
      onClick={close}
    >
      {full ? (
        // ภาพการ์ดเต็มใบ: แตะที่ไหนก็ได้ = กลับหน้าซูม
        <div className="flex flex-1 items-center justify-center" onClick={(e) => (e.stopPropagation(), setFull(false))}>
          <div className="aspect-[63/88] h-full max-h-full">
            <CardFace def={def} />
          </div>
        </div>
      ) : (
        <>
          <button
            type="button"
            data-card-zoom-art
            className="relative aspect-[63/88] h-full shrink-0 self-center rounded-xl shadow-[0_10px_40px_rgba(0,0,0,0.8)]"
            onClick={(e) => (e.stopPropagation(), setFull(true))}
            title={t('ดูภาพการ์ดเต็มใบ')}
          >
            <CardFace def={def} />
          </button>
          <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl bg-slate-900 ring-2 ring-sky-400/40" onClick={(e) => e.stopPropagation()}>
            {/* ขยายแผงรายละเอียดเดิมทั้งแผง (ข้อความ ป้าย ไอคอนตามสัดส่วนเดียวกับบนคอม) */}
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto" style={{ zoom: 1.6 }}>
              <CardInspector zoom />
            </div>
          </div>
        </>
      )}
      <button
        type="button"
        onClick={(e) => (e.stopPropagation(), close())}
        className="absolute top-3 right-3 flex h-14 w-14 items-center justify-center rounded-full bg-slate-800 text-2xl text-slate-200 ring-2 ring-white/30"
        title={t('ปิดรายละเอียดการ์ด')}
      >
        ✕
      </button>
    </div>,
    portalRoot(),
  );
}

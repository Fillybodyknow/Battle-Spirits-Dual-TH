import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { IMG } from '../assets';
import { levelNeeds, minNeed, previewMoves, setCoresMoves, soulMoves, type CoreMove } from '../coreLevels';
import { t } from '../i18n';
import { cardName } from '../i18n/cards';
import { portalRoot } from '../portal';
import { db, useGame } from '../store';
import { useCardMenuStyle } from '../touch';
import { LevelTile } from './PlayDialog';

/**
 * เมนูปรับ Lv (จอสัมผัส · เมนสเต็ปของเรา): แตะการ์ดบนสนาม → เลือก Lv / เพิ่มลดคอร์ / โซลคอร์ โดยไม่ต้องลาก
 * แก้เป็นภาพร่างเดียวกับการลากคอร์ (แถบกลางมีปุ่มยืนยัน/ยกเลิก) · เมนูเปิดค้างให้ปรับต่อได้
 * extra = ทางไปเมนูเดิมของการ์ดใบนี้ (Flash / รวมร่าง)
 */
export function LevelMenu({ cardId, anchor, onClose, extra }: { cardId: string; anchor: React.RefObject<HTMLDivElement | null>; onClose: () => void; extra: { key: string; label: string; onClick: () => void }[] }) {
  const state = useGame((s) => s.state);
  const draft = useGame((s) => !!s.truth);
  const menuRef = useRef<HTMLDivElement>(null);
  const [rect, setRect] = useState<DOMRect | null>(() => anchor.current?.getBoundingClientRect() ?? null);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const r = anchor.current?.getBoundingClientRect();
      if (r) setRect((p) => (p && Math.abs(p.left - r.left) < 0.5 && Math.abs(p.top - r.top) < 0.5 && Math.abs(p.width - r.width) < 0.5 ? p : r));
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [anchor]);
  // แตะที่อื่น (นอกเมนูและนอกการ์ด) = ปิด (การแตะนั้นทำงานต่อ)
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const el = e.target as Node;
      if (menuRef.current?.contains(el) || anchor.current?.contains(el)) return;
      onClose();
    };
    document.addEventListener('pointerdown', down, true);
    return () => document.removeEventListener('pointerdown', down, true);
  }, [anchor, onClose]);
  const menuStyle = useCardMenuStyle(menuRef, rect, 268, !!rect && rect.top + rect.height / 2 < window.innerHeight / 2);
  const card = state.cards[cardId];
  if (!rect || !card) return null;

  const have = card.cores.length;
  const needs = levelNeeds(state, db, cardId);
  const min = minNeed(state, db, cardId);
  const now = needs.filter((l) => have >= l.need).at(-1)?.level;
  const run = (moves: CoreMove[] | null) => moves && useGame.getState().draftCores(moves);
  const less = setCoresMoves(state, db, cardId, have - 1);
  const more = setCoresMoves(state, db, cardId, have + 1);
  const soul = soulMoves(state, db, cardId);
  const step = 'flex h-11 w-14 items-center justify-center rounded-lg border border-sky-300/60 bg-sky-500/20 text-2xl leading-none font-black text-sky-100 disabled:opacity-30';
  return createPortal(
    <div
      ref={menuRef}
      data-level-menu={cardId}
      data-touch-menu
      className="fixed z-[65] flex flex-col gap-1.5 rounded-xl border border-sky-300/70 bg-slate-900/95 p-2 shadow-[0_10px_30px_rgba(0,0,0,0.7)]"
      style={{ ...menuStyle, animation: 'fx-fade-in 0.15s ease-out both' }}
      onClick={(e) => e.stopPropagation()}
    >
      <span className="truncate px-1 text-xs font-bold text-sky-200">{cardName(db.get(card.cardNo))}</span>
      <div className="flex gap-1.5">
        {needs.map(({ level, need }) => {
          const on = level === now;
          // แตะ Lv เดิม = เหลือคอร์พอดี Lv นั้น (คืนส่วนเกิน)
          const moves = setCoresMoves(state, db, cardId, need);
          return <LevelTile key={level} level={level} need={need} bp={moves || on ? previewMoves(state, db, cardId, on ? [] : moves!).bp : undefined} on={on} disabled={!moves} onClick={() => run(moves)} />;
        })}
      </div>
      <div className="flex items-center justify-between gap-1.5">
        <button type="button" data-core-step="-1" aria-label={t('ลดคอร์ 1 เม็ด')} disabled={!less || have <= min} className={step} onClick={() => run(less)}>
          −
        </button>
        <span className="min-w-0 flex-1 text-center text-sm leading-tight font-bold text-white">{t('คอร์ {n} เม็ด', { n: have })}</span>
        <button type="button" data-core-step="1" aria-label={t('เพิ่มคอร์ 1 เม็ด')} disabled={!more} className={step} onClick={() => run(more)}>
          +
        </button>
        <button
          type="button"
          data-core-soul
          aria-label={soul.on ? t('เอาโซลคอร์ออก') : t('วางโซลคอร์')}
          disabled={!soul.moves}
          className={`flex h-11 w-16 flex-col items-center justify-center rounded-lg border text-[10px] leading-tight font-bold disabled:opacity-30 ${soul.on ? 'border-rose-300 bg-rose-500/40 text-white' : 'border-rose-300/50 bg-slate-800 text-rose-100'}`}
          onClick={() => run(soul.moves)}
        >
          <img src={IMG.soulCore} alt="" className="h-5 w-5" />
          {t('โซลคอร์')}
        </button>
      </div>
      {/* ปุ่มยืนยันแสดงตลอด: โผล่ทีหลัง = เมนูขยับ แตะ + ซ้ำแล้วโดนยืนยัน */}
      <div className="flex gap-1.5">
        {extra.map((x) => (
          <button key={x.key} type="button" data-level-extra={x.key} className="min-w-0 flex-1 rounded-lg bg-slate-700 px-2 py-1.5 text-sm font-bold text-white" onClick={x.onClick}>
            {x.label}
          </button>
        ))}
        <button
          type="button"
          data-level-confirm
          disabled={!draft}
          className="min-w-0 flex-1 rounded-lg bg-gradient-to-b from-amber-300 to-amber-500 px-2 py-2 text-sm font-black text-slate-900 disabled:opacity-30"
          onClick={() => {
            onClose();
            useGame.getState().confirmCores();
          }}
        >
          {t('ยืนยัน')}
        </button>
      </div>
    </div>,
    portalRoot(),
  );
}

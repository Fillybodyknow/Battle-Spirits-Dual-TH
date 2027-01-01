/**
 * อ่านการ์ดในมือของอีกฝ่ายที่ถูกเอฟเฟกต์เปิดให้ดู (ผู้เล่นขอ 2026-12-20: "จังหวะตอนเปิดมืออีกฝ่ายดูไม่ทัน อยากให้อ่านได้ด้วย")
 * ฉากพัดการ์ด (RevealFx) สั้นเกินจะอ่าน → หลังฉากจบ แผงนี้กางค้างไว้ที่ขอบบน (ตรงมือคู่แข่งที่คว่ำอยู่ = ไม่บังสนามที่ต้องกด)
 * ชี้/แตะการ์ด = ดูรายละเอียดในแผงรายละเอียดการ์ด · ย่อเป็นป้ายเล็กได้ · หายเองเมื่อจบเทิร์น
 * ไม่บังการเล่น (ไม่อยู่ใน isFxBlocking) · อ่านจาก store.handPeek (handPeekOf ใน store)
 */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { db, handPeekLive, hiddenFrom, isFxBlocking, useGame } from '../store';
import { portalRoot } from '../portal';
import { playerLabel } from '../format';
import { setTouchInspected, useLastInputTouch } from '../touch';
import { cardName } from '../i18n/cards';
import { CardFace } from './CardFace';
import { Icon } from './Icon';
import { t } from '../i18n';

export function HandPeek() {
  const peek = useGame((s) => s.handPeek);
  const state = useGame((s) => s.state);
  const busy = useGame((s) => isFxBlocking(s.fx));
  const touch = useLastInputTouch();
  const [open, setOpen] = useState(true);
  // แผงใหม่ = กางให้เห็นทันทีหลังฉากพัดการ์ดจบ
  useEffect(() => setOpen(true), [peek?.logAt, peek?.turn]);
  if (!peek || !handPeekLive(peek, state)) return null;
  // มองเห็นมือนั้นอยู่แล้ว (มือตัวเอง / เปิดไพ่ใน Replay) = ไม่ต้องมีแผง
  if (!hiddenFrom(useGame.getState(), peek.owner)) return null;
  // ระหว่างฉาก / กำลังเลือกจากพัดการ์ดที่เปิด (RevealFan) = หลบ ไม่ซ้อนกัน
  if (busy || (state.choice?.kind === 'card' && state.choice.revealed)) return null;
  const owner = state.players[peek.owner];
  const inHand = (id: string) => owner.hand.includes(id) || !!owner.partner?.hand.includes(id);
  const title = t('การ์ดในมือของ{player}ที่ถูกเปิด', { player: playerLabel(peek.owner) });

  if (!open) {
    return createPortal(
      <button
        type="button"
        data-hand-peek="closed"
        onClick={() => setOpen(true)}
        className="fixed top-1.5 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-amber-300/60 bg-slate-950/90 px-3 py-1 text-xs font-bold text-amber-100 shadow-lg hover:bg-slate-900"
        title={t('แตะเพื่อดูการ์ดในมือที่ถูกเปิดอีกครั้ง')}
      >
        <Icon name="eye" />
        {title} ×{peek.cardIds.length}
      </button>,
      portalRoot(),
    );
  }

  return createPortal(
    <div data-hand-peek="open" className="fixed top-1.5 left-1/2 z-40 flex max-w-[96%] -translate-x-1/2 flex-col items-center gap-1 rounded-xl border border-amber-300/60 bg-slate-950/90 px-2.5 pt-1 pb-2 shadow-2xl">
      <div className="flex w-full items-center gap-2 text-xs font-bold text-amber-100">
        <Icon name="eye" />
        <span className="truncate">{title}</span>
        <span className="font-normal text-slate-400">{touch ? t('กดค้างที่การ์ดเพื่ออ่าน') : t('ชี้ที่การ์ดเพื่ออ่าน')}</span>
        <button type="button" data-hand-peek-close onClick={() => setOpen(false)} className="ml-auto flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-800 text-slate-200 hover:bg-slate-700" title={t('ย่อ')}>
          <Icon name="close" />
        </button>
      </div>
      <div className="flex max-w-full gap-1.5 overflow-x-auto">
        {peek.cardIds.map((id) => {
          const card = state.cards[id];
          if (!card) return null;
          const def = db.get(card.cardNo);
          const gone = !inHand(id);
          return (
            <button
              key={id}
              type="button"
              data-reveal-card={id}
              title={gone ? t('{name} (ไม่อยู่ในมือแล้ว)', { name: cardName(def) }) : cardName(def)}
              className={`relative h-[104px] w-[74px] shrink-0 rounded-md transition hover:-translate-y-0.5 hover:ring-2 hover:ring-amber-300 ${gone ? 'opacity-40' : ''}`}
              data-hover={id} onMouseEnter={() => useGame.getState().hover(id)}
              onMouseLeave={() => useGame.getState().hover(null)}
              onClick={() => {
                useGame.getState().pin(id);
                if (touch) setTouchInspected(id);
              }}
            >
              <CardFace def={def} size="sm" foil={card.foil} />
            </button>
          );
        })}
      </div>
    </div>,
    portalRoot(),
  );
}

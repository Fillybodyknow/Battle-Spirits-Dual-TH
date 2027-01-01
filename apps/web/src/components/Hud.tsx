import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { TextEffect } from '@bs/cards';
import { attackLifeDamage, opponentOf, type PlayerId } from '@bs/engine';
import { playerLabel } from '../format';
import { actingPlayer, chainEntries, db, isFxBlocking, partnerName, useGame, viewPlayer } from '../store';
import { CardFace } from './CardFace';
import { CardInspector } from './CardInspector';
import { GameLog } from './GameLog';
import { seatKey } from '../online/transport';
import { Icon } from './Icon';
import { DiamondAvatar, useSeatAvatar } from './SeatAvatar';
import { LevelChip, useSeatLevel } from './LevelBadge';
import { isCoarsePointer, setTouchInspected, useLastInputTouch, useTouchInspected } from '../touch';
import { usePrefs } from '../prefs';
import { useShownLife } from './useHeld';
import { SeatPing } from './NetStatus';
import { ClockBadge } from './MatchClock';
import { t } from '../i18n';
import { cardName, effectText } from '../i18n/cards';

/** ชื่อที่แสดงของผู้เล่น (ออนไลน์ = ชื่อที่ตั้ง, เครื่องเดียว = ผู้เล่น 1/2) */
function useSeatName(p: PlayerId): string {
  const online = useGame((s) => s.online);
  const myName = useGame((s) => s.playerName);
  const botSeat = useGame((s) => s.botSeat);
  const botName = useGame((s) => s.botName);
  const shown = useGame((s) => s.state.players[p].active ?? 0);
  // ดวลกับบอท: เรา = ชื่อที่ตั้ง · บอท = ชื่อคู่แข่งของด่าน
  if (!online && botSeat) return p === botSeat ? (botName ?? t('บอท')) : myName;
  if (!online) return playerLabel(p);
  const k = seatKey(p, shown);
  return online.names[k] ?? (p === online.me && shown === (online.seat ?? 0) ? myName : t('คู่แข่ง'));
}

/** ป้ายผู้เล่น: ฝั่งเรามุมซ้ายล่าง ฝั่งคู่แข่งมุมขวาบน (ชื่อ + Life + จำนวนการ์ดบนมือ) */
export function PlayerPlate({ player, corner }: { player: PlayerId; corner: 'bottom-left' | 'top-right' }) {
  // ลดตอนการ์ดชนจริง (ไม่ใช่ตอนเริ่มแอนิเมชันโจมตี)
  const life = useShownLife(player);
  // จำนวนการ์ดในมือ (ไม่นับการ์ดที่วางแสดงนอกมือ: อยู่ในโซนนอกมือบนสนาม)
  const hand = useGame((s) => s.state.players[player].hand.filter((id) => !(s.state.shownCards ?? []).includes(id)).length);
  const turn = useGame((s) => s.state.turnPlayer === player && !s.state.winner);
  const name = useSeatName(player);
  const avatar = useSeatAvatar(player);
  const level = useSeatLevel(player);
  const activeSeat = useGame((s) => s.state.players[player].active ?? 0);
  const bottom = corner === 'bottom-left';
  const accent = bottom ? '#38bdf8' : '#f43f5e';
  return (
    <div data-setup="plate" className={`pointer-events-none fixed z-[42] flex items-center gap-2 ${bottom ? 'bottom-4 left-5' : 'top-4 right-5 flex-row-reverse'}`}>
      <div className="relative">
        <DiamondAvatar cardNo={avatar} accent={accent} />
        {/* เลขที่นั่งเล็ก ๆ ที่มุมล่างของกรอบ */}
        <span
          className="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full border bg-slate-950 px-1.5 text-[10px] leading-4 font-black"
          style={{ color: accent, borderColor: accent }}
        >
          {player === 'p1' ? '1' : '2'}
        </span>
      </div>
      <div className={`flex min-w-52 flex-col ${bottom ? '' : 'items-end'}`}>
        <div
          className={`flex items-center gap-2 px-3 py-0.5 text-sm font-bold text-white ${bottom ? 'bg-gradient-to-r from-slate-950/95 to-slate-900/40' : 'flex-row-reverse bg-gradient-to-l from-slate-950/95 to-slate-900/40'}`}
          style={{ borderTop: `2px solid ${accent}` }}
        >
          {level !== null && <LevelChip level={level} className="text-xs" />}
          <span className="max-w-40 truncate">{name}</span>
          <SeatPing player={player} seat={activeSeat} />
          {turn && <span className="rounded bg-yellow-300 px-1 text-[10px] font-black text-slate-900">{t('เทิร์น')}</span>}
        </div>
        <div className={`flex items-baseline gap-2 px-3 ${bottom ? 'bg-gradient-to-r from-slate-950/95 to-transparent' : 'justify-end bg-gradient-to-l from-slate-950/95 to-transparent'}`}>
          <span className="text-xs font-black tracking-widest text-slate-400">LIFE</span>
          <span className="text-3xl leading-tight font-black text-white tabular-nums drop-shadow">{life}</span>
          <span className="text-xs text-slate-400">· {t('มือ {n}', { n: hand })}</span>
          <ClockBadge player={player} align={bottom ? 'left' : 'right'} />
        </div>
      </div>
    </div>
  );
}

/**
 * 2VS2 (กติกา 15): ป้ายโปรไฟล์ย่อของคนที่สองของทีม (รูป ชื่อ LIFE มือ พร้อม) วางมุมที่ยังว่าง ไม่รกจอ
 * เพื่อนร่วมทีม = มุมขวาล่าง (เหนือปุ่มมุมจอ) + ปุ่มซ่อน/แสดงมือเพื่อน · คู่แข่งคนที่ 2 = มุมซ้ายบน (ข้างปุ่มเมนู)
 */
export function TeamMiniPlate({ player, corner }: { player: PlayerId; corner: 'bottom-right' | 'top-left' }) {
  const z = useGame((s) => s.state.players[player].partner);
  const otherSeat = useGame((s) => ((s.state.players[player].active ?? 0) ? 0 : 1));
  const ready = useGame((s) => s.state.turnPlayer === player && (s.state.seatsReady ?? []).includes(otherSeat));
  const acting = useGame((s) => !!s.state.players[player].partner && actingPlayer(s.state) === player);
  const hiddenHand = useGame((s) => s.partnerHandHidden);
  const setHidden = useGame((s) => s.setPartnerHandHidden);
  const online = useGame((s) => s.online);
  useGame((s) => s.teamNames);
  const mine = player === viewPlayer(useGame.getState());
  if (!z) return null;
  const bottom = corner === 'bottom-right';
  const accent = mine ? '#a78bfa' : '#fb923c';
  const avatar = online?.avatars[seatKey(player, otherSeat)] ?? (mine ? undefined : undefined);
  return (
    <div className={`fixed z-[42] flex items-center gap-2 ${bottom ? 'right-5 bottom-[78px] flex-row-reverse' : 'top-3 left-[170px]'}`}>
      <div className="relative">
        {avatar ? <DiamondAvatar cardNo={avatar} accent={accent} className="h-9 w-9" /> : <div className="h-9 w-9 rotate-45 border-2 bg-slate-900" style={{ borderColor: accent }} />}
        <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full border bg-slate-950 px-1 text-[9px] leading-3 font-black" style={{ color: accent, borderColor: accent }}>
          {player === 'p1' ? '1' : '2'}-{otherSeat + 1}
        </span>
      </div>
      <div className={`flex flex-col rounded-md bg-slate-950/85 px-2 py-0.5 ${bottom ? 'items-end' : ''}`} style={{ borderTop: `2px solid ${accent}` }}>
        <span className={`flex items-center gap-1.5 ${bottom ? 'flex-row-reverse' : ''}`}>
          <span className="max-w-36 truncate text-xs font-bold text-white">{partnerName(player, mine)}</span>
          <SeatPing player={player} seat={otherSeat} />
          {ready && <span className="rounded bg-emerald-400 px-1 text-[9px] font-black text-slate-900">{t('พร้อม')}</span>}
          {acting && !ready && <span className="rounded bg-yellow-300 px-1 text-[9px] font-black text-slate-900">{t('เทิร์น')}</span>}
        </span>
        <span className={`flex items-baseline gap-2 ${bottom ? 'flex-row-reverse' : ''}`}>
          <span className="text-[10px] font-black tracking-widest text-slate-400">LIFE</span>
          <span className="text-lg leading-tight font-black text-white tabular-nums">{z.life.length}</span>
          <span className="text-[10px] text-slate-400">{t('มือ {n}', { n: z.hand.length })}</span>
          {mine && (
            <button
              type="button"
              className="rounded border border-violet-300/60 px-1.5 text-[10px] leading-4 font-bold text-violet-100 hover:bg-violet-500/30"
              onClick={() => setHidden(!hiddenHand)}
              title={hiddenHand ? t('แสดงมือของเพื่อนร่วมทีม (มือเราแบ่งครึ่งจอ)') : t('ซ่อนมือของเพื่อนร่วมทีม (มือเรากางเต็มจอ)')}
            >
              {hiddenHand ? t('แสดงมือเพื่อน') : t('ซ่อนมือเพื่อน')}
            </button>
          )}
        </span>
      </div>
    </div>
  );
}

/**
 * ตัวเลือกบนคอม (ตั้งค่า → แผงรายละเอียดการ์ด): แผงแนวนอนบนครึ่งสนามฝั่งตรงข้ามกับการ์ดที่ดู (เจ้าของโปรเจกต์ 2026-12-21: แผงแนวตั้งเดิมบังช่องซ้าย)
 * ไม่บังการ์ดที่ชี้ · ชี้ = ผ่านเมาส์ได้ (ไม่รับคลิก) · ปักไว้ = คลิกที่อื่นที่ไม่ใช่การ์ดเพื่อปิด · ระหว่างต่อสู้/เลือกเป้า/เล่นการ์ด ไม่ค้างใบที่ปัก (บังเป้า)
 */
function WideInspector({ enabled }: { enabled: boolean }) {
  const hovered = useGame((s) => s.hovered);
  const pinned = useGame((s) => (s.state.battle || s.state.choice || s.play || s.selectedHandCard || s.adventPick ? null : s.pinned));
  const pin = useGame((s) => s.pin);
  const coreBusy = useCoreBusy();
  const shown = enabled && coreBusy !== 'hide' ? (hovered ?? (coreBusy === 'place' ? null : pinned)) : null;
  const box = useRef<HTMLDivElement>(null);
  const [extra, setExtra] = useState(0);
  // กวาดเมาส์ผ่านการ์ดเร็ว ๆ = ไม่กะพริบ (รอนิดเดียวก่อนขึ้นครั้งแรก · เปลี่ยนใบระหว่างเปิดอยู่ = ทันที)
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setOpen(!!shown), shown ? 130 : 60);
    return () => clearTimeout(t);
  }, [shown]);
  const sticky = !!pinned && !hovered;
  useEffect(() => {
    if (!sticky) return;
    const down = (e: PointerEvent) => {
      const at = e.target as Element;
      if (!box.current?.contains(at) && !at.closest?.(KEEPS_PIN)) pin(null);
    };
    document.addEventListener('pointerdown', down, true);
    return () => document.removeEventListener('pointerdown', down, true);
  }, [sticky, pin]);
  const [pos, setPos] = useState<{ left: number; top: number; width: number; height: number; /** อยู่ครึ่งบน = ขยายขึ้น */ up: boolean } | null>(null);
  useLayoutEffect(() => {
    setExtra(0);
    if (!open || !shown) return;
    const bottomSide = viewPlayer(useGame.getState());
    const own = document.querySelector(`[data-mat="${bottomSide}"]`);
    const opp = [...document.querySelectorAll('[data-mat]')].find((m) => m !== own);
    const card = [...document.querySelectorAll(`[data-field-card="${shown}"],[data-hand-card="${shown}"],[data-reveal-card="${shown}"],[data-brave-card="${shown}"]`)].find((x) => x.getBoundingClientRect().width > 0)?.getBoundingClientRect();
    if (!own || !opp) return;
    const o = own.getBoundingClientRect();
    const p = opp.getBoundingClientRect();
    const onOwnHalf = card ? card.top + card.height / 2 > (o.top + p.bottom) / 2 : useGame.getState().state.cards[shown]?.owner === bottomSide;
    const half = onOwnHalf ? { top: Math.max(8, p.top), bottom: p.bottom } : { top: o.top, bottom: Math.min(o.bottom, window.innerHeight - 8) };
    const well = ((onOwnHalf ? opp : own).querySelector('.field-well') ?? own).getBoundingClientRect();
    const width = Math.min(1040, Math.max(760, well.width - 24), window.innerWidth - 32);
    const height = Math.min(300, Math.max(236, half.bottom - half.top - 4));
    setPos({ left: Math.max(16, well.left + well.width / 2 - width / 2), top: Math.max(8, onOwnHalf ? half.bottom - height : half.top), width, height, up: onOwnHalf });
  }, [open, shown]);
  // ข้อความยาว: แผงสูงขึ้นเท่าที่จอให้ (ทับขอบบน/มือ แต่ไม่ทับแถบกลาง) · ยังไม่พอ = หมุนล้อเมาส์เลื่อนอ่านได้โดยไม่ต้องปัก
  useLayoutEffect(() => {
    const e = box.current?.querySelector('[data-inspector-effects]');
    setExtra(e ? Math.max(0, e.scrollHeight - e.clientHeight) : 0);
    // วัดที่ความสูงตั้งต้นเสมอ (key ของกล่อง = การ์ด)
  }, [open, shown, pos]);
  useEffect(() => {
    if (!open || sticky) return;
    const wheel = (e: WheelEvent) => box.current?.querySelector('[data-inspector-effects]')?.scrollBy({ top: e.deltaY });
    window.addEventListener('wheel', wheel, { passive: true });
    return () => window.removeEventListener('wheel', wheel);
  }, [open, sticky]);
  if (!open || !shown || !pos) return null;
  const grow = Math.min(extra, pos.up ? pos.top - 8 : Math.max(0, window.innerHeight - 8 - pos.top - pos.height));
  return (
    <div
      ref={box}
      data-wide-inspector
      className={`fixed z-[60] flex flex-col rounded-xl shadow-[0_10px_40px_rgba(0,0,0,0.7)] ${sticky ? 'pointer-events-auto' : 'pointer-events-none'}`}
      // ภาพการ์ดสูงพอดีแผง (จอเตี้ย = เล็กลง ไม่ถูกตัด)
      style={{ left: pos.left, width: pos.width, top: pos.up ? pos.top - grow : pos.top, height: pos.height + grow, animation: 'fx-fade-in 0.12s ease-out both', '--pic-w': `${Math.round(Math.min(168, (pos.height - 64) * 0.714))}px` } as React.CSSProperties}
    >
      <CardInspector wide />
      {sticky && (
        <button
          type="button"
          onClick={() => useGame.setState({ pinned: null, hovered: null })}
          className="pointer-events-auto absolute -top-2 -right-2 flex h-7 w-7 items-center justify-center rounded-full bg-slate-800 text-sm text-slate-200 ring-1 ring-white/30 hover:bg-rose-600"
          title={t('ปิดรายละเอียดการ์ด')}
        >
          ✕
        </button>
      )}
    </div>
  );
}

/**
 * จังหวะที่ต้องคลิกคอร์ = แผงรายละเอียดต้องไม่บังคอร์ แต่ยังเปิดอ่านการ์ดได้ (เจ้าของโปรเจกต์ 2026-12-27: คำถามจ่ายคอสต์แล้วอ่านการ์ดไม่ได้)
 *  hide = กำลังลาก/ถือคอร์ (ซ่อนทั้งหมด) · place = วางคอร์/แบ่งคอร์/เล่นการ์ด (ชี้/กดค้างอ่านได้ · ใบที่ปักไม่แสดง: คลิกการ์ดคือการเลือกเป้า)
 *  pay = คำถามจ่ายคอสต์ (อ่านได้ทุกแบบ) · แผงแนวตั้งย้ายไปขวา ไม่บัง Reserve
 */
const useCoreBusy = (): 'hide' | 'place' | 'pay' | null =>
  useGame((s) => {
    if (s.dragging) return 'hide';
    const k = s.state.choice?.kind;
    // selectedCores ระหว่างคำถามจ่ายคอสต์ = คอร์ที่เลือกจ่าย (เกมเลือกให้เองด้วย) ไม่ใช่การถือคอร์ไปย้าย
    if (k === 'payCost') return 'pay';
    if (s.playCores || s.multi || k === 'placeCores' || k === 'distribute') return 'place';
    return s.selectedCores.length > 0 ? 'hide' : null;
  });

/** แผงรายละเอียดการ์ด: แนวตั้งมุมซ้ายบน (ค่าเริ่มต้น) · ตั้งค่า "แนวนอน" บนคอม = WideInspector */
export function FloatingInspector({ enabled }: { enabled: boolean }) {
  const wide = usePrefs((p) => p.wideInspector);
  return wide && !isCoarsePointer() ? <WideInspector enabled={enabled} /> : <SideInspector enabled={enabled} />;
}

/**
 * กดนอกแผงรายละเอียดที่ปักไว้ = ปิดเสมอ แล้วการกดนั้นยังทำงานตามปกติ (เจ้าของโปรเจกต์ 2026-12-27) ยกเว้น
 *  การ์ด (data-hover): คลิกการ์ดใบอื่น = ปักใบนั้นแทน / ใบเดิม = เลิกปักเอง (togglePinned · ปิดก่อนตรงนี้ = คลิกจะปักกลับ)
 *  หน้าขยายการ์ด (CardSheet): เปิดจากแผงนี้ ปิดแล้วต้องกลับมาที่แผง
 */
const KEEPS_PIN = '[data-hover],[data-card-sheet]';

/** แผงรายละเอียดการ์ดลอยมุมซ้ายบน: กดค้าง/ชี้การ์ด = แสดง, คลิกการ์ด = ปักไว้ (✕ / กดที่ไหนก็ได้นอกแผง = ปิด) */
function SideInspector({ enabled }: { enabled: boolean }) {
  const hovered = useGame((s) => s.hovered);
  const pinned = useGame((s) => s.pinned);
  const pin = useGame((s) => s.pin);
  // ใช้นิ้ว: เปิดเฉพาะการ์ดที่กดค้าง (การแตะทั่วไปไม่เปิดแผงค้างไว้บังกระดาน)
  const touch = useLastInputTouch();
  const touchInspected = useTouchInspected();
  const coreBusy = useCoreBusy();
  const shown = touch ? touchInspected : (hovered ?? (coreBusy === 'place' ? null : pinned));
  // จอสัมผัส = มาตรฐานเดียวกับคอม (เจ้าของโปรเจกต์กำหนด 86.10.4): กดค้าง = แผงรายละเอียดลอยมุมซ้ายบน (เห็นสนามไปด้วย) · แตะภาพการ์ดในแผง = หน้าขยายเต็มจอ (CardSheet)
  const show = enabled && !!shown && coreBusy !== 'hide';
  // ลากการ์ด (จากมือ / เบรฟ / เบิร์ส) ไปชนแผง = แผงหลบไปอีกฝั่ง ไม่บังสนาม (เจ้าของโปรเจกต์ 2026-12-24) · จบการลาก = กลับที่เดิม
  const dragId = useGame((s) => s.handDrag ?? s.braveDrag ?? s.burstDrag);
  // แผง Trash ของคู่แข่งกางจากขอบซ้าย (TrashDialog) = แผงนี้ไปขวา ไม่ทับกัน
  const trashLeft = useGame((s) => !!s.trashView && s.trashView !== viewPlayer(s));
  const panelRef = useRef<HTMLDivElement>(null);
  const [dodge, setDodge] = useState(false);
  useEffect(() => {
    setDodge(false);
    if (!dragId) return;
    let flipAt = 0;
    const onOver = (e: DragEvent) => {
      // dragover ยิงถี่กว่าการวาดใหม่: เว้นช่วงหลังย้าย ไม่งั้นอ่านตำแหน่งแผงเดิมแล้วสลับกลับทันที
      if ((e.clientX === 0 && e.clientY === 0) || performance.now() - flipAt < 300) return;
      const r = panelRef.current?.getBoundingClientRect();
      if (!r) return;
      // กรอบการ์ดที่ลอยตามเมาส์ (DragGhost: กว้าง 136 สูง 190 · จุดจับอยู่ 35% จากบน)
      const gl = e.clientX - 68;
      const gr = e.clientX + 68;
      const gt = e.clientY - 66;
      const gb = e.clientY + 124;
      if (gl < r.right && gr > r.left && gt < r.bottom && gb > r.top) {
        flipAt = performance.now();
        setDodge((d) => !d);
      }
    };
    document.addEventListener('dragover', onOver);
    return () => document.removeEventListener('dragover', onOver);
  }, [dragId]);
  const sticky = touch || (!!pinned && !hovered);
  // ปักไว้ / เปิดด้วยการกดค้าง: กดที่ไหนก็ได้นอกแผง = ปิด (ดู KEEPS_PIN) · จอสัมผัส: แตะการ์ดก็ปิด (กดค้างใบอื่น = เปิดใบนั้น)
  const closeOutside = show && sticky;
  useEffect(() => {
    if (!closeOutside) return;
    const onDown = (e: PointerEvent) => {
      const el = e.target as Element | null;
      if (!el || panelRef.current?.contains(el)) return;
      if (el.closest(touch ? '[data-card-sheet]' : KEEPS_PIN)) return;
      if (touch) setTouchInspected(null);
      else pin(null);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [closeOutside, touch, pin]);
  if (!show) return null;
  // การ์ดในพัด (RevealFan) ที่กำลังดูอยู่ใต้ตำแหน่งแผง (ซ้ายบน) = ย้ายแผงไปมุมขวาบน ไม่บังการ์ด (เจ้าของโปรเจกต์ 2026-12-19)
  const fanRect = document.querySelector(`[data-reveal-card="${shown}"]`)?.getBoundingClientRect();
  // ระหว่างวาง/จ่ายคอร์: ไปขวา (Reserve อยู่ซ้าย) เว้นแต่การ์ดที่ดูอยู่ใต้แผงขวาเอง
  const cardRect = coreBusy ? [...document.querySelectorAll(`[data-hover="${shown}"]`)].map((e) => e.getBoundingClientRect()).find((r) => r.width > 0) : undefined;
  const coreRight = !!coreBusy && !(cardRect && cardRect.right > window.innerWidth - 336);
  const onRight = ((!!fanRect && fanRect.left < 360) || trashLeft || coreRight) !== dodge;
  return (
    <div
      ref={panelRef}
      // อยู่เหนือภาพเอฟเฟกต์ระหว่างเกม: ผู้เล่นเปิดดูเอง ต้องอ่านได้เสมอ
      // ขนาดเป็น rem: ผู้เล่นที่ตั้งตัวอักษรเบราว์เซอร์ใหญ่ขึ้น แผงขยายตามเนื้อหา (เดิม 320px ตายตัว = เนื้อหาล้นกรอบ)
      className={`fixed top-14 ${onRight ? 'right-2' : 'left-2'} z-[60] flex h-[min(37.5rem,calc(var(--app-h,100vh)-150px))] w-[20rem] max-w-[calc(var(--app-w,100vw)-1rem)] flex-col rounded-xl shadow-[0_10px_40px_rgba(0,0,0,0.7)] ${sticky ? 'pointer-events-auto' : 'pointer-events-none'}`}
      style={{ animation: 'fx-fade-in 0.12s ease-out both' }}
    >
      <CardInspector />
      {(touch || pinned) && (
        <button
          type="button"
          onClick={() => (touch ? setTouchInspected(null) : useGame.setState({ pinned: null, hovered: null }))}
          className="pointer-events-auto absolute -top-2 -right-2 flex h-7 w-7 items-center justify-center rounded-full bg-slate-800 text-sm text-slate-200 ring-1 ring-white/30 hover:bg-rose-600"
          title={t('ปิดรายละเอียดการ์ด')}
        >
          ✕
        </button>
      )}
    </div>
  );
}

const CORNER_BTN =
  'relative flex h-[var(--corner,3rem)] w-[var(--corner,3rem)] items-center justify-center rounded-full border-2 bg-gradient-to-b from-slate-700 to-slate-950 text-[length:calc(var(--corner,3rem)*0.375)] font-black shadow-[0_0_12px_rgba(56,189,248,0.35)] transition hover:scale-105';

/** ขนาดเดียวกับปุ่มมุมซ้ายบน (ICON_BTN ใน App.tsx) */
const INLINE_BTN =
  'relative flex h-[var(--icon,2.5rem)] w-[var(--icon,2.5rem)] items-center justify-center rounded-full border bg-gradient-to-b from-slate-700 to-slate-900 text-[length:calc(var(--icon,2.5rem)*0.45)] shadow-[0_0_12px_rgba(56,189,248,0.25)] transition hover:scale-105';

/** ปุ่มมุมขวาล่าง: Auto Pass / รายละเอียดการ์ด / Chain / Log */
export function CornerButtons({ inspector, setInspector, inline }: { inspector: boolean; setInspector: (v: boolean) => void; /** มือมุมขวาล่าง: อยู่ในแถวปุ่มมุมซ้ายบน (ไม่มี AUTO: อยู่ข้างปุ่ม PASS) */ inline?: boolean }) {
  const online = useGame((s) => s.online);
  const autoPass = useGame((s) => s.autoPass);
  const toggleAutoPass = useGame((s) => s.toggleAutoPass);
  const state = useGame((s) => s.state);
  const [panel, setPanel] = useState<'log' | 'chain' | null>(null);
  const chain = state.battle ? chainEntries(state) : [];
  const auto = !!online || autoPass;
  const on = (v: boolean) => (v ? 'border-sky-300 text-sky-100' : 'border-slate-600 text-slate-500');

  return (
    <>
      <div className={inline ? 'flex items-center gap-1.5' : 'fixed right-3 bottom-3 z-[44] flex items-end gap-2'}>
        {!inline && (
          <button
            type="button"
            disabled={!!online}
            onClick={toggleAutoPass}
            className={`${CORNER_BTN} ${on(auto)} !text-[length:calc(var(--corner,3rem)*0.23)] disabled:cursor-default`}
            title={online ? t('Auto Pass (ออนไลน์เปิดตลอด)') : t('Auto Pass: Pass/ไม่ป้องกันให้เองเมื่อไม่มีอะไรใช้ได้')}
          >
            AUTO
          </button>
        )}
        <button type="button" onClick={() => setInspector(!inspector)} className={`${inline ? INLINE_BTN : CORNER_BTN} ${on(inspector)}`} title={t('แสดงรายละเอียดการ์ดเมื่อชี้')}>
          <Icon name="info" />
        </button>
        <button type="button" onClick={() => setPanel(panel === 'chain' ? null : 'chain')} className={`${inline ? INLINE_BTN : CORNER_BTN} ${on(panel === 'chain' || chain.length > 0)}`} title={t('Chain ปัจจุบัน')}>
          <Icon name="chain" />
          {chain.length > 0 && (
            <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded-full bg-amber-400 px-1.5 text-xs font-black text-slate-900 shadow">{chain.length}</span>
          )}
        </button>
        <button type="button" onClick={() => setPanel(panel === 'log' ? null : 'log')} className={`${inline ? INLINE_BTN : CORNER_BTN} ${on(panel === 'log')}`} title="Log">
          <Icon name="log" />
        </button>
      </div>

      {panel && (
        <aside
          className="fixed top-16 right-3 bottom-20 z-[44] flex w-[400px] max-w-[calc(var(--app-w,100vw)-1.5rem)] flex-col overflow-hidden rounded-xl border border-sky-400/30 bg-slate-950/95 shadow-[0_10px_40px_rgba(0,0,0,0.7)] backdrop-blur"
          style={{ animation: 'lobby-in-right 0.25s ease-out both' }}
        >
          <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2">
            <span className="text-sm font-black tracking-widest text-sky-200">{panel === 'log' ? 'LOG' : 'CHAIN'}</span>
            <button type="button" data-touch-close onClick={() => setPanel(null)} className="text-slate-400 hover:text-white">
              ✕
            </button>
          </div>
          {panel === 'log' ? <GameLog /> : <ChainList />}
        </aside>
      )}
    </>
  );
}

/** รายการ Chain ปัจจุบัน (ลิงก์ล่าสุดอยู่บน) */
function ChainList() {
  const state = useGame((s) => s.state);
  const hover = useGame((s) => s.hover);
  const entries = state.battle ? chainEntries(state) : [];
  if (entries.length === 0) return <p className="p-4 text-sm text-slate-500">{t('ยังไม่มี Chain ในการต่อสู้นี้')}</p>;
  return (
    <ol className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3">
      {entries
        .map((e, i) => ({ e, i }))
        .reverse()
        .map(({ e, i }) => {
          const card = state.cards[e.cardId];
          if (!card) return null;
          const def = db.get(card.cardNo);
          const text = e.source === null ? '' : effectText(def, e.source, (def.effects as TextEffect[])[e.source]?.text ?? '');
          return (
            <li key={i} className="flex gap-2 rounded-lg bg-black/40 p-2 ring-1 ring-white/10" data-hover={e.cardId} onMouseEnter={() => hover(e.cardId)} onMouseLeave={() => hover(null)}>
              <div className="relative h-20 w-14 shrink-0">
                <CardFace def={def} size="xs" foil={card.foil} />
                <span className="absolute -top-1.5 -left-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-400 px-1 text-xs font-black text-slate-900">{i + 1}</span>
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-white">{cardName(def)}</div>
                <div className="text-[11px] text-slate-400">{playerLabel(e.player)}</div>
                <div className="line-clamp-3 text-xs text-slate-300">{text}</div>
              </div>
            </li>
          );
        })}
    </ol>
  );
}

/**
 * ออร่าฝั่งที่ระบบกำลังรอให้ตัดสินใจ (ถือเทิร์น / ถูกถาม / ถือสิทธิ์ Flash / ต้องเลือกป้องกัน)
 * ฝั่งล่างสีฟ้า (แสงพุ่งขึ้นจากขอบล่าง) ฝั่งบนสีแดง (แสงพุ่งลงจากขอบบน)
 */
export function TurnAura() {
  const state = useGame((s) => s.state);
  const bottom = useGame(viewPlayer);
  const blocking = useGame((s) => isFxBlocking(s.fx));
  const actor = actingPlayer(state);
  if (!actor || state.winner || blocking) return null;
  const low = actor === bottom;
  const rgb = low ? '56,189,248' : '244,63,94';
  const streaks = Array.from({ length: 22 }, (_, i) => ({ left: (i * 4.7 + (i % 3) * 7) % 100, delay: (i * 0.37) % 3, dur: 2.2 + (i % 4) * 0.5, h: 40 + ((i * 13) % 60) }));
  return (
    <div key={low ? 'low' : 'high'} className="pointer-events-none absolute inset-0 z-0 overflow-hidden" style={{ animation: 'aura-in 0.6s ease-out both' }}>
      {/* ม่านแสงจากขอบจอ */}
      <div
        className={`aura-pulse-el absolute inset-x-0 h-[42%] ${low ? 'bottom-0' : 'top-0'}`}
        style={{
          background: `linear-gradient(${low ? '0deg' : '180deg'}, rgba(${rgb},0.55), rgba(${rgb},0.2) 35%, transparent 100%)`,
          mixBlendMode: 'screen',
          animation: 'aura-pulse 2.6s ease-in-out infinite',
        }}
      />
      {/* เส้นแสงที่ขอบ */}
      <div className={`absolute inset-x-0 h-[3px] ${low ? 'bottom-0' : 'top-0'}`} style={{ background: `rgba(${rgb},0.95)`, boxShadow: `0 0 18px 6px rgba(${rgb},0.8), 0 0 60px 20px rgba(${rgb},0.4)` }} />
      {/* เส้นแสงลอยไล่ขึ้น/ลง */}
      {streaks.map((s, i) => (
        <span
          key={i}
          className={`aura-streak absolute w-[2px] rounded-full ${low ? 'bottom-0' : 'top-0'}`}
          style={{
            left: `${s.left}%`,
            height: s.h,
            background: `linear-gradient(${low ? '0deg' : '180deg'}, transparent, rgba(${rgb},0.9), transparent)`,
            boxShadow: `0 0 8px rgba(${rgb},0.9)`,
            // แยกทิศเป็นคนละ keyframes (ไม่ใช้ตัวแปร CSS ใน keyframes) ให้การ์ดจอทำแอนิเมชันเองได้ ไม่ต้องคำนวณ style ใหม่ทุกเฟรม
            animation: `${low ? 'aura-rise-up' : 'aura-rise-down'} ${s.dur}s ${s.delay}s ease-in infinite`,
          }}
        />
      ))}
    </div>
  );
}

/**
 * การโจมตีนี้ถึงตาย: ยังไม่มีผู้ป้องกัน และ Life ที่จะเสีย ≥ Life ที่เหลือของฝ่ายป้องกัน
 * แสดงขอบจอแดงเรือง (แถบ "Final Blow !" สองข้างจอ = FinalBlowBanner ใน Fx.tsx ที่เดียว · เดิมมีสองชุดซ้อนกัน)
 */
export function FinalBlowWarning() {
  const state = useGame((s) => s.state);
  const battle = state.battle;
  // ตัดสินผลแล้ว (เสียไลฟ์ไปแล้ว รอเบิร์ส/เอฟเฟกต์ก่อนจบการต่อสู้): ไม่ใช่การโจมตีที่จะถึงตายอีก
  if (!battle || state.winner || battle.blockers.length > 0 || battle.resolved) return null;
  const attacker = state.cards[battle.attackerId];
  if (!attacker) return null;
  const life = state.players[opponentOf(attacker.owner)].life.length;
  if (life <= 0 || attackLifeDamage(state, db, battle.attackerId) < life) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[41] overflow-hidden" key={battle.attackerId}>
      {/* ขอบจอแดงเรือง */}
      {/* ไล่สีวงรี (ไม่ใช้เงาเบลอเต็มจอ: iPad วาดใหม่ทุกเฟรมจนเฟรมตก) + แยกชั้นให้การ์ดจอเปลี่ยนแค่ความทึบ */}
      <div
        className="absolute inset-0 will-change-[opacity]"
        style={{ background: 'radial-gradient(ellipse at center, transparent 55%, rgba(244,63,94,0.18) 75%, rgba(244,63,94,0.45) 100%)', animation: 'aura-pulse 1.2s ease-in-out infinite' }}
      />
    </div>
  );
}

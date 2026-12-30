import { useEffect, useMemo, useRef, useState } from 'react';
import { BAN_LABEL, BANLIST, copyLimit, deckName, DEFAULT_DECK_RULES, rarityOf, unlimitedCap, unlimitedNames, validateDeck, type DeckEntry, type DeckError } from '@bs/cards';
import { RARITY_BADGE } from '../format';
import { db, useGame } from '../store';
import { deckInfo, deckSizeOf, deleteMyDeck, loadMyDecks, newDeckId, saveMyDeck, STARTER_DECKS, type SavedDeck } from '../decks';
import { BTN } from '../components/Modal';
import { useAccount } from '../account/account';
import { CardDetail } from '../components/CardDetail';
import { BackButton, CardArt } from './shared';
import { byTypeCost, FilterBar, FilterPanel, useCardFilters } from './DeckFilters';
import { askConfirm } from '../components/ConfirmDialog';
import { t, tr } from '../i18n';
import { cardName, replaceCardNames } from '../i18n/cards';

const MAX = DEFAULT_DECK_RULES.maxCopiesPerName;
const MIN = DEFAULT_DECK_RULES.minCards;
/** ใส่ได้กี่ใบ (Banlist: ห้าม 0 / จำกัด 1 / จำกัด 2 · ไม่อยู่ในลิสต์ = 3 · การ์ดที่ใส่กี่ใบก็ได้ = ไม่จำกัด) */
const limitOf = (name: string) => copyLimit(name, unlimitedNames(db).has(deckName(name)) ? unlimitedCap(db, name) : MAX);
/** แสดงจำนวนสูงสุด (ไม่จำกัด = ∞) */
const limText = (lim: number) => (lim === Infinity ? '∞' : String(lim));
function errorText(e: DeckError): string {
  switch (e.code) {
    case 'TOO_FEW_CARDS':
      return t('ต้องมีอย่างน้อย {min} ใบ (ตอนนี้ {total})', { min: e.min, total: e.total });
    case 'TOO_MANY_COPIES':
      return t('{name} ใส่ได้ไม่เกิน {max} ใบ', { name: replaceCardNames(e.name), max: e.max });
    case 'RESTRICTED':
      return e.max === 0 ? t('{name} ถูกห้ามใช้ (Banlist)', { name: replaceCardNames(e.name) }) : t('{name} ถูกจำกัดไว้ {max} ใบ (Banlist)', { name: replaceCardNames(e.name), max: e.max });
    case 'UNKNOWN_CARD':
      return t('ไม่รู้จักการ์ด {cardNo}', { cardNo: e.cardNo });
    default:
      return t('จำนวนการ์ดไม่ถูกต้อง');
  }
}

interface Draft {
  id: string | null;
  name: string;
  entries: DeckEntry[];
}

/** ป้าย Banlist บนการ์ด: วงกลมแดง เลขจำนวนที่ใส่ได้ (จำกัด 1 = "1") · ห้ามใช้ = "ห้าม" */
export function BanBadge({ level, className = '' }: { level: 0 | 1 | 2; className?: string }) {
  return (
    <span
      className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 leading-none font-black text-white shadow-[0_1px_4px_rgba(0,0,0,0.6)] ring-2 ring-white ${
        level === 0 ? 'text-[9px]' : 'text-[12px]'
      } ${className}`}
      title={tr(BAN_LABEL[level])}
    >
      {level === 0 ? t('ห้าม') : level}
    </span>
  );
}

/** หน้าจัดเด็ค: รายละเอียดการ์ด (ซ้าย) · การ์ดในเด็ค (กลาง) · คลังการ์ดทุกชุด (ขวา) */
export function DeckBuilder() {
  const setScreen = useGame((s) => s.setScreen);
  const deckView = useGame((s) => s.deckView);
  const [myDecks, setMyDecks] = useState<SavedDeck[]>(loadMyDecks);
  // ซิงก์บัญชีดึงเด็คจากเครื่องอื่นลงมา: โหลดรายการใหม่ (เด็คที่กำลังแก้อยู่ไม่ถูกแตะ)
  const pulledAt = useAccount((s) => s.pulledAt);
  useEffect(() => {
    if (pulledAt) setMyDecks(loadMyDecks());
  }, [pulledAt]);
  const [draft, setDraft] = useState<Draft>(() => {
    // เปิดจากหน้าดูเด็ค: เด็คที่จัดเอง = แก้ไข, Starter Deck = เริ่มจากสำเนา
    const saved = deckView.startsWith('u:') ? loadMyDecks().find((d) => d.id === deckView.slice(2)) : undefined;
    if (saved) return { id: saved.id, name: saved.name, entries: saved.entries };
    const starter = STARTER_DECKS[deckView];
    if (starter) return { id: null, name: t('{name} (แก้ไข)', { name: starter.label }), entries: starter.entries.map((e) => ({ ...e })) };
    return { id: null, name: t('เด็คใหม่'), entries: [] };
  });
  const [dirty, setDirty] = useState(false);
  const [focus, setFocus] = useState<string>(() => draft.entries[0]?.cardNo ?? db.all()[0]!.cardNo);
  const [toast, setToast] = useState<string | null>(null);

  // ตัวกรองคลังการ์ด (DeckFilters.tsx)
  const allCards = useMemo(() => db.all().filter((c) => !c.cardNo.startsWith('SMP')), []);
  const nameCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of draft.entries) {
      const k = deckName(db.get(e.cardNo).name);
      m.set(k, (m.get(k) ?? 0) + e.count);
    }
    return m;
  }, [draft.entries]);
  const fl = useCardFilters(allCards, nameCounts, limitOf);
  const pool = fl.pool;
  // คลังการ์ด: วาดเฉพาะแถวที่อยู่บนจอ (มีได้ 2,500+ ใบ · วัดบน iPad 2026-12-21: วาดครบทุกใบ = ค้าง 4–5 วิทุกครั้งที่เลื่อน)
  const poolScroll = useRef<HTMLDivElement>(null);

  // ---------------- ลากการ์ด (เมาส์และนิ้ว: pointer events)
  // คลัง → เด็ค = ใส่, เด็ค → ออกนอกเด็ค = เอาออก · นิ้วต้องลากแนวนอน (แนวตั้ง = เลื่อนรายการ)
  const [drag, setDrag] = useState<{ cardNo: string; from: 'pool' | 'deck'; x: number; y: number; over: boolean } | null>(null);
  const press = useRef<{ cardNo: string; from: 'pool' | 'deck'; x: number; y: number; touch: boolean; dragging: boolean } | null>(null);
  const suppressClick = useRef(false);
  const actions = useRef({ add: (_: string) => {}, remove: (_: string) => {} });
  const startPress = (e: React.PointerEvent, cardNo: string, from: 'pool' | 'deck') => {
    if (e.button !== 0) return;
    press.current = { cardNo, from, x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse', dragging: false };
  };
  useEffect(() => {
    const overDeck = (x: number, y: number) => !!document.elementFromPoint(x, y)?.closest('[data-drop="deck"]');
    const move = (e: PointerEvent) => {
      const p = press.current;
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      if (!p.dragging) {
        const start = p.touch ? Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) : Math.hypot(dx, dy) > 6;
        if (!start) {
          if (p.touch && Math.abs(dy) > 10) press.current = null; // ปัดขึ้นลง = เลื่อนรายการ
          return;
        }
        p.dragging = true;
      }
      e.preventDefault();
      setDrag({ cardNo: p.cardNo, from: p.from, x: e.clientX, y: e.clientY, over: overDeck(e.clientX, e.clientY) });
    };
    const up = (e: PointerEvent) => {
      const p = press.current;
      press.current = null;
      if (!p?.dragging) return;
      suppressClick.current = true;
      setTimeout(() => (suppressClick.current = false), 0);
      const inDeck = overDeck(e.clientX, e.clientY);
      if (p.from === 'pool' && inDeck) actions.current.add(p.cardNo);
      if (p.from === 'deck' && !inDeck) actions.current.remove(p.cardNo);
      setDrag(null);
    };
    const cancel = () => {
      press.current = null;
      setDrag(null);
    };
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
    };
  }, []);
  /** กดการ์ด (ไม่ได้ลาก) = ดูรายละเอียดด้านซ้าย */
  const pick = (cardNo: string) => {
    if (suppressClick.current) return;
    setFocus(cardNo);
  };

  const countOf = (name: string) => draft.entries.reduce((n, e) => n + (deckName(db.get(e.cardNo).name) === deckName(name) ? e.count : 0), 0);
  const total = deckSizeOf(draft.entries);
  const check = validateDeck(draft.entries, db);
  const copies = [...draft.entries]
    .sort((a, b) => byTypeCost(db.get(a.cardNo), db.get(b.cardNo)))
    .flatMap((e) => Array.from({ length: e.count }, (_, k) => ({ cardNo: e.cardNo, foil: e.foils?.[k] ?? null })));

  /** แก้รายการการ์ดจากค่าล่าสุดเสมอ (กดปุ่มรัว ๆ / ลากต่อกันเร็ว ๆ ไม่หาย) */
  const change = (fn: (entries: DeckEntry[]) => DeckEntry[]) => {
    setDraft((d) => ({ ...d, entries: fn(d.entries) }));
    setDirty(true);
  };
  const add = (cardNo: string) =>
    change((entries) => {
      const name = db.get(cardNo).name;
      const n = entries.reduce((k, e) => k + (deckName(db.get(e.cardNo).name) === deckName(name) ? e.count : 0), 0);
      if (n >= limitOf(name)) return entries;
      const found = entries.find((e) => e.cardNo === cardNo);
      return found ? entries.map((e) => (e === found ? { ...e, count: e.count + 1 } : e)) : [...entries, { cardNo, count: 1 }];
    });
  const remove = (cardNo: string) =>
    change((entries) =>
      entries
        .map((e) => (e.cardNo === cardNo ? { ...e, count: e.count - 1, ...(e.foils ? { foils: e.foils.slice(0, e.count - 1) } : {}) } : e))
        .filter((e) => e.count > 0),
    );
  // ตัวจัดการการลาก (ลงทะเบียนครั้งเดียว) เรียกเวอร์ชันล่าสุดที่เห็นเด็คปัจจุบัน
  actions.current = { add, remove };

  /** ยังไม่บันทึก: ถามก่อนทิ้งการแก้ไข */
  const leave = (then: () => void) => {
    if (dirty) {
      void askConfirm(t('ยังไม่ได้บันทึกเด็คนี้ ทิ้งการแก้ไขหรือไม่?'), { confirm: t('ทิ้งการแก้ไข'), danger: true }).then((ok) => ok && then());
      return;
    }
    then();
  };
  const open = (d: Draft) =>
    leave(() => {
      setDraft(d);
      setDirty(false);
      if (d.entries[0]) setFocus(d.entries[0].cardNo);
    });
  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 1800);
  };
  const save = () => {
    const id = draft.id ?? newDeckId();
    const name = draft.name.trim() || t('เด็คใหม่');
    saveMyDeck({ id, name, entries: draft.entries, updated: Date.now() });
    setDraft({ ...draft, id, name });
    setMyDecks(loadMyDecks());
    setDirty(false);
    flash(check.valid ? t('บันทึกแล้ว') : t('บันทึกแล้ว (เด็คยังไม่ครบกติกา เลือกเล่นไม่ได้จนกว่าจะครบ)'));
  };
  const remove_ = () => {
    const id = draft.id;
    if (!id) return;
    void askConfirm(t('ลบเด็ค "{name}"?', { name: draft.name }), { confirm: t('ลบเด็ค'), danger: true }).then((ok) => {
      if (!ok) return;
      deleteMyDeck(id);
      setMyDecks(loadMyDecks());
      setDraft({ id: null, name: t('เด็คใหม่'), entries: [] });
      setDirty(false);
    });
  };


  /** ใบในคลังการ์ด (PoolGrid เรียกเฉพาะใบที่อยู่บนจอ) */
  const renderPoolCard = (c: (typeof pool)[number]) => {
                const n = countOf(c.name);
                const lim = limitOf(c.name);
                const full = n >= lim;
                const ban = BANLIST.cards[deckName(c.name)];
                const r = rarityOf(c.rarity);
                return (
                  <button
                    key={c.cardNo}
                    type="button"
                    onPointerDown={(e) => !full && startPress(e, c.cardNo, 'pool')}
                    onClick={() => pick(c.cardNo)}
                    className={`relative touch-pan-y rounded-md transition ${full ? 'opacity-40' : 'hover:-translate-y-0.5'} ${focus === c.cardNo ? 'ring-2 ring-yellow-300' : ''}`}
                    // ใบที่อยู่นอกจอ = เบราว์เซอร์ข้ามการจัดวาง/วาด (รายการมีได้หลายพันใบ)
                    title={ban !== undefined ? `${cardName(c)} · Banlist: ${tr(BAN_LABEL[ban])}` : full ? t('{name} ครบ {max} ใบแล้ว', { name: cardName(c), max: limText(lim) }) : cardName(c)}
                  >
                    <CardArt thumb cardNo={c.cardNo} className="pointer-events-none aspect-[0.686] w-full" />
                    {r && <span className={`absolute top-0.5 right-0.5 rounded px-1 text-[9px] leading-tight font-black ${RARITY_BADGE[r.rank]}`}>{r.code}</span>}
                    {ban !== undefined && <BanBadge level={ban} className={`absolute right-0.5 ${r ? 'top-5' : 'top-0.5'}`} />}
                    {n > 0 && (
                      <span className="absolute -right-1 -bottom-1 rounded-full bg-slate-950 px-1.5 text-xs font-black text-yellow-300 ring-1 ring-yellow-300/60">
                        {n}/{limText(lim)}
                      </span>
                    )}
                  </button>
                );
  };

  return (
    <div className="game-bg relative flex h-screen min-w-[1200px] flex-col overflow-hidden">
      {/* ---------------- แถบบน: ชื่อเด็ค / บันทึก (เลือก/สร้าง/คัดลอกเด็คทำที่หน้าเด็คของฉัน) */}
      <header className="flex items-center gap-4 pt-5 pr-6">
        <BackButton onClick={() => leave(() => (useGame.getState().setScreen(useGame.getState().deckReturn), useGame.setState({ deckReturn: 'home' })))} label={{ lobby: t('กลับหน้า DUEL'), mydeck: t('เด็คของฉัน'), solo: t('กลับไปที่ด่าน') }[useGame.getState().deckReturn as string] ?? t('หน้าหลัก')} />
        <div className="shrink-0">
          <div className="text-xs tracking-[0.4em] text-sky-300">DECK BUILDER</div>
          <div className="text-2xl font-black text-white italic">{t('จัดเด็ค')}</div>
        </div>
        <div className="ml-auto flex items-center gap-3">
          <input
            value={draft.name}
            onChange={(e) => {
              setDraft({ ...draft, name: e.target.value });
              setDirty(true);
            }}
            maxLength={30}
            className="w-56 rounded-lg bg-slate-900 px-3 py-2 text-sm font-bold text-white ring-1 ring-sky-400/40 focus:ring-sky-300 focus:outline-none"
            placeholder={t('ชื่อเด็ค')}
          />
          <span
            className={`rounded-full px-3 py-1 text-sm font-black ${check.valid ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}`}
            title={check.errors.map(errorText).join('\n') || t('เด็คถูกกติกา')}
          >
            {t('{total} / {min}+ ใบ', { total, min: MIN })} {check.valid ? '✓' : ''}
          </span>
          {draft.id && (
            <button type="button" className={BTN.ghost} onClick={remove_}>
              {t('ลบเด็ค')}
            </button>
          )}
          <button type="button" className={`${BTN.primary} px-6`} onClick={save} disabled={!dirty && !!draft.id}>
            {t('บันทึก')}
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 gap-4 p-5">
        {/* ---------------- ซ้าย: รายละเอียดการ์ดที่กด + ปุ่มเพิ่ม/ลด */}
        <div className="flex w-[300px] shrink-0 flex-col gap-2">
          {(() => {
            const n = countOf(db.get(focus).name);
            const lim = limitOf(db.get(focus).name);
            return (
              <div className="hud-panel flex items-center justify-between gap-2 rounded-xl px-3 py-2">
                <button
                  type="button"
                  onClick={() => remove(focus)}
                  disabled={!draft.entries.some((e) => e.cardNo === focus)}
                  className="h-11 w-14 rounded-lg bg-rose-600 text-2xl font-black text-white shadow transition hover:bg-rose-500 active:scale-95 disabled:opacity-30"
                  title={t('เอาออกจากเด็ค 1 ใบ')}
                >
                  −
                </button>
                <div className="text-center leading-tight">
                  <div className="text-xs text-slate-400">{t('ในเด็ค')}</div>
                  <div className={`text-xl font-black ${n >= lim ? 'text-yellow-300' : 'text-white'}`}>
                    {n} / {limText(lim)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => add(focus)}
                  disabled={n >= lim}
                  className="h-11 w-14 rounded-lg bg-emerald-600 text-2xl font-black text-white shadow transition hover:bg-emerald-500 active:scale-95 disabled:opacity-30"
                  title={t('ใส่ในเด็ค 1 ใบ')}
                >
                  +
                </button>
              </div>
            );
          })()}
          <CardDetail cardNo={focus} className="min-h-0 w-full flex-1" />
        </div>

        {/* ---------------- กลาง: การ์ดในเด็ค (ปล่อยการ์ดจากคลังที่นี่ = ใส่) */}
        <main
          data-drop="deck"
          className={`flex min-w-0 flex-1 flex-col gap-2 rounded-xl border bg-black/30 p-3 transition ${
            drag?.from === 'pool' ? (drag.over ? 'border-emerald-300 bg-emerald-500/10' : 'border-dashed border-emerald-300/70') : 'border-white/10'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>
              {t('การ์ดในเด็ค {total} ใบ · {kinds} ชนิด', { total, kinds: draft.entries.length })}
            </span>
            {!check.valid && <span className="text-rose-300">{check.errors.map(errorText).join(' · ')}</span>}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {copies.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-slate-500">
                <span className="text-4xl">🂠</span>
                <span>{t('ลากการ์ดจากคลังด้านขวามาวางที่นี่ หรือกดการ์ดแล้วกด +')}</span>
              </div>
            ) : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))] gap-1.5">
                {copies.map(({ cardNo, foil }, i) => (
                  <button
                    key={`${cardNo}-${i}`}
                    type="button"
                    onPointerDown={(e) => startPress(e, cardNo, 'deck')}
                    onClick={() => pick(cardNo)}
                    className={`relative touch-pan-y rounded-md transition hover:-translate-y-0.5 ${focus === cardNo ? 'ring-2 ring-yellow-300' : ''} ${
                      drag?.from === 'deck' && drag.cardNo === cardNo ? 'opacity-40' : ''
                    }`}
                    title={cardName(db.get(cardNo))}
                  >
                    <CardArt thumb cardNo={cardNo} foil={foil} className="pointer-events-none aspect-[0.686] w-full" />
                    {BANLIST.cards[deckName(db.get(cardNo).name)] !== undefined && (
                      <BanBadge level={BANLIST.cards[deckName(db.get(cardNo).name)]!} className="absolute top-0.5 right-0.5" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </main>

        {/* ---------------- ขวา: คลังการ์ด */}
        <aside
          data-drop="pool"
          className={`hud-panel flex w-[460px] shrink-0 flex-col gap-2 rounded-xl p-3 transition ${drag?.from === 'deck' && !drag.over ? 'ring-2 ring-rose-400' : ''}`}
        >
          <FilterBar fl={fl} />
          {fl.open && <FilterPanel fl={fl} />}
          <div ref={poolScroll} className={`min-h-0 flex-1 overflow-y-auto pr-1 ${fl.open ? 'hidden' : ''}`}>
            {pool.length === 0 && (
              <div className="flex flex-col items-center gap-2 py-10 text-sm text-slate-400">
                {t('ไม่พบการ์ดที่ตรงกับตัวกรอง')}
                <button type="button" onClick={fl.clear} className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-rose-600 hover:text-white">
                  {t('ล้างตัวกรองทั้งหมด')}
                </button>
              </div>
            )}
            <PoolGrid count={pool.length} scroll={poolScroll} render={(i) => renderPoolCard(pool[i]!)} />
          </div>
        </aside>
      </div>

      {/* การ์ดที่กำลังลาก */}
      {drag && (
        <div className="pointer-events-none fixed z-[60] w-24 -translate-x-1/2 -translate-y-1/2 rotate-6 drop-shadow-[0_12px_20px_rgba(0,0,0,0.7)]" style={{ left: drag.x, top: drag.y }}>
          <CardArt cardNo={drag.cardNo} className="aspect-[0.686] w-full" />
          <span
            className={`absolute -top-3 left-1/2 -translate-x-1/2 rounded-full px-2 py-0.5 text-xs font-black whitespace-nowrap text-white ${
              drag.from === 'pool' ? (drag.over ? 'bg-emerald-600' : 'bg-slate-700') : drag.over ? 'bg-slate-700' : 'bg-rose-600'
            }`}
          >
            {drag.from === 'pool' ? (drag.over ? t('+ ใส่ในเด็ค') : t('ลากเข้าเด็ค')) : drag.over ? t('ลากออกนอกเด็ค') : t('− เอาออก')}
          </span>
        </div>
      )}

      {toast && (
        <div className="pointer-events-none fixed bottom-8 left-1/2 z-50 -translate-x-1/2 rounded-full bg-emerald-600 px-5 py-2 text-sm font-bold text-white shadow-lg" style={{ animation: 'fx-slide-up 0.25s ease-out both' }}>
          {toast}
        </div>
      )}
    </div>
  );
}

const POOL_COLS = 4;
/** gap-1.5 = 6px */
const POOL_GAP = 6;
/** สัดส่วนการ์ด (กว้าง/สูง) เท่ากับ aspect-[0.686] ของ CardArt */
const CARD_ASPECT = 0.686;

/**
 * รายการการ์ดแบบตาราง cols คอลัมน์ ที่วาดเฉพาะแถวที่อยู่ในกรอบเลื่อน (+ เผื่อบน/ล่าง)
 * ความสูงแถวคำนวณจากความกว้างจริงของตาราง (การ์ดสัดส่วนคงที่) · คืนช่วงใบที่ต้องวาด + ระยะเลื่อนลงของแถวแรก + ความสูงรวม
 */
function useGridWindow(scroll: React.RefObject<HTMLDivElement | null>, grid: React.RefObject<HTMLDivElement | null>, count: number, cols: number, gap: number) {
  // วาดใหม่เฉพาะตอนช่วงแถวที่ต้องวาดเปลี่ยน (ไม่ใช่ทุกพิกเซลที่เลื่อน)
  const [box, setBox] = useState({ first: 0, last: 8, w: 420 });
  const rowHOf = (w: number) => Math.max(1, (w - gap * (cols - 1)) / cols) / CARD_ASPECT + gap;
  useEffect(() => {
    const sc = scroll.current;
    const gr = grid.current;
    if (!sc || !gr) return;
    let raf = 0;
    const read = () => {
      raf = 0;
      const w = gr.clientWidth || 420;
      const rowH = rowHOf(w);
      const first = Math.max(0, Math.floor(sc.scrollTop / rowH) - 2);
      const last = Math.ceil((sc.scrollTop + (sc.clientHeight || 900)) / rowH) + 2;
      setBox((b) => (b.first === first && b.last === last && b.w === w ? b : { first, last, w }));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    read();
    sc.addEventListener('scroll', onScroll, { passive: true });
    const ro = new ResizeObserver(onScroll);
    ro.observe(sc);
    ro.observe(gr);
    return () => {
      sc.removeEventListener('scroll', onScroll);
      ro.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scroll, grid]);
  const rowH = rowHOf(box.w);
  const rows = Math.ceil(count / cols);
  const first = Math.min(box.first, rows);
  const last = Math.min(rows, box.last);
  return { start: first * cols, end: Math.min(count, last * cols), top: first * rowH, height: Math.max(0, rows * rowH - gap) };
}

/** ตารางคลังการ์ด: สถานะการเลื่อนอยู่ที่นี่ = เลื่อนแล้ววาดใหม่แค่ตาราง ไม่ใช่ทั้งหน้าจัดเด็ค */
function PoolGrid({ count, scroll, render }: { count: number; scroll: React.RefObject<HTMLDivElement | null>; render: (i: number) => React.ReactNode }) {
  const grid = useRef<HTMLDivElement>(null);
  const win = useGridWindow(scroll, grid, count, POOL_COLS, POOL_GAP);
  const items: React.ReactNode[] = [];
  for (let i = win.start; i < win.end; i++) items.push(render(i));
  return (
    <div ref={grid} className="relative" style={{ height: win.height }}>
      <div className="absolute inset-x-0 grid grid-cols-4 gap-1.5" style={{ top: win.top }}>
        {items}
      </div>
    </div>
  );
}

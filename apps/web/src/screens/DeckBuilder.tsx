import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BAN_LABEL, BANLIST, copyLimit, deckName, DEFAULT_DECK_RULES, rarityOf, unlimitedCap, unlimitedNames, validateDeck, type DeckEntry, type DeckError } from '@bs/cards';
import { RARITY_BADGE, TYPE_LABEL } from '../format';
import { db, useGame } from '../store';
import { deckInfo, deckSizeOf, deleteMyDeck, loadMyDecks, newDeckId, saveMyDeck, STARTER_DECKS, type SavedDeck } from '../decks';
import { BTN } from '../components/Modal';
import { useAccount } from '../account/account';
import { CardBrief } from '../components/CardBrief';
import { Icon } from '../components/Icon';
import { BackButton, CardArt } from './shared';
import { byTypeCost, FilterBar, FilterMenu, useCardFilters } from './DeckFilters';
import { ownedOf, packsOn, useCollection } from '../packs/collection';
import { addCopy, dropCopy, inDeck } from '../packs/deckFinish';
import { ownedFinish, type Finish } from '../packs/economy';
import { DustBar, useLoadCollection } from '../packs/PackUi';
import { askConfirm } from '../components/ConfirmDialog';
import { portalRoot } from '../portal';
import { PackLab } from './PackLab';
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

/** ช่องการ์ด: การ์ด + แบบของใบ */
type Tile = { cardNo: string; finish: Finish };

interface Draft {
  id: string | null;
  name: string;
  entries: DeckEntry[];
  /** รายการก่อนแก้แต่ละครั้ง (ปุ่มย้อน) */
  past?: DeckEntry[][];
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

/** ป้ายแบบของใบ มุมซ้ายล่าง (ใบเล็กมองลายฟอยไม่ออก) */
function FoilTag({ f }: { f: Finish }) {
  if (f === 'plain') return null;
  return <span className={`absolute bottom-0.5 left-0.5 rounded px-1 text-[10px] leading-snug font-black text-slate-950 ${f === 'white' ? 'bg-white' : 'bg-gradient-to-r from-fuchsia-300 via-amber-200 to-cyan-300'}`}>{f === 'white' ? t('ขาว') : t('รุ้ง')}</span>;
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
  useLoadCollection();
  const owned = useCollection((s) => s.cards);
  const hasWallet = useCollection((s) => !!s.wallet);
  const [dirty, setDirty] = useState(false);
  /** ไปหาการ์ดใบนี้ในร้านค้า (เปิดทับหน้านี้: เด็คที่จัดค้าง ตัวกรอง และตำแหน่งเลื่อนไม่หาย) */
  const [finding, setFinding] = useState<string | null>(null);
  const [focused, setFocused] = useState<Tile>(() => ({ cardNo: draft.entries[0]?.cardNo ?? db.all().find((c) => !c.cardNo.startsWith('SMP'))!.cardNo, finish: 'plain' }));
  const focus = focused.cardNo;
  const setFocus = (cardNo: string, finish: Finish = 'plain') => setFocused({ cardNo, finish });
  const has = (cardNo: string, f: Finish) => ownedFinish(ownedOf(owned, cardNo), f);
  // ฟอยที่เลือกไว้หมดแล้ว (ย่อยไป) และไม่อยู่ในเด็ค = กลับเป็นใบธรรมดา
  const finish: Finish = focused.finish !== 'plain' && !has(focus, focused.finish) && !inDeck(draft.entries, focus, focused.finish) ? 'plain' : focused.finish;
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
  const fl = useCardFilters(allCards, nameCounts, limitOf, packsOn && hasWallet ? owned : undefined);
  /** คลัง: การ์ดละช่องตามแบบที่มี (ธรรมดา / ฟอยขาว / ฟอยรุ้ง) · ช่องธรรมดามีเสมอ (ใส่/สร้างใบที่ยังไม่มีได้) ยกเว้นตอนแสดงเฉพาะการ์ดที่มี */
  const onlyOwned = !!fl.collection && !fl.f.showAll;
  const pool = useMemo<Tile[]>(
    () =>
      fl.pool.flatMap(({ cardNo }) => {
        const own = ownedOf(owned, cardNo);
        const foils = hasWallet ? (['white', 'rainbow'] as const).filter((f) => ownedFinish(own, f) > 0) : [];
        const plain = !foils.length || ownedFinish(own, 'plain') > 0 || !onlyOwned;
        return [...(plain ? (['plain'] as const) : []), ...foils].map((finish) => ({ cardNo, finish }));
      }),
    [fl.pool, owned, hasWallet, onlyOwned],
  );
  // คลังการ์ด: วาดเฉพาะแถวที่อยู่บนจอ (มีได้ 2,500+ ใบ · วัดบน iPad 2026-12-21: วาดครบทุกใบ = ค้าง 4–5 วิทุกครั้งที่เลื่อน)
  const poolScroll = useRef<HTMLDivElement>(null);

  // ---------------- ลากการ์ด (เมาส์และนิ้ว: pointer events)
  // คลัง → เด็ค = ใส่, เด็ค → ออกนอกเด็ค = เอาออก · นิ้วต้องลากแนวนอน (แนวตั้ง = เลื่อนรายการ)
  const [drag, setDrag] = useState<(Tile & { from: 'pool' | 'deck'; x: number; y: number; over: boolean }) | null>(null);
  const press = useRef<(Tile & { from: 'pool' | 'deck'; x: number; y: number; touch: boolean; dragging: boolean }) | null>(null);
  const suppressClick = useRef(false);
  const actions = useRef({ add: (_: string, _f: Finish) => {}, remove: (_: string, _f: Finish) => {} });
  const startPress = (e: React.PointerEvent, cardNo: string, finish: Finish, from: 'pool' | 'deck') => {
    if (e.button !== 0) return;
    press.current = { cardNo, finish, from, x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse', dragging: false };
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
      setDrag({ cardNo: p.cardNo, finish: p.finish, from: p.from, x: e.clientX, y: e.clientY, over: overDeck(e.clientX, e.clientY) });
    };
    const up = (e: PointerEvent) => {
      const p = press.current;
      press.current = null;
      if (!p?.dragging) return;
      suppressClick.current = true;
      setTimeout(() => (suppressClick.current = false), 0);
      const inDeck = overDeck(e.clientX, e.clientY);
      if (p.from === 'pool' && inDeck) actions.current.add(p.cardNo, p.finish);
      if (p.from === 'deck' && !inDeck) actions.current.remove(p.cardNo, p.finish);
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
  const pick = (cardNo: string, finish: Finish) => {
    if (suppressClick.current) return;
    setFocus(cardNo, finish);
  };

  const countOf = (name: string) => draft.entries.reduce((n, e) => n + (deckName(db.get(e.cardNo).name) === deckName(name) ? e.count : 0), 0);
  const total = deckSizeOf(draft.entries);
  const check = validateDeck(draft.entries, db);
  const copies = [...draft.entries]
    .sort((a, b) => byTypeCost(db.get(a.cardNo), db.get(b.cardNo)))
    .flatMap((e) => Array.from({ length: e.count }, (_, k) => ({ cardNo: e.cardNo, foil: e.foils?.[k] ?? null, lack: hasWallet && k >= (ownedOf(owned, e.cardNo)[0] >= MAX ? Infinity : ownedOf(owned, e.cardNo)[0]) })));
  const types = copies.reduce<Record<string, number>>((m, c) => ((m[db.get(c.cardNo).type] = (m[db.get(c.cardNo).type] ?? 0) + 1), m), {});

  /** แก้รายการการ์ดจากค่าล่าสุดเสมอ (กดปุ่มรัว ๆ / ลากต่อกันเร็ว ๆ ไม่หาย) */
  const change = (fn: (entries: DeckEntry[]) => DeckEntry[]) => {
    setDraft((d) => {
      const entries = fn(d.entries);
      return entries === d.entries ? d : { ...d, entries, past: [...(d.past ?? []).slice(-49), d.entries] };
    });
    setDirty(true);
  };
  /** ใส่แบบนี้ได้อีกไหม: ฟอยใส่ได้เท่าที่มีจริง · ใบธรรมดาไม่จำกัด (ใบที่ยังไม่มี = มืดในเด็ค) */
  const foilFull = (entries: DeckEntry[], cardNo: string, f: Finish) => hasWallet && f !== 'plain' && inDeck(entries, cardNo, f) >= has(cardNo, f);
  const add = (cardNo: string, f: Finish) =>
    change((entries) => {
      const name = db.get(cardNo).name;
      const n = entries.reduce((k, e) => k + (deckName(db.get(e.cardNo).name) === deckName(name) ? e.count : 0), 0);
      if (n >= limitOf(name) || foilFull(entries, cardNo, f)) return entries;
      return addCopy(entries, cardNo, hasWallet ? f : 'plain');
    });
  const remove = (cardNo: string, f: Finish) => change((entries) => dropCopy(entries, cardNo, f));
  // ตัวจัดการการลาก (ลงทะเบียนครั้งเดียว) เรียกเวอร์ชันล่าสุดที่เห็นเด็คปัจจุบัน
  actions.current = { add, remove };

  const undo = () => setDraft((d) => (d.past?.length ? { ...d, entries: d.past.at(-1)!, past: d.past.slice(0, -1) } : d));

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
  const renderPoolCard = ({ cardNo, finish: f }: Tile) => {
                const c = db.get(cardNo);
                const own = has(cardNo, f);
                const noMore = foilFull(draft.entries, cardNo, f);
                const n = countOf(c.name);
                const lim = limitOf(c.name);
                const full = n >= lim;
                const ban = BANLIST.cards[deckName(c.name)];
                const r = rarityOf(c.rarity);
                return (
                  <button
                    key={`${cardNo}:${f}`}
                    data-pool-card={cardNo}
                    data-finish-tile={f}
                    type="button"
                    onPointerDown={(e) => !full && !noMore && startPress(e, cardNo, f, 'pool')}
                    onClick={() => pick(cardNo, f)}
                    className={`relative touch-pan-y rounded-md transition hover:-translate-y-0.5 ${focus === cardNo && finish === f ? 'ring-2 ring-yellow-300' : ''}`}
                    // ใบที่อยู่นอกจอ = เบราว์เซอร์ข้ามการจัดวาง/วาด (รายการมีได้หลายพันใบ)
                    title={ban !== undefined ? `${cardName(c)} · Banlist: ${tr(BAN_LABEL[ban])}` : full ? t('{name} ครบ {max} ใบแล้ว', { name: cardName(c), max: limText(lim) }) : noMore ? t('{name} · ใส่ครบจำนวนที่มีแล้ว', { name: cardName(c) }) : cardName(c)}
                  >
                    <CardArt thumb cardNo={cardNo} foil={f === 'plain' ? null : f} className={`pointer-events-none aspect-[0.686] w-full ${(hasWallet && !own) || lim === 0 ? 'brightness-[0.4]' : ''}`} />
                    {hasWallet && (
                      <span className={`absolute right-0.5 bottom-0.5 min-w-4 rounded bg-slate-950/90 px-1 text-center text-xs leading-tight font-black ${own ? 'text-lime-300' : 'text-slate-300'}`} title={t('มีอยู่ {n} ใบ', { n: own })}>
                        {own}
                      </span>
                    )}
                    <FoilTag f={f} />
                    {r && <span className={`absolute top-0.5 right-0.5 rounded px-1 text-[9px] leading-tight font-black ${RARITY_BADGE[r.rank]}`}>{r.code}</span>}
                    {ban !== undefined && <BanBadge level={ban} className={`absolute left-0.5 ${n > 0 ? 'top-6' : 'top-0.5'}`} />}
                    {n > 0 && (
                      <span title={t('ในเด็ค')} className={`absolute top-0.5 left-0.5 rounded px-1 text-xs leading-tight font-black ${full ? 'bg-yellow-300 text-slate-950' : 'bg-slate-950/90 text-yellow-300 ring-1 ring-yellow-300/60'}`}>
                        {n}/{limText(lim)}
                      </span>
                    )}
                  </button>
                );
  };

  return (
    <div className="game-bg relative flex h-screen min-w-[1200px] flex-col overflow-hidden">
      {finding &&
        createPortal(
          <div data-find-shop className="fixed inset-0 z-40 overflow-hidden">
            <PackLab want={finding} onExit={() => setFinding(null)} />
          </div>,
          portalRoot(),
        )}
      {/* ---------------- แถบบน: ชื่อเด็ค / บันทึก (เลือก/สร้าง/คัดลอกเด็คทำที่หน้าเด็คของฉัน) */}
      <header className="flex items-center gap-4 pt-5 pr-6">
        <BackButton onClick={() => leave(() => (useGame.getState().setScreen(useGame.getState().deckReturn), useGame.setState({ deckReturn: 'home' })))} label={{ lobby: t('กลับหน้า DUEL'), mydeck: t('เด็คของฉัน'), solo: t('กลับไปที่ด่าน') }[useGame.getState().deckReturn as string] ?? t('หน้าหลัก')} />
        <div className="shrink-0">
          <div className="text-xs tracking-[0.4em] text-sky-300">DECK BUILDER</div>
          <div className="text-2xl font-black text-white italic">{t('จัดเด็ค')}</div>
        </div>
        <DustBar className="ml-auto" />
        <div className={`${packsOn ? '' : 'ml-auto'} flex items-center gap-3`}>
          <button type="button" className={`${BTN.primary} px-8`} onClick={save} disabled={!dirty && !!draft.id}>
            {t('บันทึก')}
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 gap-4 p-5">
        {/* ---------------- ซ้าย: รายละเอียดการ์ดที่กด + ปุ่มเพิ่ม/ลด */}
        <CardBrief
          cardNo={focus}
          finish={finish}
          onFinish={(f) => setFocus(focus, f)}
          onFind={setFinding}
          className="w-[320px] shrink-0"
          deckButtons={(() => {
            const n = countOf(db.get(focus).name);
            const lim = limitOf(db.get(focus).name);
            const btn = 'h-11 flex-1 rounded-lg text-lg font-black text-white transition active:scale-95 disabled:opacity-30';
            return (
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => remove(focus, finish)} disabled={!draft.entries.some((e) => e.cardNo === focus)} className={`${btn} bg-slate-700 hover:bg-slate-600`} title={t('เอาออกจากเด็ค 1 ใบ')}>
                  −1
                </button>
                <div className="min-w-16 text-center leading-tight">
                  <div className="text-[11px] text-slate-300">{t('ในเด็ค')}</div>
                  <div className={`text-lg font-black tabular-nums ${n >= lim ? 'text-yellow-300' : 'text-white'}`}>
                    {n}/{limText(lim)}
                  </div>
                </div>
                <button type="button" onClick={() => add(focus, finish)} disabled={n >= lim || foilFull(draft.entries, focus, finish)} className={`${btn} bg-emerald-700 hover:bg-emerald-600`} title={t('ใส่ในเด็ค 1 ใบ')}>
                  +1
                </button>
              </div>
            );
          })()}
        />

        {/* ---------------- กลาง: การ์ดในเด็ค (ปล่อยการ์ดจากคลังที่นี่ = ใส่) */}
        <main
          data-drop="deck"
          className={`flex min-w-0 flex-1 flex-col gap-2 rounded-xl border bg-black/30 p-3 transition ${
            drag?.from === 'pool' ? (drag.over ? 'border-emerald-300 bg-emerald-500/10' : 'border-dashed border-emerald-300/70') : 'border-white/10'
          }`}
        >
          <div className="flex items-center gap-2">
            <input
              value={draft.name}
              onChange={(e) => {
                setDraft({ ...draft, name: e.target.value });
                setDirty(true);
              }}
              maxLength={30}
              aria-label={t('ชื่อเด็ค')}
              className="h-10 min-w-0 flex-1 border-b-2 border-white/25 bg-transparent px-1 text-lg font-black text-white focus:border-sky-300 focus:outline-none"
              placeholder={t('ชื่อเด็ค')}
            />
            <button type="button" data-undo onClick={undo} disabled={!draft.past?.length} title={t('ย้อนการแก้ล่าสุด')} aria-label={t('ย้อนการแก้ล่าสุด')} className="flex h-10 w-12 items-center justify-center rounded-lg bg-slate-800 text-white ring-1 ring-white/20 enabled:hover:bg-slate-700 disabled:opacity-35">
              <Icon name="undo" className="h-5 w-5" />
            </button>
            {draft.id && (
              <button type="button" onClick={remove_} className="h-10 rounded-lg bg-slate-800 px-3 text-sm font-bold text-rose-200 ring-1 ring-white/20 hover:bg-rose-700 hover:text-white">
                {t('ลบเด็ค')}
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-300">
            <span className={`text-base font-black tabular-nums ${check.valid ? 'text-emerald-300' : 'text-rose-300'}`} title={check.errors.map(errorText).join('\n') || t('เด็คถูกกติกา')}>
              {t('{total} / {min}+ ใบ', { total, min: MIN })} {check.valid ? '✓' : ''}
            </span>
            {(['spirit', 'ultimate', 'brave', 'nexus', 'magic'] as const).map((k) => types[k] && (
              <span key={k}>
                {TYPE_LABEL[k]} <b className="text-white">{types[k]}</b>
              </span>
            ))}
            {!check.valid && <span className="text-rose-300">{check.errors.map(errorText).join(' · ')}</span>}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {copies.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-slate-500">
                <span className="text-4xl">🂠</span>
                <span>{t('ลากการ์ดจากคลังด้านขวามาวางที่นี่ หรือกดการ์ดแล้วกด +')}</span>
              </div>
            ) : (
              <div className="grid grid-cols-10 gap-1">
                {copies.map(({ cardNo, foil, lack }, i) => (
                  <button
                    key={`${cardNo}-${i}`}
                    type="button"
                    onPointerDown={(e) => startPress(e, cardNo, foil ?? 'plain', 'deck')}
                    onClick={() => pick(cardNo, foil ?? 'plain')}
                    className={`relative touch-pan-y rounded-md transition hover:-translate-y-0.5 ${focus === cardNo && finish === (foil ?? 'plain') ? 'ring-2 ring-yellow-300' : ''} ${
                      drag?.from === 'deck' && drag.cardNo === cardNo && drag.finish === (foil ?? 'plain') ? 'opacity-40' : ''
                    }`}
                    title={lack ? t('{name} · ยังไม่มีใบนี้', { name: cardName(db.get(cardNo)) }) : cardName(db.get(cardNo))}
                    data-lack={lack || undefined}
                  >
                    <span className={`block ${lack ? 'brightness-[0.4]' : ''}`}>
                      <CardArt thumb cardNo={cardNo} foil={foil} className="pointer-events-none aspect-[0.686] w-full" />
                    </span>
                    <FoilTag f={foil ?? 'plain'} />
                    {(() => {
                      const r = rarityOf(db.get(cardNo).rarity);
                      return r && <span className={`absolute top-0.5 right-0.5 rounded px-1 text-[9px] leading-tight font-black ${RARITY_BADGE[r.rank]}`}>{r.code}</span>;
                    })()}
                    {BANLIST.cards[deckName(db.get(cardNo).name)] !== undefined && (
                      <BanBadge level={BANLIST.cards[deckName(db.get(cardNo).name)]!} className="absolute top-0.5 left-0.5" />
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
          className={`hud-panel flex w-[470px] shrink-0 flex-col gap-2 rounded-xl p-3 transition ${drag?.from === 'deck' && !drag.over ? 'ring-2 ring-rose-400' : ''}`}
        >
          <FilterBar fl={fl} />
          {fl.open && <FilterMenu fl={fl} />}
          <div ref={poolScroll} className="min-h-0 flex-1 overflow-y-auto pr-1">
            {pool.length === 0 && (
              <div className="flex flex-col items-center gap-2 py-10 text-sm text-slate-400">
                {onlyOwned ? t('ไม่พบในการ์ดที่มี') : t('ไม่พบการ์ดที่ตรงกับตัวกรอง')}
                {onlyOwned && (
                  <button type="button" onClick={fl.toggleAll} className="h-10 rounded-lg bg-yellow-300 px-4 text-sm font-black text-slate-950 hover:bg-yellow-200">
                    {t('ดูใบที่ยังไม่มีด้วย')}
                  </button>
                )}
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
          <CardArt cardNo={drag.cardNo} foil={drag.finish === 'plain' ? null : drag.finish} className="aspect-[0.686] w-full" />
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

const POOL_COLS = 5;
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
      <div className="absolute inset-x-0 grid grid-cols-5 gap-1.5" style={{ top: win.top }}>
        {items}
      </div>
    </div>
  );
}

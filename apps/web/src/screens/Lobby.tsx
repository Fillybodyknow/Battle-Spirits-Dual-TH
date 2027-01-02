/**
 * หน้า DUEL: เมนูการดวล → Free Duel → Duel Room
 *  - Room Match: สร้างห้อง / เข้าห้อง (รายการห้อง + ค้นหาด้วยรหัส)
 *  - สร้างห้อง: ตั้งชื่อห้อง ความคิดเห็น แสดงในรายการห้อง เด็คที่ใช้
 *  - หน้าห้อง: โต๊ะ 1 โต๊ะ 2 ที่นั่ง กด ENTRY เพื่อนั่ง (ครบสองคน = เริ่มเกม)
 */
import { useMemo, useEffect, useRef, useState } from 'react';
import { portalRoot } from '../portal';
import { createPortal } from 'react-dom';
import type { DuelRoom, LobbyEntry, TableSeat } from '../online/transport';
import { CLOCK_CHOICES, CLOCK_INC, CLOCK_TURN_CAP } from '../online/transport';
import { sfx } from '../sfx';
import { showVersion } from '../changelog';
import {
  casualCancel,
  casualStart,
  compatibleVersion,
  duelCreate,
  duelJoin,
  duelLeave,
  duelReady,
  duelSetDeck,
  duelChatSend,
  watchDuelChat,
  CHAT_MAX,
  type ChatMsg,
  duelSit,
  duelSpectate,
  listWatchable,
  watchableOf,
  watchDuelGame,
  duelStand,
  listRooms,
  sweepRooms,
  onlineAvailable,
  onCloudflare,
  onlineVia,
  playableDecks,
  deckPlayable,
  seatOf,
  tablePlayers,
  tableSeats,
  seatUid,
  tableIds,
  useGame,
  rankedDeps,
  type DeckId,
} from '../store';
import { RankedHero, RankedDetails, LeaderboardPage, RankedTile, BetaNotice } from './Ranked';
import { RankMedal, useMyRankPts } from '../components/RankMedal';
import { currentSeason, loadServerRank, useRanked } from '../ranked/ranked';
import { packsOn, useMissing } from '../packs/collection';
import { MissingCards, useLoadCollection } from '../packs/PackUi';
import { CASUAL_FORMATS, ERA_NAMES, deckOverEra, formatOf, storeFormat, storedFormat } from '../eras';
import { DeckBox, keyCards } from '../components/DeckBox';
import { COLOR_LABEL } from '../format';
import { deckInfo, STARTER_DECKS } from '../decks';
import { startVsBot } from '../bot/vsBot';
import { casualHistory, getReplay, historyOf, oppDeckOf, type CasualRecord, type HistoryTab } from '../casualHistory';
import { DeckDetail, openDeckAccessories } from './MyDeck';
import { Modal } from '../components/Modal';
import { Icon, type IconName } from '../components/Icon';
import { db, replayPlayable, startReplay } from '../store';
import { BackButton, CardArt, deckColor, deckSize } from './shared';
import { AvatarImg } from '../components/AccountDialog';
import { AddFriendButton, FriendsPanel } from '../components/Friends';
import { askConfirm } from '../components/ConfirmDialog';
import { CasualSearch } from '../components/CasualSearch';
import { OnlineCount } from '../components/OnlineCount';
import { MAX_WATCHERS, type WatchEntry } from '../online/watchList';
import { isEn, t } from '../i18n';

const LOBBY_DECK_KEY = 'bs-lobby-deck';
const COMMENTS = ['', 'ยินดีต้อนรับทุกคน', 'มือใหม่ ฝึกเล่น', 'เด็คสนุก ๆ', 'ดวลจริงจัง', 'Starter Deck เท่านั้น', 'ทดสอบเด็ค'];

type View = { kind: 'menu' } | { kind: 'create' } | { kind: 'list' } | { kind: 'watch' } | { kind: 'room'; code: string } | { kind: 'casual' } | { kind: 'ranked' } | { kind: 'rankTop' } | { kind: 'casualHistory'; from?: 'ranked'; tab?: HistoryTab } | { kind: 'casualDeck'; id: string; from?: 'ranked'; tab?: HistoryTab };

/** หน้าที่เปิดอยู่ (จำไว้ตอนไปหน้าดู/จัดเด็คแล้วกลับมา) */
let lastView: View = { kind: 'menu' };
/** หน้าหลัก → หน้า Ranked ตรง ๆ (อยู่ในห้องดวลค้างไว้ = กลับห้องเดิม ไม่ทับ) */
export const openRankedNext = () => {
  if (lastView.kind !== 'room') lastView = { kind: 'ranked' };
};
/** โหมดที่เลือกในเมนูการดวล: Team Battle (2VS2) / Duel Room (1VS1) */
let lastTeam = false;
/** ไปแก้เด็คจากหน้าห้อง: กลับมาแล้วส่งเด็คที่แก้ขึ้นห้องใหม่ */
let resyncDeck = false;

/** ไปหน้าดู/จัดเด็ค แล้วกลับมาที่หน้า DUEL */
/** เปลี่ยนเด็ค: เปิดหน้าเด็คของฉันในโหมดเลือก · เลือกแล้วกลับห้อง (useLobbyDeck อ่านเด็คที่เลือกจาก LOBBY_DECK_KEY แล้วส่งขึ้นห้อง) */
function pickDeckScreen(deck: DeckId) {
  resyncDeck = true;
  useGame.setState({ deckPick: deck, deckReturn: 'lobby' });
  useGame.getState().setScreen('mydeck');
}

function openDeckScreen(deck: DeckId, screen: 'decks' | 'builder') {
  useGame.setState({ deckView: deck, deckReturn: 'lobby' });
  useGame.getState().setScreen(screen);
}

/** เด็คที่ใช้ในหน้าห้อง: จำเด็คที่เลือกล่าสุดของเครื่องนี้ */
function useLobbyDeck(): [DeckId, (id: DeckId) => void, boolean, () => void] {
  const decks = useGame((s) => s.decks);
  /** เด็คที่เลือกไว้ใช้ไม่ได้แล้ว (ถูกลบ / ผิดกติกา) = เปลี่ยนเด็คให้เอง ต้องบอกผู้เล่น */
  const [swapped, setSwapped] = useState(() => {
    try {
      const saved = localStorage.getItem(LOBBY_DECK_KEY);
      return !!saved && !playableDecks({ noBanlist: true }).includes(saved);
    } catch {
      return false;
    }
  });
  const [deck, setDeckState] = useState<DeckId>(() => {
    const ids = playableDecks();
    const loose = playableDecks({ noBanlist: true });
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(LOBBY_DECK_KEY);
    } catch {
      /* อ่านไม่ได้ก็ใช้ค่าอื่น */
    }
    if (saved && loose.includes(saved)) return saved;
    // ห้าม decks.p1 ตรง ๆ หลังเล่นออนไลน์ (= เด็คของเจ้าของห้อง)
    return ids.includes(decks.p1) ? decks.p1 : (ids[0] ?? 'sd01');
  });
  const set = (id: DeckId) => {
    setDeckState(id);
    setSwapped(false);
    try {
      localStorage.setItem(LOBBY_DECK_KEY, id);
    } catch {
      /* เก็บไม่ได้ก็ไม่เป็นไร */
    }
  };
  // ปิดป้าย = ยอมรับเด็คที่เปลี่ยนให้ (จำเป็นเด็คที่เลือก ไม่เตือนซ้ำ)
  return [deck, set, swapped, () => set(deck)];
}

// ---------------------------------------------------------------- ส่วนประกอบ

/** หัวข้อหน้า (ปุ่มย้อนกลับ + ชื่อหน้า) */
function TopBar({ title, sub, onBack, right }: { title: string; sub: string; onBack: () => void; right?: React.ReactNode }) {
  return (
    <header className="relative z-10 flex items-center gap-5 border-b border-white/10 bg-gradient-to-r from-slate-950/90 via-slate-950/60 to-transparent py-4 pr-6">
      <BackButton onClick={onBack} label={t('ย้อนกลับ')} />
      <div>
        <div className="text-[11px] tracking-[0.4em] text-sky-300">{sub}</div>
        <div className="text-2xl font-black text-white">{title}</div>
      </div>
      <div className="ml-auto flex min-w-0 items-center gap-6">
        {right}
        <OnlineCount dot className="shrink-0" />
      </div>
    </header>
  );
}

type EmblemIcon = 'room' | 'rank' | 'casual' | 'team' | 'event';

/** ตราสัญลักษณ์ของเมนู: เพชรซ้อนชั้น + ไอคอน */
function Emblem({ icon, color, size = 130 }: { icon: EmblemIcon; color: string; size?: number }) {
  const line = { fill: 'none', stroke: color, strokeWidth: 3, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  const glyph = {
    room: (
      <>
        <path d="M38 68V32h24v36" {...line} />
        <path d="M44 68V38h12v30" {...line} />
        <circle cx="53" cy="53" r="1.6" fill={color} />
      </>
    ),
    rank: <path d="M50 30l5.5 11.5 12.5 1.8-9 8.8 2 12.4L50 58.6l-11 5.9 2-12.4-9-8.8 12.5-1.8z" {...line} />,
    casual: (
      <>
        <rect x="35" y="35" width="30" height="30" rx="5" {...line} />
        <circle cx="43" cy="43" r="2.4" fill={color} />
        <circle cx="57" cy="57" r="2.4" fill={color} />
        <circle cx="50" cy="50" r="2.4" fill={color} />
      </>
    ),
    team: (
      <>
        <circle cx="42" cy="42" r="6" {...line} />
        <circle cx="58" cy="42" r="6" {...line} />
        <path d="M30 66c2-9 8-13 12-13s10 4 12 13M46 66c2-9 8-13 12-13s10 4 12 13" {...line} />
      </>
    ),
    event: <path d="M36 66l14-34 14 34z M43 52h14" {...line} />,
  }[icon];
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className="drop-shadow-[0_0_14px_rgba(0,0,0,0.6)]">
      <path d="M50 4L96 50 50 96 4 50z" fill="none" stroke={color} strokeOpacity="0.25" strokeWidth="2" />
      <path d="M50 14L86 50 50 86 14 50z" fill="rgba(2,6,23,0.75)" stroke={color} strokeOpacity="0.6" strokeWidth="2" />
      <path d="M50 22L78 50 50 78 22 50z" fill="none" stroke={color} strokeOpacity="0.9" strokeWidth="1.5" />
      {glyph}
    </svg>
  );
}

/** ไทล์เมนูการดวล (ไม่มี onClick = ยังไม่เปิด) */
function DuelTile({ title, tag, icon, color, status, onClick, className = '', big }: { title: string; tag?: string; icon: EmblemIcon; color: string; status: string; onClick?: () => void; className?: string; big?: boolean }) {
  const locked = !onClick;
  return (
    <button
      type="button"
      disabled={locked}
      onClick={() => {
        sfx('click');
        onClick?.();
      }}
      onMouseEnter={() => !locked && sfx('hover')}
      className={`group relative flex flex-col overflow-hidden rounded-xl border-2 bg-slate-950/80 text-left transition ${
        locked ? 'cursor-not-allowed border-white/10 opacity-60 saturate-50' : 'border-white/15 hover:-translate-y-0.5 hover:border-lime-300 hover:shadow-[0_0_26px_rgba(190,242,100,0.45)]'
      } ${className}`}
    >
      <div className="flex items-center justify-between bg-black/70 px-4 py-2">
        <span className="text-lg font-black text-white">{title}</span>
        {tag && <span className="text-sm font-bold text-slate-300">{tag}</span>}
      </div>
      <div
        className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden"
        style={{ background: `repeating-linear-gradient(135deg, ${color}14 0 18px, transparent 18px 36px), radial-gradient(circle at 50% 50%, ${color}33, transparent 70%)` }}
      >
        <div className="transition duration-300 group-hover:scale-110">
          <Emblem icon={icon} color={color} size={big ? 170 : 96} />
        </div>
      </div>
      <div className={`px-4 py-2 text-center text-sm font-bold ${locked ? 'bg-black/60 text-slate-400' : 'bg-gradient-to-r from-amber-500/90 to-orange-600/80 text-white'}`}>{status}</div>
    </button>
  );
}

/** แถวตั้งค่าในหน้าสร้างห้อง */
function SettingRow({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-4 border border-white/10 bg-black/70 px-5 py-3">
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="font-bold text-white">{label}</span>
        {hint && <span className="text-xs text-slate-400">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" onClick={() => (sfx('click'), onChange(!on))} className={`w-20 rounded-full py-1 text-sm font-black transition ${on ? 'bg-lime-300 text-slate-950' : 'bg-slate-700 text-slate-300'}`}>
      {on ? 'ON' : 'OFF'}
    </button>
  );
}

/** กล่องเด็คที่ใช้ (มุมขวาล่างของหน้าห้อง): ชี้ = การ์ดเด่นโผล่ · กด = เมนูเด็ค */
function DeckCard({ deck, onChange, lockedReason, onEdit, onView, row }: { /** แนวนอน (เตี้ย): หน้าห้องดวล */ row?: boolean; deck: DeckId; onChange?: (id: DeckId) => void; lockedReason?: string; onEdit?: () => void; onView: () => void }) {
  const [menu, setMenu] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => (sfx('click'), setMenu(true))}
        onMouseEnter={() => sfx('hover')}
        className={`group flex w-full items-center rounded-2xl ${row ? 'gap-4 bg-slate-900/85 px-4 py-2 text-left' : 'flex-col bg-slate-700/40 px-4 pt-2 pb-3'} ring-1 ring-white/10 transition hover:bg-slate-600/45 hover:ring-lime-300/60`}
        title={t('เมนูเด็ค')}
      >
        <DeckBox deck={deck} {...(row ? { size: 0.6 } : {})} />
        <div className={row ? 'min-w-0 flex-1' : 'contents'}>
          <div className="mt-1 max-w-full truncate text-lg font-black text-white">{deckInfo(deck).label}</div>
          <div className="text-xs text-slate-300">{t('{n} ใบ · กดเพื่อเปิดเมนูเด็ค', { n: deckSize(deck) })}</div>
        </div>
      </button>
      {menu && <DeckMenu deck={deck} onClose={() => setMenu(false)} onChange={onChange} lockedReason={lockedReason} onEdit={onEdit} onView={onView} />}
    </>
  );
}

/** เมนูเด็ค: แก้ไขเด็ค / เปลี่ยนเด็ค / ดูการ์ดในเด็ค */
function DeckMenu({
  deck,
  onClose,
  onChange,
  lockedReason,
  onEdit,
  onView,
}: {
  deck: DeckId;
  onClose: () => void;
  onChange?: (id: DeckId) => void;
  lockedReason?: string;
  onEdit?: () => void;
  onView: () => void;
}) {
  const custom = deckInfo(deck).custom;
  const item = (label: string, sub: string, onClick?: () => void) => (
    <button
      type="button"
      disabled={!onClick}
      onClick={() => (sfx('click'), onClick?.())}
      onMouseEnter={() => onClick && sfx('hover')}
      className="flex w-full flex-col items-center rounded-full border-2 border-white/40 bg-black py-2.5 transition enabled:hover:border-lime-300 enabled:hover:shadow-[0_0_20px_rgba(190,242,100,0.5)] disabled:opacity-40"
    >
      <span className="text-lg font-black text-white">{label}</span>
      <span className="text-xs text-slate-400">{sub}</span>
    </button>
  );
  const colors = [...new Set(deckInfo(deck).entries.flatMap((e) => db.find(e.cardNo)?.colors ?? []))];
  return (
    <div className="fixed inset-0 z-40 flex justify-center bg-black/70" onClick={onClose}>
      <div className="flex h-full w-[52rem] max-w-full flex-col justify-center bg-gradient-to-b from-slate-800/95 via-slate-900/95 to-slate-950/95 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="border-b-2 border-sky-400 pb-3 text-center text-2xl font-black text-white">{t('เมนูเด็ค')}</div>
        <div className="bg-black/50 px-8 py-4">
          <div className="text-center text-lg font-black text-white">{deckInfo(deck).label}</div>
          <div className="mt-2 flex items-end justify-center gap-4">
            <DeckBox deck={deck} open size={1.1} />
            <div className="flex gap-2 pb-2">
              {keyCards(deck, 8)
                .slice(3)
                .map((no) => (
                  <div key={no} className="w-16 rounded-md bg-slate-800/80 p-1 ring-1 ring-white/10">
                    <CardArt cardNo={no} className="w-full rounded" />
                  </div>
                ))}
            </div>
          </div>
          <div className="mt-1 text-center text-xs text-slate-400">
            {t('{n} ใบ · {kinds} ชนิด · สี', { n: deckSize(deck), kinds: deckInfo(deck).entries.length })} {colors.map((c) => COLOR_LABEL[c as keyof typeof COLOR_LABEL] ?? c).join(' / ')}
          </div>
        </div>
          <div className="flex flex-col gap-3 bg-gradient-to-b from-sky-900/30 to-transparent px-16 py-6">
            {item(custom ? t('แก้ไขเด็ค') : t('จัดเด็คใหม่จากเด็คนี้'), lockedReason ?? (custom ? t('เปิดหน้าจัดเด็ค') : t('คัดลอก Starter Deck ไปจัดเอง')), lockedReason ? undefined : onEdit)}
            {item(t('เปลี่ยนเด็ค'), lockedReason ?? t('ไปหน้าเด็คของฉันเพื่อเลือกเด็คที่จะใช้ดวล'), lockedReason ? undefined : onChange && (() => pickDeckScreen(deck)))}
            {item(t('เปลี่ยนของตกแต่ง'), lockedReason ?? t('สีกล่องเด็ค · การ์ดเด่น · สนาม'), lockedReason ? undefined : () => openDeckAccessories(deck, 'lobby'))}
            {item(t('ดูการ์ดในเด็ค'), t('รายการการ์ดทั้งหมดของเด็คนี้'), onView)}
          </div>
        <div className="flex justify-center pt-2">
          <button type="button" onClick={onClose} className="w-96 rounded-lg border border-white/40 bg-black py-2.5 text-lg font-black text-lime-300 hover:border-lime-300">
            {t('ยกเลิก')}
          </button>
        </div>
      </div>
    </div>
  );
}

const timeText = (t: number) => new Date(t).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });

// ---------------------------------------------------------------- หน้าต่าง ๆ

function DuelMenu({ onRoom, onTeam, onCasual, onRanked }: { onRoom: () => void; onTeam: () => void; onCasual: () => void; onRanked: () => void }) {
  const rankPts = useMyRankPts();
  return (
    <div className="relative z-10 grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] gap-10 px-16 py-6">
      <div className="flex min-h-0 flex-col gap-2">
        <h2 className="text-lg font-black text-white">Ranked Duel</h2>
        {onlineAvailable ? (
          <RankedTile pts={rankPts} season={currentSeason(Date.now())} onClick={onRanked} className="h-[46%] min-h-60 shrink-0" />
        ) : (
          <DuelTile title="Ranked Duel" icon="rank" color="#38bdf8" status={t('เปิดเร็ว ๆ นี้')} className="h-[46%] min-h-60 shrink-0" big />
        )}
        <h2 className="mt-2 text-lg font-black text-white">Free Duel</h2>
        <div className="grid min-h-0 flex-1 grid-cols-2 grid-rows-2 gap-4">
          <DuelTile title="Duel Room" icon="room" color="#38bdf8" status={t('ใช้งานได้')} onClick={onRoom} className="row-span-2" big />
          <DuelTile title="Casual Match" tag={t('ใหม่')} icon="casual" color="#facc15" status={onlineAvailable ? t('จับคู่อัตโนมัติ · 1VS1') : t('เปิดเร็ว ๆ นี้')} onClick={onlineAvailable ? onCasual : undefined} />
          <DuelTile title="Team Battle" tag={t('ทดลอง')} icon="team" color="#c084fc" status={t('2VS2 · ใช้งานได้')} onClick={onTeam} />
        </div>
      </div>
      <div className="flex min-h-0 flex-col gap-2">
        <h2 className="text-lg font-black text-white">Event Duel</h2>
        <div className="flex h-56 flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-white/10 bg-black/40 text-slate-400">
          <Emblem icon="event" color="#f472b6" size={90} />
          {t('ยังไม่มีอีเวนต์ในตอนนี้')}
        </div>
      </div>
    </div>
  );
}

/** หลังรอกี่วินาทีจึงเสนอดวลกับบอท */
const CASUAL_BOT_AFTER = 60;
/** พบคู่แล้วแต่อีกฝ่ายยังไม่เข้าห้อง (ปิดแอป / สลับแท็บ / หลุด) กี่วินาที จึงให้ออกไปหาคู่ใหม่ได้ (ผู้เล่นรายงาน 86.5.3: ค้างที่ "พบคู่ดวลแล้ว") */
const CASUAL_JOIN_WAIT = 20;

/** หน้า Casual Match: แบนเนอร์ + คำอธิบาย (ซ้าย) · รายละเอียด / ประวัติ / เด็ค / ปุ่ม DUEL (ขวา) */
function CasualPage({ deck, onHistory, onTop, ranked = false }: { deck: DeckId; onHistory: () => void; onTop?: () => void; ranked?: boolean }) {
  const casual = useGame((s) => s.casual);
  const online = useGame((s) => s.online);
  const setScreen = useGame((s) => s.setScreen);
  const [now, setNow] = useState(() => Date.now());
  const [panel, setPanel] = useState<'details' | 'deck' | 'top' | null>(null);
  // Casual Match: ช่วงการ์ดที่ใช้จับคู่ (คิวแยกตามตัวเลือก · เด็คมีการ์ดเกินช่วง = กด DUEL ไม่ได้)
  const [format, setFormat] = useState(() => storedFormat());
  const fmt = formatOf(format);
  const over = !ranked && format ? deckOverEra(deck, fmt.maxEra) : [];
  // Casual / Ranked ใช้ได้เฉพาะการ์ดที่มี (เจ้าของโปรเจกต์เลือก 2027-01-01)
  useLoadCollection();
  const lack = useMissing(deckInfo(deck).entries);
  // แรงก์: โหลดบันทึกของซีซันนี้ + นับผลเกมที่ค้าง
  useEffect(() => {
    if (!ranked) return;
    if (onCloudflare) return void loadServerRank();
    void rankedDeps().then(async (d) => {
      const { loadMyRank, resumePending } = await import('../ranked/ranked');
      await resumePending(d);
      await loadMyRank(d);
    });
  }, [ranked]);
  const searching = casual?.status === 'searching';
  const found = casual?.status === 'found' || !!online;
  // พบคู่แล้วแต่เกมยังไม่เริ่ม (อีกฝ่ายยังไม่เข้าห้อง)
  const joining = found && (!online || online.status === 'waiting');
  const [joinSince, setJoinSince] = useState<number | null>(null);
  useEffect(() => setJoinSince(joining ? Date.now() : null), [joining]);
  useEffect(() => {
    if (!searching && !joining) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [searching, joining]);
  const joinStuck = joining && joinSince !== null && now - joinSince >= CASUAL_JOIN_WAIT * 1000;
  const leaveJoin = (again: boolean) => {
    useGame.getState().onlineLeave();
    casualCancel();
    if (again) void casualStart(deck, ranked ? { ranked } : { format });
  };
  // เกมเริ่มแล้ว (ทั้งสองคนเข้าห้อง): ไปกระดาน
  const go = !!online && online.status !== 'waiting';
  useEffect(() => {
    if (!go) return;
    const t = setTimeout(() => setScreen('game'), 1300);
    return () => clearTimeout(t);
  }, [go, setScreen]);
  const waited = casual ? Math.max(0, Math.floor((now - casual.since) / 1000)) : 0;
  const playBot = () => {
    casualCancel();
    const starters = Object.keys(STARTER_DECKS);
    startVsBot({ p1: deck, p2: starters[Math.floor(Math.random() * starters.length)]! }, { level: 3 });
  };
  const myRankPts = useRanked((s) => s.me?.pts);
  const art = keyCards(deck, 3);
  const colors = [...new Set(deckInfo(deck).entries.flatMap((e) => db.find(e.cardNo)?.colors ?? []))];
  return (
    <div className="relative z-10 grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_24rem] gap-10 px-16 py-6">
      {/* ซ้าย: แบนเนอร์ + คำอธิบาย (แรงก์ = ขั้นแรงก์ของเรา) */}
      {ranked ? (
        <RankedHero />
      ) : (
      <div className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-yellow-300/30 bg-slate-950/70 shadow-[0_20px_60px_rgba(0,0,0,0.6)]">
        <div className="relative min-h-0 flex-1 overflow-hidden bg-gradient-to-br from-amber-500/30 via-indigo-950 to-sky-900/60">
          {/* เส้นแสงเฉียง */}
          <div className="pointer-events-none absolute -top-1/4 left-[18%] h-[150%] w-40 rotate-[28deg] bg-gradient-to-b from-yellow-300/0 via-yellow-300/15 to-yellow-300/0" />
          <div className="pointer-events-none absolute -top-1/4 left-[30%] h-[150%] w-6 rotate-[28deg] bg-gradient-to-b from-sky-300/0 via-sky-300/25 to-sky-300/0" />
          <div className="pointer-events-none absolute -top-1/4 right-[14%] h-[150%] w-24 rotate-[28deg] bg-gradient-to-b from-fuchsia-300/0 via-fuchsia-300/10 to-fuchsia-300/0" />
          {/* การ์ดเด่นของเด็คที่ใช้ เรียงพัด */}
          <div className="absolute inset-0 flex items-center justify-center">
            {art.map((no, i) => (
              <div
                key={no}
                className="absolute w-[24%] max-w-56 rounded-xl shadow-[0_16px_40px_rgba(0,0,0,0.7)] ring-2 ring-yellow-200/40"
                style={{ transform: `translateX(${(i - 1) * 62}%) rotate(${(i - 1) * 9}deg) translateY(${i === 1 ? -6 : 4}%)`, zIndex: i === 1 ? 2 : 1 }}
              >
                <CardArt cardNo={no} className="w-full rounded-xl" />
              </div>
            ))}
          </div>
          <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-slate-950/95 via-slate-950/40 to-transparent" />
          <div className="absolute inset-x-0 bottom-6 text-center">
            <div className="text-[clamp(2.5rem,5.5vw,4.5rem)] leading-none font-black tracking-tight text-white italic drop-shadow-[0_4px_18px_rgba(250,204,21,0.55)]">CASUAL MATCH</div>
            <div className="mt-2 text-sm font-bold tracking-[0.35em] text-yellow-200/90">{t('จับคู่ดวลอัตโนมัติ · 1VS1')}</div>
          </div>
        </div>
        <div className="border-t border-white/10 bg-black/40 px-6 py-4 text-center text-base leading-relaxed text-slate-200">
          {t('ดวลกับผู้เล่นออนไลน์ที่ระบบจับคู่ให้ ไม่ต้องสร้างห้องหรือแลกรหัส · ชนะหรือแพ้ได้ EXP ตามปกติ')}
          <br />
          {t('จัดเด็คที่อยากลอง แล้วมาประลองกับคู่แข่งหน้าใหม่กัน!')}
        </div>
      </div>
      )}

      {/* ขวา: เมนู + เด็ค + ปุ่ม DUEL */}
      <div className="flex min-h-0 flex-col gap-3">
        <div data-casual-side className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain">
        {(ranked
          ? ([
              ['details', t('รายละเอียด Ranked Duel')],
              ['top', t('อันดับ Top 100 ของซีซัน')],
              ['history', t('ประวัติการดวล')],
            ] as const)
          : ([
              ['details', t('รายละเอียด Casual Match')],
              ['history', t('ประวัติการดวล')],
            ] as const)
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            disabled={k === 'history' && (searching || found)}
            onClick={() => (k === 'history' ? onHistory() : k === 'top' ? onTop?.() : setPanel(k))}
            className="flex shrink-0 items-center justify-between rounded-lg border border-white/50 bg-black/80 px-5 py-3.5 text-left [@media(max-height:700px)]:py-2.5 text-base font-bold text-white transition enabled:hover:border-yellow-300 enabled:hover:text-yellow-100 disabled:opacity-40"
          >
            {label}
            <Icon name="chevron" className="text-lg" />
          </button>
        ))}
        <div className="flex-1" />
        {ranked && <BetaNotice />}
        {!ranked && (
          <div data-casual-format-panel className="shrink-0 rounded-xl border border-white/10 bg-black/60 p-3">
            <div className="mb-2 text-sm font-bold text-slate-200">{t('ช่วงการ์ดที่ใช้จับคู่')}</div>
            {/* แถบเลือกแถวเดียว (เจ้าของโปรเจกต์: เลือกง่าย ๆ) */}
            <div className="flex rounded-lg bg-slate-900 p-1 ring-1 ring-white/10">
              {CASUAL_FORMATS.map((f) => (
                <button
                  key={f.key || 'all'}
                  type="button"
                  data-casual-format={f.key || 'all'}
                  disabled={searching || found}
                  title={t(f.label)}
                  onClick={() => (sfx('click'), setFormat(f.key), storeFormat(f.key))}
                  className={`flex min-w-0 flex-1 flex-col items-center rounded-md px-1 py-1.5 leading-tight transition disabled:opacity-50 ${f.key === fmt.key ? 'bg-yellow-300 text-slate-900 shadow' : 'text-slate-300 enabled:hover:bg-white/10'}`}
                >
                  <span className="truncate text-[13px] font-black">{t(f.short)}</span>
                  <span className={`text-[10px] font-bold ${f.key === fmt.key ? 'text-slate-700' : 'text-slate-500'}`}>{t(f.sets)}</span>
                </button>
              ))}
            </div>
            <div className="mt-1.5 text-xs text-slate-400">{t('จับคู่เฉพาะผู้เล่นที่เลือกช่วงการ์ดเหมือนกัน')}</div>
            {over.length > 0 && (
              <div data-casual-format-over className="mt-2 rounded-md bg-rose-500/15 px-2 py-1.5 text-xs leading-snug text-rose-200 ring-1 ring-rose-400/40">
                {t('เด็คนี้มีการ์ดหลังภาค {era} {n} แบบ เช่น {names} · เปลี่ยนเด็ค หรือเลือก "ทั้งหมด"', { era: t(ERA_NAMES[fmt.maxEra]!), n: over.length, names: over.slice(0, 3).map((o) => o.name).join(', ') })}
              </div>
            )}
          </div>
        )}
        <button
          type="button"
          disabled={searching || found}
          onClick={() => (sfx('click'), setPanel('deck'))}
          className="flex shrink-0 flex-col items-center gap-1 rounded-xl border border-white/10 bg-slate-800/70 px-4 py-4 transition [@media(max-height:700px)]:py-2 hover:border-sky-300/60 disabled:cursor-default disabled:hover:border-white/10"
          title={t('เมนูเด็ค')}
        >
          <div className="[@media(max-height:700px)]:hidden">
            <DeckBox deck={deck} open size={0.9} />
          </div>
          <div className="mt-1 text-base font-black text-white">{deckInfo(deck).label}</div>
          <div className="text-xs text-slate-400">
            {t('{n} ใบ · สี', { n: deckSize(deck) })} {colors.map((c) => COLOR_LABEL[c as keyof typeof COLOR_LABEL] ?? c).join(' / ')}
          </div>
          {!searching && !found && <div className="text-xs font-bold text-sky-300 [@media(max-height:700px)]:hidden">{t('แตะเพื่อเปิดเมนูเด็ค (แก้ไข / เปลี่ยน / ดูการ์ด)')}</div>}
        </button>
        </div>
        {!searching && !found && <MissingCards entries={deckInfo(deck).entries} note={t('Casual และ Ranked ใช้ได้เฉพาะการ์ดที่มี')} className="shrink-0" />}
        {searching ? (
          <button type="button" onClick={() => casualCancel()} className="rounded-xl border-2 border-white/40 bg-black py-4 text-2xl font-black tracking-widest text-lime-300 hover:border-lime-300">
            {t('ยกเลิกการหาคู่')}
          </button>
        ) : (
          <button
            type="button"
            disabled={found || over.length > 0 || lack.length > 0}
            onClick={() => (sfx('whoosh'), void casualStart(deck, ranked ? { ranked } : { format }))}
            className="rounded-xl bg-gradient-to-b from-lime-300 to-emerald-500 py-4 text-3xl font-black tracking-[0.3em] text-slate-900 shadow-[0_0_28px_rgba(163,230,53,0.45)] transition hover:brightness-110 disabled:opacity-50"
          >
            DUEL
          </button>
        )}
      </div>

      {(searching || found) && (
        <CasualSearch note={!ranked && format ? t(fmt.label) : undefined} emblem={ranked ? <RankMedal pts={myRankPts ?? 0} size={150} /> : undefined} found={found} waited={waited} botAfter={CASUAL_BOT_AFTER} joinStuck={joinStuck} onCancel={() => casualCancel()} onBot={playBot} onRetry={() => leaveJoin(true)} onLeave={() => leaveJoin(false)} />
      )}
      {panel === 'details' && (ranked ? <RankedDetails onClose={() => setPanel(null)} /> : <CasualDetails onClose={() => setPanel(null)} />)}
      {panel === 'deck' &&
        !searching &&
        !found &&
        createPortal(
          <DeckMenu
            deck={deck}
            onClose={() => setPanel(null)}
            onChange={() => pickDeckScreen(deck)}
            onEdit={() => openDeckScreen(deck, 'builder')}
            onView={() => openDeckScreen(deck, 'decks')}
          />,
          portalRoot(),
        )}
    </div>
  );
}

/** รายละเอียด Casual Match */
function CasualDetails({ onClose }: { onClose: () => void }) {
  return createPortal(
    <Modal front title={t('รายละเอียด Casual Match')} onClose={onClose}>
      <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-slate-200">
        <li>{t('กด DUEL แล้วระบบจะจับคู่คุณกับผู้เล่นที่กำลังหาคู่อยู่ในตอนนั้น (1VS1) คนที่รอนานที่สุดได้คู่ก่อน')}</li>
        <li>{t('จับคู่เฉพาะผู้เล่นที่ใช้แอปเวอร์ชันหลักเดียวกัน (ตัวเลขหน้าสุดของเวอร์ชัน) ถ้ามีป้ายให้อัปเดตแอป อัปเดตก่อนจะเจอคู่ได้มากขึ้น')}</li>
        <li>{t('ใช้เด็คที่จัดถูกกติกาเท่านั้น (อย่างน้อย 40 ใบ ชื่อเดียวกันไม่เกิน 3 ใบ)')}</li>
        <li>{t('เลือก "ช่วงการ์ดที่ใช้จับคู่" ได้ · เช่น "ไม่เกินภาค Burning Soul" = ใช้ได้เฉพาะการ์ดที่ออกถึงภาคนั้น และจับคู่เฉพาะคนที่เลือกแบบเดียวกัน')}</li>
        <li>{t('ภาคแบ่งตามรหัสชุดที่พิมพ์บนการ์ด: Ultimate Zero = ถึง BS30 · Burning Soul = BS31–34 (SD / BSC / การ์ดโปรโมนับตามช่วงที่ออก)')}</li>
        <li>{t('เจอคู่แล้วเสี่ยงลำดับและเลือกเริ่มก่อน/หลังเหมือนห้องดวลปกติ · ชนะหรือแพ้ได้ EXP ตามปกติ')}</li>
        <li>{t('รอนานเกิน 1 นาที เลือกดวลกับบอทระหว่างนี้ได้ · ปิดแอประหว่างรอ = ออกจากคิวเอง')}</li>
        <li>{t('ผลการดวล Casual Match ดูย้อนหลังได้ที่ "ประวัติการดวล" (เก็บในเครื่องนี้ 50 เกมล่าสุด) · กด "ดูเด็คคู่แข่ง" เพื่อดูการ์ด คัดลอกรหัสเด็ค หรือบันทึกเป็นเด็คของคุณ')}</li>
        <li>{t('กด "ดู Replay" ในประวัติเพื่อดูเกมนั้นซ้ำได้ (เก็บ 30 เกมล่าสุด · Replay จากแอปเวอร์ชันหลักเก่าดูไม่ได้)')}</li>
      </ul>
    </Modal>,
    portalRoot(),
  );
}

/** หน้าประวัติการดวล Casual Match (ในเครื่องนี้) · แต่ละเกมกดดูเด็คคู่แข่ง / ดู Replay ได้ */
function CasualHistoryPage({ initial, onDeck }: { initial: HistoryTab; onDeck: (id: string, tab: HistoryTab) => void }) {
  const [tab, setTab] = useState(initial);
  const all = useMemo(casualHistory, []);
  const list = historyOf(all, tab);
  const unknown = all.filter((r) => r.ranked === undefined).length;
  const wins = list.filter((r) => r.won).length;
  const rate = list.length ? Math.round((wins / list.length) * 100) : 0;
  const stat = (label: string, value: string | number, cls: string) => (
    <div className="flex flex-1 flex-col items-center rounded-xl border border-white/10 bg-black/50 py-3">
      <span className={`text-3xl font-black ${cls}`}>{value}</span>
      <span className="text-xs text-slate-400">{label}</span>
    </div>
  );
  return (
    <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col gap-4 px-8 py-6">
      <div className="flex gap-2" role="tablist">
        {([['all', t('ทั้งหมด')], ['ranked', 'Ranked'], ['casual', 'Casual']] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            data-history-tab={id}
            onClick={() => (sfx('click'), setTab(id))}
            className={`flex min-w-32 items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-black transition ${tab === id ? 'border-yellow-300 bg-yellow-300/15 text-yellow-100' : 'border-white/15 bg-black/50 text-slate-300 hover:border-white/40 hover:text-white'}`}
          >
            {label}
            <span className="rounded-full bg-white/10 px-1.5 text-xs font-bold">{historyOf(all, id).length}</span>
          </button>
        ))}
      </div>
      <div className="flex gap-3">
        {stat(t('เกมทั้งหมด'), list.length, 'text-white')}
        {stat(t('ชนะ'), wins, 'text-emerald-300')}
        {stat(t('แพ้'), list.length - wins, 'text-rose-300')}
        {stat(t('อัตราชนะ'), `${rate}%`, 'text-yellow-200')}
      </div>
      <div className="text-xs text-slate-500">{t('เก็บในเครื่องนี้โหมดละ 50 เกมล่าสุด · Replay 30 เกมล่าสุด')}{tab !== 'all' && unknown > 0 && ` · ${t('เกมก่อนเวอร์ชัน 86.16.6 ไม่ได้จดโหมดไว้ ดูได้ในแท็บ "ทั้งหมด"')}`}</div>
      {list.length === 0 ? (
        <div className="flex flex-1 items-center justify-center rounded-xl border-2 border-dashed border-white/10 bg-black/40 text-slate-400">{tab === 'all' ? t('ยังไม่มีประวัติการดวล · กด DUEL ในหน้า Casual Match เพื่อเริ่มหาคู่') : t('ยังไม่มีเกมในโหมดนี้')}</div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-1 pb-6">
          {list.map((r) => (
            <HistoryRow key={r.id} r={r} onDeck={() => onDeck(r.id, tab)} />
          ))}
        </div>
      )}
    </div>
  );
}

function HistoryRow({ r, onDeck }: { r: CasualRecord; onDeck: () => void }) {
  const code = oppDeckOf(r);
  const when = new Date(r.at).toLocaleString(isEn ? 'en-GB' : 'th-TH', { day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' });
  return (
    <div className={`flex items-center gap-4 rounded-xl border bg-slate-950/80 px-4 py-3 ${r.won ? 'border-emerald-400/30' : 'border-rose-400/30'}`}>
      <span className={`w-16 shrink-0 rounded-md py-1 text-center text-sm font-black ${r.won ? 'bg-emerald-500/25 text-emerald-200' : 'bg-rose-500/25 text-rose-200'}`}>{r.won ? t('ชนะ') : t('แพ้')}</span>
      {r.opponentAvatar ? <AvatarImg cardNo={r.opponentAvatar} className="h-11 w-11 shrink-0 rounded-full" /> : <span className="h-11 w-11 shrink-0 rounded-full bg-slate-700" />}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-base font-bold text-white">
          <span className="truncate">vs {r.opponent}</span>
          {r.ranked !== undefined && <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] leading-none font-black ${r.ranked ? 'bg-amber-300/20 text-amber-200 ring-1 ring-amber-300/50' : 'bg-sky-400/15 text-sky-200 ring-1 ring-sky-300/40'}`}>{r.ranked ? 'RANKED' : 'CASUAL'}</span>}
          <AddFriendButton uid={r.opponentUid} name={r.opponent} />
        </div>
        <div className="truncate text-xs text-slate-400">
          {r.myDeck} {t('ปะทะ')} <span className="text-slate-200">{r.oppDeck}</span> · {t('{n} เทิร์น', { n: r.turns })} · {when}
        </div>
      </div>
      {code && (
        <div className="hidden shrink-0 gap-1 lg:flex">
          {keyCards(code, 3).map((no) => (
            <CardArt key={no} cardNo={no} className="w-9 rounded" />
          ))}
        </div>
      )}
      <button
        type="button"
        disabled={!code}
        onClick={() => (sfx('click'), onDeck())}
        title={code ? t('ดูการ์ดในเด็คของคู่แข่ง · คัดลอกรหัสเด็ค / บันทึกเป็นเด็คของฉัน') : t('เกมนี้ไม่ได้เก็บเด็คคู่แข่งไว้ (ประวัติจากเวอร์ชันก่อน)')}
        className="w-28 shrink-0 rounded-lg border border-amber-300/60 bg-black px-2 py-1.5 text-xs font-black text-amber-200 enabled:hover:border-amber-200 enabled:hover:text-white disabled:opacity-30"
      >
        {t('ดูเด็คคู่แข่ง')}
      </button>
      <ReplayButton id={r.id} />
    </div>
  );
}

/** หน้าเด็คของคู่แข่งในเกมจากประวัติ: ดูการ์ด · สุ่มจั่ว · คัดลอกรหัสเด็ค · บันทึกเป็นเด็คของฉัน */
function OpponentDeck({ record }: { record: CasualRecord | undefined }) {
  const code = record ? oppDeckOf(record) : null;
  if (!code) return <div className="relative z-10 flex flex-1 items-center justify-center text-slate-400">{t('ไม่พบเด็คของคู่แข่งในเกมนี้')}</div>;
  return <DeckDetail id={code} foreign onDone={() => {}} onCopied={() => {}} />;
}

/** ปุ่มดู Replay ของเกมในประวัติ (ไม่มี = เกมก่อนมีระบบ Replay / ถูกลบเพราะเก็บได้แค่เกมล่าสุด) */
function ReplayButton({ id, onOpen }: { id: string; onOpen?: () => void }) {
  const data = getReplay(id);
  if (!data) return <span className="w-20 shrink-0" />;
  if (!replayPlayable(data))
    return (
      <span className="w-20 shrink-0 text-center text-[10px] leading-tight text-slate-500" title={t('Replay จากแอปเวอร์ชันหลักเก่า กติกาในเกมเปลี่ยนไปแล้วจึงเล่นซ้ำไม่ได้')}>
        {t('Replay เวอร์ชันเก่า')}
      </span>
    );
  return (
    <button
      type="button"
      onClick={() => (sfx('click'), onOpen?.(), startReplay(data))}
      className="w-20 shrink-0 rounded-lg bg-sky-600/80 px-2 py-1.5 text-xs font-black text-white hover:bg-sky-500"
    >
      {t('ดู Replay')}
    </button>
  );
}

/** หน้าต่าง Room Match: สร้างห้อง / เข้าห้อง / ชมการดวล */
function RoomMatch({ onClose, onCreate, onEnter, onWatch, team }: { onClose: () => void; onCreate: () => void; onEnter: () => void; onWatch: () => void; team: boolean }) {
  const item = (label: string, sub: string, onClick?: () => void) => (
    <button
      type="button"
      disabled={!onClick}
      onClick={() => (sfx('click'), onClick?.())}
      onMouseEnter={() => onClick && sfx('hover')}
      className="flex w-full flex-col items-center rounded-full border-2 border-white/40 bg-black py-3 transition enabled:hover:border-lime-300 enabled:hover:shadow-[0_0_20px_rgba(190,242,100,0.5)] disabled:opacity-40"
    >
      <span className="text-lg font-black text-white">{label}</span>
      <span className="text-xs text-slate-400">{sub}</span>
    </button>
  );
  return (
    <div className="fixed inset-0 z-40 flex justify-center bg-black/70" onClick={onClose}>
      <div className="flex h-full w-[46rem] max-w-full flex-col justify-center bg-gradient-to-b from-slate-800/95 via-slate-900/95 to-slate-950/95 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className={`border-b-2 pb-3 text-center text-2xl font-black text-white ${team ? 'border-fuchsia-400' : 'border-sky-400'}`}>{team ? 'Team Battle (2VS2)' : 'Room Match'}</div>
        <div className="flex flex-col gap-4 bg-gradient-to-b from-sky-900/30 to-transparent px-16 py-8">
          {team && <div className="text-center text-sm text-slate-300">{t('ทีมละ 2 คน · สนามใช้ร่วมกันทั้งทีม · ต้องมีผู้เล่นครบ 4 คนต่อโต๊ะ')}</div>}
          {item(t('สร้างห้อง'), team ? t('ตั้งชื่อห้อง เลือกเด็ค แล้วรอเพื่อนอีก 3 คน') : t('ตั้งชื่อห้อง เลือกเด็ค แล้วรอคู่แข่ง'), onCreate)}
          {item(t('เข้าห้อง'), t('เลือกจากรายการห้อง หรือใส่รหัสห้อง'), onEnter)}
          {!team && item(t('ชมการดวล'), t('เลือกดูโต๊ะที่กำลังดวลอยู่ ไม่ต้องเข้าห้อง'), onWatch)}
        </div>
        <div className="flex justify-center">
          <button type="button" onClick={onClose} className="w-96 rounded-lg border border-white/40 bg-black py-2.5 text-lg font-black text-lime-300 hover:border-lime-300">
            {t('ยกเลิก')}
          </button>
        </div>
      </div>
    </div>
  );
}

function CreateRoom({ deck, team }: { deck: DeckId; team: boolean }) {
  const playerName = useGame((s) => s.playerName);
  const [roomName, setRoomName] = useState(team ? t('ทีมของ {name}', { name: playerName }) : t('ห้องของ {name}', { name: playerName }));
  const [comment, setComment] = useState('');
  const [listed, setListed] = useState(true);
  const [watch, setWatch] = useState(true);
  const [max, setMax] = useState(team ? 4 : 6);
  const [clock, setClock] = useState<number>(0);
  const [banlist, setBanlist] = useState(true);
  const [owned, setOwned] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = 'w-72 rounded bg-slate-800 px-3 py-1.5 text-right font-bold text-lime-300 outline-none focus:ring-2 focus:ring-lime-300';
  const create = async () => {
    setBusy(true);
    sfx('click');
    await duelCreate({ name: roomName, comment, listed, max, team, clock: team ? 0 : clock, noBanlist: !banlist, owned, watch }, deck);
    setBusy(false);
  };
  return (
    <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center px-16 py-6">
      <div className="flex min-h-0 w-full max-w-3xl flex-1 flex-col gap-2 overflow-y-auto pr-2">
        <h3 className="mb-1 text-lg font-black text-white">{t('ตั้งค่าห้อง')}</h3>
        <SettingRow label={t('ชื่อห้อง')}>
          <input value={roomName} maxLength={24} onChange={(e) => setRoomName(e.target.value)} className={input} />
        </SettingRow>
        <SettingRow label={t('ความคิดเห็น')} hint={t('แสดงในรายการห้อง')}>
          <select value={comment} onChange={(e) => setComment(e.target.value)} className={input}>
            {COMMENTS.map((c) => (
              <option key={c} value={c}>
                {c ? t(c) : t('ไม่มี')}
              </option>
            ))}
          </select>
        </SettingRow>
        <SettingRow label={t('จำนวนคนในห้องสูงสุด')} hint={`${t('โต๊ะ {n} โต๊ะ', { n: team ? Math.floor(max / 4) : Math.ceil(max / 2) })}${team ? ` ${t('(โต๊ะละ 4 คน: 2VS2)')}` : ''} · ${t('คนที่ไม่ได้นั่งโต๊ะเข้าชมการดวลได้')}`}>
          <select value={max} onChange={(e) => setMax(Number(e.target.value))} className={input}>
            {(team ? [4, 5, 6, 7, 8] : [2, 3, 4, 5, 6, 8, 10, 12, 14, 16, 18, 20]).map((n) => (
              <option key={n} value={n}>
                {t('{n} คน', { n })}
              </option>
            ))}
          </select>
        </SettingRow>
        {!team && (
          <SettingRow label={t('นาฬิกาจับเวลา')} hint={t('เวลารวมต่อฝ่าย · จบเทิร์นของตัวเองได้เพิ่ม {inc} วิ · ใช้ในเทิร์นเดียวได้ไม่เกิน {cap} วิ · หมดเวลา = แพ้', { inc: CLOCK_INC, cap: CLOCK_TURN_CAP })}>
            <select value={clock} onChange={(e) => setClock(Number(e.target.value))} className={input}>
              {CLOCK_CHOICES.map((n) => (
                <option key={n} value={n}>
                  {n ? t('{n} วิ', { n }) : t('ไม่จำกัดเวลา')}
                </option>
              ))}
            </select>
          </SettingRow>
        )}
        <SettingRow label={t('ใช้ Banlist')} hint={t('ปิด = เด็คที่มีการ์ดเกินจำนวนตาม Banlist ใช้ในห้องนี้ได้ (ขึ้นป้ายในรายการห้อง)')}>
          <Toggle on={banlist} onChange={setBanlist} />
        </SettingRow>
        {packsOn && (
          <SettingRow label={t('ใช้เฉพาะการ์ดที่มี')} hint={t('เปิด = ทุกคนในห้องต้องใช้เด็คที่มีการ์ดครบในคอลเลกชัน · ปิด = ใช้การ์ดได้ทุกใบ')}>
            <Toggle on={owned} onChange={setOwned} />
          </SettingRow>
        )}
        <h3 className="mt-4 mb-1 text-lg font-black text-white">{t('ตั้งค่าขั้นสูง')}</h3>
        <SettingRow label={t('แสดงในรายการห้อง')} hint={t('ปิด = เข้าได้ด้วยรหัสห้องเท่านั้น')}>
          <Toggle on={listed} onChange={setListed} />
        </SettingRow>
        {!team && (
          <SettingRow label={t('ให้คนนอกเข้าชม')} hint={listed ? t('โต๊ะที่กำลังดวลแสดงในหน้า "ชมการดวล" · ผู้ชมไม่กินที่ในห้อง และไม่เห็นการ์ดในมือ') : t('ห้องไม่แสดงในรายการ: เข้าชมได้เฉพาะคนที่มีรหัสห้อง')}>
            <Toggle on={watch} onChange={setWatch} />
          </SettingRow>
        )}
      </div>
      {/* เด็คเลือก/เปลี่ยนในหน้าห้อง (สร้างห้องด้วยเด็คที่เลือกล่าสุด) */}
      <button
        type="button"
        disabled={busy}
        onClick={() => void create()}
        className="absolute right-12 bottom-8 w-80 rounded-lg border-2 border-white/40 bg-black py-3 text-xl font-black text-lime-300 transition hover:border-lime-300 hover:shadow-[0_0_24px_rgba(190,242,100,0.5)] disabled:opacity-50"
      >
        {busy ? t('กำลังสร้าง…') : t('สร้างห้อง')}
      </button>
    </div>
  );
}

function RoomList({ onOpen, team }: { onOpen: (code: string) => void; team: boolean }) {
  const [rooms, setRooms] = useState<LobbyEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const load = () => {
    setRooms(null);
    setError(null);
    // ลบห้องค้าง (ไม่มีความเคลื่อนไหวเกิน 12 ชม.) ทำเบื้องหลัง ไม่รอ
    void sweepRooms();
    listRooms().then((list) => setRooms(list.filter((x) => !!x.team === team)), (e: Error) => {
      setRooms([]);
      setError(t('โหลดรายการห้องไม่ได้ ({error}) · ยังเข้าห้องด้วยรหัสได้', { error: e.message }));
    });
  };
  useEffect(load, []);
  return (
    <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center gap-4 px-16 py-5">
      <div className="flex w-full max-w-5xl items-center gap-3">
        <div className="flex flex-1 items-center gap-2 rounded-full border border-white/30 bg-slate-200/10 px-4">
          <svg viewBox="0 0 24 24" className="h-5 w-5 text-slate-300" fill="none" stroke="currentColor" strokeWidth="2.5">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-4-4" />
          </svg>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            onKeyDown={(e) => e.key === 'Enter' && code.length === 5 && onOpen(code)}
            maxLength={5}
            placeholder={t('ใส่รหัสห้อง (5 ตัว)')}
            className="flex-1 bg-transparent py-2.5 font-mono text-lg font-black tracking-[0.3em] text-white uppercase outline-none placeholder:font-sans placeholder:text-sm placeholder:tracking-normal placeholder:text-slate-400"
          />
          <button type="button" disabled={code.length !== 5} onClick={() => onOpen(code)} className="rounded-full bg-lime-300 px-4 py-1 text-sm font-black text-slate-950 disabled:opacity-30">
            {t('เข้า')}
          </button>
        </div>
        <button type="button" onClick={load} title={t('รีเฟรช')} className="flex h-11 w-16 items-center justify-center rounded-full border border-white/40 bg-black text-white hover:border-lime-300">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5" />
          </svg>
        </button>
      </div>
      {error && <div className="text-sm text-amber-300">{error}</div>}
      <div className="flex min-h-0 w-full max-w-5xl flex-1 flex-col gap-3 overflow-y-auto pr-1">
        {rooms === null && <div className="py-10 text-center text-slate-400">{t('กำลังโหลด…')}</div>}
        {rooms?.length === 0 && !error && <div className="py-10 text-center text-slate-400">{t('ยังไม่มีห้องที่เปิดอยู่ · ลองสร้างห้องเอง หรือใส่รหัสห้องจากเพื่อน')}</div>}
        {rooms?.map((r) => {
          const ok = compatibleVersion(r.version);
          return (
            <button
              key={r.code}
              type="button"
              onClick={() => (sfx('click'), onOpen(r.code))}
              className="group flex shrink-0 items-center gap-4 border-l-4 border-lime-300 bg-sky-950/70 px-5 py-3 text-left transition hover:bg-sky-900/80"
            >
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <div className="truncate text-lg font-black text-white">{r.name}</div>
                <div className="text-sm text-slate-300">
                  {t('เจ้าของห้อง: {host} · ความคิดเห็น: {comment}', { host: r.host, comment: r.comment ? t(r.comment) : t('ไม่มี') })}
                </div>
                <RoomRuleChips clock={r.clock} noBanlist={r.noBanlist} owned={r.owned} />
                {!ok && <div className="text-xs font-bold text-amber-300">{t('เวอร์ชันไม่ตรงกัน ({v}) เล่นด้วยกันไม่ได้', { v: showVersion(r.version) })}</div>}
              </div>
              <div className="flex flex-col items-end gap-0.5 text-sm text-slate-300">
                <span className="font-bold text-white">
                  {r.team ? '2VS2 · ' : ''}{t('คนในห้อง {n}/{max}', { n: r.count ?? 1, max: r.max ?? 2 })}
                </span>
                <span>{t('เปิดเมื่อ {time}', { time: timeText(r.createdAt) })}</span>
                <span className="font-mono text-xs text-slate-400">#{r.code}</span>
              </div>
              <span className="text-2xl text-slate-300 transition group-hover:translate-x-1">›</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** ผู้เล่นหนึ่งฝั่งในแถวของหน้าชมการดวล */
function WatchPlayer({ side, right }: { side: WatchEntry['p1']; right?: boolean }) {
  return (
    <div className={`flex min-w-0 flex-1 items-center gap-3 ${right ? '' : 'flex-row-reverse text-right'}`}>
      <Avatar name={side.name} avatar={side.avatar} size="sm" />
      <div className="min-w-0">
        <div className="truncate text-lg font-black text-white">{side.name}</div>
        {!!side.level && <div className="text-xs font-bold text-slate-400">Lv.{side.level}</div>}
      </div>
    </div>
  );
}

/** ชมการดวล: โต๊ะที่กำลังดวลอยู่ (Room Match ที่เปิดให้คนนอกชม) · แตะ = เข้าชมเลย ไม่ต้องเข้าห้อง */
function WatchPage() {
  const online = useGame((s) => s.online);
  const setScreen = useGame((s) => s.setScreen);
  const [list, setList] = useState<WatchEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  /** กำลังดูเฉพาะห้องตามรหัสนี้ (null = ทุกห้องในรายการ) */
  const [only, setOnly] = useState<string | null>(null);
  const [joining, setJoining] = useState<string | null>(null);
  // กดรีเฟรช/ค้นซ้อนกัน: ใช้ผลของครั้งล่าสุดเท่านั้น
  const seq = useRef(0);
  const load = (room: string | null) => {
    const n = ++seq.current;
    setOnly(room);
    setList(null);
    setError(null);
    (room ? watchableOf(room) : listWatchable()).then(
      (v) => n === seq.current && setList(v),
      (e: Error) => {
        if (n !== seq.current) return;
        setList([]);
        setError(room ? e.message : t('โหลดรายการไม่ได้ ({error})', { error: e.message }));
      },
    );
  };
  useEffect(() => {
    load(null);
    return () => void seq.current++;
  }, []);
  // เข้าห้องเกมแล้ว = ไปกระดาน
  const go = !!online?.spectator && online.status !== 'waiting';
  useEffect(() => {
    if (go) setScreen('game');
  }, [go, setScreen]);
  const watch = async (e: WatchEntry) => {
    if (joining) return;
    sfx('click');
    setJoining(e.game);
    const ok = await watchDuelGame(e);
    // เข้าไม่ได้ (จบไปแล้ว / เต็ม): โหลดรายการใหม่ให้ตรงกับตอนนี้
    if (!ok) {
      setJoining(null);
      load(only);
    }
  };
  return (
    <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center gap-4 px-16 py-5">
      <div className="flex w-full max-w-5xl items-center gap-3">
        <div className="flex flex-1 items-center gap-2 rounded-full border border-white/30 bg-slate-200/10 px-4">
          <input
            data-watch-code
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            onKeyDown={(e) => e.key === 'Enter' && code.length === 5 && load(code)}
            maxLength={5}
            placeholder={t('ใส่รหัสห้อง (5 ตัว)')}
            className="flex-1 bg-transparent py-2.5 font-mono text-lg font-black tracking-[0.3em] text-white uppercase outline-none placeholder:font-sans placeholder:text-sm placeholder:tracking-normal placeholder:text-slate-400"
          />
          <button type="button" disabled={code.length !== 5} onClick={() => load(code)} className="rounded-full bg-lime-300 px-4 py-1 text-sm font-black text-slate-950 disabled:opacity-30">
            {t('ค้นหา')}
          </button>
        </div>
        <button type="button" onClick={() => load(only)} title={t('รีเฟรช')} className="flex h-11 w-16 items-center justify-center rounded-full border border-white/40 bg-black text-white hover:border-lime-300">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5" />
          </svg>
        </button>
      </div>
      {only && (
        <div className="flex w-full max-w-5xl items-center gap-3 text-sm text-slate-300">
          <span>
            {t('ห้อง')} <b className="font-mono tracking-widest text-lime-300">{only}</b>
          </span>
          <button type="button" onClick={() => (setCode(''), load(null))} className="rounded-full border border-white/30 px-3 py-1 font-bold text-white hover:border-lime-300">
            {t('ดูทุกห้อง')}
          </button>
        </div>
      )}
      {error && <div className="text-sm text-amber-300">{error}</div>}
      <div className="flex min-h-0 w-full max-w-5xl flex-1 flex-col gap-3 overflow-y-auto pr-1">
        {list === null && <div className="py-10 text-center text-slate-400">{t('กำลังโหลด…')}</div>}
        {list?.length === 0 && !error && <div className="py-10 text-center text-slate-400">{only ? t('ห้องนี้ยังไม่มีโต๊ะที่กำลังดวล') : t('ตอนนี้ยังไม่มีการดวลที่เปิดให้ชม')}</div>}
        {list?.map((e) => {
          const full = e.watchers >= MAX_WATCHERS;
          return (
            <button
              key={e.game}
              type="button"
              data-watch-game={e.game}
              disabled={full || !!joining}
              onClick={() => void watch(e)}
              className="flex shrink-0 flex-col gap-2 border-l-4 border-sky-300 bg-sky-950/70 px-5 py-3 text-left transition enabled:hover:bg-sky-900/80 disabled:opacity-60"
            >
              <div className="flex w-full items-center gap-3 text-sm text-slate-300">
                <span className="truncate font-bold text-sky-200">{e.roomName}</span>
                <span className="shrink-0">{t('โต๊ะ {n}', { n: e.table })}</span>
                <RoomRuleChips clock={e.clock} noBanlist={e.noBanlist} owned={e.owned} />
                <span className="ml-auto shrink-0">{t('ผู้ชม {n}', { n: `${e.watchers}/${MAX_WATCHERS}` })}</span>
              </div>
              <div className="flex w-full items-center gap-5">
                <WatchPlayer side={e.p1} />
                <div className="flex w-28 shrink-0 flex-col items-center">
                  <span className="text-xl font-black text-amber-300">VS</span>
                  <span className="text-xs font-bold text-slate-300">{t('เทิร์น {n}', { n: e.turn })}</span>
                </div>
                <WatchPlayer side={e.p2} right />
                <span className={`w-28 shrink-0 text-right font-black ${full ? 'text-slate-400' : 'text-lime-300'}`}>{joining === e.game ? t('กำลังเข้า…') : full ? t('ผู้ชมเต็ม') : t('เข้าชม ›')}</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** ป้ายกติกาของห้อง: นาฬิกาจับเวลา / ไม่ใช้ Banlist / ใช้เฉพาะการ์ดที่มี (ไม่มีเลย = ไม่แสดง) */
function RoomRuleChips({ clock, noBanlist, owned }: { clock?: number; noBanlist?: boolean; owned?: boolean }) {
  if (!clock && !noBanlist && !owned) return null;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {!!clock && (
        <span data-room-clock className="rounded-full border border-sky-300/60 bg-sky-950/80 px-2 py-0.5 text-xs font-black text-sky-200">
          {t('จับเวลา {n} วิ', { n: clock })}
        </span>
      )}
      {noBanlist && (
        <span data-room-nobanlist className="rounded-full border border-amber-300/70 bg-amber-950/80 px-2 py-0.5 text-xs font-black text-amber-200">
          {t('ไม่ใช้ Banlist')}
        </span>
      )}
      {owned && (
        <span data-room-owned className="rounded-full border border-cyan-300/60 bg-cyan-950/80 px-2 py-0.5 text-xs font-black text-cyan-200">
          {t('ใช้เฉพาะการ์ดที่มี')}
        </span>
      )}
    </span>
  );
}

/** รูปโปรไฟล์ของสมาชิก · ไม่มี (เครื่องเวอร์ชันเก่า) = ตัวอักษรแรกของชื่อบนพื้นสีที่ได้จากชื่อ */
function Avatar({ name, avatar, size = 'md' }: { name: string; avatar?: string; size?: 'sm' | 'md' }) {
  if (avatar) return <AvatarImg cardNo={avatar} className={size === 'sm' ? 'h-8 w-8 shrink-0 rounded-full ring-1 ring-white/30' : 'h-full w-full'} />;
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) % 360;
  const letter = [...name.trim()][0]?.toUpperCase() ?? '?';
  return (
    <div
      className={`flex items-center justify-center font-black text-white ${size === 'sm' ? 'h-8 w-8 rounded-full text-sm' : 'h-full w-full text-4xl'}`}
      style={{ background: `linear-gradient(145deg, hsl(${h} 70% 50%), hsl(${(h + 50) % 360} 65% 28%))`, textShadow: '0 2px 6px rgba(0,0,0,0.5)' }}
    >
      {letter}
    </div>
  );
}

const HEX = 'polygon(25% 2%, 75% 2%, 100% 50%, 75% 98%, 25% 98%, 0 50%)';

/** ที่นั่งบนโต๊ะ: กดที่ว่างเพื่อนั่ง (ปุ่มลุกอยู่กลางโต๊ะ: ใหญ่พอสำหรับนิ้ว) */
function Seat({ name, avatar, me, ready, onSit, compact }: { compact?: boolean; name?: string; avatar?: string; me?: boolean; ready?: boolean; onSit?: () => void }) {
  const filled = !!name;
  return (
    <div className={`flex shrink-0 flex-col items-center ${compact ? 'w-24 gap-1' : 'w-36 gap-1.5'}`}>
      <button
        type="button"
        disabled={filled || !onSit}
        onClick={() => (sfx('click'), onSit?.())}
        title={filled ? name : t('กดเพื่อนั่งที่นี่')}
        className={`group relative ${compact ? 'h-[4.5rem] w-[5.25rem]' : 'h-24 w-28'} p-[3px] transition ${me ? 'bg-lime-300' : filled ? 'bg-slate-400' : 'bg-slate-600 enabled:hover:bg-lime-300'}`}
        style={{ clipPath: HEX }}
      >
        <div className="flex h-full w-full items-center justify-center overflow-hidden bg-slate-800" style={{ clipPath: HEX }}>
          {filled ? <Avatar name={name} avatar={avatar} /> : <span className="text-sm font-bold text-slate-400 group-enabled:group-hover:text-lime-300">{onSit ? t('นั่งที่นี่') : t('ว่าง')}</span>}
        </div>
      </button>
      <div className={`max-w-full truncate text-sm font-bold ${filled ? 'text-white' : 'text-slate-500'}`}>{name ?? t('ว่าง')}</div>
      <div className="flex h-5 items-center gap-1">
        {filled && <span className={`rounded px-1.5 text-[11px] font-black ${ready ? 'bg-lime-300 text-slate-950' : 'bg-slate-700 text-slate-300'}`}>{ready ? t('พร้อม') : t('ยังไม่พร้อม')}</span>}
      </div>
    </div>
  );
}

/** โต๊ะหนึ่งโต๊ะ: ที่นั่ง 2 ฝั่ง + ตรงกลาง (พร้อม / เข้าชมการดวล / รอ) */
function TableCard({ room, t: tid, uid, compact }: { room: DuelRoom; t: string; uid: string; /** ห้องหลายโต๊ะ: การ์ดโต๊ะเล็กลง วาง 2 คอลัมน์ */ compact?: boolean }) {
  const online = useGame((s) => s.online);
  const tb = room.tables?.[tid] ?? {};
  const keys = tableSeats(room);
  const team = !!room.meta.team;
  const mySeat = keys.find((k) => seatUid(room, tid, k) === uid) ?? null;
  const name = (u?: string) => (u ? room.members?.[u]?.name : undefined);
  const avatar = (u?: string) => (u ? room.members?.[u]?.avatar : undefined);
  const game = tb.game;
  const ready = (s: TableSeat) => !!tb.ready?.[s];
  const iAmReady = mySeat ? ready(mySeat) : false;
  // Team Battle: 3 คน = 1VS2 (ฝั่งที่ไม่มีคนที่สองเล่นคนเดียว) · 4 คน = 2VS2
  const players = tablePlayers(room, tid);
  const full = !!players;
  const allReady = !!players && players.every(ready);
  const solo = team && players?.length === 3 ? (players.filter((k) => k.startsWith('p1')).length === 1 ? t('ทีม A') : t('ทีม B')) : null;
  const starting = !!game && !!online && online.code === game && online.status === 'waiting';

  // ลุกจากที่นั่งของเรา (กดพร้อมแล้ว = ยกเลิกพร้อมก่อน)
  const stand = mySeat && !game && !iAmReady && (
    <button
      type="button"
      data-stand
      onClick={() => (sfx('click'), duelStand())}
      className="min-h-14 w-full rounded-xl border-2 border-white/30 bg-slate-900/85 px-2 text-base font-black text-slate-100 transition hover:border-rose-300 hover:text-rose-200"
    >
      {t('ลุกจากที่นั่ง')}
    </button>
  );

  let center: React.ReactNode;
  if (game && mySeat) {
    center = <div className="lobby-vs text-3xl font-black text-yellow-300 italic">{starting ? t('กำลังเริ่ม…') : t('กำลังดวล')}</div>;
  } else if (game) {
    center = (
      <button
        type="button"
        onClick={() => (sfx('click'), duelSpectate(tid))}
        className={`w-full rounded-xl border-2 border-sky-300/60 bg-black py-3 ${compact ? 'text-base' : 'text-xl'} font-black text-sky-200 transition hover:border-lime-300 hover:text-lime-300 hover:shadow-[0_0_24px_rgba(190,242,100,0.45)]`}
      >
        {t('เข้าชมการดวล')}
      </button>
    );
  } else if (full) {
    center = mySeat ? (
      <>
        <button
          type="button"
          onClick={() => (sfx('click'), duelReady(!iAmReady))}
          className={`w-full rounded-xl border-2 py-3 ${compact ? 'text-lg' : 'text-2xl tracking-widest'} font-black transition ${
            iAmReady ? 'border-lime-300 bg-lime-300 text-slate-950' : 'border-white/30 bg-black text-lime-300 hover:border-lime-300 hover:shadow-[0_0_24px_rgba(190,242,100,0.5)]'
          }`}
        >
          {iAmReady ? t('พร้อมแล้ว ✓') : t('พร้อม')}
        </button>
        {solo && (
          <div className="rounded bg-amber-400/15 px-2 py-0.5 text-xs font-black text-amber-200" title={t('ฝั่งที่เล่นคนเดียว: ไลฟ์ 10 · คอร์สเต็ป +2 · ดรอว์สเต็ปจั่ว 2 ใบ')}>
            1VS2 · {t('{team} เล่นคนเดียว (ไลฟ์ 10 · คอร์ +2 · จั่ว 2)', { team: solo })}
          </div>
        )}
        <div className="text-xs text-slate-300">{allReady ? t('กำลังเริ่มเกม…') : iAmReady ? t('รอคนอื่นกดพร้อม (กดอีกครั้งเพื่อยกเลิก)') : team ? t('กดพร้อมเมื่อเลือกเด็คเสร็จ · ทุกคนพร้อม = เริ่มดวล') : t('กดพร้อมเมื่อเลือกเด็คเสร็จ · ทั้งสองฝ่ายพร้อม = เริ่มดวล')}</div>
        {stand}
      </>
    ) : (
      <div className="text-sm text-slate-300">{allReady ? t('กำลังเริ่มเกม…') : t('รอผู้เล่นกดพร้อม…')}</div>
    );
  } else {
    center = (
      <>
        <div className="text-3xl font-black text-white/40 italic">VS</div>
        <div className="text-sm text-sky-200">{mySeat ? (team ? t('รอผู้เล่น (3 คน = 1VS2 · 4 คน = 2VS2)…') : t('รอคู่แข่งมานั่ง…')) : t('กดที่นั่งว่างเพื่อนั่ง')}</div>
        {stand}
      </>
    );
  }
  const canSit = !game;
  return (
    <div className="shrink-0 overflow-hidden rounded-lg bg-slate-800/60 shadow-xl">
      <div className="flex items-center justify-between bg-slate-200 px-5 py-1.5 font-black text-slate-900">
        <span>{t('โต๊ะ {n}', { n: tid })}</span>
        {game && <span className="text-xs font-bold text-rose-600">{t('● กำลังดวล')}</span>}
      </div>
      <div className={`flex items-center justify-center ${compact ? 'gap-2 px-3 py-3' : 'gap-8 px-6 py-4'}`}>
        {(['p1', 'p2'] as const).map((side, i) => {
          const seats = keys.filter((k) => k.startsWith(side));
          const col = (
            <div key={side} className="flex flex-col items-center gap-1">
              {team && <div className={`text-xs font-black tracking-widest ${side === 'p1' ? 'text-sky-300' : 'text-rose-300'}`}>{side === 'p1' ? t('ทีม A') : t('ทีม B')}</div>}
              <div className="flex gap-2">
                {seats.map((k) => {
                  const u = seatUid(room, tid, k);
                  return <Seat key={k} compact={compact} name={name(u)} avatar={avatar(u)} me={mySeat === k} ready={ready(k)} onSit={canSit ? () => duelSit(tid, k) : undefined} />;
                })}
              </div>
            </div>
          );
          return i === 0 ? (
            col
          ) : (
            <div key="rest" className="contents">
              <div className={`flex flex-col items-center gap-2 text-center ${compact ? 'min-w-0 flex-1' : 'w-64'}`}>{center}</div>
              {col}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** ข้อมูลห้องบนแถบบนสุด: ชื่อห้อง รหัส จำนวนคน ผู้ชม กติกา */
function RoomHead({ room, code }: { room: DuelRoom; code: string }) {
  const members = Object.keys(room.members ?? {});
  const seated = new Set(tableIds(room).flatMap((id) => tableSeats(room).map((p) => seatUid(room, id, p)).filter((x): x is string => !!x)));
  return (
    <div data-room-head className="flex min-w-0 items-center gap-6 text-sm whitespace-nowrap text-slate-200">
      <span className="min-w-0 truncate text-lg font-black text-white" title={room.meta.name}>{room.meta.name}</span>
      <span className="shrink-0">
        {t('รหัสห้อง')} <b className="font-mono tracking-widest text-lime-300">{code}</b>
      </span>
      <span className="shrink-0">{t('คนในห้อง {n}/{max}', { n: members.length, max: room.meta.max })}</span>
      <span className="shrink-0">{t('ผู้ชม {n}', { n: members.filter((u) => !seated.has(u)).length })}</span>
      <span className="shrink-0">
        <RoomRuleChips clock={room.meta.clock} noBanlist={room.meta.noBanlist} owned={room.meta.owned} />
      </span>
    </div>
  );
}

/** หน้าห้อง: โต๊ะทั้งหมด + เมนูห้อง + กล่องเด็ค */
function RoomView({ deck, setDeck }: { deck: DeckId; setDeck: (id: DeckId) => void }) {
  const duel = useGame((s) => s.duel)!;
  const online = useGame((s) => s.online);
  const setScreen = useGame((s) => s.setScreen);
  const [copied, setCopied] = useState(false);
  const [details, setDetails] = useState(false);
  const [friends, setFriends] = useState(false);
  const room = duel.room;
  const uid = duel.uid;
  // เกมของโต๊ะเราเริ่มแล้ว / กดเข้าชม: เข้ากระดานเมื่อพร้อม
  useLoadCollection();
  const go = !!online && online.status !== 'waiting';
  useEffect(() => {
    if (!go) return;
    const t = setTimeout(() => setScreen('game'), online?.spectator ? 0 : 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [go, setScreen]);
  // กลับมาจากหน้าจัดเด็ค: ส่งเด็คที่แก้แล้วขึ้นห้อง
  useEffect(() => {
    if (!room || !resyncDeck) return;
    resyncDeck = false;
    duelSetDeck(deck);
  }, [room, deck]);

  if (!room) return <div className="relative z-10 flex flex-1 items-center justify-center text-slate-300">{t('กำลังโหลดห้อง {code}…', { code: duel.code })}</div>;

  const members = Object.entries(room.members ?? {}).sort((a, b) => a[1].joinedAt - b[1].joinedAt);
  const mine = seatOf(room, uid);
  const myTable = mine ? room.tables?.[mine.t] : undefined;
  const locked = !!myTable?.game ? t('กำลังดวลอยู่ เปลี่ยนเด็คไม่ได้') : mine && myTable?.ready?.[mine.seat] ? t('กดยกเลิก "พร้อม" ก่อนเปลี่ยนเด็ค') : undefined;
  const host = room.host === uid;
  const manyTables = !room.meta.team && room.meta.tables > 3;

  const menu = (icon: IconName, label: string, onClick: () => void, danger?: boolean) => (
    <button
      type="button"
      onClick={() => (sfx('click'), onClick())}
      className={`flex shrink-0 items-center gap-3 border border-white/40 bg-black px-5 py-3 text-left font-bold transition hover:border-lime-300 [@media(max-height:800px)]:px-3 [@media(max-height:800px)]:text-sm ${danger ? 'text-rose-400' : 'text-white'}`}
    >
      <Icon name={icon} className={`text-2xl ${danger ? '' : 'text-sky-300'}`} />
      <span className="min-w-0 flex-1">{label}</span>
      <span className="text-slate-400 [@media(max-height:800px)]:hidden">›</span>
    </button>
  );

  return (
    <div className="relative z-10 flex min-h-0 flex-1 flex-col">
      {!deckPlayable(deck, !!room.meta.noBanlist) && (
        <div className="mx-16 mt-2 rounded-lg border border-rose-400/60 bg-rose-950/80 px-4 py-2 text-sm font-bold text-rose-100">
          {t('เด็คที่เลือกผิดกติกาของห้องนี้ (Banlist) · เปลี่ยนเด็คก่อนกดพร้อม')}
        </div>
      )}
      {room.meta.owned && <MissingCards entries={deckInfo(deck).entries} note={t('ห้องนี้ใช้ได้เฉพาะการ์ดที่มี')} className="mx-16 mt-2" />}
      <div className="flex min-h-0 flex-1 gap-10 px-16 py-4">
        <div className={manyTables ? 'grid min-h-0 flex-1 auto-rows-max grid-cols-2 content-start gap-3 overflow-y-auto pr-1' : 'flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1'}>
          {tableIds(room).map((t) => (
            <TableCard key={t} room={room} t={t} uid={uid} compact={manyTables} />
          ))}
        </div>
        <div className="flex min-h-0 w-[22rem] shrink-0 flex-col gap-3 overflow-y-auto">
          {/* จอเตี้ย (มือถือ / โน้ตบุ๊ก): ปุ่ม 2×2 ไม่งั้นกล่องเด็คตกขอบจอ */}
          <div className="flex shrink-0 flex-col gap-3 [@media(max-height:800px)]:grid [@media(max-height:800px)]:grid-cols-2 [@media(max-height:800px)]:gap-2">
          {menu('log', details ? t('ซ่อนรายละเอียดห้อง') : t('รายละเอียดห้อง / สมาชิก'), () => setDetails((v) => !v))}
          {details && (
            <div className="order-last col-span-2 flex max-h-64 flex-col gap-2 overflow-y-auto rounded-lg border border-white/10 bg-black/70 p-3 [@media(min-height:801px)]:order-none text-sm text-slate-300">
              <div>{t('ความคิดเห็น: {comment}', { comment: room.meta.comment ? t(room.meta.comment) : t('ไม่มี') })}</div>
              <div>
                {t('เปิดเมื่อ {time}', { time: timeText(room.meta.createdAt) })} · {room.meta.listed ? t('แสดงในรายการห้อง') : t('เข้าด้วยรหัสเท่านั้น')} · {t('ผ่าน {via}', { via: t(onlineVia) })}
              </div>
              <div className="mt-1 text-xs font-bold text-sky-300">{t('สมาชิก')}</div>
              {members.map(([u, m]) => {
                const s = seatOf(room, u);
                return (
                  <div key={u} className={`flex items-center gap-2 ${m.away ? 'opacity-50' : ''}`}>
                    <Avatar name={m.name} avatar={m.avatar} size="sm" />
                    <span className="min-w-0 flex-1 truncate font-bold text-white">
                      {m.name}
                      {u === uid && <span className="ml-1 text-lime-300">{t('(คุณ)')}</span>}
                    </span>
                    <AddFriendButton uid={u} name={m.name} />
                    <span className="text-xs text-slate-400">{u === room.host ? `${t('เจ้าของห้อง')} · ` : ''}{s ? t('โต๊ะ {n}', { n: s.t }) : t('ผู้ชม')}{m.away ? ` · ${t('หลุด')}` : ''}</span>
                  </div>
                );
              })}
            </div>
          )}
          {menu(copied ? 'check' : 'copy', copied ? t('คัดลอกรหัสห้องแล้ว ✓') : t('คัดลอกรหัสห้อง (ส่งให้เพื่อน)'), () => {
            void navigator.clipboard?.writeText(duel.code).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            });
          })}
          {onlineAvailable && menu('invite', t('ชวนเพื่อนเข้าห้อง'), () => setFriends(true))}
          {friends && <FriendsPanel onClose={() => setFriends(false)} />}
          {menu('exit', host ? t('ยุบห้อง') : t('ออกจากห้อง'), () => void askConfirm(host ? t('ยุบห้องนี้? (ทุกคนจะถูกพาออก)') : t('ออกจากห้อง?'), { confirm: host ? t('ยุบห้อง') : t('ออกจากห้อง'), danger: host }).then((ok) => { if (ok) void duelLeave(); }), true)}
          </div>
          <RoomChat code={duel.code} uid={uid} />
          <div className="shrink-0">
            <DeckCard
              row
              deck={deck}
              lockedReason={locked}
              onChange={(id) => {
                setDeck(id);
                duelSetDeck(id);
              }}
              onEdit={() => {
                resyncDeck = true;
                openDeckScreen(deck, 'builder');
              }}
              onView={() => openDeckScreen(deck, 'decks')}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

/** แชตในห้องดวล: ทุกคนในห้อง (ผู้เล่น/ผู้ชม) คุยกันได้ · Enter = ส่ง */
function RoomChat({ code, uid }: { code: string; uid: string }) {
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [text, setText] = useState('');
  const list = useRef<HTMLDivElement>(null);
  const seen = useRef(0);
  useEffect(() => watchDuelChat(code, setMsgs), [code]);
  useEffect(() => {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
    // เสียงเบา ๆ เมื่อมีข้อความใหม่จากคนอื่น (ไม่นับตอนโหลดครั้งแรก)
    if (seen.current && msgs.length > seen.current && msgs.at(-1)?.uid !== uid) sfx('hover');
    seen.current = msgs.length;
  }, [msgs, uid]);
  const send = () => {
    if (!text.trim()) return;
    duelChatSend(text);
    setText('');
  };
  return (
    <div className="flex min-h-40 flex-[1_0_10rem] flex-col overflow-hidden rounded-lg border border-white/15 bg-black/60">
      <div className="border-b border-white/10 px-3 py-1.5 text-xs font-bold tracking-wider text-sky-300">{t('แชตในห้อง')}</div>
      <div ref={list} className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto px-3 py-2 text-sm">
        {msgs.length === 0 && <div className="m-auto text-xs text-slate-500">{t('ยังไม่มีข้อความ · ทักทายเพื่อนในห้องได้เลย')}</div>}
        {msgs.map((m) => (
          <div key={`${m.at}-${m.uid}`} className={`flex items-start gap-2 ${m.uid === uid ? 'flex-row-reverse text-right' : ''}`}>
            <Avatar name={m.name} avatar={m.avatar} size="sm" />
            <div className="min-w-0">
              <div className="text-[10px] text-slate-400">
                {m.uid === uid ? t('คุณ') : m.name} · {new Date(m.at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}
              </div>
              <div className={`inline-block max-w-full rounded-lg px-2 py-1 break-words whitespace-pre-wrap ${m.uid === uid ? 'bg-lime-300/20 text-lime-50' : 'bg-slate-700/70 text-slate-100'}`}>{m.text}</div>
            </div>
          </div>
        ))}
      </div>
      <div className="flex gap-1.5 border-t border-white/10 p-2">
        <input
          value={text}
          maxLength={CHAT_MAX}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
          placeholder={t('พิมพ์ข้อความ…')}
          className="min-w-0 flex-1 rounded bg-slate-900 px-2 py-1.5 text-sm text-white ring-1 ring-slate-600 focus:ring-lime-300 focus:outline-none"
        />
        <button type="button" onClick={send} disabled={!text.trim()} className="rounded bg-lime-300 px-3 text-sm font-black text-slate-900 disabled:opacity-40">
          {t('ส่ง')}
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- หน้าหลักของ DUEL

export function Lobby() {
  const duel = useGame((s) => s.duel);
  const online = useGame((s) => s.online);
  const setScreen = useGame((s) => s.setScreen);
  const [view, setViewState] = useState<View>(lastView);
  const setView = (v: View) => {
    lastView = v;
    setViewState(v);
  };
  const [roomMatch, setRoomMatch] = useState(false);
  const [team, setTeamState] = useState(lastTeam);
  const setTeam = (v: boolean) => {
    lastTeam = v;
    setTeamState(v);
  };
  const [deck, setDeck, deckSwapped, keepDeck] = useLobbyDeck();
  const casual = useGame((s) => s.casual);

  // อยู่ในห้องดวลแล้ว (สร้าง / เข้า / กลับมาจากกระดาน): แสดงหน้าห้อง
  // กำลังหาคู่ Casual Match (กลับมาจากหน้าอื่น) = หน้า Casual Match
  const current: View = duel ? { kind: 'room', code: duel.code } : casual ? { kind: casual.ranked ? 'ranked' : 'casual' } : view.kind === 'room' ? { kind: 'list' } : view;
  const deckRecord = current.kind === 'casualDeck' ? casualHistory().find((r) => r.id === current.id) : undefined;
  const back = () => {
    if (online && online.status !== 'waiting') return setScreen('game');
    if (duel) {
      const host = duel.room?.host === duel.uid;
      void askConfirm(host ? t('ยุบห้องนี้? (ทุกคนจะถูกพาออก)') : t('ออกจากห้อง?'), { confirm: host ? t('ยุบห้อง') : t('ออกจากห้อง'), danger: host }).then((ok) => {
        if (!ok) return;
        void duelLeave();
        setView({ kind: 'list' });
      });
      return;
    }
    // กำลังเข้าชมค้างอยู่ (ห้องเกมยังไม่ตอบ) = ยกเลิก
    if (online?.spectator) useGame.getState().onlineLeave();
    if (current.kind === 'menu') return setScreen('home');
    // ประวัติเปิดจากหน้า Ranked = กลับไปหน้า Ranked (ผู้เล่นรายงาน: เคยเด้งไปหน้า Casual)
    if (current.kind === 'casualHistory') return setView({ kind: current.from ?? 'casual' });
    if (current.kind === 'rankTop') return setView({ kind: 'ranked' });
    if (current.kind === 'casualDeck') return setView({ kind: 'casualHistory', ...(current.from ? { from: current.from } : {}), ...(current.tab ? { tab: current.tab } : {}) });
    if (current.kind === 'casual' || current.kind === 'ranked') {
      if (casual?.status === 'searching') casualCancel();
      return setView({ kind: 'menu' });
    }
    setView({ kind: 'menu' });
    setRoomMatch(true);
  };
  const roomTeam = duel?.room ? !!duel.room.meta.team : team;
  const title = {
    menu: ['DUEL MENU', t('เมนูการดวล')],
    create: [team ? 'CREATE TEAM ROOM' : 'CREATE ROOM', team ? t('สร้างห้อง Team Battle') : t('สร้างห้อง')],
    list: [team ? 'TEAM BATTLE' : 'ROOM LIST', team ? t('รายการห้อง Team Battle') : t('รายการห้อง')],
    room: [roomTeam ? 'TEAM BATTLE' : 'ROOM MATCH', roomTeam ? t('ห้อง Team Battle (2VS2)') : t('ห้องดวล')],
    watch: ['WATCH DUELS', t('ชมการดวล')],
    casual: ['CASUAL MATCH', t('จับคู่ดวลอัตโนมัติ')],
    ranked: ['RANKED DUEL', t('ดวลจัดอันดับ')],
    rankTop: ['RANKING', t('อันดับ Top 100')],
    casualHistory: ['DUEL HISTORY', t('ประวัติการดวล')],
    casualDeck: ['OPPONENT DECK', deckRecord ? t('เด็คของ {name}', { name: deckRecord.opponent }) : t('เด็คคู่แข่ง')],
  }[current.kind];

  return (
    <div className="game-bg relative flex h-screen min-w-[1200px] flex-col overflow-hidden">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-1/4 left-[46%] h-[150%] w-72 rotate-[28deg] bg-gradient-to-b from-sky-400/0 via-sky-400/10 to-sky-400/0" />
        <div className="absolute -top-1/4 left-[56%] h-[150%] w-10 rotate-[28deg] bg-gradient-to-b from-indigo-400/0 via-indigo-400/15 to-indigo-400/0" />
      </div>
      <TopBar sub={title[1]!} title={title[0]!} onBack={back} right={current.kind === 'room' && duel?.room ? <RoomHead room={duel.room} code={duel.code} /> : undefined} />
      {deckSwapped && (
        <div data-deck-swapped className="relative z-10 mx-16 mt-4 flex items-center gap-4 rounded-lg border border-amber-300/60 bg-amber-950/80 px-4 py-2.5 text-sm font-semibold text-amber-100">
          <span className="min-w-0 flex-1">{t('เด็คที่เลือกไว้ใช้ไม่ได้แล้ว (ถูกลบหรือผิดกติกา) · ตอนนี้ใช้ "{deck}" แทน', { deck: deckInfo(deck).label })}</span>
          <button type="button" onClick={() => openDeckScreen(deck, 'decks')} className="shrink-0 rounded-md bg-amber-300 px-3 py-1.5 font-bold text-slate-900 hover:bg-amber-200">
            {t('เลือกเด็คอื่น')}
          </button>
          <button type="button" onClick={keepDeck} className="shrink-0 rounded-md border border-amber-200/50 px-3 py-1.5 hover:bg-white/10">
            {t('ใช้เด็คนี้')}
          </button>
        </div>
      )}
      {!onlineAvailable ? (
        <div className="flex flex-1 items-center justify-center text-amber-300">{t('ยังไม่ได้ตั้งค่า Firebase (apps/web/.env.local)')}</div>
      ) : current.kind === 'menu' ? (
        <DuelMenu onRoom={() => (setTeam(false), setRoomMatch(true))} onTeam={() => (setTeam(true), setRoomMatch(true))} onCasual={() => setView({ kind: 'casual' })} onRanked={() => setView({ kind: 'ranked' })} />
      ) : current.kind === 'create' ? (
        <CreateRoom key={String(team)} deck={deck} team={team} />
      ) : current.kind === 'casual' || current.kind === 'ranked' ? (
        <CasualPage key={current.kind} ranked={current.kind === 'ranked'} deck={deck} onHistory={() => setView(current.kind === 'ranked' ? { kind: 'casualHistory', from: 'ranked' } : { kind: 'casualHistory' })} onTop={() => setView({ kind: 'rankTop' })} />
      ) : current.kind === 'rankTop' ? (
        <LeaderboardPage />
      ) : current.kind === 'casualHistory' ? (
        <CasualHistoryPage initial={current.tab ?? (current.from === 'ranked' ? 'ranked' : 'casual')} onDeck={(id, tab) => setView({ kind: 'casualDeck', id, tab, ...(current.from ? { from: current.from } : {}) })} />
      ) : current.kind === 'casualDeck' ? (
        <OpponentDeck record={deckRecord} />
      ) : current.kind === 'watch' ? (
        <WatchPage />
      ) : current.kind === 'list' ? (
        <RoomList key={String(team)} onOpen={(code) => void duelJoin(code, deck)} team={team} />
      ) : (
        <RoomView deck={deck} setDeck={setDeck} />
      )}
      {roomMatch && !duel && (
        <RoomMatch
          team={team}
          onClose={() => setRoomMatch(false)}
          onCreate={() => (setRoomMatch(false), setView({ kind: 'create' }))}
          onEnter={() => (setRoomMatch(false), setView({ kind: 'list' }))}
          onWatch={() => (setRoomMatch(false), setView({ kind: 'watch' }))}
        />
      )}
    </div>
  );
}

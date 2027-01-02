import { FriendsButton } from '../components/Friends';
import { rarityOf, type CardDef } from '@bs/cards';
import type { SymbolColor } from '@bs/cards';
import { browserKind, useInstall } from '../pwa';
import { VersionBadge } from '../components/Updates';
import { OnlineCount } from '../components/OnlineCount';
import { BetaBadge } from '../components/Beta';
import { CHANGELOG } from '../changelog';
import { SettingsDialog } from '../components/SettingsDialog';
import { Icon } from '../components/Icon';
import { useEffect, useMemo, useState } from 'react';
import { DISCORD_ICON, cardArt } from '../assets';
import { BTN } from '../components/Modal';
import { setSfx, sfx, sfxSettings } from '../sfx';
import { DECKS, db, onlineAvailable, useGame, type DeckId, playableDecks } from '../store';
import { deckInfo } from '../decks';
import { playerId, useAccount } from '../account/account';
import { AccountDialog, AvatarImg } from '../components/AccountDialog';
import { MyLevel } from '../components/LevelBadge';
import { RankMedal, rankName, useMyRankPts } from '../components/RankMedal';
import { TutorialMenu, TutorialWelcome } from '../tutorial/TutorialMenu';
import { useTutorial } from '../tutorial/tutorial';
import { LESSONS } from '../tutorial/lessons';
import { startVsBot } from '../bot/vsBot';
import { CardArt, DeckTile, GLOW, deckColor, deckCover, deckSize } from './shared';
import { NEW_BOXES } from '../newCards';
import { CardDetail } from '../components/CardDetail';
import { createPortal } from 'react-dom';
import { portalRoot } from '../portal';
import { ReportButton } from '../components/ReportDialog';
import { t } from '../i18n';
import { cardName } from '../i18n/cards';
import { loadShowcase, setShowcasePos, showcasePos, showcaseSets } from '../showcase';
import { packsOn, useCollection } from '../packs/collection';
import { MailButton } from '../packs/MailUi';
import { LoginBonusPopup, MissionStrip, useClaimable } from '../packs/MissionUi';
import { useLoadCollection, WalletBar } from '../packs/PackUi';
import { seasonEnd, seasonOf } from '../ranked/rank';
import { openRankedNext } from './Lobby';
import { packLabEnabled } from '../packs/lab';

/** ช่องทางคอมมูนิตี้ของเกม (Discord) */
export const COMMUNITY_URL = 'https://discord.gg/8PASnBSGdm';

/** ภาพการ์ดคู่ลอยทางขวา: สลับชุดทุก 7 วินาที
 * วาดแค่ชุดที่แสดง + ชุดที่กำลังจางออก (เดิมวาดทุกชุดแล้วซ่อนด้วย opacity: ภาพเต็ม X-Rare ทุกใบถูกถอดรหัสค้างในหน่วยความจำ
 * + แสงเบลอ/แอนิเมชันของทุกชุดวิ่งตลอด = หน้าหลักหนักมากบนมือถือ) */
function Showcase() {
  const pairs = showcaseSets();
  const [i, setI] = useState(showcasePos);
  const [prev, setPrev] = useState<number | null>(null);
  // ชุดแรก: ภาพเต็มยังไม่มา = แสดงภาพย่อไปก่อน · ยังไม่มีอะไรมาเลย = รอ (ไม่แสดงการ์ดว่าง)
  const [art, setArt] = useState<'none' | 'thumb' | 'full'>('none');
  useEffect(() => {
    let live = true;
    const first = showcasePos();
    void loadShowcase(first).then(() => live && setArt('full'));
    void loadShowcase(first, true).then(() => live && setArt((x) => (x === 'none' ? 'thumb' : x)));
    return () => {
      live = false;
    };
  }, []);
  // ครบ 7 วินาทีแล้วสลับ เมื่อภาพของชุดถัดไปโหลดครบเท่านั้น (เน็ตช้า = ค้างชุดเดิมไว้ก่อน)
  useEffect(() => {
    if (art !== 'full' || pairs.length < 2) return;
    let live = true;
    const next = (i + 1) % pairs.length;
    const loaded = loadShowcase(next);
    setShowcasePos(next);
    const t = setTimeout(() => {
      void loaded.then(() => {
        if (!live) return;
        setPrev(i);
        setI(next);
      });
    }, 7000);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [i, art, pairs.length]);
  // ชุดเดิมจางออกจบแล้ว: เอาออกจากหน้า
  useEffect(() => {
    if (prev === null) return;
    const t = setTimeout(() => setPrev(null), 1000);
    return () => clearTimeout(t);
  }, [prev, i]);
  const shown = art === 'none' ? [] : prev !== null && prev !== i ? [prev, i] : [i];
  const thumb = art === 'thumb';
  return (
    <div className="pointer-events-none absolute inset-y-0 right-0 w-[62%]">
      {shown.map((k) => {
        const pair = pairs[k]!;
        // ใบกลาง (ด้านหน้า) = ใบแรก · ซ้าย/ขวาเอียงอยู่ด้านหลัง · แสงหลังการ์ดตามสีใบกลาง
        const glow = GLOW[db.get(pair[0]!).colors[0] ?? 'blue'] ?? GLOW.blue!;
        const side = (no: string | undefined, pos: string, rot: string, delay: string) =>
          no && (
            <div className={`absolute top-[51%] ${pos} w-[min(19vw,40vh)] -translate-y-1/2`} style={{ animation: 'home-float 7s ease-in-out infinite', animationDelay: delay }}>
              <CardArt cardNo={no} thumb={thumb} className={`w-full ${rot} opacity-90 shadow-[0_30px_60px_rgba(0,0,0,0.7)]`} />
            </div>
          );
        const on = k === i;
        return (
          <div key={k} className="absolute inset-0" style={{ animation: `${on ? 'showcase-in' : 'showcase-out'} 1s ease both` }}>
            {/* แสงหลังการ์ด */}
            <div className="absolute top-1/2 left-[55%] h-[70vh] w-[70vh] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl" style={{ background: `radial-gradient(circle, ${glow}66, transparent 65%)` }} />
            {side(pair[1], 'left-[8%]', 'rotate-[-12deg]', '-2s')}
            {side(pair[2], 'left-[62%]', 'rotate-[12deg]', '-4s')}
            {/* ขนาดตามทั้งกว้างและสูงของจอ (จอสูง = การ์ดใหญ่ขึ้น) · กึ่งกลางแนวตั้ง (เจ้าของโปรเจกต์: จอสูงเหลือที่ว่างด้านล่าง) */}
            <div className="absolute top-[50.5%] left-[33%] w-[min(24vw,50vh)] -translate-y-1/2" style={{ animation: 'home-float 6s ease-in-out infinite' }}>
              <CardArt cardNo={pair[0]!} thumb={thumb} className="w-full shadow-[0_40px_80px_rgba(0,0,0,0.75)] ring-2 ring-white/20" />
              <div className="absolute inset-0 overflow-hidden rounded-xl">
                <div className="absolute inset-y-0 -left-1/2 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent" style={{ animation: 'home-sheen 5s ease-in-out infinite' }} />
              </div>
            </div>
          </div>
        );
      })}
      {/* ชื่อการ์ดที่แสดง (X-RARE · ชื่อ 3 ใบ) มุมขวาล่าง: เอาออก (เจ้าของโปรเจกต์ 2026-12-24) */}
    </div>
  );
}

/** ป้ายโปรไฟล์มุมซ้ายบน: ทั้งป้ายเป็นปุ่มเดียว เปิดหน้าบัญชี (แก้ชื่อ / รูป / ออกจากระบบ ที่นั่นที่เดียว) */
function ProfilePlate() {
  const name = useGame((s) => s.playerName);
  const [accountOpen, setAccountOpen] = useState(false);
  const { user, avatar: picked } = useAccount();
  const fallback = deckCover('sd02');
  const avatar = picked || fallback;
  return (
    <>
      {accountOpen && <AccountDialog onClose={() => setAccountOpen(false)} fallbackAvatar={fallback} />}
      <button
        type="button"
        onClick={() => (sfx('click'), setAccountOpen(true))}
        title={t('บัญชีของฉัน')}
        className="group flex items-center gap-3 self-start rounded-r-2xl border border-l-0 border-sky-300/30 bg-gradient-to-r from-slate-950/95 to-slate-900/70 py-2 pr-6 pl-5 text-left shadow-[0_0_24px_rgba(56,189,248,0.15)] backdrop-blur transition hover:border-sky-300/60 hover:shadow-[0_0_28px_rgba(56,189,248,0.3)]"
      >
        <AvatarImg cardNo={avatar} className="h-14 w-14 shrink-0 rounded-xl ring-2 ring-yellow-300/80 shadow-[0_0_14px_rgba(250,204,21,0.4)] transition group-hover:brightness-110" />
        <span className="min-w-0">
          <span className="block max-w-56 truncate text-lg font-black text-white">{name}</span>
          <span className="block text-xs tracking-wider text-sky-200/70">Player ID: {user ? playerId(user.uid) : '---'}</span>
          <MyLevel />
        </span>
        <MyRankMedal />
      </button>
    </>
  );
}

/** รายการเมนูตัวใหญ่ */
function MenuItem({ title, sub, onClick, big, disabled, badge, alert }: { title: string; sub: string; onClick: () => void; big?: boolean; disabled?: boolean; badge?: string; alert?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        sfx('click');
        onClick();
      }}
      onMouseEnter={() => !disabled && sfx('hover')}
      className="group relative flex items-baseline gap-4 self-start py-1 text-left transition disabled:cursor-not-allowed disabled:opacity-40"
    >
      <span className="absolute top-1/2 -left-6 h-[70%] w-1.5 -translate-y-1/2 rounded-full bg-gradient-to-b from-yellow-200 to-amber-500 shadow-[0_0_12px_rgba(250,204,21,0.8)] transition-all group-hover:-left-8 group-hover:h-full group-disabled:opacity-0" />
      <span
        className={`bg-gradient-to-r from-white via-sky-100 to-sky-300 bg-clip-text font-black tracking-wide text-transparent italic transition group-hover:translate-x-2 group-hover:from-yellow-100 group-hover:to-amber-400 ${
          big ? 'text-7xl' : 'text-4xl'
        }`}
        style={{ fontFamily: "'Segoe UI', system-ui, sans-serif" }}
      >
        {title}
      </span>
      {/* มีของรอรับในเมนูนี้ */}
      {alert && <span data-menu-alert className="-ml-2 flex h-5 w-5 shrink-0 items-center justify-center self-start rounded-full bg-rose-500 text-xs font-black text-white">!</span>}
      <span className="text-sm text-slate-300 transition group-hover:translate-x-2 group-hover:text-white">{sub}</span>
      {badge && <span className="rounded bg-rose-500 px-1.5 py-0.5 text-[10px] font-black text-white">{badge}</span>}
    </button>
  );
}

/** สไลด์ของแบนเนอร์ข่าวสาร · open = แตะสไลด์เพื่อดูรายการการ์ดเหล่านี้ */
type NewsSlide = { key: string; tag: string; tagClass: string; title: string; sub: string; glow: string; cards: string[]; open?: { title: string; cardNos: string[] } };

const rankOf = (c: CardDef) => rarityOf(c.rarity)?.rank ?? 0;
/** การ์ดเด่น: ระดับสูงก่อน แล้วตามรหัส · เฉพาะใบที่มีภาพ */
const highlightsOf = (cardNos: string[], n = 3) =>
  cardNos
    .filter((no) => db.find(no) && cardArt(no))
    .map((no) => db.get(no))
    .sort((a, b) => rankOf(b) - rankOf(a) || a.cardNo.localeCompare(b.cardNo))
    .slice(0, n)
    .map((c) => c.cardNo);

/**
 * ชุดการ์ดที่เพิ่งเปิดให้เล่น (NEW_BOXES ใน newCards.ts): สไลด์ละชุด · การ์ดเด่น 3 ใบ (ระดับสูงก่อน) · แตะ = ดูการ์ดทั้งชุด
 * (เจ้าของโปรเจกต์ 86.8.0: ทำป้ายข่าวทุก Box ทั้ง BS และ SD · เดิม = ชุด BS ล่าสุดชุดเดียว แยกแท็บตามสี)
 */
function useNewBoxes(): { set: string; title: string; total: number; highlights: string[]; all: string[]; color: SymbolColor }[] {
  return useMemo(
    () =>
      NEW_BOXES.map((b) => {
        // ไม่นับใบต่างอาร์ต (รหัสต่อท้าย -2)
        const cards = db.all().filter((c) => c.set === b.set && !/-\d+$/.test(c.cardNo.slice(c.cardNo.indexOf('-') + 1)));
        const colorCount = new Map<SymbolColor, number>();
        for (const c of cards) colorCount.set(c.colors[0] as SymbolColor, (colorCount.get(c.colors[0] as SymbolColor) ?? 0) + 1);
        const color = [...colorCount.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] ?? 'blue';
        return { ...b, total: cards.length, highlights: highlightsOf(cards.map((c) => c.cardNo)), all: cards.map((c) => c.cardNo), color };
      }).filter((b) => b.total > 0),
    [],
  );
}

/** แบนเนอร์ข่าวสารมุมซ้ายล่าง: อัปเดตล่าสุด / ชุดการ์ด 3 ชุดล่าสุด (สไลด์ละชุด) / Starter Deck (หมุนเอง หยุดเมื่อชี้ หรือกดลูกศร/จุด) */
function NewsBanner() {
  const boxes = useNewBoxes();
  const starters = (Object.keys(DECKS) as DeckId[]).filter((id) => id.startsWith('sd'));
  const latest = CHANGELOG[0]!;
  const slides: NewsSlide[] = [
    {
      key: 'update',
      tag: t('อัปเดต'),
      tagClass: 'from-sky-300 to-sky-500',
      title: t('เวอร์ชัน {v}', { v: latest.version }),
      sub: latest.items[0] ?? '',
      glow: '#38bdf8',
      cards: [],
    },
    // ชุดการ์ดที่เพิ่งเปิดให้เล่น: สไลด์ละ Box (BS / SD)
    ...boxes.map((b) => ({
      key: `box-${b.set}`,
      tag: b.title.startsWith('Starter') ? t('STARTER DECK ใหม่') : t('ชุดการ์ดใหม่'),
      tagClass: b.title.startsWith('Starter') ? 'from-amber-300 to-orange-500' : 'from-fuchsia-400 to-rose-500',
      title: b.title,
      sub: `${t('การ์ด {n} ใบ เล่นได้แล้ว', { n: b.total })}${b.highlights[0] ? ` · ${t('การ์ดเด่น {name}', { name: cardName(db.get(b.highlights[0])) })}` : ''} · ${t('แตะเพื่อดูทั้งหมด')}`,
      glow: GLOW[b.color] ?? GLOW.blue!,
      cards: b.highlights,
      open: { title: `${b.title} · ${t('{n} ใบ', { n: b.total })}`, cardNos: b.all },
    })),
    {
      key: 'starter',
      tag: 'STARTER DECK',
      tagClass: 'from-amber-400 to-orange-500',
      title: t('Starter Deck {n} เด็ค', { n: starters.length }),
      sub: `${starters.map((id) => deckInfo(id).label.replace('Starter Deck ', 'SD')).join(' · ')} · ${t('เด็คละ {n} ใบ เล่นได้ทันที', { n: deckSize(starters[0]!) })}`,
      glow: deckColor(starters[0]!),
      cards: starters.slice(0, 3).map((id) => deckCover(id)),
    },
  ];
  const [i, setI] = useState(0);
  const [hover, setHover] = useState(false);
  const [viewing, setViewing] = useState<{ title: string; cardNos: string[] } | null>(null);
  useEffect(() => {
    if (hover) return;
    const t = setInterval(() => setI((x) => (x + 1) % slides.length), 7000);
    return () => clearInterval(t);
  }, [slides.length, hover]);
  const s = slides[i % slides.length]!;
  return (
    <div className="w-[420px]" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <div className="relative h-36 overflow-hidden rounded-xl [@media(max-height:700px)]:h-[7.5rem] border border-white/15 shadow-[0_10px_30px_rgba(0,0,0,0.6)]">
        <div
          key={s.key}
          className={`absolute inset-0 ${s.open ? 'cursor-pointer' : ''}`}
          style={{ background: `linear-gradient(110deg, ${s.glow}44, #0b1020 55%)`, animation: 'fx-chain-pop 0.35s ease-out both' }}
          onClick={s.open ? () => (sfx('click'), setViewing(s.open!)) : undefined}
          role={s.open ? 'button' : undefined}
          title={s.open ? t('ดูการ์ดทั้งหมด') : undefined}
        >
          <div className={`absolute top-0 left-0 rounded-br-lg bg-gradient-to-r px-3 py-0.5 text-xs font-black text-slate-950 ${s.tagClass}`}>{s.tag}</div>
          <div className={`absolute top-8 left-8 z-10 [@media(max-height:700px)]:top-6 ${s.cards.length > 0 ? 'max-w-[56%]' : 'right-8'}`}>
            <div className="text-2xl font-black text-white drop-shadow">{s.title}</div>
            <div className="mt-1 line-clamp-3 text-xs leading-relaxed text-slate-300">{s.sub}</div>
          </div>
          {s.cards.length > 0 && (
            <div className="absolute top-3 right-3 flex [&>*]:origin-bottom">
              {s.cards.map((no, k) => <CardArt key={no} cardNo={no} className={`-ml-12 w-[4.6rem] shadow-xl ${['rotate-[-8deg]', 'rotate-[2deg]', 'rotate-[10deg]'][k]}`} />).reverse()}
            </div>
          )}
        </div>
        {slides.length > 1 && (
          <>
            <button type="button" aria-label={t('ข่าวก่อนหน้า')} onClick={() => setI((i - 1 + slides.length) % slides.length)} className="absolute top-1/2 left-1 z-20 -translate-y-1/2 rounded-full bg-black/50 px-2 py-1 text-white hover:bg-black/80">
              ‹
            </button>
            <button type="button" aria-label={t('ข่าวถัดไป')} onClick={() => setI((i + 1) % slides.length)} className="absolute top-1/2 right-1 z-20 -translate-y-1/2 rounded-full bg-black/50 px-2 py-1 text-white hover:bg-black/80">
              ›
            </button>
          </>
        )}
      </div>
      <div className="mt-2 flex justify-center gap-1.5">
        {slides.map((d, k) => (
          <button key={d.key} type="button" aria-label={d.title} onClick={() => setI(k)} className={`h-1.5 rounded-full transition-all ${k === i ? 'w-6 bg-yellow-300' : 'w-1.5 bg-white/40'}`} />
        ))}
      </div>
      {viewing && <CardListDialog title={viewing.title} cardNos={viewing.cardNos} onClose={() => setViewing(null)} />}
    </div>
  );
}

/** รายการการ์ด (จากแบนเนอร์ข่าว): ตารางภาพการ์ด + แผงรายละเอียดของใบที่เลือก */
export function CardListDialog({ title, cardNos, onClose }: { title: string; cardNos: string[]; onClose: () => void }) {
  const TYPE_ORDER = ['spirit', 'ultimate', 'brave', 'nexus', 'magic'];
  const COLOR_ORDER = ['red', 'purple', 'green', 'white', 'yellow', 'blue'];
  const cards = useMemo(
    () =>
      cardNos
        .map((no) => db.find(no))
        .filter((c): c is CardDef => !!c)
        .sort((a, b) => COLOR_ORDER.indexOf(a.colors[0] ?? '') - COLOR_ORDER.indexOf(b.colors[0] ?? '') || TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) || a.cost - b.cost || a.cardNo.localeCompare(b.cardNo)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cardNos],
  );
  const [pick, setPick] = useState<string | null>(cards[0]?.cardNo ?? null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-6 backdrop-blur-sm" onClick={onClose}>
      <div className="hud-panel flex h-full max-h-[760px] w-full max-w-[1180px] flex-col overflow-hidden rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-3">
          <div className="text-lg font-black text-white">{title}</div>
          <div className="text-sm text-slate-400">{t('{n} ใบ · คลิกการ์ดเพื่อดูเอฟเฟกต์', { n: cards.length })}</div>
          <button type="button" onClick={onClose} className={`${BTN.secondary} ml-auto !px-3 !py-1 text-sm`}>
            {t('ปิด')}
          </button>
        </div>
        <div className="flex min-h-0 flex-1">
          <div className="grid min-h-0 flex-1 grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] content-start gap-2 overflow-y-auto p-4">
            {cards.map((c) => (
              <button
                key={c.cardNo}
                type="button"
                // เลือกด้วยคลิกเท่านั้น (เดิมชี้แล้วเปลี่ยน: เลื่อนเมาส์ไปอ่านเอฟเฟกต์แล้วโดนใบอื่น · เจ้าของโปรเจกต์รายงาน)
                onClick={() => setPick(c.cardNo)}
                className={`cursor-pointer rounded-md transition ${pick === c.cardNo ? 'ring-2 ring-yellow-300' : 'ring-1 ring-white/10 hover:ring-sky-300'}`}
                title={cardName(c)}
              >
                <CardArt cardNo={c.cardNo} className="w-full rounded-md" />
              </button>
            ))}
          </div>
          <div className="w-[380px] shrink-0 overflow-y-auto border-l border-white/10 p-3">{pick && <CardDetail cardNo={pick} className="w-full" />}</div>
        </div>
      </div>
    </div>,
    portalRoot(),
  );
}

/** เมนู SOLO: เล่นคนเดียว (บทเรียน / ดวลกับบอท) */
export function SoloMenu({ onClose, onTutorial, onBot, tutorialLeft }: { onClose: () => void; onTutorial: () => void; onBot: () => void; tutorialLeft: boolean }) {
  const item = (title: string, sub: string, onClick: () => void, badge?: string) => (
    <button
      type="button"
      onClick={() => {
        sfx('click');
        onClick();
      }}
      onMouseEnter={() => sfx('hover')}
      className="group flex w-72 flex-col items-start gap-1 rounded-xl border border-sky-300/30 bg-slate-900/70 px-5 py-4 text-left transition hover:-translate-y-0.5 hover:border-amber-300/70 hover:bg-slate-800/80"
    >
      <span className="flex items-center gap-2">
        <span className="bg-gradient-to-r from-white via-sky-100 to-sky-300 bg-clip-text pr-[0.12em] text-3xl font-black tracking-wide text-transparent italic group-hover:from-yellow-100 group-hover:to-amber-400">{title}</span>
        {badge && <span className="rounded bg-rose-500 px-1.5 py-0.5 text-[10px] font-black text-white">{badge}</span>}
      </span>
      <span className="text-sm text-slate-300 group-hover:text-white">{sub}</span>
    </button>
  );
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm" onClick={onClose}>
      <div className="hud-panel flex flex-col gap-4 rounded-2xl p-6" onClick={(e) => e.stopPropagation()}>
        <div>
          <div className="text-xs tracking-[0.3em] text-sky-300">SOLO</div>
          <div className="text-2xl font-black text-white">{t('เล่นคนเดียว')}</div>
        </div>
        <div className="flex flex-wrap gap-3">
          {item('TUTORIAL', t('บทเรียนพื้นฐาน · เรียนวิธีเล่นทีละขั้น'), onTutorial, tutorialLeft ? 'NEW' : undefined)}
          {item('VS BOT', t('ดวลกับบอท (ทดลอง) · เลือกเด็คทั้งสองฝ่าย'), onBot)}
        </div>
        <div className="flex justify-end">
          <button type="button" className={BTN.secondary} onClick={onClose}>
            {t('ปิด')}
          </button>
        </div>
      </div>
    </div>
  );
}

/** หน้าต่างเลือกเด็คสองฝั่งสำหรับเล่นเครื่องเดียว (vsBot = ดวลกับบอท: ฝั่งที่ 2 เป็นบอท) */
export function LocalSetup({ onClose, vsBot }: { onClose: () => void; vsBot?: boolean }) {
  const decks = useGame((s) => s.decks);
  const startLocal = useGame((s) => s.startLocal);
  const [pick, setPick] = useState(decks);
  /** ความเก่งของบอท ★1–6 (★6 = คิดล่วงหน้าอีกหนึ่งท่า) */
  const [level, setLevel] = useState(5);
  /** 2VS2 / 1VS2 (ทดลอง): 1v2 = เราคนเดียวสู้บอท 2 ตัว · 2v1 = เรา + บอทคู่หูสู้บอทตัวเดียว */
  const [partners, setPartners] = useState(decks);
  const [mode, setMode] = useState<'1v1' | '2v2' | '1v2' | '2v1'>('1v1');
  const team = mode !== '1v1';
  const partnerPick = mode === '2v2' ? partners : mode === '1v2' ? { p2: partners.p2 } : mode === '2v1' ? { p1: partners.p1 } : null;
  const ids = playableDecks();
  const row = (label: string, value: string, onPick: (id: string) => void) => (
    <div key={label}>
      <div className="mb-2 text-sm font-bold text-slate-300">{label}</div>
      <div className="flex gap-3 overflow-x-auto pb-1">
        {ids.map((id) => (
          <DeckTile key={id} id={id} small selected={value === id} onClick={() => onPick(id)} />
        ))}
      </div>
    </div>
  );
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm" onClick={onClose}>
      <div className="hud-panel flex max-w-4xl flex-col gap-4 rounded-2xl p-6" onClick={(e) => e.stopPropagation()}>
        <div>
          <div className="text-xs tracking-[0.3em] text-sky-300">{vsBot ? 'VS BOT' : 'LOCAL DUEL'}</div>
          <div className="text-2xl font-black text-white">{vsBot ? t('ดวลกับบอท (ทดลอง)') : t('เล่นเครื่องเดียว (สองคนสลับกัน)')}</div>
        </div>
        {vsBot && (
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['1v1', '1VS1', ''],
                ['2v2', '2VS2', t('เรา + บอทคู่หู สู้บอท 2 ตัว')],
                ['1v2', '1VS2', t('เราคนเดียวสู้บอท 2 ตัว (ไลฟ์ 10, คอร์ +2, จั่ว 2)')],
                ['2v1', '2VS1', t('เรา + บอทคู่หู สู้บอทตัวเดียว (บอทไลฟ์ 10, คอร์ +2, จั่ว 2)')],
              ] as const
            ).map(([m, label, tip]) => (
              <button
                key={m}
                type="button"
                title={tip}
                onClick={() => setMode(m)}
                className={`rounded-lg border px-4 py-1.5 text-sm font-black transition ${mode === m ? 'border-amber-300 bg-amber-400/20 text-amber-100' : 'border-slate-600 text-slate-300 hover:border-slate-400'}`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <div className={`flex flex-col gap-4 ${team ? 'max-h-[52vh] overflow-y-auto pr-1' : ''}`}>
          {team && vsBot
            ? [
                row(t('เด็คของเรา'), pick.p1, (id) => setPick({ ...pick, p1: id })),
                ...(mode !== '1v2' ? [row(t('เด็คเพื่อนร่วมทีม (บอท)'), partners.p1, (id) => setPartners({ ...partners, p1: id }))] : []),
                row(mode === '2v1' ? t('เด็คของบอท') : t('เด็คคู่แข่งคนที่ 1 (บอท)'), pick.p2, (id) => setPick({ ...pick, p2: id })),
                ...(mode !== '2v1' ? [row(t('เด็คคู่แข่งคนที่ 2 (บอท)'), partners.p2, (id) => setPartners({ ...partners, p2: id }))] : []),
              ]
            : (['p1', 'p2'] as const).map((p) =>
                row(vsBot ? (p === 'p1' ? t('เด็คของเรา') : t('เด็คของบอท')) : t('เด็คผู้เล่น {n}', { n: p === 'p1' ? '1' : '2' }), pick[p], (id) => setPick({ ...pick, [p]: id })),
              )}
        </div>
        {vsBot && (
          <div>
            <div className="mb-2 text-sm font-bold text-slate-300">{t('ความเก่งของบอท')}</div>
            <div className="flex items-center gap-1">
              {Array.from({ length: 6 }, (_, i) => (
                <button key={i} type="button" title={`★${i + 1}`} onClick={() => setLevel(i + 1)} className="text-3xl transition hover:scale-110">
                  <Icon name="star" className={i < level ? (i === 5 ? 'fill-rose-400 text-rose-400' : 'fill-yellow-300 text-yellow-300') : 'text-slate-600'} />
                </button>
              ))}
              <span className="ml-2 text-sm text-slate-300">★{level}{level === 6 ? ` · ${t('คิดล่วงหน้า (ยากที่สุด)')}` : level === 5 ? ` · ${t('เต็มที่')}` : ''}</span>
            </div>
          </div>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className={BTN.secondary} onClick={onClose}>
            {t('ยกเลิก')}
          </button>
          <button type="button" className={`${BTN.primary} px-8`} onClick={() => (vsBot ? startVsBot(pick, { level, ...(partnerPick ? { partners: partnerPick } : {}) }) : startLocal(pick))}>
            {t('เริ่มดวล!')}
          </button>
        </div>
      </div>
    </div>
  );
}

/** ปุ่มติดตั้งเป็นเว็บแอป: PC/Android = ป๊อปอัปติดตั้งของเบราว์เซอร์, iOS = บอกวิธีเพิ่มไปยังหน้าจอโฮม */
/** วิธีติดตั้งตามเบราว์เซอร์ (เมื่อเบราว์เซอร์ไม่มีหน้าต่างติดตั้งให้กด) */
function InstallSteps() {
  const kind = browserKind();
  const steps: Record<ReturnType<typeof browserKind>, { title: string; items: React.ReactNode[] }> = {
    ios: { title: t('ติดตั้งบน iPhone / iPad'), items: [t('เปิดหน้านี้ด้วย Safari'), <>{t('กดปุ่ม')} <b>{t('แชร์')}</b> ⬆ {t('ด้านล่าง/บนของจอ')}</>, <>{t('เลือก')} <b>{t('เพิ่มไปยังหน้าจอโฮม')}</b></>] },
    android: { title: t('ติดตั้งบน Android'), items: [t('เปิดหน้านี้ด้วย Chrome'), <>{t('กดเมนู')} <b>⋮</b> {t('มุมขวาบน')}</>, <>{t('เลือก')} <b>{t('ติดตั้งแอป')}</b> {t('หรือ')} <b>{t('เพิ่มลงในหน้าจอหลัก')}</b></>] },
    edge: { title: t('ติดตั้งบน Microsoft Edge'), items: [<>{t('กดไอคอน')} <b>{t('⊕ / ติดตั้งแอป')}</b> {t('ท้ายช่องที่อยู่เว็บ')}</>, <>{t('หรือเมนู')} <b>…</b> → <b>{t('แอป')}</b> → <b>{t('ติดตั้งไซต์นี้เป็นแอป')}</b></>] },
    chrome: { title: t('ติดตั้งบน Google Chrome'), items: [<>{t('กดไอคอน')} <b>{t('ติดตั้ง')}</b> {t('(จอมีลูกศร) ท้ายช่องที่อยู่เว็บ')}</>, <>{t('หรือเมนู')} <b>⋮</b> → <b>{t('แคสต์ บันทึก และแชร์')}</b> → <b>{t('ติดตั้งหน้าเว็บเป็นแอป')}</b></>] },
    safari: { title: t('ติดตั้งบน Safari (Mac)'), items: [<>{t('เมนู')} <b>{t('ไฟล์')}</b> → <b>{t('เพิ่มไปยัง Dock')}</b></>] },
    firefox: { title: t('Firefox ยังติดตั้งเว็บแอปไม่ได้'), items: [t('เปิดหน้านี้ด้วย Chrome หรือ Edge แล้วกดปุ่มติดตั้งอีกครั้ง')] },
    other: { title: t('ติดตั้งเป็นแอป'), items: [t('เปิดหน้านี้ด้วย Chrome / Edge (PC, Android) หรือ Safari (iPhone)'), t('แล้วกดปุ่มติดตั้งอีกครั้ง')] },
  };
  const s = steps[kind];
  return (
    <>
      <div className="mb-2 font-black text-white">{s.title}</div>
      <ol className="flex list-decimal flex-col gap-1 pl-5">
        {s.items.map((it, i) => (
          <li key={i}>{it}</li>
        ))}
      </ol>
    </>
  );
}

/** ปุ่มไอคอนในแถบมุมขวาบน: ทรงเดียวกันทุกปุ่ม */
const BAR_BTN = 'relative flex h-9 w-9 items-center justify-center rounded-full text-lg transition duration-150 hover:scale-110';
/** สีประจำปุ่ม: ไอคอนสีนั้น · ชี้ = พื้นเรืองสีเดียวกัน */
const BAR_TONE = {
  indigo: 'text-indigo-300 bg-indigo-500/10 ring-1 ring-indigo-300/25 ring-inset hover:bg-indigo-500/30 hover:text-indigo-100 hover:shadow-[0_0_14px_rgba(129,140,248,0.55)]',
  emerald: 'text-emerald-300 bg-emerald-500/10 ring-1 ring-emerald-300/25 ring-inset hover:bg-emerald-500/30 hover:text-emerald-100 hover:shadow-[0_0_14px_rgba(52,211,153,0.55)]',
  rose: 'text-rose-300 bg-rose-500/10 ring-1 ring-rose-300/25 ring-inset hover:bg-rose-500/30 hover:text-rose-100 hover:shadow-[0_0_14px_rgba(251,113,133,0.55)]',
  sky: 'text-sky-300 bg-sky-500/10 ring-1 ring-sky-300/25 ring-inset hover:bg-sky-500/30 hover:text-sky-100 hover:shadow-[0_0_14px_rgba(56,189,248,0.55)]',
  amber: 'text-amber-300 bg-amber-500/10 ring-1 ring-amber-300/25 ring-inset hover:bg-amber-500/30 hover:text-amber-100 hover:shadow-[0_0_14px_rgba(252,211,77,0.55)]',
} as const;
/** ปุ่ม + ชื่อใต้ไอคอน (จอสัมผัสไม่มีการชี้: ชื่อแสดงตลอด) */
function BarItem({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span className="flex w-14 flex-col items-center gap-0.5">
      {children}
      <span className="text-[11px] leading-tight font-bold whitespace-nowrap text-slate-200">{label}</span>
    </span>
  );
}

/** ปุ่มเด่นมุมขวาล่าง: ซีซัน Ranked ตอนนี้ */
function RankedButton() {
  const setScreen = useGame((s) => s.setScreen);
  const now = Date.now();
  const n = seasonOf(now);
  const days = Math.max(1, Math.ceil((seasonEnd(n) - now) / 86_400_000));
  return (
    <button
      type="button"
      data-home-ranked
      onClick={() => (sfx('click'), openRankedNext(), setScreen('lobby'))}
      onMouseEnter={() => sfx('hover')}
      className="absolute right-6 bottom-6 flex items-center gap-4 rounded-xl border border-amber-300/70 bg-gradient-to-r from-slate-950/95 to-amber-950/90 py-3 pr-6 pl-5 text-left shadow-[0_12px_32px_rgba(0,0,0,0.6)] transition hover:border-amber-200 hover:brightness-125"
    >
      <Icon name="swords" className="text-4xl text-amber-300" />
      <span>
        <span className="block text-2xl leading-tight font-black text-white italic">RANKED DUEL</span>
        <span className="block text-sm font-bold text-amber-200">{t('ซีซัน {n} · เหลืออีก {d} วัน', { n, d: days })}</span>
      </span>
    </button>
  );
}

function InstallButton() {
  const { mode, install } = useInstall();
  const [help, setHelp] = useState(false);
  if (!mode) return null;
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => (mode === 'prompt' ? void install().then((ok) => !ok && setHelp(true)) : setHelp((v) => !v))}
        className="flex h-10 items-center gap-1.5 rounded-full border border-yellow-300/60 bg-gradient-to-b from-amber-300 to-amber-600 px-4 text-sm font-black text-slate-950 shadow-[0_0_14px_rgba(250,204,21,0.45)] hover:brightness-110"
        title={t('ติดตั้งเป็นแอปบนเครื่องนี้')}
      >
        <Icon name="download" className="text-base" />
        {t('ติดตั้งแอป')}
      </button>
      {help && (
        <div className="absolute top-12 right-0 z-50 w-72 rounded-xl border border-sky-300/40 bg-slate-950/95 p-4 text-sm text-slate-200 shadow-2xl">
          <InstallSteps />
          <button type="button" onClick={() => setHelp(false)} className="mt-3 w-full rounded-lg bg-slate-800 py-1 text-xs hover:bg-slate-700">
            {t('ปิด')}
          </button>
        </div>
      )}
    </div>
  );
}

export function Home() {
  const setScreen = useGame((s) => s.setScreen);
  const localInProgress = useGame((s) => s.localInProgress);
  const [vsBot, setVsBot] = useState(false);
  const [solo, setSolo] = useState(false);
  const [sound, setSound] = useState(sfxSettings());
  const [settings, setSettings] = useState(false);
  const [tutorial, setTutorial] = useState(false);
  const tutorialLeft = useTutorial((s) => LESSONS.some((l) => !s.progress.done.includes(l.id)));
  useLoadCollection();
  const claimable = useClaimable();
  const tickets = useCollection((s) => s.wallet?.tickets ?? 0);

  return (
    <div className="game-bg relative h-screen min-w-[1200px] overflow-hidden">
      {/* แถบเฉียงตกแต่ง */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-1/4 left-[30%] h-[150%] w-40 rotate-[24deg] bg-gradient-to-b from-sky-400/0 via-sky-400/10 to-sky-400/0" />
        <div className="absolute -top-1/4 left-[36%] h-[150%] w-6 rotate-[24deg] bg-gradient-to-b from-yellow-300/0 via-yellow-300/20 to-yellow-300/0" />
        <div className="absolute right-[-4%] bottom-[-6%] font-black tracking-tighter text-white/[0.03] italic select-none" style={{ fontSize: '18vw', lineHeight: 1 }}>
          DUAL
        </div>
      </div>

      <Showcase />

      {/* คอลัมน์ซ้าย: เงาไล่ให้อ่านเมนูง่าย */}
      <div className="absolute inset-y-0 left-0 w-[48%] bg-gradient-to-r from-slate-950/95 via-slate-950/70 to-transparent" />
      <div className="relative flex h-full flex-col justify-between py-6 [@media(max-height:700px)]:py-4">
        <ProfilePlate />

        <nav className="flex flex-col gap-1 pl-16 [@media(max-height:700px)]:gap-0">
          {localInProgress && <MenuItem title="CONTINUE" sub={t('เล่นเกมเครื่องเดียวต่อ')} onClick={() => setScreen('game')} />}
          <MenuItem big title="DUEL" sub={t('ดวลออนไลน์กับเพื่อน')} onClick={() => setScreen('lobby')} disabled={!onlineAvailable} badge={onlineAvailable ? 'ONLINE' : undefined} />
          <MenuItem title="DECK" sub={t('เด็คของฉัน · จัดเด็ค · ของตกแต่ง')} onClick={() => setScreen('mydeck')} />
          <MenuItem title="SOLO" sub={t('เนื้อเรื่อง · บทเรียน · ดวลกับบอท')} onClick={() => setScreen('solo')} badge={tutorialLeft ? 'NEW' : undefined} />
          {packsOn && <MenuItem title="SHOP" sub={t('เปิดซอง · Structure Deck · ภารกิจ')} onClick={() => setScreen('packs')} alert={claimable > 0 || tickets > 0} />}
          {!packsOn && packLabEnabled() && <MenuItem title="PACKS" sub={t('ทดลองเปิดซอง (ทดสอบ)')} onClick={() => setScreen('packs')} badge="TEST" />}
          {!onlineAvailable && <p className="mt-1 text-xs text-amber-300/80">{t('ยังไม่ได้ตั้งค่า Firebase: ดวลออนไลน์ไม่ได้')}</p>}
        </nav>

        <div className="flex w-[444px] flex-col gap-2.5 pl-6">
          <NewsBanner />
          <MissionStrip />
          <LoginBonusPopup />
        </div>
      </div>

      {/* ปุ่มเด่นมุมขวาล่าง */}
      {onlineAvailable && <RankedButton />}

      {/* มุมขวาบน (เจ้าของโปรเจกต์ 2027-01-01 ตามภาพอ้างอิง): กระเป๋า (ไปร้านค้า) · ปุ่มไอคอนมีชื่อใต้ปุ่ม · แถวล่าง = สถานะเซิร์ฟเวอร์ / คนออนไลน์ / เวอร์ชัน / ติดตั้งแอป */}
      <div className="absolute top-5 right-6 flex flex-col items-end gap-2">
        <div className="flex items-center gap-3">
        {packsOn && (
          <div className="flex items-center gap-1.5">
            <WalletBar />
            <button type="button" data-home-shop aria-label={t('ไปร้านค้า')} title={t('ไปร้านค้า')} onClick={() => (sfx('click'), setScreen('packs'))} className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-400 text-lg text-slate-950 hover:bg-amber-300">
              <Icon name="chevron" />
            </button>
          </div>
        )}
        {/* ขอบไล่สี ฟ้า → ม่วง → ชมพู (เจ้าของโปรเจกต์: แถบจืดไป ขอสีสัน) */}
        <div className="rounded-2xl bg-gradient-to-r from-sky-400/70 via-violet-400/60 to-fuchsia-400/70 p-px shadow-[0_6px_24px_rgba(0,0,0,0.5)]">
        <div className="flex items-center rounded-2xl bg-gradient-to-b from-slate-900/95 to-slate-950/95 px-2 pt-2 pb-1.5">
          <BarItem label="Discord">
            <a href={COMMUNITY_URL} target="_blank" rel="noopener noreferrer" className={`${BAR_BTN} ${BAR_TONE.indigo}`} title={t('เข้าร่วมคอมมูนิตี้ Discord')}>
              <span
                aria-hidden="true"
                data-discord-icon
                className="inline-block h-[1.2em] w-[1.2em] shrink-0 bg-current"
                style={{ maskImage: `url("${DISCORD_ICON}")`, WebkitMaskImage: `url("${DISCORD_ICON}")`, maskSize: 'contain', WebkitMaskSize: 'contain', maskRepeat: 'no-repeat', WebkitMaskRepeat: 'no-repeat', maskPosition: 'center', WebkitMaskPosition: 'center' }}
              />
            </a>
          </BarItem>
          {packsOn && (
            <BarItem label={t('จดหมาย')}>
              <MailButton className={`${BAR_BTN} ${BAR_TONE.emerald}`} />
            </BarItem>
          )}
          <BarItem label={t('เพื่อน')}>
            <FriendsButton iconOnly className={`${BAR_BTN} ${BAR_TONE.sky}`} />
          </BarItem>
          <BarItem label={t('แจ้งปัญหา')}>
            <ReportButton className={`${BAR_BTN} ${BAR_TONE.rose}`} />
          </BarItem>
          <BarItem label={t('เสียง')}>
            <button
              type="button"
              onClick={() => {
                setSfx({ on: !sound.on });
                setSound(sfxSettings());
              }}
              className={`${BAR_BTN} ${sound.on ? BAR_TONE.sky : 'text-slate-500 hover:bg-white/10'}`}
              title={t('เสียงประกอบ')}
            >
              <Icon name={sound.on ? 'volume' : 'mute'} />
            </button>
          </BarItem>
          <BarItem label={t('ตั้งค่า')}>
            <button type="button" onClick={() => setSettings(true)} className={`${BAR_BTN} ${BAR_TONE.amber}`} title={t('ตั้งค่า (กราฟิก / เสียง / การเล่น)')}>
              <Icon name="settings" />
            </button>
          </BarItem>
        </div>
        </div>
        </div>
        <div className="flex items-center gap-2">
          <InstallButton />
          <BetaBadge />
          <span className="flex items-center rounded-full bg-slate-950/80 py-1 pr-1 pl-3">
            <span
              title={onlineAvailable ? t('● เซิร์ฟเวอร์พร้อม') : t('○ ออฟไลน์')}
              className={`h-2 w-2 shrink-0 rounded-full ${onlineAvailable ? 'bg-emerald-400' : 'bg-slate-500'}`}
            />
            <OnlineCount className="ml-2 mr-1" />
            <VersionBadge compact />
          </span>
        </div>
      </div>

      {solo && (
        <SoloMenu
          tutorialLeft={tutorialLeft}
          onClose={() => setSolo(false)}
          onTutorial={() => {
            setSolo(false);
            setTutorial(true);
          }}
          onBot={() => {
            setSolo(false);
            setVsBot(true);
          }}
        />
      )}
      {vsBot && <LocalSetup vsBot onClose={() => setVsBot(false)} />}
      {tutorial && <TutorialMenu onClose={() => setTutorial(false)} />}
      <TutorialWelcome />
      {settings && (
        <SettingsDialog
          onClose={() => {
            setSettings(false);
            setSound(sfxSettings());
          }}
        />
      )}
    </div>
  );
}

/** เหรียญแรงก์ของเราบนป้ายโปรไฟล์ (ออฟไลน์ / ยังโหลดไม่ได้ = ไม่แสดง) */
function MyRankMedal() {
  const pts = useMyRankPts();
  if (pts === null) return null;
  return (
    <span className="ml-1 flex shrink-0 items-center border-l border-white/15 pl-3" title={rankName(pts)}>
      <RankMedal pts={pts} size={84} className="-my-4 drop-shadow-[0_4px_10px_rgba(0,0,0,0.6)]" />
    </span>
  );
}

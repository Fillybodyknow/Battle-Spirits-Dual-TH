/** ภารกิจรายวัน / รายสัปดาห์ / Login Bonus (กติกา = missions.ts · เซิร์ฟเวอร์นับและจ่าย) */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Color } from '@bs/cards';
import { notice } from '../components/ConfirmDialog';
import { GEM_IMG } from '../assets';
import { Icon } from '../components/Icon';
import { COLOR_LABEL } from '../format';
import { t } from '../i18n';
import { portalRoot } from '../portal';
import { sfx } from '../sfx';
import { claimLogin, claimMission, loadCollection, useCollection } from './collection';
import type { Level, Wallet } from './economy';
import { canClaim, COLOR_CARDS, DAILY_COINS, dayEnd, dayOf, LOGIN, loginDone, missionOf, progress, WEEKLY_COINS, weekEnd, type Reward, type Stat } from './missions';
import { Coin, DustGem } from './PackUi';

function missionText(id: string): string {
  const m = missionOf(id);
  if (!m) return '';
  const n = m.need;
  switch (m.stat) {
    case 'games':
      return t('ดวลให้จบ {n} เกม (ออนไลน์หรือบอท)', { n });
    case 'online':
      return t('เล่น Casual หรือ Ranked {n} เกม', { n });
    case 'wins':
      return t('ชนะ Casual หรือ Ranked {n} เกม', { n });
    case 'summon':
      return t('อัญเชิญ {n} ครั้ง', { n });
    case 'burst':
      return t('สั่งใช้เบิร์ส {n} ครั้ง', { n });
    case 'magic':
      return t('ใช้เมจิค {n} ครั้ง', { n });
    case 'nexus':
      return t('วางเน็กซัส {n} ใบ', { n });
    case 'brave':
      return t('รวมร่างเบรฟ {n} ครั้ง', { n });
    case 'destroy':
      return t('ทำลายสปิริต/อัลติเมทของคู่แข่ง {n} ตัว', { n });
    case 'life':
      return t('ลดไลฟ์คู่แข่งรวม {n}', { n });
    default:
      return t('ดวลออนไลน์ด้วยเด็คที่มีการ์ดสี{color} {n} ใบขึ้นไป', { color: COLOR_LABEL[m.stat.slice(2) as Color], n: COLOR_CARDS });
  }
}

const loginReady = (w: Wallet): boolean => w.login.day < dayOf(Date.now());
const readyIn = (b: Wallet['daily'] | Wallet['weekly']): string[] => b.list.filter((id) => canClaim(b, id));
/** จำนวนรางวัลที่กดรับได้แล้ว (ภารกิจ + Login Bonus) */
export const useClaimable = () => useCollection((s) => (s.wallet ? readyIn(s.wallet.daily).length + readyIn(s.wallet.weekly).length + (loginReady(s.wallet) ? 1 : 0) : 0));

function left(until: number): string {
  const min = Math.max(0, Math.ceil((until - Date.now()) / 60_000));
  const d = Math.floor(min / 1440);
  const h = Math.floor((min % 1440) / 60);
  return d ? t('เริ่มใหม่ในอีก {d} วัน {h} ชม.', { d, h }) : h ? t('เริ่มใหม่ในอีก {h} ชม. {m} นาที', { h, m: min % 60 }) : t('เริ่มใหม่ในอีก {m} นาที', { m: min });
}
/** ข้ามตี 3 ระหว่างเปิดค้าง = ดึงของวันใหม่ */
function useNewDay(day: number | undefined): void {
  const [, redraw] = useState(0);
  useEffect(() => {
    if (day === undefined) return;
    const next = setTimeout(() => void loadCollection(), Math.max(60_000, dayEnd(day) - Date.now() + 2000));
    const clock = setInterval(() => redraw((n) => n + 1), 30_000);
    return () => (clearTimeout(next), clearInterval(clock));
  }, [day]);
}

/** ทำคำสั่งทีละอัน + บอกเมื่อทำไม่ได้ */
export function useAct(): [busy: boolean, act: (fn: () => Promise<unknown>) => void] {
  const [busy, setBusy] = useState(false);
  return [
    busy,
    (fn) => {
      setBusy(true);
      fn()
        .then(() => sfx('activate'))
        .catch((e: Error) => (void notice(e.message), void loadCollection()))
        .finally(() => setBusy(false));
    },
  ];
}

/** ภาพประจำภารกิจ (วาดเอง เส้นเดียวกับ Icon.tsx) */
const GLYPH: Record<Exclude<Stat, `c:${string}`>, ReactNode> = {
  games: <path d="M4 4l10.5 10.500M4 4v3.500l8.5 8.500M20 4 9.5 14.500M20 4v3.500L11.5 16M6 14l4 4M5 19l2.5-2.500M18 14l-4 4M19 19l-2.5-2.5" />,
  online: <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3 12h18M12 3c3 2.7 4 5.7 4 9s-1 6.3-4 9c-3-2.7-4-5.7-4-9s1-6.3 4-9Z" />,
  wins: <path d="M7 4h10v5a5 5 0 0 1-10 0V4ZM7 5.500H3.500V7A3.5 3.5 0 0 0 7 10.500M17 5.500h3.500V7a3.5 3.5 0 0 1-3.5 3.500M12 14v4M8 20.500h8M9.5 20.5 10.5 18h3l1 2.5" />,
  summon: <path d="M5.5 9V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-4M12 17V8M8.5 11.5 12 8l3.5 3.5" />,
  burst: <path d="m12 2.5 2.2 5.7 5.7-2.6-2.6 5.6 4.2 2.8-5.4 1.2.4 5.800L12 17.3 7.5 21l.4-5.800L2.5 14l4.2-2.8-2.6-5.6 5.7 2.600L12 2.500Z" />,
  magic: <path d="M12 3c.8 5.5 3 7.8 8.5 8.5-5.5.8-7.7 3-8.5 8.5-.8-5.5-3-7.7-8.5-8.500C9 10.8 11.2 8.5 12 3ZM19 3v3.500M17.3 4.700h3.500M5 17.500v3M3.5 19h3" />,
  nexus: <path d="M4 21h16M6 21V9l6-5.500L18 9v12M10 21v-5.500h4V21M10 11h4" />,
  brave: <path d="m8 5 4.5 2.600v5.200L8 15.400l-4.5-2.600V7.600L8 5ZM16 8.600l4.5 2.600v5.200L16 19l-4.5-2.600v-5.200L16 8.600Z" />,
  destroy: <path d="M19.5 3.5 9 14M19.5 3.500H16L7.5 12M19.5 3.500V7L11 15.500M5.5 12.500l6 6M8.5 15.5 4 20" />,
  life: <path d="m12 3 7.8 4.500v9L12 21l-7.8-4.500v-9L12 3ZM13 3.500l-2.5 6 4 2-3.5 9" />,
};
function MissionIcon({ stat, tone }: { stat: Stat; tone: string }) {
  const color = stat.startsWith('c:') ? stat.slice(2) : null;
  return (
    <span className="relative flex h-14 w-[50px] shrink-0 items-center justify-center" style={{ clipPath: HEX, background: `linear-gradient(160deg, ${tone}, rgba(15,23,42,0.9) 85%)` }}>
      <span className="absolute inset-[2px] bg-slate-950/80" style={{ clipPath: HEX }} />
      {color ? (
        <img src={GEM_IMG[color]} alt="" className="relative h-8 w-8 object-contain" draggable={false} />
      ) : (
        <svg viewBox="0 0 24 24" className="relative h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          {GLYPH[stat as keyof typeof GLYPH]}
        </svg>
      )}
    </span>
  );
}

const HEX = 'polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%)';
/** กรอบตัดมุม ซ้ายบน + ขวาล่าง */
const cut = (n: number): CSSProperties => ({ clipPath: `polygon(${n}px 0, 100% 0, 100% calc(100% - ${n}px), calc(100% - ${n}px) 100%, 0 100%, 0 ${n}px)` });
/** ปุ่ม/แถบเฉียง */
export const slant = (n: number): CSSProperties => ({ clipPath: `polygon(${n}px 0, 100% 0, calc(100% - ${n}px) 100%, 0 100%)` });
const TONE = { daily: '#38bdf8', weekly: '#a78bfa', login: '#fbbf24' };
export const GOLD = 'bg-gradient-to-b from-amber-200 via-amber-400 to-amber-600 text-slate-950 enabled:hover:brightness-110';

/** กรอบตัดมุมมีเส้นขอบ (clip-path ตัดเส้น border ทิ้ง จึงซ้อนสองชั้น) */
export function Panel({ n = 12, edge, className = '', style, children, ...rest }: { n?: number; edge: string; className?: string; style?: CSSProperties; children: ReactNode } & Omit<React.HTMLAttributes<HTMLDivElement>, 'style'>) {
  return (
    <div className="relative min-h-0 p-px" style={{ ...cut(n), background: edge, ...style }} {...rest}>
      <div className={`relative h-full overflow-hidden ${className}`} style={cut(n)}>
        {children}
      </div>
    </div>
  );
}

function Gauge({ done, need, tone }: { done: number; need: number; tone: string }) {
  // ขั้นน้อย = แบ่งช่องให้นับได้ · ขั้นมาก = แถบยาว
  if (need <= 10)
    return (
      <div className="flex h-2 flex-1 gap-[3px]">
        {Array.from({ length: need }, (_, i) => (
          <span key={i} className="flex-1 -skew-x-[24deg]" style={{ background: i < done ? tone : 'rgba(148,163,184,0.25)' }} />
        ))}
      </div>
    );
  return (
    <div className="h-2 flex-1 -skew-x-[24deg] overflow-hidden bg-slate-400/25">
      <div className="h-full origin-left transition-transform duration-500" style={{ transform: `scaleX(${done / need})`, background: tone }} />
    </div>
  );
}

function MissionRow({ board, id, coins, tone, busy, order, wide, onClaim }: { board: Wallet['daily'] | Wallet['weekly']; id: string; coins: number; tone: string; busy: boolean; order: number; wide: boolean; onClaim: () => void }) {
  const m = missionOf(id);
  const need = m?.need ?? 1;
  const done = progress(board, id);
  const got = board.claimed.includes(id);
  const ready = !got && done >= need;
  // เพิ่งกดรับตอนแผงเปิดอยู่ = เล่นตัวเลขลอยขึ้น
  const before = useRef(got);
  return (
    <div className={`mis-in min-h-0 ${wide ? 'col-span-2' : ''}`} style={{ animationDelay: `${order * 45}ms` }}>
      <Panel data-mission={id} edge={ready ? '#fcd34d' : got ? 'rgba(148,163,184,0.18)' : 'rgba(148,163,184,0.35)'} style={{ height: '100%' }} className={`flex items-center gap-3 pr-3 pl-3 ${ready ? 'bg-gradient-to-r from-amber-950 via-slate-900 to-amber-950' : 'bg-slate-900'}`}>
        {ready && <span className="pk-sheen pointer-events-none absolute inset-y-0 left-0 w-1/5" />}
        <span className={got ? 'opacity-45' : ''} style={{ color: ready ? '#fde68a' : tone }}>{m && <MissionIcon stat={m.stat} tone={ready ? '#f59e0b' : tone} />}</span>
        <div className={`min-w-0 flex-1 ${got ? 'opacity-45' : ''}`}>
          <div className="text-[15px] leading-snug font-bold">{missionText(id)}</div>
          <div className="mt-2 flex items-center gap-3">
            <Gauge done={done} need={need} tone={ready ? '#fcd34d' : tone} />
            <span className="min-w-12 text-right text-sm font-black text-slate-300 tabular-nums italic">
              <b className="text-lg text-white">{done}</b>/{need}
            </span>
          </div>
        </div>
        <div className="relative flex w-[88px] shrink-0 justify-center">
          {got ? (
            <span className={`-rotate-6 border-2 border-lime-300/80 px-2 py-0.5 text-base font-black tracking-widest text-lime-300 italic ${before.current ? '' : 'mis-stamp'}`}>CLEAR</span>
          ) : ready ? (
            <button type="button" disabled={busy} onClick={onClaim} className={`flex h-12 w-full items-center justify-center gap-1.5 text-lg font-black disabled:opacity-50 ${GOLD}`} style={slant(10)}>
              <Coin className="h-5 w-5" />
              {t('รับ')}
            </button>
          ) : (
            <span className="flex items-center gap-1.5 text-xl font-black text-amber-200 italic">
              <Coin className="h-6 w-6" />
              {coins}
            </span>
          )}
          {got && !before.current && <span className="mis-gain pointer-events-none absolute -top-3 text-2xl font-black text-amber-200 italic">+{coins}</span>}
        </div>
      </Panel>
    </div>
  );
}

export const rewardParts = (r: Reward, big: boolean): { key: string; icon: ReactNode; n: number; name: string }[] => [
  ...(r.coins ? [{ key: 'coins', icon: <Coin className={big ? 'h-16 w-16' : 'h-12 w-12'} />, n: r.coins, name: 'Coin' }] : []),
  ...(r.tickets ? [{ key: 'tickets', icon: <Coin kind="tickets" className={big ? 'h-16 w-[88px]' : 'h-11 w-[60px]'} />, n: r.tickets, name: 'Ticket' }] : []),
  ...(Object.entries(r.dust ?? {}) as [Level, number][]).map(([l, n]) => ({ key: l, icon: <DustGem level={l} className={big ? 'h-16 w-[58px]' : 'h-12 w-11'} />, n, name: `Dust ${l}` })),
];

function LoginDay({ r, i, got, now }: { r: Reward; i: number; got: boolean; now: boolean }) {
  const last = i === LOGIN.length - 1;
  const before = useRef(got);
  return (
    <div className={`mis-in min-h-0 ${last ? 'col-start-4 row-span-2 row-start-1' : ''}`} style={{ animationDelay: `${i * 45}ms` }}>
      <Panel
        data-login-day={i + 1}
        edge={now ? '#fde68a' : last ? 'linear-gradient(160deg,#f0abfc,#7c3aed)' : 'rgba(148,163,184,0.35)'}
        style={{ height: '100%' }}
        className={`flex flex-col items-center justify-center ${now ? 'bg-gradient-to-b from-amber-700 to-slate-900' : last ? 'bg-gradient-to-b from-violet-900 to-slate-950' : 'bg-gradient-to-b from-slate-800 to-slate-950'}`}
      >
        {/* เลขวันตัวใหญ่จาง ๆ ด้านหลัง */}
        <span className={`pointer-events-none absolute leading-none font-black text-white/[0.07] italic select-none ${last ? '-right-2 bottom-0 text-[220px]' : '-right-1 -bottom-3 text-[120px]'}`}>{i + 1}</span>
        {now && <span className="pk-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3" />}
        <span className={`absolute top-2 left-4 text-sm font-black tracking-wider italic ${now ? 'text-amber-100' : last ? 'text-fuchsia-200' : 'text-slate-400'}`}>DAY {i + 1}</span>
        <div className={`relative flex items-end justify-center pt-4 ${last ? 'flex-col items-center gap-5' : 'gap-4'} ${got ? 'opacity-35' : ''}`}>
          {rewardParts(r, last).map((p) => (
            <div key={p.key} className="flex flex-col items-center">
              {p.icon}
              <span className={`mt-1.5 leading-none font-black italic ${last ? 'text-3xl' : 'text-2xl'}`}>
                <span className="text-[0.65em] text-slate-300">×</span>
                {p.n}
              </span>
              <span className="mt-1 text-xs leading-none font-bold text-slate-300">{p.name}</span>
            </div>
          ))}
        </div>
        {got && (
          <span className="absolute inset-0 flex items-center justify-center">
            <span className={`-rotate-12 border-2 border-lime-300 bg-slate-950/70 px-3 py-1 text-xl font-black tracking-widest text-lime-300 italic ${before.current ? '' : 'mis-stamp'}`}>GET</span>
          </span>
        )}
      </Panel>
    </div>
  );
}

type Tab = 'daily' | 'weekly' | 'login';
/** หน้าต่างภารกิจ: แถบซ้ายเลือกหมวด · ขวาเป็นรายการ (ขนาดคงที่ สลับหมวดแล้วไม่ขยับ) */
function MissionWindow({ first, onClose }: { first: Tab; onClose: () => void }) {
  const wallet = useCollection((s) => s.wallet);
  const [tab, setTab] = useState<Tab>(first);
  const [busy, act] = useAct();
  useNewDay(wallet?.daily.day);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  if (!wallet) return null;
  const { daily, weekly } = wallet;
  const gift = loginReady(wallet);
  const days = loginDone(wallet.login, dayOf(Date.now()));
  const tabs: { id: Tab; name: string; done: number; all: number; ready: number }[] = [
    { id: 'daily', name: 'DAILY', done: daily.claimed.length, all: daily.list.length, ready: readyIn(daily).length },
    { id: 'weekly', name: 'WEEKLY', done: weekly.claimed.length, all: weekly.list.length, ready: readyIn(weekly).length },
    { id: 'login', name: 'LOGIN', done: days, all: LOGIN.length, ready: gift ? 1 : 0 },
  ];
  const board = tab === 'weekly' ? weekly : daily;
  const coins = tab === 'weekly' ? WEEKLY_COINS : DAILY_COINS;
  const ready = readyIn(board);
  const tone = TONE[tab];
  const title = tab === 'login' ? 'LOGIN BONUS' : tab === 'weekly' ? 'WEEKLY MISSION' : 'DAILY MISSION';
  return createPortal(
    <div className="pk-fade fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/85 p-5 text-white" onClick={onClose}>
      <div data-mission-dialog role="dialog" aria-label={title} className="mis-open relative h-full max-h-[600px] w-full max-w-[1120px]" onClick={(e) => e.stopPropagation()}>
        <Panel n={28} edge={`linear-gradient(115deg, ${tone}, rgba(148,163,184,0.3) 35%, rgba(148,163,184,0.3) 65%, ${tone})`} style={{ height: '100%' }} className="flex bg-[#070d1f]">
          {/* แถบซ้าย */}
          <nav className="relative flex w-[232px] shrink-0 flex-col gap-2 border-r border-white/10 bg-gradient-to-b from-slate-800/70 to-slate-950/40 pt-8 pr-4">
            {tabs.map((x) => {
              const on = x.id === tab;
              return (
                <button key={x.id} type="button" data-mission-tab={x.id} aria-pressed={on} onClick={() => (sfx('click'), setTab(x.id))} onMouseEnter={() => !on && sfx('hover')} className="group relative h-[88px] text-left">
                  <span className={`absolute inset-0 transition-transform duration-200 ${on ? '' : '-translate-x-3 opacity-0 group-hover:translate-x-0 group-hover:opacity-40'}`} style={{ clipPath: 'polygon(0 0, 100% 0, calc(100% - 22px) 100%, 0 100%)', background: `linear-gradient(90deg, ${TONE[x.id]}, ${TONE[x.id]}55)` }} />
                  <span className="relative flex h-full flex-col justify-center pl-7">
                    <span className={`text-[28px] leading-none font-black tracking-wide italic ${on ? 'text-slate-950' : 'text-slate-200'}`}>{x.name}</span>
                    <span className={`mt-2 text-sm leading-none font-bold tabular-nums ${on ? 'text-slate-900' : 'text-slate-400'}`}>{t('รับแล้ว {a}/{b}', { a: x.done, b: x.all })}</span>
                  </span>
                  {x.ready > 0 && <span className="absolute top-2 right-8 flex h-6 min-w-6 items-center justify-center rounded-full bg-rose-500 px-1.5 text-sm font-black">{x.ready}</span>}
                </button>
              );
            })}
            <span className="mt-auto flex items-center gap-2 pb-7 pl-7 text-xl font-black tabular-nums">
              <Coin className="h-6 w-6" /> {wallet.coins.toLocaleString()}
            </span>
          </nav>

          {/* เนื้อหา */}
          <div className="relative flex min-w-0 flex-1 flex-col px-6 pt-5 pb-5">
            <div className="pointer-events-none absolute -top-10 right-24 h-[130%] w-40 rotate-[24deg] opacity-[0.07]" style={{ background: tone }} />
            <header className="relative mb-4 flex h-11 items-center gap-4">
              <h2 className="text-[34px] leading-none font-black tracking-wide italic" style={{ color: tone }}>{title}</h2>
              {tab !== 'login' && <span className="mt-2 text-sm font-bold text-slate-300 tabular-nums">{left(tab === 'daily' ? dayEnd(daily.day) : weekEnd(weekly.week))}</span>}
              <button type="button" data-mission-close aria-label={t('ปิด')} onClick={onClose} className="ml-auto flex h-11 w-14 items-center justify-center bg-white/10 text-xl hover:bg-rose-600" style={slant(10)}>
                <Icon name="close" />
              </button>
            </header>

            {tab === 'login' ? (
              <div key="login" data-login-bonus className="relative grid min-h-0 flex-1 grid-cols-[1fr_1fr_1fr_1.25fr] grid-rows-2 gap-3">
                {LOGIN.map((r, i) => (
                  <LoginDay key={i} r={r} i={i} got={i < days} now={gift && i === days} />
                ))}
              </div>
            ) : (
              <div key={tab} className={`relative grid min-h-0 flex-1 auto-rows-fr gap-3 ${tab === 'weekly' ? 'grid-cols-2' : 'grid-cols-1'}`}>
                {board.list.map((id, i) => (
                  <MissionRow key={`${id}${tab === 'weekly' ? weekly.week : daily.day}`} board={board} id={id} coins={coins} tone={tone} busy={busy} order={i} wide={tab === 'weekly' && i === 0 && board.list.length % 2 === 1} onClaim={() => act(() => claimMission(id, tab === 'weekly'))} />
                ))}
              </div>
            )}

            <footer className="relative mt-4 flex h-12 items-center gap-4">
              <p className="flex-1 text-sm text-slate-400">{tab === 'login' ? t('ขาดวันไหนก็รับต่อจากเดิมได้ ไม่เริ่มนับใหม่') : t('ภารกิจที่นับระหว่างการดวล นับเฉพาะเกมออนไลน์ที่เล่นถึงเทิร์น 3')}</p>
              {tab === 'login' ? (
                <button type="button" data-login-claim disabled={busy || !gift} onClick={() => act(claimLogin)} className={`h-12 w-64 text-lg font-black ${gift ? GOLD : 'bg-white/10 text-slate-400'}`} style={slant(16)}>
                  {gift ? t('รับรางวัลวันนี้') : t('รับแล้ว มาใหม่พรุ่งนี้')}
                </button>
              ) : (
                <button
                  type="button"
                  data-claim-all
                  disabled={busy || !ready.length}
                  onClick={() =>
                    act(async () => {
                      for (const id of ready) await claimMission(id, tab === 'weekly');
                    })
                  }
                  className={`h-12 w-64 text-lg font-black ${ready.length ? GOLD : 'bg-white/10 text-slate-400'}`}
                  style={slant(16)}
                >
                  {t('รับทั้งหมด')}
                </button>
              )}
            </footer>
          </div>
        </Panel>
      </div>
    </div>,
    portalRoot(),
  );
}

/** เข้าหน้าหลักครั้งแรกของวัน = เปิดแท็บ Login Bonus (ปิดแล้วไม่เด้งซ้ำในวันนั้น) */
let shownDay = 0;
export function LoginBonusPopup() {
  const wallet = useCollection((s) => s.wallet);
  const [open, setOpen] = useState(false);
  const ready = !!wallet && loginReady(wallet);
  useEffect(() => {
    const day = dayOf(Date.now());
    if (!ready || shownDay === day) return;
    shownDay = day;
    setOpen(true);
  }, [ready]);
  return open ? <MissionWindow first="login" onClose={() => setOpen(false)} /> : null;
}

/** แถบภารกิจ (หน้าหลัก + ร้านค้า): ภารกิจถัดไป + ความคืบหน้า · แตะ = หน้าต่างภารกิจ */
export function MissionStrip() {
  const wallet = useCollection((s) => s.wallet);
  const ready = useClaimable();
  const [open, setOpen] = useState(false);
  if (!wallet) return null;
  const { daily, weekly } = wallet;
  // รับได้แล้วขึ้นก่อน แล้วอันที่ยังทำไม่ครบ (รายวันก่อนรายสัปดาห์)
  const all = [daily, weekly].flatMap((b) => b.list.filter((id) => !b.claimed.includes(id)).map((id) => ({ b, id })));
  const next = all.find(({ b, id }) => canClaim(b, id)) ?? all[0];
  const need = (next && missionOf(next.id)?.need) ?? 1;
  const done = next ? progress(next.b, next.id) : 1;
  const first: Tab = readyIn(daily).length ? 'daily' : readyIn(weekly).length ? 'weekly' : loginReady(wallet) ? 'login' : next?.b === weekly ? 'weekly' : 'daily';
  const tone = ready > 0 ? '#fcd34d' : TONE[next?.b === weekly ? 'weekly' : 'daily'];
  return (
    <>
      <button type="button" data-mission-strip onClick={() => (sfx('click'), setOpen(true))} onMouseEnter={() => sfx('hover')} className="relative block h-16 w-full text-left text-white transition hover:brightness-125">
        <Panel n={14} edge={`linear-gradient(100deg, ${tone}, rgba(148,163,184,0.35) 60%)`} style={{ height: '100%' }} className="flex items-center gap-3 bg-slate-950/90 pr-5">
          <span className="flex h-full w-[132px] shrink-0 items-center pl-4 text-lg font-black tracking-wide text-slate-950 italic" style={{ background: tone, clipPath: 'polygon(0 0, 100% 0, calc(100% - 18px) 100%, 0 100%)' }}>
            MISSION
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-bold">{next ? missionText(next.id) : t('รับรางวัลครบแล้วสัปดาห์นี้')}</span>
            <span className="mt-1.5 flex">
              <Gauge done={done} need={need} tone={tone} />
            </span>
          </span>
          {next ? (
            <span className="flex items-center gap-1.5 text-lg font-black text-amber-200 italic">
              <Coin className="h-5 w-5" />
              {next.b === weekly ? WEEKLY_COINS : DAILY_COINS}
            </span>
          ) : (
            <Icon name="check" className="text-xl text-lime-300" />
          )}
        </Panel>
        {ready > 0 && <span className="absolute -top-2 -right-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-rose-500 px-1.5 text-xs font-black">{ready}</span>}
      </button>
      {open && <MissionWindow first={first} onClose={() => setOpen(false)} />}
    </>
  );
}

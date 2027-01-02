import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Login } from './screens/Login';
import { useAccount } from './account/account';
import { opponentOf } from '@bs/engine';
import { lessonRunning, useGame, viewPlayer } from './store';
import { BottomHand, HandFan, PlayerMat } from './components/Board';
import { ChoiceDialog, ErrorToast, FlashCue, PromptBar, SummonPanel, ShownFan, TrashDialog, TrashSummonFan } from './components/Controls';
import { UpdateNotice, WhatsNew } from './components/Updates';
import { AnnounceBar, AnnouncePopup, MaintenanceScreen } from './announce/AnnounceUi';
import { isAdminDevice, useAnnounce } from './announce/client';
/** หน้าแอดมินป้ายประกาศ (?admin=announce) โหลดแยก: ผู้เล่นทั่วไปไม่ต้องดาวน์โหลด */
const AdminAnnounce = lazy(() => import('./announce/AdminAnnounce'));
const ADMIN_PAGE = new URLSearchParams(location.search).get('admin') === 'announce';
import { CornerButtons, FinalBlowWarning, FloatingInspector, PlayerPlate, TeamMiniPlate, TurnAura } from './components/Hud';
import { InGameCardSheetHost } from './components/CardInspector';
import { NewGenBoard } from './components/newgen/Board';
import { NewGenFxMirror } from './components/newgen/FxMirror';
import { PlayDialog } from './components/PlayDialog';
import { MyDeck } from './screens/MyDeck';
import { BTN } from './components/Modal';
import { AttackArrow, FxLayer } from './components/Fx';
import { DrawPrompt } from './components/DrawPrompt';
import { MulliganPrompt } from './components/MulliganPrompt';
import { TutorialOverlay } from './tutorial/TutorialOverlay';
import { useTutorialFocus } from './tutorial/tutorial';
import { Icon } from './components/Icon';
import { isCoarsePointer, usePortraitPhone } from './touch';
import { probeGfx, useGfx } from './gfx';
import { FpsMeter, SettingsDialog } from './components/SettingsDialog';
import { CoreDragGhost, DragGhost } from './components/DragGhost';
import { DeckViewer } from './screens/DeckViewer';
import { DeckBuilder } from './screens/DeckBuilder';
import { Home } from './screens/Home';
import { Lobby } from './screens/Lobby';
import { Solo } from './screens/Solo';
import { useBgmDirector } from './bgmDirector';
import { usePrefs } from './prefs';
import { GameDataAsk, GameDataPill } from './components/GameDataUi';
import { NetWarning } from './components/NetStatus';
import { AfkWatch } from './components/AfkWatch';
import { ClockDriver } from './components/MatchClock';
import { t } from './i18n';
import { ReportButton } from './components/ReportDialog';
import { CrashGuard } from './components/CrashGuard';
import { FriendToasts } from './components/Friends';
import { ReplayBar } from './components/ReplayBar';
import { AutoDeclineBar } from './components/QuickDecline';
import { HandPeek } from './components/HandPeek';
import { ConfirmHost, askConfirm } from './components/ConfirmDialog';
import { PackLab } from './screens/PackLab';
import { SeasonLayer } from './components/SeasonFx';

const ICON_BTN =
  'flex h-[var(--icon,2.5rem)] w-[var(--icon,2.5rem)] items-center justify-center rounded-full border border-sky-300/50 bg-gradient-to-b from-slate-700 to-slate-900 text-[length:calc(var(--icon,2.5rem)*0.45)] text-sky-200 shadow-[0_0_12px_rgba(56,189,248,0.25),inset_0_1px_0_rgba(255,255,255,0.15)] transition hover:scale-105 hover:text-white hover:shadow-[0_0_16px_rgba(56,189,248,0.55)] disabled:opacity-40';

/** ป้ายจำนวนผู้ชมระหว่างเล่นออนไลน์ · ชี้/แตะเพื่อดูรายชื่อ */
function WatchersBadge() {
  const watchers = useGame((s) => s.online?.watchers);
  const [open, setOpen] = useState(false);
  const names = Object.values(watchers ?? {}).map((n) => n || t('ผู้ชม'));
  const list = names.length ? names.join(', ') : t('ยังไม่มีผู้ชม');
  return (
    <div className="relative">
      <button
        type="button"
        data-watchers={names.length}
        title={list}
        onClick={() => setOpen((v) => !v)}
        onBlur={() => setOpen(false)}
        className={`flex h-10 items-center gap-1.5 rounded-full border border-sky-300/50 bg-gradient-to-b from-slate-700 to-slate-900 px-3 text-sm font-bold text-sky-200 shadow-[0_0_12px_rgba(56,189,248,0.25),inset_0_1px_0_rgba(255,255,255,0.15)] transition hover:text-white ${names.length ? '' : 'opacity-60'}`}
      >
        <Icon name="eye" className="text-lg" />
        <span>{t('ผู้ชม {n}', { n: names.length })}</span>
      </button>
      {open && names.length > 0 && (
        <div className="absolute top-full left-0 mt-1.5 max-h-60 min-w-36 overflow-y-auto rounded-lg border border-sky-300/40 bg-slate-900/95 px-3 py-2 text-sm text-sky-100 shadow-lg">
          {names.map((n, i) => (
            <div key={i} className="truncate py-0.5">{n}</div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * ปุ่มเต็มจอ (ผู้เล่นรายงาน: จอโน้ตบุ๊ก 1366×768 กระดานเล็ก · เต็มจอได้ความสูงเพิ่มจากแถบเบราว์เซอร์) · Esc = ออก
 * เบราว์เซอร์ที่ไม่รองรับ (iPhone Safari) = ไม่แสดงปุ่ม
 */
function FullscreenButton() {
  const [on, setOn] = useState(() => !!document.fullscreenElement);
  useEffect(() => {
    const sync = () => setOn(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  if (!document.fullscreenEnabled) return null;
  return (
    <button
      type="button"
      data-fullscreen
      className={ICON_BTN}
      title={on ? t('ออกจากเต็มจอ (Esc)') : t('เต็มจอ (กระดานใหญ่ขึ้น)')}
      onClick={() => {
        if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
        else void document.documentElement.requestFullscreen().catch(() => {});
      }}
    >
      <Icon name={on ? 'fullscreen-exit' : 'fullscreen'} />
    </button>
  );
}

/** ปุ่มลอยมุมซ้ายบน (แทน TopBar) */
function Toolbar({ extra }: { extra?: React.ReactNode }) {
  const online = useGame((s) => s.online);
  const replay = useGame((s) => !!s.replay);
  // ดู Replay: ตั้งค่า + แจ้งปัญหา (แนบสถานะเกมของจังหวะที่ดูอยู่ · ผู้เล่นแจ้ง: หาปุ่มแจ้งปัญหาในหน้า Replay ไม่เจอ) · ตัวควบคุม + ปุ่มออกอยู่ที่แถบกลางกระดาน ReplayBar
  if (replay) {
    return (
      <div className="fixed top-2 left-2 z-[45] flex items-center gap-1.5">
        <Settings />
        <FullscreenButton />
        <ReportButton className={ICON_BTN} />
      </div>
    );
  }
  // ออนไลน์: เหลือแค่ปุ่มตั้งค่า (ยอมแพ้/ออกจากห้องอยู่ในตั้งค่า)
  if (online) {
    return (
      <div {...(extra ? { 'data-toolbar-docked': '' } : {})} className="fixed top-2 left-2 z-[45] flex items-center gap-1.5">
        {/* ผู้ชม: ปุ่มออกจากการชมให้เห็นชัด (เดิมอยู่ในตั้งค่าอย่างเดียว · ผู้เล่นรายงานว่าหาไม่เจอ) */}
        {online.spectator && (
          <button
            type="button"
            className={ICON_BTN}
            title={t('ออกจากการชม')}
            onClick={() => {
              void askConfirm((useGame.getState().duel ? t('ออกจากการชมแล้วกลับห้องดวล?') : t('ออกจากการชมแล้วกลับหน้าชมการดวล?')), { confirm: t('ออกจากการชม') }).then((ok) => ok && useGame.getState().onlineLeave());
            }}
          >
            <Icon name="back" />
          </button>
        )}
        <Settings />
        <FullscreenButton />
        <ConcedeButton />
        <ReportButton className={ICON_BTN} />
        <WatchersBadge />
        {extra}
      </div>
    );
  }
  // ออฟไลน์ (ดวลกับบอท / บทเรียน): กลับหน้าหลัก + ตั้งค่า
  return (
    <div data-tutorial-lock {...(extra ? { 'data-toolbar-docked': '' } : {})} className="fixed top-2 left-2 z-[45] flex items-center gap-1.5">
      <button
        type="button"
        className={ICON_BTN}
        title={t('กลับหน้าหลัก')}
        onClick={() => {
          const g = useGame.getState();
          // ดวลกับบอท: ออกจากหน้าเกม = จบการดวลนี้
          if (g.botSeat && !g.state.winner) {
            void askConfirm(t('ออกจากการดวลนี้แล้วกลับหน้าหลัก?'), { confirm: t('ออกจากการดวล') }).then((ok) => ok && useGame.getState().setScreen('home'));
            return;
          }
          g.setScreen('home');
        }}
      >
        <Icon name="home" />
      </button>
      <Settings />
      <FullscreenButton />
      <ConcedeButton />
      <ReportButton className={ICON_BTN} />
      {extra}
    </div>
  );
}

/** ปุ่มยอมแพ้ (ธง) ที่มุมซ้ายบน: ออนไลน์ระหว่างเล่น (ไม่ใช่ผู้ชม) / ดวลกับบอท · ถามยืนยันก่อน */
function ConcedeButton() {
  const online = useGame((s) => s.online);
  const botSeat = useGame((s) => s.botSeat);
  const winner = useGame((s) => s.state.winner);
  if (winner) return null;
  const player = online ? (online.status === 'playing' && !online.spectator ? online.me : null) : botSeat ? opponentOf(botSeat) : null;
  if (!player) return null;
  return (
    <button
      type="button"
      className={`${ICON_BTN} hover:!bg-rose-600/80`}
      title={t('ยอมแพ้')}
      onClick={() => {
        void askConfirm(t('ยอมแพ้เกมนี้?'), { confirm: t('ยอมแพ้'), danger: true }).then((ok) => ok && useGame.getState().dispatch({ type: 'concede', player }));
      }}
    >
      <Icon name="flag" />
    </button>
  );
}

/** ในตั้งค่าตอนออนไลน์: ยอมแพ้ (ระหว่างเล่น) หรือออกจากห้อง (ยังไม่เริ่ม/จบแล้ว) */
function OnlineExit() {
  const online = useGame((s) => s.online);
  const winner = useGame((s) => s.state.winner);
  if (!online) return null;
  const playing = online.status === 'playing' && !winner && !online.spectator;
  return (
    <div className="flex flex-col gap-1 border-t border-slate-700 pt-3">
      <span className="text-xs text-slate-400">
        {t('ห้อง')} <b className="tracking-widest text-white">{online.code}</b> · {online.opponentHere ? t('● คู่แข่งอยู่ในห้อง') : t('○ คู่แข่งออกจากห้อง')}
      </span>
      <button
        type="button"
        className="rounded-lg bg-rose-700/80 px-3 py-1.5 text-sm font-bold text-white hover:bg-rose-600"
        onClick={() => {
          if (playing) {
            void askConfirm(t('ยอมแพ้เกมนี้?'), { confirm: t('ยอมแพ้'), danger: true }).then((ok) => ok && useGame.getState().dispatch({ type: 'concede', player: online.me }));
          } else void askConfirm(online.spectator ? (useGame.getState().duel ? t('ออกจากการชมแล้วกลับห้องดวล?') : t('ออกจากการชมแล้วกลับหน้าชมการดวล?')) : t('ออกจากเกม?'), { confirm: online.spectator ? t('ออกจากการชม') : t('ออกจากเกม') }).then((ok) => ok && useGame.getState().onlineLeave());
        }}
      >
        {playing ? t('ยอมแพ้') : online.spectator ? t('ออกจากการชม') : t('ออกจากเกม')}
      </button>
    </div>
  );
}

/** ในตั้งค่าตอนดวลกับบอท: ยอมแพ้ */
function BotConcede() {
  const botSeat = useGame((s) => s.botSeat);
  const winner = useGame((s) => s.state.winner);
  if (!botSeat || winner) return null;
  return (
    <div className="flex flex-col gap-1 border-t border-slate-700 pt-3">
      <button
        type="button"
        className="rounded-lg bg-rose-700/80 px-3 py-1.5 text-sm font-bold text-white hover:bg-rose-600"
        onClick={() => {
          void askConfirm(t('ยอมแพ้เกมนี้?'), { confirm: t('ยอมแพ้'), danger: true }).then((ok) => ok && useGame.getState().dispatch({ type: 'concede', player: opponentOf(botSeat) }));
        }}
      >
        {t('ยอมแพ้')}
      </button>
    </div>
  );
}

/** ปุ่มตั้งค่าในเกม: เปิดหน้าต่างตั้งค่า (แท็บการเล่น: ยอมแพ้ / ออกจากห้อง) */
function Settings() {
  const [open, setOpen] = useState(false);
  const online = useGame((s) => s.online);
  const extra = online ? <OnlineExit /> : <BotConcede />;
  return (
    <>
      <button type="button" className={ICON_BTN} onClick={() => setOpen(true)} title={t('ตั้งค่า')}>
        <Icon name="settings" />
      </button>
      {open && <SettingsDialog onClose={() => setOpen(false)} playExtra={extra} />}
    </>
  );
}

/** สลับหน้า: หน้าหลัก / Lobby / ดูเด็ค / กระดาน */
export function App() {
  const screen = useGame((s) => s.screen);
  useBgmDirector();
  // ต้องล็อกอินก่อนเข้าเกม: เปิดแอปเริ่มที่หน้าไตเติลเสมอ · ออกจากระบบ = กลับหน้าไตเติล
  const user = useAccount((s) => s.user);
  // /?fieldtest (dev / build ทดสอบเท่านั้น): ข้ามหน้าไตเติล
  const fieldTest = !!(import.meta.env.DEV || import.meta.env.VITE_PERF_HOOKS) && new URLSearchParams(location.search).has('fieldtest');
  const [entered, setEntered] = useState(fieldTest);
  useEffect(() => {
    if (!user && !fieldTest) setEntered(false);
  }, [user, fieldTest]);
  const gated = !entered || !user;
  // ป้ายประกาศ: ปิดปรับปรุง = แทนทั้งแอป (กำลังดวลอยู่ = เล่นจบก่อน · เครื่องแอดมินผ่านได้)
  const { maintenance } = useAnnounce(5000);
  // มือถือแนวนอน: กระดานเกมต้องการความสูง 860 ส่วนหน้าเมนูใช้น้อยกว่า (ย่อน้อยลง ปุ่ม/ตัวหนังสือใหญ่ขึ้น)
  useEffect(() => {
    const w = window as unknown as { __fitH?: number; __refit?: () => void };
    w.__fitH = screen === 'game' && !gated ? 860 : 640;
    w.__refit?.();
  }, [screen, gated]);
  if (ADMIN_PAGE) {
    return (
      <Suspense fallback={null}>
        <AdminAnnounce />
      </Suspense>
    );
  }
  if (maintenance && !isAdminDevice() && !(screen === 'game' && !gated)) {
    return (
      <>
        <MaintenanceScreen m={maintenance} />
        <RotateHint />
      </>
    );
  }
  if (gated) {
    return (
      <>
        <Login onEnter={() => setEntered(true)} />
        {/* ธีมเทศกาล: หิมะ (components/SeasonFx.tsx) */}
        <SeasonLayer />
        <AnnounceBar />
        <UpdateNotice />
        <GameDataPill />
        <RotateHint />
        <ConfirmHost />
      </>
    );
  }
  return (
    // error ตอน render จุดไหนก็ตาม = แผงเกิดข้อผิดพลาด + ปุ่มเล่นต่อ แทนจอดำทั้งแอป (components/CrashGuard.tsx)
    <CrashGuard>
      {/* เพิ่งเข้าจากหน้าไตเติล: แสงวาบจางออก */}
      <div className="pointer-events-none fixed inset-0 z-[150] bg-white" style={{ animation: 'login-flash-out 0.6s ease-out both' }} />
      {screen === 'home' ? <Home /> : screen === 'solo' ? <Solo /> : screen === 'lobby' ? <Lobby /> : screen === 'decks' ? <DeckViewer /> : screen === 'mydeck' ? <MyDeck /> : screen === 'builder' ? <DeckBuilder /> : screen === 'packs' ? <PackLab /> : <GameScreen />}
      {/* ธีมเทศกาล: หิมะ ทุกหน้านอกกระดานเกม (ฉากเปิด/หน้าผลการดวลใส่เองใน MatchIntro / MatchResult) */}
      {screen !== 'game' && <SeasonLayer />}
      {screen !== 'game' && <ErrorToast />}
      {/* คำชวนเข้าห้องดวล / คำขอเป็นเพื่อน: ทุกหน้านอกกระดานเกม */}
      {screen !== 'game' && <FriendToasts />}
      {/* ป้ายประกาศจากเซิร์ฟเวอร์: แถบบน (นอกเกม) / แถบเล็ก (ระหว่างดวล) · ป๊อปอัปไม่เด้งกลางเกม */}
      <AnnounceBar place={screen === 'game' ? 'game' : screen === 'home' ? 'home' : 'page'} />
      {screen !== 'game' && <AnnouncePopup />}
      {/* อัปเดตแอป: แจ้งเวอร์ชันใหม่ / มีอะไรใหม่หลังอัปเดต */}
      <UpdateNotice />
      {/* ดาวน์โหลดข้อมูลเกมทั้งหมด: ชวนครั้งแรก (หน้าหลัก) + ป้ายความคืบหน้า */}
      {screen === 'home' && <GameDataAsk />}
      <GameDataPill />
      <WhatsNew />
      <FpsMeter />
      {/* หน้าต่างยืนยัน / แจ้งเตือนในแอป (แทน confirm() / alert() ของเบราว์เซอร์) */}
      <ConfirmHost />
      {/* มือถือ: เล่นแนวนอนเท่านั้น (ทุกหน้า) · แท็บเล็ต/iPad: เฉพาะหน้าเล่นเกม */}
      <RotateHint tablet={screen === 'game'} />
    </CrashGuard>
  );
}

/** ถือมือถือแนวตั้ง: เกมเล่นแนวนอนเท่านั้น */
function RotateHint({ tablet = false }: { tablet?: boolean }) {
  if (!usePortraitPhone(tablet)) return null;
  return (
    <div className="fixed inset-0 z-[200] flex flex-col items-center justify-center gap-6 bg-[#05040d]/95 text-center text-white">
      <div className="text-7xl" style={{ animation: 'rotate-hint 2.4s ease-in-out infinite' }}>
        📱
      </div>
      <div className="text-4xl font-black">{t('หมุนจอเป็นแนวนอน')}</div>
      <div className="text-2xl text-slate-300">{t('เกมนี้เล่นได้เฉพาะแนวนอน')}</div>
    </div>
  );
}

/** ปรับคุณภาพกราฟิกเป็น "ต่ำ" ให้อัตโนมัติ: บอกผู้เล่นครั้งเดียว */
function GfxNotice() {
  const { autoJustLowered, dismissNotice } = useGfx();
  useEffect(() => {
    if (!autoJustLowered) return;
    const t = setTimeout(dismissNotice, 7000);
    return () => clearTimeout(t);
  }, [autoJustLowered, dismissNotice]);
  if (!autoJustLowered) return null;
  return (
    <div className="fixed top-36 left-1/2 z-[58] flex -translate-x-1/2 items-center gap-3 rounded-xl border border-sky-300/50 bg-slate-950/95 py-2 pr-2 pl-4 text-sm shadow-xl">
      <span className="text-slate-200">
        {t('เครื่องนี้แสดงภาพไม่ทัน: ปรับคุณภาพกราฟิกเป็น')} <b className="text-sky-200">{t('ต่ำ')}</b> {t('ให้อัตโนมัติ (เปลี่ยนได้ในตั้งค่า → กราฟิก)')}
      </span>
      <button type="button" onClick={dismissNotice} className="rounded px-2 text-slate-400 hover:text-white">
        ✕
      </button>
    </div>
  );
}

/**
 * กระดานสูงเกินพื้นที่ (จอเตี้ย / สนามการ์ดเยอะ) = ย่อทั้งกระดานลงให้พอดี แทนการล้นจอจนต้องเลื่อนเอง (เจ้าของโปรเจกต์รายงาน)
 * ย่อด้วย transform (กระดานใช้ transform อยู่แล้ว: เอียง / จอสั่น · หน้าต่างลอย portal ออกไปนอกกระดาน) แล้วหักความสูงที่หายไปด้วย marginBottom
 */
/** ย่อได้ต่ำสุดตามตั้งค่า "ขนาดกระดาน" (ย่อถึงแล้วยังไม่พอ = เลื่อนดู) */
const BOARD_MIN_SCALE = { auto: 0.8, large: 1, fit: 0.6 } as const;

function BoardFit({ children, wide }: { children: React.ReactNode; /** กระดานถูกย่อตามความสูง = ขยายความกว้างชดเชย (เต็มพื้นที่เท่าเดิม) */ wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ scale: 1, lost: 0 });
  const minScale = BOARD_MIN_SCALE[usePrefs((p) => p.boardScale)] ?? 0.8;
  useLayoutEffect(() => {
    const el = ref.current;
    const main = el?.parentElement;
    if (!el || !main) return;
    const measure = () => {
      // ความสูงจริงของกระดาน (ไม่นับ transform) เทียบกับพื้นที่ที่เหลือใน main หลังหักแถบบน/ล่าง
      // โซนเน็กซัสที่ยืด (เน็กซัสหลายใบ): ไม่นับส่วนที่ยืด = ไม่ย่อทั้งกระดาน (การ์ดอื่นขนาดเท่าเดิม · เลื่อนจอดูแถวล่างแทน · เจ้าของโปรเจกต์ 2026-12-21)
      const extra = [...el.querySelectorAll<HTMLElement>('[data-fit-extra]')].reduce((n, x) => n + Math.max(0, x.offsetHeight - Number(x.dataset.fitExtra)), 0);
      const natural = el.offsetHeight - extra;
      // จุดหมุนของการเอียงกระดานไม่เลื่อนตามส่วนที่ยืด (เลื่อน = การ์ดทุกใบบนจอเล็ก/ใหญ่ขึ้นตามมุมมอง)
      el.style.setProperty('--fit-extra', `${extra}px`);
      const others = [...main.children].filter((c) => c !== el).reduce((n, c) => n + (c as HTMLElement).offsetHeight, 0);
      const gaps = parseFloat(getComputedStyle(main).rowGap || '0') * Math.max(0, main.children.length - 1);
      const avail = main.clientHeight - others - gaps;
      const scale = natural > avail + 1 && avail > 0 ? Math.max(minScale, avail / natural) : 1;
      setFit((f) => (Math.abs(f.scale - scale) < 0.005 ? f : { scale, lost: natural * (1 - scale) }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    ro.observe(main);
    return () => ro.disconnect();
  }, [minScale]);
  return (
    <div
      ref={ref}
      data-board-fit={fit.scale}
      className="flex flex-1 flex-col"
      style={fit.scale < 1 ? { transform: `scale(${fit.scale})`, transformOrigin: '50% 0', marginBottom: -fit.lost, ...(wide ? { width: `${100 / fit.scale}%`, marginLeft: `${(100 - 100 / fit.scale) / 2}%` } : {}) } : undefined}
    >
      {children}
    </div>
  );
}

function GameScreen() {
  // ตั้งค่า → ความกว้างสนาม (คอมเท่านั้น) · จอสัมผัส = กว้างเท่าเดิม (index.html ย่อหน้าให้พอดีอยู่แล้ว)
  const wideBoard = usePrefs((p) => p.wideBoard);
  const wide = wideBoard && !isCoarsePointer();
  const tutorialFocus = useTutorialFocus();
  const [inspector, setInspector] = useState(true);
  // โหมดลดเอฟเฟกต์อัตโนมัติ: วัดเฟรมเรตบนกระดานหลังฉากเปิดเกม/แอนิเมชันจบ
  const settled = useGame((s) => !s.fx.some((f) => f.kind === 'intro') && !(s.pregame && !s.pregame.chosen));
  useEffect(() => {
    if (settled) return probeGfx();
  }, [settled]);
  // จอเตี้ยจนกระดานล้น: เข้าเกม (ฉากเปิดจบ) = เลื่อนให้เห็นสนามฝั่งเราครบ (Reserve / Life อยู่ล่าง) ไม่ต้องเลื่อนเอง · ครั้งเดียวต่อเกม
  useEffect(() => {
    if (!settled) return;
    const m = document.querySelector('main');
    if (m && m.scrollHeight > m.clientHeight + 1) m.scrollTop = m.scrollHeight;
  }, [settled]);
  // ผู้เล่นที่ถือเทิร์นอยู่ด้านล่าง (มือใหญ่ กดง่าย) เว้นแต่ตั้งมุมมองคงที่
  const bottom = useGame(viewPlayer);
  const top = opponentOf(bottom);
  // 2VS2: มือของคนที่สองของแต่ละทีม
  // 1VS2: ฝั่งที่เล่นคนเดียวไม่มีมือ/ป้ายคนที่สอง
  const topTeam = useGame((s) => !!s.state.players[opponentOf(viewPlayer(s))].partner);
  const bottomTeam = useGame((s) => !!s.state.players[viewPlayer(s)].partner);
  // มือมุมขวาล่าง: ปุ่มมุมขวาล่าง (ดูการ์ด / Chain / Log) ย้ายไปแถวปุ่มมุมซ้ายบน · AUTO อยู่ข้างปุ่ม PASS ในแถบกลาง
  const docked = usePrefs((p) => p.handDock) && !bottomTeam && !lessonRunning();
  const partnerHidden = useGame((s) => s.partnerHandHidden);
  const newgen = useGfx().newgen;
  // NewGen: ฉาก WebGL เอียงตามเมทริกซ์ของ .board-tilt (components/newgen/boardSpace.ts) · DOM ที่เหลือ (ป้าย/ปุ่ม/คอร์) เอียงตามเดิม
  const tilt = usePrefs((p) => p.boardTilt);
  const replay = useGame((s) => !!s.replay);

  return (
    <div data-no-season className="game-bg relative flex h-screen min-w-[1200px] overflow-hidden">
      {/* ออร่าฝั่งที่ต้องตัดสินใจ: อยู่หลังกระดาน ไม่บังการ์ด */}
      <TurnAura />
      {/* NewGen: พื้นสนาม + การ์ดบนสนามวาดด้วย WebGL ใต้กระดาน (DOM ของแผ่นสนาม/ภาพการ์ดโปร่งใส · ป้าย/ปุ่ม/คอร์ยังเป็น DOM) */}
      {newgen && <NewGenBoard />}
      {/* กระดาน */}
      <div className="relative z-[1] flex min-w-0 flex-1 flex-col">
        <Toolbar extra={docked ? <CornerButtons inspector={inspector} setInspector={setInspector} inline /> : undefined} />
        {/* สนามการ์ดเยอะจนกระดานสูงเกินจอ = เลื่อนได้ แต่ซ่อนแถบ scroll (เส้นยาวด้านขวาทำให้เสียบรรยากาศ · ผู้เล่นรายงาน) */}
        <main data-game-main className={`mx-auto flex min-h-0 w-full ${wide ? 'max-w-[min(1760px,95%)]' : 'max-w-[1380px]'} flex-1 flex-col gap-1.5 no-scrollbar overflow-x-hidden overflow-y-auto px-3 pt-0 pb-0`}>
          {/* เว้นที่ให้มือคู่แข่งแบบพัดที่ลอยอยู่ขอบบน · 1VS1: พัดคู่แข่งเลื่อนขึ้นจนเห็นแค่ขอบล่างของหลังการ์ด (จำนวนการ์ดอยู่ที่ป้ายชื่อ) → เว้นน้อยลง กระดานใหญ่ขึ้น (ผู้เล่นรายงาน: จอเตี้ยกระดานเล็ก) */}
          <div className={`${topTeam ? 'h-[56px]' : 'h-[22px]'} shrink-0`} />
          {/* โต๊ะ: สนามสองฝั่ง + แถบกลาง เอียงเป็นระนาบเดียว (ตั้งค่า → กราฟิก → เอียงกระดาน) */}
          {/* data-shake = ชั้นที่จอสั่น (แยกจาก main ที่ซูมกระแทก: แอนิเมชันสองตัวคนละ element → การ์ดจอทำแทนได้ทั้งคู่ ไม่ต้องวาดกระดานใหม่ทุกเฟรม) */}
          <BoardFit wide={wide}>
          <div data-shake className="flex flex-1 flex-col">
            <div className={`board-tilt flex flex-1 flex-col gap-1.5 ${tilt ? 'tilted' : ''}`}>
              <PlayerMat player={top} top />
              <div data-setup="bar" className="sticky top-0 bottom-0 z-30 shrink-0">
                {replay ? <ReplayBar /> : <PromptBar />}
              </div>
              <PlayerMat player={bottom} />
            </div>
          </div>
          </BoardFit>
          {/* เว้นที่ด้านล่าง: ป้ายชื่อเรา (ซ้ายล่าง) / แผงมือ (ขวาล่าง) / พัดมือกลางจอ อยู่ในแถบนี้ ไม่ทับกระดาน */}
          <div className={`${docked ? "h-[56px]" : "h-[104px]"} shrink-0`} />
        </main>
        <HandFan player={top} top peek={!topTeam} />
        <BottomHand player={bottom} />
        {/* 2VS2: มือของคนที่สองของแต่ละทีม (พัดเดียวกับคนหลัก แบ่งครึ่งจอ: คู่แข่ง 2 = บนซ้าย · เพื่อนร่วมทีม = ล่างขวา หงายหน้า ดูได้อย่างเดียว) */}
        {topTeam && <HandFan player={top} top partner />}
        {bottomTeam && !partnerHidden && <HandFan player={bottom} partner />}
        {/* ปฏิเสธเบิร์ส/แฟลชที่จำไว้: ป้ายเหนือการ์ดในมือ + ตอบให้เอง */}
        {!replay && <AutoDeclineBar />}
        {/* การ์ดในมือคู่แข่งที่ถูกเอฟเฟกต์เปิดให้ดู: อ่านต่อได้หลังฉากพัดการ์ดจบ */}
        <HandPeek />
      </div>

      {/* HUD: ป้ายผู้เล่น / รายละเอียดการ์ดลอย / ปุ่มมุมขวาล่าง */}
      <FinalBlowWarning />
      {/* ออนไลน์: หลุด / ส่งแล้วรอนาน / คู่แข่งไม่ตอบสนอง */}
      <NetWarning />
      <AfkWatch />
      <ClockDriver />
      <FlashCue />
      <GfxNotice />
      <PlayerPlate player={bottom} corner="bottom-left" />
      <PlayerPlate player={top} corner="top-right" />
      {/* 2VS2: โปรไฟล์ย่อของคนที่สองของแต่ละทีม */}
      {bottomTeam && <TeamMiniPlate player={bottom} corner="bottom-right" />}
      {topTeam && <TeamMiniPlate player={top} corner="top-left" />}
      <FloatingInspector enabled={inspector && !tutorialFocus} />
      <InGameCardSheetHost />
      {!docked && <CornerButtons inspector={inspector} setInspector={setInspector} />}

      <AttackArrow />
      <DragGhost />
      <CoreDragGhost />
      {/* NewGen: แคนวาสวาดการ์ดในฉาก FX (แยกตาม z ของฉาก) · ต้องอยู่ก่อน FxLayer = ใต้ฉากที่ z เท่ากัน */}
      {newgen && <NewGenFxMirror />}
      <FxLayer />
      <DrawPrompt />
      <MulliganPrompt />
      <TutorialOverlay />
      <PlayDialog />
      <ChoiceDialog />
      <SummonPanel />
      <TrashDialog />
      <TrashSummonFan />
      <ShownFan />
      <ErrorToast />
    </div>
  );
}

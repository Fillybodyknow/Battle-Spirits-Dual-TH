import { useState, type ReactNode } from 'react';
import { portalRoot } from '../portal';
import { createPortal } from 'react-dom';
import type { GameState } from '@bs/engine';
import { useNet } from '../online/net';
import { actingPlayer, controls, isFxBlocking, useGame, viewPlayer } from '../store';
import { t } from '../i18n';

type Step = GameState['phase'];

/** ลำดับสเต็ปในเทิร์น พร้อมไอคอน (SVG กรอบ 24×24 เท่ากันทุกอัน: ตัวอักษรพิเศษขนาดไม่เท่ากัน แถวดูเอียง) และชื่อ */
export const STEPS: { id: Step; label: string; icon: ReactNode }[] = [
  { id: 'start', label: 'Start', icon: <path d="M12 3 21 12 12 21 3 12Z" /> },
  { id: 'core', label: 'Core', icon: <path d="M12 3 20 7.5V16.5L12 21 4 16.5V7.5Z M12 3V12 M4 16.5 12 12 20 16.5" /> },
  { id: 'draw', label: 'Draw', icon: <path d="M4 6.5H14V21H4Z M8 6.5V3H20V17.5H14" /> },
  { id: 'refresh', label: 'Refresh', icon: <path d="M20 12A8 8 0 1 1 17.2 5.9 M20.5 3V8H15.5" /> },
  { id: 'main', label: 'Main', icon: <path d="M12 3 14.4 9.6 21 12 14.4 14.4 12 21 9.6 14.4 3 12 9.6 9.6Z" /> },
  { id: 'attack', label: 'Attack', icon: <path d="M4 4 16.5 16.5 M20 4 7.5 16.5 M13.5 19.5 19.5 13.5 M4.5 13.5 10.5 19.5 M17 17 20.5 20.5 M7 17 3.5 20.5" /> },
  { id: 'end', label: 'End', icon: <path d="M5 4V20 M5 5H19L15.5 9.5 19 14H5" /> },
];
const HEX = 'polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%)';

/** รอผลของ "จบ Main" นานสุดเท่านี้ */
const END_WAIT_MS = 10_000;

/**
 * เลือกไป End Step จาก Main: จบ Attack Step ต่อให้เมื่อเข้าถึงแล้ว
 * ออนไลน์ = ผลของ "จบ Main" มาถึงทีหลัง (เซิร์ฟเวอร์ตอบก่อน) จะเช็กทันทีไม่ได้ ไม่งั้นค้างที่ Attack Step ต้องกดจบซ้ำ (ผู้เล่นรายงาน 2027-01-01)
 * 2VS2: เรากดแล้วแต่เพื่อนร่วมทีมยังไม่กดจบ Main = รอเพื่อนต่อ (ไม่จำกัดเวลา) แล้วจบ Attack Step ของเราให้เอง
 *   (เดิมเลิกรอทันที: กด End พร้อมกันแล้วคำสั่งของคนที่กดก่อนหาย ต่างคนต่างรอ = เหมือนเกมค้าง · เจ้าของโปรเจกต์รายงาน 2027-01-02)
 * มีอะไรให้ตัดสินใจระหว่างนั้น (เอฟเฟกต์ตอนเริ่ม Attack Step) / เปลี่ยนเทิร์น / เซิร์ฟเวอร์ไม่รับ = หยุด
 */
function endAttackWhenReady(player: GameState['turnPlayer'], turn: number) {
  let done = false;
  let offs: (() => void)[] = [];
  const stop = () => {
    done = true;
    offs.forEach((f) => f());
  };
  /** เรากดจบ Main แล้ว เหลือรอเพื่อนร่วมทีม */
  const waitsPartner = () => {
    const { state: s, online } = useGame.getState();
    return s.phase === 'main' && !!s.seatsReady?.includes(online?.seat ?? 0);
  };
  const check = () => {
    if (done) return;
    const { state: s, online, dispatch } = useGame.getState();
    const waiting = !!online && useNet.getState().pendingSince !== null;
    if (s.winner || s.turn !== turn || s.turnPlayer !== player || (s.phase !== 'main' && s.phase !== 'attack') || s.choice || s.battle) return stop();
    if (waiting || waitsPartner()) return;
    stop();
    if (s.phase === 'attack') dispatch({ type: 'endAttackStep', player });
  };
  check();
  if (done) return;
  offs = [useGame.subscribe(check), useNet.subscribe(check)];
  // ครบเวลาแล้วยังรอเพื่อนอยู่ = นับเวลาใหม่ (เวลานี้กันแค่เซิร์ฟเวอร์ไม่ตอบ)
  const arm = (): ReturnType<typeof setTimeout> => setTimeout(() => (waitsPartner() ? (timer = arm()) : stop()), END_WAIT_MS);
  let timer = arm();
  offs.push(() => clearTimeout(timer));
}

/**
 * สเต็ปที่ผู้เล่นถือเทิร์นเปลี่ยนไปได้ตอนนี้ (ไม่มีอะไรค้างให้ตัดสินใจ)
 * null = เปลี่ยนสเต็ปไม่ได้ตอนนี้
 */
export function useStepSelect(): { phase: Step; attack: 'ok' | 'skip' | null; end: boolean; go: (to: Step) => void } | null {
  const state = useGame((s) => s.state);
  const online = useGame((s) => s.online);
  const blocking = useGame((s) => isFxBlocking(s.fx));
  const truth = useGame((s) => s.truth);
  const evolveCard = useGame((s) => s.evolveCard);
  const actor = actingPlayer(state);
  if (online && online.status !== 'playing') return null;
  if (state.winner || blocking || truth || evolveCard || state.choice || state.battle) return null;
  if (state.phase !== 'main' && state.phase !== 'attack') return null;
  if (actor !== state.turnPlayer || !controls({ online }, actor)) return null;

  const player = state.turnPlayer;
  // เทิร์นแรกของผู้เริ่มก่อน: ข้าม Attack Step (จบ Main = จบเทิร์น)
  const skipsAttack = state.turn === 1 && state.config.firstPlayerSkipsAttackStep;
  const go = (to: Step) => {
    const { dispatch } = useGame.getState();
    if (state.phase === 'main') {
      if (!dispatch({ type: 'endMain', player }) || to !== 'end') return;
      // ไป End: ผ่าน Attack Step ต่อเลยถ้าไม่มีอะไรค้าง (เช่นเอฟเฟกต์ตอนเริ่ม Attack Step)
      endAttackWhenReady(player, state.turn);
    } else if (state.phase === 'attack' && to === 'end') {
      dispatch({ type: 'endAttackStep', player });
    }
  };
  return { phase: state.phase, attack: state.phase === 'main' ? (skipsAttack ? 'skip' : 'ok') : null, end: true, go };
}

/** หน้าต่างเลือกสเต็ป: แถวหกเหลี่ยมตามลำดับสเต็ป สเต็ปที่ไปได้กดได้ */
export function StepSelectDialog({ onClose }: { onClose: () => void }) {
  const ctl = useStepSelect();
  if (!ctl) return null;
  const cur = STEPS.findIndex((s) => s.id === ctl.phase);
  const pick = (to: Step) => {
    ctl.go(to);
    onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 backdrop-blur-[2px]" onClick={onClose} style={{ animation: 'fx-fade-in 0.15s ease-out both' }}>
      <div
        className="relative w-[min(860px,94vw)] overflow-hidden rounded-2xl border border-sky-300/30 bg-gradient-to-b from-slate-900/95 via-[#0b1730]/95 to-slate-950/95 shadow-[0_20px_60px_rgba(0,0,0,0.7)]"
        onClick={(e) => e.stopPropagation()}
        style={{ animation: 'step-pop 0.22s cubic-bezier(.2,.9,.3,1.2) both' }}
      >
        <div className="border-b border-white/10 bg-black/30 py-2.5 text-center text-sm font-bold tracking-wide text-sky-100">{t('เลือกสเต็ปที่จะไป')}</div>
        {/* 7 ช่องกว้างเท่ากัน: เส้นเชื่อม · หกเหลี่ยม · ป้ายสถานะใต้ปุ่ม (ทุกช่องโครงเดียวกัน = ซ้ายขวาสมดุล) */}
        <div className="flex px-8 pt-8 pb-5">
          {STEPS.map((st, i) => {
            const isCur = i === cur;
            const past = i < cur;
            const target = st.id === 'attack' ? ctl.attack === 'ok' : st.id === 'end' ? ctl.end && !isCur : false;
            const note = isCur ? t('ตอนนี้') : target ? t('ไปสเต็ปนี้') : past ? t('ผ่านแล้ว ✓') : st.id === 'attack' && ctl.attack === 'skip' ? t('เทิร์นแรกข้าม') : '';
            const tone = isCur ? 'text-amber-200' : target ? 'text-white' : past ? 'text-amber-100/55' : 'text-slate-500';
            return (
              <div key={st.id} className="relative flex min-w-0 flex-1 flex-col items-center">
                {i > 0 && <div className={`absolute top-[37px] right-[calc(50%+44px)] left-[calc(-50%+44px)] h-0.5 ${i <= cur ? 'bg-amber-300/50' : 'bg-slate-500/40'}`} />}
                <button
                  type="button"
                  data-tutorial={`step-${st.id}`}
                  disabled={!target}
                  onClick={() => pick(st.id)}
                  className={`group relative flex h-[76px] w-[88px] shrink-0 flex-col items-center justify-center gap-1 transition ${
                    target ? 'cursor-pointer hover:-translate-y-1 hover:scale-105' : 'cursor-default'
                  }`}
                  style={{ clipPath: HEX }}
                >
                  <span
                    className={`absolute inset-0 ${
                      isCur
                        ? 'bg-gradient-to-b from-amber-200 via-amber-400 to-amber-600'
                        : target
                          ? 'bg-gradient-to-b from-sky-200 via-sky-400 to-indigo-600 group-hover:from-white group-hover:via-sky-300'
                          : past
                            ? 'bg-[#7a6433]'
                            : 'bg-slate-600'
                    }`}
                  />
                  <span
                    className={`absolute inset-[3px] ${isCur ? 'bg-[#2a1d05]' : target ? 'bg-[#0d1d3a] group-hover:bg-[#14305c]' : past ? 'bg-[#15161d]' : 'bg-slate-900'}`}
                    style={{ clipPath: HEX }}
                  />
                  <svg viewBox="0 0 24 24" aria-hidden className={`relative h-5 w-5 ${isCur ? 'text-amber-300' : target ? 'text-sky-200' : tone}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
                    {st.icon}
                  </svg>
                  <span className={`relative text-sm leading-none font-black ${tone}`}>{st.label}</span>
                </button>
                <div className={`mt-2 h-4 text-xs leading-4 whitespace-nowrap ${isCur ? 'font-black text-amber-300' : target ? 'font-bold text-sky-300' : 'text-slate-400'}`}>{note}</div>
              </div>
            );
          })}
        </div>
        <div className="flex justify-center pb-6">
          <button type="button" onClick={onClose} className="btn-steel rounded-lg px-10 py-2 text-sm font-bold">
            {t('ยกเลิก')}
          </button>
        </div>
      </div>
    </div>,
    portalRoot(),
  );
}

const STEP_LABEL: Record<Step, string> = { start: 'Start', core: 'Core', draw: 'Draw', refresh: 'Refresh', main: 'Main', attack: 'Attack', end: 'End' };

/**
 * ป้าย Turn/Step กลางแถบกลางกระดาน
 * เทิร์นของเรา (ฝั่งล่าง) = วงกลมสีฟ้า · เทิร์นคู่แข่ง = หกเหลี่ยมสีแดง (ขอบทองทั้งคู่)
 * กดได้เมื่อเปลี่ยนสเต็ปได้ → เปิดหน้าต่างเลือกสเต็ป
 */
export function TurnBadge() {
  const turn = useGame((s) => s.state.turn);
  const phase = useGame((s) => s.state.phase);
  const ours = useGame((s) => viewPlayer(s) === s.state.turnPlayer);
  const ctl = useStepSelect();
  const [open, setOpen] = useState(false);
  const shape = ours ? { borderRadius: '9999px' } : { clipPath: HEX };
  return (
    <>
      <button
        type="button"
        data-tutorial="turn-badge"
        key={`${turn}-${phase}`}
        disabled={!ctl}
        onClick={() => setOpen(true)}
        title={ctl ? t('กดเพื่อเลือกสเต็ปที่จะไป') : undefined}
        className={`group absolute top-1/2 left-1/2 z-20 -translate-x-1/2 -translate-y-1/2 ${ours ? 'h-[60px] w-[60px]' : 'h-[58px] w-[68px]'} ${
          ctl ? 'cursor-pointer' : 'cursor-default'
        }`}
        style={{ animation: 'fx-chain-in 0.4s ease-out both' }}
      >
        {/* ขอบทอง */}
        <span
          className={`absolute inset-0 bg-gradient-to-b from-amber-100 via-amber-400 to-amber-700 transition ${ctl ? 'group-hover:brightness-125' : ''}`}
          style={{ ...shape, boxShadow: ours ? '0 0 14px rgba(56,189,248,0.6)' : undefined }}
        />
        {/* ตัวป้าย */}
        <span
          className={`absolute inset-[3px] flex flex-col items-center justify-center ${
            ours
              ? 'bg-[radial-gradient(circle_at_50%_30%,#7dd3fc_0%,#2563eb_45%,#1e1b6b_100%)]'
              : 'bg-[radial-gradient(circle_at_50%_30%,#fb7185_0%,#be123c_45%,#4c0519_100%)]'
          }`}
          style={shape}
        >
          <span className="text-[10px] leading-none font-bold text-white/85">Turn {turn}</span>
          <span className="text-[15px] leading-tight font-black text-white italic [text-shadow:0_1px_2px_rgba(0,0,0,0.6)]">{STEP_LABEL[phase]}</span>
        </span>
        {/* กดได้: วงแสงกระพริบรอบป้าย */}
        {ctl && (
          <span
            className="pointer-events-none absolute -inset-1 border-2 border-sky-200/70"
            style={{ ...shape, animation: 'turn-badge-ping 1.8s ease-out infinite' }}
          />
        )}
      </button>
      {open && ctl && <StepSelectDialog onClose={() => setOpen(false)} />}
    </>
  );
}

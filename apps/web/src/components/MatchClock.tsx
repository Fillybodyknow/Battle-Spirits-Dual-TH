/**
 * นาฬิกาจับเวลาออนไลน์ 1VS1 (online/clock.ts · ข้อตกลงใน CLAUDE.md หัวข้อ "นาฬิกาจับเวลา")
 * - ClockDriver: นับเวลาที่เราใช้ (เกมรอเรากด + แอนิเมชันจบแล้ว + ไม่มี action ค้างส่ง) · หมด = ส่งแพ้เอง
 *   ระหว่างรอคู่แข่ง: ประมาณเวลาที่เขาใช้ (แสดงผล) · เกินเวลาที่เหลือของเขา + CLOCK_GRACE_MS = ส่งแพ้แทน (เครื่องเขาเงียบ)
 * - ClockBadge: เวลาที่เหลือบนป้ายชื่อ (PlayerPlate) · ฝ่ายที่เวลากำลังเดิน = ป้ายใหญ่ · เพดานเทิร์นแสดงเมื่อเหลือไม่เกิน 60 วิ
 * - TimeWarning: ป้ายนับถอยหลังใหญ่กลางจอ (AfkWatch เป็นคนเลือกว่าอะไรใกล้หมดก่อน: เวลา / ไม่มีการกระทำ)
 */
import { useEffect } from 'react';
import { create } from 'zustand';
import { actorOf, opponentOf, type PlayerId } from '@bs/engine';
import { concedeTimeout, forfeitOpponent, isFxBlocking, useGame } from '../store';
import { addPending, CLOCK_GRACE_MS, clockLeft, clockMin, formatClock, newTally, pendingSpent } from '../online/clock';
import { localIdleMs, useNet } from '../online/net';
import { sfx } from '../sfx';

/** ส่งแพ้แทนคู่แข่งได้เมื่อเครื่องเรา "ยังอยู่" (แท็บเปิด + เจ้าของเพิ่งแตะจอ) และคู่แข่งดูเหมือนหายไปจริง (ไม่แตะจอ/หลุด) */
const SELF_IDLE_MAX_MS = 120_000;
const OPP_ACTIVE_MS = 60_000;
import { t } from '../i18n';

const TICK_MS = 200;
const TURN_SHOW_MS = 60_000;

/** เวลาที่กำลังเดินตอนนี้ (ยังไม่อยู่ใน action) ของแต่ละฝ่าย · อัปเดตทุก tick */
const useRunning = create<{ p1: number; p2: number; actor: PlayerId | null }>(() => ({ p1: 0, p2: 0, actor: null }));

export function ClockDriver() {
  useEffect(() => {
    let last = Date.now();
    let oppKey = '';
    let oppSpent = 0;
    let fired = '';
    const timer = setInterval(() => {
      const now = Date.now();
      const dt = Math.min(1000, now - last);
      last = now;
      const g = useGame.getState();
      const on = g.online;
      const cfg = on?.setup?.clock;
      const s = g.truth ?? g.state;
      // จบเกมแล้ว: ค้างเวลาสุดท้ายไว้ (คนที่หมดเวลาเห็น 0:00 ไม่เด้งกลับ)
      if (s.winner && on?.clock) return;
      if (!on || !cfg || on.status !== 'playing' || on.spectator || g.replay || s.players.p1.partner || s.players.p2.partner || !on.clock) {
        if (useRunning.getState().actor !== null) useRunning.setState({ p1: 0, p2: 0, actor: null });
        return;
      }
      const me = on.me;
      const opp = opponentOf(me);
      const actor = actorOf(s);
      const running = !isFxBlocking(g.fx);
      // เวลาของเรา: ไม่นับช่วงที่ส่ง action แล้วรอเซิร์ฟเวอร์ตอบ (ยังเป็นตาเราใน state จนกว่า action จะกลับมา)
      if (actor === me && running && useNet.getState().pendingSince === null) addPending(dt);
      // เวลาของคู่แข่ง (ประมาณ): รีเซ็ตเมื่อมี action ใหม่ / คนที่ต้องกดเปลี่ยน
      const key = `${on.code}|${on.setup!.round}|${on.applied}|${actor}`;
      if (key !== oppKey) {
        oppKey = key;
        oppSpent = 0;
      }
      if (actor === opp && running) oppSpent += dt;
      const mine = pendingSpent();
      useRunning.setState({ [me]: actor === me ? mine : 0, [opp]: oppSpent, actor } as { p1: number; p2: number; actor: PlayerId | null });
      const round = `${on.code}|${on.setup!.round}`;
      if (fired === round) return;
      if (clockMin(cfg, on.clock, me, s.turnPlayer, mine) <= 0) {
        fired = round;
        concedeTimeout();
      } else if (actor === opp && clockMin(cfg, on.clock, opp, s.turnPlayer, oppSpent) <= -CLOCK_GRACE_MS) {
        // ผู้เล่นรายงาน 86.11.1: เครื่องของคนที่ทิ้งเกมไว้ (ค้างที่ state เก่า = เห็นว่ายังรออีกฝ่าย) นับเวลาอีกฝ่ายต่อเรื่อย ๆ
        // แล้วส่ง "อีกฝ่ายหมดเวลา" ทั้งที่อีกฝ่ายเล่นไปแล้ว → ต้องยืนยันว่าเครื่องเรายังอยู่ และคู่แข่งไม่ได้ขยับจริง
        const peer = useNet.getState().peers[opp];
        const oppActive = !!peer && !peer.gone && !!peer.activeAt && now - peer.activeAt < OPP_ACTIVE_MS;
        const selfHere = document.visibilityState === 'visible' && localIdleMs(now) < SELF_IDLE_MAX_MS;
        if (selfHere && !oppActive) {
          fired = round;
          forfeitOpponent();
        }
      }
    }, TICK_MS);
    return () => clearInterval(timer);
  }, []);
  return null;
}

/** เวลาของเราที่เหลือ (ms · เวลารวม/เพดานเทิร์น อันที่น้อยกว่า) เฉพาะตอนเวลาของเรากำลังเดิน · ไม่มีนาฬิกา = null */
export function useMyClockLeft(me: PlayerId): number | null {
  const cfg = useGame((s) => s.online?.setup?.clock);
  const tally = useGame((s) => s.online?.clock);
  const turnPlayer = useGame((s) => (s.truth ?? s.state).turnPlayer);
  const extra = useRunning((s) => s[me]);
  const ticking = useRunning((s) => s.actor === me);
  return cfg && tally && ticking ? clockMin(cfg, tally, me, turnPlayer, extra) : null;
}

/** ช่วงท้ายที่นับเสียงติ๊กทุกวินาที + ป้ายแดงใหญ่ขึ้น */
const URGENT_SEC = 10;

/**
 * นับถอยหลังก่อนแพ้เพราะหมดเวลา (ผู้เล่นขอ 2026-12-20: "กำลังคิดแต่หมดเวลาไม่รู้เรื่องเลย" · เดิมมีแค่ตัวเลขเล็กบนป้ายชื่อ)
 * ไม่รับคลิก = ไม่บังการเล่น · of = วินาทีตอนป้ายเริ่มขึ้น (แถบเวลา)
 */
export function TimeWarning({ sec, of, title, text }: { sec: number; of: number; title: string; text: string }) {
  const urgent = sec <= URGENT_SEC;
  useEffect(() => {
    // ขึ้นป้ายครั้งแรก = เตือน 1 ครั้ง · 10 วิสุดท้าย = ทุกวินาที
    if (sec > 0 && (urgent || sec === of)) sfx('tick');
  }, [sec, of, urgent]);
  return (
    <div data-time-warning={urgent ? 'urgent' : 'warn'} role="alert" className={`pointer-events-none fixed top-20 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-4 overflow-hidden rounded-2xl border-2 px-5 py-2.5 shadow-2xl ${urgent ? 'border-rose-400 bg-rose-950/95' : 'border-amber-300/80 bg-slate-950/95'}`}>
      <span className={`min-w-[2ch] text-center font-black tabular-nums ${urgent ? 'animate-pulse text-6xl text-rose-200' : 'text-4xl text-amber-200'}`}>{sec}</span>
      <span className="flex flex-col">
        <span className={`text-lg leading-tight font-black ${urgent ? 'text-rose-100' : 'text-amber-100'}`}>{title}</span>
        <span className="text-sm font-bold text-slate-200">{text}</span>
      </span>
      <span className={`absolute bottom-0 left-0 h-1 w-full origin-left transition-transform duration-500 ease-linear ${urgent ? 'bg-rose-400' : 'bg-amber-300'}`} style={{ transform: `scaleX(${Math.max(0, Math.min(1, sec / of))})` }} />
    </div>
  );
}

/** นาฬิกาก่อน action แรกของ Replay (ค่าคงที่: selector ของ zustand ต้องคืนตัวเดิม) */
const ZERO_TALLY = newTally();

/** เวลาที่เหลือของผู้เล่นนี้บนป้ายชื่อ (ไม่มีนาฬิกา = ไม่แสดง) */
export function ClockBadge({ player, align }: { player: PlayerId; align: 'left' | 'right' }) {
  // Replay: นาฬิกาตามเกมจริง ณ จุดที่ดูอยู่ (นาฬิกาหลัง action ล่าสุดที่เล่นไป · ไม่เดิน)
  const replay = useGame((s) => !!s.replay);
  const cfg = useGame((s) => (s.replay ? s.replay.clock : s.online?.setup?.clock));
  const tally = useGame((s) => (s.replay ? (s.replay.clock ? (s.replay.times?.[s.replay.index - 1]?.tally ?? ZERO_TALLY) : undefined) : s.online?.clock));
  const turnPlayer = useGame((s) => (s.truth ?? s.state).turnPlayer);
  const team = useGame((s) => !!(s.state.players.p1.partner || s.state.players.p2.partner));
  const extra = useRunning((s) => (replay ? 0 : s[player]));
  const ticking = useRunning((s) => !replay && s.actor === player);
  if (!cfg || !tally || team) return null;
  const left = clockLeft(cfg, tally, player, turnPlayer, extra);
  const min = Math.min(left.bank, left.turn ?? Infinity);
  const tone = min <= 10_000 ? 'text-rose-300 animate-pulse' : min <= 30_000 ? 'text-amber-300' : 'text-slate-200';
  const showTurn = left.turn !== null && left.turn <= TURN_SHOW_MS && left.turn < left.bank;
  return (
    <span data-clock={player} className={`flex items-center gap-1 self-center font-black tabular-nums transition-all duration-200 ${ticking ? 'rounded-md bg-slate-950/90 px-2 py-0.5 text-xl leading-none ring-1 ring-current' : 'text-sm opacity-80'} ${tone} ${align === 'right' ? 'flex-row-reverse' : ''}`} title={t('เวลาที่เหลือ (จบเทิร์นของตัวเองได้เพิ่ม {inc} วิ · ใช้ในเทิร์นเดียวได้ไม่เกิน {cap} วิ)', { inc: cfg.inc, cap: cfg.turnCap })}>
      <svg viewBox="0 0 24 24" className={ticking ? 'h-4 w-4' : 'h-3.5 w-3.5 opacity-60'} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
        <circle cx="12" cy="13" r="8" />
        <path d="M12 9v4l2.5 2M9 3h6" />
      </svg>
      <span>{formatClock(left.bank)}</span>
      {showTurn && <span className="rounded bg-rose-500/25 px-1 text-xs text-rose-200">{t('เทิร์น {time}', { time: formatClock(left.turn!) })}</span>}
    </span>
  );
}

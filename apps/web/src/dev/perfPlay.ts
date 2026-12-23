/**
 * วัด FPS ตลอดเกมจริง (เฉพาะ dev server / build ที่ตั้ง VITE_PERF_HOOKS=1 · ไม่อยู่ในเว็บจริง)
 * __perfPlay.start({ p1, p2 }) = เกมในเครื่อง มุมมองคงที่ฝั่ง p1 · บอทเล่นทั้งสองฝั่งจนจบเกม (รอแอนิเมชันจบก่อนเดินทุกครั้ง)
 * บันทึกทุก 500 ms: FPS / เฟรมช้าสุด / เวลาที่บอทคิด (ms · ผู้เล่นจริงไม่มีส่วนนี้) / ฉากที่กำลังเล่น / เหตุการณ์
 * __perfPlay.report() = รายการบันทึก · __perfPlay.done = จบเกมแล้ว
 */
import { actorOf, botAction, type Action, type PlayerId } from '@bs/engine';
import { db, isFxBlocking, useGame } from '../store';

interface Row { t: number; fps: number; worst: number; bot: number; turn: number; phase: string; fx: string; ev: string }
const rows: Row[] = [];
let done = false;
let running = false;
let botMs = 0;

function fallback(player: PlayerId): Action {
  const s = useGame.getState().state;
  if (s.choice) return { type: 'choose', player, pick: null };
  if (s.mulligan?.length) return { type: 'mulligan', player, redraw: false };
  if (s.battle?.flash) return { type: 'passFlash', player };
  if (s.battle?.step === 'declareBlock') return { type: 'noBlock', player };
  return s.phase === 'main' ? { type: 'endMain', player } : { type: 'endAttackStep', player };
}

function drive() {
  if (!running) return;
  const g = useGame.getState();
  if (g.state.winner && g.screen === 'game') {
    done = true;
    running = false;
    return;
  }
  if (g.screen === 'game') {
    if (g.pregame && !g.pregame.chosen) g.chooseFirst(true);
    else if (!g.fx.some((f) => f.kind === 'banner') && !isFxBlocking(g.fx)) {
      const me = actorOf(g.state);
      if (me) {
        const t0 = performance.now();
        const a = botAction(g.state, db, me, { level: 3 }) ?? fallback(me);
        botMs += performance.now() - t0;
        if (!g.dispatch(a)) g.dispatch(fallback(me));
      }
    }
  }
  setTimeout(drive, 450);
}

function record() {
  let last = 0;
  let start = 0;
  let n = 0;
  let worst = 0;
  let bucket = 0;
  let logLen = useGame.getState().state.log.length;
  const f = (t: number) => {
    if (!start) start = bucket = t;
    if (last) worst = Math.max(worst, t - last);
    last = t;
    n++;
    if (t - bucket >= 500) {
      const g = useGame.getState();
      const log = g.state.log;
      if (log.length < logLen) logLen = 0;
      const ev = [...new Set(log.slice(logLen).map((e) => e.type))].join(',');
      logLen = log.length;
      rows.push({ t: Math.round((t - start) / 100) / 10, fps: Math.round((n * 1000) / (t - bucket)), worst: Math.round(worst), bot: Math.round(botMs), turn: g.state.turn, phase: g.state.phase, fx: [...new Set(g.fx.map((x) => x.kind))].join(','), ev });
      n = 0;
      worst = 0;
      botMs = 0;
      bucket = t;
    }
    if (!done) requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
}

Object.assign(globalThis, {
  __perfPlay: {
    start(decks: { p1: string; p2: string }) {
      rows.length = 0;
      done = false;
      running = true;
      botMs = 0;
      useGame.setState({ fixedView: true });
      useGame.getState().startLocal(decks);
      record();
      setTimeout(drive, 500);
    },
    /** ขับเกมที่เปิดอยู่ (เช่น __scenario) โดยไม่เริ่มใหม่ */
    drive() {
      rows.length = 0;
      done = false;
      running = true;
      botMs = 0;
      record();
      setTimeout(drive, 500);
    },
    report: () => rows,
    get done() {
      return done;
    },
  },
});

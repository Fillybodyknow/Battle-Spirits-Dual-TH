/**
 * แถบควบคุม Replay (Casual Match): แทนแถบคำสั่งกลางกระดาน (PromptBar) ระหว่างดู Replay ไม่บังมือ/สนาม
 * เล่น/หยุด, ทีละ action, ย้อน, ความเร็ว, เลื่อนไปจุดใดก็ได้, เปิดไพ่ทั้งสองฝั่ง
 * เล่นอัตโนมัติ = รอแอนิเมชันของ action ก่อนหน้าจบ (isFxBlocking) แล้วเว้นช่วงตามความเร็ว (x4 = ไม่มีแอนิเมชัน)
 */
import { useEffect } from 'react';
import { exitReplay, isFxBlocking, replaySeek, replaySet, replayStep, useGame } from '../store';
import { PHASES, playerLabel } from '../format';
import { Icon } from './Icon';
import { t } from '../i18n';
import { formatClock } from '../online/clock';

const GAP: Record<1 | 2 | 4, number> = { 1: 700, 2: 250, 4: 40 };

const BTN =
  'flex h-9 min-w-9 shrink-0 items-center justify-center whitespace-nowrap rounded-lg bg-slate-800/90 px-2 text-sm font-bold text-white hover:bg-slate-700 disabled:opacity-40';

export function ReplayBar() {
  const replay = useGame((s) => s.replay);
  const busy = useGame((s) => isFxBlocking(s.fx.filter((f) => f.kind !== 'result')) || s.fx.some((f) => f.kind === 'banner'));
  const turn = useGame((s) => s.state.turn);
  const turnPlayer = useGame((s) => s.state.turnPlayer);
  const phase = useGame((s) => s.state.phase);
  const winner = useGame((s) => s.state.winner);

  // เล่นอัตโนมัติ
  const playing = !!replay?.playing;
  const index = replay?.index ?? 0;
  const speed = replay?.speed ?? 1;
  useEffect(() => {
    if (!playing || (busy && speed !== 4)) return;
    const t = setTimeout(() => {
      if (!replayStep()) replaySet({ playing: false });
    }, GAP[speed]);
    return () => clearTimeout(t);
  }, [playing, busy, index, speed]);

  if (!replay) return null;
  const total = replay.data.actions.length;
  const atEnd = replay.index >= total;
  const pause = () => replaySet({ playing: false });
  const phaseLabel = PHASES.find((p) => p.id === phase)?.label ?? phase;
  return (
    <div className="flex min-h-[52px] items-center gap-2 rounded-xl border border-sky-300/40 bg-slate-950/85 px-3 py-1.5 shadow-lg">
      <span className="shrink-0 rounded bg-sky-500/25 px-2 py-0.5 text-xs font-black tracking-widest text-sky-200">REPLAY</span>
      <span className="w-48 shrink-0 truncate text-sm text-slate-200">
        {winner && atEnd ? (
          <b className="text-yellow-300">{t('{name} ชนะ', { name: playerLabel(winner) })}</b>
        ) : (
          <>
            {t('เทิร์น')} <b className="text-white">{turn}</b> · {playerLabel(turnPlayer)} · {phaseLabel}
          </>
        )}
      </span>
      <button type="button" className={BTN} title={t('กลับไปเริ่มต้น')} onClick={() => (pause(), replaySeek(0))} disabled={replay.index === 0}>
        <Icon name="restart" />
      </button>
      <button type="button" className={BTN} title={t('ย้อนกลับ 1 ขั้น')} onClick={() => (pause(), replaySeek(replay.index - 1))} disabled={replay.index === 0}>
        <Icon name="back" />
      </button>
      <button
        type="button"
        className={`${BTN} w-16 bg-sky-600/90 hover:bg-sky-500`}
        disabled={atEnd && !replay.playing}
        onClick={() => replaySet({ playing: !replay.playing })}
      >
        {replay.playing ? t('หยุด') : t('เล่น')}
      </button>
      <button type="button" className={BTN} title={t('ไปข้างหน้า 1 ขั้น')} onClick={() => (pause(), replayStep())} disabled={atEnd || busy}>
        <Icon name="chevron" />
      </button>
      <button type="button" className={`${BTN} w-11`} title={t('ความเร็ว (x4 = ไม่มีแอนิเมชัน)')} onClick={() => replaySet({ speed: replay.speed === 1 ? 2 : replay.speed === 2 ? 4 : 1 })}>
        x{replay.speed}
      </button>
      <input
        type="range"
        min={0}
        max={total}
        value={replay.index}
        onChange={(e) => (pause(), replaySeek(Number(e.target.value)))}
        className="min-w-24 flex-1 accent-sky-400"
        title={t('เลื่อนไปยังจุดที่ต้องการ')}
      />
      <span className="w-16 shrink-0 text-center text-xs text-slate-400">
        {replay.index}/{total}
      </span>
      <ThinkTime />
      <button
        type="button"
        className={`${BTN} ${replay.reveal ? 'bg-amber-600/80 hover:bg-amber-500' : ''}`}
        title={t('แสดงการ์ดในมือ/เบิร์สของทั้งสองฝั่ง')}
        onClick={() => replaySet({ reveal: !replay.reveal })}
      >
        <Icon name="eye" className="mr-1" />
        {replay.reveal ? t('เปิดไพ่') : t('ปิดไพ่')}
      </button>
      <button type="button" className={`${BTN} gap-1 bg-rose-700/80 px-3 hover:bg-rose-600`} title={t('ออกจาก Replay')} onClick={() => exitReplay()}>
        <Icon name="close" />
        {t('ออก')}
      </button>
    </div>
  );
}

/**
 * เวลาที่ผู้เล่นใช้คิดก่อนกด action ที่เพิ่งเล่นไป (ผู้เล่นขอ 2026-12-20 · มาจาก _t ของนาฬิกาจับเวลา)
 * เกมที่ไม่ได้จับเวลา = ไม่แสดง · นาฬิกาที่เหลือของแต่ละฝั่งอยู่บนป้ายชื่อ (ClockBadge)
 */
function ThinkTime() {
  const last = useGame((s) => (s.replay?.times && s.replay.index > 0 ? s.replay.times[s.replay.index - 1] : null));
  const timed = useGame((s) => !!s.replay?.times);
  if (!timed) return null;
  const sec = last ? last.spent / 1000 : 0;
  const text = !last || !last.player ? '–' : sec < 1 ? t('<1 วิ') : sec < 60 ? t('{n} วิ', { n: Math.round(sec) }) : formatClock(last.spent);
  return (
    <span
      data-replay-think
      className={`flex max-w-44 shrink-0 items-center justify-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums ${sec >= 30 ? 'bg-amber-500/20 text-amber-200' : 'bg-slate-800/80 text-slate-200'}`}
      title={last?.player ? t('{player} ใช้เวลาคิด {time} ก่อน action นี้', { player: playerLabel(last.player), time: text }) : t('เวลาที่ใช้คิดก่อน action ล่าสุด')}
    >
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 opacity-70" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
        <circle cx="12" cy="13" r="8" />
        <path d="M12 9v4l2.5 2M9 3h6" />
      </svg>
      {last?.player && <span className="truncate">{playerLabel(last.player)}</span>}
      <span>{text}</span>
    </span>
  );
}

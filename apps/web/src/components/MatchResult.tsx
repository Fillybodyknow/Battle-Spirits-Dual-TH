import { useEffect, useMemo, useRef, useState } from 'react';
import { opponentOf, type PlayerId } from '@bs/engine';
import { SnowLayer } from './SeasonFx';
import { sfx } from '../sfx';
import { layoutRect, useGame, type Fx, type Rect } from '../store';
import { deckInfo, deckToken } from '../decks';
import { BTN } from './Modal';
import { restartVsBot, vsBotExit, vsBotInfo } from '../bot/vsBot';
import { addExp, matchExp } from '../progression/level';
import { botGame } from '../packs/collection';
import { CoinGain } from '../packs/PackUi';
import { ExpGain } from './LevelBadge';
import { RankedResult } from './RankMedal';
import { ENGINE_VERSION } from '../changelog';
import { packDeck } from '../ranked/deckStats';
import { reportResult } from '../ranked/ranked';
import { MatCracks, defeatScreenOrigin } from './DefeatCracks';
import { AddFriendButton } from './Friends';
import { recordCasual, saveReplay } from '../casualHistory';
import { CASUAL_PREFIX, currentReplayData, exitReplay, onCloudflare, rankedDeps, replaySeek, storedAvatar } from '../store';
import { DuelSummary } from './DuelSummary';
import { t } from '../i18n';

const REASON: Record<string, (win: string, lose: string) => string> = {
  lifeZero: (_w, l) => t('Life ของ {name} เป็น 0!', { name: l }),
  deckOut: (_w, l) => t('เด็คของ {name} หมด!', { name: l }),
  concede: (_w, l) => t('{name} ยอมแพ้', { name: l }),
  timeout: (_w, l) => t('{name} ไม่ตอบสนองเกินเวลา', { name: l }),
  effectWin: (w) => t('{name} ชนะด้วยเอฟเฟกต์การ์ด!', { name: w }),
};

/** แผ่นสนามของผู้แพ้แตก: รอยร้าวลามจากจุดกลาง + เศษกระจกกระเด็น + แสงวาบ */
function Shatter({ rect, loser }: { rect: Rect; loser: string }) {
  const shards = useMemo(
    () =>
      Array.from({ length: 34 }, (_, i) => {
        const a = (i * 137.5 * Math.PI) / 180;
        const d = 120 + ((i * 53) % 260);
        return {
          dx: Math.cos(a) * d,
          dy: Math.sin(a) * d * 0.7 - 80,
          rot: ((i * 97) % 540) - 270,
          size: 14 + ((i * 31) % 34),
          clip: ['polygon(0 0, 100% 20%, 40% 100%)', 'polygon(10% 0, 100% 50%, 0 100%)', 'polygon(0 30%, 80% 0, 100% 100%, 20% 80%)'][i % 3],
          delay: (i % 6) * 25,
        };
      }),
    [],
  );
  return (
    <div className="pointer-events-none absolute overflow-visible" style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}>
      {/* (เดิมมีแผ่นดำทับสนามของผู้แพ้ · เจ้าของโปรเจกต์ให้เอาออก 2026-12-22: เห็นรอยร้าวตามธีมชัด) */}
      {/* รอยร้าวลายเดียวกับ FINAL BLOW: ร้าวต่อจากเดิม (70%) จนสุดแผ่น + ร่องกว้างขึ้น (DefeatCracks.tsx) */}
      <MatCracks loser={loser} width={10} from={0.7} to={1.05} delay={30} dur={450} />
      {/* แสงวาบตอนแตก: ที่จุดกระทบเดียวกับ FINAL BLOW (เดิมกลางแผ่น) */}
      <div className="absolute h-[140%] w-[90%] rounded-full" style={{ left: `${defeatScreenOrigin(loser).ox * 100}%`, top: `${defeatScreenOrigin(loser).oy * 100}%`, background: 'radial-gradient(circle, rgba(255,255,255,0.95), rgba(165,243,252,0.5) 25%, transparent 60%)', animation: 'coin-burst 0.8s 0.1s ease-out both' }} />
      {shards.map((s, i) => (
        <span
          key={i}
          className="absolute top-1/2 left-1/2"
          style={{
            width: s.size,
            height: s.size,
            clipPath: s.clip,
            background: 'linear-gradient(135deg, rgba(226,232,240,0.95), rgba(71,85,105,0.9) 60%, rgba(15,23,42,0.95))',
            ['--dx' as string]: `${s.dx}px`,
            ['--dy' as string]: `${s.dy}px`,
            ['--rot' as string]: `${s.rot}deg`,
            animation: `result-shard 1.1s ${0.12 + s.delay / 1000}s cubic-bezier(.15,.6,.4,1) both`,
          }}
        />
      ))}
    </div>
  );
}

/** ตัวอักษร VICTORY / DEFEAT: วาดเส้นขอบก่อน แล้วเติมสี */
function BigWord({ text, win }: { text: string; win: boolean }) {
  return (
    <svg viewBox="0 0 1000 220" className="w-[min(86vw,1100px)] overflow-visible">
      <defs>
        <linearGradient id="result-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={win ? '#ffffff' : '#e2e8f0'} />
          <stop offset="1" stopColor={win ? '#e0f2fe' : '#64748b'} />
        </linearGradient>
      </defs>
      <text
        x="500"
        y="170"
        textAnchor="middle"
        fontSize="190"
        fontWeight="900"
        fontStyle="italic"
        fontFamily="'Segoe UI', system-ui, sans-serif"
        fill="url(#result-fill)"
        stroke={win ? '#ffffff' : '#94a3b8'}
        strokeWidth="3"
        style={{
          strokeDasharray: 2400,
          strokeDashoffset: 2400,
          fillOpacity: 0,
          filter: win ? 'drop-shadow(0 0 18px rgba(186,230,253,0.9)) drop-shadow(-4px 0 0 rgba(34,211,238,0.6)) drop-shadow(4px 0 0 rgba(244,63,94,0.6))' : 'drop-shadow(0 0 12px rgba(100,116,139,0.8))',
          animation: 'result-draw 0.8s ease-out forwards, result-fill 0.5s 0.75s ease-out forwards',
        }}
      >
        {text}
      </text>
    </svg>
  );
}

/** ฉากจบเกม: สนามผู้แพ้แตก → VICTORY / DEFEAT → แผงสรุปผล */
export function MatchResult({ fx, onClose }: { fx: Extract<Fx, { kind: 'result' }>; onClose: () => void }) {
  const showFx = useGame((s) => s.showFx);
  const online = useGame((s) => s.online);
  const decks = useGame((s) => s.decks);
  const replay = useGame((s) => s.replay);
  const names = useGame((s) => s.online?.names ?? s.replay?.names);
  const myName = useGame((s) => s.playerName);
  const { startLocal, onlineLeave, setScreen } = useGame.getState();
  const [step, setStep] = useState<'wait' | 'shatter' | 'word' | 'panel' | 'summary'>(fx.delay > 0 ? 'wait' : 'shatter');
  const [mat, setMat] = useState<Rect | null>(null);
  // ดูกระดานสุดท้าย (ข้อเสนอผู้เล่น): ซ่อนหน้าผลไว้ชั่วคราว · หน้าผลยังอยู่ (EXP ไม่ให้ซ้ำ · ออนไลน์ยังอยู่ในห้อง)
  const [viewBoard, setViewBoard] = useState(false);

  const loser = opponentOf(fx.winner);
  const botSeat = useGame((s) => s.botSeat);
  // ออนไลน์ = มุมของที่นั่งเรา · ดวลกับบอท = บอทชนะคือเราแพ้ · สองคนเครื่องเดียว = ฉลองผู้ชนะเสมอ
  const win = replay ? fx.winner === replay.me : online ? fx.winner === online.me : botSeat ? fx.winner !== botSeat : true;
  const botName = useGame((s) => s.botName);
  const label = (p: PlayerId) =>
    replay
      ? (replay.names[p] ?? (p === replay.me ? myName : t('คู่แข่ง')))
      : online
      ? p === online.me
        ? (names?.[p] ?? myName)
        : (names?.[p] ?? t('คู่แข่ง'))
      : botSeat
        ? p === botSeat
          ? (botName ?? t('บอท'))
          : myName
        : p === 'p1'
          ? t('ผู้เล่น 1')
          : t('ผู้เล่น 2');
  const exit = vsBotExit();
  // ผู้เล่นที่มีหน้าผลการดวลแยก (ออนไลน์ที่นั่งเรา / ดวลกับบอท) · ผู้ชม / เครื่องเดียว / Replay = แผงเดิมบนกระดาน
  const summaryMe: PlayerId | null = replay ? null : online && !online.spectator ? online.me : botSeat ? opponentOf(botSeat) : null;
  // EXP ของเกมนี้ (ครั้งเดียวต่อหน้าผล): ออนไลน์ = ที่นั่งเรา · ดวลกับบอท = ฝั่งที่ไม่ใช่บอท · ผู้ชม/เครื่องเดียว/บทเรียน = ไม่มี
  const award = useMemo(() => {
    if (useGame.getState().replay) return null;
    const bot = vsBotInfo();
    const me = online && !online.spectator ? online.me : bot && botSeat ? opponentOf(botSeat) : null;
    if (!me) return null;
    const r = matchExp({ mode: online ? 'online' : 'bot', won: fx.winner === me, stars: bot?.stars, story: bot?.story, firstClearBonus: bot?.firstClearBonus, turn: useGame.getState().state.turn, reason: fx.reason });
    // ออนไลน์: คีย์ = ห้อง + รอบ (หน้าผลขึ้นซ้ำหลังกลับเข้าห้อง = ไม่ได้ EXP ซ้ำ) · บอท = ต่อหน้าผล
    return addExp(online ? `result-${online.code}-${online.setup?.round ?? 1}` : `result-bot-${useGame.getState().seed}-${fx.id}`, r.exp, r.note);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fx.id]);

  // เหรียญ: ออนไลน์ = เซิร์ฟเวอร์ส่งมาเอง · บอท = แจ้งตอนหน้าผลขึ้น
  const coinKey = online ? online.code : `bot-${useGame.getState().seed}-${fx.id}`;
  useEffect(() => {
    const bot = !online && !useGame.getState().replay && botSeat ? vsBotInfo() : null;
    if (bot) botGame(coinKey, fx.winner !== botSeat, bot.stars, useGame.getState().state.turn);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fx.id]);

  // แรงก์: รายงานผู้ชนะ + นับ RP (ranked/ranked.ts · หน้าผลขึ้นซ้ำ = รายงานซ้ำไม่ได้ตามกฎ ข้ามเอง)
  const ranked = online && !online.spectator && online.setup?.round === 1 ? online.setup.ranked : undefined;
  useEffect(() => {
    // เซิร์ฟเวอร์ใหม่นับผลเอง (cfRanked ใน store)
    if (!ranked || !online || onCloudflare) return;
    const winnerUid = online.uids?.[fx.winner];
    if (!winnerUid) return;
    const { decks, first } = online.setup!;
    const stat =
      decks.p2 && first
        ? { a: packDeck(deckInfo(decks.p1).entries), b: packDeck(deckInfo(decks.p2).entries), win: fx.winner, first, turn: useGame.getState().state.turn, reason: fx.reason, engine: ENGINE_VERSION }
        : undefined;
    void rankedDeps().then((d) => reportResult(d, ranked, winnerUid, stat));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fx.id]);

  // Casual Match: บันทึกผลลงประวัติการดวล (ครั้งเดียวต่อเกม)
  useEffect(() => {
    if (!online || online.spectator || !online.code.startsWith(CASUAL_PREFIX)) return;
    const me = online.me;
    const opp = opponentOf(me);
    const g = useGame.getState();
    const id = `${online.code}-${online.setup?.round ?? 1}`;
    const data = currentReplayData();
    recordCasual({
      id,
      at: Date.now(),
      won: fx.winner === me,
      opponent: names?.[opp] ?? 'คู่แข่ง',
      ...(online.avatars?.[opp] ? { opponentAvatar: online.avatars[opp] } : {}),
      ...(online.uids?.[opp] ? { opponentUid: online.uids[opp] } : {}),
      myDeck: deckInfo(decks[me]).label,
      oppDeck: deckInfo(decks[opp]).label,
      oppDeckCode: deckToken(decks[opp]),
      turns: g.state.turn,
      ranked: !!ranked,
    });
    if (data) saveReplay(id, data);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fx.id]);

  const started = useRef(false);
  const seq = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => seq.current.forEach(clearTimeout), []);
  useEffect(() => {
    if (started.current) return;
    const begin = () => {
      setMat(layoutRect(document.querySelector(`[data-mat="${loser}"]`)));
      setStep('shatter');
      // แผ่นสนามของผู้แพ้แตกกระจาย (เสียงเริ่มร้าว fieldCrumble อยู่ในฉาก FINAL BLOW)
      sfx('shatter');
      sfx('bigdamage', 60);
      const el = document.querySelector<HTMLElement>(`[data-mat="${loser}"]`);
      el?.animate(
        [
          { transform: 'translate(0,0)' },
          { transform: 'translate(-9px,5px)' },
          { transform: 'translate(8px,-6px)' },
          { transform: 'translate(-5px,3px)' },
          { transform: 'translate(0,0)' },
        ],
        { duration: 420, easing: 'ease-out' },
      );
    };
    const start = () => {
      started.current = true;
      begin();
      seq.current.push(
        setTimeout(() => {
          setStep('word');
          sfx(win ? 'win' : 'fade');
        }, 1250),
        setTimeout(() => setStep('panel'), 3000),
      );
      // ระหว่างรอนับเป็นแอนิเมชันที่ต้องเล่นให้จบ: เริ่มแล้วปลดสถานะนั้น
      if (fx.delay > 0) showFx(fx.id);
    };
    const t = setTimeout(start, Math.max(0, fx.delay));
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fx.delay]);

  if (step === 'wait') return null;
  // นาฬิกาจับเวลา: แพ้เพราะหมดเวลา (เวลารวม/เพดานเทิร์น) หรือไม่ตอบสนอง (AfkWatch) ใช้เหตุผลเดียวกันใน engine → ห้องที่จับเวลาแสดงรวมกัน
  const clocked = !!useGame.getState().online?.setup?.clock;
  const reason = fx.reason === 'timeout' && clocked ? t('{name} หมดเวลา / ไม่ตอบสนองเกินเวลา', { name: label(loser) }) : (REASON[fx.reason] ?? REASON.lifeZero!)(label(fx.winner), label(loser));
  // ออนไลน์: เล่นอีกครั้ง = ออกจากห้องแล้วกลับไป DUEL LOBBY (ทั้งสองฝั่งกดได้)
  const canRematch = true;
  const playAgain = () => {
    onClose();
    if (online) {
      onlineLeave();
      setScreen('lobby');
    } else if (botSeat) restartVsBot();
    else startLocal(decks);
  };
  const leave = () => {
    onClose();
    if (online) onlineLeave();
    else if (exit) exit.run();
    else {
      useGame.setState({ localInProgress: false });
      setScreen('home');
    }
  };
  const viewBoardBtn = (
    <button type="button" data-view-board className={BTN.secondary} onClick={() => setViewBoard(true)}>
      {t('ดูกระดาน')}
    </button>
  );

  // ดูกระดาน: เอาฉากหน้าผลออกทั้งหมด (กระดานแตะ/ชี้ดูการ์ดได้) เหลือแถบเล็กด้านล่างไว้กลับไปหน้าผล
  if (viewBoard) {
    return (
      <div className="pointer-events-none fixed inset-0 z-[66]">
        <div className="pointer-events-auto absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-xl bg-slate-950/85 px-4 py-2 shadow-xl ring-1 ring-white/15">
          <span className="text-sm font-bold text-slate-200">{win ? 'VICTORY' : 'DEFEAT'} · {t('{name} ชนะ!', { name: label(fx.winner) })}</span>
          <button type="button" data-back-to-result className={`${BTN.primary} !py-1.5`} onClick={() => setViewBoard(false)}>
            {t('กลับไปหน้าผล')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[66] overflow-hidden">
      {/* ธีมเทศกาล: หิมะบนหน้าผล (components/SeasonFx.tsx) */}
      <SnowLayer z={40} />
      {step === 'summary' && summaryMe && (
        <DuelSummary
          state={useGame.getState().state}
          me={summaryMe}
          win={win}
          conceded={!win && fx.reason === 'concede'}
          coins={<CoinGain game={coinKey} />} award={award}
          ranked={!!ranked}
          avatar={online?.avatars?.[summaryMe] ?? storedAvatar()}
          name={label(summaryMe)}
          info={[
            [t('คู่แข่ง'), label(opponentOf(summaryMe))],
            [t('เด็คของเรา'), deckInfo(decks[summaryMe]).label],
            [t('เด็คคู่แข่ง'), deckInfo(decks[opponentOf(summaryMe)]).label],
            [t('จำนวนเทิร์น'), String(useGame.getState().state.turn)],
            [t('ผลการดวล'), reason],
          ]}
          actions={
            <>
              {viewBoardBtn}
              <button type="button" className={BTN.secondary} onClick={playAgain}>
                {t('เล่นอีกครั้ง')}
              </button>
              <button type="button" data-result-exit className={`${BTN.primary} px-10`} onClick={leave}>
                {exit?.label ?? t('กลับหน้าหลัก')}
              </button>
            </>
          }
        />
      )}
      {mat && step !== 'panel' && step !== 'summary' && <Shatter rect={mat} loser={loser} />}

      {(step === 'word' || step === 'panel') && (
        <div className="absolute inset-0 flex flex-col items-center justify-center" style={{ background: step === 'panel' ? 'radial-gradient(ellipse at center, rgba(2,6,23,0.72), rgba(2,6,23,0.92))' : 'radial-gradient(ellipse at center, rgba(2,6,23,0.35), rgba(2,6,23,0.8))', transition: 'background 0.5s', animation: 'fx-fade-in 0.4s ease-out both' }}>
          {/* ลำแสงหลากสี (ชนะ) / ฝุ่นตกช้า ๆ (แพ้) */}
          {win ? (
            <div
              className="pointer-events-none absolute top-1/2 left-1/2 h-[180vmax] w-[180vmax]"
              style={{
                background:
                  'repeating-conic-gradient(from 0deg, rgba(255,255,255,0.28) 0deg 2deg, transparent 2deg 9deg, rgba(250,204,21,0.22) 9deg 11deg, transparent 11deg 17deg, rgba(56,189,248,0.22) 17deg 19deg, transparent 19deg 26deg, rgba(244,114,182,0.2) 26deg 28deg, transparent 28deg 34deg)',
                maskImage: 'radial-gradient(circle, #000 0%, transparent 42%)',
                WebkitMaskImage: 'radial-gradient(circle, #000 0%, transparent 42%)',
                translate: '-50% -50%',
                animation: 'fx-rays 24s linear infinite, result-rays-in 0.9s 0.7s ease-out both',
              }}
            />
          ) : (
            <div className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(15,23,42,0.4), rgba(2,6,23,0.85))' }} />
          )}
          <div className={step === 'panel' ? 'transition-transform duration-500' : ''} style={{ transform: step === 'panel' ? 'translateY(-8vh) scale(0.85)' : undefined }}>
            <BigWord text={win ? 'VICTORY' : 'DEFEAT'} win={win} />
          </div>
          {!online && step === 'word' && <div className="mt-2 text-2xl font-black text-yellow-200 drop-shadow" style={{ animation: 'fx-slide-up 0.4s 0.9s ease-out both' }}>{t('{name} ชนะ!', { name: label(fx.winner) })}</div>}

          {step === 'panel' && (
            <div className="relative mt-2 flex w-[min(80vw,900px)] flex-col items-center gap-4" style={{ animation: 'fx-slide-up 0.45s ease-out both' }}>
              <div className="rounded-full bg-black/60 px-5 py-1.5 text-sm text-slate-200">{reason}</div>
              <div className="flex w-full items-center gap-3">
                {(['p1', 'p2'] as const).map((p, i) => {
                  const won = p === fx.winner;
                  const accent = i === 0 ? '#38bdf8' : '#f43f5e';
                  return (
                    <div key={p} className={`flex flex-1 items-center gap-3 ${i === 1 ? 'flex-row-reverse text-right' : ''}`}>
                      <div className="flex h-12 w-12 items-center justify-center text-3xl">{won ? '👑' : ''}</div>
                      <div className="flex-1">
                        <div className="h-[3px]" style={{ background: `linear-gradient(${i === 0 ? '90deg' : '270deg'}, ${accent}, transparent)` }} />
                        <div className={`bg-gradient-to-r py-2 ${i === 0 ? 'from-slate-950/90 to-transparent pl-3' : 'from-transparent to-slate-950/90 pr-3'}`}>
                          <div className={`flex items-center gap-2 text-lg font-black text-white ${i === 1 ? 'flex-row-reverse' : ''}`}>
                            {label(p)}
                            {online && !online.spectator && p !== online.me && <AddFriendButton uid={online.uids?.[p]} name={label(p)} />}
                          </div>
                          <div className="text-xs" style={{ color: won ? '#fde68a' : '#94a3b8' }}>
                            {won ? t('ชนะ') : t('แพ้')} · {deckInfo(decks[p]).label}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              {!summaryMe && award && <ExpGain award={award} />}
              {!summaryMe && ranked && <RankedResult />}
              {summaryMe ? (
                <div className="mt-4 flex gap-3">
                  {viewBoardBtn}
                  <button type="button" data-result-ok className="h-11 w-72 rounded-full border-2 border-lime-300/80 bg-black/80 text-lg font-black tracking-[0.3em] text-lime-300 shadow-[0_0_18px_rgba(190,242,100,0.35)] hover:bg-lime-300/10" onClick={() => (sfx('click'), setStep('summary'))}>
                    OK
                  </button>
                </div>
              ) : replay ? (
                <div className="flex gap-3">
                  {viewBoardBtn}
                  <button type="button" className={BTN.secondary} onClick={() => (onClose(), replaySeek(0))}>
                    {t('ดูซ้ำตั้งแต่ต้น')}
                  </button>
                  <button type="button" className={`${BTN.primary} px-10`} onClick={() => (onClose(), exitReplay())}>
                    {t('ออกจาก Replay')}
                  </button>
                </div>
              ) : (
              <div className="flex gap-3">
                {viewBoardBtn}
                {canRematch && (
                  <button type="button" className={BTN.secondary} onClick={playAgain}>
                    {t('เล่นอีกครั้ง')}
                  </button>
                )}
                <button type="button" className={`${BTN.primary} px-10`} onClick={leave}>
                  {exit?.label ?? t('กลับหน้าหลัก')}
                </button>
              </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

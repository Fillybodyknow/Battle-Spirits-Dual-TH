/**
 * หน้าผลการดวล (แยกจากฉาก VICTORY/DEFEAT บนกระดาน · เจ้าของโปรเจกต์ส่งวิดีโออ้างอิง 86.11.0 · วาดเองทั้งหมด)
 * ซ้าย = คะแนนการดวล (คิดจาก state.log ของเกมนี้ · แสดงอย่างเดียว ไม่บันทึก) · ขวา = แรงก์ (เกมแรงก์) หรือข้อมูลการดวล / LEVEL & EXP · ขวาสุด = รูปโปรไฟล์ลอย
 * เกมแรงก์เลื่อนขั้น = ฉาก RANK UP ซ้อนทับ (เหรียญเดิมเรืองขาว → ระเบิดแสง → เหรียญใหม่ + ประกาย)
 */
import { useEffect, useMemo, useState } from 'react';
import { opponentOf, type GameState, type PlayerId } from '@bs/engine';
import { AvatarImg } from './AccountDialog';
import { ExpGain } from './LevelBadge';
import { RankMedal, RankedResult, rankKeyName } from './RankMedal';
import { SearchBackdrop } from './CasualSearch';
import { rankIndex, RANKS } from '../ranked/rank';
import { useRanked } from '../ranked/ranked';
import type { ExpAward } from '../progression/level';
import { sfx } from '../sfx';
import { t } from '../i18n';

export interface ScoreItem {
  label: string;
  count?: number;
  pts: number;
}

/** คะแนนการดวลของผู้เล่น me (คิดจาก log ทั้งเกม) */
export function duelScore(s: GameState, me: PlayerId, won: boolean, conceded = false): ScoreItem[] {
  const opp = opponentOf(me);
  const owner = (id: string | undefined) => (id ? s.cards[id]?.owner : undefined);
  let summons = 0, magics = 0, bursts = 0, kills = 0, oppLife = 0, myLife = 0, braves = 0, advents = 0, evolves = 0;
  for (const e of s.log) {
    if (e.type === 'summoned' && e.player === me) summons++;
    else if ((e.type === 'magicUsed' || e.type === 'accelUsed') && e.player === me) magics++;
    else if (e.type === 'burstActivated' && e.player === me) bursts++;
    else if (e.type === 'destroyed' && owner(e.cardId) === opp) kills++;
    else if (e.type === 'lifeLost') e.player === opp ? (oppLife += e.amount) : (myLife += e.amount);
    else if (e.type === 'braved' && owner(e.hostId) === me) braves++;
    else if (e.type === 'advented' && e.player === me) advents++;
    else if (e.type === 'evolved' && owner(e.cardId) === me) evolves++;
  }
  const lifeLeft = s.players[me]?.life.length ?? 0;
  const items: ScoreItem[] = [];
  if (won) items.push({ label: t('ชนะการดวล'), pts: 1500 });
  else if (!conceded) items.push({ label: t('ดวลจนจบเกม'), pts: 500 });
  if (won && myLife === 0) items.push({ label: t('ชนะโดยไลฟ์ไม่ลดเลย'), pts: 1200 });
  else if (won && lifeLeft <= 2) items.push({ label: t('ชนะแบบเฉียดฉิว (ไลฟ์เหลือไม่เกิน 2)'), pts: 1000 });
  if (won && s.turn <= 8) items.push({ label: t('ชนะเร็ว (ภายในเทิร์นที่ 8)'), pts: 1000 });
  const per = (label: string, count: number, each: number, cap = 20) => count > 0 && items.push({ label, count, pts: Math.min(count, cap) * each });
  per(t('ลดไลฟ์คู่แข่ง'), oppLife, 100);
  per(t('ทำลายสปิริตคู่แข่ง'), kills, 100);
  per(t('อัญเชิญ'), summons, 50);
  per(t('ใช้เมจิค / Accel'), magics, 100);
  per(t('เปิดเบิร์ส'), bursts, 150);
  per(t('รวมร่างเบรฟ'), braves, 100);
  per(t('Evolution'), evolves, 100);
  per(t('Advent'), advents, 200);
  return items;
}

/** หัวแผงแบบแถบดำมุมตัด */
function PanelHead({ children }: { children: React.ReactNode }) {
  return <div className="bg-black/85 px-4 py-2 text-base font-black text-white [clip-path:polygon(0_0,100%_0,calc(100%-14px)_100%,0_100%)]">{children}</div>;
}

function Panel({ title, className = '', delay = 0, children }: { title: string; className?: string; delay?: number; children: React.ReactNode }) {
  return (
    <div className={`flex flex-col gap-3 rounded-xl bg-slate-900/55 p-3 ring-1 ring-white/10 backdrop-blur-sm ${className}`} style={{ animation: `fx-slide-up 0.45s ${delay}s ease-out both` }}>
      <PanelHead>{title}</PanelHead>
      {children}
    </div>
  );
}

/** แผงคะแนนการดวล: แถวโผล่ทีละแถว + ตัวเลขรวมนับขึ้น */
function ScorePanel({ items }: { items: ScoreItem[] }) {
  const total = items.reduce((a, b) => a + b.pts, 0);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const start = performance.now() + 350 + items.length * 120;
    let raf = 0;
    // อ่านเวลาเองทุกเฟรม (ไม่ใช้เวลาที่ rAF ส่งมา: บางเครื่อง/แท็บพื้นหลังไม่ตรงกับ performance.now)
    const tick = () => {
      const now = performance.now();
      const k = Math.min(1, Math.max(0, (now - start) / 900));
      setShown(Math.round(total * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [total, items.length]);
  return (
    <Panel title={t('คะแนนการดวล')} className="min-h-0">
      <div className="px-6 pt-2">
        <div className="text-5xl font-black tracking-wider text-white tabular-nums drop-shadow-[0_0_12px_rgba(255,255,255,0.35)]">{shown}</div>
        <div className="mt-2 h-1 w-3/4 overflow-hidden rounded-full bg-white/15">
          <div className="h-full bg-gradient-to-r from-sky-300 to-lime-300" style={{ width: `${total ? (shown / total) * 100 : 0}%` }} />
        </div>
      </div>
      <div className="flex min-h-0 flex-col overflow-y-auto px-6 pb-2">
        {items.map((it, i) => (
          <div key={it.label} className="flex items-baseline justify-between border-b border-white/25 py-2 text-[15px] font-bold text-slate-100" style={{ animation: `fx-slide-up 0.3s ${0.3 + i * 0.12}s ease-out both` }}>
            <span>
              {it.label}
              {it.count !== undefined && <span className="ml-2 text-sm text-slate-400">×{it.count}</span>}
            </span>
            <span className="tabular-nums">{it.pts}</span>
          </div>
        ))}
      </div>
    </Panel>
  );
}

/** ฉาก RANK UP ซ้อนทับ (เกมแรงก์ที่เลื่อนขั้น) */
function RankUpOverlay({ from, to, onClose }: { from: number; to: number; onClose: () => void }) {
  const [phase, setPhase] = useState<'charge' | 'new'>('charge');
  const sparks = useMemo(() => Array.from({ length: 34 }, (_, i) => ({ x: 50 + Math.cos(i * 2.4) * (8 + ((i * 37) % 30)), y: 30 + Math.sin(i * 2.4) * (6 + ((i * 53) % 22)), d: (i % 9) * 0.22, s: 3 + (i % 4) })), []);
  useEffect(() => {
    sfx('summon');
    const a = setTimeout(() => (setPhase('new'), sfx('activate'), sfx('win', 120)), 1100);
    return () => clearTimeout(a);
  }, []);
  const toRank = RANKS[rankIndex(to)]!;
  const next = toRank.index + 1 < RANKS.length ? toRank.index + 1 : null;
  return (
    <div data-rank-up className="fixed inset-0 z-[80] overflow-hidden bg-black/75" style={{ animation: 'fx-fade-in 0.3s ease-out both' }} onClick={() => phase === 'new' && onClose()}>
      {/* เส้น HUD ซ้าย/ขวา */}
      <svg className="absolute top-[42%] left-0 h-16 w-full" viewBox="0 0 1280 64" preserveAspectRatio="none" fill="none" stroke="rgba(226,232,240,0.7)" strokeWidth="1.5" style={{ animation: 'ru-lines 0.6s 1.1s ease-out both' }}>
        <path d="M0 4 H260 L300 56 H470" />
        <path d="M1280 4 H1020 L980 56 H810" />
      </svg>
      <div className="absolute top-[10%] left-1/2 h-[240px] w-[240px] -translate-x-1/2">
        {phase === 'charge' ? (
          <div className="relative h-full w-full" style={{ animation: 'ru-charge 1.1s ease-in both' }}>
            <RankMedal pts={from} size={240} />
          </div>
        ) : (
          <>
            {/* ระเบิดแสง */}
            <div className="pointer-events-none absolute top-1/2 left-1/2 h-[520px] w-[520px] rounded-full" style={{ translate: '-50% -50%', background: 'radial-gradient(circle, #fff 0%, #fde68a 22%, rgba(251,146,60,0.75) 42%, rgba(234,179,8,0.25) 60%, transparent 70%)', animation: 'ru-burst 0.9s ease-out both' }} />
            <div className="pointer-events-none absolute top-1/2 left-1/2 h-[300px] w-[300px] rounded-full border-[18px] border-amber-300/50" style={{ translate: '-50% -50%', animation: 'ru-ring 1.4s 0.1s ease-out both' }} />
            <div className="relative h-full w-full" style={{ animation: 'rank-up-pop 0.7s 0.15s cubic-bezier(.2,1.6,.4,1) both' }}>
              <RankMedal pts={to} size={240} className="drop-shadow-[0_0_30px_rgba(250,204,21,0.6)]" />
            </div>
          </>
        )}
      </div>
      {phase === 'new' &&
        sparks.map((p, i) => (
          <span key={i} className="pointer-events-none absolute rounded-full bg-amber-300 shadow-[0_0_8px_#fcd34d]" style={{ left: `${p.x}%`, top: `${p.y}%`, width: p.s, height: p.s, animation: `ru-spark 2.2s ${0.15 + p.d}s ease-out infinite` }} />
        ))}
      {phase === 'new' && (
        <div className="absolute inset-x-0 top-[43%] flex flex-col items-center gap-5" style={{ animation: 'fx-slide-up 0.45s 0.35s ease-out both' }}>
          <div className="text-4xl font-black tracking-wider text-amber-400 drop-shadow-[0_0_14px_rgba(251,191,36,0.6)]">RANK UP!!</div>
          <div className="text-2xl font-black text-white">
            {rankKeyName(rankIndex(from))} ⇒ <span className="text-sky-300">{rankKeyName(toRank.index)}</span>
          </div>
          {next !== null && <div className="text-xl font-black text-white/90">{t('ถัดไป {rank}', { rank: rankKeyName(next) })}</div>}
          <button type="button" data-rank-up-ok onClick={onClose} className="mt-4 h-11 w-64 rounded-full border border-white/70 bg-black/70 text-base font-black tracking-wider text-lime-300 hover:border-lime-300">
            OK
          </button>
        </div>
      )}
    </div>
  );
}

/** หน้าผลการดวลเต็มจอ */
export function DuelSummary({
  state,
  me,
  win,
  conceded,
  award,
  coins,
  ranked,
  avatar,
  name,
  info,
  actions,
}: {
  state: GameState;
  me: PlayerId;
  win: boolean;
  /** เราเป็นฝ่ายยอมแพ้ (ไม่ได้คะแนน "ดวลจนจบเกม") */
  conceded?: boolean;
  award: ExpAward | null;
  /** เหรียญที่ได้ (ระบบซอง) */
  coins?: React.ReactNode;
  ranked: boolean;
  avatar?: string;
  name: string;
  /** ข้อมูลการดวล (เกมที่ไม่ใช่แรงก์): [หัวข้อ, ค่า] */
  info: [string, string][];
  actions: React.ReactNode;
}) {
  const items = useMemo(() => duelScore(state, me, win, conceded), [state, me, win, conceded]);
  const outcome = useRanked((s) => s.outcome);
  const before = outcome?.before?.pts;
  const after = outcome?.after?.pts;
  const up = ranked && outcome?.status === 'done' && before !== undefined && after !== undefined && rankIndex(after) > rankIndex(before);
  const [rankUp, setRankUp] = useState<'wait' | 'show' | 'done'>('wait');
  // เลื่อนขั้น: ให้แถบ RP ในแผงวิ่งจบก่อน แล้วขึ้นฉาก RANK UP (ครั้งเดียว)
  useEffect(() => {
    if (!up || rankUp !== 'wait') return;
    const id = setTimeout(() => setRankUp('show'), 1900);
    return () => clearTimeout(id);
  }, [up, rankUp]);
  return (
    <div data-duel-summary className="fixed inset-0 z-[67] overflow-hidden select-none" style={{ animation: 'fx-fade-in 0.4s ease-out both' }}>
      <SearchBackdrop />
      <div className="absolute top-5 left-8 flex items-baseline gap-4">
        <span className="text-2xl font-black text-white">{t('ผลการดวล')}</span>
        <span className={`text-lg font-black tracking-widest italic ${win ? 'text-sky-200' : 'text-slate-400'}`}>{win ? 'VICTORY' : 'DEFEAT'}</span>
      </div>
      <div className="absolute top-[13%] bottom-[16%] left-[5%] grid w-[66%] grid-cols-[1.05fr_1fr] gap-5">
        <ScorePanel items={items} />
        <div className="flex min-h-0 flex-col gap-5">
          {ranked ? (
            <Panel title={t('แรงก์')} className="flex-1" delay={0.1}>
              <div className="flex flex-1 items-center px-2">
                <RankedResult className="w-full" />
              </div>
            </Panel>
          ) : (
            <Panel title={t('ข้อมูลการดวล')} className="flex-1" delay={0.1}>
              <div className="flex flex-col px-3">
                {info.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 border-b border-white/15 py-1.5 text-sm">
                    <span className="text-slate-400">{k}</span>
                    <span className="truncate text-right font-bold text-white">{v}</span>
                  </div>
                ))}
              </div>
            </Panel>
          )}
          <Panel title="LEVEL & EXP" delay={0.2}>
            <div className="flex items-center gap-4 px-2 pb-1">
              {avatar ? <AvatarImg cardNo={avatar} className="h-16 w-16 shrink-0 rotate-0 rounded-xl ring-2 ring-white/30" /> : <div className="h-16 w-16 shrink-0 rounded-xl bg-slate-700" />}
              {award ? <ExpGain award={award} className="min-w-0 flex-1" /> : <span className="text-sm text-slate-400">{t('เกมนี้ไม่ได้รับ EXP')}</span>}
            </div>
            {coins && <div className="flex justify-end px-2 pb-1">{coins}</div>}
          </Panel>
        </div>
      </div>
      {/* รูปโปรไฟล์ลอย (ขวา) */}
      <div className="absolute top-[24%] right-[7%] flex w-[17%] flex-col items-center gap-3" style={{ animation: 'fx-slide-up 0.5s 0.3s ease-out both' }}>
        <div className="w-full" style={{ animation: 'home-float 3.4s ease-in-out infinite' }}>
          <div className="relative overflow-hidden rounded-[14%] shadow-[0_0_0_2px_rgba(125,211,252,0.7),0_0_30px_rgba(56,189,248,0.45),0_20px_40px_rgba(0,0,0,0.7)]">
            {avatar ? <AvatarImg cardNo={avatar} className="block aspect-square w-full" /> : <div className="aspect-square w-full bg-slate-800" />}
            <div className="pointer-events-none absolute inset-0 opacity-30" style={{ background: 'repeating-linear-gradient(0deg, rgba(125,211,252,0.35) 0 1px, transparent 1px 4px)' }} />
          </div>
        </div>
        <div className="mt-2 h-3 w-[80%] rounded-[50%] bg-sky-400/40 blur-sm" />
        <div className="max-w-full truncate text-lg font-black text-white drop-shadow">{name}</div>
      </div>
      <div className="absolute right-8 bottom-6 flex gap-3">{actions}</div>
      {rankUp === 'show' && before !== undefined && after !== undefined && <RankUpOverlay from={before} to={after} onClose={() => (sfx('click'), setRankUp('done'))} />}
    </div>
  );
}


/** เหรียญแรงก์ + ผลแรงก์หน้าผลการดวล (ระบบแรงก์ · แผน docs/plans/ranked/) */
import { useEffect, useState } from 'react';
import { RANK_MEDAL_IMG } from '../assets';
import { applyResult, rankIndex, rankOf, RANKS, winRp } from '../ranked/rank';
import { currentSeason, loadServerRank, peekRankPts, useRanked } from '../ranked/ranked';
import { firebaseOnline, onCloudflare, onlineTransport, rankedDeps, useGame } from '../store';
import { sfx } from '../sfx';
import { t } from '../i18n';

/** ชื่อขั้นแรงก์ เช่น "Gold II" / "Extra Supreme" */
export const rankName = (pts: number) => rankOf(pts).key.replace('_', ' ');
/** ชื่อขั้นจากลำดับใน RANKS */
export const rankKeyName = (index: number) => RANKS[index]!.key.replace('_', ' ');
/** ชนะอีกกี่เกม (ไม่นับโบนัสชนะติด) ถึงขั้นถัดไป · Extra Supreme = null */
export const winsToNext = (pts: number) => {
  const r = rankOf(pts);
  return r.need ? Math.max(1, Math.ceil((r.need - r.into) / winRp(pts))) : null;
};

/** แต้มแรงก์ของเราในซีซันนี้ (โหลดหน้าแรงก์แล้ว = ค่านั้น · ยังไม่โหลด = อ่านอย่างเดียว ไม่สร้างบันทึก) · ออฟไลน์ = null */
export function useMyRankPts(): number | null {
  const me = useRanked((s) => s.me);
  const [pts, setPts] = useState<number | null>(null);
  useEffect(() => {
    if (me) return;
    if (onCloudflare) return void loadServerRank();
    if (!firebaseOnline) return;
    let off = false;
    rankedDeps()
      .then((d) => peekRankPts(d.tp, currentSeason(d.now), d.uid))
      .then((p) => !off && setPts(p))
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [me]);
  return me ? me.pts : pts;
}

/** แต้มแรงก์ของผู้เล่นคนใดก็ได้ (เหรียญในฉากเปิดเกม: อ่านใหม่ทุกครั้ง ไม่ใช้ค่าที่จำไว้) · ยังไม่ได้ = null */
export function useRankPts(uid: string | undefined, season: string | undefined): number | null {
  const [pts, setPts] = useState<number | null>(null);
  const online = useGame((s) => s.online);
  useEffect(() => {
    if (!uid || !season || onCloudflare) return;
    let off = false;
    peekRankPts(onlineTransport(), season, uid, true)
      .then((p) => !off && setPts(p))
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [uid, season]);
  // เซิร์ฟเวอร์ใหม่ส่ง RP ก่อนเกมมากับข้อมูลที่นั่ง
  if (onCloudflare) return season && uid ? ((['p1', 'p2'] as const).flatMap((k) => (online?.uids?.[k] === uid ? [online.pts?.[k] ?? null] : []))[0] ?? null) : null;
  return pts;
}

export function RankMedal({ pts, size = 64, className = '' }: { pts: number; size?: number; className?: string }) {
  const r = rankOf(pts);
  return <img src={RANK_MEDAL_IMG[r.key]} alt={rankName(pts)} draggable={false} className={`pointer-events-none shrink-0 object-contain select-none ${className}`} style={{ width: size, height: size }} />;
}

/** แถบ RP ในระดับนี้ (Extra Supreme = แสดงแต้มสะสม) */
export function RpBar({ pts, anim = false }: { pts: number; anim?: boolean }) {
  const r = rankOf(pts);
  const pct = r.need ? r.into / r.need : 1;
  return (
    <div className="relative h-2.5 overflow-hidden rounded-full bg-slate-700">
      <div
        className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-amber-300 to-yellow-200 shadow-[0_0_10px_rgba(250,204,21,0.6)]"
        style={{ width: `${pct * 100}%`, transition: anim ? 'width 0.7s ease-out' : 'none' }}
      />
    </div>
  );
}

const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** หน้าผลการดวลของเกมแรงก์: เหรียญ + RP ที่ได้/เสีย (แถบวิ่งจากค่าเดิม) · เลื่อนขั้น = เหรียญใหม่เด้งขึ้น */
export function RankedResult({ className }: { /** แทนกรอบเดิม (หน้าผลการดวล: อยู่ในแผงแรงก์) */ className?: string } = {}) {
  const outcome = useRanked((s) => s.outcome);
  const me = useRanked((s) => s.me);
  const [shown, setShown] = useState<number | null>(null);
  const [anim, setAnim] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const before = outcome?.before?.pts;
  const after = outcome?.after?.pts;
  useEffect(() => {
    if (outcome?.status !== 'waiting' || !outcome.until) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [outcome?.status, outcome?.until]);
  // แถบวิ่งจากค่าเดิมไปค่าใหม่ · ข้ามขั้น = เต็ม/หมดหลอดก่อนแล้วเริ่มหลอดใหม่
  useEffect(() => {
    if (before === undefined || after === undefined) return;
    setShown(before);
    setAnim(false);
    const timers: ReturnType<typeof setTimeout>[] = [];
    const a = rankIndex(before);
    const b = rankIndex(after);
    if (a === b) timers.push(setTimeout(() => (setAnim(true), setShown(after)), 500));
    else {
      const edge = b > a ? b * 100 - 0.001 : a * 100;
      timers.push(setTimeout(() => (setAnim(true), setShown(edge)), 500));
      timers.push(
        setTimeout(() => {
          setAnim(false);
          setShown(b > a ? b * 100 : a * 100 - 0.001);
          sfx(b > a ? 'activate' : 'click');
        }, 1250),
      );
      timers.push(setTimeout(() => (setAnim(true), setShown(after)), 1350));
    }
    return () => timers.forEach(clearTimeout);
  }, [before, after]);
  if (!outcome) return null;
  const pts = shown ?? after ?? me?.pts ?? 0;
  const delta = before !== undefined && after !== undefined ? after - before : null;
  // ระหว่างรอผล: แต้มที่จะได้/เสีย (คำนวณจากบันทึกตอนนี้ · ยังไม่นับจริง)
  const expected = outcome.status === 'waiting' && me ? applyResult({ pts: me.pts, w: me.w, l: me.l, streak: me.streak, best: me.best }, outcome.won).pts - me.pts : null;
  const up = before !== undefined && after !== undefined && rankIndex(after) > rankIndex(before) && shown !== null && rankIndex(shown) > rankIndex(before);
  const down = before !== undefined && after !== undefined && rankIndex(after) < rankIndex(before) && shown !== null && rankIndex(shown) < rankIndex(before);
  const r = rankOf(pts);
  return (
    <div className={`flex items-center gap-4 ${className ?? 'w-[min(80vw,520px)] rounded-xl bg-black/60 px-5 py-3 ring-1 ring-amber-200/20'}`} style={{ animation: 'fx-slide-up 0.45s 0.3s ease-out both' }}>
      <div key={r.index} className="relative" style={up ? { animation: 'rank-up-pop 0.7s cubic-bezier(.2,1.6,.4,1) both' } : undefined}>
        {up && <div className="absolute inset-0 rounded-full bg-yellow-300/40 blur-xl" style={{ animation: 'rank-up-glow 1.4s ease-out both' }} />}
        <RankMedal pts={pts} size={72} className="relative" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <span className="text-lg font-black text-white">{rankName(pts)}</span>
          {up && <span className="text-base font-black tracking-wide text-yellow-300 italic drop-shadow-[0_0_10px_rgba(250,204,21,0.7)]">RANK UP!</span>}
          {down && <span className="text-sm font-black text-slate-400">RANK DOWN</span>}
          {expected !== null && (
            <span className="ml-auto text-lg font-black text-slate-300 tabular-nums" title={t('รอยืนยันผล')}>
              {expected > 0 ? '+' : expected < 0 ? '−' : '±'}
              {Math.abs(expected)} RP <span className="text-xs font-bold text-slate-400">{t('(รอยืนยัน)')}</span>
            </span>
          )}
          {outcome.status === 'done' && delta !== null && (
            <span className={`ml-auto text-2xl font-black tabular-nums ${delta > 0 ? 'text-lime-300' : delta < 0 ? 'text-rose-300' : 'text-slate-300'}`}>
              {delta > 0 ? '+' : delta < 0 ? '−' : '±'}
              {Math.abs(delta)} RP
            </span>
          )}
        </div>
        <RpBar pts={pts} anim={anim} />
        <div className="text-xs text-slate-400">
          {outcome.status === 'waiting'
            ? outcome.until
              ? t('รอผลจากคู่แข่ง · นับแต้มอัตโนมัติใน {time} · ปิดหน้านี้ได้ ระบบนับให้ตอนเปิดแอปครั้งถัดไป', { time: mmss(Math.max(0, outcome.until - now)) })
              : t('กำลังบันทึกผลแรงก์…')
            : outcome.status === 'dispute'
              ? t('ผลที่สองฝ่ายรายงานไม่ตรงกัน เกมนี้ไม่นับแต้ม')
              : outcome.status === 'error'
                ? t('บันทึกผลแรงก์ไม่สำเร็จ · จะลองใหม่เมื่อเปิดหน้าแรงก์')
                : r.need
                  ? t('{n} / {need} RP · อีก {left} RP ถึง {next}', { n: Math.floor(r.into), need: r.need, left: r.need - Math.floor(r.into), next: RANKS[r.index + 1]!.key.replace('_', ' ') })
                  : t('{n} RP', { n: Math.floor(r.into) })}
        </div>
      </div>
    </div>
  );
}

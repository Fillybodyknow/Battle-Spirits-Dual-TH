/**
 * หน้า Ranked Duel (ส่วนที่ไม่ซ้ำกับ Casual Match): ขั้นแรงก์ของเรา + เส้นทางขั้น / รายละเอียด / กระดานอันดับ · แผน docs/plans/ranked/
 * จัดวางตามภาพอ้างอิงที่เจ้าของโปรเจกต์ส่งมา (แถบช่วงซีซัน · เหรียญกลาง · ชื่อขั้น · "อีก N ชนะ" · แถบขั้นทีละขั้นใหญ่) แต่วาดเองทั้งหมด
 */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { portalRoot } from '../portal';
import { Modal } from '../components/Modal';
import { AvatarImg } from '../components/AccountDialog';
import { Icon } from '../components/Icon';
import { RankMedal, RpBar, rankKeyName, rankName, winsToNext } from '../components/RankMedal';
import { LOSS_BY_MAJOR, MAJORS, RANKS, rankIndex, rankOf, RP_STEP, seasonEnd, seasonKey, STREAK_BONUS, STREAK_FROM, WIN_BY_MAJOR } from '../ranked/rank';
import { fetchTop, serverSeasonPts, serverTop, useRanked, type LeaderRow } from '../ranked/ranked';
import { onCloudflare, onlineTransport } from '../store';
import { sfx } from '../sfx';
import { t } from '../i18n';

export const seasonNo = (key: string | null) => (key ? Number(key.slice(1)) : 0);
export const seasonDate = (ms: number) => new Date(ms).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
/** ช่วงเวลาของซีซัน n (ซีซัน 1 = ตั้งแต่เปิดระบบ) */
const seasonRange = (n: number) => (n > 1 ? `${seasonDate(seasonEnd(n - 1))} – ${seasonDate(seasonEnd(n) - 1)}` : t('ถึง {date}', { date: seasonDate(seasonEnd(n) - 1) }));

/** ป้าย "ทดลอง" ของระบบแรงก์ (เจ้าของโปรเจกต์กำหนด 86.11.0: บอกผู้เล่นว่ายังเป็นช่วงทดลอง) */
export function BetaTag({ className = '' }: { className?: string }) {
  return <span className={`inline-flex shrink-0 items-center rounded-full bg-amber-400 px-2 py-0.5 text-[11px] leading-none font-black tracking-wide text-slate-900 ${className}`}>{t('ทดลอง')}</span>;
}

/** แถบแจ้งว่าระบบแรงก์อยู่ในช่วงทดลอง */
export function BetaNotice({ className = '' }: { className?: string }) {
  return (
    <div data-ranked-beta className={`flex items-start gap-2 rounded-lg border border-amber-300/50 bg-amber-500/15 px-3 py-2 text-[13px] leading-snug text-amber-100 ${className}`}>
      <BetaTag className="mt-0.5" />
      <span>{t('ระบบแรงก์อยู่ในช่วงทดลอง · สูตรแต้ม ขั้น และระยะซีซันอาจปรับ และอาจรีเซ็ตแต้มก่อนเปิดใช้งานจริง')}</span>
    </div>
  );
}

/** ลายพื้นหลังเพชรซ้อนชั้น (เขียนเอง) สีตามขั้นใหญ่ */
const MAJOR_TONE = ['#d08a4a', '#b8c4d6', '#f2c94c', '#5eead4', '#7dd3fc', '#c084fc', '#fb7185', '#fde047'];
const toneOf = (pts: number) => MAJOR_TONE[RANKS[rankIndex(pts)]!.major] ?? '#4ade80';

function DiamondBackdrop({ tone }: { tone: string }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" style={{ background: `radial-gradient(ellipse at 50% 45%, ${tone}33, transparent 62%), linear-gradient(180deg, #071a1c, #050b16)` }}>
      <div className="absolute inset-0 opacity-50" style={{ background: `repeating-linear-gradient(0deg, ${tone}10 0 2px, transparent 2px 7px)` }} />
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1000 500" preserveAspectRatio="xMidYMid slice" fill="none">
        {[430, 330, 240, 160].map((r, i) => (
          <path key={r} d={`M500 ${250 - r} L${500 + r * 1.55} 250 L500 ${250 + r} L${500 - r * 1.55} 250 Z`} stroke={tone} strokeOpacity={0.1 + i * 0.07} strokeWidth={i === 3 ? 3 : 14 - i * 3} />
        ))}
      </svg>
    </div>
  );
}

/** การ์ดขั้นแรงก์ของเรา (ฝั่งซ้ายของหน้า Ranked Duel) */
export function RankedHero() {
  const me = useRanked((s) => s.me);
  const season = useRanked((s) => s.season);
  const loading = useRanked((s) => s.loading);
  const error = useRanked((s) => s.error);
  const pts = me?.pts ?? 0;
  const r = rankOf(pts);
  const games = (me?.w ?? 0) + (me?.l ?? 0);
  const n = seasonNo(season);
  const wins = winsToNext(pts);
  const tone = toneOf(pts);
  return (
    <div className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-950/70 shadow-[0_20px_60px_rgba(0,0,0,0.6)]">
      {/* แถบช่วงซีซัน */}
      <div className="flex items-center justify-between bg-gradient-to-r from-slate-100 to-slate-300 px-5 py-1.5 text-sm font-black text-slate-900">
        <span>{n ? seasonRange(n) : ''}</span>
        {games > 0 && (
          <span className="flex gap-3 text-xs font-bold text-slate-700 tabular-nums">
            <span>{t('ชนะ')} {me?.w ?? 0}</span>
            <span>{t('แพ้')} {me?.l ?? 0}</span>
            <span>{t('อัตราชนะ')} {Math.round(((me?.w ?? 0) / games) * 100)}%</span>
            {(me?.streak ?? 0) >= 2 && <span className="text-emerald-700">{t('ชนะติดกัน {n} เกม', { n: me!.streak })}</span>}
          </span>
        )}
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden px-8 py-3">
        <DiamondBackdrop tone={tone} />
        {loading && !me ? (
          <div className="relative text-lg text-slate-300">{t('กำลังโหลดข้อมูลแรงก์…')}</div>
        ) : error && !me ? (
          <div className="relative max-w-md text-center text-amber-300">{t('โหลดข้อมูลแรงก์ไม่สำเร็จ')}: {error}</div>
        ) : (
          <>
            <div className="relative flex items-center gap-2 text-3xl font-black tracking-wide text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)]">
              {n ? t('ซีซัน {n}', { n }) : ''}
              <BetaTag className="text-xs" />
            </div>
            <div className="relative my-1 flex min-h-0 w-full flex-1 items-center justify-center">
              <div className="absolute aspect-square h-[60%] rounded-full blur-2xl" style={{ background: `${tone}40` }} />
              <RankMedal pts={pts} size={300} className="relative !h-full max-h-[300px] !w-auto drop-shadow-[0_12px_30px_rgba(0,0,0,0.6)]" />
            </div>
            <div className="relative text-4xl leading-none font-black tracking-wide text-white uppercase drop-shadow-[0_3px_14px_rgba(0,0,0,0.85)]">{rankName(pts)}</div>
            <div className="relative mt-2 flex w-full max-w-xl items-center gap-4">
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="text-center text-base font-bold text-slate-100">
                  {wins !== null ? t('ชนะอีก {n} เกม ถึง {next}', { n: wins, next: rankKeyName(r.index + 1) }) : t('ขั้นสูงสุด · {n} RP', { n: r.into })}
                </div>
                <RpBar pts={pts} />
                <div className="text-center text-xs text-slate-400 tabular-nums">
                  {r.need ? t('{n} / {need} RP', { n: r.into, need: r.need }) : ''}
                  {me && me.best > pts && <span> · {t('สูงสุดในซีซันนี้ {rank}', { rank: rankName(me.best) })}</span>}
                </div>
              </div>
              {wins !== null && (
                <div className="flex shrink-0 items-center gap-1 opacity-90">
                  <span className="text-2xl font-black tracking-[-0.3em] text-white/50">›››</span>
                  <RankMedal pts={(r.index + 1) * RP_STEP} size={64} />
                </div>
              )}
            </div>
          </>
        )}
      </div>
      <RankRoad pts={pts} />
    </div>
  );
}

/** แถบเส้นทางขั้นแรงก์ (ทีละขั้นใหญ่ · ลูกศรซ้าย/ขวา · จุดบอกหน้า) · ขั้นปัจจุบัน = ลูกศรชี้ + กรอบเขียว */
function RankRoad({ pts }: { pts: number }) {
  const cur = RANKS[rankIndex(pts)]!;
  const [page, setPage] = useState(cur.major);
  const shown = useRef(cur.major);
  // ขั้นใหญ่เปลี่ยน (โหลดเสร็จ / เลื่อนขั้น) = เลื่อนไปหน้านั้น
  useEffect(() => {
    if (shown.current !== cur.major) setPage(cur.major);
    shown.current = cur.major;
  }, [cur.major]);
  const steps = RANKS.filter((s) => s.major === page);
  const go = (d: number) => {
    const p = Math.min(MAJORS.length - 1, Math.max(0, page + d));
    if (p !== page) (sfx('click'), setPage(p));
  };
  return (
    <div className="border-t border-white/10 bg-slate-800/80 px-3 pt-3 pb-2">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => go(-1)} disabled={page === 0} className="flex h-10 w-7 items-center justify-center rounded bg-black/60 text-white disabled:opacity-25" aria-label={t('ก่อนหน้า')}>
          <Icon name="chevron" className="rotate-180 text-lg" />
        </button>
        <div className="relative flex min-w-0 flex-1 items-center justify-center gap-3">
          <div className="absolute inset-x-2 top-1/2 h-1 -translate-y-1/2 rounded-full bg-lime-300/80 shadow-[0_0_8px_rgba(190,242,100,0.6)]" />
          {steps.map((s) => {
            const here = s.index === cur.index;
            const passed = s.index < cur.index;
            return (
              <div key={s.index} className="relative flex flex-col items-center">
                {here && <div className="absolute -top-3 h-0 w-0 border-x-[9px] border-t-[9px] border-x-transparent border-t-lime-300" />}
                <div className={`flex w-[5.5rem] flex-col items-center rounded-md border-2 px-1 pt-1 pb-0.5 ${here ? 'border-lime-300 bg-emerald-900/80 shadow-[0_0_14px_rgba(190,242,100,0.5)]' : 'border-white/15 bg-slate-950/90'}`}>
                  <RankMedal pts={s.index * RP_STEP} size={56} className={passed || here ? '' : 'opacity-55 saturate-50'} />
                  <span className={`text-[11px] font-black ${here ? 'text-lime-200' : passed ? 'text-slate-200' : 'text-slate-500'}`}>{rankKeyName(s.index)}</span>
                </div>
              </div>
            );
          })}
        </div>
        <button type="button" onClick={() => go(1)} disabled={page === MAJORS.length - 1} className="flex h-10 w-7 items-center justify-center rounded bg-black/60 text-white disabled:opacity-25" aria-label={t('ถัดไป')}>
          <Icon name="chevron" className="text-lg" />
        </button>
      </div>
      <div className="mt-2 flex justify-center gap-1.5">
        {MAJORS.map((m, i) => (
          <button key={m.key} type="button" onClick={() => setPage(i)} className={`h-2 w-2 rounded-full ${i === page ? 'bg-white' : i === cur.major ? 'bg-lime-300/70' : 'bg-white/25'}`} aria-label={m.key} />
        ))}
      </div>
    </div>
  );
}

/** รายละเอียด Ranked Duel */
export function RankedDetails({ onClose }: { onClose: () => void }) {
  return createPortal(
    <Modal front title={t('รายละเอียด Ranked Duel')} onClose={onClose}>
      <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-slate-200">
        <li className="font-bold text-amber-200">{t('ระบบแรงก์อยู่ในช่วงทดลอง · สูตรแต้ม ขั้น และระยะซีซันอาจปรับ และอาจรีเซ็ตแต้มก่อนเปิดใช้งานจริง')}</li>
        <li>{t('ขั้นแรงก์ 8 ขั้นใหญ่: Bronze · Silver · Gold (ระดับ IV → I) · Platinum · Diamond · Master · Supreme (ระดับ V → I) · Extra Supreme')}</li>
        <li>{t('RP ต่อเกมตามขั้นใหญ่ (ขั้นต้นขึ้นง่าย ขั้นท้ายขึ้นยาก): {list} · ชนะติดกันตั้งแต่เกมที่ {from} ได้เพิ่มอีก +{bonus} · ครบ 100 RP เลื่อนระดับ', { list: MAJORS.map((m, i) => `${m.key.replace('_', ' ')} +${WIN_BY_MAJOR[i]}/${LOSS_BY_MAJOR[i] ? `−${LOSS_BY_MAJOR[i]}` : '0'}`).join(' · '), from: STREAK_FROM, bonus: STREAK_BONUS })}</li>
        <li>{t('Bronze แพ้ไม่เสีย RP · ถึงขั้นใหญ่ไหนแล้วไม่ตกกลับลงขั้นใหญ่ก่อนหน้า (ระดับย่อยตกได้)')}</li>
        <li>{t('Extra Supreme: RP สะสมต่อไม่จำกัด ใช้จัดอันดับ Top 100')}</li>
        <li>{t('ซีซันละ 2 เดือน · ซีซันใหม่เริ่มที่ขั้นใหญ่ต่ำลง 1 ขั้นจากที่จบซีซันก่อน (ระดับย่อยเดิม)')}</li>
        <li>{t('จับคู่เฉพาะผู้เล่นขั้นใหญ่เดียวกัน (เช่น Gold เจอ Gold IV–I) ระดับย่อยใกล้กันก่อน · ไม่มีคู่ในขั้นเดียวกัน = รอต่อ (ดวลกับบอทระหว่างรอได้) · ใช้ Banlist และนาฬิกาจับเวลาเหมือน Casual Match')}</li>
        <li>{t('จบเกมแล้วทั้งสองฝ่ายรายงานผลอัตโนมัติ · ถ้าคู่แข่งปิดแอปก่อน ระบบนับผลให้เองภายใน 3 นาที (เปิดแอปค้างไว้ หรือเปิดหน้าแรงก์ใหม่ภายหลัง) · ผลที่รายงานไม่ตรงกัน = ไม่นับแต้ม')}</li>
      </ul>
    </Modal>,
    portalRoot(),
  );
}

const ordinal = (n: number) => (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');

/** หน้าอันดับ Top 100 (หน้าแยกใน DUEL · เจ้าของโปรเจกต์สั่ง 86.11.0) · แท็บซีซัน (ปัจจุบัน + ย้อนหลังสูงสุด 5 ซีซัน) · แถบ "สถานะของคุณ" */
export function LeaderboardPage() {
  const season = useRanked((s) => s.season);
  const myUid = useRanked((s) => s.uid);
  const me = useRanked((s) => s.me);
  const cur = seasonNo(season);
  const [pick, setPick] = useState(cur);
  const [rows, setRows] = useState<LeaderRow[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [myPts, setMyPts] = useState<number | null>(null);
  const key = pick ? seasonKey(pick) : null;
  useEffect(() => setPick(cur), [cur]);
  useEffect(() => {
    if (!key) return;
    setRows(null);
    setErr(null);
    (onCloudflare ? serverTop(key) : fetchTop(onlineTransport(), key))
      .then(setRows)
      .catch((e: Error) => setErr(e.message));
  }, [key]);
  // แต้มของเราในซีซันที่เลือก (ซีซันนี้ = me · ย้อนหลัง = อ่านเฉพาะบันทึกที่มีจริง)
  useEffect(() => {
    if (!key || !myUid) return;
    if (pick === cur) return setMyPts(me ? me.pts : null);
    let off = false;
    setMyPts(null);
    void (onCloudflare ? serverSeasonPts(key) : onlineTransport().readPath(`ranked/${key}/players/${myUid}`).then((v) => (v ? (v as { pts: number }).pts : null)))
      .then((p) => !off && setMyPts(p))
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [key, pick, cur, me, myUid]);
  const tabs = Array.from({ length: Math.min(6, cur) }, (_, i) => cur - i);
  const myRow = rows?.findIndex((r) => r.uid === myUid) ?? -1;
  const myGames = pick === cur && me ? me.w + me.l : myRow >= 0 ? rows![myRow]!.w + rows![myRow]!.l : myPts !== null ? 1 : 0;
  return (
    <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col gap-4 px-8 py-5">
        <BetaNotice />
        <div className="flex flex-wrap gap-2 px-1">
          {tabs.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => (sfx('click'), setPick(s))}
              className={`w-44 -skew-x-12 rounded-sm border-b-2 px-3 py-2.5 text-base font-black ${s === pick ? 'border-lime-200 bg-lime-300 text-slate-900' : 'border-lime-300/70 bg-slate-800 text-white hover:bg-slate-700'}`}
            >
              <span className="inline-block skew-x-12">{t('ซีซัน {n}', { n: s })}</span>
            </button>
          ))}
        </div>
        {/* สถานะของคุณ */}
        <div className="mx-auto flex w-[80%] items-center gap-4 overflow-hidden rounded-lg bg-gradient-to-r from-slate-200 via-slate-300 to-slate-800 py-2.5 pr-8 pl-6">
          <span className="w-40 shrink-0 text-xl font-black text-slate-900">{t('สถานะของคุณ')}</span>
          {myGames > 0 && myPts !== null ? (
            <>
              <RankMedal pts={myPts} size={52} />
              <span className="font-black text-slate-900">{rankName(myPts)}</span>
              <span className="ml-auto text-3xl font-black text-white tabular-nums drop-shadow">
                {myRow >= 0 ? `${myRow + 1}${ordinal(myRow + 1)} · ` : ''}
                {myPts} RP
              </span>
            </>
          ) : (
            <span className="ml-auto text-3xl font-black tracking-widest text-white/90">RP: -----</span>
          )}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto pr-1 pb-4">
          {err ? (
            <div className="py-6 text-center text-amber-300">{t('โหลดอันดับไม่สำเร็จ')}: {err}</div>
          ) : !rows ? (
            <div className="py-6 text-center text-slate-400">{t('กำลังโหลด…')}</div>
          ) : rows.length === 0 ? (
            <div className="py-6 text-center text-slate-400">{t('ยังไม่มีใครดวลแรงก์ในซีซันนี้')}</div>
          ) : (
            <ol className="grid grid-cols-2 gap-x-8 gap-y-3">
              {rows.map((r, i) => (
                <li key={r.uid} className={`flex items-center gap-4 border-l-4 py-2.5 pr-4 pl-2 ${r.uid === myUid ? 'border-lime-300 bg-emerald-900/60' : 'border-lime-300/60 bg-slate-800/90'}`}>
                  <span className={`w-24 shrink-0 text-right text-4xl font-black italic tabular-nums ${i === 0 ? 'text-yellow-300' : i === 1 ? 'text-slate-200' : i === 2 ? 'text-amber-500' : 'text-white'}`}>
                    {i + 1}
                    <span className="text-xl">{ordinal(i + 1)}</span>
                  </span>
                  {r.avatar ? <AvatarImg cardNo={r.avatar} className="h-14 w-14 shrink-0 rounded-xl ring-2 ring-white/20" /> : <div className="h-14 w-14 shrink-0 rounded-xl bg-slate-700" />}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-lg font-bold text-white">{r.name}</div>
                    <div className="text-sm text-slate-300 tabular-nums">
                      {r.pts} RP · {r.w}-{r.l}
                    </div>
                  </div>
                  <RankMedal pts={r.pts} size={48} />
                </li>
              ))}
            </ol>
          )}
        </div>
    </div>
  );
}

/** ไทล์ Ranked Duel ในเมนูการดวล: เหรียญขั้นของเรา + ซีซัน + วันจบ */
export function RankedTile({ pts, season, onClick, className = '' }: { pts: number | null; season: string; onClick: () => void; className?: string }) {
  const n = seasonNo(season);
  const tone = toneOf(pts ?? 0);
  return (
    <button
      type="button"
      onClick={() => (sfx('click'), onClick())}
      onMouseEnter={() => sfx('hover')}
      className={`group relative flex flex-col overflow-hidden rounded-xl border-2 border-white/15 bg-slate-950/80 text-left transition hover:-translate-y-0.5 hover:border-lime-300 hover:shadow-[0_0_26px_rgba(190,242,100,0.45)] ${className}`}
    >
      <div className="relative z-10 flex items-center justify-between bg-black/75 px-4 py-2">
        <span className="flex items-center gap-2 text-lg font-black text-white">
          {t('แรงก์')}
          <BetaTag />
        </span>
        <span className="text-lg font-black text-white">{n ? t('ซีซัน {n}', { n }) : ''}</span>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
        <DiamondBackdrop tone={tone} />
        <div className="relative flex h-full items-center py-2 transition duration-300 group-hover:scale-110">
          {pts === null ? <div className="aspect-square h-[80%] animate-pulse rounded-full bg-white/5" /> : <RankMedal pts={pts} size={260} className="!h-full max-h-[260px] !w-auto drop-shadow-[0_8px_20px_rgba(0,0,0,0.7)]" />}
        </div>
        {pts !== null && <div className="absolute right-5 bottom-3 text-lg font-black text-white/85 drop-shadow">{rankName(pts)}</div>}
      </div>
      <div className="relative z-10 flex items-center justify-between bg-gradient-to-r from-amber-500/95 to-orange-700/80 px-4 py-2 text-sm font-bold text-white">
        <span>{t('เปิดอยู่')}</span>
        <span>{n ? `~ ${seasonDate(seasonEnd(n) - 1)}` : ''}</span>
      </div>
    </button>
  );
}


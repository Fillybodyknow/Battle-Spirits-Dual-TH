/**
 * ออนไลน์ 1VS1: จับคนที่ไม่มีการกระทำนานเกิน (หลุด / ไม่อยู่หน้าจอ) · เจ้าของโปรเจกต์กำหนด
 * - เลือกเริ่มก่อน/หลัง: 10 วิ (นับถอยหลังใน MatchIntro) หมดเวลา = สุ่ม · ตัวสำรองที่นี่เผื่อฉากเปิดไม่ได้เล่น
 * - ระหว่างเกม: ตาที่ต้องรอคู่แข่ง (actorOf) แล้วไม่มี action ใหม่ 30 วิ = ถือว่าหลุด (ขึ้นป้าย) · อีก 30 วิ = แพ้
 *   (เครื่องเราส่ง concede timeout แทนเขา) · คู่แข่งไม่เคยมี action ในเกมนี้เลย = หลุดก่อนได้เล่น → แรงก์ = เราชนะ (forfeitNoShow) · Casual = ไม่นับผล ออกได้
 * - ตาของเราเอง: ไม่มีการกระทำ 30 วิ หรือเวลาของเราเหลือไม่เกิน 60 วิ = ป้ายนับถอยหลังใหญ่ (TimeWarning · แสดงอันที่จะหมดก่อน)
 * - "การกระทำ" รวมการแตะ/คลิกหน้าจอที่ยังไม่เป็น action (จัดคอร์ในเมนสเต็ป ฯลฯ): ปิงของเขาบอกว่าแตะหน้าจอล่าสุดเมื่อไร (useNet peers.activeAt)
 * - หน้าต่างเรียงลำดับการ์ด (choice arrange): ค้างเกิน 60 วิ (แม้ยังแตะจออยู่) = ป้ายนับถอยหลังทั้งสองฝ่าย · อีก 30 วิ = เครื่องฝ่ายที่รอส่ง "ตามลำดับที่แสดง" แทน (กันถ่วงเวลา)
 * Team Battle (มีเพื่อนร่วมทีม) ยังไม่ใช้กฎนี้
 */
import { useEffect, useRef, useState } from 'react';
import { actorOf, opponentOf } from '@bs/engine';
import { onCloudflare, actedInRound, autoArrangeOpponent, forfeitNoShow, forfeitOpponent, isFxBlocking, pregameTimeout, PREGAME_CHOOSE_MS, PREGAME_GRACE_MS, useGame } from '../store';
import { useNow } from './NetStatus';
import { useNet, watchInput } from '../online/net';
import { TimeWarning, useMyClockLeft } from './MatchClock';
import { seatKey } from '../online/transport';
import { t } from '../i18n';

export const AFK_MS = 30_000;
export const FORFEIT_MS = 60_000;
/** เวลาแอนิเมชันที่ยกเว้นให้มากสุดต่อ action */
const FX_GRACE_MS = 60_000;
/** เวลาของเราเหลือเท่านี้ = ขึ้นป้ายนับถอยหลัง */
const CLOCK_WARN_MS = 60_000;
/** หน้าต่างเรียงลำดับการ์ด: ขึ้นป้ายหลังค้าง 60 วิ · ส่งตามลำดับที่แสดงแทนเมื่อครบ 90 วิ */
export const ARRANGE_WARN_MS = 60_000;
export const ARRANGE_AUTO_MS = 90_000;
/** ตัวสำรองช่วงเลือกเริ่มก่อน/หลัง: นับจากตอนเข้าช่วงเลือก (รวมฉากโยนเหรียญราว 5.5 วิ) */
const PREGAME_FALLBACK_MS = 6_000 + PREGAME_CHOOSE_MS + PREGAME_GRACE_MS + 3_000;

/** เวลาที่ผู้เล่นเครื่องนี้แตะ/คลิก/กดปุ่ม/ขยับเมาส์ล่าสุด */
function useLocalActivity(on: boolean): number {
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (!on) return;
    let last = 0;
    const mark = () => {
      const t = Date.now();
      // ไม่ต้องอัปเดตถี่ (ป้ายนับถอยหลังละเอียดระดับวินาที)
      if (t - last < 1000) return;
      last = t;
      setAt(t);
    };
    return watchInput(mark);
  }, [on]);
  return at;
}

export function AfkWatch() {
  const online = useGame((s) => s.online);
  const winner = useGame((s) => s.state.winner);
  const replay = useGame((s) => !!s.replay);
  const team = useGame((s) => !!(s.state.players.p1.partner || s.state.players.p2.partner));
  const actor = useGame((s) => (s.online?.status === 'playing' && !s.state.winner ? actorOf(s.truth ?? s.state) : null));
  const player = !!online && !online.spectator && !replay && !team;
  const playing = player && online!.status === 'playing' && !winner;
  const choosing = player && online!.status === 'choosing';
  const now = useNow(500, playing || choosing);
  const [voided, setVoided] = useState(false);

  // เวลาที่เริ่มรอ: รีเซ็ตเมื่อมี action ใหม่ หรือคนที่ต้องตัดสินใจเปลี่ยน
  const key = `${online?.code}|${online?.setup?.round}|${online?.applied}|${actor}`;
  // แอนิเมชันที่ต้องรอให้จบ (ทิ้งเด็ค / เอฟเฟกต์ต่อกัน) ไม่นับเป็น "ไม่มีการกระทำ": กดอะไรไม่ได้อยู่แล้ว · ไม่เกิน FX_GRACE_MS ต่อ action (กันแอนิเมชันค้าง = ไม่มีวันหมดเวลา)
  const blocking = useGame((s) => playing && isFxBlocking(s.fx));
  const since = useRef({ key: '', at: 0, from: 0 });
  if (since.current.key !== key) since.current = { key, at: Date.now(), from: Date.now() };
  if (blocking) since.current.at = Math.min(Date.now(), since.current.from + FX_GRACE_MS);
  const choosingAt = useRef(0);
  if (!choosing) choosingAt.current = 0;
  else if (!choosingAt.current) choosingAt.current = Date.now();
  const fired = useRef('');
  const clockMs = useMyClockLeft(online?.me ?? 'p1');

  const me = online?.me ?? 'p1';
  const opp = opponentOf(me);
  // คู่แข่งแตะหน้าจออยู่ (จัดคอร์/คิด) = ยังไม่นับว่าหลุด · เราเอง = เวลาที่แตะล่าสุดในเครื่อง
  const oppActive = useNet((s) => s.peers[seatKey(opp, 0)]?.activeAt ?? 0);
  const myActive = useLocalActivity(playing);
  // เราหลุดเอง (เซิร์ฟเวอร์ใหม่ตัดสินคนหลุด): ไม่รู้ว่าคู่แข่งทำอะไรอยู่ ห้ามขึ้นว่าเขาหลุด · NetWarning บอกว่าเราหลุดแทน · ต่อติดแล้วค่อยเริ่มนับใหม่
  const cut = useNet((s) => onCloudflare && !s.connected);
  const back = useRef(0);
  if (cut) back.current = now;
  const elapsed = now - Math.max(back.current, since.current.at, actor === opp ? oppActive : myActive);
  const waitOpp = playing && actor === opp;
  const waitMe = playing && actor === me;
  // ค้างหน้าต่างเรียงลำดับ: นับจากตอนเริ่มรอ ไม่สนการแตะจอ
  const arranging = useGame((s) => (s.truth ?? s.state).choice?.kind === 'arrange');
  const arrangeElapsed = arranging && (waitOpp || waitMe) ? now - since.current.at : 0;
  const arrangeFired = useRef('');
  useEffect(() => {
    if (!waitOpp || !arranging || arrangeElapsed < ARRANGE_AUTO_MS || arrangeFired.current === key) return;
    arrangeFired.current = key;
    autoArrangeOpponent();
  }, [waitOpp, arranging, arrangeElapsed, key]);

  useEffect(() => {
    if (choosing && choosingAt.current && now - choosingAt.current >= PREGAME_FALLBACK_MS) pregameTimeout();
    if (!waitOpp || elapsed < FORFEIT_MS || fired.current === key) return;
    fired.current = key;
    if (actedInRound(opp)) forfeitOpponent();
    else
      void forfeitNoShow()
        .then((won) => {
          // ระหว่างอ่านข้อมูล เขากลับมาแล้ว (key เปลี่ยน) = ไม่ขึ้นแผง
          if (!won && fired.current === key && since.current.key === key) setVoided(true);
        })
        // เน็ตของเราสะดุด = ยังไม่ตัดสิน ลองใหม่
        .catch(() => setTimeout(() => (fired.current = fired.current === key ? '' : fired.current), 3000));
  }, [now, choosing, waitOpp, elapsed, key, opp]);
  // มี action ใหม่ (คู่แข่งกลับมา) / เกมใหม่ = ล้างสถานะไม่นับผล
  useEffect(() => setVoided(false), [key]);

  const oppName = online?.names[opp] ?? t('คู่แข่ง');
  if (!playing && !(player && online!.voided)) return null;
  const left = Math.max(0, Math.ceil((FORFEIT_MS - elapsed) / 1000));
  if ((voided && waitOpp) || online!.voided)
    return (
      <div className="fixed top-1/2 left-1/2 z-[70] flex w-[420px] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-3 rounded-2xl border border-amber-300/60 bg-slate-950/95 p-5 text-center shadow-2xl">
        <div className="text-lg font-black text-amber-200">{t('{name} หลุดการเชื่อมต่อก่อนได้เล่น', { name: oppName })}</div>
        <div className="text-sm text-slate-300">{t('เกมนี้ไม่นับผล (ไม่บันทึกประวัติและ EXP)')}</div>
        <button type="button" className="btn-game rounded-xl px-8 py-2 font-black" onClick={() => useGame.getState().onlineLeave({ voided: true })}>
          {t('ออกจากเกม')}
        </button>
      </div>
    );
  if (arranging && arrangeElapsed >= ARRANGE_WARN_MS) {
    const leftArr = Math.max(0, Math.ceil((ARRANGE_AUTO_MS - arrangeElapsed) / 1000));
    return (
      <div
        data-afk="arrange"
        className="pointer-events-none fixed top-24 left-1/2 z-[60] -translate-x-1/2 rounded-full border border-amber-300/70 bg-amber-950/90 px-4 py-1.5 text-sm font-bold text-amber-100 shadow-lg"
      >
        {waitOpp
          ? t('{name} เรียงการ์ดนานเกินไป · จะเรียงตามลำดับที่แสดงให้อัตโนมัติใน {sec} วิ', { name: oppName, sec: leftArr })
          : t('เรียงการ์ดนานเกินไป · จะเรียงตามลำดับที่แสดงให้อัตโนมัติใน {sec} วิ', { sec: leftArr })}
      </div>
    );
  }
  if (waitMe) {
    const clockSec = clockMs !== null && clockMs <= CLOCK_WARN_MS ? Math.max(0, Math.ceil(clockMs / 1000)) : null;
    const idleSec = elapsed >= AFK_MS ? left : null;
    if (idleSec !== null && (clockSec === null || idleSec <= clockSec)) return <TimeWarning key="idle" sec={idleSec} of={(FORFEIT_MS - AFK_MS) / 1000} title={t('ยังอยู่ไหม?')} text={t('แตะจอหรือขยับเมาส์เพื่อเล่นต่อ · ไม่ทำอะไร = แพ้อัตโนมัติ')} />;
    if (clockSec !== null) return <TimeWarning key="clock" sec={clockSec} of={CLOCK_WARN_MS / 1000} title={t('เวลาของคุณใกล้หมด')} text={t('นับทุกครั้งที่เกมรอคุณ · กดแล้วไม่เริ่มนับใหม่ · หมดเวลา = แพ้')} />;
    return null;
  }
  if (elapsed < AFK_MS || !waitOpp || cut) return null;
  const ranked = online!.setup?.round === 1 && !!online!.setup.ranked;
  const text = actedInRound(opp) || ranked
      ? t('{name} ไม่ตอบสนอง (ถือว่าหลุดการเชื่อมต่อ) · ชนะอัตโนมัติใน {sec} วิ', { name: oppName, sec: left })
      : t('{name} ไม่ตอบสนอง (ถือว่าหลุดการเชื่อมต่อ) · เกมนี้ไม่นับผลใน {sec} วิ', { name: oppName, sec: left });
  return (
    <div
      data-afk="opponent"
      className="pointer-events-none fixed top-24 left-1/2 z-[60] -translate-x-1/2 rounded-full border border-amber-300/70 bg-amber-950/90 px-4 py-1.5 text-sm font-bold text-amber-100 shadow-lg"
    >
      {text}
    </div>
  );
}

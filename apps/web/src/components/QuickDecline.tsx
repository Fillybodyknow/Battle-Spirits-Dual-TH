/**
 * ปฏิเสธเร็ว + จำการปฏิเสธ (docs/plans/quick-decline)
 *  - คลิกขวา / Space = ตัวเลือกปฏิเสธของคำถามตอนนี้ (ไม่เปิดเบิร์ส / PASS แฟลช / "ไม่ใช้…") · ไม่ใช้กับการป้องกัน
 *  - จำ: "ไม่เปิดเบิร์ส (ทั้งเทิร์นนี้)" / "ผ่านแฟลช (จนจบแอทแท็คสเต็ปนี้)" → เครื่องนี้ส่ง action ปกติแทนการกดให้เอง
 *    (ไม่อยู่ใน autoAdvance ของ store: ออนไลน์ทุกเครื่องต้องเดิน state เหมือนกัน ส่วนนี้เป็นการตัดสินใจของผู้เล่นคนเดียว)
 */
import { useEffect } from 'react';
import type { GameState } from '@bs/engine';
import { burstPrompted, burstUseChoice, controls, isFxBlocking, lessonRunning, useGame, type AutoDecline } from '../store';
import { lastInputWasTouch } from '../touch';
import { t } from '../i18n';

/** ส่วนของการปฏิเสธที่จำไว้ที่ยังมีผล (เบิร์ส: ใบเดิม เทิร์นเดิม · แฟลช: แอทแท็คสเต็ปของเทิร์นเดิม) */
export function activeDecline(s: GameState, m: AutoDecline): AutoDecline {
  const burst = m.burst && s.turn === m.burst.turn && s.players[m.burst.player].burst === m.burst.cardId ? m.burst : null;
  const flash = m.flash && s.turn === m.flash.turn && s.phase === 'attack' && !s.winner ? m.flash : null;
  return { burst, flash };
}

/** index ของตัวเลือก "ไม่เปิด" ในคำถามสั่งใช้เบิร์สที่เซ็ทไว้ (U Hand = ให้ผู้เล่นเลือกเอง: -1) */
export function burstDeclineIndex(s: GameState): number {
  const c = s.choice;
  if (!c || c.kind !== 'option' || c.step.do !== 'chooseOne' || burstUseChoice(s) || !burstPrompted(s, c.player)) return -1;
  return c.step.options.findIndex((o) => o.steps.length === 0);
}

/** ตอบให้อัตโนมัติตามที่จำไว้ + ป้ายบอก (เหนือการ์ดในมือ) */
export function AutoDeclineBar() {
  const state = useGame((s) => s.state);
  const blocking = useGame((s) => isFxBlocking(s.fx));
  const memo = useGame((s) => s.autoDecline);
  const online = useGame((s) => s.online);
  // กำลังเล่นการ์ด (แผงจ่ายคอสต์เปิดอยู่) = ไม่ผ่านแฟลชให้ระหว่างนั้น
  const playing = useGame((s) => !!s.play);
  const set = useGame.getState().setAutoDecline;
  const active = activeDecline(state, memo);

  // หมดอายุ (เทิร์นเปลี่ยน / เบิร์สเปลี่ยนใบ / จบแอทแท็คสเต็ป) = เลิกจำ
  useEffect(() => {
    if (memo.burst && !active.burst) set('burst', null);
    if (memo.flash && !active.flash) set('flash', null);
  });

  useEffect(() => {
    if (blocking || state.winner || lessonRunning()) return;
    let act: (() => void) | null = null;
    if (active.burst && state.choice?.player === active.burst.player && controls({ online }, active.burst.player)) {
      const i = burstDeclineIndex(state);
      if (i >= 0) act = () => useGame.getState().choose(i);
    } else if (active.flash && !state.choice && !playing && state.battle?.flash?.priority === active.flash.player && controls({ online }, active.flash.player)) {
      const p = active.flash.player;
      act = () => useGame.getState().dispatch({ type: 'passFlash', player: p });
    }
    if (!act) return;
    // หน่วงสั้น ๆ ให้เห็นว่ามีคำถามแล้วตอบให้ (ไม่วูบหายเฉย ๆ)
    const t = setTimeout(act, 350);
    return () => clearTimeout(t);
  }, [state, blocking, active.burst, active.flash, online, playing]);

  if (!active.burst && !active.flash) return null;
  const chip = (label: string, cancel: () => void) => (
    <span className="flex items-center gap-1.5 rounded-md bg-slate-950/60 px-2 py-0.5 ring-1 ring-amber-300/50">
      <span className="text-amber-100">{label}</span>
      <button type="button" onClick={cancel} className="font-bold text-amber-300 underline underline-offset-2 hover:text-amber-100">
        {t('ยกเลิก')}
      </button>
    </span>
  );
  return (
    <div
      data-auto-decline
      className="absolute bottom-[112px] left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-amber-400/70 bg-amber-950/85 px-3 py-1 text-xs font-bold whitespace-nowrap text-amber-200 shadow-[0_4px_16px_rgba(0,0,0,0.6)]"
    >
      <span>⏩ {t('กำลังตอบให้อัตโนมัติ:')}</span>
      {active.burst && chip(t('ไม่เปิดเบิร์ส (ทั้งเทิร์นนี้)'), () => set('burst', null))}
      {active.flash && chip(t('ผ่านแฟลช (จนจบแอทแท็คสเต็ปนี้)'), () => set('flash', null))}
    </div>
  );
}

/** ป้ายเล็กที่ช่อง Burst: เบิร์สใบนี้ถูกตั้ง "ไม่ถาม" ไว้ · แตะเพื่อยกเลิก */
export function BurstMuteBadge({ player }: { player: GameState['turnPlayer'] }) {
  const on = useGame((s) => {
    const a = activeDecline(s.state, s.autoDecline).burst;
    return !!a && a.player === player;
  });
  if (!on) return null;
  return (
    <button
      type="button"
      title={t("เบิร์สใบนี้ตอบ 'ไม่เปิด' ให้เองจนจบเทิร์นนี้ · แตะเพื่อยกเลิก")}
      onClick={(e) => {
        e.stopPropagation();
        useGame.getState().setAutoDecline('burst', null);
      }}
      className="absolute -top-2 left-1/2 z-20 -translate-x-1/2 -rotate-6 rounded-md border border-amber-300 bg-amber-950/95 px-1.5 py-0.5 text-center text-[10px] leading-tight font-bold whitespace-nowrap text-amber-200 shadow"
    >
      🔕 {t('ไม่ถาม')}
      <br />
      <span className="text-[9px] font-semibold text-amber-300/90">{t('ทั้งเทิร์นนี้ · แตะเพื่อยกเลิก')}</span>
    </button>
  );
}

/** คลิกขวา / Space = ปฏิเสธ (fn = ตัวเลือกปฏิเสธของคำถามตอนนี้ · null = ไม่มี) */
export function useQuickDecline(fn: (() => void) | null): void {
  useEffect(() => {
    if (!fn) return;
    const typing = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      return !!el?.closest?.('input, textarea, select, button, [contenteditable="true"], [role="button"], [role="dialog"]');
    };
    const onMenu = (e: MouseEvent) => {
      // กดค้างบนจอสัมผัส = เปิดดูการ์ด (touch.ts) ไม่ใช่ปฏิเสธ
      if (lastInputWasTouch() || lessonRunning()) return;
      e.preventDefault();
      fn();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || typing(e.target) || lessonRunning()) return;
      e.preventDefault();
      fn();
    };
    window.addEventListener('contextmenu', onMenu);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('contextmenu', onMenu);
      window.removeEventListener('keydown', onKey);
    };
  }, [fn]);
}

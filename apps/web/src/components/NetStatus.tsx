/**
 * แสดงคุณภาพการเชื่อมต่อระหว่างเล่นออนไลน์ (ข้อมูลจาก online/net.ts)
 *  - SeatPing: ขีดสัญญาณ + ปิง (ms) ข้างชื่อผู้เล่นบนป้าย · เรา = ที่วัดเอง · คนอื่น = ค่าที่เขาส่งมา
 *  - NetWarning: ป้ายกลางจอด้านบนเมื่อหลุดจากเซิร์ฟเวอร์ / ส่ง action แล้วรอนาน / คู่แข่งไม่ตอบสนอง
 */
import { useEffect, useState } from 'react';
import type { PlayerId } from '@bs/engine';
import { pingLevel, shownRtt, STALE_MS, useNet } from '../online/net';
import { seatKey, type TableSeat } from '../online/transport';
import { onCloudflare, useGame } from '../store';
import { t } from '../i18n';
import { detectPlatform, PLATFORM_LABEL, platformKind, type Platform } from '../platform';
import iconDesktop from '../../../../assets/images/app/icons/platform-desktop.webp';
import iconPhone from '../../../../assets/images/app/icons/platform-phone.webp';
import iconTablet from '../../../../assets/images/app/icons/platform-tablet.webp';

const PLATFORM_ICON = { desktop: iconDesktop, phone: iconPhone, tablet: iconTablet } as const;

/** รีเฟรชทุก ms (ตัวเลขที่ขึ้นกับเวลา: รอนานเท่าไร / ไม่ได้ข่าวนานเท่าไร) · ไม่ใช่ออนไลน์ = ไม่ตั้งเวลา (ไม่วาดใหม่เปล่า ๆ) */
export function useNow(ms: number, enabled: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms, enabled]);
  return now;
}

const LEVEL_COLOR = ['#f43f5e', '#f97316', '#facc15', '#4ade80'] as const;
const LEVEL_TEXT = [t('หลุด'), t('ช้า'), t('พอใช้'), t('ดี')] as const;

/** ขีดสัญญาณ 3 ขีด (0 = หลุด: ขีดจางทั้งหมด + กากบาท) */
export function PingBars({ level, className = '' }: { level: 0 | 1 | 2 | 3; className?: string }) {
  const color = LEVEL_COLOR[level];
  return (
    <svg viewBox="0 0 14 12" width="14" height="12" className={`shrink-0 ${className}`} aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <rect key={i} x={i * 5} y={8 - i * 4} width="3.5" height={4 + i * 4} rx="0.8" fill={level > i ? color : 'rgba(148,163,184,0.35)'} />
      ))}
      {level === 0 && <path d="M8.5 1.5l5 5M13.5 1.5l-5 5" stroke={color} strokeWidth="1.6" strokeLinecap="round" />}
    </svg>
  );
}

/** ปิงของที่นั่ง (ไม่ใช่ออนไลน์ / ยังไม่มีข้อมูล = ไม่แสดง) */
function useSeatPing(key: TableSeat | null): { ms: number | null; level: 0 | 1 | 2 | 3; label: string; pf?: Platform } | null {
  const net = useNet();
  const online = useGame((s) => s.online);
  const now = useNow(500, !!online);
  if (!online || !key) return null;
  const mine = !online.spectator && key === seatKey(online.me, online.seat ?? 0);
  if (mine) {
    const ms = shownRtt(net, now);
    const level = pingLevel(ms, net.connected);
    return { ms, level, label: !net.connected ? t('หลุด') : ms === null ? '…' : `${ms} ms`, pf: detectPlatform() };
  }
  const p = net.peers[key];
  if (!p) return null;
  const stale = p.gone || now - p.seenAt > STALE_MS;
  const level = pingLevel(p.ms, !stale);
  return { ms: p.ms, level, label: p.gone ? t('หลุด') : stale ? t('ไม่ตอบสนอง') : p.ms === null ? t('ออนไลน์') : `${p.ms} ms`, pf: p.pf };
}

/** ป้ายปิงเล็ก ๆ ข้างชื่อผู้เล่น */
export function SeatPing({ player, seat }: { player: PlayerId; seat: number }) {
  const key = seatKey(player, seat ? 1 : 0);
  const ping = useSeatPing(key);
  const colo = useNet((s) => s.colo[key]);
  if (!ping) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5">
      <span
        data-ping={key}
        title={t('การเชื่อมต่อ: {level}', { level: LEVEL_TEXT[ping.level] }) + (ping.ms !== null && ping.level > 0 ? t(' (ปิง {ms} ms)', { ms: ping.ms }) : '') + (colo ? t(' · เข้าเซิร์ฟเวอร์ที่จุด {colo} (BKK = กรุงเทพฯ, SIN = สิงคโปร์)', { colo }) : '')}
        className="inline-flex items-center gap-1 text-[10px] font-bold tabular-nums"
        style={{ color: LEVEL_COLOR[ping.level] }}
      >
        <PingBars level={ping.level} />
        {ping.label}
        {colo && ping.level > 0 && <span data-colo className="text-[9px] font-semibold text-slate-400">{colo}</span>}
      </span>
      {ping.pf && <PlatformTag pf={ping.pf} />}
    </span>
  );
}

/** ไอคอนเครื่อง (คอม / มือถือ / แท็บเล็ต) · ชื่อแพลตฟอร์มอยู่ใน tooltip */
export function PlatformTag({ pf }: { pf: Platform }) {
  return (
    <span data-platform={pf} title={t('เล่นผ่าน {platform}', { platform: PLATFORM_LABEL[pf] })} className="inline-flex shrink-0 items-center">
      <img src={PLATFORM_ICON[platformKind(pf)]} alt={PLATFORM_LABEL[pf]} width={16} height={16} draggable={false} className="h-4 w-4 select-none" />
    </span>
  );
}

/** ชื่อของที่นั่ง (ใช้ในป้ายเตือน) */
function seatName(names: Partial<Record<TableSeat, string>>, k: TableSeat): string {
  return names[k] ?? t('คู่แข่ง');
}

/** ป้ายเตือนกลางจอด้านบน: หลุด / ส่งแล้วรอนาน / ผู้เล่นอื่นไม่ตอบสนอง */
export function NetWarning() {
  const online = useGame((s) => s.online);
  const net = useNet();
  const now = useNow(250, !!online && online.status !== 'waiting');
  if (!online || online.status === 'waiting') return null;
  let tone: 'red' | 'amber' | 'sky' | null = null;
  let text = '';
  const waited = net.pendingSince ? now - net.pendingSince : 0;
  const myKey = online.spectator ? null : seatKey(online.me, online.seat ?? 0);
  const silent = (Object.entries(net.peers) as [TableSeat, NonNullable<(typeof net.peers)[TableSeat]>][]).filter(
    ([k, p]) => k !== myKey && (p.gone || now - p.seenAt > STALE_MS),
  );
  if (!net.connected) {
    tone = 'red';
    text = onCloudflare ? t('ขาดการเชื่อมต่อกับเซิร์ฟเวอร์ · กำลังเชื่อมต่อใหม่…') : t('ขาดการเชื่อมต่อกับเซิร์ฟเวอร์ · กำลังเชื่อมต่อใหม่… (สิ่งที่กดระหว่างนี้จะส่งเมื่อต่อติด)');
  } else if (waited > 2500) {
    tone = 'amber';
    text = t('เน็ตช้า · รอเซิร์ฟเวอร์ตอบกลับ {sec} วิ (ไม่ต้องกดซ้ำ)', { sec: (waited / 1000).toFixed(1) });
  } else if (waited > 600) {
    tone = 'sky';
    text = t('กำลังส่ง…');
  } else if (silent.length) {
    tone = 'amber';
    const [k, p] = silent[0]!;
    text = p.gone ? t('{name} หลุดการเชื่อมต่อ · รอกลับมา…', { name: seatName(online.names, k) }) : t('{name} ไม่ตอบสนอง · อาจเน็ตช้าหรือหลุด', { name: seatName(online.names, k) });
  }
  if (!tone) return null;
  const cls =
    tone === 'red'
      ? 'border-rose-400/70 bg-rose-950/90 text-rose-100'
      : tone === 'amber'
        ? 'border-amber-300/70 bg-amber-950/90 text-amber-100'
        : 'border-sky-300/50 bg-slate-950/85 text-sky-100';
  return (
    <div
      data-net-warning={tone}
      className={`pointer-events-none fixed top-14 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-bold shadow-lg ${cls}`}
    >
      {tone === 'sky' ? (
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-sky-300/30 border-t-sky-200" />
      ) : (
        <PingBars level={tone === 'red' ? 0 : 1} />
      )}
      {text}
    </div>
  );
}

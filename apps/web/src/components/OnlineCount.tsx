/**
 * "ออนไลน์ N คน" (หน้าแรก / หน้า DUEL): ดึงจาก /api/online (server/online.ts) เฉพาะตอนหน้านั้นเปิดอยู่ ทุก 2 นาที
 * เซิร์ฟเวอร์ใหม่ = GET /online ของเซิร์ฟเวอร์เกม (ต้องล็อกอิน)
 * ยังไม่ได้ตั้งค่าเซิร์ฟเวอร์ / อ่านไม่ได้ / น้อยกว่า MIN_SHOWN = ไม่แสดง
 * dev server / ?online=local ไม่มี Pages Function = ใช้เลขจำลองใน localStorage `bs-online-dev`
 */
import { useEffect, useState } from 'react';
import { localAnnounce } from '../announce/client';
import { serverCall } from '../online/server';
import { onCloudflare } from '../store';
import { t } from '../i18n';

const POLL_MS = 2 * 60 * 1000;
export const MIN_SHOWN = 10;

let count: number | null = null;
let at = 0;

async function refresh(): Promise<void> {
  // สลับหน้าไปมา = ใช้ค่าเดิม
  if (Date.now() - at < 60_000) return;
  at = Date.now();
  try {
    if (onCloudflare) {
      count = (await serverCall<{ n: number }>('GET', '/online')).n;
      return;
    }
    if (localAnnounce) {
      count = Number(localStorage.getItem('bs-online-dev')) || null;
      return;
    }
    const res = await fetch(`${import.meta.env.BASE_URL}api/online`, { cache: 'no-store' });
    if (!res.ok) return;
    const { n } = (await res.json()) as { n?: unknown };
    count = typeof n === 'number' ? n : null;
  } catch {
    /* ออฟไลน์: ใช้ค่าเดิม */
  }
}

export function OnlineCount({ dot = false, className = '' }: { dot?: boolean; className?: string }) {
  const [n, setN] = useState(count);
  useEffect(() => {
    let alive = true;
    const run = () => {
      if (document.visibilityState === 'visible') void refresh().then(() => alive && setN(count));
    };
    run();
    const id = setInterval(run, POLL_MS);
    document.addEventListener('visibilitychange', run);
    return () => {
      alive = false;
      clearInterval(id);
      document.removeEventListener('visibilitychange', run);
    };
  }, []);
  if (n === null || n < MIN_SHOWN) return null;
  return (
    <span data-online-count className={`inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-emerald-200 ${className}`}>
      {dot && <span className="h-2 w-2 rounded-full bg-emerald-400" />}
      {t('ออนไลน์ {n} คน', { n: n.toLocaleString('en-US') })}
    </span>
  );
}

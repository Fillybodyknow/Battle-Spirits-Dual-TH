/**
 * ป้ายวิ่งของประกาศ (เจ้าของโปรเจกต์กำหนด 2026-12-31): กรอบโลหะล้อมช่องข้อความที่จมลึกลงไป
 * ข้อความยาวเกินช่อง = เข้าจากขวา เลื่อนไปทางซ้ายแถวเดียวจนหายหมด แล้วค่อยขึ้นประกาศถัดไป/วนใหม่ · สั้นพอดีช่อง = อยู่นิ่งกลางช่อง
 * เลื่อนด้วย Web Animations API (transform อย่างเดียว ค่าเป็น px = การ์ดจอทำแทน) · CSS = .ann-* ใน index.css
 */
import { memo, useLayoutEffect, useRef } from 'react';
import { pick } from './client';
import type { Announcement } from './schema';

/** ความเร็ว: กี่ em ต่อวินาที (ตามขนาดตัวอักษร = อ่านทันเท่ากันทุกจอ) */
const EM_PER_SEC = 3.6;
/** ข้อความสั้นที่อยู่นิ่ง: แสดงนานเท่านี้ก่อนไปอันถัดไป */
const STILL_MS = 9000;
/** ช่องว่างหลังข้อความหายหมด ก่อนรอบใหม่ */
const GAP_MS = 700;

/** เนื้อหาหลายบรรทัด → ชิ้นในแถวเดียว (ตัดหัวข้อย่อย • ออก) */
export const tickerParts = (body: string): string[] =>
  body
    .split('\n')
    .map((x) => x.replace(/^\s*[•\-*]\s*/, '').trim())
    .filter(Boolean);

export const TickerText = memo(function TickerText({ a, onDone }: { a: Announcement; onDone: () => void }) {
  const box = useRef<HTMLSpanElement>(null);
  const run = useRef<HTMLSpanElement>(null);
  const done = useRef(onDone);
  done.current = onDone;
  const title = pick(a.title);
  const body = pick(a.body);
  useLayoutEffect(() => {
    const b = box.current;
    const r = run.current;
    if (!b || !r) return;
    let timer = 0;
    let anim: Animation | null = null;
    let width = 0;
    const start = () => {
      window.clearTimeout(timer);
      anim?.cancel();
      const w = b.clientWidth;
      const tw = r.offsetWidth;
      const em = parseFloat(getComputedStyle(b).fontSize) || 13;
      width = w;
      if (tw <= w - em * 2) {
        r.style.transform = `translateX(${Math.round((w - tw) / 2)}px)`;
        timer = window.setTimeout(() => done.current(), STILL_MS);
        return;
      }
      r.style.transform = `translateX(${w}px)`;
      anim = r.animate([{ transform: `translateX(${w}px)` }, { transform: `translateX(${-tw}px)` }], { duration: ((w + tw) / (em * EM_PER_SEC)) * 1000, easing: 'linear', fill: 'forwards' });
      anim.onfinish = () => {
        timer = window.setTimeout(() => {
          done.current();
          start();
        }, GAP_MS);
      };
    };
    start();
    // หมุนจอ / เปลี่ยนขนาดหน้าต่าง / ฟอนต์เพิ่งโหลด: เริ่มวิ่งใหม่ตามความกว้างจริง
    const ro = new ResizeObserver(() => b.clientWidth !== width && start());
    ro.observe(b);
    return () => {
      ro.disconnect();
      window.clearTimeout(timer);
      anim?.cancel();
    };
  }, [title, body]);
  return (
    <span ref={box} className="ann-window">
      <span ref={run} className="ann-run">
        <b className="ann-title">{title}</b>
        {tickerParts(body).map((x, i) => (
          <span key={i}>
            <i className="ann-sep" />
            {x}
          </span>
        ))}
      </span>
    </span>
  );
});

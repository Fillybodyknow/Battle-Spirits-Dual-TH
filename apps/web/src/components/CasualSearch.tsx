/**
 * ฉากค้นหาคู่ดวล Casual Match (เต็มจอ): หาคู่ → พบคู่ = READY → เข้าห้องแล้วต่อด้วยฉากเปิดเกม (MatchIntro)
 * แนวภาพอ้างอิงจากวิดีโอของเจ้าของโปรเจกต์ (แถบเฉียงขั้นบันได · ตราด้านบน · ตัวนับเวลา · ปุ่มยกเลิก · TIPS) แต่วาดเองทั้งหมด
 */
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { portalRoot } from '../portal';
import { sfx } from '../sfx';
import { t } from '../i18n';

/** เคล็ดลับระหว่างรอ (สลับทุก TIP_MS) */
const TIPS = [
  t('คลิกขวา หรือกด Space = ปฏิเสธเร็ว (ไม่เปิดเบิร์ส / ผ่านจังหวะ Flash)'),
  t('จอสัมผัส: แตะค้างที่การ์ดเพื่อดูรายละเอียดเต็ม'),
  t('ดวลจบแล้วดู Replay ย้อนหลังได้ที่หน้า "ประวัติการดวล" ของ Casual Match'),
  t('เจอคู่ดวลที่ถูกใจ? เพิ่มเพื่อนได้จากหน้าผลการดวล แล้วชวนเข้าห้องดวลครั้งหน้า'),
  t('การ์ดทำงานไม่ตรงข้อความ? แจ้งปัญหาจากในเกม ระบบแนบสถานะเกมให้เอง'),
  t('เลือกเริ่มก่อน/เริ่มหลังภายใน 10 วินาที ไม่งั้นระบบสุ่มให้'),
];
const TIP_MS = 6500;

/** ฉากหลังอวกาศ + แถบเฉียงขั้นบันได + ดาว + เส้น HUD (ใช้ร่วมกับฉากเปิดเกมไม่ได้: สีโทนฟ้า-ม่วงของหน้าค้นหา) */
export function SearchBackdrop() {
  const stars = useMemo(
    () => Array.from({ length: 90 }, (_, i) => ({ x: (i * 37.7) % 100, y: (i * 61.3) % 100, s: 1 + (i % 3), d: (i % 7) * 0.45, c: i % 5 === 0 ? '#c4b5fd' : i % 3 === 0 ? '#93c5fd' : '#e2e8f0' })),
    [],
  );
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#06050f]">
      <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse at 85% 95%, rgba(126,34,206,0.45), transparent 55%), radial-gradient(ellipse at 10% 10%, rgba(30,64,175,0.35), transparent 50%)' }} />
      {/* แถบเฉียงขั้นบันได (สามชั้น โปร่งแสง) */}
      <div className="absolute inset-0" style={{ animation: 'cs-bands 18s ease-in-out infinite alternate' }}>
        <div className="absolute inset-0 bg-gradient-to-br from-blue-500/25 to-indigo-900/0" style={{ clipPath: 'polygon(18% 0, 46% 0, 30% 40%, 36% 40%, 14% 100%, -14% 100%, 8% 40%, 2% 40%)' }} />
        <div className="absolute inset-0 bg-gradient-to-br from-indigo-400/15 to-indigo-900/0" style={{ clipPath: 'polygon(56% 0, 68% 0, 52% 46%, 57% 46%, 38% 100%, 26% 100%, 45% 46%, 40% 46%)' }} />
        <div className="absolute inset-0 bg-gradient-to-br from-sky-400/10 to-violet-900/0" style={{ clipPath: 'polygon(80% 0, 100% 0, 100% 8%, 82% 58%, 88% 58%, 74% 100%, 56% 100%, 72% 58%, 66% 58%)' }} />
      </div>
      {stars.map((st, i) => (
        <span key={i} className="absolute rounded-full" style={{ left: `${st.x}%`, top: `${st.y}%`, width: st.s, height: st.s, background: st.c, boxShadow: `0 0 ${st.s * 3}px ${st.c}`, animation: `cs-twinkle 3.2s ${st.d}s ease-in-out infinite` }} />
      ))}
      {/* เส้นสแกน */}
      <div className="absolute inset-0 opacity-30" style={{ background: 'repeating-linear-gradient(0deg, rgba(255,255,255,0.05) 0 1px, transparent 1px 4px)' }} />
      {/* วงเล็บ HUD ซ้าย/ขวา */}
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1280 860" preserveAspectRatio="none" fill="none" stroke="rgba(203,213,225,0.35)" strokeWidth="1.2">
        <path d="M14 120 L14 40 L46 14 L250 14" />
        <path d="M1266 740 L1266 820 L1234 846 L1030 846" />
        <path d="M14 640 L14 700 L30 716" strokeOpacity="0.6" />
        <path d="M1266 150 L1266 90 L1250 74" strokeOpacity="0.6" />
      </svg>
    </div>
  );
}

/** ตราด้านบน: ข้าวหลามตัดซ้อนชั้น + ลูกเต๋า Casual (เรืองแสงเป็นจังหวะ) */
function SearchEmblem({ color }: { color: string }) {
  const line = { fill: 'none', stroke: color, strokeWidth: 3, strokeLinejoin: 'round' as const };
  return (
    <div className="relative h-[120px] w-[120px]" style={{ animation: 'cs-emblem 2.6s ease-in-out infinite' }}>
      <svg viewBox="0 0 100 100" className="h-full w-full" style={{ filter: `drop-shadow(0 0 14px ${color}88)` }}>
        <path d="M50 3L97 50 50 97 3 50z" fill="rgba(6,24,18,0.9)" stroke={color} strokeOpacity="0.55" strokeWidth="2" />
        <path d="M50 12L88 50 50 88 12 50z" fill="none" stroke={color} strokeOpacity="0.9" strokeWidth="2.5" />
        <path d="M50 20L80 50 50 80 20 50z" fill={`${color}22`} />
        <rect x="35" y="35" width="30" height="30" rx="5" {...line} />
        <circle cx="43" cy="43" r="2.6" fill={color} />
        <circle cx="50" cy="50" r="2.6" fill={color} />
        <circle cx="57" cy="57" r="2.6" fill={color} />
        <path d="M44 84h12l-6 6z" fill={color} opacity="0.8" />
      </svg>
    </div>
  );
}

/** ตัวอักษร READY ปรากฏทีละตัวแบบสัญญาณกระตุก (ตามจังหวะในวิดีโออ้างอิง) */
export function ReadyGlitch({ className = '' }: { className?: string }) {
  return (
    <div className={`flex text-[7rem] leading-none font-black tracking-wide italic select-none ${className}`}>
      {'READY'.split('').map((ch, i) => (
        <span
          key={i}
          className="text-slate-50"
          style={{ textShadow: '0 0 22px rgba(203,213,225,0.75), 0 0 3px #fff, 0 3px 0 rgba(100,116,139,0.9)', animation: `cs-ready-ch 0.7s ${[0.05, 0.22, 0.4, 0.12, 0.3][i]}s steps(1, end) both` }}
        >
          {ch}
        </span>
      ))}
    </div>
  );
}

/** ป้าย CONNECTING มุมขวาล่าง (ระหว่างรอเชื่อมต่อห้อง / ฉากเปิดเกม) */
export function ConnectingTag({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center gap-2 text-sm font-black tracking-[0.18em] text-white/90 ${className}`} style={{ animation: 'cs-blink 1.2s ease-in-out infinite' }}>
      <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M10 2L18 10 10 18 2 10z" />
        <path d="M10 6v8" />
      </svg>
      CONNECTING
    </div>
  );
}

/** แถบ TIPS ด้านล่าง: เส้นสองข้าง + หัวข้อ + ข้อความสลับ */
function TipsBar() {
  const [i, setI] = useState(() => Math.floor(Math.random() * TIPS.length));
  useEffect(() => {
    const t = setInterval(() => setI((x) => (x + 1) % TIPS.length), TIP_MS);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="absolute inset-x-0 bottom-[7%] flex flex-col items-center gap-3 px-10">
      <div className="flex w-full items-center gap-4">
        <svg className="h-3 flex-1" viewBox="0 0 400 12" preserveAspectRatio="none" fill="none" stroke="rgba(203,213,225,0.45)" strokeWidth="1.2">
          <path d="M0 2 L14 10 L400 10" />
        </svg>
        <span className="text-sm font-black tracking-[0.4em] text-white">TIPS</span>
        <svg className="h-3 flex-1" viewBox="0 0 400 12" preserveAspectRatio="none" fill="none" stroke="rgba(203,213,225,0.45)" strokeWidth="1.2">
          <path d="M0 10 L386 10 L400 2" />
        </svg>
      </div>
      <div key={i} className="text-center text-sm text-slate-200/90" style={{ animation: 'fx-slide-up 0.4s ease-out both' }}>
        {TIPS[i]}
      </div>
    </div>
  );
}

/**
 * @param found พบคู่แล้ว (READY) · @param joinStuck พบคู่แต่อีกฝ่ายยังไม่เข้าห้องนานเกินไป
 */
export function CasualSearch({
  emblem,
  note,
  found,
  waited,
  botAfter,
  joinStuck,
  onCancel,
  onBot,
  onRetry,
  onLeave,
}: {
  /** แทนตราด้านบน (แรงก์ = เหรียญขั้นของเรา) */
  emblem?: React.ReactNode;
  /** ป้ายใต้ตัวนับเวลา (ช่วงการ์ดที่เลือก) */
  note?: string;
  found: boolean;
  waited: number;
  botAfter: number;
  joinStuck: boolean;
  onCancel: () => void;
  onBot: () => void;
  onRetry: () => void;
  onLeave: () => void;
}) {
  const mmss = `${String(Math.floor(waited / 60)).padStart(2, '0')}:${String(waited % 60).padStart(2, '0')}`;
  useEffect(() => {
    if (found) sfx('impact');
  }, [found]);
  return createPortal(
    <div data-casual-search className="fixed inset-0 z-[65] overflow-hidden select-none" style={{ animation: 'cs-enter 0.45s cubic-bezier(.2,.8,.3,1) both' }}>
      <SearchBackdrop />
      <div className="absolute inset-x-0 top-[9%] flex justify-center">
        {emblem ? <div style={{ animation: 'cs-emblem 2.6s ease-in-out infinite' }}>{emblem}</div> : <SearchEmblem color="#86efac" />}
      </div>

      {!found ? (
        <div className="absolute inset-x-0 top-[33%] flex flex-col items-center">
          <div className="text-xl font-bold tracking-wide text-slate-100">
            {t('กำลังค้นหาคู่ดวล')}
            {[0, 1, 2].map((k) => (
              <span key={k} style={{ animation: `cs-blink 1.2s ${k * 0.2}s ease-in-out infinite` }}>
                .
              </span>
            ))}
          </div>
          <div className="mt-1 font-mono text-4xl font-black tracking-widest text-white drop-shadow-[0_0_10px_rgba(255,255,255,0.4)]">{mmss}</div>
          {note && <div data-casual-note className="mt-2 rounded-full bg-yellow-300/90 px-3 py-0.5 text-xs font-black text-slate-900">{note}</div>}
          <button
            type="button"
            data-casual-cancel
            onClick={() => (sfx('click'), onCancel())}
            className="group relative mt-12 h-11 w-64 overflow-hidden rounded-full border border-white/70 bg-black/70 text-base font-black tracking-wider text-lime-300 transition hover:border-lime-300 hover:text-lime-200"
          >
            <span className="absolute top-0 left-0 h-full w-5 -skew-x-[30deg] bg-lime-300/90 transition group-hover:w-7" style={{ marginLeft: '-8px' }} />
            {t('ยกเลิก')}
          </button>
          {waited >= botAfter && (
            <div className="mt-6 flex items-center gap-3 rounded-lg border border-sky-300/30 bg-sky-500/15 px-4 py-2 text-sm text-sky-100" style={{ animation: 'fx-slide-up 0.35s ease-out both' }}>
              {t('ยังไม่เจอคู่ดวล · ลองดวลกับบอทระหว่างนี้ไหม?')}
              <button type="button" onClick={onBot} className="rounded-md bg-sky-500 px-3 py-1 font-black text-white hover:bg-sky-400">
                {t('ดวลกับบอท')}
              </button>
            </div>
          )}
          <div className="mt-4 text-xs text-slate-400">{t('จับคู่เฉพาะผู้เล่นที่ใช้แอปเวอร์ชันหลักเดียวกัน')}</div>
        </div>
      ) : (
        <div className="absolute inset-x-0 top-[31%] flex flex-col items-center">
          <ReadyGlitch />
          <div className="mt-4 text-base font-bold tracking-wide text-lime-200/90" style={{ animation: 'fx-slide-up 0.4s 0.5s ease-out both' }}>
            {t('พบคู่ดวลแล้ว')}
          </div>
          {joinStuck && (
            <div className="mt-6 flex flex-col items-center gap-2 rounded-lg border border-amber-300/40 bg-amber-500/15 px-5 py-3 text-sm text-amber-100">
              {t('คู่ดวลยังไม่เข้าห้อง (อาจปิดแอปหรือเน็ตหลุด)')}
              <div className="flex gap-2">
                <button type="button" onClick={onRetry} className="rounded-md bg-yellow-400 px-3 py-1 font-black text-slate-900 hover:bg-yellow-300">
                  {t('หาคู่ใหม่')}
                </button>
                <button type="button" onClick={onLeave} className="rounded-md bg-slate-700 px-3 py-1 font-bold text-white hover:bg-slate-600">
                  {t('ยกเลิก')}
                </button>
              </div>
            </div>
          )}
          <ConnectingTag className="fixed right-8 bottom-6" />
        </div>
      )}

      {!found && <TipsBar />}
    </div>,
    portalRoot(),
  );
}

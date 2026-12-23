/**
 * ป้ายประกาศในเกม (หน้าเว็บ): ป๊อปอัปตอนเปิดแอป · แถบบนสุดทุกหน้า (นอกเกม) · แถบเล็กระหว่างดวล · หน้าปิดปรับปรุง
 * ข้อมูลจาก client.ts (เซิร์ฟเวอร์ /api/announce) · เจ้าของโปรเจกต์แก้ที่หน้าแอดมิน ?admin=announce
 */
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { BTN } from '../components/Modal';
import { portalRoot } from '../portal';
import { lang, t } from '../i18n';
import { markPopupSeen, pick, refreshAnnounce, seenPopups, useAnnounce } from './client';
import type { Announcement, Maintenance } from './schema';

/** แถบที่ผู้เล่นกด ✕ (ซ่อนถึงเปิดแอปครั้งหน้า) */
const hiddenBars = new Set<string>();

const pad = (n: number) => String(n).padStart(2, '0');
/** อีกกี่วัน/ชั่วโมงถึงเวลานั้น · เลยแล้ว = null */
export function countdownText(to: number, now: number): string | null {
  const ms = to - now;
  if (ms <= 0) return null;
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const time = `${pad(Math.floor((s % 86400) / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
  return d > 0 ? t('อีก {d} วัน {time}', { d, time }) : t('อีก {time}', { time });
}

/** วันเวลาแบบเวลาประเทศไทย (ประกาศเขียนตามเวลาไทย) */
export function thaiTime(ms: number): string {
  const s = new Date(ms).toLocaleString(lang === 'en' ? 'en-GB' : 'th-TH-u-ca-gregory', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return `${s} ${t('(เวลาประเทศไทย)')}`;
}

/** ข้อความหลายบรรทัด + ลิงก์ https กดได้ */
export function RichText({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return (
    <div className="whitespace-pre-line break-words text-[15px] leading-relaxed text-slate-100">
      {parts.map((p, i) =>
        /^https?:\/\//.test(p) ? (
          <a key={i} href={p} target="_blank" rel="noreferrer" className="text-sky-300 underline hover:text-sky-200">
            {p}
          </a>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </div>
  );
}

const TONE = {
  info: { pill: 'border-sky-300/60 bg-slate-950/90 text-sky-100', dot: 'bg-sky-300', tag: 'bg-sky-400 text-slate-950' },
  warn: { pill: 'border-amber-300/70 bg-slate-950/92 text-amber-100', dot: 'bg-amber-300', tag: 'bg-amber-400 text-slate-950' },
};

/** หน้าต่างอ่านประกาศเต็ม */
export function AnnounceDialog({ a, now, onClose, closeLabel }: { a: Announcement; now: number; onClose: () => void; closeLabel?: string }) {
  const tone = TONE[a.tone ?? 'info'];
  const cd = a.countdown ? countdownText(a.countdown, now) : null;
  return createPortal(
    <div data-announce-dialog className="fixed inset-0 z-[900] flex items-center justify-center bg-black/65 p-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" className="hud-panel flex max-h-full w-full max-w-xl flex-col gap-4 overflow-y-auto rounded-xl p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-3">
          <span className={`mt-1 shrink-0 rounded px-2 py-0.5 text-[11px] font-black ${tone.tag}`}>{t('ประกาศ')}</span>
          <h2 className="flex-1 text-xl font-bold">{pick(a.title)}</h2>
        </div>
        {a.countdown && (
          <div className="rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm">
            <span className="text-slate-300">{thaiTime(a.countdown)}</span>
            {cd && <span className="ml-2 font-black text-amber-200 tabular-nums">{cd}</span>}
          </div>
        )}
        <RichText text={pick(a.body)} />
        <div className="flex justify-end">
          <button type="button" className={BTN.primary} onClick={onClose}>
            {closeLabel ?? t('รับทราบ')}
          </button>
        </div>
      </div>
    </div>,
    portalRoot(),
  );
}

/** ป๊อปอัปตอนเปิดแอป: ประกาศที่ยังไม่เคยกดรับทราบ ทีละอัน */
export function AnnouncePopup() {
  const { items, now } = useAnnounce();
  const [seen, setSeen] = useState(seenPopups);
  const a = items.find((x) => x.popup && !seen.includes(x.id));
  if (!a) return null;
  return (
    <AnnounceDialog
      a={a}
      now={now}
      onClose={() => {
        markPopupSeen(a.id);
        setSeen(seenPopups());
      }}
    />
  );
}

/**
 * แถบประกาศ: นอกเกม = แถบบนสุดกลางจอ (ประกาศที่ติ๊ก "แถบบน") · ระหว่างดวล = แถบเล็ก (ติ๊ก "ในเกม" + แจ้งเมื่อเริ่มปิดปรับปรุงกลางเกม)
 * หลายประกาศ = สลับทุก 8 วิ · ✕ = ซ่อนจนเปิดแอปครั้งหน้า · แตะ = อ่านเต็ม
 */
export function AnnounceBar({ inGame = false }: { inGame?: boolean }) {
  const { items, now, maintenance } = useAnnounce();
  const [, setHidden] = useState(0);
  const [open, setOpen] = useState<Announcement | null>(null);
  const list: Announcement[] = items.filter((a) => (inGame ? a.inGame : a.bar) && !hiddenBars.has(a.id));
  // เริ่มปิดปรับปรุงระหว่างดวล: เล่นจบเกมนี้ได้ แต่แจ้งไว้
  if (inGame && maintenance && !hiddenBars.has('~maint')) list.unshift(maintAsItem(maintenance));
  if (list.length === 0) return open ? <AnnounceDialog a={open} now={now} onClose={() => setOpen(null)} /> : null;
  const a = list[Math.floor(now / 8000) % list.length]!;
  const tone = TONE[a.tone ?? 'info'];
  const cd = a.countdown ? countdownText(a.countdown, now) : null;
  const pos = inGame ? 'top-1 max-w-[46%] py-0.5 text-[11px]' : 'top-1.5 max-w-[min(70%,760px)] py-1 text-xs';
  return (
    <>
      <div data-announce-bar className={`fixed left-1/2 z-[55] flex -translate-x-1/2 items-center gap-2 rounded-full border pr-1 pl-3 shadow-lg backdrop-blur-sm ${pos} ${tone.pill}`}>
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${tone.dot}`} />
        <button type="button" className="min-w-0 truncate text-left font-bold hover:underline" onClick={() => setOpen(a)}>
          {pick(a.title)}
        </button>
        {cd && <span className="shrink-0 font-black tabular-nums opacity-90">{cd}</span>}
        {list.length > 1 && <span className="shrink-0 text-[10px] opacity-60">{list.indexOf(a) + 1}/{list.length}</span>}
        <button
          type="button"
          title={t('ซ่อนประกาศนี้')}
          className="shrink-0 rounded-full px-1.5 text-slate-400 hover:text-white"
          onClick={() => {
            hiddenBars.add(a.id);
            setHidden((n) => n + 1);
          }}
        >
          ✕
        </button>
      </div>
      {open && <AnnounceDialog a={open} now={now} onClose={() => setOpen(null)} />}
    </>
  );
}

function maintAsItem(m: Maintenance): Announcement {
  return {
    id: '~maint',
    tone: 'warn',
    inGame: true,
    title: { th: 'เริ่มปิดปรับปรุงแล้ว · เล่นเกมนี้ต่อจนจบได้', en: 'Maintenance has started · you can finish this match' },
    body: m.body,
  };
}

/** หน้าปิดปรับปรุง: แทนทั้งแอป (ยกเว้นกำลังดวลอยู่ = เล่นจบก่อน · เครื่องแอดมินผ่านได้) */
export function MaintenanceScreen({ m }: { m: Maintenance }) {
  const { now } = useAnnounce();
  const [busy, setBusy] = useState(false);
  const cd = m.end ? countdownText(m.end, now) : null;
  return (
    <div data-maintenance className="fixed inset-0 z-[300] flex items-center justify-center overflow-y-auto bg-[radial-gradient(ellipse_at_top,#1e293b_0%,#020617_70%)] p-6">
      <div className="hud-panel flex w-full max-w-xl flex-col items-center gap-4 rounded-2xl p-7 text-center">
        <div className="rounded-full bg-amber-400/15 px-3 py-0.5 text-xs font-black text-amber-300">{t('ปิดปรับปรุง')}</div>
        <h1 className="text-2xl font-black text-white">{pick(m.title)}</h1>
        <div className="w-full text-left">
          <RichText text={pick(m.body)} />
        </div>
        {m.end && (
          <div className="rounded-lg border border-white/10 bg-black/30 px-4 py-2 text-sm">
            <div className="text-slate-300">{t('คาดว่าเปิดอีกครั้ง {time}', { time: thaiTime(m.end) })}</div>
            {cd && <div className="mt-1 text-lg font-black text-amber-200 tabular-nums">{cd}</div>}
          </div>
        )}
        <button
          type="button"
          className={BTN.secondary}
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void refreshAnnounce().finally(() => setBusy(false));
          }}
        >
          {t('ตรวจอีกครั้ง')}
        </button>
      </div>
    </div>
  );
}

/**
 * ป้ายประกาศในเกม (หน้าเว็บ): ป๊อปอัปตอนเปิดแอป · แถบบนสุดทุกหน้า (นอกเกม) · แถบเล็กระหว่างดวล · หน้าปิดปรับปรุง
 * ข้อมูลจาก client.ts (เซิร์ฟเวอร์ /api/announce) · เจ้าของโปรเจกต์แก้ที่หน้าแอดมิน ?admin=announce
 */
import { useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import { BTN } from '../components/Modal';
import { portalRoot } from '../portal';
import { lang, t } from '../i18n';
import { Icon } from '../components/Icon';
import { TickerText } from './Ticker';
import { markPopupSeen, pick, refreshAnnounce, seenPopups, serverNow, useAnnounce } from './client';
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
  info: { tag: 'bg-sky-400 text-slate-950' },
  warn: { tag: 'bg-amber-400 text-slate-950' },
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

/** ระหว่างดวล: วิ่งกี่รอบแล้วเก็บป้าย (ไม่บังมือคู่แข่งตลอดเกม) · กลับมาอีกทุกกี่นาที */
const GAME_PASSES = 2;
const GAME_REST_MS = 4 * 60 * 1000;

/**
 * ป้ายประกาศแบบป้ายวิ่ง (Ticker.tsx): นอกเกม = บนสุดของจอ วนตลอด · ระหว่างดวล = วิ่ง GAME_PASSES รอบแล้วหายไปพัก
 * หลายประกาศ = ขึ้นทีละอันเมื่ออันก่อนวิ่งจบ · ✕ = ซ่อนจนเปิดแอปครั้งหน้า · แตะ = อ่านเต็ม
 */
export function AnnounceBar({ place = 'page' }: { place?: 'home' | 'page' | 'game' }) {
  const { items, now, maintenance } = useAnnounce();
  const inGame = place === 'game';
  const [, setHidden] = useState(0);
  const [open, setOpen] = useState<Announcement | null>(null);
  const [turn, setTurn] = useState(0);
  const [restUntil, setRestUntil] = useState(0);
  const list: Announcement[] = items.filter((a) => (inGame ? a.inGame : a.bar) && !hiddenBars.has(a.id));
  // เริ่มปิดปรับปรุงระหว่างดวล: เล่นจบเกมนี้ได้ แต่แจ้งไว้
  if (inGame && maintenance && !hiddenBars.has('~maint')) list.unshift(maintAsItem(maintenance));
  const n = list.length;
  const onDone = useCallback(() => {
    setTurn((x) => {
      if (inGame && (x + 1) % (n * GAME_PASSES) === 0) setRestUntil(serverNow() + GAME_REST_MS);
      return x + 1;
    });
  }, [inGame, n]);
  const dialog = open && <AnnounceDialog a={open} now={now} onClose={() => setOpen(null)} />;
  if (n === 0 || (inGame && now < restUntil)) return dialog;
  const a = list[turn % n]!;
  const cd = a.countdown ? countdownText(a.countdown, now) : null;
  return (
    <>
      <div data-announce-bar className={`ann-bar ann-${a.tone ?? 'info'} ann-at-${place}`}>
        <span className="ann-frame" />
        <span className="ann-gem">
          <Icon name="megaphone" />
        </span>
        <button type="button" className="ann-channel ann-main" title={t('แตะเพื่ออ่านประกาศ')} onClick={() => setOpen(a)}>
          <TickerText key={a.id} a={a} onDone={onDone} />
        </button>
        {cd && <span className="ann-channel ann-time">{cd}</span>}
        <button
          type="button"
          title={t('ซ่อนประกาศนี้')}
          className="ann-close"
          onClick={() => {
            hiddenBars.add(a.id);
            setHidden((x) => x + 1);
          }}
        >
          <Icon name="close" />
        </button>
      </div>
      {dialog}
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

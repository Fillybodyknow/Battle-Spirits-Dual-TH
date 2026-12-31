/**
 * แจ้งปัญหา / ข้อเสนอแนะ → `POST /api/report` (server/report.ts) → ห้อง Forum ใน Discord
 * URL ของ webhook อยู่ฝั่งเซิร์ฟเวอร์เท่านั้น ห้ามใส่ใน VITE_* (ค่าพวกนั้นอยู่ในไฟล์หน้าเว็บที่ทุกคนเปิดดูได้)
 * ในเกม: แนบไฟล์สถานะเกม (game-state.json) ให้เปิดกระดานเดียวกันซ้ำได้
 */
import { useState } from 'react';
import { portalRoot } from '../portal';
import { createPortal } from 'react-dom';
import { WIRE_VERSION, showVersion } from '../changelog';
import { playerId, useAccount } from '../account/account';
import { formatEvent } from '../format';
import { useGame } from '../store';
import { siteApi } from '../online/server';
import { Icon } from './Icon';
import { BTN, Modal } from './Modal';
import { t } from '../i18n';
import { clearCrash, crashText, recentCrash } from '../crash';

const ALL_CATEGORIES = ['แจ้งบั๊ก', 'การ์ดทำงานผิด', 'ข้อเสนอแนะ'] as const;
type Category = (typeof ALL_CATEGORIES)[number];
const KIND: Record<Category, 'bug' | 'card' | 'idea'> = { 'แจ้งบั๊ก': 'bug', 'การ์ดทำงานผิด': 'card', 'ข้อเสนอแนะ': 'idea' };
const HINT: Record<Category, string> = {
  'แจ้งบั๊ก': t('หน้าเว็บค้าง / กดไม่ได้ / ภาพผิดปกติ / ออนไลน์หลุด'),
  'การ์ดทำงานผิด': t('เอฟเฟกต์ไม่ทำงาน / ทำงานไม่ตรงข้อความการ์ด'),
  'ข้อเสนอแนะ': t('อยากให้เพิ่มหรือปรับอะไร'),
};

const isMobile = () => /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
const MAX_TEXT = 1500;
/** ส่งได้ครั้งละห่างกันเท่านี้ต่อเครื่อง (ms) */
const COOLDOWN = 60_000;
const LAST_KEY = 'bs-report-at';

function lastSent(): number {
  try {
    return Number(localStorage.getItem(LAST_KEY)) || 0;
  } catch {
    return 0;
  }
}

type GameSnap = { json: string; summary: string; at: number };
/** เกมล่าสุดที่ออกมาแล้ว (แจ้งปัญหาจากหน้าหลัก) · เก็บในเครื่องด้วย เผื่อผู้เล่นรีเฟรชหน้าก่อนแจ้ง */
const LAST_GAME_KEY = 'bs-last-game';
/** แนบเกมล่าสุดได้ภายในเวลานี้หลังออกจากเกม */
const LAST_GAME_MAX_AGE = 3 * 60 * 60_000;
let lastGame: GameSnap | null = null;
function loadLastGame(): GameSnap | null {
  if (!lastGame) {
    try {
      const raw = localStorage.getItem(LAST_GAME_KEY);
      if (raw) lastGame = JSON.parse(raw) as GameSnap;
    } catch {
      /* อ่านไม่ได้ = ไม่มี */
    }
  }
  return lastGame && Date.now() - lastGame.at < LAST_GAME_MAX_AGE ? lastGame : null;
}
// ออกจากหน้าเกม (จบ / กลับหน้าหลัก): จำสถานะเกมตอนนั้นไว้
useGame.subscribe((g, prev) => {
  if (prev.screen !== 'game' || g.screen === 'game' || prev.replay) return;
  const a = gameAttachment(prev);
  if (!a) return;
  lastGame = { ...a, at: Date.now() };
  try {
    localStorage.setItem(LAST_GAME_KEY, JSON.stringify(lastGame));
  } catch {
    /* เก็บไม่ได้ (เต็ม) ก็ยังมีในหน่วยความจำ */
  }
});

/** ข้อมูลเกมสำหรับแนบ (สถานะ + บันทึกเกมล่าสุด) · ไม่ระบุ = เกมที่กำลังเล่น */
function gameAttachment(g = useGame.getState()): { json: string; summary: string } | null {
  if (g.screen !== 'game') return null;
  const s = g.state;
  const mode = g.replay ? 'Replay' : g.online ? `ออนไลน์ ${g.online.code} (${g.online.me}${g.online.spectator ? ' ผู้ชม' : ''})` : g.botSeat ? 'ดวลกับบอท' : 'เครื่องเดียว';
  const log = s.log
    .slice(-80)
    .map((e) => formatEvent(e, s))
    .filter((x): x is string => !!x);
  const json = JSON.stringify({ version: WIRE_VERSION, at: new Date().toISOString(), mode, state: s }, null, 0);
  const summary = `${mode} · เทิร์น ${s.turn} · ${s.phase} · ตาของ ${s.turnPlayer}`;
  return { json: json + '\n', summary: summary + (log.length ? `\n\nบันทึกล่าสุด:\n${log.slice(-12).join('\n')}` : '') };
}

/** "5 นาทีที่แล้ว" · ui = ข้อความบนหน้าจอ (แปลตามภาษา) · ไม่ใช่ = ข้อความที่ส่งเข้า Discord (ไทยเสมอ) */
function agoText(at: number, ui = false): string {
  const m = Math.max(0, Math.round((Date.now() - at) / 60_000));
  if (ui) return m < 1 ? t('เมื่อสักครู่') : m < 60 ? t('{n} นาทีที่แล้ว', { n: m }) : t('{n} ชั่วโมงที่แล้ว', { n: Math.round(m / 60) });
  return m < 1 ? 'เมื่อสักครู่' : m < 60 ? `${m} นาทีที่แล้ว` : `${Math.round(m / 60)} ชั่วโมงที่แล้ว`;
}

/** ข้อมูลแจ้งปัญหาแบบข้อความ (ปุ่ม "คัดลอกข้อมูลแจ้งปัญหา": ไว้วางในโพสต์ที่ผู้เล่นตั้งเองใน Discord พร้อมรูป/คลิป) */
function reportInfoText(): string {
  const user = useAccount.getState().user;
  const g = useGame.getState();
  const game = gameAttachment() ?? loadLastGame();
  return [
    `เวอร์ชัน: ${showVersion(WIRE_VERSION)}`,
    `ผู้เล่น: ${g.playerName || '-'}${user ? ` · ID ${playerId(user.uid)}` : ''}`,
    `อุปกรณ์: ${navigator.userAgent} · จอ ${window.innerWidth}×${window.innerHeight}`,
    ...(game ? [`เกม: ${game.summary.split('\n')[0]}`] : []),
  ].join('\n');
}

async function sendReport(category: Category, text: string, attachGame: boolean): Promise<void> {
  const user = useAccount.getState().user;
  const name = useGame.getState().playerName;
  // ในเกม = เกมตอนนี้ · หน้าอื่น = เกมล่าสุดที่เพิ่งออกมา
  const game = attachGame ? (gameAttachment() ?? loadLastGame()) : null;
  // หน้าจอเพิ่งพัง (CrashGuard): แนบรายละเอียดข้อผิดพลาดเป็น crash.txt เสมอ
  const crash = recentCrash();
  const form = new FormData();
  form.append(
    'report',
    JSON.stringify({
      kind: KIND[category],
      text: text.slice(0, MAX_TEXT),
      player: `${name || '-'}${user ? ` · ID ${playerId(user.uid)}` : ''}`,
      version: showVersion(WIRE_VERSION),
      device: `${navigator.userAgent.slice(0, 200)}\nจอ ${window.innerWidth}×${window.innerHeight}`,
      crash: crash ? `${crash.message}\n(หน้า ${crash.screen} · ${agoText(crash.at)})` : '',
      game: game ? ('at' in game ? `(เกมล่าสุด ${agoText((game as GameSnap).at)})\n` : '') + game.summary : '',
      mobile: isMobile(),
      online: !!useGame.getState().online,
    }),
  );
  if (game) form.append('game', new Blob([game.json], { type: 'application/json' }), 'game-state.json');
  if (crash) form.append('crash', new Blob([crashText(crash)], { type: 'text/plain' }), 'crash.txt');
  const res = await fetch(siteApi('report'), { method: 'POST', body: form });
  if (res.status === 429) throw new Error(t('ส่งถี่เกินไป รอสักครู่'));
  if (!res.ok) throw new Error(t('เซิร์ฟเวอร์ตอบ {status}', { status: res.status }));
  if (crash) clearCrash();
  try {
    localStorage.setItem(LAST_KEY, String(Date.now()));
  } catch {
    /* จำไม่ได้ก็ไม่เป็นไร */
  }
}

/** หน้าต่างแจ้งปัญหา */
export function ReportDialog({ onClose }: { onClose: () => void }) {
  const inGame = useGame((s) => s.screen === 'game');
  // หน้าอื่น: เกมล่าสุดที่เพิ่งออกมา (แนบได้)
  const [last] = useState(() => (inGame ? null : loadLastGame()));
  const canAttach = inGame || !!last;
  const [category, setCategory] = useState<Category>(() => {
    const want: Category = inGame && !recentCrash() ? 'การ์ดทำงานผิด' : 'แจ้งบั๊ก';
    return want;
  });
  const [text, setText] = useState('');
  const [attach, setAttach] = useState(canAttach);
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);
  const [crashed] = useState(() => !!recentCrash());
  const copyInfo = async () => {
    try {
      await navigator.clipboard.writeText(reportInfoText());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setStatus('error');
      setErr(t('คัดลอกไม่ได้ (เบราว์เซอร์ไม่อนุญาต)'));
    }
  };
  const wait = Math.ceil((COOLDOWN - (Date.now() - lastSent())) / 1000);
  const send = async () => {
    if (wait > 0) {
      setStatus('error');
      setErr(t('ส่งได้อีกครั้งใน {n} วินาที', { n: wait }));
      return;
    }
    setStatus('sending');
    try {
      await sendReport(category, text.trim(), attach && canAttach);
      setStatus('sent');
    } catch (e) {
      setStatus('error');
      setErr(t('ส่งไม่สำเร็จ ({error}) · ลองใหม่อีกครั้ง หรือแจ้งใน Discord โดยตรง', { error: (e as Error).message }));
    }
  };
  if (status === 'sent') {
    return (
      <Modal front title={t('ส่งเรื่องแล้ว ขอบคุณครับ')} onClose={onClose}>
        <p className="text-sm text-slate-300">{t('เรื่องนี้ขึ้นในห้อง "{room}" ใน Discord ของเกมแล้ว ถ้าอยากติดตามหรือคุยเพิ่ม เข้าไปที่ Discord ได้เลย', { room: t(category) })}</p>
        <div className="flex justify-end">
          <button type="button" className={BTN.primary} onClick={onClose}>
            {t('ปิด')}
          </button>
        </div>
      </Modal>
    );
  }
  return (
    <Modal front title={t('แจ้งปัญหา / ข้อเสนอแนะ')} subtitle={t('ส่งเข้าห้องแจ้งปัญหาใน Discord ของเกม')} onClose={onClose}>
      <div className="flex flex-wrap gap-2">
        {ALL_CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCategory(c)}
            className={`rounded-full border px-3 py-1 text-sm font-bold transition ${
              category === c ? 'border-amber-300 bg-amber-400/20 text-amber-100' : 'border-white/20 bg-black/30 text-slate-300 hover:border-white/40'
            }`}
          >
            {t(c)}
          </button>
        ))}
      </div>
      <div className="-mt-2 text-xs text-slate-400">{HINT[category]}</div>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value.slice(0, MAX_TEXT))}
        rows={6}
        autoFocus
        placeholder={category === 'การ์ดทำงานผิด' ? t('การ์ดใบไหน ทำอะไรอยู่ แล้วผลที่ได้ต่างจากที่ควรเป็นยังไง') : t('เล่าสิ่งที่เจอ ทำอะไรอยู่ตอนนั้น')}
        className="w-full resize-none rounded-lg border border-white/15 bg-slate-950/70 p-3 text-sm text-slate-100 outline-none focus:border-sky-400"
      />
      <div className="flex items-center justify-between text-xs text-slate-400">
        {canAttach ? (
          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-200">
            <input type="checkbox" checked={attach} onChange={(e) => setAttach(e.target.checked)} />
            {inGame ? t('แนบสถานะเกมตอนนี้ (ช่วยให้แก้บั๊กได้เร็ว)') : t('แนบสถานะเกมล่าสุด (ออกจากเกม {ago})', { ago: agoText(last!.at, true) })}
          </label>
        ) : (
          <span />
        )}
        <span>
          {text.length}/{MAX_TEXT}
        </span>
      </div>
      <p className="text-xs text-slate-500">{canAttach && attach ? t('ข้อมูลที่ส่งไปด้วย: ชื่อผู้เล่น, Player ID, เวอร์ชันแอป, ชนิดเบราว์เซอร์และขนาดจอ, สถานะเกมและบันทึกเกมล่าสุด') : t('ข้อมูลที่ส่งไปด้วย: ชื่อผู้เล่น, Player ID, เวอร์ชันแอป, ชนิดเบราว์เซอร์และขนาดจอ')}</p>
      {crashed && <p className="text-xs text-amber-200/80">{t('แนบรายละเอียดข้อผิดพลาดของหน้าจอที่เพิ่งเกิดไปด้วย')}</p>}
      {status === 'error' && <p className="text-sm text-rose-300">{err}</p>}
      <div className="flex items-center justify-end gap-2">
        {/* โพสต์เองใน Discord (แนบรูป/คลิปได้): คัดลอกเวอร์ชัน อุปกรณ์ Player ID ไปวาง */}
        <button type="button" className={`${BTN.secondary} mr-auto`} onClick={() => void copyInfo()} title={t('สำหรับโพสต์เองใน Discord พร้อมรูปหรือคลิป')}>
          {copied ? t('คัดลอกแล้ว ✓') : t('คัดลอกข้อมูลแจ้งปัญหา')}
        </button>
        <button type="button" className={BTN.ghost} onClick={onClose}>
          {t('ยกเลิก')}
        </button>
        <button type="button" className={BTN.primary} disabled={!text.trim() || status === 'sending'} onClick={() => void send()}>
          {status === 'sending' ? t('กำลังส่ง…') : t('ส่ง')}
        </button>
      </div>
    </Modal>
  );
}

/** ปุ่มแจ้งปัญหา */
export function ReportButton({ className, label }: { className: string; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} title={t('แจ้งปัญหา / ข้อเสนอแนะ')}>
        <Icon name="alert" className={label ? 'text-base' : undefined} />
        {label}
      </button>
      {/* portal ไป body: ปุ่มอยู่ในแถบเครื่องมือในเกม (fixed z-[45]) ถ้าไม่ย้ายออก หน้าต่างจะอยู่ใต้หน้าจั่ว/เอฟเฟกต์ */}
      {open && createPortal(<ReportDialog onClose={() => setOpen(false)} />, portalRoot())}
    </>
  );
}

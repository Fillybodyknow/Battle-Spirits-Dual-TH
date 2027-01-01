/** หน้าแอดมิน: ส่งจดหมายในเกม (ไทยล้วนเหมือน AdminAnnounce · เซิร์ฟเวอร์ = apps/server/src/mail.ts) */
import { useEffect, useMemo, useState } from 'react';
import { loadAllCards } from '@bs/cards';
import { BTN } from '../components/Modal';
import { LEVELS, type Level } from '../packs/economy';
import { cleanMail, MAIL_LIMITS, type Mail, type MailCard, type MailDraft, type MailReward } from '../packs/mail';
import { Attachments } from '../packs/MailUi';
import { SERVER_URL } from '../online/server';
import { fmt, input, label, TextPair, TimeField } from './AdminAnnounce';
import { savedAdminKey } from './client';
import { LIMITS } from './schema';

const DAY = 86_400_000;
type Sent = Omit<Mail, 'state'> & { to: string | null };
type Draft = Omit<MailDraft, 'to' | 'start'> & { start?: number; to: string; all: boolean; req: string };
const blank = (): Draft => ({ title: { th: '' }, body: { th: '' }, reward: null, end: Date.now() + 30 * DAY, to: '', all: true, req: crypto.randomUUID() });

async function api<T>(method: string, body?: object, query = ''): Promise<T> {
  const res = await fetch(`${SERVER_URL}/api/mail${query}`, { method, headers: { 'x-admin-key': savedAdminKey() }, ...(body ? { body: JSON.stringify(body) } : {}) }).catch(() => null);
  if (!res) throw new Error('ต่อเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกครั้ง');
  const r = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(r.error ?? `ผิดพลาด (${res.status})`);
  return r;
}

function Num({ name, value, max, onChange }: { name: string; value?: number; max: number; onChange: (n?: number) => void }) {
  return (
    <label className="flex flex-col gap-1">
      <span className={label}>{name}</span>
      <input type="number" min={0} max={max} className={input} value={value ?? ''} onChange={(e) => onChange(Number(e.target.value) || undefined)} />
    </label>
  );
}

export function AdminMail() {
  const db = useMemo(() => loadAllCards(), []);
  const [d, setD] = useState<Draft>(blank);
  const [sent, setSent] = useState<Sent[] | null>(null);
  const [ask, setAsk] = useState<string[] | null>(null);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => api<{ mails: Sent[] }>('GET').then((r) => setSent(r.mails));
  const run = (fn: () => Promise<unknown>) => {
    setBusy(true);
    setStatus(null);
    void fn()
      .catch((e: Error) => setStatus({ ok: false, text: e.message }))
      .finally(() => setBusy(false));
  };
  useEffect(() => run(load), []);

  const edit = (p: Partial<Draft>) => (setAsk(null), setD({ ...d, ...p }));
  const r = d.reward ?? {};
  const gift = (p: Partial<MailReward>) => edit({ reward: { ...r, ...p } });
  const cards = r.cards ?? [];
  const setCard = (i: number, c: MailCard | null) => gift({ cards: c ? cards.map((x, j) => (j === i ? c : x)) : cards.filter((_, j) => j !== i) });
  const body = () => ({ ...d, to: d.all ? [] : d.to.split(/[\s,]+/).filter(Boolean) });
  const check = () =>
    run(async () => {
      const b = body();
      if (!d.all && !b.to.length) throw new Error('ใส่ Player ID ของผู้รับอย่างน้อย 1 คน');
      const bad = cleanMail(b, Date.now(), (no) => !!db.find(no));
      if (typeof bad === 'string') throw new Error(bad);
      setAsk((await api<{ to: string[] }>('POST', { ...b, check: true })).to);
    });
  const send = () =>
    run(async () => {
      await api('POST', body());
      setStatus({ ok: true, text: 'ส่งแล้ว · ผู้เล่นเห็นเมื่อเข้าหน้าหลัก (หรือภายใน 5 นาทีถ้าเปิดค้างไว้)' });
      setAsk(null);
      setD(blank());
      await load();
    });

  return (
    <section className="flex flex-col gap-3" data-admin-mail>
      <h2 className="text-lg font-bold">จดหมายในเกม</h2>
      <div className="hud-panel flex flex-col gap-3 rounded-xl p-4">
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <span className={label}>ส่งถึง</span>
          <label className="flex items-center gap-1.5">
            <input type="radio" checked={d.all} onChange={() => edit({ all: true })} /> ผู้เล่นทุกคน (รวมคนที่สมัครก่อนจดหมายหมดอายุ)
          </label>
          <label className="flex items-center gap-1.5">
            <input type="radio" data-mail-some checked={!d.all} onChange={() => edit({ all: false })} /> ระบุ Player ID
          </label>
        </div>
        {!d.all && <input className={input} data-mail-to placeholder={`เช่น 123-456-789 (หลายคนคั่นด้วยเว้นวรรค · ไม่เกิน ${MAIL_LIMITS.to} คน)`} value={d.to} onChange={(e) => edit({ to: e.target.value })} />}
        <TextPair name="หัวข้อ" value={d.title} max={LIMITS.title} onChange={(title) => edit({ title })} />
        <TextPair name="เนื้อหา" value={d.body} max={LIMITS.body} area onChange={(b) => edit({ body: b })} />
        <div className="grid gap-2 md:grid-cols-2">
          <TimeField name="เริ่มเห็น (ว่าง = ทันที)" value={d.start} onChange={(start) => edit({ start })} />
          <TimeField name={`หมดอายุ (ไม่เกิน ${MAIL_LIMITS.days} วัน)`} value={d.end || undefined} onChange={(end) => edit({ end: end ?? 0 })} />
        </div>
        <div className={label}>ของแนบ (ไม่ใส่ = จดหมายข้อความอย่างเดียว)</div>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <Num name="Eternal Coin" value={r.coins} max={MAIL_LIMITS.coins} onChange={(coins) => gift({ coins })} />
          <Num name="Seal Ticket" value={r.tickets} max={MAIL_LIMITS.tickets} onChange={(tickets) => gift({ tickets })} />
          {LEVELS.map((l: Level) => (
            <Num key={l} name={`Spirit Dust ${l}`} value={r.dust?.[l]} max={MAIL_LIMITS.dust} onChange={(n) => gift({ dust: { ...r.dust, [l]: n } })} />
          ))}
        </div>
        {cards.map((c, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <input className={`${input} max-w-44`} placeholder="รหัสการ์ด เช่น SD27-X02" value={c.cardNo} onChange={(e) => setCard(i, { ...c, cardNo: e.target.value.trim().toUpperCase() })} />
            <select className={`${input} max-w-24`} value={c.n} onChange={(e) => setCard(i, { ...c, n: Number(e.target.value) })}>
              {[1, 2, 3].map((n) => (
                <option key={n} value={n}>{n} ใบ</option>
              ))}
            </select>
            <select className={`${input} max-w-32`} value={c.foil ?? ''} onChange={(e) => setCard(i, { cardNo: c.cardNo, n: c.n, ...(e.target.value ? { foil: e.target.value as 'white' | 'rainbow' } : {}) })}>
              <option value="">ธรรมดา</option>
              <option value="white">ฟอยขาว</option>
              <option value="rainbow">ฟอยรุ้ง</option>
            </select>
            <span className="min-w-0 flex-1 truncate text-sm text-slate-300">{db.find(c.cardNo)?.name ?? (c.cardNo ? 'ไม่มีการ์ดรหัสนี้' : '')}</span>
            <button type="button" className="rounded px-2 text-rose-300 hover:bg-rose-500/15" onClick={() => setCard(i, null)}>ลบ</button>
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={BTN.ghost} disabled={cards.length >= MAIL_LIMITS.cards} onClick={() => gift({ cards: [...cards, { cardNo: '', n: 1 }] })}>+ แนบการ์ด</button>
          <span data-mail-status className={`flex-1 text-sm ${status?.ok ? 'text-lime-300' : 'text-rose-300'}`}>{status?.text}</span>
          {!ask && <button type="button" data-mail-check className={BTN.primary} disabled={busy} onClick={check}>ตรวจก่อนส่ง</button>}
        </div>
        {ask && (
          <div className="flex flex-col gap-3 rounded-lg border border-amber-300/50 bg-amber-500/10 p-3">
            <div className="text-sm font-bold text-amber-100">ส่งถึง {ask.length ? ask.join(' , ') : 'ผู้เล่นทุกคน'} · ส่งแล้วแก้ไม่ได้ (ลบได้)</div>
            {d.reward && Object.keys(d.reward).length > 0 && <Attachments r={d.reward} got={false} />}
            <div className="flex justify-end gap-2">
              <button type="button" className={BTN.ghost} disabled={busy} onClick={() => setAsk(null)}>กลับไปแก้</button>
              <button type="button" data-mail-send className={BTN.primary} disabled={busy} onClick={send}>ส่งจดหมาย</button>
            </div>
          </div>
        )}
      </div>
      {sent?.map((m) => (
        <div key={m.id} className="hud-panel flex items-center gap-3 rounded-xl px-4 py-2 text-sm">
          <span className="rounded bg-white/10 px-2 py-0.5 text-xs">{Date.now() < m.at ? 'รอเริ่ม' : Date.now() >= m.end ? 'หมดอายุแล้ว' : 'ส่งอยู่'}</span>
          <span className="min-w-0 flex-1 truncate"><b>{m.title.th}</b> <span className="text-slate-400">→ {m.to ?? 'ทุกคน'}{m.reward ? ' · มีของแนบ' : ''}</span></span>
          <span className="text-xs text-slate-400">{fmt(m.at)} – {fmt(m.end)}</span>
          <button type="button" className="rounded px-2 py-1 text-rose-300 hover:bg-rose-500/15" disabled={busy} onClick={() => confirm(`ลบ "${m.title.th}"? คนที่ยังไม่รับจะรับไม่ได้อีก`) && run(() => api('DELETE', undefined, `?id=${m.id}`).then(load))}>ลบ</button>
        </div>
      ))}
    </section>
  );
}

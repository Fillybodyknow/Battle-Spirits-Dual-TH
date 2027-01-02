/**
 * หน้าแอดมินป้ายประกาศ (?admin=announce · ไม่มีลิงก์ในแอป · ไม่ต้องล็อกอินบัญชีเกม)
 * สำหรับเจ้าของโปรเจกต์เท่านั้น = ข้อความในหน้านี้เป็นไทยล้วน (ไม่ผ่าน t())
 * รหัสแอดมิน = ANNOUNCE_ADMIN_KEY ใน Cloudflare (จำในเครื่องนี้ · เครื่องที่จำรหัสไว้ผ่านหน้าปิดปรับปรุงได้)
 * เวลาในช่องกรอก = เวลาของเครื่องนี้ (เครื่องเจ้าของโปรเจกต์อยู่ไทย)
 */
import { useEffect, useState } from 'react';
import { BTN } from '../components/Modal';
import { forgetAdminKey, localAnnounce, refreshAnnounce, savedAdminKey, saveAnnounce, useAnnounce, verifyAdminKey } from './client';
import { SERVER_URL } from '../online/server';
import { AdminMail } from './AdminMail';
import { AdminStats } from './AdminStats';
import { AnnounceDialog, MaintenanceScreen, countdownText } from './AnnounceUi';
import { LIMITS, type Announcement, type AnnounceDoc, type Maintenance, type Text2 } from './schema';

export const input = 'w-full rounded-md border border-white/15 bg-black/40 px-2 py-1.5 text-sm text-white outline-none focus:border-sky-300/70';
export const label = 'text-xs font-semibold text-slate-300';

const toLocal = (ms?: number) => {
  if (!ms) return '';
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const fromLocal = (v: string) => (v ? new Date(v).getTime() : undefined);
export const fmt = (ms?: number) => (ms ? new Date(ms).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }) : '-');

function newId(items: Announcement[]): string {
  for (let i = 1; ; i++) if (!items.some((a) => a.id === `notice-${i}`)) return `notice-${i}`;
}

export function TimeField({ name, value, onChange }: { name: string; value?: number; onChange: (v?: number) => void }) {
  return (
    <label className="flex flex-col gap-1">
      <span className={label}>{name}</span>
      <div className="flex gap-1">
        <input type="datetime-local" className={input} value={toLocal(value)} onChange={(e) => onChange(fromLocal(e.target.value))} />
        {value && (
          <button type="button" className="rounded px-2 text-slate-400 hover:text-white" onClick={() => onChange(undefined)} title="ล้าง">
            ✕
          </button>
        )}
      </div>
    </label>
  );
}

export function TextPair({ name, value, onChange, area, max }: { name: string; value: Text2; onChange: (v: Text2) => void; area?: boolean; max: number }) {
  const field = (lang: 'th' | 'en') => {
    const v = (lang === 'th' ? value.th : value.en) ?? '';
    const set = (s: string) => onChange(lang === 'th' ? { ...value, th: s } : { ...value, en: s || undefined });
    return (
      <label className="flex flex-col gap-1">
        <span className={label}>
          {name} {lang === 'th' ? 'ภาษาไทย' : 'English (ไม่ใส่ = ใช้ภาษาไทย)'} <span className="text-slate-500">{v.length}/{max}</span>
        </span>
        {area ? <textarea className={`${input} min-h-28`} value={v} maxLength={max} onChange={(e) => set(e.target.value)} /> : <input className={input} value={v} maxLength={max} onChange={(e) => set(e.target.value)} />}
      </label>
    );
  };
  return (
    <div className="grid gap-2 md:grid-cols-2">
      {field('th')}
      {field('en')}
    </div>
  );
}

const MAINT_TEMPLATE: Maintenance = {
  on: true,
  start: new Date('2027-01-01T00:00:00+07:00').getTime(),
  title: { th: 'ปิดปรับปรุงชั่วคราว', en: 'Temporarily closed for maintenance' },
  body: {
    th: 'Battle Eternal Duel ปิดปรับปรุงเพื่อย้ายเซิร์ฟเวอร์ฐานข้อมูลไประบบใหม่\nคาดว่าเปิดอีกครั้งไม่เกินเดือนกุมภาพันธ์ 2027 · ติดตามประกาศวันเปิดได้ที่ห้องประกาศใน Discord',
    en: 'Battle Eternal Duel is closed while we move to a new database server.\nWe expect to reopen by February 2027 · follow the announcements channel on Discord for the reopening date.',
  },
};

export default function AdminAnnounce() {
  const [key, setKey] = useState(savedAdminKey);
  const [keyInput, setKeyInput] = useState('');
  const [keyErr, setKeyErr] = useState<string | null>(null);
  const { doc, now, loaded } = useAnnounce();
  const [draft, setDraft] = useState<Omit<AnnounceDoc, 'updated'> | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState<Announcement | 'maint' | null>(null);

  useEffect(() => {
    void refreshAnnounce();
  }, []);
  // โหลดครั้งแรก = ใช้ข้อมูลบนเซิร์ฟเวอร์เป็นร่าง
  useEffect(() => {
    if (loaded && !draft) setDraft({ items: doc.items, maintenance: doc.maintenance });
  }, [loaded, doc, draft]);

  if (!key) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-slate-950 p-6">
        <form
          className="hud-panel flex w-full max-w-sm flex-col gap-3 rounded-xl p-5"
          onSubmit={(e) => {
            e.preventDefault();
            setKeyErr(null);
            void verifyAdminKey(keyInput.trim()).then((err) => (err ? setKeyErr(err) : setKey(keyInput.trim())));
          }}
        >
          <h1 className="text-lg font-black">ป้ายประกาศ · แอดมิน</h1>
          {localAnnounce && <div className="text-xs text-amber-300">โหมดทดสอบในเครื่อง: บันทึกลงเครื่องนี้เท่านั้น</div>}
          <input type="password" className={input} placeholder="รหัสแอดมิน (ANNOUNCE_ADMIN_KEY)" value={keyInput} onChange={(e) => setKeyInput(e.target.value)} autoFocus />
          {keyErr && <div className="text-sm text-rose-300">{keyErr}</div>}
          <button type="submit" className={BTN.primary}>
            เข้าสู่ระบบ
          </button>
        </form>
      </div>
    );
  }

  if (!draft) return <div className="fixed inset-0 flex items-center justify-center bg-slate-950 text-slate-300">กำลังโหลด…</div>;

  const setItem = (i: number, a: Announcement) => setDraft({ ...draft, items: draft.items.map((x, j) => (j === i ? a : x)) });
  const move = (i: number, d: number) => {
    const items = [...draft.items];
    const [x] = items.splice(i, 1);
    items.splice(Math.max(0, Math.min(items.length, i + d)), 0, x!);
    setDraft({ ...draft, items });
  };
  const m = draft.maintenance;
  const dirty = JSON.stringify({ items: doc.items, maintenance: doc.maintenance }) !== JSON.stringify(draft);
  const live = (a: { start?: number; end?: number }) => (a.start && now < a.start ? `รอเริ่ม ${fmt(a.start)}` : a.end && now >= a.end ? 'หมดอายุแล้ว' : 'กำลังแสดง');

  return (
    <div className="fixed inset-0 overflow-y-auto bg-slate-950 text-slate-100">
      <div className="mx-auto flex max-w-4xl flex-col gap-5 p-5 pb-24">
        <header className="flex flex-wrap items-center gap-3">
          <h1 className="flex-1 text-xl font-black">ป้ายประกาศในเกม · แอดมิน</h1>
          <span className="text-xs text-slate-400">บันทึกล่าสุด {fmt(doc.updated)}</span>
          <a href="./" className={BTN.ghost}>
            ไปหน้าเกม
          </a>
          <button
            type="button"
            className={BTN.ghost}
            onClick={() => {
              forgetAdminKey();
              setKey('');
            }}
          >
            ออกจากระบบ
          </button>
        </header>
        {localAnnounce && <div className="rounded-lg border border-amber-300/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">โหมดทดสอบในเครื่อง (dev server / ?online=local): บันทึกลงเครื่องนี้เท่านั้น ไม่ขึ้นเว็บจริง</div>}

        {/* ---------------- ประกาศ ---------------- */}
        <section className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <h2 className="flex-1 text-lg font-bold">ประกาศ ({draft.items.length}/{LIMITS.items})</h2>
            <button
              type="button"
              className={BTN.secondary}
              disabled={draft.items.length >= LIMITS.items}
              onClick={() => setDraft({ ...draft, items: [...draft.items, { id: newId(draft.items), title: { th: '' }, body: { th: '' }, popup: true, bar: true }] })}
            >
              + เพิ่มประกาศ
            </button>
          </div>
          {draft.items.length === 0 && <div className="text-sm text-slate-400">ยังไม่มีประกาศ</div>}
          {draft.items.map((a, i) => (
            <div key={i} className="hud-panel flex flex-col gap-3 rounded-xl p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-white/10 px-2 py-0.5 text-xs">{live(a)}</span>
                <label className="flex items-center gap-1 text-xs text-slate-300">
                  รหัส
                  <input className={`${input} w-44`} value={a.id} onChange={(e) => setItem(i, { ...a, id: e.target.value.toLowerCase() })} />
                </label>
                <span className="text-[11px] text-slate-500">(เปลี่ยนรหัส = ป๊อปอัปเด้งใหม่กับทุกคน)</span>
                <span className="flex-1" />
                <button type="button" className={BTN.ghost} onClick={() => move(i, -1)} disabled={i === 0}>
                  ↑
                </button>
                <button type="button" className={BTN.ghost} onClick={() => move(i, 1)} disabled={i === draft.items.length - 1}>
                  ↓
                </button>
                <button type="button" className={BTN.ghost} onClick={() => setPreview(a)}>
                  ดูตัวอย่าง
                </button>
                <button type="button" className="rounded-lg px-3 py-2 text-sm text-rose-300 hover:bg-rose-500/15" onClick={() => setDraft({ ...draft, items: draft.items.filter((_, j) => j !== i) })}>
                  ลบ
                </button>
              </div>
              <TextPair name="หัวข้อ" value={a.title} max={LIMITS.title} onChange={(title) => setItem(i, { ...a, title })} />
              <TextPair name="เนื้อหา" value={a.body} max={LIMITS.body} area onChange={(body) => setItem(i, { ...a, body })} />
              <div className="flex flex-wrap gap-4 text-sm">
                {(
                  [
                    ['popup', 'ป๊อปอัปตอนเปิดแอป (ครั้งเดียวต่อเครื่อง)'],
                    ['bar', 'แถบบนสุด (นอกเกม)'],
                    ['inGame', 'แถบเล็กระหว่างดวล'],
                  ] as const
                ).map(([k, name]) => (
                  <label key={k} className="flex items-center gap-1.5">
                    <input type="checkbox" checked={!!a[k]} onChange={(e) => setItem(i, { ...a, [k]: e.target.checked || undefined })} />
                    {name}
                  </label>
                ))}
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={a.tone === 'warn'} onChange={(e) => setItem(i, { ...a, tone: e.target.checked ? 'warn' : undefined })} />
                  สีเตือน (เหลือง · ขึ้นก่อน)
                </label>
              </div>
              <div className="grid gap-2 md:grid-cols-3">
                <TimeField name="เริ่มแสดง (ว่าง = ทันที)" value={a.start} onChange={(start) => setItem(i, { ...a, start })} />
                <TimeField name="หมดอายุ (ว่าง = ไม่หมด)" value={a.end} onChange={(end) => setItem(i, { ...a, end })} />
                <TimeField name="นับถอยหลังถึง (ไม่ใส่ = ไม่นับ)" value={a.countdown} onChange={(countdown) => setItem(i, { ...a, countdown })} />
              </div>
              {a.countdown && <div className="text-xs text-slate-400">ตอนนี้แสดง: {countdownText(a.countdown, now) ?? 'ถึงเวลาแล้ว (ไม่แสดงตัวนับ)'}</div>}
            </div>
          ))}
        </section>

        {/* ---------------- ปิดปรับปรุง ---------------- */}
        <section className="hud-panel flex flex-col gap-3 rounded-xl p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="flex-1 text-lg font-bold">โหมดปิดปรับปรุง</h2>
            {!m && (
              <button type="button" className={BTN.secondary} onClick={() => setDraft({ ...draft, maintenance: { ...MAINT_TEMPLATE } })}>
                ใช้แม่แบบ (ปิด 1 ม.ค. 2027 00:00)
              </button>
            )}
            {m && (
              <>
                <button type="button" className={BTN.ghost} onClick={() => setPreview('maint')}>
                  ดูตัวอย่าง
                </button>
                <button type="button" className="rounded-lg px-3 py-2 text-sm text-rose-300 hover:bg-rose-500/15" onClick={() => setDraft({ ...draft, maintenance: null })}>
                  ลบ
                </button>
              </>
            )}
          </div>
          <div className="text-xs text-slate-400">เปิดสวิตช์แล้ว ทุกเครื่องเห็นหน้าปิดปรับปรุงแทนแอปตั้งแต่เวลาเริ่ม (คนที่กำลังดวลอยู่เล่นจบเกมนั้นได้) · เครื่องนี้ (จำรหัสแอดมินไว้) ยังเข้าแอปได้ตามปกติ</div>
          {m && (
            <>
              <label className="flex items-center gap-2 text-sm font-bold">
                <input type="checkbox" checked={m.on} onChange={(e) => setDraft({ ...draft, maintenance: { ...m, on: e.target.checked } })} />
                เปิดโหมดปิดปรับปรุง
                <span className={`rounded px-2 py-0.5 text-xs ${m.on && (!m.start || now >= m.start) && (!m.end || now < m.end) ? 'bg-rose-500 text-white' : 'bg-white/10 text-slate-300'}`}>
                  {!m.on ? 'ปิดสวิตช์อยู่' : m.start && now < m.start ? `รอเริ่ม ${fmt(m.start)}` : m.end && now >= m.end ? 'หมดเวลาแล้ว' : 'มีผลอยู่ตอนนี้'}
                </span>
              </label>
              <div className="grid gap-2 md:grid-cols-2">
                <TimeField name="เริ่มปิด (ว่าง = ทันทีที่บันทึก)" value={m.start} onChange={(start) => setDraft({ ...draft, maintenance: { ...m, start } })} />
                <TimeField name="คาดว่าเปิด (แสดงนับถอยหลัง · ถึงเวลาแล้วเปิดเอง)" value={m.end} onChange={(end) => setDraft({ ...draft, maintenance: { ...m, end } })} />
              </div>
              <TextPair name="หัวข้อ" value={m.title} max={LIMITS.title} onChange={(title) => setDraft({ ...draft, maintenance: { ...m, title } })} />
              <TextPair name="เนื้อหา" value={m.body} max={LIMITS.body} area onChange={(body) => setDraft({ ...draft, maintenance: { ...m, body } })} />
            </>
          )}
        </section>

        {/* ---------------- จดหมาย (เซิร์ฟเวอร์ใหม่เท่านั้น · ส่งทันที ไม่เกี่ยวกับปุ่มบันทึกด้านล่าง) ---------------- */}
        {SERVER_URL && <AdminMail />}
        {SERVER_URL && <AdminStats />}
      </div>

      {/* ---------------- บันทึก ---------------- */}
      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-white/10 bg-slate-950/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center gap-3 p-3">
          <div className="flex-1 text-sm">{status ?? (dirty ? <span className="text-amber-200">มีการแก้ไขที่ยังไม่บันทึก</span> : <span className="text-slate-400">ตรงกับบนเซิร์ฟเวอร์</span>)}</div>
          <button type="button" className={BTN.ghost} disabled={!dirty || saving} onClick={() => setDraft({ items: doc.items, maintenance: doc.maintenance })}>
            ยกเลิกการแก้ไข
          </button>
          <button
            type="button"
            className={BTN.primary}
            disabled={!dirty || saving}
            onClick={() => {
              setSaving(true);
              setStatus(null);
              void saveAnnounce(draft).then((err) => {
                setSaving(false);
                if (err) setStatus(`บันทึกไม่ได้: ${err}`);
                else {
                  setStatus('บันทึกแล้ว · ผู้เล่นเห็นภายใน 5 นาที (หรือทันทีเมื่อเปิดแอป)');
                  setDraft(null);
                }
              });
            }}
          >
            {saving ? 'กำลังบันทึก…' : 'บันทึก'}
          </button>
        </div>
      </div>

      {preview && preview !== 'maint' && <AnnounceDialog a={preview} now={now} onClose={() => setPreview(null)} closeLabel="ปิดตัวอย่าง" />}
      {preview === 'maint' && m && (
        <div className="fixed inset-0 z-[400]" onClick={() => setPreview(null)}>
          <MaintenanceScreen m={m} />
          <div className="fixed top-3 left-1/2 z-[401] -translate-x-1/2 rounded-full bg-black/80 px-4 py-1 text-sm">ตัวอย่าง · แตะเพื่อปิด</div>
        </div>
      )}
    </div>
  );
}

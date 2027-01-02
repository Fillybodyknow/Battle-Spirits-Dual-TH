/** หน้าแอดมิน: สถิติของเกม (ไทยล้วน · ตัวเลขจาก apps/server/src/stats.ts) */
import { useEffect, useMemo, useState } from 'react';
import { loadAllCards } from '@bs/cards';
import { BTN } from '../components/Modal';
import { SERVER_URL } from '../online/server';
import { dayEnd, dayOf } from '../packs/missions';
import { input, label } from './AdminAnnounce';
import { savedAdminKey } from './client';
import type { SiteStats } from './stats';

const MODE: Record<string, string> = { casual: 'Casual', ranked: 'Ranked', duel: 'Room Match' };
const REASON: Record<string, string> = { lifeZero: 'ไลฟ์หมด', deckOut: 'เด็คหมด', effectWin: 'ชนะด้วยเอฟเฟกต์', concede: 'ยอมแพ้', timeout: 'หมดเวลา / หลุด', void: 'ไม่นับผล' };
const SRC: Record<string, string> = { game: 'เล่นเกมออนไลน์', bot: 'SOLO / VS BOT', mission: 'ภารกิจรายวัน', missions: 'ภารกิจ (รับทั้งหมด)', weekly: 'ภารกิจรายสัปดาห์', login: 'Login Bonus', mail: 'จดหมาย', open: 'เปิดซอง', structure: 'Structure Deck' };
/** วันที่แบบ 2027-01-05 ↔ เลขวัน (เที่ยงวันของไทย = อยู่กลางวันนั้นเสมอ) */
const iso = (day: number) => new Date(dayEnd(day) - 12 * 3600_000).toISOString().slice(0, 10);
const dayFrom = (s: string) => dayOf(new Date(`${s}T12:00:00+07:00`).getTime());
const pct = (n: number, of: number) => (of ? `${Math.round((100 * n) / of)}%` : '-');
const num = (n: number) => n.toLocaleString('en-US');

async function load<T>(from: number, to: number, decks = false): Promise<T> {
  const res = await fetch(`${SERVER_URL}/api/stats?from=${from}&to=${to}${decks ? '&decks=1' : ''}`, { headers: { 'x-admin-key': savedAdminKey() } }).catch(() => null);
  if (!res) throw new Error('ต่อเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกครั้ง');
  const r = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(r.error ?? `ผิดพลาด (${res.status})`);
  return r;
}
function save(name: string, data: unknown) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

function Table({ title, note, head, rows }: { title: string; note?: string; head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="hud-panel flex flex-col gap-2 rounded-xl p-4">
      <h3 className="font-bold">{title}</h3>
      {note && <p className="text-xs text-slate-400">{note}</p>}
      {rows.length ? (
        <div className="max-h-96 overflow-auto">
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr>
                {head.map((h, i) => (
                  <th key={h} className={`sticky top-0 bg-slate-900 px-2 py-1 text-xs text-slate-300 ${i ? 'text-right' : 'text-left'}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-t border-white/5">
                  {r.map((c, j) => (
                    <td key={j} className={`px-2 py-1 ${j ? 'text-right' : ''}`}>
                      {typeof c === 'number' ? num(c) : c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="text-sm text-slate-400">ยังไม่มีข้อมูล</div>
      )}
    </div>
  );
}

export function AdminStats() {
  const db = useMemo(() => loadAllCards(), []);
  const [to, setTo] = useState(() => dayOf(Date.now()));
  const [from, setFrom] = useState(() => dayOf(Date.now()) - 14);
  const [s, setS] = useState<SiteStats | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const run = (fn: () => Promise<void>) => {
    setBusy(true);
    setErr('');
    void fn()
      .catch((e: Error) => setErr(e.message))
      .finally(() => setBusy(false));
  };
  const refresh = () => run(async () => setS(await load<SiteStats>(from, to)));
  useEffect(refresh, []);

  const sum = (k: 'active' | 'signups') => s?.days.reduce((n, d) => n + d[k], 0) ?? 0;
  const earned = s?.coins.filter((c) => c.src !== 'mail').reduce((n, c) => n + c.got, 0) ?? 0;
  const modeName = (k: string) => MODE[k] ?? k;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">สถิติ</h2>
      <div className="flex flex-wrap items-end gap-2">
        {([['ตั้งแต่', from, setFrom], ['ถึง', to, setTo]] as const).map(([name, v, set]) => (
          <label key={name} className="flex flex-col gap-1">
            <span className={label}>{name}</span>
            <input type="date" className={input} value={iso(v)} onChange={(e) => e.target.value && set(dayFrom(e.target.value))} />
          </label>
        ))}
        <button type="button" className={BTN.secondary} disabled={busy} onClick={refresh}>
          {busy ? 'กำลังโหลด…' : 'ดูสถิติ'}
        </button>
        <button type="button" className={BTN.ghost} disabled={!s} onClick={() => save(`stats-${iso(s!.from)}-${iso(s!.to)}.json`, s)}>
          ดาวน์โหลดตัวเลข
        </button>
        <button type="button" className={BTN.ghost} disabled={busy} onClick={() => run(async () => save(`decks-${iso(from)}-${iso(to)}.json`, await load(from, to, true)))}>
          ดาวน์โหลดเด็คทุกเกม
        </button>
      </div>
      <p className="text-xs text-slate-400">ตัดวันตี 3 เหมือนภารกิจ · ไฟล์เด็ค = เกม Casual และ Ranked ไม่มีชื่อผู้เล่น</p>
      {err && <div className="text-sm text-rose-300">{err}</div>}
      {s && (
        <>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {(
              [
                ['บัญชีทั้งหมด', num(s.users)],
                ['สมัครใหม่ช่วงนี้', num(sum('signups'))],
                ['คนเล่นเฉลี่ยต่อวัน', num(Math.round(sum('active') / Math.max(1, s.days.filter((d) => d.active).length)))],
                ['Coin ที่หาได้ ต่อคนต่อวัน', sum('active') ? num(Math.round(earned / sum('active'))) : '-'],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="hud-panel rounded-xl p-3">
                <div className="text-xs text-slate-400">{k}</div>
                <div className="text-xl font-black">{v}</div>
              </div>
            ))}
          </div>
          <Table title="รายวัน" note="คนเล่น = เข้าแอปในวันนั้น · ตัวเลขโหมด = จำนวนเกม" head={['วัน', 'สมัคร', 'คนเล่น', 'Casual', 'Ranked', 'Room Match', 'บอท']} rows={s.days.map((d) => [iso(d.day), d.signups, d.active, d.casual, d.ranked, d.duel, d.bot])} />
          <div className="grid items-start gap-3 md:grid-cols-2">
            <Table title="กลับมาเล่นอีก" note="จากคนที่สมัครในช่วงที่เลือก และสมัครมานานพอจะนับได้" head={['หลังสมัคร', 'กลับมา', 'จาก', '']} rows={s.back.map((b) => [`${b.after} วัน`, b.n, b.of, pct(b.n, b.of)])} />
            <Table title="เกมจบอย่างไร" head={['โหมด · สาเหตุ', 'เกม']} rows={s.reasons.map((r) => [`${modeName(r.kind)} · ${REASON[r.reason] ?? r.reason}`, r.n])} />
          </div>
          <Table
            title="แต่ละโหมด"
            note="ค่าเฉลี่ยและฝ่ายเริ่มก่อนชนะ นับเฉพาะเกมที่ถึงเทิร์น 3"
            head={['โหมด', 'เกม', 'จบก่อนเทิร์น 3', 'ไม่นับผล', 'เทิร์นเฉลี่ย', 'นาทีเฉลี่ย', 'เริ่มก่อนชนะ']}
            rows={s.modes.map((m) => [modeName(m.kind), m.games, m.quit, m.none, m.turns?.toFixed(1) ?? '-', m.secs ? (m.secs / 60).toFixed(1) : '-', pct(m.first, m.decided)])}
          />
          <div className="grid items-start gap-3 md:grid-cols-2">
            <Table title="Eternal Coin" head={['ที่มา / ใช้กับ', 'ได้', 'ใช้', 'ครั้ง', 'คน']} rows={s.coins.map((c) => [SRC[c.src] ?? c.src, c.got, c.spent, c.n, c.users])} />
            <Table title="ซองที่เปิด" head={['กล่อง', 'ซอง', 'คน']} rows={s.packs.map((p) => [p.set ?? '-', p.packs, p.users])} />
          </div>
          <Table title="การ์ดที่คนสร้างมากที่สุด" head={['การ์ด', 'ใบ']} rows={s.crafted.map((c) => [`${db.find(c.cardNo)?.name ?? ''} ${c.cardNo}`, c.n])} />
        </>
      )}
    </section>
  );
}

/** ช่องจดหมาย (เจ้าของโปรเจกต์ 2027-01-01): ปุ่มมุมขวาบนของหน้าหลัก + หน้าต่างแบบเดียวกับภารกิจ · กติกา = mail.ts · เซิร์ฟเวอร์ = apps/server/src/mail.ts */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { create } from 'zustand';
import { pick } from '../announce/client';
import { useAccount } from '../account/account';
import { Icon } from '../components/Icon';
import { lang, t } from '../i18n';
import { serverCall } from '../online/server';
import { portalRoot } from '../portal';
import { CardArt } from '../screens/shared';
import { sfx } from '../sfx';
import { act, packsOn } from './collection';
import { claimable, removable, waiting, type Mail, type MailReward } from './mail';
import { guessRewards } from './ledger';
import { claim, GOLD, Panel, rewardParts, slant } from './MissionUi';

const TONE = '#34d399';
const useMail = create<{ uid: string | null; mails: Mail[] }>(() => ({ uid: null, mails: [] }));
let turn = 0;
/** คำสั่งจดหมายที่ส่งไปแล้วยังไม่ตอบ */
let waitingReplies = 0;
async function loadMail(): Promise<void> {
  const uid = useAccount.getState().user?.uid;
  if (!packsOn || !uid) return;
  const mine = ++turn;
  try {
    const { mails } = await serverCall<{ mails: Mail[] }>('GET', '/mail');
    // มีคำสั่งใหม่กว่า / เปลี่ยนบัญชีระหว่างรอ = คำตอบนี้เก่าแล้ว
    if (mine === turn && uid === useAccount.getState().user?.uid) useMail.setState({ uid, mails });
  } catch {
    /* ต่อไม่ได้: คงของเดิมไว้ รอบหน้าลองใหม่ */
  }
}
async function mailDo(what: 'read' | 'claim' | 'delete', ids: number[]): Promise<void> {
  const { uid, mails: was } = useMail.getState();
  turn++;
  waitingReplies++;
  // ผลขึ้นทันทีที่กด: ของแนบเข้ากระเป๋า (guessRewards) + สถานะจดหมาย
  const hit = was.filter((m) => ids.includes(m.id) && (what === 'read' ? m.state === 0 : what === 'claim' ? claimable(m) : removable(m)));
  useMail.setState({ mails: what === 'delete' ? was.filter((m) => !hit.includes(m)) : was.map((m) => (hit.includes(m) ? { ...m, state: what === 'claim' ? 2 : 1 } : m)) });
  try {
    const { mails } = await act<{ mails: Mail[] }>(what, { ids }, '/mail/', what === 'claim' ? guessRewards(hit.map((m) => m.reward!)) : undefined);
    turn++;
    // ยังมีคำสั่งหลังจากนี้รออยู่ = คำตอบนี้ยังไม่รวมผลของมัน (ใช้คำตอบสุดท้าย)
    if (waitingReplies === 1 && uid === useAccount.getState().user?.uid) useMail.setState({ mails });
  } catch (e) {
    if (waitingReplies === 1) void loadMail();
    throw e;
  } finally {
    waitingReplies--;
  }
}

const date = (ms: number) => new Date(ms).toLocaleDateString(lang === 'en' ? 'en-GB' : 'th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
function expires(end: number): string {
  const h = Math.max(1, Math.ceil((end - Date.now()) / 3600_000));
  return h >= 24 ? t('เหลือ {d} วัน', { d: Math.floor(h / 24) }) : t('เหลือ {h} ชม.', { h });
}

/** ของแนบ: เหรียญ / ตั๋ว / ผง / การ์ด */
export function Attachments({ r, got }: { r: MailReward; got: boolean }) {
  const was = useRef(got);
  return (
    <div className="relative flex flex-wrap items-end gap-x-6 gap-y-3">
      <div className={`flex flex-wrap items-end gap-x-6 gap-y-3 ${got ? 'opacity-35' : ''}`}>
        {rewardParts(r, false).map((p) => (
          <span key={p.key} className="flex flex-col items-center">
            {p.icon}
            <span className="mt-1 text-xl leading-none font-black italic">×{p.n.toLocaleString()}</span>
            <span className="mt-1 text-xs leading-none font-bold text-slate-300">{p.name}</span>
          </span>
        ))}
        {r.cards?.map((c, i) => (
          <span key={i} className="flex flex-col items-center">
            <CardArt thumb cardNo={c.cardNo} foil={c.foil ?? null} className="aspect-[0.686] h-[92px]" />
            <span className="mt-1 text-base leading-none font-black italic">×{c.n}</span>
          </span>
        ))}
      </div>
      {got && <span className={`absolute top-1/2 left-4 -translate-y-1/2 -rotate-6 border-2 border-lime-300 bg-slate-950/80 px-3 py-1 text-xl font-black tracking-widest text-lime-300 italic ${was.current ? '' : 'mis-stamp'}`}>GET</span>}
    </div>
  );
}

function MailWindow({ onClose }: { onClose: () => void }) {
  const mails = useMail((s) => s.mails);
  const [at, setAt] = useState<number | null>(mails.find(waiting)?.id ?? mails[0]?.id ?? null);
  // ฉบับที่เปิดอยู่ถูกลบ = ฉบับบนสุด
  const open = mails.find((m) => m.id === at) ?? mails[0];
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  useEffect(() => {
    // จดว่าอ่านแล้ว (ส่งไม่ได้ = ยังขึ้นว่าใหม่ เปิดครั้งหน้าจดให้)
    if (open?.state === 0) void mailDo('read', [open.id]).catch(() => {});
  }, [open?.id, open?.state]);
  const gifts = mails.filter(claimable).map((m) => m.id);
  const old = mails.filter(removable).map((m) => m.id);
  return createPortal(
    <div className="pk-fade fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/85 p-5 text-white" onClick={onClose}>
      <div data-mail-dialog role="dialog" aria-label={t('จดหมาย')} className="mis-open relative h-full max-h-[600px] w-full max-w-[1120px]" onClick={(e) => e.stopPropagation()}>
        <Panel n={28} edge={`linear-gradient(115deg, ${TONE}, rgba(148,163,184,0.3) 35%, rgba(148,163,184,0.3) 65%, ${TONE})`} style={{ height: '100%' }} className="flex flex-col bg-[#070d1f] px-7 pt-5 pb-5">
          <header className="mb-4 flex h-11 shrink-0 items-center gap-4">
            <h2 className="text-[34px] leading-none font-black tracking-wide italic" style={{ color: TONE }}>MAIL BOX</h2>
            {mails.length > 0 && <span className="mt-2 text-sm font-bold text-slate-300 tabular-nums">{t('{n} ฉบับ', { n: mails.length })}</span>}
            <button type="button" data-mail-close aria-label={t('ปิด')} onClick={onClose} className="ml-auto flex h-11 w-14 items-center justify-center bg-white/10 text-xl hover:bg-rose-600" style={slant(10)}>
              <Icon name="close" />
            </button>
          </header>

          {!open ? (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 text-slate-400">
              <Icon name="mail" className="text-7xl text-slate-600" />
              <p className="text-lg font-bold">{t('ไม่มีจดหมาย')}</p>
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 gap-5">
              <div className="flex w-[360px] shrink-0 flex-col gap-2 overflow-y-auto pr-2">
                {mails.map((m, i) => {
                  const on = m.id === open.id;
                  const wait = waiting(m);
                  return (
                    <button key={m.id} type="button" data-mail={m.id} aria-pressed={on} onClick={() => (sfx('click'), setAt(m.id))} className="mis-in block h-[74px] w-full shrink-0 text-left transition hover:brightness-125" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
                      <Panel n={12} edge={on ? TONE : 'rgba(148,163,184,0.3)'} style={{ height: '100%' }} className={`flex items-center gap-3 pr-3 pl-4 ${on ? 'bg-gradient-to-r from-emerald-900 to-slate-900' : 'bg-slate-900'}`}>
                        <span className={`relative shrink-0 text-2xl ${wait ? 'text-emerald-300' : 'text-slate-500'}`}>
                          <Icon name={m.reward ? 'gift' : 'mail'} />
                          {wait && <span className="absolute -top-1 -right-1.5 h-2.5 w-2.5 rounded-full bg-rose-500" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`block truncate text-[15px] leading-snug ${wait ? 'font-black text-white' : 'font-bold text-slate-400'}`}>{pick(m.title)}</span>
                          <span className="mt-0.5 flex justify-between text-xs text-slate-400 tabular-nums">
                            <span>{date(m.at)}</span>
                            <span className={m.end - Date.now() < 3 * 86_400_000 && wait ? 'font-bold text-rose-300' : ''}>{expires(m.end)}</span>
                          </span>
                        </span>
                      </Panel>
                    </button>
                  );
                })}
              </div>
              <article key={open.id} data-mail-open={open.id} className="pk-fade flex min-w-0 flex-1 flex-col">
                <h3 className="shrink-0 border-b border-white/15 pb-3 text-2xl leading-snug font-black">{pick(open.title)}</h3>
                <p className="min-h-0 flex-1 overflow-y-auto py-4 pr-2 text-base leading-relaxed whitespace-pre-line text-slate-200">{pick(open.body)}</p>
                {open.reward && (
                  <div className="flex max-h-[240px] shrink-0 items-end gap-5 overflow-y-auto border-t border-white/15 pt-4 pb-2">
                    <div className="min-w-0 flex-1">
                      <Attachments r={open.reward} got={open.state === 2} />
                    </div>
                    {claimable(open) && (
                      <button type="button" data-mail-claim onClick={() => claim(mailDo('claim', [open.id]))} className={`sticky bottom-0 mr-1 h-12 w-40 shrink-0 text-lg font-black disabled:opacity-50 ${GOLD}`} style={slant(14)}>
                        {t('รับ')}
                      </button>
                    )}
                  </div>
                )}
              </article>
            </div>
          )}

          {open && (
            <footer className="mt-4 flex h-12 shrink-0 items-center gap-4">
              <p className="flex-1 text-sm text-slate-400">{t('จดหมายที่หมดอายุจะหายไปพร้อมของที่ยังไม่ได้รับ')}</p>
              <button type="button" data-mail-clear disabled={!old.length} onClick={() => claim(mailDo('delete', old))} className="h-12 w-44 bg-white/10 text-base font-bold enabled:hover:bg-white/20 disabled:text-slate-500" style={slant(14)}>
                {t('ลบที่อ่านแล้ว')}
              </button>
              <button type="button" data-mail-claim-all disabled={!gifts.length} onClick={() => claim(mailDo('claim', gifts))} className={`h-12 w-56 text-lg font-black ${gifts.length ? GOLD : 'bg-white/10 text-slate-400'}`} style={slant(16)}>
                {t('รับทั้งหมด')}
              </button>
            </footer>
          )}
        </Panel>
      </div>
    </div>,
    portalRoot(),
  );
}

/** ปุ่มจดหมาย + จำนวนที่ยังไม่อ่าน/ยังไม่รับ · โหลดตอนเข้าหน้าหลัก ทุก 5 นาที และตอนกลับมาที่แท็บ */
export function MailButton({ className }: { className: string }) {
  const user = useAccount((s) => s.user?.uid);
  const { uid, mails } = useMail();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!user) return;
    if (useMail.getState().uid !== user) useMail.setState({ uid: null, mails: [] });
    void loadMail();
    const id = setInterval(() => void loadMail(), 5 * 60_000);
    const back = () => document.visibilityState === 'visible' && void loadMail();
    document.addEventListener('visibilitychange', back);
    return () => (clearInterval(id), document.removeEventListener('visibilitychange', back));
  }, [user]);
  const n = uid === user ? mails.filter(waiting).length : 0;
  return (
    <>
      <button type="button" data-mail-button onClick={() => (sfx('click'), void loadMail(), setOpen(true))} className={className} title={t('จดหมาย')}>
        <Icon name="mail" />
        {n > 0 && <span data-mail-badge className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[11px] font-black text-white ring-2 ring-slate-950">{n}</span>}
      </button>
      {open && <MailWindow onClose={() => setOpen(false)} />}
    </>
  );
}

/**
 * หน้าจอของระบบเพื่อน (online/friends.ts)
 *  - FriendsButton: ปุ่มมุมขวาบนหน้าหลัก (ตัวเลข = คำขอ + คำชวนที่ค้าง)
 *  - FriendsPanel: รายชื่อเพื่อน + สถานะ, เพิ่มด้วย Player ID, คำขอที่ค้าง · อยู่ในห้องดวล = ปุ่ม "ชวน"
 *  - FriendToasts: ป้ายคำชวนเข้าห้อง / คำขอเป็นเพื่อน (ทุกหน้านอกกระดานเกม)
 *  - AddFriendButton: ปุ่ม "+ เพื่อน" ข้างชื่อผู้เล่น (สมาชิกห้องดวล / หน้าผลการดวล / ประวัติ Casual)
 */
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { portalRoot } from '../portal';
import { sfx } from '../sfx';
import { useGame } from '../store';
import { playerId } from '../account/account';
import { AvatarImg } from './AccountDialog';
import { Icon } from './Icon';
import { askConfirm } from './ConfirmDialog';
import { t } from '../i18n';
import {
  acceptFriend,
  acceptInvite,
  addFriendById,
  declineFriend,
  dismissInvite,
  inviteFriend,
  MAX_FRIENDS,
  presenceLabel,
  removeFriend,
  sendFriendRequest,
  friendFace,
  useFriendPresence,
  useFriends,
  type FriendResult,
} from '../online/friends';

/** รูปโปรไฟล์ · ไม่มีรูป = ตัวอักษรแรกของชื่อ */
function Face({ name, avatar, className = 'h-10 w-10' }: { name: string; avatar?: string; className?: string }) {
  if (avatar) return <AvatarImg cardNo={avatar} className={`${className} shrink-0 rounded-full ring-1 ring-white/30`} />;
  return <div className={`${className} flex shrink-0 items-center justify-center rounded-full bg-slate-600 font-black text-white`}>{[...name.trim()][0]?.toUpperCase() ?? '?'}</div>;
}

/** จำนวนเรื่องที่รออยู่ (คำขอ + คำชวน) */
function usePending() {
  const requests = useFriends((s) => s.requests);
  const invites = useFriends((s) => s.invites);
  return Object.keys(requests).length + Object.keys(invites).length;
}

/** iconOnly = ไอคอนอย่างเดียว ใช้ className เป็นทรงปุ่มทั้งหมด (แถบมุมขวาบนหน้าหลัก) */
export function FriendsButton({ className = '', iconOnly = false }: { className?: string; iconOnly?: boolean }) {
  const [open, setOpen] = useState(false);
  const uid = useFriends((s) => s.uid);
  const pending = usePending();
  if (!uid) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => (sfx('click'), setOpen(true))}
        className={iconOnly ? className : `relative flex h-10 items-center gap-1.5 rounded-full border border-emerald-300/50 bg-emerald-500/15 px-3 text-xs font-bold text-emerald-100 hover:bg-emerald-500/30 hover:text-white ${className}`}
        title={t('เพื่อน')}
      >
        <Icon name="friends" className={iconOnly ? undefined : 'text-base'} />
        {!iconOnly && t('เพื่อน')}
        {pending > 0 && <span className={`absolute flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[11px] font-black text-white ${iconOnly ? '-top-0.5 -right-0.5 ring-2 ring-slate-950' : '-top-1 -right-1'}`}>{pending}</span>}
      </button>
      {open && <FriendsPanel onClose={() => setOpen(false)} />}
    </>
  );
}

/** ข้อความผลลัพธ์ใต้ช่อง/ปุ่ม */
function Note({ r }: { r: FriendResult | null }) {
  if (!r) return null;
  return <div className={`text-xs ${r.ok ? 'text-emerald-300' : 'text-rose-300'}`}>{r.message}</div>;
}

export function FriendsPanel({ onClose }: { onClose: () => void }) {
  const fs = useFriends();
  const { uid, friends, requests } = fs;
  const duel = useGame((s) => s.duel);
  const [id, setId] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<FriendResult | null>(null);
  const [invited, setInvited] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);
  const list = Object.keys(friends);
  const presence = useFriendPresence(list);
  const inRoom = new Set(Object.keys(duel?.room?.members ?? {}));
  const rank = (u: string) => {
    const p = presence[u];
    return !p ? 3 : p.state === 'online' ? 0 : p.state === 'room' ? 1 : 2;
  };
  const sorted = [...list].sort((a, b) => rank(a) - rank(b) || (friendFace(fs, a)?.name ?? '').localeCompare(friendFace(fs, b)?.name ?? ''));
  const myId = uid ? playerId(uid) : '---';
  const add = async () => {
    setBusy(true);
    const r = await addFriendById(id);
    setBusy(false);
    setNote(r);
    if (r.ok) setId('');
  };
  const reqs = Object.entries(requests).sort((a, b) => b[1].at - a[1].at);

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/65 p-6" onClick={onClose}>
      <div className="hud-panel flex max-h-full w-full max-w-xl flex-col gap-4 overflow-hidden rounded-xl p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-3">
          <div className="flex-1">
            <div className="text-xs text-slate-400">
              {t('{n}/{max} คน', { n: list.length, max: MAX_FRIENDS })}{duel ? ` · ${t('อยู่ในห้องดวล: กด "ชวน" เพื่อส่งคำชวนเข้าห้อง')}` : ''}
            </div>
            <h2 className="text-xl font-bold">{t('เพื่อน')}</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded px-2 text-xl text-slate-400 hover:bg-white/10 hover:text-white">
            ✕
          </button>
        </div>

        <div className="flex flex-col gap-1.5 rounded-lg bg-black/40 p-3">
          <div className="flex items-center gap-2 text-sm text-slate-300">
            {t('Player ID ของคุณ')} <b className="font-mono tracking-wider text-lime-300">{myId}</b>
            <button
              type="button"
              onClick={() =>
                void navigator.clipboard?.writeText(myId).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                })
              }
              className="rounded px-1.5 text-xs text-slate-300 ring-1 ring-white/20 hover:text-white"
            >
              {copied ? t('คัดลอกแล้ว ✓') : t('คัดลอก')}
            </button>
          </div>
          <div className="flex gap-2">
            <input
              value={id}
              onChange={(e) => setId(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !busy && void add()}
              placeholder={t('Player ID ของเพื่อน เช่น 123-456-789')}
              inputMode="numeric"
              maxLength={13}
              className="min-w-0 flex-1 rounded bg-slate-900 px-2 py-1.5 font-mono text-sm text-white ring-1 ring-slate-600 focus:ring-lime-300 focus:outline-none"
            />
            <button type="button" disabled={busy || !id.trim()} onClick={() => void add()} className="rounded bg-lime-300 px-3 text-sm font-black text-slate-900 disabled:opacity-40">
              {t('ส่งคำขอ')}
            </button>
          </div>
          <Note r={note} />
        </div>

        {reqs.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <div className="text-xs font-bold text-amber-300">{t('คำขอเป็นเพื่อน ({n})', { n: reqs.length })}</div>
            {reqs.map(([from, r]) => (
              <div key={from} className="flex items-center gap-2 rounded-lg bg-amber-400/10 px-3 py-2">
                <Face name={r.name} avatar={r.avatar} className="h-9 w-9" />
                <span className="min-w-0 flex-1 truncate font-bold text-white">{r.name}</span>
                <button type="button" onClick={() => void acceptFriend(from).then(setNote)} className="rounded bg-lime-300 px-2.5 py-1 text-xs font-black text-slate-900">
                  {t('รับ')}
                </button>
                <button type="button" onClick={() => void declineFriend(from)} className="rounded px-2.5 py-1 text-xs font-bold text-slate-300 ring-1 ring-white/20 hover:text-white">
                  {t('ไม่รับ')}
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto">
          {sorted.length === 0 && <div className="py-6 text-center text-sm text-slate-400">{t('ยังไม่มีเพื่อน · ส่งคำขอด้วย Player ID หรือกด "+ เพื่อน" ที่ชื่อผู้เล่นในห้องดวล / หน้าผลการดวล')}</div>}
          {sorted.map((u) => {
            const p = friendFace(fs, u);
            const pr = presence[u];
            const online = !!pr;
            const here = inRoom.has(u);
            return (
              <div key={u} className="group flex items-center gap-2 rounded-lg bg-slate-800/60 px-3 py-2">
                <div className="relative">
                  <Face name={p?.name ?? '?'} avatar={p?.avatar} />
                  <span className={`absolute right-0 bottom-0 h-3 w-3 rounded-full ring-2 ring-slate-900 ${online ? (pr.state === 'online' ? 'bg-emerald-400' : 'bg-amber-400') : 'bg-slate-500'}`} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold text-white">{p?.name ?? t('กำลังโหลด…')}</div>
                  <div className="text-xs text-slate-400">
                    {presenceLabel(pr)} · ID {playerId(u)}
                  </div>
                </div>
                {duel &&
                  (here ? (
                    <span className="text-xs text-lime-300">{t('อยู่ในห้องนี้')}</span>
                  ) : (
                    <button
                      type="button"
                      disabled={invited[u]}
                      onClick={() => {
                        sfx('click');
                        void inviteFriend(u).then((r) => (r.ok ? setInvited((m) => ({ ...m, [u]: true })) : setNote(r)));
                      }}
                      className="rounded bg-sky-400 px-2.5 py-1 text-xs font-black text-slate-950 disabled:bg-slate-600 disabled:text-slate-300"
                      title={online ? t('ส่งคำชวนเข้าห้องนี้') : t('เพื่อนออฟไลน์อยู่ · จะเห็นคำชวนเมื่อเปิดเกมภายใน 10 นาที')}
                    >
                      {invited[u] ? t('ชวนแล้ว ✓') : t('ชวน')}
                    </button>
                  ))}
                <button
                  type="button"
                  onClick={() => void askConfirm(t('ลบ {name} ออกจากเพื่อน?', { name: p?.name ?? t('ผู้เล่นนี้') }), { confirm: t('ลบเพื่อน'), danger: true }).then((ok) => { if (ok) void removeFriend(u); })}
                  className="rounded px-1.5 text-xs text-slate-500 opacity-0 group-hover:opacity-100 hover:text-rose-300 focus:opacity-100"
                  title={t('ลบเพื่อน')}
                >
                  {t('ลบ')}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>,
    portalRoot(),
  );
}

/** ป้ายคำชวน / คำขอเป็นเพื่อน มุมขวาล่าง (ไม่แสดงบนกระดานเกม) */
export function FriendToasts() {
  const invites = useFriends((s) => s.invites);
  const requests = useFriends((s) => s.requests);
  const dismissed = useFriends((s) => s.dismissed);
  const duelCode = useGame((s) => s.duel?.code);
  const [hiddenReq, setHiddenReq] = useState<string[]>([]);
  const inv = Object.entries(invites)
    .filter(([from, i]) => !dismissed.includes(`${from}:${i.at}`) && i.room !== duelCode)
    .sort((a, b) => b[1].at - a[1].at);
  const req = Object.entries(requests)
    .filter(([from, r]) => !hiddenReq.includes(`${from}:${r.at}`))
    .sort((a, b) => b[1].at - a[1].at);
  if (!inv.length && !req.length) return null;
  return createPortal(
    <div className="fixed right-5 bottom-5 z-[80] flex w-80 flex-col gap-2">
      {inv.slice(0, 3).map(([from, i]) => (
        <div key={`i-${from}`} className="flex flex-col gap-2 rounded-xl border border-sky-300/50 bg-slate-950/95 p-3 shadow-[0_0_24px_rgba(56,189,248,0.35)]">
          <div className="flex items-center gap-2">
            <Face name={i.name} avatar={i.avatar} />
            <div className="min-w-0 flex-1 text-sm text-slate-200">
              <b className="text-white">{i.name}</b> {i.team ? t('ชวนคุณเข้าห้อง Team Battle') : t('ชวนคุณเข้าห้องดวล')}
              <div className="truncate text-xs text-sky-200">{i.roomName}</div>
            </div>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => (sfx('click'), void acceptInvite(from))} className="flex-1 rounded bg-lime-300 py-1.5 text-sm font-black text-slate-900">
              {t('เข้าห้อง')}
            </button>
            <button type="button" onClick={() => dismissInvite(from)} className="rounded px-3 py-1.5 text-sm font-bold text-slate-300 ring-1 ring-white/20 hover:text-white">
              {t('ไม่เข้า')}
            </button>
          </div>
        </div>
      ))}
      {req.slice(0, 2).map(([from, r]) => (
        <div key={`r-${from}`} className="flex items-center gap-2 rounded-xl border border-amber-300/50 bg-slate-950/95 p-3 shadow-xl">
          <Face name={r.name} avatar={r.avatar} className="h-9 w-9" />
          <div className="min-w-0 flex-1 text-sm text-slate-200">
            <b className="text-white">{r.name}</b> {t('ขอเป็นเพื่อน')}
          </div>
          <button type="button" onClick={() => (sfx('click'), void acceptFriend(from))} className="rounded bg-lime-300 px-2.5 py-1 text-xs font-black text-slate-900">
            {t('รับ')}
          </button>
          <button
            type="button"
            onClick={() => setHiddenReq((h) => [...h, `${from}:${r.at}`])}
            className="rounded px-1.5 text-slate-400 hover:text-white"
            title={t('ไว้ทีหลัง (ดูได้ที่ปุ่มเพื่อนหน้าหลัก)')}
          >
            ✕
          </button>
        </div>
      ))}
    </div>,
    portalRoot(),
  );
}

/** ปุ่ม "+ เพื่อน" ข้างชื่อผู้เล่นคนอื่น · เป็นเพื่อนแล้ว / ไม่มี uid / ตัวเอง = ไม่แสดง */
export function AddFriendButton({ uid, name, className = '' }: { uid?: string; name?: string; className?: string }) {
  const me = useFriends((s) => s.uid);
  const friend = useFriends((s) => (uid ? !!s.friends[uid] : false));
  const [state, setState] = useState<'idle' | 'busy' | FriendResult>('idle');
  if (!uid || !me || uid === me) return null;
  if (friend) return <span className={`text-[11px] font-bold text-emerald-300 ${className}`}>{t('เพื่อน')}</span>;
  const done = typeof state === 'object';
  return (
    <button
      type="button"
      disabled={state === 'busy' || (done && state.ok)}
      onClick={(e) => {
        e.stopPropagation();
        sfx('click');
        setState('busy');
        void sendFriendRequest(uid, name).then(setState);
      }}
      title={done ? state.message : t('ส่งคำขอเป็นเพื่อนถึง {name}', { name: name ?? t('ผู้เล่นนี้') })}
      className={`rounded px-1.5 py-0.5 text-[11px] font-bold ring-1 transition ${done && state.ok ? 'text-emerald-300 ring-emerald-300/40' : 'text-sky-200 ring-sky-300/40 hover:text-white'} ${className}`}
    >
      {done ? (state.ok ? t('ส่งคำขอแล้ว') : t('ไม่สำเร็จ')) : t('+ เพื่อน')}
    </button>
  );
}

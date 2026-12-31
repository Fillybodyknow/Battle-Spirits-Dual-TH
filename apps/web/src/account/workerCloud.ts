/**
 * บัญชีบนเซิร์ฟเวอร์ของเราเอง (Cloudflare Worker + D1 · apps/server) · ล็อกอิน Google / Discord
 * session อยู่ในคุกกี้ HttpOnly (หน้าเว็บอ่านไม่ได้) · กลับจากหน้าอนุญาต = เปิดหน้าเดิมพร้อม #login=<ผล>
 */
import { t } from '../i18n';
import { ServerError, serverCall } from '../online/server';
import { AccountError, type CloudBackend, type CloudData, type CloudUser, type LoginMethod } from './cloud';

/** จำบัญชีล่าสุดไว้ในเครื่อง: เปิดแอปตอนไม่มีเน็ตยังเข้าเล่นโหมดเครื่องเดียวได้ */
const LAST_USER = 'bs-last-user';

const LINK_ERRORS = ['LINKED_ELSEWHERE', 'ALREADY_LINKED'];

interface Me {
  user: { uid: string; createdAt: number; providers: LoginMethod[] } | null;
  methods: LoginMethod[];
}

const listeners = new Set<(u: CloudUser | null) => void>();
function announce(user: CloudUser | null) {
  try {
    if (user) localStorage.setItem(LAST_USER, JSON.stringify(user));
    else localStorage.removeItem(LAST_USER);
  } catch {
    /* ไม่มี storage */
  }
  listeners.forEach((f) => f(user));
}
function lastUser(): CloudUser | null {
  try {
    const u = JSON.parse(localStorage.getItem(LAST_USER) ?? 'null') as CloudUser | null;
    return u && typeof u.uid === 'string' ? u : null;
  } catch {
    return null;
  }
}

function explain(code: string): string {
  const msg: Record<string, string> = {
    OFFLINE: t('ต่อเซิร์ฟเวอร์ไม่ได้: เช็กอินเทอร์เน็ตแล้วลองใหม่'),
    SIGNED_OUT: t('หมดเวลาเข้าสู่ระบบ: เข้าสู่ระบบใหม่อีกครั้ง'),
    CANCELLED: t('ยกเลิกการเข้าสู่ระบบแล้ว'),
    EXPIRED: t('หมดเวลาเข้าสู่ระบบ: ลองกดใหม่อีกครั้ง'),
    FAILED: t('เข้าสู่ระบบไม่สำเร็จ ลองใหม่อีกครั้ง'),
    LINKED_ELSEWHERE: t('ผูกไม่ได้: บัญชีนี้มีข้อมูลผู้เล่นอีกคนอยู่แล้ว (เคยใช้เข้าสู่ระบบแยกกัน)'),
    ALREADY_LINKED: t('ผูกบัญชีของผู้ให้บริการนี้ไว้แล้ว'),
    TOO_MANY_DECKS: t('บันทึกเด็คบนบัญชีได้ไม่เกิน 300 เด็ค'),
  };
  return msg[code] ?? t('เกิดข้อผิดพลาด ลองใหม่อีกครั้ง');
}

async function call<T>(method: 'GET' | 'POST' | 'PUT', path: string, body?: unknown): Promise<T> {
  try {
    return await serverCall<T>(method, path, body);
  } catch (e) {
    const code = e instanceof ServerError ? e.code : 'FAILED';
    // session หมดอายุ / ออกจากระบบจากที่อื่น
    if (code === 'SIGNED_OUT') announce(null);
    throw new AccountError(explain(code));
  }
}

/** ผลที่ติดมากับลิงก์ตอนกลับจากหน้าอนุญาต (อ่านครั้งเดียวแล้วล้างออกจากแถบที่อยู่) */
function takeResult(): string | null {
  const m = /^#login=([A-Za-z_]+)$/.exec(location.hash);
  if (!m) return null;
  history.replaceState(history.state, '', location.pathname + location.search);
  return m[1]!;
}

async function refresh() {
  const me = await serverCall<Me>('GET', '/me');
  workerCloud.methods = me.methods;
  const u = me.user;
  announce(u && { uid: u.uid, email: null, provider: u.providers[0] ?? 'google', providers: u.providers, createdAt: u.createdAt });
}

/** ไปหน้าอนุญาตของผู้ให้บริการ (ออกจากหน้านี้: ไม่คืนค่าจนกว่าหน้าจะเปลี่ยน) */
async function go(provider: LoginMethod, link: boolean): Promise<void> {
  const { url } = await call<{ url: string }>('POST', '/auth/start', { provider, link, back: location.pathname + location.search });
  location.assign(url);
  await new Promise((r) => setTimeout(r, 10_000));
}

export const workerCloud: CloudBackend = {
  name: 'Cloudflare',
  methods: ['google', 'discord'],

  onUser(cb, onNotice) {
    listeners.add(cb);
    const result = takeResult();
    refresh()
      .catch(() => cb(lastUser()))
      .finally(() => {
        if (result === 'linked') onNotice?.(t('ผูกบัญชีเรียบร้อย: เข้าสู่ระบบทางไหนก็ได้บัญชีเดิม'), 'linked');
        else if (result && result !== 'ok') onNotice?.(explain(result), LINK_ERRORS.includes(result) ? 'linkFailed' : undefined);
      });
    return () => void listeners.delete(cb);
  },

  signInGoogle: () => go('google', false),
  signInDiscord: () => go('discord', false),
  link: (provider) => go(provider, true),
  async signInDev() {
    await call('POST', '/auth/dev', { id: new URLSearchParams(location.search).get('dev') ?? 'tester' });
    await refresh();
  },
  // ระบบใหม่ไม่มีอีเมล/รหัสผ่าน (หน้าเว็บไม่แสดงช่องกรอก: methods)
  signInEmail: () => Promise.reject(new AccountError(explain('FAILED'))),
  signUpEmail: () => Promise.reject(new AccountError(explain('FAILED'))),
  resetPassword: () => Promise.reject(new AccountError(explain('FAILED'))),
  async signOut() {
    await call('POST', '/auth/logout', {});
    announce(null);
  },

  load: () => call<CloudData>('GET', '/me/data'),
  saveProfile: (_uid, profile) => call('PUT', '/me/profile', profile),
  saveDeck: (_uid, id, deck) => call('PUT', `/me/decks/${encodeURIComponent(id)}`, deck),
  saveSettings: (_uid, settings) => call('PUT', '/me/settings', settings),
  readRev: async () => (await call<{ rev: number }>('GET', '/me/rev')).rev,
  touchRev: (_uid, rev) => call('PUT', '/me/rev', { updated: rev }),
};

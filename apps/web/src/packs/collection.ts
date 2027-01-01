/**
 * คอลเลกชัน / เหรียญ / ผง ของบัญชีเรา (ของจริงอยู่ที่เซิร์ฟเวอร์ apps/server/src/packs.ts · ที่นี่แค่เก็บผลล่าสุดไว้แสดง)
 * ยังไม่มีเซิร์ฟเวอร์ใหม่ (Firebase / ?online=local) = packsOn เป็นเท็จ: การ์ดทุกใบใช้ได้เหมือนเดิม
 */
import { create } from 'zustand';
import type { DeckEntry } from '@bs/cards';
import { useAccount } from '../account/account';
import { t } from '../i18n';
import { serverCall, ServerError, SERVER_URL } from '../online/server';
import { missing, NONE, type Collection, type Dust, type Finish, type Level, type Owned, type Wallet } from './economy';
import { guessCraft, guessDust, guessLogin, guessMissions, guessUpgrade, Ledger, type Guess } from './ledger';
import { dayOf, type Reward } from './missions';
import type { PulledCard } from './packLogic';

export const packsOn = !!SERVER_URL;
export type OpenedCard = PulledCard & { src: 'set' | 'all'; isNew?: true };

interface State {
  wallet: Wallet | null;
  cards: Collection;
  error: string | null;
  /** เหรียญของเกมล่าสุด (หน้าผลการดวล) */
  gain: { game: string; got: number } | null;
}
const EMPTY: State = { wallet: null, cards: {}, error: null, gain: null };
export const useCollection = create<State>(() => EMPTY);
/** ค่าจริงจากเซิร์ฟเวอร์ + ผลที่แสดงไปก่อน (เขียนกระเป๋าลง useCollection ผ่าน show() เท่านั้น) */
const ledger = new Ledger();
const show = () => {
  const bag = ledger.shown();
  if (bag) useCollection.setState({ wallet: bag.wallet, cards: bag.cards });
};
/** เรียกครั้งเดียวจาก main.tsx (ห้ามทำตอนโหลดไฟล์: account ↔ store ↔ ไฟล์นี้ import วนกัน) */
export function installCollection(): void {
  // เปลี่ยนบัญชี = ของคนละคน
  useAccount.subscribe((s, was) => {
    if (s.user?.uid === was.user?.uid) return;
    ledger.reset();
    useCollection.setState(EMPTY);
  });
}

const reason = (e: unknown): string => {
  const code = e instanceof ServerError ? e.code : '';
  const msg: Record<string, string> = {
    OFFLINE: t('ต่อเซิร์ฟเวอร์ไม่ได้: เช็กอินเทอร์เน็ตแล้วลองใหม่'),
    SIGNED_OUT: t('หมดเวลาเข้าสู่ระบบ: เข้าสู่ระบบใหม่อีกครั้ง'),
    NO_COINS: t('Eternal Coin ไม่พอ'),
    NO_DUST: t('Spirit Dust ไม่พอ'),
    HAVE_ALL: t('มีครบ 3 ใบแล้ว'),
    NOT_OWNED: t('ย่อยไม่ได้: การ์ดจาก Starter Deck / Structure Deck ต้องเก็บไว้'),
    BOUGHT: t('ซื้อเด็คนี้ไปแล้ว'),
    NOT_DONE: t('รับไม่ได้: ภารกิจยังไม่ครบหรือขึ้นวันใหม่แล้ว'),
  };
  return msg[code] ?? t('เกิดข้อผิดพลาด ลองใหม่อีกครั้ง');
};

let turn = 0;
export async function loadCollection(): Promise<void> {
  if (!packsOn) return;
  const mine = ++turn;
  const uid = useAccount.getState().user?.uid;
  try {
    const r = await serverCall<{ wallet: Wallet; cards: Collection }>('GET', '/packs');
    // มีคำสั่งใหม่กว่า / เปลี่ยนบัญชีระหว่างรอ = คำตอบนี้เก่าแล้ว
    if (mine !== turn || uid !== useAccount.getState().user?.uid) return;
    ledger.confirm(r.wallet, r.cards);
    show();
    useCollection.setState({ error: null });
  } catch (e) {
    if (mine === turn) useCollection.setState({ error: reason(e) });
  }
}

/** คำสั่งก่อนหน้า (ส่งทีละอันตามลำดับที่กด: กดรัวได้โดยไม่แย่งกันเขียนที่เซิร์ฟเวอร์) */
let tail: Promise<unknown> = Promise.resolve();
/**
 * สั่งเซิร์ฟเวอร์หนึ่งครั้ง · เน็ตสะดุด = ส่งรหัสคำขอเดิมซ้ำ (ไม่เสีย/ไม่ได้ซ้ำ) · ทำไม่ได้ = โยนข้อความที่แสดงได้
 * guess = ผลที่รู้ล่วงหน้า: แสดงทันทีตั้งแต่กด (ทำไม่ได้ = ถอนออก)
 */
export function act<T extends object>(what: string, body: object, at = '/packs/', guess?: Guess): Promise<T> {
  const uid = useAccount.getState().user?.uid;
  if (guess) {
    ledger.add(guess);
    show();
  }
  const job = tail
    .then(() => send<T>(what, body, at, uid, guess))
    .finally(() => {
      // ทำไม่ได้ = กลับเป็นค่าจริง (สำเร็จ = send เอาออกไปแล้วพร้อมค่าใหม่)
      if (!guess) return;
      ledger.drop(guess);
      show();
    });
  tail = job.catch(() => {});
  return job;
}
async function send<T extends object>(what: string, body: object, at: string, uid: string | undefined, guess?: Guess): Promise<T> {
  const req = crypto.randomUUID();
  const same = () => uid === useAccount.getState().user?.uid;
  for (let i = 0; ; i++) {
    // เปลี่ยนบัญชีระหว่างรอคิว = ไม่ทำกับบัญชีใหม่
    if (!same()) throw new Error(reason(null));
    try {
      const r = await serverCall<T & { wallet: Wallet; cards?: Collection }>('POST', `${at}${what}`, { req, ...body });
      if (!same()) return r;
      turn++;
      if (guess) ledger.drop(guess);
      ledger.confirm(r.wallet, r.cards);
      show();
      useCollection.setState({ error: null });
      return r;
    } catch (e) {
      if (i < 2 && e instanceof ServerError && (e.code === 'OFFLINE' || e.status >= 500)) {
        await new Promise((ok) => setTimeout(ok, 1200 * (i + 1)));
        continue;
      }
      throw new Error(reason(e));
    }
  }
}
export const buyPacks = (set: string, n: number) => act<{ packs: OpenedCard[][] }>('open', { set, n }).then((r) => r.packs);
type LevelOf = (cardNo: string) => Level;
export const craftCards = (cards: { cardNo: string; n: number }[], levelOf: LevelOf) => act<{ made: { cardNo: string; finish: Finish }[] }>('craft', { cards }, undefined, guessCraft(cards, levelOf));
export const dustCards = (cards: { cardNo: string; n: number; foil?: 'white' | 'rainbow' }[], levelOf: LevelOf) => act<{ dust: Dust }>('dust', { cards }, undefined, guessDust(cards, levelOf));
/** ย่อยใบธรรมดาที่เกิน 3 ทั้งหมด (คำขอละไม่เกิน 400 รายการ) */
export async function dustExtras(list: readonly { cardNo: string; n: number }[], levelOf: LevelOf): Promise<void> {
  const jobs: Promise<unknown>[] = [];
  for (let i = 0; i < list.length; i += 400) jobs.push(dustCards(list.slice(i, i + 400), levelOf));
  await Promise.all(jobs);
}
/** อัปเกรดผง: ได้ระดับถัดไป n */
export const upgradeDust = (from: Level, n: number) => act<{ to: Level; got: number }>('upgrade', { from, n }, undefined, guessUpgrade(from, n));
export const buyStructure = (id: string) => act('structure', { id });
export const claimMission = (id: string, weekly: boolean) => act<{ reward: Reward }>('mission', { id, weekly }, undefined, guessMissions([id], weekly));
/** รับทุกภารกิจที่ครบแล้วในคำสั่งเดียว */
export const claimMissions = (ids: string[], weekly: boolean) => act<{ reward: Reward }>('missions', { weekly }, undefined, guessMissions(ids, weekly));
export const claimLogin = () => act<{ reward: Reward }>('login', {}, undefined, guessLogin(dayOf(Date.now())));
/** จบเกมกับบอท (node = ด่าน SOLO "ด่าน/โหนด" · key = หน้าผลนี้ · เรียกซ้ำ = ครั้งเดียว) */
let lastBot = '';
export function botGame(key: string, won: boolean, turnNo: number, node?: string): void {
  if (!packsOn || lastBot === key) return;
  lastBot = key;
  useCollection.setState({ gain: null });
  act<{ coins: number }>('bot', { won, turn: turnNo, node }).then(
    (r) => r.coins > 0 && useCollection.setState({ gain: { game: key, got: r.coins } }),
    () => {},
  );
}
/** เซิร์ฟเวอร์บอกเหรียญของเกมออนไลน์ที่เพิ่งจบ */
export function gotCoins(game: string, got: number, coins: number): void {
  const { wallet } = useCollection.getState();
  if (wallet) useCollection.setState({ wallet: { ...wallet, coins } });
  useCollection.setState({ gain: { game, got } });
  void loadCollection();
}

export const ownedOf = (cards: Collection, cardNo: string): Owned => cards[cardNo] ?? NONE;
/** การ์ดที่ยังขาดของเด็ค (ระบบซองปิด / ยังโหลดไม่เสร็จ = ไม่ขาด: เซิร์ฟเวอร์ตรวจอีกครั้งเสมอ) */
export const useMissing = (entries: readonly DeckEntry[]) => {
  const { wallet, cards } = useCollection();
  return wallet ? missing(cards, entries) : [];
};

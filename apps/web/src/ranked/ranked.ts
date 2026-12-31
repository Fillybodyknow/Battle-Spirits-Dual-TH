/**
 * ระบบแรงก์ฝั่งแอป (แผน docs/plans/ranked/ · กันโกงแบบ A): บันทึกผู้เล่น / สร้าง match / รับเกม / รายงานผล / นับ RP / กระดานอันดับ
 * ข้อมูลอยู่ที่ ranked/<ซีซัน>/... ตามกฎใน database.rules.json (สร้างด้วย npm run ranked-rules จากสูตรใน rank.ts)
 *
 * นับผล = เขียน result + RP ของทั้งสองคน + applied ในครั้งเดียว (updatePaths) · เครื่องไหนในสองคนก็นับได้ (อีกเครื่องนับซ้ำไม่ผ่านกฎ)
 * อีกฝ่ายไม่รายงาน = รอ SILENT_MS นับจากรายงานของเรา (ค้างไว้ใน localStorage `bs-ranked-pending` ทำต่อเมื่อเปิดแอปใหม่)
 */
import { create } from 'zustand';
import { SERVER_TIME, type RoomSetup, type Transport } from '../online/transport';
import { serverCall } from '../online/server';
import type { DeckStat } from './deckStats';
import { applyResult, carryOver, emptyRecord, majorOf, seasonKey, seasonOf, type RankRecord } from './rank';

/** ต้องตรงกับ SILENT_MS ใน scripts/ranked-rules.ts */
export const SILENT_MS = 180_000;
const PENDING_KEY = 'bs-ranked-pending';

export interface RankedPlayer extends RankRecord {
  name: string;
  avatar?: string;
  last?: string;
  carry?: string;
}

interface RankedMatch {
  p1: string;
  p2: string;
  at: number;
  accept?: Record<string, true>;
  reports?: Record<string, { winner: string; at: number }>;
  result?: string;
  applied?: Record<string, true>;
}

/** ผลของเกมแรงก์ล่าสุด (หน้าผลการดวล) */
export interface RankedOutcome {
  match: string;
  status: 'waiting' | 'done' | 'dispute' | 'error';
  won: boolean;
  before?: RankRecord;
  after?: RankRecord;
  /** รออีกฝ่ายรายงานถึงเวลานี้ (เวลาเครื่องนี้) */
  until?: number;
}

export interface RankedState {
  season: string | null;
  /** uid ของเรา (ไฮไลต์แถวในกระดานอันดับ) */
  uid: string | null;
  me: RankedPlayer | null;
  loading: boolean;
  error: string | null;
  outcome: RankedOutcome | null;
}

export const useRanked = create<RankedState>(() => ({ season: null, uid: null, me: null, loading: false, error: null, outcome: null }));

export interface RankedDeps {
  tp: Transport;
  uid: string;
  /** เวลาเซิร์ฟเวอร์ (ms) ณ localAt */
  now: number;
  /** เวลาเครื่องนี้ตอนอ่าน now (ใช้เดินเวลาเซิร์ฟเวอร์ต่อระหว่างรอ · ไม่มี = now คือเวลาปัจจุบัน) */
  localAt?: number;
  name: string;
  avatar?: string;
}

const P = (season: string, uid?: string) => `ranked/${season}/players${uid ? `/${uid}` : ''}`;
const M = (season: string, id: string) => `ranked/${season}/matches/${id}`;
/** เวลาเซิร์ฟเวอร์ตอนนี้ */
const serverNowOf = (d: RankedDeps) => d.now + (d.localAt === undefined ? 0 : Date.now() - d.localAt);
/** ระหว่างรออีกฝ่ายรายงาน: เช็กซ้ำทุกเท่านี้ (อีกฝ่ายรายงานตามมาไม่กี่วินาที = นับได้ทันที ไม่ต้องรอครบ SILENT_MS) */
const POLL_MS = 5000;

type Pending = NonNullable<RoomSetup['ranked']> & { winner?: string; stat?: DeckStat };

export const currentSeason = (now: number) => seasonKey(seasonOf(now));

const recOf = (p: RankedPlayer): RankRecord => ({ pts: p.pts, w: p.w, l: p.l, streak: p.streak, best: p.best });
const clip = (s: string, n: number) => [...s].slice(0, n).join('');

/** โหลดบันทึกของเราในซีซันนี้ (ยังไม่มี = สร้าง: ต่อจากซีซันก่อนถ้ามี) · อัปเดตชื่อ/รูปให้ตรงกับบัญชี */
export async function loadMyRank(d: RankedDeps): Promise<RankedPlayer | null> {
  const season = currentSeason(d.now);
  useRanked.setState({ season, uid: d.uid, loading: true, error: null });
  try {
    const name = clip(d.name || 'Player', 16);
    let me = (await d.tp.readPath(P(season, d.uid))) as RankedPlayer | null;
    if (!me) {
      const n = seasonOf(d.now);
      const prevKey = n > 1 ? seasonKey(n - 1) : null;
      const prev = prevKey ? ((await d.tp.readPath(P(prevKey, d.uid))) as RankedPlayer | null) : null;
      const pts = prev ? carryOver(prev.pts) : 0;
      me = { ...emptyRecord(pts), name, ...(d.avatar ? { avatar: clip(d.avatar, 40) } : {}), ...(pts > 0 && prevKey ? { carry: prevKey } : {}) };
      await d.tp.setPath(P(season, d.uid), me);
    } else if (me.name !== name || (d.avatar && me.avatar !== d.avatar)) {
      await d.tp.updatePaths({ [`${P(season, d.uid)}/name`]: name, ...(d.avatar ? { [`${P(season, d.uid)}/avatar`]: clip(d.avatar, 40) } : {}) });
      me = { ...me, name, ...(d.avatar ? { avatar: d.avatar } : {}) };
    }
    useRanked.setState({ me, loading: false });
    return me;
  } catch (e) {
    useRanked.setState({ loading: false, error: (e as Error).message });
    return null;
  }
}

/** เซิร์ฟเวอร์ใหม่: บันทึกของเราในซีซันนี้ (RP คิดที่เซิร์ฟเวอร์ ไม่ต้องรายงานผลเอง) */
export async function loadServerRank(): Promise<RankRecord | null> {
  useRanked.setState({ loading: true, error: null });
  try {
    const r = await serverCall<{ season: number; uid: string; me: RankRecord }>('GET', '/ranked/me');
    useRanked.setState({ season: seasonKey(r.season), uid: r.uid, me: { ...r.me, name: '' }, loading: false });
    return r.me;
  } catch (e) {
    useRanked.setState({ loading: false, error: (e as Error).message });
    return null;
  }
}
/** เซิร์ฟเวอร์ใหม่: RP ของเราในซีซันเก่า (ไม่ได้เล่น = null) */
export const serverSeasonPts = async (season: string): Promise<number | null> => (await serverCall<{ me: RankRecord | null }>('GET', `/ranked/me?season=${Number(season.slice(1))}`)).me?.pts ?? null;
/** เซิร์ฟเวอร์ใหม่: 100 อันดับแรก */
export const serverTop = async (season: string): Promise<LeaderRow[]> => (await serverCall<{ rows: LeaderRow[] }>('GET', `/ranked/top?season=${Number(season.slice(1))}`)).rows;

const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => (b % 36).toString(36)).join('');

/** ผู้จับคู่ (p1) สร้าง match ก่อนสร้างห้องเกม · คืน setup.ranked */
export async function createMatch(tp: Transport, season: string, p1: string, p2: string): Promise<NonNullable<RoomSetup['ranked']>> {
  const match = randomId();
  await tp.updatePaths({ [M(season, match)]: { p1, p2, at: SERVER_TIME } });
  return { season, match };
}

/** เข้าห้องเกมแรงก์แล้ว: กดรับเกม (ไม่รับ = ผลชนะแบบอีกฝ่ายเงียบนับไม่ได้ · กัน match ปลอม) */
export async function acceptMatch(tp: Transport, ranked: NonNullable<RoomSetup['ranked']>, uid: string): Promise<void> {
  const path = `${M(ranked.season, ranked.match)}/accept/${uid}`;
  if (await tp.readPath(path).catch(() => null)) return;
  await tp.setPath(path, true).catch(() => {});
}

/** อีกฝ่ายกดรับเกมแล้วหรือยัง (เข้าห้องเกมจริง) · ยังไม่รับ = กฎไม่ให้นับผลแบบอีกฝ่ายเงียบ */
export async function opponentAccepted(tp: Transport, ranked: NonNullable<RoomSetup['ranked']>, uid: string): Promise<boolean> {
  const m = (await tp.readPath(M(ranked.season, ranked.match))) as RankedMatch | null;
  if (!m) return false;
  return !!m.accept?.[m.p1 === uid ? m.p2 : m.p1];
}

function pendingList(): Pending[] {
  try {
    const v = JSON.parse(localStorage.getItem(PENDING_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => x && typeof x.season === 'string' && typeof x.match === 'string') : [];
  } catch {
    return [];
  }
}
function setPending(list: Pending[]) {
  try {
    if (list.length) localStorage.setItem(PENDING_KEY, JSON.stringify(list.slice(-20)));
    else localStorage.removeItem(PENDING_KEY);
  } catch {
    /* */
  }
}
const addPending = (r: Pending) => setPending([...pendingList().filter((x) => x.match !== r.match), r]);
const dropPending = (match: string) => setPending(pendingList().filter((x) => x.match !== match));

/** จบเกมแรงก์: รายงานผู้ชนะ แล้วพยายามนับผล */
export async function reportResult(d: RankedDeps, ranked: NonNullable<RoomSetup['ranked']>, winnerUid: string, stat?: Omit<DeckStat, 'major'>): Promise<void> {
  const won = winnerUid === d.uid;
  useRanked.setState({ outcome: { match: ranked.match, status: 'waiting', won } });
  // สถิติเด็ค: ผู้ชนะเป็นคนบันทึก หลังนับผลแล้ว (settle → writeStat) · เก็บไว้กับรายการค้าง = ปิดแอปก่อนนับก็ยังบันทึกได้
  const withStat = won && stat ? { stat: { ...stat, major: majorOf(useRanked.getState().me?.pts ?? 0) } } : {};
  addPending({ season: ranked.season, match: ranked.match, winner: winnerUid, ...withStat });
  await writeReport(d, ranked, winnerUid);
  await settle(d, ranked);
}

/**
 * ออกจากเกมแรงก์กลางคัน = ยอมแพ้: รายงานว่าอีกฝ่ายชนะทันที (ผู้เล่นรายงาน 86.11.1: กดออกเกมแล้วประวัติ/แต้มไม่ลด)
 * อีกฝ่ายรายงานตรงกัน = นับผลได้ทันที ไม่ต้องรอแบบ "อีกฝ่ายเงียบ" 3 นาที
 */
export async function reportLoss(d: RankedDeps, ranked: NonNullable<RoomSetup['ranked']>): Promise<void> {
  const m = (await d.tp.readPath(M(ranked.season, ranked.match)).catch(() => null)) as RankedMatch | null;
  if (!m || (m.p1 !== d.uid && m.p2 !== d.uid) || m.result) return;
  const winner = m.p1 === d.uid ? m.p2 : m.p1;
  addPending({ season: ranked.season, match: ranked.match, winner });
  await writeReport(d, ranked, winner);
  await settle(d, ranked);
}

/** เขียนรายงานของเรา (มีแล้ว = ข้าม · เขียนไม่ได้ เช่น เน็ตหลุด = settle ลองใหม่จาก pending) */
async function writeReport(d: RankedDeps, ranked: NonNullable<RoomSetup['ranked']>, winnerUid: string): Promise<void> {
  try {
    const mine = `${M(ranked.season, ranked.match)}/reports/${d.uid}`;
    if (await d.tp.readPath(mine)) return;
    await acceptMatch(d.tp, ranked, d.uid);
    await d.tp.updatePaths({ [mine]: { winner: winnerUid, at: SERVER_TIME } });
  } catch {
    /* */
  }
}

/** บันทึกสถิติเด็คของเกมที่นับผลแล้ว · ล้มเหลว (ยังไม่วางกฎใหม่ / มีแล้ว / เน็ตหลุด) = ข้าม ไม่กระทบ RP */
async function writeStat(d: RankedDeps, ranked: NonNullable<RoomSetup['ranked']>, stat: DeckStat | undefined): Promise<void> {
  if (!stat) return;
  await d.tp.setPath(`deckStats/${ranked.season}/${ranked.match}`, { ...stat, at: SERVER_TIME }).catch(() => {});
}

const timers = new Map<string, ReturnType<typeof setTimeout>>();

/**
 * นับผล match นี้ถ้าได้แล้ว · ยังไม่ได้ (รออีกฝ่ายรายงาน) = ตั้งเวลาลองใหม่ · จบ (นับแล้ว / ขัดกัน) = เอาออกจาก pending
 * deps.now ใช้คำนวณว่าครบ SILENT_MS หรือยัง (เวลาเซิร์ฟเวอร์ ณ ตอนเรียก)
 */
export async function settle(d: RankedDeps, ranked: NonNullable<RoomSetup['ranked']>, attempt = 0): Promise<void> {
  const { season, match } = ranked;
  const cur = useRanked.getState().outcome;
  const setOutcome = (o: Omit<RankedOutcome, 'match'>) => {
    if (!cur || cur.match === match) useRanked.setState({ outcome: { match, ...o } });
  };
  let m: RankedMatch | null;
  try {
    m = (await d.tp.readPath(M(season, match))) as RankedMatch | null;
  } catch {
    return;
  }
  if (!m || (m.p1 !== d.uid && m.p2 !== d.uid)) {
    dropPending(match);
    return;
  }
  const opp = m.p1 === d.uid ? m.p2 : m.p1;
  // รายงานของเราหาย (เขียนไม่สำเร็จตอนจบเกม): เขียนใหม่จากผู้ชนะที่จำไว้
  const pending = pendingList().find((x) => x.match === match);
  const myWinner = pending?.winner;
  if (!m.reports?.[d.uid] && myWinner && !m.result && attempt < 2) {
    await writeReport(d, ranked, myWinner);
    return settle(d, ranked, attempt + 1);
  }
  const mineR = m.reports?.[d.uid];
  const oppR = m.reports?.[opp];
  // ผู้ชนะที่นับได้
  let winner: string | null = m.result ?? null;
  if (!winner && mineR && oppR) {
    if (mineR.winner !== oppR.winner) {
      dropPending(match);
      setOutcome({ status: 'dispute', won: mineR.winner === d.uid });
      return;
    }
    winner = mineR.winner;
  }
  if (!winner) {
    const only = mineR ?? oppR;
    if (!only) return;
    const left = only.at + SILENT_MS - serverNowOf(d);
    if (left > 0) {
      // อีกฝ่ายยังไม่รายงาน: เช็กซ้ำทุก POLL_MS จนครบเวลา (+ เผื่อ 4 วิ)
      setOutcome({ status: 'waiting', won: only.winner === d.uid, until: Date.now() + left });
      clearTimeout(timers.get(match));
      const base = { ...d, now: serverNowOf(d), localAt: Date.now() };
      timers.set(
        match,
        setTimeout(() => {
          timers.delete(match);
          void settle(base, ranked);
        }, Math.min(POLL_MS, left + 4000)),
      );
      return;
    }
    winner = only.winner;
  }
  const won = winner === d.uid;
  const stat = won ? pending?.stat : undefined;
  if (m.applied?.[d.uid]) {
    dropPending(match);
    void writeStat(d, ranked, stat);
    const me = (await d.tp.readPath(P(season, d.uid)).catch(() => null)) as RankedPlayer | null;
    if (me) useRanked.setState({ me });
    if (cur?.match === match && cur.status === 'done') return;
    setOutcome({ status: 'done', won, ...(me ? { after: recOf(me) } : {}) });
    return;
  }
  // นับให้ทั้งสองคนที่ยังไม่ถูกนับ
  try {
    const ids = [m.p1, m.p2].filter((u) => !m!.applied?.[u]);
    const recs = await Promise.all(ids.map(async (u) => [u, (await d.tp.readPath(P(season, u))) as RankedPlayer | null] as const));
    const updates: Record<string, unknown> = {};
    if (!m.result) updates[`${M(season, match)}/result`] = winner;
    let before: RankRecord | undefined;
    let after: RankRecord | undefined;
    for (const [u, rec] of recs) {
      if (!rec) continue;
      const next = applyResult(recOf(rec), u === winner);
      updates[P(season, u)] = { ...rec, ...next, last: match };
      updates[`${M(season, match)}/applied/${u}`] = true;
      if (u === d.uid) {
        before = recOf(rec);
        after = next;
      }
    }
    await d.tp.updatePaths(updates);
    dropPending(match);
    void writeStat(d, ranked, stat);
    const me = (await d.tp.readPath(P(season, d.uid))) as RankedPlayer | null;
    if (me) useRanked.setState({ me });
    setOutcome({ status: 'done', won, ...(before ? { before } : {}), ...(after ? { after } : {}) });
  } catch {
    // อีกเครื่องนับไปพร้อมกัน / บันทึกเปลี่ยนระหว่างนี้: อ่านใหม่แล้วลองอีกครั้ง
    if (attempt < 2) await settle(d, ranked, attempt + 1);
    else setOutcome({ status: 'error', won });
  }
}

/** เปิดแอป / เข้าหน้าแรงก์: นับผลเกมที่ค้างอยู่ */
export async function resumePending(d: RankedDeps): Promise<void> {
  for (const r of pendingList()) await settle(d, r);
}

export interface LeaderRow {
  uid: string;
  name: string;
  avatar?: string;
  pts: number;
  w: number;
  l: number;
}

const peekCache = new Map<string, Promise<number>>();
/**
 * อ่านแต้มแรงก์ของผู้เล่น (ไม่สร้างบันทึก: ป้ายโปรไฟล์หน้าหลัก / เหรียญคู่แข่งในฉากเปิดเกม)
 * ยังไม่มีในซีซันนี้ = แต้มที่จะได้ตอนเริ่มซีซัน (ต่อจากซีซันก่อน) · จำผลไว้ต่อ ซีซัน+uid (fresh = อ่านใหม่)
 */
export function peekRankPts(tp: Transport, season: string, uid: string, fresh = false): Promise<number> {
  const key = `${season}/${uid}`;
  const hit = peekCache.get(key);
  if (hit && !fresh) return hit;
  const p = (async () => {
    const me = (await tp.readPath(P(season, uid))) as RankedPlayer | null;
    if (me) return me.pts;
    const n = Number(season.slice(1));
    if (n <= 1) return 0;
    const prev = (await tp.readPath(P(seasonKey(n - 1), uid))) as RankedPlayer | null;
    return prev ? carryOver(prev.pts) : 0;
  })();
  peekCache.set(key, p);
  p.catch(() => peekCache.delete(key));
  return p;
}

/** Top N ของซีซัน (RP มาก → น้อย) */
export async function fetchTop(tp: Transport, season: string, n = 100): Promise<LeaderRow[]> {
  const rows = await tp.topByChild(P(season), 'pts', n);
  return rows
    .map(([uid, v]) => {
      const p = v as RankedPlayer;
      return { uid, name: p.name, ...(p.avatar ? { avatar: p.avatar } : {}), pts: p.pts, w: p.w, l: p.l };
    })
    .filter((r) => r.w + r.l > 0);
}

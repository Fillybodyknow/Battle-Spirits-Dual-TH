/** จับคู่ Casual / Ranked (ตรรกะล้วน ไม่รู้จัก Cloudflare) */
import { avoidRepeats, REPEAT_AFTER, type QueueMode } from '../../web/src/online/recentOpponents';
import { rankIndex, sameMajor } from '../../web/src/ranked/rank';

export interface Waiting {
  uid: string;
  /** เข้าคิวเมื่อ */
  at: number;
  /** แรงก์: RP ตอนนี้ */
  pts: number;
  /** คนที่เพิ่งเจอกัน */
  recent: string[];
}

/** จับคู่คนในคิวทั้งหมดเท่าที่ทำได้ตอนนี้: คนที่รอนานสุดได้เลือกก่อน · แรงก์ = ขั้นใหญ่เดียวกันเท่านั้น ระดับใกล้กันก่อน */
export function findPairs<T extends Waiting>(list: readonly T[], mode: QueueMode, now: number): [T, T][] {
  const left = [...list].sort((a, b) => a.at - b.at || (a.uid < b.uid ? -1 : 1));
  const out: [T, T][] = [];
  const side = (e: T) => ({ ...e, waited: now - e.at, entry: e });
  while (left.length > 1) {
    const me = left.shift()!;
    const cands = left
      .filter((e) => e.uid !== me.uid && (mode !== 'ranked' || sameMajor(e.pts, me.pts)))
      .sort((a, b) => (mode === 'ranked' ? Math.abs(rankIndex(a.pts) - rankIndex(me.pts)) - Math.abs(rankIndex(b.pts) - rankIndex(me.pts)) : 0) || a.at - b.at);
    const opp = avoidRepeats(cands.map(side), side(me), mode)[0]?.entry;
    if (!opp) continue;
    left.splice(left.indexOf(opp), 1);
    out.push([me, opp]);
  }
  return out;
}

/** เวลาที่ต้องลองจับคู่ใหม่ แม้ไม่มีใครเข้าคิวเพิ่ม (มีคนรอนานพอจะเจอคนเดิมได้) · null = ไม่ต้อง */
export function nextTry(list: readonly Waiting[], mode: QueueMode, now: number): number | null {
  if (list.length < 2) return null;
  const times = list.map((e) => e.at + REPEAT_AFTER[mode]).filter((t) => t > now);
  return times.length ? Math.min(...times) : null;
}

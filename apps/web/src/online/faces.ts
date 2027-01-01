/**
 * ภาพการ์ดของเกมออนไลน์: โหลดให้พร้อมก่อนแสดง (ผู้เล่นรายงาน 2027-01-01: ภาพการ์ดขึ้นไม่ทันแอนิเมชัน)
 * เซิร์ฟเวอร์ไม่บอกการ์ดของคู่แข่งล่วงหน้า (กันแอบดูมือ) = เครื่องเรารู้ว่าต้องโหลดภาพไหนตอนที่การ์ดถูกเปิดพอดี
 *  - เด็คของเรา: โหลดไว้ตั้งแต่เข้าเกม (preloadFaces)
 *  - การ์ดที่เพิ่งเห็น: รอภาพก่อนเล่นแอนิเมชัน แต่ไม่เกิน FACE_WAIT_MS (เคยโหลดแล้ว = ไม่รอ)
 */
import type { GameState } from '@bs/engine';
import { cardThumb } from '../assets';

export const FACE_WAIT_MS = 700;
const ready = new Set<string>();
const loading = new Map<string, Promise<void>>();

function load(url: string, low = false): Promise<void> {
  if (ready.has(url)) return Promise.resolve();
  let p = loading.get(url);
  if (!p) {
    p = new Promise<void>((resolve) => {
      const img = new Image();
      if (low) (img as { fetchPriority?: string }).fetchPriority = 'low';
      const end = (ok: boolean) => {
        if (ok) ready.add(url);
        loading.delete(url);
        resolve();
      };
      img.onload = () => void img.decode().then(() => end(true), () => end(true));
      img.onerror = () => end(false);
      img.src = url;
    });
    loading.set(url, p);
  }
  return p;
}

/** รหัสการ์ดที่เพิ่งเห็นหน้าในสถานะใหม่ */
export function newFaces(prev: GameState, next: GameState): string[] {
  const out = new Set<string>();
  for (const [id, c] of Object.entries(next.cards)) if (prev.cards[id]?.cardNo !== c.cardNo) out.add(c.cardNo);
  return [...out];
}

/** รอภาพของการ์ดเหล่านี้ · null = พร้อมแล้ว ไม่ต้องรอ */
export function waitFaces(cardNos: readonly string[], ms = FACE_WAIT_MS): Promise<void> | null {
  const urls = cardNos.map(cardThumb).filter((u): u is string => !!u && !ready.has(u));
  if (!urls.length) return null;
  return Promise.race([Promise.all(urls.map((u) => load(u))).then(() => {}), new Promise<void>((r) => setTimeout(r, ms))]);
}

/** โหลดไว้ล่วงหน้าทีละ 4 ภาพ (ไม่แย่งเน็ตกับของที่ต้องใช้เดี๋ยวนี้) */
export function preloadFaces(cardNos: readonly string[]): void {
  const urls = [...new Set(cardNos.map(cardThumb))].filter((u): u is string => !!u && !ready.has(u));
  const next = (): unknown => {
    const u = urls.shift();
    return u && load(u, true).then(next);
  };
  for (let i = 0; i < 4; i++) next();
}

/**
 * ส่งข้อความต่อให้ตามลำดับเดิมเสมอ แม้บางข้อความต้องรอ (wait คืน Promise = รอก่อน)
 * reset = ทิ้งที่ค้าง (เข้า/ออกห้อง)
 */
export function inOrder<M>(wait: (m: M) => Promise<void> | null, run: (m: M) => void) {
  let queue: M[] = [];
  let busy = false;
  let gen = 0;
  const pump = () => {
    while (!busy && queue.length) {
      const m = queue[0]!;
      const p = wait(m);
      if (!p) {
        queue.shift();
        run(m);
        continue;
      }
      busy = true;
      const g = gen;
      void p.then(() => {
        if (g !== gen) return;
        busy = false;
        queue.shift();
        run(m);
        pump();
      });
    }
  };
  return {
    push(m: M) {
      queue.push(m);
      pump();
    },
    reset() {
      gen++;
      busy = false;
      queue = [];
    },
  };
}

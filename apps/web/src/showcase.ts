/**
 * ชุดการ์ด X-Rare ที่หมุนแสดงทางขวาของหน้าหลัก: ชุดละ 3 ใบ คนละสี เฉพาะการ์ดภาคล่าสุดในเกม
 * ภาคล่าสุด = cardEra สูงสุดที่มี X-Rare มีภาพ (eras.ts) · ไม่ครบ 3 สี = ชุดที่มีเท่าที่หาได้
 * ลำดับสุ่มครั้งเดียวต่อการเปิดแอป ใช้ร่วมกันระหว่างหน้าโหลด (preload.ts) กับหน้าหลัก: เดิมหน้าหลักสุ่มเอง = โหลดภาพรอไว้ผิดใบ การ์ดจึงว่างตอนเข้า
 */
import { isXRare, type CardDef } from '@bs/cards';
import { cardArt, cardThumb } from './assets';
import { cardEra } from './eras';
import { db } from './store';

function buildSets(): string[][] {
  const all = db.all().filter((c) => isXRare(c) && cardArt(c.cardNo) && !/-2$/.test(c.cardNo));
  const top = Math.max(...all.map((c) => cardEra(c.cardNo)));
  const pool = all.filter((c) => cardEra(c.cardNo) === top);
  const sets: string[][] = [];
  // สุ่มลำดับทุกครั้งที่เปิดหน้า (เจ้าของโปรเจกต์ 2026-12-22) · หน้าเว็บล้วน ไม่กระทบ engine
  const left = [...pool];
  for (let k = left.length - 1; k > 0; k--) {
    const j = Math.floor(Math.random() * (k + 1));
    [left[k], left[j]] = [left[j]!, left[k]!];
  }
  while (left.length > 0) {
    const set: CardDef[] = [];
    for (let i = 0; i < left.length && set.length < 3; ) {
      const col = left[i]!.colors[0];
      if (set.some((x) => x.colors[0] === col)) i++;
      else set.push(...left.splice(i, 1));
    }
    if (set.length < 3 && sets.length > 0) break;
    sets.push(set.map((c) => c.cardNo));
  }
  return sets.length > 0 ? sets : [[db.all()[0]!.cardNo]];
}

let sets: string[][] | null = null;
export const showcaseSets = (): string[][] => (sets ??= buildSets());

/** ชุดที่จะแสดงถัดไป · กลับมาหน้าหลัก = ต่อจากชุดล่าสุด (ภาพโหลดรอไว้แล้ว) */
let pos = 0;
export const showcasePos = () => pos;
export const setShowcasePos = (i: number) => {
  pos = i % showcaseSets().length;
};

/** ภาพที่โหลด + ถอดรหัสแล้ว (เก็บ Image ไว้ ไม่ให้เบราว์เซอร์ทิ้งภาพที่ถอดรหัสแล้ว) */
const images = new Map<string, Promise<void>>();
const keep: { url: string; img: HTMLImageElement }[] = [];
function load(url: string | undefined): Promise<void> {
  if (!url) return Promise.resolve();
  let p = images.get(url);
  if (!p) {
    p = new Promise<void>((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      // มาก่อนไฟล์เสียง/ภาพอื่นที่โหลดพร้อมกันตอนเข้าเกม
      img.fetchPriority = 'high';
      img.onload = () => {
        keep.push({ url, img });
        // เก็บแค่ไม่กี่ชุดล่าสุด (ภาพเต็มกินหน่วยความจำ)
        if (keep.length > 12) images.delete(keep.shift()!.url);
        void img.decode().catch(() => {}).finally(resolve);
      };
      // โหลดไม่ได้ = ไม่รอ (img บนหน้าลองใหม่เอง) · เปิดให้ลองใหม่รอบหน้า
      img.onerror = () => {
        images.delete(url);
        resolve();
      };
      img.src = url;
    });
    images.set(url, p);
  }
  return p;
}
export const loadShowcase = (i: number, thumb = false): Promise<unknown> => {
  const all = showcaseSets();
  return Promise.all(all[i % all.length]!.map((no) => load(thumb ? cardThumb(no) : cardArt(no))));
};
/** หน้าไตเติล: เริ่มโหลดชุดแรกก่อนผู้เล่นแตะเริ่ม (ภาพย่อก่อน แล้วภาพเต็ม) */
export const primeShowcase = () => void loadShowcase(pos, true).then(() => loadShowcase(pos));

/** รูปจาก assets/images ของโปรเจค (Vite ใส่ hash ให้ตอน build) */
import cardBack from '../../../assets/images/app/BS_back.webp';
import core from '../../../assets/images/app/core.webp';
import soulCore from '../../../assets/images/app/soul-core.webp';
import discordIcon from '../../../assets/images/app/discord_icon.webp';

/** โลโก้ Discord (ภาพดำพื้นใส: ใช้เป็น mask แล้วทาสีตามปุ่ม) */
export const DISCORD_ICON = discordIcon;

/** ภาพแผ่นรองเล่น (ไม่บังคับ): วางไฟล์ assets/images/app/playmat.webp|png|jpg แล้วจะใช้เป็นพื้นสนามแทนลายเริ่มต้น */
const playmatFiles = import.meta.glob('../../../assets/images/app/playmat.{webp,png,jpg,jpeg}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;
const playmat: string | undefined = Object.values(playmatFiles)[0];

export const IMG = { cardBack, core, soulCore, playmat };

/** ภาพ Gem Symbol ตามสี: assets/images/app/gem_symbol/<สี>_gem_symbol.webp (red/purple/green/white/yellow/blue) */
const gemFiles = import.meta.glob('../../../assets/images/app/gem_symbol/*_gem_symbol.{webp,png}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;
export const GEM_IMG: Record<string, string> = Object.fromEntries(
  Object.entries(gemFiles).map(([path, url]) => [path.split('/').pop()!.replace(/_gem_symbol\.[^.]+$/, ''), url]),
);

/** สัญลักษณ์ลดคอสต์ตามสี (หน้าขยายการ์ด): assets/images/app/gem_reduce_symbol/ico_<สี>.webp (ม่วง = pup · อัลติเมท = ultimate) */
const reduceFiles = import.meta.glob('../../../assets/images/app/gem_reduce_symbol/ico_*.{png,webp}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;
const REDUCE_KEY: Record<string, string> = { pup: 'purple' };
export const REDUCE_IMG: Record<string, string> = Object.fromEntries(
  Object.entries(reduceFiles).map(([path, url]) => {
    const k = path.split('/').pop()!.replace(/^ico_/, '').replace(/\.[^.]+$/, '');
    return [REDUCE_KEY[k] ?? k, url];
  }),
);

/** แถบ BP/คอร์ ตามเลเวล (หน้าขยายการ์ด): assets/images/app/barge_lv/bg_bpcore_lv<N>.webp (ช่องหกเหลี่ยมซ้าย = จำนวนคอร์ · ครึ่งขวา = BP) */
const bargeFiles = import.meta.glob('../../../assets/images/app/barge_lv/bg_bpcore_lv*.{png,webp}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;
export const LEVEL_BADGE_IMG: Record<number, string> = Object.fromEntries(
  Object.entries(bargeFiles).map(([path, url]) => [Number(path.match(/lv(\d)/)![1]), url]),
);

/**
 * เหรียญแรงก์ (ยังไม่มีระบบแรงก์ · หน้า DUEL "แรงก์ เร็ว ๆ นี้"): assets/images/app/rank_medals/<ลำดับ>_<ขั้น>_<ระดับ>.webp 512×512
 * key = "Bronze_IV" … "Supreme_I" / "Extra_Supreme" · RANK_MEDALS = เรียงจากต่ำสุดไปสูงสุด
 * (Bronze–Gold ระดับ IV→I · Platinum–Supreme ระดับ V→I · ระดับ I มีแสงเรืองรอบเหรียญ)
 */
const medalFiles = import.meta.glob('../../../assets/images/app/rank_medals/*.{png,webp}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;
const ROMAN = ['V', 'IV', 'III', 'II', 'I'];
export const RANK_MEDALS: { key: string; url: string }[] = Object.entries(medalFiles)
  .map(([path, url]) => {
    const m = path.split('/').pop()!.replace(/\.[^.]+$/, '').match(/^(\d+)_(.+?)(?:_(V|IV|III|II|I))?$/)!;
    return { order: Number(m[1]) * 10 + (m[3] ? ROMAN.indexOf(m[3]) : 0), key: m[3] ? `${m[2]}_${m[3]}` : m[2]!, url };
  })
  .sort((a, b) => a.order - b.order)
  .map(({ key, url }) => ({ key, url }));
export const RANK_MEDAL_IMG: Record<string, string> = Object.fromEntries(RANK_MEDALS.map((m) => [m.key, m.url]));

/**
 * ภาพการ์ด: assets/images/cards/<ต้นรหัส>/<cardNo>.webp|png|jpg (เช่น BS31/BS31-X01.webp)
 * โหลดอัตโนมัติทุกไฟล์ในโฟลเดอร์ ชื่อไฟล์ (ไม่รวมนามสกุล) = cardNo
 */
const cardImages = import.meta.glob('../../../assets/images/cards/**/*.{webp,png,jpg,jpeg}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

const CARD_ART: Record<string, string> = {};
for (const [path, url] of Object.entries(cardImages)) {
  const cardNo = path.split('/').pop()!.replace(/\.[^.]+$/, '');
  CARD_ART[cardNo] = url;
}

/**
 * ภาพการ์ดย่อ (กว้าง CARD_THUMB_W px) จาก npm run thumbs: assets/images/card-thumbs/<ต้นรหัส>/<รหัส>.webp
 * ใช้บนกระดาน/มือ/พัดการ์ด (หน่วยความจำภาพลดราว 3/4) · ไม่มีภาพย่อ = ใช้ภาพเต็ม
 */
const thumbImages = import.meta.glob('../../../assets/images/card-thumbs/**/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;
const CARD_THUMB: Record<string, string> = {};
for (const [path, url] of Object.entries(thumbImages)) CARD_THUMB[path.split('/').pop()!.replace(/\.[^.]+$/, '')] = url;
/** ความกว้างภาพย่อ (ตรงกับ THUMB_W ใน scripts/card-thumbs.mjs) */
export const CARD_THUMB_W = 360;
/** URL ภาพย่อของการ์ด (ไม่มี = ภาพเต็ม) */
export const cardThumb = (cardNo: string): string | undefined => CARD_THUMB[cardNo] ?? CARD_ART[cardNo];

/** URL ภาพของการ์ด หรือ undefined ถ้ายังไม่มีภาพ */
export const cardArt = (cardNo: string): string | undefined => CARD_ART[cardNo];

/**
 * ภาพตัวละครที่ตัดพื้นหลังแล้ว (PNG/WebP โปร่งใส) สำหรับ Cut-in แบบ NewGen: assets/images/cutin/<cardNo>.webp
 * มี = ฉาก Cut-in ใช้ตัวละครลอยแทนการ์ดเต็มใบ · ไม่มี = การ์ดเต็มใบแบบเดิม
 */
const cutinImages = import.meta.glob('../../../assets/images/cutin/*.{webp,png}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;
const CUTIN_ART: Record<string, string> = {};
for (const [path, url] of Object.entries(cutinImages)) CUTIN_ART[path.split('/').pop()!.replace(/\.[^.]+$/, '')] = url;
export const cutinArt = (cardNo: string): string | undefined => CUTIN_ART[cardNo];

/**
 * ภาพการ์ดโหลดไม่สำเร็จ (เน็ตสะดุด / แคชในเครื่องเสีย): ลองใหม่สูงสุด 2 ครั้งด้วย URL ที่ต่อท้าย ?r= (ข้ามแคชเดิม · เซิร์ฟเวอร์ไม่สนพารามิเตอร์นี้)
 * ใช้เป็น onError ของ <img> ภาพการ์ด
 */
export function retryImage(e: { currentTarget: HTMLImageElement }): void {
  const img = e.currentTarget;
  const n = Number(img.dataset.retry ?? 0);
  if (n >= 2) return;
  img.dataset.retry = String(n + 1);
  const base = img.src.split('?')[0];
  setTimeout(() => {
    if (img.isConnected) img.src = `${base}?r=${Date.now()}`;
  }, n === 0 ? 300 : 2000);
}

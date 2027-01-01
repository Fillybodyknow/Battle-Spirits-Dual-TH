/**
 * จำลองระบบซอง: เล่นวันละกี่เกม กี่วันถึงจะได้เด็คแข่งหนึ่งเด็ค (npm run pack-economy)
 * ใช้ตัวเลขจริงจาก apps/web/src/packs/economy.ts · เด็คเป้าหมาย = สุ่มการ์ดจาก 3 ชุด ตามสัดส่วนระดับของเด็คแข่งทั่วไป
 */
import { loadAllCards, SD01_DECK, SD02_DECK, SD03_DECK, SD04_DECK } from '../packages/cards/src/index';
import { HIDDEN_SETS } from '../packages/cards/src/hidden-sets';
import { addCard, BACK, CRAFT, dustKey, GAME_COINS, LEVELS, NONE, PACK_PRICE, RATES, tally, UPGRADE, WELCOME, type Collection, type Level, type Owned } from '../apps/web/src/packs/economy';
import { DAILY_COINS, LOGIN, WEEKLY_COINS } from '../apps/web/src/packs/missions';
import { buildPools, openMixedPack } from '../apps/web/src/packs/packLogic';

const RUNS = 200;
/** [ชนิดการ์ดต่อระดับ] ใบละ 3 (XX ใบเดียว) รวม 40 ใบ */
const TARGET = { X: 3, M: 3, R: 4, U: 2, C: 1, XX: 1 };
let seed = 20270101;
const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
const pick = <T,>(a: readonly T[]): T => a[Math.floor(rand() * a.length)]!;

const cards = loadAllCards().all().filter((c) => !HIDDEN_SETS.includes(c.set));
const rarity = new Map(cards.map((c) => [c.cardNo, dustKey(c.rarity)]));
const pools = buildPools(cards);
const all = pools[0]!;
const boxes = pools.slice(1);
const starter = tally([SD01_DECK, SD02_DECK, SD03_DECK, SD04_DECK].flatMap((d) => [...d]));

function run(games: number, scrap: boolean, up = UPGRADE): { days: number; packs: number } {
  const col: Record<string, Owned> = {};
  for (const [no, [n]] of Object.entries(starter as Collection)) col[no] = [Math.min(3, n), 0, 0];
  const mine = [pick(boxes), pick(boxes), pick(boxes)];
  const want = new Map<string, number>();
  for (const [r, kinds] of Object.entries(TARGET)) {
    for (let i = 0; i < kinds; i++) {
      const from = mine.flatMap((b) => b.byRarity[r as 'X'] ?? []);
      const list = from.length ? from : (all.byRarity[r as 'X'] ?? []);
      want.set(pick(list), r === 'XX' ? 1 : 3);
    }
  }
  const dust = { ...WELCOME.dust };
  let coins = WELCOME.coins;
  let packs = 0;
  const pity: Record<string, number> = {};
  const open = () => {
    packs++;
    for (const c of openMixedPack(mine[packs % 3]!, all, RATES, rand, pity, (no) => !!col[no]?.[0])) {
      col[c.cardNo] = addCard(col[c.cardNo] ?? NONE, c.foil);
    }
  };
  /** ผงพอสร้างใบที่ขาดไหม: ไล่จากระดับล่าง ส่วนที่เหลืออัปเกรดขึ้นไปช่วยระดับบน */
  const enough = () => {
    const have: Record<Level, number> = { ...dust };
    {
      for (const [no, o] of Object.entries(col)) {
        // เก็บใบที่ต้องใช้ + ใบของ Starter (ฟอยไว้ย่อยก่อน: ได้มากกว่า)
        let spare = o[0] - (scrap ? Math.max(want.get(no) ?? 0, Math.min(3, starter[no]?.[0] ?? 0)) : 3);
        for (const [n, f] of [[o[2], 'rainbow'], [o[1], 'white'], [o[0] - o[1] - o[2], 'plain']] as const) {
          const k = Math.max(0, Math.min(spare, n));
          have[rarity.get(no)!] += k * BACK[f];
          spare -= k;
        }
      }
    }
    for (const [no, k] of want) have[rarity.get(no)!] -= Math.max(0, k - (col[no]?.[0] ?? 0)) * CRAFT;
    let carry = 0;
    for (const l of LEVELS) {
      const left = have[l] + carry;
      if (left < 0) return false;
      carry = Math.floor(left / up);
    }
    return true;
  };
  for (let i = 0; i < WELCOME.tickets; i++) open();
  for (let day = 0; ; day++) {
    if (enough()) return { days: day, packs };
    for (let g = 0; g < games; g++) coins += rand() < 0.5 ? GAME_COINS.casual.win : GAME_COINS.casual.lose;
    // ทำภารกิจรายวันได้ครบเมื่อเล่นตั้งแต่ 3 เกม · รายสัปดาห์ครบ 7 เมื่อเล่นตั้งแต่ 15 เกมต่อสัปดาห์ (น้อยกว่านั้นได้ครึ่ง)
    coins += Math.min(4, games + 1) * DAILY_COINS;
    if (day % 7 === 6) coins += (games * 7 >= 15 ? 7 : 3) * WEEKLY_COINS;
    const gift = LOGIN[day % 7]!;
    coins += gift.coins ?? 0;
    for (const l of LEVELS) dust[l] += gift.dust?.[l] ?? 0;
    for (let i = 0; i < (gift.tickets ?? 0); i++) open();
    while (coins >= PACK_PRICE) (coins -= PACK_PRICE), open();
    if (day > 400) return { days: day, packs };
  }
}
/** ใส่เลขหลายตัวเพื่อเทียบอัตราอัปเกรดผง: npm run pack-economy -- 3 5 10 */
const ups = process.argv.slice(2).map(Number).filter((n) => n > 0);
for (const up of ups.length ? ups : [UPGRADE]) {
  console.log(`\nอัปเกรดผง ${up} → 1`);
  for (const games of [2, 4, 8]) {
    for (const scrap of [false, true]) {
      const r = Array.from({ length: RUNS }, () => run(games, scrap, up)).sort((a, b) => a.days - b.days);
      const at = (q: number) => r[Math.floor(RUNS * q)]!;
      console.log(`วันละ ${games} เกม · ${scrap ? 'ย่อยใบที่ไม่ใช้' : 'เก็บทุกใบ      '} → ครึ่งหนึ่งได้เด็คใน ${at(0.5).days} วัน (โชคดี ${at(0.1).days} · โชคร้าย ${at(0.9).days}) · เปิด ${at(0.5).packs} ซอง`);
    }
  }
}

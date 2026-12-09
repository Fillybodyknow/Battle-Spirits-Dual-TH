/**
 * สนามทดลอง (เฉพาะ dev server · ไม่อยู่ใน build จริง): พิมพ์ในคอนโซล `__scenario('seal')`
 * เปิดเกมเครื่องเดียวสองคน (สลับมุมมองตามเทิร์น) ที่จัดการ์ด/คอร์ไว้แล้ว ใช้ลองกลไกใหม่ด้วยมือ
 */
import { createGame, type GameState, type PlayerId } from '@bs/engine';
import { db, useGame } from '../store';

type Setup = (s: GameState, put: Put, hand: Hand) => void;
type Put = (player: PlayerId, name: string, cores: number, opts?: { soul?: boolean; exhausted?: boolean }) => string;
type Hand = (player: PlayerId, name: string) => string;

const FILLER = 'มุฉะดาริว'; // สีแดง คอสต์ 1 ไม่มีเอฟเฟกต์

const SCENARIOS: Record<string, { title: string; setup: Setup }> = {
  quickseal: {
    title: 'Quick Seal (มิสทรัล-บิท)',
    setup: (s, put, hand) => {
      // โซลคอร์อยู่ในรีเสิร์ฟ: โจมตีด้วยตัวไหนก็ได้ → Flash ของเรา → อัญเชิญมิสทรัล-บิทด้วย Quick (วางโซลคอร์บนตัวมัน) → Seal
      put('p1', 'โคจู ไซโอ', 2);
      put('p1', 'สัตว์หอกลำดับที่หก ยาริอาราชิ', 2);
      hand('p1', 'สิบสองจักรพรรดิเทพแห่งปีเถาะ มิสทรัล-บิท');
      hand('p1', 'สัตว์กระโดดลำดับที่สอง ดร็อปล็อป');
      hand('p1', 'จัมปิ้งไบนด์');
      put('p2', FILLER, 3, { exhausted: true });
      put('p2', FILLER, 1, { exhausted: true });
      put('p2', 'ราชาเฮจู เบลโซมะ', 4);
      for (let i = 0; i < 4; i++) hand('p2', FILLER);
    },
  },
  seal: {
    title: 'Seal + อิมาจินเบรฟ',
    setup: (s, put, hand) => {
      // ผู้เล่น 1: เอ็กซ์ซี้ด Lv3 (มีโซลคอร์ = Seal ได้ตอนโจมตี) · ผู้รวมร่างอิมาจิน 2 ตัว (คอสต์ 4) · มังกรมารเดสเลอร์
      put('p1', 'สิบสองจักรพรรดิเทพแห่งปีมะเมีย เอ็กซ์ซี้ด', 4, { soul: true });
      put('p1', 'โคจู ไซโอ', 2);
      put('p1', 'สัตว์หอกลำดับที่หก ยาริอาราชิ', 2);
      hand('p1', 'เทพมารมังกร');
      hand('p1', 'เทพมารกระต่าย');
      hand('p1', 'สิบสองจักรพรรดิเทพแห่งปีเถาะ มิสทรัล-บิท');
      hand('p1', 'เอ็มเพอเรอร์เฟลม');
      hand('p1', 'จัมปิ้งไบนด์');
      // ผู้เล่น 2: สปิริตเสื่อมสภาพ 2 ตัว (เป้าของอิมาจิน / Leap) + ฟื้นสภาพ 2 ตัว (ไว้ป้องกัน / โจมตีกลับให้ลองปลด Seal)
      put('p2', 'มังกรมาร เดสเลอร์', 3, { exhausted: true });
      put('p2', FILLER, 3, { exhausted: true });
      put('p2', 'ราชาเฮจู เบลโซมะ', 4);
      put('p2', FILLER, 1);
      for (let i = 0; i < 4; i++) hand('p2', FILLER);
    },
  },
  lethal: {
    title: 'ไลฟ์หมดจากเอฟเฟกต์ (อัลติเมท ไก-อสุรา U Trigger)',
    setup: (s, put, hand) => {
      // ผู้เล่น 1: ไก-อสุรา Lv3 + สปิริตที่มีคอร์ 3 เม็ด (ให้ U Trigger ฮิตแล้วย้ายคอร์มาได้ → ส่งไลฟ์เม็ดสุดท้าย)
      // ผู้เล่น 2: ไลฟ์ 1 · บนสุดเด็ค = คอสต์ 1 (ฮิตแน่นอน) · ไม่ต้องป้องกัน: เกมจบตอน U Trigger ทำงานเลย
      put('p1', 'อัลติเมท ไก-อสุรา', 1);
      put('p1', FILLER, 3);
      put('p2', FILLER, 1);
      lifeTo(s, 'p2', 1);
      for (let i = 0; i < 4; i++) hand('p2', FILLER);
    },
  },
  negate: {
    title: 'ไร้ผล (มาโกะอิจิ) + สูญเสียเอฟเฟกต์ (เวก้า)',
    setup: (s, put, hand) => {
      // ผู้เล่น 1 ใช้เมจิค "นีโอ ดับเบิ้ลดรอว์" → ผู้เล่น 2 ส่งโซลคอร์บนมาโกะอิจิ (Lv3) = เมจิคไร้ผล
      // แล้วอัญเชิญ "พัดพิณดวงดาว เวก้า" → เลือกสปิริตคู่แข่ง 1 ตัว = สูญเสียเอฟเฟกต์ทั้งหมด (ป้าย "ไร้เอฟเฟกต์" ค้างบนการ์ด)
      put('p1', FILLER, 3);
      put('p1', FILLER, 1);
      hand('p1', 'นีโอ ดับเบิ้ลดรอว์');
      hand('p1', 'พัดพิณดวงดาว เวก้า');
      put('p2', 'ขุนพลน่ารักที่สุดรุ่นที่เจ็ด มาโกะอิจิ', 3, { soul: true });
      put('p2', 'ราชาเฮจู เบลโซมะ', 4);
      for (let i = 0; i < 4; i++) hand('p2', FILLER);
    },
  },
  myouou: {
    title: 'ไร้ผลจากความสามารถถาวร (เมียวโอดาบแดง)',
    setup: (s, put, hand) => {
      // ผู้เล่น 1 จบเมนสเต็ป → แอทแท็คสเต็ปของเรา: สปิริตคู่แข่งคอสต์ไม่เกิน 4 ทั้งหมดเอฟเฟกต์ไม่ทำงาน (ฉากไร้ผลพร้อมกันทุกใบ)
      put('p1', 'เมียวโอดาบแดง', 1);
      put('p2', 'นักรบเครื่องกล ไซอุน', 1);
      put('p2', 'ขุนพลเครื่องกล ชิงุเระ', 1);
      put('p2', 'ราชาเฮจู เบลโซมะ', 4);
      for (let i = 0; i < 4; i++) hand('p2', FILLER);
    },
  },
  lethaldirect: {
    title: 'ไลฟ์หมดจากการโจมตีตรง (ไว้เทียบกับ lethal)',
    setup: (s, put, hand) => {
      // ผู้เล่น 1 โจมตีด้วยสปิริตตัวไหนก็ได้ · ผู้เล่น 2 ไลฟ์ 1 ไม่มีสปิริตป้องกัน
      put('p1', FILLER, 3);
      lifeTo(s, 'p2', 1);
      for (let i = 0; i < 4; i++) hand('p2', FILLER);
    },
  },
};

/** ไลฟ์ของผู้เล่นเหลือ n เม็ด (ที่เกินย้ายไปรีเสิร์ฟ · โซลคอร์ไม่อยู่ในไลฟ์) */
function lifeTo(s: GameState, player: PlayerId, n: number): void {
  const p = s.players[player];
  p.reserve.push(...p.life.slice(n));
  p.life = p.life.slice(0, n);
}

let seq = 0;

export function startScenario(name: string): string {
  const sc = SCENARIOS[name];
  if (!sc) return `ไม่มีสนาม "${name}" · มี: ${Object.keys(SCENARIOS).join(', ')}`;
  const byName = (n: string) => {
    const c = db.all().find((x) => x.name === n);
    if (!c) throw new Error(`ไม่พบการ์ด ${n}`);
    return c.cardNo;
  };
  const deck = Array<string>(40).fill(byName(FILLER));
  let s = createGame({ db, decks: { p1: deck, p2: deck }, seed: Date.now() % 100000, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
  s = structuredClone(s);
  const newCore = (player: PlayerId, soul = false) => {
    const id = `sc-core-${++seq}`;
    s.cores[id] = { id, owner: player, isSoul: soul };
    return id;
  };
  const put: Put = (player, n, cores, opts = {}) => {
    const id = `sc-card-${++seq}`;
    const ids = Array.from({ length: cores }, () => newCore(player));
    if (opts.soul) {
      const sc = s.players[player].reserve.find((c) => s.cores[c]!.isSoul);
      if (sc) {
        s.players[player].reserve = s.players[player].reserve.filter((c) => c !== sc);
        ids[0] = sc;
      }
    }
    s.cards[id] = { id, cardNo: byName(n), owner: player, state: opts.exhausted ? 'exhausted' : 'refresh', cores: ids, turnBp: 0, usedThisTurn: [], braves: [] };
    s.players[player].field.push(id);
    return id;
  };
  const hand: Hand = (player, n) => {
    const id = `sc-card-${++seq}`;
    s.cards[id] = { id, cardNo: byName(n), owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.players[player].hand.push(id);
    return id;
  };
  // มือเริ่มต้น (การ์ดเติมเด็ค) กลับเข้าเด็ค: ในมือมีแค่การ์ดของสนามนี้
  for (const p of ['p1', 'p2'] as const) {
    s.players[p].deck.push(...s.players[p].hand);
    s.players[p].hand = [];
  }
  sc.setup(s, put, hand);
  useGame.setState({ fixedView: false });
  useGame.getState().startScripted(s);
  return `เริ่มสนาม "${sc.title}" · เทิร์นของผู้เล่น 1 (เมนสเต็ป)`;
}

declare global {
  interface Window {
    __scenario?: (name?: string) => string;
  }
}

window.__scenario = (name = 'seal') => startScenario(name);

// เปิดสนามด้วยลิงก์: http://localhost:4352/?scenario=lethal (ไม่ต้องพิมพ์ในคอนโซล · เบราว์เซอร์กันการวางข้อความในคอนโซล)
// รอจนล็อกอินแล้วอยู่หน้าหลัก แล้วเริ่มสนามครั้งเดียว
{
  const want = new URLSearchParams(location.search).get('scenario');
  if (want) {
    const timer = setInterval(() => {
      if (useGame.getState().screen !== 'home') return;
      clearInterval(timer);
      console.log(startScenario(want));
    }, 500);
  }
}

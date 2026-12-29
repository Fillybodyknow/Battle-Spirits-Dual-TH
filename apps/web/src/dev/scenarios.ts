/**
 * สนามทดลอง (เฉพาะ dev server · ไม่อยู่ใน build จริง): พิมพ์ในคอนโซล `__scenario('seal')`
 * เปิดเกมเครื่องเดียวสองคน (สลับมุมมองตามเทิร์น) ที่จัดการ์ด/คอร์ไว้แล้ว ใช้ลองกลไกใหม่ด้วยมือ
 */
import { createGame, type GameState, type PlayerId } from '@bs/engine';
import { cutinElement, db, playFxSounds, useGame } from '../store';
import { portalRoot } from '../portal';

type Setup = (s: GameState, put: Put, hand: Hand) => void;
type Put = (player: PlayerId, name: string, cores: number, opts?: { soul?: boolean; exhausted?: boolean }) => string;
type Hand = (player: PlayerId, name: string) => string;

const FILLER = 'มุฉะดาริว'; // สีแดง คอสต์ 1 ไม่มีเอฟเฟกต์

const SCENARIOS: Record<string, { title: string; fixedView?: boolean; setup: Setup }> = {
  cutin: {
    // ลองฉาก Cut-in X-Rare ทุกสี: __cutin(สี) ในคอนโซล (เล่นฉากของการ์ดบนสนามซ้ำ ไม่เปลี่ยน state)
    title: 'Cut-in X-Rare ทุกสี (เรียก __cutin("red") ฯลฯ)',
    setup: (s, put, hand) => {
      for (const n of CUTIN_CARDS) put('p1', n, 3);
      put('p2', FILLER, 1);
      for (let i = 0; i < 4; i++) hand('p2', FILLER);
    },
  },
  summon: {
    // ลงการ์ดจริงจากมือ (ฉาก Cut-in ตามการเล่นปกติ ไม่ใช่เล่นซ้ำ): การ์ด X-Rare ครบทุกสีในมือ + คอร์ในรีเสิร์ฟพอลงได้หมด
    title: 'ลงการ์ด X-Rare ทุกสีจากมือ (Cut-in จริง)',
    setup: (s, put, hand) => {
      for (const n of CUTIN_CARDS) hand('p1', n);
      const p = s.players.p1;
      for (let i = 0; i < 60; i++) {
        const id = `sc-core-${++seq}`;
        s.cores[id] = { id, owner: 'p1', isSoul: false };
        p.reserve.push(id);
      }
      put('p2', FILLER, 1);
      put('p2', FILLER, 1);
      for (let i = 0; i < 4; i++) hand('p2', FILLER);
    },
  },
  onstage: {
    // On Stage ของดีว่า: ขึ้นเวที → Cut-in (X-Rare) → ลงสนาม · จบเมนสเต็ปเข้าแอทแท็คสเต็ป แล้วแตะสปิริต → On Stage
    title: 'On Stage ดีว่า (X-Rare = ขึ้นเวทีแล้วต่อด้วย Cut-in · คาซาเนะ = ไม่ใช่ X-Rare เทียบ)',
    setup: (s, put, hand) => {
      put('p1', 'เรย์-โอบะ', 3);
      put('p1', 'โนอา-เฟลอร์', 3);
      put('p1', 'คาซาเนะ', 1);
      hand('p1', '[นางฟ้าจรัสแสง] เรย์-โอบะ');
      hand('p1', '[ชุดนักเรียน] โนอา-เฟลอร์');
      hand('p1', '[แมวน้อยจอมซน] คาซาเนะ');
      const p = s.players.p1;
      for (let i = 0; i < 20; i++) {
        const id = `sc-core-${++seq}`;
        s.cores[id] = { id, owner: 'p1', isSoul: false };
        p.reserve.push(id);
      }
      put('p2', FILLER, 1);
      for (let i = 0; i < 4; i++) hand('p2', FILLER);
    },
  },
  deadbalance: {
    // ผู้เล่นรายงาน 86.11.4: โกคิโจมตี → เทนเซย์ป้องกัน → Flash ใช้เดดลี่บาลานซ์ (จ่ายด้วยโซลคอร์)
    title: 'เดดลี่บาลานซ์ระหว่างการต่อสู้ (โกคิ + เซ็นคิ vs เทนเซย์)',
    setup: (s, put, hand) => {
      put('p1', 'โกคิ', 4);
      put('p1', 'เซ็นคิ', 1);
      put('p1', 'เซ็นคิ', 1);
      put('p1', 'ผู้ทรยศ เบทเรเยอร์-เดมอน', 2);
      hand('p1', 'เดดลี่บาลานซ์');
      put('p2', 'หกขุนศึกเซ็นโงคุ เทนเซย์', 9, { soul: true });
      put('p2', 'แผ่นดินดาวกระจาย', 1);
      for (let i = 0; i < 2; i++) hand('p2', FILLER);
    },
  },
  shownaccel: {
    // เดลฟินิวต์: วางการ์ด Accel หลายใบนอกมือ แล้วเจ้าของเทิร์นเลือกลำดับ (Q6163)
    title: 'เดลฟินิวต์ + วาลิน / ชิฟฟอน / แอนโดรเมดา (เลือกลำดับ Accel)',
    setup: (s, put, hand) => {
      for (let i = 0; i < 3; i++) put('p1', 'ยาริสควิด', 1);
      hand('p1', 'มังกรต้นกำเนิดแห่งสีเหลือง เดลฟินิวต์');
      hand('p1', 'ราชาวานรลำดับที่เจ็ด วาลิน');
      hand('p1', 'เทพภูตอาหารเลิศรส เอแคลร์-ชิฟฟอน');
      hand('p1', 'นักบวชภูต แอนโดรเมดา');
      put('p2', FILLER, 1);
      put('p2', 'สาวกลำดับที่หนึ่ง เรเดีย', 1);
      for (let i = 0; i < 3; i++) hand('p2', FILLER);
    },
  },
  kagemusha: {
    // ใช้พลิกเสื่อทาทามิเล็งสปิริตที่มีโซลคอร์ของผู้เล่น 2 → การ์ด Kagemusha ในมือใช้ได้ 2 แบบ (จ่ายคอสต์ / เสื่อมสภาพเน็กซัส) = เมนูบนการ์ด
    title: 'Kagemusha (เลือก จ่ายคอสต์ / ไม่จ่ายคอสต์)',
    setup: (s, put, hand) => {
      put('p1', FILLER, 1);
      hand('p1', 'เคล็ดวิชาพลิกเสื่อทาทามิ');
      hand('p1', 'เคล็ดวิชาพลิกเสื่อทาทามิ');
      put('p2', FILLER, 1, { soul: true });
      put('p2', 'อู่พิทักษ์สวรรค์', 0);
      hand('p2', 'นักรบเครื่องกล S23');
      hand('p2', 'แปดอัศวินเก็นจิ ทสึคิดาสุ แลนเซอร์');
      hand('p2', FILLER);
    },
  },
  handpeek: {
    // ฟีนิกซ์โกเล็มลงสนาม = ดูมือคู่แข่ง ทิ้งเมจิค 1 ใบ · มือคู่แข่งไม่มีเมจิค = แค่เปิดให้ดู (แผง HandPeek อ่านต่อได้)
    title: 'เปิดมือคู่แข่ง (ฟีนิกซ์โกเล็ม · ไม่มีเมจิคให้ทิ้ง)',
    setup: (s, put, hand) => {
      for (let i = 0; i < 3; i++) put('p1', 'ยาริสควิด', 1);
      hand('p1', 'อัลติเมท ฟีนิกซ์โกเล็ม');
      put('p2', FILLER, 1);
      for (let i = 0; i < 5; i++) hand('p2', i === 2 ? 'ยาริสควิด' : FILLER);
    },
  },
  burstkeep: {
    // Q6321: เบิร์สที่กันตัวเองระหว่าง Seal ถูกหงายให้ดูแล้วคว่ำกลับ
    title: 'เบิร์สไม่ถูกทิ้ง (แอสเคลปิโอซ REVIVAL ระหว่าง Seal)',
    setup: (s, put, hand) => {
      for (let i = 0; i < 4; i++) put('p1', FILLER, 1);
      hand('p1', 'สุดยอด-เทพมารอัคคี');
      put('p2', FILLER, 1);
      hand('p2', 'เทพจักรพรรดิราชันอสรพิษ แอสเคลปิโอซ (REVIVAL)');
      const z = s.players.p2;
      z.burst = z.hand.pop()!;
      const soul = z.reserve.find((c) => s.cores[c]!.isSoul)!;
      z.reserve = z.reserve.filter((c) => c !== soul);
      z.life.unshift(soul);
    },
  },
  handpeek2: {
    title: 'เปิดมือคู่แข่ง (ฟีนิกซ์โกเล็ม · มีเมจิคให้เลือกทิ้ง)',
    setup: (s, put, hand) => {
      for (let i = 0; i < 3; i++) put('p1', 'ยาริสควิด', 1);
      hand('p1', 'อัลติเมท ฟีนิกซ์โกเล็ม');
      put('p2', FILLER, 1);
      for (let i = 0; i < 4; i++) hand('p2', i === 1 ? 'ธันเดอร์แทคติกส์' : FILLER);
    },
  },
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
  accel: {
    title: 'Accel + เนโร-ดรากดิอุส (BS37 แดง)',
    setup: (s, put, hand) => {
      // เมนสเต็ป: ใช้ Accel [Main] ของเทอร์บิวเลนซ์ (จั่ว 2 → การ์ดไปนอกมือ) · อัญเชิญเนโรใบที่สองด้วยการเสื่อมสภาพเนโร Lv2
      // แอทแท็คสเต็ป: โจมตี → Flash ใช้ Accel [Flash] ของสปิโนสเลกเกอร์ (สปิริตเรา BP+5000)
      put('p1', 'ราชามังกรคลั่ง เนโร-ดรากดิอุส', 3);
      put('p1', FILLER, 1);
      hand('p1', 'มังกรเร่งความเร็วลำดับที่เจ็ด เทอร์บิวเลนซ์');
      hand('p1', 'สปิโนสเลกเกอร์');
      hand('p1', 'ราชามังกรคลั่ง เนโร-ดรากดิอุส');
      put('p2', FILLER, 1);
      for (let i = 0; i < 4; i++) hand('p2', FILLER);
    },
  },
  attacksfx: {
    title: 'เสียงวิ่งชนตามสี (Rare ลงมา BP < 15000 · ไฟล์ปกติ)',
    setup: (s, put, hand) => attackSfxSetup(put, hand, ATTACK_PLAIN),
  },
  attacksfxbig: {
    title: 'เสียงวิ่งชนตามสี (Master Rare ขึ้นไป · ไฟล์ Big)',
    setup: (s, put, hand) => attackSfxSetup(put, hand, ATTACK_BIG),
  },
  elements: {
    title: 'FX ธาตุทั้ง 6 สี (ปกติ + Big)',
    setup: (s, put, hand) => elementsSetup(put, hand),
  },
  // ลิงก์เดิม: เท่ากับ elements
  wind: {
    title: 'FX ธาตุทั้ง 6 สี (ปกติ + Big)',
    setup: (s, put, hand) => elementsSetup(put, hand),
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
  negateall: {
    title: 'สูญเสียเอฟเฟกต์ทั้งสนาม (เบิร์ส มิคาซึกิ)',
    setup: (s, put, hand) => {
      // ผู้เล่น 1 จบเมนสเต็ป → โจมตีด้วยซัน-ดาร์ก → ผู้เล่น 2 ป้องกันด้วยมุฉะดาริว (ถูกทำลาย) → เปิดเบิร์ส มิคาซึกิ
      // = สปิริต/เน็กซัสของผู้เล่น 1 ทั้งหมดสูญเสียเอฟเฟกต์พร้อมกัน (effectsLostAll)
      put('p1', 'อัครเทวดา ซัน-ดาร์ก', 2);
      put('p1', 'นางฟ้าวาทยกร มาเอสเทล', 2);
      put('p1', 'ทวีปแห่งหุบผาหินแหลมคม', 1);
      put('p2', FILLER, 1);
      burst(s, hand('p2', 'ดาบชีพอัสนี มิคาซึกิ'));
      for (let i = 0; i < 4; i++) hand('p2', FILLER);
    },
  },
  negatelock: {
    title: 'สูญเสียเอฟเฟกต์ + โจมตี/ป้องกันไม่ได้ (เบิร์สสแนป)',
    setup: (s, put, hand) => {
      // ผู้เล่น 1 จบเมนสเต็ป → โจมตีด้วยซัน-ดาร์ก → ผู้เล่น 2 ไม่ป้องกัน → เสียไลฟ์ → เปิดเบิร์ส เบิร์สสแนป
      // → จ่ายคอสต์ใช้ Flash → เลือกสปิริตของผู้เล่น 1 = สูญเสียเอฟเฟกต์ + ป้าย "โจมตี/ป้องกันไม่ได้"
      put('p1', 'อัครเทวดา ซัน-ดาร์ก', 2);
      put('p1', 'นางฟ้าวาทยกร มาเอสเทล', 2);
      burst(s, hand('p2', 'เบิร์สสแนป'));
      for (let i = 0; i < 4; i++) hand('p2', FILLER);
    },
  },
  honesumi: {
    title: 'เมจิคไร้ผลเพราะไม่จ่ายคอสต์เพิ่ม (โฮเนะสุมิ)',
    setup: (s, put, hand) => {
      // ผู้เล่น 1 จบเมนสเต็ป → โจมตี → Flash ใช้เมจิค "ไซเลนท์วอลล์" (จบแอทแท็คสเต็ป)
      // → โฮเนะสุมิของผู้เล่น 2 (มีโซลคอร์) ส่งโซลคอร์ลงแทรช → ผู้เล่น 1 เลือกไม่จ่ายคอสต์เพิ่ม 2 = เมจิคไร้ผล
      put('p1', 'อัครเทวดา ซัน-ดาร์ก', 2);
      put('p1', FILLER, 1);
      hand('p1', 'ไซเลนท์วอลล์');
      put('p2', 'โฮเนะสุมิ', 1, { soul: true });
      for (let i = 0; i < 4; i++) hand('p2', FILLER);
    },
  },
  elsha: {
    title: 'ไร้ผลจากความสามารถถาวร (เอลชา · แอทแท็คสเต็ปของคู่แข่ง)',
    setup: (s, put, hand) => {
      // ผู้เล่น 1 จบเมนสเต็ป → แอทแท็คสเต็ปของผู้เล่น 1: สปิริตที่มีการ์ดอยู่ใต้ตั้งแต่ 2 ใบ (ซัน-ดาร์กตัวซ้าย) สูญเสียเอฟเฟกต์
      // ตัวขวา (ใต้ 1 ใบ) ไม่โดน ไว้เทียบ
      under(s, hand, put('p1', 'อัครเทวดา ซัน-ดาร์ก', 2), 2);
      under(s, hand, put('p1', 'อัครเทวดา ซัน-ดาร์ก', 2), 1);
      put('p2', 'เจ้าหญิงตกสวรรค์ เอลชา', 2);
      for (let i = 0; i < 4; i++) hand('p2', FILLER);
    },
  },
  no38: {
    title: 'ไร้ผลจากความสามารถถาวร (No.38 เลิฟพรินเซส · เน็กซัส)',
    setup: (s, put, hand) => {
      // ผู้เล่น 1 ย้ายโซลคอร์จากรีเสิร์ฟไปวางบน No.38 (Lv2 + มีโซลคอร์) → เน็กซัสของผู้เล่น 2 ที่ไม่มี "No." สูญเสียเอฟเฟกต์
      // (No.17 ของผู้เล่น 2 ไม่โดน ไว้เทียบ)
      put('p1', 'No.38 เลิฟพรินเซส', 1);
      put('p1', FILLER, 1);
      put('p2', 'ทวีปแห่งหุบผาหินแหลมคม', 1);
      put('p2', 'No.17 สโตนริเวอร์', 1);
      put('p2', FILLER, 1);
      for (let i = 0; i < 4; i++) hand('p2', FILLER);
    },
  },
  presnake: {
    title: 'ไร้ผลจากความสามารถถาวร (พรีสเนค · เน็กซัสที่คอร์น้อยกว่าการ์ดใต้)',
    setup: (s, put, hand) => {
      // ผู้เล่น 1 ย้ายคอร์จากรีเสิร์ฟไปวางบนพรีสเนค 1 เม็ด (Lv1 → Lv2)
      // → ผู้เล่น 2 มีการ์ดใต้สปิริตรวม 2 ใบ: เน็กซัสที่มีคอร์ 1 เม็ดสูญเสียเอฟเฟกต์ (ที่มี 3 เม็ดไม่โดน)
      put('p1', 'นักบวชเทพอสรพิษ พรีสเนค', 1);
      put('p2', 'ทวีปแห่งหุบผาหินแหลมคม', 1);
      put('p2', 'No.17 สโตนริเวอร์', 3);
      under(s, hand, put('p2', FILLER, 1), 2);
      for (let i = 0; i < 4; i++) hand('p2', FILLER);
    },
  },
  waitpanel: {
    title: 'แผงอัญเชิญต้องไม่บังการ์ดที่รอลงแทรช (โซล)',
    setup: (s, put, hand) => {
      // จบเทิร์นผู้เล่น 1 → ผู้เล่น 2 โจมตีด้วยมุฉะดาริว Lv3 → ผู้เล่น 1 ป้องกันด้วยนักรบเครื่องกล ไซอุน (คอร์ 3) → ถูกทำลาย (รอลงแทรช)
      // → อัญเชิญ "เจ้าหญิงจักรกลผู้ลึกลับ โซล" จากมือ → วางคอร์: แผงต้องไม่บังไซอุนที่รออยู่ (คอร์บนนั้นใช้วางได้)
      put('p2', FILLER, 5);
      put('p1', 'นักรบเครื่องกล ไซอุน', 3);
      put('p1', FILLER, 1); // แถวว่างเกือบหมด: แผงเลือกมุมขวาของสนามเรา · การ์ดที่รอลงแทรชต่อท้ายแถว (โผล่หลังภาพแตกจบ)
      hand('p1', 'เจ้าหญิงจักรกลผู้ลึกลับ โซล');
    },
  },
  doubledrive: {
    title: 'ซาจิตโต้ REVIVAL อิมาจิน 2 ใบ + Double Drive (โจมตีต่อ)',
    setup: (s, put) => {
      // ซาจิตโต้ A [ซ้าย] ← สุดยอด-เทพมารอัคคี → [ขวา] ซาจิตโต้ B ← เทพมารระเบิด (B อยู่ซ้ายของเทพมารระเบิด) → ช่องขวาว่าง
      // โจมตีด้วย A แล้วจบการต่อสู้ = โจมตีต่อได้อีกครั้ง (กรอบเหลืองแม้เสื่อมสภาพ)
      const a = put('p1', 'เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน (REVIVAL)', 3);
      const b = put('p1', 'เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน (REVIVAL)', 3);
      const i1 = put('p1', 'สุดยอด-เทพมารอัคคี', 0);
      const i2 = put('p1', 'เทพมารระเบิด', 0);
      for (const id of [i1, i2]) s.players.p1.field = s.players.p1.field.filter((x) => x !== id);
      s.cards[i1]!.imagine = { left: a, right: b };
      s.cards[i2]!.imagine = { left: b };
      s.cards[a]!.braves.push(i1);
      s.cards[b]!.braves.push(i1, i2);
      put('p2', FILLER, 1);
    },
  },
  advent: {
    title: 'Advent (煌臨) ไดออริจิน / โซดิแอค-ปิโอส (BS39)',
    setup: (s, put, hand) => {
      // ผู้เล่น 1 จบเมนสเต็ป → โจมตีด้วยอิมาจ-ฟ็อกซ์ (หรือดราโกนิก-ทอรัส) → Flash: แตะไดออริจิน/โซดิแอคในมือ → "Advent"
      // ไดออริจินทับ [สิบมงกุฎ] คอสต์ ≥5 ได้ 2 ตัว (เลือกบนสนาม) · โซดิแอคทับ [ดาราจักร] คอสต์ ≥5 (ดราโกนิก-ทอรัส)
      // หลัง Advent: ไดออริจิน "เมื่อ Advent" ทำลายอัลติเมทคู่แข่ง · Lv2 Flash ทิ้งการ์ดต้น = ทำลายสปิริต (ป้าย ADV n ข้างการ์ด)
      put('p1', 'จิ้งจอกลำดับที่เก้า อิมาจ-ฟ็อกซ์', 3);
      put('p1', 'จิ้งจอกลำดับที่เก้า อิมาจ-ฟ็อกซ์', 3);
      put('p1', 'เทพมังกรพฤษภทอง ดราโกนิก-ทอรัส (REVIVAL)', 3);
      hand('p1', 'มังกรจักรพรรดิเทพต้นกำเนิด ไดออริจิน');
      hand('p1', 'เทพดาราจักร โซดิแอค-ปิโอส');
      put('p2', 'ผู้สำรวจลมนรก คาเงโร่-ซีคเกอร์', 1);
      put('p2', FILLER, 1);
      put('p2', FILLER, 1);
      for (let i = 0; i < 4; i++) hand('p2', FILLER);
    },
  },
  advent2: {
    title: 'การ์ดต้น Advent 2 ใบ: ดูการ์ดใต้ + เลือกใบที่จะทิ้ง (ไดออริจิน Lv2)',
    setup: (s, put, hand) => {
      // ไดออริจิน Lv2 บนสนามซ้อนอยู่บนอิมาจ-ฟ็อกซ์ + ดราโกนิก-ทอรัส · แตะป้าย ADV / ดูการ์ด = เห็นการ์ดต้นทั้งสองใบ
      // ผู้เล่น 1 โจมตีด้วยไดออริจิน → Flash "ทิ้งการ์ด Advent ต้นทาง 1 ใบ" → เลือกใบที่จะทิ้งจากพัด
      const host = put('p1', 'มังกรจักรพรรดิเทพต้นกำเนิด ไดออริจิน', 4);
      for (const n of ['จิ้งจอกลำดับที่เก้า อิมาจ-ฟ็อกซ์', 'เทพมังกรพฤษภทอง ดราโกนิก-ทอรัส (REVIVAL)']) {
        const id = hand('p1', n);
        s.players.p1.hand = s.players.p1.hand.filter((x) => x !== id);
        s.cards[host]!.advented = [...(s.cards[host]!.advented ?? []), id];
      }
      put('p2', 'ผู้สำรวจลมนรก คาเงโร่-ซีคเกอร์', 1);
      put('p2', FILLER, 1);
      for (let i = 0; i < 4; i++) hand('p2', FILLER);
    },
  },
  crane: {
    title: 'คราวน์-เครน: อัญเชิญด้วย Quick = เลือกสปิริตคู่แข่งที่จะเสื่อมสภาพ แล้วคอสต์ลด',
    setup: (s, put, hand) => {
      // ผู้เล่น 1 โจมตีด้วยมุฉะดาริว → Flash อัญเชิญทราฟ-โอวล์ (Quick) จากมือ → แผงอัญเชิญมีปุ่มเลือกเป้าเสื่อมสภาพ
      put('p1', 'อัศวินลำดับที่แปด คราวน์-เครน', 1);
      put('p1', FILLER, 1);
      hand('p1', 'อัศวินลำดับที่สี่ ทราฟ-โอวล์');
      put('p2', 'อัศวินลำดับที่แปด คราวน์-เครน', 1);
      put('p2', FILLER, 1);
      for (let i = 0; i < 4; i++) hand('p2', FILLER);
    },
  },
  handpick: {
    title: 'เลือกการ์ดจากมือ 17 ใบ (พัดซ้อนให้พอดีจอ)',
    setup: (s, put, hand) => {
      put('p1', FILLER, 1);
      for (let i = 0; i < 17; i++) hand('p1', i % 2 ? '[ชุดนักเรียน] อัน' : '[ชุดนักเรียน] โชโกะ');
      put('p2', FILLER, 1);
      for (let i = 0; i < 4; i++) hand('p2', FILLER);
      // ใช้ คิวท์×คิวท์ (เมนสเต็ป) = เลือกการ์ดสปิริตดีว่าในมือกี่ใบก็ได้
      hand('p1', 'คิวท์×คิวท์');
    },
  },
  friend: {
    title: 'Friend: แอนโจมตี → เปิดใบบนสุด (ฟรีดา-ไลฟา เน็กซ์ดีว่า = Soul Burst ทันที) · ใบถัดไปโชโกะ',
    setup: (s, put, hand) => {
      put('p1', '[ชุดนักเรียน] อัน', 1);
      put('p1', '[ชุดนักเรียน] เซ็กเซีย-เท็นมะ', 3);
      // ใบบนสุดเด็ค: เน็กซ์ดีว่า ฟรีดา-ไลฟา แล้ว โชโกะ (การ์ดในมือย้ายไปบนสุดเด็ค)
      for (const name of ['[ชุดนักเรียน] โชโกะ', '[เน็กซ์ดีว่า] ฟรีดา-ไลฟา']) {
        hand('p1', name);
        const p = s.players.p1;
        const id = p.hand.pop()!;
        p.deck.unshift(id);
      }
      put('p2', FILLER, 1);
      put('p2', FILLER, 1);
      for (let i = 0; i < 4; i++) hand('p2', FILLER);
    },
  },
  pitaya: {
    title: 'พิทาย่า: เลือกสปิริต [แปรรูป] ของเราที่จะทำลายตอนอัญเชิญ (ตัวละคอสต์ -2)',
    setup: (s, put, hand) => {
      put('p1', 'โรโบรอฟ', 1);
      put('p1', 'แฮมทัน', 1);
      put('p1', FILLER, 1);
      hand('p1', 'ผลมังกรไฟ พิทาย่า');
      put('p2', FILLER, 1);
      for (let i = 0; i < 4; i++) hand('p2', FILLER);
    },
  },
  adventlife: {
    title: 'Advent ด้วยโซลคอร์ในไลฟ์ (ระหว่าง Seal · ไลฟ์ลด 1)',
    setup: (s, put, hand) => {
      // โซลคอร์ของผู้เล่น 1 อยู่ในไลฟ์ (Seal) ที่เดียว = Advent แล้วไลฟ์ลด 1 และไม่อยู่ในสถานะ Seal
      const p = s.players.p1;
      const sc = p.reserve.find((c) => s.cores[c]!.isSoul)!;
      p.reserve = p.reserve.filter((c) => c !== sc);
      p.life.unshift(sc);
      put('p1', 'จิ้งจอกลำดับที่เก้า อิมาจ-ฟ็อกซ์', 3);
      hand('p1', 'มังกรจักรพรรดิเทพต้นกำเนิด ไดออริจิน');
      put('p2', 'ผู้สำรวจลมนรก คาเงโร่-ซีคเกอร์', 1);
      for (let i = 0; i < 4; i++) hand('p2', FILLER);
    },
  },
  touch: {
    // ตรวจขนาดปุ่มบนจอสัมผัส: เมจิค [Main]/[Flash] ในมือ + สปิริตที่กดใช้ Flash ได้ + เบรฟ/อิมาจินบนสนาม
    title: 'ปุ่มบนจอสัมผัส (เมจิค Main/Flash · Flash บนสนาม · เบรฟ)',
    setup: (s, put, hand) => {
      put('p1', 'ขุนพลมังกรป่าเถื่อน ฮะกุนดราก้อน', 3);
      put('p1', 'ฮานุรุกามะ', 1);
      put('p1', 'ซามูไร-ดราก้อน', 3, { soul: true });
      put('p1', 'เทพมารอัคคี', 1);
      hand('p1', 'โซลดรอว์');
      hand('p1', 'ดับเบิ้ลดรอว์');
      hand('p1', 'มังกรดาบแดง เดอะ-ฮีท');
      put('p2', 'ขุนพลมังกรป่าเถื่อน ฮะกุนดราก้อน', 3);
      put('p2', 'ซามูไร-ดราก้อน', 3);
      hand('p2', 'โซลดรอว์');
      for (const p of ['p1', 'p2'] as const)
        for (let i = 0; i < 14; i++) {
          const id = `sc-core-${++seq}`;
          s.cores[id] = { id, owner: p, isSoul: false };
          s.players[p].reserve.push(id);
        }
    },
  },
  nexus: {
    // วางเน็กซัสหลายใบ (โซนเน็กซัสของธีมแยกโซน: แถวเดียว ⇄ 2 แถว) · เน็กซัสคอสต์ต่ำ ไม่มีเงื่อนไข 12 ใบในมือ + คอร์พอวางได้หมด
    title: 'วางเน็กซัสหลายใบ (12 ใบในมือ)',
    setup: (s, put, hand) => {
      put('p1', 'ขุนพลมังกรป่าเถื่อน ฮะกุนดราก้อน', 3);
      put('p2', 'ขุนพลมังกรป่าเถื่อน ฮะกุนดราก้อน', 3);
      const names = [...new Set(db.all().filter((d) => d.type === 'nexus' && d.cost <= 4 && !d.summonCondition).map((d) => d.name))].slice(0, 12);
      for (const n of names) hand('p1', n);
      hand('p2', FILLER);
      for (const p of ['p1', 'p2'] as const)
        for (let i = 0; i < 40; i++) {
          const id = `sc-core-${++seq}`;
          s.cores[id] = { id, owner: p, isSoul: false };
          s.players[p].reserve.push(id);
        }
    },
  },
  brave: {
    title: 'เบรฟ + อิมาจิน: อัญเชิญรวมร่าง / สวม / ถอด (แอนิเมชัน)',
    setup: (s, put, hand) => {
      for (const p of ['p1', 'p2'] as const) {
        put(p, 'เทพมารอัคคี', 1);
        put(p, 'ขุนพลมังกรป่าเถื่อน ฮะกุนดราก้อน', 3);
        put(p, 'มังกรเซ็นโงคุ โซลดราก้อน', 3, { exhausted: true });
        put(p, 'ฮานุรุกามะ', 1);
        put(p, 'มังกรดาบแดง เดอะ-ฮีท', 3);
        hand(p, 'ชุดเกราะขุนพลดาบ แอช-ไลอ้อน');
        hand(p, 'เทพมารวายุ');
        for (let i = 0; i < 16; i++) {
          const id = `sc-core-${++seq}`;
          s.cores[id] = { id, owner: p, isSoul: false };
          s.players[p].reserve.push(id);
        }
      }
    },
  },
  kishu: {
    title: 'คิชูด็อก: จั่วตั้งแต่ 2 ใบในครั้งเดียว → การ์ดบนสนามและในมือทั้งหมดไปใต้สุดเด็ค',
    setup: (s, put, hand) => {
      // ผู้เล่น 2 มีคิชูด็อก · ผู้เล่น 1 ใช้ริโวลดรอว์ (จั่ว 2 ใบ) → สนาม + มือของผู้เล่น 1 กลับใต้สุดเด็ค (ป้ายอธิบาย + การ์ดบินจากที่เดิม)
      put('p2', 'สุนัขเครื่องกล คิชูด็อก', 1);
      put('p1', FILLER, 2);
      put('p1', FILLER, 1);
      put('p1', FILLER, 3);
      hand('p1', 'ริโวลดรอว์');
      for (let i = 0; i < 4; i++) hand('p1', FILLER);
    },
  },
  magnafinal: {
    title: 'ท่าปิดเกม แม็กนาไมเซอร์: ดาบเดียวคืนธุลี',
    setup: (s, put, hand) => {
      // เด็คผู้เล่น 2 = คอสต์ต่ำทั้งหมด → Triple U Trigger ฮิต (ไลฟ์ 2 → 1 ด้วยเอฟเฟกต์) → โจมตีเข้าไลฟ์สุดท้าย = ฉากดาบเดียวคืนธุลี (ไม่ป้องกัน)
      put('p1', 'สี่ขุนนางมารแห่งดินนรก แม็กนาไมเซอร์', 4);
      put('p1', FILLER, 2);
      lifeTo(s, 'p2', 2);
      for (let i = 0; i < 4; i++) hand('p2', FILLER);
    },
  },
  magnafinal3: {
    title: 'ท่าปิดเกม แม็กนาไมเซอร์: ดาบเดียวคืนธุลี (หลายเจ็ม · ไลฟ์ 4)',
    setup: (s, put, hand) => {
      // Double Hit เอาไป 1 → โจมตีด้วยเจ็มเพิ่ม 2 เม็ด เข้าไลฟ์ที่เหลือ 3 เม็ดหมดในครั้งเดียว
      const a = put('p1', 'สี่ขุนนางมารแห่งดินนรก แม็กนาไมเซอร์', 4);
      s.turnSymbols = [{ cardId: a, turn: s.turn, color: 'purple', count: 2 }];
      put('p1', FILLER, 2);
      lifeTo(s, 'p2', 4);
      for (let i = 0; i < 4; i++) hand('p2', FILLER);
    },
  },
  magnastar: {
    title: 'ท่าปิดเกมด้วยเอฟเฟกต์ แม็กนาไมเซอร์: ดาวธุลีดับชีวา',
    setup: (s, put, hand) => {
      // ไลฟ์ 1 + เด็คผู้เล่น 2 คอสต์ต่ำ → Triple U Trigger ฮิต → Double Hit ส่งไลฟ์เม็ดสุดท้ายลงแทรช = ฉาก
      put('p1', 'สี่ขุนนางมารแห่งดินนรก แม็กนาไมเซอร์', 4);
      put('p1', FILLER, 2);
      // มีคอร์ให้ถอด = ไลฟ์หมดใน action ถัดไป (หลังเลือกเป้า) ฉากต้องยังหาต้นเหตุเจอ
      put('p2', FILLER, 3);
      put('p2', FILLER, 3);
      lifeTo(s, 'p2', 1);
      for (let i = 0; i < 4; i++) hand('p2', FILLER);
    },
  },
  sagittofinal1: {
    title: 'ท่าปิดเกม ซาจิตโต้ (ใบเดิม BS13-X01): ศรปิดดาราจักร',
    setup: (s, put, hand) => {
      // ใบเดิมรวมร่างกับเบรฟ 2 ใบ · ผู้เล่น 2 ไลฟ์ 1 ไม่มีตัวป้องกัน (ไม่ป้องกัน)
      const a = put('p1', 'เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน', 4);
      const b1 = put('p1', 'ดาบแห่งการพิพากษาที่แท้จริง ทรูธ-อีเด็น', 0);
      const b2 = put('p1', 'ดาบสมบัติแห่งรัตติกาลสีขาว มิดไนท์-ซัน', 0);
      s.players.p1.field = s.players.p1.field.filter((x) => x !== b1 && x !== b2);
      s.cards[a]!.braves.push(b1, b2);
      put('p1', FILLER, 2);
      lifeTo(s, 'p2', 1);
      for (let i = 0; i < 4; i++) hand('p2', FILLER);
    },
  },
  sagittofinal: {
    title: 'ท่าปิดเกม ซาจิตโต้ REVIVAL: ศรปิดดาราจักร',
    setup: (s, put, hand) => {
      // ผู้เล่น 1 โจมตีด้วยซาจิตโต้ (อิมาจินซ้าย + ขวา) · ผู้เล่น 2 ไลฟ์ 2 ไม่มีตัวป้องกัน = ฉากศรปิดเกม (ไม่ป้องกัน)
      const a = put('p1', 'เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน (REVIVAL)', 3);
      const left = put('p1', 'สุดยอด-เทพมารอัคคี', 0);
      const right = put('p1', 'เทพมารระเบิด', 0);
      s.players.p1.field = s.players.p1.field.filter((x) => x !== left && x !== right);
      s.cards[left]!.imagine = { left: a };
      s.cards[right]!.imagine = { right: a };
      s.cards[a]!.braves.push(left, right);
      put('p1', FILLER, 2);
      lifeTo(s, 'p2', 2);
      for (let i = 0; i < 4; i++) hand('p2', FILLER);
    },
  },
  sagitto: {
    title: 'ลองท่าปิดเกม ซาจิตโต้ ทั้งสองมุม (มุมมองล็อกฝั่งผู้เล่น 1)',
    fixedView: true,
    setup: (s, put, hand) => {
      // ผู้เล่น 1 = ใบเดิม โจมตีเลย = มุมฝั่งเรา · จบเทิร์นแล้วให้ผู้เล่น 2 (REVIVAL + อิมาจิน) โจมตี = มุมคนโดน
      const a = put('p1', 'เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน', 4);
      const b1 = put('p1', 'ดาบแห่งการพิพากษาที่แท้จริง ทรูธ-อีเด็น', 0);
      const b2 = put('p1', 'ดาบสมบัติแห่งรัตติกาลสีขาว มิดไนท์-ซัน', 0);
      s.players.p1.field = s.players.p1.field.filter((x) => x !== b1 && x !== b2);
      s.cards[a]!.braves.push(b1, b2);
      const r = put('p2', 'เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน (REVIVAL)', 3);
      const left = put('p2', 'สุดยอด-เทพมารอัคคี', 0);
      const right = put('p2', 'เทพมารระเบิด', 0);
      s.players.p2.field = s.players.p2.field.filter((x) => x !== left && x !== right);
      s.cards[left]!.imagine = { left: r };
      s.cards[right]!.imagine = { right: r };
      s.cards[r]!.braves.push(left, right);
      lifeTo(s, 'p1', 2);
      lifeTo(s, 'p2', 1);
      for (let i = 0; i < 3; i++) {
        hand('p1', FILLER);
        hand('p2', FILLER);
      }
    },
  },
  sagittopierce: {
    title: 'ท่าปิดเกมด้วยเอฟเฟกต์ ซาจิตโต้ REVIVAL: ศรทะลวงดารา ทั้งสองมุม (มุมมองล็อกฝั่งผู้เล่น 1)',
    fixedView: true,
    setup: (s, put, hand) => {
      // โจมตีด้วยซาจิตโต้ → เลือก "ทำลาย…" → เลือกเป้า = ฉาก · จบเทิร์นแล้วให้ผู้เล่น 2 ทำแบบเดียวกัน = มุมคู่แข่ง
      for (const p of ['p1', 'p2'] as const) {
        const a = put(p, 'เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน (REVIVAL)', 3);
        const left = put(p, 'สุดยอด-เทพมารอัคคี', 0);
        const right = put(p, 'เทพมารระเบิด', 0);
        s.players[p].field = s.players[p].field.filter((x) => x !== left && x !== right);
        s.cards[left]!.imagine = { left: a };
        s.cards[right]!.imagine = { right: a };
        s.cards[a]!.braves.push(left, right);
        put(p, 'ขุนพลมังกรป่าเถื่อน ฮะกุนดราก้อน', 1);
        put(p, FILLER, 1);
        lifeTo(s, p, 1);
        for (let i = 0; i < 3; i++) hand(p, FILLER);
      }
    },
  },
  sagitto3: {
    title: 'ลองท่าปิดเกม ซาจิตโต้ ตอนไลฟ์เหลือ 3 ทั้งสองมุม (มุมมองล็อกฝั่งผู้เล่น 1)',
    fixedView: true,
    setup: (s, put, hand) => {
      // ผู้เล่น 1 = ใบเดิม โจมตีเลย = มุมฝั่งเรา · จบเทิร์นแล้วให้ผู้เล่น 2 (REVIVAL + อิมาจิน) โจมตี = มุมคนโดน
      const a = put('p1', 'เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน', 4);
      const b1 = put('p1', 'ดาบแห่งการพิพากษาที่แท้จริง ทรูธ-อีเด็น', 0);
      const b2 = put('p1', 'ดาบสมบัติแห่งรัตติกาลสีขาว มิดไนท์-ซัน', 0);
      s.players.p1.field = s.players.p1.field.filter((x) => x !== b1 && x !== b2);
      s.cards[a]!.braves.push(b1, b2);
      const r = put('p2', 'เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน (REVIVAL)', 3);
      const left = put('p2', 'สุดยอด-เทพมารอัคคี', 0);
      const right = put('p2', 'เทพมารระเบิด', 0);
      s.players.p2.field = s.players.p2.field.filter((x) => x !== left && x !== right);
      s.cards[left]!.imagine = { left: r };
      s.cards[right]!.imagine = { right: r };
      s.cards[r]!.braves.push(left, right);
      lifeTo(s, 'p1', 3);
      lifeTo(s, 'p2', 3);
      for (let i = 0; i < 3; i++) {
        hand('p1', FILLER);
        hand('p2', FILLER);
      }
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
  sj16: {
    title: 'การ์ด SJ16 (Saikyo Jump): Seal + เลือกระบุ / อิมาจินเบรฟ / U Trigger',
    setup: (s, put, hand) => {
      // ผู้เล่น 1: เอ็กซ์ซี้ด-เรด (มีโซลคอร์ = Seal ได้) · อาราชิ + เทพมารสัตว์วิหค (ขวา) · เอ็กเซชูเบิร์น + เทพมารทั้งปวง (ซ้าย) · อัลติเมท 2 ใบ
      // (สปิริตตัวเดียวรวมร่างกับอิมาจินได้ใบเดียว: สองใบ = engine ให้แยกออก)
      put('p1', 'อาชาเทพสีแดงเพลิง เอ็กซ์ซี้ด-เรด', 2, { soul: true });
      const a = put('p1', 'ลิงจ่าฝูงสุดแกร่ง อาราชิ', 3);
      const right = put('p1', 'เทพมารสัตว์วิหค', 0);
      const b = put('p1', 'จักรพรรดิม้าลำดับที่เก้า เอ็กเซชูเบิร์น', 3);
      const left = put('p1', 'เทพมารทั้งปวง', 0);
      s.players.p1.field = s.players.p1.field.filter((x) => x !== left && x !== right);
      s.cards[right]!.imagine = { right: a };
      s.cards[left]!.imagine = { left: b };
      s.cards[a]!.braves.push(right);
      s.cards[b]!.braves.push(left);
      put('p1', 'อัลติเมท ดราโกนิก-ทอรัส', 1);
      put('p1', 'อัลติเมท สไตรค์เวิร์ม-เลโอ', 1);
      for (const n of ['วิหคสีชาด เกล-ฟีนิกซ์-อิกนา', 'อัศวินแดง ชิกเก้นไนท์', 'เกล-ฟีนิกซ์-พีค็อก', 'อาชาเทพสีมรกต เอ็กซ์ซี้ด-กรีน', 'เกลโรดวินด์', 'เทพมารสองเศียร', 'กัปปะ คาวาอิทาโร่', 'อัลติเมท แคนเซิร์ด']) hand('p1', n);
      put('p2', FILLER, 1);
      put('p2', FILLER, 3);
      put('p2', FILLER, 1, { exhausted: true });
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

/** ย้ายการ์ดจากมือไปตั้งเป็นเบิร์ส */
function burst(s: GameState, cardId: string): void {
  const owner = s.cards[cardId]!.owner;
  s.players[owner].hand = s.players[owner].hand.filter((id) => id !== cardId);
  s.players[owner].burst = cardId;
}

/** วางการ์ดเติม n ใบไว้ใต้สปิริต (การ์ดที่อยู่ใต้ · BS27) */
function under(s: GameState, hand: Hand, hostId: string, n: number): void {
  const owner = s.cards[hostId]!.owner;
  for (let i = 0; i < n; i++) {
    const id = hand(owner, FILLER);
    s.players[owner].hand = s.players[owner].hand.filter((x) => x !== id);
    s.cards[hostId]!.under = [...(s.cards[hostId]!.under ?? []), id];
  }
}

/**
 * สนามทดลองเสียงวิ่งชนตามสี: ผู้เล่น 1 มีผู้โจมตีครบ 6 สี (แดง ม่วง เขียว ขาว เหลือง ฟ้า)
 * ผู้เล่น 2 ป้องกันด้วยมุฉะดาริว (BP ต่ำ) = ผู้ป้องกันแตก → ได้ยินเสียงระเบิดท้ายไฟล์ตรงจังหวะแตก
 * สนาม Rare ลงมา: เลือกตัวที่ BP Lv1 ต่ำกว่า 15000 (ไม่งั้นได้เสียง Big)
 * ป้องกันด้วยไดดาระโบทชิ (BP 20000) = ผู้โจมตีแพ้ฝ่ายเดียว → เสียงหยุดก่อนช่วงระเบิด · ไม่ป้องกัน = เข้าไลฟ์ (เสียงวิ่งชนแบบเดิม)
 */
const ATTACK_PLAIN = ['สัตว์ลาวา โวลรัส', 'ฟลูออไรต์-ดราก้อน', 'เอลเดอร์มูส', 'โมร็อคลิซาร์ด', 'นูริคาเบะ', 'นอติลัส-โกเล็ม'];
const ATTACK_BIG = ['ม้าศึกลำดับที่ห้า ซาราเบลด', 'ยักษ์หน้ามังกร บิรันบะ', 'ราชาสัตว์กระโดดลำดับที่หก ไลโอ-บิท', 'เจ้าหญิงสงครามเพลิงแดง บรุนฮิลเด', 'ลูกม้าสวรรค์ สกาย', 'ปรมาจารย์ดาบใหญ่ อีเกิลเลน']; // เหลือง Big: ไม่ใช่เผ่า [ดีว่า] (ดีว่ามีฉากโจมตีของตัวเอง ข้าม FX ธาตุ)
function attackSfxSetup(put: Put, hand: Hand, attackers: string[]): void {
  for (const n of attackers) put('p1', n, 1);
  put('p2', 'ไดดาระโบทชิ', 1);
  for (let i = 0; i < 6; i++) put('p2', FILLER, 1);
  for (let i = 0; i < 4; i++) hand('p2', FILLER);
}

/**
 * FX ธาตุทั้ง 6 สี: ผู้เล่น 1 มีสีละ 2 ใบ (ปกติ แล้วตามด้วย Big) เรียง แดง ม่วง เขียว ขาว เหลือง ฟ้า · จบเมนสเต็ปแล้วโจมตีได้ 12 ครั้ง
 * ผู้เล่น 2 เลือกเอง: ป้องกันด้วยมุฉะดาริว = ถูกทำลาย · ไดดาระโบทชิ (BP 20000) = ผู้โจมตีแพ้ฝ่ายเดียว (ปะทะย่อ) · ไม่ป้องกัน = โจมตีเข้าไลฟ์
 * (ไลโอ-บิท = Big เขียว บังคับป้องกัน 2 ตัว)
 */
function elementsSetup(put: Put, hand: Hand): void {
  ATTACK_PLAIN.forEach((n, i) => {
    put('p1', n, 1);
    put('p1', ATTACK_BIG[i]!, 1);
  });
  put('p2', 'ไดดาระโบทชิ', 1);
  for (let i = 0; i < 14; i++) put('p2', FILLER, 1);
  for (let i = 0; i < 4; i++) hand('p2', FILLER);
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
  if (sc.fixedView) useGame.setState({ fixedView: true });
  return `เริ่มสนาม "${sc.title}" · เทิร์นของผู้เล่น 1 (เมนสเต็ป)`;
}

declare global {
  interface Window {
    __scenario?: (name?: string) => string;
  }
}

window.__scenario = (name = 'seal') => startScenario(name);

/** การ์ด X-Rare ของสนาม cutin (สีเดียว ไม่ใช่เผ่าดีว่า) · ตัวสุดท้าย = เผ่าดีว่า (ธีมไอดอล) */
const CUTIN_CARDS = [
  'มังกรเซ็นโงคุ โซลดราก้อน',
  'ฮะไดเมียวโอ เนอวาน่า',
  'นักพรตชั่วร้าย โอกุมะ',
  'ผู้นำแห่งผีเสื้อราตรีสวมเกราะ คุวากะสเลเยอร์',
  'มหานักรบเครื่องกล คองโก',
  'เซ็นโงคุฮิเมะ นายูทะ',
  'รีเซ่-โครมเวล',
];
const CUTIN_KEYS = ['red', 'blue', 'purple', 'green', 'white', 'yellow', 'idol'];

/** เล่นฉาก Cut-in ของการ์ดสีนั้นบนสนาม cutin ซ้ำ (special = แบบ XX/XV) */
(window as unknown as { __cutin: (k: string, special?: boolean) => string }).__cutin = (k, special = false) => {
  const g = useGame.getState();
  const name = CUTIN_CARDS[CUTIN_KEYS.indexOf(k)];
  const id = g.state.players.p1.field.find((c) => db.get(g.state.cards[c]!.cardNo).name === name);
  if (!id) return `ไม่พบการ์ด ${k} (เปิด ?scenario=cutin ก่อน)`;
  const fx = [{ id: Date.now() % 1e6, kind: 'summon' as const, cardId: id, level: 1, bp: 9000, delay: 0, special, ...cutinElement(g.state.cards[id]!.cardNo) }];
  useGame.setState({ fx });
  // เสียงชุดเดียวกับฉากในเกม (ปกติเล่นตอน store รับเหตุการณ์อัญเชิญ)
  playFxSounds(fx);
  return name!;
};

// สนาม cutin: ปุ่มลัด 1–7 = เล่น Cut-in สีนั้น (Shift = แบบ XX/XV)
// C = วนแบบภาพ: การ์ดเต็มใบ (ค่าเริ่มต้น) → ตัวละครตัดพื้นหลัง (มีไฟล์ใน assets/images/cutin) → ภาพวาดครึ่งบนของการ์ด · ป้ายมุมจอบอกแบบที่ใช้อยู่
if (new URLSearchParams(location.search).get('scenario') === 'cutin') {
  const MODES = [
    ['card', 'ค่าเริ่มต้น: การ์ดเต็มใบ'],
    ['cut', 'ภาพตัวละคร (มีไฟล์ = ใช้ · ไม่มี = การ์ดเต็มใบ)'],
    ['art', 'ภาพวาดครึ่งบน (ตัดกล่องข้อความ)'],
  ] as const;
  let mode = 0;
  const tag = document.createElement('div');
  tag.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:9999;padding:6px 10px;border-radius:8px;background:rgba(0,0,0,.75);color:#fde047;font:600 13px sans-serif;pointer-events:none';
  const show = () => {
    (globalThis as { __cutinMode?: string }).__cutinMode = MODES[mode]![0];
    tag.textContent = `Cut-in: ${MODES[mode]![1]} · กด 1–7 เล่น · Shift = XX · C = สลับแบบ`;
  };
  show();
  setTimeout(() => portalRoot().appendChild(tag), 0);
  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const w = window as unknown as { __cutin: (k: string, special?: boolean) => string };
    const i = Number(e.code.replace('Digit', '')) - 1;
    if (e.code.startsWith('Digit') && i >= 0 && i < CUTIN_KEYS.length) w.__cutin(CUTIN_KEYS[i]!, e.shiftKey);
    else if (e.code === 'KeyC') {
      mode = (mode + 1) % MODES.length;
      show();
    }
  });
}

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

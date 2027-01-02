import type { BurstEvent, CardFilter, Condition, Foil, Step } from '@bs/cards';

export type PlayerId = 'p1' | 'p2';
export const PLAYERS: readonly PlayerId[] = ['p1', 'p2'];
export const opponentOf = (p: PlayerId): PlayerId => (p === 'p1' ? 'p2' : 'p1');
/**
 * โหมด 2VS2 (กติกา 15): ที่นั่งในทีม · 0 = คนแรก (โซนอยู่ที่ players[p] ตามปกติ), 1 = คนที่สอง (โซนอยู่ที่ players[p].partner)
 * 1VS1 มีแค่ที่นั่ง 0
 */
export type Seat = 0 | 1;

export type Phase = 'start' | 'core' | 'draw' | 'refresh' | 'main' | 'attack' | 'end';
export type CardState = 'refresh' | 'exhausted';

/**
 * กติกาที่เอกสารยังไม่ยืนยัน (หมวด 11) ทำเป็น config เพื่อแก้ได้โดยไม่ต้องแก้ engine
 */
export interface GameConfig {
  initialLife: number;
  initialReserve: number;
  initialHand: number;
  /** ผู้เริ่มก่อนไม่ได้ Core ในเทิร์นแรก (คู่มือไทยยืนยัน) */
  firstPlayerSkipsCoreStep: boolean;
  /** ผู้เริ่มก่อนข้าม Attack Step ในเทิร์นแรก (ยังไม่ยืนยัน: แหล่งอื่นบอกว่าข้าม) */
  firstPlayerSkipsAttackStep: boolean;
  /** Draw Step รอให้ผู้เล่นกดจั่วเอง (action 'drawStep') แทนจั่วอัตโนมัติ (หน้าเว็บเปิดไว้) */
  manualDraw?: boolean;
  /** วันที่จริงตอนเริ่มเกม = เดือน×100 + วัน (เวลาไทย · 301 = 1 มี.ค.) สำหรับเน็กซัสฤดูกาล (PR01) · คงที่ทั้งเกม ทุกเครื่องต้องได้ค่าเดียวกัน · ไม่มี = นอกฤดูทุกใบ */
  date?: number;
  /**
   * รีมือ (初期手札の引き直し · ルールマニュアル エターナル Ver.17.0 ใช้ตั้งแต่ 2026-04-11):
   * หลังตัดสินผู้เริ่มก่อน/หลัง ผู้เริ่มก่อน → ผู้เริ่มหลัง เลือกรีมือได้คนละ 1 ครั้ง (action 'mulligan') ก่อนเริ่มเทิร์นแรก
   * หน้าเว็บเปิดไว้ (ยกเว้นโหมดมีเพื่อนร่วมทีม) · เทสต์ค่าเริ่มต้นปิด
   */
  mulligan?: boolean;
}

export const DEFAULT_CONFIG: GameConfig = {
  initialLife: 5,
  initialReserve: 3,
  initialHand: 4,
  firstPlayerSkipsCoreStep: true,
  firstPlayerSkipsAttackStep: true,
};

export interface CoreInstance {
  id: string;
  owner: PlayerId;
  isSoul: boolean;
  /** 2VS2: คอร์ของคนที่สองในทีม (ไม่มี = ที่นั่ง 0) */
  seat?: Seat;
}

export interface CardInstance {
  id: string;
  cardNo: string;
  owner: PlayerId;
  /** ใบนี้เป็นฟอย (หน้าตาอย่างเดียว ไม่มีผลกับกติกา) · ติดกับการ์ดจริง: สลับ cardNo ระหว่างใบต้องสลับด้วย (swapFoil) · ผู้ที่ไม่เห็นหน้าการ์ดต้องไม่ได้ค่านี้ (redact.ts) */
  foil?: Foil;
  /** BS30 Advent: การ์ดต้นทาง (煌臨元) ที่อยู่ใต้การ์ดนี้ (เก่าสุดก่อน) · ออกจากสนาม = ไปที่เดียวกัน */
  advented?: string[];
  /**
   * สถานะรอ (待機状態 · กฎทางการ Ver.17.0): ถูกทำลาย/สูญสลายแล้ว ออกจาก field แต่ยังไม่ลงแทรช (อยู่ใน state.depleting)
   * คอร์/เบรฟยังอยู่บนการ์ด · level = Lv ก่อนรอ (cardLevel ใช้ค่านี้) · เจ็ม/จำนวนสปิริต/ความสามารถถาวรยังนับ (fieldSymbols / countAllies / staticSources)
   */
  /**
   * จำนวนครั้งที่ออกจากสนาม (leaveField): ออกแล้วกลับมา = การ์ดใบใหม่ตามกติกา · เอฟเฟกต์ที่จดค่าไว้ (QueuedEffect.selfLeft) อ้าง "สปิริตนี้" ไม่ได้อีก
   * (ผู้เล่นรายงาน 86.10.3: โซนิควอสป์-เอ ถูกเด้งขึ้นมือแล้วอัญเชิญกลับด้วย Quick ในการต่อสู้เดิม = "เมื่อจบการต่อสู้ นำสปิริตนี้กลับขึ้นมือ" ไปเอาร่างใหม่)
   */
  leftField?: number;
  waiting?: {
    level: number;
    /** รอเพราะกลับขึ้นมือ/เด็ค (ไม่มี = ถูกทำลาย/สูญสลาย → แทรช) */
    to?: 'hand' | 'deckTop' | 'deckBottom';
    /** BS20 ดิเอนด์ ดราโกนิส: รอเพราะถูกทำลาย (ไม่ใช่สูญสลาย) */
    destroyed?: true;
    /** มือเพิ่มขึ้นตอนย้ายจริง = ผลของเอฟเฟกต์ของผู้เล่นนี้ (noteHandGains) · sourceId ของเอฟเฟกต์นั้น */
    gainBy?: PlayerId | null;
    gainSrc?: string;
    /**
     * จำนวนเอฟเฟกต์ในคิวที่ "ไม่เกี่ยว" ตอนเข้ารอ (รออยู่หลังเอฟเฟกต์ที่ทำให้รอ) · คิวเหลือเท่านี้ = เอฟเฟกต์นั้นและ trigger ที่เกิดจากมันจบแล้ว → ย้ายจริง
     * (กฎทางการ: 誘発する効果を解決してから移動)
     */
    behind: number;
    /** เบรฟที่รวมร่างอยู่ถูกทำลายเอง: ไม่ได้อยู่บนสนามในรูปแบบสปิริต = ไม่นับเจ็ม/จำนวน · ลงแทรชตรง ๆ */
    detached?: true;
    /** ร่างต้นมีเอฟเฟกต์คงอยู่บนสนามจากสถานะรอ: ยังไม่แยกเบรฟจนลงแทรชจริง (splitWaitingBraves ข้าม) */
    braveHold?: true;
  };
  /** 2VS2: การ์ดของคนที่สองในทีม (ไม่มี = ที่นั่ง 0) */
  seat?: Seat;
  state: CardState;
  /** id ของ Core ที่วางอยู่บนการ์ด (มีค่าเฉพาะตอนอยู่บน Field) */
  cores: string[];
  /** BP+ จากเอฟเฟกต์ "ในเทิร์นนี้" (ล้างตอนจบเทิร์น และเมื่อออกจากสนาม) */
  turnBp: number;
  /** BS10 Bunshin: การ์ดจริงที่คว่ำอยู่ (cardNo = สปิริตร่างแยก ระหว่างอยู่บนสนาม) */
  realCardNo?: string;
  /** BS08: ถูกอัญเชิญโดย Kagemusha ในเทิร์นนี้ (โชวเอ็น) */
  kageTurn?: number;
  /** BP+ จากเอฟเฟกต์ที่ไม่บอกระยะเวลา ([เมื่อสปิริตนี้โจมตี]): มีผลจนจบการต่อสู้นั้น */
  battleBp?: number;
  /** BP+ ของเอฟเฟกต์ที่ไม่บอกระยะเวลา ผูกกับต้นเหตุ: มีผลเฉพาะตอนต้นเหตุยังให้ผล (เลเวลตก = หาย · กลับมาถึงเลเวล = มีผลอีก · Q29238) */
  battleBpBy?: { amount: number; by: BattleBanSource }[];
  /** PX13 วัลฮาแลนซ์-เลโอ: ในการต่อสู้นี้ BP+ เท่า BP "ปัจจุบัน" ของการ์ดเหล่านี้ (เปลี่ยนตามเมื่อ BP ของตัวนั้นเปลี่ยน · Q18915) · ล้างพร้อม battleBp */
  battleBpFrom?: string[];
  /** เจ็มที่เพิ่มจากเอฟเฟกต์ที่ไม่บอกระยะเวลา: มีผลจนจบการต่อสู้นั้น */
  battleSymbols?: { color: string; count: number; /** ต้นเหตุที่ต้องยังให้ผลอยู่ (Q13339 / Q15695) */ by?: BattleBanSource }[];
  /** BS30 ไบรออน: เอฟเฟกต์ [รวมร่างซ้าย/ขวา] ที่ยืมจากการ์ดนอกมือ (จนจบการต่อสู้) */
  borrowed?: { ids: string[]; side: 'right' | 'left' };
  /** BS26 อัลโลเบลดเดอร์: ในการต่อสู้นี้ขอบเขต [เอฟเฟกต์ทำลาย BP] ของการ์ดนี้ +amount (source = บรรทัดที่ให้ผล) */
  battleBpDestroy?: { amount: number; source: number };
  /** BS26 ชิโซเบิร์ด: ในการต่อสู้นี้ [เอฟเฟกต์ทำลาย BP] ของการ์ดนี้เลือกอัลติเมทได้ */
  battleBpDestroyUlt?: true;
  /** BS26 อีเกรต: ในการต่อสู้นี้ [เอฟเฟกต์เสื่อมสภาพคู่แข่ง] ของการ์ดนี้เลือกอัลติเมทได้ */
  battleExhaustUlt?: true;
  /** BS17 ไนท์ไอบิส: ในการต่อสู้นี้ ถือว่ามีคอสต์/BP นี้ (ร่างแยกซ้อน) */
  battleStack?: { cost: number; bp: number };
  /** BS17 ออร์แกนปีกทองคำ: การ์ดที่วางคว่ำอยู่ใต้การ์ดนี้ (ไม่อยู่ในโซนใด · ออกจากฟิลด์ = ลงแทรช) */
  under?: string[];
  /** source ของเอฟเฟกต์ "เทิร์นละ 1 ครั้ง" ที่ใช้ไปแล้วในเทิร์นนี้ */
  usedThisTurn: number[];
  /** Brave ที่รวมร่างอยู่บนการ์ดนี้ (Brave ที่รวมร่างไม่อยู่ใน field ของผู้เล่น) */
  braves: string[];
  /** อิมาจินเบรฟที่รวมร่างอยู่ (กติกา 17): ผู้รวมร่างฝั่งขวา/ซ้าย (id เดียวกันอยู่ใน braves ของผู้รวมร่างทั้งสองตัว) */
  imagine?: { right?: string; left?: string };
}

/** ทุก array เก็บ id; deck[0] คือใบบนสุด */
/** โซนส่วนตัวของผู้เล่น 1 คน (2VS2: แยกต่อคน ส่วนสนามใช้ร่วมกันทั้งทีม) */
export interface PersonalZones {
  deck: string[];
  hand: string[];
  trashCards: string[];
  burst: string | null;
  life: string[];
  reserve: string[];
  trashCores: string[];
  /** BS29 แคสซิโอเปียซีล: คอร์ข้างเด็ค (ย้ายไปรีเสิร์ฟครั้งละ 1 เม็ดในเอนด์สเต็ปของเรา · ใช้ทำอย่างอื่นไม่ได้) */
  sideCores?: string[];
  /** การ์ดที่วางคอร์ข้างเด็ค */
  sideCoresBy?: string;
  /** การ์ดเมจิคไทป์ [เพลง] ที่วางบนฟิลด์ (BS07: ไม่ใช่การ์ดนอกมือ ใช้งานไม่ได้ วางแสดงเฉย ๆ) */
  songs?: string[];
  /** BS19 เมจิคที่วางบนฟิลด์และมีผลต่อเนื่อง (เฟลมฟิลด์ ฯลฯ · step placeThisMagic) ไม่ใช่การ์ดบนสนามแบบสปิริต/เน็กซัส */
  fieldMagics?: string[];
}

export interface PlayerState extends PersonalZones {
  /** สนามของฝั่งนี้ (2VS2 = สนามรวมของทีม การ์ดแต่ละใบมีที่นั่งเจ้าของ) */
  field: string[];
  /**
   * 2VS2: โซนส่วนตัวของที่นั่งที่ไม่ได้ทำงานอยู่ตอนนี้
   * ปกติ (ระหว่าง action) โซนของที่นั่ง 0 อยู่ที่ players[p] และของที่นั่ง 1 อยู่ที่ partner
   * ระหว่างทำ action/เอฟเฟกต์ของที่นั่ง 1 engine สลับให้โซนของที่นั่ง 1 มาอยู่ที่ players[p] ชั่วคราว (ดู seats.ts)
   */
  partner?: PersonalZones;
  /** ที่นั่งที่โซนอยู่ที่ players[p] ตอนนี้ (ไม่มี = 0) */
  active?: Seat;
}

export interface FlashWindow {
  priority: PlayerId;
  consecutivePasses: number;
  /** 2VS2: ที่นั่งของฝั่งที่มีสิทธิ์ที่กดผ่านแล้ว (ผ่านครบทุกคน = ฝั่งนั้นผ่าน) ล้างทุกครั้งที่สิทธิ์เปลี่ยนฝั่ง */
  seatsPassed?: Seat[];
}

export type BattleStep = 'flashBeforeBlock' | 'declareBlock' | 'flashAfterBlock';

export interface Battle {
  attackerId: string;
  /** BS28 เทพมารช้าง: ในการต่อสู้นี้ คอสต์ Accel ของการ์ดในมือผู้เล่นนี้ลดลง */
  accelCostDown?: { player: PlayerId; amount: number }[];
  /** BS30 เชดาร์: การ์ดของ player ที่ต่อสู้อยู่ในการต่อสู้นี้ BP-amount */
  foeDebuff?: { player: PlayerId; amount: number }[];
  /** กติกา 04 ข้อ 3: ผู้โจมตีที่รวมร่าง (host) หายไปในแฟลช 1 → เบรฟที่อยู่ต่อ (ids) · ใบแรกรับช่วงโจมตีทันที, ตั้งแต่ 2 ใบ = step pickContinuingAttacker ให้เจ้าของเลือก */
  continuedBraves?: { host: string; ids: string[] };
  /** BS25 เดลลิง: ในการต่อสู้นี้ การ์ดในมือของ player ที่ตรงตัวกรองถือว่ามีคอสต์ cost */
  handCostSet?: { player: PlayerId; filter: import('@bs/cards').CardFilter; cost: number }[];
  /** 2VS2: ที่นั่งของฝ่ายป้องกันที่โหวต "ไม่ป้องกัน" แล้ว (ครบทุกคน = ไม่ป้องกัน) */
  noBlockVotes?: Seat[];
  /** ผู้ป้องกัน (ปกติไม่เกิน 1 ตัว, [Consecutive Blade] ได้ 2 ตัว) */
  blockers: string[];
  /** จำนวนผู้ป้องกันสูงสุดในการต่อสู้นี้ */
  maxBlockers: number;
  /** การต่อสู้นี้ใช้ [Consecutive Blade] */
  consecutiveBlade: boolean;
  /** ผู้ป้องกันที่ฝ่ายโจมตีเลือกให้ด้วยเอฟเฟกต์ (ประกาศอัตโนมัติเมื่อถึงช่วงบล็อก) */
  chosenBlockers: string[];
  /** SD33 Run The Distance: ตัวที่ผู้โจมตีเลือกระบุด้วย chooseBlockers ในการต่อสู้นี้ (เงื่อนไข blockedByDesignated) */
  designated?: string[];
  /** BS27 [พุ่งชน]: ทำลายผู้ป้องกันได้ = สปิริตคอสต์ต่ำที่สุดตัวถัดไปของคู่แข่งป้องกันต่อ */
  chargeChain?: boolean;
  /** (ภายใน) [Stampede]: การ์ดที่เลือกเป็นใบถัดไปไม่ได้ (ผู้ป้องกันที่ถูกทำลาย + เบรฟที่รวมร่างกับมัน · ข้อควรทราบ 3, 4) */
  chargeExclude?: string[];
  /** (ภายใน) [Stampede]: ตัวที่ระบุให้ป้องกันเป็นใบถัดไป (ป้องกันตอนจบการตัดสินผล · หายไปก่อน = จบการต่อสู้) */
  chargeNext?: string;
  /** Q372: เบรฟที่รวมร่างอยู่แล้วตอนประกาศโจมตี/ป้องกัน (ตัวที่โจมตี/ป้องกัน → id เบรฟ) · เบรฟที่มาทีหลัง = checkLateBraves ใน effects.ts */
  bravesSeen?: Record<string, string[]>;
  /** BS21 ริวกูอุชิ: ในการต่อสู้นี้ สปิริตของผู้เล่นนี้ฟื้นสภาพไม่ได้ */
  oppNoRefresh?: PlayerId;
  /** BS20 ปากมหึมาของเจ้าสมุทร: ยังไม่จ่ายคอร์ = เอฟเฟกต์ [เมื่อสปิริตนี้โจมตี] ของผู้โจมตีไม่ทำงาน (queueTriggers) */
  attackEffectsOff?: true;
  step: BattleStep;
  flash: FlashWindow | null;
  /** [True-Rage]: ฝ่ายป้องกันต้องบล็อกถ้าทำได้ */
  mustBlock: boolean;
  /** BS14 Rage: บังคับป้องกันเฉพาะด้วยสปิริต (อัลติเมทไม่บังคับ) · True-Rage ทับ = บังคับทั้งหมด */
  mustBlockSpirits?: true;
  /** จบ Attack Step เมื่อการต่อสู้นี้จบ (เบิร์สวอลล์) */
  endAttackStepAfter: boolean;
  /** BS29 กำแพงยาวแห่งโล่ขาว: จบการต่อสู้ทันทีเมื่อเอฟเฟกต์จบ (ท้าย applyAction) */
  endNow?: true;
  /** BS30 สแครมเบิลบูสเตอร์: ป้องกันในสภาพเสื่อมสภาพได้ (การต่อสู้นี้) */
  exhaustedBlockIds?: string[];
  /** BS30 สแครมเบิลบูสเตอร์: ชนะการเทียบ BP ในการต่อสู้นี้ = steps */
  winStepsChosen?: { cardId: string; steps: Step[]; sourceId: string; controller: PlayerId }[];
  /** เอฟเฟกต์ที่ทำงาน "เมื่อจบการต่อสู้นี้" */
  endEffects: QueuedEffect[];
  /** BS17 เอฟเฟกต์ "เมื่อตัดสินผลการต่อสู้" (ทำตอนเริ่ม resolveBattle ก่อนเทียบ BP) */
  resolveEffects?: QueuedEffect[];
  /** SD23: ปลุก trigger battleResolve ของการต่อสู้นี้แล้ว */
  resolveTriggersQueued?: true;
  /** BS35 กลอเรียส-ชีพ: ถามทิ้งเด็คแทนการเสียไลฟ์จากการโจมตีนี้แล้ว (asked) / ใช้แล้ว = ไลฟ์ไม่ลด (used) */
  lifeGuard?: 'asked' | 'used';
  /** BS14 Curse: ผู้ป้องกันตอนตัดสินผลการต่อสู้ */
  blockersAtResolve?: string[];
  /** BS15 โคริสทัล: ไม่ถูกทำลายในการต่อสู้นี้ */
  noDestroy?: string[];
  /** BS27 เฟลมแบริเคด: ในการต่อสู้นี้ไม่ถูกทำลายจากการเทียบ BP */
  noBpDestroy?: string[];
  /** BS15 แบทเทิลแคนเซิล: จบการต่อสู้โดยไม่เทียบ BP */
  noCompare?: boolean;
  /** ไลฟ์ที่คู่แข่งเสีย ต่อผู้ป้องกัน 1 ตัวที่ถูกทำลายในการต่อสู้นี้ */
  lifeOnBlockerDestroyed: number;
  /** เหมือน lifeOnBlockerDestroyed แต่นับเฉพาะเมื่อใช้ [Consecutive Blade] */
  lifeOnBlockerDestroyedByBlade: number;
  /** สปิริตคู่แข่งที่ต่อสู้อยู่ถูกทำลาย/สูญสลาย → ส่งคอร์ไลฟ์ของเจ้าของ (ดุ๊คคิงเทารอส) */
  lifeOnBattlerGone?: { amount: number; to: 'reserve' | 'trash'; soulCost?: true };
  /** SD25 ซาจิตโต้: ถ้าผู้โจมตีทำลายการ์ดใบนี้ในการต่อสู้นี้ → ส่งคอร์ไลฟ์ของเจ้าของไปรีเสิร์ฟ */
  lifeOnTarget?: { cardId: string; amount: number; by: string };
  /** SD25: U Trigger ของผู้โจมตีฮิตแล้วในการต่อสู้นี้ */
  uTriggerHit?: true;
  /** สปิริตที่ฟื้นสภาพเมื่อชนะและทำลายสปิริตคู่แข่งจากการเทียบ BP */
  refreshOnWin?: string[];
  /** ตีระบุ / ถูกบังคับให้โจมตีมาหา: ไม่มีแฟลชหลังโจมตี ผู้ป้องกันที่เลือกไว้ป้องกันทันที (กติกา 14 ตีระบุ) */
  skipFlash1?: boolean;
  /** การต่อสู้นี้ใช้ตีระบุแล้ว ([Consecutive Blade] จะไม่เกิดผล: กติกา 14 Consecutive Blade ข้อควรรู้ 4) */
  direct?: boolean;
  /** mustBlock ก่อน [Consecutive Blade] ทำงาน (คืนค่าเมื่อถูกยกเลิกเพราะตีระบุ) */
  mustBlockBeforeBlade?: boolean;
  /** ในการต่อสู้นี้ เจ็มของการ์ดนี้ (รวม Brave) ถือเป็นสี color จำนวน count เม็ด */
  symbolOverride?: { cardId: string; color: string; count: number };
  /** ผู้โจมตีไม่ถูกป้องกัน (spirits = ไม่ถูกป้องกันโดยสปิริต, ultimates = ไม่ถูกป้องกันโดยอัลติเมท) */
  unblockable?: 'all' | 'spirits' | 'ultimates';
  /** ในการต่อสู้นี้ ตัวที่เสื่อมสภาพป้องกันได้ (ตัวที่ฟื้นสภาพป้องกันไม่ได้) และฟื้นสภาพเมื่อป้องกัน (รินเนะ) */
  exhaustedBlock?: boolean;
  /** BS35 Soar: ฝ่ายป้องกันสั่งป้องกันด้วยสปิริต/อัลติเมทที่เสื่อมสภาพได้ด้วย (ตัวที่ฟื้นสภาพก็ยังป้องกันได้) */
  exhaustedMayBlock?: true;
  /** จบ Attack Step เมื่อจบการต่อสู้นี้ ถ้าเงื่อนไขของผู้เล่นนี้เป็นจริงตอนจบ (ยูคิเกิร์ล) */
  endAttackStepIf?: { player: PlayerId; sourceId: string; cond: Condition };
  /** คู่แข่งต้องส่งคอร์รีเสิร์ฟ N เม็ดลงแทรชก่อนป้องกัน (ฮิเมะเนโกะ) · paid = จ่ายแล้วในการต่อสู้นี้ */
  /** BS26 เชนจ์ลิง: ฝั่ง player เทียบ BP ด้วยการ์ดนี้แทน */
  bpSub?: { player: PlayerId; cardId: string };
  /** BS26 เรกิออส: ฟื้นสภาพเมื่อชนะเฉพาะเมื่อทำลายแต่อัลติเมท */
  refreshOnWinUlt?: string[];
  /** BS22 สตาร์ดัสต์-คาลิเบิร์น: "ผู้รวมร่าง BP+" ของสปิริตรวมร่างของผู้เล่นนี้เป็น 0 จนจบการต่อสู้ */
  braveBpZeroBattle?: PlayerId;
  /** เบรฟต้นเหตุของ braveBpZeroBattle: เบรฟนั้นหลุดจากการรวมร่าง (ถูกทำลาย ฯลฯ) = BP+ ของเบรฟคู่แข่งกลับมา (Q20311) */
  braveBpZeroBy?: string;
  blockTax?: { /** BS22 ซานเด-มิลเลียน: destroyBraved นับสปิริตตัวไหนก็ได้ (ไม่ต้องรวมร่าง) */ destroyAny?: true; /** BS25 ซันเดะ-มิลเลียน: จำนวนสปิริต/อัลติเมทรวมร่างที่ต้องทำลายก่อนป้องกัน (หลายใบทำงาน = นับซ้อน · เจ้าของโปรเจกต์กำหนด) */ destroyBraved?: number; /** การ์ดต้นเหตุของ destroyBraved (ตรวจ Ultra Shield ของตัวที่จะทำลาย) */ destroyBravedSrc?: string; discardFilter?: CardFilter; lifeToReserve?: number; /** BS30 เทียมาโด: คอร์ไลฟ์ไปวอยด์ */ lifeToVoid?: true; /** ควีนไนท์แมร์: "ในเอฟเฟกต์นี้ คู่แข่งสั่งใช้เบิร์สไม่ได้" */ noBurst?: true; ultimatesOnly?: true; reserveToTrash: number; discard?: number; /** BSC02: คอร์บนฟิลด์ (สนาม/รีเสิร์ฟ) ไปแทรช */ fieldToTrash?: number; /** SD34 บาสคาร์ล: คอร์ N เม็ดจากสปิริตตัวเดียวไปแทรช */ spiritCoresToTrash?: number; /** BS28 ชามีราม */ spiritAllCores?: true; /** การ์ดต้นเหตุของภาษีแบบส่งคอร์ของสปิริต (spiritCoresToTrash / spiritAllCores): ตัวที่ไม่รับผลเอฟเฟกต์ของการ์ดนี้ใช้จ่ายไม่ได้ */ spiritTaxSrc?: string; /** BSC06 โนโคกิริ: เสื่อมสภาพสปิริตของตัวเอง N ตัว (ไม่ใช่ตัวที่ป้องกัน) */ exhaustOwn?: number; exhaustOwnSrc?: string; paid?: boolean };
  /** BSC02 โซโลวิง: ผู้โจมตีไม่ถูกป้องกันโดยสปิริตเลเวลเหล่านี้ */
  unblockLevels?: number[];
  /** BS17 คู-ซี: ผู้โจมตีไม่ถูกป้องกันโดยสปิริต/อัลติเมทที่ Lv ต่ำกว่า */
  unblockLowerLevel?: true;
  /** BS17: การ์ดที่ถูกทำลายจากการเทียบ BP ในการต่อสู้นี้ */
  bpDestroyed?: string[];
  /** BS17 ซาราตี: เมื่อการโจมตีของ cardId ทำให้ไลฟ์คู่แข่งลด */
  /** SJ16 อัลติเมท ดราโกนิก-ทอรัส: เมื่อ cardId (ผู้โจมตี) ถูกป้องกันในการต่อสู้นี้ ทำ steps (ครั้งเดียว) */
  blockedSteps?: { cardId: string; controller: PlayerId; steps: Step[]; source?: number; done?: true }[];
  hitLifeSteps?: { cardId: string; controller: PlayerId; steps: Step[]; /** บรรทัดเอฟเฟกต์ต้นเหตุ (Holy Life) */ source?: number }[];
  /** BS16 ริวแมน ไลท์นิ่ง: ในการต่อสู้นี้ "เมื่อสปิริตนี้ถูกทำลาย" ของสปิริตผู้เล่นนี้ไม่ทำงาน */
  noDestroyTriggers?: PlayerId;
  /** BS16 ไก-อสุรา: ในการต่อสู้นี้ สปิริตของคู่แข่งของผู้เล่นนี้ที่ถูกทำลาย คอร์ไปวอยด์ */
  destroyedCoresVoid?: PlayerId;
  /** PX14 กริฟฟี-โอวล์: ผู้โจมตีไม่ถูกป้องกันโดยผู้ป้องกัน Lv ไม่เกินค่านี้ */
  unblockMaxLevel?: number;
  /** BSC06 เทพมารแมลงเกราะ: ไม่ถูกป้องกันโดยสปิริตคอสต์ไม่เกิน N */
  unblockMaxCost?: number;
  /** BSC06 มังกรสันติ: ไลฟ์คู่แข่งจะลดจากการโจมตีนี้ = ผู้โจมตีเลือกอัญเชิญการ์ดในมือที่ตรงตัวกรองแทน · asked = ถามแล้ว · used = เลือกอัญเชิญ (ไลฟ์ไม่ลด) */
  lifeReplace?: { sourceId: string; filter: CardFilter; asked?: boolean; used?: boolean };
  /** P15 โซลดราก้อน-เมทสึ: เหมือน destroyedCoresVoid แต่เฉพาะการเทียบ BP ตอน [Consecutive Blade] ทำงาน */
  destroyedCoresVoidBlade?: PlayerId;
  /** BS16 เอ็นเตอร์ไพรซ์: การ์ดนี้ชนะการต่อสู้ (ทำลายด้วยการเทียบ BP) → ทำ steps */
  winSteps?: { cardId: string; controller: PlayerId; steps: Step[] }[];

  /** เฟลมมังกรคลั่ง: ถ้าผู้โจมตี (ของ player ที่มีโซลคอร์) ถูกป้องกัน ส่งคอร์ไลฟ์ของฝ่ายป้องกันลงรีเสิร์ฟ amount เม็ด */
  lifeOnBlocked?: { player: PlayerId; amount: number; done?: boolean; /** BS27 เนเมซิส: × (การ์ดใต้ของคู่แข่ง ÷ N) ตอนถูกป้องกัน */ perOpponentUnder?: number; /** ผู้โจมตีต้องมีโซลคอร์ */ soul?: boolean; /** ผู้ป้องกันต้องตรงตัวกรอง */ blocker?: CardFilter };
  /** ผู้โจมตีถือว่าไร้สีในการต่อสู้นี้ (ไลท์นิ่ง-ชิออน) */
  colorless?: boolean;
  /** BS23 ลิบรา-โกเล็ม: ขณะที่ผู้โจมตีตัวนี้อยู่ในรูปแบบฟื้นสภาพ ไลฟ์ของคู่แข่งไม่ลดลง */
  noLifeIfRefreshed?: string;
  /** BS24 แกครักซ์: U Trigger ของการ์ดนี้ไม่ทำงานในการต่อสู้นี้ */
  uTriggerSkip?: string;
  /** การ์ดที่ U Trigger ทำงานแล้วในการต่อสู้นี้ */
  uTriggerFired?: string[];
  /**
   * เอฟเฟกต์ "เมื่อโจมตี" ที่เพิ่งเข้าเงื่อนไขเลเวลระหว่างประมวลผลเอฟเฟกต์ตอนประกาศโจมตี (คาโนปุส "ถือว่าเป็นเลเวลสูงสุด" ฯลฯ) ทำงานได้
   * (คำตอบบันได: 「アタック宣言時に発揮する効果は、Lvの増減で新たに効果が発揮する場合がございます」)
   * attackWindow = ยังอยู่ช่วงเอฟเฟกต์ตอนประกาศโจมตี (ปิดเมื่อคิวว่างแล้วเลเวลไม่เปลี่ยน) · attackLevels = เลเวลของผู้โจมตีที่ตรวจไปแล้ว
   */
  attackWindow?: true;
  /**
   * Infinite Blade "เมื่อเป็นเช่นนั้น สปิริตนี้จะไม่เสื่อมสภาพ" (ซามูไร-ดราก้อน-อามาสึ): ยังไม่เสื่อมสภาพผู้โจมตีจนกว่าจะตัดสินว่าใช้หรือไม่
   * (ระบุเป้า = ไม่เสื่อมสภาพเลย ไม่ปลุก "เมื่อ…เสื่อมสภาพ" · ไม่ใช้ = เสื่อมสภาพตอนนั้น · ผู้เล่นรายงาน 86.10.3: เดิมนอนแล้วลุก)
   */
  exhaustHeld?: true;
  attackLevels?: number[];
  /** ผู้เล่นฝ่ายโจมตีอยู่ระหว่าง Seal ตอนตรวจ "เมื่อโจมตี" แล้ว (Seal ระหว่างเอฟเฟกต์ตอนประกาศโจมตี = [ระหว่าง Seal] "เมื่อโจมตี" ทำงานได้ · ผู้เล่นแจ้ง 86.8.2) */
  attackSealSeen?: boolean;
  /** BS24 ไดเมนชันชิลด์: ไลฟ์ของ player ลดจากผู้โจมตีที่ตรงตัวกรอง = ทำลายผู้โจมตี */
  destroyOnLifeHit?: { player: PlayerId; sourceId: string; filter: import('@bs/cards').CardFilter };
  /** ผู้โจมตีที่ทำให้ไลฟ์ลดในการต่อสู้นี้ */
  lifeHitBy?: string;
  /** BS24 อัลฟาร์ด: ผู้โจมตีนี้ถูกทำลายจากการเทียบ BP เพียงฝ่ายเดียว = ทำลายผู้ต่อสู้ของคู่แข่ง 1 ตัว */
  lossRevenge?: string[];
  /** BS28 โลกจันทราฯ: ตอนตัดสินผล ไม่เทียบ BP และถือว่าผู้โจมตีไม่ถูกป้องกัน */
  asUnblocked?: boolean;
  /** BS19 กาเบรียลเลน: ผู้ป้องกันทุกตัว BP ไม่เกินค่านี้ตอนตัดสินผล = ไม่เทียบ BP ถือว่าไม่ถูกป้องกัน */
  asUnblockedMaxBp?: number;
  /** SJ13 เดธ-ซิสเซอร์: คอร์ของสปิริตที่ผู้เล่นนี้ทำลายจากการเทียบ BP / คอร์ไลฟ์ที่ลดจากการโจมตีนี้ ไปแทรชของเจ้าของ */
  coresToTrashBy?: PlayerId;
  /** (ภายใน) กำลังทำลายจากการเทียบ BP */
  bpDestroying?: boolean;
  /** P13 battleOnce: key ที่ทำไปแล้วในการต่อสู้นี้ */
  onceKeys?: string[];
  /** X13 ซอร์ดเดสทินี: ในการต่อสู้นี้ การ์ดนี้รวมร่างกับเบรฟได้เพิ่ม N ใบ */
  extraBraveSlots?: Record<string, number>;
  /** X13 ซอร์ดเดสทินี: เบรฟที่ถูกทำลายเมื่อจบการต่อสู้ */
  tempBraves?: string[];
  /** SD15 แอกเซลา: ผู้ป้องกันทุกตัว BP ต่ำกว่าผู้โจมตีตอนตัดสินผล = ไม่เทียบ BP ถือว่าไม่ถูกป้องกัน */
  asUnblockedBelowAtk?: boolean;
  /** BS28 บับบลี่คอนฟิวส์: ผู้เล่นนี้ไม่เสียไลฟ์จากการโจมตีในการต่อสู้นี้ */
  lifeShield?: PlayerId;
  /** BS23 ยามาโตะ: ทำผล "อัลติเมทของเราถูกป้องกันโดยสปิริต" ของการต่อสู้นี้แล้ว */
  ultBlockedLifeDone?: boolean;
  /** BS27 คลอเดียส: ในการต่อสู้นี้ player ใช้การ์ดเมจิคที่ตรงตัวกรองไม่ได้ */
  magicBan?: { player: PlayerId; filter: CardFilter };
  /** การ์ดที่ออกจากสนามไปแล้วระหว่างการต่อสู้นี้ (กลับมาบนสนามอีก = การ์ดใหม่ ไม่ใช่ผู้โจมตี/ผู้ป้องกันเดิม) */
  left?: string[];
  /** ผู้เล่นที่ใช้การ์ดในมือในช่วง Flash ไม่ได้ในการต่อสู้นี้ */
  noHandFlash?: PlayerId;
  /** BS29 สุดยอด-เทพมารวายุ: ผู้เล่นนี้ใช้การ์ดในมือไม่ได้ทุกทางในการต่อสู้นี้ (มี noHandFlash ด้วยเสมอ) */
  noHandAll?: PlayerId;
  /** ผู้เล่นที่สปิริตถูกทำลายโดยคู่แข่งแล้วยังอยู่บนสนาม (เสื่อมสภาพ) ในการต่อสู้นี้ */
  staysOnDestroy?: PlayerId;
  /** ฝ่ายป้องกันป้องกันได้เฉพาะการ์ดที่ตรงตัวกรอง */
  blockFilter?: CardFilter;
  /** ผู้เล่นที่ใช้เอฟเฟกต์แฟลชไม่ได้ในการต่อสู้นี้ */
  noFlash?: PlayerId;
  /** ผู้เล่นที่สั่งใช้เบิร์สไม่ได้ในการต่อสู้นี้ */
  noBurst?: PlayerId;
  /** Rush ที่ให้ผลต่อเนื่องในการต่อสู้นี้ (step battleRushWhile): on = ตอนนี้กำลังมีผลและเป็นตัวที่ตั้งค่า unblockable / unblockMaxLevel / noBurst ไว้ */
  rushEffects?: { src: string; color: import('@bs/cards').Color; effect: 'unblockable' | 'noBurst'; by?: 'spirits' | 'ultimates' | 'all'; maxLevel?: number; count?: number; player: PlayerId; on?: boolean }[];
  /** BS19 มิโนตา-คอร์ส: ผู้เล่นนี้สั่งใช้เบิร์สสีเหล่านี้ไม่ได้ในการต่อสู้นี้ */
  noBurstColors?: { player: PlayerId; colors: string[] };
  /** BS19 สัตว์ทะเล กูโร: การ์ดเมจิคในมือผู้เล่นนี้ถือว่าไม่มีสัญลักษณ์ลดคอสต์ในการต่อสู้นี้ */
  magicNoReduction?: { player: PlayerId; exceptText?: string };
  /**
   * ที่มาของการห้าม (noBurst / noHandFlash / noHandAll / magicBan) ที่ข้อความการ์ดไม่ได้เขียน "ในการต่อสู้นี้":
   * มีผลเฉพาะระหว่างที่ต้นเหตุยังให้ผลอยู่ (Q7633 / Q29563) · ไม่มีรายการ = มีผลจนจบการต่อสู้ (Q31518) · ดู battleBanActive
   */
  banFrom?: Partial<Record<BattleBanKind, BattleBanSource[]>>;
  /** ผลต่อการป้องกันที่ไม่บอกระยะเวลา (ไม่ถูกป้องกัน / ต้องจ่ายก่อนป้องกัน / ต้องป้องกัน 2 ตัว): ค่าที่ตั้งไว้ + ค่าก่อนหน้า · ต้นเหตุหมดผล = คืนค่าเดิม (`syncWhileFlags`) */
  whileFlags?: { by: BattleBanSource; set: Record<string, unknown>; prev: Record<string, unknown>; on: boolean }[];
  /** ส่งคอร์ไลฟ์คู่แข่งลงแทรช ต่อผู้ป้องกัน 1 ตัวที่ถูกทำลายจากการเทียบ BP (อุสึบะคาเงโร่) */
  lifeOnBlockerDestroyedTrash?: number;
  /** ในการต่อสู้นี้ การ์ดนี้ไม่รับผลเอฟเฟกต์ของการ์ดประเภทเหล่านี้ของคู่แข่ง (ฮิสะมารุ บัสเตอร์) */
  immune?: { cardId: string; types: string[] }[];
  /** ผู้โจมตีไม่ถูกป้องกันโดยสปิริตของคู่แข่งที่ BP ไม่เกินผู้โจมตี (ฮาคุเกอิน) */
  blockBpBan?: boolean;
  /** ตัดสินผลการต่อสู้แล้ว (เทียบ BP / เสียไลฟ์) แต่ยังไม่จบ เช่น รอเบิร์สหลังเสียไลฟ์ (หน้าเว็บใช้: ไม่เล่นวิ่งชนซ้ำ / ไม่ขึ้น Final Blow) */
  resolved?: boolean;
  /** My Unit: สปิริตที่ถูกนำมาวางชิดผู้โจมตี */
  unit?: string[];
  /** BSC04 ฟงนีน่า: การ์ดของคู่แข่งที่ป้องกันไม่ได้ในการต่อสู้นี้ */
  noBlockIds?: string[];
  /** แคนดี้-ซาร์ด: ฝ่ายป้องกันต้องใช้สปิริต/อัลติเมทที่ Lv รวมตั้งแต่ค่านี้ (ป้องกันหลายตัว แล้วผู้โจมตีเลือกสู้ 1 ตัว) */
  levelBlock?: number;
  /** BS09 ไดบีท: ต้องป้องกันด้วยสปิริต 2 ตัว หรืออัลติเมท 2 ตัว (ใช้กลไกเดียวกับ levelBlock: levelBlock = 2) */
  pairBlock?: boolean;
  /** SD14 เฮราค-ไดนัส: pairBlock จำกัดเฉพาะสปิริต อัลติเมทป้องกันตัวเดียวได้ (Q16635) */
  pairUltimateFree?: boolean;
  /** BS30 เอ็กซ์ซี้ด ฟอร์มูล่า: จำนวนสปิริต/อัลติเมทของคู่แข่งที่ฝ่ายโจมตีทำลายในการต่อสู้นี้ */
  attackerKills?: number;
  /** BS10 เจเนอรัล: ในการต่อสู้นี้เทียบ Lv แทน BP */
  compareLevel?: boolean;
  /** BS35 ฟรุตเชนจ์: เมื่อเทียบ BP สลับ BP ของทั้งสองฝ่าย */
  swapBp?: boolean;
  /** การ์ดต้นเหตุของ swapBp (ตัวที่สู้กันที่ไม่รับผลเอฟเฟกต์ของการ์ดนี้ = ไม่สลับ) */
  swapBpBy?: string;
  /** BS28 นีลา: ตัวที่ BP สูงกว่าถูกทำลายแทน */
  reverseBp?: boolean;
  /** BS11 อิตทัน โมเมน: ผู้เล่นนี้ (ฝ่ายโจมตี) ที่ Lv ผู้โจมตี ≥ ผู้ป้องกัน = ไม่เทียบ BP ถือว่าไม่ถูกป้องกัน */
  levelUnblock?: PlayerId;
  /** ปลุก trigger "เมื่อจบการต่อสู้ของสปิริตเรา" แล้ว (endBattle ถูกเรียกซ้ำหลังผู้เล่นเลือก) */
  endTriggersDone?: boolean;
  /** BS10 บลานโบอา: เมื่อตัวที่ต่อสู้กับการ์ดเหล่านี้ถูกทำลาย/สูญสลาย การ์ดนี้ฟื้นสภาพ */
  refreshOnGone?: string[];
  /** BS10 เพลิงจิ้งจอก: ผู้โจมตีเผ่านี้ของ player ไม่ถูกป้องกัน → เจ็มกลายเป็นสีนี้ count เม็ด */
  symbolIfUnblocked?: { player: PlayerId; family: string; color: string; count: number };
}

/** เอฟเฟกต์ที่รอประมวลผล (หัวคิวคือที่กำลังทำ) */
export type BattleBanKind = 'burst' | 'hand' | 'handAll' | 'magic';
export interface BattleBanSource {
  /** การ์ดต้นเหตุ + การ์ดตอนนั้น (Advent ทับ = คนละการ์ด) + บรรทัดเอฟเฟกต์ */
  cardId: string;
  cardNo: string;
  source: number;
  /** เอฟเฟกต์ [รวมร่าง]: ผู้รวมร่าง */
  host?: string;
  /** การ์ดที่ต้องยังต่อสู้อยู่ */
  fighter: string;
  /** "ระหว่างที่…" ของท่อนนั้น (Double Drive) */
  while?: Condition;
}

export interface QueuedEffect {
  /** ไลฟ์ลดเพราะตัวที่ต่อสู้อยู่ถูกทำลาย/สูญสลาย (lifeOnBattlerGone): หลายตัวพร้อมกันรวมเป็นครั้งเดียว */
  battlerGoneLife?: true;
  /** ค่า leftField ของการ์ดต้นเหตุตอนเอฟเฟกต์นี้ถูกตั้ง (atBattleEnd) · ไม่ตรงกับตอนนี้ = การ์ดออกจากสนามแล้วกลับมาใหม่ ("สปิริตนี้" ไม่ใช่ใบนี้แล้ว) */
  selfLeft?: number;
  controller: PlayerId;
  /** คำถามเลือกคอร์ที่พักไว้ ให้เบรฟของร่างต้นที่รอตัดสินใจก่อน (ask / splitWaitingBraves) · drainQueue ถามต่อเมื่อถึงคิว */
  deferredChoice?: PendingChoice;
  /** BS35 No.44 บิ๊กมินิท: เอฟเฟกต์นี้ปลุก trigger oppReturnedToHand แล้ว (นำกลับหลายตัวในเอฟเฟกต์เดียว = ครั้งเดียว) */
  oppReturnedFired?: true;
  /** BS35 กลอเรียส-ชีพ: ถามคู่แข่งเรื่องทิ้งเด็คแทนการเสียไลฟ์ของเอฟเฟกต์นี้แล้ว */
  lifeGuardAsked?: true;
  /** มือที่เพิ่มขึ้นระหว่างเอฟเฟกต์นี้นับให้ผู้เล่นนี้ (เบรฟตามร่างต้นขึ้นมือ = ผู้ควบคุมเอฟเฟกต์ที่นำร่างต้นออก · null = ไม่นับ) ไม่มี = controller */
  handGainBy?: PlayerId | null;
  /** BS28 โลกิ: การ์ดคู่แข่งที่ opponentTotalBp (deckBottom) ย้ายไปใต้สุดเด็คแล้ว รอเรียงลำดับ */
  deckBottomPicked?: string[];
  /** 2VS2: ที่นั่งของผู้ควบคุม ("ไลฟ์/มือ/รีเสิร์ฟของเรา" = ของที่นั่งนี้) ไม่มี = 0 */
  seat?: Seat;
  /** 2VS2: กำลังทำ step ที่ลงผลกับโซนส่วนตัวของคู่แข่งที่นั่งนี้ (ดู OPP_ZONE_STEPS ใน effects.ts) */
  oppSeat?: Seat;
  /** 2VS2: การ์ดที่ทิ้งจากเด็คคู่แข่งระหว่างทำทีละที่นั่ง (step ใน OPP_ZONE_STEPS) · ปลุก trigger "เด็คคู่แข่งถูกทิ้ง" ครั้งเดียวรวมทุกที่นั่งตอนจบ */
  millBuffer?: string[];
  /** 2VS2: ที่นั่งเดิมก่อน step selfSeat (เจ้าของเอฟเฟกต์เลือกว่าใครในทีมจั่ว) */
  seatPrev?: Seat;
  /** การ์ดที่เป็นเจ้าของเอฟเฟกต์ */
  sourceId: string;
  /** BS24 ต้นไม้เฒ่าสีหยก: จำนวนใบที่ผู้เล่นแต่ละฝ่ายจั่วไปแล้วด้วยเอฟเฟกต์นี้ (รวมท่อน Flash ที่จ่ายต่อจากเบิร์ส · Q22650) */
  capDraws?: Partial<Record<PlayerId, number>>;
  /**
   * เอฟเฟกต์ที่ผู้รวมร่างได้รับจากเบรฟ ([รวมร่าง]): ผู้รวมร่างตอนที่ trigger เกิด = "สปิริตนี้" ของเอฟเฟกต์
   * (ผู้รวมร่างออกจากสนามระหว่างทาง เบรฟเหลือเดี่ยว ห้ามกลายเป็นตัวเบรฟเอง · ชีรุ + มิคาซึกิ โดนนำกลับมือกลางการต่อสู้)
   */
  grantedHost?: string;
  /**
   * trigger ของการ์ดที่อยู่บนสนามตอนเกิด (ไม่ใช่ trigger ออกจากสนาม): ออกจากสนาม/เข้าสถานะรอก่อนถึงคิว = ทำงานไม่ได้
   * (Comprehensive Rules 9-1-5-5 / 9-4-1-2 / 10-2-2-4)
   */
  fromField?: true;
  /** fromField ของเอฟเฟกต์ที่ได้จากเบรฟที่รวมร่างอยู่ (เบรฟแยกร่างไปก่อนถึงคิว = ไม่ทำงาน · ไม่ใช่เอฟเฟกต์ที่ยืมมาแบบไบรออน) */
  viaBrave?: true;
  /** ขั้นตอนที่ยังไม่ได้ทำ */
  steps: Step[];
  /** ใช้ Soul Core ร่วมจ่ายคอสต์ (Magic) */
  paidWithSoul: boolean;
  /** Magic: นำการ์ดลง Trash เมื่อประมวลผลเสร็จ */
  trashWhenDone: boolean;
  /** ลำดับความสามารถในการ์ด (trigger) ไม่มี = Magic / Burst */
  source?: number;
  /** เอฟเฟกต์ที่เกิดพร้อมกัน (batch เดียวกัน + ผู้ควบคุมเดียวกัน) ผู้ควบคุมเลือกลำดับได้ */
  batch?: number;
  /** batch ของ trigger "เมื่อ…เสื่อมสภาพ" ที่เอฟเฟกต์นี้ทำให้เกิด (เสื่อมสภาพหลายตัวในเอฟเฟกต์เดียว = ครั้งเดียว · Q22669) */
  exhaustBatch?: number;
  /** BS19: batch ของ trigger "เมื่อ…ของเราฟื้นสภาพ" ที่เกิดจากเอฟเฟกต์นี้ (หลายตัว = ครั้งเดียว) */
  refreshBatch?: number;
  /** BS19 เซลด์นาร์ก: step mill ของเอฟเฟกต์นี้ทิ้งไม่ได้เลยเพราะเอฟเฟกต์ของคู่แข่ง */
  millBlockedByOpp?: boolean;
  /** batch ของ trigger "เมื่อสปิริตของเราถูกทำลาย/สูญสลาย" ที่เอฟเฟกต์นี้ทำให้เกิด (ทำลายหลายตัวพร้อมกัน = ครั้งเดียว · Q22359) */
  destroyBatch?: number;
  /** replaceDestroy.payOnce: การ์ดที่ถูกทำลายพร้อมกันและรอคำตอบเดียวกัน (saveOnceSteps) */
  saveOnce?: { batch: number; mode: 'all' | 'one'; price: string; pay: Step[]; state: 'refresh' | 'exhausted'; cards: { cardId: string; by: PlayerId; bySource?: string; effect: boolean }[] };
  /** [เมื่อถูกอัญเชิญ] ที่ถูกห้ามตอนอัญเชิญด้วยเอฟเฟกต์: ตรวจอีกครั้งเมื่อเอฟเฟกต์นั้นจบ (summonTriggerBan) */
  summonBanCheck?: true;
  /** เรียงลำดับทั้งชุดไว้แล้ว (choice order แบบ { order }): ไม่ถามลำดับซ้ำ */
  preOrdered?: true;
  /** Accel ที่เกิดจากเดลฟินิวต์ (runShownAccels): เจ้าของเทิร์นเรียงลำดับกันเองเท่านั้น · ผลที่เกิดต่อจาก Accel ใบก่อนต้องจบก่อนใบถัดไป (Q6163) */
  shownAccel?: true;
  /** เริ่มทำงานแล้ว (ประกาศ effectResolving แล้ว) */
  started?: boolean;
  /** Charge (ขอบเขตทำลาย BP +N) ที่มีอยู่ตอนเอฟเฟกต์นี้เริ่ม: Charge ที่เพิ่งได้ระหว่างเอฟเฟกต์ไม่เพิ่มขอบเขต (Q18642) */
  boostAtStart?: number;
  /** เอฟเฟกต์ Infinite Blade ที่ตัดสินว่าผู้โจมตีเสื่อมสภาพหรือไม่ (battle.exhaustHeld) */
  holdExhaust?: true;
  /** false = ไม่ประกาศตอนเริ่ม (Burst: ประกาศตอนเปิดจริง) */
  announce?: boolean;
  /**
   * trigger ที่ขั้นแรกเป็น "สามารถ…" (chooseOne ที่มีตัวเลือกไม่ใช้): ยังไม่ประกาศ effectResolving ตอนเริ่ม
   * ประกาศเมื่อผู้เล่นเลือกใช้ · เลือกไม่ใช้ = เอฟเฟกต์ไม่ได้ทำงาน ไม่มีแอนิเมชัน "เอฟเฟกต์ทำงาน" (กฎทางการ 9-1-2)
   */
  announceOnUse?: true;
  /** Burst ที่ถูกสั่งใช้โดย [Catalyze] */
  catalyzed?: boolean;
  /** ท่อน "หลังจากเบิร์สนั้นถูกสั่งใช้" ของ Catalyze (id เบิร์ส): เกิดพร้อม trigger allyBurstActivated ของเบิร์สนั้น = เลือกลำดับได้ */
  catalyzeThenFor?: string;
  /** เลือกแยกเบรฟที่เกินจำนวนออกจากการ์ดนี้ (กันเข้าคิวซ้ำ) */
  excessBraveFor?: string;
  /** BS35 ดอส-ไดมอส: ทิ้งการ์ดในมือจนเหลือ N ใบ (กันเข้าคิวซ้ำ) */
  handCapFor?: string;
  /** เอฟเฟกต์ "คอร์สเต็ปของเรา: …" (ทำงานจริงหลังเข้าดรอว์สเต็ปแล้ว แต่ถือว่าเกิดในคอร์สเต็ป: บิรันบะ "ยกเว้นในคอร์สเต็ป") */
  inCoreStep?: true;
  /** การ์ดที่ถูกทิ้งด้วย mill ล่าสุดของเอฟเฟกต์นี้ */
  milled?: string[];
  /** การ์ดที่เอฟเฟกต์นี้ทำลาย (BP ตอนถูกทำลาย / ประเภท) ใช้กับ ifDestroyed */
  destroyedByThis?: { bp: number; type: string; opponent: boolean; /** เจ็มรวมตอนถูกทำลาย */ symbols?: number; /** BS26 */ id?: string; /** BS27 มีเบรฟรวมร่างอยู่ตอนถูกทำลาย */ braved?: boolean; /** BS29 Lv ตอนถูกทำลาย */ level?: number; /** BSC06 เทพมารวายุ: สีบนสนามตอนถูกทำลาย */ colors?: string[] }[];
  /** BS09 refreshAllAllies: การ์ดที่ฟื้นสภาพโดยเอฟเฟกต์นี้ */
  refreshedByThis?: string[];
  /** BS10 สปิริตที่คู่แข่งเลือกเสื่อมสภาพด้วยเอฟเฟกต์นี้ (ไยบะโนะคามิ) */
  exhaustedChosen?: string;
  /** BS10 trigger lifeLost: ไลฟ์ลดเพราะเอฟเฟกต์ของคู่แข่ง */
  lifeLostByEffect?: boolean;
  /** BS27 trigger allyMealtiply: คอสต์รวมของการ์ดที่ Mealtiply เปิด */
  mealtiplyTotal?: number;
  /** BS11 สุโอว: เบิร์สที่ Catalyze สั่งใช้ ถือว่าไลฟ์เราเป็นค่านี้ */
  lifeAs?: number;
  /** BS10 มิโคโตะ: เอฟเฟกต์เลือกเป้า 1 ตัวของเบิร์สนี้ = ทั้งหมด */
  allTargets?: boolean;
  /** BS10 บิรันบะ: จำนวนคอร์ที่คู่แข่งได้จากวอยด์ */
  voidGain?: number;
  /** Soul Drive: Lv ของการ์ดก่อนนำโซลคอร์ออก ("ต่อจำนวน Lv ของอัลติเมทนี้" อ่านค่านี้ · Q&A ทางการ Q19432 มุโดว) */
  soulDriveLevel?: number;
  /** ตำแหน่งใน log ตอนเอฟเฟกต์เริ่ม (นับการ์ดที่ถูกทำลายโดยเอฟเฟกต์นี้) */
  logStart?: number;
  /** จำนวนเอฟเฟกต์ที่รอคิวอยู่ก่อนตอนเอฟเฟกต์นี้เริ่ม (ที่เกินจากนี้ = เกิดจากเอฟเฟกต์นี้ · "หลังจากเอฟเฟกต์นี้ทำงาน") */
  behind?: number;
  /** การ์ดที่กำลังรอ (waiting) ซึ่งเอฟเฟกต์นี้ไม่เกี่ยวด้วย: รอคิวอยู่ก่อนการ์ดเข้ารอ (flushDueWaiting) */
  apart?: string[];
  /** สปิริตที่เป็นต้นเหตุของ trigger นี้ */
  subjectId?: string;
  /** เบิร์ส: การ์ดต้นเหตุทุกใบ (destroySubject.all) */
  subjectIds?: string[];
  /** trigger lifeLost: จำนวนคอร์ไลฟ์ที่ลดลง */
  lifeLost?: number;
  /** BS27 จูเดคก้า: จำนวนการ์ดที่อยู่ใต้การ์ดต้นเหตุตอนออกจากสนาม */
  underCount?: number;
  /** trigger summon: การ์ดถูกอัญเชิญมาจากไหน */
  summonFrom?: string;
  /** BS29 โฮเกล: จำนวนการ์ดที่เอฟเฟกต์นี้อัญเชิญด้วย multiSummon */
  summonedCount?: number;
  /** BS27 trigger summon: จ่ายคอสต์เดิมของการ์ด (เงื่อนไข paidOriginalCost) */
  summonPaidOriginal?: boolean;
  /** เอฟเฟกต์นี้ทำให้การ์ดที่มี Soul Core สูญสลายแล้ว */
  depletedSoul?: boolean;
  /** เอฟเฟกต์จากเบิร์ส (แฟลชที่จ่ายคอสต์ต่อจากเบิร์สไม่นับ: เจ้าของโปรเจกต์กำหนด = กระจายด้วย Dispersion ได้) */
  isBurst?: boolean;
  /** BS28: เอฟเฟกต์ Accel (action accel) */
  accel?: true;
  /** BS28 บลูบลูเบอร์รี่: Mealtiply ที่ทำงานอีกครั้ง (พลาดอีกไม่ปลุก mealtiplyMissed) */
  mealtiplyRetry?: true;
  /** BS29: เบิร์สนี้ถูกสั่งใช้จากในมือ (เงื่อนไข burstFromHand) */
  fromHandBurst?: true;
  /** การ์ดสปิริตที่ใช้เป็นเมจิค (alsoMagic / grantMagic): นับเป็นเมจิคสำหรับ Dispersion (เจ้าของโปรเจกต์กำหนด) */
  asMagic?: boolean;
  /** trigger oppHandIncreased: จำนวนการ์ดที่มือคู่แข่งเพิ่มขึ้น */
  handIncrease?: number;
  /** BS26 อิลลูชันมิเรอร์: ระหว่างนี้ "คู่แข่ง" ของเอฟเฟกต์นี้ = ผู้ควบคุมเอง */
  mirrored?: boolean;
  /** BS26 ซิกเฟซุล: การ์ดที่ถามทิ้งการ์ดเพื่อไม่รับผลแล้ว (ในเอฟเฟกต์นี้) */
  dodgeAsked?: string[];
  /** BS14 U Trigger: คอสต์ของการ์ดที่ถูกวางที่แทรช (ล่าสุด) */
  uTriggerCost?: number;
  /** BS14 เฟลมบรีซ: ในเอฟเฟกต์นี้ คู่แข่งสั่งใช้เบิร์ส "หลังจากสปิริตของเราถูกทำลายโดยคู่แข่ง" ไม่ได้ */
  noDestroyBurst?: true;
  /** BS24 แฮมเมอร์อิมแพ็ค: การ์ดที่เอฟเฟกต์นี้ทำลาย เอฟเฟกต์ทั้งหมดไม่ทำงาน */
  destroyNoEffects?: true;
  /** 2VS2: ที่นั่งของคู่แข่งที่มือเพิ่มขึ้น (ทิ้งการ์ด "ต่อจำนวนที่เพิ่มขึ้น" = คนนั้นคนเดียว) */
  handSeat?: Seat;
  /** เอฟเฟกต์นี้ทิ้งเบิร์สของคู่แข่งได้ */
  burstDiscarded?: boolean;
  /** เอฟเฟกต์นี้มาจาก "เมื่อสปิริตนี้โจมตี" */
  fromAttack?: boolean;
  /** trigger ที่ทำงานขณะการ์ดอยู่บนมือ/ในแทรช: การ์ดย้ายออกจากที่นั้นก่อนถึงคิว = ไม่ทำงาน */
  zone?: 'hand' | 'trash';
  /** มี Soul Core บนการ์ดนี้ตอนเกิด trigger (การ์ดที่ออกจากสนามไปแล้ว) */
  soulSnapshot?: boolean;
  /** การ์ดที่ returnFromTrash ล่าสุดของเอฟเฟกต์นี้นำขึ้นมือ */
  returned?: string;
  /** จำนวนการ์ดที่ discardUpTo ทิ้ง */
  discardedCount?: number;
  /** BS20 บัลท์อันเดอร์ส: การ์ดที่ opponentRandomDiscard ของเอฟเฟกต์นี้ทิ้ง */
  discardedIds?: string[];
  /** BSC06 ดาร์คส์: คอสต์รวมของการ์ดที่ step discard ของเอฟเฟกต์นี้ทิ้ง */
  discardedCost?: number;
  /** BSC06 คุรุมะฮ็อปเปอร์: การ์ดที่ voidCore (to ally) ของเอฟเฟกต์นี้วางคอร์ */
  voidPlaced?: string[];
  /** debuff ของเอฟเฟกต์นี้ทำให้สปิริตกลายเป็น BP0 เป็นตัวแรกของเทิร์น */
  firstZeroBp?: boolean;
  /** เอฟเฟกต์นี้ทำให้การ์ดของคู่แข่งสูญสลาย */
  depleted?: boolean;
  /** จำนวนสปิริตคู่แข่งที่เอฟเฟกต์นี้เสื่อมสภาพ */
  exhaustedCount?: number;
  /** Kagemusha: เป้าที่ถูกเลือกเดิม / การ์ด Kagemusha ที่อัญเชิญแล้ว (การเลือกครั้งต่อไปของเอฟเฟกต์นี้ถูกบังคับ) */
  kageForce?: { orig: string; kage?: string };
  /** Kagemusha ดูดเอฟเฟกต์มาหมด: การเลือกที่เหลือของ step ชนิดนี้ต้องเล็งการ์ดนี้ (เล็งไม่ได้ = จบ) */
  kageAbsorb?: { cardId: string; stepDo: string };
  /** การ์ดที่ Kagemusha ตัดสินแล้ว (ไม่ถามซ้ำ) */
  kageDone?: string[];
  /** BS22 เทือกเขาดาบศักดิ์สิทธิ์: เป้าที่ถามเรื่องทิ้งมือกันเอฟเฟกต์นี้ไปแล้ว */
  shieldAsked?: string[];
  /** (BS07) เอฟเฟกต์ On Stage: การ์ดที่อัญเชิญด้วยเอฟเฟกต์นี้ถือว่าอัญเชิญโดย On Stage */
  onStage?: boolean;
  /** BSC02: การ์ดที่เอฟเฟกต์ On Stage นี้อัญเชิญ (trigger allyOnStage.onStageSummoned) */
  onStageSummonedId?: string;
  /** BSC02 งานขอบคุณแฟนคลับ: BP ของสปิริตที่ exhaustOwn เพิ่งเสื่อมสภาพ */
  exhaustedBp?: number;
  /** การ์ดที่ exhaustOwn ล่าสุดในเอฟเฟกต์นี้เสื่อมสภาพ (Assault: เน็กซัสที่ใช้) */
  exhaustedId?: string;
  /** BSC02 ทริคสเตอร์: จำนวนการ์ดที่ showFromHandAny วางแสดง */
  shownCount?: number;
  /** BS29 เดลฟินิวต์: การ์ดที่ showFromHandAny ของเอฟเฟกต์นี้วางนอกมือ */
  shownIds?: string[];
  /** BS16 Critical Hit: การ์ดที่ U Trigger ของเอฟเฟกต์นี้วางที่แทรช */
  uTriggerCardId?: string;
  /** BS24 หอดนตรีริธมิค (oncePerBatch): ต้นเหตุอื่นในครั้งเดียวกัน */
  batchSubjects?: string[];
  /** BSC03 Double U Trigger: จำนวนครั้งที่ฮิต */
  uTriggerHits?: number;
  /** Double / Triple U Trigger: การ์ดทุกใบที่ฮิต (Trigger Counter เลือก 1 ใบมาอ้างอิง: Q&A ทางการ Q875 · guardUTriggerIf / ifUTriggerCard) */
  uTriggerHitIds?: string[];
  /** BS26 การ์ดที่เอฟเฟกต์นี้ทำให้สูญสลาย */
  depletedIds?: string[];
  /** BS29: จำนวนคอร์ที่เอฟเฟกต์นี้นำออกจากการ์ด (coresOff · CountPer coresRemovedByThis) */
  coresRemoved?: number;
  /** BS26 จำนวนการ์ดที่ returnAllFromTrash นำขึ้นมือ */
  returnedCount?: number;
  /** BS16 เบรฟครีเมชัน: เบรฟของสปิริตที่เอฟเฟกต์นี้ทำลายล่าสุด */
  destroyedBraves?: string[];
  /** (BS07) trigger summon: การ์ดถูกอัญเชิญโดย On Stage / โดยเอฟเฟกต์ของการ์ดนี้ */
  summonByOnStage?: boolean;
  /** BSC05: trigger summon นี้เกิดจาก Friend */
  summonByFriend?: boolean;
  /** BSC29: trigger summon นี้ = อัญเชิญจากนอกมือ */
  summonFromOutside?: boolean;
  /** BSC05: เอฟเฟกต์นี้กำลังทำ Friend (อัญเชิญที่เกิดจากมัน = โดย Friend) · friendSource = สปิริตเจ้าของ Friend */
  friend?: boolean;
  friendSource?: string;
  /** BSC05 เนย์-แลนเทล: ถามนำเมจิคขึ้นมือแล้ว (ไม่ซ้อนกัน) */
  friendRetried?: boolean;
  /** BSC05 ซาวาเอล: การ์ดที่ Friend เปิดที่เลือกไว้บนสุดเด็ค */
  friendKept?: string;
  /** BS17: trigger อัญเชิญนี้เกิดจาก Summon Bolt */
  summonBySummonBolt?: boolean;
  /** BS17: เอฟเฟกต์นี้คือ Summon Bolt (อัญเชิญที่เกิดจากมัน = โดย Summon Bolt) */
  summonBolt?: boolean;
  summonBySource?: string;
  /** (BS08) การ์ดที่เพิ่งเลือกในเอฟเฟกต์นี้ (allySoulToTrash / buffChosen) */
  chosenId?: string;
  /** BS23 มิโนทอรอส: กำลังทำท่อน Rush อยู่กี่ชั้น */
  inRush?: number;
  /** (BS08) จำนวนการ์ดของคู่แข่งที่เอฟเฟกต์นี้นำกลับขึ้นมือ/เด็ค */
  bouncedCount?: number;

  /** (BS07) trigger allyDestroyed: การ์ดของคู่แข่งที่ทำลาย subject */
  destroyerId?: string;
  /** เอฟเฟกต์ "เมื่อสปิริต/เบรฟนี้ถูกอัญเชิญ" */
  onSummon?: boolean;
  /** ผู้ควบคุมเลือกไม่ใช้เอฟเฟกต์ "สามารถ" นี้ */
  declined?: boolean;
  /** เอฟเฟกต์นี้สั่งให้ "เมื่อถูกอัญเชิญ" (Bunshin) ของการ์ดใบนี้ทำงาน = จบแล้วคู่แข่งเปิดเบิร์สหลังเอฟเฟกต์อัญเชิญได้ (Q4503 / Q25215) */
  summonEffectOf?: string;
  /** BS22 อิมป์: เอฟเฟกต์นี้ส่งคอร์รีเสิร์ฟไปวอยด์เพื่ออัญเชิญแล้ว (อัญเชิญหลายใบพร้อมกัน = ครั้งเดียว Q4337) */
  surVoidDone?: boolean;
  /** จำนวน step ที่เอฟเฟกต์นี้ทำไปแล้ว (ใช้ดูว่า step แรกเป็นเงื่อนไขที่ไม่ผ่าน = เอฟเฟกต์ไม่ได้ทำงาน · Q20338) */
  ran?: number;
}

/** การตัดสินใจที่ engine รอจากผู้เล่น (ระหว่างนี้ทำได้แค่ choose หรือ concede) */
export type PendingChoice =
  | { kind: 'option'; player: PlayerId; sourceId: string; prompt: string; options: string[]; step: Step }
  | {
      kind: 'card';
      player: PlayerId;
      sourceId: string;
      prompt: string;
      candidates: string[];
      /** การ์ดที่แสดงจากเด็ค (ไม่ได้เลือกจะลง Trash) */
      revealed?: string[];
      /** ไม่เลือกก็ได้ (pick: null) */
      optional?: boolean;
      /** ข้อความปุ่ม "ไม่เลือก" (ถ้าไม่ระบุใช้ข้อความทั่วไป) */
      skipLabel?: string;
      /** เลือกแบบคว่ำหน้า (ทิ้งการ์ดในมือคู่แข่งแบบสุ่ม): ผู้เลือกไม่เห็นหน้าการ์ด ลำดับถูกสับแล้ว */
      blind?: boolean;
      step: Step;
    }
  /** จ่ายคอสต์ของการ์ด sourceId (ตอบด้วย pick: { pay: [...] } หรือ null = ไม่จ่าย) */
  | { kind: 'payCost'; player: PlayerId; sourceId: string; prompt: string; cost: number; step: Step }
  /**
   * วาง Core จากรีเสิร์ฟบนการ์ดที่กำลังอัญเชิญโดยไม่จ่ายคอสต์ (ตอบด้วย pick: { pay: [...] })
   * ต้องวางอย่างน้อย min ดวง (ถ้ารีเสิร์ฟมีไม่พอ ต้องวางทั้งหมด)
   */
  | { kind: 'placeCores'; player: PlayerId; sourceId: string; prompt: string; cardId: string; min: number; step: Step }
  /**
   * อัญเชิญการ์ดที่แสดงจากเด็คไม่จ่ายคอสต์ (เลือกทีเดียว ลงพร้อมกัน): ตอบด้วย pick: { summons: [...] }
   * max = จำนวนสูงสุด (null = กี่ใบก็ได้) ใบที่ไม่ได้เลือกไว้ใต้สุดเด็ค
   */
  | {
      kind: 'multiSummon';
      player: PlayerId;
      sourceId: string;
      prompt: string;
      revealed: string[];
      candidates: string[];
      max: number | null;
      /** ใบที่อัญเชิญเพิ่มได้โดยไม่นับใน max (BS36 ฟรอมาจ: การ์ดที่ถูกเปิดด้วย Mealtiply อัญเชิญได้นอกเหนือจาก 1 ใบของ Mealtiply · Q5951) */
      extra?: string[];
      /** คอสต์รวม (คอสต์บนการ์ด) ของการ์ดที่เลือกไม่เกินค่านี้ (ไชนิ่ง-ริวแมน / ยาคุโมะ / อิชู-บารัม) */
      costBudget?: number;
      /** costBudget นับคอสต์ในโซนปัจจุบัน (baseCost: การ์ดในแทรชที่มีคอสต์ในแทรชต่างออกไป · ยาคุโมะ) แทนคอสต์บนการ์ด */
      zoneCost?: true;
      step: Step;
    }
  /**
   * เรียงลำดับการ์ดที่จะนำกลับไปไว้บนสุด/ใต้สุดเด็ค ("โดยเรียงลำดับได้"): ตอบด้วย pick: { order: [...] } ครบทุกใบ
   * order[0] = ใบที่อยู่บนสุดของกลุ่ม · ใบสุดท้าย = ล่างสุดของกลุ่ม (ใต้สุดเด็ค = ใบสุดท้ายอยู่ล่างสุดของเด็ค)
   */
  | { kind: 'arrange'; player: PlayerId; sourceId: string; prompt: string; cardIds: string[]; where: 'top' | 'bottom'; step: Step }
  /**
   * เลือกการ์ดหลายใบทีเดียว (เอฟเฟกต์ที่เล็งหลายเป้า เช่น ทำลาย/เสื่อมสภาพ/BP- 2 ตัว): ตอบด้วย pick: { cards: [...] }
   * ต้องเลือกครบ count ใบ (ไม่ซ้ำ) · ผลเกิดกับทุกใบต่อกันในครั้งเดียว (ถาม Kagemusha ของทุกเป้าก่อน)
   */
  | {
      kind: 'multiCard';
      player: PlayerId;
      sourceId: string;
      prompt: string;
      candidates: string[];
      count: number;
      step: Step;
      /** เลือกกี่ใบก็ได้ (0 ถึง count) โดยค่ารวมไม่เกิน max (ฟง-นีด: BP รวมไม่เกิน 10000) */
      budget?: { max: number; values: Record<string, number>; label: string; /** ต้องเลือกอย่างน้อยกี่ใบ (แกรน-โวเดน: คงไว้ให้ครบ) */ min?: number };
    }
  /**
   * แบ่งจำนวนคอร์ที่จะส่งออกจากสปิริต/อัลติเมทหลายตัวทีเดียว (removeOpponentCores หลายเม็ด): ตอบด้วย pick: { alloc: { [cardId]: n } }
   * แต่ละตัวไม่เกิน caps[cardId] · รวมต้องเท่ากับ total พอดี (บังคับ ทำเท่าที่ทำได้)
   */
  | {
      kind: 'distribute';
      player: PlayerId;
      sourceId: string;
      prompt: string;
      candidates: string[];
      caps: Record<string, number>;
      total: number;
      /** place = วางคอร์วอยด์บนการ์ดของเรา (เทนเซย์) */
      to: 'reserve' | 'trash' | 'void' | 'place';
      step: Step;
    }
  /** เอฟเฟกต์หลายอันเกิดพร้อมกัน: pick = index ใน effects (อันนั้นทำงานก่อน ที่เหลือถามต่อ) หรือ { order: [index…] } เรียงทั้งหมดทีเดียว */
  | {
      kind: 'order';
      player: PlayerId;
      sourceId: string;
      prompt: string;
      /** key: เอฟเฟกต์ที่ key เท่ากันผลเหมือนกันทุกอย่าง (หน้าจอรวมเป็นอันเดียว ×N) */
      effects: { sourceId: string; source: number | null; key?: string }[];
    };

export interface GameState {
  config: GameConfig;
  /** โหมดเกม (ไม่มี = 1VS1) */
  mode?: '2v2';
  /** 1VS2 (กติกา 15 ข้อ 10): ฝั่งที่เล่นคนเดียว (ไม่มี partner) · ไลฟ์ 10, คอร์สเต็ป +2, ดรอว์สเต็ปจั่ว 2 */
  solo?: PlayerId;
  /** 2VS2: ที่นั่งที่กด "พร้อม" จบเมนสเต็ป/แอทแท็คสเต็ปแล้วในเทิร์นทีมนี้ */
  seatsReady?: Seat[];
  /** สถานะของ seeded RNG (เกมเดิน deterministic) */
  rng: number;
  turn: number;
  firstPlayer: PlayerId;
  turnPlayer: PlayerId;
  phase: Phase;
  battle: Battle | null;
  /** คิวเอฟเฟกต์ที่กำลังประมวลผล */
  queue: QueuedEffect[];
  /** รอผู้เล่นตัดสินใจ */
  choice: PendingChoice | null;
  /** เงื่อนไข Burst ที่เกิดขึ้นแล้ว รอถามเจ้าของ Burst เมื่อเอฟเฟกต์ที่กำลังทำงานจบ */
  pendingBursts: {
    player: PlayerId;
    on: BurstEvent;
    /** การ์ดต้นเหตุทั้งหมดของเหตุการณ์นี้ (เบิร์สที่มีตัวกรองต้นเหตุ subjectFilter) */
    subjects?: string[];
    /** afterOpponentSummonedByEffect: การ์ดเจ้าของเอฟเฟกต์ที่อัญเชิญ (ตัวที่ถูกอัญเชิญต่อด้วยเอฟเฟกต์ของใบอื่น เช่น Mealtiply ไม่นับเป็นต้นเหตุ · Q6224) */
    bySource?: string;
    /** การ์ดต้นเหตุ (เช่น การ์ดของคู่แข่งที่เอฟเฟกต์อัญเชิญเพิ่งทำงาน) */
    subjectId?: string;
    /** ต้นเหตุทุกตัวเป็นอัลติเมท: เบิร์ส "หลังจากสปิริต..." (subjectSpiritsOnly) ไม่เปิด */
    ultimateOnly?: true;
    /** P14 อัลติเมทรีเทิร์น: อัลติเมทที่เป็นต้นเหตุ (มีอัลติเมทอย่างน้อย 1 ตัว) */
    ultimateSubjectId?: string;
    /** SD28 เอ็กซอสต์เอนด์: จำนวนการ์ดที่มือคู่แข่งเพิ่ม (afterOpponentHandIncreased) */
    count?: number;
    /** 2VS2: ที่นั่งของคู่แข่งที่มือเพิ่มขึ้น (afterOpponentHandIncreased · กรีดธันเดอร์ "มือคู่แข่งตั้งแต่ 5 ใบ" = มือของคนนั้น) */
    handSeats?: (0 | 1)[];
  }[];
  /** ขั้นตอนของเทิร์นที่ต้องเดินต่อเมื่อเลือกเสร็จ (เช่น เอฟเฟกต์ใน Draw Step ให้เลือกทิ้งการ์ด) */
  /** extraDraw = ดรอว์สเต็ปเพิ่มหลังแอทแท็คสเต็ปจบแล้ว (มีตัวเลือกค้าง) → เดินต่อไปเอนด์สเต็ป */
  resume: 'afterDraw' | 'afterStart' | 'coreStepBody' | 'refreshStepBody' | 'resolveBattle' | 'endBattle' | 'endTurn' | 'drawStepStart' | 'declareAttack' | 'extraDraw' | 'extraDrawBefore' | 'turnEndExtra' | null;
  /** BS09 สุสานของจักรพรรดิมาร: การโจมตีที่รอผู้เล่นเลือกคอร์ที่จะจ่ายก่อน */
  pendingAttack?: { attackerId: string; fa?: { attackerId: string; holderId: string } };
  burstSetThisTurn: boolean;
  /** 2VS2: ที่นั่งของทีมเจ้าของเทิร์นที่เซ็ทเบิร์สแล้วในเทิร์นนี้ (ต่างคนต่างเซ็ทได้คนละครั้ง: กติกา 15) */
  burstSetSeats?: Seat[];
  /** "ในเทิร์นนี้ ... โจมตีไม่ได้": การ์ดของ player ประเภท types โจมตีไม่ได้ในเทิร์น turn */
  attackBans?: { player: PlayerId; turn: number; types: string[]; /** การ์ดต้นเหตุ: ตัวที่ไม่รับผลเอฟเฟกต์ของการ์ดนี้ (Shield / ก็อด-เซคส์) ยังโจมตีได้ */ sourceId?: string; /** BSC01: เฉพาะตัวที่ตรงตัวกรอง */ filter?: CardFilter; /** BS29 ฮิฟุมิ: ป้องกันไม่ได้ด้วย */ block?: true }[];
  /** "ในเทิร์นนี้ สปิริตเราทั้งหมด BP+": สปิริตของ player ที่ตรง filter BP+amount ในเทิร์น turn */
  turnBuffs?: { player: PlayerId; turn: number; amount: number; filter?: CardFilter; sourceId?: string; /** "ในเทิร์นนี้ สปิริต/อัลติเมทของคู่แข่งทั้งหมด BP-" (debuffAllOpponent): ผลจากคู่แข่ง = Shield กันได้ + นับอัลติเมทตามตัวกรอง */ opp?: true }[];
  /** เอฟเฟกต์ "เทิร์นละ 1 ครั้ง" ที่ใช้ไปแล้ว (player:cardNo:source) ล้างตอนจบเทิร์น */
  usedOncePerTurn?: string[];
  /** การ์ดที่ฟื้นสภาพไม่ได้ในรีเฟรชสเต็ปครั้งถัดไปของเจ้าของ (ล้างเมื่อผ่านรีเฟรชสเต็ปนั้น) */
  refreshLocks?: string[];
  /** P16 บรัม-ซันด์-นัวร์: ผู้เล่นที่คอร์ในแทรชกลับรีเสิร์ฟไม่ได้ในรีเฟรชสเต็ปครั้งถัดไป */
  trashCoreLocks?: PlayerId[];
  /** P16 ราชันบุปผา ทันโปโปะ: ในเทิร์นนี้ สปิริตของ player กลายเป็น BP0 (sourceId = การ์ดต้นเหตุ ใช้ตรวจ "ไม่รับผลเอฟเฟกต์") */
  spiritsBpZero?: { player: PlayerId; turn: number; sourceId: string; source: number }[];
  /** BS26 ไฮเพรสเชอร์ / อีเกรต: ฟื้นสภาพไม่ได้ทุกทาง (รีเฟรชสเต็ป + เอฟเฟกต์) จนถึงตอนเริ่มแอทแท็คสเต็ปครั้งถัดไปของเจ้าของ · by = การ์ดต้นเหตุ (เรืองแสง) */
  refreshLocksUntilAttack?: { cardId: string; by: string; source: number }[];
  /** BS13 สถานที่ศักดิ์สิทธิ์ต้องห้าม: จำนวนการ์ดในเด็คของแต่ละฝ่ายที่ถูกทิ้งโดยเอฟเฟกต์ของคู่แข่งในเทิร์นนี้ */
  milledByOpponent?: { turn: number; p1?: number; p2?: number };
  /** BS29 คิกนา-สวอน: จำนวนใบที่เด็คแต่ละฝ่ายถูกทิ้งด้วยเอฟเฟกต์ในเทิร์นนี้ (ทุกต้นเหตุ) */
  milledAll?: { turn: number; p1?: number; p2?: number };
  /** จำนวนจั่วเพิ่มของ Draw Step ปัจจุบัน (เอฟเฟกต์ก่อนจั่ว) */
  drawStepExtra?: number;
  /** ดรอว์สเต็ปนี้ถูก "แทนการจั่ว" (ที่นั่งที่ถูกแทน · 1VS1 = [0]) → ไม่จั่วเลย */
  drawStepReplaced?: number[];
  /** 2VS2: จั่วเพิ่ม/ลดในดรอว์สเต็ปนี้ แยกต่อที่นั่ง [ที่นั่ง 0, ที่นั่ง 1] */
  drawStepExtraSeats?: number[];
  /** ผู้เล่นที่ไลฟ์ได้รับความเสียหายในเทิร์นนี้ (ล้างเมื่อเริ่มเทิร์นใหม่) */
  lifeDamagedThisTurn?: PlayerId[];
  /**
   * การ์ดที่ "วางแสดงนอกมือ" (อันโกะ): ยังอยู่ใน hand เพื่อใช้งานได้เหมือนอยู่ในมือ แต่ทั้งสองฝ่ายเห็น
   * และไม่นับเป็นการ์ดในมือสำหรับเอฟเฟกต์ทิ้งการ์ด / เงื่อนไขจำนวนการ์ดในมือ (ใช้ handCards ใน rules)
   */
  shownCards?: string[];
  /** การ์ดที่อัญเชิญเป็นใบแรกสุดของเทิร์นนี้ ของแต่ละผู้เล่น */
  firstSummon?: { turn: number; p1?: string; p2?: string };
  /** P14 โคโตเนะ: จำนวนสปิริต/อัลติเมทที่ผู้เล่นแต่ละคนอัญเชิญในเทิร์นนี้ */
  summonCount?: { turn: number; p1: number; p2: number };
  /** สปิริตที่ไม่ถูกป้องกันในเทิร์นนี้ */
  unblockableTurn?: { cardId: string; turn: number }[];
  /** BS19 ดาร์ก ซอร์ดอล: ในเทิร์นนี้ไม่ถูกป้องกันโดยสปิริต Lv ไม่เกิน level */
  unblockLevelTurn?: { cardId: string; turn: number; level: number }[];
  /** BS19 รังของราชาแมลงมาร: ใช้สิทธิ์อัญเชิญ Quick ไม่จ่ายคอสต์ของเทิร์นนี้แล้ว */
  quickFreeUsed?: { player: PlayerId; turn: number }[];
  /** "ในเทิร์นนี้, เมื่อ..." ที่เมจิคตั้งไว้ (ล้างเมื่อจบเทิร์น) */
  turnTriggers?: { player: PlayerId; turn: number; on: 'allyDestroyed' | 'turnEnd' | 'allyUltExhausted' | 'allyBravedWonBattle' | 'allyWonBattle' | 'allyAttackHitLife' | 'allyAttack' | 'allySpiritToHand' | 'allyBlocked'; steps: Step[]; sourceId: string; paidWithSoul: boolean; filter?: CardFilter; byOpponent?: true }[];
  /** Draw Step แบบกดจั่วเอง: ผู้เล่นที่ต้องกดจั่ว (ระหว่างนี้ทำ action อื่นไม่ได้) */
  awaitingDraw?: PlayerId;
  /** เบิร์สที่ประกาศสั่งใช้แล้วรอทำ (เงื่อนไขเบิร์สของทั้งสองฝ่ายเกิดพร้อมกัน · กติกาเอเทอร์นัล Ver.17.0 ข้อ 6) */
  declaredBursts?: Partial<Record<PlayerId, Step[]>>;
  /** รีมือก่อนเริ่มเกม (config.mulligan): ผู้เล่นที่ยังไม่ได้ตัดสินใจ ตามลำดับ (ผู้เริ่มก่อน → ผู้เริ่มหลัง) · ว่าง/ไม่มี = เริ่มเกมแล้ว */
  mulligan?: PlayerId[];
  /** "ในเทิร์นนี้ สปิริตนั้นจะโจมตี/ป้องกันไม่ได้" */
  /** BS15 ร็อคโกเล็ม: การ์ดที่ประกาศโจมตีแล้วในเทิร์นนี้ */
  attackedThisTurn?: { turn: number; ids: string[] };
  /** BS15 แกลเลียน โกเล็ม: ในเทิร์นนี้คู่แข่งต้องป้องกันด้วยการ์ดนี้ถ้าทำได้ */
  forcedBlockers?: { cardId: string; turn: number }[];
  /** BS15 มิคาฟาร์: เทิร์นนี้ 1 ครั้ง เมจิคของ player นำสปิริตคู่แข่งกลับมือ/เด็ค = ไลฟ์คู่แข่ง 1 เม็ด */
  magicBounceLife?: { player: PlayerId; turn: number; used?: boolean };
  /** BS30 เฟเธอร์ล็อค: ในเทิร์นนี้ การ์ดที่ตรงตัวกรองโจมตี/ป้องกันไม่ได้ (ตัวที่ไม่รับผลเอฟเฟกต์ของ sourceId ไม่โดน) */
  filterLocks?: { turn: number; filter: import('@bs/cards').CardFilter; sourceId: string }[];
  turnLocks?: { cardId: string; turn: number; /** BS15: ป้องกันไม่ได้อย่างเดียว */ blockOnly?: boolean; /** BS26 ไฮม์แคนนอน: โจมตีไม่ได้อย่างเดียว */ attackOnly?: boolean }[];
  /** BSC02 คัทลียา: ในเทิร์นนี้ เอฟเฟกต์ "แอทแท็คสเต็ปของคู่แข่ง" / "เมื่อสปิริตนี้ป้องกัน" ของการ์ดนี้ไม่ทำงาน */
  timingLocks?: { cardId: string; turn: number; /** BS23 เนวาน: เอฟเฟกต์ "แอทแท็คสเต็ปของเรา" ของตัวนั้น */ own?: true }[];
  /** BS16 วินด์เซอร์เคิล: ในเทิร์นนี้ "เมื่อสปิริตนี้ถูกทำลาย" ของสปิริตผู้เล่นนี้ไม่ทำงาน */
  noDestroyTriggersTurn?: { player: PlayerId; turn: number }[];
  /** BS16 นีโอ แอกเกรสซีฟเรจ: ในเทิร์นนี้ การ์ดนี้ได้รับ True-Rage */
  turnRage?: { cardId: string; turn: number }[];
  /** BS16 โบนเซเบอร์ไทเกอร์: ในเทิร์นนี้ การ์ดของ player ที่ตรงตัวกรอง คอสต์ +amount */
  turnCostBoosts?: { player: PlayerId; turn: number; filter: CardFilter; amount: number }[];
  /** BS17 เพนตัน / พาวเวอร์ดาวน์: ในเทิร์นนี้ เด็คของ player จะไม่ถูกทิ้ง (cardId/source = ต้นเหตุ) */
  noMillTurns?: { player: PlayerId; turn: number; cardId: string; source: number }[];
  /** BS17 ออริฮาลคอน โกเล็ม: ในเทิร์นนี้ เมื่อ player ทิ้งเด็คคู่แข่งตั้งแต่ min ใบในครั้งเดียว = ไลฟ์คู่แข่ง 1 เม็ดไปรีเสิร์ฟ */
  bigMillLife?: { player: PlayerId; turn: number; min: number; sourceId: string }[];
  /** BSC03 ทามาโมโนะอิน: ในเทิร์นนี้ การ์ดของ player ที่ตรงตัวกรองไม่ถูกป้องกันโดยอัลติเมท */
  ultUnblockTurns?: { player: PlayerId; turn: number; filter: CardFilter }[];
  /** BS27 วาลคิรี่: ในเทิร์นนี้ ผู้โจมตีที่ตรงตัวกรองไม่ถูกสปิริตป้องกัน */
  spiritUnblockTurns?: { player: PlayerId; turn: number; filter: CardFilter }[];
  /** BS27 เซเว่นธ์ฟอร์ซ: ในเทิร์นนี้ การ์ดนี้ถือว่ามีคอสต์ cost */
  turnCostSets?: { cardId: string; turn: number; cost: number }[];
  /** BS27 อัลติเมท ลีน: ในเทิร์นนี้ การ์ดของ player ที่ตรงตัวกรองถูกทำลายจากการเทียบ BP = อยู่ต่อแบบฟื้นสภาพ */
  turnBpStay?: { player: PlayerId; turn: number; filter: CardFilter; by: string; source: number; /** BS28 สุครีพ: ถูกทำลายโดยเอฟเฟกต์ของคู่แข่งด้วย */ anyWay?: true; /** "สามารถคงอยู่" = ถามเจ้าของการ์ด */ may?: true }[];
  /** BS27 ดีเฟนส์เนบิวลา: ในเทิร์นนี้การ์ดนี้ถือว่าเป็น Lv1 */
  levelOneCards?: { cardId: string; turn: number }[];
  /** BS27 ชีดัส: การ์ดที่โจมตีครั้งถัดไปคอสต์ +amount → cardCostBoosts */
  nextAttackCostBoost?: { player: PlayerId; turn: number; filter: CardFilter; amount: number }[];
  /** BS27 ชีดัส: ในเทิร์นนี้การ์ดนี้คอสต์ +amount */
  cardCostBoosts?: { cardId: string; turn: number; amount: number }[];
  /** BS27 แมดโอเปอเรชัน: ในเทิร์นนี้การ์ดของ player ที่ตรงตัวกรอง Lv +amount */
  turnLevelPlus?: { player: PlayerId; turn: number; filter: CardFilter; amount: number; /** BS20: จนจบการต่อสู้นี้ (ล้างใน endBattle) */ battle?: true }[];
  /** BS27 บาอารัล: ในเทิร์นนี้ การ์ดของผู้เล่น target ที่ตรงตัวกรอง Lv คอสต์ +amount */
  turnLevelBoosts?: { target: PlayerId; turn: number; filter: CardFilter; amount: number; by: string; source: number }[];
  /** (สำรอง) การ์ดที่ U Trigger กำลังเปิด ถือว่าคอสต์ +N */
  uTriggerExtraCost?: { cardId: string; amount: number };
  /** "ในเทิร์นนี้ สปิริต/เน็กซัสของคู่แข่งทั้งหมดสูญเสียเอฟเฟกต์ทั้งหมด": การ์ดของ player เสียเอฟเฟกต์ในเทิร์น turn */
  effectsLost?: { player: PlayerId; turn: number; /** BS23 ไทรเวฟ: เฉพาะระหว่างการต่อสู้ของผู้โจมตีนี้ */ battleOf?: string }[];
  /** BS28 เลเซอร์-เลออน: ในเทิร์นนี้ "ผู้รวมร่าง BP+" ของสปิริตรวมร่างของผู้เล่นนี้เป็น 0 */
  braveBpZero?: { player: PlayerId; turn: number }[];
  /** BS23 ไชนิ่ง-เบรดรา: ในเทิร์นนี้ คอสต์ของการ์ดในมือใบนี้ = cost */
  handCostTurn?: { cardId: string; turn: number; cost: number }[];
  /** BS23 กราสไบนด์: ในเทิร์นนี้ สปิริตของ player ฟื้นสภาพไม่ได้ */
  noRefreshTurn?: { player: PlayerId; turn: number; by: string }[];
  /** BS23 ดีปซีอิลลูชัน: ในเทิร์นนี้ player อัญเชิญการ์ดสปิริต/เบรฟ 1 ใบ เสื่อมสภาพเน็กซัสแทนการจ่ายคอสต์ได้ */
  nexusPayTurn?: { player: PlayerId; turn: number; by: string };
  /** BS23 แคร็บแมน-AT: จำนวนครั้งที่แต่ละฝ่ายประกาศป้องกันในเทิร์นนี้ */
  blocksThisTurn?: { turn: number; p1?: number; p2?: number };
  /** BS22 ซอว์-สเนค: ในเทิร์นนี้ เอฟเฟกต์ของ player ส่งคอร์บนสปิริตคู่แข่งไปรีเสิร์ฟ = เสื่อมสภาพสปิริตนั้น */
  coreOffExhaust?: { player: PlayerId; turn: number };
  /** BS22 พริสซิลลา / มานาที-มาโรเดอร์: เบรฟของร่างต้นเหล่านี้คงอยู่บนสนามไม่ได้ (ตามร่างต้นไป · left = จำนวนเบรฟที่ยังไม่ตัดสิน) */
  braveNoStay?: { hostId: string; left: number }[];
  /** BS28 อิโบอิโนะคอง: เบรฟที่รวมร่างของผู้เล่นนี้ถือว่าคอสต์ 0 (ระหว่างเอฟเฟกต์) */
  braveCostZero?: { player: PlayerId; turn: number }[];
  /** BS28 วิชูเทน: จบเทิร์นนี้เมื่อเอฟเฟกต์ทั้งหมดจบ (ค่า = เลขเทิร์น) */
  endTurnNow?: number;
  /** "ในเทิร์นนี้ สปิริต/อัลติเมทที่มีเจ็มตั้งแต่ N เม็ดถือว่ามีเจ็ม 0" */
  symbolsZero?: { turn: number; minSymbols: number };
  /** เทิร์นที่มีสปิริตกลายเป็น BP0 โดย debuff ไปแล้ว */
  bpZeroTurn?: number;
  /** SD23: การ์ดที่กลายเป็น BP0 แล้วในเทิร์นนี้ ("ครั้งแรกในเทิร์นนี้" ต่อใบ) */
  bpZeroCards?: { turn: number; ids: string[] };
  /** ในเทิร์นนี้ ไลฟ์ของผู้เล่นนี้ไม่ได้รับความเสียหายจากการโจมตีของสปิริต/อัลติเมทคอสต์ตั้งแต่ minCost (ลิมิเต็ดบาเรีย) */
  lifeShields?: { player: PlayerId; minCost: number; turn: number; /** BSC01 เบิร์สต์แบริเออร์: คอสต์ไม่เกิน / เฉพาะสปิริต */ maxCost?: number; spiritsOnly?: true; /** BS26: เฉพาะสปิริตรวมร่าง */ braved?: true; /** SD23 เบิร์สสแนป: เฉพาะคอสต์เหล่านี้ */ costs?: number[]; /** SD24 มัสเซิลวอลล์: เฉพาะผู้โจมตีที่ฟื้นสภาพอยู่ */ refreshedOnly?: true; /** BS27 ดรีมแบริเออร์: ทุกกรณี */ all?: true; /** BS27 พอยซันเบรธ */ maxAttackerCores?: number }[];
  /** สปิริต/อัลติเมทที่ทำให้ไลฟ์ของ player เสียหายแล้วในเทิร์นนี้ (ลองเคพ) */
  lifeDamageBy?: { turn: number; player: PlayerId; ids: string[] };
  /** การโจมตีใบแรกสุดของเทิร์น */
  firstAttack?: { turn: number; cardId: string };
  // ---------------- BS07
  /** ในเทิร์นนี้ การ์ดนี้เจ็มสี color เพิ่ม count เม็ด */
  turnSymbols?: { cardId: string; turn: number; color: string; count: number; /** P14 มาเลออน-ฮาวล์: นับเฉพาะในสเต็ปนี้ */ phase?: string }[];
  /** BS23 ยามาโตะ: ในเทิร์นนี้ เมื่ออัลติเมทของ player ถูกป้องกันโดยสปิริตของคู่แข่ง ส่งคอร์ไลฟ์คู่แข่ง 1 เม็ดไปรีเสิร์ฟ (นับต่อการ์ดที่ให้ผล) */
  ultBlockedLife?: { player: PlayerId; turn: number; sourceId: string }[];
  /** ในเทิร์นนี้ การ์ดนี้ป้องกันได้แม้อยู่ในรูปแบบเสื่อมสภาพ */
  turnBlockExhausted?: { cardId: string; turn: number; /** BSC04 ซายะ-ไชน์: สปิริตทั้งหมดของผู้เล่นนี้ (cardId ว่าง) */ player?: PlayerId }[];
  /** ในเทิร์นนี้ การ์ดในมือ/นอกมือของ player ที่ตรงตัวกรอง คอสต์ +delta */
  turnHandCost?: { player: PlayerId; turn: number; filter: CardFilter; delta: number }[];
  /** ความสามารถ "เกมละ 1 ครั้ง" ที่ใช้แล้ว (player:cardNo:source) */
  usedOncePerGame?: string[];
  /** BS14 จัดจ์เมนต์ ดราโกนิส: ผู้เล่นที่ได้เล่นเทิร์นของตัวเองอีก 1 เทิร์นหลังจบเทิร์นนี้ (turn = เทิร์นที่ได้สิทธิ์) */
  extraTurn?: { player: PlayerId; turn: number };
  /** BS24 มาร์สบริงเกอร์: เมื่อจบเทิร์นนี้ ฟื้นสภาพอัลติเมท 3 ตัว แล้วแอทแท็คสเต็ป + เอนด์สเต็ปอีกครั้ง */
  turnEndExtra?: { player: PlayerId; turn: number; sourceId: string };
  /** (ภายใน) เลือกทำแอทแท็คสเต็ปเพิ่มแล้ว รอเข้าสเต็ป */
  extraAttackPending?: string;
  /** BS29 Double Drive: การ์ดที่โจมตีต่อได้อีกครั้ง (แม้เสื่อมสภาพ) · ล้างเมื่อประกาศโจมตีครั้งถัดไป / เทิร์นเปลี่ยน */
  attackAgain?: { cardId: string; turn: number };
  /** สปิริตที่ได้สิทธิ์โจมตีต่อ (attackAgainSelf) ไปแล้วในเทิร์นนี้ = ตัวละครั้งเดียวต่อเทิร์น (Double Drive "もう1回だけ" · เจ้าของโปรเจกต์กำหนด 86.8.12) */
  attackAgainUsed?: { turn: number; ids: string[] };
  /** BS14: จำนวนการต่อสู้ที่เกิดในเทิร์นนี้ (นับตอนเริ่มการต่อสู้) */
  battlesThisTurn?: { turn: number; count: number };
  // ---------------- BS08
  /** ในเทิร์นนี้ player อัญเชิญการ์ดประเภท types คอสต์ไม่เกิน maxCost ไม่ได้ */
  summonBans?: { player: PlayerId; turn: number; maxCost: number; types: string[]; /** มีผลถึงเทิร์นนี้ (ไม่ระบุ = เทิร์นเดียว) */ untilTurn?: number }[];
  /** BS26 เอ็ดเวิร์ด: ในเทิร์นนี้ player ใช้การ์ดในมือที่มีสีเหล่านี้ไม่ได้ (อัญเชิญ/เมจิค) */
  handColorBans?: { player: PlayerId; turn: number; colors: string[] }[];
  // ---------------- BS09
  /** ในเทิร์นนี้ ผู้เล่นนี้สั่งใช้เบิร์สไม่ได้ */
  burstBans?: { player: PlayerId; turn: number; /** BS28 เทพมารด้วง: เฉพาะระหว่างที่สปิริตรวมร่างของคู่แข่ง (ผู้ห้าม) โจมตี */ whileBravedAttacking?: true; /** BS21 ไวท์เอาต์: เฉพาะเบิร์สที่มีเงื่อนไขนี้ */ on?: string }[];
  /** ในเทิร์นนี้ ผู้เล่นนี้ใช้งานการ์ดเมจิคไม่ได้ */
  magicBans?: { player: PlayerId; turn: number; /** BS35 เทพมารฉลาม: เฉพาะเมจิคคอสต์ไม่เกินนี้ */ maxCost?: number; /** BSC06 เทพมารวายุ: เฉพาะเมจิคที่มีสีใดสีหนึ่งนี้ */ colors?: string[]; /** จนจบการต่อสู้นี้ (ล้างใน endBattle) */ battle?: true }[];
  /** BS24 เอเตะ: ในเทิร์นนี้ ผู้เล่นนี้ใช้งานได้เฉพาะการ์ดเมจิคที่มีสีเดียวกับเจ็มบนฟิลด์ของตัวเอง */
  magicGemColorBans?: { player: PlayerId; turn: number }[];
  /** ในเทิร์นนี้ การ์ดนี้ไม่รับเอฟเฟกต์ทั้งหมดของคู่แข่ง (เฟเธอร์บาเรีย) */
  turnImmune?: { cardId: string; turn: number; /** BS20 เพอร์เฟกต์รีแพร์: เฉพาะเอฟเฟกต์ของการ์ดประเภทนี้ */ fromTypes?: string[] }[];
  /** BS26 ซอร์ดฟิช: ในเทิร์นนี้สปิริตทั้งหมดของ player ไม่รับผลเอฟเฟกต์ของการ์ดคู่แข่งประเภทเหล่านี้ */
  turnImmuneAll?: { player: PlayerId; turn: number; fromTypes: string[]; /** อัลติเมทของเรา (ไม่ระบุ = สปิริตของเรา) */ targets?: 'ultimate'; /** BS23 แฟนทอมเจ็ตเตอร์ */ filter?: CardFilter }[];
  /** BS26 ซิกเฟซุล: การ์ดที่เลือกไม่รับผลเอฟเฟกต์ที่เล็งอยู่ (ใช้แล้วลบ) */
  dodged?: string[];
  /** BS26 เนินโซลูจ: การ์ดที่รอเจ้าของเลือกว่าจะใช้คอร์ไลฟ์กันสูญสลายไหม (checkDepletion ข้ามไว้ก่อน) */
  depletionHold?: string[];
  /**
   * การ์ดที่สูญสลาย / ถูกทำลาย = "รอ" (待機状態): ออกจากสนามแล้ว แต่ยังไม่อยู่ในแทรช
   * ลงแทรชหลังเอฟเฟกต์ที่เกี่ยวข้องทำงานจบทั้งหมด (คิวว่าง · ก่อนเบิร์ส) = กฎทางการ Ver.7.0/11 + Q&A 消滅に関して Q5 · ผู้เล่นรายงาน 86.6.1
   */
  depleting?: string[];
  /** ในเทิร์นนี้ ขณะสปิริตของ player ที่ตรงตัวกรองโจมตีอยู่ เอฟเฟกต์ของคู่แข่งจบแอทแท็คสเต็ปไม่ได้ */
  noEndAttackStep?: { player: PlayerId; turn: number; filter: import('@bs/cards').CardFilter }[];
  /** โซลคอร์ที่อยู่ในแทรชของแต่ละฝ่ายตอนตรวจครั้งล่าสุด (trigger oppSoulToTrash) */
  soulInTrashSeen?: Partial<Record<PlayerId, boolean>>;
  /** กติกา 16 Seal: การ์ดที่ Seal ล่าสุดของผู้เล่นนั้น (ต้นเหตุของตัวเลือกปลด Seal ตอนไลฟ์ลด) */
  sealBy?: Partial<Record<PlayerId, string>>;
  /** BS35 วิริจิโอรัส: การ์ดที่ฟื้นสภาพไม่ได้ตลอดเกม (ล้างเมื่อออกจากสนาม) */
  /** BS30 ทเวลฟ์เอนเนอร์จี: ในเทิร์นนี้ การ์ดในมือของ player ที่ตรง filter มีคอสต์ cost */
  turnHandCostSets?: { player: PlayerId; turn: number; filter: CardFilter; cost: number | 'life' }[];
  refreshLocksGame?: { cardId: string; by: string; source: number; /** BS29 แคสซิโอเปียซีล: เหลือเอนด์สเต็ปของ player อีกกี่ครั้งจึงปลด */ endSteps?: number; player?: PlayerId }[];
  /** BS35 กลอเรียส-ชีพ: ผู้เล่นนี้เพิ่งทิ้งเด็คแทนการเสียไลฟ์ (step opponentLifeToReserve ที่รออยู่ข้าม 1 ครั้ง) */
  lifeGuardUsed?: PlayerId;
  /** BS29 รีแอคทีฟแบริเออร์: ไลฟ์ของผู้เล่นนี้ลดได้เพียง 1 ในครั้งนี้ */
  lifeGuardCap?: PlayerId;
  /** BS29 เดลต้าแบริเออร์ */
  lifeFloors?: { player: PlayerId; turn: number; attackMinCost: number }[];
  /** BS30 แวคคั่มซิมโบล: ในเทิร์นนี้สปิริต/อัลติเมทของผู้เล่นนี้เสียเจ็มสีนี้ 1 เม็ด */
  symbolLoss?: { player: PlayerId; turn: number; color: string }[];
  /** BS30 ใบเรือ: จำนวนการ์ดที่ตรงตัวกรองซึ่งผู้เล่นอัญเชิญจากมือ/นอกมือในเทิร์นนี้ */
  limitedSummons?: { turn: number; p1?: number; p2?: number };
  /** กติกา 16 ข้อ 3: ไลฟ์ลดระหว่าง Seal เอาคอร์ปกติออกไปแล้ว = ถามเจ้าของไลฟ์ว่าจะเอาโซลคอร์ออกแทนไหม (coreId = คอร์ปกติที่ออกไป · to = ที่ที่คอร์ไลฟ์ไป) */
  unsealOffer?: { player: PlayerId; coreId: string; to: 'reserve' | 'trash' }[];
  // ---------------- BS10
  /** ในเทิร์นนี้ เจ็มของการ์ดนี้เป็น 0 (โทฟุบอย) */
  symbolsZeroCards?: { cardId: string; turn: number }[];
  /** SJ16 อัลติเมท สไตรค์เวิร์ม-เลโอ: ในเทิร์นนี้ เจ็มอัลติเมทของการ์ดนี้เป็น count เม็ด (ดู extraSymbolsRaw) */
  ultSymbolSet?: { cardId: string; turn: number; count: number }[];
  /** ในเทิร์นนี้ สปิริตทั้งหมดของ player ถือว่าเป็น Lv1 (สวนลอยฟ้า) */
  levelOneTurn?: { player: PlayerId; turn: number; /** BS24 บีฮีมอธ: อัลติเมทด้วย */ ultimates?: true }[];
  /** BS12 อาบิส-อโพคาลิพส์ / พันหัตถ์คันนนจู่โจม: ในเทิร์นนี้ถือว่าเป็น Lv สูงสุด (cardId ว่าง = สปิริตทั้งหมดของผู้เล่นนี้) */
  maxLevelTurn?: { player: PlayerId; turn: number; cardId?: string; /** BS30 คาโนปุส: เฉพาะระหว่างการต่อสู้ที่ผู้โจมตีคือการ์ดนี้ */ battleOf?: string; /** BS29 แดช-ยามันชี */ filter?: CardFilter }[];
  /** BS12 มิสึรุกิ: จำนวนสปิริต/อัลติเมทของคู่แข่ง (ของ controller) ที่เบิร์ส burstId ทำลาย/ทำให้สูญสลาย */
  burstKills?: { burstId: string; controller: PlayerId; count: number };
  /** ในเทิร์นนี้ การ์ดนี้ไม่ถูกทำลาย */
  noDestroyTurn?: { cardId: string; turn: number }[];
  // ---------------- BS11
  /** ในเทิร์นนี้ การ์ดนี้สูญเสียเอฟเฟกต์ทั้งหมด (นปเปะระเกิร์ล) */
  negatedCards?: { cardId: string; turn: number; /** BS26: หมดเมื่อจบการต่อสู้ */ battle?: boolean }[];
  /** ในเทิร์นนี้ การ์ดของ player ที่ตรงตัวกรองเจ็มเป็น 0 (โททอลซอง) */
  symbolsZeroTurn?: { player: PlayerId; turn: number; filter: CardFilter }[];
  /** ในเทิร์นนี้ การ์ดนี้ทำความเสียหายแก่ไลฟ์ของ player ไม่ได้ (หิมะน้ำแข็ง เซอร์เคิล) */
  noLifeDamageCards?: { cardId: string; player: PlayerId; turn: number }[];
  /** SD35 ไวลด์ไรด์: ในเทิร์นนี้ การ์ดนี้ทำลายเฉพาะสปิริตคู่แข่งด้วยการเทียบ BP = ฟื้นสภาพ */
  refreshOnWinCards?: { cardId: string; turn: number }[];
  /** BS28 บาร์บาริฮอปเปอร์: ในเทิร์นนี้ ผู้โจมตีนี้ทำลายเฉพาะคู่แข่งจากการเทียบ BP = ไลฟ์คู่แข่ง 1 เม็ดลงแทรช */
  lifeOnWinCards?: { cardId: string; turn: number; /** BS23 ควิกลี่ซอร์ด: ไลฟ์ไปรีเสิร์ฟ */ toReserve?: true }[];
  /** BS29 ดรีมรีเวนจ์: ชนะการเทียบ BP (ทำลายเฉพาะฝ่ายคู่แข่ง) ในเทิร์นนี้ = ทำ steps */
  winStepsCards?: { cardId: string; turn: number; steps: Step[]; sourceId: string; controller: PlayerId }[];
  /** ในเทิร์นนี้ เอฟเฟกต์ของการ์ดที่ชื่อมีคำเหล่านี้ถือว่าได้ส่งโซลคอร์ลงแทรชแล้ว (ลองฟิลด์ cardId/source = ต้นเหตุ) */
  soulCostFree?: { player: PlayerId; turn: number; names: string[]; cardId: string; source: number }[];
  /** ในเทิร์นนี้ player โจมตี/ป้องกันได้ต่อเมื่อส่งคอร์ 1 เม็ดบนตัวนั้นไปวอยด์ (ผ่าวิบัติไร้ผนึก) */
  coreTaxTurn?: { player: PlayerId; turn: number }[];
  /** ในเทิร์นนี้ การโจมตีของการ์ดนี้ที่ทำความเสียหายไลฟ์ = ส่งคอร์ไลฟ์คู่แข่งเพิ่ม 1 เม็ด */
  hitLifeTurn?: { cardId: string; turn: number }[];
  /** ในเทิร์นนี้ สปิริตของ player ที่ตรงตัวกรอง: เมื่อโจมตี คู่แข่งสั่งใช้เบิร์สไม่ได้ (เฮียคุเตะ) */
  attackNoBurstGrants?: { player: PlayerId; turn: number; filter: import('@bs/cards').CardFilter }[];
  /** การ์ดเมจิคที่ใช้งานในการต่อสู้ปัจจุบัน (เฟรกรันส์รีเวอร์) */
  battleMagic?: { cardId: string; player: PlayerId }[];
  /** คอร์ที่แต่ละฝ่ายได้จากวอยด์โดยเอฟเฟกต์ ตั้งแต่ตรวจครั้งล่าสุด (บิรันบะ) */
  voidGained?: Partial<Record<PlayerId, number>>;
  /** ในเทิร์นนี้การ์ดนี้ถือว่าไร้สี (คำสาปบงการชีพที่ถูกสั่งใช้โดย Catalyze) */
  colorlessTurn?: { cardId: string; turn: number }[];
  /** BS20 สไปรัลเวน: ในเทิร์นนี้การ์ดบนสนามเหล่านี้ถือว่าไร้สี (cardColors / fieldSymbols) */
  turnColorless?: { turn: number; ids: string[] };
  /** SD13 โซลลีป: ในเทิร์นนี้การ์ดเหล่านี้ถือว่าเป็นสีที่ระบุ (แทนสีเดิม) */
  turnColorSet?: { turn: number; colors: Record<string, 'red' | 'purple' | 'green' | 'white' | 'yellow' | 'blue'> };
  /** SD15 แอสเซนชันซีโร่: ในเทิร์นนี้ สปิริตของคู่แข่ง (ของ player) กลายเป็น BP0 = เสื่อมสภาพ */
  /** P13 ดาร์ก-มิตสึจาราชิ: ในเทิร์นนี้ผู้เล่นนี้ใช้เมจิคได้เฉพาะสีที่ตรงกับเจ็มบนฟิลด์ตัวเอง */
  magicOwnColorsTurn?: { turn: number; player: PlayerId };
  /** P13 แฮมเมอร์เบรก: ในเทิร์นนี้เอฟเฟกต์ BP+ ของผู้เล่นนี้ไม่ทำงาน */
  noBpPlus?: { turn: number; player: PlayerId };
  /** การ์ดที่ถูกทำลายพร้อมกันครั้งล่าสุด (batch เดียวกัน · BS19 หอคอยน้ำแข็งย้อยกลับหัว Q22476) */
  destroyedTogether?: { batch: number; ids: string[] };
  /** PB13 กราวนด์-ออฟ-โรโร: รอเริ่มเกมใหม่ (การ์ดต้นเหตุ) */
  restartNow?: string;
  /** PB13 กราวนด์-ออฟ-โรโร: เกมนี้ใช้เอฟเฟกต์เริ่มเกมใหม่ไปแล้ว */
  restartUsed?: boolean;
  exhaustZeroTurn?: { turn: number; player: PlayerId; sourceId: string };
  /** ในเทิร์นนี้ เจ็มของสปิริต/อัลติเมทของ player ที่ตรงตัวกรองเปลี่ยน count เม็ด (ลบได้) */
  turnSymbolBuffs?: { player: PlayerId; turn: number; filter?: CardFilter; color: string; count: number }[];
  /** BS26 ประกายแห่งซูเปอร์โนวา: ในเทิร์นนี้การ์ดในมือของ player ที่ตรงตัวกรองมีคอสต์เท่ากับไลฟ์ */
  turnHandCostLife?: { player: PlayerId; turn: number; filter: CardFilter }[];
  /** player ข้ามสเต็ปเหล่านี้ในเทิร์น turn */
  skipSteps?: { player: PlayerId; turn: number; steps: ('refresh' | 'main')[] }[];
  /** BSC05 ฟลาม X: ผู้เล่นจั่วการ์ดไม่ได้ในเทิร์นนี้ */
  drawBans?: { player: PlayerId; turn: number }[];
  /** ในเทิร์นนี้ ไลฟ์ของ player เสียหายรวมได้ไม่เกิน 1 (กำแพงผลึกขาว · used = ที่เสียไปแล้วหลังเริ่มมีผล) */
  lifeCapOne?: { player: PlayerId; turn: number; used?: number }[];
  /** SD19 เบลซซิ่งเบิร์ส: ในเทิร์นนี้ การโจมตีของสปิริตคู่แข่งทำให้ไลฟ์ของ player ลดลงได้ครั้งละ 1 */
  /** SD28 อัลติเมทเกน: U Trigger ของการ์ดเหล่านี้ไม่ทำงานในเทิร์นนั้น */
  uTriggerOff?: { cardId: string; turn: number }[];
  lifePerAttackCap?: { player: PlayerId; turn: number }[];
  /** SD20 โลการ์ด: ไลฟ์ของ player ที่ลดไปแล้วในเทิร์นนี้จากเอฟเฟกต์ของอัลติเมทคู่แข่ง */
  ultEffectLifeLost?: { player: PlayerId; turn: number; used: number }[];
  /** ในเทิร์นนี้ การ์ดนี้โจมตีไม่ได้ */
  turnNoAttack?: { cardId: string; turn: number }[];
  /** เทิร์นที่ [เมื่อป้องกัน] ทำงานตอนโจมตีแทน (แอทแท็คชิฟท์) */
  attackShiftTurn?: number;
  /** สเต็ปที่ต้องเข้าเพิ่มหลังจบแอทแท็คสเต็ป (จาก extraSteps) */
  extraSteps?: ('refresh' | 'attack' | 'draw')[];
  /** อิจิโกะฮิโทฟุริ: สปิริตของ attackerOwner ตัวนี้ต้องโจมตีเป็นใบแรกของสเต็ป และ holder เข้าป้องกันเอง */
  forcedAttack?: { turn: number; attackerId: string; holderId: string };
  /** BS27 ดริลลาสมอส: ในเทิร์นนี้สปิริตเหล่านี้ต้องโจมตีถ้าทำได้ */
  mustAttackTurn?: { turn: number; ids: string[] };
  players: Record<PlayerId, PlayerState>;
  cards: Record<string, CardInstance>;
  cores: Record<string, CoreInstance>;
  nextCoreId: number;
  winner: PlayerId | null;
  endReason: EndReason | null;
  log: GameEvent[];
}

export type EndReason = 'lifeZero' | 'deckOut' | 'concede' | /** ออนไลน์: ไม่มีการกระทำเกินเวลา (คู่แข่งส่ง concede แทน) */ 'timeout' | /** BSC02 ดีว่าสเตจ: ชนะด้วยเอฟเฟกต์ */ 'effectWin';

/** ปลายทางของการย้าย Core */
export type CoreTarget = { area: 'reserve' } | { cardId: string };

export type Action = ActionBody & { /** 2VS2: ที่นั่งที่ทำ action นี้ (ไม่มี = 0) */ seat?: Seat };

type ActionBody =
  /**
   * อัญเชิญจากมือ: Main Step หรือ (การ์ดที่มี [Quick]) ใน Flash timing
   * braveOnto = Brave รวมร่างกับสปิริตนี้ (ไม่วาง Core บน Brave)
   */
  | { type: 'summon'; player: PlayerId; cardId: string; payment: string[]; placement: string[]; /** เมนสเต็ป: อัญเชิญตามปกติ ไม่ใช้ Quick (ผล "หลังอัญเชิญด้วย Quick" เช่น Rush / Seal ไม่ทำงาน · ทางการ Q4135 / Q4498) · ไม่ระบุ = จ่าย/วางจากรีเสิร์ฟล้วนถือว่าใช้ Quick */ noQuick?: true; /** BS23 โซเอ็น-ดรากูน ฯลฯ: การ์ดใบอื่นที่เสื่อมสภาพเพิ่มเพื่อลดคอสต์การอัญเชิญครั้งเดียวกัน (ต่อจาก exhaustForPay · Q4460) */ exhaustForPayMore?: string[]; /** BS30 คราวน์-เครน: สปิริตของคู่แข่งที่เลือกเสื่อมสภาพ (ใบละ 1 ตัว · ลดคอสต์ตามคอสต์ของตัวนั้น) */ quickExhaust?: string[]; /** BS30 พิทาย่า: สปิริตของเราที่ทำลายเพื่อลดคอสต์ (summonDestroyReduce) */ destroyForReduction?: string[]; braveOnto?: string; /** อิมาจินเบรฟ (กติกา 17): รวมร่างฝั่งไหน (ไม่ระบุ = ฝั่งแรกที่ว่างและเข้าเงื่อนไข) */ braveSide?: 'right' | 'left'; /** สิงโตควันม่วง: ทิ้งใบบนสุดเด็คก่อนจ่าย ใบละคอสต์ -1 */ mill?: number; /** BS27 ห้าปราชญ์จักรพรรดิมังกร: อัญเชิญเป็นคอสต์ตาม summonAsCost (ไม่ใช่การจ่ายคอสต์เดิม) */ asCost?: true; /** BS12 คาเมะมิสึ: เสื่อมสภาพเน็กซัสของเรา ใบละ = จ่ายแล้ว 1 คอสต์ · จำนวน (engine เลือกใบให้) หรือรายชื่อเน็กซัสที่ผู้เล่นเลือก */ exhaustNexus?: number | string[]; /** SD27 เอริดานัส: เสื่อมสภาพการ์ดนี้ = ลดคอสต์ครบทุกช่อง */ exhaustForReduction?: string; /** BS28 เนโร-ดรากดิอุส: เสื่อมสภาพการ์ดนี้ = ถือว่าจ่ายคอสต์แล้วสูงสุด N */ exhaustForPay?: string }
  | { type: 'deployNexus'; player: PlayerId; cardId: string; payment: string[]; placement: string[] }
  /** timing: เอฟเฟกต์ที่จะใช้ ([Main] หรือ [Flash]) ไม่ระบุ = [Main] ถ้ามี ไม่งั้น [Flash]; ระหว่าง Flash timing ใช้ได้แค่ [Flash] */
  | { type: 'useMagic'; player: PlayerId; cardId: string; payment: string[]; timing?: 'main' | 'flash'; /** BS19 นักปราชญ์เพนตัน: การ์ดของเราที่เสื่อมสภาพแทนการจ่ายคอสต์ */ exhaustForPay?: string[] }
  /** BS28 Accel: ใช้เอฟเฟกต์ Accel ของการ์ดสปิริตในมือ (จ่ายคอสต์ Accel ไม่วางคอร์) */
  /** BS30 Advent (煌臨): การ์ดในมือวางซ้อนบนสปิริต targetId ของเรา · soulCoreId = โซลคอร์ที่ไปแทรช (ไม่ระบุ = รีเสิร์ฟ → สนาม → ไลฟ์) */
  | { type: 'advent'; player: PlayerId; cardId: string; targetId: string; soulCoreId?: string }
  | { type: 'accel'; player: PlayerId; cardId: string; payment: string[]; /** BS28 ฮะนุมาริน: ใช้โดยไม่จ่ายคอสต์ แล้วอัญเชิญการ์ดนั้นแทนการวางนอกมือ */ free?: boolean }
  | { type: 'moveCores'; player: PlayerId; moves: { coreId: string; to: CoreTarget }[] }
  | { type: 'setBurst'; player: PlayerId; cardId: string }
  /** Main Step: ทิ้ง Burst ที่เซ็ทอยู่ลง Trash (ไม่นับเป็นการเซ็ท) */
  | { type: 'discardBurst'; player: PlayerId }
  | { type: 'endMain'; player: PlayerId }
  | { type: 'declareAttack'; player: PlayerId; attackerId: string }
  | { type: 'endAttackStep'; player: PlayerId }
  | { type: 'passFlash'; player: PlayerId }
  | { type: 'declareBlock'; player: PlayerId; blockerId: string }
  | { type: 'noBlock'; player: PlayerId }
  /** ตอบ PendingChoice: index ของตัวเลือก, id การ์ด, { pay } สำหรับจ่ายคอสต์ หรือ null = ไม่จ่าย */
  | { type: 'choose'; player: PlayerId; pick: ChoicePick }
  /** Flash [Evolution]: ย้าย Core จากสปิริตอื่นของเรามาวางบน cardId */
  | { type: 'evolve'; player: PlayerId; cardId: string; cores: string[] }
  /**
   * ใช้เอฟเฟกต์ Flash ของการ์ดบนสนาม (ability kind activated ที่บรรทัด source)
   * from = การ์ดที่เป็นเจ้าของเอฟเฟกต์ (cardId เอง หรือ Brave ที่รวมร่างอยู่ซึ่งให้เอฟเฟกต์นี้)
   * ต้องระบุเมื่อผู้รวมร่างกับ Brave มีเอฟเฟกต์ที่บรรทัดเดียวกัน (เช่น ไทคูน + โอเทนตะ: บรรทัด 1 ทั้งคู่) · ไม่ระบุ = อันแรกที่ตรง (แบบเดิม)
   */
  | { type: 'activate'; player: PlayerId; cardId: string; source: number; from?: string }
  /**
   * Main Step: ย้าย Brave บนสนามของเรา
   *  - Brave เดี่ยว → รวมร่างกับ hostId (Core บน Brave กลับรีเสิร์ฟ, ผู้รวมร่างมีสภาพตาม Brave)
   *  - Brave ที่รวมร่างอยู่ → ย้ายไป hostId อื่น (ผู้รวมร่างใหม่มีสภาพตามผู้รวมร่างเดิม)
   *  - hostId null = แยกร่าง: วาง Core (placement) บน Brave, Brave มีสภาพตามผู้รวมร่างเดิม
   */
  | { type: 'brave'; player: PlayerId; braveId: string; hostId: string | null; placement?: string[]; /** อิมาจินเบรฟ: ฝั่งที่จะรวมร่าง */ side?: 'right' | 'left'; /** อิมาจินเบรฟ: แยกร่างจากผู้รวมร่างตัวนี้ (hostId null) */ from?: string }
  /** timeout = ออนไลน์: อีกฝ่ายส่งแทนเมื่อผู้เล่นนี้ไม่มีการกระทำเกินเวลา (ผลเหมือนยอมแพ้ ต่างแค่เหตุผลที่แสดง) */
  | { type: 'concede'; player: PlayerId; timeout?: boolean }
  /** Draw Step แบบกดจั่วเอง (config.manualDraw) */
  | { type: 'drawStep'; player: PlayerId }
  /** รีมือก่อนเริ่มเกม (config.mulligan): redraw = คืนมือทั้งหมดเข้าเด็ค สับ แล้วจั่วใหม่เท่ามือเริ่ม · false = ใช้มือนี้ */
  | { type: 'mulligan'; player: PlayerId; redraw: boolean }
  /** (BS07) แอทแท็คสเต็ปของเรา: ใช้ On Stage ของการ์ดบนสนาม (ability onStage ที่บรรทัด source) แทนการโจมตี */
  | { type: 'onStage'; player: PlayerId; cardId: string; source: number };

/** การ์ดหนึ่งใบที่อัญเชิญพร้อมกัน: วาง Core (cores) หรือ Brave รวมร่างกับ braveOnto */
export interface SummonPick {
  cardId: string;
  cores?: string[];
  braveOnto?: string;
}

export type ChoicePick = number | string | { pay: string[] } | { summons: SummonPick[] } | { order: string[] } | { alloc: Record<string, number> } | { cards: string[] } | null;

export type GameEvent =
  | { type: 'gameStarted'; firstPlayer: PlayerId }
  /** PB13 กราวนด์-ออฟ-โรโร: เริ่มเกมใหม่ตั้งแต่เทิร์น 1 (การ์ดทุกใบกลับเข้าเด็ค · ไลฟ์คงเดิม) */
  | { type: 'gameRestarted'; firstPlayer: PlayerId; cardId: string }
  /** ตัดสินใจรีมือแล้ว (redraw = รีมือ: ตามด้วย cardDrawn ของมือใหม่) */
  | { type: 'mulliganDecided'; player: PlayerId; redraw: boolean }
  | { type: 'turnStarted'; turn: number; player: PlayerId }
  | { type: 'phaseChanged'; phase: Phase }
  | { type: 'coreGained'; player: PlayerId; coreId: string }
  | { type: 'cardDrawn'; player: PlayerId; cardId: string }
  | { type: 'refreshed'; player: PlayerId }
  /** from = ที่มาเมื่ออัญเชิญด้วยเอฟเฟกต์ (ไม่จ่ายคอสต์) */
  | { type: 'summoned'; player: PlayerId; cardId: string; paid: number; from?: 'deck' | 'burst' | 'hand' | 'trash' | 'other'; quick?: boolean; /** อัญเชิญจากแทรชแบบจ่ายคอสต์ */ fromTrash?: true; /** BS07 อัญเชิญด้วย On Stage (หน้าเว็บเล่นฉากขึ้นเวที) */ onStage?: true }
  | { type: 'nexusDeployed'; player: PlayerId; cardId: string; paid: number }
  | { type: 'magicUsed'; player: PlayerId; cardId: string; paid: number; timing: 'main' | 'flash' }
  /** BS28 ใช้ Accel ของการ์ดในมือ */
  | { type: 'accelUsed'; player: PlayerId; cardId: string; paid: number }
  | { type: 'coresMoved'; player: PlayerId; count: number }
  /** BS10 Bunshin: การ์ดบนสุดเด็คกลายเป็นสปิริตร่างแยก */
  | { type: 'bunshin'; player: PlayerId; cardIds: string[] }
  /** BS10 Bunshin: สปิริตร่างแยก 1 ใบลงสนามแล้ว (sourceId = การ์ดที่ใช้ Bunshin · หน้าเว็บ = ฉากแยกร่าง) */
  | { type: 'bunshinPlaced'; player: PlayerId; cardId: string; sourceId: string; /** ลำดับในครั้งนี้ (0, 1, …) */ index: number }
  /** BS17 ออร์แกนปีกทองคำ: นำใบบนสุดเด็คไปวางคว่ำใต้การ์ดนี้ */
  | { type: 'deckToUnder'; player: PlayerId; cardId: string; cardIds: string[]; /** BS19: จากมือ (ไม่ใช่เด็ค) */ fromHand?: true }
  /** BS17 ออร์แกนปีกทองคำ: ทิ้งการ์ดใต้การ์ดนี้ลงแทรช */
  | { type: 'underDiscarded'; player: PlayerId; nexusId: string; cardId: string }
  /** สปิริตร่างแยกถูกทิ้ง (จะกลับขึ้นมือ/เข้าเด็ค / หงายแล้วไม่ใช่การ์ดสปิริต) */
  | { type: 'cloneDiscarded'; player: PlayerId; cardId: string }
  | { type: 'burstSet'; player: PlayerId; replacedCardId: string | null }
  /** BSC01: เบิร์สถูกนำกลับขึ้นมือ */
  | { type: 'burstToHand'; player: PlayerId; cardId: string }
  | { type: 'burstDiscarded'; player: PlayerId; cardId: string; /** ถูกเอฟเฟกต์ของคู่แข่งทำลาย (ไม่ใช่เจ้าของทิ้งเอง) */ byEffect?: true }
  | { type: 'depleted'; cardId: string; /** BSC04 ไดอาน่า-เฟลอร์ X: เบรฟที่อยู่ในรูปแบบสปิริตลงแทรช (ไม่ใช่การสูญสลาย) */ braveBan?: true }
  | { type: 'attackDeclared'; attackerId: string }
  | { type: 'blockDeclared'; blockerId: string }
  | { type: 'noBlock' }
  | { type: 'flashPassed'; player: PlayerId }
  /** 2VS2: ที่นั่งนี้กดพร้อม/ผ่านแล้ว รอเพื่อนร่วมทีม */
  | { type: 'seatReady'; player: PlayerId; seat: Seat; what: 'main' | 'attack' | 'flash' | 'block' }
  /** attack: ผู้โจมตีที่ไม่ถูกป้องกันทำความเสียหายแก่ไลฟ์ (หน้าเว็บใช้เล่นท่าวิ่งชน · เสียไลฟ์จากเอฟเฟกต์ระหว่างการต่อสู้ไม่มี) */
  | { type: 'lifeLost'; player: PlayerId; amount: number; attack?: true }
  /** bySource = การ์ดที่เป็นเจ้าของเอฟเฟกต์ที่ทำลาย */
  /** cost = คอสต์บนสนามตอนถูกทำลาย (รวมคอสต์ Brave ที่รวมร่าง: Brave แยกออกไปแล้วหลังทำลาย จึงต้องจดไว้ตอนนั้น) */
  | { type: 'destroyed'; cardId: string; bySource?: string; stays?: true; cost?: number }
  /** คอร์บนการ์ดถูกส่งออก (เอฟเฟกต์ถอดคอร์) */
  | { type: 'coresRemoved'; cardId: string; count: number; to: 'reserve' | 'trash' | 'void' }
  /** การ์ดในมือถูกวางแสดงนอกมือ */
  | { type: 'cardShown'; player: PlayerId; cardId: string }
  /** BS28: การ์ดนอกมือกลับขึ้นมือ */
  | { type: 'cardUnshown'; player: PlayerId; cardId: string }
  /** การ์ดบนสนามกลับไปไว้ในเด็ค (บนสุด/ใต้สุด) */
  | { type: 'returnedToDeck'; player: PlayerId; cardId: string; where: 'top' | 'bottom' }
  /** ผู้เล่นกดใช้เอฟเฟกต์ Flash ของการ์ดบนสนาม */
  /** from = การ์ดเจ้าของเอฟเฟกต์ (Brave ที่ให้เอฟเฟกต์ / ไม่ระบุ = cardId) */
  | { type: 'activated'; player: PlayerId; cardId: string; source: number; from?: string }
  | { type: 'battleEnded' }
  | { type: 'gameOver'; winner: PlayerId; reason: EndReason }
  /** source = index บรรทัดเอฟเฟกต์ใน CardDef.effects */
  | { type: 'abilityTriggered'; cardId: string; source: number }
  /** ความสามารถถาวรของการ์ดบนสนามเปลี่ยนผลของเกมตอนนี้ (Shield กันเอฟเฟกต์, ปิดเอฟเฟกต์, ส่งใต้เด็คแทนขึ้นมือ ฯลฯ) ไม่มีผลกับ state */
  | { type: 'staticApplied'; player: PlayerId; cardId: string; source: number }
  /** เอฟเฟกต์เริ่มทำงาน (หลังเลือกลำดับแล้ว) source = null คือ Magic / Burst */
  | { type: 'effectResolving'; player: PlayerId; cardId: string; source: number | null }
  | { type: 'bpBuffed'; cardId: string; amount: number }
  | { type: 'mustBlock'; cardId: string }
  | { type: 'cardsRevealed'; player: PlayerId; cardIds: string[] }
  | { type: 'cardToHand'; player: PlayerId; cardId: string; from: 'deck' | 'trash' | /** BS19: เมจิคที่เพิ่งใช้ */ 'used' }
  /** player = เจ้าของเด็ค */
  | { type: 'milled'; player: PlayerId; cardIds: string[] }
  /** การ์ดในแทรชถูกนำออกจากเกม (ไม่อยู่ในโซนใดอีก) */
  | { type: 'cardsExiled'; player: PlayerId; cardIds: string[] }
  | { type: 'optionChosen'; player: PlayerId; option: string }
  | { type: 'evolved'; cardId: string; count: number; soul: boolean }
  | { type: 'cardRefreshed'; cardId: string }
  | { type: 'discarded'; player: PlayerId; cardId: string }
  /** การ์ดนี้โจมตี/ป้องกันไม่ได้ในเทิร์นนี้ */
  | { type: 'cardLocked'; cardId: string; /** สูญเสียเอฟเฟกต์ (negateChosenThisTurn): only = อย่างเดียว · locked = + โจมตี/ป้องกันไม่ได้ */ negated?: 'only' | 'locked' }
  /** ฝ่ายป้องกันส่งคอร์รีเสิร์ฟลงแทรชเพื่อป้องกัน */
  | { type: 'coresPaidToBlock'; player: PlayerId; count: number }
  | { type: 'burstActivated'; player: PlayerId; cardId: string }
  /** เมจิก/เบิร์สทำเอฟเฟกต์จบแล้ว ลง Trash (ตอนนี้) */
  | { type: 'spellResolved'; player: PlayerId; cardId: string }
  | { type: 'lifeGained'; player: PlayerId; amount: number }
  /** BS15 แบทเทิลแคนเซิล: การต่อสู้จบโดยไม่เทียบ BP */
  | { type: 'battleCancelled' }
  /** เปิดการ์ดเพื่ออัญเชิญ (revealSummon) แต่ไม่มีใบที่ตรงเงื่อนไข (แจ้งผู้เล่นว่าไม่ใช่บั๊ก) */
  | { type: 'noSummonTargets'; player: PlayerId; cardId: string; count: number }
  | { type: 'costPaid'; player: PlayerId; cardId: string; paid: number }
  | { type: 'soulToTrash'; cardId: string }
  | { type: 'consecutiveBlade'; cardId: string }
  | { type: 'blockerChosen'; cardId: string }
  | { type: 'exhausted'; cardId: string }
  /** การ์ดบนสนามกลับขึ้นมือเจ้าของ */
  | { type: 'bounced'; player: PlayerId; cardId: string }
  /** Core ใหม่จากวอยด์ (cardId null = รีเสิร์ฟ) */
  | { type: 'voidCore'; player: PlayerId; cardId: string | null; count: number; trash?: true; /** BS29 แคสซิโอเปียซีล: วางข้างเด็ค */ side?: true }
  | { type: 'soulToReserve'; cardId: string }
  /** นำ Soul Core จากแทรชมาวางบนการ์ดนี้ (โอเทนตะ) */
  | { type: 'soulFromTrash'; cardId: string }
  /** ในเทิร์นนี้ ไลฟ์ไม่ได้รับความเสียหายจากการโจมตีของสปิริตคอสต์ตั้งแต่ minCost (ลิมิเต็ดบาเรีย) */
  | { type: 'lifeShield'; player: PlayerId; minCost: number; maxCost?: number; /** เฉพาะตัวที่ฟื้นสภาพอยู่ (มัสเซิลวอลล์) */ refreshedOnly?: true; /** เฉพาะตัวที่รวมร่าง */ braved?: true; /** เฉพาะคอสต์เหล่านี้ */ costs?: number[]; /** เฉพาะตัวที่มีคอร์ไม่เกิน N */ maxAttackerCores?: number; /** ทุกการโจมตี */ all?: true }
  /** สปิริตนี้ต้องโจมตีมาที่ holder เป็นใบแรกของสเต็ป (อิจิโกะฮิโทฟุริ) */
  | { type: 'forcedAttack'; cardId: string; holderId: string }
  /** สปิริตของ player ตกเป็นเป้า: เปิดให้ใช้ Kagemusha */
  | { type: 'kagemushaChance'; player: PlayerId; targetId: string }
  | { type: 'coresToTrash'; cardId: string; count: number }
  | { type: 'cardsToDeckBottom'; player: PlayerId; cardIds: string[]; /** BS32 คิชูด็อก ฯลฯ: ส่งการ์ดบนสนามและในมือทั้งหมดไปใต้สุดเด็ค (หน้าเว็บขึ้นป้ายอธิบาย) */ mass?: { sourceIds: string[]; handCount: number; fieldCount: number } }
  | { type: 'braved'; cardId: string; hostId: string }
  /** BS35 ก็อด-เซคส์ -รูปแบบจุดจบ-: การ์ดในมือสลับกับสปิริตบนสนาม (fieldId = ตำแหน่งบนสนาม ตอนนี้เป็นการ์ดใบใหม่ · handId = ใบเดิมที่ขึ้นมือ) */
  | { type: 'cardSwapped'; player: PlayerId; fieldId: string; handId: string }
  /** BS30 Advent: การ์ดบนสนาม cardId กลายเป็นการ์ดจากมือ (การ์ดเดิมไปอยู่ใต้ = sourceId) */
  | { type: 'advented'; player: PlayerId; cardId: string; sourceId: string }
  /** BS30: การ์ด Advent ต้นทาง sourceId ของ cardId ถูกทิ้ง */
  | { type: 'adventSourceDiscarded'; player: PlayerId; cardId: string; sourceId: string }
  /** ผู้รวมร่างออกจากสนาม: Brave อยู่ต่อ (stays) หรือลง Trash */
  | { type: 'braveSeparated'; cardId: string; stays: boolean; /** ไม่คงอยู่: ตามร่างต้นไป (ไม่มี = แทรช) */ to?: 'hand' | 'deckTop' | 'deckBottom' }
  | { type: 'catalyze'; cardId: string; burstId: string; /** BSC03 บาเซล (U Trigger): สั่งใช้เบิร์สธรรมดาโดยไม่สนเงื่อนไข ไม่ใช่ Catalyze */ plain?: true }
  /** การ์ดของ player โจมตีไม่ได้ในเทิร์นนี้ */
  | { type: 'attackBanned'; player: PlayerId }
  // ---------------- BS07
  /** เมจิคไทป์เพลงถูกวางบนฟิลด์ (from: ใช้เสร็จ / จากมือ) */
  | { type: 'songPlaced'; player: PlayerId; cardId: string; from: 'used' | 'hand'; /** BS19 เมจิคที่วางบนฟิลด์ (ไม่ใช่เพลง) */ fieldMagic?: true }
  /** เมจิคไทป์เพลงบนฟิลด์ออกไป (to: แทรช / มือ) */
  | { type: 'songRemoved'; player: PlayerId; cardId: string; to: 'trash' | 'hand'; fieldMagic?: true }
  /** สปิริตทำ On Stage (กลับไปใต้เด็ค หรือเสื่อมสภาพแทน) */
  | { type: 'onStage'; player: PlayerId; cardId: string; exhaustedInstead?: true }
  /** My Unit: สปิริตถูกนำมาวางชิดผู้โจมตี */
  | { type: 'myUnit'; attackerId: string; cardIds: string[] }
  /** เอฟเฟกต์ของการ์ดเมจิคถูกทำให้ไร้ผล */
  | { type: 'magicNegated'; cardId: string; bySource: string }
  /** ในเทิร์นนี้การ์ดบนสนามของผู้เล่นนี้ทั้งหมดสูญเสียเอฟเฟกต์ (ดาบชีพอัสนี มิคาซึกิ) */
  | { type: 'effectsLostAll'; player: PlayerId; bySource: string }
  /** สเต็ปเพิ่มจากเอฟเฟกต์ (รีเฟรช/แอทแท็คสเต็ปอีกครั้ง) */
  | { type: 'extraStep'; player: PlayerId; step: 'refresh' | 'attack' | 'draw'; cardId: string }
  /** เอฟเฟกต์ของคู่แข่งบนการ์ดนี้ถูกล้าง */
  | { type: 'cleansed'; cardId: string }
  // ---------------- BS08
  /** Showdown: เทียบ BP ของการ์ดนี้กับเป้าของคู่แข่ง */
  | { type: 'showdown'; cardId: string; targetId: string; bp: number; targetBp: number }
  /** Soul Drive: โซลคอร์บนการ์ดนี้ออกจากเกม */
  | { type: 'soulDrive'; cardId: string }
  /** กติกา 16 Seal: โซลคอร์ของ player ไปอยู่ที่ไลฟ์ (cardId = การ์ดที่ใช้ Seal) */
  | { type: 'sealed'; player: PlayerId; cardId: string }
  /** กติกา 16 ข้อ 3: ผู้เล่นเลือกเอาโซลคอร์ออกจากไลฟ์แทนคอร์ปกติ (ปลด Seal) */
  | { type: 'unsealed'; player: PlayerId }
  /** BS14 U Trigger: เปิดการ์ด revealedId (คอสต์ cost) จากเด็คคู่แข่งไปแทรช · hit = คอสต์ต่ำกว่าอัลติเมท */
  | { type: 'uTrigger'; cardId: string; revealedId: string; cost: number; hit: boolean }
  /** Critical Hit / Double Hit ของ U Trigger ทำงาน (หน้าเว็บแสดงป้ายในฉาก U Trigger) */
  | { type: 'uTriggerBonus'; cardId: string; bonus: 'critical' | 'double' }
  /** BS14: ได้เล่นเทิร์นของตัวเองอีก 1 เทิร์น */
  | { type: 'extraTurn'; player: PlayerId; cardId: string };

export type ActionResult =
  | { ok: true; state: GameState; events: GameEvent[] }
  | { ok: false; error: { code: string; message: string } };

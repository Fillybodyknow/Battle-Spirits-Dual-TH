/**
 * ภาษาสคริปต์เอฟเฟกต์การ์ด (ขั้นที่ 3)
 *
 * ข้อความเอฟเฟกต์ดิบอยู่ใน CardDef.effects ส่วนสคริปต์ที่ engine ประมวลผลได้อยู่ใน CardDef.abilities
 * แต่ละ ability อ้างกลับไปที่ข้อความด้วย `source` (index ใน effects)
 * ข้อความที่ยังไม่มีสคริปต์ = ยังไม่ทำงานใน engine
 */
import type { CardType, Color, SymbolColor } from './schema';

/** เงื่อนไข "ถ้า..." */
export type Condition =
  /** มี Soul Core วางอยู่บนการ์ดที่เป็นเจ้าของเอฟเฟกต์ */
  | { soulOnSelf: true }
  /** ใช้ Soul Core ร่วมจ่ายคอสต์ของการ์ดนี้ (Magic) */
  | { paidWithSoul: true }
  /** ไลฟ์ของเจ้าของเอฟเฟกต์ไม่เกิน N */
  | { lifeAtMost: number }
  /** SD36: ไลฟ์เราตั้งแต่ N */
  | { lifeAtLeast: number }
  /** SD33 Run The Distance: ผู้โจมตีของการต่อสู้นี้ยังอยู่บนสนาม */
  | { attackerOnField: true }
  /** SD36: เลเวลของการ์ดนี้ตั้งแต่ N */
  | { selfLevelAtLeast: number }
  /** มี Soul Core อยู่ในรีเสิร์ฟของเจ้าของเอฟเฟกต์ */
  | { soulInReserve: true }
  /** มี Soul Core ในที่ที่ใช้จ่ายคอสต์ได้: รีเสิร์ฟ / การ์ดใบใดก็ได้ของเราบนสนาม (รวมเน็กซัส) / การ์ดที่รอออกจากสนาม ("จ่ายคอสต์ N ด้วย (โซลคอร์)" บุเกชะ-ดราก้อน) */
  | { soulPayable: true }
  /** มี Soul Core อยู่ในแทรชของเจ้าของเอฟเฟกต์ */
  | { soulInTrash: true }
  /** (trigger summon) การ์ดนี้ถูกอัญเชิญจากเด็ค */
  | { summonedFromDeck: true }
  /** BSC06 คุรุมะฮ็อปเปอร์: สปิริต 2 ตัวที่ได้คอร์จาก voidCore (to ally) ของเอฟเฟกต์นี้รวมร่างกับเบรฟใบเดียวกัน */
  | { placedShareBrave: true }
  /** P15 กวางควันม่วง: เฉพาะ trigger อัญเชิญ = ถูกอัญเชิญจากแทรช (ตรวจใน holds แบบ summonedFromDeck) */
  | { summonedFromTrash: true }
  /** BS27 ห้าปราชญ์จักรพรรดิมังกร (本来のコストを支払って召喚したとき): trigger อัญเชิญ = จ่ายคอสต์เดิมของการ์ด (ลดคอสต์ได้ · ไม่ใช่ summonAsCost / ไม่จ่ายคอสต์ · Q5864/Q5870) */
  | { paidOriginalCost: true }
  /** มีการ์ดบนมือเราที่ตรงตัวกรอง */
  | { handHas: CardFilter; /** BSC01: ตั้งแต่ N ใบ (ไม่ระบุ = 1) */ count?: number }
  /** เอฟเฟกต์ (Burst) นี้ถูกสั่งใช้โดย [Catalyze] */
  | { catalyzed: true }
  /** BS29: เบิร์สนี้ถูกสั่งใช้จากในมือ (U Hand / Soul Drive ของอิล-อิมาโจ) */
  | { burstFromHand: true }
  /** การ์ดเจ้าของเอฟเฟกต์มี Core อย่างน้อย N ดวง */
  | { selfCoresAtLeast: number }
  /** มีการ์ดบนมือเจ้าของเอฟเฟกต์อย่างน้อย N ใบ */
  | { handAtLeast: number }
  /** BS28: มีการ์ดนอกมือของเราที่ตรงตัวกรอง */
  | { outsideHas: CardFilter }
  /** SD35: คอร์ในรีเสิร์ฟของเราตั้งแต่ N เม็ด */
  | { reserveAtLeast: number; /** นับเฉพาะคอร์ปกติ (ไม่นับโซลคอร์) */ normalOnly?: true }
  /** BS30 อีกแลนซ์: คอร์ในรีเสิร์ฟ + แทรชของเรารวมกันตั้งแต่ N เม็ด */
  | { reserveTrashCoresAtLeast: number }
  /** BS30 เชียร์ริ่งซัพพอร์ต: เอฟเฟกต์นี้ฟื้นสภาพสปิริตของเราได้ตั้งแต่ N ตัว (item.refreshedByThis) */
  | { refreshedByThisAtLeast: number }
  /** BS27 อุโรโวเรียส: รีเสิร์ฟของคู่แข่งมีคอร์ตั้งแต่ N เม็ด */
  | { opponentReserveAtLeast: number }
  /** [Catalyze] ใช้ได้: การ์ดนี้มี Soul Core วางอยู่ และ Burst ที่เซ็ทอยู่ของเราเป็น Soul Burst สีนี้ */
  | { catalyzable: Color | 'any' }
  /** มีสปิริตเราที่ชื่อมีคำใดคำหนึ่งนี้ และมี Soul Core วางอยู่ */
  | { allySoulNamed: string[] }
  /** อยู่ใน Attack Step (เทิร์นใครก็ได้) */
  | { attackStep: true }
  /** BS26: อยู่ในเมนสเต็ป (เทิร์นใครก็ได้) */
  | { mainStep: true }
  /** "แอทแท็คสเต็ปของเรา" */
  | { ownAttackStep: true }
  /** ทุกเงื่อนไขเป็นจริง */
  | { all: Condition[] }
  /** การ์ดนี้กำลังต่อสู้กับการ์ดประเภทนี้ของคู่แข่ง (ผู้ป้องกันของเรา / ผู้โจมตีที่เราป้องกัน) */
  | { battlingOpponentType: CardType }
  /** มี Soul Core วางอยู่บนสปิริตเรา (ตัวใดก็ได้) */
  | { anyAllySoul: true }
  /** สปิริตนี้รวมร่างกับ Brave อยู่ */
  | { selfBraved: true }
  /** BS24 ราสตาบาน: เบรฟนี้รวมร่างอยู่กับอัลติเมท */
  | { braveOnUltimate: true }
  /** BS24 ริเจลเอดจ์: เบรฟนี้รวมร่างอยู่กับการ์ดใดก็ได้ (อัญเชิญโดยรวมร่างโดยตรง) */
  | { braveOnHost: true }
  /** เด็คเรามีอย่างน้อย N ใบ */
  | { deckAtLeast: number }
  /** BS23 มหาวิหารเซนต์มิคาฟาร์: การ์ดต้นเหตุ (ที่ถูกทำลาย) ลงแทรชเราจริง ไม่ได้คงอยู่บนสนาม/กลับขึ้นมือ (Q22554 · ตรวจใน holds ของ effects.ts ใช้ซ้อนใน all/not ไม่ได้) */
  | { subjectInOwnTrash: true }
  /** SD16 โคลวิส: เด็คของคู่แข่งเหลืออย่างน้อย N ใบ ("เพื่อทิ้งเด็คคู่แข่ง" ต้องทิ้งได้อย่างน้อย 1 ใบ · Q16654) */
  | { opponentDeckAtLeast: number }
  /** การ์ดของเราบนสนามที่ตรงตัวกรองมีอย่างน้อย 1 ใบ (ไม่ระบุ types = สปิริต/อัลติเมท) */
  | { allyHas: CardFilter }
  /** การ์ดในแทรชเราที่ตรงตัวกรองมีอย่างน้อย 1 ใบ */
  | { trashHas: CardFilter }
  /** สปิริตนี้เป็นผู้โจมตีในการต่อสู้ตอนนี้ */
  | { selfAttacking: true }
  /** BS21 ครอส-บองโก: การ์ดนี้ (ผู้รวมร่าง) มีเจ็มสีนี้ (ของตัวเอง + ที่ได้รับเพิ่ม + เบรฟที่รวมร่าง) */
  | { selfHasSymbol: Color }
  /** สปิริตนี้อยู่ในรูปแบบเสื่อมสภาพ */
  | { selfExhausted: true }
  /** BS27: การ์ดนี้ยังอยู่บนสนาม (เช่น "เมื่อจบการต่อสู้ สามารถนำสปิริตนี้กลับขึ้นมือ" = ถูกทำลายไปแล้วทำไม่ได้) */
  | { selfOnField: true }
  /** เทิร์นของคู่แข่ง */
  | { oppTurn: true }
  /** เทิร์นนี้ไลฟ์ของเราไม่ได้รับความเสียหายเลย */
  | { noLifeDamageThisTurn: true }
  /** สปิริตนี้ต่อสู้อยู่ (โจมตีหรือป้องกัน) */
  | { selfInBattle: true }
  /** BS28 บลิซซา-ไลก้า: การ์ดนี้เป็นผู้โจมตีในการต่อสู้นี้ และ U Trigger ของมันฮิตแล้ว */
  | { battleUTriggerHit: true }
  /** การต่อสู้นี้ใช้ตีระบุแล้ว */
  | { directAttack: true }
  /** ผู้โจมตีของการต่อสู้ตอนนี้เป็นสปิริตของเราเผ่านี้ */
  | { attackerFamily: string }
  /** คู่แข่งมีเบิร์สเซ็ทอยู่ */
  | { opponentHasBurst: true; /** "สามารถทิ้งเบิร์สคู่แข่ง เพื่อ…": เบิร์สนั้นต้องถูกทิ้งได้ด้วย (ทันโปโปะ: แอทแท็คสเต็ปเบิร์สถูกทิ้งไม่ได้ = เงื่อนไขไม่ครบ) */ discardable?: true }
  /**
   * สปิริตต้นเหตุ (subject) อยู่บนสนามในรูปแบบเสื่อมสภาพ และยังไม่ได้ใช้ความสามารถชื่อนี้ในเทิร์นนี้
   * ("เทิร์นละ 1 ครั้ง" ที่นับแยกต่อสปิริตที่ได้รับความสามารถ: ใช้คู่กับ step markSubjectOnce)
   */
  | { subjectCanRefreshOnce: string }
  /** สปิริต/อัลติเมทของเราบนสนามอย่างน้อย N ตัว */
  | { alliesAtLeast: number }
  /**
   * การ์ดของคู่แข่งบนสนามที่ตรงตัวกรองมีอย่างน้อย count ตัว (ไม่ระบุ = 1)
   * ไม่ระบุ types = นับเฉพาะสปิริต/อัลติเมท, withCores = ต้องมีคอร์วางอยู่
   */
  | { opponentHas: CardFilter; count?: number; withCores?: true }
  // ---------------- BS06
  /** คู่แข่งมีการ์ดในมืออย่างน้อย N ใบ */
  | { opponentHandAtLeast: number }
  /** สีของสปิริต/อัลติเมท/เน็กซัส (รวมเบรฟที่รวมร่าง) บนสนามของคู่แข่งรวมกันอย่างน้อย N สี */
  | { opponentColorsAtLeast: number }
  /** มีการ์ดของเราบนสนามที่ไม่ใช่การ์ดนี้ ตรงตัวกรอง (ไม่ระบุ types = สปิริต/อัลติเมท) */
  | { otherAllyHas: CardFilter }
  /** สปิริตนี้รวมร่างกับเบรฟอย่างน้อย N ใบ */
  | { selfBravesAtLeast: number }
  /** สปิริตนี้เป็นการโจมตีใบแรกสุดของเทิร์นเรา */
  | { firstAttackOfTurn: true }
  /** BS19 เซลด์นาร์ก: เอฟเฟกต์นี้สั่งทิ้งเด็คคู่แข่งแล้วทิ้งไม่ได้เลยเพราะเอฟเฟกต์ของคู่แข่ง (ตรวจจากเอฟเฟกต์ในคิว: ใช้ใน when ระดับ step เท่านั้น ห้ามซ้อนใน not) */
  | { millBlockedByOpp: true }
  /** สปิริต/อัลติเมทของเราที่ตรงตัวกรองกำลังต่อสู้อยู่ */
  | { allyInBattle: CardFilter }
  // ---------------- BS07
  /** มีการ์ดเมจิคไทป์ [เพลง] วางบนฟิลด์เราอย่างน้อย N ใบ */
  | { songsAtLeast: number }
  /** (trigger summon) การ์ดนี้ถูกอัญเชิญโดย On Stage */
  | { summonedByOnStage: true }
  /** BSC05: อัญเชิญโดย Friend (summonedByFriend) */
  | { summonedByFriend: true }
  /** BSC29: การ์ดนี้ถูกอัญเชิญจากนอกมือ (手元から召喚したとき) */
  | { summonedFromOutside: true }
  /** BSC05 เซ็กเซีย X (Diva's Rush): สปิริตของเราที่ชื่อทีมต่างกันตั้งแต่ N ตัว */
  | { alliesDistinctTeamsAtLeast: number }
  /** LM16 เรย์-โอบะ: สปิริตของเราที่ตรงตัวกรอง ชื่อการ์ดต่างกันตั้งแต่ N ตัว */
  | { alliesDistinctNamesAtLeast: { filter: CardFilter; count: number } }
  /** (trigger summon) การ์ดนี้ถูกอัญเชิญโดยเอฟเฟกต์ของการ์ดที่ตรงตัวกรอง */
  | { summonedBy: CardFilter }
  /** BS17 จูเนียส: trigger อัญเชิญนี้เกิดจากการอัญเชิญโดย Summon Bolt */
  | { summonedBySummonBolt: true }
  /** BS17 ธงโจรสลัดมังกรสามหัว: การ์ดนี้ถูกทำลายจากการเทียบ BP ในการต่อสู้นี้ และมีการ์ด summonBoltOnBattleLoss ของเราที่มีผล */
  | { summonBoltAfterBattleLoss: true }
  /** Summon Bolt: มีการ์ดที่อัญเชิญได้ = ในมือ หรือในแทรชเมื่อ BS27 บาร์บารอส ใช้ได้ (ตรวจในคิวเท่านั้น) */
  | { summonBoltCandidate: CardFilter }
  /** สปิริตนี้ถูกนำไปวางชิดด้านข้างโดย My Unit ในการต่อสู้นี้ */
  | { inUnit: true }
  /** BSC04 ชุดซานต้า: การ์ดนี้ (ผู้รวมร่างสำหรับความสามารถที่เบรฟให้) มีเผ่านี้ที่พิมพ์บนการ์ด */
  | { selfFamily: string }
  /** สปิริต/อัลติเมทของเราที่ตรงตัวกรองอย่างน้อย count ตัว */
  /** P14 ซีคฟรีด 30: คอสต์รวมของสปิริต/อัลติเมทของเราบนสนามตั้งแต่ N */
  | { alliesCostAtLeast: number }
  | { alliesMatchAtLeast: { filter: CardFilter; count: number; /** BSC02: นับเฉพาะชื่อการ์ดที่ต่างกัน */ distinctNames?: true } }
  /** การ์ดนี้ยังไม่ได้ใช้ "เทิร์นละ 1 ครั้ง" ชื่อนี้ (ใช้คู่กับ step markOnce: นับเฉพาะครั้งที่ทำจริง) */
  | { onceFree: string }
  /** สปิริตนี้ (เบรฟ granted = ผู้รวมร่าง) ตรงตัวกรอง */
  | { selfIs: CardFilter }
  // ---------------- BS08
  /** การ์ดนี้ถูกอัญเชิญโดย Kagemusha แล้วตกเป็นเป้า (ในเทิร์นนี้) */
  | { kageTargeted: true }
  // ---------------- BS09
  /** ในแทรชเรามีการ์ดอย่างน้อย N ใบ */
  | { trashAtLeast: number }
  /** ดรอว์สเต็ปนี้ถูก "แทนการจั่ว" ไปแล้ว (จั่วเพิ่ม/แทนการจั่วซ้ำ = ไม่มีผล) */
  | { drawStepReplaced: true }
  /** เจ็มของการ์ดบนสนามเรารวมกันมีอย่างน้อย N สี (นับเม็ดละ 1 สี: เม็ดหลายสีเลือกนับเป็นสีที่ยังไม่มี) */
  | { ownGemColorsAtLeast: number }
  /** X13 มานากะ: สปิริตของเรามีสีรวมกันตั้งแต่ N สี (ตัวเดียวสองสีก็นับ Q18930) */
  | { allyColorsAtLeast: number }
  /** PB13 กราวนด์-ออฟ-โรโร: มีสปิริตของเราครบ 6 สี สีละ 1 ตัว (ตัวหนึ่งนับได้สีเดียว: สปิริต 6 สีตัวเดียวไม่ครบ Q24451) */
  | { ownSpiritOfEachColor: true }
  /** PB13 กราวนด์-ออฟ-โรโร: ในเกมนี้ยังไม่มีใครใช้เอฟเฟกต์เริ่มเกมใหม่ */
  | { gameNotRestarted: true }
  /** เงื่อนไขใดเงื่อนไขหนึ่งเป็นจริง */
  | { any: Condition[] }
  // ---------------- BS10
  /** มีเจ็มสีนี้บนฟิลด์เรา */
  | { ownGemColor: Color }
  /** การ์ดต้นเหตุ (subject) ของเอฟเฟกต์นี้ตรงตัวกรอง (ตรวจตอนประมวลผล) */
  | { subjectIs: CardFilter }
  /** BS26 ชิลด์แทงก์: ผู้โจมตีของการต่อสู้นี้ตรงตัวกรอง */
  | { battleAttacker: CardFilter }
  /** P14 เฟิสต์สตาร์ดราก้อน: ในการต่อสู้นี้มีผู้ป้องกันที่ตรงตัวกรอง */
  | { battleBlocker: CardFilter }
  /** กติกา 16: ระหว่าง Seal = โซลคอร์ของเราอยู่ในไลฟ์ของเรา */
  | { sealed: true }
  /** PR01 เน็กซัสฤดูกาล: วันที่ของเกม (config.date = MMDD ตอนเริ่มเกม) อยู่ในช่วง [เริ่ม, จบ] · คร่อมปีได้ (1201–229) */
  | { dateBetween: [number, number] }
  /** SD33 Run The Distance: การต่อสู้นี้ถูกป้องกันโดยตัวที่ผู้โจมตีเลือกระบุ (chooseBlockers) */
  | { blockedByDesignated: true }
  /** BS26 โปรคิวัน: การต่อสู้ตอนนี้มีอัลติเมทของคู่แข่งร่วมต่อสู้ */
  | { battleOpponentUltimate: true }
  /** BS27 บาลิสต้าทะลวงฟ้า: การ์ดของคู่แข่งที่ถูกทำลายจากการเทียบ BP ในการต่อสู้นี้มีอย่างน้อย 1 ใบ และทุกใบตรงตัวกรอง */
  | { battleDestroyedOnly: CardFilter }
  /** BS26 เคทอส: ผู้ป้องกันของการต่อสู้นี้ตรงตัวกรอง */
  | { battleBlockedBy: CardFilter }
  /** BS26 จิเก็น / ไลโอดราส: เอฟเฟกต์นี้ทำลายการ์ดที่ตรงตัวกรองแล้ว */
  | { destroyedByThisMatch: CardFilter }
  /** BS20 บัลท์อันเดอร์ส: การ์ดที่เอฟเฟกต์นี้ทิ้งจากมือคู่แข่ง (opponentRandomDiscard) มีใบที่ตรงตัวกรอง (ใช้ใน when ระดับ step เท่านั้น) */
  | { discardedByThisMatch: CardFilter }
  /** BS27 ฟีนิกซ์โกเล็ม: เอฟเฟกต์นี้ทำลายสปิริตรวมร่างของคู่แข่งได้ */
  | { destroyedBravedByThis: true }
  /** BS27 เบรฟลิบรา: การ์ดที่เอฟเฟกต์นี้ทิ้งจากเด็ค (mill) มีใบที่ตรงตัวกรอง */
  | { milledByThisMatch: CardFilter }
  /** BS27 ภูเขาสัตว์ร้าย: "เทิร์นละ N ครั้ง" นับแยกตาม subject (การ์ดที่ได้รับความสามารถ) */
  | { subjectUsedFewerThan: { key: string; max: number } }
  /** BS26 นอร์แลนดี (trigger lifeLost): ไลฟ์ลดลงครั้งนี้ตั้งแต่ N เม็ด */
  | { lifeLostAtLeast: number }
  /** BS26 ลิงซ์โมเกอร์ (trigger ถูกทำลาย): ผู้ทำลายตรงตัวกรอง */
  | { destroyedBy: CardFilter }
  /** BS26 คอร์เดรน: เอฟเฟกต์นี้ทำให้การ์ดที่ตรงตัวกรองสูญสลาย */
  | { depletedByThis: CardFilter; /** BS29 อินเฟกชันชูต: อย่างน้อย N ตัว (ไม่ระบุ = 1) */ atLeast?: number }
  /** BS26 แอมเบอร์ เลออน: เบรฟที่รวมร่างกับสปิริตของเราอยู่ตรงตัวกรองตั้งแต่ 1 ใบ */
  | { ownBraveHas: CardFilter }
  /** BS35 ดีเอส-เรย์ส: เบรฟที่รวมร่างกับการ์ดนี้ตรงตัวกรองตั้งแต่ 1 ใบ */
  | { selfBraveHas: CardFilter }
  /** BS30 อาร์โก-โกเลม: การ์ดของเราที่ตรงตัวกรอง มีชื่อต่างกันตั้งแต่ n ชนิด */
  | { distinctAlliesAtLeast: { filter: CardFilter; n: number } }
  /** BS27 ดรีมแบริเออร์: อิมาจินเบรฟของเรา 1 ใบรวมร่างกับสปิริตของเรา 2 ตัว (ทั้งสองฝั่ง) */
  | { imagineBoth: true }
  /** BS29 Double Drive: อิมาจินเบรฟนี้ (การ์ดต้นเหตุ / อิมาจินที่รวมร่างกับการ์ดนี้) รวมร่างทั้งขวาและซ้ายกับสปิริตเผ่านี้ */
  | { doubleDrive: string | string[] }
  /** BS29 อินเฟอร์นัลวินด์: (โซลคอร์) ของเราถูกนำออกจากเกมแล้ว (ไม่มีโซลคอร์ของเราที่ไหนเลย) */
  | { ownSoulGone: true }
  /** BS30: การ์ดนี้มีการ์ด Advent ต้นทาง (煌臨元) อยู่ใต้ */
  | { selfAdvented: true }
  /** ในแทรชเรามีคอร์ที่ไม่ใช่โซลคอร์อย่างน้อย N เม็ด */
  | { trashCoreAtLeast: number }
  /** (trigger lifeLost) ไลฟ์ลดลงเพราะเอฟเฟกต์ของคู่แข่ง (ไม่ใช่การโจมตี) */
  | { lifeLostByOpponentEffect: true }
  // ---------------- BS11
  /** เจ็มทั้งหมดบนฟิลด์เราเป็นสีนี้เท่านั้น (มีอย่างน้อย 1 เม็ด) */
  | { onlyGemColor: Color }
  // ---------------- BS12
  /** เรามีเบิร์สเซ็ทอยู่ */
  | { ownBurstSet: true }
  /** BS30 โกมาดาระ: คู่แข่งมีเบิร์สเซ็ทอยู่ */
  | { oppBurstSet: true }
  /** BS22 บูล-อาร์มส์: การ์ดนี้กำลังต่อสู้กับการ์ดของคู่แข่งที่ตรงตัวกรอง */
  /** การ์ดนี้ (หรือผู้รวมร่างของเบรฟนี้) กำลังโจมตี / ป้องกันอยู่ในการต่อสู้นี้ (ใช้คู่กับ battleOpponentHas ทำ "เมื่อป้องกัน/ถูกป้องกัน BP+" ที่หายเมื่อเงื่อนไขหาย · Q4387 / Q4568 / Q21824) */
  | { battleRole: 'attacker' | 'blocker' }
  | { battleOpponentHas: CardFilter }
  /** BS23 โบน-ไททาน็อกซ์: การ์ดนี้มีการ์ดวางอยู่ใต้ตั้งแต่ N ใบ */
  | { selfUnderAtLeast: number }
  /** BS23 แคร็บแมน-AT: การป้องกันครั้งนี้เป็นครั้งแรกของเทิร์น (ของผู้เล่นคนนี้) */
  | { firstBlockOfTurn: true }
  /** กันดาละ-ไฮดรา (assaultTrashNexus) มีผลอยู่: Assault นำเน็กซัสในแทรชกลับขึ้นมือแทนการเสื่อมสภาพเน็กซัสได้ */
  | { assaultAlt: true }
  /** การ์ดนี้ใช้ "เทิร์นละไม่เกิน max ครั้ง" ชื่อนี้ไปน้อยกว่า max ครั้ง (นับจาก step markOnce) */
  | { usedFewerThan: { key: string; max: number } }
  // ---------------- BS14
  /** ระหว่างการต่อสู้ครั้งแรกในเทิร์นนี้ */
  | { firstBattleOfTurn: true }
  /** การ์ดที่เอฟเฟกต์นี้เพิ่งเลือก (revealPickRestTrash ฯลฯ) ตรงตัวกรอง (ตรวจใน holds ของ effects.ts ใช้ซ้อนใน all/not ไม่ได้) */
  | { chosenIs: CardFilter }
  /** BS16 Critical Hit: การ์ดที่ U Trigger ของเอฟเฟกต์นี้เพิ่งวางที่แทรชตรงตัวกรอง (ตรวจใน holds ของ effects.ts ใช้ซ้อนใน all/not ไม่ได้) */
  | { uTriggerCard: CardFilter }
  /** BSC03 Double Hit: Double U Trigger ของเอฟเฟกต์นี้ฮิตตั้งแต่ N ครั้ง */
  | { uTriggerHitsAtLeast: number }
  /** ยังไม่เคยใช้ "เกมละ 1 ครั้ง" ชื่อนี้ (ของผู้เล่นเจ้าของการ์ด) */
  | { oncePerGameFree: string }
  // ---------------- BS13
  /**
   * Rush (กติกา 14 Rush): มีเจ็มสี color บนฟิลด์เราอย่างน้อย count เม็ด
   * (เบรฟที่ให้ "Rush ไม่สนเงื่อนไข" กับผู้รวมร่าง = rushIgnore ทำให้เป็นจริงเสมอ)
   */
  | { rush: { color: Color | /** BS24 เฟลมซอว์: เจ็มอัลติเมท */ 'ultimate'; count: number } }
  /** BS24 แกครักซ์: U Trigger ของการ์ดนี้ยังไม่ทำงานในการต่อสู้นี้ */
  | { uTriggerPending: true }
  /** "เมนสเต็ปของเรา" */
  | { ownMainStep: true }
  /** กลับเงื่อนไข */
  | { not: Condition }
  // ---------------- BS13 หกเทพพิสุทธิ์
  /** การ์ดในแทรชเราที่ตรงตัวกรองอย่างน้อย count ใบ */
  | { trashMatchAtLeast: { filter: CardFilter; count: number } }
  /** ในแทรชคู่แข่งมีการ์ดอย่างน้อย N ใบ */
  | { opponentTrashAtLeast: number }
  /** คอร์บนฟิลด์/รีเสิร์ฟ/แทรชของเรารวมกันอย่างน้อย N เม็ด (รวมโซลคอร์) */
  | { totalCoresAtLeast: number }
  /** เจ็มสี color บนฟิลด์เราอย่างน้อย count เม็ด (เหมือน rush แต่ไม่ใช่ Rush) */
  | { ownGemsAtLeast: { color: Color; count: number } };

/** "ต่อจำนวน ... N ตัว/ใบ": ตัวคูณของ step (ได้ 0 = ไม่ทำ) */
export interface CountPer {
  /** BS35 กิเลนควันม่วง: จำนวนการ์ดในแทรชเราที่ตรงตัวกรอง */
  trashCards?: CardFilter;
  /** BSC04 แคธี่-เรม: จำนวนเจ็มสีนี้บนฟิลด์เรา */
  ownSymbols?: Color;
  /** BS23 ซาจิตโต้-อพอลโลดราก้อน: จำนวนเบรฟที่รวมร่างอยู่กับการ์ดนี้ */
  selfBraves?: true;
  /** BS27 จูเดคก้า: จำนวนการ์ดที่อยู่ใต้การ์ดต้นเหตุ (ตอนออกจากสนาม: trigger oppSelfDepleted) */
  underCount?: true;
  /** BS25 เบเลียลด์: 1 ถ้าการ์ดต้นเหตุมีการ์ดอยู่ใต้ (ตอนออกจากสนาม) · ไม่มี = 0 (ไม่คูณตามจำนวนใบ) */
  underAny?: true;
  /** BS27 เนเมซิส: จำนวนการ์ดที่อยู่ใต้สปิริต/อัลติเมทของคู่แข่งทั้งหมด */
  opponentUnder?: true;
  /** สปิริต/อัลติเมทของเราที่ตรงตัวกรอง */
  allies?: CardFilter;
  /** BS09: นับ allies ของผู้เล่นทุกคน (ไม่ใช่เฉพาะของเรา) */
  anySide?: true;
  /** allies: นับการ์ดนี้เองด้วยแม้ออกจากสนามแล้ว ("เมื่อสปิริตนี้ถูกทำลาย: ต่อสปิริต…ของเรา" = นับตอนยังอยู่บนสนาม: พิสเคกาเลออน) */
  withSelf?: true;
  /** allies: นับการ์ดต้นเหตุ (subject) ที่ออกจากสนามไปแล้วด้วย (BS24 ฟลิก: ตัวที่ถูกทำลาย) */
  withSubject?: true;
  /** BS10: สปิริต/อัลติเมทของคู่แข่งที่ตรงตัวกรอง */
  opponents?: CardFilter;
  /** BS10: เลเวลของการ์ดนี้ */
  selfLevel?: true;
  /** BS10 บิรันบะ: จำนวนคอร์ที่คู่แข่งได้จากวอยด์ (trigger oppVoidGain) */
  voidGained?: true;
  /** การ์ดเมจิคไทป์ [เพลง] บนฟิลด์เรา */
  songs?: true;
  /** เบรฟที่รวมร่างกับสปิริตต้นเหตุ (subject) */
  subjectBraves?: true;
  /** จำนวนชื่อทีมที่แตกต่างกันของสปิริตเรา */
  distinctTeams?: true;
  /** จำนวนการ์ดของคู่แข่งที่เอฟเฟกต์นี้ทำลาย */
  destroyedByThis?: true;
  /** BS22 เจเนอเรตไฟร์: นับเฉพาะตัวที่ถูกทำลายแล้วลงแทรชจริง (ตัวที่กำลังจะกลับขึ้นมือ/คงอยู่ด้วยเอฟเฟกต์เมื่อถูกทำลายของตัวเองไม่นับ · Q25205) */
  destroyedToTrashByThis?: true;
  /** SD14 แอนต์แมน: จำนวนคอร์ในรีเสิร์ฟเรา */
  reserveCores?: true;
  /** BS39 เอแคลร์-ชิฟฟอน "ต่อสปิริตที่ถูกทำลาย": เฉพาะสปิริต (ไม่นับอัลติเมท) ของคู่แข่งที่เอฟเฟกต์นี้ทำลาย */
  destroyedSpiritsByThis?: true;
  /** BS28 ริโวล-เรด: สปิริตของเราที่ตรงตัวกรอง นับเฉพาะชื่อการ์ดที่ต่างกัน */
  alliesDistinctNames?: CardFilter;
  /** PX15 ลีออน-ฮาวล์: การ์ดที่เอฟเฟกต์นี้ทำลาย ทั้งสองฝ่าย */
  destroyedByThisAll?: true;
  /** BS09: จำนวนเจ็มรวมของการ์ดคู่แข่งที่เอฟเฟกต์นี้ทำลาย */
  destroyedSymbolsByThis?: true;
  /** BS11: จำนวนการ์ดที่มือคู่แข่งเพิ่มขึ้น (trigger oppHandIncreased) */
  handIncrease?: true;
  /** SD28 เอ็กซอสต์เอนด์: จำนวนการ์ดในมือคู่แข่ง (ใช้คู่กับ div) */
  opponentHand?: true;
  /** BS11: จำนวนสีเจ็มบนฟิลด์เรา (true = ทุกการ์ด / ตัวกรอง = เฉพาะสปิริตที่ตรง) */
  gemColors?: true | CardFilter;
  /** BS11: จำนวนการ์ดของคู่แข่งที่เอฟเฟกต์นี้นำกลับขึ้นมือ/เด็ค */
  bouncedByThis?: true;
  /** BS12 มิสึรุกิ: สปิริต/อัลติเมทของคู่แข่งที่ถูกทำลาย/สูญสลายโดยเอฟเฟกต์ของเบิร์สที่ Catalyze สั่งใช้ (catalyze.countKills · ใช้ใน then) */
  burstKills?: true;
  /** BS12 โดจิ ห้ามงคล: การ์ดที่ mill ล่าสุดของเอฟเฟกต์นี้ทิ้งไป ที่ตรงตัวกรอง */
  milledByThis?: CardFilter;
  /** BS29 โฮเกล: จำนวนการ์ดที่เอฟเฟกต์นี้อัญเชิญ (multiSummon) */
  summonedByThis?: true;
  /** BS27 สเนคิริน: จำนวนการ์ดที่ discardUpTo ของเอฟเฟกต์นี้ทิ้งไป */
  discardedByThis?: true;
  /** BSC06 ดาร์คส์: คอสต์รวมของการ์ดที่ step discard ของเอฟเฟกต์นี้ทิ้ง */
  discardedCostByThis?: true;
  /** BSC03 Double U Trigger: จำนวนครั้งที่ฮิต */
  uTriggerHits?: true;
  /** BS29 ไดนาเอียล: จำนวนคอร์ที่เอฟเฟกต์นี้นำออกจากการ์ด (coresOff) */
  coresRemovedByThis?: true;
  /** BS29 มาร์เทอร์สฮาร์ต: Lv รวมของการ์ดที่เอฟเฟกต์นี้ทำลาย (Lv ตอนถูกทำลาย) */
  destroyedLevelByThis?: true;
  /** BS14 U Trigger: คอสต์ของการ์ดที่ถูกวางที่แทรช (ต่อคอสต์ 1) */
  uTriggerCost?: true;
  /** BS26 เบอร์แมน: ผลรวม BP ของการ์ดของเราที่ตรงตัวกรอง */
  bpSum?: CardFilter;
  /** BS26 เบรฟพิสเกส: จำนวนการ์ดที่ตรงตัวกรองที่เอฟเฟกต์นี้ทำให้สูญสลาย */
  depletedByThis?: CardFilter;
  /** BS26 ควีนไนท์แมร์: จำนวนการ์ดที่ returnAllFromTrash ของเอฟเฟกต์นี้นำขึ้นมือ */
  returnedByThis?: true;
  /** BS30 เอ็กซ์ซี้ด ฟอร์มูล่า: จำนวนสปิริต/อัลติเมทของคู่แข่งที่ฝ่ายโจมตีทำลายในการต่อสู้นี้ ("โดยเรา" = เอฟเฟกต์ใดก็ได้ + เทียบ BP) */
  battleKills?: true;
  /** BS29 คาเครน: จำนวนการ์ดที่เอฟเฟกต์นี้เสื่อมสภาพ (exhaustOpponent) */
  exhaustedByThis?: true;
  /** BS14: จำนวนเจ็มของสปิริตนี้ (รวมเจ็มที่ได้รับเพิ่ม) */
  selfSymbols?: true;
  /** BS23 ไฮดรา-อาร์มส์: จำนวนคอร์ไลฟ์ของคู่แข่ง */
  opponentLife?: true;
  /** SD33 Run The Distance: จำนวนเจ็มของสปิริตต้นเหตุ (subject = ตัวที่โจมตี) */
  subjectSymbols?: true;
  /** BS14: จำนวนคอร์บนการ์ดนี้ (เน็กซัส "ต่อคอร์ 1 เม็ดบนเน็กซัสนี้") */
  selfCores?: true;
  /** BS14 ซัพเพรสชัน: จำนวนสปิริตที่ฟื้นสภาพโดยเอฟเฟกต์นี้ */
  refreshedByThis?: true;
  /** BSC02 ทริคสเตอร์: จำนวนการ์ดที่เอฟเฟกต์นี้นำไปวางแสดงนอกมือ (showFromHandAny) */
  shownByThis?: true;
  /** BSC02: สูงสุด N (หลังคูณ/หาร) */
  max?: number;
  /** หารด้วย (ต่อ 2 ตัว = 2) ไม่ระบุ = 1 */
  div?: number;
  /** BS28 (ฟ้า): การ์ดที่วางอยู่นอกมือของเราที่ตรงตัวกรอง (เช่น การ์ดสปิริตที่มี Accel) */
  outsideCards?: CardFilter;
}

/** ตัวกรองการ์ด */
export interface CardFilter {
  /** BSC04 ไดอาน่า-เฟลอร์: ต่อสู้อยู่กับการ์ดของคู่แข่งประเภทนี้ */
  battlingTypes?: CardType[];
  /** BSC04 เน-รันเทล: BP ไม่เกินการ์ดนี้ (engine แปลงเป็น maxBp ก่อนทำ step) */
  maxBpSelf?: true;
  /** BSC06 เทพมารศักดิ์สิทธิ์: คอสต์ไม่เกินจำนวนคอร์ในไลฟ์เรา (แปลงเป็น maxCost ตอนทำ step) */
  maxCostLife?: true;
  types?: CardType[];
  family?: string;
  /** อยู่ในเผ่าใดเผ่าหนึ่งเหล่านี้ */
  families?: string[];
  /** BS39 เทพมารสายฟ้า: มี Shield หรือ Ultra Shield (hasPlainShield / hasUltraShield) */
  hasShield?: true;
  /** BP ปัจจุบันไม่เกินค่านี้ (เฉพาะบนสนาม) */
  maxBp?: number;
  /** สภาพบนสนาม */
  state?: 'refresh' | 'exhausted';
  /** คอสต์ที่พิมพ์บนการ์ด */
  minCost?: number;
  maxCost?: number;
  cost?: number;
  /** BS05 ชีรุ: คอสต์มากกว่าคอสต์บนสนามของการ์ด id นี้ "ตอนตรวจ" (ไม่ใช่ค่าตอนเอฟเฟกต์ทำงาน · เบรฟมารวมร่างทีหลังก็นับ) */
  costAboveOf?: string;
  /** BS30 เกล-ฟีนิกซ์ Z: จำนวนคอร์มากกว่าจำนวนคอร์บนการ์ด id นี้ "ตอนตรวจ" */
  coresAboveOf?: string;
  /** ชื่อการ์ดมีคำใดคำหนึ่งนี้ ("ที่มีคำว่า … ในชื่อการ์ด") */
  nameIncludes?: string[];
  /** ชื่อการ์ดตรงกับชื่อใดชื่อหนึ่งนี้ทั้งชื่อ (ข้อความอ้าง "ชื่อการ์ด" ตรง ๆ ไม่ได้เขียน "ในชื่อการ์ด") */
  names?: string[];
  /** การ์ดมีเอฟเฟกต์ Burst */
  hasBurst?: true;
  /** BS30 ใบเรือ: การ์ดที่มีข้อความเอฟเฟกต์ */
  hasEffectText?: true;
  /** BS32 ริวกะ: การ์ดมีเอฟเฟกต์ Soul Burst */
  hasSoulBurst?: true;
  /** สีของการ์ด */
  color?: Color;
  /** BP ปัจจุบันตั้งแต่ค่านี้ (เฉพาะบนสนาม) */
  minBp?: number;
  /** มี Soul Core วางอยู่ */
  soul?: true;
  /** ไม่มี Soul Core วางอยู่ */
  noSoul?: true;
  /** เทียบคอสต์โดยถือว่า Brave ที่รวมร่างอยู่มีคอสต์ 0 */
  ignoreBraveCost?: true;
  /** BS20 เมสเซนเจอร์: คอสต์ต่ำกว่าคอสต์ (บนสนาม) ของการ์ดนี้ (execStep แปลงเป็น maxCost ก่อนใช้ · ใช้ในเงื่อนไขไม่ได้) */
  costBelowSelf?: true;
  /** การ์ดมี [Evolution] */
  hasEvolution?: true;
  /** การ์ดไม่มีเอฟเฟกต์ Burst */
  noBurst?: true;
  /** ชื่อการ์ดไม่ใช่ชื่อเหล่านี้ */
  excludeNames?: string[];
  /** BS27 ริวแมน เรย์แลนเซอร์: เจ้าของการ์ดยังไม่มีการ์ดชื่อเดียวกันบนสนาม */
  nameNotOnField?: true;
  /** ตรงตัวกรองใดตัวกรองหนึ่งเหล่านี้ (หรือ) */
  anyOf?: CardFilter[];
  /** BS23 เลเวียดัน: คอสต์ (บนสนาม) เท่ากับคอสต์ของการ์ดของเรา (เจ้าของเอฟเฟกต์) ที่ตรงตัวกรองนี้อย่างน้อย 1 ใบ */
  costMatchesAlly?: CardFilter;
  /** มีคอร์วางอยู่ไม่เกิน N เม็ด (เฉพาะบนสนาม) */
  maxCores?: number;
  /** ไม่ได้รวมร่างกับเบรฟอยู่ */
  noBraves?: true;
  /** เจ็มรวม (รวมเบรฟที่รวมร่าง) ตั้งแต่ N เม็ด */
  minSymbols?: number;
  /** BS26 พาร์ฟูม: รวมร่างกับเบรฟเผ่านี้อยู่ */
  braveFamily?: string;
  /** BS24 โมโนนิคัส: รวมร่างกับเบรฟสีใดสีหนึ่งในนี้ */
  braveColors?: Color[];
  /** BS26 วาร์โกเบรฟ: คอสต์ (บนสนาม) เป็นค่าใดค่าหนึ่งในนี้ */
  costIn?: number[];
  /** BS26 อควาเรียส: ไม่มีคำเหล่านี้ในข้อความ */
  noTextIncludes?: string[];
  /** BS26 คริมสันแฟลร์: เจ็มรวมไม่เกิน N เม็ด */
  maxSymbols?: number;
  /** BS26 หุบเขาใหญ่ไกน่าร็อค: การ์ดที่มีเอฟเฟกต์ [รวมร่าง] */
  hasBravedEffect?: true;
  /** BS27 สึโนะวีเซล: รวมร่างกับเบรฟที่ไม่มีเจ็ม (シンボルを持たないブレイヴ) อย่างน้อย 1 ใบ */
  bravedNoSymbol?: true;
  /** BS26 ไกเซอร์ดราก้อน: BP ต่ำกว่าผู้โจมตีของการต่อสู้นี้ */
  bpBelowAttacker?: true;
  // ---------------- BS07
  /** อยู่ในทีมนี้ */
  team?: string;
  /** BSC05 นานากะ: ไม่มีทีมนี้ */
  notTeam?: string;
  /** ไทป์ของเมจิค (เช่น เพลง) */
  magicType?: string;
  /** การ์ดมี On Stage */
  hasOnStage?: true;
  /** การ์ดมี Solo Part */
  hasSoloPart?: true;
  /** ไม่ใช่การ์ดที่วางแสดงนอกมือ ("ในมือเรา" อย่างเดียว) */
  notShown?: true;
  /** อยู่ทีมเดียวกันกับการ์ดเจ้าของเอฟเฟกต์ (self) / การ์ดต้นเหตุ (subject) อย่างน้อย 1 ทีม */
  sameTeamAs?: 'self' | 'subject';
  /** (engine ใช้ภายใน) อยู่ทีมใดทีมหนึ่งเหล่านี้ (แปลงจาก sameTeamAs) */
  teamsAny?: string[];
  /** นับการ์ดที่วางแสดงนอกมือด้วย ("ในมือ/นอกมือ"): เงื่อนไข handHas และ step ที่เลือกจากมือ (summonFromHand / summonFromHandFree / useMagicFromHandFree) · ไม่ระบุ = ในมืออย่างเดียว */
  withShown?: true;
  /** ไม่ใช่สปิริตนี้ ("ที่ไม่ใช่สปิริตนี้") */
  notSelf?: true;
  /** (engine ใช้ภายใน) ไม่ใช่การ์ดเหล่านี้ (แปลงจาก notSelf) */
  excludeIds?: string[];
  // ---------------- BS08
  /** ข้อความเอฟเฟกต์ของการ์ดมีคำใดคำหนึ่งนี้ (คีย์เวิร์ด เช่น Showdown / Rush / Evolution) */
  textIncludes?: string[];
  /** BS20 คอลล์ออฟดีพ / ซังโกะโจ: "สปิริตที่มีเอฟเฟกต์ไม่ถูกป้องกัน" = ข้อความที่เลเวลนั้น / ได้รับ / เบรฟ / ผลที่ติดอยู่ในการต่อสู้-เทิร์นนี้ (`hasUnblockableEffect` · Q25198) */
  unblockableEffect?: true;
  /** BS14 ควีน เมดูค / นครนรก ไคน่า ("สปิริตที่มี Curse"): การ์ดบนสนามนับเฉพาะบรรทัดที่เลเวลตอนนี้มีผล (โกซุดีมอน Lv1 ไม่มี Curse) */
  textAtLevel?: true;
  /** การ์ดไม่มีข้อความเอฟเฟกต์ */
  noEffectText?: true;
  /** อยู่เผ่าเดียวกันกับสปิริตนี้อย่างน้อย 1 เผ่า (แปลงเป็น families) */
  sameFamilyAs?: 'self' | /** BS30 มูนแบร์: การ์ดที่ U Trigger ของเอฟเฟกต์นี้วางที่แทรช */ 'uTriggerCard' | /** BS29 เจมิไนซ์ REVIVAL: การ์ดต้นเหตุ */ 'subject';
  /** ไม่ได้ต่อสู้อยู่ (ไม่ใช่ผู้โจมตี/ผู้ป้องกัน) */
  notInBattle?: true;
  // ---------------- BS09
  /** กำลังต่อสู้อยู่ (ผู้โจมตี/ผู้ป้องกัน) */
  inBattle?: true;
  /** BS35 ก็อด-เซคส์ -รูปแบบจุดจบ-: เป็นผู้โจมตีของการต่อสู้ตอนนี้ */
  attacking?: true;
  /** ไม่อยู่ในเผ่าใดเลยในเผ่าเหล่านี้ */
  notFamilies?: string[];
  /** มี BP มากที่สุดในบรรดาสปิริตของเจ้าของ (เท่ากันหลายตัว = นับทุกตัว) */
  highestBp?: true;
  /** SD13 โดคู-รอน: Lv สูงที่สุดในบรรดาสปิริตของเจ้าของ (เท่ากันหลายตัว = ทุกตัว Q16619) */
  highestLevel?: true;
  /** BS30 คิด: คอสต์สูงที่สุดในบรรดาการ์ดประเภทเดียวกันของเจ้าของ (เท่ากันหลายตัว = นับทุกตัว) */
  highestCost?: true;
  /** BS29 ดิลกัน: มีคอร์มากที่สุดในบรรดาสปิริต/อัลติเมทของเจ้าของ (เท่ากันหลายตัว = นับทุกตัว) */
  mostCores?: true;
  /** BS27 Poison Blade: มีการ์ดวางอยู่ใต้ตั้งแต่ N ใบ */
  minUnder?: number;
  /** BS27 บีมอาราชิ: คอสต์ (บนสนาม) ต่ำที่สุดในบรรดาสปิริต/อัลติเมทของเจ้าของ (เท่ากันหลายตัว = นับทุกตัว) */
  lowestCost?: true;
  /** BS27 สรัสวตี: คอสต์ตรงค่าใดค่าหนึ่งนี้ (คอสต์ 6/9/12) */
  costs?: number[];
  /** BS10: ไม่ใช่สีใดเลยในสีเหล่านี้ */
  notColors?: Color[];
  /** BS13: มีสีตั้งแต่ N สีขึ้นไป (นับสีบนสนามรวม "ถือว่าเป็นสี...ด้วย") */
  minColors?: number;
  /** มีคอร์วางอยู่อย่างน้อย N เม็ด (เฉพาะบนสนาม) */
  minCores?: number;
  /** P14 เพนตัน โอเวอร์เลย์: มีสีใดสีหนึ่งในนี้ */
  colorsAny?: Color[];
  /** BS14: มีคอร์ที่ไม่ใช่โซลคอร์วางอยู่อย่างน้อย N เม็ด (เฉพาะบนสนาม) */
  minNormalCores?: number;
  // ---------------- BS11
  /** มีสปิริตอื่นของเจ้าของที่ตรงตัวกรองนี้และมีสีเดียวกันอย่างน้อย 1 สี (ตราแห่งเพลิงรบ) */
  sameColorAlly?: CardFilter;
  /** สัญลักษณ์ลดคอสต์มีอย่างน้อย N สี */
  minReductionColors?: number;
  /** มี Ultra Shield (ของตัวเอง หรือได้รับจากการ์ดอื่น) */
  hasUltraShield?: true;
  /** BS14: เป็นสปิริตรวมร่าง (มีเบรฟรวมร่างอยู่) */
  hasBraves?: true;
  /** BS14: เลเวลปัจจุบันไม่เกิน N (เฉพาะบนสนาม) */
  maxLevel?: number;
  /** BS35 คิดดราคิวล่า: อยู่ในเลเวลสูงสุดของตัวเอง (เฉพาะบนสนาม) */
  atMaxLevel?: true;
  /** BS35 เทพมารเจ้าหญิง: สีเดียวกับเจ็มของการ์ดต้นเหตุ (engine แปลงเป็น colorsAny ก่อนทำ step) */
  sameColorAsSymbols?: true;
  /** BSC02: เลเวลปัจจุบันตั้งแต่ N (เฉพาะบนสนาม) */
  minLevel?: number;
  /** BSC02 ราเควล: รวมร่างกับเบรฟที่ชื่อมีคำเหล่านี้ */
  braveNamed?: string[];
  /** BSC02 ทริคสเตอร์: เฉพาะการ์ดที่วางแสดงนอกมือ (ใช้คู่กับ withShown) */
  shownOnly?: true;
  /** (engine ใช้ภายใน) เป็นการ์ดใบใดใบหนึ่งเหล่านี้ (Curse: ผู้ป้องกันตอนตัดสินผลการต่อสู้) */
  onlyIds?: string[];
}

/** ปลายทางของ Core จากวอยด์ */
export type VoidTarget =
  /** บนการ์ดนี้ */
  | 'self'
  /** รีเสิร์ฟเรา */
  | 'reserve'
  /** สปิริตเรา 1 ตัวที่ไม่ใช่การ์ดนี้ (เลือก) */
  | 'otherAlly'
  /** สปิริตเรา 1 ตัว (เลือก รวมการ์ดนี้) */
  | 'ally'
  /** แทรชเรา */
  | 'trash'
  /** การ์ดต้นเหตุ (subject) ของ trigger */
  | 'subject'
  /** สปิริตเราที่ตรง filter ทุกตัว ตัวละ count */
  | 'allAllies'
  /** BS09: สปิริตที่ฟื้นสภาพโดย refreshAllAllies ก่อนหน้าในเอฟเฟกต์นี้ ตัวละ count */
  | 'refreshedByThis';

/** ขั้นตอนของเอฟเฟกต์ ทำตามลำดับ */
/** ที่ที่ร่างต้นไป เมื่อออกจากสนาม (เบรฟที่ไม่คงอยู่ตามไปที่เดียวกัน · กติกา 04 ข้อ 2.1) */
export type BraveDest = 'trash' | 'hand' | 'deckTop' | 'deckBottom';

export type Step =
  /** เราจั่วการ์ด */
  | { do: 'draw'; count: number; if?: Condition; /** BS29 ริโวลดรอว์: จั่วจากใต้สุดเด็ค */ fromBottom?: true; /** (engine ใช้ภายใน) BS15 หอสมุดคัมภีร์: ถามจั่ว 2 เท่าแล้ว */ libAsked?: true; /** จำนวนใบ × จำนวนคอร์ไลฟ์ที่ลดลง (trigger lifeLost) */ perLifeLost?: true; per?: CountPer; }
  /** ในเทิร์นนี้ สปิริตนี้ BP+ */
  | {
      do: 'buffSelf';
      amount: number;
      if?: Condition;
      per?: CountPer;
      /** ข้อความไม่บอกระยะเวลา ([เมื่อสปิริตนี้โจมตี/ป้องกัน]) = มีผลจนจบการต่อสู้นั้น (ไม่ระบุ = ในเทิร์นนี้) */
      untilBattleEnd?: true;
    }
  /** ในเทิร์นนี้ เลือกสปิริต/อัลติเมท 1 ตัว (ฝ่ายใดก็ได้) BP+ */
  | {
      do: 'buffChosen';
      /** ติดลบ = [เอฟเฟกต์ BP-] (ทั้งเทิร์น): Charge เพิ่มให้ · เล็งตัวของคู่แข่ง = คิดแบบ debuffChosenOpponent (ไม่รับผลเอฟเฟกต์ / กลายเป็น BP0) */
      amount: number;
      /** (engine ใช้ภายใน) บวก Charge แล้ว */
      charged?: true;
      /** เฉพาะสปิริตของเรา */
      ally?: true;
      filter?: CardFilter;
      /** หลังจากนั้น ถ้าสปิริตนั้นมี BP ตั้งแต่ค่านี้ ฟื้นสภาพสปิริตนั้น */
      refreshIfMinBp?: number;
      /** BSC02 งานขอบคุณแฟนคลับ: BP+ เท่ากับ BP ของสปิริตที่ exhaustOwn ก่อนหน้าในเอฟเฟกต์นี้เสื่อมสภาพ */
      amountFrom?: 'exhaustedBp';
      /** "ในการต่อสู้นี้" */
      untilBattleEnd?: true;
      /** BS23 มหาดาราจักรเปล่งประกาย: ได้รับเจ็มสีนี้เพิ่ม 1 เม็ดด้วย (ระยะเวลาเดียวกัน) */
      symbol?: Color;
      /** BS35 เทพมารมังกรยุทธ์: ได้รับเจ็ม (symbol) เฉพาะเมื่อตัวที่เลือกมีคอสต์ (บนสนาม) ตั้งแต่ค่านี้ */
      symbolIfMinCost?: number;
      /** BS30 นีดเดิลไรด์: ตัวที่เลือกกำลังต่อสู้กับอัลติเมทของคู่แข่ง (ตอนเอฟเฟกต์ทำงาน) = BP+ เพิ่มอีกเท่านี้ */
      vsUltimateBonus?: number;
      /** BS20 ฟินิชโบลว์: ใช้ตัวที่ pickAlly เพิ่งเลือก (ไม่ถาม) */
      chosen?: true;
    }
  /** สปิริตต้นเหตุ (subject) BP+ ในเทิร์นนี้ */
  | { do: 'buffSubject'; amount: number; /** ไม่บอกระยะเวลา = จนจบการต่อสู้ */ untilBattleEnd?: true }
  /** [True-Rage]: คู่แข่งต้องป้องกันถ้าทำได้ (ใช้ระหว่างการต่อสู้) */
  | {
      do: 'mustBlock';
      if?: Condition;
      subject?: true;
      /** BS14 Rage / U Trigger ของอัลติเมทแดง: บังคับเฉพาะสปิริต (อัลติเมทไม่ต้องป้องกัน) */
      spiritsOnly?: true;
    }
  /** ทำลายการ์ดของคู่แข่งทั้งหมดที่ตรงตัวกรอง */
  | { do: 'destroyAllOpponent'; filter: CardFilter; /** BS28 อัลติเมทเฟลม: ของผู้เล่นทุกคน */ bothSides?: true; /** BS22 อิมพีเรียล-ไฮดรา: เอฟเฟกต์ของตัวที่ถูกทำลายโดยเอฟเฟกต์นี้ไม่ทำงาน */ noEffects?: true }
  /** แสดงใบบนสุดเด็ค N ใบ เลือก 1 ใบที่ตรงตัวกรองขึ้นมือ ที่เหลือลง Trash */
  | { do: 'revealPickRestTrash'; count: number; filter: CardFilter; /** BSC04 แคธี่-เรม: count × จำนวนนี้ */ per?: CountPer; /** การ์ดที่เหลือ: ลงแทรช (ค่าเริ่มต้น) / ใต้สุดเด็ค / บนสุดเด็ค เรียงลำดับได้ */ rest?: 'trash' | 'bottom' | 'top'; /** BSC06 อันดาลูเซีย: การ์ดที่เลือกตรงตัวกรองนี้ = เลือกอัญเชิญไม่จ่ายคอสต์แทนนำขึ้นมือได้ */ summonInstead?: CardFilter }
  /** แสดงใบบนสุดเด็ค N ใบ นำการ์ดที่ตรงตัวกรองทั้งหมดขึ้นมือ ที่เหลือลงแทรช */
  | { do: 'revealTakeAll'; count: number; /** BS23 ซอร์ดเรด: count + จำนวนนี้ */ plusPer?: CountPer; filter: CardFilter; /** BS19 มาริกะ: thenSummon อัญเชิญโดยไม่สนเงื่อนไขอัญเชิญ */ ignoreCondition?: true; /** ที่เหลือ: แทรช (ค่าเริ่มต้น) / ใต้สุดเด็คเรียงลำดับได้ */ rest?: 'trash' | 'bottom' | 'top'; /** BS26 มาริกะ: ที่เหลือ = อัญเชิญการ์ดที่ตรงตัวกรองได้ 1 ใบโดยไม่จ่ายคอสต์ แล้วไว้ใต้สุดเด็ค */ thenSummon?: CardFilter; /** BS11: ชื่อการ์ดละ 1 ใบ */ distinctNames?: true }
  /** นำการ์ดในแทรชเรา 1 ใบที่ตรงตัวกรอง กลับขึ้นมือ */
  | { do: 'returnFromTrash'; filter: CardFilter; if?: Condition; /** จำนวนใบ (ไม่ระบุ = 1) */ count?: number; per?: CountPer; /** SD23 วาริเอล: ทั้งหมดที่ตรงตัวกรอง (ไม่ต้องเลือก) */ all?: true }
  /** เมื่อจบการต่อสู้นี้ จบ Attack Step */
  | { do: 'endAttackStepAfterBattle'; /** (engine ใช้ภายใน) ถามโฮเนะสุมิแล้ว */ checked?: true }
  /**
   * ในการต่อสู้นี้ ส่งไลฟ์คู่แข่งลงรีเสิร์ฟคู่แข่ง ต่อผู้ป้องกัน 1 ตัวที่ถูกทำลายจากการเทียบ BP
   * onlyConsecutiveBlade = นับเฉพาะเมื่อการต่อสู้นี้ใช้ [Consecutive Blade]
   */
  | { do: 'lifeOnBlockerDestroyed'; amount: number; if?: Condition; onlyConsecutiveBlade?: true; /** ส่งคอร์ไลฟ์ไปแทรชแทนรีเสิร์ฟ */ to?: 'trash' }
  /** ในการต่อสู้นี้ เมื่อสปิริตคู่แข่งที่ต่อสู้อยู่ถูกทำลาย/สูญสลาย (ด้วยเหตุใดก็ได้) ส่งคอร์ไลฟ์คู่แข่ง amount เม็ดไป to */
  | { do: 'lifeOnBattlerGone'; amount: number; to: 'reserve' | 'trash'; /** BS35 ลามินิเฟนเซอร์: "สามารถนำโซลคอร์ของสปิริตนี้ลงแทรช เพื่อ…" (ถามตอนเกิด) */ soulCost?: true }
  /**
   * SD25 อัลติเมท ซาจิตโต้-อพอลโลดราก้อน: เลือกสปิริตคู่แข่ง 1 ตัว (ตัวที่เพิ่งเลือกโจมตีในเอฟเฟกต์นี้ = ตัวนั้นเลย)
   * ในการต่อสู้นี้ ถ้าเราทำลายตัวนั้น (เทียบ BP หรือเอฟเฟกต์ของเรา) ส่งคอร์ไลฟ์คู่แข่ง amount เม็ดไปรีเสิร์ฟ · Q19705–19711
   */
  | { do: 'lifeOnTargetDestroyed'; amount: number; filter?: CardFilter }
  /** (Draw Step) จำนวนจั่วของ Draw Step นี้ +amount */
  | {
      do: 'addDrawStepDraw';
      amount: number;
      /** "แทนการจั่ว": ดรอว์สเต็ปนี้ไม่จั่วเลย (รวมจั่วเพิ่มจากเอฟเฟกต์อื่น เช่น ร็อคแฮนด์ · รายงานผู้เล่น 86.6.2) · ใช้คู่กับเงื่อนไข drawStepReplaced */
      replace?: true;
    }
  /** คู่แข่งเลือกทิ้งการ์ดบนมือตัวเอง count ใบ */
  | { do: 'opponentDiscards'; count: number; if?: Condition; /** BS24 แซทเทิร์น: count × จำนวนนี้ */ per?: CountPer; /** BS15 เคลียร์เอดจ์: ทิ้งการ์ดที่วางแสดงนอกมือได้ด้วย */ withShown?: true; /** จำนวนใบ = จำนวนการ์ดที่มือคู่แข่งเพิ่มขึ้น (trigger oppHandIncreased) */ perHandIncrease?: true }
  /** ถ้าเอฟเฟกต์นี้ทำให้การ์ดที่มี Soul Core วางอยู่สูญสลาย: ทำ steps */
  | { do: 'ifDepletedSoul'; steps: Step[] }
  /** ส่งคอร์ในรีเสิร์ฟคู่แข่งทั้งหมดไปแทรชคู่แข่ง */
  | { do: 'opponentReserveToTrash' }
  /** BSC06 ดาร์คส์: ส่งคอร์ count เม็ดจากรีเสิร์ฟคู่แข่งไปแทรชคู่แข่ง (คอร์ปกติก่อน · ไม่พอ = โซลคอร์ด้วย) · ส่งโซลคอร์ไป = ทำ ifSoul */
  | { do: 'opponentReserveCoresToTrash'; count: number; ifSoul?: Step[]; /** (engine ใช้ภายใน) เจ้าของคอร์เลือกแล้วว่าจะส่งโซลคอร์ไหม (กติกา 07 Q2) */ soul?: boolean }
  /** BSC06 มังกรสันติ: ในการต่อสู้นี้ การโจมตีของสปิริตนี้จะลดไลฟ์คู่แข่ง = เลือกอัญเชิญการ์ดในมือที่ตรงตัวกรอง 1 ใบไม่จ่ายคอสต์แทนได้ (ไลฟ์ไม่ลด) */
  | { do: 'battleLifeReplaceSummon'; filter: CardFilter; /** (engine ใช้ภายใน) ผู้เล่นเลือกอัญเชิญแทนแล้ว = ไลฟ์ไม่ลด */ used?: true }
  /** BSC06 แอสเซมเบิลวินด์: สามารถให้สปิริตที่ไม่ได้รวมร่างของเรา 1 ตัวรวมร่างกับอิมาจินเบรฟ (ตรงตัวกรอง) ของเรา แล้วทำ then (chosenId = สปิริตนั้น) */
  | { do: 'imagineJoin'; filter: CardFilter; then?: Step[]; hostId?: string }
  /** (engine ใช้ภายใน) imagineJoin: รวมร่างอิมาจิน braveId ฝั่ง side กับ hostId */
  /** ภายใน: ฝั่งของอิมาจินที่เอฟเฟกต์เพิ่งนำมารวมร่าง (ผู้เล่นเลือก) */
  | { do: 'imagineSide'; braveId: string; hostId: string; side: 'right' | 'left' }
  | { do: 'imagineJoinApply'; braveId: string; hostId: string; side: 'right' | 'left'; then?: Step[] }
  /** (engine ใช้ภายใน) นำการ์ด cardId ในเด็คเราขึ้นมือ */
  | { do: 'deckCardToHand'; cardId: string }
  /** ในการต่อสู้นี้ ถ้าสปิริตนี้ชนะและทำลายสปิริตคู่แข่งจากการเทียบ BP: สปิริตนี้ฟื้นสภาพ */
  | { do: 'refreshOnBattleWin'; if?: Condition; /** BS26 เรกิออส: เฉพาะเมื่อทำลายแต่อัลติเมทของคู่แข่ง */ ultimatesOnly?: true }
  /** ในการต่อสู้นี้ คู่แข่งป้องกันได้เฉพาะการ์ดที่ตรงตัวกรอง */
  | { do: 'restrictBlockers'; filter: CardFilter }
  /** ในการต่อสู้นี้ คู่แข่งใช้เอฟเฟกต์แฟลชไม่ได้ */
  | { do: 'battleNoFlash' }
  /** ในการต่อสู้นี้ คู่แข่งสั่งใช้เบิร์สไม่ได้ */
  | { do: 'battleNoBurst'; if?: Condition }
  /** ส่งคอร์ทั้งหมดบนเน็กซัสคู่แข่งทั้งหมดลงแทรชคู่แข่ง */
  | { do: 'opponentNexusCoresToTrash' }
  /** "ในเทิร์นนี้, เมื่อสปิริตของเราถูกทำลาย": ทำ steps (subject = สปิริตที่ถูกทำลาย) */
  | { do: 'turnTrigger'; /** turnEnd = "เมื่อจบเทิร์นนี้" (ทำในเอนด์สเต็ป) · allyUltExhausted = อัลติเมทของเราเสื่อมสภาพ (BS26) · allyBravedWonBattle = สปิริต/อัลติเมทรวมร่างของเราทำลายเฉพาะฝ่ายคู่แข่งจากการเทียบ BP (SD26 ซันเบรกเกอร์) */ on: 'allyDestroyed' | 'turnEnd' | 'allyUltExhausted' | 'allyBravedWonBattle' | /** BS29 อัลติเมทธันเดอร์โบลต์: สปิริต/อัลติเมทของเรา (ตรง filter) ทำลายเฉพาะฝ่ายคู่แข่งจากการเทียบ BP */ 'allyWonBattle' | /** BS27 ไวลด์แครช: สปิริตของเรา (ตรง filter) ถูกป้องกัน */ 'allyBlocked' | /** BS30 โบอาอัป: สปิริตของเรา (ตรง filter) โจมตี (subject = ผู้โจมตี) */ 'allyAttack' | /** BS24 แมนทิส: การโจมตีของสปิริต/อัลติเมทของเรา (ตรง filter) ทำให้ไลฟ์คู่แข่งลดลง */ 'allyAttackHitLife' | /** BSC22 รีเทิร์นดรอว์: สปิริตของเรากลับขึ้นมือ (ทุกทาง) */ 'allySpiritToHand'; steps: Step[]; /** การ์ดต้นเหตุต้องตรงตัวกรองนี้ */ filter?: CardFilter; /** BS20 เดธอะคอมพานี (allyDestroyed): เฉพาะถูกทำลายโดยคู่แข่ง */ byOpponent?: true; /** BS21 เวโลติคัลวินด์: เฉพาะตัวที่ pickAlly เพิ่งเลือก (รวมกับ filter) */ chosen?: true }
  /** BS24 เทนากะโคกาเนะ: นำเบรฟ (ตรงตัวกรอง) ของเราบนฟิลด์ 1 ใบ ไปรวมร่างกับอัลติเมทของเราที่ไม่ได้รวมร่าง (braveId: engine ใช้ภายใน) */
  | {
      do: 'braveFieldOntoUltimate';
      filter: CardFilter;
      braveId?: string;
      /** BS24 ซอร์ดไฮดรา: รวมร่างกับการ์ดนี้ (ที่ไม่ได้รวมร่าง) แทนอัลติเมท */
      ontoSelf?: true;
      /** ทำต่อเมื่อย้ายไปรวมร่างได้ ("…รวมร่าง เพื่อ…") */
      then?: Step[];
      /** then ต้องมีเป้าหมาย: ไม่มี = ไม่ถามย้าย */
      thenIf?: Condition;
      /** BS35 หอกเพลิงระเบิดพลัง: ผู้รวมร่าง = สปิริตของเราที่ตรงตัวกรอง (แทนอัลติเมทที่ไม่ได้รวมร่าง) */
      hostFilter?: CardFilter;
      /** "สามารถ…รวมร่าง" = เลือกไม่รวมร่างได้ตอนเลือกผู้รวมร่าง */
      hostOptional?: true;
    }
  /** BS35 หอกเพลิงระเบิดพลัง: สามารถทำให้เบรฟในรูปแบบสปิริตของเรา (ตรงตัวกรอง) 1 ตัวฟื้นสภาพ แล้วทำ braveFieldOntoUltimate กับเบรฟใบนั้น (then) */
  | { do: 'refreshSpiritBrave'; filter: CardFilter; then: Extract<Step, { do: 'braveFieldOntoUltimate' }> }
  /** BS24 แฮมเมอร์อิมแพ็ค: เปิดดูเบิร์สของคู่แข่ง แล้วทำลายสปิริต 1 ตัว + เน็กซัส 1 ใบของคู่แข่งที่มีสีอื่นนอกจากสีของเบิร์สนั้น (เอฟเฟกต์ของการ์ดที่ถูกทำลายไม่ทำงาน) */
  | { do: 'hammerImpact' }
  /** BS24 เอเตะ: ในเทิร์นนี้ คู่แข่งใช้งานได้เฉพาะการ์ดเมจิคที่มีสีเดียวกับเจ็มบนฟิลด์ของคู่แข่ง */
  | { do: 'opponentMagicGemColorThisTurn' }
  /** นำการ์ดต้นเหตุ (subject) ในแทรชเรากลับขึ้นมือ */
  | { do: 'subjectToHand'; /** BS19 หอคอยน้ำแข็งย้อยกลับหัว: เลือกจากสปิริตของเราทุกตัวที่ถูกทำลายพร้อมกัน (ไม่ต้องตรงเงื่อนไขของ trigger · Q22476) */ anyDestroyed?: true; /** BS19 หอคอยน้ำแข็งย้อยกลับหัว (ใช้กับ batch): เลือกได้ 1 ใบ */ one?: true; if?: Condition; /** BS24 หอดนตรีริธมิค: ต้นเหตุทั้งหมดในครั้งเดียวกัน (ใช้คู่กับ oncePerBatch) */ batch?: true }
  /** ส่ง Soul Core บนสปิริตนี้ไปที่แทรชเรา */
  | { do: 'soulToTrash'; /** P15 เมจิชิ: Soul Core บนการ์ดต้นเหตุ (สปิริตที่โจมตี: allyAttack) แทนการ์ดนี้ */ from?: 'subject' }
  /** [Consecutive Blade]: คู่แข่งต้องป้องกันด้วย 2 ตัวถ้าทำได้ และต่อสู้พร้อมกัน */
  | { do: 'consecutiveBlade' }
  /**
   * เราเลือกสปิริต/อัลติเมทของคู่แข่งที่จะป้องกันในการต่อสู้นี้ (ไม่เลือกก็ได้, เลือกตัวที่เสื่อมสภาพได้)
   * เลือกได้สูงสุดเท่าจำนวนผู้ป้องกันของการต่อสู้นี้
   */
  | {
      do: 'chooseBlockers';
      /** เลือกได้เฉพาะตัวที่ตรงตัวกรอง */
      filter?: CardFilter;
      /** ตีระบุ: เลือกแล้วไม่มีแฟลชหลังโจมตี ตัวที่ถูกเลือกป้องกันทันที (กติกา 14 ตีระบุ) */
      direct?: true;
      /** BS11 True-Consecutive Blade: เลือกได้ไม่เกิน N ตัว (ต่อสู้พร้อมกัน) */
      max?: number;
      /** BS27 [Stampede] (突進): บังคับระบุสปิริตคอสต์ต่ำสุด (ที่รับผลได้) + ทำลายผู้ป้องกันได้ = ระบุตัวคอสต์ต่ำสุดถัดไปให้ป้องกันต่อ (battle.chargeChain · step ภายใน chargePick) */
      charge?: true;
    }
  /** เราเลือกทิ้งการ์ดในมือ N ใบ */
  | { do: 'discard'; count: number; if?: Condition; filter?: CardFilter; /** (engine ใช้ภายใน) BS28 สมบัติลับแห่งจักรวรรดิทะเล: ลดจำนวนแล้ว */ reduced?: true; /** BS30 ชุทรา: ทิ้งการ์ดที่วางอยู่นอกมือ */ outside?: true }
  /** นำ Core จากวอยด์ (Core ใหม่) วางที่ไลฟ์เรา */
  | { do: 'gainLifeFromVoid'; count: number; /** (engine ใช้ภายใน) ถาม holyLifeReplace แล้ว */ noReplace?: true; /** BS26 ซีคเวิร์ม โนวา: ไลฟ์มีได้สูงสุดเท่านี้ */ maxLife?: number; /** BS23 พี่น้องไลรา: count × จำนวนนี้ */ per?: CountPer }
  /** Burst: "หลังจากนั้นสามารถจ่ายคอสต์ เพื่อให้เอฟเฟกต์ [Flash] ของการ์ดนี้ทำงาน" (จ่ายหรือไม่ก็ได้) */
  | { do: 'payToUseFlash'; /** BS11: เอฟเฟกต์ [Main] ของการ์ดนี้แทน [Flash] */ main?: true }
  /** (engine ใช้ภายใน) เปิด Burst: นำการ์ดออกจากช่อง Burst และลง Trash เมื่อประมวลผลเสร็จ */
  | { do: 'openBurst' }
  /** (ภายใน) ประกาศสั่งใช้เบิร์ส: เก็บขั้นตอนไว้ทำทีหลังตามลำดับที่ประกาศ (กติกาเอเทอร์นัล Ver.17.0 ข้อ 6 · flushBursts) */
  | { do: 'declareBurst'; steps: Step[] }
  /** (ภายใน) ทำเบิร์สที่ประกาศไว้ของผู้ควบคุม (ไม่ได้ประกาศ = ไม่ทำอะไร) */
  | { do: 'resolveDeclaredBurst' }
  /** สปิริตนี้ฟื้นสภาพ */
  | { do: 'refreshSelf'; if?: Condition }
  /** เลือกการ์ดของคู่แข่งที่ตรงตัวกรองแล้วทำลาย count ตัว (ไม่ระบุ = 1, ไม่มีให้เลือก = ข้าม) */
  | {
      do: 'destroyChosenOpponent';
      filter: CardFilter;
      count?: number;
      /** "กี่ตัวก็ได้ แต่ไม่เกิน count" (BS39 เอ็กซ์ซี้ด ฟอร์มูล่า): เลือก 0..count ตัวทีเดียว */
      upTo?: true;
      /** BS22 พริสซิลลา: เบรฟของตัวที่ถูกทำลายคงอยู่บนฟิลด์ไม่ได้ (ลงแทรชไปด้วย) */
      braveGoes?: true;
      /** BS15 แบร์เซนทอร์: คอสต์ที่ทำลายได้ (maxCost) +amount ต่อจำนวนนี้ */
      costPlusPer?: { per: CountPer; amount: number };
      exclude?: string[];
      if?: Condition;
      /** BP ไม่เกิน: self = BP ปัจจุบันของสปิริตนี้, subjectLv1 = BP ที่ Lv1 ของสปิริตต้นเหตุ */
      /** BS19 ภูเขาไฟที่ถูกผ่าครึ่ง: ใช้กับ bpFrom = BP "เท่ากับ" (ไม่ใช่ "ไม่เกิน") · Charge ไม่เพิ่มขอบเขต (Q22452) */
      bpExact?: true;
      /** BS19 บาร็อค บอร์โดซ์: "ทำลาย… และส่งคอร์บนสปิริตนั้น N เม็ดไปวอยด์" (คอร์หมด = สูญสลาย ไม่ใช่ถูกทำลาย Q4086 / Q4087) */
      coreToVoid?: number;
      bpFrom?: 'self' | 'subjectLv1' | /** BS12 เมาท์เทนเชพ: BP ของสปิริตที่เพิ่งเลือก (soulToAlly) */ 'chosen' | /** BS25 ฟัลชิออน: BP ปัจจุบันของการ์ดต้นเหตุ (อัลติเมทที่โจมตี) */ 'subject';
      /** เลือกการ์ดของฝ่ายไหนก็ได้ (รวมของเรา) */
      anySide?: true;
      /** (engine ใช้ภายใน) ขยายจำนวนเป้าด้วย Dispersion แล้ว */
      dispersed?: true;
      /** คอสต์ไม่เกิน: subject = คอสต์ (บนสนาม) ของการ์ดต้นเหตุ */
      costFrom?: 'subject' | 'self' | 'chosen' | 'alliesSum';
      /** BS30 บิยาคี: costFrom = คอสต์เท่ากันพอดี (ไม่ใช่ไม่เกิน) */
      costExact?: true;
      /** costFrom alliesSum: นับคอสต์รวมของสปิริต/อัลติเมทของเราที่ตรงตัวกรอง (ไม่รวมสปิริตนี้) */
      alliesFilter?: CardFilter;
      per?: CountPer;
    }
  /** ถ้าเอฟเฟกต์นี้ทำลายการ์ดที่ตรงเงื่อนไขได้ (BP ตอนถูกทำลาย / ประเภท) ทำ steps ต่อ */
  | { do: 'ifDestroyed'; filter: { minBp?: number; types?: CardType[]; opponent?: true }; steps: Step[]; /** BS29 เซ็ตโต: "เมื่อเอฟเฟกต์นี้ทำลาย…ไม่ได้" */ else?: Step[] }
  /** ทำลาย Brave ที่รวมร่างอยู่ของคู่แข่ง 1 ใบ (เลือก) */
  | { do: 'destroyOpponentBrave'; if?: Condition; /** PB13 ซีโร่: เฉพาะเบรฟที่คอสต์บนการ์ดไม่เกินค่านี้ (Q18322) */ braveMaxCost?: number; /** BS24 ซอร์ดเบรกเกอร์: เฉพาะเบรฟของผู้รวมร่างที่ตรงตัวกรอง */ hostFilter?: CardFilter; /** "เบรฟที่รวมร่างอยู่ของคู่แข่ง" (ไม่ระบุสปิริต) = รวมเบรฟของอัลติเมทรวมร่าง · ไม่ใส่ = "เบรฟของสปิริตรวมร่าง" เฉพาะสปิริต (ผู้เล่นแจ้ง 86.8.9: เทพมารแดง) */ anyHost?: true }
  /** คู่แข่งเลือกทำลายการ์ดของตัวเองที่ตรงตัวกรอง 1 ใบ */
  | { do: 'opponentDestroysOwn'; filter: CardFilter; /** BS23 เดดซอร์ด: N ตัว (เลือกทีเดียว) */ count?: number; /** คอสต์ไม่เกินคอสต์บนการ์ดของ chosenId */ costFrom?: 'chosen' }
  /** BS26 ซิกเฟซุล: คู่แข่งเลือกการ์ดของตัวเอง 1 ใบกลับไปไว้ใต้สุดเด็ค */
  | { do: 'opponentBottomsOwn'; filter: CardFilter }
  /** BS26 เบรฟสกอร์เปียน: คู่แข่งเลือกทำลายการ์ดของตัวเองที่คอสต์ต่ำที่สุด (ตรงตัวกรอง) 1 ใบ */
  | { do: 'opponentDestroysOwnLowest'; filter: CardFilter }
  /** "ในเทิร์นนี้ สปิริตเราทั้งหมด (ที่ตรงตัวกรอง) BP+": มีผลทั้งเทิร์น รวมตัวที่ลงสนามทีหลัง */
  | { do: 'buffAllies'; amount: number; filter?: CardFilter }
  /** BS19 ชาร์จออร่า: "ในเทิร์นนี้ สปิริตของเราที่… (ตอนนี้) ทั้งหมด BP+N" = เฉพาะตัวที่ตรงตัวกรองตอนเอฟเฟกต์ทำงาน (ตัวที่ตรงทีหลังไม่ได้) */
  | { do: 'buffAlliesNow'; amount: number; filter?: CardFilter }
  /** BS19 ทรานส์เฟอร์ ดราก้อน: ระบุเผ่า 1 เผ่า (จากเผ่าของสปิริตคู่แข่งบนสนาม) แล้วทำ steps โดยแทน "$family" ใน steps ด้วยเผ่าที่ระบุ */
  | { do: 'declareFamily'; steps: Step[] }
  /** BS19 เมจิค "…ฟิลด์": เมจิคนี้ที่ใช้เสร็จ วางไว้บนฟิลด์เรา (players[p].fieldMagics) แทนการลงแทรช · มีผลต่อเนื่องด้วย ability fieldLock ฯลฯ จนเข้าเงื่อนไข fieldMagic.until */
  | { do: 'placeThisMagic' }
  /** (engine ใช้ภายใน) เมจิคบนฟิลด์ใบนี้หมดผล = ลงแทรช · victim = สปิริตที่ถูกทำลาย: ยังอยู่บนสนาม (คงอยู่) = ไม่หมดผล (Q25118) */
  | { do: 'fieldMagicExpire'; victim?: string }
  /** อัญเชิญการ์ดในแทรชเราไม่จ่ายคอสต์ (เลือก ไม่อัญเชิญก็ได้) */
  | {
      do: 'summonFromTrashFree';/** SD15 แองเจลอยด์: ภาคบังคับ (ข้อความไม่มี "สามารถ") = ต้องอัญเชิญเท่าที่ทำได้ ข้ามไม่ได้ (ทางการ Q21604) */ mandatory?: true; 
      filter: CardFilter;
      /** BS29 ไดนาเอียล: จำนวนใบสูงสุด = CountPer นี้ (ถามทีละใบ) */
      maxPer?: CountPer;
      /** BS14 ดีมอนส์พัพเพ็ต: เอฟเฟกต์ [เมื่อสปิริตนี้ถูกอัญเชิญ] ไม่ทำงาน */
      noTriggers?: true;
      /** BSC04 มิเรีย: คอสต์ต่ำกว่าการ์ดต้นเหตุ (subject: สปิริตที่ถูกทำลาย) */
      belowSubjectCost?: true;
      /** BSC04 ชูว: อัญเชิญได้ N ใบ (ไม่ระบุ = 1) */
      max?: number;
      /** BS18 ฟอร์บิดเดนเกรฟ: อัญเชิญโดยไม่สนเงื่อนไขอัญเชิญ */
      ignoreCondition?: true;
      /** SD34 เนโครรีเบิร์ธ: เมื่อจบการต่อสู้ ทำลายสปิริตที่อัญเชิญด้วยเอฟเฟกต์นี้ */
      destroyAtBattleEnd?: true;
      /** BS27 ออเรลิอุส: ถือว่าจ่ายคอสต์เดิมแล้ว (เงื่อนไข paidOriginalCost เป็นจริง) */
      asPaidOriginal?: true;
      /** BS35 นครกำแพงเมือง: เฉพาะการ์ดที่เพิ่งถูกทิ้ง (item.milled ของ trigger ownDeckMilled) */
      fromMilled?: true;
      /** BS27 อินุวัชเชอร์: เฉพาะการ์ดต้นเหตุ (subject: สปิริตที่ถูกทำลาย/สูญสลายเมื่อเบิร์สนี้ถูกสั่งใช้) */
      fromSubject?: true;
      /** (engine ใช้ภายใน) อัญเชิญหลายใบในคำสั่งเดียว (max > 1) = batch เดียวกัน: "เมื่อสปิริตของเราถูกอัญเชิญ" ทำงานครั้งเดียว */
      batch?: number;
    }
  /** ทำลายสปิริต/อัลติเมทของคู่แข่งที่คอสต์สูงสุด 1 ตัว (คอสต์สูงสุดเท่ากันหลายตัว = เลือก) */
  | { do: 'destroyHighestCostOpponent'; filter: CardFilter }
  /** ทิ้งใบบนสุดเด็คคู่แข่ง N ใบ ('level' = เท่าเลเวลของสปิริตนี้: [Crush]) */
  | { do: 'mill'; /** ท่อนต่อของเอฟเฟกต์ทิ้งเด็คเดียวกัน: Charge ไม่บวกซ้ำ (BS23 สปินนิ่งซอร์ด Q25251) */ noBoost?: true; /** BS22 Great Crush: count × N */ times?: number; /** (engine ใช้ภายใน) จ่ายภาษีทิ้งเด็ค (millTax) แล้ว */ taxPaid?: true; count: number | 'level' | /** BS17 ออริฮาลคอน โกเล็ม (Crush ที่ให้): Lv ของ subject */ 'subjectLevel' | /** P14 โรลเลอร์ โกเลม: คอสต์บนการ์ดของ subject (การ์ดที่ถูกทำลาย) */ 'subjectCost' | /** BS29 สคิดเมน-เจเนอรัล: คอสต์ของสปิริต/อัลติเมทที่กำลังโจมตี */ 'attackerCost'; /** BS23 พี่น้องไลรา: count × จำนวนนี้ */ per?: CountPer }
  /** ถ้าการ์ดที่ถูกทิ้งด้วย mill ล่าสุดของเอฟเฟกต์นี้ ตรงตัวกรองอย่างน้อย 1 ใบ: ทำ steps */
  | { do: 'ifMilled'; filter: CardFilter; steps: Step[]; /** BS26: ไม่ตรง = ทำอันนี้ */ else?: Step[] }
  /** ทิ้งใบบนสุดเด็คคู่แข่ง 1 ใบ ต่อคอสต์รวมของการ์ดคู่แข่งที่ถูกทำลายโดยเอฟเฟกต์นี้ */
  | { do: 'millPerDestroyedCost' }
  /** ทิ้งเบิร์สที่เซ็ทอยู่ของคู่แข่ง */
  | { do: 'discardOpponentBurst'; /** SD24 ปโตเลไมออส: ถ้าเบิร์สที่ถูกทิ้งเป็นการ์ดเมจิค ทำต่อ */ ifMagic?: Step[] }
  /** BSC01 ทัวร์มาลีนดรากูน: นำเบิร์สของคู่แข่ง 1 ใบกลับขึ้นมือ (ไม่ใช่การทิ้ง) */
  | { do: 'bounceOpponentBurst' }
  /** สปิริตที่เป็นต้นเหตุของ trigger (เช่น สปิริตที่ทิ้งเด็ค) ฟื้นสภาพ */
  | { do: 'refreshSubject'; if?: Condition }
  /**
   * สามารถอัญเชิญการ์ดบนมือเรา 1 ใบที่ตรงตัวกรอง (จ่ายคอสต์ตามปกติ)
   * fullReductionIf = ถ้าเงื่อนไขเป็นจริง การลดคอสต์ทั้งหมดถือว่าลดจนครบแล้ว
   */
  | {
      do: 'summonFromHand';
      filter: CardFilter;
      fullReductionIf?: Condition;
      /** BS30 แอคทีออน: เฉพาะการ์ดนี้เอง (trigger จากในมือ) */
      thisCard?: true;
      /** BS30 แอคทีออน: อัญเชิญในฐานะคอสต์นี้ (ลดคอสต์จากค่านี้) */
      asCost?: number;
      /** BS22 เจเนอเรตไฟร์: ถือว่าจ่ายคอสต์ไปแล้วเท่าจำนวนนี้ */
      prepaidPer?: CountPer;
    }
  /** (engine ใช้ภายใน) จ่ายคอสต์เพื่ออัญเชิญ cardId จากมือ */
  | { do: 'payForSummon'; cardId: string; cost: number; noTriggers?: true; /** BS27: จ่ายในฐานะคอสต์ summonAsCost (ไม่ใช่คอสต์เดิม) */ notOriginal?: true; /** BS25 เบิร์นนิ่งซอร์ด: จ่ายแล้วรวมร่างกับการ์ดนี้โดยตรง (แทนการวางคอร์) */ braveOnto?: { hostId: string; then?: Step[] }; /** (engine ใช้ภายใน) รวมคอสต์เพิ่มของสิงโตควันม่วงแล้ว */ taxPaid?: true; /** (engine ใช้ภายใน) ถามทิ้งเด็คลดคอสต์แล้ว */ millAsked?: true }
  /** (engine ใช้ภายใน) SD34 พระราชวังโบราณแห่งอเมทิสต์: มีเน็กซัส deathEffectToHand = การ์ดนี้ (รอลงแทรช) กลับขึ้นมือแทน */
  | { do: 'deathEffectReturn' }
  /** (engine ใช้ภายใน) ทำลายการ์ด (ไม่ถามเอฟเฟกต์แทนที่ซ้ำ) */
  | {
      do: 'destroyCard';
      cardId: string;
      by: 'p1' | 'p2';
      bySource?: string;
      /** false = ถูกทำลายจากการต่อสู้ (ค่าเริ่มต้น true = เอฟเฟกต์) */
      effect?: boolean;
      /** เจ้าของเลือกเอฟเฟกต์แทนที่อันนี้แล้ว (ไม่มี = ทำลายจริง ไม่ใช้เอฟเฟกต์แทนที่) */
      only?: { id: string; source: number };
    }
  /** (engine ใช้ภายใน) การ์ดอยู่บนสนามต่อในรูปแบบเสื่อมสภาพ */
  | { do: 'exhaustCard'; cardId: string }
  /** (engine ใช้ภายใน) ถือว่าถูกทำลายแล้ว แต่ยังอยู่บนสนาม (เอฟเฟกต์แทนที่) ในสภาพ state (ไม่ระบุ = เสื่อมสภาพ) */
  | { do: 'destroyedButStays'; cardId: string; by: 'p1' | 'p2'; bySource?: string; state?: 'refresh' | 'exhausted' }
  /** นำการ์ดทั้งหมดในแทรชเราไปไว้ใต้สุดเด็ค (เรียงลำดับได้) */
  | { do: 'trashToDeckBottom' }
  /** สามารถอัญเชิญไม่จ่ายคอสต์การ์ดบนมือเรา 1 ใบที่ตรงตัวกรอง */
  | { do: 'summonFromHandFree'; filter: CardFilter; if?: Condition; /** BS26 อิฟริต: ทำต่อเมื่ออัญเชิญสำเร็จ (อยู่บนสนามหรือรวมร่างอยู่) */ then?: Step[]; /** BS17: อัญเชิญโดย Summon Bolt */ summonBolt?: true; /** อัญเชิญได้ไม่เกิน max ใบ (ไม่ระบุ = 1) */ max?: number; /** BS11 ริวเซ็น: สีละ 1 ใบ */ distinctColors?: true; /** BS12 ทรูธ-อีเด็น: เอฟเฟกต์ [เมื่อสปิริต/เบรฟนี้ถูกอัญเชิญ] ของการ์ดที่อัญเชิญจะไม่ทำงาน */ noTriggers?: true; /** BS15 อองเปอเรอร์: max × จำนวนนี้ */ per?: CountPer; /** BS23 ไชนิ่ง-ริวแมน: คอสต์รวมของการ์ดที่อัญเชิญไม่เกินค่านี้ (then ทำครั้งเดียวเมื่ออัญเชิญได้อย่างน้อย 1 ใบ) */ maxTotalCost?: number }
  /**
   * ในเทิร์นนี้ เลือกการ์ดของคู่แข่งที่ตรงตัวกรอง BP-amount แล้วทำลายตัวที่ BP กลายเป็น 0
   * count = จำนวนตัว (ไม่ระบุ = 1), countPerAllyFamily = จำนวนตัวเท่าสปิริตเราเผ่านี้
   */
  | {
      do: 'debuffChosenOpponent';
      amount: number;
      /** BSC05 โฮคุโตะ เรดสตาร์: BP- เพิ่ม amount ต่อสปิริตของเราที่ตรงตัวกรอง 1 ตัว */
      extraPerAllies?: { filter: CardFilter; amount: number };
      filter: CardFilter;
      /** BSC02 เวียร์จ: "ในการต่อสู้นี้" (ไม่ระบุ = ในเทิร์นนี้) */
      untilBattleEnd?: true;
      /** "ทำลายสปิริตที่กลายเป็น BP0 โดยเอฟเฟกต์นี้" (ไม่ระบุ = BP0 แล้วยังอยู่บนสนาม) */
      destroyAtZero?: true;
      /** BS30 เอเลเมนทัลเบิร์น: destroyAtZero เฉพาะการ์ดประเภทนี้ */
      destroyAtZeroTypes?: CardType[];
      /** "เสื่อมสภาพสปิริตที่กลายเป็น BP0 โดยเอฟเฟกต์นี้" */
      exhaustAtZero?: true;
      /** BS11 "เมื่อสปิริตนั้นกลายเป็น BP0 โดยเอฟเฟกต์นี้, ...และ...": ทำต่อเมื่อกลายเป็น BP0 (ไม่ขึ้นกับว่าทำลายได้หรือไม่) */
      zeroThen?: Step[];
      /** SD23 อีแวร์: ทำต่อเมื่อสปิริตนั้นกลายเป็น BP0 เป็นครั้งแรกในเทิร์นนี้ */
      zeroFirstThen?: Step[];
      count?: number;
      countPerAllyFamily?: string;
      if?: Condition;
      exclude?: string[];
      /** (engine ใช้ภายใน) ขยายจำนวนเป้าด้วย Dispersion แล้ว */
      dispersed?: true;
      /** (engine ใช้ภายใน) บวก Charge แล้ว */
      charged?: true;
    }
  /** ในเทิร์นนี้ การ์ดของคู่แข่งประเภทเหล่านี้ทั้งหมดโจมตีไม่ได้ */
  | { do: 'opponentCannotAttack'; types: CardType[]; if?: Condition; /** BSC01 เนเมียนไลอ้อน: เฉพาะตัวที่ตรงตัวกรอง (เช่น คอสต์ไม่เกิน 4) */ filter?: CardFilter; /** BS29 ฮิฟุมิ: ป้องกันไม่ได้ด้วย */ block?: true }
  /** เสื่อมสภาพสปิริตคู่แข่ง N ตัว (เลือกทีละตัว จากตัวที่ยังฟื้นสภาพ) */
  | {
      do: 'exhaustOpponent';
      count: number;
      /** (engine ใช้ภายใน) ขยายจำนวนเป้าด้วย Dispersion แล้ว */
      dispersed?: true;
      filter?: CardFilter;
      if?: Condition;
      /** ตัวที่เสื่อมสภาพโดยเอฟเฟกต์นี้ฟื้นสภาพไม่ได้จนจบรีเฟรชสเต็ปครั้งถัดไปของเจ้าของ */
      lockRefresh?: true;
      /** BS30 ลีฟไบนด์: lockRefresh เฉพาะการ์ดประเภทนี้ */
      lockRefreshTypes?: CardType[];
      /** BS26 อีเกรต: ฟื้นสภาพไม่ได้ทุกทางจนถึงตอนเริ่มแอทแท็คสเต็ปครั้งถัดไปของเจ้าของ */
      lockUntilAttack?: true;
      /** BS35 วิริจิโอรัส: ฟื้นสภาพไม่ได้ทุกทางตลอดเกม (จนกว่าจะออกจากสนาม) */
      lockGame?: true;
      /** BS29 แคสซิโอเปียซีล: ฟื้นสภาพไม่ได้ทุกทางจนกว่าเอนด์สเต็ปของผู้ควบคุมเอฟเฟกต์จะผ่านไป N ครั้ง */
      lockEndSteps?: number;
      /** (engine ใช้ภายใน) บวก Charge แล้ว */
      charged?: true;
      per?: CountPer;
      /** BS10 ชา-ซู: เลือกสปิริตของฝ่ายไหนก็ได้ (รวมของเรา) */
      anySide?: true;
      /** BS20 ชิชิกุย: BP ไม่เกิน BP ของการ์ดต้นเหตุ */
      maxBpFrom?: 'subject';
      /** SD36 เมทาริเฟล "เลือกระบุ…2 ตัว. …นั้นเสื่อมสภาพ และฟื้นสภาพไม่ได้…": ระบุตัวที่เสื่อมสภาพอยู่แล้วได้ด้วย (ไม่เสื่อมสภาพซ้ำ แต่ยังโดนล็อก) */
      designateAny?: true;
      /** (engine ใช้ภายใน) ตัวที่ระบุไปแล้วในเอฟเฟกต์นี้ */
      exclude?: string[];
    }
  /** เสื่อมสภาพสปิริตคู่แข่งกี่ตัวก็ได้ BP รวมไม่เกิน maxTotal */
  | { do: 'exhaustOpponentTotalBp'; maxTotal: number; /** (engine ใช้ภายใน) เลือกครบแล้ว ไม่ถามต่อ */ final?: true }
  /** นำการ์ดคู่แข่ง 1 ใบที่ตรงตัวกรองกลับขึ้นมือ (Core บนการ์ดไปรีเสิร์ฟของเจ้าของ) */
  | {
      do: 'bounceOpponent';
      filter: CardFilter;
      /** BS27 เคียว-ฮอร์น: คอสต์ไม่เกินคอสต์รวมของการ์ดที่ Mealtiply เปิด (item.mealtiplyTotal) */
      maxCostMealtiply?: true;
      /** BS22 มานาที-มาโรเดอร์: เบรฟของตัวที่กลับขึ้นมือคงอยู่บนฟิลด์ไม่ได้ (ขึ้นมือไปด้วย) */
      braveGoes?: true;
      /** BS13 ดาร์คเนส-กริฟฟอน: ถ้าเงื่อนไขจริง คอร์บนการ์ดที่กลับขึ้นมือลงแทรชของเจ้าของแทนรีเสิร์ฟ */
      coresToTrashIf?: Condition;
      /** ปลายทาง (ไม่ระบุ = กลับขึ้นมือ) */
      to?: 'hand' | 'deckBottom' | 'deckTop';
      /** เลือกการ์ดฝ่ายไหนก็ได้ (รวมของเรา) */
      anySide?: true;
      count?: number;
      /** จำนวนตัว = จำนวนสปิริตเผ่านี้ของเรา */
      countPerAllyFamily?: string;
      /** คอสต์ไม่เกิน: self = คอสต์สปิริตนี้, subject = คอสต์ดั้งเดิมของการ์ดต้นเหตุ */
      costFrom?: 'self' | 'subject' | /** BS30 ดอลเช่: การ์ดที่เพิ่งเลือก (chosenId · คอสต์บนการ์ด) */ 'chosen';
      /** BP ไม่เกิน: subject = BP ปัจจุบันของการ์ดต้นเหตุ · self = BP ของการ์ดนี้ (BS23 ลูนาเทค) */
      bpFrom?: 'subject' | 'self';
      if?: Condition;
      /** (engine ใช้ภายใน) ขยายจำนวนเป้าด้วย Dispersion แล้ว */
      dispersed?: true;
      per?: CountPer;
    }
  /** นำการ์ดของคู่แข่งที่ตรงตัวกรองทั้งหมดกลับขึ้นมือ */
  | {
      do: 'bounceAllOpponent';
      /** BSC05 นานากะ แกรนด์บลู: ของผู้เล่นทุกคน */
      bothSides?: true;
      filter: CardFilter;
      if?: Condition;
      /** deckTop / deckBottom = กลับไปไว้บนสุด/ใต้สุดเด็คโดยเรียงลำดับได้ */
      to?: 'deckTop' | 'deckBottom';
      /** BS11: รวมเบิร์สที่เซ็ทอยู่ของคู่แข่งด้วย */
      withBurst?: true;
    }
  /** นำ Core จากวอยด์มาวาง */
  | { do: 'voidCore'; to: VoidTarget; count: number; filter?: CardFilter; if?: Condition; /** จำนวนเม็ด = จำนวนสปิริตของเรา */ countPerAlly?: true; per?: CountPer; /** BS27 ลูริ-โอสะ: ห้ามเลือกตัวที่ voidCore ก่อนหน้าในเอฟเฟกต์นี้เลือกไปแล้ว */ notChosen?: true; /** "วางบนฟิลด์เรา" (No.2 บลูฟอเรส) = แบ่งวางบนการ์ดเราหลายใบได้ (choice distribute) */ spread?: true; /** การ์ดนี้ที่กำลังรอ (ถูกทำลาย/สูญสลาย) เป็นเป้าได้ด้วย (Q&A ทางการ Q31511 · [ชุดนักเรียน] โซเนีย-เอ-วาสป์) */ withWaitingSelf?: true }
  /** ส่ง Soul Core บนสปิริตนี้ไปที่รีเสิร์ฟเรา */
  | { do: 'soulToReserve' }
  /** SD35 เนซาโดวะ: ส่งคอร์ในรีเสิร์ฟของเรา count เม็ดไปที่แทรชของเรา (คอร์ปกติ · soul = โซลคอร์) */
  | { do: 'ownReserveToTrash'; count: number; soul?: true }
  /** (engine ใช้ภายใน) BS19 millTax: ส่งคอร์ในรีเสิร์ฟ N เม็ดลงแทรช (คอร์ปกติก่อน) */
  | { do: 'reserveToTrashAny'; count: number }
  /** SD35 ไวลด์ไรด์: ในเทิร์นนี้ สปิริตที่ buffChosen ก่อนหน้า (chosenId) ได้รับ "[เมื่อโจมตี/ป้องกัน] ทำลายเฉพาะสปิริตคู่แข่งด้วยการเทียบ BP = ฟื้นสภาพ" */
  | { do: 'refreshOnWinChosenThisTurn' }
  /**
   * แสดงใบบนสุดเด็ค N ใบ อัญเชิญไม่จ่ายคอสต์ใบที่ตรงตัวกรองได้สูงสุด max ใบ (null = กี่ใบก็ได้)
   * ที่เหลือไว้ใต้สุดเด็ค (เรียงลำดับได้)
   */
  | { do: 'revealSummon'; count: number; filter: CardFilter; max: number | null; /** อัญเชิญโดยไม่สนเงื่อนไขอัญเชิญ */ ignoreCondition?: true; /** ที่เหลือ: ใต้สุดเด็ค (ค่าเริ่มต้น) / ลงแทรช / ขึ้นมือ (BS23 เจมิไนซ์) */ rest?: 'bottom' | 'trash' | 'hand' | /** BS28 ปราสาทสวรรค์เกราะ: ไว้บนสุดเด็คตามเดิม (เปิด 1 ใบ) */ 'top'; /** BSC02 ฮาร์ดบีท: "เมื่อสปิริตนี้ถูกอัญเชิญ" ไม่ทำงาน */ noTriggers?: true; /** BS35 Mealtiply (増食): จำนวนที่เปิด + mealtiplyBoost */ mealtiply?: true; /** BS29 แวนดีล: เปิดจนกว่าจะได้การ์ดที่ตรงตัวกรองครบ N ใบ (count ไม่ใช้) */ untilMatches?: number; /** BSC05 ราเควล: อัญเชิญในรูปแบบเสื่อมสภาพ */ exhausted?: true; /** (engine ใช้ภายใน) การ์ดที่เปิดไว้แล้ว (ถามวางเน็กซัส No.14 ก่อน) */ fixed?: string[] }
  /** BS29 แคสซิโอเปียซีล: นำคอร์จากวอยด์ count เม็ดวางข้างเด็คเรา · เอนด์สเต็ปของเรา ย้ายไปรีเสิร์ฟครั้งละ 1 เม็ด (ใช้ทำอย่างอื่นไม่ได้) */
  | { do: 'deckSideCores'; count: number }
  /**
   * BSC05 Friend (フレンド): เปิดใบบนสุดเด็คเรา 1 ใบ · การ์ดสปิริตเผ่า [ดีว่า] คอสต์ตรง (costs / maxCost / minCost) = อัญเชิญไม่จ่ายคอสต์ในรูปแบบเสื่อมสภาพได้ · ที่เหลือทิ้ง
   * การ์ดที่ถูกเปิดอาจมี friendOpened (ขึ้นมือ / อัญเชิญ / วางเน็กซัส / Soul Burst) · คอสต์ที่ใช้เทียบ = friendCostAs บนสนาม · nameIncludes = ราเควล (การ์ดที่มีคำว่า "เพนตัน" แทนเผ่าดีว่า+คอสต์)
   */
  | { do: 'friend'; costs?: number[]; maxCost?: number; minCost?: number; nameIncludes?: string; /** บันริ-โซระ Lv2: อัญเชิญในรูปแบบฟื้นสภาพเมื่อเงื่อนไขจริง */ refreshIf?: Condition; /** เซนริ-ไทกะ: เมื่ออัญเชิญสปิริตด้วย Friend นี้ ทำต่อ */ then?: Step[] }
  /** (engine ใช้ภายใน) Friend: การ์ดที่เปิดแล้วยังอยู่บนสุดเด็ค = ทิ้ง (ทัศนศึกษา: ขึ้นมือแทน · เนย์: เมจิคขึ้นมือแล้ว Friend อีกครั้ง) · friend = step Friend เดิม (ใช้ซ้ำ) */
  | { do: 'friendRest'; cardId: string; friend: Extract<Step, { do: 'friend' }>; again?: true; /** ซาวาเอล: นำกลับไว้บนสุดเด็ค (ไม่ทิ้ง) */ keep?: true }
  /** (engine ใช้ภายใน) Friend: Soul Burst ของการ์ดที่ถูกเปิด (การ์ดอยู่บนสุดเด็ค) */
  | { do: 'openDeckBurst' }
  /** PB16 เทพมารแสง Double Drive: ในการต่อสู้นี้ สปิริตนี้ BP + BP ของผู้รวมร่างอีกฝั่งของอิมาจิน (= BP รวมซ้ายขวา) */
  | { do: 'ddBpSumOther' }
  /** PB16 เทพมารแสง Double Drive: ในการต่อสู้นี้ สปิริตนี้ได้รับเจ็มของสปิริตอื่นของเราที่ตรงตัวกรองทั้งหมด */
  | { do: 'symbolsFromAllies'; filter: CardFilter }
  /** BSC05 รีเฟรน: นำการ์ดในมือเรา count ใบกลับไปไว้บนสุดเด็ค (opponent = การ์ดในมือคู่แข่ง สุ่ม/เลือก: กระเป๋านักเรียน · ผู้ใช้เอฟเฟกต์เลือกจากหลังการ์ด = สุ่ม) */
  | { do: 'handToDeckTop'; count: number; opponent?: true }
  /** BSC05 ฟลาม X: ในเทิร์นถัดไปของคู่แข่ง คู่แข่งจั่วการ์ดไม่ได้ */
  | { do: 'opponentNoDrawNextTurn' }
  /** BSC05 บันริ X: การ์ดในแทรชเราที่ตรงตัวกรอง count ใบ → บนสุดเด็คโดยเรียงลำดับได้ */
  | { do: 'trashToDeckTop'; filter: CardFilter; count: number }
  /** (engine ใช้ภายใน) ลอเรีย ไชเกิร์ล: สปิริตนี้กลับไปใต้สุดเด็ค แล้วไลฟ์ไม่ลดครั้งนี้ */
  | { do: 'lifeGuardSelfBottom' }
  /** (engine ใช้ภายใน) ทัศนศึกษาแห่งความทรงจำ: โซลคอร์บนเน็กซัสนี้ลงแทรชเรา */
  | { do: 'friendSoulPay'; nexusId: string; source: number }
  /** BSC05 ลีอัส / ฟลาม: Friend ของสปิริตเราทำงาน (subject = สปิริตต้นเหตุ เช่นตัวที่ถูกทำลาย · chosen = เลือกสปิริตเราที่มี Friend 1 ตัว) */
  | { do: 'runFriendOf'; which: 'subject' | 'chosen' }
  /** (engine ใช้ภายใน) คอร์ข้างเด็ค 1 เม็ดไปรีเสิร์ฟ */
  | { do: 'sideCoreToReserve' }
  /** (Burst) หลังเอฟเฟกต์นี้ อัญเชิญการ์ดสปิริตนี้ไม่จ่ายคอสต์ */
  | { do: 'summonThisFree'; /** ข้อความ "หลังจากเอฟเฟกต์นี้ทำงาน" (attachScripts ใส่ให้เอง): เอฟเฟกต์ที่เกิดจากท่อนหน้าทำงานจบก่อน (กติกา 13 ข้อ 4 · Q282) */ after?: true; /** BSC05: อัญเชิญในรูปแบบเสื่อมสภาพ */ exhausted?: true }
  /** ทิ้งการ์ดบนมือเราทั้งหมด แล้วจั่วการ์ดเท่าจำนวนการ์ดบนมือคู่แข่ง */
  | { do: 'discardHandDrawOpponentCount' }
  /** SD22 นีโอ แฮนด์รีเวิร์ส: ทิ้งการ์ดในมือเราทั้งหมด (ไม่รวมนอกมือ) */
  | { do: 'discardAllHand' }
  /** SD23 รีเวิร์สซอลฟอร์ซ: สปิริตที่เสื่อมสภาพทั้งหมด (ทั้งสองฝ่าย) ฟื้นสภาพ และที่ฟื้นสภาพทั้งหมดเสื่อมสภาพ (พร้อมกัน) */
  | { do: 'reverseAllStates' }
  /** SD24 ปโตเลไมออส: เปิดใบบนสุดเด็คคู่แข่ง count ใบ ทิ้ง 1 ใบในนั้นลงแทรช ที่เหลือนำกลับบนสุดเด็คโดยเรียงลำดับได้ */
  | { do: 'opponentDeckDiscardOne'; count: number }
  /** SD28 อัลติเมทเกน: อัลติเมทรวมร่างทั้งหมดของเราฟื้นสภาพ · ในเทิร์นนี้ U Trigger ของตัวที่ฟื้นสภาพโดยเอฟเฟกต์นี้ไม่ทำงาน */
  | { do: 'refreshBravedUltimatesNoUTrigger' }
  /** (engine ใช้ภายใน) U Hand: สั่งใช้เบิร์สของการ์ดในมือ (เอฟเฟกต์ใหม่ sourceId = การ์ดนั้น) */
  | { do: 'openHandBurst'; cardId: string; steps: Step[] }
  | { do: 'openHandBurstNow' }
  /** SD24 เมืองหลวงอเล็กซานโดรา: เลือกการ์ดของเรา 1 ตัวที่ตรงตัวกรอง แล้วจดไว้ในเทิร์นนี้ (ตรวจด้วย SubjectFilter marked) */
  | { do: 'markChosenAlly'; key: string; filter: CardFilter }
  /** ฟื้นสภาพสปิริตเรา 1 ตัวที่ตรงตัวกรอง */
  | {
      do: 'refreshChosenAlly';
      filter: CardFilter;
      if?: Condition;
      /** ถ้าเงื่อนไขนี้จริง ฟื้นสภาพสปิริตเราทั้งหมดที่ชื่อเดียวกับตัวที่ฟื้นสภาพด้วย */
      sameNameIf?: Condition;
      /** จำนวนตัว (ไม่ระบุ = 1) */
      count?: number;
      /** BS20 ทางเข้าสู่โลกกระจก: คอสต์ไม่เกินคอสต์ (บนสนาม) ของการ์ดต้นเหตุ */
      maxCostFrom?: 'subject';
      /** BS20 เพอร์เฟกต์รีแพร์: ตัวที่ฟื้นสภาพด้วยเอฟเฟกต์นี้ ในเทิร์นนี้ไม่รับผลเอฟเฟกต์ของการ์ดประเภทนี้ของคู่แข่ง */
      thenImmune?: CardType[];
      exclude?: string[];
      /** (engine ใช้ภายใน) บวก Charge แล้ว */
      charged?: true;
      per?: CountPer;
    }
  /** เสื่อมสภาพสปิริต/อัลติเมทของคู่แข่งที่ตรงตัวกรองทั้งหมด */
  | { do: 'exhaustAllOpponent'; filter: CardFilter; if?: Condition; /** BSC01 ฮานะโนะแมนทิส: ของผู้เล่นทุกคน */ bothSides?: true }
  /**
   * ส่งคอร์บนสปิริต/อัลติเมทของคู่แข่งไปรีเสิร์ฟ (หรือแทรช) ของคู่แข่ง ทีละเม็ด (เลือกเป้าหมายทุกครั้ง)
   *  - untilOne: เลือก 1 ตัว ส่งจนเหลือคอร์ 1 เม็ด
   *  - opponentChooses: คู่แข่งเลือกสปิริตของตัวเอง
   *  - countPerAllyFamily / countPerSelfCore: จำนวนเม็ด = จำนวนสปิริตเผ่านั้นของเรา / คอร์บนสปิริตนี้
   */
  | {
      do: 'removeOpponentCores';
      count: number;
      /** BS29 ชไตน์-บอร์ก (to trash): คอร์ที่ไม่ใช่โซลคอร์ไปวอยด์แทน (โซลคอร์ลงแทรช) */
      voidExceptSoul?: true;
      /**
       * "ต่อ… ส่งคอร์ 1 เม็ดบนสปิริตของคู่แข่ง **1 ตัว**": เลือกเป้าตัวเดียว คอร์ทั้งหมดมาจากตัวนั้น (Q&A ทางการ Q28699)
       * ตัวคูณ (per / countPer…) ที่เพิ่ม count → รวมเป็น perPick ของเป้าเดียว · ไม่ระบุ = แบ่งเอาจากหลายตัวได้
       */
      oneTarget?: true;
      /** BS24 โบน-เซนทอรัส: ตัวละไม่เกิน 1 เม็ด (คนละตัว) */
      distinct?: true;
      filter?: CardFilter;
      /** void = ออกจากเกม (ไปวอยด์) */
      to?: 'reserve' | 'trash' | 'void';
      untilOne?: true;
      opponentChooses?: true;
      countPerAllyFamily?: string;
      countPerSelfCore?: true;
      /** จำนวนเม็ด = จำนวนการ์ดที่ตรงตัวกรองจากที่ทิ้งเด็คล่าสุดของเอฟเฟกต์นี้ (millSelf) */
      countPerMilled?: CardFilter;
      /** จำนวนเม็ดที่ส่งออกจากตัวที่เลือกแต่ละครั้ง (ไม่ระบุ = 1) */
      perPick?: number;
      /** BS10 มุโดว: เลือกคอร์ในแทรชของคู่แข่งได้ด้วย */
      withTrash?: true;
      /** BS09 เฮล-สคัล: เลือกคอร์ในรีเสิร์ฟของคู่แข่งได้ด้วย */
      withReserve?: true;
      /** (engine ใช้ภายใน) ถามแบ่งจากรีเสิร์ฟ/แทรชแล้ว */
      pileAsked?: true;
      /** BS26 คิลเมดีส: ถ้าเป้าจะสูญสลาย ถามว่าจะนำกลับไปไว้บนสุดเด็คแทนลงแทรช */
      depletedToDeckTop?: true;
      if?: Condition;
      per?: CountPer;
      /** (engine ใช้ภายใน) บวก Charge แล้ว */
      charged?: true;
    }
  /**
   * (ภายใน engine) ส่งคอร์ n เม็ดออกจากการ์ด cardId ไป to
   * มี Soul Core และเลือกได้ (ส่งไม่หมด และคอร์ปกติพอ) = เจ้าของการ์ดเลือกว่าจะส่ง Soul Core ด้วยหรือไม่ (กติกา 07 Q2)
   * soul = ผลที่เลือกแล้ว · byOpponent = เอฟเฟกต์ของคู่แข่ง (เช็กสูญสลายโดยคู่แข่ง)
   */
  | { do: 'coresOff'; cardId: string; n: number; to: 'reserve' | 'trash' | 'void'; byOpponent: boolean; soul?: boolean; /** BS26 คิลเมดีส: สูญสลายแล้วกลับไปไว้บนสุดเด็คแทนแทรช */ toDeckTop?: true; /** BS29 ชไตน์-บอร์ก (to trash): คอร์ที่ไม่ใช่โซลคอร์ไปวอยด์แทน */ voidExceptSoul?: true }
  /**
   * (ภายใน engine) ส่งคอร์ออกจากหลายตัวตามที่แบ่งไว้ (choice distribute) ทีเดียว:
   * ถาม Kagemusha ของทุกเป้าก่อน (kage = ผู้เลือกคือผู้ควบคุมเอฟเฟกต์) → ถามเรื่อง Soul Core ของแต่ละตัว → ส่งออกพร้อมกัน
   */
  /**
   * (ภายใน engine) ผลของการเลือกหลายใบทีเดียว (choice multiCard): step = step เดิม (count 1) · player = ผู้เลือก
   * ถาม Kagemusha ของทุกเป้าก่อน (kage) แล้วทำผลกับทีละใบต่อกันทันที
   */
  | { do: 'applyPicks'; picks: string[]; step: Step; player: 'p1' | 'p2'; kage: boolean }
  | { do: 'coresOffBatch'; alloc: { cardId: string; n: number; soul?: boolean }[]; to: 'reserve' | 'trash' | 'void'; kage: boolean; voidExceptSoul?: true }
  /** ทิ้งใบบนสุดเด็คเราเอง */
  | { do: 'millSelf'; count: number }
  /** ในการต่อสู้นี้ ผู้โจมตีจะไม่ถูกป้องกัน (by: 'spirits' = ไม่ถูกป้องกันโดยสปิริตเท่านั้น) */
  | { do: 'battleUnblockable'; /** spirits = ไม่ถูกป้องกันโดยสปิริต, ultimates = ไม่ถูกป้องกันโดยอัลติเมท */ by?: 'spirits' | 'ultimates'; if?: Condition; /** PX14 กริฟฟี-โอวล์: เฉพาะผู้ป้องกัน Lv ไม่เกิน N */ maxLevel?: number; /** BSC06 เทพมารแมลงเกราะ: ไม่ถูกป้องกันโดยสปิริตคอสต์ไม่เกิน N */ maxCost?: number }
  /** ในเทิร์นนี้ เลือกสปิริตเราที่ตรงตัวกรอง N ตัวให้ไม่ถูกป้องกัน (countPerNexus = จำนวนเน็กซัสของผู้เล่นทุกคน) */
  | { do: 'unblockableThisTurn'; filter: CardFilter; count?: number; countPerNexus?: true }
  /** ในการต่อสู้นี้ คู่แข่งใช้การ์ดในมือในช่วง Flash ไม่ได้ */
  | { do: 'battleNoHandFlash'; /** BS29 สุดยอด-เทพมารวายุ: "คู่แข่งใช้การ์ดในมือไม่ได้" ทุกทาง (ไม่ใช่แค่ช่วง Flash): trigger จากมือ / U Hand / Trigger Counter / Kagemusha */ all?: true; /** "ระหว่างที่…" ของท่อนนี้: ไม่จริงแล้ว = หมดผล */ while?: Condition }
  /** ในการต่อสู้นี้ สปิริตเราที่ถูกทำลายโดยคู่แข่งจะยังอยู่บนสนามในรูปแบบเสื่อมสภาพ */
  | { do: 'battleStaysOnDestroy'; if?: Condition }
  /** ใช้งานการ์ดเมจิค [Flash] 1 ใบในมือเราโดยไม่จ่ายคอสต์ */
  | { do: 'useMagicFromHandFree'; /** BS15 มิคาฟาร์: withShown = ใช้การ์ดที่วางแสดงนอกมือได้ด้วย */ filter?: CardFilter; /** BS27 สุเซริ: การ์ดที่มีเอฟเฟกต์เบิร์ส ใช้เอฟเฟกต์เบิร์สแทนเอฟเฟกต์ Flash ได้ */ burstInstead?: true }
  /** BS27 Mealtiply: ใช้ Mealtiply ของสปิริตนี้ (self) / ของสปิริตของเรา 1 ตัวที่เลือก (chosen) · ต้นเหตุ = สปิริตเจ้าของ Mealtiply */
  | { do: 'activateMealtiply'; which: 'self' | 'chosen' | /** BS28 บลูบลูเบอร์รี่: Mealtiply ของ subject อีกครั้ง (ครั้งนั้นพลาดอีกไม่ทำงานซ้ำ) */ 'subject' }
  /** BS27 ฟรอมาจ: การ์ดใน item.milled ที่ยังอยู่ในแทรชทั้งหมดขึ้นมือ */
  | { do: 'milledToHand' }
  /** (engine ใช้ภายใน) Accel ทำงานเสร็จ: การ์ดใบนี้ (ยังอยู่ในมือ) ไปวางแสดงนอกมือ */
  | { do: 'accelDone' }
  /**
   * BS28 Bombard (砲撃): สามารถเปิดการ์ด count ใบจากบนสุดเด็คเรา (bombardCount แทนจำนวนได้) · ต่อการ์ดที่ตรง filter = ไลฟ์คู่แข่ง 1 เม็ดลงรีเสิร์ฟ · การ์ดที่เปิดขึ้นมือ
   * ไลฟ์คู่แข่งไม่ลด = trigger bombardMissed ของการ์ดเรา
   */
  | { do: 'bombard'; count: number; filter: CardFilter }
  /** (engine ใช้ภายใน) Bombard: ไลฟ์คู่แข่งไม่ลดจาก lifeBefore = trigger bombardMissed */
  | { do: 'bombardCheck'; lifeBefore: number }
  /** BS29 Double Drive: "หลังจบการต่อสู้ สปิริตนี้โจมตีต่อได้อีก 1 ครั้ง" = โจมตีได้แม้เสื่อมสภาพ (ต้องเป็นการโจมตีถัดไปทันที: s.attackAgain ล้างเมื่อประกาศโจมตีครั้งถัดไป) */
  | { do: 'attackAgainSelf' }
  /** BS29 กำแพงยาวแห่งโล่ขาว: จบการต่อสู้ทันที (เมื่อเอฟเฟกต์ที่ทำงานอยู่จบ) */
  | { do: 'endBattleNow' }
  /** BS29 เดลต้าแบริเออร์: ในเทิร์นนี้ ไลฟ์ของเราไม่กลายเป็น 0 จากเอฟเฟกต์ของคู่แข่ง และจากการโจมตีของสปิริต/อัลติเมทคอสต์ตั้งแต่ attackMinCost ของคู่แข่ง */
  | { do: 'lifeFloorThisTurn'; attackMinCost: number }
  /** BS30 อะโครริส / ซิกร์ดรีฟา: เปิดการ์ดจากบนสุดเด็ค count ใบ · การ์ดที่ตรงตัวกรองทั้งหมดวางนอกมือ · ที่เหลือ trash = ทิ้ง / arrange = บนสุดหรือใต้สุดเรียงได้ */
  | { do: 'revealToShown'; count: number; filter: CardFilter; rest: 'trash' | 'arrange' }
  /** BS30 แวคคั่มซิมโบล: ในเทิร์นนี้ สปิริต/อัลติเมททั้งหมดของคู่แข่งเสียเจ็มสี color 1 เม็ด (ไม่ระบุ = ถามสี) */
  | { do: 'symbolLossThisTurn'; color?: Color }
  /** BS30 ไบรออน: ได้รับเจ็มทั้งหมดของการ์ดนอกมือของเราที่ตรงตัวกรอง (จนจบการต่อสู้) แล้วเลือกได้รับเอฟเฟกต์ [รวมร่างซ้าย] หรือ [รวมร่างขวา] ทั้งหมดของการ์ดเหล่านั้น */
  | { do: 'borrowOutsideImagine'; filter: CardFilter }
  /** (ภายใน) ได้รับเอฟเฟกต์ฝั่ง side ของการ์ด ids จนจบการต่อสู้ + เอฟเฟกต์ "เมื่อสปิริตนี้โจมตี" ที่ได้รับทำงานต่อ */
  | { do: 'borrowSide'; side: 'right' | 'left'; ids: string[] }
  /** BS30 สแครมเบิลบูสเตอร์: ในการต่อสู้นี้ สปิริต/อัลติเมทของเรา 1 ตัวป้องกันในสภาพเสื่อมสภาพได้ · ตัวนั้นชนะการเทียบ BP (ทำลายเฉพาะคู่แข่ง) = steps */
  | { do: 'battleBlockExhaustedChosen'; filter: CardFilter; winSteps: Step[] }
  /** ภายใน: การ์ดที่ Bombardment เปิด ที่อัญเชิญไม่จ่ายคอสต์ได้ (revealedFreeSummon) ถามอัญเชิญ ที่เหลือขึ้นมือ */
  | { do: 'bombardSummon'; cardIds: string[] }
  /** BS28 เลเซอร์-เลออน: "ผู้รวมร่าง BP+" ของสปิริตรวมร่างทั้งหมดของคู่แข่งเป็น 0 เฉพาะระหว่างเอฟเฟกต์นี้ (เจ้าของโปรเจกต์กำหนด: มีผลแค่ ณ จังหวะนั้น) */
  | { do: 'oppBraveBpZeroNow'; /** BS22 สตาร์ดัสต์-คาลิเบิร์น: มีผลจนจบการต่อสู้นี้ (Q20310) */ battle?: true }
  /** BS28 อิโบอิโนะคอง: เบรฟที่รวมร่างอยู่ทั้งหมดของคู่แข่งถือว่าคอสต์ 0 เฉพาะระหว่างเอฟเฟกต์นี้ */
  | { do: 'oppBraveCostZeroNow' }
  /** (engine ใช้ภายใน) จบผลของ oppBraveCostZeroNow */
  | { do: 'oppBraveCostZeroClear' }
  /** BS28 เทพมารช้าง: ในการต่อสู้นี้ คอสต์ Accel ของการ์ดในมือเรา -amount */
  | { do: 'accelCostDownThisBattle'; amount: number }
  /** BS28 วิชูเทน: ถ้าเป็นเทิร์นของคู่แข่ง เทิร์นนั้นจบ (เมื่อเอฟเฟกต์ที่ทำงานอยู่จบ · ไม่มีเอนด์สเต็ป) */
  | { do: 'endTurnIfOpponent' }
  /** BS28 วิชูเทน: นำการ์ดนอกมือของเราที่ตรงตัวกรอง 1 ใบกลับขึ้นมือ */
  | { do: 'outsideToHand'; filter: CardFilter; /** BS28 นาซาโรค: หรือการ์ดในแทรชของเรา */ orTrash?: true; /** BS29 นารา: กี่ใบก็ได้ */ any?: true }
  /** BS29 โคกุมารุ: เปิดการ์ดจากบนสุดเด็คเรา count ใบ แล้วนำกลับไปไว้บนสุดเด็คโดยเรียงลำดับได้ */
  | { do: 'arrangeTop'; count: number }
  /** BS30: ทิ้งการ์ด Advent ต้นทางของสปิริตนี้ 1 ใบ (ไม่มี = ทำอะไรไม่ได้) แล้วทำ then */
  | { do: 'discardAdventSource'; then?: Step[] }
  /** BS30 เดสเปียร์ส: เลือกสปิริต/อัลติเมทของคู่แข่ง 1 ตัวไว้ แล้วทำลายสปิริต/อัลติเมทที่เหลือทั้งหมดของคู่แข่ง */
  | { do: 'keepDestroyRest' }
  /** BS30 เดสเปียร์ส: ส่ง (โซลคอร์) ในไลฟ์ของคู่แข่ง 1 เม็ดไปแทรชคู่แข่ง */
  | { do: 'opponentLifeSoulToTrash' }
  /** BS30 ทเวลฟ์เอนเนอร์จี: ในเทิร์นนี้ การ์ดในมือเราที่ตรงตัวกรองมีคอสต์ N ('life' = จำนวนไลฟ์ของเรา) */
  | { do: 'handCostSetThisTurn'; filter: CardFilter; cost: number | 'life' }
  /** BS30 ไฮเลออน: นำ (โซลคอร์) ในไลฟ์ของเราไปวางบนสปิริตของเราที่ตรงตัวกรอง 1 ตัว แล้วทำ then */
  | { do: 'lifeSoulToAlly'; filter: CardFilter; then?: Step[] }
  /** (engine ใช้ภายใน) จบผลของ oppBraveBpZeroNow */
  | { do: 'oppBraveBpZeroClear' }
  /** (engine ใช้ภายใน) [Stampede]: เลือกระบุสปิริตคอสต์ต่ำสุดของคู่แข่งที่จะป้องกันเป็นใบถัดไป (battle.chargeNext) */
  | { do: 'chargePick' }
  /** ส่ง Soul Core บนสปิริตเราที่ตรงตัวกรอง 1 ตัว (เลือก) ลงแทรช */
  | { do: 'allySoulToTrash'; filter: CardFilter }
  /** นำการ์ดในมือเราที่ตรงตัวกรอง 1 ใบไป "วางแสดงนอกมือ" (ทั้งสองฝ่ายเห็น ใช้งานได้เหมือนอยู่ในมือจนจบเกม) */
  | { do: 'showFromHand'; filter: CardFilter; /** BS24 สปิก้า: เลือกจากแทรชเราได้ด้วย */ fromTrash?: true }
  /** BS24 โอลิเวียล: ให้เอฟเฟกต์ [เมื่อเบรฟนี้ถูกอัญเชิญ] ของเบรฟของเราบนฟิลด์ (อยู่เดี่ยว/รวมร่าง) ที่ตรงตัวกรอง 1 ใบทำงาน */
  | { do: 'braveSummonEffect'; filter: CardFilter }
  /** BS24 สปิก้า: ให้เอฟเฟกต์ [Flash] ของการ์ดเมจิคที่วางแสดงนอกมือของเรา 1 ใบทำงานเป็นเอฟเฟกต์ของการ์ดนี้ (ไม่ใช่การใช้งานเมจิค · การ์ดอยู่นอกมือต่อ) */
  | { do: 'shownMagicEffect'; filter: CardFilter }
  /** BS24 เฮฟเวนส์พันนิช: ผู้เล่นทุกคนเปิดใบบนสุดเด็ค 1 ใบ · คอสต์ของเรา ≥ คู่แข่ง = then · การ์ดที่เปิดไปใต้สุดเด็ค */
  | { do: 'revealCompareCost'; then: Step[] }
  /** ในการต่อสู้นี้ เจ็มของสปิริตนี้ (รวม Brave) กลายเป็นเจ็มสี color จำนวน count เม็ด */
  | { do: 'setSymbols'; color: Color; count: number }
  /** จดว่าสปิริตต้นเหตุ (subject) ใช้ความสามารถชื่อนี้แล้วในเทิร์นนี้ (ดู subjectCanRefreshOnce) */
  | { do: 'markSubjectOnce'; key: string }
  /** ถ้าเบิร์สของคู่แข่งถูกทิ้งโดยเอฟเฟกต์นี้: ทำ steps */
  | { do: 'ifBurstDiscarded'; steps: Step[] }
  /** เลือกการ์ดของเราที่ฟื้นสภาพอยู่และตรงตัวกรอง 1 ใบ แล้วเสื่อมสภาพ (ไม่ระบุ types = สปิริต/อัลติเมท) */
  | { do: 'exhaustOwn'; filter: CardFilter }
  /** สามารถอัญเชิญการ์ดในแทรชเรา 1 ใบที่ตรงตัวกรอง (จ่ายคอสต์ตามคอสต์ในแทรช) repeat = กี่ใบก็ได้ */
  | { do: 'summonFromTrash'; filter: CardFilter; repeat?: true; /** BS21 เบิร์นนิ่งฟอร์ซ: เอฟเฟกต์ [เมื่อสปิริตนี้ถูกอัญเชิญ] ไม่ทำงาน */ noTriggers?: true; /** ถ้าเงื่อนไขจริง การลดคอสต์ถือว่าลดจนครบแล้ว */ fullReductionIf?: Condition }
  /** ส่งคอร์ไลฟ์คู่แข่ง N เม็ดไปที่รีเสิร์ฟคู่แข่ง */
  | { do: 'opponentLifeToReserve'; count: number; /** เฉพาะโซลคอร์ในไลฟ์ (เดสเปียร์ส) */ soulOnly?: true; /** ส่งลงแทรชคู่แข่งแทนรีเสิร์ฟ · void = ไปวอยด์ (BS15 ไกเซอร์แอตลาส) · reserve = รีเสิร์ฟโดยไม่ผ่านเอฟเฟกต์เปลี่ยนปลายทาง (engine: guardedLifeLoss) */ to?: 'trash' | 'void' | 'reserve'; /** BS12: count × จำนวนนี้ */ per?: CountPer }
  /** ส่ง Core บนสปิริตนี้ N ดวงลงแทรชเรา (เลือก Core ธรรมดาก่อน) */
  | { do: 'selfCoresToTrash'; count: number; /** ส่งไปรีเสิร์ฟเราแทนแทรช · BSC04 กาแล็กซี่เอ็กซ์โป: ไปวอยด์ */ to?: 'reserve' | 'void' }
  /** เมื่อจบการต่อสู้นี้ ทำ steps */
  | { do: 'atBattleEnd'; steps: Step[] }
  /**
   * กติกา 16 Seal: นำโซลคอร์ของเราไปวางที่ไลฟ์ของเรา (ใส่ใน may(): "สามารถ…ได้")
   * from: self = โซลคอร์บนการ์ดนี้ · reserve = ในรีเสิร์ฟ · any = บนการ์ดนี้หรือรีเสิร์ฟ · โซลคอร์ไม่อยู่ที่นั่น = ไม่เกิดอะไร
   */
  | { do: 'seal'; /** allies = โซลคอร์บนสปิริตของเราตัวไหนก็ได้ (SD35 มิสทรัล-บิท Quick Seal) */ from: 'self' | 'reserve' | 'any' | 'allies'; /** BS29 ภูเขาไฟสวมมงกุฎ: from allies เฉพาะสปิริตที่ตรงตัวกรอง */ filter?: CardFilter }
  /** (engine ใช้ภายใน) กติกา 16 ข้อ 3: ปลด Seal = โซลคอร์ในไลฟ์ของ player สลับที่กับคอร์ปกติ coreId ที่เพิ่งออกจากไลฟ์ไป to */
  | { do: 'unsealSwap'; player: 'p1' | 'p2'; coreId: string; to: 'reserve' | 'trash' }
  /** (engine ใช้ภายใน) BS27 ป่าแห่งสายลม: คอร์ที่ได้ในคอร์สเต็ปนี้ (ยังอยู่ในรีเสิร์ฟ) กลับวอยด์ */
  | { do: 'returnCoresToVoid'; coreIds: string[] }
  /** BS27 อัลติเมท ลีน: ในเทิร์นนี้ การ์ดของเราที่ตรงตัวกรอง ถูกทำลายจากการเทียบ BP = อยู่บนสนามต่อ (ฟื้นสภาพ) */
  | { do: 'bpStayThisTurn'; filter: CardFilter; /** BS28 สุครีพ: ถูกทำลายโดยคู่แข่งทุกทาง (เอฟเฟกต์ด้วย) */ anyWay?: true; /** "สามารถคงอยู่" = ถามเจ้าของการ์ด */ may?: true }
  /** BS27 ดีเฟนส์เนบิวลา: ในเทิร์นนี้ สปิริตของคู่แข่ง 1 ตัว (เลือก) ถือว่าเป็น Lv1 */
  | { do: 'levelOneChosenThisTurn'; filter: CardFilter }
  /** SD13 โซลลีป: ระบุสี 1 สี แล้วเลือกสปิริตของเรา 1 ตัว: ในเทิร์นนี้ถือว่าเป็นสีนั้น (แทนสีเดิม · เจ็มของตัวนั้นเป็นสีนั้นด้วย Q26541–26543 · state.turnColorSet) */
  | { do: 'colorSetChosenThisTurn'; filter: CardFilter; color?: Color }
  /** SD15 แอสเซนชันซีโร่: ในเทิร์นนี้ สปิริตของคู่แข่งกลายเป็น BP0 = เสื่อมสภาพตัวที่กลายเป็น BP0 ทั้งหมด (state.exhaustZeroTurn · ตัวที่ BP0 อยู่ก่อนไม่โดน Q26547) */
  | { do: 'exhaustAtZeroThisTurn' }
  /**
   * Rush ที่ให้ผลต่อเนื่องตลอดการต่อสู้ (ไม่ถูกป้องกัน / ห้ามเบิร์ส): มีผลเฉพาะขณะที่มีเจ็มสีนั้น
   * เจ็มหายก่อนประกาศป้องกัน = ป้องกันได้อีก · เจ็มมาทีหลัง = เริ่มมีผล (ทางการ Q4194 / Q4195 / Q4237)
   * ลงทะเบียนเสมอ (ไม่ต้องอยู่ใน when ของ Rush) → `battle.rushEffects` + `syncRushEffects` (ctx.ts) หลังทุก step / ท้าย action
   */
  | { do: 'battleRushWhile'; color: Color; effect: 'unblockable' | 'noBurst'; by?: 'spirits' | 'ultimates' | 'all'; /** ไม่ถูกป้องกันโดยตัวที่ Lv ไม่เกิน N */ maxLevel?: number; /** จำนวนเจ็มที่ต้องมี (ไม่ระบุ = 1) */ count?: number }
  /** PB13 กราวนด์-ออฟ-โรโร: เริ่มเกมใหม่ (state.restartNow → restartGame ใน game.ts ตอนจะส่งเทิร์น · เอฟเฟกต์อื่นที่รอคิวอยู่ถูกทิ้ง) */
  | { do: 'restartGame' }
  /** SJ13 เดธ-ซิสเซอร์: ในการต่อสู้นี้ คอร์บนสปิริตคู่แข่งที่ถูกทำลายจากการเทียบ BP และคอร์ไลฟ์คู่แข่งที่ลดจากการโจมตีนี้ ไปแทรชของคู่แข่งแทนรีเสิร์ฟ (battle.coresToTrashBy · ไม่ใช่เอฟเฟกต์ที่ลงกับสปิริต Q21820) */
  | { do: 'battleCoresToTrash' }
  /** P13 ผืนแผ่นดินแห่งดาบศักดิ์สิทธิ์ ("เอฟเฟกต์นี้ไม่ซ้อนกัน" ของ trigger): ในการต่อสู้นี้ทำ steps ได้ครั้งเดียวต่อ key (การ์ดชื่อเดียวกันหลายใบ = ครั้งเดียว · การต่อสู้ครั้งถัดไปทำได้อีก) */
  | { do: 'battleOnce'; key: string; steps: Step[] }
  /** P13 ดาร์ก-มิตสึจาราชิ: ในเทิร์นนี้ คู่แข่งใช้ได้เฉพาะการ์ดเมจิคที่มีสีเดียวกับเจ็มบนฟิลด์ของคู่แข่งเอง (state.magicOwnColorsTurn ใน magicBanned) */
  | { do: 'opponentMagicOwnColorsThisTurn' }
  /** P13 แฮมเมอร์เบรก: ในเทิร์นนี้ เอฟเฟกต์ "BP+" ของการ์ดคู่แข่งไม่ทำงาน (state.noBpPlus: BP+ ถาวร / "ในเทิร์นนี้ทั้งหมด" ที่เป็นบวกไม่นับ · step BP+ ที่ทำหลังจากนี้ไม่เกิดผล · BP จากเลเวลและเบรฟยังนับ Q21779–21781) */
  | { do: 'opponentNoBpPlusThisTurn' }
  /** SD13 โบน-แคต: ส่งคอร์ทั้งหมดบนสปิริตที่ใช้เอฟเฟกต์ทำลาย (item.destroyerId) ไปแทรชของเจ้าของ */
  | { do: 'destroyerCoresToTrash' }
  /** BS17 เบียคุ-กาโร: "เมื่อตัดสินผลการต่อสู้" (バトル解決時) = ทำ steps ก่อนเทียบ BP / ไลฟ์ลดของการต่อสู้นี้ */
  | { do: 'atBattleResolve'; steps: Step[] }
  /** BS17 ซาราตี: ในการต่อสู้นี้ เมื่อการโจมตีของการ์ดนี้ทำให้ไลฟ์คู่แข่งลดลง ทำ steps */
  /** SJ16 อัลติเมท ดราโกนิก-ทอรัส: ในการต่อสู้นี้ เมื่อการ์ดนี้ (ผู้โจมตี) ถูกป้องกัน ทำ steps (ครั้งเดียว · ทันทีตอนถูกป้องกัน Q19945) */
  | { do: 'onBattleBlocked'; steps: Step[] }
  | { do: 'onBattleHitLife'; steps: Step[]; /** BS26 สคูลด์: การ์ดต้นเหตุ (subject) แทนการ์ดนี้ */ target?: 'subject' }
  /** BS17 คู-ซี: ในการต่อสู้นี้ ผู้โจมตี (การ์ดนี้) ไม่ถูกป้องกันโดยสปิริต/อัลติเมทที่มี Lv ต่ำกว่าการ์ดนี้ */
  | { do: 'battleUnblockableLowerLevel' }
  /** BS17 เพนตัน / พาวเวอร์ดาวน์: ในเทิร์นนี้ เด็คของเราจะไม่ถูกทิ้ง */
  | { do: 'noMillThisTurn' }
  /** BS17 ออริฮาลคอน โกเล็ม Critical Hit: ในเทิร์นนี้ เมื่อเด็คคู่แข่งถูกทิ้งตั้งแต่ min ใบในครั้งเดียว ส่งคอร์จากไลฟ์คู่แข่ง 1 เม็ดไปรีเสิร์ฟ */
  | { do: 'bigMillLifeThisTurn'; min: number }
  /** BSC03 ทามาโมโนะอิน: ในเทิร์นนี้ การ์ดของเราที่ตรงตัวกรองทั้งหมด จะไม่ถูกป้องกันโดยอัลติเมทของคู่แข่ง */
  | { do: 'unblockableByUltimatesThisTurn'; filter: CardFilter }
  /** BS27 วาลคิรี่: ในเทิร์นนี้ การ์ดของเราที่ตรงตัวกรองจะไม่ถูกสปิริตของคู่แข่งป้องกัน */
  | { do: 'unblockableBySpiritsThisTurn'; filter: CardFilter }
  /**
   * BS27 Poison Blade (กติกา 14): นำการ์ดใบบนสุดเด็คคู่แข่ง count ใบไปวางคว่ำใต้สปิริต/อัลติเมทของคู่แข่ง (เลือกเป้าทีละใบ ต่างเป้าได้)
   * การ์ดที่อยู่ใต้ถูกทิ้งเมื่อการ์ดนั้นออกจากสนาม (leaveField) · ชีลด์กันการเล็งได้ (hits)
   */
  /** BS28 ออร์คัส / เบิร์สเวน่อม: "ให้ Poison Blade ของสปิริตของเรา N ตัวทำงาน" (เลือกทีละตัว ไม่ซ้ำ) */
  | { do: 'allyPoisonBlade'; count: number; exclude?: string[] }
  | { do: 'poisonBlade'; count: number; /** (engine ใช้ภายใน) รวมจำนวนจากเบรฟ (poisonBladeBoost) แล้ว */ boosted?: true }
  /** BS27 ไลท์นิ่งพอยซัน: ทำลายสปิริต/อัลติเมทของคู่แข่งที่ตรงตัวกรอง 1 ตัว แล้วนำการ์ดที่อยู่ใต้ทั้งหมดไปไว้ใต้สปิริต/อัลติเมทอื่นของคู่แข่ง */
  | { do: 'destroyMoveUnder'; filter: CardFilter }
  /** (engine ใช้ภายใน) นำการ์ดเหล่านี้ไปวางใต้สปิริต/อัลติเมทของคู่แข่ง 1 ตัว (เลือก) */
  | { do: 'placeUnderOpponent'; cardIds: string[] }
  /** BS27 บาอารัล: ในเทิร์นนี้ การ์ดของคู่แข่งที่ตรงตัวกรองทั้งหมด (รวมที่ลงมาทีหลัง) Lv คอสต์ +amount */
  | { do: 'levelCostBoostThisTurn'; filter: CardFilter; amount: number }
  /** BS27 เซเว่นธ์ฟอร์ซ: ในเทิร์นนี้ การ์ดของเรา 1 ใบที่ตรงตัวกรอง (เลือก) ถือว่ามีคอสต์ cost */
  | { do: 'costSetChosenThisTurn'; filter: CardFilter; cost: number }
  /** BS17 แรนดอมบอมบ์: ดูการ์ดในมือคู่แข่ง 1 ใบ (เลือกคว่ำหน้า) แล้วทำลายการ์ดคู่แข่งที่ตรงตัวกรองที่มีคอสต์ไม่เกินคอสต์ของการ์ดนั้น 1 ตัว */
  | { do: 'peekOneHandDestroy'; filter: CardFilter }
  /** BS17 ออร์แกนปีกทองคำ: นำใบบนสุดเด็คเรา ไม่เกิน max ใบ ไปวางคว่ำใต้การ์ดนี้ (n: engine ใช้ภายใน = จำนวนที่เลือก) */
  | { do: 'deckToUnder'; max: number; n?: number }
  /** BS19 ดาร์ก ดิโอแมนทิส: สามารถนำคอร์บนสปิริตของเราไม่เกิน max เม็ดไปที่รีเสิร์ฟเรา (เลือกทีละเม็ด เลิกเมื่อไหร่ก็ได้ · คอร์หมด = สูญสลาย) */
  | { do: 'ownCoresToReserveUpTo'; max: number }
  /** BS19 บาร็อค บอร์โดซ์: นำการ์ดในมือเราไม่เกิน max ใบไปวางคว่ำใต้การ์ดนี้ (เลือกทีละใบ เลิกเมื่อไหร่ก็ได้) */
  | { do: 'handToUnder'; max: number }
  /** BS19 บาร็อค บอร์โดซ์: ทิ้งการ์ดใต้การ์ดนี้ (cardId = ใบที่ระบุ) 1 ใบลงแทรชของเจ้าของ · ทิ้งได้ = ทำ then */
  | { do: 'underDiscard'; cardId?: string; then?: Step[] }
  /** (engine ใช้ภายใน) ออร์แกนปีกทองคำ: ทิ้งการ์ดใต้เน็กซัส 1 ใบ เพื่อให้การ์ดที่ U Trigger วางที่แทรชถือว่าคอสต์ +amount */
  | { do: 'underBoost'; nexusId: string; amount: number; source: number }
  /** นำสปิริตนี้กลับขึ้นมือ ถ้าสำเร็จทำ then */
  | { do: 'returnSelfToHand'; then?: Step[] }
  /** สามารถนำการ์ดที่มีเอฟเฟกต์ Burst บนมือเรา 1 ใบไปเซ็ทได้ */
  /**
   * เซ็ทการ์ดที่มีเอฟเฟกต์เบิร์ส "ในมือ" (ไม่รวมการ์ดนอกมือ กติกา 06 Q5)
   * then = ทำต่อเฉพาะเมื่อเซ็ทจริง ("สามารถ X เพื่อ Y": มี then = ต้องเลือก 1 ใบ ไม่มีปุ่มไม่เลือก เพราะเลือกใช้มาแล้วจาก may)
   */
  | { do: 'setBurstFromHand'; then?: Step[]; /** "ในมือ/นอกมือ" */ withShown?: true }
  /** [Catalyze]: สั่งใช้ Soul Burst สีนี้ของเราที่เซ็ทอยู่ (ไม่ต้องรอเงื่อนไข) */
  | { do: 'catalyze'; /** X13 เคย์: เบิร์สที่ถูกสั่งใช้ทำหลังเอฟเฟกต์ทั้งหมดที่รออยู่ตอนนั้น เหมือนเบิร์สปกติ (ทางการ Q18942) · ไม่ระบุ = ต่อจากเอฟเฟกต์นี้ทันที (Catalyze) */ afterAll?: true; /** X13 เคย์: เบิร์สคอสต์ไม่เกินค่านี้ */ maxCost?: number; /** BSC03 บาเซล: เบิร์สใดก็ได้ (ไม่ต้องเป็นโซลเบิร์ส) */ anyBurst?: true; /** ไม่ระบุ = ทุกสี */ color?: Color; /** BS10: สีใดสีหนึ่งในนี้ */ colors?: Color[]; /** BS10 มิโคโตะ: เอฟเฟกต์เลือกเป้า 1 ตัวของเบิร์สนั้น = ทั้งหมดแทน */ allTargets?: true; /** "หลังจากเบิร์สนั้นถูกสั่งใช้": ทำต่อหลังเบิร์สทำงานจบ (subject = เบิร์สนั้น) */ then?: Step[]; /** BS11 สุโอว: เบิร์สที่ชื่อมีคำเหล่านี้ ไลฟ์เราถือว่าเป็น life */ lifeAs?: { names: string[]; life: number }; /** BS12 มิสึรุกิ: นับสปิริตของคู่แข่งที่เบิร์สนั้นทำลาย/ทำให้สูญสลาย ให้ then ใช้ (CountPer burstKills) */ countKills?: true; /** (ภายใน) 2VS2: ใช้เบิร์สของที่นั่งนี้ในทีม (เราเลือกใช้เบิร์สของเพื่อนได้) */ burstSeat?: 0 | 1 }
  /** (engine ใช้ภายใน) ไล่วางการ์ดที่เหลือไว้ใต้สุดเด็คตามลำดับที่เลือก */
  | { do: 'toDeckBottom'; cardIds: string[] }
  /** (engine ใช้ภายใน) การ์ดที่แสดง (ยังอยู่บนสุดเด็ค) เรียงลำดับใหม่บนสุดเด็ค: ใบที่เลือกทีหลังอยู่บนกว่า */
  | { do: 'toDeckTop'; cardIds: string[] }
  /** (engine ใช้ภายใน) วาง Core จากรีเสิร์ฟบนการ์ดที่อัญเชิญไม่จ่ายคอสต์ แล้วนำลงสนาม */
  | {
      do: 'placeCores';
      /** (ใช้กับ noSummon) เบรฟที่ถูกแยกร่างด้วยเอฟเฟกต์: วางคอร์จากการ์ดบนสนามของตัวเองได้ด้วย (Q4356) */
      fieldCores?: true;
      /** (ภายใน) BS30 ชุทรา: จ่ายภาษีอัลติเมทแล้ว */
      ultTaxPaid?: true;
      cardId: string;
      state?: 'refresh' | 'exhausted';
      noSummon?: true;
      asSpirit?: true;
      /** (engine ใช้ภายใน) เบรฟที่อยู่ต่อหลังร่างต้น (id นี้) ออกจากสนาม: ถ้าร่างต้นกำลังโจมตีอยู่ในแฟลชหลังโจมตี เบรฟโจมตีต่อ */
      continuesAttackOf?: string;
      /** (engine ใช้ภายใน) Bunshin: วางเป็นสปิริตร่างแยก (คอร์จากรีเสิร์ฟ ไม่ใช่การอัญเชิญ) */
      clone?: true;
      /** Bunshin: ลำดับของร่างแยกในครั้งนี้ (หน้าเว็บ: ใบคู่แยกออกขวา ใบคี่ออกซ้าย) */
      cloneIndex?: number;
      /** (engine ใช้ภายใน) จ่ายคอสต์เพิ่มของสิงโตควันม่วงแล้ว */
      taxPaid?: true;
      /** (engine ใช้ภายใน) เบรฟคงอยู่ (noSummon) ที่ร่างต้นอยู่ในสถานะรอ: วางคอร์บนร่างต้นนั้นได้ด้วย (นอกจากรีเสิร์ฟ) */
      fromHost?: string;
      /** (engine ใช้ภายใน) ถามทิ้งเด็คลดคอสต์ (สิงโตควันม่วง) แล้ว */
      millAsked?: true;
      /** เอฟเฟกต์ [เมื่อสปิริตนี้ถูกอัญเชิญ] ของการ์ดนี้ไม่ทำงาน */
      noTriggers?: true;
      /** (engine ใช้ภายใน) อัญเชิญหลายใบในเอฟเฟกต์เดียว (ทีละใบ) = batch เดียวกัน: "เมื่อสปิริตของเราถูกอัญเชิญ" ทำงานครั้งเดียว */
      batch?: number;
      /** อัญเชิญโดยไม่สนเงื่อนไขอัญเชิญ (ปกติอัลติเมทที่อัญเชิญด้วยเอฟเฟกต์ต้องผ่านเงื่อนไขอัญเชิญ: เจ้าของโปรเจกต์กำหนด) */
      ignoreCondition?: true;
      /** (engine ใช้ภายใน) BS15 ดังกาโร: ถามแล้วว่าจะใช้คอร์จากวอยด์ไหม / วางคอร์จากวอยด์ 1 เม็ดแทนรีเสิร์ฟ */
      voidAsked?: true;
      fromVoid?: true;
      /** (engine ใช้ภายใน) BS27: จ่ายคอสต์เดิมแล้ว (payForSummon) / ถือว่าจ่ายแล้ว (ออเรลิอุส) = paidOriginalCost */
      paidOriginal?: true;
    }
  /** (engine ใช้ภายใน) Brave ที่อัญเชิญด้วยเอฟเฟกต์: เลือกสปิริตที่จะรวมร่าง หรือไม่เลือก = ลงเป็นสปิริต */
  | { do: 'braveOrSpirit'; cardId: string; /** BSC04 ไดอาน่า-เฟลอร์ X: ลงเป็นสปิริตไม่ได้ (ต้องรวมร่าง) */ noSpirit?: true }
  /**
   * (ภายใน engine) ร่างต้นออกจากสนาม: เบรฟจะคงอยู่ไหม (กติกา 04 ข้อ 2) · ไม่คงอยู่ = ตามร่างต้นไปที่เดียวกัน (`to`: ไม่มี = แทรช เช่น ถูกแยกด้วยเอฟเฟกต์)
   * รีเสิร์ฟไม่พอ Lv1 / ถูกห้ามคงอยู่ = ตามร่างต้นไปเลย ไม่ถาม
   */
  | { do: 'braveFate'; cardId: string; state: 'refresh' | 'exhausted'; /** ถูกแยกร่างด้วยเอฟเฟกต์ (separateBrave): วางคอร์จากการ์ดบนสนามของตัวเองได้ด้วย ไม่ใช่แค่รีเสิร์ฟ (ทางการ Q4356) */ separated?: true; continuesAttackOf?: string; to?: BraveDest; /** ร่างต้นอยู่ในสถานะรอ: วางคอร์จากร่างต้นนี้ได้ด้วย */ fromHost?: string }
  /** (ภายใน engine) ผู้โจมตีที่รวมร่างหายไปกลางการต่อสู้ แล้วเบรฟอยู่ต่อตั้งแต่ 2 ใบ: เจ้าของเลือกเบรฟ 1 ใบที่ต่อสู้ต่อ (Q&A ทางการ Q3321 / Q31125) */
  | { do: 'pickContinuingAttacker'; host: string }
  /** (ภายใน) 2VS2: step ถัดไปทำกับโซนส่วนตัวของคู่แข่งที่นั่งนี้ (null = จบ) · กติกา 15 ข้อ 8 */
  | { do: 'oppSeat'; seat: 0 | 1 | null }
  /** (ภายใน) 2VS2: step ถัดไปทำในฐานะที่นั่งนี้ของทีมเรา (เจ้าของเอฟเฟกต์เลือกให้เพื่อนจั่ว) · null = กลับเป็นที่นั่งเดิม */
  | { do: 'selfSeat'; seat: 0 | 1 | null }
  /** (ภายใน engine) เบรฟที่ไม่คงอยู่: ไปที่เดียวกับร่างต้น (ไม่มี `to` = แทรช) */
  | { do: 'braveTrash'; cardId: string; to?: BraveDest }
  /**
   * ผู้ควบคุมเลือก 1 ตัวเลือก (if = ถามเฉพาะเมื่อเงื่อนไขเป็นจริง)
   * options[].if = ตัวเลือกนี้เลือกได้เฉพาะเมื่อเงื่อนไขเป็นจริง ("สามารถ X เพื่อ Y": ต้องทำได้ทั้งสองท่อน)
   * ถ้าเหลือแต่ตัวเลือกที่ไม่ทำอะไร = ไม่ถาม
   */
  | { do: 'chooseOne'; options: { label: string; steps: Step[]; if?: Condition }[]; if?: Condition; /** BS22 ดรีมมิ่งบัตเตอร์ฟลาย: คู่แข่งเป็นผู้เลือก (เอฟเฟกต์ยังเป็นของเรา) */ byOpponent?: true; /** คำถามของแผงตัวเลือก (ไม่ระบุ = "เลือก 1 อย่าง") */ prompt?: string; /** BS23 เพอร์ซิอุส: ทำซ้ำตามจำนวนนี้ (ถามทีละครั้ง) */ per?: CountPer }
  // ---------------- BS05
  /** ถ้าการ์ดที่ returnFromTrash ล่าสุดของเอฟเฟกต์นี้นำขึ้นมือตรงตัวกรอง: ทำ steps */
  | { do: 'ifReturned'; filter: CardFilter; steps: Step[] }
  /** ในเทิร์นนี้ เลือกการ์ดของคู่แข่งที่ตรงตัวกรอง count ตัว: โจมตี/ป้องกันไม่ได้ */
  | { do: 'disableChosenOpponent'; filter: CardFilter; count?: number; countPerAllyFamily?: string; if?: Condition; dispersed?: true; per?: CountPer; /** BS15 คานาบูน: ป้องกันไม่ได้อย่างเดียว (ยังโจมตีได้) */ blockOnly?: true; /** BS04 เกียวเทน: โจมตีไม่ได้อย่างเดียว (ยังป้องกันได้) */ attackOnly?: true }
  /** อัญเชิญไม่จ่ายคอสต์: subject = การ์ดต้นเหตุ (เช่น การ์ดสปิริตที่ใช้เป็นเมจิค) / self = การ์ดนี้ (ในแทรช) */
  | { do: 'summonCardFree'; which: 'subject' | 'self'; /** "เมื่อเป็นเช่นนั้น": ทำต่อเมื่ออัญเชิญสำเร็จ */ then?: Step[]; /** BS32-PCP02 ขุนศึกคืนชีพ: การ์ดต้องตรงตัวกรอง */ filter?: CardFilter; /** เอฟเฟกต์ [เมื่อสปิริตนี้ถูกอัญเชิญ] ไม่ทำงาน */ noTriggers?: true }
  /** สามารถทิ้งการ์ดในมือเราได้ไม่เกิน max ใบ (จำจำนวนไว้ใช้กับ removeCoresPerDiscarded) */
  | { do: 'discardUpTo'; max: number; filter?: CardFilter }
  /** ส่งคอร์ 1 เม็ดบนสปิริตคู่แข่ง ต่อการ์ดที่ discardUpTo ทิ้งไป 1 ใบ */
  | { do: 'removeCoresPerDiscarded'; to: 'reserve' | 'trash'; /** เป้าเดียว (ดู removeOpponentCores.oneTarget) */ oneTarget?: true }
  /** อัญเชิญไม่จ่ายคอสต์การ์ดในแทรชเรากี่ใบก็ได้ คอสต์รวม (คอสต์ในแทรช) ไม่เกิน budget */
  | { do: 'summonFromTrashBudget'; filter: CardFilter; budget: number; /** BS28 อิชู-บาลัม: [เมื่อสปิริต/เบรฟนี้ถูกอัญเชิญ] ไม่ทำงาน */ noTriggers?: true }
  /** ในการต่อสู้นี้: สปิริตคู่แข่งที่ฟื้นสภาพป้องกันไม่ได้ ที่เสื่อมสภาพป้องกันได้ และฟื้นสภาพเมื่อป้องกัน */
  | { do: 'battleExhaustedBlock' }
  /** BS35 Soar: ในการต่อสู้นี้คู่แข่งสั่งป้องกันด้วยตัวที่เสื่อมสภาพได้ด้วย */
  | { do: 'battleAllowExhaustedBlock' }
  /** เมื่อจบการต่อสู้นี้ ถ้าเงื่อนไขเป็นจริง (ตรวจตอนจบ) จบ Attack Step */
  | { do: 'endAttackStepIfAfterBattle'; if: Condition }
  /** นำการ์ดต้นเหตุ (เมจิคที่ใช้แล้ว) จากแทรชไปวางแสดงนอกมือ */
  | { do: 'showSubjectFromTrash' }
  /** สามารถนำการ์ดที่วางแสดงนอกมือที่มีเอฟเฟกต์ Burst 1 ใบไปเซ็ทได้ */
  | { do: 'setBurstFromShown' }
  /** เลือก 1 สี แล้วนำการ์ดที่ตรงตัวกรองสีนั้นทั้งหมดในแทรชเรากลับขึ้นมือ */
  | { do: 'returnAllChosenColor'; filter: CardFilter; if?: Condition }
  /** นำการ์ดในแทรชเราที่ตรงตัวกรองทั้งหมดกลับขึ้นมือ */
  | { do: 'returnAllFromTrash'; filter: CardFilter }
  /** ในการต่อสู้นี้ ผู้โจมตี (สปิริตนี้) ไม่ถูกป้องกันโดยสปิริตคู่แข่งที่คอสต์ไม่เกินคอสต์ของสปิริตนี้ */
  | { do: 'unblockableByCostAtMostSelf' }
  /** BS30 เกล-ฟีนิกซ์ Z (Thunder Soar): สปิริตนี้ไม่ถูกป้องกันโดยสปิริต/อัลติเมทที่มีคอร์ไม่เกินจำนวนคอร์บนสปิริตนี้ */
  | { do: 'unblockableByCoresAtMostSelf' }
  /** BS30 อีกแลนซ์: ส่งคอร์ในรีเสิร์ฟ/แทรชของเรา N เม็ดไปวอยด์ (รีเสิร์ฟก่อน · คอร์ปกติก่อน) */
  | { do: 'ownReserveTrashToVoid'; count: number }
  /** ในการต่อสู้นี้ คู่แข่งจะป้องกันได้ต้องส่งคอร์รีเสิร์ฟ N เม็ดลงแทรช */
  | { do: 'blockTax'; /** BS22 ซานเด-มิลเลียน: ฝ่ายป้องกันต้องทำลายสปิริตของตัวเอง 1 ตัว (ไม่ใช่ตัวที่ป้องกัน) */ destroyOwn?: true; /** BS25 ซันเดะ-มิลเลียน: ฝ่ายป้องกันต้องทำลายสปิริต/อัลติเมทรวมร่างของตัวเอง 1 ตัวก่อนป้องกัน */ destroyBraved?: true; /** BS26 มุคุโระ: การ์ดที่ทิ้ง (discard) ต้องตรงตัวกรอง */ discardFilter?: CardFilter; /** BS26 ควีนไนท์แมร์: ส่งคอร์ไลฟ์ N เม็ดไปรีเสิร์ฟ */ lifeToReserve?: number; /** ควีนไนท์แมร์ "ในเอฟเฟกต์นี้ คู่แข่งสั่งใช้เบิร์สไม่ได้" · ไม่ใส่ = ไลฟ์ที่จ่ายเปิดเบิร์ส "หลังจากเสียไลฟ์" ได้ (เทียมาโด Divine Strike) */ noBurst?: true; /** BS26: ภาษีเฉพาะการป้องกันด้วยอัลติเมท */ ultimatesOnly?: true; /** BS30 เทียมาโด Divine Strike: คอร์ไลฟ์ไปวอยด์แทนรีเสิร์ฟ (ใช้คู่กับ lifeToReserve) */ lifeToVoid?: true; reserveToTrash: number; /** ทิ้งการ์ดบนมือแทน (อาคิตะ-ด็อก) */ discard?: number; /** BSC02 มิเรีย: ส่งคอร์บนฟิลด์ของตัวเอง (สนาม/รีเสิร์ฟ) N เม็ดไปแทรช */ fieldToTrash?: number; /** SD34 บาสคาร์ล: ส่งคอร์ N เม็ดจากสปิริตของตัวเอง 1 ตัวไปแทรช */ spiritCoresToTrash?: number; /** BS28 ชามีราม: คอร์ทั้งหมดของสปิริตของตัวเอง 1 ตัว (ต้องมีอย่างน้อย 1 เม็ด) */ spiritAllCores?: true; /** BSC06 โนโคกิริ: เสื่อมสภาพสปิริตของตัวเอง N ตัว (ไม่ใช่ตัวที่ป้องกัน) */ exhaustOwn?: number }
  /** ทำลายเบรฟที่ให้เอฟเฟกต์นี้ (รวมร่างอยู่) ถ้าทำได้ ทำ then */
  | { do: 'destroySourceBrave'; then?: Step[] }
  /** ถ้า debuff ของเอฟเฟกต์นี้ทำให้สปิริตคู่แข่งกลายเป็น BP0 เป็นตัวแรกของเทิร์น: ทำ steps */
  | { do: 'ifFirstZeroBp'; steps: Step[] }
  /** นำคอร์รีเสิร์ฟเรา N เม็ดไปวางที่ไลฟ์เรา */
  | { do: 'reserveToLife'; count: number; /** X13 เมจิคัลแฮมเมอร์: รีเสิร์ฟ → ไลฟ์ของคู่แข่ง */ opponent?: true }
  /** X13 วัลฮาแลนซ์-เลโอ: เลือกสปิริตของเราที่ฟื้นสภาพและตรงตัวกรอง (ไม่ใช่การ์ดนี้) เสื่อมสภาพ แล้วการ์ดนี้ BP+ เท่า BP ของตัวนั้นจนจบการต่อสู้ */
  | { do: 'exhaustOwnForBp'; filter: CardFilter }
  /** X13 เคย์: เลือกสปิริตของเรากลับใต้สุดเด็ค แล้วสั่งใช้เบิร์สที่เซ็ทของเราที่คอสต์ไม่เกินคอสต์ตัวนั้นและมีสีตรงกัน โดยไม่สนเงื่อนไข (เลือกได้เฉพาะตัวที่ทำให้สั่งใช้ได้ Q18939 / Q18940) */
  | { do: 'returnOwnForBurst' }
  /** ในการต่อสู้นี้ สปิริตนี้ถือว่าไร้สี */
  | { do: 'battleColorless'; /** BS29 ออลดา-กรานาทอส: ผู้โจมตีคือ subject (ไม่ใช่การ์ดนี้) */ subject?: true }
  /** นำคอร์ 1 เม็ดบนสปิริตคู่แข่งไปวางบนสปิริตตัวอื่นของคู่แข่ง (fromId: engine ใช้ภายใน) */
  /** then = ทำต่อเมื่อย้ายคอร์ได้จริง (มุราซาเมะ "สามารถ…ย้ายคอร์, เพื่อจั่ว" · ย้ายไม่ได้ = ไม่จั่ว) */
  | { do: 'moveOpponentCore'; fromId?: string; then?: Step[] }
  /** ในเทิร์นนี้ สปิริต/เน็กซัสของคู่แข่งทั้งหมดสูญเสียเอฟเฟกต์ทั้งหมด */
  | { do: 'negateOpponentsThisTurn'; /** BS23 ไทรเวฟ: จนจบการต่อสู้นี้ (สปิริต/เบรฟ/เน็กซัสของคู่แข่ง) */ battle?: true }
  /** นำ Soul Core บนการ์ดนี้ไปวางบนสปิริตเรา 1 ตัว (เลือก) */
  | {
      do: 'soulToAlly';
      /** self = Soul Core บนสปิริตนี้ (เบรฟที่ให้เอฟเฟกต์: ผู้รวมร่าง) แทนการ์ดเจ้าของเอฟเฟกต์ */
      from?: 'self';
      /** ฟื้นสภาพสปิริตที่รับ Soul Core */
      refresh?: true;
      /** หลังวางสำเร็จ ทำต่อ */
      then?: Step[];
    }
  /** ถ้าเอฟเฟกต์นี้ทำให้การ์ดของคู่แข่งสูญสลาย: ทำ steps */
  | { do: 'ifDepleted'; steps: Step[] }
  /** ในเทิร์นนี้ สปิริต/อัลติเมทที่มีเจ็มตั้งแต่ minSymbols เม็ดถือว่ามีเจ็ม 0 */
  | { do: 'symbolsZeroThisTurn'; minSymbols: number }
  /** สามารถทำลายสปิริตเรากี่ตัวก็ได้ แล้วนำการ์ดในแทรชที่ตรงตัวกรองกลับขึ้นมือ ต่อจำนวนที่ทำลาย (count: engine ใช้ภายใน) */
  | { do: 'destroyOwnForReturn'; filter: CardFilter; /** PB13 เพกาซีโอเน-คัสตอม: ต่อจำนวนที่ทำลาย ทำ step นี้แทนการนำการ์ดในแทรชกลับขึ้นมือ */ each?: Step; count?: number; /** (engine ใช้ภายใน) ตัวที่เอฟเฟกต์นี้ทำลาย: นำกลับขึ้นมือไม่ได้ (Q25428) */ destroyed?: string[] }
  // ---------------- BS06
  /** นำการ์ดของเรา 1 ใบที่ตรงตัวกรองกลับขึ้นมือ (บังคับถ้ามี) other = ไม่ใช่สปิริตนี้ */
  | { do: 'returnOwnToHand'; filter: CardFilter; other?: true } /* ตั้ง chosenId = การ์ดที่นำกลับ */
  /** สามารถย้าย Soul Core บนสปิริตของเรา ไปวางบนสปิริตอื่นของเรา (fromId: engine ใช้ภายใน) */
  | { do: 'moveAllySoul'; /** SJ16 กัปปะ คาวาอิทาโร่: ทำต่อเมื่อย้ายจากสปิริตได้จริง ("เมื่อทำเช่นนั้น") */ then?: Step[]; fromId?: string; /** ย้ายจากสปิริตที่ตรงตัวกรองเท่านั้น */ filter?: CardFilter; /** BSC22 กีก้า: ย้ายจากรีเสิร์ฟได้ด้วย (fromId 'reserve') */ withReserve?: true; /** BSC22 กีก้า: วางบนเน็กซัสของเราได้ด้วย */ toNexus?: true; /** (engine ใช้ภายใน) ถามแหล่งแล้ว */ asked?: true }
  /** สามารถนำสปิริตของเราที่ตรงตัวกรอง 1 ตัวไปเซ็ทเบิร์ส */
  | { do: 'setBurstFromField'; filter: CardFilter; /** BS27 อินุวัชเชอร์: เซ็ทสปิริตนี้เอง (ไม่ถาม) · ทำสำเร็จ = ทำ then */ self?: true; then?: Step[] }
  /** BS27 โซนิควอสป์-เอ: ระบุประเภทการ์ด 1 ประเภท แล้วนำการ์ดประเภทนั้นทั้งหมดในแทรชของผู้เล่นทุกคนออกจากเกม (type = engine ใช้ภายใน หลังเลือก) */
  | { do: 'exileTrashType'; type?: 'spirit' | 'ultimate' | 'brave' | 'nexus' | 'magic' }
  /** ในการต่อสู้นี้ สปิริตนี้ไม่รับผลเอฟเฟกต์ของการ์ดประเภทเหล่านี้ของคู่แข่ง */
  | { do: 'battleImmune'; types: CardType[] }
  /** ในการต่อสู้นี้ สปิริตต้นเหตุ (ที่โจมตี) ไม่ถูกป้องกันโดยสปิริตของคู่แข่งที่มี BP ไม่เกินสปิริตนั้น */
  | { do: 'unblockableByBpAtMostSubject' }
  /** ถ้าเอฟเฟกต์นี้เสื่อมสภาพสปิริตคู่แข่งได้ตั้งแต่ n ตัว: ทำ steps */
  | { do: 'ifExhaustedAtLeast'; n: number; steps: Step[] }
  /** นำ Soul Core ในแทรชเรามาวางบนสปิริตนี้ เมื่อเป็นเช่นนั้น ทำ then */
  | { do: 'soulFromTrashToSelf'; then?: Step[] }
  /** เสื่อมสภาพสปิริต/อัลติเมทของคู่แข่งกี่ตัวก็ได้ คอสต์รวมไม่เกิน maxTotal */
  | { do: 'exhaustOpponentTotalCost'; maxTotal: number; /** (engine ใช้ภายใน) เลือกครบแล้ว ไม่ถามต่อ */ final?: true }
  /** (เบรฟที่ให้เอฟเฟกต์) สามารถนำเบรฟนี้ไปรวมร่างกับสปิริตของเราใบอื่นที่รวมร่างได้ */
  | { do: 'moveSourceBrave' }
  /** สามารถเลือกสปิริตของคู่แข่ง 1 ตัว: ตัวนั้นต้องโจมตีมาที่สปิริตนี้เป็นใบแรกสุดของสเต็ป ถ้าทำได้ */
  | { do: 'forceAttackChosen'; /** BS16 ซันสโตน ดรากูน: "สปิริตนั้นต้องโจมตีถ้าทำได้" (ไม่ต้องโจมตีมาที่สปิริตนี้) */ noHolder?: true; /** BS27 ดริลลาสมอส: เลือกกี่ตัวก็ได้ ในเทิร์นนี้ทุกตัวต้องโจมตีถ้าทำได้ (ไม่บังคับลำดับ) · picked = engine ใช้ภายใน */ any?: true; picked?: string[] }
  /** ในเทิร์นนี้ ไลฟ์เราไม่ได้รับความเสียหายจากการโจมตีของสปิริต/อัลติเมทคอสต์ตั้งแต่ minCost */
  | { do: 'lifeShieldThisTurn'; /** SD23 เบิร์สสแนป: เฉพาะคอสต์เหล่านี้ */ costs?: number[]; /** BS26 แอนตี้เบรฟแบริเออร์: เฉพาะสปิริตรวมร่าง */ braved?: true; minCost?: number; /** BSC01 เบิร์สต์แบริเออร์: การโจมตีของสปิริตคอสต์ไม่เกิน N (อัลติเมทไม่นับ) */ maxCost?: number; spiritsOnly?: true; /** SD24 มัสเซิลวอลล์: เฉพาะผู้โจมตีที่อยู่ในรูปแบบฟื้นสภาพ */ refreshedOnly?: true; /** BS27 ดรีมแบริเออร์: ไลฟ์ของเราไม่ลดลงทุกกรณี (โจมตี + เอฟเฟกต์) */ all?: true; /** BS27 พอยซันเบรธ: เฉพาะผู้โจมตีที่มีคอร์ไม่เกิน N เม็ด */ maxAttackerCores?: number }
  /** (engine ใช้ภายใน) Kagemusha: จดว่าการ์ดนี้ถูกอัญเชิญแล้ว เอฟเฟกต์ที่เล็งอยู่ต้องเล็งการ์ดนี้แทน */
  | { do: 'kageSet'; cardId: string }
  // ---------------- BS07
  /** (เมจิคไทป์เพลง) นำการ์ดเมจิคนี้ไปวางบนฟิลด์เรา แทนลงแทรช */
  | { do: 'placeThisSong' }
  /** นำการ์ดเมจิคไทป์ [เพลง] ในมือเรา 1 ใบไปวางบนฟิลด์เรา */
  | { do: 'songFromHand' }
  /** ทิ้งการ์ดเมจิคไทป์ [เพลง] บนฟิลด์เรา (opponent = ของคู่แข่ง) 1 ใบ */
  | { do: 'songToTrash'; opponent?: true }
  /** BSC04 เซน่า-ริวมิน: นำคอร์ทั้งหมดในแทรชเราไปวางบนสปิริตของเราได้ตามใจชอบ (left: engine ใช้ภายใน) */
  | {
      do: 'trashCoresSpread';
      left?: number;
      /** BS26 ริวแมน แฟนตาซิสต้า: วางได้เฉพาะการ์ดของเราที่ตรงตัวกรอง */
      filter?: CardFilter;
      /** BS28 เซย์ริวบิ: วางบนการ์ดใดก็ได้ของเราในสนาม (รวมเน็กซัส) หรือรีเสิร์ฟของเรา (ตัวเลือก pile:reserve:<เรา>) */
      anywhere?: true;
      /** BS35 บุเกชะ-ดราก้อน: "ได้ตามต้องการ" = ถามจำนวนก่อน (0 ถึงทั้งหมด) */
      upTo?: true;
      /** BS35 บุเกชะ-ดราก้อน: การ์ดนี้ได้รับคอร์จากเอฟเฟกต์นี้ = ทำต่อ */
      ifSelfGot?: Step[];
    }
  /** BSC04 คอสตูมเชนจ์: แยกเบรฟ 1 ใบออกจากสปิริตรวมร่างของเรา 1 ตัว (เบรฟอยู่ต่อเป็นสปิริต/ลงแทรชตามกติกา 04) */
  | { do: 'separateOwnBrave' }
  /** BSC04 ไดอาน่า-เฟลอร์: นำการ์ดนี้กลับไปไว้ใต้สุดเด็ค */
  | { do: 'selfToDeckBottom' }
  /** (engine ใช้ภายใน) แยกเบรฟใบนี้ */
  | { do: 'separateBraveId'; braveId: string; /** (อิมาจินเบรฟรวมร่าง 2 ตัว) แยกออกจากผู้รวมร่างตัวนี้ */ hostId?: string }
  /** BSC04 ดีว่าซิมโฟนี: แยกเบรฟทั้งหมดออกจากสปิริต/อัลติเมทรวมร่างของคู่แข่ง 1 ตัว (คู่แข่งจัดคอร์เอง) */
  | { do: 'separateOpponentBraves'; /** BS35 ทาชิงิ: แยกเบรฟ 1 ใบ (เลือกเบรฟ) แทนทั้งหมดของผู้รวมร่าง 1 ตัว */ one?: true }
  /** BSC04 คอสตูมเชนจ์: สามารถอัญเชิญไม่จ่ายคอสต์การ์ดเบรฟในมือเรา (filter) รวมร่างกับสปิริตของเรา (host) โดยตรง (braveId: engine ใช้ภายใน) */
  | {
      do: 'braveFromHandOnto';
      filter: CardFilter;
      /** ผู้รวมร่าง: ตัวกรองที่มี types 'ultimate' = เลือกอัลติเมทได้ */
      host: CardFilter;
      braveId?: string;
      /** BS24 Giant Draw Blade: รวมร่างกับการ์ดนี้เท่านั้น (อัลติเมทได้) */
      ontoSelf?: true;
      /** X13 ซอร์ดเดสทินี: เลือกสปิริตของเราที่กำลังต่อสู้ (host) ก่อน ตัวนั้นรวมร่างได้เพิ่ม 1 ใบในการต่อสู้นี้ แล้วรวมร่างกับตัวนั้น */
      battleHost?: true;
      /** (engine ใช้ภายใน) ผู้รวมร่างที่เลือกไว้แล้ว */
      onlyHost?: string;
      /** X13 ซอร์ดเดสทินี: เอฟเฟกต์ "เมื่อเบรฟนี้ถูกอัญเชิญ" ไม่ทำงาน */
      noTriggers?: true;
      /** X13 ซอร์ดเดสทินี: เบรฟคงอยู่บนฟิลด์ไม่ได้ ถูกทำลายเมื่อจบการต่อสู้ (battle.tempBraves) */
      tempBattle?: true;
      /** BS25 เบิร์นนิ่งซอร์ด: จ่ายคอสต์ตามปกติ (ไม่ระบุ = ไม่จ่ายคอสต์) */
      pay?: true;
      /** (engine ใช้ภายใน) ผู้รวมร่างที่เลือกแล้ว */
      hostId?: string;
      /** ทำต่อเมื่อรวมร่างสำเร็จ (chosenId = ผู้รวมร่าง) */
      then?: Step[];
    }
  /** BS24 มาร์สบริงเกอร์: เมื่อจบเทิร์นนี้ ฟื้นสภาพอัลติเมทของเรา 3 ตัว แล้วทำแอทแท็คสเต็ป + เอนด์สเต็ปอีกครั้งได้ */
  | { do: 'turnEndExtraAttack' }
  /** (engine ใช้ภายใน) จดว่าความสามารถของเบรฟนี้ใช้แล้วในเทิร์นนี้ */
  | { do: 'markBraveUsed'; braveId: string; source: number }
  /** (engine ใช้ภายใน) เลือกทำแอทแท็คสเต็ป + เอนด์สเต็ปอีกครั้ง */
  | { do: 'extraAttackEndSteps' }
  /** นำการ์ดเมจิคไทป์ [เพลง] จากแทรชหรือบนฟิลด์เรา 1 ใบกลับขึ้นมือ */
  | { do: 'songToHand'; /** BSC05 โซเนีย X: เฉพาะเพลงบนฟิลด์ */ fieldOnly?: true }
  /** My Unit: นำสปิริตเผ่า [ดีว่า] ที่ฟื้นสภาพของเรา count ตัวมาวางชิดสปิริตนี้ */
  | { do: 'myUnit'; count: number; /** (engine ใช้ภายใน) ที่เลือกแล้ว */ picked?: string[] }
  /** ทำลายสปิริตนี้ */
  | { do: 'destroySelf' }
  /** (engine ใช้ภายใน) On Stage: สปิริตกลับไปใต้สุดเด็ค (หรือเสื่อมสภาพแทน: รีเซ่-โครมเวล) */
  | { do: 'onStageLeave'; cardId: string; keyword: boolean; /** (ตัดสินแล้ว) เสื่อมสภาพแทนกลับใต้เด็ค */ exhaust?: boolean; }
  /** (engine ใช้ภายใน) ถ้าการ์ดนี้อยู่บนสนาม ทำ steps ("เมื่อเป็นเช่นนั้น" หลังอัญเชิญ) */
  | { do: 'ifOnField'; cardId: string; steps: Step[] }
  /** (engine ใช้ภายใน) BS26 Trigger Counter: ถามเจ้าของเด็คที่ U Trigger ฮิต / ใช้การ์ดที่เลือก / จ่ายคอสต์เมจิค */
  | { do: 'triggerCounterAsk' }
  /** (engine ใช้ภายใน) BS26: ผลฮิตของ U Trigger (guarded = Trigger Counter ทำให้เป็น Guard แล้ว: ไม่ทำผลฮิต) */
  | { do: 'uTriggerHitGate'; steps: Step[]; guarded?: true; /** อัลติเมทอยู่บนสนามตอน U Trigger ฮิต: ออกจากสนามก่อนผลฮิต (Trigger Counter ทำลาย/นำกลับ) = ผลฮิตไม่เกิด (กติกา 05) */ fieldBound?: true; /** BS26 อิลลูชันมิเรอร์: "คู่แข่ง" ในผลฮิตเปลี่ยนเป็น "เรา" */ mirrored?: true }
  /** BS26 อิลลูชันมิเรอร์ (Trigger Counter): ผลฮิตที่รออยู่ "คู่แข่ง" → "เรา" (ของเจ้าของอัลติเมท) */
  | { do: 'mirrorUTriggerHit' }
  /** (engine ใช้ภายใน) จบช่วงที่สลับ "คู่แข่ง" เป็น "เรา" */
  | { do: 'mirrorEnd' }
  /** (engine ใช้ภายใน) BS26 เนินโซลูจ: ถามเจ้าของการ์ดที่กำลังจะสูญสลาย / ผลของแต่ละตัวเลือก */
  | { do: 'askDepletionSave'; cardId: string; level: number; hadSoul: boolean; srcId: string; source: number; /** P14 เบทเรเยอร์-เดมอน: จ่ายด้วยการทิ้งการ์ดในมือ (คอร์จากวอยด์ อยู่ต่อแบบเสื่อมสภาพ) */ discardVoid?: true }
  | { do: 'depletionDiscardSave'; cardId: string; srcId: string; source: number }
  | { do: 'depletionLifeSave'; cardId: string; srcId: string; source: number }
  | { do: 'depleteHeld'; cardId: string; level: number; hadSoul: boolean }
  /** BS26 เคทอส: ถือว่าไม่ถูกป้องกัน (ไม่เทียบ BP) */
  | { do: 'treatAsUnblocked' }
  /** BS26 เบรฟอาร์โก: Summon Bolt ของผู้รวมร่างทำงานโดยไม่ทำลายสปิริตนี้ (ใช้ step อัญเชิญจาก Summon Bolt ของผู้รวมร่าง) */
  | { do: 'summonBoltNoDestroy' }
  /** BS26 เอ็ดเวิร์ด: ในเทิร์นนี้ คู่แข่งใช้การ์ดในมือที่มีสีเดียวกับการ์ดที่เอฟเฟกต์นี้เพิ่งทิ้งจากเด็คคู่แข่งไม่ได้ */
  | { do: 'opponentHandColorBanMilled' }
  /** BS26 อิมแพคโรอาร์: ทำลายอัลติเมทของคู่แข่งที่กำลังต่อสู้ ถ้าคอสต์ไม่เกิน (คอสต์ของการ์ดที่ U Trigger ฮิต + plus) */
  | { do: 'destroyBattlingUltByHitCost'; plus: number }
  /** BS26 เชนจ์ลิง: ในการต่อสู้นี้ ฝั่งเราเทียบ BP ด้วยอัลติเมทของเราที่เลือกแทน */
  | { do: 'battleBpSubstitute' }
  /** BS26 วาร์โกเบรฟ: ส่งคอร์บนสปิริตของเรา 1 เม็ดไปแทรชของเรา */
  | { do: 'ownSpiritCoreToTrash'; /** SD34 บาสคาร์ล: ส่งคอร์ N เม็ดจากสปิริตตัวเดียว (ไม่ระบุ = 1) */ n?: number; /** BS28 ชามีราม: คอร์ทั้งหมดของสปิริตตัวนั้น */ all?: true; /** (engine ใช้ภายใน) ภาษีป้องกัน: เลือกได้เฉพาะตัวเหล่านี้ (ไม่รวมตัวที่ไม่รับผลเอฟเฟกต์ของการ์ดต้นเหตุ) */ onlyIds?: string[] }
  /** BS26 ฟ็อกซ์สตาร์ / ไฮเพรสเชอร์ (Trigger Counter): ถ้าการ์ดที่ฮิตตรงตัวกรอง = ถือว่า Guard */
  | { do: 'guardUTriggerIf'; filter: CardFilter; /** BS30 เคนทอรอส-โกเลม: Guard ได้ = ทิ้งเด็คคู่แข่งเท่าคอสต์ของอัลติเมทที่ใช้ U Trigger */ millPerUltCost?: true; /** BS30 แอนโดรเมดา: Guard ได้ = ทำต่อ */ then?: Step[] }
  /** BS27 บุลเล็ตไฟร์ (Trigger Counter): นำการ์ดที่ฮิต (การ์ดของเราที่ U Trigger วางที่แทรช) ขึ้นมือ */
  | { do: 'uTriggerHitToHand' }
  /** BS26 ไฮเพรสเชอร์: การ์ดคู่แข่งที่ตรงตัวกรอง 1 ใบ ฟื้นสภาพไม่ได้ทุกทางจนถึงตอนเริ่มแอทแท็คสเต็ปครั้งถัดไปของเจ้าของ */
  | { do: 'lockRefreshOpponent'; filter: CardFilter }
  /** BS26 อีเกรต: ในการต่อสู้นี้ [เอฟเฟกต์เสื่อมสภาพคู่แข่ง] ของการ์ดนี้เลือกอัลติเมทได้ */
  | { do: 'exhaustUltimateBattle' }
  /** BS26 บอเรียสวูล์ฟ: ดูใบบนสุดเด็คคู่แข่ง */
  | { do: 'peekOpponentDeckTop' }
  /** BS26 ทุ่งหญ้าอัลบา: เปิดใบบนสุดเด็ค ถ้าเป็นการ์ดสปิริต/เบรฟคอสต์ต่ำกว่าการ์ดต้นเหตุ อัญเชิญได้ (จ่ายคอสต์) ไม่งั้นทิ้ง */
  | { do: 'revealTopSummonBelowSubject' }
  /** (engine ใช้ภายใน) ทิ้งการ์ดนี้ถ้ายังอยู่ในเด็ค */
  | { do: 'deckCardToTrash'; cardId: string }
  /** BS26 เบรฟพิสเกส: ส่งคอร์บนสปิริตและอัลติเมททั้งหมดของคู่แข่งตัวละ 1 เม็ดไปรีเสิร์ฟคู่แข่ง */
  | { do: 'coresOffEveryOpponent'; /** X13 เพนโดครูส: ส่งออกจนเหลือตัวละ N เม็ด (แทนตัวละ count) */ downTo?: number; /** BS24: เฉพาะที่ตรงตัวกรอง */ filter?: CardFilter; /** ใบละ N เม็ด (ไม่ระบุ = 1) */ count?: number; to?: 'reserve' | 'trash'; /** P16 บรัม-ซันด์-นัวร์: เน็กซัสด้วย */ nexus?: true }
  /** P16 บรัม-ซันด์-นัวร์: รีเฟรชสเต็ปครั้งถัดไปของคู่แข่ง คอร์ในแทรชของเขากลับรีเสิร์ฟไม่ได้ */
  | { do: 'opponentTrashCoreLock' }
  /** P16 ราชันบุปผา ทันโปโปะ: ในเทิร์นนี้ สปิริตทั้งหมดของคู่แข่งกลายเป็น BP0 (รวมตัวที่ลงทีหลัง · ไม่ถูกทำลายเอง) */
  | { do: 'opponentBpZeroThisTurn' }
  /** P16 วันชมซากุระ: การ์ดต้นเหตุ (เพิ่งถูกอัญเชิญ) ลงสนามในรูปแบบเสื่อมสภาพ (ไม่ใช่การถูกเสื่อมสภาพโดยเอฟเฟกต์) */
  | { do: 'subjectEntersExhausted' }
  /** BS26 ไฮม์แคนนอน: อัลติเมทของเราที่กำลังต่อสู้ 1 ตัวฟื้นสภาพ และในเทิร์นนี้โจมตีไม่ได้ */
  | { do: 'refreshBattlingUltimateNoAttack' }
  /** BS26 แอมเบอร์ เลออน / อควาเรียส: นำเบรฟที่รวมร่างกับสปิริตของเรา 1 ใบที่ตรงตัวกรองกลับขึ้นมือ (then = ทำต่อเมื่อนำกลับได้) */
  | { do: 'ownBraveToHand'; filter: CardFilter; then?: Step[]; /** BS26 เคทอส: เฉพาะเบรฟของสปิริตนี้ */ ofSelf?: true }
  /** BS26 ซอร์ดฟิช: ในเทิร์นนี้สปิริตทั้งหมดของเราไม่รับผลเอฟเฟกต์ของการ์ดประเภทเหล่านี้ของคู่แข่ง */
  | { do: 'immuneAlliesThisTurn'; fromTypes: CardType[]; /** BS23 แฟนทอมเจ็ตเตอร์: เฉพาะตัวที่ตรงตัวกรอง */ filter?: CardFilter; /** BS28 เจโรนิมอนด์: อัลติเมทของเรา (ไม่ระบุ = สปิริตของเรา) */ targets?: 'ultimate' }
  /** (engine ใช้ภายใน) BS26 ซิกเฟซุล: การ์ดนี้ไม่รับผลเอฟเฟกต์ที่เล็งอยู่ */
  | { do: 'dodgeSet'; cardId: string }
  /** (engine ใช้ภายใน) ทำ steps ถ้าการ์ดนี้อยู่บนสนาม (รวมเบรฟที่รวมร่างอยู่) */
  | { do: 'ifSummoned'; cardId: string; steps: Step[] }
  /** BS26 อัลโลเบลดเดอร์: ในการต่อสู้นี้ ขอบเขต [เอฟเฟกต์ทำลาย BP] ของการ์ดนี้ +amount */
  | { do: 'bpDestroyBoostBattle'; amount: number }
  /** BS26 ชิโซเบิร์ด: ในการต่อสู้นี้ [เอฟเฟกต์ทำลาย BP] ของการ์ดนี้เลือกเป้าเป็นอัลติเมทได้ */
  | { do: 'bpDestroyUltimateBattle' }
  /** BS26 ประกายแห่งซูเปอร์โนวา: ในเทิร์นนี้ การ์ดในมือเราที่ตรงตัวกรองมีคอสต์เท่ากับจำนวนไลฟ์ของเรา */
  | { do: 'handCostLifeThisTurn'; filter: CardFilter }
  | { do: 'triggerCounterUse'; cardId: string }
  | { do: 'payToUseCounter'; /** BS35 มาจิกโรป: ใช้เอฟเฟกต์ [Flash] ของการ์ดเมจิคนี้ในมือ (แทน Trigger Counter) */ magicFlash?: true }
  /** (engine ใช้ภายใน) เบิร์สของเราที่ถูกคู่แข่งทิ้ง ไม่สั่งใช้: ลงแทรช · any = "ทิ้งเบิร์สของเรา 1 ใบ" (เบิร์สที่เซ็ทอยู่ใบไหนก็ได้ · ไวท์โฮล-ดราก้อน) */
  | { do: 'trashOwnBurst'; any?: true }
  /** (engine ใช้ภายใน) Catalyze "หลังจากเบิร์สนั้นถูกสั่งใช้": การ์ดนี้ต้องยังอยู่บนสนามที่เลเวลของความสามารถ ไม่งั้นท่อนหลังไม่ทำงาน (Q5720 / Q9542 / Q9522) */
  /**
   * ทำต่อเฉพาะเมื่อการ์ดยังอยู่บนสนามที่เลเวลในรายการ (Catalyze then · กติกาเอเทอร์นัล Ver.17.0 ข้อ 5: ย้ายโซลคอร์แล้วสูญสลาย/Lv ลดจนใช้เอฟเฟกต์ไม่ได้
   * = ท่อน「そうしたとき」/「バースト発動後」ที่ตามมาไม่เกิด) · cardId = ตรวจการ์ดใบนี้แทนการ์ดต้นเหตุ · else = ทำแทนเมื่อไม่ผ่าน (ไม่ใส่ = ทิ้งขั้นที่เหลือ)
   */
  | { do: 'requireSelfLevel'; levels: number[]; cardId?: string; else?: Step[] }
  /** (engine ใช้ภายใน) On Stage จบ: trigger "เมื่อสปิริตนี้/สปิริตของเรา On Stage" */
  | { do: 'onStageDone'; cardId: string; level: number; soul: boolean }
  /** แสดงใบบนสุดเด็ค count ใบ นำการ์ดที่ตรงตัวกรองแต่ละตัวอย่างละ 1 ใบขึ้นมือ ที่เหลือลงแทรช (picked: engine ใช้ภายใน) */
  | { do: 'revealPickEach'; count: number; filters: CardFilter[]; revealed?: string[]; index?: number; /** BS27 สรัสวตี: ชื่อการ์ดต่างกัน */ distinctNames?: true }
  /** นำสปิริตคู่แข่งกี่ตัวก็ได้ BP รวมไม่เกิน maxTotal กลับขึ้นมือ / ทำลาย */
  | { do: 'opponentTotalBp'; maxTotal: number; action: 'bounce' | 'destroy' | /** BS28 โลกิ: กลับไปไว้ใต้สุดเด็ค (ลำดับที่เลือก = ลำดับที่วาง) */ 'deckBottom' | /** BSC04 ฟงนีน่า: ในการต่อสู้นี้ป้องกันไม่ได้ */ 'noBlock' | /** PX14 ฟง-นี้ด: เสื่อมสภาพ */ 'exhaust'; used?: number; /** (engine ใช้ภายใน) เลือกครบแล้ว ไม่ถามต่อ */ final?: true; /** BS12: รวมคอสต์ (บนสนาม) แทน BP */ metric?: 'cost'; /** BS33 มิบร็อค-บารากัน: ขอบเขต = คอสต์ของการ์ดที่ returnOwnToHand เพิ่งนำกลับขึ้นมือ (maxTotal ไม่ใช้) */ maxFrom?: /** BS20 เนก้า-ไนน์เทล: BP ของการ์ดนี้ตอนเอฟเฟกต์ทำงาน */ 'selfBp' | 'chosenCost' | /** BS27 ปิอุส: BP ของตัวที่ returnOwnToHand เพิ่งนำกลับ (ตอนนำกลับ รวม BP ของเบรฟ · Q5874) */ 'chosenBp'; /** BS12: ตัวกรองเป้า (ไม่ระบุ = สปิริต/อัลติเมท) */ filter?: CardFilter; /** (engine ใช้ภายใน) บวกขอบเขตจาก [เอฟเฟกต์ทำลาย BP] แล้ว */ boosted?: true }
  /** ในเทิร์นนี้ สปิริตนี้เจ็มสี color เพิ่ม count เม็ด */
  | {
      do: 'symbolThisTurn';
      color: Color | /** BSC03 เรย์-ซอเลอร์ */ 'ultimate' | /** BS23 อีเทอร์นัล ดราโกนิส: สีของการ์ดนี้ (การ์ดชื่อเดียวคนละสี) */ 'own';
      count: number;
      per?: CountPer;
      /** มีผลจนจบการต่อสู้นั้น */
      untilBattleEnd?: true;
      /** P14 มาเลออน-ฮาวล์: "ในสเต็ปนี้" (นับเฉพาะตอนยังอยู่ในสเต็ปที่ได้รับ) */
      thisStep?: true;
      /** BSC04 ไดยะ-รูน: การ์ดต้นเหตุ (subject) แทนการ์ดนี้ */
      target?: 'subject';
    }
  /** ทำให้เอฟเฟกต์ของการ์ดเมจิคต้นเหตุ (subject) ไร้ผล */
  | { do: 'negateSubjectMagic' }
  /** BS27 เมโทรโพลิสตา: เอฟเฟกต์ของเบิร์สต้นเหตุ (trigger oppBurstUse) ไร้ผล */
  | { do: 'negateSubjectBurst' }
  /** (มาคินะ) เลือกสปิริต/เบรฟบนสนาม 1 ตัว (ทั้งสองฝ่าย): เอฟเฟกต์ไร้ผล แล้วนำกลับไปไว้ใต้สุดเด็คเจ้าของ */
  | { do: 'returnSubjectToDeck' }
  /** BS19 ฟอร์เทรสคิวบ์: นำการ์ดต้นเหตุ (สปิริตของคู่แข่งที่โจมตี) กลับขึ้นมือ */
  | { do: 'bounceSubject' }
  /** ทำลายสปิริตของคู่แข่งที่ทำลายสปิริตต้นเหตุ (subject) */
  | { do: 'destroyDestroyer' }
  /** สามารถนำเบรฟบนฟิลด์เราไม่เกิน max ใบมารวมร่างกับสปิริตต้นเหตุ (subject) */
  | { do: 'braveFromField'; max: number }
  /** เอฟเฟกต์ของคู่แข่งทั้งหมดที่ทำงานบนสปิริต/อัลติเมทของเรา 1 ตัวไร้ผล */
  | { do: 'cleanseAlly' }
  /** จดว่าการ์ดนี้ใช้ "เทิร์นละ 1 ครั้ง" ชื่อนี้แล้ว (ดู onceFree) */
  | { do: 'markOnce'; key: string; /** BS27: จดกับ subject แทนการ์ดนี้ */ subject?: true }
  /** (ตัวช่วย Assault) Assault เสื่อมสภาพเน็กซัสเราแล้ว → trigger allyAssaultNexus ของการ์ดบนสนามเรา */
  | { do: 'assaultFired' }
  /** BS27 ชีดัส: การ์ดของเราที่ตรงตัวกรองที่โจมตีครั้งถัดไป (ในเทิร์นนี้) คอสต์ +amount */
  | { do: 'nextAttackerCostBoost'; filter: CardFilter; amount: number }
  /** BS27 แมดโอเปอเรชัน: ในเทิร์นนี้ การ์ดของเราที่ตรงตัวกรองทั้งหมด Lv +amount (ไม่เกิน Lv สูงสุด) */
  | { do: 'levelPlusThisTurn'; filter?: CardFilter; amount: number; /** BS19: เฉพาะการ์ดที่เพิ่งเลือก (pickAlly) / การ์ดต้นเหตุ · BS20: self = การ์ดนี้ */ target?: 'chosen' | 'subject' | 'self'; /** BS20 ทัตสึโนะ-ดราโก: ข้อความไม่บอกระยะเวลา = จนจบการต่อสู้นี้ */ untilBattleEnd?: true }
  /** BS19: เลือกสปิริตของเรา 1 ตัวที่ตรงตัวกรอง (ตั้ง chosenId ให้ step ถัดไป เช่น maxLevelThisTurn target chosen) */
  | { do: 'pickAlly'; filter: CardFilter; prompt?: string }
  /** BS19 มิโนตา-คอร์ส: ในการต่อสู้นี้ คู่แข่งสั่งใช้เบิร์สสีเหล่านี้ไม่ได้ */
  | { do: 'battleNoBurstColors'; colors: Color[] }
  /** BS19 สัตว์ทะเล กูโร: ในการต่อสู้นี้ การ์ดเมจิคในมือคู่แข่ง (ที่ไม่มีคีย์เวิร์ด exceptText) ถือว่าไม่มีสัญลักษณ์ลดคอสต์ */
  | { do: 'battleOppMagicNoReduction'; exceptText?: string }
  /** BS27 คลอเดียส: ในการต่อสู้นี้ คู่แข่งใช้การ์ดเมจิคที่ตรงตัวกรองไม่ได้ */
  | { do: 'opponentMagicBanThisBattle'; filter: CardFilter }
  /** ในเทิร์นนี้ สปิริตของเราที่ตรงตัวกรอง 1 ตัวป้องกันได้แม้อยู่ในรูปแบบเสื่อมสภาพ */
  | { do: 'blockExhaustedThisTurn'; filter: CardFilter; /** chosen = การ์ดที่เพิ่งเลือก (buffChosen) แทนการเลือกใหม่ */ target?: 'chosen'; /** BSC04 ซายะ-ไชน์: สปิริตทั้งหมดของเรา (ไม่เลือก) */ all?: true }
  /** ในเทิร์นนี้ การ์ดในมือ/นอกมือเราที่ตรงตัวกรองทั้งหมด คอสต์ +delta */
  | { do: 'handCostThisTurn'; filter: CardFilter; delta: number }
  /** BS25 เดลลิง: ในการต่อสู้นี้ การ์ดในมือเราที่ตรงตัวกรองทั้งหมดถือว่ามีคอสต์ cost (battle.handCostSet) */
  | { do: 'handCostSetBattle'; filter: CardFilter; cost: number }
  /** BS25 ซาเทิร์นสเลฟ: เลือก U Trigger (ตอนโจมตี) ของอัลติเมทตัวอื่นบนสนามของผู้เล่นใดก็ได้ 1 อย่าง ใช้เป็น U Trigger ของอัลติเมทนี้ (ไม่ใช้ก็ได้) */
  | { do: 'copyUTrigger' }
  /** BS25 ดาร์คแมทเทอร์: นำการ์ดในแทรชเราที่ตรงตัวกรองไม่เกิน max ใบ (เลือกเอง) กลับไปไว้บนสุดหรือใต้สุดเด็คอย่างใดอย่างหนึ่ง เรียงลำดับได้ */
  | { do: 'trashToDeckChosen'; filter: CardFilter; max: number }
  /** ถ้าเงื่อนไขเป็นจริงทำ steps ไม่งั้นทำ else */
  | { do: 'when'; if: Condition; steps: Step[]; else?: Step[] }
  // ---------------- BS08
  /**
   * Showdown: เทียบ BP ของสปิริตนี้กับสปิริตของคู่แข่งที่คู่แข่งระบุเอง 1 ตัว ตัวที่ BP น้อยกว่าหรือเท่ากันถูกทำลาย
   * ทำลายเฉพาะสปิริตคู่แข่งได้ = ทำ then
   */
  | { do: 'showdown'; then: Step[]; /** (engine ใช้ภายใน) สปิริตคู่แข่งที่ถูกระบุ */ targetId?: string }
  /** ในเทิร์นนี้ คู่แข่งอัญเชิญการ์ดประเภทเหล่านี้ที่คอสต์ไม่เกิน maxCost ไม่ได้ */
  | { do: 'summonBanThisTurn'; maxCost: number; types: CardType[]; /** SD36 บรัม-ซันด์: จนถึงสตาร์ทสเต็ปของเราครั้งถัดไป (รวมเทิร์นของคู่แข่งถัดไป) */ untilOwnStart?: true }
  /** คู่แข่งเลือกทิ้งการ์ดบนมือจนเหลือ keep ใบ */
  | { do: 'opponentDiscardTo'; keep: number; /** BS15 เคลียร์เอดจ์: นับ/ทิ้งการ์ดที่วางแสดงนอกมือด้วย */ withShown?: true }
  /** สามารถนำการ์ดในแทรชเราที่ตรงตัวกรอง (มีเบิร์ส) 1 ใบไปเซ็ท */
  | { do: 'setBurstFromTrash'; filter: CardFilter }
  /** ในเทิร์นนี้ สปิริต/อัลติเมทของคู่แข่งทั้งหมดเสียเจ็มสีนี้ 1 เม็ด */
  | { do: 'opponentSymbolMinusThisTurn'; color: Color }
  /** ในเทิร์นนี้ สปิริตของเราที่ตรงตัวกรองทั้งหมดได้รับเจ็มสีนี้เพิ่ม count เม็ด (รวมตัวที่ลงทีหลัง) */
  | { do: 'symbolAlliesThisTurn'; filter: CardFilter; color: Color; count: number }
  /** ส่งคอร์ (ไม่ใช่โซลคอร์) 1 เม็ดบนฟิลด์หรือในแทรชเราไปวอยด์ (เลือก) */
  | { do: 'ownCoreToVoid'; /** (engine ใช้ภายใน) จากการ์ดนี้ */ fromId?: string }
  /** Soul Drive: นำโซลคอร์บนการ์ดนี้ออกจากเกม (ไปวอยด์) */
  | { do: 'soulToVoid'; /** BS29 ไดนาเอียล: (โซลคอร์) ในรีเสิร์ฟของเรา */ fromReserve?: true }
  /** คู่แข่งข้ามสเต็ปเหล่านี้ในเทิร์นถัดไปของคู่แข่ง */
  | { do: 'opponentSkipStepsNextTurn'; steps: ('refresh' | 'main')[] }
  /** ในการต่อสู้นี้ ถ้าสปิริตของเราที่มีโซลคอร์ (ผู้โจมตี) ถูกป้องกัน: ส่งคอร์ไลฟ์คู่แข่ง amount เม็ดลงรีเสิร์ฟ */
  | {
      do: 'battleLifeIfBlocked';
      amount: number;
      /** BSC03 ซอร์ดมาสเตอร์: amount × จำนวนนี้ */
      per?: CountPer;
      /** BS08 เฟลมมังกรคลั่ง: ผู้โจมตีต้องมีโซลคอร์ */
      soulAttacker?: true;
      /** ผู้ป้องกันต้องตรงตัวกรอง (BS14 "ถูกสปิริตป้องกัน" / BS16 เอ็กซ์-คาลิบัส: สปิริต BP ไม่เกิน 6000) */
      blocker?: CardFilter;
      /** BS27 เนเมซิส: amount × (จำนวนการ์ดที่อยู่ใต้สปิริต/อัลติเมทของคู่แข่งทั้งหมด ÷ N) นับตอนถูกป้องกัน */
      perOpponentUnder?: number;
    }
  /** ในเทิร์นนี้ ไลฟ์ของเราเสียหายได้ไม่เกิน 1 ต่อครั้ง */
  | { do: 'lifeCapOneThisTurn' }
  /** SD19 เบลซซิ่งเบิร์ส: ในเทิร์นนี้ การโจมตีของสปิริตคู่แข่ง (ไม่ใช่อัลติเมท) ทำให้ไลฟ์ของเราลดลงได้ครั้งละ 1 เท่านั้น */
  | { do: 'lifePerAttackCapThisTurn' }
  /** SD19 อัลติเมท ซีคฟรีด (True-Evolution): นำคอร์บนสปิริตของเรา (ไม่ใช่การ์ดนี้) count เม็ดมาวางบนการ์ดนี้ (fromId: engine ใช้ภายใน) */
  | { do: 'allyCoreToSelf'; count: number; fromId?: string }
  /** ฟื้นสภาพสปิริต/อัลติเมทของเราทั้งหมด (noAttack = ตัวที่ฟื้นสภาพโดยเอฟเฟกต์นี้โจมตีไม่ได้ในเทิร์นนี้) */
  | { do: 'refreshAllAllies'; noAttack?: true; /** BS19 รีคัฟเวอรี่รัช: noAttack เฉพาะตัวที่คอสต์ไม่เกินค่านี้ */ noAttackMaxCost?: number; /** เฉพาะตัวที่ตรงตัวกรอง (เช่น สปิริตเท่านั้น) */ filter?: CardFilter }
  /** ในเทิร์นนี้ เอฟเฟกต์ [เมื่อสปิริต/อัลติเมทนี้ป้องกัน] ทั้งหมดทำงานตอนโจมตีแทน */
  | { do: 'attackShiftThisTurn' }
  /** ทำลายการ์ดของทั้งสองฝ่ายที่ตรงตัวกรองทั้งหมด */
  | { do: 'destroyAllBoth'; filter: CardFilter; /** P16 ก็อด-เซคส์ -รูปแบบโรโลโนะ-: เฉพาะการ์ดของเรา */ ownOnly?: true }
  /** นำคอร์ (ไม่ใช่โซลคอร์) count เม็ดในแทรชเราไปรีเสิร์ฟ */
  | { do: 'trashCoreToReserve'; count: number; /** BS11: รวมโซลคอร์ด้วย */ withSoul?: true }
  /** นำการ์ดนี้ (ในแทรช) กลับขึ้นมือ */
  | { do: 'selfFromTrashToHand'; then?: Step[] }
  /** สปิริตนี้ไม่เสื่อมสภาพ (กลับเป็นฟื้นสภาพ ไม่นับเป็นการฟื้นสภาพโดยเอฟเฟกต์) */
  | { do: 'unexhaustSelf'; /** Infinite Blade "สปิริตนี้จะไม่เสื่อมสภาพ" = ไม่ใช่การฟื้นสภาพ: ล็อก "ฟื้นสภาพไม่ได้" ไม่มีผล */ notExhausted?: true }
  /** ถ้าเอฟเฟกต์นี้นำการ์ดของคู่แข่งกลับขึ้นมือ/เด็คได้: ทำ steps */
  | { do: 'ifBounced'; steps: Step[]; /** นำกลับไม่ได้ = ทำ else แทน */ else?: Step[] }
  /** "สามารถนำคอร์…ไปวาง…, เพื่อ Y" (BS37 ริชาร์ดที่ 1): ทำ steps เมื่อเอฟเฟกต์นี้นำคอร์ออกได้จริง (item.coresRemoved · รวมกองรีเสิร์ฟ/แทรชคู่แข่ง) */
  | { do: 'ifCoresRemoved'; steps: Step[] }
  /** (engine ใช้ภายใน) แคนดี้-ซาร์ด: ผู้โจมตีเลือกสู้กับผู้ป้องกัน 1 ตัว */
  | { do: 'chooseBattleBlocker' }
  // ---------------- BS09
  /** ทิ้งการ์ดในมือคู่แข่งแบบสุ่ม count ใบ */
  | { do: 'opponentRandomDiscard'; count: number; if?: Condition }
  /** คู่แข่งเลือกเสื่อมสภาพสปิริตของตัวเอง count ตัว (ที่ฟื้นสภาพอยู่) */
  | { do: 'opponentExhaustsOwn'; count: number; filter?: CardFilter }
  /** ส่งโซลคอร์บนสปิริต/อัลติเมทของเรา หรือในรีเสิร์ฟเรา (เลือก) ลงแทรชเรา */
  | { do: 'ownSoulToTrash'; /** PX15 คูเกล-ฮอร์น: เฉพาะโซลคอร์บนสปิริตของเรา (ไม่รวมรีเสิร์ฟ) */ fieldOnly?: true }
  /** ในเทิร์นนี้ คู่แข่งสั่งใช้เบิร์สไม่ได้ */
  | { do: 'opponentNoBurstThisTurn'; if?: Condition; /** BS28 เทพมารด้วง: เฉพาะระหว่างที่สปิริตรวมร่างของเราโจมตี */ whileBravedAttacking?: true; /** BS21 ทะเลป่าปะการัง: ผู้เล่นทุกคน (รวมเรา) */ both?: true; /** BS21 ไวท์เอาต์: เฉพาะเบิร์สที่มีเงื่อนไขนี้ */ on?: BurstEvent }
  /** BS28 บาร์บาริฮอปเปอร์: ในเทิร์นนี้ สปิริตของเรา 1 ตัวที่ตรงตัวกรอง ได้รับ "เมื่อโจมตีแล้วทำลายเฉพาะสปิริต/อัลติเมทคู่แข่งจากการเทียบ BP: ไลฟ์คู่แข่ง 1 เม็ดลงแทรช" */
  | { do: 'lifeOnWinChosenThisTurn'; filter: CardFilter; /** BS23 ควิกลี่ซอร์ด: ไลฟ์ไปรีเสิร์ฟ (ไม่ใช่แทรช) */ toReserve?: true; /** BS23: ทั้งตอนโจมตีและป้องกัน */ anyBattle?: true }
  /** BS29 ดรีมรีเวนจ์: ในเทิร์นนี้ เมื่อสปิริตที่เพิ่งเลือก (chosenId) ทำลายเฉพาะสปิริต/อัลติเมทของคู่แข่งด้วยการเทียบ BP (โจมตีหรือป้องกัน) ทำ steps */
  | { do: 'winStepsChosenThisTurn'; steps: Step[]; /** BS20 ฟินิชโบลว์: เฉพาะในการต่อสู้นี้ */ untilBattleEnd?: true }
  /** BS20 กอล-แม็ค: เปิดการ์ดจากบนสุดเด็คเรา count ใบ · ต่อการ์ดที่ตรงตัวกรอง 1 ใบ ทำ steps 1 รอบ · การ์ดที่เปิดทิ้ง */
  | { do: 'revealCountThen'; count: number; filter: CardFilter; steps: Step[] }
  /** BS20 สไปรัลเวน: ในเทิร์นนี้ การ์ดของเราที่ตรงตัวกรอง (ตอนนี้) ถือว่าไร้สี (state.turnColorless: สีและสีเจ็มของตัวนั้นหาย) */
  | { do: 'colorlessAlliesThisTurn'; filter: CardFilter; /** BS21 บูมสเนค: เฉพาะตัวที่ pickAlly เพิ่งเลือก */ chosen?: true }
  /** (engine ใช้ภายใน) BS20 ปากมหึมาของเจ้าสมุทร: จ่ายแล้ว = เอฟเฟกต์ [เมื่อสปิริตนี้โจมตี] ของผู้โจมตีทำงาน */
  | { do: 'attackEffectsOn' }
  /** BS21 ริวกูอุชิ: ในการต่อสู้นี้ สปิริตของคู่แข่งทั้งหมดฟื้นสภาพไม่ได้ (battle.oppNoRefresh ใน noRefreshSource) */
  | { do: 'battleOppNoRefresh' }
  /** BS21 ทะเลป่าปะการัง: ส่งคอร์จากไลฟ์เรา count เม็ดไปรีเสิร์ฟเรา (ค่าใช้จ่าย ไม่ใช่การเสียไลฟ์โดยคู่แข่ง: ไม่ปลุกเบิร์ส/trigger) */
  | { do: 'ownLifeToReserve'; count: number }
  /** BS28 แอร์อีเรเซอร์: ใช้ Accel ของการ์ดนี้ในมือ (จ่ายคอสต์ Accel ลดด้วยเจ็ม) แล้วทำ then · จบแล้วการ์ดไปนอกมือ */
  /** cost / reduction = ช่องคอสต์ของ Accel บนการ์ด (ไม่ใช่ช่องลดคอสต์ตอนอัญเชิญ) */
  | { do: 'accelFromHand'; cost: number; reduction: Partial<Record<Color, number>>; then: Step[] }
  /** (engine ใช้ภายใน) เริ่ม Accel ของ accelFromHand หลังจ่ายคอสต์ */
  | { do: 'accelStart' }
  /** ในเทิร์นนี้ คู่แข่งใช้งานการ์ดเมจิคไม่ได้ */
  | { do: 'opponentNoMagicThisTurn'; /** BS35 เทพมารฉลาม: เฉพาะการ์ดเมจิคคอสต์ไม่เกินนี้ (คอสต์ที่พิมพ์บนการ์ด) */ maxCost?: number; /** BSC06 เทพมารวายุ: เฉพาะเมจิคที่มีสีเดียวกับการ์ดที่เอฟเฟกต์นี้ทำลาย · จนจบการต่อสู้นี้ (ข้อความไม่บอกระยะเวลา) */ colorsOfDestroyed?: true }
  /** BS35 ชิมะคุมะ: เราทิ้งการ์ดในมือจนเหลือ keep ใบ (นอกมือไม่นับ) */
  | { do: 'discardTo'; keep: number }
  /** ดูเบิร์สคู่แข่ง: ถ้าตรงตัวกรอง ทิ้งเบิร์สนั้น */
  | { do: 'peekOpponentBurst'; filter: CardFilter; /** BS22: ตรงเงื่อนไขแล้วไม่ทิ้ง (คว่ำกลับ) */ keep?: true; /** BS22 มัมมี่-แฟนท์: เบิร์สต้องมีเงื่อนไขนี้ */ burstOn?: BurstEvent; /** ทำต่อเมื่อเบิร์สตรงเงื่อนไข */ then?: Step[]; /** BS23 สปินนิ่งซอร์ด: ทิ้งเด็คคู่แข่งเท่าคอสต์ของเบิร์สนั้น แล้วทำ millThen */ millByCost?: true; millThen?: Step[] }
  /** สามารถให้คู่แข่งทิ้งการ์ดในมือทั้งหมด เพื่อคู่แข่งจั่วการ์ด draw ใบ (ถามผู้ควบคุมเอฟเฟกต์) */
  | { do: 'opponentDiscardHandDraw'; draw: number }
  /** นำการ์ดชื่อเดียวกันไม่เกิน max ใบในแทรชคู่แข่งกลับไปไว้ใต้สุดเด็ค */
  | { do: 'opponentTrashSameNameToBottom'; max: number }
  /** ในเทิร์นนี้ สปิริต/อัลติเมทของเราที่ตรงตัวกรอง 1 ตัว (เลือก) ไม่รับผลเอฟเฟกต์ทั้งหมดของคู่แข่ง */
  | { do: 'immuneChosenThisTurn'; filter: CardFilter; /** BS23 เคาน์เตอร์ซอร์ด: ใช้ตัวที่ pickAlly เพิ่งเลือก */ chosen?: true; /** เฉพาะเอฟเฟกต์ของการ์ดประเภทนี้ของคู่แข่ง */ fromTypes?: CardType[] }
  /** ทำลายการ์ดของเรา 1 ใบที่ตรงตัวกรอง (เลือก) · then = ทำต่อเมื่อทำลายได้ */
  | { do: 'destroyOwn'; filter: CardFilter; then?: Step[]; /** X13 บอมเบอร์แฮมเมอร์: เอฟเฟกต์ "เมื่อถูกทำลาย" ของตัวนั้นไม่ทำงาน */ noEffects?: true; /** BS30 เดดลี่แอช: ตัวที่ทำลายตรงตัวกรองนี้ = คงอยู่บนสนามในรูปแบบเสื่อมสภาพ */ stayIf?: CardFilter }
  /** ทำลายสปิริตของคู่แข่งที่คอสต์น้อยที่สุด 1 ตัว (เท่ากันหลายตัว = เลือก) */
  | { do: 'destroyLowestCostOpponent'; filter: CardFilter }
  /** ในเทิร์นนี้ ขณะสปิริตของเราที่ตรงตัวกรองโจมตีอยู่ เอฟเฟกต์ของคู่แข่งจบแอทแท็คสเต็ปไม่ได้ */
  | { do: 'noEndAttackStepThisTurn'; filter: CardFilter }
  /** ในการต่อสู้นี้ คู่แข่งต้องป้องกันด้วยสปิริต 2 ตัว หรืออัลติเมท 2 ตัว แล้วผู้โจมตีเลือกสู้ 1 ตัว */
  | { do: 'pairBlock'; /** SD14 เฮราค-ไดนัส: ข้อความ "สปิริต 2 ตัว" ไม่จำกัดอัลติเมท = อัลติเมทตัวเดียวป้องกันได้ (Q16635) */ ultimateFree?: true; /** BS15: จำนวนสปิริตที่ต้องป้องกันพร้อมกัน (ไม่ระบุ = 2) */ count?: number; /** BS15 บีฮีมอธ: ผู้โจมตีคือการ์ดต้นเหตุ (allyAttack) ไม่ใช่การ์ดนี้ */ attacker?: 'subject' }
  /** อัญเชิญการ์ดในแทรชเรา 1 ใบที่ตรงตัวกรอง (สามารถ, จ่ายคอสต์) · then = ทำต่อเมื่ออัญเชิญสำเร็จ */
  | { do: 'summonFromTrashThen'; filter: CardFilter; then: Step[] }
  /** อัญเชิญไม่จ่ายคอสต์การ์ดในมือ/แทรชเราที่ตรงตัวกรองได้ไม่เกิน max ใบ */
  | { do: 'summonFreeHandOrTrash'; filter: CardFilter; max: number; /** SD34 อเมทิสต์-ดราก้อน: ทำต่อเมื่ออัญเชิญสำเร็จ (max 1) */ then?: Step[]; /** BS12: เลือกจากโซนเหล่านี้เท่านั้น (ไม่ระบุ = มือและแทรช) */ zones?: ('hand' | 'trash' | /** BSC04 ราเควล: นอกมือเท่านั้น */ 'shown')[]; /** BS12: max × จำนวนนี้ */ per?: CountPer; /** (engine ใช้ภายใน) batch ของใบที่อัญเชิญไปแล้วในเอฟเฟกต์นี้ */ batch?: number }
  // ---------------- BS12
  /** ในเทิร์นนี้ ถือว่าเป็น Lv สูงสุด: allies = สปิริตเราทั้งหมด (รวมตัวที่ลงทีหลัง), chosen = สปิริตที่เพิ่งเลือก (refreshChosenAlly) */
  | { do: 'maxLevelThisTurn'; target: 'allies' | 'chosen' | 'subject' | /** BS30 คาโนปุส (granted): ผู้รวมร่าง */ 'self'; /** ไม่บอกระยะเวลา = จนจบการต่อสู้นี้ */ untilBattleEnd?: true; /** BS29 แดช-ยามันชี: allies เฉพาะที่ตรงตัวกรอง (รวมอัลติเมทได้) */ filter?: CardFilter }
  /** BS29 วิรูปักษ์: เปิดการ์ด count ใบจากบนสุดเด็คเรา การ์ดที่ตรงตัวกรองทั้งหมดไปวางนอกมือ ที่เหลือทิ้ง */
  | { do: 'revealToOutside'; count: number; filter: CardFilter }
  /** BS29 อิล-อิมาโจ: สั่งใช้การ์ดที่มีเอฟเฟกต์เบิร์สในมือเรากี่ใบก็ได้ โดยไม่สนเงื่อนไข · count = (ภายใน) จำนวนที่เลือกได้ */
  | { do: 'useHandBursts'; count?: number }
  // ---------------- BSC02
  /** ดีว่าสเตจ: เราชนะเกม */
  | { do: 'winGame' }
  /** นักร้อง เอ็นจู: เปิดใบบนสุดเด็ค ตรงตัวกรอง = วางแสดงนอกมือ (ใช้ได้เสมือนอยู่ในมือ) · ไม่ตรง = ใต้สุดเด็ค */
  | { do: 'revealTopToShown'; filter: CardFilter; /** PX14 กรีเฟีย: ไม่ตรง = ขึ้นมือ (แทนใต้สุดเด็ค) */ elseHand?: true }
  /** ทริคสเตอร์: สามารถนำการ์ดในมือที่ตรงตัวกรองกี่ใบก็ได้ไปวางแสดงนอกมือ แล้วทำ then (CountPer shownByThis) */
  | { do: 'showFromHandAny'; filter: CardFilter; then: Step[]; /** BS29 เดลฟินิวต์: ไม่เกิน N ใบ */ max?: number; /** BS22 โพรเฟต-ดราก้อน: ไม่เกินจำนวนการ์ดในเด็คเรา (จั่วได้เท่าที่เปิด) */ maxDeck?: true }
  /** BS29 เดลฟินิวต์: ใช้ Accel ทั้งหมดของการ์ดที่ showFromHandAny ของเอฟเฟกต์นี้วางนอกมือ โดยไม่จ่ายคอสต์ */
  | { do: 'runShownAccels'; /** (engine ใช้ภายใน) ผู้เล่นเลือกใช้แล้ว */ confirmed?: true }
  /** (engine ใช้ภายใน) ปลุก "หลังจากเอฟเฟกต์ Accel ของเราทำงาน" ของการ์ดที่อยู่นอกมืออยู่แล้ว */
  | { do: 'accelResolved' }
  /** คัทลียา: เลือกระบุสปิริตคู่แข่ง 1 ตัว ในเทิร์นนี้เอฟเฟกต์ "แอทแท็คสเต็ปของคู่แข่ง" / "เมื่อสปิริตนี้ป้องกัน" ของตัวนั้นไม่ทำงาน */
  | { do: 'timingLockChosen'; /** BS23 เนวาน: เอฟเฟกต์ "แอทแท็คสเต็ปของเรา" ของตัวนั้นไร้ผล (แทน "แอทแท็คสเต็ปของคู่แข่ง" / เมื่อป้องกัน) */ own?: true }
  /** โซโลวิง: ในการต่อสู้นี้ ผู้โจมตีไม่ถูกป้องกันโดยสปิริตเลเวลนี้ของคู่แข่ง */
  | { do: 'battleUnblockableLevel'; level: number; /** BS23 อมัลเธีย: ผู้โจมตี = การ์ดต้นเหตุ */ subject?: true }
  /** BS19 ดาร์ก ซอร์ดอล: ในเทิร์นนี้ การ์ดนี้ไม่ถูกป้องกันโดยสปิริต Lv ไม่เกิน level ของคู่แข่ง */
  | { do: 'unblockableLevelThisTurn'; level: number }
  /** BS19 เพอร์เพิลเฮซ: เมจิคนี้ที่ใช้เสร็จ กลับขึ้นมือแทนการลงแทรช */
  | { do: 'thisMagicToHand' }
  /** ดีว่าเมดเลย์: ส่งคอร์ในแทรชเรา N เม็ดไปวอยด์ */
  | { do: 'trashCoreToVoid'; count: number }
  // ---------------- BS16
  /** ริวแมน ไลท์นิ่ง: สั่งใช้เอฟเฟกต์เบิร์สของการ์ดในมือ 1 ใบที่ตรงตัวกรอง โดยไม่สนเงื่อนไขเบิร์ส (สามารถ: เลือกไม่ใช้ได้) */
  | { do: 'activateHandBurst'; filter: CardFilter }
  /** ริวแมน ไลท์นิ่ง / วินด์เซอร์เคิล: เอฟเฟกต์ [เมื่อสปิริตนี้ถูกทำลาย] / [...ถูกทำลายโดยคู่แข่ง] ของสปิริตคู่แข่งไม่ทำงาน (จนจบการต่อสู้ / thisTurn = ในเทิร์นนี้) */
  | { do: 'noOpponentDestroyTriggers'; thisTurn?: true }
  /** นีโอ แอกเกรสซีฟเรจ: ในเทิร์นนี้ สปิริตที่ buffChosen ก่อนหน้าเลือก ได้รับ True-Rage (โจมตีเมื่อไหร่ คู่แข่งต้องป้องกันถ้าทำได้) */
  | { do: 'rageChosenThisTurn' }
  /** อัลติเมท ไก-อสุรา: นำคอร์ทั้งหมดบนสปิริตทั้งหมดของเรามาวางบนการ์ดนี้ แล้วถ้ามีคอร์ถูกวางตั้งแต่ 1 เม็ด ทำ then */
  | { do: 'allCoresToSelf'; then: Step[] }
  /** อัลติเมท ไก-อสุรา: ในการต่อสู้นี้ คอร์ทั้งหมดบนสปิริตคู่แข่งที่ถูกทำลายไปที่วอยด์ */
  | { do: 'battleDestroyedCoresToVoid'; /** P15 โซลดราก้อน-เมทสึ: เฉพาะการ์ดที่ถูกทำลายจากการเทียบ BP เมื่อ [Consecutive Blade] ทำงาน */ bladeOnly?: true }
  /** ฟรุงนีร์: เสื่อมสภาพสปิริตนี้ (จด BP ไว้ให้ buffChosen.amountFrom exhaustedBp) */
  | { do: 'exhaustSelf' }
  /** เอ็นเตอร์ไพรซ์: ในการต่อสู้นี้ เมื่อสปิริตนี้ทำลายการ์ดของคู่แข่งด้วยการเทียบ BP (ชนะ) ทำ steps */
  | { do: 'onBattleWin'; steps: Step[] }
  /** แกรน-โวเดน: เลือกคงสปิริตของคู่แข่งไว้ไม่เกิน N ตัว (N = per) ที่เหลือทั้งหมดกลับไปใต้สุดเด็ค */
  | { do: 'keepBounceRest'; keep: CountPer }
  /** โบนเซเบอร์ไทเกอร์: ในเทิร์นนี้ การ์ดของเราที่ตรงตัวกรองทั้งหมด คอสต์ +amount */
  | { do: 'costBoostThisTurn'; filter: CardFilter; amount: number }
  /** แมวงูยมโลก ไอนี่: สามารถให้เอฟเฟกต์ [เมื่อสปิริตนี้ถูกทำลาย] ของสปิริตอื่นของเราที่ตรงตัวกรองทั้งหมดทำงาน โดยไม่ต้องทำลาย */
  | { do: 'fireAllyDestroyedTriggers'; filter: CardFilter }
  /** เบรฟครีเมชัน: หลังจากนั้น ถ้าคู่แข่งคงเบรฟของสปิริตที่เอฟเฟกต์นี้ทำลายไว้บนฟิลด์ เราจั่ว count ใบ */
  | { do: 'drawIfBravesStay'; count: number }
  /** (engine ใช้ภายใน) จั่วถ้าการ์ดใดใบหนึ่งยังอยู่บนฟิลด์ของเจ้าของ */
  | { do: 'drawIfAnyOnField'; cardIds: string[]; count: number }
  /** (engine ใช้ภายใน) มิเรีย: ผู้ควบคุมเลือกส่งคอร์บนฟิลด์ของตัวเอง 1 เม็ด (รีเสิร์ฟ หรือบนการ์ดใบไหน) ไปแทรช */
  | { do: 'fieldCoreToTrash' }
  /** ฮาร์ดบีท: สามารถนำสปิริตของเราที่ตรง filter กี่ตัวก็ได้กลับใต้สุดเด็ค แล้วเปิดใบบนสุดเท่าจำนวนนั้น อัญเชิญไม่จ่ายคอสต์การ์ดที่ตรง summon กี่ใบก็ได้ ("เมื่อถูกอัญเชิญ" ไม่ทำงาน) ที่เหลือทิ้ง */
  | { do: 'alliesToBottomReveal'; filter: CardFilter; summon: CardFilter }
  /** BS12 โอนิมารุ: นำโซลคอร์ในแทรชเรามาวางที่สปิริตของเรา 1 ตัวที่ตรงตัวกรอง (เลือก) */
  | { do: 'trashSoulToAlly'; filter: CardFilter }
  /** ทำลายเบรฟที่รวมร่างอยู่ของคู่แข่งทั้งหมด */
  | { do: 'destroyAllOpponentBraves'; /** "เบรฟที่รวมร่างอยู่ของคู่แข่ง" (ไม่ระบุสปิริต) = รวมเบรฟของอัลติเมทรวมร่าง · ไม่ใส่ = "เบรฟของสปิริตรวมร่าง" เฉพาะสปิริต (ผู้เล่นแจ้ง 86.8.9: เทพมารแดง) */ anyHost?: true; /** BS16 โนวา-เรมแนนต์: ของผู้เล่นทุกคน */ bothSides?: true; /** BS28 โอเชียนร็อด: เบรฟทั้งหมดของสปิริตรวมร่างของคู่แข่ง 1 ตัว (เลือก) */ oneHost?: true; hostId?: string }
  /** เราดูการ์ดในมือคู่แข่งทั้งหมด แล้วเลือกทิ้ง count ใบ (ที่ตรงตัวกรอง) */
  | { do: 'peekHandDiscard'; count: number; filter?: CardFilter; /** BS30 Plunder (強奪): การ์ดเมจิคที่ทิ้ง ใช้ [Main]/[Flash] ได้ทันทีโดยไม่จ่ายคอสต์ (+ การ์ดสปิริตที่มี Accel เมื่อมี plunderSpirits) */ plunder?: true }
  /** (ภายใน) Plunder: ใช้เอฟเฟกต์ของการ์ดที่ทิ้ง (magic = timing · accel = Accel ของการ์ดสปิริต) */
  | { do: 'plunderUse'; cardId: string; timing: 'main' | 'flash' | 'accel' }
  /** (ภายใน) BS30 ชุทรา: นำอัลติเมทคอสต์ไม่เกิน maxCost ของเรา 1 ตัวกลับใต้สุดเด็ค (ยกเว้น except) */
  | { do: 'ultSummonTaxReturn'; maxCost: number; except?: string; /** อัญเชิญหลายใบพร้อมกัน: อัลติเมทที่เพิ่งอัญเชิญ (ไม่นับเป็นตัวที่คืนได้) */ exceptIds?: string[] }
  /** (engine ใช้ภายใน) จินเบร์: จ่ายคอสต์เพิ่ม cost เพื่อสั่งใช้เบิร์ส แล้วทำ then (ไม่จ่าย = ไม่เปิด) */
  | { do: 'payBurstTax'; cost: number; then: Step[]; /** BS30: ไม่จ่าย / จ่ายไม่ไหว = ทำสิ่งนี้แทน */ else?: Step[]; /** ข้อความที่ถาม (ไม่ระบุ = จ่ายเพื่อสั่งใช้เบิร์ส) */ label?: string; /** BS35 บุเกชะ-ดราก้อน: "จ่ายคอสต์ด้วย (โซลคอร์)" = ต้องมีโซลคอร์ในคอร์ที่จ่าย */ soul?: true; /** โฮเนะสุมิ: ไม่จ่าย = เอฟเฟกต์ไร้ผล (การ์ดที่ทำให้ไร้ผล · แค่ event ให้หน้าเว็บ) */ negatedBy?: string }
  // ---------------- BS13
  /** ฟื้นสภาพสปิริตที่เพิ่งเลือกในเอฟเฟกต์นี้ (voidCore to ally) */
  | { do: 'refreshChosen' }
  // ---------------- BS10
  /** เลือกสี 1 สี แล้วเสื่อมสภาพการ์ดสีนั้นที่ตรงตัวกรองทั้งหมด (ทั้งสองฝ่าย) */
  | { do: 'exhaustAllChosenColor'; filter: CardFilter }
  /** เบิร์ส "หลังจาก [เมื่ออัญเชิญ] ของคู่แข่งทำงาน" สั่งใช้จากเอฟเฟกต์นี้ไม่ได้ */
  | { do: 'blockSummonBurst'; if?: Condition }
  /** ในเทิร์นนี้ สปิริตของเราที่ตรงตัวกรองได้รับ "[เมื่อสปิริตนี้โจมตี] คู่แข่งสั่งใช้เบิร์สไม่ได้" */
  | { do: 'grantAttackNoBurstThisTurn'; filter: CardFilter }
  /** ในเทิร์นนี้ สปิริตนี้ไม่ถูกป้องกัน */
  | { do: 'unblockableSelfThisTurn'; if?: Condition }
  /** ในเทิร์นนี้ สปิริตของเรา 1 ตัว (เลือก) ได้รับเจ็มสีนี้เพิ่ม */
  | { do: 'symbolChosenAllyThisTurn'; color: Color; count: number; /** BS26 พลีอาดีส: ตัวกรองเป้า (notSelf ได้) */ filter?: CardFilter }
  /** ในการต่อสู้นี้ เมื่อสปิริตที่ต่อสู้กับสปิริตนี้ถูกทำลาย/สูญสลาย สปิริตนี้ฟื้นสภาพ */
  | { do: 'refreshOnBattlerGone' }
  /** สปิริตที่คู่แข่งเพิ่งเลือกเสื่อมสภาพ (opponentExhaustsOwn) มี BP ไม่เกินสปิริตต้นเหตุ (ผู้โจมตี): ส่งคอร์ไลฟ์คู่แข่ง 1 เม็ดลงรีเสิร์ฟ */
  | { do: 'lifeIfChosenBpAtMostSubject' }
  /** พลิกหงายการ์ดใบบนสุดเด็คของเราหรือคู่แข่ง (เลือก) ให้ทั้งสองฝ่ายเห็น */
  | { do: 'flipDeckTop'; /** (engine ใช้ภายใน) เด็คของใคร */ whose?: 'me' | 'opp' }
  /** ในการต่อสู้นี้ เทียบ Lv แทน BP */
  | { do: 'battleCompareLevel' }
  /** BS35 ฟรุตเชนจ์: ในการต่อสู้นี้ เมื่อเทียบ BP สลับ BP ของการ์ดที่ต่อสู้กันของทั้งสองฝ่าย */
  | { do: 'battleSwapBp' }
  /** BS28 นีลา: ตอนตัดสินผลการต่อสู้ (การต่อสู้นี้) ตัวที่ BP สูงกว่าถูกทำลายแทนตัวที่ BP ต่ำกว่า (เท่ากัน = ทั้งคู่) */
  | { do: 'battleReverseBp' }
  /** BS28 ปาปายัน: เปิดการ์ดบนสุดเด็คคู่แข่ง 1 ใบ ตรงตัวกรอง = ทำ then · การ์ดที่เปิดกลับไปใต้สุดเด็ค */
  | { do: 'revealOppTopThen'; filter: CardFilter; then: Step[] }
  /** (engine ใช้ภายใน) BS28 ฮะนุมาริน: Accel ที่ใช้ฟรี = ไม่วางนอกมือ แต่อัญเชิญการ์ดนี้โดยไม่จ่ายคอสต์แทน */
  | { do: 'accelSummonSelf' }
  /** ในเทิร์นนี้ สปิริตของคู่แข่ง 1 ตัว (เลือก) เจ็มกลายเป็น 0 */
  /**
   * SJ16 อัลติเมท สไตรค์เวิร์ม-เลโอ: ในเทิร์นนี้ เจ็มอัลติเมทของอัลติเมทของเรา 1 ตัว (เลือก) กลายเป็น count เม็ด
   * (Q19942: เจ็มสีอื่นคงเดิม · ได้เจ็มอัลติเมทเพิ่มอีกก็ยังเท่า count)
   */
  | { do: 'ultimateSymbolsSetChosen'; count: number }
  | { do: 'symbolsZeroChosen'; filter: CardFilter; /** BS17 โกลเด้นเคาน์เตอร์: ใช้ตัวที่เอฟเฟกต์นี้เพิ่งเลือก (chosenId) ไม่ถาม */ chosen?: true }
  /** นำคอร์ที่ไม่ใช่โซลคอร์ในแทรชเรา count เม็ดไปวางไลฟ์ */
  | { do: 'trashCoreToLife'; count: number; /** BS27 ทราจานุส: count × จำนวนนี้ */ per?: CountPer; /** BS27 ทราจานุส: ไลฟ์มีได้สูงสุด maxLife เม็ด */ maxLife?: number }
  /** เทนเซย์: ต่อจำนวนคอร์ในรีเสิร์ฟ+บนสปิริต/อัลติเมทของเรา 1 เม็ด วางคอร์วอยด์ 1 เม็ดบนสปิริต/อัลติเมทของเราตามใจชอบ (left: engine ใช้ภายใน) */
  | { do: 'voidCoresSpread'; left?: number }
  /** นำคอร์วอยด์มาวางไลฟ์เราจนกระทั่งไลฟ์เป็น max */
  | { do: 'lifeUpTo'; max: number }
  /** ดูใบบนสุดเด็คเรา count ใบ เลือกไปไว้ใต้สุดเด็คกี่ใบก็ได้ ที่เหลือกลับบนสุดเรียงลำดับได้ */
  | { do: 'scry'; count: number; /** (engine ใช้ภายใน) การ์ดที่ดูอยู่ */ cards?: string[] }
  /** นำการ์ดเมจิคที่เราใช้งานในการต่อสู้นี้ทั้งหมดในแทรชเรากลับขึ้นมือ */
  | { do: 'returnBattleMagic' }
  /** ในเทิร์นนี้ สปิริตของเรา 1 ตัว (เลือก) ไม่ถูกทำลาย */
  | { do: 'noDestroyChosenThisTurn'; filter: CardFilter }
  /** ในเทิร์นนี้ สปิริตทั้งหมดของคู่แข่งถือว่าเป็น Lv1 */
  | { do: 'opponentLevelOneThisTurn'; /** BS24 บีฮีมอธ: อัลติเมทด้วย (ถือว่าอยู่ที่ Lv ต่ำสุดของการ์ด) */ ultimates?: true }
  /** ในเทิร์นนี้ คู่แข่งโจมตี/ป้องกันได้ต่อเมื่อส่งคอร์ 1 เม็ดบนตัวนั้นไปวอยด์ */
  | { do: 'battleCoreTaxThisTurn' }
  /** ในการต่อสู้นี้ ถ้าสปิริตเผ่านี้ของเราที่โจมตีไม่ถูกป้องกัน: เจ็มกลายเป็นสีนี้ count เม็ด */
  | { do: 'symbolIfUnblocked'; family: string; color: Color; count: number }
  /** ในเทิร์นนี้ สปิริตของเรา 1 ตัว (เลือก): ทำความเสียหายไลฟ์คู่แข่งจากการโจมตี → ส่งคอร์ไลฟ์คู่แข่ง 1 เม็ดลงรีเสิร์ฟ */
  | { do: 'lifeOnHitChosenThisTurn'; filter: CardFilter }
  /** (engine ใช้ภายใน) มิคาเนะ: นำคอร์ไลฟ์ count เม็ดมาวางบนการ์ดนี้ */
  | { do: 'lifeCoreOnto'; cardId: string; count: number }
  /** (engine ใช้ภายใน) ส่งคอร์ n เม็ดในรีเสิร์ฟ/แทรชของคู่แข่งไป to */
  | { do: 'opponentPileCores'; from: 'reserve' | 'trash'; n: number; to: 'reserve' | 'trash' | 'void'; /** 2VS2: กองของคู่แข่งที่นั่งนี้ (ไม่ระบุ = ที่นั่ง 0) */ seat?: 0 | 1 }
  /** ส่งคอร์ count เม็ดบนการ์ดต้นเหตุ (subject) ของเราลงแทรชเรา (คอร์ปกติก่อน) */
  | { do: 'subjectCoresToTrash'; count: number }
  /** Bunshin: สามารถนำใบบนสุดเด็คเราไม่เกิน max ใบไปวางคว่ำบนฟิลด์ (วางคอร์จากรีเสิร์ฟใบละ 1 เม็ด) กลายเป็นสปิริตร่างแยก (n: engine ใช้ภายใน) */
  | { do: 'bunshin'; max: number; n?: number }
  // ---------------- BS35 (การ์ดพิมพ์ BS23)
  /** ไชนิ่ง-เบรดรา: เลือกการ์ดในมือเรา 1 ใบที่ตรงตัวกรอง ในเทิร์นนี้คอสต์ของใบนั้น = จำนวนไลฟ์เรา (ตอนเอฟเฟกต์ทำงาน) */
  | { do: 'chosenHandCostLifeThisTurn'; filter: CardFilter }
  /** โบน-ไททาน็อกซ์: นำใบบนสุดเด็คเรา 1 ใบไปวางคว่ำใต้การ์ดนี้ */
  | { do: 'deckTopToUnder' }
  /** เกรซแคเทอร์พิลลาร์: เปิดใบบนสุดเด็คเรา 1 ใบ ตรง ifMatch = ทำ then แล้วการ์ดที่เปิดขึ้นมือ (ขึ้นมือไม่ได้ = ลงแทรช Q4506) */
  | { do: 'openTopToHand'; ifMatch: CardFilter; then: Step[] }
  /** เบต้า: สามารถวางการ์ดเน็กซัสในมือเรา 1 ใบ โดยไม่ต้องจ่ายคอสต์ */
  | { do: 'nexusFromHandFree' }
  /** ฟิแลนเดอร์: ทำลายเบรฟ 1 ใบที่รวมร่างกับการ์ดนี้ (เลือก) */
  | { do: 'destroySelfBrave' }
  /** เดดซอร์ด: ทำลายเบรฟของเรา 1 ใบ (ที่รวมร่างอยู่ หรืออยู่ในสถานะสปิริต) ตั้ง chosenId แล้วทำ then */
  | { do: 'destroyOwnBrave'; then?: Step[] }
  /** เดธไซธ์: เปิดใบบนสุดเด็คเราจนกว่าจะเจอการ์ดที่ตรงตัวกรอง (ไม่เกิน max ใบ) นำใบนั้นขึ้นมือ ที่เหลือลงแทรช */
  | { do: 'revealUntilTake'; filter: CardFilter; max: number }
  /** ฮันเมียวล์: ส่งคอร์บนการ์ดนี้กี่เม็ดก็ได้ลงแทรชเรา เม็ดละ BP+amount (จนจบการต่อสู้ · n = engine ใช้ภายใน) */
  | { do: 'selfCoresToTrashBuff'; amount: number; n?: number }
  /** สฟีเอล: ให้เอฟเฟกต์ "[รวมร่าง] เมื่อสปิริตนี้โจมตี" ทั้งหมดของการ์ดต้นเหตุ (เบรฟในสถานะสปิริตที่โจมตี) ทำงาน */
  | { do: 'runSubjectBraveAttack' }
  /** กราสไบนด์: ในเทิร์นนี้ สปิริตของคู่แข่งทั้งหมดฟื้นสภาพไม่ได้ */
  | { do: 'opponentNoRefreshThisTurn' }
  /** ดีปซีอิลลูชัน: ในเทิร์นนี้ อัญเชิญการ์ดสปิริต/เบรฟ 1 ใบ เสื่อมสภาพเน็กซัสของเรากี่ใบก็ได้ ใบละ = จ่ายแล้ว 1 คอสต์ (ใช้ได้ครั้งเดียว Q25255) */
  | { do: 'nexusExhaustPayThisTurn' }
  /** (engine ใช้ภายใน) จบท่อน Rush */
  | { do: 'rushEnd' }
  // ---------------- BS34 (การ์ดพิมพ์ BS22)
  /** เมสไซอาห์-ดราก้อน: เลือกเอฟเฟกต์ "[รวมร่าง] เมื่อสปิริตนี้โจมตี" ของเบรฟที่รวมร่างกับการ์ดนี้ 1 อย่าง ทำซ้ำอีกครั้ง (ไม่ทำก็ได้) */
  | { do: 'rerunBraveAttack' }
  /** บาลอร์ / สุสานหมื่นมาร: แยกเบรฟ (ที่ตรง braves) ออกจากสปิริตรวมร่างทุกตัวที่ตรง host ของผู้เล่นทุกคน (เจ้าของจัดคอร์เอง) */
  | { do: 'separateAllBraves'; host: CardFilter; braves?: CardFilter }
  /** โคนัน-บาวล์: นำเบรฟ 1 ใบของสปิริตรวมร่างของคู่แข่งที่กำลังโจมตีกลับขึ้นมือ */
  | { do: 'bounceAttackerBrave' }
  /** โรลไมไม: นำคอร์ 1 เม็ดจากการ์ดต้นเหตุ (สปิริตที่ถูกทำลาย · ยังรออยู่) มาวางที่ไลฟ์เรา */
  | { do: 'subjectCoreToLife' }
  /** เอตัวล์: ทำลายสปิริตของคู่แข่งที่กำลังโจมตี (เมื่อตรงตัวกรอง) */
  | { do: 'destroyAttacker'; filter?: CardFilter; /** SD10 แท่นยิงมังกร: BP ไม่เกิน N = [เอฟเฟกต์ทำลาย BP] (Charge เพิ่มขอบเขต Q24168) */ maxBp?: number }
  /** แกรนดิส: เลือกการ์ดสปิริตในแทรชเรา 1 ใบ แล้วทำเอฟเฟกต์ "เมื่อสปิริตนี้ถูกอัญเชิญ" 1 อย่างของใบนั้นเป็นเอฟเฟกต์ของการ์ดนี้ (cardId: engine ใช้ภายใน) */
  | { do: 'copyTrashSummonEffect'; excludeNames?: string[]; cardId?: string }
  /** ไอออน: แสดงการ์ดในมือเรา 1 ใบที่ตรงตัวกรองให้คู่แข่งเห็น (ตั้ง chosenId) แล้วทำ then */
  | { do: 'revealHandCard'; filter: CardFilter; then?: Step[] }
  /** ซอว์-สเนค: ในเทิร์นนี้ เอฟเฟกต์ของเราส่งคอร์บนสปิริตคู่แข่งไปรีเสิร์ฟ = เสื่อมสภาพสปิริตนั้น */
  | { do: 'exhaustOnCoreOffThisTurn' }
  /** ทริปเปิลเดดลี่: เลือกสปิริตของเรา count ตัว ส่งคอร์ทั้งหมดบนตัวเหล่านั้นไปรีเสิร์ฟเรา */
  | { do: 'ownSpiritsCoresToReserve'; count: number; /** (engine ใช้ภายใน) ตัวที่เลือกแล้ว */ picked?: string[] }
  /** ให้ Bunshin ของสปิริตของเรา 1 ตัวทำงาน (names = เฉพาะการ์ดชื่อนี้ · host = ผู้รวมร่างของเบรฟนี้) */
  | { do: 'activateAllyBunshin'; names?: string[]; host?: true }
  /** หงายสปิริตร่างแยกของเรา 1 ตัว: เป็นการ์ดสปิริต = อัญเชิญไม่จ่ายคอสต์ / การ์ดอื่น = ทิ้ง */
  | { do: 'flipClone' }
  /** (engine ใช้ภายใน) ส่งโซลคอร์บนการ์ดนี้ลงแทรชของเจ้าของ */
  | { do: 'cardSoulToTrash'; cardId: string }
  /** (engine ใช้ภายใน) สิงโตควันม่วง: ทิ้งใบบนสุดเด็คเรา n ใบ */
  | { do: 'millSelfN'; n: number }
  /** คำสาปบงการชีพ: ถ้าเบิร์สนี้ถูกสั่งใช้โดย Catalyze ในเทิร์นนี้การ์ดนี้ถือว่าไร้สี */
  | { do: 'colorlessIfCatalyzed' }
  // ---------------- BS11
  /** เลือกระบุสปิริต/อัลติเมทของคู่แข่ง count ตัว: ในเทิร์นนี้ทำความเสียหายแก่ไลฟ์เราไม่ได้ */
  | { do: 'noLifeDamageChosen'; count: number; filter: CardFilter; /** (engine ใช้ภายใน) ขยายจำนวนเป้าด้วย Dispersion แล้ว */ dispersed?: true }
  /** ในเทิร์นนี้ สปิริต/อัลติเมท 1 ตัว (ฝ่ายใดก็ได้) สูญเสียเอฟเฟกต์ทั้งหมดและรับเพิ่มไม่ได้ */
  | { do: 'negateChosenThisTurn'; filter: CardFilter; /** BS28 โกลด์เดียสเวฟ: เฉพาะการ์ดที่ step ก่อนหน้าเลือก (chosenId: ผู้รวมร่างของเบรฟที่ถูกทำลาย) */ chosen?: true; /** BS26 ราบิตต้า: เฉพาะในการต่อสู้นี้ */ untilBattleEnd?: true; /** SD23 เบิร์สสแนป: เฉพาะของคู่แข่ง · ในเทิร์นนี้โจมตี/ป้องกันไม่ได้ด้วย */ opponentOnly?: true; lock?: true }
  /** นำคอร์ในแทรชเรา (รวมโซลคอร์) ไม่เกิน max เม็ดมาวางบนสปิริตนี้ (ไม่ระบุ = ทั้งหมด) */
  | { do: 'trashCoresToSelf'; max?: number; /** BS24 เมกิโด: max × จำนวนนี้ */ per?: CountPer; /** BS35 หอกเพลิงระเบิดพลัง: วางบนการ์ดที่ step ก่อนหน้าเลือก (chosenId) แทนการ์ดนี้ */ toChosen?: true }
  /** นำคอร์ไลฟ์ของเรา count เม็ดมาวางบนสปิริตนี้ (ไม่นับเป็นการเสียไลฟ์ที่สั่งใช้เบิร์สได้) */
  | { do: 'ownLifeToSelf'; count: number }
  /** ส่งคอร์บนสปิริต/อัลติเมทของผู้เล่นทุกคนตัวละ 1 เม็ดลงแทรชเจ้าของ */
  | {
      do: 'coresOffEverySpirit';
      /** BS27 พอยซันเบรธ: ส่งออกจนเหลือ downTo เม็ด (แทนตัวละ 1 เม็ด) */
      downTo?: number;
      /** BS10 พิสเคกาเลออน: ไปรีเสิร์ฟของเจ้าของ (ไม่ระบุ = แทรช) */
      to?: 'reserve';
      /** ไม่รวมการ์ดนี้ */
      notSelf?: true;
      /** จั่ว 1 ใบต่อสปิริตที่คอร์กลายเป็น 0 เม็ดโดยเอฟเฟกต์นี้ */
      drawPerEmptied?: true;
      /** BSC22 เดสเปราโด: ฝั่งคู่แข่งส่งเพิ่มอีก N เม็ดต่อตัว */
      oppExtra?: number;
      /** P14 เดธเดมอน: เฉพาะการ์ดของคู่แข่ง */
      opponentOnly?: true;
      /** P14 เดธเดมอน: เฉพาะการ์ดที่ตรงตัวกรอง */
      filter?: CardFilter;
      /** BSC22 เดสเปราโด: ต่อสปิริตที่สูญสลาย (คอร์กลายเป็น 0) วางคอร์จากวอยด์บนการ์ดนี้ 1 เม็ด */
      voidPerEmptied?: true;
    }
  /** BSC01 ซาโตริดีมอน: ส่งคอร์บนสปิริตทั้งหมดของคู่แข่งไปรีเสิร์ฟคู่แข่ง จนเหลือตัวละ 1 เม็ด (ไม่ใช่การเล็งเป้า) */
  | { do: 'opponentCoresDownToOne'; /** BSC22 เชย์รอน: รวมอัลติเมทด้วย */ ultimates?: true; /** BSC22 เชย์รอน: ส่งไปแทรช (ไม่ระบุ = รีเสิร์ฟ) */ to?: 'reserve' | 'trash' }
  /** ในการต่อสู้นี้ สปิริตของเราที่กำลังโจมตีอยู่ได้รับเจ็มสีนี้เพิ่ม */
  | { do: 'symbolAttackerBattle'; color: Color; count: number }
  /** ทิ้งใบบนสุดเด็คเรา 1 ใบ แล้วทำ steps ของกรณีแรกที่ตรง ไม่ตรงเลย = นำการ์ดที่ทิ้งขึ้นมือ (otherwiseToHand) */
  | { do: 'millTopBranch'; cases: { filter: CardFilter; steps: Step[] }[]; otherwiseToHand?: true }
  /** ในเทิร์นนี้ สปิริต/อัลติเมทของคู่แข่งที่ตรงตัวกรองทั้งหมด เจ็มกลายเป็น 0 (รวมตัวที่ลงทีหลังในเทิร์น: กติกา 13 ข้อ 6) */
  | { do: 'symbolsZeroAllOpponent'; filter: CardFilter }
  /** ในการต่อสู้นี้ เมื่อเทียบ BP: ผู้โจมตีของเรามี Lv ≥ ผู้ป้องกัน = ไม่เทียบ BP และถือว่าไม่ถูกป้องกัน */
  | { do: 'battleLevelUnblock' }
  /** ในเทิร์นนี้ เอฟเฟกต์ของสปิริตเราที่ชื่อมีคำเหล่านี้ ถือว่าได้ส่งโซลคอร์ลงแทรชแล้ว (ลองฟิลด์) */
  | { do: 'soulCostFreeThisTurn'; nameIncludes: string[] }
  /** (engine ใช้ภายใน) นำการ์ดเหล่านี้บนสนามกลับไปที่ to (เด็คหลายใบ = เรียงลำดับได้) */
  | { do: 'returnCardsTo'; cardIds: string[]; to: 'hand' | 'deckTop' | 'deckBottom' }
  // ---------------- BS13 หกเทพพิสุทธิ์
  /** ส่งคอร์ทั้งหมด (รวมโซลคอร์) บนการ์ดของคู่แข่งที่ตรงตัวกรองทั้งหมดลงแทรชคู่แข่ง (เดธ-กัล-วาดอส) */
  | { do: 'opponentAllCoresToTrash'; filter: CardFilter }
  /** ทำลายการ์ดต้นเหตุ (subject) ของคู่แข่ง (เจียส: ตัวที่เสื่อมสภาพโดยเอฟเฟกต์ของเรา) */
  /** all = ต้นเหตุทุกใบของเบิร์ส (รวมเบรฟที่รวมร่างอยู่) */
  | { do: 'destroySubject'; all?: true }
  /** BS30 วิหารบูชาจักรพรรดิเทพ: เสื่อมสภาพการ์ดต้นเหตุ (ของคู่แข่ง) */
  | { do: 'exhaustSubject' }
  /** BS30 โรโบรอฟ: สลับ (โซลคอร์) ในไลฟ์เรากับคอร์ปกติบนการ์ดนี้ 1 เม็ด แล้วทำ then (สลับไม่ได้ = ไม่ทำ) */
  | { do: 'swapLifeSoulSelf'; then: Step[] }
  /** BS30 ชินชิลล่า: เลือกการ์ดสปิริตในแทรชของคู่แข่ง 1 ใบ แล้วคู่แข่งอัญเชิญลงสนามของคู่แข่งโดยไม่จ่ายคอสต์ (คู่แข่งวางคอร์เอง) */
  | { do: 'summonOppTrashFree'; filter: CardFilter }
  /** BS30 เทพมารมายากล: ในการต่อสู้นี้ ป้องกันได้เฉพาะตัวที่ตรงตัวกรองนี้ (battle.blockFilter) */
  | { do: 'battleBlockOnly'; filter: CardFilter }
  /** BS30 ม้าดาว โคลุตโต: นำเบรฟที่รวมร่างอยู่ทั้งหมดของคู่แข่งกลับขึ้นมือ */
  | { do: 'opponentBravesToHand' }
  /** BS30 แอปส์: ผู้เล่นทุกคนทิ้งการ์ดในมือ 1 ใบพร้อมกัน (เราเลือกก่อน คู่แข่งเลือกโดยยังไม่เห็น แล้วทิ้งพร้อมกัน) · คอสต์การ์ดของคู่แข่งต่ำกว่าของเรา = then */
  | { do: 'discardDuel'; then: Step[]; /** (ภายใน) การ์ดที่เราเลือกแล้ว */ mine?: string; /** (ภายใน) รอคู่แข่งเลือก */ phase?: 'opp' }
  /**
   * เทนคาฟุบุ: อัลติเมทของเราสีละ 1 ตัว (แดง/ม่วง/เขียว/ขาว/เหลือง/ฟ้า ตัวละครั้ง) ที่ไม่ใช่ชื่อ excludeNames แสดงผล Soul Drive ของตัวเอง
   * Soul Drive ของการ์ด = ตัวเลือกใน chooseOne ที่ขึ้นต้นด้วย soulToVoid (ทำส่วนที่ต่อจาก soulToVoid โดยไม่ต้องจ่ายโซลคอร์ของตัวนั้น)
   * colorIdx / used = (engine ใช้ภายใน) สีถัดไปที่ต้องเลือก / ตัวที่เลือกแล้ว
   */
  | { do: 'soulDriveOthers'; excludeNames: string[]; /** BS30 เดเฟล: เฉพาะอัลติเมทชื่อเหล่านี้ (ใช้กับ any) */ names?: string[]; colorIdx?: number; used?: string[]; /** SD36 บรัม-ซันด์: Soul Drive 1 อย่างของอัลติเมทเราตัวไหนก็ได้ (ไม่แยกสี) */ any?: true }
  // ---------------- BS14
  /**
   * U Trigger (กติกา 05 ข้อ 4): นำการ์ดใบบนสุดเด็คคู่แข่ง 1 ใบไปวางที่แทรช (ไม่ใช่ [เอฟเฟกต์ทิ้งเด็ค])
   * คอสต์ของการ์ดนั้นต่ำกว่าคอสต์ของอัลติเมทนี้ (บนสนาม) = ฮิต → ทำ then (CountPer uTriggerCost = คอสต์ของการ์ดที่วาง)
   */
  | { do: 'uTrigger'; then: Step[]; /** BS16 เบลิท: U Trigger ตอนอัลติเมทนี้ถูกทำลาย (ไม่อยู่บนสนามแล้ว: เทียบกับคอสต์บนการ์ด) */ fromTrash?: true; /** (engine ใช้ภายใน) 2VS2: เลือกเด็คของคู่แข่งแล้ว (then ทำหลังคืนที่นั่งคู่แข่ง) */ seatPicked?: true; /** (engine ใช้ภายใน) BS17 ออร์แกนปีกทองคำ: วางที่แทรชแล้ว รอตัดสินฮิต */ milledId?: string; /** BSC03 Double U Trigger: วางใบบนสุด 2 ใบ แต่ละใบที่คอสต์ต่ำกว่า = ฮิต (item.uTriggerHits) */ double?: true; /** BS29 แม็กนาไมเซอร์ Triple U Trigger: 3 ใบ (แบบ double) */ triple?: true; /** BS24 กริฟฟอน: ทำซ้ำตามจำนวนนี้ */ per?: CountPer; /** (engine ใช้ภายใน) กริฟฟอน: ครั้งที่เพิ่มครั้งนี้ (ตรวจจำนวนใหม่ก่อนทุกครั้ง · Q193622) */ repeatAt?: number }
  /** "หลังจบเทิร์นนี้ เราได้เล่นเทิร์นของเราอีก 1 เทิร์น" · key = เกมละ 1 ครั้ง (เงื่อนไข oncePerGameFree) */
  | { do: 'extraTurn'; key?: string }
  /** "ในเอฟเฟกต์นี้ คู่แข่งไม่สามารถสั่งใช้เบิร์ส 'หลังจากสปิริตของเราถูกทำลายโดยคู่แข่ง'" (เฟลมบรีซ) */
  | { do: 'noDestroyBurstThisEffect' }
  /** นำเบรฟของสปิริตรวมร่างของคู่แข่ง 1 ใบกลับขึ้นมือ / กลับไปไว้บนสุดเด็ค (optional = "สามารถ") */
  | { do: 'bounceOpponentBrave'; to?: 'hand' | 'deckTop' | /** BSC05 คิริกะ */ 'deckBottom'; optional?: true }
  // ---------------- BS14 ม่วง
  /** Curse (เมื่อจบการต่อสู้): ทำลายสปิริตของคู่แข่งที่ป้องกันอยู่ตอนตัดสินผลการต่อสู้ 1 ตัว (ใช้ใน atBattleEnd) */
  | { do: 'curseResolve'; /** BS23 แคปพรินเมล: เฉพาะผู้ป้องกันที่ตรงตัวกรอง (Lv1) */ filter?: CardFilter; /** BS21 ถ้ำโลงศพมืดมิด: Curse แบบ "เมื่อป้องกัน" = ทำลายผู้โจมตีที่โจมตีอยู่ตอนตัดสินผล */ attacker?: true }
  /** แก๊สอุซางิ: ทิ้งการ์ดที่วางแสดงนอกมือของคู่แข่ง count ใบ (เราเลือก) */
  | { do: 'discardOpponentShown'; count: number; per?: CountPer }
  /** เควตซัลโคอาตล์: นำคอร์ (ไม่ใช่โซลคอร์: โซลคอร์ไปไลฟ์ไม่ได้ถ้าเอฟเฟกต์ไม่ระบุ) บนการ์ดของเราที่ตรงตัวกรอง 1 เม็ด มาวางที่ไลฟ์ของเรา */
  | { do: 'allyCoreToLife'; filter: CardFilter; /** BSC06 เทพมารศักดิ์สิทธิ์: จากการ์ดนี้ (ผู้รวมร่าง) เท่านั้น */ self?: true }
  // ---------------- BS15 เขียว
  /** แชโดว์ลีฟ: ให้ Bunshin ของสปิริตของเรา 1 ตัวทำงาน (ใช้จำนวนสูงสุดของ Bunshin ที่มี) */
  | { do: 'activateBunshin' }
  /** BS17 ไนท์ไอบิส: Bunshin ของสปิริตทั้งหมดของเราทำงาน (ทีละตัว) */
  | { do: 'activateBunshinAll' }
  /** BS17 ไนท์ไอบิส: เลือกสปิริตร่างแยกของเราที่ฟื้นสภาพ 1 ตัว (ไม่ใช่ subject) มาซ้อน = เสื่อมสภาพตัวนั้น แล้วในการต่อสู้นี้ subject ถือว่ามีคอสต์/BP/เจ็มตามนี้ */
  | { do: 'cloneStack'; cost: number; bp: number; symbols: number }
  // ---------------- BS15 เหลือง
  /** มิเรฟา: เปิดการ์ดใบบนสุดเด็คเรา ตรงตัวกรอง = ทำ then · หลังจากนั้นนำการ์ดที่เปิดขึ้นมือ */
  | { do: 'revealTopIf'; filter: CardFilter; then: Step[] }
  // ---------------- BS23
  /** เจมิไนซ์: เปิดใบบนสุดเด็คเรา 1 ใบ ตรงตัวกรอง = อัญเชิญโดยไม่ต้องจ่ายคอสต์ · อื่น ๆ (หรืออัญเชิญไม่ได้) = ขึ้นมือ */
  | { do: 'revealTopSummonOrHand'; filter: CardFilter }
  /** ลิบรา-โกเล็ม: ในการต่อสู้นี้ ขณะที่สปิริตนี้ (ผู้โจมตี) อยู่ในรูปแบบฟื้นสภาพ ไลฟ์ของคู่แข่งจะไม่ลดลง */
  | { do: 'noLifeDamageWhileRefreshed' }
  /**
   * ดราโกนิก-ทอรัส / เบรฟทอรัส (trigger blocked): เทียบจำนวนเจ็มของสปิริตนี้กับผู้ป้องกัน ต่อเจ็มที่มากกว่า 1 เม็ด ส่งคอร์ไลฟ์คู่แข่ง 1 เม็ดไปรีเสิร์ฟ
   * bonus = เจ็มเพิ่มตอนเทียบ (ต่อจำนวนนี้ 1 เม็ด) เมื่อการ์ดนี้อยู่ที่เลเวล bonusLevels
   */
  | { do: 'symbolCompareLife'; bonus?: CountPer; bonusLevels?: number[]; /** BS30 ดราโกนิก-ทอรัส REVIVAL: ไลฟ์ไปแทรชคู่แข่ง */ to?: 'trash' }
  /** แอสเคลปิโอซ (เมื่อสปิริตนี้ป้องกัน): ส่งคอร์ทั้งหมดบนผู้โจมตีของคู่แข่งไปวอยด์ */
  | { do: 'battleOpponentCoresToVoid' }
  /** นีโอ เคลเบโรด: ระบุการ์ดของเราที่ตรงตัวกรอง 1 ใบ แล้วสปิริตนี้ BP+ เท่ากับ BP ของการ์ดนั้น (จนจบการต่อสู้) */
  | { do: 'buffSelfByChosenBp'; filter: CardFilter }
  /** ยามาโตะ: ในเทิร์นนี้ เมื่ออัลติเมทของเราถูกป้องกันโดยสปิริตของคู่แข่ง ส่งคอร์ไลฟ์คู่แข่ง 1 เม็ดไปรีเสิร์ฟ */
  | { do: 'ultBlockedLifeThisTurn' }
  /** (engine ใช้ภายใน) อควา-เอลิซิออน: รีเฟรชสเต็ป เจ้าของเทิร์นเลือกสปิริตที่ไม่ได้รวมร่าง 1 ตัวจาก ids ที่จะฟื้นสภาพ */
  | { do: 'refreshStepPick'; ids: string[] }
  /** โคริสทัล: ในการต่อสู้นี้ การ์ดนี้จะไม่ถูกทำลาย */
  | { do: 'battleIndestructibleSelf' }
  /** BS27 เฟลมแบริเคด: ในการต่อสู้นี้ สปิริตของเรา 1 ตัวที่ตรงตัวกรองจะไม่ถูกทำลายจากการเทียบ BP */
  | { do: 'battleNoBpDestroyChosen'; filter: CardFilter }
  /** อองจู / โซเฟีย (U Trigger ฮิต): ในการต่อสู้นี้ ไม่ถูกป้องกันโดยสปิริตคู่แข่งที่คอสต์ไม่เกินคอสต์ของการ์ดที่ U Trigger วางที่แทรช */
  | { do: 'uTriggerCostUnblock' }
  /** มิคาฟาร์ (U Trigger ฮิต): เทิร์นนี้ 1 ครั้ง เมื่อเอฟเฟกต์เมจิคของเรานำสปิริตคู่แข่งกลับขึ้นมือ/เข้าเด็ค = ไลฟ์คู่แข่ง 1 เม็ดไปรีเสิร์ฟ */
  | { do: 'magicBounceLifeThisTurn' }
  /** แบทเทิลแคนเซิล: ตอนตัดสินผลการต่อสู้ จบการต่อสู้โดยไม่เทียบ BP */
  | { do: 'battleNoCompare' }
  /** BS28 โลกจันทราฯ: ตอนตัดสินผลการต่อสู้นี้ ไม่เทียบ BP และถือว่าผู้โจมตีของเราไม่ถูกป้องกัน */
  | { do: 'battleAsUnblocked'; /** SD15 แอกเซลา: เฉพาะเมื่อผู้ป้องกันทุกตัวมี BP ต่ำกว่าผู้โจมตีตอนตัดสินผล (Q16641) */ belowAttackerBp?: true; /** BS19 กาเบรียลเลน: เฉพาะเมื่อผู้ป้องกันทุกตัวมี BP ไม่เกินค่านี้ตอนตัดสินผล */ maxBlockerBp?: number }
  /** BS28 สวอลโลว์เทล (Trigger Counter): การ์ดที่ U Trigger ของคู่แข่งฮิตตรงตัวกรอง = ทำ steps */
  | { do: 'ifUTriggerCard'; filter: CardFilter; steps: Step[] }
  /** จดว่าใช้แล้ว (เกมละ 1 ครั้ง · เงื่อนไข oncePerGameFree) */
  | { do: 'markOncePerGame'; key: string }
  /** BS28 บับบลี่คอนฟิวส์: ในการต่อสู้นี้ การโจมตีของสปิริต/อัลติเมทของคู่แข่งไม่ทำให้ไลฟ์ของเราลดลง */
  | { do: 'battleLifeShield'; /** BS24 แบร์ดอีเกิล: ไลฟ์ของคู่แข่ง (การโจมตีนี้ไม่ทำให้ไลฟ์คู่แข่งลดลง) */ opponent?: true }
  /** BS24 แกครักซ์: ในการต่อสู้นี้ U Trigger ของการ์ดนี้ไม่ทำงาน */
  | { do: 'skipUTriggerThisBattle' }
  /** BS24 คอร์ลอสต์: ส่งคอร์ของการ์ดคู่แข่งที่โจมตีอยู่ (ตรงตัวกรอง) ไปรีเสิร์ฟจนเหลือ 1 เม็ด */
  | { do: 'attackerCoresDownToOne'; filter: CardFilter }
  /** BS24 เบรฟพิออซ: สามารถนำคอร์ไลฟ์ของเรากี่เม็ดก็ได้ไปแทรช แล้วทำ then ต่อ 1 เม็ด */
  | { do: 'ownLifeToTrashAny'; then: Step; /** (engine ใช้ภายใน) จำนวนที่เลือก */ n?: number }
  /** BS24 อัลฟาร์ด: ในการต่อสู้นี้ ถ้าการ์ดนี้ถูกทำลายจากการเทียบ BP เพียงฝ่ายเดียว ทำลายการ์ดคู่แข่งที่ต่อสู้อยู่ 1 ตัว */
  | { do: 'battleLossRevenge' }
  /** BS24 ไดเมนชันชิลด์: ในการต่อสู้นี้ ไลฟ์เราลดจากผู้โจมตีที่ตรงตัวกรอง = ทำลายผู้โจมตีนั้น (ลดไปแล้วตอนเบิร์สถูกสั่งใช้ = ทำลายทันที) */
  | { do: 'battleDestroyOnLifeHit'; filter: CardFilter }
  /** BS24 ซิกูร์ด: นำเบรฟของเราบนฟิลด์ (ยืนเดี่ยว/รวมร่างตัวอื่น) ที่ตรงตัวกรอง มารวมร่างกับสปิริตนี้ · ย้ายได้ = ทำ then */
  | { do: 'braveOntoSelfFromField'; filter: CardFilter; then?: Step[] }
  /** BS28 บับบลี่คอนฟิวส์: ระบุสปิริต/อัลติเมทของคู่แข่ง count ตัว แล้ว (สามารถ) จัดคอร์ของตัวที่ระบุใหม่ (แต่ละตัวอย่างน้อย 1 เม็ด) · picked = engine ใช้ภายใน */
  | { do: 'rearrangeOpponentCores'; count: number; filter: CardFilter; picked?: string[] }
  /** BS28 คาน่อน: ในเทิร์นนี้ สปิริต/อัลติเมทของคู่แข่งทั้งหมดที่ตรงตัวกรอง BP-amount · destroyAtZero = ทำลายตัวที่กลายเป็น BP0 */
  | { do: 'debuffAllOpponent'; amount: number; filter: CardFilter; destroyAtZero?: true; /** BS30 ไฟเอล: "ในการต่อสู้นี้" */ untilBattleEnd?: true; /** BS35 ดูเรียลบาที่ 27: amount × จำนวนนี้ */ per?: CountPer }
  /** BS30 ไฟเอล: นำคอร์จากไลฟ์ของเรา count เม็ดไปวอยด์ */
  | { do: 'ownLifeToVoid'; count: number; /** P15 เกลเบโรด: ส่งลงแทรชเราแทนวอยด์ */ to?: 'trash'; /** เบิร์สของเราเปิดจากเอฟเฟกต์นี้ไม่ได้ */ noBurst?: true }
  /** P15 ฮาโลวีน ฟูริน: เลือกสปิริต/อัลติเมทของคู่แข่ง 2 ตัว แล้วสลับคอร์ทั้งหมดของทั้งสอง (first = ตัวแรกที่เลือกแล้ว: engine ใช้ภายใน) */
  | { do: 'swapOpponentCores'; first?: string }
  /** BS35 ก็อด-เซคส์ -รูปแบบจุดจบ- (ใช้จากการ์ดในมือ): สลับการ์ดนี้กับสปิริตของเราที่ตรงตัวกรอง 1 ตัวในรูปแบบเดียวกัน (ไม่ใช่การอัญเชิญ · คอร์/เบรฟ/สถานะ/ผลที่ได้รับ/การโจมตี-ป้องกัน ติดไปกับการ์ดใหม่ · ใบเดิมขึ้นมือ) */
  | { do: 'swapFromHand'; filter: CardFilter }
  /** BS35 เกรย์ซัส: ให้เอฟเฟกต์ "เมื่อสปิริตนี้สูญสลาย/ถูกทำลายโดยคู่แข่ง" ของสปิริตเรา 1 อย่างทำงาน โดยไม่ต้องสูญสลาย/ถูกทำลาย */
  | { do: 'triggerAllyDeathEffect' }
  /** BS35 ซอน-ซาร์ก: การ์ดนี้ (ที่รอลงแทรชหลังถูกทำลาย/สูญสลาย) คงอยู่บนฟิลด์ในรูปแบบฟื้นสภาพ + คอร์จากวอยด์ voidCores เม็ด */
  | { do: 'staySelfFromWaiting'; voidCores: number; /** BS30 ยูนิกอนท์: การ์ดต้นเหตุ (subject) แทนการ์ดนี้ */ subject?: true; /** BS28 ริชาร์ดที่ 1: คงอยู่ในรูปแบบเสื่อมสภาพ */ exhausted?: true; /** BS28 โรเซตต์: คงอยู่ในรูปแบบเดิม */ sameState?: true }
  /** BS35 ซอน-ซาร์ก: คู่แข่งเลือกสปิริต/อัลติเมทของตัวเอง 1 ตัว แล้วส่งคอร์ทั้งหมดของตัวนั้นลงรีเสิร์ฟ */
  | { do: 'opponentClearsOwnCores'; filter: CardFilter; /** BS22 ทริปเปิลเดดลี่: N ตัว (คนละตัว) */ count?: number; exclude?: string[] }
  /** BS35 ดีเอส-เรย์ส (ภาษีการใช้เมจิค): นำคอร์ count เม็ดจากสปิริต/อัลติเมทของเราไปวอยด์ (แบ่งได้หลายตัว · บังคับ) */
  | { do: 'ownSpiritCoresToVoid'; count: number }
  /** (engine ใช้ภายใน) BS35 กลอเรียส-ชีพ: ทิ้งเด็คเรา count ใบแล้ว = ไลฟ์ไม่ลดครั้งนี้ (battle.lifeGuard = 'used' / item ที่รอ = lifeGuarded) */
  | { do: 'lifeGuardMill'; count: number; battle?: true }
  /** (engine ใช้ภายใน) BS28 lifeLossOutsideGuard: ทิ้งการ์ดนอกมือใบนี้ แล้วไลฟ์ไม่ลดครั้งนี้ */
  | { do: 'lifeGuardOutside'; cardId: string }
  /** BS29 รีแอคทีฟแบริเออร์: ทิ้งการ์ดนี้จากมือ → ไลฟ์ลดเพียง 1 (แล้วถามจ่ายคอสต์ใช้ [Flash]) */
  | { do: 'lifeGuardHand'; cardId: string }
  /** P15 สปิริตซานต้า: ผู้เล่นแต่ละคนเปิดใบบนสุดเด็คตัวเอง 1 ใบ การ์ดที่ตรงตัวกรองอัญเชิญไม่จ่ายคอสต์ได้ (คู่แข่งก่อน แล้วเรา) ไม่อัญเชิญ = ไว้ใต้สุดเด็ค */
  | { do: 'eachRevealSummon'; filter: CardFilter }
  /** (แสดงผลอย่างเดียว) การ์ดของเราที่ตรงตัวกรองเรืองแสง "เอฟเฟกต์ถาวร" (บรรทัด textOnly ของการ์ดนั้น) · BS16 โฟคาลอร์: ผลอยู่ในสคริปต์ของเบลเซบีท */
  | { do: 'glowAllies'; filter: CardFilter }
  /** PX15 ซีคเวิร์ม-โนวา: เลือกสปิริตของเรา 1 ตัวที่ตรงตัวกรอง ส่งคอร์ทั้งหมดบนตัวนั้นไปแทรชเรา แล้วทำ then */
  | { do: 'chosenAllyCoresToTrash'; filter: CardFilter; then?: Step[] }
  /** (engine ใช้ภายใน) BS30 เวก้า: เบรฟของเราที่รวมร่างอยู่ ออกจากผู้รวมร่างขึ้นมือ (ผู้รวมร่างอยู่ต่อ) */
  | { do: 'braveIdToHand'; braveId: string }
  /** BS30 เฟเธอร์ล็อค: ในเทิร์นนี้ การ์ดของผู้เล่นทุกคนที่ตรงตัวกรองทั้งหมดโจมตี/ป้องกันไม่ได้ (รวมตัวที่ลงมาทีหลัง) */
  | { do: 'lockFilterThisTurn'; filter: CardFilter }
  /** BS30 เชดาร์: ในการต่อสู้นี้ สปิริต/อัลติเมทของคู่แข่งที่ต่อสู้กับการ์ดนี้ BP-amount */
  | { do: 'debuffBattleFoes'; amount: number }
  // ---------------- BS15 ฟ้า
  /** ม่อนโกคู: BP ของการ์ดนี้เพิ่มเป็น 2 เท่า (จนจบการต่อสู้นี้) */
  | { do: 'doubleBpSelf' }
  /** แกลเลียน โกเล็ม: เลือกระบุสปิริตคู่แข่ง 1 ตัว ในเทิร์นนี้คู่แข่งต้องป้องกันด้วยสปิริตนั้นถ้าทำได้ */
  | { do: 'forceBlockChosen'; filter: CardFilter };

/** ขอบเขตของ BP+ ถาวร */
export type StaticScope =
  | { self: true }
  /** สปิริตเผ่านี้ของเราทั้งหมด */
  | { ownFamily: string }
  /** สปิริตเราที่ชื่อมีคำใดคำหนึ่งนี้ทั้งหมด */
  | { ownNamed: string[] }
  /** สปิริตเราทั้งหมดที่ตรงเงื่อนไข (สี / เผ่า / มี Soul Core) */
  | { ownSpirits: { color?: Color; family?: string; soul?: true } }
  /** สปิริตเราทั้งหมดที่ตรงตัวกรอง (BS07: ทีม / Solo Part) */
  | { own: CardFilter }
  /** (เบรฟ granted) ผู้รวมร่าง และสปิริตเราทั้งหมดที่อยู่ทีมเดียวกันกับผู้รวมร่าง */
  | { sameTeam: true };

/**
 * เหตุการณ์ที่ trigger รอ
 * - attack / summon: สปิริตนี้โจมตี / ถูกอัญเชิญ
 * - soulEvolvedOnto: Soul Core ถูกนำมาวางบนสปิริตนี้โดย [Evolution]
 * - allyDepletedByEvolution: สปิริตอื่นของเราสูญสลายโดย [Evolution]
 * - blockKeyword: [True-Rage] หรือ [Consecutive Blade] ของสปิริตเราทำงาน
 * - block: สปิริตนี้ป้องกัน
 * - allyAttack: สปิริตเรา (รวมตัวนี้) ที่ตรง subject โจมตี
 * - attackHitLife: การโจมตีของสปิริตนี้ทำให้คู่แข่งเสียไลฟ์
 * - allyAttackHitLife: การโจมตีของสปิริตเรา (ตรง subject) ทำให้คู่แข่งเสียไลฟ์
 */
export type TriggerEvent =
  | 'attack'
  /** BS28 ริโวล-ทีก้า: Bombard ของเราไม่ทำให้ไลฟ์คู่แข่งลดลง */
  | 'bombardMissed'
  /** BS28 มิสต์แบท: หลังจากเอฟเฟกต์ Accel ของเราทำงานจบ */
  | 'allyAccelResolved'
  /** BS27 คาโมโนะ: เด็คของคู่แข่งถูกทิ้งโดยเอฟเฟกต์ของคู่แข่งเอง (คู่กับ oppDeckMilled = โดยเอฟเฟกต์ของเรา) */
  | 'oppSelfMilled'
  /** BS27 เคียว-ฮอร์น: สปิริตของเราใช้ Mealtiply (เปิดการ์ดแล้ว · item.mealtiplyTotal = คอสต์รวมของการ์ดที่เปิด) */
  | 'allyMealtiply'
  /** BS27 ฟรอมาจ: สปิริตถูกอัญเชิญด้วย Mealtiply ของเรา (item.milled = การ์ดที่ Mealtiply นั้นทิ้งลงแทรช) */
  | 'mealtiplySummoned'
  /** BS28 บลูบลูเบอร์รี่: Mealtiply ของเราไม่ได้อัญเชิญสปิริต (subject = สปิริตที่ใช้ Mealtiply นั้น) */
  | 'mealtiplyMissed'
  /** BS29 เวอร์ทูสไอแลนด์: การ์ดในมือเราถูกทิ้งโดยเอฟเฟกต์ของผู้เล่นคนใดก็ได้ */
  | 'ownHandDiscarded'
  /** BS30 วิหารบูชาจักรพรรดิเทพ: สปิริต/อัลติเมทของคู่แข่งรวมร่าง (subject = ผู้รวมร่าง) */
  | 'oppBraved'
  | 'summon'
  | 'soulEvolvedOnto'
  | 'allyDepletedByEvolution'
  | 'blockKeyword'
  | 'block'
  | 'allyAttack'
  /** BS24 ริเจลเอดจ์: การ์ดนี้ฟื้นสภาพด้วยเอฟเฟกต์ */
  | 'refreshedByEffect'
  /** BS24 โบน-ท็อปส์: การ์ดของคู่แข่งฟื้นสภาพด้วยเอฟเฟกต์ (subject = การ์ดนั้น) */
  | 'oppRefreshed'
  /** BS19 ชิงช้าสวรรค์ปีกนภา: สปิริตของคู่แข่งกลายเป็น BP0 เป็นครั้งแรกของเทิร์น (ด้วยเอฟเฟกต์ BP-) */
  | 'oppFirstBpZero'
  /** BS19 ฟอร์เทรสคิวบ์: การ์ดของเราฟื้นสภาพด้วยเอฟเฟกต์ (subject = การ์ดนั้น · หลายตัวในเอฟเฟกต์เดียว = batch เดียวกัน ใช้คู่กับ oncePerBatch) */
  | 'allyRefreshed'
  /** BS24 ป่าเสียบหอก: การ์ดถูกวางใต้สปิริต/อัลติเมทของคู่แข่ง (subject = การ์ดที่มีการ์ดใต้) */
  | 'oppUnderPlaced'
  | 'attackHitLife'
  | 'allyAttackHitLife'
  /** BS17 ผลของหญ้าเขี้ยวมรกต: U Trigger ของอัลติเมทของเราฮิต (subject = อัลติเมทนั้น) */
  | 'allyUTriggerHit'
  /** BS17 เพนตัน / พาวเวอร์ดาวน์: การ์ดนี้ถูกวางจากเด็คเราที่แทรชโดย U Trigger ของคู่แข่ง (คู่กับ milledByOpponent) */
  | 'uTriggeredByOpponent'
  /** BS26 เครื่องบินรบปเทรา (การ์ดในมือ): U Trigger ของเราถูก Guard */
  | 'uTriggerGuarded'
  /** BS26 หุบเขาใหญ่ไกน่าร็อค: การ์ดของคู่แข่งถูกอัญเชิญ (subject = การ์ดนั้น) */
  | 'oppSummoned'
  /** BS17 เหมืองแร่หายาก: ไลฟ์ของคู่แข่งลดลง */
  | 'oppLifeLost'
  /** เราทิ้งเด็คคู่แข่งด้วยเอฟเฟกต์ (subject = สปิริตที่เป็นเจ้าของเอฟเฟกต์นั้น) */
  | 'oppDeckMilled'
  /** การ์ดนี้ถูกทำลายโดยคู่แข่ง (ต่อสู้หรือเอฟเฟกต์) */
  | 'destroyedByOpponent'
  /** การ์ดนี้ถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง (ไม่นับการต่อสู้) */
  | 'destroyedByOpponentEffect'
  /** การ์ดนี้ถูกทำลาย (โดยใครก็ได้) */
  | 'destroyed'
  /** สปิริตเรา (subject) ถูกทำลาย */
  | 'allyDestroyed'
  /** สปิริตเรา (subject) ถูกอัญเชิญ */
  | 'allySummoned'
  /** การ์ดนี้ถูกทิ้งจากเด็คโดยเอฟเฟกต์ของคู่แข่ง (การ์ดอยู่ในแทรชแล้ว) */
  | 'milledByOpponent'
  /** BS16 บาคูลัส: เด็คของเราถูกทิ้งโดยเอฟเฟกต์ทิ้งเด็คของคู่แข่ง (ตัวกรอง milled) */
  | 'allyDeckMilled'
  /** เราเสียไลฟ์ */
  | 'lifeLost'
  /** เราใช้การ์ดเมจิค (ทำงานหลังเอฟเฟกต์ของเมจิคนั้น) */
  | 'allyMagicUsed'
  /** สปิริตนี้ (ที่โจมตี) ถูกป้องกัน */
  | 'blocked'
  /** สปิริตเรา (subject) ที่โจมตีถูกป้องกัน */
  | 'allyBlocked'
  /** BS16 มูนโบว์ ดรากูน: การ์ดนี้ถูกทำลาย/สูญสลายโดยเอฟเฟกต์ของสปิริต/อัลติเมท (ของผู้เล่นใดก็ได้) */
  | 'destroyedBySpiritEffect'
  /** การ์ดของคู่แข่งถูกทำลายโดยการ์ดของเรา (subject = การ์ดของเราที่ทำลาย) */
  | 'oppDestroyed'
  /** การ์ดของเรา (subject) เสื่อมสภาพ (เอฟเฟกต์ / โจมตี / ป้องกัน) */
  | 'allyExhausted'
  /** การ์ดของคู่แข่ง (subject) เสื่อมสภาพ */
  | 'oppExhausted'
  /** เอนด์สเต็ปของคู่แข่ง */
  | 'oppEndStep'
  /** มือของคู่แข่งเพิ่มขึ้นโดยเอฟเฟกต์ (step opponentDiscards.perHandIncrease = ต่อจำนวนใบ) */
  | 'oppHandIncreased'
  /** BS30 กรีด-ด็อก: การ์ดในมือของคู่แข่งลดลง (ตรวจท้าย action) */
  | 'oppHandDecreased'
  /** เอนด์สเต็ปของเรา */
  | 'endStep'
  /** เริ่มแอทแท็คสเต็ปของคู่แข่ง */
  | 'oppAttackStepStart'
  /** BS35 No.44 บิ๊กมินิท: เรานำสปิริต/อัลติเมทของคู่แข่งกลับขึ้นมือ (เอฟเฟกต์ละครั้ง · subject = ตัวแรก) */
  | 'oppReturnedToHand'
  /** BS35 นครกำแพงเมือง: การ์ดในเด็คของเราถูกทิ้ง (ทุกทาง · milled = การ์ดที่ถูกทิ้ง) */
  | 'ownDeckMilled'
  /** BS35 เทือกเขาซากมังกร: เบรฟของสปิริตรวมร่างของเราถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง (subject = เบรฟนั้น) */
  | 'allyBraveDestroyedByOpponent'
  /** เริ่มแอทแท็คสเต็ปของเรา */
  | 'ownAttackStepStart'
  /** คู่แข่งจั่วการ์ด */
  | 'oppDrew'
  /** BS14: เราจั่วการ์ด (ทุกแบบ) */
  | 'selfDrew'
  /** เบิร์สของคู่แข่งถูกสั่งใช้ (ใช้กับ zone: 'hand') */
  | 'oppBurstActivated'
  /** การ์ดนี้สูญสลายโดยเอฟเฟกต์ของคู่แข่ง (ถูกถอดคอร์) */
  | 'depletedByOpponent'
  /** สปิริตนี้ (ที่โจมตี) ไม่ถูกป้องกัน */
  | 'unblocked'
  /** สปิริต/อัลติเมทของคู่แข่ง (subject) โจมตี */
  | 'oppAttack'
  /** สตาร์ทสเต็ปของเรา */
  | 'startStep'
  /** BS25 ทวีปพลิกผัน: คอร์สเต็ปของเรา (หลังได้รับคอร์) */
  | 'coreStep'
  /** สปิริตนี้ On Stage (การ์ดกลับไปใต้เด็คแล้ว) */
  | 'onStage'
  /** สปิริตของเรา (subject = ตัวที่ On Stage) On Stage */
  | 'allyOnStage'
  /** สปิริตของเรา (subject) ป้องกัน */
  | 'allyBlock'
  /** คู่แข่งใช้งานการ์ดเมจิค (subject = เมจิคนั้น ทำงานก่อนเอฟเฟกต์ของเมจิค) */
  | 'oppMagicUse'
  /** SJ13 ฟอร์โมซา-101: คู่แข่งใช้การ์ดเมจิค → หลังเอฟเฟกต์ของเมจิคนั้นทำงาน (subject = เมจิคใบนั้น · ปลุกพร้อม allyMagicUsed ของฝ่ายที่ใช้) */
  | 'oppMagicUsed'
  /** สตาร์ทสเต็ปของคู่แข่ง */
  | 'oppStartStep'
  /** เมื่อเริ่มเมนสเต็ปของเรา */
  | 'ownMainStepStart'
  /** เบิร์สของเรา (subject) ถูกสั่งใช้ (ทำงานหลังเบิร์สนั้น) */
  | 'allyBurstActivated'
  /** Soul Core ถูกวางบนสปิริตของเรา (subject) โดย [Evolution] */
  | 'allySoulEvolvedOnto'
  /** การ์ดนี้ถูกทิ้งจากเด็คโดยเอฟเฟกต์ทิ้งเด็คของผู้เล่นคนใดก็ได้ (การ์ดอยู่ในแทรชแล้ว) */
  | 'milledAny'
  /** SD28 อะคะกะเนะ: การ์ดของเรา (subject, อยู่ในแทรชแล้ว) ถูกวางที่แทรชโดย U Trigger ของคู่แข่ง */
  | 'allyUTriggeredByOpponent'
  /** BS28 (BS22): เราเซ็ทเบิร์ส (ทุกทาง) */
  | 'allyBurstSet'
  /** BS27 เมโทรโพลิสตา: เบิร์สของคู่แข่งกำลังจะทำงาน (ก่อนเอฟเฟกต์ของเบิร์สนั้น · subject = การ์ดเบิร์ส) */
  | 'oppBurstUse'
  /** BS27 อุโรโวเรียส: เมื่อเริ่มแต่ละสเต็ปของคู่แข่ง (สตาร์ท/คอร์/ดรอว์/รีเฟรช/เมน/แอทแท็ค/เอนด์) */
  | 'oppStepStart'
  /** P16 อุโรโวเรียส-สการ์เล็ต: เมื่อเริ่มแต่ละสเต็ปของเรา */
  | 'ownStepStart'
  // ---------------- BS09
  /** สปิริต/อัลติเมทของเรา (subject) ชนะและทำลายสปิริตคู่แข่งจากการต่อสู้เทียบ BP */
  | 'allyWonBattle'
  /** สปิริตของเรา (subject) ถูกนำกลับขึ้นมือโดยเอฟเฟกต์ของคู่แข่ง */
  | 'allyBouncedByOpponent'
  /** SD23 ไอลีน: สปิริตของเรา (subject) ถูกนำกลับขึ้นมือ/เด็คโดยเอฟเฟกต์ของคู่แข่ง (ประเภทการ์ดต้นเหตุ = subject.sourceTypes) */
  | 'allyReturnedByOpponent'
  /** BS29 บลูเฮด: สปิริตของเรา (subject) กลับขึ้นมือ/เด็ค (ทุกทาง ทุกผู้เล่น) */
  | 'allyReturned'
  /** BS29 No.9 ฮอร์สเชสต์นัททรี: สปิริตของเรา (subject) กลับขึ้นมือ (ทุกทาง) */
  | 'allyReturnedToHand'
  /** BS29 ทราเปซ-เมาส์ / จักกลิงกาเรียน / No.39: เรา Seal (นำโซลคอร์ไปไว้ที่ไลฟ์) · ใช้กับ zone hand/trash ได้ */
  | 'ownSealed'
  /** BS30 Advent (煌臨): สปิริตนี้ Advent เสร็จแล้ว ("เมื่อสปิริตนี้ Advent") */
  | 'advent'
  /** SD23 โมนา / แอคทิเอ / ไรเอล: ตอนตัดสินผลการต่อสู้ (ทุกการต่อสู้) · subject = สปิริต/อัลติเมทของคู่แข่งที่กำลังต่อสู้อยู่ */
  | 'battleResolve'
  /** SD23 ไอลีน: สปิริต/อัลติเมทของคู่แข่งที่กำลังต่อสู้อยู่ (subject) กลายเป็น BP0 เป็นครั้งแรกในเทิร์นนี้ */
  | 'oppBattlerBpZero'
  /** (การ์ดในมือ) โซลคอร์ของคู่แข่งถูกนำไปวางที่แทรชของคู่แข่ง */
  | 'oppSoulToTrash'
  // ---------------- BS10
  /** สปิริต/อัลติเมทของคู่แข่งสูญสลาย */
  | 'oppDepleted'
  /** BS27 จูเดคก้า: คู่แข่งทำให้สปิริต/อัลติเมทของคู่แข่งเองสูญสลาย (subject = ตัวที่สูญสลาย · CountPer underCount) */
  | 'oppSelfDepleted'
  /** BS27 เคเฟอุส: Assault ของสปิริต/อัลติเมทของเราเสื่อมสภาพเน็กซัสของเรา */
  | 'allyAssaultNexus'
  /** เอฟเฟกต์ Soul Drive ของเราทำงาน (ทำงานหลังเอฟเฟกต์นั้น) */
  | 'allySoulDrive'
  /** จบการต่อสู้ของสปิริต/อัลติเมทของเรา (subject = ตัวที่ต่อสู้ ยังอยู่บนสนาม) */
  | 'allyBattleEnd'
  /** (การ์ดในมือ) คู่แข่งได้คอร์จากวอยด์ (ไม่นับคอร์สเต็ป) */
  | 'oppVoidGain'
  /** BS22 สวนกุหลาบย้อมชาด: ไลฟ์ของเราเพิ่มขึ้น */
  | 'ownLifeGained'
  /** BS23 กามอน: สปิริตร่างแยกของเราปรากฏ (subject = ร่างแยกใบนั้น) */
  | 'allyBunshin'
  /** BS23 ฟอร์ตคอเคซัส: Rush สีขาว / สีเขียวของสปิริตเราที่กำลังโจมตีทำงาน (subject = ตัวที่โจมตี) */
  | 'allyRushWhite'
  | 'allyRushGreen'
  /** BS23 มิโนทอรอส: เราจั่วการ์ดด้วย Rush */
  | 'ownRushDraw'
  // ---------------- BS11
  /** โซลคอร์ของเราถูกนำไปวางที่แทรชโดยเอฟเฟกต์ของสปิริตเรา */
  | 'allySoulTrashed'
  /** สปิริตของเรา (subject) สูญสลายโดยเอฟเฟกต์ของคู่แข่ง (ข้อความ "ถูกทำลาย/สูญสลาย") */
  | 'allyDepletedByOpponent'
  /** เริ่มเมนสเต็ปของคู่แข่ง */
  | 'oppMainStepStart'
  // ---------------- BS13 หกเทพพิสุทธิ์
  /** การ์ดนี้ถูกนำกลับขึ้นมือ/เด็คจากฟิลด์โดยเอฟเฟกต์ของคู่แข่ง (ใช้คู่กับ destroyedByOpponentEffect / depletedByOpponent = "ออกจากฟิลด์โดยเอฟเฟกต์ของคู่แข่ง") */
  | 'leftByOpponentEffect'
  /** BS15 ชาร์กไฮดรา: สปิริต/อัลติเมทของคู่แข่ง (subject) ถูกทำลาย (ด้วยเหตุใดก็ได้) */
  | 'oppSpiritDestroyed'
  // ---------------- BSC04
  /** My Unit ของสปิริตนี้สำเร็จ: ทำงานครั้งละตัวที่นำมาวางชิด (subject = ตัวที่นำมาวางชิด) */
  | 'unitFormed'
  /** สปิริตนี้ถูกนำไปวางชิดด้วย My Unit (subject = สปิริตที่ใช้ My Unit = ตัวที่โจมตี/ป้องกันอยู่) */
  | 'placedInUnit'
  /** สปิริตของเราใช้ My Unit (subject = สปิริตที่ใช้ My Unit · ครั้งละ 1 ครั้งต่อ My Unit) */
  | 'allyUnitFormed';

/** เงื่อนไขของสปิริตที่ทำให้ trigger แบบ ally* ทำงาน */
export interface SubjectFilter {
  /** ตรงอย่างใดอย่างหนึ่ง (เช่น เผ่า [จักรพรรดิเทพ]/[สิบมงกุฎ] · ผู้เล่นรายงาน 86.8.5: เคยถูกละทิ้ง = นับทุกเผ่า) */
  anyOf?: CardFilter[];
  /** BS28 คุโรเฮียวซัน: การ์ดต้นเหตุเป็นสปิริตรวมร่าง */
  braved?: true;
  /** BS28 ชามีราม: การ์ดต้นเหตุรวมร่างกับเบรฟเผ่านี้ */
  bravedFamily?: string;
  /** BS28 ริชาร์ดที่ 1: ถูกทำลาย/สูญสลายด้วยเอฟเฟกต์ Accel */
  byAccel?: true;
  /** BS28 บราคิออกซ์: การ์ดต้นเหตุมีคีย์เวิร์ด/ข้อความนี้ (เช่น "Accel") */
  textIncludes?: string[];
  /** BS23 เจมิไนซ์ (allyMagicUsed): จ่ายคอสต์ใช้เมจิค (ไม่ใช่ใช้ฟรีด้วยเอฟเฟกต์) */
  paid?: true;
  /** SD23 ไอลีน: ประเภทของการ์ดต้นเหตุ (เอฟเฟกต์ของการ์ดประเภทนี้) */
  sourceTypes?: CardType[];
  /** BS16 เกรย์การ์ม: ถูกทำลายจากการเทียบ BP (ไม่ใช่เอฟเฟกต์) · SD19 oppSpiritDestroyed ด้วย */
  byBattle?: true;
  /** SD19 ท้องฟ้ารุ่งอรุณสีชาด: ต้นเหตุเป็นผู้โจมตีครั้งแรกของเทิร์นนี้ (allyAttack) */
  firstAttackOfTurn?: true;
  /** SD24 อเล็กซานโดรา: การ์ดต้นเหตุถูกจดด้วย markChosenAlly key นี้ในเทิร์นนี้ */
  marked?: string;
  family?: string;
  /** oppDestroyed: การ์ดของคู่แข่งที่ถูกทำลายมี Soul Core วางอยู่ (เลออนแลนเซอร์) */
  victimSoul?: true;
  /** PX15 อเล็กซานเดอร์ allyAssaultNexus: เน็กซัสที่ Assault เสื่อมสภาพมีโซลคอร์วางอยู่ */
  nexusSoul?: true;
  /** P15 โครพาร์ด allyWonBattle: การ์ดของคู่แข่งที่แพ้การเทียบ BP เป็นสปิริตทั้งหมด (ไม่นับเมื่อแพ้เป็นอัลติเมท) */
  spiritVictimsOnly?: true;
  /** allyBattleEnd: ต้นเหตุคือผู้โจมตีของการต่อสู้นี้ ("เมื่อจบการโจมตีของ…") */
  attacker?: true;
  /** มี Soul Core วางอยู่ */
  soul?: true;
  /** ชื่อการ์ดมีคำใดคำหนึ่งนี้ */
  nameIncludes?: string[];
  /** ชื่อการ์ดตรงทั้งชื่อ */
  names?: string[];
  /** ต้นเหตุคือการ์ดนี้เอง */
  self?: true;
  /** BS27 เจ็ท-เดอะ-ริปเปอร์ (oppDepleted): การ์ดต้นเหตุของเอฟเฟกต์ที่ทำให้สูญสลายตรงตัวกรอง */
  cause?: CardFilter;
  /** เอฟเฟกต์ต้นเหตุเป็นเอฟเฟกต์ "เมื่อสปิริตนี้โจมตี" */
  attackEffect?: true;
  /** ต้นเหตุไม่ใช่การ์ดนี้ */
  other?: true;
  /** ต้นเหตุเป็นการ์ดนี้เองก็ได้ ไม่สน types ("เมื่อการโจมตีของอัลติเมทนี้/สปิริตของเรา…" · BS16 เบลเซบีท) */
  orSelf?: true;
  /** สีของสปิริตต้นเหตุ */
  color?: Color;
  /** ประเภทของการ์ดต้นเหตุ */
  types?: CardType[];
  /** allySummoned: จ่ายคอสต์อัญเชิญด้วย Soul Core */
  paidWithSoul?: true;
  /** oppDestroyed: ทำลายด้วยเอฟเฟกต์ (ไม่ใช่การต่อสู้) */
  byEffect?: true;
  /** allyDestroyed: ถูกทำลายโดยคู่แข่ง */
  byOpponent?: true;
  /** allySummoned: เป็นการอัญเชิญใบแรกสุดของเทิร์น (นับทุกการอัญเชิญ รวม Brave / ด้วยเอฟเฟกต์ · ไม่นับการวางเน็กซัส) */
  firstOfTurn?: true;
  /** allySummoned: อัญเชิญจากแทรช */
  fromTrash?: true;
  /** allyMagicUsed: ใช้จากในมือ (ไม่ใช่การ์ดที่วางแสดงนอกมือ) */
  fromHand?: true;
  /** คอสต์ที่พิมพ์บนการ์ดต้นเหตุตั้งแต่ค่านี้ */
  minCost?: number;
  /** BS12 โอคุริดาระ: คอสต์ที่พิมพ์บนการ์ดต้นเหตุเท่ากับค่านี้ */
  cost?: number;
  /** อยู่ในเผ่าใดเผ่าหนึ่งเหล่านี้ */
  families?: string[];
  /** สปิริตต้นเหตุมี Holy Life (ของตัวเอง หรือได้รับจากการ์ดอื่น) */
  holyLife?: true;
  /** BS13 เจียส (oppExhausted): เสื่อมสภาพโดยเอฟเฟกต์ของเรา (ผู้ควบคุมเอฟเฟกต์ = เจ้าของการ์ดที่รอ trigger) */
  byOwnEffect?: true;
  /** P13 ยาตะกรอส (oppExhausted): เสื่อมสภาพด้วยเอฟเฟกต์ของสปิริตนี้เอง รวมเอฟเฟกต์ของเบรฟที่รวมร่างอยู่ (Q17844) */
  byThisSpirit?: true;
  // ---------------- BS07
  /** อยู่ในทีมนี้ */
  team?: string;
  /** สปิริตต้นเหตุกำลังต่อสู้อยู่ */
  inBattle?: true;
  /** allyDestroyed: ถูกทำลายโดยสปิริต/อัลติเมทของคู่แข่ง (ต่อสู้ หรือเอฟเฟกต์ของสปิริต/อัลติเมท) */
  bySpirit?: true;
  /** allySummoned: ถูกอัญเชิญโดย On Stage */
  byOnStage?: true;
  /** BS17: ถูกอัญเชิญโดย Summon Bolt */
  bySummonBolt?: true;
  /** การ์ดต้นเหตุตรงตัวกรอง (เช่น มี Solo Part) */
  card?: CardFilter;
  // ---------------- BS09
  /** allyDestroyed: ถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง (ไม่นับการต่อสู้) */
  byOpponentEffect?: true;
  /** BS19 ภูเขาเกล็ดหลุดร่วง (allyReturnedByOpponent): เฉพาะที่กลับขึ้นมือ (ไม่นับกลับเข้าเด็ค) */
  toHandOnly?: true;
  /** BS26 ซีแบ็ค อาร์เมอร์ (allyExhausted): เสื่อมสภาพโดยเอฟเฟกต์ของคู่แข่ง */
  exhaustedByOpponentEffect?: true;
  // ---------------- BS11
  /** allyBurstActivated: เบิร์สนั้นถูกสั่งใช้โดย Catalyze */
  catalyzed?: true;
  /** BS15 มาริกะ: คอสต์ที่พิมพ์บนการ์ดต้นเหตุไม่เกินค่านี้ */
  maxCost?: number;
  /** BS15 รูปปั้นแซฟไฟร์ (oppDeckMilled): การทิ้งเด็คเป็นเอฟเฟกต์ของ U Trigger (ผลเมื่อฮิต) */
  uTriggerMill?: true;
}

/** เงื่อนไขเปิด Burst */
export type BurstEvent =
  | 'afterLifeLost'
  | 'afterAllyDestroyedByOpponent'
  /** หลังจากสปิริตเราสูญสลายโดยคู่แข่ง (กติกา 10: สูญสลายไม่ใช่การถูกทำลาย) — เบิร์สที่เขียน "ถูกทำลาย/สูญสลาย" ใส่ alsoDepleted */
  | 'afterAllyDepletedByOpponent'
  | 'afterOpponentHandIncreased'
  /** หลังจากสปิริต/อัลติเมทคู่แข่งโจมตี */
  | 'afterOpponentAttack'
  /** หลังจาก [เมื่อสปิริต/เบรฟนี้ถูกอัญเชิญ] ของคู่แข่งทำงาน (เลือกไม่ใช้ "สามารถ" = ไม่นับ: กติกา 06 Q7) */
  | 'afterOpponentSummonEffect'
  /**
   * หลังจากคู่แข่งอัญเชิญสปิริต/เบรฟ "ด้วยเอฟเฟกต์" (相手の効果によるスピリット/ブレイヴの召喚後 · BS39 โกโดลฟิน)
   * คนละเงื่อนไขกับ afterOpponentSummonEffect: อัญเชิญปกติแล้วเอฟเฟกต์ "เมื่อถูกอัญเชิญ" ทำงาน = ไม่นับ
   */
  | 'afterOpponentSummonedByEffect'
  /** PX16: หลังจากเราหรือคู่แข่ง Seal */
  | 'afterSeal';

/**
 * ข้อมูลที่ attachScripts ใส่ให้ตามข้อความการ์ด (ปกติสคริปต์ไม่ต้องเขียนเอง)
 * อัลติเมทไม่ใช่สปิริต: คำว่า "สปิริต" = สปิริต + เบรฟที่อยู่เดี่ยวเท่านั้น
 */
export interface AbilityMeta {
  /**
   * step ที่ไม่ระบุประเภท (หรือ types ไม่มี 'ultimate') เลือก/นับเฉพาะสปิริต ไม่รวมอัลติเมท (ยกเว้นการ์ดนี้เอง)
   * ใส่ให้อัตโนมัติเมื่อบรรทัดไม่พูดถึงอัลติเมท หรือมีคำว่า "สปิริต" เดี่ยว ๆ (ไม่ใช่ "สปิริต/อัลติเมท")
   * สคริปต์ใส่ false เองได้: บรรทัดที่ step ไม่ระบุประเภทหมายถึง "สปิริต/อัลติเมท" แต่ step นั้นไม่มีตัวกรอง
   */
  spiritsOnly?: boolean;
  /** เบิร์ส: เงื่อนไข "หลังจากสปิริต..." (ไม่มีอัลติเมท) = ต้นเหตุที่เป็นอัลติเมทไม่เปิดเบิร์สนี้ */
  subjectSpiritsOnly?: true;
  /** อิมาจินเบรฟ (กติกา 17): [รวมร่างขวา] / [รวมร่างซ้าย] = granted เฉพาะผู้รวมร่างฝั่งนั้น (attachScripts ใส่ให้จากข้อความการ์ด) */
  side?: 'right' | 'left';
}

export type Ability = AbilityCore & AbilityMeta;

type AbilityCore =
  /** เอฟเฟกต์ที่ทำงานเมื่อเกิดเหตุการณ์ (เฉพาะเลเวลที่ระบุ) */
  | {
      kind: 'trigger';
      source: number;
      /** หลายเหตุการณ์ = "เมื่อสปิริตนี้โจมตี/ป้องกัน" */
      on: TriggerEvent | TriggerEvent[];
      /** เหตุการณ์ ally*: สปิริตที่เป็นต้นเหตุต้องตรงเงื่อนไขนี้ */
      subject?: SubjectFilter;
      /** BSC02 allyOnStage: การ์ดต้นเหตุของ step (subject) = ตัวที่ถูกอัญเชิญโดย On Stage นั้น (ตัวกรอง subject ยังตรวจตัวที่กลับใต้เด็ค) */
      onStageSummoned?: true;
      levels: number[];
      steps: Step[];
      /** "แอทแท็คสเต็ปของผู้เล่นทุกคน": ทำงานเฉพาะใน Attack Step (เทิร์นใครก็ได้) */
      attackStepOnly?: true;
      /** trigger summon ที่เขียนเป็นข้อความธรรมดา (「…で召喚されたとき」 ไม่มีป้าย 【召喚時】) = ไม่ใช่เอฟเฟกต์ [เมื่อสปิริตนี้ถูกอัญเชิญ]: การ์ดที่ห้าม [เมื่อถูกอัญเชิญ] (ออสเทีย / ห้ามงคล ฯลฯ) ไม่มีผล */
      notSummonTag?: true;
      /** [รวมร่าง] "เมื่ออัลติเมทนี้…" / "เมื่อสปิริตนี้…": ผู้รวมร่างต้องเป็นประเภทนั้น (attachScripts ใส่ให้จากข้อความการ์ด) */
      hostType?: 'ultimate' | 'spirit';
      /** "...สเต็ปของเรา": ทำงานเฉพาะเทิร์นของเจ้าของ */
      ownTurnOnly?: true;
      /** "เทิร์นละ 1 ครั้ง" */
      oncePerTurn?: true;
      /** "เอฟเฟกต์นี้จะไม่แสดงผลซ้ำซ้อน": การ์ดชื่อเดียวกันหลายใบทำงานแค่ครั้งเดียวต่อเทิร์น */
      oncePerTurnByName?: true;
      /** การ์ดหลายใบเป็นต้นเหตุพร้อมกันในครั้งเดียว (เช่น อัญเชิญหลายตัวพร้อมกัน): ทำงานครั้งเดียว ไม่ใช่ใบละครั้ง */
      oncePerBatch?: true;
      /** allySummoned: อัญเชิญหลายใบพร้อมกัน = ทำงานแยกทีละใบ (วันชมซากุระ "เมื่อเราอัญเชิญการ์ด… สามารถอัญเชิญในรูปแบบเสื่อมสภาพ") */
      eachSubject?: true;
      /** "เอฟเฟกต์นี้ไม่แสดงผลซ้ำซ้อน" (ต่อเหตุการณ์): การ์ดชื่อเดียวกันของเจ้าของเดียวกันหลายใบทำงานแค่ใบเดียวต่อเหตุการณ์ (ไม่จำกัดต่อเทิร์น) */
      noStack?: true;
      /** oppDeckMilled: การ์ดที่ถูกทิ้งต้องมีอย่างน้อย 1 ใบตรงตัวกรองนี้ */
      milled?: CardFilter;
      /** BS15 รูปปั้นแซฟไฟร์ (oppDeckMilled): ทิ้งได้ไม่เกิน N ใบ */
      milledMax?: number;
      /** ทำงานขณะการ์ดอยู่บนมือ / ในแทรช (ไม่ดูเลเวล) */
      zone?: 'hand' | 'trash';
      /** "เมนสเต็ป...": ทำงานเฉพาะ Main Step */
      mainStepOnly?: true;
      /** "...ของคู่แข่ง": ทำงานเฉพาะเทิร์นของคู่แข่ง */
      oppTurnOnly?: true;
      /** Brave: เอฟเฟกต์ที่ผู้รวมร่างได้รับ (ทำงานเมื่อผู้รวมร่างเกิดเหตุการณ์, "สปิริตนี้" = ผู้รวมร่าง) */
      granted?: true;
      /** blocked / allyBlocked: ผู้ป้องกันต้องตรงตัวกรองนี้ */
      blocker?: CardFilter;
      /** BS19 เควซาร์ ดราก้อน: ผู้ป้องกันต้องมี BP ไม่เกิน BP ของผู้โจมตี (blocked = การ์ดนี้ / allyBlocked = การ์ดต้นเหตุ) */
      blockerMaxBpAttacker?: true;
      /** เงื่อนไขเพิ่ม (ตรวจตอนเกิด trigger) */
      if?: Condition;
    }
  /** "แอทแท็คสเต็ปของเรา: สปิริต/อัลติเมทคอสต์ไม่เกิน maxCost ของคู่แข่งทั้งหมด เอฟเฟกต์จะไม่ทำงาน" */
  | { kind: 'negateOpponentEffects'; source: number; levels: number[]; maxCost: number }
  /**
   * เมื่อสปิริตเราที่ตรง subject ถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง: สามารถทิ้งใบบนสุดเด็คคู่แข่ง mill ใบ
   * เพื่อให้สปิริตนั้นอยู่บนสนามต่อในรูปแบบเสื่อมสภาพ
   */
  | {
      kind: 'replaceDestroy';
      source: number;
      levels: number[];
      /** การ์ดที่ถูกทำลายต้องตรงเงื่อนไขนี้ (self = การ์ดนี้เอง) */
      subject: SubjectFilter;
      /** BS23 แอสเคลปิโอซ: เฉพาะการถูกทำลายจากการต่อสู้ (ใช้กับ battle) */
      battleOnly?: true;
      /** จ่ายด้วยการทิ้งเด็คคู่แข่ง N ใบ */
      mill?: number;
      /** จ่ายด้วยการทิ้งใบบนสุดเด็คเรา N ใบ (ต้องทิ้งได้ครบ) */
      millSelf?: number;
      /** จ่ายด้วยการทิ้งการ์ดบนมือเรา 1 ใบที่ตรงตัวกรอง */
      discard?: CardFilter;
      /** สภาพที่อยู่ต่อ (ไม่ระบุ = เสื่อมสภาพ, same = สภาพเดิม) */
      state?: 'refresh' | 'exhausted' | 'same';
      /** ทำต่อหลังอยู่ต่อ (เช่น นำคอร์วอยด์วางไลฟ์) */
      then?: Step[];
      /** ใช้กับการถูกทำลายจากการต่อสู้ด้วย (ไม่ระบุ = เฉพาะเอฟเฟกต์ของคู่แข่ง) */
      battle?: true;
      /** ไม่ถาม: ทำงานเองเมื่อเงื่อนไขครบ */
      auto?: true;
      /** BS10 มิคาเนะ: จ่ายด้วยการนำคอร์ไลฟ์ N เม็ดมาวางบนการ์ดนี้ */
      life?: number;
      /** BS10 นาเดชิโกะ: กลับขึ้นมือแทนการถูกทำลาย */
      toHand?: true;
      /** BSC02 เวียร์จ: "สามารถกลับขึ้นมือได้" = ถามก่อน (ใช้กับ toHand) */
      ask?: true;
      /**
       * ใช้กับ toHand: ข้อความ "เมื่อถูกทำลาย…กลับขึ้นมือ" (ไม่ใช่ "…แทน") = ถูกทำลายจริง (trigger/เบิร์ส "ถูกทำลาย" ทำงาน) แล้วนำจากแทรชกลับขึ้นมือ
       * พร้อมกับเอฟเฟกต์ "เมื่อถูกทำลาย" อื่น (เรียงลำดับได้: Q&A ทางการ Q3197 วิแอร์เจ) · ไม่ใส่ = แทนที่การถูกทำลาย (ซิลบาร์ ยันมะ "กลับขึ้นมือแทน")
       */
      afterDestroy?: true;
      /** ใช้กับ toHand: ข้อความ "ถูกทำลาย/สูญสลาย" (นาเดชิโกะ) = สูญสลายโดยเอฟเฟกต์ของคู่แข่งก็กลับขึ้นมือ · ไม่ใส่ = เฉพาะถูกทำลาย (สูญสลายไม่ใช่การถูกทำลาย: กติกา 10) */
      alsoDepleted?: true;
      /** BS14 Destructive Curse (ควีน เมดูค): จ่ายด้วยการส่งคอร์ไลฟ์คู่แข่ง N เม็ดไปแทรชคู่แข่ง */
      oppLife?: number;
      /** BS15 วอตชิโน: จ่ายด้วยการเสื่อมสภาพสปิริตคู่แข่งที่ตรงตัวกรอง 1 ตัว */
      exhaustOpp?: CardFilter;
      /** BS15 ไรออต โกเล็ม: จ่ายด้วยการเสื่อมสภาพการ์ดของเราที่ตรงตัวกรอง 1 ใบ (เน็กซัส) */
      exhaustOwn?: CardFilter;
      /** BS19 บาร็อค บอร์โดซ์: จ่ายด้วยการทิ้งการ์ดใต้การ์ดที่ถูกทำลาย 1 ใบ */
      underCost?: true;
      /** BS19 บาร็อค บอร์โดซ์ (ใช้กับ underCost · subject self): ถูกนำกลับขึ้นมือ/เด็คโดยเอฟเฟกต์ของคู่แข่งก็คงอยู่ได้ (returnCard · จ่ายให้เอง ไม่ถาม) */
      alsoReturned?: true;
      /** BS17 อาร์ชิบอลด์: จ่ายด้วยการทำลายการ์ดนี้ (ต้นเหตุ) */
      destroySource?: true;
      /** BS20 ไซโคล-อาร์มส์: จ่ายด้วยการทำลายการ์ดของเราที่ตรงตัวกรอง 1 ใบ (เน็กซัส) */
      destroyOwn?: CardFilter;
      /** BS17 อาร์ชิบอลด์: ใช้กับการถูกทำลายโดยเราเองด้วย (Summon Bolt) */
      ownToo?: true;
      /** BS26 สม็อกชีพ: จ่ายด้วยการส่งคอร์บนอัลติเมทของคู่แข่ง 1 เม็ดไปรีเสิร์ฟคู่แข่ง */
      oppUltCore?: true;
      /** BS26 โบนริตเตอร์: (บังคับ ไม่ถาม) ทิ้งใบบนสุดเด็คเรา 1 ใบ ถ้าตรงตัวกรอง = อยู่ต่อ ไม่งั้นถูกทำลาย */
      millSelfIf?: CardFilter;
      /** P16 ฤดูร้อน ไปเล่นทะเลกันเถอะ: ทิ้งใบบนสุดเด็คคู่แข่ง 1 ใบ ตรงตัวกรองนี้ = คงอยู่ (บังคับ ไม่ถาม) */
      millIf?: CardFilter;
      /** BS26 เดวิด: (บังคับ ไม่ถาม) U Trigger ถ้าฮิต = then แล้วอยู่ต่อ ไม่งั้นถูกทำลาย */
      uTriggerStay?: true;
      /** BS28 ไดโกกุ: จ่ายด้วยการส่งคอร์ N เม็ดของการ์ดที่ถูกทำลายนั้นไปแทรชเรา */
      ownCore?: number;
      if?: Condition;
      /** BS24 เรกูลัส: เบรฟให้ผู้รวมร่าง (subject self = ผู้รวมร่าง) */
      granted?: true;
      /** BS24 เรกูลัส: การ์ดที่ทำลาย (ผู้ต่อสู้ / การ์ดต้นเหตุของเอฟเฟกต์) ต้องตรงตัวกรอง */
      destroyer?: CardFilter;
      /** เทิร์นละ 1 ครั้ง */
      oncePerTurn?: true;
      /** BS24 กอธิค-กราฟ: จำนวนใบที่ทิ้ง (discard) */
      discardCount?: number;
      /** BS30 เวก้า (granted): จ่ายด้วยการนำเบรฟนี้กลับขึ้นมือ */
      braveToHand?: true;
      /**
       * ถูกทำลายพร้อมกันหลายตัว = จ่ายครั้งเดียว · all: คงอยู่ทุกตัว ("สปิริตทั้งหมดของเรา…คงอยู่" Q7895 / Q5323) ·
       * one: คงอยู่ได้ตัวเดียว ("ให้สปิริตนั้น 1 ตัวคงอยู่" Q22359 / Q12821)
       */
      payOnce?: 'all' | 'one';
      /** BS30 อัทไลอา-ไฮดรา: จ่ายด้วยการสุ่มทิ้งการ์ดในมือคู่แข่ง 1 ใบ */
      oppRandomDiscard?: true;
      /** P14 เฟิสต์สตาร์ดราก้อน: จ่ายด้วยการอัญเชิญการ์ดในมือเราที่ตรงตัวกรอง 1 ใบไม่จ่ายคอสต์ */
      summonFromHand?: CardFilter;
      /** PX14 กริฟฟี-โอวล์: จ่ายด้วยการนำการ์ดในแทรชเราที่ตรงตัวกรองทั้งหมดขึ้นมือ (อย่างน้อย 1 ใบ) */
      returnTrashAll?: CardFilter;
    }
  /** "ถ้าเรามี <name> อยู่, การลดคอสต์ทั้งหมดของการ์ดนี้ถือว่าลดจนครบแล้ว" */
  | { kind: 'fullReductionIfAlly'; source: number; name: string; /** BS30 เอ็กซ์ซี้ดเฟลม: ชื่อมีคำนี้ (ไม่ใช่ชื่อตรง) */ includes?: true }
  /** "แอทแท็คสเต็ปของเรา: เมื่อสปิริตเราเผ่านี้โจมตี คู่แข่งป้องกันได้เฉพาะตัวที่คอสต์เท่ากับผู้โจมตี" */
  | { kind: 'blockSameCost'; source: number; levels: number[]; family: string; if?: Condition }
  /**
   * "ดรอว์สเต็ปของเรา: จำนวนจั่วการ์ด +N" แต่ละรายการใน extraDraw บวกเพิ่มถ้าเงื่อนไขเป็นจริง
   * after = สิ่งที่ทำหลังจั่ว (เช่น ทิ้งการ์ด)
   */
  | {
      kind: 'drawStep';
      source: number;
      levels: number[];
      extraDraw: { amount: number; if?: Condition }[];
      /** ทำก่อนจั่ว (เช่น ทิ้งการ์ดเพื่อเพิ่มจำนวนจั่ว: addDrawStepDraw) */
      before?: Step[];
      after?: Step[];
      /** "เอฟเฟกต์นี้ไม่แสดงผลซ้ำซ้อน": การ์ดชื่อเดียวกันหลายใบนับครั้งเดียว */
      noStack?: true;
    }
  /** เอฟเฟกต์ Burst: เมื่อเงื่อนไขเกิด เจ้าของเลือกเปิดได้ (ไม่เปิด = การ์ดยังเซ็ทอยู่) */
  | { kind: 'burst'; source: number; on: BurstEvent; steps: Step[]; soul?: true; /** "ถูกทำลาย/สูญสลายโดยคู่แข่ง": เปิดได้ตอนสูญสลายโดยคู่แข่งด้วย */ alsoDepleted?: true; /** P14 อัลติเมทรีเทิร์น: "หลังจากอัลติเมทของเรา..." = ต้นเหตุต้องมีอัลติเมท (subject = อัลติเมทนั้น) */ subjectUltimatesOnly?: true; /** BSC05 "หลังจากสปิริตเผ่า [ดีว่า] ของเรา…": การ์ดต้นเหตุต้องตรงตัวกรอง */ subjectFilter?: CardFilter; /** afterOpponentSummonEffect: ชนิดการ์ดใน "[เมื่อ…นี้ถูกอัญเชิญ]" (attachScripts อ่านจากข้อความ · ไม่มี = สปิริต/เบรฟ) */ summonedTypes?: CardType[] }
  /**
   * Flash [Quick]: อัญเชิญจากมือใน Flash timing โดยใช้ Core จากรีเสิร์ฟเท่านั้น
   * soul = [Soul Quick]: จ่ายคอสต์ทั้งหมดด้วย Soul Core ในรีเสิร์ฟ 1 ดวง (เฉพาะ Attack Step)
   */
  | {
      kind: 'quick';
      source: number;
      soul?: true;
      /** SD35 [Quick Seal]: "หลังจากนั้น..." ทำต่อหลังอัญเชิญด้วย Quick (ก่อน "เมื่อถูกอัญเชิญ") */
      then?: Step[];
      /** BS28 เซย์ริวบิ [Intense Quick]: คอร์ในแทรชเราตั้งแต่ N เม็ด = แบ่งคอร์ทั้งหมดในแทรชวางบนการ์ดในสนาม/รีเสิร์ฟของเราตามต้องการ แล้วอัญเชิญไม่จ่ายคอสต์ (step trashCoresSpread + summonCardFree) */
      intense?: number;
      /** BS28 โรดบาซิลี: ใช้ได้เฉพาะการ์ดนี้ที่วางอยู่นอกมือ */
      outsideOnly?: true;
      /** BS28 โรดบาซิลี: "Flash แอทแท็คสเต็ปของผู้เล่นทุกคน" (เมนสเต็ปใช้ไม่ได้) */
      attackStepOnly?: true;
      /** BS30 เกล-ฟีนิกซ์ Z (Thunder Quick): ใช้ได้เมื่อเงื่อนไขจริง (ตรวจกับการ์ดในมือ) */
      if?: Condition;
      /** BS30 เกล-ฟีนิกซ์ Z: อัญเชิญด้วย Quick นี้ในฐานะคอสต์ N */
      asCost?: number;
      /** Thunder Quick (雷神速): ข้อความไม่จำกัดที่มาของคอร์ = ใช้คอร์บนสนามได้ด้วย (ไม่ใช่รีเสิร์ฟเท่านั้นแบบ Quick · เจ้าของโปรเจกต์กำหนด 86.9.1) */
      anyCores?: true;
    }
  /** แอทแท็คสเต็ปของเรา: เบิร์สของคู่แข่งไม่สามารถทำงาน */
  | { kind: 'blockOpponentBurst'; source: number; levels: number[]; if?: Condition; /** ทุกเทิร์น (ไม่จำกัดแอทแท็คสเต็ปของเรา) */ anyTurn?: true; /** Brave: ผู้รวมร่างได้รับ */ granted?: true }
  /** Flash [Evolution]: นำ Core บนสปิริตอื่นของเรากี่ดวงก็ได้มาวางบนสปิริตนี้ (ใช้ด้วย action evolve) */
  | { kind: 'evolution'; source: number; levels: number[] }
  /** BP+ ที่มีผลตลอดเวลาขณะการ์ดอยู่บนสนาม */
  | {
      kind: 'staticBp';
      source: number;
      levels: number[];
      if?: Condition;
      scope: StaticScope;
      amount: number;
      /** BP+ × จำนวนการ์ดเมจิคไทป์ [เพลง] บนฟิลด์เรา */
      perSongs?: true;
      /** BS09: BP+ × จำนวนการ์ดของเราที่ตรงตัวกรอง */
      perAllies?: CardFilter;
      /** BS11: BP+ × จำนวนสีเจ็มบนฟิลด์เรา */
      perGemColors?: true;
      /** BS14 เดสเปราโด: BP+ × จำนวนคอร์ในรีเสิร์ฟ/แทรชของคู่แข่ง */
      perOpponentPileCores?: true;
      /** BS28 บาราตะ: BP+ × จำนวนการ์ดนอกมือของเราที่ตรงตัวกรอง */
      perOutside?: CardFilter;
      /** BS19 เคลริก ดราก้อน: BP+ × จำนวนการ์ดในมือเรา (ไม่รวมนอกมือ) */
      perHand?: true;
      /** BS20 วาโอโนะชิน: BP+ × จำนวนคอร์บนการ์ดที่ได้รับผล */
      perTargetCores?: true;
      /** SD33 โคจู ไซโอ "เอฟเฟกต์นี้ไม่ซ้อนกัน": การ์ดชื่อเดียวกัน บรรทัดเดียวกัน ให้ผลครั้งเดียว */
      noStack?: true;
      /** เบรฟ: ผลที่ผู้รวมร่างได้รับ ("สปิริตนี้" = ผู้รวมร่าง) */
      granted?: true;
    }
  /** "ถ้า...สปิริตนี้เจ็มสี color เพิ่ม count เม็ด" */
  | {
      kind: 'extraSymbol';
      source: number;
      levels: number[];
      if?: Condition;
      color: Color;
      count: number;
      /** Brave: ผู้รวมร่างได้รับ */
      granted?: true;
      /** สปิริตของเราที่ตรงตัวกรองทั้งหมดได้รับ (แทนตัวการ์ดนี้) */
      allies?: CardFilter;
      /** BS12 เซ็นจู: count × จำนวนการ์ดของเราที่ตรงตัวกรองนี้ (เช่น เน็กซัส) */
      perAllies?: CardFilter;
      /** BS24 ศิลาดาบเจาะปฐพี: count × จำนวนเบรฟของเราบนสนามที่ตรงตัวกรอง (รวมที่รวมร่างอยู่) */
      perBraves?: CardFilter;
      /** BS35 ซุยกะดง: "ต่อ … N ตัว" = จำนวนที่นับได้หาร N (ปัดลง) */
      perDiv?: number;
      /** BS30 โอไรออน: count × จำนวนการ์ดนอกมือของเราที่ตรงตัวกรอง */
      perOutside?: CardFilter;
      /** BSC05 แคสซี่: count × จำนวนเพลงบนฟิลด์ของเรา */
      perSongs?: true;
      /** BSC05 แคสซี่: "เอฟเฟกต์นี้ไม่ซ้อนกัน" (allies: ชื่อเดียวกันนับครั้งเดียว) */
      noStack?: true;
    }
  /** "เจ็มของสปิริตนี้ถือว่าเป็นเจ็มสี color ด้วย" */
  | { kind: 'symbolAlsoColor'; source: number; levels: number[]; color: Color }
  /** "เมื่ออัญเชิญการ์ดที่ชื่อมีคำ ... สปิริตนี้เจ็มสี color เพิ่ม count" (นับเฉพาะตอนจ่ายคอสต์การ์ดนั้น) */
  | { kind: 'summonSymbol'; source: number; levels: number[]; if?: Condition; /** P16 เอ็กซ์ซี้ดร้า: สปิริตของเราที่ตรงตัวกรองได้รับ Spirit Soul (ตัวละ count เม็ด · แทนตัวการ์ดนี้) */ allies?: CardFilter; /** BS15 นางฟ้าร่อน: เจ็ม × จำนวนการ์ดของเราที่ตรงตัวกรอง (สปิริตดีว่าทุกตัวได้รับเจ็ม) */ perAllies?: CardFilter; nameIncludes?: string[]; /** การ์ดที่อัญเชิญตรงตัวกรอง (Spirit Soul: การ์ดอัลติเมท) */ filter?: CardFilter; /** BS30 ด็อกโครสลีปเปอร์: 'ultimate' = เจ็มอัลติเมท */ color: SymbolColor; count: number }
  /** "การ์ดของคู่แข่งที่ตรงตัวกรองทั้งหมด Lv คอสต์ +amount" */
  | { kind: 'levelCostBoost'; source: number; levels: number[]; if?: Condition; filter: CardFilter; amount: number }
  /** "สปิริตของเราที่ตรงตัวกรองจะไม่ถูกถอดคอร์โดยคู่แข่ง" */
  | { kind: 'coreRemovalImmune'; source: number; levels: number[]; if?: Condition; filter: CardFilter; /** BS22 จูนิน-สึบาเมะ: เฉพาะการ์ดนี้ */ self?: true; /** BS23 เซฟิโร-แอรีส: การ์ดของผู้เล่นทุกคน และไม่ถูกนำออกโดยเอฟเฟกต์ใด ๆ (รวมของเราเอง) */ bothSides?: true }
  /**
   * ไม่รับผลเอฟเฟกต์ของคู่แข่ง (Ultra Shield ฯลฯ)
   *  - scope: self = การ์ดนี้ (granted = ผู้รวมร่าง) · ownFamily / ownNamed / ownColor = การ์ดของเรา · allNexus = เน็กซัสทุกใบบนสนาม
   *  - colors: สีของการ์ดต้นเหตุ (ไม่ระบุ = ทุกสี) · types: ประเภทของการ์ดต้นเหตุ (ไม่ระบุ = ทุกประเภท)
   */
  | {
      kind: 'effectImmune';
      source: number;
      levels: number[];
      if?: Condition;
      scope: 'self' | 'allNexus' | { ownFamily: string } | { ownNamed: string[] } | { ownColor: Color } | { own: CardFilter };
      /** BS23 ลูนาเทค (Heavy Shield : เปลี่ยนแปลง): สีของการ์ดต้นเหตุ = สีที่การ์ดที่ได้รับผลมีตอนนี้ */
      ownColors?: true;
      colors?: Color[];
      types?: CardType[];
      oppTurnOnly?: true;
      granted?: true;
      /** ไม่รับผลเอฟเฟกต์ใด ๆ รวมของเราเอง ยกเว้นการ์ดที่ชื่อมีคำเหล่านี้ (ทาเคะนาชิ ฟอร์เทรส) */
      exceptNamed?: string[];
      /** BS30 หอคอยรวมแสงจันทร์: สีของต้นเหตุต้องตรงกับสีใน Shield (Ultra/Heavy) ของการ์ดที่ได้รับผล */
      shieldColorsOfTarget?: true;
      /** BS28 กรอสโซ-เทริอุมัน: เฉพาะเอฟเฟกต์เบิร์สของคู่แข่ง (เอฟเฟกต์ที่กำลังทำงานเป็นเบิร์ส) */
      burstOnly?: true;
      /** BSC05 มาริโมะ ทูตเชียร์: เฉพาะการ์ดต้นเหตุที่มีทีมนี้ */
      sourceTeam?: string;
    }
  /** BS28 นอร์น: "สปิริตนี้ได้รับ Heavy Shield ทั้งหมดที่สปิริตของเราที่ตรงตัวกรองมี" (effectImmune scope self ของการ์ดเหล่านั้นคุ้มครองการ์ดนี้ด้วย) */
  | { kind: 'shieldsFrom'; source: number; levels: number[]; if?: Condition; filter: CardFilter }
  /** ป้องกันได้แม้อยู่ในรูปแบบเสื่อมสภาพ */
  | { kind: 'blockWhileExhausted'; source: number; levels: number[]; if?: Condition; /** BS14 การ์เน็ตดราก้อน: สปิริตของเราที่ตรงตัวกรองทั้งหมด (ไม่ระบุ = การ์ดนี้) */ allies?: CardFilter; /** BS29 กระดูกงู: เฉพาะเมื่อผู้โจมตีตรงตัวกรอง */ vsAttacker?: CardFilter }
  /** "สปิริต/อัลติเมทของคู่แข่งทั้งหมดที่จะกลับขึ้นมือจะกลับไปไว้ใต้สุดเด็คแทน" */
  | { kind: 'bounceToBottom'; source: number; levels: number[]; if?: Condition; attackStepOnly?: true }
  /** "เน็กซัสทั้งหมดของคู่แข่งที่ไม่มีคำว่า ... ในชื่อจะสูญเสียเอฟเฟกต์ทั้งหมด" */
  | {
      kind: 'negateOpponentNexus';
      source: number;
      levels: number[];
      if?: Condition;
      unlessNamed: string[];
      /** BS27 พรีสเนค: เฉพาะเน็กซัสที่มีคอร์น้อยกว่าจำนวนการ์ดที่อยู่ใต้สปิริต/อัลติเมทของคู่แข่ง (เจ้าของเน็กซัส) ทั้งหมด */
      fewerCoresThanUnder?: true;
    }
  /** "แอทแท็คสเต็ปของเรา: การ์ดในมือเราที่ตรงตัวกรองทั้งหมดคอสต์ +delta" */
  | { kind: 'handCostDelta'; source: number; levels: number[]; filter: CardFilter; delta: number; /** BS28 อิโบอิโนะคอง: การ์ดในมือของคู่แข่งเท่านั้น */ oppOnly?: true; /** BS28: delta × จำนวนการ์ดนอกมือของเจ้าของความสามารถที่ตรงตัวกรอง */ perOutside?: CardFilter; /** SD23 เวอร์ทู: ขณะที่การ์ดนี้กำลังต่อสู้ */ selfInBattle?: true; ownAttackStepOnly?: true; /** BS14 สึจิกุดีมอน: เมนสเต็ปของเรา */ ownMainStepOnly?: true; /** BS35 บิ๊กสโลป: การ์ดในมือของผู้เล่นทุกคน */ bothPlayers?: true; /** BS35 บิ๊กสโลป: เมนสเต็ปของผู้เล่นทุกคน */ mainStepOnly?: true; if?: Condition }
  /**
   * "แอทแท็คสเต็ปของคู่แข่ง: สปิริตของคู่แข่งที่ตรงตัวกรองทั้งหมด จะต้องโจมตีมาที่สปิริตนี้ ถ้าทำได้"
   * = คู่แข่งจบแอทแท็คสเต็ปไม่ได้ถ้าตัวที่ตรงยังโจมตีได้ · ตัวที่ตรงโจมตี → สปิริตนี้เข้าป้องกันเอง (ถ้าป้องกันได้)
   */
  | { kind: 'forceAttack'; source: number; levels: number[]; filter: CardFilter }
  /** "การ์ดนี้ในแทรช จะไม่รับผลเอฟเฟกต์อื่น ๆ" (ดึงกลับ / อัญเชิญ / ย้ายออกจากแทรชไม่ได้) */
  | { kind: 'trashImmune'; source: number }
  /**
   * BS30 Advent (煌臨 · คู่มือกติกาทางการ "ADVENT"): การ์ดนี้ในมือ ในจังหวะ Flash ของแอทแท็คสเต็ป (ผู้เล่นทุกคน)
   * นำโซลคอร์ของเรา (สนาม/รีเสิร์ฟ/ไลฟ์) ไปแทรช แล้ววางซ้อนบนสปิริตของเราที่ตรง target ในรูปแบบเดียวกัน (action `advent` · ไม่ใช่การอัญเชิญ)
   */
  | { kind: 'advent'; source: number; target: CardFilter }
  /** Dispersion: ระหว่างที่สปิริตนี้โจมตี/ป้องกัน เมจิคของเราที่เล็งเป้าสปิริต/อัลติเมทของคู่แข่ง 1 ตัว กลายเป็น count ตัว */
  | { kind: 'dispersion'; source: number; levels: number[]; count: number }
  /** "การ์ดในมือเราจะไม่รับผลเอฟเฟกต์ของคู่แข่ง" */
  | { kind: 'handImmune'; source: number; levels: number[]; if?: Condition; /** BS22 ฮอร์นอตหมายเลข 1: [รวมร่าง] */ granted?: true }
  // ---------------- BS34 (การ์ดพิมพ์ BS22)
  /** อิมป์ / จักรวรรดิสมุทรแอตไลอา: อัญเชิญการ์ดประเภท types ที่คอสต์บนการ์ดอยู่ใน costs ต้องจ่ายคอสต์เพิ่ม amount (ลดไม่ได้) / ส่งคอร์รีเสิร์ฟ 1 เม็ดไปวอยด์ (toVoid) */
  | { kind: 'summonSurcharge'; source: number; levels: number[]; costs: number[]; types: CardType[]; amount?: number; toVoid?: true; opponentOnly?: true; if?: Condition }
  /** ฮาคุจะ: คอร์เพิ่มจากวอยด์ด้วยเอฟเฟกต์ของสปิริตสีนี้ (ผู้เล่นทุกคน) = คอร์ที่เพิ่มทั้งหมด + คอร์ทั้งหมดบนสปิริตต้นเหตุไปวอยด์ */
  | { kind: 'voidGainPunish'; source: number; levels: number[]; color: Color }
  /** พริสซิลลา: สปิริตที่ตรงตัวกรองของผู้เล่นทุกคนไม่กลับจากฟิลด์ขึ้นมือ/เด็ค */
  | { kind: 'noReturnAll'; source: number; levels: number[]; filter: CardFilter }
  /** ไอออน: เอฟเฟกต์ของสปิริตที่คอสต์อยู่ใน costs ของผู้เล่นทุกคน (ยกเว้นชื่อเหล่านี้) ไม่ทำงาน */
  | { kind: 'negateSpiritsAll'; source: number; levels: number[]; costs: number[]; excludeNames?: string[] }
  /** ไอแวน: สปิริตที่ตรงตัวกรองของผู้เล่นทุกคนโจมตี/ป้องกันไม่ได้ */
  | { kind: 'battleBanAll'; source: number; levels: number[]; if?: Condition; filter: CardFilter; /** BS23 แอตไลอา-โกเลม: เฉพาะของคู่แข่ง */ opponentOnly?: true }
  /** เคออส-เพกาซารอส: ไลฟ์เราจะเพิ่มด้วย Holy Life = ส่งคอร์ไลฟ์คู่แข่ง 1 เม็ดลงแทรชคู่แข่งแทนได้ */
  | { kind: 'holyLifeReplace'; source: number; levels: number[]; if?: Condition }
  /** "แอทแท็คสเต็ปของเรา: ใช้ Quick โดยใช้คอร์จากการ์ดบนสนามของเราได้" */
  | { kind: 'quickAnyCores'; source: number; levels: number[]; if?: Condition }
  /** "เบิร์สของเราสั่งใช้ในเงื่อนไขเหล่านี้ได้ด้วย" */
  | { kind: 'burstAlsoOn'; source: number; levels: number[]; events: BurstEvent[]; /** BS29 อวาลานช์-ไบซัน -โหมดป้อมปราการ-: เฉพาะเบิร์สสีนี้ / เงื่อนไข */ color?: Color; if?: Condition; /** เบิร์สที่ชื่อมีคำเหล่านี้ ไลฟ์เราถือว่าเป็น life (item.lifeAs) */ lifeAs?: { names: string[]; life: number } }
  /** "ถ้า...สปิริตนี้ถือว่าเป็น Lv สูงสุด" */
  | { kind: 'maxLevelIf'; source: number; levels: number[]; if: Condition; /** BS12 จูซุมารุ: Brave ให้ผู้รวมร่าง */ granted?: true }
  /** "การ์ดนี้ในแทรชเราถือว่ามีคอสต์ N" */
  | { kind: 'trashCost'; source: number; cost: number }
  /** (บนสนาม) "การ์ดที่ตรงตัวกรองในแทรชเราทั้งหมดจะถือว่ามีคอสต์ N" attackStepOnly = เฉพาะ Attack Step */
  | {
      kind: 'trashCostAll';
      source: number;
      levels: number[];
      filter: CardFilter;
      cost: number;
      attackStepOnly?: true;
      /** "เมนสเต็ปของเรา" */
      mainStepOnly?: true;
      /** การ์ดในมือแทนแทรช */
      zone?: 'hand' | 'trash';
    }
  /**
   * อัญเชิญการ์ดในแทรชเราได้ด้วย action summon (จ่ายคอสต์ตามคอสต์ในแทรช)
   *  - self: การ์ดใบนี้ในแทรช (ไม่ดูเลเวล) / ไม่ใส่ = การ์ดบนสนามอนุญาตให้การ์ดที่ตรง filter
   *  - timing: main = เมนสเต็ปของเรา, attackFlash = Flash ในแอทแท็คสเต็ปของผู้เล่นทุกคน
   *  - soulPayment: ต้องใช้ Soul Core ร่วมจ่ายคอสต์
   */
  | { kind: 'trashSummon'; source: number; levels: number[]; filter?: CardFilter; self?: true; timing: 'main' | 'attackFlash'; soulPayment?: true }
  /** "สปิริตนี้/การ์ดสปิริตนี้ถือว่ามีคำว่า ... ในชื่อการ์ดด้วย" */
  | { kind: 'nameAlias'; source: number; names: string[] }
  /** BS24 ต้นไม้เฒ่าสีหยก: สปิริต/การ์ดสปิริตของเราที่ตรงตัวกรอง (บนฟิลด์/ในมือ) ถือว่ามีคำเหล่านี้ในชื่อการ์ดด้วย */
  | { kind: 'nameAliasAllies'; source: number; levels: number[]; filter: CardFilter; names: string[] }
  /** BS24 ต้นไม้เฒ่าสีหยก: คู่แข่งจั่วการ์ดด้วยเอฟเฟกต์ได้ครั้งละไม่เกิน cap ใบ */
  | { kind: 'opponentDrawCap'; source: number; levels: number[]; cap: number }
  /**
   * เอฟเฟกต์ Flash ของการ์ดบนสนามที่ผู้เล่นกดใช้เอง (action activate)
   *  - timing attackFlash = Flash ในแอทแท็คสเต็ปของผู้เล่นทุกคน
   *  - if = ใช้ได้เมื่อเงื่อนไขเป็นจริง ("สามารถ X เพื่อ Y": ตรวจว่าทำได้ทั้งสองท่อน)
   *  - maxPerTurn = ใช้ได้เทิร์นละไม่เกิน N ครั้ง
   */
  | { kind: 'activated'; source: number; levels: number[]; timing: 'attackFlash'; label: string; steps: Step[]; if?: Condition; maxPerTurn?: number; /** "เอฟเฟกต์นี้ใช้ได้เทิร์นละ 1 ครั้ง" = นับรวมการ์ดชื่อเดียวกัน (Q217 · attachScripts ใส่ให้) */ onceByName?: true; /** P14 มาเลออน-ฮาวล์: ใช้ได้เฉพาะเมนสเต็ปของเรา */ mainOnly?: true; /** "Flash แอทแท็คสเต็ปของผู้เล่นทุกคน/ของเรา/ของคู่แข่ง" = ใช้ในเมนสเต็ปไม่ได้ (attachScripts ใส่ให้จากข้อความการ์ด) */ attackStep?: 'any' | 'own' | 'opp'; /** Brave: ผู้รวมร่างได้รับ (เงื่อนไขดูที่ผู้รวมร่าง) */ granted?: true; /** BS35 ก็อด-เซคส์ -รูปแบบจุดจบ-: ใช้จากการ์ดใบนี้ในมือ (ไม่ดูเลเวล · ห้ามใช้การ์ดในมือในช่วง Flash = ใช้ไม่ได้) */ zone?: 'hand' }
  /** "รีเฟรชสเต็ปของคู่แข่ง: การ์ดของคู่แข่งที่ตรงตัวกรองทั้งหมดจะฟื้นสภาพไม่ได้" */
  | {
      kind: 'opponentNoRefresh';
      source: number;
      levels: number[];
      filter: CardFilter;
      if?: Condition;
      /** BS13 ก็อด-เซคส์: "ฟื้นสภาพไม่ได้" ทุกทาง (รวมฟื้นสภาพด้วยเอฟเฟกต์) ไม่ใช่แค่รีเฟรชสเต็ป */
      anyRefresh?: true;
      /** BS27 มุกุริ: การ์ดของผู้เล่นทุกคน (รวมของเรา) */
      bothSides?: true;
    }
  /** "ถ้า... การ์ดของเราที่ตรงตัวกรองบนสนามทั้งหมดคอสต์ +amount" */
  | { kind: 'costBoost'; source: number; levels: number[]; if?: Condition; filter: CardFilter; amount: number; /** BS30 จูปิเตอร์เซเบอร์: [รวมร่าง] (เบรฟที่รวมร่างอยู่ให้ผล) */ granted?: true; /** BS30 มาอิเอล: เฉพาะการ์ดนี้เอง */ selfOnly?: true; /** BS30 มาอิเอล: amount × จำนวนการ์ดของเราที่ตรงตัวกรอง */ perAllies?: CardFilter }
  /** BS30 จูปิเตอร์เซเบอร์ [รวมร่าง]: อัลติเมทที่ไม่ได้รวมร่างของเราทั้งหมด ใช้เอฟเฟกต์ [รวมร่าง] ของตัวเองได้ (เงื่อนไข selfBraved เป็นจริง) */
  | { kind: 'ultimatesAsBraved'; source: number; levels: number[]; granted: true }
  /** เอฟเฟกต์ Magic: [Main] หรือ [Flash] (การ์ดสปิริตที่ "ถือว่าเป็นการ์ดเมจิคด้วย" ใช้จากมือได้เช่นกัน) */
  | {
      kind: 'magic';
      source: number;
      timing: 'main' | 'flash';
      steps: Step[];
      oncePerTurn?: true;
      /** เล็งหลายเป้าพร้อมกัน ("อย่างละ 1 ตัว" / "เลือก 1 ตัว. นอกจากนั้น เลือกอีก 1 ตัว"): กระจายด้วย Dispersion ไม่ได้ (กติกา 14 Dispersion ข้อ 11) */
      noDispersion?: true;
      /** BS13 เดรมาซาดาร์: "เอฟเฟกต์นี้ ทำงานในเมนสเต็ปไม่ได้" */
      notMain?: true;
      /** BS15 อัลติเมทพลาสมา: ใช้งานได้เฉพาะเมื่อเงื่อนไขจริง (ตรวจด้วยการ์ดเมจิคนี้) */
      useIf?: Condition;
    }
  /** "การ์ดสปิริตนี้ ถือว่าเป็นการ์ดเมจิคด้วย" (ตัวกรอง types magic นับการ์ดนี้ด้วย) */
  | { kind: 'alsoMagic'; source: number }
  /**
   * BS28 Accel (アクセル): ใช้จากการ์ดสปิริตในมือเท่านั้น (นอกมือใช้ไม่ได้) · จ่ายคอสต์ cost (ลดคอสต์ด้วยเจ็มตาม reduction)
   * เป็นเอฟเฟกต์ของสปิริต (ไม่ใช่การใช้เมจิค: เอฟเฟกต์ห้ามเมจิคห้ามไม่ได้) · ทำงานเสร็จ = การ์ดไปวางนอกมือ (action accel)
   */
  | { kind: 'accel'; source: number; timing: 'main' | 'flash'; cost: number; reduction: Partial<Record<Color, number>>; steps: Step[]; /** BS29 เอ็กซ์พัลด์: เมื่อเงื่อนไขนี้จริง สามารถอัญเชิญไม่จ่ายคอสต์แทนการวางนอกมือ */ summonInsteadIf?: Condition }
  /** SD34 พระราชวังโบราณแห่งอเมทิสต์: สปิริตของเราที่เอฟเฟกต์ "เมื่อสปิริตนี้สูญสลาย/ถูกทำลายโดยคู่แข่ง" ทำงานแล้ว กลับขึ้นมือแทนแทรช (step ภายใน deathEffectReturn) */
  | { kind: 'deathEffectToHand'; source: number; levels: number[] }
  /** SD34 อเมทิสต์-ดราก้อน [รวมร่าง]: ระหว่างที่สปิริตนี้โจมตี เอฟเฟกต์ [รวมร่าง] ของเบรฟที่รวมร่างกับสปิริตนี้ ทำให้สปิริตคู่แข่งสูญสลาย/ถูกทำลาย = ส่งคอร์ไลฟ์คู่แข่ง 1 เม็ดลงรีเสิร์ฟ (Q16808) */
  | { kind: 'braveKillLife'; source: number; levels: number[] }
  /** เบรฟนี้ไม่ถูกนับในจำนวนเบรฟที่รวมร่างได้ของสปิริตชื่อนี้ (ฮิเมะสึรุอิจิมอนจิ → ชีรุ) */
  | { kind: 'braveNotCounted'; source: number; hostName: string }
  /** สปิริตนี้โจมตีไม่ได้ */
  | { kind: 'cannotAttack'; source: number; levels: number[]; if?: Condition; /** "เอฟเฟกต์นี้จะไม่ถูกทำให้ไร้ผล" */ cannotNegate?: true }
  /** BS21 แบท-บันนี่เกิร์ล: ผู้เล่นทุกคนเพิ่มคอร์จากวอยด์ไม่ได้ (รวมไลฟ์ · ห้ามที่ตัวผู้เล่น: Shield กันไม่ได้) ระหว่างที่ if จริง */
  | { kind: 'voidGainLock'; source: number; levels: number[]; if?: Condition }
  /** BS21 แบท-บันนี่เกิร์ล: ผู้เล่นทุกคนนำคอร์ในแทรชไปวางบนฟิลด์/รีเสิร์ฟด้วยเอฟเฟกต์ไม่ได้ ระหว่างที่ if จริง (step ใน TRASH_CORE_STEPS) */
  | { kind: 'trashCoreLock'; source: number; levels: number[]; if?: Condition }
  /** BS21 ดีอารีน: แอทแท็คสเต็ปของคู่แข่ง สปิริตของคู่แข่งที่ตรงตัวกรองต้องโจมตีถ้าทำได้ (forcedAttackers) */
  | { kind: 'oppMustAttack'; source: number; levels: number[]; filter: CardFilter }
  /** SD11 แบร์-โพลาร์: แอทแท็คสเต็ปของคู่แข่ง คู่แข่งต้องโจมตีอย่างน้อยเทิร์นละ 1 ครั้งถ้าทำได้ (ยังไม่มีการโจมตีในเทิร์นนี้ = จบแอทแท็คสเต็ปไม่ได้ขณะมีตัวที่โจมตีได้ · ไม่บังคับอัญเชิญ Q16597) */
  | { kind: 'oppMustAttackOnce'; source: number; levels: number[] }
  /** X13 รี-เจเนซิส: การ์ดนี้อัญเชิญไม่ได้ถ้าไม่ทิ้งการ์ดในมือเรา 1 ใบที่ตรงตัวกรอง (action summon เท่านั้น · อัญเชิญด้วยเอฟเฟกต์ไม่จ่ายคอสต์ = ไม่ได้) */
  | { kind: 'summonDiscardCost'; source: number; filter: CardFilter }
  /** PX13 (5 ใบ): จะถูกนำกลับขึ้นมือ/เด็คโดยเอฟเฟกต์ของคู่แข่ง = คงอยู่บนฟิลด์ในรูปแบบฟื้นสภาพ (ไม่ใช่การฟื้นสภาพ Q18477 · ใน returnCard) */
  | { kind: 'stayOnReturn'; source: number; levels: number[] }
  /** PX13 ไบ-เรอัน: ผู้เล่นทุกคนอัญเชิญการ์ดสปิริตโดยไม่จ่ายคอสต์ด้วยเอฟเฟกต์ไม่ได้ (รวมเบิร์สที่อัญเชิญตัวเอง Q18487 · Quick / Immortality จ่ายคอสต์ = ได้ Q18489) */
  | { kind: 'noFreeSpiritSummon'; source: number; levels: number[] }
  /** PX13 คัทลียา: เอฟเฟกต์ "เมื่อสปิริตนี้โจมตี" ของสปิริตทั้งหมดไม่ทำงาน (รวมโจมตีขณะรวมร่าง / โจมตี-ป้องกันตอนโจมตี Q18483 · เอฟเฟกต์ป้องกันที่ทำงานตอนโจมตียังได้ Q18485 · ตัวที่ไม่รับผลเอฟเฟกต์ของการ์ดนี้ไม่โดน Q18482) */
  | { kind: 'noAttackTriggers'; source: number; levels: number[] }
  /** SD14 ทารันไซเดอร์: เมื่อจะนำคอร์จากวอยด์มาวางบนการ์ดนี้ จำนวน +amount (addVoidCores) */
  | { kind: 'voidGainPlus'; source: number; levels: number[]; amount: number }
  /** BS21 ยาชิกานิด: Charge ของสปิริตคู่แข่งไม่ทำงาน (chargeBonus / bpDestroyBoostFor / millBoostFor) */
  | { kind: 'oppChargeOff'; source: number; levels: number[] }
  /** BS21 ดิสต์-ลักเซียน: เงื่อนไขรวมร่างของเบรฟคู่แข่งทั้งหมดกลายเป็น "คอสต์ตั้งแต่ cost" (braveFits · ตัวที่ไม่ผ่านถูกแยกออก: checkExcessBraves) */
  | { kind: 'oppBraveMinCost'; source: number; levels: number[]; cost: number }
  /** BS21 บีฮีมอธ: สปิริตของคู่แข่งทั้งหมดถือว่าเป็น Lv1 ระหว่างที่ if จริง (cardLevel) */
  | { kind: 'oppLevelOne'; source: number; levels: number[]; if?: Condition }
  /** BS20 ฮัลพาร์โดนิกซ์: สปิริตนี้ป้องกันไม่ได้ */
  | { kind: 'cannotBlock'; source: number; levels: number[] }
  /** BS20 ปากมหึมาของเจ้าสมุทร: สปิริตของคู่แข่งโจมตี = คู่แข่งต้องส่งคอร์ในรีเสิร์ฟ 1 เม็ดลงแทรช ไม่งั้นเอฟเฟกต์ [เมื่อสปิริตนี้โจมตี] ของตัวนั้นไม่ทำงาน (battle.attackEffectsOff) */
  | { kind: 'attackEffectTax'; source: number; levels: number[] }
  /** BS20 ดิเอนด์ ดราโกนิส: คอร์ของสปิริตของเราที่ถูกทำลาย วางบนการ์ดนี้แทนรีเสิร์ฟ (finishWaiting ใน ctx.ts) */
  | { kind: 'destroyedCoresToSelf'; source: number; levels: number[] }
  /** การ์ดในมือเราที่ตรงตัวกรอง ถือว่าเป็นการ์ดเมจิคที่มีเอฟเฟกต์ [Flash] steps (attackStepOnly = แอทแท็คสเต็ปของผู้เล่นทุกคน) */
  | { kind: 'grantMagic'; source: number; levels: number[]; filter: CardFilter; timing: 'flash'; steps: Step[]; label: string; attackStepOnly?: true }
  /** เมนสเต็ปของผู้เล่นทุกคน: คอร์จากวอยด์ที่วางโดยเอฟเฟกต์ มาจากไลฟ์ของเจ้าของเอฟเฟกต์แทน (เสียไลฟ์นี้สั่งใช้เบิร์สไม่ได้) */
  | { kind: 'voidFromLife'; source: number; levels: number[] }
  /** แอทแท็คสเต็ปของเรา: Holy Life ของสปิริตเราวางคอร์ที่ไลฟ์ count เม็ด (ซึกิอุซางิ · ทุกตัวรวมตัวเอง Q11689 · หลายใบไม่ซ้อนกัน) */
  | { kind: 'holyLifeCores'; source: number; levels: number[]; count: number; if?: Condition }
  /** เทิร์นของคู่แข่ง: ทำลายสปิริตสีที่ระบุทั้งหมดที่ฟื้นสภาพโดยเอฟเฟกต์ของสปิริต/อัลติเมท/เมจิค (ประตูปราสาทแห่งแคว้นบุปผาเหลือง) */
  | {
      kind: 'destroyRefreshedByEffect';
      source: number;
      levels: number[];
      /** ไม่ระบุ = ทุกสี */
      colors?: Color[];
      /** BS24 เคปเพนตัน: เฉพาะประเภทนี้ */
      types?: CardType[];
      /** BS24 เคปเพนตัน: เฉพาะแอทแท็คสเต็ปของคู่แข่ง */
      attackStepOnly?: true;
      /** BS24 เคปเพนตัน: ฟื้นสภาพด้วยเอฟเฟกต์เน็กซัสก็นับ */
      anySource?: true;
    }
  /** BS24 อัลติเมท บีฮีมอธ: การ์ดนี้ในมือถือว่าเป็นการ์ดสปิริตด้วย (ตัวกรอง types ที่มี 'spirit') */
  | { kind: 'alsoSpiritInHand'; source: number; levels: number[]; /** BS24 ไบรเวอร์: เฉพาะตอนสปิริตของเราใช้ Summon Bolt */ summonBoltOnly?: true }
  /** BS24 สุสานที่จักรพรรดิดาบหลับใหล: ผู้เล่นทุกคนจั่วการ์ดด้วยเอฟเฟกต์เบิร์สของการ์ดที่ไม่ใช่สีนี้ไม่ได้ */
  | { kind: 'burstDrawBan'; source: number; levels: number[]; exceptColor: Color }
  /** BS24 หอดนตรีริธมิค: สปิริตคอสต์ไม่เกิน maxCost ทั้งหมด (ผู้เล่นทุกคน) ถือว่าไม่มี Spirit Soul */
  | { kind: 'spiritSoulNull'; source: number; levels: number[]; maxCost: number }
  /** BS24 วีนัสเซเบอร์: [รวมร่าง] U Trigger ที่ฮิตของผู้รวมร่าง ถือว่าเป็น Critical Hit (เงื่อนไข uTriggerCard เป็นจริงเสมอเมื่อฮิต) */
  | { kind: 'uTriggerCritical'; source: number; levels: number[]; granted: true }
  /** Charge: [เอฟเฟกต์ BP-] ของเราที่ไม่ใช่ของอัลติเมท BP- เพิ่มขึ้น amount */
  | { kind: 'bpMinusBoost'; source: number; levels: number[]; amount: number; granted?: true }
  /** Charge: [เอฟเฟกต์ถอดคอร์] ลงรีเสิร์ฟของเราที่ไม่ใช่ของอัลติเมท ถอดคอร์เพิ่ม amount เม็ด */
  | { kind: 'coreRemovalBoost'; source: number; levels: number[]; amount: number; granted?: true }
  // ---------------- BS06
  /** Charge: [เอฟเฟกต์ฟื้นสภาพสปิริต] ของเรา จำนวนตัว +amount */
  | { kind: 'refreshCountBoost'; source: number; levels: number[]; amount: number; granted?: true }
  /** Charge: [เอฟเฟกต์เสื่อมสภาพคู่แข่ง] ของเรา จำนวนตัว +amount */
  | { kind: 'exhaustCountBoost'; source: number; levels: number[]; amount: number; granted?: true }
  /**
   * Kagemusha (การ์ดในมือ): เมื่อสปิริตของเราที่มี Soul Core ตกเป็นเป้าหมายเอฟเฟกต์ของคู่แข่ง
   * สามารถอัญเชิญการ์ดนี้ (จ่ายคอสต์) แล้วเอฟเฟกต์นั้นต้องเล็งการ์ดนี้แทน
   */
  | { kind: 'kagemusha'; source: number }
  /** Kagemusha ของเราทำงานได้แม้สปิริตเผ่านี้ที่ตกเป็นเป้าจะไม่มี Soul Core (ไทคูน) */
  | { kind: 'kagemushaNoSoul'; source: number; levels: number[]; families: string[] }
  /** อัญเชิญโดย Kagemusha: สามารถเสื่อมสภาพเน็กซัสนี้เพื่ออัญเชิญไม่จ่ายคอสต์ (อู่พิทักษ์สวรรค์) */
  | { kind: 'kagemushaFree'; source: number; levels: number[] }
  /** ถ้าเงื่อนไขจริง การ์ดสปิริตในมือเราที่ตรงตัวกรองได้รับ [Quick] (เกรย์ไนท์) */
  | { kind: 'grantQuick'; source: number; levels: number[]; filter: CardFilter; if?: Condition }
  /** เด็คของผู้เล่นทุกคนจะไม่ถูกทิ้ง */
  | { kind: 'noMill'; source: number; levels: number[]; /** BS17 เพนตัน: เฉพาะเด็คของเรา (ทิ้งโดยเอฟเฟกต์ของคู่แข่ง) */ ownOnly?: true; /** BS25 เอ็กโซสคัล: [รวมร่าง] เท่านั้น */ if?: Condition }
  /** ผู้เล่นทุกคน: จั่วการ์ดตั้งแต่ 2 ใบใน 1 ครั้งโดยเอฟเฟกต์ = การ์ดบนสนาม/ในมือทั้งหมดของฝ่ายนั้นไปใต้สุดเด็ค (คิชูด็อก) */
  | { kind: 'multiDrawPunish'; source: number; levels: number[] }
  /** คู่แข่งอัญเชิญการ์ดสปิริตคอสต์ดั้งเดิมไม่เกิน maxCost: ใช้สัญลักษณ์ลดคอสต์ไม่ได้ */
  | { kind: 'opponentNoReduction'; source: number; levels: number[]; maxCost: number; /** BS30 แพนกอน: ผู้เล่นทุกคน · เฉพาะการ์ดประเภทนี้ */ bothSides?: true; types?: CardType[]; if?: Condition }
  /** สปิริตนี้รวมร่างกับเบรฟได้ไม่เกิน count ใบ */
  /** BS08 อามิตะเนียวไรโช: ขณะที่สปิริตของเราที่ตรงตัวกรองกำลังโจมตี การ์ดนี้นับเป็น count ใบ (เมื่อนับจำนวนการ์ดบนสนามของเรา) */
  | { kind: 'countsAs'; source: number; levels: number[]; count: number; whileOwnAttacker: CardFilter }
  // ---------------- BS23
  /** สกอร์-สเปียร์: เบรฟของเราที่อยู่เดี่ยว (สถานะสปิริต) ทั้งหมด ถือว่ามี คอสต์ cost / เผ่า families / BP Lv1 = bp */
  | {
      kind: 'braveSpiritStats';
      source: number;
      levels: number[];
      cost: number;
      families: string[];
      bp: number;
      /** BS29 สกอร์-สเปียร์ REVIVAL: เฉพาะอิมาจินเบรฟในรูปแบบสปิริตที่มีคอร์ตั้งแต่ 1 เม็ด (โจมตีได้ · ใบเดิม BS23 = เบรฟที่ไม่ใช่อิมาจิน) */
      imagineOnly?: true;
      /** สูญเสียเอฟเฟกต์ในฐานะเบรฟ */
      loseBraveEffects?: true;
      /** โจมตีได้เทิร์นละ 1 ครั้ง */
      attackOnce?: true;
      if?: Condition;
    }
  /** อควา-เอลิซิออน: รีเฟรชสเต็ป สปิริตที่ไม่ได้รวมร่างฟื้นสภาพได้แค่ 1 ตัว และเน็กซัสฟื้นสภาพไม่ได้ (bothPlayers = ของผู้เล่นทุกคน) */
  | { kind: 'refreshStepLimit'; source: number; levels: number[]; bothPlayers?: true }
  /** ชไตน์-บอร์ก: คอร์ที่จะถูกวางที่รีเสิร์ฟของคู่แข่งโดยเอฟเฟกต์ของเรา ลงแทรชคู่แข่งแทน */
  | { kind: 'oppReserveToTrash'; source: number; levels: number[] }
  /** เลเวียดัน: สปิริตทั้งหมดของเรา ถือว่าเป็นสปิริตที่ไม่มีข้อความเอฟเฟกต์ */
  | { kind: 'noEffectTextAllies'; source: number; levels: number[] }
  /** รีน: การ์ดนี้ได้รับเผ่าทั้งหมดที่สปิริตทั้งหมดของเรามี */
  | { kind: 'familiesFromAllies'; source: number; levels: number[]; /** บรรทัด [รวมร่าง]: มีผลเฉพาะตอนมีเบรฟรวมร่าง */ braved?: true }
  /** พี่น้องไลรา: นับจำนวนสปิริตด้วยเอฟเฟกต์ของสปิริตของเรา = การ์ดนี้นับเป็น 2 ตัว */
  | { kind: 'countsAsTwo'; source: number; levels: number[] }
  | {
      kind: 'braveSlots';
      source: number;
      levels: number[];
      count: number;
      /** สปิริตของเราที่ตรงตัวกรองทั้งหมด (แทนตัวการ์ดนี้) */
      allies?: CardFilter;
      /** BS27 เบรฟซาจิทาเรียส: [รวมร่าง] ผลที่ผู้รวมร่างได้รับ (เบรฟใบนี้ต้องรวมร่างอยู่) */
      granted?: true;
      /** BS27: นับเฉพาะเมื่อเบรฟทุกใบที่รวมร่าง (รวมใบที่จะเพิ่ม) ตรงตัวกรองนี้ */
      braves?: CardFilter;
      /** BS30 อาวริเอล: เบรฟสีละ 1 ใบ (ทุกใบที่รวมร่างต้องไม่มีสีซ้ำกัน) */
      distinctColors?: true;
    }
  /** ไลฟ์ของเราได้รับความเสียหายจากสปิริต/อัลติเมทของคู่แข่งได้เพียง 1 เม็ดต่อ 1 ตัวต่อเทิร์น */
  /** SD20 กองบัญชาการภาคเหนือแห่งโลการ์ด: ในแต่ละเทิร์น เอฟเฟกต์ของอัลติเมทคู่แข่งทำให้ไลฟ์ของเราลดลงรวมได้ไม่เกิน 1 (ไม่นับการโจมตี) */
  | { kind: 'ultEffectLifeCap'; source: number; levels: number[]; if?: Condition }
  /** SD24 มุเก็นดราก้อน โนวา: การ์ดนี้ (ในมือ) สัญลักษณ์ลดคอสต์ทุกช่องถือว่าเป็นสีเหล่านี้ด้วย */
  | {
      kind: 'reductionAlsoColors';
      source: number;
      levels: number[];
      colors: Color[];
      /** BS28 ซาเคีย: ให้การ์ดในมือเราที่ตรงตัวกรอง (แทนการ์ดนี้) */
      allies?: CardFilter;
      /** เฉพาะแอทแท็คสเต็ป (ของผู้เล่นทุกคน) */
      attackStepOnly?: true;
    }
  /** BS28 คาน่อน: เมื่อสปิริต/อัลติเมทของคู่แข่งกลายเป็น BP0 (โดยเอฟเฟกต์ BP- ของเรา) ทำลายตัวนั้น */
  | { kind: 'destroyOppAtZero'; source: number; levels: number[]; /** BS20 นางฟ้าพรีมา / ลาลาฟาเอล: เฉพาะช่วงที่เงื่อนไขนี้จริง */ if?: Condition; /** BS20 ลาลาฟาเอล: นำกลับไปไว้บนสุดเด็คแทนการทำลาย (ถามก่อน) */ toDeckTop?: true }
  /** BS35 ดูเรียลบาที่ 27: เมื่อสปิริต/อัลติเมทของคู่แข่งกลายเป็น BP0 (โดยเอฟเฟกต์ BP- ของเรา) เสื่อมสภาพตัวนั้น */
  | { kind: 'exhaustOppAtZero'; source: number; levels: number[] }
  /** BS35 เมาท์เทนแพร์: จำนวนการ์ดที่เราเปิดด้วย Mealtiply (増食) +count */
  | { kind: 'mealtiplyBoost'; source: number; levels: number[]; if?: Condition; count: number }
  /** BS27 กริซแครช: การ์ดนี้ในมือ ถูกทิ้งจากมือโดยเอฟเฟกต์ของเรา = อัญเชิญไม่จ่ายคอสต์แทนการลงแทรชได้ */
  | { kind: 'summonOnOwnDiscard'; source: number }
  /** BS27 บาบิเรเซอร์: คู่แข่งสั่งใช้เบิร์สได้เมื่อจ่ายคอสต์ของการ์ดนั้น (if = เงื่อนไขของการ์ดนี้) */
  | { kind: 'burstCostRequired'; source: number; levels: number[]; if?: Condition }
  /** BS27 เคียว-ฮอร์น: การ์ดนี้ที่ถูกเปิดด้วย Mealtiply ถือว่ามีคอสต์ N */
  | { kind: 'mealtiplyCost'; source: number; levels: number[]; cost: number }
  /** BS27 ฟรอมาจ: การ์ดนี้ที่ถูกเปิดด้วย Mealtiply อัญเชิญไม่จ่ายคอสต์ได้ (ไม่ต้องตรงตัวกรองของ Mealtiply) */
  | { kind: 'mealtiplyFree'; source: number; levels: number[] }
  /** BS39 No.14 ก็อดแอปเปิลริเวอร์: การ์ดเน็กซัสนี้ที่ถูกเปิดโดย Mealtiply วางได้โดยไม่จ่ายคอสต์ */
  | { kind: 'mealtiplyNexusFree'; source: number; levels: number[] }
  /** PB16 เทพมารแสง: อิมาจินเบรฟนี้ในรูปแบบสปิริต โจมตีและป้องกันได้ (ไม่เสื่อมสภาพ = กติกาอิมาจินเดิม) */
  | { kind: 'imagineBattles'; source: number; levels: number[] }
  /** BS27 (BS36-XX02) มังกรต้นกำเนิดแห่งสีฟ้า แพนเจีย: เน็กซัสของเราที่มีคอร์ตั้งแต่ 1 เม็ด สูญเสียเอฟเฟกต์ในฐานะเน็กซัส และถือว่าเป็นสปิริต "คอสต์ N / เผ่า / Lv1 BP / ไม่มีเอฟเฟกต์" (if = ช่วงเวลา) */
  | { kind: 'nexusAsSpirit'; source: number; levels: number[]; cost: number; families: string[]; bp: number; if?: Condition }
  /** BSC05 ซาวาเอล: การ์ดที่ถูกเปิดโดย Friend ของสปิริตนี้ นำกลับไปไว้บนสุดเด็คได้ (if = แอทแท็คสเต็ปของเรา) */
  | { kind: 'friendKeepTop'; source: number; levels: number[]; if?: Condition }
  /** BSC05 ลอเรีย ไชเกิร์ล: ไลฟ์ของเราจะลดจากการโจมตีของคู่แข่ง = นำการ์ดนี้กลับไปใต้สุดเด็คแทนได้ (if = แอทแท็คสเต็ปของคู่แข่ง) */
  | { kind: 'lifeLossSelfBottomGuard'; source: number; levels: number[]; if?: Condition }
  /**
   * BSC05: การ์ดนี้ที่ถูกเปิดโดย Friend ของเรา (sameTeam = ของสปิริตทีมเดียวกัน)
   * hand = นำขึ้นมือได้ · summonFree = อัญเชิญไม่จ่ายคอสต์ได้ · summonExhausted = อัญเชิญไม่จ่ายคอสต์ในรูปแบบเสื่อมสภาพได้ · nexusFree = วางไม่จ่ายคอสต์ได้
   * soulBurst = สั่งใช้ Soul Burst ของการ์ดนี้ทันที (บังคับ) · steps = ทำ steps ทันที (บังคับ · sourceId = การ์ดนี้)
   */
  | { kind: 'friendOpened'; source: number; levels: number[]; mode: 'hand' | 'summonFree' | 'summonExhausted' | 'nexusFree' | 'soulBurst' | 'steps'; sameTeam?: true; steps?: Step[] }
  /** BSC05 ฌาน / เซฟี่: การ์ดที่ถูกเปิดโดย Friend (selfOnly = ของสปิริตนี้) ที่ตรงตัวกรอง ถือว่ามีคอสต์ N (if = เงื่อนไขของการ์ดนี้ เช่น แอทแท็คสเต็ปของเรา) */
  | { kind: 'friendCostAs'; source: number; levels: number[]; cost: number; filter: CardFilter; selfOnly?: true; if?: Condition }
  /** BSC05 ทัศนศึกษาแห่งความทรงจำ Lv1: การ์ดที่ถูกทิ้งโดย Friend ของเรา นำขึ้นมือ (if = แอทแท็คสเต็ป) */
  | { kind: 'friendRestToHand'; source: number; levels: number[]; if?: Condition }
  /** BSC05 ทัศนศึกษาแห่งความทรงจำ Lv2: การ์ดสปิริตถูกเปิดโดย Friend ของเรา = โซลคอร์บนเน็กซัสนี้ลงแทรช เพื่อให้คอสต์ของการ์ดนั้น +1/-1 ได้ */
  | { kind: 'friendCostShift'; source: number; levels: number[]; if?: Condition }
  /** BSC05 เนย์-แลนเทล: เมจิคที่ถูกทิ้งโดย Friend ของสปิริตเราที่ตรง from นำขึ้นมือได้ แล้ว Friend นั้นทำงานอีก 1 ครั้ง (ไม่ซ้อนกัน) */
  | { kind: 'friendMagicRetry'; source: number; levels: number[]; from: CardFilter; if?: Condition }
  /** BSC05 มิสตี้ X05: เมื่ออัญเชิญการ์ดสปิริตด้วยเอฟเฟกต์ของเรา อัญเชิญในรูปแบบฟื้นสภาพ (if = แอทแท็คสเต็ปของเรา) */
  | { kind: 'effectSummonRefreshed'; source: number; levels: number[]; if?: Condition }
  /** BS29 ซาจิตโต้ REVIVAL: รวมร่างกับอิมาจินเบรฟได้ทั้งขวาและซ้าย อย่างละ 1 ใบ (braveRoom / hostSideTaken) */
  | { kind: 'twoImagines'; source: number; levels: number[] }
  /** BS29 ริงเทล / บรอส-ทีก้า: การ์ดนี้ที่ถูกเปิดโดยเอฟเฟกต์ของการ์ดชื่อ by ของเรา (Bombardment) อัญเชิญไม่จ่ายคอสต์ได้ */
  | { kind: 'revealedFreeSummon'; source: number; levels: number[]; by: string }
  /** BS27 แจ็คโอแลนเทิร์น: ขณะการ์ดนี้ถูกอัญเชิญ สปิริตของคู่แข่งทั้งหมดสูญเสียเอฟเฟกต์ (effectsNegated ระหว่าง whileSummoning ใน rules.ts: คอสต์ / action อัญเชิญ / วางคอร์ตอนอัญเชิญด้วยเอฟเฟกต์ / trigger อัญเชิญเข้าคิว · คิวเริ่มทำงาน = จบ) */
  | { kind: 'summonNegatesOpp'; source: number; levels: number[] }
  /** BS27 No.29 แอปเปิลกู้ด: สปิริต/อัลติเมทของคู่แข่งที่คอสต์ตรง costs สูญเสียเอฟเฟกต์ทั้งหมด (ownTurnOnly = เทิร์นของเรา) */
  | { kind: 'negateOpponentSpirits'; source: number; levels: number[]; costs: number[]; ownTurnOnly?: true; if?: Condition }
  /** BS28 สมบัติลับแห่งจักรวรรดิทะเล: แอทแท็คสเต็ปของเรา การ์ดในมือที่ต้องทิ้งจากเอฟเฟกต์ของสปิริต/อัลติเมทสีนี้ของเรา ลดลง 1 ใบ */
  | { kind: 'discardReduce'; source: number; levels: number[]; color: Color }
  /** SD24 แอนติโกนอส: เบรฟทั้งหมดของสปิริตรวมร่างของผู้เล่นทุกคน ถือว่ามีคอสต์ 0 (ใน fieldCost) */
  | { kind: 'bravesCostZero'; source: number; levels: number[] }
  /** SD24 ประตูเมืองแห่งการ์กันด์: ไลฟ์ของผู้เล่นทุกคน ลดจากการโจมตีแต่ละครั้งของสปิริต (ไม่รวมอัลติเมท) ได้ไม่เกิน 1 */
  | { kind: 'lifePerAttackCapAll'; source: number; levels: number[] }
  /** BS04 No.1 นอร์ธซีโรด: ไลฟ์ของเจ้าของการ์ดไม่ได้รับความเสียหายจากการโจมตีของการ์ดคู่แข่งที่ตรงตัวกรอง (attacker) */
  | { kind: 'lifeImmuneFromAttacker'; source: number; levels: number[]; if?: Condition; attacker: CardFilter }
  | { kind: 'lifeDamageCap'; source: number; levels: number[]; /** BS22 ซิลลิมาไนต์: ไลฟ์ของผู้เล่นทุกคน */ bothPlayers?: true; /** BS22 ซิลลิมาไนต์: รวมไลฟ์ที่ลดด้วยเอฟเฟกต์ของตัวนั้น (Q4377) */ withEffects?: true; if?: Condition; /** BS24 ชิลด์ไรนอส: เฉพาะผู้โจมตีที่ตรงตัวกรอง */ attacker?: CardFilter; /** BS30 ทริปเปิลเฮฟวี่: รวมทุกการโจมตีในเทิร์นไม่เกิน 1 (แทน 1 ต่อผู้โจมตี) */ total?: true; /** BSC04 แบ็คสเตจ: เฉพาะผู้โจมตีที่มีเจ็มตั้งแต่ N เม็ด */ minSymbols?: number }
  // ---------------- BS07
  /**
   * On Stage (แอทแท็คสเต็ปของเรา): สปิริตนี้กลับไปใต้เด็คแทนการโจมตี แล้วทำ steps (action onStage)
   * keyword = เป็น "On Stage" จริง (ปลุก trigger onStage/allyOnStage) · ไม่ใส่ = กลับใต้เด็คแทนการโจมตีเฉย ๆ (ลิลี่)
   * if = เงื่อนไขที่ต้องทำได้ ("เพื่อ" ท่อนหลังต้องทำได้)
   */
  | { kind: 'onStage'; source: number; levels: number[]; label: string; steps: Step[]; if?: Condition; keyword?: true }
  /** "เมื่อสปิริตของเราจะทำการ On Stage, สามารถเสื่อมสภาพสปิริตนั้น เพื่อถือว่ากลับใต้สุดเด็คแล้ว" (รีเซ่-โครมเวล) */
  | {
      kind: 'onStageReplace';
      source: number;
      levels: number[];
      if?: Condition;
      /** BSC04 แบ็คสเตจ: เสื่อมสภาพการ์ดนี้ (เน็กซัส) แทน · สปิริตที่ On Stage อยู่ต่อสภาพเดิม */
      exhaustSelf?: true;
    }
  /** การ์ดของเราที่ตรง scope ไม่ถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง (soloPart = เป็นความสามารถ Solo Part) */
  | { kind: 'destroyImmune'; source: number; levels: number[]; if?: Condition; /** BS17 อาร์เชีย: เฉพาะเอฟเฟกต์ของการ์ดประเภทนี้ */ fromTypes?: CardType[]; scope: { ownNamed: string[] } | { own: CardFilter } | /** BS16 เซอร์ไวเวอร์: การ์ดนี้เอง */ { self: true }; soloPart?: true }
  /** "หลังจากจบแอทแท็คสเต็ปของเรา: เข้า [รีเฟรชสเต็ป] / [แอทแท็คสเต็ป] อีก 1 ครั้ง" once = ไม่เกินเทิร์นละ/เกมละ 1 ครั้ง */
  | { kind: 'extraSteps'; source: number; levels: number[]; if?: Condition; /** draw = BS28 รีดดิ้ง โอริกซ์: เข้าดรอว์สเต็ป (จั่วทันที ไม่รอกด) */ steps: ('refresh' | 'attack' | 'draw')[]; once: 'turn' | 'game'; /** นับรวมการ์ดชื่อเดียวกัน (attachScripts ใส่ให้) */ onceByName?: true }
  /** "เมื่อ <attacker> ของเราโจมตี คู่แข่งป้องกันได้ด้วยสปิริต/อัลติเมทตั้งแต่ 1 ตัวที่ Lv รวมตั้งแต่ minLevel แล้วเราเลือกสู้ 1 ตัว" */
  | { kind: 'blockLevelSum'; source: number; levels: number[]; if?: Condition; attacker: CardFilter; minLevel: number }
  /** "แอทแท็คสเต็ปของเรา: <attacker> ของเราจะไม่ถูกป้องกันโดยสปิริต/อัลติเมทคอสต์ไม่เกิน maxCost ของคู่แข่ง" */
  | { kind: 'unblockableByCost'; source: number; levels: number[]; if?: Condition; attacker: CardFilter; maxCost?: number; /** P14 โฮโอ: ไม่ถูกป้องกันโดยสปิริต/อัลติเมทที่มี Lv ตรงกับค่าเหล่านี้ */ blockerLevels?: number[]; /** BS27 เคียว-ฮอร์น: blockerLevels ใช้กับสปิริตเท่านั้น (อัลติเมทป้องกันได้) */ levelsSpiritsOnly?: true; /** BS15 วิงบีฮีมอธ: ไม่ถูกป้องกันโดยสปิริต Lv ไม่เกินนี้ */ maxLevel?: number; /** BSC02 วันหยุดของดีว่า: ไม่ถูกป้องกันโดยสปิริตใด ๆ ของคู่แข่ง */ bySpirits?: true; /** BSC22 เชย์รอน: ไม่ถูกป้องกันโดยสปิริต/อัลติเมทที่มีคอร์ N เม็ดพอดี */ blockerCores?: number; /** BS28 เคปเพนตันฝึกหัด: ไม่ถูกป้องกันโดยอัลติเมทของคู่แข่ง */ byUltimates?: true; /** LM16 เรย์-โอบะ: ไม่ถูกป้องกันโดยสปิริต BP ไม่เกิน N ของคู่แข่ง */ blockerMaxBp?: number }
  /** "การ์ดสปิริตนี้, เมื่อ..., จะถือว่ามีคอสต์ N" (ในมือ/นอกมือ) */
  | { kind: 'selfCostIf'; source: number; cost: number; if: Condition }
  /** "การ์ดนี้ที่เซ็ทอยู่ เมื่อถูกทิ้งโดยคู่แข่ง, สามารถสั่งใช้เบิร์สโดยไม่สนเงื่อนไขได้" */
  | {
      kind: 'burstOnDiscard';
      source: number;
      /** BS28 มิเรฟา: ไม่ใช่สั่งใช้เบิร์ส แต่ทำ steps นี้ (บังคับ) หลังการ์ดนี้ถูกทิ้ง */
      steps?: Step[];
    }
  /** BS28 ปริ๊นเซส ฮาจิคาซึกิ: เบิร์สที่เซ็ทของเราที่ตรงตัวกรองถูกทิ้งโดยคู่แข่ง = สั่งใช้ได้โดยไม่สนเงื่อนไข (เหมือน burstOnDiscard บนการ์ดนั้น) */
  | { kind: 'burstOnDiscardAllies'; source: number; levels: number[]; filter: CardFilter; if?: Condition }
  // ---------------- BS08
  /** คอร์บนการ์ดของเราที่ตรงตัวกรองจะเหลือน้อยกว่า min เม็ดโดยคู่แข่งไม่ได้ */
  | { kind: 'coreFloor'; source: number; levels: number[]; if?: Condition; filter: CardFilter; /** lv1 = เท่าเลเวลคอสต์ Lv1 ของแต่ละการ์ด */ min: number | 'lv1'; /** BS15 โยโรอิฟุคุโร: เฉพาะการ์ดนี้ */ self?: true; /** BS16 "โดยเอฟเฟกต์ของผู้เล่นทุกคน" (ไม่ระบุ = เฉพาะคู่แข่ง) */ anyPlayer?: true; /** BS23 แมนติกส์-มาซามุเนะ: การ์ดของผู้เล่นทุกคน (ตัวกรองใช้กับทั้งสองฝ่าย) */ bothSides?: true; /** เฉพาะแอทแท็คสเต็ป (ของผู้เล่นทุกคน) */ attackStepOnly?: true }
  /** BS16 อาพาโท: การ์ดของเราที่ตรงตัวกรองบนสนาม ถือว่ามีคอสต์ cost */
  | { kind: 'allyCostSet'; source: number; levels: number[]; if?: Condition; filter: CardFilter; cost: number; /** BS29 No.39: คอสต์รวม (รวมเบรฟที่รวมร่าง) ถือว่าเป็น cost */ total?: true }
  /** BS29 จักกลิงกาเรียน: สปิริตของเราที่ตรง attacker เทียบ BP กับผู้ป้องกันคอสต์ตั้งแต่ minCost = ไม่เทียบ BP และถือว่าไม่ถูกป้องกัน */
  | { kind: 'unblockedVsCost'; source: number; levels: number[]; if?: Condition; attacker: CardFilter; minCost: number }
  /** BS16 เวลซันดี: การ์ดของเราที่ตรงตัวกรองที่ถูกวางที่แทรชโดย U Trigger ของคู่แข่ง ถือว่าคอสต์ +amount (เทียบฮิต) */
  | { kind: 'uTriggerCostBoost'; source: number; levels: number[]; if?: Condition; filter: CardFilter; amount: number }
  /** BS17 เซเบอร์เซเซริ: การ์ดนี้ถูกวางจากเด็คเราที่แทรชโดย U Trigger ของอัลติเมทคอสต์ไม่เกิน maxCost ของคู่แข่ง = Guard (ไม่ฮิต) */
  | { kind: 'uTriggerGuard'; source: number; levels: number[]; maxCost: number }
  /**
   * BS26 Trigger Counter (การ์ดในมือ): เมื่อ U Trigger ของคู่แข่งฮิต ก่อนผลฮิตทำงาน
   * เบรฟ/สปิริต = จ่ายคอสต์อัญเชิญ แล้วทำ steps (ถ้าอยู่บนสนาม) · เมจิค = จ่ายคอสต์ใช้ แล้วทำ steps (ลงแทรช)
   */
  | { kind: 'triggerCounter'; source: number; levels: number[]; steps: Step[] }
  /** BS26 ซิกเฟซุล: เมื่อการ์ดนี้ตกเป็นเป้าของเอฟเฟกต์คู่แข่ง สามารถทิ้งการ์ดในมือ 1 ใบเพื่อไม่รับผลเอฟเฟกต์นั้น (key = ใช้ได้ตามเงื่อนไข if เช่น usedFewerThan) */
  | { kind: 'targetDodge'; source: number; levels: number[]; if?: Condition; key?: string; /** BS30 คอนดรัด: เสื่อมสภาพการ์ดนี้แทนการทิ้งมือ (ต้องฟื้นสภาพอยู่) */ exhaust?: true }
  /** BS26 จุดเชื่อมกาลอวกาศ A-01: สปิริตคอสต์ต่ำกว่า min ไม่นับในเงื่อนไขอัญเชิญของอัลติเมท (ผู้เล่นทุกคน) */
  /** BS26 เมืองแห่งความโศก โทรเมอา: อัญเชิญเบรฟจากมือด้วย Trigger Counter ไม่ต้องจ่ายคอสต์ */
  | { kind: 'triggerCounterFree'; source: number; levels: number[] }
  /** BS26 เอคิดนา: ใช้ Trigger Counter ของการ์ดเมจิคของเราได้โดยไม่ต้องจ่ายคอสต์ */
  | { kind: 'triggerCounterMagicFree'; source: number; levels: number[]; if?: Condition }
  /** BS26 พาร์ฟูม: การ์ดของเราที่ตรงตัวกรองไม่ถูกป้องกันโดยการ์ดประเภทนี้ของคู่แข่ง */
  | { kind: 'alliesUnblockableBy'; source: number; levels: number[]; if?: Condition; filter: CardFilter; by: 'spirits' | 'ultimates'; /** BS35 ก็อด-เซคส์ -รูปแบบที่ห้า-: ไม่รวมการ์ดนี้ */ notSelf?: true }
  /** BS26 วาร์โกเบรฟ: การ์ดของคู่แข่งที่ตรงตัวกรองโจมตีไม่ได้ (granted = ผู้รวมร่างได้รับ) */
  | { kind: 'opponentAttackBan'; source: number; levels: number[]; if?: Condition; filter: CardFilter; granted?: true }
  /** BS26 ชิโรคาบุโตะ: การ์ดของคู่แข่งที่ตรงตัวกรองคอสต์ +amount (ลบได้) */
  | { kind: 'opponentCostBoost'; source: number; levels: number[]; if?: Condition; filter: CardFilter; amount: number; /** BS27 แซนด์ดีมอน: amount × จำนวนการ์ดที่อยู่ใต้การ์ดนั้น */ perUnder?: true; /** BS30 โยนากุนิ: amount × จำนวนการ์ดของเจ้าของความสามารถที่ตรงตัวกรอง */ perAllies?: CardFilter }
  /** BS26 ชิโรคาบุโตะ: การ์ดของเราที่ตรงตัวกรองไม่ถูกป้องกันโดยการ์ดคู่แข่งที่เสื่อมสภาพ */
  | { kind: 'unblockableByExhausted'; source: number; levels: number[]; if?: Condition; filter: CardFilter }
  | { kind: 'summonConditionMinCost'; source: number; levels: number[]; if?: Condition; min: number }
  /** BS16 เวลซันดี: รีเฟรชสเต็ปของคู่แข่ง เราก็ทำรีเฟรชสเต็ปด้วย */
  | { kind: 'refreshWithOpponent'; source: number; levels: number[] }
  /** BS16 โนวา-เรมแนนต์: สปิริตทั้งหมดจะรวมร่างไม่ได้ */
  | { kind: 'noBraving'; source: number; levels: number[]; /** P16 ก็อด-เซคส์ -รูปแบบโรโลโนะ-: เฉพาะการ์ดนี้ และไม่ถูกทำให้ไร้ผล */ selfOnly?: true; /** BS22 บาลอร์: เฉพาะสปิริตที่ตรงตัวกรอง (รวมร่างอยู่แล้ว = ต้องแยก Q4358) */ filter?: CardFilter }
  /** P16 ฤดูร้อน ไปเล่นทะเลกันเถอะ: คอสต์ (คอร์ที่ต้องมี) ของเลเวล level ของการ์ดเราที่ตรงตัวกรอง กลายเป็น cost */
  | { kind: 'levelCostSet'; source: number; levels: number[]; filter: CardFilter; level: number; cost: number }
  /** P16 ซาวาเอล: การ์ดนี้ที่ถูกเปิดด้วย Friend ของเรา ถือว่ามีคอสต์ N ด้วย (คอสต์เดิมก็ยังนับ) */
  | { kind: 'friendAlsoCost'; source: number; levels: number[]; cost: number }
  /** BS16 ไอนี่: การ์ดนี้ในมือ ใน [ดรอว์สเต็ปของเรา] สามารถทิ้งการ์ดนี้ เพื่อจำนวนจั่ว +amount */
  | { kind: 'handDrawBoost'; source: number; levels: number[]; amount: number }
  /** บรรทัดที่ไม่มีผลเอง (ผลอยู่ในสคริปต์ของการ์ดอื่น เช่น โฟคาลอร์ → เบลเซบีท) */
  | { kind: 'textOnly'; source: number; levels: number[] }
  /** BS16 เอ็นเตอร์ไพรซ์: เอฟเฟกต์ [เมื่อสปิริตนี้ป้องกัน] ของสปิริตเราทั้งหมด ทำงานเมื่อโจมตีด้วย */
  | { kind: 'blockTriggersOnAttack'; source: number; levels: number[]; if?: Condition; /** BS24 เด็คเมาน์เทน: เฉพาะสปิริตของเราที่ตรงตัวกรอง */ filter?: CardFilter }
  /** BS24 ซิลลิมาไนต์: ไลฟ์ของเราไม่ลดลงจากการโจมตี/เอฟเฟกต์ของสปิริตคู่แข่งที่มีเจ็ม symbols เม็ดพอดี */
  | { kind: 'symbolLifeShield'; source: number; levels: number[]; if?: Condition; symbols: number }
  /** BS24 เด็คเมาน์เทน: เมนสเต็ปของผู้เล่นทุกคน สัญลักษณ์ลดคอสต์ที่ไม่ใช่สีเหล่านี้ของการ์ดสปิริต/อัลติเมทคอสต์ไม่เกิน maxCost ในมือ ถือว่าไม่มี */
  | { kind: 'reductionOnlyColors'; source: number; levels: number[]; if?: Condition; colors: Color[]; maxCost: number }
  /** BS16 ลานล่าของมังกรติดเกราะ: เมนสเต็ปของคู่แข่ง "เมื่อสปิริต/เบรฟนี้ถูกอัญเชิญ" ของการ์ดคู่แข่งไม่ทำงาน */
  | { kind: 'opponentNoSummonTriggers'; source: number; levels: number[] }
  /** BS16 ไวท์แคร็ก: การ์ดนี้ในมือ ระหว่างที่คู่แข่งไม่ได้เซ็ทเบิร์ส ได้รับสัญลักษณ์ลดคอสต์เพิ่ม */
  | { kind: 'handReductionBonus'; source: number; levels: number[]; reduction: Partial<Record<SymbolColor, number>>; ifOpponentNoBurst?: true }
  /** BS16 แนวกางเขนแห่งดวงดาว: การ์ดในมือที่ตรงตัวกรอง สัญลักษณ์ลดคอสต์สี from count เม็ด ถือว่าเป็นสี to ด้วย */
  | { kind: 'reductionAlso'; source: number; levels: number[]; /** BS22 สวนกุหลาบย้อมชาด */ if?: Condition; filter: CardFilter; from: SymbolColor; to: SymbolColor; count: number }
  /** แอทแท็คสเต็ปของคู่แข่ง: สปิริตนี้ป้องกันสปิริตที่ BP น้อยกว่าสปิริตนี้ไม่ได้ */
  | { kind: 'cannotBlockLowerBp'; source: number; levels: number[] }
  /** ขณะทำการ Showdown สปิริตนี้ BP+amount */
  | { kind: 'showdownBp'; source: number; levels: number[]; amount: number }
  /** สีของการ์ดนี้ถือว่าเป็นสีนี้ด้วย (ใช้คู่กับ symbolAlsoColor ถ้าเจ็มด้วย) */
  | { kind: 'colorAlso'; source: number; levels: number[]; color: Color }
  /** สปิริตของเราที่ตรงตัวกรองทั้งหมดได้รับ [Evolution] */
  | { kind: 'grantEvolution'; source: number; levels: number[]; filter: CardFilter }
  /** ผู้เล่นทุกคนนำคอร์จากวอยด์มาวางที่ไลฟ์ไม่ได้ */
  | { kind: 'noLifeFromVoid'; source: number; levels: number[]; /** BS15 ประตูชัย: เฉพาะคู่แข่ง */ opponentOnly?: true }
  // ---------------- BS09
  /** ถ้าเงื่อนไขจริง สปิริตนี้ได้รับเผ่านี้ */
  /** BSC02 ชุดตุ๊กตาเพนตัน: การ์ดนี้ (granted = ผู้รวมร่าง) เป็นทีมเหล่านี้ด้วย */
  | { kind: 'teamAlso'; source: number; levels: number[]; teams: string[]; granted?: true }
  | { kind: 'familyAlso'; source: number; levels: number[]; if?: Condition; family: string; /** BS29 อิกัว-บักกี้: "สปิริตนี้/การ์ดสปิริตนี้" = มีผลนอกสนามด้วย (มือ/เด็ค/แทรช) */ anyZone?: true; /** BSC04 ชุดซานต้า: เบรฟให้ผู้รวมร่าง */ granted?: true; /** BS10: การ์ดของเราที่ตรงตัวกรองได้รับแทน (ไม่ใช่ตัวการ์ดนี้) */ allies?: CardFilter }
  /** การ์ดของเราที่ตรงตัวกรอง ใช้โซลคอร์ร่วมจ่ายคอสต์อัญเชิญ เพื่ออัญเชิญโดยไม่สนเงื่อนไข (《เงื่อนไขอัญเชิญ》) ได้ */
  | { kind: 'ignoreSummonCondition'; source: number; levels: number[]; filter: CardFilter; /** BS26 ฮิโนโกะ: ไม่สนเงื่อนไขอัญเชิญเลย (ไม่ต้องจ่ายด้วยโซลคอร์) */ always?: true }
  /** BS26 ประกายแห่งซูเปอร์โนวา: ตอนอัญเชิญการ์ดที่ตรง filter อัลติเมทของเราถือว่าเป็นสปิริตด้วย (นับในเงื่อนไขอัญเชิญ) */
  | { kind: 'ultimatesAsSpiritsForSummon'; source: number; levels: number[]; filter: CardFilter; ownMainStepOnly?: true }
  /** [เอฟเฟกต์ทำลายคอสต์] (ทำลายคอสต์ไม่เกิน N) ของสปิริต/อัลติเมทของเราที่ตรงตัวกรอง ทำลายได้เพิ่ม +amount คอสต์ */
  | { kind: 'destroyCostBoost'; source: number; levels: number[]; if?: Condition; filter: CardFilter; amount: number }
  /** สปิริตของเราที่ตรงตัวกรองทั้งหมดถือว่าเป็น Lv สูงสุด (ownAttackStepOnly = แอทแท็คสเต็ปของเรา) */
  | { kind: 'maxLevelAllies'; source: number; levels: number[]; filter: CardFilter; ownAttackStepOnly?: true; /** BSC04 เวนดี้-เคท: ระหว่างที่เงื่อนไขเป็นจริง */ if?: Condition }
  /** การ์ดในแทรชของผู้เล่นทุกคนไม่รับผลเอฟเฟกต์อื่นและใช้เอฟเฟกต์ของการ์ดนั้นไม่ได้ (เมียวโอสยบมาร) */
  | { kind: 'trashLock'; source: number; levels: number[]; /** BS35 ซิลฟีดฮัสกี้: เฉพาะการ์ดในแทรชของคู่แข่งที่ตรงตัวกรอง */ opponentOnly?: true; filter?: CardFilter }
  /** BS35 ยูรอส-ฟัลคอน: สปิริตของคู่แข่งที่ตรงตัวกรองป้องกันไม่ได้ */
  | { kind: 'opponentNoBlock'; source: number; levels: number[]; if?: Condition; filter: CardFilter }
  /** BSC03 เบรดร้า: เจ็มอัลติเมททั้งหมดของเรา ถือว่าเป็นเจ็มสีเหล่านี้ด้วย */
  | {
      kind: 'ultimateSymbolsAlso';
      source: number;
      levels: number[];
      if?: Condition;
      colors: Color[];
      /** SD28 โคงาเนะฮิเมะ: เฉพาะอัลติเมทของเราที่ตรงตัวกรอง */ filter?: CardFilter;
      /** BS23 เบรฟ [ดาบกระบี่]: [รวมร่าง] มีผลขณะเบรฟนี้รวมร่างอยู่ */
      granted?: true;
    }
  /** BSC03 ดอน ดิเอกอด: ผู้เล่นทุกคนเพิ่มคอร์จากวอยด์ด้วยเอฟเฟกต์ของสปิริตไม่ได้ */
  | { kind: 'noVoidGainBySpirits'; source: number; levels: number[] }
  /** BSC03 กิ-กาชา: คอสต์ Lv1 ของการ์ดของเราที่ตรงตัวกรองเป็น 0 (ไม่ถูกเปลี่ยนด้วยเอฟเฟกต์อื่น) */
  | { kind: 'lv1CostZero'; source: number; levels: number[]; filter: CardFilter }
  /** คู่แข่งนำการ์ดในแทรชกลับขึ้นมือไม่ได้ */
  | { kind: 'opponentNoTrashReturn'; source: number; levels: number[] }
  /** แอทแท็คสเต็ปของผู้เล่นทุกคน: สปิริต/อัลติเมทที่มีคอร์ 1 เม็ดโจมตี/ป้องกันไม่ได้ */
  | { kind: 'oneCoreNoBattle'; source: number; levels: number[] }
  /** แอทแท็คสเต็ปของคู่แข่ง: คู่แข่งโจมตีได้ต่อเมื่อส่งคอร์ cores เม็ดบนตัวที่สั่งโจมตีลงแทรช */
  | { kind: 'attackTax'; source: number; levels: number[]; cores: number }
  /** แอทแท็คสเต็ปของเรา: คู่แข่งจะใช้งานการ์ดเมจิค/สั่งใช้เบิร์สได้ต่อเมื่อจ่ายคอสต์เพิ่ม amount (จินเบร์) */
  | { kind: 'magicBurstTax'; source: number; levels: number[]; if?: Condition; amount: number }
  // ---------------- BS10
  /** แอทแท็คสเต็ปของผู้เล่นทุกคน: เบิร์สของเราถูกทิ้งไม่ได้ */
  | { kind: 'burstProtect'; source: number; levels: number[]; /** P16 ราชันบุปผา ทันโปโปะ: ทุกสเต็ป (ไม่ใช่เฉพาะแอทแท็คสเต็ป) */ always?: true }
  /** BS30 แอสเคลปิโอซ (REVIVAL): การ์ดนี้ที่เซ็ทเป็นเบิร์สอยู่ ไม่ถูกคู่แข่งทิ้ง (เมื่อเงื่อนไขจริง) */
  | { kind: 'burstSelfProtect'; source: number; levels: number[]; if?: Condition }
  /** BS30 กันเนอร์-ฮัสกี้: ผู้เล่นทุกคนใช้เอฟเฟกต์ Main/Flash ด้วยเอฟเฟกต์เบิร์สของเมจิคไม่ได้ (step payToUseFlash) */
  | { kind: 'noBurstMagicMainFlash'; source: number; levels: number[] }
  /** BS30 กังหันปีกรวมพลัง: ตอนใช้ Quick คอร์บนการ์ดนี้ถือว่าเป็นคอร์ในรีเสิร์ฟ (quickExtraCores) */
  | { kind: 'quickCoresAsReserve'; source: number; levels: number[] }
  /**
   * BS30 คราวน์-เครน: แอทแท็คสเต็ปของผู้เล่นทุกคน เมื่อเราจะอัญเชิญการ์ดสปิริตที่มีเอฟเฟกต์ชื่อ "Quick" (action summon)
   * = เสื่อมสภาพสปิริตของคู่แข่ง 1 ตัว (ผู้เล่นเลือกตอนอัญเชิญ: action summon.quickExhaust) แล้วการ์ดที่อัญเชิญคอสต์ -คอสต์ของตัวนั้น ก่อนจ่าย (quickSummonExhaust ใน rules.ts)
   */
  | { kind: 'quickSummonExhaust'; source: number; levels: number[] }
  /** BS30 ซิเบลซ่าหอกแรก: แอทแท็คสเต็ปของผู้เล่นทุกคน การโจมตีของสปิริต/อัลติเมทที่มีเจ็มตั้งแต่ minSymbols เม็ด ไม่ทำให้ไลฟ์ลด (attackLifeDamage) */
  | { kind: 'symbolsNoLife'; source: number; levels: number[]; minSymbols: number; /** BS30 เทือกเขาไม้บรรทัด: เฉพาะการโจมตีของคู่แข่ง (ไลฟ์ของเรา) */ ownOnly?: true }
  /**
   * BS30 พิทาย่า: "การ์ดนี้เมื่อเราจะอัญเชิญ สามารถทำลายสปิริตของเราที่ตรงตัวกรองกี่ตัวก็ได้ไม่เกิน max · ต่อ 1 ตัว คอสต์ -per"
   * = action summon.destroyForReduction (หน้าเว็บ: เลือกบนกระดานก่อนเปิดแผง)
   */
  | { kind: 'summonDestroyReduce'; source: number; levels: number[]; filter: CardFilter; max: number; per: number }
  /** BS30 เอแคลร์-ชิฟฟอน: แอทแท็คสเต็ปของผู้เล่นทุกคน Accel / การ์ดเมจิคในมือของเรา ใช้ได้โดยไม่จ่ายคอสต์ (handFreeCostSource) */
  | { kind: 'handMagicAccelFree'; source: number; levels: number[] }
  /** แอทแท็คสเต็ปของผู้เล่นทุกคน: สปิริตทั้งหมดของคู่แข่งที่ต่อสู้อยู่ BP+amount (ลบ = ลด) */
  | { kind: 'oppBattleBp'; source: number; levels: number[]; amount: number }
  /** สิงโตควันม่วง: เมื่ออัญเชิญการ์ดนี้ (จากมือ) ทิ้งใบบนสุดเด็คเราได้ไม่เกิน max ใบ ใบละ คอสต์ -1 */
  | { kind: 'millCostReduce'; source: number; max: number; /** BS28 มุลซิเอลา: เฉพาะตอนอัญเชิญการ์ดนี้จากนอกมือ */ outsideOnly?: true }
  /** BS27 ห้าปราชญ์จักรพรรดิมังกร: การ์ดนี้ในมือ อัญเชิญเป็นคอสต์ cost ได้ (ผู้เล่นเลือก: action summon `asCost`) */
  | { kind: 'summonAsCost'; source: number; levels: number[]; cost: number }
  /** ผู้เล่นทุกคน: อัญเชิญการ์ดสปิริต/เบรฟที่ไม่ใช่สีม่วงโดยเอฟเฟกต์ ต้องจ่ายคอสต์เพิ่ม cost */
  | { kind: 'effectSummonTax'; source: number; levels: number[]; cost: number }
  /** โฮเนะสุมิ: เอฟเฟกต์ "จบแอทแท็คสเต็ป" ของเมจิคคู่แข่ง → ส่งโซลคอร์บนการ์ดนี้ลงแทรช = ไร้ผล ถ้าคู่แข่งไม่จ่ายเพิ่ม cost */
  | { kind: 'counterEndAttackStep'; source: number; levels: number[]; cost: number }
  /** อิกคาคุ Lv3: เบิร์สที่ถูกทิ้งโดยเอฟเฟกต์ของสปิริตนี้ → สั่งใช้เอฟเฟกต์เบิร์สนั้นได้ (ห้ามอัญเชิญ/วาง/จ่ายแฟลช) */
  | { kind: 'useDiscardedBurst'; source: number; levels: number[] }
  // ---------------- BS11
  /**
   * คอสต์ในมือของการ์ดที่ตรงตัวกรอง +delta ต่อสปิริตของเราที่ตรง per 1 ตัว
   * self = การ์ดนี้ในมือ (ไม่ดูเลเวล) · ไม่ใส่ = การ์ดบนสนามให้ผลกับการ์ดในมือ
   */
  | { kind: 'handCostPer'; source: number; levels: number[]; filter: CardFilter; per: CardFilter; delta: number; self?: true; /** BS28 อินทรา: นับการ์ดนอกมือของเราที่ตรง per (ไม่ใช่สปิริตบนสนาม) */ perOutside?: true }
  /** แอทแท็คสเต็ปของผู้เล่นทุกคน: สีและเจ็มของสปิริต/อัลติเมท/เน็กซัสทั้งหมดกลายเป็นสีนี้ (ยาเท็นโดว) */
  | { kind: 'allColorAttackStep'; source: number; levels: number[]; color: Color }
  /** สปิริตนี้จะไม่ถูกทำลาย (ทุกกรณี) ถ้าเงื่อนไขเป็นจริง */
  | { kind: 'indestructible'; source: number; levels: number[]; if?: Condition }
  /** เราเป็นผู้เลือกระบุสปิริตของคู่แข่งใน Showdown ของเรา (โกวจิน) */
  | { kind: 'showdownWeChoose'; source: number; levels: number[] }
  /** แอทแท็คสเต็ปของผู้เล่นทุกคน: สปิริตคู่แข่งที่จะกลับขึ้นมือโดยเอฟเฟกต์ของเรา → ส่งโซลคอร์ลงแทรช เพื่อไปไว้บนสุด/ใต้สุดเด็คแทน (กู๊ดลัคฮิล) */
  | { kind: 'bounceRedirect'; source: number; levels: number[] }
  /** [เอฟเฟกต์ทำลาย BP] ของการ์ดเราที่ชื่อมีคำเหล่านี้ ขอบเขต +amount (pierceShield = Ultra Shield ป้องกันไม่ได้) */
  | { kind: 'bpDestroyBoost'; source: number; levels: number[]; /** BS23 โอเวอร์เลย์: amount × จำนวนสปิริตของเราที่ตรงตัวกรอง */ perAllies?: CardFilter; /** ไม่ระบุ = ทุกการ์ดของเรา */ nameIncludes?: string[]; amount: number; pierceShield?: true; ownAttackStepOnly?: true; /** BS12 */ if?: Condition; /** BS12: เฉพาะเอฟเฟกต์ของการ์ดเราประเภทเหล่านี้ (Charge "ไม่ใช่ของอัลติเมท" / "ของสปิริต/เบรฟ/เมจิค") */ fromTypes?: CardType[]; /** P16 ฤดูใบไม้ร่วง: เฉพาะการ์ดบนสนามของเราที่ตรงตัวกรอง */ from?: CardFilter; /** BS12: Brave ให้ผู้รวมร่าง */ granted?: true }
  /** สปิริตของเราที่ตรงตัวกรองทั้งหมดมี Lv / BP / เจ็ม เหมือนการ์ดนี้ (ฮะจิริว) */
  | { kind: 'copyStatsAllies'; source: number; levels: number[]; if?: Condition; filter: CardFilter }
  // ---------------- BS12
  /** สปิริตของเราที่ตรงตัวกรองทั้งหมด จะไม่กลับขึ้นมือ/เข้ากองจากบนฟิลด์โดยเอฟเฟกต์ของคู่แข่ง */
  /** BS28 ลีฟวิ่ง การ์กอยล์: สปิริตทั้งหมดของคู่แข่งที่มีการ์ดอยู่ใต้ จะรวมร่างไม่ได้ */
  | { kind: 'braveBanUnder'; source: number; levels: number[] }
  /** BS28 เอลชา: แอทแท็คสเต็ปของคู่แข่ง การ์ดของคู่แข่งที่ตรงตัวกรอง (เช่น การ์ดอยู่ใต้ตั้งแต่ 2 ใบ) สูญเสียเอฟเฟกต์ทั้งหมด */
  | { kind: 'negateUnderOppAttackStep'; source: number; levels: number[]; filter: CardFilter }
  | { kind: 'bounceImmuneAllies'; source: number; levels: number[]; filter: CardFilter; /** BS25 อาร์คทูรัส: [รวมร่าง] ผู้รวมร่างได้รับ (filter ไม่ใช้) */ granted?: true; /** BS28 ลีฟวิ่ง การ์กอยล์ */ if?: Condition; /** BS27 มุกุริ: เฉพาะเอฟเฟกต์ของการ์ดประเภทนี้ของคู่แข่ง */ fromTypes?: CardType[] }
  /** คาเมะมิสึ: เมนสเต็ปของเรา เมื่ออัญเชิญการ์ดชื่อเหล่านี้ เสื่อมสภาพเน็กซัสของเรากี่ใบก็ได้ ใบละ = จ่ายแล้ว 1 คอสต์ */
  | { kind: 'nexusExhaustPay'; source: number; levels: number[]; names: string[] }
  /** SD27 เอริดานัส: เมนสเต็ปของเรา อัญเชิญการ์ดที่ตรงตัวกรอง สามารถเสื่อมสภาพการ์ดนี้ เพื่อถือว่าลดคอสต์ครบทุกช่อง (action summon `exhaustForReduction`) */
  | { kind: 'exhaustFullReduction'; source: number; levels: number[]; /** BS23 มิโก: ทำลายการ์ดนี้แทนการเสื่อมสภาพ */ destroy?: true; filter: CardFilter }
  /** BS28 เนโร-ดรากดิอุส: เมนสเต็ปของเรา อัญเชิญการ์ดที่ตรงตัวกรองจากมือ = เสื่อมสภาพการ์ดนี้ได้ เพื่อถือว่าจ่ายคอสต์แล้วสูงสุด amount (action summon exhaustForPay) */
  | { kind: 'exhaustPaysCost'; source: number; levels: number[]; filter: CardFilter; amount: number; /** BS23 อัฟรีเอล: ไม่ต้องเสื่อมสภาพ · ส่งคอร์รีเสิร์ฟ 1 เม็ดลงแทรชแทน แล้วอัญเชิญไม่จ่ายคอสต์ (เอฟเฟกต์เมื่อถูกอัญเชิญของใบนั้นไม่ทำงาน) */ reserveTrash?: true; /** BS23 อัลบินาคา: ทำลายเบรฟ 1 ใบของการ์ดนี้แทนการเสื่อมสภาพ = จ่ายแล้วเท่าคอสต์ของเบรฟนั้น (amount ไม่ใช้) */ destroyBrave?: true }
  /** BS28 Bombard (砲撃): Bombard ของเราเปิดการ์ด count ใบ (แทนค่าในสคริปต์) */
  | { kind: 'bombardCount'; source: number; levels: number[]; count: number; if?: Condition }
  /** BS28 เลเซอร์-เลออน: "ผู้รวมร่าง BP+" ของสปิริตรวมร่างทั้งหมดของคู่แข่ง ถือว่าเป็น 0 */
  | { kind: 'oppBraveBpZero'; source: number; levels: number[]; if?: Condition }
  /** BS28 ริวแมน เบิร์ส: U Hand — การ์ดสี color ในมือเราที่เข้าเงื่อนไขเบิร์ส สั่งใช้เบิร์สจากมือได้ (เทิร์นละ 1 ครั้ง · ไม่รับผล "สั่งใช้เบิร์สไม่ได้") */
  | { kind: 'uHand'; source: number; levels: number[]; color: Color | /** BS29 อิล-อิมาโจ: ทุกสี */ 'all' }
  /** BS29 ท้ายเรือ: เอฟเฟกต์ของสปิริตที่ถูกทำลายจะไม่ทำงาน (ผู้เล่นทุกคน · trigger ของการ์ดที่ถูกทำลายเอง) */
  | { kind: 'noDestroyedEffects'; source: number; levels: number[]; if?: Condition }
  /** BS28 ดาบเทพเพลิงเจิดจ้า: การ์ดอัลติเมทของเราที่อัญเชิญด้วยเอฟเฟกต์เบิร์ส ไม่สนเงื่อนไขอัญเชิญ */
  | { kind: 'burstSummonIgnoreCondition'; source: number; levels: number[] }
  /** SD27 ไบเออร์: เทิร์นของเรา เอฟเฟกต์ของสปิริตที่ตรงตัวกรองที่เลือกเป้าเป็นสปิริตของคู่แข่ง เลือกอัลติเมทของคู่แข่งได้ด้วย */
  | { kind: 'oppUltimatesTargetable'; source: number; levels: number[]; filter: CardFilter; /** SD28 ดอร์ซาริส: เฉพาะเอฟเฟกต์ของการ์ดนี้เอง / เฉพาะ step เหล่านี้ / เงื่อนไข · ไม่จำกัดเทิร์นเรา (ใช้ if แทน) */ selfOnly?: true; steps?: string[]; if?: Condition; anyTurn?: true; /** BS24 ริวแมน ลุคซ์: ต้นเหตุเป็นอัลติเมทได้ */ sourceUltimates?: true; /** BS29 ฮิกัน: เฉพาะเอฟเฟกต์เบิร์สที่สั่งใช้ด้วย Catalyze ของเรา (ต้นเหตุไม่ต้องอยู่บนสนาม) */ catalyzedOnly?: true; /** BS24: เฉพาะผลฮิตของ U Trigger */ uTriggerOnly?: true }
  /** โดจิ ห้ามงคล: เอฟเฟกต์ [เมื่อสปิริตนี้ถูกอัญเชิญ] ของสปิริตทั้งหมดของผู้เล่นทุกคนไม่ทำงาน */
  | {
      kind: 'noSummonTriggers';
      source: number;
      levels: number[];
      /** BS27 ออสเทีย: สปิริต/เบรฟ "เมื่อถูกอัญเชิญ" + เน็กซัส "เมื่อถูกวาง" */
      all?: true;
      /** BS30 อุบาตะแมน: แค่ [เมื่อสปิริตนี้ถูกอัญเชิญ] ไม่ทำงาน (ไม่ลบล้างเอฟเฟกต์อื่นของการ์ดนั้นแบบโดจิ) */
      triggerOnly?: true;
      /** BS29 ท้ายเรือ: [เมื่อเบรฟนี้ถูกอัญเชิญ] ด้วย */
      braves?: true;
      /** BS30 คอนดรัด: เฉพาะการ์ดคอสต์ไม่เกินนี้ (คอสต์บนการ์ด) */
      maxCost?: number;
      if?: Condition;
    }
  /** BS27 บาร์บารอส: Summon Bolt ของสปิริตเราอัญเชิญการ์ดสปิริตจากแทรชได้ด้วย (เทิร์นละ 1 ครั้ง) */
  | { kind: 'summonBoltFromTrash'; source: number; levels: number[]; if?: Condition; /** นับรวมการ์ดชื่อเดียวกัน (attachScripts ใส่ให้) */ onceByName?: true }
  /** BS27 บาร์บารอส: การ์ดนี้ถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง = อยู่บนสนามต่อแบบเสื่อมสภาพ */
  | {
      kind: 'effectDestroyStay';
      source: number;
      levels: number[];
      /** SD26 ดินแดนศักดิ์สิทธิ์ฯ: การ์ดของเราที่ตรงตัวกรอง (แทนการ์ดนี้) */
      allies?: CardFilter;
      if?: Condition;
      /** BS28 แทงค์ โมบิล เมาส์: เฉพาะเอฟเฟกต์ของการ์ดคู่แข่งประเภทนี้ */
      fromTypes?: CardType[];
      /** การ์ดนี้เอง "สามารถคงอยู่" = ถามเจ้าของ (allies ถามเสมอ ยกเว้น auto) */
      may?: true;
      /** BS28 ช็อคโกดรา: allies ที่ไม่ได้เขียน "สามารถ" = คงอยู่เองไม่ถาม */
      auto?: true;
      /** BS27 No.16 ริชเมาน์เทน: ต้องทิ้งการ์ดในมือ 1 ใบเพื่อคงอยู่ */
      discard?: true;
      /** BS27 ฟรอมาจ: คงอยู่ในสภาพเดิม (ไม่ระบุ = เสื่อมสภาพ) */
      sameState?: true;
      /** BS30 ทวินเฮด-บูลเทอร์เรีย / ชุทรา: ถูกทำลายโดยคู่แข่งทุกทาง (รวมแพ้การเทียบ BP) */
      anyWay?: true;
      /** BS30: ค่าใช้จ่ายเพื่อคงอยู่ ("สามารถ X เพื่อให้คงอยู่") */
      cost?: { label: string; if?: Condition; steps: Step[]; /** BS39 รีน REVIVAL: "สามารถนำ…กลับขึ้นมือ เพื่อคงอยู่" = คงอยู่เฉพาะเมื่อนำการ์ดคู่แข่งกลับได้จริง (ไม่ได้ = ถูกทำลาย) */ gate?: 'bounced' };
      /** BS30 ทราฟ-โอวล์: จ่ายคอสต์ N เพื่อคงอยู่ (ไม่จ่าย = ถูกทำลาย) */
      payCost?: number;
    }
  /** กันดาละ-ไฮดรา: แอทแท็คสเต็ปของเรา Assault ของสปิริตเรานำเน็กซัสในแทรชกลับขึ้นมือแทนการเสื่อมสภาพเน็กซัสได้ */
  | { kind: 'assaultTrashNexus'; source: number; levels: number[] }
  /**
   * คู่แข่งสั่งใช้เบิร์ส/ใช้งานการ์ดเมจิคไม่ได้:
   *  nexusCost = ที่คอสต์เท่ากับคอสต์ของเน็กซัสของเรา (เมียวโอบัวม่วง: แอทแท็คสเต็ปของเรา)
   *  gemColor = นอกจากที่มีสีเดียวกับสีเจ็มบนฟิลด์ของคู่แข่งเอง (อาบิส-อโพคาลิพส์)
   */
  | { kind: 'burstMagicBan'; source: number; levels: number[]; mode: 'nexusCost' | 'gemColor' | /** BS35 ชาร์กา: ทุกใบ */ 'all' | /** BS35 ฟูจิน/ไรจินเมียวโอ: ที่ไม่ใช่สี color */ 'notColor' | /** BS28 วิชูเทน: คอสต์ไม่เกินจำนวนการ์ดนอกมือของเจ้าของความสามารถที่ตรง outsideFilter */ 'outsideCost' | /** BS19 เมซ-ไฮดรา / น่านน้ำที่อสูรทะเลสิงสู่: การ์ดที่มีสีใดสีหนึ่งใน colors */ 'colors'; color?: Color; colors?: Color[]; outsideFilter?: CardFilter; /** ห้ามผู้เล่นทุกคน (รวมเจ้าของความสามารถ) */ bothPlayers?: true; ownAttackStepOnly?: true; granted?: true; /** BS15 ประตูชัย: ห้ามเฉพาะเมจิค (เบิร์สสั่งใช้ได้) */ magicOnly?: true; /** BS35 ไรจินเมียวโอ: ห้ามเฉพาะเบิร์ส */ burstOnly?: true; if?: Condition }
  /** BS27 สตีมสเนค: สปิริตของเราที่ตรงตัวกรองจะไม่เสื่อมสภาพโดยเอฟเฟกต์ของคู่แข่ง */
  | { kind: 'exhaustImmuneAllies'; source: number; levels: number[]; filter: CardFilter; if?: Condition }
  /** BS19 วอล-คูกา: เบรฟที่รวมร่างกับการ์ดนี้จะไม่ถูกทำลาย (destroyOpponentBrave / destroyAllOpponentBraves) */
  | { kind: 'bravesIndestructible'; source: number; levels: number[]; /** BS23 ฟินเวล */ if?: Condition; /** เฉพาะเบรฟที่ตรงตัวกรอง */ braves?: CardFilter }
  // ---------------- BS35 (การ์ดพิมพ์ BS23)
  /** มหาจักรกลราชองครักษ์ ISS: BP ของสปิริตเราที่ตรงตัวกรอง = BP ของการ์ดนี้ */
  | { kind: 'alliesBpAsSelf'; source: number; levels: number[]; filter: CardFilter }
  /** สการ์เล็ต-มูน: การ์ดเบรฟนี้รวมร่างเพิ่มกับผู้รวมร่างของเราที่มีเบรฟชื่อนี้ได้อีก 1 ใบ ไม่สนเงื่อนไขรวมร่าง/จำนวนเบรฟ */
  | { kind: 'extraBraveWith'; source: number; levels: number[]; name: string }
  /** BS23 ฟินเวล: สปิริตของเราที่ตรงตัวกรอง ได้รับเอฟเฟกต์ "[รวมร่าง] เมื่อสปิริตนี้โจมตี" ของเบรฟทุกใบที่รวมร่างกับการ์ดนี้ (Q4519) */
  | { kind: 'lendBraveAttack'; source: number; levels: number[]; if?: Condition; filter: CardFilter }
  /** BS22 เทือกเขาดาบศักดิ์สิทธิ์: สปิริตของเราที่ตรงตัวกรอง ตกเป็นเป้าของเอฟเฟกต์การ์ดประเภท fromTypes ของคู่แข่ง = ทิ้งการ์ดในมือ 1 ใบเพื่อไม่รับผลเอฟเฟกต์นั้นได้ (ตัวละ 1 ใบ Q22523) */
  | { kind: 'discardShield'; source: number; levels: number[]; if?: Condition; filter: CardFilter; fromTypes: CardType[] }
  /** มหาวิหารเซนต์มิคาฟาร์: สปิริตทั้งหมดของผู้เล่นทุกคนไม่เสื่อมสภาพโดยเอฟเฟกต์ */
  | { kind: 'noEffectExhaustAll'; source: number; levels: number[] }

  /** BS19 เมจิคที่วางบนฟิลด์ (step placeThisMagic): อยู่จนกว่า… allyDestroyedByOppEffect = สปิริตของเราถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง · lifeLostByOppAttack = ไลฟ์เราลดด้วยการโจมตีของสปิริตคู่แข่ง */
  | { kind: 'fieldMagic'; source: number; levels: number[]; until: 'allyDestroyedByOppEffect' | 'lifeLostByOppAttack' }
  /** BS19 เฟลมฟิลด์ (ขณะเป็นเมจิคบนฟิลด์): สปิริตทั้งหมดของผู้เล่นทุกคน ไม่เสื่อมสภาพโดยเอฟเฟกต์ / ไม่กลับจากฟิลด์ขึ้นมือ-เด็คโดยเอฟเฟกต์ (ของใครก็ตาม) */
  | { kind: 'fieldLock'; source: number; levels: number[]; /** BS22 คริสตัลฟิลด์: มือเจ้าของไม่รับผลเอฟเฟกต์ของคู่แข่ง / คอร์บนสปิริตของเจ้าของไม่กลายเป็น 0 เม็ดโดยคู่แข่ง */ handImmune?: true; coreFloor?: true; noExhaust?: true; noBounce?: true; /** BS19 เดดเอนด์ฟิลด์: ผู้เล่นทุกคนเพิ่มคอร์จากวอยด์นอกคอร์สเต็ปไม่ได้ (รวมวางที่ไลฟ์ Q25123) */ noVoidGain?: true; /** BS19 เอเมอรัลด์ฟิลด์: ผู้เล่นทุกคนเพิ่มการ์ดในมือนอกดรอว์สเต็ปไม่ได้ (จั่วด้วยเอฟเฟกต์ / ขึ้นมือจากเด็ค-แทรช-สนาม) */ noHandGain?: true; /** BS19 เอเมอรัลด์ฟิลด์: ผู้เล่นทำให้คอร์บนสปิริตเหลือ 0 เองไม่ได้ (ย้ายคอร์ / จ่ายคอสต์) · เอฟเฟกต์ยังทำได้ */ noSelfDeplete?: true; /** BS19 ดีไวน์ฟิลด์: ผู้เล่นทุกคนฟื้นสภาพสปิริตด้วยเอฟเฟกต์ไม่ได้ */ noEffectRefresh?: true; /** BS19 โอเชียนฟิลด์: ผู้เล่นแต่ละคนใช้การ์ดเมจิคได้เฉพาะสีที่ตรงกับเจ็มบนฟิลด์ของตัวเอง */ magicOwnSymbolColors?: true; /** BS19 โอเชียนฟิลด์: นำการ์ดในแทรชของตัวเองขึ้นมือไม่ได้ */ noTrashToHand?: true }
  /** BS19 นักปราชญ์เพนตัน: แอทแท็คสเต็ปของผู้เล่นทุกคน ตอนเราใช้การ์ดเมจิค เสื่อมสภาพการ์ดนี้ = ถือว่าจ่ายคอสต์จากรีเสิร์ฟแล้วสูงสุด amount (action useMagic exhaustForPay) */
  | { kind: 'magicExhaustPay'; source: number; levels: number[]; amount: number }
  /** BS19 งานเลี้ยงแห่งป่าขนม: คอร์สเต็ปของเรา ไลฟ์ไม่เกิน maxLife = นำคอร์ที่ได้ 1 เม็ดไปวางไลฟ์แทนรีเสิร์ฟได้ (หลายใบ = ครั้งเดียว Q22482) */
  | { kind: 'coreStepToLife'; source: number; levels: number[]; maxLife: number }
  /** BS19 รังของราชาแมลงมาร: แอทแท็คสเต็ป อัญเชิญการ์ดสปิริต/เบรฟในมือเราด้วย Quick ได้โดยไม่จ่ายคอสต์ เทิร์นละ 1 ครั้ง (ใบแรกของเทิร์น) */
  | { kind: 'quickFree'; source: number; levels: number[] }
  /** BS19 ประตูปราสาทงูยักษ์: เมนสเต็ปของคู่แข่ง สปิริตของคู่แข่งที่ถูกวางคอร์เพิ่ม (ไม่ใช่ตอนอัญเชิญ) เสื่อมสภาพ */
  | { kind: 'oppCoreGainExhaust'; source: number; levels: number[] }
  /** BS19 หอเทียนแห่งชีวิต: เมนสเต็ปของคู่แข่ง คู่แข่งจะทิ้งเด็คเราได้ต้องส่งคอร์ในรีเสิร์ฟ cores เม็ดลงแทรช */
  | { kind: 'millTax'; source: number; levels: number[]; cores: number }
  /** BS27 ไวท์ไรเดอร์: เมนสเต็ปของเรา อัญเชิญการ์ดที่ตรงตัวกรอง จ่ายคอสต์ด้วยคอร์ในรีเสิร์ฟของคู่แข่ง (ไม่ใช่โซลคอร์) ได้ */
  | { kind: 'payWithOppReserve'; source: number; levels: number[]; filter: CardFilter }
  /** BS35 ดอส-ไดมอส: เมื่อการ์ดในมือของผู้เล่นคนใดมีตั้งแต่ threshold ใบ ผู้เล่นคนนั้นทิ้งจนเหลือ keep ใบ */
  | { kind: 'handCapDiscard'; source: number; levels: number[]; threshold: number; keep: number }
  /** Charge: [เอฟเฟกต์ทิ้งเด็คคู่แข่ง] ที่ไม่ใช่ของอัลติเมทของเรา จำนวนทิ้ง +amount */
  | { kind: 'millBoost'; source: number; levels: number[]; amount: number; granted?: true; /** BS28 นามาเคล: amount × จำนวนการ์ดนอกมือของเราที่ตรงตัวกรอง */ perOutside?: CardFilter; /** "เอฟเฟกต์นี้ไม่แสดงผลซ้ำซ้อน" (ชื่อเดียวกัน) */ noStack?: true; /** นับเอฟเฟกต์ทิ้งเด็คของอัลติเมทของเราด้วย (Charge ไม่นับ) */ anySource?: true; if?: Condition }
  /** BS28 ลักษมณะ: การ์ดนี้ที่วางอยู่นอกมือของเรา เจ็มถือว่าอยู่บนฟิลด์ด้วย */
  | { kind: 'outsideSymbol'; source: number; levels: number[] }
  /** BS28 สีดา: สปิริตของเราที่ตรงตัวกรอง ป้องกันสปิริตของคู่แข่งที่มีเอฟเฟกต์ "ไม่ถูกป้องกัน" ได้ */
  | { kind: 'blockUnblockable'; source: number; levels: number[]; if?: Condition; allies: CardFilter }
  /** ทรูธ-อีเด็น: การ์ดนี้อัญเชิญไม่ได้ถ้าไม่จ่ายอย่างน้อย min คอสต์ (อัญเชิญไม่จ่ายคอสต์ไม่ได้) */
  | { kind: 'minSummonPay'; source: number; min: number }
  /** BS27 เอคเลอุส: [รวมร่าง] Poison Blade ของผู้รวมร่างวางการ์ดเพิ่ม amount ใบ */
  | { kind: 'poisonBladeBoost'; source: number; levels: number[]; amount: number; granted: true }
  /** BS27 อาริอค: สปิริต/อัลติเมทของคู่แข่งที่มีการ์ดอยู่ใต้ โจมตี/ป้องกันได้ต่อเมื่อส่งคอร์บนตัวมัน 1 เม็ดไปแทรชเจ้าของ */
  | { kind: 'underCoreTax'; source: number; levels: number[]; if?: Condition }
  /** BS27 จูเดคก้า: สปิริตของเราที่ตรงตัวกรองที่กำลังต่อสู้ ถือว่าไม่มีสี (ชีลด์ตามสีกันไม่ได้) */
  | { kind: 'battleColorlessAllies'; source: number; levels: number[]; if?: Condition; filter: CardFilter }
  /** BS27 จูเดคก้า: สปิริตของเราที่ตรงตัวกรอง ถูกทำลายจากการเทียบ BP = อยู่บนสนามต่อแบบเสื่อมสภาพ */
  | { kind: 'bpStayExhausted'; source: number; levels: number[]; if?: Condition; filter: CardFilter; /** BS27 ดอลลี่: เฉพาะเมื่อแพ้อัลติเมทของคู่แข่ง */ vsUltimate?: true }
  /** BS27 โรเมด้า: การ์ดเมจิคในมือเราที่ไม่มี Trigger Counter ได้รับ Trigger Counter ที่ทำ steps */
  | { kind: 'grantTriggerCounterMagic'; source: number; levels: number[]; if?: Condition; steps: Step[] }
  /** BS27 โอริวโต: ไลฟ์ของเราไม่ลดจากการโจมตีของสปิริตคู่แข่ง Lv spiritLevel · ขณะมีอัลติเมทของเรา + อัลติเมทคู่แข่ง Lv ultLevel */
  | { kind: 'levelLifeShield'; source: number; levels: number[]; if?: Condition; spiritLevel: number; ultLevel?: number }
  /** BS27 หอดูดาว: ตอนเราอัญเชิญการ์ดอัลติเมท นับการ์ดนี้เป็นสปิริตสี color คอสต์ cost จำนวน count ตัวในเงื่อนไขอัญเชิญ */
  | { kind: 'summonConditionPseudo'; source: number; levels: number[]; if?: Condition; count: number; color: Color; cost: number }
  /** BS25 โบน-สเกาท์: ตอนเราอัญเชิญการ์ดอัลติเมท สปิริตนี้นับเป็น weight ตัวในเงื่อนไขอัญเชิญ */
  | { kind: 'summonConditionWeight'; source: number; levels: number[]; weight: number }
  /** SD36 บีทเทิลกอน: เมนสเต็ปของเรา ตอนอัญเชิญการ์ดอัลติเมท นับอัลติเมทนี้เป็นสปิริตในเงื่อนไขอัญเชิญได้ */
  | { kind: 'selfAsSpiritForSummon'; source: number; levels: number[] }
  /** SD36 อาณาเขตเทพอสูร: ตอนเราอัญเชิญการ์ดอัลติเมทจากมือ เสื่อมสภาพเน็กซัสนี้ = ไม่สนเงื่อนไขอัญเชิญ */
  | { kind: 'exhaustIgnoreSummonCondition'; source: number; levels: number[] }
  /** SD36 คริเก็ตส์: เทิร์นของเรา [เมื่อสปิริตนี้ถูกอัญเชิญ] ของสปิริตเราที่ตรงตัวกรอง เปลี่ยนเป็น [เมื่อสปิริตนี้โจมตี] */
  | { kind: 'summonTriggersOnAttack'; source: number; levels: number[]; filter: CardFilter }
  /** BS27 แทงก์โมบิล ทีเกอร์: สปิริตของเราที่ตรงตัวกรอง รวมร่างกับเบรฟได้โดยไม่สนเงื่อนไขรวมร่าง */
  | { kind: 'braveIgnoreCondition'; source: number; levels: number[]; filter: CardFilter; /** BS24 เบอร์ซิคาร่า: เฉพาะเบรฟที่ตรงตัวกรองนี้ */ brave?: CardFilter }
  /** BS27 เลโอเบรฟ: เบรฟนี้รวมร่างโดยไม่สนเงื่อนไขรวมร่างไม่ได้ */
  | { kind: 'braveNoIgnore'; source: number }
  /** BS27 แทงก์โมบิล M6: เอฟเฟกต์ [เมื่อสปิริตนี้โจมตีขณะรวมร่าง] ของสปิริตรวมร่างของเราที่ตรงตัวกรอง ทำงานตอนป้องกันด้วย */
  | { kind: 'bravedAttackOnBlock'; source: number; levels: number[]; if?: Condition; filter: CardFilter }
  /** โอคุริดาระ: [รวมร่าง] เบรฟนี้ถือว่ามีคอสต์ cost */
  /**
   * BS24 มาร์สบริงเกอร์ [รวมร่าง]: เมื่ออัลติเมทนี้โจมตี การ์ดที่ฮิตจาก U Trigger คอสต์ไม่เกิน maxCost ทั้งหมด =
   * เลือกทำ steps แทนผลฮิตได้ (เทิร์นละ 1 ครั้ง)
   */
  | { kind: 'uTriggerHitReplace'; source: number; levels: number[]; granted: true; maxCost: number; label: string; steps: Step[]; /** นับรวมการ์ดชื่อเดียวกัน (attachScripts ใส่ให้) */ onceByName?: true }
  | { kind: 'braveCostAs'; source: number; levels: number[]; cost: number; granted: true; /** SD28 ไกอาโนะโฮโกะ: ไม่มีผลเมื่อผู้รวมร่างมีข้อความนี้ (XU Trigger) */ unlessHostText?: string }
  /** แคพิทัลแคพิทัล: แอทแท็คสเต็ปของคู่แข่ง สปิริต/อัลติเมทที่ไม่มีโซลคอร์จะโจมตีได้ต่อเมื่อส่งคอร์ในรีเสิร์ฟ cores เม็ดลงแทรช (+soulBonus ถ้าการ์ดนี้มีโซลคอร์) */
  | { kind: 'attackReserveTax'; source: number; levels: number[]; cores: number; soulBonus: number; /** BS26 ทะเลสายฟ้า: เฉพาะการ์ดคู่แข่งที่ตรงตัวกรอง (มีโซลคอร์ก็ต้องจ่าย) */ filter?: CardFilter }
  // ---------------- BS13
  /** อิจิบันสเปียร์: การ์ดในมือเราที่ตรงตัวกรองทั้งหมดถือว่ามีคอสต์ cost */
  | {
      kind: 'handCostSet';
      source: number;
      levels: number[];
      filter: CardFilter;
      /** BS27 เดธคิงสเนค: การ์ดนี้เอง (ทำงานขณะอยู่ในมือ) */
      self?: true;
      /** life = เท่ากับจำนวนไลฟ์ของเรา (เทนคาฟุบุ) */
      cost: number | 'life';
      /** BS25 ฟัลชิออน: "ในมือ/เด็ค" = การ์ดในเด็คเราก็ถือว่ามีคอสต์นี้ด้วย */
      deck?: true;
      /** BS27 ฮาร์คิรี: "การ์ดสปิริตนี้ในเด็คเรา ถือว่ามีคอสต์ N" (ใช้กับ self · ในมือไม่มีผล) */
      deckOnly?: true;
      if?: Condition;
    }
  /** สถานที่ศักดิ์สิทธิ์ต้องห้าม: ต่อ 1 เทิร์น เด็คเราถูกทิ้งโดยเอฟเฟกต์ของคู่แข่งได้มากสุด max ใบ */
  | { kind: 'millCap'; source: number; levels: number[]; max: number }
  /** BS29 คิกนา-สวอน Mk-II: ขณะการ์ดนี้อยู่นอกมือ เด็คของผู้เล่นทุกคนถูกทิ้งโดย [เอฟเฟกต์ทิ้งเด็ค] (ของใครก็ได้) ไม่เกิน max ใบต่อเทิร์น */
  | { kind: 'millCapAll'; source: number; max: number }
  /** BS25 ยอร์มุนกันด์: อัลติเมทของผู้เล่นทุกคน BP ที่ Lv ในรายการ ultLevels เป็น amount (แทน BP บนการ์ด · BP+ อื่นยังบวกเพิ่ม) */
  | { kind: 'ultimateBpSet'; source: number; levels: number[]; amount: number; ultLevels: number[] }
  /** มิดไนท์-ซัน: [รวมร่าง] Rush ของผู้รวมร่างไม่สนเงื่อนไข */
  | { kind: 'rushIgnore'; source: number; levels: number[]; granted: true }
  // ---------------- BS14
  /** "สปิริต/อัลติเมทของเราที่ตรงตัวกรอง ถือว่ามีเลเวลสูงขึ้น amount เลเวล" (ไม่เกินเลเวลสูงสุดของการ์ด) */
  | { kind: 'levelPlus'; source: number; levels: number[]; filter: CardFilter; amount: number; if?: Condition }
  /** คิงรู: "เมื่อสปิริต BP ไม่เกิน maxBp ถูกทำลาย ผู้เล่นทุกคนสั่งใช้เบิร์ส 'หลังจากสปิริตของเราถูกทำลายโดยคู่แข่ง' ไม่ได้" */
  | { kind: 'destroyBurstBan'; source: number; levels: number[]; maxBp: number }
  /** เอคลิปส์ ดราก้อน: แอทแท็คสเต็ปของผู้เล่นทุกคน การโจมตีของสปิริตคอสต์ไม่เกิน maxCost ไลฟ์ของผู้เล่นทุกคนไม่ลดลง */
  | { kind: 'lifeImmuneLowCost'; source: number; levels: number[]; /** PX13 เนปจูน-ไคชิน: เฉพาะผู้โจมตีที่มีเอฟเฟกต์ "ไม่ถูกป้องกัน" (ของตัวเอง / ที่เบรฟหรือการ์ดอื่นให้ / ที่กำลังมีผล Q18478–18480) */ unblockableOnly?: true; /** BS23 ชาร์ล: เฉพาะไลฟ์ของเจ้าของการ์ดนี้ */ ownOnly?: true; if?: Condition; maxCost?: number; /** BS19 ถ้ำน้ำแข็งของสมิง: ผู้โจมตี BP ไม่เกินค่านี้ */ maxBp?: number; /** BS24 โมโมเอล: สปิริตที่ตรงตัวกรอง (เช่น มี Rush) */ filter?: CardFilter }
  /**
   * คิงฟอร์เทรส: สปิริตของเราที่ตรงตัวกรอง เมื่อจะสูญสลายโดยเอฟเฟกต์ที่ไม่ใช่ของอัลติเมทของคู่แข่ง
   * นำคอร์จากรีเสิร์ฟมาวางให้ถึง Lv1 แล้วอยู่ต่อในรูปแบบฟื้นสภาพ (ทำเองเมื่อรีเสิร์ฟพอ)
   */
  | {
      kind: 'depletionSave';
      source: number;
      levels: number[];
      filter: CardFilter;
      /** BSC01 ทัวร์มาลีนดรากูน: การ์ดนี้เอง เมื่อจะสูญสลายโดยคู่แข่ง (ทุกเอฟเฟกต์) นำคอร์จากวอยด์ 1 เม็ดมาวาง อยู่ต่อแบบเสื่อมสภาพ · เลเวล = ก่อนถูกถอดคอร์ */
      selfVoid?: true;
      /** BS26 เนินโซลูจ: "สามารถ" นำคอร์ไลฟ์เรา 1 เม็ดมาวาง อยู่ต่อแบบฟื้นสภาพ (ถามเจ้าของ: ระหว่างถาม การ์ดยังไม่สูญสลาย) */
      lifeCore?: true;
      /** P14 เบทเรเยอร์-เดมอน: การ์ดนี้เอง เมื่อจะสูญสลายโดยคู่แข่ง "สามารถ" ทิ้งการ์ดในมือ 1 ใบ นำคอร์จากวอยด์ 1 เม็ดมาวาง อยู่ต่อแบบเสื่อมสภาพ (ถามเจ้าของ) · เลเวล = ก่อนถูกถอดคอร์ */
      selfDiscardVoid?: true;
    }
  // ---------------- BS13 หกเทพพิสุทธิ์
  /** เจียส: คอร์ที่ได้รับในคอร์สเต็ปของเรา +amount */
  | { kind: 'coreStepBonus'; source: number; levels: number[]; amount: number; if?: Condition; /** "ไม่แสดงผลซ้ำซ้อน": การ์ดชื่อเดียวกันนับครั้งเดียว */ noStack?: true }
  /** BS17 อาซาเอล: ตอนตัดสินผลการต่อสู้ ถ้าผู้โจมตีของคู่แข่งมี BP ไม่เกิน maxBp ไลฟ์ของเราไม่ลด */
  /** BS17 ออริฮาลคอน โกเล็ม: การ์ดของเราที่ตรงตัวกรองถือว่ามีคีย์เวิร์ด/ข้อความนี้ (ตัวกรอง textIncludes เห็นด้วย) */
  | { kind: 'grantText'; source: number; levels: number[]; if?: Condition; filter: CardFilter; text: string; /** ตัวที่ให้เองไม่ได้รับ (ข้อความเขียนว่า "ตัวอื่น") */ excludeSelf?: true }
  /** BS17 ธงโจรสลัดมังกรสามหัว: สปิริตที่มี Summon Bolt ของเราที่ถูกทำลายจากการเทียบ BP ยังใช้ Summon Bolt ได้ */
  | { kind: 'summonBoltOnBattleLoss'; source: number; levels: number[]; if?: Condition }
  | { kind: 'lowBpLifeShield'; source: number; levels: number[]; if?: Condition; maxBp: number }
  /** BS17 ออร์แกนปีกทองคำ: การ์ดในเด็คเราถูกวางที่แทรชโดย U Trigger ของคู่แข่ง สามารถทิ้งการ์ดใต้การ์ดนี้ 1 ใบ เพื่อให้การ์ดนั้นคอสต์ +amount */
  | { kind: 'uTriggerUnderBoost'; source: number; levels: number[]; if?: Condition; amount: number }
  /** เอล-ราฟิล: ไลฟ์ของเราเป็น 0 แล้วยังไม่แพ้ (เงื่อนไขหายไปตอนไลฟ์ 0 = แพ้ทันทีที่จบ action) */
  | { kind: 'noLoseAtZeroLife'; source: number; levels: number[]; if?: Condition }
  /** เอล-ราฟิล: สปิริต/อัลติเมทของคู่แข่งทั้งหมดกลายเป็น BP0 */
  | { kind: 'opponentBpZero'; source: number; levels: number[]; if?: Condition }
  /** ดรากุ-แม็กนา: เจ็มของการ์ดของเราที่ตรงตัวกรองทั้งหมดกลายเป็นเจ็มสี color จำนวน count เม็ด (แทนเจ็มทั้งหมดรวมเบรฟ) */
  | { kind: 'symbolOverrideAllies'; source: number; levels: number[]; if?: Condition; /** เฉพาะการ์ดนี้ (P16 มิโนคาโมชิกะ) */ self?: true; filter: CardFilter; color: Color; count: number; /** BS30 ลูลุยเอะ-โกเล็ม: สีเดียวกับเจ็มที่การ์ดนั้นมี (ไม่ใช้ color) */ sameColor?: true; /** BS35 ก็อด-เซคส์ -รูปแบบจุดจบ-: กลายเป็นเจ็มหลายสี สีละ 1 เม็ด (ไม่ใช้ color/count) */ colors?: Color[] }
  /** ชโตรม-ไฮด์: ผู้เล่นทุกคน เพิ่มการ์ดในมือจากเด็ค / เพิ่มคอร์จากวอยด์ ด้วยเอฟเฟกต์ที่ไม่ใช่สี color ไม่ได้ */
  | { kind: 'gainLockExceptColor'; source: number; levels: number[]; color: Color }
  // ---------------- BS14 ม่วง
  /** เธิร์ดอายส์ สเนก: คอร์ที่คู่แข่งจะนำจากวอยด์มาเพิ่มโดยเอฟเฟกต์ ถูกนำมาวางบนสปิริตนี้แทน */
  | { kind: 'stealOpponentVoid'; source: number; levels: number[] }
  /** ควีน เมดูค: สปิริตของเราที่ตรงตัวกรองทำให้ไลฟ์คู่แข่งลดลง (โจมตี) = คอร์ไลฟ์ไปวอยด์แทนรีเสิร์ฟ/แทรช */
  | { kind: 'lifeToVoidOnHit'; source: number; levels: number[]; filter: CardFilter }
  /** BS35 No.7 เกาะกู๊ดลัค: เมื่อไลฟ์คู่แข่งลดลง (โจมตี/เอฟเฟกต์ ทุกทาง) คอร์ไลฟ์ของคู่แข่งไปวอยด์แทนรีเสิร์ฟ */
  | { kind: 'oppLifeToVoid'; source: number; levels: number[]; if?: Condition; /** P16 อุโรโวเรียส-สการ์เล็ต: เฉพาะไลฟ์ที่ลดเพราะการ์ดของเราที่ตรงตัวกรอง (โจมตี/เอฟเฟกต์) */ by?: CardFilter }
  /** BS35 เทือกเขาซากมังกร: เมนสเต็ปของเรา จ่ายคอสต์อัญเชิญการ์ดสปิริตเผ่า family ด้วย (โซลคอร์) 1 เม็ด = นับเป็นคอสต์ 2 */
  | { kind: 'soulPaysTwo'; source: number; levels: number[]; family: string }
  /** BS35 ดีเอส-เรย์ส: แอทแท็คสเต็ปของเรา ขณะสปิริตรวมร่างของเราโจมตีอยู่ คู่แข่งใช้การ์ดเมจิคต้องนำคอร์ count เม็ดของสปิริตตัวเองไปวอยด์ (ไม่พอ = ใช้ไม่ได้) */
  | { kind: 'oppMagicCoreTax'; source: number; levels: number[]; count: number }
  /** BS35 กลอเรียส-ชีพ: เมื่อไลฟ์ของเราจะลดลงโดยคู่แข่ง (การโจมตี / เอฟเฟกต์ส่งคอร์ไลฟ์) สามารถทิ้งเด็คเรา count ใบ เพื่อไม่ให้ไลฟ์ลด (ถามเจ้าของไลฟ์ · เด็คไม่พอ = ใช้ไม่ได้) */
  | { kind: 'lifeLossMillGuard'; source: number; levels: number[]; if?: Condition; count: number }
  /** BS28 เรซซิ่งเพนตัน ฯลฯ: เมื่อไลฟ์ของเราจะลดลงโดยเอฟเฟกต์ของคู่แข่ง สามารถทิ้งการ์ดนี้ที่วางอยู่นอกมือ เพื่อไลฟ์ไม่ลด (ไม่ใช่การโจมตีเข้าไลฟ์) */
  | { kind: 'lifeLossOutsideGuard'; source: number; levels: number[] }
  /** BS29 รีแอคทีฟแบริเออร์: "เมื่อไลฟ์ของเราจะลดลงโดยเอฟเฟกต์ของคู่แข่ง สามารถทิ้งการ์ดนี้ในมือ เพื่อให้ไลฟ์ลดลงเพียง 1 · หลังจากนั้นจ่ายคอสต์ใช้ [Flash] ได้" */
  | { kind: 'lifeLossHandGuard'; source: number }
  /** BS29 การ์ด-อูล: ป้องกันได้โดยไม่เสื่อมสภาพ (allies = การ์ดของเราที่ตรงตัวกรอง · ไม่ระบุ = การ์ดนี้) */
  /** BS30 คิงอ็อกซ์ที่ 5: สปิริตของเราที่ตรงตัวกรอง โจมตีครั้งแรกของเทิร์น (ครั้งแรกของผู้เล่น) ไม่เสื่อมสภาพ */
  /** BS30 No.41: ระหว่างเงื่อนไข Plunder ของเราเลือกการ์ดสปิริตของคู่แข่งได้ด้วย (ใช้ Accel ได้ทันทีโดยไม่จ่ายคอสต์ · การ์ดอยู่ในแทรช) */
  | { kind: 'plunderSpirits'; source: number; levels: number[]; if?: Condition }
  /** BS30 ชุทรา: ผู้เล่นทุกคน อัญเชิญการ์ดอัลติเมทด้วยเอฟเฟกต์ ต้องนำอัลติเมทคอสต์ไม่เกิน maxCost ของตัวเอง 1 ตัวกลับใต้สุดเด็ค */
  | { kind: 'effectUltSummonTax'; source: number; levels: number[]; maxCost: number }
  /** BS30 ใบเรือ: สปิริต/อัลติเมทที่ตรงตัวกรองของผู้เล่นทุกคนโจมตีไม่ได้ */
  | { kind: 'attackBanAll'; source: number; levels: number[]; if?: Condition; filter: CardFilter }
  /** BS30 ใบเรือ: คู่แข่งอัญเชิญการ์ดที่ตรงตัวกรองจากในมือ/นอกมือได้เทิร์นละ max ใบ */
  | { kind: 'oppSummonLimit'; source: number; levels: number[]; if?: Condition; filter: CardFilter; max: number }
  /** BS30 เข็มทิศ: การ์ดของเราที่ตรงตัวกรองถือว่าอยู่ที่ Lv นี้ */
  | { kind: 'levelSetAllies'; source: number; levels: number[]; filter: CardFilter; level: number }
  /** BS30 คอนดรัด: เมื่อถูกเลือกเป็นเป้าของเอฟเฟกต์ของคู่แข่ง สามารถเสื่อมสภาพการ์ดนี้ เพื่อไม่รับผลเอฟเฟกต์นั้น */
  | { kind: 'exhaustToEvade'; source: number; levels: number[] }
  | { kind: 'firstAttackNoExhaust'; source: number; levels: number[]; if?: Condition; filter: CardFilter }
  /** BS30 คิงอ็อกซ์ที่ 5: สปิริตของเราที่ตรงตัวกรอง จะไม่ถูกป้องกันโดยการ์ดประเภทนี้ของคู่แข่ง */
  | { kind: 'unblockableBy'; source: number; levels: number[]; if?: Condition; filter: CardFilter; by: 'ultimate' | 'spirit' }
  /** BS30 ไบรออน: สปิริตนี้ได้รับสีทั้งหมดของการ์ดนอกมือของเราที่ตรงตัวกรอง */
  | { kind: 'colorsFromOutside'; source: number; levels: number[]; filter: CardFilter }
  | { kind: 'blockNoExhaust'; source: number; levels: number[]; if?: Condition; allies?: CardFilter }
  /** BS28 ฮะนุมาริน: ใช้ Accel ของการ์ดในมือเราโดยไม่จ่ายคอสต์ได้ (แอทแท็คสเต็ปของผู้เล่นทุกคน) · ใช้แบบนี้ = อัญเชิญการ์ดนั้นไม่จ่ายคอสต์แทนการวางนอกมือ */
  | { kind: 'accelFreeSummon'; source: number; levels: number[]; if?: Condition }
  /** BS28 ฮะนุมาริน: ระหว่างที่สปิริตของเราที่ตรง attacker โจมตี สปิริต Lv ไม่เกิน maxLevel ของคู่แข่งป้องกันไม่ได้ */
  | { kind: 'allyAttackLowLevelUnblock'; source: number; levels: number[]; if?: Condition; attacker: CardFilter; maxLevel: number }
  // ---------------- BS15 เขียว
  /** ไนท์อีเกิล: สปิริตร่างแยกทั้งหมดของเรา BP ของ Lv1 ถือว่าเป็น bp */
  | { kind: 'cloneBp'; source: number; levels: number[]; bp: number }
  /** ดังกาโร: เมื่อเราจะสร้างสปิริตร่างแยก สามารถวางคอร์จากวอยด์ 1 เม็ดแทนคอร์จากรีเสิร์ฟ (ไม่แสดงผลซ้ำซ้อน) */
  | { kind: 'cloneVoidCore'; source: number; levels: number[] }
  // ---------------- BS15 เหลือง
  /** หอสมุดคัมภีร์: สปิริตของผู้เล่นทุกคนจะไม่ฟื้นสภาพโดยเอฟเฟกต์ */
  | { kind: 'noEffectRefresh'; source: number; levels: number[] }
  /** หอสมุดคัมภีร์ Lv2: แอทแท็คสเต็ปของเรา จั่วการ์ดด้วยเอฟเฟกต์เมจิคของเรา → สามารถเสื่อมสภาพเน็กซัสนี้ เพื่อจั่ว 2 เท่า (ไม่ซ้อน) */
  | { kind: 'magicDrawDouble'; source: number; levels: number[] }
  // ---------------- BS15 ฟ้า
  /** ร็อคโกเล็ม: แอทแท็คสเต็ปของผู้เล่นทุกคน สปิริตที่ตรงตัวกรองของผู้เล่นทุกคนโจมตีได้เทิร์นละ 1 ครั้ง */
  | { kind: 'attackOncePerTurn'; source: number; levels: number[]; filter: CardFilter }
  /** คาสเซิลโกเล็ม: แอทแท็คสเต็ปของเรา "เด็คจะไม่ถูกทิ้ง" ของสปิริตคอสต์ไม่เกิน maxCost / เน็กซัส ของคู่แข่งไม่มีผล */
  | { kind: 'ignoreOppNoMill'; source: number; levels: number[]; maxCost: number }
  // ---------------- BSC04
  /** เซฟี่-แอริส: เมนสเต็ปของผู้เล่นทุกคน การ์ดที่ตรงตัวกรองที่ผู้เล่นคนใดก็ได้อัญเชิญ ลงสนามในรูปแบบเสื่อมสภาพ */
  | {
      kind: 'summonExhausted';
      source: number;
      levels: number[];
      filter: CardFilter;
      /** BS27 เบรฟแอรีส: [รวมร่าง] ผลที่ผู้รวมร่างได้รับ · เฉพาะการ์ดของคู่แข่ง · ทุกสเต็ป */
      granted?: true;
      /** BS35 ยูริคาโมะ: เฉพาะการ์ดของคู่แข่ง */
      opponentOnly?: true;
      /** BS35 ยูริคาโมะ: เฉพาะการอัญเชิญด้วยเอฟเฟกต์ */
      byEffectOnly?: true;
      /** BS35 ยูริคาโมะ / ฮิลเมาเทน: ทุกสเต็ป (ไม่ระบุ = เมนสเต็ปเท่านั้น) */
      anyStep?: true;
    }
  /** BS27 ป่าแห่งสายลมไม่หยุดพัด: คอร์สเต็ปของเรา สามารถไม่รับคอร์จากวอยด์ เพื่อจั่วการ์ด 1 ใบ (ไม่ซ้ำซ้อน) */
  | { kind: 'coreStepDraw'; source: number; levels: number[] }
  /** กาแล็กซี่เอ็กซ์โป: วางคอร์บนการ์ดนี้ไม่ได้ นอกจากเอฟเฟกต์ของการ์ดนี้เอง (รวมตอนวาง) */
  | { kind: 'coreLock'; source: number }
  /** ไดอาน่า-เฟลอร์ X: คู่แข่งให้เบรฟอยู่ในรูปแบบสปิริตไม่ได้ (อัญเชิญเป็นสปิริต / แยกร่าง / อยู่ต่อหลังร่างต้นออกจากสนาม = ไม่ได้ · รวมร่างโดยตรงได้) */
  | { kind: 'oppNoBraveSpirit'; source: number; levels: number[] }
  /** BS28 คาเมจูจิ: การ์ดชื่อนี้ใส่ในเด็คได้กี่ใบก็ได้ (ตรวจใน validateDeck / หน้าจัดเด็ค · ไม่มีผลในเกม) */
  | { kind: 'unlimitedCopies'; source: number; /** ใส่ได้ไม่เกิน N ใบ (P16 บูบูแมน: ทางการกำหนด 20 ใบ · Q18003) · ไม่ระบุ = ไม่จำกัด */ max?: number }
  /** PX15 นางกำนัลมิคาฟาร์: เราใช้การ์ดเมจิคโดยจ่ายคอสต์ทั้งหมดด้วยโซลคอร์ของเรา 1 เม็ดได้ */
  | { kind: 'magicSoulPay'; source: number; levels: number[] }
  /** P14 โคโตเนะ: คู่แข่งอัญเชิญสปิริต/อัลติเมทได้รวมไม่เกิน count ตัวต่อเทิร์น */
  | { kind: 'opponentSummonCap'; source: number; levels: number[]; if?: Condition; count: number }
  /** P14 เบทเรเยอร์-เดมอน: การ์ดเมจิคที่เราใช้ทั้งหมดถือว่าไร้สี (ชีลด์ตามสีกันไม่ได้) */
  | { kind: 'magicColorless'; source: number; levels: number[]; if?: Condition };

/** สคริปต์ของการ์ดหนึ่งใบ เรียงตาม effects (null = ยังไม่รองรับ, array = บรรทัดเดียวมีหลายความสามารถ) */
export type CardScript = (DistributiveOmit<Ability, 'source'> | DistributiveOmit<Ability, 'source'>[] | null)[];

type DistributiveOmit<T, K extends keyof T> = T extends unknown ? Omit<T, K> : never;

/**
 * ผูกสคริปต์เข้ากับข้อมูลการ์ดตามชื่อ: ช่องที่ i ของสคริปต์ = effects[i]
 * โยน error ถ้าจำนวนช่องไม่ตรงกับจำนวนบรรทัดเอฟเฟกต์ (กันสคริปต์เลื่อนไปผิดบรรทัด)
 */
export function attachScripts<T extends { name: string; effects?: unknown[] }>(
  cards: readonly T[],
  scripts: Record<string, CardScript>,
): (T & { abilities: Ability[] })[] {
  return cards.map((card) => {
    const script = scripts[card.name] ?? [];
    const effectCount = card.effects?.length ?? 0;
    if (scripts[card.name] && script.length !== effectCount) {
      throw new Error(`สคริปต์ของ ${card.name} มี ${script.length} ช่อง แต่การ์ดมีเอฟเฟกต์ ${effectCount} บรรทัด`);
    }
    const textOf = (i: number): string => {
      const e = card.effects?.[i] as { text?: unknown } | undefined;
      return typeof e?.text === 'string' ? e.text : '';
    };
    // อิมาจินเบรฟ (กติกา 17): บรรทัด [รวมร่างขวา] / [รวมร่างซ้าย] = granted ของฝั่งนั้น
    const sideOf = (i: number): Partial<AbilityMeta> & { granted?: true } => {
      const side = (card.effects?.[i] as { side?: 'right' | 'left' } | undefined)?.side;
      return side ? { side, granted: true } : {};
    };
    const abilities = script.flatMap((a, source) =>
      a ? (Array.isArray(a) ? a : [a]).map((x0) => ({ ...x0, ...sideOf(source) }) as typeof x0).map((x) => afterEffectWording(destroyBatchWording(allyDestroyedSelfWording(exhaustBatchWording(onceByNameWording(flashStepWording(spiritCardWording(spiritWording({ ...x, source } as Ability, textOf(source)), textOf(source)), textOf(source)), textOf(source)), textOf(source)), textOf(source)), textOf(source)), textOf(source))) : [],
    );
    return { ...card, abilities };
  });
}

/**
 * "เมื่อสปิริต…เสื่อมสภาพ" (allyExhausted / oppExhausted): เสื่อมสภาพหลายตัวพร้อมกันในเอฟเฟกต์เดียว = ทำงานครั้งเดียว
 * (กฎทางการ Q22669 สมรภูมิชี้ชะตาแห่งหอกนับพัน และอีกหลายใบ: 「1度に2体以上疲労しても「疲労したとき」は1回と数えます」)
 * ยกเว้นข้อความ "ต่อจำนวน…" / "ทุกครั้ง…" (นับต่อตัว)
 */
/** "เมื่อสปิริต…ของเรา [ที่ไม่ใช่สปิริตนี้] ถูกทำลาย": engine นับการ์ดที่ถูกทำลายเองด้วย ยกเว้นข้อความที่ตัดตัวเองออก = subject.other */
function allyDestroyedSelfWording(ab: Ability, text: string): Ability {
  if (ab.kind !== 'trigger' || ab.subject?.other) return ab;
  const on = Array.isArray(ab.on) ? ab.on : [ab.on];
  if (!on.includes('allyDestroyed')) return ab;
  if (!/ไม่ใช่สปิริตนี้|ไม่ใช่การ์ดนี้|นอกจากสปิริตนี้|ตัวอื่น|ใบอื่น/.test(text)) return ab;
  return { ...ab, subject: { ...ab.subject, other: true } };
}

/**
 * "เมื่อสปิริตของเราถูกทำลาย/สูญสลาย" (allyDestroyed / allyDepletedByOpponent): ถูกทำลายพร้อมกันหลายตัว = ทำงานครั้งเดียว
 * (กฎทางการ Q22359: 「1度に2体以上破壊されても「破壊されたとき」は1回と数えます」 · เจ้าของโปรเจกต์สั่ง 86.9.2)
 * ยกเว้นข้อความ "ต่อจำนวน…" / "ทุกครั้ง…" (นับต่อตัว) · engine รวม batch ด้วย lossBatch (effects.ts)
 */
function destroyBatchWording(ab: Ability, text: string): Ability {
  if (ab.kind !== 'trigger' || ab.oncePerBatch) return ab;
  const on = Array.isArray(ab.on) ? ab.on : [ab.on];
  if (!on.some((e) => e === 'allyDestroyed' || e === 'allyDepletedByOpponent')) return ab;
  if (/ต่อจำนวน|ทุกครั้ง/.test(text)) return ab;
  return { ...ab, oncePerBatch: true };
}

/**
 * "X. หลังจากเอฟเฟกต์นี้ทำงาน, อัญเชิญ/วางการ์ดนี้": เอฟเฟกต์ที่เกิดจาก X ทำงานจบก่อน แล้วค่อยอัญเชิญ
 * (กฎทางการ Q282 「召喚する。この効果発揮後、召喚する」…前の効果から派生する効果の解決も挟む · กติกา 13 ข้อ 4) · "หลังจากนั้น" = ต่อเนื่องทันที ไม่ใส่
 */
function afterEffectWording(ab: Ability, text: string): Ability {
  if (!/หลังจากเอฟเ[ก-๙]{2,6}นี้ทำงาน/.test(text)) return ab;
  const walk = (x: unknown): unknown => {
    if (Array.isArray(x)) return x.map(walk);
    if (!x || typeof x !== 'object') return x;
    const o = Object.fromEntries(Object.entries(x).map(([k, v]) => [k, walk(v)]));
    return o.do === 'summonThisFree' ? { ...o, after: true } : o;
  };
  return JSON.stringify(ab).includes('"summonThisFree"') ? (walk(ab) as Ability) : ab;
}

function exhaustBatchWording(ab: Ability, text: string): Ability {
  if (ab.kind !== 'trigger' || ab.oncePerBatch) return ab;
  const on = Array.isArray(ab.on) ? ab.on : [ab.on];
  if (!on.some((e) => e === 'allyExhausted' || e === 'oppExhausted')) return ab;
  // BS32 เจียส: "ทำลาย…ทั้งหมดที่เสื่อมสภาพโดยเอฟเฟกต์ของเรา" = ทุกตัว ไม่ใช่ครั้งเดียวต่อเอฟเฟกต์ (ผู้เล่นรายงาน 86.7.2)
  if (/ต่อจำนวน|ทุกครั้ง|ทั้งหมดที่(?:ถูก)?เสื่อมสภาพ/.test(text)) return ab;
  return { ...ab, oncePerBatch: true };
}

/**
 * "เอฟเฟกต์นี้ใช้ได้เทิร์นละ 1 ครั้ง" = การ์ดชื่อเดียวกันหลายใบใช้รวมกันได้เทิร์นละ 1 ครั้ง (กฎทางการ Q217 / Q22627 ·
 * ต่างจาก "เทิร์นละ 1 ครั้ง," เฉย ๆ ที่ใช้ได้ใบละครั้ง) · ผู้เล่นรายงาน 86.3.1: ดาบเทพเพลิงเจิดจ้า 2 ใบจั่ว 2 ใบ
 * trigger oncePerTurn → oncePerTurnByName · key ของ markOnce / usedFewerThan / onceFree → ขึ้นต้น "@" (engine นับตามชื่อ) · ความสามารถอื่น = onceByName
 */
function onceByNameWording(ab: Ability, text: string): Ability {
  if (!text.includes('เอฟเฟกต์นี้ใช้ได้เทิร์นละ 1 ครั้ง')) return ab;
  const named = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(named);
    if (!v || typeof v !== 'object') return v;
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) o[k] = named(x);
    if (o.do === 'markOnce' && !o.subject && typeof o.key === 'string' && !o.key.startsWith('@')) o.key = '@' + o.key;
    const u = o.usedFewerThan as { key: string } | undefined;
    if (u && typeof u.key === 'string' && !u.key.startsWith('@')) o.usedFewerThan = { ...u, key: '@' + u.key };
    if (typeof o.onceFree === 'string' && !o.onceFree.startsWith('@')) o.onceFree = '@' + o.onceFree;
    return o;
  };
  let out = named(ab) as Ability;
  // trigger: จดตอนเข้าคิว (ใบชื่อเดียวกันที่เกิดพร้อมกันไม่ผ่านซ้ำ · Q216 ใช้สิทธิ์แล้วแม้เอฟเฟกต์ไม่ได้ทำงาน)
  if (out.kind === 'trigger') {
    const { oncePerTurn: _drop, ...rest } = out;
    out = { ...rest, oncePerTurnByName: true } as Ability;
  }
  if (out.kind === 'activated' || out.kind === 'extraSteps' || out.kind === 'summonBoltFromTrash' || out.kind === 'uTriggerHitReplace') out = { ...out, onceByName: true } as Ability;
  return out;
}

/** "Flash แอทแท็คสเต็ปของ…:" = เอฟเฟกต์ Flash ที่กดใช้เองใช้ได้เฉพาะแอทแท็คสเต็ป (ไม่ใช่เมนสเต็ป · ผู้เล่นรายงาน 86.3.1: เครื่องตรวจจับดาบกระบี่กดในเมนได้) */
function flashStepWording(ab: Ability, text: string): Ability {
  // [รวมร่าง] "เมื่ออัลติเมทนี้…" = ทำงานเฉพาะตอนรวมร่างกับอัลติเมท (ผู้เล่นรายงาน 86.3.1: แพนเซอร์แฮมเมอร์รวมร่างกับสปิริตแล้วทำลายได้)
  if (ab.kind === 'trigger' && ab.granted && !ab.hostType) {
    const m = /\[รวมร่าง\]\s*เมื่อ(อัลติเมท|สปิริต)นี้/.exec(text);
    return m ? { ...ab, hostType: m[1] === 'อัลติเมท' ? 'ultimate' : 'spirit' } : ab;
  }
  if (ab.kind !== 'activated' || ab.attackStep) return ab;
  // รวมบรรทัดที่ขึ้นต้นด้วย "แอทแท็คสเต็ปของ…:" (หลังป้ายเลเวล) แม้ไม่มีคำว่า Flash เช่น เซ็นโงคุฮิเมะ นายูทะ "…ในช่วงแฟลชไทม์มิ่ง" (ผู้เล่นรายงาน 86.6.1: กดใช้ในเมนสเต็ปได้)
  const m = /(?:Flash\]?\s*|^\s*(?:\[[^\]]*\]\s*)*)แอทแท็คสเต็ปของ(ผู้เล่นทุกคน|เรา|คู่แข่ง)/.exec(text);
  if (!m) return ab;
  return { ...ab, attackStep: m[1] === 'เรา' ? 'own' : m[1] === 'คู่แข่ง' ? 'opp' : 'any' };
}

// ---------------------------------------------------------------- อัลติเมทไม่ใช่สปิริต

/** ข้อความพูดถึงอัลติเมท (ไม่นับ "อัลติเมทนี้" / เจ็มอัลติเมท / ชื่อการ์ดในเครื่องหมายคำพูด) */
export function mentionsUltimate(text: string): boolean {
  // ชื่อการ์ดในคำพูด (สั้น) ไม่นับ · ความสามารถที่ "ได้รับ" ในคำพูด (ยาว เช่น "Run The Distance … สปิริต/อัลติเมท …") นับ (ผู้เล่นรายงาน 86.8.5: เอ็กซ์ซี้ดระบุอัลติเมทไม่ได้)
  const t = text.replace(/"[^"]*"|“[^”]*”|「[^」]*」/g, (q) => (q.length > 40 ? q : '')).split('เจ็มอัลติเมท').join('');
  return /อัลติเมท(?!นี้)/.test(t);
}

/** มีคำว่า "สปิริต" ที่หมายถึงสปิริตอย่างเดียว (ไม่ใช่ "สปิริต/อัลติเมท" / "สปิริตนี้" / "การ์ดสปิริต") */
export function hasBareSpirit(text: string): boolean {
  const t = text.replace(/"[^"]*"|สปิริต\s*\/\s*อัลติเมท|อัลติเมท\s*\/\s*สปิริต|สปิริต(?:และ|หรือ)อัลติเมท|สปิริตนี้|การ์ดสปิริต/g, '');
  return t.includes('สปิริต');
}

/** ท่อนเงื่อนไขของ trigger/เบิร์ส ("เมื่อสปิริตของคู่แข่งโจมตี" / "หลังจากสปิริตเราถูกทำลาย...") หมายถึงสปิริตอย่างเดียว */
export function clauseSpiritsOnly(text: string): boolean {
  const m = /(?:เมื่อ|หลังจาก)[^,:\]】)]*/.exec(text);
  if (!m) return false;
  const c = m[0];
  // "สปิริต/อัลติเมทนี้" = ครอบคลุมอัลติเมทด้วย (mentionsUltimate ข้าม "อัลติเมทนี้" ไว้ จึงต้องเช็กรูปทับก่อน · ออริฮาลคอน โกเล็ม: Crush ที่ให้ [ทหารสังเคราะห์])
  if (/สปิริต\s*\/\s*อัลติเมท|อัลติเมท\s*\/\s*สปิริต/.test(c)) return false;
  return c.includes('สปิริต') && !mentionsUltimate(c) && !c.includes('เน็กซัส') && !c.includes('การ์ด');
}

/** trigger ที่ต้นเหตุ (subject) เป็นสปิริตบนสนามเสมอ (เติม subject.types ได้โดยไม่ทำให้ trigger เงียบ) */
const SPIRIT_SUBJECT_EVENTS = new Set<TriggerEvent>([
  'allyAttack',
  'allyAttackHitLife',
  'allyDestroyed',
  'allySummoned',
  'allyBlocked',
  'allyExhausted',
  'oppExhausted',
  'oppAttack',
  'allyOnStage',
  'allyBlock',
  'allyWonBattle',
  'allyBouncedByOpponent',
  'oppDepleted',
  'oppSelfDepleted',
  'allyAssaultNexus',
  'allyBattleEnd',
  'allyDepletedByOpponent',
  'oppSpiritDestroyed',
]);
/** เงื่อนไขเบิร์สที่มีสปิริตต้นเหตุ */
const SPIRIT_SUBJECT_BURSTS = new Set<BurstEvent>(['afterAllyDestroyedByOpponent', 'afterAllyDepletedByOpponent', 'afterOpponentAttack']);
const SPIRIT_TYPES: CardType[] = ['spirit', 'brave'];
/** คีย์เงื่อนไขที่ไม่ระบุประเภท = นับสปิริต/อัลติเมท/เบรฟบนสนาม */
const SPIRIT_FILTER_CONDS = ['allyHas', 'otherAllyHas', 'opponentHas'] as const;

/** ไล่ทั้งความสามารถ: ตัด 'ultimate' ออกจาก types ที่เป็นสปิริต/อัลติเมท + เงื่อนไขนับสปิริตที่ไม่ระบุประเภท = ไม่รวมอัลติเมท */
function stripUltimates(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(stripUltimates);
  if (!v || typeof v !== 'object') return v;
  const o: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) o[k] = stripUltimates(x);
  const types = o.types;
  if (
    Array.isArray(types) &&
    types.includes('spirit') &&
    types.includes('ultimate') &&
    types.every((t) => t === 'spirit' || t === 'ultimate' || t === 'brave')
  )
    o.types = types.filter((t) => t !== 'ultimate');
  for (const k of SPIRIT_FILTER_CONDS) {
    const f = o[k] as Record<string, unknown> | undefined;
    // "ถ้ามี [ชื่อการ์ด] ของเราอยู่" = อ้างชื่อ ไม่ใช่ "สปิริต" (ชื่ออาจเป็นอัลติเมท)
    if (f && typeof f === 'object' && !f.types && !f.names && !f.nameIncludes) o[k] = { ...f, types: SPIRIT_TYPES };
  }
  const m = o.alliesMatchAtLeast as { filter?: Record<string, unknown> } | undefined;
  if (m?.filter && !m.filter.types) o.alliesMatchAtLeast = { ...m, filter: { ...m.filter, types: SPIRIT_TYPES } };
  if (typeof o.alliesAtLeast === 'number' && Object.keys(o).length === 1) return { alliesMatchAtLeast: { count: o.alliesAtLeast, filter: { types: SPIRIT_TYPES } } };
  return o;
}

/**
 * อัลติเมทไม่ใช่สปิริต (ปรับสคริปต์ตามข้อความการ์ดตอนผูก ไม่ต้องเขียนในสคริปต์เอง):
 * - บรรทัดที่ไม่พูดถึงอัลติเมท = spiritsOnly (engine: step ที่ไม่ระบุประเภทเลือก/นับเฉพาะสปิริต) + ตัด ultimate ออกจาก types สปิริต/อัลติเมท
 * - บรรทัดที่มีทั้ง "สปิริต" เดี่ยว ๆ และ "สปิริต/อัลติเมท" = spiritsOnly (ส่วนที่เป็นอัลติเมทสคริปต์ต้องระบุ types เอง)
 * - ท่อน "เมื่อสปิริต..." ของ trigger = ต้นเหตุต้องเป็นสปิริต · ท่อน "หลังจากสปิริต..." ของเบิร์ส = subjectSpiritsOnly
 */
/** step / เงื่อนไขที่เลือกการ์ดจากมือ แทรช หรือเด็ค (ไม่ใช่การ์ดบนสนาม) */
const CARD_ZONE_STEP = /^(summonFrom|summonFree|revealPick|revealTake|revealSummon|returnFromTrash|swapFromHand|millTopBranch|alliesToBottomReveal|discard$)/;

/**
 * "การ์ดสปิริต" (スピリットカード) ในมือ/แทรช/เด็ค ไม่รวมการ์ดเบรฟ: ข้อความที่ไม่พูดถึงเบรฟเลย = ตัด 'brave' ออกจากตัวกรองของ step เหล่านั้น
 * (ผู้เล่นรายงาน 86.16.9: แมนทิสโรว์อัญเชิญเทพมารนินจาจากมือได้ · บนสนามไม่ต้องแก้ เบรฟที่อยู่เดี่ยวนับเป็นสปิริตใน matchesFilter)
 */
function spiritCardWording(ab: Ability, text: string): Ability {
  if (!text.includes('การ์ดสปิริต') || text.includes('เบรฟ')) return ab;
  const strip = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(strip);
    if (!v || typeof v !== 'object') return v;
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'types' && Array.isArray(x) && x.includes('spirit') ? x.filter((t) => t !== 'brave') : strip(x)]));
  };
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    if (!v || typeof v !== 'object') return v;
    const o = v as Record<string, unknown>;
    const zoneStep = typeof o.do === 'string' && CARD_ZONE_STEP.test(o.do);
    return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, k === 'handHas' || k === 'trashHas' || (zoneStep && k === 'filter') ? strip(x) : walk(x)]));
  };
  const out = walk(ab) as Ability;
  return out.kind === 'handCostDelta' || out.kind === 'handCostSet' || out.kind === 'handCostPer' ? (strip(out) as Ability) : out;
}

function spiritWording(ab: Ability, text: string): Ability {
  if (!text) return ab;
  let out = ab;
  const scripted = out.spiritsOnly !== undefined;
  // สคริปต์ใส่ spiritsOnly: false = ตั้งใจรวมอัลติเมท (ข้อความอ้างแค่ "อัลติเมทนี้" แต่เป้าคือสปิริต/อัลติเมท เช่น กริฟฟอน [รวมร่าง]) → ไม่ตัด
  if (!mentionsUltimate(text) && out.spiritsOnly !== false) out = { ...(stripUltimates(out) as Ability), ...(scripted ? {} : { spiritsOnly: true }) };
  else if (!scripted && hasBareSpirit(text)) out = { ...out, spiritsOnly: true };
  // เบิร์ส "หลังจาก [เมื่อสปิริต/เบรฟนี้ถูกอัญเชิญ] ของคู่แข่งทำงาน": ชนิดการ์ดตามที่เขียน (วิชูเทน = สปิริตเท่านั้น · เจย์ดีห้าชั้น = สปิริต/อัลติเมท · Q434)
  const summoned = out.kind === 'burst' && out.on === 'afterOpponentSummonEffect' ? /\[เมื่อ((?:สปิริต|เบรฟ|อัลติเมท)(?:\/(?:สปิริต|เบรฟ|อัลติเมท))*)นี้ถูกอัญเชิญ\]/.exec(text) : null;
  if (summoned && out.kind === 'burst') out = { ...out, summonedTypes: summoned[1]!.split('/').map((w) => (w === 'เบรฟ' ? 'brave' : w === 'อัลติเมท' ? 'ultimate' : 'spirit')) };
  if (!clauseSpiritsOnly(text)) return out;
  if (out.kind === 'trigger') {
    const on = Array.isArray(out.on) ? out.on : [out.on];
    if (on.every((e) => SPIRIT_SUBJECT_EVENTS.has(e)) && !out.subject?.types) out = { ...out, subject: { ...out.subject, types: SPIRIT_TYPES } };
    else if (out.subject?.types) out = { ...out, subject: stripUltimates(out.subject) as typeof out.subject };
  }
  if (out.kind === 'burst' && (SPIRIT_SUBJECT_BURSTS.has(out.on) || out.alsoDepleted)) out = { ...out, subjectSpiritsOnly: true };
  return out;
}

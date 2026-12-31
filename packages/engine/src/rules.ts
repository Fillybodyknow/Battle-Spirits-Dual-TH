import type { Ability, CardDatabase, CardDef, CardFilter, Condition, Step, SymbolColor } from '@bs/cards';
import type { BattleBanKind, BattleBanSource, CardInstance, GameState, PlayerId } from './types';
import { activeSeat, allZones, ownField, ownerZones, teamTrash } from './seats';

/** ข้อผิดพลาดจากการทำ action ผิดกติกา */
export class RuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'RuleError';
  }
}

export function fail(code: string, message: string): never {
  throw new RuleError(code, message);
}

/** การ์ดประเภทที่โจมตี/ป้องกันได้ (Brave ที่อยู่เดี่ยวนับเป็นรูปแบบ Spirit) */
export function isSpiritLike(def: CardDef): boolean {
  return def.type === 'spirit' || def.type === 'ultimate' || def.type === 'brave';
}

/** เลเวลตามจำนวน Core บนการ์ด; 0 = ต่ำกว่าเลเวลต่ำสุด */
export function levelOf(def: CardDef, coreCount: number): number {
  // ไม่ถึงคอสต์ Lv1 = ไม่มีเลเวล แม้คอสต์ Lv2 จะถูกทำให้น้อยกว่า Lv1 (Q&A ทางการ Q24386)
  if (coreCount < (def.levels[0]?.cores ?? 0)) return 0;
  for (let i = def.levels.length - 1; i >= 0; i--) {
    const lv = def.levels[i]!;
    if (coreCount >= lv.cores) return lv.level;
  }
  return 0;
}

/** จำนวน Core ขั้นต่ำที่ต้องวางตอนลงสนาม */
export function minCores(def: CardDef): number {
  return def.levels[0]?.cores ?? 0;
}

/** BP ตามเลเวลที่พิมพ์บนการ์ด (ไม่รวมเอฟเฟกต์) */
export function bpOf(def: CardDef, coreCount: number): number {
  const level = levelOf(def, coreCount);
  return def.levels.find((l) => l.level === level)?.bp ?? 0;
}

/** ผู้รวมร่างของ Brave นี้ (null = ไม่ได้รวมร่าง) */
/** เบรฟนี้นับในจำนวนเบรฟที่รวมร่างได้ของผู้รวมร่างนี้ไหม (ปกติสปิริต 1 ตัวมีเบรฟได้ 1 ใบ) */
export function braveCounts(state: GameState, db: CardDatabase, hostId: string, braveId: string): boolean {
  const hostName = db.get(state.cards[hostId]!.cardNo).name;
  if (extraBraveOk(state, db, hostId, db.get(state.cards[braveId]!.cardNo), braveId)) return false;
  return !db.get(state.cards[braveId]!.cardNo).abilities.some((a) => a.kind === 'braveNotCounted' && a.hostName === hostName);
}

/** BS23 สการ์เล็ต-มูน: ผู้รวมร่างมีเบรฟชื่อที่ระบุ และยังไม่มีการ์ดชื่อเดียวกับเบรฟนี้ใบอื่นรวมร่างอยู่ (Q20339–Q20342) */
function extraBraveOk(state: GameState, db: CardDatabase, hostId: string, braveDef: CardDef, braveId?: string): boolean {
  const ab = braveDef.abilities.find((a) => a.kind === 'extraBraveWith');
  if (ab?.kind !== 'extraBraveWith') return false;
  const braves = state.cards[hostId]!.braves.filter((b) => b !== braveId);
  const named = braves.filter((b) => db.get(state.cards[b]!.cardNo).name === ab.name).length;
  const same = braves.filter((b) => db.get(state.cards[b]!.cardNo).name === braveDef.name).length;
  // ไม่สนจำนวนเบรฟได้ใบเดียว แม้มีการ์ดที่ระบุชื่อ 2 ใบ (Q20342)
  return named > 0 && same === 0;
}

/** การ์ดสปิริตนี้ตรงเงื่อนไขรวมร่างของเบรฟนี้ (คอสต์ตั้งแต่ N / เผ่า) ไม่ตรวจที่ว่าง */
export function braveFits(braveDef: CardDef, hostDef: CardDef, at?: { state: GameState; db: CardDatabase; hostId: string; /** เบรฟบนสนาม (ตรวจการ์ดใต้ของเบรฟเอง) */ braveId?: string }): boolean {
  const c = braveDef.braveCondition;
  if (!(hostDef.type === 'spirit' || (hostDef.type === 'ultimate' && !!c?.ultimate))) return false;
  // SD26: รวมร่างกับอัลติเมทเท่านั้น
  // (ไม่สนเงื่อนไขรวมร่าง = ไม่สนว่าต้องเป็นอัลติเมทด้วย: BS24 เบอร์ซิคาร่า + มาร์สบริงเกอร์)
  if (c?.ultimateOnly && hostDef.type !== 'ultimate' && !(at && !braveDef.abilities.some((a) => a.kind === 'braveNoIgnore') && braveIgnoreSource(at.state, at.db, at.hostId, braveDef))) return false;
  // กติกา 14 Bunshin ข้อ 1: สปิริตร่างแยกรวมร่างไม่ได้
  if (hostDef.cardNo === 'SMP-BUNSHIN') return false;
  // BS23 สการ์เล็ต-มูน: รวมร่างเพิ่มกับตัวที่มี [ดาบสุริยัน คาร์ดินัล-ซัน] ได้โดยไม่สนเงื่อนไขรวมร่าง
  if (at && at.state.cards[at.hostId] && extraBraveOk(at.state, at.db, at.hostId, braveDef, at.braveId)) return true;
  // BS28 ลีฟวิ่ง การ์กอยล์: สปิริตของคู่แข่งที่มีการ์ดอยู่ใต้ รวมร่างไม่ได้
  // (เบรฟที่อยู่เดี่ยวเป็นสปิริตแล้วมีการ์ดใต้ ก็รวมร่างไม่ได้เช่นกัน)
  if (at && (braveBanUnderSource(at.state, at.db, at.hostId) || (at.braveId && braveBanUnderSource(at.state, at.db, at.braveId)))) return false;
  // BS21 ดิสต์-ลักเซียน: เงื่อนไขรวมร่างของเบรฟเรากลายเป็น "คอสต์ตั้งแต่ N" (แทนเงื่อนไขเดิมทั้งหมด)
  if (at && at.state.cards[at.hostId]) {
    const min = oppBraveMinCostFor(at.state, at.db, at.state.cards[at.hostId]!.owner);
    if (min !== null) return fieldCost(at.state, at.db, at.hostId, true) >= min;
  }
  // BS27 แทงก์โมบิล ทีเกอร์: รวมร่างได้โดยไม่สนเงื่อนไขรวมร่าง (เว้นเบรฟที่เขียนว่าไม่สนไม่ได้: เลโอเบรฟ)
  if (at && hostDef.type === 'spirit' && !braveDef.abilities.some((a) => a.kind === 'braveNoIgnore') && braveIgnoreSource(at.state, at.db, at.hostId, braveDef)) return true;
  // คอสต์ของผู้รวมร่าง: บนสนาม = รวมผล "ถือว่ามีคอสต์" (ไม่รวมคอสต์เบรฟที่รวมร่างอยู่)
  const hostCost = at && at.state.cards[at.hostId] ? fieldCost(at.state, at.db, at.hostId, true) : hostDef.cost;
  const costOk = c?.exactCost !== undefined ? hostCost === c.exactCost : hostCost >= (c?.minCost ?? 0) && (c?.maxCost === undefined || hostCost <= c.maxCost);
  const famOk = (!c?.family || hostDef.family.includes(c.family)) && (!c?.families || c.families.some((f) => hostDef.family.includes(f)));
  // SD27 โซดิแอคซอร์ด: สปิริตต้องตรงเผ่า · อัลติเมทต้องคอสต์ถึง
  if (c?.orUltimateMinCost) return hostDef.type === 'ultimate' ? costOk : famOk;
  return (
    (c?.orMinCost ? costOk || famOk : costOk && famOk) &&
    // BS09 ไดกิว-อาร์มส์: รวมร่างกับสปิริตที่ไม่มีข้อความเอฟเฟกต์
    (!c?.noEffectText || effectText(hostDef).trim() === '') &&
    // BS26 เบรฟอาร์โก: ผู้รวมร่างต้องมีคีย์เวิร์ดนี้
    // SD10 ดัสต์เวิร์ล: ผู้รวมร่างบนสนามต้องมีคีย์เวิร์ดที่เลเวลตอนนั้น (Q21585)
    (!c?.textIncludes || textHas(at && at.state.cards[at.hostId] ? textDefAtLevel(at.state, at.db, at.hostId, hostDef, true) : hostDef, c.textIncludes) || (!!at && !!at.state.cards[at.hostId] && grantedText(at.state, at.db, at.hostId, c.textIncludes))) &&
    // BS21 คาราคุริเพลิแกน: ผู้รวมร่างต้องมีเจ็มสีนี้ (ของการ์ดเอง + ที่ได้รับเพิ่ม + เบรฟที่รวมร่างอยู่)
    (!c?.symbol || hostHasSymbol(hostDef, c.symbol, at))
  );
}

function hostHasSymbol(hostDef: CardDef, color: SymbolColor, at?: { state: GameState; db: CardDatabase; hostId: string }): boolean {
  if ((hostDef.symbols[color] ?? 0) > 0) return true;
  if (!at || !at.state.cards[at.hostId]) return false;
  if ((extraSymbols(at.state, at.db, at.hostId)[color] ?? 0) > 0) return true;
  return at.state.cards[at.hostId]!.braves.some((b) => (at.db.get(at.state.cards[b]!.cardNo).symbols[color] ?? 0) > 0);
}

/** BS27 แทงก์โมบิล ทีเกอร์: การ์ดของเจ้าของที่ทำให้สปิริตนี้รวมร่างโดยไม่สนเงื่อนไขรวมร่างได้ */
export function braveIgnoreSource(state: GameState, db: CardDatabase, hostId: string, braveDef?: CardDef): StaticSource | null {
  const host = state.cards[hostId];
  if (!host) return null;
  for (const src of staticSources(state, db, [host.owner], 'braveIgnoreCondition')) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'braveIgnoreCondition' && x.source === src.source);
    if (a?.kind !== 'braveIgnoreCondition' || !matchesFilter(state, db, hostId, a.filter)) continue;
    // BS24 เบอร์ซิคาร่า: เฉพาะเบรฟเผ่าที่ระบุ
    if (a.brave && (!braveDef || (a.brave.family && !braveDef.family.includes(a.brave.family)) || (a.brave.color && !braveDef.colors.includes(a.brave.color)))) continue;
    return src;
  }
  return null;
}

/** สปิริตนี้รับเบรฟใบนี้มารวมร่างเพิ่มได้ไหม (ไม่ตรวจคอสต์) */
/** BS16 โนวา-เรมแนนต์: "สปิริตทั้งหมดจะรวมร่างไม่ได้" (เฉพาะผู้รวมร่างที่เป็นสปิริต · อัลติเมทรวมร่างได้) */
export function noBravingSource(state: GameState, db: CardDatabase, hostId: string): StaticSource | null {
  const host = state.cards[hostId];
  if (!host || db.get(host.cardNo).type === 'ultimate') return null;
  // P16 ก็อด-เซคส์ -รูปแบบโรโลโนะ-: "สปิริตนี้รวมร่างไม่ได้" (ไม่ถูกทำให้ไร้ผล)
  const own = db.get(host.cardNo).abilities.find((a) => a.kind === 'noBraving' && a.selfOnly);
  if (own?.kind === 'noBraving' && own.levels.includes(cardLevel(state, db, hostId))) return { cardId: hostId, source: own.source };
  return (
    staticSources(state, db, ['p1', 'p2'], 'noBraving').find((src) =>
      db.get(state.cards[src.cardId]!.cardNo).abilities.some((a) => a.kind === 'noBraving' && a.source === src.source && !a.selfOnly && (!a.filter || matchesFilter(state, db, hostId, a.filter))) &&
      // ตัวที่ไม่รับผลเอฟเฟกต์ของการ์ดคู่แข่งใบนั้น (Shield ฯลฯ) ยังรวมร่างได้ (BS22 บาลอร์ Q4359)
      !(state.cards[src.cardId]!.owner !== host.owner && effectBlocked(state, db, src.cardId, hostId)),
    ) ?? null
  );
}

/** อิมาจินเบรฟ (กติกา 17): รวมร่างได้ 2 ฝั่ง */
/** PB16 เทพมารแสง: อิมาจินในรูปแบบสปิริตที่โจมตี/ป้องกันได้ */
export function imagineBattles(state: GameState, db: CardDatabase, cardId: string): boolean {
  return !effectsNegated(state, db, cardId) && db.get(state.cards[cardId]!.cardNo).abilities.some((a) => a.kind === 'imagineBattles');
}

export function isImagine(def: CardDef): boolean {
  return !!def.braveCondition?.imagine;
}

/** อิมาจินเบรฟรวมร่างกับสปิริตนี้ฝั่งไหน (undefined = ไม่ได้รวมร่าง / ไม่ใช่อิมาจิน) */
export function imagineSide(state: GameState, braveId: string, hostId: string): 'right' | 'left' | undefined {
  const im = state.cards[braveId]?.imagine;
  return im?.right === hostId ? 'right' : im?.left === hostId ? 'left' : undefined;
}

/** การ์ดอิมาจินในมุมของฝั่งหนึ่ง: เงื่อนไขรวมร่าง/BP+ ของฝั่งนั้น (ฝั่งขวา = เงื่อนไขหลัก) */
export function imagineSideDef(def: CardDef, side: 'right' | 'left'): CardDef {
  const c = def.braveCondition;
  if (!c?.imagine || side === 'right' || !c.left) return def;
  const { family: _f, families: _fs, minCost: _m, maxCost: _mx, exactCost: _e, orMinCost: _o, bp: _b, ...rest } = c;
  return { ...def, braveCondition: { ...rest, ...c.left } };
}

/** BP+ ที่เบรฟใบนี้ให้ผู้รวมร่างตัวนี้ (อิมาจิน = ตามฝั่ง) */
export function braveBpFor(state: GameState, db: CardDatabase, braveId: string, hostId: string): number {
  const def = db.get(state.cards[braveId]!.cardNo);
  const side = imagineSide(state, braveId, hostId);
  return (side ? imagineSideDef(def, side) : def).braveCondition?.bp ?? 0;
}

/** ฝั่งของอิมาจินที่ยังว่าง */
/** BS29 ซาจิตโต้ REVIVAL: ผู้รวมร่างอยู่ฝั่งนี้ของอิมาจินใบอื่นแล้ว (รวมร่างได้ขวาและซ้ายอย่างละ 1 ใบ = ฝั่งซ้ำไม่ได้) */
export function hostSideTaken(state: GameState, hostId: string, braveId: string, side: 'right' | 'left'): boolean {
  return (state.cards[hostId]?.braves ?? []).some((b) => b !== braveId && state.cards[b]?.imagine?.[side] === hostId);
}

/** BS29 ซาจิตโต้ REVIVAL: "สปิริตนี้รวมร่างกับอิมาจินเบรฟได้ทั้งขวาและซ้าย อย่างละ 1 ใบ" */
export function twoImaginesOk(state: GameState, db: CardDatabase, hostId: string): boolean {
  const card = state.cards[hostId];
  if (!card) return false;
  const level = cardLevel(state, db, hostId);
  return db.get(card.cardNo).abilities.some((a) => a.kind === 'twoImagines' && a.levels.includes(level)) && !effectsNegated(state, db, hostId);
}

export function imagineFreeSides(state: GameState, braveId: string): ('right' | 'left')[] {
  const im = state.cards[braveId]?.imagine;
  return (['right', 'left'] as const).filter((x) => !im?.[x]);
}

/** ฝั่งของอิมาจินที่สปิริตนี้เข้าเงื่อนไขและยังไม่ได้ใช้ (ไม่ใช่อิมาจิน = ไม่มี) */
export function imagineSidesFor(state: GameState, db: CardDatabase, braveId: string, hostId: string): ('right' | 'left')[] {
  const def = db.get(state.cards[braveId]!.cardNo);
  if (!isImagine(def)) return [];
  const hd = db.get(state.cards[hostId]!.cardNo);
  return (['right', 'left'] as const).filter((side) => !hostSideTaken(state, hostId, braveId, side) && braveFits(imagineSideDef(def, side), hd, { state, db, hostId, braveId }));
}

/** เบรฟใบนี้เข้าเงื่อนไขรวมร่างกับสปิริตนี้ (อิมาจิน = ฝั่งใดฝั่งหนึ่งก็ได้) */
export function braveFitsHost(state: GameState, db: CardDatabase, braveId: string, hostId: string): boolean {
  const def = db.get(state.cards[braveId]!.cardNo);
  return isImagine(def) ? imagineSidesFor(state, db, braveId, hostId).length > 0 : braveFits(def, db.get(state.cards[hostId]!.cardNo), { state, db, hostId, braveId });
}

/** อิมาจินเบรฟ: ผู้รวมร่าง × ฝั่ง ที่นำไปรวมร่างได้ตอนนี้ (ไม่ตรวจเฟส · ฝั่งที่มีผู้รวมร่างแล้ว = ย้ายมา) */
export function imagineOptions(state: GameState, db: CardDatabase, braveId: string): { hostId: string; side: 'right' | 'left' }[] {
  const brave = state.cards[braveId];
  if (!brave) return [];
  const def = db.get(brave.cardNo);
  if (!isImagine(def)) return [];
  const im = brave.imagine ?? {};
  const out: { hostId: string; side: 'right' | 'left' }[] = [];
  for (const id of state.players[brave.owner].field) {
    if (id === braveId) continue;
    const hd = db.get(state.cards[id]!.cardNo);
    for (const side of ['right', 'left'] as const) {
      if (im.right === id || im.left === id) continue;
      if (hostSideTaken(state, id, braveId, side)) continue;
      if (!braveFits(imagineSideDef(def, side), hd, { state, db, hostId: id, braveId })) continue;
      if (!braveRoom(state, db, id, braveId)) continue;
      out.push({ hostId: id, side });
    }
  }
  return out;
}

/** ความสามารถ granted ของเบรฟใบนี้ใช้กับผู้รวมร่างตัวนี้ได้ไหม (อิมาจิน: [รวมร่างขวา]/[รวมร่างซ้าย] ตามฝั่ง) */
export function grantedForHost(state: GameState, ab: { side?: 'right' | 'left' }, braveId: string, hostId: string): boolean {
  // BS30 ไบรออน: เอฟเฟกต์ที่ยืมจากการ์ดนอกมือ = ฝั่งที่เลือก
  const bor = state.cards[hostId]?.borrowed;
  if (bor?.ids.includes(braveId)) return !!ab.side && ab.side === bor.side;
  return !ab.side || imagineSide(state, braveId, hostId) === ab.side;
}

/** การ์ดที่ให้ความสามารถ [รวมร่าง] กับการ์ดนี้: เบรฟที่รวมร่าง + การ์ดนอกมือที่ยืมเอฟเฟกต์ (BS30 ไบรออน) */
export function grantSources(state: GameState, cardId: string): string[] {
  const c = state.cards[cardId];
  if (!c) return [];
  const bor = c.borrowed ? c.borrowed.ids.filter((id) => state.players[c.owner].hand.includes(id) && (state.shownCards ?? []).includes(id)) : [];
  return bor.length ? [...c.braves, ...bor] : c.braves;
}

export function braveRoom(state: GameState, db: CardDatabase, hostId: string, braveId: string): boolean {
  if (noBravingSource(state, db, hostId)) return false;
  const braves = state.cards[hostId]!.braves.filter((b) => b !== braveId);
  // กติกา 17 ข้อ 9: สปิริตที่รวมร่างกับอิมาจิน รวมร่างกับเบรฟใบอื่นไม่ได้ (และกลับกัน)
  // BS29 ซาจิตโต้ REVIVAL: อิมาจิน 2 ใบ (ขวา/ซ้ายอย่างละใบ · ฝั่งตรวจใน imagineOptions / braveHost)
  const imOnly = [...braves, braveId].every((b) => isImagine(db.get(state.cards[b]!.cardNo)));
  if (imOnly && braves.length === 1 && twoImaginesOk(state, db, hostId)) return true;
  if (braves.length > 0 && (isImagine(db.get(state.cards[braveId]!.cardNo)) || braves.some((b) => isImagine(db.get(state.cards[b]!.cardNo))))) return false;
  if (!braveCounts(state, db, hostId, braveId)) return true;
  const counted = braves.filter((b) => braveCounts(state, db, hostId, b));
  return counted.length < Math.max(braveLimit(state, db, hostId), grantedBraveSlots(state, db, hostId, [...counted, braveId]), distinctColorSlots(state, db, hostId, [...counted, braveId])) + (state.battle?.extraBraveSlots?.[hostId] ?? 0);
}

/** จำนวนเบรฟ (ที่นับ) ที่สปิริตนี้มีได้พร้อมกันตอนนี้ (ใช้ตรวจเบรฟเกินเมื่อความสามารถ "รวมร่างได้ N ใบ" หายไป) */
export function braveSlotsNow(state: GameState, db: CardDatabase, hostId: string): number {
  const counted = state.cards[hostId]!.braves.filter((b) => braveCounts(state, db, hostId, b));
  // BS29 ซาจิตโต้ REVIVAL: อิมาจิน 2 ใบ
  if (counted.length === 2 && counted.every((b) => isImagine(db.get(state.cards[b]!.cardNo))) && twoImaginesOk(state, db, hostId)) return 2;
  return Math.max(braveLimit(state, db, hostId), grantedBraveSlots(state, db, hostId, counted), distinctColorSlots(state, db, hostId, counted)) + (state.battle?.extraBraveSlots?.[hostId] ?? 0);
}

/** BS30 อาวริเอล: รวมร่างกับเบรฟสีละ 1 ใบ = ได้หลายใบเมื่อทุกใบ (รวมใบที่จะเพิ่ม) ไม่มีสีซ้ำกัน */
function distinctColorSlots(state: GameState, db: CardDatabase, hostId: string, braveIds: string[]): number {
  if (effectsNegated(state, db, hostId)) return 1;
  const level = cardLevel(state, db, hostId);
  const ab = db.get(state.cards[hostId]!.cardNo).abilities.find((a) => a.kind === 'braveSlots' && a.distinctColors && a.levels.includes(level));
  if (ab?.kind !== 'braveSlots') return 1;
  const seen = new Set<string>();
  for (const b of braveIds) {
    for (const c of db.get(state.cards[b]!.cardNo).colors) {
      if (seen.has(c)) return 1;
      seen.add(c);
    }
  }
  return ab.count;
}

/** BS27 เบรฟซาจิทาเรียส: จำนวนเบรฟที่รวมร่างได้จาก braveSlots ที่เบรฟให้ผู้รวมร่าง (ทุกใบในชุดนี้ต้องตรงตัวกรอง braves) */
function grantedBraveSlots(state: GameState, db: CardDatabase, hostId: string, braveIds: string[]): number {
  if (effectsNegated(state, db, hostId)) return 1;
  let n = 1;
  for (const b of braveIds) {
    for (const a of db.get(state.cards[b]!.cardNo).abilities) {
      if (a.kind !== 'braveSlots' || !a.granted) continue;
      if (a.braves && !braveIds.every((x) => matchesFilter(state, db, x, a.braves!))) continue;
      n = Math.max(n, a.count);
    }
  }
  return n;
}

/** จำนวนเบรฟที่สปิริตนี้รวมร่างได้ (ปกติ 1 · ไคโดว ทสึโนะชิงะ 2) */
export function braveLimit(state: GameState, db: CardDatabase, hostId: string): number {
  if (effectsNegated(state, db, hostId)) return 1;
  const level = cardLevel(state, db, hostId);
  let n = 1;
  for (const a of db.get(state.cards[hostId]!.cardNo).abilities) if (a.kind === 'braveSlots' && !a.allies && !a.distinctColors && a.levels.includes(level)) n = Math.max(n, a.count);
  // สปิริตบนสนามของเราที่ให้ผลกับสปิริตเราที่ตรงตัวกรองทั้งหมด
  for (const src of state.players[state.cards[hostId]!.owner].field) {
    if (effectsNegated(state, db, src)) continue;
    const lv = cardLevel(state, db, src);
    for (const a of db.get(state.cards[src]!.cardNo).abilities) {
      if (a.kind === 'braveSlots' && a.allies && a.levels.includes(lv) && matchesFilter(state, db, hostId, a.allies)) n = Math.max(n, a.count);
    }
  }
  return n;
}

/** เบรฟที่ต้องสลับออกถ้าจะเอาเบรฟใบนี้มารวมร่าง (ใบที่นับในจำนวน) */
export function braveToSwap(state: GameState, db: CardDatabase, hostId: string, braveId: string): string | undefined {
  if (braveRoom(state, db, hostId, braveId) || noBravingSource(state, db, hostId)) return undefined;
  return state.cards[hostId]!.braves.find((b) => b !== braveId && braveCounts(state, db, hostId, b));
}

export function braveHostOf(state: GameState, braveId: string): string | null {
  // อิมาจินเบรฟมีผู้รวมร่าง 2 ตัว: ระหว่างเอฟเฟกต์ [รวมร่างขวา]/[รวมร่างซ้าย] ของเบรฟใบนี้ทำงาน ผู้รวมร่าง = ตัวที่เอฟเฟกต์เป็นของมัน (สี / ประเภทของต้นเหตุ)
  // (ผู้เล่นรายงาน 86.13.1: บลิซซาร์ดสีขาวโจมตี แต่ Ultra Shield ฟ้ากันไว้ เพราะเทพมารโขกหัวรวมร่างกับกริซแครชสีฟ้าอีกฝั่ง)
  const cur = state.queue[0];
  if (cur?.grantedHost && cur.sourceId === braveId) {
    const host = state.cards[cur.grantedHost];
    if (host?.braves.includes(braveId) && state.players[host.owner].field.includes(host.id)) return host.id;
  }
  for (const p of ['p1', 'p2'] as const) {
    for (const id of state.players[p].field) if (state.cards[id]!.braves.includes(braveId)) return id;
  }
  return null;
}

/** เลเวลปัจจุบันของการ์ดบนสนาม (Brave ที่รวมร่างอยู่ = เลเวลต่ำสุดของตัวเอง) */
let checkingLevelSet = false;
/** BS30 เข็มทิศ: Lv ที่ถูกกำหนดโดยการ์ดของเจ้าของ (levelSetAllies) */
const levelSetCards = new WeakMap<CardDatabase, Set<string>>();
function levelSetFor(state: GameState, db: CardDatabase, cardId: string): number | null {
  if (checkingLevelSet) return null;
  const c = state.cards[cardId]!;
  // ส่วนใหญ่ไม่มีการ์ดนี้บนสนาม: ตรวจเร็วจากชุดรหัสการ์ดที่มี levelSetAllies
  let set = levelSetCards.get(db);
  if (!set) {
    set = new Set(db.all().filter((d) => d.abilities.some((a) => a.kind === 'levelSetAllies')).map((d) => d.cardNo));
    levelSetCards.set(db, set);
  }
  if (set.size === 0 || !state.players[c.owner].field.some((id) => set!.has(state.cards[id]!.cardNo))) return null;
  if (!state.players[c.owner].field.includes(cardId)) return null;
  checkingLevelSet = true;
  try {
    for (const id of state.players[c.owner].field) {
      const sd = db.get(state.cards[id]!.cardNo);
      if (!sd.abilities.some((a) => a.kind === 'levelSetAllies')) continue;
      if (effectsNegated(state, db, id)) continue;
      const lv = cardLevel(state, db, id);
      for (const a of sd.abilities) if (a.kind === 'levelSetAllies' && a.levels.includes(lv) && matchesFilter(state, db, cardId, a.filter) && db.get(c.cardNo).levels.some((l) => l.level === a.level)) return a.level;
    }
    return null;
  } finally {
    checkingLevelSet = false;
  }
}

function cardLevelRaw(state: GameState, db: CardDatabase, cardId: string): number {
  const card = state.cards[cardId]!;
  // สถานะรอ: ใช้ Lv ก่อนรอ (กฎทางการ Ver.17.0: 消滅 = 直前のLv)
  if (card.waiting) return card.waiting.level;
  const def = db.get(card.cardNo);
  if (def.type === 'brave' && braveHostOf(state, cardId)) return def.levels[0]?.level ?? 0;
  // แพนเจีย: เน็กซัสที่ถือว่าเป็นสปิริต = Lv1
  if (def.type === 'nexus' && nexusSpiritOf(state, db, cardId)) return 1;
  // BS30 เข็มทิศ: การ์ดของเราที่ตรงตัวกรองถือว่าอยู่ที่ Lv นี้
  {
    const set = levelSetFor(state, db, cardId);
    if (set !== null) return set;
  }
  let level = levelOf(levelDef(state, db, cardId), card.cores.length - levelCostBoost(state, db, cardId));
  // BSC03 กิ-กาชา: คอสต์ Lv1 เป็น 0 (คอร์ไม่ถึง Lv1 ก็ยังเป็น Lv1)
  if (level === 0 && lv1CostZeroSource(state, db, cardId)) level = def.levels[0]?.level ?? 1;
  // BS11 ฮะจิริว: สปิริต "เก็นจิ" ของเรามี Lv เหมือนฮะจิริว
  if (level > 0) {
    const copy = statCopySource(state, db, cardId);
    if (copy) return cardLevel(state, db, copy);
  }
  // จักรพรรดิมังกร ซีคฟรีด: มี Soul Core = ถือว่าเป็น Lv สูงสุด
  if (level > 0) {
    for (const ab of def.abilities) {
      // BS16 เอ็นเตอร์ไพรซ์: เงื่อนไข (Rush นับเจ็ม) อ่านเลเวลต่อ → กันวนซ้ำ (ระหว่างตรวจ = ใช้เลเวลจากคอร์)
      if (ab.kind === 'maxLevelIf' && !ab.granted && ab.levels.includes(level) && !checkingMaxLevelIf) {
        checkingMaxLevelIf = true;
        let ok = false;
        try {
          ok = conditionHolds(state, cardId, ab.if, false, false, db);
        } finally {
          checkingMaxLevelIf = false;
        }
        if (ok) return def.levels.at(-1)?.level ?? level;
      }
    }
    // BS12 จูซุมารุ: [รวมร่าง] "แอทแท็คสเต็ปของเรา: สปิริตนี้ถือว่าเป็น Lv สูงสุด"
    for (const b of card.braves) {
      for (const ab of db.get(state.cards[b]!.cardNo).abilities) {
        if (ab.kind === 'maxLevelIf' && ab.granted && conditionHolds(state, cardId, ab.if, false, false, db)) return def.levels.at(-1)?.level ?? level;
      }
    }
    // BS12 อาบิส-อโพคาลิพส์ / พันหัตถ์คันนนจู่โจม: ในเทิร์นนี้ถือว่าเป็น Lv สูงสุด
    // ระบุการ์ดเจาะจง (cardId) = ใช้กับอัลติเมทด้วย (BS30 คาโนปุส "สปิริต/อัลติเมทนี้" · BS27 แอมโมดรา: Q&A "Lv5まであるアルティメットはLv5") · ทั้งหมด (allies) = สปิริตเท่านั้น
    if (
      state.players[card.owner].field.includes(cardId) &&
      (state.maxLevelTurn ?? []).some(
        (t) =>
          t.player === card.owner &&
          t.turn === state.turn &&
          (t.cardId ? t.cardId === cardId : t.filter ? matchesFilter(state, db, cardId, t.filter) : def.type === 'spirit' || def.type === 'brave') &&
          (!t.battleOf || state.battle?.attackerId === t.battleOf),
      )
    )
      return def.levels.at(-1)?.level ?? level;
    // BS09 โอวาริโนะเซได / วัดอรุณ: สปิริตของเราที่ตรงตัวกรองถือว่าเป็น Lv สูงสุด
    if (state.players[card.owner].field.includes(cardId) && maxLevelAllySource(state, db, cardId)) return def.levels.at(-1)?.level ?? level;
    // BS10 สวนลอยฟ้าของเหล่าเจ้าหญิง: ในเทิร์นนี้สปิริตทั้งหมดของผู้เล่นนี้ถือว่าเป็น Lv1
    // "ถือว่าเป็น Lv1" แล้วได้ "เลเวลสูงขึ้น N" = นับจาก Lv1 (ทางการ Q16617) → จำไว้ก่อน ไม่คืนค่าทันที
    let forced: number | null = null;
    if ((def.type === 'spirit' || def.type === 'brave') && (state.levelOneTurn ?? []).some((t) => t.player === card.owner && t.turn === state.turn)) forced = 1;
    // BS21 บีฮีมอธ: แอทแท็คสเต็ปของเจ้าของ สปิริตของคู่แข่งทั้งหมดถือว่าเป็น Lv1
    if (forced === null && (def.type === 'spirit' || def.type === 'brave') && state.players[card.owner].field.includes(cardId) && oppLevelOneActive(state, db, card.owner)) forced = 1;
    // BS24 อัลติเมท บีฮีมอธ: อัลติเมทถือว่าอยู่ที่ Lv ต่ำสุด
    if (forced === null && def.type === 'ultimate' && (state.levelOneTurn ?? []).some((t) => t.player === card.owner && t.turn === state.turn && t.ultimates))
      forced = Math.min(...def.levels.map((l) => l.level));
    // BS27 ดีเฟนส์เนบิวลา: ตัวที่ถูกเลือก
    if (forced === null && (state.levelOneCards ?? []).some((t) => t.cardId === cardId && t.turn === state.turn)) forced = 1;
    // BS14 ริวแมน วัลคา / คาราเวล โกเล็ม: "ถือว่ามีเลเวลสูงขึ้น N เลเวล" (ไม่เกินเลเวลสูงสุดของการ์ด)
    const plus = state.players[card.owner].field.includes(cardId) ? levelPlusFor(state, db, cardId) : 0;
    const from = forced ?? level;
    if (plus > 0) return Math.min(def.levels.at(-1)?.level ?? from, from + plus);
    if (forced !== null) return forced;
  }
  return level;
}

/** BS14: จำนวนเลเวลที่สปิริต/อัลติเมทนี้ "ถือว่าสูงขึ้น" จากการ์ดของเจ้าของ (กันวนซ้ำ: ระหว่างตรวจ = ไม่นับ levelPlus) */
function levelPlusFor(state: GameState, db: CardDatabase, cardId: string): number {
  if (checkingLevelPlus) return 0;
  const owner = state.cards[cardId]!.owner;
  checkingLevelPlus = true;
  try {
    let n = 0;
    for (const id of state.players[owner].field) {
      // ตรวจตัวกรองของการ์ดเป้าก่อน: ไม่ตรง = ไม่ต้องคำนวณเลเวลของการ์ดที่ให้ผล
      // (คาราเวล โกเล็ม + ราโชว: คำนวณเลเวลการ์ดที่ให้ผลทุกครั้งทำให้กระดานใหญ่คำนวณซ้อนกันจนช้ามาก)
      const abs = db
        .get(state.cards[id]!.cardNo)
        .abilities.filter((a) => a.kind === 'levelPlus' && matchesFilter(state, db, cardId, (a as { filter: CardFilter }).filter));
      if (abs.length === 0 || effectsNegated(state, db, id)) continue;
      const lv = cardLevel(state, db, id);
      for (const a of abs) {
        if (a.kind !== 'levelPlus' || !a.levels.includes(lv) || !conditionHolds(state, id, a.if, false, false, db)) continue;
        n += a.amount;
      }
    }
    // BS27 แมดโอเปอเรชัน: ในเทิร์นนี้
    for (const t of state.turnLevelPlus ?? []) if (t.player === owner && t.turn === state.turn && (!t.battle || !!state.battle) && matchesFilter(state, db, cardId, t.filter)) n += t.amount;
    return n;
  } finally {
    checkingLevelPlus = false;
  }
}
let checkingLevelPlus = false;

/** BS14 คิงฟอร์เทรส: การ์ดของเจ้าของที่ช่วยไม่ให้สปิริตนี้สูญสลาย */
export function depletionSaveSource(state: GameState, db: CardDatabase, cardId: string): StaticSource | null {
  const owner = state.cards[cardId]!.owner;
  for (const src of staticSources(state, db, [owner], 'depletionSave')) {
    const ab = db.get(state.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'depletionSave' && a.source === src.source);
    // BS26 เนินโซลูจ (lifeCore) เป็นอีกแบบ: ถามเจ้าของใน depleteByOpponent
    // ทัวร์มาลีน (selfVoid) / เบทเรเยอร์-เดมอน (selfDiscardVoid) = ช่วยเฉพาะตัวเอง ตรวจแยกใน depleteByOpponent เช่นกัน
    if (ab?.kind === 'depletionSave' && !ab.lifeCore && !ab.selfVoid && !ab.selfDiscardVoid && matchesFilter(state, db, cardId, ab.filter)) return src;
  }
  return null;
}

/** BS14 คิงรู: การ์ดที่ห้ามเบิร์ส "หลังจากสปิริตของเราถูกทำลายโดยคู่แข่ง" เมื่อสปิริต BP นี้ถูกทำลาย */
export function destroyBurstBanSource(state: GameState, db: CardDatabase, bp: number): StaticSource | null {
  for (const src of staticSources(state, db, ['p1', 'p2'], 'destroyBurstBan')) {
    const ab = db.get(state.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'destroyBurstBan' && a.source === src.source);
    if (ab?.kind === 'destroyBurstBan' && bp <= ab.maxBp) return src;
  }
  return null;
}

/** BS24 หอดนตรีริธมิค: การ์ดที่ทำให้สปิริตนี้ถือว่าไม่มี Spirit Soul */
export function spiritSoulNullSource(state: GameState, db: CardDatabase, cardId: string): StaticSource | null {
  if (!['spirit', 'brave'].includes(db.get(state.cards[cardId]!.cardNo).type)) return null;
  for (const src of staticSources(state, db, ['p1', 'p2'], 'spiritSoulNull')) {
    const ab = db.get(state.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'spiritSoulNull' && a.source === src.source);
    if (ab?.kind === 'spiritSoulNull' && fieldCost(state, db, cardId) <= ab.maxCost) return src;
  }
  return null;
}

/** BS14 เอคลิปส์ ดราก้อน: แอทแท็คสเต็ป การโจมตีของสปิริตคอสต์ต่ำ ไลฟ์ของผู้เล่นทุกคนไม่ลดลง */
export function lifeImmuneLowCostSource(state: GameState, db: CardDatabase, attackerId: string): StaticSource | null {
  if (state.phase !== 'attack' || !['spirit', 'brave'].includes(db.get(state.cards[attackerId]!.cardNo).type)) return null;
  for (const src of staticSources(state, db, ['p1', 'p2'], 'lifeImmuneLowCost')) {
    const ab = db.get(state.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'lifeImmuneLowCost' && a.source === src.source);
    if (ab?.kind !== 'lifeImmuneLowCost') continue;
    if (ab.ownOnly && state.cards[src.cardId]!.owner === state.cards[attackerId]!.owner) continue;
    if (ab.if && !conditionHolds(state, src.cardId, ab.if, false, false, db)) continue;
    if (ab.maxCost !== undefined && fieldCost(state, db, attackerId) > ab.maxCost) continue;
    if (ab.maxBp !== undefined && currentBp(state, db, attackerId) > ab.maxBp) continue;
    if (ab.filter && !matchesFilter(state, db, attackerId, ab.filter)) continue;
    if (ab.unblockableOnly && !hasUnblockableEffect(state, db, attackerId)) continue;
    return src;
  }
  return null;
}

/** PX13 เนปจูน-ไคชิน: ผู้โจมตีมีเอฟเฟกต์ "ไม่ถูกป้องกัน" (ข้อความของตัวเองที่เลเวลตอนนี้ / เบรฟที่รวมร่าง / ได้รับจากการ์ดอื่น / กำลังมีผลในการต่อสู้หรือเทิร์นนี้) */
/**
 * ข้อความ "ไม่ถูกป้องกัน" ของการ์ดที่เลเวลตอนนี้ · ท่อนที่อยู่หลัง "Rush" นับเฉพาะเมื่อมีเจ็มสีของท่อนนั้น
 * (ทางการ Q4177 / Q25171: เนก้า-ไนน์เทลที่ไม่มีเจ็มเหลือง ไม่ได้มีเอฟเฟกต์ไม่ถูกป้องกัน)
 */
const RUSH_COLORS: [string, import('@bs/cards').Color][] = [['แดง', 'red'], ['ม่วง', 'purple'], ['เขียว', 'green'], ['ขาว', 'white'], ['เหลือง', 'yellow'], ['ฟ้า', 'blue']];
function unblockableText(state: GameState, db: CardDatabase, cardId: string, def: CardDef, W: string): boolean {
  const lines = (textDefAtLevel(state, db, cardId, def, true).effects as { text?: string }[]).map((e) => e.text ?? '');
  const onField = (['p1', 'p2'] as const).some((p) => state.players[p].field.includes(cardId));
  for (const t of lines) {
    for (let i = t.indexOf(W); i >= 0; i = t.indexOf(W, i + 1)) {
      const r = t.indexOf('Rush');
      if (r < 0 || i < r || !onField) return true;
      // สีของท่อน: "(เจ็ม<สี> N เม็ด)" ที่ใกล้ที่สุดก่อนคำนี้ · ไม่มี = สีในหัว "<เจ็ม…>"
      const seg = t.slice(r, i);
      const m = [...seg.matchAll(/\(เจ็ม([^ )]+) \d+ เม็ด\)/g)].pop() ?? seg.match(/<เจ็ม([^>]+)>/);
      const names = m ? m[1]!.split('/') : [];
      const colors = RUSH_COLORS.filter(([th]) => names.includes(th)).map(([, c]) => c);
      if (colors.length === 0 || colors.some((c) => conditionHolds(state, cardId, { rush: { color: c, count: 1 } }, false, false, db))) return true;
    }
  }
  return false;
}

const PLAYER_FIELD = (state: GameState, cardId: string): boolean => (['p1', 'p2'] as const).some((p) => state.players[p].field.includes(cardId));

export function hasUnblockableEffect(state: GameState, db: CardDatabase, cardId: string): boolean {
  const card = state.cards[cardId];
  if (!card) return false;
  const W = 'ไม่ถูกป้องกัน';
  const def = db.get(card.cardNo);
  if (unblockableText(state, db, cardId, def, W) || grantedText(state, db, cardId, W)) return true;
  if (card.braves.some((b) => (db.get(state.cards[b]!.cardNo).effects as { text?: string }[]).some((e) => (e.text ?? '').includes(W)))) return true;
  if (state.battle?.attackerId === cardId && state.battle.unblockable) return true;
  // ผลถาวรของการ์ดอื่นที่ทำให้ตัวนี้ไม่ถูกป้องกัน (ทางการ Q18480: ได้รับจากเอฟเฟกต์ต่อเนื่องของการ์ดอื่นก็นับ)
  if (PLAYER_FIELD(state, cardId) && (alliesUnblockableBlocked(state, db, cardId, 'spirit') || alliesUnblockableBlocked(state, db, cardId, 'ultimate') || unblockableByTypes(state, db, cardId).length > 0)) return true;
  return (state.unblockableTurn ?? []).some((u) => u.cardId === cardId && u.turn === state.turn);
}

/** PX13 ไบ-เรอัน: การ์ดสปิริตใบนี้อัญเชิญโดยไม่จ่ายคอสต์ด้วยเอฟเฟกต์ไม่ได้ (ต้นเหตุ) */
export function freeSummonBanSource(state: GameState, db: CardDatabase, cardId: string): StaticSource | null {
  const card = state.cards[cardId];
  if (!card || db.get(card.cardNo).type !== 'spirit') return null;
  return staticSources(state, db, ['p1', 'p2'], 'noFreeSpiritSummon')[0] ?? null;
}

/** BS04 No.1 นอร์ธซีโรด: การ์ดของผู้ป้องกันที่ทำให้ไลฟ์ไม่ได้รับความเสียหายจากการโจมตีของการ์ดนี้ */
export function lifeImmuneFromAttackerSource(state: GameState, db: CardDatabase, defender: PlayerId, attackerId: string): StaticSource | null {
  for (const src of staticSources(state, db, [defender], 'lifeImmuneFromAttacker')) {
    const ab = db.get(state.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'lifeImmuneFromAttacker' && a.source === src.source);
    if (ab?.kind !== 'lifeImmuneFromAttacker') continue;
    if (!conditionHolds(state, src.cardId, ab.if, false, false, db) || !matchesFilter(state, db, attackerId, ab.attacker)) continue;
    return src;
  }
  return null;
}

/** การ์ดของเราที่ทำให้สปิริตนี้ถือว่าเป็น Lv สูงสุด (maxLevelAllies) */
function maxLevelAllySourceRaw(state: GameState, db: CardDatabase, cardId: string): StaticSource | null {
  // BS11 ตราแห่งเพลิงรบ: ตัวกรอง "สีเดียวกัน" อ่านสีการ์ด ซึ่งอ่านเลเวลต่อ → กันวนซ้ำ (ระหว่างตรวจ = ใช้เลเวลจากคอร์)
  if (checkingMaxLevel) return null;
  checkingMaxLevel = true;
  try {
    return maxLevelAllySourceInner(state, db, cardId);
  } finally {
    checkingMaxLevel = false;
  }
}
let checkingMaxLevel = false;

function maxLevelAllySourceInner(state: GameState, db: CardDatabase, cardId: string): StaticSource | null {
  const owner = state.cards[cardId]!.owner;
  for (const id of state.players[owner].field) {
    const def = db.get(state.cards[id]!.cardNo);
    if (!def.abilities.some((a) => a.kind === 'maxLevelAllies')) continue;
    if (effectsNegated(state, db, id)) continue;
    const base = levelOf(levelDef(state, db, id), state.cards[id]!.cores.length - levelCostBoost(state, db, id));
    // BS22 อัลติเมท ดรายแอน: Lv ที่สูงขึ้นจากเอฟเฟกต์ (Double U Trigger ฮิต → Lv6) นับด้วย
    const plus = base > 0 ? levelPlusFor(state, db, id) : 0;
    const lv = plus > 0 ? Math.min(def.levels.at(-1)?.level ?? base, base + plus) : base;
    for (const ab of def.abilities) {
      if (ab.kind !== 'maxLevelAllies' || !ab.levels.includes(lv)) continue;
      // การ์ดต้นเหตุเองนับด้วยถ้าตรงตัวกรอง ("สปิริตทั้งหมดของเรา" รวมตัวเอง: โอโอจิโระไทเกอร์ / เวนดี้-เคท)
      // ไม่วนซ้ำ: เลเวลของต้นเหตุคิดจากจำนวนคอร์ตรง ๆ (levelOf) ไม่ผ่าน cardLevel
      if (ab.ownAttackStepOnly && !(state.turnPlayer === owner && state.phase === 'attack')) continue;
      if (ab.if && !conditionHolds(state, id, ab.if, false, false, db)) continue;
      if (matchesFilter(state, db, cardId, ab.filter)) return { cardId: id, source: ab.source };
    }
  }
  return null;
}

const levelCostSetCards = new WeakMap<CardDatabase, Set<string>>();
let checkingLevelCost = false;
/**
 * ข้อมูลการ์ดที่คอสต์เลเวลถูกเปลี่ยนโดยการ์ดของเจ้าของ (P16 ฤดูร้อน ไปเล่นทะเลกันเถอะ: "คอสต์ Lv2 ของสปิริตสีฟ้าของเรากลายเป็น 2")
 * ไม่มีผล = def เดิม · ใช้กับการ์ดที่กำลังจะลงสนามได้ด้วย (หน้าเว็บแสดงคอร์ที่ต้องวาง)
 */
export function levelDef(state: GameState, db: CardDatabase, cardId: string): CardDef {
  const card = state.cards[cardId]!;
  const def = db.get(card.cardNo);
  if (checkingLevelCost || def.levels.length < 2) return def;
  let set = levelCostSetCards.get(db);
  if (!set) {
    set = new Set(db.all().filter((d) => d.abilities.some((a) => a.kind === 'levelCostSet')).map((d) => d.cardNo));
    levelCostSetCards.set(db, set);
  }
  const field = state.players[card.owner].field;
  if (set.size === 0 || !field.some((id) => set!.has(state.cards[id]!.cardNo))) return def;
  checkingLevelCost = true;
  try {
    let out = def;
    // ผู้เรียกหัก "Lv คอสต์ +N" ของคู่แข่งออกจากจำนวนคอร์ แต่คอสต์ที่ถูกกำหนดเป็น N ไม่โดนบวก (Q&A ทางการ Q24386)
    const boost = summonLevelCostBoost(state, db, cardId);
    for (const id of field) {
      if (!set.has(state.cards[id]!.cardNo) || effectsNegated(state, db, id)) continue;
      const lv = cardLevel(state, db, id);
      for (const a of db.get(state.cards[id]!.cardNo).abilities) {
        if (a.kind !== 'levelCostSet' || !a.levels.includes(lv) || !matchesFilter(state, db, cardId, a.filter)) continue;
        out = { ...out, levels: out.levels.map((l) => (l.level === a.level ? { ...l, cores: a.cost - boost } : l)) };
      }
    }
    return out;
  } finally {
    checkingLevelCost = false;
  }
}

/** "Lv คอสต์ +N" ที่การ์ดของคู่แข่งให้การ์ดนี้ (เทียบจำนวน Core ที่ต้องมีต่อเลเวล) */
export function levelCostBoost(state: GameState, db: CardDatabase, cardId: string): number {
  const card = state.cards[cardId]!;
  if (!state.players[card.owner].field.includes(cardId)) return 0;
  return summonLevelCostBoost(state, db, cardId);
}

/**
 * "Lv คอสต์ +N" ที่การ์ดนี้จะได้เมื่ออยู่บนสนาม (ใช้ได้กับการ์ดที่กำลังจะอัญเชิญจากมือ/แทรช/เด็คด้วย)
 * หน้าเว็บใช้แสดง Core ที่ต้องวางต่อ Lv และเตือนสูญสลาย (อาเมะโอชิโนะมิโคโตะ: Lv คอสต์ +3)
 */
/** Core ขั้นต่ำที่ต้องวางตอนการ์ดนี้ลงสนาม = Lv1 ที่พิมพ์ + "Lv คอสต์ +N" (วางไม่ถึง = ไม่ยอมให้อัญเชิญ เจ้าของโปรเจกต์กำหนด) */
export function summonMinCores(state: GameState, db: CardDatabase, cardId: string): number {
  if (lv1CostZeroSource(state, db, cardId)) return 0;
  return minCores(db.get(state.cards[cardId]!.cardNo)) + summonLevelCostBoost(state, db, cardId);
}

export function summonLevelCostBoost(state: GameState, db: CardDatabase, cardId: string, out?: StaticSource[]): number {
  const card = state.cards[cardId]!;
  const opp = state.players[card.owner === 'p1' ? 'p2' : 'p1'];
  // กันวนไม่จบ: เลเวลของการ์ดนี้ → ชีลด์ของการ์ดที่มีเลเวล → เลเวลคอสต์ของการ์ดนี้อีก (ระหว่างคำนวณถือว่าไม่มี +N)
  // ระหว่างตรวจชีลด์ของ "Lv คอสต์ +N" (levelShieldDepth) ถือว่าการ์ดอื่นไม่มี +N ด้วย: ไม่งั้นแต่ละชั้นไล่คำนวณการ์ดทุกใบซ้ำ = ช้าแบบทวีคูณ
  // (เทสต์สุ่มสนาม: อาเมะโอชิโนะมิโคโตะ + คาราเวล โกเล็ม (Rush ดูเจ็ม → เลเวลของทุกใบ) เคยใช้ 20 วิขึ้นไปต่อสนาม)
  if (boostingLevel.has(cardId) || levelShieldDepth > 0) return 0;
  boostingLevel.add(cardId);
  try {
    return levelCostBoostOf(state, db, cardId, opp.field, out);
  } finally {
    boostingLevel.delete(cardId);
  }
}

/** BSC03 กิ-กาชา: การ์ดของเจ้าของที่ทำให้คอสต์ Lv1 ของการ์ดนี้เป็น 0 */
let checkingLv1Zero = false;
export function lv1CostZeroSource(state: GameState, db: CardDatabase, cardId: string): StaticSource | null {
  if (checkingLv1Zero) return null;
  const card = state.cards[cardId];
  if (!card || !isSpiritLike(db.get(card.cardNo))) return null;
  const field = state.players[card.owner].field;
  if (!field.some((id) => db.get(state.cards[id]!.cardNo).abilities.some((a) => a.kind === 'lv1CostZero'))) return null;
  checkingLv1Zero = true;
  try {
    for (const src of staticSources(state, db, [card.owner], 'lv1CostZero')) {
      const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'lv1CostZero' && x.source === src.source);
      if (a?.kind === 'lv1CostZero' && matchesFilter(state, db, cardId, a.filter)) return src;
    }
    return null;
  } finally {
    checkingLv1Zero = false;
  }
}

/** การ์ดที่ให้ "Lv คอสต์ +N" กับการ์ดนี้ (อาเมะโอชิโนะมิโคโตะ / ราโชว) */
export function levelBoostSources(state: GameState, db: CardDatabase, cardId: string): StaticSource[] {
  const out: StaticSource[] = [];
  summonLevelCostBoost(state, db, cardId, out);
  return out;
}

const boostingLevel = new Set<string>();
/** กำลังตรวจชีลด์ของ "Lv คอสต์ +N" (ดู summonLevelCostBoost) */
let levelShieldDepth = 0;

function levelCostBoostOf(state: GameState, db: CardDatabase, cardId: string, oppField: string[], out?: StaticSource[]): number {
  let n = 0;
  for (const src of oppField) {
    for (const ab of db.get(state.cards[src]!.cardNo).abilities) {
      if (ab.kind !== 'levelCostBoost') continue;
      // ตัวกรองคอสต์ (อาเมะโอชิโนะมิโคโตะ: คอสต์ 0/2/4/7) ใช้คอสต์ที่ไม่ขึ้นกับเลเวล กันวนไม่จบ (เลเวล ↔ คอสต์ +N)
      levelBoostDepth++;
      let hit: boolean;
      try {
        hit = matchesFilter(state, db, cardId, ab.filter);
      } finally {
        levelBoostDepth--;
      }
      if (!hit) continue;
      if (effectsNegated(state, db, src) || !ab.levels.includes(cardLevel(state, db, src))) continue;
      if (!conditionHolds(state, src, ab.if, false, false, db)) continue;
      // ชีลด์ป้องกันการเปลี่ยนแปลงของเลเวลคอสต์ได้ (กติกา 09 ข้อควรทราบ 3) · ตรวจท้ายสุด (คำนวณแพง: ชีลด์ของการ์ดเป้าดูเลเวล/คอสต์ของการ์ดอื่นต่อ)
      levelShieldDepth++;
      let blocked: boolean;
      try {
        blocked = effectBlocked(state, db, src, cardId);
      } finally {
        levelShieldDepth--;
      }
      if (blocked) continue;
      n += ab.amount;
      out?.push({ cardId: src, source: ab.source });
    }
  }
  // BS27 บาอารัล: ในเทิร์นนี้ (ตัวที่ลงมาทีหลังก็โดน)
  const owner = state.cards[cardId]!.owner;
  for (const t of state.turnLevelBoosts ?? []) {
    if (t.turn !== state.turn || t.target !== owner) continue;
    levelBoostDepth++;
    let hit: boolean;
    try {
      hit = matchesFilter(state, db, cardId, t.filter);
    } finally {
      levelBoostDepth--;
    }
    if (!hit) continue;
    // ชีลด์ป้องกัน (กติกา 09 ข้อควรทราบ 3 · เหมือน levelCostBoost ถาวรด้านบน) · ผู้เล่นแจ้ง 86.8.8: วิสทีเรีย (ม่วง) ทำให้สปิริตที่มี Ultra Shield ม่วงสูญสลาย
    if (state.cards[t.by]) {
      levelShieldDepth++;
      let blocked: boolean;
      try {
        blocked = effectBlocked(state, db, t.by, cardId);
      } finally {
        levelShieldDepth--;
      }
      if (blocked) continue;
    }
    n += t.amount;
    if (state.cards[t.by]) out?.push({ cardId: t.by, source: t.source });
  }
  return n;
}

let levelBoostDepth = 0;

/** ชื่อของการ์ด รวมชื่อแฝง ("ถือว่ามีคำว่า ... ในชื่อการ์ดด้วย") */
export function cardNames(def: CardDef): string[] {
  const alias = def.abilities.flatMap((a) => (a.kind === 'nameAlias' ? a.names : []));
  return [def.name, ...alias];
}

/**
 * BS24 ต้นไม้เฒ่าสีหยก (nameAliasAllies): การ์ดสปิริตของเจ้าของ (บนฟิลด์/ในมือ) ที่ตรงตัวกรอง ถือว่ามีคำเหล่านี้ในชื่อด้วย
 * ตรวจเฉพาะตัวกรอง nameIncludes ใน matchesFilter (ต้องรู้ state) · กันวนซ้ำด้วย checkingNameAliasAllies
 */
let checkingNameAliasAllies = false;
function allyNameAliasHas(state: GameState, db: CardDatabase, cardId: string, words: readonly string[]): boolean {
  if (checkingNameAliasAllies) return false;
  const card = state.cards[cardId];
  if (!card) return false;
  const p = state.players[card.owner];
  if (!p.field.includes(cardId) && !p.hand.includes(cardId)) return false;
  checkingNameAliasAllies = true;
  try {
    for (const src of staticSources(state, db, [card.owner], 'nameAliasAllies')) {
      const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'nameAliasAllies' && x.source === src.source);
      if (a?.kind !== 'nameAliasAllies' || !a.names.some((n) => words.some((w) => n.includes(w)))) continue;
      if (matchesFilter(state, db, cardId, a.filter)) return true;
    }
  } finally {
    checkingNameAliasAllies = false;
  }
  return false;
}

/** ชื่อการ์ด (รวมชื่อแฝง) มีคำใดคำหนึ่งนี้ */
export function nameHas(def: CardDef, words: readonly string[]): boolean {
  const names = cardNames(def);
  return words.some((w) => names.some((n) => n.includes(w)));
}

/**
 * จำนวนการ์ดบนสนามของ player ที่ตรงตัวกรอง ("ต่อจำนวน…ของเรา")
 * BS08 อามิตะเนียวไรโช Lv2: ขณะที่ราชันดอกบัว เซ็นจู ของเราโจมตี เน็กซัสนี้นับเป็น 3 ใบ (ability countsAs)
 */
export function countAllies(state: GameState, db: CardDatabase, player: PlayerId, filter: CardFilter, ids: string[] = presentIds(state, player)): number {
  let n = 0;
  for (const id of ids) {
    if (!matchesFilter(state, db, id, filter)) continue;
    n += countWeight(state, db, id);
  }
  return n;
}

/** BS24 ศิลาดาบเจาะปฐพี: เบรฟของผู้เล่นบนสนาม (ยืนเดี่ยว + ที่รวมร่างอยู่) ที่ตรงตัวกรอง */
function countBraves(state: GameState, db: CardDatabase, player: PlayerId, filter: CardFilter): number {
  let n = 0;
  for (const id of state.players[player].field) {
    const card = state.cards[id]!;
    if (db.get(card.cardNo).type === 'brave' && matchesFilter(state, db, id, filter)) n++;
    for (const b of card.braves) if (matchesFilter(state, db, b, filter)) n++;
  }
  return n;
}

function countWeight(state: GameState, db: CardDatabase, cardId: string): number {
  const def = db.get(state.cards[cardId]!.cardNo);
  // BS23 พี่น้องไลรา: นับเป็นสปิริต 2 ตัว (เมื่อนับด้วยเอฟเฟกต์ของเรา)
  if (def.abilities.some((a) => a.kind === 'countsAsTwo') && !effectsNegated(state, db, cardId)) {
    const lv = cardLevel(state, db, cardId);
    if (def.abilities.some((a) => a.kind === 'countsAsTwo' && a.levels.includes(lv))) return 2;
  }
  if (!def.abilities.some((a) => a.kind === 'countsAs')) return 1;
  const b = state.battle;
  if (!b || !state.cards[b.attackerId] || state.cards[b.attackerId]!.owner !== state.cards[cardId]!.owner) return 1;
  if (effectsNegated(state, db, cardId)) return 1;
  const lv = cardLevel(state, db, cardId);
  let w = 1;
  for (const a of def.abilities) {
    if (a.kind !== 'countsAs' || !a.levels.includes(lv)) continue;
    if (state.players[state.cards[b.attackerId]!.owner].field.includes(b.attackerId) && matchesFilter(state, db, b.attackerId, a.whileOwnAttacker)) w = Math.max(w, a.count);
  }
  return w;
}

/** เจ็มที่เพิ่มจากเอฟเฟกต์ของการ์ดบนสนาม ("สปิริตนี้เจ็มแดงเพิ่ม 1 เม็ด") */
function extraSymbolsRaw(state: GameState, db: CardDatabase, cardId: string): Partial<Record<SymbolColor, number>> {
  const out = extraSymbolsGain(state, db, cardId);
  // BS30 แวคคั่มซิมโบล: ในเทิร์นนี้เสียเจ็มสีที่ระบุ 1 เม็ด (ไม่ต่ำกว่า 0)
  const c = state.cards[cardId]!;
  for (const l of state.symbolLoss ?? []) {
    if (l.turn !== state.turn || l.player !== c.owner || !isSpiritLike(db.get(c.cardNo))) continue;
    const col = l.color as SymbolColor;
    const have = [cardId, ...c.braves].reduce((n, id) => n + ((db.get(state.cards[id]!.cardNo).symbols as Partial<Record<SymbolColor, number>>)[col] ?? 0), 0) + (out[col] ?? 0);
    if (have > 0) out[col] = (out[col] ?? 0) - 1;
  }
  return out;
}
function extraSymbolsGain(state: GameState, db: CardDatabase, cardId: string): Partial<Record<SymbolColor, number>> {
  const out: Partial<Record<SymbolColor, number>> = {};
  if (effectsNegated(state, db, cardId)) return out;
  const level = cardLevel(state, db, cardId);
  for (const ab of db.get(state.cards[cardId]!.cardNo).abilities) {
    if (ab.kind !== 'extraSymbol' || ab.granted || ab.allies || !ab.levels.includes(level) || !conditionHolds(state, cardId, ab.if, false, false, db)) continue;
    if (timingLocked(state, db, cardId, ab)) continue;
    // BS12 เซ็นจู: ต่อจำนวนการ์ดของเราที่ตรงตัวกรอง (เน็กซัส)
    const k0 = ab.perSongs ? (state.players[state.cards[cardId]!.owner].songs ?? []).length : ab.perAllies ? countAllies(state, db, state.cards[cardId]!.owner, ab.perAllies) : ab.perBraves ? countBraves(state, db, state.cards[cardId]!.owner, ab.perBraves) : ab.perOutside ? outsideCount(state, db, state.cards[cardId]!.owner, ab.perOutside) : 1;
    const k = ab.perDiv ? Math.floor(k0 / ab.perDiv) : k0;
    if (k <= 0) continue;
    out[ab.color] = (out[ab.color] ?? 0) + ab.count * k;
  }
  // การ์ดของเราที่ให้ผลกับสปิริตเราที่ตรงตัวกรองทั้งหมด (เซ็นโงคุฮิเมะ มาคินะ)
  const owner = state.cards[cardId]!.owner;
  const stacked = new Set<string>();
  for (const src of state.players[owner].field) {
    if (effectsNegated(state, db, src)) continue;
    const lv = cardLevel(state, db, src);
    for (const ab of db.get(state.cards[src]!.cardNo).abilities) {
      if (ab.kind !== 'extraSymbol' || !ab.allies || ab.granted || !ab.levels.includes(lv) || !conditionHolds(state, src, ab.if, false, false, db)) continue;
      if (!matchesFilter(state, db, cardId, ab.allies)) continue;
      // BSC05 แคสซี่: "ไม่ซ้อนกัน" = ชื่อเดียวกันนับครั้งเดียว
      if (ab.noStack) {
        const key = `${db.get(state.cards[src]!.cardNo).name}:${ab.source}`;
        if (stacked.has(key)) continue;
        stacked.add(key);
      }
      const k = ab.perSongs ? (state.players[owner].songs ?? []).length : 1;
      if (k > 0) out[ab.color] = (out[ab.color] ?? 0) + ab.count * k;
    }
  }
  // BS11 ฮะจิริว: เจ็มเหมือนฮะจิริว (ส่วนต่างจากเจ็มที่พิมพ์ของการ์ดนี้)
  // เจ็มของฮะจิริว = เจ็มที่พิมพ์ + เจ็มของเบรฟที่รวมร่างกับฮะจิริว (เจ้าของโปรเจกต์กำหนด)
  {
    const copy = statCopySource(state, db, cardId);
    if (copy) {
      const mine = db.get(state.cards[cardId]!.cardNo).symbols;
      const theirs: Partial<Record<SymbolColor, number>> = {};
      for (const id of [copy, ...state.cards[copy]!.braves]) {
        for (const [c, n] of Object.entries(db.get(state.cards[id]!.cardNo).symbols) as [SymbolColor, number][]) theirs[c] = (theirs[c] ?? 0) + n;
      }
      for (const c of new Set([...Object.keys(mine), ...Object.keys(theirs)]) as Set<SymbolColor>) {
        const d = (theirs[c] ?? 0) - (mine[c] ?? 0);
        if (d !== 0) out[c] = (out[c] ?? 0) + d;
      }
    }
  }
  // เจ็มที่เพิ่มจนจบการต่อสู้นี้ (เอฟเฟกต์ไม่บอกระยะเวลา)
  for (const t of state.cards[cardId]!.battleSymbols ?? []) if (!t.by || whileSourceActive(state, db, t.by)) out[t.color as SymbolColor] = (out[t.color as SymbolColor] ?? 0) + t.count;
  // "ในเทิร์นนี้ สปิริตของเรา...ทั้งหมดได้รับเจ็มเพิ่ม" / "สปิริตคู่แข่งทั้งหมดสูญเสียเจ็มสี..." (BS08)
  for (const t of state.turnSymbolBuffs ?? []) {
    const c = state.cards[cardId]!;
    if (t.player !== c.owner || t.turn !== state.turn || (t.filter && !matchesFilter(state, db, cardId, t.filter))) continue;
    const col = t.color as SymbolColor;
    if (t.count < 0) {
      // เสียเจ็มได้เฉพาะสีที่มีอยู่ (ของการ์ด + เบรฟ + ที่เพิ่ม)
      const have = [cardId, ...c.braves].reduce((n, x) => n + (db.get(state.cards[x]!.cardNo).symbols[col] ?? 0), 0) + (out[col] ?? 0);
      out[col] = (out[col] ?? 0) - Math.min(have, -t.count);
    } else out[col] = (out[col] ?? 0) + t.count;
  }
  // "ในเทิร์นนี้ สปิริตนี้เจ็ม...เพิ่ม"
  for (const t of state.turnSymbols ?? []) {
    if (t.cardId === cardId && t.turn === state.turn && (!t.phase || t.phase === state.phase)) out[t.color as SymbolColor] = (out[t.color as SymbolColor] ?? 0) + t.count;
  }
  // Brave ที่รวมร่าง: "[รวมร่าง] ถ้า... สปิริตนี้เจ็ม...เพิ่ม" (เงื่อนไขดูที่ผู้รวมร่าง)
  for (const b of state.cards[cardId]!.braves) {
    for (const ab of db.get(state.cards[b]!.cardNo).abilities) {
      if (ab.kind !== 'extraSymbol' || !ab.granted || !conditionHolds(state, cardId, ab.if, false, false, db)) continue;
      out[ab.color] = (out[ab.color] ?? 0) + ab.count;
    }
  }
  // SJ16 อัลติเมท สไตรค์เวิร์ม-เลโอ: "ในเทิร์นนี้ เจ็มอัลติเมทเป็น N เม็ด" = ปรับส่วนที่เพิ่มให้รวมกับเจ็มอัลติเมทบนการ์ด (+ เบรฟ) ได้ N พอดี
  // (ทำท้ายสุด: ได้เจ็มอัลติเมทเพิ่มจากทางอื่นก็ยัง N · เจ็มสีอื่นไม่เปลี่ยน · Q&A ทางการ Q19942)
  const set = (state.ultSymbolSet ?? []).find((t) => t.cardId === cardId && t.turn === state.turn);
  if (set) {
    const base = [cardId, ...state.cards[cardId]!.braves].reduce((n, x) => n + (db.get(state.cards[x]!.cardNo).symbols.ultimate ?? 0), 0);
    out.ultimate = set.count - base;
    if (out.ultimate === 0) delete out.ultimate;
  }
  return out;
}

/** ตรวจเงื่อนไขของเอฟเฟกต์ (paidWithSoul / catalyzed มีความหมายเฉพาะตอนประมวลผลเอฟเฟกต์ในคิว) */
export function conditionHolds(
  state: GameState,
  sourceId: string,
  cond: Condition | undefined,
  paidWithSoul = false,
  catalyzed = false,
  db?: CardDatabase,
): boolean {
  if (!cond) return true;
  const card = state.cards[sourceId]!;
  const owner = state.players[card.owner];
  if ('not' in cond) return !conditionHolds(state, sourceId, cond.not, paidWithSoul, catalyzed, db);
  if ('all' in cond) return cond.all.every((c) => conditionHolds(state, sourceId, c, paidWithSoul, catalyzed, db));
  if ('attackStep' in cond) return state.phase === 'attack';
  if ('mainStep' in cond) return state.phase === 'main';
  if ('ownAttackStep' in cond) return state.phase === 'attack' && state.turnPlayer === card.owner;
  if ('anyAllySoul' in cond) return owner.field.some((id) => state.cards[id]!.cores.some((x) => state.cores[x]!.isSoul));
  if ('selfBraved' in cond) return card.braves.length > 0 || (!!db && asBravedUltimate(state, db, sourceId));
  if ('braveOnHost' in cond) return Object.values(state.cards).some((c) => c.braves.includes(sourceId));
  if ('braveOnUltimate' in cond) {
    const host = Object.values(state.cards).find((c) => c.braves.includes(sourceId));
    return !!host && !!db && db.get(host.cardNo).type === 'ultimate';
  }
  if ('uTriggerPending' in cond) return !!state.battle && !(state.battle.uTriggerFired ?? []).includes(sourceId) && state.battle.uTriggerSkip !== sourceId;
  if ('battlingOpponentType' in cond) {
    const b = state.battle;
    if (!b || !db) return false;
    const typeOf = (id: string) => db.get(state.cards[id]!.cardNo).type;
    if (b.attackerId === sourceId) return b.blockers.some((id) => typeOf(id) === cond.battlingOpponentType);
    if (b.blockers.includes(sourceId)) return typeOf(b.attackerId) === cond.battlingOpponentType;
    return false;
  }
  if ('allySoulNamed' in cond) {
    if (!db) return false;
    return owner.field.some((id) => {
      const c = state.cards[id]!;
      return nameHas(db.get(c.cardNo), cond.allySoulNamed) && c.cores.some((x) => state.cores[x]!.isSoul);
    });
  }
  if ('soulOnSelf' in cond) return card.cores.some((id) => state.cores[id]!.isSoul);
  if ('lifeAtMost' in cond) return owner.life.length <= cond.lifeAtMost;
  if ('lifeAtLeast' in cond) return owner.life.length >= cond.lifeAtLeast;
  if ('selfLevelAtLeast' in cond) return !!db && cardLevel(state, db, sourceId) >= cond.selfLevelAtLeast;
  if ('soulInReserve' in cond) return owner.reserve.some((id) => state.cores[id]!.isSoul);
  // เทียบกับ usableCores ใน effects.ts (ผู้เล่นรายงาน 86.13.0: โซลคอร์บนเน็กซัสใช้จ่ายไม่ได้)
  if ('soulPayable' in cond) return [...owner.reserve, ...[...ownField(state, card.owner), ...waitingOf(state, card.owner)].flatMap((id) => state.cards[id]!.cores)].some((id) => state.cores[id]!.isSoul);
  if ('soulInTrash' in cond) return owner.trashCores.some((id) => state.cores[id]!.isSoul);
  if ('handHas' in cond) {
    if (!db) return false;
    // ปกติไม่นับการ์ดที่วางแสดงนอกมือ · withShown = "ในมือ/นอกมือ"
    const pool = cond.handHas.withShown ? owner.hand : handCards(state, card.owner);
    const f = withTeamOf(state, db, cond.handHas, sourceId);
    return pool.filter((id) => matchesFilter(state, db, id, f)).length >= (cond.count ?? 1);
  }
  if ('catalyzed' in cond) return catalyzed;
  // BS29: ตรวจจากเอฟเฟกต์ในคิว (holds ใน effects.ts)
  if ('burstFromHand' in cond) return false;
  if ('selfCoresAtLeast' in cond) return card.cores.length >= cond.selfCoresAtLeast;
  if ('handAtLeast' in cond) return handCards(state, card.owner).length >= cond.handAtLeast;
  if ('outsideHas' in cond) return !!db && outsideCount(state, db, card.owner, cond.outsideHas) > 0;
  if ('reserveTrashCoresAtLeast' in cond) return state.players[card.owner].reserve.length + state.players[card.owner].trashCores.length >= cond.reserveTrashCoresAtLeast;
  if ('reserveAtLeast' in cond) return state.players[card.owner].reserve.filter((c) => !cond.normalOnly || !state.cores[c]?.isSoul).length >= cond.reserveAtLeast;
  if ('opponentReserveAtLeast' in cond) return state.players[card.owner === 'p1' ? 'p2' : 'p1'].reserve.length >= cond.opponentReserveAtLeast;
  if ('deckAtLeast' in cond) return owner.deck.length >= cond.deckAtLeast;
  if ('opponentDeckAtLeast' in cond) return allZones(state, card.owner === 'p1' ? 'p2' : 'p1').reduce((n, z) => n + z.deck.length, 0) >= cond.opponentDeckAtLeast;
  if ('selfAttacking' in cond) return state.battle?.attackerId === sourceId;
  if ('selfExhausted' in cond) return card.state === 'exhausted';
  if ('selfHasSymbol' in cond) return !!db && hostHasSymbol(db.get(card.cardNo), cond.selfHasSymbol, { state, db, hostId: sourceId });
  if ('selfOnField' in cond) return state.players[card.owner].field.includes(sourceId);
  if ('oppTurn' in cond) return state.turnPlayer !== card.owner;
  if ('noLifeDamageThisTurn' in cond) return !(state.lifeDamagedThisTurn ?? []).includes(card.owner);
  if ('directAttack' in cond) return !!state.battle?.direct;
  if ('battleUTriggerHit' in cond) return !!state.battle && state.battle.attackerId === sourceId && !!state.battle.uTriggerHit;
  if ('selfInBattle' in cond) return !!state.battle && (state.battle.attackerId === sourceId || state.battle.blockers.includes(sourceId));
  if ('battleBlockedBy' in cond) {
    const b = state.battle;
    return !!b && !!db && b.blockers.some((x) => !!state.cards[x] && matchesFilter(state, db, x, cond.battleBlockedBy));
  }
  if ('battleOpponentUltimate' in cond) {
    const b = state.battle;
    if (!b || !db) return false;
    const me = state.cards[sourceId]!.owner;
    return [b.attackerId, ...b.blockers].some((x) => state.cards[x] && state.cards[x]!.owner !== me && db.get(state.cards[x]!.cardNo).type === 'ultimate');
  }
  if ('battleDestroyedOnly' in cond) {
    const b = state.battle;
    if (!b || !db) return false;
    const me = state.cards[sourceId]!.owner;
    const victims = (b.bpDestroyed ?? []).filter((x) => state.cards[x] && state.cards[x]!.owner !== me);
    return victims.length > 0 && victims.every((x) => matchesFilter(state, db, x, cond.battleDestroyedOnly));
  }
  if ('battleBlocker' in cond) {
    const b = state.battle;
    return !!b && !!db && b.blockers.some((x) => state.cards[x] && matchesFilter(state, db, x, cond.battleBlocker));
  }
  // กติกา 16 ข้อ 2: ระหว่าง Seal = โซลคอร์ของเราอยู่ในไลฟ์ของเรา
  if ('dateBetween' in cond) {
    const d = state.config.date;
    const [from, to] = cond.dateBetween;
    return d !== undefined && (from <= to ? d >= from && d <= to : d >= from || d <= to);
  }
  if ('sealed' in cond) return isSealed(state, state.cards[sourceId]?.owner ?? 'p1');
  // SD33 Run The Distance: ถูกป้องกันโดยตัวที่ผู้โจมตีเลือกระบุ
  if ('blockedByDesignated' in cond) {
    const b = state.battle;
    return !!b && b.blockers.some((x) => (b.designated ?? []).includes(x));
  }
  if ('attackerOnField' in cond) {
    const b = state.battle;
    const atk = b && state.cards[b.attackerId];
    return !!atk && state.players[atk.owner].field.includes(atk.id);
  }
  if ('battleAttacker' in cond) {
    const b = state.battle;
    return !!b && !!db && !!state.cards[b.attackerId] && matchesFilter(state, db, b.attackerId, cond.battleAttacker);
  }
  if ('imagineBoth' in cond) {
    const me = state.cards[sourceId]?.owner;
    return !!me && Object.values(state.cards).some((c) => c.owner === me && !!c.imagine?.right && !!c.imagine?.left && state.players[me].field.includes(c.imagine.right) && state.players[me].field.includes(c.imagine.left));
  }
  if ('selfAdvented' in cond) return !!state.cards[sourceId]?.advented?.length;
  if ('ownSoulGone' in cond) {
    const me = state.cards[sourceId]?.owner;
    return !!me && !Object.values(state.cores).some((c) => c.owner === me && c.isSoul);
  }
  if ('doubleDrive' in cond) {
    const fams = Array.isArray(cond.doubleDrive) ? cond.doubleDrive : [cond.doubleDrive];
    if (!db) return false;
    const src = state.cards[sourceId];
    if (!src) return false;
    const ims = isImagine(db.get(src.cardNo)) ? [sourceId] : src.braves.filter((b) => isImagine(db.get(state.cards[b]!.cardNo)));
    return ims.some((b) => {
      const im = state.cards[b]!.imagine;
      return !!im?.right && !!im.left && [im.right, im.left].every((h) => !!state.cards[h] && state.players[state.cards[h]!.owner].field.includes(h) && cardFamilies(state, db, h).some((f) => fams.includes(f)));
    });
  }
  if ('distinctAlliesAtLeast' in cond) {
    const me = state.cards[sourceId]?.owner;
    if (!me || !db) return false;
    const names = new Set(state.players[me].field.filter((id) => matchesFilter(state, db, id, cond.distinctAlliesAtLeast.filter)).map((id) => db.get(state.cards[id]!.cardNo).name));
    return names.size >= cond.distinctAlliesAtLeast.n;
  }
  if ('selfBraveHas' in cond) return !!db && (state.cards[sourceId]?.braves ?? []).some((b) => matchesFilter(state, db, b, cond.selfBraveHas));
  if ('ownBraveHas' in cond) {
    if (!db) return false;
    const me = state.cards[sourceId]!.owner;
    return state.players[me].field.some((f) => state.cards[f]!.braves.some((b) => matchesFilter(state, db, b, cond.ownBraveHas)));
  }
  // ตรวจจาก trigger lifeLost เท่านั้น (holds ใน effects.ts)
  if ('lifeLostAtLeast' in cond || 'destroyedBy' in cond || 'depletedByThis' in cond || 'destroyedByThisMatch' in cond || 'discardedByThisMatch' in cond) return false;
  if ('attackerFamily' in cond) {
    const b = state.battle;
    if (!b || !db) return false;
    const a = state.cards[b.attackerId]!;
    return a.owner === card.owner && db.get(a.cardNo).family.includes(cond.attackerFamily);
  }
  if ('opponentHasBurst' in cond) {
    const opp = card.owner === 'p1' ? 'p2' : 'p1';
    if (!allZones(state, opp).some((z) => !!z.burst)) return false;
    // ทิ้งไม่ได้ (ทันโปโปะ) = "สามารถทิ้ง…เพื่อ…" ทำไม่ได้ทั้งสองท่อน (ผู้เล่นรายงาน 86.7.4)
    // เบิร์สกันตัวเองทั้งที่คว่ำอยู่ (แอสเคลปิโอซ REVIVAL) = ผู้ใช้ยังไม่รู้ เลือกใช้ได้ แล้วค่อยหงายให้ดู (Q6321 · ท่อนหลังรอ ifBurstDiscarded)
    const prot = cond.discardable && db ? burstProtectSource(state, db, opp) : null;
    return !prot || prot.cardId === state.players[opp].burst;
  }
  if ('opponentHandAtLeast' in cond) return handCards(state, card.owner === 'p1' ? 'p2' : 'p1').length >= cond.opponentHandAtLeast;
  if ('opponentColorsAtLeast' in cond) {
    if (!db) return false;
    const opp = state.players[card.owner === 'p1' ? 'p2' : 'p1'];
    const colors = new Set<string>();
    for (const id of opp.field) for (const c of [id, ...state.cards[id]!.braves]) for (const col of db.get(state.cards[c]!.cardNo).colors) colors.add(col);
    return colors.size >= cond.opponentColorsAtLeast;
  }
  if ('otherAllyHas' in cond) {
    if (!db) return false;
    const f = withTeamOf(state, db, cond.otherAllyHas, sourceId);
    return owner.field.some((id) => id !== sourceId && (f.types || isSpiritCard(state, db, id)) && matchesFilter(state, db, id, f));
  }
  if ('selfBravesAtLeast' in cond) return card.braves.length >= cond.selfBravesAtLeast;
  if ('firstAttackOfTurn' in cond) return isFirstAttackOfTurn(state, sourceId);
  if ('allyInBattle' in cond) {
    const b = state.battle;
    if (!b || !db) return false;
    return [b.attackerId, ...b.blockers].some((id) => state.cards[id]!.owner === card.owner && owner.field.includes(id) && matchesFilter(state, db, id, cond.allyInBattle));
  }
  if ('allyHas' in cond) {
    if (!db) return false;
    const f = withTeamOf(state, db, cond.allyHas, sourceId);
    return owner.field.some((id) => (f.types || isSpiritCard(state, db, id)) && matchesFilter(state, db, id, f));
  }
  if ('trashHas' in cond) {
    if (!db) return false;
    // 2VS2: "แทรชเรา" = แทรชของทั้งทีม (เจ้าของโปรเจกต์กำหนด)
    return teamTrash(state, card.owner).some((id) => matchesFilter(state, db, id, cond.trashHas));
  }
  if ('alliesAtLeast' in cond) {
    if (!db) return false;
    return owner.field.filter((id) => isSpiritCard(state, db, id)).length >= cond.alliesAtLeast;
  }
  if ('opponentHas' in cond) {
    if (!db) return false;
    const opp = state.players[card.owner === 'p1' ? 'p2' : 'p1'];
    const f = cond.opponentHas;
    const n = opp.field.filter(
      (id) =>
        (f.types || isSpiritCard(state, db, id)) &&
        matchesFilter(state, db, id, f) &&
        (!cond.withCores || state.cards[id]!.cores.length > 0),
    ).length;
    return n >= (cond.count ?? 1);
  }
  // ---------------- BS07
  if ('songsAtLeast' in cond) return (owner.songs ?? []).length >= cond.songsAtLeast;
  if ('alliesDistinctNamesAtLeast' in cond && db) {
    const names = new Set(owner.field.filter((id) => isSpiritCard(state, db, id) && matchesFilter(state, db, id, cond.alliesDistinctNamesAtLeast.filter)).map((id) => db.get(state.cards[id]!.cardNo).name));
    return names.size >= cond.alliesDistinctNamesAtLeast.count;
  }
  if ('alliesDistinctTeamsAtLeast' in cond && db) return distinctTeamAllies(state, db, card.owner) >= cond.alliesDistinctTeamsAtLeast;
  if ('inUnit' in cond) return !!state.battle?.unit?.includes(sourceId);
  // BSC04 ชุดซานต้า: ผู้รวมร่าง (การ์ดนี้) มีเผ่านี้ที่พิมพ์บนการ์ด
  if ('selfFamily' in cond) return !!db && db.get(card.cardNo).family.includes(cond.selfFamily);
  if ('alliesCostAtLeast' in cond) {
    if (!db) return false;
    const total = owner.field.filter((id) => isSpiritCard(state, db, id)).reduce((n, id) => n + fieldCost(state, db, id), 0);
    return total >= cond.alliesCostAtLeast;
  }
  if ('alliesMatchAtLeast' in cond) {
    if (!db) return false;
    const f = withTeamOf(state, db, cond.alliesMatchAtLeast.filter, sourceId);
    const hits = owner.field.filter((id) => !(f.notSelf && id === sourceId) && (f.types || isSpiritCard(state, db, id)) && matchesFilter(state, db, id, f));
    // BSC02: นับเฉพาะชื่อการ์ดที่ต่างกัน
    const n = cond.alliesMatchAtLeast.distinctNames ? new Set(hits.map((id) => db.get(state.cards[id]!.cardNo).name)).size : hits.length;
    return n >= cond.alliesMatchAtLeast.count;
  }
  if ('kageTargeted' in cond) return card.kageTurn === state.turn;
  // ---------------- BS09
  if ('any' in cond) return cond.any.some((c) => conditionHolds(state, sourceId, c, paidWithSoul, catalyzed, db));
  // ---------------- BS14
  if ('firstBattleOfTurn' in cond) return !!state.battle && (state.battlesThisTurn?.turn === state.turn ? state.battlesThisTurn.count : 0) <= 1;
  if ('oncePerGameFree' in cond) return !(state.usedOncePerGame ?? []).includes(`${card.owner}:${cond.oncePerGameFree}`);
  if ('drawStepReplaced' in cond) return (state.drawStepReplaced?.length ?? 0) > 0;
  if ('trashAtLeast' in cond) return teamTrash(state, card.owner).length >= cond.trashAtLeast;
  // ---------------- BS10
  if ('ownGemColor' in cond) return !!db && ownGemColors(state, db, card.owner).has(cond.ownGemColor);
  if ('trashCoreAtLeast' in cond) return allZones(state, card.owner).flatMap((z) => z.trashCores).filter((c) => !state.cores[c]!.isSoul).length >= cond.trashCoreAtLeast;
  // ---------------- BS11
  // ---------------- BS12
  // 2VS2: "มีเบิร์สของเราเซ็ทอยู่" นับเบิร์สของทั้งทีม (เจ้าของโปรเจกต์กำหนด)
  if ('ownBurstSet' in cond) return allZones(state, card.owner).some((z) => z.burst !== null && z.burst !== undefined);
  if ('selfUnderAtLeast' in cond) return (card.under?.length ?? 0) >= cond.selfUnderAtLeast;
  if ('firstBlockOfTurn' in cond) return (state.blocksThisTurn?.turn === state.turn ? (state.blocksThisTurn[card.owner] ?? 0) : 0) <= 1;
  if ('battleRole' in cond) {
    const b = state.battle;
    if (!b) return false;
    const host = state.players[card.owner].field.includes(sourceId) ? sourceId : (state.players[card.owner].field.find((id) => state.cards[id]!.braves.includes(sourceId)) ?? sourceId);
    return cond.battleRole === 'attacker' ? b.attackerId === host && b.blockers.length > 0 : b.blockers.includes(host);
  }
  if ('battleOpponentHas' in cond) {
    const b = state.battle;
    if (!b || !db) return false;
    const host = state.players[card.owner].field.includes(sourceId) ? sourceId : (state.players[card.owner].field.find((id) => state.cards[id]!.braves.includes(sourceId)) ?? sourceId);
    const foes = b.attackerId === host ? b.blockers : b.blockers.includes(host) ? [b.attackerId] : [];
    return foes.some((id) => !!state.cards[id] && !b.left?.includes(id) && matchesFilter(state, db, id, cond.battleOpponentHas));
  }
  if ('oppBurstSet' in cond) return allZones(state, card.owner === 'p1' ? 'p2' : 'p1').some((z) => z.burst !== null && z.burst !== undefined);
  // ---------------- BS13
  if ('rush' in cond) {
    if (!db) return false;
    // มิดไนท์-ซัน: [รวมร่าง] Rush ไม่สนเงื่อนไข
    if (owner.field.includes(sourceId) && card.braves.some((b) => db.get(state.cards[b]!.cardNo).abilities.some((a) => a.kind === 'rushIgnore'))) return true;
    // BS19 เมซ-ไฮดรา: เจ็มเพิ่มที่มีเงื่อนไข Rush → fieldSymbols → เงื่อนไข Rush เดิม = วนซ้ำ · ชั้นในถือว่าเงื่อนไขไม่จริง (เจ็มที่ได้จาก Rush ไม่นับเป็นเงื่อนไขของ Rush เอง)
    if (checkingRush) return false;
    checkingRush = true;
    try {
      return (fieldSymbols(state, db, card.owner)[cond.rush.color] ?? 0) >= cond.rush.count;
    } finally {
      checkingRush = false;
    }
  }
  if ('ownMainStep' in cond) return state.phase === 'main' && state.turnPlayer === card.owner;
  // ---------------- BS13 หกเทพพิสุทธิ์
  if ('trashMatchAtLeast' in cond) return !!db && teamTrash(state, card.owner).filter((id) => matchesFilter(state, db, id, cond.trashMatchAtLeast.filter)).length >= cond.trashMatchAtLeast.count;
  if ('opponentTrashAtLeast' in cond) return teamTrash(state, card.owner === 'p1' ? 'p2' : 'p1').length >= cond.opponentTrashAtLeast;
  if ('totalCoresAtLeast' in cond) {
    const onField = owner.field.reduce((n, id) => n + state.cards[id]!.cores.length, 0);
    return onField + owner.reserve.length + owner.trashCores.length >= cond.totalCoresAtLeast;
  }
  if ('ownGemsAtLeast' in cond) return !!db && (fieldSymbols(state, db, card.owner)[cond.ownGemsAtLeast.color] ?? 0) >= cond.ownGemsAtLeast.count;
  if ('assaultAlt' in cond) return !!db && state.phase === 'attack' && state.turnPlayer === card.owner && staticSources(state, db, [card.owner], 'assaultTrashNexus').length > 0;
  if ('onlyGemColor' in cond) {
    if (!db) return false;
    const colors = ownGemColors(state, db, card.owner);
    return colors.size === 1 && colors.has(cond.onlyGemColor);
  }
  // ตรวจได้เฉพาะตอนประมวลผลเอฟเฟกต์ในคิว (ดู holds ใน effects.ts)
  if ('subjectIs' in cond || 'chosenIs' in cond || 'lifeLostByOpponentEffect' in cond) return false;
  if ('allyColorsAtLeast' in cond) return !!db && new Set(state.players[card.owner].field.filter((id) => isSpiritCard(state, db, id)).flatMap((id) => cardColors(state, db, id))).size >= cond.allyColorsAtLeast;
  if ('gameNotRestarted' in cond) return !state.restartUsed && !state.restartNow;
  if ('ownSpiritOfEachColor' in cond) {
    if (!db) return false;
    const COLORS = ['red', 'purple', 'green', 'white', 'yellow', 'blue'];
    const spirits = state.players[card.owner].field.filter((id) => isSpiritCard(state, db, id)).map((id) => cardColors(state, db, id) as string[]);
    // จับคู่สีกับสปิริตคนละตัว (ไล่ทีละสี ลองทุกตัวที่ยังว่าง)
    const used = new Set<number>();
    const fit = (i: number): boolean => i >= COLORS.length || spirits.some((cs, k) => !used.has(k) && cs.includes(COLORS[i]!) && (used.add(k), fit(i + 1) || (used.delete(k), false)));
    return fit(0);
  }
  if ('ownGemColorsAtLeast' in cond) return !!db && gemColorCount(state, db, card.owner) >= cond.ownGemColorsAtLeast;
  if ('selfIs' in cond) return !!db && matchesFilter(state, db, sourceId, cond.selfIs);
  if ('usedFewerThan' in cond) {
    const k = onceKey(state, db, sourceId, cond.usedFewerThan.key);
    return (state.usedOncePerTurn ?? []).filter((x) => x === k).length < cond.usedFewerThan.max;
  }
  if ('onceFree' in cond) return !(state.usedOncePerTurn ?? []).includes(onceKey(state, db, sourceId, cond.onceFree));
  // ตรวจได้เฉพาะตอนประมวลผลเอฟเฟกต์ในคิว (ดู holds ใน effects.ts)
  if ('paidOriginalCost' in cond || 'summonedByOnStage' in cond || 'summonedBy' in cond || 'summonedBySummonBolt' in cond || 'summonBoltAfterBattleLoss' in cond || 'summonBoltCandidate' in cond || 'uTriggerHitsAtLeast' in cond) return false;
  if ('catalyzable' in cond) {
    if (!card.cores.some((id) => state.cores[id]!.isSoul) || !db) return false;
    // 2VS2: Catalyze สั่งใช้เบิร์สของเพื่อนร่วมทีมได้ (เจ้าของโปรเจกต์กำหนด)
    return allZones(state, card.owner).some((z) => {
      if (!z.burst) return false;
      const def = db.get(state.cards[z.burst]!.cardNo);
      return (cond.catalyzable === 'any' || def.colors.includes(cond.catalyzable)) && def.abilities.some((a) => a.kind === 'burst' && a.soul);
    });
  }
  return paidWithSoul;
}

/**
 * BP ปัจจุบันบนสนาม = BP ตามเลเวล + BP+ ในเทิร์นนี้ + BP+ ถาวรจากการ์ดของเจ้าของ
 */
/** BS25 ยอร์มุนกันด์: BP บนการ์ดของอัลติเมทที่ Lv นี้ถูกกำหนดเป็นค่านี้ (ไม่มี = null) */
function ultimateBpSetFor(state: GameState, db: CardDatabase, level: number): number | null {
  let out: number | null = null;
  for (const src of staticSources(state, db, ['p1', 'p2'], 'ultimateBpSet')) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'ultimateBpSet' && x.source === src.source);
    if (a?.kind !== 'ultimateBpSet' || !a.ultLevels.includes(level)) continue;
    out = out === null ? a.amount : Math.min(out, a.amount);
  }
  return out;
}

let checkingBpAsSelf = false;
/** กันวนซ้ำ: BP+ เท่า BP ของการ์ดอื่น (battleBpFrom) */
let bpFromDepth = 0;
function bpAsSelfSource(state: GameState, db: CardDatabase, cardId: string): string | null {
  if (checkingBpAsSelf) return null;
  const owner = state.cards[cardId]!.owner;
  if (!state.players[owner].field.includes(cardId)) return null;
  for (const id of state.players[owner].field) {
    if (id === cardId) continue;
    const abs = db.get(state.cards[id]!.cardNo).abilities;
    if (!abs.some((a) => a.kind === 'alliesBpAsSelf')) continue;
    checkingBpAsSelf = true;
    try {
      if (effectsNegated(state, db, id)) continue;
      const lv = cardLevel(state, db, id);
      if (abs.some((a) => a.kind === 'alliesBpAsSelf' && a.levels.includes(lv) && matchesFilter(state, db, cardId, a.filter))) return id;
    } finally {
      checkingBpAsSelf = false;
    }
  }
  return null;
}

function currentBpRaw(state: GameState, db: CardDatabase, cardId: string): number {
  const card = state.cards[cardId]!;
  const def = db.get(card.cardNo);
  // แพนเจีย: เน็กซัสที่ถือว่าเป็นสปิริต = BP ตามความสามารถ + BP ที่ได้รับ
  const nexusSp = def.type === 'nexus' ? nexusSpiritOf(state, db, cardId) : null;
  if (!isSpiritLike(def) && !nexusSp) return 0;
  const ownLevel = cardLevel(state, db, cardId);
  // BS11 ฮะจิริว: BP (ที่พิมพ์ตามเลเวล) เหมือนฮะจิริว
  const copy = statCopySource(state, db, cardId);
  const baseDef = copy ? db.get(state.cards[copy]!.cardNo) : def;
  // BS15 ไนท์อีเกิล: สปิริตร่างแยก BP ของ Lv1 ถือว่าเป็น N
  const cloneBase = card.cardNo === 'SMP-BUNSHIN' && ownLevel === 1 ? cloneBpFor(state, db, card.owner) : null;
  // BS17 ไนท์ไอบิส: ร่างแยกซ้อน = BP ถือว่าเป็น N ในการต่อสู้นี้
  // BS23 สกอร์-สเปียร์: เบรฟที่อยู่เดี่ยว BP Lv1 ถือว่าเป็น N
  const braveStats = ownLevel === 1 ? braveSpiritStatsOf(state, db, cardId) : null;
  // BS25 ยอร์มุนกันด์: อัลติเมททุกตัว BP ของ Lv3/4/5 เป็น 1000
  const ultSet = def.type === 'ultimate' ? ultimateBpSetFor(state, db, ownLevel) : null;
  // BS23 มหาจักรกลราชองครักษ์ ISS: BP ตามเลเวล = BP ของ ISS (รวม "ผู้รวมร่าง BP+" ของ ISS · Q4532)
  const asSelf = bpAsSelfSource(state, db, cardId);
  let bp = (card.battleStack?.bp ?? nexusSp?.bp ?? cloneBase ?? braveStats?.bp ?? ultSet ?? (asSelf ? currentBp(state, db, asSelf) : undefined) ?? baseDef.levels.find((l) => l.level === ownLevel)?.bp ?? 0) + card.turnBp + (card.battleBp ?? 0);
  // PX13 วัลฮาแลนซ์-เลโอ: BP+ เท่า BP ปัจจุบันของตัวที่เสื่อมสภาพไป (ตัวนั้นออกจากสนาม = ไม่ได้)
  for (const w of card.battleBpBy ?? []) if (whileSourceActive(state, db, w.by)) bp += w.amount;
  if (card.battleBpFrom?.length && !bpFromDepth) {
    bpFromDepth++;
    try {
      for (const id of card.battleBpFrom) if (id !== cardId && state.cards[id] && state.players[state.cards[id]!.owner].field.includes(id)) bp += Math.max(0, currentBp(state, db, id));
    } finally {
      bpFromDepth--;
    }
  }
  // "ในเทิร์นนี้ สปิริตเราทั้งหมด BP+": รวมตัวที่ลงสนามหลังเอฟเฟกต์ทำงาน
  for (const b of state.turnBuffs ?? []) {
    if (b.player !== card.owner || b.turn !== state.turn) continue;
    if (!(def.type === 'spirit' || def.type === 'brave' || !!nexusSp || (b.opp && def.type === 'ultimate'))) continue;
    if ((b.filter && !matchesFilter(state, db, cardId, b.filter)) || namedOnlyBlocker(state, db, b.sourceId, cardId)) continue;
    // "ในเทิร์นนี้ ทั้งหมดของคู่แข่ง BP-" (เอแคลร์-ชิฟฟอน / เยลโล่ซัน ฯลฯ): ตัวที่ไม่รับผลเอฟเฟกต์ของการ์ดต้นเหตุ (Shield) ไม่โดน
    if (b.opp && b.sourceId && turnDebuffBlocked(state, db, b.sourceId, cardId)) continue;
    // P13 แฮมเมอร์เบรก: เอฟเฟกต์ BP+ ของฝ่ายนี้ไม่ทำงานในเทิร์นนี้
    if (b.amount > 0 && state.noBpPlus?.turn === state.turn && state.noBpPlus.player === card.owner) continue;
    bp += b.amount;
  }
  // เอฟเฟกต์ติดตัวที่ Brave ให้ผู้รวมร่าง
  if (!braveBpZeroFor(state, db, card.owner, cardId)) for (const b of card.braves) bp += braveBpFor(state, db, b, cardId);
  // BS11 ฮะจิริว: BP+ ที่เบรฟให้ฮะจิริวก็ก๊อปปี้ด้วย (เหมือนเจ็ม: เจ้าของโปรเจกต์กำหนด)
  if (copy) for (const b of state.cards[copy]!.braves) bp += db.get(state.cards[b]!.cardNo).braveCondition?.bp ?? 0;
  const ownerP = state.players[card.owner];
  // การ์ดบนสนาม + เบรฟที่รวมร่างอยู่ (ความสามารถที่ผู้รวมร่างได้รับ: "สปิริตนี้" = ผู้รวมร่าง)
  const sources = ownerP.field.flatMap((f) => [{ srcId: f, holder: f }, ...grantSources(state, f).map((b) => ({ srcId: b, holder: f }))]);
  /** staticBp.noStack ("เอฟเฟกต์นี้ไม่ซ้อนกัน"): การ์ดชื่อเดียวกัน บรรทัดเดียวกัน ให้ผลครั้งเดียว */
  const stacked = new Set<string>();
  for (const { srcId, holder } of sources) {
    const src = state.cards[srcId]!;
    const srcDef = db.get(src.cardNo);
    const isBrave = srcId !== holder;
    const level = isBrave ? 0 : cardLevel(state, db, srcId);
    if (effectsNegated(state, db, holder)) continue;
    // ทาเคะนาชิ ฟอร์เทรส: BP+ ถาวรจากการ์ดอื่นที่ไม่ใช่ชื่อที่ยกเว้น ไม่มีผล
    if (holder !== cardId && namedOnlyBlocker(state, db, srcId, cardId)) continue;
    for (const ab of srcDef.abilities) {
      if (ab.kind !== 'staticBp') continue;
      if (isBrave ? !ab.granted : ab.granted || !ab.levels.includes(level)) continue;
      if (timingLocked(state, db, srcId, ab)) continue;
      if (!conditionHolds(state, holder, ab.if, false, false, db)) continue;
      const scope = ab.scope;
      const isSpirit = def.type === 'spirit' || def.type === 'brave' || !!nexusSp;
      const applies =
        'self' in scope
          ? holder === cardId
          : 'ownFamily' in scope
            ? (def.type === 'spirit' || !!nexusSp) && cardFamilies(state, db, cardId).includes(scope.ownFamily)
            : 'ownNamed' in scope
              ? isSpirit && nameHas(def, scope.ownNamed)
              : 'own' in scope
                ? (isSpirit || (def.type === 'ultimate' && !!scope.own.types?.includes('ultimate'))) && matchesFilter(state, db, cardId, scope.own)
                : 'sameTeam' in scope
                  ? isSpirit && (holder === cardId || shareTeam(db.get(state.cards[holder]!.cardNo), def))
                  : isSpirit &&
                    (!scope.ownSpirits.color || cardColors(state, db, cardId).includes(scope.ownSpirits.color)) &&
                    (!scope.ownSpirits.family || (nexusSp?.families ?? def.family).includes(scope.ownSpirits.family)) &&
                    (!scope.ownSpirits.soul || card.cores.some((x) => state.cores[x]!.isSoul));
      const perAllies = ab.perAllies ? countAllies(state, db, card.owner, ab.perAllies, ownerP.field) : 1;
      const perGem = ab.perGemColors ? gemColorCount(state, db, card.owner) : 1;
      // BS28 บาราตะ: ต่อการ์ดนอกมือของเจ้าของความสามารถ
      const perOut = (ab.perOutside ? outsideCount(state, db, state.cards[holder]!.owner, ab.perOutside) : 1) * (ab.perHand ? state.players[state.cards[holder]!.owner].hand.filter((h) => !(state.shownCards ?? []).includes(h)).length : 1);
      // BS14 เดสเปราโด: ต่อคอร์ 1 เม็ดในรีเสิร์ฟ/แทรชของคู่แข่ง
      const perPile = ab.perOpponentPileCores ? allZones(state, card.owner === 'p1' ? 'p2' : 'p1').reduce((n, z) => n + z.reserve.length + z.trashCores.length, 0) : 1;
      if (applies && ab.noStack) {
        const key = `${srcDef.name}:${ab.source}`;
        if (stacked.has(key)) continue;
        stacked.add(key);
      }
      if (applies && ab.amount > 0 && state.noBpPlus?.turn === state.turn && state.noBpPlus.player === card.owner) continue;
      if (applies) bp += ab.amount * (ab.perSongs ? (ownerP.songs ?? []).length : 1) * perAllies * perGem * perPile * perOut * (ab.perTargetCores ? card.cores.length : 1);
    }
  }
  // BS10 สวนลอยฟ้า Lv2: แอทแท็คสเต็ป สปิริตของคู่แข่งที่ต่อสู้อยู่ BP-N
  if (state.phase === 'attack' && state.battle && (state.battle.attackerId === cardId || state.battle.blockers.includes(cardId)) && (def.type === 'spirit' || def.type === 'brave' || !!nexusSp)) {
    for (const src of staticSources(state, db, [card.owner === 'p1' ? 'p2' : 'p1'], 'oppBattleBp')) {
      const ab = db.get(state.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'oppBattleBp' && a.source === src.source);
      // ไม่รับผลเอฟเฟกต์ของการ์ดนั้น (ทาเคะนาชิ ฟอร์เทรส / Ultra Shield ฯลฯ) = ไม่โดน (ผู้เล่นรายงาน 86.7.2)
      if (ab?.kind === 'oppBattleBp' && !effectBlocked(state, db, src.cardId, cardId)) bp += ab.amount;
    }
  }
  // BS30 เชดาร์: การ์ดของฝ่ายนี้ที่ต่อสู้อยู่ BP-N ในการต่อสู้นี้
  if (state.battle?.foeDebuff && (state.battle.attackerId === cardId || state.battle.blockers.includes(cardId))) {
    for (const d of state.battle.foeDebuff) if (d.player === card.owner) bp -= d.amount;
  }
  // BS13 เอล-ราฟิล: สปิริต/อัลติเมทของคู่แข่งทั้งหมดกลายเป็น BP0
  if (opponentBpZeroSource(state, db, cardId)) return 0;
  return Math.max(0, bp);
}

/**
 * BS30 จูปิเตอร์เซเบอร์ [รวมร่าง]: อัลติเมทของเราที่ไม่ได้รวมร่าง ใช้เอฟเฟกต์ [รวมร่าง] ของตัวเองได้
 * = ถือว่าเงื่อนไข selfBraved เป็นจริง (เบรฟที่มี ultimatesAsBraved รวมร่างอยู่กับการ์ดของเราบนสนาม และผู้รวมร่างไม่ถูกลบล้าง)
 */
let checkingAsBraved = false;
export function asBravedUltimate(state: GameState, db: CardDatabase, cardId: string): boolean {
  const card = state.cards[cardId];
  if (!card || checkingAsBraved || card.braves.length > 0 || db.get(card.cardNo).type !== 'ultimate') return false;
  const field = state.players[card.owner].field;
  if (!field.includes(cardId)) return false;
  checkingAsBraved = true;
  try {
    return field.some(
      (id) =>
        state.cards[id]!.braves.some((b) => db.get(state.cards[b]!.cardNo).abilities.some((a) => a.kind === 'ultimatesAsBraved')) && !effectsNegated(state, db, id),
    );
  } finally {
    checkingAsBraved = false;
  }
}

/** การ์ดตรงตัวกรองหรือไม่ (maxBp ใช้ BP ปัจจุบันบนสนาม) */
/** คอสต์ของการ์ดบนสนาม (คอสต์ที่พิมพ์ + เอฟเฟกต์ "คอสต์ +N" ของการ์ดฝ่ายเดียวกัน) การ์ดนอกสนาม = คอสต์ที่พิมพ์ */
/** SD24 แอนติโกนอส: เบรฟทั้งหมดของสปิริตรวมร่างของผู้เล่นทุกคนถือว่ามีคอสต์ 0 */
let checkingBravesZero = false;
function bravesCostZero(state: GameState, db: CardDatabase): boolean {
  if (checkingBravesZero) return false;
  const has = (p: PlayerId) => state.players[p].field.some((id) => db.get(state.cards[id]!.cardNo).abilities.some((a) => a.kind === 'bravesCostZero'));
  if (!has('p1') && !has('p2')) return false;
  checkingBravesZero = true;
  try {
    return staticSources(state, db, ['p1', 'p2'], 'bravesCostZero').length > 0;
  } finally {
    checkingBravesZero = false;
  }
}

export function fieldCost(state: GameState, db: CardDatabase, cardId: string, ignoreBraveCost = false, out?: (StaticSource & { amount: number })[]): number {
  const card = state.cards[cardId]!;
  const def = db.get(card.cardNo);
  const owner = state.players[card.owner];
  if (!owner.field.includes(cardId)) return def.cost;
  // BS17 ไนท์ไอบิส: ร่างแยกซ้อน = คอสต์ถือว่าเป็น N ในการต่อสู้นี้ · BS23 สกอร์-สเปียร์: เบรฟที่อยู่เดี่ยวถือว่ามีคอสต์ N
  let cost = card.battleStack?.cost ?? braveSpiritStatsOf(state, db, cardId)?.cost ?? nexusSpiritOf(state, db, cardId)?.cost ?? def.cost;
  // สปิริตที่รวมร่างกับ Brave: คอสต์ = คอสต์สปิริต + คอสต์ Brave
  if (!ignoreBraveCost && !(card.braves.length > 0 && (bravesCostZero(state, db) || braveCostZeroFor(state, card.owner)))) for (const b of card.braves) cost += braveFieldCost(db, state.cards[b]!.cardNo, card.cardNo);
  // ระหว่างคำนวณ Lv คอสต์ +N: ไม่นับ "คอสต์ +N" ที่ต้องใช้เลเวล (กันวนไม่จบ)
  if (levelBoostDepth > 0) return cost;
  // BS16 อาพาโท: "ถือว่ามีคอสต์ N" (แทนคอสต์บนการ์ด)
  for (const id of owner.field) {
    if (effectsNegated(state, db, id)) continue;
    const level = cardLevel(state, db, id);
    for (const ab of db.get(state.cards[id]!.cardNo).abilities) {
      if (ab.kind !== 'allyCostSet' || !ab.levels.includes(level)) continue;
      if (!conditionHolds(state, id, ab.if, false, false, db) || !matchesFilter(state, db, cardId, ab.filter)) continue;
      cost = ab.total ? ab.cost : ab.cost + (cost - def.cost);
    }
  }
  // BS27 เซเว่นธ์ฟอร์ซ: ในเทิร์นนี้ถือว่ามีคอสต์ N
  for (const t of state.turnCostSets ?? []) if (t.cardId === cardId && t.turn === state.turn) cost = t.cost + (cost - def.cost);
  for (const id of owner.field) {
    if (effectsNegated(state, db, id)) continue;
    const level = cardLevel(state, db, id);
    for (const ab of db.get(state.cards[id]!.cardNo).abilities) {
      if (ab.kind !== 'costBoost' || ab.granted || !ab.levels.includes(level)) continue;
      if (ab.selfOnly && id !== cardId) continue;
      // (costBoost ของการ์ดบนสนาม)
      if (!conditionHolds(state, id, ab.if, false, false, db) || !matchesFilter(state, db, cardId, ab.filter)) continue;
      const amt = ab.amount * (ab.perAllies ? countAllies(state, db, card.owner, ab.perAllies) : 1);
      if (amt === 0) continue;
      cost += amt;
      out?.push({ cardId: id, source: ab.source, amount: amt });
    }
    // BS30 จูปิเตอร์เซเบอร์: costBoost [รวมร่าง] ของเบรฟที่รวมร่างอยู่
    for (const b of state.cards[id]!.braves) {
      for (const ab of db.get(state.cards[b]!.cardNo).abilities) {
        if (ab.kind !== 'costBoost' || !ab.granted) continue;
        if (!conditionHolds(state, id, ab.if, false, false, db) || !matchesFilter(state, db, cardId, ab.filter)) continue;
        cost += ab.amount;
        out?.push({ cardId: b, source: ab.source, amount: ab.amount });
      }
    }
  }
  // BS26 ชิโรคาบุโตะ: คอสต์ของการ์ดเรา ± จากความสามารถของคู่แข่ง
  for (const id of state.players[card.owner === 'p1' ? 'p2' : 'p1'].field) {
    if (!db.get(state.cards[id]!.cardNo).abilities.some((a) => a.kind === 'opponentCostBoost') || effectsNegated(state, db, id)) continue;
    const level = cardLevel(state, db, id);
    for (const ab of db.get(state.cards[id]!.cardNo).abilities) {
      if (ab.kind !== 'opponentCostBoost' || !ab.levels.includes(level)) continue;
      if (!conditionHolds(state, id, ab.if, false, false, db) || !matchesFilter(state, db, cardId, ab.filter)) continue;
      const amt = ab.amount * (ab.perUnder ? (card.under?.length ?? 0) : 1) * (ab.perAllies ? countAllies(state, db, state.cards[id]!.owner, ab.perAllies) : 1);
      if (amt === 0) continue;
      cost += amt;
      out?.push({ cardId: id, source: ab.source, amount: amt });
    }
  }
  // BS16 โบนเซเบอร์ไทเกอร์: ในเทิร์นนี้ คอสต์ +N
  for (const t of state.turnCostBoosts ?? []) if (t.player === card.owner && t.turn === state.turn && matchesFilter(state, db, cardId, t.filter)) cost += t.amount;
  // BS27 ชีดัส: ตัวที่โจมตี (ครั้งถัดไป) คอสต์ +N ในเทิร์นนี้
  for (const t of state.cardCostBoosts ?? []) if (t.cardId === cardId && t.turn === state.turn) cost += t.amount;
  return cost;
}

/** คอสต์ของเบรฟที่รวมร่างอยู่ (BS12 โอคุริดาระ: "[รวมร่าง] เบรฟนี้ถือว่ามีคอสต์ 2") */
export function braveFieldCost(db: CardDatabase, cardNo: string, hostCardNo?: string): number {
  const def = db.get(cardNo);
  const as = def.abilities.find((a) => a.kind === 'braveCostAs');
  // SD28 ไกอาโนะโฮโกะ: ผู้รวมร่างมี XU Trigger = ไม่ถือว่าคอสต์ 0
  if (as?.kind === 'braveCostAs' && as.unlessHostText && hostCardNo && textHas(db.get(hostCardNo), as.unlessHostText)) return def.cost;
  return as?.kind === 'braveCostAs' ? as.cost : def.cost;
}

/** การ์ดที่ทำให้คอสต์บนสนามของการ์ดนี้เปลี่ยน ("เน็กซัสของเราทั้งหมดคอสต์ +2" มิซึมาตะโอโรจิ) พร้อมจำนวน */
export function costBoostSources(state: GameState, db: CardDatabase, cardId: string): (StaticSource & { amount: number })[] {
  const out: (StaticSource & { amount: number })[] = [];
  fieldCost(state, db, cardId, false, out);
  return out;
}

export function matchesFilter(state: GameState, db: CardDatabase, cardId: string, filter: CardFilter): boolean {
  const def = db.get(state.cards[cardId]!.cardNo);
  // การ์ดในแทรช: ใช้คอสต์ในแทรช ("การ์ดนี้ในแทรชถือว่ามีคอสต์ N": นาราคุ ↔ คุรามะ "คอสต์ไม่เกิน 4 ในแทรช")
  const zones = ownerZones(state, cardId);
  const inTrash = zones.trashCards.includes(cardId);
  // BS25 ฟัลชิออน: การ์ดในเด็ค "ถือว่ามีคอสต์ N" (handCostSet.deck)
  const inDeck = !inTrash && zones.deck.includes(cardId);
  const costOf = () => (inTrash || inDeck ? baseCost(state, db, cardId) : fieldCost(state, db, cardId, !!filter.ignoreBraveCost));
  if (filter.onlyIds && !filter.onlyIds.includes(cardId)) return false;
  // "การ์ดสปิริตนี้ ถือว่าเป็นการ์ดเมจิคด้วย" (ยูคิเกิร์ล / โบคุโบคุ)
  if (
    filter.types &&
    // แพนเจีย: เน็กซัสที่ถือว่าเป็นสปิริต = ประเภทสปิริต (ไม่ใช่เน็กซัสแล้ว)
    !filter.types.includes(def.type === 'nexus' && nexusSpiritOf(state, db, cardId) ? 'spirit' : def.type) &&
    // เบรฟที่อยู่เดี่ยวบนสนาม = สปิริต (กติกา 03/04) · สคริปต์ส่วนใหญ่เขียน types ['spirit'] = เคยเล็ง/นับเบรฟเดี่ยวไม่ได้
    // (Forum 2026-12-23: มังกรศรชัย เบียวฮะ ทำลายฟีนิกซ์-แคนนอนที่อยู่เดี่ยวไม่ได้) · ในมือ/แทรช/เด็ค การ์ดเบรฟไม่ใช่การ์ดสปิริต
    !(def.type === 'brave' && filter.types.includes('spirit') && state.players[state.cards[cardId]!.owner].field.includes(cardId)) &&
    !(filter.types.includes('magic') && def.abilities.some((a) => a.kind === 'alsoMagic')) &&
    // BS24 อัลติเมท บีฮีมอธ: ในมือถือว่าเป็นการ์ดสปิริตด้วย
    !(filter.types.includes('spirit') && def.abilities.some((a) => a.kind === 'alsoSpiritInHand' && !a.summonBoltOnly) && ownerZones(state, cardId).hand.includes(cardId))
  )
    return false;
  // เผ่า (รวมเผ่าที่ได้รับ: โอโทโนะซามะ)
  const fam = filter.family || filter.families || filter.notFamilies ? cardFamilies(state, db, cardId) : def.family;
  if (filter.family && !fam.includes(filter.family)) return false;
  if (filter.families && !filter.families.some((f) => fam.includes(f))) return false;
  if (filter.notFamilies && filter.notFamilies.some((f) => fam.includes(f))) return false;
  if (filter.state && state.cards[cardId]!.state !== filter.state) return false;
  if (filter.maxBp !== undefined && currentBp(state, db, cardId) > filter.maxBp) return false;
  if (filter.minCost !== undefined && costOf() < filter.minCost) return false;
  if (filter.maxCost !== undefined && costOf() > filter.maxCost) return false;
  if (filter.cost !== undefined && costOf() !== filter.cost) return false;
  if (filter.costs && !filter.costs.includes(costOf())) return false;
  if (filter.costAboveOf !== undefined && state.cards[filter.costAboveOf] && costOf() <= fieldCost(state, db, filter.costAboveOf)) return false;
  if (filter.coresAboveOf !== undefined && state.cards[filter.coresAboveOf] && state.cards[cardId]!.cores.length <= state.cards[filter.coresAboveOf]!.cores.length) return false;
  // BS23 เลเวียดัน: คอสต์เท่ากับการ์ดของฝ่ายตรงข้ามของการ์ดนี้ (= ฝ่ายผู้ใช้เอฟเฟกต์) ที่ตรงตัวกรองอย่างน้อย 1 ใบ
  if (filter.costMatchesAlly) {
    const other = state.cards[cardId]!.owner === 'p1' ? 'p2' : 'p1';
    const c = costOf();
    if (!state.players[other].field.some((id) => matchesFilter(state, db, id, filter.costMatchesAlly!) && fieldCost(state, db, id) === c)) return false;
  }
  if (filter.nameIncludes && !nameHas(def, filter.nameIncludes) && !allyNameAliasHas(state, db, cardId, filter.nameIncludes)) return false;
  if (filter.names && !filter.names.includes(def.name)) return false;
  if (filter.hasBurst && !def.burst) return false;
  // BS32 ริวกะ: การ์ดที่มีเอฟเฟกต์ Soul Burst
  if (filter.hasSoulBurst && !def.abilities.some((a) => a.kind === 'burst' && a.soul)) return false;
  if (filter.color && !cardColors(state, db, cardId).includes(filter.color)) return false;
  if (filter.colorsAny && !cardColors(state, db, cardId).some((c) => filter.colorsAny!.includes(c))) return false;
  if (filter.minBp !== undefined && currentBp(state, db, cardId) < filter.minBp) return false;
  const card = state.cards[cardId]!;
  const hasSoul = card.cores.some((id) => state.cores[id]!.isSoul);
  if (filter.soul && !hasSoul) return false;
  if (filter.noSoul && hasSoul) return false;
  if (filter.hasEvolution && !def.abilities.some((a) => a.kind === 'evolution')) return false;
  if (filter.noBurst && def.burst) return false;
  if (filter.excludeNames && filter.excludeNames.includes(def.name)) return false;
  if (filter.nameNotOnField && state.players[card.owner].field.some((id) => id !== cardId && db.get(state.cards[id]!.cardNo).name === def.name)) return false;
  if (filter.anyOf && !filter.anyOf.some((f) => matchesFilter(state, db, cardId, f))) return false;
  if (filter.maxCores !== undefined && card.cores.length > filter.maxCores) return false;
  if (filter.noBraves && card.braves.length > 0) return false;
  if (filter.hasBraves && card.braves.length === 0) return false;
  if (filter.maxLevel !== undefined && (!state.players[card.owner].field.includes(cardId) || cardLevel(state, db, cardId) > filter.maxLevel)) return false;
  if (filter.atMaxLevel && (!state.players[card.owner].field.includes(cardId) || cardLevel(state, db, cardId) !== (def.levels.at(-1)?.level ?? -1))) return false;
  // ---------------- BSC02
  if (filter.minLevel !== undefined && (!state.players[card.owner].field.includes(cardId) || cardLevel(state, db, cardId) < filter.minLevel)) return false;
  if (filter.braveNamed && !card.braves.some((b) => nameHas(db.get(state.cards[b]!.cardNo), filter.braveNamed!))) return false;
  if (filter.shownOnly && !(state.shownCards ?? []).includes(cardId)) return false;
  if (filter.minSymbols !== undefined && cardSymbolTotal(state, db, cardId) < filter.minSymbols) return false;
  // ---------------- BS26
  if (filter.maxSymbols !== undefined && cardSymbolTotal(state, db, cardId) > filter.maxSymbols) return false;
  if (filter.bravedNoSymbol && !card.braves.some((b) => symbolCount(db.get(state.cards[b]!.cardNo)) === 0)) return false;
  if (filter.hasBravedEffect && !(db.get(card.cardNo).effects as { whileBraved?: boolean }[]).some((e) => e.whileBraved)) return false;
  if (filter.bpBelowAttacker) {
    const atk = state.battle?.attackerId;
    if (!atk || !state.cards[atk] || currentBp(state, db, cardId) >= currentBp(state, db, atk)) return false;
  }
  // ---------------- BS07
  if (filter.team && !cardTeams(state, db, cardId).includes(filter.team)) return false;
  if (filter.notTeam && cardTeams(state, db, cardId).includes(filter.notTeam)) return false;
  if (filter.teamsAny && !filter.teamsAny.some((t) => cardTeams(state, db, cardId).includes(t))) return false;
  if (filter.magicType && !def.magicTypes.includes(filter.magicType)) return false;
  if (filter.hasOnStage && !def.abilities.some((a) => a.kind === 'onStage' && a.keyword)) return false;
  if (filter.hasSoloPart && !hasSoloPart(def)) return false;
  if (filter.notShown && (state.shownCards ?? []).includes(cardId)) return false;
  if (filter.excludeIds?.includes(cardId)) return false;
  if (filter.unblockableEffect && !hasUnblockableEffect(state, db, cardId)) return false;
  // ---------------- BS08
  if (
    filter.textIncludes &&
    // BS24 หอดนตรีริธมิค: สปิริตคอสต์ต่ำถือว่าไม่มี Spirit Soul (รวมที่ได้รับจากการ์ดอื่น)
    !filter.textIncludes.some((w) => (w !== 'Spirit Soul' || !spiritSoulNullSource(state, db, cardId)) && (textHas(textDefAtLevel(state, db, cardId, def, filter.textAtLevel), w) || grantedText(state, db, cardId, w) || braveGrantedText(state, db, cardId, w)))
  )
    return false;
  if (filter.noTextIncludes && filter.noTextIncludes.some((w) => textHas(def, w))) return false;
  // ---------------- BS26
  if (filter.braveFamily && !card.braves.some((b) => db.get(state.cards[b]!.cardNo).family.includes(filter.braveFamily!))) return false;
  if (filter.braveColors && !card.braves.some((b) => db.get(state.cards[b]!.cardNo).colors.some((c) => filter.braveColors!.includes(c)))) return false;
  if (filter.costIn) {
    const onFieldNow = state.players[card.owner].field.includes(cardId);
    if (!filter.costIn.includes(onFieldNow ? fieldCost(state, db, cardId) : def.cost)) return false;
  }
  if (filter.noEffectText && effectText(def).trim() !== '' && !noEffectTextByAlly(state, db, cardId)) return false;
  if (filter.hasEffectText && effectText(def).trim() === '') return false;
  if (filter.notInBattle && state.battle && (state.battle.attackerId === cardId || state.battle.blockers.includes(cardId))) return false;
  // ---------------- BS09
  if (filter.minCores !== undefined && card.cores.length < filter.minCores) return false;
  if (filter.minNormalCores !== undefined && card.cores.filter((c) => !state.cores[c]!.isSoul).length < filter.minNormalCores) return false;
  if (filter.notColors && cardColors(state, db, cardId).some((c) => filter.notColors!.includes(c))) return false;
  if (filter.minColors && cardColors(state, db, cardId).length < filter.minColors) return false;
  // ---------------- BS11
  if (filter.hasUltraShield && !hasUltraShield(state, db, cardId)) return false;
  if (filter.hasShield && !hasUltraShield(state, db, cardId) && !hasPlainShield(state, db, cardId)) return false;
  if (filter.minReductionColors !== undefined && Object.values(def.reduction).filter((v) => (v ?? 0) > 0).length < filter.minReductionColors) return false;
  if (filter.sameColorAlly) {
    const owner = state.players[state.cards[cardId]!.owner];
    const mine = cardColors(state, db, cardId);
    if (!owner.field.some((x) => x !== cardId && matchesFilter(state, db, x, filter.sameColorAlly!) && cardColors(state, db, x).some((c) => mine.includes(c)))) return false;
  }
  if (filter.inBattle && !(state.battle && (state.battle.attackerId === cardId || state.battle.blockers.includes(cardId)))) return false;
  if (filter.attacking && state.battle?.attackerId !== cardId) return false;
  // BSC04 ไดอาน่า-เฟลอร์: ต่อสู้อยู่กับการ์ดของคู่แข่งประเภทนี้
  if (filter.battlingTypes) {
    const b = state.battle;
    const foes = !b ? [] : b.attackerId === cardId ? b.blockers : b.blockers.includes(cardId) ? [b.attackerId] : [];
    if (!foes.some((f) => state.cards[f] && filter.battlingTypes!.includes(db.get(state.cards[f]!.cardNo).type))) return false;
  }
  if (filter.minUnder !== undefined && (card.under?.length ?? 0) < filter.minUnder) return false;
  if (filter.lowestCost) {
    const owner = state.players[card.owner];
    if (!owner.field.includes(cardId)) return false;
    const cost = fieldCost(state, db, cardId);
    if (owner.field.some((x) => x !== cardId && isSpiritCard(state, db, x) && fieldCost(state, db, x) < cost)) return false;
  }
  if (filter.mostCores) {
    const owner = state.players[card.owner];
    if (!owner.field.includes(cardId)) return false;
    const n = card.cores.length;
    if (owner.field.some((x) => x !== cardId && isSpiritCard(state, db, x) && state.cards[x]!.cores.length > n)) return false;
  }
  if (filter.highestCost) {
    const owner = state.players[card.owner];
    if (!owner.field.includes(cardId)) return false;
    const type = db.get(card.cardNo).type;
    const cost = fieldCost(state, db, cardId);
    if (owner.field.some((x) => x !== cardId && db.get(state.cards[x]!.cardNo).type === type && fieldCost(state, db, x) > cost)) return false;
  }
  if (filter.highestLevel) {
    const owner = state.players[card.owner];
    if (!owner.field.includes(cardId)) return false;
    const lv = cardLevel(state, db, cardId);
    if (owner.field.some((x) => x !== cardId && isSpiritCard(state, db, x) && cardLevel(state, db, x) > lv)) return false;
  }
  if (filter.highestBp) {
    const owner = state.players[card.owner];
    if (!owner.field.includes(cardId)) return false;
    const bp = currentBp(state, db, cardId);
    if (owner.field.some((x) => x !== cardId && isSpiritCard(state, db, x) && currentBp(state, db, x) > bp)) return false;
  }
  return true;
}

/** เผ่าของการ์ด รวมเผ่าที่ได้รับจากเอฟเฟกต์ (BS09 โอโทโนะซามะ: มีโซลคอร์ = ได้รับเผ่า [ผู้เป็นนาย]) */
function cardFamiliesRaw(state: GameState, db: CardDatabase, cardId: string): string[] {
  const card = state.cards[cardId]!;
  const printed = db.get(card.cardNo);
  // แพนเจีย: เน็กซัสที่ถือว่าเป็นสปิริต = เผ่าตามความสามารถเท่านั้น
  if (printed.type === 'nexus') {
    const ns = nexusSpiritOf(state, db, cardId);
    if (ns) return ns.families;
  }
  if (!state.players[card.owner].field.includes(cardId)) {
    // BS29 อิกัว-บักกี้: การ์ดสปิริตนี้ (นอกสนาม) ได้รับเผ่าด้วย
    const extra = printed.abilities.flatMap((a) => (a.kind === 'familyAlso' && a.anyZone && conditionHolds(state, cardId, a.if, false, false, db) ? [a.family] : []));
    return extra.length ? [...new Set([...printed.family, ...extra])] : printed.family;
  }
  // BS23 สกอร์-สเปียร์: เบรฟที่อยู่เดี่ยวถือว่ามีเผ่าเหล่านี้ (แทนเผ่าบนการ์ด)
  const braveStats = braveSpiritStatsOf(state, db, cardId);
  const def = braveStats ? { ...printed, family: braveStats.families } : printed;
  // BS23 รีน: ได้รับเผ่าทั้งหมดที่สปิริตทั้งหมดของเรามี
  if (!checkingFamiliesFromAllies && def.abilities.some((a) => a.kind === 'familiesFromAllies') && !effectsNegated(state, db, cardId)) {
    const lv = levelOf(levelDef(state, db, cardId), card.cores.length - levelCostBoost(state, db, cardId));
    if (def.abilities.some((a) => a.kind === 'familiesFromAllies' && a.levels.includes(lv) && (!a.braved || card.braves.length > 0))) {
      checkingFamiliesFromAllies = true;
      try {
        const all = state.players[card.owner].field.filter((id) => id !== cardId && isSpiritCard(state, db, id)).flatMap((id) => cardFamilies(state, db, id));
        return [...new Set([...def.family, ...all])];
      } finally {
        checkingFamiliesFromAllies = false;
      }
    }
  }
  // BS10 ไยบะโนะคามิ: การ์ดอื่นของเราให้เผ่ากับการ์ดที่ตรงตัวกรอง
  const given: string[] = [];
  for (const src of state.players[card.owner].field) {
    if (src === cardId) continue;
    const sdef = db.get(state.cards[src]!.cardNo);
    if (!sdef.abilities.some((a) => a.kind === 'familyAlso' && a.allies)) continue;
    if (effectsNegated(state, db, src)) continue;
    const slv = levelOf(levelDef(state, db, src), state.cards[src]!.cores.length - levelCostBoost(state, db, src));
    for (const a of sdef.abilities) {
      if (a.kind !== 'familyAlso' || !a.allies || !a.levels.includes(slv) || !conditionHolds(state, src, a.if, false, false, db)) continue;
      if (def.type === a.allies.types?.[0] || (!a.allies.types && isSpiritLike(def))) given.push(a.family);
    }
  }
  // BSC04 ชุดซานต้า: เบรฟที่รวมร่างให้เผ่า (granted · เงื่อนไขดูที่ผู้รวมร่าง)
  for (const b of card.braves) {
    for (const a of db.get(state.cards[b]!.cardNo).abilities) {
      if (a.kind === 'familyAlso' && a.granted && conditionHolds(state, cardId, a.if, false, false, db)) given.push(a.family);
    }
  }
  if (given.length) return [...new Set([...def.family, ...given])];
  if (!def.abilities.some((a) => a.kind === 'familyAlso') || effectsNegated(state, db, cardId)) return def.family;
  const lv = levelOf(levelDef(state, db, cardId), card.cores.length - levelCostBoost(state, db, cardId));
  const extra = def.abilities.flatMap((a) => (a.kind === 'familyAlso' && !a.allies && a.levels.includes(lv) && conditionHolds(state, cardId, a.if, false, false, db) ? [a.family] : []));
  return extra.length ? [...def.family, ...extra.filter((f) => !def.family.includes(f))] : def.family;
}

/** BS23 เลเวียดัน: สปิริตทั้งหมดของเจ้าของการ์ดนี้ถือว่าไม่มีข้อความเอฟเฟกต์ */
function noEffectTextByAlly(state: GameState, db: CardDatabase, cardId: string): boolean {
  const card = state.cards[cardId]!;
  if (!state.players[card.owner].field.includes(cardId) || !isSpiritLike(db.get(card.cardNo)) || db.get(card.cardNo).type === 'ultimate') return false;
  return staticSources(state, db, [card.owner], 'noEffectTextAllies').length > 0;
}
let checkingFamiliesFromAllies = false;
let checkingBraveStats = false;
let checkingNexusSpirit = false;

/**
 * BS27 (BS36-XX02) แพนเจีย: เน็กซัสนี้ตอนนี้ "ถือว่าเป็นสปิริต" ไหม (คอร์ตั้งแต่ 1 เม็ด + ความสามารถ nexusAsSpirit ของการ์ดเราที่ใช้ได้)
 * ระหว่างนั้น: ประเภท = สปิริต · คอสต์ / เผ่า / Lv1 / BP ตามความสามารถ · ไม่มีเอฟเฟกต์ (สูญเสียเอฟเฟกต์ในฐานะเน็กซัส)
 */
export function nexusSpiritOf(state: GameState, db: CardDatabase, cardId: string, /** ตรวจแม้คอร์หมดแล้ว (Q5973) */ noCores = false): { cost: number; families: string[]; bp: number; src: StaticSource } | null {
  const card = state.cards[cardId];
  if (!card || checkingNexusSpirit || card.waiting || (card.cores.length < 1 && !noCores) || db.get(card.cardNo).type !== 'nexus') return null;
  const owner = state.players[card.owner];
  if (!owner.field.includes(cardId) || !owner.field.some((id) => db.get(state.cards[id]!.cardNo).abilities.some((a) => a.kind === 'nexusAsSpirit'))) return null;
  checkingNexusSpirit = true;
  try {
    for (const src of staticSources(state, db, [card.owner], 'nexusAsSpirit')) {
      const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'nexusAsSpirit' && x.source === src.source);
      if (a?.kind !== 'nexusAsSpirit' || !conditionHolds(state, src.cardId, a.if, false, false, db)) continue;
      return { cost: a.cost, families: a.families, bp: a.bp, src };
    }
  } finally {
    checkingNexusSpirit = false;
  }
  return null;
}

/** การ์ดบนสนามนี้เป็นสปิริต/อัลติเมท (รวมเน็กซัสที่ถือว่าเป็นสปิริต: แพนเจีย) */
export function isSpiritCard(state: GameState, db: CardDatabase, cardId: string): boolean {
  const c = state.cards[cardId];
  if (!c) return false;
  return isSpiritLike(db.get(c.cardNo)) || !!nexusSpiritOf(state, db, cardId);
}
/** BS23 สกอร์-สเปียร์: ค่าที่เบรฟที่อยู่เดี่ยวบนสนาม (สถานะสปิริต) ถือว่ามี */
export function braveSpiritStatsOf(
  state: GameState,
  db: CardDatabase,
  cardId: string,
): { cost: number; families: string[]; bp: number; imagine?: true; loseBraveEffects?: true; attackOnce?: true; src: StaticSource } | null {
  const card = state.cards[cardId];
  if (!card || checkingBraveStats || db.get(card.cardNo).type !== 'brave') return null;
  const owner = state.players[card.owner];
  if (!owner.field.includes(cardId) || !owner.field.some((id) => db.get(state.cards[id]!.cardNo).abilities.some((a) => a.kind === 'braveSpiritStats'))) return null;
  // BS29 สกอร์-สเปียร์ REVIVAL: อิมาจินเบรฟ (มีคอร์ตั้งแต่ 1 เม็ด) · ใบเดิมใช้กับเบรฟที่ไม่ใช่อิมาจินเท่านั้น
  const imagine = isImagine(db.get(card.cardNo));
  checkingBraveStats = true;
  try {
    for (const src of staticSources(state, db, [card.owner], 'braveSpiritStats')) {
      const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'braveSpiritStats' && x.source === src.source);
      if (a?.kind !== 'braveSpiritStats' || !!a.imagineOnly !== imagine) continue;
      if (a.imagineOnly && card.cores.length < 1) continue;
      if (!conditionHolds(state, src.cardId, a.if, false, false, db)) continue;
      return {
        cost: a.cost,
        families: a.families,
        bp: a.bp,
        src,
        ...(a.imagineOnly ? { imagine: true as const } : {}),
        ...(a.loseBraveEffects ? { loseBraveEffects: true as const } : {}),
        ...(a.attackOnce ? { attackOnce: true as const } : {}),
      };
    }
    return null;
  } finally {
    checkingBraveStats = false;
  }
}

/** การ์ดมี Solo Part */
export function hasSoloPart(def: CardDef): boolean {
  return def.abilities.some((a) => a.kind === 'destroyImmune' && a.soloPart);
}

/** การ์ดสองใบมีทีมเดียวกันอย่างน้อย 1 ทีม */
export function shareTeam(a: CardDef, b: CardDef): boolean {
  return a.teams.some((t) => b.teams.includes(t));
}

/** ตัวกรอง sameTeamAs: แทนด้วยทีมของการ์ด refId (ไม่มีทีม = ไม่มีการ์ดใดตรง) */
export function withTeamOf(state: GameState, db: CardDatabase, f: CardFilter, selfId: string, subjectId?: string, uTriggerCardId?: string): CardFilter {
  // BS08 "มีเผ่าเดียวกันกับสปิริตนี้" · BS30 มูนแบร์: เผ่าเดียวกับการ์ดที่ U Trigger วางที่แทรช
  // BS35 เทพมารเจ้าหญิง: สีเดียวกับเจ็มของการ์ดนี้ (ผู้รวมร่าง)
  if (f.sameColorAsSymbols) {
    const { sameColorAsSymbols: _c, ...rest } = f;
    const cols = symbolColorsOf(state, db, selfId);
    return withTeamOf(state, db, { ...rest, colorsAny: (cols.length ? cols : ['none']) as NonNullable<CardFilter['colorsAny']> }, selfId, subjectId, uTriggerCardId);
  }
  if (f.sameFamilyAs) {
    const ref = f.sameFamilyAs === 'uTriggerCard' ? uTriggerCardId : f.sameFamilyAs === 'subject' ? subjectId : selfId;
    const fam = ref && state.cards[ref] ? db.get(state.cards[ref]!.cardNo).family : [];
    const { sameFamilyAs: _f, ...rest } = f;
    return withTeamOf(state, db, { ...rest, families: fam.length ? fam : ['\u0000'] }, selfId, subjectId, uTriggerCardId);
  }
  if (!f.sameTeamAs) return f;
  const ref = f.sameTeamAs === 'self' ? selfId : subjectId;
  const teams = ref && state.cards[ref] ? cardTeams(state, db, ref) : [];
  const { sameTeamAs: _, ...rest } = f;
  return { ...rest, teamsAny: teams.length ? teams : ['\u0000'] };
}

/**
 * การ์ดของเราที่ทำให้การ์ดนี้ไม่ถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง (Solo Part / ราเควล)
 */
export function destroyImmuneSource(state: GameState, db: CardDatabase, cardId: string, fromType?: CardDef['type']): StaticSource | null {
  const card = state.cards[cardId]!;
  const def = db.get(card.cardNo);
  for (const id of state.players[card.owner].field) {
    if (effectsNegated(state, db, id)) continue;
    const lv = cardLevel(state, db, id);
    for (const ab of db.get(state.cards[id]!.cardNo).abilities) {
      if (ab.kind !== 'destroyImmune' || !ab.levels.includes(lv) || !conditionHolds(state, id, ab.if, false, false, db)) continue;
      if (ab.fromTypes && (!fromType || !ab.fromTypes.includes(fromType))) continue;
      const ok = 'ownNamed' in ab.scope ? nameHas(def, ab.scope.ownNamed) : 'self' in ab.scope ? id === cardId : matchesFilter(state, db, cardId, ab.scope.own);
      // การ์ดนี้เอง (self) ใช้กับเน็กซัสได้ด้วย (BS28 ปราสาทสวรรค์เกราะตระหง่าน)
      // SD16 ยักษ์หอกหนัก แลนซ์: ตัวกรองระบุประเภทเน็กซัสเอง = ใช้กับเน็กซัสได้
      const typed = 'own' in ab.scope && !!ab.scope.own.types?.includes(def.type);
      if (ok && (isSpiritLike(def) || 'self' in ab.scope || typed)) return { cardId: id, source: ab.source };
    }
  }
  return null;
}

/** On Stage ของการ์ดบนสนามนี้ที่ใช้ได้ตอนนี้ (แอทแท็คสเต็ปของเรา ไม่มีการต่อสู้ค้าง สปิริตต้องสั่งโจมตีได้) */
export function onStageAbilities(state: GameState, db: CardDatabase, player: PlayerId, cardId: string): Extract<Ability, { kind: 'onStage' }>[] {
  const card = state.cards[cardId];
  if (!card || card.owner !== player || !state.players[player].field.includes(cardId)) return [];
  if (state.winner || state.choice || state.battle || state.phase !== 'attack' || state.turnPlayer !== player || state.queue.length > 0) return [];
  if (!canAttackWith(state, db, cardId, { ignoreTax: true }) || effectsNegated(state, db, cardId)) return [];
  const level = cardLevel(state, db, cardId);
  return db
    .get(card.cardNo)
    .abilities.filter((a): a is Extract<Ability, { kind: 'onStage' }> => a.kind === 'onStage' && a.levels.includes(level) && conditionHolds(state, cardId, a.if, false, false, db));
}

/** BS28 คาน่อน: การ์ดของ player ที่ทำให้สปิริต/อัลติเมทของคู่แข่งที่กลายเป็น BP0 ถูกทำลาย */
/** BS35 เจ็มของการ์ดนี้มีสีอะไรบ้าง (เจ็มที่ถูกเปลี่ยน / พิมพ์บนการ์ด + ที่ได้รับเพิ่ม) */
export function symbolColorsOf(state: GameState, db: CardDatabase, cardId: string): SymbolColor[] {
  const card = state.cards[cardId];
  if (!card) return [];
  const ov = symbolOverrideOf(state, db, cardId);
  if (ov) return ov.colors ?? [ov.color];
  const out = new Set<SymbolColor>();
  for (const [c, n] of Object.entries(db.get(card.cardNo).symbols ?? {})) if ((n ?? 0) > 0) out.add(c as SymbolColor);
  for (const [c, n] of Object.entries(extraSymbols(state, db, cardId))) if ((n ?? 0) > 0) out.add(c as SymbolColor);
  return [...out];
}

/** BS35 ดูเรียลบาที่ 27: การ์ดของเราที่ทำให้สปิริต/อัลติเมทของคู่แข่งที่กลายเป็น BP0 เสื่อมสภาพ */
export function exhaustOppAtZeroSource(state: GameState, db: CardDatabase, player: PlayerId): StaticSource | null {
  return staticSources(state, db, [player], 'exhaustOppAtZero')[0] ?? null;
}

/** BS35 เมาท์เทนแพร์: จำนวนการ์ดที่เปิดด้วย Mealtiply เพิ่มขึ้น */
export function mealtiplyBoostFor(state: GameState, db: CardDatabase, player: PlayerId): { n: number; srcs: StaticSource[] } {
  let n = 0;
  const srcs: StaticSource[] = [];
  for (const src of staticSources(state, db, [player], 'mealtiplyBoost')) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'mealtiplyBoost' && x.source === src.source);
    if (a?.kind !== 'mealtiplyBoost' || !conditionHolds(state, src.cardId, a.if, false, false, db)) continue;
    n += a.count;
    srcs.push(src);
  }
  return { n, srcs };
}

export function destroyOppAtZeroSource(state: GameState, db: CardDatabase, player: PlayerId, deckTop = false): StaticSource | null {
  for (const src of staticSources(state, db, [player], 'destroyOppAtZero')) {
    const ab = db.get(state.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'destroyOppAtZero' && a.source === src.source);
    if (ab?.kind !== 'destroyOppAtZero' || !!ab.toDeckTop !== deckTop) continue;
    // BS20 นางฟ้าพรีมา (แอทแท็คสเต็ป) / ลาลาฟาเอล (ระหว่างที่ตัวนี้โจมตี): เฉพาะช่วงที่เงื่อนไขจริง
    if (ab.if && !conditionHolds(state, src.cardId, ab.if, false, false, db)) continue;
    return src;
  }
  return null;
}

/** BS20 ปากมหึมาของเจ้าสมุทร: เน็กซัสของฝ่ายรับที่เก็บภาษีเอฟเฟกต์ [เมื่อสปิริตนี้โจมตี] ของผู้โจมตีนี้ (ตัวที่ไม่รับผลเอฟเฟกต์ของเน็กซัสนั้น = ไม่ต้องจ่าย Q22505) */
export function attackEffectTaxSource(state: GameState, db: CardDatabase, attackerId: string): StaticSource | null {
  const attacker = state.cards[attackerId];
  if (!attacker || !isSpiritCard(state, db, attackerId) || db.get(attacker.cardNo).type === 'ultimate') return null;
  for (const src of staticSources(state, db, [attacker.owner === 'p1' ? 'p2' : 'p1'], 'attackEffectTax')) {
    if (!state.players[state.cards[src.cardId]!.owner].field.includes(src.cardId)) continue;
    if (effectBlocked(state, db, src.cardId, attackerId)) continue;
    return src;
  }
  return null;
}

/** โนอา-เฟลอร์: การ์ดของเราที่ทำให้ผู้โจมตีนี้ไม่ถูกป้องกันโดยการ์ดนี้ (คอสต์ไม่เกิน N) */
export function costBlockBan(state: GameState, db: CardDatabase, attackerId: string, blockerId: string): StaticSource | null {
  const owner = state.cards[attackerId]!.owner;
  // BSC06 เทพมารแมลงเกราะ: ในการต่อสู้นี้ ไม่ถูกป้องกันโดยสปิริตคอสต์ไม่เกิน N ของคู่แข่ง
  const bt = state.battle;
  if (bt?.attackerId === attackerId && bt.unblockMaxCost !== undefined && ['spirit', 'brave'].includes(db.get(state.cards[blockerId]!.cardNo).type) && fieldCost(state, db, blockerId) <= bt.unblockMaxCost) return { cardId: attackerId, source: 0 };
  if (state.turnPlayer !== owner || state.phase !== 'attack') return null;
  for (const id of state.players[owner].field) {
    if (effectsNegated(state, db, id)) continue;
    const lv = cardLevel(state, db, id);
    for (const ab of db.get(state.cards[id]!.cardNo).abilities) {
      if (ab.kind !== 'unblockableByCost' || !ab.levels.includes(lv) || !conditionHolds(state, id, ab.if, false, false, db)) continue;
      if (!matchesFilter(state, db, attackerId, ab.attacker)) continue;
      if (ab.maxCost !== undefined && fieldCost(state, db, blockerId) <= ab.maxCost) return { cardId: id, source: ab.source };
      // P14 โฮโอ: สปิริต/อัลติเมท Lv1/Lv3 ป้องกันไม่ได้
      if (ab.blockerLevels && (!ab.levelsSpiritsOnly || ['spirit', 'brave'].includes(db.get(state.cards[blockerId]!.cardNo).type)) && ab.blockerLevels.includes(cardLevel(state, db, blockerId))) return { cardId: id, source: ab.source };
      // BS15 วิงบีฮีมอธ: สปิริต Lv ไม่เกิน N ป้องกันไม่ได้
      if (ab.maxLevel !== undefined && ['spirit', 'brave'].includes(db.get(state.cards[blockerId]!.cardNo).type) && cardLevel(state, db, blockerId) <= ab.maxLevel) return { cardId: id, source: ab.source };
      // BSC02 วันหยุดของดีว่า: ไม่ถูกป้องกันโดยสปิริตใด ๆ
      if (ab.bySpirits && ['spirit', 'brave'].includes(db.get(state.cards[blockerId]!.cardNo).type)) return { cardId: id, source: ab.source };
      if (ab.byUltimates && db.get(state.cards[blockerId]!.cardNo).type === 'ultimate') return { cardId: id, source: ab.source };
      if (ab.blockerMaxBp !== undefined && ['spirit', 'brave'].includes(db.get(state.cards[blockerId]!.cardNo).type) && currentBp(state, db, blockerId) <= ab.blockerMaxBp) return { cardId: id, source: ab.source };
      // BSC22 เชย์รอน: ไม่ถูกป้องกันโดยสปิริต/อัลติเมทที่มีคอร์ N เม็ดพอดี
      if (ab.blockerCores !== undefined && state.cards[blockerId]!.cores.length === ab.blockerCores) return { cardId: id, source: ab.source };
    }
  }
  return null;
}

/** จำนวนชื่อทีมที่แตกต่างกันของสปิริตเรา */
/** BSC05 Diva's Rush: จำนวนสปิริตของเราสูงสุดที่จับคู่ให้มีชื่อทีมต่างกันได้ (ตัวละ 1 ทีม) */
export function distinctTeamAllies(state: GameState, db: CardDatabase, player: PlayerId): number {
  const teams = state.players[player].field.filter((id) => isSpiritCard(state, db, id)).map((id) => cardTeams(state, db, id)).filter((t) => t.length > 0);
  const owner = new Map<string, number>();
  const tryAssign = (i: number, seen: Set<string>): boolean => {
    for (const t of teams[i]!) {
      if (seen.has(t)) continue;
      seen.add(t);
      const o = owner.get(t);
      if (o === undefined || tryAssign(o, seen)) {
        owner.set(t, i);
        return true;
      }
    }
    return false;
  };
  let n = 0;
  for (let i = 0; i < teams.length; i++) if (tryAssign(i, new Set())) n++;
  return n;
}

export function distinctTeams(state: GameState, db: CardDatabase, player: PlayerId): number {
  const set = new Set<string>();
  for (const id of state.players[player].field) {
    const d = db.get(state.cards[id]!.cardNo);
    if (isSpiritLike(d)) for (const t of cardTeams(state, db, id)) set.add(t);
  }
  return set.size;
}

/**
 * การ์ดนี้สูญเสียเอฟเฟกต์ไปแล้วโดยผล "ในเทิร์นนี้" / ขณะอัญเชิญแจ็คโอแลนเทิร์น (ไม่ขึ้นกับความสามารถถาวรของใบอื่น = ไม่วน)
 * ตัวปิดเอฟเฟกต์ถาวรทุกแบบ (โดจิ ห้ามงคล / เมียวโอดาบแดง / เอลชา / แอปเปิลกู้ด ฯลฯ) ต้องข้ามการ์ดที่เป็นแบบนี้
 * (ผู้เล่นรายงาน 86.16.4: โดจิที่โดนแจ็คโอแลนเทิร์นปิดแล้วยังห้ามเอฟเฟกต์ได้)
 */
function effectsLostNow(state: GameState, db: CardDatabase, cardId: string): boolean {
  // BS27 แจ็คโอแลนเทิร์น: ขณะการ์ดนี้ถูกอัญเชิญ สปิริตทั้งหมดของคู่แข่ง (ของผู้อัญเชิญ) สูญเสียเอฟเฟกต์ทั้งหมด
  if (summonNegating) {
    const c = state.cards[cardId];
    if (c && c.owner !== summonNegating && state.players[c.owner].field.includes(cardId) && isSpiritLike(db.get(c.cardNo)) && db.get(c.cardNo).type !== 'ultimate') return true;
  }
  // BS11 นปเปะระเกิร์ล: ในเทิร์นนี้การ์ดนี้สูญเสียเอฟเฟกต์ทั้งหมด
  if ((state.negatedCards ?? []).some((e) => e.cardId === cardId && e.turn === state.turn)) return true;
  // "ในเทิร์นนี้ สปิริต/เน็กซัสคู่แข่งทั้งหมดจะสูญเสียเอฟเฟกต์ทั้งหมด" (ดาบชีพอัสนี มิคาซึกิ)
  if (state.effectsLost?.length) {
    const c = state.cards[cardId];
    if (c && state.effectsLost.some((e) => e.player === c.owner && e.turn === state.turn && (e.battleOf === undefined || state.battle?.attackerId === e.battleOf))) {
      const t = db.get(c.cardNo).type;
      const onField = state.players[c.owner].field.includes(cardId) || !!braveHostOf(state, cardId);
      // ข้อความ = สปิริต/เน็กซัส: อัลติเมทไม่สูญเสียเอฟเฟกต์ (ผู้เล่นรายงาน 86.7.4: U Trigger ของสไตรค์เวิร์มไม่ทำงาน)
      if (onField && t !== 'magic' && t !== 'ultimate') return true;
    }
  }
  return false;
}

/**
 * เอฟเฟกต์ของการ์ดบนสนามนี้ถูกปิดหรือไม่ (เมียวโอดาบแดง: "แอทแท็คสเต็ปของเรา: สปิริต/อัลติเมทคอสต์ไม่เกิน N ของคู่แข่ง เอฟเฟกต์จะไม่ทำงาน")
 * การ์ดที่ปิดได้คือของฝ่ายที่ไม่ใช่ผู้เล่นเทิร์น จึงไม่วนตรวจกันเอง
 */
function effectsNegatedRaw(state: GameState, db: CardDatabase, cardId: string): boolean {
  // แพนเจีย: เน็กซัสที่ถือว่าเป็นสปิริต "ไม่มีเอฟเฟกต์" (สูญเสียเอฟเฟกต์ในฐานะเน็กซัส)
  if (state.cards[cardId] && db.get(state.cards[cardId]!.cardNo).type === 'nexus' && nexusSpiritOf(state, db, cardId)) return true;
  // BS29 สกอร์-สเปียร์ REVIVAL: อิมาจินเบรฟที่ถือว่าเป็นสปิริต สูญเสียเอฟเฟกต์ในฐานะเบรฟ
  if (state.cards[cardId] && db.get(state.cards[cardId]!.cardNo).type === 'brave' && braveSpiritStatsOf(state, db, cardId)?.loseBraveEffects) return true;
  if (effectsLostNow(state, db, cardId)) return true;
  // เน็กซัส: "เน็กซัสทั้งหมดของคู่แข่งที่ไม่มีคำว่า ... ในชื่อจะสูญเสียเอฟเฟกต์ทั้งหมด"
  {
    const c = state.cards[cardId];
    if (c && !checkingNegation && db.get(c.cardNo).type === 'nexus' && state.players[c.owner].field.includes(cardId)) {
      const def = db.get(c.cardNo);
      const opp = state.players[c.owner === 'p1' ? 'p2' : 'p1'];
      checkingNegation = true;
      try {
        const hit = opp.field.filter((id) => !effectsLostNow(state, db, id)).some((id) =>
          db
            .get(state.cards[id]!.cardNo)
            .abilities.some(
              (a) =>
                a.kind === 'negateOpponentNexus' &&
                !nameHas(def, a.unlessNamed) &&
                (!a.fewerCoresThanUnder || c.cores.length < underTotal(state, c.owner)) &&
                a.levels.includes(cardLevel(state, db, id)) &&
                conditionHolds(state, id, a.if, false, false, db),
            ),
        );
        if (hit) return true;
      } finally {
        checkingNegation = false;
      }
    }
  }
  // BS12 โดจิ ห้ามงคล: สปิริตที่มีเอฟเฟกต์ [เมื่อสปิริตนี้ถูกอัญเชิญ] = เอฟเฟกต์ทั้งหมดของใบนั้นไม่ทำงาน (ผู้เล่นทุกคน · ไม่รับผล/ชีลด์ = ยังใช้ได้)
  if (!checkingNegation && dojiNegator(state, db, cardId)) return true;
  // BS27 No.29 แอปเปิลกู้ด: สปิริตของคู่แข่งคอสต์ 3/6/9 สูญเสียเอฟเฟกต์
  if (!checkingNegation && costNegator(state, db, cardId)) return true;
  if (state.phase !== 'attack') return false;
  // BS28 เอลชา: แอทแท็คสเต็ปของคู่แข่ง (เจ้าของเทิร์น) การ์ดของเจ้าของเทิร์นที่ตรงตัวกรองสูญเสียเอฟเฟกต์
  if (!checkingNegation && underOppAttackNegator(state, db, cardId)) return true;
  const card = state.cards[cardId];
  if (!card || card.owner === state.turnPlayer) return false;
  if (!state.players[card.owner].field.includes(cardId)) return false;
  const def = db.get(card.cardNo);
  if (def.type !== 'spirit' && def.type !== 'ultimate' && def.type !== 'brave') return false;
  // กันวนไม่จบ: เลเวลของการ์ดที่ปิดเอฟเฟกต์อาจขึ้นกับเอฟเฟกต์ของฝั่งนี้ (ราโชว: เน็กซัสคู่แข่ง Lv คอสต์ +2)
  // ระหว่างตรวจ ถือว่าการ์ดอื่นไม่ถูกปิดเอฟเฟกต์
  if (checkingNegation) return false;
  checkingNegation = true;
  try {
    // "คอสต์ไม่เกิน N" = คอสต์บนสนาม (รวมเบรฟที่รวมร่าง / คอสต์ +N เช่น จูปิเตอร์เซเบอร์ · ผู้เล่นรายงาน 86.7.5)
    let cost: number | undefined;
    return state.players[state.turnPlayer].field.some((id) => {
      const srcDef = db.get(state.cards[id]!.cardNo);
      if (effectsLostNow(state, db, id)) return false;
      const level = cardLevel(state, db, id);
      // Ultra Shield ฯลฯ ที่ไม่รับผลเอฟเฟกต์ของการ์ดนี้ = ไม่ถูกปิด (แบบเดียวกับโดจิ · ผู้เล่นรายงาน 86.7.4: ฮิดาสุดีเฟนเดอร์)
      return srcDef.abilities.some((a) => a.kind === 'negateOpponentEffects' && a.levels.includes(level) && (cost ??= fieldCost(state, db, cardId)) <= a.maxCost) && !effectBlocked(state, db, id, cardId);
    });
  } finally {
    checkingNegation = false;
  }
}
let checkingNegation = false;
/** คอสต์บนสนามสำหรับตรวจ "คอสต์ไม่เกิน N" ของการปิดเอฟเฟกต์ (เมียวโอดาบแดง) · คิดแบบเดียวกับ effectsNegatedRaw: ระหว่างนั้นการ์ดอื่นถือว่าไม่ถูกปิด */
function negationCost(state: GameState, db: CardDatabase, cardId: string): number {
  if (checkingNegation) return fieldCost(state, db, cardId);
  checkingNegation = true;
  try {
    return fieldCost(state, db, cardId);
  } finally {
    checkingNegation = false;
  }
}

/** Shield ของการ์ดเป้าหมายกันการ์ดต้นเหตุไหม (ระหว่างตรวจถือว่าไม่มีการปิดเอฟเฟกต์ซ้อน เหมือน effectsNegatedRaw) */
function shieldedFrom(state: GameState, db: CardDatabase, sourceId: string, cardId: string): boolean {
  if (checkingNegation) return effectBlocked(state, db, sourceId, cardId);
  checkingNegation = true;
  try {
    return effectBlocked(state, db, sourceId, cardId);
  } finally {
    checkingNegation = false;
  }
}

/** จำนวน gem symbol ทั้งหมด = Life ที่ลดเมื่อโจมตีสำเร็จ */
export function symbolCount(def: CardDef): number {
  return Object.values(def.symbols).reduce<number>((sum, n) => sum + (n ?? 0), 0);
}

/** gem symbol บนสนามของผู้เล่น แยกตามสี */
function fieldSymbolsRaw(state: GameState, db: CardDatabase, player: PlayerId): Partial<Record<SymbolColor, number>> {
  const out: Partial<Record<SymbolColor, number>> = {};
  // ทิพบอล: ในเทิร์นนี้การ์ดที่มีเจ็มตั้งแต่ N เม็ด ถือว่ามีเจ็ม 0
  const zero = state.symbolsZero?.turn === state.turn ? state.symbolsZero.minSymbols : null;
  // ข้อความ "สปิริต/อัลติเมททั้งหมด" = ทั้งสองฝ่าย แต่ไม่รวมเน็กซัส (เน็กซัสเจ็ม 2 เม็ดยังนับตามปกติ)
  const zeroed = (id: string) => zero !== null && isSpiritCard(state, db, id) && cardSymbolTotal(state, db, id) >= zero;
  // เจ็มของการ์ดนี้ถูกเปลี่ยน (โอคิดาคุ: ในการต่อสู้นี้ / ดรากุ-แม็กนา): ใช้ค่าที่เปลี่ยนแทนเจ็มของการ์ดและ Brave ทั้งหมด
  const overridden = new Set<string>();
  // Brave ที่รวมร่าง: ผู้รวมร่างได้รับ gem symbol ของ Brave ด้วย
  for (const f of presentIds(state, player)) {
    if (zeroed(f) || symbolsZeroCard(state, f, db)) continue;
    const override = symbolOverrideOf(state, db, f);
    if (override) {
      overridden.add(f);
      if (override.colors) for (const c of override.colors) out[c] = (out[c] ?? 0) + 1;
      else out[override.color] = (out[override.color] ?? 0) + override.count;
      continue;
    }
    for (const id of [f, ...state.cards[f]!.braves]) {
      // BS20 สไปรัลเวน: ไร้สี = เจ็มของตัวนั้นไม่นับเป็นสีเดิม (Q25154 / Q25155)
      if (id === f && state.turnColorless?.turn === state.turn && state.turnColorless.ids.includes(f)) continue;
      // SD13 โซลลีป: เจ็มของตัวนั้นนับเป็นสีที่ระบุอย่างเดียว (Q26542)
      const setColor = id === f && state.turnColorSet?.turn === state.turn ? state.turnColorSet.colors[f] : undefined;
      if (setColor) {
        const n = Object.values(db.get(state.cards[id]!.cardNo).symbols).reduce((a: number, b) => a + (b ?? 0), 0);
        if (n > 0) out[setColor as SymbolColor] = (out[setColor as SymbolColor] ?? 0) + n;
        continue;
      }
      const def = db.get(state.cards[id]!.cardNo);
      for (const [color, n] of Object.entries(def.symbols) as [SymbolColor, number][]) {
        out[color] = (out[color] ?? 0) + n;
      }
    }
  }
  // BS28 ลักษมณะ: การ์ดนี้ที่วางอยู่นอกมือ เจ็มถือว่าอยู่บนฟิลด์ด้วย
  for (const id of state.players[player].hand) {
    if (!(state.shownCards ?? []).includes(id)) continue;
    const def = db.get(state.cards[id]!.cardNo);
    if (!def.abilities.some((a) => a.kind === 'outsideSymbol')) continue;
    for (const [color, n] of Object.entries(def.symbols) as [SymbolColor, number][]) out[color] = (out[color] ?? 0) + n;
  }
  for (const id of presentIds(state, player)) {
    if (overridden.has(id) || zeroed(id) || symbolsZeroCard(state, id, db)) continue;
    for (const [color, n] of Object.entries(extraSymbols(state, db, id)) as [SymbolColor, number][]) {
      out[color] = (out[color] ?? 0) + n;
    }
  }
  // BS11 ยาเท็นโดว: เจ็มทั้งหมดกลายเป็นสีเดียว (เจ็มอัลติเมทยังเป็นเจ็มอัลติเมท)
  {
    const all = allColorOverride(state, db);
    if (all) {
      const total = (Object.entries(out) as [SymbolColor, number][]).reduce((n, [c, v]) => n + (c === 'ultimate' ? 0 : v), 0);
      return { ...(out.ultimate ? { ultimate: out.ultimate } : {}), ...(total > 0 ? { [all]: total } : {}) };
    }
  }
  // "เจ็มของสปิริตนี้ถือว่าเป็นเจ็มสี...ด้วย" (คานิคอง) · นับทุกเจ็มของการ์ดนี้ รวมเจ็มจากเบรฟที่รวมร่างและจากเอฟเฟกต์ (เจ้าของโปรเจกต์กำหนด)
  // BS13: ถือว่าเป็นหลายสีได้ (อิเทะคาชะ "สีแดง/ม่วงด้วย") = เจ็มนับเป็นทุกสีที่ระบุ
  const ultAlso = ultimateAlsoColors(state, db, player).length > 0;
  for (const id of state.players[player].field) {
    if (overridden.has(id) || zeroed(id) || (!hasSymbolAlso(db, state.cards[id]!.cardNo) && !ultAlso)) continue;
    for (const g of cardGems(state, db, id).gems) for (const c of g.also) out[c] = (out[c] ?? 0) + g.count;
  }
  return out;
}

/** จำนวนเจ็มทั้งหมดของการ์ดบนสนามนี้ (รวม Brave และเจ็มที่เพิ่มจากเอฟเฟกต์) */
export function cardSymbolTotal(state: GameState, db: CardDatabase, cardId: string): number {
  const card = state.cards[cardId]!;
  // เจ็มถูกเปลี่ยน (ดรากุ-แม็กนา "กลายเป็นเจ็มแดง 3 เม็ด" / โอคิดาคุ) = นับตามค่าที่เปลี่ยน (ตัวกรอง "เจ็มตั้งแต่ N เม็ด" ฯลฯ)
  const override = symbolOverrideOf(state, db, cardId);
  if (override) return override.count;
  let n = 0;
  // แอบโซลูทซีโร่ / โทฟุบอย ฯลฯ: "ในเทิร์นนี้เจ็มเป็น 0" = เจ็มทั้งหมดของการ์ดเป็น 0 รวมเบรฟและเจ็มที่ได้จากเอฟเฟกต์ (เหมือนดาเมจใน resolveBattle)
  // (ผู้เล่นรายงาน 86.14.1: เอ็กซ์ซี้ดโดนแอบโซลูทซีโร่แล้ว Run The Distance ยังส่งไลฟ์ 4 เม็ด)
  if (symbolsZeroCard(state, cardId, db)) return 0;
  for (const id of [cardId, ...card.braves]) n += symbolCount(db.get(state.cards[id]!.cardNo));
  for (const v of Object.values(extraSymbols(state, db, cardId))) n += v ?? 0;
  return Math.max(0, n);
}

/** BSC03 เบรดร้า: สีที่เจ็มอัลติเมทของผู้เล่นนี้ถือว่าเป็นด้วย */
let checkingUltAlso = false;
export function ultimateAlsoColors(state: GameState, db: CardDatabase, player: PlayerId, cardId?: string): SymbolColor[] {
  if (checkingUltAlso) return [];
  const has = (id: string) => db.get(state.cards[id]!.cardNo).abilities.some((a) => a.kind === 'ultimateSymbolsAlso');
  if (!state.players[player].field.some((id) => has(id) || state.cards[id]!.braves.some(has))) return [];
  checkingUltAlso = true;
  try {
    const out = new Set<SymbolColor>();
    // BS23 เบรฟ [ดาบกระบี่]: [รวมร่าง] ผลของเบรฟที่รวมร่างอยู่ (เงื่อนไขดูที่ผู้รวมร่าง)
    const grantedSrc = state.players[player].field.flatMap((host) =>
      effectsNegated(state, db, host)
        ? []
        : state.cards[host]!.braves.flatMap((b) =>
            db
              .get(state.cards[b]!.cardNo)
              .abilities.filter((a) => a.kind === 'ultimateSymbolsAlso' && a.granted)
              .map((a) => ({ cardId: b, source: a.source, host })),
          ),
    );
    for (const src of [...staticSources(state, db, [player], 'ultimateSymbolsAlso').map((s) => ({ ...s, host: s.cardId })), ...grantedSrc]) {
      const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'ultimateSymbolsAlso' && x.source === src.source);
      if (a?.kind !== 'ultimateSymbolsAlso' || (a.granted && src.host === src.cardId) || !conditionHolds(state, src.host, a.if, false, false, db)) continue;
      // SD28 โคงาเนะฮิเมะ: เฉพาะอัลติเมทที่ตรงตัวกรอง (ไม่ระบุการ์ด = นับรวมทั้งผู้เล่น)
      if (a.filter && cardId && !matchesFilter(state, db, cardId, a.filter)) continue;
      for (const c of a.colors) out.add(c as SymbolColor);
    }
    return [...out];
  } finally {
    checkingUltAlso = false;
  }
}

/** การ์ดนี้มี "เจ็มถือว่าเป็นสี...ด้วย" (เช็กเร็ว: ไม่มี = เจ็มทุกเม็ดมีสีเดียว) */
const symbolAlsoCache = new Map<string, boolean>();
function hasSymbolAlso(db: CardDatabase, cardNo: string): boolean {
  let v = symbolAlsoCache.get(cardNo);
  if (v === undefined) {
    v = db.get(cardNo).abilities.some((a) => a.kind === 'symbolAlsoColor');
    symbolAlsoCache.set(cardNo, v);
  }
  return v;
}

/** เจ็มกลุ่มหนึ่งบนการ์ดบนสนาม: สี จำนวน และสีที่ "ถือว่าเป็นสี...ด้วย" */
export interface CardGem {
  color: SymbolColor;
  count: number;
  /** เจ็มของสปิริตนี้ถือว่าเป็นสีเหล่านี้ด้วย (symbolAlsoColor: ทุกเจ็มของการ์ดนี้ รวมจากเบรฟ/เอฟเฟกต์) */
  also: SymbolColor[];
  /** มาจากเบรฟที่รวมร่าง / เอฟเฟกต์ (ไม่ใช่เจ็มที่พิมพ์บนการ์ดตัวเอง) */
  added?: boolean;
}

/**
 * เจ็มของการ์ดบนสนามใบนี้สำหรับแสดงผล (กติกาเดียวกับ fieldSymbolsRaw: เบรฟ, เจ็มจากเอฟเฟกต์, เจ็มเป็น 0, โอคิดาคุ, ยาเท็นโดว)
 * zeroed = เจ็มของการ์ดนี้ถูกทำให้เป็น 0 ในเทิร์นนี้ (มีเจ็มจริงแต่ไม่นับ)
 */
export function cardGems(state: GameState, db: CardDatabase, cardId: string): { gems: CardGem[]; zeroed: boolean } {
  const card = state.cards[cardId];
  if (!card) return { gems: [], zeroed: false };
  const zero = state.symbolsZero?.turn === state.turn ? state.symbolsZero.minSymbols : null;
  if (zero !== null && isSpiritCard(state, db, cardId) && cardSymbolTotal(state, db, cardId) >= zero) return { gems: [], zeroed: true };
  const override = symbolOverrideOf(state, db, cardId);
  if (override?.colors) return { gems: override.colors.map((color) => ({ color, count: 1, also: [] })), zeroed: false };
  if (override) return { gems: override.count > 0 ? [{ color: override.color, count: override.count, also: [] }] : [], zeroed: false };
  const def = db.get(card.cardNo);
  const own: Partial<Record<SymbolColor, number>> = {};
  const added: Partial<Record<SymbolColor, number>> = {};
  const add = (into: Partial<Record<SymbolColor, number>>, color: SymbolColor, n: number) => {
    if (n > 0) into[color] = (into[color] ?? 0) + n;
  };
  // เจ็มเป็น 0 ในเทิร์นนี้ = รวมเจ็มที่ได้จากเอฟเฟกต์ (เซ็นจู โดนเรซซิ่งเพนตัน · Forum 1587280254660255747)
  if (symbolsZeroCard(state, cardId, db)) return { gems: [], zeroed: symbolCount(def) > 0 || Object.values(extraSymbols(state, db, cardId)).some((n) => (n ?? 0) > 0) };
  for (const [c, n] of Object.entries(def.symbols) as [SymbolColor, number][]) add(own, c, n);
  for (const b of card.braves) for (const [c, n] of Object.entries(db.get(state.cards[b]!.cardNo).symbols) as [SymbolColor, number][]) add(added, c, n);
  for (const [c, n] of Object.entries(extraSymbols(state, db, cardId)) as [SymbolColor, number][]) {
    if (n >= 0) add(added, c, n);
    // BS30 แวคคั่มซิมโบล: เสียเจ็ม (หักจากเจ็มที่เพิ่ม แล้วเจ็มของการ์ด)
    else {
      let left = -n;
      for (const m of [added, own]) {
        const take = Math.min(left, m[c] ?? 0);
        if (take > 0) m[c] = (m[c] ?? 0) - take;
        if (m[c] === 0) delete m[c];
        left -= take;
      }
    }
  }
  const list = (m: Partial<Record<SymbolColor, number>>) => Object.entries(m) as [SymbolColor, number][];
  if (list(own).length === 0 && list(added).length === 0) return { gems: [], zeroed: false };
  // ยาเท็นโดว: เจ็มทั้งหมดเป็นสีเดียว (เจ็มอัลติเมทคงเดิม)
  const all = allColorOverride(state, db);
  if (all) {
    const total = [...list(own), ...list(added)].reduce((n, [c, v]) => n + (c === 'ultimate' ? 0 : v), 0);
    const ult = (own.ultimate ?? 0) + (added.ultimate ?? 0);
    return { gems: [...(total ? [{ color: all as SymbolColor, count: total, also: [] }] : []), ...(ult ? [{ color: 'ultimate' as SymbolColor, count: ult, also: [] }] : [])], zeroed: false };
  }
  const alsoFor = (c: SymbolColor) => gemAlsoColors(state, db, cardId, c);
  const gems: CardGem[] = list(own).map(([c, n]) => ({ color: c, count: n, also: alsoFor(c) }));
  for (const [c, n] of list(added)) gems.push({ color: c, count: n, also: alsoFor(c), added: true });
  return { gems, zeroed: false };
}

/**
 * สีที่เจ็มสี c ของการ์ดบนสนามใบนี้ถือว่าเป็นด้วย: "เจ็มของสปิริตนี้ถือว่าเป็นสี...ด้วย" มีผลกับทุกเจ็มของการ์ดนี้
 * (รวมเจ็มจากเบรฟ/เอฟเฟกต์/ที่ได้เพิ่มตอนอัญเชิญ) · เจ็มอัลติเมทใช้ผลของเจ็มอัลติเมทแทน
 */
function gemAlsoColors(state: GameState, db: CardDatabase, cardId: string, c: SymbolColor): SymbolColor[] {
  const card = state.cards[cardId]!;
  if (c === 'ultimate') return ultimateAlsoColors(state, db, card.owner, cardId);
  if (!hasSymbolAlso(db, card.cardNo) || effectsNegated(state, db, cardId)) return [];
  const lv = cardLevel(state, db, cardId);
  return [...new Set(db.get(card.cardNo).abilities.flatMap((a) => (a.kind === 'symbolAlsoColor' && a.levels.includes(lv) && a.color !== c ? [a.color as SymbolColor] : [])))];
}

/** คอสต์ที่ต้องจ่ายจริงหลังลดด้วย gem symbol บนสนาม (หมวด 3 ข้อ 1-4) */
/**
 * คอสต์ของการ์ด (ก่อนลดคอสต์): การ์ดในแทรช = "ถือว่ามีคอสต์" จากสปิริตบนสนาม / จากตัวการ์ดเอง
 */
export function baseCost(state: GameState, db: CardDatabase, cardId: string): number {
  const card = state.cards[cardId]!;
  const def = db.get(card.cardNo);
  const owner = ownerZones(state, cardId);
  // การ์ดที่วางแสดงนอกมือ (อันโกะ) ไม่ใช่การ์ดในมือ: ไม่รับผล "การ์ดในมือเรา...คอสต์" (กติกา 14 นอกมือ)
  // ยกเว้นการ์ดที่เขียน "ในมือ/นอกมือ" (ตัวกรอง withShown เช่น SD27 พิกซิสลิซาร์ด) = zone 'shown'
  const shown = (state.shownCards ?? []).includes(cardId);
  const zone = owner.trashCards.includes(cardId) ? 'trash' : owner.hand.includes(cardId) ? (shown ? 'shown' : 'hand') : owner.deck.includes(cardId) ? 'deck' : null;
  // BS23 ไชนิ่ง-เบรดรา: ในเทิร์นนี้ คอสต์ของการ์ดในมือใบนี้ = จำนวนไลฟ์ (ตอนเอฟเฟกต์ทำงาน)
  {
    const h = zone === 'hand' ? (state.handCostTurn ?? []).find((x) => x.cardId === cardId && x.turn === state.turn) : undefined;
    if (h) return h.cost;
  }
  // BS19 รังของราชาแมลงมาร: การ์ดสปิริต/เบรฟในมือที่มี Quick อัญเชิญได้โดยไม่จ่ายคอสต์ (แอทแท็คสเต็ป เทิร์นละ 1 ครั้ง)
  if (zone === 'hand' && state.phase === 'attack' && (def.type === 'spirit' || def.type === 'brave') && quickFreeSource(state, db, card.owner) && quickAbility(state, db, cardId)) return 0;
  // BS07: "การ์ดสปิริตนี้, เมื่อมี ... ของเราอยู่, จะถือว่ามีคอสต์ N" / "ในเทิร์นนี้ การ์ด...ในมือ/นอกมือเรา คอสต์ -1" (ในมือหรือนอกมือ)
  if (owner.hand.includes(cardId)) {
    const own = def.abilities.find((a) => a.kind === 'selfCostIf');
    let c = own && own.kind === 'selfCostIf' && conditionHolds(state, cardId, own.if, false, false, db) ? own.cost : null;
    const turnDelta = (state.turnHandCost ?? [])
      .filter((t) => t.player === card.owner && t.turn === state.turn && matchesFilter(state, db, cardId, t.filter))
      .reduce((n, t) => n + t.delta, 0);
    if (c !== null || turnDelta !== 0) {
      if (c === null) c = zone === 'hand' || zone === 'shown' ? baseCostInner(state, db, cardId, zone) : def.cost;
      return Math.max(0, c + turnDelta);
    }
  }
  return baseCostInner(state, db, cardId, zone);
}

function baseCostInner(state: GameState, db: CardDatabase, cardId: string, zone: 'trash' | 'hand' | 'shown' | 'deck' | null): number {
  const card = state.cards[cardId]!;
  const def = db.get(card.cardNo);
  const owner = state.players[card.owner];
  if (!zone) return def.cost;
  // BS25 ฟัลชิออน: การ์ดในเด็ครับผลเฉพาะ "การ์ด...ในมือ/เด็คของเรา ถือว่ามีคอสต์ N" (handCostSet ที่มี deck)
  if (zone === 'deck') {
    let deckCost: number | null = null;
    for (const id of owner.field) {
      if (effectsNegated(state, db, id)) continue;
      const level = cardLevel(state, db, id);
      for (const ab of db.get(state.cards[id]!.cardNo).abilities) {
        if (ab.kind !== 'handCostSet' || !ab.deck || !ab.levels.includes(level) || !matchesFilter(state, db, cardId, ab.filter)) continue;
        if (!conditionHolds(state, id, ab.if, false, false, db)) continue;
        const v = ab.cost === 'life' ? owner.life.length : ab.cost;
        deckCost = deckCost === null ? v : Math.min(deckCost, v);
      }
    }
    // BS27 ฮาร์คิรี: "การ์ดสปิริตนี้ในเด็คเรา ถือว่ามีคอสต์ N"
    for (const ab of def.abilities) {
      if (ab.kind !== 'handCostSet' || !ab.self || !(ab.deck || ab.deckOnly)) continue;
      if (!conditionHolds(state, cardId, ab.if, false, false, db)) continue;
      const v = ab.cost === 'life' ? owner.life.length : ab.cost;
      deckCost = deckCost === null ? v : Math.min(deckCost, v);
    }
    return deckCost ?? def.cost;
  }
  if (zone === 'shown') {
    // นอกมือ: รับผลเฉพาะ "การ์ด...ในมือเรา/ที่วางแสดงนอกมือ ถือว่ามีคอสต์ N" (handCostSet ที่ตัวกรองมี withShown)
    let shownCost: number | null = null;
    for (const id of owner.field) {
      if (effectsNegated(state, db, id)) continue;
      const level = cardLevel(state, db, id);
      for (const ab of db.get(state.cards[id]!.cardNo).abilities) {
        if (ab.kind !== 'handCostSet' || !ab.filter.withShown || !ab.levels.includes(level) || !matchesFilter(state, db, cardId, ab.filter)) continue;
        if (!conditionHolds(state, id, ab.if, false, false, db)) continue;
        const v = ab.cost === 'life' ? owner.life.length : ab.cost;
        shownCost = shownCost === null ? v : Math.min(shownCost, v);
      }
    }
    // การ์ดนี้เอง "สปิริตนี้/การ์ดสปิริตนี้ ถือว่ามีคอสต์ N" ที่ไม่จำกัดว่าอยู่ในมือ (ตัวกรอง withShown · BS38 จักกลิงกาเรียน ระหว่าง Seal · Forum 2026-12-22)
    for (const ab of def.abilities) {
      if (ab.kind !== 'handCostSet' || !ab.self || ab.deckOnly || !ab.filter.withShown) continue;
      if (!conditionHolds(state, cardId, ab.if, false, false, db)) continue;
      const v = ab.cost === 'life' ? owner.life.length : ab.cost;
      shownCost = shownCost === null ? v : Math.min(shownCost, v);
    }
    return shownCost ?? def.cost;
  }
  let cost: number | null = null;
  for (const id of owner.field) {
    if (effectsNegated(state, db, id)) continue;
    const level = cardLevel(state, db, id);
    for (const ab of db.get(state.cards[id]!.cardNo).abilities) {
      if (ab.kind !== 'trashCostAll' || (ab.zone ?? 'trash') !== zone || !ab.levels.includes(level)) continue;
      if (ab.attackStepOnly && state.phase !== 'attack') continue;
      if (ab.mainStepOnly && (state.phase !== 'main' || state.turnPlayer !== card.owner)) continue;
      if (!matchesFilter(state, db, cardId, ab.filter)) continue;
      cost = cost === null ? ab.cost : Math.min(cost, ab.cost);
    }
  }
  // BS13 อิจิบันสเปียร์: "การ์ด...ในมือเราถือว่ามีคอสต์ N"
  if (zone === 'hand') {
    for (const id of owner.field) {
      if (effectsNegated(state, db, id)) continue;
      const level = cardLevel(state, db, id);
      for (const ab of db.get(state.cards[id]!.cardNo).abilities) {
        if (ab.kind !== 'handCostSet' || !ab.levels.includes(level) || !matchesFilter(state, db, cardId, ab.filter)) continue;
        if (!conditionHolds(state, id, ab.if, false, false, db)) continue;
        // BS13 เทนคาฟุบุ: คอสต์เท่ากับจำนวนไลฟ์ของเรา
        const v = ab.cost === 'life' ? owner.life.length : ab.cost;
        cost = cost === null ? v : Math.min(cost, v);
      }
    }
    // BS30 ทเวลฟ์เอนเนอร์จี: ในเทิร์นนี้ การ์ดในมือที่ตรงตัวกรองมีคอสต์ N
    for (const t of state.turnHandCostSets ?? []) {
      if (t.player !== card.owner || t.turn !== state.turn || !matchesFilter(state, db, cardId, t.filter)) continue;
      const v = t.cost === 'life' ? owner.life.length : t.cost;
      cost = cost === null ? v : Math.min(cost, v);
    }
    // BS27 เดธคิงสเนค: "การ์ดสปิริตนี้ในมือถือว่ามีคอสต์ N" ขณะเงื่อนไขจริง
    for (const ab of db.get(card.cardNo).abilities) {
      if (ab.kind !== 'handCostSet' || !ab.self || ab.deckOnly) continue;
      if (!conditionHolds(state, cardId, ab.if, false, false, db)) continue;
      // SD27 โฮโรโร-กิอุม: "การ์ดสปิริตนี้ในมือ ถือว่ามีคอสต์เท่ากับจำนวนไลฟ์ของเรา"
      const v = ab.cost === 'life' ? owner.life.length : ab.cost;
      cost = cost === null ? v : Math.min(cost, v);
    }
    // BS25 เดลลิง: ในการต่อสู้นี้ การ์ดในมือที่ตรงตัวกรองถือว่ามีคอสต์ N
    for (const t of state.battle?.handCostSet ?? []) {
      if (t.player !== card.owner || !matchesFilter(state, db, cardId, t.filter)) continue;
      cost = cost === null ? t.cost : Math.min(cost, t.cost);
    }
    // BS26 ประกายแห่งซูเปอร์โนวา: ในเทิร์นนี้คอสต์เท่ากับจำนวนไลฟ์
    for (const t of state.turnHandCostLife ?? []) {
      if (t.turn !== state.turn || t.player !== card.owner || !matchesFilter(state, db, cardId, t.filter)) continue;
      cost = cost === null ? owner.life.length : Math.min(cost, owner.life.length);
    }
  }
  if (zone === 'hand') {
    // "แอทแท็คสเต็ปของเรา: การ์ดเมจิคทั้งหมดในมือเราคอสต์ -1"
    // ลำดับ: คอสต์ที่ "ถือว่ามี/เป็น N" ก่อน แล้วค่อยบวก/ลบ (โคเลออน -1 กับมหาดาราจักรเปล่งประกาย "คอสต์เป็น 5" = 4 · ผู้เล่นรายงาน 86.11.1)
    let delta = handCostDeltaList(state, db, cardId).reduce((n, x) => n + x.delta, 0);
    delta += handCostPerDelta(state, db, cardId);
    return Math.max(0, (cost ?? def.cost) + delta);
  }
  if (cost !== null) return cost;
  const own = def.abilities.find((a) => a.kind === 'trashCost');
  return own && own.kind === 'trashCost' ? own.cost : def.cost;
}

/** เอฟเฟกต์ Flash ที่กดใช้เอง (activated) ของการ์ดบนสนามนี้ที่ใช้ได้ตอนนี้ */
/** เอฟเฟกต์ Flash ที่กดใช้ได้ตอนนี้ พร้อมการ์ดเจ้าของเอฟเฟกต์ (from = cardId เอง หรือ Brave ที่รวมร่างอยู่) */
export interface ActivatableOption {
  ability: Extract<Ability, { kind: 'activated' }>;
  from: string;
}

/**
 * เอฟเฟกต์ Flash (activated) ของการ์ดบนสนามที่ใช้ได้ตอนนี้ แยกตามการ์ดเจ้าของ
 * ผู้รวมร่างกับ Brave อาจมีเอฟเฟกต์ที่บรรทัดเดียวกัน → ต้องรู้ว่าเป็นของใบไหน
 * "เทิร์นละ N ครั้ง" นับที่การ์ดเจ้าของเอฟเฟกต์ (เอฟเฟกต์ที่ Brave ให้ = นับที่ Brave ไม่ปนกับของผู้รวมร่าง)
 */
export function activatableOptions(state: GameState, db: CardDatabase, player: PlayerId, cardId: string): ActivatableOption[] {
  const card = state.cards[cardId];
  if (!card || card.owner !== player) return [];
  if (state.winner || state.choice) return [];
  const flash = state.battle?.flash;
  // Flash timing (แอทแท็คสเต็ป) หรือเมนสเต็ปของเรา (เหมือนเมจิค [Flash])
  const mainNow = !state.battle && state.phase === 'main' && state.turnPlayer === player && state.queue.length === 0;
  if (!mainNow && (!flash || flash.priority !== player || state.phase !== 'attack')) return [];
  // BS35 ก็อด-เซคส์ -รูปแบบจุดจบ-: Flash ที่ใช้จากการ์ดใบนี้ในมือ (ไม่ดูเลเวล · ดีไวน์เชน "ใช้การ์ดในมือในช่วง Flash ไม่ได้" = ใช้ไม่ได้)
  if (handCards(state, player).includes(cardId)) {
    if (handUseBanned(state, db, player)) return [];
    return db
      .get(card.cardNo)
      .abilities.filter((a): a is Extract<Ability, { kind: 'activated' }> => a.kind === 'activated' && a.zone === 'hand')
      .filter(
        (a) =>
          (!a.mainOnly || mainNow) &&
          (!a.attackStep || (!mainNow && (a.attackStep === 'any' || (a.attackStep === 'own') === (state.turnPlayer === player)))) &&
          (a.maxPerTurn === undefined || card.usedThisTurn.filter((x) => x === a.source).length < a.maxPerTurn) &&
          (!a.onceByName || !(state.usedOncePerTurn ?? []).includes(onceKey(state, db, cardId, '@act' + a.source))) &&
          conditionHolds(state, cardId, a.if, false, false, db),
      )
      .map((ability) => ({ ability, from: cardId }));
  }
  if (!state.players[player].field.includes(cardId)) return [];
  if (effectsNegated(state, db, cardId)) return [];
  const level = cardLevel(state, db, cardId);
  const isActivated = (a: Ability): a is Extract<Ability, { kind: 'activated' }> => a.kind === 'activated';
  // [รวมร่าง] (granted) ใช้ได้เฉพาะตอนรวมร่าง (ผ่านผู้รวมร่างด้านล่าง) · เบรฟที่อยู่เดี่ยวเป็นสปิริตใช้ไม่ได้ (ผู้เล่นรายงาน 86.3.0: มุราซาเมะ)
  const own = db
    .get(card.cardNo)
    .abilities.filter((a): a is Extract<Ability, { kind: 'activated' }> => isActivated(a) && !a.granted && a.zone !== 'hand' && !timingLocked(state, db, cardId, a))
    .map((ability) => ({ ability, from: cardId }));
  const granted = card.braves.flatMap((b) =>
    db
      .get(state.cards[b]!.cardNo)
      .abilities.filter((a): a is Extract<Ability, { kind: 'activated' }> => isActivated(a) && !!a.granted)
      .map((ability) => ({ ability, from: b })),
  );
  return [...own, ...granted].filter(
    ({ ability: a, from }) =>
      (a.granted || a.levels.includes(level)) &&
      (!a.mainOnly || mainNow) &&
      // "Flash แอทแท็คสเต็ปของ…" = เฉพาะแอทแท็คสเต็ป (ของเรา / ของคู่แข่ง ตามข้อความ)
      (!a.attackStep || (!mainNow && (a.attackStep === 'any' || (a.attackStep === 'own') === (state.turnPlayer === player)))) &&
      (a.maxPerTurn === undefined || state.cards[from]!.usedThisTurn.filter((x) => x === a.source).length < a.maxPerTurn) &&
      (!a.onceByName || !(state.usedOncePerTurn ?? []).includes(onceKey(state, db, from, '@act' + a.source))) &&
      conditionHolds(state, cardId, a.if, false, false, db),
  );
}

export function activatableAbilities(state: GameState, db: CardDatabase, player: PlayerId, cardId: string): Extract<Ability, { kind: 'activated' }>[] {
  return activatableOptions(state, db, player, cardId).map((o) => o.ability);
}

/** ผู้โจมตีนี้ไม่ถูกป้องกันโดยการ์ดประเภทนี้ */
export function attackerUnblockable(state: GameState, attackerId: string, blockerType: string, blockerLevel?: number): boolean {
  const b = state.battle;
  // PX14 กริฟฟี-โอวล์: ผู้ป้องกัน Lv ไม่เกิน N ป้องกันไม่ได้
  if (b?.attackerId === attackerId && b.unblockMaxLevel !== undefined && blockerLevel !== undefined && blockerLevel <= b.unblockMaxLevel) return true;
  // BS19 ดาร์ก ซอร์ดอล: ทั้งเทิร์น (เฉพาะสปิริต)
  if (blockerLevel !== undefined && blockerType !== 'ultimate' && (state.unblockLevelTurn ?? []).some((u) => u.cardId === attackerId && u.turn === state.turn && blockerLevel <= u.level)) return true;
  if (b?.attackerId === attackerId && b.unblockable) {
    if (b.unblockable === 'all') return true;
    if (b.unblockable === 'spirits' && blockerType !== 'ultimate') return true;
    if (b.unblockable === 'ultimates' && blockerType === 'ultimate') return true;
  }
  return (state.unblockableTurn ?? []).some((u) => u.cardId === attackerId && u.turn === state.turn);
}

/** BS29 กระดูกงู: ผู้โจมตีตอนนี้ตรงตัวกรอง (ไม่ระบุ = ได้เสมอ) */
function vsAttackerOk(state: GameState, db: CardDatabase, f: CardFilter | undefined): boolean {
  if (!f) return true;
  const a = state.battle?.attackerId;
  return !!a && !!state.cards[a] && matchesFilter(state, db, a, f);
}

/** สปิริตนี้ป้องกันได้แม้อยู่ในรูปแบบเสื่อมสภาพ */
export function canBlockExhausted(state: GameState, db: CardDatabase, cardId: string): boolean {
  // BS35 Soar (เกล-ฟีนิกซ์): ในการต่อสู้นี้ฝ่ายป้องกันสั่งป้องกันด้วยตัวที่เสื่อมสภาพได้ด้วย
  const b = state.battle;
  if (b?.exhaustedMayBlock && state.cards[b.attackerId] && state.cards[b.attackerId]!.owner !== state.cards[cardId]!.owner) return true;
  if (b?.exhaustedBlockIds?.includes(cardId)) return true;
  if ((state.turnBlockExhausted ?? []).some((t) => t.cardId === cardId && t.turn === state.turn)) return true;
  // BSC04 ซายะ-ไชน์: ในเทิร์นนี้สปิริตทั้งหมดของเรา (รวมตัวที่ลงทีหลัง · ไม่รวมอัลติเมท)
  if (
    (state.turnBlockExhausted ?? []).some((t) => !t.cardId && t.player === state.cards[cardId]!.owner && t.turn === state.turn) &&
    db.get(state.cards[cardId]!.cardNo).type !== 'ultimate'
  )
    return true;
  // BS14 การ์เน็ตดราก้อน: "สปิริตเราเผ่า ... ทั้งหมด ป้องกันได้แม้อยู่ในรูปแบบเสื่อมสภาพ"
  const owner = state.cards[cardId]!.owner;
  for (const id of state.players[owner].field) {
    const abs = db.get(state.cards[id]!.cardNo).abilities.filter((a) => a.kind === 'blockWhileExhausted' && a.allies);
    if (abs.length === 0 || effectsNegated(state, db, id)) continue;
    const lv = cardLevel(state, db, id);
    if (abs.some((a) => a.kind === 'blockWhileExhausted' && a.levels.includes(lv) && !timingLocked(state, db, id, a) && conditionHolds(state, id, a.if, false, false, db) && matchesFilter(state, db, cardId, a.allies!) && vsAttackerOk(state, db, a.vsAttacker))) return true;
  }
  if (effectsNegated(state, db, cardId)) return false;
  const level = cardLevel(state, db, cardId);
  return db
    .get(state.cards[cardId]!.cardNo)
    .abilities.some((a) => a.kind === 'blockWhileExhausted' && !a.allies && a.levels.includes(level) && !timingLocked(state, db, cardId, a) && conditionHolds(state, cardId, a.if, false, false, db));
}

/**
 * เอฟเฟกต์ของการ์ด sourceId ส่งผลถึงการ์ด targetId ไม่ได้ (Ultra Shield / "จะไม่รับผลเอฟเฟกต์...ของคู่แข่ง")
 * ใช้กับเอฟเฟกต์ที่เลือก/ทำกับการ์ดของอีกฝ่ายเท่านั้น
 */
export function effectBlocked(state: GameState, db: CardDatabase, sourceId: string, targetId: string): boolean {
  return effectBlocker(state, db, sourceId, targetId) !== null;
}

/**
 * การ์ดที่ทำให้การ์ด targetId ไม่รับผลเอฟเฟกต์ของ sourceId (Ultra/Heavy Shield ฯลฯ)
 * 'battle' = กันด้วยผลในการต่อสู้นี้ (ไม่ใช่ความสามารถถาวร) · null = ไม่ถูกกัน
 */
/**
 * ทาเคะนาชิ ฟอร์เทรส (effectImmune.exceptNamed): "ไม่รับผลเอฟเฟกต์ใด ๆ ยกเว้นจากสปิริตที่มีคำว่า … ในชื่อ" = รวมเอฟเฟกต์ของเราเอง/เพื่อนร่วมทีม
 * sourceId ว่าง = ไม่รู้ต้นเหตุ (ถือว่าไม่ใช่การ์ดที่ยกเว้น)
 */
export function namedOnlyBlocker(state: GameState, db: CardDatabase, sourceId: string | undefined, targetId: string): StaticSource | null {
  const target = state.cards[targetId];
  if (!target || sourceId === targetId || !state.players[target.owner].field.includes(targetId) || effectsNegated(state, db, targetId)) return null;
  const lv = cardLevel(state, db, targetId);
  const src = sourceId ? state.cards[sourceId] : undefined;
  for (const ab of db.get(target.cardNo).abilities) {
    if (ab.kind !== 'effectImmune' || !ab.exceptNamed || !ab.levels.includes(lv)) continue;
    if (!src || !nameHas(db.get(src.cardNo), ab.exceptNamed)) return { cardId: targetId, source: ab.source };
  }
  return null;
}

export function effectBlocker(
  state: GameState,
  db: CardDatabase,
  sourceId: string,
  targetId: string,
  /** asBrave = เอฟเฟกต์ของเบรฟเอง (เช่น "เมื่อเบรฟนี้ถูกอัญเชิญ") ไม่ใช่ความสามารถ [รวมร่าง] ที่ให้ผู้รวมร่าง: นับเป็นเบรฟ แม้รวมร่างอยู่ (เจ้าของโปรเจกต์กำหนด) */
  opts: { asBrave?: boolean; /** ผู้ควบคุมเอฟเฟกต์ (ไม่ใส่ = เจ้าของการ์ดต้นเหตุ) · Plunder ใช้เอฟเฟกต์ของการ์ดคู่แข่ง = ผู้ใช้เป็น "คู่แข่ง" ของเป้า (ผู้เล่นรายงาน 86.9.1: มุลซิเอลาที่ถูก Plunder ทำลายสไตรค์เวิร์ม-เลโอที่มี Ultra Shield ม่วงได้) */ controller?: PlayerId } = {},
): StaticSource | 'battle' | null {
  const src = state.cards[sourceId];
  const target = state.cards[targetId];
  if (!src || !target) return null;
  const ctrl = opts.controller ?? src.owner;
  // ทาเคะนาชิ ฟอร์เทรส: ไม่รับผลเอฟเฟกต์ใด ๆ (รวมของเรา) ยกเว้นการ์ดที่ชื่อมีคำที่ระบุ
  const named = namedOnlyBlocker(state, db, sourceId, targetId);
  if (named) return named;
  if (ctrl === target.owner) return null;
  // เบรฟที่รวมร่างอยู่ = เล็งผ่านผู้รวมร่าง (กติกา 17 ข้อ 10 · Q7): ผู้รวมร่างทุกตัวไม่รับผลเอฟเฟกต์นี้ = เบรฟก็ไม่รับผล
  // (อิมาจินที่มีผู้รวมร่างฝั่งที่ไม่มี Shield สีนั้น = เล็งผ่านฝั่งนั้นได้ · ผู้เล่นแจ้ง 86.8.6: เทพมารมายารวมร่างขวา ได้ Shield ขาว แต่ถูกคริสทีลนำขึ้นมือ)
  const tHosts = state.players[target.owner].field.filter((h) => state.cards[h]!.braves.includes(targetId));
  if (tHosts.length > 0) {
    let first: StaticSource | 'battle' | null = null;
    for (const h of tHosts) {
      const b = effectBlocker(state, db, sourceId, h, opts);
      if (!b) {
        first = null;
        break;
      }
      first ??= b;
    }
    if (first) return first;
  }
  const tDef = db.get(target.cardNo);
  const hostOf = (braveId: string) => braveHostOf(state, braveId);
  // ต้นเหตุเป็นสปิริตรวมร่าง (หรือเบรฟที่ให้ความสามารถแก่ผู้รวมร่าง): นับเป็นสปิริต ได้สีของเบรฟด้วย (กติกา 04)
  const srcHost = db.get(src.cardNo).type === 'brave' && !opts.asBrave ? (hostOf(sourceId) ?? sourceId) : sourceId;
  const hostCard = state.cards[srcHost]!;
  const srcType = db.get(hostCard.cardNo).type;
  // ในการต่อสู้นี้ผู้โจมตีถือว่าไร้สี (ไลท์นิ่ง-ชิออน): ชีลด์ตามสีกันไม่ได้
  const colorless = !!state.battle?.colorless && state.battle.attackerId === srcHost;
  // คำสาปบงการชีพ (Catalyze): ในเทิร์นนี้การ์ดนี้ถือว่าไร้สี
  const turnColorless =
    (state.colorlessTurn ?? []).some((t) => t.cardId === srcHost && t.turn === state.turn) ||
    !!battleAllySource(state, db, srcHost, 'battleColorlessAllies') ||
    // P14 เบทเรเยอร์-เดมอน: การ์ดเมจิคที่เราใช้ถือว่าไร้สี
    (srcType === 'magic' &&
      staticSources(state, db, [hostCard.owner], 'magicColorless').some((x) => {
        const a = db.get(state.cards[x.cardId]!.cardNo).abilities.find((y) => y.kind === 'magicColorless' && y.source === x.source);
        return a?.kind === 'magicColorless' && conditionHolds(state, x.cardId, a.if, false, false, db);
      }));
  const srcColors = new Set(colorless || turnColorless ? [] : [hostCard, ...(srcHost === sourceId && opts.asBrave ? [] : hostCard.braves.map((b) => state.cards[b]!))].flatMap((c) => db.get(c.cardNo).colors));
  // ฮิสะมารุ บัสเตอร์: ในการต่อสู้นี้ไม่รับผลเอฟเฟกต์เมจิคของคู่แข่ง
  if ((state.battle?.immune ?? []).some((im) => im.cardId === targetId && im.types.includes(srcType))) return 'battle';
  // BS09 เฟเธอร์บาเรีย: ในเทิร์นนี้ไม่รับเอฟเฟกต์ทั้งหมดของคู่แข่ง
  if ((state.turnImmune ?? []).some((t) => t.cardId === targetId && t.turn === state.turn && (!t.fromTypes || t.fromTypes.includes(srcType)))) return 'battle';
  // BS26 ซอร์ดฟิช: ในเทิร์นนี้สปิริตทั้งหมดของเราไม่รับผลเอฟเฟกต์ของอัลติเมทของคู่แข่ง
  // BS28 เจโรนิมอนด์: ในเทิร์นนี้อัลติเมทของเราไม่รับผลเอฟเฟกต์เมจิคของคู่แข่ง (targets: 'ultimate')
  if (
    tDef.type !== 'nexus' &&
    (state.turnImmuneAll ?? []).some(
      (t) => t.player === target.owner && t.turn === state.turn && t.fromTypes.includes(srcType) && (t.targets === 'ultimate' ? tDef.type === 'ultimate' : tDef.type !== 'ultimate') && (!t.filter || matchesFilter(state, db, targetId, t.filter)),
    )
  )
    return 'battle';
  for (const p of ['p1', 'p2'] as const) {
    if (p === ctrl) continue; // ผู้ถือความสามารถต้องเป็นคู่แข่งของผู้ใช้เอฟเฟกต์
    // via = ผู้รวมร่างที่เบรฟใบนี้อยู่ด้วย (อิมาจินมีผู้รวมร่าง 2 ตัว: braveHostOf คืนตัวเดียว → [รวมร่างซ้าย] ไม่เคยถึงผู้รวมร่างฝั่งซ้าย · ผู้เล่นแจ้ง 86.8.6: เทพมารเครื่องกลฝั่งซ้ายไม่กันสีเหลือง)
    for (const [holder, borrowedBy, via] of state.players[p].field.flatMap((f) => [[f, undefined, undefined] as const, ...state.cards[f]!.braves.map((b) => [b, undefined, f] as const), ...grantSources(state, f).filter((b) => !state.cards[f]!.braves.includes(b)).map((b) => [b, f, f] as const)])) {
      const hDef = db.get(state.cards[holder]!.cardNo);
      for (const ab of hDef.abilities) {
        // exceptNamed (ทาเคะนาชิ ฟอร์เทรส) ตรวจแยกไว้ด้านบน
        if (ab.kind !== 'effectImmune' || ab.exceptNamed) continue;
        if (borrowedBy && !ab.granted) continue;
        const host = ab.granted ? (borrowedBy ?? via ?? hostOf(holder)) : holder;
        if (!host) continue;
        // อิมาจินเบรฟ: [รวมร่างขวา]/[รวมร่างซ้าย] ใช้กับผู้รวมร่างฝั่งนั้นเท่านั้น
        if (ab.granted && !grantedForHost(state, ab as { side?: 'right' | 'left' }, holder, host)) continue;
        if (!ab.granted && (!state.players[p].field.includes(holder) || !ab.levels.includes(cardLevel(state, db, holder)))) continue;
        if (effectsNegated(state, db, host)) continue;
        if (ab.oppTurnOnly && state.turnPlayer === p) continue;
        if (!conditionHolds(state, host, ab.if, false, false, db)) continue;
        if (ab.colors && !ab.colors.some((c) => srcColors.has(c))) continue;
        // BS23 ลูนาเทค (Heavy Shield : เปลี่ยนแปลง): สีเดียวกับสีที่การ์ดที่ได้รับผลมีตอนนี้
        if (ab.ownColors && !cardColors(state, db, targetId).some((c) => srcColors.has(c))) continue;
        if (ab.types && !ab.types.includes(srcType)) continue;
        if (ab.sourceTeam && !(state.cards[sourceId] && cardTeams(state, db, sourceId).includes(ab.sourceTeam))) continue;
        // BS30 หอคอยรวมแสงจันทร์: สีตาม Shield ของการ์ดที่ได้รับผล
        if (ab.shieldColorsOfTarget && !shieldColorsOf(state, db, targetId).some((c) => srcColors.has(c as never))) continue;
        // BS28 กรอสโซ-เทริอุมัน: "ไม่รับผลเอฟเฟกต์เบิร์สของคู่แข่ง" = เอฟเฟกต์ที่กำลังทำงานอยู่ตอนนี้เป็นเบิร์สของการ์ดต้นเหตุ
        if (ab.burstOnly) {
          const cur = state.queue[0];
          if (!cur?.started || !cur.isBurst || cur.sourceId !== sourceId) continue;
        }
        const sc = ab.scope;
        const inScope =
          sc === 'self'
            ? targetId === host || (target.owner === p && shieldsFromHolds(state, db, targetId, host))
            : sc === 'allNexus'
              ? tDef.type === 'nexus' || targetId === host
              : target.owner === p &&
                // "สปิริต…ของเราทั้งหมด" ตามสี/เผ่า/ชื่อ ไม่ครอบเน็กซัส (ซันเทะสึ: เน็กซัสสีขาวเคยกันเมจิคสีแดงได้) · own = ตัวกรองระบุประเภทเอง
                ('own' in sc || tDef.type !== 'nexus') &&
                ('ownFamily' in sc
                  ? tDef.family.includes(sc.ownFamily)
                  : 'ownNamed' in sc
                    ? nameHas(tDef, sc.ownNamed)
                    : 'own' in sc
                      ? matchesFilter(state, db, targetId, sc.own)
                      : cardColors(state, db, targetId).includes(sc.ownColor));
        if (inScope) return { cardId: holder, source: ab.source };
      }
    }
  }
  return null;
}

/** BS28 นอร์น: การ์ดนี้ได้รับ Heavy Shield (effectImmune scope self) ของ host ด้วย ตามความสามารถ shieldsFrom */
function shieldsFromHolds(state: GameState, db: CardDatabase, targetId: string, host: string): boolean {
  const owner = state.cards[targetId]!.owner;
  if (!state.players[owner].field.includes(targetId) || state.cards[host]?.owner !== owner || effectsNegated(state, db, targetId)) return false;
  const lv = cardLevel(state, db, targetId);
  return db
    .get(state.cards[targetId]!.cardNo)
    .abilities.some((ab) => ab.kind === 'shieldsFrom' && ab.levels.includes(lv) && conditionHolds(state, targetId, ab.if, false, false, db) && matchesFilter(state, db, host, ab.filter));
}

/** การ์ดของผู้เล่นนี้ที่ถูกนำกลับขึ้นมือ ต้องไปไว้ใต้สุดเด็คแทน (คองโก) */
export function bounceGoesBottom(state: GameState, db: CardDatabase, cardId: string): boolean {
  return bounceBottomSource(state, db, cardId) !== null;
}

/** การ์ดที่ทำให้การ์ดนี้ไปใต้สุดเด็คแทนการกลับขึ้นมือ (คองโก) */
export function bounceBottomSource(state: GameState, db: CardDatabase, cardId: string): StaticSource | null {
  const owner = state.cards[cardId]!.owner;
  const opp = state.players[owner === 'p1' ? 'p2' : 'p1'];
  for (const id of opp.field) {
    if (effectsNegated(state, db, id)) continue;
    const level = cardLevel(state, db, id);
    const a = db
      .get(state.cards[id]!.cardNo)
      .abilities.find(
        (a) => a.kind === 'bounceToBottom' && a.levels.includes(level) && (!a.attackStepOnly || state.phase === 'attack') && conditionHolds(state, id, a.if, false, false, db),
      );
    if (a) return { cardId: id, source: a.source };
  }
  return null;
}

/**
 * สีของการ์ดบนสนาม: สีของตัวเอง + สีของเบรฟที่รวมร่างอยู่ (กติกา 04: สปิริต/อัลติเมทได้รับสีจากเบรฟ)
 * การ์ดนอกสนาม / เบรฟที่รวมร่างอยู่ = สีของตัวเอง
 */
function cardColorsRaw(state: GameState, db: CardDatabase, cardId: string): CardDef['colors'] {
  const card = state.cards[cardId];
  if (!card) return [];
  // BS20 สไปรัลเวน: ในเทิร์นนี้ถือว่าไร้สี (Q25153)
  if (state.turnColorless?.turn === state.turn && state.turnColorless.ids.includes(cardId)) return [];
  // SD13 โซลลีป: ในเทิร์นนี้ถือว่าเป็นสีที่ระบุ (แทนสีเดิม Q26541)
  if (state.turnColorSet?.turn === state.turn && state.turnColorSet.colors[cardId]) return [state.turnColorSet.colors[cardId]!];
  // BS11 ยาเท็นโดว: แอทแท็คสเต็ป สีของสปิริต/อัลติเมท/เน็กซัสทั้งหมดบนสนามกลายเป็นสีขาว
  if (state.players[card.owner].field.includes(cardId)) {
    const all = allColorOverride(state, db);
    if (all) return [all];
  }
  let own = db.get(card.cardNo).colors;
  // "สีของสปิริตนี้ถือว่าเป็นสี...ด้วย" (BS08 โฮมุแรดคอล / เมโนอุดราก้อน)
  if (state.players[card.owner].field.includes(cardId) && !effectsNegated(state, db, cardId)) {
    const lv = cardLevel(state, db, cardId);
    const also: CardDef['colors'] = db.get(card.cardNo).abilities.flatMap((a) => (a.kind === 'colorAlso' && a.levels.includes(lv) ? [a.color] : []));
    // BS30 ไบรออน: สีทั้งหมดของการ์ดนอกมือของเราที่ตรงตัวกรอง
    for (const a of db.get(card.cardNo).abilities) {
      if (a.kind !== 'colorsFromOutside' || !a.levels.includes(lv)) continue;
      for (const h of state.players[card.owner].hand) if ((state.shownCards ?? []).includes(h) && matchesFilter(state, db, h, { ...a.filter, withShown: true })) also.push(...db.get(state.cards[h]!.cardNo).colors);
    }
    if (also.length) own = [...new Set([...own, ...also])];
  }
  if (card.braves.length === 0) return own;
  return [...new Set([...own, ...card.braves.flatMap((b) => db.get(state.cards[b]!.cardNo).colors)])];
}

/** การ์ดในมือจริง (ไม่รวมการ์ดที่วางแสดงนอกมือ): ใช้กับเอฟเฟกต์ทิ้งการ์ด / เงื่อนไขจำนวนการ์ดในมือ */
export function handCards(state: GameState, player: PlayerId): string[] {
  const shown = state.shownCards ?? [];
  // การ์ดที่กำลังใช้ Accel อยู่ (เอฟเฟกต์ Accel ของมันยังไม่จบ) ไม่ใช่การ์ดในมือ: ทิ้ง/เลือกจากมือไม่ได้ (ผู้เล่นรายงาน 86.8.5: ลักษมณะทิ้งตัวเองได้)
  const using = state.queue.filter((q) => q.accel).map((q) => q.sourceId);
  // คืนสำเนาเสมอ: ผู้เรียกที่วนลบการ์ดออกจากมือระหว่างวน (เมียวโอสยบมาร ทิ้งทั้งมือ) ต้องไม่ข้ามใบ
  return shown.length || using.length ? state.players[player].hand.filter((id) => !shown.includes(id) && !using.includes(id)) : [...state.players[player].hand];
}

/** การ์ดที่ต้องโจมตีของผู้เล่นนี้ (ราดัน): ฝั่งตรงข้ามมีเอฟเฟกต์บังคับ และตัวนั้นยังโจมตีได้ */
export function forcedAttackers(state: GameState, db: CardDatabase, player: PlayerId): string[] {
  if (state.phase !== 'attack' || state.turnPlayer !== player || state.battle) return [];
  // อิจิโกะฮิโทฟุริ: ตัวที่ถูกระบุต้องโจมตีเป็นใบแรกของสเต็ป (ถ้าทำได้)
  const fa = activeForcedAttack(state, db, player);
  if (fa) return [fa.attackerId];
  // BS27 ดริลลาสมอส: ในเทิร์นนี้ตัวที่ถูกระบุต้องโจมตีถ้าทำได้
  const must = state.mustAttackTurn?.turn === state.turn ? state.mustAttackTurn.ids.filter((id) => state.players[player].field.includes(id) && canAttackWith(state, db, id)) : [];
  const filters = forceAttackHolders(state, db, player).map((h) => h.filter);
  // BS21 ดีอารีน: สปิริตที่ตรงตัวกรองของผู้เล่นนี้ต้องโจมตีถ้าทำได้ (ไม่ต้องโจมตีมาที่ตัวไหน)
  for (const src of staticSources(state, db, [player === 'p1' ? 'p2' : 'p1'], 'oppMustAttack')) {
    const ab = db.get(state.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'oppMustAttack' && a.source === src.source);
    if (ab?.kind === 'oppMustAttack' && state.players[state.cards[src.cardId]!.owner].field.includes(src.cardId)) filters.push(ab.filter);
  }
  // SD11 แบร์-โพลาร์: ต้องโจมตีอย่างน้อยเทิร์นละ 1 ครั้ง = ยังไม่มีการโจมตีในเทิร์นนี้ ทุกตัวที่โจมตีได้ถือว่าต้องโจมตี (ตัวใดตัวหนึ่งโจมตีแล้ว = หมดผล)
  const attacked = state.attackedThisTurn?.turn === state.turn && state.attackedThisTurn.ids.length > 0;
  if (!attacked && staticSources(state, db, [player === 'p1' ? 'p2' : 'p1'], 'oppMustAttackOnce').length > 0) {
    const able = state.players[player].field.filter((id) => canAttackWith(state, db, id));
    if (able.length > 0) return [...new Set([...must, ...able])];
  }
  if (filters.length === 0) return must;
  return [...new Set([...must, ...state.players[player].field.filter((id) => canAttackWith(state, db, id) && filters.some((f) => matchesFilter(state, db, id, f)))])];
}

/** อิจิโกะฮิโทฟุริที่ยังมีผล: สปิริตที่ถูกระบุยังโจมตีได้ และผู้รวมร่างที่ให้ผลยังอยู่บนสนาม */
export function activeForcedAttack(state: GameState, db: CardDatabase, player: PlayerId): { attackerId: string; holderId: string } | null {
  const fa = state.forcedAttack;
  if (!fa || fa.turn !== state.turn || state.turnPlayer !== player || state.phase !== 'attack') return null;
  const opp = player === 'p1' ? 'p2' : 'p1';
  // BS16 ซันสโตน ดรากูน: noHolder = ต้องโจมตีอย่างเดียว
  if ((fa.holderId && !state.players[opp].field.includes(fa.holderId)) || !state.players[player].field.includes(fa.attackerId)) return null;
  if (!canAttackWith(state, db, fa.attackerId)) return null;
  return fa;
}

/** การ์ดฝั่งตรงข้ามของผู้เล่นนี้ที่บังคับให้โจมตีมาหา (ราดัน) */
export function forceAttackHolders(state: GameState, db: CardDatabase, player: PlayerId): { id: string; filter: CardFilter }[] {
  const opp = state.players[player === 'p1' ? 'p2' : 'p1'];
  const out: { id: string; filter: CardFilter }[] = [];
  for (const id of opp.field) {
    if (effectsNegated(state, db, id)) continue;
    const level = cardLevel(state, db, id);
    for (const a of db.get(state.cards[id]!.cardNo).abilities) if (a.kind === 'forceAttack' && a.levels.includes(level)) out.push({ id, filter: a.filter });
  }
  return out;
}

/** การ์ดนี้ในแทรชไม่รับผลเอฟเฟกต์ (เทปเปคิวอลล์) */
export function trashImmune(db: CardDatabase, state: GameState, cardId: string): boolean {
  return db.get(state.cards[cardId]!.cardNo).abilities.some((a) => a.kind === 'trashImmune') || !!trashLockSource(state, db, cardId);
}

/** BS09 เมียวโอสยบมาร: การ์ดในแทรชของผู้เล่นทุกคนไม่รับผลเอฟเฟกต์และใช้เอฟเฟกต์ไม่ได้ */
export function trashLockSource(state: GameState, db: CardDatabase, cardId?: string): StaticSource | null {
  for (const src of staticSources(state, db, ['p1', 'p2'], 'trashLock')) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'trashLock' && x.source === src.source);
    if (a?.kind !== 'trashLock') continue;
    // BS35 ซิลฟีดฮัสกี้: เฉพาะการ์ดของคู่แข่งที่ตรงตัวกรอง (ไม่รู้ว่าการ์ดไหน = ไม่นับ)
    if (a.opponentOnly || a.filter) {
      if (!cardId || !state.cards[cardId]) continue;
      if (a.opponentOnly && state.cards[cardId]!.owner === state.cards[src.cardId]!.owner) continue;
      if (a.filter && !matchesFilter(state, db, cardId, a.filter)) continue;
    }
    return src;
  }
  return null;
}

/** BS09 จินเบร์: คอสต์ที่ผู้เล่นนี้ต้องจ่ายเพิ่มเพื่อใช้งานเมจิค/สั่งใช้เบิร์สตอนนี้ (แอทแท็คสเต็ปของคู่แข่งที่มีจินเบร์) */
export function magicBurstTax(state: GameState, db: CardDatabase, player: PlayerId): { amount: number; sources: StaticSource[] } {
  const opp = player === 'p1' ? 'p2' : 'p1';
  const out = { amount: 0, sources: [] as StaticSource[] };
  if (state.turnPlayer !== opp || state.phase !== 'attack') return out;
  for (const src of staticSources(state, db, [opp], 'magicBurstTax')) {
    const ab = db.get(state.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'magicBurstTax' && a.source === src.source);
    if (ab?.kind !== 'magicBurstTax' || !conditionHolds(state, src.cardId, ab.if, false, false, db)) continue;
    out.amount += ab.amount;
    out.sources.push(src);
  }
  return out;
}

/** BS10 สิงโตควันม่วง: คอสต์ที่ต้องจ่ายเพิ่มเพื่ออัญเชิญการ์ดนี้โดยเอฟเฟกต์ (สปิริต/เบรฟที่ไม่ใช่สีม่วง) */
export function effectSummonTax(state: GameState, db: CardDatabase, cardId: string): { cost: number; sources: StaticSource[] } {
  const def = db.get(state.cards[cardId]!.cardNo);
  const out = { cost: 0, sources: [] as StaticSource[] };
  if ((def.type !== 'spirit' && def.type !== 'brave') || def.colors.includes('purple')) return out;
  for (const src of staticSources(state, db, ['p1', 'p2'], 'effectSummonTax')) {
    const ab = db.get(state.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'effectSummonTax' && a.source === src.source);
    if (ab?.kind !== 'effectSummonTax') continue;
    out.cost += ab.cost;
    out.sources.push(src);
  }
  return out;
}

/** BS10 โฮเนะสุมิ: การ์ดของ player ที่ทำให้เอฟเฟกต์ "จบแอทแท็คสเต็ป" ของเมจิคคู่แข่งไร้ผลได้ (มีโซลคอร์วางอยู่) */
export function endStepCounter(state: GameState, db: CardDatabase, player: PlayerId): { cardId: string; cost: number; levels: number[] } | null {
  for (const src of staticSources(state, db, [player], 'counterEndAttackStep')) {
    const card = state.cards[src.cardId]!;
    if (!card.cores.some((c) => state.cores[c]!.isSoul)) continue;
    const ab = db.get(card.cardNo).abilities.find((a) => a.kind === 'counterEndAttackStep' && a.source === src.source);
    if (ab?.kind === 'counterEndAttackStep') return { cardId: src.cardId, cost: ab.cost, levels: ab.levels };
  }
  return null;
}

/** BS10 โทฟุบอย: ในเทิร์นนี้เจ็มของการ์ดนี้เป็น 0 */
export function symbolsZeroCard(state: GameState, cardId: string, db?: CardDatabase): boolean {
  if ((state.symbolsZeroCards ?? []).some((t) => t.cardId === cardId && t.turn === state.turn)) return true;
  // BS11 โททอลซอง: ในเทิร์นนี้การ์ดทั้งหมดที่ตรงตัวกรอง (รวมตัวที่ลงทีหลัง)
  const c = state.cards[cardId];
  return !!db && !!c && (state.symbolsZeroTurn ?? []).some((t) => t.turn === state.turn && t.player === c.owner && matchesFilter(state, db, cardId, t.filter));
}

/** BS10 ผ่าวิบัติไร้ผนึก: ในเทิร์นนี้ผู้เล่นนี้ต้องส่งคอร์ 1 เม็ดของตัวที่โจมตี/ป้องกันไปวอยด์ */
export function coreTaxed(state: GameState, player: PlayerId): boolean {
  return (state.coreTaxTurn ?? []).some((t) => t.player === player && t.turn === state.turn);
}

/** จำนวนการ์ดที่อยู่ใต้สปิริต/อัลติเมทบนสนามของผู้เล่นนี้ทั้งหมด (Poison Blade) */
export function underTotal(state: GameState, player: PlayerId): number {
  return state.players[player].field.reduce((n, id) => n + (state.cards[id]!.under?.length ?? 0), 0);
}

/** Poison Blade (กติกา 14 ข้อ 3): เบรฟที่อยู่เดี่ยวและมีการ์ดอยู่ใต้ ไปรวมร่าง = การ์ดใต้รวมเข้ากับผู้รวมร่าง */
export function mergeUnderInto(state: GameState, braveId: string, hostId: string): void {
  const brave = state.cards[braveId];
  const host = state.cards[hostId];
  if (!brave?.under?.length || !host) return;
  host.under = [...(host.under ?? []), ...brave.under];
  delete brave.under;
}

/** BS27 อาริอค: การ์ดของคู่แข่งที่ทำให้สปิริต/อัลติเมทนี้ (มีการ์ดอยู่ใต้) ต้องส่งคอร์ 1 เม็ดลงแทรชก่อนโจมตี/ป้องกัน */
export function underTaxSource(state: GameState, db: CardDatabase, cardId: string): StaticSource | null {
  const card = state.cards[cardId];
  if (!card || !card.under?.length || state.phase !== 'attack') return null;
  for (const src of staticSources(state, db, [card.owner === 'p1' ? 'p2' : 'p1'], 'underCoreTax')) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'underCoreTax' && x.source === src.source);
    if (a?.kind === 'underCoreTax' && conditionHolds(state, src.cardId, a.if, false, false, db)) return src;
  }
  return null;
}

/** ต้องส่งคอร์ของการ์ดนี้ 1 เม็ดก่อนโจมตี/ป้องกัน (BS10 ผ่าวิบัติไร้ผนึก / BS27 อาริอค) */
export function coreTaxedCard(state: GameState, db: CardDatabase, cardId: string): boolean {
  return coreTaxed(state, state.cards[cardId]!.owner) || !!underTaxSource(state, db, cardId);
}

/** BS27 จูเดคก้า: ความสามารถของเจ้าของที่ตรงกับการ์ดนี้ (kind ที่ระบุ) ขณะการ์ดนี้กำลังต่อสู้ในแอทแท็คสเต็ป */
export function battleAllySource(state: GameState, db: CardDatabase, cardId: string, kind: 'battleColorlessAllies' | 'bpStayExhausted'): StaticSource | null {
  const card = state.cards[cardId];
  const b = state.battle;
  if (!card || !b || ![b.attackerId, ...b.blockers].includes(cardId)) return null;
  for (const src of staticSources(state, db, [card.owner], kind)) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === kind && x.source === src.source);
    if ((a?.kind === 'battleColorlessAllies' || a?.kind === 'bpStayExhausted') && conditionHolds(state, src.cardId, a.if, false, false, db) && matchesFilter(state, db, cardId, a.filter)) {
      // BS27 ดอลลี่: เฉพาะเมื่อคู่ต่อสู้เป็นอัลติเมทของคู่แข่ง
      if (a.kind === 'bpStayExhausted' && a.vsUltimate) {
        const foes = b.attackerId === cardId ? b.blockers : [b.attackerId];
        if (!foes.some((f) => state.cards[f] && state.cards[f]!.owner !== card.owner && db.get(state.cards[f]!.cardNo).type === 'ultimate')) continue;
      }
      return src;
    }
  }
  return null;
}

/**
 * เบิร์สที่เซ็ทอยู่ของผู้เล่นนี้ถูกทิ้งไม่ได้แม้โดยตัวเอง = เซ็ทใบใหม่ทับไม่ได้ (Q&A ทางการ Q17994)
 * · "ไม่ถูกคู่แข่งทิ้ง" (burstSelfProtect) ไม่นับ
 */
export function burstReplaceLocked(state: GameState, db: CardDatabase, player: PlayerId): boolean {
  return !!state.players[player].burst && !!burstZoneProtect(state, db, player);
}

/** BS10 ทันโปโปะ: แอทแท็คสเต็ป เบิร์สของผู้เล่นนี้ถูกทิ้งไม่ได้ */
export function burstProtectSource(state: GameState, db: CardDatabase, player: PlayerId): StaticSource | null {
  // BS30 แอสเคลปิโอซ (REVIVAL): การ์ดที่เซ็ทเองไม่ถูกคู่แข่งทิ้งเมื่อเงื่อนไขจริง (ทุกสเต็ป)
  const set = state.players[player].burst;
  if (set) {
    const ab = db.get(state.cards[set]!.cardNo).abilities.find((a) => a.kind === 'burstSelfProtect');
    if (ab?.kind === 'burstSelfProtect' && (!ab.if || conditionHolds(state, set, ab.if, false, false, db))) return { cardId: set, source: ab.source };
  }
  return burstZoneProtect(state, db, player);
}
function burstZoneProtect(state: GameState, db: CardDatabase, player: PlayerId): StaticSource | null {
  return (
    staticSources(state, db, [player], 'burstProtect').find((src) => {
      const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'burstProtect' && x.source === src.source);
      return state.phase === 'attack' || (a?.kind === 'burstProtect' && !!a.always);
    }) ?? null
  );
}

/** สีเจ็มทั้งหมดบนฟิลด์ของผู้เล่น (รวม "เจ็มถือว่าเป็นสี...ด้วย") */
/** BS28 ลักษมณะ: การ์ดนอกมือที่ "เจ็มถือว่าอยู่บนฟิลด์ด้วย" → [สี, จำนวน] (ใช้ร่วม: นับสีเจ็ม · ผู้เล่นรายงาน 86.12.0: Six Heaven Rush ไม่นับเจ็มลักษมณะ) */
export function outsideGemEntries(state: GameState, db: CardDatabase, player: PlayerId): [string, number][] {
  const out: [string, number][] = [];
  for (const id of state.players[player].hand) {
    if (!(state.shownCards ?? []).includes(id)) continue;
    const def = db.get(state.cards[id]!.cardNo);
    if (!def.abilities.some((a) => a.kind === 'outsideSymbol')) continue;
    for (const [color, n] of Object.entries(def.symbols)) if ((n ?? 0) > 0) out.push([color, n ?? 0]);
  }
  return out;
}

export function ownGemColors(state: GameState, db: CardDatabase, player: PlayerId): Set<string> {
  const out = new Set<string>();
  for (const [color] of outsideGemEntries(state, db, player)) out.add(color);
  for (const id of state.players[player].field) {
    const card = state.cards[id]!;
    let n = 0;
    for (const x of [id, ...card.braves]) for (const [color, k] of Object.entries(db.get(state.cards[x]!.cardNo).symbols)) if ((k ?? 0) > 0) (out.add(color), (n += k ?? 0));
    for (const [color, k] of Object.entries(extraSymbols(state, db, id))) if ((k ?? 0) > 0) (out.add(color), (n += k ?? 0));
    if (n > 0 && !effectsNegated(state, db, id)) for (const a of db.get(card.cardNo).abilities) if (a.kind === 'symbolAlsoColor' && a.levels.includes(cardLevel(state, db, id))) out.add(a.color);
  }
  if (out.has('ultimate')) for (const c of ultimateAlsoColors(state, db, player)) out.add(c);
  out.delete('ultimate');
  {
    const all = allColorOverride(state, db);
    if (all) return new Set(out.size > 0 ? [all] : []);
  }
  return out;
}

/** BS09 วัดอรุณ: ในเทิร์นนี้ผู้เล่นนี้ใช้งานการ์ดเมจิคไม่ได้ */
export function magicBanned(state: GameState, player: PlayerId, db?: CardDatabase, def?: CardDef, fromHand = true): boolean {
  // "การ์ดในมือเราไม่รับผลเอฟเฟกต์ของคู่แข่ง" = เมจิคในมือใช้ได้แม้คู่แข่งห้ามใช้เมจิค (Q&A ทางการ Q22639 · การห้ามทั้งหมดนี้มาจากคู่แข่ง) · การ์ดนอกมือไม่ใช่การ์ดในมือ
  const immune = fromHand && !!db && handImmune(state, db, player);
  // BS19 โอเชียนฟิลด์: ใช้การ์ดเมจิคได้เฉพาะสีที่ตรงกับเจ็มบนฟิลด์ของตัวเอง (ไม่มีเจ็มเลย = ใช้ไม่ได้ Q25142 · เจ็มของเน็กซัสนับ Q25144)
  if (db && def && def.type === 'magic' && (fieldRuleSource(state, db, 'magicOwnSymbolColors') || (state.magicOwnColorsTurn?.turn === state.turn && state.magicOwnColorsTurn.player === player && !immune))) {
    const sym = fieldSymbols(state, db, player) as Record<string, number | undefined>;
    if (!def.colors.some((c) => (sym[c] ?? 0) > 0)) return true;
  }
  if (!immune && magicBannedByOpponent(state, player, db, def)) return true;
  // BS35 ดีเอส-เรย์ส: ต้องนำคอร์ของสปิริตตัวเองไปวอยด์ N เม็ด · มีไม่พอ = ใช้ไม่ได้
  if (db && def && def.type === 'magic') {
    const tax = magicCoreTax(state, db, player);
    if (tax.count > 0 && state.players[player].field.reduce((n, id) => n + (isSpiritCard(state, db, id) ? state.cards[id]!.cores.length : 0), 0) < tax.count) return true;
  }
  return !!db && !!def && cardBanSource(state, db, player, def, false, immune) !== null;
}

function magicBannedByOpponent(state: GameState, player: PlayerId, db?: CardDatabase, def?: CardDef): boolean {
  if ((state.magicBans ?? []).some((b) => b.player === player && b.turn === state.turn && (b.maxCost === undefined || (!!def && def.type === 'magic' && def.cost <= b.maxCost)) && (b.colors === undefined || (!!def && def.type === 'magic' && def.colors.some((c) => b.colors!.includes(c)))))) return true;
  // BS27 คลอเดียส: ในการต่อสู้นี้ (คอสต์ 3/4: คอสต์ที่พิมพ์บนการ์ด)
  const mb = state.battle?.magicBan;
  if (mb && mb.player === player && def && def.type === 'magic' && (!db || battleBanActive(state, db, 'magic'))) {
    const f = mb.filter;
    // BS20 ชินทาล-ซอร์: เฉพาะเมจิคสีนั้น
    if ((!f.costIn || f.costIn.includes(def.cost)) && (!f.color || def.colors.includes(f.color))) return true;
  }
  if (def && handColorBanned(state, player, def)) return true;
  // BS24 เอเตะ: ในเทิร์นนี้ ใช้ได้เฉพาะการ์ดเมจิคที่มีสีเดียวกับเจ็มบนฟิลด์ของตัวเอง
  if (db && def && def.type === 'magic' && (state.magicGemColorBans ?? []).some((b) => b.player === player && b.turn === state.turn)) {
    const gems = ownGemColors(state, db, player);
    if (!def.colors.some((c) => gems.has(c))) return true;
  }
  return false;
}

/**
 * BS12 เมียวโอบัวม่วง / อาบิส-อโพคาลิพส์: การ์ดของคู่แข่งที่ห้ามผู้เล่นนี้สั่งใช้เบิร์ส/ใช้งานการ์ดเมจิคใบนี้ (คืนต้นเหตุ)
 *  nexusCost = คอสต์เท่ากับคอสต์ของเน็กซัสของคู่แข่ง (เจ้าของเอฟเฟกต์) · gemColor = ไม่มีสีเดียวกับสีเจ็มบนฟิลด์ของผู้เล่นนี้
 */
export function cardBanSource(state: GameState, db: CardDatabase, player: PlayerId, def: CardDef, forBurst = false, /** การ์ดในมือไม่รับผลของคู่แข่ง: ดูเฉพาะการ์ดของผู้เล่นนี้เอง */ ownOnly = false): StaticSource | null {
  const opp = player === 'p1' ? 'p2' : 'p1';
  // BS28 วิชูเทน (bothPlayers): ความสามารถบนสนามของผู้เล่นนี้เองก็ห้ามด้วย
  for (const id of [...state.players[opp].field, ...state.players[player].field]) {
    const ownSide = state.cards[id]!.owner === player;
    if (ownOnly && !ownSide) continue;
    if (effectsNegated(state, db, id)) continue;
    const level = cardLevel(state, db, id);
    const entries = [
      ...db.get(state.cards[id]!.cardNo).abilities.filter((a) => a.kind === 'burstMagicBan' && !a.granted && a.levels.includes(level)).map((ab) => ({ ab, src: id })),
      ...state.cards[id]!.braves.flatMap((b) => db.get(state.cards[b]!.cardNo).abilities.filter((a) => a.kind === 'burstMagicBan' && a.granted).map((ab) => ({ ab, src: b }))),
    ];
    for (const { ab, src } of entries) {
      if (ab.kind !== 'burstMagicBan') continue;
      if (ownSide && !ab.bothPlayers) continue;
      if (forBurst && ab.magicOnly) continue;
      if (!forBurst && ab.burstOnly) continue;
      if (ab.if && !conditionHolds(state, id, ab.if, false, false, db)) continue;
      if (ab.ownAttackStepOnly && !(state.phase === 'attack' && state.turnPlayer === opp)) continue;
      if (ab.mode === 'nexusCost') {
        const costs = state.players[opp].field.filter((n) => db.get(state.cards[n]!.cardNo).type === 'nexus').map((n) => fieldCost(state, db, n));
        if (costs.includes(def.cost)) return { cardId: src, source: ab.source };
      } else if (ab.mode === 'all') {
        return { cardId: src, source: ab.source };
      } else if (ab.mode === 'outsideCost') {
        if (def.cost <= outsideCount(state, db, state.cards[id]!.owner, ab.outsideFilter ?? {})) return { cardId: src, source: ab.source };
      } else if (ab.mode === 'colors') {
        if (def.colors.some((c) => (ab.colors ?? []).includes(c))) return { cardId: src, source: ab.source };
      } else if (ab.mode === 'notColor') {
        if (!ab.color || !def.colors.includes(ab.color)) return { cardId: src, source: ab.source };
      } else {
        const gems = ownGemColors(state, db, player);
        if (!def.colors.some((c) => gems.has(c))) return { cardId: src, source: ab.source };
      }
    }
  }
  return null;
}

/** BS09 วัดอรุณ: ผู้เล่นนี้นำการ์ดในแทรชกลับขึ้นมือไม่ได้ (เน็กซัสของคู่แข่ง) */
export function trashReturnBlocker(state: GameState, db: CardDatabase, player: PlayerId): StaticSource | null {
  return staticSources(state, db, [player === 'p1' ? 'p2' : 'p1'], 'opponentNoTrashReturn')[0] ?? fieldRuleSource(state, db, 'noTrashToHand');
}

/** BS09 สุสานของจักรพรรดิมาร: แอทแท็คสเต็ป สปิริต/อัลติเมทที่มีคอร์ 1 เม็ดโจมตี/ป้องกันไม่ได้ */
export function oneCoreLocked(state: GameState, db: CardDatabase, cardId: string): boolean {
  if (state.phase !== 'attack' || state.cards[cardId]!.cores.length !== 1) return false;
  return staticSources(state, db, ['p1', 'p2'], 'oneCoreNoBattle').length > 0;
}

/** BS12 ฮาคุไร: การ์ดของเราที่ทำให้สปิริตนี้ไม่กลับขึ้นมือ/เข้ากองโดยเอฟเฟกต์ของคู่แข่ง */
export function bounceImmuneSource(state: GameState, db: CardDatabase, cardId: string, fromType?: CardDef['type']): StaticSource | null {
  const card = state.cards[cardId];
  if (!card || !state.players[card.owner].field.includes(cardId)) return null;
  const lock = fieldLockSource(state, db, cardId, 'noBounce');
  if (lock) return lock;
  for (const src of staticSources(state, db, [card.owner], 'bounceImmuneAllies')) {
    const ab = db.get(state.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'bounceImmuneAllies' && a.source === src.source);
    if (ab?.kind !== 'bounceImmuneAllies' || !matchesFilter(state, db, cardId, ab.filter) || !conditionHolds(state, src.cardId, ab.if, false, false, db)) continue;
    if (ab.fromTypes && (!fromType || !ab.fromTypes.includes(fromType))) continue;
    if (ab?.kind === 'bounceImmuneAllies') return src;
  }
  // BS25 อาร์คทูรัส: [รวมร่าง] เบรฟที่รวมร่างอยู่ทำให้ผู้รวมร่างไม่กลับขึ้นมือ/เด็ค
  if (!effectsNegated(state, db, cardId)) {
    for (const b of card.braves) {
      const ab = db.get(state.cards[b]!.cardNo).abilities.find((a) => a.kind === 'bounceImmuneAllies' && a.granted);
      if (ab?.kind !== 'bounceImmuneAllies') continue;
      if (ab.fromTypes && (!fromType || !ab.fromTypes.includes(fromType))) continue;
      return { cardId: b, source: ab.source };
    }
  }
  return null;
}

/** BS12 เมลสตอร์ม: Charge จำนวนทิ้งเด็คเพิ่มของผู้เล่นนี้ (การ์ดบนสนามตามเลเวล + เบรฟที่ให้ผู้รวมร่าง) */
export function millBoostFor(state: GameState, db: CardDatabase, player: PlayerId, fromUltimate = false): { amount: number; src: StaticSource[] } {
  let amount = 0;
  const src: StaticSource[] = [];
  // BS21 ยาชิกานิด: Charge ของสปิริตเราไม่ทำงาน
  if (chargeOffSource(state, db, player)) return { amount, src };
  /** "เอฟเฟกต์นี้ไม่แสดงผลซ้ำซ้อน": ชื่อ + บรรทัดเดียวกันนับครั้งเดียว */
  const stacked = new Set<string>();
  for (const id of state.players[player].field) {
    if (effectsNegated(state, db, id)) continue;
    const level = cardLevel(state, db, id);
    const def = db.get(state.cards[id]!.cardNo);
    for (const a of def.abilities) {
      if (a.kind === 'millBoost' && !a.granted && a.levels.includes(level)) {
        // Charge (เมลสตอร์ม) ไม่นับเอฟเฟกต์ของอัลติเมท · BS28 นามาเคล (anySource) นับ
        if (fromUltimate && !a.anySource) continue;
        // BS29 ซึจิบุตะ-เกียร์: แอทแท็คสเต็ปของเรา
        if (a.if && !conditionHolds(state, id, a.if, false, false, db)) continue;
        if (a.noStack) {
          const key = def.name + ':' + a.source;
          if (stacked.has(key)) continue;
          stacked.add(key);
        }
        const k = a.perOutside ? outsideCount(state, db, player, a.perOutside) : 1;
        if (k <= 0) continue;
        amount += a.amount * k;
        src.push({ cardId: id, source: a.source });
      }
    }
    for (const b of state.cards[id]!.braves) {
      for (const a of db.get(state.cards[b]!.cardNo).abilities) {
        if (a.kind === 'millBoost' && a.granted && (!fromUltimate || a.anySource)) {
          amount += a.amount;
          src.push({ cardId: b, source: a.source });
        }
      }
    }
  }
  return { amount, src };
}

/**
 * BS12 คาเมะมิสึ: จำนวนเน็กซัสที่เสื่อมสภาพแทนการจ่ายคอสต์ได้ตอนอัญเชิญการ์ดนี้จากมือ (เมนสเต็ปของเรา) · 0 = ใช้ไม่ได้
 * ไม่เกินคอสต์ที่ต้องจ่าย (base = คอสต์ก่อนลด)
 */
export function nexusExhaustPayMax(state: GameState, db: CardDatabase, player: PlayerId, cardId: string, base: number): { max: number; src: StaticSource | null } {
  if (state.phase !== 'main' || state.turnPlayer !== player || state.battle) return { max: 0, src: null };
  const def = db.get(state.cards[cardId]!.cardNo);
  // BS23 ดีปซีอิลลูชัน: ในเทิร์นนี้ การ์ดสปิริต/เบรฟ 1 ใบ
  if (state.nexusPayTurn && state.nexusPayTurn.player === player && state.nexusPayTurn.turn === state.turn && (def.type === 'spirit' || def.type === 'brave')) {
    const ready = state.players[player].field.filter((id) => db.get(state.cards[id]!.cardNo).type === 'nexus' && state.cards[id]!.state === 'refresh').length;
    return { max: Math.min(ready, payableCost(state, db, player, def, base)), src: state.cards[state.nexusPayTurn.by] ? { cardId: state.nexusPayTurn.by, source: 0 } : null };
  }
  for (const s of staticSources(state, db, [player], 'nexusExhaustPay')) {
    const ab = db.get(state.cards[s.cardId]!.cardNo).abilities.find((a) => a.kind === 'nexusExhaustPay' && a.source === s.source);
    if (ab?.kind !== 'nexusExhaustPay' || !ab.names.includes(def.name)) continue;
    const ready = state.players[player].field.filter((id) => db.get(state.cards[id]!.cardNo).type === 'nexus' && state.cards[id]!.state === 'refresh').length;
    return { max: Math.min(ready, payableCost(state, db, player, def, base)), src: s };
  }
  return { max: 0, src: null };
}

/** SD27 เอริดานัส: การ์ดของเราที่เสื่อมสภาพได้เพื่อให้การ์ดในมือนี้ลดคอสต์ครบทุกช่อง (เมนสเต็ปของเรา) */
export function fullReductionExhaustSources(state: GameState, db: CardDatabase, player: PlayerId, cardId: string): string[] {
  if (state.phase !== 'main' || state.turnPlayer !== player || state.battle) return [];
  if (!state.players[player].hand.includes(cardId)) return [];
  const out: string[] = [];
  for (const src of staticSources(state, db, [player], 'exhaustFullReduction')) {
    const ab = db.get(state.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'exhaustFullReduction' && a.source === src.source);
    if (ab?.kind !== 'exhaustFullReduction' || out.includes(src.cardId)) continue;
    // BS23 มิโก: ทำลายตัวเอง = ไม่ต้องอยู่ในรูปแบบฟื้นสภาพ
    if (!ab.destroy && state.cards[src.cardId]!.state !== 'refresh') continue;
    if (matchesFilter(state, db, cardId, ab.filter)) out.push(src.cardId);
  }
  return out;
}

/** BS12 แคพิทัลแคพิทัล: จำนวนคอร์ในรีเสิร์ฟที่ต้องส่งลงแทรชเพื่อสั่งการ์ดนี้โจมตี (การ์ดที่ไม่มีโซลคอร์ · 0 = ไม่มี) */
export function attackReserveTaxFor(state: GameState, db: CardDatabase, attackerId: string): { cores: number; src: StaticSource[] } {
  const card = state.cards[attackerId]!;
  if (state.phase !== 'attack') return { cores: 0, src: [] };
  const hasSoul = card.cores.some((c) => state.cores[c]!.isSoul);
  let cores = 0;
  const src: StaticSource[] = [];
  for (const s of staticSources(state, db, [card.owner === 'p1' ? 'p2' : 'p1'], 'attackReserveTax')) {
    const ab = db.get(state.cards[s.cardId]!.cardNo).abilities.find((a) => a.kind === 'attackReserveTax' && a.source === s.source);
    if (ab?.kind !== 'attackReserveTax') continue;
    // แคพิทัลแคพิทัล: เฉพาะตัวที่ไม่มีโซลคอร์ · BS26 ทะเลสายฟ้า: เฉพาะตัวที่ตรงตัวกรอง
    if (ab.filter ? !matchesFilter(state, db, attackerId, ab.filter) : hasSoul) continue;
    // ภาษีนี้บังคับที่ตัวผู้เล่น ("คู่แข่งจะสั่งโจมตีไม่ได้ถ้าไม่ส่งคอร์ในรีเสิร์ฟ") ไม่ใช่ที่สปิริต = สปิริตที่ไม่รับผลเอฟเฟกต์ (Ultra Shield) ก็ยังต้องจ่าย
    // (เทียบ Q&A ทางการ Q6065/Q6066 ภาษีป้องกันของชามีราม · เจ้าของโปรเจกต์สั่งให้ตรงทางการ 86.11.3 · 86.9.2 เคยยกเว้น)
    cores += ab.cores + (state.cards[s.cardId]!.cores.some((c) => state.cores[c]!.isSoul) ? ab.soulBonus : 0);
    src.push(s);
  }
  return { cores, src };
}

/** BS09 สุสานของจักรพรรดิมาร Lv2: จำนวนคอร์ที่ผู้เล่นนี้ต้องส่งลงแทรชจากตัวที่สั่งโจมตี (0 = ไม่มี) */
export function attackTaxFor(state: GameState, db: CardDatabase, attacker: PlayerId): number {
  let n = 0;
  for (const src of staticSources(state, db, [attacker === 'p1' ? 'p2' : 'p1'], 'attackTax')) {
    const ab = db.get(state.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'attackTax' && a.source === src.source);
    // หลายใบ = นับรวม (ใบละเงื่อนไขแยกกัน · การ์ดไม่มี 重複不可 · เจ้าของโปรเจกต์กำหนด 86.5.2: สุสาน 2 ใบ = 4 เม็ด)
    if (ab?.kind === 'attackTax') n += ab.cores;
  }
  return n;
}

/** จำนวนสีของเจ็มบนสนามของผู้เล่น (นับเม็ดละ 1 สี: เลือกสีที่ทำให้ได้จำนวนสีมากที่สุด) */
export function gemColorCount(state: GameState, db: CardDatabase, player: PlayerId): number {
  if (allColorOverride(state, db)) return ownGemColors(state, db, player).size;
  // เจ็มแต่ละเม็ดเป็นสีใดได้บ้าง ("เจ็มถือว่าเป็นสี...ด้วย" = หลายตัวเลือก) แล้วจับคู่เม็ด→สีให้ได้จำนวนสีมากที่สุด
  const gems: string[][] = [];
  for (const id of state.players[player].field) {
    const card = state.cards[id]!;
    const also = effectsNegated(state, db, id) ? [] : db.get(card.cardNo).abilities.flatMap((a) => (a.kind === 'symbolAlsoColor' && a.levels.includes(cardLevel(state, db, id)) ? [a.color as string] : []));
    const ultAlso = ultimateAlsoColors(state, db, player, id);
    const add = (color: string, n: number) => {
      for (let i = 0; i < n; i++) gems.push([color, ...(color === 'ultimate' ? ultAlso : also)].filter((c) => c !== 'ultimate'));
    };
    for (const x of [id, ...card.braves]) for (const [color, n] of Object.entries(db.get(state.cards[x]!.cardNo).symbols)) add(color, n ?? 0);
    for (const [color, n] of Object.entries(extraSymbols(state, db, id))) add(color, n ?? 0);
  }
  // เจ็มของการ์ดนอกมือที่ถือว่าอยู่บนฟิลด์ (ลักษมณะ)
  for (const [color, n] of outsideGemEntries(state, db, player)) for (let i = 0; i < n; i++) gems.push([color]);
  const owner = new Map<string, number>();
  const tryGem = (g: number, seen: Set<string>): boolean => {
    for (const c of gems[g]!) {
      if (seen.has(c)) continue;
      seen.add(c);
      const cur = owner.get(c);
      if (cur === undefined || tryGem(cur, seen)) {
        owner.set(c, g);
        return true;
      }
    }
    return false;
  };
  gems.forEach((_, g) => tryGem(g, new Set()));
  return owner.size;
}

/** Dispersion ของผู้เล่นนี้ทำงานอยู่ (การ์ดที่มีความสามารถกำลังโจมตี/ป้องกัน): จำนวนเป้าใหม่ หรือ 0 */
export function dispersionCount(state: GameState, db: CardDatabase, player: PlayerId): number {
  const b = state.battle;
  if (!b) return 0;
  let n = 0;
  for (const id of state.players[player].field) {
    if (b.attackerId !== id && !b.blockers.includes(id)) continue;
    if (effectsNegated(state, db, id)) continue;
    const level = cardLevel(state, db, id);
    for (const a of db.get(state.cards[id]!.cardNo).abilities) if (a.kind === 'dispersion' && a.levels.includes(level)) n = Math.max(n, a.count);
  }
  return n;
}

/** การ์ดในมือของผู้เล่นนี้ไม่รับผลเอฟเฟกต์ของคู่แข่ง (คานิคอง) · 2VS2: "มือของเรา" = มือของเจ้าของการ์ดที่ให้ผล (กติกา 15 ข้อ 9) → นับเฉพาะการ์ดของที่นั่งที่ทำงานอยู่ */
export function handImmune(state: GameState, db: CardDatabase, player: PlayerId): boolean {
  // BS22 คริสตัลฟิลด์: เมจิคที่วางบนฟิลด์เรา
  if (allZones(state, player).some((z) => (z.fieldMagics ?? []).some((id) => db.get(state.cards[id]!.cardNo).abilities.some((a) => a.kind === 'fieldLock' && a.handImmune)))) return true;
  return ownField(state, player).some((id) => {
    if (effectsNegated(state, db, id)) return false;
    const level = cardLevel(state, db, id);
    // BS22 ฮอร์นอตหมายเลข 1: [รวมร่าง] ผู้รวมร่างให้ผล
    if (state.cards[id]!.braves.some((b) => db.get(state.cards[b]!.cardNo).abilities.some((a) => a.kind === 'handImmune' && a.granted))) return true;
    return db
      .get(state.cards[id]!.cardNo)
      .abilities.some((a) => a.kind === 'handImmune' && !a.granted && a.levels.includes(level) && conditionHolds(state, id, a.if, false, false, db));
  });
}

/**
 * การห้ามในการต่อสู้ยังมีผลอยู่ไหม (กฎทางการ): ข้อความมีระยะเวลา "ในการต่อสู้นี้" = มีผลแม้ต้นเหตุออกจากสนามแล้ว (Q31518) ·
 * ไม่มีระยะเวลา ("คู่แข่งสั่งใช้เบิร์สไม่ได้") = เฉพาะระหว่างที่ต้นเหตุยังให้ผล: ออกจากสนาม / Advent ทับ / Lv ไม่ถึง / เบรฟหลุด = หมดผลทันที
 * และกลับมาเข้าเงื่อนไขในการต่อสู้เดิม = มีผลอีก (Q7633 / Q29563 / Q1353)
 */
export function battleBanActive(state: GameState, db: CardDatabase, kind: BattleBanKind): boolean {
  const from = state.battle?.banFrom?.[kind];
  return !from || from.some((b) => banSourceActive(state, db, b));
}
/**
 * เอฟเฟกต์ "เมื่อโจมตี/ป้องกัน" ที่ไม่บอกระยะเวลา ยังให้ผลอยู่ไหม (BP+ / เจ็ม / ไม่ถูกป้องกัน / เงื่อนไขการป้องกัน)
 * Q&A ทางการ: เลเวลตก (Q29238 BP+ · Q13339 / Q15695 เจ็ม · Q14949 ไม่ถูกป้องกัน) / Advent ทับ / ออกจากสนาม (Q7633) = หมดผล · กลับมาถึงเลเวล = มีผลอีก
 * เงื่อนไขที่ตรวจครั้งเดียวตอนโจมตี (จำนวนการ์ดในมือ ฯลฯ) ไม่ตรวจซ้ำ (Q8050) · เฉพาะ "ระหว่าง Seal" / "ขณะรวมร่าง" ต้องยังจริง (Q9751)
 */
export function whileSourceActive(state: GameState, db: CardDatabase, b: BattleBanSource): boolean {
  const card = state.cards[b.cardId];
  if (!card || card.cardNo !== b.cardNo) return false;
  const holder = b.host ?? b.cardId;
  if (!(state.players.p1.field.includes(holder) || state.players.p2.field.includes(holder)) || effectsNegated(state, db, holder)) return false;
  if (b.host && !grantSources(state, b.host).includes(b.cardId)) return false;
  return db.get(card.cardNo).abilities.some((ab) => {
    if (ab.kind !== 'trigger' || ab.source !== b.source) return false;
    if (b.host ? !grantedForHost(state, ab, b.cardId, b.host) : !ab.levels.includes(cardLevel(state, db, b.cardId))) return false;
    const cond = ab.if ? JSON.stringify(ab.if) : '';
    if (!cond || cond.includes('"any"') || cond.includes('"not"')) return true;
    if (cond.includes('"sealed":true') && !isSealed(state, card.owner)) return false;
    return !cond.includes('"selfBraved":true') || state.cards[holder]!.braves.length > 0;
  });
}
function banSourceActive(state: GameState, db: CardDatabase, b: BattleBanSource): boolean {
  const battle = state.battle!;
  const onField = (id: string) => state.players.p1.field.includes(id) || state.players.p2.field.includes(id);
  const card = state.cards[b.cardId];
  if (!card || card.cardNo !== b.cardNo) return false;
  if (!onField(b.fighter) || battle.left?.includes(b.fighter) || (battle.attackerId !== b.fighter && !battle.blockers.includes(b.fighter))) return false;
  const holder = b.host ?? b.cardId;
  if (!onField(holder) || effectsNegated(state, db, holder)) return false;
  if (b.host && !grantSources(state, b.host).includes(b.cardId)) return false;
  const gives = db.get(card.cardNo).abilities.some((ab) => {
    if (ab.kind !== 'trigger' || ab.source !== b.source) return false;
    if (b.host ? !grantedForHost(state, ab, b.cardId, b.host) : !ab.levels.includes(cardLevel(state, db, b.cardId))) return false;
    // "ระหว่าง Seal" / "ขณะรวมร่าง" ต้องยังจริงอยู่ · "ถ้ามีโซลคอร์วางอยู่" ตรวจตอนโจมตีครั้งเดียว
    return !ab.if || JSON.stringify(ab.if).includes('"soulOnSelf"') || conditionHolds(state, holder, ab.if, false, false, db);
  });
  if (!gives) return false;
  return !b.while || conditionHolds(state, b.cardId, b.while, false, false, db);
}

/**
 * ในการต่อสู้นี้ผู้เล่นนี้ใช้การ์ดในมือไม่ได้ (ดีไวน์เชน = ช่วง Flash · สุดยอด-เทพมารวายุ `all` = ทุกทาง)
 * "การ์ดในมือเราไม่รับผลเอฟเฟกต์ของคู่แข่ง" = ใช้ได้ตามปกติ (Q&A ทางการ Q7632 / Q20746 / Q25635)
 */
export function handUseBanned(state: GameState, db: CardDatabase, player: PlayerId, all = false): boolean {
  return (all ? state.battle?.noHandAll : state.battle?.noHandFlash) === player && battleBanActive(state, db, all ? 'handAll' : 'hand') && !handImmune(state, db, player);
}

/** Quick ของผู้เล่นนี้ใช้คอร์จากการ์ดบนสนามได้ (ไซเลนท์ฮิล: แอทแท็คสเต็ปของเรา) */
/**
 * BS30 คราวน์-เครน: อัญเชิญการ์ดสปิริตที่มีเอฟเฟกต์ชื่อ "Quick" ในแอทแท็คสเต็ป = ต้องเลือกสปิริตของคู่แข่งที่จะเสื่อมสภาพ (ใบละ 1 ตัวต่อคราวน์-เครน)
 * แล้วคอสต์ที่อัญเชิญ -คอสต์ของตัวที่เสื่อมสภาพ · null = ไม่เกี่ยว
 */
export function quickSummonExhaust(state: GameState, db: CardDatabase, player: PlayerId, cardId: string): { sources: StaticSource[]; candidates: string[]; need: number } | null {
  if (state.phase !== 'attack') return null;
  const def = db.get(state.cards[cardId]!.cardNo);
  if (def.type !== 'spirit' || !textHas(def, 'Quick')) return null;
  const sources = staticSources(state, db, [player], 'quickSummonExhaust');
  if (sources.length === 0) return null;
  const opp: PlayerId = player === 'p1' ? 'p2' : 'p1';
  const candidates = state.players[opp].field.filter((id) => {
    const t = db.get(state.cards[id]!.cardNo).type;
    return (t === 'spirit' || t === 'brave') && state.cards[id]!.state === 'refresh' && !sources.some((src) => effectBlocked(state, db, src.cardId, id)) && !exhaustImmuneSource(state, db, id);
  });
  return { sources, candidates, need: Math.min(sources.length, candidates.length) };
}

/** BS30 พิทาย่า: การ์ดนี้ (ในมือ) ตอนอัญเชิญทำลายสปิริตของเราที่ตรงตัวกรองได้ไม่เกิน max ตัว · ตัวละคอสต์ -per · null = ไม่มี */
export function summonDestroyReduce(state: GameState, db: CardDatabase, player: PlayerId, cardId: string): { source: number; candidates: string[]; max: number; per: number } | null {
  const def = db.get(state.cards[cardId]!.cardNo);
  const ab = def.abilities.find((a) => a.kind === 'summonDestroyReduce');
  if (ab?.kind !== 'summonDestroyReduce') return null;
  const candidates = state.players[player].field.filter((id) => isSpiritCard(state, db, id) && matchesFilter(state, db, id, ab.filter));
  return { source: ab.source, candidates, max: ab.max, per: ab.per };
}

/** BS30 กังหันปีกรวมพลัง: คอร์บนการ์ดของเราที่ใช้จ่าย [Quick] ได้เหมือนคอร์ในรีเสิร์ฟ */
export function quickExtraCores(state: GameState, db: CardDatabase, player: PlayerId): string[] {
  return staticSources(state, db, [player], 'quickCoresAsReserve').flatMap((src) => state.cards[src.cardId]?.cores ?? []);
}

export function quickAnyCores(state: GameState, db: CardDatabase, player: PlayerId): boolean {
  if (state.phase !== 'attack' || state.turnPlayer !== player) return false;
  return state.players[player].field.some((id) => {
    if (effectsNegated(state, db, id)) return false;
    const level = cardLevel(state, db, id);
    return db
      .get(state.cards[id]!.cardNo)
      .abilities.some((a) => a.kind === 'quickAnyCores' && a.levels.includes(level) && conditionHolds(state, id, a.if, false, false, db));
  });
}

/** ผล "คอร์นำออกไม่ได้" ของคู่แข่ง ไม่ถึงการ์ดนี้ (Shield / ไม่รับผลเอฟเฟกต์ของคู่แข่ง · Q13452) */
const coreLockShielded = (state: GameState, db: CardDatabase, sourceId: string, cardId: string): boolean =>
  state.cards[sourceId]!.owner !== state.cards[cardId]!.owner && effectBlocked(state, db, sourceId, cardId);

/** การ์ดนี้ไม่ถูกถอดคอร์โดยคู่แข่ง (คานิคอง) */
export function coreRemovalImmune(state: GameState, db: CardDatabase, cardId: string): boolean {
  return coreRemovalImmuneSource(state, db, cardId) !== null;
}

/** การ์ดต้นเหตุที่ทำให้การ์ดนี้ไม่ถูกถอดคอร์โดยคู่แข่ง (ไว้เรืองแสงตอนกันได้จริง) */
export function coreRemovalImmuneSource(state: GameState, db: CardDatabase, cardId: string): StaticSource | null {
  const owner = state.cards[cardId]!.owner;
  // BS23 เซฟิโร-แอรีส (bothSides): การ์ดของผู้เล่นทุกคน = ดูผู้ให้ผลทั้งสองฝ่าย
  for (const id of [...state.players.p1.field, ...state.players.p2.field]) {
    const abilities = db.get(state.cards[id]!.cardNo).abilities;
    if (!abilities.some((a) => a.kind === 'coreRemovalImmune' && (a.bothSides || state.cards[id]!.owner === owner))) continue;
    if (effectsNegated(state, db, id)) continue;
    const level = cardLevel(state, db, id);
    const hit = abilities.find(
        (a) =>
          a.kind === 'coreRemovalImmune' &&
          (a.bothSides || state.cards[id]!.owner === owner) &&
          a.levels.includes(level) &&
          conditionHolds(state, id, a.if, false, false, db) &&
          (!a.self || id === cardId) &&
          matchesFilter(state, db, cardId, a.filter) &&
          !coreLockShielded(state, db, id, cardId),
      );
    if (hit) return { cardId: id, source: hit.source };
  }
  return null;
}

/** เงื่อนไขเบิร์สเพิ่มเติมของผู้เล่นนี้ (อากุนิอัส) */
export function extraBurstEvents(state: GameState, db: CardDatabase, player: PlayerId, burstDef?: CardDef): string[] {
  return state.players[player].field.flatMap((id) => {
    const level = cardLevel(state, db, id);
    return db
      .get(state.cards[id]!.cardNo)
      .abilities.flatMap((a) =>
        a.kind === 'burstAlsoOn' && a.levels.includes(level) && (!a.color || (!!burstDef && burstDef.colors.includes(a.color))) && conditionHolds(state, id, a.if, false, false, db) ? a.events : [],
      );
  });
}

/** BS29 อวาลานช์-ไบซัน -โหมดป้อมปราการ-: เบิร์สนี้ "ไลฟ์ของเราถือว่าเป็น N" */
export function burstLifeAs(state: GameState, db: CardDatabase, player: PlayerId, burstDef: CardDef): number | undefined {
  for (const id of state.players[player].field) {
    if (effectsNegated(state, db, id)) continue;
    const level = cardLevel(state, db, id);
    for (const a of db.get(state.cards[id]!.cardNo).abilities)
      if (a.kind === 'burstAlsoOn' && a.lifeAs && a.levels.includes(level) && conditionHolds(state, id, a.if, false, false, db) && nameHas(burstDef, a.lifeAs.names)) return a.lifeAs.life;
  }
  return undefined;
}

/** กติกาที่อนุญาตให้อัญเชิญการ์ดในแทรชด้วย action summon ตอนนี้ (null = ไม่ได้) */
export function trashSummonRule(state: GameState, db: CardDatabase, player: PlayerId, cardId: string): { soulPayment: boolean } | null {
  const p = state.players[player];
  if (!p.trashCards.includes(cardId)) return null;
  const def = db.get(state.cards[cardId]!.cardNo);
  if (def.type !== 'spirit' && def.type !== 'brave') return null;
  const flash = state.battle?.flash;
  const timingOk = (t: 'main' | 'attackFlash') =>
    t === 'main' ? !flash && state.phase === 'main' && state.turnPlayer === player : !!flash && state.phase === 'attack' && flash.priority === player;
  let rule: { soulPayment: boolean } | null = null;
  const allow = (soul: boolean) => {
    rule = rule ? { soulPayment: rule.soulPayment && soul } : { soulPayment: soul };
  };
  for (const ab of def.abilities) {
    if (ab.kind === 'trashSummon' && ab.self && timingOk(ab.timing)) allow(!!ab.soulPayment);
  }
  for (const id of p.field) {
    if (effectsNegated(state, db, id)) continue;
    const level = cardLevel(state, db, id);
    for (const ab of db.get(state.cards[id]!.cardNo).abilities) {
      if (ab.kind !== 'trashSummon' || ab.self || !ab.levels.includes(level) || !timingOk(ab.timing)) continue;
      if (ab.filter && !matchesFilter(state, db, cardId, ab.filter)) continue;
      allow(!!ab.soulPayment);
    }
  }
  return rule;
}

/**
 * "อัญเชิญ/วางไม่ได้ถ้าไม่จ่ายคอสต์ (อย่างน้อย N)" (minSummonPay): คอสต์หลังลดต่ำกว่า N = อัญเชิญไม่ได้เลย
 * (ทางการ Q18936 เคย์: คอสต์ถูกลดเหลือ 0 = อัญเชิญไม่ได้ · Q24448 กราวนด์-ออฟ-โรโร: ได้สัญลักษณ์ลดคอสต์ = วางไม่ได้)
 */
export function minPayBlocked(state: GameState, db: CardDatabase, player: PlayerId, def: CardDef, base: number = def.cost): boolean {
  const min = def.abilities.find((a) => a.kind === 'minSummonPay');
  if (min?.kind !== 'minSummonPay' || def.cardNo.endsWith('#accel')) return false;
  return payableCostInner(state, db, player, def, base) < min.min;
}

function payableCostRaw(state: GameState, db: CardDatabase, player: PlayerId, def: CardDef, base: number): number {
  // BS28 เทพมารช้าง: ในการต่อสู้นี้ คอสต์ Accel ของการ์ดในมือเรา -N (accelCostDef = cardNo ลงท้าย #accel)
  if (def.cardNo.endsWith('#accel')) {
    const down = (state.battle?.accelCostDown ?? []).filter((x) => x.player === player).reduce((n, x) => n + x.amount, 0);
    if (down > 0) base = Math.max(0, base - down);
    return accelPayable(state, db, player, def, base);
  }
  const n = payableCostInner(state, db, player, def, base);
  // BS12 ทรูธ-อีเด็น: อัญเชิญไม่ได้ถ้าไม่จ่ายอย่างน้อย N คอสต์
  const min = def.abilities.find((a) => a.kind === 'minSummonPay');
  return min?.kind === 'minSummonPay' ? Math.max(min.min, n) : n;
}

/**
 * คอสต์ Accel: ใช้ช่องลดคอสต์ของ Accel กับเจ็มที่มีจริงบนสนามเท่านั้น · Accel ไม่ใช่การอัญเชิญ และไม่ใช่ช่องลดคอสต์มุมซ้ายบนของการ์ด
 * = ไม่รับผล "เมื่อเราอัญเชิญการ์ดสปิริต เจ็มเพิ่ม" (No.24 ทริปเปิลเฮฟวี่ · Q14986) และผลที่เปลี่ยน/ห้าม/เพิ่มสัญลักษณ์ลดคอสต์ของการ์ด (Q1005 / Q307 / Q30311) · Forum 1586006338591395932
 */
function accelPayable(state: GameState, db: CardDatabase, player: PlayerId, def: CardDef, base: number): number {
  return payableCostInner(state, db, player, { ...def, abilities: [] }, base);
}

let reductionAltDepth = 0;
function payableCostInner(state: GameState, db: CardDatabase, player: PlayerId, def: CardDef, base: number): number {
  // BS16 แนวกางเขนแห่งดวงดาว: สัญลักษณ์ลดคอสต์สีหนึ่งถือว่าเป็นอีกสีด้วย = ลองทั้งสองแบบ เอาที่ถูกกว่า
  const accel = def.cardNo.endsWith('#accel');
  if (reductionAltDepth === 0 && !accel) {
    for (const id of state.players[player].field) {
      if (effectsNegated(state, db, id)) continue;
      const lv = cardLevel(state, db, id);
      for (const ab of db.get(state.cards[id]!.cardNo).abilities) {
        if (ab.kind !== 'reductionAlso' || !ab.levels.includes(lv)) continue;
        if (ab.if && !conditionHolds(state, id, ab.if, false, false, db)) continue;
        if (ab.filter.types && !ab.filter.types.includes(def.type)) continue;
        if (ab.filter.color && !def.colors.includes(ab.filter.color)) continue;
        const have = def.reduction[ab.from] ?? 0;
        if (have <= 0) continue;
        reductionAltDepth++;
        try {
          let best = payableCostInner(state, db, player, def, base);
          for (let k = 1; k <= Math.min(ab.count, have); k++) {
            const alt = { ...def.reduction, [ab.from]: have - k, [ab.to]: (def.reduction[ab.to] ?? 0) + k };
            if (!alt[ab.from]) delete alt[ab.from];
            best = Math.min(best, payableCostInner(state, db, player, { ...def, reduction: alt }, base));
          }
          return best;
        } finally {
          reductionAltDepth--;
        }
      }
    }
  }
  const full = def.abilities.some(
    (a) => a.kind === 'fullReductionIfAlly' && state.players[player].field.some((id) => (a.includes ? db.get(state.cards[id]!.cardNo).name.includes(a.name) : db.get(state.cards[id]!.cardNo).name === a.name)),
  );
  if (full) return Math.max(0, base - Object.values(def.reduction).reduce<number>((n, v) => n + (v ?? 0), 0));
  // ฮาคุโดวโทคาเงะ: คู่แข่งอัญเชิญการ์ดสปิริตคอสต์ดั้งเดิมไม่เกิน N ใช้สัญลักษณ์ลดคอสต์ไม่ได้
  if (!accel && def.type === 'spirit' && noReductionFor(state, db, player, def)) return base;
  // BS19 สัตว์ทะเล กูโร: ในการต่อสู้นี้ การ์ดเมจิคในมือถือว่าไม่มีสัญลักษณ์ลดคอสต์ (ได้รับเพิ่มก็ไม่มี Q20246)
  {
    const nr = state.battle?.magicNoReduction;
    if (!accel && nr && nr.player === player && def.type === 'magic' && !(nr.exceptText && textHas(def, nr.exceptText))) return base;
  }
  // BS16 ไวท์แคร็ก: ระหว่างที่คู่แข่งไม่ได้เซ็ทเบิร์ส ได้รับสัญลักษณ์ลดคอสต์เพิ่ม
  // BS24 เด็คเมาน์เทน: เมนสเต็ป สัญลักษณ์ลดคอสต์สีอื่นของการ์ดสปิริต/อัลติเมทคอสต์ต่ำ ถือว่าไม่มี
  if (!accel && state.phase === 'main' && (def.type === 'spirit' || def.type === 'ultimate')) {
    for (const src of staticSources(state, db, ['p1', 'p2'], 'reductionOnlyColors')) {
      const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'reductionOnlyColors' && x.source === src.source);
      if (a?.kind !== 'reductionOnlyColors' || def.cost > a.maxCost || !conditionHolds(state, src.cardId, a.if, false, false, db)) continue;
      const red: typeof def.reduction = {};
      for (const [c, k] of Object.entries(def.reduction) as [SymbolColor, number][]) if ((a.colors as string[]).includes(c)) red[c] = k;
      def = { ...def, reduction: red };
    }
  }
  for (const ab of def.abilities) {
    if (ab.kind !== 'handReductionBonus') continue;
    const opp = state.players[player === 'p1' ? 'p2' : 'p1'];
    if (ab.ifOpponentNoBurst && (opp.burst || opp.partner?.burst)) continue;
    const red = { ...def.reduction };
    for (const [c, k] of Object.entries(ab.reduction) as [SymbolColor, number][]) red[c] = (red[c] ?? 0) + k;
    def = { ...def, reduction: red, abilities: def.abilities.filter((x) => x !== ab) };
  }
  const reductionTotal = Object.values(def.reduction).reduce<number>((n, v) => n + (v ?? 0), 0);
  if (reductionTotal === 0) return base;
  // "เมื่ออัญเชิญการ์ดที่ชื่อมีคำ ... สปิริตนี้เจ็มเพิ่ม" (ปะกุกุ)
  const summonGems: { color: SymbolColor; from: string }[] = [];
  for (const id of state.players[player].field) {
    for (const ab of db.get(state.cards[id]!.cardNo).abilities) {
      if (accel || ab.kind !== 'summonSymbol' || effectsNegated(state, db, id)) continue;
      // BS24 หอดนตรีริธมิค: Spirit Soul ของสปิริตคอสต์ต่ำถือว่าไม่มี
      if (ab.filter?.types?.includes('ultimate') && spiritSoulNullSource(state, db, id)) continue;
      if (ab.nameIncludes && !nameHas(def, ab.nameIncludes)) continue;
      // Spirit Soul: "เมื่อเราทำการอัญเชิญการ์ดอัลติเมท"
      if (ab.filter?.types && !ab.filter.types.includes(def.type)) continue;
      // SD24 โนวา Spirit Soul ∞: เจ็มสีเดียวกับการ์ดอัลติเมทที่อัญเชิญ
      if (ab.filter?.color && !def.colors.includes(ab.filter.color)) continue;
      // BS29 คาเมเลโอปุส: "การ์ดสปิริตที่มีคอสต์เดิมตั้งแต่ 7" (ผู้เล่นรายงาน 86.8.5: เคยได้เจ็มกับการ์ดทุกคอสต์)
      if (ab.filter?.minCost !== undefined && def.cost < ab.filter.minCost) continue;
      if (ab.filter?.maxCost !== undefined && def.cost > ab.filter.maxCost) continue;
      if (!ab.levels.includes(cardLevel(state, db, id)) || !conditionHolds(state, id, ab.if, false, false, db)) continue;
      // BS15 นางฟ้าร่อน: สปิริตดีว่าทุกตัวของเราได้รับเจ็ม = เจ็ม × จำนวนตัว
      // P16 เอ็กซ์ซี้ดร้า: สปิริตที่ตรงตัวกรองแต่ละตัวให้เจ็มเอง (ตัวที่เอฟเฟกต์ไร้ผล / ถูกลบ Spirit Soul = ไม่ให้)
      if (ab.allies) {
        for (const x of state.players[player].field) {
          if (!matchesFilter(state, db, x, ab.allies) || effectsNegated(state, db, x)) continue;
          if (ab.filter?.types?.includes('ultimate') && spiritSoulNullSource(state, db, x)) continue;
          for (let i = 0; i < ab.count; i++) summonGems.push({ color: ab.color, from: x });
        }
        continue;
      }
      const k = ab.perAllies ? countAllies(state, db, player, ab.perAllies) : 1;
      for (let i = 0; i < ab.count * k; i++) summonGems.push({ color: ab.color, from: id });
    }
  }
  // ไม่มีการ์ด "เจ็มถือว่าเป็นสี...ด้วย" บนสนาม: เจ็มแต่ละเม็ดมีสีเดียว นับตามสีได้เลย (เร็ว)
  // SD24 โนวา: สัญลักษณ์ลดคอสต์ของการ์ดนี้ถือว่าเป็นหลายสี
  const slotAlso = def.abilities.find((a) => a.kind === 'reductionAlsoColors' && !a.allies);
  const extraSlotColors: string[] = slotAlso?.kind === 'reductionAlsoColors' ? [...slotAlso.colors] : [];
  // BS28 ซาเคีย: การ์ดบนสนามของเราให้สัญลักษณ์ลดคอสต์ของการ์ดในมือที่ตรงตัวกรองถือว่าเป็นสีนี้ด้วย
  for (const id of state.players[player].field) {
    if (effectsNegated(state, db, id)) continue;
    const lv = cardLevel(state, db, id);
    for (const a of db.get(state.cards[id]!.cardNo).abilities) {
      if (accel || a.kind !== 'reductionAlsoColors' || !a.allies || !a.levels.includes(lv)) continue;
      if (a.attackStepOnly && state.phase !== 'attack') continue;
      if (a.allies.types && !a.allies.types.includes(def.type)) continue;
      for (const c of a.colors) if (!extraSlotColors.includes(c)) extraSlotColors.push(c);
    }
  }
  if (extraSlotColors.length === 0 && !state.players[player].field.some((id) => hasSymbolAlso(db, state.cards[id]!.cardNo)) && ultimateAlsoColors(state, db, player).length === 0) {
    const symbols = { ...fieldSymbols(state, db, player) };
    for (const { color } of summonGems) symbols[color] = (symbols[color] ?? 0) + 1;
    let reduced = 0;
    for (const [color, max] of Object.entries(def.reduction) as [SymbolColor, number][]) reduced += Math.min(max, symbols[color] ?? 0);
    return Math.max(0, base - reduced);
  }
  // เจ็มทีละเม็ด: สีที่เม็ดนั้นใช้ได้ ("เจ็มถือว่าเป็นสี...ด้วย" = หลายสี แต่ยังเป็นเจ็ม 1 เม็ด ลดคอสต์ได้ 1 ช่องเท่านั้น)
  // เจ็มที่ได้เพิ่มตอนอัญเชิญเป็นเจ็มของสปิริตนั้น = "เจ็มถือว่าเป็นสี...ด้วย" มีผลด้วย (คาเมเลโอปุส · Q&A ทางการ Q30324 · ผู้เล่นรายงาน 86.13.3)
  const gems: string[][] = summonGems.map(({ color, from }) => [color, ...gemAlsoColors(state, db, from, color)]);
  for (const id of state.players[player].field) {
    for (const g of cardGems(state, db, id).gems) for (let i = 0; i < g.count; i++) gems.push([g.color, ...g.also]);
  }
  // BS28 ลักษมณะ: เจ็มของการ์ดที่วางนอกมือถือว่าอยู่บนฟิลด์ (เหมือน fieldSymbols · ผู้เล่นรายงาน 86.8.5: สตรองดรอว์ไม่ลดคอสต์)
  for (const id of state.players[player].hand) {
    if (!(state.shownCards ?? []).includes(id)) continue;
    const odef = db.get(state.cards[id]!.cardNo);
    if (!odef.abilities.some((a) => a.kind === 'outsideSymbol')) continue;
    for (const [color, n] of Object.entries(odef.symbols) as [SymbolColor, number][]) for (let i = 0; i < n; i++) gems.push([color]);
  }
  // ช่องลดคอสต์ทีละช่อง แล้วจับคู่เจ็ม → ช่อง ให้ลดได้มากที่สุด (เจ็มหนึ่งเม็ดใช้ได้ช่องเดียว)
  const slots: string[][] = [];
  for (const [color, max] of Object.entries(def.reduction) as [SymbolColor, number][]) for (let i = 0; i < (max ?? 0); i++) slots.push(color === 'ultimate' ? [color] : [color, ...extraSlotColors]);
  const owner: (number | undefined)[] = slots.map(() => undefined);
  const tryGem = (g: number, seen: boolean[]): boolean => {
    for (let k = 0; k < slots.length; k++) {
      if (seen[k] || !gems[g]!.some((c) => slots[k]!.includes(c))) continue;
      seen[k] = true;
      if (owner[k] === undefined || tryGem(owner[k]!, seen)) {
        owner[k] = g;
        return true;
      }
    }
    return false;
  };
  let reduced = 0;
  for (let g = 0; g < gems.length && reduced < slots.length; g++) if (tryGem(g, [])) reduced++;
  return Math.max(0, base - reduced);
}

/** การ์ดสปิริตนี้ของผู้เล่นนี้ใช้สัญลักษณ์ลดคอสต์ไม่ได้ (การ์ดของคู่แข่งห้ามไว้) */
export function noReductionFor(state: GameState, db: CardDatabase, player: PlayerId, def: CardDef): boolean {
  return noReductionSources(state, db, player, def).length > 0;
}

/** การ์ดของคู่แข่งที่ทำให้การ์ดสปิริตนี้ใช้สัญลักษณ์ลดคอสต์ไม่ได้ (ฮาคุโดวโทคาเงะ) */
export function noReductionSources(state: GameState, db: CardDatabase, player: PlayerId, def: CardDef): StaticSource[] {
  const opp = state.players[player === 'p1' ? 'p2' : 'p1'];
  const out: StaticSource[] = [];
  // BS30 แพนกอน: ผู้เล่นทุกคน (การ์ดของเราเองด้วย)
  for (const id of state.players[player].field) {
    if (effectsNegated(state, db, id)) continue;
    const level = cardLevel(state, db, id);
    for (const a of db.get(state.cards[id]!.cardNo).abilities)
      if (a.kind === 'opponentNoReduction' && a.bothSides && a.levels.includes(level) && def.cost <= a.maxCost && (!a.types || a.types.includes(def.type)) && conditionHolds(state, id, a.if, false, false, db)) out.push({ cardId: id, source: a.source });
  }
  for (const id of opp.field) {
    if (effectsNegated(state, db, id)) continue;
    const level = cardLevel(state, db, id);
    for (const a of db.get(state.cards[id]!.cardNo).abilities) {
      if (a.kind === 'opponentNoReduction' && a.levels.includes(level) && def.cost <= a.maxCost && (!a.types || a.types.includes(def.type)) && conditionHolds(state, id, a.if, false, false, db)) out.push({ cardId: id, source: a.source });
    }
  }
  return out;
}

/**
 * อัญเชิญ/ใช้การ์ดนี้แล้ว "ไม่ได้ลดคอสต์" เพราะการ์ดของคู่แข่ง (ฮาคุโดวโทคาเงะ): คืนต้นเหตุเฉพาะเมื่อสัญลักษณ์บนสนามลดคอสต์ได้จริง
 * (ไม่มีสัญลักษณ์ให้ลดอยู่แล้ว = ไม่ได้ทำให้จ่ายแพงขึ้น ไม่ต้องเรืองแสง)
 */
export function noReductionBlocked(state: GameState, db: CardDatabase, player: PlayerId, def: CardDef, base: number): StaticSource[] {
  if (def.type !== 'spirit') return [];
  const src = noReductionSources(state, db, player, def);
  if (src.length === 0) return [];
  const symbols = fieldSymbols(state, db, player);
  const couldReduce = (Object.entries(def.reduction) as [SymbolColor, number][]).some(([color, max]) => max > 0 && (symbols[color] ?? 0) > 0);
  return couldReduce && base > 0 ? src : [];
}

/** ความสามารถ handCostDelta ที่มีผลกับการ์ดในมือใบนี้ตอนนี้ (สนามของเจ้าของ + สนามคู่แข่งที่ bothPlayers) */
function handCostDeltaList(state: GameState, db: CardDatabase, cardId: string): { src: StaticSource; delta: number }[] {
  const card = state.cards[cardId]!;
  const opp = card.owner === 'p1' ? 'p2' : 'p1';
  const out: { src: StaticSource; delta: number }[] = [];
  for (const [side, ids] of [[card.owner, state.players[card.owner].field], [opp, state.players[opp].field]] as const) {
    for (const id of ids) {
      if (effectsNegated(state, db, id)) continue;
      const level = cardLevel(state, db, id);
      for (const ab of db.get(state.cards[id]!.cardNo).abilities) {
        if (ab.kind !== 'handCostDelta' || !ab.levels.includes(level)) continue;
        if (side !== card.owner && !ab.bothPlayers && !ab.oppOnly) continue;
        // BS28 อิโบอิโนะคอง: การ์ดในมือของคู่แข่งเท่านั้น
        if (ab.oppOnly && side === card.owner) continue;
        if (!matchesFilter(state, db, cardId, ab.filter)) continue;
        if (ab.ownAttackStepOnly && (state.phase !== 'attack' || state.turnPlayer !== card.owner)) continue;
        if (ab.ownMainStepOnly && (state.phase !== 'main' || state.turnPlayer !== card.owner)) continue;
        if (ab.mainStepOnly && state.phase !== 'main') continue;
        if (ab.selfInBattle && !(state.battle && (state.battle.attackerId === id || state.battle.blockers.includes(id)))) continue;
        if (ab.if && !conditionHolds(state, id, ab.if, false, false, db)) continue;
        const k = ab.perOutside ? outsideCount(state, db, side, ab.perOutside) : 1;
        if (k > 0) out.push({ src: { cardId: id, source: ab.source }, delta: ab.delta * k });
      }
    }
  }
  return out;
}

/** การ์ดบนสนามของเราที่ทำให้คอสต์ของการ์ดในมือใบนี้เปลี่ยน ("แอทแท็คสเต็ปของเรา: เมจิคในมือคอสต์ -1" ทริคสเตอร์) */
export function handCostDeltaSources(state: GameState, db: CardDatabase, cardId: string): StaticSource[] {
  const card = state.cards[cardId]!;
  const owner = state.players[card.owner];
  if (!owner.hand.includes(cardId) || (state.shownCards ?? []).includes(cardId)) return [];
  const out: StaticSource[] = handCostDeltaList(state, db, cardId).filter((x) => x.delta !== 0).map((x) => x.src);
  out.push(...handCostPerSources(state, db, cardId));
  return out;
}

/** BS11 ฮะจิริว / ตราแห่งเพลิงรบ: คอสต์ในมือ +delta ต่อสปิริตของเราที่ตรงตัวกรอง (คืนต้นเหตุพร้อมค่าที่เปลี่ยน) */
function handCostPerList(state: GameState, db: CardDatabase, cardId: string): { src: StaticSource; delta: number }[] {
  const card = state.cards[cardId]!;
  const owner = state.players[card.owner];
  const out: { src: StaticSource; delta: number }[] = [];
  const count = (f: CardFilter) => owner.field.filter((x) => isSpiritCard(state, db, x) && matchesFilter(state, db, x, f)).length;
  for (const ab of db.get(card.cardNo).abilities) {
    if (ab.kind !== 'handCostPer' || !ab.self) continue;
    const n = ab.perOutside ? outsideCount(state, db, card.owner, ab.per) : count(ab.per);
    if (n > 0) out.push({ src: { cardId, source: ab.source }, delta: ab.delta * n });
  }
  for (const id of owner.field) {
    if (effectsNegated(state, db, id)) continue;
    const level = cardLevel(state, db, id);
    for (const ab of db.get(state.cards[id]!.cardNo).abilities) {
      if (ab.kind !== 'handCostPer' || ab.self || !ab.levels.includes(level) || !matchesFilter(state, db, cardId, ab.filter)) continue;
      const n = ab.perOutside ? outsideCount(state, db, card.owner, ab.per) : count(ab.per);
      if (n > 0) out.push({ src: { cardId: id, source: ab.source }, delta: ab.delta * n });
    }
  }
  return out;
}

function handCostPerDelta(state: GameState, db: CardDatabase, cardId: string): number {
  return handCostPerList(state, db, cardId).reduce((n, x) => n + x.delta, 0);
}

function handCostPerSources(state: GameState, db: CardDatabase, cardId: string): StaticSource[] {
  return handCostPerList(state, db, cardId).map((x) => x.src);
}

let checkingAllColor = false;
/** BS11 ยาเท็นโดว: แอทแท็คสเต็ปของผู้เล่นทุกคน สีและเจ็มของการ์ดบนสนามทั้งหมดกลายเป็นสีนี้ (null = ไม่มีผล) */
export function allColorOverride(state: GameState, db: CardDatabase): CardDef['colors'][number] | null {
  if (state.phase !== 'attack' || checkingAllColor) return null;
  checkingAllColor = true;
  try {
    for (const p of ['p1', 'p2'] as const) {
      for (const id of state.players[p].field) {
        const ab = db.get(state.cards[id]!.cardNo).abilities.find((a) => a.kind === 'allColorAttackStep');
        if (ab?.kind !== 'allColorAttackStep' || !ab.levels.includes(cardLevel(state, db, id)) || effectsNegated(state, db, id)) continue;
        return ab.color;
      }
    }
    return null;
  } finally {
    checkingAllColor = false;
  }
}

/** ข้อความเอฟเฟกต์มีคีย์เวิร์ด "Shield" ธรรมดา (ไม่ใช่ Ultra Shield / Heavy Shield) */
const PLAIN_SHIELD = (e: unknown) => {
  const t = (e as { text?: string })?.text;
  return typeof t === 'string' && /Shield\s*:/.test(t.replace(/(Ultra|Heavy) Shield/g, ''));
};

/** บรรทัดนี้คือ Ultra Shield จริง (กันอัลติเมท + เมจิค และเขียนคำว่า Ultra Shield) · "ไม่รับผลเอฟเฟกต์ของคู่แข่ง" เฉย ๆ (โคลุตโต / เดสเปียร์ส) ไม่ใช่ Ultra Shield */
const isUltraShield = (def: CardDef, a: { source: number; types?: readonly string[] }) =>
  !!a.types?.includes('ultimate') && a.types.includes('magic') && /Ultra Shield/.test((def.effects[a.source] as { text?: string } | undefined)?.text ?? '');

/** Shield ที่เบรฟที่รวมร่างให้ผู้รวมร่างนี้ นับว่า "มี" ด้วย (ทางการ Q3268 · อิมาจิน = เฉพาะฝั่งนั้น · Forum 1586327627835117620 เทพมารมายา) */
function braveGivesShield(state: GameState, db: CardDatabase, cardId: string, test: (def: CardDef, a: Extract<CardDef['abilities'][number], { kind: 'effectImmune' }>) => boolean): boolean {
  if (effectsNegated(state, db, cardId)) return false;
  return grantSources(state, cardId).some((b) => {
    const def = db.get(state.cards[b]!.cardNo);
    return def.abilities.some(
      (a) => a.kind === 'effectImmune' && !!a.granted && a.scope === 'self' && test(def, a) && grantedForHost(state, a as { side?: 'right' | 'left' }, b, cardId) && conditionHolds(state, cardId, a.if, false, false, db),
    );
  });
}

/** BS39 เทพมารสายฟ้า "ที่มี Shield/Ultra Shield": มี Shield ธรรมดา (ของตัวเอง หรือได้รับจากการ์ดของเรา เช่น สถานที่ศักดิ์สิทธิ์ต้องห้าม / อควา-เอลิซิออน) = effectImmune ที่บรรทัดข้อความเป็น "Shield :" */
export function hasPlainShield(state: GameState, db: CardDatabase, cardId: string): boolean {
  const card = state.cards[cardId];
  if (!card) return false;
  const owner = state.players[card.owner];
  if (!owner.field.includes(cardId)) return false;
  if (braveGivesShield(state, db, cardId, (def, a) => PLAIN_SHIELD(def.effects[a.source]))) return true;
  const tDef = db.get(card.cardNo);
  for (const id of owner.field) {
    if (effectsNegated(state, db, id)) continue;
    const src = db.get(state.cards[id]!.cardNo);
    const lv = cardLevel(state, db, id);
    for (const a of src.abilities) {
      if (a.kind !== 'effectImmune' || a.granted || a.scope === 'allNexus' || !a.levels.includes(lv) || !PLAIN_SHIELD(src.effects[a.source])) continue;
      if (!conditionHolds(state, id, a.if, false, false, db)) continue;
      const sc = a.scope;
      const ok =
        sc === 'self'
          ? id === cardId
          : 'ownFamily' in sc
            ? tDef.family.includes(sc.ownFamily)
            : 'ownNamed' in sc
              ? nameHas(tDef, sc.ownNamed)
              : 'own' in sc
                ? matchesFilter(state, db, cardId, sc.own)
                : cardColors(state, db, cardId).includes(sc.ownColor);
      if (ok) return true;
    }
  }
  return false;
}

/** BS11 โอนิมารุ: การ์ดนี้มี Ultra Shield (ข้อความการ์ดเอง หรือได้รับจากการ์ดของเรา เช่น ชิโอมาเนกิ) · Ultra Shield = กันอัลติเมทและเมจิคด้วย (PX15 คูเกล-ฮอร์น กันแค่สปิริต/อัลติเมท/เบรฟ = ไม่ใช่) */
export function hasUltraShield(state: GameState, db: CardDatabase, cardId: string): boolean {
  const card = state.cards[cardId];
  if (!card) return false;
  const owner = state.players[card.owner];
  if (!owner.field.includes(cardId)) return false;
  if (braveGivesShield(state, db, cardId, isUltraShield)) return true;
  const tDef = db.get(card.cardNo);
  const lv = cardLevel(state, db, cardId);
  // ของตัวเอง: Ultra Shield = effectImmune scope self ที่กันอัลติเมทด้วย
  if (!effectsNegated(state, db, cardId) && tDef.abilities.some((a) => a.kind === 'effectImmune' && a.scope === 'self' && !a.granted && a.levels.includes(lv) && isUltraShield(tDef, a) && conditionHolds(state, cardId, a.if, false, false, db)))
    return true;
  for (const id of owner.field) {
    if (id === cardId || effectsNegated(state, db, id)) continue;
    const hl = cardLevel(state, db, id);
    const src = db.get(state.cards[id]!.cardNo);
    for (const a of src.abilities) {
      if (a.kind !== 'effectImmune' || a.scope === 'self' || a.scope === 'allNexus' || a.granted || !a.levels.includes(hl) || !isUltraShield(src, a)) continue;
      if (!conditionHolds(state, id, a.if, false, false, db)) continue;
      const sc = a.scope;
      const ok =
        'ownFamily' in sc
          ? tDef.family.includes(sc.ownFamily)
          : 'ownNamed' in sc
            ? nameHas(tDef, sc.ownNamed)
            : 'own' in sc
              ? matchesFilter(state, db, cardId, sc.own)
              : cardColors(state, db, cardId).includes(sc.ownColor);
      if (ok) return true;
    }
  }
  return false;
}

let checkingCopy = false;
/** BS11 ฮะจิริว: การ์ดที่สปิริตนี้ก๊อปปี้ Lv / BP / เจ็ม (null = ไม่มี) · การ์ดที่ให้ผลเองไม่ก๊อปปี้ (กันวนซ้ำ) */
function statCopySourceRaw(state: GameState, db: CardDatabase, cardId: string): string | null {
  if (checkingCopy) return null;
  const card = state.cards[cardId];
  if (!card) return null;
  const owner = state.players[card.owner];
  if (!owner.field.includes(cardId)) return null;
  const def = db.get(card.cardNo);
  if (def.type !== 'spirit' || def.abilities.some((a) => a.kind === 'copyStatsAllies')) return null;
  checkingCopy = true;
  try {
    for (const id of owner.field) {
      if (id === cardId) continue;
      const ab = db.get(state.cards[id]!.cardNo).abilities.find((a) => a.kind === 'copyStatsAllies');
      if (ab?.kind !== 'copyStatsAllies' || effectsNegated(state, db, id)) continue;
      if (!ab.levels.includes(cardLevel(state, db, id)) || !conditionHolds(state, id, ab.if, false, false, db)) continue;
      if (matchesFilter(state, db, cardId, ab.filter)) return id;
    }
    return null;
  } finally {
    checkingCopy = false;
  }
}

/** BS11 โฮมุระแมนดริล: [เอฟเฟกต์ทำลาย BP] ของการ์ดนี้ ขอบเขต +amount / ทะลุ Ultra Shield */
export function bpDestroyBoostFor(state: GameState, db: CardDatabase, cardId: string): { amount: number; pierce: boolean; src: StaticSource[] } | null {
  const card = state.cards[cardId];
  if (!card) return null;
  const def = db.get(card.cardNo);
  const out = { amount: 0, pierce: false, src: [] as StaticSource[] };
  // BS21 ยาชิกานิด: Charge ของสปิริตเราไม่ทำงาน
  if (chargeOffSource(state, db, card.owner)) return null;
  // BS12: ของการ์ดบนสนามเอง (ตามเลเวล) + ที่เบรฟให้ผู้รวมร่าง (Charge ของไชนิ่ง-ซอร์ด)
  for (const id of state.players[card.owner].field) {
    if (effectsNegated(state, db, id)) continue;
    const level = cardLevel(state, db, id);
    const entries = [
      ...db.get(state.cards[id]!.cardNo).abilities.filter((a) => a.kind === 'bpDestroyBoost' && !a.granted && a.levels.includes(level)).map((ab) => ({ ab, src: id })),
      ...state.cards[id]!.braves.flatMap((b) => db.get(state.cards[b]!.cardNo).abilities.filter((a) => a.kind === 'bpDestroyBoost' && a.granted).map((ab) => ({ ab, src: b }))),
    ];
    for (const { ab, src } of entries) {
      if (ab.kind !== 'bpDestroyBoost') continue;
      if (ab.nameIncludes && !nameHas(def, ab.nameIncludes)) continue;
      if (ab.fromTypes && !ab.fromTypes.includes(def.type)) continue;
      if (ab.from && !matchesFilter(state, db, cardId, ab.from)) continue;
      if (ab.ownAttackStepOnly && !(state.phase === 'attack' && state.turnPlayer === card.owner)) continue;
      if (!conditionHolds(state, id, ab.if, false, false, db)) continue;
      out.amount += ab.amount * (ab.perAllies ? countAllies(state, db, card.owner, ab.perAllies) : 1);
      out.pierce ||= !!ab.pierceShield;
      out.src.push({ cardId: src, source: ab.source });
    }
  }
  // BS26 อัลโลเบลดเดอร์: ในการต่อสู้นี้ (ของการ์ดนี้เอง)
  if (card.battleBpDestroy) {
    out.amount += card.battleBpDestroy.amount;
    out.src.push({ cardId, source: card.battleBpDestroy.source });
  }
  return out.src.length ? out : null;
}

/** BS11 ลองฟิลด์: ในเทิร์นนี้เอฟเฟกต์ของการ์ดนี้ถือว่าได้ส่งโซลคอร์ลงแทรชแล้ว (คืนต้นเหตุ) */
export function soulCostFreeSource(state: GameState, db: CardDatabase, cardId: string): StaticSource | null {
  const card = state.cards[cardId];
  if (!card) return null;
  const e = (state.soulCostFree ?? []).find((x) => x.player === card.owner && x.turn === state.turn && nameHas(db.get(card.cardNo), x.names));
  return e ? { cardId: e.cardId, source: e.source } : null;
}

/** BS11 เดย์เบรค-เธิร์ด: "สปิริตนี้จะไม่ถูกทำลาย" ที่มีผลอยู่ */
export function indestructibleSource(state: GameState, db: CardDatabase, cardId: string): StaticSource | null {
  const card = state.cards[cardId];
  if (!card || !state.players[card.owner].field.includes(cardId) || effectsNegated(state, db, cardId)) return null;
  const lv = cardLevel(state, db, cardId);
  for (const ab of db.get(card.cardNo).abilities) {
    if (ab.kind === 'indestructible' && ab.levels.includes(lv) && conditionHolds(state, cardId, ab.if, false, false, db)) return { cardId, source: ab.source };
  }
  return null;
}

/** การ์ดที่มีความสามารถนี้ (ไม่ถูกปิดเอฟเฟกต์ เลเวลตรง) อยู่บนสนามของผู้เล่นเหล่านี้ */
function fieldHas(state: GameState, db: CardDatabase, players: readonly PlayerId[], kind: Ability['kind']): boolean {
  return staticSources(state, db, players, kind).length > 0;
}

/** การ์ดต้นเหตุของความสามารถถาวร (บรรทัดเอฟเฟกต์ที่ทำงาน) ใช้ส่ง event ให้หน้าเว็บเรืองแสงการ์ดนั้น */
export interface StaticSource {
  cardId: string;
  source: number;
}

/** การ์ดบนสนามของผู้เล่นเหล่านี้ที่มีความสามารถถาวรชนิดนี้ทำงานอยู่ (เลเวลตรง · ไม่ถูกปิดเอฟเฟกต์) */
/** การ์ดที่รอ (待機状態) ของ player: ยังนับเจ็ม / จำนวนสปิริต / ความสามารถถาวร (กฎทางการ Ver.17.0) */
export function waitingOf(state: GameState, player: PlayerId): string[] {
  return (state.depleting ?? []).filter((id) => state.cards[id]?.waiting && !state.cards[id]!.waiting!.detached && state.cards[id]!.owner === player);
}
/** การ์ดบนสนาม + การ์ดที่รอ */
export function presentIds(state: GameState, player: PlayerId): string[] {
  const w = waitingOf(state, player);
  return w.length ? [...state.players[player].field, ...w] : state.players[player].field;
}

export function staticSources(state: GameState, db: CardDatabase, players: readonly PlayerId[], kind: Ability['kind']): StaticSource[] {
  const out: StaticSource[] = [];
  for (const p of players) {
    for (const id of presentIds(state, p)) {
      const abilities = db.get(state.cards[id]!.cardNo).abilities;
      // ไม่มีความสามารถชนิดนี้: ไม่ต้องคำนวณเลเวล/การลบล้าง (ถูกเรียกบ่อยมาก)
      if (!abilities.some((a) => a.kind === kind)) continue;
      if (effectsNegated(state, db, id)) continue;
      const level = cardLevel(state, db, id);
      for (const a of abilities) {
        if (a.kind === kind && 'levels' in a && a.levels.includes(level) && !timingLocked(state, db, id, a)) out.push({ cardId: id, source: a.source });
      }
    }
  }
  return out;
}

/** BS28 ลีฟวิ่ง การ์กอยล์: การ์ดที่ทำให้สปิริตนี้ (มีการ์ดอยู่ใต้) รวมร่างไม่ได้ */
export function braveBanUnderSource(state: GameState, db: CardDatabase, hostId: string): StaticSource | null {
  const host = state.cards[hostId];
  if (!host || !(host.under?.length ?? 0)) return null;
  const opp = host.owner === 'p1' ? 'p2' : 'p1';
  return staticSources(state, db, [opp], 'braveBanUnder')[0] ?? null;
}

/** BS28 เอลชา: แอทแท็คสเต็ปของเจ้าของเทิร์น การ์ดของเจ้าของเทิร์นที่ตรงตัวกรองของ negateUnderOppAttackStep (ฝั่งที่ไม่ใช่เจ้าของเทิร์น) สูญเสียเอฟเฟกต์ */
function underOppAttackNegator(state: GameState, db: CardDatabase, cardId: string): StaticSource | null {
  const c = state.cards[cardId];
  if (state.phase !== 'attack' || !c || c.owner !== state.turnPlayer || !state.players[c.owner].field.includes(cardId)) return null;
  const holder = c.owner === 'p1' ? 'p2' : 'p1';
  if (!state.players[holder].field.some((id) => db.get(state.cards[id]!.cardNo).abilities.some((a) => a.kind === 'negateUnderOppAttackStep'))) return null;
  if (checkingNegation) return null;
  checkingNegation = true;
  try {
    for (const id of state.players[holder].field) {
      if (effectsLostNow(state, db, id)) continue;
      const level = cardLevel(state, db, id);
      for (const a of db.get(state.cards[id]!.cardNo).abilities) {
        if (a.kind === 'negateUnderOppAttackStep' && a.levels.includes(level) && matchesFilter(state, db, cardId, a.filter)) return { cardId: id, source: a.source };
      }
    }
    return null;
  } finally {
    checkingNegation = false;
  }
}

/**
 * BS12 โดจิ ห้ามงคล (ตามคำอธิบายทางการ): การ์ดสปิริตบนสนามที่มีเอฟเฟกต์ [เมื่อสปิริตนี้ถูกอัญเชิญ] ของตัวเอง
 * = เอฟเฟกต์ทั้งหมดของการ์ดนั้นไม่ทำงาน · ตัวที่ไม่รับผลเอฟเฟกต์ของโดจิ (ชีลด์ ฯลฯ) ไม่โดน
 */
function dojiNegator(state: GameState, db: CardDatabase, cardId: string): StaticSource | null {
  const c = state.cards[cardId];
  if (!c || !state.players[c.owner].field.includes(cardId)) return null;
  const def = db.get(c.cardNo);
  // เฉพาะการ์ดสปิริต: เบรฟ (แม้อยู่เดี่ยวเป็นสปิริต) มีแค่ [เมื่อเบรฟนี้ถูกอัญเชิญ] ไม่ใช่ [เมื่อสปิริตนี้ถูกอัญเชิญ] → ไม่โดน
  if (def.type !== 'spirit') return null;
  if (!def.abilities.some((a) => a.kind === 'trigger' && !a.granted && (Array.isArray(a.on) ? a.on : [a.on]).includes('summon'))) return null;
  checkingNegation = true;
  try {
    for (const p of ['p1', 'p2'] as const) {
      for (const id of state.players[p].field) {
        if (id === cardId || effectsLostNow(state, db, id)) continue;
        for (const a of db.get(state.cards[id]!.cardNo).abilities) {
          if (a.kind !== 'noSummonTriggers' || a.all || a.triggerOnly || !a.levels.includes(cardLevel(state, db, id))) continue;
          if (effectBlocked(state, db, id, cardId)) continue;
          return { cardId: id, source: a.source };
        }
      }
    }
    return null;
  } finally {
    checkingNegation = false;
  }
}

/** การ์ดที่ทำให้เอฟเฟกต์ของการ์ดนี้ไม่ทำงาน (เลิฟพรินเซส / เมียวโอดาบแดง) · ถูกปิดด้วยเอฟเฟกต์ในเทิร์นนี้ (เมจิค) = null */
export function negatedBy(state: GameState, db: CardDatabase, cardId: string): StaticSource | null {
  const c = state.cards[cardId];
  if (!c || !effectsNegated(state, db, cardId)) return null;
  {
    const doji = dojiNegator(state, db, cardId);
    if (doji) return doji;
    const under = underOppAttackNegator(state, db, cardId);
    if (under) return under;
  }
  const def = db.get(c.cardNo);
  const opp = c.owner === 'p1' ? 'p2' : 'p1';
  for (const id of state.players[opp].field) {
    if (effectsLostNow(state, db, id)) continue;
    const level = cardLevel(state, db, id);
    for (const a of db.get(state.cards[id]!.cardNo).abilities) {
      if (
        a.kind === 'negateOpponentNexus' &&
        def.type === 'nexus' &&
        !nameHas(def, a.unlessNamed) &&
        (!a.fewerCoresThanUnder || c.cores.length < underTotal(state, c.owner)) &&
        a.levels.includes(level) &&
        conditionHolds(state, id, a.if, false, false, db)
      ) {
        return { cardId: id, source: a.source };
      }
      if (a.kind === 'negateOpponentEffects' && state.phase === 'attack' && opp === state.turnPlayer && a.levels.includes(level) && negationCost(state, db, cardId) <= a.maxCost && !shieldedFrom(state, db, id, cardId)) {
        return { cardId: id, source: a.source };
      }
      if (a.kind === 'negateOpponentSpirits') {
        const src = costNegator(state, db, cardId);
        if (src && src.cardId === id) return src;
      }
    }
  }
  return null;
}

/** ทาเนงาชิมะ: เด็คของผู้เล่นทุกคนจะไม่ถูกทิ้ง */
/** การ์ดที่มี "เด็คจะไม่ถูกทิ้ง" ทำงานอยู่ (เลเวล + เงื่อนไข if) */
export function noMillSources(state: GameState, db: CardDatabase): StaticSource[] {
  const out = staticSources(state, db, ['p1', 'p2'], 'noMill').filter((src) => {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'noMill' && x.source === src.source);
    return a?.kind === 'noMill' && conditionHolds(state, src.cardId, a.if, false, false, db);
  });
  // BS19 เดดเอนด์ฟิลด์: เมจิคบนฟิลด์ที่มี noMill (staticSources ไม่เห็นโซนนี้)
  for (const p of BOTH_PLAYERS) {
    for (const z of allZones(state, p)) {
      for (const id of z.fieldMagics ?? []) {
        const a = db.get(state.cards[id]!.cardNo).abilities.find((x) => x.kind === 'noMill');
        if (a) out.push({ cardId: id, source: a.source });
      }
    }
  }
  return out;
}

export function millBlocked(state: GameState, db: CardDatabase, by?: PlayerId): boolean {
  if (!by) return noMillSources(state, db).length > 0;
  return millBlockSources(state, db, by).length > 0;
}

/** การ์ดที่ทำให้เด็คไม่ถูกทิ้ง (ผู้ทิ้งเด็ค = by) · BS15 คาสเซิลโกเล็ม: ของคู่แข่งที่เป็นสปิริตคอสต์ไม่เกิน N / เน็กซัส ไม่มีผลในแอทแท็คสเต็ปของ by */
export function millBlockSources(state: GameState, db: CardDatabase, by: PlayerId): StaticSource[] {
  const all = noMillSources(state, db).filter((src) => {
    // BS17 เพนตัน: เฉพาะเด็คของเจ้าของการ์ด (ผู้ทิ้ง = คู่แข่ง)
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'noMill' && x.source === src.source);
    return !(a?.kind === 'noMill' && a.ownOnly && state.cards[src.cardId]!.owner === by);
  });
  // BS17 เพนตัน / พาวเวอร์ดาวน์: ในเทิร์นนี้ เด็คของผู้เล่นนั้นจะไม่ถูกทิ้ง
  for (const t of state.noMillTurns ?? []) if (t.turn === state.turn && t.player !== by) all.push({ cardId: t.cardId, source: t.source });
  if (all.length === 0 || state.phase !== 'attack' || state.turnPlayer !== by) return all;
  const ignorers: { cardId: string; maxCost: number }[] = [];
  for (const src of staticSources(state, db, [by], 'ignoreOppNoMill')) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'ignoreOppNoMill' && x.source === src.source);
    if (a?.kind === 'ignoreOppNoMill') ignorers.push({ cardId: src.cardId, maxCost: a.maxCost });
  }
  if (ignorers.length === 0) return all;
  return all.filter((src) => {
    const c = state.cards[src.cardId]!;
    if (c.owner === by) return true;
    const d = db.get(c.cardNo);
    // การ์ดที่ไม่รับผลเอฟเฟกต์ของคาสเซิลโกเล็ม (เช่น ทาเนงาชิมะมีโซลคอร์ = ไม่รับผลอัลติเมทของคู่แข่ง) = "เด็คไม่ถูกทิ้ง" ยังมีผล (ผู้เล่นรายงาน 86.8.13)
    return !ignorers.some((g) => !effectBlocked(state, db, g.cardId, src.cardId) && (d.type === 'nexus' || (['spirit', 'brave'].includes(d.type) && fieldCost(state, db, src.cardId) <= g.maxCost)));
  });
}

/** คิชูด็อก: จั่วตั้งแต่ 2 ใบในครั้งเดียวโดยเอฟเฟกต์ = การ์ดบนสนาม/ในมือของฝ่ายนั้นไปใต้สุดเด็ค */
export function multiDrawPunished(state: GameState, db: CardDatabase): boolean {
  return fieldHas(state, db, ['p1', 'p2'], 'multiDrawPunish');
}

/** ลองเคพ: ไลฟ์ของผู้เล่นนี้เสียหายจากสปิริตคู่แข่งได้ 1 เม็ดต่อตัวต่อเทิร์น */
/** ในเทิร์นนี้ ไลฟ์ของ defender ไม่ลดลงจากการโจมตีของการ์ดนี้ (ลิมิเต็ดบาเรีย: คอสต์ตั้งแต่ / BSC01 เบิร์สต์แบริเออร์: สปิริตคอสต์ไม่เกิน) */
/** BS24 ซิลลิมาไนต์: การ์ดของ defender ที่ทำให้สปิริตคู่แข่ง (ต้นเหตุ) ที่มีเจ็ม N เม็ดพอดีทำให้ไลฟ์ลดไม่ได้ */
export function symbolLifeShieldSource(state: GameState, db: CardDatabase, defender: PlayerId, causeId: string): StaticSource | null {
  const cause = state.cards[causeId];
  if (!cause || cause.owner === defender || !['spirit', 'brave'].includes(db.get(cause.cardNo).type)) return null;
  for (const src of staticSources(state, db, [defender], 'symbolLifeShield')) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'symbolLifeShield' && x.source === src.source);
    if (a?.kind !== 'symbolLifeShield' || !conditionHolds(state, src.cardId, a.if, false, false, db)) continue;
    if (state.players[cause.owner].field.includes(causeId) && cardSymbolTotal(state, db, causeId) === a.symbols) return src;
  }
  return null;
}

const BOTH_PLAYERS = ['p1', 'p2'] as const;
/** BS19 เมจิคบนฟิลด์ (ของผู้เล่นคนใดก็ได้) ที่มีผลกับผู้เล่นทุกคน: noVoidGain = เดดเอนด์ฟิลด์ · noHandGain / noSelfDeplete = เอเมอรัลด์ฟิลด์ */
export function fieldRuleSource(state: GameState, db: CardDatabase, flag: 'noVoidGain' | 'noHandGain' | 'noSelfDeplete' | 'noEffectRefresh' | 'magicOwnSymbolColors' | 'noTrashToHand'): StaticSource | null {
  for (const p of BOTH_PLAYERS) {
    for (const z of allZones(state, p)) {
      for (const id of z.fieldMagics ?? []) {
        const a = db.get(state.cards[id]!.cardNo).abilities.find((x) => x.kind === 'fieldLock' && x[flag]);
        if (a) return { cardId: id, source: a.source };
      }
    }
  }
  return null;
}
let checkingLevelOne = false;
/** BS21 บีฮีมอธ: คู่แข่งของ player มีการ์ดที่ทำให้สปิริตของ player ถือว่าเป็น Lv1 (กันวนซ้ำ: เลเวลของการ์ดต้นเหตุไม่ขึ้นกับผลนี้) */
function oppLevelOneActive(state: GameState, db: CardDatabase, player: PlayerId): boolean {
  if (checkingLevelOne) return false;
  const opp = player === 'p1' ? 'p2' : 'p1';
  if (!state.players[opp].field.some((id) => db.get(state.cards[id]!.cardNo).abilities.some((a) => a.kind === 'oppLevelOne'))) return false;
  checkingLevelOne = true;
  try {
    for (const src of staticSources(state, db, [opp], 'oppLevelOne')) {
      const ab = db.get(state.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'oppLevelOne' && a.source === src.source);
      if (ab?.kind === 'oppLevelOne' && state.players[opp].field.includes(src.cardId) && conditionHolds(state, src.cardId, ab.if, false, false, db)) return true;
    }
    return false;
  } finally {
    checkingLevelOne = false;
  }
}

export function fieldVoidLockSource(state: GameState, db: CardDatabase): StaticSource | null {
  return fieldRuleSource(state, db, 'noVoidGain') ?? staticWithIf(state, db, 'voidGainLock');
}
/** ความสามารถถาวรชนิดนี้ของผู้เล่นคนใดก็ได้ ที่เงื่อนไข if จริงตอนนี้ */
function staticWithIf(state: GameState, db: CardDatabase, kind: 'voidGainLock' | 'trashCoreLock'): StaticSource | null {
  for (const src of staticSources(state, db, ['p1', 'p2'], kind)) {
    const ab = db.get(state.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === kind && a.source === src.source);
    if ((ab?.kind === 'voidGainLock' || ab?.kind === 'trashCoreLock') && conditionHolds(state, src.cardId, ab.if, false, false, db)) return src;
  }
  return null;
}
/** BS21 แบท-บันนี่เกิร์ล: ผู้เล่นทุกคนนำคอร์ในแทรชไปวางบนฟิลด์/รีเสิร์ฟด้วยเอฟเฟกต์ไม่ได้ */
export function trashCoreLockSource(state: GameState, db: CardDatabase): StaticSource | null {
  return staticWithIf(state, db, 'trashCoreLock');
}
/** BS21 ยาชิกานิด: การ์ดของคู่แข่งที่ทำให้ Charge ของสปิริตของ player ไม่ทำงาน */
export function chargeOffSource(state: GameState, db: CardDatabase, player: PlayerId): StaticSource | null {
  return staticSources(state, db, [player === 'p1' ? 'p2' : 'p1'], 'oppChargeOff')[0] ?? null;
}
/** BS21 ดิสต์-ลักเซียน: คอสต์ขั้นต่ำของผู้รวมร่างที่เบรฟของ player ต้องใช้ (ไม่มี = null) */
export function oppBraveMinCostFor(state: GameState, db: CardDatabase, player: PlayerId): number | null {
  let min: number | null = null;
  for (const src of staticSources(state, db, [player === 'p1' ? 'p2' : 'p1'], 'oppBraveMinCost')) {
    if (!state.players[state.cards[src.cardId]!.owner].field.includes(src.cardId)) continue;
    const ab = db.get(state.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'oppBraveMinCost' && a.source === src.source);
    if (ab?.kind === 'oppBraveMinCost') min = Math.max(min ?? 0, ab.cost);
  }
  return min;
}
/** BS19 นักปราชญ์เพนตัน: การ์ดของ player ที่เสื่อมสภาพแทนการจ่ายคอสต์เมจิคได้ตอนนี้ (แอทแท็คสเต็ปของผู้เล่นทุกคน · ยังฟื้นสภาพอยู่) */
export function magicExhaustPaySources(state: GameState, db: CardDatabase, player: PlayerId): { cardId: string; amount: number; source: number }[] {
  if (state.phase !== 'attack') return [];
  const out: { cardId: string; amount: number; source: number }[] = [];
  for (const src of staticSources(state, db, [player], 'magicExhaustPay')) {
    if (state.cards[src.cardId]!.state !== 'refresh' || out.some((o) => o.cardId === src.cardId)) continue;
    const ab = db.get(state.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'magicExhaustPay' && a.source === src.source);
    if (ab?.kind === 'magicExhaustPay') out.push({ cardId: src.cardId, amount: ab.amount, source: ab.source });
  }
  return out;
}
/** BS19 รังของราชาแมลงมาร: การ์ดที่ให้ player อัญเชิญด้วย Quick ไม่จ่ายคอสต์ (แอทแท็คสเต็ป · ยังไม่ได้ใช้ในเทิร์นนี้) */
export function quickFreeSource(state: GameState, db: CardDatabase, player: PlayerId): StaticSource | null {
  if (state.phase !== 'attack' || (state.quickFreeUsed ?? []).some((u) => u.player === player && u.turn === state.turn)) return null;
  return staticSources(state, db, [player], 'quickFree')[0] ?? null;
}
/** BS19 เฟลมฟิลด์: เมจิคบนฟิลด์ (ของผู้เล่นคนใดก็ได้) ที่ทำให้สปิริตนี้ไม่เสื่อมสภาพ / ไม่กลับขึ้นมือ-เด็คโดยเอฟเฟกต์ */
export function fieldLockSource(state: GameState, db: CardDatabase, cardId: string, what: 'noExhaust' | 'noBounce'): StaticSource | null {
  const card = state.cards[cardId];
  if (card && what === 'noExhaust' && state.players[card.owner].field.includes(cardId) && db.get(card.cardNo).type !== 'ultimate' && isSpiritCard(state, db, cardId)) {
    const st = staticSources(state, db, ['p1', 'p2'], 'noEffectExhaustAll')[0];
    if (st) return st;
  }
  if (!card || !BOTH_PLAYERS.some((p) => allZones(state, p).some((z) => (z.fieldMagics ?? []).length > 0))) return null;
  if (!state.players[card.owner].field.includes(cardId) || db.get(card.cardNo).type === 'ultimate' || !isSpiritCard(state, db, cardId)) return null;
  for (const p of BOTH_PLAYERS) {
    for (const z of allZones(state, p)) {
      for (const id of z.fieldMagics ?? []) {
        const a = db.get(state.cards[id]!.cardNo).abilities.find((x) => x.kind === 'fieldLock' && x[what]);
        if (a) return { cardId: id, source: a.source };
      }
    }
  }
  return null;
}

/** BS27 สตีมสเนค: การ์ดนี้ไม่เสื่อมสภาพโดยเอฟเฟกต์ของคู่แข่ง (คืนการ์ดต้นเหตุ) */
export function exhaustImmuneSource(state: GameState, db: CardDatabase, cardId: string): { cardId: string; source: number } | null {
  const card = state.cards[cardId];
  if (!card) return null;
  const lock = fieldLockSource(state, db, cardId, 'noExhaust');
  if (lock) return lock;
  for (const id of state.players[card.owner].field) {
    if (effectsNegated(state, db, id)) continue;
    const lv = cardLevel(state, db, id);
    for (const a of db.get(state.cards[id]!.cardNo).abilities)
      if (a.kind === 'exhaustImmuneAllies' && a.levels.includes(lv) && matchesFilter(state, db, cardId, a.filter) && conditionHolds(state, id, a.if, false, false, db)) return { cardId: id, source: a.source };
  }
  return null;
}

/** BS27 ไวท์ไรเดอร์: เมนสเต็ปของผู้เล่นนี้ อัญเชิญการ์ด def จ่ายด้วยคอร์ในรีเสิร์ฟของคู่แข่งได้ (คืนการ์ดต้นเหตุ) */
export function oppReservePaySource(state: GameState, db: CardDatabase, player: PlayerId, cardId: string): { cardId: string; source: number } | null {
  if (state.phase !== 'main' || state.turnPlayer !== player || state.battle) return null;
  for (const id of state.players[player].field) {
    if (effectsNegated(state, db, id)) continue;
    const lv = cardLevel(state, db, id);
    for (const a of db.get(state.cards[id]!.cardNo).abilities) if (a.kind === 'payWithOppReserve' && a.levels.includes(lv) && matchesFilter(state, db, cardId, a.filter)) return { cardId: id, source: a.source };
  }
  return null;
}

export function lifeShielded(state: GameState, db: CardDatabase, defender: PlayerId, attackerId: string): boolean {
  if (symbolLifeShieldSource(state, db, defender, attackerId)) return true;
  if (lowBpLifeShieldSource(state, db, defender, attackerId)) return true;
  if (levelLifeShieldSource(state, db, defender, attackerId)) return true;
  return (state.lifeShields ?? []).some((l) => {
    if (l.player !== defender || l.turn !== state.turn) return false;
    const cost = fieldCost(state, db, attackerId);
    if (cost < l.minCost) return false;
    if (l.maxCost !== undefined && cost > l.maxCost) return false;
    if (l.spiritsOnly && db.get(state.cards[attackerId]!.cardNo).type === 'ultimate') return false;
    if (l.braved && (state.cards[attackerId]!.braves.length === 0)) return false;
    if (l.costs && !l.costs.includes(cost)) return false;
    if (l.refreshedOnly && state.cards[attackerId]!.state !== 'refresh') return false;
    if (l.maxAttackerCores !== undefined && state.cards[attackerId]!.cores.length > l.maxAttackerCores) return false;
    return true;
  });
}

/** BS27 โอริวโต: การ์ดของ defender ที่ทำให้การโจมตีของผู้โจมตี (สปิริต Lv N / อัลติเมท Lv M ขณะเรามีอัลติเมท) ไม่ลดไลฟ์ */
export function levelLifeShieldSource(state: GameState, db: CardDatabase, defender: PlayerId, attackerId: string): StaticSource | null {
  const atk = state.cards[attackerId];
  if (!atk) return null;
  const type = db.get(atk.cardNo).type;
  for (const src of staticSources(state, db, [defender], 'levelLifeShield')) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'levelLifeShield' && x.source === src.source);
    if (a?.kind !== 'levelLifeShield' || !conditionHolds(state, src.cardId, a.if, false, false, db)) continue;
    const lv = cardLevel(state, db, attackerId);
    if ((type === 'spirit' || type === 'brave') && lv === a.spiritLevel) return src;
    if (type === 'ultimate' && a.ultLevel !== undefined && lv === a.ultLevel && state.players[defender].field.some((x) => db.get(state.cards[x]!.cardNo).type === 'ultimate')) return src;
  }
  return null;
}

/** BS17 อาซาเอล: การ์ดของ defender ที่ทำให้การโจมตีของผู้โจมตี BP ไม่เกิน N ไม่ลดไลฟ์ */
export function lowBpLifeShieldSource(state: GameState, db: CardDatabase, defender: PlayerId, attackerId: string): StaticSource | null {
  for (const src of staticSources(state, db, [defender], 'lowBpLifeShield')) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'lowBpLifeShield' && x.source === src.source);
    if (a?.kind === 'lowBpLifeShield' && conditionHolds(state, src.cardId, a.if, false, false, db) && currentBp(state, db, attackerId) <= a.maxBp) return src;
  }
  return null;
}

/**
 * ความเสียหายต่อ Life ถ้าการโจมตีของ attackerId ไม่ถูกป้องกัน (คาดการณ์ ไม่แก้ state)
 * สูตรเดียวกับตอนตัดสินการต่อสู้ใน game.ts (ใช้แสดงผล เช่น แถบ Final Blow ของหน้าเว็บ)
 */
export function attackLifeDamage(state: GameState, db: CardDatabase, attackerId: string): number {
  const attacker = state.cards[attackerId];
  if (!attacker) return 0;
  const defender = attacker.owner === 'p1' ? 'p2' : 'p1';
  const extra = Object.values(extraSymbols(state, db, attackerId)).reduce<number>((n, v) => n + (v ?? 0), 0);
  const override = symbolOverrideOf(state, db, attackerId)?.count ?? null;
  const braves = attacker.braves.reduce((n, b) => n + symbolCount(db.get(state.cards[b]!.cardNo)), 0);
  let dmg = override ?? symbolCount(db.get(attacker.cardNo)) + braves + extra;
  if (state.symbolsZero?.turn === state.turn && dmg >= state.symbolsZero.minSymbols) dmg = 0;
  // BS30 ซิเบลซ่าหอกแรก: การโจมตีของตัวที่มีเจ็มตั้งแต่ N เม็ด ไม่ทำให้ไลฟ์ลด (แอทแท็คสเต็ปของผู้เล่นทุกคน)
  if (state.phase === 'attack' && staticSources(state, db, ['p1', 'p2'], 'symbolsNoLife').some((src) => {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'symbolsNoLife' && x.source === src.source);
    return a?.kind === 'symbolsNoLife' && dmg >= a.minSymbols && (!a.ownOnly || state.cards[src.cardId]!.owner !== attacker.owner);
  })) dmg = 0;
  if (symbolsZeroCard(state, attackerId, db)) dmg = 0;
  if (dmg > 0 && lifeImmuneFromAttackerSource(state, db, defender, attackerId)) dmg = 0;
  if (lifeShielded(state, db, defender, attackerId)) dmg = 0;
  if ((state.noLifeDamageCards ?? []).some((l) => l.cardId === attackerId && l.player === defender && l.turn === state.turn)) dmg = 0;
  // กำแพงผลึกขาว: ในเทิร์นนี้ไลฟ์เสียหายรวมได้ไม่เกิน 1 (ที่เสียไปแล้วหลังเริ่มมีผลนับด้วย)
  const capOne = (state.lifeCapOne ?? []).find((l) => l.player === defender && l.turn === state.turn);
  if (capOne) dmg = Math.min(dmg, Math.max(0, 1 - (capOne.used ?? 0)));
  if (dmg > 1 && perAttackLifeCapped(state, db, defender, attackerId)) dmg = 1;
  if (dmg > 0 && lifeDamageCapped(state, db, defender, attackerId)) {
    const rec = state.lifeDamageBy?.turn === state.turn && state.lifeDamageBy.player === defender ? state.lifeDamageBy : null;
    dmg = rec?.ids.includes(attackerId) ? 0 : 1;
  }
  return dmg;
}

/** SD20 โลการ์ด: การ์ดของ player ที่จำกัดไลฟ์ลดจากเอฟเฟกต์ของอัลติเมทคู่แข่ง (ultEffectLifeCap ที่เงื่อนไขเป็นจริง) */
export function ultEffectLifeCapSource(state: GameState, db: CardDatabase, player: PlayerId): StaticSource | null {
  for (const src of staticSources(state, db, [player], 'ultEffectLifeCap')) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'ultEffectLifeCap' && x.source === src.source);
    if (a?.kind === 'ultEffectLifeCap' && (!a.if || conditionHolds(state, src.cardId, a.if, false, false, db))) return src;
  }
  return null;
}

/** SD19 เบลซซิ่งเบิร์ส: ในเทิร์นนี้ การโจมตีของสปิริตคู่แข่ง (ไม่ใช่อัลติเมท) ทำให้ไลฟ์ของ player ลดลงได้ครั้งละ 1 */
export function perAttackLifeCapped(state: GameState, db: CardDatabase, player: PlayerId, attackerId: string): boolean {
  const c = state.cards[attackerId];
  if (!c || db.get(c.cardNo).type === 'ultimate') return false;
  if ((state.lifePerAttackCap ?? []).some((l) => l.player === player && l.turn === state.turn)) return true;
  // SD24 ประตูเมืองแห่งการ์กันด์: ไลฟ์ของผู้เล่นทุกคน (ความสามารถถาวรของการ์ดฝ่ายใดก็ได้)
  return staticSources(state, db, ['p1', 'p2'], 'lifePerAttackCapAll').length > 0;
}

export function lifeDamageCapTotal(state: GameState, db: CardDatabase, player: PlayerId, attackerId: string): boolean {
  return staticSources(state, db, ['p1', 'p2'], 'lifeDamageCap').some((src) => {
    const ab = db.get(state.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'lifeDamageCap' && a.source === src.source);
    return ab?.kind === 'lifeDamageCap' && (state.cards[src.cardId]!.owner === player || !!ab.bothPlayers) && !!ab.total && conditionHolds(state, src.cardId, ab.if, false, false, db) && (!ab.attacker || matchesFilter(state, db, attackerId, ab.attacker));
  });
}

/** BS22 ซิลลิมาไนต์ (lifeDamageCap.withEffects): ไลฟ์ของ player ลดจาก "เอฟเฟกต์" ของสปิริตที่มีเจ็มตั้งแต่ N เม็ดได้ไม่เกิน 1 (Q4377) */
export function effectLifeCapSource(state: GameState, db: CardDatabase, player: PlayerId, sourceId: string): StaticSource | null {
  const host = braveHostOf(state, sourceId) ?? sourceId;
  if (!state.cards[host] || !(['p1', 'p2'] as const).some((p) => state.players[p].field.includes(host)) || !isSpiritCard(state, db, host)) return null;
  for (const src of staticSources(state, db, ['p1', 'p2'], 'lifeDamageCap')) {
    const ab = db.get(state.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'lifeDamageCap' && a.source === src.source);
    if (ab?.kind !== 'lifeDamageCap' || !ab.withEffects) continue;
    if (state.cards[src.cardId]!.owner !== player && !ab.bothPlayers) continue;
    if (!conditionHolds(state, src.cardId, ab.if, false, false, db)) continue;
    if (ab.minSymbols && cardSymbolTotal(state, db, host) < ab.minSymbols) continue;
    return src;
  }
  return null;
}

export function lifeDamageCapped(state: GameState, db: CardDatabase, player: PlayerId, attackerId?: string): boolean {
  // BSC04 แบ็คสเตจ: เฉพาะผู้โจมตีที่มีเจ็มตั้งแต่ N เม็ด
  return staticSources(state, db, ['p1', 'p2'], 'lifeDamageCap').some((src) => {
    const ab = db.get(state.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'lifeDamageCap' && a.source === src.source);
    if (ab?.kind !== 'lifeDamageCap') return state.cards[src.cardId]!.owner === player;
    if (state.cards[src.cardId]!.owner !== player && !ab.bothPlayers) return false;
    if (!conditionHolds(state, src.cardId, ab.if, false, false, db)) return false;
    if (ab.attacker && !(attackerId && state.cards[attackerId] && matchesFilter(state, db, attackerId, ab.attacker))) return false;
    if (!ab.minSymbols) return true;
    return !!attackerId && !!state.cards[attackerId] && cardSymbolTotal(state, db, attackerId) >= ab.minSymbols;
  });
}

/** BSC04 เซฟี่-แอริส: เมนสเต็ป การ์ดที่ตรงตัวกรองที่ถูกอัญเชิญ ลงสนามในรูปแบบเสื่อมสภาพ (ความสามารถของผู้เล่นคนใดก็ได้) */
export function summonExhaustedSource(state: GameState, db: CardDatabase, cardId: string, byEffect = false): StaticSource | null {
  // BS27 เบรฟแอรีส: [รวมร่าง] คู่แข่งอัญเชิญการ์ดที่ตรงตัวกรองในรูปแบบเสื่อมสภาพ (ทุกสเต็ป)
  const owner = state.cards[cardId]?.owner;
  if (owner) {
    for (const host of state.players[owner === 'p1' ? 'p2' : 'p1'].field) {
      if (effectsNegated(state, db, host)) continue;
      for (const b of state.cards[host]!.braves) {
        const a = db.get(state.cards[b]!.cardNo).abilities.find((x) => x.kind === 'summonExhausted' && x.granted);
        if (a?.kind === 'summonExhausted' && matchesFilter(state, db, cardId, a.filter)) return { cardId: b, source: a.source };
      }
    }
  }
  for (const src of staticSources(state, db, ['p1', 'p2'], 'summonExhausted')) {
    const ab = db.get(state.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'summonExhausted' && a.source === src.source);
    if (ab?.kind !== 'summonExhausted' || ab.granted) continue;
    if (!ab.anyStep && state.phase !== 'main') continue;
    if (ab.byEffectOnly && !byEffect) continue;
    if (ab.opponentOnly && state.cards[src.cardId]!.owner === owner) continue;
    if (matchesFilter(state, db, cardId, ab.filter)) return src;
  }
  return null;
}

/**
 * BS23 เซฟิโร-แอรีส Lv3: คอร์บนสปิริตของผู้เล่นทุกคนถูกนำออกไม่ได้ทุกกรณี (เอฟเฟกต์ของใครก็ได้ / จ่ายคอสต์ / ย้ายคอร์เอง) ยกเว้น Tribute
 * (Tribute ยังไม่มีการ์ดในเกม) · คืนการ์ดต้นเหตุ
 * สปิริตที่ไม่รับผลเอฟเฟกต์ของเซฟิโร-แอรีสคู่แข่ง (Ultra Shield : เขียว ฯลฯ) = นำคอร์ออกได้ตามปกติ (Q&A ทางการ Q13452 · ผู้เล่นรายงาน 86.15.0)
 */
export function coreTakeLock(state: GameState, db: CardDatabase, cardId: string): StaticSource | null {
  const card = state.cards[cardId];
  if (!card || !state.players[card.owner].field.includes(cardId)) return null;
  for (const src of staticSources(state, db, ['p1', 'p2'], 'coreRemovalImmune')) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'coreRemovalImmune' && x.source === src.source);
    if (a?.kind === 'coreRemovalImmune' && a.bothSides && conditionHolds(state, src.cardId, a.if, false, false, db) && matchesFilter(state, db, cardId, a.filter) && !coreLockShielded(state, db, src.cardId, cardId)) return src;
  }
  return null;
}

/** BSC04 กาแล็กซี่เอ็กซ์โป: การ์ดนี้วางคอร์ไม่ได้ นอกจากเอฟเฟกต์ของการ์ดนี้ */
export function coreLocked(state: GameState, db: CardDatabase, cardId: string): boolean {
  const card = state.cards[cardId];
  return !!card && db.get(card.cardNo).abilities.some((a) => a.kind === 'coreLock') && !effectsNegated(state, db, cardId);
}

/** BSC04 ไดอาน่า-เฟลอร์ X: การ์ดของคู่แข่งที่ทำให้ผู้เล่นนี้อัญเชิญเบรฟในรูปแบบสปิริตไม่ได้ */
export function braveSpiritBanSource(state: GameState, db: CardDatabase, player: PlayerId): StaticSource | null {
  return staticSources(state, db, [player === 'p1' ? 'p2' : 'p1'], 'oppNoBraveSpirit')[0] ?? null;
}

/** [Quick] ของการ์ดในมือนี้: ของตัวเอง หรือได้รับจากการ์ดบนสนามของเรา (เกรย์ไนท์) */
/** BS28 เทพมารด้วง: การห้ามเบิร์สแบบ "ระหว่างที่สปิริตรวมร่างของเราโจมตี" มีผลตอนนี้ไหม */
function burstBanActive(state: GameState, b: NonNullable<GameState['burstBans']>[number]): boolean {
  if (!b.whileBravedAttacking) return true;
  const atk = state.battle ? state.cards[state.battle.attackerId] : undefined;
  return !!atk && atk.owner !== b.player && atk.braves.length > 0;
}

export function quickAbility(state: GameState, db: CardDatabase, cardId: string): Extract<Ability, { kind: 'quick' }> | undefined {
  const card = state.cards[cardId]!;
  const def = db.get(card.cardNo);
  const own = def.abilities.find((a): a is Extract<Ability, { kind: 'quick' }> => a.kind === 'quick');
  // BS28 โรดบาซิลี / รุริมอน: เฉพาะการ์ดนี้ที่อยู่นอกมือ · ในแอทแท็คสเต็ป
  if (own?.outsideOnly && !(state.shownCards ?? []).includes(cardId)) return undefined;
  if (own?.attackStepOnly && state.phase !== 'attack') return undefined;
  if (own?.if && !conditionHolds(state, cardId, own.if, false, false, db)) return undefined;
  if (own) return own;
  if (def.type !== 'spirit' || !handCards(state, card.owner).includes(cardId)) return undefined;
  for (const id of state.players[card.owner].field) {
    if (effectsNegated(state, db, id)) continue;
    const level = cardLevel(state, db, id);
    for (const a of db.get(state.cards[id]!.cardNo).abilities) {
      if (a.kind === 'grantQuick' && a.levels.includes(level) && matchesFilter(state, db, cardId, a.filter) && conditionHolds(state, id, a.if, false, false, db)) {
        return { kind: 'quick', source: -1 };
      }
    }
  }
  return undefined;
}

/**
 * Kagemusha: การ์ดในมือของ owner ที่อัญเชิญได้เมื่อ targetId (สปิริตของ owner) ตกเป็นเป้าเอฟเฟกต์ของคู่แข่ง
 * free = มีเน็กซัส (อู่พิทักษ์สวรรค์) ที่ฟื้นสภาพอยู่ให้เสื่อมสภาพเพื่ออัญเชิญฟรี
 */
export function kagemushaOptions(state: GameState, db: CardDatabase, targetId: string): { cardId: string; cost: number; payable: boolean; placeable: boolean }[] {
  const target = state.cards[targetId];
  if (!target) return [];
  const owner = target.owner;
  const p = state.players[owner];
  if (!p.field.includes(targetId) || !isSpiritLike(db.get(target.cardNo))) return [];
  // ในการต่อสู้นี้ใช้การ์ดในมือไม่ได้ (สุดยอด-เทพมารวายุ) = ใช้ Kagemusha จากมือไม่ได้
  if (handUseBanned(state, db, owner, true)) return [];
  const soul = target.cores.some((c) => state.cores[c]!.isSoul);
  if (!soul) {
    const fam = db.get(target.cardNo).family;
    const ok = p.field.some((id) => {
      if (effectsNegated(state, db, id)) return false;
      const level = cardLevel(state, db, id);
      return db.get(state.cards[id]!.cardNo).abilities.some((a) => a.kind === 'kagemushaNoSoul' && a.levels.includes(level) && a.families.some((f) => fam.includes(f)));
    });
    if (!ok) return [];
  }
  // 2VS2: การ์ดในมือ / คอร์ของที่นั่งที่ทำงานอยู่ (เรียกผ่าน asSeat ต่อที่นั่ง)
  const cores = p.reserve.length + ownField(state, owner).reduce((n, id) => n + state.cards[id]!.cores.length, 0);
  return handCards(state, owner)
    .filter((id) => db.get(state.cards[id]!.cardNo).abilities.some((a) => a.kind === 'kagemusha'))
    .map((id) => {
      const def = db.get(state.cards[id]!.cardNo);
      const cost = payableCost(state, db, owner, def);
      const need = summonMinCores(state, db, id);
      // payable = จ่ายคอสต์แล้วยังวาง Core ถึง Lv1 · placeable = อัญเชิญไม่จ่ายคอสต์แล้ววาง Core ถึง Lv1
      return { cardId: id, cost, payable: cores >= cost + need, placeable: cores >= need };
    });
}

/** เน็กซัสที่ให้อัญเชิญโดย Kagemusha ไม่จ่ายคอสต์ได้ (ฟื้นสภาพอยู่) */
export function kagemushaFreeNexus(state: GameState, db: CardDatabase, owner: PlayerId): string | undefined {
  // 2VS2: เน็กซัสของที่นั่งที่ใช้ Kagemusha เอง
  return ownField(state, owner).find((id) => {
    const card = state.cards[id]!;
    if (card.state !== 'refresh' || effectsNegated(state, db, id)) return false;
    const level = cardLevel(state, db, id);
    return db.get(card.cardNo).abilities.some((a) => a.kind === 'kagemushaFree' && a.levels.includes(level));
  });
}

export type CoreLocation =
  | { area: 'life' | 'reserve' | 'trashCores'; player: PlayerId }
  | { area: 'card'; player: PlayerId; cardId: string };

export function locateCore(state: GameState, coreId: string): CoreLocation | null {
  for (const player of ['p1', 'p2'] as const) {
    const p = state.players[player];
    if (p.life.includes(coreId)) return { area: 'life', player };
    if (p.reserve.includes(coreId)) return { area: 'reserve', player };
    if (p.trashCores.includes(coreId)) return { area: 'trashCores', player };
    for (const cardId of p.field) {
      if (state.cards[cardId]!.cores.includes(coreId)) return { area: 'card', player, cardId };
    }
  }
  // การ์ดที่รอ (待機状態): คอร์ยังอยู่บนการ์ด และผู้เล่นนำไปจ่ายคอสต์/วางบนการ์ดที่อัญเชิญได้ (เจ้าของโปรเจกต์กำหนด 86.7.0:
  // ไม่งั้นคอร์ทั้งหมดที่อยู่บนตัวที่ถูกนำออกจะใช้ไม่ได้จนเอฟเฟกต์จบ) · เอฟเฟกต์ที่เล็งการ์ดบนสนามยังไม่เห็นการ์ดใบนี้
  for (const cardId of state.depleting ?? []) {
    const card = state.cards[cardId];
    if (card && !card.waiting?.detached && card.cores.includes(coreId)) return { area: 'card', player: card.owner, cardId };
  }
  return null;
}

export function removeCore(state: GameState, coreId: string): void {
  const loc = locateCore(state, coreId);
  if (!loc) fail('CORE_NOT_FOUND', `ไม่พบ Core ${coreId}`);
  const remove = (arr: string[]) => arr.splice(arr.indexOf(coreId), 1);
  if (loc.area === 'card') remove(state.cards[loc.cardId]!.cores);
  else remove(state.players[loc.player][loc.area]);
}

export function removeFrom(arr: string[], id: string): void {
  const i = arr.indexOf(id);
  if (i < 0) throw new Error(`ไม่พบ ${id}`);
  arr.splice(i, 1);
}

export function fieldCard(state: GameState, player: PlayerId, cardId: string): CardInstance {
  if (!state.players[player].field.includes(cardId)) {
    fail('NOT_ON_FIELD', `การ์ด ${cardId} ไม่ได้อยู่บนสนามของ ${player}`);
  }
  return state.cards[cardId]!;
}

/** Burst ของผู้เล่นนี้ถูกห้ามทำงานตอนนี้หรือไม่ (เช่น โทบิคาเงะ: แอทแท็คสเต็ปของคู่แข่ง) */
export function burstBlocked(state: GameState, db: CardDatabase, player: PlayerId, burstDef?: CardDef): boolean {
  if (state.battle?.noBurst === player && battleBanActive(state, db, 'burst')) return true;
  // BS19 มิโนตา-คอร์ส: ในการต่อสู้นี้ ห้ามเบิร์สตามสี
  if (burstDef && state.battle?.noBurstColors?.player === player && burstDef.colors.some((c) => state.battle!.noBurstColors!.colors.includes(c))) return true;
  // BS12 เมียวโอบัวม่วง / อาบิส-อโพคาลิพส์: ห้ามเบิร์สใบนี้ตามคอสต์/สี
  if (burstDef && cardBanSource(state, db, player, burstDef, true)) return true;
  // BS09 ไดบีท: ในเทิร์นนี้คู่แข่งสั่งใช้เบิร์สไม่ได้ · BS28 เทพมารด้วง: เฉพาะระหว่างที่สปิริตรวมร่างของผู้ห้ามโจมตี
  if ((state.burstBans ?? []).some((b) => b.player === player && b.turn === state.turn && burstBanActive(state, b) && (!b.on || (!!burstDef && burstDef.abilities.some((a) => a.kind === 'burst' && a.on === b.on))))) return true;
  const opp = player === 'p1' ? 'p2' : 'p1';
  const ownAttack = state.turnPlayer === opp && state.phase === 'attack';
  return state.players[opp].field.some((id) => {
    if (effectsNegated(state, db, id)) return false;
    const def = db.get(state.cards[id]!.cardNo);
    const level = cardLevel(state, db, id);
    const own = def.abilities.some((a) => a.kind === 'blockOpponentBurst' && !a.granted && a.levels.includes(level) && (a.anyTurn || ownAttack) && conditionHolds(state, id, a.if, false, false, db));
    // เบรฟที่รวมร่าง: ผู้รวมร่างได้รับ (โฮทารุมารุ)
    const granted = state.cards[id]!.braves.some((b) =>
      db.get(state.cards[b]!.cardNo).abilities.some((a) => a.kind === 'blockOpponentBurst' && a.granted && (a.anyTurn || ownAttack) && conditionHolds(state, id, a.if, false, false, db)),
    );
    return own || granted;
  });
}

/**
 * หน้าเว็บ: ผู้เล่นนี้ถูกห้ามสั่งใช้เบิร์ส "ทุกใบ" อยู่ตอนนี้ไหม (แอนิเมชันโซ่ผนึกช่อง Burst · ไม่มีผลกับการเล่น)
 * นับเฉพาะการห้ามแบบไม่มีเงื่อนไขของใบเบิร์ส (ห้ามตามคอสต์/สีของเบิร์สแต่ละใบ = ไม่ผนึกทั้งช่อง)
 * scope = ช่วงที่ห้ามนานที่สุด · sources = การ์ดต้นเหตุที่รู้ได้
 */
export function burstSealOf(state: GameState, db: CardDatabase, player: PlayerId): { scope: 'always' | 'turn' | 'attackStep' | 'battle'; sources: string[] } | null {
  const opp = player === 'p1' ? 'p2' : 'p1';
  const ownAttack = state.turnPlayer === opp && state.phase === 'attack';
  const always: string[] = [];
  const attackStep: string[] = [];
  for (const id of state.players[opp].field) {
    if (effectsNegated(state, db, id)) continue;
    const level = cardLevel(state, db, id);
    const abs = [
      ...db.get(state.cards[id]!.cardNo).abilities.filter((a) => a.kind === 'blockOpponentBurst' && !a.granted && a.levels.includes(level)),
      ...state.cards[id]!.braves.flatMap((b) => db.get(state.cards[b]!.cardNo).abilities.filter((a) => a.kind === 'blockOpponentBurst' && a.granted)),
    ];
    for (const a of abs) {
      if (a.kind !== 'blockOpponentBurst' || !(a.anyTurn || ownAttack) || !conditionHolds(state, id, a.if, false, false, db)) continue;
      (a.anyTurn ? always : attackStep).push(id);
    }
  }
  if (always.length) return { scope: 'always', sources: always };
  if ((state.burstBans ?? []).some((b) => b.player === player && b.turn === state.turn && !b.on && burstBanActive(state, b))) return { scope: 'turn', sources: [] };
  if (attackStep.length) return { scope: 'attackStep', sources: attackStep };
  const b = state.battle;
  if (b?.noBurst === player && battleBanActive(state, db, 'burst')) return { scope: 'battle', sources: [b.attackerId, ...b.blockers].filter((id) => state.cards[id]?.owner === opp) };
  return null;
}

/** การ์ดนี้ประกาศโจมตีได้ตอนนี้หรือไม่ (ไม่ดูเฟส): สปิริตที่ฟื้นสภาพ และไม่ถูกห้ามโจมตีในเทิร์นนี้ */
/** BS29 Double Drive: โจมตีต่อได้อีกครั้งแม้เสื่อมสภาพ */
export function attackAgainOk(state: GameState, cardId: string): boolean {
  return state.attackAgain?.cardId === cardId && state.attackAgain.turn === state.turn && state.phase === 'attack';
}

/**
 * ignoreTax = ไม่นับ "ภาษีโจมตี" (ต้องส่งคอร์/จ่ายก่อนสั่งโจมตี: สุสานของจักรพรรดิมาร / แคพิทัลแคพิทัล / ออฟฟิงโรป / ส่งคอร์ก่อนโจมตีในเทิร์นนี้ / อาริอค)
 * ใช้กับ On Stage ("แทนการโจมตี" = ไม่ได้ประกาศโจมตี ภาษีที่เกิดตอนจะโจมตีจึงไม่เกิด · เจ้าของโปรเจกต์กำหนด 86.9.2 · ไม่พบ Q&A ทางการ)
 */
export function canAttackWith(state: GameState, db: CardDatabase, cardId: string, opts?: { ignoreTax?: boolean }): boolean {
  const card = state.cards[cardId];
  if (!card) return false;
  const def = db.get(card.cardNo);
  if (!isSpiritCard(state, db, cardId) || (card.state !== 'refresh' && !attackAgainOk(state, cardId))) return false;
  // อิมาจินเบรฟในรูปแบบสปิริตโจมตีไม่ได้ (กติกา 17 ข้อ 5 · ไม่ใช่เอฟเฟกต์ = ลบไม่ได้)
  // BS29 สกอร์-สเปียร์ REVIVAL: ถือว่าเป็นสปิริต = โจมตีได้เทิร์นละ 1 ครั้ง
  if (isImagine(def) && !imagineBattles(state, db, cardId)) {
    const st = braveSpiritStatsOf(state, db, cardId);
    if (!st?.imagine) return false;
    const rec = state.attackedThisTurn;
    if (st.attackOnce && rec?.turn === state.turn && rec.ids.includes(cardId)) return false;
  }
  if (turnLocked(state, cardId) || filterLocked(state, db, cardId)) return false;
  // BS30 ใบเรือ: สปิริต/อัลติเมทที่ตรงตัวกรองของผู้เล่นทุกคนโจมตีไม่ได้
  if (staticSources(state, db, ['p1', 'p2'], 'attackBanAll').some((src) => {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'attackBanAll' && x.source === src.source);
    return a?.kind === 'attackBanAll' && conditionHolds(state, src.cardId, a.if, false, false, db) && matchesFilter(state, db, cardId, a.filter);
  })) return false;
  if (battleBanAllSource(state, db, cardId)) return false;
  if (attackOnceLocked(state, db, cardId)) return false;
  {
    const negated = effectsNegated(state, db, cardId);
    const level = cardLevel(state, db, cardId);
    if (def.abilities.some((a) => a.kind === 'cannotAttack' && (!negated || a.cannotNegate) && a.levels.includes(level) && conditionHolds(state, cardId, a.if, false, false, db))) return false;
  }
  if ((state.turnNoAttack ?? []).some((t) => t.cardId === cardId && t.turn === state.turn)) return false;
  if (opponentAttackBanned(state, db, cardId)) return false;
  // BS09 สุสานของจักรพรรดิมาร: คอร์ 1 เม็ดโจมตีไม่ได้ / ต้องส่งคอร์ 2 เม็ดลงแทรชเพื่อโจมตี
  if (oneCoreLocked(state, db, cardId)) return false;
  if (opts?.ignoreTax) return !turnBanned(state, db, cardId, false);
  // เซฟิโร-แอรีส Lv3 (Q3334/Q3335): คอร์บนสปิริตนำออกไม่ได้ = จ่ายภาษีโจมตีจากคอร์บนตัวที่โจมตีไม่ได้ → โจมตีไม่ได้
  {
    const tax = attackTaxFor(state, db, card.owner);
    if (card.cores.length < tax || (tax > 0 && coreTakeLock(state, db, cardId))) return false;
    // สุสานของจักรพรรดิมาร (Q23614 / Q23615): ดูคอร์ที่เหลือหลังจ่าย · เหลือ 0 = สูญสลาย / เหลือ 1 + "คอร์ 1 เม็ดโจมตีไม่ได้" = ประกาศโจมตีไม่ได้ตั้งแต่แรก
    if (tax > 0) {
      const left = card.cores.length - tax;
      if (left < 1 || (left === 1 && staticSources(state, db, ['p1', 'p2'], 'oneCoreNoBattle').length > 0)) return false;
    }
  }
  // BS12 แคพิทัลแคพิทัล: ต้องส่งคอร์ในรีเสิร์ฟลงแทรช
  if (ownerZones(state, cardId).reserve.length < attackReserveTaxFor(state, db, cardId).cores) return false;
  if (coreTaxedCard(state, db, cardId) && (!card.cores.some((c) => !state.cores[c]!.isSoul) || coreTakeLock(state, db, cardId))) return false;
  // "ในเทิร์นนี้ สปิริตคู่แข่งทั้งหมดโจมตีไม่ได้" ลงผลกับสปิริตแต่ละตัว: ตัวที่ไม่รับผลเอฟเฟกต์ของการ์ดต้นเหตุยังโจมตีได้ (เจ้าของโปรเจกต์กำหนด)
  return !turnBanned(state, db, cardId, false);
}

/** "ในเทิร์นนี้ ... โจมตี(/ป้องกัน)ไม่ได้" (attackBans · forBlock = เฉพาะรายการที่ห้ามป้องกันด้วย) · ตัวที่ไม่รับผลเอฟเฟกต์ของการ์ดต้นเหตุไม่โดน */
export function turnBanned(state: GameState, db: CardDatabase, cardId: string, forBlock: boolean): boolean {
  const card = state.cards[cardId]!;
  const def = db.get(card.cardNo);
  return (state.attackBans ?? []).some(
    (b) =>
      (!forBlock || !!b.block) &&
      b.player === card.owner &&
      b.turn === state.turn &&
      b.types.includes(def.type) &&
      (!b.filter || matchesFilter(state, db, cardId, b.filter)) &&
      !(b.sourceId && effectBlocked(state, db, b.sourceId, cardId)),
  );
}

/** "ในเทิร์นนี้ สปิริตนั้นจะโจมตี/ป้องกันไม่ได้" (blockOnly = ป้องกันไม่ได้อย่างเดียว: forBlock) */
/** BS26 พาร์ฟูม: ผู้โจมตีนี้ไม่ถูกป้องกันโดยการ์ดประเภทนี้ */
export function alliesUnblockableBlocked(state: GameState, db: CardDatabase, attackerId: string, blockerType: string): boolean {
  const owner = state.cards[attackerId]!.owner;
  for (const src of staticSources(state, db, [owner], 'alliesUnblockableBy')) {
    const ab = db.get(state.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'alliesUnblockableBy' && a.source === src.source);
    if (ab?.kind !== 'alliesUnblockableBy' || !conditionHolds(state, src.cardId, ab.if, false, false, db) || !matchesFilter(state, db, attackerId, ab.filter)) continue;
    if (ab.notSelf && src.cardId === attackerId) continue;
    if (ab.by === 'spirits' ? blockerType !== 'ultimate' : blockerType === 'ultimate') return true;
  }
  return false;
}

/** BS26 วาร์โกเบรฟ: การ์ดของคู่แข่งที่ห้ามการ์ดนี้โจมตี (ของบนสนาม + ที่เบรฟให้ผู้รวมร่าง) */
export function opponentAttackBanned(state: GameState, db: CardDatabase, cardId: string): boolean {
  const opp = state.cards[cardId]!.owner === 'p1' ? 'p2' : 'p1';
  for (const host of state.players[opp].field) {
    const hasBan = (x: string) => db.get(state.cards[x]!.cardNo).abilities.some((a) => a.kind === 'opponentAttackBan');
    if (!hasBan(host) && !state.cards[host]!.braves.some(hasBan)) continue;
    if (effectsNegated(state, db, host)) continue;
    const level = cardLevel(state, db, host);
    // src = การ์ดเจ้าของเอฟเฟกต์ (เบรฟที่ให้ = เบรฟ) · ตัวที่ไม่รับผลเอฟเฟกต์ของการ์ดนั้น (Ultra Shield ฯลฯ) = ไม่ถูกห้าม
    // (ผู้เล่นรายงาน 86.11.1: วิแอร์เจ RV (เหลือง) ห้ามสไตรค์เวิร์ม-เลโอ RV ที่มี Ultra Shield เหลืองโจมตี)
    const entries = [
      ...db.get(state.cards[host]!.cardNo).abilities.filter((a) => a.kind === 'opponentAttackBan' && !a.granted && a.levels.includes(level)).map((ab) => ({ ab, src: host })),
      ...state.cards[host]!.braves.flatMap((b) => db.get(state.cards[b]!.cardNo).abilities.filter((a) => a.kind === 'opponentAttackBan' && a.granted).map((ab) => ({ ab, src: b }))),
    ];
    for (const { ab, src } of entries) {
      if (ab.kind !== 'opponentAttackBan' || !conditionHolds(state, host, ab.if, false, false, db)) continue;
      if (matchesFilter(state, db, cardId, ab.filter) && !effectBlocked(state, db, src, cardId)) return true;
    }
  }
  return false;
}

/** BS26 ชิโรคาบุโตะ: การ์ดนี้ไม่ถูกป้องกันโดยการ์ดคู่แข่งที่เสื่อมสภาพ */
export function exhaustedBlockBanned(state: GameState, db: CardDatabase, attackerId: string): boolean {
  const owner = state.cards[attackerId]!.owner;
  for (const src of staticSources(state, db, [owner], 'unblockableByExhausted')) {
    const ab = db.get(state.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'unblockableByExhausted' && a.source === src.source);
    if (ab?.kind === 'unblockableByExhausted' && conditionHolds(state, src.cardId, ab.if, false, false, db) && matchesFilter(state, db, attackerId, ab.filter)) return true;
  }
  return false;
}

/** BS30 เฟเธอร์ล็อค: ในเทิร์นนี้การ์ดนี้ตรงตัวกรองที่ห้ามโจมตี/ป้องกัน (ไม่รับผลเอฟเฟกต์ของการ์ดต้นเหตุ = ไม่โดน) */
export function filterLocked(state: GameState, db: CardDatabase, cardId: string): boolean {
  return (state.filterLocks ?? []).some(
    (l) => l.turn === state.turn && matchesFilter(state, db, cardId, l.filter) && !(state.cards[l.sourceId] && effectBlocked(state, db, l.sourceId, cardId)),
  );
}

export function turnLocked(state: GameState, cardId: string, forBlock = false): boolean {
  return (state.turnLocks ?? []).some((l) => l.cardId === cardId && l.turn === state.turn && (!l.blockOnly || forBlock) && (!l.attackOnly || !forBlock));
}

/**
 * สปิริตของ defender ที่ป้องกันการโจมตีปัจจุบันได้
 * โดโระเทอร์โบ: ถ้าผู้โจมตีเป็นเผ่าที่กำหนด ป้องกันได้เฉพาะตัวที่คอสต์เท่ากับผู้โจมตี
 */
/**
 * BS25 ซันเดะ-มิลเลียน: สปิริต/อัลติเมทรวมร่างของฝ่ายป้องกันที่ทำลายเป็นค่าป้องกันได้
 * Q&A ทางการ Q194072: ต้องไม่ใช่ตัวที่ป้องกัน (exclude) · Q194092: ตัวที่ไม่รับผลเอฟเฟกต์ของการ์ดต้นเหตุ (Ultra Shield สีม่วง) ใช้ไม่ได้
 */
/** BSC06 โนโคกิริ: สปิริตของฝ่ายป้องกันที่ใช้เสื่อมสภาพจ่ายภาษีป้องกันได้ (ฟื้นสภาพ · ไม่ใช่ตัวที่ป้องกัน · ไม่ใช่ตัวที่ไม่รับผลเอฟเฟกต์ของการ์ดต้นเหตุ) */
export function exhaustTaxPool(state: GameState, db: CardDatabase, defender: PlayerId, srcId: string | undefined, exclude?: string): string[] {
  return state.players[defender].field.filter(
    (x) => x !== exclude && state.cards[x]!.state === 'refresh' && isSpiritCard(state, db, x) && !(srcId && state.cards[srcId] && effectBlocked(state, db, srcId, x)),
  );
}

/** BS23 ฟินเวล: เบรฟ (ของสปิริตเราตัวอื่น) ที่ให้เอฟเฟกต์ "[รวมร่าง] เมื่อสปิริตนี้โจมตี" กับการ์ดนี้ */
export function lentAttackBraves(state: GameState, db: CardDatabase, cardId: string): string[] {
  const card = state.cards[cardId];
  if (!card || !state.players[card.owner].field.includes(cardId)) return [];
  const out: string[] = [];
  for (const src of staticSources(state, db, [card.owner], 'lendBraveAttack')) {
    if (src.cardId === cardId) continue;
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'lendBraveAttack' && x.source === src.source);
    if (a?.kind !== 'lendBraveAttack' || !conditionHolds(state, src.cardId, a.if, false, false, db) || !matchesFilter(state, db, cardId, a.filter)) continue;
    for (const b of state.cards[src.cardId]!.braves) if (!out.includes(b)) out.push(b);
  }
  return out;
}

/** BS22 เทือกเขาดาบศักดิ์สิทธิ์: การ์ดของเจ้าของเป้าที่ให้ทิ้งการ์ดในมือเพื่อไม่รับผลเอฟเฟกต์ของการ์ดต้นเหตุ (srcId) */
export function discardShieldSource(state: GameState, db: CardDatabase, targetId: string, srcId: string): StaticSource | null {
  const t = state.cards[targetId];
  const srcCard = state.cards[srcId];
  if (!t || !srcCard || srcCard.owner === t.owner || !state.players[t.owner].field.includes(targetId)) return null;
  if (handCards(state, t.owner).length === 0) return null;
  const type = db.get(srcCard.cardNo).type;
  for (const src of staticSources(state, db, [t.owner], 'discardShield')) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'discardShield' && x.source === src.source);
    if (a?.kind !== 'discardShield' || !a.fromTypes.includes(type)) continue;
    if (!conditionHolds(state, src.cardId, a.if, false, false, db) || !matchesFilter(state, db, targetId, a.filter)) continue;
    return src;
  }
  return null;
}

/** BS22 ไอแวน / BS23 แอตไลอา-โกเลม: สปิริตที่ตรงตัวกรองโจมตี/ป้องกันไม่ได้ */
export function battleBanAllSource(state: GameState, db: CardDatabase, cardId: string): StaticSource | null {
  for (const src of staticSources(state, db, ['p1', 'p2'], 'battleBanAll')) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'battleBanAll' && x.source === src.source);
    if (a?.kind !== 'battleBanAll' || !conditionHolds(state, src.cardId, a.if, false, false, db)) continue;
    const theirs = state.cards[src.cardId]!.owner !== state.cards[cardId]!.owner;
    if (a.opponentOnly && !theirs) continue;
    if (!matchesFilter(state, db, cardId, a.filter)) continue;
    if (theirs && effectBlocked(state, db, src.cardId, cardId)) continue;
    return src;
  }
  return null;
}

/**
 * BS22 อิมป์ / จักรวรรดิสมุทรแอตไลอา: ส่วนที่ต้องจ่ายเพิ่มเมื่อ player อัญเชิญการ์ดนี้ (คอสต์บนการ์ด · ลดไม่ได้ Q22535 · หลายใบบวกกัน Q22537)
 * toVoid = จำนวนคอร์รีเสิร์ฟที่ต้องส่งไปวอยด์ก่อนจ่ายคอสต์ (Q4335)
 */
export function summonSurcharge(state: GameState, db: CardDatabase, player: PlayerId, cardId: string): { cost: number; toVoid: number; sources: StaticSource[] } {
  const out = { cost: 0, toVoid: 0, sources: [] as StaticSource[] };
  const card = state.cards[cardId];
  if (!card) return out;
  const def = db.get(card.realCardNo ?? card.cardNo);
  for (const src of staticSources(state, db, ['p1', 'p2'], 'summonSurcharge')) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'summonSurcharge' && x.source === src.source);
    if (a?.kind !== 'summonSurcharge' || !a.types.includes(def.type) || !a.costs.includes(def.cost)) continue;
    if (a.opponentOnly && state.cards[src.cardId]!.owner === player) continue;
    if (!conditionHolds(state, src.cardId, a.if, false, false, db)) continue;
    if (a.toVoid) out.toVoid += 1;
    else out.cost += a.amount ?? 1;
    out.sources.push(src);
  }
  return out;
}

export function bravedTaxPool(state: GameState, db: CardDatabase, defender: PlayerId, srcId: string | undefined, exclude?: string): string[] {
  return state.players[defender].field.filter(
    (x) => x !== exclude && (state.cards[x]!.braves.length > 0 || !!state.battle?.blockTax?.destroyAny) && isSpiritCard(state, db, x) && !(srcId && state.cards[srcId] && effectBlocked(state, db, srcId, x)),
  );
}

/**
 * ภาษีป้องกัน "ส่งคอร์ (ทั้งหมด / N เม็ด) ของสปิริตตัวเอง 1 ตัวลงแทรช" (BS28 ชามีราม · SD34 บาสคาร์ล): สปิริตของฝ่ายป้องกันที่ใช้จ่ายได้
 * ตัวที่ไม่รับผลเอฟเฟกต์ของการ์ดต้นเหตุ (เช่น Ultra Shield ม่วง กับชามีราม) ใช้จ่ายไม่ได้ · ไม่เหลือตัวไหน = ป้องกันไม่ได้
 * (Q&A ทางการ Q6065 / Q6066 六冥魔導シャミーラム · ผู้เล่นรายงาน 86.9.2: เมนด์-วูล์ฟที่มี Ultra Shield ม่วงจ่ายด้วยตัวเองแล้วป้องกันได้)
 * คอร์ลดเพราะเอฟเฟกต์ของคู่แข่ง (หลักเดียวกับ Q6065/Q6066) = "คอร์จะไม่ถูกคู่แข่งทำให้น้อยกว่า…" (แฮมทัน / โอตโตะ: coreFloorOf) กันได้:
 * ตัวที่จ่ายแล้วคอร์ต่ำกว่าขั้นต่ำนั้น ใช้จ่ายไม่ได้ (ผู้เล่นรายงาน 86.10.3: ชามีราม vs แฮมทัน ส่งคอร์ทั้งหมดของทราเปซ-เมาส์แล้วป้องกันได้)
 * @param all ส่งคอร์ทั้งหมด (ชามีราม) · ไม่ใช่ = ส่ง n เม็ด (บาสคาร์ล)
 */
export function spiritTaxPool(state: GameState, db: CardDatabase, defender: PlayerId, n: number, srcId: string | undefined, all = false): string[] {
  return state.players[defender].field.filter((id) => {
    const cores = state.cards[id]!.cores.length;
    // "คอร์บนสปิริตของตัวเอง" = ไม่รวมอัลติเมท (ผู้เล่นรายงาน 86.13.2: ชามีราม / บาสคาร์ล ฝ่ายป้องกันมีแต่อัลติเมท = ป้องกันได้โดยไม่จ่าย)
    if (!isSpiritCard(state, db, id) || db.get(state.cards[id]!.cardNo).type === 'ultimate' || cores < n) return false;
    if (srcId && state.cards[srcId] && effectBlocked(state, db, srcId, id)) return false;
    const floor = coreFloorOf(state, db, id);
    return !floor || (all ? 0 : cores - n) >= floor.min;
  });
}

export function blockersFor(state: GameState, db: CardDatabase, defender: PlayerId): string[] {
  const attacker = state.battle ? state.cards[state.battle.attackerId] : undefined;
  let sameCost: number | null = null;
  if (attacker) {
    const aDef = db.get(attacker.cardNo);
    const locked = state.players[attacker.owner].field.some((id) => {
      if (effectsNegated(state, db, id)) return false;
      const level = cardLevel(state, db, id);
      return db
        .get(state.cards[id]!.cardNo)
        .abilities.some((a) => a.kind === 'blockSameCost' && a.levels.includes(level) && aDef.family.includes(a.family) && conditionHolds(state, id, a.if, false, false, db));
    });
    if (locked) sameCost = aDef.cost;
  }
  const b = state.battle;
  let list = state.players[defender].field.filter((id) => {
    const card = state.cards[id]!;
    const def = db.get(card.cardNo);
    if (b?.blockers.includes(id)) return false; // ประกาศป้องกันไปแล้ว (ป้องกันได้แม้เสื่อมสภาพก็ไม่นับซ้ำ)
    // BS20 ฮัลพาร์โดนิกซ์: สปิริตนี้ป้องกันไม่ได้
    if (def.abilities.some((a) => a.kind === 'cannotBlock') && !effectsNegated(state, db, id) && def.abilities.some((a) => a.kind === 'cannotBlock' && a.levels.includes(cardLevel(state, db, id)))) return false;
    if (isImagine(def) && !imagineBattles(state, db, id)) return false; // อิมาจินเบรฟป้องกันไม่ได้ (กติกา 17 ข้อ 5 · PB16 เทพมารแสง = ได้)
    if (b?.noBlockIds?.includes(id)) return false; // BSC04 ฟงนีน่า: ในการต่อสู้นี้ป้องกันไม่ได้
    if (b?.blockFilter && !matchesFilter(state, db, id, b.blockFilter)) return false;
    // BS28 สีดา: สปิริตของเราที่ตรงตัวกรองป้องกันผู้โจมตีที่มีเอฟเฟกต์ "ไม่ถูกป้องกัน" ได้
    const ignoreUnblock = !!attacker && !!blockUnblockableFor(state, db, id);
    if (attacker && !ignoreUnblock && attackerUnblockable(state, attacker.id, def.type, cardLevel(state, db, id))) return false;
    if (turnLocked(state, id, true) || filterLocked(state, db, id)) return false;
    // BS29 ฮิฟุมิ: "ในเทิร์นนี้ ... ป้องกันไม่ได้"
    if (turnBanned(state, db, id, true)) return false;
    if (oneCoreLocked(state, db, id)) return false;
    if (battleBanAllSource(state, db, id)) return false;
    // BS35 ยูรอส-ฟัลคอน: สปิริตของคู่แข่งที่ตรงตัวกรองป้องกันไม่ได้
    if (opponentNoBlockSource(state, db, id)) return false;
    // BS28 ฮะนุมาริน: ระหว่างที่สปิริตเผ่าที่ระบุของคู่แข่งโจมตี สปิริต Lv ต่ำป้องกันไม่ได้
    if (attacker && !ignoreUnblock && lowLevelUnblockSource(state, db, attacker.id, id)) return false;
    // BS26 พาร์ฟูม: ผู้โจมตีไม่ถูกป้องกันโดยสปิริต/อัลติเมทของคู่แข่ง
    if (attacker && !ignoreUnblock && alliesUnblockableBlocked(state, db, attacker.id, def.type)) return false;
    // BS26 ชิโรคาบุโตะ: ผู้โจมตีไม่ถูกป้องกันโดยการ์ดที่เสื่อมสภาพ
    if (attacker && !ignoreUnblock && card.state === 'exhausted' && exhaustedBlockBanned(state, db, attacker.id)) return false;
    if (coreTaxedCard(state, db, id) && (!card.cores.some((c) => !state.cores[c]!.isSoul) || coreTakeLock(state, db, id))) return false;
    // ไทรซอร์ดอน: ป้องกันสปิริตที่ BP น้อยกว่าสปิริตนี้ไม่ได้
    if (attacker && cannotBlockLowerBp(state, db, id) && currentBp(state, db, attacker.id) < currentBp(state, db, id)) return false;
    // โนอา-เฟลอร์: ไม่ถูกป้องกันโดยสปิริต/อัลติเมทคอสต์ไม่เกิน N
    if (attacker && !ignoreUnblock && costBlockBan(state, db, attacker.id, id)) return false;
    // ฮาคุเกอิน: สปิริตที่ BP ไม่เกินผู้โจมตีป้องกันไม่ได้
    if (b?.blockBpBan && attacker && def.type !== 'ultimate' && currentBp(state, db, id) <= currentBp(state, db, attacker.id)) return false;
    // รินเนะ: ในการต่อสู้นี้ตัวที่ฟื้นสภาพป้องกันไม่ได้ ตัวที่เสื่อมสภาพป้องกันได้
    if (b?.exhaustedBlock) return card.state === 'exhausted' && isSpiritCard(state, db, id) && (sameCost === null || def.cost === sameCost);
    return (card.state === 'refresh' || canBlockExhausted(state, db, id)) && isSpiritCard(state, db, id) && (sameCost === null || def.cost === sameCost);
  });
  // BS09 ไดบีท: ต้องป้องกันด้วยสปิริต 2 ตัว หรืออัลติเมท 2 ตัว (ประเภทเดียวกับตัวแรกที่ประกาศ)
  if (b?.pairBlock) {
    const kind = (x: string) => (db.get(state.cards[x]!.cardNo).type === 'ultimate' ? 'ultimate' : 'spirit');
    const first = b.blockers[0];
    // SD14 เฮราค-ไดนัส (Q16635): "สปิริต 2 ตัว" ไม่จำกัดอัลติเมท = อัลติเมทป้องกันตัวเดียวได้ (ป้องกันด้วยอัลติเมทแล้ว = ครบ)
    if (b.pairUltimateFree) {
      if (first && kind(first) === 'ultimate') return [];
      const spirits = list.filter((x) => kind(x) === 'spirit');
      const enough = b.blockers.length + spirits.length >= (b.levelBlock ?? 2);
      return first ? (enough ? spirits : []) : [...(enough ? spirits : []), ...list.filter((x) => kind(x) === 'ultimate')];
    }
    if (first) {
      const same = list.filter((x) => kind(x) === kind(first));
      return b.blockers.length + same.length >= (b.levelBlock ?? 2) ? same : [];
    }
    return list.filter((x) => list.filter((y) => kind(y) === kind(x)).length >= (b.levelBlock ?? 2));
  }
  // แคนดี้-ซาร์ด: ป้องกันได้เฉพาะเมื่อรวม Lv ของผู้ป้องกัน (ที่ประกาศแล้ว + ที่ป้องกันได้ทั้งหมด) ถึงเกณฑ์
  if (b?.levelBlock) {
    const lv = (ids: string[]) => ids.reduce((n, x) => n + cardLevel(state, db, x), 0);
    if (lv(b.blockers) + lv(list) < b.levelBlock) return [];
  }
  // ฮิเมะเนโกะ: ต้องส่งคอร์รีเสิร์ฟลงแทรชก่อนป้องกัน (ยังไม่จ่าย และคอร์ไม่พอ = ป้องกันไม่ได้)
  if (b?.blockTax && !b.blockTax.paid && state.players[defender].reserve.length < b.blockTax.reserveToTrash) return [];
  // อาคิตะ-ด็อก: ต้องทิ้งการ์ดบนมือก่อนป้องกัน
  // มือไม่รับผลเอฟเฟกต์ของคู่แข่ง = ทิ้งไม่ได้ = ป้องกันไม่ได้ (ทางการ Q4615 ฮัสทาร์ก)
  if (b?.blockTax?.discard && !b.blockTax.paid && handImmune(state, db, defender)) return [];
  if (b?.blockTax?.discard && !b.blockTax.paid && handCards(state, defender).filter((h) => !b.blockTax!.discardFilter || matchesFilter(state, db, h, b.blockTax!.discardFilter)).length < b.blockTax.discard) return [];
  // BS26 ควีนไนท์แมร์: ป้องกันด้วยอัลติเมทต้องส่งไลฟ์ไปรีเสิร์ฟ (ไลฟ์ไม่พอ = อัลติเมทป้องกันไม่ได้)
  if (b?.blockTax?.lifeToReserve && b.blockTax.ultimatesOnly && !b.blockTax.paid && state.players[defender].life.length < b.blockTax.lifeToReserve) list = list.filter((x) => db.get(state.cards[x]!.cardNo).type !== 'ultimate');
  // BS30 เทียมาโด Divine Strike: ต้องส่งคอร์ไลฟ์ไปวอยด์ก่อนป้องกัน (ไลฟ์ไม่พอ = ป้องกันไม่ได้)
  if (b?.blockTax?.lifeToReserve && !b.blockTax.ultimatesOnly && !b.blockTax.paid && state.players[defender].life.length < b.blockTax.lifeToReserve) return [];
  // BS25 ซันเดะ-มิลเลียน: ต้องทำลายสปิริต/อัลติเมทรวมร่างของตัวเองก่อนป้องกัน (ไม่มี = ป้องกันไม่ได้)
  // ตัวที่ป้องกันได้ = มีรวมร่างตัวอื่น (ไม่ใช่ตัวมันเอง) ที่ทำลายได้ครบจำนวน (Q&A ทางการ Q194072 · หลายใบ = นับซ้อน)
  if (b?.blockTax?.destroyBraved && !b.blockTax.paid) {
    const need = b.blockTax.destroyBraved;
    const src = b.blockTax.destroyBravedSrc;
    list = list.filter((x) => bravedTaxPool(state, db, defender, src, x).length >= need);
    if (list.length === 0) return [];
  }
  // BSC06 โนโคกิริ: ต้องเสื่อมสภาพสปิริตของตัวเองตัวอื่น N ตัวก่อนป้องกัน (ไม่มี = ป้องกันไม่ได้)
  if (b?.blockTax?.exhaustOwn && !b.blockTax.paid) {
    const need = b.blockTax.exhaustOwn;
    const src = b.blockTax.exhaustOwnSrc;
    list = list.filter((x) => exhaustTaxPool(state, db, defender, src, x).length >= need);
    if (list.length === 0) return [];
  }
  // BSC02 มิเรีย: ต้องส่งคอร์บนฟิลด์ (สนาม/รีเสิร์ฟ) ลงแทรชก่อนป้องกัน
  if (b?.blockTax?.fieldToTrash && !b.blockTax.paid && fieldCoreCount(state, defender) < b.blockTax.fieldToTrash) return [];
  // SD34 บาสคาร์ล: ต้องมีสปิริตของตัวเองที่มีคอร์ถึง N เม็ด
  {
    const n = b?.blockTax?.spiritCoresToTrash ?? (b?.blockTax?.spiritAllCores ? 1 : 0);
    if (n && b && !b.blockTax!.paid && spiritTaxPool(state, db, defender, n, b.blockTax!.spiritTaxSrc, !b.blockTax!.spiritCoresToTrash).length === 0) return [];
  }
  // BSC02 โซโลวิง: ในการต่อสู้นี้ ไม่ถูกป้องกันโดยสปิริตเลเวลที่ระบุ
  // BS17 คู-ซี: ไม่ถูกป้องกันโดยสปิริต/อัลติเมทที่ Lv ต่ำกว่าผู้โจมตี
  // BSC03 ทามาโมโนะอิน: ในเทิร์นนี้ ผู้โจมตีที่ตรงตัวกรองไม่ถูกป้องกันโดยอัลติเมท
  if (attacker && (state.ultUnblockTurns ?? []).some((t) => t.turn === state.turn && t.player === attacker.owner && matchesFilter(state, db, attacker.id, t.filter)))
    list = list.filter((id) => db.get(state.cards[id]!.cardNo).type !== 'ultimate');
  // BS27 วาลคิรี่: ในเทิร์นนี้ ผู้โจมตีที่ตรงตัวกรองไม่ถูกสปิริตป้องกัน
  if (attacker && (state.spiritUnblockTurns ?? []).some((t) => t.turn === state.turn && t.player === attacker.owner && matchesFilter(state, db, attacker.id, t.filter)))
    list = list.filter((id) => !['spirit', 'brave'].includes(db.get(state.cards[id]!.cardNo).type));
  // BS30 คิงอ็อกซ์ที่ 5: สปิริตของเราที่ตรงตัวกรองไม่ถูกป้องกันโดยอัลติเมท/สปิริตของคู่แข่ง
  if (attacker) {
    for (const by of unblockableByTypes(state, db, attacker.id)) list = list.filter((id) => (by === 'ultimate') !== (db.get(state.cards[id]!.cardNo).type !== 'ultimate'));
  }
  if (b?.unblockLowerLevel && attacker) list = list.filter((id) => cardLevel(state, db, id) >= cardLevel(state, db, attacker.id));
  if (b?.unblockLevels?.length) list = list.filter((id) => !(['spirit', 'brave'].includes(db.get(state.cards[id]!.cardNo).type) && b.unblockLevels!.includes(cardLevel(state, db, id))));
  // [Consecutive Blade]: ตัวที่ไม่มีชีลด์ (ไม่รับผลของผู้โจมตี) ต้องป้องกันให้ครบก่อน
  // ตัวที่มีชีลด์จะมาแย่งช่องไม่ได้ ยกเว้นตัวไม่มีชีลด์ไม่พอ (กติกา 14 Consecutive Blade Q&A 4-5)
  if (b?.consecutiveBlade && b.mustBlock) {
    const plain = list.filter((id) => !effectBlocked(state, db, b.attackerId, id));
    if (plain.length >= b.maxBlockers - b.blockers.length) return plain;
  }
  return list;
}

/**
 * ฝ่ายป้องกันถูกบังคับให้ป้องกัน ([True-Rage] / [Consecutive Blade]): มีตัวที่ป้องกันได้และไม่มีชีลด์กันผู้โจมตี
 * ผู้โจมตีตั้งเงื่อนไขการป้องกันไว้ (ต้องจ่ายก่อนป้องกัน / ต้องใช้ Lv รวมหลายตัว) = ไม่บังคับ (กติกา 14 Rage Q&A 9-10)
 */
export function blockForced(state: GameState, db: CardDatabase): boolean {
  const b = state.battle;
  // BS15 แกลเลียน โกเล็ม: ต้องป้องกันด้วยสปิริตที่ถูกระบุถ้าทำได้
  if (forcedBlocker(state, db)) return true;
  if (!b?.mustBlock) return false;
  if (b.levelBlock) return false;
  if (b.blockTax && !b.blockTax.paid) return false;
  const defender = state.cards[b.attackerId]!.owner === 'p1' ? 'p2' : 'p1';
  // Rage: นับเฉพาะสปิริต (มีแต่อัลติเมทที่ป้องกันได้ = ไม่บังคับ)
  const spiritOk = (id: string) => !b.mustBlockSpirits || ['spirit', 'brave'].includes(db.get(state.cards[id]!.cardNo).type);
  return blockersFor(state, db, defender).some((id) => spiritOk(id) && !effectBlocked(state, db, b.attackerId, id));
}

/** เอฟเฟกต์ Flash ที่เบรฟที่รวมร่างอยู่ให้ผู้รวมร่าง (มุราซาเมะ) */
export function grantedActivated(state: GameState, db: CardDatabase, hostId: string): Extract<Ability, { kind: 'activated' }>[] {
  return state.cards[hostId]!.braves.flatMap((b) =>
    db.get(state.cards[b]!.cardNo).abilities.filter((a): a is Extract<Ability, { kind: 'activated' }> => a.kind === 'activated' && !!a.granted),
  );
}

/** การ์ดที่เป็นเจ้าของเอฟเฟกต์ activated นี้ (เอฟเฟกต์ที่เบรฟให้ = เบรฟ) */
export function activatedSourceCard(state: GameState, db: CardDatabase, hostId: string, source: number): string {
  for (const b of state.cards[hostId]!.braves) {
    if (db.get(state.cards[b]!.cardNo).abilities.some((a) => a.kind === 'activated' && a.granted && a.source === source)) return b;
  }
  return hostId;
}

/**
 * การ์ดในมือนี้ใช้งานเป็นการ์ดเมจิคได้อย่างไรบ้าง: เมจิค / สปิริตที่ "ถือว่าเป็นการ์ดเมจิคด้วย" /
 * การ์ดสปิริตที่การ์ดบนสนามของเราให้ถือว่าเป็นเมจิค (แม่ทัพโยวไค คาฉะเนโกะ-อิคุสะ)
 */
export function handMagic(state: GameState, db: CardDatabase, cardId: string): { timing: 'main' | 'flash'; steps: Step[]; source: number; label?: string }[] {
  const card = state.cards[cardId]!;
  const def = db.get(card.cardNo);
  const out: { timing: 'main' | 'flash'; steps: Step[]; source: number; label?: string }[] = [];
  for (const a of def.abilities) if (a.kind === 'magic') out.push({ timing: a.timing, steps: a.steps, source: a.source });
  if (def.type === 'magic') return out;
  const owner = state.players[card.owner];
  if (!owner.hand.includes(cardId)) return out;
  for (const id of owner.field) {
    if (effectsNegated(state, db, id)) continue;
    const level = cardLevel(state, db, id);
    for (const a of db.get(state.cards[id]!.cardNo).abilities) {
      if (a.kind !== 'grantMagic' || !a.levels.includes(level)) continue;
      if (a.attackStepOnly && state.phase !== 'attack') continue;
      if (!matchesFilter(state, db, cardId, a.filter)) continue;
      if (out.some((m) => m.source === -1 && m.label === a.label)) continue; // การ์ดชื่อเดียวกันหลายใบให้เอฟเฟกต์เดียวกัน
      out.push({ timing: a.timing, steps: a.steps, source: -1, label: a.label });
    }
  }
  return out;
}

/** สปิริตนี้มี Holy Life: ของตัวเอง (ข้อความเอฟเฟกต์ที่เลเวลนี้) หรือได้รับจากการ์ดอื่นของเรา (สมิงโยวไค นุเอะ) */
export function hasHolyLife(state: GameState, db: CardDatabase, cardId: string): boolean {
  const card = state.cards[cardId]!;
  const def = db.get(card.cardNo);
  const level = cardLevel(state, db, cardId);
  const holy = (e: unknown) => typeof (e as { text?: string }).text === 'string' && (e as { text: string }).text.includes('Holy Life');
  if (def.effects.some((e, i) => holy(e) && def.abilities.some((a) => a.source === i && 'levels' in a && a.levels.includes(level)))) return true;
  for (const id of state.players[card.owner].field) {
    if (effectsNegated(state, db, id)) continue;
    const src = db.get(state.cards[id]!.cardNo);
    const lv = cardLevel(state, db, id);
    for (const a of src.abilities) {
      if (a.kind !== 'trigger' || a.on !== 'allyAttackHitLife' || !a.levels.includes(lv) || !holy(src.effects[a.source])) continue;
      if (a.ownTurnOnly && state.turnPlayer !== card.owner) continue;
      const fam = a.subject?.families;
      if (!fam || fam.some((f) => def.family.includes(f))) return true;
    }
  }
  return false;
}

/** จำนวนคอร์ที่ Holy Life ของสปิริตผู้เล่นนี้วางที่ไลฟ์ตอนนี้ (ซึกิอุซางิ Lv2 = 2 · แอทแท็คสเต็ปของเราเท่านั้น) · null = ตามที่เขียนบนการ์ด */
export function holyLifeCores(state: GameState, db: CardDatabase, player: PlayerId): { count: number; src: StaticSource } | null {
  if (state.phase !== 'attack' || state.turnPlayer !== player) return null;
  let best: { count: number; src: StaticSource } | null = null;
  for (const src of staticSources(state, db, [player], 'holyLifeCores')) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'holyLifeCores' && x.source === src.source);
    if (a?.kind === 'holyLifeCores' && conditionHolds(state, src.cardId, a.if, false, false, db) && (!best || a.count > best.count)) best = { count: a.count, src };
  }
  return best;
}

/** อองเมียววาราชิ: ตอนนี้คอร์จากวอยด์ที่วางโดยเอฟเฟกต์มาจากไลฟ์ของเจ้าของเอฟเฟกต์แทน */
export function voidFromLife(state: GameState, db: CardDatabase): boolean {
  if (state.phase !== 'main') return false;
  return PLAYER_IDS.some((p) =>
    state.players[p].field.some((id) => {
      if (effectsNegated(state, db, id)) return false;
      const level = cardLevel(state, db, id);
      return db.get(state.cards[id]!.cardNo).abilities.some((a) => a.kind === 'voidFromLife' && a.levels.includes(level));
    }),
  );
}
const PLAYER_IDS = ['p1', 'p2'] as const;

/** Charge ของผู้เล่นนี้ (เอฟเฟกต์ BP- / ถอดคอร์ลงรีเสิร์ฟ เพิ่มขึ้น) จากการ์ดบนสนามและเบรฟที่รวมร่าง */
export function chargeBonus(
  state: GameState,
  db: CardDatabase,
  player: PlayerId,
  kind: 'bpMinusBoost' | 'coreRemovalBoost' | 'refreshCountBoost' | 'exhaustCountBoost',
): number {
  let n = 0;
  // BS21 ยาชิกานิด: Charge ของสปิริตเราไม่ทำงาน
  if (chargeOffSource(state, db, player)) return 0;
  for (const id of state.players[player].field) {
    if (effectsNegated(state, db, id)) continue;
    const level = cardLevel(state, db, id);
    for (const a of db.get(state.cards[id]!.cardNo).abilities) if (a.kind === kind && !a.granted && a.levels.includes(level)) n += a.amount;
    for (const b of state.cards[id]!.braves) {
      for (const a of db.get(state.cards[b]!.cardNo).abilities) if (a.kind === kind && a.granted) n += a.amount;
    }
  }
  return n;
}

/**
 * key ของ "เทิร์นละ N ครั้ง" ใน state.usedOncePerTurn · key ขึ้นต้น "@" = นับรวมการ์ดชื่อเดียวกันของเจ้าของ
 * ("เอฟเฟกต์นี้ใช้ได้เทิร์นละ 1 ครั้ง" · กฎทางการ Q217) ไม่งั้นนับต่อใบ
 */
export function onceKey(state: GameState, db: CardDatabase | undefined, cardId: string, key: string): string {
  const c = state.cards[cardId];
  if (!key.startsWith('@') || !c || !db) return `${cardId}:${key}`;
  return `${c.owner}#${db.get(c.realCardNo ?? c.cardNo).name}:${key}`;
}

/** Magic "เอฟเฟกต์นี้ใช้ได้เทิร์นละ 1 ครั้ง" ที่ใช้ไปแล้วในเทิร์นนี้ */
export function magicUsedUp(state: GameState, db: CardDatabase, player: PlayerId, cardNo: string, timing: 'main' | 'flash'): boolean {
  const def = db.get(cardNo);
  const ab = def.abilities.find((a) => a.kind === 'magic' && a.timing === timing);
  if (!ab || ab.kind !== 'magic' || !ab.oncePerTurn) return false;
  // นับตามชื่อการ์ด (ต่างอาร์ต = ชื่อเดียวกัน)
  return (state.usedOncePerTurn ?? []).includes(`${player}:${def.name}:${ab.source}`);
}

// ---------------------------------------------------------------- BS08

/** ข้อความเอฟเฟกต์ทั้งหมดของการ์ด (ใช้ตรวจคีย์เวิร์ด เช่น Showdown / Rush / Evolution) */
export function effectText(def: CardDef): string {
  return (def.effects as { text?: string }[]).map((e) => e.text ?? '').join(' ');
}

/**
 * ตัวกรอง textIncludes: คำ (ภาษาไทย) = มีคำนี้ในข้อความ · คีย์เวิร์ดภาษาอังกฤษ (Showdown, Rush, Evolution ฯลฯ) = การ์ดมีความสามารถนั้นเอง
 * ความสามารถ = คีย์เวิร์ดอยู่ต้นบรรทัดเอฟเฟกต์ / ต่อจาก "]" "." "[" / "Flash" / "Soul" / "True -" / "Heaven('s)" (Six Heaven's Rush)
 * ที่อ้างถึงเฉย ๆ ("สปิริตที่มี Showdown", "โดย Evolution", ได้รับ "True-Rage …") ไม่นับ (กุนซือ โดรเดอร์ดราก้อน เขียนรายชื่อคีย์เวิร์ดไว้ในข้อความตัวเอง)
 */
/** BS17 ออริฮาลคอน โกเล็ม: การ์ดนี้ได้รับคีย์เวิร์ด/ข้อความ word จากการ์ดของเจ้าของ (grantText) */
function grantedText(state: GameState, db: CardDatabase, cardId: string, word: string): boolean {
  const owner = state.cards[cardId]?.owner;
  if (!owner || !state.players[owner].field.includes(cardId)) return false;
  for (const src of staticSources(state, db, [owner], 'grantText')) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'grantText' && x.source === src.source);
    if (a?.kind === 'grantText' && a.excludeSelf && src.cardId === cardId) continue;
    if (a?.kind === 'grantText' && a.text === word && conditionHolds(state, src.cardId, a.if, false, false, db) && matchesFilter(state, db, cardId, a.filter)) return true;
  }
  return false;
}

/** บรรทัด [รวมร่าง] ที่เบรฟ (และการ์ดที่ยืมเอฟเฟกต์) ให้การ์ดบนสนามนี้ = ความสามารถของการ์ดนี้ด้วย (อิมาจิน: เฉพาะฝั่งของผู้รวมร่างตัวนี้)
 * (Forum 2026-12-22: ควีน เมดูค "สปิริตที่มี Curse" ไม่นับ [รวมร่าง] Curse ของอาร์เมอร์ดฮาร์เลย์) */
function braveGrantedText(state: GameState, db: CardDatabase, cardId: string, word: string): boolean {
  const owner = state.cards[cardId]?.owner;
  if (!owner || !state.players[owner].field.includes(cardId)) return false;
  for (const b of grantSources(state, cardId)) {
    const bc = state.cards[b];
    if (!bc) continue;
    const bdef = db.get(bc.cardNo);
    const lines = (bdef.effects as { granted?: boolean; side?: 'right' | 'left' }[]).filter((e) => e.granted && grantedForHost(state, e, b, cardId));
    if (lines.length > 0 && textHas({ ...bdef, effects: lines } as CardDef, word)) return true;
  }
  return false;
}

/** textAtLevel: การ์ดบนสนามมีเฉพาะบรรทัดเอฟเฟกต์ของเลเวลตอนนี้ (บรรทัดที่ไม่ระบุเลเวลนับเสมอ) */
function textDefAtLevel(state: GameState, db: CardDatabase, cardId: string, def: CardDef, atLevel?: true): CardDef {
  const owner = state.cards[cardId]?.owner;
  if (!atLevel || !owner || !state.players[owner].field.includes(cardId)) return def;
  const lv = cardLevel(state, db, cardId);
  return { ...def, effects: (def.effects as { levels?: number[] }[]).filter((e) => !e.levels?.length || e.levels.includes(lv)) } as CardDef;
}

export function textHas(def: CardDef, word: string): boolean {
  const effects = def.effects as { text?: string; keyword?: string }[];
  const lines = effects.map((e) => e.text ?? '');
  if (!/^[A-Za-z]/.test(word)) return lines.some((t) => t.includes(word));
  // คีย์เวิร์ดที่ตัวแปลงแยกเก็บไว้ (Flash Quick: … → keyword 'Quick')
  if (effects.some((e) => e.keyword?.includes(word))) return true;
  // "การ์ดสปิริตนี้ถือว่ามี Charge" (BS23 ไชนิ่ง-ดราก้อน-โอเวอร์เลย์ · Q4582: ในมือ/เด็ค/แทรชก็นับว่ามีคีย์เวิร์ดนั้น)
  if (lines.some((t) => t.includes('การ์ดสปิริตนี้ถือว่ามี ' + word))) return true;
  for (const t of lines) {
    for (let i = t.indexOf(word); i >= 0; i = t.indexOf(word, i + 1)) {
      const before = t.slice(0, i).trimEnd();
      // Soul / Thunder / Intense Quick (ソウル神速 / 雷神速 / 烈神速) = เอฟเฟกต์ที่ชื่อมีคำว่า 神速 (Quick) · ทางการนับรวม: BS38 อัลไพน์-บิท「効果名に「神速」と入っている効果」(ผู้เล่นรายงาน 86.10.2: เกล-ฟีนิกซ์ Z โจมตี อัลไพน์-บิทไม่ทำงาน)
      if (before === '' || /[\].[]$/.test(before) || /(?:Flash|Soul|Thunder|Intense|True\s*-|Heaven(?:'s)?)$/.test(before)) return true;
    }
  }
  return false;
}

/** ไทรซอร์ดอน: สปิริตนี้ป้องกันสปิริตที่ BP น้อยกว่าไม่ได้ (แอทแท็คสเต็ปของคู่แข่ง) */
export function cannotBlockLowerBp(state: GameState, db: CardDatabase, cardId: string): boolean {
  if (effectsNegated(state, db, cardId)) return false;
  const lv = cardLevel(state, db, cardId);
  return db.get(state.cards[cardId]!.cardNo).abilities.some((a) => a.kind === 'cannotBlockLowerBp' && a.levels.includes(lv));
}

/** เจ้าแห่งน้ำ โอตโตะ: จำนวนคอร์ขั้นต่ำที่คู่แข่งถอดการ์ดนี้ให้ต่ำกว่าไม่ได้ (0 = ไม่มีผล) */
/** ownEffect = คอร์ถูกส่งออกโดยเอฟเฟกต์ของเจ้าของเอง (ใช้ได้เฉพาะ coreFloor.anyPlayer) */
export function coreFloorOf(state: GameState, db: CardDatabase, cardId: string, ownEffect = false): { min: number; src: StaticSource } | null {
  const owner = state.cards[cardId]!.owner;
  let best: { min: number; src: StaticSource } | null = null;
  // BS22 คริสตัลฟิลด์: คอร์บนสปิริตของเจ้าของไม่กลายเป็น 0 เม็ดโดยคู่แข่ง
  if (!ownEffect && isSpiritCard(state, db, cardId)) {
    for (const z of allZones(state, owner)) {
      for (const id of z.fieldMagics ?? []) {
        const a = db.get(state.cards[id]!.cardNo).abilities.find((x) => x.kind === 'fieldLock' && x.coreFloor);
        if (a) best = { min: 1, src: { cardId: id, source: a.source } };
      }
    }
  }
  // BS23 แมนติกส์-มาซามุเนะ (bothSides): ผู้ให้ผลฝ่ายตรงข้ามก็มีผลกับการ์ดนี้
  for (const id of [...state.players.p1.field, ...state.players.p2.field]) {
    const theirs = state.cards[id]!.owner !== owner;
    if (theirs && !db.get(state.cards[id]!.cardNo).abilities.some((a) => a.kind === 'coreFloor' && a.bothSides)) continue;
    if (effectsNegated(state, db, id)) continue;
    const lv = cardLevel(state, db, id);
    for (const ab of db.get(state.cards[id]!.cardNo).abilities) {
      if (ab.kind !== 'coreFloor' || !ab.levels.includes(lv) || !conditionHolds(state, id, ab.if, false, false, db)) continue;
      if (theirs && !ab.bothSides) continue;
      if (ab.attackStepOnly && state.phase !== 'attack') continue;
      if (ab.self && id !== cardId) continue;
      if (ownEffect && !ab.anyPlayer && !ab.bothSides) continue;
      if (!matchesFilter(state, db, cardId, ab.filter)) continue;
      // BS11 ทามะกิ: "ต่ำกว่าที่เลเวลคอสต์ที่ Lv1 ต้องการ" = จำนวนคอร์ของ Lv1 ของการ์ดนั้น
      const min = ab.min === 'lv1' ? (db.get(state.cards[cardId]!.cardNo).levels[0]?.cores ?? 0) : ab.min;
      if (min > 0 && (!best || min > best.min)) best = { min, src: { cardId: id, source: ab.source } };
    }
  }
  return best;
}

/** การ์ดนี้ใช้ [Evolution] ได้ไหม (ของตัวเอง หรือได้รับจากการ์ดของเรา: ซามูไร-ดราก้อน-อามาสึ) */
export function hasEvolutionNow(state: GameState, db: CardDatabase, cardId: string): boolean {
  const card = state.cards[cardId]!;
  const level = cardLevel(state, db, cardId);
  if (db.get(card.cardNo).abilities.some((a) => a.kind === 'evolution' && a.levels.includes(level))) return true;
  for (const id of state.players[card.owner].field) {
    if (effectsNegated(state, db, id)) continue;
    const lv = cardLevel(state, db, id);
    for (const ab of db.get(state.cards[id]!.cardNo).abilities) {
      if (ab.kind === 'grantEvolution' && ab.levels.includes(lv) && matchesFilter(state, db, cardId, ab.filter)) return true;
    }
  }
  return false;
}

/** BP ที่ใช้เทียบใน Showdown (รวม "ขณะทำการ Showdown สปิริตนี้ BP+") */
export function showdownBp(state: GameState, db: CardDatabase, cardId: string): number {
  let bp = currentBp(state, db, cardId);
  if (!effectsNegated(state, db, cardId)) {
    const lv = cardLevel(state, db, cardId);
    for (const ab of db.get(state.cards[cardId]!.cardNo).abilities) if (ab.kind === 'showdownBp' && ab.levels.includes(lv)) bp += ab.amount;
  }
  return bp;
}

/** การ์ดนี้ของ player อัญเชิญไม่ได้ในเทิร์นนี้ (เฮียวจินดราก้อน) */
export function summonBanned(state: GameState, db: CardDatabase, player: PlayerId, def: CardDef): boolean {
  if (handColorBanned(state, player, def) && !handImmune(state, db, player)) return true;
  if (summonCapReached(state, db, player, def)) return true;
  return summonBanHit(state, player, def);
}

/** ในเทิร์นนี้ player ถูกห้ามอัญเชิญการ์ดนี้ (summonBans: เฮียวจินดราก้อน / SD36 Soul Drive ฯลฯ) · ใช้กับการอัญเชิญทุกรูปแบบ รวมด้วยเอฟเฟกต์ (ผู้เล่นแจ้ง 86.8.2) */
export function summonBanHit(state: GameState, player: PlayerId, def: CardDef): boolean {
  return (state.summonBans ?? []).some((b) => b.player === player && state.turn >= b.turn && state.turn <= (b.untilTurn ?? b.turn) && b.types.includes(def.type) && def.cost <= b.maxCost);
}

/** P14 โคโตเนะ: คู่แข่งของ player จำกัดจำนวนสปิริต/อัลติเมทที่อัญเชิญได้ต่อเทิร์น และ player อัญเชิญครบแล้ว */
export function summonCapReached(state: GameState, db: CardDatabase, player: PlayerId, def: CardDef): boolean {
  if (def.type !== 'spirit' && def.type !== 'ultimate') return false;
  const used = state.summonCount?.turn === state.turn ? state.summonCount[player] : 0;
  for (const src of staticSources(state, db, [player === 'p1' ? 'p2' : 'p1'], 'opponentSummonCap')) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'opponentSummonCap' && x.source === src.source);
    if (a?.kind === 'opponentSummonCap' && conditionHolds(state, src.cardId, a.if, false, false, db) && used >= a.count) return true;
  }
  return false;
}

/** BS26 เอ็ดเวิร์ด: ในเทิร์นนี้ใช้การ์ดในมือสีนี้ไม่ได้ */
export function handColorBanned(state: GameState, player: PlayerId, def: CardDef): boolean {
  return (state.handColorBans ?? []).some((b) => b.player === player && b.turn === state.turn && def.colors.some((c) => b.colors.includes(c)));
}

/** เงื่อนไขอัญเชิญของอัลติเมท ("ไลฟ์เราไม่เกิน N") ผ่านไหม */
export function summonConditionOk(state: GameState, db: CardDatabase, cardId: string, opts: { /** อัลติเมทที่อัญเชิญจากเบิร์สของตัวเอง: การ์ดที่ให้ "ไม่สนเงื่อนไขอัญเชิญ" ใช้ไม่ได้ (Q19187 / Q24211) */ ownBurst?: boolean; paidWithSoul?: boolean; /** false = ไม่นับ "เสื่อมสภาพเน็กซัสเพื่อไม่สนเงื่อนไข" (SD36) */ exhaust?: boolean } = {}): boolean {
  if (summonConditionOkBase(state, db, cardId, opts)) return true;
  // SD36 อาณาเขตเทพอสูร: เสื่อมสภาพเน็กซัสนี้ = ไม่สนเงื่อนไขอัญเชิญ
  return opts.exhaust !== false && !opts.ownBurst && !!exhaustIgnoreSource(state, db, cardId);
}

/** SD36 อาณาเขตเทพอสูร (ฟื้นสภาพอยู่): เสื่อมสภาพเพื่ออัญเชิญการ์ดอัลติเมทโดยไม่สนเงื่อนไข */
export function exhaustIgnoreSource(state: GameState, db: CardDatabase, cardId: string): StaticSource | null {
  const card = state.cards[cardId]!;
  if (db.get(card.cardNo).type !== 'ultimate') return null;
  for (const src of staticSources(state, db, [card.owner], 'exhaustIgnoreSummonCondition')) {
    if (src.cardId !== cardId && state.cards[src.cardId]!.state === 'refresh') return src;
  }
  return null;
}

function summonConditionOkBase(state: GameState, db: CardDatabase, cardId: string, opts: { paidWithSoul?: boolean; ownBurst?: boolean } = {}): boolean {
  const cond = db.get(state.cards[cardId]!.cardNo).summonCondition as (Condition & { text?: string }) | undefined;
  if (!cond) return true;
  // BS09 เหล่าคนใกล้ชิด: ใช้โซลคอร์ร่วมจ่ายคอสต์ = อัญเชิญโดยไม่สนเงื่อนไข (opts.paidWithSoul ไม่ระบุ = ถามว่า "อัญเชิญได้ถ้าจ่ายด้วยโซลคอร์" ด้วย)
  if (opts.paidWithSoul !== false && ignoreSummonConditionSource(state, db, cardId)) return true;
  // BS26 ฮิโนโกะ: ไม่สนเงื่อนไขอัญเชิญ (ไม่ต้องจ่ายด้วยโซลคอร์)
  if (!opts.ownBurst && ignoreSummonConditionSource(state, db, cardId, true)) return true;
  const { text: _t, ...c } = cond as Condition & { text?: string };
  // 《เงื่อนไขอัญเชิญ : ไม่มี》
  if (Object.keys(c).length === 0) return true;
  // BS26 ประกายแห่งซูเปอร์โนวา: อัลติเมทของเราถือว่าเป็นสปิริตด้วย (นับในเงื่อนไข "สปิริต…ของเราตั้งแต่ N ตัว")
  const asSpirit = ultimatesAsSpiritsSource(state, db, cardId);
  let cc = asSpirit ? ultimatesCountAsSpirits(c as Condition) : (c as Condition);
  // BS26 จุดเชื่อมกาลอวกาศ A-01: สปิริตคอสต์ไม่เกิน N ไม่นับ (ผู้เล่นทุกคน)
  const minCost = summonConditionMinCostOf(state, db);
  if (minCost > 0) cc = withSummonMinCost(cc, minCost);
  // BS27 หอดูดาว: เน็กซัสนับเป็นสปิริตสีเหลืองคอสต์ 1 จำนวน 2 ตัว (เฉพาะตอนอัญเชิญการ์ดอัลติเมท)
  if (db.get(state.cards[cardId]!.cardNo).type === 'ultimate') {
    for (const src of staticSources(state, db, [state.cards[cardId]!.owner], 'summonConditionPseudo')) {
      const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'summonConditionPseudo' && x.source === src.source);
      if (a?.kind !== 'summonConditionPseudo' || !conditionHolds(state, src.cardId, a.if, false, false, db)) continue;
      if (minCost > a.cost) continue;
      cc = withPseudoSpirits(cc, a);
    }
    // SD36 บีทเทิลกอน: เมนสเต็ปของเรา นับอัลติเมทนี้เป็นสปิริตในเงื่อนไขอัญเชิญ
    const owner = state.cards[cardId]!.owner;
    if (state.phase === 'main' && state.turnPlayer === owner) {
      for (const src of staticSources(state, db, [owner], 'selfAsSpiritForSummon')) {
        if (src.cardId !== cardId) cc = withUltimateAsSpirit(state, db, cc, src.cardId);
      }
    }
    // BS25 โบน-สเกาท์: สปิริตนี้นับเป็น N ตัวในเงื่อนไขอัญเชิญ
    for (const src of staticSources(state, db, [state.cards[cardId]!.owner], 'summonConditionWeight')) {
      const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'summonConditionWeight' && x.source === src.source);
      if (a?.kind === 'summonConditionWeight') cc = withWeightedAlly(state, db, cc, src.cardId, a.weight);
    }
  }
  return conditionHolds(state, cardId, cc, false, false, db) && distinctAlliesOk(state, db, cardId, cc);
}

/**
 * เงื่อนไขอัญเชิญหลายข้อ "สปิริตสีแดงของเรา 1 ตัว และสปิริตสีขาวของเรา 1 ตัว" = ต้องเป็นสปิริตคนละตัว
 * (การ์ดหลายสีตัวเดียวนับได้แค่ข้อเดียว · เจ้าของโปรเจกต์กำหนด 86.7.0: มุเก็นดราก้อน โนวา 6 สีตัวเดียวอัญเชิญซีคฟรีเดนได้)
 * จับคู่ "ช่อง" ของทุกข้อกับสปิริตบนสนามไม่ซ้ำตัว (ข้อ all ชั้นบนสุดที่เป็น alliesMatchAtLeast ตั้งแต่ 2 ข้อ)
 */
function distinctAlliesOk(state: GameState, db: CardDatabase, cardId: string, cc: Condition): boolean {
  const all = (cc as { all?: Condition[] }).all;
  if (!all) return true;
  const clauses = all.flatMap((c) => ('alliesMatchAtLeast' in c && !c.alliesMatchAtLeast.distinctNames ? [c.alliesMatchAtLeast] : []));
  if (clauses.length < 2) return true;
  const field = state.players[state.cards[cardId]!.owner].field;
  const slots: string[][] = [];
  for (const m of clauses) {
    const f = withTeamOf(state, db, m.filter, cardId);
    const hits = field.filter((id) => !(f.notSelf && id === cardId) && (f.types || isSpiritCard(state, db, id)) && matchesFilter(state, db, id, f));
    for (let i = 0; i < m.count; i++) slots.push(hits);
  }
  const used = new Set<string>();
  const fill = (i: number): boolean => i >= slots.length || slots[i]!.some((id) => !used.has(id) && (used.add(id), fill(i + 1) || (used.delete(id), false)));
  return fill(0);
}

/** BS25 โบน-สเกาท์: ลดจำนวนที่ต้องมีในเงื่อนไข "สปิริต…ของเราตั้งแต่ N ตัว" ถ้าการ์ดนี้ตรงตัวกรอง (นับเป็น weight ตัว) */
function withWeightedAlly(state: GameState, db: CardDatabase, c: Condition, allyId: string, weight: number): Condition {
  const x = c as Record<string, unknown>;
  if (x.all) return { all: (x.all as Condition[]).map((y) => withWeightedAlly(state, db, y, allyId, weight)) } as Condition;
  if (x.alliesMatchAtLeast) {
    const m = x.alliesMatchAtLeast as { filter: CardFilter; count: number };
    if (matchesFilter(state, db, allyId, m.filter)) return { ...x, alliesMatchAtLeast: { ...m, count: Math.max(0, m.count - (weight - 1)) } } as Condition;
  }
  return c;
}

/** SD36 บีทเทิลกอน: เงื่อนไข "สปิริต…ของเรา N ตัว" (ไม่รวมอัลติเมท) นับอัลติเมทตัวนี้ด้วยถ้าตรงตัวกรอง (ถือเป็นสปิริต) */
function withUltimateAsSpirit(state: GameState, db: CardDatabase, c: Condition, ultId: string): Condition {
  const x = c as Record<string, unknown>;
  if (x.all) return { all: (x.all as Condition[]).map((y) => withUltimateAsSpirit(state, db, y, ultId)) } as Condition;
  if (x.any) return { any: (x.any as Condition[]).map((y) => withUltimateAsSpirit(state, db, y, ultId)) } as Condition;
  if (x.alliesMatchAtLeast) {
    const m = x.alliesMatchAtLeast as { filter: CardFilter; count: number };
    const types = m.filter.types;
    if (types && types.includes('spirit') && !types.includes('ultimate') && matchesFilter(state, db, ultId, { ...m.filter, types: [...types, 'ultimate'] })) {
      return { ...x, alliesMatchAtLeast: { ...m, count: Math.max(0, m.count - 1) } } as Condition;
    }
  }
  return c;
}

/** ลดจำนวนที่ต้องมีในเงื่อนไข "สปิริต…ของเราตั้งแต่ N ตัว" ถ้าสปิริตเสมือน (สี/คอสต์) ตรงตัวกรอง */
function withPseudoSpirits(c: Condition, a: { count: number; color: CardFilter['color']; cost: number }): Condition {
  const x = c as Record<string, unknown>;
  if (x.all) return { all: (x.all as Condition[]).map((y) => withPseudoSpirits(y, a)) } as Condition;
  if (x.alliesMatchAtLeast) {
    const m = x.alliesMatchAtLeast as { filter: CardFilter; count: number };
    const f = m.filter;
    const keys = Object.keys(f).filter((k) => !['types', 'color', 'minCost', 'maxCost'].includes(k));
    const fits =
      keys.length === 0 &&
      (!f.types || f.types.includes('spirit')) &&
      (!f.color || f.color === a.color) &&
      (f.minCost === undefined || a.cost >= f.minCost) &&
      (f.maxCost === undefined || a.cost <= f.maxCost);
    if (fits) return { ...x, alliesMatchAtLeast: { ...m, count: Math.max(0, m.count - a.count) } } as Condition;
  }
  return c;
}

/** BS26 จุดเชื่อมกาลอวกาศ A-01: คอสต์ขั้นต่ำของสปิริตที่นับในเงื่อนไขอัญเชิญของอัลติเมท (0 = ไม่มีผล) */
function summonConditionMinCostOf(state: GameState, db: CardDatabase): number {
  let min = 0;
  for (const src of staticSources(state, db, ['p1', 'p2'], 'summonConditionMinCost')) {
    const ab = db.get(state.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'summonConditionMinCost' && a.source === src.source);
    if (ab?.kind !== 'summonConditionMinCost' || !conditionHolds(state, src.cardId, ab.if, false, false, db)) continue;
    min = Math.max(min, ab.min);
  }
  return min;
}
function withSummonMinCost(c: Condition, min: number): Condition {
  const x = c as Record<string, unknown>;
  if (x.all) return { all: (x.all as Condition[]).map((y) => withSummonMinCost(y, min)) } as Condition;
  if (x.alliesMatchAtLeast) {
    const a = x.alliesMatchAtLeast as { filter: CardFilter; count: number };
    return { ...x, alliesMatchAtLeast: { ...a, filter: { ...a.filter, minCost: Math.max(a.filter.minCost ?? 0, min) } } } as Condition;
  }
  return c;
}

/** BS26: เงื่อนไขอัญเชิญที่นับสปิริต → นับอัลติเมทด้วย */
function ultimatesCountAsSpirits(c: Condition): Condition {
  const x = c as Record<string, unknown>;
  if (x.all) return { all: (x.all as Condition[]).map(ultimatesCountAsSpirits) } as Condition;
  if (x.alliesMatchAtLeast) {
    const a = x.alliesMatchAtLeast as { filter: CardFilter; count: number };
    const types = a.filter.types;
    if (types && types.includes('spirit') && !types.includes('ultimate')) return { ...x, alliesMatchAtLeast: { ...a, filter: { ...a.filter, types: [...types, 'ultimate'] } } } as Condition;
  }
  return c;
}

/** BS26 ประกายแห่งซูเปอร์โนวา: ตอนอัญเชิญการ์ดนี้ อัลติเมทของเราถือว่าเป็นสปิริตด้วย */
export function ultimatesAsSpiritsSource(state: GameState, db: CardDatabase, cardId: string): StaticSource | null {
  const owner = state.cards[cardId]!.owner;
  for (const src of staticSources(state, db, [owner], 'ultimatesAsSpiritsForSummon')) {
    const ab = db.get(state.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'ultimatesAsSpiritsForSummon' && a.source === src.source);
    if (ab?.kind !== 'ultimatesAsSpiritsForSummon' || !matchesFilter(state, db, cardId, ab.filter)) continue;
    if (ab.ownMainStepOnly && !(state.phase === 'main' && state.turnPlayer === owner)) continue;
    return src;
  }
  return null;
}

/** BS09: การ์ดของเราที่ให้การ์ดนี้ใช้โซลคอร์ร่วมจ่าย เพื่ออัญเชิญโดยไม่สนเงื่อนไข */
export function ignoreSummonConditionSource(state: GameState, db: CardDatabase, cardId: string, always = false): StaticSource | null {
  const owner = state.cards[cardId]!.owner;
  for (const src of staticSources(state, db, [owner], 'ignoreSummonCondition')) {
    const ab = db.get(state.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'ignoreSummonCondition' && a.source === src.source);
    // always = เฉพาะแบบไม่ต้องจ่ายโซลคอร์ (BS26) · ไม่ระบุ = เฉพาะแบบจ่ายโซลคอร์ (BS09)
    if (ab?.kind === 'ignoreSummonCondition' && !!ab.always === always && matchesFilter(state, db, cardId, ab.filter)) return src;
  }
  return null;
}

/** ฟุทสึโนะมิทามะ: ผู้เล่นทุกคนนำคอร์จากวอยด์มาวางที่ไลฟ์ไม่ได้ */
export function noLifeFromVoidSource(state: GameState, db: CardDatabase, player?: PlayerId): StaticSource | null {
  for (const src of staticSources(state, db, ['p1', 'p2'], 'noLifeFromVoid')) {
    // BS15 ประตูชัย: เฉพาะคู่แข่ง
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'noLifeFromVoid' && x.source === src.source);
    if (a?.kind === 'noLifeFromVoid' && a.opponentOnly && (!player || state.cards[src.cardId]!.owner === player)) continue;
    return src;
  }
  return null;
}

// ---------------------------------------------------------------- แคชผลคำนวณ (หน้าเว็บ)
/*
 * หน้าเว็บวาดจอใหม่ทีไรต้องคำนวณเลเวล/สี/เจ็ม/คอสต์ของการ์ดทุกใบซ้ำหลายร้อยครั้ง (ฟังก์ชันพวกนี้เรียกกันเองเป็นทอด ๆ)
 * state ที่หน้าเว็บถืออยู่ไม่ถูกแก้อีกแล้ว (engine สร้าง state ใหม่ทุก action) → จำผลไว้ต่อ state หนึ่งก้อน
 * - ใช้เฉพาะ state ที่ถูกประกาศด้วย freezeForCache (engine ระหว่างทำ action แก้ state ไปเรื่อย ๆ = ไม่ใช้แคช ผลการเล่นไม่เปลี่ยน)
 * - ใช้เฉพาะตอนไม่มีตัวกันวนซ้ำตัวไหนทำงานอยู่ (ระหว่างนั้นผลขึ้นกับบริบท เช่น checkingMaxLevel)
 */
const frozenStates = new WeakSet<object>();
const memoStore = new WeakMap<object, { db: CardDatabase; map: Map<string, unknown> }>();
/** ประกาศว่า state นี้จะไม่ถูกแก้อีก (ให้ฟังก์ชันใน rules จำผลคำนวณได้) */
export function freezeForCache(state: GameState): void {
  frozenStates.add(state);
}
let checkingMaxLevelIf = false;
let checkingRush = false;
function memo<T>(state: GameState, db: CardDatabase, key: string, compute: () => T): T {
  if (!frozenStates.has(state) || bpFromDepth > 0 || checkingLevelOne || checkingMaxLevel || checkingMaxLevelIf || checkingLevelPlus || boostingLevel.size > 0 || levelBoostDepth > 0 || checkingNegation || checkingAllColor || checkingCopy || checkingBpZero || checkingTurnDebuff || checkingLevelSet || checkingSymbolOverride || checkingLv1Zero || checkingLevelCost || checkingUltAlso || checkingBravesZero || checkingFamiliesFromAllies || checkingBraveStats || checkingNexusSpirit || checkingAsBraved || checkingRush || summonNegating) return compute();
  let entry = memoStore.get(state);
  if (!entry || entry.db !== db) {
    entry = { db, map: new Map() };
    memoStore.set(state, entry);
  }
  if (entry.map.has(key)) return entry.map.get(key) as T;
  const v = compute();
  entry.map.set(key, v);
  return v;
}
export function cardLevel(state: GameState, db: CardDatabase, cardId: string): number {
  return memo(state, db, 'cardLevel|' + cardId, () => cardLevelRaw(state, db, cardId));
}
export function maxLevelAllySource(state: GameState, db: CardDatabase, cardId: string): StaticSource | null {
  return memo(state, db, 'maxLevelAllySource|' + cardId, () => maxLevelAllySourceRaw(state, db, cardId));
}
/** PX15 นางกำนัลมิคาฟาร์: การ์ดบนสนามของ player ที่ให้ใช้เมจิคโดยจ่ายคอสต์ทั้งหมดด้วยโซลคอร์ 1 เม็ด (ไม่มี = null) */
export function magicSoulPaySource(state: GameState, db: CardDatabase, player: PlayerId): { cardId: string; source: number } | null {
  for (const id of state.players[player].field) {
    if (effectsNegated(state, db, id)) continue;
    const lv = cardLevel(state, db, id);
    const a = db.get(state.cards[id]!.cardNo).abilities.find((x) => x.kind === 'magicSoulPay' && x.levels.includes(lv));
    if (a) return { cardId: id, source: a.source };
  }
  return null;
}

export function effectsNegated(state: GameState, db: CardDatabase, cardId: string): boolean {
  return memo(state, db, 'effectsNegated|' + cardId, () => effectsNegatedRaw(state, db, cardId));
}
export function currentBp(state: GameState, db: CardDatabase, cardId: string): number {
  return memo(state, db, 'currentBp|' + cardId, () => currentBpRaw(state, db, cardId));
}
export function statCopySource(state: GameState, db: CardDatabase, cardId: string): string | null {
  return memo(state, db, 'statCopySource|' + cardId, () => statCopySourceRaw(state, db, cardId));
}
export function cardFamilies(state: GameState, db: CardDatabase, cardId: string): string[] {
  return [...memo(state, db, 'cardFamilies|' + cardId, () => cardFamiliesRaw(state, db, cardId))];
}
export function cardColors(state: GameState, db: CardDatabase, cardId: string): CardDef['colors'] {
  return [...memo(state, db, 'cardColors|' + cardId, () => cardColorsRaw(state, db, cardId))];
}
export function extraSymbols(state: GameState, db: CardDatabase, cardId: string): Partial<Record<SymbolColor, number>> {
  return { ...memo(state, db, 'extraSymbols|' + cardId, () => extraSymbolsRaw(state, db, cardId)) };
}
export function fieldSymbols(state: GameState, db: CardDatabase, player: PlayerId): Partial<Record<SymbolColor, number>> {
  return { ...memo(state, db, 'fieldSymbols|' + player, () => fieldSymbolsRaw(state, db, player)) };
}
export function payableCost(state: GameState, db: CardDatabase, player: PlayerId, def: CardDef, base: number = def.cost): number {
  if (summonNegatesOppDef(def) && summonNegating !== player) return whileSummoning(player, def, () => payableCostRaw(state, db, player, def, base));
  return memo(state, db, 'payableCost|' + player + '|' + def.cardNo + '|' + base, () => payableCostRaw(state, db, player, def, base));
}

// ---------------------------------------------------------------- BS13
/**
 * การ์ดของคู่แข่งที่ทำให้การ์ดนี้ฟื้นสภาพไม่ได้ (opponentNoRefresh: โซอุม = รีเฟรชสเต็ป, ก็อด-เซคส์ Six Heaven's Rush = ทุกทาง)
 * byEffect = ฟื้นสภาพด้วยเอฟเฟกต์ (นับเฉพาะ anyRefresh)
 */
export function noRefreshSource(state: GameState, db: CardDatabase, cardId: string, byEffect: boolean): StaticSource | null {
  const card = state.cards[cardId];
  if (!card) return null;
  // BS26 ไฮเพรสเชอร์ / อีเกรต: ฟื้นสภาพไม่ได้ทุกทางจนถึงแอทแท็คสเต็ปครั้งถัดไปของเจ้าของ
  const until = (state.refreshLocksUntilAttack ?? []).find((l) => l.cardId === cardId) ?? (state.refreshLocksGame ?? []).find((l) => l.cardId === cardId);
  if (until) return { cardId: until.by, source: until.source };
  // BS23 กราสไบนด์: ในเทิร์นนี้ สปิริตของผู้เล่นนี้ฟื้นสภาพไม่ได้
  {
    const nr = (state.noRefreshTurn ?? []).find((r) => r.player === card.owner && r.turn === state.turn);
    if (nr && isSpiritLike(db.get(card.cardNo)) && db.get(card.cardNo).type !== 'ultimate' && !(state.cards[nr.by] && effectBlocked(state, db, nr.by, cardId))) return { cardId: nr.by, source: 0 };
  }
  // BS21 ริวกูอุชิ: ในการต่อสู้นี้ สปิริตของผู้เล่นนี้ฟื้นสภาพไม่ได้
  if (state.battle?.oppNoRefresh === card.owner && isSpiritLike(db.get(card.cardNo)) && db.get(card.cardNo).type !== 'ultimate') return { cardId: state.battle.attackerId, source: 0 };
  // BS15 หอสมุดคัมภีร์: "สปิริต" ของผู้เล่นทุกคนจะไม่ฟื้นสภาพโดยเอฟเฟกต์ (อัลติเมท / เน็กซัส ไม่ใช่สปิริต = ไม่โดน · ผู้เล่นรายงาน 86.7.3)
  const cardType = db.get(card.cardNo).type;
  if (byEffect && (cardType === 'spirit' || cardType === 'brave')) {
    const lib = staticSources(state, db, ['p1', 'p2'], 'noEffectRefresh')[0];
    if (lib) return lib;
  }
  const opp = card.owner === 'p1' ? 'p2' : 'p1';
  // BS27 มุกุริ: bothSides = การ์ดของเราก็โดน
  for (const src of [...state.players[opp].field, ...state.players[card.owner].field]) {
    if (!db.get(state.cards[src]!.cardNo).abilities.some((a) => a.kind === 'opponentNoRefresh')) continue;
    if (effectsNegated(state, db, src)) continue;
    const ownSide = state.cards[src]!.owner === card.owner;
    const level = cardLevel(state, db, src);
    for (const a of db.get(state.cards[src]!.cardNo).abilities) {
      if (a.kind !== 'opponentNoRefresh' || !a.levels.includes(level) || (byEffect && !a.anyRefresh)) continue;
      if (ownSide && !a.bothSides) continue;
      if (!matchesFilter(state, db, cardId, a.filter) || !conditionHolds(state, src, a.if, false, false, db)) continue;
      // ตัวที่ไม่รับผลเอฟเฟกต์ของการ์ดต้นเหตุ (ก็อด-เซคส์ / Shield) ยังฟื้นสภาพได้ (เจ้าของโปรเจกต์กำหนด เหมือน attackBans)
      if (effectBlocked(state, db, src, cardId)) continue;
      return { cardId: src, source: a.source };
    }
  }
  return null;
}

// ---------------- BS13 หกเทพพิสุทธิ์
/** กันวนซ้ำ: BP0 ↔ เงื่อนไขเจ็ม (เจ็ม ↔ BP ของดรากุ-แม็กนา) */
let checkingBpZero = false;
/** กันวนซ้ำ: ตรวจ Shield ของ turnBuffs.opp ใน currentBp (effectBlocker อาจถาม BP กลับมา) */
let checkingTurnDebuff = false;
function turnDebuffBlocked(state: GameState, db: CardDatabase, sourceId: string, cardId: string): boolean {
  if (checkingTurnDebuff || !state.cards[sourceId]) return false;
  checkingTurnDebuff = true;
  try {
    return effectBlocked(state, db, sourceId, cardId);
  } finally {
    checkingTurnDebuff = false;
  }
}
let checkingSymbolOverride = false;

/** เอล-ราฟิล: การ์ดของคู่แข่งที่ทำให้สปิริต/อัลติเมทนี้กลายเป็น BP0 */
export function opponentBpZeroSource(state: GameState, db: CardDatabase, cardId: string): StaticSource | null {
  if (checkingBpZero) return null;
  const card = state.cards[cardId];
  if (!card || !state.players[card.owner].field.includes(cardId) || !isSpiritLike(db.get(card.cardNo))) return null;
  const opp = card.owner === 'p1' ? 'p2' : 'p1';
  // P16 ราชันบุปผา ทันโปโปะ: ทั้งเทิร์น (สปิริตเท่านั้น)
  for (const z of state.spiritsBpZero ?? []) {
    if (z.player !== card.owner || z.turn !== state.turn || !isSpiritCard(state, db, cardId) || db.get(card.cardNo).type === 'ultimate') continue;
    checkingBpZero = true;
    try {
      if (!effectBlocked(state, db, z.sourceId, cardId)) return { cardId: z.sourceId, source: z.source };
    } finally {
      checkingBpZero = false;
    }
  }
  for (const src of state.players[opp].field) {
    const abs = db.get(state.cards[src]!.cardNo).abilities.filter((a) => a.kind === 'opponentBpZero');
    if (abs.length === 0) continue;
    checkingBpZero = true;
    try {
      if (effectsNegated(state, db, src)) continue;
      const level = cardLevel(state, db, src);
      for (const a of abs) {
        if (a.kind !== 'opponentBpZero' || !a.levels.includes(level) || !conditionHolds(state, src, a.if, false, false, db)) continue;
        if (effectBlocked(state, db, src, cardId)) continue;
        return { cardId: src, source: a.source };
      }
    } finally {
      checkingBpZero = false;
    }
  }
  return null;
}

/** เจ็มของการ์ดนี้ถูกเปลี่ยนทั้งหมด: โอคิดาคุ (battle.symbolOverride ในการต่อสู้นี้) / ดรากุ-แม็กนา (symbolOverrideAllies) */
export function symbolOverrideOf(state: GameState, db: CardDatabase, cardId: string): { color: SymbolColor; count: number; src?: StaticSource; /** BS35: หลายสี สีละ 1 เม็ด (count = จำนวนสี) */ colors?: SymbolColor[] } | null {
  const b = state.battle?.symbolOverride;
  if (b?.cardId === cardId) return { color: b.color as SymbolColor, count: b.count };
  if (checkingSymbolOverride) return null;
  const card = state.cards[cardId];
  if (!card || !state.players[card.owner].field.includes(cardId)) return null;
  // หลายอันเข้าเงื่อนไขพร้อมกัน = ใช้อันที่ได้เจ็มมากที่สุด (แจนนู คริสต์มาส: "ทุกตัวเป็นเหลือง 2" + "เรย์-โอบะเป็นเหลือง 3" · ผู้เล่นแจ้ง 86.8.9: เดิมใช้อันแรก = 2)
  type Ov = { color: SymbolColor; count: number; src?: StaticSource; colors?: SymbolColor[] };
  let best: Ov | null = null;
  const take = (o: Ov) => {
    if (!best || o.count > best.count) best = o;
  };
  for (const src of state.players[card.owner].field) {
    const abs = db.get(state.cards[src]!.cardNo).abilities.filter((a) => a.kind === 'symbolOverrideAllies');
    if (abs.length === 0) continue;
    checkingSymbolOverride = true;
    try {
      if (effectsNegated(state, db, src)) continue;
      const level = cardLevel(state, db, src);
      for (const a of abs) {
        // ตัวกรองก่อนเงื่อนไข: เงื่อนไขอย่าง "เจ็มครบ 6 สี" (gemColorCount) หนัก · ตัวกรองอย่าง "กำลังโจมตี" ตัดได้เร็ว
        if (a.kind !== 'symbolOverrideAllies' || !a.levels.includes(level) || (a.self && src !== cardId) || !matchesFilter(state, db, cardId, a.filter)) continue;
        if (!conditionHolds(state, src, a.if, false, false, db)) continue;
        // BS30 ลูลุยเอะ-โกเล็ม: สีเดียวกับเจ็มที่การ์ดนั้นมี (ไม่มีเจ็ม = ไม่เปลี่ยน)
        if (a.sameColor) {
          const own = Object.entries(db.get(state.cards[cardId]!.cardNo).symbols ?? {}).find(([, n]) => (n ?? 0) > 0)?.[0];
          if (!own) continue;
          take({ color: own as SymbolColor, count: a.count, src: { cardId: src, source: a.source } });
          continue;
        }
        if (a.colors?.length) {
          take({ color: a.colors[0] as SymbolColor, count: a.colors.length, colors: a.colors as SymbolColor[], src: { cardId: src, source: a.source } });
          continue;
        }
        take({ color: a.color as SymbolColor, count: a.count, src: { cardId: src, source: a.source } });
      }
    } finally {
      checkingSymbolOverride = false;
    }
  }
  return best;
}

// ---------------- BS15 ฟ้า
/** ร็อคโกเล็ม: การ์ดนี้โจมตีไปแล้วในเทิร์นนี้ และมีผล "โจมตีได้เทิร์นละ 1 ครั้ง" กับการ์ดนี้ */
export function attackOnceLocked(state: GameState, db: CardDatabase, cardId: string): boolean {
  const rec = state.attackedThisTurn;
  if (!rec || rec.turn !== state.turn || !rec.ids.includes(cardId) || state.phase !== 'attack') return false;
  for (const src of staticSources(state, db, ['p1', 'p2'], 'attackOncePerTurn')) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'attackOncePerTurn' && x.source === src.source);
    if (a?.kind === 'attackOncePerTurn' && matchesFilter(state, db, cardId, a.filter)) return true;
  }
  return false;
}

/** แกลเลียน โกเล็ม: สปิริตที่คู่แข่งต้องใช้ป้องกันในการต่อสู้นี้ (ยังไม่มีผู้ป้องกัน + ป้องกันได้) */
export function forcedBlocker(state: GameState, db: CardDatabase): string | null {
  const b = state.battle;
  if (!b || b.blockers.length > 0) return null;
  const defender = state.cards[b.attackerId]!.owner === 'p1' ? 'p2' : 'p1';
  const can = blockersFor(state, db, defender);
  return (state.forcedBlockers ?? []).find((f) => f.turn === state.turn && can.includes(f.cardId))?.cardId ?? null;
}

// ---------------- BS15 เขียว
/** ไนท์อีเกิล: BP ของ Lv1 ของสปิริตร่างแยกของผู้เล่นนี้ (null = ไม่มีผล) */
export function cloneBpFor(state: GameState, db: CardDatabase, player: PlayerId): number | null {
  let best: number | null = null;
  for (const src of staticSources(state, db, [player], 'cloneBp')) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'cloneBp' && x.source === src.source);
    if (a?.kind === 'cloneBp' && (best === null || a.bp > best)) best = a.bp;
  }
  return best;
}

// ---------------- BS14 ม่วง
/** เธิร์ดอายส์ สเนก: สปิริตของคู่แข่งของ player ที่ขโมยคอร์ที่ player จะนำจากวอยด์มาเพิ่ม */
export function voidStealerOf(state: GameState, db: CardDatabase, player: PlayerId): StaticSource | null {
  return staticSources(state, db, [player === 'p1' ? 'p2' : 'p1'], 'stealOpponentVoid')[0] ?? null;
}

/** ควีน เมดูค: การ์ดที่ทำให้คอร์ไลฟ์ที่ attackerId ทำให้ลดลงไปวอยด์ */
export function lifeVoidSource(state: GameState, db: CardDatabase, attackerId: string): StaticSource | null {
  const card = state.cards[attackerId];
  if (!card) return null;
  for (const src of staticSources(state, db, [card.owner], 'lifeToVoidOnHit')) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'lifeToVoidOnHit' && x.source === src.source);
    if (a?.kind === 'lifeToVoidOnHit' && matchesFilter(state, db, attackerId, a.filter)) return src;
  }
  return null;
}

/** BS35 No.7 เกาะกู๊ดลัค: การ์ดของคู่แข่งของ player ที่ทำให้คอร์ไลฟ์ของ player ที่ลดลงไปวอยด์แทนรีเสิร์ฟ */
export function oppLifeVoidSource(state: GameState, db: CardDatabase, player: PlayerId, byId?: string): StaticSource | null {
  for (const src of staticSources(state, db, [player === 'p1' ? 'p2' : 'p1'], 'oppLifeToVoid')) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'oppLifeToVoid' && x.source === src.source);
    if (a?.kind !== 'oppLifeToVoid' || !conditionHolds(state, src.cardId, a.if, false, false, db)) continue;
    if (a.by && !(byId && state.cards[byId] && state.cards[byId]!.owner !== player && matchesFilter(state, db, byId, a.by))) continue;
    return src;
  }
  return null;
}

/** BS35 ยูรอส-ฟัลคอน: การ์ดของคู่แข่งของการ์ดนี้ที่ทำให้การ์ดนี้ป้องกันไม่ได้ */
export function opponentNoBlockSource(state: GameState, db: CardDatabase, cardId: string): StaticSource | null {
  const owner = state.cards[cardId]?.owner;
  if (!owner) return null;
  for (const src of staticSources(state, db, [owner === 'p1' ? 'p2' : 'p1'], 'opponentNoBlock')) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'opponentNoBlock' && x.source === src.source);
    if (a?.kind === 'opponentNoBlock' && conditionHolds(state, src.cardId, a.if, false, false, db) && matchesFilter(state, db, cardId, a.filter)) return src;
  }
  return null;
}

/** BS35 เทือกเขาซากมังกร: เมนสเต็ปของ player จ่ายคอสต์อัญเชิญการ์ดสปิริตนี้ด้วยโซลคอร์ 1 เม็ด = นับเป็นคอสต์ 2 */
export function soulPaysTwoSource(state: GameState, db: CardDatabase, player: PlayerId, def: CardDef): StaticSource | null {
  if (state.phase !== 'main' || state.turnPlayer !== player || (def.type !== 'spirit' && def.type !== 'brave')) return null;
  for (const src of staticSources(state, db, [player], 'soulPaysTwo')) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'soulPaysTwo' && x.source === src.source);
    if (a?.kind === 'soulPaysTwo' && def.family.includes(a.family)) return src;
  }
  return null;
}

/** BS35 ดีเอส-เรย์ส: player ใช้การ์ดเมจิคตอนนี้ต้องนำคอร์ของสปิริตตัวเองไปวอยด์กี่เม็ด (0 = ไม่มีภาษี) */
export function magicCoreTax(state: GameState, db: CardDatabase, player: PlayerId): { count: number; src: StaticSource | null } {
  const opp = player === 'p1' ? 'p2' : 'p1';
  const b = state.battle;
  // แอทแท็คสเต็ปของเจ้าของการ์ด ขณะสปิริตรวมร่างของเจ้าของการ์ดกำลังโจมตี
  if (state.phase !== 'attack' || state.turnPlayer !== opp || !b) return { count: 0, src: null };
  const atk = state.cards[b.attackerId];
  if (!atk || atk.owner !== opp || atk.braves.length === 0 || !state.players[opp].field.includes(atk.id)) return { count: 0, src: null };
  let count = 0;
  let src: StaticSource | null = null;
  for (const s of staticSources(state, db, [opp], 'oppMagicCoreTax')) {
    const a = db.get(state.cards[s.cardId]!.cardNo).abilities.find((x) => x.kind === 'oppMagicCoreTax' && x.source === s.source);
    if (a?.kind !== 'oppMagicCoreTax') continue;
    count += a.count;
    src ??= s;
  }
  return { count, src };
}

/** BS35 กลอเรียส-ชีพ: การ์ดของ player ที่ให้ทิ้งเด็คแทนการเสียไลฟ์ได้ตอนนี้ (เงื่อนไข + เด็คพอ) */
export function lifeMillGuardSource(state: GameState, db: CardDatabase, player: PlayerId): (StaticSource & { count: number }) | null {
  // "สามารถทิ้ง 6 ใบ เพื่อให้ไลฟ์ไม่ลด" = เด็คถูกห้ามทิ้ง (อัลติเมท ดอน ดิเอกอด ฯลฯ) ทำไม่ได้ทั้งคู่ (ผู้เล่นแจ้ง 86.8.9)
  if (millBlocked(state, db, player)) return null;
  for (const src of staticSources(state, db, [player], 'lifeLossMillGuard')) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'lifeLossMillGuard' && x.source === src.source);
    if (a?.kind !== 'lifeLossMillGuard' || !conditionHolds(state, src.cardId, a.if, false, false, db)) continue;
    if (state.players[player].deck.length < a.count) continue;
    return { ...src, count: a.count };
  }
  return null;
}

/** BS30 ใบเรือ: ข้อจำกัดการอัญเชิญจากมือ/นอกมือของ player (การ์ดของคู่แข่ง) */
export function oppSummonLimitFor(state: GameState, db: CardDatabase, player: PlayerId, cardId: string): { max: number } | null {
  const opp = player === 'p1' ? 'p2' : 'p1';
  for (const src of staticSources(state, db, [opp], 'oppSummonLimit')) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'oppSummonLimit' && x.source === src.source);
    if (a?.kind === 'oppSummonLimit' && conditionHolds(state, src.cardId, a.if, false, false, db) && matchesFilter(state, db, cardId, { ...a.filter, withShown: true })) return { max: a.max };
  }
  return null;
}

/** BS30 คิงอ็อกซ์ที่ 5: ประเภทผู้ป้องกันที่ป้องกันผู้โจมตีนี้ไม่ได้ */
export function unblockableByTypes(state: GameState, db: CardDatabase, attackerId: string): ('ultimate' | 'spirit')[] {
  const a = state.cards[attackerId];
  if (!a) return [];
  const out: ('ultimate' | 'spirit')[] = [];
  for (const id of state.players[a.owner].field) {
    if (effectsNegated(state, db, id)) continue;
    const lv = cardLevel(state, db, id);
    for (const ab of db.get(state.cards[id]!.cardNo).abilities)
      if (ab.kind === 'unblockableBy' && ab.levels.includes(lv) && conditionHolds(state, id, ab.if, false, false, db) && matchesFilter(state, db, attackerId, ab.filter) && !out.includes(ab.by)) out.push(ab.by);
  }
  return out;
}

/** BS30 คิงอ็อกซ์ที่ 5: ผู้โจมตีนี้ไม่เสื่อมสภาพเมื่อโจมตี (ครั้งแรกของเทิร์นของผู้เล่น) */
export function firstAttackNoExhaustSource(state: GameState, db: CardDatabase, attackerId: string): StaticSource | null {
  const a = state.cards[attackerId];
  if (!a || (state.attackedThisTurn?.turn === state.turn && state.attackedThisTurn.ids.length > 1)) return null;
  for (const id of state.players[a.owner].field) {
    if (effectsNegated(state, db, id)) continue;
    const lv = cardLevel(state, db, id);
    for (const ab of db.get(state.cards[id]!.cardNo).abilities)
      if (ab.kind === 'firstAttackNoExhaust' && ab.levels.includes(lv) && conditionHolds(state, id, ab.if, false, false, db) && matchesFilter(state, db, attackerId, ab.filter)) return { cardId: id, source: ab.source };
  }
  return null;
}

/** BS30 หอคอยรวมแสงจันทร์: สีที่ Shield (Ultra/Heavy · effectImmune ที่ระบุสี) ของการ์ดนี้ระบุ */
export function shieldColorsOf(state: GameState, db: CardDatabase, cardId: string): string[] {
  const c = state.cards[cardId];
  if (!c) return [];
  const out = new Set<string>();
  const lv = cardLevel(state, db, cardId);
  for (const id of [cardId, ...c.braves])
    for (const a of db.get(state.cards[id]!.cardNo).abilities)
      if (a.kind === 'effectImmune' && a.colors && (id === cardId ? !a.granted && a.levels.includes(lv) : a.granted && grantedForHost(state, a as { side?: 'right' | 'left' }, id, cardId))) for (const col of a.colors) out.add(col);
  return [...out];
}

/** BS29 การ์ด-อูล: การ์ดของเราที่ทำให้ผู้ป้องกันนี้ป้องกันโดยไม่เสื่อมสภาพ */
export function blockNoExhaustSource(state: GameState, db: CardDatabase, blockerId: string): StaticSource | null {
  const b = state.cards[blockerId];
  if (!b) return null;
  for (const id of state.players[b.owner].field) {
    if (effectsNegated(state, db, id)) continue;
    const lv = cardLevel(state, db, id);
    for (const a of db.get(state.cards[id]!.cardNo).abilities)
      if (a.kind === 'blockNoExhaust' && a.levels.includes(lv) && conditionHolds(state, id, a.if, false, false, db) && (a.allies ? matchesFilter(state, db, blockerId, a.allies) : id === blockerId)) return { cardId: id, source: a.source };
  }
  return null;
}

/** BS29 รีแอคทีฟแบริเออร์: การ์ดในมือ (ไม่ใช่นอกมือ) ที่ทิ้งเพื่อให้ไลฟ์ลดเพียง 1 ได้ */
export function lifeHandGuardCards(state: GameState, db: CardDatabase, player: PlayerId): string[] {
  return handCards(state, player).filter((id) => db.get(state.cards[id]!.cardNo).abilities.some((a) => a.kind === 'lifeLossHandGuard'));
}

/** BS28 เรซซิ่งเพนตัน ฯลฯ: การ์ดนอกมือของ player ที่ทิ้งแทนการเสียไลฟ์จากเอฟเฟกต์ของคู่แข่งได้ */
export function lifeOutsideGuardCards(state: GameState, db: CardDatabase, player: PlayerId): string[] {
  const shown = state.shownCards ?? [];
  return state.players[player].hand.filter((id) => shown.includes(id) && db.get(state.cards[id]!.cardNo).abilities.some((a) => a.kind === 'lifeLossOutsideGuard'));
}

/** เอล-ราฟิล: การ์ดของผู้เล่นนี้ที่ทำให้ไลฟ์ 0 แล้วยังไม่แพ้ */
export function noLoseSource(state: GameState, db: CardDatabase, player: PlayerId): StaticSource | null {
  for (const id of state.players[player].field) {
    if (effectsNegated(state, db, id)) continue;
    const level = cardLevel(state, db, id);
    for (const a of db.get(state.cards[id]!.cardNo).abilities) {
      if (a.kind === 'noLoseAtZeroLife' && a.levels.includes(level) && conditionHolds(state, id, a.if, false, false, db)) return { cardId: id, source: a.source };
    }
  }
  return null;
}

/** ชโตรม-ไฮด์: เอฟเฟกต์ของการ์ด sourceId เพิ่มการ์ดในมือจากเด็ค / คอร์จากวอยด์ไม่ได้ (ต้นเหตุ) */
export function gainLockSource(state: GameState, db: CardDatabase, sourceId: string | undefined): StaticSource | null {
  if (!sourceId || !state.cards[sourceId]) return null;
  for (const src of staticSources(state, db, ['p1', 'p2'], 'gainLockExceptColor')) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'gainLockExceptColor' && x.source === src.source);
    if (a?.kind !== 'gainLockExceptColor') continue;
    const c = state.cards[sourceId]!;
    const colors = state.players[c.owner].field.includes(sourceId) ? cardColors(state, db, sourceId) : db.get(c.cardNo).colors;
    if (!colors.includes(a.color)) return src;
  }
  return null;
}

/** สถานที่ศักดิ์สิทธิ์ต้องห้าม: เด็คของผู้เล่นนี้ถูกทิ้งโดยเอฟเฟกต์ของคู่แข่งได้อีกกี่ใบในเทิร์นนี้ (null = ไม่จำกัด) */
/** BS29 คิกนา-สวอน Mk-II (นอกมือของผู้เล่นใดก็ได้): เด็คของ player ถูกทิ้งด้วยเอฟเฟกต์ได้อีกกี่ใบในเทิร์นนี้ */
export function millCapAllLeft(state: GameState, db: CardDatabase, player: PlayerId): { left: number; src: StaticSource } | null {
  let best: { max: number; src: StaticSource } | null = null;
  for (const id of state.shownCards ?? []) {
    const c = state.cards[id];
    if (!c || !state.players[c.owner].hand.includes(id)) continue;
    for (const a of db.get(c.cardNo).abilities) if (a.kind === 'millCapAll' && (!best || a.max < best.max)) best = { max: a.max, src: { cardId: id, source: a.source } };
  }
  if (!best) return null;
  const used = state.milledAll?.turn === state.turn ? (state.milledAll[player] ?? 0) : 0;
  return { left: Math.max(0, best.max - used), src: best.src };
}

export function millCapLeft(state: GameState, db: CardDatabase, player: PlayerId): { left: number; src: StaticSource } | null {
  let best: { max: number; src: StaticSource } | null = null;
  for (const id of state.players[player].field) {
    if (effectsNegated(state, db, id)) continue;
    const level = cardLevel(state, db, id);
    for (const a of db.get(state.cards[id]!.cardNo).abilities) {
      if (a.kind === 'millCap' && a.levels.includes(level) && (!best || a.max < best.max)) best = { max: a.max, src: { cardId: id, source: a.source } };
    }
  }
  if (!best) return null;
  const used = state.milledByOpponent?.turn === state.turn ? (state.milledByOpponent[player] ?? 0) : 0;
  return { left: Math.max(0, best.max - used), src: best.src };
}

/** ทีมของการ์ด: ทีมบนการ์ด + ทีมที่เบรฟรวมร่างให้ (BSC02 ชุดตุ๊กตาเพนตัน: teamAlso granted) */
export function cardTeams(state: GameState, db: CardDatabase, cardId: string): string[] {
  const card = state.cards[cardId];
  if (!card) return [];
  const def = db.get(card.cardNo);
  if (card.braves.length === 0) return def.teams;
  const out = [...def.teams];
  for (const b of card.braves) {
    for (const a of db.get(state.cards[b]!.cardNo).abilities) {
      if (a.kind === 'teamAlso' && a.granted) for (const t of a.teams) if (!out.includes(t)) out.push(t);
    }
  }
  return out;
}

/** คอร์บนฟิลด์ของผู้เล่น (รีเสิร์ฟ + บนการ์ดของตัวเอง) */
export function fieldCoreCount(state: GameState, player: PlayerId): number {
  return state.players[player].reserve.length + ownField(state, player).reduce((n, id) => n + state.cards[id]!.cores.length, 0);
}

/**
 * BSC02 คัทลียา: การ์ดนี้ถูกระบุในเทิร์นนี้ และความสามารถนี้เป็นเอฟเฟกต์ "แอทแท็คสเต็ปของคู่แข่ง" / "เมื่อสปิริตนี้ป้องกัน" = ไม่ทำงาน
 * ดูจากข้อความบรรทัดเอฟเฟกต์ (ขึ้นต้นด้วยช่วงเวลานั้น) หรือ trigger เมื่อป้องกัน
 */
export function timingLocked(state: GameState, db: CardDatabase, cardId: string, ab: Ability): boolean {
  const tl = (state.timingLocks ?? []).filter((l) => l.cardId === cardId && l.turn === state.turn);
  if (tl.length === 0) return false;
  if (tl.some((l) => l.own) && /^(Flash\s*)?แอทแท็คสเต็ปของเรา/.test(((db.get(state.cards[cardId]!.cardNo).effects as { text?: string }[])[ab.source]?.text ?? '').trim())) return true;
  if (tl.every((l) => l.own)) return false;
  if (ab.kind === 'trigger' && (Array.isArray(ab.on) ? ab.on : [ab.on]).includes('block')) return true;
  const text = ((db.get(state.cards[cardId]!.cardNo).effects as { text?: string }[])[ab.source]?.text ?? '').trim();
  return /^(Flash\s*)?แอทแท็คสเต็ปของคู่แข่ง/.test(text) || text.includes('เมื่อสปิริตนี้ป้องกัน');
}

/** กติกา 16 ข้อ 2: ผู้เล่นนี้อยู่ "ระหว่าง Seal" = มีโซลคอร์อยู่ในไลฟ์ของตัวเอง (โซนที่นั่งที่ทำอยู่ · 2VS2 สลับโซนให้แล้ว) */
export function isSealed(state: GameState, player: PlayerId): boolean {
  return state.players[player].life.some((c) => state.cores[c]?.isSoul);
}

/** BS27 No.29 แอปเปิลกู้ด: การ์ดของคู่แข่งที่ทำให้สปิริต/อัลติเมทนี้ (คอสต์ตรง costs) สูญเสียเอฟเฟกต์ */
function costNegator(state: GameState, db: CardDatabase, cardId: string): StaticSource | null {
  const card = state.cards[cardId];
  if (!card || !state.players[card.owner].field.includes(cardId)) return null;
  const def = db.get(card.cardNo);
  if (def.type !== 'spirit' && def.type !== 'ultimate' && def.type !== 'brave') return null;
  const opp = card.owner === 'p1' ? 'p2' : 'p1';
  if (checkingNegation) return null;
  checkingNegation = true;
  try {
    for (const id of state.players[opp].field) {
      if (effectsLostNow(state, db, id)) continue;
      for (const a of db.get(state.cards[id]!.cardNo).abilities) {
        if (a.kind !== 'negateOpponentSpirits') continue;
        if (a.ownTurnOnly && state.turnPlayer !== opp) continue;
        if (!a.levels.includes(cardLevel(state, db, id))) continue;
        if (!a.costs.includes(fieldCost(state, db, cardId))) continue;
        if (!conditionHolds(state, id, a.if, false, false, db)) continue;
        return { cardId: id, source: a.source };
      }
    }
    // BS22 ไอออน: สปิริตคอสต์ N ของผู้เล่นทุกคน (ยกเว้นชื่อที่ระบุ) · Shield ที่ไม่รับผลการ์ดต้นเหตุกันได้ (Q4407)
    if (def.type === 'spirit') {
      for (const id of [...state.players.p1.field, ...state.players.p2.field]) {
        if (id === cardId) continue;
        const sd = db.get(state.cards[id]!.cardNo);
        if (!sd.abilities.some((a) => a.kind === 'negateSpiritsAll') || effectsLostNow(state, db, id)) continue;
        for (const a of sd.abilities) {
          if (a.kind !== 'negateSpiritsAll' || !a.levels.includes(cardLevel(state, db, id))) continue;
          if (a.excludeNames?.includes(def.name) || !a.costs.includes(fieldCost(state, db, cardId))) continue;
          if (state.cards[id]!.owner !== card.owner && effectBlocked(state, db, id, cardId)) continue;
          return { cardId: id, source: a.source };
        }
      }
    }
    return null;
  } finally {
    checkingNegation = false;
  }
}

/** BS27 แจ็คโอแลนเทิร์น: การ์ดนี้มี "ขณะถูกอัญเชิญ สปิริตทั้งหมดของคู่แข่งสูญเสียเอฟเฟกต์ทั้งหมด" */
export function summonNegatesOppDef(def: CardDef): boolean {
  return def.abilities.some((a) => a.kind === 'summonNegatesOpp');
}

/** ผู้เล่นที่กำลังอัญเชิญการ์ดที่มี summonNegatesOpp (null = ไม่มี) · ระหว่างนี้ effectsNegated ของสปิริตคู่แข่ง = true และไม่ใช้แคช */
let summonNegating: PlayerId | null = null;

/**
 * BS27 แจ็คโอแลนเทิร์น: ทำ fn "ขณะการ์ดนี้ถูกอัญเชิญ" (ถ้า def มี summonNegatesOpp) = สปิริตของคู่แข่งของ player สูญเสียเอฟเฟกต์ทั้งหมด
 * ครอบ: จ่ายคอสต์ (payableCost) / action อัญเชิญทั้งหมดใน game.ts / อัญเชิญด้วยเอฟเฟกต์ (placeCores · multiSummon) / trigger ที่เกิดจากการอัญเชิญ
 */
/** ระหว่างเอฟเฟกต์ในคิวทำงาน (หลังการ์ดลงสนามและ trigger อัญเชิญเข้าคิวแล้ว) ไม่ใช่ "ขณะถูกอัญเชิญ" แล้ว */
export function pauseSummoning<T>(fn: () => T): T {
  if (!summonNegating) return fn();
  const prev = summonNegating;
  summonNegating = null;
  try {
    return fn();
  } finally {
    summonNegating = prev;
  }
}

export function whileSummoning<T>(player: PlayerId, def: CardDef | null | undefined, fn: () => T): T {
  if (!def || !summonNegatesOppDef(def) || summonNegating === player) return fn();
  const prev = summonNegating;
  summonNegating = player;
  try {
    return fn();
  } finally {
    summonNegating = prev;
  }
}

/** BS27 บาบิเรเซอร์: การ์ดของคู่แข่งที่ทำให้ player สั่งใช้เบิร์สได้เมื่อจ่ายคอสต์ของการ์ดเบิร์สนั้นเท่านั้น */
export function burstCostRequiredSources(state: GameState, db: CardDatabase, player: PlayerId): StaticSource[] {
  const opp = player === 'p1' ? 'p2' : 'p1';
  return staticSources(state, db, [opp], 'burstCostRequired').filter((src) => {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'burstCostRequired' && x.source === src.source);
    return a?.kind === 'burstCostRequired' && conditionHolds(state, src.cardId, a.if, false, false, db);
  });
}

/** BS28 Accel ของการ์ดนี้ (ไม่มี = undefined) */
export function accelAbility(def: CardDef): Extract<Ability, { kind: 'accel' }> | undefined {
  return def.abilities.find((a): a is Extract<Ability, { kind: 'accel' }> => a.kind === 'accel');
}

/** BS28 Accel: การ์ดเสมือนสำหรับคิดคอสต์ (คอสต์/ลดคอสต์ของ Accel) */
export function accelCostDef(def: CardDef): CardDef {
  const a = accelAbility(def);
  if (!a) return def;
  return { ...def, cardNo: def.cardNo + '#accel', cost: a.cost, reduction: { ...a.reduction } };
}

/** BS28 Accel ใช้ได้ตอนนี้ไหม (จังหวะ · ในมือ ไม่ใช่นอกมือ · ไม่ดูคอร์) */
export function accelUsable(state: GameState, db: CardDatabase, player: PlayerId, cardId: string): boolean {
  const card = state.cards[cardId];
  if (!card || card.owner !== player || !state.players[player].hand.includes(cardId) || (state.shownCards ?? []).includes(cardId)) return false;
  const a = accelAbility(db.get(card.cardNo));
  if (!a || state.winner || state.choice || state.queue.length > 0) return false;
  const flash = state.battle?.flash;
  if (flash) {
    if (a.timing !== 'flash' || flash.priority !== player) return false;
    if (state.battle?.noFlash === player || handUseBanned(state, db, player)) return false;
    return true;
  }
  return state.turnPlayer === player && state.phase === 'main' && !state.battle;
}

/** BS28 ฮะนุมาริน: การ์ดของ player ที่ให้ใช้ Accel ในมือโดยไม่จ่ายคอสต์ได้ตอนนี้ (แอทแท็คสเต็ปของผู้เล่นทุกคน) */
/** BS30 เอแคลร์-ชิฟฟอน: แอทแท็คสเต็ปของผู้เล่นทุกคน Accel / การ์ดเมจิคในมือ (ไม่ใช่นอกมือ) ใช้ได้โดยไม่จ่ายคอสต์ */
export function handFreeCostSource(state: GameState, db: CardDatabase, player: PlayerId, cardId: string): StaticSource | null {
  if (state.phase !== 'attack' || !handCards(state, player).includes(cardId)) return null;
  return staticSources(state, db, [player], 'handMagicAccelFree')[0] ?? null;
}

export function accelFreeSource(state: GameState, db: CardDatabase, player: PlayerId): StaticSource | null {
  if (state.phase !== 'attack') return null;
  for (const src of staticSources(state, db, [player], 'accelFreeSummon')) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'accelFreeSummon' && x.source === src.source);
    if (a?.kind === 'accelFreeSummon' && conditionHolds(state, src.cardId, a.if, false, false, db)) return src;
  }
  return null;
}

/** BS28 ฮะนุมาริน: การ์ดของฝ่ายโจมตีที่ทำให้สปิริต Lv ต่ำของฝ่ายป้องกัน (blockerId) ป้องกันผู้โจมตีตอนนี้ไม่ได้ */
function lowLevelUnblockSource(state: GameState, db: CardDatabase, attackerId: string, blockerId: string): StaticSource | null {
  const atk = state.cards[attackerId];
  if (!atk || db.get(state.cards[blockerId]!.cardNo).type === 'ultimate') return null;
  const lv = cardLevel(state, db, blockerId);
  for (const src of staticSources(state, db, [atk.owner], 'allyAttackLowLevelUnblock')) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'allyAttackLowLevelUnblock' && x.source === src.source);
    if (a?.kind !== 'allyAttackLowLevelUnblock' || lv > a.maxLevel || !matchesFilter(state, db, attackerId, a.attacker)) continue;
    if (!conditionHolds(state, src.cardId, a.if, false, false, db) || effectBlocked(state, db, src.cardId, blockerId)) continue;
    return src;
  }
  return null;
}

/** BS28 เนโร-ดรากดิอุส: การ์ดของเราที่เสื่อมสภาพได้เพื่อถือว่าจ่ายคอสต์ของการ์ดในมือนี้แล้วสูงสุด amount (เมนสเต็ปของเรา) */
export function exhaustPaySources(state: GameState, db: CardDatabase, player: PlayerId, cardId: string): { cardId: string; amount: number; source: number; reserveTrash?: true; destroyBrave?: string }[] {
  if (state.phase !== 'main' || state.turnPlayer !== player || state.battle) return [];
  if (!state.players[player].hand.includes(cardId)) return [];
  const out: { cardId: string; amount: number; source: number; reserveTrash?: true; destroyBrave?: string }[] = [];
  for (const src of staticSources(state, db, [player], 'exhaustPaysCost')) {
    const ab = db.get(state.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'exhaustPaysCost' && a.source === src.source);
    if (ab?.kind !== 'exhaustPaysCost' || out.some((o) => o.cardId === src.cardId)) continue;
    // BS23 อัลบินาคา: ทำลายเบรฟ 1 ใบของการ์ดนี้ = จ่ายแล้วเท่าคอสต์ของเบรฟนั้น (ใบแรกที่ไม่ใช่อิมาจิน)
    if (ab.destroyBrave) {
      const b = state.cards[src.cardId]!.braves.find((x) => !isImagine(db.get(state.cards[x]!.cardNo)));
      if (b && matchesFilter(state, db, cardId, ab.filter)) out.push({ cardId: src.cardId, amount: db.get(state.cards[b]!.cardNo).cost, source: ab.source, destroyBrave: b });
      continue;
    }
    // BS23 อัฟรีเอล: ไม่ต้องเสื่อมสภาพ ต้องมีคอร์ในรีเสิร์ฟ
    if (ab.reserveTrash ? state.players[player].reserve.length === 0 : state.cards[src.cardId]!.state !== 'refresh') continue;
    if (matchesFilter(state, db, cardId, ab.filter)) out.push({ cardId: src.cardId, amount: ab.amount, source: ab.source, ...(ab.reserveTrash ? { reserveTrash: true as const } : {}) });
  }
  return out;
}

/** BS10 สิงโตควันม่วง / BS28 มุลซิเอลา: ความสามารถทิ้งเด็คเพื่อลดคอสต์ที่ใช้ได้ตอนนี้ (outsideOnly = การ์ดต้องอยู่นอกมือ) */
export function millCostReduceAb(state: GameState, def: CardDef, cardId: string): Extract<CardDef['abilities'][number], { kind: 'millCostReduce' }> | null {
  const ab = def.abilities.find((a) => a.kind === 'millCostReduce');
  if (ab?.kind !== 'millCostReduce') return null;
  if (ab.outsideOnly && !(state.shownCards ?? []).includes(cardId)) return null;
  return ab;
}

/** BS28 (ฟ้า): จำนวนการ์ดที่วางอยู่นอกมือของผู้เล่นนี้ที่ตรงตัวกรอง */
export function outsideCount(state: GameState, db: CardDatabase, player: PlayerId, filter: CardFilter): number {
  const shown = state.shownCards ?? [];
  if (shown.length === 0) return 0;
  return state.players[player].hand.filter((id) => shown.includes(id) && matchesFilter(state, db, id, { ...filter, withShown: true })).length;
}

/** BS28 อิโบอิโนะคอง: เบรฟที่รวมร่างอยู่ของผู้เล่นนี้ถือว่าคอสต์ 0 ตอนนี้ไหม */
export function braveCostZeroFor(state: GameState, player: PlayerId): boolean {
  return (state.braveCostZero ?? []).some((b) => b.player === player && b.turn === state.turn);
}

/** BS28 สีดา: การ์ดของเราที่ทำให้สปิริตนี้ป้องกันผู้โจมตีที่ "ไม่ถูกป้องกัน" ได้ */
export function blockUnblockableFor(state: GameState, db: CardDatabase, cardId: string): StaticSource | null {
  const owner = state.cards[cardId]!.owner;
  for (const src of staticSources(state, db, [owner], 'blockUnblockable')) {
    const ab = db.get(state.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'blockUnblockable' && a.source === src.source);
    if (ab?.kind === 'blockUnblockable' && conditionHolds(state, src.cardId, ab.if, false, false, db) && matchesFilter(state, db, cardId, ab.allies)) return src;
  }
  return null;
}

/** BS28 เลเซอร์-เลออน: "ผู้รวมร่าง BP+" ของสปิริตรวมร่างของ player เป็น 0 ตอนนี้ไหม */
export function braveBpZeroFor(state: GameState, db: CardDatabase, player: PlayerId, cardId?: string): boolean {
  if ((state.braveBpZero ?? []).some((b) => b.player === player && b.turn === state.turn)) return true;
  if (state.battle?.braveBpZeroBattle === player && (!state.battle.braveBpZeroBy || !!braveHostOf(state, state.battle.braveBpZeroBy))) return true;
  const opp = player === 'p1' ? 'p2' : 'p1';
  return staticSources(state, db, [opp], 'oppBraveBpZero').some((src) => {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'oppBraveBpZero' && x.source === src.source);
    // แท่นบูชาแห่งดวงดาว: ผลกับสปิริตรวมร่างของคู่แข่ง = Shield ที่ไม่รับผลการ์ดใบนี้กันได้ (ผู้เล่นแจ้ง 86.8.13)
    return a?.kind === 'oppBraveBpZero' && conditionHolds(state, src.cardId, a.if, false, false, db) && !(cardId && effectBlocked(state, db, src.cardId, cardId));
  });
}

/** BS28 Bombard: จำนวนการ์ดที่ Bombard ของ player เปิด (bombardCount แทนค่าเริ่มต้น) */
export function bombardCountFor(state: GameState, db: CardDatabase, player: PlayerId, base: number): { count: number; src: StaticSource | null } {
  for (const src of staticSources(state, db, [player], 'bombardCount')) {
    const a = db.get(state.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'bombardCount' && x.source === src.source);
    if (a?.kind === 'bombardCount' && conditionHolds(state, src.cardId, a.if, false, false, db) && a.count > base) return { count: a.count, src };
  }
  return { count: base, src: null };
}

/** BS29 จักกลิงกาเรียน: การ์ดของเจ้าของผู้โจมตีที่ทำให้ "ไม่เทียบ BP ถือว่าไม่ถูกป้องกัน" (ผู้ป้องกันทุกตัวคอสต์ตั้งแต่ minCost) */
export function unblockedVsCostSource(state: GameState, db: CardDatabase, attackerId: string, blockers: string[]): StaticSource | null {
  const owner = state.cards[attackerId]?.owner;
  if (!owner || blockers.length === 0) return null;
  for (const id of state.players[owner].field) {
    if (effectsNegated(state, db, id)) continue;
    const level = cardLevel(state, db, id);
    for (const ab of db.get(state.cards[id]!.cardNo).abilities) {
      if (ab.kind !== 'unblockedVsCost' || !ab.levels.includes(level)) continue;
      if (!conditionHolds(state, id, ab.if, false, false, db) || !matchesFilter(state, db, attackerId, ab.attacker)) continue;
      if (!blockers.every((b) => !!state.cards[b] && fieldCost(state, db, b) >= ab.minCost)) continue;
      return { cardId: id, source: ab.source };
    }
  }
  return null;
}

// ---------------------------------------------------------------- BS30 Advent (煌臨)
export function adventAbility(def: CardDef): Extract<Ability, { kind: 'advent' }> | undefined {
  return def.abilities.find((a): a is Extract<Ability, { kind: 'advent' }> => a.kind === 'advent');
}

/** สปิริตของเราที่การ์ด cardId (ในมือ) Advent ลงได้ (ตรงเงื่อนไข · ไม่ใช่การ์ดที่รอ) */
export function adventTargets(state: GameState, db: CardDatabase, player: PlayerId, cardId: string): string[] {
  const card = state.cards[cardId];
  const ab = card ? adventAbility(db.get(card.cardNo)) : undefined;
  if (!ab) return [];
  return state.players[player].field.filter((id) => {
    const c = state.cards[id]!;
    if (c.owner !== player) return false;
    const def = db.get(c.cardNo);
    // เบรฟในรูปแบบสปิริต / เน็กซัสที่กลายเป็นสปิริต Advent ทับไม่ได้ (เจ้าของโปรเจกต์ยืนยัน) · คอสต์ = รวมเบรฟที่รวมร่าง (fieldCost)
    if (def.type !== 'spirit') return false;
    // สปิริตที่ไม่รับผลเอฟเฟกต์ใด ๆ (เช่น ทาเคะนาชิ ฟอร์เทรส) Advent ทับไม่ได้
    if (effectBlocked(state, db, cardId, id)) return false;
    return matchesFilter(state, db, id, ab.target);
  });
}

/** โซลคอร์ของ player ที่ใช้ Advent ได้ (สนาม/รีเสิร์ฟ/ไลฟ์ · กฎทางการ) */
export function adventSoulCores(state: GameState, player: PlayerId): string[] {
  const p = state.players[player];
  // 2VS2: โซลคอร์ "ของเรา" = ของที่นั่งที่ทำ Advent เท่านั้น (สนามใช้ร่วมกัน: ห้ามหยิบโซลคอร์ของเพื่อนร่วมทีม · ผู้เล่นรายงาน 86.8.6)
  const seat = activeSeat(state, player);
  const isSoul = (c: string) => !!state.cores[c]?.isSoul && state.cores[c]!.owner === player && (!p.partner || (state.cores[c]!.seat ?? 0) === seat);
  return [...p.reserve.filter(isSoul), ...p.field.flatMap((id) => state.cards[id]!.cores.filter(isSoul)), ...p.life.filter(isSoul)];
}

/** การ์ด cardId ในมือของ player Advent ได้ตอนนี้ (จังหวะ Flash ของแอทแท็คสเต็ป · มีโซลคอร์ · มีเป้า) */
export function adventUsable(state: GameState, db: CardDatabase, player: PlayerId, cardId: string): boolean {
  const card = state.cards[cardId];
  if (!card || card.owner !== player || !state.players[player].hand.includes(cardId) || (state.shownCards ?? []).includes(cardId)) return false;
  if (!adventAbility(db.get(card.cardNo)) || state.winner || state.choice || state.queue.length > 0) return false;
  const flash = state.battle?.flash;
  if (!flash || state.phase !== 'attack' || flash.priority !== player) return false;
  if (state.battle?.noFlash === player || handUseBanned(state, db, player)) return false;
  return adventSoulCores(state, player).length > 0 && adventTargets(state, db, player, cardId).length > 0;
}

/**
 * "เมื่อเป็นการโจมตีครั้งแรกในเทิร์น": การโจมตีที่กำลังเกิด = ครั้งแรกของเทิร์น และผู้โจมตีคือการ์ดนี้
 * (เดิมตรวจแค่ผู้โจมตีคนแรกของเทิร์น = การ์ดที่ฟื้นสภาพตัวเองแล้วโจมตีซ้ำเข้าเงื่อนไขทุกครั้ง · ทวินเฮด-คอลลี่ Forum 2026-12-23)
 */
export function isFirstAttackOfTurn(state: GameState, cardId: string): boolean {
  const a = state.attackedThisTurn;
  return state.firstAttack?.turn === state.turn && state.firstAttack.cardId === cardId && a?.turn === state.turn && a.ids.length === 1;
}

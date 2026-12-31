/**
 * ตัวตรวจกฎพื้นฐานของ state (ใช้กับเกมที่บอท/การสุ่มท่าเล่น · fuzz.test.ts)
 * สิ่งที่ต้องจริงเสมอไม่ว่าการ์ดใบไหนทำงาน: คอร์/การ์ดอยู่ที่เดียว ไม่หาย ไม่ซ้ำ ·
 * ค่าที่คำนวณได้เป็นตัวเลขปกติ · เกมไม่ค้างในสภาพที่ไม่มีใครทำอะไรได้
 * คืนรายการข้อความที่ผิด (ว่าง = ผ่าน)
 */
import type { CardDatabase } from '@bs/cards';
import { cardLevel, currentBp, isSpiritCard, type GameState, type PlayerId } from '../src';
import { noLoseSource } from '../src/rules';

const PLAYERS: PlayerId[] = ['p1', 'p2'];

export function checkInvariants(s: GameState, db: CardDatabase): string[] {
  const bad: string[] = [];
  const name = (id: string) => {
    const c = s.cards[id];
    if (!c) return `${id}(ไม่มีการ์ด)`;
    try {
      return `${db.get(c.cardNo).name}[${id}]`;
    } catch {
      return `${c.cardNo}[${id}]`;
    }
  };

  // ---- คอร์: ทุกเม็ดใน s.cores อยู่ที่เดียว และทุกที่อ้างคอร์ที่มีจริง
  const coreAt = new Map<string, string[]>();
  const seeCore = (id: string, where: string) => coreAt.set(id, [...(coreAt.get(id) ?? []), where]);
  for (const p of PLAYERS) {
    const zones = [s.players[p], ...(s.players[p].partner ? [s.players[p].partner!] : [])];
    zones.forEach((z, i) => {
      for (const c of z.life) seeCore(c, `${p}${i}.life`);
      for (const c of z.reserve) seeCore(c, `${p}${i}.reserve`);
      for (const c of z.trashCores) seeCore(c, `${p}${i}.trashCores`);
      for (const c of z.sideCores ?? []) seeCore(c, `${p}${i}.sideCores`);
    });
  }
  for (const card of Object.values(s.cards)) for (const c of card.cores) seeCore(c, `card ${name(card.id)}`);
  for (const [id, where] of coreAt) {
    if (!s.cores[id]) bad.push(`คอร์ ${id} ถูกอ้างที่ ${where.join(' + ')} แต่ไม่มีใน s.cores`);
    if (where.length > 1) bad.push(`คอร์ ${id} อยู่หลายที่: ${where.join(' + ')}`);
  }
  for (const id of Object.keys(s.cores)) if (!coreAt.has(id)) bad.push(`คอร์ ${id} ไม่อยู่ที่ไหนเลย (ควรถูกลบเมื่อกลับวอยด์)`);
  // โซลคอร์: ฝั่งละไม่เกินจำนวนที่นั่ง (2VS2: คอร์บนการ์ดเป็นของเจ้าของการ์ด = โซลคอร์ย้ายไปอยู่กับเพื่อนด้วยเอฟเฟกต์ได้ · กติกา 15 ข้อ 2)
  for (const p of PLAYERS) {
    const n = Object.values(s.cores).filter((c) => c.isSoul && c.owner === p).length;
    const seats = s.players[p].partner ? 2 : 1;
    if (n > seats) bad.push(`โซลคอร์ของ ${p} มี ${n} เม็ด (ที่นั่ง ${seats})`);
  }

  // ---- การ์ด: อยู่ได้โซนเดียว (อิมาจินอยู่ใน braves ของผู้รวมร่างสองตัวได้)
  const cardAt = new Map<string, string[]>();
  const seeCard = (id: string, where: string) => cardAt.set(id, [...(cardAt.get(id) ?? []), where]);
  for (const p of PLAYERS) {
    const zones = [s.players[p], ...(s.players[p].partner ? [s.players[p].partner!] : [])];
    zones.forEach((z, i) => {
      for (const c of z.deck) seeCard(c, `${p}${i}.deck`);
      for (const c of z.hand) seeCard(c, `${p}${i}.hand`);
      for (const c of z.trashCards) seeCard(c, `${p}${i}.trash`);
      if (z.burst) seeCard(z.burst, `${p}${i}.burst`);
      for (const c of z.songs ?? []) seeCard(c, `${p}${i}.songs`);
      for (const c of z.fieldMagics ?? []) seeCard(c, `${p}${i}.fieldMagics`);
    });
    for (const c of s.players[p].field) seeCard(c, `${p}.field`);
  }
  for (const c of s.depleting ?? []) seeCard(c, 'depleting');
  for (const card of Object.values(s.cards)) {
    for (const b of new Set(card.braves)) seeCard(b, `braves ของ ${name(card.id)}`);
    for (const b of card.under ?? []) seeCard(b, `under ของ ${name(card.id)}`);
    for (const b of card.advented ?? []) seeCard(b, `advented ของ ${name(card.id)}`);
    if (card.braves.length !== new Set(card.braves).size) bad.push(`${name(card.id)} มีเบรฟซ้ำใน braves`);
  }
  for (const [id, where] of cardAt) {
    const card = s.cards[id];
    if (!card) {
      bad.push(`การ์ด ${id} ถูกอ้างที่ ${where.join(' + ')} แต่ไม่มีใน s.cards`);
      continue;
    }
    const imagineBoth = !!card.imagine && where.length === 2 && where.every((w) => w.startsWith('braves'));
    if (where.length > 1 && !imagineBoth) bad.push(`การ์ด ${name(id)} อยู่หลายที่: ${where.join(' + ')}`);
  }
  for (const id of s.shownCards ?? []) if (!cardAt.get(id)?.some((w) => w.endsWith('.hand'))) bad.push(`การ์ดนอกมือ ${name(id)} ไม่อยู่ใน hand`);

  // ---- การ์ดนอกสนามไม่มีคอร์ / เบรฟค้าง
  const onField = new Set(PLAYERS.flatMap((p) => s.players[p].field));
  const waiting = new Set(s.depleting ?? []);
  const braved = new Set(Object.values(s.cards).flatMap((c) => (onField.has(c.id) || waiting.has(c.id) ? c.braves : [])));
  for (const card of Object.values(s.cards)) {
    const here = onField.has(card.id) || waiting.has(card.id);
    if (!here && !braved.has(card.id) && card.cores.length) bad.push(`${name(card.id)} ไม่อยู่บนสนามแต่มีคอร์ ${card.cores.length} เม็ด (${cardAt.get(card.id)?.join('+') ?? 'ไม่อยู่ในโซนใด'})`);
    if (!here && card.braves.length) bad.push(`${name(card.id)} ไม่อยู่บนสนามแต่ยังมีเบรฟ (${cardAt.get(card.id)?.join('+') ?? 'ไม่อยู่ในโซนใด'})`);
  }
  for (const p of PLAYERS) {
    for (const id of s.players[p].field) {
      const card = s.cards[id];
      if (!card) continue;
      if (card.owner !== p) bad.push(`${name(id)} อยู่บนสนาม ${p} แต่เจ้าของคือ ${card.owner}`);
      for (const b of card.braves) if (onField.has(b)) bad.push(`เบรฟ ${name(b)} อยู่ทั้งใน field และ braves ของ ${name(id)}`);
      // ค่าที่คำนวณได้ต้องเป็นตัวเลขปกติ
      let lv = 0;
      let bp = 0;
      try {
        lv = cardLevel(s, db, id);
        bp = currentBp(s, db, id);
      } catch (e) {
        bad.push(`คำนวณ Lv/BP ของ ${name(id)} แล้ว error: ${(e as Error).message}`);
        continue;
      }
      if (!Number.isInteger(lv) || lv < 0 || lv > 6) bad.push(`${name(id)} Lv = ${lv}`);
      if (!Number.isFinite(bp) || bp < 0) bad.push(`${name(id)} BP = ${bp}`);
    }
  }

  // ---- จังหวะนิ่ง (ไม่มีคำถาม ไม่มีคิว): สปิริตที่คอร์ไม่ถึง Lv1 ต้องสูญสลายไปแล้ว
  const idle = !s.choice && s.queue.length === 0 && !s.winner && !s.resume;
  if (idle) {
    for (const p of PLAYERS) {
      for (const id of s.players[p].field) {
        const card = s.cards[id];
        if (!card || !isSpiritCard(s, db, id)) continue;
        let lv = 1;
        try {
          lv = cardLevel(s, db, id);
        } catch {
          continue;
        }
        if (lv < 1) bad.push(`${name(id)} อยู่บนสนามที่ Lv ${lv} (คอร์ ${card.cores.length}) ตอนเกมนิ่ง`);
      }
    }
    if (s.depleting?.length) bad.push(`ยังมีการ์ดรอ (depleting) ตอนเกมนิ่ง: ${s.depleting.map(name).join(', ')}`);
  }
  if (!s.choice && !s.winner && s.queue.length > 0 && !s.resume) bad.push(`คิวเอฟเฟกต์ค้าง ${s.queue.length} อันโดยไม่มีคำถาม`);

  // ---- การต่อสู้ / ผลแพ้ชนะ
  if (s.battle) {
    if (!s.cards[s.battle.attackerId]) bad.push(`ผู้โจมตี ${s.battle.attackerId} ไม่มีใน s.cards`);
    for (const b of s.battle.blockers) if (!s.cards[b]) bad.push(`ผู้ป้องกัน ${b} ไม่มีใน s.cards`);
  }
  if (s.winner && !s.endReason) bad.push('มีผู้ชนะแต่ไม่มี endReason');
  // ยกเว้นเอล-ราฟิล (ไลฟ์ 0 แล้วยังไม่แพ้)
  // 2VS2: ทีมแพ้เมื่อไลฟ์ของทั้งสองคนเป็น 0 (กติกา 15)
  for (const p of PLAYERS) if (!s.winner && idle && s.players[p].life.length === 0 && (s.players[p].partner?.life.length ?? 0) === 0 && !noLoseSource(s, db, p)) bad.push(`${p} ไลฟ์ 0 แต่เกมยังไม่จบ`);
  return bad;
}

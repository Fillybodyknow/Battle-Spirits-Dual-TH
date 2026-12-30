/**
 * เกมสุ่มท่าด้วยเด็คที่เน้นการ์ดชุดที่ยังไม่เปิด (fuzz-helpers.ts): ตรวจกฎพื้นฐานหลังทุก action (invariants.ts)
 * + applyAction ไม่แก้ state เดิม + เล่นซ้ำได้ state เดิม
 * รันหนักขึ้นก่อนเปิดชุดใหม่: FUZZ_N=600 FUZZ_FROM=<seed> npx vitest run … packages/engine/test/fuzz.test.ts
 * (เพิ่มชุดที่ยังไม่เปิด = เพิ่มใน NEW_SETS ของ fuzz-helpers.ts)
 */
import { describe, expect, it } from 'vitest';
import { createGame } from '../src';
import { db } from './bot-helpers';
import { fuzzGame, mixedDeck, NEW_POOL, NEW_SETS } from './fuzz-helpers';
import { checkInvariants } from './invariants';

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const N = Number(env.FUZZ_N ?? 40);
const FROM = Number(env.FUZZ_FROM ?? 1);

describe('fuzz: การ์ดชุดที่ยังไม่เปิด', () => {
  it('ตัวตรวจจับของผิดได้จริง (คอร์/การ์ดซ้ำที่ · คอร์หาย)', () => {
    const s = createGame({ db, decks: { p1: mixedDeck(1), p2: mixedDeck(2) }, seed: 1 }).state;
    expect(checkInvariants(s, db)).toEqual([]);
    const dupCore = structuredClone(s);
    dupCore.players.p1.reserve.push(dupCore.players.p2.life[0]!);
    expect(checkInvariants(dupCore, db).join('\n')).toContain('อยู่หลายที่');
    const dupCard = structuredClone(s);
    dupCard.players.p1.hand.push(dupCard.players.p1.deck[0]!);
    expect(checkInvariants(dupCard, db).join('\n')).toContain('อยู่หลายที่');
    const lost = structuredClone(s);
    lost.players.p1.reserve.pop();
    expect(checkInvariants(lost, db).join('\n')).toContain('ไม่อยู่ที่ไหนเลย');
  });

  it('รายการชุดใหม่มีการ์ดจริง', () => {
    expect(NEW_SETS.length).toBeGreaterThan(0);
    expect(NEW_POOL.length).toBeGreaterThan(100);
  });

  it(`สุ่มท่า ${N} เกม (ครึ่งหนึ่งเริ่มด้วยคอร์/มือมาก): ไม่ผิดกฎพื้นฐาน ไม่ค้าง เล่นซ้ำได้ผลเดิม`, () => {
    const problems: string[] = [];
    for (let seed = FROM; seed < FROM + N; seed++) {
      const rich = seed % 2 === 0;
      const r = fuzzGame({ p1: mixedDeck(seed * 2, 0.8), p2: mixedDeck(seed * 2 + 1, 0.8) }, seed, rich ? { config: { initialReserve: 9, initialHand: 7 } } : {});
      problems.push(...r.problems);
    }
    expect(problems.slice(0, 8)).toEqual([]);
  }, 1800000);

  it(`2VS2 / 1VS2 สุ่มท่า ${Math.ceil(N / 4)} เกม: ไม่ผิดกฎพื้นฐาน ไม่ค้าง เล่นซ้ำได้ผลเดิม`, () => {
    const problems: string[] = [];
    for (let seed = FROM; seed < FROM + Math.ceil(N / 4); seed++) {
      const d = (k: number) => mixedDeck(seed * 4 + k + 9000, 0.8);
      const partners = seed % 3 === 0 ? { p2: d(3) } : { p1: d(2), p2: d(3) };
      problems.push(...fuzzGame({ p1: d(0), p2: d(1) }, seed, { partners, maxActions: 4000 }).problems);
    }
    expect(problems.slice(0, 8)).toEqual([]);
  }, 1800000);
});

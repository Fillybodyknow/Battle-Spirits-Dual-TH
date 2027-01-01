import { expect, it } from 'vitest';
import { GATES } from '../solo/gates';
import { SOLO_NODES, soloCoins } from './soloCoins';

it('รายชื่อด่านที่ให้ Coin ตรงกับด่านดวลทุกด่านในโหมด SOLO', () => {
  const duels = GATES.filter((g) => !g.soon).flatMap((g) => g.nodes.filter((n) => (n.kind === 'duel' || n.kind === 'practice') && !n.lesson).map((n) => [`${g.id}/${n.id}`, 15 + 5 * (n.stars ?? 3)] as const));
  expect(SOLO_NODES.map((n) => [n, soloCoins(n)]).sort()).toEqual(duels.map((x) => [...x]).sort());
  expect(soloCoins('constructor')).toBe(0);
});

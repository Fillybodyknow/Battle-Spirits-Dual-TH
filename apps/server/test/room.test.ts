import { describe, expect, it } from 'vitest';
import { AFK_MS, ANIM_MAX_MS, CHOOSE_MS, GameRoom } from '../src/room';
import { pressSpot, type ServerMsg } from '../src/protocol';
import { actorOf, actorSeats, allZones, blockForced, type GameState, type PlayerId } from './engine';
import { ALL, CLONE, db, deps, init, KEYS, msgs, seat, step } from './helpers';

declare const process: { env: Record<string, string | undefined> };
const T0 = 1_800_000_000_000;
const start = (o = {}, seed = 1, now = T0) => {
  const room = GameRoom.create(init(o), deps(seed), now);
  room.handle(room.data.coin, { t: 'first', first: 'p1' }, now, ALL);
  return room;
};

/** ตรวจแบบไม่พึ่ง redact.ts: ใบไหนมองเห็นแม้อยู่โซนปิด ต้องเคยมีเหตุให้เห็นจริง */
function leaks(view: GameState, real: GameState, viewer: PlayerId | null, everSeen: Set<string>): string[] {
  const bad: string[] = [];
  const pub = new Set(real.shownCards ?? []);
  const c = real.choice;
  const asked = new Set<string>(JSON.stringify(c && c.player === viewer && !('blind' in c && c.blind) ? c : null).match(/"[^"]+"/g)?.map((x) => x.slice(1, -1)) ?? []);
  for (const p of ['p1', 'p2'] as const) {
    for (const z of allZones(real, p)) {
      const closed = [...z.deck, ...(p === viewer ? [] : [...z.hand.filter((id) => !pub.has(id)), ...(z.burst ? [z.burst] : [])])];
      for (const id of closed) if (view.cards[id]!.cardNo !== CLONE && !everSeen.has(id) && !asked.has(id)) bad.push(id);
    }
  }
  if (view.rng !== 0) bad.push('rng');
  return bad;
}

/** เล่นทั้งเกม ตรวจทุกข้อความที่ส่งออก */
function playThrough(room: GameRoom, max = 1500) {
  const sides = ['p1', 'p2', 'watch'] as const;
  const seen = { p1: new Set<string>(), p2: new Set<string>(), watch: new Set<string>() };
  const logs: Record<string, number> = { p1: room.data.state!.log.length, p2: room.data.state!.log.length, watch: room.data.state!.log.length };
  let n = 0;
  let named = 0;
  let biggest = 0;
  while (room.data.status === 'playing' && n++ < max) {
    const before = room.data.state!;
    const out = step(room, T0 + n * 1000);
    const real = room.data.state!;
    for (const v of sides) {
      const viewer = v === 'watch' ? null : v;
      const m = msgs(out, v, 'upd')[0]!;
      biggest = Math.max(biggest, JSON.stringify(m).length);
      for (const e of m.events) {
        if (e.type === 'cardsRevealed') e.cardIds.forEach((id) => seen[v].add(id));
        if (e.type === 'cardShown') seen[v].add(e.cardId);
        // ใช้จากมือโดยการ์ดยังอยู่ในมือ = ประกาศแล้ว (ต้องเป็นฝั่งที่เล่นเอฟเฟกต์นั้นเอง)
        if ((e.type === 'accelUsed' || e.type === 'effectResolving') && real.cards[e.cardId]?.owner === e.player) {
          seen[v].add(e.cardId);
        }
      }
      // เคยอยู่ในที่เปิดเผย
      for (const s of [before, real]) {
        const hid = new Set((['p1', 'p2'] as const).flatMap((p) => allZones(s, p).flatMap((z) => [...z.deck, ...(p === viewer ? [] : [...z.hand, ...(z.burst ? [z.burst] : [])])])));
        for (const id of Object.keys(s.cards)) if (!hid.has(id)) seen[v].add(id);
      }
      expect(leaks(m.state, real, viewer, seen[v])).toEqual([]);
      expect(m.state.log).toEqual([]);
      // เด็คที่ส่งไปไม่บอกลำดับ
      for (const p of ['p1', 'p2'] as const) for (const z of allZones(m.state, p)) expect(z.deck).toEqual([...z.deck].sort());
      // log ต่อกันได้ครบ
      expect(m.logFrom === logs[v] || m.logFrom === 0).toBe(true);
      logs[v] = m.logFrom + m.log.length;
      expect(logs[v]).toBe(real.log.length);
      // ชื่อการ์ดในมือคู่แข่งที่ยังไม่เคยเห็น ห้ามอยู่ในข้อความ
      if (viewer) {
        const text = JSON.stringify([m.state.choice, m.state.queue, m.events]);
        const visible = new Set(Object.values(m.state.cards).filter((c) => c.cardNo !== CLONE).map((c) => db.get(c.cardNo).name));
        for (const z of allZones(real, viewer === 'p1' ? 'p2' : 'p1')) {
          for (const id of z.hand) {
            const name = db.get(real.cards[id]!.cardNo).name;
            if (m.state.cards[id]!.cardNo === CLONE && !visible.has(name) && text.includes(name)) named++;
          }
        }
      }
    }
  }
  expect(named).toBe(0);
  return { n, biggest, stored: JSON.stringify(room.data).length };
}

describe('ห้องเกมบนเซิร์ฟเวอร์', () => {
  it.each([
    ['sd01', 'sd03', 1],
    ['sd02', 'sd04', 2],
    ['sd03', 'sd02', 3],
  ])('บอทเล่นจนจบเกม %s vs %s: ไม่มีการ์ดที่ซ่อนอยู่หลุดไปถึงอีกฝ่าย/ผู้ชม', (a, b, seed) => {
    const room = start({ seats: { p1: seat('a', a), p2: seat('b', b) } }, seed);
    const r = playThrough(room);
    expect(room.data.status).toBe('over');
    expect(room.data.state!.winner).toBeTruthy();
    // ภารกิจ: นับตรงกับที่เกิดขึ้นจริงในเกม
    const { log } = room.data.state!;
    for (const [k, foe] of [['p1', 'p2'], ['p2', 'p1']] as const) {
      const s = room.statsOf(k);
      expect(s.summon).toBe(log.filter((e) => e.type === 'summoned' && e.player === k).length);
      expect(s.life ?? 0).toBe(log.reduce((n, e) => n + (e.type === 'lifeLost' && e.player === foe ? e.amount : 0), 0));
      expect(Object.keys(s).some((x) => x.startsWith('c:'))).toBe(true);
    }
    // ขนาดที่เก็บต้องไม่เกินลิมิตของ Durable Object (2 MB ต่อคีย์)
    expect(r.stored).toBeLessThan(1_500_000);
  }, 60_000);

  // เด็คจากการ์ดทั้งชุด (เอฟเฟกต์ทุกแบบ) · ปกติ 4 คู่ · LEAK_ALL=1 = ทุกชุด · LEAK_SHARD=i/n แบ่งรันพร้อมกัน
  const sets = [...new Set(db.all().map((c) => c.set!).filter((x) => /^BSC?[0-9]+$/.test(x)))].sort();
  const [si, sn] = (process.env.LEAK_SHARD ?? '0/1').split('/').map(Number) as [number, number];
  const picked = (process.env.LEAK_ALL ? sets : ['BS05', 'BS13', 'BS26', 'BS29']).filter((_, i) => i % sn === si);
  it.each(picked)('ไม่มีข้อมูลหลุด: เด็คชุด %s', (set) => {
    const deck = (name: string, r: () => number) => {
      const list = db.all().filter((c) => c.set === name && c.type !== undefined).map((c) => c.cardNo);
      while (list.length < 40) list.push(...list.slice(0, 40 - list.length));
      return list.map((x) => [r(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    };
    const room = GameRoom.create(init(), deps(7), T0);
    const r = deps(set.length + Number(set.replace(/\D/g, ''))).random;
    room.data.start.decks = { p1: deck(set, r), p2: deck(sets[(sets.indexOf(set) + 1) % sets.length]!, r) };
    room.handle(room.data.coin, { t: 'first', first: 'p1' }, T0, ALL);
    const res = playThrough(room, 400);
    if (process.env.LEAK_ALL) console.log(set, JSON.stringify(res));
  }, 120_000);

  it('2VS2: เพื่อนร่วมทีมกดผ่านแฟลช / ไม่ป้องกัน พร้อมกัน (ข้อความถึงติดกัน) = รับทั้งคู่ เกมเดินต่อ ไม่กระทบจังหวะถัดไป', () => {
    const pairs = { passFlash: 0, noBlock: 0 };
    let late = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const room = start({ seats: { p1: seat('a', 'sd01'), p1b: seat('c', 'sd02'), p2: seat('b', 'sd03'), p2b: seat('d', 'sd04') } }, seed);
      for (let n = 1; n < 700 && room.data.status === 'playing'; n++) {
        const st = room.data.state!;
        const b = st.battle;
        const waiting = !b || st.choice ? null : b.flash ? (b.flash.seatsPassed?.length ? null : 'passFlash') : b.step === 'declareBlock' && actorSeats(st).length === 2 ? 'noBlock' : null;
        if (!waiting) {
          step(room, T0 + n * 1000, 1);
          continue;
        }
        const side = actorOf(st)!;
        const at = pressSpot(st);
        // สลับว่าใครถึงเซิร์ฟเวอร์ก่อน
        const keys = n % 2 ? KEYS[side] : [...KEYS[side]].reverse();
        // บังคับป้องกัน (True-Rage) = กดไม่ป้องกันไม่ได้ ให้บอทเดินแทน
        if (waiting === 'noBlock' && blockForced(st, db)) {
          step(room, T0 + n * 1000, 1);
          continue;
        }
        for (const k of keys) {
          if (room.data.status !== 'playing') break; // คนแรกกดแล้วเกมจบพอดี
          const out = room.handle(k, { t: 'act', id: n, actions: [{ type: waiting, player: side }], choiceNo: room.data.choiceNo, spent: 100, at }, T0 + n * 1000, ALL);
          // เกมเดินไปจังหวะอื่นแล้ว (เพื่อนที่เหลือไม่มีอะไรให้กด = ผ่านให้เอง) = STALE เท่านั้น: หน้าเว็บไม่ขึ้นข้อผิดพลาด และไม่นับเป็นการกดของจังหวะใหม่
          const code = out.flatMap((o) => (o.msg.t === 'err' ? [o.msg.code] : []))[0];
          expect([undefined, 'STALE']).toContain(code);
          if (code) {
            expect(k).toBe(keys[1]);
            late++;
          }
        }
        expect(pressSpot(room.data.state!)).not.toBe(at);
        pairs[waiting]++;
      }
    }
    expect(late).toBeGreaterThan(0);
    expect(pairs.passFlash).toBeGreaterThan(20);
    expect(pairs.noBlock).toBeGreaterThan(5);
  }, 120_000);
  it('จุดเชื่อมต่อของแต่ละเครื่อง (colo) ไปถึงทุกคน · ไม่รู้ = ไม่ส่ง', () => {
    const room = GameRoom.create(init(), deps(7), T0);
    const info = room.seatInfo({ has: () => true, colo: (k) => (k === 'p1' ? 'BKK' : undefined) });
    expect(info.p1).toMatchObject({ colo: 'BKK' });
    expect(info.p2).not.toHaveProperty('colo');
  });
  it('2VS2: เห็นมือเพื่อนร่วมทีม ไม่เห็นมือทั้งสองคนของคู่แข่ง · เล่นต่อได้', () => {
    const room = start({ seats: { p1: seat('a', 'sd01'), p1b: seat('c', 'sd02'), p2: seat('b', 'sd03'), p2b: seat('d', 'sd04') } });
    const s = msgs([{ to: 'p1', msg: room.snapshot('p1b', ALL) }], 'p1', 'snap')[0]!.state!;
    for (const z of allZones(s, 'p1')) for (const id of z.hand) expect(s.cards[id]!.cardNo).not.toBe(CLONE);
    for (const z of allZones(s, 'p2')) for (const id of z.hand) expect(s.cards[id]!.cardNo).toBe(CLONE);
    expect(playThrough(room, 150).n).toBeGreaterThan(50);
  }, 60_000);

  it('หลับแล้วตื่นจาก storage เล่นต่อได้ค่าเดิม', () => {
    const room = start();
    for (let i = 0; i < 20; i++) step(room, T0 + i);
    const copy = new GameRoom(JSON.parse(JSON.stringify(room.data)), deps(9));
    expect(copy.snapshot('p1', ALL)).toEqual(JSON.parse(JSON.stringify(room.snapshot('p1', ALL))));
    for (let i = 0; i < 20; i++) {
      step(room, T0 + 100 + i);
      step(copy, T0 + 100 + i);
    }
    expect(copy.data.state).toEqual(JSON.parse(JSON.stringify(room.data.state)));
  });

  it('ทำแทนอีกฝ่ายไม่ได้: ที่นั่งมาจากการเชื่อมต่อ', () => {
    const room = start();
    const other = room.data.state!.mulligan![0] === 'p1' ? 'p2' : 'p1';
    const out = room.handle(other, { t: 'act', id: 7, actions: [{ type: 'mulligan', player: other === 'p1' ? 'p2' : 'p1', redraw: false }] }, T0, ALL);
    expect(msgs(out, other, 'err')[0]).toMatchObject({ id: 7 });
    expect(room.data.seq).toBe(0);
    // ยอมแพ้ "แทนอีกฝ่าย" = ตัวเองแพ้ และไม่ใช่เพราะหมดเวลา
    room.handle('p2', { t: 'act', id: 8, actions: [{ type: 'concede', player: 'p1', timeout: true }] }, T0, ALL);
    expect(room.data.state!.winner).toBe('p1');
    expect(JSON.stringify(room.data.state!.log)).not.toContain('timeout');
  });

  it('action เพี้ยน ๆ ไม่ทำให้ห้องล้มและไม่เปลี่ยน state', () => {
    const room = start();
    step(room, T0);
    step(room, T0);
    const s = room.data.state!;
    const bad: unknown[] = [null, 5, {}, { type: 'nope' }, { type: 'summon' }, { type: 'summon', cardId: '__proto__', payment: [], placement: [] }, { type: 'moveCores', moves: 'x' }, { type: 'choose', pick: { a: 1 } }, { type: 'declareAttack', attackerId: { x: 1 } }, { type: 'activate', cardId: 'constructor', source: -1 }];
    for (const a of bad) {
      for (const p of ['p1', 'p2'] as const) {
        const out = room.handle(p, { t: 'act', id: 1, actions: [a] as never, choiceNo: room.data.choiceNo }, T0, ALL);
        expect(out.some((o) => o.msg.t === 'err')).toBe(true);
      }
    }
    expect(room.data.state).toBe(s);
    expect(msgs(room.handle('p1', { t: 'hack' } as never, T0, ALL), 'p1', 'err')).toHaveLength(1);
  });

  it('ตอบคำถามเดิมซ้ำ (กดสองครั้ง) = ไม่กลายเป็นคำตอบของคำถามถัดไป', () => {
    const room = start({}, 4);
    for (let i = 0; i < 800 && room.data.status === 'playing' && !room.data.state!.choice; i++) step(room, T0 + i);
    const c = room.data.state!.choice!;
    expect(c).toBeTruthy();
    const out = room.handle(c.player, { t: 'act', id: 3, actions: [{ type: 'choose', player: c.player, pick: 0 }], choiceNo: room.data.choiceNo - 1 }, T0, ALL);
    expect(msgs(out, c.player, 'err')[0]!.code).toBe('STALE');
  }, 30_000);

  it('เด็คผิดกติกา / รหัสเพี้ยน / การ์ดชุดที่ยังไม่เปิด = สร้างห้องไม่ได้', () => {
    for (const deck of ['c:', 'c:zzz', 'xx', 'toString', '__proto__']) expect(() => GameRoom.create(init({ seats: { p1: seat('a', deck), p2: seat('b', 'sd01') } }), deps(), T0)).toThrow();
    expect(() => GameRoom.create(init({ seats: { p1: seat('a', 'sd01'), p2: seat('a', 'sd01') } }), deps(), T0)).toThrow();
  });

  it('ไม่เลือกเริ่มก่อนใน 10 วิ = สุ่มให้ · คนที่ไม่ได้ชนะการเสี่ยงเลือกไม่ได้', () => {
    const room = GameRoom.create(init(), deps(), T0);
    const loser = room.data.coin === 'p1' ? 'p2' : 'p1';
    room.handle(loser, { t: 'first', first: loser }, T0, ALL);
    expect(room.data.status).toBe('choosing');
    expect(room.tick(T0 + CHOOSE_MS - 1, ALL)).toEqual([]);
    room.tick(room.nextDeadline()!, ALL);
    expect(room.data.status).toBe('playing');
  });

  it('หลุด: ยังไม่เคยเล่น = ไม่นับผล (แรงก์ = คนที่รอชนะ) · เล่นแล้ว = แพ้ · ยังแตะหน้าจอ = ไม่นับว่าหลุด', () => {
    const casual = start({ kind: 'casual' });
    casual.tick(T0 + AFK_MS, ALL);
    expect(casual.data.status).toBe('void');

    const ranked = start({ kind: 'ranked' });
    ranked.data.activeAt = { p1: T0, p2: T0 };
    const idle = ranked.data.state!.mulligan![0]!;
    ranked.tick(T0 + AFK_MS, ALL);
    expect(ranked.data.state!.winner).toBe(idle === 'p1' ? 'p2' : 'p1');

    // ไม่เคยต่อเข้าห้องแรงก์เลย = ไม่นับผล
    const absent = start({ kind: 'ranked' });
    absent.tick(T0 + AFK_MS, ALL);
    expect(absent.data.status).toBe('void');

    const live = start({ kind: 'casual' });
    live.handle(live.data.state!.mulligan![0]!, { t: 'active' }, T0 + 50_000, ALL);
    expect(live.tick(T0 + AFK_MS, ALL)).toEqual([]);
    for (let i = 0; i < 6; i++) step(live, T0 + 50_000);
    live.tick(live.nextDeadline()!, ALL);
    expect(live.data.status).toBe('over');
  });

  it('นาฬิกา: โกงเวลาได้ไม่เกินเวลาแอนิเมชัน · หมดเวลาแล้วเงียบ = เซิร์ฟเวอร์ตัดสินแพ้', () => {
    const room = start({ clock: { bank: 100, inc: 30, turnCap: 300 } });
    const who = room.data.state!.mulligan![0]!;
    room.handle(who, { t: 'act', id: 1, actions: [{ type: 'mulligan', player: who, redraw: false }], spent: 0 }, T0 + 80_000, ALL);
    expect(room.data.tally.used[who]).toBe(80_000 - ANIM_MAX_MS);
    const next = room.data.state!.mulligan![0]!;
    for (let t = 80_000; t < 200_000; t += 5000) {
      room.handle(next, { t: 'active' }, T0 + t, ALL);
      room.tick(T0 + t, ALL);
    }
    expect(room.data.state!.winner).toBe(who);
  });

  it('เล่นอีกรอบเมื่อทั้งสองฝ่ายกด · Casual ไม่มี', () => {
    const room = start();
    room.handle('p1', { t: 'act', id: 1, actions: [{ type: 'concede', player: 'p1' }] }, T0, ALL);
    room.handle('p1', { t: 'rematch' }, T0, ALL);
    expect(room.data.round).toBe(1);
    const out = room.handle('p2', { t: 'rematch' }, T0, ALL);
    expect(room.data).toMatchObject({ round: 2, status: 'choosing', first: null });
    expect(msgs(out, 'watch', 'snap')).toHaveLength(1);
  });

  it('snapshot ไม่มีรายการเด็คของคนอื่น / seed', () => {
    const room = start();
    const m = room.snapshot('p1', ALL) as Extract<ServerMsg, { t: 'snap' }>;
    const text = JSON.stringify(m);
    expect(text).not.toContain('"deck":"');
    expect(m.decks.p2).toBeUndefined();
    expect(text).not.toContain(String(room.data.start.seed));
  });
});

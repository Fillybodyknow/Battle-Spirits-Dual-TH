/**
 * สถิติไว้วิเคราะห์เกม (เริ่มตอน Open Beta 2027-01) · หน้าแอดมินเท่านั้น (x-admin-key = ANNOUNCE_ADMIN_KEY)
 *   GET /api/stats?from=<วัน>&to=<วัน>   ตัวเลขรวม (ไม่มีชื่อ/รหัสผู้เล่น)
 *   GET /api/stats?decks=1&from=&to=      เด็คของเกม Casual + Ranked ทีละเกม = ไฟล์ให้ `npm run meta` อ่าน
 * Coin / ซอง / การ์ดที่สร้าง อ่านจาก wallet_log (เก็บ KEEP_LOG รายการล่าสุดต่อคน)
 */
import { adminOk } from '../../../server/announce';
import type { SiteStats } from '../../web/src/announce/stats';
import { dayOf, SHIFT } from '../../web/src/packs/missions';
import { MIN_TURN } from '../../web/src/packs/economy';
import { packDeck } from '../../web/src/ranked/deckStats';
import { seasonKey } from '../../web/src/ranked/rank';
import { fail, json, type D1, type Env } from './http';

const DAY = 86_400_000;
const MAX_DAYS = 120;
const MAX_DECKS = 20_000;
const dayStart = (day: number): number => day * DAY - SHIFT;

export const markActive = (db: D1, uid: string, now: number) => db.prepare('INSERT INTO active_days (day, user_id) SELECT ?, id FROM users WHERE id = ? ON CONFLICT DO NOTHING').bind(dayOf(now), uid);

export interface GameLog {
  game: string;
  kind: string;
  players: string[];
  win: string | null;
  first: string | null;
  turn: number;
  secs: number | null;
  reason: string;
  engine: number;
  /** รหัสการ์ดของสองฝั่ง (ไม่ใส่ = ไม่เก็บ) */
  decks?: [string[], string[]];
}
export async function saveGame(db: D1, g: GameLog, now: number): Promise<void> {
  const deck = (i: 0 | 1) => (g.decks ? packDeck(g.decks[i].map((cardNo) => ({ cardNo, count: 1 }))) : null);
  await db.batch([
    db
      .prepare('INSERT INTO games (game, kind, players, win, first, turn, secs, reason, engine, deck_a, deck_b, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING')
      .bind(g.game, g.kind, JSON.stringify(g.players), g.win, g.first, g.turn, g.secs, g.reason, g.engine, deck(0), deck(1), now),
    ...g.players.map((uid) => markActive(db, uid, now)),
  ]);
}

export async function handleStats(env: Env, req: Request, now: number): Promise<Response> {
  if (!env.ANNOUNCE_ADMIN_KEY) return fail(503, 'ยังไม่ได้ตั้งรหัสแอดมิน (ANNOUNCE_ADMIN_KEY)');
  if (!adminOk({ ANNOUNCE_ADMIN_KEY: env.ANNOUNCE_ADMIN_KEY }, req.headers.get('x-admin-key') ?? '')) return fail(401, 'รหัสแอดมินไม่ถูกต้อง');
  const q = new URL(req.url).searchParams;
  const today = dayOf(now);
  const to = Math.min(today, Number(q.get('to') ?? today));
  const from = Number(q.get('from') ?? to - 14);
  if (!Number.isInteger(from) || !Number.isInteger(to) || from > to || to - from >= MAX_DAYS) return fail(400, 'ช่วงวันไม่ถูกต้อง');
  const range = [dayStart(from), dayStart(to + 1)] as const;
  return json(q.has('decks') ? await decks(env.DB, range) : await summary(env.DB, from, to, range, today));
}

async function summary(db: D1, from: number, to: number, range: readonly [number, number], today: number): Promise<SiteStats> {
  const rows = async <T>(sql: string, ...v: number[]) => (await db.prepare(sql).bind(...v).all<T>()).results;
  const day = (col: string) => `CAST((${col} + ${SHIFT}) / ${DAY} AS INTEGER)`;
  const src = `substr(ref, 1, instr(ref, ':') - 1)`;
  type N = { day: number; n: number };
  const [signups, active, games, bots, back, modes, reasons, coins, packs, crafted, users] = await Promise.all([
    rows<N>(`SELECT ${day('created_at')} AS day, count(*) AS n FROM users WHERE created_at >= ? AND created_at < ? GROUP BY 1`, ...range),
    rows<N>('SELECT day, count(*) AS n FROM active_days WHERE day BETWEEN ? AND ? GROUP BY day', from, to),
    rows<N & { kind: string }>(`SELECT ${day('at')} AS day, kind, count(*) AS n FROM games WHERE at >= ? AND at < ? GROUP BY 1, 2`, ...range),
    rows<N>(`SELECT ${day('at')} AS day, count(*) AS n FROM wallet_log WHERE at >= ? AND at < ? AND ref LIKE 'bot:%' GROUP BY 1`, ...range),
    Promise.all(
      [1, 3, 7].map(async (after) => {
        const r = (await rows<{ n: number | null; of: number }>(
          `SELECT count(*) AS "of", sum(EXISTS (SELECT 1 FROM active_days a WHERE a.user_id = u.id AND a.day = ${day('u.created_at')} + ${after})) AS n FROM users u WHERE u.created_at >= ? AND u.created_at < ?`,
          range[0],
          // วันที่ต้องกลับมายังไม่จบ = ยังไม่นับ
          Math.min(range[1], dayStart(today - after)),
        ))[0]!;
        return { after, n: r.n ?? 0, of: r.of };
      }),
    ),
    rows<SiteStats['modes'][number]>(
      `SELECT kind, count(*) AS games, sum(win IS NOT NULL AND turn < ${MIN_TURN}) AS quit, sum(win IS NULL) AS none, avg(CASE WHEN win IS NOT NULL AND turn >= ${MIN_TURN} THEN turn END) AS turns, avg(CASE WHEN win IS NOT NULL AND turn >= ${MIN_TURN} THEN secs END) AS secs, sum(win IS NOT NULL AND turn >= ${MIN_TURN} AND win = first) AS first, sum(win IS NOT NULL AND turn >= ${MIN_TURN}) AS decided FROM games WHERE at >= ? AND at < ? GROUP BY kind ORDER BY 2 DESC`,
      ...range,
    ),
    rows<SiteStats['reasons'][number]>('SELECT kind, reason, count(*) AS n FROM games WHERE at >= ? AND at < ? GROUP BY kind, reason ORDER BY 3 DESC', ...range),
    rows<SiteStats['coins'][number]>(`SELECT ${src} AS src, sum(max(coins, 0)) AS got, sum(max(-coins, 0)) AS spent, count(*) AS n, count(DISTINCT user_id) AS users FROM wallet_log WHERE at >= ? AND at < ? AND coins <> 0 GROUP BY 1 ORDER BY 2 DESC, 3 DESC`, ...range),
    rows<SiteStats['packs'][number]>(
      `SELECT json_extract(result, '$.set') AS "set", sum(json_array_length(result, '$.packs')) AS packs, count(DISTINCT user_id) AS users FROM wallet_log WHERE at >= ? AND at < ? AND ref LIKE 'open:%' GROUP BY 1 ORDER BY 2 DESC`,
      ...range,
    ),
    rows<SiteStats['crafted'][number]>(
      `SELECT json_extract(c.value, '$.cardNo') AS cardNo, sum(json_extract(c.value, '$.n')) AS n FROM wallet_log w, json_each(w.result, '$.made') c WHERE w.at >= ? AND w.at < ? AND w.ref LIKE 'craft:%' GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 30`,
      ...range,
    ),
    db.prepare('SELECT count(*) AS n FROM users').bind().first<{ n: number }>(),
  ]);
  const of = (list: N[], d: number) => list.find((x) => x.day === d)?.n ?? 0;
  const days = Array.from({ length: to - from + 1 }, (_, i) => from + i).map((d) => {
    const g = (kind: string) => of(games.filter((x) => x.kind === kind), d);
    return { day: d, signups: of(signups, d), active: of(active, d), casual: g('casual'), ranked: g('ranked'), duel: g('duel'), bot: of(bots, d) };
  });
  return { from, to, users: users!.n, days, back, modes, reasons, coins, packs, crafted };
}

/** ห้อง Room Match ไม่รวม: เด็คทดลองและไม่จำกัดการ์ด */
async function decks(db: D1, range: readonly [number, number]): Promise<Record<string, Record<string, object>>> {
  interface Row {
    game: string;
    season: number | null;
    win: string;
    first: string;
    turn: number;
    reason: string;
    major: number;
    engine: number;
    a: string;
    b: string;
    at: number;
  }
  const { results } = await db
    .prepare(
      `SELECT game, NULL AS season, win, first, turn, reason, 0 AS major, engine, deck_a AS a, deck_b AS b, at FROM games WHERE at >= ?1 AND at < ?2 AND kind = 'casual' AND win IS NOT NULL AND deck_a IS NOT NULL
       UNION ALL SELECT game, season, win, first, turn, reason, major, engine, deck_a, deck_b, at FROM ranked_games WHERE at >= ?1 AND at < ?2 ORDER BY at DESC LIMIT ${MAX_DECKS}`,
    )
    .bind(...range)
    .all<Row>();
  const out: Record<string, Record<string, object>> = {};
  for (const { game, season, ...r } of results) (out[season === null ? 'casual' : seasonKey(season)] ??= {})[game] = r;
  return out;
}

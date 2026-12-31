/**
 * แรงก์: คิด RP ที่เซิร์ฟเวอร์ (สูตรเดียวกับหน้าเว็บ ranked/rank.ts)
 *   GET /ranked/me?season=N     บันทึกของเรา (ซีซันนี้ยังไม่ได้เล่น = แต้มตั้งต้นที่ต่อจากซีซันก่อน)
 *   GET /ranked/top?season=N    100 อันดับแรก
 */
import { packDeck } from '../../web/src/ranked/deckStats';
import { applyResult, carryOver, emptyRecord, majorOf, seasonOf, type RankRecord } from '../../web/src/ranked/rank';
import { fail, json, type D1 } from './http';
import type { RankChange } from './protocol';

export interface RankedGame {
  game: string;
  season: number;
  p1: string;
  p2: string;
  /** รหัสการ์ดของเด็คแต่ละฝั่ง (เรียงอย่างไรก็ได้) */
  decks: { p1: string[]; p2: string[] };
  win: 'p1' | 'p2';
  first: 'p1' | 'p2';
  turn: number;
  reason: string;
  engine: number;
}
type Changes = Record<'p1' | 'p2', RankChange>;

const COLS = 'pts, w, l, streak, best';
const readRank = (db: D1, season: number, uid: string) => db.prepare(`SELECT ${COLS} FROM ranks WHERE season = ? AND user_id = ?`).bind(season, uid).first<RankRecord>();

export async function rankRecord(db: D1, season: number, uid: string): Promise<RankRecord> {
  const now = await readRank(db, season, uid);
  if (now) return now;
  const prev = season > 1 ? await readRank(db, season - 1, uid) : null;
  return emptyRecord(prev ? carryOver(prev.pts) : 0);
}

const countCards = (list: string[]): string => packDeck(list.map((cardNo) => ({ cardNo, count: 1 })));

/** บันทึกผลเกมแรงก์ + RP ของทั้งสองคนในครั้งเดียว · เรียกซ้ำได้ (เกมที่นับแล้ว = คืนผลเดิม) */
export async function saveRanked(db: D1, g: RankedGame, now: number): Promise<Changes> {
  const saved = async () => {
    const row = await db.prepare('SELECT ranks FROM ranked_games WHERE game = ?').bind(g.game).first<{ ranks: string }>();
    return row ? (JSON.parse(row.ranks) as Changes) : null;
  };
  const old = await saved();
  if (old) return old;
  const [a, b] = await Promise.all([rankRecord(db, g.season, g.p1), rankRecord(db, g.season, g.p2)]);
  const out: Changes = { p1: { before: a, after: applyResult(a, g.win === 'p1') }, p2: { before: b, after: applyResult(b, g.win === 'p2') } };
  const put = (uid: string, r: RankRecord) =>
    db
      .prepare(`INSERT INTO ranks (season, user_id, ${COLS}, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (season, user_id) DO UPDATE SET pts = excluded.pts, w = excluded.w, l = excluded.l, streak = excluded.streak, best = excluded.best, updated = excluded.updated`)
      .bind(g.season, uid, r.pts, r.w, r.l, r.streak, r.best, now);
  try {
    await db.batch([
      db
        .prepare('INSERT INTO ranked_games (game, season, p1, p2, win, first, turn, reason, major, engine, deck_a, deck_b, ranks, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(g.game, g.season, g.p1, g.p2, g.win, g.first, g.turn, g.reason, majorOf(out[g.win].before.pts), g.engine, countCards(g.decks.p1), countCards(g.decks.p2), JSON.stringify(out), now),
      put(g.p1, out.p1.after),
      put(g.p2, out.p2.after),
    ]);
  } catch (e) {
    // นับไปแล้วในครั้งก่อนที่ตอบไม่ทัน
    const again = await saved();
    if (again) return again;
    throw e;
  }
  return out;
}

export async function handleRanked(db: D1, url: URL, uid: string, now: number): Promise<Response> {
  const cur = seasonOf(now);
  const q = url.searchParams.get('season');
  const season = q === null ? cur : Number(q);
  if (!Number.isInteger(season) || season < 1 || season > cur) return fail(400, 'BAD_DATA');
  if (url.pathname === '/ranked/me') return json({ season, uid, me: season === cur ? await rankRecord(db, season, uid) : await readRank(db, season, uid) });
  if (url.pathname === '/ranked/top') {
    const { results } = await db
      .prepare('SELECT r.user_id AS uid, u.name, u.avatar, r.pts, r.w, r.l FROM ranks r JOIN users u ON u.id = r.user_id WHERE r.season = ? ORDER BY r.pts DESC, r.updated LIMIT 100')
      .bind(season)
      .all<{ uid: string; name: string | null; avatar: string | null; pts: number; w: number; l: number }>();
    return json({ rows: results.map(({ name, avatar, ...r }) => ({ ...r, name: name || 'นักดวล', ...(avatar ? { avatar } : {}) })) });
  }
  return fail(404, 'NOT_FOUND');
}

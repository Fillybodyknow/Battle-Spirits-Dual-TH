import type { D1, D1Statement } from '../src/http';
import accounts from '../migrations/0001_accounts.sql?raw';
import rooms from '../migrations/0002_rooms.sql?raw';
import match from '../migrations/0003_match.sql?raw';
import site from '../migrations/0004_site.sql?raw';
import packs from '../migrations/0005_packs.sql?raw';
import missions from '../migrations/0006_missions.sql?raw';
import mail from '../migrations/0007_mail.sql?raw';
import stats from '../migrations/0008_stats.sql?raw';

interface Sqlite {
  exec(sql: string): void;
  prepare(sql: string): { get(...v: unknown[]): unknown; all(...v: unknown[]): unknown[]; run(...v: unknown[]): { changes: number } };
}
declare const process: { getBuiltinModule(n: 'node:sqlite'): { DatabaseSync: new (path: string) => Sqlite } };

/** D1 จำลองบน SQLite จริงของ node (SQL และข้อจำกัดของตารางทำงานเหมือนจริง) */
export function fakeD1(): D1 & { raw: Sqlite } {
  const raw = new (process.getBuiltinModule('node:sqlite').DatabaseSync)(':memory:');
  for (const sql of [accounts, rooms, match, site, packs, missions, mail, stats]) raw.exec(sql);
  const stmt = (sql: string, args: unknown[] = []): D1Statement => ({
    bind: (...v) => stmt(sql, v),
    first: async <T>() => (raw.prepare(sql).get(...args) as T | undefined) ?? null,
    all: async <T>() => ({ results: raw.prepare(sql).all(...args) as T[] }),
    run: async () => ({ meta: { changes: Number(raw.prepare(sql).run(...args).changes) } }),
  });
  return {
    raw,
    prepare: (sql) => stmt(sql),
    async batch(list) {
      raw.exec('BEGIN');
      try {
        for (const s of list) await s.run();
        raw.exec('COMMIT');
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      }
    },
  };
}

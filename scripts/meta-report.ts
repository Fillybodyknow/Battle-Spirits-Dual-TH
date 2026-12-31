/**
 * สรุปสถิติเด็คของเกมแรงก์ ไว้ตัดสิน Banlist (ข้อมูล = apps/web/src/ranked/deckStats.ts)
 *
 *   npm run meta -- --fetch               ดึงเกมจากฐานข้อมูลเว็บจริง (Cloudflare D1) ลง .meta/ แล้วทำรายงาน .meta/report.html
 *      --fetch test = เว็บทดสอบ · --fetch local = เซิร์ฟเวอร์ในเครื่อง · ครั้งแรกต้อง `npx wrangler@4 login` (เปิดเบราว์เซอร์ให้กดอนุญาต)
 *   npm run meta                          ทำรายงานใหม่จากไฟล์ .json ที่มีใน .meta/ (รวมไฟล์ Export deckStats ของ Firebase เดิม)
 *      npm run meta -- --season S002      เฉพาะซีซัน
 *      npm run meta -- --since 2027-01-01 เฉพาะเกมตั้งแต่วันที่ (เวลาไทย · เช่น หลังประกาศ Banlist)
 *      npm run meta -- --major 3          เฉพาะผู้ชนะตั้งแต่ขั้นใหญ่ที่ N (0 Bronze … 3 Platinum … 7 Extra Supreme)
 *
 * อัตราชนะไม่นับเกมที่ทั้งสองฝ่ายใส่การ์ดใบเดียวกัน (ชนะ 1 แพ้ 1 เสมอ = ดึงตัวเลขเข้าหา 50%)
 */
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { unpackDeck, type DeckStat } from '../apps/web/src/ranked/deckStats.ts';
import { BANLIST, deckName } from '../packages/cards/src/banlist.ts';

/** เกณฑ์เข้ารายการพิจารณา (ปรับได้ตามจำนวนผู้เล่น) */
export const LIMITS = { games: 200, win: 55, use: 15, popular: 30 };
/** เกมที่จบก่อนเทิร์นนี้ = หลุด/ยอมแพ้ก่อนได้เล่น ไม่นับ */
const MIN_TURN = 3;

export type Stat = DeckStat & { at?: number; season?: string; id?: string };

export interface CardRow {
  name: string;
  /** % ของเด็คทั้งหมดที่ใส่การ์ดนี้ */
  use: number;
  /** ใส่เฉลี่ยกี่ใบ */
  copies: number;
  /** เกมที่มีฝ่ายเดียวใส่ */
  games: number;
  win: number | null;
  /** ช่วงที่อัตราชนะจริงน่าจะอยู่ (95%) */
  low: number;
  high: number;
  /** การ์ดที่อยู่ด้วยกันบ่อยที่สุด (% ของเด็คที่ใส่การ์ดนี้) */
  withCard: string;
  withPct: number;
  limit: number | null;
  advice: string;
}

const wilson = (w: number, n: number): [number, number] => {
  if (n === 0) return [0, 100];
  const z = 1.96;
  const p = w / n;
  const d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [100 * (c - h), 100 * (c + h)];
};

function adviceOf(r: Omit<CardRow, 'advice'>): string {
  if (r.limit === 0) return 'แบนอยู่';
  if (r.games < LIMITS.games) return 'เกมยังน้อย รอดูต่อ';
  if ((r.win ?? 0) >= LIMITS.win && r.low > 50) {
    if (r.use < LIMITS.use) return 'เฝ้าดู (ชนะสูง แต่คนใช้น้อย)';
    return r.limit === 1 ? 'จำกัด 1 แล้วยังชนะสูง: ดูว่าใบนี้หรือใบที่มาด้วยกันเป็นต้นเหตุ' : 'พิจารณาจำกัด 1';
  }
  if (r.limit === 1 && r.high < 50) return 'จำกัด 1 อยู่ แต่ชนะต่ำ: พิจารณาปลด';
  if (r.use >= LIMITS.popular) return 'แค่ยอดนิยม ปล่อยไว้';
  return '';
}

/** นับสถิติรายการ์ด (nameOf: รหัส → ชื่อ · ต่างอาร์ต / REVIVAL รวมกันแบบเดียวกับลิมิตในเด็ค) */
export function summarize(stats: Stat[], nameOf: (cardNo: string) => string | undefined) {
  const cards = new Map<string, { decks: number; copies: number; games: number; wins: number; with: Map<string, number> }>();
  let games = 0;
  let firstWins = 0;
  let turns = 0;
  for (const g of stats) {
    if (g.turn < MIN_TURN) continue;
    const decks = [g.a, g.b].map((s) => {
      const m = new Map<string, number>();
      for (const e of unpackDeck(s)) {
        const n = nameOf(e.cardNo);
        if (n) m.set(deckName(n), (m.get(deckName(n)) ?? 0) + e.count);
      }
      return m;
    });
    if (decks.some((d) => d.size === 0)) continue;
    games++;
    turns += g.turn;
    if (g.win === g.first) firstWins++;
    decks.forEach((d, i) => {
      const won = (g.win === 'p1') === (i === 0);
      for (const [n, c] of d) {
        let x = cards.get(n);
        if (!x) cards.set(n, (x = { decks: 0, copies: 0, games: 0, wins: 0, with: new Map() }));
        x.decks++;
        x.copies += c;
        if (!decks[1 - i]!.has(n)) {
          x.games++;
          if (won) x.wins++;
        }
        for (const o of d.keys()) if (o !== n) x.with.set(o, (x.with.get(o) ?? 0) + 1);
      }
    });
  }
  const rows: CardRow[] = [...cards].map(([name, x]) => {
    const [low, high] = wilson(x.wins, x.games);
    let withCard = '';
    let most = 0;
    for (const [o, c] of x.with) if (c > most) (most = c), (withCard = o);
    const r = { name, use: (100 * x.decks) / (2 * games), copies: x.copies / x.decks, games: x.games, win: x.games ? (100 * x.wins) / x.games : null, low, high, withCard, withPct: (100 * most) / x.decks, limit: BANLIST.cards[name] ?? null };
    return { ...r, advice: adviceOf(r) };
  });
  const rank = (r: CardRow) => (/^พิจารณาจำกัด/.test(r.advice) ? 0 : /^จำกัด 1/.test(r.advice) ? 1 : /^เฝ้าดู/.test(r.advice) ? 2 : /^แค่/.test(r.advice) ? 3 : r.advice ? 5 : 4);
  rows.sort((a, b) => rank(a) - rank(b) || b.use - a.use || (a.name < b.name ? -1 : 1));
  return { games, firstWin: games ? (100 * firstWins) / games : 0, turns: games ? turns / games : 0, rows };
}

/** ไฟล์ Export จากระดับไหนก็ได้: ทั้งฐานข้อมูล / deckStats / ซีซันเดียว · ซีซันอ่านจากคีย์ S001 หรือชื่อไฟล์ */
export function readExport(json: unknown, file = ''): Stat[] {
  const out: Stat[] = [];
  const isStat = (v: unknown): v is DeckStat => !!v && typeof v === 'object' && typeof (v as DeckStat).a === 'string' && typeof (v as DeckStat).b === 'string' && ((v as DeckStat).win === 'p1' || (v as DeckStat).win === 'p2');
  const walk = (v: unknown, season: string | undefined, depth: number) => {
    if (!v || typeof v !== 'object' || depth > 4) return;
    for (const [k, x] of Object.entries(v)) {
      if (isStat(x)) out.push({ ...x, id: k, season });
      else walk(x, /^S\d{3}$/.test(k) ? k : season, depth + 1);
    }
  };
  walk(json, /S\d{3}/.exec(file)?.[0], 0);
  return out;
}

/** แถวจากตาราง ranked_games (เซิร์ฟเวอร์ใหม่) → รูปแบบเดียวกับไฟล์ Export */
export type GameRow = Omit<DeckStat, 'a' | 'b'> & { game: string; season: number; deck_a: string; deck_b: string; at: number };
export function fromRows(rows: GameRow[]): Record<string, Record<string, Stat>> {
  const out: Record<string, Record<string, Stat>> = {};
  for (const { game, season, deck_a, deck_b, ...r } of rows) (out[`S${String(season).padStart(3, '0')}`] ??= {})[game] = { ...r, a: deck_a, b: deck_b };
  return out;
}

const PAGE = 2000;
/** อ่านทุกเกมจาก D1 (ไม่ดึงรหัสผู้เล่น) · อ่านอย่างเดียว */
function fetchGames(site: string): GameRow[] {
  const root = fileURLToPath(new URL('../', import.meta.url));
  // เว็บจริง/เว็บทดสอบ: สั่งจากโฟลเดอร์ที่ไม่มี wrangler.toml = หาฐานข้อมูลตามชื่อ (รหัสในไฟล์เป็นค่าว่างไว้)
  const [cwd, db] = site === 'local' ? [join(root, 'apps/server'), 'DB --local --env local'] : [join(root, '.meta'), `battle-eternal-duel${site === 'test' ? '-test' : ''} --remote`];
  const rows: GameRow[] = [];
  for (;;) {
    const sql = `SELECT game, season, win, first, turn, reason, major, engine, deck_a, deck_b, at FROM ranked_games ORDER BY at, game LIMIT ${PAGE} OFFSET ${rows.length}`;
    const text = execSync(`npx --yes wrangler@4 d1 execute ${db} --json --command "${sql}"`, { cwd, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'inherit'] });
    const page = (JSON.parse(text) as { results: GameRow[] }[])[0]!.results;
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function renderHtml(r: ReturnType<typeof summarize>, title: string): string {
  const tone = (a: string) => (/^พิจารณาจำกัด|ยังชนะสูง/.test(a) ? 'hot' : /^เฝ้าดู|ปลด/.test(a) ? 'watch' : /น้อย/.test(a) ? 'dim' : '');
  const body = r.rows
    .map(
      (c) =>
        `<tr class="${tone(c.advice)}"><td>${esc(c.name)}${c.limit === null ? '' : ` <b>[${c.limit === 0 ? 'แบน' : `จำกัด ${c.limit}`}]</b>`}</td><td data-v="${c.use}">${c.use.toFixed(1)}%</td><td data-v="${c.copies}">${c.copies.toFixed(1)}</td><td data-v="${c.win ?? -1}">${c.win === null ? '–' : `${c.win.toFixed(1)}%<small> (${c.low.toFixed(0)}–${c.high.toFixed(0)})</small>`}</td><td data-v="${c.games}">${c.games}</td><td>${esc(c.withCard)}<small> ${c.withPct.toFixed(0)}%</small></td><td>${esc(c.advice)}</td></tr>`,
    )
    .join('\n');
  return `<!doctype html><html lang="th"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>สถิติการ์ดแรงก์</title>
<style>body{font:15px/1.5 "Noto Sans Thai","Leelawadee UI",sans-serif;margin:24px;background:#fff;color:#1b2430}h1{font-size:22px;margin:0}p{margin:6px 0 14px;max-width:75ch}input{font:inherit;padding:6px 10px;width:280px;margin-bottom:10px}table{border-collapse:collapse;width:100%}th,td{padding:6px 10px;border-bottom:1px solid #d9dee5;text-align:left;vertical-align:top}th{position:sticky;top:0;background:#1b2430;color:#fff;cursor:pointer;white-space:nowrap}td:nth-child(n+2):nth-child(-n+5){white-space:nowrap;font-variant-numeric:tabular-nums}small{color:#5b6675}.hot{background:#ffe3dc}.watch{background:#fff4cf}.dim{color:#5b6675}</style>
<h1>สถิติการ์ดแรงก์</h1><p>${esc(title)} · ${r.games} เกม · เริ่มก่อนชนะ ${r.firstWin.toFixed(1)}% · จบเฉลี่ยเทิร์น ${r.turns.toFixed(1)}</p>
<p>อัตราชนะนับเฉพาะเกมที่มีฝ่ายเดียวใส่การ์ดนั้น วงเล็บ = ช่วงที่ค่าจริงน่าจะอยู่ (95%) · เกณฑ์พิจารณา: ${LIMITS.games} เกมขึ้นไป ชนะ ${LIMITS.win}% ขึ้นไป และอยู่ใน ${LIMITS.use}% ของเด็คขึ้นไป · การ์ดธรรมดาในเด็คเก่งก็ชนะสูงตามไปด้วย ดูช่อง "มักมากับ" ก่อนตัดสิน</p>
<input id="q" placeholder="ค้นหาชื่อการ์ด"><table><thead><tr><th>การ์ด<th>อยู่ในเด็ค<th>ใส่เฉลี่ย (ใบ)<th>ชนะ<th>จำนวนเกม<th>มักมากับ<th>คำแนะนำ</tr></thead><tbody>
${body}
</tbody></table><script>const b=document.querySelector('tbody'),R=[...b.rows];document.querySelectorAll('th').forEach((h,i)=>{let d=-1;h.onclick=()=>{const v=r=>r.cells[i].dataset.v;R.sort((x,y)=>v(x)!==undefined?d*(v(x)-v(y)):-d*x.cells[i].textContent.localeCompare(y.cells[i].textContent,'th'));d=-d;b.append(...R)}});q.oninput=()=>R.forEach(r=>r.hidden=!r.cells[0].textContent.includes(q.value.trim()))</script></html>
`;
}

export function loadCardNames(): Map<string, string> {
  const dir = fileURLToPath(new URL('../packages/cards/data/', import.meta.url));
  const names = new Map<string, string>();
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.json') || f.endsWith('-deck.json')) continue;
    for (const c of JSON.parse(readFileSync(join(dir, f), 'utf8')) as { cardNo: string; name: string }[]) names.set(c.cardNo, c.name);
  }
  return names;
}

function main() {
  const arg = (k: string) => {
    const i = process.argv.indexOf(`--${k}`);
    return i > 0 ? process.argv[i + 1] : undefined;
  };
  const dir = fileURLToPath(new URL('../.meta/', import.meta.url));
  if (process.argv.includes('--fetch')) {
    const site = arg('fetch') ?? 'live';
    if (!['live', 'test', 'local'].includes(site) && !site.startsWith('--')) throw new Error('--fetch ใช้ได้กับ live / test / local');
    const name = site.startsWith('--') ? 'live' : site;
    mkdirSync(dir, { recursive: true });
    const rows = fetchGames(name);
    // ข้อมูลเว็บทดสอบ/ในเครื่องต้องไม่ปนกับรายงานของเว็บจริง
    if (name === 'live') writeFileSync(join(dir, 'd1.json'), JSON.stringify(fromRows(rows)));
    else return report(dir, readExport(fromRows(rows)), arg, `ข้อมูล ${name}`);
  }
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')) : [];
  if (!files.length) {
    console.log('ยังไม่มีข้อมูล: ใช้ npm run meta -- --fetch เพื่อดึงจากฐานข้อมูลของเว็บ');
    process.exitCode = 1;
    return;
  }
  // ไฟล์ Export ซ้อนช่วงกัน = เกมเดียวกันนับครั้งเดียว
  const all = new Map<string, Stat>();
  for (const f of files) for (const s of readExport(JSON.parse(readFileSync(join(dir, f), 'utf8')), f)) all.set(s.id!, s);
  report(dir, [...all.values()], arg);
}

function report(dir: string, all: Stat[], arg: (k: string) => string | undefined, note = '') {
  const season = arg('season');
  const since = arg('since');
  const from = since ? Date.parse(`${since}T00:00:00+07:00`) : 0;
  if (Number.isNaN(from)) throw new Error('--since ต้องเป็นวันที่แบบ 2027-01-01');
  const major = Number(arg('major') ?? 0);
  const stats = all.filter((s) => (!season || s.season === season) && (s.at ?? 0) >= from && s.major >= major);
  const names = loadCardNames();
  const r = summarize(stats, (no) => names.get(no));
  const title = [note, season ?? 'ทุกซีซัน', since ? `ตั้งแต่ ${since}` : '', major ? `ขั้นใหญ่ ${major} ขึ้นไป` : ''].filter(Boolean).join(' · ');
  const out = join(dir, 'report.html');
  writeFileSync(out, renderHtml(r, title));
  console.log(`${title} · ${r.games} เกม (อ่านได้ ${all.length})`);
  for (const c of r.rows.filter((x) => /^พิจารณา|^จำกัด 1|^เฝ้าดู/.test(x.advice)).slice(0, 20)) console.log(`- ${c.name}: ในเด็ค ${c.use.toFixed(1)}% · ชนะ ${c.win!.toFixed(1)}% · ${c.games} เกม → ${c.advice}`);
  console.log(`ตารางเต็ม: ${out}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();

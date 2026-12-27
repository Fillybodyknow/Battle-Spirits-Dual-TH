/**
 * สร้างกฎ Realtime Database ของระบบแรงก์ (แผน docs/plans/ranked/ · กันโกงแบบ A) จากสูตรใน apps/web/src/ranked/rank.ts
 * แล้วเขียนลง database.rules.json (คีย์ "ranked" + match/rqueue · match/rfound)
 *
 *   npm run ranked-rules
 *
 * แก้สูตร RP ใน rank.ts แล้วต้องรันใหม่ + ให้เจ้าของโปรเจกต์วางกฎใน Firebase Console (ranked-rules.test.ts จับถ้าลืม)
 *
 * โครงข้อมูล ranked/<ซีซัน S001>/
 *   players/<uid> = { pts, w, l, streak, best, name, avatar?, last?, carry? }  (อ่านได้ทุกคน · indexOn pts = กระดานอันดับ)
 *   matches/<id>  = { p1, p2, at, accept/<uid>, reports/<uid> = { winner, at }, applied/<uid> }
 * deckStats/<ซีซัน>/<id> = สถิติเด็ค (เขียนอย่างเดียว · สรุปด้วย npm run meta)
 * นับผล: รายงานของสองฝ่ายตรงกัน หรือรายงานฝ่ายเดียวเกิน SILENT_MS (ทั้งคู่กดรับเกมแล้ว) · ขัดกัน = ไม่นับ
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DECK_STAT_MAX } from '../apps/web/src/ranked/deckStats.ts';
import { carryOver, LOSS_BY_MAJOR, MAJOR_START, RANKS, RP_STEP, STREAK_BONUS, STREAK_FROM, WIN_BY_MAJOR } from '../apps/web/src/ranked/rank.ts';

/** อีกฝ่ายไม่รายงานผลเกินเท่านี้ = นับตามรายงานที่มี (ต้องตรงกับ SILENT_MS ใน apps/web/src/ranked/ranked.ts) */
export const SILENT_MS = 180_000;

const and = (...x: string[]) => x.map((s) => `(${s})`).join(' && ');
const or = (...x: string[]) => x.map((s) => `(${s})`).join(' || ');

export function buildRankedRules() {
  // ---- players/$uid
  const n = (k: string) => `newData.child('${k}').val()`;
  const d = (k: string) => `data.child('${k}').val()`;
  const lastId = n('last');
  // ผลของ match อ่านจากข้อมูลหลังเขียน (เขียน result พร้อมกับนับ RP ในครั้งเดียวได้) · result ตรวจกับรายงานที่กฎของ matches/$id/result
  const M = `newData.parent().parent().child('matches').child(${lastId})`;
  const A = `${M}.child('p1').val()`;
  const B = `${M}.child('p2').val()`;
  const result = `${M}.child('result').val()`;
  const win = `${result} === $uid`;
  const lose = and(`${M}.child('result').exists()`, `${result} !== $uid`);

  const winMath = and(
    `${n('w')} === ${d('w')} + 1`,
    `${n('l')} === ${d('l')}`,
    `${n('streak')} === ${d('streak')} + 1`,
    // RP ที่ได้ = ตามขั้นใหญ่ตอนก่อนเกม (WIN_BY_MAJOR) + โบนัสชนะติด
    or(
      ...MAJOR_START.map((s, m) => {
        const next = MAJOR_START[m + 1];
        const w = WIN_BY_MAJOR[m]!;
        return and(
          `${d('pts')} >= ${s * RP_STEP}`,
          ...(next !== undefined ? [`${d('pts')} < ${next * RP_STEP}`] : []),
          or(and(`${d('streak')} >= ${STREAK_FROM - 1}`, `${n('pts')} === ${d('pts')} + ${w + STREAK_BONUS}`), and(`${d('streak')} < ${STREAK_FROM - 1}`, `${n('pts')} === ${d('pts')} + ${w}`)),
        );
      }),
    ),
    or(and(`${n('pts')} > ${d('best')}`, `${n('best')} === ${n('pts')}`), and(`${n('pts')} <= ${d('best')}`, `${n('best')} === ${d('best')}`)),
  );
  const floors = MAJOR_START.map((s) => s * RP_STEP);
  // RP ที่เสีย = ตามขั้นใหญ่ตอนก่อนเกม (LOSS_BY_MAJOR · 0 = ไม่เสีย) · ไม่ต่ำกว่าจุดเริ่มของขั้นใหญ่นั้น
  const lossPts = or(
    ...floors.map((f, m) => {
      const next = floors[m + 1];
      const l = LOSS_BY_MAJOR[m]!;
      return and(
        `${d('pts')} >= ${f}`,
        ...(next !== undefined ? [`${d('pts')} < ${next}`] : []),
        l === 0 ? `${n('pts')} === ${d('pts')}` : or(and(`${d('pts')} - ${l} >= ${f}`, `${n('pts')} === ${d('pts')} - ${l}`), and(`${d('pts')} - ${l} < ${f}`, `${n('pts')} === ${f}`)),
      );
    }),
  );
  const lossMath = and(`${n('w')} === ${d('w')}`, `${n('l')} === ${d('l')} + 1`, `${n('streak')} === 0`, `${n('best')} === ${d('best')}`, lossPts);

  // ข้ามซีซัน: RP เริ่มต้น = carryOver(RP ซีซันที่ระบุใน carry) · รวมขั้นที่ได้ค่าเดียวกันเป็นช่วงเดียว
  const prev = `root.child('ranked').child(${n('carry')}).child('players').child($uid).child('pts').val()`;
  const ranges: { from: number; to?: number; pts: number }[] = [];
  RANKS.forEach((r, i) => {
    const pts = carryOver(r.index * RP_STEP);
    const last = ranges[ranges.length - 1];
    if (last && last.pts === pts) last.to = i === RANKS.length - 1 ? undefined : (i + 1) * RP_STEP;
    else ranges.push({ from: i * RP_STEP, ...(i === RANKS.length - 1 ? {} : { to: (i + 1) * RP_STEP }), pts });
  });
  const carryOk = and(
    `newData.child('carry').isString()`,
    `${n('carry')} !== $season`,
    or(...ranges.filter((r) => r.pts > 0).map((r) => and(`${prev} >= ${r.from}`, ...(r.to !== undefined ? [`${prev} < ${r.to}`] : []), `${n('pts')} === ${r.pts}`))),
  );
  const create = and(
    '!data.exists()',
    'auth.uid === $uid',
    `${n('w')} === 0`,
    `${n('l')} === 0`,
    `${n('streak')} === 0`,
    `${n('best')} === ${n('pts')}`,
    `!newData.child('last').exists()`,
    or(`${n('pts')} === 0 && !newData.child('carry').exists()`, carryOk),
  );
  const same = (...ks: string[]) => ks.map((k) => `${n(k)} === ${d(k)}`);
  const profileOnly = and('data.exists()', 'auth.uid === $uid', ...same('pts', 'w', 'l', 'streak', 'best', 'last', 'carry'));
  const apply = and(
    'data.exists()',
    `newData.child('last').isString()`,
    `${lastId} !== ${d('last')}`,
    ...same('carry'),
    or(`$uid === ${A}`, `$uid === ${B}`),
    or(`auth.uid === ${A}`, `auth.uid === ${B}`),
    `!root.child('ranked').child($season).child('matches').child(${lastId}).child('applied').child($uid).exists()`,
    `${M}.child('applied').child($uid).exists()`,
    or(and(win, winMath), and(lose, lossMath)),
  );
  const num = { '.validate': 'newData.isNumber() && newData.val() >= 0 && newData.val() % 1 === 0' };

  // ---- matches/$id
  const mRoot = `root.child('ranked').child($season).child('matches').child($id)`;
  const member = (x: string) => or(`${mRoot}.child('p1').val() === ${x}`, `${mRoot}.child('p2').val() === ${x}`);
  const mA = `${mRoot}.child('p1').val()`;
  const mB = `${mRoot}.child('p2').val()`;
  const R = (x: string) => `${mRoot}.child('reports').child(${x})`;
  const accepted = and(`${mRoot}.child('accept').child(${mA}).exists()`, `${mRoot}.child('accept').child(${mB}).exists()`);
  /** ผู้ชนะที่นับได้: รายงานสองฝ่ายตรงกัน หรือรายงานฝ่ายเดียวเกิน SILENT_MS (ทั้งคู่รับเกมแล้ว) */
  const winnerIs = (w: string) =>
    or(
      and(`${R(mA)}.child('winner').val() === ${w}`, `${R(mB)}.child('winner').val() === ${w}`),
      and(`${R(mA)}.child('winner').val() === ${w}`, `!${R(mB)}.exists()`, accepted, `${R(mA)}.child('at').val() + ${SILENT_MS} < now`),
      and(`${R(mB)}.child('winner').val() === ${w}`, `!${R(mA)}.exists()`, accepted, `${R(mB)}.child('at').val() + ${SILENT_MS} < now`),
    );

  return {
    ranked: {
      $season: {
        '.read': 'auth != null',
        players: {
          '.indexOn': ['pts'],
          $uid: {
            // บัญชีที่ผูก Google/Email แล้วเท่านั้น (ไม่ใช่บัญชีไม่ระบุตัว)
            '.write': and('auth != null', 'auth.token.email != null', 'newData.exists()', or(create, profileOnly, apply)),
            '.validate': `newData.hasChildren(['pts', 'w', 'l', 'streak', 'best', 'name'])`,
            pts: num,
            w: num,
            l: num,
            streak: num,
            best: num,
            name: { '.validate': 'newData.isString() && newData.val().length <= 16' },
            avatar: { '.validate': 'newData.isString() && newData.val().length <= 40' },
            last: { '.validate': 'newData.isString() && newData.val().length <= 40' },
            carry: { '.validate': 'newData.isString() && newData.val().length <= 8' },
            $other: { '.validate': false },
          },
        },
        matches: {
          $id: {
            // ผู้จับคู่สร้างครั้งเดียว (ต้องเป็นหนึ่งในสองคน) · ส่วนอื่นเขียนทีละช่องตามกฎด้านล่าง
            '.write': and('auth != null', 'auth.token.email != null', '!data.exists()', or(`${n('p1')} === auth.uid`, `${n('p2')} === auth.uid`)),
            '.validate': or(
              'data.exists()',
              and(`newData.hasChildren(['p1', 'p2', 'at'])`, `${n('p1')} !== ${n('p2')}`, `!newData.child('accept').exists()`, `!newData.child('reports').exists()`, `!newData.child('applied').exists()`, `!newData.child('result').exists()`),
            ),
            p1: { '.validate': 'newData.isString()' },
            p2: { '.validate': 'newData.isString()' },
            at: { '.validate': 'newData.val() === now' },
            accept: {
              $a: {
                '.write': and('auth != null', 'auth.uid === $a', '!data.exists()', member('$a')),
                '.validate': 'newData.val() === true',
              },
            },
            reports: {
              $r: {
                '.write': and('auth != null', 'auth.uid === $r', '!data.exists()', member('$r'), `${mRoot}.child('accept').child($r).exists()`),
                '.validate': and(`newData.hasChildren(['winner', 'at'])`, member(`${n('winner')}`), `${n('at')} === now`),
                winner: { '.validate': 'newData.isString()' },
                at: { '.validate': 'newData.isNumber()' },
                $other: { '.validate': false },
              },
            },
            result: {
              '.write': and('auth != null', '!data.exists()', member('auth.uid')),
              '.validate': and('newData.isString()', winnerIs('newData.val()')),
            },
            applied: {
              $a: {
                '.write': and('auth != null', '!data.exists()', member('auth.uid'), member('$a')),
                '.validate': and('newData.val() === true', `newData.parent().parent().parent().parent().child('players').child($a).child('last').val() === $id`),
              },
            },
            $other: { '.validate': false },
          },
        },
      },
    },
    // สถิติเด็คสำหรับตัดสิน Banlist (apps/web/src/ranked/deckStats.ts): ไม่มีใครอ่านได้จากแอป (เจ้าของโปรเจกต์ Export จาก Console)
    //  เขียนได้ครั้งเดียว โดยผู้เล่นของ match ที่นับผลแล้ว และผู้ชนะต้องตรงกับผลที่นับ
    deckStats: {
      $season: {
        $id: {
          '.write': and('auth != null', 'auth.token.email != null', '!data.exists()', 'newData.exists()', member('auth.uid'), `${mRoot}.child('result').exists()`),
          '.validate': and(
            `newData.hasChildren(['a', 'b', 'win', 'first', 'turn', 'reason', 'major', 'engine', 'at'])`,
            or(and(`${n('win')} === 'p1'`, `${mRoot}.child('result').val() === ${mA}`), and(`${n('win')} === 'p2'`, `${mRoot}.child('result').val() === ${mB}`)),
          ),
          a: { '.validate': `newData.isString() && newData.val().length <= ${DECK_STAT_MAX}` },
          b: { '.validate': `newData.isString() && newData.val().length <= ${DECK_STAT_MAX}` },
          win: { '.validate': 'newData.isString()' },
          first: { '.validate': `newData.val() === 'p1' || newData.val() === 'p2'` },
          turn: num,
          reason: { '.validate': 'newData.isString() && newData.val().length <= 20' },
          major: { '.validate': 'newData.isNumber() && newData.val() >= 0 && newData.val() <= 7' },
          engine: num,
          at: { '.validate': 'newData.val() === now' },
          $other: { '.validate': false },
        },
      },
    },
    rqueue: { $major: { '.read': 'auth != null', $uid: { '.write': 'auth != null' } } },
    rfound: { $uid: { '.read': 'auth != null && auth.uid === $uid', '.write': 'auth != null' } },
  };
}

const RULES = fileURLToPath(new URL('../database.rules.json', import.meta.url));

/** database.rules.json ที่ใส่กฎแรงก์แล้ว (ข้อความเต็มไฟล์) */
export function renderRulesFile(current: string): string {
  const json = JSON.parse(current.replace(/\r\n/g, '\n'));
  const r = buildRankedRules();
  json.rules.ranked = r.ranked;
  json.rules.deckStats = r.deckStats;
  json.rules.match.rqueue = r.rqueue;
  json.rules.match.rfound = r.rfound;
  return JSON.stringify(json, null, 2) + '\n';
}

export const rulesPath = RULES;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const cur = readFileSync(RULES, 'utf8');
  const next = renderRulesFile(cur);
  writeFileSync(RULES, cur.includes('\r\n') ? next.split('\n').join('\r\n') : next);
  console.log(`database.rules.json: กฎแรงก์ ${next.length - cur.length >= 0 ? '+' : ''}${next.length - cur.length} ตัวอักษร`);
}

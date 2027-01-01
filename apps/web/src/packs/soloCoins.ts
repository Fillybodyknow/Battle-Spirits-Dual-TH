/**
 * Coin ของโหมด SOLO: ชนะด่านดวลครั้งแรกเท่านั้น (เจ้าของโปรเจกต์ 2027-01-02 · VS BOT ไม่ได้ Coin)
 * เซิร์ฟเวอร์ถือรายชื่อนี้เอง และจดด่านที่รับแล้วใน wallet.bought = `solo:<ด่าน>/<โหนด>` · ด่านใหม่ต้องเพิ่มที่นี่ (soloCoins.test.ts จับ)
 */
const STARS: Record<string, number> = {
  'sengoku-red/gojin': 2,
  'sengoku-red/leon': 3,
  'sengoku-red/gyumonji': 4,
  'sengoku-red/leon-full': 5,
  'sengoku-red/soul-flame': 6,
  'sengoku-green/hunters': 2,
  'sengoku-green/grey-ninja': 2,
  'sengoku-green/tensei': 3,
  'sengoku-green/yaiba': 4,
  'sengoku-green/new-lord': 5,
  'sengoku-green/requiem': 6,
  'flame-gate/practice': 1,
  'flame-gate/duel1': 2,
  'flame-gate/duel2': 4,
  'flame-gate/duel3': 5,
  'six-heavens/practice': 2,
  'six-heavens/duel1': 3,
  'six-heavens/duel2': 5,
  'six-heavens/duel3': 6,
};
export const SOLO_NODES = Object.keys(STARS);
const mark = (node: string) => `solo:${node}`;
/** ด่านนี้ให้กี่ Coin (ไม่ใช่ด่านดวล = 0) */
export const soloCoins = (node: string): number => (Object.hasOwn(STARS, node) ? 15 + 5 * STARS[node]! : 0);
export const soloPaid = (bought: readonly string[], node: string): boolean => bought.includes(mark(node));
/** รับ Coin ของด่าน: คืนจำนวนที่ได้ (รับแล้ว / ไม่มีด่านนี้ = 0) */
export function paySolo(w: { coins: number; bought: string[] }, node: string): number {
  const n = soloPaid(w.bought, node) ? 0 : soloCoins(node);
  if (n) {
    w.coins += n;
    w.bought.push(mark(node));
  }
  return n;
}

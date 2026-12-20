import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { accelCostDef, accelFreeSource, exhaustPaySources, millCostReduceAb, oppReservePaySource, soulPaysTwoSource, braveFits, imagineSideDef, isImagine, magicSoulPaySource, baseCost, bpOf, cardLevel, effectSummonTax, magicBurstTax, summonConditionOk, handCostDeltaSources, levelBoostSources, levelOf, minCores, nexusExhaustPayMax, fullReductionExhaustSources, noReductionBlocked, payableCost, quickAbility, quickAnyCores, quickExtraCores, quickSummonExhaust, handFreeCostSource, summonDestroyReduce, fieldCost, summonLevelCostBoost, trashSummonRule } from '@bs/engine';
import { cardName, playerLabel } from '../format';
import { db, flashPlayer, layoutRect, useGame, type MagicTiming, type PlayKind } from '../store';
import { CardFace } from './CardFace';
import { Core } from './Core';
import { BTN } from './Modal';
import { useTouchZoom } from '../touch';
import { t } from '../i18n';
import { cardName as shownName } from '../i18n/cards';

type SoulUse = 'keep' | 'pay' | 'place';

const TITLE: Record<PlayKind, string> = { summon: t('อัญเชิญ'), deployNexus: t('วาง Nexus'), useMagic: t('ใช้ Magic'), accel: t('ใช้ Accel') };

const PANEL_W = 400;
/** มือถือ (หน้าถูกย่อ ~0.45): กว้างขึ้นให้ปุ่มใหญ่เรียงแถวเดียว แผงเตี้ยลง */
const PANEL_W_PHONE = 600;

/**
 * ตำแหน่งแผงลงการ์ด/อัญเชิญ: มุมขวาของสนามผู้เล่น (ก่อนคอลัมน์ Deck/Trash) ชิดขอบที่ติดแถบกลาง
 * อยู่ขวา เพราะหน้าต่างรายละเอียดการ์ดลอยอยู่มุมซ้าย (จอเล็กจะบังแผงถ้าอยู่ซ้าย)
 */
export function panelStyle(player: string, width: number, height = 200): React.CSSProperties {
  const mat = layoutRect(document.querySelector(`[data-mat="${player}"]`));
  if (!mat) return { right: 16, bottom: 16 };
  const lower = mat.y + mat.h / 2 > innerHeight / 2;
  // ตำแหน่งที่ลองตามลำดับ: มุมขวา → มุมซ้ายของสนามเรา → สนามคู่แข่ง (ชิดแถบกลาง)
  // เลือกที่แรกที่ไม่บังการ์ด/Core บนสนามเรา (ต้องคลิก Core ได้) ถ้าบังทุกที่ = ที่บังน้อยที่สุด
  type Spot = { left: number; edge: number; down: boolean };
  const spots: Spot[] = [
    { left: Math.max(mat.x + 150, mat.x + mat.w - 150 - width), edge: lower ? mat.y + 12 : mat.y + mat.h - 12, down: lower },
    { left: mat.x + 150, edge: lower ? mat.y + 12 : mat.y + mat.h - 12, down: lower },
  ];
  const opp = layoutRect(document.querySelector(`[data-mat="${player === 'p1' ? 'p2' : 'p1'}"]`));
  if (opp) spots.push({ left: Math.max(opp.x + 150, opp.x + opp.w - 150 - width), edge: lower ? opp.y + opp.h - 12 : opp.y + 12, down: !lower });
  // การ์ดที่รอลงแทรช (สถานะรอ) ก็นับ: คอร์บนการ์ดนั้นใช้วาง/จ่ายได้ (ผู้เล่นรายงาน 86.7.5: แผงอัญเชิญบังการ์ดที่ถูกทำลาย)
  const obstacles = [...document.querySelectorAll(`[data-mat="${player}"] [data-field-card], [data-mat="${player}"] [data-core], [data-mat="${player}"] [data-waiting-card]`)]
    .map((el) => el.getBoundingClientRect())
    .filter((r) => r.width > 0);
  const overlap = (sp: Spot) => {
    const x1 = sp.left;
    const y1 = sp.down ? sp.edge : sp.edge - height;
    return obstacles.reduce((n, r) => {
      const w = Math.min(x1 + width, r.right) - Math.max(x1, r.left);
      const h = Math.min(y1 + height, r.bottom) - Math.max(y1, r.top);
      return n + (w > 0 && h > 0 ? w * h : 0);
    }, 0);
  };
  let best = spots[0]!;
  let bestArea = Infinity;
  for (const sp of spots) {
    const a = overlap(sp);
    if (a < bestArea) {
      best = sp;
      bestArea = a;
    }
    if (a === 0) break;
  }
  return best.down ? { left: best.left, top: best.edge } : { left: best.left, top: best.edge, transform: 'translateY(-100%)' };
}

/**
 * แผงต้องอยู่ในจอทั้งแผงเสมอ: วัดความสูงจริง (ปุ่มจอสัมผัสสูงกว่าคอม + จำนวนแถวต่างกันตามการ์ด) แล้วดันขึ้น/ลงให้พอดี
 * สูงกว่าจอ = จำกัดความสูง ส่วนกลางเลื่อนได้ ปุ่มยกเลิก/ยืนยันท้ายแผงเห็นตลอด (ผู้เล่นรายงาน 86.13.2: ปุ่มอัญเชิญหลุดขอบล่างบนมือถือ)
 */
const FIT_EDGE = 8;
export function usePanelHeight(ref: React.RefObject<HTMLElement | null>, initial: number): number {
  const [h, setH] = useState(initial);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const n = el.offsetHeight;
      if (n > 0) setH((old) => (Math.abs(n - old) > 1 ? n : old));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return h;
}
export function fitPanel(style: React.CSSProperties, height: number): React.CSSProperties {
  if (style.top === undefined) return style;
  const { transform, top, ...rest } = style;
  const max = window.innerHeight - FIT_EDGE * 2;
  const h = Math.min(height, max);
  const want = transform ? Number(top) - h : Number(top);
  return { ...rest, top: Math.max(FIT_EDGE, Math.min(want, window.innerHeight - FIT_EDGE - h)), maxHeight: max };
}

/**
 * ตำแหน่งแผงที่คำนวณใหม่เมื่อกระดานขยับ (การ์ด/คอร์ที่เพิ่งลงตัวหลังแผงเปิด เช่น สนามจัดกลุ่มอิมาจิน / แอนิเมชันจบ)
 * เดิมคำนวณครั้งเดียวตอน render = แผงค้างทับคอร์บนสนามที่ต้องใช้จ่าย (ผู้เล่นรายงาน 86.9.1 มือถือ: กดคอร์ไม่ได้)
 */
export function usePanelStyle(player: string, width: number, height: number): React.CSSProperties {
  const [style, setStyle] = useState<React.CSSProperties>(() => panelStyle(player, width, height));
  useEffect(() => {
    let last = JSON.stringify(style);
    const tick = () => {
      const next = panelStyle(player, width, height);
      const key = JSON.stringify(next);
      if (key !== last) {
        last = key;
        setStyle(next);
      }
    };
    const raf = requestAnimationFrame(tick);
    const id = setInterval(tick, 400);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player, width, height]);
  return style;
}

export function PlayDialog() {
  const play = useGame((s) => s.play);
  if (!play) return null;
  return <PlayDialogInner key={play.cardId + (play.braveOnto ?? '')} cardId={play.cardId} kind={play.kind} timing={play.timing} braveOnto={play.braveOnto} />;
}

/** จัด Core จาก Reserve อัตโนมัติ: Core ธรรมดาก่อน, Soul Core ตามที่เลือก */
/** payOnly = คอร์ที่ใช้จ่ายได้แต่วางบนการ์ดเราไม่ได้ (BS27 ไวท์ไรเดอร์: คอร์ในรีเสิร์ฟของคู่แข่ง) */
function autoAssign(normal: string[], soul: string | undefined, cost: number, need: number, soulUse: SoulUse, soulTwo = false, payOnly: string[] = []) {
  const pool = [...normal];
  const pay: string[] = [];
  const place: string[] = [];
  if (soul && soulUse === 'pay' && cost > 0) pay.push(soul);
  if (soul && soulUse === 'place' && need > 0) place.push(soul);
  // BS35 เทือกเขาซากมังกร: โซลคอร์ที่จ่ายนับเป็นคอสต์ 2
  const payTarget = soulTwo && pay.includes(soul ?? '') ? cost - 1 : cost;
  while (pay.length < payTarget && pool.length > 0) pay.push(pool.shift()!);
  const placeable = pool.filter((id) => !payOnly.includes(id));
  while (place.length < need && placeable.length > 0) place.push(placeable.shift()!);
  return { pay, place, ok: pay.length === payTarget && place.length === need };
}

function PlayDialogInner({ cardId, kind, timing, braveOnto }: { cardId: string; kind: PlayKind; timing?: MagicTiming; braveOnto?: string }) {
  const state = useGame((s) => s.state);
  const { dispatch, closePlay, hover, setPlayCores } = useGame.getState();
  const playCores = useGame((s) => s.playCores);

  const card = state.cards[cardId]!;
  const player = card.owner;
  const p = state.players[player];
  const def = db.get(card.cardNo);
  // [Quick] ใน Flash timing: ใช้ Core จากรีเสิร์ฟเท่านั้น / [Soul Quick]: จ่ายด้วย Soul Core 1 ดวง
  const quickAb = kind === 'summon' && flashPlayer(state) === player ? quickAbility(state, db, cardId) : undefined;
  const soulQuick = quickAb?.kind === 'quick' && !!quickAb.soul;
  // BS30 คราวน์-เครน: เลือกสปิริตของคู่แข่งที่จะเสื่อมสภาพ แล้วคอสต์ -คอสต์ของตัวนั้น (ค่าเริ่มต้น = คอสต์สูงสุด)
  const qx = kind === 'summon' && !p.trashCards.includes(cardId) ? quickSummonExhaust(state, db, player, cardId) : null;
  const qxNeed = qx?.need ?? 0;
  // เลือกบนกระดานก่อนเปิดแผง (store.quickExhaustPick → play.quickExhaust) · ไม่มี = ตัวคอสต์สูงสุด (กันพลาด)
  const qxFromBoard = useGame((s) => s.play?.quickExhaust);
  const qxByCost = qx ? [...qx.candidates].sort((a, b) => fieldCost(state, db, b) - fieldCost(state, db, a)) : [];
  const qxPicks = (() => {
    const kept = (qxFromBoard ?? []).filter((id) => qx?.candidates.includes(id)).slice(0, qxNeed);
    for (const id of qxByCost) if (kept.length < qxNeed && !kept.includes(id)) kept.push(id);
    return kept;
  })();
  const qxCut = qxPicks.reduce((n, id) => n + fieldCost(state, db, id), 0);
  // BS30 พิทาย่า: ตัวที่เลือกทำลายบนกระดานก่อนเปิดแผง
  const sdr = kind === 'summon' && !p.trashCards.includes(cardId) ? summonDestroyReduce(state, db, player, cardId) : null;
  // ห้าม `?? []` ใน selector (สร้างอาร์เรย์ใหม่ทุกครั้ง = zustand วนอัปเดตไม่จบ หน้าจอดำ · ผู้เล่นแจ้ง 86.8.1)
  const sdrRaw = useGame((s) => s.play?.destroyForReduction);
  const sdrPicks = (sdrRaw ?? []).filter((id) => sdr?.candidates.includes(id));
  const sdrCut = sdr ? sdrPicks.length * sdr.per : 0;
  const qxField = { ...(qxNeed > 0 ? { quickExhaust: qxPicks } : {}), ...(sdrPicks.length > 0 ? { destroyForReduction: sdrPicks } : {}) };
  // BS28 เซย์ริวบิ [Intense Quick]: ไม่จ่าย/ไม่วางคอร์ที่นี่ (แบ่งคอร์ในแทรชแล้ววางคอร์ในขั้นถัดไปบนกระดาน)
  const intenseQuick = quickAb?.kind === 'quick' && !!quickAb.intense;
  const reserveSoul = p.reserve.find((id) => state.cores[id]!.isSoul);
  // อัญเชิญจากแทรช: คอสต์ตาม "ถือว่ามีคอสต์" ในแทรช และบางเอฟเฟกต์ต้องใช้ Soul Core ร่วมจ่าย
  const fromTrash = p.trashCards.includes(cardId);
  // อัลติเมทที่เงื่อนไขอัญเชิญไม่ครบ แต่อัญเชิญได้เพราะใช้โซลคอร์ร่วมจ่าย (เหล่าคนใกล้ชิด)
  const ignoreCond = kind === 'summon' && def.type === 'ultimate' && !summonConditionOk(state, db, cardId, { paidWithSoul: false });
  const mustSoul = (fromTrash && !!trashSummonRule(state, db, player, cardId)?.soulPayment) || ignoreCond;
  // อิมาจินเบรฟ (กติกา 17): เลือกฝั่งที่จะรวมร่าง (ฝั่งที่ผู้รวมร่างตัวนี้เข้าเงื่อนไข)
  const imagineSides =
    braveOnto && isImagine(def) && state.cards[braveOnto]
      ? (['right', 'left'] as const).filter((x) => braveFits(imagineSideDef(def, x), db.get(state.cards[braveOnto]!.cardNo), { state, db, hostId: braveOnto, braveId: cardId }))
      : [];
  const [braveSide, setBraveSide] = useState<'right' | 'left' | undefined>(() => imagineSides[0]);
  // BS10 สิงโตควันม่วง: ทิ้งใบบนสุดเด็คเราไม่เกิน N ใบ ใบละคอสต์ -1
  const millAb = kind === 'summon' && !braveOnto ? millCostReduceAb(state, def, cardId) : null;
  const millMax = millAb ? Math.min(millAb.max, p.deck.length) : 0;
  // เริ่มที่จำนวนน้อยที่สุดที่ทำให้จ่าย + วาง Lv1 ไหว (คอร์ไม่พอคอสต์เต็ม = ต้องทิ้งเด็คถึงจะอัญเชิญได้)
  const [mill, setMill] = useState(() => {
    for (let n = 0; n < millMax; n++) if (payableCost(state, db, player, def, Math.max(0, baseCost(state, db, cardId) - n)) + (def.levels[0]?.cores ?? 0) <= p.reserve.length) return n;
    return millMax;
  });
  // BS12 คาเมะมิสึ: เสื่อมสภาพเน็กซัสของเรา ใบละ = จ่ายแล้ว 1 คอสต์ (อัญเชิญเซ็นจูจากมือในเมนสเต็ป)
  const nexusMax = kind === 'summon' && !braveOnto && !fromTrash ? nexusExhaustPayMax(state, db, player, cardId, Math.max(0, baseCost(state, db, cardId) - Math.min(mill, millMax))).max : 0;
  // เน็กซัสของเราที่ฟื้นสภาพ (คลิกบนกระดานเพื่อเลือก ใบละ = จ่าย 1 คอสต์)
  const nexusPickable = nexusMax > 0 ? p.field.filter((id) => db.get(state.cards[id]!.cardNo).type === 'nexus' && state.cards[id]!.state === 'refresh' && (state.cards[id]!.seat ?? 0) === (p.active ?? 0)) : [];
  // SD27 เอริดานัส: เสื่อมสภาพการ์ดของเรา = ถือว่าลดคอสต์ครบทุกช่อง
  const fullRedSrc = kind === 'summon' && !braveOnto && !fromTrash ? (fullReductionExhaustSources(state, db, player, cardId)[0] ?? null) : null;
  const reductionTotal = Object.values(def.reduction).reduce<number>((n, v) => n + (v ?? 0), 0);
  // คอสต์ที่ประหยัดได้ถ้าใช้ (0 = ลดครบอยู่แล้ว) · ประหยัดได้ = เปิดใช้ไว้ก่อน (ผู้เล่นเคยแจ้งว่าไม่เห็นปุ่มแล้วคิดว่าลดคอสต์ไม่ทำงาน)
  const fullRedSave = fullRedSrc
    ? payableCost(state, db, player, def, baseCost(state, db, cardId)) -
      payableCost(state, db, player, { ...def, reduction: {} }, Math.max(0, baseCost(state, db, cardId) - reductionTotal))
    : 0;
  const [fullRed, setFullRed] = useState(() => fullRedSave > 0);
  const useFullRed = fullRed && !!fullRedSrc;
  // BS28 เนโร-ดรากดิอุส: เสื่อมสภาพการ์ดนี้ = ถือว่าจ่ายคอสต์แล้วสูงสุด N (ค่าเริ่มต้นไม่ใช้: การ์ดเสื่อมสภาพ = ผู้เล่นเลือกเอง · จ่ายไม่ไหว = เปิดให้)
  const exPaySrc = kind === 'summon' && !braveOnto && !fromTrash && !quickAb ? (exhaustPaySources(state, db, player, cardId)[0] ?? null) : null;
  const [exPayOn, setExPayOn] = useState(() => !!exPaySrc && payableCost(state, db, player, def, baseCost(state, db, cardId)) + (def.levels[0]?.cores ?? 0) > p.reserve.length);
  const useExPay = exPayOn && !!exPaySrc;
  // คอร์ส่วนเกินบนการ์ดในสนามของเรา (ไม่ใช่โซลคอร์): ใช้เมื่อรีเสิร์ฟไม่พอ · ไม่ลดเลเวลก่อน แล้วค่อยลดได้ถึง Lv1 (ไม่ทำให้สูญสลาย)
  const surplus = (() => {
    if (quickAb) return [];
    const keep: string[] = [];
    const drop: string[] = [];
    for (const id of p.field) {
      if (id === cardId || (state.cards[id]!.seat ?? 0) !== (p.active ?? 0)) continue;
      const c = state.cards[id]!;
      const d = db.get(c.cardNo);
      const normals = c.cores.filter((x) => !state.cores[x]!.isSoul);
      const lv = cardLevel(state, db, id);
      const atLevel = d.levels.find((l) => l.level === lv)?.cores ?? 0;
      const lv1 = d.type === 'nexus' ? 0 : minCores(d);
      const free = Math.max(0, Math.min(normals.length, c.cores.length - atLevel));
      const more = Math.max(0, Math.min(normals.length - free, atLevel - lv1));
      keep.push(...normals.slice(0, free));
      drop.push(...normals.slice(free, free + more));
    }
    return [...keep, ...drop];
  })();
  const reserveNormal = p.reserve.filter((id) => !state.cores[id]!.isSoul).length + (reserveSoul ? 1 : 0);
  // BS27 ห้าปราชญ์จักรพรรดิมังกร: อัญเชิญจากมือในฐานะคอสต์ N (เอฟเฟกต์ "เมื่ออัญเชิญโดยจ่ายคอสต์เดิม" ไม่ทำงาน)
  const asCostAb = kind === 'summon' && !braveOnto && !fromTrash && !soulQuick && !intenseQuick ? def.abilities.find((a) => a.kind === 'summonAsCost') : undefined;
  const altCost = asCostAb?.kind === 'summonAsCost' ? asCostAb.cost : null;
  // ค่าเริ่มต้น: จ่ายคอสต์เดิมถ้าจ่าย + วาง Lv1 ไหว ไม่งั้นใช้คอสต์ N
  const [useAlt, setUseAlt] = useState(() => altCost !== null && payableCost(state, db, player, def, baseCost(state, db, cardId)) + (def.levels[0]?.cores ?? 0) > reserveNormal + surplus.length);
  const alt = altCost !== null && useAlt;
  const baseWith = (n: number) => Math.max(0, (alt ? altCost! : quickAb?.asCost !== undefined ? quickAb.asCost : baseCost(state, db, cardId)) - qxCut - sdrCut - Math.min(mill, millMax) - n - (useFullRed ? reductionTotal : 0) - (useExPay ? exPaySrc!.amount : 0));
  // เลือกให้อัตโนมัติ (ผู้เล่นยังไม่คลิกเน็กซัสเอง): จำนวนน้อยที่สุดที่ทำให้อัญเชิญ Lv1 ได้ ใช้รีเสิร์ฟก่อน แล้วค่อยคอร์ส่วนเกินบนสนาม
  const nexusAuto = (() => {
    if (nexusMax === 0) return 0;
    const lv1 = (def.levels[0]?.cores ?? 0) + summonLevelCostBoost(state, db, cardId);
    for (const pool of [reserveNormal, reserveNormal + surplus.length]) {
      for (let n = 0; n <= nexusMax; n++) if (payableCost(state, db, player, def, baseWith(n)) + lv1 <= pool) return n;
    }
    return nexusMax;
  })();
  const nexusState = playCores?.nexus;
  const nexusPicked = (nexusState?.touched ? nexusState.picked.filter((id) => nexusPickable.includes(id)) : nexusPickable.slice(0, nexusAuto)).slice(0, nexusMax);
  const nexusPay = nexusPicked.length;
  const base = baseWith(Math.min(nexusPay, nexusMax));
  // จินเบร์: แอทแท็คสเต็ปของคู่แข่ง ใช้เมจิคต้องจ่ายคอสต์เพิ่ม
  // สิงโตควันม่วง: อัญเชิญโดยเอฟเฟกต์ ([Quick] / จากแทรช) ต้องจ่ายเพิ่ม
  const tax = kind === 'useMagic' ? magicBurstTax(state, db, player).amount : kind === 'summon' && (quickAb || fromTrash) ? effectSummonTax(state, db, cardId).cost : 0;
  // BS30 เอแคลร์-ชิฟฟอน: Accel / เมจิคในมือ ใช้ได้โดยไม่จ่ายคอสต์ (แอทแท็คสเต็ป)
  const handFree = (kind === 'accel' || kind === 'useMagic') && !!handFreeCostSource(state, db, player, cardId) && magicBurstTax(state, db, player).amount === 0;
  const cost = handFree
    ? 0
    : kind === 'accel' ? payableCost(state, db, player, accelCostDef(def)) : intenseQuick ? 0 : soulQuick ? tax : payableCost(state, db, player, useFullRed ? { ...def, reduction: {} } : def, base) + tax;
  const allowPlace = kind !== 'useMagic' && kind !== 'accel' && !braveOnto && !intenseQuick;
  // [Quick] + ไซเลนท์ฮิล: ใช้คอร์บนการ์ดในสนามได้ด้วย (ใช้คอร์ในรีเสิร์ฟก่อน)
  const fieldPool = quickAb && !soulQuick && (quickAb.anyCores || quickAnyCores(state, db, player)) ? p.field.flatMap((id) => state.cards[id]!.cores) : quickAb && !soulQuick ? quickExtraCores(state, db, player) : [];
  // BS27 ไวท์ไรเดอร์: จ่ายด้วยคอร์ในรีเสิร์ฟของคู่แข่งได้ (ไม่ใช่โซลคอร์) = ใช้ของคู่แข่งก่อน
  const oppPool =
    kind === 'summon' && !braveOnto && !fromTrash && !quickAb && oppReservePaySource(state, db, player, cardId)
      ? state.players[player === 'p1' ? 'p2' : 'p1'].reserve.filter((id) => !state.cores[id]!.isSoul)
      : [];
  // รีเสิร์ฟก่อน แล้วค่อยคอร์ส่วนเกินบนสนาม (ไม่พอแค่รีเสิร์ฟ = ดึงจากสนามให้เอง)
  const normal = [...oppPool, ...p.reserve, ...fieldPool, ...surplus].filter((id) => !state.cores[id]!.isSoul);
  const soul = soulQuick ? undefined : reserveSoul;

  // "Lv คอสต์ +N" จากเอฟเฟกต์คู่แข่ง (อาเมะโอชิโนะมิโคโตะ): ต้องวาง Core เพิ่มต่อเลเวล ไม่งั้นลงมาแล้วสูญสลาย
  const boost = allowPlace ? summonLevelCostBoost(state, db, cardId) : 0;
  // ตัวเลือกเลเวลที่จะวาง (จำนวน Core บนการ์ด)
  const levelChoices = allowPlace ? def.levels.map((l) => ({ level: l.level, need: l.cores + boost, bp: l.bp })) : [{ level: 0, need: 0, bp: undefined }];
  // BS35 เทือกเขาซากมังกร: เมนสเต็ป จ่ายคอสต์อัญเชิญด้วยโซลคอร์ = นับเป็นคอสต์ 2
  const soulTwo = kind === 'summon' && !braveOnto && cost >= 2 && !!soulPaysTwoSource(state, db, player, def);
  const affordable = (need: number) => normal.length + (soul ? 1 : 0) + (soulTwo && soul ? 1 : 0) >= cost + need && normal.length - oppPool.length + (soul ? 1 : 0) >= need;
  const firstOk = levelChoices.findIndex((l) => affordable(l.need));

  const [pick, setPick] = useState(Math.max(0, firstOk));
  // SD35 [Quick Seal] ในเมนสเต็ปของเรา: อัญเชิญด้วยคอร์จากรีเสิร์ฟเท่านั้น = ใช้ Quick → Seal ได้ (engine: quickInMain ใน game.ts)
  // ค่าเริ่มต้นวางโซลคอร์บนการ์ดเมื่อรีเสิร์ฟพอ (ผู้เล่นแจ้ง 86.8.10: มิสทรัล-บิทกด Seal ในเมนไม่ได้ เพราะแผงเก็บโซลคอร์ไว้ในรีเสิร์ฟ)
  const mainSealAb = kind === 'summon' && !quickAb && !braveOnto && !fromTrash && state.phase === 'main' && state.turnPlayer === player ? quickAbility(state, db, cardId) : undefined;
  const mainSeal = mainSealAb?.kind === 'quick' && !!mainSealAb.then && JSON.stringify(mainSealAb.then).includes('"seal"');
  const reserveNoSoul = p.reserve.filter((id) => !state.cores[id]!.isSoul).length;
  // การ์ดที่ได้ผลเพิ่มเมื่อจ่ายคอสต์ด้วยโซลคอร์ (เงื่อนไข paidWithSoul ในเอฟเฟกต์ที่ใช้ตอนนี้: เมจิค / Accel / "เมื่อสปิริตนี้ถูกอัญเชิญ")
  // = ค่าเริ่มต้นใช้โซลคอร์จ่ายคอสต์ (ผู้เล่นเสนอ 86.11.3: รีบ ๆ แล้วลืมเลือกโซลคอร์)
  const soulBonus = (() => {
    const own = def.abilities.filter((a) =>
      kind === 'useMagic' ? a.kind === 'magic' : kind === 'accel' ? a.kind === 'accel' : kind === 'summon' || kind === 'deployNexus' ? a.kind === 'trigger' && (Array.isArray(a.on) ? a.on.includes('summon') : a.on === 'summon') : false,
    );
    return JSON.stringify(own).includes('"paidWithSoul":true');
  })();
  const [soulUse, setSoulUse] = useState<SoulUse>(() => {
    const need = levelChoices[Math.max(0, firstOk)]!.need;
    if (mustSoul) return 'pay';
    if (soul && soulBonus && cost > 0 && normal.length + 1 >= cost + need) return 'pay';
    // SD35 [Quick Seal]: Seal ได้เมื่อมีโซลคอร์บนสปิริตนี้ = วางโซลคอร์จากรีเสิร์ฟให้เป็นค่าเริ่มต้น
    if (soul && quickAb?.then && JSON.stringify(quickAb.then).includes('"seal"') && normal.length >= cost + Math.max(0, need - 1)) return 'place';
    if (soul && mainSeal && reserveNoSoul >= cost + Math.max(0, need - 1)) return 'place';
    return normal.length >= cost + need ? 'keep' : cost > 0 ? 'pay' : 'place';
  });
  // ปรับเอง = คลิก Core บนกระดาน (เก็บใน store ให้ Core บนกระดานแสดงวงสีและคลิกได้)
  const manual = !!playCores?.manual;
  const marks = manual ? playCores!.marks : {};

  const chosen = levelChoices[pick]!;
  const auto = autoAssign(normal, soul, cost, chosen.need, soulUse, soulTwo, oppPool);

  // โหมดปรับเอง
  const manualPay = Object.keys(marks).filter((id) => marks[id] === 'pay');
  const manualPlace = Object.keys(marks).filter((id) => marks[id] === 'place');
  const min = allowPlace ? minCores(def) : 0;
  // Core ที่ต้องวางให้ถึง Lv1 จริง (รวม Lv คอสต์ +N)
  const needLv1 = min + boost;
  const payment = manual ? manualPay : auto.pay;
  const placement = manual ? manualPlace : auto.place;
  const soulPaid = payment.some((id) => state.cores[id]!.isSoul);
  // วาง Core ไม่ถึง Lv1 จริง (รวม Lv คอสต์ +N) = กดอัญเชิญไม่ได้ (engine ก็ไม่รับ)
  const manualPayOk = manualPay.length === cost || (soulTwo && soulPaid && manualPay.length === cost - 1);
  const ok = (manual ? manualPayOk && manualPlace.length >= needLv1 : auto.ok) && (!mustSoul || soulPaid);
  const level = allowPlace ? levelOf(def, placement.length - boost) : undefined;
  // คอสต์เปลี่ยนเพราะการ์ดบนสนาม: บอกก่อนตัดสินใจ (ตอนลงจริงการ์ดต้นเหตุจะเรืองแสงให้อีกฝ่ายเห็น)
  const sourceNames = (list: { cardId: string }[]) => [...new Set(list.map((x) => cardName(state, x.cardId)))].join(', ');
  const costNotes: string[] = [];
  if (!soulQuick && !fromTrash && kind !== 'accel') {
    const delta = handCostDeltaSources(state, db, cardId);
    if (delta.length > 0 && base !== def.cost) costNotes.push(t('คอสต์ {delta} ({sources})', { delta: `${base < def.cost ? '' : '+'}${base - def.cost}`, sources: sourceNames(delta) }));
    if (kind === 'summon') {
      const noRed = noReductionBlocked(state, db, player, def, base);
      if (noRed.length > 0) costNotes.push(t('ใช้สัญลักษณ์ลดคอสต์ไม่ได้ ({sources})', { sources: sourceNames(noRed) }));
    }
  }
  // BS27 ไวท์ไรเดอร์: บอกว่าคลิกคอร์ในรีเสิร์ฟคู่แข่งได้ (จ่ายอย่างเดียว)
  if (oppPool.length > 0) {
    const src = oppReservePaySource(state, db, player, cardId);
    if (src) costNotes.push(t('จ่ายด้วยคอร์ในรีเสิร์ฟคู่แข่งได้ · คลิกคอร์ฝั่งคู่แข่งเพื่อเลือก (จ่ายอย่างเดียว) ({card})', { card: cardName(state, src.cardId) }));
  }
  if (mainSeal) costNotes.push(t('Quick Seal: จ่าย/วางด้วยคอร์จากรีเสิร์ฟทั้งหมด + วาง (โซลคอร์) บนการ์ดนี้ = Seal ได้หลังอัญเชิญ'));
  if (soulTwo) {
    const src = soulPaysTwoSource(state, db, player, def);
    if (src) costNotes.push(t('จ่ายด้วย (โซลคอร์) 1 เม็ด = คอสต์ 2 ({card})', { card: cardName(state, src.cardId) }));
  }

  // Core ที่คลิกปรับได้: Reserve + Core บนการ์ดในสนาม ([Quick] ใช้ได้แค่ Reserve เว้นแต่มีเอฟเฟกต์ให้ใช้ Core บนสนาม)
  const pool = intenseQuick ? [] : quickAb && fieldPool.length === 0 ? p.reserve : [...oppPool, ...p.reserve, ...p.field.flatMap((id) => state.cards[id]!.cores)];
  // แบบอัตโนมัติ: แสดง Core ที่จะจ่าย/วางบนกระดานทันที (คลิก Core ไหนก็ได้ = เริ่มปรับเองจากชุดนี้)
  const nexusKey = [...nexusPickable, '|', ...nexusPicked, '|', nexusMax].join(',');
  const autoKey = [...auto.pay, '|', ...auto.place, '|', ...pool, '|', nexusKey].join(',');
  const nexusOut = nexusMax > 0 ? { pickable: nexusPickable, picked: nexusPicked, max: nexusMax, ...(nexusState?.touched ? { touched: true } : {}) } : undefined;
  useEffect(() => {
    if (manual) {
      // ปรับ Core เอง: อัปเดตเฉพาะเน็กซัส (เลือกได้ตลอด)
      const pc = useGame.getState().playCores;
      if (pc && nexusOut && JSON.stringify(pc.nexus) !== JSON.stringify(nexusOut)) setPlayCores({ ...pc, nexus: nexusOut });
      return;
    }
    const m: Record<string, 'pay' | 'place'> = {};
    auto.pay.forEach((id) => (m[id] = 'pay'));
    auto.place.forEach((id) => (m[id] = 'place'));
    setPlayCores({ marks: m, manual: false, allowPlace, pool, ...(oppPool.length > 0 ? { payOnly: oppPool } : {}), ...(nexusOut ? { nexus: nexusOut } : {}) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoKey, manual]);
  useEffect(() => () => setPlayCores(null), [setPlayCores]);
  const backToAuto = () => playCores && setPlayCores({ ...playCores, manual: false });
  const used = new Set([...payment, ...placement]);
  const depletingNow = p.field.filter((id) => {
    const c = state.cards[id]!;
    const d = db.get(c.cardNo);
    return d.type !== 'nexus' && c.cores.some((core) => used.has(core)) && levelOf(d, c.cores.filter((core) => !used.has(core)).length - summonLevelCostBoost(state, db, id)) === 0;
  });

  // PX15 นางกำนัลมิคาฟาร์: ใช้เมจิคโดยจ่ายคอสต์ทั้งหมดด้วยโซลคอร์ 1 เม็ด (รีเสิร์ฟก่อน แล้วบนสนาม)
  const soulPayCore =
    kind === 'useMagic' && magicSoulPaySource(state, db, player)
      ? (reserveSoul ?? p.field.flatMap((id) => state.cards[id]!.cores).find((c) => state.cores[c]!.isSoul))
      : undefined;
  const accelFree = kind === 'accel' ? accelFreeSource(state, db, player) : null;
  const confirm = () => {
    if (kind === 'useMagic') dispatch({ type: 'useMagic', player, cardId, payment, timing });
    else if (kind === 'accel') dispatch({ type: 'accel', player, cardId, payment });
    else if (braveOnto) dispatch({ type: 'summon', player, cardId, payment, placement: [], braveOnto, ...(braveSide ? { braveSide } : {}), ...qxField });
    else if (intenseQuick) dispatch({ type: 'summon', player, cardId, payment: [], placement: [], ...qxField });
    else if (soulQuick && reserveSoul) dispatch({ type: 'summon', player, cardId, payment: [reserveSoul, ...payment.filter((id) => id !== reserveSoul)], placement, ...qxField });
    else if (kind === 'summon' && ((mill > 0 && millMax > 0) || (nexusPay > 0 && nexusMax > 0) || useFullRed || useExPay || alt || qxNeed > 0 || sdrPicks.length > 0))
      dispatch({
        type: 'summon',
        player,
        cardId,
        payment,
        placement,
        ...(mill > 0 && millMax > 0 ? { mill: Math.min(mill, millMax) } : {}),
        ...(nexusPay > 0 && nexusMax > 0 ? { exhaustNexus: nexusPicked } : {}),
        ...(useFullRed && fullRedSrc ? { exhaustForReduction: fullRedSrc } : {}),
        ...(useExPay && exPaySrc ? { exhaustForPay: exPaySrc.cardId } : {}),
        ...(alt ? { asCost: true as const } : {}),
        ...qxField,
      });
    else dispatch({ type: kind, player, cardId, payment, placement });
  };

  const soulOptions: { id: SoulUse; label: string; show: boolean }[] = [
    { id: 'keep', label: t('เก็บไว้ใน Reserve'), show: !mustSoul },
    { id: 'pay', label: soulBonus ? t('ใช้จ่ายคอสต์ (ได้ผลเพิ่ม)') : t('ใช้จ่ายคอสต์'), show: cost > 0 },
    { id: 'place', label: t('วางบนการ์ดนี้'), show: !mustSoul && allowPlace && chosen.need > 0 },
  ];

  // มุมขวาของสนามผู้เล่น (เหมือนแผงอัญเชิญด้วยเอฟเฟกต์): ไม่บังกระดาน และไม่โดนหน้าต่างรายละเอียดการ์ด (มุมซ้าย) บังบนจอเล็ก
  const panelRef = useRef<HTMLDivElement>(null);
  const panelH = usePanelHeight(panelRef, 210);
  const panelW = useTouchZoom() > 1.5 ? PANEL_W_PHONE : PANEL_W;
  const style = fitPanel(usePanelStyle(player, panelW, panelH), panelH);
  const after =
    allowPlace && level !== undefined && level > 0 ? (def.type === 'nexus' ? `Lv${level}` : `Lv${level} · BP ${bpOf(def, placement.length - boost).toLocaleString()}`) : null;

  return (
    <div className="pointer-events-none fixed inset-y-0 left-0 right-[var(--sidebar)] z-[38]">
      <div ref={panelRef} data-tutorial="play-panel" className="hud-panel pointer-events-auto absolute flex gap-3 rounded-xl p-3" style={{ ...style, width: panelW }}>
        <div className="flex w-24 shrink-0 flex-col gap-1">
          <div className="h-34 w-24" onMouseEnter={() => hover(cardId)} onMouseLeave={() => hover(null)}>
            <CardFace def={def} level={level} />
          </div>
          {after && <div className="text-center text-[11px] font-black text-emerald-300">→ {after}</div>}
        </div>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 text-xs text-slate-200">
          <div data-panel-body className="flex min-h-0 flex-col gap-2 overflow-y-auto pb-0.5">
          <div>
            <div className="text-[11px] font-bold text-emerald-300">
              {playerLabel(player)} · {braveOnto ? t('รวมร่าง') : TITLE[kind]}
              {timing && <span className="ml-1 text-yellow-300">[{timing === 'main' ? 'Main' : 'Flash'}]</span>}
              {quickAb && <span className="ml-1 text-emerald-200">[{soulQuick ? 'Soul Quick' : intenseQuick ? t('Intense Quick: แบ่งคอร์ในแทรชวาง แล้วอัญเชิญไม่จ่ายคอสต์') : 'Quick'}]</span>}
              {fromTrash && <span className="ml-1 text-purple-300">[{t('จากแทรช')}{mustSoul ? ' · ' + t('ต้องใช้ Soul Core จ่าย') : ''}]</span>}
              {ignoreCond && <span className="ml-1 text-purple-300">[{t('ไม่สนเงื่อนไขอัญเชิญ')} · {t('ต้องใช้ Soul Core จ่าย')}]</span>}
              {tax > 0 && <span className="ml-1 text-rose-300">[{t('จ่ายเพิ่ม {n}', { n: tax })}]</span>}
            </div>
            <div className="truncate text-sm font-black text-white">{shownName(def)}</div>
            {braveOnto && <div className="truncate text-emerald-300">→ {cardName(state, braveOnto)}</div>}
            {imagineSides.length > 0 && (
              <div className="mt-1 flex gap-1">
                {(['right', 'left'] as const).map((x) => (
                  <button
                    key={x}
                    type="button"
                    data-imagine-side={x}
                    disabled={!imagineSides.includes(x)}
                    onClick={() => setBraveSide(x)}
                    className={`rounded px-2 py-0.5 text-[11px] font-bold ${braveSide === x ? 'bg-emerald-500 text-white' : 'bg-slate-700 text-slate-200 hover:bg-slate-600'} disabled:opacity-30`}
                  >
                    {x === 'right' ? t('รวมร่างขวา') : t('รวมร่างซ้าย')}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div>
            {soulQuick ? (
              <>
                {t('จ่ายด้วย')} <b className="text-rose-300">{t('Soul Core 1 ดวง')}</b> {t('จากรีเสิร์ฟ')}{!reserveSoul && <span className="text-rose-400"> {t('(ไม่มี)')}</span>}
              </>
            ) : (
              <>
                {t('คอสต์')} <b className="text-base text-rose-300">{cost}</b>
                {cost < (kind === 'accel' ? accelCostDef(def).cost : base) && <span className="text-slate-400"> {t('(ลดจาก {n})', { n: kind === 'accel' ? accelCostDef(def).cost : base })}</span>}
                {cost === base && fromTrash && base !== def.cost && <span className="text-slate-400"> {t('(คอสต์ในแทรช)')}</span>}
                <span className="ml-2 text-slate-400">{t('Reserve {n} ดวง', { n: p.reserve.length })}</span>
              </>
            )}
          </div>

          {qx && qxNeed > 0 && (
            <div data-quick-exhaust className="flex items-center gap-1.5 rounded bg-yellow-950/50 px-1.5 py-1 text-[11px] ring-1 ring-yellow-300/40">
              <span className="flex-1 text-yellow-100">
                {shownName(db.get(state.cards[qx.sources[0]!.cardId]!.cardNo))}: {t('เสื่อมสภาพ {cards} · คอสต์ −{n}', { cards: qxPicks.map((id) => shownName(db.get(state.cards[id]!.cardNo))).join(', '), n: qxCut })}
              </span>
              {qx.candidates.length > qxNeed && (
                <button type="button" onClick={() => useGame.getState().repickQuickExhaust()} className="shrink-0 rounded bg-slate-700 px-1.5 py-0.5 font-black text-slate-200 hover:bg-slate-600">
                  {t('เลือกใหม่')}
                </button>
              )}
            </div>
          )}

          {sdr && sdr.candidates.length > 0 && (
            <div data-destroy-reduce className="flex items-center gap-1.5 rounded bg-yellow-950/50 px-1.5 py-1 text-[11px] ring-1 ring-yellow-300/40">
              <span className="flex-1 text-yellow-100">
                {sdrPicks.length > 0 ? t('ทำลาย {cards} · คอสต์ −{n}', { cards: sdrPicks.map((id) => shownName(db.get(state.cards[id]!.cardNo))).join(', '), n: sdrCut }) : t('ไม่ทำลายสปิริตเพื่อลดคอสต์')}
              </span>
              <button type="button" onClick={() => useGame.getState().repickQuickExhaust()} className="shrink-0 rounded bg-slate-700 px-1.5 py-0.5 font-black text-slate-200 hover:bg-slate-600">
                {t('เลือกใหม่')}
              </button>
            </div>
          )}

          {altCost !== null && (
            <div data-as-cost className="flex flex-wrap items-center gap-1 rounded bg-rose-950/50 px-1.5 py-1 ring-1 ring-rose-400/40">
              {[false, true].map((on) => (
                <button
                  key={String(on)}
                  type="button"
                  onClick={() => {
                    setUseAlt(on);
                    // คอสต์เปลี่ยน: กลับไปเลือก Core ให้อัตโนมัติ
                    if (on !== useAlt) backToAuto();
                  }}
                  className={`rounded px-1.5 py-0.5 text-[11px] font-black transition ${on === useAlt ? 'bg-rose-400 text-slate-950' : 'bg-slate-700 text-slate-200 hover:bg-slate-600'}`}
                >
                  {on ? t('ในฐานะคอสต์ {n}', { n: altCost }) : t('คอสต์เดิม {n}', { n: def.cost })}
                </button>
              ))}
              {useAlt && <span className="text-[10px] text-rose-200">{t('เอฟเฟกต์ "จ่ายคอสต์เดิม" ไม่ทำงาน')}</span>}
            </div>
          )}

          {millMax > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[11px] text-slate-400">{t('ทิ้งเด็คลดคอสต์')}</span>
              {Array.from({ length: millMax + 1 }, (_, n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    setMill(n);
                    // คอสต์เปลี่ยน: Core ที่คลิกเลือกเองไว้ (จ่ายตามคอสต์เดิม) ไม่ตรงแล้ว = กลับไปเลือกให้อัตโนมัติ (ผู้เล่นรายงาน: เลือกทิ้ง 3 ใบแล้วกดอัญเชิญไม่ได้)
                    if (n !== mill) backToAuto();
                  }}
                  className={`rounded px-1.5 py-0.5 text-[11px] font-black transition ${n === mill ? 'bg-violet-400 text-slate-950' : 'bg-slate-700 text-slate-200 hover:bg-slate-600'}`}
                >
                  {n === 0 ? t('ไม่ทิ้ง') : n === 1 ? t('1 ใบ') : t('{n} ใบ', { n })}
                </button>
              ))}
            </div>
          )}

          {nexusMax > 0 && (
            <div className="rounded bg-sky-950/60 px-1.5 py-1 text-[11px] ring-1 ring-sky-400/40">
              <b className="text-sky-200">{t('เสื่อมสภาพเน็กซัสแทนคอสต์: {n}/{max} ใบ', { n: nexusPay, max: nexusMax })}</b>
              <span className="text-slate-400"> · {t('คลิกเน็กซัสที่เรืองแสงบนสนามเพื่อเลือก/ยกเลิก (ใบละ 1 คอสต์)')}</span>
            </div>
          )}

          {exPaySrc && (
            <div data-exhaust-pay className="flex flex-wrap items-center gap-1 rounded bg-sky-950/60 px-1.5 py-1 ring-1 ring-sky-400/40">
              <span className="text-[11px] text-sky-100">
                <b>
                  {t('เสื่อมสภาพ{name}: จ่ายคอสต์แล้วสูงสุด {n}', { name: cardName(state, exPaySrc.cardId), n: exPaySrc.amount })}
                </b>
              </span>
              {[false, true].map((on) => (
                <button
                  key={String(on)}
                  type="button"
                  onClick={() => setExPayOn(on)}
                  className={`rounded px-1.5 py-0.5 text-[11px] font-black transition ${on === exPayOn ? 'bg-sky-400 text-slate-950' : 'bg-slate-700 text-slate-200 hover:bg-slate-600'}`}
                >
                  {on ? t('ใช้') : t('ไม่ใช้')}
                </button>
              ))}
            </div>
          )}

          {fullRedSrc && (
            <div data-full-reduction className="flex flex-wrap items-center gap-1 rounded bg-sky-950/60 px-1.5 py-1 ring-1 ring-sky-400/40">
              <span className="text-[11px] text-sky-100">
                <b>{t('เสื่อมสภาพ{name}: ลดคอสต์ครบ', { name: shownName(db.get(state.cards[fullRedSrc]!.cardNo)) })}</b>
                {fullRedSave > 0 && <span className="text-sky-300"> {t('(คอสต์ −{n})', { n: fullRedSave })}</span>}
              </span>
              {[false, true].map((on) => (
                <button
                  key={String(on)}
                  type="button"
                  onClick={() => setFullRed(on)}
                  className={`rounded px-1.5 py-0.5 text-[11px] font-black transition ${on === fullRed ? 'bg-sky-400 text-slate-950' : 'bg-slate-700 text-slate-200 hover:bg-slate-600'}`}
                >
                  {on ? t('ใช้') : t('ไม่ใช้')}
                </button>
              ))}
            </div>
          )}

          {!manual && allowPlace && (
            <div className="flex flex-wrap gap-1">
              {levelChoices.map((l, i) => (
                <button
                  key={l.level}
                  type="button"
                  disabled={!affordable(l.need)}
                  onClick={() => setPick(i)}
                  title={t('วาง Core {n} ดวง', { n: l.need }) + (l.bp !== undefined ? ` · BP ${l.bp.toLocaleString()}` : '')}
                  className={`rounded px-1.5 py-0.5 text-[11px] font-black transition disabled:opacity-30 ${i === pick ? 'bg-emerald-400 text-slate-950' : 'bg-slate-700 text-slate-200 hover:bg-slate-600'}`}
                >
                  Lv{l.level} · {l.need}
                </button>
              ))}
            </div>
          )}

          {!manual && soul && (
            <div className="flex flex-wrap items-center gap-1">
              <Core coreId={soul} size="sm" noFlip />
              {soulOptions
                .filter((o) => o.show)
                .map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setSoulUse(o.id)}
                    className={`rounded px-1.5 py-0.5 text-[11px] font-bold transition ${soulUse === o.id ? 'bg-rose-400 text-slate-950' : 'bg-slate-700 text-slate-200 hover:bg-slate-600'}`}
                  >
                    {o.label}
                  </button>
                ))}
            </div>
          )}

          {manual ? (
            <div>
              <span className={manualPay.length === cost ? 'font-bold text-rose-300' : 'text-rose-400'}>
                {t('จ่าย {n}/{cost}', { n: manualPay.length, cost })}
              </span>
              {allowPlace && (
                <span className={`ml-2 ${manualPlace.length >= needLv1 ? 'font-bold text-emerald-300' : 'text-emerald-500'}`}>
                  {t('วาง {n} (Lv1 ต้อง {need})', { n: manualPlace.length, need: needLv1 })}
                </span>
              )}
            </div>
          ) : (
            !auto.ok && (
              <div className="font-bold text-rose-300">
                {t('Core ไม่พอ (ขาด {n} ดวง): เลือก Lv ต่ำลง', { n: Math.max(0, cost + chosen.need - normal.length - (soul ? 1 : 0)) })}
                {nexusMax > nexusPay ? ' / ' + t('คลิกเน็กซัสที่เรืองแสงเพื่อจ่ายแทน') : ''}
              </div>
            )
          )}
          {boost > 0 && (
            <div className="font-bold text-amber-300">
              {t('Lv คอสต์ +{boost} ({sources}): ต้องวาง Core อย่างน้อย {n} ดวงถึงจะเป็น Lv1', { boost, sources: sourceNames(levelBoostSources(state, db, cardId)), n: needLv1 })}
            </div>
          )}
          {costNotes.map((n) => (
            <div key={n} className="font-bold text-amber-300">
              {n}
            </div>
          ))}
          {depletingNow.length > 0 && <div className="font-bold text-rose-300">{t('{cards} จะสูญสลาย', { cards: depletingNow.map((id) => cardName(state, id)).join(', ') })}</div>}
          <div className="text-slate-400">
            {t('คลิก Core บนกระดานเพื่อปรับ:')} {t('ว่าง')} → <span className="text-rose-300">{t('จ่าย')}</span>
            {allowPlace && (
              <>
                {' '}
                → <span className="text-emerald-300">{t('วาง')}</span>
              </>
            )}{' '}
            → {t('ว่าง')}
            {quickAb && fieldPool.length === 0 ? ' · ' + t('[Quick] ใช้ได้เฉพาะ Core ใน Reserve') : ''}
          </div>

          </div>
          <div data-panel-actions className="mt-auto flex shrink-0 items-center gap-1.5">
            {manual && (
              <button type="button" onClick={backToAuto} className={`${BTN.ghost} !px-2 !py-1 text-xs`}>
                {t('อัตโนมัติ')}
              </button>
            )}
            <span className="flex-1" />
            {soulPayCore && (
              <button type="button" onClick={() => dispatch({ type: 'useMagic', player, cardId, payment: [soulPayCore], timing })} className={`${BTN.secondary} !px-3 !py-1 text-xs`} title={t('จ่ายคอสต์ทั้งหมดด้วยโซลคอร์ 1 เม็ด')}>
                {t('จ่ายด้วยโซลคอร์ 1 เม็ด')}
              </button>
            )}
            <button type="button" onClick={closePlay} className={`${BTN.secondary} !px-3 !py-1 text-xs`}>
              {t('ยกเลิก')}
            </button>
            <button type="button" disabled={!ok || (soulQuick && !reserveSoul)} onClick={confirm} className={`${accelFree ? `${BTN.secondary.replace('btn-steel', 'btn-accel')} shrink-0 whitespace-nowrap font-bold !px-2` : `${BTN.primary} !px-3`} !py-1 text-xs`}>
              {!ok && manual && manualPay.length !== cost
                ? t('จ่ายให้ครบ {cost} ({n})', { cost, n: manualPay.length })
                : !ok && manual && allowPlace && manualPlace.length < needLv1
                  ? t('วางให้ถึง {n}', { n: needLv1 })
                  : !ok && !manual
                    ? t('Core ไม่พอ')
                    : braveOnto
                      ? t('รวมร่าง')
                      : accelFree
                        ? `${TITLE[kind]} · ${t('จ่าย {n}', { n: cost })}`
                        : TITLE[kind]}
            </button>
            {/* BS28 ฮะนุมาริน: ใช้ Accel โดยไม่จ่ายคอสต์ แล้วอัญเชิญการ์ดนี้แทนการวางนอกมือ (ผู้เล่นรายงาน 86.10.2: เปิดแผงนี้จากการลาก/คลิกเดียวแล้วไม่มีทางเลือกแบบฟรี = จ่ายคอสต์แล้ววางนอกมือ) */}
            {accelFree && (
              <button type="button" data-accel-free onClick={() => dispatch({ type: 'accel', player, cardId, payment: [], free: true })} className={`${BTN.secondary.replace('btn-steel', 'btn-free')} shrink-0 whitespace-nowrap font-bold !px-2 !py-1 text-xs`} title={t('ใช้ Accel ฟรี แล้วอัญเชิญ ({name})', { name: cardName(state, accelFree.cardId) })}>
                {t('ใช้ฟรี แล้วอัญเชิญ')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

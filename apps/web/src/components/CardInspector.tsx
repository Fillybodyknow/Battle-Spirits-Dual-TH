import { FoilLayer } from '../screens/shared';
import { isEn, t } from '../i18n';
import { cardName, effectText, familyName } from '../i18n/cards';
import { rarityOf, type CardDef, type SymbolColor, type TextEffect } from '@bs/cards';
import { baseCost, bpOf, braveBpFor, cardLevel, currentBp, imagineSide, isImagine, levelDef, payableCost, type GameState } from '@bs/engine';
import { cardArt, GEM_IMG, IMG, REDUCE_IMG } from '../assets';
import { braveBanner, braveText, COLOR_BG, COLOR_LABEL, RARITY_BADGE, TYPE_LABEL, playerLabel } from '../format';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { actingPlayer, db, useGame, hiddenFrom, peekShown, resolvingEffect } from '../store';
import { facedCard, isMasked } from '../logFaces';
import { CardBack, CardFace } from './CardFace';
import { CoreRow } from './Core';
import { CardSheet } from './CardSheet';
import { create } from 'zustand';
import { useLastInputTouch, useTouchInspected } from '../touch';

type Place = 'hand' | 'field' | 'trash' | 'burst' | 'deck' | 'advent' | 'other';

function whereIs(s: GameState, cardId: string): Place {
  const p = s.players[s.cards[cardId]!.owner];
  if (p.hand.includes(cardId)) return 'hand';
  if (p.field.includes(cardId)) return 'field';
  if (p.trashCards.includes(cardId)) return 'trash';
  if (p.burst === cardId) return 'burst';
  if (p.deck.includes(cardId)) return 'deck';
  // BS30: การ์ดต้น Advent (อยู่ใต้สปิริตที่ Advent)
  if (p.field.some((id) => s.cards[id]!.advented?.includes(cardId))) return 'advent';
  return 'other';
}

const PLACE_LABEL: Record<Place, string> = {
  hand: t('บนมือ'),
  field: t('บนสนาม'),
  trash: t('ใน Trash'),
  burst: t('เซ็ทเป็น Burst'),
  deck: t('แสดงจากเด็ค'),
  advent: t('การ์ดต้น Advent (อยู่ใต้การ์ดบนสนาม)'),
  other: t('กำลังประมวลผล'),
};

const TYPE_ICON: Record<CardDef['type'], string> = { spirit: 'S', ultimate: 'U', brave: 'B', nexus: 'N', magic: 'M' };
const TIMING_LABEL = { main: 'Main', flash: 'Flash', burst: 'Burst' } as const;

const GEM_TH: Record<string, string> = { แดง: 'red', ม่วง: 'purple', เขียว: 'green', ขาว: 'white', เหลือง: 'yellow', ฟ้า: 'blue' };
/** รูปเจ็มในบรรทัดข้อความ (สูงเท่าตัวอักษร) */
function InlineGem({ color }: { color: string }) {
  const src = GEM_IMG[color];
  return src ? <img src={src} alt={t('เจ็ม{color}', { color: GEM_TH[color] ? COLOR_LABEL[GEM_TH[color] as SymbolColor] : color })} draggable={false} className="mx-px inline-block h-[1.15em] w-auto -translate-y-px align-middle" /> : null;
}

/**
 * ข้อความอังกฤษ (ไม่มีอักษรไทยเลย): ตัวแยกหัวบรรทัดลองรูปแบบอังกฤษตาม docs/plans/i18n-english/style-guide.md ข้อ 2
 * ข้อความไทยมีอักษรไทยเสมอ = ใช้ตัวแยกไทยเดิมอย่างเดียว (ผลเหมือนเดิมทุกตัวอักษร)
 */
const enText = (s: string) => !/[฀-๿]/.test(s);

/** บรรทัดเอฟเฟกต์ที่ i สำหรับแสดงผล: เลือก EN + มีคำแปล = ข้อความอังกฤษ (ช่องอื่นเหมือนเดิม) */
export function shownEffect(def: CardDef, e: TextEffect, i: number): TextEffect {
  if (!isEn) return e;
  const text = effectText(def, i, e.text);
  return text === e.text ? e : { ...e, text };
}

/** แยกข้อความเบิร์ส: "[Soul Burst]: หลังจากเราเสียไลฟ์: เอฟเฟกต์" → { soul, cond, rest } · ไม่มีเงื่อนไข = null */
export function splitBurst(text: string): { soul: boolean; cond: string; rest: string } | null {
  const soul = /^\[Soul Burst\]:\s*/.exec(text);
  const body = soul ? text.slice(soul[0].length) : text;
  const m = /^((?:หลังจาก|เมื่อ)[^:]*?):\s*([\s\S]*)$/.exec(body);
  if (m) return { soul: !!soul, cond: m[1]!.trim(), rest: m[2]! };
  if (!enText(text)) return null;
  // อังกฤษ: "[Soul Burst] After you lose Life: …" (มี/ไม่มี ":" หลัง [Soul Burst] · เผื่อขึ้นต้นด้วย "Burst:")
  const en = /^(?:Burst:\s*)?(\[Soul Burst\]:?\s*)?((?:After|When)\b[^:]*?):\s*([\s\S]*)$/.exec(text);
  return en ? { soul: !!en[1], cond: en[2]!.trim(), rest: en[3]! } : null;
}

/** ตราโล่ของความสามารถอัลติเมท (ขอบทอง พื้นแดง ตัวอักษรทอง): U = U Trigger / U Hand / U Draw Blade · W = Double U Trigger */
function UEmblem({ letter }: { letter: string }) {
  return (
    <svg viewBox="0 0 24 26" className="relative z-[1] -mr-1.5 h-[22px] w-[20px] shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]" aria-hidden>
      <defs>
        <linearGradient id="u-rim" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="55%" stopColor="#d97706" />
          <stop offset="100%" stopColor="#78350f" />
        </linearGradient>
        <linearGradient id="u-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ef4444" />
          <stop offset="100%" stopColor="#7f1d1d" />
        </linearGradient>
      </defs>
      <path d="M2 2h20v12c0 5.5-4.5 9-10 11C6.5 23 2 19.5 2 14z" fill="url(#u-rim)" />
      <path d="M4.5 4.5h15v9.5c0 4-3.3 6.8-7.5 8.4-4.2-1.6-7.5-4.4-7.5-8.4z" fill="url(#u-fill)" />
      <text x="12" y="17.2" textAnchor="middle" fontSize="13" fontWeight="900" fill="#fde047" stroke="#78350f" strokeWidth="0.6" fontFamily="Arial Black, Arial, sans-serif">
        {letter}
      </text>
    </svg>
  );
}

const ULT_COLORS = '(?:แดง|ม่วง|เขียว|ขาว|เหลือง|ฟ้า)';
const ULT_RE = new RegExp(`^(Triple U Trigger|Double U Trigger|U Trigger|U Draw Blade|U Hand)((?: : ${ULT_COLORS}(?:/${ULT_COLORS})*)?)\\s*([\\s\\S]*)$`);
const ULT_COLORS_EN = '(?:Red|Purple|Green|White|Yellow|Blue)';
const ULT_RE_EN = new RegExp(`^(Triple U Trigger|Double U Trigger|U Trigger|U Draw Blade|U Hand)((?: ?: ?${ULT_COLORS_EN}(?:/${ULT_COLORS_EN})*)?)\\s*([\\s\\S]*)$`);

/** แยกบรรทัดที่ขึ้นต้นด้วยความสามารถอัลติเมท: ชื่อ (+ สี) · จังหวะ (ข้อความก่อน ":" แรก) · เอฟเฟกต์ */
export function splitUltimate(text: string): { name: string; letter: string; timing: string | null; rest: string } | null {
  const en = enText(text);
  const m = (en ? ULT_RE_EN : ULT_RE).exec(text);
  if (!m) return null;
  const name = m[1]! + (m[2] ?? '');
  const letter = m[1] === 'Triple U Trigger' ? 'T' : m[1] === 'Double U Trigger' ? 'W' : 'U';
  const body = m[3] ?? '';
  // U Hand ไม่มีจังหวะ · ที่เหลือ = "เมื่ออัลติเมทนี้โจมตี: เอฟเฟกต์" (อังกฤษ = "(When Attacking): …" / "[Your Attack Step]: …")
  const t = m[1] === 'U Hand' ? null : en ? /^[([]([^)\]]+)[)\]]\s*:?\s*([\s\S]*)$/.exec(body) : /^((?:เมื่อ|แอทแท็คสเต็ป)[^:]*?):\s*([\s\S]*)$/.exec(body);
  return { name, letter, timing: t ? t[1]!.trim() : null, rest: t ? t[2]! : body };
}

/**
 * เว้นบรรทัดแบบการ์ดจริง (เจ้าของโปรเจกต์ส่งภาพ 86.11.0): "Critical Hit :" / "Double Hit :" / "Triple Hit :" ขึ้นบรรทัดใหม่
 * คำอธิบายท้ายบรรทัด "(U Trigger : …)" / "(Double / Triple / XU Trigger : …)" = บรรทัดของตัวเอง ตัวเล็กจาง
 * Rush / Six Heaven Rush: "Rush : เงื่อนไข <เจ็ม>" ขึ้นบรรทัดใหม่เป็นแถบดำ · คำอธิบาย "(เมื่อมีเจ็ม…ทำงาน)" บรรทัดเล็กจาง · แต่ละขั้น "(เจ็ม…): …" บรรทัดใหม่
 */
const HIT_BREAK = /(?<=[.)]\s*)(?=(?:Critical|Double|Triple) Hit\s*:|(?:Six Heaven )?Rush\s*:\s*เงื่อนไข|\(เจ็ม[^()]*\)\s*:)/;
const RUSH_HEAD = /^((?:Six Heaven )?Rush\s*:\s*เงื่อนไข\s*<[^>]+>(?:\s*(?:\/|หรือ)\s*<[^>]+>)*)\s*(\(เมื่อมี[^()]*\))?\s*/;

/** แถว Rush: แถบดำ "Rush : เงื่อนไข <เจ็ม>" + คำอธิบายเล็กจาง (ตามการ์ดจริง 連鎖：条件《…シンボル》) */
function RushLine({ text }: { text: string }) {
  const m = RUSH_HEAD.exec(text);
  if (!m) return <AbilityTextLine text={text} />;
  const rest = text.slice(m[0].length).trim();
  return (
    <>
      <span data-rush-head className="inline-block rounded-sm bg-black px-2 py-px font-black text-white ring-1 ring-white/25">
        <EffectText text={m[1]!} />
      </span>
      {m[2] && <span className="mt-0.5 block text-[0.85em] leading-snug text-slate-400">{m[2]}</span>}
      {rest && <span className="mt-0.5 block"><AbilityTextLine text={rest} /></span>}
    </>
  );
}
const U_NOTE = /\s*(\((?:Triple |Double |X)?U ?Trigger\s*:[^()]*(?:\([^()]*\)[^()]*)*\))\s*$/;
export function AbilityText({ text }: { text: string }) {
  const note = U_NOTE.exec(text);
  const main = note ? text.slice(0, note.index) : text;
  const parts = main.split(HIT_BREAK);
  if (parts.length === 1 && !note) return RUSH_HEAD.test(text) ? <RushLine text={text} /> : <AbilityTextLine text={text} />;
  return (
    <>
      {parts.map((p, i) => (
        <span key={i} className={i ? 'mt-1 block' : 'block'}>
          {RUSH_HEAD.test(p.trim()) ? <RushLine text={p.trim()} /> : <AbilityTextLine text={p.trim()} />}
        </span>
      ))}
      {note && <span className="mt-1 block text-[0.85em] leading-snug text-slate-400"><EffectText text={note[1]!} /></span>}
    </>
  );
}

/** ข้อความเอฟเฟกต์ 1 ช่วง · บรรทัดที่ขึ้นต้นด้วยความสามารถอัลติเมท = ป้ายแบบการ์ดจริง (ตามภาพที่เจ้าของโปรเจกต์ส่งมา) */
function AbilityTextLine({ text }: { text: string }) {
  // XU Trigger กลางบรรทัด ("…ทำ XU Trigger. XU Trigger : เมื่อ XU Trigger ฮิต, …") = ขึ้นป้ายใหม่แบบการ์ดจริง
  // (ข้อความอธิบายท้ายบรรทัด "(U Trigger / XU Trigger : …)" ไม่นับ: ต้องตามหลัง ". ")
  const en = enText(text);
  const [head, ...xus] = text.split(en ? /(?<=\. )XU Trigger ?: / : /(?<=\. )XU Trigger : /);
  const u = splitUltimate(head!);
  if (!u && !xus.length) return <EffectText text={text} />;
  return (
    <>
      {u ? (
        <>
          <UltBanner letter={u.letter} name={u.name} timing={u.timing} />
          <EffectText text={u.rest} />
        </>
      ) : (
        <EffectText text={head!} />
      )}
      {xus.map((x, i) => {
        const t = (en ? /^(When\b[^,]*?),\s*([\s\S]*)$/ : /^(เมื่อ[^,]*?),\s*([\s\S]*)$/).exec(x);
        return (
          <span key={i} className="mt-1.5 block">
            <UltBanner letter="X" name="XU Trigger" timing={t ? t[1]!.trim() : null} />
            <EffectText text={t ? t[2]! : x} />
          </span>
        );
      })}
    </>
  );
}

/**
 * จังหวะของเอฟเฟกต์ที่ขึ้นต้นข้อความ ("เทิร์นของเรา:" / "แอทแท็คสเต็ปของคู่แข่ง:" / "เมื่อสปิริตนี้ถูกอัญเชิญ:" ฯลฯ) → ย้ายไปเป็นป้าย [ ] ถัดจากป้ายเลเวล
 * แบบ 『…』 บนการ์ดจริง (เจ้าของโปรเจกต์ขอ 86.10.4) · รองรับคำนำหน้าโซน ("การ์ดสปิริตนี้ในมือ:" = คงไว้ในข้อความ) / คีย์เวิร์ดหน้าจังหวะ ("Seal เมื่อ…:") / "Flash " หน้าจังหวะ
 * ข้อความภาษาอังกฤษ / ไม่ขึ้นต้นด้วยจังหวะ = null (แสดงแบบเดิม)
 */
const ZONE_RE = /^([^:.]{2,40}?(?:ในมือ|บนมือ|ในแทรช|นอกมือ|ที่เซ็ทอยู่)|ระหว่าง ?Seal|ขณะรวมร่าง)\s*:\s*/;
const TIMING_RE = /^((?:\[[^\]]{2,12}\]\s*)?(?:[A-Z][\w-]*(?:\s[A-Z][\w-]*)?(?:\s*:\s*[^:]{1,25}?)?\s+){0,2}?)(Flash\s+)?((?:แอทแท็ค|เมน|เอนด์|ดรอว์|รีเฟรช|คอร์|สตาร์ท)สเต็ปของ(?:เรา|คู่แข่ง|ผู้เล่นทุกคน)|เทิร์นของ(?:เรา|คู่แข่ง)|เมื่อ[^:.,]{2,60}?)\s*:\s*/;
export type TimingSplit = { keyword: string; flash: boolean; timings: string[]; body: string };
export function timingSplit(text: string): TimingSplit | null {
  let zone = '';
  let rest = text;
  const z = ZONE_RE.exec(rest);
  if (z && TIMING_RE.test(rest.slice(z[0].length))) {
    zone = rest.slice(0, z[0].length);
    rest = rest.slice(z[0].length);
  }
  const out: TimingSplit = { keyword: '', flash: false, timings: [], body: '' };
  for (let i = 0; i < 2; i++) {
    const m = TIMING_RE.exec(rest);
    if (!m || (i > 0 && (m[1] || m[2]))) break;
    if (i === 0) {
      // "Flash Thunder Soar เมื่อ…" = ป้าย Flash + ชื่อความสามารถ (Flash ไม่ใช่ส่วนของชื่อ)
      const kw = m[1]!.trim();
      out.flash = !!m[2] || /^Flash\b/.test(kw);
      out.keyword = kw.replace(/^Flash\s*/, '');
    }
    out.timings.push(m[3]!.trim());
    rest = rest.slice(m[0].length);
  }
  if (out.timings.length === 0) return null;
  out.body = zone + rest;
  return out;
}

/** ป้ายจังหวะ [ ] ถัดจากป้ายเลเวล (+ คีย์เวิร์ดหน้าจังหวะ / Flash ที่ไม่มีป้าย Flash อยู่แล้ว) */
export function TimingChips({ ts, flashShown }: { ts: TimingSplit; flashShown: boolean }) {
  return (
    <>
      {ts.flash && !flashShown && <span className="rounded bg-indigo-600 px-1 text-[10px] font-bold text-white">Flash</span>}
      {/* ชื่อความสามารถหน้าจังหวะ: แสดงแบบเดียวกับในข้อความ (กล่องดำ / ป้าย Seal / [รวมร่าง]) */}
      {ts.keyword && (
        <span className="font-black text-white">
          <EffectText text={ts.keyword} />
        </span>
      )}
      {ts.timings.map((x) => (
        <span key={x} data-timing-chip className="rounded bg-black/40 px-1.5 text-[11px] leading-snug font-bold text-amber-100 ring-1 ring-amber-300/40">
          [{x}]
        </span>
      ))}
    </>
  );
}

/** หัวบรรทัดความสามารถอัลติเมทที่มีจังหวะ (U Trigger ฯลฯ): ชื่อจาก TimingSplit.keyword · ไม่ใช่ = null */
export function ultOf(ts: TimingSplit | null): { letter: string; top: string; bottom: string; colors: string } | null {
  if (!ts) return null;
  const m = /^(XU Trigger|Triple U Trigger|Double U Trigger|U Trigger|U Draw Blade)((?:\s*:\s*.+)?)$/.exec(ts.keyword);
  if (!m) return null;
  // ภาษาอังกฤษตายตัวทั้งสองภาษา (เจ้าของโปรเจกต์ขอ 86.11.0 · แบบ "アルティメット / トリガー" บนการ์ด)
  const [top, bottom] = m[1] === 'Triple U Trigger' ? ['TRIPLE ULTIMATE', 'TRIGGER'] : m[1] === 'Double U Trigger' ? ['DOUBLE ULTIMATE', 'TRIGGER'] : m[1] === 'XU Trigger' ? ['X ULTIMATE', 'TRIGGER'] : m[1] === 'U Draw Blade' ? ['ULTIMATE', 'DRAW BLADE'] : ['ULTIMATE', 'TRIGGER'];
  return { letter: m[1] === 'Triple U Trigger' ? 'T' : m[1] === 'Double U Trigger' ? 'W' : m[1] === 'XU Trigger' ? 'X' : 'U', top, bottom, colors: (m[2] ?? '').replace(/^\s*:\s*/, '') };
}

/**
 * ป้าย U Trigger แบบบนการ์ดจริง (เจ้าของโปรเจกต์ส่งภาพ 86.11.0 · "แค่ป้าย U Trigger"): ช่องตัดเฉียง พื้นดำไล่แดง
 * ตัว U เหลืองทองขอบดำ + "อัลติเมท" ขาวเล็ก / "ทริกเกอร์" เหลืองใหญ่ขอบดำ · เลเวลและจังหวะยังเป็นป้ายแบบเดิมถัดไป
 */
export function UltBadge({ u }: { u: NonNullable<ReturnType<typeof ultOf>> }) {
  const ink = (w: number) => `-${w}px -${w}px 0 #000, ${w}px -${w}px 0 #000, -${w}px ${w}px 0 #000, ${w}px ${w}px 0 #000, 0 ${w}px 0 #000, 0 -${w}px 0 #000, ${w}px 0 0 #000, -${w}px 0 0 #000`;
  const cut = 'polygon(0 0, 100% 0, calc(100% - 9px) 100%, 0 100%)';
  return (
    <span data-ult-badge className="inline-flex shrink-0 bg-black p-[2px] drop-shadow-[0_1px_2px_rgba(0,0,0,0.7)]" style={{ clipPath: cut }} title={u.colors ? `${u.top}${u.bottom} : ${u.colors}` : undefined}>
      <span className="flex items-center gap-1 bg-[linear-gradient(100deg,#000_0%,#1a0303_30%,#7f1d1d_62%,#dc2626_100%)] py-px pr-4 pl-1" style={{ clipPath: cut }}>
        <span className="py-px pr-1 pl-0.5 text-[24px] leading-none font-black italic" style={{ backgroundImage: 'linear-gradient(180deg,#fffbeb 0%,#fde047 40%,#eab308 75%,#a16207 100%)', WebkitBackgroundClip: 'text', backgroundClip: 'text', WebkitTextFillColor: 'transparent', filter: 'drop-shadow(1.5px 0 0 #000) drop-shadow(-1.5px 0 0 #000) drop-shadow(0 1.5px 0 #000) drop-shadow(0 -1.5px 0 #000)' }}>
          {u.letter}
        </span>
        <span className="flex flex-col leading-[1.05]">
          <span className="text-[8px] font-black tracking-wide text-white" style={{ textShadow: ink(0.6) }}>
            {u.top}
          </span>
          <span className="text-[14px] font-black tracking-wide text-yellow-300 italic" style={{ textShadow: ink(1) }}>
            {u.bottom}
          </span>
        </span>
      </span>
    </span>
  );
}

/** ป้ายความสามารถอัลติเมท: ตรา + ป้ายเอียงแดง-ดำตัวเหลือง + แถบจังหวะทองไล่ไปดำ (ตามการ์ดจริง) */
function UltBanner({ letter, name, timing }: { letter: string; name: string; timing: string | null }) {
  return (
    <span className="mb-1 flex w-fit max-w-full flex-wrap items-center">
      <UEmblem letter={letter} />
      <span className="-skew-x-12 bg-[linear-gradient(90deg,#b91c1c_0%,#7f1d1d_55%,#1c0606_100%)] py-0.5 pr-2 pl-2.5 shadow-[0_1px_3px_rgba(0,0,0,0.7)]">
        <span className="inline-block skew-x-12 text-[12px] leading-snug font-black whitespace-nowrap text-yellow-300 [text-shadow:0_1px_1px_rgba(0,0,0,0.9)]">{name}</span>
      </span>
      {timing && (
        <span className="ml-0.5 rounded-r-sm bg-[linear-gradient(90deg,#c9a227_0%,#7a5a12_18%,#1a1204_45%,#000_75%)] px-2 py-0.5 text-[12px] leading-snug font-bold text-white ring-1 ring-amber-300/60 [text-shadow:0_1px_2px_rgba(0,0,0,0.9)]">
          『{timing}』
        </span>
      )}
    </span>
  );
}

/**
 * ป้ายเงื่อนไขรวมร่างแบบบนการ์ดจริง: แถบเอียงดำ-แดง-ดำ มีขีดเฉียงสองข้าง "เงื่อนไขรวมร่าง : …"
 * ตัวหนังสือขาว = รวมร่างกับสปิริต · สีทอง = มีเงื่อนไขรวมร่างกับอัลติเมท (ตามภาพการ์ดจริงที่เจ้าของโปรเจกต์ส่งมา)
 */
export function BraveBanner({ def, side, wide }: { def: CardDef; side?: 'right' | 'left'; /** หน้าขยายการ์ด: ป้ายอยู่กลาง เส้นแดงยาวต่อไปถึงลูกศรแบบการ์ดจริง */ wide?: boolean }) {
  const bc = def.braveCondition;
  const b = side === 'left' && bc?.left ? braveBanner({ minCost: bc.left.minCost, maxCost: bc.left.maxCost, families: bc.left.families }) : braveBanner(bc);
  if (!b) return null;
  const slash = <span className="w-[3px] shrink-0 -skew-x-[20deg] bg-red-500" />;
  // อิมาจินเบรฟ: ลูกศรทองชี้ไปฝั่งที่รวมร่าง (ขวา = ท้ายป้าย · ซ้าย = หน้าป้าย) แบบการ์ดจริง
  const arrow = (dir: 'right' | 'left') => (
    <svg viewBox="0 0 40 24" className="h-6 w-9 shrink-0 self-center" aria-hidden="true" data-imagine-arrow={dir}>
      <g transform={dir === 'left' ? 'translate(40 0) scale(-1 1)' : undefined}>
        <rect x="0" y="9.5" width="26" height="5" fill="#fde68a" stroke="#7c2d12" strokeWidth="0.8" />
        <path d="M24 2 L39 12 L24 22 Z" fill="#facc15" stroke="#7c2d12" strokeWidth="1.2" strokeLinejoin="round" />
      </g>
    </svg>
  );
  const line = <span className="h-[5px] w-16 shrink-0 self-center border-y border-amber-200/80 bg-red-600" />;
  const label = side === 'right' ? t('เงื่อนไขรวมร่างขวา') : side === 'left' ? t('เงื่อนไขรวมร่างซ้าย') : t('เงื่อนไขรวมร่าง');
  return (
    <span className={`mb-1 flex min-h-6 w-fit max-w-full items-stretch gap-[3px] ${wide && side === 'right' ? 'ml-[106px]' : ''}`} data-brave-banner={b.ultimate ? 'ultimate' : 'spirit'}>
      {side === 'left' && arrow('left')}
      {wide && side === 'left' && line}
      {slash}
      {slash}
      <span className="flex min-w-0 -skew-x-[20deg] items-center bg-[linear-gradient(90deg,#120203_0%,#9f0b12_18%,#d0121b_50%,#9f0b12_82%,#120203_100%)] px-3 py-0.5 shadow-[0_1px_4px_rgba(0,0,0,0.6)]">
        <span
          className={`inline-block skew-x-[20deg] text-[13px] leading-snug font-black [text-shadow:0_1px_2px_rgba(0,0,0,0.9)] ${b.ultimate ? 'text-yellow-300' : 'text-white'}`}
        >
          {label} : {b.text}
        </span>
      </span>
      {slash}
      {slash}
      {wide && side === 'right' && line}
      {side === 'right' && arrow('right')}
    </span>
  );
}

/** ป้ายเงื่อนไขรวมร่าง + เอฟเฟกต์ติดตัวที่ให้ผู้รวมร่าง (การ์ดเบรฟ) */
export function BraveSection({ def, className = '' }: { def: CardDef; className?: string }) {
  const bt = braveText(def.braveCondition);
  if (!bt) return null;
  const bc = def.braveCondition!;
  if (bc.imagine) {
    // อิมาจินเบรฟ (กติกา 17): เงื่อนไขขวา / ซ้าย แยกป้าย พร้อมลูกศรชี้ฝั่ง (แบบการ์ดจริง)
    const bpL = bc.left?.bp ?? bc.bp;
    const bonus = bc.bp && bpL && bc.bp === bpL ? t('ผู้รวมร่าง BP +{bp}', { bp: bc.bp.toLocaleString() }) : [bc.bp ? t('ขวา BP +{bp}', { bp: bc.bp.toLocaleString() }) : null, bpL ? t('ซ้าย BP +{bp}', { bp: bpL.toLocaleString() }) : null].filter(Boolean).join(' · ');
    return (
      <div className={className}>
        <BraveBanner def={def} side="right" />
        {bc.left && <BraveBanner def={def} side="left" />}
        {bonus && <p className="text-[15px] leading-relaxed text-sky-200">{t('เอฟเฟกต์ติดตัวที่ให้ผู้รวมร่าง:')} {bonus}</p>}
      </div>
    );
  }
  return (
    <div className={className}>
      <BraveBanner def={def} />
      {bt.bonus && <p className="text-[15px] leading-relaxed text-sky-200">{t('เอฟเฟกต์ติดตัวที่ให้ผู้รวมร่าง:')} {bt.bonus}</p>}
    </div>
  );
}

/** ป้ายฝั่งของอิมาจินเบรฟ (ขวา = เขียว · ซ้าย = ม่วง ใช้ทั้งแผงรายละเอียดและบนสนาม) */
export const SIDE_TONE = { right: 'bg-emerald-600', left: 'bg-violet-600' } as const;
export const sideLabel = (side: 'right' | 'left') => (side === 'right' ? t('ขวา ▶') : t('◀ ซ้าย'));

/**
 * อิมาจินเบรฟ: กล่องของแต่ละฝั่ง = เงื่อนไข + BP ที่ให้ + เอฟเฟกต์ [รวมร่างขวา/ซ้าย] + ผู้รวมร่างฝั่งนั้นบนสนาม (เจ้าของโปรเจกต์เลือกแบบ 86.10.0 · ผู้เล่นสับสนว่าฝั่งไหนได้อะไร)
 * hostId: undefined = ไม่ได้อยู่บนสนาม (ไม่แสดงแถวผู้รวมร่าง) · null = ฝั่งนี้ยังว่าง (จางลง)
 */
function ImagineSideBox({ def, side, hostId, children }: { def: CardDef; side: 'right' | 'left'; hostId: string | null | undefined; children: React.ReactNode }) {
  const state = useGame((s) => s.state);
  const bc = def.braveCondition!;
  const bp = side === 'left' ? (bc.left?.bp ?? bc.bp) : bc.bp;
  const host = hostId ? state.cards[hostId] : undefined;
  return (
    <div data-imagine-side-box={side} className={`rounded-lg border px-2 py-1.5 ${side === 'right' ? 'border-emerald-400/50 bg-emerald-500/[0.06]' : 'border-violet-400/50 bg-violet-500/[0.06]'} ${hostId === null ? 'opacity-60' : ''}`}>
      <div className="mb-1 flex flex-wrap items-center gap-1.5 text-xs font-bold">
        <span className={`rounded px-1.5 py-0.5 text-white shadow ${SIDE_TONE[side]}`}>{sideLabel(side)}</span>
        {hostId === null && <span className="text-slate-400">{t('ยังไม่มีผู้รวมร่าง')}</span>}
        {host && (
          <button type="button" onClick={() => useGame.setState({ pinned: host.id })} className="min-w-0 truncate rounded px-1 text-left text-sky-200 underline decoration-sky-400/40 underline-offset-2 hover:text-white" title={t('ดูการ์ดผู้รวมร่าง')}>
            {t('ผู้รวมร่าง: {name}', { name: cardName(db.get(host.cardNo)) })}
          </button>
        )}
      </div>
      <BraveBanner def={def} side={side} />
      {bp ? <p className="text-[15px] leading-relaxed text-sky-200">{t('ผู้รวมร่าง BP +{bp}', { bp: bp.toLocaleString() })}</p> : null}
      <div className="mt-1.5 flex flex-col gap-2.5">{children}</div>
    </div>
  );
}

/**
 * แผงรายละเอียดของการ์ดบนสนามที่มีเบรฟรวมร่างอยู่: "ได้รับจากเบรฟ" = BP + เอฟเฟกต์ [รวมร่าง] ที่ได้ (อิมาจิน = เฉพาะฝั่งที่ตัวนี้อยู่)
 * แตะชื่อเบรฟ = ดูการ์ดเบรฟ (เจ้าของโปรเจกต์เลือกแบบ 86.10.0)
 */
function GrantedFromBraves({ hostId }: { hostId: string }) {
  const state = useGame((s) => s.state);
  const host = state.cards[hostId];
  if (!host || host.braves.length === 0) return null;
  return (
    <div className="mt-2.5 flex flex-col gap-2">
      {host.braves.map((b) => {
        const bc = state.cards[b];
        if (!bc) return null;
        const bdef = db.get(bc.cardNo);
        const side = isImagine(bdef) ? imagineSide(state, b, hostId) : undefined;
        const bp = braveBpFor(state, db, b, hostId);
        const lines = (bdef.effects as TextEffect[]).map((e, i) => ({ e, i })).filter(({ e }) => e.granted && (!side || !e.side || e.side === side));
        return (
          <div key={b} data-granted-from={b} className="rounded-lg border border-teal-400/50 bg-teal-500/[0.07] px-2 py-1.5">
            <div className="mb-1 flex flex-wrap items-center gap-1.5 text-xs font-bold">
              <span className="rounded bg-teal-600 px-1.5 py-0.5 text-white">{t('ได้รับจากเบรฟ')}</span>
              <button type="button" onClick={() => useGame.setState({ pinned: b })} className="min-w-0 truncate rounded px-1 text-left text-sky-200 underline decoration-sky-400/40 underline-offset-2 hover:text-white" title={t('ดูการ์ดเบรฟ')}>
                {cardName(bdef)}
              </button>
              {side && <span className={`rounded px-1.5 py-0.5 text-white shadow ${SIDE_TONE[side]}`}>{sideLabel(side)}</span>}
            </div>
            {bp ? <p className="text-[15px] leading-relaxed text-sky-200">{t('BP +{bp}', { bp: bp.toLocaleString() })}</p> : null}
            {lines.map(({ e, i }) => (
              <p key={i} className="mt-1 text-[15px] leading-relaxed text-slate-200">
                <AbilityText text={shownEffect(bdef, e, i).text} />
              </p>
            ))}
          </div>
        );
      })}
    </div>
  );
}

/**
 * ตำแหน่งป้ายเงื่อนไขรวมร่างในรายการเอฟเฟกต์ แบบการ์ดเบรฟจริง: เอฟเฟกต์ [Lv] ของการ์ดเอง → ป้าย → เอฟเฟกต์ [รวมร่าง] ที่ผู้รวมร่างได้รับ
 * = ก่อนบรรทัด granted บรรทัดแรก (ไม่มี = ท้ายสุด) · ไม่ใช่การ์ดเบรฟ = -1
 */
/**
 * หัวบรรทัดของเอฟเฟกต์ (เลเวล + จังหวะ + ป้ายอื่น) เป็นข้อความเทียบได้ · หัวแบบพิเศษ (Accel / Advent / U Trigger / Burst ฯลฯ) = null
 * บรรทัดที่ติดกันหัวเหมือนกัน = แสดงหัวครั้งเดียวแบบการ์ดจริง (เช่น ก็อด-เซคส์ Lv3『เทิร์นของเรา』 สองข้อ · เจ้าของโปรเจกต์ขอ 86.11.0)
 */
function effectHeadKey(def: CardDef, i: number): string | null {
  const raw = def.effects[i] as TextEffect | undefined;
  if (!raw) return null;
  const e = shownEffect(def, raw, i);
  if (e.timing || accelSplit(e) || adventSplit(e)) return null;
  const ts = timingSplit(e.text);
  if (!ts || ultOf(ts)) return null;
  return JSON.stringify([e.levels ?? [], ts.timings, ts.keyword, ts.flash, e.keyword ?? '', !!e.flash, !!e.granted, !!e.hand, !!e.whileBraved, e.side ?? '']);
}
export function sameHeadAsPrev(def: CardDef, i: number): boolean {
  if (i === 0 || braveSectionAt(def) === i) return false;
  const k = effectHeadKey(def, i);
  return k !== null && k === effectHeadKey(def, i - 1);
}

export function braveSectionAt(def: CardDef): number {
  if (!braveText(def.braveCondition)) return -1;
  const effects = def.effects as TextEffect[];
  const i = effects.findIndex((e) => e.granted);
  return i < 0 ? effects.length : i;
}

/** มีป้าย ทีม / ไทป์ ให้แสดง */
export const hasTypeChips = (def: CardDef) => def.teams.length > 0 || def.magicTypes.length > 0;

/** ทีม ("ทีม : เซ็นโกคุ-เรียวรัน") / ไทป์ของเมจิค ("ไทป์ : เพลง") แบบบนการ์ดจริง: กล่องขาวตัวหนังสือดำ ขอบดำ เหนือข้อความเอฟเฟกต์ */
export function MagicTypeChip({ def }: { def: CardDef }) {
  if (!hasTypeChips(def)) return null;
  const chip = 'inline-block rounded-[3px] border-2 border-slate-900 bg-white px-2 text-[13px] leading-snug font-black text-slate-900 shadow-[0_0_0_1px_rgba(255,255,255,0.35)]';
  return (
    <span className="mb-1.5 flex flex-wrap gap-1">
      {def.teams.length > 0 && <span className={chip}>{t('ทีม')} : {def.teams.map((x) => familyName(x)).join(' / ')}</span>}
      {def.magicTypes.length > 0 && <span className={chip}>{t('ไทป์')} : {def.magicTypes.map((x) => familyName(x)).join(' / ')}</span>}
    </span>
  );
}

/** ไอคอน Burst บนการ์ดจริง: ประกายระเบิดสีส้ม-เหลือง */
function BurstIcon({ className }: { className?: string }) {
  const rays = Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6;
    const r = i % 2 ? 7.5 : 11.5;
    return `${(12 + Math.cos(a) * r).toFixed(2)},${(12 + Math.sin(a) * r).toFixed(2)}`;
  });
  const pts = rays.flatMap((pt, i) => {
    const a = ((i + 0.5) * Math.PI) / 6;
    return [pt, `${(12 + Math.cos(a) * 5).toFixed(2)},${(12 + Math.sin(a) * 5).toFixed(2)}`];
  });
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <defs>
        <radialGradient id="burst-core" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fffbe6" />
          <stop offset="35%" stopColor="#fde047" />
          <stop offset="75%" stopColor="#f97316" />
          <stop offset="100%" stopColor="#dc2626" />
        </radialGradient>
      </defs>
      <polygon points={pts.join(' ')} fill="url(#burst-core)" stroke="#b91c1c" strokeWidth="0.6" />
      <circle cx="12" cy="12" r="3.2" fill="#fffbe6" opacity="0.9" />
    </svg>
  );
}

/**
 * ข้อความเบิร์ส: เงื่อนไขเป็นแถบแบบบนการ์ดจริง (ไอคอนทางซ้าย + แถบดำ-แดง-ดำ ตัวหนังสือขาว) แล้วตามด้วยเอฟเฟกต์
 * · Burst = ไอคอนประกายระเบิด · Soul Burst = ไอคอน Soul Core (ตามภาพการ์ดจริงที่เจ้าของโปรเจกต์ส่งมา)
 */
export function BurstText({ text }: { text: string }) {
  const b = splitBurst(text);
  if (!b) return <EffectText text={text} />;
  return (
    <>
      <span className="mb-1 flex w-fit items-center">
        {b.soul ? (
          <img src={IMG.soulCore} alt="" className="relative z-[1] -mr-2 h-6 w-6 shrink-0 drop-shadow-[0_0_3px_rgba(0,0,0,0.9)]" draggable={false} />
        ) : (
          <BurstIcon className="relative z-[1] -mr-2 h-6 w-6 shrink-0 drop-shadow-[0_0_3px_rgba(0,0,0,0.9)]" />
        )}
        <span className="rounded-r-sm bg-[linear-gradient(90deg,#0b0204_0%,#c8101a_22%,#e11d24_50%,#9f0b12_78%,#0b0204_100%)] py-0.5 pr-3 pl-3.5 text-[13px] leading-snug font-black text-white shadow-[0_1px_4px_rgba(0,0,0,0.6)] [text-shadow:0_1px_2px_rgba(0,0,0,0.8)]">
          {b.soul ? 'Soul Burst' : 'Burst'} : {b.cond}
        </span>
      </span>
      <EffectText text={b.rest} />
    </>
  );
}

/**
 * ชื่อความสามารถที่บนการ์ดจริงพิมพ์ในกล่องดำ (สปิริตโซล / 超装甲 / 毒刃 / トリガーカウンター ฯลฯ) · เรียงยาวก่อนสั้น (True-Rage ก่อน Rage)
 * ค่าที่ตามหลัง " : " รวมอยู่ในกล่องด้วยเฉพาะค่าสั้น ๆ: สี / ทุกสี / เปลี่ยนแปลง / ∞ / ตัวเลข / คอสต์N-N ("Rush : เงื่อนไข…" = แค่ชื่อ)
 */
const KEYWORDS = [
  'Double U Trigger', 'XU Trigger', 'U Trigger', 'Critical Hit', 'Double Hit', 'Ultra Shield', 'Heavy Shield', 'Spirit Soul', 'Six Heaven Rush', 'Rush',
  'Summon Bolt', 'True-Rage', 'Rage', 'Assault', 'Charge', 'Poison Blade', 'Holy Life', 'Solo Part', 'Showdown', 'Crush', 'Kagemusha', 'Soul Drive', 'Bunshin',
  'Destructive Curse', 'Curse', 'Giant Draw Blade', 'U Draw Blade', 'Consecutive Blade', 'Infinite Blade', 'U Hand', 'Brilliant', 'Brilliance', 'Immortality', 'Ultimate Energy',
  'Ultimate-Evolution', 'True-Evolution', 'Evolution', 'Tribute', 'On Stage', 'My Unit', 'Catalyze', 'Trigger Counter', 'Soul Quick', 'Quick', 'Dispersion', 'Soul Burst',
  // ชื่อที่เคยครอบไม่หมด / ไม่มีกล่อง (ไล่ตรวจการ์ดทุกใบ 86.10.4 · เจ้าของโปรเจกต์ขอ)
  'True - Consecutive Blade', 'Triple U Trigger', 'Triple Hit', 'Thunder Quick', 'Thunder Soar', 'Curse Bind', 'Curse Song', 'Friend', 'Mealtiply', 'Constellation Seal',
  'Double Drive', 'Draw Blade', 'Soar', 'Stampede', 'Bombardment', 'Fortress', 'Plunder', 'Leap', 'Divine Strike', 'God Army', 'Super Seal', 'Flaming Run The Distance', 'Run The Distance', 'Shield',
  'Great Crush', 'Windstorm', "Diva's Rush", 'Intense Quick',
].sort((a, b) => b.length - a.length);
const COLOR_TH = '(?:แดง|ม่วง|เขียว|ขาว|เหลือง|ฟ้า)';
const COLOR_EN = '(?:Red|Purple|Green|White|Yellow|Blue)';
// " : " หรือ ": " (ไฟล์การ์ดเขียนทั้งสองแบบ เช่น "Catalyze: ทุกสี") · ข้อความอังกฤษ: "Ultra Shield: Red/Blue"
// คอสต์: "คอสต์3/4" (Summon Bolt) · "คอสต์ 5/7/9" / "คอสต์ ไม่เกิน 3" / "คอสต์ตั้งแต่ 7" (Friend) · "คอสต์ไม่เกิน 4" (Mealtiply)
const KW_VALUE = `(?: ?: (?:${COLOR_TH}(?:/${COLOR_TH})*|${COLOR_EN}(?:/${COLOR_EN})*|ทุกสี|เปลี่ยนแปลง|∞|\\d+(?:/\\d+)*|คอสต์ ?\\d+(?:[-/]\\d+)*|คอสต์ ?(?:ไม่เกิน|ตั้งแต่) ?\\d+))?`;
// Immortality / Spirit Soul: ค่า = เผ่า/ประเภทเป็นคำไทย 1 คำ ("Immortality: ผีอมตะ" / "Spirit Soul : อัลติเมท") · ใส่ไว้หน้าสุดให้จับก่อนชื่อเปล่า
// Diva's Rush: ค่า = จำนวนทีม ("Diva's Rush : ตั้งแต่ 3 ทีม")
const KW_SRC = `\\bDiva's Rush ?: (?:ตั้งแต่ \\d+ ทีม|\\d+ or more teams)|\\b(?:Immortality|Spirit Soul) ?: [ก-๙]+(?:/[ก-๙]+)*|\\b(?:${KEYWORDS.map((k) => k.replace(/[-]/g, '\\-')).join('|')})\\b${KW_VALUE}`;
const KEYWORD_ONLY_RE = new RegExp(`^(?:${KW_SRC})$`);
export const SPLIT_RE = new RegExp(`(\\[[^\\]]+\\]|\\(โซลคอร์\\)|โซลคอร์|<เจ็ม[^>]*>|\\(เจ็ม${COLOR_TH}(?: \\d+ เม็ด)?\\)|ระหว่าง Seal|During Seal|\\bSeal\\b|\\bAccel\\b|${KW_SRC})`, 'g');

/**
 * กติกา 16: ป้าย Seal / ระหว่าง Seal / Quick Seal แบบที่พิมพ์บนการ์ดจริง (วาดเอง):
 * แถบดำขอบขาว · ปลายสองข้าง = หัวลูกศรที่สูงกว่าตัวแถบ (บ่ายื่นขึ้นตรงรอยต่อ) + บั้ง "<" และจุดสีเหลืองชี้ออกด้านนอก · คำนำหน้า = บรรทัดเล็กด้านบน
 * หน่วยใน viewBox: สูง 24 · ตัวแถบ y 2.5–21.5 (เส้นขอบ 1.5 อยู่กึ่งกลางเส้น) · หัวลูกศรกว้าง 14
 */
const SEAL_YELLOW = '#f2e30c';
function SealCap({ h, flip }: { h: number; flip?: boolean }) {
  return (
    <svg viewBox="0 0 14 24" width={(h * 14) / 24} height={h} className={`block shrink-0 ${flip ? '-scale-x-100' : ''}`} style={{ margin: flip ? '0 0 0 -0.5px' : '0 -0.5px 0 0' }} aria-hidden>
      <path d="M14.5 2.5 L12 2.5 L9.5 0.8 L0.9 12 L9.5 23.2 L12 21.5 L14.5 21.5 Z" fill="#000" />
      <path d="M14.5 2.5 L12 2.5 L9.5 0.8 L0.9 12 L9.5 23.2 L12 21.5 L14.5 21.5" fill="none" stroke="#fff" strokeWidth={1.5} strokeLinejoin="miter" />
      <path d="M6.6 7.4 L3.4 12 L6.6 16.6" fill="none" stroke={SEAL_YELLOW} strokeWidth={2.1} strokeLinecap="square" />
      <circle cx={10.3} cy={12} r={1.5} fill={SEAL_YELLOW} />
    </svg>
  );
}
function SealTag({ top, className = '' }: { top?: string; className?: string }) {
  const h = top ? 29 : 22;
  const line = (1.5 * h) / 24;
  return (
    <span className={`inline-flex items-center leading-none ${className}`} style={{ height: h }}>
      <SealCap h={h} />
      <span
        className="flex flex-col items-center justify-center bg-black px-0.5 font-black whitespace-nowrap text-white"
        style={{ height: (20.5 * h) / 24, borderTop: `${line}px solid #fff`, borderBottom: `${line}px solid #fff` }}
      >
        {top ? (
          <>
            <span className="text-[8px] leading-[9px]">{top}</span>
            <span className="text-[12px] leading-[12px] tracking-wide">Seal</span>
          </>
        ) : (
          <span className="text-[12px] tracking-wide">Seal</span>
        )}
      </span>
      <SealCap h={h} flip />
    </span>
  );
}

const ACCEL_COLOR: Record<string, SymbolColor> = { แดง: 'red', ม่วง: 'purple', เขียว: 'green', ขาว: 'white', เหลือง: 'yellow', ฟ้า: 'blue' };

/** BS28 Accel: แยกหัวบรรทัด "คอสต์ N (ลดคอสต์ …) (ใช้ได้จากในมือเท่านั้น):" ออกจากข้อความเอฟเฟกต์ (ไม่ใช่ Accel = null) */
export function accelSplit(e: TextEffect): { main: boolean; cost: number; reduction: [SymbolColor, number][]; handOnly: boolean; body: string } | null {
  if (e.keyword !== 'Accel' && e.keyword !== 'Main Accel') return null;
  const m = /^คอสต์\s*(\d+)\s*(?:\(ลดคอสต์\s*([^)]*)\))?\s*(\(ใช้ได้จากในมือเท่านั้น\))?\s*:\s*/.exec(e.text);
  if (!m) return enText(e.text) ? accelSplitEn(e) : null;
  const reduction = (m[2] ?? '')
    .split(/[,，]/)
    .map((x) => /^\s*(แดง|ม่วง|เขียว|ขาว|เหลือง|ฟ้า)\s*(\d+)/.exec(x))
    .filter((x): x is RegExpExecArray => !!x)
    .map((x) => [ACCEL_COLOR[x[1]!]!, Number(x[2])] as [SymbolColor, number]);
  return { main: e.keyword === 'Main Accel', cost: Number(m[1]), reduction, handOnly: !!m[3], body: e.text.slice(m[0].length) };
}

/** อังกฤษ (style-guide ข้อ 2): "[Main ]Accel: Cost 4 (Reduction: Red 2, White 2) (From hand only): …" (หัว "Accel:" มีหรือไม่มีก็ได้) */
function accelSplitEn(e: TextEffect): ReturnType<typeof accelSplit> {
  const m = /^(?:(?:Main |Flash )?Accel\s*:\s*)?Cost\s*(\d+)\s*(?:\(Reduction:?\s*([^)]*)\))?\s*(\(From hand only\))?\s*:\s*/i.exec(e.text);
  if (!m) return null;
  const reduction = [...(m[2] ?? '').matchAll(/(red|purple|green|white|yellow|blue)\s*(\d+)/gi)].map((x) => [x[1]!.toLowerCase() as SymbolColor, Number(x[2])] as [SymbolColor, number]);
  return { main: e.keyword === 'Main Accel', cost: Number(m[1]), reduction, handOnly: !!m[3], body: e.text.slice(m[0].length) };
}

/** สีล้วนของสัญลักษณ์ลดคอสต์ (ทาทับรูปทรงเจ็มของสีนั้น) */
const REDUCE_FILL: Record<SymbolColor, string> = {
  red: '#f87171',
  purple: '#c084fc',
  green: '#6ee7a0',
  white: '#cbd5e1',
  yellow: '#fde68a',
  blue: '#7dd3fc',
  ultimate: '#fcd34d',
};

/** สัญลักษณ์ลดคอสต์: รูปทรงจาก assets/images/app/gem_symbol ของสีนั้น ทาสีอ่อนล้วน + กรอบขาว (ไม่มีภาพ = วงกลม) */
function ReduceGem({ color }: { color: SymbolColor }) {
  // ภาพสัญลักษณ์ลดคอสต์ (assets/images/app/gem_reduce_symbol · เจ้าของโปรเจกต์ขอ 86.10.4) · ไม่มีภาพของสีนั้น = รูปทรงเจ็มทาสีแบบเดิม
  const img = REDUCE_IMG[color];
  if (img) return <img src={img} alt="" title={COLOR_LABEL[color]} className="inline-block h-3.5 w-3.5 shrink-0 object-contain" draggable={false} />;
  const src = GEM_IMG[color];
  const mask = src ? { maskImage: `url(${src})`, WebkitMaskImage: `url(${src})`, maskSize: 'contain', WebkitMaskSize: 'contain', maskRepeat: 'no-repeat', WebkitMaskRepeat: 'no-repeat', maskPosition: 'center', WebkitMaskPosition: 'center' } : {};
  const shape = src ? '' : 'rounded-full';
  // ชั้นนอกสีขาว = กรอบ · ชั้นในหดเข้า 1.5px = สีของเจ็ม
  return (
    <span className="relative inline-block h-3 w-3 shrink-0" style={{ filter: 'drop-shadow(0 0 1px rgba(0,0,0,0.85))' }} title={COLOR_LABEL[color]}>
      <span className={`absolute inset-0 ${shape}`} style={{ background: '#fff', ...mask }} />
      <span className={`absolute inset-[1.5px] ${shape}`} style={{ background: REDUCE_FILL[color], ...mask }} />
    </span>
  );
}

/** BS28 ป้าย Accel ในข้อความเอฟเฟกต์ (แบบบนการ์ดจริง: ลูกศรโค้งสีฟ้า + คำว่า Accel บนแถบน้ำเงิน) */
function AccelTag() {
  return (
    <span className="mx-0.5 inline-flex h-[1.15em] items-center gap-px rounded-r-[3px] border border-l-0 border-sky-300/90 bg-gradient-to-b from-[#16306b] to-[#081638] pr-1 align-[-0.2em] whitespace-nowrap">
      <svg className="-ml-[0.15em] h-[1.35em] w-[1.15em] shrink-0" viewBox="0 0 36 40" aria-hidden>
        <path d="M34 6 C16 6 4 12 4 20 C4 28 16 34 34 34 L30 29 C18 29 11 25 11 20 C11 15 18 11 30 11 Z" fill="#38bdf8" stroke="#0b1530" strokeWidth="1.5" />
        <path d="M13 14 L24 20 L13 26 L16 20 Z" fill="#e0f2fe" />
      </svg>
      <span className="text-[0.78em] leading-none font-black text-sky-200 italic">Accel</span>
    </span>
  );
}

/** BS28 Accel: แถบหัวแบบบนการ์ดจริง (จังหวะ · ป้ายลูกศร Accel · คอสต์ · วงลดคอสต์ · ใช้ได้จากในมือเท่านั้น) */
export function AccelHeader({ a }: { a: NonNullable<ReturnType<typeof accelSplit>> }) {
  // ตัวอักษรขาวขอบดำ (แบบคำว่า Main / Flash บนการ์ด)
  const outline = '-1px -1px 0 #0b1530, 1px -1px 0 #0b1530, -1px 1px 0 #0b1530, 1px 1px 0 #0b1530, 0 1px 3px rgba(0,0,0,0.8)';
  return (
    <span className="flex w-full items-center pt-2.5">
      <span className="mr-3 shrink-0 text-[15px] leading-none font-black text-white italic" style={{ textShadow: outline }}>
        {a.main ? 'Main' : 'Flash'}
      </span>
      <span className="relative flex min-h-7 min-w-0 flex-1 items-center gap-x-1.5 border-y border-r border-sky-300/90 bg-gradient-to-b from-[#16306b] via-[#0c1f4f] to-[#081638] py-0.5 pr-1.5 pl-7">
        {/* ป้าย Accel: ลูกศรโค้งสีฟ้าครอบหัวแถบ + คำว่า Accel เหนือแถบ */}
        <svg className="pointer-events-none absolute top-1/2 -left-2 h-10 w-9 -translate-y-1/2" viewBox="0 0 36 40" aria-hidden>
          <defs>
            <linearGradient id="accel-sweep" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#e0f2fe" />
              <stop offset="0.45" stopColor="#38bdf8" />
              <stop offset="1" stopColor="#0369a1" />
            </linearGradient>
          </defs>
          <path d="M34 6 C16 6 4 12 4 20 C4 28 16 34 34 34 L30 29 C18 29 11 25 11 20 C11 15 18 11 30 11 Z" fill="url(#accel-sweep)" stroke="#0b1530" strokeWidth="1" />
          <path d="M13 14 L24 20 L13 26 L16 20 Z" fill="#e0f2fe" opacity="0.9" />
        </svg>
        <span className="pointer-events-none absolute -top-3 left-3 text-[10px] leading-none font-black text-sky-300 italic" style={{ textShadow: outline }}>
          Accel
        </span>
        <span className="flex shrink-0 items-baseline gap-0.5 font-black text-white italic">
          <span className="text-[13px]">{t('คอสต์')}</span>
          <span className="text-xl leading-none">{a.cost}</span>
        </span>
        {a.reduction.length > 0 && (
          <span className="flex shrink-0 items-center gap-0.5" title={t('ลดคอสต์ {list}', { list: a.reduction.map(([c, n]) => `${COLOR_LABEL[c]}${n}`).join(', ') })}>
            {a.reduction.flatMap(([c, n]) =>
              Array.from({ length: n }, (_, i) => (
                <ReduceGem key={c + i} color={c} />
              )),
            )}
          </span>
        )}
        {a.handOnly && <span className="min-w-0 text-[9px] leading-tight text-white">{t('(เอฟเฟกต์นี้สามารถใช้งานได้จากในมือเท่านั้น)')}</span>}
      </span>
    </span>
  );
}

/** BS30 Advent: แยกหัวบรรทัด "เงื่อนไข จังหวะ:" ออกจากข้อความเอฟเฟกต์ (ไม่ใช่ Advent = null) */
export function adventSplit(e: TextEffect): { cond: string; timing: string; body: string } | null {
  if (e.keyword !== 'Advent') return null;
  const m = /^(.*?)\s*((?:แอทแท็คสเต็ป|เมนสเต็ป)[^:]*?)\s*:\s*/.exec(e.text);
  if (!m) return enText(e.text) ? adventSplitEn(e.text) : null;
  // บนการ์ดจริงชื่อเผ่าไม่มีวงเล็บ: "สิบมงกุฎ&คอสต์ตั้งแต่ 5"
  const cond = m[1]!.replace(/\[([^\]]+)\]/g, '$1').replace(/\s*&\s*/g, '&').trim();
  return { cond, timing: m[2]!.trim(), body: e.text.slice(m[0].length) };
}

/** อังกฤษ (style-guide ข้อ 2): "[Advent:] [Ten Crowns] & cost 5 or more [Either Attack Step]: …" (จังหวะใน [ ] หรือ ( ) ที่มีคำว่า Step/Turn) */
function adventSplitEn(text: string): ReturnType<typeof adventSplit> {
  const m = /^(?:(?:Flash )?Advent\s*:\s*)?(.*?)\s*[[(]([^\])]*\b(?:Step|Turn)\b[^\])]*)[\])]\s*:\s*/.exec(text);
  if (!m) return null;
  const cond = m[1]!.replace(/\[([^\]]+)\]/g, '$1').replace(/\s*&\s*/g, ' & ').trim();
  return { cond, timing: m[2]!.trim(), body: text.slice(m[0].length) };
}

/** BS30 ป้าย Advent (แบบบนการ์ดจริง: แถบเฉียงสีแดงชมพู ตัวอักษรขาวเอียง) */
/**
 * ทรงป้าย Advent (煌臨) ตามการ์ดจริง: สี่เหลี่ยมขอบหยักแหลมแบบสายฟ้า (ซ้าย/ขวาเป็นฟันเลื่อยลึก บน/ล่างหยักตื้น)
 * viewBox 64×30
 */
const ADVENT_JAG =
  '8,3 14,0 18,4 25,1 29,4 36,0 40,4 47,1 51,4 57,1 58,6 64,7 59,11 64,14 59,17 63,21 57,23 59,29 51,26 46,30 41,26 34,29 29,26 22,30 18,26 11,29 7,25 1,27 5,21 0,18 5,15 0,11 5,8 1,4';

/** ป้าย Advent แบบบนการ์ดจริง: ทรงหยักสายฟ้าสีแดงเข้ม (กลางสว่าง) ขอบขาวบาง + เส้นนอกดำ · ตัวอักษรขาวตัดขอบแดงเข้ม · สูงกว่าแถบนิดเดียว ซ้อนหัวแถบ */
function AdventTag() {
  return (
    <span className="relative -my-1 -ml-1 inline-flex h-[22px] w-[47px] shrink-0 items-center justify-center">
      <svg viewBox="0 0 64 30" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
        <defs>
          <radialGradient id="adv-jag" cx="0.5" cy="0.45" r="0.6">
            <stop offset="0" stopColor="#ff3030" />
            <stop offset="0.6" stopColor="#d10a14" />
            <stop offset="1" stopColor="#6e0008" />
          </radialGradient>
        </defs>
        <polygon points={ADVENT_JAG} fill="#000" stroke="#000" strokeWidth="3" strokeLinejoin="miter" />
        <polygon points={ADVENT_JAG} fill="url(#adv-jag)" stroke="#fff" strokeWidth="1.2" strokeLinejoin="miter" />
      </svg>
      <span
        className="relative text-[9.5px] leading-none font-black text-white italic"
        style={{ textShadow: '-1px -1px 0 #4a0008, 1px -1px 0 #4a0008, -1px 1px 0 #4a0008, 1px 1px 0 #4a0008' }}
      >
        Advent
      </span>
    </span>
  );
}

/** ข้อความบรรทัดเดียวไม่พับ: ยาวเกินช่อง = บีบแนวนอนให้พอดี (ไม่ต่ำกว่า 60%) · วัดใหม่เมื่อขนาดช่องเปลี่ยน */
function FitLine({ className, children }: { className: string; children: React.ReactNode }) {
  const box = useRef<HTMLSpanElement>(null);
  const inner = useRef<HTMLSpanElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const b = box.current;
    const i = inner.current;
    if (!b || !i) return;
    const fit = () => {
      const need = i.scrollWidth;
      const have = b.clientWidth;
      setScale(need > have && need > 0 ? Math.max(0.6, have / need) : 1);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(b);
    return () => ro.disconnect();
  }, [children]);
  return (
    <span ref={box} className={`block min-w-0 overflow-hidden whitespace-nowrap ${className}`}>
      <span ref={inner} className="inline-block origin-left" style={scale < 1 ? { transform: `scaleX(${scale})` } : undefined}>
        {children}
      </span>
    </span>
  );
}

/** BS30 Advent: หัวเอฟเฟกต์แบบบนการ์ดจริง — "Flash" อยู่นอกแถบ (ซ้าย) · แถบดำ: ป้าย Advent ซ้อนหัวแถบ + เงื่อนไขร่างต้นตัวเหลือง + [จังหวะ] ตัวขาว */
export function AdventHeader({ a }: { a: NonNullable<ReturnType<typeof adventSplit>> }) {
  const outline = '-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000';
  return (
    <span className="mt-1 mb-0.5 flex w-full items-center gap-1">
      <span className="shrink-0 text-[11.5px] leading-none font-black text-white italic" style={{ textShadow: outline }}>
        Flash
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-1 rounded-[2px] bg-gradient-to-b from-[#2b2b2b] via-[#0c0c0c] to-black py-[3px] pr-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.15)]">
        <AdventTag />
        {/* เงื่อนไข (เหลือง) กับช่วงเวลา (ขาว) แยกคนละบรรทัด */}
        {/* ตัวใหญ่ขึ้นแต่บีบแคบ (font-stretch: แกนความกว้างของ Noto Sans Thai Variable · main.tsx โหลดรุ่น wdth) */}
        <span className="flex min-w-0 flex-1 flex-col leading-tight font-black [font-stretch:72%]" style={{ textShadow: outline }}>
          <FitLine className="text-[14.5px] text-[#ffe23a]">{a.cond}</FitLine>
          <FitLine className="text-[13px] text-white">[{a.timing}]</FitLine>
        </span>
      </span>
    </span>
  );
}

/** ป้าย Flash ของสปิริตในมือ: "Flash [Quick]" ฯลฯ · [Quick Seal] = ป้าย Seal สองบรรทัดต่อท้าย */
export function FlashKeywordBadge({ keyword }: { keyword?: string }) {
  if (keyword === 'Quick Seal')
    return (
      <span className="inline-flex items-center gap-1">
        <span className="rounded bg-indigo-600 px-1 text-[10px] font-bold text-white">Flash</span>
        <SealTag top="Quick" />
      </span>
    );
  // BS28 "Main Accel" = ใช้ได้ในเมนสเต็ป (ไม่ใช่ Flash)
  if (keyword?.startsWith('Main ')) return <span className="rounded bg-amber-600 px-1 text-[10px] font-bold text-white">Main [{keyword.slice(5)}]</span>;
  return <span className="rounded bg-indigo-600 px-1 text-[10px] font-bold text-white">Flash{keyword ? ` [${keyword}]` : ''}</span>;
}

/**
 * เน้นคำสำคัญในข้อความเอฟเฟกต์: [คีย์เวิร์ด], (โซลคอร์), ชื่อความสามารถ (กล่องดำ)
 * เจ็มในข้อความ = รูปเจ็ม: "<เจ็มม่วง>" (เงื่อนไข Rush) · "(เจ็มขาว 2 เม็ด)" = (เจ็ม×2)
 */
export function EffectText({ text }: { text: string }) {
  const parts = text.split(SPLIT_RE);
  return (
    <>
      {parts.map((part, i) => {
        // <เจ็มม่วง>
        const single = /^<เจ็ม(แดง|ม่วง|เขียว|ขาว|เหลือง|ฟ้า)>$/.exec(part);
        if (single)
          return (
            <span key={i} className="whitespace-nowrap">
              &lt;
              <InlineGem color={GEM_TH[single[1]!]!} />
              &gt;
            </span>
          );
        // (เจ็มขาว 2 เม็ด) / (เจ็มขาว)
        const count = /^\(เจ็ม(แดง|ม่วง|เขียว|ขาว|เหลือง|ฟ้า)(?: (\d+) เม็ด)?\)$/.exec(part);
        if (count)
          return (
            <span key={i} className="whitespace-nowrap font-semibold text-orange-200">
              (
              {Array.from({ length: Number(count[2] ?? 1) }, (_, k) => (
                <InlineGem key={k} color={GEM_TH[count[1]!]!} />
              ))}
              )
            </span>
          );
        // BS28: คำว่า Accel ในข้อความ = ป้าย Accel แบบบนการ์ดจริง
        if (part === 'Accel') return <AccelTag key={i} />;
        if (part === 'Seal' || part === 'ระหว่าง Seal' || part === 'During Seal') return <SealTag key={i} top={part === 'Seal' ? undefined : t('ระหว่าง')} className={part === 'Seal' ? 'mx-0.5 align-[-1px]' : 'mx-0.5 align-middle'} />;
        // ชื่อความสามารถ (+ ค่า): กล่องดำแบบบนการ์ดจริง
        if (KEYWORD_ONLY_RE.test(part))
          return (
            <span key={i} className="mx-0.5 inline-block rounded-[3px] bg-black px-1 py-px align-[1px] text-[0.86em] leading-tight font-bold whitespace-nowrap text-white ring-1 ring-white/25">
              {part}
            </span>
          );
        // <เจ็ม N สี>
        if (/^<เจ็ม.*>$/.test(part))
          return (
            <span key={i} className="font-semibold text-orange-300">
              {part}
            </span>
          );
        return /^\[.+\]$/.test(part) ? (
          <span key={i} className="font-semibold text-orange-300">
            {part}
          </span>
        ) : part === '(โซลคอร์)' ? (
          // การ์ดจริงพิมพ์รูป Soul Core หน้า (โซลคอร์)
          <span key={i} className="font-semibold whitespace-nowrap text-rose-300">
            <img src={IMG.soulCore} alt="" draggable={false} className="mr-0.5 inline-block h-[1.15em] w-[1.15em] align-[-0.2em] drop-shadow-[0_0_2px_rgba(0,0,0,0.8)]" />
            {part}
          </span>
        ) : /โซลคอร์/.test(part) ? (
          <span key={i} className="font-semibold text-rose-300">
            {part}
          </span>
        ) : (
          part
        );
      })}
    </>
  );
}

function Gem({ color }: { color: SymbolColor }) {
  // ภาพเจ็มเดียวกับบนกระดาน (assets/images/app/gem_symbol · รวมเจ็มอัลติเมท) · ไม่มีภาพ = จุดสี
  const src = GEM_IMG[color];
  if (src) return <img src={src} alt="" draggable={false} className="inline-block h-4 w-4 object-contain" style={{ filter: 'drop-shadow(0 0 1px rgba(0,0,0,0.9))' }} />;
  return <span className={`inline-block h-3 w-3 rounded-full border border-white/70 ${COLOR_BG[color]}`} />;
}

function SymbolLine({ map }: { map: CardDef['symbols'] }) {
  const entries = Object.entries(map) as [SymbolColor, number][];
  if (entries.length === 0) return <span className="text-slate-500">—</span>;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {entries.map(([c, n]) => (
        <span key={c} className="flex items-center gap-1" title={COLOR_LABEL[c]}>
          <Gem color={c} />×{n}
        </span>
      ))}
    </span>
  );
}

/** แถวค่าสถานะ: ไอคอนกลม + ค่า (แบบแผงข้อมูลการ์ดในเกม) */
function Stat({ icon, iconClass, children, title }: { icon: string; iconClass: string; children: React.ReactNode; title: string }) {
  return (
    <div className="flex items-center gap-2" title={title}>
      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-black shadow-inner ${iconClass}`}>{icon}</span>
      <span className="min-w-0 text-lg leading-none font-bold text-white">{children}</span>
    </div>
  );
}

/** แผงรายละเอียดการ์ด: ชี้การ์ดเพื่อดู คลิกเพื่อปักไว้ */
/** zoom = หน้าซูมการ์ด (CardZoom · จอสัมผัส): ไม่มีภาพการ์ดเล็ก (ภาพใหญ่อยู่ซ้ายแล้ว) + ข้อความเอฟเฟกต์อ่านง่ายขึ้น */
/** หน้าขยายการ์ดในเกม: การ์ดที่เปิดอยู่ (แตะภาพในแผงรายละเอียด) · แยกจาก hover/pin = ไม่ปิดเองตอนเมาส์ออกจากการ์ด */
export const useCardSheet = create<{ id: string | null }>(() => ({ id: null }));

/**
 * หน้าขยายการ์ดในเกม (CardSheet + สถานะบนสนาม): ไฮไลต์เลเวลตอนนี้ · แถว เจ้าของ / ที่อยู่ / Lv / BP · กล่อง "ได้รับจากเบรฟ"
 * การ์ดคว่ำของอีกฝ่าย (มือ / Burst ที่ไม่ได้วางแสดง) = ไม่เปิด
 */
export function InGameCardSheet({ cardId, onClose }: { cardId: string; onClose: () => void }) {
  const state = useGame((s) => s.state);
  // เปิดจาก Log: หน้าที่เห็นตอนเกิดเหตุการณ์ (จำไว้ตั้งแต่เปิด: Log ล้างค่าเมื่อเมาส์ออก)
  const [sheetFaces] = useState(() => { const l = useGame.getState().inspectLines; return l?.cardId === cardId ? l.faces : undefined; });
  const card = state.cards[cardId];
  if (!card) return null;
  const place = whereIs(state, cardId);
  const shownOut = (state.shownCards ?? []).includes(cardId);
  if (!sheetFaces?.[cardId] && (place === 'hand' || place === 'burst') && !shownOut && hiddenFrom(useGame.getState(), card.owner) && !peekShown(useGame.getState(), cardId)) return null;
  const faced = facedCard(state, cardId, sheetFaces);
  if (!faced) return null;
  const def = db.get(faced.cardNo);
  const onField = place === 'field';
  const level = onField ? cardLevel(state, db, cardId) : null;
  const spirit = def.type !== 'nexus' && def.type !== 'magic';
  const bp = onField && spirit ? currentBp(state, db, cardId) : null;
  const status = [playerLabel(card.owner), PLACE_LABEL[place], level !== null ? `Lv${level}` : null, bp !== null ? `BP ${bp.toLocaleString()}` : null, onField ? t('คอร์ {n}', { n: card.cores.length }) : null]
    .filter(Boolean)
    .join(' · ');
  return <CardSheet def={def} foil={def.cardNo === 'SMP-BUNSHIN' ? undefined : faced.foil} level={level} status={status} extra={onField && card.braves.length > 0 ? <GrantedFromBraves hostId={cardId} /> : undefined} onClose={onClose} />;
}

/** ตัววางหน้าขยายการ์ดในเกม (App ข้าง FloatingInspector) */
export function InGameCardSheetHost() {
  const id = useCardSheet((s) => s.id);
  return id ? <InGameCardSheet cardId={id} onClose={() => useCardSheet.setState({ id: null })} /> : null;
}

export function CardInspector({ zoom = false, wide = false }: { zoom?: boolean; /** แผงแนวนอน (คอม): ภาพ | ค่าสถานะ | เอฟเฟกต์ 2 คอลัมน์ */ wide?: boolean } = {}) {
  const state = useGame((s) => s.state);
  const hovered = useGame((s) => s.hovered);
  const pinned = useGame((s) => s.pinned);
  // ใช้นิ้ว: แสดงการ์ดที่กดค้าง (ไม่ตามการ "ชี้" ที่เบราว์เซอร์จำลองจากการแตะ)
  const touch = useLastInputTouch();
  const touchInspected = useTouchInspected();
  const cardId = touch ? touchInspected : (hovered ?? pinned);
  // ดูจาก Log: การ์ดที่ตอนนี้ถูกปิดหน้าแล้ว (กลับเด็ค/มือ) = ใช้หน้าที่เห็นตอนเกิดเหตุการณ์
  const logFaces = useGame((s) => (s.inspectLines?.cardId === cardId ? s.inspectLines?.faces : undefined));
  const fromLog = !!cardId && !!logFaces?.[cardId] && isMasked(state, cardId);
  const card = cardId ? (fromLog ? facedCard(state, cardId, logFaces) : state.cards[cardId]) : undefined;
  // บรรทัดเอฟเฟกต์ที่กำลังทำงาน: ไฮไลต์สีทอง + เลื่อนให้เห็น
  const resolving = resolvingEffect(state);
  // ดูจาก Log: ไฮไลต์บรรทัดเอฟเฟกต์ที่ทำงานในเหตุการณ์นั้น
  const inspectLines = useGame((s) => s.inspectLines);
  const live = !!card && resolving?.cardId === card.id;
  const firing = live ? resolving!.lines : card && inspectLines?.cardId === card.id ? inspectLines.lines : [];
  const firingKey = firing.join(',');
  const firingRef = useRef<HTMLDivElement>(null);
  // Bunshin: เจ้าของเห็นการ์ดจริงที่คว่ำอยู่เป็นค่าเริ่มต้น · กดสลับไปดูข้อมูลร่างแยกได้ (จำเป็นรายใบ)
  const [cloneView, setCloneView] = useState<string | null>(null);
  useEffect(() => {
    if (firingKey) firingRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [firingKey, cardId]);

  if (!card) {
    return (
      <div className="m-2 flex flex-1 flex-col items-center justify-center gap-4 rounded-xl border border-dashed border-sky-400/20 p-6 text-center text-sm text-slate-400">
        <div className="relative h-40 w-28 rotate-[-6deg] opacity-60">
          <div className="absolute inset-0 translate-x-3 rotate-[10deg]">
            <CardBack />
          </div>
          <div className="absolute inset-0">
            <CardBack />
          </div>
        </div>
        <div>
          <div className="font-bold text-slate-200">{t('รายละเอียดการ์ด')}</div>
          {t('ชี้เมาส์ที่การ์ดเพื่อดู · คลิกเพื่อปักไว้')}
        </div>
      </div>
    );
  }

  const place = whereIs(state, card.id);
  // ซ่อนมือ/Burst ของฝ่ายที่ไม่ได้ตัดสินใจ (กันการ์ดที่ปักไว้ตั้งแต่เทิร์นก่อนโผล่ให้อีกฝ่ายเห็น)
  // การ์ดที่วางแสดงนอกมือ = ทั้งสองฝ่ายเห็น
  const shownOut = (state.shownCards ?? []).includes(card.id);
  if (!fromLog && (place === 'hand' || place === 'burst') && !shownOut && hiddenFrom(useGame.getState(), card.owner) && !peekShown(useGame.getState(), card.id)) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-slate-500">
        <span className="text-3xl">🂠</span>
        {t('การ์ดคว่ำของ{player}', { player: playerLabel(card.owner) })}
      </div>
    );
  }
  // Bunshin: ฝั่งที่มองเห็นการ์ดจริง (เจ้าของ) = แสดงการ์ดที่คว่ำอยู่ (กติกา 14 Bunshin ข้อ 3) · กดสลับดูร่างแยกได้
  const realVisible = !!card.realCardNo && !hiddenFrom(useGame.getState(), card.owner);
  const showReal = realVisible && cloneView !== card.id;
  const def = db.get(showReal ? card.realCardNo! : card.cardNo);
  const onField = place === 'field' && !showReal;
  const level = onField ? cardLevel(state, db, card.id) : null;
  const main = def.colors[0] ?? 'white';
  const pay = place === 'hand' && !fromLog ? payableCost(state, db, card.owner, def, baseCost(state, db, card.id)) : null;
  const spirit = def.type !== 'nexus' && def.type !== 'magic';
  const bpNow = onField && spirit ? currentBp(state, db, card.id) : null;
  const bpBase = onField ? bpOf(levelDef(state, db, card.id), card.cores.length) : 0;
  const art = cardArt(def.cardNo);
  const scripted = new Set(def.abilities.map((a) => a.source));
  const effects = def.effects as TextEffect[];
  const braveAt = braveSectionAt(def);
  const rarity = rarityOf(def.rarity);
  const typeLine = [TYPE_LABEL[def.type], ...def.family.map((x) => familyName(x))].join(' / ');
  const name = cardName(def);

  /** รายการเอฟเฟกต์ · แผงแนวนอน = 2 คอลัมน์ (แต่ละบรรทัดไม่ขาดกลาง) */
  const list = wide ? (effects.length > 1 ? 'columns-2 gap-x-5 [&>*]:mb-2.5 [&>*]:break-inside-avoid' : 'flex flex-col gap-2.5') : `flex flex-col ${zoom ? 'gap-3' : 'gap-2.5'}`;
  const nameBar = (
    <>
      {/* แถบชื่อ */}
      <div className={`flex items-center gap-2 border-b border-sky-400/30 bg-gradient-to-r from-slate-700 via-slate-800 to-slate-700 px-3 ${wide ? 'py-1' : 'py-2'}`}>
        {/* ชื่อยาว = ขึ้นบรรทัดใหม่ (ไม่ตัดด้วย "…") · ยาวมากย่อตัวอักษรลงนิด */}
        <h2 className={`min-w-0 flex-1 leading-snug font-bold break-words text-white [text-shadow:0_1px_2px_#000] ${name.length > 22 ? 'text-base' : 'text-lg'}`}>
          {name}
          {/* Bunshin: ป้ายบอกว่ากำลังดูอะไร + ปุ่มสลับ (การ์ดที่คว่ำอยู่ ⇄ ร่างแยก) */}
          {realVisible && (
            <span className="mt-0.5 flex items-center gap-1.5 text-xs font-normal">
              <span className="truncate text-emerald-300">{showReal ? t('การ์ดที่คว่ำอยู่ (สปิริตร่างแยก)') : t('ร่างแยก · การ์ดที่คว่ำอยู่: {name}', { name: cardName(db.get(card.realCardNo!)) })}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCloneView(showReal ? card.id : null);
                }}
                className="shrink-0 rounded bg-emerald-700/80 px-1.5 py-px font-bold text-white ring-1 ring-emerald-300/60 hover:bg-emerald-600"
              >
                {showReal ? t('ดูร่างแยก') : t('ดูการ์ดที่คว่ำ')}
              </button>
            </span>
          )}
        </h2>
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-white/60 text-sm font-black shadow ${COLOR_BG[main]} ${
            main === 'white' || main === 'yellow' ? 'text-slate-900' : 'text-white'
          }`}
          title={TYPE_LABEL[def.type]}
        >
          {TYPE_ICON[def.type]}
        </span>
      </div>

    </>
  );
  const picture = (
    <>
        {!zoom && (
        <div className={wide ? "w-[var(--pic-w,9.4rem)] shrink-0" : "w-32 shrink-0"}>
          {/* แตะภาพ = หน้าขยายการ์ด (CardSheet) */}
          <button type="button" className="group relative block w-full cursor-zoom-in" onClick={() => useCardSheet.setState({ id: card.id })} title={t('แตะเพื่อดูการ์ดเต็มใบ')}>
            {art ? (
              <>
                <img src={art} alt={name} className="w-full rounded-md shadow-lg" draggable={false} />
                {card.foil && def.cardNo !== 'SMP-BUNSHIN' && (
                  <div className="foil-large absolute inset-0 overflow-hidden rounded-md">
                    <FoilLayer foil={card.foil} />
                  </div>
                )}
              </>
            ) : (
              <div className="h-44">
                <CardFace def={def} level={level ?? undefined} />
              </div>
            )}
            <span className="pointer-events-none absolute right-1 bottom-1 rounded-full bg-black/70 px-1.5 py-px text-[10px] font-bold text-white opacity-80 ring-1 ring-white/30 group-hover:opacity-100">{t('ขยาย')}</span>
          </button>
        </div>
        )}
    </>
  );
  const stats = (
    <>
        {/* หน้าซูม: ค่าสถานะเรียงแถวเดียว (ไม่มีภาพเล็กข้างซ้ายแล้ว · เหลือพื้นที่ให้ข้อความเอฟเฟกต์) */}
        <div className={`flex min-w-0 flex-1 ${zoom ? 'flex-row flex-wrap items-center gap-x-5 gap-y-1.5' : wide ? 'flex-row flex-wrap items-center gap-x-4 gap-y-1.5' : 'flex-col gap-2'}`}>
          {rarity && (
            <span className={`w-fit rounded px-1.5 text-xs font-black ${RARITY_BADGE[rarity.rank]}`} title={t('ระดับความหายาก: {label}', { label: rarity.label })}>
              {rarity.code} · {rarity.label}
            </span>
          )}
          <Stat icon="C" iconClass="bg-gradient-to-b from-amber-300 to-amber-600 text-slate-900" title={t('คอสต์')}>
            {pay !== null && pay < def.cost ? (
              <>
                <span className="text-emerald-300">{pay}</span> <span className="text-sm text-slate-500 line-through">{def.cost}</span>
              </>
            ) : (
              def.cost
            )}
          </Stat>
          {spirit && (
            <Stat icon="BP" iconClass="bg-gradient-to-b from-sky-300 to-sky-700 text-white" title="BP">
              {bpNow !== null ? (
                <span className={bpNow > bpBase ? 'text-yellow-300' : ''}>{bpNow.toLocaleString()}</span>
              ) : (
                <span className="text-base">{def.levels.map((l) => (l.bp ?? 0) / 1000).join(' / ')}K</span>
              )}
            </Stat>
          )}
          {onField && (
            <Stat icon={`L${level}`} iconClass="bg-gradient-to-b from-yellow-200 to-yellow-500 text-slate-900" title={t('เลเวลปัจจุบัน')}>
              <span className="flex items-center gap-1.5 text-sm font-normal">
                <CoreRow cores={card.cores} size="sm" noFlip />
              </span>
            </Stat>
          )}
          <div className={`flex text-xs text-slate-400 ${zoom ? 'flex-row items-center gap-4' : wide ? 'w-full flex-row items-center gap-3' : 'mt-auto flex-col gap-1'}`}>
            <div className="flex items-center gap-2">
              <span className="w-12 shrink-0">{t('ลดคอสต์')}</span>
              <SymbolLine map={def.reduction} />
            </div>
            <div className="flex items-center gap-2">
              <span className="w-12 shrink-0">Gem</span>
              <SymbolLine map={def.symbols} />
            </div>
          </div>
        </div>
    </>
  );
  const typeBar = (
    <>
      {/* แถบประเภท/เผ่า */}
      <div className="border-y border-sky-400/20 bg-slate-700/70 px-3 py-1 text-sm font-semibold text-slate-100">
        [{typeLine}]
        {/* BS07: ทีม / ไทป์ของเมจิค */}
      </div>
    </>
  );
  const conditionBar = (
    <>
      {/* BS08: เงื่อนไขอัญเชิญของอัลติเมท */}
      {(def.summonCondition as { text?: string } | undefined)?.text && (
        <div className="border-b border-amber-400/30 bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-200">
          《{t('เงื่อนไขอัญเชิญ')}: {familyName((def.summonCondition as { text: string }).text)}》
        </div>
      )}

    </>
  );
  const statusRows = (
    <>
      {/* สถานะ + ตารางเลเวล */}
      <div className="flex flex-col gap-1.5 px-3 pt-2 text-xs">
        <div className="flex items-center justify-between text-slate-400">
          <span>
            {playerLabel(card.owner)} · {PLACE_LABEL[place]}
            {pinned === card.id && hovered !== card.id && ' · 📌'}
          </span>
          {onField && <span>{card.state === 'exhausted' ? t('เสื่อมสภาพ') : t('ฟื้นสภาพ')}</span>}
        </div>
        {bpNow !== null && bpNow !== bpBase && (
          <div className="text-slate-400">
            {t('BP ตามเลเวล {bp}', { bp: bpBase.toLocaleString() })}
            {card.turnBp > 0 && <> · {t('ในเทิร์นนี้ +{bp}', { bp: card.turnBp.toLocaleString() })}</>}
            {bpNow - bpBase - card.turnBp > 0 && <> · {t('ถาวร +{bp}', { bp: (bpNow - bpBase - card.turnBp).toLocaleString() })}</>}
          </div>
        )}
        {def.levels.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {(cardId ? levelDef(state, db, cardId) : def).levels.map((lv) => (
              <span
                key={lv.level}
                className={`rounded px-1.5 py-0.5 ${lv.level === level ? 'bg-yellow-300 font-bold text-slate-900' : 'bg-slate-800 text-slate-300'}`}
              >
                Lv{lv.level} ●{lv.cores}
                {lv.bp !== undefined && <> · {lv.bp.toLocaleString()}</>}
              </span>
            ))}
            {/* BS30: การ์ดใต้ Advent = ชิปเล็กท้ายแถวเลเวล (ไม่ดันกรอบเอฟเฟกต์ลง) · แตะ = พัดบนกระดาน */}
            {onField && (card.advented?.length ?? 0) > 0 && <AdventUnderButton cardId={card.id} n={card.advented!.length} />}
          </div>
        )}
      </div>

      {/* BS30: กำลังดูการ์ดต้น Advent = กลับไปดูการ์ดบนสนาม */}
      {place === 'advent' && <AdventHost cardId={card.id} />}

    </>
  );
  const effectBox = (
    <>
      {/* เอฟเฟกต์ (เลื่อนอ่านได้) */}
      <div data-inspector-effects className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
        <MagicTypeChip def={def} />
        {def.braveCondition?.imagine ? (
          // อิมาจินเบรฟ: เอฟเฟกต์ของการ์ดเอง แล้วกล่องฝั่งขวา / ซ้าย (บรรทัดที่ไม่ระบุฝั่ง = ทั้งสองฝั่ง)
          <div className={list}>
            {effects.map((e, i) => (e.granted ? null : renderEffect(e, i)))}
            {(['right', 'left'] as const)
              .filter((sd) => sd === 'right' || !!def.braveCondition!.left)
              .map((sd) => {
                const h = card.imagine?.[sd];
                const hostId = h && state.players[card.owner].field.includes(h) ? h : card.imagine ? null : undefined;
                return (
                  <ImagineSideBox key={sd} def={def} side={sd} hostId={hostId}>
                    {effects.map((e, i) => (e.granted && (!e.side || e.side === sd) ? renderEffect(e, i) : null))}
                  </ImagineSideBox>
                );
              })}
          </div>
        ) : effects.length === 0 ? (
          def.braveCondition ? <BraveSection def={def} /> :
          <p className="text-sm text-slate-500">{t('ไม่มีเอฟเฟกต์')}</p>
        ) : (
          <div className={list}>
            {effects.map((e, i) => {
              const row = renderEffect(e, i);
              return i === braveAt ? [<BraveSection key="brave" def={def} />, row] : row;
            })}
            {braveAt === effects.length && <BraveSection def={def} />}
          </div>
        )}
        {onField && <GrantedFromBraves hostId={card.id} />}
      </div>
    </>
  );

  if (wide)
    return (
      <div className="flex min-h-0 flex-1 select-text flex-col overflow-hidden rounded-xl border border-sky-400/40 bg-gradient-to-b from-slate-800 to-slate-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
        {nameBar}
        <div className="flex min-h-0 flex-1">
          <div className="p-2.5 pr-1">{picture}</div>
          <div className="flex w-[15.5rem] shrink-0 flex-col gap-1.5 overflow-y-auto border-r border-sky-400/20 py-2.5 no-scrollbar">
            <div className="flex px-3">{stats}</div>
            {statusRows}
          </div>
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            {typeBar}
            {conditionBar}
            {effectBox}
          </div>
        </div>
      </div>
    );

  return (
    // select-text: ก๊อปชื่อ/ข้อความการ์ดได้ (ไว้ค้นหาการ์ด · ผู้เล่นขอ หลัง 86.0.0 ปิดการเลือกข้อความทั้งหน้า)
    <div className="m-2 flex min-h-0 flex-1 select-text flex-col overflow-hidden rounded-xl border border-sky-400/40 bg-gradient-to-b from-slate-800 to-slate-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
      {nameBar}
      <div className="flex gap-3 p-3">
        {picture}
        {stats}
      </div>
      {typeBar}
      {conditionBar}
      {statusRows}
      {effectBox}
    </div>
  );
  function renderEffect(raw: TextEffect, i: number) {
    const e = shownEffect(def, raw, i);
    const active = level === null || !e.levels || e.levels.includes(level);
    const auto = scripted.has(i);
    const hot = firing.includes(i);
    const accel = accelSplit(e);
    const advent = adventSplit(e);
    const ts = !e.timing && !accel && !advent ? timingSplit(e.text) : null;
    const ult = ultOf(ts);
    // หัวเหมือนบรรทัดก่อนหน้า = ต่อกันใต้หัวเดิม (ยังแสดงหัวถ้ามีป้ายกำลังทำงาน / ทำเอง)
    const cont = sameHeadAsPrev(def, i) && !hot && auto;
    return (
      <div
        key={i}
        ref={hot && firing[0] === i ? firingRef : undefined}
        className={`${hot ? 'effect-firing -mx-1.5 rounded-lg px-1.5 py-1' : active ? '' : zoom ? 'opacity-60' : 'opacity-45'} ${zoom ? 'border-b border-white/10 pb-3 last:border-b-0' : ''} ${cont ? (zoom ? '-mt-3' : '-mt-2') : ''}`}
      >
        {/* แผงลอยแคบ: ป้ายหัวบรรทัดตัวหนา ใหญ่ขึ้นพอดีแผง (หน้าขยาย zoom = ใหญ่เท่าข้อความ) */}
        <div hidden={cont} className={`mb-0.5 flex flex-wrap items-center gap-1 [&>span.rounded]:font-black ${zoom ? '[&>span.rounded]:px-1.5 [&>span.rounded]:text-[15px] [&>span.rounded]:leading-snug' : '[&>span.rounded]:text-[12px] [&>span.rounded]:leading-snug'}`}>
          {/* [รวมร่าง] / ขณะรวมร่าง อยู่หน้าเลเวลแบบบนการ์ดจริง (【合体時】/【合体中】Lv2・Lv3 · เจ้าของโปรเจกต์ขอ) */}
          {e.granted && <span className="rounded bg-teal-600 px-1 text-[10px] font-bold text-white">{t('ผู้รวมร่างได้รับ')}</span>}
          {e.whileBraved && <span className="rounded bg-teal-600 px-1 text-[10px] font-bold text-white">{t('ขณะรวมร่าง')}</span>}
          {ult && <UltBadge u={ult} />}
          {e.levels?.map((l) => (
            <span key={l} className={`rounded px-1 text-[10px] font-bold ${level === l ? 'bg-yellow-300 text-slate-900' : 'bg-slate-700 text-slate-200'}`}>
              Lv{l}
            </span>
          ))}
          {ts && <TimingChips ts={ult ? { ...ts, keyword: '' } : ts} flashShown={!!(e.keyword || e.flash)} />}
          {e.timing && (e.timing !== 'burst' || !splitBurst(e.text)) && (
            <span className={`rounded px-1 text-[10px] font-bold text-white ${e.timing === 'burst' ? 'bg-orange-600' : 'bg-indigo-600'}`}>
              {TIMING_LABEL[e.timing]}
            </span>
          )}
          {/* Flash [Quick] / [Intense Quick] ฯลฯ ของสปิริตในมือ (เหมือนหน้าดูการ์ด) */}
          {!e.timing && !accel && !advent && (e.keyword || e.flash) && <FlashKeywordBadge keyword={e.keyword} />}
          {accel && <AccelHeader a={accel} />}
          {advent && <AdventHeader a={advent} />}
          {e.hand && <span className="rounded bg-sky-700 px-1 text-[10px] font-bold text-white">{t('บนมือ')}</span>}
          {hot && <span className="rounded bg-amber-400 px-1 text-[10px] font-black text-slate-900">{live ? t('กำลังทำงาน') : t('ทำงานในเหตุการณ์นี้')}</span>}
          {/* บรรทัดที่ engine ยังไม่รองรับ = เตือนว่าผู้เล่นต้องจัดการเอง (ที่ทำงานอัตโนมัติไม่ต้องมีป้าย · เจ้าของโปรเจกต์กำหนด) */}
          {!auto && (
            <span className="ml-auto rounded px-1 text-[10px] text-amber-300" title={t('engine ยังไม่รองรับ ผู้เล่นต้องจัดการเอง')}>
              ● {t('ทำเอง')}
            </span>
          )}
        </div>
        <p
          className={`${zoom ? 'text-[17px] leading-[1.85] tracking-[0.01em]' : 'text-[15px] leading-relaxed'} ${hot ? 'font-semibold text-amber-200' : active ? (zoom ? 'text-slate-50' : 'text-sky-200') : 'text-slate-300'} ${advent ? 'rounded-b-md border border-t-0 border-amber-200/60 bg-white/[0.05] px-2 py-1' : ''}`}
        >
          {e.timing === 'burst' ? <BurstText text={e.text} /> : <AbilityText text={accel ? accel.body : advent ? advent.body : ts ? ts.body : e.text} />}
        </p>
      </div>
    );
  }
}

/** BS30: การ์ดบนสนามมีการ์ดซ้อนอยู่ข้างใต้ (Advent) → ชิปท้ายแถวเลเวล เปิดพัดบนกระดาน */
function AdventUnderButton({ cardId, n }: { cardId: string; n: number }) {
  const open = useGame((s) => s.adventFanHost === cardId);
  return (
    <button
      type="button"
      data-advent-under={cardId}
      title={t('การ์ดที่ซ้อนอยู่ข้างใต้ (Advent) · แตะเพื่อดูบนกระดาน')}
      className={`ml-auto flex items-center gap-1 rounded border px-1.5 py-0.5 font-bold transition ${open ? 'border-amber-300 bg-amber-300 text-slate-950' : 'border-amber-300/70 bg-amber-950/50 text-amber-100 hover:bg-amber-900/60'}`}
      onClick={() => useGame.setState((s) => ({ adventFanHost: s.adventFanHost === cardId ? null : cardId }))}
    >
      <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden>
        <rect x="7" y="2.5" width="9" height="12" rx="1.5" />
        <path d="M4 6v10.5A1.5 1.5 0 0 0 5.5 18H12" />
      </svg>
      <span className="whitespace-nowrap">{t('การ์ดใต้ ×{n}', { n })} {open ? '▴' : '▸'}</span>
    </button>
  );
}

/** BS30: กำลังดูการ์ดต้น Advent → ปุ่มกลับไปดูการ์ดที่ซ้อนทับอยู่ */
function AdventHost({ cardId }: { cardId: string }) {
  const host = useGame((s) => Object.values(s.state.cards).find((c) => c.advented?.includes(cardId)));
  if (!host) return null;
  return (
    <div className="mx-3 mt-2 flex items-center justify-between gap-2 rounded-lg border border-amber-300/50 bg-amber-950/30 px-2 py-1.5 text-[11px] text-amber-100">
      <span className="truncate">{t('อยู่ใต้ {name}', { name: cardName(db.get(host.cardNo)) })}</span>
      <button type="button" className="shrink-0 rounded bg-amber-300 px-2 py-0.5 text-[11px] font-bold text-slate-950" onClick={() => useGame.setState({ pinned: host.id, hovered: null })}>
        {t('กลับไปดูการ์ดบนสนาม')}
      </button>
    </div>
  );
}

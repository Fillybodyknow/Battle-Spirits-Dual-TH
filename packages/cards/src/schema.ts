import { z } from 'zod';
import type { Ability } from './abilities';

/** 6 สีหลักของเกม (หมวด 3) */
export const COLORS = ['red', 'purple', 'green', 'white', 'yellow', 'blue'] as const;
/** สีที่ใช้กับ gem symbol / สัญลักษณ์ลดคอสต์ได้ รวม "สี Ultimate" */
export const SYMBOL_COLORS = [...COLORS, 'ultimate'] as const;
export const CARD_TYPES = ['spirit', 'ultimate', 'brave', 'nexus', 'magic'] as const;

export const ColorSchema = z.enum(COLORS);
export const SymbolColorSchema = z.enum(SYMBOL_COLORS);
export const CardTypeSchema = z.enum(CARD_TYPES);

/** สี → จำนวน (ใช้ทั้ง reduction และ gem symbol) */
export const SymbolMapSchema = z.partialRecord(SymbolColorSchema, z.number().int().positive());

export const LevelSchema = z.object({
  level: z.number().int().min(1).max(6),
  /** จำนวน Core ขั้นต่ำบนการ์ดเพื่อให้ถึงเลเวลนี้ */
  cores: z.number().int().min(0),
  /** BP ที่เลเวลนี้ (Nexus ไม่มี) */
  bp: z.number().int().min(0).optional(),
});

export const BraveConditionSchema = z.object({
  /** จำนวน Spirit ที่รวมร่างได้พร้อมกัน (Imagine Brave = 2) */
  maxSpirits: z.number().int().min(1).max(2).default(1),
  /** ผู้รวมร่างต้องมีคอสต์ตั้งแต่ค่านี้ */
  minCost: z.number().int().min(0).optional(),
  /** BS27 เทพมารเพลิง: ผู้รวมร่างต้องมีคอสต์ไม่เกินค่านี้ */
  maxCost: z.number().int().min(0).optional(),
  /** CP14 เบรฟทอรัส: ผู้รวมร่างต้องมีคอสต์เท่ากับค่านี้พอดี ("คอสต์ 8" = コスト8 ไม่มี 以上) */
  exactCost: z.number().int().min(0).optional(),
  /** ผู้รวมร่างต้องเป็นสปิริตเผ่านี้ (BS07 ชุดตุ๊กตาฟูริน) */
  family: z.string().optional(),
  /** BS27 เลโอไมเนอร์: ผู้รวมร่างอยู่ในเผ่าใดเผ่าหนึ่งเหล่านี้ ("เผ่า [A]/[B]/[C]") */
  families: z.array(z.string()).optional(),
  /** BS27 เลโอเบรฟ: "เผ่า [A] หรือคอสต์ตั้งแต่ N" = เงื่อนไขเผ่า หรือ คอสต์ อย่างใดอย่างหนึ่ง */
  orMinCost: z.boolean().optional(),
  /** ผู้รวมร่างต้องเป็นสปิริตที่ไม่มีข้อความเอฟเฟกต์ (BS09 ไดกิว-อาร์มส์) */
  noEffectText: z.boolean().optional(),
  /** BS26 เบรฟอาร์โก: ผู้รวมร่างต้องมีคีย์เวิร์ดนี้ (เช่น Summon Bolt) */
  textIncludes: z.string().optional(),
  /** BS12 โอคุริดาระ: "รวมร่างกับสปิริต/อัลติเมท" = รวมร่างกับอัลติเมทได้ด้วย */
  ultimate: z.boolean().optional(),
  /** SD26 อัลแทร์ / โซลคาลิเบอร์: "รวมร่างกับอัลติเมท" = รวมร่างกับอัลติเมทเท่านั้น */
  ultimateOnly: z.boolean().optional(),
  /** SD27 โซดิแอคซอร์ด: "สปิริตเผ่า [X] หรืออัลติเมทคอสต์ตั้งแต่ N" = สปิริตต้องตรงเผ่า · อัลติเมทต้องคอสต์ถึง */
  orUltimateMinCost: z.boolean().optional(),
  /** BS21 คาราคุริเพลิแกน: ผู้รวมร่างต้องมีเจ็มสีนี้ ("รวมร่างกับสปิริตที่มีเจ็มเขียว") */
  symbol: ColorSchema.optional(),
  /** เอฟเฟกต์ติดตัวที่ให้ผู้รวมร่าง: BP+ */
  bp: z.number().int().min(0).optional(),
  /** อิมาจินเบรฟ (กติกา 17): รวมร่างได้ฝั่งขวา + ฝั่งซ้าย · เงื่อนไขหลัก = ฝั่งขวา */
  imagine: z.boolean().optional(),
  /** อิมาจินเบรฟ: เงื่อนไขรวมร่าง/BP+ ฝั่งซ้าย */
  left: z.object({ minCost: z.number().int().min(0).optional(), maxCost: z.number().int().min(0).optional(), families: z.array(z.string()).optional(), bp: z.number().int().min(0).optional() }).optional(),
  /** เงื่อนไขอื่นเก็บเป็นข้อมูลดิบไว้ก่อน */
  requirement: z.unknown().optional(),
});

export const CardDefSchema = z
  .object({
    cardNo: z.string().min(1),
    name: z.string().min(1),
    type: CardTypeSchema,
    cost: z.number().int().min(0),
    colors: z.array(ColorSchema).min(1),
    reduction: SymbolMapSchema.default({}),
    symbols: SymbolMapSchema.default({}),
    family: z.array(z.string()).default([]),
    /** ทีม (BS07 ดีว่า): "ทีม: ไชนี่ฮาร์ท" */
    teams: z.array(z.string()).default([]),
    /** ไทป์ของเมจิค (BS07): "ไทป์: เพลง" */
    magicTypes: z.array(z.string()).default([]),
    levels: z.array(LevelSchema).default([]),
    /** การ์ดมีเอฟเฟกต์ Burst หรือไม่ (ใช้ตรวจตอนเซ็ท Burst) */
    burst: z.boolean().default(false),
    /** นิยามเอฟเฟกต์แบบข้อมูล: จะกำหนดรูปแบบในขั้นที่ 3 */
    effects: z.array(z.unknown()).default([]),
    /** สคริปต์ที่ engine ประมวลผลได้ (ดู abilities.ts) ตรวจชนิดตอนเขียนสคริปต์ ไม่ตรวจซ้ำตอน runtime */
    abilities: z.array(z.custom<Ability>()).default([]),
    summonCondition: z.unknown().optional(),
    braveCondition: BraveConditionSchema.optional(),
    rarity: z.string().optional(),
    /** ชุดในเกม (BS01, BS02 …): โฟลเดอร์/ไฟล์ใน assets/files · รหัสการ์ดเป็นรหัสที่พิมพ์บนการ์ดจริงซึ่งอาจมาจากชุดอื่น */
    set: z.string().optional(),
    illustrator: z.string().optional(),
    flavorText: z.string().optional(),
  })
  .superRefine((card, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: 'custom', message, path: ['levels'] });
    const { type, levels } = card;

    if (type === 'magic') {
      if (levels.length > 0) issue('Magic ต้องไม่มีเลเวล');
      return;
    }
    if (levels.length === 0) {
      issue(`${type} ต้องมีเลเวลอย่างน้อย 1 ระดับ`);
      return;
    }
    for (let i = 1; i < levels.length; i++) {
      const prev = levels[i - 1]!;
      const cur = levels[i]!;
      if (cur.level <= prev.level || cur.cores < prev.cores) {
        issue('เลเวลต้องเรียงจากน้อยไปมาก และจำนวน Core ต้องไม่ลดลง');
      }
    }
    if (type !== 'nexus' && levels.some((l) => l.bp === undefined)) {
      issue(`${type} ต้องระบุ BP ทุกเลเวล`);
    }
    // อิมาจินเบรฟ (กติกา 17 ข้อ 6): Lv1 ใช้คอร์ 0 ได้
    if (type !== 'nexus' && levels[0]!.cores < 1 && !card.braveCondition?.imagine) {
      issue(`${type} ต้องใช้ Core อย่างน้อย 1 ดวงที่เลเวลต่ำสุด`);
    }
    if (type === 'ultimate' && levels[0]!.level < 3) {
      issue('Ultimate เริ่มที่ Lv3');
    }
    if (type === 'brave' && !card.braveCondition) {
      ctx.addIssue({ code: 'custom', message: 'Brave ต้องมี braveCondition', path: ['braveCondition'] });
    }
  });

export type Color = z.infer<typeof ColorSchema>;
export type SymbolColor = z.infer<typeof SymbolColorSchema>;
export type CardType = z.infer<typeof CardTypeSchema>;
export type SymbolMap = z.infer<typeof SymbolMapSchema>;
export type LevelDef = z.infer<typeof LevelSchema>;
export type CardDef = z.output<typeof CardDefSchema>;
/** รูปแบบก่อน parse (ฟิลด์ที่มี default ไม่ต้องใส่) ใช้ตอนเขียน JSON */
export type CardDefInput = z.input<typeof CardDefSchema>;

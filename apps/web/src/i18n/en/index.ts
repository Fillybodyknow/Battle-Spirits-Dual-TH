/**
 * คำแปลอังกฤษของข้อความ UI: คีย์ = ข้อความไทยในโค้ดตรงตัว (รวม `{ตัวแปร}`)
 * แยกไฟล์ตามส่วนของแอป (กันชนกันเวลาแก้พร้อมกัน) · คำศัพท์เกมตาม docs/plans/i18n-english/style-guide.md
 */
import { COMMON } from './common';
import { GAME } from './game';
import { BOARD } from './board';
import { MENUS } from './menus';
import { DECKS } from './decks';
import { TUTORIAL } from './tutorial';

export const EN: Record<string, string> = { ...COMMON, ...MENUS, ...DECKS, ...BOARD, ...GAME, ...TUTORIAL };

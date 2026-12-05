/**
 * แพลตฟอร์มของเครื่องนี้ (แสดงข้างปิงบนป้ายชื่อระหว่างเล่นออนไลน์ · ส่งไปกับปิง `pf` ใน online/net.ts)
 * ข้อมูลแสดงผลเท่านั้น ไม่กระทบ engine
 */
export type Platform = 'windows' | 'mac' | 'linux' | 'android' | 'androidTablet' | 'iphone' | 'ipad' | 'other';

export const PLATFORM_LABEL: Record<Platform, string> = {
  windows: 'Windows',
  mac: 'Mac',
  linux: 'Linux',
  android: 'Android',
  androidTablet: 'Android',
  iphone: 'iPhone',
  ipad: 'iPad',
  other: 'อื่น ๆ',
};

/** ชนิดเครื่องของแพลตฟอร์ม (เลือกไอคอน) */
export function platformKind(p: Platform): 'desktop' | 'phone' | 'tablet' {
  if (p === 'iphone') return 'phone';
  if (p === 'ipad' || p === 'androidTablet') return 'tablet';
  if (p === 'android') return 'phone';
  return 'desktop';
}

let cached: Platform | null = null;
export function detectPlatform(): Platform {
  if (cached) return cached;
  const ua = navigator.userAgent;
  // iPadOS 13+ บอกตัวเองเป็น Macintosh: แยกด้วยจอสัมผัส
  const touchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  cached = /iPad/.test(ua) || touchMac
    ? 'ipad'
    : /iPhone|iPod/.test(ua)
      ? 'iphone'
      : /Android/.test(ua)
        ? /Mobi/.test(ua) ? 'android' : 'androidTablet'
        : /Windows/.test(ua)
          ? 'windows'
          : /Macintosh|Mac OS X/.test(ua)
            ? 'mac'
            : /Linux|CrOS/.test(ua)
              ? 'linux'
              : 'other';
  return cached;
}

/** ค่าที่ได้จากเครื่องอื่น (เวอร์ชันเก่าไม่ส่ง / ค่าแปลก = ไม่แสดง) */
export function asPlatform(v: unknown): Platform | undefined {
  return typeof v === 'string' && v in PLATFORM_LABEL ? (v as Platform) : undefined;
}

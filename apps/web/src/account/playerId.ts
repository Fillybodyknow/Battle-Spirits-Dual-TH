/** Player ID 9 หลักจาก uid (อ่านง่าย ใช้อ้างอิงบัญชี: หน้าไตเติล / ป้ายโปรไฟล์ / หน้าบัญชี · เซิร์ฟเวอร์ใช้สูตรเดียวกันตอนค้นหาเพื่อน) */
export function playerId(uid: string): string {
  let h = 2166136261;
  for (let i = 0; i < uid.length; i++) h = Math.imul(h ^ uid.charCodeAt(i), 16777619) >>> 0;
  const n = String(h % 1_000_000_000).padStart(9, '0');
  return `${n.slice(0, 3)}-${n.slice(3, 6)}-${n.slice(6)}`;
}

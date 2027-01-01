/** เปิดหน้าทดลองเปิดซองได้ไหม: dev server หรือ URL มี ?packs (แยกไฟล์: packLogic ใช้ที่เซิร์ฟเวอร์ด้วย ไม่มี import.meta.env) */
export function packLabEnabled(): boolean {
  if (import.meta.env?.DEV) return true;
  return typeof location !== 'undefined' && new URLSearchParams(location.search).has('packs');
}

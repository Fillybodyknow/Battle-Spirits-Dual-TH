/**
 * ที่วางของลอย (createPortal / element ชั่วคราวของแอนิเมชัน): กล่อง #portal ใน #app (index.html)
 * #app = กรอบของทั้งแอป (ตั้ง "เว้นขอบจอ" แล้วกรอบนี้หดเข้าจากขอบจอ และเป็นกรอบอ้างอิงของ position: fixed)
 * วางที่ body ตรง ๆ = ของลอยหลุดกรอบ ตำแหน่งเพี้ยนไปเท่าระยะเว้นขอบ
 */
export const portalRoot = (): HTMLElement => document.getElementById('portal') ?? document.body;

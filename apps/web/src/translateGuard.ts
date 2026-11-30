/**
 * กันจอดำตอนผู้เล่นเปิด "แปลภาษา" ของเบราว์เซอร์ (Google Translate ใน Chrome/Edge)
 * ตัวแปลห่อข้อความด้วย <font> แล้วย้ายโหนด → React ลบ/แทรกโหนดเดิมไม่เจอ → โยน error แล้วแอปพังทั้งหน้า
 * (ปัญหาที่รู้กันของ React: facebook/react#11538) วิธีแก้มาตรฐาน = ถ้าโหนดไม่ได้เป็นลูกของ parent นั้นแล้ว ให้ข้ามแทนการโยน error
 * แปลภาษายังใช้ได้ตามปกติ (ข้อความที่แปลแล้วบางจุดอาจไม่อัปเดตจนกว่าจะเปลี่ยนหน้า)
 */
export function installTranslateGuard() {
  if (typeof Node !== 'function' || !Node.prototype) return;
  const removeChild = Node.prototype.removeChild;
  Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (child.parentNode !== this) {
      // โหนดถูกตัวแปลย้ายไปแล้ว: ลบจาก parent จริงของมันแทน (ถ้ามี)
      if (child.parentNode) child.parentNode.removeChild(child);
      return child;
    }
    return removeChild.call(this, child) as T;
  };
  const insertBefore = Node.prototype.insertBefore;
  Node.prototype.insertBefore = function <T extends Node>(this: Node, node: T, ref: Node | null): T {
    // จุดอ้างอิงไม่ได้อยู่ใต้ parent นี้แล้ว: ต่อท้ายแทน
    if (ref && ref.parentNode !== this) return insertBefore.call(this, node, null) as T;
    return insertBefore.call(this, node, ref) as T;
  };
}

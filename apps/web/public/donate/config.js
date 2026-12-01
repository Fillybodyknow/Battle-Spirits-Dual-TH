// ข้อมูลช่องทางสนับสนุน (ใช้ร่วมกันระหว่าง /donate/ และหน้าสร้างใบขอบคุณ /donate/thanks/)
// ภาพ QR PromptPay = ไฟล์ qr.png ในโฟลเดอร์นี้ (apps/web/public/donate/qr.png)
window.DONATE = {
  // ชื่อบัญชีที่จะขึ้นตอนสแกน PromptPay (หน้า /donate/ และใบขอบคุณ · ว่าง = ไม่แสดง)
  accountName: '',
  // ลิงก์หน้าสนับสนุน (แสดงบนใบขอบคุณ)
  link: 'battle-eternal-duel.app/donate',
};

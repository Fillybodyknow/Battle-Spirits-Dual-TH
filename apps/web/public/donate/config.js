// ข้อมูลช่องทางสนับสนุน (ใช้ร่วมกันระหว่าง /donate/ และหน้าสร้างใบขอบคุณเอง /donate/thanks/)
// /donate/ = ปุ่มไปหน้าชำระเงิน EasyDonate · ภาพ QR PromptPay (qr.png ในโฟลเดอร์นี้) ใช้แค่ในหน้า /donate/thanks/
window.DONATE = {
  // ลิงก์หน้าชำระเงิน EasyDonate ของเจ้าของเกม (ปุ่มในหน้า /donate/ · ว่าง = ปุ่มขึ้น "ยังไม่เปิดรับสนับสนุน")
  easydonateUrl: 'https://ezdn.app/fbkfillybodyknow',
  // ชื่อบัญชีที่จะขึ้นตอนสแกน PromptPay (หน้า /donate/ และใบขอบคุณ · ว่าง = ไม่แสดง)
  accountName: '',
  // ลิงก์หน้าสนับสนุน (แสดงบนใบขอบคุณ)
  link: 'battle-eternal-duel.app/donate',
};

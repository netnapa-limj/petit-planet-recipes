// ตั้งค่าเพิ่มเติมของหน้าเว็บ
// ตัวสแกนกระเป๋าใช้การเทียบไอคอนในเบราว์เซอร์ (ไฟล์ในโฟลเดอร์ scan/) ไม่ต้องตั้งค่าอะไร
window.PP_CONFIG = {
  // ปุ่ม "รายงานปัญหา" ในหน้าสแกน ส่งรายงานไปที่ Cloudflare Worker นี้ (ลบบรรทัดนี้ถ้าจะปิดปุ่ม)
  reportUrl: "https://pp-ai.netnapa-limj.workers.dev/report",
  // (ปิดใช้อยู่) ลิงก์ CSV ของ Google Sheet ราคา
  sheetCsv: "https://docs.google.com/spreadsheets/d/1L38cyifzm1h9xk_kmnxBhDaWg85TJR719wgQUdDRIUk/gviz/tq?tqx=out:csv"
};

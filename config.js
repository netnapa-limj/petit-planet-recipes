// ใส่ URL ของ Cloudflare Worker ตรงนี้ (เช่น https://pp-ai.yourname.workers.dev)
// เว้นว่างไว้ = ซ่อนปุ่ม AI อ่านรูป แต่ส่วนอื่นใช้ได้ปกติ
window.PP_CONFIG = {
  workerUrl: "https://pp-ai.netnapa-limj.workers.dev/",
  // ลิงก์ CSV ของ Google Sheet ราคา (ต้องแชร์แบบ "ทุกคนที่มีลิงก์ดูได้") แก้ราคาในชีตแล้วเว็บอัปเดตเอง
  // เว้นว่าง = ใช้ราคาที่ฝังอยู่ใน index.html
  sheetCsv: "https://docs.google.com/spreadsheets/d/1L38cyifzm1h9xk_kmnxBhDaWg85TJR719wgQUdDRIUk/gviz/tq?tqx=out:csv"
};

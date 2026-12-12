# สมุดสูตรอาหาร Petit Planet

เว็บแฟนเมดสำหรับเพื่อนในกลุ่ม มีสูตรอาหารทุกเมนู ราคาขายที่จดจากในเกม ตัวกรอง และ "ตู้วัตถุดิบ" ที่บอกว่าทำเมนูไหนได้บ้าง
มีปุ่มให้ AI (Gemini) อ่านรูปแคปกระเป๋าด้วย ใช้ได้เฉพาะคนที่มีรหัส

**เครดิต:** รูปอาหารและชื่อเมนูภาษาไทยจาก [gameta.gg](https://gameta.gg/petit-planet/th/recipes/) · สูตร พลังงาน บัพ และราคาขาย: ข้อมูลจาก amoshades และผองเพื่อน · เกม Petit Planet เป็นของผู้พัฒนาเกม เว็บนี้ไม่ได้เกี่ยวข้องกับทางเกม

## โครงสร้าง
- `index.html` หน้าเว็บทั้งหมด (ข้อมูลสูตรอยู่ในไฟล์นี้)
- `img/` รูปอาหาร
- `config.js` ใส่ URL ของ Worker
- `worker/worker.js` โค้ด Cloudflare Worker ที่ถือ Gemini key และตรวจรหัส

## ตั้งค่า (ทำครั้งเดียว)

### 1. เปิด GitHub Pages
1. Settings > General > Danger Zone > Change visibility > Public (GitHub Pages แบบฟรีต้องเป็น repo สาธารณะ)
2. Settings > Pages > Source: Deploy from a branch > Branch `main` / `(root)` > Save
3. รอ 1–2 นาที เว็บจะอยู่ที่ `https://<username>.github.io/<repo>/`

### 2. สร้าง Gemini API key
1. เข้า https://aistudio.google.com/apikey แล้วกด Create API key
2. ดูชื่อโมเดล Flash ที่ใช้ได้ในหน้า rate limit ของ AI Studio (ถ้าไม่แน่ใจ ใช้ค่าเริ่มต้น `gemini-flash-latest`)

### 3. สร้าง Cloudflare Worker (ฟรี)
1. เข้า https://dash.cloudflare.com > Workers & Pages > Create > Create Worker > ตั้งชื่อ เช่น `pp-ai` > Deploy
2. กด Edit code > ลบโค้ดเดิม > วางโค้ดจาก `worker/worker.js` > Deploy
3. Settings > Variables and Secrets > Add:
   - `GEMINI_API_KEY` (Secret) = key จากข้อ 2
   - `CODES` (Secret) = JSON ของรหัสเพื่อน รูปแบบ `{"friend1-xxxxx":"ชื่อเพื่อน1","friend2-yyyyy":"ชื่อเพื่อน2"}`
   - `ALLOWED_ORIGINS` (Text) = `https://<username>.github.io`
   - `DAILY_LIMIT` (Text) = `20` (ไม่ใส่ก็ได้)
   - `MODEL` (Text) = ชื่อโมเดล (ไม่ใส่ก็ได้)
4. (แนะนำ) นับโควต้าต่อคน: Storage & Databases > KV > Create namespace ชื่อ `pp-usage` แล้วกลับไปที่ Worker > Settings > Bindings > Add > KV namespace > Variable name `USAGE` แล้วเลือก `pp-usage`
5. คัดลอก URL ของ Worker (เช่น `https://pp-ai.<name>.workers.dev`)

### 4. ต่อหน้าเว็บกับ Worker
แก้ `config.js` ใส่ `workerUrl: "https://pp-ai.<name>.workers.dev"` แล้ว commit

## เพิ่มหรือลบเพื่อน
แก้ค่า `CODES` ใน Cloudflare แล้วกด Deploy ไม่ต้องแก้โค้ด **ห้ามใส่รหัสเพื่อนหรือ API key ลงใน repo นี้**

## หมายเหตุ
- โควต้าฟรีของ Gemini นับรวมทั้งโปรเจกต์ ทุกคนใช้ก้อนเดียวกัน ส่วนโควต้ารายคนนับตามวัน UTC (รีเซ็ต 7 โมงเช้าเวลาไทย)
- ตู้วัตถุดิบถือว่ามีของหลายชิ้น และการแบ่งสีผลไม้/ผักเป็นการประมาณ

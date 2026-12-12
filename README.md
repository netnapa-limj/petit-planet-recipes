# สมุดสูตรอาหาร Petit Planet

เว็บแฟนเมดสำหรับเพื่อนในกลุ่ม มีสูตรอาหารทุกเมนู ราคาขายที่จดจากในเกม ตัวกรอง และ "ตู้วัตถุดิบ" ที่บอกว่าทำเมนูไหนได้บ้าง
มีปุ่มให้ AI อ่านรูปแคปกระเป๋าด้วย (Gemini Flash และสลับไป Gemma เมื่อโควต้าหมด) กดใช้ได้เลยไม่ต้องใส่รหัส จำกัดจำนวนรูปต่อเครื่องต่อวัน

**เครดิต:** สูตร รูปอาหาร และชื่อเมนูภาษาไทยจาก [gameta.gg](https://gameta.gg/petit-planet/th/recipes/) · ราคาขาย: ข้อมูลจาก amoshades และผองเพื่อน · เกม Petit Planet เป็นของผู้พัฒนาเกม เว็บนี้ไม่ได้เกี่ยวข้องกับทางเกม

## โครงสร้าง
- `index.html` หน้าเว็บทั้งหมด (ข้อมูลสูตรอยู่ในไฟล์นี้)
- `img/` รูปอาหาร
- `config.js` ใส่ URL ของ Worker
- `worker/worker.js` โค้ด Cloudflare Worker ที่ถือ Gemini key และนับโควต้า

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
   - `ALLOWED_ORIGINS` (Text) = `https://<username>.github.io`
   - `DAILY_LIMIT` (Text) = รูปต่อเครื่องต่อวัน `20` (ไม่ใส่ก็ได้)
   - `TOTAL_DAILY_LIMIT` (Text) = รูปรวมทั้งเว็บต่อวัน `300` (ไม่ใส่ก็ได้)
   - `MODEL` / `FALLBACK_MODEL` (Text) = โมเดลหลัก/สำรอง (ไม่ใส่ก็ได้ ค่าเริ่มต้น gemini-flash-latest / gemma-4-26b-a4b-it)
4. (ควรทำ เพื่อกันคนใช้โควต้าหมด) นับโควต้า: Storage & Databases > KV > Create namespace ชื่อ `pp-usage` แล้วกลับไปที่ Worker > Settings > Bindings > Add > KV namespace > Variable name `USAGE` แล้วเลือก `pp-usage`
5. คัดลอก URL ของ Worker (เช่น `https://pp-ai.<name>.workers.dev`)

### 4. ต่อหน้าเว็บกับ Worker
แก้ `config.js` ใส่ `workerUrl: "https://pp-ai.<name>.workers.dev"` แล้ว commit

**ห้ามใส่ API key ลงใน repo นี้** ใส่ไว้ใน Cloudflare เท่านั้น

## หมายเหตุ
- โควต้าฟรีของ Gemini นับรวมทั้งโปรเจกต์ ทุกคนใช้ก้อนเดียวกัน ส่วนโควต้ารายเครื่องนับตาม IP และวัน UTC (รีเซ็ต 7 โมงเช้าเวลาไทย)
- ตู้วัตถุดิบถือว่ามีของหลายชิ้น และการแบ่งสีผลไม้/ผักเป็นการประมาณ

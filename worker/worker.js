// Cloudflare Worker: รับรูปแคปจากหน้าเว็บ ตรวจรหัสเพื่อน แล้วส่งให้ Gemini อ่านวัตถุดิบ
// ตั้งค่าใน Cloudflare (Settings > Variables and Secrets):
//   GEMINI_API_KEY  (Secret)  key จาก Google AI Studio
//   CODES           (Secret)  JSON รหัส -> ชื่อ เช่น {"dia-ab12":"เดีย"}
//   DAILY_LIMIT     (Text)    จำนวนครั้งต่อคนต่อวัน ค่าเริ่มต้น 20
//   MODEL           (Text)    ชื่อโมเดล Gemini ค่าเริ่มต้น gemini-flash-latest
//   ALLOWED_ORIGINS (Text)    เว็บที่อนุญาต เช่น https://kataruna.github.io (คั่นด้วย ,)
// KV binding (ไม่บังคับ แต่ควรมี เพื่อนับโควต้าต่อคน): ตั้งชื่อ binding ว่า USAGE

const ITEMS = [
  ["แอปเปิล","Apple"],["พลัม","Plum"],["สตรอว์เบอร์รี","Strawberry"],["แก้วมังกร","Dragon fruit"],["มะม่วง","Mango"],["มะเฟือง","Starfruit"],["สับปะรด","Pineapple"],["เสาวรส","Passion fruit"],["อะโวคาโด","Avocado"],["เมลอน","Melon"],["บลูเบอร์รี","Blueberry"],["ผลกระบองเพชร","Cactus fruit"],
  ["มะเขือเทศ","Tomato"],["พริก","Chili pepper"],["แครอท","Carrot"],["มันฝรั่ง","Potato"],["ข้าวโพด","Corn"],["ฟักทอง","Pumpkin"],["กะหล่ำปลี","Cabbage"],["แตงกวา","Cucumber"],["มะเขือยาว","Eggplant"],["กระเทียม","Garlic"],["หน่อไม้","Bamboo shoot"],
  ["ข้าว","Rice"],["ข้าวสาลี","Wheat"],
  ["กุ้ง","Shrimp"],["กุ้งมังกร","Lobster"],["ปู","Crab"],["หอย","Shellfish / clam / oyster"],["หอยเม่น","Sea urchin"],
  ["ปลาทะเล","Sea fish"],["ปลาน้ำจืด","Freshwater fish"],["แซลมอน","Salmon"],
  ["นม","Milk"],["ไข่","Egg"],["เนื้อ","Meat"],["เห็ด","Mushroom"],["ดอกไม้","Flower"]
];
const NAMES = new Set(ITEMS.map(i => i[0]));
const PROMPT = `นี่คือภาพแคปหน้าจอจากเกม Petit Planet ที่แสดงวัตถุดิบในกระเป๋าหรือตู้เย็นของผู้เล่น ชื่อในภาพอาจเป็นภาษาไทยหรืออังกฤษ หรือมีแค่ไอคอน
ระบุวัตถุดิบที่เห็น แล้วจับคู่กับรายการนี้เท่านั้น (ใช้ชื่อไทยตามรายการ): ${ITEMS.map(([t, e]) => `${t} (${e})`).join(", ")}
ปลาให้แยกเป็น ปลาทะเล หรือ ปลาน้ำจืด ตามชนิด (แซลมอนให้ใช้ แซลมอน) หอยทุกชนิดยกเว้นหอยเม่นให้ใช้ หอย
เกรด: 1 = ธรรมดา, 2 = หายาก (กรอบหรือพื้นสีม่วง), 3 = ทอง/ราชา (กรอบหรือพื้นสีทอง) ถ้าของชนิดเดียวกันมีหลายเกรดให้ตอบเกรดสูงสุด ถ้าไม่แน่ใจให้ตอบ 1
ตอบเป็น JSON เท่านั้น รูปแบบ: {"items":[{"name":"กุ้ง","grade":2}],"other":["ของที่เห็นแต่ไม่อยู่ในรายการ"]}`;

export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin") || "";
    const allowed = (env.ALLOWED_ORIGINS || "*").split(",").map(s => s.trim()).filter(Boolean);
    const allowOrigin = allowed.includes("*") ? "*" : (allowed.includes(origin) ? origin : allowed[0]);
    const cors = { "Access-Control-Allow-Origin": allowOrigin, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Vary": "Origin" };
    const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    if (req.method !== "POST") return json({ error: "method" }, 405);
    if (!allowed.includes("*") && !allowed.includes(origin)) return json({ error: "origin" }, 403);

    let body;
    try { body = await req.json(); } catch { return json({ error: "bad_request" }, 400); }

    let codes = {};
    try { codes = JSON.parse(env.CODES || "{}"); } catch { return json({ error: "server_config" }, 500); }
    const code = String(body.code || "").trim().toLowerCase();
    const name = codes[code];
    if (!name) return json({ error: "bad_code" }, 401);

    const limit = parseInt(env.DAILY_LIMIT || "20", 10);
    const day = new Date().toISOString().slice(0, 10); // นับตามวัน UTC = รีเซ็ต 7 โมงเช้าเวลาไทย
    const key = `${code}:${day}`;
    const used = env.USAGE ? parseInt((await env.USAGE.get(key)) || "0", 10) : 0;
    const left = env.USAGE ? Math.max(0, limit - used) : null;

    if (body.check) return json({ ok: true, name, left });
    if (env.USAGE && used >= limit) return json({ error: "limit", left: 0 }, 429);

    const mime = ["image/jpeg", "image/png", "image/webp"].includes(body.mime) ? body.mime : "image/jpeg";
    const image = String(body.image || "");
    if (!image || image.length > 6_000_000 || !/^[A-Za-z0-9+/=]+$/.test(image)) return json({ error: "bad_image" }, 400);

    const model = env.MODEL || "gemini-flash-latest";
    let r;
    try {
      r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: PROMPT }, { inline_data: { mime_type: mime, data: image } }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0 }
        })
      });
    } catch { return json({ error: "gemini_error" }, 502); }
    if (!r.ok) {
      const detail = (await r.text()).slice(0, 300);
      console.log("gemini error", r.status, detail);
      return json({ error: r.status === 429 ? "gemini_quota" : "gemini_error" }, 502);
    }
    const data = await r.json();
    const text = (data.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("");
    let out = {};
    try { out = JSON.parse(text); } catch {
      const m = text.match(/\{[\s\S]*\}/); try { out = m ? JSON.parse(m[0]) : {}; } catch { out = {}; }
    }
    const items = (Array.isArray(out.items) ? out.items : [])
      .map(i => ({ name: String(i?.name || "").trim(), grade: Math.max(1, Math.min(3, parseInt(i?.grade, 10) || 1)) }))
      .filter(i => NAMES.has(i.name));
    const other = (Array.isArray(out.other) ? out.other : []).map(String).slice(0, 12);

    if (env.USAGE) await env.USAGE.put(key, String(used + 1), { expirationTtl: 60 * 60 * 48 });
    return json({ items, other, left: left == null ? null : left - 1 });
  }
};

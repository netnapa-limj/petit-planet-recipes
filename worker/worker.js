// Cloudflare Worker: รับรายงานปัญหาตัวสแกนจากหน้าเว็บ แล้วเก็บไว้ให้เจ้าของเว็บดู
// ตั้งค่าใน Cloudflare (Settings > Variables and Secrets):
//   REPORT_KEY      (Secret)  รหัสสำหรับเปิดหน้าดูรายงาน ตั้งเองได้ เช่นคำยาวๆ ที่เดายาก
//   ALLOWED_ORIGINS (Text)    เว็บที่อนุญาต เช่น https://netnapa-limj.github.io (คั่นด้วย ,)
//   DAILY_LIMIT     (Text)    รายงานต่อเครื่องต่อวัน ค่าเริ่มต้น 20
// KV binding (ต้องมี): ชื่อ USAGE
//
// ดูรายงาน: เปิด https://<worker>/reports?key=<REPORT_KEY>

const MAX_BYTES = 4 * 1024 * 1024; // ขนาดรายงานสูงสุดต่อครั้ง (รูปถูกย่อจากหน้าเว็บแล้ว)
const KEEP_DAYS = 60;

function cors(req, env) {
  const origin = req.headers.get('Origin') || '';
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  const ok = !allowed.length || allowed.includes(origin);
  return { ok, headers: { 'Access-Control-Allow-Origin': ok ? origin || '*' : 'null', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Vary': 'Origin' } };
}
const json = (o, status, headers) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers } });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function sha(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join('') }
function keyOK(url, env) { const k = url.searchParams.get('key') || ''; return !!env.REPORT_KEY && k.length > 0 && k === env.REPORT_KEY }

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!env.USAGE) return new Response('ยังไม่ได้ผูก KV ชื่อ USAGE', { status: 500 });

    // ---- รับรายงานจากหน้าเว็บ ----
    if (url.pathname === '/report') {
      const c = cors(req, env);
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: c.headers });
      if (req.method !== 'POST') return json({ error: 'method' }, 405, c.headers);
      if (!c.ok) return json({ error: 'origin' }, 403, c.headers);
      const len = +(req.headers.get('Content-Length') || 0);
      if (len > MAX_BYTES) return json({ error: 'too_big' }, 413, c.headers);
      const body = await req.text();
      if (body.length > MAX_BYTES) return json({ error: 'too_big' }, 413, c.headers);
      let r; try { r = JSON.parse(body) } catch { return json({ error: 'bad' }, 400, c.headers) }
      // จำกัดจำนวนต่อเครื่องต่อวัน
      const day = new Date().toISOString().slice(0, 10), who = await sha((req.headers.get('CF-Connecting-IP') || '') + day);
      const ck = `rl:${day}:${who}`, n = +(await env.USAGE.get(ck) || 0), lim = +(env.DAILY_LIMIT || 20);
      if (n >= lim) return json({ error: 'limit' }, 429, c.headers);
      await env.USAGE.put(ck, String(n + 1), { expirationTtl: 2 * 86400 });
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const rep = {
        id, at: new Date().toISOString(), who,
        note: String(r.note || '').slice(0, 2000),
        name: String(r.name || '').slice(0, 60),
        images: (Array.isArray(r.images) ? r.images : []).slice(0, 10).filter(s => typeof s === 'string' && s.startsWith('data:image/')),
        result: r.result ?? null,
        ua: String(req.headers.get('User-Agent') || '').slice(0, 200)
      };
      await env.USAGE.put(`rep:${id}`, JSON.stringify(rep), { expirationTtl: KEEP_DAYS * 86400, metadata: { at: rep.at, note: rep.note.slice(0, 80), name: rep.name, n: rep.images.length } });
      return json({ ok: true, id }, 200, c.headers);
    }

    // ---- หน้าดูรายงาน (เฉพาะเจ้าของเว็บ) ----
    if (url.pathname === '/reports' || url.pathname.startsWith('/reports/')) {
      if (!keyOK(url, env)) return new Response('ต้องใส่ ?key= ให้ถูก', { status: 401, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      const key = encodeURIComponent(url.searchParams.get('key'));
      const id = url.pathname.split('/')[2];
      if (id && url.searchParams.get('del') === '1' && req.method === 'POST') { await env.USAGE.delete(`rep:${id}`); return Response.redirect(`${url.origin}/reports?key=${key}`, 303) }
      if (id && url.searchParams.get('format') === 'json') { const v = await env.USAGE.get(`rep:${id}`); return v ? new Response(v, { headers: { 'Content-Type': 'application/json; charset=utf-8' } }) : new Response('ไม่พบ', { status: 404 }) }
      const page = (title, body) => new Response(`<!doctype html><html lang="th"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>body{font-family:system-ui,sans-serif;background:#f6efe2;color:#4a3a2a;margin:0;padding:16px;max-width:900px;margin:auto}a{color:#9a5a20}.r{background:#fffaf0;border:1px solid #e3d5bd;border-radius:12px;padding:12px;margin:10px 0}img{max-width:100%;border-radius:8px;margin:6px 0}pre{white-space:pre-wrap;background:#f1e6d2;padding:8px;border-radius:8px;font-size:12px;max-height:300px;overflow:auto}small{color:#8a7a66}button{background:#b5652a;color:#fff;border:0;border-radius:8px;padding:6px 12px}</style><body>${body}</body></html>`, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
      if (id) {
        const v = await env.USAGE.get(`rep:${id}`); if (!v) return page('ไม่พบ', `<p>ไม่พบรายงานนี้ <a href="/reports?key=${key}">กลับ</a></p>`);
        const r = JSON.parse(v);
        return page('รายงาน ' + id, `<p><a href="/reports?key=${key}">← รายงานทั้งหมด</a></p><div class="r"><small>${esc(r.at)} · ${esc(r.name || 'ไม่ระบุชื่อ')} · ${esc(r.ua)}</small><p>${esc(r.note) || '<i>ไม่มีข้อความ</i>'}</p>${r.images.map(s => `<img src="${esc(s)}">`).join('')}<pre>${esc(JSON.stringify(r.result, null, 1))}</pre><p><a href="/reports/${esc(id)}?key=${key}&format=json">ดาวน์โหลด JSON</a></p><form method="post" action="/reports/${esc(id)}?key=${key}&del=1" onsubmit="return confirm('ลบรายงานนี้?')"><button>ลบรายงานนี้</button></form></div>`);
      }
      const list = []; let cursor;
      do { const p = await env.USAGE.list({ prefix: 'rep:', cursor, limit: 1000 }); list.push(...p.keys); cursor = p.list_complete ? null : p.cursor } while (cursor && list.length < 3000);
      list.sort((a, b) => (b.metadata?.at || '').localeCompare(a.metadata?.at || ''));
      return page('รายงานปัญหาตัวสแกน', `<h2>รายงานปัญหาตัวสแกน (${list.length})</h2>${list.map(k => { const m = k.metadata || {}, i = k.name.slice(4); return `<div class="r"><a href="/reports/${esc(i)}?key=${key}"><b>${esc(m.note || '(ไม่มีข้อความ)')}</b></a><br><small>${esc(m.at)} · ${esc(m.name || 'ไม่ระบุชื่อ')} · รูป ${m.n || 0}</small></div>` }).join('') || '<p>ยังไม่มีรายงาน</p>'}`);
    }

    return new Response('Petit Planet report worker', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
};

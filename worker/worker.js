// Cloudflare Worker: รับรายงานปัญหาตัวสแกนจากหน้าเว็บ แล้วเปิดเป็น GitHub issue ให้อัตโนมัติ
// ตั้งค่าใน Cloudflare (Settings > Variables and Secrets):
//   GH_TOKEN        (Secret)  GitHub fine-grained token: เลือกเฉพาะ repo รายงาน, สิทธิ์ Issues = Read and write, Contents = Read and write
//   GH_REPO         (Text)    repo ที่จะเปิด issue เช่น Kataruna/pp-reports
//   ALLOWED_ORIGINS (Text)    เว็บที่อนุญาต เช่น https://netnapa-limj.github.io (คั่นด้วย ,)
//   DAILY_LIMIT     (Text)    รายงานต่อเครื่องต่อวัน ค่าเริ่มต้น 20
// KV binding: ชื่อ USAGE (ใช้นับจำนวนรายงานต่อเครื่อง)
// รูปที่แนบจะถูกเก็บในโฟลเดอร์ reports/ ของ repo เดียวกัน แล้วแปะไว้ใน issue

const MAX_BYTES = 4 * 1024 * 1024;

function cors(req, env) {
  const origin = req.headers.get('Origin') || '';
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  const ok = !allowed.length || allowed.includes(origin);
  return { ok, headers: { 'Access-Control-Allow-Origin': ok ? origin || '*' : 'null', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Vary': 'Origin' } };
}
const json = (o, status, headers) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers } });
const md = s => String(s ?? '').replace(/[<>]/g, c => (c === '<' ? '&lt;' : '&gt;')).replace(/@/g, '@​');
async function sha(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].slice(0, 6).map(x => x.toString(16).padStart(2, '0')).join('') }

async function gh(env, path, method, body) {
  const r = await fetch(`https://api.github.com/repos/${env.GH_REPO}${path}`, { method, headers: { 'Authorization': `Bearer ${env.GH_TOKEN}`, 'Accept': 'application/vnd.github+json', 'User-Agent': 'pp-report-worker', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const t = await r.text(); let j = null; try { j = JSON.parse(t) } catch {}
  if (!r.ok) throw new Error(`github ${r.status} ${t.slice(0, 200)}`);
  return j;
}

function summary(result) {
  if (!Array.isArray(result)) return '';
  return result.map((r, i) => {
    const head = `**รูปที่ ${i + 1}** ${md(r.file || '')}${r.photo ? ' (รูปถ่ายจอ)' : ''}${r.error ? ` — อ่านไม่สำเร็จ: \`${md(r.error)}\`` : ''}`;
    const items = Array.isArray(r.items) && r.items.length ? '\n\n| วัตถุดิบ | จำนวน | ดาว |\n|---|---|---|\n' + r.items.map(x => `| ${md(x.name)} | ${+x.count || 0} | ${+x.stars || 1} |`).join('\n') : '';
    return head + items;
  }).join('\n\n');
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname !== '/report') return new Response('Petit Planet report worker', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    const c = cors(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: c.headers });
    if (req.method !== 'POST') return json({ error: 'method' }, 405, c.headers);
    if (!c.ok) return json({ error: 'origin' }, 403, c.headers);
    if (!env.GH_TOKEN || !env.GH_REPO) return json({ error: 'setup' }, 500, c.headers);
    if (+(req.headers.get('Content-Length') || 0) > MAX_BYTES) return json({ error: 'too_big' }, 413, c.headers);
    const text = await req.text(); if (text.length > MAX_BYTES) return json({ error: 'too_big' }, 413, c.headers);
    let r; try { r = JSON.parse(text) } catch { return json({ error: 'bad' }, 400, c.headers) }

    // จำกัดจำนวนต่อเครื่องต่อวัน (เก็บแค่ค่า hash ของ IP กับวันที่ ไม่เก็บ IP)
    const day = new Date().toISOString().slice(0, 10), who = await sha((req.headers.get('CF-Connecting-IP') || '') + day);
    if (env.USAGE) {
      const ck = `rl:${day}:${who}`, n = +(await env.USAGE.get(ck) || 0);
      if (n >= +(env.DAILY_LIMIT || 20)) return json({ error: 'limit' }, 429, c.headers);
      await env.USAGE.put(ck, String(n + 1), { expirationTtl: 2 * 86400 });
    }

    const note = String(r.note || '').slice(0, 1500), name = String(r.name || '').slice(0, 40);
    const id = `${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)}-${Math.random().toString(36).slice(2, 6)}`;
    try {
      // อัปโหลดรูปเข้า repo
      const imgs = [];
      for (const [i, s] of (Array.isArray(r.images) ? r.images : []).slice(0, 6).entries()) {
        const m = typeof s === 'string' && s.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/); if (!m) continue;
        const path = `reports/${id}/${i + 1}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
        await gh(env, `/contents/${path}`, 'PUT', { message: `report ${id} image ${i + 1}`, content: m[2] });
        imgs.push(path);
      }
      const title = `รายงานตัวสแกน: ${(note || "ไม่มีข้อความ").replace(/\s+/g, " ").replace(/@/g, "@\u200b").slice(0, 60)}`;
      const body = [
        `**จาก:** ${md(name || 'ไม่ระบุชื่อ')} · เครื่อง \`${who}\` · ${new Date().toISOString()}`,
        `> ${md(note || '(ไม่มีข้อความ)').replace(/\n/g, '\n> ')}`,
        imgs.map((p, i) => `![รูปที่ ${i + 1}](https://github.com/${env.GH_REPO}/blob/main/${p}?raw=true)`).join('\n'),
        summary(r.result),
        '<details><summary>ข้อมูลดิบจากตัวสแกน</summary>\n\n```json\n' + JSON.stringify(r.result ?? null).slice(0, 50000).replace(/```/g, "'''") + '\n```\n</details>',
        `<sub>${md(String(req.headers.get('User-Agent') || '').slice(0, 160))}</sub>`
      ].filter(Boolean).join('\n\n');
      const issue = await gh(env, '/issues', 'POST', { title, body });
      return json({ ok: true, id, issue: issue && issue.number }, 200, c.headers);
    } catch (e) {
      console.log(String(e));
      return json({ error: 'github' }, 502, c.headers);
    }
  }
};

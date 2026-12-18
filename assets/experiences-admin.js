import { SUPABASE_URL as U, SUPABASE_ANON_KEY as K } from './config.js';
const $ = id => document.getElementById(id), form = $('edit'), f = form.elements;
const say = t => { $('msg').textContent = t; };
const EMB = window.parent !== window && !!parent.zSupabase;
if (EMB) document.body.classList.add('embed');
async function embedTok() { if (!EMB) return false; tok = (await parent.zSupabase.auth.getSession()).data.session?.access_token || null; return !!tok; }
const SK = 'xp_session'; let tok = null, current = null;
const ses = () => { try { return JSON.parse(localStorage.getItem(SK)); } catch { return null; } };
async function api(path, o = {}) {
  if (EMB) await embedTok();
  const r = await fetch(U + path, { ...o, headers: { apikey: K, ...(tok ? { Authorization: 'Bearer ' + tok } : {}), ...o.headers } });
  const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch {}
  if (!r.ok) throw new Error(j?.message || j?.msg || j?.error_description || j?.error || 'HTTP ' + r.status);
  return j;
}
const json = (method, body, extra = {}) => ({ method, body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', ...extra } });
async function auth(grant, body) {
  const s = await api('/auth/v1/token?grant_type=' + grant, json('POST', body));
  s.expires_at = Date.now() + s.expires_in * 1000 - 60000; localStorage.setItem(SK, JSON.stringify(s)); tok = s.access_token;
}
async function restore() {
  if (EMB) return embedTok();
  const s = ses(); if (!s) return false;
  if (Date.now() < s.expires_at) { tok = s.access_token; return true; }
  try { await auth('refresh_token', { refresh_token: s.refresh_token }); return true; } catch { localStorage.removeItem(SK); return false; }
}
const del = paths => paths.filter(Boolean).length ? api('/storage/v1/object/law-documents', json('DELETE', { prefixes: paths.filter(Boolean) })) : null;
async function upload(file) {
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[file.type];
  if (!ext || file.size > 5e6) throw new Error('فقط تصویر JPG، PNG یا WebP تا ۵ مگابایت');
  const path = `experiences/${crypto.randomUUID()}.${ext}`;
  await api('/storage/v1/object/law-documents/' + path, { method: 'POST', body: file, headers: { 'Content-Type': file.type } });
  return { path, url: `${U}/storage/v1/object/public/law-documents/${path}` };
}
async function start() {
  if (!U || !K) return say('تنظیمات اتصال (config.js) خالی است.');
  const ok = await restore();
  const admin = ok && (await api('/rest/v1/rpc/is_site_admin', json('POST', {}))) === true;
  $('login').hidden = admin; $('panel').hidden = !admin;
  if (ok && !admin) say('این حساب مدیر سایت نیست.');
  if (admin) await list();
}
async function list() {
  const rows = await api('/rest/v1/law_experiences?select=*&order=created_at.desc');
  $('list').replaceChildren(...rows.map(x => {
    const row = document.createElement('p');
    const btn = (label, fn) => { const b = document.createElement('button'); b.textContent = label; b.onclick = () => run(fn, b); return b; };
    row.append(`${x.title} (${x.status === 'published' ? 'منتشرشده' : 'پیش‌نویس'}) `,
      btn('ویرایش', () => { current = x; for (const k of ['title', 'category', 'excerpt', 'body', 'status']) f[k].value = x[k]; form.scrollIntoView(); }),
      btn(x.status === 'published' ? 'لغو انتشار' : 'انتشار', async () => {
        const on = x.status !== 'published';
        await api('/rest/v1/law_experiences?id=eq.' + x.id, json('PATCH', { status: on ? 'published' : 'draft', published_at: on ? new Date().toISOString() : null }));
        form.reset(); await list();
      }),
      btn('حذف', async () => {
        if (!confirm('این تجربه حذف شود؟')) return;
        await api('/rest/v1/law_experiences?id=eq.' + x.id, { method: 'DELETE' });
        await del([x.cover_path, ...(x.gallery || []).map(g => g.path)]);
        form.reset(); await list();
      }));
    return row;
  }));
}
async function run(fn, b) { b.disabled = true; say('در حال انجام…'); try { await fn(); } catch (e) { say('خطا: ' + e.message); } b.disabled = false; }
form.onreset = () => { current = null; };
form.onsubmit = e => { e.preventDefault(); run(async () => {
  const row = {}; for (const k of ['title', 'category', 'excerpt', 'body', 'status']) row[k] = f[k].value.trim();
  row.published_at = row.status === 'published' ? current?.published_at || new Date().toISOString() : null;
  const old = [], added = [];
  try {
    if (f.cover.files[0]) { const c = await upload(f.cover.files[0]); added.push(c.path); row.cover_url = c.url; row.cover_path = c.path; old.push(current?.cover_path); }
    let gallery = current?.gallery || [];
    if (f.clear.checked) { old.push(...gallery.map(g => g.path)); gallery = []; }
    for (const file of f.gallery.files) { const g = await upload(file); added.push(g.path); gallery = [...gallery, g]; }
    row.gallery = gallery;
    await api('/rest/v1/law_experiences' + (current ? '?id=eq.' + current.id : ''), json(current ? 'PATCH' : 'POST', row));
  } catch (err) { await del(added).catch(() => {}); throw err; }
  await del(old).catch(() => {}); form.reset(); await list(); say('ذخیره شد.');
}, e.submitter); };
$('login').onsubmit = e => { e.preventDefault(); run(async () => {
  const x = e.target.elements;
  try { await auth('password', { email: x.email.value.trim(), password: x.password.value }); } catch { throw new Error('ایمیل یا رمز نادرست است'); }
  say(''); await start();
}, e.submitter); };
$('out').onclick = () => { localStorage.removeItem(SK); location.reload(); };
start().catch(e => say('خطا: ' + e.message));

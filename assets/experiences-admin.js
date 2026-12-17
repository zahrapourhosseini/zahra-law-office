import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const $ = id => document.getElementById(id), form = $('edit'), f = form.elements;
const say = t => { $('msg').textContent = t; };
const check = r => { if (r.error) throw r.error; return r.data; };
let current = null;
const bucket = () => db.storage.from('law-documents');
const drop = async files => { const p = files.filter(Boolean); if (p.length) await bucket().remove(p); };
async function upload(file) {
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[file.type];
  if (!ext || file.size > 5e6) throw new Error('فقط تصویر JPG، PNG یا WebP تا ۵ مگابایت');
  const path = `experiences/${crypto.randomUUID()}.${ext}`;
  check(await bucket().upload(path, file));
  return { path, url: bucket().getPublicUrl(path).data.publicUrl };
}
async function start() {
  const { data } = await db.auth.getSession();
  const admin = data.session && (await db.rpc('is_site_admin')).data === true;
  $('login').hidden = admin; $('panel').hidden = !admin;
  if (data.session && !admin) say('این حساب مدیر سایت نیست.');
  if (admin) await list();
}
async function list() {
  const rows = check(await db.from('law_experiences').select('*').order('created_at', { ascending: false }));
  $('list').replaceChildren(...rows.map(x => {
    const row = document.createElement('p');
    const button = (label, fn) => { const b = document.createElement('button'); b.textContent = label; b.onclick = () => run(fn, b); return b; };
    row.append(`${x.title} (${x.status === 'published' ? 'منتشرشده' : 'پیش‌نویس'}) `,
      button('ویرایش', () => { current = x; for (const k of ['title', 'category', 'excerpt', 'body', 'status']) f[k].value = x[k]; form.scrollIntoView(); }),
      button(x.status === 'published' ? 'لغو انتشار' : 'انتشار', async () => {
        const on = x.status !== 'published';
        check(await db.from('law_experiences').update({ status: on ? 'published' : 'draft', published_at: on ? new Date().toISOString() : null }).eq('id', x.id));
        form.reset(); await list();
      }),
      button('حذف', async () => {
        if (!confirm('این تجربه حذف شود؟')) return;
        check(await db.from('law_experiences').delete().eq('id', x.id));
        await drop([x.cover_path, ...x.gallery.map(g => g.path)]);
        form.reset(); await list();
      }));
    return row;
  }));
}
async function run(fn, b) {
  b.disabled = true; say('در حال انجام…');
  try { say(''); await fn(); } catch (e) { say('خطا: ' + e.message); }
  b.disabled = false;
}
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
    const t = db.from('law_experiences');
    check(await (current ? t.update(row).eq('id', current.id) : t.insert(row)).select().single());
  } catch (err) { await drop(added); throw err; }
  await drop(old); form.reset(); await list(); say('ذخیره شد.');
}, e.submitter); };
$('login').onsubmit = e => { e.preventDefault(); run(async () => {
  const x = e.target.elements;
  if ((await db.auth.signInWithPassword({ email: x.email.value, password: x.password.value })).error) throw new Error('ایمیل یا رمز نادرست است');
  await start();
}, e.submitter); };
$('out').onclick = async () => { await db.auth.signOut(); location.reload(); };
start().catch(e => say('خطا: ' + e.message));

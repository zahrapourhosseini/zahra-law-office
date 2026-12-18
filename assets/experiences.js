import { SUPABASE_URL as U, SUPABASE_ANON_KEY as K } from './config.js';
const root = document.querySelector('#experiences .xp-grid');
const el = (t, x, c) => Object.assign(document.createElement(t), { textContent: x || '', className: c || '' });
const img = (src, alt) => Object.assign(document.createElement('img'), { src, alt, loading: 'lazy' });
function open(x) {
  const d = el('dialog', '', 'xp-dlg'), b = el('button', 'بستن');
  b.onclick = () => d.close(); d.onclose = () => d.remove();
  d.append(b, el('h2', x.title), el('small', x.category));
  if (x.cover_url) d.append(img(x.cover_url, x.title));
  d.append(el('p', x.body, 'xp-body'), ...(x.gallery || []).map(g => img(g.url, x.title)));
  document.body.append(d); d.showModal();
}
try {
  if (!U || !K) throw new Error('تنظیمات اتصال خالی است');
  const r = await fetch(`${U}/rest/v1/law_experiences?select=*&status=eq.published&order=published_at.desc`, { headers: { apikey: K } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const data = await r.json();
  root.replaceChildren(...data.map(x => {
    const card = el('article', '', 'xp-card'), box = el('div'), more = el('button', 'خواندن کامل');
    more.onclick = () => open(x);
    if (x.cover_url) card.append(img(x.cover_url, x.title));
    box.append(el('small', x.category), el('h3', x.title), el('p', x.excerpt), more);
    card.append(box); return card;
  }));
  if (!data.length) root.textContent = 'هنوز تجربه‌ای منتشر نشده است.';
} catch (e) { console.error(e); root.textContent = 'دریافت تجربه‌ها ممکن نشد: ' + e.message; }

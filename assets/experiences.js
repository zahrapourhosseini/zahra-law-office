import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
const root = document.querySelector('#experiences .xp-grid');
const el = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text || '', className: cls || '' });
const img = (src, alt) => Object.assign(document.createElement('img'), { src, alt, loading: 'lazy' });
function open(x) {
  const d = el('dialog', '', 'xp-dlg'), close = el('button', 'بستن');
  close.onclick = () => d.close();
  d.onclose = () => d.remove();
  d.append(close, el('h2', x.title), el('small', x.category));
  if (x.cover_url) d.append(img(x.cover_url, x.title));
  d.append(el('p', x.body, 'xp-body'), ...(x.gallery || []).map(g => img(g.url, x.title)));
  document.body.append(d); d.showModal();
}
try {
  const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const { data, error } = await db.from('law_experiences').select('*').eq('status', 'published').order('published_at', { ascending: false });
  if (error) throw error;
  root.replaceChildren(...data.map(x => {
    const card = el('article', '', 'xp-card'), box = el('div'), more = el('button', 'خواندن کامل');
    more.onclick = () => open(x);
    if (x.cover_url) card.append(img(x.cover_url, x.title));
    box.append(el('small', x.category), el('h3', x.title), el('p', x.excerpt), more);
    card.append(box); return card;
  }));
  if (!data.length) root.textContent = 'هنوز تجربه‌ای منتشر نشده است.';
} catch (e) { console.error(e); root.textContent = 'دریافت تجربه‌ها ممکن نشد.'; }

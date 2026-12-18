-- Supabase setup for Zahra Pourhosseini Law Office website.
-- Run in Supabase SQL Editor using the project owner account.
-- Public bucket is ONLY for documents/photos explicitly approved for public publication.
-- Never upload client case files, IDs, contracts, or confidential evidence here.

create table if not exists public.site_content (
  id text primary key,
  content jsonb not null,
  updated_at timestamptz not null default now(),
  constraint site_content_singleton check (id = 'main')
);

insert into public.site_content (id, content)
values ('main', '{
  "lawyerName":"زهرا پورحسین",
  "lawyerTitle":"وکیل پایه یک دادگستری",
  "experience":"۵ سال",
  "phone":"09148661251",
  "heroEyebrow":"وکیل پایه یک دادگستری",
  "heroTitle":"قانون را بهتر بشناسید؛ با اطمینان تصمیم بگیرید.",
  "heroText":"برای بررسی موضوع حقوقی و دریافت راهنمایی اولیه با دفتر وکالت ارتباط بگیرید.",
  "aboutLead":"رویکرد حرفه‌ای با تکیه بر بررسی دقیق موضوع و شفافیت در توضیح مسیرها.",
  "aboutBody":"متن معرفی کامل باید پیش از انتشار توسط وکیل تأیید شود.",
  "consultationPrice":"تماس بگیرید",
  "consultationNote":"برای اطلاع از هزینه و شیوه مشاوره با دفتر تماس بگیرید.",
  "services":[
    {"title":"مشاوره و بررسی حقوقی","description":"بررسی اولیه موضوع و توضیح مسیرهای حقوقی قابل بررسی."},
    {"title":"تنظیم و بررسی اسناد","description":"بررسی و بازبینی اسناد و پیش‌نویس‌ها بر اساس موضوع."},
    {"title":"پیگیری امور حقوقی","description":"توضیح مراحل و مدارک لازم و بررسی گزینه‌های قابل پیگیری."}
  ],
  "documents":[]
}'::jsonb)
on conflict (id) do nothing;

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  phone text not null check (char_length(phone) between 7 and 20),
  topic text not null check (char_length(topic) between 2 and 80),
  message text not null default '' check (char_length(message) <= 400),
  status text not null default 'new' check (status in ('new','contacted')),
  created_at timestamptz not null default now()
);

alter table public.site_content enable row level security;
alter table public.admins enable row level security;
alter table public.appointments enable row level security;

create or replace function public.is_site_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admins
    where user_id = auth.uid()
  );
$$;

-- Everyone can read the public site content.
drop policy if exists "Public can read site content" on public.site_content;
create policy "Public can read site content"
on public.site_content for select
to anon, authenticated using (true);

-- Only listed admins can change the site's public content.
drop policy if exists "Admins update site content" on public.site_content;
create policy "Admins update site content"
on public.site_content for update
to authenticated using (public.is_site_admin())
with check (public.is_site_admin());

-- An authenticated admin can only inspect their own admin-list row.
drop policy if exists "Admins can read own admin row" on public.admins;
create policy "Admins can read own admin row"
on public.admins for select
to authenticated using (user_id = auth.uid());

-- Visitors can send only a consultation request. They cannot read other requests.
drop policy if exists "Visitors can submit requests" on public.appointments;
create policy "Visitors can submit requests"
on public.appointments for insert
to anon, authenticated with check (
  char_length(name) between 2 and 80
  and char_length(phone) between 7 and 20
  and char_length(topic) between 2 and 80
  and char_length(message) <= 400
  and status = 'new'
);

drop policy if exists "Admins read requests" on public.appointments;
create policy "Admins read requests"
on public.appointments for select
to authenticated using (public.is_site_admin());

drop policy if exists "Admins update requests" on public.appointments;
create policy "Admins update requests"
on public.appointments for update
to authenticated using (public.is_site_admin())
with check (public.is_site_admin());

-- Public bucket for approved professional materials only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('law-documents', 'law-documents', true, 5242880, array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
  allowed_mime_types = array['application/pdf','image/jpeg','image/png','image/webp'];

drop policy if exists "Public can view approved public files" on storage.objects;
create policy "Public can view approved public files"
on storage.objects for select
to anon, authenticated using (bucket_id = 'law-documents');

drop policy if exists "Admins upload public files" on storage.objects;
create policy "Admins upload public files"
on storage.objects for insert
to authenticated with check (bucket_id = 'law-documents' and public.is_site_admin());

drop policy if exists "Admins update public files" on storage.objects;
create policy "Admins update public files"
on storage.objects for update
to authenticated using (bucket_id = 'law-documents' and public.is_site_admin())
with check (bucket_id = 'law-documents' and public.is_site_admin());

drop policy if exists "Admins delete public files" on storage.objects;
create policy "Admins delete public files"
on storage.objects for delete
to authenticated using (bucket_id = 'law-documents' and public.is_site_admin());

-- یکپارچه‌سازی مدیر: یک حساب برای سایت، تجربه‌ها و چت
create or replace function public.is_site_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
      or exists (select 1 from public.law_experience_admins where user_id = auth.uid());
$$;
grant execute on function public.is_site_admin() to anon, authenticated;
insert into public.admins (user_id) select user_id from public.law_experience_admins on conflict do nothing;
insert into private.chat_admins (user_id) select user_id from public.law_experience_admins on conflict do nothing;

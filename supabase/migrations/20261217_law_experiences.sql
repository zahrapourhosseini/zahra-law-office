begin;
create table if not exists public.law_experiences (
  id uuid primary key default gen_random_uuid(),
  title text not null, category text not null, excerpt text not null, body text not null,
  cover_url text, cover_path text, gallery jsonb not null default '[]',
  status text not null default 'draft' check (status in ('draft','published')),
  published_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.law_experiences enable row level security;
grant select on public.law_experiences to anon, authenticated;
grant insert, update, delete on public.law_experiences to authenticated;
drop policy if exists xp_read on public.law_experiences;
create policy xp_read on public.law_experiences for select using (status = 'published');
drop policy if exists xp_admin on public.law_experiences;
create policy xp_admin on public.law_experiences for all to authenticated
  using (public.is_site_admin()) with check (public.is_site_admin());
drop policy if exists xp_files on storage.objects;
create policy xp_files on storage.objects for all to authenticated
  using (bucket_id = 'law-documents' and name like 'experiences/%' and public.is_site_admin())
  with check (bucket_id = 'law-documents' and name like 'experiences/%' and public.is_site_admin());
-- اصلاح نام در محتوای ذخیره‌شده
do $$ declare c text; begin
  for c in select column_name from information_schema.columns
    where table_schema='public' and table_name='site_content' and data_type='jsonb' loop
    execute format('update public.site_content set %I = replace(%I::text, %L, %L)::jsonb where %I::text like %L',
      c, c, 'پورحسینی', 'پورحسین', c, '%پورحسینی%');
  end loop;
end $$;
commit;

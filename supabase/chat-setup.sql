-- سامانه گفت‌وگوی آنلاین و پنل مدیریت سایت وکالت زهرا پورحسینی
-- پیش‌نیاز: دو جدول public.chat_conversations و public.chat_messages از قبل ساخته شده‌اند.
-- این اسکریپت را یک‌بار در Supabase > SQL Editor اجرا کنید.

-- 1) فضای خصوصی برای فهرست مدیران (از API عمومی قابل خواندن نیست)
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create table if not exists private.chat_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table private.chat_admins enable row level security;
revoke all on table private.chat_admins from public, anon, authenticated;

-- فقط یک تابع داخلی برای بررسی مجاز بودن مدیر
create or replace function private.is_chat_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from private.chat_admins a
    where a.user_id = (select auth.uid())
  );
$$;
revoke all on function private.is_chat_admin() from public, anon;
grant execute on function private.is_chat_admin() to authenticated;

-- 2) ستون مالک گفتگو و آخرین فعالیت
alter table public.chat_conversations
  add column if not exists owner_id uuid references auth.users(id) on delete set null;
alter table public.chat_conversations
  add column if not exists last_message_at timestamptz not null default now();

create index if not exists chat_conversations_owner_idx
  on public.chat_conversations(owner_id);
create index if not exists chat_conversations_activity_idx
  on public.chat_conversations(last_message_at desc);
create index if not exists chat_messages_conversation_idx
  on public.chat_messages(conversation_id, created_at);

update public.chat_conversations c
set last_message_at = coalesce(
  (select max(m.created_at) from public.chat_messages m where m.conversation_id = c.id),
  c.created_at
);

-- به‌روزرسانی زمان آخرین پیام با تابع داخلی (بدون دسترسی مستقیم مرورگر)
create or replace function private.bump_chat_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.chat_conversations
  set last_message_at = greatest(last_message_at, new.created_at)
  where id = new.conversation_id;
  return new;
end;
$$;
revoke all on function private.bump_chat_activity() from public, anon, authenticated;
drop trigger if exists chat_messages_bump_activity on public.chat_messages;
create trigger chat_messages_bump_activity
after insert on public.chat_messages
for each row execute function private.bump_chat_activity();

-- 3) دسترسی حداقلی؛ هیچ دسترسی عمومی برای anon باز نمی‌شود.
revoke all on public.chat_conversations from public, anon, authenticated;
revoke all on public.chat_messages from public, anon, authenticated;
grant select, insert on public.chat_conversations to authenticated;
grant update (status) on public.chat_conversations to authenticated;
grant select, insert on public.chat_messages to authenticated;

alter table public.chat_conversations enable row level security;
alter table public.chat_messages enable row level security;

-- حذف سیاست‌های قبلی همین سامانه برای اجرای مجدد بی‌خطر
 drop policy if exists chat_conversations_select_owner_or_admin on public.chat_conversations;
drop policy if exists chat_conversations_insert_visitor on public.chat_conversations;
drop policy if exists chat_conversations_update_admin on public.chat_conversations;
drop policy if exists chat_messages_select_owner_or_admin on public.chat_messages;
drop policy if exists chat_messages_insert_visitor on public.chat_messages;
drop policy if exists chat_messages_insert_admin on public.chat_messages;

-- مراجعه‌کننده فقط گفت‌وگوی متعلق به خودش را می‌خواند؛ مدیر مجاز همه را می‌بیند.
create policy chat_conversations_select_owner_or_admin
on public.chat_conversations for select to authenticated
using (owner_id = (select auth.uid()) or (select private.is_chat_admin()));

-- فقط نشست مهمان (anonymous auth) می‌تواند گفت‌وگوی مراجعه‌کننده بسازد.
create policy chat_conversations_insert_visitor
on public.chat_conversations for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and (select auth.jwt() ->> 'is_anonymous') = 'true'
  and char_length(btrim(visitor_name)) between 1 and 80
  and status = 'open'
);

-- مدیر فقط وضعیت گفتگو را می‌تواند تغییر دهد (مجوز ستون status نیز محدود شده است).
create policy chat_conversations_update_admin
on public.chat_conversations for update to authenticated
using ((select private.is_chat_admin()))
with check ((select private.is_chat_admin()));

-- پیام فقط برای صاحب گفتگو یا مدیر قابل خواندن است.
create policy chat_messages_select_owner_or_admin
on public.chat_messages for select to authenticated
using (
  (select private.is_chat_admin())
  or exists (
    select 1 from public.chat_conversations c
    where c.id = chat_messages.conversation_id
      and c.owner_id = (select auth.uid())
  )
);

-- مراجعه‌کننده فقط در گفت‌وگوی باز خودش پیام با نقش visitor می‌فرستد.
create policy chat_messages_insert_visitor
on public.chat_messages for insert to authenticated
with check (
  sender_role = 'visitor'
  and (select auth.jwt() ->> 'is_anonymous') = 'true'
  and char_length(btrim(message)) between 1 and 5000
  and exists (
    select 1 from public.chat_conversations c
    where c.id = chat_messages.conversation_id
      and c.owner_id = (select auth.uid())
      and c.status = 'open'
  )
);

-- فقط حسابی که مدیر در جدول خصوصی ثبت شده می‌تواند پاسخ مدیر بفرستد.
create policy chat_messages_insert_admin
on public.chat_messages for insert to authenticated
with check (
  sender_role = 'admin'
  and (select private.is_chat_admin())
  and char_length(btrim(message)) between 1 and 5000
  and exists (
    select 1 from public.chat_conversations c
    where c.id = chat_messages.conversation_id
  )
);

-- 4) فعال‌سازی Realtime برای هر دو جدول (در صورت موجود بودن publication)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_conversations'
    ) then
      execute 'alter publication supabase_realtime add table public.chat_conversations';
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_messages'
    ) then
      execute 'alter publication supabase_realtime add table public.chat_messages';
    end if;
  end if;
end $$;

-- 5) بررسی نهایی: برای هر دو جدول باید rls_enabled برابر true باشد.
select c.relname as table_name, c.relrowsecurity as rls_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('chat_conversations', 'chat_messages')
order by c.relname;

-- 6) پس از ساخت کاربر مدیر در Authentication > Users، دستور زیر را جداگانه اجرا کنید:
-- ایمیل واقعی حساب مدیر را جایگزین کنید و فقط همان حساب را مجاز کنید.
-- insert into private.chat_admins(user_id)
-- select id from auth.users where lower(email) = lower('YOUR_ADMIN_EMAIL@example.com')
-- on conflict (user_id) do nothing;

-- QuizHub in-app notifications (no browser push notifications).
-- Run once in Supabase SQL Editor after this file is committed to GitHub.

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  title text check (title is null or char_length(trim(title)) between 1 and 120),
  message text not null check (char_length(trim(message)) between 1 and 3000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.notifications alter column title drop not null;
alter table public.notifications drop constraint if exists notifications_title_check;
alter table public.notifications add constraint notifications_title_check
  check (title is null or char_length(trim(title)) between 1 and 120);

create table if not exists public.notification_recipients (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null references public.notifications(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (notification_id, user_id)
);

create index if not exists notification_recipients_user_created_idx
  on public.notification_recipients(user_id, created_at desc);
create index if not exists notification_recipients_unread_idx
  on public.notification_recipients(user_id) where read_at is null;

alter table public.notifications enable row level security;
alter table public.notification_recipients enable row level security;

grant select on public.notifications to authenticated;
grant select, update on public.notification_recipients to authenticated;

drop policy if exists "notifications_admin_read" on public.notifications;
create policy "notifications_admin_read"
on public.notifications for select to authenticated
using (public.is_quizhub_admin());

drop policy if exists "notifications_recipient_read" on public.notifications;
create policy "notifications_recipient_read"
on public.notifications for select to authenticated
using (
  exists (
    select 1 from public.notification_recipients nr
    where nr.notification_id = notifications.id
      and nr.user_id = auth.uid()
  )
);

drop policy if exists "notification_recipients_read_own" on public.notification_recipients;
create policy "notification_recipients_read_own"
on public.notification_recipients for select to authenticated
using (user_id = auth.uid() or public.is_quizhub_admin());

drop policy if exists "notification_recipients_update_own" on public.notification_recipients;
create policy "notification_recipients_update_own"
on public.notification_recipients for update to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

create or replace function public.send_quizhub_notification(
  p_title text,
  p_message text,
  p_education_level text default null,
  p_grade text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_notification_id uuid;
begin
  if auth.uid() is null or not public.is_quizhub_admin() then
    raise exception 'Administrator access required';
  end if;

  if p_title is not null and char_length(trim(p_title)) > 120 then
    raise exception 'Title must be 120 characters or fewer';
  end if;
  if p_message is null or char_length(trim(p_message)) not between 1 and 3000 then
    raise exception 'Message must be between 1 and 3000 characters';
  end if;
  if p_education_level is not null and p_education_level not in ('O/L','A/L') then
    raise exception 'Invalid education level';
  end if;
  if p_grade is not null and p_education_level is null then
    raise exception 'Select O/L or A/L before selecting a grade';
  end if;

  insert into public.notifications(title, message, created_by)
  values (nullif(trim(p_title), ''), trim(p_message), auth.uid())
  returning id into v_notification_id;

  insert into public.notification_recipients(notification_id, user_id)
  select v_notification_id, p.id
  from public.profiles p
  where (p_education_level is null or p.education_level = p_education_level)
    and (p_grade is null or p.grade = p_grade)
  on conflict (notification_id, user_id) do nothing;

  if not exists (
    select 1 from public.notification_recipients nr
    where nr.notification_id = v_notification_id
  ) then
    raise exception 'No registered students matched this audience';
  end if;

  return v_notification_id;
end;
$$;

revoke all on function public.send_quizhub_notification(text,text,text,text) from public;
grant execute on function public.send_quizhub_notification(text,text,text,text) to authenticated;

-- Enable realtime events for recipient rows, if not already published.
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notification_recipients'
  ) then
    alter publication supabase_realtime add table public.notification_recipients;
  end if;
exception when undefined_object then
  raise notice 'supabase_realtime publication not found; enable it for notification_recipients in Supabase Dashboard.';
end;
$$;

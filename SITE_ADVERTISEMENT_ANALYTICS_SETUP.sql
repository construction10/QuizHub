-- QuizHub advertisement analytics and optional display controls
-- Run once in Supabase SQL Editor after SITE_ADVERTISEMENT_SETUP.sql.

-- Empty optional admin fields are stored as NULL.
alter table public.site_advertisements
  alter column repeat_interval_seconds drop not null,
  alter column repeat_interval_seconds drop default,
  alter column max_displays drop not null,
  alter column max_displays drop default;

alter table public.site_advertisements
  drop constraint if exists site_advertisements_repeat_interval_seconds_check,
  drop constraint if exists site_advertisements_max_displays_check;

alter table public.site_advertisements
  add constraint site_advertisements_repeat_interval_seconds_check
    check (repeat_interval_seconds is null or repeat_interval_seconds between 10 and 86400),
  add constraint site_advertisements_max_displays_check
    check (max_displays is null or max_displays between 1 and 10);

-- One row is written each time an advertisement is actually opened.
create table if not exists public.site_advertisement_views (
  id bigint generated always as identity primary key,
  advertisement_id uuid not null references public.site_advertisements(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  viewed_at timestamptz not null default now()
);

create index if not exists site_advertisement_views_date_idx
  on public.site_advertisement_views(viewed_at);
create index if not exists site_advertisement_views_ad_date_idx
  on public.site_advertisement_views(advertisement_id, viewed_at);
create index if not exists site_advertisement_views_user_idx
  on public.site_advertisement_views(user_id);

alter table public.site_advertisement_views enable row level security;
grant insert, select on public.site_advertisement_views to authenticated;
grant usage, select on sequence public.site_advertisement_views_id_seq to authenticated;

drop policy if exists "Students record their own advertisement views" on public.site_advertisement_views;
create policy "Students record their own advertisement views"
on public.site_advertisement_views for insert to authenticated
with check (user_id = auth.uid());

drop policy if exists "QuizHub admins read advertisement analytics" on public.site_advertisement_views;
create policy "QuizHub admins read advertisement analytics"
on public.site_advertisement_views for select to authenticated
using (public.is_quizhub_admin());

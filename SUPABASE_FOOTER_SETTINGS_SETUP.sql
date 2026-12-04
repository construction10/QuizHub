-- QuizHub: Website Footer Settings
-- Run this once in Supabase SQL Editor.

create table if not exists public.website_footer_settings (
  id boolean primary key default true check (id = true),
  enabled boolean not null default true,
  show_contact boolean not null default true,
  show_developer boolean not null default true,
  email_address text,
  telegram_link text,
  developer_name text default 'Thenuka',
  updated_at timestamptz not null default now()
);

insert into public.website_footer_settings (id)
values (true)
on conflict (id) do nothing;

alter table public.website_footer_settings enable row level security;

drop policy if exists "Footer settings are publicly readable" on public.website_footer_settings;
create policy "Footer settings are publicly readable"
on public.website_footer_settings for select
to anon, authenticated
using (true);

drop policy if exists "Admins can insert footer settings" on public.website_footer_settings;
create policy "Admins can insert footer settings"
on public.website_footer_settings for insert
to authenticated
with check (
  exists (
    select 1 from public.user_roles
    where user_roles.user_id = auth.uid()
      and user_roles.role = 'admin'
  )
);

drop policy if exists "Admins can update footer settings" on public.website_footer_settings;
create policy "Admins can update footer settings"
on public.website_footer_settings for update
to authenticated
using (
  exists (
    select 1 from public.user_roles
    where user_roles.user_id = auth.uid()
      and user_roles.role = 'admin'
  )
)
with check (
  exists (
    select 1 from public.user_roles
    where user_roles.user_id = auth.uid()
      and user_roles.role = 'admin'
  )
);

grant select on public.website_footer_settings to anon, authenticated;
grant insert, update on public.website_footer_settings to authenticated;

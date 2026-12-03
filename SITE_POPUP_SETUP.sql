-- QuizHub: admin-managed popup announcements
-- Run this file once in the Supabase SQL Editor.

create table if not exists public.site_popups (
 id uuid primary key default gen_random_uuid(),
 title text check (title is null or char_length(trim(title)) between 1 and 100),
 message text not null check (char_length(trim(message)) between 1 and 3000),
 is_active boolean not null default false,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

-- Allow announcements without a title (safe to run on an existing table too).
alter table public.site_popups alter column title drop not null;
alter table public.site_popups drop constraint if exists site_popups_title_check;
alter table public.site_popups add constraint site_popups_title_check
 check (title is null or char_length(trim(title)) between 1 and 100);

alter table public.site_popups enable row level security;

grant select, insert, update, delete on public.site_popups to authenticated;

drop policy if exists "site_popups_read_active_or_admin" on public.site_popups;
create policy "site_popups_read_active_or_admin"
on public.site_popups for select to authenticated
using (is_active or public.is_quizhub_admin());

drop policy if exists "site_popups_admin_manage" on public.site_popups;
create policy "site_popups_admin_manage"
on public.site_popups for all to authenticated
using (public.is_quizhub_admin())
with check (public.is_quizhub_admin());

-- Keep updated_at current when an existing announcement is edited directly.
create or replace function public.set_site_popup_updated_at()
returns trigger language plpgsql set search_path=public
as $$
begin
 new.updated_at = now();
 return new;
end;
$$;

drop trigger if exists site_popups_set_updated_at on public.site_popups;
create trigger site_popups_set_updated_at
before update on public.site_popups
for each row execute function public.set_site_popup_updated_at();

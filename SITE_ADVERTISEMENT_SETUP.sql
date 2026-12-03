
-- QuizHub image advertisement popups
-- Run once in Supabase SQL Editor.

create table if not exists public.site_advertisements (
 id uuid primary key default gen_random_uuid(),
 title text check (title is null or char_length(trim(title)) between 1 and 100),
 image_url text not null,
 image_path text not null,
 display_duration_seconds integer not null default 8 check(display_duration_seconds between 1 and 300),
 repeat_interval_seconds integer default null check(repeat_interval_seconds is null or repeat_interval_seconds between 10 and 86400),
 max_displays integer default null check(max_displays is null or max_displays between 1 and 10),
 is_active boolean not null default false,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

alter table public.site_advertisements enable row level security;
grant select,insert,update,delete on public.site_advertisements to authenticated;

drop policy if exists "site_ads_read_active_or_admin" on public.site_advertisements;
create policy "site_ads_read_active_or_admin"
on public.site_advertisements for select to authenticated
using (is_active or public.is_quizhub_admin());

drop policy if exists "site_ads_admin_manage" on public.site_advertisements;
create policy "site_ads_admin_manage"
on public.site_advertisements for all to authenticated
using (public.is_quizhub_admin())
with check (public.is_quizhub_admin());

create or replace function public.set_site_advertisement_updated_at()
returns trigger language plpgsql set search_path=public
as $$
begin
 new.updated_at=now();
 return new;
end;
$$;

drop trigger if exists site_advertisements_set_updated_at on public.site_advertisements;
create trigger site_advertisements_set_updated_at
before update on public.site_advertisements
for each row execute function public.set_site_advertisement_updated_at();

-- A public bucket is required so signed-in students can load the image.
-- Only administrators may upload, replace, or remove advertisement files.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('quizhub-advertisements','quizhub-advertisements',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set
 public=true,
 file_size_limit=5242880,
 allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists "QuizHub admins upload advertisements" on storage.objects;
create policy "QuizHub admins upload advertisements"
on storage.objects for insert to authenticated
with check (bucket_id='quizhub-advertisements' and public.is_quizhub_admin());

drop policy if exists "QuizHub admins update advertisements" on storage.objects;
create policy "QuizHub admins update advertisements"
on storage.objects for update to authenticated
using (bucket_id='quizhub-advertisements' and public.is_quizhub_admin())
with check (bucket_id='quizhub-advertisements' and public.is_quizhub_admin());

drop policy if exists "QuizHub admins delete advertisements" on storage.objects;
create policy "QuizHub admins delete advertisements"
on storage.objects for delete to authenticated
using (bucket_id='quizhub-advertisements' and public.is_quizhub_admin());

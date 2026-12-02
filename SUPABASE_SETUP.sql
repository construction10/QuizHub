-- Run this SQL once in Supabase Dashboard > SQL Editor.
-- Creates student profiles linked to Supabase Auth and secures each row with RLS.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  education_level text check (education_level in ('O/L', 'A/L')),
  grade text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_grade_matches_level check (
    education_level is null
    or (education_level = 'O/L' and grade in ('6','7','8','9','10'))
    or (education_level = 'A/L' and grade in ('12','13'))
  )
);

alter table public.profiles enable row level security;

drop policy if exists "Students can view their own profile" on public.profiles;
create policy "Students can view their own profile"
on public.profiles for select to authenticated
using (auth.uid() = id);

drop policy if exists "Students can insert their own profile" on public.profiles;
create policy "Students can insert their own profile"
on public.profiles for insert to authenticated
with check (auth.uid() = id);

drop policy if exists "Students can update their own profile" on public.profiles;
create policy "Students can update their own profile"
on public.profiles for update to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

-- Create a profile automatically when a new Auth user signs up.
create or replace function public.handle_new_quizhub_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, education_level, grade)
  values (
    new.id,
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'education_level',
    new.raw_user_meta_data ->> 'grade'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_quizhub on auth.users;
create trigger on_auth_user_created_quizhub
after insert on auth.users
for each row execute procedure public.handle_new_quizhub_user();

-- NOTE: Your existing feedback table has RLS enabled but no policies yet.
-- Keep it closed until we add the intended student-submit/admin-read workflow.

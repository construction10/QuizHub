-- QuizHub: preserve the order in which lessons are published.
-- Run this once in Supabase SQL Editor.

alter table public.lessons
add column if not exists published_at timestamptz;

-- Existing published lessons did not previously store a publish timestamp.
-- Use created_at as the best available initial ordering.
update public.lessons
set published_at = created_at
where is_published = true
  and published_at is null;

create or replace function public.set_lesson_published_at()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    if new.is_published = true and new.published_at is null then
      new.published_at = now();
    end if;
  elsif new.is_published is distinct from old.is_published then
    if new.is_published = true then
      new.published_at = now();
    else
      new.published_at = null;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists lessons_set_published_at on public.lessons;

create trigger lessons_set_published_at
before insert or update of is_published
on public.lessons
for each row
execute function public.set_lesson_published_at();

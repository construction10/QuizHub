-- QuizHub: A/L stream-only education structure
-- Run after deploying the matching js/app.js and signup.html changes.
-- This migration keeps Grade 12/13 O/L grade management intact and preserves
-- existing A/L lessons, quizzes, questions, attempts and results.

begin;

-- Global A/L streams do not belong to a single grade.
alter table public.subject_streams alter column grade_id drop not null;
alter table public.subjects alter column grade_id drop not null;
alter table public.subject_stream_assignments alter column grade_id drop not null;

-- The assignment now relates a subject to a global stream. Keep the grade_id
-- column temporarily for compatibility with older clients and its trigger.
alter table public.subject_stream_assignments
  drop constraint if exists subject_stream_assignments_stream_grade_fkey;
alter table public.subject_stream_assignments
  drop constraint if exists subject_stream_assignments_subject_grade_fkey;
alter table public.subject_stream_assignments
  add constraint subject_stream_assignments_stream_id_fkey
  foreign key (stream_id) references public.subject_streams(id) on delete cascade;
alter table public.subject_stream_assignments
  add constraint subject_stream_assignments_subject_id_fkey
  foreign key (subject_id) references public.subjects(id) on delete cascade;

-- Create one global row for each active A/L stream name currently in use.
insert into public.subject_streams (grade_id, name, is_active)
select null, upper(btrim(ss.name)), true
from public.subject_streams ss
join public.grades g on g.id = ss.grade_id
join public.education_levels el on el.id = g.level_id
where el.code = 'A/L'
  and ss.is_active = true
  and upper(btrim(ss.name)) in ('BIOLOGICAL SCIENCE', 'PHYSICAL SCIENCE', 'TECHNOLOGY')
  and not exists (
    select 1 from public.subject_streams global_stream
    where global_stream.grade_id is null
      and lower(btrim(global_stream.name)) = lower(btrim(ss.name))
  )
group by upper(btrim(ss.name));

create unique index if not exists subject_streams_global_name_unique
  on public.subject_streams (lower(btrim(name)))
  where grade_id is null;

-- Upgrade the trigger so a global stream (grade_id IS NULL) can be assigned
-- to any grade-independent A/L subject. Legacy grade-specific rows continue
-- to validate against their corresponding grade.
create or replace function public.fill_subject_stream_assignment_grade()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare
  v_grade_id uuid;
begin
  select s.grade_id
    into v_grade_id
    from public.subjects as s
   where s.id = new.subject_id;

  if not found then
    raise exception 'Cannot create subject-stream assignment: subject does not exist.';
  end if;

  new.grade_id := v_grade_id;

  if not exists (
    select 1
      from public.subject_streams as st
     where st.id = new.stream_id
       and (st.grade_id is null or st.grade_id = v_grade_id)
  ) then
    raise exception 'The selected subject stream is not compatible with this subject.';
  end if;

  return new;
end;
$function$;


-- Build a stable map for active A/L subjects with the same name across
-- Grade 12 and Grade 13. Prefer the record that already owns lessons.
create temporary table quizhub_al_subject_merge_map on commit drop as
with active_al_subjects as (
  select s.id, s.name, s.created_at,
         (select count(*) from public.lessons l where l.subject_id = s.id) as lesson_count
  from public.subjects s
  join public.grades g on g.id = s.grade_id
  join public.education_levels el on el.id = g.level_id
  where el.code = 'A/L' and s.is_active = true
),
ranked as (
  select id as source_id,
         first_value(id) over (
           partition by lower(btrim(name))
           order by lesson_count desc, created_at asc, id
         ) as canonical_id
  from active_al_subjects
)
select source_id, canonical_id from ranked;

-- Copy every assignment from an active legacy stream to its matching global
-- stream. The canonical subject remains grade-linked until these rows exist.
insert into public.subject_stream_assignments (subject_id, stream_id, grade_id)
select distinct m.canonical_id, global_stream.id, canonical.grade_id
from quizhub_al_subject_merge_map m
join public.subjects source_subject on source_subject.id = m.source_id
join public.subjects canonical on canonical.id = m.canonical_id
join public.subject_stream_assignments old_assignment
  on old_assignment.subject_id = source_subject.id
join public.subject_streams old_stream
  on old_stream.id = old_assignment.stream_id
 and old_stream.grade_id is not null
 and old_stream.is_active = true
join public.subject_streams global_stream
  on global_stream.grade_id is null
 and lower(btrim(global_stream.name)) = lower(btrim(old_stream.name))
on conflict (subject_id, stream_id) do nothing;

-- Also preserve a subject's active primary stream if an assignment row was
-- not present for it yet.
insert into public.subject_stream_assignments (subject_id, stream_id, grade_id)
select distinct m.canonical_id, global_stream.id, canonical.grade_id
from quizhub_al_subject_merge_map m
join public.subjects source_subject on source_subject.id = m.source_id
join public.subjects canonical on canonical.id = m.canonical_id
join public.subject_streams old_stream
  on old_stream.id = source_subject.stream_id
 and old_stream.grade_id is not null
 and old_stream.is_active = true
join public.subject_streams global_stream
  on global_stream.grade_id is null
 and lower(btrim(global_stream.name)) = lower(btrim(old_stream.name))
on conflict (subject_id, stream_id) do nothing;

-- Move lessons (and therefore their existing quizzes, questions, attempts
-- and results) onto the canonical subject. Do not delete duplicate subject
-- records; retain them as inactive legacy records for audit/history.
update public.lessons l
set subject_id = m.canonical_id
from quizhub_al_subject_merge_map m
where l.subject_id = m.source_id
  and m.source_id <> m.canonical_id;

update public.subjects s
set is_active = false
from quizhub_al_subject_merge_map m
where s.id = m.source_id
  and m.source_id <> m.canonical_id;

-- Convert each canonical active A/L subject to grade-independent form.
update public.subjects s
set grade_id = null,
    stream_id = (
      select a.stream_id
      from public.subject_stream_assignments a
      join public.subject_streams st on st.id = a.stream_id
      where a.subject_id = s.id and st.grade_id is null
      order by st.name
      limit 1
    )
where s.id in (
  select canonical_id from quizhub_al_subject_merge_map
);

-- The grade_id column is retained but is null for the new global A/L rows.
-- The trigger below derives it from the subject, including null for A/L.
update public.subject_stream_assignments a
set grade_id = null
where a.subject_id in (
  select canonical_id from quizhub_al_subject_merge_map
)
and a.stream_id in (
  select id from public.subject_streams where grade_id is null
);

create unique index if not exists subjects_al_global_name_unique
  on public.subjects (lower(btrim(name)))
  where grade_id is null;

-- Move existing A/L student profiles to the corresponding global stream.
-- Old misspellings are mapped to the current canonical stream name.
update public.profiles p
set grade = null,
    subject_stream_id = case
      when p.subject_stream_id is null then null
      else global_stream.id
    end,
    updated_at = now()
from public.subject_streams old_stream
left join public.subject_streams global_stream
  on global_stream.grade_id is null
 and lower(btrim(global_stream.name)) = lower(
   case upper(btrim(old_stream.name))
     when 'BIOLOGY' then 'BIOLOGICAL SCIENCE'
     when 'BIOLOGYCAL SCIENCE' then 'BIOLOGICAL SCIENCE'
     else btrim(old_stream.name)
   end
 )
where p.education_level = 'A/L'
  and p.subject_stream_id = old_stream.id;

update public.profiles
set grade = null, updated_at = now()
where education_level = 'A/L';

-- Preserve the selected A/L stream when a student confirms their email.
create or replace function public.handle_new_quizhub_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.profiles (id, full_name, education_level, grade, subject_stream_id)
  values (
    new.id,
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'education_level',
    new.raw_user_meta_data ->> 'grade',
    nullif(new.raw_user_meta_data ->> 'subject_stream_id', '')::uuid
  )
  on conflict (id) do nothing;
  return new;
end;
$function$;

commit;

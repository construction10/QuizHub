-- QuizHub Shared Subject System
-- Safe migration for an existing QuizHub database.
-- Keeps the original subject IDs, lessons, quizzes, questions, attempts and answers.
-- Run this file once in Supabase SQL Editor after deploying the matching app code.

begin;

-- A subject may be assigned to multiple A/L streams while remaining one canonical row.
create unique index if not exists subjects_id_grade_uidx
 on public.subjects(id, grade_id);
create unique index if not exists subject_streams_id_grade_uidx
 on public.subject_streams(id, grade_id);

create table if not exists public.subject_stream_assignments (
 subject_id uuid not null,
 stream_id uuid not null,
 grade_id uuid not null,
 created_at timestamptz not null default now(),
 primary key(subject_id, stream_id),
 constraint subject_stream_assignments_subject_grade_fkey
  foreign key(subject_id, grade_id)
  references public.subjects(id, grade_id) on delete cascade,
 constraint subject_stream_assignments_stream_grade_fkey
  foreign key(stream_id, grade_id)
  references public.subject_streams(id, grade_id) on delete cascade
);

-- Backfill every existing A/L subject's current stream assignment.
insert into public.subject_stream_assignments(subject_id, stream_id, grade_id)
select s.id, s.stream_id, s.grade_id
from public.subjects s
join public.grades g on g.id=s.grade_id
join public.education_levels el on el.id=g.level_id
where el.code='A/L' and s.stream_id is not null
on conflict(subject_id,stream_id) do nothing;

-- Consolidate duplicate A/L subject rows with the same grade and name.
-- The oldest subject row becomes canonical; lessons are re-parented without changing
-- lesson, quiz, question, attempt or answer IDs. No learning content is deleted.
create temporary table quizhub_subject_merge_map on commit drop as
select s.id as old_subject_id,
       first_value(s.id) over (
        partition by s.grade_id, lower(trim(s.name))
        order by s.created_at, s.id
       ) as canonical_subject_id
from public.subjects s
join public.grades g on g.id=s.grade_id
join public.education_levels el on el.id=g.level_id
where el.code='A/L';

-- Carry every stream assignment from duplicate rows to the canonical subject.
insert into public.subject_stream_assignments(subject_id,stream_id,grade_id)
select distinct m.canonical_subject_id,a.stream_id,s.grade_id
from quizhub_subject_merge_map m
join public.subject_stream_assignments a on a.subject_id=m.old_subject_id
join public.subjects s on s.id=m.canonical_subject_id
where m.old_subject_id<>m.canonical_subject_id
on conflict(subject_id,stream_id) do nothing;

-- Move all lessons (and therefore their quizzes/questions/results) to the canonical subject.
update public.lessons l
set subject_id=m.canonical_subject_id
from quizhub_subject_merge_map m
where l.subject_id=m.old_subject_id
  and m.old_subject_id<>m.canonical_subject_id;

-- Preserve duplicate subject records as inactive archive rows after lessons are re-parented.
-- This avoids deleting any existing subject data while keeping one active canonical subject.
update public.subjects s
set is_active=false
from quizhub_subject_merge_map m
where s.id=m.old_subject_id
  and m.old_subject_id<>m.canonical_subject_id;

alter table public.subject_stream_assignments enable row level security;

drop policy if exists "subject_stream_assignments_read" on public.subject_stream_assignments;
create policy "subject_stream_assignments_read"
 on public.subject_stream_assignments for select to authenticated
 using (
  public.is_quizhub_admin()
  or exists (
   select 1 from public.subjects s
   join public.subject_streams st on st.id=subject_stream_assignments.stream_id
   where s.id=subject_stream_assignments.subject_id
     and s.is_active and st.is_active
  )
 );

drop policy if exists "subject_stream_assignments_admin_manage" on public.subject_stream_assignments;
create policy "subject_stream_assignments_admin_manage"
 on public.subject_stream_assignments for all to authenticated
 using(public.is_quizhub_admin())
 with check(public.is_quizhub_admin());

grant select on public.subject_stream_assignments to authenticated;
grant insert,delete on public.subject_stream_assignments to authenticated;

-- Student-facing quiz options must be limited to the student's selected A/L stream.
create or replace view public.student_quiz_options with (security_invoker = true) as
 select o.id,o.question_id,o.option_text,o.sort_order
 from public.options o
 join public.questions q on q.id=o.question_id
 join public.quizzes z on z.id=q.quiz_id
 join public.lessons l on l.id=z.lesson_id
 join public.subjects s on s.id=l.subject_id
 join public.grades g on g.id=s.grade_id
 join public.education_levels e on e.id=g.level_id
 join public.profiles p on p.id=auth.uid()
 where z.is_published and l.is_published and s.is_active and g.is_active and e.is_active
   and p.education_level=e.code and p.grade=g.name
   and (
    e.code<>'A/L'
    or exists(
     select 1 from public.subject_stream_assignments a
     where a.subject_id=s.id and a.stream_id=p.subject_stream_id
    )
   );

-- Update every existing QuizHub grading function containing the legacy single-stream
-- condition. This keeps the deployed secure marking function signatures and behavior intact.
do $$
declare
 r record;
 old_condition text := '(s.stream_id is null or s.stream_id=p.subject_stream_id)';
 new_condition text := '(el.code <> ''A/L'' or exists (select 1 from public.subject_stream_assignments a where a.subject_id=s.id and a.stream_id=p.subject_stream_id))';
 function_sql text;
begin
 for r in
  select p.oid, n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) as identity_args,
         pg_get_functiondef(p.oid) as definition
  from pg_proc p
  join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public'
    and p.prokind='f'
    and pg_get_functiondef(p.oid) like '%'||old_condition||'%'
 loop
  function_sql := replace(r.definition,old_condition,new_condition);
  execute function_sql;
 end loop;
end $$;

-- Keep question RLS aligned with the shared-subject model.
drop policy if exists "read_active_or_admin" on public.questions;
create policy "read_active_or_admin" on public.questions for select to authenticated using(
 public.is_quizhub_admin() or exists(
  select 1 from public.quizzes q
  join public.lessons l on l.id=q.lesson_id
  join public.subjects s on s.id=l.subject_id
  join public.grades g on g.id=s.grade_id
  join public.education_levels e on e.id=g.level_id
  join public.profiles p on p.id=auth.uid()
  where q.id=questions.quiz_id and q.is_published and l.is_published
    and s.is_active and g.is_active and e.is_active
    and p.education_level=e.code and p.grade=g.name
    and (
     e.code<>'A/L'
     or exists(
      select 1 from public.subject_stream_assignments a
      where a.subject_id=s.id and a.stream_id=p.subject_stream_id
     )
    )
 )
);

commit;

-- Verification: each shared subject should now have one row and one or more stream links.
select s.id,s.name,g.name as grade,count(a.stream_id) as assigned_stream_count
from public.subjects s
join public.grades g on g.id=s.grade_id
join public.education_levels el on el.id=g.level_id
left join public.subject_stream_assignments a on a.subject_id=s.id
where el.code='A/L'
group by s.id,s.name,g.name
order by g.name,s.name;

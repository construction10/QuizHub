
-- QuizHub dynamic learning hierarchy + secure student quiz attempts.
-- Run once in Supabase SQL Editor. Existing profiles are preserved.
create extension if not exists pgcrypto;

-- Dynamic education structure
create table if not exists public.education_levels (
 id uuid primary key default gen_random_uuid(),
 code text not null unique check (code in ('O/L','A/L')),
 name text not null,
 is_active boolean not null default true,
 created_at timestamptz not null default now()
);
insert into public.education_levels(code,name) values ('O/L','Ordinary Level'),('A/L','Advanced Level')
on conflict(code) do update set name=excluded.name;

create table if not exists public.grades (
 id uuid primary key default gen_random_uuid(),
 level_id uuid not null references public.education_levels(id) on delete cascade,
 name text not null,
 sort_order int not null default 0,
 is_active boolean not null default true,
 created_at timestamptz not null default now(),
 unique(level_id,name)
);

-- Seed the minimum school grades so the very first administrator can register.
insert into public.grades(level_id,name,sort_order)
select el.id, v.grade_name, v.sort_order
from public.education_levels el
cross join (values
 ('O/L','Grade 10',10),
 ('O/L','Grade 11',11),
 ('A/L','Grade 12',12),
 ('A/L','Grade 13',13)
) as v(level_code,grade_name,sort_order)
where el.code=v.level_code
on conflict(level_id,name) do nothing;

create table if not exists public.subject_streams (
 id uuid primary key default gen_random_uuid(),
 grade_id uuid not null references public.grades(id) on delete cascade,
 name text not null,
 is_active boolean not null default true,
 created_at timestamptz not null default now(),
 unique(grade_id,name)
);

create table if not exists public.subjects (
 id uuid primary key default gen_random_uuid(),
 grade_id uuid not null references public.grades(id) on delete cascade,
 stream_id uuid references public.subject_streams(id) on delete set null,
 name text not null,
 description text,
 sort_order int not null default 0,
 is_active boolean not null default true,
 created_at timestamptz not null default now(),
 unique(grade_id,name)
);

-- Upgrade existing installations without deleting any subjects, lessons or quizzes.
alter table public.subjects add column if not exists stream_id uuid references public.subject_streams(id) on delete set null;
alter table public.subjects drop constraint if exists subjects_grade_id_name_key;
create unique index if not exists subjects_ol_grade_name_unique on public.subjects(grade_id,lower(name)) where stream_id is null;
create unique index if not exists subjects_al_grade_stream_name_unique on public.subjects(grade_id,stream_id,lower(name)) where stream_id is not null;

-- Keep legacy A/L subjects, lessons and quizzes accessible after stream support is enabled.
-- They are grouped under a clearly named stream until the administrator assigns new stream-specific subjects.
insert into public.subject_streams(grade_id,name)
select g.id,'Existing subjects'
from public.grades g
join public.education_levels el on el.id=g.level_id
where el.code='A/L'
  and exists(select 1 from public.subjects s where s.grade_id=g.id and s.stream_id is null)
on conflict(grade_id,name) do nothing;

update public.subjects s
set stream_id=st.id
from public.grades g
join public.education_levels el on el.id=g.level_id
join public.subject_streams st on st.grade_id=g.id and st.name='Existing subjects'
where s.grade_id=g.id and s.stream_id is null and el.code='A/L';

-- A/L subjects can be shared by assigning one subject row to multiple streams.
create unique index if not exists subjects_id_grade_uidx on public.subjects(id,grade_id);
create unique index if not exists subject_streams_id_grade_uidx on public.subject_streams(id,grade_id);
create table if not exists public.subject_stream_assignments (
 subject_id uuid not null,
 stream_id uuid not null,
 grade_id uuid not null,
 created_at timestamptz not null default now(),
 primary key(subject_id,stream_id),
 constraint subject_stream_assignments_subject_grade_fkey
  foreign key(subject_id,grade_id) references public.subjects(id,grade_id) on delete cascade,
 constraint subject_stream_assignments_stream_grade_fkey
  foreign key(stream_id,grade_id) references public.subject_streams(id,grade_id) on delete cascade
);
insert into public.subject_stream_assignments(subject_id,stream_id,grade_id)
select s.id,s.stream_id,s.grade_id
from public.subjects s
join public.grades g on g.id=s.grade_id
join public.education_levels el on el.id=g.level_id
where el.code='A/L' and s.stream_id is not null
on conflict(subject_id,stream_id) do nothing;

create table if not exists public.lessons (
 id uuid primary key default gen_random_uuid(),
 subject_id uuid not null references public.subjects(id) on delete cascade,
 title text not null,
 description text,
 sort_order int not null default 0,
 is_published boolean not null default false,
 created_at timestamptz not null default now()
);
create table if not exists public.quizzes (
 id uuid primary key default gen_random_uuid(),
 lesson_id uuid not null references public.lessons(id) on delete cascade,
 title text not null,
 description text,
 duration_minutes int not null default 15 check(duration_minutes between 1 and 300),
 is_published boolean not null default false,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.questions (
 id uuid primary key default gen_random_uuid(),
 quiz_id uuid not null references public.quizzes(id) on delete cascade,
 question_text text not null,
 explanation text,
 marks numeric(8,2) not null default 1 check(marks > 0),
 sort_order int not null default 0,
 created_at timestamptz not null default now()
);
create table if not exists public.options (
 id uuid primary key default gen_random_uuid(),
 question_id uuid not null references public.questions(id) on delete cascade,
 option_text text not null,
 is_correct boolean not null default false,
 sort_order int not null default 0
);

-- Existing student profiles: remove the old hard-coded grade restriction.
create table if not exists public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 full_name text,
 education_level text,
 grade text,
 avatar_url text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists subject_stream_id uuid references public.subject_streams(id) on delete set null;

alter table public.profiles drop constraint if exists profiles_grade_matches_level;

-- Keep profile creation working even when email confirmation means no browser session exists.
create or replace function public.handle_new_quizhub_user()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 insert into public.profiles(id,full_name,education_level,grade)
 values(new.id,new.raw_user_meta_data->>'full_name',
        new.raw_user_meta_data->>'education_level',new.raw_user_meta_data->>'grade')
 on conflict(id) do nothing;
 return new;
end; $$;
drop trigger if exists on_auth_user_created_quizhub on auth.users;
create trigger on_auth_user_created_quizhub after insert on auth.users
for each row execute procedure public.handle_new_quizhub_user();

-- Roles are managed only by the project owner in SQL; never from the browser.
create table if not exists public.user_roles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 role text not null check(role in ('admin','student')),
 created_at timestamptz not null default now()
);
create table if not exists public.quiz_attempts (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 quiz_id uuid not null references public.quizzes(id) on delete cascade,
 score numeric(10,2) not null default 0,
 total_marks numeric(10,2) not null default 0,
 percentage numeric(6,2) not null default 0,
 completed_at timestamptz not null default now()
);
create table if not exists public.attempt_answers (
 id uuid primary key default gen_random_uuid(),
 attempt_id uuid not null references public.quiz_attempts(id) on delete cascade,
 question_id uuid not null references public.questions(id) on delete cascade,
 selected_option_id uuid references public.options(id) on delete set null,
 is_correct boolean not null,
 marks_awarded numeric(8,2) not null default 0
);

-- Allow deleting a quiz together with its student attempts and saved answers.
-- The attempt_answers question reference must also cascade because questions
-- are deleted together with their parent quiz.
alter table public.quiz_attempts
 drop constraint if exists quiz_attempts_quiz_id_fkey;
alter table public.quiz_attempts
 add constraint quiz_attempts_quiz_id_fkey
 foreign key (quiz_id) references public.quizzes(id) on delete cascade;

alter table public.attempt_answers
 drop constraint if exists attempt_answers_question_id_fkey;
alter table public.attempt_answers
 add constraint attempt_answers_question_id_fkey
 foreign key (question_id) references public.questions(id) on delete cascade;

create or replace function public.is_quizhub_admin()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.user_roles where user_id=auth.uid() and role='admin'); $$;

-- Private grading RPC: correct answers never need to be sent to student browsers.
create or replace function public.submit_quiz_attempt(p_quiz_id uuid, p_answers jsonb)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_attempt uuid; v_total numeric:=0; v_score numeric:=0; v_q record; v_selected uuid; v_correct boolean;
begin
 if auth.uid() is null then raise exception 'Please sign in.'; end if;
 if not exists(select 1 from public.quizzes q join public.lessons l on l.id=q.lesson_id
   join public.subjects s on s.id=l.subject_id join public.grades g on g.id=s.grade_id
   join public.profiles p on p.id=auth.uid()
   join public.education_levels el on el.id=g.level_id
   where q.id=p_quiz_id and q.is_published and l.is_published and s.is_active and g.is_active
   and el.is_active and p.education_level=el.code and p.grade=g.name
   and (el.code <> 'A/L' or exists (select 1 from public.subject_stream_assignments a where a.subject_id=s.id and a.stream_id=p.subject_stream_id))) then
   raise exception 'This quiz is not available for your selected education profile.';
 end if;
 insert into public.quiz_attempts(user_id,quiz_id) values(auth.uid(),p_quiz_id) returning id into v_attempt;
 for v_q in select id,marks from public.questions where quiz_id=p_quiz_id loop
   v_total:=v_total+v_q.marks;
   begin v_selected:=(p_answers->>v_q.id::text)::uuid; exception when others then v_selected:=null; end;
   select exists(select 1 from public.options where question_id=v_q.id and id=v_selected and is_correct) into v_correct;
   if v_correct then v_score:=v_score+v_q.marks; end if;
   insert into public.attempt_answers(attempt_id,question_id,selected_option_id,is_correct,marks_awarded)
   values(v_attempt,v_q.id,v_selected,v_correct,case when v_correct then v_q.marks else 0 end);
 end loop;
 update public.quiz_attempts set score=v_score,total_marks=v_total,
 percentage=case when v_total>0 then round(v_score/v_total*100,2) else 0 end where id=v_attempt;
 return jsonb_build_object('attempt_id',v_attempt,'score',v_score,'total_marks',v_total,
   'percentage',case when v_total>0 then round(v_score/v_total*100,2) else 0 end);
end; $$;

-- Safe student-facing options view (correctness is intentionally omitted).
create or replace view public.student_quiz_options as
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
   and (e.code <> 'A/L' or exists (select 1 from public.subject_stream_assignments a where a.subject_id=s.id and a.stream_id=p.subject_stream_id));
grant select on public.student_quiz_options to authenticated;

-- Enable RLS and establish least-privilege policies.
do $$ declare t text; begin
 foreach t in array array['education_levels','grades','subject_streams','subjects','lessons','quizzes','questions','options','profiles','user_roles','quiz_attempts','attempt_answers']
 loop execute format('alter table public.%I enable row level security',t); end loop;
end $$;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles for select to authenticated using(id=auth.uid() or public.is_quizhub_admin());
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles for insert to authenticated with check(id=auth.uid());
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());

drop policy if exists "roles_read_self" on public.user_roles;
create policy "roles_read_self" on public.user_roles for select to authenticated using(user_id=auth.uid());

-- Public signup pages must be able to load the active education choices before login.
-- Only active education levels and grades are exposed to unauthenticated visitors.
grant usage on schema public to anon;
grant select on public.education_levels, public.grades to anon;
drop policy if exists "signup_read_active_levels" on public.education_levels;
create policy "signup_read_active_levels" on public.education_levels
 for select to anon using (is_active);
drop policy if exists "signup_read_active_grades" on public.grades;
create policy "signup_read_active_grades" on public.grades
 for select to anon using (is_active);

-- Publicly readable active hierarchy; writes are admin-only.
drop policy if exists "read_active_or_admin" on public.education_levels;
create policy "read_active_or_admin" on public.education_levels for select to authenticated using(is_active or public.is_quizhub_admin());
drop policy if exists "read_active_or_admin" on public.grades;
create policy "read_active_or_admin" on public.grades for select to authenticated using(is_active or public.is_quizhub_admin());
drop policy if exists "read_active_or_admin" on public.subject_streams;
create policy "read_active_or_admin" on public.subject_streams for select to authenticated using(is_active or public.is_quizhub_admin());
drop policy if exists "read_active_or_admin" on public.subjects;
create policy "read_active_or_admin" on public.subjects for select to authenticated using(is_active or public.is_quizhub_admin());
drop policy if exists "read_active_or_admin" on public.lessons;
create policy "read_active_or_admin" on public.lessons for select to authenticated using(is_published or public.is_quizhub_admin());
drop policy if exists "read_active_or_admin" on public.quizzes;
create policy "read_active_or_admin" on public.quizzes for select to authenticated using(is_published or public.is_quizhub_admin());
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
    and (e.code <> 'A/L' or exists (select 1 from public.subject_stream_assignments a where a.subject_id=s.id and a.stream_id=p.subject_stream_id))
 )
);
do $$ declare t text; begin
 foreach t in array array['education_levels','grades','subject_streams','subjects','lessons','quizzes','questions']
 loop
  execute format('drop policy if exists "admin_manage" on public.%I',t);
  execute format('create policy "admin_manage" on public.%I for all to authenticated using (public.is_quizhub_admin()) with check (public.is_quizhub_admin())',t);
 end loop;
end $$;
drop policy if exists "admin_manage_options" on public.options;
create policy "admin_manage_options" on public.options for all to authenticated using(public.is_quizhub_admin()) with check(public.is_quizhub_admin());

drop policy if exists "attempts_own_read" on public.quiz_attempts;
create policy "attempts_own_read" on public.quiz_attempts for select to authenticated using(user_id=auth.uid() or public.is_quizhub_admin());
drop policy if exists "attempt_answers_own_read" on public.attempt_answers;
create policy "attempt_answers_own_read" on public.attempt_answers for select to authenticated using(exists(select 1 from public.quiz_attempts a where a.id=attempt_id and (a.user_id=auth.uid() or public.is_quizhub_admin())));

grant usage on schema public to authenticated;
grant select,insert,update on public.profiles to authenticated;
grant select on public.education_levels,public.grades,public.subject_streams,public.subjects,public.lessons,public.quizzes,public.questions,public.options,public.quiz_attempts,public.attempt_answers,public.user_roles to authenticated;
grant insert,update,delete on public.education_levels,public.grades,public.subject_streams,public.subjects,public.lessons,public.quizzes,public.questions,public.options to authenticated;
grant usage,select on all sequences in schema public to authenticated;
grant execute on function public.submit_quiz_attempt(uuid,jsonb) to authenticated;
grant execute on function public.is_quizhub_admin() to authenticated;

-- IMPORTANT: Promote your own account manually after signing up:
-- insert into public.user_roles(user_id,role)
-- select id,'admin' from auth.users where email='YOUR_EMAIL_HERE'
-- on conflict(user_id) do update set role='admin';


-- Secure per-question feedback for the one-question-at-a-time student quiz flow.
-- Correct answers are returned only after an authenticated student submits that question.
create or replace function public.check_quiz_answer(
 p_quiz_id uuid,
 p_question_id uuid,
 p_option_id uuid
) returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
 v_correct_option uuid;
 v_correct_text text;
 v_is_correct boolean;
 v_explanation text;
 v_marks numeric;
begin
 if auth.uid() is null then raise exception 'Please sign in.'; end if;
 if not exists(
  select 1 from public.quizzes q
  join public.lessons l on l.id=q.lesson_id
  join public.subjects s on s.id=l.subject_id
  join public.grades g on g.id=s.grade_id
  join public.profiles p on p.id=auth.uid()
  join public.education_levels el on el.id=g.level_id
  where q.id=p_quiz_id and q.is_published and l.is_published
   and s.is_active and g.is_active and el.is_active
   and p.education_level=el.code and p.grade=g.name
   and (el.code <> 'A/L' or exists (select 1 from public.subject_stream_assignments a where a.subject_id=s.id and a.stream_id=p.subject_stream_id))
 ) then
  raise exception 'This quiz is not available for your selected education profile.';
 end if;
 select o.id,o.option_text,q.explanation,q.marks
 into v_correct_option,v_correct_text,v_explanation,v_marks
 from public.questions q
 join public.options o on o.question_id=q.id and o.is_correct
 where q.id=p_question_id and q.quiz_id=p_quiz_id
 order by o.sort_order limit 1;
 if v_correct_option is null then raise exception 'Correct answer is not configured for this question.'; end if;
 if not exists(select 1 from public.options where id=p_option_id and question_id=p_question_id) then
  raise exception 'Please select a valid answer.';
 end if;
 select (id=v_correct_option) into v_is_correct from public.options where id=p_option_id;
 return jsonb_build_object(
  'is_correct',coalesce(v_is_correct,false),
  'correct_option_id',v_correct_option,
  'correct_option_text',v_correct_text,
  'explanation',v_explanation,
  'marks_awarded',case when coalesce(v_is_correct,false) then v_marks else 0 end
 );
end;
$$;
revoke all on function public.check_quiz_answer(uuid,uuid,uuid) from public, anon;
grant execute on function public.check_quiz_answer(uuid,uuid,uuid) to authenticated;


-- QuizHub student analytics and privacy-limited leaderboard.
create index if not exists quiz_attempts_completed_user_idx
 on public.quiz_attempts(user_id, completed_at desc);
create index if not exists quiz_attempts_completed_quiz_idx
 on public.quiz_attempts(quiz_id, completed_at desc);

create or replace function public.get_quizhub_analytics()
returns jsonb
language plpgsql
stable
security definer
set search_path=public
as $$
begin
 if auth.uid() is null then
  raise exception 'Please sign in to view QuizHub analytics.';
 end if;

 return (
  with attempts as (
   select a.user_id,a.score,a.total_marks,a.percentage,a.completed_at,q.title as quiz_title,
          p.full_name
   from public.quiz_attempts a
   join public.profiles p on p.id=a.user_id
   join public.quizzes q on q.id=a.quiz_id
  ),
  per_user as (
   select user_id,
          coalesce(nullif(
            split_part(trim(coalesce(full_name,'')),' ',1) ||
            case when position(' ' in trim(coalesce(full_name,'')))>0
                 then ' '||left(split_part(trim(full_name),' ',2),1)||'.' else '' end,
            ''),'Student') as display_name,
          count(*)::int as completed_count,
          round(avg(percentage),1) as average_percentage,
          max(percentage) as best_percentage,
          min(percentage) as lowest_percentage,
          sum(score) as total_score,
          sum(total_marks) as total_marks
   from attempts
   group by user_id,full_name
  ),
  scored as (
   select *,
          round(((completed_count::numeric * average_percentage) + (5 * 70.0))
                / (completed_count + 5),1) as adjusted_average_percentage
   from per_user
  ),
  ranked as (
   select row_number() over(
            order by adjusted_average_percentage desc,
                     completed_count desc,average_percentage desc,
                     best_percentage desc,user_id
          ) as rank,
          *
   from scored
   where completed_count >= 5
  )
  select jsonb_build_object(
   'platform',jsonb_build_object(
    'students',(select count(distinct user_id) from attempts),
    'attempts',(select count(*) from attempts),
    'published_quizzes',(select count(*) from public.quizzes where is_published),
    'average_percentage',(select round(avg(percentage),1) from attempts),
    'highest_percentage',(select max(percentage) from attempts),
    'lowest_percentage',(select min(percentage) from attempts)
   ),
   'me',coalesce((
    select jsonb_build_object(
     'rank',(select r.rank from ranked r where r.user_id=s.user_id),
     'rank_status',case when s.completed_count >= 5 then 'official' else 'provisional' end,
     'average_percentage',s.average_percentage,
     'adjusted_average_percentage',s.adjusted_average_percentage,
     'highest_percentage',s.best_percentage,'lowest_percentage',s.lowest_percentage,
     'completed_count',s.completed_count,'total_score',s.total_score,'total_marks',s.total_marks
    ) from scored s where s.user_id=auth.uid()
   ),'{}'::jsonb),
   'leaderboard',coalesce((
    select jsonb_agg(jsonb_build_object(
     'rank',rank,'is_me',(user_id=auth.uid()),'display_name',display_name,
     'average_percentage',average_percentage,
     'adjusted_average_percentage',adjusted_average_percentage,
     'completed_count',completed_count,'best_percentage',best_percentage
    ) order by rank)
    from (select * from ranked order by rank limit 10) top_students
   ),'[]'::jsonb),
   'recent',coalesce((
    select jsonb_agg(jsonb_build_object(
     'quiz_title',quiz_title,'percentage',percentage,
     'score',score,'total_marks',total_marks,'completed_at',completed_at
    ) order by completed_at desc)
    from (select * from attempts where user_id=auth.uid()
          order by completed_at desc limit 8) recent_attempts
   ),'[]'::jsonb)
  )
 );
end;
$$;

revoke all on function public.get_quizhub_analytics() from public;
revoke all on function public.get_quizhub_analytics() from anon;
grant execute on function public.get_quizhub_analytics() to authenticated;


-- QuizHub secure, idempotent server-side quiz marking.
-- Run this file once in Supabase SQL Editor for an existing QuizHub database.
-- Existing quiz_attempts and attempt_answers are preserved.

alter table public.quiz_attempts
 add column if not exists attempt_key uuid;

create unique index if not exists quiz_attempts_user_attempt_key_uidx
 on public.quiz_attempts(user_id,attempt_key);

-- One stored answer row per question in each attempt.
create unique index if not exists attempt_answers_attempt_question_uidx
 on public.attempt_answers(attempt_id,question_id);

-- Remove the old two-argument overload so PostgREST has one unambiguous RPC.
drop function if exists public.submit_quiz_attempt(uuid,jsonb);

create or replace function public.submit_quiz_attempt(
 p_quiz_id uuid,
 p_answers jsonb,
 p_attempt_key uuid
) returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
 v_attempt uuid;
 v_existing_quiz_id uuid;
 v_score numeric:=0;
 v_total numeric:=0;
 v_q record;
 v_selected uuid;
 v_raw text;
 v_correct boolean;
 v_correct_count integer;
 v_percentage numeric;
begin
 if auth.uid() is null then raise exception 'Please sign in.'; end if;
 if p_attempt_key is null then raise exception 'A valid attempt key is required. Please reload the quiz and try again.'; end if;
 if p_answers is null or jsonb_typeof(p_answers)<>'object' then raise exception 'Invalid answer data.'; end if;

 -- A retry with the same key returns the already-saved result.
 select a.id,a.quiz_id into v_attempt,v_existing_quiz_id
 from public.quiz_attempts a
 where a.user_id=auth.uid() and a.attempt_key=p_attempt_key;
 if found then
  if v_existing_quiz_id<>p_quiz_id then raise exception 'This attempt key belongs to a different quiz.'; end if;
  return (select jsonb_build_object('attempt_id',a.id,'score',a.score,'total_marks',a.total_marks,
   'percentage',a.percentage,'already_saved',true) from public.quiz_attempts a where a.id=v_attempt);
 end if;

 if not exists(
  select 1 from public.quizzes q
  join public.lessons l on l.id=q.lesson_id
  join public.subjects s on s.id=l.subject_id
  join public.grades g on g.id=s.grade_id
  join public.profiles p on p.id=auth.uid()
  join public.education_levels el on el.id=g.level_id
  where q.id=p_quiz_id and q.is_published and l.is_published
   and s.is_active and g.is_active and el.is_active
   and p.education_level=el.code and p.grade=g.name
   and (el.code <> 'A/L' or exists (select 1 from public.subject_stream_assignments a where a.subject_id=s.id and a.stream_id=p.subject_stream_id))
 ) then raise exception 'This quiz is not available for your selected education profile.'; end if;

 if not exists(select 1 from public.questions where quiz_id=p_quiz_id) then
  raise exception 'This quiz has no questions.';
 end if;

 -- Reject question IDs that are not part of this quiz.
 if exists(
  select 1 from jsonb_object_keys(p_answers) submitted(answer_key)
  where not exists(select 1 from public.questions q
   where q.quiz_id=p_quiz_id and q.id::text=submitted.answer_key)
 ) then raise exception 'The submitted answers contain an invalid question.'; end if;

 -- Calculate the score from the database answer key and current question marks.
 for v_q in
  select q.id,q.marks from public.questions q
  where q.quiz_id=p_quiz_id order by q.sort_order,q.created_at,q.id
 loop
  v_total:=v_total+v_q.marks;
  select count(*) into v_correct_count from public.options o
  where o.question_id=v_q.id and o.is_correct;
  if v_correct_count<>1 then
   raise exception 'Question % must have exactly one correct option. Please contact the administrator.',v_q.id;
  end if;

  v_raw:=p_answers->>v_q.id::text;
  v_selected:=null;
  if v_raw is not null and v_raw<>'' then
   begin v_selected:=v_raw::uuid;
   exception when invalid_text_representation then
    raise exception 'An invalid answer was submitted for question %.',v_q.id;
   end;
   if not exists(select 1 from public.options o where o.id=v_selected and o.question_id=v_q.id) then
    raise exception 'An answer does not belong to its question.';
   end if;
  end if;

  select coalesce(bool_or(o.is_correct),false) into v_correct
  from public.options o where o.id=v_selected and o.question_id=v_q.id;
  if v_correct then v_score:=v_score+v_q.marks; end if;
 end loop;

 if v_total<=0 then raise exception 'The quiz total marks must be greater than zero.'; end if;
 v_percentage:=round(v_score/v_total*100,2);

 -- Unique (user_id, attempt_key) prevents duplicate attempts, even on concurrent requests.
 insert into public.quiz_attempts(user_id,quiz_id,attempt_key,score,total_marks,percentage,completed_at)
 values(auth.uid(),p_quiz_id,p_attempt_key,v_score,v_total,v_percentage,now())
 on conflict(user_id,attempt_key) do nothing
 returning id into v_attempt;

 if v_attempt is null then
  select a.id,a.quiz_id into v_attempt,v_existing_quiz_id
  from public.quiz_attempts a where a.user_id=auth.uid() and a.attempt_key=p_attempt_key;
  if v_existing_quiz_id<>p_quiz_id then raise exception 'This attempt key belongs to a different quiz.'; end if;
  return (select jsonb_build_object('attempt_id',a.id,'score',a.score,'total_marks',a.total_marks,
   'percentage',a.percentage,'already_saved',true) from public.quiz_attempts a where a.id=v_attempt);
 end if;

 -- Save answer detail once, only for the newly inserted attempt.
 for v_q in
  select q.id,q.marks from public.questions q
  where q.quiz_id=p_quiz_id order by q.sort_order,q.created_at,q.id
 loop
  v_raw:=p_answers->>v_q.id::text;
  v_selected:=null;
  if v_raw is not null and v_raw<>'' then v_selected:=v_raw::uuid; end if;
  select coalesce(bool_or(o.is_correct),false) into v_correct
  from public.options o where o.id=v_selected and o.question_id=v_q.id;
  insert into public.attempt_answers(attempt_id,question_id,selected_option_id,is_correct,marks_awarded)
  values(v_attempt,v_q.id,v_selected,v_correct,case when v_correct then v_q.marks else 0 end);
 end loop;

 return jsonb_build_object('attempt_id',v_attempt,'score',v_score,'total_marks',v_total,
  'percentage',v_percentage,'already_saved',false);
end;
$$;

revoke all on function public.submit_quiz_attempt(uuid,jsonb,uuid) from public,anon;
grant execute on function public.submit_quiz_attempt(uuid,jsonb,uuid) to authenticated;

-- Keep immediate feedback and final grading consistent.
create or replace function public.check_quiz_answer(
 p_quiz_id uuid,p_question_id uuid,p_option_id uuid
) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare
 v_correct_option uuid;
 v_correct_text text;
 v_is_correct boolean;
 v_explanation text;
 v_marks numeric;
 v_correct_count integer;
begin
 if auth.uid() is null then raise exception 'Please sign in.'; end if;
 if not exists(
  select 1 from public.quizzes q
  join public.lessons l on l.id=q.lesson_id
  join public.subjects s on s.id=l.subject_id
  join public.grades g on g.id=s.grade_id
  join public.profiles p on p.id=auth.uid()
  join public.education_levels el on el.id=g.level_id
  where q.id=p_quiz_id and q.is_published and l.is_published
   and s.is_active and g.is_active and el.is_active
   and p.education_level=el.code and p.grade=g.name
   and (el.code <> 'A/L' or exists (select 1 from public.subject_stream_assignments a where a.subject_id=s.id and a.stream_id=p.subject_stream_id))
 ) then raise exception 'This quiz is not available for your selected education profile.'; end if;

 select count(*) into v_correct_count from public.options o
 where o.question_id=p_question_id and o.is_correct;
 if v_correct_count<>1 then
  raise exception 'This question must have exactly one correct option. Please contact the administrator.';
 end if;

 select o.id,o.option_text,q.explanation,q.marks
 into v_correct_option,v_correct_text,v_explanation,v_marks
 from public.questions q
 join public.options o on o.question_id=q.id and o.is_correct
 where q.id=p_question_id and q.quiz_id=p_quiz_id limit 1;
 if v_correct_option is null then raise exception 'Question not found or correct answer is not configured.'; end if;
 if not exists(select 1 from public.options o where o.id=p_option_id and o.question_id=p_question_id) then
  raise exception 'Please select a valid answer.';
 end if;
 select (o.id=v_correct_option) into v_is_correct from public.options o
 where o.id=p_option_id and o.question_id=p_question_id;

 return jsonb_build_object('is_correct',coalesce(v_is_correct,false),
  'correct_option_id',v_correct_option,'correct_option_text',v_correct_text,
  'explanation',v_explanation,'marks_awarded',case when coalesce(v_is_correct,false) then v_marks else 0 end);
end;
$$;
revoke all on function public.check_quiz_answer(uuid,uuid,uuid) from public,anon;
grant execute on function public.check_quiz_answer(uuid,uuid,uuid) to authenticated;

-- Shared subject assignment access is admin-managed; active links are readable by students.
alter table public.subject_stream_assignments enable row level security;
drop policy if exists "subject_stream_assignments_read" on public.subject_stream_assignments;
create policy "subject_stream_assignments_read" on public.subject_stream_assignments for select to authenticated
 using(public.is_quizhub_admin() or exists(
  select 1 from public.subjects s join public.subject_streams st on st.id=subject_stream_assignments.stream_id
  where s.id=subject_stream_assignments.subject_id and s.is_active and st.is_active
 ));
drop policy if exists "subject_stream_assignments_admin_manage" on public.subject_stream_assignments;
create policy "subject_stream_assignments_admin_manage" on public.subject_stream_assignments for all to authenticated
 using(public.is_quizhub_admin()) with check(public.is_quizhub_admin());
grant select on public.subject_stream_assignments to authenticated;
grant insert,delete on public.subject_stream_assignments to authenticated;

-- For an existing database, run SHARED_SUBJECT_SYSTEM_MIGRATION.sql after this base setup.

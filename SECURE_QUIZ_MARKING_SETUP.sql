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

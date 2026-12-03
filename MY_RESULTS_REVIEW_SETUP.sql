-- QuizHub My Results: secure answer review RPC
-- Run this file once in Supabase SQL Editor.
create or replace function public.get_quizhub_attempt_review(p_attempt_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path=public
as $$
declare v_result jsonb;
begin
 if auth.uid() is null then raise exception 'Please sign in.'; end if;
 if not exists(
   select 1 from public.quiz_attempts a
   where a.id=p_attempt_id and a.user_id=auth.uid()
 ) then raise exception 'Result not found or access denied.'; end if;

 select jsonb_build_object(
   'attempt',jsonb_build_object(
     'id',a.id,'quiz_id',a.quiz_id,'score',a.score,
     'total_marks',a.total_marks,'percentage',a.percentage,
     'completed_at',a.completed_at,'quiz_title',q.title,
     'subject_name',s.name
   ),
   'answers',coalesce((
     select jsonb_agg(jsonb_build_object(
       'question_id',aa.question_id,
       'question_text',qu.question_text,
       'question_type',qu.question_type,
       'marks',qu.marks,
       'marks_awarded',aa.marks_awarded,
       'is_correct',aa.is_correct,
       'selected_option_id',aa.selected_option_id,
       'selected_option_text',so.option_text,
       'correct_option_id',co.id,
       'correct_option_text',co.option_text,
       'explanation',qu.explanation,
       'options',(
         select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'option_text',o.option_text) order by o.sort_order),'[]'::jsonb)
         from public.options o where o.question_id=qu.id
       )
     ) order by qu.sort_order,qu.created_at)
     from public.attempt_answers aa
     join public.questions qu on qu.id=aa.question_id
     left join public.options so on so.id=aa.selected_option_id
     left join lateral (
       select o.id,o.option_text from public.options o
       where o.question_id=qu.id and o.is_correct
       order by o.sort_order limit 1
     ) co on true
     where aa.attempt_id=a.id
   ),'[]'::jsonb)
 )
 into v_result
 from public.quiz_attempts a
 join public.quizzes q on q.id=a.quiz_id
 join public.lessons l on l.id=q.lesson_id
 join public.subjects s on s.id=l.subject_id
 where a.id=p_attempt_id and a.user_id=auth.uid();

 return v_result;
end;
$$;
revoke all on function public.get_quizhub_attempt_review(uuid) from public,anon;
grant execute on function public.get_quizhub_attempt_review(uuid) to authenticated;

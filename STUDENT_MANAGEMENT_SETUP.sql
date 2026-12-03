-- QuizHub Student Management: online presence, admin overview and student quiz history
-- Run this file once in Supabase SQL Editor.

create table if not exists public.student_presence (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_seen_at timestamptz not null default now()
);

alter table public.student_presence enable row level security;
drop policy if exists "student_presence_insert_own" on public.student_presence;
create policy "student_presence_insert_own" on public.student_presence
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "student_presence_update_own" on public.student_presence;
create policy "student_presence_update_own" on public.student_presence
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "student_presence_admin_read" on public.student_presence;
drop policy if exists "student_presence_read_own_or_admin" on public.student_presence;
create policy "student_presence_read_own_or_admin" on public.student_presence
  for select to authenticated using (user_id = auth.uid() or public.is_quizhub_admin());
grant select, insert, update on public.student_presence to authenticated;

create index if not exists student_presence_last_seen_idx
  on public.student_presence(last_seen_at desc);

create or replace function public.get_quizhub_admin_student_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null or not public.is_quizhub_admin() then
    raise exception 'Administrator access required.';
  end if;

  return (
    with students as (
      select p.id, p.full_name, p.education_level, p.grade, p.created_at,
             u.email, u.last_sign_in_at,
             coalesce(a.attempts_count, 0)::int as attempts_count,
             a.average_percentage,
             a.highest_percentage,
             a.last_attempt_at,
             coalesce(pr.last_seen_at > now() - interval '90 seconds', false) as is_online
      from public.profiles p
      join auth.users u on u.id = p.id
      left join (
        select user_id, count(*)::int as attempts_count,
               round(avg(percentage), 1) as average_percentage,
               max(percentage) as highest_percentage,
               max(completed_at) as last_attempt_at
        from public.quiz_attempts
        group by user_id
      ) a on a.user_id = p.id
      left join public.student_presence pr on pr.user_id = p.id
      where not exists (
        select 1 from public.user_roles ur
        where ur.user_id = p.id and ur.role = 'admin'
      )
    ),
    daily as (
      select d.day::date as day,
             count(p.id)::int as registrations
      from generate_series(current_date - 29, current_date, interval '1 day') d(day)
      left join public.profiles p
        on p.created_at >= d.day
       and p.created_at < d.day + interval '1 day'
       and not exists (
         select 1 from public.user_roles ur
         where ur.user_id = p.id and ur.role = 'admin'
       )
      group by d.day
      order by d.day
    )
    select jsonb_build_object(
      'total_students', (select count(*) from students),
      'live_online', (select count(*) from students where is_online),
      'total_attempts', (select coalesce(sum(attempts_count), 0) from students),
      'average_score', (
        select round(avg(a.percentage), 1)
        from public.quiz_attempts a
        where exists (select 1 from students s where s.id = a.user_id)
      ),
      'active_students_30d', (
        select count(*) from students
        where last_attempt_at >= now() - interval '30 days'
      ),
      'new_this_month', (
        select count(*) from students
        where created_at >= date_trunc('month', now())
      ),
      'top_performer', (
        select jsonb_build_object('id',id,'full_name',full_name,'average_percentage',average_percentage,'attempts_count',attempts_count)
        from students
        where attempts_count > 0
        order by average_percentage desc nulls last, attempts_count desc, full_name
        limit 1
      ),
      'most_active', (
        select jsonb_build_object('id',id,'full_name',full_name,'attempts_count',attempts_count)
        from students
        where attempts_count > 0
        order by attempts_count desc, full_name
        limit 1
      ),
      'daily_registrations', coalesce((
        select jsonb_agg(jsonb_build_object('day',day,'registrations',registrations) order by day)
        from daily
      ), '[]'::jsonb),
      'students', coalesce((
        select jsonb_agg(to_jsonb(listed) order by listed.created_at desc)
        from (
          select * from students
          order by created_at desc
          limit 500
        ) listed
      ), '[]'::jsonb)
    )
  );
end;
$$;

create or replace function public.get_quizhub_admin_student_history(p_student_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_quizhub_admin() then
    raise exception 'Administrator access required.';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = p_student_id
      and not exists (
        select 1 from public.user_roles ur
        where ur.user_id = p.id and ur.role = 'admin'
      )
  ) then
    raise exception 'Student account not found.';
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'quiz_title', q.title,
      'score', a.score,
      'total_marks', a.total_marks,
      'percentage', a.percentage,
      'completed_at', a.completed_at
    ) order by a.completed_at desc)
    from public.quiz_attempts a
    join public.quizzes q on q.id = a.quiz_id
    where a.user_id = p_student_id
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.get_quizhub_admin_student_overview() from public, anon;
revoke all on function public.get_quizhub_admin_student_history(uuid) from public, anon;
grant execute on function public.get_quizhub_admin_student_overview() to authenticated;
grant execute on function public.get_quizhub_admin_student_history(uuid) to authenticated;

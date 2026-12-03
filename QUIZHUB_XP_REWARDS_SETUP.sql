-- QuizHub XP, Levels, Streaks and Badge Rewards
-- Run once in Supabase SQL Editor after the existing QuizHub setup.
-- Existing quiz attempts and answers are preserved. Existing unique quiz completions
-- are backfilled into XP so students do not start from zero.

create table if not exists public.user_xp (
 user_id uuid primary key references auth.users(id) on delete cascade,
 total_xp integer not null default 0 check(total_xp >= 0),
 current_streak integer not null default 0 check(current_streak >= 0),
 longest_streak integer not null default 0 check(longest_streak >= 0),
 last_activity_date date,
 updated_at timestamptz not null default now()
);

create table if not exists public.xp_transactions (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 amount integer not null check(amount > 0),
 reason text not null,
 source_key text not null,
 created_at timestamptz not null default now(),
 unique(user_id,source_key)
);
create index if not exists xp_transactions_user_created_idx
 on public.xp_transactions(user_id,created_at desc);

create table if not exists public.badge_definitions (
 code text primary key,
 name text not null,
 description text not null,
 icon text not null,
 sort_order integer not null default 0
);
create table if not exists public.user_badges (
 user_id uuid not null references auth.users(id) on delete cascade,
 badge_code text not null references public.badge_definitions(code) on delete cascade,
 earned_at timestamptz not null default now(),
 primary key(user_id,badge_code)
);

insert into public.badge_definitions(code,name,description,icon,sort_order) values
 ('first_step','First Step','Complete your first unique quiz','🌱',1),
 ('quiz_master','Quiz Master','Complete 10 different quizzes','📚',2),
 ('perfect_score','Perfect Score','Earn 100% on a quiz','💯',3),
 ('seven_day_streak','7 Day Streak','Study on 7 consecutive days','🔥',4),
 ('knowledge_seeker','Knowledge Seeker','Complete 25 different quizzes','🔎',5),
 ('quiz_champion','Quiz Champion','Complete 50 different quizzes','🏆',6)
on conflict(code) do update set name=excluded.name,description=excluded.description,icon=excluded.icon,sort_order=excluded.sort_order;

alter table public.user_xp enable row level security;
alter table public.xp_transactions enable row level security;
alter table public.badge_definitions enable row level security;
alter table public.user_badges enable row level security;

drop policy if exists "read_own_xp" on public.user_xp;
create policy "read_own_xp" on public.user_xp for select to authenticated using(user_id=auth.uid());
drop policy if exists "read_own_xp_transactions" on public.xp_transactions;
create policy "read_own_xp_transactions" on public.xp_transactions for select to authenticated using(user_id=auth.uid());
drop policy if exists "read_badge_definitions" on public.badge_definitions;
create policy "read_badge_definitions" on public.badge_definitions for select to authenticated using(true);
drop policy if exists "read_own_badges" on public.user_badges;
create policy "read_own_badges" on public.user_badges for select to authenticated using(user_id=auth.uid());

revoke all on public.user_xp,public.xp_transactions,public.badge_definitions,public.user_badges from anon,authenticated;
grant select on public.user_xp,public.xp_transactions,public.badge_definitions,public.user_badges to authenticated;

-- Backfill XP from each student's first saved attempt for each distinct quiz.
insert into public.xp_transactions(user_id,amount,reason,source_key,created_at)
select ranked.user_id,
       10 + case when ranked.percentage>=100 then 25
                 when ranked.percentage>=90 then 15
                 when ranked.percentage>=75 then 10
                 when ranked.percentage>=50 then 5 else 0 end,
       'Quiz completion: '||coalesce(ranked.quiz_title,'Quiz'),
       'quiz:'||ranked.quiz_id::text,
       ranked.completed_at
from (
 select distinct on (a.user_id,a.quiz_id)
        a.user_id,a.quiz_id,a.percentage,a.completed_at,q.title as quiz_title
 from public.quiz_attempts a
 left join public.quizzes q on q.id=a.quiz_id
 where a.completed_at is not null
 order by a.user_id,a.quiz_id,a.completed_at asc,a.id asc
) ranked
on conflict(user_id,source_key) do nothing;

-- Backfill daily streak bonuses at the 3rd and 7th consecutive active day.
with activity as (
 select distinct user_id,(completed_at at time zone 'Asia/Colombo')::date as activity_day
 from public.quiz_attempts where completed_at is not null
), numbered as (
 select user_id,activity_day,
        activity_day - (row_number() over(partition by user_id order by activity_day))::integer as streak_group
 from activity
), streak_days as (
 select user_id,activity_day,
        row_number() over(partition by user_id,streak_group order by activity_day) as day_number
 from numbered
)
insert into public.xp_transactions(user_id,amount,reason,source_key,created_at)
select user_id,case day_number when 3 then 20 when 7 then 50 end,
       case day_number when 3 then '3-day learning streak' else '7-day learning streak' end,
       'streak:'||activity_day::text,
       (activity_day::timestamp at time zone 'Asia/Colombo')
from streak_days where day_number in (3,7)
on conflict(user_id,source_key) do nothing;

insert into public.user_xp(user_id,total_xp)
select u.id,coalesce(sum(t.amount),0)::integer
from auth.users u left join public.xp_transactions t on t.user_id=u.id
group by u.id
on conflict(user_id) do update set total_xp=excluded.total_xp,updated_at=now();

-- Restore current and longest streaks from existing completed quiz dates.
with activity as (
 select distinct user_id,(completed_at at time zone 'Asia/Colombo')::date as activity_day
 from public.quiz_attempts where completed_at is not null
), numbered as (
 select user_id,activity_day,
        activity_day - (row_number() over(partition by user_id order by activity_day))::integer as streak_group
 from activity
), grouped as (
 select user_id,streak_group,min(activity_day) as first_day,max(activity_day) as last_day,count(*)::integer as run_length
 from numbered group by user_id,streak_group
), stats as (
 select user_id,max(run_length) as longest_streak,
        (array_agg(run_length order by last_day desc))[1] as latest_run,
        max(last_day) as last_day
 from grouped group by user_id
)
update public.user_xp x
set longest_streak=stats.longest_streak,
    current_streak=case when stats.last_day>=((now() at time zone 'Asia/Colombo')::date-1)
                         then stats.latest_run else 0 end,
    last_activity_date=stats.last_day,
    updated_at=now()
from stats where x.user_id=stats.user_id;

-- Backfill badges from existing quiz history and streak data.
insert into public.user_badges(user_id,badge_code,earned_at)
select a.user_id,'first_step',min(a.completed_at)
from public.quiz_attempts a group by a.user_id
on conflict(user_id,badge_code) do nothing;

insert into public.user_badges(user_id,badge_code,earned_at)
select user_id,'quiz_master',earned_at from (
 select user_id,min(completed_at) as earned_at
 from (
  select distinct on(user_id,quiz_id) user_id,quiz_id,completed_at
  from public.quiz_attempts where completed_at is not null
  order by user_id,quiz_id,completed_at
 ) q group by user_id having count(*)>=10
) s on conflict(user_id,badge_code) do nothing;

insert into public.user_badges(user_id,badge_code,earned_at)
select user_id,'knowledge_seeker',earned_at from (
 select user_id,max(completed_at) filter(where quiz_number=25) as earned_at
 from (
  select user_id,completed_at,row_number() over(partition by user_id order by completed_at) as quiz_number
  from (
   select distinct on(user_id,quiz_id) user_id,quiz_id,completed_at
   from public.quiz_attempts where completed_at is not null
   order by user_id,quiz_id,completed_at
  ) q
 ) numbered group by user_id having count(*)>=25
) s on conflict(user_id,badge_code) do nothing;

insert into public.user_badges(user_id,badge_code,earned_at)
select user_id,'quiz_champion',earned_at from (
 select user_id,max(completed_at) filter(where quiz_number=50) as earned_at
 from (
  select user_id,completed_at,row_number() over(partition by user_id order by completed_at) as quiz_number
  from (
   select distinct on(user_id,quiz_id) user_id,quiz_id,completed_at
   from public.quiz_attempts where completed_at is not null
   order by user_id,quiz_id,completed_at
  ) q
 ) numbered group by user_id having count(*)>=50
) s on conflict(user_id,badge_code) do nothing;

insert into public.user_badges(user_id,badge_code,earned_at)
select a.user_id,'perfect_score',min(a.completed_at)
from public.quiz_attempts a where a.percentage>=100
group by a.user_id on conflict(user_id,badge_code) do nothing;

insert into public.user_badges(user_id,badge_code,earned_at)
select user_id,'seven_day_streak',min(created_at)
from public.xp_transactions where source_key like 'streak:%'
group by user_id having bool_or(amount=50)
on conflict(user_id,badge_code) do nothing;

create or replace function public.award_quizhub_rewards()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
declare
 v_day date;
 v_last_day date;
 v_streak integer;
 v_longest integer;
 v_quiz_count integer;
 v_first_quiz boolean;
 v_bonus integer:=0;
 v_xp integer:=0;
begin
 if new.completed_at is null or new.user_id is null then return new; end if;
 perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,0));
 insert into public.user_xp(user_id) values(new.user_id) on conflict(user_id) do nothing;

 select not exists(
  select 1 from public.xp_transactions
  where user_id=new.user_id and source_key='quiz:'||new.quiz_id::text
 ) into v_first_quiz;

 if v_first_quiz then
  v_bonus:=case when new.percentage>=100 then 25
                when new.percentage>=90 then 15
                when new.percentage>=75 then 10
                when new.percentage>=50 then 5 else 0 end;
  v_xp:=10+v_bonus;
  insert into public.xp_transactions(user_id,amount,reason,source_key,created_at)
  values(new.user_id,v_xp,'Quiz completion','quiz:'||new.quiz_id::text,new.completed_at)
  on conflict(user_id,source_key) do nothing;
 end if;

 v_day:=(new.completed_at at time zone 'Asia/Colombo')::date;
 select last_activity_date,current_streak,longest_streak
 into v_last_day,v_streak,v_longest
 from public.user_xp where user_id=new.user_id for update;

 if v_last_day is null then v_streak:=1;
 elsif v_day>v_last_day then
  if v_day=v_last_day+1 then v_streak:=v_streak+1; else v_streak:=1; end if;
 elsif v_day<v_last_day then
  v_streak:=greatest(v_streak,1);
 end if;

 if v_day>=coalesce(v_last_day,v_day) then
  update public.user_xp
  set current_streak=v_streak,
      longest_streak=greatest(v_longest,v_streak),
      last_activity_date=v_day,
      updated_at=now()
  where user_id=new.user_id;
 end if;

 if v_day>=coalesce(v_last_day,v_day) and v_day<>v_last_day and v_streak in (3,7) then
  insert into public.xp_transactions(user_id,amount,reason,source_key,created_at)
  values(new.user_id,case v_streak when 3 then 20 else 50 end,
         case v_streak when 3 then '3-day learning streak' else '7-day learning streak' end,
         'streak:'||v_day::text,new.completed_at)
  on conflict(user_id,source_key) do nothing;
 end if;

 select count(distinct quiz_id)::integer into v_quiz_count
 from public.quiz_attempts where user_id=new.user_id and completed_at is not null;

 if v_quiz_count>=1 then
  insert into public.user_badges(user_id,badge_code) values(new.user_id,'first_step') on conflict do nothing;
 end if;
 if v_quiz_count>=10 then insert into public.user_badges(user_id,badge_code) values(new.user_id,'quiz_master') on conflict do nothing; end if;
 if v_quiz_count>=25 then insert into public.user_badges(user_id,badge_code) values(new.user_id,'knowledge_seeker') on conflict do nothing; end if;
 if v_quiz_count>=50 then insert into public.user_badges(user_id,badge_code) values(new.user_id,'quiz_champion') on conflict do nothing; end if;
 if new.percentage>=100 then insert into public.user_badges(user_id,badge_code) values(new.user_id,'perfect_score') on conflict do nothing; end if;
 if v_streak>=7 then insert into public.user_badges(user_id,badge_code) values(new.user_id,'seven_day_streak') on conflict do nothing; end if;

 update public.user_xp x
 set total_xp=(select coalesce(sum(t.amount),0)::integer from public.xp_transactions t where t.user_id=new.user_id),
     updated_at=now()
 where x.user_id=new.user_id;
 return new;
end;
$$;

drop trigger if exists quizhub_award_rewards_after_attempt on public.quiz_attempts;
create trigger quizhub_award_rewards_after_attempt
after insert on public.quiz_attempts
for each row execute function public.award_quizhub_rewards();

create or replace function public.get_my_rewards()
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare v_user uuid:=auth.uid();
begin
 if v_user is null then raise exception 'Please sign in.'; end if;
 return jsonb_build_object(
  'total_xp',(select coalesce(total_xp,0) from public.user_xp where user_id=v_user),
  'current_streak',(select coalesce(current_streak,0) from public.user_xp where user_id=v_user),
  'longest_streak',(select coalesce(longest_streak,0) from public.user_xp where user_id=v_user),
  'quiz_count',(select count(distinct quiz_id)::integer from public.quiz_attempts where user_id=v_user and completed_at is not null),
  'badges',coalesce((select jsonb_agg(jsonb_build_object('code',d.code,'name',d.name,'description',d.description,'icon',d.icon,'earned',ub.earned_at is not null,'earned_at',ub.earned_at) order by d.sort_order)
    from public.badge_definitions d left join public.user_badges ub on ub.badge_code=d.code and ub.user_id=v_user),'[]'::jsonb),
  'transactions',coalesce((select jsonb_agg(jsonb_build_object('amount',t.amount,'reason',t.reason,'created_at',t.created_at) order by t.created_at desc)
    from (select amount,reason,created_at from public.xp_transactions where user_id=v_user order by created_at desc limit 6) t),'[]'::jsonb)
 );
end;
$$;
revoke all on function public.get_my_rewards() from public,anon;
grant execute on function public.get_my_rewards() to authenticated;
revoke all on function public.award_quizhub_rewards() from public,anon,authenticated;

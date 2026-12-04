-- QuizHub: permanently delete one student account and all related relational data.
-- Run once in Supabase SQL Editor after this file is committed to GitHub.
--
-- Deleting the auth.users row triggers the existing ON DELETE CASCADE relationships:
-- profiles, quiz_attempts, attempt_answers, user_roles, rewards, presence,
-- notification recipients, and advertisement view analytics.
-- notifications.created_by uses ON DELETE SET NULL, preserving the notification
-- itself while removing its link to the deleted creator.

create or replace function public.delete_quizhub_student(p_student_id uuid)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null or not public.is_quizhub_admin() then
    raise exception 'Administrator access required.';
  end if;

  if p_student_id is null then
    raise exception 'Select a student account to delete.';
  end if;

  if p_student_id = auth.uid() then
    raise exception 'You cannot delete the currently signed-in administrator.';
  end if;

  if exists (
    select 1 from public.user_roles
    where user_id = p_student_id and role = 'admin'
  ) then
    raise exception 'Administrator accounts cannot be deleted from Student Management.';
  end if;

  if not exists (
    select 1
    from auth.users u
    join public.profiles p on p.id = u.id
    where u.id = p_student_id
  ) then
    raise exception 'Student account not found.';
  end if;

  -- Remove optional feedback rows when that table exists in this installation.
  if to_regclass('public.feedback') is not null then
    execute 'delete from public.feedback where user_id = $1' using p_student_id;
  end if;

  -- Deleting the auth account is the parent operation. Existing foreign keys
  -- cascade its student-owned rows across the QuizHub database.
  delete from auth.users where id = p_student_id;

  if not found then
    raise exception 'Student account could not be deleted.';
  end if;
end;
$$;

revoke all on function public.delete_quizhub_student(uuid) from public, anon;
grant execute on function public.delete_quizhub_student(uuid) to authenticated;

-- Permit only administrators to remove files in the deleted student's avatar folder.
drop policy if exists "QuizHub admins delete student avatars" on storage.objects;
create policy "QuizHub admins delete student avatars"
on storage.objects for delete to authenticated
using (
  bucket_id = 'quizhub-avatars'
  and public.is_quizhub_admin()
);

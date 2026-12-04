-- QuizHub: allow administrators to delete a sent notification for every recipient.
-- Run once in the Supabase SQL Editor after deploying the matching website update.
-- Deleting the parent notification cascades to notification_recipients,
-- so it disappears from every student's notification history.

grant delete on public.notifications to authenticated;

drop policy if exists "notifications_admin_delete" on public.notifications;
create policy "notifications_admin_delete"
on public.notifications for delete to authenticated
using (public.is_quizhub_admin());

-- Include old recipient row values in DELETE realtime events.
alter table public.notification_recipients replica identity full;

do $$
begin
 if not exists (
  select 1 from pg_publication_tables
  where pubname='supabase_realtime'
    and schemaname='public'
    and tablename='notification_recipients'
 ) then
  alter publication supabase_realtime add table public.notification_recipients;
 end if;
exception when undefined_object then
 raise notice 'supabase_realtime publication not found; enable it for notification_recipients in Supabase Dashboard.';
end;
$$;

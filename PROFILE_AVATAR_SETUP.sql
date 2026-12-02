-- QuizHub profile avatar storage setup
-- Run once in Supabase SQL Editor.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('quizhub-avatars','quizhub-avatars',true,3145728,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=true,file_size_limit=3145728,allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists "QuizHub avatars are publicly viewable" on storage.objects;
create policy "QuizHub avatars are publicly viewable" on storage.objects for select using (bucket_id='quizhub-avatars');
drop policy if exists "Students upload their own QuizHub avatar" on storage.objects;
create policy "Students upload their own QuizHub avatar" on storage.objects for insert to authenticated with check (bucket_id='quizhub-avatars' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "Students update their own QuizHub avatar" on storage.objects;
create policy "Students update their own QuizHub avatar" on storage.objects for update to authenticated using (bucket_id='quizhub-avatars' and (storage.foldername(name))[1]=auth.uid()::text) with check (bucket_id='quizhub-avatars' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "Students delete their own QuizHub avatar" on storage.objects;
create policy "Students delete their own QuizHub avatar" on storage.objects for delete to authenticated using (bucket_id='quizhub-avatars' and (storage.foldername(name))[1]=auth.uid()::text);

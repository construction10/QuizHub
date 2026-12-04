-- QuizHub: audience targeting for popup messages and advertisements
-- Run this once in the Supabase SQL Editor after deploying the matching website update.
-- Existing records remain visible to all students by default.

alter table public.site_popups
 add column if not exists audience_level text not null default 'all',
 add column if not exists audience_grade text;

alter table public.site_popups
 drop constraint if exists site_popups_audience_level_check;
alter table public.site_popups
 add constraint site_popups_audience_level_check
 check (audience_level in ('all','O/L','A/L'));

alter table public.site_advertisements
 add column if not exists audience_level text not null default 'all',
 add column if not exists audience_grade text;

alter table public.site_advertisements
 drop constraint if exists site_advertisements_audience_level_check;
alter table public.site_advertisements
 add constraint site_advertisements_audience_level_check
 check (audience_level in ('all','O/L','A/L'));

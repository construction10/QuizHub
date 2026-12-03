-- Fix: Admins need SELECT permission to read answer options while editing questions.
-- Run once in Supabase SQL Editor.

grant select on table public.options to authenticated;

-- Existing RLS policy admin_manage_options already restricts row access
-- to users for whom public.is_quizhub_admin() returns true.

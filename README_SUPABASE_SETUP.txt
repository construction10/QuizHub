# QuizHub — Dynamic learning platform

This build upgrades the existing QuizHub frontend while keeping its Supabase project URL and browser-safe publishable key.

## Learning hierarchy

`Education category (O/L or A/L) → Grade → Subject → Lesson → Quiz → Questions`

- O/L and A/L categories are seeded by the SQL migration.
- Admins can add any number of grades and subjects.
- Admins can create lessons, quizzes, questions and four-option MCQs.
- Lessons and quizzes are drafts until published.
- Students see only published content matching their saved education category and grade.
- Quiz marking is performed by a Supabase RPC; correct-answer flags are not sent to the student quiz UI.
- Student quiz history is stored separately from the editable profile.

## Before deploying

1. Make a backup of your current Supabase project (at least export the current SQL/schema).
2. For a brand-new database only, run `SUPABASE_SETUP.sql`. For an existing live QuizHub database, do not rerun the base setup file; back up the project, then run `SHARED_SUBJECT_SYSTEM_MIGRATION.sql` once. This creates the many-to-many A/L subject-to-stream links and consolidates duplicate subject rows while retaining their lessons, quizzes, questions and saved results.
3. In Supabase → Authentication → URL Configuration, keep your existing Site URL and add:
   `https://construction10.github.io/QuizHub/`
   as an allowed Redirect URL. Also add:
   `https://construction10.github.io/QuizHub/reset-password.html`
   as an allowed Redirect URL for password recovery. Do not replace your existing settings if they already work.
4. Upload the contents of this folder to the existing GitHub repository's `main` branch (keep the `css` and `js` folders).
5. Open `https://construction10.github.io/QuizHub/` and sign in with your existing student account.

## Give your account Admin access

First create/sign in to the account you want to use as administrator. In Supabase → Authentication → Users, copy that account's User UID. Then run this in SQL Editor, replacing the placeholder:

```sql
insert into public.user_roles(user_id, role)
values ('PASTE-ADMIN-USER-UID-HERE', 'admin')
on conflict (user_id) do update set role = 'admin';
```

The admin role cannot be assigned from the public website. Only a project owner with SQL access should promote an administrator. Admin page:
`https://construction10.github.io/QuizHub/admin-dashboard.html`

## Important security notes

- `js/supabase.js` contains the existing Supabase URL and publishable key. A publishable key is intended for browser use.
- Never put a Supabase `service_role` or secret key in frontend JavaScript.
- RLS is enabled for the new tables. Admin content writes require a row in `user_roles` with role `admin`.
- Students can read their own profile and results. Quiz correctness is checked by `submit_quiz_attempt` on the database.
- Test the administrator and a separate student account before announcing the site publicly.

## Existing data

The migration preserves existing profiles and removes the old fixed-grade constraint. Existing sample quiz cards/results in the old frontend are replaced with database-driven content. Old demo rows are not converted automatically into the new hierarchy.

## Current scope

This is a static GitHub Pages frontend connected to Supabase. Student profile basics, dynamic content navigation, quiz creation, publishing, MCQ creation, quiz submission and result history are connected. Password reset request and password update page are included. Email-change confirmation UX, profile-picture storage, rich question media, and detailed analytics are not part of this first migration. Quiz and question editing/deletion controls are available in the admin panel.

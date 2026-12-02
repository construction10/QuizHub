QUIZHUB – SUPABASE CONNECTION UPDATE

Included:
- Supabase browser client configured with the Project URL and Publishable Key you supplied.
- Student email/password sign-up and sign-in using Supabase Auth.
- Password reset request using Supabase Auth.
- Student profile loading and updates in public.profiles.
- Row Level Security policies so each student can access only their own profile.
- Logout and a basic signed-in check for the student quiz page.

IMPORTANT FIRST STEP:
1. Open Supabase Dashboard for your QuizHub project.
2. Go to SQL Editor > New query.
3. Open SUPABASE_SETUP.sql in this ZIP, copy all its contents into SQL Editor, and Run it.
4. In Supabase Authentication > URL Configuration, set Site URL to your deployed website URL.
   Add the deployed website URL and your local development URL to Redirect URLs if used.
5. In Authentication > Providers, make sure Email is enabled.
6. If email confirmation is enabled, users must confirm their email before signing in.
   Configure SMTP for reliable production email delivery.

SECURITY:
- The Publishable Key is intended for browser use. No service_role/secret key is included.
- Do not disable RLS.
- The admin dashboard is still a visual prototype and is NOT protected or connected.
  Do not expose real student data or use it as an admin portal until server-controlled
  admin authorization is implemented.
- The quiz questions, quiz cards, scores, and result history are still sample/demo content.
- The existing feedback table is not connected yet; its RLS is enabled with no policies,
  so client access remains blocked until a secure feedback workflow is added.

RUN:
Serve the extracted QuizHub_Combined folder using a static web server (not by opening
the HTML file directly from file://), because the JavaScript uses ES modules.

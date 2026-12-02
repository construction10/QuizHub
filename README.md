# QuizHub – Combined Frontend Starter

This ZIP combines the original Quiz Web App frontend with the O/L and A/L grade-selection feature.

## Pages
- `index.html` – student login demo
- `signup.html` – registration demo with O/L/A/L and grade selection
- `forgot-password.html` – password reset UI demo
- `student-dashboard.html` – dashboard with editable Education Profile
- `quiz.html` – sample quiz page
- `admin-dashboard.html` – admin dashboard prototype
- `grade_selection_demo_original/` – original grade-selection demo retained for reference

## Grade rules
- O/L: Grades 6, 7, 8, 9, 10
- A/L: Grades 12, 13

The selected profile is saved in browser localStorage for this frontend demonstration. Students can change level/grade from the dashboard; the dashboard header updates, and existing result rows are left intact.

## Important limitations
This is still a frontend prototype. Supabase Auth, database persistence, real quiz filtering, admin authorization, and real result storage are NOT connected. Browser localStorage is only a demo and is not a secure multi-user database. Before publishing, connect Supabase Auth and tables, enable Row Level Security (RLS), and never expose a service-role key in frontend code.

## Run
Extract the ZIP and open `quiz_web_app_frontend/index.html` in a browser. For the full experience, serve the folder with a local static web server.

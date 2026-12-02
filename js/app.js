import { supabase } from "./supabase.js";

const GRADES = { "O/L": ["6", "7", "8", "9", "10"], "A/L": ["12", "13"] };

function showMessage(element, message, isError = false) {
  if (!element) return;
  element.textContent = message;
  element.style.color = isError ? "#b42318" : "#147b52";
}
function fillGrades(select, level, selected = "") {
  if (!select) return;
  select.innerHTML = '<option value="">Choose grade</option>';
  (GRADES[level] || []).forEach(grade => {
    const option = document.createElement("option");
    option.value = grade;
    option.textContent = `Grade ${grade}`;
    select.appendChild(option);
  });
  if (selected && (GRADES[level] || []).includes(String(selected))) select.value = String(selected);
}
async function requireStudent() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    window.location.href = "index.html";
    return null;
  }
  return user;
}

// Sign-up grade selector
const signupLevel = document.getElementById("signup-level");
const signupGrade = document.getElementById("signup-grade");
if (signupLevel && signupGrade) {
  signupLevel.addEventListener("change", () => {
    fillGrades(signupGrade, signupLevel.value);
    signupGrade.disabled = !signupLevel.value;
  });
}

// Student registration
const signupForm = document.getElementById("signup-form");
if (signupForm) signupForm.addEventListener("submit", async event => {
  event.preventDefault();
  const button = signupForm.querySelector('button[type="submit"]');
  const password = document.getElementById("signup-password").value;
  const confirm = document.getElementById("signup-confirm").value;
  const level = signupLevel.value;
  const grade = signupGrade.value;
  if (password !== confirm) return alert("Passwords do not match.");
  if (!level || !grade) return alert("Please select your education level and grade.");
  button.disabled = true;
  button.textContent = "Creating account…";
  try {
    const name = document.getElementById("signup-name").value.trim();
    const email = document.getElementById("signup-email").value.trim();
    const { data, error } = await supabase.auth.signUp({
      email, password,
      options: { data: { full_name: name, education_level: level, grade } }
    });
    if (error) throw error;
    if (data.session) {
      window.location.href = "student-dashboard.html";
    } else {
      alert("Account created. Please check your email to confirm your account, then sign in.");
      window.location.href = "index.html";
    }
  } catch (error) {
    alert(error.message || "Could not create account.");
  } finally {
    button.disabled = false;
    button.textContent = "Create account";
  }
});

// Student sign in
const loginForm = document.getElementById("login-form");
if (loginForm) loginForm.addEventListener("submit", async event => {
  event.preventDefault();
  const button = loginForm.querySelector('button[type="submit"]');
  const email = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;
  button.disabled = true;
  button.textContent = "Signing in…";
  try {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    window.location.href = "student-dashboard.html";
  } catch (error) {
    alert(error.message || "Sign in failed.");
  } finally {
    button.disabled = false;
    button.textContent = "Sign in";
  }
});

// Password reset
const resetForm = document.getElementById("reset-form");
if (resetForm) resetForm.addEventListener("submit", async event => {
  event.preventDefault();
  const email = document.getElementById("reset-email").value.trim();
  const button = resetForm.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}${window.location.pathname.replace(/[^/]*$/, "")}index.html`
    });
    if (error) throw error;
    alert("If this email belongs to an account, a password reset email will be sent. Check your inbox.");
  } catch (error) {
    alert(error.message || "Could not send reset email.");
  } finally {
    button.disabled = false;
  }
});

// Student dashboard profile: load and save in Supabase
const profileForm = document.getElementById("profile-form");
if (profileForm) {
  (async () => {
    const user = await requireStudent();
    if (!user) return;
    const level = document.getElementById("profile-level");
    const grade = document.getElementById("profile-grade");
    const feedback = document.getElementById("profile-feedback");
    const pill = document.getElementById("student-level-pill");
    const welcome = document.querySelector(".welcome h1");
    const { data: profile, error } = await supabase
      .from("profiles")
      .select("full_name, education_level, grade")
      .eq("id", user.id)
      .maybeSingle();
    if (error) {
      showMessage(feedback, "Could not load profile: " + error.message, true);
      return;
    }
    const metadata = user.user_metadata || {};
    const current = profile || {
      full_name: metadata.full_name || user.email,
      education_level: metadata.education_level || "A/L",
      grade: metadata.grade || "12"
    };
    level.value = current.education_level || "A/L";
    fillGrades(grade, level.value, current.grade || "12");
    if (welcome) welcome.textContent = `Hello, ${current.full_name || user.email}! 👋`;
    const updateHeader = () => { if (pill) pill.textContent = `Level: ${level.value} · Grade ${grade.value}`; };
    updateHeader();
    level.addEventListener("change", () => { fillGrades(grade, level.value); updateHeader(); });
    grade.addEventListener("change", updateHeader);
    profileForm.addEventListener("submit", async event => {
      event.preventDefault();
      const submit = profileForm.querySelector('button[type="submit"]');
      submit.disabled = true;
      try {
        const { error: saveError } = await supabase.from("profiles").upsert({
          id: user.id,
          full_name: current.full_name || user.email,
          education_level: level.value,
          grade: grade.value,
          updated_at: new Date().toISOString()
        });
        if (saveError) throw saveError;
        updateHeader();
        showMessage(feedback, "Profile updated successfully. Your previous quiz results have not been changed.");
      } catch (error) {
        showMessage(feedback, error.message || "Could not save profile.", true);
      } finally {
        submit.disabled = false;
      }
    });
  })();
}

// Protect the quiz page with an authenticated student session.
if (document.getElementById("quiz-form")) {
  requireStudent();
}

// Logout links
document.querySelectorAll("[data-logout]").forEach(link => link.addEventListener("click", async event => {
  event.preventDefault();
  await supabase.auth.signOut();
  window.location.href = "index.html";
}));

// Admin dashboard remains a visual prototype: it is NOT secured or connected.
// Do not publish it as a real admin panel until server-controlled admin authorization is added.

// Existing sample quiz interaction (the question itself is still demo content).
const quizForm = document.getElementById("quiz-form");
if (quizForm) quizForm.addEventListener("submit", event => {
  event.preventDefault();
  const selected = quizForm.querySelector('input[name="answer"]:checked');
  const feedback = document.getElementById("quiz-feedback");
  if (!selected) return showMessage(feedback, "Please select an answer first.", true);
  showMessage(feedback, selected.value === "B" ? "Correct! Newton (N) is the SI unit of force." : "Not quite. The correct answer is Newton (N).", selected.value !== "B");
});

let remaining = 15 * 60;
const timer = document.getElementById("timer");
if (timer) {
  const updateTimer = () => {
    const m = String(Math.floor(remaining / 60)).padStart(2, "0");
    const s = String(remaining % 60).padStart(2, "0");
    timer.textContent = `${m}:${s}`;
    if (remaining > 0) remaining--;
  };
  updateTimer();
  setInterval(updateTimer, 1000);
}

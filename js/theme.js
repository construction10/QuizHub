(() => {
  const key = "quizhub-theme";
  let theme = "light";
  try { theme = localStorage.getItem(key) === "dark" ? "dark" : "light"; } catch {}
  const apply = value => {
    theme = value === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem(key, theme); } catch {}
    const button = document.querySelector(".theme-toggle");
    if (button) {
      button.textContent = theme === "dark" ? "☀ Light" : "☾ Dark";
      button.setAttribute("aria-label", theme === "dark" ? "Switch to light mode" : "Switch to dark mode");
      button.setAttribute("aria-pressed", String(theme === "dark"));
      button.title = theme === "dark" ? "Switch to light mode" : "Switch to dark mode";
    }
  };
  apply(theme);
  const mount = () => {
    if (document.querySelector(".theme-toggle")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "theme-toggle";
    button.addEventListener("click", () => apply(theme === "dark" ? "light" : "dark"));
    const notification = document.querySelector("#notification-bell");
    const avatar = document.querySelector("#profile-avatar-trigger");
    const host = document.querySelector(".top-actions");
    if (notification && notification.parentElement) {
      notification.parentElement.insertBefore(button, notification);
      button.classList.add("theme-toggle-near-profile");
    } else if (avatar && avatar.parentElement) {
      avatar.parentElement.insertBefore(button, avatar);
      button.classList.add("theme-toggle-near-profile");
    } else if (host) host.append(button);
    else {
      button.classList.add("auth-theme-toggle");
      document.body.append(button);
    }
    apply(theme);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, { once: true });
  else mount();
})();
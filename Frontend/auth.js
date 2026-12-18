document.addEventListener("DOMContentLoaded", () => {
  const loginForm = document.getElementById("loginForm");
  const emailInput = document.getElementById("email");
  const passwordInput = document.getElementById("password");
  const emailError = document.getElementById("emailError");
  const passwordError = document.getElementById("passwordError");
  const togglePasswordBtn = document.getElementById("togglePasswordBtn");
  const formStatus = document.getElementById("formStatus");
  const forgotLink = document.getElementById("forgotLink");
  const registerLink = document.getElementById("registerLink");

  if (togglePasswordBtn && passwordInput) {
    togglePasswordBtn.addEventListener("click", () => {
      const showing = passwordInput.type === "text";
      passwordInput.type = showing ? "password" : "text";
      togglePasswordBtn.setAttribute("aria-pressed", String(!showing));
      togglePasswordBtn.setAttribute("aria-label", showing ? "Show password" : "Hide password");
    });
  }

  function setError(inputEl, errorEl, message) {
    if (!inputEl || !errorEl) return;
    if (message) {
      inputEl.classList.add("is-invalid");
      errorEl.textContent = message;
      errorEl.hidden = false;
    } else {
      inputEl.classList.remove("is-invalid");
      errorEl.textContent = "";
      errorEl.hidden = true;
    }
  }

  if (emailInput) {
    emailInput.addEventListener("input", () => setError(emailInput, emailError, ""));
  }
  if (passwordInput) {
    passwordInput.addEventListener("input", () => setError(passwordInput, passwordError, ""));
  }

  if (loginForm) {
    loginForm.addEventListener("submit", (e) => {
      e.preventDefault();
      if (formStatus) formStatus.hidden = true;

      const email = (emailInput?.value || "").trim();
      const password = passwordInput?.value || "";
      let valid = true;

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setError(emailInput, emailError, "Please enter a valid email address.");
        valid = false;
      }

      if (!password || password.length < 6) {
        setError(passwordInput, passwordError, "Password must be at least 6 characters.");
        valid = false;
      }

      if (!valid) return;

      if (formStatus) {
        formStatus.textContent = `Signed in as ${email} (demo preview — backend auth not connected yet).`;
        formStatus.hidden = false;
      }
    });
  }

  [forgotLink, registerLink].forEach((link) => {
    if (!link) return;
    link.addEventListener("click", (e) => {
      e.preventDefault();
      if (formStatus) {
        formStatus.textContent = `${link.textContent} page is next in the Authentication flow.`;
        formStatus.hidden = false;
      }
    });
  });
});

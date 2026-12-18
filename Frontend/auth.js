document.addEventListener("DOMContentLoaded", () => {
  // Show / hide password toggle (works for one or more password fields)
  document.querySelectorAll("[data-toggle-password]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = btn.getAttribute("data-toggle-password");
      const input = targetId ? document.getElementById(targetId) : null;
      if (!input) return;

      const showing = input.type === "text";
      input.type = showing ? "password" : "text";
      btn.setAttribute("aria-pressed", String(!showing));
      btn.setAttribute("aria-label", showing ? "Show password" : "Hide password");
    });
  });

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

  function clearOnInput(inputEl, errorEl) {
    if (!inputEl) return;
    inputEl.addEventListener("input", () => setError(inputEl, errorEl, ""));
  }

  const formStatus = document.getElementById("formStatus");
  const isValidEmail = (val) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);

  // 1. Login Form
  const loginForm = document.getElementById("loginForm");
  if (loginForm) {
    const emailInput = document.getElementById("email");
    const passwordInput = document.getElementById("password");
    const emailError = document.getElementById("emailError");
    const passwordError = document.getElementById("passwordError");

    clearOnInput(emailInput, emailError);
    clearOnInput(passwordInput, passwordError);

    loginForm.addEventListener("submit", (e) => {
      e.preventDefault();
      if (formStatus) formStatus.hidden = true;

      const email = (emailInput?.value || "").trim();
      const password = passwordInput?.value || "";
      let valid = true;

      if (!isValidEmail(email)) {
        setError(emailInput, emailError, "Please enter a valid email address.");
        valid = false;
      }
      if (password.length < 6) {
        setError(passwordInput, passwordError, "Password must be at least 6 characters.");
        valid = false;
      }

      if (!valid || !formStatus) return;
      const submitBtn = document.getElementById("loginSubmitBtn");
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Signing in…";
      }
      formStatus.textContent = `Signed in as ${email}. Opening your dashboard…`;
      formStatus.hidden = false;
      setTimeout(() => {
        window.location.href = "./dashboard.html";
      }, 650);
    });
  }

  // 2. Register Form
  const registerForm = document.getElementById("registerForm");
  if (registerForm) {
    const nameInput = document.getElementById("fullName");
    const emailInput = document.getElementById("email");
    const passwordInput = document.getElementById("password");
    const nameError = document.getElementById("fullNameError");
    const emailError = document.getElementById("emailError");
    const passwordError = document.getElementById("passwordError");

    clearOnInput(nameInput, nameError);
    clearOnInput(emailInput, emailError);
    clearOnInput(passwordInput, passwordError);

    registerForm.addEventListener("submit", (e) => {
      e.preventDefault();
      if (formStatus) formStatus.hidden = true;

      const fullName = (nameInput?.value || "").trim();
      const email = (emailInput?.value || "").trim();
      const password = passwordInput?.value || "";
      let valid = true;

      if (fullName.length < 2) {
        setError(nameInput, nameError, "Please enter your full name.");
        valid = false;
      }
      if (!isValidEmail(email)) {
        setError(emailInput, emailError, "Please enter a valid email address.");
        valid = false;
      }
      if (password.length < 8) {
        setError(passwordInput, passwordError, "Password must be at least 8 characters.");
        valid = false;
      }

      if (!valid || !formStatus) return;
      formStatus.textContent = `Account created for ${fullName} (${email}) — demo preview.`;
      formStatus.hidden = false;
    });
  }

  // 3. Forgot Password Form
  const forgotForm = document.getElementById("forgotForm");
  if (forgotForm) {
    const emailInput = document.getElementById("email");
    const emailError = document.getElementById("emailError");

    clearOnInput(emailInput, emailError);

    forgotForm.addEventListener("submit", (e) => {
      e.preventDefault();
      if (formStatus) formStatus.hidden = true;

      const email = (emailInput?.value || "").trim();
      if (!isValidEmail(email)) {
        setError(emailInput, emailError, "Please enter a valid email address.");
        return;
      }

      if (formStatus) {
        formStatus.innerHTML = `Reset link sent to <strong>${email}</strong> (demo preview). <a href="./reset-password.html">Continue to reset password →</a>`;
        formStatus.hidden = false;
      }
    });
  }

  // 4. Reset Password Form
  const resetForm = document.getElementById("resetForm");
  if (resetForm) {
    const newPassword = document.getElementById("newPassword");
    const confirmPassword = document.getElementById("confirmPassword");
    const newPasswordError = document.getElementById("newPasswordError");
    const confirmPasswordError = document.getElementById("confirmPasswordError");

    clearOnInput(newPassword, newPasswordError);
    clearOnInput(confirmPassword, confirmPasswordError);

    resetForm.addEventListener("submit", (e) => {
      e.preventDefault();
      if (formStatus) formStatus.hidden = true;

      const pw1 = newPassword?.value || "";
      const pw2 = confirmPassword?.value || "";
      let valid = true;

      if (pw1.length < 8) {
        setError(newPassword, newPasswordError, "Password must be at least 8 characters.");
        valid = false;
      }
      if (pw2 !== pw1) {
        setError(confirmPassword, confirmPasswordError, "Passwords do not match.");
        valid = false;
      }

      if (!valid || !formStatus) return;
      formStatus.innerHTML = `Password updated (demo preview). <a href="./login.html">Back to Log In →</a>`;
      formStatus.hidden = false;
    });
  }
});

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

  const register = document.getElementById("registerForm");
  const form = register || document.getElementById("loginForm");
  if (form) {
    const byId = (id) => document.getElementById(id);
    const email = byId("email");
    const password = byId("password");
    const fullName = byId("fullName");
    const code = byId("otpCode");
    const resend = byId("resendBtn");
    const submit = form.querySelector('[type="submit"]');
    const google = byId("googleBtn");
    const googleError = byId("googleError");
    const googleLabel = google.querySelector("span");
    let step = register ? "send-otp" : "login";
    let details;
    let busy = false;
    let cooldown = 0;

    function status(message) {
      formStatus.className = "field-error";
      formStatus.textContent = message;
      formStatus.hidden = !message;
    }

    const url = new URL(location.href);
    if (url.searchParams.get("error") === "google") {
      googleError.textContent = "Google sign-in didn’t finish. Try again or continue with email.";
      googleError.hidden = false;
      url.searchParams.delete("error");
      url.hash = "";
      history.replaceState(history.state, "", url);
    }

    google.addEventListener("click", () => {
      if (busy) return;
      busy = true;
      buttons();
      status("");
      googleError.hidden = true;
      googleLabel.textContent = "Connecting to Google…";
      location.assign("/api/auth/google");
    });

    // Restore the controls when Back returns to a cached page.
    window.addEventListener("pageshow", event => {
      if (!event.persisted) return;
      busy = false;
      googleLabel.textContent = "Continue with Google";
      buttons();
    });

    accountApi("session").then(({ user }) => {
      if (user && !busy) location.replace("./dashboard.html");
    }).catch(err => status(err.message));

    function buttons() {
      submit.disabled = busy;
      google.disabled = busy;
      if (!resend) return;
      resend.disabled = busy || cooldown > 0;
      resend.textContent = cooldown ? "Resend (" + cooldown + "s)" : "Resend";
    }

    function showStep(next, title, subtitle, label, ...fields) {
      step = next;
      byId("googleOption").hidden = true;
      form.querySelectorAll(".field-group").forEach(group => {
        group.hidden = !fields.some(field => group.contains(field));
      });
      byId("restart").hidden = false;
      document.querySelector(".legal-note").hidden = next !== "register";
      document.querySelector(".auth-title").textContent = title;
      document.querySelector(".auth-subtitle").textContent = subtitle;
      submit.textContent = label;
      fields[0].focus();
    }

    async function run(action) {
      if (busy) return;
      busy = true;
      buttons();
      googleError.hidden = true;
      status("");
      try {
        await action();
      } catch (err) {
        status(err.message);
      } finally {
        busy = false;
        buttons();
      }
    }

    async function sendCode() {
      await accountApi("send-otp", details);
      showStep("verify-otp", "Verify your email", "Check " + details.email + " for a six-digit code.",
        "Verify OTP", code);
      byId("otpHint").textContent = "The code expires in 10 minutes. Already registered? Log in instead.";
      code.value = "";
      cooldown = 60;
      const timer = setInterval(() => {
        if (--cooldown === 0 || step !== "verify-otp") clearInterval(timer);
        buttons();
      }, 1000);
    }

    resend?.addEventListener("click", () => run(sendCode));
    form.addEventListener("submit", event => {
      event.preventDefault();
      run(async () => {
        const address = email.value.trim().toLowerCase();
        if (step === "send-otp" || step === "login") {
          if (!isValidEmail(address)) return status("Enter a valid email address.");
          if (register) {
            details = { fullName: fullName.value.trim(), email: address };
            if (details.fullName.length < 2) return status("Enter your full name.");
            return sendCode();
          }
        }
        if (step === "verify-otp") {
          const token = code.value.trim();
          if (!/^\d{6}$/.test(token)) return status("Enter the six-digit code.");
          await accountApi(step, { email: details.email, code: token });
          code.value = "";
          return showStep("register", "Set your password", "Email verified. Choose a password for " + details.email + ".",
            "Create Account", password, byId("confirmPassword"));
        }
        const secret = password.value;
        if (!secret) return status("Enter your password.");
        if (register && (secret.length < 8 || secret.length > 128)) return status("Use 8 to 128 characters for your password.");
        if (register && secret !== byId("confirmPassword").value) return status("Passwords do not match.");
        await accountApi(step, { email: register ? details.email : address, password: secret });
        location.replace("./dashboard.html");
      });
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
        formStatus.textContent = "Password reset is a demo. No email was sent.";
        const preview = document.createElement("a");
        preview.href = "./reset-password.html";
        preview.textContent = " Preview reset page";
        formStatus.append(preview);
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

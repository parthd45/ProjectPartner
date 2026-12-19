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
    let pendingEmail = "";
    let busy = false;
    let cooldown = 0;

    async function restoreSession() {
      try {
        const { auth } = await getSupabaseClient();
        const { data } = await auth.getSession();
        if (!data.session || busy || pendingEmail) return;
        const { data: current } = await auth.getUser();
        if (current.user && !busy && !pendingEmail) location.replace("./dashboard.html");
      } catch (error) {
        if (!busy) status(error.message || "Could not check your session.");
      }
    }
    restoreSession();

    function status(message, success = false) {
      formStatus.classList.toggle("field-error", !success);
      formStatus.classList.toggle("form-status", success);
      formStatus.textContent = message;
      formStatus.hidden = !message;
    }

    function refreshButtons() {
      submit.disabled = busy;
      resend.disabled = busy || cooldown > 0;
      resend.textContent = cooldown ? "Resend (" + cooldown + "s)" : "Resend";
    }

    function startCooldown() {
      cooldown = 60;
      const timer = setInterval(() => {
        if (--cooldown === 0) clearInterval(timer);
        refreshButtons();
      }, 1000);
    }

    function showVerification(address, sent) {
      pendingEmail = address;
      password.value = "";
      form.querySelectorAll(".field-group, .forgot-row, .legal-note").forEach(el => el.hidden = true);
      byId("otpGroup").hidden = false;
      byId("otpHint").textContent = "Enter the code for " + address + ".";
      document.querySelector(".auth-title").textContent = "Verify your email";
      document.querySelector(".auth-subtitle").textContent = sent
        ? "Check your inbox or spam folder. If you already have an account, log in."
        : "Your email is unconfirmed. Use your code or request another.";
      const restart = document.createElement("a");
      restart.className = "auth-link";
      restart.href = location.pathname;
      restart.textContent = "Use another email";
      byId("otpGroup").append(restart);
      submit.textContent = "Verify and continue";
      if (sent) startCooldown();
      code.focus();
    }

    async function run(action) {
      if (busy) return;
      busy = true;
      status("");
      refreshButtons();
      try {
        const client = await getSupabaseClient();
        await action(client.auth);
      } catch (error) {
        status(error.message || "Unable to connect. Please try again.");
      } finally {
        busy = false;
        refreshButtons();
      }
    }

    resend.addEventListener("click", () => run(async auth => {
      const { error } = await auth.resend({ type: "signup", email: pendingEmail });
      if (error) throw error;
      startCooldown();
      code.value = "";
      code.focus();
      status("Check your inbox for a new code.", true);
    }));

    form.addEventListener("submit", event => {
      event.preventDefault();
      const address = email.value.trim().toLowerCase();
      const name = fullName?.value.trim();
      const token = code.value.trim();
      const secret = password.value;
      if (pendingEmail) {
        if (!/^\d{6}$/.test(token)) return status("Enter the six-digit code.");
      } else {
        if (register && name.length < 2) return status("Enter your full name.");
        if (!isValidEmail(address)) return status("Enter a valid email address.");
        if (!secret) return status("Enter your password.");
        if (register && secret.length < 8) return status("Use at least eight characters for your password.");
      }

      run(async auth => {
        let result;
        if (pendingEmail) {
          result = await auth.verifyOtp({ email: pendingEmail, token, type: "email" });
        } else if (register) {
          result = await auth.signUp({
            email: address, password: secret, options: { data: { full_name: name } }
          });
        } else {
          result = await auth.signInWithPassword({ email: address, password: secret });
        }
        const { data, error } = result;
        if (!register && !pendingEmail && error?.code === "email_not_confirmed") {
          return showVerification(address, false);
        }
        if (error) throw error;
        if (data.session) return location.replace("./dashboard.html");
        if (register && !pendingEmail) return showVerification(address, true);
        status("Please log in again to continue.");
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

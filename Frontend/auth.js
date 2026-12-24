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
    inputEl.setAttribute("aria-invalid", String(Boolean(message)));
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
    if (!register && url.searchParams.get("password") === "changed") {
      formStatus.textContent = "Password changed. Log in with your new password.";
      formStatus.hidden = false;
      url.searchParams.delete("password");
      history.replaceState(history.state, "", url);
    }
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

    // Opening an auth page is an explicit choice, even with an active session.
    const sessionNote = document.createElement("div");
    sessionNote.className = "session-note";
    sessionNote.hidden = true;
    byId("googleOption").before(sessionNote);
    async function checkSession() {
      sessionNote.hidden = true;
      try {
        const { user } = await accountApi("session");
        if (!user || busy || !["send-otp", "login"].includes(step)) return;
        const resume = document.createElement("a");
        resume.href = "./dashboard.html";
        resume.className = "auth-link";
        resume.textContent = "Open dashboard";
        const logout = document.createElement("button");
        logout.type = "button";
        logout.className = "auth-link";
        logout.textContent = "Log out";
        logout.onclick = () => run(async () => {
          await accountApi("logout", {});
          sessionNote.hidden = true;
          email.focus();
        });
        sessionNote.replaceChildren("Signed in as " + user.full_name, resume, logout);
        sessionNote.hidden = false;
      } catch (err) {
        if (!busy) status(err.message);
      }
    }
    checkSession();
    window.addEventListener("pageshow", event => {
      if (event.persisted) checkSession();
    });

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
      sessionNote.hidden = true;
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

  function recoveryStatus(message, error = false) {
    formStatus.className = error ? "field-error" : "form-status";
    formStatus.textContent = message;
    formStatus.hidden = !message;
  }

  const forgotForm = document.getElementById("forgotForm");
  if (forgotForm) {
    const emailInput = document.getElementById("email");
    const emailError = document.getElementById("emailError");

    clearOnInput(emailInput, emailError);

    const submit = forgotForm.querySelector('[type="submit"]');
    emailInput.addEventListener("input", () => recoveryStatus(""));
    forgotForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (submit.disabled) return;
      recoveryStatus("");

      const email = (emailInput?.value || "").trim();
      if (!isValidEmail(email)) {
        setError(emailInput, emailError, "Please enter a valid email address.");
        emailInput.focus();
        return;
      }

      submit.disabled = true;
      emailInput.readOnly = true;
      submit.textContent = "Sending…";
      try {
        await accountApi("forgot-password", { email });
        recoveryStatus("If an account exists, check your inbox and spam folder for a reset link. Wait a minute before requesting another.");
      } catch (err) {
        recoveryStatus(err.status ? err.message : "Couldn’t connect. Check your connection and try again.", true);
      } finally {
        emailInput.readOnly = false;
        submit.textContent = "Send Reset Link";
        submit.disabled = false;
      }
    });
  }

  const resetForm = document.getElementById("resetForm");
  if (resetForm) {
    const newPassword = document.getElementById("newPassword");
    const confirmPassword = document.getElementById("confirmPassword");
    const newPasswordError = document.getElementById("newPasswordError");
    const confirmPasswordError = document.getElementById("confirmPasswordError");
    const submit = resetForm.querySelector('[type="submit"]');
    const requestLink = document.getElementById("requestNewLink");
    // A second email link opened in the same tab may only change the fragment.
    window.addEventListener("hashchange", () => {
      if (location.hash) location.reload();
    });
    const tokens = new URLSearchParams(location.hash.slice(1)).getAll("token");
    let token = tokens.length === 1 ? tokens[0] : "";
    history.replaceState(null, "", location.pathname);

    function finish(message, error) {
      token = "";
      resetForm.reset();
      resetForm.querySelectorAll(".field-group").forEach(group => group.hidden = true);
      submit.hidden = true;
      submit.disabled = true;
      requestLink.hidden = !error;
      document.querySelector(".auth-title").textContent = error ? "Reset link unavailable" : "Password saved";
      document.querySelector(".auth-subtitle").hidden = true;
      recoveryStatus(message, error);
      (error ? requestLink : resetForm.querySelector('a[href="./login.html"]')).focus();
    }

    if (!/^[a-zA-Z0-9_-]{32,256}$/.test(token)) {
      finish("Open the full link from your email or request a new one.", true);
      return;
    }
    submit.disabled = false;

    clearOnInput(newPassword, newPasswordError);
    clearOnInput(confirmPassword, confirmPasswordError);

    resetForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!token || submit.disabled) return;
      recoveryStatus("");

      const pw1 = newPassword?.value || "";
      const pw2 = confirmPassword?.value || "";
      let valid = true;

      setError(newPassword, newPasswordError, "");
      setError(confirmPassword, confirmPasswordError, "");
      if (pw1.length < 8 || pw1.length > 128) {
        setError(newPassword, newPasswordError, "Use 8 to 128 characters for your password.");
        valid = false;
      }
      if (pw2 !== pw1) {
        setError(confirmPassword, confirmPasswordError, "Passwords do not match.");
        valid = false;
      }

      if (!valid) {
        resetForm.querySelector(".is-invalid").focus();
        return;
      }
      submit.disabled = true;
      submit.textContent = "Saving…";
      newPassword.readOnly = confirmPassword.readOnly = true;
      try {
        await accountApi("reset-password", { token, password: pw1 });
        finish("You can now log in with your new password.", false);
      } catch (err) {
        if ([400, 422, 502].includes(err.status)) {
          finish(err.message, true);
          return;
        }
        recoveryStatus(err.status ? err.message : "Couldn’t confirm the change. Try logging in or request a new link.", true);
        requestLink.hidden = false;
        newPassword.readOnly = confirmPassword.readOnly = false;
        submit.disabled = false;
        submit.textContent = "Save Password";
      }
    });
  }
});

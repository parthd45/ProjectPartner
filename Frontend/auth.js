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

  // 2. Register Form (with Brevo 6-digit email verification)
  const registerForm = document.getElementById("registerForm");
  if (registerForm) {
    const nameInput = document.getElementById("fullName");
    const emailInput = document.getElementById("email");
    const passwordInput = document.getElementById("password");
    const nameError = document.getElementById("fullNameError");
    const emailError = document.getElementById("emailError");
    const passwordError = document.getElementById("passwordError");

    const sendOtpBtn = document.getElementById("sendOtpBtn");
    const otpGroup = document.getElementById("otpGroup");
    const otpCodeInput = document.getElementById("otpCode");
    const verifyOtpBtn = document.getElementById("verifyOtpBtn");
    const otpError = document.getElementById("otpError");
    const otpHint = document.getElementById("otpHint");
    const emailVerifiedBadge = document.getElementById("emailVerifiedBadge");

    let verifiedEmail = "";
    let pendingOtpToken = "";
    let resendTimer = null;

    function resolveApiUrl(endpoint) {
      const { protocol, hostname, port } = window.location;
      const staticPorts = new Set(["5500", "5501", "5502", "5173", "8080"]);
      if (protocol === "file:") {
        return `http://localhost:3000${endpoint}`;
      }
      if ((hostname === "localhost" || hostname === "127.0.0.1") && staticPorts.has(port)) {
        return `http://${hostname}:3000${endpoint}`;
      }
      return endpoint;
    }

    async function postApiJson(endpoint, payload) {
      const res = await fetch(resolveApiUrl(endpoint), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const rawText = await res.text();
      let data = null;
      if (rawText) {
        try {
          data = JSON.parse(rawText);
        } catch {
          data = null;
        }
      }
      if (!data) {
        throw new Error(
          res.status === 404
            ? "Verification API endpoint (/api) was not found. Make sure Backend/server.js is running or Vercel API routes are deployed."
            : `Unexpected server response (${res.status}).`
        );
      }
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `Request failed (${res.status}).`);
      }
      return data;
    }

    clearOnInput(nameInput, nameError);
    clearOnInput(emailInput, emailError);
    clearOnInput(passwordInput, passwordError);
    clearOnInput(otpCodeInput, otpError);

    if (emailInput) {
      emailInput.addEventListener("input", () => {
        const current = emailInput.value.trim().toLowerCase();
        if (current !== verifiedEmail) {
          pendingOtpToken = "";
        }
        if (verifiedEmail && current !== verifiedEmail) {
          verifiedEmail = "";
          if (emailVerifiedBadge) emailVerifiedBadge.hidden = true;
          if (sendOtpBtn) {
            sendOtpBtn.disabled = false;
            sendOtpBtn.classList.remove("btn-inline-verified");
            sendOtpBtn.textContent = "Send Code";
          }
          if (verifyOtpBtn) {
            verifyOtpBtn.disabled = false;
            verifyOtpBtn.classList.remove("btn-inline-verified");
            verifyOtpBtn.textContent = "Verify";
          }
          if (otpCodeInput) otpCodeInput.value = "";
        }
      });
    }

    function startResendCooldown(seconds = 30) {
      if (!sendOtpBtn) return;
      clearInterval(resendTimer);
      let left = seconds;
      sendOtpBtn.disabled = true;
      sendOtpBtn.textContent = `Resend (${left}s)`;
      resendTimer = setInterval(() => {
        left -= 1;
        if (left <= 0) {
          clearInterval(resendTimer);
          sendOtpBtn.disabled = false;
          sendOtpBtn.textContent = "Resend Code";
        } else {
          sendOtpBtn.textContent = `Resend (${left}s)`;
        }
      }, 1000);
    }

    sendOtpBtn?.addEventListener("click", async () => {
      if (formStatus) formStatus.hidden = true;
      setError(emailInput, emailError, "");
      setError(otpCodeInput, otpError, "");

      const email = (emailInput?.value || "").trim().toLowerCase();
      if (!isValidEmail(email)) {
        setError(emailInput, emailError, "Please enter a valid email address first.");
        return;
      }

      sendOtpBtn.disabled = true;
      sendOtpBtn.textContent = "Sending…";

      try {
        const data = await postApiJson("/api/send-otp", { email });
        pendingOtpToken = data.otpToken || "";

        if (otpGroup) otpGroup.hidden = false;
        if (otpHint) otpHint.textContent = `Code sent to ${email}. Expires in 10 minutes.`;
        if (otpCodeInput) otpCodeInput.focus();
        startResendCooldown(30);
      } catch (err) {
        setError(emailInput, emailError, err.message || "Failed to send code. Make sure Backend/server.js is running.");
        sendOtpBtn.disabled = false;
        sendOtpBtn.textContent = "Send Code";
      }
    });

    verifyOtpBtn?.addEventListener("click", async () => {
      setError(otpCodeInput, otpError, "");
      const email = (emailInput?.value || "").trim().toLowerCase();
      const code = (otpCodeInput?.value || "").trim();

      if (!/^\d{6}$/.test(code)) {
        setError(otpCodeInput, otpError, "Please enter the 6-digit code.");
        return;
      }

      verifyOtpBtn.disabled = true;
      verifyOtpBtn.textContent = "Verifying…";

      try {
        await postApiJson("/api/verify-otp", { email, code, otpToken: pendingOtpToken });

        verifiedEmail = email;
        pendingOtpToken = "";
        clearInterval(resendTimer);
        if (otpCodeInput) otpCodeInput.value = "";
        if (emailVerifiedBadge) emailVerifiedBadge.hidden = false;
        if (otpGroup) otpGroup.hidden = true;
        if (sendOtpBtn) {
          sendOtpBtn.disabled = true;
          sendOtpBtn.classList.add("btn-inline-verified");
          sendOtpBtn.textContent = "✓ Verified";
        }
        verifyOtpBtn.disabled = true;
        verifyOtpBtn.classList.add("btn-inline-verified");
        verifyOtpBtn.textContent = "✓";
        if (formStatus) {
          formStatus.textContent = `Email ${email} verified! You can now create your account.`;
          formStatus.hidden = false;
        }
      } catch (err) {
        setError(otpCodeInput, otpError, err.message || "Verification failed.");
        verifyOtpBtn.disabled = false;
        verifyOtpBtn.textContent = "Verify";
      }
    });

    registerForm.addEventListener("submit", (e) => {
      e.preventDefault();
      if (formStatus) formStatus.hidden = true;

      const fullName = (nameInput?.value || "").trim();
      const email = (emailInput?.value || "").trim().toLowerCase();
      const password = passwordInput?.value || "";
      let valid = true;

      if (fullName.length < 2) {
        setError(nameInput, nameError, "Please enter your full name.");
        valid = false;
      }
      if (!isValidEmail(email)) {
        setError(emailInput, emailError, "Please enter a valid email address.");
        valid = false;
      } else if (verifiedEmail !== email) {
        setError(emailInput, emailError, "Please verify your email address with the 6-digit code first.");
        valid = false;
      }
      if (password.length < 8) {
        setError(passwordInput, passwordError, "Password must be at least 8 characters.");
        valid = false;
      }

      if (!valid || !formStatus) return;
      formStatus.innerHTML = `Account created for <strong>${fullName}</strong> (${email})! <a href="./dashboard.html">Go to Dashboard →</a>`;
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

function setupPasswordSettings(accountId) {
  const panel = document.getElementById("passwordSettings");
  const message = document.getElementById("passwordMessage");
  const form = document.getElementById("passwordForm");
  const fields = form.querySelector(".password-fields");
  const submit = form.querySelector("button");
  const current = document.getElementById("currentPassword");
  const next = document.getElementById("nextPassword");
  const repeat = document.getElementById("repeatPassword");
  const login = document.getElementById("passwordLogin");
  const retry = document.getElementById("passwordRetry");
  let hasPassword;
  panel.hidden = false;

  function notifyUser(text, invalidField) {
    message.textContent = text;
    message.classList.toggle("is-error", Boolean(invalidField));
    invalidField?.focus();
  }

  async function checkPassword() {
    retry.hidden = login.hidden = form.hidden = true;
    form.reset();
    notifyUser("Checking your account…");
    try {
      const { user } = await accountApi("password-status");
      if (typeof user?.hasPassword !== "boolean") throw new Error();
      if (user.id !== accountId) return location.reload();
      hasPassword = user.hasPassword;
      fields.hidden = form.querySelector("a").hidden = !hasPassword;
      submit.textContent = hasPassword ? "Change password" : "Send setup link";
      notifyUser(hasPassword
        ? "Changing your password signs you out. Log in again with your new password."
        : "Set a ProjectPartner password using a one-time email link. You can still sign in with Google.");
      form.hidden = false;
    } catch (err) {
      retry.hidden = false;
      login.hidden = err.status !== 401;
      notifyUser(err.status ? err.message : "Couldn’t check your account. Try again.");
    }
  }

  retry.addEventListener("click", checkPassword);
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (submit.disabled || form.hidden) return;
    if (hasPassword) {
      if (!current.value) return notifyUser("Enter your current password.", current);
      if (next.value.length < 8 || next.value.length > 128) {
        return notifyUser("Use 8 to 128 characters for your new password.", next);
      }
      if (current.value === next.value) return notifyUser("Choose a different password.", next);
      if (next.value !== repeat.value) return notifyUser("The passwords don’t match.", repeat);
    }

    const label = submit.textContent;
    submit.disabled = true;
    submit.textContent = hasPassword ? "Saving…" : "Sending…";
    current.readOnly = next.readOnly = repeat.readOnly = true;
    try {
      if (hasPassword) {
        await accountApi("change-password", { currentPassword: current.value, password: next.value });
        form.reset();
        form.hidden = true;
        location.replace("./login.html?password=changed");
      } else {
        await accountApi("set-password", {});
        notifyUser("Check your inbox for a one-time setup link. Wait a minute before requesting another.");
      }
    } catch (err) {
      if (err.status === 409) return checkPassword();
      if (err.status === 401) {
        current.value = "";
        login.hidden = false;
      }
      notifyUser(err.status ? err.message : "Couldn’t confirm the request. Check your connection and try again.");
      message.classList.add("is-error");
    } finally {
      current.readOnly = next.readOnly = repeat.readOnly = false;
      submit.disabled = false;
      submit.textContent = label;
    }
  });
  checkPassword();
}

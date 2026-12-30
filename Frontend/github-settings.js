function setupGithub(user) {
  const get = id => document.getElementById(id);
  const panel = get("githubSettings");
  const state = get("githubState");
  const info = get("githubInfo");
  const notice = get("githubNotice");
  const actions = get("githubActions");
  const field = get("settingsProfileForm").elements.namedItem("github");
  const url = new URL(location.href);
  const outcome = url.searchParams.get("github");
  const messages = new Map([
    ["cancelled", "GitHub authorization cancelled."],
    ["expired", "Your connection request expired. Start again."],
    ["conflict", "An account is already linked. Disconnect the existing link before switching."],
    ["failed", "Could not verify GitHub. Please try again."]
  ]);
  panel.hidden = false;
  if (outcome) {
    notice.textContent = messages.get(outcome) || "";
    url.searchParams.delete("github");
    history.replaceState(null, "", url.href);
    panel.scrollIntoView({ block: "nearest" });
  }
  function button(label, click, primary = false) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn btn-sm " + (primary ? "btn-primary" : "btn-outline");
    b.textContent = label;
    b.onclick = click;
    actions.append(b);
    return b;
  }
  async function change(action) {
    if (action === "disconnect" && !confirm("Remove the verification badge and disconnect GitHub? Your saved profile URL will stay.")) return;
    if (action === "connect" && dirty && !confirm("Continue to GitHub? Unsaved profile changes will be lost.")) return;
    actions.inert = true;
    notice.textContent = action === "connect" ? "Opening GitHub…" : "Disconnecting…";
    try {
      const result = await accountApi("github", { action, accountId: user.id });
      if (action === "connect") return location.assign(result.url);
      notice.textContent = "Disconnected. You can also revoke authorization in your GitHub settings.";
      await load();
    } catch (err) {
      notice.textContent = err.message;
    } finally {
      actions.inert = false;
    }
  }
  let dirty = false;
  get("settingsProfileForm").addEventListener("input", () => dirty = true);
  async function load() {
    actions.replaceChildren();
    try {
      const { configured, account } = await accountApi("github");
      panel.classList.toggle("is-linked", !!account);
      if (!account) {
        state.textContent = configured ? "Not connected" : "Connection unavailable";
        info.textContent = configured ?
          "Verify your GitHub identity. Your profile gets a badge when the saved GitHub URL matches. Your sign-in stays the same." :
          "GitHub authorization has not been configured for this site yet.";
        if (configured) button("Connect GitHub", () => change("connect"), true);
        return;
      }
      const link = document.createElement("a");
      link.href = "https://github.com/" + account.login;
      link.textContent = "@" + account.login;
      link.className = "link-btn";
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      state.replaceChildren(link, " · Verified " + new Date(account.verifiedAt).toLocaleDateString());
      if (user.profile.githubVerified && outcome !== "conflict") {
        info.textContent = account.hasRepoAccess
          ? "Your public profile link matches this verified account, and repo collaborator access is enabled."
          : "Profile verified. Click Reconnect to grant repository collaborator invite access.";
      } else {
        info.textContent = "Save the verified URL in your profile to display the badge.";
        button("Use verified URL", () => {
          field.value = link.href;
          field.dispatchEvent(new Event("input", { bubbles: true }));
          field.focus();
          notice.textContent = "Choose Save changes to update your profile.";
        }, true);
      }
      if (configured) button(account.hasRepoAccess ? "Verify again" : "Grant repo access", () => change("connect"));
      button("Disconnect", () => change("disconnect"));
    } catch (err) {
      state.textContent = "Could not load GitHub settings";
      notice.textContent = err.message;
      button("Retry", load);
    }
  }
  load();
}

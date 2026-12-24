function openWorkspace(render) {
  document.addEventListener("DOMContentLoaded", () => loadWorkspace((user, data) => {
    const key = "pp_dashboard_state_v1:" + (user?.id || "demo");
    render(user, key, data);
    document.dispatchEvent(new CustomEvent("workspace-ready", { detail: key }));
  }));
}

async function loadWorkspace(render) {
  const onboarding = !!document.getElementById("onboardingForm");
  const editing = onboarding || !!document.getElementById("settingsProfileForm");
  const demo = !onboarding && new URLSearchParams(location.search).get("demo") === "1";
  const logout = document.querySelector(".nav-logout");
  const label = logout.querySelector("span");
  if (demo) {
    const pages = new Set(["dashboard", "settings", "profile", "activity", "collaborators",
      "explore-projects", "my-projects", "my-tasks", "requests",
      "project-details", "create-project", "workspace"]);
    for (const link of document.links) {
      const url = new URL(link.href);
      if (url.origin === location.origin && pages.has(url.pathname.split("/").pop().replace(/\.html$/, ""))) {
        url.searchParams.set("demo", "1");
        link.href = url;
      }
    }
    label.textContent = "Exit demo";
    logout.href = "./index.html";
    render(null);
    return;
  }

  document.body.hidden = true;

  let data;
  try {
    data = await accountApi(editing ? "profile" : "workspace");
  } catch (error) {
    if (error.status === 401) return location.replace("./login.html");
    if (!onboarding && error.status === 403) return location.replace("./onboarding.html");
    document.body.hidden = false;
    const message = document.createElement("p");
    message.textContent = "Couldn’t load your profile. ";
    const retry = document.createElement("a");
    retry.href = location.href;
    retry.textContent = "Try again";
    message.append(retry);
    document.body.replaceChildren(message);
    return;
  }
  const { user } = data;
  if (!user.profile.complete && !onboarding) return location.replace("./onboarding.html");
  if (user.profile.complete && onboarding) return location.replace("./dashboard.html");
  // A different tab may have logged out or switched accounts.
  document.addEventListener("visibilitychange", async () => {
    if (document.hidden) return;
    try {
      const active = await accountApi("session");
      if (active.user?.id !== user.id) location.reload();
    } catch {
      // A temporary connection failure should not discard unsaved edits.
    }
  });
  window.addEventListener("pagehide", () => { document.body.hidden = true; });
  window.addEventListener("pageshow", event => {
    if (event.persisted) location.reload();
  });
  logout.addEventListener("click", async event => {
    event.preventDefault();
    if (logout.hasAttribute("aria-busy")) return;
    logout.setAttribute("aria-busy", "true");
    label.textContent = "Logging out…";
    try {
      await accountApi("logout", {});
      location.replace("./login.html");
    } catch {
      logout.removeAttribute("aria-busy");
      label.textContent = "Logout failed. Retry";
    }
  });
  document.body.hidden = false;
  render(user, data);
}

function showAvatar(element, src) {
  if (!src || !src.startsWith("data:image/jpeg;base64,")) return;
  const image = document.createElement("img");
  image.alt = "";
  image.src = src;
  image.style.cssText = "width:100%;height:100%;object-fit:cover;border-radius:inherit";
  element.replaceChildren(image);
}

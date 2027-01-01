// Apply saved theme and hide hardcoded demo HTML immediately on non-demo loads
const isDemoUrl = new URLSearchParams(location.search).get("demo") === "1";
try {
  if (localStorage.getItem("pp-theme") === "dark") {
    document.documentElement.setAttribute("data-theme", "dark");
  }
} catch { /* Storage may be disabled. */ }
if (isDemoUrl) {
  document.documentElement.classList.add("is-demo", "ws-ready");
} else {
  document.documentElement.classList.add("ws-loading");
}

const WS_CACHE_KEY = "pp_ws_cache_v1";
const WS_CACHE_TTL_MS = 45000;
let wsAsyncHold = false;
let wsHoldTimer = null;
window.ppHoldContent = () => {
  wsAsyncHold = true;
  clearTimeout(wsHoldTimer);
  wsHoldTimer = setTimeout(() => window.ppContentReady(), 6000);
};
window.ppContentReady = () => {
  wsAsyncHold = false;
  clearTimeout(wsHoldTimer);
  document.documentElement.classList.remove("ws-loading");
  document.documentElement.classList.add("ws-ready");
};
window.ppSaveCounts = (projectsCount, requestsCount) => {
  try {
    const cur = JSON.parse(window.sessionStorage.getItem("pp_ws_counts_v1") || "{}");
    if (projectsCount !== undefined) cur.projects = projectsCount;
    if (requestsCount !== undefined) cur.requests = requestsCount;
    window.sessionStorage.setItem("pp_ws_counts_v1", JSON.stringify(cur));
  } catch { /* Ignore. */ }
};

function readWsCache() {
  try {
    const raw = window.sessionStorage.getItem(WS_CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function writeWsCache(data) {
  try {
    if (!data?.user?.id) return;
    window.sessionStorage.setItem(WS_CACHE_KEY, JSON.stringify({ ts: Date.now(), data }));
  } catch { /* Ignore quota/storage errors. */ }
}

function clearWsCache() {
  try { window.sessionStorage.removeItem(WS_CACHE_KEY); } catch { /* Ignore. */ }
}

function setupPrefetch() {
  const seen = new Set();
  const prefetch = url => {
    if (!url || seen.has(url)) return;
    seen.add(url);
    const link = document.createElement("link");
    link.rel = "prefetch";
    link.as = "document";
    link.href = url;
    document.head.append(link);
  };
  document.querySelectorAll(".sidebar a[href], .topbar a[href]").forEach(a => {
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || !url.pathname.endsWith(".html") || url.pathname === location.pathname) return;
    const trigger = () => prefetch(url.href);
    a.addEventListener("pointerenter", trigger, { once: true, passive: true });
    a.addEventListener("focus", trigger, { once: true, passive: true });
  });
}

function openWorkspace(render) {
  document.addEventListener("DOMContentLoaded", () => {
    setupPrefetch();
    loadWorkspace((user, data) => {
      const key = "pp_dashboard_state_v1:" + (user?.id || "demo");
      render(user, key, data);
      document.dispatchEvent(new CustomEvent("workspace-ready", { detail: key }));
    });
  });
}

const memberPattern = /^[a-z0-9_]{3,30}$/i;
const pendingMemberKey = "pp_pending_member";

function memberPath(username) {
  return "./profile.html?member=" + encodeURIComponent(username.toLowerCase());
}

async function loadWorkspace(render) {
  const onboarding = !!document.getElementById("onboardingForm");
  const editing = onboarding || !!document.getElementById("settingsProfileForm");
  const params = new URLSearchParams(location.search);
  const requested = document.getElementById("profileDisplayName") ? params.get("member") : null;
  const member = requested && memberPattern.test(requested) ? requested : "";
  const demo = !onboarding && requested === null && params.get("demo") === "1";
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
    window.ppContentReady();
    render(null);
    return;
  }

  const cached = readWsCache();
  const canUseShell = !!(cached?.data?.user?.profile?.complete && !onboarding);
  const canUseFastData = canUseShell && !editing && !member && (Date.now() - cached.ts < WS_CACHE_TTL_MS);

  if (canUseShell) {
    // Keep sidebar and topbar visible immediately while content hydrates.
    const cu = cached.data.user;
    const cname = (cu.profile?.name || cu.full_name || "Member").trim();
    document.querySelectorAll("[data-user-name]").forEach(el => { el.textContent = cname; });
    document.querySelectorAll("[data-user-owner]").forEach(el => { el.textContent = cname; });
    document.querySelectorAll("[data-user-avatar]").forEach(el => {
      el.textContent = cname.split(/\s+/).slice(0, 2).map(w => w[0].toUpperCase()).join("") || "U";
      showAvatar(el, cu.profile?.avatar);
    });
    try {
      const counts = JSON.parse(window.sessionStorage.getItem("pp_ws_counts_v1") || "{}");
      const pEl = document.getElementById("sidebarProjectsCount");
      const rEl = document.querySelector('a[href="./requests.html"] .nav-count');
      if (pEl && counts.projects !== undefined) pEl.textContent = String(counts.projects);
      if (rEl) rEl.textContent = counts.requests !== undefined ? String(counts.requests) : "";
    } catch { /* Ignore. */ }
  } else {
    document.body.hidden = true;
  }

  let data;
  let usedCache = false;
  if (canUseFastData) {
    data = cached.data;
    usedCache = true;
    // Revalidate session & refresh cache in the background without blocking navigation.
    accountApi("workspace").then(fresh => {
      writeWsCache(fresh);
      if (fresh?.user?.id !== data.user.id) location.reload();
    }).catch(err => {
      if (err.status === 401) { clearWsCache(); location.replace("./login.html"); }
    });
  } else {
    try {
      const query = member ? "?member=" + encodeURIComponent(member) : "";
      data = await accountApi(editing ? "profile" : "workspace" + query);
      if (requested !== null && !member) data.member = null;
      if (!editing && !member && data?.user?.profile?.complete) writeWsCache(data);
    } catch (error) {
      clearWsCache();
      if (member && (error.status === 401 || error.status === 403)) {
        try { window.sessionStorage.setItem(pendingMemberKey, member); } catch { /* Storage may be disabled. */ }
      }
      if (error.status === 401) return location.replace("./login.html");
      if (!onboarding && error.status === 403) return location.replace("./onboarding.html");
      window.ppContentReady();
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
  }
  const { user } = data;
  if (!user.profile.complete && !onboarding) { clearWsCache(); return location.replace("./onboarding.html"); }
  if (user.profile.complete && onboarding) { clearWsCache(); return location.replace("./dashboard.html"); }
  if (editing) clearWsCache();
  // Resume a shared profile after sign-in or setup using only a validated username.
  if (!onboarding) {
    let pending;
    try {
      pending = window.sessionStorage.getItem(pendingMemberKey);
      window.sessionStorage.removeItem(pendingMemberKey);
    } catch { /* Continue to the requested page when storage is disabled. */ }
    if (pending && memberPattern.test(pending) && document.getElementById("greetingTitle")) {
      return location.replace(memberPath(pending));
    }
  }
  // A different tab may have logged out or switched accounts.
  document.addEventListener("visibilitychange", async () => {
    if (document.hidden) return;
    try {
      const active = await accountApi("session");
      if (active.user?.id !== user.id) { clearWsCache(); location.reload(); }
    } catch {
      // A temporary connection failure should not discard unsaved edits.
    }
  });
  window.addEventListener("pageshow", async event => {
    if (!event.persisted) return;
    try {
      const active = await accountApi("session");
      if (active.user?.id !== user.id) { clearWsCache(); location.replace("./login.html"); }
    } catch { location.reload(); }
  });
  logout.addEventListener("click", async event => {
    event.preventDefault();
    if (logout.hasAttribute("aria-busy")) return;
    logout.setAttribute("aria-busy", "true");
    label.textContent = "Logging out…";
    clearWsCache();
    try {
      await accountApi("logout", {});
      location.replace("./login.html");
    } catch {
      logout.removeAttribute("aria-busy");
      label.textContent = "Logout failed. Retry";
    }
  });
  document.body.hidden = false;
  if (!usedCache && !editing && !member && data?.user?.profile?.complete) writeWsCache(data);
  render(user, data);
  if (!wsAsyncHold) window.ppContentReady();
}

function showAvatar(element, src) {
  if (!src || !src.startsWith("data:image/jpeg;base64,")) return;
  const image = document.createElement("img");
  image.alt = "";
  image.src = src;
  image.style.cssText = "width:100%;height:100%;object-fit:cover;border-radius:inherit";
  element.replaceChildren(image);
}

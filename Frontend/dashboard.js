document.addEventListener("DOMContentLoaded", async () => {
  const login = () => location.replace("./login.html");
  try {
    const client = await getSupabaseClient();
    const { data: { user }, error } = await client.auth.getUser();
    if (error || !user) return login();

    client.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || (session && session.user.id !== user.id)) {
        document.body.hidden = true;
        login();
      }
    });
    window.addEventListener("pageshow", event => {
      if (event.persisted) location.reload();
    });

    const { data: profile } = await client.from("profiles")
      .select("full_name").eq("id", user.id).maybeSingle();
    const name = profile?.full_name || user.email || "Member";
    const words = name.trim().split(/\s+/);
    document.querySelector(".workspace-selector-text small").textContent = name;
    document.querySelector(".profile-mini strong").textContent = name;
    document.querySelector(".greeting-title").textContent = "Welcome, " + words[0] + "!";
    document.querySelectorAll("[data-user-initials]").forEach(el => {
      el.textContent = words.slice(0, 2).map(word => word[0]).join("").toUpperCase();
      el.setAttribute("aria-label", name);
    });

    document.querySelector(".nav-logout").addEventListener("click", async event => {
      event.preventDefault();
      try {
        const { error } = await client.auth.signOut({ scope: "local" });
        if (error) throw error;
        login();
      } catch {
        showToast("Could not log out. Please try again.");
      }
    });
    document.body.hidden = false;
  } catch {
    return login();
  }


  // Theme toggle (Light / Dark)
  const themeToggleBtn = document.getElementById("themeToggleBtn");
  const savedTheme = localStorage.getItem("pp-theme");
  if (savedTheme === "dark") {
    document.documentElement.setAttribute("data-theme", "dark");
  }

  if (themeToggleBtn) {
    themeToggleBtn.addEventListener("click", () => {
      const isDark = document.documentElement.getAttribute("data-theme") === "dark";
      if (isDark) {
        document.documentElement.removeAttribute("data-theme");
        localStorage.setItem("pp-theme", "light");
      } else {
        document.documentElement.setAttribute("data-theme", "dark");
        localStorage.setItem("pp-theme", "dark");
      }
    });
  }

  // Mobile sidebar drawer
  const sidebar = document.getElementById("sidebar");
  const sidebarBackdrop = document.getElementById("sidebarBackdrop");
  const menuToggleBtn = document.getElementById("menuToggleBtn");

  function closeSidebar() {
    sidebar?.classList.remove("is-open");
    sidebarBackdrop?.classList.remove("is-open");
  }

  menuToggleBtn?.addEventListener("click", () => {
    sidebar?.classList.toggle("is-open");
    sidebarBackdrop?.classList.toggle("is-open");
  });

  sidebarBackdrop?.addEventListener("click", closeSidebar);

  // Toast helper
  const toastEl = document.getElementById("dashToast");
  let toastTimer;

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2600);
  }

  document.querySelectorAll("[data-toast]").forEach((el) => {
    el.addEventListener("click", (e) => {
      if (el.tagName === "A") e.preventDefault();
      showToast(el.getAttribute("data-toast") || "Demo preview");
    });
  });

  // Project filter tabs
  const projectTabs = document.querySelectorAll("[data-project-tab]");
  const projectCards = document.querySelectorAll(".project-card");
  const emptyProjectsMsg = document.getElementById("emptyProjectsMsg");

  projectTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const filter = tab.getAttribute("data-project-tab") || "all";
      projectTabs.forEach((t) => t.classList.toggle("is-active", t === tab));

      let visible = 0;
      projectCards.forEach((card) => {
        const role = card.getAttribute("data-role") || "";
        const show = filter === "all" || role === filter;
        card.classList.toggle("is-hidden", !show);
        if (show) visible += 1;
      });

      if (emptyProjectsMsg) emptyProjectsMsg.hidden = visible > 0;
    });
  });

  // Requests & invitations tabs
  const reqTabs = document.querySelectorAll("[data-req-tab]");
  const reqCards = document.querySelectorAll(".req-card");

  reqTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const type = tab.getAttribute("data-req-tab") || "incoming";
      reqTabs.forEach((t) => t.classList.toggle("is-active", t === tab));

      reqCards.forEach((card) => {
        const cardType = card.getAttribute("data-req-type") || "";
        card.classList.toggle("is-hidden", type !== "incoming" && cardType !== type);
      });
    });
  });

  // Resolving incoming requests updates pending count
  let pendingCount = 3;
  const sidebarBadge = document.getElementById("sidebarPendingBadge");
  const metricPending = document.getElementById("metricPendingValue");
  const panelPending = document.getElementById("panelPendingCount");

  document.querySelectorAll("[data-resolve-req]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const card = btn.closest(".req-card");
      const msg = btn.getAttribute("data-resolve-req") || "Updated";
      if (card) {
        card.style.opacity = "0.55";
        card.querySelectorAll("button").forEach((b) => (b.disabled = true));
      }
      if (pendingCount > 0) pendingCount -= 1;
      if (sidebarBadge) sidebarBadge.textContent = String(pendingCount);
      if (metricPending) metricPending.textContent = String(pendingCount);
      if (panelPending) panelPending.textContent = String(pendingCount);
      showToast(msg);
    });
  });
});

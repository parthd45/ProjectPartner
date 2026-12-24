openWorkspace((user, STORAGE_KEY) => {
  if (document.getElementById("passwordSettings") && user) setupPasswordSettings(user.id);

  // Load saved profile/counts if present
  function getState() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    } catch {
      return {};
    }
  }

  const state = getState();
  const profile = state.profile || {};
  const name = (profile.name || user?.full_name || "Demo user").trim();
  const initials = name
    ? name.split(/\s+/).slice(0, 2).map((w) => w[0].toUpperCase()).join("")
    : "U";

  document.querySelectorAll("[data-user-name]").forEach((el) => (el.textContent = name || "Set up profile"));
  document.querySelectorAll("[data-user-owner]").forEach((el) => (el.textContent = name || "Your account"));
  document.querySelectorAll("[data-user-avatar]").forEach((el) => (el.textContent = initials));
  document.querySelectorAll("[data-user-status]").forEach((el) => {
    el.textContent = profile.availability ? `● ${profile.availability}` : "● Ready to collaborate";
  });

  const projCountEl = document.getElementById("sidebarProjectsCount");
  const taskCountEl = document.getElementById("sidebarTasksCount");
  if (projCountEl && Array.isArray(state.projects)) projCountEl.textContent = String(state.projects.length);
  if (taskCountEl && Array.isArray(state.tasks)) taskCountEl.textContent = String(state.tasks.length);

  // Theme toggle (persisted across all pages)
  const themeToggleBtn = document.getElementById("themeToggleBtn");
  if (localStorage.getItem("pp-theme") === "dark") {
    document.documentElement.setAttribute("data-theme", "dark");
  }
  themeToggleBtn?.addEventListener("click", () => {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    if (isDark) {
      document.documentElement.removeAttribute("data-theme");
      localStorage.setItem("pp-theme", "light");
    } else {
      document.documentElement.setAttribute("data-theme", "dark");
      localStorage.setItem("pp-theme", "dark");
    }
  });

  // Sidebar toggle (open by default on desktop, drawer on mobile)
  const sidebar = document.getElementById("sidebar");
  const sidebarBackdrop = document.getElementById("sidebarBackdrop");
  const menuToggleBtn = document.getElementById("menuToggleBtn");

  function isMobileView() {
    return window.matchMedia("(max-width: 900px)").matches;
  }

  menuToggleBtn?.addEventListener("click", () => {
    if (isMobileView()) {
      const opening = !sidebar?.classList.contains("is-open");
      sidebar?.classList.toggle("is-open", opening);
      sidebarBackdrop?.classList.toggle("is-open", opening);
      menuToggleBtn.setAttribute("aria-expanded", String(opening));
    } else {
      const collapsed = sidebar?.classList.toggle("is-collapsed");
      menuToggleBtn.setAttribute("aria-expanded", String(!collapsed));
    }
  });
  sidebarBackdrop?.addEventListener("click", () => {
    sidebar?.classList.remove("is-open");
    sidebarBackdrop?.classList.remove("is-open");
  });

  // Toast helper
  const toastEl = document.getElementById("pageToast");
  let toastTimer;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toastEl.hidden = true), 2600);
  }
  window.ppToast = showToast;

  document.querySelectorAll("[data-toast]").forEach((el) => {
    el.addEventListener("click", (e) => {
      if (el.tagName === "A" && el.getAttribute("href") === "#") e.preventDefault();
      showToast(el.dataset.toast || "Demo action");
    });
  });

  // Generic filterable cards (tabs + search input)
  const filterItems = document.querySelectorAll("[data-filter-item]");
  const filterTabs = document.querySelectorAll("[data-filter-tab]");
  const searchInput = document.getElementById("pageSearchInput");
  const topSearch = document.getElementById("dashSearch");
  let activeTab = "all";

  function applyFilters() {
    const q = ((searchInput?.value || "") + " " + (topSearch?.value || "")).trim().toLowerCase();
    filterItems.forEach((item) => {
      const cat = (item.dataset.category || "").toLowerCase();
      const text = item.textContent.toLowerCase();
      const tabOk = activeTab === "all" || cat.includes(activeTab);
      const searchOk = !q || text.includes(q);
      item.classList.toggle("is-hidden", !(tabOk && searchOk));
    });
  }

  filterTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      activeTab = (tab.dataset.filterTab || "all").toLowerCase();
      filterTabs.forEach((t) => t.classList.toggle("is-active", t === tab));
      applyFilters();
    });
  });
  searchInput?.addEventListener("input", applyFilters);
  topSearch?.addEventListener("input", applyFilters);

  // Grid / List toggle
  document.querySelectorAll("[data-view-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = document.getElementById(btn.dataset.target || "catalogGrid");
      const mode = btn.dataset.viewMode;
      document.querySelectorAll("[data-view-mode]").forEach((b) => b.classList.toggle("is-active", b === btn));
      target?.classList.toggle("is-list", mode === "list");
    });
  });

  // Action resolve buttons (requests / invites)
  document.querySelectorAll("[data-resolve-btn]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const card = btn.closest(".row-card");
      const msg = btn.dataset.resolveBtn || "Updated (demo)";
      if (card) {
        card.style.opacity = "0.55";
        card.querySelectorAll("button").forEach((b) => (b.disabled = true));
      }
      showToast(msg);
    });
  });

  // Mark all notifications read
  document.getElementById("markAllReadBtn")?.addEventListener("click", () => {
    document.querySelectorAll(".row-card.is-unread").forEach((c) => c.classList.remove("is-unread"));
    showToast("All notifications marked as read");
  });

  // Settings / Profile save form (demo + localStorage profile sync)
  document.getElementById("settingsProfileForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const next = getState();
    next.profile = {
      name: document.getElementById("setName")?.value.trim() || "",
      skills: document.getElementById("setSkills")?.value.trim() || "",
      bio: document.getElementById("setBio")?.value.trim() || "",
      availability: document.getElementById("setAvailability")?.value || "",
      github: document.getElementById("setGithub")?.value.trim() || "",
      linkedin: document.getElementById("setLinkedin")?.value.trim() || "",
      portfolio: document.getElementById("setPortfolio")?.value.trim() || "",
      repos: document.getElementById("setRepos")?.value.trim() || "",
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    document.querySelectorAll("[data-user-name]").forEach((el) => (el.textContent = next.profile.name || "Set up profile"));
    showToast("Profile settings saved locally (demo)");
  });

  // Prefill settings form if saved
  if (document.getElementById("setName")) {
    document.getElementById("setName").value = name;
    document.getElementById("setSkills").value = profile.skills || "";
    document.getElementById("setBio").value = profile.bio || "";
    document.getElementById("setAvailability").value = profile.availability || "Available to collaborate";
    if (document.getElementById("setGithub")) document.getElementById("setGithub").value = profile.github || "";
    if (document.getElementById("setLinkedin")) document.getElementById("setLinkedin").value = profile.linkedin || "";
    if (document.getElementById("setPortfolio")) document.getElementById("setPortfolio").value = profile.portfolio || "";
    if (document.getElementById("setRepos")) document.getElementById("setRepos").value = profile.repos || "";
  }

  function safeUrl(raw) {
    const val = (raw || "").trim();
    if (!val) return "";
    return /^https?:\/\//i.test(val) ? val : `https://${val}`;
  }

  function parseRepos(raw) {
    return (raw || "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const parts = line.split("|");
        if (parts.length >= 2) {
          return { title: parts[0].trim(), url: safeUrl(parts.slice(1).join("|")) };
        }
        const url = safeUrl(line);
        const title = url.replace(/^https?:\/\/(www\.)?github\.com\//i, "").replace(/\/$/, "") || url;
        return { title, url };
      });
  }

  // Prefill profile view if saved
  const profHeading = document.getElementById("profileDisplayName");
  if (profHeading && name) profHeading.textContent = name;
  const profBioView = document.getElementById("profileBioText");
  if (profBioView && profile.bio) profBioView.textContent = profile.bio;
  const profSkillsView = document.getElementById("profileSkillsWrap");
  if (profSkillsView && profile.skills) {
    profSkillsView.innerHTML = profile.skills
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => `<span class="skill-tag is-match">${s}</span>`)
      .join("");
  }

  const socialWrap = document.getElementById("profileSocialLinks");
  if (socialWrap) {
    const links = [];
    if (profile.github) links.push({ label: "GitHub ↗", url: safeUrl(profile.github) });
    if (profile.linkedin) links.push({ label: "LinkedIn ↗", url: safeUrl(profile.linkedin) });
    if (profile.portfolio) links.push({ label: "Portfolio ↗", url: safeUrl(profile.portfolio) });
    socialWrap.innerHTML = links
      .map((l) => `<a href="${l.url}" target="_blank" rel="noopener noreferrer" class="social-pill">${l.label}</a>`)
      .join("");
  }

  const reposWrap = document.getElementById("profileReposWrap");
  if (reposWrap) {
    const repoList = parseRepos(profile.repos);
    if (repoList.length) {
      reposWrap.innerHTML = repoList
        .map(
          (r) => `<div class="row-card">
            <div class="row-main">
              <div><strong>${r.title.replace(/</g, "&lt;")}</strong><small>${r.url.replace(/</g, "&lt;")}</small></div>
            </div>
            <a href="${r.url}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-xs">Open Repo ↗</a>
          </div>`
        )
        .join("");
    }
  }
});

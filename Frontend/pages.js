openWorkspace((user, STORAGE_KEY, data) => {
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
  const owner = user?.profile || state.profile || {};
  const name = (owner.name || user?.full_name || "Demo user").trim();
  const initialsFor = value => value
    ? value.split(/\s+/).slice(0, 2).map((w) => w[0].toUpperCase()).join("")
    : "U";

  document.querySelectorAll("[data-user-name]").forEach((el) => (el.textContent = name || "Set up profile"));
  document.querySelectorAll("[data-user-owner]").forEach((el) => (el.textContent = name || "Your account"));
  document.querySelectorAll("[data-user-avatar]").forEach(el => {
    el.textContent = initialsFor(name);
    if (user) showAvatar(el, owner.avatar);
  });
  document.querySelectorAll("[data-user-status]").forEach((el) => {
    el.textContent = owner.availability ? `● ${owner.availability}` : "● Ready to collaborate";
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
  if (user && typeof showProjectDetails === "function") showProjectDetails(user);
  if (user && typeof setupProjects === "function") setupProjects(user);
  const filterTabs = document.querySelectorAll("[data-filter-tab]");
  const searchInput = document.getElementById("pageSearchInput");
  const topSearch = document.getElementById("dashSearch");
  let activeTab = "all";

  function applyFilters() {
    const q = ((searchInput?.value || "") + " " + (topSearch?.value || "")).trim().toLowerCase();
    document.querySelectorAll("[data-filter-item]").forEach((item) => {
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

  const form = document.getElementById("settingsProfileForm");
  if (form && user) {
    const grid = form.closest(".profile-grid");
    const password = document.getElementById("passwordSettings");
    document.getElementById("demoPreferences").remove();
    grid.append(password);
    setupProfileForm(form, data);
  } else if (form) {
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
      document.getElementById("setSkills").value = owner.skills || "";
      document.getElementById("setBio").value = owner.bio || "";
      document.getElementById("setAvailability").value = owner.availability || "Available to collaborate";
      if (document.getElementById("setGithub")) document.getElementById("setGithub").value = owner.github || "";
      if (document.getElementById("setLinkedin")) document.getElementById("setLinkedin").value = owner.linkedin || "";
      if (document.getElementById("setPortfolio")) document.getElementById("setPortfolio").value = owner.portfolio || "";
      if (document.getElementById("setRepos")) document.getElementById("setRepos").value = owner.repos || "";
    }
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

  const lookup = document.getElementById("memberLookup");
  if (lookup && user) {
    lookup.hidden = false;
    lookup.addEventListener("submit", event => {
      event.preventDefault();
      const username = lookup.elements.member.value.replace(/^@/, "");
      if (memberPattern.test(username)) location.assign(memberPath(username));
    });
    const hint = document.getElementById("directoryHint");
    if (hint) {
      hint.textContent = "Enter a teammate’s exact username to see their skills and availability.";
      document.getElementById("demoPeople").hidden = true;
      document.getElementById("demoFilters").hidden = true;
      topSearch.closest(".topbar-search").hidden = true;
    }
  }

  const heading = document.getElementById("profileDisplayName");
  if (!heading) return;
  if (user && data.member === null) {
    document.getElementById("missingMember").hidden = false;
    document.querySelector(".profile-hero").hidden = true;
    document.querySelector(".profile-grid").hidden = true;
    document.getElementById("profileCrumb").textContent = "Profile unavailable";
    document.title = "Profile unavailable — ProjectPartner";
    return;
  }
  const profile = data?.member || owner;
  const avatar = document.getElementById("profileAvatar");
  const displayName = profile.name || name;
  heading.textContent = displayName;
  avatar.textContent = initialsFor(displayName);
  document.getElementById("memberHours").textContent = profile.availability || "Ready to collaborate";
  if (user) {
    showAvatar(avatar, profile.avatar);
    const mine = profile.username === user.profile.username;
    document.title = displayName + " — ProjectPartner";
    document.getElementById("editProfile").hidden = !mine;
    if (!mine) document.getElementById("profileCrumb").textContent = "Member profile";
    const share = document.getElementById("shareProfile");
    share.hidden = false;
    share.addEventListener("click", async () => {
      const url = new URL(memberPath(profile.username), location.href).href;
      try {
        await navigator.clipboard.writeText(url);
        showToast("Profile link copied. Members must sign in to view it.");
      } catch {
        const fallback = document.getElementById("profileLink");
        fallback.value = url;
        fallback.hidden = false;
        fallback.select();
        showToast("Copy the selected link to share this profile.");
      }
    });
  }
  if (profile.bio) document.getElementById("profileBioText").textContent = profile.bio;

  function tags(id, labels) {
    const container = document.getElementById(id);
    container.replaceChildren();
    for (const label of labels) {
      const tag = document.createElement("span");
      tag.className = "skill-tag is-match";
      tag.textContent = label;
      container.append(tag);
    }
  }
  if (user) {
    const headline = document.getElementById("profileHeadline");
    headline.textContent = "@" + profile.username + " · " + profile.headline;
    headline.hidden = false;
    document.getElementById("demoHighlights").hidden = true;
    document.getElementById("profileDetails").hidden = false;
    document.getElementById("profileAvailability").textContent = profile.experience + " · " +
      (profile.open ? "Open to collaboration" : "Unavailable for new projects");
    tags("profileInterests", profile.interests);
    tags("profileSkillsWrap", profile.skills.map(skill => skill.name + " · " + skill.level));
  } else if (profile.skills) {
    tags("profileSkillsWrap", profile.skills.split(",").map(s => s.trim()).filter(Boolean));
  }

  function appendLink(container, label, href, className) {
    const link = document.createElement("a");
    link.href = href;
    if (!["https:", "http:"].includes(link.protocol)) return;
    link.className = className;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = label + " ↗";
    container.append(link);
  }
  const social = document.getElementById("profileSocialLinks");
  for (const label of ["GitHub", "LinkedIn", "Portfolio"]) {
    const href = safeUrl(profile[label.toLowerCase()]);
    if (href) appendLink(social, label, href, "social-pill");
  }
  const repos = parseRepos(profile.repos);
  const container = document.getElementById("profileReposWrap");
  if (repos.length) container.replaceChildren();
  for (const repo of repos) {
    const row = document.createElement("div");
    row.className = "row-card";
    const title = document.createElement("strong");
    title.textContent = repo.title;
    row.append(title);
    appendLink(row, "Open repo", repo.url, "btn btn-outline btn-xs");
    container.append(row);
  }
});

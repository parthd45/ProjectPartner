openWorkspace((user, STORAGE_KEY) => {
  const DONUT_CIRCUMFERENCE = 2 * Math.PI * 46;

  // Empty initial state — no hardcoded demo data
  const defaultState = {
    profile: { name: "", skills: "", bio: "", availability: "" },
    projects: [],
    tasks: [],
    requests: [],
    activity: [],
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(defaultState);
      const parsed = JSON.parse(raw);
      return {
        profile: { ...defaultState.profile, ...(parsed.profile || {}) },
        projects: Array.isArray(parsed.projects) ? parsed.projects : [],
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
        requests: Array.isArray(parsed.requests) ? parsed.requests : [],
        activity: Array.isArray(parsed.activity) ? parsed.activity : [],
      };
    } catch {
      return structuredClone(defaultState);
    }
  }

  const state = loadState();
  const localProjects = state.projects;
  if (user) {
    state.profile = user.profile;
    state.projects = [];
    state.requests = [];
  }
  if (!state.profile.name) state.profile.name = user?.full_name || "Demo user";
  let activeProjectTab = "all";
  let activeReqTab = "incoming";
  let searchQuery = "";

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(user ? { ...state, projects: localProjects, requests: [], profile: undefined } : state));
  }

  function addActivity(text) {
    state.activity.unshift({
      id: Date.now() + Math.random(),
      text,
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    });
    if (state.activity.length > 8) state.activity.length = 8;
  }

  // Toast helper
  const toastEl = document.getElementById("dashToast");
  let toastTimer;
  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2600);
  }

  // Today's date
  const dateLabel = document.getElementById("todayDateLabel");
  if (dateLabel) {
    dateLabel.textContent = new Date().toLocaleDateString(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  }

  // Theme toggle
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

  // Sidebar toggle: open by default on desktop, drawer on mobile
  const sidebar = document.getElementById("sidebar");
  const sidebarBackdrop = document.getElementById("sidebarBackdrop");
  const menuToggleBtn = document.getElementById("menuToggleBtn");

  function isMobileView() {
    return window.matchMedia("(max-width: 900px)").matches;
  }

  function closeSidebar() {
    sidebar?.classList.remove("is-open");
    sidebarBackdrop?.classList.remove("is-open");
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
  sidebarBackdrop?.addEventListener("click", closeSidebar);

  // Sidebar active highlight
  document.querySelectorAll("[data-nav-section]").forEach((link) => {
    link.addEventListener("click", () => {
      document.querySelectorAll("[data-nav-section]").forEach((el) => el.classList.remove("is-active"));
      link.classList.add("is-active");
      closeSidebar();
    });
  });

  // Modal helpers
  function openModal(id) {
    if (user && id === "projectModal") return location.assign("./create-project.html");
    if (user && id === "profileModal") return location.assign("./settings.html");
    const modal = document.getElementById(id);
    if (!modal) return;
    if (id === "profileModal") {
      document.getElementById("profName").value = state.profile.name;
      document.getElementById("profSkills").value = state.profile.skills;
      document.getElementById("profBio").value = state.profile.bio;
      document.getElementById("profAvailability").value = state.profile.availability;
    }
    if (id === "taskModal") {
      const list = document.getElementById("projectSuggestions");
      if (list) {
        list.innerHTML = state.projects
          .map((p) => `<option value="${escapeHtml(p.title)}"></option>`)
          .join("");
      }
    }
    modal.hidden = false;
  }

  function closeModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.hidden = true;
  }

  document.querySelectorAll("[data-open-modal]").forEach((btn) => {
    btn.addEventListener("click", () => openModal(btn.dataset.openModal));
  });
  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
  });
  document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) backdrop.hidden = true;
    });
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      document.querySelectorAll(".modal-backdrop").forEach((m) => (m.hidden = true));
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      document.getElementById("dashSearch")?.focus();
    }
  });

  // Trigger buttons
  ["openProjectModalTop", "openProjectModalHero", "openProjectModalPanel"].forEach((id) => {
    document.getElementById(id)?.addEventListener("click", () => openModal("projectModal"));
  });
  ["openTaskModalHero", "openTaskModalPanel"].forEach((id) => {
    document.getElementById(id)?.addEventListener("click", () => openModal("taskModal"));
  });
  ["openProfileModalNav", "sidebarProfileBtn", "topbarAvatarBtn", "workspaceSelectorBtn"].forEach((id) => {
    document.getElementById(id)?.addEventListener("click", () => {
      closeSidebar();
      openModal("profileModal");
    });
  });

  function escapeHtml(str) {
    return String(str || "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function formatShortDate(iso) {
    if (!iso) return "";
    const d = new Date(iso + "T00:00:00");
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }

  // Render functions
  function renderProfile() {
    const name = state.profile.name.trim();
    const first = name ? name.split(/\s+/)[0] : "";
    const initials = name
      ? name.split(/\s+/).slice(0, 2).map((w) => w[0].toUpperCase()).join("")
      : "U";

    document.getElementById("greetingTitle").textContent = first ? `Welcome back, ${first}!` : "Welcome back!";
    document.getElementById("sidebarUserName").textContent = name || "Set up profile";
    document.getElementById("sidebarWorkspaceOwner").textContent = name || "Your account";
    document.getElementById("sidebarAvatar").textContent = initials;
    document.getElementById("topbarAvatar").textContent = initials;
    document.getElementById("sidebarUserStatus").textContent = state.profile.availability
      ? `● ${state.profile.availability}`
      : "● Ready to collaborate";

    if (user) {
      const skillsButton = document.querySelector('[data-open-modal="profileModal"]');
      skillsButton.textContent = "Edit skills";
      skillsButton.previousElementSibling.textContent = "Your skills and interests are saved. Project recommendations are coming soon.";
    }
    const checks = {
      name: Boolean(state.profile.name.trim()),
      skills: Boolean(state.profile.skills.length),
      bio: Boolean(state.profile.bio.trim()),
      availability: Boolean(state.profile.availability.trim()),
    };
    const doneCount = Object.values(checks).filter(Boolean).length;
    const pct = user ? 70 + ["avatar", "linkedin", "portfolio"].filter(key => state.profile[key]).length * 10
      : Math.round((doneCount / 4) * 100);
    if (user) {
      for (const id of ["sidebarAvatar", "topbarAvatar"]) showAvatar(document.getElementById(id), state.profile.avatar);
      const list = document.getElementById("profileChecklist");
      list.replaceChildren();
      for (const key of ["avatar", "linkedin", "portfolio"]) {
        const row = document.createElement("li");
        row.dataset.check = key;
        checks[key] = !!state.profile[key];
        const dot = document.createElement("span");
        dot.className = "check-dot";
        row.append(dot, {avatar: "Profile photo", linkedin: "LinkedIn", portfolio: "Portfolio"}[key]);
        list.append(row);
      }
    }
    document.getElementById("profilePctLabel").textContent = `${pct}%`;
    document.getElementById("profileProgressBar").style.width = `${pct}%`;

    document.querySelectorAll("#profileChecklist li").forEach((li) => {
      const key = li.dataset.check;
      li.classList.toggle("done", Boolean(checks[key]));
    });
  }

  function renderMetrics() {
    const activeProjects = state.projects.filter((p) => !p.completed);
    const ownedCount = activeProjects.filter((p) => p.roleType === "owned").length;
    const joinedCount = activeProjects.filter((p) => p.roleType === "joined").length;

    const totalTasks = state.tasks.length;
    const doneTasks = state.tasks.filter((t) => t.status === "done").length;
    const pct = totalTasks ? Math.round((doneTasks / totalTasks) * 100) : 0;

    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const inSevenDays = new Date(now);
    inSevenDays.setDate(inSevenDays.getDate() + 7);
    const upcomingCount = state.tasks.filter((t) => {
      if (t.status === "done" || !t.dueDate) return false;
      const d = new Date(t.dueDate + "T00:00:00");
      return d >= now && d <= inSevenDays;
    }).length;

    document.getElementById("metricActiveProjects").textContent = String(activeProjects.length);
    document.getElementById("metricProjectsSub").textContent = `${ownedCount} owned · ${joinedCount} joined`;
    document.getElementById("metricTasksCompleted").textContent = `${doneTasks}/${totalTasks}`;
    document.getElementById("metricTasksSub").textContent = `${pct}% complete`;
    document.getElementById("metricPendingRequests").textContent = String(state.requests.length);
    document.getElementById("metricUpcomingDeadlines").textContent = String(upcomingCount);

    document.getElementById("sidebarProjectsCount").textContent = String(state.projects.length);
    document.getElementById("sidebarTasksCount").textContent = String(totalTasks);
    document.getElementById("sidebarPendingBadge").textContent = String(state.requests.length);
  }

  function renderProjects() {
    const grid = document.getElementById("projectsGrid");
    const empty = document.getElementById("projectsEmptyState");
    const q = searchQuery.toLowerCase();

    const filtered = state.projects.filter((p) => {
      const matchTab =
        activeProjectTab === "all" ||
        (activeProjectTab === "completed" ? p.completed : !p.completed && p.roleType === activeProjectTab);
      const matchQuery = !q || `${p.title} ${p.category} ${p.milestone}`.toLowerCase().includes(q);
      return matchTab && matchQuery;
    });

    empty.hidden = filtered.length > 0;
    grid.innerHTML = filtered
      .map(
        (p) => `
      <article class="project-card">
        <div class="project-card-head">
          <div>
            <h3>${escapeHtml(p.title)}</h3>
            <p>${escapeHtml(p.category)} · ${p.roleType === "owned" ? "Owner" : "Member"}</p>
          </div>
          <span class="status-pill ${p.completed ? "success" : "tint"}">${p.completed ? "Completed" : "Active"}</span>
        </div>
        <div class="project-card-footer">
          <span>${p.milestone ? escapeHtml(p.milestone) : "No milestone yet"}${p.dueDate ? ` · ${formatShortDate(p.dueDate)}` : ""}</span>
          <div class="card-actions">
            <button type="button" class="mini-action-btn" data-toggle-project="${p.id}">${p.completed ? "Reopen" : "Complete"}</button>
            <button type="button" class="mini-action-btn is-danger" data-delete-project="${p.id}">Delete</button>
          </div>
        </div>
      </article>`
      )
      .join("");

    if (user) {
      grid.querySelectorAll(".card-actions").forEach((row, index) => {
        const link = document.createElement("a");
        link.href = "./project-details.html?id=" + encodeURIComponent(filtered[index].id);
        link.textContent = "View details";
        link.className = "link-btn";
        row.replaceChildren(link);
      });
      return;
    }
    grid.querySelectorAll("[data-toggle-project]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const proj = state.projects.find((p) => String(p.id) === btn.dataset.toggleProject);
        if (!proj) return;
        proj.completed = !proj.completed;
        addActivity(`${proj.completed ? "Completed" : "Reopened"} project "${proj.title}"`);
        saveState();
        renderAll();
        showToast(proj.completed ? "Project marked completed" : "Project reopened");
      });
    });

    grid.querySelectorAll("[data-delete-project]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = state.projects.findIndex((p) => String(p.id) === btn.dataset.deleteProject);
        if (idx === -1) return;
        const [removed] = state.projects.splice(idx, 1);
        addActivity(`Deleted project "${removed.title}"`);
        saveState();
        renderAll();
        showToast("Project removed");
      });
    });
  }

  function renderTasksAndDonut() {
    const list = document.getElementById("taskList");
    const empty = document.getElementById("tasksEmptyState");
    const q = searchQuery.toLowerCase();

    const total = state.tasks.length;
    const done = state.tasks.filter((t) => t.status === "done").length;
    const progress = state.tasks.filter((t) => t.status === "in_progress").length;
    const todo = state.tasks.filter((t) => t.status === "todo").length;

    document.getElementById("donutTotalNum").textContent = String(total);
    document.getElementById("legendDone").textContent = `${done} Done`;
    document.getElementById("legendProgress").textContent = `${progress} In Progress`;
    document.getElementById("legendTodo").textContent = `${todo} To Do`;

    const doneLen = total ? (done / total) * DONUT_CIRCUMFERENCE : 0;
    const progLen = total ? (progress / total) * DONUT_CIRCUMFERENCE : 0;
    const doneCircle = document.getElementById("donutDone");
    const progCircle = document.getElementById("donutProgress");
    doneCircle.style.opacity = done > 0 ? "1" : "0";
    progCircle.style.opacity = progress > 0 ? "1" : "0";
    doneCircle.style.strokeDasharray = `${doneLen} ${DONUT_CIRCUMFERENCE}`;
    progCircle.style.strokeDasharray = `${progLen} ${DONUT_CIRCUMFERENCE}`;
    progCircle.style.strokeDashoffset = `${-doneLen}`;

    const filtered = state.tasks.filter(
      (t) => !q || `${t.title} ${t.project} ${t.priority}`.toLowerCase().includes(q)
    );

    empty.hidden = filtered.length > 0;
    const statusLabel = { todo: "To Do", in_progress: "In Progress", done: "Done" };
    const statusClass = { todo: "neutral", in_progress: "tint", done: "success" };

    list.innerHTML = filtered
      .map(
        (t) => `
      <div class="task-item">
        <div class="task-item-info">
          <strong class="${t.status === "done" ? "is-done" : ""}">${escapeHtml(t.title)}</strong>
          <small>${escapeHtml(t.project || "General")}${t.dueDate ? ` · Due ${formatShortDate(t.dueDate)}` : ""}</small>
        </div>
        <div class="task-badges">
          <span class="priority ${t.priority.toLowerCase()}">${escapeHtml(t.priority)}</span>
          <button type="button" class="mini-action-btn" data-cycle-task="${t.id}">
            <span class="status-pill ${statusClass[t.status]}">${statusLabel[t.status]}</span>
          </button>
          <button type="button" class="mini-action-btn is-danger" data-delete-task="${t.id}" aria-label="Delete task">✕</button>
        </div>
      </div>`
      )
      .join("");

    list.querySelectorAll("[data-cycle-task]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const task = state.tasks.find((t) => String(t.id) === btn.dataset.cycleTask);
        if (!task) return;
        const order = ["todo", "in_progress", "done"];
        task.status = order[(order.indexOf(task.status) + 1) % order.length];
        addActivity(`Marked "${task.title}" as ${statusLabel[task.status]}`);
        saveState();
        renderAll();
      });
    });

    list.querySelectorAll("[data-delete-task]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = state.tasks.findIndex((t) => String(t.id) === btn.dataset.deleteTask);
        if (idx === -1) return;
        const [removed] = state.tasks.splice(idx, 1);
        addActivity(`Deleted task "${removed.title}"`);
        saveState();
        renderAll();
        showToast("Task removed");
      });
    });
  }

  function renderDeadlines() {
    const list = document.getElementById("deadlineList");
    const empty = document.getElementById("deadlinesEmptyState");

    const upcoming = state.tasks
      .filter((t) => t.status !== "done" && t.dueDate)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 4);

    empty.hidden = upcoming.length > 0;
    list.innerHTML = upcoming
      .map((t) => {
        const d = new Date(t.dueDate + "T00:00:00");
        const day = Number.isNaN(d.getTime()) ? "--" : d.getDate();
        const weekday = Number.isNaN(d.getTime())
          ? ""
          : d.toLocaleDateString(undefined, { weekday: "short" }).toUpperCase();
        return `
          <div class="deadline-item">
            <div class="date-box"><strong>${day}</strong><span>${weekday}</span></div>
            <div>
              <strong>${escapeHtml(t.title)}</strong>
              <small>${escapeHtml(t.project || "General")}</small>
            </div>
          </div>`;
      })
      .join("");
  }

  function renderActivity() {
    const list = document.getElementById("activityList");
    const empty = document.getElementById("activityEmptyState");
    const clearBtn = document.getElementById("clearActivityBtn");

    const hasItems = state.activity.length > 0;
    empty.hidden = hasItems;
    clearBtn.hidden = !hasItems;

    list.innerHTML = state.activity
      .map(
        (item) => `
      <li>
        <span class="activity-dot"></span>
        <div>
          <span>${escapeHtml(item.text)}</span>
          <small>${escapeHtml(item.time)}</small>
        </div>
      </li>`
      )
      .join("");
  }

  function renderAll() {
    renderProfile();
    renderMetrics();
    renderProjects();
    renderTasksAndDonut();
    renderDeadlines();
    renderActivity();
  }

  // Forms
  document.getElementById("projectForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const title = document.getElementById("projTitle").value.trim();
    if (!title) return;

    state.projects.unshift({
      id: Date.now(),
      title,
      category: document.getElementById("projCategory").value,
      roleType: document.getElementById("projRoleType").value,
      milestone: document.getElementById("projMilestone").value.trim(),
      dueDate: document.getElementById("projDueDate").value,
      completed: false,
    });
    addActivity(`Created project "${title}"`);
    saveState();
    e.target.reset();
    closeModal("projectModal");
    renderAll();
    showToast(`Project "${title}" created`);
  });

  document.getElementById("taskForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const title = document.getElementById("taskTitle").value.trim();
    if (!title) return;

    state.tasks.unshift({
      id: Date.now(),
      title,
      project: document.getElementById("taskProject").value.trim() || "General",
      priority: document.getElementById("taskPriority").value,
      status: document.getElementById("taskStatus").value,
      dueDate: document.getElementById("taskDueDate").value,
    });
    addActivity(`Added task "${title}"`);
    saveState();
    e.target.reset();
    closeModal("taskModal");
    renderAll();
    showToast(`Task "${title}" added`);
  });

  document.getElementById("profileForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    if (user) return location.assign("./settings.html");
    state.profile = {
      name: document.getElementById("profName").value.trim(),
      skills: document.getElementById("profSkills").value.trim(),
      bio: document.getElementById("profBio").value.trim(),
      availability: document.getElementById("profAvailability").value,
    };
    addActivity("Updated profile details");
    saveState();
    closeModal("profileModal");
    renderAll();
    showToast("Profile updated");
  });

  // Tabs & search
  document.querySelectorAll("[data-project-tab]").forEach((tab) => {
    tab.addEventListener("click", () => {
      activeProjectTab = tab.dataset.projectTab || "all";
      document.querySelectorAll("[data-project-tab]").forEach((t) => t.classList.toggle("is-active", t === tab));
      renderProjects();
    });
  });

  document.querySelectorAll("[data-req-tab]").forEach((tab) => {
    tab.addEventListener("click", () => {
      activeReqTab = tab.dataset.reqTab || "incoming";
      document.querySelectorAll("[data-req-tab]").forEach((t) => t.classList.toggle("is-active", t === tab));
      const label = document.getElementById("requestsEmptyLabel");
      if (label) label.textContent = `No ${activeReqTab} requests.`;
    });
  });

  document.getElementById("dashSearch")?.addEventListener("input", (e) => {
    searchQuery = e.target.value.trim();
    renderProjects();
    renderTasksAndDonut();
  });

  document.getElementById("clearActivityBtn")?.addEventListener("click", () => {
    state.activity = [];
    saveState();
    renderActivity();
    showToast("Activity cleared");
  });

  if (user) {
    window.ppHoldContent?.();
    document.querySelectorAll("[data-req-tab]").forEach(el => el.remove());
    const review = document.createElement("a");
    review.href = "./requests.html";
    review.className = "link-btn";
    review.textContent = "View join requests";
    document.getElementById("requestsEmptyState").replaceChildren(review);
    accountApi("projects").then(({ projects, incoming }) => {
      state.projects = projects.filter(p => p.owned || p.status === "accepted")
        .map(p => ({ ...p, roleType: p.owned ? "owned" : "joined", milestone: p.roles }));
      state.requests = incoming.concat(projects.filter(p => p.status === "invited" && !p.completed));
      review.textContent = "Requests and invitations (" + state.requests.length + " pending)";
      window.ppSaveCounts?.(state.projects.length, state.requests.length);
      renderAll();
    }).catch(err => {
      renderAll();
      showToast(err.message);
    }).finally(() => {
      window.ppContentReady?.();
    });
  } else {
    renderAll();
  }
});

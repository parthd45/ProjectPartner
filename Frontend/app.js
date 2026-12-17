document.addEventListener("DOMContentLoaded", () => {
  const mobileMenuBtn = document.getElementById("mobileMenuBtn");
  const navLinks = document.getElementById("navLinks");

  if (mobileMenuBtn && navLinks) {
    mobileMenuBtn.addEventListener("click", () => {
      const isOpen = navLinks.classList.toggle("is-open");
      mobileMenuBtn.setAttribute("aria-expanded", String(isOpen));
    });

    navLinks.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        navLinks.classList.remove("is-open");
        mobileMenuBtn.setAttribute("aria-expanded", "false");
      });
    });
  }

  const heroTabs = document.querySelectorAll("[data-hero-tab]");
  const heroProgressPct = document.getElementById("heroProgressPct");
  const heroProgressFill = document.getElementById("heroProgressFill");
  const heroProgressSub = document.getElementById("heroProgressSub");
  const heroTaskList = document.getElementById("heroTaskList");

  const heroTabContent = {
    overview: {
      pct: "67%",
      width: "67.15%",
      sub: "8 of 12 tasks complete",
      rows: [
        { icon: "./assets/fe4e6fae390f0ffe.svg", title: "Define scoring rubric", chip: "Done", cls: "chip-success" },
        { icon: "./assets/6252c9c297683784.svg", title: "Design results screen", chip: "In progress", cls: "chip-tint" },
        { icon: "./assets/6252c9c297683784.svg", title: "Test the parsing pipeline", chip: "To do", cls: "chip-neutral" },
      ],
    },
    tasks: {
      pct: "67%",
      width: "67.15%",
      sub: "3 active tasks this sprint",
      rows: [
        { icon: "./assets/6252c9c297683784.svg", title: "Finalize PDF upload validation", chip: "In progress", cls: "chip-tint" },
        { icon: "./assets/6252c9c297683784.svg", title: "Add skill gap highlights", chip: "To do", cls: "chip-neutral" },
        { icon: "./assets/fe4e6fae390f0ffe.svg", title: "Write parser unit tests", chip: "Done", cls: "chip-success" },
      ],
    },
    team: {
      pct: "100%",
      width: "100%",
      sub: "3 active members · 2 open roles",
      rows: [
        { icon: "./assets/e71e7c4e353856b7.svg", title: "Maya Chen · Product Designer", chip: "96% match", cls: "chip-success" },
        { icon: "./assets/e71e7c4e353856b7.svg", title: "Jordan Ellis · Python Dev", chip: "92% match", cls: "chip-success" },
        { icon: "./assets/f07dbd81747cc2af.svg", title: "Frontend Collaborator", chip: "Open", cls: "chip-tint" },
      ],
    },
    resources: {
      pct: "100%",
      width: "100%",
      sub: "4 shared files & links",
      rows: [
        { icon: "./assets/ea3034fc3f46f160.svg", title: "Beta onboarding notes", chip: "Updated", cls: "chip-tint" },
        { icon: "./assets/ea3034fc3f46f160.svg", title: "Parser evaluation guide", chip: "Doc", cls: "chip-neutral" },
        { icon: "./assets/ea3034fc3f46f160.svg", title: "Sample résumé pack", chip: "ZIP", cls: "chip-neutral" },
      ],
    },
  };

  heroTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const key = tab.getAttribute("data-hero-tab");
      const data = heroTabContent[key];
      if (!data) return;

      heroTabs.forEach((t) => t.classList.remove("is-active"));
      tab.classList.add("is-active");

      if (heroProgressPct) heroProgressPct.textContent = data.pct;
      if (heroProgressFill) heroProgressFill.style.width = data.width;
      if (heroProgressSub) heroProgressSub.textContent = data.sub;
      if (heroTaskList) {
        heroTaskList.innerHTML = data.rows
          .map(
            (r) => `
          <div class="mini-task-row">
            <div class="mini-task-name">
              <img src="${r.icon}" alt="" width="12" height="12" />
              <span>${r.title}</span>
            </div>
            <span class="chip ${r.cls}">${r.chip}</span>
          </div>`
          )
          .join("");
      }
    });
  });

  const dashNavItems = document.querySelectorAll("[data-dash-nav]");
  dashNavItems.forEach((item) => {
    item.addEventListener("click", () => {
      dashNavItems.forEach((i) => i.classList.remove("is-active"));
      item.classList.add("is-active");
    });
  });

  const searchForm = document.getElementById("projectSearchForm");
  const searchInput = document.getElementById("projectSearchInput");
  const filterChips = document.querySelectorAll(".filter-chip");
  const projectCards = document.querySelectorAll(".project-card");
  const filterStatusNote = document.getElementById("filterStatusNote");
  const resetFilterBtn = document.getElementById("resetFilterBtn");

  let activeCategory = "";

  function applyProjectFilter(queryText = "") {
    const q = queryText.trim().toLowerCase();
    let visibleCount = 0;

    projectCards.forEach((card) => {
      const category = (card.getAttribute("data-category") || "").toLowerCase();
      const skills = (card.getAttribute("data-skills") || "").toLowerCase();
      const text = card.textContent.toLowerCase();

      const matchesCategory =
        !activeCategory ||
        category === activeCategory.toLowerCase() ||
        skills.includes(activeCategory.toLowerCase());
      const matchesQuery = !q || text.includes(q);

      const show = matchesCategory && matchesQuery;
      card.classList.toggle("is-hidden", !show);
      if (show) visibleCount += 1;
    });

    if (filterStatusNote) {
      if (activeCategory || q) {
        const parts = [];
        if (activeCategory) parts.push(`category "${activeCategory}"`);
        if (q) parts.push(`search "${queryText.trim()}"`);
        filterStatusNote.textContent = `Showing ${visibleCount} sample project${visibleCount === 1 ? "" : "s"} for ${parts.join(" and ")}.`;
        filterStatusNote.hidden = false;
      } else {
        filterStatusNote.hidden = true;
      }
    }
  }

  filterChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      const val = chip.getAttribute("data-filter") || "";
      if (activeCategory === val) {
        activeCategory = "";
        chip.classList.remove("is-active");
      } else {
        activeCategory = val;
        filterChips.forEach((c) => c.classList.remove("is-active"));
        chip.classList.add("is-active");
      }
      applyProjectFilter(searchInput ? searchInput.value : "");
    });
  });

  if (searchForm) {
    searchForm.addEventListener("submit", (e) => {
      e.preventDefault();
      applyProjectFilter(searchInput ? searchInput.value : "");
      const featuredSection = document.getElementById("featured");
      if (featuredSection) {
        featuredSection.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  }

  if (resetFilterBtn) {
    resetFilterBtn.addEventListener("click", (e) => {
      if (activeCategory || (searchInput && searchInput.value)) {
        e.preventDefault();
        activeCategory = "";
        if (searchInput) searchInput.value = "";
        filterChips.forEach((c) => c.classList.remove("is-active"));
        applyProjectFilter("");
      }
    });
  }

  const demoToast = document.getElementById("demoToast");
  let toastTimer;

  function showToast(message) {
    if (!demoToast) return;
    demoToast.textContent = message;
    demoToast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      demoToast.hidden = true;
    }, 2800);
  }

  document.querySelectorAll("[data-demo-action]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      const action = el.getAttribute("data-demo-action");
      showToast(`${action} — demo preview (authentication & backend not connected yet).`);
    });
  });
});

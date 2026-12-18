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
        { title: "Define scoring rubric", chip: "Done", cls: "chip-success" },
        { title: "Design results screen", chip: "In progress", cls: "chip-tint" },
        { title: "Test the parsing pipeline", chip: "To do", cls: "chip-neutral" },
      ],
    },
    tasks: {
      pct: "67%",
      width: "67.15%",
      sub: "3 active tasks this sprint",
      rows: [
        { title: "Finalize PDF upload validation", chip: "In progress", cls: "chip-tint" },
        { title: "Add skill gap highlights", chip: "To do", cls: "chip-neutral" },
        { title: "Write parser unit tests", chip: "Done", cls: "chip-success" },
      ],
    },
    team: {
      pct: "100%",
      width: "100%",
      sub: "3 active members · 2 open roles",
      rows: [
        { title: "Maya Chen · Product Designer", chip: "96% match", cls: "chip-success" },
        { title: "Jordan Ellis · Python Dev", chip: "92% match", cls: "chip-success" },
        { title: "Frontend Collaborator", chip: "Open", cls: "chip-tint" },
      ],
    },
    resources: {
      pct: "100%",
      width: "100%",
      sub: "4 shared files & links",
      rows: [
        { title: "Beta onboarding notes", chip: "Updated", cls: "chip-tint" },
        { title: "Parser evaluation guide", chip: "Doc", cls: "chip-neutral" },
        { title: "Sample résumé pack", chip: "ZIP", cls: "chip-neutral" },
      ],
    },
  };

  heroTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const key = tab.getAttribute("data-hero-tab");
      const data = heroTabContent[key];
      if (!data) return;

      heroTabs.forEach((t) => t.setAttribute("aria-pressed", String(t === tab)));

      if (heroProgressPct) heroProgressPct.textContent = data.pct;
      if (heroProgressFill) heroProgressFill.style.width = data.width;
      if (heroProgressSub) heroProgressSub.textContent = data.sub;
      if (heroTaskList) {
        heroTaskList.innerHTML = data.rows
          .map(
            (r) => `
          <div class="mini-task-row">
            <div class="mini-task-name">
              <i aria-hidden="true"></i>
              <span>${r.title}</span>
            </div>
            <span class="chip ${r.cls}">${r.chip}</span>
          </div>`
          )
          .join("");
      }
    });
  });

  heroTabs[0].click();

  const search = document.getElementById("projectSearchInput");
  const filters = document.querySelectorAll(".filter-chip");
  const reset = document.getElementById("resetFilterBtn");
  const cards = document.querySelectorAll(".project-card");
  const status = document.getElementById("filterStatusNote");
  let category = "";

  function filterProjects() {
    const term = search.value.trim().toLowerCase();
    let count = 0;
    for (const card of cards) {
      const { skills, category: type } = card.dataset;
      const matches = !category || type === category || skills.includes(category);
      card.hidden = !matches || !(card.textContent + " " + skills).toLowerCase().includes(term);
      if (!card.hidden) count++;
    }
    filters.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.filter === category)));
    reset.setAttribute("aria-pressed", String(!category && !term));
    status.hidden = !category && !term;
    status.textContent = count
      ? count + " sample project" + (count === 1 ? "" : "s") + " found"
      : "No matching projects. Choose All projects to clear your search.";
  }

  document.getElementById("projectSearchForm").addEventListener("submit", event => {
    event.preventDefault();
    filterProjects();
    document.getElementById("explore").scrollIntoView();
  });
  search.addEventListener("input", filterProjects);
  filters.forEach(button => button.addEventListener("click", () => {
    category = category === button.dataset.filter ? "" : button.dataset.filter;
    filterProjects();
  }));
  reset.addEventListener("click", () => {
    search.value = "";
    category = "";
    filterProjects();
  });
});

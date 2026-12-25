function setupProjects(user) {
  const byId = id => document.getElementById(id);
  const make = (tag, text, cls) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    el.textContent = text;
    return el;
  };
  const send = body => accountApi("projects", { ...body, accountId: user.id });
  const badge = document.querySelector('a[href="./requests.html"] .nav-count');
  if (badge) badge.textContent = "";
  const form = byId("createProjectPageForm");
  if (form) {
    byId("sidebarProjectsCount").remove();
    const error = make("p", "", "field-error");
    error.setAttribute("role", "alert");
    form.querySelector(".modal-actions").before(error);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const button = form.querySelector("button[type=submit]");
      if (button.disabled) return;
      button.disabled = true;
      error.textContent = "";
      try {
        await send({ action: "create", title: byId("cpTitle").value, category: byId("cpCategory").value,
          dueDate: byId("cpDueDate").value, description: byId("cpDesc").value,
          skills: byId("cpSkills").value, roles: byId("cpMilestone").value });
        location.assign("./my-projects.html");
      } catch (err) {
        error.textContent = err.message;
        button.disabled = false;
      }
    });
    return;
  }

  const main = document.querySelector("main");
  const requests = !!byId("reqCardsList");
  const explore = !!byId("exploreGrid");
  main.querySelector(".demo-banner")?.remove();
  let grid = main.querySelector(".catalog-grid");
  if (requests) {
    const header = main.querySelector(".page-header-row");
    header.querySelector("h1").textContent = "Join requests";
    header.querySelector(".page-sub").textContent = "Review applicants and track requests you sent.";
    grid = make("div", "", "catalog-grid");
    main.replaceChildren(header, grid);
  } else if (!explore) {
    main.querySelector(".page-sub").textContent = "Projects you own or have joined.";
    main.querySelector("[data-filter-tab=completed]").remove();
    main.querySelector(".page-header-row a").href = "./create-project.html";
  }
  const message = make("p", "Loading projects?", "page-sub");
  message.setAttribute("role", "status");
  grid.replaceChildren();
  grid.before(message);
  function person(username) {
    const link = make("a", "@" + username, "link-btn");
    link.href = memberPath(username);
    return link;
  }
  function action(row, label, body, primary = true) {
    const button = make("button", label, "btn btn-xs " + (primary ? "btn-primary" : "btn-outline"));
    row.append(button);
    button.onclick = async () => {
      const buttons = row.querySelectorAll("button");
      buttons.forEach(b => b.disabled = true);
      try {
        await send(body);
        await load();
      } catch (err) {
        window.ppToast(err.message);
        buttons.forEach(b => b.disabled = false);
      }
    };
  }
  function card(title, category, badge) {
    const item = make("article", "", "catalog-card");
    item.style.overflowWrap = "anywhere";
    item.dataset.filterItem = "";
    item.dataset.category = category;
    const top = make("div", "", "catalog-card-top");
    top.append(make("span", badge, "status-pill tint"));
    item.append(top, make("h3", title));
    grid.append(item);
    return item;
  }
  function showProject(p) {
    const mine = p.owned || p.status === "accepted";
    if (requests ? !p.status : !explore && !mine) return;
    const role = p.owned ? "Owned" : "Joined";
    const item = card(p.title, explore ? p.category : role, requests ? "Sent ? " + p.status : p.category);
    if (p.description) item.append(make("p", p.description, "desc"));
    if (p.skills) {
      const tags = make("div", "", "tag-row");
      for (const skill of p.skills.split(",").map(s => s.trim()).filter(Boolean))
        tags.append(make("span", skill, "skill-tag"));
      item.append(tags);
    }
    if (p.roles) item.append(make("p", "Open roles ? " + p.roles, "desc"));
    if (p.dueDate) item.append(make("p", "Target ? " + p.dueDate, "desc"));
    const team = make("div", "Owner ", "tag-row");
    team.append(person(p.owner));
    if (p.members?.length) team.append("Team ");
    for (const member of p.members || []) team.append(person(member));
    const foot = make("div", "", "catalog-card-foot");
    if (mine || p.status) foot.append(make("span", mine ? role : "Request " + p.status));
    else action(foot, "Request to join", { action: "join", id: p.id });
    item.append(team, foot);
  }
  async function load() {
    try {
      const { projects, incoming } = await accountApi("projects");
      grid.replaceChildren();
      if (badge) badge.textContent = incoming.length;
      byId("sidebarProjectsCount").textContent = projects.filter(p => p.owned || p.status === "accepted").length;
      if (requests) for (const { id, title, applicant, username } of incoming) {
        const item = card(title, "", "Incoming");
        const row = make("div", "", "row-actions");
        action(row, "Accept", { action: "accepted", id, applicant });
        action(row, "Decline", { action: "declined", id, applicant }, false);
        item.append(person(username), row);
      }
      projects.forEach(showProject);
      message.textContent = grid.childElementCount ? "" : requests ? "No requests yet." :
        explore ? "No projects published yet." : "Create a project or join one in Explore.";
      byId("dashSearch")?.dispatchEvent(new Event("input"));
    } catch (err) {
      grid.replaceChildren();
      message.textContent = err.message;
      const retry = make("button", "Retry", "btn btn-outline btn-xs");
      retry.onclick = load;
      message.append(" ", retry);
    }
  }
  load();
}

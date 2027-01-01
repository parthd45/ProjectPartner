function setupProjects(user) {
  const byId = id => document.getElementById(id);
  const make = (tag, text, cls) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    el.textContent = text;
    return el;
  };
  const send = body => accountApi("projects", { ...body, accountId: user.id });
  const detailsUrl = id => "./project-details.html?id=" + encodeURIComponent(id);
  const badge = document.querySelector('a[href="./requests.html"] .nav-count');
  if (badge) badge.textContent = "";
  const form = byId("createProjectPageForm");
  if (form) {
    byId("sidebarProjectsCount").remove();
    const error = make("p", "", "field-error");
    error.setAttribute("role", "alert");
    form.querySelector(".modal-actions").before(error);
    const editId = new URLSearchParams(location.search).get("edit");
    const submit = form.querySelector("button[type=submit]");
    if (editId !== null) {
      const heading = document.querySelector(".page-title");
      heading.textContent = "Edit project";
      document.title = "Edit project | ProjectPartner";
      submit.textContent = "Save changes";
      submit.disabled = true;
      form.querySelector(".modal-actions a").href = detailsUrl(editId);
      const fields = { cpTitle: "title", cpCategory: "category", cpDueDate: "dueDate",
        cpDesc: "description", cpSkills: "skills", cpMilestone: "roles" };
      for (const key of Object.keys(fields)) byId(key).disabled = true;
      error.textContent = "Loading project…";
      accountApi("projects?id=" + encodeURIComponent(editId)).then(({ projects }) => {
        const p = projects.find(item => item.id === editId && item.owned);
        if (!p) throw new Error("Only the project owner can edit this project.");
        for (const [key, field] of Object.entries(fields)) {
          byId(key).value = p[field] || "";
          byId(key).disabled = false;
        }
        submit.disabled = false;
        error.textContent = "";
      }).catch(err => error.textContent = err.message);
    }
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const button = form.querySelector("button[type=submit]");
      if (button.disabled) return;
      button.disabled = true;
      error.textContent = "";
      try {
        const result = await send({ action: editId ? "edit" : "create", id: editId, title: byId("cpTitle").value, category: byId("cpCategory").value,
          dueDate: byId("cpDueDate").value, description: byId("cpDesc").value,
          skills: byId("cpSkills").value, roles: byId("cpMilestone").value });
        location.assign(detailsUrl(result.id));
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
    header.querySelector("h1").textContent = "Requests and invitations";
    header.querySelector(".page-sub").textContent = "Respond to invitations, review applicants and track your requests.";
    grid = make("div", "", "catalog-grid");
    main.replaceChildren(header, grid);
  } else if (!explore) {
    main.querySelector(".page-sub").textContent = "Projects you own or have joined.";
    main.querySelector(".page-header-row a").href = "./create-project.html";
  }
  const message = make("p", "Loading projects…", "page-sub");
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
  function card(title, category, badge, id) {
    const item = make("article", "", "catalog-card");
    item.style.overflowWrap = "anywhere";
    item.dataset.filterItem = "";
    item.dataset.category = category;
    const top = make("div", "", "catalog-card-top");
    top.append(make("span", badge, "status-pill tint"));
    item.append(top, make("h3", title));
    const link = make("a", "View details", "link-btn");
    link.href = detailsUrl(id);
    top.append(link);
    grid.append(item);
    return item;
  }
  function showProject(p) {
    const mine = p.owned || p.status === "accepted";
    if (requests ? !p.status : !explore && !mine) return;
    if (explore && p.completed) return;
    const role = p.owned ? "Owned" : "Joined";
    const item = card(p.title, explore ? p.category : role + (p.completed ? " completed" : ""),
      p.status === "invited" ? "Team invitation" : p.completed ? "Completed" : requests ? "Status · " + p.status : p.category, p.id);
    if (p.description) item.append(make("p", p.description, "desc"));
    if (p.skills) {
      const tags = make("div", "", "tag-row");
      for (const skill of p.skills.split(",").map(s => s.trim()).filter(Boolean))
        tags.append(make("span", skill, "skill-tag"));
      item.append(tags);
    }
    if (p.roles && !p.completed) item.append(make("p", "Open roles · " + p.roles, "desc"));
    if (p.dueDate) item.append(make("p", "Target · " + p.dueDate, "desc"));
    const team = make("div", "Owner ", "tag-row");
    team.append(person(p.owner));
    if (p.members?.length) team.append("Team ");
    for (const member of p.members || []) team.append(person(member));
    const foot = make("div", "", "catalog-card-foot");
    if (p.status === "invited") {
      if (p.completed) foot.append(make("span", "Invitation paused"));
      else action(foot, "Accept invitation", { action: "accept-invite", id: p.id });
      action(foot, "Decline", { action: "decline-invite", id: p.id }, false);
    } else if (p.completed && p.status === "pending") foot.append(make("span", "Request paused"));
    else if (mine) {
      foot.append(make("span", role));
      const openWs = make("a", "Open Workspace →", "btn btn-primary btn-xs");
      openWs.href = "./workspace.html?id=" + encodeURIComponent(p.id);
      foot.append(openWs);
    } else if (p.status) foot.append(make("span", "Request " + p.status));
    else action(foot, "Request to join", { action: "join", id: p.id });
    item.append(team, foot);
  }
  async function load() {
    try {
      const { projects, incoming } = await accountApi("projects");
      grid.replaceChildren();
      const reqTotal = incoming.length + projects.filter(p => p.status === "invited" && !p.completed).length;
      const projTotal = projects.filter(p => p.owned || p.status === "accepted").length;
      if (badge) badge.textContent = reqTotal;
      byId("sidebarProjectsCount").textContent = projTotal;
      window.ppSaveCounts?.(projTotal, reqTotal);
      if (requests) for (const { id, title, applicant, username } of incoming) {
        const item = card(title, "", "Incoming", id);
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
    } finally {
      window.ppContentReady?.();
    }
  }
  window.ppHoldContent?.();
  load();
}

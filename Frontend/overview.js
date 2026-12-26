function workspaceOverview({ user, id, make, button, select, lanes, controls, details, search, filterTasks }) {
  const states = { off: "Sharing off", available: "Available", focused: "Focused",
    reviewing: "Reviewing", help: "Need help", blocked: "Blocked" };
  const status = select("Your team status", Object.entries(states), "off");
  const banner = make("section", "", "pulse-banner");
  const nav = make("div", "", "pulse-nav");
  const tabbar = make("div", "", "pulse-tabs");
  const overview = make("div", "", "pulse-grid");
  const people = make("section", "", "panel pulse-people");
  const upcoming = make("section", "", "panel pulse-agenda");
  const indicator = make("span", "", "pulse-sync");
  const privacy = make("small", "Status is optional. Only your team sees it. It expires after a minute without updates.");
  const share = make("label", "My status ", "pulse-share");
  share.append(status);
  const scope = make("div", "", "pulse-scope");
  const githubPane = make("section", "", "panel pulse-github");
  githubPane.id = "wsGithubPane";
  githubPane.hidden = true;
  const clear = button("Show all tasks", () => board());
  const label = make("strong");
  scope.append(label, clear);
  scope.hidden = true;
  const invite = make("a", "Invite partners", "link-btn");
  invite.href = "./collaborators.html?project=" + encodeURIComponent(id);
  let selected = "";
  let githubController = null;
  function switchTab(mode) {
    const showTasks = mode === "tasks";
    const showGithub = mode === "github";
    overview.hidden = showTasks || showGithub;
    lanes.hidden = !showTasks;
    scope.hidden = !showTasks || !selected;
    githubPane.hidden = !showGithub;
    home.setAttribute("aria-pressed", String(mode === "overview"));
    tasksTab.setAttribute("aria-pressed", String(showTasks));
    githubTab.setAttribute("aria-pressed", String(showGithub));
    history.replaceState(null, "", location.href.split("#")[0] + "#" + mode);
    if (showGithub) {
      if (!githubController && typeof window.ppMountGithubRepo === "function") {
        githubController = window.ppMountGithubRepo(githubPane, user, id);
      }
      githubController?.load(false);
    }
  }
  function switchView(tasks) { switchTab(tasks ? "tasks" : "overview"); }
  function board(member) {
    selected = member?.id || "";
    label.textContent = member ? "Tasks assigned to @" + member.username : "";
    search.value = "";
    switchTab("tasks");
    filterTasks();
  }
  const home = button("Overview", () => switchTab("overview"));
  const tasksTab = button("Task board", () => board());
  const githubTab = button("GitHub Activity", () => switchTab("github"));
  tabbar.append(home, tasksTab, githubTab);
  nav.append(tabbar, indicator, share);
  overview.append(people, upcoming);
  search.addEventListener("input", () => {
    selected = "";
    switchTab("tasks");
  });
  switchTab(location.hash === "#tasks" ? "tasks" : location.hash === "#github" ? "github" : "overview");
  function update(data) {
    const { members, tasks, completed } = data;
    if (!members.some(m => m.id === selected)) {
      selected = "";
      scope.hidden = true;
    }
    const owner = members.find(m => m.owner);
    const done = tasks.filter(t => t.status === "done").length;
    const percent = tasks.length ? Math.round(100 * done / tasks.length) : 0;
    const open = tasks.filter(t => t.status !== "done");
    const active = open.filter(t => t.status === "doing");
    const deadlines = open.filter(t => t.dueDate).sort((a,b) => a.dueDate.localeCompare(b.dueDate));
    const today = new Date().setHours(0,0,0,0);
    const overdue = t => new Date(t.dueDate + "T00:00:00") < today;
    const hero = make("div");
    const title = make("h1", data.title);
    const links = make("div", "", "pulse-links");
    links.append(details);
    if (owner?.id === user.id && !completed) links.append(invite);
    const ghQuick = make("button", "GitHub Activity →", "link-btn");
    ghQuick.type = "button";
    ghQuick.onclick = () => switchTab("github");
    links.append(ghQuick);
    hero.append(make("small", completed ? "COMPLETED PROJECT" : "PROJECT WORKSPACE"), title, links);
    const ring = make("div", "", "pulse-ring");
    ring.style.setProperty("--angle", percent * 3.6 + "deg");
    ring.append(make("strong", percent + "%"));
    const figures = make("div", "", "pulse-figures");
    for (const [value, text] of [[done + "/" + tasks.length, "Tasks done"], [active.length, "In progress"],
      [deadlines.filter(overdue).length, "Overdue"], [members.length, "Team size"]]) {
      const tile = make("div");
      tile.append(make("strong", value), make("span", text));
      figures.append(tile);
    }
    banner.replaceChildren(hero, ring, figures);
    share.hidden = privacy.hidden = completed;
    if (completed) status.value = "off";
    const urgent = m => ["help", "blocked"].includes(m.state);
    people.replaceChildren(make("h2", "Partner progress"), make("p",
      "Based on completed tasks assigned to each person.", "page-sub"));
    for (const member of [...members].sort((a,b) => Number(urgent(b)) - Number(urgent(a)))) {
      const assigned = tasks.filter(t => t.assignee === member.id);
      const finished = assigned.filter(t => t.status === "done").length;
      const doing = assigned.filter(t => t.status === "doing");
      const card = make("article", "", "partner-row");
      const line = make("div", "", "partner-line");
      const face = make("span", member.username.slice(0,2).toUpperCase(), "partner-face");
      const name = make("a", "@" + member.username, "link-btn");
      name.href = memberPath(member.username);
      line.append(face, name);
      if (member.owner) line.append(make("small", "Owner"));
      if (member.state && states[member.state]) {
        const pill = make("span", states[member.state], "partner-state");
        pill.dataset.urgent = urgent(member);
        line.append(pill);
      }
      card.append(line);
      if (doing.length) card.append(make("p", "In progress · " + doing[0].title +
        (doing.length > 1 ? " +" + (doing.length - 1) : "")));
      if (assigned.length) {
        const row = make("div", "", "partner-line");
        const bar = make("progress");
        bar.max = assigned.length;
        bar.value = finished;
        bar.setAttribute("aria-label", member.username + " completed tasks");
        row.append(bar, button(finished + "/" + assigned.length + " done ↗", () => board(member)));
        card.append(row);
      } else card.append(make("p", "No tasks assigned"));
      people.append(card);
    }
    upcoming.replaceChildren(make("h2", "Upcoming deadlines"));
    if (!deadlines.length) upcoming.append(make("p", "No open tasks with due dates.", "page-sub"));
    for (const task of deadlines.slice(0, 5)) {
      const row = make("div", "", "pulse-due");
      const member = members.find(m => m.id === task.assignee);
      const date = new Date(task.dueDate + "T00:00:00").toLocaleDateString(undefined, { day:"numeric", month:"short" });
      const due = make("small", overdue(task) ? "Overdue · " + date : date);
      if (overdue(task)) due.className = "late";
      row.append(due, make("strong", task.title), make("span", member ? "@" + member.username : "Unassigned"));
      upcoming.append(row);
    }
    upcoming.append(button("View all tasks →", () => board()));
  }
  return { status, indicator, update, board, matches: task => !selected || selected === task.assignee,
    elements: [controls, banner, nav, privacy, overview, scope, lanes, githubPane] };
}

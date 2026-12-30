function workspaceOverview({ user, id, make, button, select, lanes, controls, details, search, filterTasks }) {
  const states = { off: "Sharing off", available: "Available", focused: "Focused",
    reviewing: "Reviewing", help: "Need help", blocked: "Blocked" };
  const status = select("Your team status", Object.entries(states), "off");
  const banner = make("section", "", "pulse-banner");
  const nav = make("div", "", "pulse-nav");
  const tabbar = make("div", "", "pulse-tabs");
  const overviewWrap = make("div", "", "ws-overview-wrap");
  overviewWrap.style.cssText = "display:flex;flex-direction:column;gap:18px;";
  const kpiRow = make("div", "", "ov-kpi-row");
  const overview = make("div", "", "pulse-grid");
  const leftStack = make("div", "", "ov-side-stack");
  const rightStack = make("div", "", "ov-side-stack");
  const taskBreakdown = make("section", "", "panel");
  const people = make("section", "", "panel pulse-people");
  const ghSnap = make("section", "", "ov-gh-snap");
  const upcoming = make("section", "", "panel pulse-agenda");
  leftStack.append(taskBreakdown, people);
  rightStack.append(ghSnap, upcoming);
  overviewWrap.append(kpiRow, overview);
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
  let ghState = undefined;
  let ghLoading = false;
  function switchTab(mode) {
    const showTasks = mode === "tasks";
    const showGithub = mode === "github";
    overviewWrap.hidden = showTasks || showGithub;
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
  const tabIcons = {
    overview: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2 2 7l10 5 10-5-10-5Z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/></svg>',
    tasks: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="6" height="14" rx="1"/><rect x="10" y="3" width="6" height="10" rx="1"/><rect x="17" y="3" width="4" height="18" rx="1"/></svg>',
    github: '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.1.78-.25.78-.55 0-.27-.01-1.17-.02-2.12-3.2.69-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.76 2.69 1.25 3.35.96.1-.74.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.16-1.18 3.16-1.18.63 1.58.24 2.75.12 3.04.74.81 1.18 1.83 1.18 3.09 0 4.41-2.69 5.38-5.25 5.67.41.36.78 1.06.78 2.13 0 1.54-.01 2.78-.01 3.16 0 .31.21.66.79.55A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z"/></svg>'
  };
  const iconBtn = (svg, text, click) => {
    const b = button("", click);
    const ic = make("span");
    ic.setAttribute("aria-hidden", "true");
    ic.style.display = "inline-flex";
    ic.innerHTML = svg;
    b.append(ic, document.createTextNode(text));
    return b;
  };
  const home = iconBtn(tabIcons.overview, "Overview & Details", () => switchTab("overview"));
  const tasksTab = iconBtn(tabIcons.tasks, "Kanban Board", () => board());
  const githubTab = iconBtn(tabIcons.github, "GitHub Repository", () => switchTab("github"));
  const navRight = make("div", "", "pulse-nav-right");
  navRight.append(indicator, share);
  tabbar.append(home, tasksTab, githubTab);
  nav.append(tabbar, navRight);
  overview.append(leftStack, rightStack);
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
    const heroTop = make("div", "", "pulse-banner-top");
    const hero = make("div");
    const meta = make("div", "", "pulse-hero-meta");
    const chip = make("span", "", "pulse-status-chip" + (completed ? " is-done" : ""));
    chip.append(make("span", "", "pulse-status-dot"), document.createTextNode(completed ? "Completed" : "Active"));
    meta.append(chip, make("small", "Project Workspace", "pulse-kicker"));
    const title = make("h1", data.title);
    hero.append(meta, title);

    const links = make("div", "", "pulse-links");
    links.append(details);
    if (owner?.id === user.id && !completed) links.append(invite);
    const ghQuick = make("button", "GitHub Insights →", "link-btn");
    ghQuick.type = "button";
    ghQuick.onclick = () => switchTab("github");
    links.append(ghQuick);
    heroTop.append(hero, links);

    const summary = make("div", "", "pulse-summary-box");
    const progBlock = make("div", "", "pulse-prog-block");
    const progTop = make("div", "", "pulse-prog-top");
    progTop.append(make("span", "Completion"), make("strong", percent + "%"));
    const track = make("div", "", "pulse-prog-track");
    const fill = make("span");
    fill.style.width = percent + "%";
    track.append(fill);
    progBlock.append(progTop, track);
    const figures = make("div", "", "pulse-figures");
    for (const [value, text] of [[done + "/" + tasks.length, "Tasks"], [active.length, "Doing"],
      [deadlines.filter(overdue).length, "Overdue"], [members.length, "Team"]]) {
      const tile = make("div");
      tile.append(make("span", text), make("strong", value));
      figures.append(tile);
    }
    summary.append(progBlock, make("div", "", "pulse-divider"), figures);
    banner.replaceChildren(heroTop, summary);
    const todoCount = open.filter(t => t.status === "todo").length;
    const overdueCount = deadlines.filter(overdue).length;
    const onlineCount = members.filter(m => m.state && m.state !== "off").length;

    kpiRow.replaceChildren();
    for (const [labelText, val, sub, cls] of [
      ["Completion", percent + "%", `${done} of ${tasks.length} tasks done`, percent >= 75 ? "is-success" : ""],
      ["Active Work", String(active.length), `${todoCount} waiting in To Do`, ""],
      ["Overdue", String(overdueCount), overdueCount ? "Needs immediate attention" : "All deadlines on track", overdueCount ? "is-danger" : "is-success"],
      ["Team Online", `${onlineCount}/${members.length}`, onlineCount ? "Sharing live status" : "Status sharing off", ""]
    ]) {
      const tile = make("div", "", "ov-kpi" + (cls ? " " + cls : ""));
      tile.append(make("span", labelText), make("strong", val), make("small", sub));
      kpiRow.append(tile);
    }

    taskBreakdown.replaceChildren(make("h2", "Task Distribution"), make("p",
      tasks.length ? "Live snapshot across your Kanban columns." : "Create tasks in Kanban Board to track team velocity.", "page-sub"));
    const stackBar = make("div", "", "ov-stack-bar");
    const totalT = tasks.length || 1;
    const seg = (cls, count) => { const s = make("span", "", cls); s.style.width = (count ? (count / totalT) * 100 : 0) + "%"; return s; };
    if (tasks.length) stackBar.append(seg("ov-seg-done", done), seg("ov-seg-doing", active.length), seg("ov-seg-todo", todoCount));
    const legend = make("div", "", "ov-legend");
    for (const [cls, txt] of [["done", `Done · ${done}`], ["doing", `In progress · ${active.length}`], ["todo", `To do · ${todoCount}`]]) {
      const item = make("span", "", "ov-legend-item");
      item.append(make("i", "", "ov-dot " + cls), document.createTextNode(txt));
      legend.append(item);
    }
    taskBreakdown.append(stackBar, legend);

    const ghHead = make("div", "", "ov-gh-snap-head");
    ghHead.append(make("h3", "GitHub Repository"));
    const ghBadge = make("span", "Checking…", "ov-gh-pill is-off");
    ghHead.append(ghBadge);
    const ghBody = make("p", "View commit history and contributor breakdowns.");
    const ghBtn = button("Open GitHub Repository →", () => switchTab("github"), "btn-outline");
    const paintGh = info => {
      if (info === null) { ghBadge.textContent = "Offline"; ghBadge.className = "ov-gh-pill is-off"; return; }
      if (!info?.repo) {
        ghBadge.textContent = "Not linked";
        ghBadge.className = "ov-gh-pill is-off";
        ghBody.textContent = owner?.id === user.id ? "Attach a public repository to trace commits and contributor activity." : "No repository linked by the project owner yet.";
        return;
      }
      ghBadge.textContent = "✓ Connected";
      ghBadge.className = "ov-gh-pill";
      const cCount = (info.contributors || []).length;
      ghBody.textContent = `${info.repo.owner}/${info.repo.name} (${info.repo.defaultBranch}) · ${info.totalCommits || 0} commits across ${cCount} contributor${cCount === 1 ? "" : "s"}.`;
    };
    ghSnap.replaceChildren(ghHead, ghBody, ghBtn);
    if (ghState !== undefined) paintGh(ghState);
    else if (!ghLoading) {
      ghLoading = true;
      fetch(`/api/repos?id=${encodeURIComponent(id)}`, { credentials: "same-origin" })
        .then(r => r.ok ? r.json() : null)
        .then(info => { ghState = info; paintGh(info); })
        .catch(() => { ghState = null; paintGh(null); });
    }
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
    elements: [controls, banner, nav, privacy, overviewWrap, scope, lanes, githubPane] };
}

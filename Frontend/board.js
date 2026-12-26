async function setupBoard(user) {
  const main = document.querySelector("main");
  const search = document.getElementById("dashSearch");
  const id = new URLSearchParams(location.search).get("id");
  const make = (tag, text = "", cls = "") => {
    const el = document.createElement(tag);
    el.textContent = text;
    el.className = cls;
    return el;
  };
  function button(text, click, cls = "btn-outline") {
    const el = make("button", text, "btn btn-sm " + cls);
    el.type = "button";
    el.onclick = click;
    return el;
  }
  function select(title, options, value) {
    const el = make("select");
    el.setAttribute("aria-label", title);
    for (const [key, label] of options) el.add(new Option(label, key));
    el.value = value || "";
    return el;
  }
  const columns = [["todo", "To do"], ["doing", "In progress"], ["done", "Done"]];
  const message = make("p", "", "page-sub");
  message.setAttribute("role", "status");
  main.classList.add("team-board");
  const skel = make("div", "", "ws-skeleton-wrap");
  const skelRow = make("div", "", "ws-skel-row");
  for (let i = 0; i < 4; i++) skelRow.append(make("div", "", "ws-skel ws-skel-kpi"));
  skel.append(make("div", "", "ws-skel ws-skel-hero"), make("div", "", "ws-skel ws-skel-tabs"), skelRow, make("div", "", "ws-skel ws-skel-card"));
  main.replaceChildren(skel);
  let data, busy = false, dragged;
  const endpoint = "board?id=" + encodeURIComponent(id);
  const pick = make("select");
  pick.setAttribute("aria-label", "Switch project");
  pick.onchange = () => location.assign("./workspace.html?id=" + pick.value);
  const lanes = make("div", "", "board-lanes");
  const refresh = button("Refresh", load);
  const create = button("+ Add task", () => editor(), "btn-primary");
  const controls = make("div", "", "board-tools");
  const details = make("a", "Project details", "link-btn");
  controls.append(pick, refresh, create);
  const view = workspaceOverview({ user, id, make, button, select, lanes, controls, details, search,
    filterTasks: () => { if (data) render(); } });
  let polling = false, epoch = 0;
  function synced() {
    view.indicator.textContent = "Updated " + new Date().toLocaleTimeString([], { hour:"2-digit", minute:"2-digit", second:"2-digit" });
  }
  async function sync(explicit = false) {
    if (!data || busy || polling || document.hidden || dragged || document.querySelector(".task-editor[open]")) return;
    const state = view.status.value;
    const stamp = epoch;
    polling = true;
    view.status.disabled = true;
    try {
      const next = await accountApi(endpoint, explicit || state !== "off" ?
        { action:"presence", state, accountId:user.id } : undefined);
      if (stamp !== epoch || busy || dragged || document.querySelector(".task-editor[open]")) return;
      if (JSON.stringify(data) !== JSON.stringify(next)) {
        data = next;
        document.title = data.title + " | ProjectPartner";
        pick.selectedOptions[0].textContent = data.title;
        view.update(data);
        render();
      }
      synced();
    } catch (err) {
      if (stamp !== epoch) return;
      if ([401,403,404].includes(err.status)) {
        data = null;
        view.status.value = "off";
        document.querySelector(".task-editor")?.close();
        message.textContent = err.message;
        main.replaceChildren(message, refresh);
      } else {
        view.indicator.textContent = "Sync paused · retrying";
        if (explicit) window.ppToast("Could not confirm your status. Shared status expires after one minute.");
      }
    } finally {
      polling = false;
      view.status.disabled = false;
    }
  }
  view.status.onchange = () => sync(true);
  setInterval(() => sync(), 15000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) sync(); });
  search.placeholder = "Search tasks or assignees";
  search.addEventListener("input", () => { if (data) render(); });
  async function load() {
    if (busy) return;
    epoch++;
    busy = true;
    view.status.disabled = true;
    controls.inert = lanes.inert = true;
    try {
      const { projects } = await accountApi("projects");
      const mine = projects.filter(p => p.owned || p.status === "accepted");
      document.getElementById("sidebarProjectsCount").textContent = mine.length;
      data = null;
      if (!mine.length || (id && !mine.some(p => p.id === id))) {
        const link = make("a", "Explore projects", "link-btn");
        link.href = "./explore-projects.html";
        message.textContent = id ? "This workspace is unavailable." : "Join or create a project to start a shared board.";
        main.replaceChildren(message, link);
        return;
      }
      if (!id) return location.replace("./workspace.html?id=" + (mine.find(p => !p.completed) || mine[0]).id);
      pick.replaceChildren(...mine.map(p => new Option(p.title, p.id)));
      pick.value = id;
      details.href = "./project-details.html?id=" + id;
      data = await accountApi(endpoint);
      document.title = data.title + " | ProjectPartner";
      main.replaceChildren(...view.elements, message);
      view.update(data);
      synced();
      render();
    } catch (err) {
      data = null;
      message.textContent = err.message;
      main.replaceChildren(message, refresh);
    } finally {
      busy = false;
      view.status.disabled = controls.inert = lanes.inert = false;
    }
  }
  function render() {
    const people = new Map(data.members.map(m => [m.id, "@" + m.username]));
    create.disabled = data.completed;
    message.textContent = data.completed ? "Completed project · Read only" : "";
    const term = search.value.trim().toLowerCase();
    lanes.replaceChildren();
    for (const [key, title] of columns) {
      const lane = make("section", "", "board-lane");
      lane.dataset.column = key;
      const tasks = data.tasks.filter(t => view.matches(t) && t.status === key &&
        [t.title, people.get(t.assignee), t.priority].join(" ").toLowerCase().includes(term));
      const header = make("h2", title);
      header.append(make("span", tasks.length));
      lane.append(header);
      lanes.append(lane);
      if (!tasks.length) lane.append(make("p", term ? "No matches" : "No tasks yet", "page-sub"));
      lane.ondragover = e => {
        if (dragged && !busy && !data.completed) e.preventDefault();
      };
      lane.ondrop = e => {
        e.preventDefault();
        if (dragged && dragged.status !== key) change("move", dragged, { status: key });
        dragged = null;
      };
      for (const task of tasks) {
        const card = make("article", "", "board-card");
        card.draggable = !data.completed;
        card.ondragstart = e => { dragged = task; e.dataTransfer.setData("text/plain", task.id); };
        card.ondragend = () => { dragged = null; };
        const meta = make("div", "", "board-meta");
        const flag = make("span", task.priority, "task-flag");
        flag.dataset.priority = task.priority;
        meta.append(flag);
        if (task.dueDate) {
          const due = new Date(task.dueDate + "T00:00:00");
          const date = make("time", due.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }));
          date.dateTime = task.dueDate;
          if (key !== "done" && due < new Date().setHours(0,0,0,0)) date.className = "late";
          meta.append(date);
        }
        card.append(meta, make("h3", task.title), make("p", people.get(task.assignee) || "Unassigned"));
        if (!data.completed) {
          const row = make("div", "", "board-meta");
          const move = select("Move " + task.title, columns, key);
          move.onchange = () => change("move", task, { status: move.value });
          row.append(move);
          if (task.editable) row.append(button("Edit", () => editor(task)));
          card.append(row);
        }
        lane.append(card);
      }
    }
  }
  async function change(action, task, fields, dialog) {
    if (busy || data.completed) return;
    busy = true;
    epoch++;
    view.status.disabled = lanes.inert = controls.inert = true;
    if (dialog) dialog.inert = true;
    try {
      await accountApi(endpoint, { accountId: user.id, action, taskId: task?.id, version: task?.version, ...fields });
      dialog?.close();
      if (action === "create") view.board();
    } catch (err) {
      if (dialog?.open) dialog.querySelector("[role=alert]").textContent = err.message;
      else { render(); window.ppToast(err.message); }
      return;
    } finally {
      if (dialog) dialog.inert = false;
      busy = false;
      view.status.disabled = lanes.inert = controls.inert = false;
    }
    await load();
  }
  function editor(task) {
    const dialog = make("dialog", "", "task-editor");
    const form = make("form");
    const heading = make("h2", task ? "Edit task" : "New task");
    heading.id = "taskHeading";
    dialog.setAttribute("aria-labelledby", heading.id);
    form.append(heading);
    function field(name, input) {
      const label = make("label", name);
      label.append(input);
      form.append(label);
      return input;
    }
    const title = field("Task title", make("input"));
    title.value = task?.title || "";
    title.maxLength = 140;
    title.required = true;
    const choices = data.members.map(m => [m.id, "@" + m.username]);
    const assignee = field("Assign to", select("Assign to", [["", "Unassigned"], ...choices], task?.assignee));
    const priority = field("Priority", select("Priority", ["Low","Medium","High"].map(v => [v,v]), task?.priority || "Medium"));
    const date = field("Due date", make("input"));
    date.type = "date";
    date.value = task?.dueDate || "";
    const error = make("p");
    error.setAttribute("role", "alert");
    const row = make("div", "", "board-tools");
    if (task) row.append(button("Delete", () => {
      if (confirm("Delete this task for everyone?")) change("delete", task, {}, dialog);
    }, "delete-task"));
    const save = make("button", task ? "Save changes" : "Create task", "btn btn-primary btn-sm");
    row.append(button("Cancel", () => dialog.close()), save);
    form.append(error, row);
    form.onsubmit = e => {
      e.preventDefault();
      change(task ? "edit" : "create", task, { title: title.value.trim(), assignee: assignee.value || null,
        priority: priority.value, dueDate: date.value || null }, dialog);
    };
    dialog.append(form);
    document.body.append(dialog);
    dialog.onclose = () => dialog.remove();
    dialog.showModal();
  }
  await load();
}

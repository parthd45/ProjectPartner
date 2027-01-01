async function showProjectDetails(user) {
  window.ppHoldContent?.();
  const main = document.querySelector("main");
  const id = new URLSearchParams(location.search).get("id");
  const make = (tag, text, cls) => {
    const node = document.createElement(tag);
    node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };
  function link(title, href, cls = "link-btn") {
    const a = make("a", title, cls);
    a.href = href;
    return a;
  }
  const back = link("← Explore projects", "./explore-projects.html");
  const message = make("p", "Loading project…", "page-sub");
  message.setAttribute("role", "status");
  document.querySelector(".topbar-search")?.remove();
  document.getElementById("sidebarProjectsCount")?.remove();
  main.classList.add("project-view");
  main.replaceChildren(back, message);
  document.title = "Project details | ProjectPartner";
  if (!id) {
    message.textContent = "Choose a project in Explore or My Projects to see its details.";
    window.ppContentReady?.();
    return;
  }
  const button = (label, cls, click) => {
    const b = make("button", label, "btn btn-sm " + cls);
    b.type = "button";
    b.onclick = click;
    return b;
  };
  async function load() {
    try {
      const { projects, incoming } = await accountApi("projects?id=" + encodeURIComponent(id));
      const p = projects.find(project => project.id === id);
      if (!p) throw new Error("This project is unavailable.");
      const mine = p.owned || p.status === "accepted";
      if (mine) {
        document.querySelector(".nav-item.is-active")?.classList.remove("is-active");
        document.querySelector('.nav-item[href="./my-projects.html"]')?.classList.add("is-active");
        back.href = "./my-projects.html";
        back.textContent = "← My projects";
      }
      document.title = p.title + " | ProjectPartner";
      const header = make("header", "", "project-hero");
      const meta = make("div", "", "project-meta");
      meta.append(make("span", p.category), make("span", p.completed ? "Completed" : "Active"));
      header.append(meta, make("h1", p.title));
      const team = [p.owner, ...(p.members || [])];
      const target = p.dueDate ? " · Target " + new Date(p.dueDate + "T00:00:00").toLocaleDateString(
        undefined, { day: "numeric", month: "short", year: "numeric" }) : "";
      header.append(make("p", team.length + (team.length === 1 ? " member" : " members") + target));
      const layout = make("div", "", "project-layout");
      const info = make("section", "", "panel");
      const side = make("aside", "", "panel");
      layout.append(info, side);
      info.append(make("h2", "Project overview"), make("p", p.description || "No description yet."));
      function tags(title, text) {
        const values = text.split(",").map(s => s.trim()).filter(Boolean);
        if (!values.length) return;
        const row = make("div", "", "tag-row");
        values.forEach(v => row.append(make("span", v, "skill-tag")));
        info.append(make("h3", title), row);
      }
      tags("Required skills", p.skills);
      if (!p.completed) tags("Open roles", p.roles);
      side.append(make("h2", "Team"));
      team.forEach((name, i) => {
        const row = link("", memberPath(name), "project-person");
        row.append(make("span", name.slice(0, 2).toUpperCase()), make("strong", "@" + name),
          make("small", i ? "Member" : "Owner"));
        const member = p.roster?.find(entry => entry.username === name && entry.status === "accepted");
        if (p.owned && i && member) {
          const group = make("div", "", "team-entry");
          const remove = button("Remove", "btn-outline", () => change("remove", member));
          remove.setAttribute("aria-label", "Remove @" + name);
          group.append(row, remove);
          side.append(group);
        } else side.append(row);
      });
      if (p.owned) {
        if (!p.completed) side.append(link("Invite collaborators", "./collaborators.html?project=" + id));
        for (const invitation of (p.roster || []).filter(entry => entry.status === "invited")) {
          const group = make("div", "", "team-entry");
          group.append(link("@" + invitation.username, memberPath(invitation.username)),
            button("Cancel invite", "btn-outline", () => change("cancel-invite", invitation)));
          side.append(group);
        }
      }
      const actions = make("div", "", "project-actions");
      async function change(action, person) {
        if (action === "leave" && !confirm("Leave " + p.title + "? You will need approval to rejoin.")) return;
        if (action === "remove" && !confirm("Remove @" + person.username + " from " + p.title + "?")) return;
        if (action === "delete" && !confirm("Delete “" + p.title + "” and all its memberships and requests? This cannot be undone.")) return;
        layout.inert = true;
        message.textContent = "Saving…";
        try {
          await accountApi("projects", { action, id, accountId: user.id, target: person?.id });
          if (action === "delete") return location.replace("./my-projects.html");
          await load();
        } catch (error) {
          message.textContent = error.message;
          layout.inert = false;
        }
      }
      if (p.owned) {
        actions.append(link("Edit project", "./create-project.html?edit=" + id, "btn btn-primary btn-sm"),
          button(p.completed ? "Reopen project" : "Mark complete", "btn-outline",
            () => change(p.completed ? "reopen" : "complete")));
        if (incoming.length) actions.append(link("Review requests (" + incoming.length + ")", "./requests.html"));
        actions.append(button("Delete project", "delete-project", () => change("delete")));
        info.append(make("h3", "Manage project"), make("p", p.completed ?
          "Reopen to resume join requests. Your team stays together." :
          "Completing the project pauses new requests and pending applications."));
      } else if (p.status === "accepted") {
        actions.append(button("Leave project", "delete-project", () => change("leave")));
      } else if (p.status === "invited") {
        actions.append(make("p", p.completed ? "Invitation paused until this project reopens." : "You’re invited to join this team."));
        if (!p.completed) actions.append(button("Accept invitation", "btn-primary", () => change("accept-invite")));
        actions.append(button("Decline", "btn-outline", () => change("decline-invite")));
      } else if (!p.completed && !p.status) {
        actions.append(button("Request to join", "btn-primary", () => change("join")));
      } else {
        actions.append(make("p", mine ? "You’re on this team." : p.completed ?
          "This project is complete." : "Your request is " + p.status + "."));
      }
      if (mine) actions.prepend(link("Open workspace", "./workspace.html?id=" + id, "btn btn-primary btn-sm"));
      info.append(actions, message);
      message.textContent = "";
      main.replaceChildren(back, header, layout);
    } catch (err) {
      message.textContent = err.message;
      main.replaceChildren(back, message, button("Retry", "btn-outline", load));
    } finally {
      window.ppContentReady?.();
    }
  }
  await load();
}

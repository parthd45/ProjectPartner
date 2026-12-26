async function setupDirectory(user) {
  const byId = id => document.getElementById(id);
  const hint = byId("directoryHint");
  const grid = byId("demoPeople");
  const toolbar = byId("demoFilters");
  const search = byId("pageSearchInput");
  const filter = document.createElement("select");
  filter.className = "filter-input";
  filter.setAttribute("aria-label", "Project to invite collaborators to");
  const requested = new URLSearchParams(location.search).get("project");
  toolbar.replaceChildren(search, filter);
  byId("memberLookup").hidden = true;
  byId("sidebarProjectsCount")?.remove();
  document.querySelector('a[href="./requests.html"] .nav-count')?.remove();
  grid.replaceChildren();
  hint.textContent = "Finding members open to collaboration…";
  const make = (tag, text, cls) => {
    const el = document.createElement(tag);
    el.textContent = text;
    if (cls) el.className = cls;
    return el;
  };
  try {
    const { people, owned } = await accountApi("projects?directory=1");
    filter.add(new Option(owned.length ? "Choose a project to invite people" : "No active projects to invite to", ""));
    owned.forEach(p => filter.add(new Option(p.title, p.id)));
    if (owned.some(p => p.id === requested)) filter.value = requested;
    filter.disabled = !owned.length;
    const result = make("p", "", "page-sub");
    result.setAttribute("role", "status");
    grid.before(result);
    hint.textContent = "Search members who are open to collaboration by name, username, role or skill.";
    function render() {
      const project = owned.find(p => p.id === filter.value);
      const terms = [search.value, byId("dashSearch").value].map(s => s.trim().toLowerCase());
      grid.replaceChildren();
      for (const person of people) {
        const text = [person.name, "@" + person.username, person.headline, ...(person.skills || [])].join(" ").toLowerCase();
        if (!terms.every(term => text.includes(term))) continue;
        const card = make("article", "", "catalog-card");
        card.style.overflowWrap = "anywhere";
        const top = make("div", "", "catalog-card-top");
        const profile = make("a", "@" + person.username, "link-btn");
        profile.href = memberPath(person.username);
        top.append(profile, make("span", "Available", "status-pill success"));
        const tags = make("div", "", "tag-row");
        for (const skill of person.skills || []) tags.append(make("span", skill, "skill-tag"));
        const foot = make("div", "", "catalog-card-foot");
        foot.append(make("span", person.availability));
        const status = project?.contacts?.[person.id];
        if (status) {
          foot.append(make("strong", { invited: "Invited", accepted: "On team", pending: "Applied", declined: "Declined" }[status]));
        } else if (project) {
          const invite = make("button", "Invite", "btn btn-primary btn-xs");
          invite.onclick = async () => {
            invite.disabled = true;
            try {
              await accountApi("projects", { action: "invite", id: project.id, target: person.id, accountId: user.id });
              project.contacts ??= {};
              project.contacts[person.id] = "invited";
              render();
              window.ppToast("Invited @" + person.username + " to " + project.title);
            } catch (err) {
              window.ppToast(err.message);
              invite.disabled = false;
            }
          };
          foot.append(invite);
        } else {
          const view = make("a", "View profile", "link-btn");
          view.href = profile.href;
          foot.append(view);
        }
        card.append(top, make("h3", person.name), make("p", person.headline, "desc"), tags, foot);
        grid.append(card);
      }
      result.textContent = !grid.childElementCount ? "No available members match your search." :
        project ? "Inviting to " + project.title : "Choose a project above to send invitations.";
      if (!grid.childElementCount) {
        const username = (terms[0] || terms[1]).replace(/^@/, "");
        if (memberPattern.test(username)) {
          const direct = make("a", "Look up @" + username, "link-btn");
          direct.href = memberPath(username);
          result.append(" ", direct);
        }
      } else if (!owned.length) result.textContent = "Create or reopen a project to send invitations.";
    }
    filter.onchange = render;
    search.addEventListener("input", render);
    byId("dashSearch").addEventListener("input", render);
    render();
  } catch (err) {
    hint.textContent = err.message + " Reload the page to try again.";
  }
}

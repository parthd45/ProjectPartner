(() => {
  const params = new URLSearchParams(location.search);
  const ghIcon = '<svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor"><path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.1.78-.25.78-.55 0-.27-.01-1.17-.02-2.12-3.2.69-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.76 2.69 1.25 3.35.96.1-.74.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.16-1.18 3.16-1.18.63 1.58.24 2.75.12 3.04.74.81 1.18 1.83 1.18 3.09 0 4.41-2.69 5.38-5.25 5.67.41.36.78 1.06.78 2.13 0 1.54-.01 2.78-.01 3.16 0 .31.21.66.79.55A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z"/></svg>';
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const fmtDate = iso => {
    if (!iso) return "";
    const d = new Date(iso);
    return Number.isFinite(d.getTime()) ? d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "";
  };
  const demoData = {
    project: { owner: true },
    repo: { owner: "parthd45", name: "ProjectPartner", defaultBranch: "main", url: "https://github.com/parthd45/ProjectPartner" },
    contributors: [
      { key: "harsh27d", authorLogin: "harsh27d", authorName: "Harshdeep", commits: 5, lastCommitAt: "2026-12-26T17:30:00Z", teamMember: "harsh27d" },
      { key: "parthd45", authorLogin: "parthd45", authorName: "Parth", commits: 3, lastCommitAt: "2026-12-26T15:10:00Z", teamMember: "parthd45" }
    ],
    commits: [
      { sha: "8d1f2a9", shortSha: "8d1f2a9", message: "Redesign Profile Settings with separate link cards", authorName: "Harshdeep", authorLogin: "harsh27d", date: "2026-12-26T17:30:00Z", url: "https://github.com/parthd45/ProjectPartner", teamMember: "harsh27d" },
      { sha: "0d69779", shortSha: "0d69779", message: "Let users securely connect and verify their GitHub accounts", authorName: "Parth", authorLogin: "parthd45", date: "2026-12-26T15:10:00Z", url: "https://github.com/parthd45/ProjectPartner", teamMember: "parthd45" },
      { sha: "946941d", shortSha: "946941d", message: "Build shared Kanban workspace with task assignment", authorName: "Harshdeep", authorLogin: "harsh27d", date: "2026-12-25T12:00:00Z", url: "https://github.com/parthd45/ProjectPartner", teamMember: "harsh27d" }
    ]
  };
  function mountGithubRepo(pane, currentUser, projectId, demoMode = false) {
    if (!pane) return null;
    const isDemo = demoMode || !projectId;
    let user = currentUser || null, loaded = false, filterKey = null, noticeText = "", noticeErr = false, state = null;
    function setNotice(text, isErr = false) { noticeText = text; noticeErr = isErr; }
    function render() {
      pane.replaceChildren();
      const head = el("div", "ghr-head");
      const tw = el("div", "ghr-title-wrap");
      const icon = el("span", "ghr-badge-icon");
      icon.setAttribute("aria-hidden", "true");
      icon.innerHTML = ghIcon;
      const tb = el("div");
      const repo = state?.repo;
      tb.append(el("h2", "panel-title", repo ? `${repo.owner}/${repo.name}` : "GitHub Activity"));
      tb.append(el("p", "page-sub", repo
        ? `Branch: ${repo.defaultBranch} · ${(state.commits || []).length} recent commits tracked` + (isDemo ? " (demo data)" : "")
        : "Connect a public GitHub repository to trace commits and contributor activity."));
      tw.append(icon, tb);
      head.append(tw);
      const actions = el("div", "ghr-actions");
      if (repo) {
        const open = el("a", "btn btn-outline btn-xs", "Open on GitHub ↗");
        open.href = repo.url; open.target = "_blank"; open.rel = "noopener noreferrer";
        actions.append(open);
      }
      if (!isDemo) {
        const refresh = el("button", "btn btn-outline btn-xs", "Refresh");
        refresh.type = "button";
        refresh.onclick = () => load(true);
        actions.append(refresh);
        if (repo && state?.project?.owner) {
          const disc = el("button", "btn btn-outline btn-xs", "Disconnect");
          disc.type = "button";
          disc.onclick = disconnectRepo;
          actions.append(disc);
        }
      }
      head.append(actions);
      pane.append(head);
      if (!isDemo && state?.project?.owner) {
        const form = el("form", "ghr-form");
        const input = el("input", "filter-input");
        input.type = "url"; input.required = true;
        input.placeholder = "https://github.com/owner/repository";
        if (repo) input.value = repo.url;
        const btn = el("button", "btn btn-primary btn-sm", repo ? "Update Repo" : "Connect Repo");
        btn.type = "submit";
        form.append(input, btn);
        form.onsubmit = e => { e.preventDefault(); connectRepo(input.value, btn); };
        pane.append(form);
      }
      const notice = el("p", "ghr-notice" + (noticeErr ? " is-error" : ""), noticeText);
      notice.setAttribute("role", "status");
      pane.append(notice);
      if (!repo) return;
      if (state.error) pane.append(el("p", "ghr-notice is-error", state.error));
      const contribs = state.contributors || [];
      if (contribs.length) {
        pane.append(el("p", "ghr-section-title", "Contributors" + (filterKey ? " (click active card to clear filter)" : "")));
        const grid = el("div", "ghr-contribs");
        for (const c of contribs) {
          const card = el("button", "ghr-contrib" + (filterKey === c.key ? " is-active" : ""));
          card.type = "button";
          card.onclick = () => { filterKey = filterKey === c.key ? null : c.key; render(); };
          if (c.authorAvatar) {
            const img = document.createElement("img"); img.src = c.authorAvatar; img.alt = ""; card.append(img);
          } else {
            card.append(el("span", "ghr-avatar-fallback", (c.authorName || "?").slice(0, 2).toUpperCase()));
          }
          const meta = el("div", "ghr-contrib-meta");
          const name = el("strong", "", c.authorLogin ? `@${c.authorLogin}` : c.authorName);
          if (c.teamMember) name.append(el("span", "ghr-tag", "Team"));
          meta.append(name, el("small", "", `${c.commits} commit${c.commits === 1 ? "" : "s"} · ${fmtDate(c.lastCommitAt)}`));
          card.append(meta);
          grid.append(card);
        }
        pane.append(grid);
      }
      const list = (state.commits || []).filter(cm => {
        if (!filterKey) return true;
        const k = cm.authorLogin ? cm.authorLogin.toLowerCase() : "name:" + (cm.authorName || "").toLowerCase();
        return k === filterKey;
      });
      pane.append(el("p", "ghr-section-title", `Recent Commits (${list.length})`));
      if (!list.length) {
        const empty = el("div", "empty-inline"); empty.append(el("span", "", "No commits found yet.")); pane.append(empty); return;
      }
      const wrap = el("div", "ghr-commits");
      for (const cm of list) {
        const row = el("div", "ghr-commit");
        const main = el("div", "ghr-commit-main");
        main.append(el("strong", "", cm.message));
        const by = cm.authorLogin ? `@${cm.authorLogin}` : cm.authorName;
        const info = el("small", "", `${by} · ${fmtDate(cm.date)}`);
        if (cm.teamMember) info.append(el("span", "ghr-tag", "Verified team"));
        main.append(info);
        row.append(main);
        if (cm.url) {
          const sha = el("a", "ghr-sha", `${cm.shortSha} ↗`);
          sha.href = cm.url; sha.target = "_blank"; sha.rel = "noopener noreferrer";
          row.append(sha);
        } else {
          row.append(el("span", "ghr-sha", cm.shortSha));
        }
        wrap.append(row);
      }
      pane.append(wrap);
    }
    async function load(force = false) {
      if (isDemo) { state = demoData; render(); return; }
      if (loaded && !force) return;
      setNotice("Loading GitHub activity…"); render();
      try {
        const r = await fetch(`/api/repos?id=${encodeURIComponent(projectId)}`, { credentials: "same-origin" });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error || "Could not load repository activity.");
        state = data; loaded = true; setNotice("");
      } catch (err) {
        setNotice(err.message, true);
      }
      render();
    }
    async function connectRepo(repoUrl, btn) {
      if (!user) return setNotice("Please sign in again.", true);
      btn.disabled = true; setNotice("Verifying repository on GitHub…"); render();
      try {
        await accountApi(`repos?id=${encodeURIComponent(projectId)}`, { accountId: user.id, action: "connect", repoUrl });
        setNotice("Repository connected!"); await load(true);
      } catch (err) { setNotice(err.message, true); render(); }
    }
    async function disconnectRepo() {
      if (!confirm("Disconnect this GitHub repository from the project workspace?")) return;
      setNotice("Disconnecting…"); render();
      try {
        await accountApi(`repos?id=${encodeURIComponent(projectId)}`, { accountId: user.id, action: "disconnect" });
        filterKey = null; setNotice("Repository disconnected."); await load(true);
      } catch (err) { setNotice(err.message, true); render(); }
    }
    if (isDemo) { state = demoData; render(); }
    return { load };
  }
  window.ppMountGithubRepo = mountGithubRepo;
  const staticPane = document.getElementById("wsGithubPane");
  if (staticPane && (params.get("demo") === "1" || !params.get("id"))) {
    mountGithubRepo(staticPane, null, null, true);
  }
})();

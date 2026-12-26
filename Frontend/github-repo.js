(() => {
  const params = new URLSearchParams(location.search);
  const ghIcon = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.1.78-.25.78-.55 0-.27-.01-1.17-.02-2.12-3.2.69-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.76 2.69 1.25 3.35.96.1-.74.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.16-1.18 3.16-1.18.63 1.58.24 2.75.12 3.04.74.81 1.18 1.83 1.18 3.09 0 4.41-2.69 5.38-5.25 5.67.41.36.78 1.06.78 2.13 0 1.54-.01 2.78-.01 3.16 0 .31.21.66.79.55A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z"/></svg>';
  const teamIcon = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>';
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const fmtDate = iso => {
    if (!iso) return "—";
    const d = new Date(iso);
    return Number.isFinite(d.getTime()) ? d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "—";
  };
  const timeAgo = iso => {
    if (!iso) return "—";
    const diff = Math.max(0, Date.now() - Date.parse(iso));
    const min = Math.floor(diff / 60000);
    if (min < 1) return "just now";
    if (min < 60) return `${min} min ago`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr} h ago`;
    const days = Math.floor(hr / 24);
    return `${days} d ago`;
  };
  const statusOf = iso => {
    if (!iso) return { label: "Idle", cls: "is-idle" };
    const days = (Date.now() - Date.parse(iso)) / 86400000;
    if (days <= 7) return { label: "On track", cls: "" };
    if (days <= 21) return { label: "Idle", cls: "is-idle" };
    return { label: "Stalled", cls: "is-stalled" };
  };
  const demoData = {
    project: { owner: true },
    repo: { owner: "parthd45", name: "ProjectPartner", defaultBranch: "main", url: "https://github.com/parthd45/ProjectPartner" },
    contributors: [
      { key: "parthd45", authorLogin: "parthd45", authorName: "Parth Deshmukh", commits: 5, lastCommitAt: new Date(Date.now() - 5 * 3600000).toISOString(), teamMember: "parthd45" },
      { key: "harsh27d", authorLogin: "harsh27d", authorName: "Harshdeep Damodhar", commits: 4, lastCommitAt: new Date(Date.now() - 12 * 60000).toISOString(), teamMember: "harsh27d" }
    ],
    commits: [
      { sha: "8d1f2a9", shortSha: "8d1f2a9", message: "Redesign Profile Settings with separate link cards", authorName: "Harshdeep Damodhar", authorLogin: "harsh27d", date: new Date(Date.now() - 12 * 60000).toISOString(), url: "https://github.com/parthd45/ProjectPartner", teamMember: "harsh27d" },
      { sha: "0d69779", shortSha: "0d69779", message: "Let users securely connect and verify their GitHub accounts", authorName: "Parth Deshmukh", authorLogin: "parthd45", date: new Date(Date.now() - 5 * 3600000).toISOString(), url: "https://github.com/parthd45/ProjectPartner", teamMember: "parthd45" },
      { sha: "946941d", shortSha: "946941d", message: "Build shared Kanban workspace with task assignment", authorName: "Harshdeep Damodhar", authorLogin: "harsh27d", date: new Date(Date.now() - 2 * 86400000).toISOString(), url: "https://github.com/parthd45/ProjectPartner", teamMember: "harsh27d" }
    ]
  };
  const keyOf = cm => cm.authorLogin ? cm.authorLogin.toLowerCase() : "name:" + (cm.authorName || "").toLowerCase();

  function mountGithubRepo(pane, currentUser, projectId, demoMode = false) {
    if (!pane) return null;
    const isDemo = demoMode || !projectId;
    let user = currentUser || null, loaded = false, filterKey = null, noticeText = "", noticeErr = false, state = null;
    const setNotice = (text, isErr = false) => { noticeText = text; noticeErr = isErr; };

    function render() {
      pane.replaceChildren();
      const repo = state?.repo;
      const commits = state?.commits || [];
      const contribs = state?.contributors || [];
      const total = commits.length || contribs.reduce((s, c) => s + (c.commits || 0), 0);

      // Card 1: WHO CONTRIBUTED WHAT table
      if (repo && contribs.length) {
        const tableCard = el("section", "ghr-card");
        const head = el("div", "ghr-card-head");
        const tw = el("div", "ghr-title-wrap");
        const icon = el("span", "ghr-icon-box");
        icon.setAttribute("aria-hidden", "true");
        icon.innerHTML = teamIcon;
        const tb = el("div");
        tb.append(el("h2", "", "WHO CONTRIBUTED WHAT"));
        tb.append(el("p", "page-sub", `Commits, share and activity rhythm across ${total} recent commit${total === 1 ? "" : "s"}. Click a row to filter.`));
        tw.append(icon, tb);
        head.append(tw);
        tableCard.append(head);

        const activeDaysByKey = new Map();
        for (const cm of commits) {
          if (!cm.date) continue;
          const k = keyOf(cm);
          if (!activeDaysByKey.has(k)) activeDaysByKey.set(k, new Set());
          activeDaysByKey.get(k).add(String(cm.date).slice(0, 10));
        }

        const wrap = el("div", "ghr-table-wrap");
        const table = el("table", "ghr-table");
        const thead = document.createElement("thead");
        const hr = document.createElement("tr");
        ["Member", "Commits", "Active Days", "Last Commit", "Status"].forEach(h => hr.append(el("th", "", h)));
        thead.append(hr);
        const tbody = document.createElement("tbody");

        contribs.forEach((c, idx) => {
          const tr = el("tr", "ghr-row" + (filterKey === c.key ? " is-active" : ""));
          tr.onclick = () => { filterKey = filterKey === c.key ? null : c.key; render(); };

          const tdMember = document.createElement("td");
          const cell = el("div", "ghr-member-cell");
          cell.append(el("span", "ghr-chev", "›"));
          if (c.authorAvatar) {
            const img = document.createElement("img"); img.src = c.authorAvatar; img.alt = ""; cell.append(img);
          } else {
            cell.append(el("span", "ghr-avatar-fallback", (c.authorName || c.authorLogin || "?").slice(0, 2).toUpperCase()));
          }
          const info = el("div");
          const nm = el("strong", "", c.authorName || c.authorLogin || "Unknown");
          nm.append(el("span", "ghr-tag" + (c.teamMember ? "" : " is-ext"), c.teamMember ? "Team" : "not in team"));
          info.append(nm, el("small", "", c.authorLogin ? `@${c.authorLogin}` : "Unlinked author"));
          cell.append(info);
          tdMember.append(cell);

          const pct = total ? Math.round((c.commits / total) * 100) : 0;
          const tdBar = document.createElement("td");
          const barWrap = el("div", "ghr-bar-cell");
          const track = el("div", "ghr-bar-track");
          const fill = el("span", "ghr-bar-fill" + (idx === 1 ? " is-blue" : idx >= 2 ? " is-amber" : ""));
          fill.style.width = Math.max(pct, 3) + "%";
          track.append(fill);
          barWrap.append(el("span", "ghr-bar-num", String(c.commits)), track, el("span", "ghr-bar-pct", `${pct}%`));
          tdBar.append(barWrap);

          const days = activeDaysByKey.get(c.key)?.size || 1;
          const tdDays = el("td", "", String(days));
          const tdLast = el("td", "", timeAgo(c.lastCommitAt));
          const st = statusOf(c.lastCommitAt);
          const tdStatus = document.createElement("td");
          tdStatus.append(el("span", "ghr-status-pill " + st.cls, st.label));

          tr.append(tdMember, tdBar, tdDays, tdLast, tdStatus);
          tbody.append(tr);
        });
        table.append(thead, tbody);
        wrap.append(table);
        tableCard.append(wrap);
        pane.append(tableCard);
      }

      // Card 2: Dedicated GitHub Repository & Hub
      const hubCard = el("section", "ghr-card");
      const hubHead = el("div", "ghr-card-head");
      const hubTitle = el("div", "ghr-title-wrap");
      const ghBox = el("span", "ghr-icon-box is-gh");
      ghBox.setAttribute("aria-hidden", "true");
      ghBox.innerHTML = ghIcon;
      const hubText = el("div");
      const h2 = el("h2", "", "Dedicated GitHub Repository & Hub");
      if (repo) h2.append(el("span", "ghr-pill-ok", "✓ Connected"));
      hubText.append(h2, el("p", "page-sub", repo
        ? "Official source code repository attached to this project workspace."
        : "Attach a public GitHub repository to track commits and contributor activity."));
      hubTitle.append(ghBox, hubText);
      hubHead.append(hubTitle);

      const actions = el("div", "ghr-actions");
      if (!isDemo) {
        const refresh = el("button", "btn btn-outline btn-xs", "Refresh");
        refresh.type = "button"; refresh.onclick = () => load(true);
        actions.append(refresh);
        if (repo && state?.project?.owner) {
          const disc = el("button", "btn btn-outline btn-xs", "Disconnect");
          disc.type = "button"; disc.onclick = disconnectRepo;
          actions.append(disc);
        }
      }
      hubHead.append(actions);
      hubCard.append(hubHead);

      if (repo) {
        const item = el("div", "ghr-repo-item");
        const meta = el("div");
        meta.append(el("strong", "", `${repo.owner}/${repo.name}`), el("small", "", `Branch: ${repo.defaultBranch}` + (isDemo ? " · Demo preview" : "")));
        const open = el("a", "btn btn-outline btn-xs", "Open on GitHub ↗");
        open.href = repo.url; open.target = "_blank"; open.rel = "noopener noreferrer";
        item.append(meta, open);
        hubCard.append(item);
      }

      if (!isDemo && state?.project?.owner) {
        const form = el("form", "ghr-form");
        const input = el("input", "filter-input");
        input.type = "url"; input.required = true;
        input.placeholder = "https://github.com/owner/repository";
        if (repo) input.value = repo.url;
        const btn = el("button", "btn btn-primary btn-sm", repo ? "Update Repository" : "Connect Repository");
        btn.type = "submit";
        form.append(input, btn);
        form.onsubmit = e => { e.preventDefault(); connectRepo(input.value, btn); };
        hubCard.append(form);
      }

      const notice = el("p", "ghr-notice" + (noticeErr ? " is-error" : ""), noticeText);
      notice.setAttribute("role", "status");
      hubCard.append(notice);
      if (state?.error) hubCard.append(el("p", "ghr-notice is-error", state.error));
      pane.append(hubCard);

      // Card 3: Traceable Commit Feed
      if (!repo) return;
      const feedCard = el("section", "ghr-card");
      const list = commits.filter(cm => !filterKey || keyOf(cm) === filterKey);
      const fh = el("div", "ghr-section-head");
      fh.append(el("h3", "", `Recent Commits (${list.length})`));
      if (filterKey) {
        const clr = el("button", "btn btn-outline btn-xs", "Show all contributors");
        clr.type = "button"; clr.onclick = () => { filterKey = null; render(); };
        fh.append(clr);
      }
      feedCard.append(fh);

      if (!list.length) {
        const empty = el("div", "empty-inline"); empty.append(el("span", "", "No commits found yet.")); feedCard.append(empty);
      } else {
        const wrap = el("div", "ghr-commits");
        for (const cm of list) {
          const row = el("div", "ghr-commit");
          const main = el("div", "ghr-commit-main");
          main.append(el("strong", "", cm.message));
          const by = cm.authorLogin ? `@${cm.authorLogin}` : cm.authorName;
          const info = el("small", "", `${by} · ${fmtDate(cm.date)} (${timeAgo(cm.date)})`);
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
        feedCard.append(wrap);
      }
      pane.append(feedCard);
    }

    async function load(force = false) {
      if (isDemo) { state = demoData; render(); return; }
      if (loaded && !force) return;
      if (!loaded) {
        pane.replaceChildren();
        const sk = el("div", "ws-skeleton-wrap");
        sk.append(el("div", "ws-skel ws-skel-card"), el("div", "ws-skel ws-skel-kpi"));
        pane.append(sk);
      } else {
        setNotice("Refreshing GitHub activity…");
        const noticeEl = pane.querySelector(".ghr-notice");
        if (noticeEl) noticeEl.textContent = "Refreshing GitHub activity…";
      }
      try {
        const r = await fetch(`/api/repos?id=${encodeURIComponent(projectId)}`, { credentials: "same-origin" });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error || "Could not load repository activity.");
        state = data; loaded = true; setNotice("");
      } catch (err) { setNotice(err.message, true); }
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

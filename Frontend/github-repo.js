(() => {
  const params = new URLSearchParams(location.search);
  const palette = ["#635bff", "#10b981", "#3b82f6", "#f59e0b", "#ec4899", "#06b6d4"];
  const ghIcon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.1.78-.25.78-.55 0-.27-.01-1.17-.02-2.12-3.2.69-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.76 2.69 1.25 3.35.96.1-.74.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.16-1.18 3.16-1.18.63 1.58.24 2.75.12 3.04.74.81 1.18 1.83 1.18 3.09 0 4.41-2.69 5.38-5.25 5.67.41.36.78 1.06.78 2.13 0 1.54-.01 2.78-.01 3.16 0 .31.21.66.79.55A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z"/></svg>';

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const timeAgo = iso => {
    if (!iso) return "—";
    const diff = Math.max(0, Date.now() - Date.parse(iso));
    const min = Math.floor(diff / 60000);
    if (min < 1) return "just now";
    if (min < 60) return `${min}m ago`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr}h ago`;
    return `${Math.floor(hr / 24)}d ago`;
  };
  const fmtDate = iso => {
    if (!iso) return "";
    const d = new Date(iso);
    return Number.isFinite(d.getTime()) ? d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "";
  };
  const keyOf = cm => cm.authorLogin ? cm.authorLogin.toLowerCase() : "name:" + (cm.authorName || "").toLowerCase();

  // Demo data with consistent commit counts summing to 100%
  const demoData = {
    project: { owner: true },
    repo: { owner: "parthd45", name: "ProjectPartner", defaultBranch: "main", url: "https://github.com/parthd45/ProjectPartner" },
    members: [
      { id: "demo-owner", username: "parthd45", owner: true, githubLogin: "parthd45" },
      { id: "demo-member", username: "harsh27d", owner: false, githubLogin: "harsh27d" }
    ],
    repoAccess: { connected: true, canManage: true, byLogin: { harsh27d: "none" } },
    contributors: [
      { key: "harsh27d", authorLogin: "harsh27d", authorName: "Harshdeep Damodhar", commits: 3, lastCommitAt: new Date(Date.now() - 12 * 60000).toISOString(), teamMember: "harsh27d" },
      { key: "parthd45", authorLogin: "parthd45", authorName: "Parth Deshmukh", commits: 2, lastCommitAt: new Date(Date.now() - 4 * 3600000).toISOString(), teamMember: "parthd45" }
    ],
    commits: [
      { sha: "8d1f2a9", shortSha: "8d1f2a9", message: "Redesign Profile Settings with separate link cards", authorName: "Harshdeep Damodhar", authorLogin: "harsh27d", date: new Date(Date.now() - 12 * 60000).toISOString(), url: "https://github.com/parthd45/ProjectPartner", teamMember: "harsh27d" },
      { sha: "0d69779", shortSha: "0d69779", message: "Securely connect and verify GitHub accounts", authorName: "Parth Deshmukh", authorLogin: "parthd45", date: new Date(Date.now() - 4 * 3600000).toISOString(), url: "https://github.com/parthd45/ProjectPartner", teamMember: "parthd45" },
      { sha: "946941d", shortSha: "946941d", message: "Build shared Kanban workspace with task assignment", authorName: "Harshdeep Damodhar", authorLogin: "harsh27d", date: new Date(Date.now() - 1 * 86400000).toISOString(), url: "https://github.com/parthd45/ProjectPartner", teamMember: "harsh27d" },
      { sha: "c5bf36d", shortSha: "c5bf36d", message: "Add live team status sharing with auto-expiry", authorName: "Parth Deshmukh", authorLogin: "parthd45", date: new Date(Date.now() - 2 * 86400000).toISOString(), url: "https://github.com/parthd45/ProjectPartner", teamMember: "parthd45" },
      { sha: "ab6c021", shortSha: "ab6c021", message: "Implement conflict-safe shared project tasks API", authorName: "Harshdeep Damodhar", authorLogin: "harsh27d", date: new Date(Date.now() - 3 * 86400000).toISOString(), url: "https://github.com/parthd45/ProjectPartner", teamMember: "harsh27d" }
    ]
  };

  function mountGithubRepo(pane, currentUser, projectId, demoMode = false) {
    if (!pane) return null;
    const isDemo = demoMode || !projectId;
    let user = currentUser || null, loaded = false, filterKey = null, query = "", noticeText = "", noticeErr = false, state = null;
    const setNotice = (text, isErr = false) => { noticeText = text; noticeErr = isErr; };

    function render() {
      pane.replaceChildren();
      const repo = state?.repo;
      const commits = state?.commits || [];
      const contribs = state?.contributors || [];
      const totalCommits = contribs.reduce((sum, c) => sum + (c.commits || 0), 0) || commits.length;
      const colorByKey = new Map(contribs.map((c, i) => [c.key, palette[i % palette.length]]));

      // 1. Compact Repo Header Banner
      const banner = el("section", "ghx-banner");
      const top = el("div", "ghx-banner-top");
      const repoId = el("div", "ghx-repo-id");
      const iconBox = el("span", "ghx-repo-icon");
      iconBox.setAttribute("aria-hidden", "true");
      iconBox.innerHTML = ghIcon;
      const titleBox = el("div");
      const nameRow = el("div", "ghx-repo-name");
      nameRow.append(el("h2", "", repo ? `${repo.owner} / ${repo.name}` : "GitHub Insights"));
      if (repo) {
        nameRow.append(el("span", "ghx-branch-pill", repo.defaultBranch || "main"));
        nameRow.append(el("span", "ghx-sync-pill", isDemo ? "● Demo" : "● Synced"));
      }
      titleBox.append(nameRow, el("p", "ghx-repo-sub", repo
        ? "Repository connected to this workspace · click any contributor card to isolate their commits."
        : "Link a public GitHub repository to unlock contributor cards and the commit timeline."));
      repoId.append(iconBox, titleBox);
      top.append(repoId);

      const actions = el("div", "ghx-actions");
      if (repo) {
        const open = el("a", "btn btn-outline btn-xs", "Open on GitHub ↗");
        open.href = repo.url; open.target = "_blank"; open.rel = "noopener noreferrer";
        actions.append(open);
      }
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
      top.append(actions);
      banner.append(top);

      if (repo) {
        const strip = el("div", "ghx-stats-strip");
        const latest = commits[0]?.date || contribs[0]?.lastCommitAt;
        for (const [label, val] of [
          ["Tracked Commits", String(totalCommits)],
          ["Contributors", String(contribs.length)],
          ["Latest Activity", timeAgo(latest)]
        ]) {
          const st = el("div", "ghx-stat");
          st.append(el("span", "", label), el("strong", "", val));
          strip.append(st);
        }
        banner.append(strip);
      }

      if (!isDemo && state?.project?.owner) {
        const form = el("form", "ghx-form");
        const input = el("input", "filter-input");
        input.type = "url"; input.required = true;
        input.placeholder = "https://github.com/owner/repository";
        if (repo) input.value = repo.url;
        const btn = el("button", "btn btn-primary btn-sm", repo ? "Update Repo" : "Connect Repo");
        btn.type = "submit";
        form.append(input, btn);
        form.onsubmit = e => { e.preventDefault(); connectRepo(input.value, btn); };
        banner.append(form);
      }

      const notice = el("p", "ghx-notice" + (noticeErr ? " is-error" : ""), noticeText);
      notice.setAttribute("role", "status");
      banner.append(notice);
      if (state?.error) banner.append(el("p", "ghx-notice is-error", state.error));
      pane.append(banner);
      if (!repo) return;

      // 1b. Owner-only Team GitHub Collaborator Access
      const teammates = (state?.members || []).filter(m => !m.owner);
      if (state?.project?.owner) {
        const acc = el("section", "ghx-panel ghx-access-panel");
        const accHead = el("div", "ghx-panel-head");
        accHead.append(el("h3", "", "Team GitHub Access"), el("small", "", `${teammates.length} member${teammates.length === 1 ? "" : "s"}`));
        acc.append(accHead);

        if (!isDemo && !state?.repoAccess?.connected) {
          const hint = el("p", "ghx-access-hint", "Authorize GitHub repo access in ");
          const link = el("a", "link-btn", "Profile Settings");
          link.href = "./settings.html";
          hint.append(link, " to invite joined teammates with 1 click.");
          acc.append(hint);
        }

        if (!teammates.length) {
          const empty = el("div", "empty-inline");
          empty.append(el("span", "", "Invite teammates to your project first—joined members appear here."));
          acc.append(empty);
        } else {
          const list = el("div", "ghx-access-list");
          for (const m of teammates) {
            const row = el("div", "ghx-access-row");
            const who = el("div", "ghx-access-who");
            who.append(el("strong", "", `@${m.username}`), el("small", "", m.githubLogin ? `GitHub: @${m.githubLogin}` : "GitHub not linked"));
            row.append(who);

            const ctrl = el("div", "ghx-access-ctrl");
            if (!m.githubLogin) {
              ctrl.append(el("span", "ghx-role-tag is-ext", "Unlinked"));
            } else {
              const status = state?.repoAccess?.byLogin?.[m.githubLogin.toLowerCase()] || "none";
              if (status === "collaborator") {
                ctrl.append(el("span", "ghx-role-tag", "✓ Collaborator"));
                const rm = el("button", "btn btn-outline btn-xs", "Remove");
                rm.type = "button";
                rm.onclick = () => updateCollaborator("remove-collaborator", m, undefined, rm);
                ctrl.append(rm);
              } else if (status === "invited") {
                ctrl.append(el("span", "ghx-pct-chip", "Invite sent"));
                const cancel = el("button", "btn btn-outline btn-xs", "Cancel");
                cancel.type = "button";
                cancel.onclick = () => updateCollaborator("remove-collaborator", m, undefined, cancel);
                ctrl.append(cancel);
              } else {
                const sel = el("select", "ghx-access-select");
                sel.setAttribute("aria-label", `Permission for ${m.username}`);
                for (const [val, label] of [["push", "Write"], ["pull", "Read"], ["maintain", "Maintain"]]) {
                  const opt = el("option", "", label); opt.value = val; sel.append(opt);
                }
                const addBtn = el("button", "btn btn-primary btn-xs", "Add to Repo");
                addBtn.type = "button";
                addBtn.disabled = !isDemo && !state?.repoAccess?.connected;
                addBtn.onclick = () => updateCollaborator("add-collaborator", m, sel.value, addBtn);
                ctrl.append(sel, addBtn);
              }
            }
            row.append(ctrl);
            list.append(row);
          }
          acc.append(list);
        }
        pane.append(acc);
      }

      // 2. Two-Column Split: Contributor Cards (left) | Commit Timeline (right)
      const grid = el("div", "ghx-grid");

      // Left Panel: Contributors
      const leftPanel = el("section", "ghx-panel");
      const lpHead = el("div", "ghx-panel-head");
      lpHead.append(el("h3", "", "Contributors"), el("small", "", filterKey ? "Filtered · click card to reset" : `${contribs.length} active`));
      leftPanel.append(lpHead);

      if (contribs.length && totalCommits) {
        const distBar = el("div", "ghx-dist-bar");
        contribs.forEach((c, i) => {
          const seg = el("span", "ghx-dist-seg");
          seg.style.width = `${(c.commits / totalCommits) * 100}%`;
          seg.style.background = palette[i % palette.length];
          seg.title = `${c.authorName || c.authorLogin}: ${c.commits} commits`;
          distBar.append(seg);
        });
        leftPanel.append(distBar);
      }

      const activeDays = new Map();
      for (const cm of commits) {
        if (!cm.date) continue;
        const k = keyOf(cm);
        if (!activeDays.has(k)) activeDays.set(k, new Set());
        activeDays.get(k).add(String(cm.date).slice(0, 10));
      }

      const cardGrid = el("div", "ghx-contrib-grid");
      contribs.forEach((c, i) => {
        const accent = palette[i % palette.length];
        const card = el("button", "ghx-person-card" + (filterKey === c.key ? " is-selected" : ""));
        card.type = "button";
        card.style.setProperty("--accent", accent);
        card.onclick = () => { filterKey = filterKey === c.key ? null : c.key; render(); };

        const pt = el("div", "ghx-person-top");
        if (c.authorAvatar) {
          const img = el("img", "ghx-avatar"); img.src = c.authorAvatar; img.alt = ""; pt.append(img);
        } else {
          pt.append(el("span", "ghx-avatar-fb", (c.authorName || c.authorLogin || "?").slice(0, 2).toUpperCase()));
        }
        const pid = el("div", "ghx-person-id");
        pid.append(el("strong", "", c.authorName || c.authorLogin || "Unknown"), el("small", "", c.authorLogin ? `@${c.authorLogin}` : "Unlinked"));
        pt.append(pid);

        const pct = totalCommits ? Math.round((c.commits / totalCommits) * 100) : 0;
        const metrics = el("div", "ghx-person-metrics");
        const num = el("div", "ghx-big-num", String(c.commits));
        num.append(el("span", "", c.commits === 1 ? "commit" : "commits"));
        metrics.append(num, el("span", "ghx-pct-chip", `${pct}%`));

        const foot = el("div", "ghx-person-foot");
        foot.append(
          el("span", "ghx-role-tag" + (c.teamMember ? "" : " is-ext"), c.teamMember ? "Team" : "External"),
          el("span", "", `${activeDays.get(c.key)?.size || 1}d · ${timeAgo(c.lastCommitAt)}`)
        );
        card.append(pt, metrics, foot);
        cardGrid.append(card);
      });
      leftPanel.append(cardGrid);

      // Right Panel: Vertical Commit Timeline
      const rightPanel = el("section", "ghx-panel");
      const q = query.trim().toLowerCase();
      const filtered = commits.filter(cm => {
        if (filterKey && keyOf(cm) !== filterKey) return false;
        if (!q) return true;
        return `${cm.message} ${cm.authorName} ${cm.authorLogin || ""} ${cm.shortSha}`.toLowerCase().includes(q);
      });

      const rpHead = el("div", "ghx-panel-head");
      rpHead.append(el("h3", "", "Commit Timeline"), el("small", "", `Showing ${filtered.length} of ${commits.length}`));
      rightPanel.append(rpHead);

      const fbar = el("div", "ghx-filter-bar");
      const search = el("input", "filter-input");
      search.type = "search";
      search.placeholder = "Search message, author, or SHA…";
      search.value = query;
      search.oninput = () => {
        query = search.value;
        const pos = search.selectionStart;
        render();
        const next = pane.querySelector(".ghx-filter-bar input");
        if (next) { next.focus(); next.setSelectionRange(pos, pos); }
      };
      fbar.append(search);
      if (filterKey || query) {
        const clr = el("button", "btn btn-outline btn-xs", "Clear");
        clr.type = "button";
        clr.onclick = () => { filterKey = null; query = ""; render(); };
        fbar.append(clr);
      }
      rightPanel.append(fbar);

      if (!filtered.length) {
        const empty = el("div", "empty-inline");
        empty.append(el("span", "", "No matching commits."));
        rightPanel.append(empty);
      } else {
        const tl = el("div", "ghx-timeline");
        for (const cm of filtered) {
          const ev = el("div", "ghx-event");
          ev.style.setProperty("--accent", colorByKey.get(keyOf(cm)) || palette[0]);
          const body = el("div", "ghx-event-body");
          body.append(el("strong", "", cm.message));
          const meta = el("div", "ghx-event-meta");
          meta.append(el("span", "", cm.authorLogin ? `@${cm.authorLogin}` : cm.authorName));
          meta.append(el("span", "", `· ${fmtDate(cm.date)} (${timeAgo(cm.date)})`));
          if (cm.teamMember) meta.append(el("span", "ghr-role-tag ghx-role-tag", "Team"));
          body.append(meta);
          ev.append(body);
          if (cm.url) {
            const sha = el("a", "ghx-sha", `${cm.shortSha} ↗`);
            sha.href = cm.url; sha.target = "_blank"; sha.rel = "noopener noreferrer";
            ev.append(sha);
          } else {
            ev.append(el("span", "ghx-sha", cm.shortSha));
          }
          tl.append(ev);
        }
        rightPanel.append(tl);
      }

      grid.append(leftPanel, rightPanel);
      pane.append(grid);
    }

    async function load(force = false) {
      if (isDemo) { state = demoData; render(); return; }
      if (loaded && !force) return;
      if (!loaded) {
        pane.replaceChildren();
        const sk = el("div", "ws-skeleton-wrap");
        sk.append(el("div", "ws-skel ws-skel-hero"), el("div", "ws-skel ws-skel-card"));
        pane.append(sk);
      } else {
        setNotice("Refreshing GitHub insights…");
        const noticeEl = pane.querySelector(".ghx-notice");
        if (noticeEl) noticeEl.textContent = "Refreshing GitHub insights…";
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
        filterKey = null; query = ""; setNotice("Repository disconnected."); await load(true);
      } catch (err) { setNotice(err.message, true); render(); }
    }
    async function updateCollaborator(action, member, permission, btn) {
      if (isDemo) {
        state.repoAccess.byLogin[member.githubLogin.toLowerCase()] = action === "add-collaborator" ? "invited" : "none";
        setNotice(action === "add-collaborator" ? `Demo: GitHub invite sent to @${member.githubLogin}.` : `Demo: Removed @${member.githubLogin}.`);
        return render();
      }
      if (!user) return setNotice("Please sign in again.", true);
      btn.disabled = true;
      setNotice(action === "add-collaborator" ? `Sending GitHub invite to @${member.githubLogin}…` : `Removing @${member.githubLogin}…`);
      render();
      try {
        const res = await accountApi(`repos?id=${encodeURIComponent(projectId)}`, {
          accountId: user.id, action, targetUserId: member.id, ...(permission ? { permission } : {})
        });
        setNotice(res.message || "Updated GitHub access.");
        await load(true);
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

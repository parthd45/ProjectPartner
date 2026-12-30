const db = require("./db");
const { fail } = require("./supabase-auth");
const { getOwnerGithubToken } = require("./github");

const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const ownerRe = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const nameRe = /^[A-Za-z0-9._-]{1,100}$/;
const VALID_PERMISSIONS = new Set(["pull", "push", "maintain"]);

function parseRepoInput(raw) {
  if (typeof raw !== "string") return null;
  let value = raw.trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) {
    let url;
    try { url = new URL(value); } catch { return null; }
    if (url.hostname.toLowerCase() !== "github.com") return null;
    value = url.pathname.replace(/^\/+/, "");
  }
  const parts = value.split("/").filter(Boolean);
  if (parts.length < 2) return null;
  const owner = parts[0];
  const name = parts[1].replace(/\.git$/i, "");
  if (!ownerRe.test(owner) || !nameRe.test(name) || name === "." || name === "..") return null;
  return { owner, name };
}

async function fetchGithub(url, fetchImpl = fetch, options = {}) {
  const { method = "GET", token, body } = options;
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "ProjectPartner",
    ...(token ? { Authorization: "Bearer " + token } : {}),
    ...(body !== undefined ? { "Content-Type": "application/json" } : (method === "PUT" ? { "Content-Length": "0" } : {}))
  };
  return fetchImpl(url, {
    method,
    redirect: "error",
    signal: AbortSignal.timeout(10000),
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
}

async function resolveOwnerAccess(repo, members, ownerId, query, fetchImpl) {
  const token = await getOwnerGithubToken(ownerId, query);
  const access = { connected: !!token, canManage: false, byLogin: {} };
  if (!token) return access;
  const base = `https://api.github.com/repos/${repo.owner}/${repo.name}`;
  const [collabsRes, invitesRes] = await Promise.all([
    fetchGithub(`${base}/collaborators?per_page=100`, fetchImpl, { token }).catch(() => null),
    fetchGithub(`${base}/invitations?per_page=100`, fetchImpl, { token }).catch(() => null)
  ]);
  if (!collabsRes || !collabsRes.ok) return access;
  access.canManage = true;
  const collabs = await collabsRes.json().catch(() => []);
  const invites = invitesRes?.ok ? await invitesRes.json().catch(() => []) : [];
  const collabSet = new Set((Array.isArray(collabs) ? collabs : []).map(c => String(c?.login || "").toLowerCase()));
  const inviteSet = new Set((Array.isArray(invites) ? invites : []).map(i => String(i?.invitee?.login || "").toLowerCase()));
  for (const m of members) {
    if (!m.githubLogin) continue;
    const key = m.githubLogin.toLowerCase();
    access.byLogin[key] = collabSet.has(key) ? "collaborator" : (inviteSet.has(key) ? "invited" : "none");
  }
  return access;
}

function summarizeCommits(rawCommits, teamByLogin) {
  const list = Array.isArray(rawCommits) ? rawCommits : [];
  const byAuthor = new Map();
  const commits = list.map(item => {
    const sha = typeof item?.sha === "string" ? item.sha : "";
    const login = typeof item?.author?.login === "string" ? item.author.login : null;
    const authorName = item?.commit?.author?.name || login || "Unknown";
    const authorAvatar = typeof item?.author?.avatar_url === "string" ? item.author.avatar_url : null;
    const date = item?.commit?.author?.date || null;
    const fullMsg = typeof item?.commit?.message === "string" ? item.commit.message : "";
    const message = fullMsg.split("\n")[0].slice(0, 180) || "(no commit message)";
    const url = typeof item?.html_url === "string" && item.html_url.startsWith("https://github.com/")
      ? item.html_url : null;
    const member = login ? (teamByLogin.get(login.toLowerCase()) || null) : null;
    const key = login ? login.toLowerCase() : "name:" + authorName.toLowerCase();
    const prev = byAuthor.get(key) || {
      key,
      authorLogin: login,
      authorName,
      authorAvatar,
      commits: 0,
      lastCommitAt: date,
      teamMember: member ? member.username : null
    };
    prev.commits += 1;
    if (date && (!prev.lastCommitAt || Date.parse(date) > Date.parse(prev.lastCommitAt))) {
      prev.lastCommitAt = date;
    }
    byAuthor.set(key, prev);
    return {
      sha,
      shortSha: sha.slice(0, 7),
      message,
      authorName,
      authorLogin: login,
      authorAvatar,
      date,
      url,
      teamMember: member ? member.username : null
    };
  });
  const contributors = Array.from(byAuthor.values()).sort((a, b) => b.commits - a.commits);
  return { commits, contributors };
}

async function repoRequest(user, id, body, { transaction = db.transaction, fetchImpl = fetch } = {}) {
  if (!user) fail(401, "Please sign in.");
  if (typeof id !== "string" || !uuid.test(id)) fail(422, "Choose a project.");
  if (body !== undefined && body?.accountId !== user.id) fail(409, "Account changed. Reload the page.");

  const ctx = await transaction(async query => {
    const [project] = await query(
      `select title, owner_id, completed_at is not null as completed from app_private.projects where id=$1`,
      [id]
    );
    if (!project) fail(404, "Project unavailable.");
    const members = await query(
      `select p.id, p.username, p.id=$2 as owner, g.login as "githubLogin"
       from public.profiles p
       left join app_private.github_accounts g on g.member_id=p.id
       where p.id=$2 or p.id in (
         select applicant_id from app_private.project_requests where project_id=$1 and status='accepted'
       ) order by p.username`,
      [id, project.owner_id]
    );
    const onTeam = members.some(m => m.id === user.id);
    if (!onTeam) fail(403, "Only team members can view repository activity.");
    const owner = project.owner_id === user.id;

    if (body?.action === "disconnect") {
      if (!owner) fail(403, "Only the project owner can disconnect the repository.");
      await query("delete from app_private.project_repositories where project_id=$1", [id]);
      return { done: true, payload: { repo: null, commits: [], contributors: [], totalCommits: 0 } };
    }

    const collabAction = body?.action === "add-collaborator" || body?.action === "remove-collaborator";
    if (body !== undefined && body.action !== "connect" && !collabAction) fail(422, "Unknown repository action.");
    if ((body?.action === "connect" || collabAction) && !owner) {
      fail(403, "Only the project owner can manage repository access.");
    }

    const [repo] = await query(
      `select repo_owner as owner, repo_name as name, repo_id as "repoId", html_url as url,
              default_branch as "defaultBranch", visibility, linked_at as "linkedAt"
       from app_private.project_repositories where project_id=$1`,
      [id]
    );
    return { done: false, project: { title: project.title, owner, completed: project.completed }, members, repo: repo || null };
  });

  if (ctx.done) return ctx.payload;

  if (body?.action === "connect") {
    const parsed = parseRepoInput(body.repoUrl);
    if (!parsed) fail(422, "Enter a valid GitHub repository URL like https://github.com/owner/repo.");
    const res = await fetchGithub(`https://api.github.com/repos/${parsed.owner}/${parsed.name}`, fetchImpl);
    if (res.status === 404) fail(404, "Repository not found or is private. Connect a public GitHub repo for now.");
    if (res.status === 403 || res.status === 429) fail(503, "GitHub rate limit reached. Try again shortly.");
    if (!res.ok) fail(502, "Could not verify the repository on GitHub.");
    const meta = await res.json();
    if (meta.private) fail(422, "Only public repositories are supported in this step.");
    if (!Number.isSafeInteger(meta.id) || meta.id <= 0 || !meta.owner?.login || !meta.name) {
      fail(502, "GitHub returned invalid repository metadata.");
    }
    const saved = {
      owner: String(meta.owner.login),
      name: String(meta.name),
      repoId: meta.id,
      url: String(meta.html_url || `https://github.com/${meta.owner.login}/${meta.name}`),
      defaultBranch: String(meta.default_branch || "main"),
      visibility: "public"
    };
    await transaction(async query => {
      await query(
        `insert into app_private.project_repositories
           (project_id, repo_owner, repo_name, repo_id, html_url, default_branch, visibility, linked_by)
         values ($1,$2,$3,$4,$5,$6,$7,$8)
         on conflict (project_id) do update set
           repo_owner=excluded.repo_owner, repo_name=excluded.repo_name, repo_id=excluded.repo_id,
           html_url=excluded.html_url, default_branch=excluded.default_branch,
           visibility=excluded.visibility, linked_by=excluded.linked_by, linked_at=now()`,
        [id, saved.owner, saved.name, saved.repoId, saved.url, saved.defaultBranch, saved.visibility, user.id]
      );
    });
    return { project: ctx.project, repo: { ...saved, linkedAt: new Date().toISOString() } };
  }

  if (body?.action === "add-collaborator" || body?.action === "remove-collaborator") {
    if (!ctx.repo) fail(422, "Connect a GitHub repository first.");
    const targetId = typeof body.targetUserId === "string" ? body.targetUserId : "";
    const target = ctx.members.find(m => m.id === targetId && !m.owner);
    if (!target) fail(404, "Selected teammate is not an active member of this project.");
    if (!target.githubLogin) fail(422, `@${target.username} has not linked a GitHub account yet.`);

    let ownerToken = null;
    await transaction(async query => { ownerToken = await getOwnerGithubToken(user.id, query); });
    if (!ownerToken) fail(403, "Reconnect GitHub in Profile Settings to grant repository access.");

    const apiUrl = `https://api.github.com/repos/${ctx.repo.owner}/${ctx.repo.name}/collaborators/${encodeURIComponent(target.githubLogin)}`;
    if (body.action === "remove-collaborator") {
      const ghRes = await fetchGithub(apiUrl, fetchImpl, { method: "DELETE", token: ownerToken });
      if (ghRes.status === 401) fail(403, "GitHub access expired. Reconnect GitHub in Settings.");
      if (ghRes.status === 403) fail(403, "Your GitHub account lacks admin permission on this repository.");
      if (!ghRes.ok) fail(502, "Could not remove collaborator on GitHub.");
      return { status: "removed", githubLogin: target.githubLogin, message: `Removed @${target.githubLogin} from repository.` };
    }

    const permission = VALID_PERMISSIONS.has(body.permission) ? body.permission : "push";
    let ghRes = await fetchGithub(apiUrl, fetchImpl, { method: "PUT", token: ownerToken, body: { permission } });
    // Personal user repos reject explicit `permission` on some GitHub setups; retry with default (push) if so.
    if (ghRes.status === 422 && permission === "push") {
      const errData = await ghRes.json().catch(() => ({}));
      const msg = [errData?.message, ...(Array.isArray(errData?.errors) ? errData.errors.map(e => e?.message || e?.code) : [])]
        .filter(Boolean).join(" — ");
      if (!msg || /permission/i.test(msg)) {
        ghRes = await fetchGithub(apiUrl, fetchImpl, { method: "PUT", token: ownerToken });
      } else {
        fail(422, `GitHub: ${msg}`);
      }
    }
    if (ghRes.status === 401) fail(403, "GitHub access expired. Reconnect GitHub in Settings.");
    if (ghRes.status === 403) fail(403, "Your GitHub account lacks admin permission on this repository (or missing repo scope — reconnect in Settings).");
    if (ghRes.status === 404) fail(404, "Repository or GitHub user not found.");
    if (ghRes.status === 422) {
      const errData = await ghRes.json().catch(() => ({}));
      const detail = [errData?.message, ...(Array.isArray(errData?.errors) ? errData.errors.map(e => e?.message || e?.code) : [])]
        .filter(Boolean).join(" — ");
      fail(422, detail ? `GitHub: ${detail}` : "GitHub rejected this collaborator request.");
    }
    if (!ghRes.ok) fail(502, "Could not add collaborator on GitHub.");
    const status = ghRes.status === 204 ? "collaborator" : "invited";
    return {
      status,
      githubLogin: target.githubLogin,
      message: status === "collaborator"
        ? `@${target.githubLogin} is already a collaborator.`
        : `GitHub invitation sent to @${target.githubLogin}.`
    };
  }

  if (!ctx.repo) {
    return { project: ctx.project, repo: null, members: ctx.members, commits: [], contributors: [], totalCommits: 0 };
  }

  let repoAccess = null;
  if (ctx.project.owner) {
    await transaction(async query => {
      repoAccess = await resolveOwnerAccess(ctx.repo, ctx.members, user.id, query, fetchImpl);
    });
  }

  const teamByLogin = new Map(
    ctx.members.filter(m => m.githubLogin).map(m => [m.githubLogin.toLowerCase(), m])
  );
  const res = await fetchGithub(
    `https://api.github.com/repos/${ctx.repo.owner}/${ctx.repo.name}/commits?per_page=30`,
    fetchImpl
  );
  if (res.status === 404) {
    return {
      project: ctx.project, repo: ctx.repo, members: ctx.members, repoAccess, commits: [], contributors: [], totalCommits: 0,
      error: "Repository could not be found (it may have been renamed, deleted, or made private)."
    };
  }
  if (res.status === 403 || res.status === 429) {
    return {
      project: ctx.project, repo: ctx.repo, members: ctx.members, repoAccess, commits: [], contributors: [], totalCommits: 0,
      error: "GitHub API rate limit reached. Try refreshing in a few minutes."
    };
  }
  if (!res.ok) {
    return {
      project: ctx.project, repo: ctx.repo, members: ctx.members, repoAccess, commits: [], contributors: [], totalCommits: 0,
      error: "Could not load commits from GitHub right now."
    };
  }
  const rawCommits = await res.json();
  const { commits, contributors } = summarizeCommits(rawCommits, teamByLogin);
  return { project: ctx.project, repo: ctx.repo, members: ctx.members, repoAccess, commits, contributors, totalCommits: commits.length };
}

module.exports = { parseRepoInput, summarizeCommits, repoRequest };

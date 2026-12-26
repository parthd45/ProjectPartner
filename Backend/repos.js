const db = require("./db");
const { fail } = require("./supabase-auth");

const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const ownerRe = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const nameRe = /^[A-Za-z0-9._-]{1,100}$/;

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

async function fetchGithub(url, fetchImpl = fetch) {
  const response = await fetchImpl(url, {
    redirect: "error",
    signal: AbortSignal.timeout(10000),
    headers: { Accept: "application/vnd.github+json", "User-Agent": "ProjectPartner" }
  });
  return response;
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

    if (body !== undefined && body.action !== "connect") fail(422, "Unknown repository action.");
    if (body?.action === "connect" && !owner) fail(403, "Only the project owner can connect a repository.");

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

  if (!ctx.repo) {
    return { project: ctx.project, repo: null, commits: [], contributors: [], totalCommits: 0 };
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
      project: ctx.project, repo: ctx.repo, commits: [], contributors: [], totalCommits: 0,
      error: "Repository could not be found (it may have been renamed, deleted, or made private)."
    };
  }
  if (res.status === 403 || res.status === 429) {
    return {
      project: ctx.project, repo: ctx.repo, commits: [], contributors: [], totalCommits: 0,
      error: "GitHub API rate limit reached. Try refreshing in a few minutes."
    };
  }
  if (!res.ok) {
    return {
      project: ctx.project, repo: ctx.repo, commits: [], contributors: [], totalCommits: 0,
      error: "Could not load commits from GitHub right now."
    };
  }
  const rawCommits = await res.json();
  const { commits, contributors } = summarizeCommits(rawCommits, teamByLogin);
  return { project: ctx.project, repo: ctx.repo, commits, contributors, totalCommits: commits.length };
}

module.exports = { parseRepoInput, summarizeCommits, repoRequest };

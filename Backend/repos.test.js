const test = require("node:test");
const assert = require("node:assert/strict");
const { parseRepoInput, summarizeCommits, repoRequest } = require("./repos");
const { encryptToken } = require("./github");

const projectId = "11111111-1111-4111-8111-111111111111";
const ownerId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const memberId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const outsiderId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

test("parseRepoInput accepts valid GitHub URLs and rejects invalid hosts", () => {
  assert.deepEqual(parseRepoInput("https://github.com/parthd45/ProjectPartner"), { owner: "parthd45", name: "ProjectPartner" });
  assert.deepEqual(parseRepoInput("https://github.com/parthd45/ProjectPartner.git"), { owner: "parthd45", name: "ProjectPartner" });
  assert.deepEqual(parseRepoInput("parthd45/ProjectPartner"), { owner: "parthd45", name: "ProjectPartner" });
  assert.equal(parseRepoInput("https://gitlab.com/parthd45/ProjectPartner"), null);
  assert.equal(parseRepoInput("not-a-repo"), null);
  assert.equal(parseRepoInput(""), null);
});

test("summarizeCommits groups commits and tags verified team members", () => {
  const team = new Map([["harsh27d", { username: "harsh27d" }]]);
  const raw = [
    { sha: "1234567890abcdef", html_url: "https://github.com/a/b/commit/1", author: { login: "harsh27d", avatar_url: "https://avatars.githubusercontent.com/u/1" }, commit: { message: "Add settings UI\nDetails", author: { name: "Harsh", date: "2026-12-26T10:00:00Z" } } },
    { sha: "abcdef1234567890", html_url: "https://github.com/a/b/commit/2", author: { login: "harsh27d", avatar_url: "https://avatars.githubusercontent.com/u/1" }, commit: { message: "Fix CSS gap", author: { name: "Harsh", date: "2026-12-26T11:00:00Z" } } },
    { sha: "9999999999999999", html_url: "https://github.com/a/b/commit/3", author: { login: "otherdev", avatar_url: "https://avatars.githubusercontent.com/u/2" }, commit: { message: "Docs", author: { name: "Other", date: "2026-12-26T09:00:00Z" } } }
  ];
  const { commits, contributors } = summarizeCommits(raw, team);
  assert.equal(commits.length, 3);
  assert.equal(commits[0].shortSha, "1234567");
  assert.equal(commits[0].message, "Add settings UI");
  assert.equal(commits[0].teamMember, "harsh27d");
  assert.equal(commits[2].teamMember, null);
  assert.equal(contributors[0].authorLogin, "harsh27d");
  assert.equal(contributors[0].commits, 2);
  assert.equal(contributors[1].commits, 1);
});

function makeFakeDb(savedRepo = null, ownerToken = null) {
  let repo = savedRepo;
  const transaction = async fn => fn(async (sql, params) => {
    if (sql.includes("from app_private.projects")) return [{ title: "Demo", owner_id: ownerId, completed: false }];
    if (sql.includes("from public.profiles")) return [
      { id: ownerId, username: "parth", owner: true, githubLogin: "parthd45" },
      { id: memberId, username: "harsh", owner: false, githubLogin: "harsh27d" }
    ];
    if (sql.includes("select access_token_enc as enc from app_private.github_accounts")) {
      return ownerToken ? [{ enc: encryptToken(ownerToken) }] : [];
    }
    if (sql.startsWith("delete from app_private.project_repositories")) { repo = null; return []; }
    if (sql.startsWith("insert into app_private.project_repositories")) {
      repo = { owner: params[1], name: params[2], repoId: params[3], url: params[4], defaultBranch: params[5], visibility: params[6], linkedAt: "2026-12-26T12:00:00Z" };
      return [];
    }
    if (sql.includes("from app_private.project_repositories")) return repo ? [repo] : [];
    return [];
  });
  return { transaction, getRepo: () => repo };
}

test("repoRequest enforces auth, team read access, and owner-only connect/disconnect", async () => {
  const fake = makeFakeDb();
  await assert.rejects(() => repoRequest(null, projectId, undefined, { transaction: fake.transaction }), { httpStatus: 401 });
  await assert.rejects(() => repoRequest({ id: outsiderId }, projectId, undefined, { transaction: fake.transaction }), { httpStatus: 403 });
  await assert.rejects(() => repoRequest({ id: memberId }, projectId, { accountId: memberId, action: "connect", repoUrl: "parthd45/ProjectPartner" }, { transaction: fake.transaction }), { httpStatus: 403 });
  await assert.rejects(() => repoRequest({ id: memberId }, projectId, { accountId: memberId, action: "disconnect" }, { transaction: fake.transaction }), { httpStatus: 403 });

  const fetchImpl = async url => {
    if (url.endsWith("/commits?per_page=30")) {
      return new Response(JSON.stringify([
        { sha: "abc1234def", html_url: "https://github.com/parthd45/ProjectPartner/commit/abc", author: { login: "harsh27d" }, commit: { message: "Init", author: { name: "Harsh", date: "2026-12-26T12:00:00Z" } } }
      ]), { status: 200 });
    }
    return new Response(JSON.stringify({ id: 42, name: "ProjectPartner", owner: { login: "parthd45" }, html_url: "https://github.com/parthd45/ProjectPartner", default_branch: "main", private: false }), { status: 200 });
  };

  const connected = await repoRequest({ id: ownerId }, projectId, { accountId: ownerId, action: "connect", repoUrl: "https://github.com/parthd45/ProjectPartner" }, { transaction: fake.transaction, fetchImpl });
  assert.equal(connected.repo.repoId, 42);

  const read = await repoRequest({ id: memberId }, projectId, undefined, { transaction: fake.transaction, fetchImpl });
  assert.equal(read.totalCommits, 1);
  assert.equal(read.contributors[0].teamMember, "harsh");

  const disconnected = await repoRequest({ id: ownerId }, projectId, { accountId: ownerId, action: "disconnect" }, { transaction: fake.transaction });
  assert.equal(disconnected.repo, null);
  assert.equal(fake.getRepo(), null);
});

test("owner can invite and remove accepted GitHub-linked teammates", async () => {
  process.env.GITHUB_CLIENT_SECRET = "test-secret";
  const linked = { owner: "parthd45", name: "ProjectPartner", repoId: 42, url: "https://github.com/parthd45/ProjectPartner", defaultBranch: "main", visibility: "public" };
  const noTok = makeFakeDb(linked, null);
  await assert.rejects(() => repoRequest({ id: memberId }, projectId, { accountId: memberId, action: "add-collaborator", targetUserId: memberId }, { transaction: noTok.transaction }), { httpStatus: 403 });
  await assert.rejects(() => repoRequest({ id: ownerId }, projectId, { accountId: ownerId, action: "add-collaborator", targetUserId: memberId }, { transaction: noTok.transaction }), { httpStatus: 403 });

  const withTok = makeFakeDb(linked, "gho_owner_secret");
  const fetchImpl = async (url, opts = {}) => {
    assert.equal(opts.headers?.Authorization, "Bearer gho_owner_secret");
    if (opts.method === "PUT") {
      assert.equal(url, "https://api.github.com/repos/parthd45/ProjectPartner/collaborators/harsh27d");
      return new Response("", { status: 201 });
    }
    if (opts.method === "DELETE") {
      return new Response(null, { status: 204 });
    }
    return new Response("[]", { status: 200 });
  };
  const added = await repoRequest({ id: ownerId }, projectId, { accountId: ownerId, action: "add-collaborator", targetUserId: memberId, permission: "push" }, { transaction: withTok.transaction, fetchImpl });
  assert.equal(added.status, "invited");
  assert.equal(added.githubLogin, "harsh27d");

  const removed = await repoRequest({ id: ownerId }, projectId, { accountId: ownerId, action: "remove-collaborator", targetUserId: memberId }, { transaction: withTok.transaction, fetchImpl });
  assert.equal(removed.status, "removed");

  // Retry without permission body when GitHub rejects explicit permission on a user-owned repo
  let putCalls = 0;
  const retryFetch = async (url, opts = {}) => {
    if (opts.method === "PUT") {
      putCalls += 1;
      if (putCalls === 1) return new Response(JSON.stringify({ message: "Validation Failed", errors: [{ message: "Cannot specify permission on user-owned repo" }] }), { status: 422 });
      assert.equal(opts.body, undefined);
      assert.equal(opts.headers?.["Content-Length"], "0");
      return new Response(JSON.stringify({ id: 99 }), { status: 201 });
    }
    return new Response("[]", { status: 200 });
  };
  const retried = await repoRequest({ id: ownerId }, projectId, { accountId: ownerId, action: "add-collaborator", targetUserId: memberId, permission: "push" }, { transaction: withTok.transaction, fetchImpl: retryFetch });
  assert.equal(retried.status, "invited");
  assert.equal(putCalls, 2);
});

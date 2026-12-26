const test = require("node:test");
const assert = require("node:assert/strict");

let signedIn = false;
require.cache[require.resolve("./auth")] = { exports: async action => {
  assert.equal(action, "session");
  return { user: signedIn ? { id: "owner" } : null };
} };
require.cache[require.resolve("./db")] = { exports: async (sql, params) => {
  assert.equal(params[0], "owner");
  if (sql.includes("from public.profiles")) return [{ id: "owner" }];
  if (sql.includes("insert into app_private.projects")) return [{ id: "created" }];
  if (sql.includes("from app_private.projects")) return [{ id: "created", owned: true }];
  if (sql.includes("from app_private.project_requests")) return [];
  throw new Error("Unexpected query");
} };
const handler = require("./server");

async function request(body, site = "same-origin", url = "/api/projects") {
  const req = {
    method: body ? "POST" : "GET", url, socket: {}, body,
    headers: { "content-type": "application/json", "x-projectpartner": "1", "sec-fetch-site": site }
  };
  const res = {
    setHeader() {},
    writeHead(status) { this.status = status; },
    end(json) { this.data = JSON.parse(json); }
  };
  await handler(req, res);
  return res;
}

test("project routes require a session and publish as the current owner", async () => {
  const body = { action: "create", accountId: "owner", owner: "other", category: "Academic", title: "Planner" };
  assert.equal((await request()).status, 401);
  assert.equal((await request(body)).status, 401);
  signedIn = true;
  assert.equal((await request(body, "cross-site")).status, 403);
  assert.equal((await request({ ...body, accountId: "other" })).status, 409);
  assert.deepEqual((await request(body)).data, { ok: true, id: "created" });
  assert.deepEqual((await request()).data, { ok: true, projects: [{ id: "created", owned: true }], incoming: [] });
});

test("board API checks session and cross-site headers before reading or creating tasks", async () => {
  signedIn = false;
  const url = "/api/board?id=" + require("node:crypto").randomUUID();
  const body = { action: "create", accountId: "owner", priority: "Medium", title: "Write notes" };
  assert.equal((await request(null, undefined, url)).status, 401);
  signedIn = true;
  assert.equal((await request(body, "cross-site", url)).status, 403);
  require("./db").transaction = work => work(async (sql, params) => {
    if (sql.includes("from app_private.projects")) return [{ owner_id: "owner", title: "Planner", completed: false }];
    if (sql.includes("from public.profiles")) return [{ id: "owner", username: "alex" }];
    if (sql.includes("from app_private.project_tasks")) return [];
    assert.match(sql, /insert into app_private.project_tasks/);
    assert.equal(params[1], "owner");
    return [{ id: "saved" }];
  });
  assert.equal((await request(null, undefined, url)).data.title, "Planner");
  assert.deepEqual((await request(body, undefined, url)).data, { ok: true, id: "saved" });
});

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

async function request(body, site = "same-origin") {
  const req = {
    method: body ? "POST" : "GET", url: "/api/projects", socket: {}, body,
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

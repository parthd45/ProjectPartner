const test = require("node:test");
const assert = require("node:assert/strict");
let limited = false;
let checks = 0;
const query = async (sql, params) => {
  if (sql.includes("rate_limits")) return limited ? [] : [{ hits: 1 }];
  assert.match(sql, /lower\(username\)=\$1 and id<>\$2/);
  assert.equal(params[1], "me");
  checks++;
  return [{ available: params[0] !== "alex" }];
};
require.cache[require.resolve("./db")] = { exports: query };
const auth = require("./supabase-auth");
auth.session = async cookies => ({ user: cookies.pp_access ? { id: "me" } : null });
const handler = require("./server");

async function request(username, cookie = "pp_access=test", accountId = "me") {
  const req = {
    method: "POST", url: "/api/username-availability", socket: {},
    body: { username, accountId },
    headers: { cookie, "content-type": "application/json", "x-projectpartner": "1" }
  };
  const res = {
    setHeader() {},
    writeHead(status) { this.status = status; },
    end(json) { this.data = JSON.parse(json); }
  };
  await handler(req, res);
  return res;
}

test("only the signed-in user can check a valid username", async () => {
  assert.equal((await request("alex", "")).status, 401);
  assert.equal((await request("alex", "pp_access=test", "other")).status, 409);
  for (const invalid of ["ab", "a b", "a".repeat(31), null, ["alex"]])
    assert.equal((await request(invalid)).status, 422);
  assert.equal(checks, 0);
});

test("availability is case-insensitive, rate limited and returns no user details", async () => {
  assert.deepEqual((await request("Alex")).data, { ok: true, username: "alex", available: false });
  assert.deepEqual((await request("Dev_42")).data, { ok: true, username: "dev_42", available: true });
  limited = true;
  assert.equal((await request("other")).status, 429);
  assert.equal(checks, 2);
});

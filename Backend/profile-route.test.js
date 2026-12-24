const test = require("node:test");
const assert = require("node:assert/strict");

// Exercise the full route with a signed-in test account and no external services.
const id = "member";
const catalog = { skills: ["React"], categories: ["Web Development"] };
let saved;
const query = async sql => {
  if (sql.includes("from public.profiles")) return [{ name: "Alex", complete: false }];
  if (sql.includes("from public.skills")) return [catalog];
  if (sql.includes("from auth.users")) return [{ email: "alex@example.org" }];
  throw new Error("Unexpected query");
};
query.transaction = work => work(async (sql, params) => {
  if (sql.startsWith("update public.profiles")) saved = params.slice(0, 3);
});
require.cache[require.resolve("./db")] = { exports: query };
require.cache[require.resolve("./auth")] = { exports: async () => ({ user: { id } }) };
const handler = require("./server");

async function profile(body) {
  const req = {
    method: body ? "POST" : "GET", url: "/api/profile", socket: {}, body,
    headers: { "content-type": "application/json", "x-projectpartner": "1" }
  };
  const res = {
    setHeader() {},
    writeHead(status) { this.status = status; },
    end(json) { this.data = JSON.parse(json); }
  };
  await handler(req, res);
  return res;
}

test("profile POST validates and saves the submitted fields after authentication", async () => {
  const setup = await profile();
  assert.equal(setup.status, 200);
  const body = {
    accountId: id, name: "Alex Chen", username: "Alex_01", headline: "Developer",
    bio: "Building tools", github: "https://github.com/alex", open: true,
    skills: [{ name: "React", level: "Expert" }], interests: ["Web Development"],
    experience: "Expert", availability: setup.data.catalog.hours[0]
  };
  const invalid = await profile({ ...body, linkedin: body.github });
  assert.equal(invalid.status, 422);
  assert.match(invalid.data.error, /LinkedIn/);
  assert.equal(saved, undefined);

  const valid = await profile(JSON.stringify(body));
  assert.equal(valid.status, 200);
  assert.equal(valid.data.ok, true);
  assert.deepEqual(saved, [id, "Alex Chen", "alex_01"]);
});

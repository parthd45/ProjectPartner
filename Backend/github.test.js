const test = require("node:test");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { githubSettings, finishGithub, decryptToken } = require("./github");

Object.assign(process.env, { GITHUB_CLIENT_ID: "test-client", GITHUB_CLIENT_SECRET: "test-secret",
  APP_ORIGIN: "https://app.example.com", NODE_ENV: "production" });
const origin = () => process.env.APP_ORIGIN;
const user = { id: "test-member" };
const connect = { action: "connect", accountId: user.id };
async function start() {
  let cookie;
  const { url } = await githubSettings(user, connect, origin, value => { cookie = value; });
  const target = new URL(url);
  assert.equal(target.origin, "https://github.com");
  assert.equal(target.searchParams.get("redirect_uri"), origin() + "/api/auth/github/callback");
  assert.equal(target.searchParams.get("code_challenge"), createHash("sha256")
    .update(cookie.split(".")[1]).digest("base64url"));
  assert.equal(target.searchParams.get("code_challenge_method"), "S256");
  assert.equal(target.searchParams.get("scope"), "repo");
  assert.ok(!url.includes("test-secret"));
  return { cookie, params: new URLSearchParams({ code: "sample", state: target.searchParams.get("state") }) };
}

test("linking requires the original account, state, browser proof and a fresh code", async t => {
  const fetch = t.mock.method(globalThis, "fetch", () => assert.fail("Unexpected exchange"));
  await assert.rejects(githubSettings(null), { httpStatus: 401 });
  await assert.rejects(githubSettings(user, { ...connect, accountId: "other" }), { httpStatus: 409 });
  const { params, cookie } = await start();
  assert.equal(await finishGithub(user, params, "", origin), "expired");
  assert.equal(await finishGithub({ id: "other" }, params, cookie, origin), "expired");
  assert.equal(await finishGithub(user, params, (await start()).cookie, origin), "expired");
  const now = Date.now();
  t.mock.method(Date, "now", () => now + 601000);
  assert.equal(await finishGithub(user, params, cookie, origin), "expired");
  assert.equal(fetch.mock.calls.length, 0);
});

test("verified identity comes from GitHub and conflicts never overwrite an account", async t => {
  const { params, cookie } = await start();
  params.delete("code");
  assert.equal(await finishGithub(user, params, cookie, origin), "cancelled");
  params.set("code", "code");
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url === "https://github.com/login/oauth/access_token") {
      assert.equal(options.body.get("code_verifier"), cookie.split(".")[1]);
      return Response.json({ access_token: "mock-token", scope: "repo" });
    }
    assert.equal(url, "https://api.github.com/user");
    assert.equal(options.headers.Authorization, "Bearer mock-token");
    return Response.json({ login: "alex", id: 42 });
  });
  const query = async (sql, args) => {
    assert.equal(args[0], user.id);
    assert.equal(args[1], 42);
    assert.equal(args[2], "alex");
    assert.equal(decryptToken(args[3]), "mock-token");
    assert.equal(args[4], "repo");
    return [{ member_id: user.id }];
  };
  assert.equal(await finishGithub(user, params, cookie, origin, query), "linked");
  assert.equal(await finishGithub(user, params, cookie, origin, async () => []), "conflict");
  const duplicate = async () => { throw Object.assign(new Error(), { code: "23505" }); };
  assert.equal(await finishGithub(user, params, cookie, origin, duplicate), "conflict");
});

test("HTTP route preserves refresh cookies and clears the GitHub proof on return", async () => {
  require.cache[require.resolve("./auth")] = { exports: async action => {
    assert.equal(action, "session");
    return { user, session: { access_token: "access", refresh_token: "refresh", expires_in: 60 } };
  } };
  const handler = require("./server");
  const { ServerResponse } = require("node:http");
  async function send(url, body, cookie = "") {
    const req = { url, method: body ? "POST" : "GET", body, socket: { encrypted: true },
      headers: { cookie, "content-type": "application/json", "x-projectpartner": "1" } };
    const res = new ServerResponse(req);
    res.writeHead = function(status, values) { this.statusCode = status; this.values = values; };
    res.end = data => { if (data) res.data = JSON.parse(data); };
    await handler(req, res);
    return res;
  }
  const result = await send("/api/github", connect);
  const cookies = result.getHeader("Set-Cookie");
  assert.ok(cookies.some(c => c.startsWith("pp_refresh=")));
  const proof = cookies.find(c => c.startsWith("pp_github="));
  assert.match(proof, /HttpOnly.*SameSite=Lax.*Secure/);
  const state = new URL(result.data.url).searchParams.get("state");
  const callback = await send("/api/auth/github/callback?error=access_denied&state=" + state,
    undefined, proof.split(";")[0]);
  assert.equal(callback.values.Location, "/settings.html?github=cancelled");
  assert.ok(callback.getHeader("Set-Cookie").some(c => /pp_github=.*Max-Age=0/.test(c)));
});

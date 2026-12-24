const test = require("node:test");
const assert = require("node:assert/strict");

// Isolate the handler from local credentials and the real rate-limit database.
Object.assign(process.env, {
  NODE_ENV: "production",
  APP_ORIGIN: "https://app.example.com",
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  SUPABASE_SECRET_KEY: "sb_secret_test",
  BREVO_API_KEY: "test",
  BREVO_SENDER_EMAIL: "noreply@example.com"
});
let limited = false;
require.cache[require.resolve("./db")] = { exports: async () => limited ? [] : [{ hits: 1 }] };
const handler = require("./server");
const email = "member@example.com";
const token = "a".repeat(56);
const password = "example-password";

async function post(action, body, site = "same-origin") {
  const req = {
    method: "POST", url: "/api/" + action, body, socket: { remoteAddress: "127.0.0.1" },
    headers: {
      "content-type": "application/json", "x-projectpartner": "1", "sec-fetch-site": site,
      host: "untrusted.example", cookie: "pp_access=unrelated"
    }
  };
  const headers = {};
  const res = {
    setHeader(key, value) { headers[key] = value; },
    writeHead(status) { this.status = status; },
    end(json) { this.json = JSON.parse(json); }
  };
  await handler(req, res);
  assert.equal(headers["Cache-Control"], "no-store");
  return { status: res.status, json: res.json, cookies: headers["Set-Cookie"] };
}

function mockRequests(t, replies) {
  const calls = [];
  t.mock.method(global, "fetch", async (url, options) => {
    calls.push({ url: String(url), ...options, body: JSON.parse(options.body) });
    const [status, body] = replies.shift();
    return status === 204 ? new Response(null, { status }) : Response.json(body, { status });
  });
  return calls;
}

test("only the email contains the recovery link, using the configured app origin", async t => {
  const calls = mockRequests(t, [
    [200, { email, verification_type: "recovery", hashed_token: token }],
    [201, {}], [404, { code: "user_not_found" }]
  ]);
  const result = await post("forgot-password", { email: " MEMBER@example.com " });
  assert.deepEqual(result, { status: 200, json: { ok: true }, cookies: undefined });
  assert.equal(calls[0].headers.apikey, "sb_secret_test");
  assert.equal(calls[0].url, "https://example.supabase.co/auth/v1/admin/generate_link");
  assert.deepEqual(calls[0].body, { email, type: "recovery" });
  assert.equal(calls[1].url, "https://api.brevo.com/v3/smtp/email");
  assert.deepEqual(calls[1].body.to, [{ email }]);
  assert.ok(calls[1].body.textContent.includes("https://app.example.com/reset-password.html#token=" + token));
  assert.deepEqual(await post("forgot-password", { email: "unknown@example.com" }), result);
  assert.equal(calls.length, 3);
});

test("reset uses the recovery session, clears cookies and rejects a used link", async t => {
  const calls = mockRequests(t, [
    [200, { access_token: "recovery-session" }], [200, { id: "member" }],
    [204], [403, { code: "otp_expired" }]
  ]);
  const result = await post("reset-password", { token, password, id: "other", email: "other@example.com" });
  assert.equal(result.status, 200);
  assert.deepEqual(result.json, { ok: true });
  assert.equal(result.cookies.length, 4);
  for (const cookie of result.cookies) assert.match(cookie, /Max-Age=0; Secure/);
  assert.deepEqual(calls[0].body, { token_hash: token, type: "recovery" });
  assert.equal(calls[0].headers.Authorization, undefined);
  assert.equal(calls[1].method, "PUT");
  assert.equal(calls[1].url, "https://example.supabase.co/auth/v1/user");
  assert.deepEqual(calls[1].body, { password });
  assert.equal(calls[1].headers.Authorization, "Bearer recovery-session");
  assert.equal(calls[1].headers.apikey, "sb_publishable_test");
  assert.match(calls[2].url, /logout\?scope=global$/);
  assert.equal((await post("reset-password", { token, password })).status, 400);
  assert.equal(calls.length, 4);
});

test("failed password change cleans up only the temporary session", async t => {
  const calls = mockRequests(t, [
    [200, { access_token: "temporary" }], [422, { code: "same_password" }], [204]
  ]);
  const result = await post("reset-password", { token, password });
  assert.equal(result.status, 422);
  assert.equal(result.cookies, undefined);
  assert.match(calls[2].url, /logout\?scope=local$/);
});

test("validation, cross-site protection and rate limits run before token use", async t => {
  const calls = mockRequests(t, []);
  assert.equal((await post("forgot-password", { email: "invalid" })).status, 400);
  assert.equal((await post("reset-password", { token, password }, "cross-site")).status, 403);
  assert.equal((await post("reset-password", { token, password: "short" })).status, 400);
  assert.equal((await post("reset-password", { token: "bad", password })).status, 400);
  limited = true;
  t.after(() => { limited = false; });
  assert.equal((await post("forgot-password", { email })).status, 429);
  assert.equal((await post("reset-password", { token, password })).status, 429);
  assert.equal(calls.length, 0);
});

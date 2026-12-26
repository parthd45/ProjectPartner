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
let account;
require.cache[require.resolve("./db")] = {
  exports: async (sql, params) => {
    if (sql.includes("from auth.users")) return account?.id === params[0] ? [account] : [];
    return limited ? [] : [{ hits: 1 }];
  }
};
const handler = require("./server");
const email = "member@example.com";
const token = "a".repeat(56);
const password = "example-password";

function post(action, body, site) {
  return api("POST", action, body, site);
}

async function api(method, action, body, site = "same-origin", cookie = "pp_access=unrelated") {
  const req = {
    method, url: "/api/" + action, body, socket: { remoteAddress: "127.0.0.1" },
    headers: {
      "content-type": "application/json", "x-projectpartner": "1", "sec-fetch-site": site,
      host: "untrusted.example", cookie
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
    calls.push({ url: String(url), ...options, body: options.body && JSON.parse(options.body) });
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

const user = { id: "member", email, user_metadata: { full_name: "Member" } };
const credentials = { currentPassword: "old-password", password, email: "other@example.com" };
const fresh = { access_token: "new", refresh_token: "refresh", expires_in: 3600, user };

test("password status refreshes a session and exposes only the public user and flag", async t => {
  account = { id: user.id, email, has_password: false };
  const calls = mockRequests(t, [[200, fresh], [200, user]]);
  const result = await api("GET", "password-status", undefined, "same-origin", "pp_refresh=old");
  assert.deepEqual(result.json.user, { id: user.id, full_name: "Member", hasPassword: false });
  assert.match(result.cookies[0], /^pp_access=new;/);
  assert.deepEqual(calls[0].body, { refresh_token: "old" });
  account.has_password = true;
  assert.equal((await api("GET", "password-status")).json.user.hasPassword, true);
});

test("password setup sends a link only to the authenticated account", async t => {
  account = { id: user.id, email, has_password: false };
  const calls = mockRequests(t, [
    [200, user], [200, { id: user.id, email, verification_type: "recovery", hashed_token: token }],
    [201, {}], [200, user]
  ]);
  const result = await post("set-password", credentials);
  assert.deepEqual(result, { status: 200, json: { ok: true }, cookies: undefined });
  assert.deepEqual(calls[1].body, { type: "recovery", email });
  assert.deepEqual(calls[2].body.to, [{ email }]);
  assert.equal((await post("change-password", credentials)).status, 409);
  assert.equal(calls.length, 4);
});

test("changing a password reauthenticates and updates the same user", async t => {
  account = { id: user.id, email, has_password: true };
  const calls = mockRequests(t, [[200, user], [200, fresh], [200, user], [204]]);
  const result = await post("change-password", credentials);
  assert.deepEqual(result.json, { ok: true });
  assert.equal(result.cookies.length, 4);
  for (const cookie of result.cookies) assert.match(cookie, /Max-Age=0/);
  assert.deepEqual(calls[1].body, { email, password: credentials.currentPassword });
  assert.equal(calls[2].method, "PUT");
  assert.deepEqual(calls[2].body, { password, current_password: credentials.currentPassword });
  assert.equal(calls[2].headers.Authorization, "Bearer new");
  assert.match(calls[3].url, /logout\?scope=global$/);
});

test("wrong password and mismatched identities cannot update an account", async t => {
  account = { id: user.id, email, has_password: true };
  const calls = mockRequests(t, [
    [200, user], [400, {}], [200, user], [200, { ...fresh, user: { id: "other" } }], [204]
  ]);
  assert.equal((await post("change-password", credentials)).status, 401);
  assert.equal((await post("change-password", credentials)).status, 403);
  assert.equal(calls.some(call => call.method === "PUT"), false);
  assert.match(calls[4].url, /logout\?scope=local$/);
});

test("password management requires a valid session, correct action and valid fields", async t => {
  account = { id: user.id, email, has_password: true };
  const calls = mockRequests(t, [[401, {}], [200, user], [200, user], [200, user]]);
  assert.equal((await api("GET", "password-status", undefined, "same-origin", "")).status, 401);
  assert.equal((await post("change-password", credentials)).status, 401);
  assert.equal((await post("set-password", {})).status, 409);
  assert.equal((await post("change-password", { password })).status, 400);
  assert.equal((await post("change-password", { password, currentPassword: password })).status, 400);
  assert.equal((await post("change-password", credentials, "cross-site")).status, 403);
  assert.equal((await api("GET", "set-password")).status, 404);
  assert.equal(calls.length, 4);
});

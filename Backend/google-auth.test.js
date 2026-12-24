const test = require("node:test");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const handler = require("./server");
const { createAccount } = require("./supabase-auth");

Object.assign(process.env, {
  NODE_ENV: "production",
  APP_ORIGIN: "https://app.example.com",
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  SUPABASE_SECRET_KEY: "sb_secret_test"
});

const start = "/api/auth/google";
const callback = start + "/callback";

async function get(url, cookie = "") {
  const headers = {};
  const res = {
    setHeader(key, value) { headers[key] = value; },
    writeHead(status, values) {
      assert.equal(status, 303);
      Object.assign(headers, values);
    },
    end(body) { assert.equal(body, undefined); }
  };
  await handler({ url, method: "GET", headers: { cookie, host: "untrusted.example" }, socket: {} }, res);
  assert.equal(headers["Cache-Control"], "no-store");
  assert.equal(headers["Referrer-Policy"], "no-referrer");
  return { location: headers.Location, cookies: headers["Set-Cookie"] };
}

test("Google redirects use the configured origin and bind the exchange to this browser", async t => {
  const { location, cookies } = await get(start);
  const url = new URL(location);
  assert.equal(url.origin + url.pathname, "https://example.supabase.co/auth/v1/authorize");
  assert.equal(url.searchParams.get("provider"), "google");
  assert.equal(url.searchParams.get("redirect_to"), process.env.APP_ORIGIN + callback);
  assert.match(cookies, /HttpOnly; Path=\/; SameSite=Lax; Max-Age=600; Secure/);
  const cookie = cookies.split(";")[0];
  const verifier = cookie.split("=")[1];
  assert.equal(url.searchParams.get("code_challenge_method"), "s256");
  assert.equal(url.searchParams.get("code_challenge"),
    createHash("sha256").update(verifier).digest("base64url"));
  assert.ok(!location.includes(verifier));
  assert.notEqual((await get(start)).cookies, cookies);

  const exchange = t.mock.method(global, "fetch", async () => Response.json({
    access_token: "access", refresh_token: "refresh", expires_in: 3600, user: { id: "user" }
  }));
  const result = await get(callback + "?code=abc", cookie);
  assert.equal(result.location, "/dashboard.html");
  const [endpoint, options] = exchange.mock.calls[0].arguments;
  assert.equal(endpoint.href, "https://example.supabase.co/auth/v1/token?grant_type=pkce");
  assert.equal(options.headers.apikey, "sb_publishable_test");
  assert.deepEqual(JSON.parse(options.body), { auth_code: "abc", code_verifier: verifier });
  assert.match(result.cookies[0], /^pp_access=access; HttpOnly;.*Max-Age=3600; Secure/);
  assert.match(result.cookies[1], /^pp_refresh=refresh; HttpOnly;.*Secure/);
  assert.match(result.cookies[2], /^pp_proof=;.*Max-Age=0/);
  assert.match(result.cookies[3], /^pp_google_pkce=;.*Max-Age=0/);
});

test("invalid callbacks clear only the verifier and never reflect error details", async t => {
  const cookie = (await get(start)).cookies.split(";")[0];
  const exchange = t.mock.method(global, "fetch", async () => Response.json({}, { status: 400 }));
  for (const [query, value] of [
    ["?error=access_denied&error_description=private", cookie],
    ["?code=abc", ""], ["?code=a&code=b", cookie], ["", cookie],
    ["?code=expired", cookie]
  ]) {
    const result = await get(callback + query, value);
    assert.equal(result.location, "/login.html?error=google");
    assert.match(result.cookies, /^pp_google_pkce=;.*Max-Age=0/);
  }
  assert.equal(exchange.mock.callCount(), 1);
});

test("verified email signup supplies the server-controlled marker", async t => {
  const admin = t.mock.method(global, "fetch", async () => Response.json({ id: "user" }));
  await createAccount("member@example.com", "Example Member", "test-only");
  const [, options] = admin.mock.calls[0].arguments;
  assert.equal(options.headers.apikey, "sb_secret_test");
  assert.deepEqual(JSON.parse(options.body).app_metadata, { brevo_verified: true });
});

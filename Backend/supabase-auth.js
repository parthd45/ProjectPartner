// All Auth requests stay on the server. Only account creation uses the secret key.
async function request(path, { body, token, admin = false } = {}) {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/$/, "");
  const key = admin ? process.env.SUPABASE_SECRET_KEY : process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url) ||
      !key?.startsWith(admin ? "sb_secret_" : "sb_publishable_")) {
    throw new Error("Missing Supabase configuration");
  }
  const headers = { apikey: key, "Content-Type": "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  const response = await fetch(url + "/auth/v1/" + path, {
    method: body ? "POST" : "GET", headers, redirect: "error",
    body: body && JSON.stringify(body), signal: AbortSignal.timeout(10000)
  });
  const data = await response.json().catch(() => null);
  if (response.status === 429) fail(429, "Too many requests. Try again later.");
  if (response.status >= 500) throw new Error("Auth unavailable");
  return { ok: response.ok, status: response.status, data };
}

function fail(httpStatus, message) {
  throw Object.assign(new Error(message), { httpStatus });
}

async function createAccount(email, fullName, password) {
  const { ok, data } = await request("admin/users", {
    admin: true,
    body: { email, password, email_confirm: true, user_metadata: { full_name: fullName } }
  });
  if (ok && data?.id) return;
  if (["email_exists", "user_already_exists"].includes(data?.code)) {
    fail(409, "That account already exists. Log in instead.");
  }
  if (data?.code === "weak_password") fail(422, "Choose a stronger password and start again.");
  fail(502, "Could not create your account. Please start again.");
}

async function signIn(email, password) {
  const { ok, data } = await request("token?grant_type=password", { body: { email, password } });
  if (!ok) fail(401, "Incorrect email or password, or email not confirmed.");
  if (!data?.access_token || !data.refresh_token) throw new Error("Invalid session response");
  return { session: data };
}

async function session(cookies, logout = false) {
  let token = cookies.pp_access;
  let rotated;
  if (!token && !cookies.pp_refresh) return { user: null, session: logout ? null : undefined };
  let result = token && await request("user", { token });
  if (!result?.ok && cookies.pp_refresh) {
    const refreshed = await request("token?grant_type=refresh_token", {
      body: { refresh_token: cookies.pp_refresh }
    });
    if (!refreshed.ok) return { user: null, session: null };
    rotated = refreshed.data;
    if (!rotated?.access_token || !rotated.refresh_token) throw new Error("Invalid refresh response");
    token = rotated.access_token;
    result = { ok: true, data: rotated.user };
  }
  if (!result?.ok || !result.data?.id) return { user: null, session: null };
  if (logout) {
    const revoked = await request("logout?scope=local", { token, body: {} });
    if (!revoked.ok && revoked.status !== 401) fail(502, "Could not log out. Try again.");
    return { session: null };
  }
  const { id, email, user_metadata } = result.data;
  const name = user_metadata?.full_name;
  const full_name = typeof name === "string" && name.trim() ? name.trim() : email || "Member";
  return { user: { id, full_name }, session: rotated };
}

module.exports = { createAccount, signIn, session, fail };

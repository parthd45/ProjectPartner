const { randomBytes, createHash, createHmac, timingSafeEqual } = require("node:crypto");

function authUrl(path) {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/$/, "");
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)) throw new Error("Invalid Supabase URL");
  return new URL("/auth/v1/" + path, url);
}

// Only account creation and recovery link generation use the secret key.
async function request(path, { body, token, admin = false, method } = {}) {
  const key = admin ? process.env.SUPABASE_SECRET_KEY : process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!key?.startsWith(admin ? "sb_secret_" : "sb_publishable_")) {
    throw new Error("Missing Supabase configuration");
  }
  const headers = { apikey: key, "Content-Type": "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  const response = await fetch(authUrl(path), {
    method: method || (body ? "POST" : "GET"), headers, redirect: "error",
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
    body: {
      email, password, email_confirm: true,
      app_metadata: { brevo_verified: true },
      user_metadata: { full_name: fullName }
    }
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

function googleOauthConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

function googleStateFor(verifier, nonce, secret) {
  return createHmac("sha256", secret).update(`google-oauth:${verifier}:${nonce}`).digest("base64url");
}

function startGoogle(origin) {
  const verifier = randomBytes(32).toString("base64url");
  const google = googleOauthConfig();
  if (google) {
    const nonce = randomBytes(24).toString("base64url");
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.search = new URLSearchParams({
      client_id: google.clientId,
      redirect_uri: origin + "/api/auth/google/callback",
      response_type: "code",
      scope: "openid email profile",
      state: googleStateFor(verifier, nonce, google.clientSecret),
      nonce: createHash("sha256").update(nonce).digest("hex"),
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      code_challenge_method: "S256",
      prompt: "select_account"
    });
    return { verifier: `${verifier}.${nonce}`, location: url.href };
  }
  const url = authUrl("authorize");
  url.search = new URLSearchParams({
    provider: "google",
    redirect_to: origin + "/api/auth/google/callback",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "s256"
  });
  return { verifier, location: url.href };
}

async function finishGoogle(params, verifierCookie, origin) {
  const code = params.get("code");
  if (params.has("error") || params.getAll("code").length !== 1 || !code) return null;
  const google = googleOauthConfig();
  if (google && typeof verifierCookie === "string" && verifierCookie.includes(".")) {
    const [verifier, nonce] = verifierCookie.split(".");
    const state = params.get("state") || "";
    if (!/^[A-Za-z0-9_-]{43}$/.test(verifier || "") || !/^[A-Za-z0-9_-]{32}$/.test(nonce || "")) return null;
    const expected = Buffer.from(googleStateFor(verifier, nonce, google.clientSecret));
    const actual = Buffer.from(state);
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: new URLSearchParams({
        code,
        client_id: google.clientId,
        client_secret: google.clientSecret,
        redirect_uri: origin + "/api/auth/google/callback",
        grant_type: "authorization_code",
        code_verifier: verifier
      }),
      redirect: "error",
      signal: AbortSignal.timeout(10000)
    });
    const tokenData = await tokenRes.json().catch(() => null);
    if (!tokenRes.ok || typeof tokenData?.id_token !== "string") return null;

    const { ok, data } = await request("token?grant_type=id_token", {
      body: { provider: "google", id_token: tokenData.id_token, nonce }
    });
    if (!ok || !data?.access_token || !data.refresh_token || !(data.expires_in > 0) || !data.user?.id) return null;
    return data;
  }

  if (!/^[A-Za-z0-9_-]{43}$/.test(verifierCookie || "")) return null;
  const { ok, data } = await request("token?grant_type=pkce", {
    body: { auth_code: code, code_verifier: verifierCookie }
  });
  if (!ok || !data?.access_token || !data.refresh_token || !(data.expires_in > 0) ||
      !data.user?.id) return null;
  return data;
}

async function recoveryToken(email, expectedId) {
  const { ok, data } = await request("admin/generate_link", {
    admin: true, body: { type: "recovery", email }
  });
  if (!ok && data?.code === "user_not_found") return null;
  if (!ok || data?.verification_type !== "recovery" || !data.hashed_token ||
      (expectedId && data.id !== expectedId) ||
      data.email?.toLowerCase() !== email) throw new Error("Recovery link unavailable");
  return data.hashed_token;
}

async function resetPassword(tokenHash, password) {
  const verified = await request("verify", {
    body: { type: "recovery", token_hash: tokenHash }
  });
  const token = verified.data?.access_token;
  if (!verified.ok || !token) fail(400, "Invalid or expired reset link. Request a new one.");
  return updatePassword(token, password);
}

async function changePassword(account, currentPassword, password) {
  // Reauthenticate even when Supabase's current password setting is disabled.
  const { session: fresh } = await signIn(account.email, currentPassword);
  return updatePassword(fresh.access_token, password, { account, fresh, currentPassword });
}

// Both flows use a temporary, server-only session.
async function updatePassword(token, password, change) {
  let changed = false;
  try {
    if (change && change.fresh.user?.id !== change.account.id) {
      fail(403, "Account verification failed. Sign in again.");
    }
    const body = { password };
    if (change) body.current_password = change.currentPassword;
    const { ok, data } = await request("user", { method: "PUT", token, body });
    if (!ok && ["weak_password", "same_password"].includes(data?.code)) {
      fail(422, change ? "Choose a stronger, different password." :
        "Request a new link and choose a stronger, different password.");
    }
    if (!ok || !data?.id) fail(502, change ? "Could not change password. Try again." :
      "Could not change password. Request a new link.");
    changed = true;
  } finally {
    try {
      const scope = changed ? "global" : "local";
      const revoked = await request("logout?scope=" + scope, { token, body: {} });
      if (!revoked.ok && revoked.status !== 401) throw new Error();
    } catch {
      console.error("Password update session revocation failed");
    }
  }
  return { session: null };
}

module.exports = {
  createAccount, signIn, session, fail, startGoogle, finishGoogle, recoveryToken, resetPassword, changePassword
};

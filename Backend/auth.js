const crypto = require("node:crypto");
const {
  createAccount, signIn, session, fail: reject, recoveryToken, resetPassword, changePassword
} = require("./supabase-auth");
const query = require("./db");
const random = () => crypto.randomBytes(32).toString("hex");
const digest = value => crypto.createHash("sha256").update(value).digest("hex");

function codeHash(email, code) {
  const secret = process.env.OTP_SECRET;
  if (!secret || secret.length < 32) reject(503, "Verification is not configured.");
  return crypto.createHmac("sha256", secret).update(email + ":" + code).digest("hex");
}

async function limit(key, max, seconds) {
  const rows = await query(`
    insert into app_private.rate_limits as r values ($1, 1, now() + $2 * interval '1 second')
    on conflict (bucket) do update set
      hits = case when r.expires_at <= now() then 1 else r.hits + 1 end,
      expires_at = case when r.expires_at <= now() then excluded.expires_at else r.expires_at end
    where r.expires_at <= now() or r.hits < $3 returning hits`, [digest(key), seconds, max]);
  if (!rows.length) reject(429, "Too many attempts. Please wait and try again.");
}

async function sendCode(email, name, ip, sendMail) {
  if (name.length < 2 || name.length > 100) reject(400, "Enter your full name.");
  await limit("send:" + ip, 10, 3600);
  await limit("resend:" + email, 1, 60);
  await limit("daily:" + email, 8, 86400);
  // Periodically remove expired records without a scheduled job.
  if (crypto.randomInt(50) === 0) {
    await query("delete from app_private.email_verifications where expires_at <= now()");
    await query("delete from app_private.rate_limits where expires_at <= now()");
  }
  const code = String(crypto.randomInt(100000, 1000000));
  const hash = codeHash(email, code);
  const [pending] = await query(`
    insert into app_private.email_verifications (email, full_name, code_hash, expires_at)
    select $1, $2, $3, now() + interval '10 minutes'
    where not exists (select 1 from auth.users where lower(email)=$1)
    on conflict (email) do update set full_name=$2, code_hash=$3,
      expires_at=excluded.expires_at, attempts=0, proof_hash=null
    returning email`, [email, name, hash]);
  if (pending) {
    try {
      await sendMail(email, code);
    } catch {
      await query("delete from app_private.email_verifications where email=$1 and code_hash=$2", [email, hash]);
      reject(502, "Email could not be sent. Try again in a minute.");
    }
  }
  return {};
}

async function verify(email, code) {
  if (!/^\d{6}$/.test(code)) reject(400, "Enter a six-digit code.");
  const proof = random();
  const [row] = await query(`
    update app_private.email_verifications set attempts=attempts+1,
      proof_hash=case when code_hash=$2 then $3 else null end,
      expires_at=case when code_hash=$2 then now()+interval '10 minutes' else expires_at end
    where email=$1 and expires_at>now() and attempts<5 and proof_hash is null
    returning proof_hash`, [email, codeHash(email, code), digest(proof)]);
  if (!row?.proof_hash) reject(400, "Code invalid or expired. Check it or request another.");
  return { proof };
}

async function register(proof, email, password) {
  // Consume the proof atomically so two requests cannot create accounts from one OTP.
  const [verified] = await query(`
    delete from app_private.email_verifications
    where proof_hash=$1 and email=$2 and expires_at>now()
    returning full_name, email`, [digest(proof), email]);
  if (!verified) reject(403, "Verification expired or already used. Start again.");
  await createAccount(verified.email, verified.full_name, password);
  try {
    return await signIn(verified.email, password);
  } catch {
    reject(502, "Account created. Please log in to continue.");
  }
}

async function limitRecovery(email, ip) {
  await limit("recover-ip:" + ip, 10, 3600);
  await limit("recover-resend:" + email, 1, 60);
  await limit("recover-day:" + email, 8, 86400);
}

async function forgotPassword(email, ip, sendReset) {
  await limitRecovery(email, ip);
  // Keep the public response consistent for unknown accounts and delivery failures.
  const started = Date.now();
  try {
    const token = await recoveryToken(email);
    if (token) await sendReset(email, token);
  } catch {
    console.error("Password recovery request failed");
  }
  const remaining = 1500 - (Date.now() - started);
  if (remaining > 0) await new Promise(resolve => setTimeout(resolve, remaining));
  return {};
}

function validateNewPassword(password) {
  if (typeof password !== "string" || password.length < 8 || password.length > 128) {
    reject(400, "Use 8 to 128 characters for your password.");
  }
}

async function passwordSettings(action, body, cookies, ip, sendReset) {
  // Refresh on the status read. Require a valid access cookie for writes so
  // a failed password check cannot discard a newly rotated refresh token.
  const status = action === "password-status";
  const auth = await session(status ? cookies : { pp_access: cookies.pp_access });
  if (!auth.user) reject(401, "Sign in again to manage your password.");
  const [account] = await query(`
    select id, lower(email) as email, coalesce(encrypted_password <> '', false) as has_password
    from auth.users where id=$1 and email_confirmed_at is not null and deleted_at is null`,
    [auth.user.id]);
  if (!account?.email) reject(403, "A verified email address is required.");
  if (status) {
    return { session: auth.session, user: { ...auth.user, hasPassword: account.has_password } };
  }
  if (action === "set-password") {
    if (account.has_password) reject(409, "A password already exists. Use Change Password.");
    await limitRecovery(account.email, ip);
    const token = await recoveryToken(account.email, account.id);
    if (!token) reject(409, "Account details changed. Sign in again.");
    await sendReset(account.email, token);
    return {};
  }
  if (!account.has_password) reject(409, "Set a password first.");
  const { currentPassword, password } = body;
  validateNewPassword(password);
  if (typeof currentPassword !== "string" || !currentPassword || currentPassword.length > 128) {
    reject(400, "Enter your current password.");
  }
  if (currentPassword === password) reject(400, "Choose a different password.");
  await limit("login:" + ip, 30, 900);
  await limit("account:" + account.email, 10, 900);
  return changePassword(account, currentPassword, password);
}

module.exports = async function authenticate(action, body, cookies, ip, sendMail, sendReset) {
  if (action === "username-availability") {
    const result = await session(cookies);
    if (result.user) await limit("username:" + result.user.id, 45, 60);
    return result;
  }
  if (action === "session" || action === "logout") return session(cookies, action === "logout");
  if (["password-status", "set-password", "change-password"].includes(action)) {
    return passwordSettings(action, body, cookies, ip, sendReset);
  }
  if (action === "reset-password") {
    const { token, password } = body;
    if (typeof token !== "string" || !/^[a-zA-Z0-9_-]{32,256}$/.test(token)) {
      reject(400, "Invalid or expired reset link. Request a new one.");
    }
    validateNewPassword(password);
    await limit("reset-ip:" + ip, 15, 900);
    return resetPassword(token, password);
  }
  const email = String(body.email || "").trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    reject(400, "Enter a valid email.");
  }
  if (action === "forgot-password") return forgotPassword(email, ip, sendReset);
  if (action === "send-otp") return sendCode(email, String(body.fullName || "").trim(), ip, sendMail);
  if (action === "verify-otp") return verify(email, String(body.code || ""));
  const password = body.password;
  if (typeof password !== "string" || !password || password.length > 128) {
    reject(400, "Enter a valid password.");
  }
  if (action === "register") {
    if (password.length < 8) reject(400, "Use at least eight characters for your password.");
    return register(cookies.pp_proof || "", email, password);
  }
  if (action !== "login") reject(404, "Unknown action.");
  await limit("login:" + ip, 30, 900);
  await limit("account:" + email, 10, 900);
  return signIn(email, password);
};

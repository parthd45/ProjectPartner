const { randomBytes, createCipheriv, createDecipheriv, createHash, createHmac } = require("node:crypto");
const db = require("./db");
const { fail } = require("./supabase-auth");

const path = "/api/auth/github/callback";
const client = () => process.env.GITHUB_CLIENT_ID?.trim();
const secret = () => process.env.GITHUB_CLIENT_SECRET?.trim();
const configured = () => !!(client() && secret());
const tokenKey = () => {
  const raw = process.env.GITHUB_TOKEN_SECRET?.trim() || process.env.OTP_SECRET?.trim() || secret();
  if (!raw) fail(500, "Token encryption key missing.");
  return createHash("sha256").update("github-token:" + raw).digest();
};
const encryptToken = token => {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", tokenKey(), iv);
  const enc = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return `${iv.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}.${enc.toString("base64url")}`;
};
const decryptToken = packed => {
  if (typeof packed !== "string") return null;
  const [ivB64, tagB64, encB64] = packed.split(".");
  if (!ivB64 || !tagB64 || !encB64) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", tokenKey(), Buffer.from(ivB64, "base64url"));
    decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(encB64, "base64url")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
};
const digest = text => createHash("sha256").update(text).digest("base64url");
const stateFor = (member, proof) => createHmac("sha256", secret())
  .update("github-link:" + member + ":" + proof).digest("base64url");

async function githubSettings(user, body, origin, setProof, query = db) {
  if (!user) fail(401, "Sign in to manage GitHub.");
  if (body === undefined) {
    const [account] = await query(`select login, verified_at as "verifiedAt",
      access_token_enc is not null as "hasRepoAccess"
      from app_private.github_accounts where member_id=$1`, [user.id]);
    return { configured: configured(), account: account || null };
  }
  if (body?.accountId !== user.id) fail(409, "Account changed. Reload settings.");
  if (body.action === "disconnect") {
    await query("delete from app_private.github_accounts where member_id=$1", [user.id]);
    setProof("");
    return { account: null };
  }
  if (body.action !== "connect") fail(422, "Unknown GitHub action.");
  if (!configured()) fail(503, "GitHub linking is not configured.");
  const verifier = randomBytes(32).toString("base64url");
  const proof = Date.now() + "." + verifier;
  const url = new URL("https://github.com/login/oauth/authorize");
  url.search = new URLSearchParams({
    client_id: client(), redirect_uri: origin() + path, state: stateFor(user.id, proof),
    scope: process.env.GITHUB_OAUTH_SCOPE?.trim() || "repo",
    code_challenge: digest(verifier), code_challenge_method: "S256", allow_signup: "false"
  });
  setProof(proof);
  return { url: url.href };
}

async function githubJson(url, headers, body) {
  const response = await fetch(url, {
    method: body ? "POST" : "GET", redirect: "error", signal: AbortSignal.timeout(10000),
    headers: { Accept: "application/json", "User-Agent": "ProjectPartner", ...headers }, body
  });
  if (!response.ok) throw new Error("GitHub unavailable");
  return response.json();
}

async function finishGithub(user, params, proof, origin, query = db) {
  if (!user || !configured() || !/^\d{13}\.[\w-]{43}$/.test(proof || "")) return "expired";
  const [issued, verifier] = proof.split(".");
  const age = Date.now() - Number(issued);
  if (age < 0 || age > 600000 || params.get("state") !== stateFor(user.id, proof)) return "expired";
  const code = params.get("code");
  if (!code || params.has("error")) return "cancelled";
  const token = await githubJson("https://github.com/login/oauth/access_token", {}, new URLSearchParams({
    client_id: client(), client_secret: secret(), redirect_uri: origin() + path, code_verifier: verifier, code
  }));
  if (!token.access_token || token.error) return "failed";
  // Resolve the identity server-side. Never send or persist the GitHub token.
  const { id, login } = await githubJson("https://api.github.com/user", {
    Authorization: "Bearer " + token.access_token
  });
  if (!Number.isSafeInteger(id) || id <= 0 || typeof login !== "string" || !/^[\w-]{1,100}$/.test(login))
    return "failed";
  // Store only an AES-256-GCM encrypted token server-side; never expose it to clients.
  const encrypted = encryptToken(token.access_token);
  const scope = typeof token.scope === "string" ? token.scope : "";
  try {
    const [row] = await query(`insert into app_private.github_accounts as a
      (member_id,github_id,login,access_token_enc,token_scope)
      values ($1,$2,$3,$4,$5) on conflict(member_id) do update set
        login=excluded.login, verified_at=now(),
        access_token_enc=excluded.access_token_enc, token_scope=excluded.token_scope
      where a.github_id=excluded.github_id returning member_id`, [user.id, id, login, encrypted, scope]);
    return row ? "linked" : "conflict";
  } catch (error) {
    if (error.code === "23505") return "conflict";
    throw error;
  }
}

async function getOwnerGithubToken(memberId, query = db) {
  const [row] = await query(
    "select access_token_enc as enc from app_private.github_accounts where member_id=$1",
    [memberId]
  );
  return row?.enc ? decryptToken(row.enc) : null;
}

module.exports = { githubSettings, finishGithub, getOwnerGithubToken, encryptToken, decryptToken };

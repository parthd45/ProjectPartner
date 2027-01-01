const http = require("http");
const fs = require("fs");
const path = require("path");
const authenticate = require("./auth");
const { githubSettings, finishGithub } = require("./github");
const { boardRequest } = require("./board");
const { repoRequest } = require("./repos");
const { projectRequest } = require("./projects");
const { profileRequest, usernameAvailability } = require("./profiles");
const { startGoogle, finishGoogle } = require("./supabase-auth");

const ROOT_DIR = path.resolve(__dirname, "..");
const FRONTEND_DIR = path.join(ROOT_DIR, "Frontend");
const ENV_PATHS = [path.join(__dirname, ".env"), path.join(ROOT_DIR, ".env")];

// Load .env without external dependencies
function loadEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex === -1) continue;
    const key = line.slice(0, eqIndex).trim();
    const value = line.slice(eqIndex + 1).trim().replace(/^['"]|['"]$/g, "");
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

for (const envPath of ENV_PATHS) {
  loadEnv(envPath);
}

const PORT = Number(process.env.PORT) || 3000;
const BREVO_API_KEY = process.env.BREVO_API_KEY || "";
const BREVO_SENDER_EMAIL = process.env.BREVO_SENDER_EMAIL || "";
const BREVO_SENDER_NAME = process.env.BREVO_SENDER_NAME || "Project Partner";

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
};

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

function readJsonBody(req) {
  if (req.body && typeof req.body === "object") {
    return Promise.resolve(req.body);
  }
  if (typeof req.body === "string") {
    try {
      return Promise.resolve(req.body ? JSON.parse(req.body) : {});
    } catch {
      return Promise.reject(new Error("Invalid JSON body"));
    }
  }
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 1e6) {
        reject(new Error("Payload too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

async function sendBrevoEmail(toEmail, message) {
  if (!BREVO_API_KEY) {
    throw new Error("BREVO_API_KEY is missing in .env");
  }
  if (!BREVO_SENDER_EMAIL) {
    throw new Error("BREVO_SENDER_EMAIL is missing in .env");
  }

  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    signal: AbortSignal.timeout(10000),
    redirect: "error",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "api-key": BREVO_API_KEY,
    },
    body: JSON.stringify({
      sender: {
        name: BREVO_SENDER_NAME,
        email: BREVO_SENDER_EMAIL,
      },
      to: [{ email: toEmail }],
      ...message,
    }),
  });
  if (!response.ok) throw new Error("Brevo delivery failed");
}

function sendResetEmail(toEmail, token, secure) {
  const link = new URL("/reset-password.html", appOrigin(secure));
  link.hash = new URLSearchParams({ token }).toString();
  return sendBrevoEmail(toEmail, {
    subject: "Reset your ProjectPartner password",
    textContent: [
      "Open this one-time link to set a new ProjectPartner password.",
      link.href,
      "If you didn't request this, ignore this email. Never share this link."
    ].join("\n\n")
  });
}

function sendBrevoOtpEmail(toEmail, code) {
  return sendBrevoEmail(toEmail, {
      subject: "Your ProjectPartner verification code",
      htmlContent: `
        <div style="font-family: Inter, Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; color: #0f172a;">
          <h2 style="margin: 0 0 8px; color: #0f172a;">Verify your email</h2>
          <p style="margin: 0 0 20px; color: #475569; font-size: 14px; line-height: 1.5;">
            Use the 6-digit code below to verify your email address for your ProjectPartner account. This code expires in 10 minutes.
          </p>
          <div style="background: #f0eeff; border: 1px solid #ddd8fd; border-radius: 10px; padding: 16px; text-align: center; font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #5145e5;">
            ${code}
          </div>
          <p style="margin: 20px 0 0; color: #64748b; font-size: 12px;">
            If you did not request this code, you can safely ignore this email.
          </p>
        </div>
      `,
  });
}

function serveStatic(req, res, pathname) {
  const safePath = pathname === "/" ? "/index.html" : pathname;
  const resolved = path.normalize(path.join(FRONTEND_DIR, safePath));

  if (!resolved.startsWith(FRONTEND_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(resolved, (err, data) => {
    if (err) {
      res.writeHead(err.code === "ENOENT" ? 404 : 500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(err.code === "ENOENT" ? "Not found" : "Internal server error");
      return;
    }
    const ext = path.extname(resolved).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
    res.end(data);
  });
}

function redirect(res, location) {
  res.writeHead(303, { Location: location, "Referrer-Policy": "no-referrer" });
  res.end();
}

function appOrigin(secure) {
  // Never build the callback from a request header.
  const origin = process.env.APP_ORIGIN || (secure ? "" : "http://localhost:" + PORT);
  const url = new URL(origin);
  if (url.origin !== origin || (url.protocol !== "https:" &&
      (secure || url.protocol !== "http:" || url.hostname !== "localhost"))) {
    throw new Error("Invalid APP_ORIGIN");
  }
  return origin;
}

async function requestHandler(req, res) {
  const { pathname, searchParams } = new URL(req.url, "http://localhost");
  if (pathname.startsWith("/api/")) {
    res.setHeader("Cache-Control", "no-store");
    const action = pathname.slice(5);
    const github = action === "github";
    const githubCallback = action === "auth/github/callback";
    const googleStart = action === "auth/google";
    const callback = action === "auth/google/callback";
    const profileRoute = action === "workspace" || action === "profile";
    const projects = action === "projects";
    const board = action === "board";
    const repos = action === "repos";
    const post = ((action === "profile" || projects || board || repos || github) && req.method === "POST") || ["username-availability", "send-otp", "verify-otp", "register", "login", "logout",
      "forgot-password", "reset-password", "set-password", "change-password"].includes(action);
    if (!(post && req.method === "POST") &&
        !((github || githubCallback || projects || board || repos || profileRoute || action === "session" || action === "password-status" || googleStart || callback) && req.method === "GET")) {
      return sendJson(res, 404, { error: "Unknown endpoint." });
    }
    if (post && (!/^application\/json(?:;|$)/i.test(req.headers["content-type"] || "") ||
        req.headers["x-projectpartner"] !== "1" || req.headers["sec-fetch-site"] === "cross-site")) {
      return sendJson(res, 403, { error: "Invalid request." });
    }
    const secure = process.env.VERCEL || req.socket.encrypted || process.env.NODE_ENV === "production";
    const cookie = (name, value, age) =>
      `${name}=${value}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${age}${secure ? "; Secure" : ""}`;
    const clearVerifier = cookie("pp_google_pkce", "", 0);
    try {
      if (googleStart) {
        const { location, verifier } = startGoogle(appOrigin(secure));
        res.setHeader("Set-Cookie", cookie("pp_google_pkce", verifier, 600));
        return redirect(res, location);
      }
      const cookies = Object.fromEntries((req.headers.cookie || "").split(/;\s*/).map(c => c.split("=")));
      const body = post ? await readJsonBody(req) : {};
      let result;
      if (callback) {
        res.setHeader("Set-Cookie", clearVerifier);
        const session = await finishGoogle(searchParams, cookies.pp_google_pkce, appOrigin(secure));
        if (!session) return redirect(res, "/login.html?error=google");
        result = { session };
      } else {
        const ip = (process.env.VERCEL && req.headers["x-vercel-forwarded-for"]) || req.socket.remoteAddress;
        result = await authenticate(github || githubCallback || projects || board || repos || profileRoute ? "session" : action, body || {}, cookies, ip, sendBrevoOtpEmail,
          (email, token) => sendResetEmail(email, token, secure));
      }
      if (result.proof) res.setHeader("Set-Cookie", cookie("pp_proof", result.proof, 600));
      if (result.session !== undefined) {
        const session = result.session;
        const tokens = [
          cookie("pp_access", session?.access_token || "", session ? session.expires_in : 0),
          cookie("pp_refresh", session?.refresh_token || "", session ? 604800 : 0)
        ];
        if (post || callback) tokens.push(cookie("pp_proof", "", 0));
        if (callback || session === null) tokens.push(clearVerifier);
        res.setHeader("Set-Cookie", tokens);
      }
      if (callback) return redirect(res, "/dashboard.html");
      if (github || githubCallback) {
        const setProof = proof => res.appendHeader("Set-Cookie", cookie("pp_github", proof, proof ? 600 : 0));
        const origin = () => appOrigin(secure);
        if (githubCallback) {
          setProof("");
          if (!result.user) return redirect(res, "/login.html");
          const status = await finishGithub(result.user, searchParams, cookies.pp_github, origin);
          return redirect(res, "/settings.html?github=" + status);
        }
        const data = await githubSettings(result.user, post ? body : undefined, origin, setProof);
        return sendJson(res, 200, { ok: true, ...data });
      }
      if (action === "username-availability") {
        const data = await usernameAvailability(result.user, body);
        return sendJson(res, 200, { ok: true, ...data });
      }
      if (board) {
        const data = await boardRequest(result.user, searchParams.get("id"), post ? body : undefined);
        return sendJson(res, 200, { ok: true, ...data });
      }
      if (repos) {
        const data = await repoRequest(result.user, searchParams.get("id"), post ? body : undefined);
        return sendJson(res, 200, { ok: true, ...data });
      }
      if (projects) {
        const data = await projectRequest(result.user, post ? body : undefined, undefined, searchParams.get("id"),
          searchParams.get("directory") === "1");
        return sendJson(res, 200, { ok: true, ...data });
      }
      if (profileRoute) {
        const data = await profileRequest(action, result.user, post ? body : undefined, searchParams.get("member"));
        return sendJson(res, 200, { ok: true, ...data });
      }
      return sendJson(res, 200, { ok: true, user: result.user });
    } catch (err) {
      if (githubCallback) return redirect(res, "/settings.html?github=failed");
      if (callback || googleStart) return redirect(res, "/login.html?error=google");
      if (err.httpStatus) return sendJson(res, err.httpStatus, { error: err.message });
      if (err instanceof SyntaxError) return sendJson(res, 400, { error: "Invalid JSON." });
      console.error("Auth request failed", action, err.code || err.name);
      return sendJson(res, 500, { error: "Account service unavailable. Please try again." });
    }
  }
  if (req.method === "GET") {
    return serveStatic(req, res, pathname);
  }

  sendJson(res, 404, { ok: false, error: "Not found" });
}

module.exports = requestHandler;

if (require.main === module) {
  const server = http.createServer(requestHandler);
  server.listen(PORT, () => {
    console.log(`ProjectPartner server running at http://localhost:${PORT}`);
    console.log(`Register page: http://localhost:${PORT}/register.html`);
  });
}

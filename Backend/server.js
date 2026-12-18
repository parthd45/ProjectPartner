const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT_DIR = path.resolve(__dirname, "..");
const FRONTEND_DIR = path.join(ROOT_DIR, "Frontend");
const ENV_PATH = path.join(ROOT_DIR, ".env");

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

loadEnv(ENV_PATH);

const PORT = Number(process.env.PORT) || 3000;
const BREVO_API_KEY = process.env.BREVO_API_KEY || "";
const BREVO_SENDER_EMAIL = process.env.BREVO_SENDER_EMAIL || "";
const BREVO_SENDER_NAME = process.env.BREVO_SENDER_NAME || "Project Partner";

const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_ATTEMPTS = 5;

// In-memory OTP store: email -> { code, expiresAt, attempts, verified }
const otpStore = new Map();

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

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

function readJsonBody(req) {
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

async function sendBrevoOtpEmail(toEmail, code) {
  if (!BREVO_API_KEY) {
    throw new Error("BREVO_API_KEY is missing in .env");
  }
  if (!BREVO_SENDER_EMAIL) {
    throw new Error("BREVO_SENDER_EMAIL is missing in .env");
  }

  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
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
      subject: `${code} is your ProjectPartner verification code`,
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
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    let message = `Brevo API error (${response.status})`;
    try {
      const parsed = JSON.parse(errorText);
      if (parsed.message) message = parsed.message;
    } catch {
      if (errorText) message = errorText;
    }
    throw new Error(message);
  }
}

async function handleSendOtp(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, 400, { ok: false, error: err.message });
  }

  const email = String(body.email || "").trim().toLowerCase();
  if (!isValidEmail(email)) {
    return sendJson(res, 400, { ok: false, error: "Please enter a valid email address." });
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const expiresAt = Date.now() + OTP_TTL_MS;

  try {
    await sendBrevoOtpEmail(email, code);
    otpStore.set(email, { code, expiresAt, attempts: 0, verified: false });
    return sendJson(res, 200, {
      ok: true,
      message: `A 6-digit verification code has been sent to ${email}.`,
    });
  } catch (err) {
    console.error("Failed to send OTP via Brevo:", err.message);
    return sendJson(res, 502, {
      ok: false,
      error: `Could not send verification email: ${err.message}`,
    });
  }
}

async function handleVerifyOtp(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, 400, { ok: false, error: err.message });
  }

  const email = String(body.email || "").trim().toLowerCase();
  const code = String(body.code || "").trim();

  if (!isValidEmail(email)) {
    return sendJson(res, 400, { ok: false, error: "Please enter a valid email address." });
  }
  if (!/^\d{6}$/.test(code)) {
    return sendJson(res, 400, { ok: false, error: "Please enter the 6-digit verification code." });
  }

  const record = otpStore.get(email);
  if (!record) {
    return sendJson(res, 400, { ok: false, error: "No verification code found. Please click Send Code first." });
  }

  if (Date.now() > record.expiresAt) {
    otpStore.delete(email);
    return sendJson(res, 400, { ok: false, error: "Verification code expired. Please request a new code." });
  }

  if (record.attempts >= MAX_ATTEMPTS) {
    otpStore.delete(email);
    return sendJson(res, 429, { ok: false, error: "Too many failed attempts. Please request a new code." });
  }

  if (record.code !== code) {
    record.attempts += 1;
    const remaining = MAX_ATTEMPTS - record.attempts;
    return sendJson(res, 400, {
      ok: false,
      error: `Invalid code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`,
    });
  }

  record.verified = true;
  return sendJson(res, 200, {
    ok: true,
    verified: true,
    message: "Email verified successfully!",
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

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const { pathname } = url;

  if (req.method === "POST" && pathname === "/api/send-otp") {
    return handleSendOtp(req, res);
  }
  if (req.method === "POST" && pathname === "/api/verify-otp") {
    return handleVerifyOtp(req, res);
  }
  if (req.method === "GET") {
    return serveStatic(req, res, pathname);
  }

  sendJson(res, 404, { ok: false, error: "Not found" });
});

server.listen(PORT, () => {
  console.log(`ProjectPartner server running at http://localhost:${PORT}`);
  console.log(`Register page: http://localhost:${PORT}/register.html`);
});

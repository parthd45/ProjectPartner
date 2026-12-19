const postgres = require("postgres");
const fs = require("node:fs");
const path = require("node:path");
const { rootCertificates } = require("node:tls");

// Trust Supabase's database CA alongside the public roots used by poolers.
const supabaseCA = fs.readFileSync(path.join(__dirname, "supabase-prod-ca.crt"), "utf8");
let pool;

module.exports = function query(text, params = []) {
  if (!process.env.DATABASE_URL) throw new Error("Missing DATABASE_URL");
  pool ??= postgres(process.env.DATABASE_URL, {
    max: 2, prepare: false, idle_timeout: 20, connect_timeout: 8,
    ssl: { ca: [...rootCertificates, supabaseCA], rejectUnauthorized: true }
  });
  return pool.unsafe(text, params);
};

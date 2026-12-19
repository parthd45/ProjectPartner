const postgres = require("postgres");
let pool;

module.exports = function query(text, params = []) {
  if (!process.env.DATABASE_URL) throw new Error("Missing DATABASE_URL");
  pool ??= postgres(process.env.DATABASE_URL, {
    max: 2, prepare: false, idle_timeout: 20, connect_timeout: 8,
    ssl: { rejectUnauthorized: true }
  });
  return pool.unsafe(text, params);
};

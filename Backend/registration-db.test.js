const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// Exercise the migration against temporary tables only, including its deferred timing.
test("signup checks final app metadata and rejects unverified email", {
  skip: process.env.PROFILE_DB_TEST !== "1"
}, async () => {
  const db = require("./db");
  const migration = fs.readFileSync(path.join(__dirname, "database/register.sql"), "utf8");
  const definition = migration.slice(migration.indexOf("create or replace function"), migration.indexOf("revoke execute"));
  const trigger = migration.slice(migration.indexOf("create constraint trigger"), migration.indexOf("commit;"));
  const temporary = sql => sql.replaceAll("auth.users", "pg_temp.signup_users")
    .replaceAll("public.profiles", "pg_temp.signup_profiles")
    .replaceAll("public.create_projectpartner_profile", "pg_temp.create_projectpartner_profile")
    .replaceAll("projectpartner_signup", "test_signup");
  const rollback = new Error("End signup test");
  await assert.rejects(db.transaction(async query => {
    await query("create temporary table signup_users(id int primary key, raw_app_meta_data jsonb, raw_user_meta_data jsonb)");
    await query("create temporary table signup_profiles(id int primary key, full_name text not null)");
    await query(temporary(definition));
    await query(temporary(trigger));
    await query(`insert into pg_temp.signup_users values
      (1, '{"provider":"email"}', '{"full_name":"Email Member"}'),
      (2, '{"provider":"google"}', '{"name":"Google Member"}')`);
    await query(`update pg_temp.signup_users set raw_app_meta_data =
      '{"provider":"email","brevo_verified":true}' where id=1`);
    await query("set constraints all immediate");
    const rows = await query("select full_name from pg_temp.signup_profiles order by id");
    assert.deepEqual(Array.from(rows, r => r.full_name), ["Email Member", "Google Member"]);
    await query("set constraints all deferred");
    await query(`insert into pg_temp.signup_users values
      (3, '{"provider":"email"}', '{"brevo_verified":true}')`);
    await assert.rejects(query("set constraints all immediate"), /Use ProjectPartner email verification/);
    throw rollback;
  }), error => error === rollback);
});

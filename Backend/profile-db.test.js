const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");

// Opt in with PROFILE_DB_TEST=1 and DATABASE_URL pointing at a migrated database.
// Use the production driver, including its parameter serializers. Only the
// skill and category catalogs are read from public tables.
test("profile arrays round-trip through Postgres.js", {
  skip: process.env.PROFILE_DB_TEST !== "1"
}, async () => {
  const db = require("./db");
  const id = randomUUID();
  const rollback = new Error("End temporary profile test");

  await assert.rejects(db.transaction(async query => {
    for (const table of ["profiles", "user_skills", "user_interests"]) {
      await query(`create temporary table ${table}
        (like public.${table} including defaults including constraints including indexes)
        on commit drop`);
    }
    await query("insert into pg_temp.profiles(id, full_name) values($1, 'Test Member')", [id]);

    const migration = require("node:fs").readFileSync(require("node:path").join(__dirname, "database/09_github_accounts.sql"), "utf8");
    await query(migration.replace("create table", "create temporary table")
      .replaceAll("app_private.", "pg_temp.").replace("public.profiles", "pg_temp.profiles"));

    // Pin every request to the same transaction and isolate all profile writes.
    const scoped = (sql, params) => {
      const local = sql.replaceAll("app_private.", "pg_temp.").replace(/public\.(profiles|user_skills|user_interests)\b/g, "pg_temp.$1");
      if (!local.startsWith("select") && !local.includes("pg_temp.")) {
        throw new Error("Expected a temporary table");
      }
      return query(local, params);
    };
    scoped.transaction = work => work(scoped);
    require.cache[require.resolve("./db")].exports = scoped;
    const { profileRequest, usernameAvailability } = require("./profiles");
    const body = {
      accountId: id, name: "Test Member", username: "test_member", headline: "Developer",
      bio: "Building tools", github: "https://github.com/example", experience: "Intermediate",
      availability: "Less than 5 hours/week", open: true,
      skills: [{ name: "React", level: "Expert" }], interests: ["Web Development"]
    };
    for (const input of [body, {
      ...body, skills: [{ name: "CSS", level: "Beginner" }, { name: "HTML", level: "Advanced" }],
      interests: ["Research", "Web Development"]
    }]) {
      await profileRequest("profile", { id }, input);
      const { user } = await profileRequest("workspace", { id });
      assert.equal(user.profile.complete, true);
      assert.deepEqual(user.profile.skills, input.skills);
      assert.deepEqual(user.profile.interests, input.interests);
    }
    const { githubSettings } = require("./github");
    const verified = async () => (await profileRequest("workspace", { id })).user.profile.githubVerified;
    assert.equal(await verified(), false);
    await scoped("insert into app_private.github_accounts(member_id,github_id,login) values ($1,42,'EXAMPLE')", [id]);
    assert.equal(await verified(), true);
    const status = await githubSettings({ id }, undefined, null, null, scoped);
    assert.equal(status.account.login, "EXAMPLE");
    await scoped("update public.profiles set github='https://github.com/another' where id=$1", [id]);
    assert.equal(await verified(), false);
    await githubSettings({ id }, { action: "disconnect", accountId: id }, null, () => {}, scoped);
    assert.equal((await githubSettings({ id }, undefined, null, null, scoped)).account, null);
    const other = randomUUID();
    await query("insert into pg_temp.profiles(id, full_name) values($1, 'Other Member')", [other]);
    const available = async (accountId, username) =>
      (await usernameAvailability({ id: accountId }, { accountId, username })).available;
    assert.equal(await available(id, "TEST_MEMBER"), true);
    assert.equal(await available(other, "Test_Member"), false);
    assert.equal(await available(other, "unused_name"), true);
    await assert.rejects(profileRequest("profile", { id: other }, {
      ...body, accountId: other, username: "TEST_MEMBER"
    }), { httpStatus: 409 });
    throw rollback;
  }), error => error === rollback);
});

const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { projectRequest, projectFields } = require("./projects");

const project = { title: " Study planner ", category: "Academic", dueDate: "2028-02-29" };

test("validate project fields and session before publishing", async () => {
  assert.equal(projectFields(project)[0], "Study planner");
  for (const bad of [{ title: " " }, { category: "unknown" }, { dueDate: "2027-02-29" }, { roles: 1 }])
    assert.throws(() => projectFields({ ...project, ...bad }), { httpStatus: 422 });
  await assert.rejects(projectRequest(null), { httpStatus: 401 });
  await assert.rejects(projectRequest({ id: "a" }, { accountId: "b" }), { httpStatus: 409 });
});

test("publish, join and resolve requests on isolated tables", {
  skip: process.env.PROJECT_DB_TEST !== "1"
}, async () => {
  const db = require("./db");
  const sql = require("node:fs").readFileSync(require("node:path").join(__dirname, "database/04_projects.sql"), "utf8");
  const rollback = new Error("Rollback");
  await assert.rejects(db.transaction(async query => {
    const local = (statement, params) => query(statement.replaceAll("app_private.", "pg_temp.")
      .replaceAll("public.profiles", "pg_temp.profiles"), params);
    await query("create temporary table profiles(id uuid primary key, username text, onboarded_at timestamptz)");
    await local(sql.slice(sql.indexOf("create table"), sql.indexOf("commit;")).replaceAll("create table", "create temporary table"));
    const [owner, member, other] = [randomUUID(), randomUUID(), randomUUID()];
    await local("insert into public.profiles values ($1,'owner',now()),($2,'member',now()),($3,'other',now())", [owner, member, other]);
    const run = (id, action, data) => projectRequest({ id }, action && { ...data, action, accountId: id }, local);
    const { id } = await run(owner, "create", project);
    assert.equal((await run(member)).projects[0].dueDate, project.dueDate);
    await assert.rejects(run(owner, "join", { id }), { httpStatus: 409 });
    await run(member, "join", { id });
    await run(other, "join", { id });
    await assert.rejects(run(member, "join", { id }), { httpStatus: 409 });
    assert.equal((await run(member)).incoming.length, 0);
    assert.equal((await run(owner)).incoming.length, 2);
    await assert.rejects(run(other, "accepted", { id, applicant: member }), { httpStatus: 409 });
    await run(owner, "accepted", { id, applicant: member });
    await run(owner, "declined", { id, applicant: other });
    await assert.rejects(run(owner, "declined", { id, applicant: member }), { httpStatus: 409 });
    assert.equal((await run(other)).projects[0].status, "declined");
    assert.equal((await run(member)).projects[0].status, "accepted");
    assert.deepEqual((await run(owner)).projects[0].members, ["member"]);
    throw rollback;
  }), error => error === rollback);
});

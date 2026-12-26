const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { boardRequest } = require("./board");

test("require a session and matching account for board changes", async () => {
  await assert.rejects(boardRequest(null), { httpStatus: 401 });
  await assert.rejects(boardRequest({ id: "a" }, "oops"), { httpStatus: 422 });
  await assert.rejects(boardRequest({ id: "a" }, randomUUID(), { accountId: "b" }), { httpStatus: 409 });
});

test("shared tasks enforce membership, versioning and completion", {
  skip: process.env.PROJECT_DB_TEST !== "1"
}, async () => {
  const db = require("./db");
  const migration = require("node:fs").readFileSync(require("node:path").join(
    __dirname, "database/07_project_tasks.sql"), "utf8");
  const rollback = new Error("Rollback board");
  await assert.rejects(db.transaction(async query => {
    const local = (sql, params) => query(sql.replaceAll("app_private.", "pg_temp.")
      .replaceAll("public.profiles", "pg_temp.profiles"), params);
    await query(`create temporary table profiles(id uuid primary key, username text);
      create temporary table projects(id uuid primary key, owner_id uuid, title text, completed_at timestamptz);
      create temporary table project_requests(project_id uuid,applicant_id uuid,status text)`);
    await local(migration.replace("create table", "create temporary table"));
    const presence = require("node:fs").readFileSync(require("node:path").join(
      __dirname, "database/08_team_presence.sql"), "utf8");
    await local(presence.replace("create table", "create temporary table"));
    const [owner, member, guest, id] = Array.from({ length: 4 }, () => randomUUID());
    await query("insert into pg_temp.profiles values ($1,'alex'),($2,'maya'),($3,'lee')", [owner, member, guest]);
    await query("insert into pg_temp.projects values ($1,$2,'Planner',null)", [id, owner]);
    await query("insert into pg_temp.project_requests values ($1,$2,'accepted'),($1,$3,'invited')", [id, member, guest]);
    const run = (who, body) => boardRequest({ id: who }, id, body && { ...body, accountId: who }, work => work(local));
    const task = { action: "create", title: "Plan", assignee: member, priority: "High", dueDate: "2028-02-29" };
    const share = state => ({ action: "presence", state });
    const status = async () => (await run(owner)).members.find(m => m.id === member)?.state;
    assert.equal(await status(), null);
    await assert.rejects(run(guest, share("help")), { httpStatus: 403 });
    await assert.rejects(run(member, share("unknown")), { httpStatus: 422 });
    await run(member, { ...share("help"), member_id: owner });
    assert.equal(await status(), "help");
    await run(member, share("reviewing"));
    assert.equal(await status(), "reviewing");
    await query("update pg_temp.project_presence set shared_at=now()-interval '2 minutes'");
    assert.equal(await status(), null);
    await run(member, share("focused"));
    await run(member, share("off"));
    assert.equal(await status(), null);
    await assert.rejects(run(guest), { httpStatus: 403 });
    await assert.rejects(run(guest, task), { httpStatus: 403 });
    await assert.rejects(run(owner, { ...task, assignee: guest }), { httpStatus: 422 });
    await assert.rejects(run(owner, { ...task, dueDate: "2027-02-29" }), { httpStatus: 422 });
    const { id: taskId } = await run(owner, task);
    const [card] = (await run(member)).tasks;
    assert.equal(card.assignee, member);
    assert.equal(card.editable, false);
    assert.equal(card.dueDate, task.dueDate);
    const move = { taskId, action: "move", status: "done", version: 1 };
    await assert.rejects(run(member, { ...move, action: "delete" }), { httpStatus: 409 });
    await run(member, move);
    await assert.rejects(run(owner, move), { httpStatus: 409 });
    assert.equal((await run(owner)).tasks[0].status, "done");
    await run(owner, { ...task, taskId, version: 2, action: "edit", title: "Review" });
    await query("delete from pg_temp.project_requests where applicant_id=$1", [member]);
    await assert.rejects(run(member, share("help")), { httpStatus: 403 });
    await assert.rejects(run(member), { httpStatus: 403 });
    assert.equal((await run(owner)).tasks[0].assignee, null);
    await query("update pg_temp.projects set completed_at=now()");
    await assert.rejects(run(owner, task), { httpStatus: 409 });
    assert.equal((await run(owner)).completed, true);
    await query("update pg_temp.projects set completed_at=null");
    await run(owner, { taskId, action: "delete", version: 3 });
    assert.equal((await run(owner)).tasks.length, 0);
    throw rollback;
  }), error => error === rollback);
});

const db = require("./db");
const { fail } = require("./supabase-auth");
const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

async function boardRequest(user, id, body, transaction = db.transaction) {
  if (!user) fail(401, "Please sign in.");
  if (typeof id !== "string" || !uuid.test(id)) fail(422, "Choose a project.");
  if (body !== undefined && body?.accountId !== user.id) fail(409, "Account changed. Reload the page.");
  return transaction(async query => {
    const [project] = await query(`select title, owner_id, completed_at is not null as completed
      from app_private.projects where id=$1 for share`, [id]);
    if (!project) fail(404, "Project unavailable.");
    const owner = project.owner_id === user.id;
    const members = await query(`select id, username, id=$2 as owner,
      (select state from app_private.project_presence where project_id=$1 and member_id=p.id
        and shared_at>now()-interval '60 seconds') as state
      from public.profiles p where id=$2 or id in
      (select applicant_id from app_private.project_requests
       where project_id=$1 and status='accepted' for share) order by username`, [id, project.owner_id]);
    const onTeam = key => members.some(m => m.id === key);
    if (!onTeam(user.id)) fail(403, "Only team members can open this board.");
    if (body === undefined || body.action === "presence") {
      if (body) {
        const me = members.find(m => m.id === user.id);
        if (body.state === "off" || project.completed) {
          await query("delete from app_private.project_presence where project_id=$1 and member_id=$2", [id, user.id]);
          me.state = null;
        } else {
          if (!["available","focused","reviewing","help","blocked"].includes(body.state))
            fail(422, "Choose a valid team status.");
          await query(`insert into app_private.project_presence(project_id,member_id,state)
            values ($1,$2,$3) on conflict(project_id,member_id)
            do update set state=excluded.state, shared_at=now()`, [id, user.id, body.state]);
          me.state = body.state;
        }
      }
      const tasks = await query(`select id,title,priority,status,version,due_date::text as "dueDate",
        assignee, coalesce(creator=$2,false) or $3 as editable
        from app_private.project_tasks where project_id=$1 order by created_at,id`, [id, user.id, owner]);
      for (const task of tasks) if (!onTeam(task.assignee)) task.assignee = null;
      if (project.completed) for (const m of members) m.state = null;
      return { title: project.title, completed: project.completed, members, tasks };
    }
    if (project.completed) fail(409, "This project is complete. Reopen it to change tasks.");
    const { action, taskId, version, status, title, priority, assignee, dueDate } = body;
    if (action !== "create" && (typeof taskId !== "string" || !uuid.test(taskId) ||
        !Number.isInteger(version) || version < 1 || version > 2147483647)) fail(422, "Invalid task.");
    const key = [id, taskId, version];
    let rows;
    if (action === "delete") {
      rows = await query(`delete from app_private.project_tasks where project_id=$1 and id=$2
        and version=$3 and (creator=$4 or $5) returning id`, [...key, user.id, owner]);
    } else if (action === "move") {
      if (!["todo", "doing", "done"].includes(status)) fail(422, "Invalid column.");
      rows = await query(`update app_private.project_tasks set status=$4, version=version+1
        where project_id=$1 and id=$2 and version=$3 returning id`, [...key, status]);
    } else if (action === "create" || action === "edit") {
      if (typeof title !== "string" || !title.trim() || title.length > 140 || title.includes("\0"))
        fail(422, "Use a task title of 1 to 140 characters.");
      if (!["Low", "Medium", "High"].includes(priority)) fail(422, "Choose a priority.");
      if (assignee != null && !onTeam(assignee)) fail(422, "Choose a current team member.");
      if (dueDate != null && (typeof dueDate !== "string" || !/^[1-9]\d{3}-\d\d-\d\d$/.test(dueDate) ||
          !Number.isFinite(Date.parse(dueDate)) || new Date(dueDate).toISOString().slice(0, 10) !== dueDate))
        fail(422, "Check the due date.");
      const fields = [title.trim(), priority, assignee ?? null, dueDate ?? null];
      rows = action === "create"
        ? await query(`insert into app_private.project_tasks(project_id,creator,title,priority,assignee,due_date)
            values ($1,$2,$3,$4,$5,$6) returning id`, [id, user.id, ...fields])
        : await query(`update app_private.project_tasks set title=$4,priority=$5,assignee=$6,due_date=$7,
            version=version+1 where project_id=$1 and id=$2 and version=$3 and (creator=$8 or $9)
            returning id`, [...key, ...fields, user.id, owner]);
    } else fail(422, "Unknown task action.");
    if (!rows.length) fail(409, "Task changed or permission denied. Refresh the board.");
    return rows[0];
  });
}

module.exports = { boardRequest };

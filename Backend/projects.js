const db = require("./db");
const { fail } = require("./supabase-auth");
const categories = ["Web Development", "AI & ML", "UI/UX Design", "Mobile App", "Open Source", "Academic"];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function projectFields(body) {
  function field(key, max) {
    const value = body[key] ?? "";
    if (typeof value !== "string" || value.length > max || value.includes("\0"))
      fail(422, "Check " + key + " (maximum " + max + " characters).");
    return value.trim();
  }
  const title = field("title", 120);
  const date = field("dueDate", 10);
  if (!title || !categories.includes(body.category)) fail(422, "Enter a title and select a category.");
  if (date && (!/^[1-9]\d{3}-\d\d-\d\d$/.test(date) || !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date)) fail(422, "Check the completion date.");
  return [title, body.category, field("description", 3000), field("skills", 400), field("roles", 400), date || null];
}

async function projectRequest(user, body, query = db) {
  if (!user) fail(401, "Please sign in.");
  const id = user.id;
  if (body !== undefined && body?.accountId !== id) fail(409, "Account changed. Reload the page.");
  const [profile] = await query("select id from public.profiles where id=$1 and onboarded_at is not null", [id]);
  if (!profile) fail(403, "Finish onboarding first.");
  if (body === undefined) {
    const projects = await query(`select p.id, p.title, p.category, p.description, p.skills, p.roles,
      p.due_date::text as "dueDate", o.username as owner, p.owner_id=$1 as owned, r.status,
      (select json_agg(m.username order by m.username) from app_private.project_requests t
        join public.profiles m on m.id=t.applicant_id
        where t.project_id=p.id and t.status='accepted') as members
      from app_private.projects p join public.profiles o on o.id=p.owner_id
      left join app_private.project_requests r on r.project_id=p.id and r.applicant_id=$1
      order by p.created_at desc, p.id`, [id]);
    const incoming = await query(`select p.id, p.title, r.applicant_id as applicant, a.username
      from app_private.project_requests r join app_private.projects p on p.id=r.project_id
      join public.profiles a on a.id=r.applicant_id
      where p.owner_id=$1 and r.status='pending' order by r.created_at`, [id]);
    return { projects, incoming };
  }
  if (body.action === "create") {
    const [row] = await query(`insert into app_private.projects
      (owner_id,title,category,description,skills,roles,due_date)
      values ($1,$2,$3,$4,$5,$6,$7) returning id`, [id, ...projectFields(body)]);
    return row;
  }
  if (typeof body.id !== "string" || !uuid.test(body.id)) fail(422, "Invalid project.");
  if (body.action === "join") {
    const [row] = await query(`insert into app_private.project_requests(project_id,applicant_id)
      select id,$1 from app_private.projects where id=$2 and owner_id<>$1
      on conflict do nothing returning status`, [id, body.id]);
    if (!row) fail(409, "Project unavailable or request already sent.");
    return row;
  }
  if (!["accepted", "declined"].includes(body.action) || typeof body.applicant !== "string" || !uuid.test(body.applicant))
    fail(422, "Invalid request decision.");
  const [row] = await query(`update app_private.project_requests r set status=$4
    from app_private.projects p where p.id=r.project_id and p.owner_id=$1 and p.id=$2
    and r.applicant_id=$3 and r.status='pending' returning r.status`,
    [id, body.id, body.applicant, body.action]);
  if (!row) fail(409, "Request no longer available.");
  return row;
}

module.exports = { projectRequest, projectFields };

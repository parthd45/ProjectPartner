const { fail } = require("./supabase-auth");

async function directory(id, query) {
  const people = await query(`select p.id, p.username, p.full_name as name, p.headline, p.availability,
    (select json_agg(s.skill order by s.skill) from public.user_skills s where s.user_id=p.id) as skills
    from public.profiles p where p.id<>$1 and p.onboarded_at is not null and p.open_to_collaboration
    order by lower(p.username)`, [id]);
  const owned = await query(`select p.id, p.title,
    (select json_object_agg(r.applicant_id,r.status) from app_private.project_requests r
      where r.project_id=p.id) as contacts
    from app_private.projects p where p.owner_id=$1 and p.completed_at is null
    order by p.created_at desc`, [id]);
  return { people, owned };
}

async function teamAction(userId, body, query) {
  const { action, id, target } = body;
  if (["invite", "remove", "cancel-invite"].includes(action) &&
      (typeof target !== "string" || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(target)))
    fail(422, "Choose a member.");
  let rows;
  if (action === "invite") {
    rows = await query(`insert into app_private.project_requests(project_id, applicant_id, status)
      select p.id, u.id, 'invited' from app_private.projects p join public.profiles u on u.id=$3
      where p.id=$1 and p.owner_id=$2 and p.completed_at is null and u.id<>p.owner_id
        and u.onboarded_at is not null and u.open_to_collaboration for share of p, u
      on conflict do nothing returning status`, [id, userId, target]);
  } else if (action === "accept-invite") {
    rows = await query(`update app_private.project_requests r set status='accepted'
      from (select id from app_private.projects where id=$1 and completed_at is null for share) p
      where r.project_id=p.id and r.applicant_id=$2 and r.status='invited' returning status`, [id, userId]);
  } else if (action === "remove" || action === "cancel-invite") {
    rows = await query(`delete from app_private.project_requests r using app_private.projects p
      where p.id=$1 and p.owner_id=$2 and r.project_id=p.id and r.applicant_id=$3 and r.status=$4
      returning r.status`, [id, userId, target, action === "remove" ? "accepted" : "invited"]);
  } else if (action === "leave" || action === "decline-invite") {
    rows = await query(`delete from app_private.project_requests
      where project_id=$1 and applicant_id=$2 and status=$3 returning status`,
      [id, userId, action === "leave" ? "accepted" : "invited"]);
  } else fail(422, "Unknown team action.");
  if (!rows.length) fail(409, "This action is unavailable. Refresh to see the latest team.");
  return { updated: true };
}

module.exports = { directory, teamAction };

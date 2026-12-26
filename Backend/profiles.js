const db = require("./db");
const { fail } = require("./supabase-auth");

const levels = ["Beginner", "Intermediate", "Advanced", "Expert"];
const hours = ["Less than 5 hours/week", "5–10 hours/week", "10–20 hours/week", "20+ hours/week"];

function normalizeUsername(value) {
  if (typeof value !== "string" || value.length > 30 || !/^[A-Za-z0-9_]{3,30}$/.test(value.trim()))
    fail(422, "Use 3 to 30 letters, numbers or underscores for your username.");
  return value.trim().toLowerCase();
}

async function usernameAvailability(user, body) {
  if (!user) fail(401, "Please log in again.");
  if (body?.accountId !== user.id) fail(409, "Your account changed. Reload before checking.");
  const username = normalizeUsername(body.username);
  const [result] = await db(`select not exists (
    select 1 from public.profiles where lower(username)=$1 and id<>$2
  ) as available`, [username, user.id]);
  return { username, available: result.available };
}

function validate(body, catalog) {
  function field(key, max, min = 0) {
    const value = body[key] ?? "";
    if (typeof value !== "string" || value.trim().length < min || value.length > max || value.includes("\0"))
      fail(422, "Check your " + key + ".");
    return value.trim();
  }
  function link(value, type) {
    if (!value) return "";
    let url;
    try { url = new URL(value); } catch { fail(422, "Invalid " + type + " URL."); }
    if (url.protocol !== "https:" || url.username || url.password || url.port)
      fail(422, "Use a secure HTTPS link for " + type + ".");
    const host = url.hostname.replace(/^www\./, "");
    if (type === "GitHub" || type === "repository") {
      const parts = url.pathname.replace(/\/$/, "").split("/").slice(1);
      if (host !== "github.com" || !parts[0] || !/^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i.test(parts[0])
          || parts[0].includes("--") || parts.length !== (type === "GitHub" ? 1 : 2)
          || (parts[1] !== undefined && !/^[\w.-]+$/.test(parts[1])))
        fail(422, "Enter a valid GitHub " + (type === "GitHub" ? "profile" : type) + " URL.");
    }
    if (type === "LinkedIn" && (host !== "linkedin.com" || !/^\/in\/[^/]+\/?$/.test(url.pathname)))
      fail(422, "Enter a LinkedIn profile URL.");
    return url.href;
  }
  const username = normalizeUsername(body.username);
  const { skills, interests, experience, availability, open } = body;
  if (!Array.isArray(skills) || !skills.length || skills.length > 15 ||
      skills.some(s => !catalog.skills.includes(s?.name) || !levels.includes(s.level)) ||
      new Set(skills.map(s => s.name)).size !== skills.length)
    fail(422, "Choose 1 to 15 different skills and their levels.");
  if (!Array.isArray(interests) || !interests.length || interests.length > catalog.categories.length ||
      interests.some(c => !catalog.categories.includes(c)) || new Set(interests).size !== interests.length)
    fail(422, "Choose at least one project category without duplicates.");
  if (!levels.includes(experience) || !hours.includes(availability) || typeof open !== "boolean")
    fail(422, "Check your experience, availability and collaboration preferences.");
  const avatar = field("avatar", 90000);
  if (avatar && !/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(avatar))
    fail(422, "Choose a smaller profile picture.");
  return {
    name: field("name", 100, 2), username, headline: field("headline", 120, 1), bio: field("bio", 800, 1),
    github: link(field("github", 256, 1), "GitHub"), linkedin: link(field("linkedin", 256), "LinkedIn"),
    portfolio: link(field("portfolio", 512), "portfolio"), avatar, skills, interests, experience, availability, open,
    repos: field("repos", 2000).split(/\r?\n/).map(s => s.trim()).filter(Boolean)
      .map(s => link(s, "repository")).join("\n")
  };
}

async function save(id, p) {
  try {
    await db.transaction(async query => {
      // Lock the parent before replacing both sets of preferences.
      await query(`update public.profiles set full_name=$2, username=$3, headline=$4, bio=$5,
        github=$6, linkedin=$7, portfolio=$8, repos=$9, experience=$10, availability=$11,
        open_to_collaboration=$12, avatar=$13, onboarded_at=coalesce(onboarded_at,now()), updated_at=now()
        where id=$1`, [id,p.name,p.username,p.headline,p.bio,p.github,p.linkedin,p.portfolio,p.repos,
          p.experience,p.availability,p.open,p.avatar]);
      await query("delete from public.user_skills where user_id=$1", [id]);
      await query("delete from public.user_interests where user_id=$1", [id]);
      // Bind serialized arrays as text so Postgres.js does not JSON-encode them twice.
      await query(`insert into public.user_skills(user_id, skill, proficiency)
        select $1, name, level from jsonb_to_recordset($2::text::jsonb) as s(name text, level text)`,
        [id, JSON.stringify(p.skills)]);
      await query(`insert into public.user_interests(user_id, category)
        select $1, jsonb_array_elements_text($2::text::jsonb)`, [id, JSON.stringify(p.interests)]);
    });
  } catch (error) {
    if (error.code === "23505") fail(409, "That username is taken. Try another.");
    throw error;
  }
}

const profileSQL = `select full_name as name, username, headline, bio, github, linkedin, portfolio,
  exists(select 1 from app_private.github_accounts g where g.member_id=p.id
    and lower(rtrim(p.github,'/')) in ('https://github.com/'||lower(g.login),'https://www.github.com/'||lower(g.login))) as "githubVerified",
  repos, experience, availability, open_to_collaboration as "open", avatar, onboarded_at is not null as complete,
  (select json_agg(json_build_object('name',skill,'level',proficiency) order by skill)
    from public.user_skills where user_id=p.id) as skills,
  (select json_agg(category order by category) from public.user_interests where user_id=p.id) as interests
  from public.profiles p`;

async function profileRequest(action, user, body, member) {
  if (!user) fail(401, "Please log in again.");
  const [profile] = await db(profileSQL + " where p.id=$1", [user.id]);
  if (!profile) fail(404, "Account profile unavailable.");
  if (action === "workspace") {
    if (!profile.complete) fail(403, "Finish onboarding first.");
    const result = { user: { ...user, full_name: profile.name, profile } };
    if (member) {
      const [visible] = await db(profileSQL + " where lower(username)=lower($1) and onboarded_at is not null", [member]);
      result.member = visible || null;
    }
    return result;
  }
  const [catalog] = await db(`select
    (select json_agg(name order by name) from public.skills) as skills,
    (select json_agg(name order by name) from public.project_categories) as categories`);
  if (body !== undefined) {
    if (body?.accountId !== user.id) fail(409, "Your account changed. Reload before saving.");
    await save(user.id, validate(body, catalog));
    return {};
  }
  const [{ email }] = await db("select email from auth.users where id=$1", [user.id]);
  return { user: { ...user, email, profile }, catalog: { ...catalog, levels, hours } };
}

module.exports = { validate, profileRequest, usernameAvailability };

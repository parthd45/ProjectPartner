const test = require("node:test");
const assert = require("node:assert/strict");
const { validate, profileRequest } = require("./profiles");

const catalog = { skills: ["React", "C++"], categories: ["Research"] };
const sample = {
  username: "Alex_01", name: " Alex Chen ", headline: "Developer", bio: "Building tools",
  github: "https://github.com/alex", experience: "Intermediate", availability: "5–10 hours/week",
  skills: [{ name: "React", level: "Beginner" }], interests: ["Research"], open: false
};

test("normalize public fields and discard client-supplied account data", () => {
  const result = validate({ ...sample, email: "private", id: "another" }, catalog);
  assert.equal(result.username, "alex_01");
  assert.equal(result.name, "Alex Chen");
  assert.equal(result.open, false);
  assert.equal(result.email, undefined);
  assert.equal(result.id, undefined);
});

test("enforce required fields, catalog choices and proficiency", () => {
  for (const change of [
    { name: " " }, { bio: "" }, { headline: "" }, { username: "a!" }, { open: "yes" },
    { experience: "" }, { availability: "" }, { interests: [] }, { interests: ["Other"] },
    { skills: [] }, { skills: [...sample.skills, ...sample.skills] },
    { skills: [{ name: "Other", level: "Expert" }] }, { skills: [{ name: "React", level: "" }] }
  ]) assert.throws(() => validate({ ...sample, ...change }, catalog), { httpStatus: 422 });
});

test("require a GitHub profile and validate optional links separately", () => {
  for (const change of [
    { github: "" }, { github: "https://github.com/" }, { github: "https://github.com/alex/repo" },
    { github: "https://github.com.example.org/alex" }, { github: "https://github.com@other.com/alex" },
    { linkedin: "https://example.org/in/alex" }, { portfolio: "javascript:void(0)" },
    { repos: "https://github.com/alex" }
  ]) assert.throws(() => validate({ ...sample, ...change }, catalog), { httpStatus: 422 });
});

test("require authentication before profile and workspace access", async () => {
  for (const action of ["workspace", "profile"]) {
    await assert.rejects(profileRequest(action, null), { httpStatus: 401 });
  }
});

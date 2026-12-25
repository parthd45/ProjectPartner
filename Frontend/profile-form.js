function setupProfileForm(form, { user, catalog }) {
  const profile = user.profile;
  const setup = form.id === "onboardingForm";
  form.className = "profile-editor";
  form.replaceChildren();
  const make = (tag, text = "") => {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  };
  form.append(make("p", "Signed-in members can see your profile. Your account email stays private. All fields are required unless marked optional."));
  function field(label, name, type, max, optional = false) {
    const wrap = make("label", label + (optional ? " (optional)" : ""));
    const el = make(Array.isArray(type) ? "select" : type === "textarea" ? "textarea" : "input");
    if (el.tagName === "INPUT") el.type = type;
    if (Array.isArray(type)) {
      el.add(new Option("Choose…", ""));
      type.forEach(v => el.add(new Option(v, v)));
    }
    el.name = name;
    el.required = !optional;
    if (max) el.maxLength = max;
    el.value = profile[name] || "";
    wrap.append(el);
    form.append(wrap);
    return el;
  }
  const email = field("Account email", "email", "email");
  email.value = user.email;
  email.readOnly = true;
  field("Display name", "name", "text", 100).minLength = 2;
  const username = field("Username", "username", "text", 30);
  username.pattern = "[a-zA-Z0-9_]{3,30}";
  username.title = "3 to 30 letters, numbers or underscores";
  username.placeholder = "e.g. dev_alex";
  username.autocapitalize = "none";
  username.spellcheck = false;
  const status = make("small");
  status.id = "usernameStatus";
  status.setAttribute("role", "status");
  username.setAttribute("aria-describedby", status.id);
  username.parentElement.append(status);
  let timer, revision = 0, pending;
  const own = profile.username?.toLowerCase();
  const current = () => username.value.toLowerCase();
  function show(state, text) {
    status.dataset.state = state;
    status.textContent = text;
    username.setAttribute("aria-invalid", String(state === "taken" || state === "invalid"));
  }
  function taken() {
    show("taken", "@" + current() + " is already taken. Try another.");
  }
  async function check(name, version) {
    show("checking", "Checking availability...");
    try {
      const result = await accountApi("username-availability", { accountId: user.id, username: name });
      if (version !== revision || current() !== name) return;
      if (result.username !== name || typeof result.available !== "boolean") throw new Error();
      if (result.available) show("available", "@" + name + " is available");
      else taken();
    } catch (err) {
      if (version !== revision || current() !== name) return;
      if (err.status === 401) return location.replace("./login.html");
      show("unknown", err.status === 429 ? "Too many checks. Try again in a minute." :
        "Could not check now. We will check when you save.");
    }
  }
  function startCheck() {
    clearTimeout(timer);
    pending = check(current(), revision);
  }
  username.addEventListener("input", () => {
    clearTimeout(timer);
    revision++;
    pending = null;
    const name = current();
    if (!name) return show("idle", username.title);
    if (username.validity.patternMismatch) return show("invalid", username.title);
    if (name === own) return show("own", "Your current username");
    show("waiting", "");
    timer = setTimeout(startCheck, 500);
  });
  async function usernameReady() {
    const version = revision;
    if (status.dataset.state === "waiting") startCheck();
    if (pending) await pending;
    if (version !== revision) return false;
    if (status.dataset.state !== "taken") return true;
    username.focus();
    return false;
  }

  field("Professional headline", "headline", "text", 120).placeholder = "e.g. Product designer building open-source tools";
  field("Bio", "bio", "textarea", 800);
  field("GitHub profile URL", "github", "url", 256).placeholder = "https://github.com/username";
  field("Experience", "experience", catalog.levels);
  field("Weekly availability", "availability", catalog.hours);

  const selected = new Map((profile.skills || []).map(s => [s.name, s.level]));
  const search = make("input");
  search.type = "search";
  search.placeholder = "Search skills";
  search.setAttribute("aria-label", "Search skills");
  const choices = make("div");
  choices.className = "skill-options";
  const levels = make("div");
  const count = make("strong");
  count.setAttribute("aria-live", "polite");
  const empty = make("p", "No matching skills. Try a different search.");
  empty.hidden = true;
  form.append(count, search, choices, empty, levels);
  function displaySkills() {
    count.textContent = "Skills (" + selected.size + "/15) · Select at least one";
    levels.replaceChildren();
    for (const [name, level] of selected) {
      const row = make("div");
      row.className = "level-row";
      const select = make("select");
      select.setAttribute("aria-label", name + " proficiency");
      catalog.levels.forEach(v => select.add(new Option(v, v)));
      select.value = level;
      select.onchange = () => selected.set(name, select.value);
      const remove = make("button", "×");
      remove.type = "button";
      remove.setAttribute("aria-label", "Remove " + name);
      remove.onclick = () => { selected.delete(name); displaySkills(); };
      row.append(make("span", name), select, remove);
      levels.append(row);
    }
    for (const btn of choices.children) {
      const active = selected.has(btn.textContent);
      btn.setAttribute("aria-pressed", String(active));
      btn.disabled = !active && selected.size >= 15;
    }
  }
  for (const name of catalog.skills) {
    const btn = make("button", name);
    btn.type = "button";
    btn.onclick = () => {
      if (selected.has(name)) selected.delete(name);
      else selected.set(name, catalog.levels[0]);
      displaySkills();
    };
    choices.append(btn);
  }
  search.oninput = () => {
    for (const btn of choices.children)
      btn.hidden = !btn.textContent.toLowerCase().includes(search.value.trim().toLowerCase());
    empty.hidden = !!choices.querySelector("button:not([hidden])");
  };
  search.onkeydown = e => { if (e.key === "Enter") e.preventDefault(); };
  displaySkills();

  function checkbox(container, name, value, checked) {
    const label = make("label");
    const box = make("input");
    box.type = "checkbox";
    box.name = name;
    box.value = value;
    box.checked = checked;
    label.append(box, value);
    container.append(label);
    return box;
  }
  const interests = make("div");
  interests.className = "interest-options";
  form.append(make("strong", "Project interests · Select at least one"), interests);
  for (const c of catalog.categories) checkbox(interests, "interests", c, profile.interests?.includes(c));
  const open = checkbox(form, "open", "Open to collaboration", profile.open);
  field("LinkedIn URL", "linkedin", "url", 256, true);
  field("Portfolio URL", "portfolio", "url", 512, true);
  field("GitHub repositories, one URL per line", "repos", "textarea", 2000, true);

  const photo = field("Profile picture", "picture", "file", null, true);
  photo.accept = "image/jpeg,image/png,image/webp";
  const preview = make("img");
  preview.alt = "Profile picture";
  preview.width = preview.height = 72;
  const remove = make("button", "Remove picture");
  remove.type = "button";
  function picture(src) {
    preview.hidden = remove.hidden = !src;
    if (src) preview.src = src;
    else preview.removeAttribute("src");
  }
  picture(profile.avatar);
  remove.onclick = () => { photo.value = ""; picture(""); };
  const message = make("p");
  message.setAttribute("role", "alert");
  const save = make("button", setup ? "Finish setup" : "Save changes");
  save.type = "submit";
  form.append(preview, remove, message, save);
  photo.onchange = async () => {
    const file = photo.files[0];
    if (!file) return;
    save.disabled = photo.disabled = remove.disabled = true;
    message.textContent = "";
    try {
      if (file.size > 5000000 || !["image/jpeg","image/png","image/webp"].includes(file.type)) throw Error();
      const image = await createImageBitmap(file);
      const canvas = make("canvas");
      canvas.width = canvas.height = 192;
      const size = Math.min(image.width, image.height);
      canvas.getContext("2d").drawImage(image, (image.width-size)/2, (image.height-size)/2, size, size, 0, 0, 192, 192);
      image.close();
      picture(canvas.toDataURL("image/jpeg", 0.85));
    } catch {
      photo.value = "";
      message.textContent = "Choose a JPEG, PNG or WebP image up to 5 MB.";
    } finally {
      save.disabled = photo.disabled = remove.disabled = false;
    }
  };
  const submitProfile = async event => {
    event.preventDefault();
    if (save.disabled) return;
    if (!setup && (!await usernameReady() || save.disabled || !form.reportValidity())) return;
    const fields = new FormData(form);
    fields.delete("picture");
    fields.delete("email");
    const body = {
      ...Object.fromEntries(fields), accountId: user.id, open: open.checked,
      avatar: preview.getAttribute("src") || "", interests: fields.getAll("interests"),
      skills: Array.from(selected, ([name, level]) => ({name, level}))
    };
    if (!selected.size || !body.interests.length) {
      message.textContent = "Choose at least one skill and one project interest.";
      return;
    }
    save.disabled = true;
    message.textContent = "Saving…";
    try {
      await accountApi("profile", body);
      location.replace(setup ? "./dashboard.html" : "./profile.html");
    } catch (error) {
      if (error.status === 401) return location.replace("./login.html");
      if (error.status === 409 && /username/i.test(error.message) && current() === body.username.toLowerCase()) {
        revision++;
        taken();
        if (!setup) username.focus();
      }
      message.textContent = error.message;
      save.disabled = false;
    }
  };
  form.onsubmit = submitProfile;
  return { selected, choices, levels, search, count, empty, interests, open, photo, preview, remove, message, save, submitProfile, usernameReady };
}

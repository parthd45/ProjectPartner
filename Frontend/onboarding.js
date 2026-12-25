openWorkspace((user, key, data) => {
  const id = name => document.getElementById(name);
  const form = id("onboardingForm");
  const { selected, choices, levels, search, count, empty, interests, open, photo,
    preview, remove, message, save, submitProfile } = setupProfileForm(form, data);
  const field = name => form.elements.namedItem(name);
  const label = name => field(name).parentElement;
  const make = (tag, text, cls) => {
    const node = document.createElement(tag);
    node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };
  const button = text => {
    const node = make("button", text);
    node.type = "button";
    return node;
  };
  const group = (...items) => {
    const row = make("div", "", "pair");
    row.append(...items);
    return row;
  };
  const portrait = make("div", "", "portrait");
  const upload = photo.parentElement;
  upload.firstChild.textContent = "Upload photo";
  const photoRow = make("div", "", "photo-row");
  const initials = make("span");
  portrait.append(initials, preview);
  const controls = make("div");
  controls.append(upload, remove, make("small", "Optional · JPG, PNG or WebP up to 5 MB"));
  photoRow.append(portrait, controls);
  const bioCount = make("small", "", "counter");
  label("bio").append(bioCount);
  field("bio").placeholder = "What do you enjoy building? What would you like to learn?";
  field("headline").placeholder = "e.g. Frontend developer";
  field("username").placeholder = "your_username";
  field("linkedin").placeholder = "https://www.linkedin.com/in/username";
  field("portfolio").placeholder = "https://yourwebsite.com";
  field("repos").placeholder = "https://github.com/username/project";
  const steps = [
    ["Profile", "Let’s get to know you", "Members can see your profile. Your email stays private.",
      photoRow, group(label("name"), label("username")), label("headline"), label("bio")],
    ["Skills", "What do you do best?", "Choose up to 15 skills and set your level for each.",
      label("experience"), count, search, choices, empty, levels],
    ["Interests", "What would you like to build?", "Pick the kinds of projects you’d like to join.",
      make("strong", "Project interests · Select at least one"), interests, label("availability"), open.parentElement],
    ["Links", "Share your work", "Add your GitHub profile so teammates can explore your work.",
      label("github"), label("linkedin"), label("portfolio"), label("repos")]
  ];
  const back = button("←  Back");
  const actions = make("div", "", "actions");
  actions.append(back, save);
  const email = label("email");
  email.hidden = true;
  form.replaceChildren(email);
  let current = 0;
  const panels = steps.map(([name, title, intro, ...nodes], index) => {
    const tab = button(name);
    tab.onclick = () => go(index);
    id("steps").append(tab);
    const panel = make("div", "", "step");
    panel.append(...nodes);
    form.append(panel);
    return panel;
  });
  form.append(message, actions);
  function go(index, focus = true) {
    current = index;
    message.textContent = "";
    panels.forEach((panel, i) => {
      panel.hidden = i !== index;
      const tab = id("steps").children[i];
      tab.disabled = i > index;
      tab.setAttribute("aria-current", i === index ? "step" : "false");
      tab.classList.toggle("done", i < index);
    });
    id("stepTitle").textContent = steps[index][1];
    id("stepIntro").textContent = steps[index][2];
    back.hidden = index === 0;
    save.textContent = index === 3 ? "Finish setup  →" : "Continue  →";
    if (focus) {
      id("stepTitle").focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }
  back.onclick = () => go(current - 1);
  form.onsubmit = async event => {
    event.preventDefault();
    if (save.disabled) return;
    for (const control of panels[current].querySelectorAll("input,textarea,select")) {
      if (control.required) control.setCustomValidity(control.value.trim() ? "" : "Please complete this field.");
      if (!control.reportValidity()) return;
    }
    if (current === 1 && !selected.size) return message.textContent = "Choose at least one skill.";
    if (current === 2 && !interests.querySelector(":checked")) return message.textContent = "Choose at least one project interest.";
    if (current < 3) return go(current + 1);
    back.disabled = true;
    id("steps").inert = true;
    await submitProfile(event);
    back.disabled = false;
    id("steps").inert = false;
    if (save.disabled) return;
    const error = message.textContent;
    if (/username|headline|bio|your name/i.test(error)) {
      go(0);
      message.textContent = error;
      field(/username/i.test(error) ? "username" : "name").focus();
    }
  };

  function update() {
    const name = field("name").value.trim() || "Your name";
    initials.textContent = name.split(/\s+/).slice(0,2).map(word => word[0]).join("").toUpperCase();
    initials.hidden = !preview.hidden;
    if (preview.hidden) id("avatar").textContent = initials.textContent;
    else if (id("avatar").firstElementChild?.src !== preview.src) id("avatar").replaceChildren(preview.cloneNode());
    id("display").textContent = name;
    id("handle").textContent = "@" + (field("username").value.trim().toLowerCase() || "username");
    id("tagline").textContent = field("headline").value.trim() || "Your headline will appear here";
    bioCount.textContent = field("bio").value.length + " / 800";
    const skills = Array.from(selected.keys());
    if (skills.length > 4) skills.splice(4, Infinity, "+" + (skills.length - 4));
    id("tags").replaceChildren(...skills.map(skill => make("span", skill)));
    id("availability").textContent = [open.checked ? "Open to collaboration" : "Unavailable for projects",
      field("availability").value].filter(Boolean).join(" · ");
    id("availability").classList.toggle("closed", !open.checked);
  }
  form.addEventListener("input", event => {
    event.target.setCustomValidity("");
    if (!save.disabled) message.textContent = "";
    update();
  });
  new MutationObserver(() => {
    if (current === 1 && selected.size) message.textContent = "";
    update();
  }).observe(levels, { childList: true });
  new MutationObserver(update).observe(preview, { attributes: true });
  const close = id("closePreview");
  function togglePreview(show) {
    id("preview").classList.toggle("visible", show);
    document.querySelector(".editor").inert = show;
    (show ? close : id("showPreview")).focus();
  }
  id("showPreview").onclick = () => togglePreview(true);
  close.onclick = () => togglePreview(false);
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && id("preview").classList.contains("visible")) togglePreview(false);
  });
  matchMedia("(min-width: 901px)").onchange = () => togglePreview(false);
  go(0, false);
  update();
});

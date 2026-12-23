"use strict";

const BAG_KEY = "calm-labor-hospital-bag-v1";

function parseBag(raw) {
  if (!raw) return { checked: [], custom: [] };
  const saved = JSON.parse(raw);
  if (!saved || typeof saved !== "object") throw new Error("Invalid checklist");
  return {
    checked: Array.isArray(saved.checked) ? saved.checked.filter(id => typeof id === "string") : [],
    custom: Array.isArray(saved.custom) ? saved.custom.filter(item =>
      item && typeof item.id === "string" && typeof item.group === "string" &&
      typeof item.title === "string" && item.title.trim().length > 0 && item.title.length <= 100
    ) : []
  };
}

function initBag() {
  const checklist = document.querySelector("#hospital-checklist");
  if (!checklist) return;
  const notice = document.querySelector("#bag-storage-notice");
  const groups = new Map([...checklist.querySelectorAll(".bag-group")].map(group =>
    [group.dataset.group, group]
  ));
  let state = { checked: [], custom: [] };
  try {
    state = parseBag(localStorage.getItem(BAG_KEY));
  } catch {
    notice.hidden = false;
  }

  function save() {
    try {
      localStorage.setItem(BAG_KEY, JSON.stringify(state));
    } catch {
      notice.hidden = false;
    }
  }

  function renderCustom() {
    for (const row of checklist.querySelectorAll("[data-custom-item]")) row.remove();
    for (const item of state.custom) {
      const group = groups.get(item.group);
      if (!group) continue;
      const row = document.createElement("li");
      row.dataset.customItem = item.id;
      const label = document.createElement("label");
      const check = document.createElement("input");
      check.type = "checkbox";
      check.dataset.item = item.id;
      const title = document.createElement("span");
      title.textContent = item.title;
      label.append(check, title);
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "text-button bag-remove";
      remove.textContent = "Remove";
      remove.setAttribute("aria-label", "Remove " + item.title);
      remove.addEventListener("click", () => {
        state.custom = state.custom.filter(candidate => candidate.id !== item.id);
        state.checked = state.checked.filter(id => id !== item.id);
        save();
        renderCustom();
        update();
      });
      row.append(label, remove);
      group.querySelector(".bag-list").append(row);
    }
  }

  function update() {
    const checks = [...checklist.querySelectorAll("input[type=checkbox]")];
    const packed = new Set(state.checked);
    for (const check of checks) check.checked = packed.has(check.dataset.item);
    const count = checks.filter(check => check.checked).length;
    document.querySelector("#packed-count").textContent = count + " of " + checks.length + " packed";
    const progress = document.querySelector("#bag-progress");
    progress.max = checks.length;
    progress.value = count;
    document.querySelector("#bag-reset").disabled = count === 0 && state.custom.length === 0;
  }

  checklist.addEventListener("change", event => {
    const check = event.target;
    if (!check.matches("input[type=checkbox]")) return;
    if (check.checked) {
      state.checked = [...new Set([...state.checked, check.dataset.item])];
    } else {
      state.checked = state.checked.filter(id => id !== check.dataset.item);
    }
    save();
    update();
  });

  for (const [groupId, group] of groups) {
    const form = group.querySelector("form");
    const input = form.querySelector("input");
    const add = form.querySelector("button");
    add.disabled = true;
    input.addEventListener("input", () => {
      input.setCustomValidity("");
      add.disabled = !input.value.trim();
    });
    form.addEventListener("submit", event => {
      event.preventDefault();
      const title = input.value.trim();
      if (!title) return;
      const existing = [...group.querySelectorAll(".bag-list label span")].map(item =>
        item.textContent.trim().toLocaleLowerCase()
      );
      if (existing.includes(title.toLocaleLowerCase())) {
        input.setCustomValidity("Already in your list");
        input.reportValidity();
        return;
      }
      state.custom.push({
        id: "custom-" + (globalThis.crypto?.randomUUID?.() || Date.now() + "-" + Math.random().toString(36).slice(2)),
        group: groupId,
        title
      });
      input.value = "";
      add.disabled = true;
      save();
      renderCustom();
      update();
      input.focus();
    });
  }

  document.querySelector("#bag-reset").addEventListener("click", () => {
    if (!window.confirm("Reset your hospital bag? This clears checkmarks and removes custom items.")) return;
    state = { checked: [], custom: [] };
    save();
    renderCustom();
    update();
  });
  document.querySelector("#bag-print").addEventListener("click", () => window.print());
  window.addEventListener("storage", event => {
    if (event.key !== BAG_KEY && event.key !== null) return;
    try {
      state = parseBag(event.newValue);
      renderCustom();
      update();
    } catch {
      notice.hidden = false;
    }
  });
  renderCustom();
  update();
}

if (typeof document !== "undefined") initBag();
if (typeof module !== "undefined") module.exports = { parseBag };

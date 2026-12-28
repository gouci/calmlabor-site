"use strict";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const TIMER_KEY = "calm-labor-timer-v1";

function duration(record) {
  return record.end - record.start;
}

function chronological(records) {
  return [...records].sort((a, b) => a.start - b.start);
}

function displayableFrequency(current, previous) {
  const gap = current.start - previous.start;
  const day = new Date(current.start);
  const previousDay = new Date(previous.start);
  if (gap <= 0 || gap > 2 * HOUR || day.toDateString() !== previousDay.toDateString()) return null;
  return gap;
}

function average(values) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

// Same eligibility and start-to-start calculation as lib/logic/contraction_stats.dart.
function lastHourStats(records, now) {
  const recent = chronological(records.filter(record =>
    record.end <= now && record.start >= now - HOUR && record.start <= now
  ));
  const eligible = recent.filter(record => duration(record) >= 3 * SECOND);
  const frequencies = eligible.slice(1).map((current, index) =>
    displayableFrequency(current, eligible[index])
  ).filter(gap => gap !== null);
  return {
    count: recent.length,
    averageDuration: average(eligible.map(duration)),
    averageFrequency: average(frequencies)
  };
}

// Calm Labor's default 5-1-1 guidance, using the same consecutive-record and
// recency conditions as the app. Short recorded taps never enter this calculation.
function guidanceStage(records, now) {
  const completed = chronological(records.filter(record =>
    duration(record) >= 10 * SECOND && record.end <= now
  ));
  if (completed.length < 2) return null;
  const target = 5 * MINUTE;
  const minimumDuration = MINUTE;
  const sustain = HOUR;
  const allowance = 2 * MINUTE;
  const longestGap = 2 * HOUR;
  const readyTarget = target + allowance;
  const latest = completed.at(-1);
  const sinceEnd = now - latest.end;
  if (sinceEnd > readyTarget || sinceEnd > longestGap) return null;

  if (sinceEnd <= target && duration(latest) >= minimumDuration) {
    for (let i = completed.length - 2; i >= 0; i--) {
      const record = completed[i];
      const gap = completed[i + 1].start - record.start;
      if (duration(record) < minimumDuration || gap <= 0 || gap > target || gap > longestGap) break;
      if (latest.end - record.start >= sustain) return "call";
    }
  }

  let shortest = longestGap;
  let longest = 0;
  for (let i = completed.length - 2; i >= 0; i--) {
    const gap = completed[i + 1].start - completed[i].start;
    if (gap <= 0 || gap > longestGap) return null;
    shortest = Math.min(shortest, gap);
    longest = Math.max(longest, gap);
    if (longest - shortest > allowance) return null;
    const span = latest.start - completed[i].start;
    const gapCount = completed.length - 1 - i;
    if (span >= 30 * MINUTE && gapCount >= 3) {
      return span <= readyTarget * gapCount ? "ready" : null;
    }
  }
  return null;
}

function formatDuration(milliseconds) {
  if (milliseconds === null) return "—";
  const seconds = Math.max(0, Math.floor(milliseconds / SECOND));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const remainder = String(seconds % 60).padStart(2, "0");
  return hours ? hours + ":" + String(minutes).padStart(2, "0") + ":" + remainder
    : minutes + ":" + remainder;
}

function validTime(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 8640000000000000;
}

function parseSession(raw) {
  if (!raw) return { records: [], running: null };
  const saved = JSON.parse(raw);
  if (!saved || typeof saved !== "object") throw new Error("Invalid session");
  const records = Array.isArray(saved.records) ? saved.records.filter(record =>
    record && typeof record.id === "string" && validTime(record.start) &&
    validTime(record.end) && record.end >= record.start
  ) : [];
  return { records, running: validTime(saved.running) ? saved.running : null };
}

function initTimer() {
  const timer = document.querySelector("#timer");
  if (!timer) return;
  const custom = (typeof window !== "undefined" && window.CALM_LABOR_TIMER_I18N) || {};
  const i18n = {
    locale: custom.locale || document.documentElement.lang || undefined,
    start: custom.start || "START",
    stop: custom.stop || "STOP",
    idleStatus: custom.idleStatus || "Tap Start when a contraction begins",
    runningStatus: custom.runningStatus || "Contraction in progress",
    deleteLabel: custom.deleteLabel || "Delete",
    deleteAriaPrefix: custom.deleteAriaPrefix || "Delete contraction starting ",
    resetConfirm: custom.resetConfirm || "Reset this timer? All contractions in this browser session will be deleted.",
    guidance: {
      idle: (custom.guidance && custom.guidance.idle) || ["Keep timing", "Record contractions to see whether a regular pattern emerges. Follow your care team's own guidance."],
      ready: (custom.guidance && custom.guidance.ready) || ["Get ready", "Your contractions are becoming regular. Check your hospital bag and keep timing. Call your care team earlier if they advised you to."],
      call: (custom.guidance && custom.guidance.call) || ["Time to call your care team", "Your recorded contractions match the 5-1-1 timing rule. Contact your maternity unit or care team for advice on when and where to go."]
    }
  };

  const button = timer.querySelector("#timer-toggle");
  const display = timer.querySelector("#timer-display");
  const status = timer.querySelector("#timer-status");
  const reset = timer.querySelector("#timer-reset");
  const rows = timer.querySelector("#session-rows");
  const empty = timer.querySelector("#session-empty");
  const rule = timer.querySelector("#rule-indicator");
  const guidanceTitle = timer.querySelector("#guidance-title");
  const guidanceBody = timer.querySelector("#guidance-body");
  const storageNotice = timer.querySelector("#timer-storage-notice");

  let state = { records: [], running: null };
  function storageError() {
    storageNotice.hidden = false;
  }
  try {
    state = parseSession(localStorage.getItem(TIMER_KEY));
  } catch {
    storageError();
  }

  function save() {
    try {
      localStorage.setItem(TIMER_KEY, JSON.stringify(state));
    } catch {
      storageError();
    }
  }

  function renderRecords() {
    rows.replaceChildren();
    const ordered = chronological(state.records);
    const dateFormat = new Intl.DateTimeFormat(i18n.locale, { month: "short", day: "numeric" });
    const timeFormat = new Intl.DateTimeFormat(i18n.locale, { hour: "numeric", minute: "2-digit", second: "2-digit" });
    for (let index = ordered.length - 1; index >= 0; index--) {
      const record = ordered[index];
      const row = document.createElement("tr");
      const time = document.createElement("time");
      time.dateTime = new Date(record.start).toISOString();
      time.textContent = timeFormat.format(record.start);
      const timeCell = row.insertCell();
      timeCell.append(time);
      if (new Date(record.start).toDateString() !== new Date().toDateString()) {
        const date = document.createElement("span");
        date.className = "record-date";
        date.textContent = dateFormat.format(record.start);
        timeCell.append(date);
      }
      row.insertCell().textContent = formatDuration(duration(record));
      row.insertCell().textContent = index ? formatDuration(displayableFrequency(record, ordered[index - 1])) : "—";
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "text-button";
      remove.textContent = i18n.deleteLabel;
      remove.setAttribute("aria-label", i18n.deleteAriaPrefix + time.textContent);
      remove.addEventListener("click", () => {
        state.records = state.records.filter(item => item.id !== record.id);
        save();
        renderRecords();
        update();
      });
      row.insertCell().append(remove);
      rows.append(row);
    }
    empty.hidden = ordered.length > 0;
  }

  function setText(element, value) {
    if (element.textContent !== value) element.textContent = value;
  }

  function update() {
    const now = Date.now();
    const active = state.running !== null;
    setText(display, formatDuration(active ? Math.max(now - state.running, 0) : 0));
    setText(button, active ? i18n.stop : i18n.start);
    button.dataset.running = String(active);
    setText(status, active ? i18n.runningStatus : i18n.idleStatus);
    reset.disabled = !active && !state.records.length;
    const stats = lastHourStats(state.records, now);
    setText(timer.querySelector("#hour-count"), String(stats.count));
    setText(timer.querySelector("#avg-duration"), formatDuration(stats.averageDuration));
    setText(timer.querySelector("#avg-frequency"), formatDuration(stats.averageFrequency));
    const stage = guidanceStage(state.records, now) || "idle";
    if (rule.dataset.stage !== stage) {
      rule.dataset.stage = stage;
      const [title, body] = i18n.guidance[stage];
      guidanceTitle.textContent = title;
      guidanceBody.textContent = body;
    }
  }

  button.addEventListener("click", () => {
    const now = Date.now();
    if (state.running === null) {
      state.running = now;
    } else {
      state.records.push({
        id: globalThis.crypto?.randomUUID?.() || String(now) + "-" + Math.random().toString(36).slice(2),
        start: state.running,
        end: Math.max(now, state.running)
      });
      state.running = null;
      renderRecords();
    }
    save();
    update();
  });
  reset.addEventListener("click", () => {
    if (!window.confirm(i18n.resetConfirm)) return;
    state = { records: [], running: null };
    save();
    renderRecords();
    update();
  });
  window.addEventListener("storage", event => {
    if (event.key !== TIMER_KEY && event.key !== null) return;
    try {
      state = parseSession(event.newValue);
      renderRecords();
      update();
    } catch {
      storageError();
    }
  });
  document.addEventListener("visibilitychange", update);
  button.disabled = false;
  renderRecords();
  update();
  window.setInterval(update, 250);
}

if (typeof document !== "undefined") initTimer();
if (typeof module !== "undefined") {
  module.exports = { duration, displayableFrequency, lastHourStats, guidanceStage, formatDuration, parseSession };
}

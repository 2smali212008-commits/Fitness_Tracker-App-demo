"use strict";

// Keep this key identical to the Dashboard and Add Activity pages.
const ACTIVITY_KEY = "fitnessActivities";
const numberFormat = new Intl.NumberFormat();

const typeEmojis = {
  "Walking": "🚶",
  "Running": "🏃",
  "Cycling": "🚴",
  "Gym Workout": "🏋️",
  "Yoga": "🧘",
  "Swimming": "🏊",
  "Sports": "⚽",
  "Other": "✨"
};

let activities = [];
let toastTimer;

const $ = id => document.getElementById(id);

function readActivities() {
  try {
    const raw = localStorage.getItem(ACTIVITY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error("Stored activities must be an array.");
    return parsed.filter(item => item && typeof item === "object");
  } catch (error) {
    showToast("Could not read saved activities. Check LocalStorage data.", true);
    return [];
  }
}

function writeActivities(nextActivities) {
  try {
    localStorage.setItem(ACTIVITY_KEY, JSON.stringify(nextActivities));
    activities = nextActivities;
    return true;
  } catch (error) {
    showToast("Could not save changes. LocalStorage may be unavailable or full.", true);
    return false;
  }
}

function numeric(value) {
  const result = Number(value);
  return Number.isFinite(result) && result > 0 ? result : 0;
}

function dateKey(value) {
  const match = String(value || "").match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}-${String(parsed.getDate()).padStart(2, "0")}`;
}

function todayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function formatDate(value) {
  const key = dateKey(value);
  if (!key) return "Unknown date";
  const date = new Date(`${key}T12:00:00`);
  return new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric" }).format(date);
}

function formatDuration(totalMinutes) {
  const total = Math.floor(numeric(totalMinutes));
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (!hours) return `${minutes} min`;
  if (!minutes) return `${hours} hr`;
  return `${hours} hr ${minutes} min`;
}

function showToast(text, isError = false) {
  const toast = $("toast");
  toast.textContent = text;
  toast.style.background = isError ? "#7F1D1D" : "#14532D";
  toast.style.borderColor = isError ? "#EF444466" : "#22C55E66";
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 3200);
}

function updateSummary() {
  const totals = activities.reduce((sum, item) => {
    sum.calories += numeric(item.calories);
    sum.duration += numeric(item.duration);
    sum.steps += numeric(item.steps);
    return sum;
  }, { calories: 0, duration: 0, steps: 0 });

  $("total-activities").textContent = numberFormat.format(activities.length);
  $("total-calories").textContent = numberFormat.format(totals.calories);
  $("total-duration").textContent = formatDuration(totals.duration);
  $("total-steps").textContent = numberFormat.format(totals.steps);
}

function matchesDate(activity, filter) {
  const key = dateKey(activity.date);
  if (!key) return false;

  if (filter === "all") return true;
  if (filter === "today") return key === todayKey();

  if (filter === "7" || filter === "30") {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (Number(filter) - 1));
    const startKey = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}`;
    return key >= startKey && key <= todayKey();
  }

  if (filter === "custom") {
    const from = $("date-from").value;
    const to = $("date-to").value;
    if (from && key < from) return false;
    if (to && key > to) return false;
    return true;
  }
  return true;
}

function getVisibleActivities() {
  const query = $("search").value.trim().toLowerCase();
  const type = $("type-filter").value;
  const dateFilter = $("date-filter").value;
  const sort = $("sort-filter").value;

  const result = activities.filter(item => {
    const name = String(item.name || "").toLowerCase();
    const activityType = String(item.type || "Other");
    return (!query || name.includes(query) || activityType.toLowerCase().includes(query))
      && (type === "all" || activityType === type)
      && matchesDate(item, dateFilter);
  });

  result.sort((a, b) => {
    if (sort === "oldest") return dateKey(a.date).localeCompare(dateKey(b.date));
    if (sort === "calories") return numeric(b.calories) - numeric(a.calories);
    if (sort === "duration") return numeric(b.duration) - numeric(a.duration);
    if (sort === "steps") return numeric(b.steps) - numeric(a.steps);
    return dateKey(b.date).localeCompare(dateKey(a.date));
  });
  return result;
}

function makeButton(label, className, handler) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `button button-small ${className}`;
  button.textContent = label;
  button.addEventListener("click", handler);
  return button;
}

function makeRecordCard(item) {
  const card = document.createElement("article");
  card.className = "record-card";

  const head = document.createElement("div");
  head.className = "record-head";

  const emoji = document.createElement("span");
  emoji.className = "activity-emoji";
  emoji.textContent = typeEmojis[item.type] || "✨";

  const titleWrap = document.createElement("div");
  titleWrap.style.minWidth = "0";

  const name = document.createElement("div");
  name.className = "activity-name";
  name.textContent = item.name || item.type || "Activity";

  const type = document.createElement("div");
  type.style.marginTop = "4px";
  const pill = document.createElement("span");
  pill.className = "type-pill";
  pill.textContent = item.type || "Other";
  type.append(pill);

  titleWrap.append(name, type);
  head.append(emoji, titleWrap);

  const date = document.createElement("div");
  date.style.marginTop = "10px";
  date.style.color = "#9CA3AF";
  date.style.fontSize = "10px";
  date.textContent = `📅 ${formatDate(item.date)}`;

  const metrics = document.createElement("div");
  metrics.className = "record-meta";
  [
    ["Duration", `${numberFormat.format(numeric(item.duration))} min`],
    ["Steps", numberFormat.format(numeric(item.steps))],
    ["Calories", `${numberFormat.format(numeric(item.calories))} kcal`]
  ].forEach(([label, value]) => {
    const cell = document.createElement("div");
    const small = document.createElement("span");
    small.textContent = label;
    const strong = document.createElement("strong");
    strong.textContent = value;
    cell.append(small, strong);
    metrics.append(cell);
  });

  const actions = document.createElement("div");
  actions.className = "actions";
  actions.append(
    makeButton("✏️ Edit", "button-blue", () => openEdit(item.id)),
    makeButton("🗑 Delete", "button-red", () => deleteActivity(item.id))
  );

  card.append(head, date, metrics, actions);
  return card;
}

function renderTableRow(item) {
  const row = document.createElement("tr");

  const activityCell = document.createElement("td");
  const activity = document.createElement("div");
  activity.className = "activity-cell";
  const emoji = document.createElement("span");
  emoji.className = "activity-emoji";
  emoji.textContent = typeEmojis[item.type] || "✨";

  const description = document.createElement("div");
  description.style.minWidth = "0";
  const name = document.createElement("div");
  name.className = "activity-name";
  name.textContent = item.name || item.type || "Activity";

  description.append(name);
  if (item.notes) {
    const note = document.createElement("div");
    note.className = "activity-notes";
    note.textContent = item.notes;
    note.title = item.notes;
    description.append(note);
  }
  activity.append(emoji, description);
  activityCell.append(activity);

  const typeCell = document.createElement("td");
  const pill = document.createElement("span");
  pill.className = "type-pill";
  pill.textContent = item.type || "Other";
  typeCell.append(pill);

  const dateCell = document.createElement("td");
  dateCell.textContent = formatDate(item.date);
  const durationCell = document.createElement("td");
  durationCell.textContent = `${numberFormat.format(numeric(item.duration))} min`;
  const stepsCell = document.createElement("td");
  stepsCell.textContent = numberFormat.format(numeric(item.steps));
  const caloriesCell = document.createElement("td");
  caloriesCell.textContent = `${numberFormat.format(numeric(item.calories))} kcal`;

  const actionsCell = document.createElement("td");
  const actions = document.createElement("div");
  actions.className = "actions";
  actions.append(
    makeButton("Edit", "button-blue", () => openEdit(item.id)),
    makeButton("Delete", "button-red", () => deleteActivity(item.id))
  );
  actionsCell.append(actions);

  row.append(activityCell, typeCell, dateCell, durationCell, stepsCell, caloriesCell, actionsCell);
  return row;
}

function renderRecords() {
  const container = $("records-container");
  container.replaceChildren();

  const visible = getVisibleActivities();
  $("results-count").textContent = `${visible.length} ${visible.length === 1 ? "activity" : "activities"}`;

  if (!activities.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.innerHTML = '<div class="emoji" aria-hidden="true">🏃</div><h3>No activities yet!</h3><p>Start recording your fitness journey. Your activities will appear here.</p><a class="button button-orange" href="add-activity.html">Add Your First Activity</a>';
    container.append(empty);
    return;
  }

  if (!visible.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.innerHTML = "<div class='emoji' aria-hidden='true'>🔎</div><h3>No matching activities found.</h3><p>Try changing your search or filters.</p>";
    const clear = document.createElement("button");
    clear.type = "button";
    clear.className = "button button-gray";
    clear.textContent = "Clear filters";
    clear.addEventListener("click", clearFilters);
    empty.append(clear);
    container.append(empty);
    return;
  }

  const tableWrap = document.createElement("div");
  tableWrap.className = "table-wrap desktop-table";
  const table = document.createElement("table");
  const thead = document.createElement("thead");
  thead.innerHTML = "<tr><th>Activity</th><th>Type</th><th>Date</th><th>Duration</th><th>Steps</th><th>Calories</th><th>Actions</th></tr>";
  const tbody = document.createElement("tbody");
  visible.forEach(item => tbody.append(renderTableRow(item)));
  table.append(thead, tbody);
  tableWrap.append(table);

  const mobile = document.createElement("div");
  mobile.className = "mobile-records";
  visible.forEach(item => mobile.append(makeRecordCard(item)));

  container.append(tableWrap, mobile);
}

function refresh() {
  updateSummary();
  renderRecords();
}

function clearFilters() {
  $("search").value = "";
  $("type-filter").value = "all";
  $("date-filter").value = "all";
  $("sort-filter").value = "newest";
  $("date-from").value = "";
  $("date-to").value = "";
  $("custom-range").classList.remove("visible");
  renderRecords();
}

function openEdit(id) {
  const item = activities.find(activity => String(activity.id) === String(id));
  if (!item) {
    showToast("That activity could not be found.", true);
    return;
  }

  $("edit-id").value = item.id;
  $("edit-type").value = typeEmojis[item.type] ? item.type : "Other";
  $("edit-name").value = item.name || "";
  $("edit-duration").value = numeric(item.duration);
  $("edit-steps").value = numeric(item.steps);
  $("edit-calories").value = numeric(item.calories);
  $("edit-date").value = dateKey(item.date);
  $("edit-notes").value = item.notes || "";
  $("edit-error").textContent = "";
  $("edit-dialog").showModal();
}

function closeEdit() {
  if ($("edit-dialog").open) $("edit-dialog").close();
}

function saveEdit(event) {
  event.preventDefault();

  const id = $("edit-id").value;
  const name = $("edit-name").value.trim();
  const durationRaw = $("edit-duration").value;
  const stepsRaw = $("edit-steps").value;
  const caloriesRaw = $("edit-calories").value;
  const duration = Number(durationRaw);
  const steps = Number(stepsRaw);
  const calories = Number(caloriesRaw);
  const date = $("edit-date").value;
  const type = $("edit-type").value;
  const error = $("edit-error");

  if (!name) { error.textContent = "Enter an activity name."; return; }
  if (!Number.isFinite(duration) || duration <= 0 || !Number.isInteger(duration)) { error.textContent = "Duration must be a positive whole number of minutes."; return; }
  if (stepsRaw === "" || !Number.isFinite(steps) || steps < 0 || !Number.isInteger(steps)) { error.textContent = "Steps must be a non-negative whole number."; return; }
  if (caloriesRaw === "" || !Number.isFinite(calories) || calories < 0) { error.textContent = "Calories must be zero or greater."; return; }
  if (!date || !dateKey(date)) { error.textContent = "Choose a valid activity date."; return; }

  const updated = activities.map(item => String(item.id) === String(id) ? {
    ...item,
    id: item.id,
    type,
    name,
    duration,
    steps,
    calories,
    date,
    notes: $("edit-notes").value.trim()
  } : item);

  if (writeActivities(updated)) {
    closeEdit();
    refresh();
    showToast(`Updated “${name}”.`);
  }
}

function deleteActivity(id) {
  const item = activities.find(activity => String(activity.id) === String(id));
  if (!item) {
    showToast("That activity could not be found.", true);
    return;
  }

  const confirmed = window.confirm(`Delete “${item.name || item.type || "this activity"}”? This cannot be undone.`);
  if (!confirmed) return;

  const remaining = activities.filter(activity => String(activity.id) !== String(id));
  if (writeActivities(remaining)) {
    refresh();
    showToast("Activity deleted.");
  }
}

function init() {
  activities = readActivities();
  refresh();

  ["search", "type-filter", "sort-filter", "date-from", "date-to"].forEach(id => {
    $(id).addEventListener(id === "search" ? "input" : "change", renderRecords);
  });

  $("date-filter").addEventListener("change", () => {
    $("custom-range").classList.toggle("visible", $("date-filter").value === "custom");
    renderRecords();
  });

  $("clear-filters").addEventListener("click", clearFilters);
  $("edit-form").addEventListener("submit", saveEdit);
  $("close-modal").addEventListener("click", closeEdit);
  $("cancel-edit").addEventListener("click", closeEdit);

  $("edit-dialog").addEventListener("click", event => {
    if (event.target === $("edit-dialog")) closeEdit();
  });

  // Update this page if another open tab changes the shared activity list.
  window.addEventListener("storage", event => {
    if (event.key === ACTIVITY_KEY) {
      activities = readActivities();
      refresh();
    }
  });
}

document.addEventListener("DOMContentLoaded", init);
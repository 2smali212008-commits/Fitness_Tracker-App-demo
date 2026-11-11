"use strict";

// These keys are shared with the other Fitness Tracker pages.
const ACTIVITY_KEY = "fitnessActivities";
const GOALS_KEY = "fitnessGoals";

const TYPE_NAMES = [
  "Walking", "Running", "Cycling", "Gym Workout",
  "Yoga", "Swimming", "Sports", "Other"
];

const TYPE_COLORS = [
  "#3B82F6", "#22C55E", "#06B6D4", "#F97316",
  "#A855F7", "#38BDF8", "#EF4444", "#9CA3AF"
];

let activities = [];
let goals = null;
let currentPeriod = "weekly";
let stepsChart = null;
let caloriesChart = null;
let distributionChart = null;
let toastTimer;

const $ = id => document.getElementById(id);
const numberFormat = new Intl.NumberFormat();

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 3500);
}

function readLocalStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch (error) {
    showToast("LocalStorage is not available in this browser.");
    return null;
  }
}

function readActivities() {
  const raw = readLocalStorage(ACTIVITY_KEY);
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      showToast("Saved activity data is not in the expected format.");
      return [];
    }
    return parsed.filter(item => item && typeof item === "object" && dateKey(item.date));
  } catch (error) {
    showToast("Could not read the saved activity data.");
    return [];
  }
}

function readGoals() {
  const raw = readLocalStorage(GOALS_KEY);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;

    // Goals are considered configured only if all three shared goal values are valid.
    const values = ["steps", "calories", "duration"].map(key => Number(parsed[key]));
    if (values.some(value => !Number.isFinite(value) || value <= 0)) return null;

    return { steps: values[0], calories: values[1], duration: values[2] };
  } catch (error) {
    return null;
  }
}

function dateKey(value) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const date = new Date(`${match[1]}-${match[2]}-${match[3]}T12:00:00`);
    return Number.isNaN(date.getTime()) ? "" : `${match[1]}-${match[2]}-${match[3]}`;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function localKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function safeNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
}

function dateFromKey(key) {
  return new Date(`${key}T12:00:00`);
}

function startOfWeek(date) {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const offset = (monday.getDay() + 6) % 7;
  monday.setDate(monday.getDate() - offset);
  return monday;
}

function periodRecords() {
  const now = new Date();
  const today = localKey(now);

  if (currentPeriod === "all") return activities;

  if (currentPeriod === "weekly") {
    const monday = startOfWeek(now);
    const mondayKey = localKey(monday);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    const sundayKey = localKey(sunday);
    return activities.filter(item => {
      const key = dateKey(item.date);
      return key >= mondayKey && key <= sundayKey;
    });
  }

  const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  return activities.filter(item => dateKey(item.date).startsWith(monthPrefix));
}

function summarize(records) {
  return records.reduce((sum, item) => {
    sum.steps += safeNumber(item.steps);
    sum.calories += safeNumber(item.calories);
    sum.duration += safeNumber(item.duration);
    return sum;
  }, { steps: 0, calories: 0, duration: 0 });
}

function formatDuration(minutes) {
  const total = Math.floor(safeNumber(minutes));
  const hours = Math.floor(total / 60);
  const remainder = total % 60;
  if (!hours) return `${numberFormat.format(remainder)} min`;
  if (!remainder) return `${numberFormat.format(hours)} hr`;
  return `${numberFormat.format(hours)} hr ${numberFormat.format(remainder)} min`;
}

function periodCaption() {
  const now = new Date();
  if (currentPeriod === "all") return "All recorded activity";
  if (currentPeriod === "monthly") {
    return new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(now);
  }

  const monday = startOfWeek(now);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const opts = { month: "short", day: "numeric" };
  return `${new Intl.DateTimeFormat(undefined, opts).format(monday)} – ${new Intl.DateTimeFormat(undefined, { ...opts, year: "numeric" }).format(sunday)}`;
}

function updateSummary(records) {
  const totals = summarize(records);
  $("total-steps").textContent = numberFormat.format(totals.steps);
  $("total-calories").textContent = numberFormat.format(totals.calories);
  $("total-duration").textContent = formatDuration(totals.duration);
  $("total-activities").textContent = numberFormat.format(records.length);
  $("period-caption").textContent = periodCaption();
}

function aggregateByDate(records) {
  const totals = new Map();
  records.forEach(item => {
    const key = dateKey(item.date);
    if (!key) return;
    if (!totals.has(key)) totals.set(key, { steps: 0, calories: 0 });
    const entry = totals.get(key);
    entry.steps += safeNumber(item.steps);
    entry.calories += safeNumber(item.calories);
  });
  return totals;
}

function chartSeries(records) {
  const daily = aggregateByDate(records);
  const labels = [];
  const keys = [];

  if (currentPeriod === "weekly") {
    const monday = startOfWeek(new Date());
    for (let index = 0; index < 7; index++) {
      const date = new Date(monday);
      date.setDate(monday.getDate() + index);
      const key = localKey(date);
      keys.push(key);
      labels.push(new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(date));
    }
  } else if (currentPeriod === "monthly") {
    const now = new Date();
    const count = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    for (let day = 1; day <= count; day++) {
      const date = new Date(now.getFullYear(), now.getMonth(), day);
      keys.push(localKey(date));
      labels.push(String(day));
    }
  } else {
    const months = new Map();
    daily.forEach((value, key) => {
      const monthKey = key.slice(0, 7);
      if (!months.has(monthKey)) months.set(monthKey, { steps: 0, calories: 0 });
      months.get(monthKey).steps += value.steps;
      months.get(monthKey).calories += value.calories;
    });

    const ordered = [...months.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    return {
      labels: ordered.map(([key]) => {
        const [year, month] = key.split("-").map(Number);
        return new Intl.DateTimeFormat(undefined, { month: "short", year: "2-digit" }).format(new Date(year, month - 1, 1));
      }),
      steps: ordered.map(([, value]) => value.steps),
      calories: ordered.map(([, value]) => value.calories),
      hasData: ordered.length > 0
    };
  }

  return {
    labels,
    steps: keys.map(key => daily.get(key)?.steps || 0),
    calories: keys.map(key => daily.get(key)?.calories || 0),
    hasData: keys.some(key => daily.has(key))
  };
}

function destroyChart(chart) {
  if (chart) chart.destroy();
}

function renderLineOrBarChart(canvasId, emptyId, chartType, label, values, labels, color, gradientColor) {
  const canvas = $(canvasId);
  const empty = $(emptyId);
  const hasData = values.some(value => value > 0);

  if (!window.Chart) {
    canvas.classList.add("hidden");
    empty.classList.remove("hidden");
    empty.textContent = "Chart.js could not load. Check your internet connection.";
    return null;
  }

  if (!hasData) {
    canvas.classList.add("hidden");
    empty.classList.remove("hidden");
    return null;
  }

  canvas.classList.remove("hidden");
  empty.classList.add("hidden");

  const context = canvas.getContext("2d");
  const gradient = context.createLinearGradient(0, 0, 0, 250);
  gradient.addColorStop(0, `${gradientColor}66`);
  gradient.addColorStop(1, `${gradientColor}05`);

  return new Chart(canvas, {
    type: chartType,
    data: {
      labels,
      datasets: [{
        label,
        data: values,
        borderColor: color,
        backgroundColor: chartType === "line" ? gradient : `${color}B8`,
        fill: chartType === "line",
        tension: .35,
        borderWidth: 2,
        pointRadius: chartType === "line" ? 3 : 0,
        pointHoverRadius: 5,
        borderRadius: chartType === "bar" ? 5 : 0,
        maxBarThickness: 25
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { intersect: false, mode: "index" },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: "#0B1220",
          titleColor: "#F9FAFB",
          bodyColor: "#D1D5DB",
          borderColor: "#374151",
          borderWidth: 1,
          padding: 10,
          callbacks: {
            label: context => `${label}: ${numberFormat.format(context.parsed.y || 0)}`
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: "#9CA3AF", maxRotation: 0, autoSkip: true, maxTicksLimit: currentPeriod === "monthly" ? 10 : 12 },
          border: { color: "#374151" }
        },
        y: {
          beginAtZero: true,
          ticks: { color: "#9CA3AF", precision: 0, callback: value => numberFormat.format(value) },
          grid: { color: "rgba(55,65,81,.55)" },
          border: { display: false },
          title: { display: true, text: label, color }
        }
      }
    }
  });
}

function renderCharts(records) {
  destroyChart(stepsChart);
  destroyChart(caloriesChart);
  stepsChart = null;
  caloriesChart = null;

  const series = chartSeries(records);
  const isAll = currentPeriod === "all";
  const suffix = isAll ? "monthly totals" : "daily totals";
  $("steps-chart-subtitle").textContent = `Steps ${suffix}`;
  $("calories-chart-subtitle").textContent = `Calories ${suffix}`;

  stepsChart = renderLineOrBarChart(
    "steps-chart", "steps-empty", isAll ? "bar" : "line",
    "Steps", series.steps, series.labels, "#A855F7", "#A855F7"
  );

  caloriesChart = renderLineOrBarChart(
    "calories-chart", "calories-empty", isAll ? "bar" : "line",
    "Calories (kcal)", series.calories, series.labels, "#F97316", "#F97316"
  );
}

function renderDistribution() {
  destroyChart(distributionChart);
  distributionChart = null;

  const counts = new Map(TYPE_NAMES.map(type => [type, 0]));
  activities.forEach(item => {
    const type = TYPE_NAMES.includes(item.type) ? item.type : "Other";
    counts.set(type, counts.get(type) + 1);
  });

  const values = TYPE_NAMES.map(type => counts.get(type));
  const hasData = values.some(value => value > 0);
  const canvas = $("distribution-chart");
  const empty = $("distribution-empty");
  const legend = $("distribution-legend");
  legend.replaceChildren();

  if (!hasData || !window.Chart) {
    canvas.classList.add("hidden");
    empty.classList.remove("hidden");
    empty.innerHTML = `<div><span>📋</span>${window.Chart ? "No activities to break down yet." : "Chart.js could not load. Check your internet connection."}</div>`;
    return;
  }

  canvas.classList.remove("hidden");
  empty.classList.add("hidden");

  distributionChart = new Chart(canvas, {
    type: "doughnut",
    data: {
      labels: TYPE_NAMES,
      datasets: [{
        data: values,
        backgroundColor: TYPE_COLORS,
        borderColor: "#1F2937",
        borderWidth: 3,
        hoverOffset: 5
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "67%",
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: "#0B1220",
          titleColor: "#F9FAFB",
          bodyColor: "#D1D5DB",
          borderColor: "#374151",
          borderWidth: 1,
          callbacks: {
            label: context => {
              const total = values.reduce((sum, value) => sum + value, 0);
              const percentage = total ? Math.round(context.raw / total * 100) : 0;
              return `${context.label}: ${context.raw} (${percentage}%)`;
            }
          }
        }
      }
    }
  });

  const total = values.reduce((sum, value) => sum + value, 0);
  TYPE_NAMES.forEach((type, index) => {
    if (!values[index]) return;

    const row = document.createElement("div");
    row.className = "legend-row";

    const nameWrap = document.createElement("div");
    nameWrap.className = "legend-name";
    const dot = document.createElement("span");
    dot.className = "legend-dot";
    dot.style.backgroundColor = TYPE_COLORS[index];
    const name = document.createElement("span");
    name.textContent = type;
    nameWrap.append(dot, name);

    const count = document.createElement("span");
    count.className = "legend-count";
    count.textContent = `${values[index]} · ${Math.round(values[index] / total * 100)}%`;
    row.append(nameWrap, count);
    legend.append(row);
  });
}

function todayTotals() {
  const today = localKey(new Date());
  return summarize(activities.filter(item => dateKey(item.date) === today));
}

function renderGoals() {
  const container = $("goals-content");
  container.replaceChildren();

  if (!goals) {
    const empty = document.createElement("div");
    empty.className = "goal-empty";
    empty.textContent = "Daily goals haven’t been configured yet. Set your step, calorie and workout duration targets in Settings.";
    const link = document.createElement("a");
    link.href = "settings.html";
    link.className = "button button-purple";
    link.textContent = "⚙️ Edit Goals";
    container.append(empty, link);
    return;
  }

  const current = todayTotals();
  const goalSpecs = [
    { name: "Daily Steps Goal", current: current.steps, target: goals.steps, unit: "steps", fill: "fill-blue" },
    { name: "Daily Calories Goal", current: current.calories, target: goals.calories, unit: "kcal", fill: "fill-orange" },
    { name: "Daily Workout Duration Goal", current: current.duration, target: goals.duration, unit: "min", fill: "fill-purple" }
  ];

  const list = document.createElement("div");
  list.className = "goals-list";

  goalSpecs.forEach(goal => {
    const percent = Math.min(100, Math.round(goal.current / goal.target * 100));
    const done = goal.current >= goal.target;

    const wrapper = document.createElement("div");
    wrapper.className = "goal";

    const top = document.createElement("div");
    top.className = "goal-top";
    const name = document.createElement("span");
    name.className = "goal-name";
    name.textContent = `${done ? "✅" : "🎯"} ${goal.name}`;
    const value = document.createElement("span");
    value.className = "goal-current";
    value.textContent = `${numberFormat.format(goal.current)} / ${numberFormat.format(goal.target)} ${goal.unit}`;
    top.append(name, value);

    const track = document.createElement("div");
    track.className = "progress-track";
    track.setAttribute("role", "progressbar");
    track.setAttribute("aria-label", goal.name);
    track.setAttribute("aria-valuemin", "0");
    track.setAttribute("aria-valuemax", "100");
    track.setAttribute("aria-valuenow", String(percent));
    const fill = document.createElement("div");
    fill.className = `progress-fill ${goal.fill}`;
    fill.style.width = `${percent}%`;
    track.append(fill);

    const bottom = document.createElement("div");
    bottom.className = "goal-bottom";
    const status = document.createElement("span");
    status.textContent = done ? "Goal completed today" : "Today's progress";
    const percentage = document.createElement("strong");
    percentage.textContent = `${percent}%`;
    bottom.append(status, percentage);

    wrapper.append(top, track, bottom);
    list.append(wrapper);
  });

  container.append(list);
}

function aggregateDays() {
  const daily = new Map();
  activities.forEach(item => {
    const key = dateKey(item.date);
    if (!key) return;
    if (!daily.has(key)) daily.set(key, { steps: 0, calories: 0, duration: 0, count: 0 });
    const value = daily.get(key);
    value.steps += safeNumber(item.steps);
    value.calories += safeNumber(item.calories);
    value.duration += safeNumber(item.duration);
    value.count += 1;
  });
  return daily;
}

function longestConsecutiveDays(daily) {
  const dates = [...daily.keys()].sort();
  let longest = 0;
  let current = 0;
  let previous = null;

  dates.forEach(key => {
    const date = dateFromKey(key);
    if (previous) {
      const difference = Math.round((date - previous) / 86400000);
      current = difference === 1 ? current + 1 : 1;
    } else {
      current = 1;
    }
    longest = Math.max(longest, current);
    previous = date;
  });
  return longest;
}

function renderAchievements() {
  const container = $("achievements");
  container.replaceChildren();

  const daily = aggregateDays();
  const dailyValues = [...daily.values()];
  const firstActivity = activities.length > 0;
  const stepChampion = dailyValues.some(day => day.steps >= 10000);
  const workoutWarrior = dailyValues.some(day => day.duration >= 60);
  const calorieCrusher = dailyValues.some(day => day.calories >= 500);
  const consistencyStar = longestConsecutiveDays(daily) >= 7;

  const achievements = [
    { title: "First Activity", requirement: "Save your first activity", unlocked: firstActivity, icon: "🌱" },
    { title: "Step Champion", requirement: "Record 10,000 steps in one day", unlocked: stepChampion, icon: "👟" },
    { title: "Workout Warrior", requirement: "Record 60 workout minutes in one day", unlocked: workoutWarrior, icon: "💪" },
    { title: "Calorie Crusher", requirement: "Record 500 calories in one day", unlocked: calorieCrusher, icon: "🔥" },
    { title: "Consistency Star", requirement: "Record activity on 7 consecutive days", unlocked: consistencyStar, icon: "🌟" }
  ];

  achievements.forEach(item => {
    const card = document.createElement("article");
    card.className = `achievement${item.unlocked ? "" : " locked"}`;
    const icon = document.createElement("div");
    icon.className = "badge";
    icon.textContent = item.unlocked ? item.icon : "🔒";
    const title = document.createElement("strong");
    title.textContent = item.title;
    const description = document.createElement("span");
    description.className = item.unlocked ? "" : "locked-label";
    description.textContent = item.unlocked ? "Unlocked" : item.requirement;
    card.append(icon, title, description);
    container.append(card);
  });
}

function renderInsights() {
  const container = $("insights");
  container.replaceChildren();

  if (!activities.length) {
    const note = document.createElement("div");
    note.className = "goal-empty";
    note.style.gridColumn = "1 / -1";
    note.textContent = "Insights will appear after you save activities.";
    container.append(note);
    return;
  }

  const daily = aggregateDays();
  const byType = new Map();
  const byWeekday = new Map();

  activities.forEach(item => {
    const type = TYPE_NAMES.includes(item.type) ? item.type : "Other";
    byType.set(type, (byType.get(type) || 0) + 1);

    const date = dateFromKey(dateKey(item.date));
    const weekday = new Intl.DateTimeFormat(undefined, { weekday: "long" }).format(date);
    const existing = byWeekday.get(weekday) || { steps: 0, activities: 0 };
    existing.steps += safeNumber(item.steps);
    existing.activities += 1;
    byWeekday.set(weekday, existing);
  });

  const mostCommon = [...byType.entries()].sort((a, b) => b[1] - a[1])[0];
  const activeDays = [...daily.entries()];
  const mostStepsDay = activeDays.length
    ? activeDays.reduce((best, current) => current[1].steps > best[1].steps ? current : best)
    : null;
  const activeSteps = activeDays.reduce((sum, entry) => sum + entry[1].steps, 0);
  const average = activeDays.length ? Math.round(activeSteps / activeDays.length) : 0;
  const mostActiveWeekday = [...byWeekday.entries()].sort((a, b) => b[1].activities - a[1].activities)[0];

  const insights = [
    ["Most frequent activity", mostCommon ? `${mostCommon[0]} (${mostCommon[1]})` : "Not enough data"],
    ["Most active weekday", mostActiveWeekday ? mostActiveWeekday[0] : "Not enough data"],
    ["Highest daily steps", mostStepsDay ? `${numberFormat.format(mostStepsDay[1].steps)} · ${mostStepsDay[0]}` : "Not enough data"],
    ["Average steps per active day", `${numberFormat.format(average)} steps`],
    ["Active days recorded", numberFormat.format(activeDays.length)]
  ];

  insights.forEach(([label, value]) => {
    const card = document.createElement("div");
    card.className = "insight";
    const caption = document.createElement("span");
    caption.textContent = label;
    const result = document.createElement("strong");
    result.textContent = value;
    card.append(caption, result);
    container.append(card);
  });
}

function render() {
  const records = periodRecords();
  updateSummary(records);
  renderCharts(records);
  renderDistribution();
  renderGoals();
  renderAchievements();
  renderInsights();
}

function setPeriod(period) {
  currentPeriod = period;
  document.querySelectorAll(".period-button").forEach(button => {
    const selected = button.dataset.period === period;
    button.classList.toggle("active", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  render();
}

function init() {
  activities = readActivities();
  goals = readGoals();

  document.querySelectorAll(".period-button").forEach(button => {
    button.addEventListener("click", () => setPeriod(button.dataset.period));
  });

  render();

  // Keep the charts current when another page or tab changes saved data.
  window.addEventListener("storage", event => {
    if (event.key === ACTIVITY_KEY || event.key === GOALS_KEY) {
      activities = readActivities();
      goals = readGoals();
      render();
    }
  });
}

document.addEventListener("DOMContentLoaded", init);
"use strict";

const KEYS = {
  activities: "fitnessActivities",
  goals: "fitnessGoals",
  profile: "fitnessProfile",
  theme: "fitnessTheme",
  notifications: "fitnessNotifications"
};

const DEFAULTS = {
  goals: { steps: 8000, calories: 400, duration: 45 },
  profile: {
    name: "Fitness Member",
    description: "Your fitness journey starts here.",
    avatar: "🏃"
  },
  notifications: {
    dailyGoal: true,
    workoutReminder: true,
    achievements: true
  },
  theme: "dark"
};

const AVATARS = ["🏃", "🏋️", "🚴", "🧘", "🏊", "💪", "🌟", "😊"];
let selectedAvatar = DEFAULTS.profile.avatar;
let toastTimer;

const $ = id => document.getElementById(id);
const numberFormat = new Intl.NumberFormat();

function toast(message, isError = false) {
  const element = $("toast");
  element.textContent = message;
  element.classList.toggle("error", isError);
  element.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.remove("show"), 3500);
}

function getItem(key) {
  try {
    return localStorage.getItem(key);
  } catch (error) {
    toast("Browser storage is unavailable.", true);
    return null;
  }
}

function saveItem(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    toast("Could not save data. Browser storage may be unavailable or full.", true);
    return false;
  }
}

function parseObject(key) {
  const raw = getItem(key);
  if (!raw) return null;
  try {
    const value = JSON.parse(raw);
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch (error) {
    return null;
  }
}

function readActivities() {
  const raw = getItem(KEYS.activities);
  if (!raw) return [];
  try {
    const value = JSON.parse(raw);
    return Array.isArray(value) ? value : [];
  } catch (error) {
    return [];
  }
}

function validPositive(value, whole = false) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 && (!whole || Number.isInteger(number));
}

function loadGoals() {
  const saved = parseObject(KEYS.goals);
  const goalValues = saved && ["steps", "calories", "duration"].map(key => Number(saved[key]));
  if (!goalValues || goalValues.some(value => !Number.isFinite(value) || value <= 0)) {
    return { ...DEFAULTS.goals };
  }
  return { steps: goalValues[0], calories: goalValues[1], duration: goalValues[2] };
}

function loadProfile() {
  const saved = parseObject(KEYS.profile);
  return {
    name: typeof saved?.name === "string" && saved.name.trim() ? saved.name.trim() : DEFAULTS.profile.name,
    description: typeof saved?.description === "string" ? saved.description : DEFAULTS.profile.description,
    avatar: AVATARS.includes(saved?.avatar) ? saved.avatar : DEFAULTS.profile.avatar
  };
}

function loadNotifications() {
  const saved = parseObject(KEYS.notifications);
  return {
    dailyGoal: typeof saved?.dailyGoal === "boolean" ? saved.dailyGoal : DEFAULTS.notifications.dailyGoal,
    workoutReminder: typeof saved?.workoutReminder === "boolean" ? saved.workoutReminder : DEFAULTS.notifications.workoutReminder,
    achievements: typeof saved?.achievements === "boolean" ? saved.achievements : DEFAULTS.notifications.achievements
  };
}

function renderProfile(profile) {
  $("profile-avatar").textContent = profile.avatar;
  $("profile-name").textContent = profile.name;
  $("profile-description").textContent = profile.description || DEFAULTS.profile.description;
}

function renderStorageInfo() {
  const activities = readActivities();
  const goals = parseObject(KEYS.goals);
  $("storage-count").textContent = numberFormat.format(activities.length);

  if (goals && validPositive(goals.steps, true) && validPositive(goals.calories) && validPositive(goals.duration)) {
    $("storage-steps").textContent = `${numberFormat.format(Number(goals.steps))} steps`;
    $("storage-calories").textContent = `${numberFormat.format(Number(goals.calories))} kcal`;
    $("storage-duration").textContent = `${numberFormat.format(Number(goals.duration))} min`;
  } else {
    $("storage-steps").textContent = "Not set";
    $("storage-calories").textContent = "Not set";
    $("storage-duration").textContent = "Not set";
  }
}

function renderAvatarOptions(selected) {
  const container = $("avatar-options");
  container.replaceChildren();

  AVATARS.forEach(avatar => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `avatar-choice${avatar === selected ? " selected" : ""}`;
    button.textContent = avatar;
    button.setAttribute("aria-label", `Choose ${avatar} avatar`);
    button.setAttribute("aria-pressed", String(avatar === selected));
    button.addEventListener("click", () => {
      selectedAvatar = avatar;
      renderAvatarOptions(avatar);
    });
    container.append(button);
  });
}

function openProfileDialog() {
  const profile = loadProfile();
  $("edit-display-name").value = profile.name;
  $("edit-profile-description").value = profile.description;
  $("profile-name-error").textContent = "";
  selectedAvatar = profile.avatar;
  renderAvatarOptions(selectedAvatar);
  $("profile-dialog").showModal();
}

function closeProfileDialog() {
  if ($("profile-dialog").open) $("profile-dialog").close();
}

function saveProfile(event) {
  event.preventDefault();
  const name = $("edit-display-name").value.trim();
  if (!name) {
    $("profile-name-error").textContent = "Enter a display name.";
    return;
  }

  const profile = {
    name: name.slice(0, 40),
    description: $("edit-profile-description").value.trim().slice(0, 120) || DEFAULTS.profile.description,
    avatar: selectedAvatar
  };

  if (saveItem(KEYS.profile, profile)) {
    renderProfile(profile);
    closeProfileDialog();
    toast("Profile saved.");
  }
}

function saveGoals(event) {
  event.preventDefault();

  const stepsRaw = $("goal-steps").value.trim();
  const caloriesRaw = $("goal-calories").value.trim();
  const durationRaw = $("goal-duration").value.trim();

  const errors = {
    steps: !validPositive(stepsRaw, true) ? "Enter a positive whole number of steps." : "",
    calories: !validPositive(caloriesRaw) ? "Enter a positive calorie goal." : "",
    duration: !validPositive(durationRaw) ? "Enter a positive workout duration." : ""
  };

  $("steps-error").textContent = errors.steps;
  $("calories-error").textContent = errors.calories;
  $("duration-error").textContent = errors.duration;

  if (errors.steps || errors.calories || errors.duration) return;

  const goals = {
    steps: Number(stepsRaw),
    calories: Number(caloriesRaw),
    duration: Number(durationRaw)
  };

  if (saveItem(KEYS.goals, goals)) {
    renderStorageInfo();
    toast("Daily fitness goals saved.");
  }
}

function saveNotifications() {
  const preferences = {
    dailyGoal: $("notify-daily").checked,
    workoutReminder: $("notify-workout").checked,
    achievements: $("notify-achievements").checked
  };

  if (saveItem(KEYS.notifications, preferences)) {
    toast("Notification preferences saved. These preferences do not send browser notifications.");
  }
}

function saveTheme() {
  // Dark is the supported theme across the current five pages.
  if ($("theme-select").value !== "dark") {
    $("theme-select").value = "dark";
  }
  if (saveItem(KEYS.theme, "dark")) {
    $("theme-status").textContent = "Dark theme is selected and saved";
    toast("Dark theme preference saved.");
  }
}

function backupObject() {
  const backup = {
    application: "FITNESS TRACKER",
    version: "1.0.0",
    exportedAt: new Date().toISOString()
  };

  Object.values(KEYS).forEach(key => {
    const raw = getItem(key);
    if (raw === null) return;
    try {
      backup[key] = JSON.parse(raw);
    } catch (error) {
      // Skip an invalid stored value rather than producing an invalid backup.
    }
  });

  return backup;
}

function exportData() {
  try {
    const data = backupObject();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "fitness-tracker-backup.json";
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast("Fitness Tracker backup exported.");
  } catch (error) {
    toast("Could not export the backup.", true);
  }
}

function validActivityRecord(item) {
  if (!item || typeof item !== "object" || Array.isArray(item)) return false;
  if (item.id === undefined || item.id === null || String(item.id).trim() === "") return false;
  if (typeof item.type !== "string" || !item.type.trim()) return false;
  if (typeof item.name !== "string" || !item.name.trim()) return false;

  const date = String(item.date || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(new Date(`${date}T12:00:00`).getTime())) return false;

  const duration = Number(item.duration);
  const steps = Number(item.steps);
  const calories = Number(item.calories);

  return Number.isFinite(duration) && duration > 0
    && Number.isFinite(steps) && steps >= 0
    && Number.isFinite(calories) && calories >= 0;
}

function validateGoals(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return validPositive(value.steps, true)
    && validPositive(value.calories)
    && validPositive(value.duration);
}

function validateProfile(value) {
  return value && typeof value === "object" && !Array.isArray(value)
    && typeof value.name === "string" && value.name.trim().length > 0
    && typeof value.description === "string"
    && typeof value.avatar === "string";
}

function validateNotifications(value) {
  return value && typeof value === "object" && !Array.isArray(value)
    && typeof value.dailyGoal === "boolean"
    && typeof value.workoutReminder === "boolean"
    && typeof value.achievements === "boolean";
}

function validateBackup(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return "The selected file must contain a JSON object.";
  }

  if (Object.hasOwn(data, KEYS.activities)) {
    if (!Array.isArray(data[KEYS.activities]) || !data[KEYS.activities].every(validActivityRecord)) {
      return "The backup contains invalid activity records.";
    }
  }

  if (Object.hasOwn(data, KEYS.goals) && !validateGoals(data[KEYS.goals])) {
    return "The backup contains invalid fitness goals.";
  }

  if (Object.hasOwn(data, KEYS.profile) && !validateProfile(data[KEYS.profile])) {
    return "The backup contains an invalid profile.";
  }

  if (Object.hasOwn(data, KEYS.notifications) && !validateNotifications(data[KEYS.notifications])) {
    return "The backup contains invalid notification preferences.";
  }

  if (Object.hasOwn(data, KEYS.theme) && data[KEYS.theme] !== "dark") {
    return "This version supports the dark theme preference only.";
  }

  const hasAppData = Object.values(KEYS).some(key => Object.hasOwn(data, key));
  if (!hasAppData) return "No Fitness Tracker data was found in this backup.";

  return "";
}

async function importFile(file) {
  if (!file) return;

  try {
    const text = await file.text();
    const data = JSON.parse(text);
    const problem = validateBackup(data);

    if (problem) {
      toast(problem, true);
      return;
    }

    const includedKeys = Object.values(KEYS).filter(key => Object.hasOwn(data, key));
    const confirmText =
      `Import this Fitness Tracker backup?\n\n` +
      `The following local data will be replaced: ${includedKeys.join(", ")}.\n` +
      `Other browser data will not be changed.`;

    if (!window.confirm(confirmText)) return;

    // Write only recognized keys included in the backup.
    for (const key of includedKeys) {
      const value = key === KEYS.theme ? "dark" : data[key];
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch (error) {
        toast("Import stopped because browser storage could not save the backup.", true);
        loadPage();
        return;
      }
    }

    loadPage();
    toast("Backup imported successfully.");
  } catch (error) {
    toast("Could not read this backup file. Choose a valid JSON backup.", true);
  } finally {
    $("import-file").value = "";
  }
}

function resetData() {
  const keys = Object.values(KEYS);
  const first = window.confirm(
    "Reset all Fitness Tracker data?\n\n" +
    "This will remove activities, goals, profile, theme preference and notification preferences from this browser."
  );
  if (!first) return;

  const second = window.confirm(
    "Confirm reset?\n\nThis action cannot be undone. Only the five Fitness Tracker LocalStorage keys will be removed."
  );
  if (!second) return;

  try {
    keys.forEach(key => localStorage.removeItem(key));
    loadPage();
    toast("Fitness Tracker data has been reset.");
  } catch (error) {
    toast("Could not reset data because browser storage is unavailable.", true);
  }
}

function loadPage() {
  const goals = loadGoals();
  $("goal-steps").value = goals.steps;
  $("goal-calories").value = goals.calories;
  $("goal-duration").value = goals.duration;

  renderProfile(loadProfile());

  const notifications = loadNotifications();
  $("notify-daily").checked = notifications.dailyGoal;
  $("notify-workout").checked = notifications.workoutReminder;
  $("notify-achievements").checked = notifications.achievements;

  const theme = getItem(KEYS.theme);
  $("theme-select").value = "dark";
  $("theme-status").textContent = theme === '"dark"' || theme === "dark"
    ? "Dark theme is selected and saved"
    : "Dark theme is the default";

  renderStorageInfo();
}

function init() {
  loadPage();

  $("edit-profile").addEventListener("click", openProfileDialog);
  $("close-profile").addEventListener("click", closeProfileDialog);
  $("cancel-profile").addEventListener("click", closeProfileDialog);
  $("profile-form").addEventListener("submit", saveProfile);
  $("goals-form").addEventListener("submit", saveGoals);
  $("save-notifications").addEventListener("click", saveNotifications);
  $("save-theme").addEventListener("click", saveTheme);
  $("export-data").addEventListener("click", exportData);
  $("choose-import").addEventListener("click", () => $("import-file").click());
  $("import-file").addEventListener("change", event => importFile(event.target.files[0]));
  $("reset-data").addEventListener("click", resetData);

  $("profile-dialog").addEventListener("click", event => {
    if (event.target === $("profile-dialog")) closeProfileDialog();
  });

  // Refresh storage counts if another open page updates LocalStorage.
  window.addEventListener("storage", event => {
    if (Object.values(KEYS).includes(event.key)) loadPage();
  });
}

document.addEventListener("DOMContentLoaded", init);
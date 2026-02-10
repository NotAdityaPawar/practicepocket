const STORAGE_KEY = "pp_entries_v1";
const CUSTOM_TAGS_KEY = "pp_custom_tags_v1";
const SETTINGS_KEY = "pp_settings_v1";

function createId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `pp_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function normalizeTags(input) {
  const values = Array.isArray(input) ? input : String(input || "").split(",");
  return Array.from(
    new Set(
      values
        .map((tag) => String(tag || "").trim().toLowerCase())
        .filter(Boolean)
    )
  );
}

function sanitizeEntry(entry) {
  return {
    id: entry.id || createId(),
    url: String(entry.url || "").trim(),
    title: String(entry.title || "").trim(),
    platform: String(entry.platform || "Unknown"),
    tags: normalizeTags(entry.tags || []),
    timeSpentMin: Number.isFinite(Number(entry.timeSpentMin)) ? Number(entry.timeSpentMin) : null,
    solution: String(entry.solution || "").trim(),
    issue: String(entry.issue || "").trim(),
    nextStep: String(entry.nextStep || "").trim(),
    createdAt: entry.createdAt || new Date().toISOString()
  };
}

async function loadEntries() {
  const data = await chrome.storage.local.get(STORAGE_KEY);
  const entries = data[STORAGE_KEY] || [];
  return entries.map(sanitizeEntry);
}

async function saveEntries(entries) {
  await chrome.storage.local.set({ [STORAGE_KEY]: entries.map(sanitizeEntry) });
}

async function loadCustomTags() {
  const data = await chrome.storage.local.get(CUSTOM_TAGS_KEY);
  return normalizeTags(data[CUSTOM_TAGS_KEY] || []);
}

async function saveCustomTags(tags) {
  await chrome.storage.local.set({ [CUSTOM_TAGS_KEY]: normalizeTags(tags) });
}

async function loadSettings() {
  const data = await chrome.storage.local.get(SETTINGS_KEY);
  return {
    geminiApiKey: String(data[SETTINGS_KEY]?.geminiApiKey || "").trim()
  };
}

async function saveSettings(partialSettings) {
  const current = await loadSettings();
  const providedKey = partialSettings && partialSettings.geminiApiKey;
  const merged = {
    ...current,
    ...partialSettings,
    geminiApiKey: String(providedKey ?? current.geminiApiKey ?? "").trim()
  };
  await chrome.storage.local.set({ [SETTINGS_KEY]: merged });
  return merged;
}

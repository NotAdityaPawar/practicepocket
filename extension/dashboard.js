const GEMINI_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash-latest:generateContent";

const state = {
  entries: [],
  customTags: [],
  settings: { geminiApiKey: "" },
  filters: {
    query: "",
    tag: ""
  }
};

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "were", "have", "your", "into", "about", "when", "what",
  "while", "where", "then", "than", "they", "them", "their", "you", "not", "but", "all", "too", "very", "few",
  "more", "less", "just", "also", "only", "can", "could", "should", "would", "was", "are", "had", "did", "its"
]);

function formatDate(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}

function detectPlatform(url, fallback = "Unknown") {
  if (!url) return fallback;
  try {
    const host = new URL(url).hostname;
    if (host.includes("leetcode")) return "LeetCode";
    if (host.includes("codeforces")) return "Codeforces";
    return host;
  } catch (error) {
    return fallback;
  }
}

function truncate(text, maxLength) {
  const value = String(text || "").trim();
  if (value.length <= maxLength) return value;
  return `${value.slice(0, maxLength - 3)}...`;
}

function buildTagIndex(entries) {
  const stats = {};
  entries.forEach((entry) => {
    const tags = entry.tags && entry.tags.length ? entry.tags : ["untagged"];
    tags.forEach((tag) => {
      if (!stats[tag]) {
        stats[tag] = { tag, total: 0, missing: 0, totalTime: 0, timedCount: 0, missingEntries: [] };
      }
      stats[tag].total += 1;
      if (entry.timeSpentMin) {
        stats[tag].totalTime += entry.timeSpentMin;
        stats[tag].timedCount += 1;
      }
      if (!entry.solution) {
        stats[tag].missing += 1;
        stats[tag].missingEntries.push(entry);
      }
    });
  });
  return Object.values(stats).map((item) => ({
    ...item,
    avgTime: item.timedCount ? Math.round(item.totalTime / item.timedCount) : null
  }));
}

function renderFindings(container, entries) {
  container.innerHTML = "";
  if (!entries.length) {
    container.textContent = "No entries yet. Save a practice problem to see insights.";
    return;
  }

  const tagStats = buildTagIndex(entries)
    .filter((item) => item.missing > 0)
    .sort((a, b) => b.missing - a.missing || b.total - a.total)
    .slice(0, 6);

  if (!tagStats.length) {
    container.textContent = "Great job. No missing solutions across your tags.";
    return;
  }

  tagStats.forEach((stat) => {
    const card = document.createElement("div");
    card.className = "finding-card";

    const title = document.createElement("div");
    title.className = "finding-title";
    title.textContent = stat.tag;

    const ratio = document.createElement("span");
    ratio.textContent = `${stat.missing}/${stat.total} missing`;
    title.appendChild(ratio);

    const list = document.createElement("div");
    list.className = "finding-list";
    stat.missingEntries.slice(0, 3).forEach((entry) => {
      const item = document.createElement("div");
      const link = document.createElement("a");
      link.href = entry.url || "#";
      link.target = "_blank";
      link.rel = "noreferrer";
      link.textContent = entry.title || entry.url || "Untitled";
      link.style.color = "inherit";
      link.style.textDecoration = "none";
      item.appendChild(link);
      list.appendChild(item);
    });

    if (stat.avgTime) {
      const timeNote = document.createElement("div");
      timeNote.textContent = `Avg solve time: ${stat.avgTime} min`;
      list.appendChild(timeNote);
    }

    card.appendChild(title);
    card.appendChild(list);
    container.appendChild(card);
  });
}

function escapeCsv(value) {
  const raw = value === null || value === undefined ? "" : String(value);
  return `"${raw.replace(/"/g, '""')}"`;
}

function exportEntriesToCsv(entries) {
  const headers = [
    "created_at",
    "platform",
    "title",
    "url",
    "tags",
    "time_spent_min",
    "issue",
    "next_step",
    "solution"
  ];

  const lines = [headers.join(",")];
  entries.forEach((entry) => {
    lines.push(
      [
        escapeCsv(entry.createdAt),
        escapeCsv(entry.platform),
        escapeCsv(entry.title),
        escapeCsv(entry.url),
        escapeCsv((entry.tags || []).join("|")),
        escapeCsv(entry.timeSpentMin),
        escapeCsv(entry.issue),
        escapeCsv(entry.nextStep),
        escapeCsv(entry.solution)
      ].join(",")
    );
  });

  const csv = lines.join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const blobUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = blobUrl;
  anchor.download = `practicepocket_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(blobUrl);
}

function applyFilters(entries, query, tag) {
  const normalizedQuery = String(query || "").toLowerCase();
  return entries.filter((entry) => {
    const tags = entry.tags && entry.tags.length ? entry.tags : ["untagged"];
    const matchesTag = tag ? tags.includes(tag) : true;
    const text = `${entry.title || ""} ${entry.url || ""}`.toLowerCase();
    const matchesQuery = normalizedQuery ? text.includes(normalizedQuery) : true;
    return matchesTag && matchesQuery;
  });
}

function populateTagFilter(select, entries, customTags) {
  const tags = new Set(customTags);
  entries.forEach((entry) => {
    (entry.tags && entry.tags.length ? entry.tags : ["untagged"]).forEach((tag) => tags.add(tag));
  });

  const activeValue = state.filters.tag;
  select.innerHTML = "<option value=\"\">All tags</option>";

  Array.from(tags)
    .sort()
    .forEach((tag) => {
      const option = document.createElement("option");
      option.value = tag;
      option.textContent = tag;
      select.appendChild(option);
    });

  if (activeValue && tags.has(activeValue)) {
    select.value = activeValue;
  } else {
    select.value = "";
    state.filters.tag = "";
  }
}

function updateSummary(entries) {
  const solved = entries.filter((entry) => entry.solution).length;
  document.getElementById("totalCount").textContent = entries.length;
  document.getElementById("solvedCount").textContent = solved;
  document.getElementById("missingCount").textContent = entries.length - solved;
}

function renderCustomTags() {
  const container = document.getElementById("customTagsList");
  container.innerHTML = "";

  if (!state.customTags.length) {
    container.textContent = "No custom tags yet.";
    return;
  }

  state.customTags.forEach((tag) => {
    const chip = document.createElement("span");
    chip.className = "custom-tag";
    chip.textContent = tag;

    const remove = document.createElement("button");
    remove.className = "tag-remove";
    remove.type = "button";
    remove.title = "Remove tag";
    remove.textContent = "x";
    remove.addEventListener("click", async () => {
      state.customTags = state.customTags.filter((item) => item !== tag);
      await saveCustomTags(state.customTags);
      renderAll();
    });

    chip.appendChild(remove);
    container.appendChild(chip);
  });
}

function renderEntries(container, entries) {
  container.innerHTML = "";
  if (!entries.length) {
    container.textContent = "No entries match your filters.";
    return;
  }

  entries.forEach((entry) => {
    const card = document.createElement("div");
    card.className = "entry-card";

    const head = document.createElement("div");
    head.className = "entry-head";

    const link = document.createElement("a");
    link.href = entry.url || "#";
    link.target = "_blank";
    link.rel = "noreferrer";
    link.textContent = entry.title || entry.url || "Untitled";

    const right = document.createElement("div");
    right.className = "entry-actions";

    const status = document.createElement("span");
    status.className = `status-pill ${entry.solution ? "ok" : "missing"}`;
    status.textContent = entry.solution ? "Has solution" : "Missing solution";

    const editBtn = document.createElement("button");
    editBtn.className = "ghost";
    editBtn.type = "button";
    editBtn.textContent = "Edit";

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "danger";
    deleteBtn.type = "button";
    deleteBtn.textContent = "Delete";

    right.append(status, editBtn, deleteBtn);
    head.append(link, right);

    const meta = document.createElement("div");
    meta.className = "entry-meta";
    meta.append(
      Object.assign(document.createElement("span"), { textContent: entry.platform || "Unknown" }),
      Object.assign(document.createElement("span"), {
        textContent: entry.timeSpentMin ? `${entry.timeSpentMin} min` : "time n/a"
      }),
      Object.assign(document.createElement("span"), { textContent: formatDate(entry.createdAt) })
    );

    const tags = document.createElement("div");
    tags.className = "entry-tags";
    (entry.tags && entry.tags.length ? entry.tags : ["untagged"]).forEach((tag) => {
      const chip = document.createElement("span");
      chip.className = "tag";
      chip.textContent = tag;
      tags.appendChild(chip);
    });

    const notes = document.createElement("div");
    notes.className = "entry-notes";
    notes.append(
      Object.assign(document.createElement("div"), {
        textContent: entry.issue ? `Issue: ${entry.issue}` : "Issue: -"
      }),
      Object.assign(document.createElement("div"), {
        textContent: entry.nextStep ? `Next: ${entry.nextStep}` : "Next: -"
      })
    );

    const editPanel = document.createElement("div");
    editPanel.className = "edit-panel";
    editPanel.hidden = true;

    const grid = document.createElement("div");
    grid.className = "edit-grid";

    const titleLabel = document.createElement("label");
    titleLabel.textContent = "Title";
    const titleInput = document.createElement("input");
    titleInput.value = entry.title || "";
    titleLabel.appendChild(titleInput);

    const urlLabel = document.createElement("label");
    urlLabel.textContent = "URL";
    const urlInput = document.createElement("input");
    urlInput.value = entry.url || "";
    urlLabel.appendChild(urlInput);

    const tagsLabel = document.createElement("label");
    tagsLabel.className = "full";
    tagsLabel.textContent = "Tags (comma-separated)";
    const tagsInput = document.createElement("input");
    tagsInput.value = (entry.tags || []).join(", ");
    tagsLabel.appendChild(tagsInput);

    const timeLabel = document.createElement("label");
    timeLabel.textContent = "Time spent (minutes)";
    const timeInput = document.createElement("input");
    timeInput.type = "number";
    timeInput.min = "0";
    timeInput.step = "1";
    timeInput.value = entry.timeSpentMin ?? "";
    timeLabel.appendChild(timeInput);

    const solutionLabel = document.createElement("label");
    solutionLabel.className = "full";
    solutionLabel.textContent = "Solution snippet";
    const solutionInput = document.createElement("textarea");
    solutionInput.rows = 4;
    solutionInput.value = entry.solution || "";
    solutionLabel.appendChild(solutionInput);

    const issueLabel = document.createElement("label");
    issueLabel.className = "full";
    issueLabel.textContent = "Issue";
    const issueInput = document.createElement("textarea");
    issueInput.rows = 2;
    issueInput.value = entry.issue || "";
    issueLabel.appendChild(issueInput);

    const nextLabel = document.createElement("label");
    nextLabel.className = "full";
    nextLabel.textContent = "Next step";
    const nextInput = document.createElement("input");
    nextInput.value = entry.nextStep || "";
    nextLabel.appendChild(nextInput);

    grid.append(titleLabel, urlLabel, tagsLabel, timeLabel, solutionLabel, issueLabel, nextLabel);

    const quickTags = document.createElement("div");
    quickTags.className = "quick-tags";
    state.customTags.forEach((tag) => {
      const btn = document.createElement("button");
      btn.className = "quick-tag-btn";
      btn.type = "button";
      btn.textContent = `+${tag}`;
      btn.addEventListener("click", () => {
        const merged = normalizeTags([tagsInput.value, tag]);
        tagsInput.value = merged.join(", ");
      });
      quickTags.appendChild(btn);
    });

    const actions = document.createElement("div");
    actions.className = "edit-actions";

    const saveBtn = document.createElement("button");
    saveBtn.className = "primary";
    saveBtn.type = "button";
    saveBtn.textContent = "Save changes";

    const cancelBtn = document.createElement("button");
    cancelBtn.className = "ghost";
    cancelBtn.type = "button";
    cancelBtn.textContent = "Cancel";

    actions.append(saveBtn, cancelBtn);
    editPanel.append(grid, quickTags, actions);

    editBtn.addEventListener("click", () => {
      editPanel.hidden = !editPanel.hidden;
    });

    cancelBtn.addEventListener("click", () => {
      editPanel.hidden = true;
    });

    saveBtn.addEventListener("click", async () => {
      const minutes = Number.parseInt(timeInput.value, 10);
      const updated = {
        ...entry,
        title: titleInput.value.trim(),
        url: urlInput.value.trim(),
        platform: detectPlatform(urlInput.value.trim(), entry.platform),
        tags: normalizeTags(tagsInput.value),
        timeSpentMin: Number.isFinite(minutes) ? minutes : null,
        solution: solutionInput.value.trim(),
        issue: issueInput.value.trim(),
        nextStep: nextInput.value.trim()
      };

      state.entries = state.entries.map((item) => (item.id === entry.id ? updated : item));
      await saveEntries(state.entries);
      renderAll();
    });

    deleteBtn.addEventListener("click", async () => {
      const confirmed = window.confirm("Delete this entry?");
      if (!confirmed) return;

      state.entries = state.entries.filter((item) => item.id !== entry.id);
      await saveEntries(state.entries);
      renderAll();
    });

    card.append(head, meta, tags, notes, editPanel);
    container.appendChild(card);
  });
}

function extractKeywords(entries) {
  const counts = {};
  entries.forEach((entry) => {
    const text = `${entry.issue || ""} ${entry.nextStep || ""}`.toLowerCase();
    text
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((word) => word.length > 3 && !STOP_WORDS.has(word))
      .forEach((word) => {
        counts[word] = (counts[word] || 0) + 1;
      });
  });

  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([word, count]) => ({ word, count }));
}

function buildCompactAnalysisPayload(entries) {
  const missingEntries = entries.filter((entry) => !entry.solution);
  const slowEntries = entries
    .filter((entry) => Number.isFinite(entry.timeSpentMin))
    .sort((a, b) => (b.timeSpentMin || 0) - (a.timeSpentMin || 0))
    .slice(0, 8);

  const weakTags = buildTagIndex(entries)
    .filter((item) => item.missing > 0)
    .sort((a, b) => b.missing - a.missing || b.total - a.total)
    .slice(0, 8)
    .map((item) => ({ tag: item.tag, missing: item.missing, total: item.total, avgTime: item.avgTime }));

  return {
    totals: {
      entries: entries.length,
      missingSolutions: missingEntries.length,
      withSolutions: entries.length - missingEntries.length
    },
    weakTags,
    topIssueKeywords: extractKeywords(entries),
    samplesMissing: missingEntries.slice(0, 10).map((entry) => ({
      title: truncate(entry.title || "untitled", 80),
      platform: entry.platform,
      tags: (entry.tags || []).slice(0, 4),
      issue: truncate(entry.issue, 120),
      time: entry.timeSpentMin
    })),
    samplesSlow: slowEntries.map((entry) => ({
      title: truncate(entry.title || "untitled", 80),
      platform: entry.platform,
      tags: (entry.tags || []).slice(0, 4),
      time: entry.timeSpentMin,
      issue: truncate(entry.issue, 90)
    }))
  };
}

function formatAiOutput(result) {
  if (!result || typeof result !== "object") {
    return "Could not parse structured AI output.";
  }

  const lines = [];
  lines.push("Key areas:");
  (result.key_areas || []).forEach((item, index) => {
    lines.push(`${index + 1}. ${item.tag || "area"} - ${item.why || ""}`);
    if (item.drill) lines.push(`   Drill: ${item.drill}`);
  });

  lines.push("");
  lines.push("Similar easy problems:");
  (result.easy_practice || []).forEach((item, index) => {
    lines.push(`${index + 1}. ${item.title || "Problem"} (${item.platform || "Any"})`);
    if (item.search_hint) lines.push(`   Search: ${item.search_hint}`);
    if (item.reason) lines.push(`   Why: ${item.reason}`);
  });

  if (result.one_week_plan && result.one_week_plan.length) {
    lines.push("");
    lines.push("One-week plan:");
    result.one_week_plan.forEach((step, index) => {
      lines.push(`${index + 1}. ${step}`);
    });
  }

  return lines.join("\n");
}

async function runAiAnalysis() {
  const status = document.getElementById("aiStatus");
  const output = document.getElementById("aiOutput");
  const apiKey = document.getElementById("geminiApiKey").value.trim();

  if (!apiKey) {
    status.textContent = "Add your Gemini API key first.";
    return;
  }

  if (!state.entries.length) {
    status.textContent = "No entries available for analysis.";
    return;
  }

  await saveSettings({ geminiApiKey: apiKey });
  state.settings.geminiApiKey = apiKey;

  const payload = buildCompactAnalysisPayload(state.entries);
  status.textContent = `Analyzing ${state.entries.length} entries with compact summary to reduce token usage...`;
  output.textContent = "Running analysis...";

  const prompt = [
    "You are a coding practice coach.",
    "Use the compact JSON data to identify weak areas and suggest easy similar practice.",
    "Return strict JSON with keys:",
    "key_areas: array of up to 5 objects {tag, why, drill}",
    "easy_practice: array of up to 8 objects {title, platform, search_hint, reason}",
    "one_week_plan: array of up to 7 short strings",
    "Keep each field concise.",
    `Data: ${JSON.stringify(payload)}`
  ].join("\n");

  try {
    const response = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 700,
          responseMimeType: "application/json"
        }
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Gemini error (${response.status}): ${truncate(errText, 280)}`);
    }

    const data = await response.json();
    const text = data?.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("\n") || "";

    if (!text) {
      throw new Error("No text returned by Gemini.");
    }

    try {
      const parsed = JSON.parse(text);
      output.textContent = formatAiOutput(parsed);
    } catch (error) {
      output.textContent = text;
    }

    status.textContent = "Analysis ready.";
  } catch (error) {
    status.textContent = "AI analysis failed.";
    output.textContent = error.message || "Unknown error.";
  }
}

function renderEntriesOnly() {
  const entriesList = document.getElementById("entriesList");
  const filtered = applyFilters(state.entries, state.filters.query, state.filters.tag);
  renderEntries(entriesList, filtered);
}

function renderAll() {
  updateSummary(state.entries);
  populateTagFilter(document.getElementById("tagFilter"), state.entries, state.customTags);
  renderCustomTags();
  renderFindings(document.getElementById("findingsList"), state.entries);
  renderEntriesOnly();
}

async function reloadAll() {
  const [entries, customTags, settings] = await Promise.all([loadEntries(), loadCustomTags(), loadSettings()]);
  state.entries = entries;
  state.customTags = customTags;
  state.settings = settings;

  const keyInput = document.getElementById("geminiApiKey");
  if (!keyInput.value) {
    keyInput.value = settings.geminiApiKey || "";
  }

  renderAll();
}

document.addEventListener("DOMContentLoaded", async () => {
  const refreshBtn = document.getElementById("refresh");
  const clearBtn = document.getElementById("clear");
  const searchInput = document.getElementById("search");
  const tagFilter = document.getElementById("tagFilter");
  const customTagInput = document.getElementById("customTagInput");
  const addCustomTagBtn = document.getElementById("addCustomTag");
  const exportCsvBtn = document.getElementById("exportCsv");
  const saveGeminiKeyBtn = document.getElementById("saveGeminiKey");
  const runAiAnalysisBtn = document.getElementById("runAiAnalysis");
  const aiStatus = document.getElementById("aiStatus");
  const geminiApiKeyInput = document.getElementById("geminiApiKey");

  await reloadAll();

  refreshBtn.addEventListener("click", async () => {
    await reloadAll();
  });

  clearBtn.addEventListener("click", () => {
    searchInput.value = "";
    tagFilter.value = "";
    state.filters.query = "";
    state.filters.tag = "";
    renderEntriesOnly();
  });

  searchInput.addEventListener("input", () => {
    state.filters.query = searchInput.value.trim();
    renderEntriesOnly();
  });

  tagFilter.addEventListener("change", () => {
    state.filters.tag = tagFilter.value;
    renderEntriesOnly();
  });

  addCustomTagBtn.addEventListener("click", async () => {
    const tag = normalizeTags(customTagInput.value)[0];
    if (!tag) return;

    state.customTags = normalizeTags([...state.customTags, tag]);
    await saveCustomTags(state.customTags);
    customTagInput.value = "";
    renderAll();
  });

  customTagInput.addEventListener("keydown", async (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    addCustomTagBtn.click();
  });

  exportCsvBtn.addEventListener("click", () => {
    exportEntriesToCsv(state.entries);
  });

  saveGeminiKeyBtn.addEventListener("click", async () => {
    const apiKey = geminiApiKeyInput.value.trim();
    await saveSettings({ geminiApiKey: apiKey });
    state.settings.geminiApiKey = apiKey;
    aiStatus.textContent = apiKey ? "Gemini API key saved." : "Gemini API key cleared.";
  });

  runAiAnalysisBtn.addEventListener("click", async () => {
    await runAiAnalysis();
  });
});

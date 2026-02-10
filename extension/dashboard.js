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

function buildTagIndex(entries) {
  const stats = {};
  entries.forEach((entry) => {
    const tags = entry.tags && entry.tags.length ? entry.tags : ["untagged"];
    tags.forEach((tag) => {
      if (!stats[tag]) {
        stats[tag] = { tag, total: 0, missing: 0, missingEntries: [] };
      }
      stats[tag].total += 1;
      if (!entry.solution) {
        stats[tag].missing += 1;
        stats[tag].missingEntries.push(entry);
      }
    });
  });
  return Object.values(stats);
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

    card.appendChild(title);
    card.appendChild(list);
    container.appendChild(card);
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

    const status = document.createElement("span");
    status.className = "status-pill " + (entry.solution ? "ok" : "missing");
    status.textContent = entry.solution ? "Has solution" : "Missing solution";

    head.appendChild(link);
    head.appendChild(status);

    const meta = document.createElement("div");
    meta.className = "entry-meta";
    const platform = document.createElement("span");
    platform.textContent = entry.platform || "Unknown";
    const time = document.createElement("span");
    time.textContent = entry.timeSpentMin ? `${entry.timeSpentMin} min` : "time n/a";
    const date = document.createElement("span");
    date.textContent = formatDate(entry.createdAt);
    meta.append(platform, time, date);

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
    if (entry.issue) {
      const issue = document.createElement("div");
      issue.textContent = `Issue: ${entry.issue}`;
      notes.appendChild(issue);
    }
    if (entry.nextStep) {
      const next = document.createElement("div");
      next.textContent = `Next: ${entry.nextStep}`;
      notes.appendChild(next);
    }
    if (!entry.issue && !entry.nextStep) {
      const empty = document.createElement("div");
      empty.textContent = "No reflection notes.";
      notes.appendChild(empty);
    }

    card.append(head, meta, tags, notes);
    container.appendChild(card);
  });
}

function populateTagFilter(select, entries) {
  const tags = new Set();
  entries.forEach((entry) => {
    (entry.tags && entry.tags.length ? entry.tags : ["untagged"]).forEach((tag) => tags.add(tag));
  });

  const currentValue = select.value;
  select.innerHTML = "<option value=\"\">All tags</option>";
  Array.from(tags)
    .sort()
    .forEach((tag) => {
      const option = document.createElement("option");
      option.value = tag;
      option.textContent = tag;
      select.appendChild(option);
    });
  select.value = currentValue;
}

function applyFilters(entries, query, tag) {
  return entries.filter((entry) => {
    const matchesTag = tag
      ? (entry.tags && entry.tags.length ? entry.tags : ["untagged"]).includes(tag)
      : true;
    const text = `${entry.title || ""} ${entry.url || ""}`.toLowerCase();
    const matchesQuery = query ? text.includes(query.toLowerCase()) : true;
    return matchesTag && matchesQuery;
  });
}

async function renderDashboard() {
  const entries = await loadEntries();
  const totalCount = document.getElementById("totalCount");
  const solvedCount = document.getElementById("solvedCount");
  const missingCount = document.getElementById("missingCount");
  const findingsList = document.getElementById("findingsList");
  const entriesList = document.getElementById("entriesList");
  const tagFilter = document.getElementById("tagFilter");
  const searchInput = document.getElementById("search");

  const solved = entries.filter((entry) => entry.solution).length;
  totalCount.textContent = entries.length;
  solvedCount.textContent = solved;
  missingCount.textContent = entries.length - solved;

  populateTagFilter(tagFilter, entries);

  const filtered = applyFilters(entries, searchInput.value.trim(), tagFilter.value);
  renderFindings(findingsList, entries);
  renderEntries(entriesList, filtered);

  searchInput.addEventListener("input", () => {
    const updated = applyFilters(entries, searchInput.value.trim(), tagFilter.value);
    renderEntries(entriesList, updated);
  });

  tagFilter.addEventListener("change", () => {
    const updated = applyFilters(entries, searchInput.value.trim(), tagFilter.value);
    renderEntries(entriesList, updated);
  });
}

document.addEventListener("DOMContentLoaded", () => {
  const refreshBtn = document.getElementById("refresh");
  const clearBtn = document.getElementById("clear");
  const searchInput = document.getElementById("search");
  const tagFilter = document.getElementById("tagFilter");

  renderDashboard();

  refreshBtn.addEventListener("click", () => {
    renderDashboard();
  });

  clearBtn.addEventListener("click", () => {
    searchInput.value = "";
    tagFilter.value = "";
    renderDashboard();
  });
});

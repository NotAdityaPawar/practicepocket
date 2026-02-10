async function getActiveTab() {
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    return tabs[0];
  } catch (error) {
    return null;
  }
}

function getPlatform(url) {
  if (!url) return "Unknown";
  try {
    const host = new URL(url).hostname;
    if (host.includes("leetcode")) return "LeetCode";
    if (host.includes("codeforces")) return "Codeforces";
    return host;
  } catch (error) {
    return "Unknown";
  }
}

function showStatus(element, message, isError = false) {
  element.textContent = message;
  element.style.color = isError ? "#d14335" : "#4d5b6b";
}

function renderCustomTagOptions(datalist, customTags) {
  datalist.innerHTML = "";
  customTags.forEach((tag) => {
    const option = document.createElement("option");
    option.value = tag;
    datalist.appendChild(option);
  });
}

async function hydrateFromTab(urlInput, titleInput, platformPill, statusEl) {
  const tab = await getActiveTab();
  if (!tab) {
    showStatus(statusEl, "Could not read the current tab.", true);
    return;
  }

  urlInput.value = tab.url || "";
  titleInput.value = tab.title || "";
  platformPill.textContent = `Platform: ${getPlatform(tab.url)}`;
  showStatus(statusEl, "Ready to capture your practice.");
}

document.addEventListener("DOMContentLoaded", async () => {
  const urlInput = document.getElementById("url");
  const titleInput = document.getElementById("title");
  const tagsInput = document.getElementById("tags");
  const timeInput = document.getElementById("time");
  const solutionInput = document.getElementById("solution");
  const issueInput = document.getElementById("issue");
  const nextStepInput = document.getElementById("nextStep");
  const platformPill = document.getElementById("platform");
  const statusEl = document.getElementById("status");
  const saveBtn = document.getElementById("save");
  const openDashboardBtn = document.getElementById("openDashboard");
  const refreshBtn = document.getElementById("refreshTab");
  const customTagsList = document.getElementById("customTagsList");

  const customTags = await loadCustomTags();
  renderCustomTagOptions(customTagsList, customTags);

  await hydrateFromTab(urlInput, titleInput, platformPill, statusEl);

  refreshBtn.addEventListener("click", async () => {
    await hydrateFromTab(urlInput, titleInput, platformPill, statusEl);
  });

  saveBtn.addEventListener("click", async () => {
    const url = urlInput.value.trim();
    const title = titleInput.value.trim();
    const tags = normalizeTags(tagsInput.value);
    const timeSpent = Number.parseInt(timeInput.value, 10);
    const solution = solutionInput.value.trim();
    const issue = issueInput.value.trim();
    const nextStep = nextStepInput.value.trim();

    if (!url && !title) {
      showStatus(statusEl, "Add at least a URL or title.", true);
      return;
    }

    const entry = {
      id: createId(),
      url,
      title,
      platform: getPlatform(url),
      tags,
      timeSpentMin: Number.isFinite(timeSpent) ? timeSpent : null,
      solution,
      issue,
      nextStep,
      createdAt: new Date().toISOString()
    };

    const entries = await loadEntries();
    entries.unshift(entry);
    await saveEntries(entries);

    solutionInput.value = "";
    issueInput.value = "";
    nextStepInput.value = "";
    timeInput.value = "";
    tagsInput.value = "";

    showStatus(statusEl, "Saved. Want to capture another problem?");
  });

  openDashboardBtn.addEventListener("click", () => {
    chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html") });
  });
});

const STORAGE_KEYS = {
  autoCollapseOutdated: "autoCollapseOutdated",
  autoCollapseLastCommentMine: "autoCollapseLastCommentMine",
  autoExpandHiddenConversations: "autoExpandHiddenConversations",
  githubUsername: "githubUsername",
};

const DEFAULT_SETTINGS = {
  [STORAGE_KEYS.autoCollapseOutdated]: true,
  [STORAGE_KEYS.autoCollapseLastCommentMine]: true,
  [STORAGE_KEYS.autoExpandHiddenConversations]: true,
  [STORAGE_KEYS.githubUsername]: "",
};

function setStatus(message) {
  document.getElementById("status").textContent = message;
}

function isPullRequestUrl(url) {
  if (!url) {
    return false;
  }
  try {
    const { hostname, pathname } = new URL(url);
    if (!hostname.endsWith("github.com")) {
      return false;
    }
    return /^\/[^/]+\/[^/]+\/pull\/\d+/.test(pathname);
  } catch {
    return false;
  }
}

function getActiveTab() {
  return new Promise((resolve) => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      resolve(tabs[0]);
    });
  });
}

function sendMessage(tabId, message) {
  return new Promise((resolve) => {
    chrome.tabs.sendMessage(tabId, message, (response) => {
      if (chrome.runtime.lastError) {
        resolve({ error: chrome.runtime.lastError.message });
        return;
      }
      resolve({ response });
    });
  });
}

function injectContentScript(tabId) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: "gprc-inject", tabId }, (response) => {
      if (chrome.runtime.lastError) {
        resolve({
          error:
            chrome.runtime.lastError.message ||
            "Background worker unavailable — reload the extension at chrome://extensions",
        });
        return;
      }
      if (!response?.ok) {
        resolve({ error: response?.error || "Could not inject into this tab" });
        return;
      }
      resolve({ ok: true });
    });
  });
}

async function ensureContentScript(tab) {
  const ping = await sendMessage(tab.id, { type: "ping" });
  if (ping.response?.ok) {
    return ping.response;
  }

  const injected = await injectContentScript(tab.id);
  if (injected.error) {
    return injected;
  }

  await new Promise((resolve) => setTimeout(resolve, 100));

  const retry = await sendMessage(tab.id, { type: "ping" });
  if (retry.response?.ok) {
    return retry.response;
  }

  return { error: retry.error || "Content script did not start" };
}

async function sendToActiveTab(type) {
  const tab = await getActiveTab();

  if (!tab?.id) {
    setStatus("No active tab found.");
    return null;
  }

  if (!isPullRequestUrl(tab.url)) {
    setStatus("Open a pull request page (github.com/owner/repo/pull/123).");
    return null;
  }

  const ready = await ensureContentScript(tab);
  if (ready.error) {
    setStatus(
      `${ready.error} — reload the extension at chrome://extensions, then hard-refresh the PR tab (Cmd+Shift+R).`
    );
    return null;
  }

  const result = await sendMessage(tab.id, { type });
  if (result.error) {
    setStatus(`Error: ${result.error}`);
    return null;
  }

  return result.response;
}

function saveSettings() {
  const payload = {
    [STORAGE_KEYS.autoCollapseOutdated]: document.getElementById("auto-collapse-outdated")
      .checked,
    [STORAGE_KEYS.autoCollapseLastCommentMine]: document.getElementById(
      "auto-collapse-mine"
    ).checked,
    [STORAGE_KEYS.autoExpandHiddenConversations]: document.getElementById(
      "auto-expand-hidden"
    ).checked,
    [STORAGE_KEYS.githubUsername]: document.getElementById("username").value.trim(),
  };
  chrome.storage.sync.set(payload);
  chrome.storage.local.set(payload);
}

const outdatedCheckbox = document.getElementById("auto-collapse-outdated");
const mineCheckbox = document.getElementById("auto-collapse-mine");
const hiddenCheckbox = document.getElementById("auto-expand-hidden");
const usernameInput = document.getElementById("username");
const detectedEl = document.getElementById("detected");

chrome.storage.sync.get(DEFAULT_SETTINGS, (stored) => {
  outdatedCheckbox.checked = stored[STORAGE_KEYS.autoCollapseOutdated] !== false;
  mineCheckbox.checked = stored[STORAGE_KEYS.autoCollapseLastCommentMine] !== false;
  hiddenCheckbox.checked = stored[STORAGE_KEYS.autoExpandHiddenConversations] !== false;
  usernameInput.value = String(stored[STORAGE_KEYS.githubUsername] || "");
});

async function refreshDetectedFromTab() {
  const tab = await getActiveTab();
  if (!tab?.id || !isPullRequestUrl(tab.url)) {
    detectedEl.textContent = usernameInput.value.trim()
      ? `Using: ${usernameInput.value.trim()}`
      : "Open a PR page to auto-detect username";
    return;
  }

  const ready = await ensureContentScript(tab);
  if (ready.error) {
    detectedEl.textContent = usernameInput.value.trim()
      ? `Using: ${usernameInput.value.trim()}`
      : "Refresh the PR tab to connect";
    return;
  }

  const result = await sendMessage(tab.id, { type: "getDetectedUsername" });
  if (result.response?.username) {
    detectedEl.textContent = `Detected on page: ${result.response.username}`;
    return;
  }

  detectedEl.textContent = usernameInput.value.trim()
    ? `Using: ${usernameInput.value.trim()}`
    : "Enter your GitHub username";
}

refreshDetectedFromTab();

outdatedCheckbox.addEventListener("change", saveSettings);
mineCheckbox.addEventListener("change", saveSettings);
hiddenCheckbox.addEventListener("change", saveSettings);

document.getElementById("first-unactioned").addEventListener("click", async () => {
  const response = await sendToActiveTab("goToFirstUnactioned");
  if (!response) {
    return;
  }
  if (response.error) {
    setStatus(response.error);
    return;
  }
  if (!response.found) {
    setStatus("No unactioned feedback found on this page");
    return;
  }
  setStatus("Jumped to first thread needing your attention");
});

let usernameTimer = null;
usernameInput.addEventListener("input", () => {
  clearTimeout(usernameTimer);
  usernameTimer = setTimeout(saveSettings, 300);
});

document.getElementById("collapse-auto").addEventListener("click", async () => {
  const response = await sendToActiveTab("collapseAuto");
  if (!response) {
    return;
  }
  setStatus(
    response.count === 0
      ? "Nothing matched auto-collapse rules."
      : `Collapsed ${response.count} thread(s).`
  );
});

document.getElementById("collapse-mine").addEventListener("click", async () => {
  const response = await sendToActiveTab("collapseLastCommentMine");
  if (!response) {
    return;
  }
  setStatus(
    response.count === 0
      ? "No expanded threads where you replied last."
      : `Collapsed ${response.count} thread(s).`
  );
});

document.getElementById("collapse-outdated").addEventListener("click", async () => {
  const response = await sendToActiveTab("collapseOutdated");
  if (!response) {
    return;
  }
  setStatus(
    response.count === 0
      ? "No expanded outdated threads found."
      : `Collapsed ${response.count} outdated thread(s).`
  );
});

document.getElementById("collapse-all").addEventListener("click", async () => {
  const response = await sendToActiveTab("collapseAll");
  if (!response) {
    return;
  }
  setStatus(
    response.count === 0
      ? "All threads are already collapsed."
      : `Collapsed ${response.count} thread(s).`
  );
});

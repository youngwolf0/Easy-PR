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

const RETRY_DELAYS_MS = [0, 300, 800, 1500, 3000, 6000];
const HIDDEN_EXPAND_COLLAPSE_DELAYS_MS = [400, 1000, 2000, 4000, 7000];

const INLINE_STYLES = `
#gprc-toolbar{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;margin:0 0 16px;padding:10px 12px;border:1px solid #d0d7de;border-radius:6px;background:#f6f8fa;font-size:14px;line-height:1.4}
.gprc-toggle{display:inline-flex;align-items:center;gap:8px;margin:0;cursor:pointer;user-select:none;color:#1f2328}
.gprc-toggle input{width:16px;height:16px;margin:0;cursor:pointer}
.gprc-username-row{display:inline-flex;align-items:center;gap:8px;margin:0;flex:1 1 220px;min-width:200px;color:#1f2328}
.gprc-username-row input{flex:1;min-width:120px;padding:4px 8px;border:1px solid #d0d7de;border-radius:6px;font-size:13px}
.gprc-detected{flex:1 1 100%;font-size:12px;color:#656d76}
.gprc-actions{display:inline-flex;flex-wrap:wrap;gap:8px}
.gprc-button{padding:5px 12px;border:1px solid #d0d7de;border-radius:6px;background:#f6f8fa;color:#24292f;font-size:14px;font-weight:500;cursor:pointer}
.gprc-button:hover{background:#f3f4f6}
.gprc-status{flex:1 1 100%;min-height:1.2em;font-size:12px;color:#656d76}
.gprc-button-primary{background:#0969da;color:#fff;border-color:#0969da}
.gprc-button-primary:hover{background:#0860ca}
.gprc-highlight{outline:2px solid #0969da;outline-offset:3px;border-radius:6px;scroll-margin-top:80px}
`;

function injectInlineStyles() {
  if (document.getElementById("gprc-inline-styles")) {
    return;
  }
  const style = document.createElement("style");
  style.id = "gprc-inline-styles";
  style.textContent = INLINE_STYLES;
  document.documentElement.appendChild(style);
}

function getReviewThreads() {
  return Array.from(document.querySelectorAll("review-thread-collapsible"));
}

function isOutdatedThread(thread) {
  const label = thread.querySelector('span[title="Label: Outdated"]');
  if (label && /outdated/i.test(label.textContent)) {
    return true;
  }
  const outdatedBadge = Array.from(thread.querySelectorAll(".Label")).find((el) =>
    /outdated/i.test(el.textContent)
  );
  return Boolean(outdatedBadge);
}

function getToggleButton(thread) {
  return thread.querySelector('[data-target="review-thread-collapsible.button"]');
}

function isThreadExpanded(thread) {
  const button = getToggleButton(thread);
  if (button?.getAttribute("aria-expanded") === "true") {
    return true;
  }
  const body = thread.querySelector('[data-target="review-thread-collapsible.body"]');
  if (body && !body.hidden && !body.hasAttribute("hidden")) {
    return true;
  }
  return thread.classList.contains("open");
}

function triggerToggleClick(element) {
  if (!(element instanceof HTMLElement)) {
    return;
  }
  element.dispatchEvent(
    new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window })
  );
  element.dispatchEvent(
    new MouseEvent("mouseup", { bubbles: true, cancelable: true, view: window })
  );
  element.dispatchEvent(
    new MouseEvent("click", { bubbles: true, cancelable: true, view: window })
  );
}

function applyDomCollapse(thread) {
  thread.classList.remove("open");
  const body = thread.querySelector('[data-target="review-thread-collapsible.body"]');
  if (body) {
    body.hidden = true;
    body.setAttribute("hidden", "");
  }
  const button = getToggleButton(thread);
  if (button) {
    button.setAttribute("aria-expanded", "false");
  }
}

function collapseThread(thread) {
  if (!isThreadExpanded(thread)) {
    return false;
  }

  const toggleTargets = thread.querySelectorAll(
    '[data-action*="review-thread-collapsible#toggle"]'
  );
  for (const target of toggleTargets) {
    triggerToggleClick(target);
  }

  const toggleButton = getToggleButton(thread);
  if (toggleButton) {
    triggerToggleClick(toggleButton);
  }

  if (typeof thread.toggle === "function") {
    try {
      thread.toggle();
    } catch {
      /* custom element may not expose toggle */
    }
  }

  if (!isThreadExpanded(thread)) {
    return true;
  }

  applyDomCollapse(thread);
  return !isThreadExpanded(thread);
}

function collapseThreads(threads) {
  let collapsed = 0;
  for (const thread of threads) {
    if (collapseThread(thread)) {
      collapsed += 1;
    }
  }
  return collapsed;
}

function applyDomExpand(thread) {
  thread.classList.add("open");
  const body = thread.querySelector('[data-target="review-thread-collapsible.body"]');
  if (body) {
    body.hidden = false;
    body.removeAttribute("hidden");
  }
  const button = getToggleButton(thread);
  if (button) {
    button.setAttribute("aria-expanded", "true");
  }
}

function expandThread(thread) {
  if (isThreadExpanded(thread)) {
    return false;
  }

  const toggleTargets = thread.querySelectorAll(
    '[data-action*="review-thread-collapsible#toggle"]'
  );
  for (const target of toggleTargets) {
    triggerToggleClick(target);
  }

  const toggleButton = getToggleButton(thread);
  if (toggleButton) {
    triggerToggleClick(toggleButton);
  }

  if (!isThreadExpanded(thread)) {
    applyDomExpand(thread);
  }

  return isThreadExpanded(thread);
}

function findHiddenConversationsButton(form) {
  return Array.from(form.querySelectorAll('button[type="submit"]')).find(
    (button) =>
      /hidden conversations?/i.test(button.textContent.trim()) &&
      !button.classList.contains("ajax-pagination-btn")
  );
}

function expandHiddenConversations() {
  const forms = document.querySelectorAll("form.js-review-hidden-comment-ids");
  let expanded = 0;

  for (const form of forms) {
    if (form.dataset.gprcHiddenExpanded === "true") {
      continue;
    }

    const button = findHiddenConversationsButton(form);
    if (!button || button.disabled) {
      continue;
    }

    form.dataset.gprcHiddenExpanded = "true";
    if (typeof form.requestSubmit === "function") {
      form.requestSubmit(button);
    } else {
      triggerToggleClick(button);
    }
    expanded += 1;
  }

  if (expanded > 0) {
    scheduleCollapseAfterHiddenExpand();
  }

  return expanded;
}

let hiddenExpandCollapseGeneration = 0;

function scheduleCollapseAfterHiddenExpand() {
  const generation = ++hiddenExpandCollapseGeneration;

  HIDDEN_EXPAND_COLLAPSE_DELAYS_MS.forEach((delayMs) => {
    setTimeout(() => {
      if (generation !== hiddenExpandCollapseGeneration) {
        return;
      }
      readSettings().then((settings) => {
        if (
          !settings.autoCollapseOutdated &&
          !settings.autoCollapseLastCommentMine
        ) {
          return;
        }
        collapseAutoThreads().then(updateToolbarStats);
      });
    }, delayMs);
  });
}

function detectUsernameFromPage() {
  const clientEnv = document.getElementById("client-env");
  if (clientEnv?.textContent) {
    try {
      const data = JSON.parse(clientEnv.textContent);
      if (data.login) {
        return String(data.login).trim();
      }
    } catch {
      /* ignore */
    }
  }

  const viewerMatch = document.documentElement.innerHTML.match(
    /"viewerLogin":"([^"]+)"/
  );
  if (viewerMatch?.[1]) {
    return viewerMatch[1].trim();
  }

  const metaLogin = document.querySelector('meta[name="user-login"]');
  if (metaLogin?.content) {
    return metaLogin.content.trim();
  }

  const headerAvatar = document.querySelector(
    'meta[name="octolytics-dimension-user_login"]'
  );
  if (headerAvatar?.content) {
    return headerAvatar.content.trim();
  }

  return "";
}

function normalizeUsername(username) {
  return username.trim().replace(/^@/, "").toLowerCase();
}

function readSettings() {
  return new Promise((resolve) => {
    const finish = (stored) => {
      resolve({
        autoCollapseOutdated: stored[STORAGE_KEYS.autoCollapseOutdated] !== false,
        autoCollapseLastCommentMine:
          stored[STORAGE_KEYS.autoCollapseLastCommentMine] !== false,
        autoExpandHiddenConversations:
          stored[STORAGE_KEYS.autoExpandHiddenConversations] !== false,
        githubUsername: String(stored[STORAGE_KEYS.githubUsername] || "").trim(),
      });
    };

    chrome.storage.sync.get(DEFAULT_SETTINGS, (syncStored) => {
      if (chrome.runtime.lastError) {
        chrome.storage.local.get(DEFAULT_SETTINGS, finish);
        return;
      }
      finish(syncStored);
    });
  });
}

function writeSettings(partial) {
  chrome.storage.sync.set(partial);
  chrome.storage.local.set(partial);
}

function resolveUsername(settings) {
  const configured = settings.githubUsername.trim();
  if (configured) {
    return normalizeUsername(configured);
  }
  const detected = detectUsernameFromPage();
  return detected ? normalizeUsername(detected) : "";
}

function getThreadComments(thread) {
  const body = thread.querySelector('[data-target="review-thread-collapsible.body"]');
  if (!body) {
    return [];
  }

  const comments = Array.from(
    body.querySelectorAll(
      '[id^="discussion_r"].js-comment, [id^="discussion_r"].timeline-comment-group'
    )
  ).filter((node) => node.querySelector(".comment-body, .js-comment-body, a.author"));

  return comments;
}

function getCommentAuthorLogin(comment) {
  const author = comment.querySelector('a.author[href^="/"]');
  if (!author) {
    return "";
  }
  const href = author.getAttribute("href") || "";
  const match = href.match(/^\/([^/?#]+)/);
  return match ? normalizeUsername(match[1]) : "";
}

function isLastCommentByUser(thread, username) {
  if (!username) {
    return false;
  }

  const comments = getThreadComments(thread);
  if (comments.length === 0) {
    return false;
  }

  const lastComment = comments[comments.length - 1];
  if (lastComment.classList.contains("current-user")) {
    return true;
  }

  return getCommentAuthorLogin(lastComment) === username;
}

function isLastCommentMineThread(thread, username) {
  return isLastCommentByUser(thread, username);
}

function isResolvedThread(thread) {
  return thread.getAttribute("data-resolved") === "true";
}

function isUnactionedThread(thread, username) {
  if (!username) {
    return false;
  }
  if (isOutdatedThread(thread)) {
    return false;
  }
  if (isResolvedThread(thread)) {
    return false;
  }
  const comments = getThreadComments(thread);
  if (comments.length === 0) {
    return false;
  }
  return !isLastCommentByUser(thread, username);
}

function findFirstUnactionedThread(username) {
  for (const thread of getReviewThreads()) {
    if (isUnactionedThread(thread, username)) {
      return thread;
    }
  }
  return null;
}

function highlightThread(thread) {
  thread.classList.add("gprc-highlight");
  clearTimeout(highlightThread.timer);
  highlightThread.timer = setTimeout(() => {
    thread.classList.remove("gprc-highlight");
  }, 3500);
}

function jumpToUnactionedThread(username) {
  const thread = findFirstUnactionedThread(username);
  if (!thread) {
    return { found: false };
  }

  expandThread(thread);
  thread.scrollIntoView({ behavior: "smooth", block: "center" });
  highlightThread(thread);
  return { found: true };
}

function goToFirstUnactionedFeedback() {
  return readSettings().then((settings) => {
    const username = resolveUsername(settings);
    if (!username) {
      return { found: false, error: "Set your GitHub username or open the PR while logged in" };
    }

    const hasUnexpandedHidden = document.querySelector(
      'form.js-review-hidden-comment-ids:not([data-gprc-hidden-expanded="true"])'
    );
    if (hasUnexpandedHidden) {
      expandHiddenConversations();
      return new Promise((resolve) => {
        setTimeout(() => {
          resolve(jumpToUnactionedThread(username));
        }, 1200);
      });
    }

    return jumpToUnactionedThread(username);
  });
}

async function getThreadsMatchingAutoCollapse() {
  const settings = await readSettings();
  const username = resolveUsername(settings);

  return getReviewThreads().filter((thread) => {
    if (!isThreadExpanded(thread)) {
      return false;
    }
    if (settings.autoCollapseOutdated && isOutdatedThread(thread)) {
      return true;
    }
    if (settings.autoCollapseLastCommentMine && isLastCommentMineThread(thread, username)) {
      return true;
    }
    return false;
  });
}

function collapseOutdatedThreads() {
  const threads = getReviewThreads().filter(
    (thread) => isOutdatedThread(thread) && isThreadExpanded(thread)
  );
  return collapseThreads(threads);
}

function collapseLastCommentMineThreads() {
  return readSettings().then((settings) => {
    const username = resolveUsername(settings);
    if (!username) {
      return 0;
    }
    const threads = getReviewThreads().filter(
      (thread) =>
        isThreadExpanded(thread) && isLastCommentMineThread(thread, username)
    );
    return collapseThreads(threads);
  });
}

function collapseAutoThreads() {
  return getThreadsMatchingAutoCollapse().then(collapseThreads);
}

function collapseAllThreads() {
  const threads = getReviewThreads().filter(isThreadExpanded);
  return collapseThreads(threads);
}

let debounceTimer = null;
let retryGeneration = 0;

function schedulePageMaintenance() {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    runPageMaintenancePasses();
  }, 150);
}

function runPageMaintenanceForSettings(settings) {
  if (settings.autoExpandHiddenConversations) {
    expandHiddenConversations();
  }
  return collapseAutoThreads();
}

function runPageMaintenancePasses() {
  const generation = ++retryGeneration;

  RETRY_DELAYS_MS.forEach((delayMs) => {
    setTimeout(() => {
      if (generation !== retryGeneration) {
        return;
      }
      readSettings().then((settings) => {
        runPageMaintenanceForSettings(settings).then(updateToolbarStats);
      });
    }, delayMs);
  });
}

function updateToolbarStats(collapsedCount) {
  const status = document.getElementById("gprc-status");
  if (!status || collapsedCount === undefined) {
    return;
  }
  const threads = getReviewThreads();
  const expanded = threads.filter(isThreadExpanded).length;
  if (collapsedCount > 0) {
    status.textContent = `Collapsed ${collapsedCount} thread(s) (${expanded} still expanded)`;
  }
}

function mutationAddsReviewThreads(mutations) {
  for (const mutation of mutations) {
    for (const node of mutation.addedNodes) {
      if (node.nodeType !== Node.ELEMENT_NODE) {
        continue;
      }
      if (node.matches?.("review-thread-collapsible")) {
        return true;
      }
      if (node.querySelector?.("review-thread-collapsible")) {
        return true;
      }
    }
  }
  return false;
}

function shouldReactToMutation(mutations) {
  for (const mutation of mutations) {
    if (mutation.type === "attributes") {
      const target = mutation.target;
      if (
        target instanceof Element &&
        (target.matches?.("review-thread-collapsible") ||
          target.closest?.("review-thread-collapsible") ||
          mutation.attributeName === "aria-expanded" ||
          mutation.attributeName === "class" ||
          mutation.attributeName === "hidden")
      ) {
        return true;
      }
    }
    if (mutation.type === "childList") {
      if (mutationAddsReviewThreads(mutations)) {
        return true;
      }
      for (const node of mutation.addedNodes) {
        if (node.nodeType !== Node.ELEMENT_NODE) {
          continue;
        }
        if (
          node.matches?.("form.js-review-hidden-comment-ids") ||
          node.querySelector?.("form.js-review-hidden-comment-ids")
        ) {
          return true;
        }
      }
    }
  }
  return false;
}

function getToolbarInsertPoint() {
  const discussion = document.querySelector(".pull-discussion-timeline");
  if (discussion?.parentElement) {
    return { parent: discussion.parentElement, before: discussion };
  }

  const reactDiscussion = document.querySelector(".js-discussion");
  if (reactDiscussion?.parentElement) {
    return { parent: reactDiscussion.parentElement, before: reactDiscussion };
  }

  const diffRoot = document.querySelector("#diff-comparison-viewer-container");
  if (diffRoot?.parentElement) {
    return { parent: diffRoot.parentElement, before: diffRoot };
  }

  return null;
}

function injectToolbar() {
  if (document.getElementById("gprc-toolbar")) {
    return true;
  }

  const insertPoint = getToolbarInsertPoint();
  if (!insertPoint) {
    return false;
  }

  const toolbar = document.createElement("div");
  toolbar.id = "gprc-toolbar";
  toolbar.setAttribute("role", "region");
  toolbar.setAttribute("aria-label", "PR review collapse controls");

  const outdatedLabel = document.createElement("label");
  outdatedLabel.className = "gprc-toggle";
  const outdatedCheckbox = document.createElement("input");
  outdatedCheckbox.type = "checkbox";
  outdatedCheckbox.id = "gprc-auto-collapse-outdated";
  const outdatedText = document.createElement("span");
  outdatedText.textContent = "Auto-collapse outdated";
  outdatedLabel.append(outdatedCheckbox, outdatedText);

  const mineLabel = document.createElement("label");
  mineLabel.className = "gprc-toggle";
  const mineCheckbox = document.createElement("input");
  mineCheckbox.type = "checkbox";
  mineCheckbox.id = "gprc-auto-collapse-mine";
  const mineText = document.createElement("span");
  mineText.textContent = "Auto-collapse if I replied last";
  mineLabel.append(mineCheckbox, mineText);

  const hiddenLabel = document.createElement("label");
  hiddenLabel.className = "gprc-toggle";
  const hiddenCheckbox = document.createElement("input");
  hiddenCheckbox.type = "checkbox";
  hiddenCheckbox.id = "gprc-auto-expand-hidden";
  const hiddenText = document.createElement("span");
  hiddenText.textContent = "Auto-expand hidden conversations";
  hiddenLabel.append(hiddenCheckbox, hiddenText);

  const usernameRow = document.createElement("label");
  usernameRow.className = "gprc-username-row";
  const usernameLabel = document.createElement("span");
  usernameLabel.textContent = "GitHub username";
  const usernameInput = document.createElement("input");
  usernameInput.type = "text";
  usernameInput.id = "gprc-username";
  usernameInput.placeholder = "Auto-detect from page";
  usernameInput.autocomplete = "off";
  usernameInput.spellcheck = false;
  usernameRow.append(usernameLabel, usernameInput);

  const detectedHint = document.createElement("span");
  detectedHint.className = "gprc-detected";
  detectedHint.id = "gprc-detected-username";

  const actions = document.createElement("div");
  actions.className = "gprc-actions";

  const collapseAllButton = document.createElement("button");
  collapseAllButton.type = "button";
  collapseAllButton.className = "gprc-button";
  collapseAllButton.textContent = "Collapse all";

  const collapseMineButton = document.createElement("button");
  collapseMineButton.type = "button";
  collapseMineButton.className = "gprc-button";
  collapseMineButton.textContent = "Collapse my last replies";

  const runNowButton = document.createElement("button");
  runNowButton.type = "button";
  runNowButton.className = "gprc-button";
  runNowButton.textContent = "Run now";

  const firstUnactionedButton = document.createElement("button");
  firstUnactionedButton.type = "button";
  firstUnactionedButton.className = "gprc-button gprc-button-primary";
  firstUnactionedButton.textContent = "First unactioned feedback";

  actions.append(firstUnactionedButton, runNowButton, collapseMineButton, collapseAllButton);

  const status = document.createElement("span");
  status.className = "gprc-status";
  status.id = "gprc-status";
  status.setAttribute("aria-live", "polite");

  toolbar.append(
    outdatedLabel,
    mineLabel,
    hiddenLabel,
    usernameRow,
    detectedHint,
    actions,
    status
  );

  const showStatus = (message) => {
    status.textContent = message;
    clearTimeout(showStatus.timer);
    showStatus.timer = setTimeout(() => {
      if (status.textContent === message) {
        status.textContent = "";
      }
    }, 4000);
  };

  const refreshDetectedHint = () => {
    const detected = detectUsernameFromPage();
    const configured = usernameInput.value.trim();
    if (configured) {
      detectedHint.textContent = `Using: ${configured}`;
    } else if (detected) {
      detectedHint.textContent = `Detected on page: ${detected}`;
    } else {
      detectedHint.textContent = "Enter your GitHub username if auto-detect fails";
    }
  };

  const syncToolbarFromSettings = (settings) => {
    outdatedCheckbox.checked = settings.autoCollapseOutdated;
    mineCheckbox.checked = settings.autoCollapseLastCommentMine;
    hiddenCheckbox.checked = settings.autoExpandHiddenConversations;
    usernameInput.value = settings.githubUsername;
    refreshDetectedHint();
  };

  readSettings().then(syncToolbarFromSettings);

  const persistAndMaybeRun = () => {
    writeSettings({
      [STORAGE_KEYS.autoCollapseOutdated]: outdatedCheckbox.checked,
      [STORAGE_KEYS.autoCollapseLastCommentMine]: mineCheckbox.checked,
      [STORAGE_KEYS.autoExpandHiddenConversations]: hiddenCheckbox.checked,
      [STORAGE_KEYS.githubUsername]: usernameInput.value.trim(),
    });
    refreshDetectedHint();
    if (
      outdatedCheckbox.checked ||
      mineCheckbox.checked ||
      hiddenCheckbox.checked
    ) {
      runPageMaintenancePasses();
    } else {
      showStatus("Auto actions off");
    }
  };

  outdatedCheckbox.addEventListener("change", persistAndMaybeRun);
  mineCheckbox.addEventListener("change", persistAndMaybeRun);
  hiddenCheckbox.addEventListener("change", persistAndMaybeRun);

  let usernameDebounce = null;
  usernameInput.addEventListener("input", () => {
    clearTimeout(usernameDebounce);
    usernameDebounce = setTimeout(() => {
      writeSettings({
        [STORAGE_KEYS.githubUsername]: usernameInput.value.trim(),
      });
      refreshDetectedHint();
      if (
        outdatedCheckbox.checked ||
        mineCheckbox.checked ||
        hiddenCheckbox.checked
      ) {
        schedulePageMaintenance();
      }
    }, 400);
  });

  firstUnactionedButton.addEventListener("click", () => {
    goToFirstUnactionedFeedback().then((result) => {
      if (result.error) {
        showStatus(result.error);
        return;
      }
      if (!result.found) {
        showStatus("No unactioned feedback found on this page");
        return;
      }
      showStatus("Jumped to first thread needing your attention");
    });
  });

  runNowButton.addEventListener("click", () => {
    readSettings().then((settings) => {
      const hiddenCount = settings.autoExpandHiddenConversations
        ? expandHiddenConversations()
        : 0;
      getThreadsMatchingAutoCollapse().then((matched) => {
        const count = collapseThreads(matched);
        showStatus(
          count === 0 && hiddenCount === 0
            ? `No matches (${getReviewThreads().length} threads, ${getReviewThreads().filter(isThreadExpanded).length} expanded)`
            : `Expanded ${hiddenCount} hidden block(s), collapsed ${count} thread(s)`
        );
      });
    });
  });

  collapseAllButton.addEventListener("click", () => {
    const count = collapseAllThreads();
    showStatus(
      count === 0 ? "All threads already collapsed" : `Collapsed ${count} thread(s)`
    );
  });

  collapseMineButton.addEventListener("click", () => {
    readSettings().then((settings) => {
      if (!resolveUsername(settings)) {
        showStatus("Set your GitHub username or open the PR while logged in");
        return;
      }
      collapseLastCommentMineThreads().then((count) => {
        showStatus(
          count === 0
            ? "No expanded threads with your last reply"
            : `Collapsed ${count} thread(s) you replied to last`
        );
      });
    });
  });

  insertPoint.parent.insertBefore(toolbar, insertPoint.before);
  return true;
}

function ensureToolbar() {
  if (injectToolbar()) {
    return;
  }
  const toolbarObserver = new MutationObserver(() => {
    if (injectToolbar()) {
      toolbarObserver.disconnect();
    }
  });
  toolbarObserver.observe(document.body, { childList: true, subtree: true });
}

function getObserveTarget() {
  return (
    document.querySelector(".pull-discussion-timeline") ||
    document.querySelector("#diff-comparison-viewer-container") ||
    document.querySelector('[data-target="react-app.reactRoot"]') ||
    document.body
  );
}

function attachPageListeners() {
  if (window.__gprcListenersAttached) {
    return;
  }
  window.__gprcListenersAttached = true;

  const onPageUpdate = () => {
    ensureToolbar();
    runPageMaintenancePasses();
  };

  document.addEventListener("turbo:load", onPageUpdate);
  document.addEventListener("turbo:render", onPageUpdate);
  window.addEventListener("popstate", onPageUpdate);
  window.addEventListener("hashchange", onPageUpdate);

  let lastHref = location.href;
  setInterval(() => {
    if (location.href !== lastHref) {
      lastHref = location.href;
      onPageUpdate();
    }
  }, 500);
}

function init() {
  attachPageListeners();
  ensureToolbar();
  runPageMaintenancePasses();

  const observer = new MutationObserver((mutations) => {
    if (shouldReactToMutation(mutations)) {
      schedulePageMaintenance();
    }
  });

  observer.observe(getObserveTarget(), {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["class", "aria-expanded", "hidden"],
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync" && area !== "local") {
      return;
    }
    syncToolbarControls(changes);
    const shouldRun =
      STORAGE_KEYS.autoCollapseOutdated in changes ||
      STORAGE_KEYS.autoCollapseLastCommentMine in changes ||
      STORAGE_KEYS.autoExpandHiddenConversations in changes ||
      STORAGE_KEYS.githubUsername in changes;
    if (shouldRun) {
      schedulePageMaintenance();
    }
  });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "ping") {
      sendResponse({ ok: true, threadCount: getReviewThreads().length });
      return true;
    }
    if (message?.type === "collapseOutdated") {
      sendResponse({ count: collapseOutdatedThreads() });
      return true;
    }
    if (message?.type === "collapseAll") {
      sendResponse({ count: collapseAllThreads() });
      return true;
    }
    if (message?.type === "collapseLastCommentMine") {
      collapseLastCommentMineThreads().then((count) => {
        sendResponse({ count });
      });
      return true;
    }
    if (message?.type === "collapseAuto") {
      readSettings().then((settings) => {
        const hiddenCount = settings.autoExpandHiddenConversations
          ? expandHiddenConversations()
          : 0;
        collapseAutoThreads().then((count) => {
          sendResponse({ count, hiddenCount });
        });
      });
      return true;
    }
    if (message?.type === "goToFirstUnactioned") {
      goToFirstUnactionedFeedback().then(sendResponse);
      return true;
    }
    if (message?.type === "getDetectedUsername") {
      readSettings().then((settings) => {
        sendResponse({
          username: resolveUsername(settings) || detectUsernameFromPage(),
        });
      });
      return true;
    }
    if (message?.type === "getDebugInfo") {
      readSettings().then(async (settings) => {
        const username = resolveUsername(settings);
        const threads = getReviewThreads();
        sendResponse({
          threadCount: threads.length,
          expandedCount: threads.filter(isThreadExpanded).length,
          username,
          matched: (await getThreadsMatchingAutoCollapse()).length,
        });
      });
      return true;
    }
    return false;
  });
}

function syncToolbarControls(changes) {
  if (STORAGE_KEYS.autoCollapseOutdated in changes) {
    const el = document.getElementById("gprc-auto-collapse-outdated");
    if (el) {
      el.checked = changes[STORAGE_KEYS.autoCollapseOutdated].newValue !== false;
    }
  }
  if (STORAGE_KEYS.autoCollapseLastCommentMine in changes) {
    const el = document.getElementById("gprc-auto-collapse-mine");
    if (el) {
      el.checked = changes[STORAGE_KEYS.autoCollapseLastCommentMine].newValue !== false;
    }
  }
  if (STORAGE_KEYS.autoExpandHiddenConversations in changes) {
    const el = document.getElementById("gprc-auto-expand-hidden");
    if (el) {
      el.checked =
        changes[STORAGE_KEYS.autoExpandHiddenConversations].newValue !== false;
    }
  }
  if (STORAGE_KEYS.githubUsername in changes) {
    const el = document.getElementById("gprc-username");
    if (el) {
      el.value = String(changes[STORAGE_KEYS.githubUsername].newValue || "");
    }
    const hint = document.getElementById("gprc-detected-username");
    if (hint) {
      const detected = detectUsernameFromPage();
      const configured = el.value.trim();
      hint.textContent = configured
        ? `Using: ${configured}`
        : detected
          ? `Detected on page: ${detected}`
          : "Enter your GitHub username if auto-detect fails";
    }
  }
}

function boot() {
  if (window.__gprcContentScriptLoaded) {
    return;
  }
  window.__gprcContentScriptLoaded = true;
  injectInlineStyles();

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
}

boot();

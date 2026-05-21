chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "gprc-inject") {
    return;
  }

  const tabId = message.tabId;
  if (!tabId) {
    sendResponse({ ok: false, error: "No tab id" });
    return;
  }

  injectIntoTab(tabId)
    .then(() => sendResponse({ ok: true }))
    .catch((error) => {
      sendResponse({
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      });
    });

  return true;
});

async function injectIntoTab(tabId) {
  if (!chrome.scripting?.executeScript) {
    throw new Error(
      "Scripting API unavailable. Remove and re-add the extension at chrome://extensions."
    );
  }

  await chrome.scripting.executeScript({
    target: { tabId },
    files: ["content.js"],
  });

  if (chrome.scripting.insertCSS) {
    try {
      await chrome.scripting.insertCSS({
        target: { tabId },
        files: ["content.css"],
      });
    } catch {
      /* Toolbar styles are also injected from content.js */
    }
  }
}

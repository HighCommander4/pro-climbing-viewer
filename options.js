"use strict";

// The file:// content script is NOT declared in the manifest; it is registered
// dynamically only when the user opts in here, so a default install touches
// only YouTube and requests no file access.
const FILE_SCRIPT_ID = "file-local";
const FILE_SCRIPT = {
  id: FILE_SCRIPT_ID,
  js: ["content.js"],
  matches: ["file:///*"],
  runAt: "document_idle",
  persistAcrossSessions: true,
};
const FILE_ORIGIN = { origins: ["file:///*"] };

const toggle = document.getElementById("fileToggle");
const statusEl = document.getElementById("status");
const noteEl = document.getElementById("fileNote");
const openAddonsBtn = document.getElementById("openAddons");

function setStatus(text) {
  statusEl.textContent = text;
}

async function isFileScriptRegistered() {
  try {
    const regs = await browser.scripting.getRegisteredContentScripts({
      ids: [FILE_SCRIPT_ID],
    });
    return regs.some((r) => r.id === FILE_SCRIPT_ID);
  } catch (e) {
    return false;
  }
}

// Firefox 153+ gates file:// access behind a separate, manually-enabled
// "Access local files on your computer" permission that the extension cannot
// turn on itself. Show the reminder while the feature is on but that access
// hasn't been granted. (On Firefox < 153 the API always reports false; the note
// is still accurate since it is addressed to 153+ users.)
async function refreshNote() {
  let allowed = false;
  try {
    allowed = await browser.extension.isAllowedFileSchemeAccess();
  } catch (e) {
    /* leave allowed = false */
  }
  noteEl.style.display = toggle.checked && !allowed ? "block" : "none";
}

async function enableFileFeature() {
  // permissions.request() must be invoked during the user gesture, so it is the
  // first thing we await after the checkbox change.
  let granted = false;
  try {
    granted = await browser.permissions.request(FILE_ORIGIN);
  } catch (e) {
    granted = false;
  }
  if (!granted) {
    toggle.checked = false;
    setStatus("Permission not granted.");
    await refreshNote();
    return;
  }

  if (!(await isFileScriptRegistered())) {
    await browser.scripting.registerContentScripts([FILE_SCRIPT]);
  }
  setStatus("Enabled — open or reload a local video.");
  await refreshNote();
}

async function disableFileFeature() {
  try {
    await browser.scripting.unregisterContentScripts({ ids: [FILE_SCRIPT_ID] });
  } catch (e) {
    /* was not registered */
  }
  try {
    await browser.permissions.remove(FILE_ORIGIN);
  } catch (e) {
    /* ignore */
  }
  setStatus("Disabled.");
  await refreshNote();
}

toggle.addEventListener("change", () => {
  setStatus("…");
  if (toggle.checked) {
    enableFileFeature();
  } else {
    disableFileFeature();
  }
});

openAddonsBtn.addEventListener("click", async () => {
  try {
    await browser.tabs.create({ url: "about:addons" });
  } catch (e) {
    setStatus("Please open about:addons manually.");
  }
});

// Reflect the actual current state: the feature is "on" only if both the host
// permission is held and the content script is registered.
(async function initOptions() {
  const hasPerm = await browser.permissions
    .contains(FILE_ORIGIN)
    .catch(() => false);
  const registered = await isFileScriptRegistered();
  toggle.checked = hasPerm && registered;
  await refreshNote();
})();

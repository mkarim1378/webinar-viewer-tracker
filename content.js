/** فاصله بین هر خواندن دوره‌ای (میلی‌ثانیه) */
const POLL_INTERVAL_MS = 5000;

const STORAGE_KEYS = {
  records: "viewerRecords",
  isTracking: "isTracking",
  lastCount: "lastCount",
  sessionMeta: "sessionMeta",
};

let pollTimerId = null;
let isTracking = false;
let observer = null;
let lastSeenCount = null;
let tornDown = false;

function isContextValid() {
  try {
    return Boolean(chrome.runtime?.id);
  } catch {
    return false;
  }
}

function teardown() {
  if (tornDown) return;
  tornDown = true;
  isTracking = false;
  stopPolling();
  if (observer) {
    observer.disconnect();
    observer = null;
  }
}

function readViewerCount() {
  const span = document.querySelector(".iranhls-live-user-count span");
  if (span) {
    const n = parseInt(span.textContent.trim(), 10);
    return Number.isFinite(n) ? n : null;
  }

  const el = document.querySelector(".iranhls-live-user-count");
  if (el) {
    const n = parseInt(el.innerText.trim(), 10);
    return Number.isFinite(n) ? n : null;
  }

  return null;
}

function saveRecord(count) {
  if (!isContextValid()) {
    teardown();
    return;
  }

  const entry = { t: new Date().toISOString(), count };

  try {
    chrome.storage.local.get([STORAGE_KEYS.records], (result) => {
      if (!isContextValid()) {
        teardown();
        return;
      }
      if (chrome.runtime.lastError) return;

      const records = Array.isArray(result[STORAGE_KEYS.records])
        ? result[STORAGE_KEYS.records]
        : [];
      records.push(entry);

      try {
        const title = (document.title || "").trim();
        chrome.storage.local.set({
          [STORAGE_KEYS.records]: records,
          [STORAGE_KEYS.lastCount]: count,
          [STORAGE_KEYS.sessionMeta]: {
            title,
            url: location.href,
          },
        });
      } catch {
        teardown();
      }
    });
  } catch {
    teardown();
  }
}

/**
 * @param {{ force?: boolean }} [options]
 * force=true → همیشه ثبت کن (تیک دوره‌ای)
 * force=false → فقط اگر عدد نسبت به آخرین مقدار دیده‌شده عوض شده باشد
 */
function tick({ force = false } = {}) {
  if (tornDown || !isTracking) return;
  if (!isContextValid()) {
    teardown();
    return;
  }

  const count = readViewerCount();
  if (count === null) return;

  if (!force && count === lastSeenCount) return;

  lastSeenCount = count;
  saveRecord(count);
}

function startPolling() {
  if (pollTimerId !== null || tornDown) return;
  tick({ force: true });
  pollTimerId = setInterval(() => tick({ force: true }), POLL_INTERVAL_MS);
}

function stopPolling() {
  if (pollTimerId === null) return;
  clearInterval(pollTimerId);
  pollTimerId = null;
}

function applyTrackingState(enabled) {
  if (tornDown) return;
  isTracking = Boolean(enabled);
  if (isTracking) {
    lastSeenCount = null;
    startPolling();
  } else {
    stopPolling();
  }
}

function ensureObserver() {
  if (observer || tornDown) return;

  observer = new MutationObserver(() => {
    tick({ force: false });
  });

  const startObserving = () => {
    if (!document.body || tornDown || !observer) return;
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  };

  if (document.body) {
    startObserving();
  } else {
    document.addEventListener("DOMContentLoaded", startObserving, { once: true });
  }
}

try {
  chrome.storage.local.get([STORAGE_KEYS.isTracking], (result) => {
    if (!isContextValid()) {
      teardown();
      return;
    }
    if (chrome.runtime.lastError) return;
    applyTrackingState(result[STORAGE_KEYS.isTracking] === true);
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (tornDown || !isContextValid()) {
      teardown();
      return;
    }
    if (area !== "local") return;
    if (Object.prototype.hasOwnProperty.call(changes, STORAGE_KEYS.isTracking)) {
      applyTrackingState(changes[STORAGE_KEYS.isTracking].newValue === true);
    }
  });
} catch {
  teardown();
}

ensureObserver();

/** فاصله بین هر خواندن (میلی‌ثانیه) — قابل تنظیم بین ۱۵ تا ۳۰ ثانیه */
const POLL_INTERVAL_MS = 20000;

const STORAGE_KEYS = {
  records: "viewerRecords",
  isTracking: "isTracking",
  lastCount: "lastCount",
};

let pollTimerId = null;
let isTracking = false;
let observer = null;
let elementWasPresent = false;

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

function hasViewerElement() {
  return Boolean(document.querySelector(".iranhls-live-user-count"));
}

function tick() {
  if (!isTracking) return;

  const count = readViewerCount();
  if (count === null) return;

  const entry = { t: new Date().toISOString(), count };

  chrome.storage.local.get([STORAGE_KEYS.records], (result) => {
    const records = Array.isArray(result[STORAGE_KEYS.records])
      ? result[STORAGE_KEYS.records]
      : [];
    records.push(entry);
    chrome.storage.local.set({
      [STORAGE_KEYS.records]: records,
      [STORAGE_KEYS.lastCount]: count,
    });
  });
}

function startPolling() {
  if (pollTimerId !== null) return;
  tick();
  pollTimerId = setInterval(tick, POLL_INTERVAL_MS);
}

function stopPolling() {
  if (pollTimerId === null) return;
  clearInterval(pollTimerId);
  pollTimerId = null;
}

function applyTrackingState(enabled) {
  isTracking = Boolean(enabled);
  if (isTracking) {
    elementWasPresent = hasViewerElement();
    startPolling();
  } else {
    stopPolling();
  }
}

function ensureObserver() {
  if (observer) return;

  observer = new MutationObserver(() => {
    const present = hasViewerElement();
    if (present && !elementWasPresent && isTracking) {
      tick();
    }
    elementWasPresent = present;
  });

  const startObserving = () => {
    if (!document.body) return;
    elementWasPresent = hasViewerElement();
    observer.observe(document.body, { childList: true, subtree: true });
  };

  if (document.body) {
    startObserving();
  } else {
    document.addEventListener("DOMContentLoaded", startObserving, { once: true });
  }
}

chrome.storage.local.get([STORAGE_KEYS.isTracking], (result) => {
  applyTrackingState(result[STORAGE_KEYS.isTracking] === true);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (Object.prototype.hasOwnProperty.call(changes, STORAGE_KEYS.isTracking)) {
    applyTrackingState(changes[STORAGE_KEYS.isTracking].newValue === true);
  }
});

ensureObserver();

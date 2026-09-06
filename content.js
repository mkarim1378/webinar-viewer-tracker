/** فاصله بین هر خواندن دوره‌ای (میلی‌ثانیه) */
const POLL_INTERVAL_MS = 5000;

const STORAGE_KEYS = {
  records: "viewerRecords",
  isTracking: "isTracking",
  lastCount: "lastCount",
};

let pollTimerId = null;
let isTracking = false;
let observer = null;
let lastSeenCount = null;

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

/**
 * @param {{ force?: boolean }} [options]
 * force=true → همیشه ثبت کن (تیک دوره‌ای)
 * force=false → فقط اگر عدد نسبت به آخرین مقدار دیده‌شده عوض شده باشد
 */
function tick({ force = false } = {}) {
  if (!isTracking) return;

  const count = readViewerCount();
  if (count === null) return;

  if (!force && count === lastSeenCount) return;

  lastSeenCount = count;
  saveRecord(count);
}

function startPolling() {
  if (pollTimerId !== null) return;
  tick({ force: true });
  pollTimerId = setInterval(() => tick({ force: true }), POLL_INTERVAL_MS);
}

function stopPolling() {
  if (pollTimerId === null) return;
  clearInterval(pollTimerId);
  pollTimerId = null;
}

function applyTrackingState(enabled) {
  isTracking = Boolean(enabled);
  if (isTracking) {
    lastSeenCount = null;
    startPolling();
  } else {
    stopPolling();
  }
}

function ensureObserver() {
  if (observer) return;

  // فقط وقتی عدد عوض شود ثبت می‌کند؛ روی هر mutation صفحه storage نمی‌نویسد
  observer = new MutationObserver(() => {
    tick({ force: false });
  });

  const startObserving = () => {
    if (!document.body) return;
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

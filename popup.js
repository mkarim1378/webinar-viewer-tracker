const STORAGE_KEYS = {
  records: "viewerRecords",
  isTracking: "isTracking",
  lastCount: "lastCount",
  sessionMeta: "sessionMeta",
  exportHistory: "exportHistory",
};

const DEFAULT_TITLE_PLACEHOLDER = "مثلاً: وبینار آموزش فروش";

const statusBadge = document.getElementById("statusBadge");
const recordCountEl = document.getElementById("recordCount");
const lastCountEl = document.getElementById("lastCount");
const webinarTitleInput = document.getElementById("webinarTitleInput");
const toggleBtn = document.getElementById("toggleBtn");
const exportBtn = document.getElementById("exportBtn");
const clearBtn = document.getElementById("clearBtn");
const statusNote = document.getElementById("statusNote");
const historyCountEl = document.getElementById("historyCount");
const historyListEl = document.getElementById("historyList");

let lastHistorySignature = null;

function showNote(message) {
  if (!message) {
    statusNote.textContent = "";
    statusNote.classList.remove("visible");
    return;
  }
  statusNote.textContent = message;
  statusNote.classList.add("visible");
}

function formatDateTime(iso) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  try {
    return new Intl.DateTimeFormat("fa-IR", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

function getHistorySignature(history) {
  return history
    .map((item) => `${item.id}:${item.exportedAt}:${item.recordCount}:${item.title}`)
    .join("|");
}

function renderHistory(history) {
  const signature = getHistorySignature(history);
  if (signature === lastHistorySignature) return;
  lastHistorySignature = signature;

  historyCountEl.textContent = String(history.length);
  historyListEl.textContent = "";

  if (history.length === 0) {
    const empty = document.createElement("p");
    empty.className = "history-empty";
    empty.textContent = "هنوز خروجی‌ای ثبت نشده است.";
    historyListEl.appendChild(empty);
    return;
  }

  for (const item of history) {
    const card = document.createElement("div");
    card.className = "history-item";

    const titleEl = document.createElement("div");
    titleEl.className = "history-title";
    titleEl.textContent = item.title || "وبینار بدون عنوان";

    const metaEl = document.createElement("div");
    metaEl.className = "history-meta";

    const dateSpan = document.createElement("span");
    dateSpan.textContent = formatDateTime(item.exportedAt);

    const countSpan = document.createElement("span");
    const countValue = Number.isFinite(item.recordCount)
      ? item.recordCount
      : Array.isArray(item.records)
        ? item.records.length
        : 0;
    countSpan.textContent = `${countValue} رکورد`;

    metaEl.appendChild(dateSpan);
    metaEl.appendChild(countSpan);

    if (Number.isFinite(item.maxCount)) {
      const maxSpan = document.createElement("span");
      maxSpan.textContent = `اوج: ${item.maxCount}`;
      metaEl.appendChild(maxSpan);
    }

    const actionsEl = document.createElement("div");
    actionsEl.className = "history-actions";

    const downloadBtn = document.createElement("button");
    downloadBtn.type = "button";
    downloadBtn.className = "btn-secondary btn-sm";
    downloadBtn.textContent = "دانلود CSV";
    downloadBtn.addEventListener("click", () => {
      const rows = Array.isArray(item.records) ? item.records : [];
      if (rows.length === 0) return;
      downloadCsv(rows, item.fileName);
    });

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "btn-danger btn-sm";
    deleteBtn.textContent = "حذف";
    deleteBtn.addEventListener("click", () => {
      deleteHistoryItem(item.id);
    });

    actionsEl.appendChild(downloadBtn);
    actionsEl.appendChild(deleteBtn);

    card.appendChild(titleEl);
    card.appendChild(metaEl);
    card.appendChild(actionsEl);
    historyListEl.appendChild(card);
  }
}

function render(state) {
  const tracking = state.isTracking === true;
  const records = Array.isArray(state.viewerRecords) ? state.viewerRecords : [];
  const lastCount = state.lastCount;
  const sessionMeta = state.sessionMeta || null;
  const history = Array.isArray(state.exportHistory) ? state.exportHistory : [];

  statusBadge.textContent = tracking ? "فعال" : "غیرفعال";
  statusBadge.classList.toggle("on", tracking);
  statusBadge.classList.toggle("off", !tracking);

  toggleBtn.textContent = tracking ? "توقف ثبت" : "شروع ثبت";

  recordCountEl.textContent = String(records.length);
  lastCountEl.textContent =
    lastCount === undefined || lastCount === null ? "—" : String(lastCount);

  const detectedTitle =
    sessionMeta && typeof sessionMeta.title === "string" ? sessionMeta.title.trim() : "";
  webinarTitleInput.placeholder = detectedTitle || DEFAULT_TITLE_PLACEHOLDER;

  exportBtn.disabled = records.length === 0;
  clearBtn.disabled = records.length === 0;

  renderHistory(history);
}

function loadState() {
  chrome.storage.local.get(
    [
      STORAGE_KEYS.records,
      STORAGE_KEYS.isTracking,
      STORAGE_KEYS.lastCount,
      STORAGE_KEYS.sessionMeta,
      STORAGE_KEYS.exportHistory,
    ],
    (result) => {
      render({
        viewerRecords: result[STORAGE_KEYS.records],
        isTracking: result[STORAGE_KEYS.isTracking],
        lastCount: result[STORAGE_KEYS.lastCount],
        sessionMeta: result[STORAGE_KEYS.sessionMeta],
        exportHistory: result[STORAGE_KEYS.exportHistory],
      });
    }
  );
}

function toCsv(records) {
  const lines = ["time,count"];
  for (const row of records) {
    const time = String(row.t ?? "").replace(/"/g, '""');
    const count = Number.isFinite(row.count) ? String(row.count) : "";
    lines.push(`"${time}",${count}`);
  }
  return lines.join("\r\n");
}

function makeFileName(isoStamp) {
  const stamp = isoStamp.replace(/[:.]/g, "-");
  return `iranhls-viewers-${stamp}.csv`;
}

function downloadCsv(records, fileName) {
  const bom = "\uFEFF";
  const csv = bom + toCsv(records);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName || makeFileName(new Date().toISOString());
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildExportEntry(records, customTitle, sessionMeta) {
  const now = new Date().toISOString();
  const cleanCustomTitle = (customTitle || "").trim();
  const detectedTitle =
    sessionMeta && typeof sessionMeta.title === "string" ? sessionMeta.title.trim() : "";
  const title = cleanCustomTitle || detectedTitle || `وبینار ${formatDateTime(now)}`;

  const cleanRecords = records.map((row) => ({
    t: String(row.t ?? ""),
    count: Number.isFinite(row.count) ? row.count : null,
  }));

  const counts = cleanRecords.map((row) => row.count).filter(Number.isFinite);
  const maxCount = counts.length > 0 ? Math.max(...counts) : null;

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title,
    url: sessionMeta && typeof sessionMeta.url === "string" ? sessionMeta.url : "",
    fileName: makeFileName(now),
    exportedAt: now,
    startedAt: cleanRecords[0]?.t || now,
    endedAt: cleanRecords[cleanRecords.length - 1]?.t || now,
    recordCount: cleanRecords.length,
    maxCount,
    records: cleanRecords,
  };
}

function isDuplicateLatestExport(latestItem, entry, hasCustomTitle) {
  if (!latestItem) return false;
  const sameSnapshot =
    latestItem.recordCount === entry.recordCount &&
    latestItem.startedAt === entry.startedAt &&
    latestItem.endedAt === entry.endedAt;
  if (!sameSnapshot) return false;
  if (hasCustomTitle && latestItem.title !== entry.title) return false;
  return true;
}

function deleteHistoryItem(id) {
  const ok = confirm("این وبینار از لیست خروجی‌های قبلی حذف شود؟");
  if (!ok) return;

  chrome.storage.local.get([STORAGE_KEYS.exportHistory], (result) => {
    const history = Array.isArray(result[STORAGE_KEYS.exportHistory])
      ? result[STORAGE_KEYS.exportHistory]
      : [];
    const nextHistory = history.filter((item) => item.id !== id);
    chrome.storage.local.set({ [STORAGE_KEYS.exportHistory]: nextHistory }, () => {
      if (chrome.runtime.lastError) {
        showNote("خطا در حذف مورد انتخاب‌شده.");
        return;
      }
      showNote("");
      loadState();
    });
  });
}

toggleBtn.addEventListener("click", () => {
  chrome.storage.local.get([STORAGE_KEYS.isTracking], (result) => {
    const next = result[STORAGE_KEYS.isTracking] !== true;
    chrome.storage.local.set({ [STORAGE_KEYS.isTracking]: next }, loadState);
  });
});

exportBtn.addEventListener("click", () => {
  chrome.storage.local.get(
    [STORAGE_KEYS.records, STORAGE_KEYS.sessionMeta, STORAGE_KEYS.exportHistory],
    (result) => {
      const records = Array.isArray(result[STORAGE_KEYS.records])
        ? result[STORAGE_KEYS.records]
        : [];
      if (records.length === 0) return;

      const customTitle = webinarTitleInput.value;
      const sessionMeta = result[STORAGE_KEYS.sessionMeta] || null;
      const history = Array.isArray(result[STORAGE_KEYS.exportHistory])
        ? result[STORAGE_KEYS.exportHistory]
        : [];

      const entry = buildExportEntry(records, customTitle, sessionMeta);
      const latest = history[0] || null;

      if (isDuplicateLatestExport(latest, entry, Boolean(customTitle.trim()))) {
        downloadCsv(latest.records || records, latest.fileName || entry.fileName);
        showNote("");
        return;
      }

      downloadCsv(entry.records, entry.fileName);

      const nextHistory = [entry, ...history];
      chrome.storage.local.set({ [STORAGE_KEYS.exportHistory]: nextHistory }, () => {
        if (chrome.runtime.lastError) {
          showNote("فایل دانلود شد، اما ذخیره در تاریخچه با خطا مواجه شد.");
          return;
        }
        showNote("");
        loadState();
      });
    }
  );
});

clearBtn.addEventListener("click", () => {
  const ok = confirm(
    "داده‌های ثبت‌شده فعلی پاک شوند؟ (وبینارهای خروجی‌گرفته‌شده در تاریخچه حفظ می‌شوند)"
  );
  if (!ok) return;
  webinarTitleInput.value = "";
  chrome.storage.local.set(
    {
      [STORAGE_KEYS.records]: [],
      [STORAGE_KEYS.lastCount]: null,
      [STORAGE_KEYS.sessionMeta]: null,
    },
    () => {
      showNote("");
      loadState();
    }
  );
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  loadState();
});

loadState();

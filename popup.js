const STORAGE_KEYS = {
  records: "viewerRecords",
  isTracking: "isTracking",
  lastCount: "lastCount",
};

const statusBadge = document.getElementById("statusBadge");
const recordCountEl = document.getElementById("recordCount");
const lastCountEl = document.getElementById("lastCount");
const toggleBtn = document.getElementById("toggleBtn");
const exportBtn = document.getElementById("exportBtn");
const clearBtn = document.getElementById("clearBtn");

function render(state) {
  const tracking = state.isTracking === true;
  const records = Array.isArray(state.viewerRecords) ? state.viewerRecords : [];
  const lastCount = state.lastCount;

  statusBadge.textContent = tracking ? "فعال" : "غیرفعال";
  statusBadge.classList.toggle("on", tracking);
  statusBadge.classList.toggle("off", !tracking);

  toggleBtn.textContent = tracking ? "توقف ثبت" : "شروع ثبت";

  recordCountEl.textContent = String(records.length);
  lastCountEl.textContent =
    lastCount === undefined || lastCount === null ? "—" : String(lastCount);

  exportBtn.disabled = records.length === 0;
  clearBtn.disabled = records.length === 0;
}

function loadState() {
  chrome.storage.local.get(
    [STORAGE_KEYS.records, STORAGE_KEYS.isTracking, STORAGE_KEYS.lastCount],
    (result) => {
      render({
        viewerRecords: result[STORAGE_KEYS.records],
        isTracking: result[STORAGE_KEYS.isTracking],
        lastCount: result[STORAGE_KEYS.lastCount],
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

function downloadCsv(records) {
  const bom = "\uFEFF";
  const csv = bom + toCsv(records);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  a.href = url;
  a.download = `iranhls-viewers-${stamp}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

toggleBtn.addEventListener("click", () => {
  chrome.storage.local.get([STORAGE_KEYS.isTracking], (result) => {
    const next = result[STORAGE_KEYS.isTracking] !== true;
    chrome.storage.local.set({ [STORAGE_KEYS.isTracking]: next }, loadState);
  });
});

exportBtn.addEventListener("click", () => {
  chrome.storage.local.get([STORAGE_KEYS.records], (result) => {
    const records = Array.isArray(result[STORAGE_KEYS.records])
      ? result[STORAGE_KEYS.records]
      : [];
    if (records.length === 0) return;
    downloadCsv(records);
  });
});

clearBtn.addEventListener("click", () => {
  const ok = confirm("همه رکوردهای ثبت‌شده پاک شوند؟");
  if (!ok) return;
  chrome.storage.local.set(
    {
      [STORAGE_KEYS.records]: [],
      [STORAGE_KEYS.lastCount]: null,
    },
    loadState
  );
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  loadState();
});

loadState();

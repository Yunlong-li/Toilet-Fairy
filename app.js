const STORAGE_KEY = "toilet-fairy-records";
const SESSION_KEY = "toilet-fairy-active-session";
const SOUND_KEY = "toilet-fairy-sound";
const TEN_MINUTES = 10 * 60 * 1000;
const TWO_MINUTES = 2 * 60 * 1000;

const state = {
  records: loadRecords(),
  session: loadSession(),
  elapsed: 0,
  tickId: null,
  reminderId: null,
  audioEnabled: localStorage.getItem(SOUND_KEY) !== "off",
  audioContext: null,
  pendingDurationMs: 0,
};

const els = {
  timerDisplay: document.querySelector("#timerDisplay"),
  timerRing: document.querySelector("#timerRing"),
  sessionState: document.querySelector("#sessionState"),
  startBtn: document.querySelector("#startBtn"),
  stopBtn: document.querySelector("#stopBtn"),
  soundToggle: document.querySelector("#soundToggle"),
  overdueBanner: document.querySelector("#overdueBanner"),
  todayCount: document.querySelector("#todayCount"),
  avgDuration: document.querySelector("#avgDuration"),
  streakDays: document.querySelector("#streakDays"),
  rangeSelect: document.querySelector("#rangeSelect"),
  totalCount: document.querySelector("#totalCount"),
  totalDuration: document.querySelector("#totalDuration"),
  longestDuration: document.querySelector("#longestDuration"),
  topShape: document.querySelector("#topShape"),
  dailyChart: document.querySelector("#dailyChart"),
  shapeChart: document.querySelector("#shapeChart"),
  colorChart: document.querySelector("#colorChart"),
  dailyChartCaption: document.querySelector("#dailyChartCaption"),
  shapeChartCaption: document.querySelector("#shapeChartCaption"),
  colorChartCaption: document.querySelector("#colorChartCaption"),
  historyList: document.querySelector("#historyList"),
  recordDialog: document.querySelector("#recordDialog"),
  recordForm: document.querySelector("#recordForm"),
  clearDataBtn: document.querySelector("#clearDataBtn"),
  exportCsvBtn: document.querySelector("#exportCsvBtn"),
  exportReportBtn: document.querySelector("#exportReportBtn"),
};

const colorMap = {
  "棕色": "#8b5a2b",
  "浅棕": "#b7791f",
  "深棕": "#4d3a24",
  "偏绿": "#46663a",
  "偏黄": "#d9b86f",
  "偏黑": "#333333",
  "偏红": "#b94040",
};

document.addEventListener("DOMContentLoaded", () => {
  bindEvents();
  restoreSession();
  renderAll();
});

function bindEvents() {
  els.startBtn.addEventListener("click", startSession);
  els.stopBtn.addEventListener("click", stopSession);
  els.soundToggle.addEventListener("click", toggleSound);
  els.rangeSelect.addEventListener("change", renderStats);
  els.recordForm.addEventListener("submit", saveRecord);
  els.clearDataBtn.addEventListener("click", clearAllData);
  els.exportCsvBtn.addEventListener("click", exportCsv);
  els.exportReportBtn.addEventListener("click", exportReport);

  document.querySelectorAll(".nav-btn").forEach((button) => {
    button.addEventListener("click", () => switchView(button.dataset.view));
  });
}

function startSession() {
  unlockAudio();
  state.session = {
    id: createId(),
    startedAt: new Date().toISOString(),
    remindedAt: [],
  };
  saveSession();
  restoreSession();
}

function stopSession() {
  if (!state.session) return;
  state.pendingDurationMs = Date.now() - new Date(state.session.startedAt).getTime();
  clearTimers();
  els.recordDialog.showModal();
}

function saveRecord(event) {
  event.preventDefault();
  const submitter = event.submitter?.value;
  if (submitter === "cancel") {
    els.recordDialog.close();
    restoreSession();
    return;
  }

  const formData = new FormData(els.recordForm);
  const startedAt = state.session?.startedAt ?? new Date().toISOString();
  const endedAt = new Date().toISOString();
  const record = {
    id: state.session?.id ?? createId(),
    startedAt,
    endedAt,
    durationMs: state.pendingDurationMs,
    amount: formData.get("amount"),
    shape: formData.get("shape"),
    color: formData.get("color"),
    comfort: Number(formData.get("comfort")),
    urgency: Number(formData.get("urgency")),
    notes: String(formData.get("notes") || "").trim(),
  };

  state.records.unshift(record);
  state.session = null;
  state.pendingDurationMs = 0;
  els.recordForm.reset();
  localStorage.removeItem(SESSION_KEY);
  saveRecords();
  els.recordDialog.close();
  renderAll();
  updateTimerIdle();
}

function restoreSession() {
  clearTimers();
  if (!state.session) {
    updateTimerIdle();
    return;
  }
  els.startBtn.disabled = true;
  els.stopBtn.disabled = false;
  tick();
  state.tickId = window.setInterval(tick, 1000);
}

function tick() {
  if (!state.session) return;
  state.elapsed = Date.now() - new Date(state.session.startedAt).getTime();
  els.timerDisplay.textContent = formatClock(state.elapsed);
  els.sessionState.textContent = state.elapsed >= TEN_MINUTES ? "拉太久啦" : "计时中";
  els.overdueBanner.hidden = state.elapsed < TEN_MINUTES;

  const progress = Math.min(360, (state.elapsed / TEN_MINUTES) * 360);
  els.timerRing.style.setProperty("--progress", `${progress}deg`);

  if (state.elapsed >= TEN_MINUTES && shouldRemind()) {
    remind();
  }
}

function shouldRemind() {
  const reminders = state.session.remindedAt;
  if (!reminders.length) return true;
  const last = reminders[reminders.length - 1];
  return Date.now() - last >= TWO_MINUTES;
}

function remind() {
  if (!state.session) return;
  state.session.remindedAt.push(Date.now());
  saveSession();
  if (!state.audioEnabled) return;
  playTone();
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance("拉屎时间太长了，起来活动一下吧");
    utterance.lang = "zh-CN";
    utterance.rate = 1;
    window.speechSynthesis.speak(utterance);
  }
}

function playTone() {
  try {
    unlockAudio();
    const ctx = state.audioContext;
    const now = ctx.currentTime;
    [0, 0.18, 0.36].forEach((offset, index) => {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = index === 1 ? 760 : 560;
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.18, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.13);
      oscillator.connect(gain).connect(ctx.destination);
      oscillator.start(now + offset);
      oscillator.stop(now + offset + 0.14);
    });
  } catch {
    // Browser audio permissions can be strict; the visual reminder still works.
  }
}

function unlockAudio() {
  if (!state.audioContext) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    state.audioContext = new AudioCtor();
  }
  if (state.audioContext.state === "suspended") {
    state.audioContext.resume();
  }
}

function toggleSound() {
  state.audioEnabled = !state.audioEnabled;
  localStorage.setItem(SOUND_KEY, state.audioEnabled ? "on" : "off");
  updateSoundButton();
  if (state.audioEnabled) {
    unlockAudio();
    playTone();
  }
}

function switchView(viewName) {
  document.querySelectorAll(".view").forEach((view) => view.classList.remove("is-active"));
  document.querySelector(`#view${viewName}`).classList.add("is-active");
  document.querySelectorAll(".nav-btn").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.view === viewName);
  });
  if (viewName === "Stats") renderStats();
}

function renderAll() {
  updateSoundButton();
  renderQuickStats();
  renderStats();
  renderHistory();
}

function renderQuickStats() {
  const today = toDateKey(new Date());
  const todays = state.records.filter((record) => toDateKey(record.startedAt) === today);
  const average = state.records.length ? avg(state.records.map((record) => record.durationMs)) : 0;
  els.todayCount.textContent = todays.length;
  els.avgDuration.textContent = formatMinutes(average);
  els.streakDays.textContent = `${calculateStreak()}天`;
}

function renderStats() {
  const days = Number(els.rangeSelect.value);
  const cutoff = startOfDay(addDays(new Date(), -(days - 1)));
  const records = state.records.filter((record) => new Date(record.startedAt) >= cutoff);
  const totalDuration = sum(records.map((record) => record.durationMs));
  const longest = records.length ? Math.max(...records.map((record) => record.durationMs)) : 0;
  const shapeCounts = countBy(records, (record) => record.shape);

  els.totalCount.textContent = records.length;
  els.totalDuration.textContent = formatMinutes(totalDuration);
  els.longestDuration.textContent = formatMinutes(longest);
  els.topShape.textContent = topEntry(shapeCounts)?.[0]?.replace(/^\d\s/, "") ?? "-";

  drawDailyChart(records, days);
  drawBarChart(els.shapeChart, shapeCounts, ["#b7f4de", "#d7fff0", "#f3c75f", "#ffd2c8", "#c8c0f1", "#d9eba3", "#ffc49f"]);
  drawBarChart(els.colorChart, countBy(records, (record) => record.color), Object.values(colorMap));
  els.dailyChartCaption.textContent = records.length ? `${days}天内 ${records.length} 次` : "暂无数据";
  els.shapeChartCaption.textContent = topEntry(shapeCounts)?.[0] ?? "暂无数据";
  els.colorChartCaption.textContent = topEntry(countBy(records, (record) => record.color))?.[0] ?? "暂无数据";
}

function renderHistory() {
  if (!state.records.length) {
    els.historyList.innerHTML = '<div class="empty-state">还没有记录</div>';
    return;
  }

  els.historyList.innerHTML = state.records
    .map((record) => {
      const date = new Date(record.startedAt);
      return `
        <article class="record-item">
          <h3><span class="record-dot" style="--dot:${colorMap[record.color] ?? "#8b5a2b"}"></span>${formatDateTime(date)}</h3>
          <p class="history-meta">${formatMinutes(record.durationMs)} · ${escapeHtml(record.amount)} · ${escapeHtml(record.shape)} · ${escapeHtml(record.color)}</p>
          <p class="record-detail">顺畅 ${record.comfort}/5 · 急迫 ${record.urgency}/5${record.notes ? ` · ${escapeHtml(record.notes)}` : ""}</p>
          <button class="delete-record" type="button" aria-label="删除记录" data-delete="${record.id}">×</button>
        </article>`;
    })
    .join("");

  els.historyList.querySelectorAll("[data-delete]").forEach((button) => {
    button.addEventListener("click", () => deleteRecord(button.dataset.delete));
  });
}

function drawDailyChart(records, days) {
  const ctx = els.dailyChart.getContext("2d");
  const labels = Array.from({ length: days }, (_, index) => toDateKey(addDays(new Date(), index - days + 1)));
  const counts = labels.map((label) => records.filter((record) => toDateKey(record.startedAt) === label).length);
  drawLineChart(ctx, els.dailyChart, labels.map((label) => label.slice(5)), counts);
}

function drawLineChart(ctx, canvas, labels, values) {
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);
  drawCanvasBase(ctx, width, height);

  const pad = 38;
  const chartWidth = width - pad * 2;
  const chartHeight = height - pad * 2;
  const max = Math.max(1, ...values);

  ctx.strokeStyle = "rgba(248,255,249,.16)";
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i += 1) {
    const y = pad + (chartHeight / 4) * i;
    ctx.beginPath();
    ctx.moveTo(pad, y);
    ctx.lineTo(width - pad, y);
    ctx.stroke();
  }

  ctx.strokeStyle = "#b7f4de";
  ctx.lineWidth = 4;
  ctx.lineJoin = "round";
  ctx.beginPath();
  values.forEach((value, index) => {
    const x = pad + (chartWidth / Math.max(1, values.length - 1)) * index;
    const y = height - pad - (value / max) * chartHeight;
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  values.forEach((value, index) => {
    const x = pad + (chartWidth / Math.max(1, values.length - 1)) * index;
    const y = height - pad - (value / max) * chartHeight;
    ctx.fillStyle = "rgba(11,27,24,.92)";
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#b7f4de";
    ctx.lineWidth = 3;
    ctx.stroke();
  });

  ctx.fillStyle = "rgba(248,255,249,.64)";
  ctx.font = "700 18px system-ui";
  ctx.textAlign = "center";
  labels.forEach((label, index) => {
    if (index % Math.ceil(labels.length / 6) !== 0 && index !== labels.length - 1) return;
    const x = pad + (chartWidth / Math.max(1, values.length - 1)) * index;
    ctx.fillText(label, x, height - 10);
  });
}

function drawBarChart(canvas, counts, palette) {
  const ctx = canvas.getContext("2d");
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 7);
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);
  drawCanvasBase(ctx, width, height);

  if (!entries.length) {
    ctx.fillStyle = "rgba(248,255,249,.64)";
    ctx.font = "800 22px system-ui";
    ctx.textAlign = "center";
    ctx.fillText("暂无数据", width / 2, height / 2);
    return;
  }

  const pad = 36;
  const barGap = 14;
  const barWidth = (width - pad * 2 - barGap * (entries.length - 1)) / entries.length;
  const max = Math.max(...entries.map((entry) => entry[1]));

  entries.forEach(([label, value], index) => {
    const barHeight = ((height - pad * 2 - 34) * value) / max;
    const x = pad + index * (barWidth + barGap);
    const y = height - pad - 34 - barHeight;
    ctx.fillStyle = palette[index % palette.length];
    roundRect(ctx, x, y, barWidth, barHeight, 8);
    ctx.fill();

    ctx.fillStyle = "#f8fff9";
    ctx.font = "900 20px system-ui";
    ctx.textAlign = "center";
    ctx.fillText(String(value), x + barWidth / 2, y - 8);

    ctx.fillStyle = "rgba(248,255,249,.64)";
    ctx.font = "700 16px system-ui";
    ctx.fillText(shortLabel(label), x + barWidth / 2, height - 18);
  });
}

function drawCanvasBase(ctx, width, height) {
  ctx.fillStyle = "rgba(255,255,255,.06)";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "rgba(255,255,255,.12)";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);
}

function roundRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function clearAllData() {
  if (!state.records.length) return;
  const confirmed = window.confirm("清空全部记录？");
  if (!confirmed) return;
  state.records = [];
  saveRecords();
  renderAll();
}

function deleteRecord(id) {
  state.records = state.records.filter((record) => record.id !== id);
  saveRecords();
  renderAll();
}

function exportCsv() {
  const header = ["开始时间", "结束时间", "用时分钟", "屎量", "形态", "颜色", "顺畅度", "急迫感", "备注"];
  const rows = state.records.map((record) => [
    formatDateTime(record.startedAt),
    formatDateTime(record.endedAt),
    (record.durationMs / 60000).toFixed(2),
    record.amount,
    record.shape,
    record.color,
    record.comfort,
    record.urgency,
    record.notes,
  ]);
  const csv = [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
  downloadBlob(`toilet-fairy-${toDateKey(new Date())}.csv`, `\ufeff${csv}`, "text/csv;charset=utf-8");
}

function exportReport() {
  const stats = buildReportStats(state.records);
  const tableRows = state.records
    .map((record) => `
      <tr>
        <td>${escapeHtml(formatDateTime(record.startedAt))}</td>
        <td>${escapeHtml(formatMinutes(record.durationMs))}</td>
        <td>${escapeHtml(record.amount)}</td>
        <td>${escapeHtml(record.shape)}</td>
        <td>${escapeHtml(record.color)}</td>
        <td>${record.comfort}/5</td>
        <td>${record.urgency}/5</td>
        <td>${escapeHtml(record.notes || "")}</td>
      </tr>`)
    .join("");

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <title>Toilet Fairy Report</title>
  <style>
    body{font-family:Arial,"Microsoft YaHei",sans-serif;margin:32px;color:#182321;background:#f8f3ea}
    h1{margin:0 0 8px;font-size:34px} h2{margin-top:28px}
    .muted{color:#71807a}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:20px 0}
    .card{background:white;border:1px solid rgba(24,35,33,.12);border-radius:8px;padding:16px}
    .card strong{display:block;margin-top:8px;font-size:24px}
    svg{width:100%;max-width:780px;height:auto;background:white;border:1px solid rgba(24,35,33,.12);border-radius:8px}
    table{width:100%;border-collapse:collapse;background:white;margin-top:12px}
    th,td{border:1px solid rgba(24,35,33,.12);padding:10px;text-align:left;font-size:13px;vertical-align:top}
    th{background:#e4f5f0}
  </style>
</head>
<body>
  <h1>Toilet Fairy 报告</h1>
  <p class="muted">导出时间：${escapeHtml(formatDateTime(new Date()))}</p>
  <section class="grid">
    <div class="card">总次数<strong>${stats.totalCount}</strong></div>
    <div class="card">平均用时<strong>${escapeHtml(formatMinutes(stats.avgDuration))}</strong></div>
    <div class="card">最长用时<strong>${escapeHtml(formatMinutes(stats.longestDuration))}</strong></div>
    <div class="card">连续记录<strong>${calculateStreak()}天</strong></div>
  </section>
  <h2>每日次数</h2>
  ${buildSvgBarChart(stats.dailyCounts, "#147b73")}
  <h2>形态分布</h2>
  ${buildSvgBarChart(stats.shapeCounts, "#71c9b7")}
  <h2>颜色分布</h2>
  ${buildSvgBarChart(stats.colorCounts, "#ef6f61")}
  <h2>明细表格</h2>
  <table>
    <thead><tr><th>开始时间</th><th>用时</th><th>屎量</th><th>形态</th><th>颜色</th><th>顺畅度</th><th>急迫感</th><th>备注</th></tr></thead>
    <tbody>${tableRows || '<tr><td colspan="8">暂无数据</td></tr>'}</tbody>
  </table>
</body>
</html>`;

  downloadBlob(`toilet-fairy-report-${toDateKey(new Date())}.html`, html, "text/html;charset=utf-8");
}

function buildReportStats(records) {
  const last30Keys = Array.from({ length: 30 }, (_, index) => toDateKey(addDays(new Date(), index - 29)));
  const dailyCounts = Object.fromEntries(last30Keys.map((key) => [key.slice(5), records.filter((record) => toDateKey(record.startedAt) === key).length]));
  return {
    totalCount: records.length,
    avgDuration: records.length ? avg(records.map((record) => record.durationMs)) : 0,
    longestDuration: records.length ? Math.max(...records.map((record) => record.durationMs)) : 0,
    dailyCounts,
    shapeCounts: countBy(records, (record) => record.shape),
    colorCounts: countBy(records, (record) => record.color),
  };
}

function buildSvgBarChart(counts, color) {
  const entries = Object.entries(counts).slice(-30);
  const width = 780;
  const height = 260;
  const pad = 34;
  const gap = 6;
  const barWidth = Math.max(8, (width - pad * 2 - gap * Math.max(0, entries.length - 1)) / Math.max(1, entries.length));
  const max = Math.max(1, ...entries.map((entry) => entry[1]));
  const bars = entries
    .map(([label, value], index) => {
      const barHeight = ((height - pad * 2 - 22) * value) / max;
      const x = pad + index * (barWidth + gap);
      const y = height - pad - 22 - barHeight;
      const text = entries.length > 12 && index % 4 !== 0 ? "" : `<text x="${x + barWidth / 2}" y="${height - 10}" text-anchor="middle" fill="#71807a" font-size="11">${escapeHtml(shortLabel(label))}</text>`;
      return `<rect x="${x}" y="${y}" width="${barWidth}" height="${barHeight}" rx="5" fill="${color}"/><text x="${x + barWidth / 2}" y="${Math.max(18, y - 7)}" text-anchor="middle" fill="#182321" font-size="12" font-weight="700">${value}</text>${text}`;
    })
    .join("");
  return `<svg viewBox="0 0 ${width} ${height}" role="img">${bars || '<text x="390" y="130" text-anchor="middle" fill="#71807a">暂无数据</text>'}</svg>`;
}

function updateTimerIdle() {
  clearTimers();
  state.elapsed = 0;
  els.timerDisplay.textContent = "00:00";
  els.timerRing.style.setProperty("--progress", "0deg");
  els.sessionState.textContent = "准备就绪";
  els.overdueBanner.hidden = true;
  els.startBtn.disabled = false;
  els.stopBtn.disabled = true;
}

function updateSoundButton() {
  els.soundToggle.setAttribute("aria-label", state.audioEnabled ? "声音提醒开启" : "声音提醒关闭");
  els.soundToggle.querySelector("span").textContent = state.audioEnabled ? "♪" : "×";
}

function clearTimers() {
  if (state.tickId) window.clearInterval(state.tickId);
  if (state.reminderId) window.clearInterval(state.reminderId);
  state.tickId = null;
  state.reminderId = null;
}

function loadRecords() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveRecords() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.records));
}

function loadSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
  } catch {
    return null;
  }
}

function saveSession() {
  localStorage.setItem(SESSION_KEY, JSON.stringify(state.session));
}

function calculateStreak() {
  const days = new Set(state.records.map((record) => toDateKey(record.startedAt)));
  let streak = 0;
  let cursor = startOfDay(new Date());
  while (days.has(toDateKey(cursor))) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

function countBy(records, picker) {
  return records.reduce((acc, record) => {
    const key = picker(record) || "未填";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

function topEntry(counts) {
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
}

function sum(values) {
  return values.reduce((acc, value) => acc + value, 0);
}

function avg(values) {
  return sum(values) / Math.max(1, values.length);
}

function formatClock(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function formatMinutes(ms) {
  const minutes = ms / 60000;
  if (minutes < 1 && minutes > 0) return "<1m";
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  return `${hours}h ${rest}m`;
}

function formatDateTime(value) {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function toDateKey(value) {
  const date = new Date(value);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function startOfDay(date) {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function shortLabel(label) {
  return String(label).replace(/^\d\s/, "").slice(0, 4);
}

function csvCell(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function downloadBlob(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function createId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `tf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

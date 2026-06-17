import {
  BarChart3,
  Bell,
  Download,
  History,
  LogOut,
  Save,
  Timer,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:3001/api";
const AUTH_KEY = "toilet-fairy-auth";
const SESSION_KEY = "toilet-fairy-active-session";
const SOUND_KEY = "toilet-fairy-sound";
const TEN_MINUTES = 10 * 60 * 1000;
const TWO_MINUTES = 2 * 60 * 1000;

const colorMap = {
  棕色: "#8b5a2b",
  浅棕: "#b7791f",
  深棕: "#4d3a24",
  偏绿: "#46663a",
  偏黄: "#d9b86f",
  偏黑: "#333333",
  偏红: "#b94040",
};

const defaultRecord = {
  amount: "适中",
  shape: "4 光滑柔软",
  color: "棕色",
  comfort: 4,
  urgency: 2,
  notes: "",
};

function App() {
  const [auth, setAuth] = useState(() => loadAuth());
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState({ email: "", password: "", displayName: "" });
  const [authError, setAuthError] = useState("");
  const [records, setRecords] = useState([]);
  const [session, setSession] = useState(() => loadSession());
  const [elapsed, setElapsed] = useState(0);
  const [pendingDurationMs, setPendingDurationMs] = useState(0);
  const [recordForm, setRecordForm] = useState(defaultRecord);
  const [showDialog, setShowDialog] = useState(false);
  const [activeView, setActiveView] = useState("timer");
  const [rangeDays, setRangeDays] = useState(30);
  const [soundEnabled, setSoundEnabled] = useState(() => localStorage.getItem(SOUND_KEY) !== "off");
  const [message, setMessage] = useState("");
  const audioContext = useRef(null);

  const visibleRecords = useMemo(() => {
    const cutoff = startOfDay(addDays(new Date(), -(rangeDays - 1)));
    return records.filter((record) => new Date(record.startedAt) >= cutoff);
  }, [records, rangeDays]);

  const stats = useMemo(() => buildStats(records, visibleRecords, rangeDays), [records, visibleRecords, rangeDays]);

  const logout = useCallback(() => {
    setAuth(null);
    setRecords([]);
    setSession(null);
    localStorage.removeItem(AUTH_KEY);
    localStorage.removeItem(SESSION_KEY);
  }, []);

  const refreshRecords = useCallback(async (token = auth?.token) => {
    if (!token) return;
    const data = await apiFetch("/records", { token });
    setRecords(data.records);
  }, [auth?.token]);

  const unlockAudio = useCallback(() => {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    if (!audioContext.current) audioContext.current = new AudioCtor();
    if (audioContext.current.state === "suspended") audioContext.current.resume();
  }, []);

  const remind = useCallback(() => {
    if (!soundEnabled) return;
    playTone(audioContext.current);
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance("时间有点久了，起来活动一下吧");
      utterance.lang = "zh-CN";
      window.speechSynthesis.speak(utterance);
    }
  }, [soundEnabled]);

  useEffect(() => {
    if (!auth?.token) return;
    apiFetch("/auth/me", { token: auth.token })
      .then(({ user }) => {
        setAuth((current) => {
          const nextAuth = { ...current, user };
          saveAuth(nextAuth);
          return nextAuth;
        });
      })
      .catch(() => logout());
  }, [auth?.token, logout]);

  useEffect(() => {
    if (!auth?.token) return;
    refreshRecords(auth.token);
  }, [auth?.token, refreshRecords]);

  useEffect(() => {
    if (!session) {
      setElapsed(0);
      return undefined;
    }

    const tick = () => {
      const ms = Date.now() - new Date(session.startedAt).getTime();
      setElapsed(ms);
      if (ms >= TEN_MINUTES && shouldRemind(session)) {
        const nextSession = {
          ...session,
          remindedAt: [...session.remindedAt, Date.now()],
        };
        setSession(nextSession);
        saveSession(nextSession);
        remind();
      }
    };

    tick();
    const tickId = window.setInterval(tick, 1000);
    return () => window.clearInterval(tickId);
  }, [session, remind]);

  async function submitAuth(event) {
    event.preventDefault();
    setAuthError("");
    setMessage("");

    try {
      const path = authMode === "login" ? "/auth/login" : "/auth/register";
      const body =
        authMode === "login"
          ? { email: authForm.email, password: authForm.password }
          : authForm;
      const data = await apiFetch(path, { method: "POST", body });
      setAuth(data);
      saveAuth(data);
      setAuthForm({ email: "", password: "", displayName: "" });
    } catch (error) {
      setAuthError(error.message);
    }
  }

  function startSession() {
    unlockAudio();
    const nextSession = {
      startedAt: new Date().toISOString(),
      remindedAt: [],
    };
    setSession(nextSession);
    saveSession(nextSession);
  }

  function stopSession() {
    if (!session) return;
    setPendingDurationMs(Date.now() - new Date(session.startedAt).getTime());
    setShowDialog(true);
  }

  async function saveRecord(event) {
    event.preventDefault();
    if (!session || !auth?.token) return;

    const record = {
      ...recordForm,
      comfort: Number(recordForm.comfort),
      urgency: Number(recordForm.urgency),
      startedAt: session.startedAt,
      endedAt: new Date().toISOString(),
      durationMs: pendingDurationMs,
    };

    try {
      const { record: saved } = await apiFetch("/records", {
        token: auth.token,
        method: "POST",
        body: record,
      });
      setRecords((current) => [saved, ...current]);
      setRecordForm(defaultRecord);
      setSession(null);
      setShowDialog(false);
      setPendingDurationMs(0);
      localStorage.removeItem(SESSION_KEY);
      setMessage("记录已保存");
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function deleteRecord(id) {
    if (!auth?.token) return;
    await apiFetch(`/records/${id}`, { token: auth.token, method: "DELETE" });
    setRecords((current) => current.filter((record) => record.id !== id));
  }

  function toggleSound() {
    const next = !soundEnabled;
    setSoundEnabled(next);
    localStorage.setItem(SOUND_KEY, next ? "on" : "off");
    if (next) {
      unlockAudio();
      playTone(audioContext.current);
    }
  }

  function exportCsv() {
    const header = ["开始时间", "结束时间", "用时分钟", "量", "形态", "颜色", "顺畅度", "急迫感", "备注"];
    const rows = records.map((record) => [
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

  if (!auth?.token) {
    return (
      <main className="auth-screen">
        <section className="auth-copy">
          <img src="/assets/toilet-fairy-hero.png" alt="Toilet Fairy" />
          <p className="eyebrow">Toilet Fairy</p>
          <h1>如厕健康记录</h1>
          <p>登录后可跨设备保存计时、排便记录、统计图表和导出数据。</p>
        </section>

        <form className="auth-panel" onSubmit={submitAuth}>
          <div>
            <p className="eyebrow">{authMode === "login" ? "Login" : "Register"}</p>
            <h2>{authMode === "login" ? "欢迎回来" : "创建账户"}</h2>
          </div>

          {authMode === "register" && (
            <label>
              昵称
              <input
                value={authForm.displayName}
                onChange={(event) => setAuthForm({ ...authForm, displayName: event.target.value })}
                placeholder="例如 小仙子"
                required
              />
            </label>
          )}

          <label>
            邮箱
            <input
              type="email"
              value={authForm.email}
              onChange={(event) => setAuthForm({ ...authForm, email: event.target.value })}
              placeholder="you@example.com"
              required
            />
          </label>

          <label>
            密码
            <input
              type="password"
              value={authForm.password}
              onChange={(event) => setAuthForm({ ...authForm, password: event.target.value })}
              placeholder="至少 8 位"
              minLength={8}
              required
            />
          </label>

          {authError && <p className="form-error">{authError}</p>}

          <button className="primary-btn" type="submit">
            {authMode === "login" ? "登录" : "注册"}
          </button>
          <button
            className="text-btn"
            type="button"
            onClick={() => {
              setAuthMode(authMode === "login" ? "register" : "login");
              setAuthError("");
            }}
          >
            {authMode === "login" ? "没有账户？去注册" : "已有账户？去登录"}
          </button>
        </form>
      </main>
    );
  }

  return (
    <div className="app-shell">
      <header className="app-topbar">
        <div>
          <p className="eyebrow">Toilet Fairy</p>
          <h1>如厕日记</h1>
          <span>{auth.user?.displayName ?? auth.user?.email}</span>
        </div>
        <div className="topbar-actions">
          <IconButton label={soundEnabled ? "关闭声音提醒" : "打开声音提醒"} onClick={toggleSound}>
            {soundEnabled ? <Volume2 /> : <VolumeX />}
          </IconButton>
          <IconButton label="退出登录" onClick={logout}>
            <LogOut />
          </IconButton>
        </div>
      </header>

      {message && <div className="toast">{message}</div>}

      <main>
        {activeView === "timer" && (
          <section className="timer-view">
            <div className="hero">
              <img src="/assets/toilet-fairy-hero.png" alt="Toilet Fairy illustration" />
            </div>

            <section className="timer-panel">
              <div className="timer-ring" style={{ "--progress": `${Math.min(360, (elapsed / TEN_MINUTES) * 360)}deg` }}>
                <div>
                  <p>{session ? (elapsed >= TEN_MINUTES ? "时间偏久" : "计时中") : "准备就绪"}</p>
                  <strong>{formatClock(elapsed)}</strong>
                </div>
              </div>
              <div className="timer-actions">
                <button className="primary-btn" onClick={startSession} disabled={Boolean(session)} type="button">
                  开始
                </button>
                <button className="danger-btn" onClick={stopSession} disabled={!session} type="button">
                  结束
                </button>
              </div>
              {elapsed >= TEN_MINUTES && (
                <div className="overdue">
                  <span>时间偏久</span>
                  <strong>起来活动一下</strong>
                </div>
              )}
            </section>

            <section className="quick-stats">
              <Metric label="今日次数" value={stats.todayCount} />
              <Metric label="平均用时" value={formatMinutes(stats.avgDurationAll)} />
              <Metric label="连续记录" value={`${stats.streakDays}天`} />
            </section>
          </section>
        )}

        {activeView === "stats" && (
          <section className="view-stack">
            <div className="section-heading">
              <div>
                <p className="eyebrow">Insights</p>
                <h2>统计</h2>
              </div>
              <select value={rangeDays} onChange={(event) => setRangeDays(Number(event.target.value))}>
                <option value={7}>近 7 天</option>
                <option value={30}>近 30 天</option>
                <option value={90}>近 90 天</option>
                <option value={365}>近 1 年</option>
              </select>
            </div>

            <section className="metric-grid">
              <Metric label="总次数" value={visibleRecords.length} />
              <Metric label="总时长" value={formatMinutes(stats.totalDuration)} />
              <Metric label="最长" value={formatMinutes(stats.longestDuration)} />
              <Metric label="常见形态" value={stats.topShape.replace(/^\d\s/, "") || "-"} />
            </section>

            <section className="chart-stack">
              <ChartCard title="每日次数" entries={stats.dailyCounts} />
              <ChartCard title="形态分布" entries={stats.shapeCounts} />
              <ChartCard title="颜色分布" entries={stats.colorCounts} palette={Object.values(colorMap)} />
            </section>
          </section>
        )}

        {activeView === "history" && (
          <section className="view-stack">
            <div className="section-heading">
              <div>
                <p className="eyebrow">Logs</p>
                <h2>记录</h2>
              </div>
            </div>
            <div className="history-list">
              {records.length ? (
                records.map((record) => (
                  <article className="record-item" key={record.id}>
                    <h3>
                      <span className="record-dot" style={{ "--dot": colorMap[record.color] ?? "#8b5a2b" }} />
                      {formatDateTime(record.startedAt)}
                    </h3>
                    <p className="history-meta">
                      {formatMinutes(record.durationMs)} · {record.amount} · {record.shape} · {record.color}
                    </p>
                    <p className="record-detail">
                      顺畅 {record.comfort}/5 · 急迫 {record.urgency}/5{record.notes ? ` · ${record.notes}` : ""}
                    </p>
                    <button className="delete-record" type="button" onClick={() => deleteRecord(record.id)} aria-label="删除记录">
                      <Trash2 size={18} />
                    </button>
                  </article>
                ))
              ) : (
                <div className="empty-state">还没有记录</div>
              )}
            </div>
          </section>
        )}

        {activeView === "export" && (
          <section className="view-stack">
            <div className="section-heading">
              <div>
                <p className="eyebrow">Export</p>
                <h2>导出</h2>
              </div>
            </div>
            <section className="export-panel">
              <Download />
              <h3>导出 CSV 表格</h3>
              <p>当前账号下的所有记录会从数据库读取后导出。</p>
              <button className="primary-btn" type="button" onClick={exportCsv}>
                导出 CSV
              </button>
            </section>
          </section>
        )}
      </main>

      <nav className="bottom-nav" aria-label="主导航">
        <NavButton active={activeView === "timer"} icon={<Timer />} label="计时" onClick={() => setActiveView("timer")} />
        <NavButton active={activeView === "stats"} icon={<BarChart3 />} label="统计" onClick={() => setActiveView("stats")} />
        <NavButton active={activeView === "history"} icon={<History />} label="记录" onClick={() => setActiveView("history")} />
        <NavButton active={activeView === "export"} icon={<Download />} label="导出" onClick={() => setActiveView("export")} />
      </nav>

      {showDialog && (
        <div className="modal-backdrop">
          <form className="record-form" onSubmit={saveRecord}>
            <div className="dialog-head">
              <div>
                <p className="eyebrow">Finish</p>
                <h2>这次怎么样？</h2>
              </div>
              <IconButton label="关闭" onClick={() => setShowDialog(false)} type="button">
                ×
              </IconButton>
            </div>

            <fieldset>
              <legend>量</legend>
              <div className="segmented">
                {["少量", "适中", "很多"].map((value) => (
                  <RadioPill key={value} name="amount" value={value} form={recordForm} setForm={setRecordForm} />
                ))}
              </div>
            </fieldset>

            <label>
              形态
              <select value={recordForm.shape} onChange={(event) => setRecordForm({ ...recordForm, shape: event.target.value })}>
                <option value="1 硬球状">1 硬球状</option>
                <option value="2 香肠块状">2 香肠块状</option>
                <option value="3 裂纹香肠">3 裂纹香肠</option>
                <option value="4 光滑柔软">4 光滑柔软</option>
                <option value="5 软块状">5 软块状</option>
                <option value="6 糊状">6 糊状</option>
                <option value="7 水样">7 水样</option>
              </select>
            </label>

            <fieldset>
              <legend>颜色</legend>
              <div className="color-grid">
                {Object.keys(colorMap).map((value) => (
                  <RadioPill key={value} name="color" value={value} form={recordForm} setForm={setRecordForm} swatch={colorMap[value]} />
                ))}
              </div>
            </fieldset>

            <div className="form-row">
              <label>
                顺畅度
                <input
                  type="range"
                  min="1"
                  max="5"
                  value={recordForm.comfort}
                  onChange={(event) => setRecordForm({ ...recordForm, comfort: event.target.value })}
                />
              </label>
              <label>
                急迫感
                <input
                  type="range"
                  min="1"
                  max="5"
                  value={recordForm.urgency}
                  onChange={(event) => setRecordForm({ ...recordForm, urgency: event.target.value })}
                />
              </label>
            </div>

            <label>
              备注
              <textarea
                value={recordForm.notes}
                onChange={(event) => setRecordForm({ ...recordForm, notes: event.target.value })}
                placeholder="饮食、肚子感受、特殊情况"
                rows={3}
              />
            </label>

            <menu className="dialog-actions">
              <button className="ghost-btn" type="button" onClick={() => setShowDialog(false)}>
                取消
              </button>
              <button className="primary-btn" type="submit">
                <Save size={18} />
                保存
              </button>
            </menu>
          </form>
        </div>
      )}
    </div>
  );
}

function IconButton({ children, label, ...props }) {
  return (
    <button className="icon-btn" aria-label={label} title={label} {...props}>
      {children}
    </button>
  );
}

function Metric({ label, value }) {
  return (
    <article>
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

function NavButton({ active, icon, label, onClick }) {
  return (
    <button className={`nav-btn ${active ? "is-active" : ""}`} type="button" onClick={onClick}>
      {icon}
      <b>{label}</b>
    </button>
  );
}

function RadioPill({ name, value, form, setForm, swatch }) {
  return (
    <label className={form[name] === value ? "is-selected" : ""} style={swatch ? { "--swatch": swatch } : undefined}>
      <input
        type="radio"
        name={name}
        value={value}
        checked={form[name] === value}
        onChange={() => setForm({ ...form, [name]: value })}
      />
      {value}
    </label>
  );
}

function ChartCard({ title, entries, palette = ["#44bba4", "#f3c75f", "#ef6f61", "#88a0d8", "#91c46c", "#d991ba"] }) {
  const pairs = Object.entries(entries).filter(([, value]) => value > 0);
  const max = Math.max(1, ...pairs.map(([, value]) => value));

  return (
    <article className="chart-card">
      <div className="card-title">
        <h3>{title}</h3>
        <span>{pairs.length ? `${pairs.reduce((sum, [, value]) => sum + value, 0)} 次` : "暂无数据"}</span>
      </div>
      <div className="bar-chart">
        {pairs.length ? (
          pairs.slice(-14).map(([label, value], index) => (
            <div className="bar-col" key={label}>
              <span>{value}</span>
              <i
                style={{
                  height: `${Math.max(12, (value / max) * 132)}px`,
                  background: palette[index % palette.length],
                }}
              />
              <b>{shortLabel(label)}</b>
            </div>
          ))
        ) : (
          <div className="empty-chart">暂无数据</div>
        )}
      </div>
    </article>
  );
}

async function apiFetch(path, { method = "GET", token, body } = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (response.status === 204) return {};

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message ?? "请求失败");
  }
  return data;
}

function loadAuth() {
  try {
    return JSON.parse(localStorage.getItem(AUTH_KEY) || "null");
  } catch {
    return null;
  }
}

function saveAuth(auth) {
  localStorage.setItem(AUTH_KEY, JSON.stringify(auth));
}

function loadSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
  } catch {
    return null;
  }
}

function saveSession(session) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

function shouldRemind(session) {
  const reminders = session.remindedAt ?? [];
  if (!reminders.length) return true;
  return Date.now() - reminders[reminders.length - 1] >= TWO_MINUTES;
}

function playTone(ctx) {
  if (!ctx) return;
  try {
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
    // Visual reminders still work if the browser blocks audio.
  }
}

function buildStats(records, visibleRecords, rangeDays) {
  const today = toDateKey(new Date());
  const totalDuration = sum(visibleRecords.map((record) => record.durationMs));
  const shapeCounts = countBy(visibleRecords, (record) => record.shape);
  const colorCounts = countBy(visibleRecords, (record) => record.color);
  const labels = Array.from({ length: rangeDays }, (_, index) => toDateKey(addDays(new Date(), index - rangeDays + 1)));
  const dailyCounts = Object.fromEntries(
    labels.map((label) => [label.slice(5), visibleRecords.filter((record) => toDateKey(record.startedAt) === label).length]),
  );

  return {
    todayCount: records.filter((record) => toDateKey(record.startedAt) === today).length,
    avgDurationAll: records.length ? avg(records.map((record) => record.durationMs)) : 0,
    streakDays: calculateStreak(records),
    totalDuration,
    longestDuration: visibleRecords.length ? Math.max(...visibleRecords.map((record) => record.durationMs)) : 0,
    topShape: topEntry(shapeCounts)?.[0] ?? "",
    shapeCounts,
    colorCounts,
    dailyCounts,
  };
}

function calculateStreak(records) {
  const days = new Set(records.map((record) => toDateKey(record.startedAt)));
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

export default App;

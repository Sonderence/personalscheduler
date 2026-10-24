import { useEffect, useState } from "react";

const COLORS = {
  Green: "#78bf98",
  Blue: "#79a9e8",
  Purple: "#b29add",
  Orange: "#e4a16c",
  Pink: "#df94b6",
  Red: "#df8282",
};

function key(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function fromKey(value) {
  return new Date(value + "T00:00:00");
}

function move(date, amount) {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}

function formatTime(value) {
  const [hour, minute] = value.split(":").map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}

const TIME_OPTIONS = Array.from({ length: 96 }, (_, index) => {
  const hour = Math.floor(index / 4);
  const minute = (index % 4) * 15;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
});

function occurs(task, date) {
  if (date < task.date) return false;
  if (task.repeat === "daily") return true;
  if (task.repeat === "weekly") {
    return fromKey(date).getDay() === fromKey(task.date).getDay();
  }
  return date === task.date;
}

const styles = `
* { box-sizing: border-box; }
html, body, #root {
  margin: 0; padding: 0; width: 100%; min-height: 100vh;
  max-width: none; text-align: left;
}
body {
  display: block; background: var(--bg); color: var(--text);
  font: 14px "Segoe UI", sans-serif;
}
button, input, select, textarea { font: inherit; }
button {
  cursor: pointer; border: 1px solid var(--border);
  border-radius: 8px; padding: 9px 13px;
  background: var(--raised); color: var(--text);
}
button:hover { border-color: var(--accent); }
button:focus-visible, input:focus, select:focus, textarea:focus {
  outline: 2px solid var(--accent); outline-offset: 2px;
}
.primary, button.active {
  background: var(--accent); color: var(--on-accent); border-color: var(--accent);
}
.app { max-width: 1700px; margin: auto; padding: 28px; }
header, .toolbar, .row, .heading {
  display: flex; align-items: center; gap: 12px;
}
header, .toolbar, .heading { justify-content: space-between; }
header { margin-bottom: 30px; flex-wrap: wrap; }
.brand { color: var(--accent); font-size: 30px; font-weight: 650; }
.subtitle, .muted { color: var(--muted); font-size: 12px; }
h1 { font-size: 26px; font-weight: 500; margin: 6px 0; }
h2 { font-size: 18px; font-weight: 500; margin: 0; }
.toolbar { flex-wrap: wrap; margin-bottom: 20px; }
.row { flex-wrap: wrap; }
.layout { display: flex; align-items: flex-start; gap: 20px; }
.calendar { flex: 1; min-width: 0; }
.panel {
  background: var(--panel); border: 1px solid var(--border);
  border-radius: 12px; padding: 20px; margin-bottom: 18px;
}
aside { width: 280px; flex-shrink: 0; }
.week { display: grid; grid-template-columns: repeat(7, minmax(0,1fr)); }
.day-card {
  border: 1px solid var(--border); background: var(--card);
  min-height: 300px; padding: 10px; min-width: 0;
}
.day-name { color: var(--muted); font-size: 11px; }
.date-button { margin: 8px 0 14px; }
.month { display: grid; grid-template-columns: repeat(7, minmax(0,1fr)); }
.month .day-card { min-height: 130px; }
.outside { opacity: 1; }
.event {
  display: block; width: 100%; text-align: left;
  border: 0; border-left: 4px solid var(--event);
  background: var(--event-bg); color: var(--text);
  border-radius: 5px; padding: 8px; margin: 6px 0;
  overflow-wrap: anywhere;
}
.event small { display: block; margin-top: 5px; font-size: 10px; }
.task {
  display: flex; align-items: flex-start; gap: 8px;
  padding: 12px 0; border-bottom: 1px solid var(--border);
}
.task input { width: 17px; height: 17px; flex: none; accent-color: var(--accent); }
.task span { flex: 1; overflow-wrap: anywhere; }
.task small { display: block; font-size: 10px; color: var(--muted); }
.task .done { text-decoration: line-through; color: var(--muted); }
.task button { padding: 0 5px; background: none; border: 0; }
.add { margin-top: 12px; color: var(--accent); }
.timeline { height: 650px; overflow-y: auto; border-radius: 10px; }
.timeline-inner { position: relative; height: 1440px; margin-left: 58px; }
.hour {
  position: absolute; width: 100%; height: 60px;
  border-top: 1px solid var(--border);
}
.hour span { position: absolute; left: -56px; top: 3px; font-size: 10px; color: var(--muted); }
.hour button { width: 100%; height: 100%; border: 0; background: transparent; }
.timed { position: absolute; margin: 0; overflow: hidden; }
.backdrop {
  position: fixed; inset: 0; z-index: 10; background: #000b;
  display: flex; align-items: center; justify-content: center; padding: 20px;
}
.dialog {
  width: 440px; max-height: 90vh; overflow-y: auto;
  background: var(--panel); border: 1px solid var(--border);
  border-radius: 14px; padding: 25px;
}
label { display: block; margin: 15px 0; color: var(--text); font-size: 12px; }
label input, label select, label textarea {
  display: block; width: 100%; padding: 10px; margin-top: 7px;
  background: var(--bg); color: var(--text); border: 1px solid var(--border);
  border-radius: 6px; color-scheme: dark;
}
textarea { min-height: 90px; }
.actions { justify-content: flex-end; margin-top: 22px; }
a { color: var(--accent); overflow-wrap: anywhere; }
.error { color: #f1a8a8; }
footer { padding-top: 25px; color: var(--muted); font-size: 11px; }
@media(max-width: 900px) {
  .layout { flex-direction: column; }
  aside { width: 100%; }
  .week { overflow-x: auto; grid-template-columns: repeat(7, 150px); }
}
@media(max-width: 550px) {
  .app { padding: 15px; }
  .month .day-card { padding: 3px; min-height: 100px; }
  .month .event { padding: 4px; font-size: 10px; }
  .month .event small { display: none; }
}
/* Spiketail layout refinements */
html, body, #root {
  max-width: none !important;
  width: 100%;
}
#root { padding: 0 !important; }
.app {
  width: 100%;
  max-width: 1900px;
  margin: 0 auto;
  padding: 28px;
}
.layout { gap: 14px; }
.calendar { flex: 1 1 0; min-width: 0; }
.daily-sidebar { width: 230px; }
.global-sidebar { width: 224px; }
.panel { padding: 16px; }
.brand { display: flex; align-items: center; gap: 10px; }
.dragonfly-logo { width: 38px; height: 38px; flex: none; }

.day-top {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin: 8px 0 14px;
}
.day-top .date-button { margin: 0; }
.new-event {
  font-size: 11px;
  padding: 6px;
  color: var(--accent);
  background: transparent;
  border-color: transparent;
}
.more-tasks {
  margin-top: 10px;
  padding: 6px 0;
  font-size: 11px;
  border: 0;
  background: none;
  color: var(--accent);
  text-align: left;
}
.day-card.weekend { background: var(--raised); }
.day-card.weekend.outside { background: var(--panel); }

.month .event {
  padding: 3px 6px;
  margin: 4px 0;
  min-height: 0;
  line-height: 1.35;
  font-size: 11px;
}
.month .event strong { font-weight: 500; }
.month .event small { display: none; }

.color-control {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 7px;
}
.color-control select {
  flex: 1;
  min-width: 0;
  margin: 0;
}
.color-swatch {
  display: inline-block;
  width: 23px;
  height: 23px;
  flex: none;
  border-radius: 4px;
  border: 1px solid #ffffff30;
}

@media (min-width: 901px) and (max-width: 1150px) {
  .daily-sidebar { width: 200px; }
  .global-sidebar { width: 185px; }
}
@media (max-width: 900px) {
  .daily-sidebar, .global-sidebar { width: 100%; }
}
@media (max-width: 550px) {
  .app { padding: 12px; }
  .month .day-top { gap: 5px; }
  .month .new-event { padding: 3px; font-size: 9px; }
}
`;

export default function App({ data, setData, profile }) {

  const [date, setDate] = useState(() => {
    const current = new Date();
    return key(move(current, -current.getDay()));
  });
  const [view, setView] = useState("week");
  const [globalOpen, setGlobalOpen] = useState(true);
  const [today, setToday] = useState(key(new Date()));
  const [dialog, setDialog] = useState(null);
  const [error, setError] = useState("");



  useEffect(() => {
    function cleanup() {
      const now = Date.now();
      const current = key(new Date());
      setToday(current);
      setData((old) => ({
        ...old,
        tasks: old.tasks.filter((task) =>
          task.global
            ? !task.completedAt || now - task.completedAt < 86400000
            : task.repeat !== "none" ||
              task.date >= current ||
              task.done?.[task.date]
        ),
      }));
    }
    cleanup();
    const timer = setInterval(cleanup, 1000);
    window.addEventListener("focus", cleanup);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", cleanup);
    };
  }, [setData]);

  const selected = fromKey(date);
  const weekStart = selected;
  const monthStart = new Date(selected.getFullYear(), selected.getMonth(), 1);
  const dates =
    view === "month"
      ? Array.from({ length: 42 }, (_, i) =>
          move(monthStart, i - monthStart.getDay())
        )
      : view === "week"
        ? Array.from({ length: 7 }, (_, i) => move(weekStart, i))
        : [selected];

  function open(type, extra = {}) {
    setError("");
    setDialog({
      type,
      title: "",
      date,
      start: "09:00",
      end: "10:00",
      description: "",
      color: "Green",
      repeat: "none",
      global: false,
      ...extra,
    });
  }

  function save(event) {
    event.preventDefault();
    if (!dialog.title.trim()) return;
    if (dialog.type === "event" && dialog.end <= dialog.start) {
      setError("End time must be after start time.");
      return;
    }
    if (dialog.type === "task" && !dialog.global && dialog.date < today) {
      setError("Choose today or a future date for a daily task.");
      return;
    }
    const field = dialog.type === "event" ? "events" : "tasks";
    const item = {
      ...dialog,
      title: dialog.title.trim(),
      id: dialog.id || crypto.randomUUID(),
    };
    setData((old) => ({
      ...old,
      [field]: dialog.id
        ? old[field].map((entry) => entry.id === item.id ? item : entry)
        : [...old[field], item],
    }));
    setDialog(null);
  }

  function remove(field, id) {
    setData((old) => ({
      ...old,
      [field]: old[field].filter((entry) => entry.id !== id),
    }));
  }

  function toggle(task, day) {
    setData((old) => ({
      ...old,
      history: (task.global ? !task.completedAt : !task.done?.[day])
        ? [...old.history, { id: crypto.randomUUID(), taskId: task.id, title: task.title, date: task.global ? key(new Date()) : day, at: Date.now() }]
        : old.history,
      tasks: old.tasks.map((entry) =>
        entry.id !== task.id
          ? entry
          : entry.global
            ? { ...entry, completedAt: entry.completedAt ? null : Date.now() }
            : { ...entry, done: { ...entry.done, [day]: !entry.done?.[day] } }
      ),
    }));
  }

  function dailyTasks(day) {
    return data.tasks.filter((task) =>
      !task.global &&
      occurs(task, day) &&
      (day >= today || task.done?.[day])
    );
  }

  function taskList(tasks, day) {
    return tasks.map((task) => {
      const done = task.global ? Boolean(task.completedAt) : Boolean(task.done?.[day]);
      return (
        <div className="task" key={task.id}>
          <input
            type="checkbox"
            checked={done}
            aria-label={`Complete ${task.title}`}
            onChange={() => toggle(task, day)}
          />
          <span className={done ? "done" : ""}>
            {task.title}
            {!task.global && task.repeat !== "none" && <small>↻ {task.repeat}</small>}
          </span>
          <button aria-label={`Delete ${task.title}`} onClick={() => remove("tasks", task.id)}>×</button>
        </div>
      );
    });
  }

  function eventButton(event, style = {}) {
    return (
      <button
        key={event.id}
        className={`event ${view === "day" ? "timed" : ""}`}
        style={{ "--event": COLORS[event.color], ...style }}
        onClick={() => open("event", event)}
      >
        <strong>{event.title}</strong>
        {view !== "month" && (
          <small>{formatTime(event.start)} – {formatTime(event.end)}</small>
        )}
      </button>
    );
  }

  function navigate(amount) {
    setDate(key(
      view === "month"
        ? new Date(selected.getFullYear(), selected.getMonth() + amount, 1)
        : move(selected, amount)
    ));
  }

  function change(field, value) {
    setDialog((old) => ({ ...old, [field]: value }));
  }

  function timeField(label, field) {
    const value = dialog[field];
    const choices = TIME_OPTIONS.includes(value)
      ? TIME_OPTIONS
      : [...TIME_OPTIONS, value].sort();

    return (
      <label>
        {label}
        <select
          required
          value={value}
          onChange={(event) => change(field, event.target.value)}
        >
          {choices.map((time) => (
            <option key={time} value={time}>{formatTime(time)}</option>
          ))}
        </select>
      </label>
    );
  }

  const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

  return (
    <div
                 className="app"
                style={{
                        width: "88%",
                        maxWidth: "1500px",
                        margin: "0 auto",
                       padding: "28px 0",
  }}
>
      <style>{styles}</style>
      <header>
        <div>
          <div className="brand">
            <svg
              className="dragonfly-logo"
              viewBox="0 0 48 56"
              fill="none"
              aria-hidden="true"
            >
              <circle
                cx="24"
                cy="9"
                r="2.5"
                fill="currentColor"
              />
              <path
                d="M24 13v36"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d="M23 22C13 9 4 11 5 17c1 5 9 7 18 7
                   M25 22C35 9 44 11 43 17c-1 5-9 7-18 7
                   M23 27C13 21 7 25 9 29c2 4 8 4 14 0
                   M25 27C35 21 41 25 39 29c-2 4-8 4-14 0"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M22 36h4M22 41h4M23 46h2"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
            Spiketail
          </div>
          <p className="subtitle">Calm the daily buzz.</p>
        </div>
        <div className="row">
          <button onClick={() => setGlobalOpen(!globalOpen)}>
            {globalOpen ? "Hide" : "Show"} global tasks
          </button>
          <button className="primary" onClick={() => open("event")}>＋ Create event</button>{profile}
        </div>
      </header>

      <div className="toolbar">
        <div>
          <h1>{selected.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h1>
          <div className="row">
            <button onClick={() => {
              const current = new Date();
              setDate(
                view === "week"
                  ? key(move(current, -current.getDay()))
                  : key(current)
              );
            }}>Today</button>
            {view === "week" && (
              <button
                title="Back seven days"
                onClick={() => setDate(key(move(selected, -7)))}
              >Past week</button>
            )}
            <button
              aria-label={view === "week" ? "Previous day" : "Previous period"}
              title={view === "week" ? "Back one day" : "Previous period"}
              onClick={() => navigate(-1)}
            >‹</button>
            <button
              aria-label={view === "week" ? "Next day" : "Next period"}
              title={view === "week" ? "Forward one day" : "Next period"}
              onClick={() => navigate(1)}
            >›</button>
            {view === "week" && (
              <button
                title="Forward seven days"
                onClick={() => setDate(key(move(selected, 7)))}
              >Next week</button>
            )}
            <input aria-label="Choose date" type="date" value={date} onChange={(e) => setDate(e.target.value || today)} />
          </div>
        </div>
        <div className="row">
          {["day", "week", "month"].map((name) => (
            <button key={name} className={view === name ? "active" : ""} onClick={() => {
                if (name !== view) {
                  const current = new Date();
                  if (name === "week") {
                    setDate(key(move(current, -current.getDay())));
                  } else if (name === "month") {
                    setDate(key(current));
                  }
                }
                setView(name);
              }}>
              {name[0].toUpperCase() + name.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div className="layout">
        <main className="calendar">
          {view === "day" ? (
            <section className="panel">
              <h2>{selected.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</h2>
              <p className="muted">Click a time to add an event. Click an event to edit it.</p>
              <div className="timeline">
                <div className="timeline-inner">
                  {Array.from({ length: 24 }, (_, hour) => (
                    <div className="hour" key={hour} style={{ top: hour * 60 }}>
                      <span>{formatTime(`${String(hour).padStart(2, "0")}:00`)}</span>
                      <button
                        aria-label={`Add event at ${hour}:00`}
                        onClick={() => open("event", {
                          start: `${String(hour).padStart(2, "0")}:00`,
                          end: hour === 23 ? "23:45" : `${String(hour + 1).padStart(2, "0")}:00`,
                        })}
                      />
                    </div>
                  ))}
                  {data.events.filter((event) => event.date === date).map((event, index, list) =>
                    eventButton(event, {
                      top: minutes(event.start),
                      height: Math.max(26, minutes(event.end) - minutes(event.start)),
                      left: `${index * 100 / list.length}%`,
                      width: `${100 / list.length}%`,
                    })
                  )}
                </div>
              </div>
            </section>
          ) : (
            <div className={view === "month" ? "month" : "week"}>
              {dates.map((day) => {
                const dayKey = key(day);
                return (
                  <div
                    key={dayKey}
                    className={`day-card ${[0, 6].includes(day.getDay()) ? "weekend" : ""} ${view === "month" && day.getMonth() !== selected.getMonth() ? "outside" : ""}`}
                  >
                    <div className="day-name">{day.toLocaleDateString(undefined, { weekday: "short" })}</div>
                    <div className="day-top">
                      <button
                        className={`date-button ${dayKey === today ? "active" : ""}`}
                        onClick={() => { setDate(dayKey); setView("day"); }}
                      >
                        {day.getDate()}
                      </button>
                      <button
                        className="new-event"
                        aria-label={`Add event on ${dayKey}`}
                        onClick={() => open("event", { date: dayKey })}
                      >＋ Event</button>
                    </div>
                    {data.events
                      .filter((event) => event.date === dayKey)
                      .sort((a, b) => a.start.localeCompare(b.start))
                      .map((event) => eventButton(event))}
                    {view === "week" && (
                      <>
                        <p className="muted">DAILY TASKS</p>
                        {taskList(dailyTasks(dayKey).slice(0, 3), dayKey)}
                        {dailyTasks(dayKey).length > 3 && (
                          <button
                            className="more-tasks"
                            onClick={() => {
                              setDate(dayKey);
                              setView("day");
                            }}
                          >
                            View all {dailyTasks(dayKey).length} tasks
                          </button>
                        )}
                        <button className="add" onClick={() => open("task", { date: dayKey })}>＋ Task</button>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </main>

        {view === "day" && (
          <aside className="daily-sidebar">
            <section className="panel">
              <h2>Daily tasks</h2>
              <p className="muted">
                Unfinished tasks clear at midnight.
                Completed tasks stay on their original day.
              </p>
              {taskList(dailyTasks(date), date)}
              <button className="add" onClick={() => open("task")}>
                ＋ Add daily task
              </button>
            </section>
          </aside>
        )}

        {globalOpen && (
          <aside className="global-sidebar">
            <section className="panel">
              <h2>Global tasks</h2>
              <p className="muted">
                No dates. No rush. Completed tasks clear after 24 hours.
              </p>
              {taskList(data.tasks.filter((task) => task.global), date)}
              <button
                className="add"
                onClick={() => open("task", { global: true })}
              >
                ＋ Add global task
              </button>
            </section>
          </aside>
        )}
      </div>

      <footer>Private account sync · Device local time · No calendar integrations</footer>

      {dialog && (
        <div className="backdrop">
          <form className="dialog" role="dialog" aria-modal="true" aria-label={`${dialog.id ? "Edit" : "Add"} ${dialog.type}`} onSubmit={save}>
            <div className="heading">
              <h2>{dialog.id ? "Edit" : "Add"} {dialog.type}</h2>
              <button type="button" aria-label="Close" onClick={() => setDialog(null)}>×</button>
            </div>
            <label>
              Title
              <input autoFocus required maxLength={200} value={dialog.title} onChange={(e) => change("title", e.target.value)} />
            </label>
            {!dialog.global && (
              <label>
                Date
                <input required type="date" value={dialog.date} onChange={(e) => change("date", e.target.value)} />
              </label>
            )}
            {dialog.type === "event" ? (
              <>
                <div className="row">
                  {timeField("Starts", "start")}
                  {timeField("Ends", "end")}
                </div>
                <label>
                  Description
                  <textarea value={dialog.description} onChange={(e) => change("description", e.target.value)} />
                </label>
                {(dialog.description.match(/https?:\/\/[^\s]+/g) || []).map((url, index) => (
                  <p key={index}><a href={url} target="_blank" rel="noopener noreferrer">{url}</a></p>
                ))}
                <label>
                  Color
                  <div className="color-control">
                    <span
                      className="color-swatch"
                      style={{ background: COLORS[dialog.color] }}
                      aria-hidden="true"
                    />
                    <select
                      value={dialog.color}
                      onChange={(e) => change("color", e.target.value)}
                    >
                      {Object.keys(COLORS).map((color) => (
                        <option key={color}>{color}</option>
                      ))}
                    </select>
                  </div>
                </label>
              </>
            ) : !dialog.global && (
              <label>
                Repeat
                <select value={dialog.repeat} onChange={(e) => change("repeat", e.target.value)}>
                  <option value="none">Does not repeat</option>
                  <option value="daily">Every day</option>
                  <option value="weekly">Every week on this weekday</option>
                </select>
              </label>
            )}
            {error && <p className="error" role="alert">{error}</p>}
            <div className="row actions">
              {dialog.id && (
                <button type="button" onClick={() => {
                  remove(dialog.type === "event" ? "events" : "tasks", dialog.id);
                  setDialog(null);
                }}>Delete</button>
              )}
              <button type="button" onClick={() => setDialog(null)}>Cancel</button>
              <button className="primary" type="submit">Save</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

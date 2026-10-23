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

function load() {
  try {
    return JSON.parse(localStorage.getItem("spiketail")) || {
      events: [],
      tasks: [],
    };
  } catch {
    return { events: [], tasks: [] };
  }
}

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
  display: block; background: #131314; color: #e5ece7;
  font: 14px "Segoe UI", sans-serif;
}
button, input, select, textarea { font: inherit; }
button {
  cursor: pointer; border: 1px solid #39473d;
  border-radius: 8px; padding: 9px 13px;
  background: #202923; color: #dcebe0;
}
button:hover { border-color: #a5d9bd; }
button:focus-visible, input:focus, select:focus, textarea:focus {
  outline: 2px solid #a5d9bd; outline-offset: 2px;
}
.primary, button.active {
  background: #a5d9bd; color: #183323; border-color: #a5d9bd;
}
.app { max-width: 1700px; margin: auto; padding: 28px; }
header, .toolbar, .row, .heading {
  display: flex; align-items: center; gap: 12px;
}
header, .toolbar, .heading { justify-content: space-between; }
header { margin-bottom: 30px; flex-wrap: wrap; }
.brand { color: #b5e1c6; font-size: 30px; font-weight: 650; }
.subtitle, .muted { color: #91a798; font-size: 12px; }
h1 { font-size: 26px; font-weight: 500; margin: 6px 0; }
h2 { font-size: 18px; font-weight: 500; margin: 0; }
.toolbar { flex-wrap: wrap; margin-bottom: 20px; }
.row { flex-wrap: wrap; }
.layout { display: flex; align-items: flex-start; gap: 20px; }
.calendar { flex: 1; min-width: 0; }
.panel {
  background: #1a211c; border: 1px solid #303d33;
  border-radius: 12px; padding: 20px; margin-bottom: 18px;
}
aside { width: 280px; flex-shrink: 0; }
.week { display: grid; grid-template-columns: repeat(7, minmax(0,1fr)); }
.day-card {
  border: 1px solid #303d33; background: #191e1a;
  min-height: 300px; padding: 10px; min-width: 0;
}
.day-name { color: #9db4a5; font-size: 11px; }
.date-button { margin: 8px 0 14px; }
.month { display: grid; grid-template-columns: repeat(7, minmax(0,1fr)); }
.month .day-card { min-height: 130px; }
.outside { opacity: .45; }
.event {
  display: block; width: 100%; text-align: left;
  border: 0; border-left: 4px solid var(--event);
  background: #29342e; color: var(--event);
  border-radius: 5px; padding: 8px; margin: 6px 0;
  overflow-wrap: anywhere;
}
.event small { display: block; margin-top: 5px; font-size: 10px; }
.task {
  display: flex; align-items: flex-start; gap: 8px;
  padding: 12px 0; border-bottom: 1px solid #303d33;
}
.task input { width: 17px; height: 17px; flex: none; accent-color: #a5d9bd; }
.task span { flex: 1; overflow-wrap: anywhere; }
.task small { display: block; font-size: 10px; color: #91a798; }
.task .done { text-decoration: line-through; color: #819688; }
.task button { padding: 0 5px; background: none; border: 0; }
.add { margin-top: 12px; color: #b5e1c6; }
.timeline { height: 650px; overflow-y: auto; border-radius: 10px; }
.timeline-inner { position: relative; height: 1440px; margin-left: 58px; }
.hour {
  position: absolute; width: 100%; height: 60px;
  border-top: 1px solid #303d33;
}
.hour span { position: absolute; left: -56px; top: 3px; font-size: 10px; color: #91a798; }
.hour button { width: 100%; height: 100%; border: 0; background: transparent; }
.timed { position: absolute; margin: 0; overflow: hidden; }
.backdrop {
  position: fixed; inset: 0; z-index: 10; background: #000b;
  display: flex; align-items: center; justify-content: center; padding: 20px;
}
.dialog {
  width: 440px; max-height: 90vh; overflow-y: auto;
  background: #1c251f; border: 1px solid #526b59;
  border-radius: 14px; padding: 25px;
}
label { display: block; margin: 15px 0; color: #b7ccbe; font-size: 12px; }
label input, label select, label textarea {
  display: block; width: 100%; padding: 10px; margin-top: 7px;
  background: #131b16; color: #e5ece7; border: 1px solid #45594b;
  border-radius: 6px; color-scheme: dark;
}
textarea { min-height: 90px; }
.actions { justify-content: flex-end; margin-top: 22px; }
a { color: #a5d9bd; overflow-wrap: anywhere; }
.error { color: #f1a8a8; }
footer { padding-top: 25px; color: #7f9788; font-size: 11px; }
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
`;

export default function App() {
  const [data, setData] = useState(load);
  const [date, setDate] = useState(key(new Date()));
  const [view, setView] = useState("week");
  const [globalOpen, setGlobalOpen] = useState(true);
  const [today, setToday] = useState(key(new Date()));
  const [dialog, setDialog] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    localStorage.setItem("spiketail", JSON.stringify(data));
  }, [data]);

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
  }, []);

  const selected = fromKey(date);
  const weekStart = move(selected, -selected.getDay());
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
        <small>{event.start} – {event.end}</small>
      </button>
    );
  }

  function navigate(amount) {
    setDate(key(
      view === "month"
        ? new Date(selected.getFullYear(), selected.getMonth() + amount, 1)
        : move(selected, amount * (view === "week" ? 7 : 1))
    ));
  }

  function change(field, value) {
    setDialog((old) => ({ ...old, [field]: value }));
  }

  const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

  return (
    <div className="app">
      <style>{styles}</style>
      <header>
        <div>
          <div className="brand">✧ Spiketail</div>
          <p className="subtitle">A little room for your day.</p>
        </div>
        <div className="row">
          <button onClick={() => setGlobalOpen(!globalOpen)}>
            {globalOpen ? "Hide" : "Show"} global tasks
          </button>
          <button className="primary" onClick={() => open("event")}>＋ Create event</button>
        </div>
      </header>

      <div className="toolbar">
        <div>
          <h1>{selected.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h1>
          <div className="row">
            <button onClick={() => setDate(today)}>Today</button>
            <button aria-label="Previous period" onClick={() => navigate(-1)}>‹</button>
            <button aria-label="Next period" onClick={() => navigate(1)}>›</button>
            <input aria-label="Choose date" type="date" value={date} onChange={(e) => setDate(e.target.value || today)} />
          </div>
        </div>
        <div className="row">
          {["day", "week", "month"].map((name) => (
            <button key={name} className={view === name ? "active" : ""} onClick={() => setView(name)}>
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
                      <span>{String(hour).padStart(2, "0")}:00</span>
                      <button
                        aria-label={`Add event at ${hour}:00`}
                        onClick={() => open("event", {
                          start: `${String(hour).padStart(2, "0")}:00`,
                          end: hour === 23 ? "23:59" : `${String(hour + 1).padStart(2, "0")}:00`,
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
                    className={`day-card ${view === "month" && day.getMonth() !== selected.getMonth() ? "outside" : ""}`}
                  >
                    <div className="day-name">{day.toLocaleDateString(undefined, { weekday: "short" })}</div>
                    <button
                      className={`date-button ${dayKey === today ? "active" : ""}`}
                      onClick={() => { setDate(dayKey); setView("day"); }}
                    >
                      {day.getDate()}
                    </button>
                    {data.events
                      .filter((event) => event.date === dayKey)
                      .sort((a, b) => a.start.localeCompare(b.start))
                      .map((event) => eventButton(event))}
                    <button className="add" onClick={() => open("event", { date: dayKey })}>＋ Event</button>
                    {view === "week" && (
                      <>
                        <p className="muted">DAILY TASKS</p>
                        {taskList(dailyTasks(dayKey), dayKey)}
                        <button className="add" onClick={() => open("task", { date: dayKey })}>＋ Task</button>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </main>

        {(view === "day" || globalOpen) && (
          <aside>
            {view === "day" && (
              <section className="panel">
                <h2>Daily tasks</h2>
                <p className="muted">Unfinished tasks clear at midnight. Completed tasks stay on their original day.</p>
                {taskList(dailyTasks(date), date)}
                <button className="add" onClick={() => open("task")}>＋ Add daily task</button>
              </section>
            )}
            {globalOpen && (
              <section className="panel">
                <h2>Global tasks</h2>
                <p className="muted">No dates. No rush. Completed tasks clear after 24 hours.</p>
                {taskList(data.tasks.filter((task) => task.global), date)}
                <button className="add" onClick={() => open("task", { global: true })}>＋ Add global task</button>
              </section>
            )}
          </aside>
        )}
      </div>

      <footer>Saved in this browser · Device local time · No calendar integrations</footer>

      {dialog && (
        <div className="backdrop">
          <form className="dialog" onSubmit={save}>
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
                  <label>Starts<input required type="time" value={dialog.start} onChange={(e) => change("start", e.target.value)} /></label>
                  <label>Ends<input required type="time" value={dialog.end} onChange={(e) => change("end", e.target.value)} /></label>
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
                  <select value={dialog.color} onChange={(e) => change("color", e.target.value)}>
                    {Object.keys(COLORS).map((color) => <option key={color}>{color}</option>)}
                  </select>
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
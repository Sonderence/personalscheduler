import { EVENT_COLORS, LEGACY_EVENT_COLORS } from './calendar.js';
export const THEMES = ['Spiketail', 'Fire', 'Earth', 'Forest', 'Air', 'Metal', 'Ice', 'Water', 'Thunder'];
export const normalizeTheme = theme => theme === 'Grass' ? 'Spiketail' : theme;
export const IDLE_MS = 36 * 60 * 60 * 1000;
export function requireValue(ok, message = 'Invalid request.', status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
export function text(value, min, max) {
  return typeof value === 'string' && value.trim().length >= min && value.length <= max;
}
export function passwordValid(value) {
  return typeof value === 'string' && value.length >= 8 && value.length <= 128 && /[0-9]/.test(value) && /[^\p{L}\p{N}\s]/u.test(value);
}
export function strength(value) {
  return !value ? 'Empty' : !passwordValid(value) ? 'Needs requirements' : value.length < 12 ? 'Fair' : value.length < 16 ? 'Good' : 'Strong';
}
export function email(value) {
  requireValue(text(value, 3, 254) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), 'Enter a valid email.');
  return value.trim().toLowerCase();
}
export function username(value) {
  requireValue(typeof value === 'string' && /^[a-zA-Z0-9_]{3,30}$/.test(value), 'Username must be 3–30 letters, numbers, or underscores.');
  return value.toLowerCase();
}
export function signup(body) {
  requireValue(text(body.name, 1, 80), 'Name must be 1–80 characters.');
  const address = email(body.email);
  requireValue(address === email(body.emailAgain), 'Emails must match.');
  requireValue(passwordValid(body.password), 'Use 8–128 characters, a number, and a special character.');
  requireValue(body.password === body.passwordAgain, 'Passwords must match.');
  return { name: body.name.trim(), username: username(body.username), email: address, password: body.password };
}
const dateValid = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v;
const timeValid = v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
export function validateState(value) {
  requireValue(value && Array.isArray(value.events) && Array.isArray(value.tasks) && Array.isArray(value.history), 'Invalid calendar data.');
  requireValue(THEMES.includes(normalizeTheme(value.theme)), 'Invalid theme.');
  requireValue(value.importDismissed===undefined || typeof value.importDismissed==='boolean','Invalid import preference.');
  requireValue(value.events.length <= 5000 && value.tasks.length <= 5000 && value.history.length <= 20000, 'Account data limit exceeded.');
  for (const [kind, list] of [['event', value.events], ['task', value.tasks]]) {
    const ids = new Set();
    for (const item of list) {
      requireValue(item && text(item.id, 1, 100) && !ids.has(item.id) && text(item.title, 1, 200), 'Invalid or duplicate item.');
      ids.add(item.id);
      requireValue(item.type === undefined || item.type === kind, 'Invalid item type.');
      requireValue(typeof item.global === 'boolean' && dateValid(item.date), 'Invalid item date.');
      requireValue(['none','daily','weekly'].includes(item.repeat), 'Invalid repeat rule.');
      requireValue(text(item.description, 0, 10000), 'Invalid description.');
      if (kind === 'event') requireValue(!item.global && item.repeat === 'none' && (item.endNextDay===undefined || typeof item.endNextDay==='boolean') && timeValid(item.start) && timeValid(item.end) && (item.endNextDay ? item.end<=item.start : item.end>item.start) && Object.hasOwn({...EVENT_COLORS,...LEGACY_EVENT_COLORS},item.color), 'Invalid event time or color.');
      if (item.done !== undefined) requireValue(item.done && typeof item.done === 'object' && !Array.isArray(item.done) && Object.keys(item.done).length <= 20000 && Object.entries(item.done).every(([k,v]) => dateValid(k) && typeof v === 'boolean'), 'Invalid completion dates.');
      if (item.completedAt != null) requireValue(Number.isSafeInteger(item.completedAt) && item.completedAt > 0, 'Invalid completion time.');
    }
  }
  for (const h of value.history) requireValue(h && text(h.id,1,200) && text(h.taskId,1,100) && text(h.title,1,200) && dateValid(h.date) && Number.isSafeInteger(h.at) && h.at > 0, 'Invalid completion history.');
  // Only known top-level fields persist; no account identifiers are accepted here.
  return { events: value.events, tasks: value.tasks, history: value.history, theme: normalizeTheme(value.theme), ...(value.importDismissed===undefined?{}:{importDismissed:value.importDismissed}) };
}

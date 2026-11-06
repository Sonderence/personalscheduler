import { validateEventReminders, validateTaskReminder } from './reminders.js';
import { validateTags } from './tags.js';
import { EVENT_COLORS, LEGACY_EVENT_COLORS } from './calendar.js';
import { occurrenceDates, occurrenceExists, firstOccurrence } from './recurrence.js';
import { validatePreferences } from './preferences.js';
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
  requireValue(body.acceptedPolicies === true, 'Read and acknowledge the Privacy Policy and agree to the Terms of Use.');
  requireValue(text(body.name, 1, 80), 'Name must be 1–80 characters.');
  const address = email(body.email);
  requireValue(address === email(body.emailAgain), 'Emails must match.');
  requireValue(passwordValid(body.password), 'Use 8–128 characters, a number, and a special character.');
  requireValue(body.password === body.passwordAgain, 'Passwords must match.');
  return { name: body.name.trim(), username: username(body.username), email: address, password: body.password };
}
const dateValid = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v;
const timeValid = v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
function validateEventDetails(item){
  validateEventReminders(item,requireValue);
  requireValue(item && text(item.title,1,200) && text(item.description,0,10000) && dateValid(item.date),'Invalid event details.');
  requireValue((item.endNextDay===undefined || typeof item.endNextDay==='boolean') && timeValid(item.start) && timeValid(item.end) && (item.endNextDay ? item.end<=item.start : item.end>item.start) && Object.hasOwn({...EVENT_COLORS,...LEGACY_EVENT_COLORS},item.color),'Invalid event time or color.');
}
function validateRecurrence(item){
  const r=item.recurrence;
  requireValue(r===undefined || r===null || typeof r==='object' && !Array.isArray(r),'Invalid recurrence.');
  if(r){
    requireValue(['daily','weekly','monthly','yearly'].includes(r.frequency) && Number.isInteger(r.interval) && r.interval>=1 && r.interval<=99,'Repeat every must be between 1 and 99.');
    if(r.preset!==undefined)requireValue(['daily','weekly','monthly','yearly','weekdays','custom'].includes(r.preset),'Invalid repeat option.');
    if(r.frequency==='weekly')requireValue(Array.isArray(r.weekdays) && r.weekdays.length>=1 && r.weekdays.length<=7 && new Set(r.weekdays).size===r.weekdays.length && r.weekdays.every(d=>Number.isInteger(d)&&d>=0&&d<=6),'Choose at least one weekday.');
    if(r.frequency==='monthly'){
      requireValue(['date','weekday'].includes(r.monthMode),'Invalid monthly repeat.');
      if(r.monthMode==='weekday')requireValue(Number.isInteger(r.weekday)&&r.weekday>=0&&r.weekday<=6 && [-1,1,2,3,4,5].includes(r.ordinal),'Invalid monthly weekday.');
    }
    if(r.frequency==='yearly' || r.frequency==='monthly'&&r.monthMode==='date')requireValue(Number.isInteger(r.monthDay)&&r.monthDay>=1&&r.monthDay<=31,'Invalid repeat day.');
    if(r.frequency==='yearly')requireValue(Number.isInteger(r.month)&&r.month>=1&&r.month<=12 && !(r.monthDay>new Date(Date.UTC(2000,r.month,0)).getUTCDate()),'Invalid yearly repeat date.');
    requireValue(['never','until','count'].includes(r.end),'Invalid repeat ending.');
    if(r.end==='until'){
      requireValue(dateValid(r.until) && r.until>=item.date,'Repeat end date must be on or after the start date.');
    }
    if(r.end==='count')requireValue(Number.isInteger(r.count)&&r.count>=1&&r.count<=730,'Choose between 1 and 730 occurrences.');
    requireValue(firstOccurrence(item)!==null,'The series must include at least one occurrence.');
  }
  if(item.exceptions!==undefined){
    requireValue(item.exceptions && typeof item.exceptions==='object' && !Array.isArray(item.exceptions) && Object.keys(item.exceptions).length<=730,'Invalid occurrence changes.');
    const countDates=r?.end==='count'?new Set(occurrenceDates(item,item.date,'9999-12-31')):null;
    for(const [date,override] of Object.entries(item.exceptions)){
      requireValue(r && dateValid(date) && (countDates?countDates.has(date):occurrenceExists(item,date)),'Occurrence change is outside this series.');
      if(override!==null){
        validateEventDetails(override);
        requireValue(Object.keys(override).every(k=>['date','title','start','end','endNextDay','description','color','reminders','reminderTimeZone'].includes(k)),'Invalid occurrence change fields.');
      }
    }
  }
}
export function validateState(value,now=new Date()) {
  requireValue(value && Array.isArray(value.events) && Array.isArray(value.tasks) && Array.isArray(value.history), 'Invalid calendar data.');
  validatePreferences(value,requireValue);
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
      if (kind === 'event') {requireValue(!item.global && item.repeat==='none','Invalid event type.');validateEventDetails(item);validateRecurrence(item);}
      else validateTaskReminder(item,requireValue);
      if (item.done !== undefined) requireValue(item.done && typeof item.done === 'object' && !Array.isArray(item.done) && Object.keys(item.done).length <= 20000 && Object.entries(item.done).every(([k,v]) => dateValid(k) && typeof v === 'boolean'), 'Invalid completion dates.');
      if (item.completedAt != null) requireValue(Number.isSafeInteger(item.completedAt) && item.completedAt > 0, 'Invalid completion time.');
      if(item.skippedDates!==undefined)requireValue(kind==='task'&&Array.isArray(item.skippedDates)&&item.skippedDates.length<=20000&&new Set(item.skippedDates).size===item.skippedDates.length&&item.skippedDates.every(dateValid),'Invalid moved task dates.');
    }
  }
  for (const h of value.history) requireValue(h && text(h.id,1,200) && text(h.taskId,1,100) && text(h.title,1,200) && dateValid(h.date) && Number.isSafeInteger(h.at) && h.at > 0, 'Invalid completion history.');
  validateTags(value,requireValue,now);
  // Only known top-level fields persist; no account identifiers are accepted here.
  return { events: value.events, tasks: value.tasks, history: value.history, theme: normalizeTheme(value.theme), ...(value.tags===undefined?{}:{tags:value.tags}), ...(value.customThemes===undefined?{}:{customThemes:value.customThemes}), ...(value.preferences===undefined?{}:{preferences:value.preferences}), ...(value.importDismissed===undefined?{}:{importDismissed:value.importDismissed}) };
}

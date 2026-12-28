// Reminders at a to-do's time, and for your own calendar events (lib/events.ts), in the web app
// (the phone apps schedule their own: native.js). The reminders server never learns about to-dos
// or events, so these come while Arise is open (a tab, or the installed app in the background),
// from this device only. Plain on the lock screen unless the Player turned on details in
// notifications. Deadlines and the events of other calendars come the same way (src/deadlines.ts),
// and everything here keeps the quiet hours when they're on for all of it (lib/quiet.ts).

import * as S from './store';
import * as EV from './lib/events';
import { ownReminders } from './lib/deadlines';
import { BUTTONS, buttonsFor } from './lib/notify-acts';
import { quietNudges, quietOf } from './lib/quiet';
import { isNative } from './native.js';
import * as WR from './web-reminders';
import { keepNudges } from './lib/nudge-topics';

const AHEAD = 24 * 3600_000; // timers for the next day; planned again on every change and visit
let timers = [];

// The to-dos due in the next day, not done yet, with when: [{ id, at }].
export function dueSoon(now = Date.now()) {
  return Object.values(S.state.todos)
    .filter((t) => !t.gone && !t.done && !t.area && t.day && t.time) // (Your list's remind before: src/deadlines.ts)
    .map((t) => {
      const [y, m, d] = t.day.split('-').map(Number);
      const [h, min] = t.time.split(':').map(Number);
      return { id: t.id, at: new Date(y, m - 1, d, h, min).getTime() }; // the time they picked, in the quiet hours too
    })
    .filter((x) => x.at > now && x.at <= now + AHEAD)
    .sort((a, b) => a.at - b.at);
}

// Only with reminders on in Settings (and the browser's permission, which turning them on asks for).
export const allowed = () => !isNative && (WR.isOn() || WR.openOnly()) && typeof Notification !== 'undefined' && Notification.permission === 'granted';

// Your events' reminders due in the next day.
export const eventsSoon = (now = Date.now()) => ownReminders(S.state.events, now, now + AHEAD, quietOf(S.state.settings));

// Deadlines and the events of your other calendars (src/deadlines.ts, which hooks itself in here).
let calendarSource = () => [];
export function useCalendar(fn) {
  calendarSource = fn;
}
function calendarSoon(from, to) {
  try {
    return calendarSource(from, to) || [];
  } catch {
    return [];
  }
}

// `act`: what it's about, for its buttons (lib/notify-acts.ts), which only the service worker's
// notifications can have.
async function notify(title, body, tag, act) {
  try {
    const reg = await globalThis.navigator?.serviceWorker?.getRegistration?.();
    if (reg) await reg.showNotification(title, { body, tag, ...(act ? { data: { act: { kind: act.kind, ref: act.ref } }, actions: BUTTONS[buttonsFor(act.kind, act.ref, act.last)].map((b) => ({ action: b.id, title: b.title })) } : {}) });
    else new Notification(title, { body, tag });
  } catch {}
}

// Still due when its timer fires (not deleted or moved meanwhile).
function showEvent(tag, now) {
  const r = ownReminders(S.state.events, now - 60_000, now + 60_000, quietOf(S.state.settings)).find((x) => x.tag === tag);
  if (!r) return;
  const { title, body } = EV.reminderText(r, !!S.state.settings.notifyDetails);
  void notify(title, body, tag, { kind: 'event', ref: r.id });
}

async function show(id) {
  const t = S.state.todos[id];
  if (!t || t.gone || t.done) return;
  const details = !!S.state.settings.notifyDetails;
  const title = details ? t.title : 'Something on your to-do list';
  const body = details ? 'On your to-do list in Arise.' : 'Open Arise to see it.';
  await notify(title, body, `todo-${id}`, { kind: 'todo', ref: id });
}

// Still due when its timer fires (not done meanwhile, here or on another device).
function showCalendar(tag, now) {
  const r = calendarSoon(now - 60_000, now + 60_000).find((x) => x.tag === tag);
  if (r) void notify(r.title, r.body, tag, r);
}

// Next-step messages from the plan and the early warnings (src/ahead.ts, hooked in by app.js with
// useNudges): shown while Arise is open, like the rest here. Only the topics the Player kept, and
// only the urgent ones when they asked for that (lib/nudge-topics.ts).
let nudgeSource = () => [];
export function useNudges(fn) {
  nudgeSource = fn;
}
function nudgesSoon(now) {
  try {
    return quietNudges(keepNudges((nudgeSource(now) || []).filter(Boolean), S.state.settings), quietOf(S.state.settings)).filter((n) => n.at > now && n.at <= now + AHEAD);
  } catch {
    return [];
  }
}

// The ones the browser extension shows itself (life/browser-remind.ts, hooked in by app.js), so
// nothing comes twice.
let elsewhere = () => false;
export function useElsewhere(fn) {
  elsewhere = fn;
}

// Plans the timers again from the to-dos as they are now. Says which ids it planned.
export function planAlerts(now = Date.now()) {
  for (const t of timers) clearTimeout(t);
  timers = [];
  if (!allowed()) return [];
  const due = dueSoon(now).filter((x) => !elsewhere(`todo-${x.id}`, x.at));
  for (const { id, at } of due) timers.push(setTimeout(() => void show(id), at - now));
  const evs = eventsSoon(now).filter((r) => !elsewhere(r.tag, r.at));
  for (const r of evs) timers.push(setTimeout(() => showEvent(r.tag, r.at), r.at - now));
  const cal = calendarSoon(now, now + AHEAD).filter((r) => !elsewhere(r.tag, r.at));
  for (const r of cal) timers.push(setTimeout(() => showCalendar(r.tag, r.at), r.at - now));
  const next = nudgesSoon(now);
  // Still the same message when its timer fires (the plan may have moved meanwhile).
  for (const n of next) timers.push(setTimeout(() => nudgesSoon(n.at - 60_000).some((x) => x.tag === n.tag) && void notify(n.title, n.body, n.tag), n.at - now));
  return [...due.map((x) => x.id), ...evs.map((r) => r.tag), ...cal.map((r) => r.tag), ...next.map((n) => n.tag)];
}

export function initTodoAlerts() {
  if (isNative) return;
  S.onSave(() => planAlerts());
  globalThis.document?.addEventListener('visibilitychange', () => planAlerts());
  planAlerts();
}

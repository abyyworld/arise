// A made-up fortnight, to look at Arise without anyone's real data: `npm run sample`, then
// http://localhost:5200. Only in that mode (main.ts) and only at that address, which has its own
// storage, so it never touches a real Arise in the same browser. It's filled again each new day.
// Nobody can sign in there (account.ts), so none of it can sync. Not in any build.

import * as L from './life/log';
import * as S from './store';
import type { LifeEvent } from './life/types';

const PORT = /^52[01]\d$/; // 5200, and the ones beside it when more than one copy is looked at
const DAY_KEY = 'arise-sample-day';

const forget = (name: string) =>
  new Promise<void>((done) => {
    const r = indexedDB.deleteDatabase(name);
    r.onsuccess = r.onerror = r.onblocked = () => done();
  });

// Clears yesterday's sample. True when this start should fill it in.
export async function fresh(): Promise<boolean> {
  if (!PORT.test(location.port)) return false;
  const now = new Date();
  const today = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  if (localStorage.getItem(DAY_KEY) === today) return false;
  localStorage.clear();
  for (const d of (await indexedDB.databases?.()) || []) if (d.name) await forget(d.name);
  localStorage.setItem(DAY_KEY, today);
  location.reload(); // so the store starts empty
  return new Promise(() => {});
}

export async function fill(): Promise<void> {
  if (!PORT.test(location.port) || localStorage.getItem('arise-sample-full')) return;
  localStorage.setItem('arise-look-hint', 'seen');
  localStorage.setItem('arise-version-seen', __APP_VERSION__);
  const key = (n: number) => S.addDays(S.todayKey(), n);
  const now = Date.now();
  S.state.profile = { ...S.state.profile, onboarded: true, name: 'Sam' };
  Object.assign(S.state.settings, { name: 'Sam', currency: 'GBP' }); // the same money on every computer
  S.addTodo({ title: 'Call the dentist', day: key(0), time: '16:30' });
  S.addTodo({ title: 'Post the passport form', day: key(0) });
  S.addTodo({ title: 'Book the train to Leeds', day: key(1) });
  S.addTodo({ title: 'Water the plants', day: key(3) });
  const logs = S.state.logs as Record<string, object>;
  for (let d = 1; d < 12; d++) if (d % 3) logs[key(-d)] = { m: 2 + ((d * 7) % 4), e: 2 + ((d * 5) % 4), s: 4, t: d === 2 ? 'Long walk with Maya. Felt lighter after.' : '', at: now };
  S.save();
  S.addItem({ title: 'Northwind fellowship', area: 'apply', stage: 'doing', day: key(3), next: 'Ask Jo for a reference', url: 'https://example.com/fellowship' });
  S.addItem({ title: 'Lakeside summer lab', area: 'apply', stage: 'waiting' });
  S.addItem({ title: 'Fern Street grant', area: 'apply', day: key(24) });
  S.addItem({ title: 'LinkedIn post about the robot demo', area: 'post', stage: 'doing', day: key(1) });
  S.addItem({ title: 'What a month of sketching taught me', area: 'post' });
  S.addItem({ title: 'Harbour hackathon', area: 'event', day: key(9), next: 'Find two people for the team' });
  S.addItem({ title: 'Abstract for the touch paper', area: 'research', stage: 'doing', day: key(16) });
  S.addItem({ title: 'Maple hacker house, San Francisco', area: 'place', stage: 'waiting', day: key(5) });
  S.addItem({ title: 'Acme Library', area: 'trial', stage: 'yes', day: key(0), notes: 'Trying the booking page for two weeks.' });
  S.addItem({ title: 'Birch Hosting', area: 'trial', stage: 'waiting', day: key(-1) });
  S.addItem({ title: 'City art scholarship', area: 'apply', stage: 'no' });
  S.addDebt({ dir: 'owed', who: 'Leo', amount: 24, cur: 'GBP', what: 'Dinner', due: key(0) });

  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const event = (title: string, n: number, a: string, b: string, color: string) => S.addEvent({ title, start: `${key(n)}T${a}`, end: `${key(n)}T${b}`, tz, color: color as never });
  event('Project meeting', 0, '10:00', '11:00', 'blue');
  event('Dinner with Maya', 0, '19:00', '21:00', 'orange');
  event('Gym', 1, '07:30', '08:30', 'green');
  event('Lecture: databases', 1, '11:00', '13:00', 'blue');
  event('Lab', 2, '14:00', '17:00', 'teal');
  event('Coffee with Jo', 3, '15:00', '16:00', 'orange');
  event('Train to Leeds', 4, '09:15', '11:40', 'purple');
  event('Mum’s birthday', 5, '12:00', '16:00', 'red');
  event('Essay draft', -1, '13:00', '16:00', 'blue');
  event('Football', -2, '18:00', '19:30', 'green');
  event('Revision', 8, '10:00', '13:00', 'blue');
  S.addEvent({ title: 'Harbour Hacks', start: key(-2), end: key(5), allDay: true, location: 'Online', color: 'blue' });
  S.addEvent({ title: 'In Lisbon', start: key(-1), end: key(3), allDay: true, color: 'purple' });
  S.addEvent({ title: 'Robot fair', start: key(19), end: key(20), allDay: true, color: 'teal', status: 'maybe', by: { what: 'apply', day: key(2), time: '23:59' } });
  S.addEvent({ title: 'Winter school', start: key(26), end: key(30), allDay: true, color: 'blue', status: 'applied', by: { what: 'pay', day: key(6) } });
  S.addEvent({ title: 'Hotel in Leeds', start: key(4), end: key(7), allDay: true, color: 'purple', status: 'maybe', by: { what: 'cancel', day: key(1), time: '18:00' } });
  S.addEvent({ title: 'In Leeds', start: key(4), end: key(7), allDay: true, color: 'purple' });

  // Six weeks of what a phone and a Mac record, the same each time.
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  const at = (ago: number, h: number, m = 0) => {
    const x = new Date(midnight);
    x.setDate(x.getDate() - ago);
    return x.getTime() + h * 36e5 + m * 6e4;
  };
  const events: LifeEvent[] = [];
  const put = (e: object) => {
    const x = { tier: 3, ...e } as LifeEvent;
    if ((x.end || x.at) <= now) events.push(x);
  };
  const people = ['Maya', 'Jo', 'Leo'];
  const apps = ['Notes', 'Figma', 'Safari', 'Mail', 'Xcode'];
  for (let d = 44; d >= 0; d--) {
    const wake = 7 + Math.floor(rnd() * 2) - (d ? 0 : 1);
    const slept = 390 + Math.floor(rnd() * 90);
    put({ id: `health:sleep:${d}`, source: 'health', kind: 'sleep', at: at(d, wake) - slept * 6e4, end: at(d, wake), title: `Slept ${Math.floor(slept / 60)} h ${slept % 60} min`, value: slept, unit: 'min' });
    if (d) put({ id: `health:day:${d}`, source: 'health', kind: 'steps', at: at(d, 0), end: at(d - 1, 0), title: 'steps', value: Math.floor(4000 + rnd() * 8000), unit: 'steps', tier: 2 });
    for (let h = wake; h < 24; h++) {
      if (rnd() < 0.22) continue;
      const min = Math.floor(6 + rnd() * rnd() * 52);
      const app = apps[Math.floor(rnd() * apps.length)];
      put({ id: `mac:app:s:${d}:${h}`, source: 'mac', kind: 'app', at: at(d, h, 3), end: at(d, h, 3 + min), title: `Used ${app}`, value: min, unit: 'min', tier: 2, meta: { app, bundle: app } });
    }
    const call = 9 + (d % 11);
    if (d % 2) put({ id: `mac:call:${d}`, source: 'mac', kind: 'call', at: at(d, 18, 20), end: at(d, 18, 20 + call), title: `Call to Mum, ${call} min`, value: call, unit: 'min', meta: { direction: 'out', missed: false, with: '+447700900009', name: 'Mum' } });
    for (let i = 0; i < 3; i++) {
      const who = (d + i) % 3;
      put({ id: `mac:msg:${d}:${i}`, source: 'mac', kind: 'message', at: at(d, 12 + i * 3, 10), title: `${i % 2 ? 'Message to' : 'Message from'} ${people[who]}`, meta: { direction: i % 2 ? 'out' : 'in', group: false, with: `+44770090000${who}`, name: people[who] } });
    }
    if (d % 3 === 0) put({ id: `health:workout:${d}`, source: 'health', kind: 'workout', at: at(d, 17), end: at(d, 17, 32), title: 'Running, 32 min', value: 32, unit: 'min', tier: 2 });
    put({ id: `spotify:${d}`, source: 'spotify', kind: 'listen', at: at(d, 8, 30), end: at(d, 8, 55), title: 'Listened to Nils Frahm', value: 25, unit: 'min', tier: 2 });
    const home = d % 7 < 2;
    put({ id: `maps:visit:${d}`, source: 'maps', kind: 'place', at: at(d, 9), end: at(d, 16), title: home ? 'At Home' : 'At the library', meta: { lat: home ? 51.5 : 51.51, lon: -0.1 } });
  }
  await L.addEvents(events);
  localStorage.setItem('arise-sample-full', '1');
}

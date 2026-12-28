/// <reference lib="webworker" />
// Offline support, updates and reminders.
//
// Every build lists its files (the precache manifest below). A new version downloads in the
// background while the old one keeps running; the app then decides when to switch over
// (src/update.ts), so an update never interrupts a workout or a half-typed note.

import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst, StaleWhileRevalidate } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { OWN_PAGES } from './lib/pages';
import { leaveAct, tapped } from './lib/notify-acts';
import { held } from './lib/update-choice';
import { journalDayFor, showReminder } from './lib/reminder-texts';

declare const self: ServiceWorkerGlobalScope;

// This device asks before it updates (lib/update-choice.ts): a new version doesn't install until
// its owner says yes, and the one that's running stays. Never on a first install.
self.addEventListener('install', (e) => {
  if (!self.registration.active) return;
  e.waitUntil(
    held().then((no) => {
      if (no) throw new Error('This device asks before it updates.');
    }),
  );
});

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
// Every other address opens the app. The site's own pages (the privacy policy) aren't in the
// precache (vite.config.ts), so they always come from the network and are never out of date.
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html'), { denylist: OWN_PAGES }));

// Exercise photos (public domain, fetched with CORS so failures aren't cached) and video
// thumbnails. Both are capped, so they can't fill up the phone.
registerRoute(
  ({ url }) => url.origin === 'https://raw.githubusercontent.com' && url.pathname.startsWith('/yuhonas/free-exercise-db/'),
  new CacheFirst({
    cacheName: 'arise-photos',
    plugins: [new CacheableResponsePlugin({ statuses: [200] }), new ExpirationPlugin({ maxEntries: 150, purgeOnQuotaError: true })],
  }),
);
registerRoute(
  ({ url }) => url.origin === 'https://i.ytimg.com',
  new StaleWhileRevalidate({
    cacheName: 'arise-thumbs',
    plugins: [new CacheableResponsePlugin({ statuses: [0, 200] }), new ExpirationPlugin({ maxEntries: 60, maxAgeSeconds: 30 * 86400, purgeOnQuotaError: true })],
  }),
);

// Caches from the version before the move to Vite. If they're here, this device is running
// that old version, which expects a new service worker to take over straight away.
const LEGACY = /^arise-(v\d+|media)$/;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => {
      if (keys.some((k) => LEGACY.test(k))) return self.skipWaiting();
    }),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      const legacy = (await caches.keys()).filter((k) => LEGACY.test(k));
      await Promise.all(legacy.map((k) => caches.delete(k)));
      await self.clients.claim();
      // Pages of the old version reload into this one. One may be blank: the old worker can show
      // its cached page, whose scripts no longer exist on the server. (A workout in progress is
      // saved, and this version offers to resume it.) Pages already running this version answer
      // when asked and are left alone, so nothing typed there is lost.
      if (!legacy.length) return;
      const pages = await self.clients.matchAll({ type: 'window' });
      const current = new Set<string>();
      const answer = (m: ExtendableMessageEvent) => {
        if (m.data?.type === 'ARISE_2' && m.source && 'id' in m.source) current.add(m.source.id);
      };
      self.addEventListener('message', answer);
      for (const c of pages) c.postMessage({ type: 'ARISE_WHO' });
      await new Promise((r) => setTimeout(r, 1500));
      self.removeEventListener('message', answer);
      for (const c of pages) {
        if (current.has(c.id)) continue;
        // Without the #view part, so it's a real reload even if only that changed since it opened.
        const url = new URL(c.url);
        url.hash = '';
        c.navigate(url.href).catch(() => {});
      }
    })(),
  );
});

// The app sends this when it's a good moment to switch to the new version.
self.addEventListener('message', (e) => {
  if (e.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

// Reminders (src/web-reminders.ts). A push only says which reminder it is; the words are the
// ones the app left on this device. Every push shows a notification: browsers stop the pushes of
// a site that doesn't.
self.addEventListener('push', (e) => {
  e.waitUntil(showReminder(self.registration, e.data?.text() ?? ''));
});

// Tapping one opens Arise: the window that's already open, or a new one. The journal's open the
// day they're about (the window that's open is told; a new one opens at #journal=<day>). A tap on a
// to-do's, deadline's or event's reminder, or on one of its buttons ("Done", "In an hour"), is left
// for the app to do (lib/notify-acts.ts): this can't read or change the person's data.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const day = journalDayFor(e.notification.data);
  const act = tapped(e.action, e.notification.data);
  e.waitUntil(
    (async () => {
      const scope = self.registration.scope;
      if (act) await leaveAct(scope, act).catch(() => {});
      const open = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find((c) => c.url.startsWith(scope));
      try {
        if (open) {
          const shown = await open.focus();
          if (day) (shown || open).postMessage({ type: 'ARISE_JOURNAL', day });
          if (act) (shown || open).postMessage({ type: 'ARISE_ACT' });
          return shown;
        }
      } catch {}
      return self.clients.openWindow(day ? `${scope}#journal=${day}` : scope);
    })(),
  );
});

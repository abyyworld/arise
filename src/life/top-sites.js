// Your most-visited sites, on Today: the sites you went to most in the last two weeks, from what
// the browser extension, a Chrome history import or the Mac helper (Safari) put in the life log.
// Counted on this device; nothing is fetched from the sites (no icons), so opening Today tells them
// nothing. Only shown once there are some.

import * as L from './log';
import { hasLifeStore } from './store-port';
import { esc, icon } from '../ui.js';

const DAYS = 14;
const SHOW = 6;
const $ = (sel) => globalThis.document?.querySelector(sel) ?? null;

// A site's name from an event: the extension's own, or the address's host, without "www.".
export function siteOf(e) {
  let host = typeof e.meta?.site === 'string' ? e.meta.site : '';
  if (!host && typeof e.url === 'string') {
    try {
      const u = new URL(e.url);
      if (u.protocol === 'http:' || u.protocol === 'https:') host = u.host;
    } catch {}
  }
  host = host.toLowerCase().replace(/^www\./, '');
  return /^[a-z0-9.-]+(:\d+)?$/.test(host) && host.includes('.') ? host : '';
}

const HOUR = 3_600_000;
const AGAIN = 30 * 60_000; // back on the same site within this long: the same visit

// A page the browser on this computer opened while nobody spent time on any site that hour, or
// the hour before or after, was an AI or a page at work, not the Player.
const byAgent = (e, hours) => e.source === 'browser' && e.meta?.otherDevice !== true && ![-1, 0, 1].some((d) => hours.has(Math.floor(e.at / HOUR) + d));

// The sites visited most, with how many times, the most first (ties: the latest first). Pages a
// site opens one after another (links inside it, an address that changes as you click) are one
// visit; a new one starts after half an hour away from it. Time on each site comes along when the
// extension timed it.
export function rankSites(events, n = SHOW) {
  const hours = new Set();
  const mins = new Map();
  for (const e of events) {
    if (e.kind !== 'app' || e.source !== 'browser') continue;
    hours.add(Math.floor(e.at / HOUR));
    const site = siteOf(e);
    const m = Number(e.value);
    if (site && m > 0) mins.set(site, (mins.get(site) || 0) + m);
  }
  const by = new Map();
  for (const e of [...events].sort((a, b) => a.at - b.at)) {
    if (e.kind !== 'visit' || byAgent(e, hours)) continue;
    const site = siteOf(e);
    if (!site) continue;
    const x = by.get(site) || { site, visits: 0, last: -Infinity };
    if (e.at - x.last >= AGAIN) x.visits++;
    x.last = Math.max(x.last, e.at);
    by.set(site, x);
  }
  return [...by.values()]
    .map((x) => (mins.get(x.site) ? { ...x, minutes: Math.round(mins.get(x.site)) } : x))
    .sort((a, b) => b.visits - a.visits || b.last - a.last)
    .slice(0, n);
}

export async function topSites(now = Date.now()) {
  if (!hasLifeStore()) return [];
  const events = await L.eventsBetween(now - DAYS * 86_400_000, now + 1, { kinds: ['visit', 'app'], limit: 20000, newest: true });
  return rankSites(events);
}

const time = (m) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`);

// Where the card goes on Today; filled once counted.
export const slot = () => '<div id="topSites"></div>';

function cardHTML(list) {
  if (!list.length) return '';
  return `<section class="panel top-sites">
    <div class="panel-title">${icon('globe')}<span>Your most-visited sites</span></div>
    <ul class="site-list">${list
      .map(
        (s) => `<li><a class="site" href="https://${esc(s.site)}" target="_blank" rel="noopener noreferrer">
        <span class="site-tile" aria-hidden="true">${esc(s.site[0].toUpperCase())}</span>
        <span class="site-text"><b>${esc(s.site)}</b><small>${s.visits} ${s.visits === 1 ? 'visit' : 'visits'}${s.minutes ? `, ${time(s.minutes)}` : ''} in two weeks</small></span>
      </a></li>`,
      )
      .join('')}</ul>
    <p class="muted small">From the sites you visit, counted on this device only.</p>
  </section>`;
}

export async function fill() {
  let list = [];
  try {
    list = await topSites();
  } catch {}
  const el = $('#topSites');
  if (el) el.innerHTML = cardHTML(list);
}

// @vitest-environment jsdom
// The extras most people don't need (advanced.ts): hidden until the switch in Settings is on, always
// there once used, and turned on by a button that goes straight to one. And the screens joined under
// one title (joined.js).

import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dropTimers } from './test/old-timers';

vi.mock('./lib/firebase', () => import('./test/fake-firebase'));

const added: [EventTarget, string, EventListenerOrEventListenerObject, unknown][] = [];
for (const target of [document, window]) {
  const add = target.addEventListener.bind(target);
  target.addEventListener = ((type: string, fn: EventListenerOrEventListenerObject, opts?: unknown) => {
    added.push([target, type, fn, opts]);
    add(type, fn, opts as AddEventListenerOptions);
  }) as typeof target.addEventListener;
}

async function boot(view: string, state: object = {}) {
  for (const [target, type, fn, opts] of added.splice(0)) target.removeEventListener(type, fn, opts as EventListenerOptions);
  dropTimers();
  vi.resetModules();
  globalThis.indexedDB = new IDBFactory();
  localStorage.setItem('arise-look-hint', 'seen');
  localStorage.setItem('pit-data-v1', JSON.stringify({ sessions: [], profile: { onboarded: true, skipped: true }, ...state }));
  document.body.innerHTML = '<nav id="tabs"></nav><main id="app"></main><div id="restbar" hidden></div><div id="sheet" hidden><div class="sheet-panel"><button class="sheet-close"></button><div class="sheet-body"></div></div></div><div id="toast"></div><input type="file" id="importFile" hidden>';
  history.replaceState(null, '', `#${view}`);
  await import('./app.js');
}
const $ = (sel: string) => document.querySelector<HTMLElement>(sel);
const tick = () => new Promise((r) => setTimeout(r, 0));
const nav = async (v: string) => {
  $(`#tabs [data-v="${v}"]`)!.click();
  await tick();
};
const joined = () => [...document.querySelectorAll<HTMLElement>('.joined button')].map((b) => `${b.dataset.v}${b.getAttribute('aria-current') ? '*' : ''}`);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.matchMedia = (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  window.scrollTo = () => {};
  Element.prototype.scrollIntoView = () => {}; // not in jsdom
});

describe('Settings, Advanced', () => {
  it('keeps the extras away until its switch is on, and puts them back away when it is off', async () => {
    await boot('settings');
    expect($('#ownDbPanel')).toBeNull();
    expect($('#studyPanel')).toBeNull();
    $('[data-act="advanced"]')!.click();
    await tick();
    expect($('[data-act="advanced"]')!.getAttribute('aria-pressed')).toBe('true');
    expect($('#ownDbPanel')!.closest('.set-group')!.id).toBe('set-extra');
    expect($('#studyPanel')!.closest('.set-group')!.id).toBe('set-extra');
    await nav('progress');
    expect($('.more-card [data-v="website"]')).not.toBeNull();
    await nav('settings');
    $('[data-act="advanced"]')!.click();
    await tick();
    expect($('#ownDbPanel')).toBeNull();
    await nav('progress');
    expect($('.more-card [data-v="website"]')).toBeNull();
  });

  it('always shows an extra that is in use', async () => {
    await boot('progress', { site: { look: { name: 'Sam', line: '', theme: 'paper', at: 1 }, pages: { about: { id: 'about', kind: 'about', title: 'About', slug: 'about', body: 'Hi', order: 0, at: 1 } }, address: { url: '', at: 0 }, count: { site: '', at: 0 } } });
    expect($('.more-card [data-v="website"]')).not.toBeNull();
  });

  it('turns them on for a button that goes straight to one', async () => {
    await boot('today');
    const b = document.createElement('button');
    Object.assign(b.dataset, { act: 'nav', v: 'knows', to: 'meApps' });
    document.body.append(b);
    await nav('days');
    expect($('#meApps')).toBeNull();
    b.click();
    await tick();
    expect($('#meApps')).not.toBeNull();
  });
});

describe('screens joined under one title', () => {
  it('goes between people, the world and the map, with Me lit', async () => {
    await boot('progress');
    $('.more-card [data-v="people"]')!.click();
    await tick();
    expect(joined()).toEqual(['people*', 'world', 'places']);
    $('.joined [data-v="places"]')!.click();
    await tick();
    expect(location.hash).toBe('#places');
    expect(joined()).toEqual(['people', 'world', 'places*']);
    expect($('#tabs .on')!.dataset.v).toBe('progress');
    // The street map draws the screen again: the names stay.
    $('[data-act="pm-street"]')!.click();
    await tick();
    expect(joined()).toEqual(['people', 'world', 'places*']);
  });

  it('goes between goals and trackers', async () => {
    await boot('goals');
    expect(joined()).toEqual(['goals*', 'trackers']);
    $('.joined [data-v="trackers"]')!.click();
    await tick();
    expect(joined()).toEqual(['goals', 'trackers*']);
  });
});

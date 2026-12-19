// @vitest-environment jsdom
// Settings in the Arise look (settings-tidy.js): the panels sorted into their groups and folded,
// a title opens its panel, a redrawn panel comes back as it was, the box finds a setting by its
// words ("/" to get there, Escape to clear), and a link elsewhere opens the panel it points to.

import { beforeEach, describe, expect, it } from 'vitest';
import { handleSettings, openPanel, tidySettings } from './settings-tidy.js';

const panel = (id: string, title: string, body: string) => `<section class="panel" id="${id}"><div class="panel-title"><span>${title}</span></div><p>${body}</p></section>`;

function page() {
  document.body.innerHTML = `<main id="app"><div class="cols">
    <div class="col">${panel('lookPanel', 'Look', 'Light or dark.')}${panel('remindersPanel', 'Reminders', 'A message every morning.')}</div>
    <div class="col">${panel('aiSettings', 'AI coach', 'Pick where your coach thinks.')}${panel('accountPanel', 'Account', 'Sign in to back up.')}${panel('aheadPanel', 'Your plan and next steps', 'Quiet from 22:00.')}</div>
  </div></main>`;
  const app = document.getElementById('app')!;
  tidySettings(app);
  return app;
}
const fire = (type: string, target: Element, init: object = {}) => {
  const e = type === 'click' ? new MouseEvent('click', { bubbles: true }) : type === 'input' ? new Event('input', { bubbles: true }) : new KeyboardEvent('keydown', { bubbles: true, ...init });
  Object.defineProperty(e, 'target', { value: target });
  return handleSettings(e);
};
const groupOf = (id: string) => document.getElementById(id)!.closest('.set-group')!.id;
const isOpen = (id: string) => document.getElementById(id)!.classList.contains('open');
const shown = () => [...document.querySelectorAll<HTMLElement>('.set-list > *')].filter((p) => !p.hidden).map((p) => p.id);

beforeEach(() => sessionStorage.clear());

describe('Settings in groups', () => {
  it('puts each panel in its group, folded, with an index and a box to find a setting', () => {
    page();
    expect(groupOf('lookPanel')).toBe('set-look');
    expect(groupOf('remindersPanel')).toBe('set-remind');
    expect(groupOf('aheadPanel')).toBe('set-remind');
    expect(groupOf('aiSettings')).toBe('set-coach');
    expect(groupOf('accountPanel')).toBe('set-safe');
    expect([...document.querySelectorAll('.set-index a')].map((a) => a.textContent)).toEqual(['You and the look', 'Reminders and your plan', 'Coach and goals', 'Account, privacy and backups']);
    expect(document.querySelector('.cols')).toBeNull();
    for (const id of ['lookPanel', 'aiSettings']) {
      expect(isOpen(id)).toBe(false);
      expect(document.querySelector(`#${id} .panel-title`)!.getAttribute('aria-expanded')).toBe('false');
    }
  });

  it('opens a panel from its title, by click or by key, and keeps it open when it is drawn again', async () => {
    page();
    const head = document.querySelector('#aiSettings .panel-title')!;
    expect(fire('click', head)).toBe(true);
    expect(isOpen('aiSettings')).toBe(true);
    expect(head.getAttribute('aria-expanded')).toBe('true');
    fire('keydown', document.querySelector('#lookPanel .panel-title')!, { key: 'Enter' });
    expect(isOpen('lookPanel')).toBe(true);

    // Its own module draws it again: it comes back open.
    document.getElementById('aiSettings')!.outerHTML = panel('aiSettings', 'AI coach', 'Changed.');
    await new Promise((r) => setTimeout(r, 0));
    expect(isOpen('aiSettings')).toBe(true);
    expect(document.getElementById('aiSettings')!.classList.contains('set-fold')).toBe(true);

    // One that redraws only its inside (the Mac panel does): its title opens it again.
    const mac = document.getElementById('lookPanel')!;
    mac.innerHTML = '<div class="panel-title"><span>Look</span></div><p>Drawn again.</p>';
    await new Promise((r) => setTimeout(r, 0));
    expect(mac.querySelector('.panel-title')!.getAttribute('role')).toBe('button');
    expect(mac.querySelector('.panel-title')!.getAttribute('aria-expanded')).toBe('true');
    expect(isOpen('lookPanel')).toBe(true);
  });

  it('finds a setting by its words, opens a few found, and Escape shows them all again', () => {
    page();
    const box = document.getElementById('setFind') as HTMLInputElement;
    fire('keydown', document.body, { key: '/' });
    expect(document.activeElement).toBe(box);

    box.value = 'quiet';
    fire('input', box);
    expect(shown()).toEqual(['aheadPanel']);
    expect(isOpen('aheadPanel')).toBe(true);
    expect((document.getElementById('set-coach') as HTMLElement).hidden).toBe(true);

    box.value = 'nothing has these words';
    fire('input', box);
    expect(shown()).toEqual([]);
    expect((document.querySelector('.set-none') as HTMLElement).hidden).toBe(false);

    fire('keydown', box, { key: 'Escape' });
    expect(box.value).toBe('');
    expect(shown()).toHaveLength(5);
    expect(isOpen('aheadPanel')).toBe(false); // found, not opened by hand: folded again
  });

  it('starts a phone as the names, and opens one group at a time', () => {
    page();
    const on = () => [...document.querySelectorAll('.set-group.on')].map((g) => g.id);
    expect(on()).toEqual([]);
    const name = (id: string) => document.querySelector(`#set-${id} .set-group-title > button`)!;
    fire('click', name('coach'));
    expect(on()).toEqual(['set-coach']);
    expect(name('coach').getAttribute('aria-expanded')).toBe('true');
    fire('click', document.querySelector('.set-index [data-v="safe"]')!);
    expect(on()).toEqual(['set-safe']);
    fire('click', name('safe'));
    expect(on()).toEqual([]);
  });

  it('opens the panel a link elsewhere points to, and its group', () => {
    page();
    expect(openPanel('accountPanel')).toBe(document.getElementById('accountPanel'));
    expect(isOpen('accountPanel')).toBe(true);
    expect(document.getElementById('set-safe')!.classList.contains('on')).toBe(true);
    expect(openPanel('noSuchPanel')).toBeNull();
  });
});

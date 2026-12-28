// @vitest-environment jsdom
// Today under its list (today-tidy.js): what has something in it today is on the page, the rest
// waits under More by its name, Arise says one thing at a time, and things to start are buttons that
// do what their cards did.

import { describe, expect, it } from 'vitest';
import { reveal } from './more.js';
import { tidyToday } from './today-tidy.js';

const $ = (sel: string) => document.querySelector<HTMLElement>(sel);
const tick = () => new Promise((r) => setTimeout(r, 0));
const names = () => [...document.querySelectorAll<HTMLElement>('.more-part')].filter((d) => !d.hidden).map((d) => d.querySelector('summary')!.textContent);

function page({ left = '', right = '', land = true } = {}) {
  document.body.innerHTML = `<main id="app"><div class="cols${land ? ' has-hero' : ''}"><div class="col"><section class="panel" id="dayCard"></section>${left}</div><div class="col">${right}</div></div></main>`;
  tidyToday(document.getElementById('app')!);
}
const todo = (rows: string) => `<section class="panel" id="todoCard"><ul>${rows}</ul></section>`;
const ROW = '<li class="qrow">Pay rent</li>';
const work = (rows: string) => `<div id="todo">${rows}</div>`;
const WORKOUT = '<section class="panel quest">Push day</section>';

describe('Today, only what has something in it', () => {
  it('keeps the day and the workout on the page, and the rest by name under More, the to-dos too: the list above says them', () => {
    page({
      left: '<section class="panel" id="sysmsg"></section><section class="panel" id="everydayCard"><ul><li class="money-row"></li><li class="money-row"></li></ul></section><div id="mealsCard"></div>',
      right: `<div id="needsCard"></div>${work(WORKOUT)}${todo(ROW)}`,
    });
    expect([...$('.cols')!.querySelectorAll('.panel')].map((p) => p.id)).toEqual(['dayCard', '']);
    expect($('.cols #todo .quest')).not.toBeNull();
    // Empty ones (meals, needs you) aren't named at all; one with things in it says how many.
    expect(names()).toEqual(['To do1', 'Money and groceries2', 'From Arise']);
    expect(($('.more-box') as HTMLDetailsElement).open).toBe(false);
  });

  it('brings a card onto the page when it gets something, and gives the day the whole width until then', async () => {
    page({ right: work('') });
    expect($('.more-box #todo')).not.toBeNull();
    expect($('.cols')!.classList.contains('one')).toBe(true);
    $('#todo')!.outerHTML = work(WORKOUT); // its module draws it again
    await tick();
    expect($('.cols #todo .quest')).not.toBeNull();
    expect(names()).toEqual([]);
    expect($('.cols')!.classList.contains('one')).toBe(false);
  });

  it('says one thing from Arise at a time, also when it fills in later, and not the next one after it is put away', async () => {
    page({ left: '<div id="lifeRecap"></div><div id="peopleToday" class="panel"></div>' });
    expect($('.cols #peopleToday')).not.toBeNull();
    $('#lifeRecap')!.innerHTML = '<section class="panel">Yesterday</section>';
    await tick();
    expect($('.cols #lifeRecap')).toBeNull();
    expect(names()).toEqual(['From Arise']);
    $('#peopleToday')!.hidden = true;
    $('#peopleToday')!.innerHTML = '';
    await tick();
    expect($('.cols #lifeRecap')).toBeNull();
  });

  it('keeps what Arise says under one name, each with its own title', () => {
    page({ left: '<section class="panel" id="sysmsg"><div class="panel-title">From your coach</div></section><div id="askCard"><section class="panel">A quick one</section></div><div id="reviewCard"><section class="panel">Your week</section></div>' });
    expect($('.cols #reviewCard')).not.toBeNull();
    expect(names()).toEqual(['From Arise']);
    const box = $('[data-part="arise"] .more-in')!;
    expect(box.classList.contains('many')).toBe(true);
    expect([...box.children].map((c) => c.id)).toEqual(['sysmsg', 'askCard']);
  });

  it('leaves meals under More when a pinned tracker goes onto the page', () => {
    page({ left: '<div id="mealsCard"><section class="panel">Lunch</section></div><section class="panel" id="trackersCard"><ul class="tk-today"></ul></section>' });
    expect($('.cols #trackersCard')).not.toBeNull();
    expect($('.cols #mealsCard')).toBeNull();
    expect(names()).toEqual(['Trackers and meals']);
  });

  it('gathers what nobody started into buttons that do the same', () => {
    page({
      left: '<section class="panel invite" data-invite="Make a tracker" id="trackersCard"><button data-act="tk-new" data-v="x" id="tkGo">Make a tracker</button><button data-act="tk-hint-off">Not now</button></section>',
      right: '<div id="todo"><section class="panel invite" data-invite="Set a goal"><button data-act="new-goal">Choose</button></section></div>',
    });
    const buttons = [...document.querySelectorAll<HTMLElement>('.more-start button')];
    expect(buttons.map((b) => [b.textContent, b.dataset.act, b.dataset.v ?? null, b.id])).toEqual([
      ['Make a tracker', 'tk-new', 'x', ''],
      ['Set a goal', 'new-goal', null, ''],
    ]);
    expect($('.cols .invite')).toBeNull();
    expect(names()).toEqual([]);
  });

  it('opens the way to a card a button elsewhere goes to', () => {
    page({ right: todo('') });
    reveal($('#todoCard'));
    expect(($('.more-box') as HTMLDetailsElement).open).toBe(true);
    expect(($('[data-part="todos"]') as HTMLDetailsElement).open).toBe(true);
  });

  it('leaves Today alone without the land', () => {
    page({ left: '<section class="panel" id="sysmsg"></section>', land: false });
    expect($('.more-box')).toBeNull();
    expect($('.cols #sysmsg')).not.toBeNull();
  });
});

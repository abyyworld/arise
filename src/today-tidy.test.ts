// @vitest-environment jsdom
// Today under the land (today-tidy.js): offers nobody has started wait in one "If you like" line,
// whose buttons do what the cards' buttons did; the cards stay in the page, hidden.

import { describe, expect, it } from 'vitest';
import { tidyToday } from './today-tidy.js';

describe('the If you like line on Today', () => {
  it('gathers the offers into one line of buttons that do the same', () => {
    document.body.innerHTML = `<main id="app"><div class="cols has-hero">
      <div class="col"><section class="panel invite" data-invite="Make a tracker" id="trackersCard"><p>Track anything.</p><button data-act="tk-new" data-v="x" id="tkGo">Make a tracker</button><button data-act="tk-hint-off">Not now</button></section></div>
      <div class="col"><section class="panel invite" data-invite="Set a goal"><button data-act="new-goal">Choose</button></section><section class="panel" id="todoCard"></section></div>
    </div></main>`;
    tidyToday(document.getElementById('app')!);
    const line = document.querySelector('.cols > .col:last-child > .also-line')!;
    expect(line.textContent!.replace(/\s+/g, ' ').trim()).toBe('If you like: Make a tracker Set a goal');
    const buttons = [...line.querySelectorAll('button')];
    expect(buttons.map((b) => [b.dataset.act, b.dataset.v ?? null])).toEqual([
      ['tk-new', 'x'],
      ['new-goal', null],
    ]);
    expect(buttons[0].id).toBe(''); // no second element with the card's id
    expect([...document.querySelectorAll<HTMLElement>('.invite')].every((c) => c.hidden)).toBe(true);
    expect(document.getElementById('todoCard')!.hidden).toBe(false);
  });

  it('leaves Today alone without the land (two columns under it)', () => {
    document.body.innerHTML = `<main id="app"><div class="cols"><div class="col"><section class="panel invite" data-invite="Set a goal"><button data-act="new-goal">Choose</button></section></div></div></main>`;
    tidyToday(document.getElementById('app')!);
    expect(document.querySelector('.also-line')).toBeNull();
    expect((document.querySelector('.invite') as HTMLElement).hidden).toBe(false);
  });
});

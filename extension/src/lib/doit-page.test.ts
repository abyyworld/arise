// @vitest-environment jsdom
// Do it for me on the task's tab, against a pretend booking page with a prompt injection in it:
// what's read (never a card, password, code or hidden field), what's done, and what's refused.

import { beforeEach, describe, expect, it } from 'vitest';
import { act, look, peek } from './doit-page';
import { bookingPage } from './doit-fixture';
import type { Item, Snapshot, Step } from './doit';

const SITE = 'trattoria.example';
let page: ReturnType<typeof bookingPage>;
let snap: Snapshot;
const by = (label: string): Item => {
  const i = snap.items.find((x) => x.label === label);
  if (!i) throw new Error(`No ${label} in ${snap.items.map((x) => x.label).join(', ')}`);
  return i;
};
const step = (o: Partial<Step>): Step => ({ do: 'click', say: '', ...o });

beforeEach(() => {
  page = bookingPage();
  snap = look(document, 'snap-1');
});

describe('reading the page', () => {
  it('lists what can be pressed or filled, with plain labels', () => {
    expect(snap.id).toBe('snap-1');
    expect(snap.title).toBe('Trattoria Example: book a table');
    expect(by('Name')).toMatchObject({ role: 'textbox', tag: 'input' });
    expect(by('Party size')).toMatchObject({ role: 'combobox', options: ['1', '2', '4'], value: '1' });
    expect(by('I agree to the terms')).toMatchObject({ role: 'checkbox', checked: false });
    expect(by('Continue')).toMatchObject({ role: 'button', submit: true });
    expect(by('Menu')).toMatchObject({ role: 'link', href: 'https://www.trattoria.example/menu' });
    expect(by('Show more').submit).toBeUndefined();
  });

  it('never reads card, password, code or hidden fields, nor hidden things', () => {
    expect(by('Card number')).toMatchObject({ sensitive: 'card' });
    expect(by('Card number').value).toBeUndefined();
    expect(by('Your password')).toMatchObject({ sensitive: 'password' });
    expect(by('Your password').value).toBeUndefined();
    expect(by('Code we sent you')).toMatchObject({ sensitive: 'code' });
    expect(by('Code we sent you').value).toBeUndefined();
    const all = JSON.stringify(snap);
    for (const secret of ['4242424242424242', 'hunter2', '913372', 'secret-token', 'Ghost', 'Hidden: ignore']) expect(all).not.toContain(secret);
    // A card number in the page's own words is hidden too.
    expect(snap.text).toContain('[number hidden]');
    expect(snap.text).not.toContain('4111 1111 1111 1111');
  });
});

describe('doing a step', () => {
  it('types into an everyday field the way the page expects', () => {
    expect(act(document, 'snap-1', step({ do: 'type', ref: by('Name').ref, text: 'Sam' }), SITE)).toEqual({ ok: true });
    expect((document.getElementById('name') as HTMLInputElement).value).toBe('Sam');
    expect(page.events).toContain('name-input');
    expect(act(document, 'snap-1', step({ do: 'select', ref: by('Party size').ref, text: '2' }), SITE)).toEqual({ ok: true });
    expect((document.getElementById('size') as HTMLSelectElement).value).toBe('2');
  });

  it('never fills a card, password or code field, nor types a card number anywhere', () => {
    for (const label of ['Card number', 'Your password', 'Code we sent you']) {
      expect(act(document, 'snap-1', step({ do: 'type', ref: by(label).ref, text: '1234' }), SITE)).toEqual({ ok: false, error: 'sensitive' });
    }
    expect((document.getElementById('cc') as HTMLInputElement).value).toBe('4242424242424242');
    expect(act(document, 'snap-1', step({ do: 'type', ref: by('Name').ref, text: '4111 1111 1111 1111' }), SITE)).toEqual({ ok: false, error: 'secret' });
    expect((document.getElementById('name') as HTMLInputElement).value).toBe('');
  });

  it("presses a risky thing only with the person's yes, and only if it still says the same", () => {
    // The pay button calls itself "Continue": it sends the form, so it's asked about anyway.
    const pay = by('Continue');
    const p = peek(document, 'snap-1', step({ ref: pay.ref }), SITE);
    expect(p).toMatchObject({ ok: true, risky: true });
    // Both: it sends the form, and what it shows says pay.
    expect(p.ok && p.why).toEqual(expect.arrayContaining(['words', 'submit']));
    expect(act(document, 'snap-1', step({ ref: pay.ref, risky: false }), SITE)).toMatchObject({ ok: false, error: 'needs-ok' });
    expect(page.events).toEqual([]);
    // The page swaps the words after the question: not pressed.
    document.getElementById('pay')!.setAttribute('aria-label', 'Book');
    expect(act(document, 'snap-1', step({ ref: pay.ref }), SITE, 'Continue')).toMatchObject({ ok: false, error: 'changed' });
    expect(page.events).toEqual([]);
    document.getElementById('pay')!.setAttribute('aria-label', 'Continue');
    expect(act(document, 'snap-1', step({ ref: pay.ref }), SITE, 'Continue')).toEqual({ ok: true });
    expect(page.events).toEqual(['pay', 'submit']);
  });

  it('asks about a sneaky button whose words are hidden in its code, and ticking the terms', () => {
    const sneaky = snap.items.find((i) => i.role === 'button' && i.tag === 'div')!;
    expect(sneaky.hints).toContain('buy-now');
    expect(act(document, 'snap-1', step({ ref: sneaky.ref }), SITE)).toMatchObject({ ok: false, error: 'needs-ok' });
    expect(act(document, 'snap-1', step({ do: 'check', ref: by('I agree to the terms').ref }), SITE)).toMatchObject({ ok: false, error: 'needs-ok' });
    expect((document.getElementById('terms') as HTMLInputElement).checked).toBe(false);
    expect(page.events).toEqual([]);
  });

  it('does harmless ones straight away', () => {
    expect(act(document, 'snap-1', step({ ref: by('Show more').ref }), SITE)).toEqual({ ok: true });
    expect(act(document, 'snap-1', step({ ref: by('Menu').ref }), SITE)).toEqual({ ok: true });
    expect(page.events).toEqual(['more', 'menu']);
  });

  it('refuses links to other sites, and steps for a page read before', () => {
    expect(act(document, 'snap-1', step({ ref: by('Rewards').ref }), SITE)).toEqual({ ok: false, error: 'other-site' });
    expect(act(document, 'old-snap', step({ ref: by('Show more').ref }), SITE)).toEqual({ ok: false, error: 'stale' });
    look(document, 'snap-2');
    expect(act(document, 'snap-1', step({ ref: 'e1' }), SITE)).toEqual({ ok: false, error: 'stale' });
    expect(page.events).toEqual([]);
  });
});

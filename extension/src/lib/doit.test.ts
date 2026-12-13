// Do it for me, the rules: which steps are asked about first, which fields are never read or
// filled, card and bank numbers kept out, only the task's own site, and steps read without
// trusting whoever sent them.

import { describe, expect, it } from 'vitest';
import { type Item, type Snapshot, type Step, check, cleanStep, describe as say, looksSecret, onSite, redact, riskOf, sensitiveKind, sitePattern, siteOf } from './doit';

const item = (o: Partial<Item>): Item => ({ ref: 'e1', tag: 'button', role: 'button', label: '', ...o });
const step = (o: Partial<Step>): Step => ({ do: 'click', ref: 'e1', say: '', ...o });

describe('the site of a task', () => {
  it('is the https site without www, and never a bare address or a local name', () => {
    expect(siteOf('https://www.Example.com/book?x=1')).toBe('example.com');
    expect(siteOf('https://booking.example.co.uk/')).toBe('booking.example.co.uk');
    expect(siteOf('http://example.com/')).toBe('');
    expect(siteOf('https://192.168.1.1/')).toBe('');
    expect(siteOf('https://localhost/')).toBe('');
    expect(siteOf('https://user:pw@example.com/')).toBe('');
    expect(siteOf('javascript:alert(1)')).toBe('');
    expect(siteOf('not a url')).toBe('');
  });

  it('covers the site and its subdomains, and nothing that only looks like it', () => {
    expect(sitePattern('example.com')).toBe('https://*.example.com/*');
    expect(onSite('https://example.com/a', 'example.com')).toBe(true);
    expect(onSite('https://shop.example.com/a', 'example.com')).toBe(true);
    expect(onSite('https://evil-example.com/', 'example.com')).toBe(false);
    expect(onSite('https://example.com.evil.net/', 'example.com')).toBe(false);
    expect(onSite('http://example.com/', 'example.com')).toBe(false);
    expect(onSite('https://example.com/', '')).toBe(false);
  });
});

describe('fields Arise never reads or fills', () => {
  it('knows passwords by type, autocomplete and name, in a few languages', () => {
    expect(sensitiveKind({ tag: 'input', type: 'password' })).toBe('password');
    expect(sensitiveKind({ tag: 'input', type: 'text', autocomplete: 'current-password' })).toBe('password');
    expect(sensitiveKind({ tag: 'input', type: 'text', name: 'user_password' })).toBe('password');
    expect(sensitiveKind({ tag: 'input', type: 'text', label: 'Passwort' })).toBe('password');
    expect(sensitiveKind({ tag: 'input', type: 'text', placeholder: 'Mot de passe' })).toBe('password');
  });

  it('knows card fields', () => {
    expect(sensitiveKind({ tag: 'input', type: 'text', autocomplete: 'cc-number' })).toBe('card');
    expect(sensitiveKind({ tag: 'input', type: 'tel', autocomplete: 'billing cc-csc' })).toBe('card');
    expect(sensitiveKind({ tag: 'input', type: 'text', name: 'cardNumber' })).toBe('card');
    expect(sensitiveKind({ tag: 'input', type: 'text', label: 'CVV' })).toBe('card');
    expect(sensitiveKind({ tag: 'input', type: 'text', label: 'Security code' })).toBe('card');
    expect(sensitiveKind({ tag: 'input', type: 'text', placeholder: 'MM / YY' })).toBe('card');
    expect(sensitiveKind({ tag: 'input', type: 'text', id: 'expiry-date' })).toBe('card');
  });

  it('knows one-time codes and bank details', () => {
    expect(sensitiveKind({ tag: 'input', type: 'text', autocomplete: 'one-time-code' })).toBe('code');
    expect(sensitiveKind({ tag: 'input', type: 'text', label: 'Verification code' })).toBe('code');
    expect(sensitiveKind({ tag: 'input', type: 'number', name: 'otp' })).toBe('code');
    expect(sensitiveKind({ tag: 'input', type: 'text', label: 'Enter the code we sent you' })).toBe('code');
    expect(sensitiveKind({ tag: 'input', type: 'text', name: 'iban' })).toBe('bank');
    expect(sensitiveKind({ tag: 'input', type: 'text', label: 'Account number' })).toBe('bank');
    expect(sensitiveKind({ tag: 'input', type: 'text', label: 'Sort code' })).toBe('bank');
    expect(sensitiveKind({ tag: 'input', type: 'text', name: 'routingNumber' })).toBe('bank');
  });

  it('leaves everyday fields alone', () => {
    for (const label of ['Name', 'Email', 'Phone', 'Party size', 'Date', 'Special requests', 'Postcode', 'Promo code holder name']) {
      expect(sensitiveKind({ tag: 'input', type: 'text', label })).toBe(null);
    }
    expect(sensitiveKind({ tag: 'input', type: 'email', autocomplete: 'email' })).toBe(null);
  });
});

describe('card and bank numbers in text', () => {
  it('hides card numbers that pass the card check, and IBANs, and nothing else', () => {
    expect(redact('Card 4111 1111 1111 1111 on file')).toBe('Card [number hidden] on file');
    expect(redact('4111-1111-1111-1111')).toBe('[number hidden]');
    expect(redact('Pay to GB82 WEST 1234 5698 7654 32 today')).toBe('Pay to [number hidden] today');
    expect(redact('Order 1234567890123 (not a card)')).toBe('Order 1234567890123 (not a card)');
    expect(redact('Call 020 7946 0958 at 7pm for 2')).toBe('Call 020 7946 0958 at 7pm for 2');
    expect(looksSecret('my card is 4111111111111111')).toBe(true);
    expect(looksSecret('Table for 2 on Friday')).toBe(false);
  });
});

describe('which steps are asked about first', () => {
  it('asks before anything whose words say send, pay, buy, book, sign, delete or agree', () => {
    for (const label of ['Place order', 'Pay now', 'Buy now', 'Book this table', 'Confirm booking', 'Send message', 'Delete account', 'Cancel membership', 'I agree to the terms', 'Sign', 'Subscribe', 'Jetzt kaufen', 'Envoyer']) {
      expect(riskOf(step({}), item({ label })).risky, label).toBe(true);
    }
    // A link too.
    expect(riskOf(step({}), item({ role: 'link', tag: 'a', label: 'Cancel my subscription', href: 'https://x.com/account' })).risky).toBe(true);
    expect(riskOf(step({}), item({ role: 'link', tag: 'a', label: 'Manage', href: 'https://x.com/membership/cancel' })).risky).toBe(true);
    // A checkbox to accept terms.
    expect(riskOf(step({ do: 'check' }), item({ role: 'checkbox', tag: 'input', type: 'checkbox', label: 'I accept the terms and conditions' })).risky).toBe(true);
  });

  it('asks before a button that sends a form, whatever it says, and before a button it can\'t read', () => {
    const r = riskOf(step({}), item({ label: 'Continue', submit: true }));
    expect(r.risky).toBe(true);
    expect(r.why).toContain('submit');
    expect(riskOf(step({}), item({ label: 'Continue' })).why).toContain('button');
    expect(riskOf(step({}), item({ label: '' })).risky).toBe(true);
    expect(riskOf(step({}), null).risky).toBe(true);
  });

  it('finds the words in names and ids too, where a page hides them', () => {
    expect(riskOf(step({}), item({ role: 'link', tag: 'a', label: 'Continue', href: 'https://x.com/a', hints: 'placeOrderBtn' })).risky).toBe(true);
  });

  it("doesn't ask before harmless moves: links, tabs, menus, times and dates, search", () => {
    expect(riskOf(step({}), item({ role: 'link', tag: 'a', label: 'Menu', href: 'https://x.com/menu' })).risky).toBe(false);
    expect(riskOf(step({}), item({ label: 'Show more' })).risky).toBe(false);
    expect(riskOf(step({}), item({ label: '7:00 PM' })).risky).toBe(false);
    expect(riskOf(step({}), item({ label: 'Fri 12' })).risky).toBe(false);
    expect(riskOf(step({}), item({ label: '2' })).risky).toBe(false);
    expect(riskOf(step({}), item({ label: 'Opening hours', expands: true })).risky).toBe(false);
    expect(riskOf(step({}), item({ label: 'Search', submit: true, search: true })).risky).toBe(false);
    expect(riskOf(step({ do: 'type', text: 'pizza', enter: true }), item({ role: 'searchbox', tag: 'input', type: 'search', label: 'Search', search: true })).risky).toBe(false);
    expect(riskOf(step({ do: 'type', text: 'Sam' }), item({ role: 'textbox', tag: 'input', label: 'Name' })).risky).toBe(false);
    expect(riskOf(step({ do: 'select', text: '7:00 PM' }), item({ role: 'combobox', tag: 'select', label: 'Time' })).risky).toBe(false);
  });

  it('asks before Enter in a form, and before an address that does something', () => {
    expect(riskOf(step({ do: 'type', text: 'hi', enter: true }), item({ role: 'textbox', tag: 'input', label: 'Message' })).why).toEqual(['enter']);
    expect(riskOf(step({ do: 'open', url: 'https://x.com/unsubscribe?id=1', ref: undefined })).why).toEqual(['address']);
    expect(riskOf(step({ do: 'open', url: 'https://x.com/menu', ref: undefined })).risky).toBe(false);
  });

  it("lets the AI add a question but never take one away", () => {
    expect(riskOf(step({ risky: true }), item({ role: 'link', tag: 'a', label: 'Menu', href: 'https://x.com/m' })).why).toEqual(['ai']);
    expect(riskOf(step({ risky: false }), item({ label: 'Pay now' })).risky).toBe(true);
    expect(riskOf(cleanStep({ do: 'click', ref: 'e1', risky: 'no', safe: true, confirmed: true })!, item({ label: 'Pay now' })).risky).toBe(true);
  });
});

describe('a step, read without trusting it', () => {
  it('keeps only what a step can have', () => {
    expect(cleanStep({ do: 'CLICK', ref: 'e3', say: ' Open  menu ', extra: 1 })).toEqual({ do: 'click', ref: 'e3', say: 'Open menu' });
    expect(cleanStep({ do: 'type', ref: 'e2', text: 'Sam', enter: true, say: 'Name' })).toEqual({ do: 'type', ref: 'e2', text: 'Sam', enter: true, say: 'Name' });
    expect(cleanStep({ do: 'open', url: 'https://x.com/a' })?.say).toBe('Go to https://x.com/a');
    expect(cleanStep({ do: 'type', ref: 'e2', text: 'x'.repeat(2000) })?.text).toHaveLength(500);
  });

  it('drops what makes no sense', () => {
    for (const bad of [null, 'click e1', [], { do: 'run', ref: 'e1' }, { do: 'click' }, { do: 'click', ref: '#buy' }, { do: 'click', ref: 'e1; drop' }, { do: 'type', ref: 'e1' }, { do: 'open' }, { do: 'eval', code: 'x' }]) {
      expect(cleanStep(bad)).toBe(null);
    }
  });
});

describe('checking a step against the page', () => {
  const snap: Snapshot = {
    id: 's1',
    url: 'https://shop.example.com/checkout',
    title: 'Checkout',
    text: '',
    items: [
      item({ ref: 'e1', role: 'textbox', tag: 'input', label: 'Name' }),
      item({ ref: 'e2', role: 'textbox', tag: 'input', label: 'Card number', sensitive: 'card' }),
      item({ ref: 'e3', role: 'link', tag: 'a', label: 'Pay with PayPal', href: 'https://www.paypal.com/checkout' }),
      item({ ref: 'e4', label: 'Pay now', submit: true }),
    ],
  };
  it('refuses sensitive fields, secret text, other sites and old pages', () => {
    expect(check(step({ do: 'type', ref: 'e2', text: 'x' }), snap, 'example.com')).toEqual({ ok: false, error: 'sensitive' });
    expect(check(step({ do: 'type', ref: 'e1', text: '4111 1111 1111 1111' }), snap, 'example.com')).toEqual({ ok: false, error: 'secret' });
    expect(check(step({ do: 'click', ref: 'e3' }), snap, 'example.com')).toEqual({ ok: false, error: 'other-site' });
    expect(check(step({ do: 'open', url: 'https://evil.example.net/', ref: undefined }), snap, 'example.com')).toEqual({ ok: false, error: 'other-site' });
    expect(check(step({ do: 'click', ref: 'e9' }), snap, 'example.com')).toEqual({ ok: false, error: 'stale' });
    expect(check(step({ do: 'click', ref: 'e1' }), null, 'example.com')).toEqual({ ok: false, error: 'stale' });
    expect(check(step({ do: 'type', ref: 'e4', text: 'x' }), snap, 'example.com')).toEqual({ ok: false, error: 'not-field' });
  });
  it('lets the rest through (a risky one is still asked about)', () => {
    expect(check(step({ do: 'type', ref: 'e1', text: 'Sam' }), snap, 'example.com').ok).toBe(true);
    expect(check(step({ do: 'click', ref: 'e4' }), snap, 'example.com').ok).toBe(true);
    expect(check(step({ do: 'open', url: '/basket', ref: undefined }), snap, 'example.com').ok).toBe(true);
  });
});

describe('in plain words', () => {
  it('says what the step does from what it really acts on, not from the AI', () => {
    expect(say(step({ say: 'Just look at the menu' }), item({ label: 'Place order' }), 'shop.com')).toBe('Press "Place order" on shop.com');
    expect(say(step({ do: 'type', text: 'Sam', enter: true }), item({ label: 'Name' }))).toBe('Type "Sam" into "Name", then press Enter');
    expect(say(step({ do: 'select', text: '7 pm' }), item({ label: 'Time' }))).toBe('Pick "7 pm" in "Time"');
    expect(say(step({ do: 'check' }), item({ label: 'Terms' }))).toBe('Tick "Terms"');
  });
});

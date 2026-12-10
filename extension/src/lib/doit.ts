// Do it for me: the rules, shared by the extension and Arise. Pure, no browser API here.
//
// The person asks Arise to do a task on one website. Arise reads the page in a tab of their own
// browser (doit-page.ts), the AI they picked plans the next few steps (src/lib/do-it.ts), and the
// extension runs them one at a time (doit-run.ts). This file says what a step is, which steps
// must be asked about first, which fields are never read or filled, and how a step reads in
// plain words.
//
// The safety rules live here and in the extension, never in the AI's hands:
// - A step that might send, submit, pay, buy, book, sign, delete or agree to something is asked
//   about every time, in the extension's own window, from what the page's element really is. The
//   AI's own `risky` flag can only add a question, never take one away. No setting turns it off.
// - Password, card, one-time code and bank fields are never read and never filled. Text that
//   looks like a card number or a bank account number is never typed and never sent to the AI.
// - Only the task's own site: no step opens or follows a link to another one.

export const DOIT_NS = 'arise-doit/1'; // the extension's own pages and the tab's script
export const MAX_TASK = 600;
export const MAX_STEPS = 5; // in one plan, before the page is read again
export const MAX_ROUNDS = 20; // plans in one task
export const MAX_ITEMS = 150; // things to press or fill, read from one page
export const MAX_TEXT = 6000; // the page's own words, read from one page
export const MAX_LABEL = 100;
export const MAX_TYPE = 500; // what one step types

export type Action = 'click' | 'type' | 'select' | 'check' | 'uncheck' | 'open' | 'scroll' | 'you' | 'done';
const ACTIONS: readonly Action[] = ['click', 'type', 'select', 'check', 'uncheck', 'open', 'scroll', 'you', 'done'];
// Steps that act on one thing on the page, by its ref.
const ON_ITEM: readonly Action[] = ['click', 'type', 'select', 'check', 'uncheck'];

export interface Step {
  do: Action;
  ref?: string; // a thing on the page as it was read: e1, e2...
  text?: string; // type: what to type; select: the option to pick
  url?: string; // open: an address on the task's own site
  enter?: boolean; // type: press Enter after
  say: string; // what this step does, in plain words (the AI's)
  risky?: boolean; // the AI thinks it needs asking (only ever adds a question)
}

export type Sensitive = 'password' | 'card' | 'code' | 'bank';

// A thing on the page that can be pressed or filled, as read (doit-page.ts).
export interface Item {
  ref: string;
  tag: string; // a, button, input, select, textarea, or the tag of something else that acts like a button
  role: string; // link, button, textbox, checkbox, radio, combobox, tab, option, menuitem, searchbox
  type?: string; // an input's type
  label: string; // what it says
  value?: string; // a field's value now (never for a sensitive one)
  checked?: boolean;
  options?: string[]; // a list's choices
  href?: string; // a link's address
  submit?: boolean; // pressing it sends a form
  search?: boolean; // in a search form, or a search box
  expands?: boolean; // shows or hides more (aria-expanded), or a tab
  sensitive?: Sensitive;
  hints?: string; // name, id, title, the form's address: only for the checks here, never to the AI
}

export interface Snapshot {
  id: string; // a new one each time the page is read; a step for an old one is refused
  url: string;
  title: string;
  text: string; // the page's own words, cut short, with card and bank numbers hidden
  items: Item[];
}

// ---------- the site of the task

// The site's address without "www.": the task may move around it and its subdomains, no further.
export function siteOf(url: string): string {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || !u.hostname || u.username || u.password) return '';
    const host = u.hostname.toLowerCase().replace(/\.$/, '');
    if (/^[\d.]+$/.test(host) || host.includes(':') || !host.includes('.')) return ''; // no bare IPs or local names
    return host.replace(/^www\./, '');
  } catch {
    return '';
  }
}

// What the extension asks the browser for: this site and its subdomains, nothing else.
export const sitePattern = (site: string) => `https://*.${site}/*`;

export function onSite(url: string, site: string): boolean {
  if (!site) return false;
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase().replace(/\.$/, '');
    return host === site || host.endsWith(`.${site}`);
  } catch {
    return false;
  }
}

// ---------- fields that are never read or filled

export interface FieldInfo {
  tag: string;
  type?: string;
  autocomplete?: string;
  name?: string;
  id?: string;
  label?: string;
  placeholder?: string;
  inputmode?: string;
}

const AUTOCOMPLETE: [RegExp, Sensitive][] = [
  [/\b(current-password|new-password)\b/, 'password'],
  [/\bcc-(number|csc|exp|exp-month|exp-year|name|type)\b/, 'card'],
  [/\bone-time-code\b/, 'code'],
  [/\b(transaction-amount)\b/, 'card'],
];
// By its name, id, label or hint text. Bank first: "account number" isn't a card.
const WORDS: [RegExp, Sensitive][] = [
  [/\b(iban|bic|swift|routing|sort[\s_-]?code|account[\s_-]?(number|no|nr)|acct|bank[\s_-]?(account|details|number)|kontonummer|bankleitzahl|blz)\b/i, 'bank'],
  [/(card[\s_-]?(number|no|nr|num)|cardnumber|credit[\s_-]?card|debit[\s_-]?card|\bcc[\s_-]?(num|number|no)\b|\bccnum|\bcvc|\bcvv|\bcsc\b|\bcid\b|security[\s_-]?code|expiry|expiration|exp[\s_-]?(date|month|year)|\bmm\s*\/\s*yy\b|kartennummer|num[eé]ro de carte|n[uú]mero de tarjeta)/i, 'card'],
  [/(\botp\b|one[\s_-]?time|verification[\s_-]?code|verify[\s_-]?code|confirmation[\s_-]?code|security[\s_-]?token|\b2fa\b|\bmfa\b|two[\s_-]?factor|auth(entication)?[\s_-]?code|sms[\s_-]?code|\btotp\b|passcode|\bpin\b|\bpin[\s_-]?code|code from|code we sent|bestätigungscode|code de (vérification|confirmation))/i, 'code'],
  [/(password|passwort|passwd|\bpwd\b|mot de passe|contraseña|senha|wachtwoord|kennwort|secret answer)/i, 'password'],
];

// Why this field must be left to the person, or null when Arise may fill it.
export function sensitiveKind(f: FieldInfo): Sensitive | null {
  const tag = (f.tag || '').toLowerCase();
  const type = (f.type || '').toLowerCase();
  if (tag === 'input' && type === 'password') return 'password';
  const ac = (f.autocomplete || '').toLowerCase();
  for (const [re, kind] of AUTOCOMPLETE) if (re.test(ac)) return kind;
  const words = [f.name, f.id, f.label, f.placeholder].filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g, '$1 $2');
  for (const [re, kind] of WORDS) if (re.test(words)) return kind;
  return null;
}

export const SENSITIVE_WORDS: Record<Sensitive, string> = {
  password: 'a password',
  card: 'card details',
  code: 'a one-time code',
  bank: 'bank details',
};

// ---------- card and bank numbers in text

function luhn(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = digits.charCodeAt(digits.length - 1 - i) - 48;
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

function ibanOk(s: string): boolean {
  const v = s.replace(/\s+/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(v)) return false;
  const moved = v.slice(4) + v.slice(0, 4);
  let rest = 0;
  for (const ch of moved) {
    const n = ch >= 'A' ? String(ch.charCodeAt(0) - 55) : ch;
    for (const c of n) rest = (rest * 10 + (c.charCodeAt(0) - 48)) % 97;
  }
  return rest === 1;
}

const CARDISH = /(?<![\d])(?:\d[ -]?){12,18}\d(?![\d])/g;
// In groups of 4, spaced or not, with a short group last (as banks print them).
const IBANISH = /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,3})?\b/gi;

// Card numbers (13 to 19 digits that pass the card check) and IBANs, hidden.
export function redact(text: string): string {
  return String(text ?? '')
    .replace(CARDISH, (m) => {
      const d = m.replace(/\D/g, '');
      return d.length >= 13 && d.length <= 19 && luhn(d) ? '[number hidden]' : m;
    })
    .replace(IBANISH, (m) => (ibanOk(m) ? '[number hidden]' : m));
}

// Text Arise must never type or send: it has a card number or a bank account number in it.
export const looksSecret = (text: string) => redact(text) !== String(text ?? '');

// ---------- which steps are asked about first

// Words that mean the step might send, submit, pay, buy, book, sign, delete or agree to something.
// English and a few common others. A button with none of these that isn't plainly harmless is
// asked about too (RISKY_BUTTON), so a missing word only matters for links.
const RISKY_WORDS =
  /\b(send|sent|submit|pay|payment|paying|buy|purchase|order|orders|checkout|check out|book|booking|reserve|reservation|confirm|confirmation|sign|signature|e-?sign|delete|remove|erase|discard|cancel|cancellation|terminate|unsubscribe|subscribe|subscription|agree|accept|consent|terms|transfer|donate|donation|post|publish|share|apply|register|signup|sign up|enrol|enroll|upgrade|downgrade|renew|place|complete|finish|finali[sz]e|save|authori[sz]e|approve|deactivate|close account|withdraw|bid|redeem|invite|reply|join|trial|request|checkin|check in|kaufen|bestellen|bezahlen|zahlen|senden|absenden|löschen|kündigen|buchen|bestätigen|acheter|payer|envoyer|commander|supprimer|réserver|confirmer|résilier|comprar|pagar|enviar|reservar|eliminar|borrar|confirmar|cancelar|acquista|paga|invia|prenota|elimina|conferma)\b/i;

// Labels of buttons that only show, hide or move around the page.
const SAFE_LABEL =
  /^(show|hide|see|view|more|less|open|close|expand|collapse|menu|back|previous|prev|next page|filter|filters|sort|sort by|search|find|details|more details|info|help|zoom in|zoom out|load more|show more|see more|read more|see all|view all|show all|more options|today|tomorrow|yesterday|[+\-−×‹›<>«»←→]|\d{1,3}|\d{1,2}([:.]\d{2})?\s*(am|pm|a\.m\.|p\.m\.)?|(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?(\s+\d{1,2})?|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(\s+\d{1,4})?|\d{1,2}\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?|(next|previous|prev)\s+(month|week|day|year))$/i;

// Things that never send anything by being pressed, unless their words say otherwise.
const QUIET_ROLES = new Set(['link', 'tab', 'option', 'checkbox', 'radio', 'combobox', 'textbox', 'searchbox', 'menuitem', 'switch']);

export type Why = 'words' | 'submit' | 'enter' | 'button' | 'ai' | 'address';

export const WHY_WORDS: Record<Why, string> = {
  words: 'Its words say it might send, pay, buy, book, sign, delete or agree to something.',
  submit: 'It sends a form.',
  enter: 'Pressing Enter sends the form.',
  button: "Arise can't tell for sure what this button does.",
  ai: 'The AI planning the steps marked it as one to check with you.',
  address: 'The address looks like it does something, like cancel or confirm.',
};

export interface Risk {
  risky: boolean;
  why: Why[];
}

const spaced = (s: string) =>
  String(s || '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_\-/.?=&#+%]+/g, ' ');

function urlWords(url: string): string {
  try {
    const u = new URL(url);
    return spaced(decodeURIComponent(u.pathname + ' ' + u.search));
  } catch {
    return spaced(url);
  }
}

// Whether a step must be asked about first, worked out from the step and what its thing on the
// page really is. Never from the page's own claims about itself, nor the AI's claim that it's fine.
export function riskOf(step: Step, item?: Item | null): Risk {
  const why = new Set<Why>();
  if (step.risky === true) why.add('ai');
  const words = (s: string | undefined) => !!s && RISKY_WORDS.test(spaced(s));
  if (step.do === 'open') {
    if (step.url && words(urlWords(step.url))) why.add('address');
  } else if (step.do === 'click' || step.do === 'check' || step.do === 'select') {
    if (!item) why.add('button');
    else {
      if (words(item.label) || words(item.hints) || (item.href && words(urlWords(item.href)))) why.add('words');
      if (step.do === 'select' && words(step.text)) why.add('words');
      if (step.do === 'click') {
        if (item.submit && !item.search) why.add('submit');
        const quiet = QUIET_ROLES.has(item.role) || item.expands;
        if (!quiet && !item.search && !SAFE_LABEL.test(item.label.trim())) why.add('button');
      }
    }
  } else if (step.do === 'type') {
    if (step.enter && !(item?.search || item?.role === 'searchbox' || item?.type === 'search')) why.add('enter');
  }
  return { risky: why.size > 0, why: [...why] };
}

// ---------- checking a step

export type Refusal = 'bad' | 'stale' | 'sensitive' | 'secret' | 'other-site' | 'not-field';

export const REFUSAL_WORDS: Record<Refusal, string> = {
  bad: "That step didn't make sense, so Arise skipped it.",
  stale: 'The page changed, so Arise reads it again.',
  sensitive: 'That field is for a password, card, code or bank details. Arise never fills those: you do.',
  secret: 'That looks like a card or bank number. Arise never types those: you do.',
  'other-site': 'That goes to another site. Arise only works on the site you started on.',
  'not-field': "That isn't something Arise can type into.",
};

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

// A step as the AI or Arise's page sent it, made safe to look at: anything else is dropped.
export function cleanStep(x: unknown): Step | null {
  const s = x as Record<string, unknown>;
  if (!s || typeof s !== 'object' || Array.isArray(s)) return null;
  const act = typeof s.do === 'string' ? (s.do.toLowerCase().trim() as Action) : null;
  if (!act || !ACTIONS.includes(act)) return null;
  const say = str(s.say, 200);
  const out: Step = { do: act, say };
  if (ON_ITEM.includes(act)) {
    const ref = str(s.ref, 12);
    if (!/^e\d{1,4}$/.test(ref)) return null;
    out.ref = ref;
  }
  if (act === 'type' || act === 'select') {
    if (typeof s.text !== 'string') return null;
    out.text = s.text.slice(0, MAX_TYPE);
  }
  if (act === 'type' && s.enter === true) out.enter = true;
  if (act === 'open') {
    const url = str(s.url, 2000);
    if (!url) return null;
    out.url = url;
  }
  if (s.risky === true) out.risky = true;
  if (!out.say) out.say = describe(out);
  return out;
}

// Whether the extension may run this step on this page (it still asks first if it's risky).
export function check(step: Step, snap: Snapshot | null, site: string): { ok: true; item?: Item } | { ok: false; error: Refusal } {
  if (step.do === 'you' || step.do === 'done' || step.do === 'scroll') return { ok: true };
  if (step.do === 'open') {
    let url: URL;
    try {
      url = new URL(step.url || '', snap?.url || undefined);
    } catch {
      return { ok: false, error: 'bad' };
    }
    return onSite(url.href, site) ? { ok: true } : { ok: false, error: 'other-site' };
  }
  if (!snap) return { ok: false, error: 'stale' };
  const item = snap.items.find((i) => i.ref === step.ref);
  if (!item) return { ok: false, error: 'stale' };
  if (item.sensitive) return { ok: false, error: 'sensitive' };
  if (step.do === 'type') {
    if (!['textbox', 'searchbox', 'combobox'].includes(item.role)) return { ok: false, error: 'not-field' };
    if (looksSecret(step.text || '')) return { ok: false, error: 'secret' };
  }
  if (step.do === 'select' && looksSecret(step.text || '')) return { ok: false, error: 'secret' };
  if (step.do === 'click' && item.href && /^https?:/i.test(item.href) && !onSite(item.href, site)) return { ok: false, error: 'other-site' };
  return { ok: true, item };
}

// ---------- in plain words

const q = (s: string | undefined) => `"${str(s, 80) || 'it'}"`;

// What the step does, from what it really acts on: the confirm window shows this first.
export function describe(step: Step, item?: Item | null, site = ''): string {
  const where = site ? ` on ${site}` : '';
  const what = item ? q(item.label || item.role) : step.ref ? `item ${step.ref}` : 'it';
  switch (step.do) {
    case 'click':
      return `Press ${what}${where}`;
    case 'type':
      return `Type ${q(step.text)} into ${what}${step.enter ? ', then press Enter' : ''}`;
    case 'select':
      return `Pick ${q(step.text)} in ${what}`;
    case 'check':
      return `Tick ${what}`;
    case 'uncheck':
      return `Untick ${what}`;
    case 'open':
      return `Go to ${str(step.url, 160)}`;
    case 'scroll':
      return 'Scroll down the page';
    case 'you':
      return step.say || 'Your turn: do this part yourself';
    case 'done':
      return 'Done';
  }
}

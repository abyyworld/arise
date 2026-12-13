// Do it for me, on the task's tab: reads the page into a short list of things to press or fill
// (with refs e1, e2...) and the page's own words, and does one step at a time. Put there by the
// extension only while a task runs, only on the task's site (doit-run.ts).
//
// Never read: the value of a password, card, one-time code or bank field (doit.ts sensitiveKind),
// hidden inputs, and anything in frames (card forms usually live in one). Never filled: those
// fields, and text that looks like a card or bank number. A risky step runs only with `sure`, the
// words of the thing the person said yes to, and only if the thing still says exactly that, so
// the page can't swap the button between the question and the press.

import { type Item, type Snapshot, type Step, MAX_ITEMS, MAX_LABEL, MAX_TEXT, check, redact, riskOf, sensitiveKind } from './doit';

const PICK =
  'a[href], button, input, select, textarea, summary, [role="button"], [role="link"], [role="checkbox"], [role="radio"], [role="tab"], [role="option"], [role="menuitem"], [role="switch"], [role="combobox"], [role="textbox"], [role="searchbox"], [contenteditable="true"], [onclick]';
// (A text box's words are its value: never read as the page's words.)
const SKIP_TEXT = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'IFRAME', 'OBJECT', 'CANVAS', 'TEXTAREA']);
const TEXT_INPUTS = new Set(['', 'text', 'email', 'tel', 'search', 'url', 'number', 'date', 'time', 'datetime-local', 'month', 'week']);

const clip = (s: string | null | undefined, n = MAX_LABEL) => (s || '').replace(/\s+/g, ' ').trim().slice(0, n);

function hidden(el: Element): boolean {
  for (let e: Element | null = el; e; e = e.parentElement) {
    if ((e as HTMLElement).hidden || e.getAttribute('aria-hidden') === 'true' || e.hasAttribute('inert')) return true;
    const st = e.ownerDocument.defaultView?.getComputedStyle?.(e);
    if (st && (st.display === 'none' || st.visibility === 'hidden')) return true;
  }
  return false;
}

function textOf(el: Element | null): string {
  if (!el) return '';
  let out = '';
  const walk = (n: Node) => {
    if (n.nodeType === 3) out += n.nodeValue + ' ';
    else if (n.nodeType === 1) {
      const e = n as Element;
      if (SKIP_TEXT.has(e.tagName.toUpperCase()) || (e as HTMLElement).hidden || e.getAttribute('aria-hidden') === 'true') return;
      const st = e.ownerDocument.defaultView?.getComputedStyle?.(e);
      if (st && (st.display === 'none' || st.visibility === 'hidden')) return;
      if (e.tagName === 'IMG') out += (e.getAttribute('alt') || '') + ' ';
      for (const c of Array.from(e.childNodes)) walk(c);
    }
  };
  walk(el);
  return clip(out, 10_000);
}

function labelFor(el: Element): string {
  const doc = el.ownerDocument;
  const aria = el.getAttribute('aria-label');
  if (aria) return clip(aria);
  const by = el.getAttribute('aria-labelledby');
  if (by) {
    const t = by
      .split(/\s+/)
      .map((id) => textOf(doc.getElementById(id)))
      .join(' ');
    if (t.trim()) return clip(t);
  }
  const id = el.getAttribute('id');
  if (id) {
    const l = Array.from(doc.querySelectorAll('label')).find((x) => x.htmlFor === id);
    if (l) return clip(textOf(l));
  }
  const wrap = el.closest('label');
  if (wrap) return clip(textOf(wrap));
  const tag = el.tagName.toLowerCase();
  if (tag === 'input') {
    const type = (el.getAttribute('type') || '').toLowerCase();
    if (['submit', 'button', 'reset'].includes(type)) return clip((el as HTMLInputElement).value || type);
    if (type === 'image') return clip(el.getAttribute('alt') || 'submit');
  }
  if (tag !== 'input' && tag !== 'select' && tag !== 'textarea') {
    const t = textOf(el);
    if (t) return clip(t);
  }
  return clip(el.getAttribute('title') || el.getAttribute('placeholder') || el.getAttribute('name') || '');
}

function roleOf(el: Element): string {
  const r = (el.getAttribute('role') || '').toLowerCase();
  const tag = el.tagName.toLowerCase();
  if (r) return r === 'link' && !realHref(el) ? 'button' : r;
  if (tag === 'a') return realHref(el) ? 'link' : 'button';
  if (tag === 'select') return 'combobox';
  if (tag === 'textarea') return 'textbox';
  if (el.getAttribute('contenteditable') === 'true') return 'textbox';
  if (tag === 'input') {
    const type = (el.getAttribute('type') || '').toLowerCase();
    if (type === 'checkbox') return 'checkbox';
    if (type === 'radio') return 'radio';
    if (type === 'search') return 'searchbox';
    if (['submit', 'button', 'reset', 'image'].includes(type)) return 'button';
    return 'textbox';
  }
  return 'button';
}

// A link that goes somewhere, not one that only runs the page's script.
function realHref(el: Element): string {
  const h = el.getAttribute('href') || '';
  if (!h || h.startsWith('#') || /^\s*javascript:/i.test(h)) return '';
  try {
    return new URL(h, el.ownerDocument.baseURI).href;
  } catch {
    return '';
  }
}

function inSearchForm(el: Element): boolean {
  const form = (el as HTMLInputElement).form || el.closest('form');
  if (el.closest('[role="search"]')) return true;
  if (!form) return false;
  if (form.getAttribute('role') === 'search') return true;
  const fields = Array.from(form.querySelectorAll('input, textarea, select')).filter((f) => !['hidden', 'submit', 'button', 'image', 'reset'].includes((f.getAttribute('type') || '').toLowerCase()));
  return fields.length === 1 && (/^(q|query|search|s|keywords?)$/i.test(fields[0].getAttribute('name') || '') || (fields[0].getAttribute('type') || '').toLowerCase() === 'search');
}

function submits(el: Element): boolean {
  const tag = el.tagName.toLowerCase();
  const type = (el.getAttribute('type') || '').toLowerCase();
  const form = (el as HTMLButtonElement).form || el.closest('form');
  if (tag === 'button') return !!form && (type === '' || type === 'submit');
  if (tag === 'input') return !!form && (type === 'submit' || type === 'image');
  return false;
}

// One thing on the page, as Arise and the AI see it. A sensitive field has no value here.
export function describeEl(el: Element, ref: string): Item {
  const tag = el.tagName.toLowerCase();
  const type = tag === 'input' ? (el.getAttribute('type') || 'text').toLowerCase() : undefined;
  const role = roleOf(el);
  const label = labelFor(el);
  const sensitive = ['input', 'textarea'].includes(tag) || role === 'textbox'
    ? sensitiveKind({ tag, type, autocomplete: el.getAttribute('autocomplete') || '', name: el.getAttribute('name') || '', id: el.getAttribute('id') || '', label, placeholder: el.getAttribute('placeholder') || '', inputmode: el.getAttribute('inputmode') || '' })
    : null;
  const form = (el as HTMLInputElement).form || el.closest('form');
  const item: Item = { ref, tag: ['a', 'button', 'input', 'select', 'textarea'].includes(tag) ? tag : tag.slice(0, 20), role, label };
  if (type) item.type = type;
  if (sensitive) item.sensitive = sensitive;
  else if (tag === 'select') {
    const s = el as HTMLSelectElement;
    item.options = Array.from(s.options)
      .slice(0, 40)
      .map((o) => clip(redact(o.text), 60));
    item.value = clip(redact(s.selectedOptions[0]?.text || ''), 60);
  } else if ((tag === 'input' && type && TEXT_INPUTS.has(type)) || tag === 'textarea') {
    const v = (el as HTMLInputElement).value;
    if (v) item.value = clip(redact(v), 100);
  } else if (role === 'textbox' && el.getAttribute('contenteditable') === 'true') {
    const v = textOf(el);
    if (v) item.value = clip(redact(v), 100);
  }
  if (type === 'checkbox' || type === 'radio') item.checked = (el as HTMLInputElement).checked;
  else if (el.getAttribute('aria-checked')) item.checked = el.getAttribute('aria-checked') === 'true';
  const href = tag === 'a' || role === 'link' ? realHref(el) : '';
  if (href) item.href = href;
  if (submits(el)) item.submit = true;
  if (inSearchForm(el) || role === 'searchbox') item.search = true;
  if (el.hasAttribute('aria-expanded') || role === 'tab' || tag === 'summary') item.expands = true;
  const formAction = form?.getAttribute('action') || '';
  // What it shows, when its label says something else (a page can call a pay button "Continue").
  const shown = !['input', 'select', 'textarea'].includes(tag) ? clip(textOf(el)) : '';
  item.hints = clip([shown !== label ? shown : '', el.getAttribute('name'), el.getAttribute('id'), el.getAttribute('title'), el.getAttribute('formaction'), el.getAttribute('data-action'), item.submit ? formAction : ''].filter(Boolean).join(' '), 300);
  if (!item.hints) delete item.hints;
  return item;
}

// ---------- the page as read, kept only on the tab while the task runs

let refs = new Map<string, Element>();
let snapId = '';

// Reads the page: things to press or fill, and its own words. Each read starts over (new refs).
export function look(doc: Document, id: string): Snapshot {
  refs = new Map();
  snapId = id;
  const items: Item[] = [];
  for (const el of Array.from(doc.querySelectorAll(PICK))) {
    if (items.length >= MAX_ITEMS) break;
    if (el.closest('iframe, frame')) continue;
    const tag = el.tagName.toLowerCase();
    if (tag === 'input' && (el.getAttribute('type') || '').toLowerCase() === 'hidden') continue;
    if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true' || hidden(el)) continue;
    // Something inside another thing picked (a span in a button): only the outer one.
    if (el.parentElement?.closest(PICK) && !['input', 'select', 'textarea'].includes(tag)) continue;
    const ref = `e${items.length + 1}`;
    const item = describeEl(el, ref);
    if (!item.label && !item.sensitive && item.role !== 'textbox') continue;
    refs.set(ref, el);
    items.push(item);
  }
  // The page's words, with card and bank numbers hidden; password and card fields hold no text here.
  const text = redact(textOf(doc.body)).slice(0, MAX_TEXT);
  return { id, url: doc.location?.href || '', title: clip(doc.title, 200), text, items };
}

export type ActResult = { ok: true } | { ok: false; error: string; item?: Item };

function setValue(el: HTMLInputElement | HTMLTextAreaElement, text: string) {
  // The page's own framework listens to the browser's setter, not to ours.
  const proto = Object.getPrototypeOf(el);
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) setter.call(el, text);
  else el.value = text;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

// What the thing for this step is right now (for the question before a risky step).
export function peek(doc: Document, id: string, step: Step, site: string): { ok: true; item?: Item; risky: boolean; why: string[] } | { ok: false; error: string } {
  if (step.do === 'scroll') return { ok: true, risky: false, why: [] };
  if (id !== snapId || !step.ref) return { ok: false, error: 'stale' };
  const el = refs.get(step.ref);
  if (!el || !el.isConnected || el.ownerDocument !== doc) return { ok: false, error: 'stale' };
  const item = describeEl(el, step.ref);
  const c = check(step, { id, url: doc.location?.href || '', title: '', text: '', items: [item] }, site);
  if (!c.ok) return { ok: false, error: c.error };
  const r = riskOf(step, item);
  return { ok: true, item, risky: r.risky, why: r.why };
}

// Does one step. A risky one only with `sure`: the label the person said yes to.
export function act(doc: Document, id: string, step: Step, site: string, sure?: string): ActResult {
  if (step.do === 'scroll') {
    try {
      doc.defaultView?.scrollBy?.(0, Math.round((doc.defaultView?.innerHeight || 600) * 0.8));
    } catch {}
    return { ok: true };
  }
  const p = peek(doc, id, step, site);
  if (!p.ok) return p;
  const item = p.item!;
  if (p.risky && (sure === undefined || sure !== item.label)) return { ok: false, error: sure === undefined ? 'needs-ok' : 'changed', item };
  const el = refs.get(step.ref!)!;
  const h = el as HTMLElement;
  switch (step.do) {
    case 'click':
      h.focus?.();
      h.click();
      return { ok: true };
    case 'check':
    case 'uncheck': {
      const want = step.do === 'check';
      const now = 'checked' in el ? !!(el as HTMLInputElement).checked : el.getAttribute('aria-checked') === 'true';
      if (now !== want) h.click();
      return { ok: true };
    }
    case 'select': {
      if (el.tagName !== 'SELECT') return { ok: false, error: 'not-field' };
      const s = el as HTMLSelectElement;
      const want = (step.text || '').trim().toLowerCase();
      const opt = Array.from(s.options).find((o) => o.text.trim().toLowerCase() === want || o.value.toLowerCase() === want) || Array.from(s.options).find((o) => o.text.trim().toLowerCase().includes(want));
      if (!want || !opt) return { ok: false, error: 'no-option' };
      s.value = opt.value;
      s.dispatchEvent(new Event('input', { bubbles: true }));
      s.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true };
    }
    case 'type': {
      const text = step.text || '';
      h.focus?.();
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') setValue(el as HTMLInputElement, text);
      else if (el.getAttribute('contenteditable') === 'true') {
        el.textContent = text;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      } else return { ok: false, error: 'not-field' };
      if (step.enter) {
        for (const type of ['keydown', 'keypress', 'keyup']) el.dispatchEvent(new KeyboardEvent(type, { key: 'Enter', code: 'Enter', bubbles: true }));
        const form = (el as HTMLInputElement).form;
        if (form) {
          if (typeof form.requestSubmit === 'function') form.requestSubmit();
          else form.submit();
        }
      }
      return { ok: true };
    }
    default:
      return { ok: false, error: 'bad' };
  }
}

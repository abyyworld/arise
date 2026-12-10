// The extension's own window for Do it for me (lib/doit-run.ts). A web page can't open it, draw
// in it or press its buttons, so this is where the person:
// - allows the task's one site (only a page of the extension's own, after a click, can ask);
// - says yes or no before every step that might send, pay, buy, book, sign, delete or agree;
// - can stop the task at once.
// Built with DOM calls; the page's words only ever go in as text.

import { api } from './api';
import { DOIT_NS, WHY_WORDS, type Why } from './lib/doit';
import type { Pending } from './lib/doit-run';

const main = document.getElementById('main')!;

function h(tag: string, attrs: Record<string, string> = {}, ...children: (Node | string)[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children);
  return el;
}
function button(label: string, cls: string, onClick: () => void) {
  const b = h('button', { class: cls, type: 'button' }, label);
  b.addEventListener('click', onClick);
  return b;
}

type Shown = { ok?: boolean; state?: string; task?: string; site?: string; pattern?: string; pending?: Pending };
const send = (msg: unknown) => api.runtime.sendMessage({ ns: DOIT_NS, msg }).catch(() => null) as Promise<Record<string, unknown> | null>;

let drawn = '';
async function draw(force = false) {
  const s = ((await send({ t: 'show' })) || {}) as Shown;
  const key = `${s.state}|${s.pending?.ask || ''}`;
  if (key === drawn && !force) return;
  drawn = key;
  main.replaceChildren();
  if (!s.ok || s.state === 'none' || s.state === 'stopped') {
    main.append(h('p', {}, 'No task is running.'), button('Close', 'block', () => window.close()));
    return;
  }
  const task = h('p', { class: 'box small' }, s.task || '');
  if (s.state === 'allow') {
    main.append(
      h('h2', {}, `Let Arise work on ${s.site}?`),
      task,
      h('p', { class: 'small' }, `The extension gets access to ${s.site} for this task only, and gives it back when the task ends or you stop it.`),
      h('p', { class: 'small muted' }, 'Arise reads the page in this browser and does one step at a time. It asks you here before anything that sends, pays, buys, books, signs, deletes or agrees to something. It never reads or fills passwords, card numbers, codes or bank details: you type those.'),
      h(
        'div',
        { class: 'row' },
        button(`Allow ${s.site}`, 'primary', () => void allow(s.pattern || '')),
        button('Not now', '', () => void stop()),
      ),
    );
    return;
  }
  if (s.state === 'confirm' && s.pending) {
    const p = s.pending;
    main.append(
      h('h2', {}, 'Check this first'),
      h('p', { class: 'code' }, p.what),
      h('p', { class: 'small muted' }, `On ${s.site}${p.title ? `, the page "${p.title}"` : ''}.`),
      h('ul', { class: 'small' }, ...p.why.map((w: Why) => h('li', {}, WHY_WORDS[w] || WHY_WORDS.button))),
      ...(p.say ? [h('p', { class: 'small muted' }, `The plan says: ${p.say}`)] : []),
      h('p', { class: 'small' }, 'Nothing happens until you say yes.'),
      h(
        'div',
        { class: 'row' },
        button('Yes, do it', 'primary', () => void answer(p.ask, true)),
        button('No, skip it', '', () => void answer(p.ask, false)),
      ),
      button('Stop the task', 'danger block', () => void stop()),
      h('p', { class: 'small muted' }, `The task: ${s.task || ''}`),
    );
    return;
  }
  main.append(h('p', { class: 'ok' }, `Arise is working on ${s.site}.`), task, h('p', { class: 'small muted' }, 'This window asks you before anything that sends, pays or agrees to something.'), button('Stop the task', 'danger block', () => void stop()));
}

async function allow(pattern: string) {
  // Straight from the click: the browser asks its own question.
  const ok = pattern ? await api.permissions.request({ origins: [pattern] }).catch(() => false) : false;
  if (!ok) {
    main.prepend(h('p', { class: 'warn' }, "It wasn't allowed. Arise can't do this task here."));
    return;
  }
  await send({ t: 'allowed' });
  await draw(true);
}

async function answer(ask: string, yes: boolean) {
  for (const b of Array.from(main.querySelectorAll('button'))) (b as HTMLButtonElement).disabled = true;
  await send({ t: 'answer', ask, yes });
  await draw(true);
}

async function stop() {
  await send({ t: 'stop' });
  window.close();
}

void draw(true);
setInterval(() => void draw(), 1000);

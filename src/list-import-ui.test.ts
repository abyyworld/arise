// @vitest-environment jsdom
// Adding to Your list from a file: what was found is shown first; a file on GitHub looked at every
// day only suggests, and what's dropped stays dropped.

import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const http = vi.hoisted(() => ({ answer: { status: 200, data: {} as unknown, headers: {} }, urls: [] as string[] }));
vi.mock('./lib/firebase', () => import('./test/fake-firebase'));
vi.mock('./connect/http', async (real) => ({ ...(await real<object>()), request: async (r: { url: string }) => (http.urls.push(r.url), http.answer) }));

const KEY = `github_pat_${'a'.repeat(50)}`;
const $ = (sel: string) => document.querySelector<HTMLElement>(sel);
const $$ = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)];
const text = (sel: string) => $(sel)?.textContent?.replace(/\s+/g, ' ').trim() || '';
const file = (name: string, body: string) => ({ name, size: body.length, text: async () => body }) as unknown as File;
const TABLE = '| Date | What | Details |\n|---|---|---|\n| 2027-01-12 | Northwind fellowship | A year of making |\n| 2027-01-20 | Maple thing | |\n| 2027-01-22 | Dentist | |\n| 2026-01-22 | Old hackathon | |';
const serve = (body: string, sha = 's1') => (http.answer = { status: 200, headers: {}, data: { sha, content: btoa(body) } });

async function boot() {
  vi.resetModules();
  localStorage.clear();
  localStorage.setItem('pit-data-v1', JSON.stringify({ profile: { onboarded: true } }));
  document.body.innerHTML = '<main id="app"></main><div id="sheet" hidden><div class="sheet-panel"><button class="sheet-close"></button><div class="sheet-body"></div></div></div><div id="toast"></div>';
  const S = await import('./store');
  const UI = await import('./list-ui.js');
  const I = await import('./list-import-ui.js');
  const W = await import('./list-watch');
  UI.renderList($('#app'));
  const tap = (act: string, el: object = { dataset: {} }) => UI.handleAction(act, el as HTMLElement);
  return { S, I, W, tap };
}
const have = (S: typeof import('./store')) => Object.values(S.state.todos).filter((t) => !t.gone).map((t) => t.title);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 27, 10));
  window.matchMedia = (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  http.urls.length = 0;
});
afterEach(() => vi.useRealTimers());

describe('a file picked here', () => {
  it('shows what was found, and adds only what is ticked, each in its area', async () => {
    const { S, I, tap } = await boot();
    await I.readFiles([file('CALENDAR.md', TABLE)]);
    expect(text('.sheet-title')).toBe('2 things found');
    expect(text('.li-sheet > p')).toMatch(/Nothing is added until you say so\. Left out: 1 already past, 1 that looked private/);
    expect(have(S)).toEqual([]);
    // One it couldn't place isn't ticked, until it's told where it goes.
    expect($$('[data-li]').map((x) => (x as HTMLInputElement).checked)).toEqual([true, false]);
    const where = $('[data-li-area="1"]') as HTMLSelectElement;
    where.value = 'place';
    where.dispatchEvent(new Event('change', { bubbles: true }));
    expect(text('#liGo')).toBe('Add 2');
    tap('li-go');
    expect(have(S).sort()).toEqual(['Maple thing', 'Northwind fellowship']);
    expect(Object.values(S.state.todos).find((t) => t.title === 'Northwind fellowship')).toMatchObject({ area: 'apply', day: '2027-01-12', notes: 'A year of making' });
    // Again: nothing new. After Undo, they're found again.
    await I.readFiles([file('CALENDAR.md', TABLE)]);
    expect(text('.sheet-title')).toBe('Nothing new found');
    $('.toast-undo')!.click();
    expect(have(S)).toEqual([]);
    await I.readFiles([file('CALENDAR.md', TABLE)]);
    expect(text('.sheet-title')).toBe('2 things found');
  });

  it("isn't taken when it's another kind of file, and a name can't become a page", async () => {
    const { I } = await boot();
    await I.readFiles([file('photo.png', 'x')]);
    expect(text('#toast')).toMatch(/isn't a kind/);
    await I.readFiles([file('a.csv', 'What,When\n<img src=x onerror=alert(1)> talk,2027-02-01')]);
    expect($('.li-sheet img')).toBeNull();
    expect(text('.li-pick b')).toContain('<img');
  });
});

describe('a file on GitHub, looked at every day', () => {
  it('reads its address, and nothing else', async () => {
    const { W } = await boot();
    expect(W.fileFrom('https://github.com/sam/notes/blob/main/finds/new%20ones.md?plain=1')).toMatchObject({ repo: 'sam/notes', branch: 'main', path: 'finds/new ones.md' });
    expect(W.fileFrom('sam/notes/finds.json')).toMatchObject({ repo: 'sam/notes', path: 'finds.json' });
    for (const bad of ['', 'https://example.com/a.md', 'sam/notes', 'sam/notes/../x.md', 'https://github.com/sam/notes/blob/main/run.sh']) expect(W.fileFrom(bad)).toBeNull();
  });

  it('needs the GitHub key', async () => {
    const { W } = await boot();
    expect(await W.add('sam/notes/finds.md')).toMatch(/Connect GitHub first/);
    expect(W.watched()).toEqual([]);
    expect(http.urls).toEqual([]);
  });

  it('suggests what is new: kept goes on the list, the rest stays dropped', async () => {
    const { S, W, tap } = await boot();
    S.keepGithubKey(KEY);
    serve(TABLE);
    expect(await W.add('https://github.com/sam/notes/blob/main/finds.md')).toBe('');
    expect(http.urls).toEqual(['https://api.github.com/repos/sam/notes/contents/finds.md?ref=main']);
    expect(have(S)).toEqual([]);
    expect(text('.ls-finds')).toBe('2 new finds to look at');
    tap('li-finds');
    expect($$('[data-li]:checked')).toHaveLength(0);
    expect(text('#liGo')).toBe('Drop them all');
    ($('[data-li="0"]') as HTMLInputElement).click();
    expect(text('#liGo')).toBe('Keep 1, drop the rest');
    tap('li-go');
    expect(have(S)).toEqual(['Northwind fellowship']);
    expect($('.ls-finds')).toBeNull();
    // Later the file has one more: only that one is new.
    serve(`${TABLE}\n| 2027-02-02 | Harbour hackathon | |`, 's2');
    await W.check();
    expect(W.finds()).toEqual([]); // (looked at a moment ago)
    vi.setSystemTime(new Date(2026, 11, 28, 10));
    await W.check();
    expect(W.finds().map((f) => f.title)).toEqual(['Harbour hackathon']);
    // Once its day has gone, it isn't suggested.
    vi.setSystemTime(new Date(2027, 1, 3, 10));
    expect(W.finds()).toEqual([]);
  });

  it('says so when it can no longer be read, and keeps what it found', async () => {
    const { S, W } = await boot();
    S.keepGithubKey(KEY);
    serve(TABLE);
    await W.add('sam/notes/finds.md');
    http.answer = { status: 404, data: {}, headers: {} };
    await W.check(true);
    expect(W.watched()[0]).toMatchObject({ error: expect.stringMatching(/isn't there/) });
    expect(W.finds()).toHaveLength(2);
    W.remove(0);
    expect(W.finds()).toEqual([]);
  });
});

// @vitest-environment jsdom
// GitHub, read straight from the web app with the Player's own read-only token: their commits in
// the repositories they picked, into their days, and those repositories' Markdown files as notes,
// a changed file replacing its note.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeNet, useWeb, type Net } from '../test/fake-http';
import { fakeLife } from '../test/fake-life';
import * as GH from './github';
import * as IDS from './ids';
import { blank, clean, type SvcState } from './state';

const NOW = Date.parse('2026-11-22T12:00:00Z');
const TOKEN = `github_pat_${'A1b2'.repeat(20)}`;
const ctx = { save: vi.fn() };
let net: Net;
let life: ReturnType<typeof fakeLife>;

const sha = (n: number) => n.toString(16).padStart(40, 'a');
const commit = (n: number, date: string, message: string) => ({ sha: sha(n), commit: { message, author: { name: 'Sam', date }, committer: { date } } });
const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));

function user(repos = 'sam/my-goals-and-networks,sam/my-portfolio'): SvcState {
  return { ...blank(), on: true, account: 'sam', user: 'sam', auth: { token: TOKEN }, cursors: { repos } };
}

beforeEach(() => {
  net = fakeNet();
  useWeb(net);
  life = fakeLife();
  IDS.resetForTests();
  net
    .on(/\/repos\/sam\/my-goals-and-networks\/commits/, { body: [commit(1, '2026-11-20T09:00:00Z', 'Add networking goals for 2027\n\nMore detail here.')] })
    .on(/\/repos\/sam\/my-portfolio\/commits/, { body: [commit(2, '2026-11-21T18:30:00Z', 'Fix the navbar')] })
    .on(/\/repos\/sam\/my-goals-and-networks\/contents\/$/, { body: [
      { type: 'file', name: 'README.md', path: 'README.md', sha: 'r1', size: 40 },
      { type: 'file', name: 'goals.md', path: 'goals.md', sha: 'g1', size: 60 },
      { type: 'file', name: 'photo.png', path: 'photo.png', sha: 'p1', size: 99 },
      { type: 'dir', name: 'notes', path: 'notes', sha: 'd1', size: 0 },
    ] })
    .on(/\/repos\/sam\/my-goals-and-networks\/contents\/README\.md/, { body: { content: b64('# My goals and networks\nPeople I want to meet.') } })
    .on(/\/repos\/sam\/my-goals-and-networks\/contents\/goals\.md/, { body: { content: b64('- Run a half marathon\n- Ship my portfolio') } })
    .on(/\/repos\/sam\/my-portfolio\/contents\/$/, { body: [] });
});

describe('GitHub', () => {
  it('knows a token and repository names when it sees them', () => {
    expect(GH.validToken(TOKEN)).toBe(true);
    expect(GH.validToken(`ghp_${'x'.repeat(36)}`)).toBe(true);
    expect(GH.validToken('password123')).toBe(false);
    expect(GH.repoList('my-portfolio\nhttps://github.com/sam/my-goals-and-networks.git, other/thing\nmy-portfolio\nnot a repo!', 'sam')).toEqual(['sam/my-portfolio', 'sam/my-goals-and-networks', 'other/thing']);
  });

  it("puts the Player's commits into their days, with the right time, and only what's new next time", async () => {
    const st = user();
    await GH.sync(st, ctx, NOW);
    const commits = life.list().filter((e) => e.meta?.sha);
    expect(commits.map((e) => [e.title, new Date(e.at).toISOString()])).toEqual([
      ['Committed to my-goals-and-networks: Add networking goals for 2027', '2026-11-20T09:00:00.000Z'],
      ['Committed to my-portfolio: Fix the navbar', '2026-11-21T18:30:00.000Z'],
    ]);
    expect(commits[0]).toMatchObject({ source: 'other', kind: 'other', tier: 2, detail: 'Add networking goals for 2027\n\nMore detail here.', url: `https://github.com/sam/my-goals-and-networks/commit/${sha(1)}` });
    // Only their own commits, from the last 90 days the first time.
    const first = new URL(net.urls().find((u) => u.includes('my-portfolio/commits'))!);
    expect(first.searchParams.get('author')).toBe('sam');
    expect(first.searchParams.get('since')).toBe(new Date(NOW - 90 * 86_400_000).toISOString());
    // The key goes only to GitHub, as a bearer token.
    expect(net.calls.every((c) => c.url.startsWith('https://api.github.com/') && c.headers.authorization === `Bearer ${TOKEN}`)).toBe(true);
    // Where it left off survives a reload (state.ts keeps only safe keys).
    // Next time from two weeks before this sync: a merged branch brings commits with older dates.
    const kept = clean(JSON.parse(JSON.stringify(st)));
    const back = new Date(NOW - 14 * 86_400_000).toISOString();
    expect(kept.cursors[GH.cursorKey('since', 'sam/my-portfolio')]).toBe(back);
    net.calls.length = 0;
    await GH.sync(kept, ctx, NOW + 3600_000);
    expect(new URL(net.urls().find((u) => u.includes('my-portfolio/commits'))!).searchParams.get('since')).toBe(back);
    expect(life.list().filter((e) => e.meta?.sha)).toHaveLength(2); // the same commit again is kept once
  });

  it("reads the repositories' Markdown files as notes, and again only when one changed", async () => {
    const st = user();
    await GH.sync(st, ctx, NOW);
    const notes = life.list().filter((e) => e.kind === 'note');
    expect(notes.map((e) => e.title).sort()).toEqual(['my-goals-and-networks: README.md', 'my-goals-and-networks: goals.md']);
    expect(notes.find((e) => e.title.endsWith('goals.md'))!.detail).toBe('- Run a half marathon\n- Ship my portfolio');
    net.calls.length = 0;
    await GH.sync(st, ctx, NOW + 3600_000);
    expect(net.urls().some((u) => u.includes('/contents/goals.md'))).toBe(false); // unchanged: not read again
    net
      .on(/\/repos\/sam\/my-goals-and-networks\/contents\/$/, { body: [{ type: 'file', name: 'goals.md', path: 'goals.md', sha: 'g2', size: 70 }] })
      .on(/\/repos\/sam\/my-goals-and-networks\/contents\/goals\.md/, { body: { content: b64('- Run a full marathon') } });
    await GH.sync(st, ctx, NOW + 7200_000);
    expect(life.list().find((e) => e.title.endsWith('goals.md'))!.detail).toBe('- Run a full marathon');
  });

  it('keeps one place per repository, forgets dropped ones, and takes any file name', async () => {
    net
      .on(/\/repos\/sam\/my-goals-and-networks\/contents\/$/, { body: [{ type: 'file', name: 'My goals ✓.md', path: 'My goals ✓.md', sha: 'x1', size: 10 }] })
      .on(/\/contents\/My%20goals/, { body: { content: b64('Ünïcode goals') } });
    const st = user();
    st.cursors['since:0000000000000000'] = 'old';
    await GH.sync(st, ctx, NOW);
    expect(Object.keys(st.cursors).sort()).toEqual(['repos', GH.cursorKey('docs', 'sam/my-goals-and-networks'), GH.cursorKey('docs', 'sam/my-portfolio'), GH.cursorKey('since', 'sam/my-goals-and-networks'), GH.cursorKey('since', 'sam/my-portfolio')].sort());
    const note = life.list().find((e) => e.kind === 'note')!;
    expect(note).toMatchObject({ title: 'my-goals-and-networks: My goals ✓.md', detail: 'Ünïcode goals', tier: 3 });
    // Its id is one the life log takes (printable ASCII).
    expect(note.id).toMatch(/^other:github:doc:[0-9a-f]{16}$/);
    const { cleanLifeEvent } = await import('../lib/validate');
    expect(cleanLifeEvent(note)).not.toBeNull();
  });

  it('reads all of a long file, one note per few sections, and drops the parts a shorter file lost', async () => {
    const section = (n: number) => `## Part ${n}\n${`Fact ${n}. `.repeat(200)}`;
    const long = `# About me\n\n${Array.from({ length: 8 }, (_, i) => section(i + 1)).join('\n\n')}`;
    expect(long.length).toBeGreaterThan(12_000);
    net
      .on(/\/repos\/sam\/my-goals-and-networks\/contents\/$/, { body: [{ type: 'file', name: 'ABOUT-ME.md', path: 'ABOUT-ME.md', sha: 'a1', size: long.length }] })
      .on(/\/contents\/ABOUT-ME\.md/, { body: { content: b64(long) } });
    const st = user();
    await GH.sync(st, ctx, NOW);
    const notes = () => life.list().filter((e) => e.meta?.file === 'ABOUT-ME.md');
    const first = notes();
    expect(first.length).toBeGreaterThan(3);
    expect(first.every((e) => e.detail!.length <= 4000)).toBe(true);
    // Every section is somewhere, each note starting at a heading.
    for (let n = 1; n <= 8; n++) expect(first.some((e) => e.detail!.includes(`Fact ${n}.`))).toBe(true);
    expect(first.map((e) => e.title)).toContain('my-goals-and-networks: ABOUT-ME.md, About me');
    // Its first note keeps the id the whole file had, so the old cut-off note is replaced.
    expect(first.map((e) => e.id)).toContain(GH.docEvents('sam/my-goals-and-networks', 'ABOUT-ME.md', 'x', 0)[0].id);
    // Unchanged: not read again, and its count survives a reload.
    const kept = clean(JSON.parse(JSON.stringify(st)));
    net.calls.length = 0;
    await GH.sync(kept, ctx, NOW + 3600_000);
    expect(net.urls().some((u) => u.includes('/contents/ABOUT-ME.md'))).toBe(false);
    // Shorter now: one note, the others gone.
    net
      .on(/\/repos\/sam\/my-goals-and-networks\/contents\/$/, { body: [{ type: 'file', name: 'ABOUT-ME.md', path: 'ABOUT-ME.md', sha: 'a2', size: 20 }] })
      .on(/\/contents\/ABOUT-ME\.md/, { body: { content: b64('# About me\nShort now.') } });
    await GH.sync(kept, ctx, NOW + 7200_000);
    expect(notes().map((e) => [e.title, e.detail])).toEqual([['my-goals-and-networks: ABOUT-ME.md', '# About me\nShort now.']]);
  });

  it('cuts a section too long on its own at its paragraphs, and a file too long says so', () => {
    const big = `## One\n\n${Array.from({ length: 6 }, (_, i) => `Paragraph ${i} `.repeat(150)).join('\n\n')}`;
    const parts = GH.docParts(big);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((p) => p.text.length <= 3900)).toBe(true);
    expect(parts.map((p) => p.text).join(' ')).toContain('Paragraph 5');
    const huge = Array.from({ length: 60 }, (_, i) => `## S${i}\n${'y'.repeat(3800)}`).join('\n');
    const events = GH.docEvents('sam/x', 'big.md', huge, NOW);
    expect(events).toHaveLength(30);
    expect(events[29].detail).toMatch(/The rest is in the repository\.\)$/);
  });

  it('says what to do when GitHub refuses', async () => {
    net.on(/\/repos\/sam\/my-portfolio\/commits/, { status: 404, body: { message: 'Not Found' } });
    await expect(GH.sync(user('sam/my-portfolio'), ctx, NOW)).rejects.toThrow("isn't open to this key");
    net.on(/\/repos\/sam\/my-portfolio\/commits/, { status: 401, body: { message: 'Bad credentials' } });
    await expect(GH.sync(user('sam/my-portfolio'), ctx, NOW)).rejects.toMatchObject({ kind: 'auth' });
    net.on(/\/repos\/sam\/my-portfolio\/commits/, { status: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 600) }, body: {} });
    await expect(GH.sync(user('sam/my-portfolio'), ctx, NOW)).rejects.toMatchObject({ kind: 'rate' });
    await expect(GH.sync({ ...user(), auth: {} }, ctx, NOW)).rejects.toMatchObject({ kind: 'auth' });
  });
});

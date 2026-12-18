// @vitest-environment jsdom
// Calendar links and the GitHub key go into the account's data and come to another device from it.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeNet, useWeb, type Net } from '../test/fake-http';
import { fakeLife } from '../test/fake-life';

const URL1 = 'https://cal.example.com/private/abc123secret/basic.ics';
const KEY = `github_pat_${'b'.repeat(40)}`;
let net: Net;

async function device(data?: object) {
  vi.resetModules();
  localStorage.clear();
  if (data) localStorage.setItem('pit-data-v1', JSON.stringify(data));
  fakeLife();
  const IDS = await import('./ids');
  IDS.resetForTests();
  const S = await import('../store');
  const F = await import('./ics-feeds');
  const V = await import('./vault-link');
  V.initVault();
  return { S, F, V };
}

beforeEach(() => {
  net = fakeNet();
  useWeb(net);
  net.on(/./, { body: 'BEGIN:VCALENDAR\r\nEND:VCALENDAR' });
});

describe('links and keys in the account', () => {
  it('go into the data that syncs, never into a backup, and come to another device with the same id', async () => {
    const a = await device();
    const f = a.F.addFeed({ name: 'Work', url: URL1 });
    a.V.keptGithub(KEY);
    expect(a.S.vault().feeds[f.id]).toMatchObject({ url: URL1, name: 'Work' });
    expect(JSON.stringify(a.S.exportData())).not.toContain('abc123secret');
    expect(JSON.stringify(a.S.exportData())).not.toContain(KEY);
    const synced = JSON.parse(JSON.stringify(a.S.state)); // what the account holds (sealed on the way)

    const b = await device(synced);
    expect(b.F.feeds().map((x) => [x.id, x.url, x.name])).toEqual([[f.id, URL1, 'Work']]);
    expect(b.V.githubKey()).toBe(KEY);
  });

  it('removed on one device, it goes from the other with its events', async () => {
    const a = await device();
    const f = a.F.addFeed({ name: 'Work', url: URL1 });
    const b = await device(JSON.parse(JSON.stringify(a.S.state)));
    expect(b.F.feeds()).toHaveLength(1);
    await b.F.removeFeed(f.id);
    expect(b.S.vault().feeds[f.id].off).toBe(true);
    const c = await device(JSON.parse(JSON.stringify(b.S.state)));
    localStorage.setItem('arise-connect-ics', JSON.stringify([{ id: f.id, url: URL1, name: 'Work' }])); // still on this one
    c.V.reconcile();
    await vi.waitFor(() => expect(c.F.feeds()).toEqual([]));
  });

  it('one added before this version is put into the account the first time', async () => {
    vi.resetModules();
    localStorage.clear();
    localStorage.setItem('arise-connect-ics', JSON.stringify([{ id: 'oldone1', url: URL1, name: 'Old' }]));
    localStorage.setItem('arise-connect-github', JSON.stringify({ on: true, account: 'sam', auth: { token: KEY } }));
    fakeLife();
    const S = await import('../store');
    (await import('./vault-link')).initVault();
    expect(S.vault().feeds.oldone1).toMatchObject({ url: URL1, name: 'Old' });
    expect(S.vault().github?.token).toBe(KEY);
  });
});

// @vitest-environment jsdom
// Your most-visited sites, counted on this device from the life log's visits.

import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { rankSites, siteOf } from './top-sites.js';

const visit = (site: string, at: number, extra: object = {}) => ({ kind: 'visit', at, meta: { site }, ...extra });

describe('most-visited sites', () => {
  it("names a site by the extension's name for it, or the address, without www", () => {
    expect(siteOf({ meta: { site: 'www.GitHub.com' } })).toBe('github.com');
    expect(siteOf({ url: 'https://docs.google.com/document/d/1' })).toBe('docs.google.com');
    expect(siteOf({ url: 'chrome://settings' })).toBe('');
    expect(siteOf({ url: 'not a url' })).toBe('');
    expect(siteOf({ meta: { site: '<script>' } })).toBe('');
  });

  it('counts visits per site, the most first, then the latest', () => {
    const H = 3_600_000;
    const list = rankSites([visit('github.com', 1 * H), visit('github.com', 2 * H), visit('news.ycombinator.com', 5 * H), visit('www.github.com', 3 * H), visit('bbc.co.uk', 9 * H), { kind: 'search', at: 4 * H, meta: { site: 'google.com' } }]);
    expect(list).toEqual([
      { site: 'github.com', visits: 3, last: 3 * H },
      { site: 'bbc.co.uk', visits: 1, last: 9 * H },
      { site: 'news.ycombinator.com', visits: 1, last: 5 * H },
    ]);
    expect(rankSites(Array.from({ length: 10 }, (_, i) => visit(`s${i}.com`, i * H))).length).toBe(6);
  });

  it('counts pages a site opens one after another as one visit, and a new one after half an hour', () => {
    const M = 60_000;
    const clicks = [0, 1, 2, 5, 9, 20, 28].map((m) => visit('youtube.com', m * M)); // the address changing as you click
    expect(rankSites([...clicks, visit('youtube.com', 70 * M)])).toEqual([{ site: 'youtube.com', visits: 2, last: 70 * M }]);
  });

  it("leaves out pages opened on this computer while nobody was at it (an AI at work), and adds the time on each site", () => {
    const H = 3_600_000;
    const ext = (site: string, at: number, extra: object = {}) => visit(site, at, { source: 'browser', ...extra });
    const time = (site: string, at: number, minutes: number) => ({ kind: 'app', source: 'browser', at, value: minutes, meta: { site } });
    const list = rankSites([
      time('github.com', 10 * H, 40),
      time('github.com', 11 * H, 35),
      ext('github.com', 10 * H + 60_000),
      ext('github.com', 11 * H + 50 * 60_000), // the hour after: still you
      ext('shop.example.com', 3 * H), // 3 am, no time on any site: not you
      ext('shop.example.com', 3 * H + 60_000),
      ext('maps.example.com', 3 * H, { meta: { site: 'maps.example.com', otherDevice: true } }), // your phone
    ]);
    expect(list).toEqual([
      { site: 'github.com', visits: 2, last: 11 * H + 50 * 60_000, minutes: 75 },
      { site: 'maps.example.com', visits: 1, last: 3 * H },
    ]);
  });
});

describe('on Today', () => {
  it('shows the card once there are visits, with links to the sites and no icons fetched', async () => {
    const L = await import('./log');
    const TOP = await import('./top-sites.js');
    document.body.innerHTML = TOP.slot();
    await TOP.fill();
    expect(document.getElementById('topSites')!.innerHTML).toBe(''); // nothing yet: no card
    const now = Date.now();
    await L.addEvents([
      { id: 'browser:a', source: 'browser', kind: 'visit', at: now - 1000, title: 'Repo', url: 'https://github.com/x', tier: 3, meta: { site: 'github.com' } },
      { id: 'browser:b', source: 'browser', kind: 'visit', at: now - 2 * 3_600_000, title: 'Repo 2', url: 'https://github.com/y', tier: 3, meta: { site: 'github.com' } },
      { id: 'browser:t1', source: 'browser', kind: 'app', at: now - 1000, title: '20 min on github.com', value: 20, unit: 'min', tier: 3, meta: { site: 'github.com' } },
      { id: 'browser:t2', source: 'browser', kind: 'app', at: now - 2 * 3_600_000, title: '70 min on github.com', value: 70, unit: 'min', tier: 3, meta: { site: 'github.com' } },
      { id: 'browser:c', source: 'browser', kind: 'visit', at: now - 40 * 86_400_000, title: 'Old', url: 'https://old.example.com', tier: 3, meta: { site: 'old.example.com' } },
    ]);
    await TOP.fill();
    const card = document.getElementById('topSites')!;
    expect(card.textContent).toContain('Your most-visited sites');
    expect([...card.querySelectorAll('a.site')].map((a) => a.getAttribute('href'))).toEqual(['https://github.com']);
    expect(card.textContent).toContain('2 visits, 1 h 30 min in two weeks');
    expect(card.querySelector('img')).toBeNull();
    expect(card.querySelector('a')!.getAttribute('rel')).toContain('noreferrer');
  });
});

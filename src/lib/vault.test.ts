import { describe, expect, it } from 'vitest';
import { blank, cleanVault, githubToken, liveFeeds, mergeVault } from './vault';

const KEY = `github_pat_${'a'.repeat(40)}`;
const feed = (at: number, url = 'https://cal.example.com/s/abc.ics') => ({ name: 'Work', named: true, url, helper: false, added: 1, at });

describe('calendar links and the GitHub key kept in the account', () => {
  it('keeps only what looks right', () => {
    const v = cleanVault({
      feeds: { abcd: feed(5), 'BAD ID': feed(5), efgh: { ...feed(5), url: 'javascript:alert(1)' }, ijkl: { ...feed(5), url: 'https://me:pw@example.com/a.ics' }, mnop: { at: 7, off: true } },
      github: { token: KEY, at: 3 },
    });
    expect(Object.keys(v.feeds)).toEqual(['abcd', 'mnop']);
    expect(liveFeeds(v).map(([id]) => id)).toEqual(['abcd']);
    expect(githubToken(v)).toBe(KEY);
    expect(cleanVault({ github: { token: 'hunter2', at: 3 } }).github).toBeNull();
    expect(cleanVault('junk')).toEqual(blank());
  });

  it('merges each one by itself: the later change wins, and removing is a change', () => {
    const phone = cleanVault({ feeds: { abcd: feed(5), efgh: feed(2, 'https://b.example.com/x.ics') }, github: { token: KEY, at: 3 } });
    const laptop = cleanVault({ feeds: { abcd: { at: 9, off: true }, ijkl: feed(4, 'https://c.example.com/y.ics') }, github: { token: '', at: 8, off: true } });
    const both = mergeVault(phone, laptop);
    expect(liveFeeds(both).map(([id]) => id).sort()).toEqual(['efgh', 'ijkl']);
    expect(githubToken(both)).toBe('');
    expect(mergeVault(laptop, phone)).toEqual(both);
    expect(mergeVault(null, phone)).toEqual(phone);
  });
});

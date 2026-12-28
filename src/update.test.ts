// @vitest-environment jsdom
// "What's new" after an update, including the move from 2.x to 1.0, and the chip for a new
// Android or iPhone app.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('virtual:pwa-register', () => ({ registerSW: () => () => {} }));

async function start(seen: string | null, showUpdates?: () => void) {
  localStorage.clear();
  if (seen) localStorage.setItem('arise-version-seen', seen);
  vi.resetModules();
  const U = await import('./update');
  const shown: string[] = [];
  U.initUpdates({ busy: () => [], whatsNew: (html) => shown.push(html), showUpdates });
  return { U, shown };
}

beforeEach(() => vi.unstubAllGlobals());

describe("what's new", () => {
  it('shows the newest notes once to a device that ran 2.x, since the app went back to 1.x', async () => {
    const { U, shown } = await start('2.2.0');
    const { CHANGES } = await import('./changelog');
    expect(U.newer('2.2.0', U.VERSION)).toBe(true);
    expect(shown).toHaveLength(1);
    expect(shown[0]).toContain(CHANGES[0].version);
    expect(shown[0]).not.toContain(`>${CHANGES[1].version}<`);
    expect(localStorage.getItem('arise-version-seen')).toBe(U.VERSION);
    expect((await start(U.VERSION)).shown).toEqual([]);
  });

  it('says nothing on a first install', async () => {
    expect((await start(null)).shown).toEqual([]);
  });

  it('compares versions number by number', async () => {
    const { U } = await start(null);
    expect(U.newer('1.0.1', '1.0.0')).toBe(true);
    expect(U.newer('2.2.0', '1.0.0')).toBe(true);
    expect(U.newer('1.0.0', '1.0')).toBe(false);
    expect(U.newer('1.10.0', '1.9.0')).toBe(true);
  });
});

describe('a version that needs a new Android app', () => {
  it('offers the new Arise.apk only once it has had time to be built, on a later check', async () => {
    let apkThere = false;
    const getNewApp = vi.fn(async () => true);
    vi.doMock('./native-update', () => ({
      supported: () => true,
      isNative: () => true,
      isAndroid: () => true,
      confirmStarted: async () => {},
      check: async () => ({ latest: null, needsInstall: true }),
      apkUrl: () => 'https://example.test/Arise.apk',
      newAppReady: () => apkThere,
      getNewApp,
    }));
    try {
      const { U } = await start(null);
      const settle = () => new Promise((r) => setTimeout(r, 0));
      await settle();
      expect(U.updateStatus.status).toBe('install');
      expect(document.getElementById('newAppChip')).toBeNull();
      // Back to the app later: by then the new Arise.apk is on its release.
      apkThere = true;
      document.dispatchEvent(new Event('visibilitychange'));
      await settle();
      const chip = document.getElementById('newAppChip');
      expect(chip?.textContent).toContain('New Android app');
      chip!.click();
      expect(getNewApp).toHaveBeenCalledTimes(1);
      expect(document.getElementById('newAppChip')).toBeNull();
    } finally {
      vi.doUnmock('./native-update');
    }
  });
});

describe('a version that needs a new iPhone app', () => {
  it('says so with a chip that opens App updates, once the new Arise.ipa has had time to be built', async () => {
    const showUpdates = vi.fn();
    const getNewApp = vi.fn(async () => true);
    vi.doMock('./native-update', () => ({
      supported: () => true,
      isNative: () => true,
      isAndroid: () => false,
      confirmStarted: async () => {},
      check: async () => ({ latest: null, needsInstall: true }),
      apkUrl: () => '',
      newAppReady: () => true,
      getNewApp,
    }));
    try {
      const { U } = await start(null, showUpdates);
      await new Promise((r) => setTimeout(r, 0));
      expect(U.updateStatus.status).toBe('install');
      const chip = document.getElementById('newAppChip');
      expect(chip?.textContent).toContain('New iPhone app');
      chip!.click();
      expect(showUpdates).toHaveBeenCalledTimes(1);
      expect(getNewApp).not.toHaveBeenCalled();
      expect(document.getElementById('newAppChip')).toBeNull();
      expect(U.updatesPanel((t) => t)).toContain('Install the latest Arise.ipa');
    } finally {
      vi.doUnmock('./native-update');
    }
  });
});

describe('a device that asks before it updates', () => {
  const latest = { commit: 'c'.repeat(40), version: '9.9.9' };
  async function phone(download = vi.fn(async () => {})) {
    vi.doMock('./native-update', () => ({
      supported: () => true,
      isNative: () => true,
      isAndroid: () => false,
      confirmStarted: async () => {},
      check: async () => ({ latest, needsInstall: false }),
      download,
      apply: async () => {},
      apkUrl: () => '',
      newAppReady: () => false,
    }));
    vi.resetModules();
    const U = await import('./update');
    U.initUpdates({ busy: () => ['workout'], whatsNew: () => {} });
    await settle();
    return { U, download };
  }
  const settle = () => new Promise((r) => setTimeout(r, 0));
  const press = (t: string) => [...document.querySelectorAll<HTMLElement>('#offerChip button')].find((b) => b.textContent === t)!.click();
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });
  afterEach(() => vi.doUnmock('./native-update'));

  it('downloads by itself unless its owner turned that off', async () => {
    const { U, download } = await phone();
    expect(download).toHaveBeenCalledTimes(1);
    expect(U.updateStatus.status).toBe('ready');
    expect(U.updatesPanel((t) => t)).toContain('aria-pressed="true"');
  });

  it('downloads nothing until Update is tapped', async () => {
    localStorage.setItem('arise-updates', 'ask');
    const { U, download } = await phone();
    expect(download).not.toHaveBeenCalled();
    expect(U.updateStatus.status).toBe('offered');
    expect(U.updatesPanel((t) => t)).toContain('9.9.9');
    press('Update');
    await settle();
    expect(download).toHaveBeenCalledTimes(1);
    expect(U.updateStatus.status).toBe('ready');
    expect(document.getElementById('offerChip')).toBeNull();
  });

  it("No thanks isn't asked again for that version, but Settings still has it", async () => {
    localStorage.setItem('arise-updates', 'ask');
    const first = await phone();
    press('No thanks');
    expect(document.getElementById('offerChip')).toBeNull();
    expect(first.download).not.toHaveBeenCalled();
    const { U, download } = await phone();
    expect(document.getElementById('offerChip')).toBeNull();
    expect(U.updatesPanel((t) => t)).toContain('data-act="update-take"');
    await U.takeOffered();
    expect(download).toHaveBeenCalledTimes(1);
  });

  it('turning it back on brings the update by itself', async () => {
    localStorage.setItem('arise-updates', 'ask');
    const { U, download } = await phone();
    await U.toggleAuto();
    expect(localStorage.getItem('arise-updates')).toBeNull();
    expect(download).toHaveBeenCalledTimes(1);
  });
});

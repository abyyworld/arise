// @vitest-environment jsdom
// Connect your phone or laptop: a new device signs in with the code the signed-in one shows,
// after a yes there, and nobody else can: not the server, not someone who saw the code, and not
// with the code a second time.

import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cloud, resetCloud, restFetch } from './test/fake-firebase';
import * as LD from './lib/link-device';

vi.mock('./lib/firebase', () => import('./test/fake-firebase'));
vi.mock('./lib/crypto', async (orig) => {
  const real = await orig<typeof import('./lib/crypto')>();
  return { ...real, deriveMaster: (p: string, id: string) => real.deriveMaster(p, id, 1000) };
});

type Store = typeof import('./store');
type Sync = typeof import('./sync');
interface Device {
  S: Store;
  SYNC: Sync;
  LINK: typeof import('./link-device');
  name: string;
}

const storage = new Map<string, Map<string, string>>();
const databases = new Map<string, IDBFactory>();
let current = '';
const devices: Device[] = [];

function use(name: string) {
  if (current) storage.set(current, new Map(Object.entries({ ...localStorage })));
  localStorage.clear();
  for (const [k, v] of storage.get(name) || []) localStorage.setItem(k, v);
  if (!databases.has(name)) databases.set(name, new IDBFactory());
  globalThis.indexedDB = databases.get(name)!;
  current = name;
}
async function device(name: string): Promise<Device> {
  use(name);
  vi.resetModules();
  vi.doMock('./lib/firebase', () => import('./test/fake-firebase')); // each device its own sign-in
  const S = await import('./store');
  const SYNC = await import('./sync');
  await SYNC.initSync({ render: () => {}, changed: () => {}, checkForUpdate: () => {} });
  const LINK = await import('./link-device');
  LINK.setWait(() => new Promise((r) => setTimeout(r, 5)));
  const d = { S, SYNC, LINK, name };
  devices.push(d);
  return d;
}
async function on<T>(d: Device, fn: () => Promise<T> | T): Promise<T> {
  use(d.name);
  return fn();
}

const PW = 'correct horse battery';
const cloudText = () => JSON.stringify([...cloud.docs.values()]) + JSON.stringify([...cloud.docs.keys()]);
const act = (d: Device, name: string) => d.SYNC.handleAction(name);
const step = (d: Device, s: string) => vi.waitFor(() => expect(d.SYNC.status.link?.step).toBe(s));
const project = { projectId: 'p', apiKey: 'k' };

beforeEach(() => {
  resetCloud();
  storage.clear();
  databases.clear();
  current = '';
  localStorage.clear();
  globalThis.indexedDB = new IDBFactory();
  vi.stubGlobal('fetch', vi.fn(restFetch));
  vi.stubGlobal('confirm', vi.fn(() => true));
  document.body.innerHTML = '<div id="sheet" hidden><div class="sheet-panel"><button class="sheet-close"></button><div class="sheet-body"></div></div></div><div id="toast"></div><main id="app"></main><nav id="tabs"></nav>';
});
afterEach(() => {
  for (const d of devices.splice(0)) d.SYNC.status.user = null;
});

async function laptop() {
  const a = await device('laptop');
  a.S.addTodo({ id: 'rent', title: 'Pay rent' });
  await a.SYNC.submit('up', { email: 'me@example.com', password: PW, password2: PW });
  await act(a, 'sync-code-done');
  return a;
}
async function codeOf(d: Device) {
  await act(d, 'sync-link-show');
  const l = d.SYNC.status.link;
  if (l?.step !== 'code') throw new Error(`no code: ${l?.step} ${d.SYNC.status.error}`);
  return l.code;
}

describe('connect your phone or laptop', () => {
  it('signs the phone in with nothing typed there, after a yes on the laptop, and the page goes off', async () => {
    const a = await laptop();
    const code = await codeOf(a); // the password was just typed, so it isn't asked again
    expect(a.SYNC.panel()).toContain('<svg');
    expect(a.SYNC.panel()).toContain(code);

    const b = await device('phone');
    b.SYNC.takeConnect(`#connect=${code}`);
    expect(b.SYNC.panel()).toContain(`value="${code}"`);
    expect(b.SYNC.status.user).toBeNull(); // the link alone does nothing
    await b.SYNC.submit('join', { code });
    expect(b.SYNC.status.error).toBe('');
    await step(a, 'number');
    // Both show the same number, and nothing of the account went up before the yes.
    const n = (a.SYNC.status.link as { number: string }).number;
    expect(b.SYNC.status.join).toEqual({ step: 'number', number: n });
    expect(n).toMatch(/^\d{3} \d{3}$/);
    const room = await LD.roomOf(code);
    const page = cloud.docs.get(`shares/${room.id}`) as { iv: string; ct: string };
    expect((await LD.openPage(room, page))!.box).toBeUndefined();

    await act(a, 'sync-link-yes');
    await vi.waitFor(() => expect(b.SYNC.status.user).toMatchObject({ id: 'me@example.com' }));
    await vi.waitFor(() => expect(b.S.state.todos.rent?.title).toBe('Pay rent'));
    expect(a.SYNC.status.error + b.SYNC.status.error).toBe('');
    expect(a.SYNC.status.link).toBeNull();
    expect(b.SYNC.status.join).toBeNull();
    expect(cloud.docs.get(`shares/${room.id}`)).toEqual({ v: 1, off: true });
    expect([...cloud.docs.keys()].some((k) => k.includes('/replies/'))).toBe(false);
    for (const secret of [code, 'Pay rent', PW]) expect(cloudText()).not.toContain(secret);

    // The phone keeps syncing, and the code is spent.
    await on(b, async () => {
      b.S.addTodo({ id: 'milk', title: 'Buy milk' });
      await b.SYNC.syncNow();
    });
    await on(a, async () => {
      await a.SYNC.syncNow();
      expect(a.S.state.todos.milk?.title).toBe('Buy milk');
    });
    const c = await device('another');
    await c.SYNC.submit('join', { code });
    expect(c.SYNC.status.error).toMatch(/ran out/);
  });

  it('works the other way too, and asks for the password when it was typed a while ago', async () => {
    const a = await laptop();
    const now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now + 11 * 60_000);
    await act(a, 'sync-link-show');
    clock.mockRestore();
    expect(a.SYNC.status.link).toEqual({ step: 'password' });
    await a.SYNC.submit('link', { password: 'not the password' });
    expect(a.SYNC.status.link).toEqual({ step: 'password' });
    expect(a.SYNC.status.error).toBe("That password isn't right.");
    await a.SYNC.submit('link', { password: PW });
    expect(a.SYNC.status.link?.step).toBe('code');
    await act(a, 'sync-link-stop');
    expect(a.SYNC.status.link).toBeNull();
  });

  it('No on the laptop lets nobody in', async () => {
    const a = await laptop();
    const code = await codeOf(a);
    const b = await device('phone');
    await b.SYNC.submit('join', { code: code.toLowerCase().replace(/-/g, ' ') });
    await step(a, 'number');
    await act(a, 'sync-link-stop');
    await vi.waitFor(() => expect(b.SYNC.status.error).toMatch(/stopped it/));
    expect(b.SYNC.status.user).toBeNull();
  });

  it('two devices with the same code: nothing is sent', async () => {
    const a = await laptop();
    const code = await codeOf(a);
    const b = await device('phone');
    await b.SYNC.submit('join', { code });
    await step(a, 'number');
    // Someone who saw the code answers too, before the yes.
    const { putReply } = await import('./lib/plans');
    const room = await LD.roomOf(code);
    const thief = await LD.newPair();
    await putReply(room.id, 'B'.repeat(22), await LD.sealHello(room, thief.pub, 'iPhone'), project);
    await act(a, 'sync-link-yes');
    expect(a.SYNC.status.error).toMatch(/nothing was sent/);
    expect(cloud.docs.get(`shares/${room.id}`)).toEqual({ v: 1, off: true });
    expect(b.SYNC.status.user).toBeNull();
  });

  it('what is sent opens only with the private key of the device that was let in, not with the code', async () => {
    const room = await LD.roomOf(LD.newCode());
    const [host, guest, thief] = [await LD.newPair(), await LD.newPair(), await LD.newPair()];
    const acct = { id: 'me@example.com', email: 'me@example.com', uid: 'u', auth: 'x', key: 'k' };
    const box = await LD.sealAccount(room, host, guest.pub, acct);
    expect(await LD.openAccount(room, guest, host.pub, box)).toEqual(acct);
    await expect(LD.openAccount(room, thief, host.pub, box)).rejects.toThrow();
    expect(guest.priv.extractable).toBe(false);
    expect(await LD.numberOf(room, host.pub, guest.pub)).not.toBe(await LD.numberOf(room, host.pub, thief.pub));
  });

  it('codes are read as people type them, and nothing else is', () => {
    expect(LD.cleanCode('7kq2 9xmp-4htr')).toBe('7KQ2-9XMP-4HTR');
    expect(LD.cleanCode('OIL2-9XMP-4HTR')).toBe('0112-9XMP-4HTR');
    for (const bad of ['', '7KQ2-9XMP', '7KQ2-9XMP-4HTR-1', '7KQ2-9XMP-4HT!', null]) expect(LD.cleanCode(bad)).toBeNull();
    expect(LD.parseConnectHash(new URL(LD.connectLink('https://x.test/arise/', '7KQ2-9XMP-4HTR')).hash)).toBe('7KQ2-9XMP-4HTR');
  });

  it("asks before what's on the new device goes into the account", async () => {
    const a = await laptop();
    const code = await codeOf(a);
    const b = await device('phone');
    b.S.addTodo({ id: 'mine', title: 'Mine' });
    vi.mocked(confirm).mockReturnValue(false);
    await b.SYNC.submit('join', { code });
    await step(a, 'number');
    const yes = act(a, 'sync-link-yes');
    await vi.waitFor(() => expect(confirm).toHaveBeenCalledWith(expect.stringContaining('me@example.com')));
    expect(b.SYNC.status.user).toBeNull();
    await act(a, 'sync-link-stop');
    await yes;
  });
});

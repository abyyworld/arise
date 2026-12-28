// @vitest-environment jsdom
// Your list and sync: what's added on a laptop is on the phone and the other way round, nothing
// about it readable in the cloud, and both keep what they changed.

import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cloud, resetCloud } from './test/fake-firebase';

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
  const S = await import('./store');
  const SYNC = await import('./sync');
  await SYNC.initSync({ render: () => {}, changed: () => {}, checkForUpdate: () => {} });
  const d = { S, SYNC, name };
  devices.push(d);
  return d;
}
async function on<T>(d: Device, fn: () => Promise<T> | T): Promise<T> {
  use(d.name);
  return fn();
}

const PW = 'correct horse battery';
const cloudText = () => JSON.stringify([...cloud.docs.values()]) + JSON.stringify([...cloud.docs.keys()]);
const titles = (S: Store) =>
  Object.values(S.state.todos)
    .filter((t) => !t.gone)
    .map((t) => t.title)
    .sort();

beforeEach(() => {
  resetCloud();
  storage.clear();
  databases.clear();
  current = '';
  localStorage.clear();
  globalThis.indexedDB = new IDBFactory();
  document.body.innerHTML = '<div id="sheet" hidden><div class="sheet-panel"><button class="sheet-close"></button><div class="sheet-body"></div></div></div><div id="toast"></div><main id="app"></main><nav id="tabs"></nav>';
});
afterEach(() => {
  for (const d of devices.splice(0)) d.SYNC.status.user = null;
});

async function pair() {
  const a = await device('laptop');
  a.S.addItem({ id: 'fund', title: 'Juniper fund', area: 'apply', day: '2027-01-14', next: 'Ask for a reference', url: 'https://example.com/juniper', notes: 'hidden notes' });
  a.S.addItem({ id: 'acme', title: 'Acme data centre', area: 'trial', stage: 'waiting' });
  await a.SYNC.submit('up', { email: 'me@example.com', password: PW, password2: PW });
  const b = await device('phone');
  await b.SYNC.submit('in', { id: 'me@example.com', password: PW });
  return { a, b };
}

describe('your list and sync', () => {
  it('is whole on the other device, and nothing about it is readable in the cloud', async () => {
    const { a, b } = await pair();
    expect(a.SYNC.status.error).toBe('');
    expect(b.S.state.todos.fund).toMatchObject({ title: 'Juniper fund', area: 'apply', day: '2027-01-14', next: 'Ask for a reference', url: 'https://example.com/juniper', notes: 'hidden notes' });
    expect(b.S.state.todos.acme).toMatchObject({ area: 'trial', stage: 'waiting' });
    for (const secret of ['Juniper', 'juniper', 'reference', 'hidden notes', 'Acme', 'trial', '2027-01-14']) expect(cloudText()).not.toContain(secret);
  });

  it('keeps what both changed, and a deleted one or a dropped find stays away', async () => {
    const { a, b } = await pair();
    await on(b, async () => {
      b.S.editItem('acme', { stage: 'doing' });
      b.S.addItem({ id: 'fair', title: 'Harbour hackathon', area: 'event', day: '2027-01-20' });
      b.S.dismissAll(['find:imp-x']);
      await b.SYNC.syncNow();
    });
    await on(a, async () => {
      a.S.removeTodo('fund');
      await a.SYNC.syncNow();
      expect(titles(a.S)).toEqual(['Acme data centre', 'Harbour hackathon']);
      expect(a.S.state.todos.acme.stage).toBe('doing');
      expect(a.S.state.dismissed).toHaveProperty('find:imp-x');
    });
    await on(b, async () => {
      await b.SYNC.syncNow();
      expect(titles(b.S)).toEqual(['Acme data centre', 'Harbour hackathon']);
    });
  });
});

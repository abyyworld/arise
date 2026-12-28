// Connecting another device (lib/link-device.ts has how it's sealed): the two sides, talking
// through a page in the cloud. No screens here; sync.ts draws them.

import * as A from './account';
import * as L from './lib/link-device';
import { fetchShare, SHARE_OFF } from './lib/share';
import { fetchReplies, putReply } from './lib/plans';
import { FIREBASE } from './firebase-config.js';
import { randomBytes, toB64url } from './lib/crypto';

const project = () => FIREBASE as { projectId: string; apiKey: string };
const EVERY = 1500; // how often each side looks
let wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
export const setWait = (f: typeof wait) => (wait = f); // tests

export class LinkError extends Error {}
const EXPIRED = 'That code ran out. Make a new one on your other device.';

// A look that failed because the connection dropped isn't the end: look again.
async function look<T>(fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn();
  } catch {
    return undefined;
  }
}

// ---------- the device that's signed in

export interface Host {
  code: string;
  until: number;
  // Resolves when one device answered.
  guest: Promise<{ name: string; number: string }>;
  approve(): Promise<void>; // resolves when the other device is in
  stop(): Promise<void>;
}

export async function host(secret: A.Handover, now = Date.now): Promise<Host> {
  const { fb, db } = A.firebase();
  const code = L.newCode();
  const [room, pair] = await Promise.all([L.roomOf(code), L.newPair()]);
  const until = now() + L.LIFETIME;
  const ref = fb.doc(db, 'shares', room.id);
  const put = async (p: Partial<L.Page>) => fb.setDoc(ref, { ...(await L.sealPage(room, { host: pair.pub, until, ...p })), v: 1, owner: secret.uid, updated: now() });
  await put({});
  let over = false;
  let hello: { rid: string; guest: string } | null = null;
  const stop = async () => {
    if (over) return;
    over = true;
    if (hello) await look(() => fb.deleteDoc(fb.doc(db, 'shares', room.id, 'replies', hello!.rid)));
    await look(() => fb.setDoc(ref, SHARE_OFF)); // off already: the new device did it
  };
  const alive = () => {
    if (over) throw new LinkError('');
    if (now() > until) throw new LinkError('That code ran out. Make a new one.');
  };
  const answers = async () => {
    const out = [];
    for (const { rid, sealed } of await fetchReplies(room.id, project())) {
      const h = await L.openHello(room, sealed).catch(() => null);
      if (h) out.push({ rid, ...h });
    }
    return out;
  };
  const guest = (async () => {
    for (;;) {
      alive();
      const list = (await look(answers)) || [];
      if (list.length > 1) {
        await stop();
        throw new LinkError('Two devices used that code, so nothing was sent. Make a new one, and keep it out of sight of others.');
      }
      if (list.length) {
        hello = list[0];
        return { name: list[0].name, number: await L.numberOf(room, pair.pub, list[0].guest) };
      }
      await wait(EVERY);
    }
  })();
  guest.catch(() => {});
  return {
    code,
    until,
    guest,
    stop,
    async approve() {
      alive();
      // Still the one device whose number was on the screen.
      const list = await answers();
      if (!hello || list.length !== 1 || list[0].guest !== hello.guest) {
        await stop();
        throw new LinkError('Another device used that code, so nothing was sent. Make a new one, and keep it out of sight of others.');
      }
      await put({ box: await L.sealAccount(room, pair, hello.guest, await A.handOver(secret)) });
      for (const end = now() + 60_000; now() < end; ) {
        await wait(EVERY);
        if (over) return;
        // The new device turns the page off once it's in.
        if ((await look(async () => (await fetchShare(room.id, project())) === null)) === true) {
          over = true;
          return;
        }
      }
      await stop();
      throw new LinkError("Your other device didn't finish. Try again with a new code.");
    },
  };
}

// ---------- the new device

export interface Guest {
  number: string;
  // Resolves after the yes on the other device.
  account: Promise<L.Account>;
  // Signed in: the page goes off for good.
  finish(): Promise<void>;
  stop(): void;
}

export async function join(text: string, now = Date.now): Promise<Guest> {
  const code = L.cleanCode(text);
  if (!code) throw new LinkError("That code doesn't look right. It has 12 letters and numbers.");
  const [room, pair] = await Promise.all([L.roomOf(code), L.newPair()]);
  const page = async () => {
    const s = await fetchShare(room.id, project());
    return s && L.openPage(room, s).catch(() => null);
  };
  const first = await page();
  if (!first || first.box || now() > first.until) throw new LinkError(EXPIRED);
  if ((await fetchReplies(room.id, project())).length) throw new LinkError('Another device used that code already. Make a new one on your other device.');
  const rid = toB64url(randomBytes(16));
  await putReply(room.id, rid, await L.sealHello(room, pair.pub, L.deviceName()), project());
  let over = false;
  const account = (async () => {
    for (;;) {
      if (over) throw new LinkError('');
      if (now() > first.until) throw new LinkError(EXPIRED);
      const p = await look(page);
      if (p === null) throw new LinkError('Your other device stopped it. Make a new code there to try again.');
      if (p?.box) {
        const a = await L.openAccount(room, pair, first.host, p.box).catch(() => null);
        if (!a) throw new LinkError("Another device was let in with that code, not this one. If that wasn't you, choose Sign out of all devices on your other device.");
        return a;
      }
      await wait(EVERY);
    }
  })();
  account.catch(() => {});
  return {
    number: await L.numberOf(room, first.host, pair.pub),
    account,
    async finish() {
      const { fb, db } = A.firebase();
      await look(() => fb.deleteDoc(fb.doc(db, 'shares', room.id, 'replies', rid)));
      await look(() => fb.setDoc(fb.doc(db, 'shares', room.id), SHARE_OFF));
    },
    stop() {
      over = true;
    },
  };
}

// An in-memory Firebase (Auth + Firestore lite) for tests. The cloud is shared by every
// simulated device (globalThis.__cloud); sign-in state belongs to each module instance.
//
// Writes are checked against the same document shapes firestore.rules allows, so a test fails if
// the app ever writes something the real rules would refuse (or anything unencrypted).

type Doc = Record<string, unknown>;
interface Cloud {
  docs: Map<string, Doc>;
  users: Map<string, { uid: string; email: string; password: string; ids?: Record<string, string> }>;
  next: number;
  // Runs before each operation; may throw to fail it. Returning 'lost' on a commit (or a
  // deleteUser) applies it and then fails, like a write whose reply never arrived.
  hook: ((op: string, path: string) => Promise<unknown> | unknown) | null;
}
export const cloud: Cloud = ((globalThis as { __cloud?: Cloud }).__cloud ||= { docs: new Map(), users: new Map(), next: 1, hook: null });
export function resetCloud() {
  cloud.docs.clear();
  cloud.users.clear();
  cloud.next = 1;
  cloud.hook = null;
}

const fail = (code: string) => Object.assign(new Error(code), { code });

interface FakeUser {
  uid: string;
  email: string;
  since: string; // the login's password when this session began
  authAt: number; // when this session signed in (ms), as its token says (whole seconds)
  getIdToken: (forceRefresh?: boolean) => Promise<string>;
  getIdTokenResult: () => Promise<{ authTime: string }>;
  readonly providerData: { providerId: string }[];
}
interface FakeAuth {
  currentUser: FakeUser | null;
  cbs: ((u: FakeUser | null) => void)[];
}
let auth: FakeAuth | null = null;
const nowSec = () => Math.floor(Date.now() / 1000) * 1000;

// A session can be renewed while its login exists and still has the password it began with
// (Firebase ends a login's other sessions when its password changes). Otherwise renewing fails
// with user-token-expired and signs the device out, as the real SDK does: it reports a deleted
// login the same way, never as user-not-found.
const userFor = (uid: string, email: string): FakeUser => {
  const user: FakeUser = {
    uid,
    email,
    since: cloud.users.get(uid)?.password ?? '',
    authAt: nowSec(),
    getIdTokenResult: async () => ({ authTime: new Date(user.authAt).toUTCString() }),
    get providerData() {
      const u = cloud.users.get(uid);
      if (!u) return [];
      return [...(u.password ? [{ providerId: 'password' }] : []), ...Object.keys(u.ids || {}).map((providerId) => ({ providerId }))];
    },
    getIdToken: async (forceRefresh = false) => {
      if (forceRefresh && cloud.users.get(uid)?.password !== user.since) {
        if (auth?.currentUser === user) setUser(null);
        throw fail('auth/user-token-expired');
      }
      return `token-${uid}`;
    },
  };
  return user;
};
const setUser = (u: FakeUser | null) => {
  auth!.currentUser = u;
  for (const cb of auth!.cbs) cb(u);
};

export const indexedDBLocalPersistence = {};
export const browserLocalPersistence = {};
export const initializeApp = (cfg: unknown) => ({ cfg });
export function initializeAuth() {
  auth = { currentUser: null, cbs: [] };
  return auth;
}
export function onAuthStateChanged(a: FakeAuth, cb: (u: FakeUser | null) => void) {
  a.cbs.push(cb);
  Promise.resolve().then(() => cb(a.currentUser));
  return () => {};
}

// Test helper: this device is signed in already (a session that outlived the device's key).
// `authAt`: when that session signed in (ms), if not now.
export function restoreSession(uid: string, authAt?: number) {
  const u = cloud.users.get(uid)!;
  auth!.currentUser = userFor(u.uid, u.email);
  if (authAt !== undefined) auth!.currentUser.authAt = authAt;
}

export async function createUserWithEmailAndPassword(_a: FakeAuth, email: string, password: string) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw fail('auth/invalid-email');
  if ([...cloud.users.values()].some((u) => u.email === email)) throw fail('auth/email-already-in-use');
  if (password.length < 6) throw fail('auth/weak-password');
  const uid = `uid${cloud.next++}`;
  cloud.users.set(uid, { uid, email, password });
  const user = userFor(uid, email);
  setUser(user);
  return { user };
}
export async function signInWithEmailAndPassword(_a: FakeAuth, email: string, password: string) {
  if (cloud.hook) await cloud.hook('signIn', password);
  const u = [...cloud.users.values()].find((x) => x.email === email && x.password === password);
  if (!u) throw fail('auth/invalid-credential');
  const user = userFor(u.uid, email);
  setUser(user);
  return { user };
}
export async function signOut() {
  setUser(null);
}
// This session carries on with the new password; the login's other sessions end.
export async function updatePassword(user: FakeUser, password: string) {
  if (cloud.hook) await cloud.hook('updatePassword', password);
  cloud.users.get(user.uid)!.password = password;
  user.since = password;
}
// Test helper: Firebase's own reset page (from a reset email) sets this password, as it's typed
// there. Every session of the login ends.
export function setPasswordFromResetPage(email: string, password: string) {
  const u = [...cloud.users.values()].find((x) => x.email === email);
  if (!u) throw new Error(`no login ${email}`);
  u.password = password;
}
export const EmailAuthProvider = { credential: (email: string, password: string) => ({ email, password }) };
export async function reauthenticateWithCredential(user: FakeUser, cred: { email: string; password: string }) {
  if (cloud.hook) await cloud.hook('reauth', cred.password);
  const u = cloud.users.get(user.uid);
  if (!u || u.email !== cred.email || u.password !== cred.password) throw fail('auth/invalid-credential');
  user.since = u.password;
  user.authAt = nowSec(); // a new sign-in, as far as its token goes
}
// The hook returning 'lost' deletes the login but fails the call, like a reply that never
// arrived: the device stays signed in (its token still works for a while).
export async function deleteUser(user: FakeUser) {
  const lost = cloud.hook ? (await cloud.hook('deleteUser', user.uid)) === 'lost' : false;
  cloud.users.delete(user.uid);
  if (lost) throw fail('unavailable');
  setUser(null);
}
// Signing in with Google's ID token (in tests: 'google:' and the email). Like Firebase with one
// account per email: the login that has this identity; else an email login with the same
// address takes it in, losing its password (Firebase does that for an email it hasn't
// verified); else a new login with no password.
interface IdCred {
  providerId: string;
  idToken: string;
}
export const GoogleAuthProvider = { credential: (idToken: string): IdCred => ({ providerId: 'google.com', idToken }) };
const identity = (c: IdCred) => {
  // Or shaped like Google's own, with the email inside (account.ts reads it before Firebase does).
  const email = /^google:(.+)$/.exec(c.idToken)?.[1] ?? (c.idToken.split('.').length === 3 ? JSON.parse(atob(c.idToken.split('.')[1])).email : '');
  if (!email) throw fail('auth/invalid-idp-response');
  return email;
};
export async function signInWithCredential(_a: FakeAuth, c: IdCred) {
  const email = identity(c);
  let u = [...cloud.users.values()].find((x) => x.ids?.[c.providerId] === email);
  if (!u) {
    const same = [...cloud.users.values()].find((x) => x.email === email);
    if (same) {
      same.password = '';
      same.ids = { ...same.ids, [c.providerId]: email };
      u = same;
    } else {
      const uid = `uid${cloud.next++}`;
      u = { uid, email, password: '', ids: { [c.providerId]: email } };
      cloud.users.set(uid, u);
    }
  }
  const user = userFor(u.uid, u.email);
  setUser(user);
  return { user };
}
// Signing in with a custom token (from the passkey helper; in tests: 'custom:' and the uid). Like
// Firebase: the login with that uid, or a new one with no email and no password when there's none
// (an account deleted since).
export async function signInWithCustomToken(_a: FakeAuth, token: string) {
  if (cloud.hook) await cloud.hook('signInWithCustomToken', token);
  const uid = /^custom:(.+)$/.exec(token)?.[1];
  if (!uid) throw fail('auth/invalid-custom-token');
  let u = cloud.users.get(uid);
  if (!u) {
    u = { uid, email: '', password: '' };
    cloud.users.set(uid, u);
  }
  const user = userFor(u.uid, u.email);
  setUser(user);
  return { user };
}
// An email login (EmailAuthProvider.credential) or Google's ID token, added to this login.
export async function linkWithCredential(user: FakeUser, cred: { email: string; password: string } | IdCred) {
  const u = cloud.users.get(user.uid)!;
  if ('idToken' in cred) {
    const email = identity(cred);
    if ([...cloud.users.values()].some((x) => x.uid !== user.uid && x.ids?.[cred.providerId] === email)) throw fail('auth/credential-already-in-use');
    if (u.ids?.[cred.providerId]) throw fail('auth/provider-already-linked');
    u.ids = { ...u.ids, [cred.providerId]: email };
    return { user };
  }
  if (u.password) throw fail('auth/provider-already-linked');
  if (cred.email !== u.email) throw fail('auth/credential-already-in-use');
  // The login's own email counts as in use (seen on the Auth emulator); updatePassword does it.
  throw fail('auth/email-already-in-use');
}
export async function unlink(user: FakeUser, providerId: string) {
  const u = cloud.users.get(user.uid)!;
  const { [providerId]: _gone, ...rest } = u.ids || {};
  u.ids = rest;
  return user;
}

export async function sendPasswordResetEmail(_a: FakeAuth, email: string) {
  if (cloud.hook) await cloud.hook('reset', email);
}

export const getFirestore = () => ({});
// The database's own time, filled in as the write lands (kept as Firestore's plain shape).
export const serverTimestamp = () => ({ __serverTimestamp: true });
const isServerTime = (v: unknown) => !!v && typeof v === 'object' && (v as Doc).__serverTimestamp === true;
const stamp = (d: Doc) => {
  const now = Date.now();
  for (const [k, v] of Object.entries(d)) if (isServerTime(v)) d[k] = { seconds: Math.floor(now / 1000), nanoseconds: (now % 1000) * 1e6 };
  return d;
};
export const doc = (_db: unknown, ...path: string[]) => ({ path: path.join('/') });

// ---------- the rules (mirrors firestore.rules)

const str = (v: unknown, max: number) => typeof v === 'string' && v.length <= max;
const only = (d: Doc, keys: string[]) => Object.keys(d).every((k) => keys.includes(k));
const sealed = (v: unknown, max: number) => !!v && typeof v === 'object' && only(v as Doc, ['iv', 'ct']) && str((v as Doc).iv, 24) && str((v as Doc).ct, max);
const rawKey = (v: unknown) => typeof v === 'string' && v.length === 44 && /^[A-Za-z0-9+/]{43}=$/.test(v);
// Each passkey's wrap of the data key: which passkey (43 characters of base64url) and the sealed key.
// At most 10.
const passkeyWraps = (v: unknown) =>
  Array.isArray(v) &&
  v.length <= 10 &&
  v.every((w) => !!w && typeof w === 'object' && only(w as Doc, ['id', 'iv', 'ct']) && typeof (w as Doc).id === 'string' && /^[A-Za-z0-9_-]{43}$/.test((w as Doc).id as string) && sealed({ iv: (w as Doc).iv, ct: (w as Doc).ct }, 200) && typeof (w as Doc).iv === 'string' && typeof (w as Doc).ct === 'string');
// Firestore refuses a field set to undefined (unless told to drop them, which the app isn't).
const hasUndefined = (v: unknown): boolean => v === undefined || (!!v && typeof v === 'object' && Object.values(v).some(hasUndefined));

// A goal's shared progress: the snapshot sealed with the link's key (a 12-byte IV and the
// ciphertext, in base64), who made it, and when. Once its link is off: nothing at all.
const sharePage = (d: Doc) =>
  only(d, ['owner', 'iv', 'ct', 'v', 'updated']) &&
  typeof d.owner === 'string' &&
  typeof d.iv === 'string' &&
  /^[A-Za-z0-9+/]{16}$/.test(d.iv) &&
  str(d.ct, 20000) &&
  /^[A-Za-z0-9+/]+={0,2}$/.test(d.ct as string) &&
  d.v === 1 &&
  Number.isInteger(d.updated);
const shareOff = (d: Doc) => only(d, ['v', 'off']) && d.v === 1 && d.off === true;
const SHARE = /^shares\/([^/]+)$/;
// An answer to a plan (lib/plans.ts): shares/{id}/replies/{rid}, sealed, nothing else. Anyone may
// write one, signed in or not, while the page is up; only the page's account deletes it.
const REPLY = /^shares\/([^/]+)\/replies\/([^/]+)$/;
const planReply = (d: Doc) =>
  only(d, ['v', 'iv', 'ct', 'updated']) &&
  has(d, ['v', 'iv', 'ct', 'updated']) &&
  d.v === 1 &&
  typeof d.iv === 'string' &&
  /^[A-Za-z0-9+/]{16}$/.test(d.iv) &&
  typeof d.ct === 'string' &&
  (d.ct as string).length >= 1 &&
  str(d.ct, 2000) &&
  /^[A-Za-z0-9+/]+={0,2}$/.test(d.ct as string) &&
  Number.isInteger(d.updated);
function canWriteReply(path: string, d: Doc | null, u: FakeUser | null | undefined) {
  const m = REPLY.exec(path);
  if (!m) return null;
  const page = cloud.docs.get(`shares/${m[1]}`);
  if (d === null) return !!u && !!page && page.owner === u.uid;
  return /^[A-Za-z0-9_-]{22}$/.test(m[2]) && planReply(d) && !!page && page.off !== true;
}

// The life log's sealed packs (life/cloud.ts): users/{uid}/life/{id}, where id is 'key', 'index'
// or 43 characters of base64url, and each is { v: 1, iv, ct, updated } and nothing else.
const lifeId = (id: string) => /^(key|index|[A-Za-z0-9_-]{43})$/.test(id);
const has = (d: Doc, keys: string[]) => keys.every((k) => k in d);
const lifePack = (d: Doc) =>
  only(d, ['v', 'iv', 'ct', 'updated']) &&
  has(d, ['v', 'iv', 'ct', 'updated']) &&
  d.v === 1 &&
  typeof d.iv === 'string' &&
  /^[A-Za-z0-9+/]{16}$/.test(d.iv) &&
  typeof d.ct === 'string' &&
  (d.ct as string).length >= 1 &&
  str(d.ct, 700000) &&
  /^[A-Za-z0-9+/]+={0,2}$/.test(d.ct as string) &&
  Number.isInteger(d.updated);
const lifePath = (u: FakeUser, path: string) => {
  const m = new RegExp(`^users/${u.uid}/life/([^/]+)$`).exec(path);
  return m && lifeId(m[1]) ? m[1] : null;
};

// `u`: who asks (a request without sign-in, like the REST call below, passes null).
function canRead(path: string, u: FakeUser | null | undefined = auth?.currentUser) {
  if (path.startsWith('recovery/') || SHARE.test(path) || REPLY.test(path)) return true;
  return !!u && (path.startsWith(`users/${u.uid}/arise/`) || !!lifePath(u, path));
}
// Listing a folder: only your own. Nobody can list the recovery records, and the shares only
// with a query for their own (owner == their id).
function canList(path: string, filters: Filter[]) {
  const u = auth?.currentUser;
  if (path === 'shares') return !!u && filters.some(([f, op, v]) => f === 'owner' && op === '==' && v === u.uid);
  if (/^shares\/[^/]+\/replies$/.test(path)) return true;
  return !!u && (path === `users/${u.uid}/arise` || path === `users/${u.uid}/life`);
}

function canWrite(path: string, d: Doc | null, u: FakeUser | null | undefined = auth?.currentUser) {
  const reply = canWriteReply(path, d, u);
  if (reply !== null) return reply;
  if (!u) return false;
  if (path.startsWith(`users/${u.uid}/life/`)) return !!lifePath(u, path) && (d === null || lifePack(d));
  const share = SHARE.exec(path);
  if (share) {
    const now = cloud.docs.get(path);
    // Never deleted. Only its owner changes one, and it stays theirs, or turns it off; one that's
    // off has no owner, so nobody changes it again. Anyone signed in may turn off an id that's free.
    if (d === null || !/^[A-Za-z0-9_-]{22}$/.test(share[1])) return false;
    if (now) return now.owner === u.uid && (shareOff(d) || (sharePage(d) && d.owner === now.owner));
    return shareOff(d) || (sharePage(d) && d.owner === u.uid);
  }
  const rec = /^recovery\/(.+)$/.exec(path);
  if (rec) return rec[1] === u.email && (d === null || (only(d, ['uid', 'auth', 'email']) && d.uid === u.uid && sealed(d.auth, 400) && (!('email' in d) || d.email === true)));
  const m = new RegExp(`^users/${u.uid}/arise/(.+)$`).exec(path);
  if (!m) return false;
  if (d === null) return true;
  if (m[1] === 'meta') return only(d, ['rev', 'parts', 'enc', 'iv', 'schema']) && str(d.rev, 32) && Number.isInteger(d.parts) && (d.parts as number) >= 1 && (d.parts as number) <= 20 && d.enc === 1 && str(d.iv, 24) && Number.isInteger(d.schema);
  if (m[1] === 'keys')
    return (
      only(d, ['v', 'iter', 'byPassword', 'byRecovery', 'byEmail', 'wasEmail', 'byPasskey']) &&
      d.v === 1 &&
      Number.isInteger(d.iter) &&
      sealed(d.byPassword, 200) &&
      sealed(d.byRecovery, 200) &&
      (!('byEmail' in d) || rawKey(d.byEmail)) &&
      (!('wasEmail' in d) || d.wasEmail === true) &&
      (!('byPasskey' in d) || passkeyWraps(d.byPasskey))
    );
  if (/^part([0-9]|1[0-9])$/.test(m[1])) return only(d, ['rev', 'ct']) && str(d.rev, 32) && str(d.ct, 700000);
  // Sign out of all devices (lib/session-cut.ts): the database's own time, and whether those
  // devices remove their data. Nothing else.
  if (m[1] === 'signout') return only(d, ['v', 'at', 'wipe']) && has(d, ['v', 'at', 'wipe']) && d.v === 1 && isServerTime(d.at) && typeof d.wipe === 'boolean';
  return false;
}

export async function getDoc(ref: { path: string }) {
  if (cloud.hook) await cloud.hook('getDoc', ref.path);
  if (!canRead(ref.path)) throw fail('permission-denied');
  const v = cloud.docs.get(ref.path);
  return { exists: () => v !== undefined, data: () => structuredClone(v) as Doc };
}

// A folder, or a query of one with equality filters only (all the app uses: an account's own
// shares, to turn them off when it's deleted).
type Filter = [string, string, unknown];
export const collection = (_db: unknown, ...path: string[]) => ({ path: path.join('/'), filters: [] as Filter[] });
export const where = (field: string, op: string, value: unknown) => [field, op, value] as Filter;
export const query = (ref: { path: string; filters: Filter[] }, ...filters: Filter[]) => ({ path: ref.path, filters: [...ref.filters, ...filters] });
export async function getDocs(ref: { path: string; filters: Filter[] }) {
  if (cloud.hook) await cloud.hook('getDocs', ref.path);
  if (ref.filters.some(([, op]) => op !== '==')) throw new Error('only == filters are simulated');
  if (!canList(ref.path, ref.filters)) throw fail('permission-denied');
  const docs = [...cloud.docs].filter(([p, v]) => p.startsWith(`${ref.path}/`) && !p.slice(ref.path.length + 1).includes('/') && ref.filters.every(([f, , x]) => v[f] === x));
  return { docs: docs.map(([p, v]) => ({ id: p.split('/').pop()!, ref: { path: p }, data: () => structuredClone(v) })) };
}

// Firestore's REST API for one document, as a browser that isn't signed in calls it (a friend
// opening a shared goal: lib/share.ts), under the same rules. Answers like the real one: the
// fields as typed values, 404 for a document that isn't there, 403 when the rules say no.
export async function restFetch(url: string | URL | Request, init: RequestInit = {}): Promise<Response> {
  const m = /^https:\/\/firestore\.googleapis\.com\/v1\/projects\/[^/]+\/databases\/\(default\)\/documents\/([^?]+)/.exec(String(url));
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  if (!m) return json(400, { error: { code: 400, status: 'INVALID_ARGUMENT' } });
  const path = decodeURIComponent(m[1]);
  if (cloud.hook) await cloud.hook('rest', path);
  const typed = (x: unknown) => (typeof x === 'string' ? { stringValue: x } : Number.isInteger(x) ? { integerValue: String(x) } : typeof x === 'boolean' ? { booleanValue: x } : { nullValue: null });
  const fieldsOf = (v: Doc) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typed(x)]));
  const method = (init.method || 'GET').toUpperCase();
  // Writing one document (create or replace), as someone who isn't signed in: an answer to a plan.
  if (method === 'PATCH') {
    let fields: Record<string, { stringValue?: string; integerValue?: string; booleanValue?: boolean }> = {};
    try {
      fields = JSON.parse(String(init.body || '{}')).fields || {};
    } catch {
      return json(400, { error: { code: 400, status: 'INVALID_ARGUMENT' } });
    }
    const d: Doc = Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, 'stringValue' in f ? f.stringValue : 'integerValue' in f ? Number(f.integerValue) : 'booleanValue' in f ? f.booleanValue : null]));
    if (!canWrite(path, d, null)) return json(403, { error: { code: 403, status: 'PERMISSION_DENIED' } });
    cloud.docs.set(path, d);
    return json(200, { name: `projects/p/databases/(default)/documents/${path}`, fields: fieldsOf(d) });
  }
  if (method !== 'GET') return json(400, { error: { code: 400, status: 'INVALID_ARGUMENT' } });
  // A folder: the documents right in it (the answers to a plan).
  if (path.split('/').length % 2 === 1) {
    if (!/^shares\/[^/]+\/replies$/.test(path)) return json(403, { error: { code: 403, status: 'PERMISSION_DENIED' } });
    const docs = [...cloud.docs].filter(([p]) => p.startsWith(`${path}/`) && !p.slice(path.length + 1).includes('/'));
    return json(200, docs.length ? { documents: docs.map(([p, v]) => ({ name: `projects/p/databases/(default)/documents/${p}`, fields: fieldsOf(v) })) } : {});
  }
  if (!canRead(path, null)) return json(403, { error: { code: 403, status: 'PERMISSION_DENIED' } });
  const v = cloud.docs.get(path);
  if (!v) return json(404, { error: { code: 404, status: 'NOT_FOUND' } });
  return json(200, { name: `projects/p/databases/(default)/documents/${path}`, fields: fieldsOf(v) });
}

export function writeBatch() {
  const ops: [string, string, Doc | null][] = [];
  return {
    set: (r: { path: string }, v: Doc) => {
      if (hasUndefined(v)) throw fail('invalid-argument');
      ops.push(['set', r.path, structuredClone(v)]);
    },
    delete: (r: { path: string }) => ops.push(['del', r.path, null]),
    async commit() {
      const lost = cloud.hook ? (await cloud.hook('commit', ops.map((o) => o[1]).join(','))) === 'lost' : false;
      for (const [, p, v] of ops) if (!canWrite(p, v)) throw fail('permission-denied');
      for (const [op, p, v] of ops) {
        if (op === 'set') cloud.docs.set(p, stamp(v!));
        else cloud.docs.delete(p);
      }
      if (lost) throw fail('unavailable');
    },
  };
}
// Like Firestore's: the writes only land if nothing the transaction read changed meanwhile;
// otherwise the function runs again (and gives up after 5 tries).
export async function runTransaction<T>(_db: unknown, fn: (tx: unknown) => Promise<T>): Promise<T> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const reads = new Map<string, string>();
    const ops: [string, string, Doc | null][] = [];
    const tx = {
      async get(r: { path: string }) {
        const snap = await getDoc(r);
        reads.set(r.path, JSON.stringify(cloud.docs.get(r.path) ?? null));
        return snap;
      },
      set(r: { path: string }, v: Doc) {
        if (hasUndefined(v)) throw fail('invalid-argument');
        ops.push(['set', r.path, structuredClone(v)]);
        return tx;
      },
      delete(r: { path: string }) {
        ops.push(['del', r.path, null]);
        return tx;
      },
    };
    const result = await fn(tx);
    if (cloud.hook) await cloud.hook('commit', ops.map((o) => o[1]).join(','));
    if ([...reads].some(([p, v]) => JSON.stringify(cloud.docs.get(p) ?? null) !== v)) continue;
    for (const [, p, v] of ops) if (!canWrite(p, v)) throw fail('permission-denied');
    for (const [op, p, v] of ops) {
      if (op === 'set') cloud.docs.set(p, stamp(v!));
      else cloud.docs.delete(p);
    }
    return result;
  }
  throw fail('aborted');
}

export async function setDoc(r: { path: string }, v: Doc) {
  const b = writeBatch();
  b.set(r, v);
  await b.commit();
}
export async function deleteDoc(r: { path: string }) {
  const b = writeBatch();
  b.delete(r);
  await b.commit();
}

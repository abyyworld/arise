// Accounts, with end-to-end encryption. No screens here; sync.ts draws them.
//
// Two kinds of account:
//   - email + password, the familiar kind;
//   - an account code (ARISE-XXXX-XXXX-XXXX-XXXX) + password, for people who want no personal
//     details on the server at all. Firebase still needs an email-shaped login, so the code is
//     turned into one at a domain that can never receive mail (.invalid).
//
// And two ways back in after a forgotten password, for email accounts:
//   - Recovery code (the default, and the only way for an account code): nobody else can ever
//     open the data. Losing both the password and the recovery code means nobody can.
//   - Email reset: Firebase's reset email. For it to open the data, the keys document also holds
//     the data key itself (`byEmail`), which only the database rules protect: Google, and whoever
//     runs the Firebase project, could read the data if they chose to. So could anyone who gets
//     into the account's email. These accounts still get a recovery code too.
//
// Anyone who gets into an account's email can have Firebase's reset page set a password, sign in
// with it and write whatever the rules allow: a `byEmail` of their own, or the recovery record's
// mark for Email reset. So neither is taken on trust (see emailWay and Knows).
//
// Firebase never sees the password itself, only a value derived from it (see lib/crypto.ts),
// except once after a reset email (see signIn), and the cloud only ever holds encrypted data.
//
// Cloud layout:
//   users/{uid}/arise/keys  the data key, wrapped by the password and by the recovery code (and,
//                           with Email reset, as it is), and by each passkey that can unlock it
//   users/{uid}/arise/signout  when the Player last chose "Sign out of all devices" (lib/session-cut.ts)
//   recovery/{login email}  the Firebase password, sealed with the recovery code, and whether the
//                           account uses Email reset. Anyone may read it (it's useless without the
//                           160-bit code); only its account can write it.

import * as C from './lib/crypto';
import * as K from './lib/keystore';
import { parseCut, type Cut } from './lib/session-cut';
import { FIREBASE, SIGN_IN_WITH } from './firebase-config.js';

type FB = typeof import('./lib/firebase');
type FBUser = import('firebase/auth').User;
type Auth = import('firebase/auth').Auth;
type DB = import('firebase/firestore/lite').Firestore;

export const configured = !!(FIREBASE && FIREBASE.apiKey && FIREBASE.projectId);
export const MIN_PASSWORD = 10;
const CODE_DOMAIN = 'code.arise.invalid';

let fb: FB | null = null;
let auth: Auth | null = null;
let db: DB | null = null;

export interface User {
  uid: string;
  email: string; // the Firebase login
  id: string; // what the Player types: their email, or their account code
}

export class AccountError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

// ---------- ids

export function loginEmail(id: string) {
  const n = C.normalizeId(id);
  return C.isAccountCode(n) ? `${n}@${CODE_DOMAIN}` : n;
}

// Signs in with an account code rather than an email.
export const usesCode = (id: string) => C.isAccountCode(C.normalizeId(id));

export function idOf(email: string) {
  const [local, domain] = String(email || '').split('@');
  return domain === CODE_DOMAIN ? local.toUpperCase() : email;
}

const userOf = (u: FBUser): User => ({ uid: u.uid, email: u.email || '', id: idOf(u.email || '') });

export function checkNewPassword(password: string, id: string) {
  if (password.length < MIN_PASSWORD) throw new AccountError('weak', `Use a password with at least ${MIN_PASSWORD} characters. It's the key to your data, so make it one you don't use anywhere else.`);
  if (C.normalizeId(password) === C.normalizeId(id)) throw new AccountError('weak', "Your password can't be the same as your email or account code.");
}

// ---------- Firebase

const listeners = new Set<(u: User | null) => void>();
let loading: Promise<void> | null = null;

// Loads Firebase (once) and tells `onChange` who is signed in, now and whenever it changes.
export async function load(onChange: (u: User | null) => void): Promise<void> {
  const known = listeners.has(onChange);
  listeners.add(onChange);
  if (!loading) loading = start();
  try {
    await loading;
  } catch (err) {
    loading = null;
    throw err;
  }
  if (!known) onChange(auth!.currentUser ? userOf(auth!.currentUser) : null);
}

async function start() {
  if (import.meta.env.MODE === 'sample') throw new AccountError('sample', 'This is the sample, so it has no account. Sign in on the real Arise.');
  try {
    fb = await import('./lib/firebase');
  } catch {
    throw new AccountError('offline', 'Could not load the sign-in module. Check your internet connection.');
  }
  const app = fb.initializeApp(FIREBASE);
  // No pop-up sign-in, so this works in the iPhone app too.
  auth = fb.initializeAuth(app, { persistence: [fb.indexedDBLocalPersistence, fb.browserLocalPersistence] });
  db = fb.getFirestore(app);
  await new Promise<void>((resolve) => {
    let first = true;
    fb!.onAuthStateChanged(auth!, (u) => {
      if (!first) for (const fn of listeners) fn(u ? userOf(u) : null);
      if (first) {
        first = false;
        resolve();
      }
    });
  });
}

export const firebase = () => {
  if (!fb || !db) throw new AccountError('not-loaded', 'Sign-in is still loading.');
  return { fb, db };
};

export const idToken = () => auth?.currentUser?.getIdToken() ?? Promise.resolve(null);
export const currentUid = () => auth?.currentUser?.uid ?? null;

const keysRef = (uid: string) => fb!.doc(db!, 'users', uid, 'arise', 'keys');
const recoveryRef = (email: string) => fb!.doc(db!, 'recovery', email);

interface Keys {
  v: 1;
  iter: number;
  byPassword: C.Sealed;
  byRecovery: C.Sealed;
  byEmail?: string; // Email reset only: the data key as it is (see C.rawKey)
  wasEmail?: true; // this key has been kept for Email reset (now or before): someone may have a copy
  byPasskey?: PasskeyWrap[]; // one per passkey that unlocks the data (see passkeys below)
}

// The data key wrapped by one passkey's own secret (C.passkeyKek). `id`: which passkey, as a hash
// of its credential id (see passkeySlot), so the wrap says nothing about the passkey itself.
export interface PasskeyWrap {
  id: string;
  iv: string;
  ct: string;
}

interface Recovery {
  uid: string;
  auth: C.Sealed;
  email?: true; // the account uses Email reset
}

async function readKeys(uid: string): Promise<Keys | null> {
  const snap = await fb!.getDoc(keysRef(uid));
  return snap.exists() ? (snap.data() as Keys) : null;
}

// False when the account was deleted on another device.
export const hasKeys = async (uid: string) => !!(await readKeys(uid));

// Whether this encrypted account still exists (anyone may check; see the recovery record). An
// account made again later with the same email has another uid. False when unsure.
export async function accountExists(email: string, uid: string) {
  try {
    const snap = await fb!.getDoc(recoveryRef(email));
    return snap.exists() && (snap.data() as { uid?: string }).uid === uid;
  } catch {
    return false;
  }
}

// The recovery record of the account with this login (anyone may read it, so this works before
// signing in).
async function readRecovery(email: string): Promise<Recovery | null> {
  const snap = await fb!.getDoc(recoveryRef(email));
  return snap.exists() ? (snap.data() as Recovery) : null;
}

// Whether `raw` is this key, which can't be read out: what one seals, the other opens.
async function sameKey(key: CryptoKey, raw: string) {
  try {
    await C.open(await C.keyFromRaw(raw), await C.seal(key, 'arise', 'same key'), 'same key');
    return true;
  } catch {
    return false;
  }
}

// Whether the account uses Email reset: the key kept for it is the account's own (`own`), and the
// recovery record says so too. Anyone who can sign in can write either (after a reset email,
// anyone who gets into the account's email can), and an older version of Arise on another device
// keeps one but not the other. Anything else is a Recovery code account, the more private way,
// and what's left of Email reset goes the next time the keys are written (`off`: there was some).
// `was`: this key has been kept in the cloud (now or before).
function emailWay(user: User, keys: Keys, rec: Recovery | null, own: boolean) {
  const marked = rec?.uid === user.uid && rec.email === true;
  const on = own && marked;
  return { on, off: !on && (!!keys.byEmail || marked), was: own || !!keys.wasEmail };
}
// The same, with the data key itself at hand (extractable).
async function emailWayWith(user: User, keys: Keys, dk: CryptoKey) {
  return emailWay(user, keys, await readRecovery(user.email), keys.byEmail === (await C.rawKey(dk)));
}

// How the signed-in account gets back in after a forgotten password, for the Account panel.
// `wasEmail`: its key has been kept for Email reset (now or before), so someone may have a copy.
// When the keys and the recovery record don't agree (see emailWay), Email reset goes, from both
// in one go: `turnedOff` says so, for the Player to hear about it.
export type Way = 'email' | 'code';
export interface WayInfo {
  way: Way;
  wasEmail: boolean;
  turnedOff: boolean;
}
export async function resetWay(user: User): Promise<WayInfo> {
  const key = await deviceKey(user.uid);
  if (!key) throw new AccountError('state', 'Sign in again first.');
  const look = async (keys: Keys | null, rec: Recovery | null) => {
    if (!keys) throw new AccountError('state', 'Sign in again first.');
    return { keys, rec, ...emailWay(user, keys, rec, !!keys.byEmail && (await sameKey(key, keys.byEmail))) };
  };
  const keys = await readKeys(user.uid);
  // A Recovery code account: nothing more to check. (A mark for Email reset on its recovery
  // record, with no key kept for it, goes the next time the keys are written: see emailWay.)
  if (keys && !keys.byEmail) return { way: 'code', wasEmail: !!keys.wasEmail, turnedOff: false };
  const now = await look(keys, await readRecovery(user.email));
  if (!now.off) return { way: now.on ? 'email' : 'code', wasEmail: now.was, turnedOff: false };
  return fb!.runTransaction(db!, async (tx): Promise<WayInfo> => {
    const ks = await tx.get(keysRef(user.uid));
    const rs = await tx.get(recoveryRef(user.email));
    const { keys, rec, on, off, was } = await look(ks.exists() ? (ks.data() as Keys) : null, rs.exists() ? (rs.data() as Recovery) : null);
    if (!off) return { way: on ? 'email' : 'code', wasEmail: was, turnedOff: false };
    const { byEmail: _b, wasEmail: _w, ...rest } = keys;
    tx.set(keysRef(user.uid), was ? { ...rest, wasEmail: true } : rest);
    if (rec?.uid === user.uid && 'email' in rec) tx.set(recoveryRef(user.email), { uid: rec.uid, auth: rec.auth } satisfies Recovery);
    return { way: 'code', wasEmail: was, turnedOff: true };
  });
}

// Things the Player has to write down, shown once.
export interface Setup {
  recoveryCode: string;
  accountCode?: string;
  byEmail?: boolean; // the account uses Email reset, so the code isn't the only way back
  wasEmail?: boolean; // the key has been kept for Email reset (see WayInfo)
}

// `reset`: Firebase had a password set from a reset email, and now has this one.
// `emailOff`: Email reset was turned off, as what was left of it didn't fit (see emailWay).
// `otherKey`: the key kept for Email reset wasn't used, as it isn't the account's own as far as
// this device can tell (see Knows).
// `locked`: a passkey signed in, but couldn't unlock the data on this device, so the password is
// needed once (`willWrap`: and from then on the passkey unlocks it too).
export type Result =
  | { user: User; setup?: Setup; reset?: boolean; emailOff?: boolean }
  | { user: User; needsRecovery: true; otherKey?: boolean }
  | { user: User; locked: true; willWrap?: boolean };

// A new data key, wrapped by the password and by a new recovery code. `dataKey` re-wraps an
// existing key instead (a new recovery code for the same data). `byEmail` also keeps the key as
// it is, for Email reset (`dataKey` must be extractable then); without it, any such copy goes.
// `wasEmail`: it was kept so before (the keys say so from then on, see WayInfo).
async function createKeys(user: User, master: C.Master, dataKey?: CryptoKey, { byEmail = false, wasEmail = false } = {}): Promise<Setup> {
  const dk = dataKey || (await C.newDataKey());
  const recoveryCode = C.newRecoveryCode();
  const rk = await C.recoveryKek(recoveryCode);
  const keys: Keys = { v: 1, iter: C.KDF_ITERATIONS, byPassword: await C.wrapKey(dk, master.kek, user.uid), byRecovery: await C.wrapKey(dk, rk, user.uid) };
  if (byEmail) keys.byEmail = await C.rawKey(dk);
  if (byEmail || wasEmail) keys.wasEmail = true;
  // The same data key: each passkey's wrap of it still fits, so they stay.
  if (dataKey) {
    const before = await readKeys(user.uid).catch(() => null);
    if (before?.byPasskey?.length) keys.byPasskey = before.byPasskey;
  }
  const rec: Recovery = { uid: user.uid, auth: await C.seal(rk, master.auth, `recovery/${user.uid}`) };
  if (byEmail) rec.email = true;
  const batch = fb!.writeBatch(db!);
  batch.set(keysRef(user.uid), keys);
  batch.set(recoveryRef(user.email), rec);
  try {
    await batch.commit();
  } catch (err) {
    // The reply can be lost after the keys were saved. If what's there now is exactly this
    // attempt's, it worked (and its recovery code is the one to show).
    const now = await readKeys(user.uid).catch(() => null);
    if (!now || JSON.stringify(now.byRecovery) !== JSON.stringify(keys.byRecovery)) throw err;
  }
  await keep(user, keys, master);
  return { recoveryCode, ...(byEmail ? { byEmail } : {}), ...(keys.wasEmail ? { wasEmail: true } : {}) };
}

// Keep a copy of the data key on this device that can be used but never read out.
async function keep(user: User, keys: Keys, master: C.Master) {
  const key = await C.unwrapKey(keys.byPassword, master.kek, user.uid);
  recent = { uid: user.uid, master, at: Date.now() };
  await K.saveKey({ uid: user.uid, id: user.id, key });
}

// ---------- connecting another device (link-device.ts)
//
// The key this device keeps can't be read out (lib/keystore.ts), so handing the account to another
// device takes the password: just typed (kept in memory only, for ten minutes, so the phone can
// follow right after signing in), or typed again.
const RECENT = 10 * 60_000;
let recent: { uid: string; master: C.Master; at: number } | null = null;
export interface Handover {
  uid: string;
  user: User;
  master: C.Master;
}
export const canHandOver = (user: User) => !!recent && recent.uid === user.uid && Date.now() - recent.at < RECENT;
export async function readyHandOver(user: User, password = ''): Promise<Handover> {
  if (!password && canHandOver(user)) return { uid: user.uid, user, master: recent!.master };
  const master = await C.deriveMaster(password, user.id);
  const keys = await readKeys(user.uid);
  if (!keys) throw new AccountError('state', 'Sign in again first.');
  await C.unwrapKey(keys.byPassword, master.kek, user.uid); // a wrong password throws 'wrong-key'
  return { uid: user.uid, user, master };
}
// Only once the person said yes: the login's value and the data key, sealed right away.
export async function handOver({ user, master }: Handover) {
  const keys = await readKeys(user.uid);
  if (!keys || auth?.currentUser?.uid !== user.uid) throw new AccountError('state', 'Sign in again first.');
  const dk = await C.unwrapKey(keys.byPassword, master.kek, user.uid, { extractable: true });
  return { id: user.id, email: user.email, uid: user.uid, auth: master.auth, key: await C.rawKey(dk) };
}
// On the new device.
export async function signInWithHandover(a: { email: string; uid: string; auth: string; key: string }): Promise<Result> {
  const key = await C.keyFromRaw(a.key);
  const cred = await fb!.signInWithEmailAndPassword(auth!, a.email, a.auth);
  const user = userOf(cred.user);
  if (user.uid !== a.uid) throw new AccountError('state', 'That was for another account. Try again with a new code.');
  await K.saveKey({ uid: user.uid, id: user.id, key });
  return { user };
}

export const deviceKey = async (uid: string) => (await K.loadKey(uid))?.key ?? null;

export const isWrongPassword = (err: unknown) => /invalid-credential|invalid-login-credentials|wrong-password|user-not-found/.test(String((err as { code?: string })?.code));

// ---------- sign up, sign in

// `byEmail`: the Player chose Email reset (only for an email account).
export async function signUp({ email, password, noEmail, byEmail }: { email?: string; password: string; noEmail?: boolean; byEmail?: boolean }): Promise<Result> {
  const id = noEmail ? C.newAccountCode() : C.normalizeId(email || '');
  if (!noEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(id)) throw new AccountError('auth/invalid-email', "That email address doesn't look right.");
  checkNewPassword(password, id);
  const master = await C.deriveMaster(password, id);
  const cred = await fb!.createUserWithEmailAndPassword(auth!, loginEmail(id), master.auth);
  const user = userOf(cred.user);
  let setup: Setup;
  try {
    setup = await createKeys(user, master, undefined, { byEmail: !noEmail && !!byEmail });
  } catch (err) {
    // A half-made account can't be used (an account code was never even shown): remove it, so
    // trying again starts afresh. Only if it's still half-made: another device may have finished
    // it meanwhile (signing in does), or the keys did land after all.
    const finished = await readKeys(user.uid).then(
      (k) => !!k,
      () => true,
    );
    if (!finished) await fb!.deleteUser(cred.user).catch(() => {});
    throw err;
  }
  return { user, setup: { ...setup, ...(noEmail ? { accountCode: user.id } : {}) } };
}

// ---------- sign in with Google (web only, opt-in, less private)
//
// A second way into a normal email account, never a way around its password: Google only proves
// who is signing in to Firebase (an ID token from signin-google.ts, with no Google script in
// Arise). The data key stays wrapped by the Arise password (and the recovery code), so it still
// has to be typed once on each device, and neither Google, nor anyone who gets into that Google
// account, can open the data. Google does learn that the person uses Arise, which is why it's
// marked less private.
//
// A new account made this way gets the email login too (the same email, and the value derived
// from the Arise password, like any email account), so the phone apps sign in with email and
// password as usual. For an existing account whose login Firebase took away when Google signed
// in with the same email (it does that for an email it hasn't verified), unlocking puts the
// email login back (see unlockWith).

export type Provider = 'google';
export const PROVIDER_NAME: Record<Provider, string> = { google: 'Google' };
const PROVIDER_ID: Record<Provider, string> = { google: 'google.com' };
// The ones set up (firebase-config.js), in a browser only.
export const providers = (native = false): Provider[] => (native || !configured || !SIGN_IN_WITH?.google ? [] : ['google']);

const credentialOf = (_p: Provider, idToken: string) => fb!.GoogleAuthProvider.credential(idToken);

// Which of these the signed-in login can use.
export function linked(): Provider[] {
  const ids = new Set((auth?.currentUser?.providerData || []).map((x) => x.providerId));
  return (Object.keys(PROVIDER_ID) as Provider[]).filter((p) => ids.has(PROVIDER_ID[p]));
}
const hasPasswordLogin = () => (auth?.currentUser?.providerData || []).some((x) => x.providerId === 'password');

// Signs in to Firebase with the ID token. `fresh`: no Arise account behind this login yet (make
// one with makeWith).
// Whose token it is, before Firebase sees it. An email that has an Arise account already is
// opened with its Arise password, never by handing Firebase the token first: Google vouches for
// the email, so Firebase would take the account's email login away at once (it never checked that
// email itself), and the right password would be refused on every other device until someone
// unlocked it here. Null: no account with that email, or this device can't tell.
export async function accountOf(idToken: string): Promise<User | null> {
  let email = '';
  try {
    const part = idToken.split('.')[1] || '';
    email = C.normalizeId(String(JSON.parse(new TextDecoder().decode(C.fromB64url(part))).email || ''));
  } catch {}
  const rec = email ? await readRecovery(email).catch(() => null) : null;
  return rec?.uid ? { uid: rec.uid, email, id: idOf(email) } : null;
}
// After the Arise password opened the account: Google signs in to it too from now on. Linking
// from inside keeps the email login. (Linked already: nothing to do.)
export const linkAfter = (p: Provider, idToken: string) => link(p, idToken).catch(() => {});

export async function signInWith(p: Provider, idToken: string): Promise<{ user: User; fresh: boolean }> {
  const cred = await fb!.signInWithCredential(auth!, credentialOf(p, idToken));
  const user = userOf(cred.user);
  if (!user.email) {
    await fb!.signOut(auth!).catch(() => {});
    throw new AccountError('no-email', `${PROVIDER_NAME[p]} didn't share an email address, so Arise can't make an account with it. Sign up with an email instead.`);
  }
  return { user, fresh: !(await readKeys(user.uid)) };
}

// A new account behind a login made with Google: the Arise password wraps a new data key (with a
// recovery code, as always), and becomes the email login's password too.
export async function makeWith(user: User, password: string): Promise<Result> {
  checkNewPassword(password, user.id);
  const master = await C.deriveMaster(password, user.id);
  const current = auth!.currentUser;
  if (current?.uid !== user.uid) throw new AccountError('signed-out', 'You were signed out on this device. Sign in again, then try again.');
  if (await readKeys(user.uid)) throw new AccountError('exists', 'This account was set up on another device meanwhile. Type its Arise password instead.');
  if (!hasPasswordLogin()) await giveLogin(user, master.auth);
  return { user, setup: await createKeys(user, master) };
}

// An account that has its keys: the Arise password opens them here. Puts the email login back if
// Firebase took it away (see above): the same derived value, so nothing else changes.
// The email login, for an account Google signed in to. Linking can be refused because the email is
// in use, by this very account: then setting its password does the same.
async function giveLogin(user: User, password: string) {
  const current = auth!.currentUser!;
  try {
    await fb!.linkWithCredential(current, fb!.EmailAuthProvider.credential(user.email, password));
  } catch {
    await fb!.updatePassword(current, password);
  }
}

export async function unlockWith(user: User, password: string): Promise<Result> {
  const result = await unlock(user, password);
  if (!hasPasswordLogin() && auth!.currentUser?.uid === user.uid) {
    const master = await C.deriveMaster(password, user.id);
    await giveLogin(user, master.auth).catch(() => {});
  }
  return result;
}

// The Arise password is forgotten, but Google just showed who it is: the recovery code opens the
// data and sets a new password. The email login may be gone (Firebase takes it away, see above),
// so this never signs in with it, and puts it back with the new password.
export async function recoverWith(user: User, recoveryCode: string, newPassword: string): Promise<Result> {
  checkNewPassword(newPassword, user.id);
  const current = auth!.currentUser;
  if (current?.uid !== user.uid) throw new AccountError('signed-out', 'You were signed out on this device. Sign in again, then try again.');
  const rk = await C.recoveryKek(recoveryCode);
  const keys = await readKeys(user.uid);
  if (!keys) throw new AccountError('state', "This account's keys are missing. Sign in again first.");
  let dk: CryptoKey;
  try {
    dk = await C.unwrapKey(keys.byRecovery, rk, user.uid, { extractable: true });
  } catch {
    throw new AccountError('wrong-code', "That recovery code isn't the right one for this account.");
  }
  const master = await C.deriveMaster(newPassword, user.id);
  if (hasPasswordLogin()) await fb!.updatePassword(current, master.auth);
  else await giveLogin(user, master.auth);
  const emailOff = await rewrap(user, keys, dk, master, rk);
  return emailOff ? { user, emailOff } : { user };
}

// Signed in already: let Google sign in to this account too, or not any more.
export async function link(p: Provider, idToken: string) {
  if (!auth?.currentUser) throw new AccountError('signed-out', 'Sign in first.');
  await fb!.linkWithCredential(auth.currentUser, credentialOf(p, idToken));
}
export async function unlinkProvider(p: Provider) {
  if (!auth?.currentUser) throw new AccountError('signed-out', 'Sign in first.');
  // Never the last way in: the email login stays.
  if (!hasPasswordLogin()) throw new AccountError('last-login', 'Unlock your data with your password once first, so your email and password still work.');
  await fb!.unlink(auth.currentUser, PROVIDER_ID[p]);
}

// ---------- passkeys (web only, as private as the password)
//
// A passkey (Face ID, Touch ID, Windows Hello, a phone) signs in instead of the password. Firebase
// has no passkeys, so Arise's small passkey helper (worker/passkey, through passkey.ts) checks the
// passkey and hands back a Firebase custom token for its account. It only learns which account a
// passkey belongs to.
//
// Unlocking: where the browser and passkey can (the WebAuthn `prf` extension), the passkey makes
// a secret on the device that never leaves it, and the data key is wrapped by it too, one wrap
// per passkey, next to the password's and the recovery code's (C.passkeyKek). Without it, the
// passkey signs in and the password unlocks the data once on that device, as after any sign-in.
// Removing a passkey removes its wrap.

export const MAX_PASSKEYS = 10; // firestore.rules keeps at most this many wraps

// Which passkey a wrap belongs to: a hash of its credential id (base64url), 43 characters.
export async function passkeySlot(credentialId: string): Promise<string> {
  return C.toB64url(await crypto.subtle.digest('SHA-256', C.fromB64url(credentialId)));
}
const wrapLabel = (uid: string, slot: string) => `passkey/${uid}/${slot}`;

// A passkey signed in with a secret but has no wrap yet: the password, once typed (see unlock),
// adds it.
let passkeyPending: { uid: string; slot: string; secret: Uint8Array } | null = null;

// Adds (or replaces) this passkey's wrap, keeping the others. In one go with what's there, so a
// wrap added on another device meanwhile stays too.
async function addWrap(user: User, dk: CryptoKey, slot: string, secret: Uint8Array) {
  const wrapped = await C.wrapKey(dk, await C.passkeyKek(secret), wrapLabel(user.uid, slot));
  await fb!.runTransaction(db!, async (tx) => {
    const snap = await tx.get(keysRef(user.uid));
    if (!snap.exists()) throw new AccountError('state', 'Sign in again first.');
    const keys = snap.data() as Keys;
    const others = (keys.byPasskey || []).filter((w) => w.id !== slot);
    if (others.length >= MAX_PASSKEYS) throw new AccountError('too-many', `An account can have at most ${MAX_PASSKEYS} passkeys. Remove one first.`);
    tx.set(keysRef(user.uid), { ...keys, byPasskey: [...others, { id: slot, ...wrapped }] } satisfies Keys);
  });
}

// Signs in to Firebase with the helper's custom token, then unlocks the data with the passkey's
// secret if it has a wrap. `secret`: what the passkey made on the device (null where it can't).
export async function signInWithPasskey(token: string, credentialId: string, secret: Uint8Array | null): Promise<Result> {
  const cred = await fb!.signInWithCustomToken(auth!, token);
  const user = userOf(cred.user);
  const gone = new AccountError('gone', "This passkey's account no longer exists. You can delete the passkey from your device's passwords.");
  // Firebase makes a new, empty login for an account that was deleted: that one goes again.
  if (!user.email) {
    await fb!.deleteUser(cred.user).catch(() => {});
    await fb!.signOut(auth!).catch(() => {});
    throw gone;
  }
  const keys = await readKeys(user.uid);
  if (!keys) {
    await fb!.signOut(auth!).catch(() => {});
    throw gone;
  }
  const slot = await passkeySlot(credentialId);
  const wrap = keys.byPasskey?.find((w) => w.id === slot);
  passkeyPending = null;
  if (secret && wrap) {
    try {
      const key = await C.unwrapKey(wrap, await C.passkeyKek(secret), wrapLabel(user.uid, slot));
      await K.saveKey({ uid: user.uid, id: user.id, key });
      return { user };
    } catch {
      // A wrap that doesn't open (made by another passkey with this id, or damaged): the password
      // unlocks the data, and makes a new one.
    }
  }
  if (secret) passkeyPending = { uid: user.uid, slot, secret: new Uint8Array(secret) };
  return { user, locked: true, ...(secret ? { willWrap: true } : {}) };
}

// Adding a passkey, in two steps so the passkey's own prompt comes straight from a tap: first the
// password is checked (and Firebase's sign-in renewed, as the helper asks for a fresh one), which
// keeps the data key at hand for a few minutes; then, once the passkey is made, its wrap.
let adding: { uid: string; dk: CryptoKey; until: number } | null = null;
const ADDING_MS = 5 * 60_000;

export async function readyPasskey(user: User, password: string) {
  const master = await C.deriveMaster(password, user.id);
  const keys = await readKeys(user.uid);
  if (!keys) throw new AccountError('state', 'Sign in again first.');
  const dk = await C.unwrapKey(keys.byPassword, master.kek, user.uid, { extractable: true }); // a wrong password throws 'wrong-key'
  await reauthenticate(user, master);
  adding = { uid: user.uid, dk, until: Date.now() + ADDING_MS };
}
export const passkeyReady = (uid: string) => !!adding && adding.uid === uid && adding.until > Date.now();
export function endPasskey() {
  adding = null;
}

// The new passkey's wrap, with its secret (null: it can't unlock, so it only signs in).
export async function wrapForPasskey(user: User, credentialId: string, secret: Uint8Array | null): Promise<boolean> {
  if (!passkeyReady(user.uid)) throw new AccountError('state', 'That took too long. Type your password again.');
  const { dk } = adding!;
  if (!secret) return false;
  await addWrap(user, dk, await passkeySlot(credentialId), secret);
  return true;
}

// Which passkeys (by credential id) unlock the data, from the keys.
export async function passkeysThatUnlock(user: User, credentialIds: string[]): Promise<Set<string>> {
  const keys = await readKeys(user.uid);
  const slots = new Set((keys?.byPasskey || []).map((w) => w.id));
  const out = new Set<string>();
  for (const id of credentialIds) if (slots.has(await passkeySlot(id))) out.add(id);
  return out;
}

// Removes a passkey's wrap (before the helper forgets the passkey: a passkey left without its
// wrap only signs in, never the other way round).
export async function dropPasskeyWrap(user: User, credentialId: string) {
  const slot = await passkeySlot(credentialId);
  await fb!.runTransaction(db!, async (tx) => {
    const snap = await tx.get(keysRef(user.uid));
    if (!snap.exists()) return;
    const keys = snap.data() as Keys;
    if (!keys.byPasskey?.some((w) => w.id === slot)) return;
    const { byPasskey, ...rest } = keys;
    const left = byPasskey.filter((w) => w.id !== slot);
    tx.set(keysRef(user.uid), (left.length ? { ...rest, byPasskey: left } : rest) satisfies Keys);
  });
}

// Pending state when the password works but the data key can't be opened with it (the password
// was set from a reset email that Arise didn't send, or a password change was interrupted). The
// recovery code fixes it.
let repairing: { user: User; master: C.Master } | null = null;

// What this device knows of an account (sync.ts keeps it), for a sign-in after a reset email.
// Anyone who gets into an account's email can set a password and sign in, then mark the account
// for Email reset and put in a key of their own, so that the data goes up under a key they know.
export interface Knows {
  // This device knows the account as a Recovery code account: it never sends a typed password.
  codeOnly(uid: string): boolean;
  // Whether this can be the account's own data key, as far as this device can tell.
  ownKey(uid: string, key: CryptoKey): Promise<boolean>;
}
const NOTHING: Knows = { codeOnly: () => false, ownKey: async () => false };

export const CODE_ONLY =
  "That password didn't work. This device knows your account as one with a recovery code, so it never uses a password set from a reset email. If you set one, use Forgot password? with your recovery code, or sign in on another device first. If you didn't, someone who got into your email may have.";

// The same password can arrive as other bytes: a space pasted along with it, or an accented letter
// that another keyboard makes in two parts. Only when it was refused as it is.
export async function signIn(id: string, password: string, knows: Knows = NOTHING): Promise<Result> {
  const [first, ...others] = new Set([password, password.trim(), password.trim().normalize('NFC'), password.trim().normalize('NFD')]);
  try {
    return await signInAs(id, first, knows);
  } catch (err) {
    if (!isWrongPassword(err)) throw err;
    for (const p of others) {
      try {
        return await signInAs(id, p, knows);
      } catch (e) {
        if (!isWrongPassword(e)) throw e;
      }
    }
    throw err;
  }
}
async function signInAs(id: string, password: string, knows: Knows): Promise<Result> {
  const email = loginEmail(id);
  const master = await C.deriveMaster(password, id);
  let cred;
  let reset = false;
  try {
    cred = await fb!.signInWithEmailAndPassword(auth!, email, master.auth);
  } catch (err) {
    // An Email reset account whose password was just set on Firebase's reset page: Firebase holds
    // that password as it was typed there. Only for those accounts, and only after the usual
    // sign-in failed, is the typed password itself sent to Firebase. Never where this device knows
    // the account uses a recovery code: the recovery record's mark could be someone else's.
    if (!isWrongPassword(err) || C.isAccountCode(id)) throw err;
    const rec = await readRecovery(email).catch(() => null);
    if (rec?.email !== true) throw err;
    if (knows.codeOnly(rec.uid)) throw new AccountError('code-only', CODE_ONLY);
    try {
      cred = await fb!.signInWithEmailAndPassword(auth!, email, password);
    } catch {
      throw err;
    }
    // From here Firebase holds the derived value again, so the typed password is never sent
    // again. If this is cut off, sign out again, so trying again starts from the same place.
    try {
      await fb!.updatePassword(cred.user, master.auth);
    } catch (e) {
      await fb!.signOut(auth!).catch(() => {});
      throw e;
    }
    reset = true;
  }
  const user = userOf(cred.user);
  const keys = await readKeys(user.uid);
  if (!keys) return { user, setup: await createKeys(user, master) }; // sign-up was interrupted
  try {
    await keep(user, keys, master);
  } catch {
    // The password works but doesn't open the key: it was set from a reset email, or a password
    // change was cut off. With Email reset the key is at hand, and is wrapped for this password
    // now. That needs a new recovery code too (see changePassword). Otherwise only the recovery
    // code opens it. The key kept for Email reset is only used if the recovery record says Email
    // reset too, and if this device can't tell it isn't the account's own (see Knows).
    const rec = await readRecovery(email);
    const raw = rec?.uid === user.uid && rec.email === true ? keys.byEmail : undefined;
    const dk = raw ? await C.keyFromRaw(raw, { extractable: true }).catch(() => null) : null;
    if (!dk || !(await knows.ownKey(user.uid, dk))) {
      repairing = { user, master };
      return dk ? { user, needsRecovery: true, otherKey: true } : { user, needsRecovery: true };
    }
    return { user, setup: await createKeys(user, master, dk, { byEmail: true }), reset: true };
  }
  return reset ? { user, reset } : { user };
}

// Signed in already (the session outlived this device's key): the password opens the key again.
export async function unlock(user: User, password: string): Promise<Result> {
  const master = await C.deriveMaster(password, user.id);
  const keys = await readKeys(user.uid);
  if (keys) {
    await keep(user, keys, master); // a wrong password throws 'wrong-key'
    // Signed in with a passkey that has a secret but no wrap yet: it unlocks the data from now on.
    const p = passkeyPending;
    passkeyPending = null;
    if (p?.uid === user.uid) await addWrap(user, await C.unwrapKey(keys.byPassword, master.kek, user.uid, { extractable: true }), p.slot, p.secret).catch(() => {});
    return { user };
  }
  // No keys: making them was interrupted (sign-up). Firebase checks the password first.
  try {
    await fb!.reauthenticateWithCredential(auth!.currentUser!, fb!.EmailAuthProvider.credential(user.email, master.auth));
  } catch (err) {
    if (isWrongPassword(err)) throw new AccountError('wrong-key', "That password isn't right.");
    throw err;
  }
  return { user, setup: await createKeys(user, master) };
}

// Finish a sign-in that needed the recovery code (see `repairing`).
export async function repair(recoveryCode: string): Promise<Result> {
  if (!repairing) throw new AccountError('state', 'Sign in again first.');
  const { user, master } = repairing;
  const rk = await C.recoveryKek(recoveryCode);
  const keys = await readKeys(user.uid);
  if (!keys) throw new AccountError('state', 'Sign in again first.');
  const dk = await C.unwrapKey(keys.byRecovery, rk, user.uid, { extractable: true });
  const emailOff = await rewrap(user, keys, dk, master, rk);
  repairing = null;
  return emailOff ? { user, emailOff } : { user };
}

// The key wrapped for a new password, with the same recovery code, and Email reset as it was if
// it was really on (see emailWay). Returns whether what was left of it went.
async function rewrap(user: User, keys: Keys, dk: CryptoKey, master: C.Master, rk: CryptoKey) {
  const { on, off, was } = await emailWayWith(user, keys, dk);
  const { byEmail: _b, wasEmail: _w, ...rest } = keys;
  const next: Keys = { ...rest, byPassword: await C.wrapKey(dk, master.kek, user.uid) };
  if (on) next.byEmail = keys.byEmail;
  if (was) next.wasEmail = true;
  const rec: Recovery = { uid: user.uid, auth: await C.seal(rk, master.auth, `recovery/${user.uid}`) };
  if (on) rec.email = true;
  const batch = fb!.writeBatch(db!);
  batch.set(keysRef(user.uid), next);
  batch.set(recoveryRef(user.email), rec);
  await batch.commit();
  await keep(user, next, master);
  return off;
}

// ---------- forgotten password

// `emailPassword`: a password set from a reset email. Firebase holds that one then (as it was
// typed there), so the recovery code alone can't sign in. It's sent to Firebase only when the
// Player types it in, and only after the recovery code's sign-in failed.
export async function recover({ id, recoveryCode, newPassword, emailPassword = '' }: { id: string; recoveryCode: string; newPassword: string; emailPassword?: string }): Promise<Result> {
  checkNewPassword(newPassword, id);
  if (!fb) throw new AccountError('not-loaded', 'Sign-in is still loading.');
  const email = loginEmail(id);
  const rk = await C.recoveryKek(recoveryCode);
  const snap = await fb.getDoc(recoveryRef(email));
  if (!snap.exists()) throw new AccountError('no-account', C.isAccountCode(id) ? `There's no account with the code ${id}.` : `There's no account for ${id}.`);
  const rec = snap.data() as Recovery;
  let oldAuth: string;
  try {
    oldAuth = await C.open(rk, rec.auth, `recovery/${rec.uid}`);
  } catch {
    throw new AccountError('wrong-code', "That recovery code isn't the right one for this account.");
  }
  let cred;
  try {
    cred = await fb.signInWithEmailAndPassword(auth!, email, oldAuth);
  } catch (err) {
    if (!isWrongPassword(err)) throw err;
    // The password was set somewhere else since the code was made (a reset email), or the login
    // was deleted in a way that left its recovery record behind (in the Firebase console). Firebase
    // doesn't say which. (An account code has no email, so no reset email either.)
    if (usesCode(id)) throw new AccountError('reset-elsewhere', `The recovery code can't sign in to ${id}. Maybe the account was deleted. Then make a new one with "New here? Create an account".`);
    const elsewhere = new AccountError(
      'reset-elsewhere',
      `The recovery code can't sign in to ${id}. Maybe its password was set from a reset email. Then type that password in "Password from the reset email" too. Or maybe the account was deleted. Then make it again with "New here? Create an account". The data on this device can go into it.`,
    );
    if (!emailPassword) throw elsewhere;
    try {
      cred = await fb.signInWithEmailAndPassword(auth!, email, emailPassword);
    } catch (e) {
      if (isWrongPassword(e)) throw elsewhere;
      throw e;
    }
  }
  const user = userOf(cred.user);
  const keys = await readKeys(user.uid);
  if (!keys) throw new AccountError('state', "This account's keys are missing. Sign in with your password instead.");
  const dk = await C.unwrapKey(keys.byRecovery, rk, user.uid, { extractable: true });
  const master = await C.deriveMaster(newPassword, user.id);
  // Firebase first; if saving the new wrap fails after this, the recovery code repairs it next time.
  await fb.updatePassword(cred.user, master.auth);
  const emailOff = await rewrap(user, keys, dk, master, rk);
  return emailOff ? { user, emailOff } : { user };
}

// Only for accounts that chose Email reset: their key is kept for it, so the password set from
// the email opens the data again (see signIn). Any other account never gets one from the app,
// because a reset can't open its data.
export async function resetByEmail(id: string) {
  if (!fb) throw new AccountError('not-loaded', 'Sign-in is still loading.');
  const email = loginEmail(id);
  if (C.isAccountCode(id)) throw new AccountError('no-email', 'Accounts with an account code have no email. Use your recovery code.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AccountError('auth/invalid-email', "That email address doesn't look right.");
  const rec = await readRecovery(email);
  if (!rec) throw new AccountError('no-account', `There's no account for ${id}.`);
  // Only the record can tell before signing in, and it may be out of step with the keys (see
  // emailWay), so this doesn't say "end-to-end encrypted". Signing in never uses a key kept for
  // Email reset without the record's mark.
  if (rec.email !== true) throw new AccountError('encrypted', "Your account uses a recovery code, not Email reset, so a reset email can't open your data. Use your recovery code instead.");
  await fb.sendPasswordResetEmail(auth!, email);
}

// ---------- changes while signed in

export async function changePassword(user: User, oldPassword: string, newPassword: string) {
  checkNewPassword(newPassword, user.id);
  const old = await C.deriveMaster(oldPassword, user.id);
  const keys = await readKeys(user.uid);
  if (!keys) throw new AccountError('state', 'Sign in again first.');
  const dk = await C.unwrapKey(keys.byPassword, old.kek, user.uid, { extractable: true });
  const way = await emailWayWith(user, keys, dk);
  const current = auth!.currentUser!;
  await fb!.reauthenticateWithCredential(current, fb!.EmailAuthProvider.credential(user.email, old.auth));
  const master = await C.deriveMaster(newPassword, user.id);
  await fb!.updatePassword(current, master.auth);
  // The recovery record must hold the new Firebase password, but only the old code can seal it,
  // so a password change also issues a new recovery code. Email reset stays as it was.
  return createKeys(user, master, dk, { byEmail: way.on, wasEmail: way.was });
}

export async function newRecoveryCode(user: User, password: string): Promise<Setup> {
  const master = await C.deriveMaster(password, user.id);
  const keys = await readKeys(user.uid);
  if (!keys) throw new AccountError('state', 'Sign in again first.');
  const dk = await C.unwrapKey(keys.byPassword, master.kek, user.uid, { extractable: true });
  // Firebase checks it too: a login deleted elsewhere can still write for a while with this
  // device's session, and must never write over the recovery record of its email's new account.
  await reauthenticate(user, master);
  const way = await emailWayWith(user, keys, dk);
  return createKeys(user, master, dk, { byEmail: way.on, wasEmail: way.was });
}

// Switches how the account gets back in after a forgotten password. To Email reset: the key is
// kept as it is too, and the recovery code stays. To Recovery code: that copy of the key is
// deleted, and there's a new recovery code to save (returned), as it's now the only way back.
// The data key itself stays the same, so from then on the keys say it was kept (see WayInfo).
export async function setResetWay(user: User, password: string, way: Way): Promise<Setup | null> {
  if (way === 'email' && usesCode(user.id)) throw new AccountError('no-email', 'Accounts with an account code have no email, so they use a recovery code.');
  const master = await C.deriveMaster(password, user.id);
  const keys = await readKeys(user.uid);
  if (!keys) throw new AccountError('state', 'Sign in again first.');
  const dk = await C.unwrapKey(keys.byPassword, master.kek, user.uid, { extractable: true });
  await reauthenticate(user, master); // see newRecoveryCode
  if (way === 'code') return createKeys(user, master, dk, { wasEmail: (await emailWayWith(user, keys, dk)).was });
  const rec = await readRecovery(user.email);
  // No recovery record of this account's to mark (it was never saved): a new code makes one.
  if (rec?.uid !== user.uid) return createKeys(user, master, dk, { byEmail: true });
  const batch = fb!.writeBatch(db!);
  batch.set(keysRef(user.uid), { ...keys, byEmail: await C.rawKey(dk), wasEmail: true } satisfies Keys);
  batch.set(recoveryRef(user.email), { uid: rec.uid, auth: rec.auth, email: true } satisfies Recovery);
  await batch.commit();
  return null;
}

// Checks the password and refreshes the sign-in, which Firebase wants before deleting an account.
// Only reachable with this device's key, so the account is always encrypted by then. Throws
// 'gone' when the login itself no longer exists (its deletion went through, but the reply never
// came), whatever the password.
export async function confirmPassword(user: User, password: string) {
  await reauthenticate(user, await C.deriveMaster(password, user.id));
}

async function reauthenticate(user: User, master: C.Master) {
  try {
    await fb!.reauthenticateWithCredential(auth!.currentUser!, fb!.EmailAuthProvider.credential(user.email, master.auth));
  } catch (err) {
    if (await loginGone(user, err)) throw new AccountError('gone', 'This account no longer exists.');
    // Checking ended this device's session (see loginGone), or it's another account's now (in
    // another window of the app): the way on is to sign in again.
    if (auth!.currentUser?.uid !== user.uid) throw new AccountError('signed-out', 'You were signed out on this device. Sign in again, then try again.');
    if (isWrongPassword(err)) throw new AccountError('wrong-key', "That password isn't right.");
    throw err;
  }
}

// Whether a failed check of the signed-in login's password means the login is gone. Firebase
// says so outright, or (with email enumeration protection on) only "wrong email or password".
// Then renewing this session tells: that fails for a deleted login, and signs this device out.
// It fails the same way after the password was changed on another device, so the recovery
// record decides: deleting an account removes it before the login, a new password rewrites it.
async function loginGone(user: User, err: unknown) {
  const code = (e: unknown) => String((e as { code?: string })?.code);
  // Only about this login while this device is still signed in to it: once another window of the
  // app has signed in to another account, its password doesn't fit that one either.
  if (/user-not-found|user-mismatch/.test(code(err))) return auth!.currentUser?.uid === user.uid;
  if (!isWrongPassword(err)) return false;
  try {
    await auth!.currentUser?.getIdToken(true);
    return false;
  } catch (e) {
    if (!/user-token-expired/.test(code(e))) return false;
  }
  const snap = await fb!.getDoc(recoveryRef(user.email));
  return !snap.exists() || (snap.data() as { uid?: string }).uid !== user.uid;
}

// Deletes the account's keys (with any copy kept for Email reset) and recovery record (sync.ts
// deletes the data first), then the account.
// `gone`: the login was deleted already. Then only what's left goes, and the recovery record only
// while it's still this account's (its email may have a new account by now): checked and deleted
// in one go.
// `afterKeys`: what goes once the keys are gone, before the login: the life log (life/cloud.ts),
// which no device can write to from then on (it checks for the keys as it writes).
export async function deleteAccount(user: User, { gone = false, afterKeys = async () => {} }: { gone?: boolean; afterKeys?: () => Promise<void> } = {}) {
  if (gone) {
    await fb!.runTransaction(db!, async (tx) => {
      const rec = await tx.get(recoveryRef(user.email));
      tx.delete(keysRef(user.uid));
      if (rec.exists() && (rec.data() as { uid?: string }).uid === user.uid) tx.delete(recoveryRef(user.email));
    });
    await afterKeys();
  } else {
    const batch = fb!.writeBatch(db!);
    batch.delete(keysRef(user.uid));
    batch.delete(recoveryRef(user.email));
    await batch.commit();
    await afterKeys();
    // Only this login, never one another window of the app signed in to meanwhile.
    const current = auth!.currentUser;
    if (current?.uid !== user.uid) throw new AccountError('signed-out', 'You were signed out on this device. Sign in again, then try again.');
    await fb!.deleteUser(current);
  }
  await K.forgetKey();
}

// ---------- sign out of all devices (lib/session-cut.ts)

const cutRef = (uid: string) => fb!.doc(db!, 'users', uid, 'arise', 'signout');

// When the account last chose "Sign out of all devices", if ever.
export async function readCut(uid: string): Promise<Cut | null> {
  const snap = await fb!.getDoc(cutRef(uid));
  return snap.exists() ? parseCut(snap.data()) : null;
}

// When this device signed in (ms), as its sign-in token says: Firebase's own clock, and a token
// renewed later keeps it. Null when it can't tell.
export async function signedInAt(): Promise<number | null> {
  const u = auth?.currentUser;
  if (!u) return null;
  const t = Date.parse((await u.getIdTokenResult()).authTime);
  return Number.isFinite(t) ? t : null;
}

// Every device signed in to the account before now signs itself out (see lib/session-cut.ts), and
// with `wipe` also removes Arise's data. The password is checked first, here on the device.
// `keepThis`: this device signs in again right after, with the same password, so it stays.
export async function signOutEverywhere(user: User, password: string, { keepThis, wipe }: { keepThis: boolean; wipe: boolean }) {
  const master = await C.deriveMaster(password, user.id);
  const keys = await readKeys(user.uid);
  if (!keys) throw new AccountError('state', 'Sign in again first.');
  await C.unwrapKey(keys.byPassword, master.kek, user.uid); // a wrong password throws 'wrong-key'
  // The time is the database's own: the rules take no other.
  await fb!.setDoc(cutRef(user.uid), { v: 1, at: fb!.serverTimestamp(), wipe });
  if (keepThis) await reauthenticate(user, master);
}

export async function signOut() {
  recent = null;
  repairing = null;
  passkeyPending = adding = null;
  await K.forgetKey();
  if (auth) await fb!.signOut(auth);
}

// ---------- messages

export function friendly(err: unknown): string {
  const e = err as { code?: string; message?: string };
  const code = String(e?.code || '');
  const map: Record<string, string> = {
    'auth/invalid-email': "That email address doesn't look right.",
    'auth/invalid-credential': 'Wrong email, account code or password.',
    'auth/invalid-login-credentials': 'Wrong email, account code or password.',
    'auth/wrong-password': 'Wrong email, account code or password.',
    'auth/user-not-found': 'Wrong email, account code or password.',
    'auth/missing-password': 'Type your password.',
    'auth/email-already-in-use': "There's already an account with that email. Sign in instead.",
    'auth/weak-password': `Use a password with at least ${MIN_PASSWORD} characters.`,
    'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.',
    'auth/network-request-failed': 'No internet connection. Try again when you are online.',
    'auth/operation-not-allowed': 'Email sign-in is not switched on in the Firebase project yet.',
    'auth/configuration-not-found': 'Sign-in is not set up in the Firebase project yet.',
    'auth/requires-recent-login': 'For safety, sign out and back in, then try again.',
    'permission-denied': 'The cloud database said no. The Firestore rules in the Firebase project may need updating.',
    'not-found': 'The cloud database has not been created in the Firebase project yet.',
    unavailable: "Couldn't reach the cloud. It will sync when you are back online.",
    'wrong-key': "That password isn't right.",
    'auth/account-exists-with-different-credential': 'There is already an Arise account with that email. Sign in with your email and password, then turn this on in Account.',
    'auth/credential-already-in-use': 'That account is already used by another Arise account.',
    'auth/provider-already-linked': 'That is already turned on for this account.',
    'auth/unauthorized-domain': 'This address is not allowed to sign in with that yet. Use your email and password.',
    'auth/invalid-idp-response': "Google's answer didn't work. Try again.",
    'auth/invalid-custom-token': "The passkey sign-in didn't work. Sign in with your password instead.",
    'auth/custom-token-mismatch': "The passkey sign-in didn't work. Sign in with your password instead.",
    'bad-code': "That recovery code doesn't look right. It has 32 letters and numbers.",
  };
  if (/api-key-not-valid/.test(code)) return 'The Firebase settings in the app are wrong.';
  if (e?.message === 'cancelled' || e?.message === 'timeout') return 'The sign-in window was closed before it finished.';
  return map[code] || e?.message || 'Something went wrong.';
}

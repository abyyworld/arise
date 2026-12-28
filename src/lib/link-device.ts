// Connect another device to an account that's signed in here, with nothing to type there: this
// device shows a code (as a QR code too), the new one scans or types it, both show the same
// number, and only after a yes here does the account's key go over. Pure: the keys, the sealing
// and what each message holds. src/link-device.ts sends them.
//
// The messages wait in the cloud for a moment, on a page like a plan's (shares/{id} and its
// replies), under the same database rules, so nothing on the server had to change:
//   1. The page: this device's public key, sealed with the code.
//   2. A reply: the new device's public key and what it is ("iPhone"), sealed with the code.
//   3. The page again, after the yes: the login and the data key, sealed for the new device's key
//      pair alone. Its private key never leaves it and can't be read out, and it's gone when the
//      page closes. So whoever saw the code, or keeps a copy of the page, can't open this.
// The new device then turns the page off for good.
//
// The code is 60 random bits put through the same slow hash as a password, so the server, which
// never gets it, can't work it out. The number comes from both public keys: another device that
// got in first shows another number, and a second one that answers stops it all.

import { deriveMaster, fromB64, fromB64url, open, randomBytes, seal, toB64, toB64url, type Sealed } from './crypto';

export const LIFETIME = 5 * 60_000;
const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const LENGTH = 12;
const enc = new TextEncoder();
const subtle = () => globalThis.crypto.subtle;

export const newCode = () => pretty([...randomBytes(LENGTH)].map((b) => B32[b & 31]).join(''));
const pretty = (s: string) => s.match(/.{4}/g)!.join('-');

// As typed or scanned: case, spaces and dashes don't matter, nor O for 0, or I and L for 1.
export function cleanCode(text: unknown): string | null {
  const s = String(text ?? '').toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return s.length === LENGTH && [...s].every((c) => B32.includes(c)) ? pretty(s) : null;
}

export const connectLink = (site: string, code: string) => `${site.split('#')[0]}#connect=${code}`;
export const isConnectHash = (hash: string) => /^#connect=/.test(hash);
export const parseConnectHash = (hash: string) => (isConnectHash(hash) ? cleanCode(hash.slice(9)) : null);

export interface Room {
  id: string; // the page, and the only answer to it
  key: CryptoKey;
}

export async function roomOf(code: string): Promise<Room> {
  const { auth } = await deriveMaster(code, 'arise connect v1');
  const raw = await subtle().importKey('raw', fromB64url(auth), 'HKDF', false, ['deriveBits', 'deriveKey']);
  const id = await subtle().deriveBits(hkdf('arise connect id v1'), raw, 128);
  const key = await subtle().deriveKey(hkdf('arise connect key v1'), raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return { id: toB64url(id), key };
}
const hkdf = (info: string): HkdfParams => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode(info) });

// ---------- each device's key pair, for this once

export interface Pair {
  pub: string;
  priv: CryptoKey;
}
export async function newPair(): Promise<Pair> {
  const p = (await subtle().generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits'])) as CryptoKeyPair;
  return { pub: toB64(await subtle().exportKey('raw', p.publicKey)), priv: p.privateKey };
}

// The key both sides work out from their own private key and the other's public one, tied to
// this page and both keys.
async function sharedKey(room: Room, mine: Pair, host: string, guest: string): Promise<CryptoKey> {
  const theirs = await subtle().importKey('raw', fromB64(mine.pub === host ? guest : host), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const bits = await subtle().deriveBits({ name: 'ECDH', public: theirs }, mine.priv, 256);
  const raw = await subtle().importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  return subtle().deriveKey(hkdf(`arise connect box v1 ${room.id} ${host} ${guest}`), raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

// What both screens show: 482 913.
export async function numberOf(room: Room, host: string, guest: string): Promise<string> {
  const h = new DataView(await subtle().digest('SHA-256', enc.encode(`arise connect number v1 ${room.id} ${host} ${guest}`)));
  const n = String(h.getUint32(0) % 1_000_000).padStart(6, '0');
  return `${n.slice(0, 3)} ${n.slice(3)}`;
}

// ---------- the messages

const PUB = /^[A-Za-z0-9+/]{87}=$/; // 65 bytes: a P-256 point
export interface Account {
  id: string;
  email: string;
  uid: string;
  auth: string;
  key: string;
}
export interface Page {
  host: string;
  until: number;
  box?: Sealed;
}

const json = (text: string): Record<string, unknown> => {
  try {
    const v = JSON.parse(text);
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
};

export const sealPage = (room: Room, p: Page) => seal(room.key, JSON.stringify(p), `connect/${room.id}`);
export async function openPage(room: Room, s: Sealed): Promise<Page | null> {
  const p = json(await open(room.key, s, `connect/${room.id}`));
  if (typeof p.host !== 'string' || !PUB.test(p.host) || typeof p.until !== 'number') return null;
  const b = p.box as Sealed | undefined;
  return { host: p.host, until: p.until, ...(b && typeof b.iv === 'string' && typeof b.ct === 'string' ? { box: { iv: b.iv, ct: b.ct } } : {}) };
}

export const sealHello = (room: Room, guest: string, name: string) => seal(room.key, JSON.stringify({ guest, name }), `connect/${room.id}/reply`);
export async function openHello(room: Room, s: Sealed): Promise<{ guest: string; name: string } | null> {
  const p = json(await open(room.key, s, `connect/${room.id}/reply`));
  if (typeof p.guest !== 'string' || !PUB.test(p.guest)) return null;
  return { guest: p.guest, name: String(p.name || '').replace(/[^\p{L}\p{N} ]/gu, '').trim().slice(0, 30) || 'A device' };
}

export const sealAccount = async (room: Room, mine: Pair, guest: string, a: Account) => seal(await sharedKey(room, mine, mine.pub, guest), JSON.stringify(a), `connect/${room.id}/account`);
export async function openAccount(room: Room, mine: Pair, host: string, s: Sealed): Promise<Account | null> {
  const p = json(await open(await sharedKey(room, mine, host, mine.pub), s, `connect/${room.id}/account`));
  const { id, email, uid, auth, key } = p;
  return [id, email, uid, auth, key].every((v) => typeof v === 'string' && v) ? ({ id, email, uid, auth, key } as Account) : null;
}

// What to call this device on the other one.
export function deviceName(ua = navigator.userAgent, touch = navigator.maxTouchPoints): string {
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1)) return 'iPad';
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? 'Android phone' : 'Android tablet';
  if (/Macintosh/.test(ua)) return 'Mac';
  if (/Windows/.test(ua)) return 'Windows computer';
  return 'Computer';
}

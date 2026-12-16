// Settings, Your life, Accounts, and Accounts on the Connect screen: each service with Connect
// and Disconnect, what it reads, the last sync, how much came from it, and "Delete what Arise got
// from it". Its buttons use the app's data-act clicks (app.js hands them to handleAction).

import { GOOGLE } from '../connect-config';
import { esc, icon, openSheet, closeSheet, toast } from '../ui.js';
import * as G from './google';
import * as MS from './microsoft';
import * as STEAM from './steam';
import * as PSN from './psn';
import * as GH from './github';
import * as DRIVE from './drive';
import * as OAUTH from './oauth';
import * as ICSUI from './ics-ui';
import { initFeeds } from './ics-feeds';
import { keptGithub, whereKept } from './vault-link';
import { ConnectError, isNative } from './http';
import { INFO, available, busy, deleteData, disconnect, finish, linked, syncNow, initEngine } from './engine';
import { SERVICES, load, save, type ServiceId } from './state';

const $ = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel);
const isService = (v: unknown): v is ServiceId => SERVICES.includes(v as ServiceId);

export function ago(t: number, now = Date.now()): string {
  const s = Math.max(0, (now - t) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 2 * 86400) return 'yesterday';
  return `on ${new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`;
}

const items = (n: number) => `${n.toLocaleString()} ${n === 1 ? 'item' : 'items'}`;
const btn = (act: string, id: ServiceId, label: string, cls = 'ghost') => `<button class="btn small ${cls}" data-act="${act}" data-s="${id}">${label}</button>`;

// Where it stands, in a word or two next to its name. Only what the panel knows: not set up yet
// (the owner's steps are in docs/LAUNCH.md, not here), the iPhone app only, connected, or off.
// A sign-in that needs doing again says so in its own line instead.
function status(where: ReturnType<typeof available>, st: ReturnType<typeof load>): string {
  // (The space keeps it apart from the name when read aloud.)
  const chip = (text: string, on = false) => ` <span class="tag status${on ? ' on' : ''}">${text}</span>`;
  if (where === 'setup') return chip('Coming soon');
  if (where === 'iphone') return chip('Needs the iPhone app');
  if (where === 'web' || st.needs === 'reconnect') return '';
  return st.on ? chip('Connected', true) : chip('Off');
}

function card(id: ServiceId): string {
  const info = INFO[id];
  const st = load(id);
  const where = available(id);
  const tag = info.unofficial ? '<span class="tag">Unofficial: Sony could block it</span>' : '';
  const lines: string[] = [];
  const buttons: string[] = [];
  if (where === 'setup' || where === 'iphone') {
    // Nothing to press here: its status says why.
  } else if (where === 'web') {
    lines.push('<small>Use Arise on the web for this: in Safari or on a computer.</small>');
  } else if (!st.on) {
    buttons.push(btn('acct-connect', id, 'Connect', 'primary'));
  } else {
    const names = st.parts.length && info.parts ? info.parts.filter((p) => st.parts.includes(p.id)).map((p) => p.label) : [];
    const what = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names.join('');
    const who = st.account ? ` as ${esc(st.account)}` : '';
    if (busy(id)) lines.push('<small>Syncing…</small>');
    else if (st.needs === 'reconnect') lines.push(`<small class="error">${esc(st.error || 'Signed out. Connect again.')}</small>`);
    else if (st.needs === 'tap') lines.push(`<small>${esc(id === 'google' ? G.TAP : MS.TAP)} Tap Sync now.</small>`);
    else if (st.error) lines.push(`<small class="error">${esc(st.error)}</small>`);
    lines.push(`<small>Connected${who}${what ? ` (${esc(what)})` : ''}. ${st.last ? `Last sync ${ago(st.last)}` : 'Not synced yet'}. ${items(st.count)} so far.</small>`);
    if (st.needs === 'reconnect') buttons.push(btn('acct-connect', id, 'Connect again', 'primary'));
    else buttons.push(`<button class="btn small primary" data-act="acct-sync" data-s="${id}" ${busy(id) ? 'disabled' : ''}>${icon('refresh')} Sync now</button>`);
    if (id === 'microsoft' && st.parts.includes('teams') && st.cursors[MS.TEAMS_REFUSED]) lines.push("<small>Teams: your organisation doesn't let Arise read your chats. Mail and calendar still sync.</small>");
    if (id === 'google' && st.needs !== 'reconnect') {
      if (st.parts.includes('drive')) {
        const n = DRIVE.picks(st).length;
        lines.push(`<small>Drive: ${n ? `${n} ${n === 1 ? 'file' : 'files'} picked` : 'no files picked yet'}.</small>`);
        buttons.push(btn('acct-drive', id, 'Pick Drive files'));
      } else buttons.push(btn('acct-drive-add', id, 'Add Drive files'));
    }
    buttons.push(btn('acct-off', id, 'Disconnect'));
  }
  if (!st.on && st.count) lines.push(`<small>${items(st.count)} from it on this device.</small>`);
  const del = st.count ? `<button class="link small" data-act="acct-del" data-s="${id}">Delete what Arise got from it</button>` : '';
  return `<div class="engine" style="cursor:default" id="acct-${id}">
    <span class="engine-head"><b>${esc(info.name)}</b>${tag}${status(where, st)}</span>
    <small>${esc(info.reads)}</small>
    ${lines.join('')}
    ${buttons.length ? `<div class="row">${buttons.join('')}</div>` : ''}
    ${del}
  </div>`;
}

// The Accounts part on its own, for a "Your life" section to hold. `label`: false under a title
// that says Accounts already.
export function accountsBlock({ label = true } = {}): string {
  return `${label ? '<p class="label">Accounts</p>' : ''}
    <p class="small">Link your accounts so Arise knows your days. It reads them straight from each service, with nothing in between, and keeps what it gets on this device. Your sign-ins stay on this device too.</p>
    <div class="engines">${SERVICES.map(card).join('')}</div>
    ${ICSUI.block()}`;
}

// Settings, under "Your life". The Connect screen gives it its own title, which a redraw keeps.
export function settingsPanel(title = ''): string {
  return `<section class="panel" id="accountsPanel"${title ? ` data-title="${esc(title)}"` : ''}>
    <div class="panel-title">${icon(title ? 'key' : 'today')}<span>${esc(title || 'Your life')}</span></div>
    ${accountsBlock({ label: !title })}
  </section>`;
}

// Redraws only this panel, so nothing else on the screen (like a half-typed field) is touched.
export function refresh() {
  const el = document.getElementById('accountsPanel');
  if (el) el.outerHTML = settingsPanel(el.dataset.title);
}

export function initConnect() {
  initEngine({ render: refresh, toast });
  initFeeds({ render: refresh, toast });
}

// ---------- the connect sheets

const err = (text: string) => {
  const el = $('#acctErr');
  if (el) {
    el.textContent = text;
    el.hidden = !text;
  }
};

const partBoxes = (id: ServiceId) =>
  (INFO[id].parts || []).map((p) => `<label class="check"><input type="checkbox" class="acct-part" value="${p.id}"${p.off ? '' : ' checked'}> ${esc(p.label)}</label>`).join('');

// Why Drive asks for more than the files picked, said before connecting.
export const DRIVE_NOTE =
  "Drive: Google's own file picker can't run inside Arise, so Google asks to let Arise see all your Drive files, read-only. Arise only ever opens the files you pick, on this device.";

function connectSheet(id: ServiceId) {
  const native = isNative();
  if (id === 'google') {
    openSheet(`<p class="kicker">Your life</p><h2 class="display sheet-title">Connect Google</h2>
      <p>${esc(INFO.google.reads)}</p>
      ${partBoxes('google')}
      <p class="muted small"><span class="tag less">Less private</span> ${esc(DRIVE_NOTE)}</p>
      <p class="muted small">Google asks you to sign in and say yes. Arise reads straight from Google and keeps what it gets on this device.</p>
      ${GOOGLE.testing ? "<p class=\"muted small\">Google hasn't checked Arise's access yet, so it shows a warning first: tap Advanced, then Go to Arise. Arise only reads, and only what you pick here.</p>" : ''}
      <p class="error small" id="acctErr" role="alert" hidden></p>
      <button class="btn primary block" data-act="acct-go" data-s="google">Continue to Google</button>`);
  } else if (id === 'microsoft') {
    openSheet(`<p class="kicker">Your life</p><h2 class="display sheet-title">Connect Microsoft</h2>
      <p>${esc(INFO.microsoft.reads)}</p>
      ${partBoxes('microsoft')}
      <p class="muted small">${native ? "You'll get a short code to type on Microsoft's page in Safari." : 'Microsoft asks you to sign in and say yes.'} Arise reads straight from Microsoft and keeps what it gets on this device.</p>
      <p class="error small" id="acctErr" role="alert" hidden></p>
      <button class="btn primary block" data-act="acct-go" data-s="microsoft">Continue to Microsoft</button>`);
  } else if (id === 'steam') {
    openSheet(`<p class="kicker">Your life</p><h2 class="display sheet-title">Connect Steam</h2>
      <p>${esc(INFO.steam.reads)}</p>
      <ol class="changes">
        <li>Get your key at <a href="https://steamcommunity.com/dev/apikey" target="_blank" rel="noopener">steamcommunity.com/dev/apikey ${icon('ext')}</a>. Sign in, type any name (like arise) for Domain, and copy the key.</li>
        <li>In Steam, under Edit Profile, Privacy Settings, set Game details to Public.</li>
      </ol>
      <label class="field"><span class="k">Steam Web API key</span><input id="acctKey" type="password" autocomplete="off" spellcheck="false"></label>
      <label class="field"><span class="k">Your Steam profile (link or ID)</span><input id="acctUser" type="text" autocomplete="off" spellcheck="false" placeholder="steamcommunity.com/id/…"></label>
      <p class="muted small">The key stays on this phone. You can cancel it on that Steam page any time.</p>
      <p class="error small" id="acctErr" role="alert" hidden></p>
      <button class="btn primary block" data-act="acct-go" data-s="steam">Connect Steam</button>`);
  } else if (id === 'github') {
    const st = load('github');
    openSheet(`<p class="kicker">Your life</p><h2 class="display sheet-title">Connect GitHub</h2>
      <p>${esc(INFO.github.reads)}</p>
      <ol class="changes">
        <li>Open <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">a new fine-grained token on GitHub ${icon('ext')}</a>. Name it Arise.</li>
        <li>Under Repository access, pick <b>Only select repositories</b> and choose the ones Arise may read.</li>
        <li>Under Permissions, set <b>Contents</b> to <b>Read-only</b>. Nothing else. Then generate it and copy it.</li>
      </ol>
      <label class="field"><span class="k">The token</span><input id="acctKey" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_…"></label>
      <label class="field"><span class="k">Repositories to read, one per line</span><textarea id="acctRepos" rows="3" autocomplete="off" spellcheck="false" placeholder="my-goals-and-networks&#10;my-portfolio">${esc(GH.reposOf(st).map((r) => (r.startsWith(`${st.user}/`) ? r.slice(st.user.length + 1) : r)).join('\n'))}</textarea></label>
      <p class="muted small">The token can only read those repositories. ${whereKept('It')} What Arise gets goes into your life log, end-to-end encrypted, and only the private AI or the AI on your device reads it, unless you allow the less private ones. You can cancel the token on GitHub any time.</p>
      <p class="error small" id="acctErr" role="alert" hidden></p>
      <button class="btn primary block" data-act="acct-go" data-s="github">Connect GitHub</button>`);
  } else {
    openSheet(`<p class="kicker">Your life</p><h2 class="display sheet-title">Connect PlayStation</h2>
      <p><span class="tag">Unofficial: Sony could block it</span></p>
      <p>${esc(INFO.psn.reads)}</p>
      <ol class="changes">
        <li>In Safari, sign in at <a href="${PSN.SIGN_IN_PAGE}" target="_blank" rel="noopener">playstation.com ${icon('ext')}</a>.</li>
        <li>Then open <a href="${PSN.CODE_PAGE}" target="_blank" rel="noopener">Sony's code page ${icon('ext')}</a>. Copy the long code after "npsso" (64 letters and numbers).</li>
        <li>Paste it here.</li>
      </ol>
      <label class="field"><span class="k">Code</span><input id="acctKey" type="password" autocomplete="off" spellcheck="false"></label>
      <p class="muted small">The code works like a password, so Arise doesn't keep it: it swaps it for its own sign-in, which stays on this phone. After about two months you paste a new one.</p>
      <p class="error small" id="acctErr" role="alert" hidden></p>
      <button class="btn primary block" data-act="acct-go" data-s="psn">Connect PlayStation</button>`);
  }
}

const chosen = () => [...document.querySelectorAll<HTMLInputElement>('.acct-part')].filter((b) => b.checked).map((b) => b.value);

// Google or Microsoft in the web app. Runs straight from the tap: the pop-up opens first.
function signInWeb(id: 'google' | 'microsoft', parts: string[], hint = '') {
  const redirect = OAUTH.redirectUri();
  const p =
    id === 'google'
      ? OAUTH.begin('google', parts, ({ state }) => G.authUrl({ state, parts, hint, redirect }))
      : OAUTH.begin('microsoft', parts, ({ state, challenge }) => MS.authUrl({ state, challenge: challenge || '', hint, redirect, parts }), { pkce: true });
  openSheet(`<p class="kicker">Your life</p><h2 class="display sheet-title">Finish signing in</h2>
    <p id="acctFinish">Finish in the ${id === 'google' ? 'Google' : 'Microsoft'} window that opened, then come back here.</p>
    <button class="btn ghost block" data-act="acct-cancel">Cancel</button>`);
  // Only this sign-in's own sheet is closed (not one opened since).
  const done = () => {
    if (document.getElementById('acctFinish')) closeSheet();
  };
  p.then(async (answer) => {
    done();
    await finish(answer);
  }).catch((e) => {
    if ((e as Error)?.message === 'cancelled') return;
    done();
    toast("The sign-in didn't finish. Try again.");
  });
}

// Microsoft in the iPhone app: a short code to type on Microsoft's page.
let deviceRun = 0;
async function signInDevice(parts: string[]) {
  const run = ++deviceRun;
  let dc: MS.DeviceCode;
  try {
    dc = await MS.deviceCode(parts);
  } catch (e) {
    err(e instanceof ConnectError ? e.message : "Couldn't reach Microsoft. Try again.");
    return;
  }
  openSheet(`<p class="kicker">Your life</p><h2 class="display sheet-title">Connect Microsoft</h2>
    <p>1. Copy this code:</p>
    <p class="display" id="acctDevice" style="font-size:34px;letter-spacing:0.08em">${esc(dc.code)}</p>
    <button class="btn ghost small" data-act="acct-copy" data-code="${esc(dc.code)}">Copy code</button>
    <p>2. Open <a href="${esc(dc.url)}" target="_blank" rel="noopener">${esc(dc.url.replace(/^https:\/\//, ''))} ${icon('ext')}</a>, paste the code, sign in and say yes.</p>
    <p>3. Come back here. Arise carries on by itself.</p>
    <p class="muted small" id="acctWait">Waiting for Microsoft…</p>
    <p class="error small" id="acctErr" role="alert" hidden></p>
    <button class="btn ghost block" data-act="acct-cancel">Cancel</button>`);
  const st = load('microsoft');
  let wait = dc.interval;
  while (run === deviceRun && Date.now() < dc.expires && document.getElementById('acctDevice')) {
    await new Promise((r) => setTimeout(r, wait));
    if (run !== deviceRun || !document.getElementById('acctDevice')) return;
    try {
      const r = await MS.devicePoll(st, dc);
      if (r === 'slow') wait += 5000;
      if (r === 'done') {
        st.parts = parts;
        delete st.cursors[MS.TEAMS_REFUSED];
        st.account = ''; // who it is: checked on the first sync (another account starts afresh)
        closeSheet();
        toast('Microsoft is linked. Getting your data…');
        linked('microsoft', st);
        return;
      }
    } catch (e) {
      if (e instanceof ConnectError && (e.kind === 'net' || e.kind === 'rate')) continue;
      err(e instanceof ConnectError ? e.message : "The sign-in didn't work. Try again.");
      return;
    }
  }
  if (run === deviceRun && document.getElementById('acctDevice')) err('The code ran out. Try again.');
}

async function connectSteam(button: HTMLButtonElement) {
  const key = ($<HTMLInputElement>('#acctKey')?.value || '').trim();
  const profile = ($<HTMLInputElement>('#acctUser')?.value || '').trim();
  if (!STEAM.validKey(key)) return err('The key is 32 letters and numbers. Copy it from the Steam page.');
  if (!profile) return err('Paste the link to your Steam profile.');
  button.disabled = true;
  err('');
  try {
    const steamid = await STEAM.resolveProfile(key, profile);
    const name = await STEAM.playerName(key, steamid);
    const st = load('steam');
    // The same profile again carries on from its last snapshot; another one starts afresh.
    if (st.user !== steamid) {
      st.snap = {};
      st.last = 0;
    }
    st.auth = { token: key };
    st.user = steamid;
    st.account = name;
    closeSheet();
    toast('Steam is linked. Getting your games…');
    linked('steam', st);
  } catch (e) {
    err(e instanceof ConnectError ? e.message : "Couldn't reach Steam. Try again.");
    button.disabled = false;
  }
}

async function connectGithub(button: HTMLButtonElement) {
  const token = ($<HTMLInputElement>('#acctKey')?.value || '').trim();
  const asked = $<HTMLTextAreaElement>('#acctRepos')?.value || '';
  if (!GH.validToken(token)) return err('That isn\'t a GitHub token. Copy it again: it starts with github_pat_.');
  if (!asked.trim()) return err('Write at least one repository, like my-goals-and-networks.');
  button.disabled = true;
  err('');
  try {
    const login = await GH.whoami(token);
    const repos = GH.repoList(asked, login);
    if (!repos.length) throw new ConnectError('other', "Those don't look like repository names. Write them like my-portfolio.");
    const checked: string[] = [];
    for (const r of repos) checked.push(await GH.checkRepo(token, r));
    const st = load('github');
    // Another GitHub account starts afresh.
    if (st.user !== login) {
      st.cursors = {};
      st.last = 0;
    }
    st.auth = { token };
    keptGithub(token); // in the account too, end-to-end encrypted
    st.user = login;
    st.account = login;
    st.cursors.repos = checked.join(',');
    closeSheet();
    toast(`GitHub is linked: ${checked.length} ${checked.length === 1 ? 'repository' : 'repositories'}. Reading them…`);
    linked('github', st);
  } catch (e) {
    err(e instanceof ConnectError ? e.message : "Couldn't reach GitHub. Try again.");
    button.disabled = false;
  }
}

async function connectPsn(button: HTMLButtonElement) {
  const code = PSN.npssoFrom($<HTMLInputElement>('#acctKey')?.value || '');
  if (!PSN.validNpsso(code)) return err('The code is 64 letters and numbers. Copy the part after "npsso".');
  button.disabled = true;
  err('');
  try {
    const st = load('psn');
    await PSN.signIn(st, code);
    st.account = 'PlayStation account';
    st.snap = {};
    st.last = 0;
    st.cursors = {};
    closeSheet();
    toast('PlayStation is linked. Getting your games…');
    linked('psn', st);
  } catch (e) {
    err(e instanceof ConnectError ? e.message : "Couldn't reach PlayStation. Try again.");
    button.disabled = false;
  }
}

// ---------- Drive files (a part of the Google link, drive.ts)

const KIND_NAMES: Record<DRIVE.Kind, string> = { doc: 'Google Doc', text: 'Text', pdf: 'PDF' };
const driveRow = (f: { id: string; name: string }, on: boolean, note = '') =>
  `<label class="check"><input type="checkbox" class="drive-pick" value="${esc(f.id)}" data-name="${esc(f.name)}"${on ? ' checked' : ''}> ${esc(f.name)}${note ? ` <span class="muted small">${esc(note)}</span>` : ''}</label>`;
const pickedFiles = () => [...document.querySelectorAll<HTMLInputElement>('.drive-pick')].filter((b) => b.checked).map((b) => ({ id: b.value, name: b.dataset.name || 'Drive file' }));
const TAP_FIRST = `${G.TAP} Close this, tap Sync now, then try again.`;

function driveAddSheet() {
  openSheet(`<p class="kicker">Google</p><h2 class="display sheet-title">Add Drive files</h2>
    <p>Pick Drive files whose text Arise may read: Google Docs, Markdown, text files and PDFs. Google asks you to say yes once more.</p>
    <p class="muted small"><span class="tag less">Less private</span> ${esc(DRIVE_NOTE)}</p>
    <button class="btn primary block" data-act="acct-drive-go" data-s="google">Continue to Google</button>`);
}

function driveSheet() {
  const picked = DRIVE.picks(load('google'));
  openSheet(`<p class="kicker">Google</p><h2 class="display sheet-title">Drive files</h2>
    <p>Pick the files whose text Arise may read: Google Docs, Markdown, text files and PDFs (when their text can be read). It goes into your life log as notes, end-to-end encrypted, and only the private AI or the AI on your device reads it, unless you allow the less private ones. A file that changes is read again.</p>
    <p class="muted small">${esc(DRIVE_NOTE)}</p>
    <div class="row"><label class="sr-only" for="driveQ">Search your Drive by name</label><input id="driveQ" type="search" maxlength="100" placeholder="Search by name" autocomplete="off"><button class="btn small ghost" data-act="acct-drive-find" data-s="google">${icon('search')} Search</button></div>
    <div id="driveList">${picked.map((p) => driveRow(p, true)).join('')}<p class="muted small" id="driveWait">Looking in your Drive…</p></div>
    <label class="field"><span class="k">Or paste a link to a Drive file</span><input id="driveLink" type="url" autocomplete="off" spellcheck="false" placeholder="https://docs.google.com/document/d/…"></label>
    <p class="error small" id="acctErr" role="alert" hidden></p>
    <button class="btn primary block" data-act="acct-drive-save" data-s="google">Save</button>`);
  void driveFind('');
}

// Files that match, after the ones already ticked.
async function driveFind(words: string) {
  const st = load('google');
  const ticked = pickedFiles();
  err('');
  try {
    if (!st.auth.token || (st.auth.expires || 0) - 60_000 < Date.now()) throw new ConnectError('tap', G.TAP);
    const found = await DRIVE.search(st, words);
    const el = document.getElementById('driveList');
    if (!el) return;
    const rows = ticked.map((f) => driveRow(f, true));
    for (const f of found) if (!ticked.some((t) => t.id === f.id)) rows.push(driveRow(f, false, KIND_NAMES[DRIVE.kindOf(f.mime, f.name) || 'text']));
    el.innerHTML = rows.join('') || '<p class="muted small">No files like that.</p>';
  } catch (e) {
    document.getElementById('driveWait')?.remove();
    err(e instanceof ConnectError ? (e.kind === 'tap' ? TAP_FIRST : e.message) : "Couldn't reach Google. Try again.");
  }
}

async function driveSave(button: HTMLButtonElement) {
  const files = pickedFiles();
  const link = ($<HTMLInputElement>('#driveLink')?.value || '').trim();
  if (link) {
    const id = DRIVE.fileIdFrom(link);
    if (!id) return err("That isn't a link to a Drive file.");
    button.disabled = true;
    try {
      const f = await DRIVE.fileInfo(load('google'), id);
      if (!f || !DRIVE.kindOf(f.mime, f.name)) {
        button.disabled = false;
        return err("Arise can't read the text of that file. Pick a Google Doc, a Markdown or text file, or a PDF.");
      }
      if (!files.some((x) => x.id === f.id)) files.push({ id: f.id, name: f.name });
    } catch (e) {
      button.disabled = false;
      return err(e instanceof ConnectError && e.kind === 'tap' ? TAP_FIRST : "Arise can't open that file. Check the link, and that it's in this Google account's Drive.");
    }
  }
  if (files.length > DRIVE.MAX_PICKS) return err(`Pick up to ${DRIVE.MAX_PICKS} files.`);
  // A sync running now saves the Google link when it ends: let it, then change the list.
  if (busy('google')) await syncNow('google').catch(() => {});
  const st = load('google');
  const gone = DRIVE.setPicks(st, files);
  save('google', st);
  closeSheet();
  if (gone.length) await DRIVE.forgetFiles(gone).catch(() => {});
  toast(files.length ? `Arise reads ${files.length} Drive ${files.length === 1 ? 'file' : 'files'}. Reading them…` : 'No Drive files picked.');
  refresh();
  if (files.length) void syncNow('google', { manual: true });
}

// ---------- taps

// True when it was one of this panel's buttons.
export async function handleAction(act: string, el: HTMLElement): Promise<boolean> {
  if (act.startsWith('ics-')) return ICSUI.handleAction(act, el, refresh);
  if (!act.startsWith('acct-')) return false;
  const id = el.dataset.s;
  switch (act) {
    case 'acct-connect':
      if (isService(id) && available(id) === 'ok') connectSheet(id);
      return true;
    case 'acct-go': {
      if (!isService(id) || available(id) !== 'ok') return true;
      if (id === 'google' || id === 'microsoft') {
        const parts = chosen();
        if (!parts.length) return err('Pick at least one.'), true;
        if (id === 'microsoft' && isNative()) await signInDevice(parts);
        else signInWeb(id, parts, load(id).user);
      } else if (id === 'steam') await connectSteam(el as HTMLButtonElement);
      else if (id === 'github') await connectGithub(el as HTMLButtonElement);
      else await connectPsn(el as HTMLButtonElement);
      return true;
    }
    case 'acct-sync': {
      if (!isService(id)) return true;
      const st = load(id);
      // The web sign-in ran out: sign in again from this tap, then sync.
      if (st.needs === 'tap' && (id === 'google' || (id === 'microsoft' && !isNative()))) signInWeb(id, st.parts, st.user);
      else await syncNow(id, { manual: true });
      return true;
    }
    case 'acct-off':
      if (isService(id) && confirm(`Disconnect ${INFO[id].name}? Arise stops getting new things from it. What it already got stays until you delete it.`)) {
        disconnect(id);
        if (id === 'github') keptGithub('');
        refresh();
        toast(`${INFO[id].name} is disconnected.${id === 'steam' ? ' You can also cancel the key on the Steam page.' : id === 'github' ? ' You can also delete the token on GitHub, under Settings, Developer settings.' : ''}`);
      }
      return true;
    case 'acct-del': {
      if (!isService(id)) return true;
      const st = load(id);
      const note = st.on ? ' While it stays connected, new things still come in.' : '';
      if (!confirm(`Delete everything Arise got from ${INFO[id].name} on this device?${note}`)) return true;
      try {
        toast((await deleteData(id)) === 'done' ? `Deleted what Arise got from ${INFO[id].name}.` : "Arise can't delete these yet. Try again after Arise updates.");
        refresh();
      } catch {
        toast("Your life log isn't ready yet. Try again in a moment.");
      }
      return true;
    }
    case 'acct-drive':
      if (load('google').on) driveSheet();
      return true;
    case 'acct-drive-add':
      if (load('google').on) driveAddSheet();
      return true;
    case 'acct-drive-go': {
      // Straight from the tap, so the pop-up may open.
      const st = load('google');
      if (st.on && available('google') === 'ok') signInWeb('google', [...new Set([...st.parts, 'drive'])], st.user);
      return true;
    }
    case 'acct-drive-find':
      await driveFind($<HTMLInputElement>('#driveQ')?.value || '');
      return true;
    case 'acct-drive-save':
      await driveSave(el as HTMLButtonElement);
      return true;
    case 'acct-copy':
      try {
        await navigator.clipboard.writeText(el.dataset.code || '');
        toast('Code copied.');
      } catch {
        toast('Select the code and copy it.');
      }
      return true;
    case 'acct-cancel':
      deviceRun++;
      OAUTH.cancel();
      closeSheet();
      return true;
  }
  return false;
}

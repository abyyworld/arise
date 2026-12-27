// The Import screen: bring in years of history from the files Google, Spotify, Netflix, Apple
// Health, Fitbit, WhatsApp and other chat apps, AI apps (Claude, ChatGPT, Gemini), notes apps
// (Obsidian, Notion, Apple Notes, Google Keep), documents (Word, PDF) and banks give people. The
// file is read here, on the device (in a worker, life/import/client.ts), and what it finds goes to
// the store it's given: the life log. It also takes the life log out again, as an Obsidian vault.

import { esc, icon } from '../ui.js';
import { importer as sharedImporter } from './import/client';

const $ = (sel, root = document) => root.querySelector(sel);
const n = (x) => Number(x || 0).toLocaleString('en-US');
const plural = (k, one, many = `${one}s`) => `${n(k)} ${k === 1 ? one : many}`;

export const VIEW = 'life-import';
export const PRIVATE = 'Nothing leaves this device: Arise reads the file here and keeps what it finds in your private life log.';

// Where each file comes from, in plain steps with the menus' real names.
export const SOURCES = [
  {
    id: 'google',
    name: 'Google: searches, YouTube and Chrome',
    what: 'What you searched for, the YouTube videos you watched, and the sites you visited in Chrome.',
    steps: [
      'Go to takeout.google.com and sign in.',
      'Tap “Deselect all”. Then tick “My Activity”, and “YouTube and YouTube Music” and “Chrome” if you want them too.',
      'Under My Activity, tap “Multiple formats” and choose JSON. Do the same for history under YouTube.',
      'Tap “Next step”. Keep “.zip” as the file type and tap “Create export”.',
      'When Google emails you, download the zip and choose it here. If it comes in parts, choose them all.',
    ],
  },
  {
    id: 'maps',
    name: 'Google Maps Timeline',
    what: 'The places you went and how you got there.',
    steps: [
      'Android: open Settings, then Location, then Location services, then Timeline. Tap “Export Timeline data”.',
      'iPhone: in Google Maps, tap your picture, then “Your Timeline”, then ⋯, then “Location and privacy settings”. Tap “Export Timeline data”.',
      'Save the file (Timeline.json) to Files or Downloads.',
      'Choose Timeline.json here. An older Google Takeout with “Semantic Location History” works too.',
    ],
  },
  {
    id: 'spotify',
    name: 'Spotify',
    what: 'The songs, podcasts and audiobooks you played.',
    steps: [
      'Go to spotify.com, log in, and open Account, then “Privacy settings”.',
      'Under “Download your data”, tick “Extended streaming history” (all years) or “Account data” (the last year). Tap “Request data”.',
      'Tap the link in the email Spotify sends. The data comes by email, in a few days (up to 30).',
      'Download the zip (my_spotify_data.zip) and choose it here.',
    ],
  },
  {
    id: 'netflix',
    name: 'Netflix',
    what: 'The shows and films you watched.',
    steps: [
      'Quick way: on netflix.com, open Account, then Profiles. Pick your profile and open “Viewing activity”.',
      'Tap “Download all” at the bottom, and choose NetflixViewingHistory.csv here. It has the days, not the times.',
      'With times too: go to netflix.com/account/getmyinfo and tap “Submit request”. Confirm it in the email.',
      'When Netflix emails you, download the zip and choose it here.',
    ],
  },
  {
    id: 'health',
    name: 'Apple Health',
    what: 'Workouts, sleep, steps, resting heart rate and weight, a day at a time.',
    steps: [
      'On your iPhone, open the Health app.',
      'Tap your picture at the top right, then “Export All Health Data”, then “Export”.',
      'Wait a few minutes while it gets ready. Then tap “Save to Files”.',
      'Choose export.zip here. Big files are fine: Arise reads them a bit at a time.',
    ],
  },
  {
    id: 'fitbit',
    name: 'Fitbit',
    what: 'Steps, sleep and resting heart rate, a day at a time.',
    steps: [
      'Go to takeout.google.com and tap “Deselect all”.',
      'Tick Fitbit, then tap “Next step” and “Create export”.',
      'When Google emails you, download the zip and choose it here. An older export from your Fitbit account works too.',
    ],
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp chats',
    what: 'How much you talked with someone each day, with the first few words of each day.',
    steps: [
      'Open the chat in WhatsApp.',
      'iPhone: tap the name at the top, then “Export Chat”. Android: tap ⋮, then More, then “Export chat”.',
      'Choose “Without media” and save the file to Files or Downloads.',
      'Choose it here. One chat at a time.',
    ],
  },
  {
    id: 'telegram',
    name: 'Telegram',
    what: 'How much you talked with someone each day, with the first few words of each day. Calls too.',
    steps: [
      'Install Telegram Desktop on a computer. The phone apps can’t export.',
      'Open Settings, then Advanced, then “Export Telegram data”.',
      'Tick “Personal chats” and the groups you want. Untick photos and videos to keep it small. Under “Format”, choose “Machine-readable JSON”.',
      'Tap “Export”, then choose result.json from the folder it makes.',
    ],
  },
  {
    id: 'instagram',
    name: 'Instagram messages',
    what: 'How much you talked with someone each day, with the first few words of each day.',
    steps: [
      'In Instagram, open your profile, then ☰, then “Accounts Center”, then “Your information and permissions”.',
      'Tap “Download your information” (or “Export your information”), and choose your Instagram account.',
      'Pick Messages, or all of it. Choose “Download to device” and set the format to JSON.',
      'When Instagram emails you, download the zip and choose it here. If it comes in parts, choose them all.',
    ],
  },
  {
    id: 'messenger',
    name: 'Facebook Messenger',
    what: 'How much you talked with someone each day, with the first few words of each day.',
    steps: [
      'On Facebook, open Settings, then “Accounts Center”, then “Your information and permissions”.',
      'Tap “Download your information” (or “Export your information”), and choose your Facebook account.',
      'Pick Messages, or all of it. Choose “Download to device” and set the format to JSON.',
      'When Facebook emails you, download the zip and choose it here. If it comes in parts, choose them all.',
    ],
  },
  {
    id: 'x',
    name: 'X (Twitter) messages',
    what: 'How much you talked with someone each day, with the first few words of each day.',
    steps: [
      'On x.com, open More, then “Settings and privacy”, then “Your account”.',
      'Tap “Download an archive of your data” and follow the steps to request it.',
      'It can take a day or more. When X says it’s ready, download the zip and choose it here.',
    ],
  },
  {
    id: 'tiktok',
    name: 'TikTok messages',
    what: 'How much you talked with someone each day, with the first few words of each day.',
    steps: [
      'In TikTok, open your profile, then ☰, then “Settings and privacy”, then Account, then “Download your data”.',
      'Choose JSON as the file format, then tap “Request data”.',
      'When it’s ready, open the “Download data” tab, download the zip and choose it here.',
    ],
  },
  {
    id: 'snapchat',
    name: 'Snapchat chats',
    what: 'How much you talked with someone each day, with the first few words of each day.',
    steps: [
      'Go to accounts.snapchat.com, log in and open “My Data”.',
      'Turn on the JSON files, and make sure chat history is included.',
      'Submit the request. When Snapchat emails you, download the zip and choose it here.',
    ],
  },
  {
    id: 'discord',
    name: 'Discord messages',
    what: 'How many messages you sent each day, and to whom, with the first few words. Discord only gives your own messages.',
    steps: [
      'In Discord, open User Settings, then “Data & Privacy”.',
      'Tap “Request Data” (make sure Messages is included) and confirm.',
      'It can take a few weeks. When Discord emails you, download package.zip and choose it here.',
    ],
  },
  {
    id: 'linkedin',
    name: 'LinkedIn messages',
    what: 'How much you talked with someone each day, with the first few words of each day.',
    steps: [
      'On linkedin.com, open Me, then “Settings & Privacy”, then “Data privacy”, then “Get a copy of your data”.',
      'Tick Messages (or take everything) and tap “Request archive”.',
      'When LinkedIn emails you, download the zip and choose it here, or messages.csv from inside it.',
    ],
  },
  {
    id: 'claude',
    ai: true,
    name: 'Claude',
    what: 'Your chats with Claude: the title, how many messages, and your own questions. Not Claude’s answers.',
    steps: [
      'On claude.ai, open Settings, then Privacy.',
      'Tap “Export data”. Claude emails you a link when it’s ready.',
      'Download the zip from the email and choose it here.',
      'Arise lists your chats first. Untick any you want to leave out.',
    ],
  },
  {
    id: 'chatgpt',
    ai: true,
    name: 'ChatGPT',
    what: 'Your chats with ChatGPT: the title, how many messages, and your own questions. Not ChatGPT’s answers.',
    steps: [
      'In ChatGPT, tap your name, then Settings, then “Data controls”.',
      'Tap “Export data”, then “Confirm export”.',
      'ChatGPT emails you a link. Download the zip and choose it here.',
      'Arise lists your chats first. Untick any you want to leave out.',
    ],
  },
  {
    id: 'gemini',
    ai: true,
    name: 'Gemini',
    what: 'Your questions to Gemini, put together as one chat per day. Not Gemini’s answers.',
    steps: [
      'Go to takeout.google.com and tap “Deselect all”.',
      'Tick “My Activity”. Tap “All activity data included”, tap “Deselect all”, tick “Gemini Apps” and tap OK.',
      'Tap “Multiple formats” and choose JSON. Then tap “Next step” and “Create export”.',
      'When Google emails you, download the zip and choose it here. Arise lists your days first. Untick any you want to leave out.',
    ],
  },
  {
    id: 'bank',
    name: 'Bank or card statements',
    what: 'What you spent, where, and what came in.',
    steps: [
      'In your bank’s app or website, open the account and find its statements or transactions.',
      'Choose “Export” or “Download”, and pick CSV.',
      'Choose the file here. Then check which columns are the date, the description and the amount.',
    ],
  },
  {
    id: 'obsidian',
    name: 'Obsidian',
    what: 'Your notes, one for each file, with their folders and tags.',
    steps: [
      'Find your vault on your computer: it’s the folder you picked when you made it in Obsidian.',
      'Make a zip of it. On a Mac, right-click the folder and choose “Compress”. On Windows, right-click it, then “Send to”, then “Compressed (zipped) folder”.',
      'Choose the zip here. Single .md files work too.',
    ],
  },
  {
    id: 'notion',
    name: 'Notion',
    what: 'Your pages as notes, and each row of a database as a note.',
    steps: [
      'In Notion, open Settings, then “Export all workspace content”. For one page, tap ⋯ on the page and choose Export.',
      'Choose “Markdown & CSV” and tap Export.',
      'Download the zip and choose it here. If there’s another zip inside it, open it and choose that one.',
    ],
  },
  {
    id: 'apple-notes',
    name: 'Apple Notes',
    what: 'Your notes from iCloud. Apple has no export button, so this uses the copy of your data Apple sends.',
    steps: [
      'Go to privacy.apple.com and sign in.',
      'Choose “Request a copy of your data”, tick iCloud Notes, and carry on.',
      'When Apple says it’s ready (it can take a few days), download the iCloud Notes zip and choose it here.',
      'Just one note: copy it into a text file (.txt) and choose that.',
    ],
  },
  {
    id: 'keep',
    name: 'Google Keep',
    what: 'Your notes and lists. Notes in the bin are left out.',
    steps: [
      'Go to takeout.google.com and tap “Deselect all”.',
      'Tick Keep, then tap “Next step” and “Create export”.',
      'When Google emails you, download the zip and choose it here.',
    ],
  },
  {
    id: 'documents',
    name: 'Word and PDF files',
    what: 'The words of a document, as one note. A scanned PDF holds pictures of pages, not words, so Arise can’t read it yet.',
    steps: [
      'Choose a Word file (.docx) or a PDF here. Each file becomes one note.',
      'An older Word file (.doc): open it in Word or Pages and save it as .docx first.',
      'A PDF locked with a password: open it, and save or print a copy without the password first.',
    ],
  },
];

const PROBLEM = {
  html: {
    text: 'This is the HTML version of your Google data. Arise needs JSON. Make the export again:',
    steps: ['Go to takeout.google.com.', 'Under My Activity (and YouTube), tap “Multiple formats”.', 'Choose JSON, tap OK, and create the export again.'],
  },
  tgz: { text: 'This is a .tgz file. At takeout.google.com, choose “.zip” as the file type and make the export again.' },
  'zip-method': { text: 'Arise can’t open this zip. Unzip it in the Files app or on a computer, then choose the file inside (like export.xml or Timeline.json).' },
  empty: { text: 'This file is empty.' },
  'no-text': { text: 'Arise found no words it could read in this file. It may be a scan or photos of pages, or locked with a password. Arise can’t read words in pictures yet.' },
  unknown: { text: 'Arise doesn’t know this file. Check the steps below for the service it came from.' },
};

// A button any screen can show to bring people here.
export function importButton(label = 'Bring in your history', cls = 'btn ghost') {
  return `<button class="${esc(cls)}" data-act="nav" data-v="${VIEW}">${esc(label)}</button>`;
}

// ---------- state

let ctx = { store: null, importer: null, back: 'settings' };
const importer = () => ctx.importer ?? sharedImporter();
let resolvedStore; // undefined: not looked for yet; null: there's none
// The answers given so far (mapping, profiles) stay in `st`, so a redraw of the screen (a sync,
// say) doesn't undo them.
// `skip`: the AI chats unticked in the picker (by id).
const st = { phase: 'idle', queue: [], file: null, detection: null, mapping: null, profiles: null, skip: new Set(), progress: null, results: [], ctrl: null, error: '' };

async function getStore() {
  const s = ctx.store;
  const got = typeof s === 'function' ? await s() : s;
  resolvedStore = got && typeof got.addEvents === 'function' ? got : null;
  return resolvedStore;
}

// ---------- the screen

// `store`: { addEvents(events) → Promise<number>, upsertEvents?(events) → Promise<number> }, or a
// function giving one (or null). Totals a newer file completes go to upsertEvents when it has one.
// `importer`: for tests; the app uses the shared one (a worker).
/**
 * @typedef {import('./store-port').LifeStore} LifeStore
 * @param {HTMLElement} root
 * @param {{ store?: LifeStore | null | (() => LifeStore | null | Promise<LifeStore | null>), importer?: import('./import/client').Importer | null, back?: string }} [opts]
 */
export function renderImport(root, { store = null, importer = null, back = 'settings' } = {}) {
  ctx = { store, importer, back };
  root.innerHTML = `
    <header class="page-head"><button class="icon-btn" data-act="nav" data-v="${esc(back)}" aria-label="Back">${icon('back')}</button><div><p class="kicker">Life log</p><h1 class="display">Your history</h1></div></header>
    <div class="cols">
      <div class="col">
        <section class="panel" id="importPanel">
          <div class="panel-title"><span>Bring in a file</span></div>
          <p>Choose a file you downloaded from Google, Spotify, Netflix, Apple Health, Fitbit, WhatsApp, another chat app, an AI app like ChatGPT, a notes app like Obsidian or Notion, or your bank. Word files and PDFs work too. Arise works out what it is.</p>
          <p class="muted small">${PRIVATE}</p>
          <input type="file" id="lifeImportFile" multiple hidden>
          <div id="importStatus">${statusHTML()}</div>
        </section>
        <section class="panel" id="exportPanel">
          <div class="panel-title"><span>Take it out</span></div>
          <p class="small">Your whole life log as notes for Obsidian: one file for each day, and your notes as their own files, linked from their day.</p>
          <p class="muted small">Made on this device. Nothing is uploaded.</p>
          <div id="exportStatus" aria-live="polite"></div>
          <button class="btn" data-act="life-export-obsidian">Export to Obsidian</button>
        </section>
      </div>
      <div class="col">
        <section class="panel" id="importHow">
          <div class="panel-title"><span>How to get your files</span></div>
          ${SOURCES.map(
            (s) => `<details class="other" data-source="${s.id}"><summary>${esc(s.name)}</summary>
            <p class="small">${esc(s.what)}</p>
            <ol class="changes small">${s.steps.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
            ${s.ai ? `<div class="ai-chats" id="aiChats-${s.id}" data-ai="${s.id}"></div>` : ''}
          </details>`,
          ).join('')}
        </section>
      </div>
    </div>`;
  const had = resolvedStore;
  getStore().then((s) => {
    if (st.phase === 'idle' && s !== had) paint();
  });
  // An AI app's steps, opened: its chats in the life log, each with Delete.
  for (const d of root.querySelectorAll('#importHow details[data-source]')) {
    if (SOURCES.find((s) => s.id === d.dataset.source)?.ai) d.addEventListener('toggle', () => d.open && fillAiChats(d.dataset.source));
  }
}

function paint() {
  const el = $('#importStatus');
  if (el) el.innerHTML = statusHTML();
}

const years = (from, to) => {
  if (from === undefined || to === undefined) return '';
  const a = new Date(from).getFullYear();
  const b = new Date(to).getFullYear();
  return a === b ? ` from ${a}` : ` from ${a}-${b}`;
};

function resultLine(r) {
  if (r.problem && !r.found) return '';
  if (r.cancelled) return `Stopped. ${r.added ? `Added ${plural(r.added, 'event')} before that.` : 'Nothing was added.'}`;
  if (!r.found) return 'Nothing to bring in from this file.';
  if (!r.added) return `Nothing new: you already have all ${plural(r.found, 'event')}${years(r.from, r.to)}.`;
  return `Added ${plural(r.added, 'event')}${years(r.from, r.to)}.`;
}

function problemHTML(code) {
  const p = PROBLEM[code] ?? PROBLEM.unknown;
  return `<p class="error small">${esc(p.text)}</p>${p.steps ? `<ol class="changes small">${p.steps.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}`;
}

// Parts of a zip that couldn't be read (the rest may have been), else what's wrong with the file.
function troubleHTML(r) {
  if (r.failed?.length) {
    const what = esc(r.failed.join(', '));
    const why = r.problem === 'zip-method' ? PROBLEM['zip-method'].text : 'The file may be damaged. Download it again and choose it here.';
    return `<p class="error small">${r.found ? `Some parts couldn’t be read and were left out: ${what}.` : `Arise couldn’t read ${what}.`} ${esc(why)}</p>`;
  }
  return r.problem && !r.found ? problemHTML(r.problem) : '';
}

function resultsHTML() {
  const rs = st.results;
  if (!rs.length) return '';
  const total = rs.reduce((s, r) => s + (r.added || 0), 0);
  const froms = rs.map((r) => r.from).filter((x) => x !== undefined);
  const tos = rs.map((r) => r.to).filter((x) => x !== undefined);
  const lines = rs.map((r) => {
    const line = resultLine(r);
    const what = r.labels?.length ? `<span class="muted"> (${esc(r.labels.join(', '))})</span>` : '';
    return `<li><b>${esc(r.name)}</b>: ${line ? esc(line) : ''}${what}${troubleHTML(r)}${r.html ? '<p class="muted small">Some parts were saved as HTML and left out. To bring them in, export them again as JSON.</p>' : ''}</li>`;
  });
  const span = froms.length ? years(Math.min(...froms), Math.max(...tos)) : '';
  const head = rs.length === 1 ? (resultLine(rs[0]) ? `<p class="ok" id="importResult" role="status">${esc(resultLine(rs[0]))}</p>` : '') : `<p class="ok" id="importResult" role="status">${total ? `Added ${plural(total, 'event')}${span}.` : 'Nothing new was added.'}</p>`;
  const one = rs.length === 1 ? rs[0] : null;
  const detail = one
    ? `${one.labels?.length ? `<p class="muted small">From: ${esc(one.labels.join(', '))}.</p>` : ''}${troubleHTML(one)}${one.html ? '<p class="muted small">Some parts were saved as HTML and left out. To bring them in, export them again as JSON.</p>' : ''}`
    : `<ul class="changes small">${lines.join('')}</ul>`;
  return head + detail;
}

function statusHTML() {
  const pick = (label) => `<button class="btn primary" data-act="life-import-pick" ${resolvedStore === null ? 'disabled' : ''}>${esc(label)}</button>`;
  if (resolvedStore === null && st.phase === 'idle') {
    return `<p class="muted small" id="importNoStore">Your life log isn’t on this device yet, so there’s nowhere to keep what Arise finds. It comes in an update.</p>${pick('Choose a file')}`;
  }
  switch (st.phase) {
    case 'looking':
      return `<p id="importNow" aria-live="polite">Looking at ${esc(st.file?.name ?? 'the file')}…</p>
        <button class="btn ghost" data-act="life-import-cancel">Cancel</button>`;
    case 'ask':
      return askHTML();
    case 'running': {
      const p = st.progress ?? { read: 0, total: 1, found: 0, label: '' };
      const pct = p.total ? Math.min(100, Math.round((p.read / p.total) * 100)) : 0;
      return `<p id="importNow"><b>${esc(reading(p.label))}</b>${st.queue.length ? ` <span class="muted">(${plural(st.queue.length, 'more file')} after this)</span>` : ''}</p>
        <div class="xp-bar" role="progressbar" aria-label="Reading the file" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i id="importBar" style="width:${pct}%"></i></div>
        <p class="muted small" id="importCount" aria-live="polite">${countText(pct, p.found)}</p>
        <p class="muted small">Keep Arise open until it’s done.</p>
        <button class="btn ghost" data-act="life-import-cancel">Cancel</button>`;
    }
    case 'done':
      return `${resultsHTML()}${st.error ? `<p class="error small" role="alert">${esc(st.error)}</p>` : ''}<div class="row">${pick('Choose another file')}</div>`;
    default:
      return `${st.error ? `<p class="error small" role="alert">${esc(st.error)}</p>` : ''}${pick('Choose a file')}`;
  }
}

// ---------- questions before reading: whose Netflix, which bank columns

const AI_KINDS = new Set(['claude', 'chatgpt', 'gemini']);
const isAi = (f) => AI_KINDS.has(f.kind);

function needsAsking(d) {
  return d.found.some((f) => (f.kind === 'netflix-activity' && (f.profiles?.length ?? 0) > 1) || f.kind === 'bank-csv' || (isAi(f) && (f.chats?.length ?? 0) > 0));
}

function askHTML() {
  const d = st.detection;
  const parts = [];
  for (const f of d.found) {
    if (f.kind === 'netflix-activity' && (f.profiles?.length ?? 0) > 1) {
      parts.push(`<fieldset class="ways" id="importProfiles"><legend class="label">Whose viewing is it?</legend>
        <p class="small">This Netflix account has more than one profile. Tick the ones that are yours.</p>
        ${f.profiles.map((p, i) => `<label class="check"><input type="checkbox" name="importProfile" value="${esc(p)}" ${(st.profiles ? st.profiles.includes(p) : i === 0) ? 'checked' : ''}> ${esc(p)}</label>`).join('')}
      </fieldset>`);
    }
    if (f.kind === 'bank-csv' && f.csv) parts.push(mappingHTML(f));
  }
  const ai = d.found.filter((f) => isAi(f) && f.chats?.length);
  if (ai.length) parts.push(pickerHTML(ai));
  return `<p id="importNow"><b>${esc(st.file?.name ?? '')}</b></p>${parts.join('')}
    <p class="error small" id="importAskErr" role="alert" hidden></p>
    <div class="row"><button class="btn primary" data-act="life-import-go">Bring it in</button><button class="btn ghost" data-act="life-import-cancel">Cancel</button></div>`;
}

// ---------- which AI chats to bring in

const DAY_FMT = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const dateText = (at) => {
  try {
    return DAY_FMT.format(at);
  } catch {
    return '';
  }
};

const allChats = () => (st.detection?.found ?? []).filter((f) => isAi(f) && f.chats?.length).flatMap((f) => f.chats);
const tickedText = () => {
  const all = allChats().length;
  return `${n(all - st.skip.size)} of ${n(all)} ticked`;
};

// Every chat with its title, date and length, all ticked unless unticked. Kept plain (one label
// each, no work per row beyond its text) so thousands of chats draw at once.
function pickerHTML(found) {
  const lists = found.map((f) => {
    const rows = f.chats
      .map((c) => `<li><label class="check"><input type="checkbox" name="importChat" value="${esc(c.id)}"${st.skip.has(c.id) ? '' : ' checked'}><span>${esc(c.title)} <small class="muted">${esc(dateText(c.at))} · ${esc(plural(c.n, 'message'))}</small></span></label></li>`)
      .join('');
    return `<p class="small">${esc(f.label)}: ${esc(plural(f.chats.length, 'chat'))}. Untick any you want to leave out.</p><ul class="ai-pick-list">${rows}</ul>`;
  });
  return `<fieldset class="ways" id="importChats"><legend class="label">Which chats to bring in?</legend>
    <div class="row"><button class="btn small ghost" data-act="life-import-tick-all">Tick all</button><button class="btn small ghost" data-act="life-import-untick-all">Untick all</button></div>
    <p class="muted small" id="importChatCount" aria-live="polite">${esc(tickedText())}</p>
    ${lists.join('')}
  </fieldset>`;
}

function tickAll(on) {
  for (const b of document.querySelectorAll('input[name="importChat"]')) b.checked = on;
  st.skip = on ? new Set() : new Set(allChats().map((c) => c.id));
  const count = $('#importChatCount');
  if (count) count.textContent = tickedText();
}

// ---------- the AI chats in the life log, each with Delete

const sourceName = (id) => SOURCES.find((s) => s.id === id)?.name ?? id;

// The source's events, one row per conversation (meta.conv), newest first.
export function groupChats(events) {
  const by = new Map();
  for (const e of events) {
    const conv = typeof e.meta?.conv === 'string' ? e.meta.conv : '';
    if (!conv) continue;
    let g = by.get(conv);
    if (!g) by.set(conv, (g = { conv, title: typeof e.meta.chat === 'string' && e.meta.chat ? e.meta.chat : e.title, at: 0, n: 0, ids: [] }));
    g.at = Math.max(g.at, e.end ?? e.at);
    g.n += typeof e.value === 'number' ? e.value : 0;
    g.ids.push(e.id);
  }
  return [...by.values()].sort((a, b) => b.at - a.at);
}

// Draws the list of a source's chats; `note` says what just happened. A plain redraw already on
// its way is shared (opening the steps and an import finishing both ask for one).
const filling = new Map();
function fillAiChats(source, note = '') {
  if (!note && filling.has(source)) return filling.get(source);
  const p = drawAiChats(source, note).finally(() => {
    if (filling.get(source) === p) filling.delete(source);
  });
  if (!note) filling.set(source, p);
  return p;
}

// Only the newest draw of a list writes it: one that read the life log earlier but ends later would
// bring a deleted chat back. What was just said stays until something else is said.
async function drawAiChats(source, note) {
  const el = document.getElementById(`aiChats-${source}`);
  if (!el) return;
  if (note) el.dataset.note = note;
  const turn = String(Number(el.dataset.turn || 0) + 1);
  el.dataset.turn = turn;
  const old = () => el.dataset.turn !== turn;
  const store = resolvedStore ?? (await getStore());
  if (old()) return;
  if (!store || typeof store.eventsFrom !== 'function') {
    el.innerHTML = '';
    return;
  }
  let chats;
  try {
    chats = groupChats(await store.eventsFrom(source));
  } catch {
    if (old()) return;
    el.innerHTML = '<p class="error small">Arise couldn’t read your life log just now.</p>';
    return;
  }
  if (old()) return;
  const name = sourceName(source);
  const said = el.dataset.note;
  const status = said ? `<p class="ok small" role="status">${esc(said)}</p>` : '';
  if (!chats.length) {
    el.innerHTML = `${status}<p class="muted small">No ${esc(name)} chats in your life log yet.</p>`;
    return;
  }
  const rows = chats
    .map(
      (c) =>
        `<li><span class="src-name"><b>${esc(c.title)}</b><small>${esc(dateText(c.at))} · ${esc(plural(c.n, 'message'))}</small></span><button class="btn small ghost" data-act="life-import-ai-del" data-src="${esc(source)}" data-v="${esc(c.conv)}" aria-label="${esc(`Delete ${c.title}`)}">Delete</button></li>`,
    )
    .join('');
  el.innerHTML = `<p class="label">Your ${esc(name)} chats in Arise</p>${status}
    <p class="muted small">${esc(plural(chats.length, 'chat'))}. Deleting one takes it off your other devices too.</p>
    <ul class="src-list ai-chat-list">${rows}</ul>
    <button class="btn small ghost danger-link" data-act="life-import-ai-wipe" data-src="${esc(source)}">Delete everything from ${esc(name)}</button>`;
}

async function deleteChat(source, conv) {
  const store = resolvedStore ?? (await getStore());
  if (!store?.eventsFrom || !store.removeIds) return;
  let chat;
  try {
    chat = groupChats(await store.eventsFrom(source)).find((c) => c.conv === conv);
  } catch {}
  if (!chat) return fillAiChats(source);
  if (!confirm(`Delete “${chat.title}” from your life log? It goes from your other devices too.`)) return;
  try {
    await store.removeIds(chat.ids);
  } catch {
    return fillAiChats(source, 'Arise couldn’t delete it just now. Try again.');
  }
  return fillAiChats(source, 'Deleted.');
}

async function deleteAll(source) {
  const store = resolvedStore ?? (await getStore());
  if (!store?.eventsFrom || !store.deleteSource) return;
  let count = 0;
  try {
    count = groupChats(await store.eventsFrom(source)).length;
  } catch {}
  const name = sourceName(source);
  if (!confirm(`Delete everything from ${name} in your life log (${plural(count, 'chat')})? It goes from your other devices too.`)) return;
  try {
    await store.deleteSource(source);
  } catch {
    return fillAiChats(source, 'Arise couldn’t delete it just now. Try again.');
  }
  return fillAiChats(source, `Deleted everything from ${name}.`);
}

// After an import from an AI app: its list opens, so the chats can be checked and deleted.
function showAiChats(kinds) {
  for (const k of kinds) {
    const d = document.querySelector(`#importHow details[data-source="${k}"]`);
    if (!d) continue;
    d.open = true;
    fillAiChats(k);
  }
}

function mappingHTML(f) {
  const g = f.csv;
  const m = st.mapping ?? g.mapping;
  const opts = (sel, extra = '') => g.columns.map((c, i) => `<option value="${i}" ${sel === i ? 'selected' : ''}>${esc(c)}</option>`).join('') + extra;
  const two = m.amount === undefined;
  return `<div id="importMap">
    <p class="label">Which column is which?</p>
    ${g.ok ? '' : '<p class="small">Arise couldn’t tell for sure. Check each one.</p>'}
    <label class="field"><span class="k">Date</span><select class="imp-map" data-k="date">${opts(m.date)}</select></label>
    <label class="field"><span class="k">Description</span><select class="imp-map" data-k="description">${opts(m.description)}</select></label>
    <label class="field"><span class="k">Amount</span><select class="imp-map" data-k="amount">${opts(two ? -1 : m.amount, `<option value="two" ${two ? 'selected' : ''}>Two columns: money out and money in</option>`)}</select></label>
    <div id="importTwo" ${two ? '' : 'hidden'}>
      <label class="field"><span class="k">Money out</span><select class="imp-map" data-k="out">${opts(m.out ?? -1)}</select></label>
      <label class="field"><span class="k">Money in</span><select class="imp-map" data-k="in">${opts(m.in ?? -1)}</select></label>
    </div>
    <label class="field"><span class="k">Dates are written</span><select class="imp-map" data-k="dateOrder">
      ${[['dmy', 'Day first (31/12/2024)'], ['mdy', 'Month first (12/31/2024)'], ['ymd', 'Year first (2024-12-31)']].map(([v, l]) => `<option value="${v}" ${m.dateOrder === v ? 'selected' : ''}>${l}</option>`).join('')}
    </select></label>
    <label class="field" id="importSpending" ${two ? 'hidden' : ''}><span class="k">Money you spend shows as</span><select class="imp-map" data-k="spending">
      <option value="minus" ${m.spending === 'minus' ? 'selected' : ''}>A minus (−12.30)</option>
      <option value="plus" ${m.spending === 'plus' ? 'selected' : ''}>A plus (12.30)</option>
    </select></label>
    <p class="muted small" id="importPreview">${previewHTML(f, m)}</p>
  </div>`;
}

// The first rows as Arise will read them, so the Player can see the columns are right.
function previewHTML(f, m) {
  const rows = f.csv.sample.slice(0, 3);
  if (!rows.length) return '';
  const lines = rows.map((r) => {
    const raw = m.amount !== undefined ? amountText(r[m.amount], m.spending === 'plus') : `${r[m.out ?? -1] ? `−${r[m.out]}` : ''}${r[m.in ?? -1] ? `+${r[m.in]}` : ''}`;
    return `${esc(r[m.date] ?? '')} · ${esc((r[m.description] ?? '').slice(0, 40))} · ${esc(raw)}`;
  });
  return `For example: ${lines.join('<br>')}`;
}

function amountText(v, flip) {
  const s = String(v ?? '').trim();
  if (!flip || !s) return s;
  return s.startsWith('-') ? s.slice(1) : `−${s}`;
}

function readMapping(f) {
  const m = { ...f.csv.mapping };
  for (const sel of document.querySelectorAll('#importMap .imp-map')) {
    const k = sel.dataset.k;
    const v = sel.value;
    if (k === 'dateOrder' || k === 'spending') m[k] = v;
    else if (k === 'amount') {
      if (v === 'two') delete m.amount;
      else m.amount = Number(v);
    } else m[k] = Number(v);
  }
  if (m.amount !== undefined) {
    delete m.out;
    delete m.in;
  }
  return m;
}

document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'lifeImportFile') {
    const files = [...(t.files ?? [])];
    t.value = '';
    if (files.length) start(files);
  } else if (t.name === 'importChat') {
    if (t.checked) st.skip.delete(t.value);
    else st.skip.add(t.value);
    const count = $('#importChatCount');
    if (count) count.textContent = tickedText();
  } else if (t.name === 'importProfile') {
    st.profiles = [...document.querySelectorAll('input[name="importProfile"]')].filter((b) => b.checked).map((b) => b.value);
  } else if (t.classList?.contains('imp-map')) {
    const f = st.detection?.found.find((x) => x.kind === 'bank-csv');
    if (!f) return;
    const m = readMapping(f);
    st.mapping = m;
    $('#importTwo')?.toggleAttribute('hidden', m.amount !== undefined);
    $('#importSpending')?.toggleAttribute('hidden', m.amount === undefined);
    const p = $('#importPreview');
    if (p) p.innerHTML = previewHTML(f, m);
  }
});

// ---------- doing it

async function start(files) {
  st.queue = files;
  st.results = [];
  st.error = '';
  await next();
}

async function next() {
  const file = st.queue.shift();
  if (!file) {
    st.phase = 'done';
    st.file = null;
    paint();
    return;
  }
  st.file = file;
  st.detection = null;
  st.mapping = null;
  st.profiles = null;
  st.skip = new Set();
  st.phase = 'looking';
  // A big zip takes a while to look through: Cancel stops that too, and nothing is read.
  const ctrl = new AbortController();
  st.ctrl = ctrl;
  paint();
  try {
    st.detection = await importer().detect(file, ctrl.signal);
  } catch (err) {
    st.ctrl = null;
    if (ctrl.signal.aborted) return stopLooking(file);
    st.results.push({ name: file.name, found: 0, added: 0, labels: [], problem: 'unknown' });
    st.error = err?.message ?? '';
    return next();
  }
  st.ctrl = null;
  if (ctrl.signal.aborted || st.detection?.cancelled) return stopLooking(file);
  const d = st.detection;
  if (!d.found.length) {
    st.results.push({ name: file.name, found: 0, added: 0, labels: [], problem: d.problem ?? 'unknown' });
    return next();
  }
  if (needsAsking(d)) {
    st.phase = 'ask';
    paint();
    return;
  }
  return run({});
}

function stopLooking(file) {
  st.results.push({ name: file.name, found: 0, added: 0, labels: [], cancelled: true });
  st.queue = [];
  return next();
}

async function run(choices) {
  const store = resolvedStore ?? (await getStore());
  if (!store) {
    st.phase = 'idle';
    st.queue = [];
    paint();
    return;
  }
  const file = st.file;
  const ctrl = new AbortController();
  st.ctrl = ctrl;
  st.phase = 'running';
  st.progress = { read: 0, total: st.detection.found.reduce((s, f) => s + f.size, 0), found: 0, label: st.detection.found[0]?.label ?? '' };
  paint();
  try {
    const r = await importer().run(file, {
      detection: st.detection,
      ...choices,
      signal: ctrl.signal,
      onEvents: (batch, how) => (how?.replace && typeof store.upsertEvents === 'function' ? store.upsertEvents(batch) : store.addEvents(batch)),
      onProgress: (p) => {
        st.progress = p;
        showProgress();
      },
    });
    st.results.push({ name: file.name, html: st.detection.html, ...r });
    if (r.cancelled) st.queue = [];
    const ai = [...new Set(st.detection.found.filter((f) => isAi(f) && (!choices.paths || choices.paths.includes(f.path))).map((f) => f.kind))];
    if (ai.length) setTimeout(() => showAiChats(ai), 0);
  } catch (err) {
    st.results.push({ name: file.name, found: 0, added: 0, labels: [] });
    st.error = `Arise couldn’t finish this file. ${err?.message ?? ''}`.trim();
    st.queue = [];
  }
  st.ctrl = null;
  return next();
}

const reading = (label) => (label ? `Reading ${label}…` : 'Reading…');
// Some files (Apple Health) only give their events at the end: no "0 found" until then.
const countText = (pct, found) => `${pct}% read${found ? ` · ${plural(found, 'event')} found so far` : ''}`;

// Only the bar and the count change, so the Cancel button stays put under a finger.
function showProgress() {
  const p = st.progress;
  if (st.phase !== 'running' || !p) return;
  const pct = p.total ? Math.min(100, Math.round((p.read / p.total) * 100)) : 0;
  const bar = $('#importBar');
  if (!bar) return;
  bar.style.width = `${pct}%`;
  bar.parentElement?.setAttribute('aria-valuenow', String(pct));
  const count = $('#importCount');
  if (count) count.textContent = countText(pct, p.found);
  const now = $('#importNow b');
  if (now && now.textContent !== reading(p.label)) now.textContent = reading(p.label);
}

// ---------- taking it out: the life log as an Obsidian vault

let exporting = false;

function exportStatus(html) {
  const el = $('#exportStatus');
  if (el) el.innerHTML = html;
}

async function exportObsidian() {
  if (exporting) return;
  exporting = true;
  exportStatus('<p class="small">Making your notes…</p>');
  try {
    const X = await import('./export-obsidian');
    const got = await X.exportVault();
    if (!got) {
      exportStatus('<p class="muted small">Your life log isn’t on this device yet, so there’s nothing to take out.</p>');
      return;
    }
    await saveZip(got.name, new Blob([got.bytes], { type: 'application/zip' }));
    exportStatus(`<p class="ok small" role="status">${esc(`Saved ${got.name}: ${plural(got.days, 'day')}. Unzip it and open the Arise folder in Obsidian.`)}</p>`);
  } catch (err) {
    exportStatus(`<p class="error small" role="alert">${esc(`Arise couldn’t make the file. ${err?.message ?? ''}`.trim())}</p>`);
  } finally {
    exporting = false;
  }
}

// To the share sheet in the phone apps and on phones, else a download.
async function saveZip(name, blob) {
  const N = await import('../native.js');
  if (N.isNative) return N.shareBytes(name, blob);
  const file = new File([blob], name, { type: 'application/zip' });
  if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ files: [file], title: name });
      return;
    } catch (e) {
      if (e?.name === 'AbortError') return;
    }
  }
  const u = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = u;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 2000);
}

// Returns true when it handled the action. `el`: the element tapped (for its data-).
export function handleAction(act, el) {
  switch (act) {
    case 'life-export-obsidian':
      exportObsidian();
      return true;
    case 'life-import-tick-all':
    case 'life-import-untick-all':
      if (st.phase === 'ask') tickAll(act === 'life-import-tick-all');
      return true;
    case 'life-import-ai-del':
      if (el?.dataset.src && el.dataset.v) deleteChat(el.dataset.src, el.dataset.v);
      return true;
    case 'life-import-ai-wipe':
      if (el?.dataset.src) deleteAll(el.dataset.src);
      return true;
    case 'life-import-pick':
      $('#lifeImportFile')?.click();
      return true;
    case 'life-import-cancel':
      if (st.phase === 'running' || st.phase === 'looking') st.ctrl?.abort();
      else if (st.phase === 'ask') {
        st.results.push({ name: st.file?.name ?? '', found: 0, added: 0, labels: [], cancelled: true });
        st.queue = [];
        next();
      }
      return true;
    case 'life-import-go': {
      if (st.phase !== 'ask') return true;
      const choices = {};
      const boxes = document.querySelectorAll('input[name="importProfile"]');
      if (boxes.length) {
        choices.profiles = [...boxes].filter((b) => b.checked).map((b) => b.value);
        if (!choices.profiles.length) {
          const err = $('#importAskErr');
          if (err) {
            err.textContent = 'Tick at least one profile.';
            err.hidden = false;
          }
          return true;
        }
      }
      const bank = st.detection.found.find((f) => f.kind === 'bank-csv');
      if (bank) choices.csv = readMapping(bank);
      const chats = allChats();
      if (chats.length && st.skip.size) {
        const ticked = chats.filter((c) => !st.skip.has(c.id)).map((c) => c.id);
        if (ticked.length) choices.chats = ticked;
        else {
          // No chat ticked: the rest of the file (a Takeout with Gemini and searches) still comes in.
          const rest = st.detection.found.filter((f) => !isAi(f)).map((f) => f.path);
          if (!rest.length) {
            const err = $('#importAskErr');
            if (err) {
              err.textContent = 'Tick at least one chat.';
              err.hidden = false;
            }
            return true;
          }
          choices.paths = rest;
        }
      }
      run(choices);
      return true;
    }
  }
  return false;
}

// For tests: back to the start.
export function _reset() {
  st.phase = 'idle';
  st.queue = [];
  st.file = null;
  st.detection = null;
  st.mapping = null;
  st.profiles = null;
  st.skip = new Set();
  st.progress = null;
  st.results = [];
  st.ctrl = null;
  st.error = '';
  resolvedStore = undefined;
}

export const _state = st;

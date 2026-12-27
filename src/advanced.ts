// The extras most people never need (Settings, Advanced): off unless turned on, on this device. One
// that's already in use always shows, on or off, so nobody loses anything they set up. The System
// look shows everything, as it always did.

import { isSystem } from './words';

const KEY = 'arise-advanced';

export const isOn = (): boolean => {
  try {
    return localStorage.getItem(KEY) === 'on';
  } catch {
    return false;
  }
};

export function setOn(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, 'on');
    else localStorage.removeItem(KEY);
  } catch {}
}

// Is this extra on the screen? `used`: they have it set up already.
export const shows = (used: unknown = false): boolean => isSystem() || isOn() || !!used;

// The parts of a screen that are extras, by id. A button that goes straight to one turns them on:
// pressing it says they want it.
const PARTS = ['aboutMe', 'meApps', 'ownDbPanel', 'studyPanel', 'hubGitHub', 'ownStorage', 'ghFiles'];
export function openFor(part?: string) {
  if (part && PARTS.includes(part) && !shows()) setOn(true);
}

export const WHAT = [
  ['AI apps', 'Let Claude, ChatGPT or another app know you, with only what you pick.'],
  ['Do it for me', 'Arise does a task on a website in this browser.'],
  ['Your website', 'A simple page of your own, on your GitHub account.'],
  ['Study', 'Short rounds of questions from a study link.'],
  ['Your own places to keep things', 'A database, storage or a GitHub repository in your name.'],
  ['Gemini in a tab', 'The coach, through your own Google account.'],
];

export function settingsHTML(): string {
  if (isSystem()) return '';
  const on = isOn();
  return `<section class="panel" id="advancedPanel"><div class="panel-title"><span>Extras</span></div>
    <button class="toggle-row" data-act="advanced" aria-pressed="${on}"><span><b>Show the extras</b><small>Most people don't need them. Any you already use stay where they are. For this device only.</small></span><span class="switch ${on ? 'on' : ''}"></span></button>
    <ul class="changes small">${WHAT.map(([name, what]) => `<li><b>${name}:</b> ${what}</li>`).join('')}</ul>
  </section>`;
}

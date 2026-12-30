// The painted scene at the top of a page in the Arise look, from the page's side: where it goes and
// what's in it. The painting is table/scene.ts, loaded once the words are on the page; everything
// here works without it. (Today's own picture is first-ui.js and table/table.ts.)

import { isSystem } from './words';
import { esc } from './ui.js';
import './styles/scene.css';

export const SCENES = {
  list: () => import('./table/shelf'),
  calendar: () => import('./table/road'),
  days: () => import('./land/ridges'),
  me: () => import('./table/chair'),
  coach: () => import('./table/cups'),
  settings: () => import('./table/key'),
};
const $ = (sel, root = globalThis.document) => root?.querySelector(sel) ?? null;

// The page's own words, with the picture behind them. `label` says the picture to someone who can't
// see it. `over`: what stands on the picture.
export const painted = (name, words, label, over = '') =>
  `<section class="scene" id="scene" data-scene="${name}"><div class="scene-stage" id="sceneStage" role="img" aria-label="${esc(label)}"></div><div class="scene-words" id="sceneWords">${words}</div>${over}</section>`;

let host = null; // table/scene.ts, once it's here
const here = new Map(); // the scenes already loaded
let now = null; // what the open page wants shown: { name, model, ready }
const stageOf = (name) => $(`#scene[data-scene="${name}"] #sceneStage`);

export const sceneOf = (name) => (host ? here.get(name) : undefined);

// After the page is drawn, and again when what's in the picture changed. `ready` is told the scene
// just before it's shown.
export function showScene(name, model, label, ready) {
  const stage = stageOf(name);
  if (!stage) return;
  if (label) stage.setAttribute('aria-label', label);
  now = { name, model, ready };
  put();
}
function put() {
  if (!now) return;
  const { name, model, ready } = now;
  turned();
  if (!stageOf(name)?.clientWidth) return; // nothing to draw on: a phone on its side
  if (here.has(name)) {
    ready?.(here.get(name));
    host.mount(here.get(name), model);
    return;
  }
  load(name).then(
    () => now?.name === name && put(),
    () => {}, // the words are there without it
  );
}
// Turned upright, its place is there after all.
let listening = false;
function turned() {
  if (listening) return;
  listening = true;
  let soon;
  window.addEventListener('resize', () => {
    clearTimeout(soon);
    soon = setTimeout(() => now && stageOf(now.name)?.clientWidth && !stageOf(now.name).firstChild && put(), 120);
  });
}
const load = async (name) => {
  const [h, s] = await Promise.all([import('./table/scene'), SCENES[name]()]);
  host = h;
  here.set(name, s.default);
};

// Another page is open, one without a scene: what it used goes back to the device.
export function leaveScene() {
  if ($('#scene')) return;
  now = null;
  host?.leave();
  ahead();
}

// The scenes' code, a little after Arise is open and quiet, so the first one is there at once.
let asked = false;
function ahead() {
  if (asked || isSystem() || !document.body?.clientWidth) return;
  asked = true;
  setTimeout(() => (globalThis.requestIdleCallback ?? setTimeout)(() => Object.keys(SCENES).forEach((n) => load(n).catch(() => {}))), 2500);
}

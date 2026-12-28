// The painted scene at the top of a page in the Arise look, from the page's side: where it goes and
// what's in it. The painting is table/scene.ts, loaded once the words are on the page; everything
// here works without it. (Today's own picture is first-ui.js and table/table.ts.)

import { isSystem } from './words';
import { esc } from './ui.js';
import './styles/scene.css';

const SCENES = {
  list: () => import('./table/shelf'),
  calendar: () => import('./table/road'),
};
const $ = (sel, root = globalThis.document) => root?.querySelector(sel) ?? null;

// The page's own words, with the picture behind them. `label` says the picture to someone who can't
// see it.
export const painted = (name, words, label) =>
  `<section class="scene" id="scene" data-scene="${name}"><div class="scene-stage" id="sceneStage" role="img" aria-label="${esc(label)}"></div><div class="scene-words" id="sceneWords">${words}</div></section>`;

let host = null; // table/scene.ts, once it's here
const here = new Map(); // the scenes already loaded
let now = null; // what the open page wants shown

// After the page is drawn, and again when what's in the picture changed.
export function showScene(name, model, label) {
  const stage = $(`#scene[data-scene="${name}"] #sceneStage`);
  if (!stage) return;
  if (label) stage.setAttribute('aria-label', label);
  now = { name, model };
  if (here.has(name)) return host.mount(here.get(name), model);
  if (!stage.clientWidth) return; // nothing to draw on
  load(name).then(
    () => now?.name === name && $(`#scene[data-scene="${name}"]`) && host.mount(here.get(name), now.model),
    () => {}, // the words are there without it
  );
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

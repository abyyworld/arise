// @vitest-environment jsdom
// The pictures of the other pages: what stands where, and putting one on a page and taking it off
// again (with a painter that only says what it was asked).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LayerSpec, Painted, Shown } from './engine';
import { OBJECT, shelved, shelfWords } from './objects';
import { FURNITURE } from './room';
import type { At, Scene } from './scene';

const did = vi.hoisted(() => ({ painted: [] as string[], live: new Set<object>(), shows: 0, last: [] as { name: string; paint: number }[], looks: [] as string[], worn: '', wore: [] as string[], tall: 3000, during: null as (() => void) | null, freed: 0, on: 0, can: true }));
vi.mock('./engine', () => ({
  Painter: class {
    static async on(_: unknown, look: string) {
      did.on++;
      did.looks.push(look);
      return did.can ? new this() : null;
    }
    gl = { fenceSync: () => null, flush() {}, deleteSync() {}, isContextLost: () => false, SYNC_GPU_COMMANDS_COMPLETE: 0 };
    async look(src: string) {
      did.looks.push(src);
      return true;
    }
    wear(src: string) {
      did.worn = src;
      return true;
    }
    *layer(_: unknown, L: LayerSpec): Generator<void, LayerSpec & Painted, void> {
      yield;
      did.painted.push(L.name);
      did.wore.push(did.worn);
      if (did.painted.length === 1) did.during?.();
      const c = {};
      did.live.add(c);
      return { ...L, c, d: c, w: 1, h: 1 };
    }
    drop = (L: Painted) => void did.live.delete(L.c);
    show(_: unknown, layers: Shown[]) {
      did.shows++;
      did.last = layers.map(({ name, paint }) => ({ name, paint }));
    }
    free = () => void did.freed++;
  },
}));

const W = 390, H = 360;
const at = (o: Partial<At> = {}): At => ({ W, H, A: W / H, unit: H / 2, wide: false, hour: 11, night: false, words: 120, base: 100, right: 280, y: (px) => 1 - (2 * px) / H, ...o });
const wide = (o: Partial<At> = {}) => at({ W: 1440, H: 440, A: 1440 / 440, unit: 220, wide: true, base: 330, words: 350, right: 440, y: (px) => 1 - (2 * px) / 440, ...o });
const thing = (id: string, object: number = OBJECT.books, done = false) => ({ id, title: id, object, hue: 0.1, done });

describe('what stands on the shelf', () => {
  const x = (id: string) => ({ id });
  it('starts with the next one, and keeps one place for what waits for someone else', () => {
    expect(shelved([x('a'), x('b'), x('c'), x('d'), x('e')], [x('w')], 'c').map((t) => t.id)).toEqual(['c', 'a', 'w', 'b', 'd']);
    expect(shelved([], [x('w'), x('v')], null).map((t) => t.id)).toEqual(['w', 'v']);
    expect(shelved([], [], null)).toEqual([]);
  });
  it('is said in words', () => {
    expect(shelfWords(['Grant', 'Post'])).toBe('A painting of a shelf on the wall, with the next things on your list on it: Grant, Post.');
    expect(shelfWords([])).toContain('a jug and a plant');
  });
  it('puts tall things after the others, and the room’s own where there is space', async () => {
    const { line } = await import('./shelf');
    expect(line([thing('p', OBJECT.plant), thing('b')], 4).map((t) => t.o)).toEqual([OBJECT.books, OBJECT.plant, OBJECT.jug]);
    expect(line([], 3).map((t) => t.o)).toEqual([OBJECT.lemons, OBJECT.jug, OBJECT.plant]);
    expect(line(['a', 'b', 'c', 'd'].map((i) => thing(i)), 3)).toHaveLength(3);
  });
  it('keeps every thing between the edges, clear of the title on a laptop, and no card yellow', async () => {
    const shelf = (await import('./shelf')).default, things = ['a', 'b', 'c', 'd', 'e'].map((i) => thing(i, OBJECT.card));
    for (const place of [at(), at({ W: 320, A: 320 / H }), wide(), wide({ W: 2200, A: 5 })]) {
      const on = shelf.compose(place, { things, next: 'a' }).layers.filter((l) => l.o);
      expect(on.length).toBeGreaterThan(1);
      const px = (v: number) => (v + place.A) * place.unit;
      for (const l of on) {
        expect(px((l.rect[0] + l.rect[2]) / 2)).toBeLessThan(place.W);
        expect(px((l.rect[0] + l.rect[2]) / 2)).toBeGreaterThan(place.wide ? place.right : 0);
        expect(l.hue).toBeGreaterThanOrEqual(0.34);
      }
      expect(on.filter((l) => l.next).map((l) => l.name)).toEqual(['a']);
    }
  });
});

describe('the road', () => {
  it('goes from the foot of the picture up to the top of the hill, smaller all the way', async () => {
    const { roadAt } = await import('./road');
    const hill = { x: 0.3, top: 0.2, side: 0, low: -1, wide: 1, sway: 0.5, way: 0.2, turn: 0.5, size: 0.2 };
    const all = Array.from({ length: 21 }, (_, i) => roadAt(hill, i / 20));
    expect(all[0].y).toBeCloseTo(-1);
    expect(all.at(-1)!.x).toBeCloseTo(0.3);
    expect(all.every((r, i) => !i || (r.y > all[i - 1].y && r.near < all[i - 1].near))).toBe(true);
  });
  it('paints only the land again when the days change, and walks up as you scroll', async () => {
    const road = (await import('./road')).default, days = (n: number) => ({ days: Array.from({ length: 7 }, (_, i) => i < n) });
    const a = road.compose(wide(), days(1)).layers, b = road.compose(wide(), days(4)).layers;
    expect(a.filter((l, i) => l.key !== b[i].key).map((l) => l.name)).toEqual(['land']);
    const now = a.find((l) => l.name === 'now')!, see = (x: number, y: number): [number, number] => [x, y];
    const high = (p: number) => now.move!(p, see).tile![3];
    expect(high(1)).toBeGreaterThan(high(0));
  });
});

describe('the rooms of Me, Coach and Settings', () => {
  const places = { phone: at(), small: at({ W: 320, A: 320 / H }), laptop: wide(), broad: wide({ W: 2200, A: 5 }) };
  const rooms = { me: () => import('./chair'), coach: () => import('./cups'), settings: () => import('./key') };
  it('keep every thing on the page, and off the words on a laptop', async () => {
    for (const load of Object.values(rooms)) {
      const room = (await load()).default;
      for (const [name, place] of Object.entries(places)) {
        const things = room.compose(place, null).layers.filter((l) => l.o);
        expect(things.length).toBeGreaterThanOrEqual(3);
        for (const l of things) {
          const middle = ((l.rect[0] + l.rect[2]) / 2 + place.A) * place.unit;
          expect(middle, `${name} ${l.name}`).toBeGreaterThan(place.wide ? place.right : 0);
          expect(middle, `${name} ${l.name}`).toBeLessThan(place.W);
        }
      }
    }
  });
  it('keep the lamp under the bar and the hills under the words in a short laptop window', async () => {
    const chair = (await import('./chair')).default, short = wide({ H: 430, A: 1470 / 430, W: 1470, unit: 215, y: (px) => 1 - (2 * px) / 430 });
    const lamp = chair.compose(short, null).layers.find((l) => l.o === FURNITURE.lamp)!;
    expect(((1 - lamp.rect[3]) * 430) / 2).toBeGreaterThan(70); // the bar is 76 px, and the rect has a little air
    const hills = (await import('../land/ridges')).default, days = { hours: Array.from({ length: 336 }, (_, i) => (i % 3 ? 0.6 : 0.2)), now: 24, from: 5, to: 24, end: '2026-10-16', today: false };
    const place = wide({ W: 1470, H: 538, A: 1470 / 538, unit: 269, words: 360, y: (px: number) => 1 - (2 * px) / 538 });
    const top = (words: number) => (hills.compose({ ...place, words }, days).env.uHor as number[])[0];
    expect(top(360)).toBeLessThan(top(200)); // lower where the words come further down
  });
  it('light the lamp in the evening only', async () => {
    const chair = (await import('./chair')).default, lamp = (hour: number, night: boolean) => (chair.compose(wide({ hour, night }), null).env.uLampC as number[])[0];
    expect(lamp(12, false)).toBe(0);
    expect(lamp(21, true)).toBeGreaterThan(0);
  });
  it('is a scene of its own for every page, with a flat picture for devices that can’t paint', async () => {
    const { SCENES } = await import('../scene-ui.js'), { FLAT } = await import('./flat');
    const all = await Promise.all(Object.entries(SCENES as Record<string, () => Promise<{ default: Scene }>>).map(async ([name, load]) => [name, (await load()).default] as const));
    expect(all.map(([name]) => name)).toEqual(['list', 'calendar', 'days', 'me', 'coach', 'settings']);
    expect(new Set(all.map(([, s]) => s.where)).size).toBe(all.length);
    for (const [name, s] of all) expect(!!FLAT[name] || !!s.flat, name).toBe(true);
  });
});

describe('a scene on its page', () => {
  let host: typeof import('./scene');
  const simple = (where: number): Scene<{ n: string }> => ({
    look: `look ${where}`,
    where,
    compose: (_, { n }) => ({ env: {}, cam: [0, 1, 1, 0], layers: [{ name: 'wall', kind: 6, z: 0, rect: [0, 0, 1, 1], brush: [] }, { name: 'thing', key: n, kind: 5, z: 0, rect: [0, 0, 1, 1], brush: [], done: true }] }),
    view: (_, cam) => ({ cam, x: 0 }),
  });
  const page = () => (document.body.innerHTML = '<div id="app"><section class="scene" id="scene"><div id="sceneStage"></div><div id="sceneWords"><h1 data-title>Your list</h1></div></section></div>');
  const size = { w: 390 };
  const scroll = async (y: number) => {
    Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
    window.dispatchEvent(new Event('scroll'));
    await new Promise((r) => setTimeout(r, 600));
  };
  const until = (fn: () => boolean) => vi.waitFor(() => expect(fn()).toBe(true), { timeout: 3000, interval: 5 });
  beforeEach(async () => {
    vi.resetModules();
    Object.assign(did, { painted: [], shows: 0, last: [], looks: [], worn: '', wore: [], tall: 3000, during: null, freed: 0, on: 0, can: true });
    did.live.clear();
    size.w = 390;
    vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockImplementation(() => did.tall); // a page with something on it
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => size.w);
    for (const [k, v] of [['clientHeight', 360]] as const) vi.spyOn(HTMLElement.prototype, k, 'get').mockReturnValue(v);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    page();
    host = await import('./scene');
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    document.body.innerHTML = '';
    host.leave(); // so it doesn't listen on the next one's page
  });

  it('paints it once, and draws nothing more at rest', async () => {
    host.mount(simple(1), { n: 'a' });
    expect(document.querySelectorAll('#sceneStage canvas')).toHaveLength(1);
    await until(() => did.last.length === 2 && did.last.every((l) => l.paint > 1));
    await new Promise((r) => setTimeout(r, 900)); // the first time, the paint goes on in under a second
    const { shows } = did;
    await new Promise((r) => setTimeout(r, 120));
    expect(did.shows).toBe(shows);
    expect(did.painted).toEqual(['wall', 'thing']);
  });
  it('keeps the picture when the page is drawn again, and paints only what changed', async () => {
    const s = simple(1);
    host.mount(s, { n: 'a' });
    await until(() => did.painted.length === 2);
    const canvas = document.querySelector('canvas');
    page();
    host.mount(s, { n: 'a' });
    expect(document.querySelector('canvas')).toBe(canvas);
    await new Promise((r) => setTimeout(r, 60));
    expect(did.painted).toHaveLength(2);
    host.mount(s, { n: 'b' });
    await until(() => did.painted.length === 3);
    expect(did.painted[2]).toBe('thing');
    await until(() => did.live.size === 2); // what it was goes
  });
  it('goes from page to page on one painter, and gives everything back when left', async () => {
    const [a, b] = [simple(1), simple(2)];
    for (let i = 0; i < 6; i++) {
      page();
      host.mount(i % 2 ? b : a, { n: 'a' });
      const n = did.painted.length;
      await until(() => did.painted.length === n + 2);
    }
    expect(did.on).toBe(1);
    // Today's table sits down next: nothing of the scene's size stays on the canvas.
    const { canvas, sit } = await import('./studio');
    expect(canvas!.style.height).toBe('360px');
    const today = { look: 'today', where: 0, ready() {}, draw: () => false, gone() {}, lost() {}, cannot() {} };
    sit(document.getElementById('sceneStage')!, today);
    expect(canvas!.style.height).toBe('');
    page();
    host.mount(b, { n: 'a' });
    expect(did.looks.at(-1)).toBe('look 2');
    await until(() => did.live.size === 2);
    document.body.innerHTML = '<div id="app"></div>';
    host.leave();
    expect(did.live.size).toBe(0);
    await until(() => did.freed === 1);
    expect(document.querySelector('canvas')).toBeNull();
  });
  it('keeps the words and what is behind them alike: night over a light page waits for them to scroll away', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 16, 22) });
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return { top: 0, bottom: this.id === 'sceneWords' ? 200 : 360 } as DOMRect;
    });
    const words = () => document.getElementById('scene')!.style.getPropertyValue('--words');
    host.mount(simple(1), { n: 'a' });
    await until(() => did.last.length === 2 && did.last.every((l) => l.paint > 1));
    await vi.waitFor(() => expect(words()).toBe('rgb(241 240 231)'), { timeout: 3000 }); // light on the night
    await scroll(120);
    expect(words()).toBe('rgb(241 240 231)');
    expect(did.last.every((l) => l.paint > 1)).toBe(true);
    await scroll(280);
    expect(words()).not.toBe('rgb(241 240 231)');
    await scroll(0);
  });
  it('ends on clean paper on a page that only scrolls a little, and stays the painting on one that doesn’t', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 16, 11) });
    did.tall = window.innerHeight + 150; // less than the picture is tall
    host.mount(simple(1), { n: 'a' });
    await until(() => did.last.length === 2 && did.last.every((l) => l.paint > 1));
    await scroll(149);
    expect(did.last.every((l) => l.paint === 0)).toBe(true);
    expect(document.getElementById('sceneStage')!.style.visibility).toBe('hidden');
    await scroll(0);
    did.tall = window.innerHeight + 40;
    await scroll(39);
    expect(did.last.every((l) => l.paint > 1)).toBe(true);
    await scroll(0);
  });
  it('paints what changed while the first picture was on its way', async () => {
    const s = simple(1);
    did.during = () => host.mount(s, { n: 'b' }); // the wall is there, the thing isn't
    host.mount(s, { n: 'a' });
    await until(() => did.painted.length === 3);
    expect(did.painted).toEqual(['wall', 'thing', 'thing']);
    await until(() => did.live.size === 2);
  });
  it('paints every page from its own still life, however fast you go', async () => {
    const [a, b] = [simple(1), simple(2)];
    host.mount(a, { n: 'a' });
    await until(() => did.painted.length === 2);
    page();
    host.mount(b, { n: 'a' });
    page();
    host.mount(a, { n: 'a' }); // back again before it was ready
    await until(() => did.painted.length === 4);
    expect(did.wore).toEqual(Array(4).fill('look 1'));
  });
  it('comes when a phone that was on its side is turned upright', async () => {
    const { showScene, painted } = await import('../scene-ui.js');
    document.body.innerHTML = `<div id="app">${painted('list', '<h1 data-title>Your list</h1>', 'A shelf')}</div>`;
    size.w = 0; // no place for a picture (scene.css)
    showScene('list', { things: [], next: null });
    await new Promise((r) => setTimeout(r, 60));
    expect(document.querySelector('canvas')).toBeNull();
    size.w = 390;
    window.dispatchEvent(new Event('resize'));
    await until(() => !!document.querySelector('#sceneStage canvas'));
  });
  it('tries again when it’s seen, if the device took the painter back out of sight', async () => {
    host.mount(simple(1), { n: 'a' });
    await until(() => did.painted.length === 2);
    const canvas = document.querySelector('canvas')!, scene = document.getElementById('scene')!;
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    canvas.dispatchEvent(new Event('webglcontextlost'));
    await vi.advanceTimersByTimeAsync(20_000);
    expect(scene.dataset.paint).not.toBe('no'); // it may yet come back
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(2_000);
    expect(scene.dataset.paint).toBe('no'); // it didn't: the flat picture
    expect(document.querySelector('canvas')).toBeNull();
  });
  it('shows a flat picture where the device can’t paint', async () => {
    did.can = false;
    document.getElementById('scene')?.setAttribute('data-scene', 'list');
    host.mount(simple(1), { n: 'a' });
    await until(() => !!document.querySelector('.scene-flat'));
    expect(document.getElementById('scene')!.dataset.paint).toBe('no');
    expect(document.querySelector('canvas')).toBeNull();
  });
});

describe('Today under its picture', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });
  it('keeps room for the drawing under the button, so the rest of the page never lies behind it', async () => {
    vi.resetModules();
    Object.assign(did, { painted: [], during: null, can: true });
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1470);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(690);
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(396);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this.id === 'tableBig' ? 228 : 191; // a short list
    });
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return new DOMRect(0, 0, 400, this.className === 'first-do' ? 406 : 0); // the foot of the button
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    document.body.innerHTML = '<div id="app"><section class="table" id="first"><div id="tableTop"><p>12:00</p><div class="table-now"><h1>A long title</h1></div><div class="first-do"></div><canvas id="tableBig"></canvas></div><div id="tableStage"></div><section id="tableList"></section></section></div>';
    const { mount, leave } = await import('./table');
    mount({ things: [{ id: 'a', title: 'A long title', object: OBJECT.card, hue: 0.6, done: false, today: true }], next: 'a' } as never);
    const app = document.getElementById('app')!, big = document.getElementById('tableBig') as HTMLCanvasElement;
    await vi.waitFor(() => expect(big.style.top).toBe('440px'), { timeout: 3000, interval: 5 });
    await new Promise((r) => setTimeout(r, 50));
    const under = parseFloat(app.style.getPropertyValue('--under')), tall = parseFloat(app.style.getPropertyValue('--tall'));
    expect(tall + under).toBeGreaterThan(440 + 100); // the drawing is about 200 px tall
    leave();
  });
  it('is painted again at the new size when the window changed just before Today was drawn again', async () => {
    vi.resetModules();
    Object.assign(did, { painted: [], during: null, can: true });
    const size = { w: 1440, h: 900 };
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => size.w);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => size.h);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => new DOMRect(0, 0, 300, 300));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    document.body.innerHTML = '<div id="app"><section class="table" id="first"><div id="tableTop"><p>12:00</p><div class="table-now"><h1>Soup</h1></div><div class="first-do"></div><canvas id="tableBig"></canvas></div><div id="tableStage"></div><section id="tableList"></section></section></div>';
    const { mount, leave } = await import('./table'), model = { things: [{ id: 'a', title: 'Soup', object: OBJECT.books, hue: 0.6, done: false, today: true }], next: 'a' } as never;
    mount(model);
    const paint = () => document.querySelector<HTMLCanvasElement>('#tableStage canvas')!;
    await vi.waitFor(() => expect(paint().width).toBe(1440), { timeout: 3000, interval: 5 });
    [size.w, size.h] = [390, 844];
    mount(model); // before the window said it changed
    await vi.waitFor(() => expect([paint().width, paint().height]).toEqual([390, 844]), { timeout: 3000, interval: 5 });
    leave();
  });
});

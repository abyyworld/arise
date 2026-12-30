// @vitest-environment jsdom
// The flat picture of the hills on Days, for a device that can't paint: a rough one at once, one
// worker at a time, and the last one stays up until the new one is there.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LandInput } from './draw';

const page = vi.hoisted(() => ({ flat: null as null | ((stage: HTMLElement) => void) }));
vi.mock('../scene-ui.js', () => ({
  sceneOf: () => null,
  showScene: (_: string, __: unknown, ___: unknown, ready: (s: object) => void) => {
    const scene = { hooks: {} as { flat?: (stage: HTMLElement) => void }, fly() {} };
    ready(scene);
    page.flat = scene.hooks.flat!;
  },
}));

const all: Fake[] = [];
class Fake {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  input: LandInput | null = null;
  over = false;
  constructor() {
    all.push(this);
  }
  postMessage(input: LandInput) {
    this.input = input;
  }
  terminate() {
    this.over = true;
  }
  done() {
    const { width, height } = this.input!;
    this.onmessage!({ data: { width, height, pixels: new Uint8ClampedArray(width * height * 4), crest: new Float32Array(width) } });
  }
}
const running = () => all.filter((w) => !w.over);
const settle = () => new Promise((r) => setTimeout(r, 0));

describe('the flat hills', () => {
  let stage: HTMLElement, wide = 200;
  beforeEach(() => {
    vi.stubGlobal('Worker', Fake);
    vi.stubGlobal('ImageData', class {});
    vi.stubGlobal('devicePixelRatio', 2);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ putImageData() {} } as never);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => wide);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(100);
    document.body.innerHTML = '<div id="stage"></div>';
    stage = document.getElementById('stage')!;
  });
  it('comes rough, then sharp, then stays until the next is there', async () => {
    const onScene = vi.fn();
    await (await import('./land')).showLand({ dark: false, onScene } as never);
    page.flat!(stage);
    page.flat!(stage); // asked twice, worked out once
    expect(running().map((w) => w.input!.width)).toEqual([60]);
    all[0].done();
    await settle();
    expect(stage.querySelector('canvas')!.width).toBe(60);
    expect(onScene).toHaveBeenLastCalledWith(expect.objectContaining({ width: 200, live: false }));
    expect(running().map((w) => w.input!.width)).toEqual([400]);
    running()[0].done();
    await settle();
    const sharp = stage.querySelector('canvas')!;
    expect([sharp.width, sharp.className]).toEqual([400, 'land']);
    expect(running()).toHaveLength(0);
    // A new size twice in a row: the first is stopped, and the old picture is still up.
    wide = 300;
    page.flat!(stage);
    wide = 320;
    page.flat!(stage);
    expect(running().map((w) => w.input!.width)).toEqual([640]);
    expect(stage.querySelector('canvas')).toBe(sharp);
    running()[0].done();
    await settle();
    expect(stage.querySelectorAll('canvas')).toHaveLength(1);
    expect(stage.querySelector('canvas')!.width).toBe(640);
  });
});

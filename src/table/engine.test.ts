// The painter itself, with a graphics chip that only says yes: which still life a layer is painted
// from while another page's is still being got ready.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { Painter } from './engine';

afterEach(() => vi.useRealTimers());

// Every call answers with something new; a program is done once its still life isn't held back.
function chip(held: Set<string>) {
  const used: string[] = [], src = new WeakMap<object, string>(), DONE = 0x91b1;
  const special: Record<string, unknown> = {
    getExtension: () => ({ COMPLETION_STATUS_KHR: DONE }),
    shaderSource: (s: object, text: string) => src.set(s, text),
    attachShader: (p: object, s: object) => src.set(p, src.get(s)!), // the last one is the still life
    getProgramParameter: (p: object, what: unknown) => what !== DONE || !held.has(src.get(p)!),
    useProgram: (p: object) => used.push(src.get(p)!),
    isContextLost: () => false,
  };
  const gl = new Proxy({}, { get: (_, k: string) => special[k] ?? (k === k.toUpperCase() ? k : () => ({})) });
  return { used, canvas: { getContext: () => gl } as unknown as HTMLCanvasElement };
}

describe('the painter', () => {
  it('paints from the still life the open page wears, whichever was ready last', async () => {
    vi.useFakeTimers();
    const held = new Set(['late']), { used, canvas } = chip(held);
    const P = (await Painter.on(canvas, 'first'))!, late = P.look('late');
    expect(P.wear('late')).toBe(false); // not ready: the page waits
    expect(P.wear('first')).toBe(true);
    held.clear();
    await vi.advanceTimersByTimeAsync(50);
    expect(await late).toBe(true); // ready while the first page is open again
    const paint = () => {
      used.length = 0;
      P.layer({}, { name: 'wall', kind: 6, z: 0, rect: [0, 0, 1, 1], brush: [] }, 10, 1).next();
      return used[0];
    };
    expect(paint()).toBe('first');
    expect(P.wear('late')).toBe(true);
    expect(paint()).toBe('late');
  });
});

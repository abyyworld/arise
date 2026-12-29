// The Coach's picture: the same table with two cups on it, and an empty chair on the other side:
// room for someone to think with. As you scroll you lean in over the table, towards the cups.

import type { Uniforms } from './engine';
import { clamp, smooth } from './hand';
import { OBJECT } from './objects';
import { big, furniture, FURNITURE, PATCH, plaster, type Put, roomEnv, standing, thingLayer, under, wallLayer } from './room';
import type { At, Plan, Scene } from './scene';
import { CLOTH, stillLife, THING, withThings } from './shaders';

const WALL_Z = -1.1, EDGE = -0.42, HIGH = 0.62; // the far edge of the table, and how high it is

function compose(at: At): Plan {
  const { W, H, unit, A, wide, y } = at, cz = 2.2, cy = 0.62;
  const k = wide ? clamp(W * 0.33, 380, 560) : clamp(Math.min(W * 0.86, (H - 92 - at.words) * 2), 180, 420); // page pixels to one of the room's measures; on a phone the chair stays under the words
  const f = (k * cz) / unit, sh = y(H - (wide ? 104 : 92)) + (cy * f) / cz, world = (px: number) => ((px / unit - A) * cz) / f, cam = [cy, cz, f, sh] as const;
  const middle = world(wide ? W * 0.73 : W * 0.53), S = wide ? 0.8 : 0.66, b = big(S), X = A * 1.12;
  const chair: Put = { o: FURNITURE.chair, at: [middle + 0.05, -0.72, 0.5], half: 0.42, top: 1.1 - HIGH, low: -0.05, leaves: [0.3, 0.72], comes: 0.3 };
  const cups: Put[] = [
    { o: OBJECT.cup, at: [middle - 0.2, -0.16, 2.5], half: 0.13, top: 0.16, leaves: [0.56, 0.94], comes: 0.8 },
    { o: OBJECT.lemons, at: [middle + 0.34, -0.12, 0.3], half: 0.15, top: 0.13, leaves: [0.5, 0.86], comes: 0.9 },
    { o: OBJECT.cup, at: [middle + 0.05, 0.2, -0.4], half: 0.14, top: 0.16, leaves: [0.6, 1], comes: 1 },
  ];
  const env: Uniforms = { ...roomEnv(at, cam, WALL_Z, middle), ...standing([chair, ...cups]) };
  env.uPatch = [middle - (wide ? 0.32 : 0.1), 0.06, wide ? 0.8 : 0.52, under(at, cam, WALL_Z, 0.06, wide ? 1.05 : 0.9)];
  env.uLamp = [middle + (wide ? 0.62 : 0.5), 0.75, 0.3, 1];
  env.uLampC = (env.uLampC as number[]).map((v) => v * (wide ? 2.6 : 3));
  const far = sh - (cy * f) / (cz - EDGE);
  const layers = [
    wallLayer(at, WALL_Z, far - 0.12, S),
    thingLayer(chair, cam, at.night, wide ? 0.9 : 0.74),
    { name: 'table', kind: 4, z: 1000, rect: [-X, -1.05, X, far + 0.005] as const, hatch: at.night ? 0.22 : 0.5, rel: 0.15, cal: 0.6, under: true, hold: true, brush: [b(46, 2.8, 2.4, 0, 0.35), b(46, 2.8, 3, 0, 0.35), b(18, 3.4, 2.6, 0.03, 0.2), b(6, 3.6, 2.6, 0.06, 0.1)], leaves: [0.34, 0.86] as const, comes: 0.5 },
    ...cups.map((q) => thingLayer(q, cam, at.night, wide ? 0.8 : 0.62)),
  ];
  return { env, cam, layers };
}

function view(p: number, [cy, cz, f, sh]: Plan['cam']) {
  const k = smooth(0, 1, p);
  return { cam: [cy + 0.28 * k, cz - 0.5 * k, f, sh + 0.2 * k], x: 0 };
}

const cups: Scene<null> = { look: withThings(stillLife(PATCH, `#define EDGE ${EDGE}\n`, plaster(), CLOTH, THING), furniture(HIGH)), where: 6, compose, view };
export default cups;

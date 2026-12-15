// The same land as draw.ts, as a grid of heights for the live picture (scene.ts). Pure. Every row
// is a distance, every column an hour, so the hours line up on every ridge however the view moves.

import { ground, HALF, NEAR, smooth, STEP, timeline } from './draw';

export interface TerrainInput {
  hours: readonly number[]; // 24 for each day, oldest first, today last
  now: number;
  from: number; // the hours across the nearest ridge
  to: number;
  cols: number;
  rows: number;
}
export interface Terrain {
  cols: number;
  rows: number;
  days: number;
  data: Float32Array; // for each point: its height, and how steep it is across and away
}

// The grid runs past both ends of the day, so the far ridges and a moving view still have land.
export const U0 = -0.55;
export const U1 = 1.55;
export const Z0 = 0.4;
export const farOf = (days: number) => NEAR + STEP * (days + 1.4);
export const FAN = 0.86; // how much a ridge widens with distance, so it fills the view
const wide = (z: number) => HALF * (Math.max(z, NEAR) / NEAR) ** FAN;

export function makeTerrain({ hours, now, from, to, cols, rows }: TerrainInput): Terrain {
  const days = Math.max(1, Math.ceil(hours.length / 24)), far = farOf(days), value = timeline(hours, now);
  const h = new Float32Array(cols * rows), data = new Float32Array(cols * rows * 3);
  const zOf = (j: number) => Z0 + ((far - Z0) * j) / (rows - 1), uOf = (i: number) => U0 + ((U1 - U0) * i) / (cols - 1);
  for (let j = 0; j < rows; j++) {
    const z = zOf(j), w = wide(z), back = smooth(NEAR, NEAR + 1, z), front = smooth(NEAR - 0.8, NEAR, z);
    for (let i = 0; i < cols; i++) {
      const u = uOf(i), x = (2 * u - 1) * w, hour = from + u * (to - from);
      const warp = ground(x * 0.9 + 7, z * 0.9 + 53, 3) - 0.4;
      const f = Math.max(0, (z - NEAR) / STEP + warp * 0.9 * back), d = Math.floor(f), t = f - d, hr = hour + warp * 2.6 * back;
      const a = value(d, hr), e = a + (value(d + 1, hr) - a) * t * t * (3 - 2 * t), c = Math.cos(Math.PI * t);
      const written = f > 0.55 ? 1 : 1 - smooth(now - 0.1, now + 1, hour) * (1 - smooth(0.15, 0.55, f));
      const rough = 0.1 + (0.24 + e * 1.05) * written * (0.12 + 0.88 * front);
      h[j * cols + i] = e * (0.55 + 0.45 * c * c) * 0.46 * front + ground(x * 1.25 + 31, z * 1.25 + 11, 7) * rough;
    }
  }
  const dz = (far - Z0) / (rows - 1);
  for (let j = 0; j < rows; j++) {
    const dx = (2 * wide(zOf(j)) * (U1 - U0)) / (cols - 1);
    for (let i = 0; i < cols; i++) {
      const k = j * cols + i, l = i ? k - 1 : k, r = i < cols - 1 ? k + 1 : k, n = j ? k - cols : k, m = j < rows - 1 ? k + cols : k;
      data[k * 3] = h[k];
      data[k * 3 + 1] = (h[r] - h[l]) / (dx * (r - l || 1));
      data[k * 3 + 2] = (h[m] - h[n]) / (dz * ((m - n) / cols || 1));
    }
  }
  return { cols, rows, days, data };
}

// How high the ridge of `day` days ago is at `u` (0 the first hour shown, 1 the last).
export function ridge({ cols, rows, days, data }: Terrain, day: number, u: number): number {
  const z = NEAR + STEP * day, j = Math.min(rows - 1, Math.max(0, Math.round(((z - Z0) / (farOf(days) - Z0)) * (rows - 1))));
  const p = Math.min(cols - 1.001, Math.max(0, ((u - U0) / (U1 - U0)) * (cols - 1))), i = Math.floor(p), t = p - i;
  return data[(j * cols + i) * 3] * (1 - t) + data[(j * cols + i + 1) * 3] * t;
}

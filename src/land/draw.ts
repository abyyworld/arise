// The land on Today: the last two weeks as ridges, one a day, the same hour in the same place on
// each, higher where more happened. The nearest is today; the hours still to come are untouched
// snow. Pure: the same numbers always give the same picture, as plain pixels, with no library and
// nothing from the network. worker.ts runs it off the page; hours.ts makes the numbers.
//
// How: for every column of the picture a ray walks the land from near to far and paints what rises
// above what's painted already. The ground is noise worn by its own slopes, lifted by the hours.

export type LightName = 'dawn' | 'noon' | 'late' | 'night';
export interface LandInput {
  width: number;
  height: number;
  hours: readonly number[]; // 24 for each day, oldest first, today last; 0 to 1
  now: number; // the hour now, 0 to 24
  from: number; // the hours across the nearest ridge
  to: number;
  light: LightName;
  horizon: number; // 0 (top) to 1
}
export interface Land {
  width: number;
  height: number;
  pixels: Uint8ClampedArray;
  crest: Float32Array; // how far down today's ridge is, for every column
}

type RGB = readonly [number, number, number];
export interface Light {
  top: RGB; mid: RGB; low: RGB; glow: RGB; sun: RGB; sky: RGB;
  alt: number; x: number; halo: number; disc: boolean; stars: boolean; fog: RGB;
}

// The sky from the top down, then the light on the ground. `x`: where the light comes from.
export const LIGHTS: Record<LightName, Light> = {
  dawn: { top: [126, 160, 184], mid: [196, 211, 217], low: [224, 214, 212], glow: [255, 208, 160], sun: [1.28, 0.98, 0.7], sky: [0.4, 0.5, 0.62], alt: 0.2, x: 0.2, halo: 0.55, disc: true, stars: false, fog: [148, 172, 194] },
  noon: { top: [112, 156, 190], mid: [180, 206, 222], low: [222, 232, 236], glow: [232, 238, 238], sun: [1.08, 1.04, 0.96], sky: [0.46, 0.55, 0.66], alt: 0.62, x: 0.32, halo: 0, disc: false, stars: false, fog: [160, 186, 206] },
  late: { top: [134, 158, 184], mid: [206, 206, 212], low: [234, 208, 202], glow: [255, 190, 146], sun: [1.3, 0.88, 0.62], sky: [0.42, 0.48, 0.6], alt: 0.2, x: 0.82, halo: 0.5, disc: true, stars: false, fog: [154, 166, 190] },
  night: { top: [9, 17, 30], mid: [20, 35, 54], low: [44, 64, 86], glow: [96, 120, 146], sun: [0.34, 0.42, 0.54], sky: [0.075, 0.11, 0.165], alt: 0.5, x: 0.2, halo: 0, disc: false, stars: true, fog: [44, 52, 58] },
};

const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const GRID = new Float32Array(65536);
{
  let s = 7919;
  for (let i = 0; i < 65536; i++) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    GRID[i] = (s >>> 8) / 16777216;
  }
}
const at = (x: number, y: number) => GRID[(x & 255) + ((y & 255) << 8)];

// Rough ground, worn down where it's already steep (value noise that carries its own slope).
export function ground(x: number, y: number, octaves: number): number {
  let a = 0, b = 0.5, dx = 0, dy = 0, px = x, py = y;
  for (let i = 0; i < octaves; i++) {
    const ix = Math.floor(px), iy = Math.floor(py), fx = px - ix, fy = py - iy;
    const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10), uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const A = at(ix, iy), k1 = at(ix + 1, iy) - A, k2 = at(ix, iy + 1) - A, k4 = at(ix + 1, iy + 1) - A - k1 - k2;
    dx += 30 * fx * fx * (fx * (fx - 2) + 1) * (k1 + k4 * uy);
    dy += 30 * fy * fy * (fy * (fy - 2) + 1) * (k2 + k4 * ux);
    a += (b * (A + k1 * ux + k2 * uy + k4 * ux * uy)) / (1 + dx * dx + dy * dy);
    b *= 0.5;
    const nx = 1.6 * px - 1.2 * py;
    py = 1.2 * px + 1.6 * py;
    px = nx;
  }
  return a;
}

export const NEAR = 1.7; // how far today's ridge is
export const STEP = 0.62; // and each day behind it
export const HALF = 1.5; // half of today's ridge, side to side
export const CAM = 0.7; // the eye's height
const PER = 8; // points an hour
export const EMPTY_HOUR = 0.03;

// One smooth line through every hour of the two weeks, so midnight has no edge.
export function timeline(hours: readonly number[], now: number) {
  const days = Math.max(1, Math.ceil(hours.length / 24)), n = days * 24, line = new Float32Array(n * PER + 1), last = (days - 1) * 24;
  const h = (i: number) => (i < 0 ? hours[((i % 24) + 24) % 24] || 0 : i >= n || i > last + now ? 0 : hours[i] || 0);
  for (let p = 0; p <= n * PER; p++) {
    const t = p / PER - 0.5, c = Math.round(t);
    let sum = 0, w = 0;
    for (let i = c - 3; i <= c + 3; i++) {
      const k = Math.exp(-(((i - t) / 0.95) ** 2));
      sum += k * h(i);
      w += k;
    }
    line[p] = Math.max(EMPTY_HOUR, sum / w);
  }
  // `d` days ago at hour `hr` (past midnight runs into the next day).
  return (d: number, hr: number) => {
    let q = Math.min((last - d * 24 + hr) * PER, n * PER);
    while (q < 0) q += n * PER; // older than we know: the same land again
    const i = Math.min(n * PER - 1, Math.floor(q));
    return mix(line[i], line[i + 1], q - i);
  };
}

export function drawLand({ width: W, height: H, hours, now, from, to, light, horizon }: LandInput): Land {
  const px = new Uint8ClampedArray(W * H * 4), crest = new Float32Array(W).fill(H), L = LIGHTS[light];
  const days = Math.max(1, Math.ceil(hours.length / 24)), FAR = NEAR + STEP * Math.max(6, days - 0.4), hy = H * horizon;
  const Fx = ((W / 2) * NEAR) / HALF, Fy = Math.max(Fx, H * 0.62), value = timeline(hours, now);

  // The same hour is the same place on every ridge, from front to back.
  const hourOf = (x: number, z: number) => from + ((x * (NEAR / Math.max(z, NEAR)) ** 0.86 + HALF) / (2 * HALF)) * (to - from);
  const height = (x: number, z: number, octaves: number) => {
    const back = smooth(NEAR, NEAR + 1, z), warp = ground(x * 0.9 + 7, z * 0.9 + 53, 3) - 0.4;
    const f = Math.max(0, (z - NEAR) / STEP + warp * 0.9 * back), d = Math.floor(f), t = f - d, hr = hourOf(x, z) + warp * 2.6 * back;
    const e = mix(value(d, hr), value(d + 1, hr), t * t * (3 - 2 * t)), c = Math.cos(Math.PI * t);
    const front = smooth(NEAR - 0.8, NEAR, z), written = f > 0.55 ? 1 : 1 - smooth(now - 0.1, now + 1, hourOf(x, NEAR)) * (1 - smooth(0.15, 0.55, f));
    return (0.5 + 0.13 * f) * (e * (0.55 + 0.45 * c * c) * 0.46 * front + ground(x * 1.25 + 31, z * 1.25 + 11, octaves) * mix(0.1, 0.34 + e * 1.05, written * mix(0.12, 1, front)));
  };

  const sunX = L.x * W, sunY = hy - H * 0.03;
  const low: [number, number, number] = [0, 0, 0];
  const lowAt = (x: number) => {
    const g = Math.exp(-(((x - sunX) / (W * 0.3)) ** 2)) * 0.85;
    for (let c = 0; c < 3; c++) low[c] = mix(L.low[c], L.glow[c], g);
    return low;
  };

  // The sky
  const ring: RGB = [255, 238, 200];
  for (let x = 0; x < W; x++) {
    const lo = lowAt(x);
    for (let y = 0; y < H; y++) {
      const v = clamp(y / hy), i = (y * W + x) * 4, a = smooth(0, 0.62, v), b = smooth(0.5, 1, v);
      const halo = L.halo ? Math.exp(-Math.hypot((x - sunX) / H, (y - sunY) / H) * 7) * L.halo : 0;
      const n = (at(x * 7 + y, y * 13 + x) - 0.5) * 2.4; // keeps the sky free of bands
      for (let c = 0; c < 3; c++) px[i + c] = mix(mix(mix(L.top[c], L.mid[c], a), lo[c], b), ring[c], halo) + n;
      px[i + 3] = 255;
    }
  }
  if (L.stars) {
    const size = Math.max(1, Math.round(H / 900));
    for (let s = 0; s < 420; s++) {
      const x = Math.floor(at(s, 1) * (W - size)), y = Math.floor(at(s, 2) ** 1.5 * hy), m = 0.2 + at(s, 4) ** 3 * 0.75;
      for (let j = 0; j < size; j++) for (let k = 0; k < size; k++) for (let c = 0; c < 3; c++) { const i = ((y + j) * W + x + k) * 4 + c; px[i] = mix(px[i], 235, m); }
    }
  }
  if (L.disc) {
    const R = H * 0.028, sun: RGB = [255, 244, 214];
    for (let y = Math.max(0, Math.floor(sunY - R - 2)); y < Math.min(H, sunY + R + 2); y++)
      for (let x = Math.max(0, Math.floor(sunX - R - 2)); x < Math.min(W, sunX + R + 2); x++) {
        const a = clamp(R - Math.hypot(x - sunX, y - sunY) + 0.5), i = (y * W + x) * 4;
        for (let c = 0; c < 3; c++) px[i + c] = mix(px[i + c], sun[c], a);
      }
  }

  // The land
  const l0 = (L.x - 0.5) * 2.2, l2 = 0.55, ln = Math.hypot(l0, L.alt, l2), lx = l0 / ln, ly = L.alt / ln, lz = l2 / ln;
  const snowC: RGB = [0.93, 0.955, 0.98];
  for (let x = 0; x < W; x++) {
    const dir = (x + 0.5 - W / 2) / Fx, lo = lowAt(x);
    let floor = H, z = 0.5, met = false;
    while (z < FAR && floor > 0) {
      const wx = dir * z, oct = z < 2.6 ? 9 : z < 5 ? 8 : 7, h = height(wx, Math.max(z, NEAR - 0.6), oct), y = hy + ((CAM - h) / z) * Fy;
      if (!met && z >= NEAR) { crest[x] = clamp(y, 0, H); met = true; }
      if (y < floor) {
        const e = 0.0016 * z;
        let nx = -(height(wx + e, z, oct) - h) / e, ny = 1, nz = -(height(wx, z + e, oct) - h) / e;
        const nl = Math.hypot(nx, ny, nz);
        nx /= nl; ny /= nl; nz /= nl;
        let lit = clamp(nx * lx + ny * ly + nz * lz);
        if (lit > 0) {
          const j = at(x, (y * 3) | 0) * 0.9;
          let open = 1;
          for (let k = 1; k <= 12 && open > 0; k++) {
            const q = k - j, s = 0.012 + 0.0098 * q * q, over = height(wx + lx * s, z + lz * s, 4) - (h + ly * s + 0.012);
            if (over > 0) open = Math.min(open, clamp(1 - over * 14));
          }
          lit *= open;
        }
        const grit = ground(wx * 26, z * 26, 3), snow = smooth(0.5, 0.74, ny + (grit - 0.4) * 0.35), air = 0.62 + 0.38 * ny;
        const mist = clamp(1 - Math.exp(-Math.max(0, z - 1.15) * 0.17) * (0.9 + 0.1 * clamp(h)) + clamp(1 - h * 1.5) * smooth(1.8, 5, z) * 0.4);
        const y0 = Math.max(0, Math.ceil(y)), y1 = Math.min(H, Math.ceil(floor));
        if (y0 < y1) {
          for (let c = 0; c < 3; c++) {
            const base = mix(0.25 + c * 0.035 + grit * 0.1, snowC[c], snow), v = base * (L.sky[c] * air * 1.12 + L.sun[c] * lit * 1.05);
            const out = mix(285.6 * (1 - Math.exp(-v * 1.5)), mix(lo[c], L.fog[c], 0.42), mist);
            for (let yy = y0; yy < y1; yy++) px[(yy * W + x) * 4 + c] = out;
          }
        }
        floor = y;
      }
      z += 0.0011 * z + 0.0004;
    }
  }
  return { width: W, height: H, pixels: px, crest };
}

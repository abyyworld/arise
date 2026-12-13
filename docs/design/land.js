// The last two weeks as land. Each ridge is one day, left to right from morning to night, higher
// where more happened. The nearest ridge is today; the hours still to come are untouched snow.
// Drawn once, on the device, with no library: rays walk the land from near to far, column by column.

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

const PERM = new Float32Array(65536);
{ let s = 7919; for (let i = 0; i < 65536; i++) { s = (Math.imul(s, 1103515245) + 12345) >>> 0; PERM[i] = (s >>> 8) / 16777216; } }
const at = (x, y) => PERM[((x & 255) + ((y & 255) << 8)) & 65535];

// Rough ground, worn by water: each finer layer fades on slopes (value noise with its slope).
function ground(x, y, octaves) {
  let a = 0, b = 0.5, dx = 0, dy = 0, px = x, py = y;
  for (let i = 0; i < octaves; i++) {
    const ix = Math.floor(px), iy = Math.floor(py), fx = px - ix, fy = py - iy;
    const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10), uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const wx = 30 * fx * fx * (fx * (fx - 2) + 1), wy = 30 * fy * fy * (fy * (fy - 2) + 1);
    const A = at(ix, iy), B = at(ix + 1, iy), C = at(ix, iy + 1), D = at(ix + 1, iy + 1);
    const k1 = B - A, k2 = C - A, k4 = A - B - C + D;
    dx += wx * (k1 + k4 * uy); dy += wy * (k2 + k4 * ux);
    a += (b * (A + k1 * ux + k2 * uy + k4 * ux * uy)) / (1 + dx * dx + dy * dy);
    b *= 0.5;
    const nx = 1.6 * px - 1.2 * py; py = 1.2 * px + 1.6 * py; px = nx;
  }
  return a;
}

export const LIGHTS = {
  dawn: { top: [126, 160, 184], mid: [196, 211, 217], low: [224, 214, 212], glow: [255, 208, 160], sun: [1.28, 0.98, 0.7], sky: [0.4, 0.5, 0.62], alt: 0.2, stars: 0 },
  night: { top: [9, 17, 30], mid: [20, 35, 54], low: [44, 64, 86], glow: [96, 120, 146], sun: [0.34, 0.42, 0.54], sky: [0.075, 0.11, 0.165], alt: 0.5, stars: 1 },
};

// opts: days (days[0] is today; each a function of the hour giving 0 to 1), now (hour), from and to
// (the hours the nearest ridge spans), light, sunX (0 to 1), horizon (0 to 1).
export function drawLand(canvas, { days, now, from = 5, to = 24, light = 'dawn', sunX = 0.2, horizon = 0.5, scale = 1 }) {
  const W = Math.round(canvas.clientWidth * scale), H = Math.round(canvas.clientHeight * scale);
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d'), img = ctx.createImageData(W, H), px = img.data, L = LIGHTS[light];
  const NEAR = 1.7, STEP = 0.62, FAR = NEAR + STEP * 13.6, HALF = 1.5, hy = H * horizon, CAM = 0.7;
  const Fx = ((W / 2) * NEAR) / HALF, Fy = Math.max(Fx, H * 0.62);
  // The hours line up from front to back, so the same time of day is the same place on every ridge.
  const hourOf = (x, z) => from + ((x * (NEAR / Math.max(z, NEAR)) ** 0.86 + HALF) / (2 * HALF)) * (to - from);

  const act = (d, h) => {
    while (h >= 24) { h -= 24; d--; }
    while (h < 0) { h += 24; d++; }
    if (d < 0) return 0.03;
    const day = (i) => days[Math.max(0, Math.min(i, days.length - 1))], v = h > 22.5 ? mix(day(d)(h), d > 0 ? day(d - 1)(0) : 0.03, smooth(22.5, 24, h)) : day(d)(h);
    return d === 0 ? mix(v, 0.03, smooth(now - 0.1, now + 1.1, h)) : v;
  };
  const written = (x, d) => (d > 0.55 ? 1 : 1 - smooth(now - 0.1, now + 1, hourOf(x, NEAR)) * (1 - smooth(0.15, 0.55, d)));
  const height = (x, z, oct) => {
    const warp = ground(x * 0.9 + 7, z * 0.9 + 53, 3) - 0.4, f = Math.max(0, (z - NEAR) / STEP + warp * 0.9 * smooth(NEAR, NEAR + 1, z)), d = Math.floor(f), t = f - d, hr = hourOf(x, z) + warp * 2.6 * smooth(NEAR, NEAR + 0.8, z);
    const e = mix(act(d, hr), act(d + 1, hr), t * t * (3 - 2 * t));
    const c = Math.cos(Math.PI * t), tall = 0.5 + 0.13 * f, w = written(x, f), front = smooth(NEAR - 0.8, NEAR, z);
    const g = ground(x * 1.25 + 31, z * 1.25 + 11, oct);
    return tall * (e * (0.55 + 0.45 * c * c) * 0.46 * front + g * mix(0.1, 0.34 + e * 1.05, w * mix(0.12, 1, front)));
  };

  // The sky
  const sx0 = sunX * W, sy0 = hy - H * 0.03;
  const horizonAt = (x) => { const g = Math.exp(-(((x - sx0) / (W * 0.3)) ** 2)); return [0, 1, 2].map((i) => mix(L.low[i], L.glow[i], g * 0.85)); };
  for (let x = 0; x < W; x++) {
    const low = horizonAt(x);
    for (let y = 0; y < H; y++) {
      const v = clamp(y / hy), i = (y * W + x) * 4, a = smooth(0, 0.62, v), b = smooth(0.5, 1, v);
      const r = Math.hypot((x - sx0) / H, (y - sy0) / H), halo = light === 'dawn' ? Math.exp(-r * 7) * 0.55 : 0;
      const n = (at(x * 7 + y, y * 13 + x) - 0.5) * 2.4;
      for (let c = 0; c < 3; c++) px[i + c] = mix(mix(mix(L.top[c], L.mid[c], a), low[c], b), [255, 238, 200][c], halo) + n;
      px[i + 3] = 255;
    }
  }
  if (L.stars) for (let s = 0; s < 420; s++) {
    const x = Math.floor(at(s, 1) * W), y = Math.floor(at(s, 2) ** 1.5 * hy), i = (y * W + x) * 4, m = at(s, 4) ** 3;
    for (let c = 0; c < 3; c++) px[i + c] = mix(px[i + c], 235, 0.2 + m * 0.75);
  }
  // The sun, half up behind the far ridges
  if (light === 'dawn') { const R = H * 0.028; for (let y = Math.max(0, sy0 - R - 2) | 0; y < sy0 + R + 2; y++) for (let x = Math.max(0, sx0 - R - 2) | 0; x < sx0 + R + 2; x++) { const a = clamp(R - Math.hypot(x - sx0, y - sy0) + 0.5), i = (y * W + x) * 4; px[i] = mix(px[i], 255, a); px[i + 1] = mix(px[i + 1], 244, a); px[i + 2] = mix(px[i + 2], 214, a); } }

  // The land
  const crest = new Float32Array(W).fill(H);
  let ls = [(sunX - 0.5) * 2.2, L.alt, 0.55]; const ln = Math.hypot(...ls); ls = ls.map((v) => v / ln);
  for (let x = 0; x < W; x++) {
    let floor = H, z = 0.5; const dir = (x + 0.5 - W / 2) / Fx, fogC = horizonAt(x); let lastY = H;
    while (z < FAR && floor > 0) {
      const wx = dir * z, h = height(wx, Math.max(z, NEAR - 0.6), 9), y = hy + ((CAM - h) / z) * Fy;
      if (z >= NEAR && z < NEAR + 0.004 + z * 0.0016) crest[x] = y;
      if (y < floor) {
        const e = 0.0016 * z, hx = height(wx + e, z, 9) - h, hz = height(wx, z + e, 9) - h;
        let nx = -hx / e, ny = 1, nz = -hz / e; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
        let lit = clamp(nx * ls[0] + ny * ls[1] + nz * ls[2]);
        if (lit > 0) { let sh = 1; const j = at(x, (y * 3) | 0) * 0.9; for (let k = 1; k <= 14; k++) { const q = k - j, s = 0.012 + 0.0075 * q * q, over = height(wx + ls[0] * s, z + ls[2] * s, 4) - (h + ls[1] * s + 0.012); if (over > 0) { sh = Math.min(sh, clamp(1 - over * 14)); if (sh === 0) break; } } lit *= sh; }
        const grit = ground(wx * 26, z * 26, 3), snow = smooth(0.5, 0.74, ny + (grit - 0.4) * 0.35);
        const rock = [0.25 + grit * 0.1, 0.28 + grit * 0.1, 0.32 + grit * 0.1], open = 0.62 + 0.38 * ny;
        const far = fogC.map((v, c) => mix(v, [148, 172, 194][c] * (L.stars ? 0.3 : 1), 0.42)), fog = 1 - Math.exp(-Math.max(0, z - 1.15) * 0.17) * (0.9 + 0.1 * clamp(h)), low = clamp(1 - h * 1.5) * smooth(1.8, 5, z) * 0.4, fg = clamp(fog + low);
        const out = [0, 1, 2].map((c) => { const base = mix(rock[c], [0.93, 0.955, 0.98][c], snow), v = base * (L.sky[c] * open * 1.12 + L.sun[c] * lit * 1.05); return mix(255 * (1 - Math.exp(-v * 1.5)) * 1.12, far[c], fg); });
        const y0 = Math.max(0, Math.ceil(y)), y1 = Math.min(H, Math.ceil(floor));
        for (let yy = y0; yy < y1; yy++) { const i = (yy * W + x) * 4; for (let c = 0; c < 3; c++) px[i + c] = out[c]; }
        floor = y;
      }
      z += 0.0011 * z + 0.0004;
    }
  }
  ctx.putImageData(img, 0, 0);
  const inv = 1 / scale;
  return { xOf: (hour) => ((hour - from) / (to - from)) * W * inv, yAt: (hour) => { const x = clamp(Math.round(((hour - from) / (to - from)) * W), 0, W - 1); return crest[x] * inv; } };
}

// A made-up fortnight, for the still only.
export function sampleDays() {
  const g = (h, c, w) => Math.exp(-(((h - c) / w) ** 2));
  return Array.from({ length: 14 }, (_, d) => { const r = (n) => at(d * 17 + n, 40); const a = 8 + r(1) * 1.4, b = 12 + r(2) * 2.4, c = 17 + r(3) * 2.5, e = 20.5 + r(4) * 1.5; return (h) => clamp(0.05 + g(h, a, 1.3) * (0.35 + r(5) * 0.4) + g(h, b, 1.7) * (0.3 + r(6) * 0.5) + g(h, c, 1.4) * (0.4 + r(7) * 0.6) + g(h, e, 1.2) * r(8) * 0.45); });
}

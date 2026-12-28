// The light at the window on Today, by the hour. Pure numbers for the painting (scene.ts).

export type RGB = [number, number, number];
export interface Light {
  uSun: RGB; // where the sun is
  uSunC: RGB; // its light
  uSkyA: RGB; // the light of the sky
  uRoom: RGB; // the light in the room
  uSkyT: RGB; // the top of the sky
  uSkyL: RGB; // the foot of the sky
}

// Hour, the sun's side, its height, sunlight, sky light, room light, top of the sky, foot of the sky.
type Row = readonly [number, number, number, RGB, RGB, RGB, RGB, RGB];
const HOURS: readonly Row[] = [
  [0, -0.3, 0.5, [0, 0, 0], [0.05, 0.08, 0.15], [0.045, 0.055, 0.085], [16, 26, 52], [44, 66, 104]],
  [5.2, -0.9, 0.2, [0, 0, 0], [0.1, 0.13, 0.22], [0.07, 0.08, 0.12], [28, 44, 82], [66, 76, 112]],
  [5.99, -0.95, 0.2, [0, 0, 0], [0.13, 0.16, 0.25], [0.08, 0.09, 0.13], [30, 48, 88], [70, 80, 116]],
  [6, -0.95, 0.26, [1.6, 0.8, 0.42], [0.32, 0.34, 0.46], [0.16, 0.17, 0.24], [172, 190, 216], [250, 206, 184]],
  [6.8, -0.95, 0.3, [2.2, 1.25, 0.66], [0.36, 0.4, 0.52], [0.17, 0.19, 0.26], [160, 194, 216], [250, 210, 176]],
  [9.5, -0.85, 0.6, [3.1, 2.35, 1.3], [0.56, 0.7, 0.86], [0.25, 0.27, 0.35], [128, 188, 214], [232, 236, 218]],
  [13, 0.55, 0.95, [3.0, 2.45, 1.55], [0.62, 0.74, 0.9], [0.28, 0.3, 0.37], [122, 186, 216], [226, 236, 226]],
  [16.5, 0.9, 0.52, [3.1, 2.05, 1.05], [0.52, 0.62, 0.74], [0.26, 0.25, 0.32], [146, 192, 208], [250, 230, 186]],
  [18.8, 0.95, 0.28, [2.6, 1.15, 0.5], [0.36, 0.34, 0.46], [0.2, 0.17, 0.23], [184, 182, 212], [252, 190, 144]],
  [19.69, 0.95, 0.2, [1.7, 0.62, 0.3], [0.32, 0.29, 0.42], [0.18, 0.155, 0.22], [180, 176, 210], [248, 194, 168]],
  [19.7, 0.9, 0.2, [0, 0, 0], [0.12, 0.14, 0.25], [0.075, 0.08, 0.12], [30, 46, 88], [68, 74, 110]],
  [21.5, 0.3, 0.5, [0, 0, 0], [0.055, 0.09, 0.17], [0.05, 0.06, 0.09], [16, 28, 56], [50, 76, 114]],
  [24, -0.3, 0.5, [0, 0, 0], [0.05, 0.08, 0.15], [0.045, 0.055, 0.085], [16, 26, 52], [44, 66, 104]],
];

// Dark outside the window: pale words over it, the moon, the lamp.
export const isNight = (hour: number): boolean => hour < 6 || hour >= 19.7;
export const lampOn = (hour: number): boolean => hour > 19 || hour < 6.3;

export function lightAt(hour: number): Light {
  const h = Math.max(0, Math.min(24, hour));
  let i = 0;
  while (i < HOURS.length - 2 && HOURS[i + 1][0] <= h) i++;
  const a = HOURS[i], b = HOURS[i + 1], k = (h - a[0]) / (b[0] - a[0]);
  const mix = (x: number, y: number) => x + (y - x) * k;
  const three = (j: 3 | 4 | 5 | 6 | 7): RGB => [mix(a[j][0], b[j][0]), mix(a[j][1], b[j][1]), mix(a[j][2], b[j][2])];
  const sun: RGB = [mix(a[1], b[1]), mix(a[2], b[2]), -0.34], l = Math.hypot(...sun);
  const part = (c: RGB): RGB => [c[0] / 255, c[1] / 255, c[2] / 255];
  return { uSun: [sun[0] / l, sun[1] / l, sun[2] / l], uSunC: three(3), uSkyA: three(4), uRoom: three(5), uSkyT: part(three(6)), uSkyL: part(three(7)) };
}

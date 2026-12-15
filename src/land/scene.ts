// The land, live: the grid of heights from terrain.ts drawn by the graphics chip (WebGL 2), so the
// light, the weather and the view can move. The same colours as the still picture in draw.ts,
// which stands in where this can't run. No library, nothing from the network.

import { CAM, HALF, LIGHTS, NEAR, STEP, type Light, type LightName } from './draw';
import { FAN, farOf, ridge, U0, U1, Z0, type Terrain } from './terrain';

export interface View {
  day: number; // how many days back the eye stands, in between too
  rise: number; // 0: all snow, 1: every ridge up
  x: number; // a small step aside, with the pointer
  y: number;
  push: number; // and forward, with the page
  light: Lit;
  horizon: number;
  time: number; // seconds, for the drifting snow
  snow: number; // 0 to 1
}

const COMMON = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D land; uniform vec4 eye; uniform vec3 size; uniform float days, far, rise, horizon, time, snow, dayAt;
uniform vec3 top, mid, low, glow, sun, sky, fog; uniform vec4 lamp; uniform vec2 disc;
const float NEAR = ${NEAR.toFixed(3)}, STEP = ${STEP.toFixed(3)}, HALF = ${HALF.toFixed(3)}, CAM = ${CAM.toFixed(3)}, FAN = ${FAN.toFixed(3)};
float wide(float z) { return HALF * pow(max(z, NEAR) / NEAR, FAN); }
vec2 uvOf(float u, float z) { return vec2((u - (${U0.toFixed(3)})) / ${(U1 - U0).toFixed(3)}, (z - ${Z0.toFixed(3)}) / (far - ${Z0.toFixed(3)})); }
// Farther ridges stand taller, counted from where the eye is; each comes up in its turn, the oldest first.
float tall(float z) { return 0.5 + 0.13 * max(0.0, (z - NEAR) / STEP - dayAt); }
float up(float z) { float d = clamp((z - NEAR) / STEP, 0.0, days), t = clamp((rise * (1.0 + 0.045 * days) - 0.045 * (days - d)) , 0.0, 1.0); return 0.1 + 0.9 * (1.0 - pow(1.0 - t, 3.0)); }
vec3 air(vec2 p) { // p: across and down, 0 to 1
  float sx = (p.x - lamp.x) / 0.3, v = clamp(p.y / horizon, 0.0, 1.0); vec3 lo = mix(low, glow, exp(-sx * sx) * 0.85);
  vec3 c = mix(mix(top, mid, smoothstep(0.0, 0.62, v)), lo, smoothstep(0.5, 1.0, v));
  vec2 q = vec2((p.x - lamp.x) * size.x / size.y, p.y - horizon + 0.03); return mix(c, vec3(1.0, 0.933, 0.784), exp(-length(q) * 7.0) * disc.x);
}`;
const VERT = `${COMMON}
in vec2 at; out vec3 spot; out vec2 hour;
void main() {
  float zr = 0.42 + (far - eye.z - 0.42) * pow(at.y, 1.9), z = min(eye.z + zr, far), w = wide(z - dayAt * STEP);
  // Only what the eye can see is drawn: as wide as the view at that distance, and a little more.
  float reach = (zr * HALF / NEAR) * 1.12 + 0.12, x = eye.x + (at.x * 2.0 - 1.0) * reach, u = 0.5 + x / (2.0 * w);
  float h = textureLod(land, uvOf(u, z), 0.0).r * tall(z) * up(z);
  spot = vec3(x, h, z); hour = vec2(u, zr);
  float fy = max(size.x * 0.5 * NEAR / HALF, size.y * 0.62), px = (x - eye.x) / zr * (size.x * 0.5 * NEAR / HALF), py = (eye.y - h) / zr * fy;
  vec2 p = vec2(0.5 + px / size.x, horizon + py / size.y);
  gl_Position = vec4((p.x * 2.0 - 1.0), (1.0 - p.y * 2.0), zr / (far + 1.0) * 2.0 - 1.0, 1.0);
}`;
const FRAG = `${COMMON}
in vec3 spot; in vec2 hour; out vec4 colour;
uint mixed(uvec2 q) { q = q * uvec2(1597334673u, 3812015801u); uint n = (q.x ^ q.y) * 1597334673u; return n ^ (n >> 15); }
float dot1(vec2 p) { return float(mixed(uvec2(ivec2(p) + 4096)) & 0xffffu) / 65535.0; }
vec3 grain(vec2 p) { vec2 i = floor(p), f = p - i, s = f * f * (3.0 - 2.0 * f), ds = 6.0 * f * (1.0 - f);
  float a = dot1(i), b = dot1(i + vec2(1, 0)), c = dot1(i + vec2(0, 1)), d = dot1(i + vec2(1, 1)), k = a - b - c + d;
  return vec3(a + (b - a) * s.x + (c - a) * s.y + k * s.x * s.y, ds * vec2(b - a + k * s.y, c - a + k * s.x)); }
float heightAt(vec3 p) { float w = wide(p.z - dayAt * STEP); return textureLod(land, uvOf(0.5 + p.x / (2.0 * w), p.z), 0.0).r * tall(p.z) * up(p.z); }
void main() {
  float z = spot.z, zr = hour.y, grow = tall(z) * up(z), shrink = wide(z) / wide(z - dayAt * STEP);
  vec3 t = texture(land, uvOf(hour.x, z)).rgb; vec2 slope = t.yz * grow * vec2(shrink, 1.0);
  // The small stones and drifts, finer the closer the eye is.
  vec2 g = vec2((hour.x * 2.0 - 1.0) * wide(z), z); float bump = 0.0, amp = 0.5, fr = 46.0, near = 1.0 / max(zr, 0.6); vec2 dd = vec2(0); mat2 turn = mat2(0.8, 0.6, -0.6, 0.8), back = mat2(1.0);
  for (int i = 0; i < 5; i++) { vec3 n = grain(turn * g * fr + float(i) * 19.0); float keep = amp / (1.0 + 0.5 * dot(dd, dd)) * smoothstep(0.9, 0.25, fr * zr * 1.1 / size.y); bump += n.x * amp; dd += keep * (n.yz * turn); amp *= 0.5; fr *= 2.07; turn = turn * mat2(0.8, 0.6, -0.6, 0.8); }
  float steep = length(slope); slope += dd * (0.05 + 0.42 * smoothstep(0.25, 1.1, steep)) * up(z);
  vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y)), l = normalize(vec3((lamp.x - 0.5) * 2.2, lamp.y, 0.55));
  float lit = clamp(dot(n, l), 0.0, 1.0);
  if (lit > 0.0) { float open = 1.0, j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 0.9; vec3 p = vec3(spot.x, heightAt(spot), z);
    for (int k = 1; k <= 9; k++) { float q = float(k) - j, s = 0.014 + 0.0205 * q * q, over = heightAt(p + l * s * vec3(1, 0, 1)) - (p.y + l.y * s + 0.012); open = min(open, clamp(1.0 - over * 14.0, 0.0, 1.0)); }
    lit *= open; }
  float grit = bump, white = smoothstep(0.5, 0.74, n.y + (grit - 0.46) * 0.35); vec3 rock = vec3(0.25, 0.285, 0.32) + grit * 0.1;
  vec3 v = mix(rock, vec3(0.93, 0.955, 0.98), white) * (sky * (0.62 + 0.38 * n.y) * 1.12 + sun * lit * 1.05);
  vec2 at = vec2(gl_FragCoord.x / size.x / size.z, 1.0 - gl_FragCoord.y / size.y / size.z); float sx = (at.x - lamp.x) / 0.3;
  float mist = clamp(1.0 - exp(-max(0.0, zr - 1.15) * 0.17) * (0.9 + 0.1 * clamp(spot.y, 0.0, 1.0)) + clamp(1.0 - spot.y * 1.5, 0.0, 1.0) * smoothstep(1.8, 5.0, zr) * 0.4, 0.0, 1.0);
  mist = max(mist, smoothstep(far - 1.2, far - 0.1, z)); mist += (1.0 - up(z)) * 0.4 * smoothstep(1.6, 3.0, zr);
  // Low cloud, drifting slowly between the ridges.
  float drift = grain(vec2(hour.x * 5.0 - time * 0.035, z * 1.3 + time * 0.012)).x * grain(vec2(hour.x * 13.0 - time * 0.06, z * 3.1)).x;
  mist = clamp(mist + drift * 0.5 * smoothstep(0.42, 0.05, spot.y / grow) * smoothstep(1.7, 3.2, zr), 0.0, 1.0);
  colour = vec4(mix(1.12 * (1.0 - exp(-v * 1.5)), mix(mix(low, glow, exp(-sx * sx) * 0.85), fog, 0.42), mist), 1.0);
  // The last of the land goes into the sky, wherever the eye stands.
  colour.rgb = mix(colour.rgb, air(at), smoothstep(far - 1.7, far - 0.25, z));
}`;
const SKY_V = `${COMMON}
in vec2 at; out vec2 p; void main() { p = vec2(at.x, 1.0 - at.y); gl_Position = vec4(at * 2.0 - 1.0, 0.999, 1.0); }`;
const SKY_F = `${COMMON}
in vec2 p; out vec4 colour;
float dot1(vec2 q) { return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
void main() { vec3 c = air(p); vec2 q = vec2((p.x - lamp.x) * size.x, (p.y - horizon + 0.03) * size.y); c = mix(c, vec3(1.0, 0.957, 0.84), disc.x > 0.0 ? clamp(size.y * 0.028 - length(q) + 0.5, 0.0, 1.0) : 0.0);
  if (disc.y > 0.0) { vec2 s = p * size.xy / 19.0, i = floor(s), o = vec2(dot1(i), dot1(i + 7.0)); float big = dot1(i + 3.0); float on = step(0.78 + 0.2 * p.y / horizon, dot1(i + 11.0)), tw = 0.75 + 0.25 * sin(time * (0.6 + big * 1.8) + big * 40.0);
    c += on * tw * (0.25 + 0.75 * big * big) * smoothstep(1.15, 0.2, length((s - i - 0.2 - o * 0.6) * 19.0)) * disc.y * smoothstep(horizon, horizon * 0.6, p.y); }
  colour = vec4(c + (dot1(gl_FragCoord.xy) - 0.5) * 0.01, 1.0); }`;
const SNOW_V = `${COMMON}
in vec3 at; out float a; void main() { float d = 0.35 + at.z * 1.9, fall = 0.018 / d; vec2 p = fract(vec2(at.x + time * (0.012 + 0.01 * at.z) / d + 0.012 * sin(time * 0.5 + at.z * 30.0) - eye.x * 0.12 / d, at.y + time * fall + (eye.z - eye.y * 0.2) * 0.35 / d));
  gl_Position = vec4(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0, -0.99, 1.0); gl_PointSize = size.z * (1.1 + 2.1 / d); a = snow * (0.28 + 0.4 / d) * smoothstep(0.0, 0.1, p.y) * smoothstep(1.0, 0.8, p.y); }`;
const SNOW_F = `${COMMON}
in float a; out vec4 colour; void main() { float r = length(gl_PointCoord - 0.5); colour = vec4(vec3(1.0), a * smoothstep(0.5, 0.1, r)); }`;

// The light as plain numbers, so it can move from one hour's to another's.
export interface Lit {
  [part: string]: number[];
}
export const litOf = (n: LightName): Lit => {
  const l: Light = LIGHTS[n];
  const part = (c: readonly number[]) => [...c];
  return { top: part(l.top), mid: part(l.mid), low: part(l.low), glow: part(l.glow), fog: part(l.fog), sun: part(l.sun), sky: part(l.sky), lamp: [l.x, l.alt], disc: [l.halo, l.stars ? 1 : 0] };
};
const COLOURS = ['top', 'mid', 'low', 'glow', 'fog'] as const;

export class LandScene {
  private gl: WebGL2RenderingContext;
  private programs: Record<'land' | 'sky' | 'snow', { p: WebGLProgram; u: Map<string, WebGLUniformLocation | null> }>;
  private buffers: { grid: WebGLBuffer; index: WebGLBuffer; quad: WebGLBuffer; flakes: WebGLBuffer };
  private count = 0;
  private texture: WebGLTexture | null = null;
  terrain: Terrain | null = null;
  width = 0;
  height = 0;
  scale = 1;

  // Throws where the graphics chip can't do it; the still picture takes over.
  constructor(
    readonly canvas: HTMLCanvasElement,
    small: boolean,
  ) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power' });
    if (!gl || !gl.getExtension('OES_texture_float_linear')) throw new Error('no live land here');
    this.gl = gl;
    const make = (v: string, f: string) => {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const) {
        const s = gl.createShader(type);
        if (!s) throw new Error('no shader');
        gl.shaderSource(s, src);
        gl.compileShader(s);
        gl.attachShader(p, s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) || 'shader');
      }
      gl.bindAttribLocation(p, 0, 'at');
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'program');
      return { p, u: new Map() };
    };
    this.programs = { land: make(VERT, FRAG), sky: make(SKY_V, SKY_F), snow: make(SNOW_V, SNOW_F) };
    const cols = small ? 300 : 640, rows = small ? 420 : 560, grid = new Float32Array(cols * rows * 2), index = new Uint32Array((cols - 1) * (rows - 1) * 6);
    for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < cols; i++) (grid[k++] = i / (cols - 1)), (grid[k++] = j / (rows - 1));
    for (let j = 0, k = 0; j < rows - 1; j++)
      for (let i = 0; i < cols - 1; i++) {
        const a = j * cols + i;
        index.set([a, a + 1, a + cols, a + 1, a + cols + 1, a + cols], k);
        k += 6;
      }
    this.count = index.length;
    const flakes = new Float32Array(130 * 3).map(() => Math.random());
    const buffer = (target: number, data: BufferSource) => {
      const b = gl.createBuffer();
      gl.bindBuffer(target, b);
      gl.bufferData(target, data, gl.STATIC_DRAW);
      return b;
    };
    this.buffers = { grid: buffer(gl.ARRAY_BUFFER, grid), index: buffer(gl.ELEMENT_ARRAY_BUFFER, index), quad: buffer(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1])), flakes: buffer(gl.ARRAY_BUFFER, flakes) };
    gl.enableVertexAttribArray(0);
  }

  setTerrain(t: Terrain) {
    const gl = this.gl;
    this.terrain = t;
    this.texture ||= gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB32F, t.cols, t.rows, 0, gl.RGB, gl.FLOAT, t.data);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }

  resize(width: number, height: number, scale: number) {
    if (width === this.width && height === this.height && scale === this.scale) return;
    [this.width, this.height, this.scale] = [width, height, scale];
    this.canvas.width = Math.round(width * scale);
    this.canvas.height = Math.round(height * scale);
  }

  private use(name: 'land' | 'sky' | 'snow', v: View) {
    const { gl } = this, prog = this.programs[name], l = v.light, t = this.terrain!;
    gl.useProgram(prog.p);
    const at = (n: string) => {
      if (!prog.u.has(n)) prog.u.set(n, gl.getUniformLocation(prog.p, n));
      return prog.u.get(n) ?? null;
    };
    gl.uniform1i(at('land'), 0);
    gl.uniform4f(at('eye'), v.x, CAM + v.y, v.day * STEP + v.push, 0);
    gl.uniform3f(at('size'), this.width, this.height, this.scale);
    for (const [n, x] of [['days', t.days], ['far', farOf(t.days)], ['rise', v.rise], ['horizon', v.horizon], ['time', v.time], ['snow', v.snow], ['dayAt', v.day]] as const) gl.uniform1f(at(n), x);
    for (const n of COLOURS) gl.uniform3f(at(n), l[n][0] / 255, l[n][1] / 255, l[n][2] / 255);
    gl.uniform3f(at('sun'), l.sun[0], l.sun[1], l.sun[2]);
    gl.uniform3f(at('sky'), l.sky[0], l.sky[1], l.sky[2]);
    gl.uniform4f(at('lamp'), l.lamp[0], l.lamp[1], 0, 0);
    gl.uniform2f(at('disc'), l.disc[0], l.disc[1]);
  }

  draw(v: View) {
    const { gl, buffers } = this;
    if (!this.terrain || !this.width || gl.isContextLost()) return;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    this.use('land', v);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.grid);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers.index);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0);
    this.use('sky', v);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.quad);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (v.snow > 0.01) {
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      this.use('snow', v);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers.flakes);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.POINTS, 0, 130);
    }
  }

  // The nearest ridge that covers a point of the page, as days back.
  dayAt(x: number, y: number, v: View): number | null {
    const t = this.terrain;
    if (!t || !this.width) return null;
    const fx = (this.width * 0.5 * NEAR) / HALF, fy = Math.max(fx, this.height * 0.62);
    for (let d = Math.ceil(v.day - 0.3); d < t.days; d++) {
      const zr = NEAR + (d - v.day) * STEP - v.push;
      const across = v.x + ((x - this.width / 2) / fx) * zr, u = 0.5 + across / (2 * HALF * (Math.max(zr, NEAR) / NEAR) ** FAN);
      const tall = 0.5 + 0.13 * Math.max(0, d - v.day);
      if (y >= this.height * v.horizon + ((CAM + v.y - ridge(t, d, u) * tall) / zr) * fy - 4) return d;
    }
    return null;
  }

  // Where the ridge of `day` is on the page at `u` across, in page pixels from the top.
  crest(day: number, u: number, horizon: number): number {
    if (!this.terrain) return this.height * 0.8;
    const fy = Math.max((this.width * 0.5 * NEAR) / HALF, this.height * 0.62);
    return Math.min(this.height, this.height * horizon + ((CAM - ridge(this.terrain, day, u) * 0.5) / NEAR) * fy);
  }
}

// The painter behind Today's table and the other pages' scenes: paints one layer at a time into its
// own pictures, then puts the finished layers on the page at their real distance. Painting is cut
// into short steps (a generator), so the page never waits for a whole layer. No library; WebGL 2.

import { BRUSH_F, BRUSH_V, PENCIL, QUAD, SHOW_F, SHOW_V } from './shaders';

type Uniform = number | readonly number[] | { int: number } | { arr: Float32Array };
export type Uniforms = Record<string, Uniform>;
export type Rect = readonly [number, number, number, number]; // left, bottom, right, top, in half-heights of the screen
export type Brush = readonly number[]; // size, length, how many, only where there is something to say, how much its direction varies

// What a layer is, before it's painted.
export interface LayerSpec {
  name: string;
  kind: number; // 0 sky, 1 far hills, 2 near hill, 3 wall and window, 4 table, 5 a thing, 6 and up a scene's own
  rect: Rect;
  z: number; // where it stands
  brush: readonly Brush[];
  o?: number; // which thing (objects.ts)
  put?: readonly number[]; // where it stands on the table, and its turn
  hue?: number;
  note?: () => WebGLTexture; // the words on a card
  faint?: number; // how dark they are in the still life, 1 as ink
  solo?: boolean; // on its own, for the list
  res?: number;
  hatch?: number;
  rel?: number;
  cal?: number;
  over?: number;
  under?: boolean;
  hold?: boolean;
  edge?: readonly number[] | null;
  own?: Uniforms; // more about it for the still life
}
// And once it is.
export interface Painted {
  c: WebGLTexture;
  d: WebGLTexture;
  w: number;
  h: number;
}
export type Layer = LayerSpec & Painted;
// How it's shown in one picture.
export interface Shown extends LayerSpec, Painted {
  paint: number;
  line: number;
  ink: readonly number[];
  body?: number;
  tile?: readonly number[];
  mist?: number; // how much of the air (uHaze) is in front of it, 0 to 1
}

type Name = 'look' | 'brush' | 'pencil' | 'show';
const STRIP = 380_000; // dots of the still life worked out in one step

export class Painter {
  private cur!: WebGLProgram;
  private readonly at = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
  private readonly quad: WebGLVertexArrayObject;
  private readonly none: WebGLVertexArrayObject;
  private readonly blank: WebGLTexture;
  private readonly looks = new Map<string, WebGLProgram>();
  private readonly able = new Set<string>(); // the ones that are ready

  private constructor(
    readonly gl: WebGL2RenderingContext,
    private readonly p: Record<Name, WebGLProgram>,
    private readonly make: (vs: string, fs: string) => WebGLProgram,
    private readonly made: (all: WebGLProgram[]) => Promise<boolean>,
  ) {
    const buf = gl.createBuffer();
    this.quad = gl.createVertexArray()!;
    gl.bindVertexArray(this.quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.none = gl.createVertexArray()!;
    this.blank = this.tex(1, 1);
  }

  // `look`: the still life of the page that's first (shaders.ts). Null where the device can't (then
  // the page shows a flat picture instead).
  static async on(canvas: HTMLCanvasElement, look: string): Promise<Painter | null> {
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'default', preserveDrawingBuffer: false });
    if (!gl) return null;
    const later = gl.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null;
    const make = (vs: string, fs: string) => {
      const p = gl.createProgram()!;
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        gl.attachShader(p, s);
        gl.deleteShader(s); // goes with the program
      }
      gl.bindAttribLocation(p, 0, 'a');
      gl.linkProgram(p);
      return p;
    };
    const made = async (all: WebGLProgram[]) => {
      if (later) while (!gl.isContextLost() && all.some((x) => !gl.getProgramParameter(x, later.COMPLETION_STATUS_KHR))) await new Promise((r) => setTimeout(r, 12));
      return !gl.isContextLost() && all.every((x) => gl.getProgramParameter(x, gl.LINK_STATUS));
    };
    const p = { look: make(QUAD, look), brush: make(BRUSH_V, BRUSH_F), pencil: make(QUAD, PENCIL), show: make(SHOW_V, SHOW_F) };
    if (!(await made(Object.values(p)))) return null;
    const painter = new Painter(gl, p, make, made);
    painter.looks.set(look, p.look);
    painter.able.add(look);
    return painter;
  }
  // Gets a page's still life ready. False when it can't. It isn't used yet: by the time it's ready
  // another page may be open.
  async look(src: string): Promise<boolean> {
    const p = this.looks.get(src) ?? this.make(QUAD, src);
    this.looks.set(src, p);
    if (!(await this.made([p]))) return false;
    this.able.add(src);
    return true;
  }
  // The layers painted from now on are of this one. Said by each page as it begins to paint. False
  // while it isn't ready.
  wear(src: string): boolean {
    if (this.able.has(src)) this.p.look = this.looks.get(src)!;
    return this.able.has(src);
  }

  private use(name: Name) {
    this.gl.useProgram((this.cur = this.p[name]));
  }
  private loc(n: string) {
    let all = this.at.get(this.cur);
    if (!all) this.at.set(this.cur, (all = new Map()));
    let l = all.get(n);
    if (l === undefined) all.set(n, (l = this.gl.getUniformLocation(this.cur, n)));
    return l;
  }
  private set(o: Uniforms) {
    const { gl } = this;
    for (const k in o) {
      const v = o[k], l = this.loc(k);
      if (!l) continue;
      if (typeof v === 'number') gl.uniform1f(l, v);
      else if ('int' in v) gl.uniform1i(l, v.int);
      else if ('arr' in v) gl.uniform4fv(l, v.arr);
      else if (v.length === 2) gl.uniform2f(l, v[0], v[1]);
      else if (v.length === 3) gl.uniform3f(l, v[0], v[1], v[2]);
      else gl.uniform4f(l, v[0], v[1], v[2], v[3]);
    }
  }
  private bind(unit: number, t: WebGLTexture, n: string) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.uniform1i(this.loc(n), unit);
  }
  private clamp() {
    const { gl } = this;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  private tex(w: number, h: number, mip = false) {
    const { gl } = this, t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, mip ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, gl.RGBA8, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    this.clamp();
    return t;
  }
  private frame(a: WebGLTexture, b: WebGLTexture) {
    const { gl } = this, f = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, a, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, b, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    return f;
  }

  // Words drawn on a small canvas, for a card.
  words(c: HTMLCanvasElement): WebGLTexture {
    const { gl } = this, t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    this.clamp();
    return t;
  }

  // Paints one layer. `unit`: page pixels in one half-height; `px`: dots in a page pixel. Pictures
  // may be shown between two steps, so each step says everything it needs again. Stopped half way
  // (`return()`), it leaves nothing behind.
  *layer<T extends LayerSpec>(env: Uniforms, L: T, unit: number, px: number): Generator<void, T & Painted, void> {
    const { gl } = this;
    const rw = L.rect[2] - L.rect[0], rh = L.rect[3] - L.rect[1], q = px * (L.res || 1);
    const w = Math.max(1, Math.min(4096, Math.ceil(rw * unit * q))), h = Math.max(1, Math.min(4096, Math.ceil(rh * unit * q)));
    const gC = this.tex(w, h, true);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    const gG = this.tex(w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    const gf = this.frame(gC, gG), c = this.tex(w, h), d = this.tex(w, h), f = this.frame(c, d);
    const note = L.note?.();
    let made = false;
    try {
      // 1. The still life: colour, direction and edges.
      const strip = Math.max(8, Math.ceil(STRIP / w));
      for (let y = 0; y < h; y += strip) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, gf);
        gl.viewport(0, 0, w, h);
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(0, y, w, Math.min(strip, h - y));
        gl.disable(gl.BLEND);
        gl.bindVertexArray(this.quad);
        this.use('look');
        this.set(env);
        this.set({ uRect: L.rect, uKind: { int: L.kind }, uSolo: { int: L.solo ? 1 : 0 }, uObj: { int: L.o || 0 }, uPut: L.put || [0, 0, 0, 0], uHue: L.hue || 0, ...L.own });
        this.bind(2, note || this.blank, 'tNote');
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.disable(gl.SCISSOR_TEST);
        yield;
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, gC);
      gl.generateMipmap(gl.TEXTURE_2D);
      // 2. The brushes, big ones first.
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      for (const [i, [size, long, dense, need, jit]] of L.brush.entries()) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.viewport(0, 0, w, h);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.bindVertexArray(this.none);
        this.use('brush');
        this.set(env);
        this.bind(0, gC, 'tC');
        this.bind(1, gG, 'tG');
        const cell = size / Math.sqrt(dense), gx = Math.max(2, Math.ceil((rw * unit) / cell)), gy = Math.max(2, Math.ceil((rh * unit) / cell));
        this.set({ uRect: L.rect, uGrid: [gx, gy], uSize: size / unit, uLong: long, uPass: i, uNeed: need, uSeed: 3 + i * 11 + L.kind, uPx: unit * q, uKind: { int: L.kind }, uJit: jit ?? 0.5, uCal: L.cal ?? 0.7, uHold: L.hold && !(L.under && !i) ? 1 : 0, uWob: [w / q, h / q], uEdge: L.edge || [-9, 9] });
        const n = gx * gy;
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n % 7919 ? n : n - 1);
        yield;
      }
      // 3. The pencil drawing, in a channel of its own (nothing of the paint changes).
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.viewport(0, 0, w, h);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(this.quad);
      this.use('pencil');
      this.set(env);
      this.bind(0, gC, 'tC');
      this.bind(1, gG, 'tG');
      this.set({ uRect: L.rect, uRes: [w, h], uPx: q, uHatch: L.hatch ?? 0.8, uWords: note ? (L.faint ?? 1) : 0 });
      gl.drawBuffers([gl.NONE, gl.COLOR_ATTACHMENT1]);
      for (const blue of [true, false]) {
        gl.colorMask(false, false, blue, !blue);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      gl.colorMask(true, true, true, true);
      yield;
      made = true;
      return { ...L, c, d, w, h };
    } finally {
      gl.colorMask(true, true, true, true);
      gl.disable(gl.SCISSOR_TEST);
      gl.deleteFramebuffer(gf);
      gl.deleteFramebuffer(f);
      gl.deleteTexture(gC);
      gl.deleteTexture(gG);
      if (note) gl.deleteTexture(note);
      if (!made) {
        gl.deleteTexture(c);
        gl.deleteTexture(d);
      }
    }
  }

  drop(L: Painted) {
    this.gl.deleteTexture(L.c);
    this.gl.deleteTexture(L.d);
  }

  // One picture of the finished layers, back to front. `foot`: how tall its ragged foot is, in page
  // pixels, and the dots in one of them.
  show(env: Uniforms, layers: readonly Shown[], view: { cam: readonly number[]; x: number; edge?: readonly number[]; foot?: readonly number[] }, W: number, H: number, paper: readonly number[]) {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.quad);
    this.use('show');
    this.set(env);
    this.set({ uNow: view.cam, uX: view.x, uPaper: paper, uEdge: view.edge ?? [-9, 9], uFoot: view.foot ?? [0, 0] });
    for (const L of layers) {
      this.bind(0, L.c, 'tC');
      this.bind(1, L.d, 'tD');
      this.set({ uRect: L.rect, uZ: L.z, uPaint: L.paint, uLine: L.line, uInk: L.ink, uBody: L.body ?? 1, uRel: L.rel ?? 0.2, uOver: L.over ?? 0, uRes: [L.w, L.h], uTile: L.tile || [0, 0, 0, 0], uMist: L.mist || 0 });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }

  // Gives every picture and program back to the device.
  free() {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

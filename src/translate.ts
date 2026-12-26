/**
 * The photo in the bubble: the translation stands right on the picture, in the paint of the sign.
 * A glass grows from under the finger, and everything in it is already translated. When the finger is gone, the glass grows over the whole photo.
 */
import { clamp, Spring } from './motion';
import { repaint, type Paint } from './paint';
import type { Box, Line } from './text';

/** glass - a lens under the finger. focus - the letters blur into the new ones: for people who asked the system for less motion. */
export type Look = 'glass' | 'focus';
const CELL = 3;                                    // pt: the change is kept on a grid of such cells and is smooth between them
const TOUCH = 10, SPREAD = 230, REACH = 66;        // pt: the changed circle under the finger - at the touch, growth per second, limit
const WAVE = 420;                                  // pt per second: after the release the change runs over the rest
const LONG = 0.46;                                 // seconds for one point to change
const LENS = { w: 226, h: 82, up: 30 };            // pt: the glass and how high it stands above the finger

const VERT = `#version 300 es
in vec2 p; out vec2 uv; void main() { uv = vec2(p.x, 1. - p.y); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D photo, clean, old, fresh, grid;
uniform vec2 size, cells;          // photo in pixels, grid in cells
uniform vec4 area;                 // where the text layers are, 0..1 of the photo
uniform float k;                   // photo pixels in one point
uniform int look;
uniform vec4 lens; uniform vec3 drop;       // lens: centre and half size in pt; drop: corner, strength of the glass, side inside

float ease(float t) { t = clamp(t, 0., 1.); return t * t * t * (t * (6. * t - 15.) + 10.); }
vec2 inArea(vec2 q) { return (q - area.xy) / area.zw; }
/** Smooth sample of the grid. */
float wave(vec2 q) {
  vec2 s = q * cells - .5, f = fract(s), i = s - f, f2 = f * f, f3 = f2 * f;
  vec2 w0 = (1. - f) * (1. - f) * (1. - f) / 6., w1 = (4. - 6. * f2 + 3. * f3) / 6., w2 = (1. + 3. * f + 3. * f2 - 3. * f3) / 6., w3 = f3 / 6.;
  vec2 a = w0 + w1, b = w2 + w3, u = (i - .5 + w1 / a) / cells, v = (i + 1.5 + w3 / b) / cells;
  return a.y * (a.x * texture(grid, vec2(u.x, u.y)).r + b.x * texture(grid, vec2(v.x, u.y)).r) + b.y * (a.x * texture(grid, vec2(u.x, v.y)).r + b.x * texture(grid, vec2(v.x, v.y)).r);
}
/** Round blur, r is in photo pixels. */
vec4 soft(sampler2D t, vec2 q, float r) {
  if (r < .4) return texture(t, q, -.4);
  vec2 one = r / (area.zw * size); float lod = max(0., log2(r * .55)); vec4 c = textureLod(t, q, lod); float n = 1.;
  for (int i = 1; i < 22; i++) { float a = float(i) * 2.39996, d = sqrt(float(i) / 21.), g = exp(-2. * d * d); c += textureLod(t, q + vec2(cos(a), sin(a)) * d * one, lod) * g; n += g; }
  return c / n;
}
vec3 over(vec3 board, vec4 ink) { return board * (1. - ink.a) + ink.rgb; }
vec3 side(vec2 q, float to) { return to < .5 ? texture(photo, q, -.4).rgb : over(texture(clean, q, -.4).rgb, texture(fresh, inArea(q), -.4)); }

vec3 focus(vec2 q, float t) {
  float a = ease(t / .56), b = ease((t - .36) / .64);
  vec4 was = soft(old, inArea(q), a * 26.) * (1. - a), now = soft(fresh, inArea(q), (1. - b) * 26.) * b;
  return over(over(texture(clean, q, -.4).rgb, was), now);
}
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }

void main() {
  vec3 c;
  if (look == 0) {
    vec2 pt = uv * size / k, m = pt - lens.xy; float base = wave(uv) > .5 ? 1. : 0.;
    c = side(uv, base);
    if (lens.z > .5) {
      float r = min(drop.x, min(lens.z, lens.w)), d = box(m, lens.zw, r), g = drop.y, near = clamp((g - .45) / .55, 0., 1.);        // near: 1 - a lens, 0 - it has become the photo
      vec2 e = vec2(.5, 0.), n = normalize(vec2(box(m + e.xy, lens.zw, r) - box(m - e.xy, lens.zw, r), box(m + e.yx, lens.zw, r) - box(m - e.yx, lens.zw, r)) + 1e-5);
      float under = box(m - vec2(0., 5.), lens.zw, r);
      c *= 1. - g * .34 * exp(-max(under, 0.) / 7.) * smoothstep(-1., 1., d);
      float inside = smoothstep(.35, -.35, d);
      if (inside > 0.) {
        float band = clamp(1. + d / 13., 0., 1.), bend = 1. - sqrt(max(0., 1. - band * band));
        vec2 from = lens.xy + m * mix(1., .92, near) - n * bend * 14. * g;
        vec3 v = side(from * k / size, drop.z);
        float lit = dot(n, normalize(vec2(-.55, -.83)));
        v = mix(v, vec3(1.), near * (.05 + .10 * band * band));
        v += g * smoothstep(-1.25, -.3, d) * (.10 + .70 * lit * lit);
        v *= 1. - g * .10 * smoothstep(-9., 0., d) * (1. - smoothstep(-1.5, 0., d));
        c = mix(c, v, inside);
      }
    }
  } else {
    float t = wave(uv);
    c = t < .001 ? side(uv, 0.) : t > .999 ? side(uv, 1.) : focus(uv, t);
    if (t > 0. && t < .03) c = mix(side(uv, 0.), c, t / .03);
  }
  o = vec4(c, 1.);
}`;

type Wave = { x: number; y: number; r: number; speed: number; to: number };

export class PhotoText {
  readonly canvas = document.createElement('canvas');
  /** Share of characters that show the translation. */
  side = 0;
  /** A character has just changed. */
  onChange?: () => void;
  private paint!: Paint;
  private gl!: WebGL2RenderingContext;
  private at!: (name: string) => WebGLUniformLocation;
  private k = 1;                                   // photo pixels in one point
  private readonly cols: number; private readonly rows: number;
  private readonly clock: Float32Array;            // 0..1 for every cell: how far the change has gone
  private readonly goal: Uint8Array;
  private chars: { box: Box; on: boolean; cell: number }[] = [];
  private wave?: Wave;
  private finger?: { x: number; y: number };
  private still = false;
  readonly lens = { x: new Spring(0), y: new Spring(0), w: new Spring(0), h: new Spring(0), to: 1, on: false, full: false };

  constructor(readonly w: number, readonly h: number, readonly look: Look) {
    this.canvas.style.cssText = `position:absolute;left:0;top:0;width:${w}px;height:${h}px;border-radius:inherit`;
    this.cols = Math.ceil(w / CELL); this.rows = Math.ceil(h / CELL);
    this.clock = new Float32Array(this.cols * this.rows); this.goal = new Uint8Array(this.cols * this.rows);
    for (const s of [this.lens.x, this.lens.y, this.lens.w, this.lens.h]) s.unit = 50;
  }

  load(photo: HTMLImageElement, lines: Line[], font: string) {
    this.paint = repaint(photo, lines, font);
    this.k = this.paint.w / this.w;
    this.chars = lines.flatMap((l) => l.chars).map((b) => {
      const box = b.map((v) => v / this.k) as Box;
      return { box, on: false, cell: Math.floor((box[1] + box[3]) / 2 / CELL) * this.cols + Math.floor((box[0] + box[2]) / 2 / CELL) };
    });
    this.start(photo);
    return this;
  }

  // ---------- touch, coordinates in points from the corner of the photo ----------
  /** Is there text under this point. */
  hit(x: number, y: number) { const p = 14; return this.chars.some(({ box: b }) => x > b[0] - p && x < b[2] + p && y > b[1] - p && y < b[3] + p); }
  get resting() { return this.still; }
  /** Which side it shows, or is changing to. */
  get translated() { return this.lens.on ? !!this.lens.to : this.wave ? !!this.wave.to : this.side > 0.5; }

  /** Time to say that the photo is translated: not while somebody only looks through the glass. */
  get done() { return this.lens.on ? this.lens.full && !!this.lens.to : this.side > 0.5; }

  press(x: number, y: number) {
    this.finger = { x, y }; this.still = false;
    if (this.look !== 'glass') { this.wave = { x, y, r: TOUCH, speed: SPREAD, to: 1 }; return; }
    const l = this.lens, soft = { stiffness: 340, damping: 25 };
    Object.assign(l, { on: true, full: false, to: 1 });
    l.x.set(x); l.y.set(y); l.w.set(10); l.h.set(10);
    l.w.to(LENS.w / 2, soft); l.h.to(LENS.h / 2, soft); this.follow(x, y);
  }
  private follow(x: number, y: number) {
    const l = this.lens, near = { stiffness: 620, damping: 42 };
    l.x.to(clamp(x, LENS.w / 2 - 14, this.w - LENS.w / 2 + 14), near); l.y.to(clamp(y - LENS.up, LENS.h / 2 - 6, this.h - LENS.h / 2 + 6), near);
  }
  move(x: number, y: number) {
    if (!this.finger) return;
    this.finger = { x, y };
    if (this.look === 'glass') this.follow(x, y); else if (this.wave) { this.wave.x = x; this.wave.y = y; }
  }
  release() {
    this.finger = undefined; this.still = false;
    if (this.look === 'glass') this.cover(); else if (this.wave) this.wave.speed = WAVE;
  }
  /** Changes the whole photo, starting from this point. */
  change(to: number, x: number, y: number) {
    this.finger = undefined; this.still = false;
    if (this.look !== 'glass') { this.wave = { x, y, r: 0, speed: WAVE * 0.8, to }; return; }
    const l = this.lens;
    if (l.on) this.clock.forEach((_, i) => {         // caught halfway: what the glass has covered stays covered
      const X = (i % this.cols + 0.5) * CELL - l.x.value, Y = (Math.floor(i / this.cols) + 0.5) * CELL - l.y.value;
      if (Math.abs(X) < l.w.value && Math.abs(Y) < l.h.value) this.clock[i] = this.goal[i] = l.to;
    });
    Object.assign(l, { on: true, to });
    l.x.set(x); l.y.set(y); l.w.set(13); l.h.set(13);
    this.cover();
  }
  /** The glass grows over the whole photo and is gone. */
  private cover() {
    const l = this.lens, grow = { stiffness: 74, damping: 16.8 };
    l.full = true;
    l.x.to(this.w / 2, grow); l.y.to(this.h / 2, grow); l.w.to(this.w / 2 + 34, grow); l.h.to(this.h / 2 + 34, grow);
  }

  step(dt: number) {
    const { wave: w, finger: f, lens: l, clock, goal, cols, rows } = this;
    let moving = false;
    if (l.on) {
      for (const s of [l.x, l.y, l.w, l.h]) s.step(dt);
      moving = true;
      if (l.full && l.x.value - l.w.value < -16 && l.x.value + l.w.value > this.w + 16 && l.y.value - l.h.value < -16 && l.y.value + l.h.value > this.h + 16) {
        l.on = l.full = false; clock.fill(l.to); goal.fill(l.to);
      }
    }
    if (w) {
      w.r += w.speed * dt;
      if (f) w.r = Math.min(w.r, REACH);
      for (let y = 0, i = 0; y < rows; y++) for (let x = 0; x < cols; x++, i++) if (goal[i] !== w.to && Math.hypot((x + 0.5) * CELL - w.x, (y + 0.5) * CELL - w.y) < w.r) goal[i] = w.to;
      if (!f && goal.every((v) => v === w.to)) this.wave = undefined;
      moving = true;
    }
    const by = dt / LONG;
    for (let i = 0; i < clock.length; i++) if (clock[i] !== goal[i]) { clock[i] = clamp(clock[i] + (goal[i] ? by : -by)); moving = true; }
    let on = 0;
    for (const c of this.chars) {
      const inLens = l.on && Math.abs((c.box[0] + c.box[2]) / 2 - l.x.value) < l.w.value && Math.abs((c.box[1] + c.box[3]) / 2 - l.y.value) < l.h.value;
      const now = inLens ? !!l.to : clock[c.cell] > 0.5;
      if (now !== c.on) { c.on = now; this.onChange?.(); }
      if (now) on++;
    }
    this.side = on / this.chars.length;
    this.still = !moving && !this.wave;
    return moving;
  }

  // ---------- drawing ----------
  private start(photo: HTMLImageElement) {
    const { canvas, paint } = this, dots = Math.min(paint.w / this.w, Math.max(2, devicePixelRatio)), { area: a } = paint;
    canvas.width = Math.round(this.w * dots); canvas.height = Math.round(this.h * dots);
    const gl = this.gl = canvas.getContext('webgl2', { alpha: false, preserveDrawingBuffer: true })!, program = gl.createProgram()!;
    for (const [type, code] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) { const s = gl.createShader(type)!; gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(program, s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader'); }
    gl.bindAttribLocation(program, 0, 'p'); gl.linkProgram(program); gl.useProgram(program);
    this.at = (name) => gl.getUniformLocation(program, name)!;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    ([['photo', photo], ['clean', paint.clean], ['old', paint.old], ['fresh', paint.fresh]] as [string, TexImageSource][]).forEach(([name, img], n) => {
      gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, name === 'old' || name === 'fresh');
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
      this.filter(gl.LINEAR_MIPMAP_LINEAR); gl.uniform1i(this.at(name), n);
    });
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.uniform1i(this.at('grid'), 5);
    gl.uniform2f(this.at('size'), paint.w, paint.h); gl.uniform2f(this.at('cells'), this.cols, this.rows); gl.uniform1f(this.at('k'), this.k);
    gl.uniform4f(this.at('area'), a[0] / paint.w, a[1] / paint.h, (a[2] - a[0]) / paint.w, (a[3] - a[1]) / paint.h);
    gl.uniform1i(this.at('look'), ['glass', 'focus'].indexOf(this.look));
    gl.viewport(0, 0, canvas.width, canvas.height);
    this.draw();
  }
  private filter(min: number) {
    const { gl } = this;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  draw() {
    const { gl, lens: l, cols, rows } = this;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, cols, rows, 0, gl.RED, gl.UNSIGNED_BYTE, Uint8Array.from(this.clock, (v) => Math.round(v * 255)));
    this.filter(gl.LINEAR);
    const grown = l.full ? clamp((l.w.value - LENS.w / 2) / (this.w / 2 + 12 - LENS.w / 2)) : 0;
    // The glass is soft: it gets longer in the direction it moves.
    const pull = (v: number) => clamp(Math.abs(v) / 420) * 0.13 * (1 - grown), a = pull(l.x.velocity), b = pull(l.y.velocity);
    gl.uniform4f(this.at('lens'), l.x.value, l.y.value, l.on ? Math.max(1, l.w.value * (1 + a) / (1 + b * 0.6)) : 0, Math.max(1, l.h.value * (1 + b) / (1 + a * 0.6)));
    gl.uniform3f(this.at('drop'), Math.min(l.h.value, 42) + (l.full ? 6 * grown : 0), 1 - 0.55 * grown, l.to);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}

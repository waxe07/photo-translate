/**
 * Takes the letters off a photo and paints the translation in their place.
 * In: the photo and the recognised lines. Out: the photo without letters, the old paint and the new paint.
 * Nothing here is tuned for one picture: the paint, the size and the slope of a line are measured on the photo.
 */
import type { Box, Line } from './text';

export type Paint = {
  clean: ImageData;
  /** Part of the photo with text, in photo pixels. The two layers below cover only this part. */
  area: Box;
  old: HTMLCanvasElement; fresh: HTMLCanvasElement;
  w: number; h: number;
};

const CAPS = 0.7;                 // height of a capital letter in the font, in ems
const FILL = 0.8;                 // Latin capitals take this part of the height of the old characters: the lines look equally loud
const WIDER = 1.08;               // a new line may be this much wider than the old one

type Field = Float32Array;
type Rgb = [number, number, number];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const step = (v: number, a: number, b: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const median = (v: number[]) => { v.sort((a, b) => a - b); return v[v.length >> 1] ?? 0; };
/** Repeatable noise: the picture is the same on every start. */
const random = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

export function repaint(photo: HTMLImageElement, lines: Line[], font: string): Paint {
  const w = photo.naturalWidth, h = photo.naturalHeight, src = canvas(w, h), cx = src.getContext('2d', { willReadFrequently: true })!;
  cx.drawImage(photo, 0, 0);
  const clean = cx.getImageData(0, 0, w, h), px = new Uint8ClampedArray(clean.data);

  // 1. The old characters.
  const old = lines.map((l) => l.chars.map((b) => lift(px, w, h, b)));
  const solid = new Float32Array(w * h), spots = new Float32Array(w * h);
  for (const { x, y, w: cw, h: ch, ink, dirt } of old.flat()) for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
    const k = (y + j) * w + x + i;
    if (ink[j * cw + i] > 0.08) solid[k] = 1;
    if (dirt[j * cw + i]) spots[k] = 1;
  }
  // 2. The board. The hole is wider than the paint, and narrow gaps inside a character are closed too: the lens leaves a halo there.
  // Screws and dirt that do not touch the paint stay.
  const hole = shrink(spread(solid, w, h, 9), w, h, 4), near = spread(solid, w, h, 5), keep = spread(spots, w, h, 4);
  for (let i = 0; i < hole.length; i++) if (keep[i] && !near[i]) hole[i] = 0;
  fill(clean.data, hole, keep, w, h, area(lines, w, h, 60));

  // 3. Two layers of paint: what was written and what is written now.
  const all = area(lines, w, h, 60), [X, Y] = all, bw = all[2] - X, bh = all[3] - Y, layer = () => canvas(bw, bh);
  const was = layer(), wx = was.getContext('2d', { willReadFrequently: true })!, img = wx.createImageData(bw, bh);
  for (const c of old.flat()) for (let i = 0; i < c.ink.length; i++) {
    if (!c.ink[i]) continue;
    const x = (i % c.w) + c.x, y = Math.floor(i / c.w) + c.y, p = (y * w + x) * 4, q = ((y - Y) * bw + x - X) * 4, own = step(c.ink[i], 0.8, 1);
    if (img.data[q + 3] > 255 * c.ink[i]) continue;
    for (let k = 0; k < 3; k++) img.data[q + k] = mix(c.colour[k], px[p + k], own);
    img.data[q + 3] = 255 * c.ink[i];
  }
  wx.putImageData(img, 0, 0);
  const fresh = layer(), to = fresh.getContext('2d', { willReadFrequently: true })!;
  lines.forEach((line, n) => {
    const set = typeset(to, line, font);
    to.save();
    to.translate(set.x - X, set.y - Y); to.transform(1, set.slope, 0, 1, 0, 0);
    to.filter = 'blur(.55px)';
    for (const g of set.glyphs) { to.fillStyle = `rgb(${old[n][g.from].colour.join(' ')})`; to.fillText(g.ch, g.x, 0); }
    to.restore();
  });
  weather(to, all, clean.data, w);
  return { clean, area: all, old: was, fresh, w, h };
}

function canvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
const area = (lines: Line[], w: number, h: number, pad: number): Box => {
  const all = lines.flatMap((l) => l.chars);
  return [Math.max(0, Math.min(...all.map((b) => b[0])) - pad), Math.max(0, Math.min(...all.map((b) => b[1])) - pad),
    Math.min(w, Math.max(...all.map((b) => b[2])) + pad), Math.min(h, Math.max(...all.map((b) => b[3])) + pad)];
};

/** Separates one character from the board: how much paint is in every pixel, and the colour of this paint. */
function lift(px: Uint8ClampedArray, w: number, h: number, [x0, y0, x1, y1]: Box) {
  const p = 3, x = Math.max(0, x0 - p), y = Math.max(0, y0 - p), cw = Math.min(w, x1 + p) - x, ch = Math.min(h, y1 + p) - y, n = cw * ch;
  const at = (i: number) => ((Math.floor(i / cw) + y) * w + (i % cw) + x) * 4, ring: number[][] = [[], [], []];
  for (let i = 0; i < n; i++) { const j = Math.floor(i / cw); if (j === 0 || j === ch - 1) for (let c = 0; c < 3; c++) ring[c].push(px[at(i) + c]); }
  const board = ring.map(median), far = new Float32Array(n);
  for (let i = 0; i < n; i++) { const k = at(i); far[i] = Math.hypot(px[k] - board[0], px[k + 1] - board[1], px[k + 2] - board[2]); }
  // Connected parts: the big ones are strokes, the small ones are screws and dirt.
  const part = new Int32Array(n), sizes = [0];
  for (let s = 0; s < n; s++) {
    if (part[s] || far[s] < 45) continue;
    const id = sizes.length, list = [s];
    part[s] = id;
    for (let k = 0; k < list.length; k++) {
      const q = list[k], i = q % cw;
      for (const m of [i ? q - 1 : -1, i < cw - 1 ? q + 1 : -1, q - cw, q + cw]) if (m >= 0 && m < n && !part[m] && far[m] >= 45) { part[m] = id; list.push(m); }
    }
    sizes.push(list.length);
  }
  const limit = 0.014 * (y1 - y0) ** 2, stroke = new Float32Array(n), dirt = new Float32Array(n), v: number[][] = [[], [], []];
  for (let i = 0; i < n; i++) {
    if (sizes[part[i]] > limit) { stroke[i] = 1; if (far[i] > 110) for (let c = 0; c < 3; c++) v[c].push(px[at(i) + c]); } else if (sizes[part[i]] > 24) dirt[i] = 1;
  }
  const colour = v.map(median) as Rgb, full = Math.hypot(colour[0] - board[0], colour[1] - board[1], colour[2] - board[2]), around = spread(stroke, cw, ch, 2), ink = new Float32Array(n);
  for (let i = 0; i < n; i++) if (around[i]) ink[i] = step(far[i] / full, 0.02, 0.98);
  return { x, y, w: cw, h: ch, ink, dirt, colour };
}

/** Grows a mask by r pixels. */
function spread(m: Field, w: number, h: number, r: number): Field {
  const a = new Float32Array(m.length), b = new Float32Array(m.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) a[y * w + k] = 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a[y * w + x]) for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) b[k * w + x] = 1;
  return b;
}
const shrink = (m: Field, w: number, h: number, r: number) => spread(m.map((v) => 1 - v) as Field, w, h, r).map((v) => 1 - v) as Field;
function blur(m: Field, w: number, h: number, r: number): Field {
  const pass = (s: Field, a: number, b: number, across: boolean) => {
    const o = new Float32Array(s.length);
    for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) {
      let v = 0;
      for (let k = -r; k <= r; k++) { const q = Math.max(0, Math.min(a - 1, i + k)); v += across ? s[j * a + q] : s[q * b + j]; }
      o[across ? j * a + i : i * b + j] = v / (2 * r + 1);
    }
    return o;
  };
  return pass(pass(m, w, h, true), h, w, false);
}

/** Fills the holes: smooth colour comes from around the hole, the grain is copied from an even place of the same board. */
function fill(px: Uint8ClampedArray, hole: Field, dirt: Field, w: number, h: number, [x0, y0, x1, y1]: Box) {
  const bw = x1 - x0, bh = y1 - y0, H = new Float32Array(bw * bh);
  type Level = { w: number; h: number; c: Field; a: Field };
  let top: Level = { w: bw, h: bh, c: new Float32Array(bw * bh * 3), a: new Float32Array(bw * bh) };
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const i = (y + y0) * w + x + x0, k = y * bw + x, on = hole[i] || dirt[i] ? 0 : 1;      // the colour of a screw must not leak into the board
    H[k] = hole[i]; top.a[k] = on;
    for (let c = 0; c < 3; c++) top.c[k * 3 + c] = px[i * 4 + c] * on;
  }
  // Down: average only the known pixels. Up: put the average into the unknown ones.
  const levels = [top];
  while (top.w > 2 && top.h > 2) {
    const nw = (top.w + 1) >> 1, nh = (top.h + 1) >> 1, n: Level = { w: nw, h: nh, c: new Float32Array(nw * nh * 3), a: new Float32Array(nw * nh) };
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
      let a = 0; const s = [0, 0, 0];
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const X = 2 * x + i, Y = 2 * y + j; if (X < top.w && Y < top.h) { const k = Y * top.w + X; a += top.a[k]; for (let c = 0; c < 3; c++) s[c] += top.c[k * 3 + c]; } }
      const k = y * nw + x, g = a > 0 ? Math.min(1, a) / a : 0;
      n.a[k] = Math.min(1, a); for (let c = 0; c < 3; c++) n.c[k * 3 + c] = s[c] * g;
    }
    levels.push(n); top = n;
  }
  for (let l = levels.length - 2; l >= 0; l--) {
    const up = levels[l + 1], on = levels[l];
    for (let y = 0; y < on.h; y++) for (let x = 0; x < on.w; x++) {
      const k = y * on.w + x, a = on.a[k];
      if (a >= 1) continue;
      const fx = Math.max(0, Math.min(up.w - 1.001, (x - 0.5) / 2)), fy = Math.max(0, Math.min(up.h - 1.001, (y - 0.5) / 2)), X = Math.floor(fx), Y = Math.floor(fy), u = fx - X, v = fy - Y;
      for (let c = 0; c < 3; c++) {
        const at = (i: number, j: number) => up.c[(Math.min(up.h - 1, Y + j) * up.w + Math.min(up.w - 1, X + i)) * 3 + c];
        on.c[k * 3 + c] += (1 - a) * mix(mix(at(0, 0), at(1, 0), u), mix(at(0, 1), at(1, 1), u), v);
      }
      on.a[k] = 1;
    }
  }
  const low = [0, 1, 2].map((c) => blur(Float32Array.from({ length: bw * bh }, (_, i) => levels[0].c[i * 3 + c]), bw, bh, 4));
  const rough = (k: number) => px[(Math.floor(k / bw) + y0) * w * 4 + ((k % bw) + x0) * 4 + 1] - low[1][k];

  // Even places: squares of the board without holes, screws and scratches.
  const S = 24, squares: { k: number; bad: number }[] = [], far = spread(H, bw, bh, 4);
  for (let y = 0; y + S < bh; y += 6) for (let x = 0; x + S < bw; x += 6) {
    let bad = 0;
    for (let j = 0; j < S && bad < 1e6; j++) for (let i = 0; i < S; i++) { const k = (y + j) * bw + x + i; if (far[k]) { bad = 1e6; break; } bad += rough(k) ** 4; }
    if (bad < 1e6) squares.push({ k: y * bw + x, bad });
  }
  squares.sort((a, b) => a.bad - b.bad).splice(Math.max(4, squares.length >> 2));
  const from = new Uint8ClampedArray(px), dice = random(7), P = S / 2, grain = [0, 0, 0];
  const pick: number[] = Array.from({ length: (Math.ceil(bw / P) + 2) * (Math.ceil(bh / P) + 2) }, () => squares[Math.floor(dice() * squares.length)]?.k ?? -1), cols = Math.ceil(bw / P) + 2;
  // Neighbouring squares overlap by half and fade into each other, so there are no seams.
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const k = y * bw + x;
    if (!H[k]) continue;
    grain.fill(0); let sum = 0;
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const tx = Math.floor(x / P) + i, ty = Math.floor(y / P) + j, ox = x - (tx - 1) * P, oy = y - (ty - 1) * P, q = pick[ty * cols + tx];
      if (q < 0) continue;
      const g = Math.sin(Math.PI * (ox + 0.5) / S) * Math.sin(Math.PI * (oy + 0.5) / S), s = q + oy * bw + ox, f = ((Math.floor(s / bw) + y0) * w + (s % bw) + x0) * 4;
      sum += g * g;
      for (let c = 0; c < 3; c++) grain[c] += g * (from[f + c] - low[c][s]);
    }
    for (let c = 0; c < 3; c++) px[((y + y0) * w + x + x0) * 4 + c] = low[c][k] + (sum ? grain[c] / Math.sqrt(sum) : 0);
  }
}

/** Sets one translated line where the old one was. */
function typeset(cx: CanvasRenderingContext2D, { chars, to }: Line, font: string) {
  const first = chars[0], last = chars[chars.length - 1], text = to.map(([t]) => t).join('');
  const tall = Math.max(...chars.map((b) => b[3] - b[1])), wide = last[2] - first[0], mid = (b: Box) => (b[1] + b[3]) / 2;
  // Characters like "・" are small, the slope is measured on the full ones.
  const full = chars.filter((b) => b[3] - b[1] > tall * 0.8), a = full[0], b = full[full.length - 1];
  const slope = a === b ? 0 : (mid(b) - mid(a)) / ((b[0] + b[2] - a[0] - a[2]) / 2), X = (first[0] + last[2]) / 2, Y = mid(a) + slope * (X - (a[0] + a[2]) / 2);
  let size = tall * FILL / CAPS;
  const set = () => { cx.font = `700 ${size.toFixed(2)}px ${font}`; cx.letterSpacing = `${(size * 0.012).toFixed(2)}px`; return cx.measureText(text).width; };
  let length = set();
  if (length > wide * WIDER) { size *= wide * WIDER / length; length = set(); }
  const loose = length < wide * 0.72 && text.length < 9 ? (wide * 0.94 - length) / (text.length - 1) : 0;      // a short word is spaced out like the old one
  const x: number[] = [];
  for (let i = 0; i <= text.length; i++) x.push(cx.measureText(text.slice(0, i)).width + loose * Math.min(i, text.length - 1));
  length = x[text.length];
  const source = to.flatMap(([piece, from]) => [...piece].map(() => from));
  return { x: X, y: Y + size * CAPS / 2 * (/[a-z]/.test(text) ? 0.94 : 1), slope, glyphs: [...text].map((ch, i) => ({ ch, x: x[i] - length / 2, from: source[i] })) };
}

/** The new paint is as old as the rest: the light and the stains of the board, and chips. */
function weather(cx: CanvasRenderingContext2D, [l, t, r, b]: Box, board: Uint8ClampedArray, w: number) {
  const bw = r - l, bh = b - t, img = cx.getImageData(0, 0, bw, bh), d = img.data, dice = random(7919), light = new Float32Array(bw * bh), chips = new Float32Array(bw * bh);
  let mean = 0;
  for (let i = 0; i < light.length; i++) {
    const k = ((Math.floor(i / bw) + t) * w + (i % bw) + l) * 4;
    mean += light[i] = board[k] * 0.3 + board[k + 1] * 0.59 + board[k + 2] * 0.11;
  }
  mean /= light.length;
  // A chip is a few specks side by side, so it has no regular shape.
  for (let n = bw * bh / 420; n > 0; n--) {
    let X = dice() * bw, Y = dice() * bh; const k = 0.3 + dice() * 0.55, big = dice() ** 4;
    for (let m = 1 + Math.floor(dice() * 4); m > 0; m--) {
      const s = 0.35 + dice() * 0.5 + big * 0.7;
      for (let j = Math.floor(Y - s - 1); j <= Y + s + 1; j++) for (let i = Math.floor(X - s - 1); i <= X + s + 1; i++) if (i >= 0 && j >= 0 && i < bw && j < bh) chips[j * bw + i] = Math.max(chips[j * bw + i], k * (1 - step(Math.hypot(i - X, j - Y), s - 0.5, s + 0.6)));
      X += (dice() - 0.5) * 4; Y += (dice() - 0.5) * 4;
    }
  }
  for (let i = 0; i < light.length; i++) {
    if (!d[i * 4 + 3]) continue;
    const k = mix(1, light[i] / mean, 0.7), grain = (dice() - 0.5) * 7;
    for (let c = 0; c < 3; c++) d[i * 4 + c] = d[i * 4 + c] * k + grain;
    d[i * 4 + 3] *= 1 - chips[i];
  }
  cx.putImageData(img, 0, 0);
}

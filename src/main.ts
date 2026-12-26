/**
 * Telegram for iOS with a translation right on the photo: hold a finger on a sign and read it through the glass in your language.
 * Let go, and the glass opens over the whole photo. The photo stays the same photo, only the paint changes.
 *
 * A quick swipe to the left is "reply" and a quick vertical one is scrolling, so the glass comes to a finger that waits for a moment
 * or goes to the right. A tap on the photo opens it as before; the round button translates the whole sign at once.
 */
import barlow from '../assets/barlow.woff2';
import signUrl from '../assets/sign.webp';
import { CHAT } from './chat';
import { FLOOR, H, W, type Feed, type Item } from './feed';
import { settled } from './glass';
import { ICONS } from './icons';
import { Label } from './label';
import { Tracker } from './motion';
import { backButton, chatScreen, el, title } from './screen';
import { SIGN } from './text';
import { PhotoText, type Look } from './translate';

if (/iPhone|iPad|Macintosh/.test(navigator.userAgent)) document.body.classList.add('apple');
const phone = document.getElementById('phone')!;
const HOLD = 0.12;
const LOOK: Look = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'focus' : 'glass';

let clock = 0, feed: Feed, photo: PhotoText, label: Label, item: Item;

async function start() {
  const face = new FontFace('Sign', `url(${barlow})`, { weight: '700' }), picture = new Image();
  picture.src = signUrl;
  await Promise.all([document.fonts.ready, face.load().then((f) => document.fonts.add(f)), picture.decode()]);
  feed = chatScreen(phone);
  title(phone); backButton(phone);
  el('island', phone); el('clock', phone, '9:41'); el('system', phone, ICONS.system);
  item = feed.items.find((it) => it.m.photo === 'sign')!;
  photo = new PhotoText(300, 200, LOOK).load(picture, SIGN, 'Sign');
  item.media!.append(photo.canvas);
  label = new Label(item.media!, 7, 200 - 26 - 7);
  label.show.to(1);
  let buzz = 0;
  photo.onChange = () => { if (clock - buzz > 0.035) { buzz = clock; navigator.vibrate?.(4); } };
  listen(); fit(); wake();
  Object.assign(window, { __settled: settled, __scene: { feed, photo, label, item, get running() { return running; } }, __ready: true });
}

function frame(dt: number) {
  clock += dt;
  if (grab?.kind === 'wait' && clock - grab.since >= HOLD) look(grab);
  feed.scroll.step(dt); photo.step(dt);
  label.open.to(photo.done ? 1 : 0);
  label.step(dt);
  feed.draw(); photo.draw(); label.draw();
}
function look(g: Grab) { g.kind = 'glass'; photo.press(...onPhoto(g.at[0], g.at[1])); navigator.vibrate?.(8); }

// ---------- gestures ----------
type Grab = { kind: 'wait' | 'glass' | 'label' | 'scroll' | 'idle'; x: number; y: number; at: [number, number]; since: number; track: Tracker };
let grab: Grab | undefined;
const local = (e: PointerEvent): [number, number] => { const b = phone.getBoundingClientRect(), k = b.width / W; return [(e.clientX - b.left) / k, (e.clientY - b.top) / k]; };
const onPhoto = (x: number, y: number): [number, number] => [x - item.x - 1, y - feed.screenY(item.y) - 1];

function listen() {
  phone.addEventListener('pointerdown', (e) => {
    if (grab) return;
    const [x, y] = local(e), [px, py] = onPhoto(x, y);
    phone.setPointerCapture(e.pointerId);
    grab = { kind: 'idle', x, y, at: [x, y], since: clock, track: new Tracker() };
    grab.track.reset(y, performance.now());
    if (y < 112 || y > FLOOR + 6) return;
    grab.kind = 'scroll';
    if (label.hit(px, py)) { grab.kind = 'label'; label.push.to(1); }
    else if (photo.hit(px, py) && !photo.translated) grab.kind = 'wait';
    feed.scroll.grab();
    wake();
  });
  phone.addEventListener('pointermove', (e) => {
    if (!grab) return;
    const g = grab, [x, y] = local(e), dx = x - g.x, dy = y - g.y, before = g.at[1];
    g.track.push(y, performance.now());
    g.at = [x, y];
    if (g.kind === 'wait' && Math.hypot(dx, dy) > 8) { if (dx > Math.abs(dy)) look(g); else g.kind = 'scroll'; }
    if (g.kind === 'label' && Math.hypot(dx, dy) > 12) { g.kind = 'scroll'; label.push.to(0); }
    if (g.kind === 'scroll') feed.scroll.drag(before - y);
    else if (g.kind === 'glass') photo.move(...onPhoto(x, y));
    wake();
  });
  const finish = () => {
    if (!grab) return;
    const g = grab;
    grab = undefined;
    if (g.kind === 'glass') photo.release();
    feed.scroll.release(g.kind === 'scroll' ? -g.track.velocity(performance.now()) : 0);
    if (g.kind === 'label') { label.push.to(0); photo.change(photo.translated ? 0 : 1, label.x + 13, label.y + 13); }
    wake();
  };
  phone.addEventListener('pointerup', finish);
  phone.addEventListener('pointercancel', finish);
}

// ---------- the loop runs only while something moves ----------
let running = false, last = 0;
function wake() {
  if (running || !label) return;
  running = true; last = 0;
  requestAnimationFrame(loop);
}
function loop(now: number) {
  frame(last ? Math.min((now - last) / 1000, 1 / 24) : 1 / 60);
  last = now;
  if (grab || !photo.resting || !label.resting || !feed.scroll.resting) requestAnimationFrame(loop); else running = false;
}

/** On a computer - a phone in a frame, on a phone - the whole screen. */
function fit() {
  const w = innerWidth, h = innerHeight, bare = new URLSearchParams(location.search).has('bare');
  const wide = !bare && w > 520, k = bare ? 1 : wide ? Math.min(1.15, (h - 60) / (H + 24)) : Math.min(w / W, h / H);
  document.body.classList.toggle('framed', wide);
  document.body.classList.toggle('film', bare);          // recording without a graphics card: the blur needs a page to the right of the screen
  phone.style.transform = k === 1 ? '' : `scale(${k})`;
  if (bare) phone.style.cssText = 'left:0;top:0;margin:0';
}
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('resize', () => { fit(); wake(); });
start();

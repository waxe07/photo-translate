/** The button in the corner of the photo. A round one offers the translation, a long one brings the original back. */
import { ICONS } from './icons';
import { clamp, part, Spring } from './motion';
import { el } from './screen';

const ROUND = 26;
export class Label {
  readonly node: HTMLElement;
  private text: HTMLElement;
  private wide = 0;
  readonly show = new Spring(0, { stiffness: 330, damping: 22 });
  readonly open = new Spring(0, { stiffness: 300, damping: 30 });
  readonly push = new Spring(0, { stiffness: 700, damping: 40 });

  constructor(parent: Element, readonly x: number, readonly y: number) {
    this.node = el('lang', parent, `${ICONS.translate}<span>Show Original</span>`);
    this.text = this.node.lastElementChild as HTMLElement;
    this.wide = 26 + this.text.offsetWidth + 11;
    this.draw();
  }
  get width() { return ROUND + (this.wide - ROUND) * this.open.value; }
  hit(x: number, y: number) { return this.show.target === 1 && x > this.x - 9 && x < this.x + this.width + 9 && y > this.y - 9 && y < this.y + ROUND + 9; }
  get resting() { return this.show.resting && this.open.resting && this.push.resting; }
  step(dt: number) { for (const s of [this.show, this.open, this.push]) s.step(dt); }
  draw() {
    const v = Math.max(0, this.show.value), k = v * (1 - 0.08 * this.push.value);
    this.node.style.transform = `translate(${this.x}px,${this.y}px) scale(${k.toFixed(4)})`;
    this.node.style.opacity = String(clamp(v * 2));
    this.node.style.width = `${this.width.toFixed(2)}px`;
    this.text.style.opacity = String(part(this.open.value, 0.35, 0.95));
  }
}

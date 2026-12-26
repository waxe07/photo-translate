import leo from '../assets/leo.webp';
import sign from '../assets/sign.webp';

export const IMAGES: Record<string, string> = { leo, sign };
/** Height of a photo in the history, the width is always 300. */
export const HEIGHTS: Record<string, number> = { sign: 200 };

export function avatar(id: string, size: number) {
  const node = document.createElement('div');
  node.className = 'avatar';
  node.style.cssText = `width:${size}px;height:${size}px;background-image:url(${IMAGES[id]})`;
  return node;
}

import { inspectOnchainSvgDataUri } from '../library/data/onchainDataUri.js';

const SHAPE = /<rect id="([\w-]+)" x="(-?\d{1,6})" y="(-?\d{1,6})" (width="\d{1,6}" height="\d{1,6}"(?: rx="\d{1,6}")?)\/>/u;

// A pixel grid such as a Burnt Pix draws one rectangle 4,096 times with <use>.
// A browser builds a small document for every <use>, which holds up scrolling.
// The same picture made of plain rectangles is there several times sooner.
// Any other picture, and one that would grow too large, stays as it is. Short
// numbers only: thousands of copies of a very long one would fill the memory.
export function lighterSvg(url) {
  const svg = inspectOnchainSvgDataUri(url)?.svg;
  const shape = svg && !svg.includes('<style') && SHAPE.exec(svg);
  if (!shape) return url;
  const [, id, left, top, size] = shape;
  const use = new RegExp(`<use href="#${id}" x="(-?\\d{1,6})" y="(-?\\d{1,6})" fill="(#[0-9a-f]{3,8})"/>`, 'giu');
  const lighter = svg.replace(use, (_, x, y, fill) => `<rect x="${+x + +left}" y="${+y + +top}" ${size} fill="${fill}"/>`);
  if (lighter === svg || /[^\u0000-\u007f]/u.test(lighter)) return url;
  const result = `data:image/svg+xml;base64,${btoa(lighter)}`;
  return inspectOnchainSvgDataUri(result) ? result : url;
}

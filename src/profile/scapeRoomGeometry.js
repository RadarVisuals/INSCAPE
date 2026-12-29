import { PAGE_SIZE } from '../studio/composition/compositionPages.js';
import { ROOM_DEPTH } from '../studio/composition/compositionMorph.js';

// Below this scale a page would be too small to read as one screen, so the
// pages stack instead and the visitor scrolls.
export const PAGED_MIN_SCALE = 0.65;
// Room left and right of the page for the ladder, and a little above and below.
const SIDE = 64, END = 16;
// With less wall beside the page than this, the ladder's rungs are short.
const LONG_RUNGS = 112;

const shrink = (rect, factor) => ({
  left: rect.left + rect.width * (1 - factor) / 2, top: rect.top + rect.height * (1 - factor) / 2,
  width: rect.width * factor, height: rect.height * factor,
});

// Where the page sits in a room of this size, and how far back the back wall is.
// A page is never shown larger than it is made, as in the Studio: a large
// screen gives it open space around it instead.
export function roomLayout({ width, height }) {
  const scale = Math.min(1, (width - 2 * SIDE) / PAGE_SIZE.width, (height - 2 * END) / PAGE_SIZE.height);
  const page = { width: PAGE_SIZE.width * scale, height: PAGE_SIZE.height * scale };
  page.left = (width - page.width) / 2; page.top = (height - page.height) / 2;
  return {
    scale,
    paged: scale >= PAGED_MIN_SCALE,
    page,
    back: shrink(page, ROOM_DEPTH),
    frame: { left: 0, top: 0, width, height },
    shortRungs: page.left < LONG_RUNGS,
  };
}

// The four walls between the room's opening and its back wall, each with the
// line its shading runs along, from the opening (light) to the back (dark).
export function roomWalls(frame, back) {
  const o = { l: frame.left, t: frame.top, r: frame.left + frame.width, b: frame.top + frame.height };
  const i = { l: back.left, t: back.top, r: back.left + back.width, b: back.top + back.height };
  return [
    { id: 'top', points: [[o.l, o.t], [o.r, o.t], [i.r, i.t], [i.l, i.t]], from: [0, o.t], to: [0, i.t] },
    { id: 'right', points: [[o.r, o.t], [o.r, o.b], [i.r, i.b], [i.r, i.t]], from: [o.r, 0], to: [i.r, 0] },
    { id: 'bottom', points: [[o.r, o.b], [o.l, o.b], [i.l, i.b], [i.r, i.b]], from: [0, o.b], to: [0, i.b] },
    { id: 'left', points: [[o.l, o.b], [o.l, o.t], [i.l, i.t], [i.l, i.b]], from: [o.l, 0], to: [i.l, 0] },
  ];
}

export const clampPage = (index, count) => Math.max(0, Math.min(count - 1, index));

import { canvasArea, canvasAreaBounds } from '../saving/domain/canvasArea.js';
import { clampSpacePosition } from '../editor/spaceGeometry.js';
import { createTextPresentation } from '../../publication/domain/canvasLayout.js';
import { textAppearance } from './domain/article.js';
import { holdsNothing } from './emptyText.js';

// A free text made with a click is as large as its words and grows with them.
const WIDEST = 720;
const NARROWEST = 160;
// Room for the "Type text…" of an empty text, in letters.
const PLACEHOLDER_WIDTH = 5.5;

const showsPicture = article => JSON.stringify(article.content).includes('"type":"artwork"');

function textSpacing(article) {
  const { compact, padding, fontSize, lineHeight } = textAppearance(article);
  const side = compact ? 0 : 24;
  return {
    padding: padding || { top: side, right: side, bottom: side, left: side },
    line: fontSize * (lineHeight || 1.2),
    fontSize,
  };
}

function emptySize(article) {
  const { padding, line, fontSize } = textSpacing(article);
  return {
    width: Math.ceil(padding.left + fontSize * PLACEHOLDER_WIDTH + padding.right),
    height: Math.ceil(padding.top + line + padding.bottom),
  };
}

// The first line starts where the maker clicked.
export function clickedTextFrame(article, point, bounds) {
  const { padding, line } = textSpacing(article);
  const size = emptySize(article);
  const corner = { left: point.left - padding.left, top: point.top - padding.top - line / 2 };
  return { ...clampSpacePosition(corner, size, bounds), ...size };
}

// A box the maker drew keeps its size, but always has room for one line.
export function drawnTextFrame(article, position, size, bounds) {
  const least = emptySize(article);
  const drawn = { width: Math.max(size.width, least.width), height: Math.max(size.height, least.height) };
  return { ...clampSpacePosition(position, drawn, bounds), ...drawn };
}

// The height the words need in a box of this width.
function heightOfWords(article, width, measure) {
  const { height } = measure(article, { width });
  return height ? Math.max(Math.ceil(height), holdsNothing(article) ? emptySize(article).height : 0) : null;
}

function sizeOfWords(article, frame, bounds, measure) {
  const widest = Math.max(NARROWEST, Math.min(WIDEST, bounds.right - frame.left));
  const measured = measure(article, { width: widest });
  if (!measured.width || !measured.height) return null;
  const height = heightOfWords(article, widest, measure);
  if (holdsNothing(article)) return { width: emptySize(article).width, height };
  // Letters round differently at another zoom; without some room a line would break there.
  const room = 2 + measured.width * .02;
  return { width: Math.min(widest, Math.ceil(measured.width + room)), height };
}

const close = (one, other) => one !== null && Math.abs(one - other) <= 2;
const sameSize = (one, other) => Boolean(one) && close(one.width, other.width) && close(one.height, other.height);

// A text at the bottom of the canvas grows upwards, so its last line stays in sight.
function resized(frame, size, bounds) {
  const inside = frame.top + frame.height <= bounds.bottom;
  const top = inside ? Math.min(frame.top, Math.max(bounds.top, bounds.bottom - size.height)) : frame.top;
  return { left: frame.left, top, ...size };
}

// The box after an edit of its words. A box that fitted them follows them. In one
// with a width of its own only the height follows, until the maker sets that too.
export function followText({ before, after, frame, canvas, measure, fitted }) {
  if (showsPicture(before)) return frame;
  const bounds = canvasAreaBounds(canvasArea(canvas));
  // A picture has no size of its own in a text; it gets the room of a standard text.
  const standard = showsPicture(after) && createTextPresentation('').frame;
  if (sameSize(fitted, frame) || sameSize(sizeOfWords(before, frame, bounds, measure), frame)) {
    const size = standard ? { width: standard.width, height: standard.height } : sizeOfWords(after, frame, bounds, measure);
    return size ? resized(frame, size, bounds) : frame;
  }
  if (!close(heightOfWords(before, frame.width, measure), frame.height)) return frame;
  const height = standard ? standard.height : heightOfWords(after, frame.width, measure);
  return height ? resized(frame, { width: frame.width, height }, bounds) : frame;
}

// The box after the maker made it wider or narrower: the height follows the lines.
export function followWidth({ article, before, frame, canvas, measure }) {
  if (before.width === frame.width || before.height !== frame.height || showsPicture(article)) return frame;
  if (!close(heightOfWords(article, before.width, measure), before.height)) return frame;
  const height = heightOfWords(article, frame.width, measure);
  return height ? resized(frame, { width: frame.width, height }, canvasAreaBounds(canvasArea(canvas))) : frame;
}

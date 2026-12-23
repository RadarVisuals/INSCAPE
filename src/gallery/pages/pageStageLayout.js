import { compositionBentoSettings } from '../../studio/composition/compositionBento.js';
import { canvasArea } from '../../studio/saving/domain/canvasArea.js';

const EDGE = 28; // What shows of the pages around this one, in pixels.
const GAP = 16;

// The proportions of a page, and its empty rim as a part of its width.
export function pageShape(scape) {
  const { width, height } = canvasArea(scape.canvas);
  return { aspect: width / height, margin: compositionBentoSettings(scape).padding / width };
}

// The largest page that leaves the edges of its neighbours in view, and how far
// its neighbours lie from it. The rim of a page
// counts as space between two pages.
export function stageLayout({ width, height }, { aspect, margin }, groups, density = 1) {
  const beside = groups.some(group => group.pages.length > 1), below = groups.length > 1;
  const reserve = 2 * (EDGE + GAP);
  const across = beside ? Math.min(width, (width - reserve) / (1 - 2 * margin)) : width;
  const down = below ? Math.min(height, (height - reserve) / (1 - 2 * margin * aspect)) : height;
  const pageWidth = Math.floor(Math.max(1, Math.min(across, down * aspect))), pageHeight = pageWidth / aspect;
  // Whole screen pixels, so a page that moved is as sharp as one that did not.
  const whole = value => Math.round(value * density) / density, rim = margin * pageWidth;
  return { width: pageWidth, height: pageHeight, left: whole((width - pageWidth) / 2), top: whole((height - pageHeight) / 2),
    stepX: whole((width + pageWidth) / 2 - EDGE - rim), stepY: whole((height + pageHeight) / 2 - EDGE - rim) };
}

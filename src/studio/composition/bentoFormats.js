import { canvasArea } from '../saving/domain/canvasArea.js';
import { LANDING_ID } from '../saving/domain/compositionCollection.js';
import { setCompositionBentoSettings } from './compositionBento.js';

// A bento has one of three fixed shapes. The Profile page is always landscape.
// A scape without a grid keeps any size.
export const BENTO_FORMATS = Object.freeze([
  { label: 'Landscape', ratio: '16:9', width: 1920, height: 1080 },
  { label: 'Square', ratio: '1:1', width: 1600, height: 1600 },
  { label: 'Portrait', ratio: '9:16', width: 1080, height: 1920 },
]);
const ROUNDING = 0.002;
const difference = (size, format) => Math.abs(Math.log(size.width / size.height * format.height / format.width));

export const bentoFormatsFor = documentId => documentId === LANDING_ID ? BENTO_FORMATS.slice(0, 1) : BENTO_FORMATS;
export const bentoFormatOf = (size, formats = BENTO_FORMATS) => formats.find(format => difference(size, format) < ROUNDING);

// Give a grid with another shape the nearest format. It only grows, so every
// cell keeps room for what it holds.
export function fitBentoFormat(value, documentId) {
  const size = canvasArea(value.canvas), formats = bentoFormatsFor(documentId);
  if (!value.cells.length || bentoFormatOf(size, formats)) return value;
  const { width, height } = formats.reduce((best, format) => difference(size, format) < difference(size, best) ? format : best);
  return setCompositionBentoSettings(value, {
    width: Math.max(size.width, Math.round(size.height * width / height)),
    height: Math.max(size.height, Math.round(size.width * height / width)),
  });
}

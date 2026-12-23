import { contrast, relativeLuminance } from '../../ui/colorContrast.js';
import { LANDING_ID } from '../saving/domain/compositionCollection.js';
import { artworkLayers, layerIds } from '../saving/domain/artworkLayers.js';
import { slideOf } from './cellSlides.js';
import { compositionModuleWindow } from './compositionEditorDocument.js';
import { cellGround } from './profileTileInk.js';
import { themeCanvasColor } from './scapeColors.js';

// The Profile page has no colour of its own: Inscape's background lies between
// and behind its tiles, light for one visitor and dark for the next.
export const isProfilePage = documentId => documentId === LANDING_ID;

const plain = color => ['#000000', '#ffffff'].includes(color?.toLowerCase());
const INNER_LINES = { light: '#171717', dark: '#ebece7' };
export const innerLineColor = mode => mode === 'light' ? INNER_LINES.light : INNER_LINES.dark;
export const profilePageLines = (lines, mode) => lines && Object.values(INNER_LINES).includes(lines.color?.toLowerCase())
  ? { ...lines, color: innerLineColor(mode) } : lines;

const holds = (frame, x, y) => x >= frame.left && x <= frame.left + frame.width && y >= frame.top && y <= frame.top + frame.height;
const overlap = (a, b) => a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;
const placed = (page, key, id) => page.canvas[key]?.find(item => item.id === id)?.open && compositionModuleWindow(page, id);

// Whether something other than plain fills lies under a text: a work, a card or a scape.
function overPicture(page, text, frame) {
  const own = page.cells.find(cell => cell.members.includes(text.id));
  const otherSlide = id => own?.members.includes(id) && slideOf(own, id) !== slideOf(own, text.id);
  const under = (key, id) => { const window = placed(page, key, id); return window && overlap(window, frame); };
  return page.imageModules.some(image => !otherSlide(image.id) && under('imageModules', image.id))
    || page.cells.some(cell => (cell.tile || cell.content || cell.details || cell.strips) && under('shapes', cell.id));
}

// New text is plain black or white, whichever reads best when it is made. Where
// the theme decides what lies under it, it takes the one that reads best now.
export function profilePageTextInk(page, text, mode) {
  const { color, background } = text.article.appearance || {};
  const frame = plain(color) && background === null && compositionModuleWindow(page, text.id);
  if (!frame || overPicture(page, text, frame)) return color;
  const order = layerIds(artworkLayers(page)), level = order.indexOf(text.id);
  const x = frame.left + frame.width / 2, y = frame.top + frame.height / 2;
  const fills = order.slice(0, level).map(id => page.shapes.find(shape => shape.id === id))
    .filter(shape => shape && shape.kind !== 'grid').filter(shape => {
      const window = placed(page, 'shapes', shape.id);
      return window && holds(window, x, y);
    });
  const hex = channels => `#${channels.map(value => value.toString(16).padStart(2, '0')).join('')}`;
  const ink = theme => {
    const ground = fills.reduce((under, shape) => hex(cellGround(shape, under)), themeCanvasColor(theme));
    const luminance = relativeLuminance(cellGround(null, ground));
    return contrast(luminance, 0) > contrast(luminance, 1) ? '#000000' : '#ffffff';
  };
  return ink('light') === ink('dark') ? color : ink(mode);
}

export const withTextInk = (article, ink) => !ink || ink === article.appearance?.color ? article
  : { ...article, appearance: { ...article.appearance, color: ink } };

// The Profile page lies under Inscape's own grain, and its works do not. A maker
// can lay grain over the work in a cell; that cell then has only that strength.
export const holdsWork = cell => Boolean(cell.content || cell.strips || cell.tile === 'picture'
  || cell.members.some(id => id.startsWith('image:')));
export const workGrain = (cell, grain) => cell && holdsWork(cell) && cell.grainOverContent !== false && grain || 0;

// The Profile page as it is painted. Only for showing, never saved.
export const profilePageView = (page, mode) => ({ ...page, backgroundColor: null, bentoColor: null, texture: null, inscapeGrain: true,
  shapes: page.shapes.map(shape => ({ ...shape, grain: workGrain(page.cells.find(cell => cell.id === shape.id), shape.grain) })),
  innerLines: profilePageLines(page.innerLines, mode),
  texts: page.texts.map(text => {
    const article = withTextInk(text.article, profilePageTextInk(page, text, mode));
    return article === text.article ? text : { ...text, article };
  }) });

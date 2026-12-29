import { relativeLuminance, contrast } from '../../ui/colorContrast.js';
import { isProfilePage } from './profilePage.js';
import { canvasColor, themeCanvasColor } from './scapeColors.js';

// Creation defaults only. On a page without a colour of its own plain ink still follows the theme, see profilePage.js.
export function compositionTextDefaults(composition, cellId, mode, documentId) {
  const cell = composition?.shapes.find(item => item.id === cellId);
  const rgb = hex => [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16));
  const environment = rgb(!isProfilePage(documentId) && canvasColor(composition) || themeCanvasColor(mode));
  const fill = cell ? rgb(cell.color) : environment, alpha = cell?.opacity ?? 0;
  const luminance = relativeLuminance(fill.map((channel, index) => channel * alpha + environment[index] * (1 - alpha)));
  return { visibility: 'PUBLIC', ...(composition?.font && { font: composition.font }), appearance: { background: null, compact: true, fontSize: 28,
    ...(!cellId && { padding: { top: 8, right: 8, bottom: 8, left: 8 } }),
    color: contrast(luminance, 0) > contrast(luminance, 1) ? '#000000' : '#ffffff' } };
}

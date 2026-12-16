import { createDefaultCanvasLayout, createTextPresentation } from '../publication/domain/canvasLayout.js';
import { createImagePresentation } from '../studio/image/imageModule.js';
import { createShapePresentation } from '../studio/shape/shapes.js';
import { artworkLayers, layerIds } from '../studio/saving/domain/artworkLayers.js';
import { canvasArea } from '../studio/saving/domain/canvasArea.js';
import { compositionPageDocument, compositionPageCount } from '../studio/composition/compositionPages.js';

// Saved content is the only input. Browsing never needs a camera, editor scope,
// module registry or a second persisted preview document.
// A scape of several pages is browsed by its first page.
export function compositionOverviewModel(saved) {
  const pages = Array.isArray(saved.cells) ? compositionPageCount(saved) : 1;
  const draft = Array.isArray(saved.pages) ? compositionPageDocument(saved, 0) : saved;
  const composition = Array.isArray(draft.cells) ? draft : null;
  const presentation = draft.canvas || createDefaultCanvasLayout();
  const area = canvasArea(presentation), artwork = new Map();
  const add = (id, layout, source) => layout.open && ({ id, frame: layout.frame, source });
  for (const [index, record] of (draft.shapes || []).entries()) {
    const layout = presentation.shapes?.find(item => item.id === record.id) || createShapePresentation(record.id, index);
    artwork.set(record.id, add(record.id, layout, { kind: 'shape', record }));
  }
  for (const [index, record] of (draft.imageModules || []).entries()) {
    const layout = presentation.imageModules?.find(item => item.id === record.id) || createImagePresentation(record.id, index);
    artwork.set(record.id, add(record.id, { ...layout, frame: { ...layout.position, width: record.width, height: record.height } },
      { kind: 'image', record, artwork: record.artwork, crop: record.artwork?.crop }));
  }
  for (const [index, record] of (draft.texts || []).entries()) {
    const layout = presentation.texts?.find(item => item.id === record.id) || createTextPresentation(record.id, index);
    artwork.set(record.id, add(record.id, layout, { kind: 'text', article: record.article }));
  }
  const items = layerIds(artworkLayers(draft)).map(id => artwork.get(id)).filter(Boolean);
  const counts = [[draft.imageModules?.length, 'image', 'images'], [draft.texts?.length, 'text', 'texts'],
    [draft.shapes?.length, 'shape', 'shapes']];
  if (composition?.cells.length) counts.unshift([composition.cells.length, 'cell', 'cells']);
  if (pages > 1) counts.unshift([pages, 'page', 'pages']);
  return { ...(composition && { composition }), area, items, contains: counts.filter(([count]) => count).map(([count, one, many]) => `${count} ${count === 1 ? one : many}`).join(' · ') || 'No content yet' };
}

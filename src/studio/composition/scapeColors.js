import { LANDING_ID } from '../saving/domain/compositionCollection.js';

// What a colour setting paints, the same in the Studio as for a visitor. Null
// means the interface's own colour.
export const canvasColor = scape => scape?.bentoColor || scape?.backgroundColor || null;

// Only the Profile page shows its page colour around the canvas. Any other scape
// hangs in the Gallery, so its colours never reach past the canvas.
export const isProfilePage = documentId => documentId === LANDING_ID;
export const surroundColor = (scape, documentId) => isProfilePage(documentId) ? scape?.backgroundColor || null : null;

export const themeCanvasColor = mode => mode === 'light' ? '#dedbd3' : '#171717';

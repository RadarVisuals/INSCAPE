// The one colour a maker gives a canvas, the same in the Studio as for a
// visitor; null is the interface's own colour. Around any canvas, the Profile
// page included, lies Inscape itself. `bentoColor` is only in older documents.
export const canvasColor = scape => scape?.bentoColor || scape?.backgroundColor || null;

export const themeCanvasColor = mode => mode === 'light' ? '#dedbd3' : '#171717';

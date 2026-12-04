import { COMPOSITION_LAYOUT_KEYS } from '../../studio/composition/compositionEditorDocument.js';
import { hasAllowedKeys } from '../../app/recordValidation.js';
import { MAX_COMPOSITIONS, assertCompositionName, assertCompositionIntroduction, assertThumbnailCrop } from '../../studio/saving/domain/compositionCollection.js';

// A published profile document holds the shared profile data once, plus a
// list of compositions. Each composition keeps its artwork in `content`.
// Readers combine the two into one flat "composition document" with
// compositionDocument(); validation and restoring work on that flat form.
export const COMPOSITION_CONTENT_KEYS = ['canvas', 'texts', 'imageModules', 'shapes', 'canvasGroups', 'cameraPoints', 'artworkLayers', ...COMPOSITION_LAYOUT_KEYS];
const DETAIL_KEYS = ['id', 'name', 'introduction', 'thumbnailCrop'];
const COMPOSITION_ID = /^composition:[A-Za-z0-9_-]{1,80}$/u;

export function compositionContent(flat) {
  return Object.fromEntries(COMPOSITION_CONTENT_KEYS.filter(key => Object.hasOwn(flat, key)).map(key => [key, structuredClone(flat[key])]));
}
export function compositionDetails(item) {
  return { id: item.id, name: item.name, introduction: item.introduction || '', thumbnailCrop: item.thumbnailCrop || null };
}
export function publishedCompositions(document) {
  return document.compositions.map(entry => ({ ...compositionDetails(entry), content: entry.content }));
}
// The shared profile data without the compositions, their artwork or the Writing articles.
export function sharedProfileFields(document) {
  return Object.fromEntries(Object.entries(document).filter(([key]) => !['compositions', 'articles'].includes(key) && !COMPOSITION_CONTENT_KEYS.includes(key)));
}
export function compositionDocument(document, entry) {
  return { ...sharedProfileFields(document), ...entry.content };
}
export function validatePublishedCompositions(document, validate, fail) {
  if (!Array.isArray(document.compositions) || document.compositions.length > MAX_COMPOSITIONS) {
    fail('compositions', 'invalid_compositions', `Publish at most ${MAX_COMPOSITIONS} compositions`); return;
  }
  const ids = new Set();
  for (const entry of document.compositions) {
    try {
      const { content, ...details } = entry || {};
      if (!hasAllowedKeys(details, DETAIL_KEYS) || !COMPOSITION_ID.test(details.id)) throw new Error('Invalid scape identity');
      assertCompositionName(details.name); assertCompositionIntroduction(details.introduction); assertThumbnailCrop(details.thumbnailCrop);
      if (ids.has(details.id)) throw new Error('Duplicate scape');
      ids.add(details.id);
      if (!content || typeof content !== 'object' || Array.isArray(content) || Object.keys(content).some(key => !COMPOSITION_CONTENT_KEYS.includes(key)))
        throw new Error('Invalid scape content');
      validate(compositionDocument(document, entry)).errors
        .forEach(error => fail(`compositions.${details.id}.${error.path}`, error.code, error.message));
    } catch (error) { fail('compositions', 'invalid_composition', error.message); }
  }
}

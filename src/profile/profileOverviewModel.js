import { publishedCompositions } from '../publication/domain/publishedCompositions.js';

// A deep link names one published text or image. It opens the composition
// that contains it.
export function resolvePublicCanvasTarget(document, target) {
  const moduleId = target?.moduleId;
  if (!moduleId) return null;
  const entry = publishedCompositions(document).find(({ content }) => content.texts?.some(text => text.id === moduleId)
    || content.imageModules?.some(image => image.id === moduleId));
  return entry ? { moduleId, compositionId: entry.id } : null;
}

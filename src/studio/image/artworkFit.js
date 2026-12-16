import { projectStudioTransform } from '../saving/studioTransform.js';
import { projectCroppedMediaRectangle } from '../../artwork/focus/focusCrop.js';
import { fitNativeMediaRectangle, alignContainedMediaRectangle } from '../../artwork/mediaRectangle.js';

// One SVG viewport owns projection and clipping, in canvas coordinates.
export const fittedRectangle = (projection, rectangle, alignment) => projection.crop
  ? alignContainedMediaRectangle(rectangle, projectCroppedMediaRectangle(rectangle, projection.dimensions, projection.crop), alignment)
  : fitNativeMediaRectangle(rectangle, projection.dimensions, alignment);
// Where the whole picture lies, after its rotation, for a crop shown in this rectangle.
export const artworkFittedRectangle = (artwork, rectangle, alignment, crop = artwork.crop) =>
  fittedRectangle(projectStudioTransform(artwork.transform, artwork.asset.media, crop), rectangle, alignment);

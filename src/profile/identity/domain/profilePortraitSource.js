import { selectProfilePortraitUrl } from './profileIdentity.js';
import { libraryPreviewUrl } from '../../../library/data/libraryImagePreview.js';

const WIDTHS = [128, 256, 512, 1024];

// A profile image is often one large upload. Shrunk by the browser it turns
// jagged, so the card asks the image service for a copy near its own size,
// as library work does. The original stays the fallback when that copy fails.
export function profilePortraitSource(candidates, fallback, pixels, failedUrls = []) {
  const original = selectProfilePortraitUrl(candidates, pixels, failedUrls) || (!failedUrls.includes(fallback) && fallback);
  if (!original) return null;
  // The square crop uses the shorter edge, so a wide image needs more width.
  const image = candidates?.find(item => item.url === original);
  const needed = Math.ceil(pixels * Math.max(1, image?.width && image?.height ? image.width / image.height : 1));
  const resized = libraryPreviewUrl(original, WIDTHS.find(width => width >= needed) || 1024);
  return resized && !failedUrls.includes(resized) ? resized : original;
}

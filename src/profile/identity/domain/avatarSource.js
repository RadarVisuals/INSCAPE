import { largestImageUrl, selectProfilePortraitUrl } from './profileIdentity.js';
import { libraryPreviewUrl } from '../../../library/data/libraryImagePreview.js';

const WIDTHS = [64, 128, 256, 512, 1024];

// A profile picture is drawn from its largest upload, resized by the image
// service to the pixels it covers on screen. The browser then never shrinks a
// large image itself, which is what turns it jagged. When the resized copy
// fails, the closest uploaded size is used as it is.
export function avatarSource(candidates = [], fallback, pixels, failedUrls = []) {
  const original = largestImageUrl(candidates, failedUrls) || (fallback && !failedUrls.includes(fallback) ? fallback : null);
  if (!original) return null;
  // The square crop uses the shorter edge, so a wide image needs more width.
  const image = candidates.find(item => item.url === original);
  const needed = Math.ceil(pixels * Math.max(1, image?.width && image?.height ? image.width / image.height : 1));
  const resized = libraryPreviewUrl(original, WIDTHS.find(width => width >= needed) || 1024);
  if (resized && resized !== original && !failedUrls.includes(resized)) return resized;
  return selectProfilePortraitUrl(candidates, pixels, failedUrls) || original;
}

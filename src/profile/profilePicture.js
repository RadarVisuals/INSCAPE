import { avatarSource } from './identity/domain/avatarSource.js';
import { useLivePicture } from '../artwork/livePictures.js';
import { picturePalette } from './founder/founderPalette.js';

// The profile picture as the moving backgrounds of a card use it: small,
// soft, and with the colours it is most about.

// Drawn this small (a power of two, so WebGL may mirror it at its edges): a
// blur by enlargement, soft without the cost of blurring every frame.
const SOURCE_PIXELS = 32;

// A picture chosen in Inscape replaces the Universal Profile's own picture.
export const inscapeAvatarUrl = model => model?.profile?.avatarProvenance?.startsWith('INSCAPE_') ? model.profile.avatarUrl : null;

// The maker's Inscape profile picture, or else their profile's own.
export function profilePictureUrl(model, identity) {
  const resolved = identity?.status === 'RESOLVED' ? identity.avatarUrl : null;
  const original = inscapeAvatarUrl(model) || resolved || model.officialProfile.avatarUrl;
  return original ? avatarSource([], original, 256) : null;
}

// The same as something an image can load: a picture on the blockchain is read
// first, and gives another address when it changes.
export const useProfilePictureUrl = (model, identity) => useLivePicture(profilePictureUrl(model, identity)).src;

// The picture, filling a small square as large as it goes, softened, a dark
// one brightened so its smoke is seen.
function smallPicture(image) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SOURCE_PIXELS;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const width = image.naturalWidth || SOURCE_PIXELS;
  const height = image.naturalHeight || SOURCE_PIXELS;
  const scale = Math.max(SOURCE_PIXELS / width, SOURCE_PIXELS / height);
  const drawnWidth = width * scale;
  const drawnHeight = height * scale;
  // A see-through picture lies on black, so its edges blur cleanly.
  context.fillStyle = '#000';
  context.fillRect(0, 0, SOURCE_PIXELS, SOURCE_PIXELS);
  context.filter = 'blur(1.2px) saturate(1.1)';
  context.drawImage(image, (SOURCE_PIXELS - drawnWidth) / 2, Math.min(0, (SOURCE_PIXELS - drawnHeight) * .32),
    drawnWidth, drawnHeight);
  context.filter = 'none';
  brighten(context);
  return canvas;
}

function brighten(context) {
  const picture = context.getImageData(0, 0, SOURCE_PIXELS, SOURCE_PIXELS);
  const pixels = picture.data;
  const levels = [];
  for (let index = 0; index < pixels.length; index += 4) {
    levels.push(Math.max(pixels[index], pixels[index + 1], pixels[index + 2]));
  }
  levels.sort((a, b) => a - b);
  const gain = Math.min(1.8, 200 / (levels[Math.floor(levels.length * .985)] || 1));
  if (gain <= 1.05) return;
  for (let index = 0; index < pixels.length; index += 4) {
    for (let channel = 0; channel < 3; channel += 1) pixels[index + channel] *= gain;
  }
  context.putImageData(picture, 0, 0);
}

// The small picture and its colours. Reading fails for a picture from
// another site without permission: then no picture, and silver.
function pictureOf(image) {
  const canvas = smallPicture(image);
  const pixels = canvas.getContext('2d').getImageData(0, 0, SOURCE_PIXELS, SOURCE_PIXELS).data;
  return { canvas, palette: picturePalette(pixels) };
}

export const NO_PICTURE = { canvas: null, palette: picturePalette([]) };
// Pictures already read in this page, so a card shown again (from the
// studio to the preview, say) starts in its colours at once.
export const readPictures = new Map();

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = url;
  });
}

// The picture at url, read once. Without one, or when it cannot be read:
// no picture, and silver.
export async function readPicture(url) {
  if (!url) return NO_PICTURE;
  if (readPictures.has(url)) return readPictures.get(url);
  try {
    const picture = pictureOf(await loadImage(url));
    readPictures.set(url, picture);
    return picture;
  } catch {
    return NO_PICTURE;
  }
}

// Fit artwork inside a frame without cropping, aligned as the cell asks.
export function fitNativeMediaRectangle(rectangle, media, alignment) {
  if (!rectangle
    || !Number.isFinite(rectangle.left) || !Number.isFinite(rectangle.top)
    || !Number.isFinite(rectangle.width) || rectangle.width <= 0
    || !Number.isFinite(rectangle.height) || rectangle.height <= 0
    || !media
    || !Number.isFinite(media.width) || media.width <= 0
    || !Number.isFinite(media.height) || media.height <= 0) {
    throw new TypeError('Native media fitting requires positive placement and media dimensions');
  }
  const scale = Math.min(rectangle.width / media.width, rectangle.height / media.height);
  const width = media.width * scale;
  const height = media.height * scale;
  return alignContainedMediaRectangle(rectangle, { left: rectangle.left, top: rectangle.top, width, height }, alignment);
}

// The part of a frame that lies on the canvas, measured from the frame itself.
// Without any overlap the whole frame counts.
export function visibleFramePart(frame, canvas) {
  const left = Math.max(0, canvas.left - frame.left), top = Math.max(0, canvas.top - frame.top);
  const width = Math.min(frame.width, canvas.left + canvas.width - frame.left) - left;
  const height = Math.min(frame.height, canvas.top + canvas.height - frame.top) - top;
  return width > 0 && height > 0 ? { left, top, width, height } : { left: 0, top: 0, width: frame.width, height: frame.height };
}

// Only position letterboxed axes. Overflowing axes keep their authored crop.
export function alignContainedMediaRectangle(frame, image, alignment) {
  return { ...image,
    left: image.width <= frame.width ? frame.left + (frame.width - image.width) * ({ left: 0, right: 1 }[alignment?.alignX] ?? .5) : image.left,
    top: image.height <= frame.height ? frame.top + (frame.height - image.height) * ({ top: 0, bottom: 1 }[alignment?.alignY] ?? .5) : image.top };
}

// Some NFT metadata declares a size that doesn't match the file (or ignores a
// photo's rotation). The decoded file decides the shape, so it is never stretched.
export function mediaWithDecodedShape(media, decoded) {
  if (!decoded?.width || !decoded?.height || !(media?.width > 0) || !(media?.height > 0)) return media;
  const declared = media.width / media.height;
  const actual = decoded.width / decoded.height;
  if (Math.abs(declared - actual) / actual < 0.02) return media;
  return { ...media, height: Math.round(media.width / actual) };
}

import { libraryPreviewUrl } from '../library/data/libraryImagePreview.js';

const sampled = new Map();

// The cell nearest the visitor that shows a work: the lowest depth, then the largest.
export function frontWork(document) {
  const frameOf = cell => document.canvas.shapes?.find(item => item.id === cell.id)?.frame;
  const shown = document.cells.map(cell => ({ cell, frame: frameOf(cell),
    image: document.imageModules.find(item => cell.members.includes(item.id) && item.artwork) }))
    .filter(item => item.frame);
  shown.sort((a, b) => Boolean(b.image) - Boolean(a.image) || (a.cell.depth || 0) - (b.cell.depth || 0)
    || b.frame.width * b.frame.height - a.frame.width * a.frame.height);
  const front = shown[0];
  if (!front) return null;
  const shape = document.shapes.find(item => item.id === front.cell.id);
  return { url: front.image ? libraryPreviewUrl(front.image.artwork.asset.media.url, 64) : null, fallback: shape?.color || null };
}

// The strongest colour of a small copy of the picture: bright, saturated
// pixels count most. A picture its server will not share falls back.
export function dominantColour(url) {
  if (!url) return Promise.resolve(null);
  if (!sampled.has(url)) sampled.set(url, new Promise(resolve => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    image.onload = () => {
      try {
        const canvas = globalThis.document.createElement('canvas'), size = 24;
        canvas.width = size; canvas.height = size;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        context.drawImage(image, 0, 0, size, size);
        const { data } = context.getImageData(0, 0, size, size);
        let red = 0, green = 0, blue = 0, total = 0;
        for (let i = 0; i < data.length; i += 4) {
          const max = Math.max(data[i], data[i + 1], data[i + 2]), min = Math.min(data[i], data[i + 1], data[i + 2]);
          const weight = (max - min + 8) * (max / 255) * (data[i + 3] / 255);
          red += data[i] * weight; green += data[i + 1] * weight; blue += data[i + 2] * weight; total += weight;
        }
        const hex = value => Math.round(value / total).toString(16).padStart(2, '0');
        resolve(total > 0 ? `#${hex(red)}${hex(green)}${hex(blue)}` : null);
      } catch { resolve(null); }
    };
    image.onerror = () => resolve(null);
    image.src = url;
  }));
  return sampled.get(url);
}

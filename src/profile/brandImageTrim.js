import { useEffect, useState } from 'react';

const SAMPLE = 256;
const VISIBLE_ALPHA = 8;

// The box around a picture's visible pixels, as an inset in percent of each
// side. A logo saved with empty transparent room around it would otherwise
// sit off the line the text under it starts on. Null when there is nothing
// to trim.
export function transparentInset({ data, width, height }) {
  let top = height, left = width, bottom = -1, right = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] < VISIBLE_ALPHA) continue;
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      left = Math.min(left, x);
      right = Math.max(right, x);
    }
  }
  if (bottom < 0) return null;
  const inset = [top / height, (width - 1 - right) / width, (height - 1 - bottom) / height, left / width];
  if (inset.every(value => value < 0.01)) return null;
  return inset.map(value => `${(value * 100).toFixed(2)}%`).join(' ');
}

function measureInset(url) {
  return new Promise(resolve => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onerror = () => resolve(null);
    image.onload = () => {
      try {
        const scale = Math.min(1, SAMPLE / Math.max(image.naturalWidth, image.naturalHeight, 1));
        const width = Math.max(1, Math.round(image.naturalWidth * scale));
        const height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d');
        context.drawImage(image, 0, 0, width, height);
        resolve(transparentInset(context.getImageData(0, 0, width, height)));
      } catch {
        // A picture served without CORS cannot be read; it shows untrimmed.
        resolve(null);
      }
    };
    image.src = url;
  });
}

const measured = new Map();

// Trims the transparent room around a maker's logo or wordmark, where the
// browser supports object-view-box. Elsewhere the picture shows as saved.
export function useTransparentInset(url) {
  const [inset, setInset] = useState(() => measured.get(url) ?? null);
  useEffect(() => {
    if (!url || typeof CSS === 'undefined' || !CSS.supports('object-view-box', 'inset(0%)')) return undefined;
    let current = true;
    if (!measured.has(url)) measured.set(url, measureInset(url));
    Promise.resolve(measured.get(url)).then(value => { if (current) setInset(value); });
    return () => { current = false; };
  }, [url]);
  return inset;
}

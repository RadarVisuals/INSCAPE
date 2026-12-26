import { useEffect, useState } from 'react';
import { useLivePicture } from '../artwork/livePictures.js';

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

// Whether a picture is light on a see-through ground, as a white logo is: it
// needs something dark behind it to be seen.
export function isLightOnNothing({ data }) {
  let light = 0, visible = 0;
  for (let index = 0; index < data.length; index += 4) {
    if (data[index + 3] < 128) continue;
    visible += 1;
    light += (data[index] * .2126 + data[index + 1] * .7152 + data[index + 2] * .0722) / 255;
  }
  return visible > 0 && visible < data.length / 4 && light / visible > .6;
}

const UNREAD = { inset: null, light: false };

function measurePicture(url) {
  return new Promise(resolve => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onerror = () => resolve(UNREAD);
    image.onload = () => {
      try {
        const scale = Math.min(1, SAMPLE / Math.max(image.naturalWidth, image.naturalHeight, 1));
        const width = Math.max(1, Math.round(image.naturalWidth * scale));
        const height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d');
        context.drawImage(image, 0, 0, width, height);
        const pixels = context.getImageData(0, 0, width, height);
        resolve({ inset: transparentInset(pixels), light: isLightOnNothing(pixels) });
      } catch {
        // A picture served without CORS cannot be read; it shows untrimmed.
        resolve(UNREAD);
      }
    };
    image.src = url;
  });
}

const measured = new Map();

function useMeasuredPicture(address) {
  const { src: url } = useLivePicture(address);
  const [picture, setPicture] = useState(UNREAD);
  useEffect(() => {
    if (!url) {
      setPicture(UNREAD);
      return undefined;
    }
    let current = true;
    if (!measured.has(url)) measured.set(url, measurePicture(url));
    measured.get(url).then(value => { if (current) setPicture(value); });
    return () => { current = false; };
  }, [url]);
  return picture;
}

export const useLightPicture = url => useMeasuredPicture(url).light;

// Trims the transparent room around a maker's logo or wordmark, where the
// browser supports object-view-box. Elsewhere the picture shows as saved.
export function useTransparentInset(url) {
  const { inset } = useMeasuredPicture(url);
  return typeof CSS !== 'undefined' && CSS.supports('object-view-box', 'inset(0%)') ? inset : null;
}

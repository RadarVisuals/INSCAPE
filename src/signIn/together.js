import { useEffect, useState } from 'react';

// How long a screen may wait to show itself whole. After that it shows what it has.
export const MOST_MS = 1500;

const FONT = /^\d+ \d+px /u;
const MASK = 'mask ';
const coming = new Map();
const here = new Set();
// Kept, so that the browser does not have to fetch or decode them again.
const pictures = [];

// A stylesheet asks for a mask in another way than for other pictures. Asked for in
// the same way here, both share one download.
export const asMask = src => `${MASK}${src}`;

function fetchPicture(part) {
  const picture = new Image();
  const mask = part.startsWith(MASK);
  if (mask) picture.crossOrigin = 'anonymous';
  picture.src = mask ? part.slice(MASK.length) : part;
  pictures.push(picture);
  return picture.decode();
}

// A part is a picture's address, asMask(address) for a mask, or a font as
// `400 16px "Name"`. One that does not come counts as arrived: a screen never waits
// for something that is not there.
export function whenHere(parts, { load = part => (FONT.test(part) ? document.fonts.load(part) : fetchPicture(part)) } = {}) {
  return Promise.all(parts.map(part => {
    if (!coming.has(part)) {
      coming.set(part, Promise.resolve().then(() => load(part)).catch(() => {}).then(() => { here.add(part); }));
    }
    return coming.get(part);
  }));
}

export const areHere = parts => parts.every(part => here.has(part));

// True once all parts are here, or once `most` has passed. Without a `most` it waits on.
export function useTogether(parts, most = MOST_MS) {
  const [shown, setShown] = useState(() => areHere(parts));
  useEffect(() => {
    if (shown) return undefined;
    let left = false;
    const show = () => { if (!left) setShown(true); };
    const timer = most ? setTimeout(show, most) : 0;
    void whenHere(parts).then(show);
    return () => { left = true; clearTimeout(timer); };
  }, [most, parts, shown]);
  return shown;
}

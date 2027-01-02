// The grain over signing in: one tile of chance, in which no point knows its neighbours,
// so that no pattern shows. It is made once in the browser and handed to the styles
// (startveil.css, signInFrame.js), also those inside LUKSO's modal.
const SIDE = 1024;
const MOST_RANDOM_BYTES = 65536;
let laid = null;

// Every point the mean of two random values: mostly middle grey, seldom light or dark.
export function grainPixels(side = SIDE, random = part => crypto.getRandomValues(part)) {
  const chance = new Uint8Array(side * side * 2);
  for (let i = 0; i < chance.length; i += MOST_RANDOM_BYTES) random(chance.subarray(i, i + MOST_RANDOM_BYTES));
  const pixels = new Uint8ClampedArray(side * side * 4);
  for (let i = 0; i < side * side; i += 1) {
    const grey = (chance[i * 2] + chance[i * 2 + 1]) >> 1;
    pixels.fill(grey, i * 4, i * 4 + 3);
    pixels[i * 4 + 3] = 255;
  }
  return pixels;
}

// One point of the tile on one point of the screen, also after zooming or on another screen.
function fit() {
  document.documentElement.style.setProperty('--sign-in-grain-size', `${SIDE / devicePixelRatio}px`);
  matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener('change', fit, { once: true });
}

async function lay() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIDE;
  canvas.getContext('2d').putImageData(new ImageData(grainPixels(), SIDE, SIDE), 0, 0);
  const tile = await new Promise(resolve => canvas.toBlob(resolve));
  if (!tile) return;
  fit();
  document.documentElement.style.setProperty('--sign-in-grain', `url("${URL.createObjectURL(tile)}")`);
}

export const layGrain = () => (laid ??= lay().catch(error => console.warn('There is no grain:', error)));

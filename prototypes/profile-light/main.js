import { createRelight } from './relight.js';

const stage = document.querySelector('#stage');
let banner = document.querySelector('#banner');
const canvas = stage.querySelector('canvas');
const source = document.querySelector('#source');
const fileInput = document.querySelector('#file');
const angle = document.querySelector('#angle');
const original = document.querySelector('[value="original"]');
const light = document.querySelector('[value="light"]');
const status = document.querySelector('#status');
const sampleUrl = banner.src;
const motion = matchMedia('(prefers-reduced-motion: reduce)');
let renderer;
let currentImage;
let surfaceReady = false;
let frame = 0;
let x = Number(angle.value) / 100;
let y = 0.24;
let request;
let activeSource = 'sample';
let fileUrl;
let liveUrl;

if (motion.matches) original.checked = true;

function schedule() {
  if (frame || !surfaceReady || !light.checked || document.hidden) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    if (!surfaceReady || !light.checked || document.hidden) return;
    renderer.draw(stage.clientWidth, stage.clientHeight, x, y);
    canvas.hidden = false;
  });
}

function syncFinish() {
  angle.disabled = !surfaceReady || !light.checked;
  canvas.hidden = !light.checked || !surfaceReady;
  schedule();
}

function showOriginal(message) {
  surfaceReady = false;
  original.checked = true;
  light.disabled = true;
  status.textContent = message;
  syncFinish();
}

function prepareSurface() {
  try {
    renderer ??= createRelight(canvas);
    renderer.setImage(currentImage, activeSource === 'sample' ? 1 : 0.5);
    light.disabled = false;
    surfaceReady = true;
    status.textContent = '';
    syncFinish();
  } catch (error) { showOriginal(error.message); }
}

async function changeBanner(kind, file) {
  request?.abort();
  if (kind === 'file' && !file) {
    status.textContent = '';
    return;
  }
  const controller = new AbortController();
  request = controller;
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(18000)]);
  const freshFile = kind === 'file' ? URL.createObjectURL(file) : undefined;
  let url = freshFile || sampleUrl;
  status.textContent = kind === 'up' ? 'Loading Nomad’s banner…' : '';
  try {
    if (kind === 'up') {
      if (!liveUrl) {
        const { resolveProfileBanner } = await import('../profile-banner.js');
        const result = await resolveProfileBanner('0x001048331cd14cef40dd5da644a738e7324fe691', stage.clientWidth * devicePixelRatio, signal);
        signal.throwIfAborted();
        liveUrl = result.banner;
      }
      url = liveUrl;
    }
    const image = url === banner.src ? banner : new Image();
    if (image !== banner) {
      image.crossOrigin = 'anonymous';
      image.src = url;
    }
    let readable = true;
    try { await image.decode(); }
    catch {
      signal.throwIfAborted();
      if (kind !== 'up') throw new Error('This image could not be opened.');
      // Some gateways allow the browser to display a banner but disallow pixel reads.
      image.removeAttribute('crossorigin');
      image.src = url;
      await image.decode();
      readable = false;
    }
    signal.throwIfAborted();
    if (fileUrl) URL.revokeObjectURL(fileUrl);
    fileUrl = freshFile;
    activeSource = kind;
    if (kind === 'file') {
      let option = source.querySelector('[value="file"]');
      if (!option) { option = new Option('', 'file'); source.add(option); }
      option.textContent = file.name;
    } else source.querySelector('[value="file"]')?.remove();
    source.value = kind;
    if (image !== banner) {
      image.id = 'banner';
      banner.replaceWith(image);
      banner = image;
    }
    banner.alt = kind === 'up' ? 'Nomad’s Universal Profile banner' : kind === 'sample' ? 'Sample illustrated landscape' : file.name;
    stage.toggleAttribute('data-sample', kind === 'sample');
    canvas.hidden = true;
    status.textContent = '';
    currentImage = readable ? image : undefined;
    if (!readable) { showOriginal('This gateway allows display only. Open the image file to try the light.'); return; }
    surfaceReady = false;
    light.disabled = false;
    if (light.checked) prepareSurface();
    else syncFinish();
  } catch (error) {
    if (freshFile) URL.revokeObjectURL(freshFile);
    if (controller.signal.aborted) return;
    source.value = activeSource;
    status.textContent = (signal.aborted ? 'The banner request timed out.' : error.message) + ' Still showing the current image.';
  }
}

source.addEventListener('change', () => changeBanner(source.value));
fileInput.addEventListener('change', () => {
  const file = fileInput.files[0];
  if (file) changeBanner('file', file);
  fileInput.value = '';
});
document.querySelector('fieldset').addEventListener('change', () => {
  if (light.checked && currentImage && !surfaceReady) prepareSurface();
  else syncFinish();
});
angle.addEventListener('input', () => { x = Number(angle.value) / 100; y = 0.24; schedule(); });
stage.addEventListener('pointermove', event => {
  if (motion.matches || angle.disabled || event.pointerType === 'touch') return;
  const rect = stage.getBoundingClientRect();
  x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
  y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
  angle.value = String(Math.round(100 * x));
  schedule();
});
motion.addEventListener('change', () => { if (motion.matches) { original.checked = true; syncFinish(); } });
canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  showOriginal('Graphics paused. Showing the original banner.');
});
canvas.addEventListener('webglcontextrestored', () => {
  renderer = undefined;
  if (currentImage) {
    light.disabled = false;
    status.textContent = '';
  }
});
new ResizeObserver(schedule).observe(stage);
document.addEventListener('visibilitychange', schedule);
changeBanner('sample');

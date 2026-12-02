import { decodeImage, resolveProfileBanner } from '../profile-banner.js';

const card = document.querySelector('#card');
const slider = document.querySelector('#tilt');
const source = document.querySelector('#source');
const status = document.querySelector('#status');
const portrait = document.querySelector('#portrait');
const banners = document.querySelectorAll('.banner');
const finishes = document.querySelector('fieldset');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const nomad = '0x001048331cd14cef40dd5da644a738e7324fe691';
const sample = { name: 'nomad', portrait: portrait.src, banner: banners[0].src };
let manualTilt = 0;
let request;
let loadedProfile;

function paintTilt(percent) {
  const angle = percent / 100;
  slider.value = String(percent);
  card.style.setProperty('--back-shift', `${-angle * 1.6}px`);
  card.style.setProperty('--front-shift', `${angle * 3.2}px`);
  card.style.setProperty('--facet', String(Math.abs(angle) * .85));
  card.style.setProperty('--light', `${50 - angle * 45}%`);
}

function selectFinish() {
  const foil = finishes.querySelector(':checked').value === 'foil';
  card.classList.toggle('foil', foil);
  slider.disabled = !foil;
  paintTilt(manualTilt);
}
if (reducedMotion.matches) finishes.querySelector('[value="still"]').checked = true;
selectFinish();
finishes.addEventListener('change', selectFinish);
slider.addEventListener('input', () => {
  manualTilt = Number(slider.value);
  paintTilt(manualTilt);
});
card.addEventListener('pointermove', event => {
  if (slider.disabled || reducedMotion.matches || event.pointerType === 'touch') return;
  const bounds = card.getBoundingClientRect();
  paintTilt(Math.round(Math.min(1, Math.max(-1, (event.clientX - bounds.left) / bounds.width * 2 - 1)) * 100));
});
card.addEventListener('pointerleave', () => paintTilt(manualTilt));

function display(data, kind) {
  for (const layer of banners) layer.src = data.banner;
  portrait.hidden = !data.portrait;
  if (data.portrait) portrait.src = data.portrait;
  else portrait.removeAttribute('src');
  document.querySelector('#name').textContent = data.name;
  card.dataset.source = kind;
  paintTilt(manualTilt);
}

async function loadProfile(signal) {
  const { profile, banner } = await resolveProfileBanner(nomad, card.clientWidth * devicePixelRatio, signal);
  const { selectProfilePortraitUrl } = await import('../../src/profileIdentity/domain/profileIdentity.js');
  const url = selectProfilePortraitUrl(profile.profileImageCandidates, 60 * devicePixelRatio);
  const face = url ? await decodeImage(url, signal).catch(() => null) : null;
  signal.throwIfAborted();
  return { name: profile.name || 'Nomad', portrait: face, banner };
}

source.addEventListener('change', async () => {
  request?.abort();
  status.textContent = '';
  if (source.value === 'sample') { display(sample, 'sample'); return; }
  if (loadedProfile) { display(loadedProfile, 'up'); return; }
  const controller = new AbortController();
  request = controller;
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(18000)]);
  status.textContent = 'Loading Nomad’s UP banner…';
  try {
    const data = await loadProfile(signal);
    signal.throwIfAborted();
    loadedProfile = data;
    display(data, 'up');
    status.textContent = '';
  } catch (error) {
    if (controller.signal.aborted) return;
    source.value = 'sample';
    display(sample, 'sample');
    status.textContent = (signal.aborted ? 'The UP request timed out.' : error.message) + ' Showing the sample landscape.';
  }
});

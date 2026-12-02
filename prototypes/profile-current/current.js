import { createFlow } from './flow.js';
import { createFlutter } from './flutter.js';
import { readImage, readProfileSources, samplePalette } from './palette.js';

const byId = id => document.getElementById(id);
const card = document.querySelector('.card');
const canvas = card.querySelector('canvas');
const art = card.querySelector('.art');
const film = card.querySelector('.film-grain');
const flutter = createFlutter(byId('edge-wave'));
let portrait = card.querySelector('.art img');
const sliders = [...byId('tuning').querySelectorAll('input')];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const settings = {};
const storeKey = 'profile-current.flow.v1';
try {
  const saved = JSON.parse(localStorage.getItem(storeKey));
  for (const input of sliders) if (Number.isFinite(saved?.[input.id])) input.value = saved[input.id];
} catch { /* The controls also work without storage. */ }

const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
let pipeline, frame = 0, last = null, next = 0, phase = 2.8, aspect = 2;
let visible = false, playing = !reduced.matches;
const interval = 1000 / 30;
const colors = {avatar: null, banner: null};
const neutral = {primary: [.36,.38,.38], accent: [.49,.51,.51]};
const names = {avatar: 'Study portrait', banner: 'Sample landscape'};
let lookup = true;
const fileVersion = { avatar: 0, banner: 0 };
const localImage = new Set();
const mix = (a,b,t) => a.map((v,i) => v + (b[i]-v)*t);
const cssColor = rgb => 'rgb(' + rgb.map(c => Math.round(255*Math.min(1,c))).join(' ') + ')';

function draw() {
  pipeline?.draw(phase, settings, aspect);
  if (!canvas.parentElement.classList.contains('solo')) {
    flutter(portrait, phase, pipeline && !reduced.matches ? settings.flutter : 0);
  }
}
function paintPalette() {
  const a = colors.avatar || colors.banner || neutral, b = colors.banner || a;
  const m = settings.palette / 100;
  const ground = mix(a.primary, b.primary, m);
  const crest = mix(a.accent, b.accent, m);
  pipeline?.palette(a, b, m);
  card.style.setProperty('--rim-color', cssColor(mix(mix(ground, crest, .60), [1,1,1], .23)));
  card.style.setProperty('--static-crest', cssColor(crest.map(v => v*.65)));
  card.style.setProperty('--static-base', cssColor(ground.map(v => v*.14+.014)));
}
function renderSource() {
  const parts = ['avatar','banner'].filter(role => colors[role]).map(role => names[role]);
  byId('source').textContent = (parts.join(' + ') || 'Preparing palette') + (lookup ? ' · checking profile images…' : '');
}
function install(role, result, name) {
  colors[role] = result.colors;
  names[role] = name;
  if (role === 'avatar' && result.image && portrait !== result.image) {
    result.image.alt = 'Profile avatar';
    portrait.replaceWith(result.image);
    portrait = result.image;
  }
  paintPalette(); draw(); renderSource();
}
async function loadColors() {
  // Show a working study immediately while the profile repository resolves.
  const sampleSources = [
    portrait.decode().then(() => {
      if (!localImage.has('avatar')) install('avatar', {colors: samplePalette(portrait)}, 'Study portrait');
    }),
    readImage('./sample-landscape.webp').then(result => {
      if (!localImage.has('banner')) install('banner', result, 'Sample landscape');
    }),
  ];
  await Promise.allSettled(sampleSources);
  try {
    await readProfileSources('0x001048331cd14cef40dd5da644a738e7324fe691', AbortSignal.timeout(11000),
      (role,result) => {
        if (localImage.has(role)) return;
        install(role, result, role === 'avatar' ? 'Profile avatar' : 'Profile banner');
      });
  } catch { /* The source line always names the images actually sampled. */ }
  lookup = false;
  renderSource();
}
document.querySelector('footer').addEventListener('change', async event => {
  const role = event.target.dataset.role;
  const file = event.target.files[0];
  if (!file) return;
  const version = ++fileVersion[role];
  const url = URL.createObjectURL(file);
  try {
    const result = await readImage(url);
    if (version === fileVersion[role]) {
      localImage.add(role);
      install(role, result, file.name);
      byId('feedback').textContent = '';
    }
  } catch { if (version === fileVersion[role]) byId('feedback').textContent = 'Could not read that image. Choose another file.'; }
  finally { URL.revokeObjectURL(url); }
});

function tick(now) {
  if (now >= next - 0.6) {
    if (last !== null) phase += Math.min(.12,(now-last)/1000) * settings.speed / 35;
    draw();
    last = now;
    next += interval;
    if (next <= now) next = now + interval;
  }
  frame = requestAnimationFrame(tick);
}
function syncPlayback() {
  cancelAnimationFrame(frame);
  last = null;
  next = performance.now();
  byId('playback').hidden = !pipeline;
  byId('playback').textContent = playing ? 'Pause motion' : 'Play motion';
  if (pipeline && visible && playing && settings.speed && !document.hidden) frame = requestAnimationFrame(tick);
}

function resize() {
  film.style.setProperty('--grain-tile', (128/devicePixelRatio)+'px');
  if (!pipeline) return;
  const {width,height} = canvas.getBoundingClientRect();
  if (!width || !height) return;
  aspect = width/height;
  const scale = Math.min(1,640/Math.max(width,height));
  const w = Math.round(width*scale), h = Math.round(height*scale);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  gl.viewport(0,0,w,h); draw();
}
function initialize() {
  try { pipeline = gl && createFlow(gl); } catch { pipeline = null; }
  canvas.classList.toggle('ready',Boolean(pipeline));
  for (const id of ['wander','curl','speed','softness','smoke','texture']) byId(id).disabled = !pipeline;
  byId('flutter').disabled = !pipeline || reduced.matches;
  if (!pipeline) byId('feedback').textContent = 'Showing a still palette.';
  else byId('feedback').textContent = '';
  paintPalette(); resize(); syncPlayback();
}
function readSettings() {
  for (const input of sliders) {
    const v = settings[input.id] = input.valueAsNumber;
    let label = v + '%';
    if (input.id === 'wander') label = v + '% wander';
    if (input.id === 'palette') label = (100-v) + '% avatar / ' + v + '% banner';
    input.parentElement.querySelector('output').value = label;
    input.setAttribute('aria-valuetext', label);
  }
  card.style.setProperty('--rim-power', String(settings.rim / 100));
  film.style.opacity = String(settings.grain / 100);
  const d = settings.depth/100;
  art.style.setProperty('--cast-shadow', d
    ? 'drop-shadow('+4*d+'px '+16*d+'px '+14*d+'px rgb(3 5 7 / '+(.27+.5*d)+'))'
    : 'none');
}
function changeSettings(id) {
  readSettings();
  if (!id || id === 'palette') paintPalette();
  if (!id || id === 'speed') syncPlayback();
  if (!id || id === 'depth') restPointer();
  if (!['rim','depth','grain'].includes(id)) draw();
}
function save() { try { localStorage.setItem(storeKey, JSON.stringify(settings)); } catch {} }
byId('tuning').addEventListener('input', event => changeSettings(event.target.id));
byId('tuning').addEventListener('change', save);
byId('reset').addEventListener('click', () => {
  for (const input of sliders) input.value = input.defaultValue;
  changeSettings(); save();
});
byId('copy').addEventListener('click', async () => {
  const text = sliders.map(input => input.parentElement.firstChild.textContent.trim() + ' ' + input.getAttribute('aria-valuetext')).join(' · ');
  try { await navigator.clipboard.writeText(text); byId('feedback').textContent = 'Settings copied.'; }
  catch { byId('feedback').textContent = text; }
});
byId('solo').addEventListener('click', event => {
  const solo = canvas.parentElement.classList.toggle('solo');
  if (!solo) draw();
  event.currentTarget.textContent = solo ? 'View card' : 'View flow';
  event.currentTarget.setAttribute('aria-pressed',String(solo));
});
byId('playback').addEventListener('click', () => { playing = !playing; syncPlayback(); });

const highlight = card.querySelector('.rim i');
let pointerFrame = 0, pointerX = 0, pointerY = 0, bounds;
function positionLayers() {
  pointerFrame = 0;
  bounds ??= card.getBoundingClientRect();
  const x = (pointerX-bounds.left)/bounds.width-.5, y = (pointerY-bounds.top)/bounds.height-.5;
  const depth = settings.depth/100;
  if (depth) art.style.translate = (x*14*depth).toFixed(2)+'px '+((y+.5)*5*depth).toFixed(2)+'px';
  const edge = Math.max(Math.abs(x),Math.abs(y));
  if (!settings.rim || edge < .035) return;
  const left = (.13+.5*x/edge)*bounds.width;
  const top = (.5+.5*y/edge)*bounds.height;
  highlight.style.transform = 'translate3d('+left.toFixed(1)+'px,'+top.toFixed(1)+'px,0)';
}
function restPointer() {
  cancelAnimationFrame(pointerFrame); pointerFrame = 0; bounds = null;
  highlight.style.removeProperty('transform');
  art.style.removeProperty('translate');
}
card.addEventListener('pointerenter', () => { bounds = card.getBoundingClientRect(); });
card.addEventListener('pointermove', event => {
  if ((!settings.rim && !settings.depth) || reduced.matches || event.pointerType === 'touch') return;
  pointerX = event.clientX; pointerY = event.clientY;
  if (!pointerFrame) pointerFrame = requestAnimationFrame(positionLayers);
});
card.addEventListener('pointerleave', restPointer);
card.addEventListener('pointercancel', restPointer);
window.addEventListener('scroll', () => { bounds = null; }, {passive:true});
reduced.addEventListener('change', () => {
  playing = !reduced.matches;
  byId('flutter').disabled = !pipeline || reduced.matches;
  restPointer(); draw(); syncPlayback();
});
document.addEventListener('visibilitychange', syncPlayback);
canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  pipeline = null;
  canvas.classList.remove('ready');
  byId('feedback').textContent = 'Showing a still palette.';
  for (const id of ['wander','curl','speed','softness','smoke','texture','flutter']) byId(id).disabled = true;
  flutter(portrait,phase,0);
  syncPlayback();
});
canvas.addEventListener('webglcontextrestored', initialize);
new ResizeObserver(() => { bounds = null; resize(); }).observe(canvas);
new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; syncPlayback(); }).observe(canvas);
readSettings(); initialize(); renderSource(); loadColors();


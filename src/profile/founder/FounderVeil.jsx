import { useEffect, useRef, useState } from 'react';
import { avatarSource } from '../identity/domain/avatarSource.js';
import { inscapeAvatarUrl } from '../ProfileCardContent.jsx';
import { picturePalette } from './founderPalette.js';

// The picture is drawn this small (a power of two, so WebGL may mirror it
// at its edges) before it is smoothed out: a blur by enlargement, soft
// without the cost of blurring every frame.
const SOURCE_PIXELS = 32;

const VERTEX = `attribute vec2 corner;
varying vec2 place;
void main() { place = corner * .5 + .5; gl_Position = vec4(corner, 0., 1.); }`;

// Smoke: the picture is pulled along a slowly turning flow of noise, warped
// by its own warp, so its colours curl and fold into each other. Toward the
// card's rounded edge its colours grow stronger and leak into a rim of the
// picture's own two colours, brightest on the side the pointer is on. A
// whisper of grain keeps the soft gradients from banding.
const FRAGMENT = `precision highp float;
varying vec2 place;
uniform sampler2D picture;
uniform float time;
uniform vec2 aspect;
uniform vec2 lean;
uniform vec2 size;
uniform vec4 frame;
uniform float radius;
uniform vec4 outer;
uniform float outerRadius;
uniform float density;
uniform vec3 accent;
uniform vec3 second;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), u.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), u.x), u.y);
}
float fbm(vec2 p) {
  float sum = 0., weight = .5;
  mat2 turn = mat2(.8, .6, -.6, .8);
  for (int octave = 0; octave < 3; octave++) { sum += weight * noise(p); p = turn * p * 2.02; weight *= .5; }
  return sum;
}
vec2 rotate(vec2 p, float angle) { float c = cos(angle), s = sin(angle); return mat2(c, -s, s, c) * p; }
// Distance to a rounded box's edge: negative inside.
float roundedBox(vec2 p, vec2 extent, float corner) {
  vec2 q = abs(p) - extent + corner;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - corner;
}
void main() {
  vec2 p = (place - .5) * aspect;
  float t = time;
  // The middle turns a little against the outside, so the picture slowly
  // folds into itself instead of spinning as a whole. Only large, soft
  // shapes and slow time: smoke drifting, never boiling.
  float twist = (1. - smoothstep(0., 1., length(p))) * (.45 * sin(t * .06 + 1.3) + .25 * sin(t * .037));
  p = rotate(p, .12 * sin(t * .025) + twist);
  vec2 q = vec2(fbm(p * .9 + vec2(0., t * .035)), fbm(p * .9 + vec2(5.2, 1.3) - t * .03));
  vec2 r = vec2(fbm(p * .9 + 2.2 * q + vec2(1.7, 9.2) + t * .045), fbm(p * .9 + 2.2 * q + vec2(8.3, 2.8) - t * .04));
  // Pulled apart: stretched along a slowly turning axis, and torn wider
  // where the flow runs strongest.
  vec2 pulled = rotate(p, t * .02);
  pulled.x *= .62 + .1 * sin(t * .05);
  pulled = rotate(pulled, -t * .02);
  vec2 uv = pulled / aspect + .5 + (r - .5) * .55 + (q - .5) * .2 + lean * .015;
  // Three samples a little apart, for a smoke that is soft through and through.
  vec2 drift = (q - .5) * .08;
  vec3 colour = texture2D(picture, uv).rgb;
  colour += texture2D(picture, uv + drift).rgb;
  colour += texture2D(picture, uv - drift).rgb;
  colour /= 3.;
  // Fold the brightness the way smoke thickens and thins.
  colour *= .85 + .2 * smoothstep(.3, .8, r.x);

  // The rim: how deep inside the card's visible shape this point is. That
  // shape is the cell, with its own rounded corners, cut by the grid's.
  vec2 pixel = place * size;
  vec2 middle = (frame.xy + frame.zw) * .5;
  float cell = roundedBox(pixel - middle, (frame.zw - frame.xy) * .5, radius);
  float grid = roundedBox(pixel - (outer.xy + outer.zw) * .5, (outer.zw - outer.xy) * .5, outerRadius);
  float inside = max(-max(cell, grid), 0.) / density;
  float glow = exp(-inside / 22.);
  float line = 1. - smoothstep(1., 2.2, inside);
  // Brighter on the side the pointer leans toward; even all round at rest.
  vec2 outward = normalize(pixel - middle + .0001);
  float lit = .5 + .5 * clamp(dot(outward, -lean) * length(lean) + .25, 0., 1.);
  // The two colours travel slowly round the rim.
  float turn = atan(outward.y, outward.x) + t * .15 + (r.y - .5) * 2.;
  vec3 rim = mix(accent, second, .5 + .5 * sin(turn));
  colour *= .8;
  colour = mix(colour, colour * 1.35 + rim * .08, glow * .6);
  colour += rim * glow * .16 * lit;
  colour = mix(colour, rim * 1.1 + .12, line * lit);
  colour += (hash(place * 913. + t) - .5) / 128.;
  gl_FragColor = vec4(colour, .62 + .38 * max(glow * .4 * lit, line * lit));
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'shader');
  return shader;
}

const cornerOf = element => parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0;

// A box on screen and its corner radius, both in screen pixels, also where
// the editor zooms the page.
function screenBox(element) {
  const rect = element.getBoundingClientRect();
  const zoom = element.offsetWidth ? rect.width / element.offsetWidth : 1;
  return { rect, radius: cornerOf(element) * zoom };
}

// The visible shape of the card: the bento cell with its corner radius, cut
// by the grid with its own. Read from the page, so it follows both settings.
// Outside a bento, the nearest box around the card that rounds its corners.
function visibleShape(canvas) {
  const cell = canvas.closest('.composition-document-cell');
  const grid = canvas.closest('.composition-document-canvas');
  if (cell) {
    return { cell: screenBox(cell), grid: grid ? screenBox(grid) : null };
  }
  let box = canvas.parentElement;
  for (let step = 0; box && step < 6 && !cornerOf(box); step += 1) box = box.parentElement;
  const shape = box && cornerOf(box) ? box : canvas.parentElement;
  return { cell: screenBox(shape), grid: null };
}

// The picture, cropped to a square around its upper middle and drawn small.
// A picture close to square fills it; a tall or wide one, such as a logo,
// is shown whole, so none of it is lost.
function smallPicture(image) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SOURCE_PIXELS;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const width = image.naturalWidth || SOURCE_PIXELS;
  const height = image.naturalHeight || SOURCE_PIXELS;
  const shape = width / height;
  const fill = shape > .8 && shape < 1.25;
  const scale = (fill ? Math.max : Math.min)(SOURCE_PIXELS / width, SOURCE_PIXELS / height);
  const drawnWidth = width * scale;
  const drawnHeight = height * scale;
  const left = (SOURCE_PIXELS - drawnWidth) / 2;
  const top = fill ? Math.min(0, (SOURCE_PIXELS - drawnHeight) * .32) : (SOURCE_PIXELS - drawnHeight) / 2;
  // A see-through picture lies on black, so its edges blur cleanly.
  context.fillStyle = '#000';
  context.fillRect(0, 0, SOURCE_PIXELS, SOURCE_PIXELS);
  context.filter = 'blur(1.2px) saturate(1.1)';
  context.drawImage(image, left, top, drawnWidth, drawnHeight);
  context.filter = 'none';
  brighten(context);
  return canvas;
}

// Stretches a dark picture, such as a thin logo on black, until its
// brightest parts are nearly white, so the smoke is seen.
function brighten(context) {
  const picture = context.getImageData(0, 0, SOURCE_PIXELS, SOURCE_PIXELS);
  const pixels = picture.data;
  const levels = [];
  for (let index = 0; index < pixels.length; index += 4) {
    levels.push(Math.max(pixels[index], pixels[index + 1], pixels[index + 2]));
  }
  levels.sort((a, b) => a - b);
  const bright = levels[Math.floor(levels.length * .985)] || 1;
  const gain = Math.min(1.8, 200 / bright);
  if (gain <= 1.05) return;
  for (let index = 0; index < pixels.length; index += 4) {
    for (let channel = 0; channel < 3; channel += 1) pixels[index + channel] = pixels[index + channel] * gain;
  }
  context.putImageData(picture, 0, 0);
}

// The small picture and its colours. Reading the colours fails for a
// picture from another site without permission, as WebGL would.
function readPicture(image) {
  const canvas = smallPicture(image);
  const pixels = canvas.getContext('2d').getImageData(0, 0, SOURCE_PIXELS, SOURCE_PIXELS).data;
  return { canvas, palette: picturePalette(pixels) };
}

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

// Draws the smoke into canvas until stopped. Throws where WebGL or the
// picture cannot be used, so the caller can fall back.
function startSmoke(canvas, picture, host) {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: false, antialias: false });
  if (!gl) throw new Error('webgl');
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('link');
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'corner');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
  // A picture from another site without permission fails here.
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, picture.canvas);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  const uniform = name => gl.getUniformLocation(program, name);
  const [time, aspect, lean, size, density] = ['time', 'aspect', 'lean', 'size', 'density'].map(uniform);
  const toUnit = colour => colour.map(channel => channel / 255);
  gl.uniform3fv(uniform('accent'), toUnit(picture.palette.accent));
  gl.uniform3fv(uniform('second'), toUnit(picture.palette.second));

  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let frame = 0, visible = true, smoothLean = [0, 0];
  let drawn = 0, own = null, shape = null;
  const begun = performance.now() - Math.random() * 60000;
  const draw = now => {
    frame = 0;
    // Drawn at the screen's pixels, up to one and a half per CSS pixel, so
    // the rim stays a crisp line.
    const scale = Math.min(1.5, window.devicePixelRatio || 1);
    const width = Math.max(1, Math.round(host.clientWidth * scale));
    const height = Math.max(1, Math.round(host.clientHeight * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
      drawn = 0;
    }
    const ratio = width / height;
    gl.uniform2f(aspect, Math.max(1, ratio), Math.max(1, 1 / ratio));
    gl.uniform2f(size, width, height);
    // The card's visible shape, measured again now and then: the card may
    // move or change size, and its corners follow the Scape settings.
    if (drawn % 20 === 0) { own = canvas.getBoundingClientRect(); shape = visibleShape(canvas); }
    drawn += 1;
    const unit = width / Math.max(1, own.width);
    // A box in canvas pixels, counted from the bottom left.
    const place = (box, corner, { rect, radius }) => {
      gl.uniform4f(uniform(box),
        (rect.left - own.left) * unit, (own.bottom - rect.bottom) * unit,
        (rect.right - own.left) * unit, (own.bottom - rect.top) * unit);
      gl.uniform1f(uniform(corner), radius * unit);
    };
    place('frame', 'radius', shape.cell);
    // Without a grid, a box far around the card that cuts nothing.
    const around = { left: -1e5, top: -1e5, right: 1e5, bottom: 1e5 };
    place('outer', 'outerRadius', shape.grid || { rect: around, radius: 0 });
    gl.uniform1f(density, unit);
    const leaning = name => Number(host.style.getPropertyValue(name)) || 0;
    const target = [leaning('--veil-x'), leaning('--veil-y')];
    // Follows the pointer very slowly, so moving onto the card never jolts it.
    smoothLean = smoothLean.map((value, index) => value + (target[index] - value) * .012);
    gl.uniform2f(lean, -smoothLean[0], smoothLean[1]);
    gl.uniform1f(time, (now - begun) / 1000);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (!still && visible) frame = requestAnimationFrame(draw);
  };
  const seen = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible && !frame) frame = requestAnimationFrame(draw);
  });
  seen.observe(host);
  frame = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(frame);
    seen.disconnect();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  };
}

// Under the founder's card: their Inscape profile picture, in its own
// colours, blurred out of recognition and curling slowly like smoke. It
// leans a little with the pointer. It moves, so no picture a maker puts
// behind a card can pass for it.
export default function FounderVeil({ model, identity }) {
  const host = useRef(null);
  const canvas = useRef(null);
  const [fallback, setFallback] = useState(false);
  const resolved = identity?.status === 'RESOLVED' ? identity.avatarUrl : null;
  const original = inscapeAvatarUrl(model) || resolved || model.officialProfile.avatarUrl;
  const url = original ? avatarSource([], original, 256) : null;
  useEffect(() => {
    if (!url || !canvas.current) return undefined;
    let stop = null, gone = false;
    setFallback(false);
    const card = host.current.closest('.composition-profile-card') || host.current;
    loadImage(url).then(image => {
      if (gone) return;
      const picture = readPicture(image);
      // The founder mark's foil takes the picture's colours too.
      card.style.setProperty('--founder-accent', `rgb(${picture.palette.accent.join(' ')})`);
      card.style.setProperty('--founder-second', `rgb(${picture.palette.second.join(' ')})`);
      stop = startSmoke(canvas.current, picture, card);
    }).catch(error => {
      console.warn('Founder smoke falls back to a plain blur:', error);
      if (!gone) setFallback(true);
    });
    return () => {
      gone = true;
      stop?.();
      card.style.removeProperty('--founder-accent');
      card.style.removeProperty('--founder-second');
    };
  }, [url]);
  if (!url) return null;
  return <div ref={host} className="founder-veil" aria-hidden="true" data-fallback={fallback || undefined}>
    {fallback ? <div className="founder-veil-picture" style={{ backgroundImage: `url("${url}")` }} />
      : <canvas ref={canvas} className="founder-veil-smoke" />}
  </div>;
}

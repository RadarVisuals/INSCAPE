import { useEffect, useRef, useState } from 'react';
import { avatarSource } from '../identity/domain/avatarSource.js';
import { inscapeAvatarUrl } from '../ProfileCardContent.jsx';
import { picturePalette } from './founderPalette.js';

// The founder's picture is read this small, only for its colours.
const SOURCE_PIXELS = 32;

const VERTEX = `attribute vec2 corner;
varying vec2 place;
void main() { place = corner * .5 + .5; gl_Position = vec4(corner, 0., 1.); }`;

// Ink in dark water: thin wisps of smoke in the founder's two colours drift
// and curl, and slow ripples spread through them from a few wandering
// points, bending the wisps and catching the light on their crests. Toward
// the card's rounded edge the colours leak into a rim, brightest on the side
// the pointer is on. A whisper of grain keeps soft gradients from banding.
const FRAGMENT = `precision highp float;
varying vec2 place;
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
  for (int octave = 0; octave < 4; octave++) { sum += weight * noise(p); p = turn * p * 2.02; weight *= .5; }
  return sum;
}
// Distance to a rounded box's edge: negative inside.
float roundedBox(vec2 p, vec2 extent, float corner) {
  vec2 q = abs(p) - extent + corner;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - corner;
}
// Rings spreading slowly from a point that wanders: their height and slope.
vec3 ripple(vec2 p, vec2 source, float t, float phase) {
  vec2 away = p - source;
  float distance = length(away);
  float wave = sin(distance * 15. - t * .9 + phase) * exp(-distance * 1.6);
  return vec3(wave, away / max(distance, .001) * wave);
}
void main() {
  vec2 p = (place - .5) * aspect + lean * .02;
  float t = time;
  // Three sources, each on its own slow path.
  vec3 rings = ripple(p, .5 * vec2(sin(t * .05), cos(t * .041)), t, 0.)
    + ripple(p, .55 * vec2(cos(t * .033 + 2.), sin(t * .047 + 1.)), t, 2.1)
    + .7 * ripple(p, .6 * vec2(sin(t * .029 + 4.), cos(t * .052 + 3.)), t, 4.2);
  // The ripples bend the smoke.
  vec2 bent = p + rings.yz * .035;
  vec2 q = vec2(fbm(bent * 1.3 + vec2(0., t * .03)), fbm(bent * 1.3 + vec2(5.2, 1.3) - t * .025));
  vec2 r = vec2(fbm(bent * 1.3 + 3. * q + vec2(1.7, 9.2) + t * .04),
    fbm(bent * 1.3 + 3. * q + vec2(8.3, 2.8) - t * .035));
  float smoke = fbm(bent * 1.3 + 3.5 * r);
  // Thin wisps where the smoke field crosses its middle, soft body around.
  float wisp = pow(1. - abs(smoke * 2. - 1.), 6.);
  float body = smoothstep(.35, .85, smoke);
  vec3 ink = mix(accent, second, smoothstep(.3, .7, r.x));
  vec3 colour = vec3(.035, .036, .04);
  colour += ink * (body * .1 + wisp * .2);
  // The light catches the ripples' crests where there is smoke to catch it.
  colour += mix(ink, vec3(1.), .5) * max(rings.x, 0.) * (.03 + .14 * wisp);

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
  colour = mix(colour, colour * 1.35 + rim * .06, glow * .6);
  colour += rim * glow * .16 * lit;
  colour = mix(colour, rim * 1.1 + .12, line * lit);
  colour += (hash(place * 913. + t) - .5) / 128.;
  gl_FragColor = vec4(colour, 1.);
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

// The picture's colours, read from a small copy of it. Fails for a picture
// from another site without permission.
function pictureColours(image) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SOURCE_PIXELS;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0, SOURCE_PIXELS, SOURCE_PIXELS);
  return picturePalette(context.getImageData(0, 0, SOURCE_PIXELS, SOURCE_PIXELS).data);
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

// Draws the smoke into canvas until stopped. Throws where WebGL cannot be
// used, so the caller can fall back.
function startSmoke(canvas, palette, host) {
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
  const uniform = name => gl.getUniformLocation(program, name);
  const [time, aspect, lean, size, density] = ['time', 'aspect', 'lean', 'size', 'density'].map(uniform);
  const toUnit = colour => colour.map(channel => channel / 255);
  gl.uniform3fv(uniform('accent'), toUnit(palette.accent));
  gl.uniform3fv(uniform('second'), toUnit(palette.second));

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

// Under the founder's card: smoke and ripples in the colours of their
// Inscape profile picture. It leans a little with the pointer. It moves, so
// no picture a maker puts behind a card can pass for it.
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
    // Without the picture's colours, silver.
    loadImage(url).then(pictureColours).catch(() => picturePalette([])).then(palette => {
      if (gone) return;
      // The founder mark's foil takes the picture's colours too.
      card.style.setProperty('--founder-accent', `rgb(${palette.accent.join(' ')})`);
      card.style.setProperty('--founder-second', `rgb(${palette.second.join(' ')})`);
      stop = startSmoke(canvas.current, palette, card);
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

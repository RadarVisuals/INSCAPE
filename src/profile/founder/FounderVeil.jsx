import { useEffect, useRef, useState } from 'react';
import { avatarSource } from '../identity/domain/avatarSource.js';
import { inscapeAvatarUrl } from '../ProfileCardContent.jsx';
import { picturePalette } from './founderPalette.js';

// The founder's picture is drawn this small (a power of two, so WebGL may
// mirror it at its edges): a blur by enlargement, soft without the cost of
// blurring every frame.
const SOURCE_PIXELS = 32;
// How long one look, picture or set of colours takes to flow into the next.
const BLEND_SECONDS = 1.6;

const VERTEX = `attribute vec2 corner;
varying vec2 place;
void main() { place = corner * .5 + .5; gl_Position = vec4(corner, 0., 1.); }`;

// Looks that flow into each other. Ink: thin wisps of smoke in the
// founder's two colours drift in dark water, and slow ripples from a few
// wandering points bend them and catch the light. Plasma: a glowing core
// throws flickering bolts out to the glass, and they reach for the pointer.
// Lava: soft blobs of wax rise, merge and sink. Picture: the founder's own
// picture, blurred out of recognition, slowly pulled apart and folded like
// smoke. Toward the card's rounded edge the colours leak into a rim,
// brightest on the side the pointer is on. A whisper of grain keeps soft
// gradients from banding.
const FRAGMENT = `precision highp float;
varying vec2 place;
uniform sampler2D before;
uniform sampler2D after;
uniform float swap;
uniform float look;
uniform float styleFrom;
uniform float styleTo;
uniform float styleMix;
uniform float strength;
uniform float edge;
uniform float time;
// The maker's own feel: how large the motion is, and how much it twists.
uniform float scale;
uniform float twist;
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
vec2 rotate(vec2 p, float angle) { float c = cos(angle), s = sin(angle); return mat2(c, -s, s, c) * p; }
// Rings spreading slowly from a point that wanders: their height and slope.
vec3 ripple(vec2 p, vec2 source, float t, float phase) {
  vec2 away = p - source;
  float distance = length(away);
  float wave = sin(distance * 15. - t * .9 + phase) * exp(-distance * 1.6);
  return vec3(wave, away / max(distance, .001) * wave);
}
vec3 inkLook(vec2 p, float t, out vec2 r) {
  // Three sources, each on its own slow path.
  vec3 rings = ripple(p, .5 * vec2(sin(t * .05), cos(t * .041)), t, 0.)
    + ripple(p, .55 * vec2(cos(t * .033 + 2.), sin(t * .047 + 1.)), t, 2.1)
    + .7 * ripple(p, .6 * vec2(sin(t * .029 + 4.), cos(t * .052 + 3.)), t, 4.2);
  // The ripples bend the smoke.
  vec2 bent = p + rings.yz * .035;
  vec2 q = vec2(fbm(bent * 1.3 + vec2(0., t * .03)), fbm(bent * 1.3 + vec2(5.2, 1.3) - t * .025));
  r = vec2(fbm(bent * 1.3 + 3. * twist * q + vec2(1.7, 9.2) + t * .04),
    fbm(bent * 1.3 + 3. * twist * q + vec2(8.3, 2.8) - t * .035));
  float smoke = fbm(bent * 1.3 + 3.5 * twist * r);
  // Thin wisps where the smoke field crosses its middle, soft body around.
  float wisp = pow(1. - abs(smoke * 2. - 1.), 6.);
  float body = smoothstep(.35, .85, smoke);
  vec3 ink = mix(accent, second, smoothstep(.3, .7, r.x));
  vec3 colour = vec3(.035, .036, .04);
  colour += ink * (body * .1 + wisp * .2);
  // The light catches the ripples' crests where there is smoke to catch it.
  colour += mix(ink, vec3(1.), .5) * max(rings.x, 0.) * (.03 + .14 * wisp);

  return colour;
}
vec3 plasmaLook(vec2 p, float t, out vec2 r) {
  float reach = length(p), angle = atan(p.y, p.x);
  // The pointer's side of the card: the first bolts bend toward it.
  vec2 toward = -lean;
  float pull = clamp(length(toward) * .8, 0., 1.);
  vec2 aim = toward / max(length(toward), .001);
  float bolts = 0.;
  for (int index = 0; index < 6; index++) {
    float i = float(index);
    float home = i * 1.047 + .5 * sin(t * .19 + i * 1.7) + t * .04;
    vec2 way = mix(vec2(cos(home), sin(home)), aim, pull * (i < 2. ? .9 : .2));
    // Each bolt wanders and crackles along its length.
    float bend = (noise(vec2(reach * 4. - t * 1.1, i * 3.1)) - .5) * 1.3 * twist * reach
      + (noise(vec2(reach * 13. - t * 2.7, i * 7.3)) - .5) * .35 * reach;
    float off = abs(mod(angle - atan(way.y, way.x) - bend + 3.1416, 6.2832) - 3.1416) * max(reach, .05);
    float flicker = .55 + .45 * noise(vec2(t * 1.7 + i * 4., reach * 1.5));
    bolts += exp(-off * 70.) * smoothstep(.05, .18, reach) * flicker;
  }
  float core = exp(-reach * 7.);
  float halo = exp(-reach * 2.2);
  vec3 light = mix(accent, second, .35) * 1.3;
  vec3 colour = vec3(.03, .028, .04) + accent * halo * .07;
  colour += light * bolts * .75 + mix(light, second, .5) * core * .9;
  // A faint haze in the glass around the bolts.
  colour += accent * fbm(p * 2.5 + t * .05) * .05;
  r = vec2(.5 + .5 * core, .5 + bolts * .3);
  return colour;
}
vec3 lavaLook(vec2 p, float t, out vec2 r) {
  float field = 0.;
  for (int index = 0; index < 7; index++) {
    float i = float(index);
    vec2 middle = vec2(sin(i * 2.3 + t * .06) * .3 * aspect.x,
      sin(t * (.05 + i * .011) + i * 1.9) * .55 * aspect.y);
    float blob = .08 + .05 * fract(i * .618);
    vec2 away = p - middle;
    field += blob * blob / (dot(away, away) + .0001);
  }
  field *= 1. + .16 * twist * (noise(p * 3. + t * .08) - .5);
  float wax = smoothstep(.9, 1.15, field);
  float skin = smoothstep(.9, 1.05, field) - smoothstep(1.05, 1.7, field);
  float height = clamp(p.y / aspect.y + .5, 0., 1.);
  vec3 tint = mix(accent, second, height);
  // The lamp is warmest at its foot.
  vec3 colour = vec3(.03, .028, .035) + accent * .06 * (1. - height);
  colour += tint * wax * (.4 + .25 * smoothstep(1., 3., field)) + tint * skin * .3;
  r = vec2(height, .5 + wax * .3);
  return colour;
}
vec3 madeLook(float style, vec2 p, float t, out vec2 r) {
  if (style < .5) return inkLook(p, t, r);
  if (style < 1.5) return plasmaLook(p, t, r);
  return lavaLook(p, t, r);
}
vec3 pictureAt(vec2 uv) { return mix(texture2D(before, uv).rgb, texture2D(after, uv).rgb, swap); }
vec3 pictureLook(vec2 p, float t) {
  // The middle turns a little against the outside, so the picture slowly
  // folds into itself, and it is pulled apart along a turning axis.
  float fold = (1. - smoothstep(0., 1., length(p))) * (.45 * sin(t * .06 + 1.3) + .25 * sin(t * .037));
  p = rotate(p, .12 * sin(t * .025) + fold);
  vec2 q = vec2(fbm(p * .9 + vec2(0., t * .035)), fbm(p * .9 + vec2(5.2, 1.3) - t * .03));
  vec2 r = vec2(fbm(p * .9 + 2.2 * q + vec2(1.7, 9.2) + t * .045), fbm(p * .9 + 2.2 * q + vec2(8.3, 2.8) - t * .04));
  vec2 pulled = rotate(p, t * .02);
  pulled.x *= .62 + .1 * sin(t * .05);
  pulled = rotate(pulled, -t * .02);
  // The same scale both ways, by the card's longer side: on a tall or wide
  // card the picture is not stretched to fit, it simply shows more of itself.
  vec2 uv = pulled / max(aspect.x, aspect.y) * .55 + .5 + (r - .5) * .55 + (q - .5) * .2;
  vec2 drift = (q - .5) * .08;
  vec3 colour = (pictureAt(uv) + pictureAt(uv + drift) + pictureAt(uv - drift)) / 3.;
  // Blurring mixes a picture's colours toward grey; win them back.
  float light = dot(colour, vec3(.3, .59, .11));
  colour = max(mix(vec3(light), colour, 1.6), 0.);
  // Grey and white in the picture take the picture's own colours instead,
  // deep in the shadows and brighter in the light, never white: a dark
  // purple picture stays purple. Parts with a colour of their own keep it.
  float most = max(colour.r, max(colour.g, colour.b));
  float least = min(colour.r, min(colour.g, colour.b));
  float grey = 1. - smoothstep(.12, .45, (most - least) / max(most, .001));
  vec3 toned = mix(accent * light * 1.5, second * .9, smoothstep(.45, 1., light) * .45);
  colour = mix(colour, toned, grey);
  return colour * (.85 + .2 * smoothstep(.3, .8, r.x)) * .7;
}
void main() {
  float t = time;
  vec2 p = ((place - .5) * aspect + lean * .02) / scale;
  vec2 r = vec2(.5);
  vec3 colour = vec3(0.);
  if (look < .999) {
    colour = madeLook(styleTo, p, t, r);
    if (styleMix < .999) {
      vec2 earlier;
      colour = mix(madeLook(styleFrom, p, t, earlier), colour, styleMix);
    }
  }
  if (look > .001) colour = mix(colour, pictureLook(p, t), look);
  // How much the smoke shows over the dark water, as the maker set it.
  vec3 water = vec3(.035, .036, .04);
  colour = water + max(colour - water, 0.) * strength;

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
  // The rim glows in the picture's main colour, with only a breath of the
  // second travelling slowly round it.
  float turn = atan(outward.y, outward.x) + t * .15 + (r.y - .5) * 2.;
  vec3 rim = mix(accent, second, .12 + .12 * sin(turn));
  // The rim is a strip of light shining inward: the smoke near it catches
  // the light and glows in the rim's colour, more where it is thicker,
  // fading toward the middle. Empty water stays dark.
  float reach = exp(-inside / 40.) * (.5 + .5 * lit);
  float smoke = smoothstep(.02, .3, dot(colour, vec3(.3, .5, .2)));
  // All of the rim's light as strong as the maker set it.
  colour += rim * reach * smoke * .45 * edge;
  colour = mix(colour, colour * 1.35 + rim * .06, glow * .6 * min(edge, 1.));
  colour += rim * glow * .16 * lit * edge;
  colour = mix(colour, rim * 1.15, line * lit * min(edge, 1.));
  // Very bright light rolls off softly instead of flattening into a band.
  vec3 over = max(colour - .75, 0.);
  colour = min(colour, .75) + .25 * (1. - exp(-over * 4.));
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
  // The editor draws the card over its cell, in a box a pixel larger so no
  // edge shows: the cell's own place and corner are given on it.
  const frame = canvas.closest('[data-veil-radius]');
  if (frame) {
    return { cell: { rect: frame.getBoundingClientRect(), radius: Number(frame.dataset.veilRadius) }, grid: null };
  }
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

// The picture, filling a small square as large as it goes, softened, a dark
// one brightened so its smoke is seen.
function smallPicture(image) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SOURCE_PIXELS;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const width = image.naturalWidth || SOURCE_PIXELS;
  const height = image.naturalHeight || SOURCE_PIXELS;
  const scale = Math.max(SOURCE_PIXELS / width, SOURCE_PIXELS / height);
  const drawnWidth = width * scale;
  const drawnHeight = height * scale;
  // A see-through picture lies on black, so its edges blur cleanly.
  context.fillStyle = '#000';
  context.fillRect(0, 0, SOURCE_PIXELS, SOURCE_PIXELS);
  context.filter = 'blur(1.2px) saturate(1.1)';
  context.drawImage(image, (SOURCE_PIXELS - drawnWidth) / 2, Math.min(0, (SOURCE_PIXELS - drawnHeight) * .32),
    drawnWidth, drawnHeight);
  context.filter = 'none';
  brighten(context);
  return canvas;
}

function brighten(context) {
  const picture = context.getImageData(0, 0, SOURCE_PIXELS, SOURCE_PIXELS);
  const pixels = picture.data;
  const levels = [];
  for (let index = 0; index < pixels.length; index += 4) {
    levels.push(Math.max(pixels[index], pixels[index + 1], pixels[index + 2]));
  }
  levels.sort((a, b) => a - b);
  const gain = Math.min(1.8, 200 / (levels[Math.floor(levels.length * .985)] || 1));
  if (gain <= 1.05) return;
  for (let index = 0; index < pixels.length; index += 4) {
    for (let channel = 0; channel < 3; channel += 1) pixels[index + channel] *= gain;
  }
  context.putImageData(picture, 0, 0);
}

// The small picture and its colours. Reading fails for a picture from
// another site without permission: then no picture, and silver.
function readPicture(image) {
  const canvas = smallPicture(image);
  const pixels = canvas.getContext('2d').getImageData(0, 0, SOURCE_PIXELS, SOURCE_PIXELS).data;
  return { canvas, palette: picturePalette(pixels) };
}

const NO_PICTURE = { canvas: null, palette: picturePalette([]) };
// Pictures already read in this page, so a card shown again (from the
// studio to the preview, say) starts in its colours at once.
const readPictures = new Map();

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

// Draws the veil into canvas until stopped, and lets the shown picture and
// look change while it runs: each flows into the next. Throws where WebGL
// cannot be used, so the caller can fall back.
function startSmoke(canvas, host) {
  const gl = canvas.getContext('webgl', { antialias: false });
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

  // Two pictures: the one shown before and the one flowing in after it.
  const black = new Uint8Array([0, 0, 0]);
  const textures = [0, 1].map(unit => {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, black);
    return texture;
  });
  let afterUnit = 1;
  let swap = 1, look = 0, lookTarget = 0, hasPicture = false;
  let styleFrom = 0, styleTo = 0, styleMix = 1;
  let levels = [1, 1], levelTarget = levels;
  // Dark until the founder's picture and colours are known, then it rises
  // straight into them: never first in silver, or in another look.
  let ready = false, presence = 0;
  const toUnit = colour => colour.map(channel => channel / 255);
  let colours = [toUnit(NO_PICTURE.palette.accent), toUnit(NO_PICTURE.palette.second)];
  let colourTarget = colours, pictureColours = colours, ownColours = null;

  const motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let still = Boolean(motion?.matches);
  let frame = 0, visible = true, smoothLean = [0, 0];
  let drawn = 0, own = null, shape = null, wasTurning = false, moved = true;
  // The veil's own clock, which runs at the maker's tempo: a new tempo
  // changes the speed from here on, without a jump.
  let clock = Math.random() * 60, last = performance.now();
  let feel = [1, 1, 1], feelTarget = feel;
  const draw = now => {
    frame = 0;
    // Drawn at the screen's pixels, up to one and a half per CSS pixel, so
    // the rim stays a crisp line.
    const scale = Math.min(1.5, window.devicePixelRatio || 1);
    // Sized by the canvas itself: in the editor it reaches past the card.
    const width = Math.max(1, Math.round(canvas.clientWidth * scale));
    const height = Math.max(1, Math.round(canvas.clientHeight * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
      moved = true;
    }
    const ratio = width / height;
    gl.uniform2f(aspect, Math.max(1, ratio), Math.max(1, 1 / ratio));
    gl.uniform2f(size, width, height);
    // The card's visible shape, measured again now and then: the card may
    // move or change size, and its corners follow the Scape settings.
    // While the card turns over its boxes on screen are foreshortened: the
    // shape measured before stays, and is measured afresh once it lies flat.
    // A persona swipe tips and shrinks the card the same way: keep the shape
    // measured at rest until the card is back in its place.
    const turning = host.hasAttribute('data-turning') || Boolean(host.closest('[data-persona-away]'));
    if (!own || !turning && (moved || drawn % 20 === 0 || wasTurning)) {
      own = canvas.getBoundingClientRect();
      shape = visibleShape(canvas);
      moved = false;
    }
    wasTurning = turning;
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
    // Everything that changes flows toward its new state.
    const step = Math.min(1, 1 / (BLEND_SECONDS * 60));
    swap = Math.min(1, swap + step);
    look += Math.sign(lookTarget - look) * Math.min(Math.abs(lookTarget - look), step);
    styleMix = Math.min(1, styleMix + step);
    colours = colours.map((colour, index) => colour.map((channel, at) =>
      channel + (colourTarget[index][at] - channel) * step * 3));
    levels = levels.map((level, index) => level + (levelTarget[index] - level) * .15);
    presence = still ? Number(ready) : presence + (Number(ready) - presence) * .05;
    gl.uniform1f(uniform('strength'), levels[0] * presence);
    gl.uniform1f(uniform('edge'), levels[1] * presence);
    gl.uniform1f(uniform('swap'), swap);
    gl.uniform1f(uniform('styleFrom'), styleFrom);
    gl.uniform1f(uniform('styleTo'), styleTo);
    gl.uniform1f(uniform('styleMix'), styleMix);
    gl.uniform1f(uniform('look'), hasPicture ? look : 0);
    gl.uniform3fv(uniform('accent'), colours[0]);
    gl.uniform3fv(uniform('second'), colours[1]);
    gl.uniform1i(uniform('before'), 1 - afterUnit);
    gl.uniform1i(uniform('after'), afterUnit);
    feel = feel.map((value, index) => value + (feelTarget[index] - value) * .15);
    clock += Math.min(.1, (now - last) / 1000) * feel[0];
    last = now;
    gl.uniform1f(time, clock);
    gl.uniform1f(uniform('scale'), feel[1]);
    gl.uniform1f(uniform('twist'), feel[2]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    // Draw on only while something moves: a running tempo over a visible veil,
    // or a change still flowing in. A still veil waits for the next change.
    const near = (a, b) => Math.abs(a - b) < 1e-3;
    const nearAll = (values, targets) => values.every((value, index) => near(value, targets[index]));
    const moving = feel[0] > 0 && Math.max(...levels) * presence > 0;
    const changing = swap < 1 || look !== lookTarget || styleMix < 1 || !near(presence, Number(ready))
      || !colours.every((colour, index) => nearAll(colour, colourTarget[index]))
      || !nearAll(levels, levelTarget) || !nearAll(feel, feelTarget) || !nearAll(smoothLean, target);
    if (!still && visible && (moving || changing)) frame = requestAnimationFrame(draw);
  };
  const seen = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    moved = true;
    if (visible && !frame) frame = requestAnimationFrame(draw);
  });
  seen.observe(host);
  const wake = () => { if (!frame && visible) frame = requestAnimationFrame(draw); };
  // A new size, or a new place or zoom of the card in the editor, is
  // measured again at once: a still veil would otherwise keep its shape
  // from before, out of step with the card.
  const move = () => { moved = true; wake(); };
  // The pointer's lean, a turn of the card and a new size are changes too.
  const changes = new MutationObserver(wake);
  changes.observe(host, { attributes: true, attributeFilter: ['style', 'data-turning'] });
  const placed = new MutationObserver(move);
  const editorFrame = canvas.closest('[data-veil-radius]');
  for (const node of [editorFrame, editorFrame?.parentElement].filter(Boolean)) {
    placed.observe(node, { attributes: true, attributeFilter: ['style', 'data-veil-radius'] });
  }
  const resized = new ResizeObserver(move);
  resized.observe(canvas);
  window.addEventListener('resize', move);
  const motionChanged = () => { still = Boolean(motion?.matches); wake(); };
  motion?.addEventListener?.('change', motionChanged);
  frame = requestAnimationFrame(draw);
  return {
    // At once: a picture already known, shown without its fade.
    show(picture, atOnce = false) {
      pictureColours = [toUnit(picture.palette.accent), toUnit(picture.palette.second)];
      colourTarget = ownColours || pictureColours;
      if (picture.canvas) {
        // The picture shown until now becomes the one before.
        afterUnit = 1 - afterUnit;
        gl.activeTexture(gl.TEXTURE0 + afterUnit);
        gl.bindTexture(gl.TEXTURE_2D, textures[afterUnit]);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, picture.canvas);
        swap = hasPicture ? 0 : 1;
        hasPicture = true;
      }
      if (!ready) colours = colourTarget;
      if (atOnce) { swap = 1; presence = 1; }
      ready = true;
      wake();
    },
    // A made look by its number, or the picture: null.
    setLook(style) {
      lookTarget = style === null ? 1 : 0;
      if (style !== null && style !== styleTo) {
        styleFrom = styleTo;
        styleTo = style;
        styleMix = 0;
      }
      // Before the veil shows, settings take hold at once.
      if (!ready) { look = lookTarget; styleFrom = styleTo; styleMix = 1; }
      wake();
    },
    // The maker's own two colours, or the picture's: null.
    setColours(own) {
      ownColours = own && own.map(toUnit);
      colourTarget = ownColours || pictureColours;
      if (!ready) colours = colourTarget;
      wake();
    },
    setLevels(value) { levelTarget = value; if (!ready) levels = value; wake(); },
    // Tempo, scale and twist, each 1 as it was made.
    setFeel(value) { feelTarget = value; if (!ready) feel = value; wake(); },
    stop() {
      cancelAnimationFrame(frame);
      seen.disconnect(); changes.disconnect(); placed.disconnect(); resized.disconnect();
      window.removeEventListener('resize', move);
      motion?.removeEventListener?.('change', motionChanged);
    },
  };
}

// The looks drawn from code, by their number in the shader.
const MADE_LOOKS = ['ink', 'plasma', 'lava'];
const fromHex = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) || 0);

// The founder's Inscape profile picture, or else their profile's own.
function founderPicture(model, identity) {
  const resolved = identity?.status === 'RESOLVED' ? identity.avatarUrl : null;
  const original = inscapeAvatarUrl(model) || resolved || model.officialProfile.avatarUrl;
  return original ? avatarSource([], original, 256) : null;
}

// Under the founder's card, in the colours of their Inscape profile picture:
// ink and ripples, or the picture itself turned to smoke. It stays while the
// card swipes between the founder's personas, flowing from one to the next,
// and leans a little with the pointer. It moves, so no picture a maker puts
// behind a card can pass for it.
// strength and edge run from 0 to 100; 50 is the calm default. With
// colours 'custom', the maker's own two colours replace the picture's.
export default function FounderVeil({ model, identity, look = 'ink', strength = 50, edge = 50,
  colours = 'picture', accent = '#7a2cff', second = '#2a0a4a', tempo = 50, scale = 50, twist = 50 }) {
  const host = useRef(null);
  const canvas = useRef(null);
  const smoke = useRef(null);
  const [fallback, setFallback] = useState(false);
  const url = founderPicture(model, identity);
  // The picture's colours, once read: until then the foil keeps its silver.
  const [palette, setPalette] = useState(() => readPictures.get(url)?.palette || null);
  useEffect(() => {
    const card = host.current.closest('.composition-profile-card') || host.current;
    try {
      smoke.current = startSmoke(canvas.current, card);
    } catch (error) {
      console.warn('Founder smoke falls back to a plain blur:', error);
      setFallback(true);
    }
    return () => {
      smoke.current?.stop();
      smoke.current = null;
      card.style.removeProperty('--founder-accent');
      card.style.removeProperty('--founder-second');
    };
  }, []);
  useEffect(() => { smoke.current?.setLook(look === 'picture' ? null : Math.max(0, MADE_LOOKS.indexOf(look))); },
    [look]);
  // Tempo from still to almost three times as fast, scale from half to
  // twice the size, twist from smooth to twice as wild; 50 as made.
  useEffect(() => { smoke.current?.setFeel([(tempo / 50) ** 1.5, 2 ** ((scale - 50) / 50), twist / 50]); },
    [tempo, scale, twist]);
  const custom = colours === 'custom';
  useEffect(() => { smoke.current?.setColours(custom ? [accent, second].map(fromHex) : null); },
    [custom, accent, second]);
  // The founder mark's foil takes the same colours.
  const foilPair = custom ? [accent, second].map(fromHex) : palette && [palette.accent, palette.second];
  const foilColours = foilPair ? foilPair.map(colour => `rgb(${colour.join(' ')})`).join('|') : '';
  useEffect(() => {
    if (!foilColours) return;
    const card = host.current.closest('.composition-profile-card') || host.current;
    const [first, other] = foilColours.split('|');
    card.style.setProperty('--founder-accent', first);
    card.style.setProperty('--founder-second', other);
  }, [foilColours]);
  // 50 shows the veil at a calm .6 of its full strength; 100 at 1.6 times.
  useEffect(() => { smoke.current?.setLevels([strength, edge].map(level => .6 * (level / 50) ** 1.4)); },
    [strength, edge]);
  useEffect(() => {
    let gone = false;
    const known = readPictures.get(url);
    if (known) {
      setPalette(known.palette);
      smoke.current?.show(known, true);
      return undefined;
    }
    const shown = url ? loadImage(url).then(readPicture).catch(() => NO_PICTURE) : Promise.resolve(NO_PICTURE);
    shown.then(picture => {
      if (url && picture !== NO_PICTURE) readPictures.set(url, picture);
      if (gone) return;
      setPalette(picture.palette);
      smoke.current?.show(picture);
    });
    return () => { gone = true; };
  }, [url]);
  return <div ref={host} className="founder-veil" aria-hidden="true" data-fallback={fallback || undefined}>
    {fallback ? url && <div className="founder-veil-picture" style={{ backgroundImage: `url("${url}")` }} />
      : <canvas ref={canvas} className="founder-veil-smoke" />}
  </div>;
}

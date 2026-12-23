import { useEffect, useRef, useState } from 'react';
import { profilePictureUrl, readPicture, readPictures } from './profilePicture.js';
import { releaseCanvas } from './releaseCanvas.js';
import { DEFAULT_CARD, PICTURE_COLOUR } from './identity/domain/profileBrand.js';
import './cardContours.css';

const VERTEX = `#version 300 es
in vec2 corner;
out vec2 place;
void main() { place = corner * .5 + .5; gl_Position = vec4(corner, 0., 1.); }`;

// The height lines of a slowly changing landscape, on nothing: the card's own
// cell stays visible between them. They fade out toward the words, wherever
// those sit on the card.
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 place;
out vec4 paint;
uniform float time;
uniform vec2 size;
uniform vec3 colour;
uniform vec4 words;
uniform vec4 mark;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), u.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), u.x), u.y);
}
// Faint on a box, and full from a certain distance beside it.
float beside(vec4 box, vec2 pixel, float reach) {
  vec2 away = max(max(box.xy - pixel, pixel - box.zw), 0.);
  return mix(.1, 1., smoothstep(0., reach, length(away) / min(size.x, size.y)));
}
void main() {
  vec2 p = place * size / min(size.x, size.y) * 1.15 + vec2(time * .012, -time * .008);
  float height = noise(p) * .62 + noise(p * 2.03 + 7.) * .27 + noise(p * 4.1 + 3.) * .11 + .05 * sin(time * .12 + p.x);
  float level = height * 17.;
  float away = (.5 - abs(fract(level) - .5)) / fwidth(level);
  float line = 1. - smoothstep(.5, 1.5, away);
  // Every fifth line is stronger, as on a map.
  float strong = step(mod(floor(level + .5), 5.), .5);
  vec2 pixel = place * size;
  float shown = min(beside(words, pixel, .3), beside(mark, pixel, .1));
  float alpha = line * (.42 + .5 * strong) * shown;
  paint = vec4(colour * alpha, alpha);
}`;

// Calm enough at this rate, and half the work of every frame.
const FRAME_MS = 40;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'shader');
  return shader;
}

const WORDS = '.visitor-name, .visitor-copy > *, .visitor-card-back > *';
const NOWHERE = [-1e5, -1e5, -1e5, -1e5];
const MARK = '.inscape-founder';

// Where parts of the card lie together, in pixels from the canvas's bottom
// left: left, bottom, right, top. Off the canvas when there are none.
function placeOn(canvas, selector) {
  const area = canvas.getBoundingClientRect();
  const parts = canvas.closest('.composition-profile-card')?.querySelectorAll(selector) || [];
  const boxes = [...parts].map(part => part.getBoundingClientRect()).filter(box => box.width && box.height);
  if (!boxes.length || !area.width) return NOWHERE;
  const unit = canvas.width / area.width;
  return [
    (Math.min(...boxes.map(box => box.left)) - area.left) * unit,
    (area.bottom - Math.max(...boxes.map(box => box.bottom))) * unit,
    (Math.max(...boxes.map(box => box.right)) - area.left) * unit,
    (area.bottom - Math.min(...boxes.map(box => box.top))) * unit,
  ];
}

// Draws the lines into canvas while it is in view, until stopped. Throws
// where WebGL cannot be used: the card then simply stays still.
function startContours(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false });
  if (!gl) throw new Error('webgl2');
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('link');
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'corner');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const [time, size, colour, words, mark] = ['time', 'size', 'colour', 'words', 'mark']
    .map(name => gl.getUniformLocation(program, name));
  const motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const began = performance.now() - Math.random() * 60000;
  let frame = 0, last = 0, visible = true, shade = null, drawn = 0, places = [NOWHERE, NOWHERE];
  const paint = now => {
    const scale = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.max(1, Math.round(canvas.clientWidth * scale));
    const height = Math.max(1, Math.round(canvas.clientHeight * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }
    gl.uniform1f(time, (now - began) / 1000);
    gl.uniform2f(size, width, height);
    gl.uniform3fv(colour, shade);
    // Looked up now and then, for the words may change or move. A card that
    // is turning over keeps the place from before.
    if (drawn % 15 === 0 && !canvas.closest('[data-turning]')) places = [WORDS, MARK].map(part => placeOn(canvas, part));
    drawn += 1;
    gl.uniform4fv(words, places[0]);
    gl.uniform4fv(mark, places[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const draw = now => {
    frame = 0;
    if (!shade || !visible) return;
    if (now - last >= FRAME_MS) {
      last = now;
      paint(now);
    }
    if (!motion?.matches) frame = requestAnimationFrame(draw);
  };
  const wake = () => {
    last = 0;
    drawn = 0;
    if (!frame) frame = requestAnimationFrame(draw);
  };
  const seen = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) wake();
  });
  seen.observe(canvas);
  const resized = new ResizeObserver(wake);
  resized.observe(canvas);
  motion?.addEventListener?.('change', wake);
  return {
    show(nextShade) {
      shade = nextShade;
      wake();
    },
    stop() {
      cancelAnimationFrame(frame);
      seen.disconnect();
      resized.disconnect();
      motion?.removeEventListener?.('change', wake);
      releaseCanvas(canvas, gl);
    },
  };
}

const fromHex = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));

// Behind every maker's card: slow contour lines in one colour, their
// picture's or one they chose. A founder's card has its own background
// (FounderVeil.jsx) instead. `dark` says the card has dark words, so the
// lines are drawn deeper to show on its light ground.
export default function CardContours({ model, identity, card = DEFAULT_CARD, dark = false }) {
  const canvas = useRef(null);
  const lines = useRef(null);
  const url = card.colour === PICTURE_COLOUR ? profilePictureUrl(model, identity) : null;
  const [accent, setAccent] = useState(() => readPictures.get(url)?.palette.accent || null);
  useEffect(() => {
    try { lines.current = startContours(canvas.current); }
    catch (error) { console.warn('The card stays still:', error); }
    return () => {
      lines.current?.stop();
      lines.current = null;
    };
  }, []);
  useEffect(() => {
    if (card.colour !== PICTURE_COLOUR) return undefined;
    let gone = false;
    readPicture(url).then(picture => { if (!gone) setAccent(picture.palette.accent); });
    return () => { gone = true; };
  }, [url, card.colour]);
  const shown = card.colour === PICTURE_COLOUR ? accent : fromHex(card.colour);
  const shade = shown?.map(channel => channel / 255 * (dark ? .62 : 1)).join(' ');
  useEffect(() => {
    if (shade) lines.current?.show(shade.split(' ').map(Number));
  }, [shade]);
  return <div className="card-contours" aria-hidden="true"><canvas ref={canvas} /></div>;
}

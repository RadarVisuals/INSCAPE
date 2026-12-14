import { useEffect, useRef, useState } from 'react';
import { avatarSource } from '../identity/domain/avatarSource.js';
import { inscapeAvatarUrl } from '../ProfileCardContent.jsx';

// The picture is drawn this small (a power of two, so WebGL may mirror it
// at its edges) before it is smoothed out: a blur by enlargement, soft
// without the cost of blurring every frame.
const SOURCE_PIXELS = 64;

const VERTEX = `attribute vec2 corner;
varying vec2 place;
void main() { place = corner * .5 + .5; gl_Position = vec4(corner, 0., 1.); }`;

// Smoke: the picture is pulled along a slowly turning flow of noise, warped
// by its own warp, so its colours curl and fold into each other. A whisper
// of grain keeps the soft gradients from banding.
const FRAGMENT = `precision highp float;
varying vec2 place;
uniform sampler2D picture;
uniform float time;
uniform vec2 aspect;
uniform vec2 lean;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), u.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), u.x), u.y);
}
float fbm(vec2 p) {
  float sum = 0., weight = .5;
  mat2 turn = mat2(.8, .6, -.6, .8);
  for (int octave = 0; octave < 5; octave++) { sum += weight * noise(p); p = turn * p * 2.02; weight *= .5; }
  return sum;
}
vec2 rotate(vec2 p, float angle) { float c = cos(angle), s = sin(angle); return mat2(c, -s, s, c) * p; }
void main() {
  vec2 p = (place - .5) * aspect;
  float t = time;
  // The whole picture turns slowly, more toward its middle, like a vortex.
  p = rotate(p, .35 * sin(t * .07) + .5 * (1. - smoothstep(0., .9, length(p))) * sin(t * .11 + 1.3));
  vec2 q = vec2(fbm(p * 1.6 + vec2(0., t * .05)), fbm(p * 1.6 + vec2(5.2, 1.3) - t * .045));
  vec2 r = vec2(fbm(p * 1.6 + 3.2 * q + vec2(1.7, 9.2) + t * .08), fbm(p * 1.6 + 3.2 * q + vec2(8.3, 2.8) - t * .07));
  vec2 uv = p / aspect + .5 + (r - .5) * .42 + lean * .04;
  // Three samples a little apart, for a smoke that is soft through and through.
  vec2 drift = (q - .5) * .05;
  vec3 colour = texture2D(picture, uv).rgb;
  colour += texture2D(picture, uv + drift).rgb;
  colour += texture2D(picture, uv - drift).rgb;
  colour /= 3.;
  // Fold the brightness the way smoke thickens and thins.
  colour *= .78 + .5 * smoothstep(.25, .85, r.x);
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

// The picture, cropped to a square around its upper middle and drawn small.
function smallPicture(image) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SOURCE_PIXELS;
  const context = canvas.getContext('2d');
  const side = Math.min(image.naturalWidth, image.naturalHeight);
  const x = (image.naturalWidth - side) / 2;
  const y = Math.max(0, (image.naturalHeight - side) * .32);
  // A see-through picture lies on black, so its edges blur cleanly.
  context.fillStyle = '#000';
  context.fillRect(0, 0, SOURCE_PIXELS, SOURCE_PIXELS);
  context.filter = 'blur(2.5px) saturate(1.15)';
  context.drawImage(image, x, y, side, side, -4, -4, SOURCE_PIXELS + 8, SOURCE_PIXELS + 8);
  return canvas;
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
function startSmoke(canvas, image, host) {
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
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, smallPicture(image));
  const uniform = name => gl.getUniformLocation(program, name);
  const [time, aspect, lean] = ['time', 'aspect', 'lean'].map(uniform);

  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let frame = 0, visible = true, smoothLean = [0, 0];
  const begun = performance.now() - Math.random() * 60000;
  const draw = now => {
    frame = 0;
    // Drawn at half the screen's pixels: the smoke has no detail to lose.
    const scale = Math.min(1, (window.devicePixelRatio || 1) * .5);
    const width = Math.max(1, Math.round(host.clientWidth * scale));
    const height = Math.max(1, Math.round(host.clientHeight * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }
    const ratio = width / height;
    gl.uniform2f(aspect, Math.max(1, ratio), Math.max(1, 1 / ratio));
    const leaning = name => Number(host.style.getPropertyValue(name)) || 0;
    const target = [leaning('--veil-x'), leaning('--veil-y')];
    smoothLean = smoothLean.map((value, index) => value + (target[index] - value) * .04);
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
  const host = useRef(null), canvas = useRef(null);
  const [fallback, setFallback] = useState(false);
  const resolved = identity?.status === 'RESOLVED' ? identity.avatarUrl : null;
  const original = inscapeAvatarUrl(model) || resolved || model.officialProfile.avatarUrl;
  const url = original ? avatarSource([], original, 256) : null;
  useEffect(() => {
    if (!url || !canvas.current) return undefined;
    let stop = null, gone = false;
    setFallback(false);
    loadImage(url).then(image => {
      if (gone) return;
      stop = startSmoke(canvas.current, image, host.current.closest('.composition-profile-card') || host.current);
    }).catch(() => { if (!gone) setFallback(true); });
    return () => { gone = true; stop?.(); };
  }, [url]);
  if (!url) return null;
  return <div ref={host} className="founder-veil" aria-hidden="true" data-fallback={fallback || undefined}>
    {fallback ? <div className="founder-veil-picture" style={{ backgroundImage: `url("${url}")` }} />
      : <canvas ref={canvas} className="founder-veil-smoke" />}
  </div>;
}

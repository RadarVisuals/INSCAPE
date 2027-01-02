import { releaseCanvas } from './releaseCanvas.js';

const VERTEX = `#version 300 es
in vec2 corner;
out vec2 place;
void main() { place = corner * .5 + .5; gl_Position = vec4(corner, 0., 1.); }`;

// Calm enough at this rate, and half the work of every frame.
const FRAME_MS = 40;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'shader');
  return shader;
}

// Draws a slow shader behind a card's words while it is in view, until
// stopped. `density` is how many pixels it draws per CSS pixel; `apply` sets
// the shader's own uniforms from what was last shown. With reduced motion it
// draws one still picture. Throws where WebGL cannot be used, and hides the
// canvas when the browser takes its context away: what lies under it shows.
export function startCardShader(canvas, { fragment, density, uniforms, apply }) {
  const gl = canvas.getContext('webgl2', { antialias: false });
  if (!gl) throw new Error('webgl2');
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('link');
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'corner');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const at = Object.fromEntries(['time', 'size', ...uniforms].map(name => [name, gl.getUniformLocation(program, name)]));
  const motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const began = performance.now() - Math.random() * 60000;
  let frame = 0, last = 0, visible = true, shown = null;
  const paint = now => {
    const scale = density();
    const width = Math.max(1, Math.round(canvas.clientWidth * scale));
    const height = Math.max(1, Math.round(canvas.clientHeight * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }
    gl.uniform1f(at.time, (now - began) / 1000);
    gl.uniform2f(at.size, width, height);
    apply(gl, at, shown, canvas);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const draw = now => {
    frame = 0;
    if (!shown || !visible) return;
    if (now - last >= FRAME_MS) {
      last = now;
      paint(now);
    }
    if (!motion?.matches) frame = requestAnimationFrame(draw);
  };
  const wake = () => {
    last = 0;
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
  const lost = () => { canvas.style.visibility = 'hidden'; };
  canvas.addEventListener('webglcontextlost', lost);
  return {
    show(next) {
      shown = next;
      wake();
    },
    stop() {
      cancelAnimationFrame(frame);
      seen.disconnect();
      resized.disconnect();
      motion?.removeEventListener?.('change', wake);
      canvas.removeEventListener('webglcontextlost', lost);
      releaseCanvas(canvas, gl);
    },
  };
}

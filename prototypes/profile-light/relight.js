// Build the light response once per image. The visible original keeps its full resolution.
function surfaceMap(image) {
  const scale = Math.min(1, 512 / Math.max(image.naturalWidth, image.naturalHeight));
  const map = document.createElement('canvas');
  const w = map.width = Math.max(1, Math.round(image.naturalWidth * scale));
  const h = map.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const ctx = map.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const height = new Float32Array(w * h);
  for (let i = 0; i < height.length; i++) {
    const j = i * 4;
    height[i] = (0.25 * data[j] + 0.62 * data[j + 1] + 0.13 * data[j + 2]) * data[j + 3] / 65025;
  }
  for (let y = 0; y < h; y++) {
    const row = y * w;
    const above = Math.max(0, y - 1) * w;
    const below = Math.min(h - 1, y + 1) * w;
    const farAbove = Math.max(0, y - 5) * w;
    const farBelow = Math.min(h - 1, y + 5) * w;
    for (let x = 0; x < w; x++) {
      const i = row + x;
      const dx = (height[row + Math.max(0, x - 1)] - height[row + Math.min(w - 1, x + 1)]) * 2.8
        + (height[row + Math.max(0, x - 5)] - height[row + Math.min(w - 1, x + 5)]) * 1.65;
      const dy = (height[above + x] - height[below + x]) * 2.8 + (height[farAbove + x] - height[farBelow + x]) * 1.65;
      const length = Math.sqrt(dx * dx + dy * dy + 1);
      data[4 * i] = 128 + 127 * dx / length;
      data[4 * i + 1] = 128 + 127 * dy / length;
    }
  }
  return { data, w, h };
}

const vertex = `
attribute vec2 a_position;
varying vec2 v_uv;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
  v_uv = vec2(0.5 + 0.5 * a_position.x, 0.5 - 0.5 * a_position.y);
}`;

const fragment = `
precision mediump float;
uniform sampler2D u_surface;
uniform vec2 u_scale;
uniform vec2 u_offset;
uniform vec2 u_light;
uniform float u_aspect;
varying vec2 v_uv;
void main() {
  vec4 surface = texture2D(u_surface, u_offset + v_uv * u_scale);
  vec2 slope = (surface.rg * 255.0 - 128.0) / 127.0;
  vec2 ray = (u_light - v_uv) * vec2(u_aspect, 1.0);
  vec2 direction = ray * inversesqrt(dot(ray, ray) + 0.16);
  float relief = dot(slope, direction);
  float beam = 1.0 / (1.0 + dot(ray, ray) * 0.60);
  float rim = smoothstep(0.02, 0.83, relief);
  float shade = smoothstep(0.02, 0.88, -relief);
  float ink = (rim * 0.77 + shade * 0.67) * (0.33 + 0.67 * beam) * surface.a;
  vec3 tone = mix(vec3(0.060, 0.078, 0.094), vec3(1.0, 0.897, 0.723), step(0.0, relief));
  gl_FragColor = vec4(tone, ink);
}`;

export function createRelight(canvas) {
  const gl = canvas.getContext('webgl', {
    alpha: true, premultipliedAlpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power',
  });
  if (!gl) throw new Error('WebGL is unavailable. Showing the original banner.');
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('The light shader is unavailable in this browser.');
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'a_position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE);
  for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR);
  const scale = gl.getUniformLocation(program, 'u_scale');
  const offset = gl.getUniformLocation(program, 'u_offset');
  const light = gl.getUniformLocation(program, 'u_light');
  const aspect = gl.getUniformLocation(program, 'u_aspect');
  let imageRatio = 1;
  let alignY = 0.5;
  return {
    setImage(image, verticalAlign) {
      const { data, w, h } = surfaceMap(image);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
      imageRatio = image.naturalWidth / image.naturalHeight;
      alignY = verticalAlign;
    },
    draw(width, height, x, y) {
      if (!width || !height) return;
      const resolution = Math.min(1, 768 / Math.max(width, height));
      const w = Math.max(1, Math.round(width * resolution));
      const h = Math.max(1, Math.round(height * resolution));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
      const ratio = width / height;
      const sx = Math.min(1, ratio / imageRatio);
      const sy = Math.min(1, imageRatio / ratio);
      gl.uniform2f(scale, sx, sy);
      gl.uniform2f(offset, (1 - sx) * 0.5, (1 - sy) * alignY);
      gl.uniform2f(light, x * 1.6 - 0.3, y * 1.4 - 0.4);
      gl.uniform1f(aspect, ratio);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

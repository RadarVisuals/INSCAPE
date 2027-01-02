import { startCardShader } from '../profile/cardShader.js';

// A dark cloth of long folds that flow very slowly in moonlight.
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 place;
out vec4 paint;
uniform float time;
uniform vec2 size;
// Each turn bends the folds of the last one a little further.
float height(vec2 p, float t) {
  p = mat2(.82, -.57, .57, .82) * p * 1.5;
  for (float i = 1.; i < 5.; i++) {
    p.x += .62 / i * sin(i * 1.35 * p.y + t * 1.1 + i * 1.7);
    p.y += .5 / i * sin(i * 1.15 * p.x - t * .8 + i * 2.3);
  }
  return sin(p.x * 1.1 + p.y * 2.3 + t * .6);
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 screen(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
void main() {
  vec2 p = (place - .5) * size / min(size.x, size.y) * 1.3 + vec2(2., 1.);
  float t = time * .12, step = .003;
  float here = height(p, t);
  vec2 slope = vec2(height(p + vec2(step, 0.), t) - here, height(p + vec2(0., step), t) - here) / step;
  vec3 normal = normalize(vec3(-slope * .28, 1.));
  float moon = max(dot(normal, normalize(vec3(-.35, .8, .42))), 0.);
  float light = .0045 + .125 * pow(moon, 2.4) + .006 * (here + 1.);
  // Less than one step of colour, so the soft slopes show no bands.
  paint = vec4(screen(vec3(light)) + (hash(place * size) - .5) / 255., 1.);
}`;

// Returns what stops it. Throws where WebGL cannot be used.
export function startCloth(canvas) {
  const shader = startCardShader(canvas, { fragment: FRAGMENT, density: () => .5, uniforms: [], apply() {} });
  shader.show(true);
  return () => shader.stop();
}

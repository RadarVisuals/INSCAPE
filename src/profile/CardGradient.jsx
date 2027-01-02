import { useEffect, useMemo, useRef, useState } from 'react';
import { PICTURE_COLOUR } from './identity/domain/profileBrand.js';
import { readPicture, readPictures, useProfilePictureUrl } from './profilePicture.js';
import { startCardShader } from './cardShader.js';
import { gradientGround, quietGround, stillGradient } from './cardGradientColours.js';
import './cardGradient.css';

// Two colours that slowly fold into each other, each with a deeper tone of
// its own so the folds have some depth. Everything is a mix in linear light,
// so no point is lighter or darker than the tones it is made of, and the
// words stay readable (cardGradientColours.js).
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 place;
out vec4 paint;
uniform float time;
uniform vec2 size;
uniform vec3 first;
uniform vec3 second;
uniform float light;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), u.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), u.x), u.y);
}
vec3 deeper(vec3 colour) { return light > .5 ? mix(colour, vec3(1.), .4) : colour * .4; }
vec3 screen(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
void main() {
  vec2 p = place * size / min(size.x, size.y) * .85;
  float t = time * .05;
  vec2 bend = vec2(noise(p + vec2(t, -t * .6)), noise(p + vec2(5.2 - t * .7, 1.3 + t)));
  float fold = noise(p * .9 + bend * 2.1 + vec2(-t * .4, t * .5));
  float depth = noise(p * 1.1 + bend * 1.6 + vec2(9. + t * .3, 4. - t * .5));
  float part = smoothstep(.14, .86, fold);
  float deep = smoothstep(.3, .95, depth);
  vec3 colour = mix(mix(first, second, part), mix(deeper(first), deeper(second), part), deep);
  // Less than one step of colour, so the soft slopes show no bands.
  paint = vec4(screen(colour) + (hash(place * size) - .5) / 255., 1.);
}`;

const GRADIENT = {
  fragment: FRAGMENT,
  // So soft that a third of the size looks the same, at a fraction of the work.
  density: () => .35,
  uniforms: ['first', 'second', 'light'],
  apply(gl, at, { colours, light }) {
    gl.uniform3fv(at.first, colours[0]);
    gl.uniform3fv(at.second, colours[1]);
    gl.uniform1f(at.light, Number(light));
  },
};

// The colours of the picture at url, once it is read.
function usePicturePalette(url) {
  const [read, setRead] = useState(null);
  useEffect(() => {
    let gone = false;
    readPicture(url).then(({ palette }) => { if (!gone) setRead({ url, palette }); });
    return () => { gone = true; };
  }, [url]);
  // The colours from before stay until the next picture is read.
  return readPictures.get(url)?.palette || read?.palette || null;
}

// Behind the words of a card: two colours, slowly moving. The maker's own, as
// they chose them, or those of their picture in quiet tones; `light` says the
// card has dark words.
export default function CardGradient({ model, identity, card, light }) {
  const canvas = useRef(null);
  const shader = useRef(null);
  const own = card.colour !== PICTURE_COLOUR;
  const picture = useProfilePictureUrl(model, identity);
  const palette = usePicturePalette(own ? null : picture);
  const ground = useMemo(() => {
    if (own) return gradientGround(card.colour, card.second);
    return palette && quietGround([palette.accent, palette.second], light);
  }, [own, card.colour, card.second, palette, light]);
  useEffect(() => {
    try { shader.current = startCardShader(canvas.current, GRADIENT); }
    catch (error) { console.warn('The card stays still:', error); }
    return () => {
      shader.current?.stop();
      shader.current = null;
    };
  }, []);
  useEffect(() => {
    if (ground) shader.current?.show(ground);
  }, [ground]);
  return <div className="card-gradient" aria-hidden="true" style={ground ? { background: stillGradient(ground.colours) } : undefined}>
    <canvas ref={canvas} /></div>;
}

// The colours of a maker's own page: one of Inscape's palettes by name, or any
// hue as a number of degrees. The visitor chooses between dark and light.
export const interfacePalettes = Object.freeze({
  charcoal: 'Charcoal',
  oxblood: 'Oxblood',
  saffron: 'Saffron',
  'storm-glass': 'Storm Glass',
  'brass-ink': 'Brass & Ink',
});
export const DEFAULT_PALETTE = 'charcoal';
export const isPalette = value => typeof value === 'string' && Object.hasOwn(interfacePalettes, value);
export const isHue = value => Number.isInteger(value) && value >= 0 && value < 360;
export const isPageColours = value => isPalette(value) || isHue(value);

// A free hue changes only the hue. Inscape fixes how light and how vivid each
// part is, so text stays readable in every colour: [lightness, chroma] in OKLCH.
const STEPS = {
  dark: {
    '--field-low': [.2, .03], '--field-high': [.37, .05],
    '--palette-canvas': [.29, .04], '--palette-glass': [.33, .045], '--palette-ink': [.94, .015], '--palette-accent': [.8, .13],
  },
  light: {
    '--field-low': [.82, .028], '--field-high': [.92, .02],
    '--palette-canvas': [.86, .025], '--palette-glass': [.88, .022], '--palette-ink': [.27, .03], '--palette-accent': [.42, .13],
  },
};

function linearRgb(lightness, chroma, hue) {
  const angle = hue * Math.PI / 180, a = chroma * Math.cos(angle), b = chroma * Math.sin(angle);
  const l = (lightness + .3963377774 * a + .2158037573 * b) ** 3;
  const m = (lightness - .1055613458 * a - .0638541728 * b) ** 3;
  const s = (lightness - .0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + .2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s,
    -.0041960863 * l - .7034186147 * m + 1.707614701 * s,
  ];
}

// Not every screen colour is that vivid in every hue: less vivid until it fits.
function hex([lightness, chroma], hue) {
  let channels = linearRgb(lightness, chroma, hue);
  while (channels.some(channel => channel < 0 || channel > 1)) {
    chroma *= .97;
    channels = linearRgb(lightness, chroma, hue);
  }
  return '#' + channels.map(channel => {
    const encoded = channel <= .0031308 ? 12.92 * channel : 1.055 * channel ** (1 / 2.4) - .055;
    return Math.round(encoded * 255).toString(16).padStart(2, '0');
  }).join('');
}

// What an element needs to stand in these colours: the name inscapeTokens.css
// knows them by, and for a free hue the colours themselves.
export function paintOf(colours, mode) {
  if (!isHue(colours)) return { palette: colours, style: {} };
  return { palette: 'own', style: Object.fromEntries(Object.entries(STEPS[mode]).map(([name, step]) => [name, hex(step, colours)])) };
}

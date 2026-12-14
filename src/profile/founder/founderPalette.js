// The two colours a picture is most about: the most vivid hue, and a second
// vivid hue clearly apart from it. A picture with hardly any colour gives
// silver. Each colour is lifted so it can glow on a dark card.

const SILVER = [222, 228, 238];
const HUES = 12;

function hsv([r, g, b]) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const value = max / 255;
  const saturation = max ? (max - min) / max : 0;
  let hue = 0;
  if (max !== min) {
    if (max === r) hue = ((g - b) / (max - min) + 6) % 6;
    else if (max === g) hue = (b - r) / (max - min) + 2;
    else hue = (r - g) / (max - min) + 4;
  }
  return { hue: hue / 6, saturation, value };
}

function rgb({ hue, saturation, value }) {
  const channel = shift => {
    const k = (shift + hue * 6) % 6;
    return Math.round(255 * value * (1 - saturation * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return [channel(5), channel(3), channel(1)];
}

// Brightens a colour until its strongest channel reaches 225.
function lift(colour) {
  const strongest = Math.max(...colour, 1);
  return colour.map(channel => Math.round(Math.min(255, channel * 225 / strongest)));
}

// pixels: RGBA bytes, as from getImageData.
export function picturePalette(pixels) {
  const bins = Array.from({ length: HUES }, () => ({ weight: 0, sum: [0, 0, 0] }));
  for (let index = 0; index < pixels.length; index += 4) {
    const colour = [pixels[index], pixels[index + 1], pixels[index + 2]];
    const { hue, saturation, value } = hsv(colour);
    const weight = saturation * saturation * value * (value > .12 ? 1 : 0);
    if (!weight) continue;
    const bin = bins[Math.floor(hue * HUES) % HUES];
    bin.weight += weight;
    colour.forEach((channel, at) => { bin.sum[at] += channel * weight; });
  }
  const total = bins.reduce((sum, bin) => sum + bin.weight, 0);
  const ranked = bins.map((bin, at) => ({ ...bin, at })).sort((a, b) => b.weight - a.weight);
  if (!total || total < pixels.length / 4 * .01) return { accent: SILVER, second: SILVER };
  const average = bin => lift(bin.sum.map(channel => channel / bin.weight));
  const first = ranked[0];
  const apart = bin => Math.min(Math.abs(bin.at - first.at), HUES - Math.abs(bin.at - first.at)) >= 2;
  const other = ranked.find(bin => bin.weight > first.weight * .15 && apart(bin));
  const accent = average(first);
  // Without a second hue, a neighbouring hue of the first, as deep: a
  // lighter shade would wash a dark, saturated picture out toward white.
  const own = hsv(accent);
  const neighbour = { ...own, hue: (own.hue + .06) % 1, saturation: Math.min(1, own.saturation * 1.1) };
  const second = other ? average(other) : rgb(neighbour);
  return { accent, second };
}

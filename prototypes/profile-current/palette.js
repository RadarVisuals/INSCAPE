// One tiny, independent read per source. Transparent margins never vote for black.
export function samplePalette(image) {
  const tile = document.createElement('canvas');
  tile.width = 48;
  tile.height = 32;
  const ctx = tile.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, tile.width, tile.height);
  const { data } = ctx.getImageData(0, 0, tile.width, tile.height);
  const groups = new Map();
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b, alpha] = data.subarray(i, i + 4);
    if (alpha < 120) continue;
    const key = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5);
    const group = groups.get(key) || { sum: [0, 0, 0], votes: 0 };
    const weight = alpha / 255;
    group.votes += weight;
    group.sum[0] += r * weight;
    group.sum[1] += g * weight;
    group.sum[2] += b * weight;
    groups.set(key, group);
  }
  if (!groups.size) throw new Error('Empty image');
  const tones = Array.from(groups.values(), group => {
    const rgb = group.sum.map(channel => channel / group.votes / 255);
    const value = Math.max(...rgb);
    const chroma = value - Math.min(...rgb);
    return { rgb, weight: Math.sqrt(group.votes) * (0.12 + value) * (0.75 + 2.5 * chroma) };
  });
  const primary = tones.reduce((a, b) => a.weight >= b.weight ? a : b).rgb;
  const accentScore = ({rgb, weight}) => weight * (0.1 + Math.hypot(...rgb.map((v, i) => v - primary[i]))); 
  const accent = tones.reduce((a, b) => accentScore(a) >= accentScore(b) ? a : b).rgb;
  return { primary, accent };
}

export async function readImage(url, signal) {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  const cancel = () => image.removeAttribute('src');
  signal?.throwIfAborted();
  signal?.addEventListener('abort', cancel, { once: true });
  try {
    image.src = url;
    await image.decode();
    signal?.throwIfAborted();
    return { image, colors: samplePalette(image) };
  } finally { signal?.removeEventListener('abort', cancel); }
}

export async function readProfileSources(address, signal, onImage) {
  const [{ lsp3ProfileIdentityRepository }, { selectProfilePortraitUrl }] = await Promise.all([
    import('../../src/profileIdentity/data/lsp3ProfileIdentityRepository.js'),
    import('../../src/profileIdentity/domain/profileIdentity.js'),
  ]);
  signal.throwIfAborted();
  const profile = await lsp3ProfileIdentityRepository.resolve(address, {signal});
  signal.throwIfAborted();
  if (profile.status !== 'RESOLVED') return;
  const portraitUrl = selectProfilePortraitUrl(profile.profileImageCandidates, 640 * Math.min(devicePixelRatio, 2));
  const sources = [
    ['avatar', profile.profileImageCandidates, portraitUrl],
    ['banner', profile.backgroundImageCandidates, null],
  ];
  await Promise.all(sources.map(async ([role, candidates, preferred]) => {
    const ranked = candidates.filter(c => c.kind === 'URL').sort((a, b) => a.width - b.width);
    for (const url of new Set([preferred, ...ranked.map(c => c.url)].filter(Boolean))) {
      signal.throwIfAborted();
      try {
        const result = await readImage(url, signal);
        signal.throwIfAborted();
        onImage(role, result);
        return;
      } catch { signal.throwIfAborted(); }
    }
  }));
}


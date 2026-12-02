export function decodeImage(url, signal) {
  const image = new Image();
  const cancel = () => image.removeAttribute('src');
  signal.throwIfAborted();
  signal.addEventListener('abort', cancel, { once: true });
  image.src = url;
  return image.decode().then(() => { signal.throwIfAborted(); return url; })
    .finally(() => signal.removeEventListener('abort', cancel));
}

export async function resolveProfileBanner(address, width, signal) {
  const { lsp3ProfileIdentityRepository } = await import('../src/profileIdentity/data/lsp3ProfileIdentityRepository.js');
  const profile = await lsp3ProfileIdentityRepository.resolve(address, { signal });
  signal.throwIfAborted();
  if (profile.status !== 'RESOLVED') throw new Error('The UP metadata could not be loaded.');
  const candidates = profile.backgroundImageCandidates.filter(image => image.kind === 'URL');
  if (!candidates.length) throw new Error('The UP metadata has no banner image URL.');
  const ranked = candidates.sort((a, b) => {
    if ((a.width >= width) !== (b.width >= width)) return a.width >= width ? -1 : 1;
    return a.width >= width ? a.width - b.width : b.width - a.width;
  });
  let banner;
  for (const image of ranked) {
    try { banner = await decodeImage(image.url, signal); break; }
    catch { signal.throwIfAborted(); }
  }
  if (!banner) throw new Error('The UP banner files could not be opened.');
  return { profile, banner };
}

// Localhost uploads go through the live site, which Netlify builds from main
// and so checks documents with the same rules as this code. An old deploy
// preview would reject fields added after it was built.
export const DEVELOPMENT_PUBLICATION_SERVICE = 'https://enterinscape.netlify.app';

export function localPublicationServiceOrigin(value = DEVELOPMENT_PUBLICATION_SERVICE) {
  const service = new URL(value);
  if (service.protocol !== 'https:' || service.origin !== value)
    throw new TypeError('The local publication service must be an HTTPS origin.');
  return service.origin;
}

// Only exact loopback origins are development clients, never arbitrary HTTP
// hosts, LAN addresses, lookalike domains or origins containing a path.
export function isLocalPublicationOrigin(value) {
  try {
    const url = new URL(value);
    return url.origin === value && ['http:', 'https:'].includes(url.protocol)
      && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  } catch { return false; }
}

const PUBLIC_SITE = 'https://www.inscape.id';

// Where visitors open a profile. A page published from a local copy of
// Inscape is live on the public site, so its link leads there.
export function visitorPageUrl(origin, address, articleId) {
  const site = isLocalPublicationOrigin(origin) ? PUBLIC_SITE : origin;
  return `${site}/?view=${address}${articleId ? `&tab=writing&article=${encodeURIComponent(articleId)}` : ''}`;
}

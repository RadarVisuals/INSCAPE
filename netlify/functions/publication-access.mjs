import { PUBLICATION_ACCESS_PATH } from '../../src/publication/domain/uploadAuthorization.js';
import { normalizeProfileAddress } from '../../src/library/config.js';
import { FUNCTION_RESPONSE_SECURITY_HEADERS } from '../../scripts/productionSecurityPolicy.js';
import { readAllowedProfiles } from '../lib/publicationUploadAuth.mjs';

const answer = (body, status = 200) => Response.json(body, {
  status, headers: { ...FUNCTION_RESPONSE_SECURITY_HEADERS, 'cache-control': 'no-store' },
});

// Tells a maker before they start whether this profile can publish. It decides
// nothing: the upload checks the same list again, with a signature.
export function createPublicationAccessHandler({ getAllowed = readAllowedProfiles } = {}) {
  return async function publicationAccess(request) {
    const profile = normalizeProfileAddress(new URL(request.url).searchParams.get('profile'));
    if (!profile) return answer({ error: 'INVALID_PROFILE' }, 422);
    try {
      const allowed = getAllowed();
      return answer({ invited: !allowed || allowed.has(profile) });
    } catch { return answer({ error: 'NOT_CONFIGURED' }, 503); }
  };
}

export default createPublicationAccessHandler();
export const config = { path: PUBLICATION_ACCESS_PATH, method: 'GET' };

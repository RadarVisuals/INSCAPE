import { artworkDocumentResponse } from '../../scripts/artworkDocumentHost.js';

// Static host only: no proxy target, server-side asset fetch, secrets or wallet.
export const handler = async event => ({ statusCode: 200, ...artworkDocumentResponse(event?.rawQuery) });

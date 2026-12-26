import { keccak256 } from 'viem';
import { PROFILE_DOCUMENT_LIMITS } from '../../src/publication/domain/constants.js';
import { createProfileDocumentFilename, isCanonicalProfileDocumentBytes } from '../../src/publication/domain/profileDocumentSerialization.js';
import { parseProfileDocumentJson } from '../../src/publication/domain/profileDocumentValidation.js';
import { ARTICLE_FILE_TYPE, listingOfFile } from '../../src/writing/domain/articleFile.js';
import { isValidCid } from '../../src/publication/domain/cidValidation.js';
import { PUBLICATION_UPLOAD_PATH } from '../../src/publication/domain/uploadAuthorization.js';
import { isLocalPublicationOrigin } from '../../src/publication/domain/publicationOrigin.js';
import { FUNCTION_RESPONSE_SECURITY_HEADERS } from '../../scripts/productionSecurityPolicy.js';
import { UploadServiceError, readUploadPolicy, createUploadChallenge, verifyUploadAuthorization, createProfileSignatureVerifier,
  assertUploadProfileAllowed } from '../lib/publicationUploadAuth.mjs';
import { publicationQuotaStore, createUploadQuota } from '../lib/publicationUploadQuota.mjs';

const PINATA_UPLOAD_URL = 'https://uploads.pinata.cloud/v3/files';
const DEFINITE_REJECTIONS = new Set([400, 401, 403, 413, 415, 422, 429]);
function json(body, status = 200, headers = {}) {
  return Response.json(body, { status, headers: { 'cache-control': 'no-store', ...FUNCTION_RESPONSE_SECURITY_HEADERS, ...headers } });
}
function requestError(code, message, status, retryAfter) {
  return json({ error: { code, message } }, status, retryAfter ? { 'retry-after': String(retryAfter) } : {});
}
async function limitedBytes(request, limit) {
  if (Number(request.headers.get('content-length')) > limit) throw new UploadServiceError('DOCUMENT_TOO_LARGE', `Publication exceeds ${limit} bytes`, 413);
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks = []; let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new UploadServiceError('DOCUMENT_TOO_LARGE', `Publication exceeds ${limit} bytes`, 413);
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}

export function createPinProfileDocumentHandler({
  fetchImpl = fetch, getJwt = () => process.env.PINATA_JWT, getPolicy = readUploadPolicy,
  verifySignature = createProfileSignatureVerifier(), getQuotaStore = publicationQuotaStore, now = Date.now,
} = {}) {
  return async function pinProfileDocument(request) {
    if (!['POST', 'OPTIONS'].includes(request.method)) return requestError('METHOD_NOT_ALLOWED', 'Use POST to upload a publication', 405);
    const url = new URL(request.url);
    const origin = request.headers.get('origin');
    if (!origin || origin !== url.origin && !isLocalPublicationOrigin(origin)) {
      return requestError('ORIGIN_NOT_ALLOWED', 'The upload must originate from this INSCAPE deployment or its local development client', 403);
    }
    const challenge = url.pathname === `${PUBLICATION_UPLOAD_PATH}/challenge`;
    if (!challenge && url.pathname !== PUBLICATION_UPLOAD_PATH && url.pathname !== '/.netlify/functions/pin-profile-document') {
      return requestError('NOT_FOUND', 'Unknown publication endpoint', 404);
    }
    const cors = origin !== url.origin ? { 'access-control-allow-origin': origin,
      'access-control-expose-headers': 'retry-after', vary: 'Origin' } : {};
    if (request.method === 'OPTIONS') {
      const headers = (request.headers.get('access-control-request-headers') || '').toLowerCase().split(',').map(value => value.trim()).filter(Boolean);
      if (request.headers.get('access-control-request-method') !== 'POST'
        || headers.some(value => !['content-type', 'x-inscape-upload-authorization', 'x-inscape-upload-signature'].includes(value))) {
        return requestError('PREFLIGHT_NOT_ALLOWED', 'This publication request is not supported.', 403);
      }
      return new Response(null, { status: 204, headers: { ...FUNCTION_RESPONSE_SECURITY_HEADERS, ...cors,
        'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type, x-inscape-upload-authorization, x-inscape-upload-signature',
        'access-control-max-age': '600', 'cache-control': 'no-store' } });
    }
    const response = await upload(request, origin, challenge);
    for (const [name, value] of Object.entries(cors)) response.headers.set(name, value);
    return response;
  };

  // `cid` is where the document says this file is; anywhere else, readers cannot find it.
  async function pinFile({ text, name, keyvalues, cid: expected }, { jwt, deadline, release }) {
    const form = new FormData();
    form.append('network', 'public');
    form.append('name', name);
    form.append('keyvalues', JSON.stringify(keyvalues));
    form.append('file', new Blob([text], { type: 'application/json' }), name);
    let upstream;
    try {
      upstream = await fetchImpl(PINATA_UPLOAD_URL, { method: 'POST', headers: { authorization: `Bearer ${jwt}` }, body: form,
        signal: AbortSignal.any([deadline, AbortSignal.timeout(45_000)]) });
    } catch {
      // A timeout cannot prove that Pinata did not store the bytes. The durable
      // reservation remains, so another instance cannot submit them a second time.
      console.error('[profile-publication-upload] Upstream outcome unknown');
      throw new UploadServiceError('UPLOAD_OUTCOME_UNKNOWN', 'The upload outcome is unknown. This presentation will not be uploaded again automatically.', 502);
    }
    const reject = async () => {
      try { await release(); } catch { /* Keep the reservation if accounting cannot be confirmed. */ }
      throw new UploadServiceError('IPFS_UPLOAD_REJECTED', 'The upload was rejected. Check the service configuration before authorizing a new attempt.', 502);
    };
    if (!upstream.ok) {
      console.error('[profile-publication-upload] Upstream rejected request', { status: upstream.status });
      if (DEFINITE_REJECTIONS.has(upstream.status)) await reject();
      throw new UploadServiceError('UPLOAD_OUTCOME_UNKNOWN', 'The upload service returned an uncertain result. Check the previous upload before trying another presentation.', 502);
    }
    let payload;
    try { payload = await upstream.json(); } catch { payload = null; }
    const cid = payload?.data?.cid;
    if (typeof cid !== 'string' || !isValidCid(cid)) {
      throw new UploadServiceError('UPLOAD_OUTCOME_UNKNOWN', 'The upload service returned no valid CID. Check the previous upload before trying another presentation.', 502);
    }
    if (expected && cid !== expected) await reject();
    return cid;
  }

  async function upload(request, origin, challenge) {
    if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
      return requestError('UNSUPPORTED_MEDIA_TYPE', 'Expected a canonical JSON publication', 415);
    }
    const deadline = AbortSignal.timeout(55_000);
    try {
      const requestBytes = await limitedBytes(request, challenge ? 1024 : PROFILE_DOCUMENT_LIMITS.maxUploadBytes);
      // An upload is authorized before its document is read: decoding is the
      // costly part, and only a signed profile may ask for it.
      let permit, policy, jwt;
      if (!challenge) {
        const authorization = request.headers.get('x-inscape-upload-authorization');
        const signature = request.headers.get('x-inscape-upload-signature');
        if (!authorization || !signature) throw new UploadServiceError('UPLOAD_AUTH_REQUIRED', 'Authorize this upload with your Universal Profile first.', 401);
        policy = getPolicy();
        jwt = getJwt();
        if (!jwt) throw new UploadServiceError('UPLOAD_NOT_CONFIGURED', 'Public IPFS upload is not configured for this deployment.');
        permit = verifyUploadAuthorization(authorization, { origin, hash: keccak256(requestBytes), bytes: requestBytes.byteLength },
          policy, now());
        assertUploadProfileAllowed(permit.profile, policy);
        await verifySignature(permit, signature);
      }
      // An upload is the document, and on the next line the article it puts online.
      let document, documentText, articleText, article;
      try {
        const raw = new TextDecoder('utf-8', { fatal: true }).decode(requestBytes);
        const lines = raw.split('\n');
        if (lines.length > 2) throw Error();
        [documentText, articleText] = challenge ? [raw] : lines;
        document = challenge ? JSON.parse(raw) : parseProfileDocumentJson(documentText);
        article = articleText === undefined ? null : listingOfFile(articleText, document.articles);
      } catch {
        throw new UploadServiceError('INVALID_PROFILE_DOCUMENT', 'The publication request is invalid.', 422);
      }
      if (challenge) {
        if (!document || Object.keys(document).length !== 3 || !['profile', 'hash', 'bytes'].every(key => Object.hasOwn(document, key))) {
          throw new UploadServiceError('INVALID_UPLOAD_CHALLENGE', 'The upload authorization request is invalid.', 422);
        }
        const policy = getPolicy();
        if (!getJwt()) throw new UploadServiceError('UPLOAD_NOT_CONFIGURED', 'Public IPFS upload is not configured for this deployment.');
        try { return json(createUploadChallenge({ ...document, origin, policy, now: now() })); }
        catch (error) {
          if (error instanceof UploadServiceError) throw error;
          throw new UploadServiceError('INVALID_UPLOAD_CHALLENGE', 'The upload authorization request is invalid.', 422);
        }
      }
      if (!isCanonicalProfileDocumentBytes(document, new TextEncoder().encode(documentText)) || articleText !== undefined && !article) {
        throw new UploadServiceError('NON_CANONICAL_DOCUMENT', 'Upload the exact canonical publication generated by INSCAPE', 422);
      }
      if (document.profile.address !== permit.profile) {
        throw new UploadServiceError('UPLOAD_AUTH_INVALID', 'Upload authorization expired or does not match this presentation. Authorize the upload again.', 401);
      }
      const quota = createUploadQuota({ store: getQuotaStore(deadline), now });
      const reservation = await quota.reserve(permit, policy);
      if (reservation.cid) return json({ cid: reservation.cid }, 200);

      const owner = { application: 'inscape', profile: document.profile.address };
      const pin = file => pinFile(file, { jwt, deadline, release: () => quota.finish(reservation, {}) });
      if (article) await pin({ text: articleText, name: article.file.url.slice(7) + '.json', keyvalues: { ...owner, documentType: ARTICLE_FILE_TYPE }, cid: article.file.url.slice(7) });
      const cid = await pin({ text: documentText, name: createProfileDocumentFilename(document), keyvalues: { ...owner, documentType: document.documentType } });
      try { await quota.finish(reservation, { cid }); }
      catch { throw new UploadServiceError('UPLOAD_OUTCOME_UNKNOWN', 'The upload completed, but its result could not be saved. Check the previous upload before trying another presentation.', 503); }
      return json({ cid }, 201);
    } catch (error) {
      if (error instanceof UploadServiceError) return requestError(error.code, error.message, error.status, error.retryAfter);
      console.error('[profile-publication-upload] Service unavailable');
      return requestError('UPLOAD_UNAVAILABLE', 'The upload service is unavailable. No new request should be retried automatically.', 503);
    }
  }
}

export default createPinProfileDocumentHandler();
export const config = {
  path: ['/api/profile-publications', '/api/profile-publications/challenge'], method: ['POST', 'OPTIONS'],
  // Netlify counts in windows of at most 180 seconds. One publication takes a
  // challenge and an upload: six requests leave room for two retries.
  rateLimit: { action: 'rate_limit', aggregateBy: ['ip'], windowSize: 180, windowLimit: 6 },
};

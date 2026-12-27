import assert from 'node:assert/strict';
import test from 'node:test';
import { createEmptyStudioDraft } from '../src/studio/saving/domain/studioDraft.js';
import { buildProfileDocument } from '../src/publication/domain/profileDocumentBuilder.js';
import { createStudioComposition } from '../src/studio/saving/domain/studioComposition.js';
import { createCompositionCollection } from '../src/studio/saving/domain/compositionCollection.js';
import { buildCompositionPublication, buildGalleryRemoval, compositionPublicationCandidates, resolvePublicationBaseline } from '../src/publication/domain/compositionPublication.js';
import { canonicalSerializeProfileDocument } from '../src/publication/domain/profileDocumentSerialization.js';
import { createPinProfileDocumentHandler } from '../netlify/functions/pin-profile-document.mjs';
import { articleFile, articleListing } from '../src/writing/domain/articleFile.js';
import { createWritingArticle } from '../src/writing/domain/writingCollection.js';
import { memoryQuotaStore, uploadTestPolicy, uploadTestChallenge, uploadTestVerifier, UPLOAD_TEST_NOW, UPLOAD_TEST_SIGNER } from './fixtures/publicationUpload.mjs';

const PROFILE = '0x1111111111111111111111111111111111111111';
const CID = 'QmYwAPJzv5CZsnAzt8auVZRnGi2CWF7rP3pVYdWrJwEmQw';

function publication() {
  return buildProfileDocument({
    profileAddress: PROFILE,
    assetRecords: [],
    profileIdentity: { name: 'INSCAPE test' },
    documentId: 'profile:netlify-upload', revision: 1, createdAt: 1, exportedAt: 2,
    studioDraft: createEmptyStudioDraft(PROFILE, { generateId: () => 'home' }),
  });
}

function requestFor(body, overrides = {}) {
  return new Request('https://inscape.example/api/profile-publications', {
    method: 'POST',
    headers: { origin: 'https://inscape.example', 'content-type': 'application/json', ...(overrides.headers || {}) },
    body
  });
}

function studioReplacement() {
  const record = createCompositionCollection(createEmptyStudioDraft(PROFILE));
  const [work] = record.compositions;
  const { version, ...content } = createStudioComposition();
  Object.assign(work.content, content);
  const previousDocument = resolvePublicationBaseline({ status: 'INVALID', errorCode: 'INVALID_DOCUMENT', address: PROFILE },
    PROFILE, { replaceInvalid: true });
  return buildCompositionPublication({
    candidates: compositionPublicationCandidates({ record, assetRecords: [] }),
    selectedIds: [work.id], placements: { [work.id]: ['gallery'] }, includeShared: true, previousDocument,
  });
}

for (const [description, document] of [
  ['replacing an invalid publication with the first Studio canvas in Gallery', studioReplacement()],
  ['an authored profile', publication()],
  ['the verified profile after its last Gallery work was removed', buildGalleryRemoval(publication(), 'composition:main', 3)],
]) test('Netlify accepts the canonical document for ' + description, async () => {
  const body = canonicalSerializeProfileDocument(document);
  const challenge = uploadTestChallenge(document);
  const signature = await UPLOAD_TEST_SIGNER.signMessage({ message: challenge.message });
  let pinataRequest;
  const handler = createPinProfileDocumentHandler({ now: () => UPLOAD_TEST_NOW,
    getPolicy: () => uploadTestPolicy(), getQuotaStore: () => memoryQuotaStore(), verifySignature: uploadTestVerifier(PROFILE),
    getJwt: () => 'server-only-jwt', fetchImpl: async (url, init) => {
    pinataRequest = { url, init };
    return Response.json({ data: { cid: CID } });
  } });
  const response = await handler(requestFor(body, { headers: {
    'x-inscape-upload-authorization': challenge.authorization, 'x-inscape-upload-signature': signature,
  } }));
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { cid: CID });
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(response.headers.get('permissions-policy'), 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.match(response.headers.get('content-security-policy'), /default-src 'none'/u);
  assert.match(response.headers.get('content-security-policy'), /frame-ancestors 'none'/u);
  assert.equal(pinataRequest.url, 'https://uploads.pinata.cloud/v3/files');
  assert.equal(pinataRequest.init.headers.authorization, 'Bearer server-only-jwt');
  assert.equal(pinataRequest.init.body.get('network'), 'public');
  assert.equal(await pinataRequest.init.body.get('file').text(), body);
});

test('Netlify publication upload rejects cross-origin, unauthorized, and unconfigured requests before Pinata', async () => {
  const body = canonicalSerializeProfileDocument(publication());
  let calls = 0;
  const handler = createPinProfileDocumentHandler({ getPolicy: () => uploadTestPolicy(), getJwt: () => '', fetchImpl: async () => { calls += 1; } });
  const crossOrigin = await handler(requestFor(body, { headers: { origin: 'https://attacker.example' } }));
  assert.equal(crossOrigin.status, 403);
  const unauthorized = await handler(requestFor(JSON.stringify(publication(), null, 2)));
  assert.equal(unauthorized.status, 401);
  const unconfigured = await handler(requestFor(body, { headers: {
    'x-inscape-upload-authorization': 'fixture', 'x-inscape-upload-signature': '0xaa',
  } }));
  assert.equal(unconfigured.status, 503);
  assert.equal(calls, 0);
});

test('Netlify publication upload reads no document, credential or Pinata without authorization', async () => {
  const canonicalBytes = new TextEncoder().encode(canonicalSerializeProfileDocument(publication()));
  const bytes = new Uint8Array(canonicalBytes.byteLength + 3);
  bytes.set([0xef, 0xbb, 0xbf]);
  bytes.set(canonicalBytes, 3);
  let credentialReads = 0;
  let pinataCalls = 0;
  const handler = createPinProfileDocumentHandler({
    getJwt: () => { credentialReads += 1; return 'server-only-jwt'; },
    fetchImpl: async () => { pinataCalls += 1; return Response.json({ data: { cid: CID } }); },
  });

  const response = await handler(requestFor(bytes));
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error.code, 'UPLOAD_AUTH_REQUIRED');
  assert.equal(credentialReads, 0);
  assert.equal(pinataCalls, 0);
});

test('Netlify publication upload asks for authorization before decoding any v1-v10 shape', async () => {
  let credentialReads = 0;
  let pinataCalls = 0;
  const handler = createPinProfileDocumentHandler({
    getJwt: () => { credentialReads += 1; return 'server-only-jwt'; },
    fetchImpl: async () => { pinataCalls += 1; return Response.json({ data: { cid: CID } }); },
  });
  for (let version = 1; version <= 10; version += 1) {
    const response = await handler(requestFor(JSON.stringify({ ...publication(), version })));
    assert.equal(response.status, 401);
    assert.equal((await response.json()).error.code, 'UPLOAD_AUTH_REQUIRED');
  }
  assert.equal(credentialReads, 0);
  assert.equal(pinataCalls, 0);
});

async function uploadWithArticle(articleText, { pinnedArticleCid } = {}) {
  const article = createWritingArticle('2026-12-26T10:00:00.000Z', 'article:one');
  article.article.title = 'Stairs';
  article.introduction = 'Down';
  const listing = articleListing(article);
  const document = { ...publication(), articles: [listing] };
  const documentText = canonicalSerializeProfileDocument(document);
  const body = `${documentText}\n${articleText ?? articleFile(article).text}`;
  const challenge = uploadTestChallenge(document, { body });
  const signature = await UPLOAD_TEST_SIGNER.signMessage({ message: challenge.message });
  const pinned = [];
  const handler = createPinProfileDocumentHandler({ now: () => UPLOAD_TEST_NOW,
    getPolicy: () => uploadTestPolicy(), getQuotaStore: () => memoryQuotaStore(), verifySignature: uploadTestVerifier(PROFILE),
    getJwt: () => 'server-only-jwt', fetchImpl: async (_url, init) => {
      pinned.push(await init.body.get('file').text());
      return Response.json({ data: { cid: pinned.length === 1 ? pinnedArticleCid || listing.file.url.slice(7) : CID } });
    } });
  const response = await handler(requestFor(body, { headers: {
    'x-inscape-upload-authorization': challenge.authorization, 'x-inscape-upload-signature': signature,
  } }));
  return { response, result: await response.json(), pinned, documentText, article };
}

test('one signature puts an article and the document that lists it on IPFS, the article first', async () => {
  const { response, result, pinned, documentText, article } = await uploadWithArticle();
  assert.equal(response.status, 201);
  assert.deepEqual(result, { cid: CID });
  assert.deepEqual(pinned, [articleFile(article).text, documentText]);
});

test('an article that is not the one in the document reaches no storage', async () => {
  const other = createWritingArticle('2026-12-26T10:00:00.000Z', 'article:one');
  other.article.title = 'Other words';
  for (const text of [articleFile(other).text, articleFile({ ...other, id: 'article:two' }).text, '{}', '']) {
    const { response, pinned } = await uploadWithArticle(text);
    assert.equal(response.status, 422);
    assert.deepEqual(pinned, []);
  }
});

test('the document stays off IPFS when its article landed at another address', async () => {
  const { response, result, pinned } = await uploadWithArticle(undefined, { pinnedArticleCid: CID });
  assert.equal(response.status, 502);
  assert.equal(result.error.code, 'IPFS_UPLOAD_REJECTED');
  assert.equal(pinned.length, 1);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { encodeDataSourceWithHash } from '@erc725/erc725.js';
import { keccak256 } from 'viem';
import { createEmptyStudioDraft } from '../../studio/saving/domain/studioDraft.js';
import { buildProfileDocument } from '../domain/profileDocumentBuilder.js';
import { canonicalSerializeProfileDocument } from '../domain/profileDocumentSerialization.js';
import {
  PUBLISHED_PROFILE_STATUS,
  createLuksoPublishedProfileRepository,
} from './luksoPublishedProfileRepository.js';

const PROFILE = '0x1111111111111111111111111111111111111111';
const CID = 'QmYwAPJzv5CZsnAzt8auVZRnGi2CWF7rP3pVYdWrJwEmQw';

function stream(bytes) {
  return new Response(new ReadableStream({ start(controller) { controller.enqueue(bytes); controller.close(); } }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

function repositoryFor(document) {
  const text = document?.documentType === 'inscape.profile' ? canonicalSerializeProfileDocument(document) : JSON.stringify(document);
  const bytes = new TextEncoder().encode(text);
  const pointer = encodeDataSourceWithHash({ method: 'keccak256(utf8)', data: keccak256(bytes) }, `ipfs://${CID}`);
  return createLuksoPublishedProfileRepository({
    dataReader: async () => pointer,
    fetchImpl: async () => stream(bytes),
    ipfsGateway: 'https://gateway.test/ipfs/',
  });
}

test('default resolver consumes exact bytes while preserving profile authority and routing behavior', async () => {
  const draft = createEmptyStudioDraft(PROFILE, { generateId: () => 'home' });
  const document = buildProfileDocument({
    assetRecords: [], createdAt: 1, exportedAt: 2, profileAddress: PROFILE,
    profileIdentity: { name: 'Resolved' }, studioDraft: draft,
  });
  const result = await repositoryFor(document).resolve(PROFILE);
  assert.equal(result.status, PUBLISHED_PROFILE_STATUS.RESOLVED);
  assert.deepEqual(result.document, document);

  const mismatch = structuredClone(document);
  mismatch.profile.address = '0x3333333333333333333333333333333333333333';
  mismatch.profile.cachedIdentity.address = mismatch.profile.address;
  const mismatchResult = await repositoryFor(mismatch).resolve(PROFILE);
  assert.equal(mismatchResult.status, PUBLISHED_PROFILE_STATUS.INVALID);
  assert.equal(mismatchResult.errorCode, 'PROFILE_MISMATCH');
});

test('resolver rejects every hash-valid v1-v10 shape without migration', async () => {
  for (let version = 1; version <= 10; version += 1) {
    const result = await repositoryFor({ documentType: 'OS_UNDERNEATH_PROFILE', version }).resolve(PROFILE);
    assert.equal(result.status, PUBLISHED_PROFILE_STATUS.INVALID);
    assert.equal(result.errorCode, 'INVALID_DOCUMENT');
  }
});

test('a publication opens however its JSON was written, as long as the hash on LUKSO matches', async () => {
  const document = buildProfileDocument({
    assetRecords: [], createdAt: 1, exportedAt: 2, profileAddress: PROFILE,
    profileIdentity: { name: 'Another Inscape version' },
    studioDraft: createEmptyStudioDraft(PROFILE, { generateId: () => 'home' }),
  });
  const file = JSON.parse(canonicalSerializeProfileDocument(document));
  const { assets, ...rest } = file;
  const newer = structuredClone(file);
  newer.compositions[0].writtenByNewerVersion = true;
  for (const text of [JSON.stringify(file, null, 2), JSON.stringify({ ...rest, assets }), JSON.stringify(newer)]) {
    assert.notEqual(text, canonicalSerializeProfileDocument(document));
    const bytes = new TextEncoder().encode(text);
    const resolveWithHash = hash => createLuksoPublishedProfileRepository({
      dataReader: async () => encodeDataSourceWithHash({ method: 'keccak256(utf8)', data: hash }, `ipfs://${CID}`),
      fetchImpl: async () => stream(bytes),
      ipfsGateway: 'https://gateway.test/ipfs/',
    }).resolve(PROFILE);
    const result = await resolveWithHash(keccak256(bytes));
    assert.equal(result.status, PUBLISHED_PROFILE_STATUS.RESOLVED);
    assert.deepEqual(result.document, document);
    const altered = await resolveWithHash(keccak256(new Uint8Array([1])));
    assert.equal(altered.errorCode, 'HASH_MISMATCH');
  }
});

test('a profile opens without an article in an earlier form', async () => {
  const document = buildProfileDocument({
    assetRecords: [], createdAt: 1, exportedAt: 2, profileAddress: PROFILE,
    profileIdentity: { name: 'Writer' },
    studioDraft: createEmptyStudioDraft(PROFILE, { generateId: () => 'home' }),
  });
  const file = JSON.parse(canonicalSerializeProfileDocument(document));
  file.articles = [{ id: 'article:earlier', introduction: '', createdAt: file.createdAt, updatedAt: file.createdAt,
    article: { documentType: 'inscape.article', version: 1, title: 'Earlier', content: { type: 'doc', content: [] } } }];
  const result = await repositoryFor(file).resolve(PROFILE);
  assert.equal(result.status, PUBLISHED_PROFILE_STATUS.RESOLVED);
  assert.equal(result.document.articles?.length ?? 0, 0);
  assert.equal(result.document.profile.address, PROFILE);
});

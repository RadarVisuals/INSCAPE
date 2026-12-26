import assert from 'node:assert/strict';
import test from 'node:test';
import { createEmptyStudioDraft } from '../../studio/saving/domain/studioDraft.js';
import { buildProfileDocumentAsset } from '../domain/profileDocumentAsset.js';
import { buildProfileDocument } from '../domain/profileDocumentBuilder.js';
import { createOwnerDraftFromPublishedProfile, ensureProfilePage, hasProfilePage, knownPublication } from './ownerDraftReconciliation.js';
import { compositionDocument } from '../domain/publishedCompositions.js';
const first = doc => compositionDocument(doc, doc.compositions[0]);

const PROFILE = '0x1111111111111111111111111111111111111111';
const ASSET = '42:0x2222222222222222222222222222222222222222:0x01';

function publication(revision = 1, title = 'PUBLISHED HOME') {
  const draft = createEmptyStudioDraft(PROFILE, { generateId: () => 'published-home' });
  const source = {
      id: ASSET, chainId: 42, contractAddress: '0x2222222222222222222222222222222222222222',
      tokenId: '0x01', standard: 'LSP8', name: 'Published asset', description: '', collectionName: null,
      originalImageUrl: 'https://example.com/art.png', imageUrl: null, thumbnailUrl: null,
      imageWidth: 100, imageHeight: 100, creators: [], attributes: [],
    };
  draft.imageModules = [{ id: 'image:work', name: title, visibility: 'PUBLIC', width: 100, height: 100,
    artwork: { id: 'artwork:work', crop: null, transform: { mirrorX: false, mirrorY: false, quarterTurns: 0 },
      asset: buildProfileDocumentAsset(source, ASSET) } }];
  return buildProfileDocument({
    createdAt: 1, exportedAt: revision + 1, profileAddress: PROFILE, profileIdentity: {}, revision,
    studioDraft: draft,
  });
}

test('a published v9 document reconstructs a valid editable owner draft', () => {
  const draft = createOwnerDraftFromPublishedProfile(first(publication()));
  assert.equal(draft.profileAddress, PROFILE);
  assert.equal(draft.imageModules[0].name, 'PUBLISHED HOME');
  assert.equal(draft.imageModules[0].artwork.asset.stableAssetId, ASSET);
  assert.equal(draft.imageModules[0].width, 100);
});

test('restoring a published scape retains alternate media and dimensions', () => {
  const document = publication();
  document.compositions[0].content.imageModules[0].artwork.asset.media = { type: 'image', url: 'https://example.com/alternate.png', width: 900, height: 600 };
  assert.deepEqual(createOwnerDraftFromPublishedProfile(first(document)).imageModules[0].artwork.asset.media,
    { type: 'image', url: 'https://example.com/alternate.png', width: 900, height: 600 });
});

test('the Profile page is opened when there is one, made when there is none, and never made while that is unknown', () => {
  const landing = 'composition:landing';
  const studio = ids => {
    let made = 0;
    return { made: () => made, getProfileAddress: () => PROFILE, listCompositions: () => ids.map(id => ({ id })),
      createLanding: () => { made++; return landing; } };
  };
  const local = studio([landing]);
  assert.equal(ensureProfilePage(local, { status: 'ERROR' }), landing);
  assert.equal(local.made(), 0);

  const document = publication();
  document.compositions[0].id = landing;
  const elsewhere = studio([]);
  assert.equal(ensureProfilePage(elsewhere, { status: 'RESOLVED', document }), landing);
  assert.equal(hasProfilePage(elsewhere, { status: 'RESOLVED', document }), true);
  assert.equal(elsewhere.made(), 0, 'the published page is recovered, not replaced');

  const fresh = studio([]);
  assert.equal(hasProfilePage(fresh, { status: 'RESOLVED', document: publication() }), false);
  assert.equal(ensureProfilePage(fresh, { status: 'UNAVAILABLE', address: PROFILE }), landing);
  assert.equal(fresh.made(), 1);

  for (const resolution of [{ status: 'LOADING' }, { status: 'ERROR' }]) {
    const unknown = studio([]);
    assert.throws(() => ensureProfilePage(unknown, resolution), /could not check/);
    assert.equal(unknown.made(), 0);
  }
});

test('an unreadable publication is read again before something is made, a known one is not', async () => {
  const store = { getProfileAddress: () => PROFILE };
  const online = { status: 'RESOLVED', document: publication() };
  let reads = 0;
  const readAgain = async () => { reads++; return online; };
  assert.equal(await knownPublication(store, { status: 'ERROR' }, readAgain), online);
  assert.equal(await knownPublication(store, online, readAgain), online);
  assert.equal(reads, 1);
});

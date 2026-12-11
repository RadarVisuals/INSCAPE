import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultCanvasLayout } from './canvasLayout.js';
import { createEmptyStudioDraft } from '../../studio/saving/domain/studioDraft.js';
import { buildProfileDocument } from './profileDocumentBuilder.js';
import {
  canonicalSerializeProfileDocument,
  profileDocumentCanonicalHash,
  profileDocumentContentFingerprint,
  profileDocumentHashInput,
  profileDocumentReconciliationFingerprint,
} from './profileDocumentSerialization.js';
import {
  assertValidProfileDocument,
  parseProfileDocumentJson,
  validateProfileDocument,
} from './profileDocumentValidation.js';
import { reconcileStudioDraftFromProfileDocument } from './profileDocumentReconciliation.js';
import { compositionDocument } from './publishedCompositions.js';
const first = doc => compositionDocument(doc, doc.compositions[0]);
import { createOwnerDraftFromPublishedProfile } from '../storage/ownerDraftReconciliation.js';
import { STUDIO_LIMITS } from '../../studio/saving/domain/studioDraft.js';
import { isValidIdentityCard, resolveIdentityCard } from '../../profile/identity/domain/identityCard.js';
import { cleanBrand } from '../../profile/identity/domain/profileBrand.js';

const PROFILE = '0x1111111111111111111111111111111111111111';
const CONTRACT = '0x2222222222222222222222222222222222222222';
const ASSET = `42:${CONTRACT}:0x01`;
const asset = () => ({
  id: ASSET, chainId: 42, contractAddress: CONTRACT, tokenId: '0x01', standard: 'LSP8',
  name: 'Canonical work', description: 'Public description', collectionName: 'Collection',
  imageUrl: 'https://assets.example/work.png', thumbnailUrl: null, originalImageUrl: null,
  imageWidth: 1600, imageHeight: 900, creators: [{ address: PROFILE, name: 'Creator' }], attributes: [],
  fieldProvenance: { creators: { source: 'LUKSO INDEXER / LSP4 CREATORS', scope: 'tokenId' } },
});
function draft() { return createEmptyStudioDraft(PROFILE); }

function document(overrides = {}) {
  return buildProfileDocument({
    assetRecords: [asset()], createdAt: 1, exportedAt: 2, profileAddress: PROFILE,
    profileIdentity: { name: 'Resident Zero', avatarUrl: 'https://assets.example/avatar.png' },
    revision: 4, studioDraft: draft(), ...overrides,
  });
}

test('Identity chosen image survives the existing public avatar envelope and draft restoration', () => {
  const input = draft();
  const selectedMedia = { url: 'https://assets.example/purple.png', width: 2000, height: 2000 };
  input.identityPresentation.avatar = { mode: 'inscape', stableAssetId: ASSET, shape: 'square', selectedMedia };
  const published = document({ studioDraft: input });
  assert.equal(published.version, 1);
  assert.deepEqual(Object.keys(published.identityPresentation.avatar), ['mode', 'asset', 'shape']);
  assert.equal(published.identityPresentation.avatar.asset.media.url, selectedMedia.url);
  assert.equal(published.identityPresentation.avatar.asset.media.width, 2000);
  assert.deepEqual(reconcileStudioDraftFromProfileDocument(first(published)).identityPresentation.avatar,
    input.identityPresentation.avatar);
  assert.deepEqual(createOwnerDraftFromPublishedProfile(first(published)).identityPresentation.avatar,
    input.identityPresentation.avatar);
  assert.equal(document().identityPresentation.avatar.mode, 'official');
});

test('Identity settings round-trip, empty fields stay private, and legacy cards retain their defaults', () => {
  const input = draft();
  const legacy = document();
  assert.equal(Object.hasOwn(legacy.identityPresentation, 'card'), false);
  assert.equal(resolveIdentityCard(legacy.identityPresentation).background.type, 'plain');
  assert.equal(resolveIdentityCard({ avatar: { mode: 'inscape' } }).background.type, 'clouds');
  input.identityPresentation.card = { version: 1, background: { type: 'clouds', color: '#7020cc', speed: 0.4 }, fields: [
    { id: 'field:location', label: ' Location ', type: 'text', value: 'The Underneath\nLunar Desert' },
    { id: 'field:roles', label: 'Open to', type: 'list', value: [' Collaboration ', '', 'Commissions'] },
    { id: 'field:unfinished', label: '', type: 'text', value: 'UNPUBLISHED EMPTY FIELD' },
    { id: 'field:empty', label: 'Empty', type: 'text', value: '   ' },
  ] };
  const published = document({ studioDraft: input });
  assert.equal(published.version, 1);
  assert.deepEqual(published.identityPresentation.card.background, input.identityPresentation.card.background);
  assert.deepEqual(published.identityPresentation.card.fields.map(field => field.id), ['field:location', 'field:roles']);
  assert.deepEqual(published.identityPresentation.card.fields[1].value, ['Collaboration', 'Commissions']);
  assert.equal(canonicalSerializeProfileDocument(published).includes('UNPUBLISHED EMPTY FIELD'), false);
  assert.equal(input.identityPresentation.card.fields.length, 4, 'publication does not mutate the draft');
  const parsed = parseProfileDocumentJson(canonicalSerializeProfileDocument(published));
  assert.deepEqual(parsed.identityPresentation.card, published.identityPresentation.card);
  for (const restore of [reconcileStudioDraftFromProfileDocument, createOwnerDraftFromPublishedProfile]) {
    assert.deepEqual(restore(first(published)).identityPresentation.card, published.identityPresentation.card);
  }
  const changed = structuredClone(published); changed.identityPresentation.card.background.speed = 0.8;
  assert.notEqual(profileDocumentContentFingerprint(changed), profileDocumentContentFingerprint(published));
  assert.notEqual(profileDocumentCanonicalHash(changed), profileDocumentCanonicalHash(published));
});

test('Profile details are published with the page and come back into the Studio unchanged', () => {
  const input = draft();
  input.identityPresentation.brand = cleanBrand({
    displayName: 'Human Underneath', role: 'Artist · Founder', title: 'Builds rooms for art.',
    logo: { url: 'https://assets.example/logo.png', width: 512, height: 512 }, wordmark: null,
    aliases: [{ name: 'RadarVisuals', url: 'https://radar.example' }, { name: 'HU', url: '' }],
    elsewhere: [{ name: 'Inscape', url: 'https://inscape.example', image: null }],
  });
  const published = document({ studioDraft: input });
  const parsed = parseProfileDocumentJson(canonicalSerializeProfileDocument(published));
  assert.deepEqual(parsed.identityPresentation.brand, input.identityPresentation.brand);
  for (const restore of [reconcileStudioDraftFromProfileDocument, createOwnerDraftFromPublishedProfile]) {
    assert.deepEqual(restore(first(published)).identityPresentation.brand, input.identityPresentation.brand);
  }
  const unsafe = structuredClone(published);
  unsafe.identityPresentation.brand.elsewhere[0].url = 'javascript:alert(1)';
  assert.equal(validateProfileDocument(unsafe).valid, false);
});

test('Identity card boundaries reject executable settings, invalid values and unbounded fields', () => {
  const card = resolveIdentityCard();
  const validField = { id: 'field:one', label: 'Role', type: 'text', value: 'Artist' };
  for (const invalid of [null, {}, { ...card, version: 2 }, { ...card, shader: 'code' },
    ...[1, 6, 2.5, '3', null].map(columns => ({ ...card, columns })),
    { ...card, fields: [{ ...validField, wide: 'yes' }] },
    { ...card, subtitle: 'Unsupported field' },
    { ...card, fields: [{ ...validField, category: 'x'.repeat(61) }] },
    { ...card, background: { ...card.background, type: 'custom-code' } },
    { ...card, background: { ...card.background, color: 'url(https://example.org)' } },
    { ...card, background: { ...card.background, speed: 3 } },
    { ...card, background: { ...card.background, speed: NaN } },
    { ...card, fields: [validField, validField] },
    { ...card, fields: [{ ...validField, value: '\u0000' }] },
    { ...card, fields: [{ ...validField, value: 'x'.repeat(2001) }] },
    { ...card, fields: [{ ...validField, type: 'list', value: Array(17).fill('x') }] },
    { ...card, fields: Array.from({ length: 17 }, (_, index) => ({ ...validField, id: `field:${index}` })) },
    (value) => { value.grids = []; },
    (value) => { value.displays = []; },
  ]) {
    assert.equal(isValidIdentityCard(invalid), false);
    const candidate = document(); candidate.identityPresentation.card = invalid;
    assert.equal(validateProfileDocument(candidate).valid, false);
    const input = draft(); input.identityPresentation.card = invalid;
    assert.throws(() => document({ studioDraft: input }));
  }
});

test('Identity column preferences and wide fields survive publication and restore without changing legacy cards', () => {
  const input = draft();
  const legacy = resolveIdentityCard();
  input.identityPresentation.card = legacy;
  assert.deepEqual(document({ studioDraft: input }).identityPresentation.card, legacy);
  for (const columns of [2, 3, 4, 5]) {
    const card = { ...legacy, columns, fields: [{ id: 'field:exploring', label: 'Exploring', type: 'list', value: ['Motion through code'], wide: true }] };
    input.identityPresentation.card = card;
    const published = parseProfileDocumentJson(canonicalSerializeProfileDocument(document({ studioDraft: input })));
    assert.deepEqual(published.identityPresentation.card, card);
    assert.deepEqual(createOwnerDraftFromPublishedProfile(first(published)).identityPresentation.card, card);
    assert.deepEqual(input.identityPresentation.card, card);
  }
});

test('optional Identity categories round-trip while cards without categories stay unchanged', () => {
  const legacy = resolveIdentityCard();
  const input = draft(); input.identityPresentation.card = legacy;
  assert.deepEqual(document({ studioDraft: input }).identityPresentation.card, legacy);
  const card = { ...legacy, fields: [
    { id: 'field:role', category: 'Practice', label: 'Role', type: 'text', value: 'Artist' },
  ] };
  input.identityPresentation.card = card;
  const published = document({ studioDraft: input });
  assert.equal(validateProfileDocument(published).valid, true);
  assert.deepEqual(published.identityPresentation.card, card);
});

test('builder rejects explicit invalid revisions and strips creators without canonical LSP4 provenance', () => {
  for (const revision of [0, -1, 1.5, '2', NaN]) {
    assert.throws(() => document({ revision }), { code: 'INSCAPE_PROFILE_REVISION_INVALID' });
  }
  const unproven = asset(); delete unproven.fieldProvenance;
  const input = draft();
  input.identityPresentation.avatar = { mode: 'inscape', stableAssetId: ASSET, shape: 'square' };
  const value = document({ assetRecords: [unproven], studioDraft: input });
  assert.deepEqual(value.identityPresentation.avatar.asset.creators, []);
});

test('malformed identity presentation returns structured validation errors without throwing', () => {
  for (const identityPresentation of [null, 'identity', {}, { avatar: null }]) {
    const candidate = structuredClone(document()); candidate.identityPresentation = identityPresentation;
    let result;
    assert.doesNotThrow(() => { result = validateProfileDocument(candidate); });
    assert.equal(result.valid, false);
    assert.ok(result.errors.some(({ path }) => path === 'identityPresentation'));
  }
});

test('v9 validation is exact, v9-only, quantity bounded, and rejects private or legacy leakage', () => {
  const source = document();
  for (const mutate of [
    (value) => { value.version = 8; },
    (value) => { value.documentType = 'OS_UNDERNEATH_PROFILE'; },
    (value) => { value.lattice = {}; },
    (value) => { value.miniApps = []; },
    (value) => { value.canvas = { ...createDefaultCanvasLayout(), miniApps: [] }; },
  ]) {
    const candidate = structuredClone(source);
    mutate(candidate);
    assert.equal(validateProfileDocument(candidate).valid, false);
  }

});

test('v9 raw byte boundary accepts 512 KiB and rejects limit plus one', () => {
  const value = document();
  assert.equal(validateProfileDocument(value, { rawSize: STUDIO_LIMITS.maxJsonBytes }).valid, true);
  assert.ok(validateProfileDocument(value, { rawSize: STUDIO_LIMITS.maxJsonBytes + 1 }).errors
    .some(({ code }) => code === 'document_too_large'));
});

test('canonical serialization and hash input are stable while content/reconciliation fingerprints omit only their authorities', () => {
  const first = document();
  const second = document({ createdAt: 10, exportedAt: 20, revision: 9 });
  const changedCache = document({ createdAt: 10, exportedAt: 20, revision: 9,
    profileIdentity: { name: 'Changed cached identity' } });
  assert.deepEqual(parseProfileDocumentJson(canonicalSerializeProfileDocument(first)), first);
  assert.deepEqual(profileDocumentHashInput(first), new TextEncoder().encode(canonicalSerializeProfileDocument(first)));
  assert.match(profileDocumentCanonicalHash(first), /^0x[0-9a-f]{64}$/u);
  assert.equal(profileDocumentContentFingerprint(first), profileDocumentContentFingerprint(second));
  assert.equal(profileDocumentReconciliationFingerprint(first), profileDocumentReconciliationFingerprint(second));
  assert.notEqual(profileDocumentContentFingerprint(first), profileDocumentContentFingerprint(changedCache));
  assert.equal(profileDocumentReconciliationFingerprint(first), profileDocumentReconciliationFingerprint(changedCache));
  assert.throws(() => parseProfileDocumentJson(JSON.stringify({ ...first, version: 8 })));
});

test('publications and restored drafts omit the retired Display schema', () => {
  const snapshot = document();
  for (const key of ['artboard', 'geometry', 'appearance', 'grids', 'displays']) {
    assert.equal(Object.hasOwn(snapshot, key), false);
  }
  const restored = reconcileStudioDraftFromProfileDocument(first(snapshot));
  assert.equal(Object.hasOwn(restored, 'grids'), false);
  assert.deepEqual(restored.identityPresentation.alias, snapshot.identityPresentation.alias);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { buildProfileDocumentAsset } from '../../../publication/domain/profileDocumentAsset.js';
import {
  STUDIO_DRAFT_VERSION,
  STUDIO_LIMITS,
  createEmptyStudioDraft,
  createStudioGridId,
  validateStudioDraft,
} from './studioDraft.js';

const PROFILE = '0x1111111111111111111111111111111111111111';
const createDraft = () => createEmptyStudioDraft(PROFILE, { generateId: () => 'home-uuid' });
test('draft starts without retired Lattice fields', () => {
  const draft = createDraft();
  assert.equal(draft.draftVersion, STUDIO_DRAFT_VERSION);
  for (const key of ['artboard', 'geometry', 'appearance']) assert.equal(Object.hasOwn(draft, key), false);
  assert.equal(Object.hasOwn(draft, 'grids'), false);
  assert.equal(validateStudioDraft(draft).valid, true);
});

test('validation is exact and rejects legacy or malformed contract fields', () => {
  for (const mutate of [
    (draft) => { draft.draftVersion = 3; },
    (draft) => { draft.tables = []; },
    (draft) => { draft.appearance = {}; },
    (draft) => { draft.artboard = { aspectWidth: 16, aspectHeight: 9 }; },
    (draft) => { draft.grids = []; },
    (draft) => { draft.displays = []; },
    (draft) => { draft.canvas = { display: {} }; },
  ]) {
    const draft = createDraft();
    mutate(draft);
    assert.equal(validateStudioDraft(draft).valid, false);
  }
});

test('Grid IDs use bounded injected randomness and never timestamp fallback', () => {
  assert.equal(createStudioGridId([], { generateId: () => 'uuid-one' }), 'grid:uuid-one');
  assert.equal(createStudioGridId(['grid:repeat'], {
    generateId: (attempt) => attempt === 1 ? 'repeat' : 'fresh',
  }), 'grid:fresh');
  assert.throws(
    () => createStudioGridId([], { generateId: () => 'bad value' }),
    { code: 'STUDIO_ID_CANDIDATE_INVALID' },
  );
});

test('draft size validation still accepts the exact byte ceiling for native images', () => {
  const draft = createDraft();
  const contractAddress = '0x' + '2'.repeat(40);
  const id = `42:${contractAddress}:0x01`;
  const imageUrl = count => 'data:image/svg+xml;base64,' + Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><desc>' + 'x'.repeat(count) + '</desc><rect width="100" height="100"/></svg>',
  ).toString('base64');
  const asset = buildProfileDocumentAsset({ id, contractAddress, tokenId: '0x01', chainId: 42,
    standard: 'LSP8', name: 'Image', imageUrl: imageUrl(190000), imageWidth: 100, imageHeight: 100 }, id);
  draft.imageModules = [0, 1].map(index => ({ id: `image:test-${index}`, name: 'Image', width: 100, height: 100,
    visibility: 'PRIVATE', artwork: { id: `artwork:test-${index}`, asset: structuredClone(asset), crop: null,
      transform: { quarterTurns: 0, mirrorX: false, mirrorY: false } } }));
  const bytes = () => Buffer.byteLength(JSON.stringify(draft));
  const second = draft.imageModules[1].artwork.asset;
  second.media.url = imageUrl(190000 + 3 * Math.floor((STUDIO_LIMITS.maxJsonBytes - bytes()) / 4));
  second.description = 'x'.repeat(STUDIO_LIMITS.maxJsonBytes - bytes());
  assert.equal(bytes(), STUDIO_LIMITS.maxJsonBytes);
  assert.equal(validateStudioDraft(draft).valid, true);
  second.description += 'x';
  assert.ok(validateStudioDraft(draft).errors.some(error => error.code === 'draft_too_large'));
});

test('a new scape starts empty and landscape, as a grid, or from a template', async () => {
  const { createStudioComposition } = await import('./studioComposition.js');
  assert.deepEqual(createStudioComposition().canvas.area, { left: 0, top: 0, width: 1920, height: 1080 });
  assert.equal(createStudioComposition().cells.length, 0);
  assert.equal(createStudioComposition('grid', { width: 1600, height: 1600 }).canvas.area.width, 1600);
  assert.ok(createStudioComposition('open-spread').cells.length > 0);
  assert.throws(() => createStudioComposition('empty', { width: 0, height: 100 }), /canvas size/);
  assert.throws(() => createStudioComposition('bento'), /template/);
});

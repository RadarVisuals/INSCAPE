import assert from 'node:assert/strict';
import test from 'node:test';
import { validateWorkspaceRows } from './validateWorkspaceRows.js';
import { createEmptyWorkspace } from '../../../library/domain/libraryWorkspace.js';
import { createEmptyStudioDraft } from '../domain/studioDraft.js';
import { curatedSnapshot } from '../../../library/curatedSnapshots.js';
import { createStudioDraft } from '../domain/studioComposition.js';
import { createArticle } from '../../text/domain/article.js';
import { createTextPresentation } from '../../../publication/domain/canvasLayout.js';

const profile = '0x' + 'a'.repeat(40);
const empty = { library:null, compositions:null, textRecovery:null };

test('workspace verification accepts saved drafts without treating draft bytes as a layout cache', () => {
  const free = createEmptyStudioDraft(profile);
  free.texts = [{ id: 'text:private', article: createArticle('Saved work'), visibility: 'PRIVATE' }];
  free.canvas = { texts: [createTextPresentation('text:private')] };
  for (const document of [free, createStudioDraft(profile)]) {
    const rows = { ...empty, compositions: JSON.stringify(document) }, before = structuredClone(rows);
    assert.doesNotThrow(() => validateWorkspaceRows(rows, profile));
    assert.deepEqual(rows, before);
  }
});

test('migration refuses silently dropped folder membership and a mismatched space profile', () => {
  const ws = createEmptyWorkspace(profile);
  assert.doesNotThrow(() => validateWorkspaceRows({...empty, library:JSON.stringify(ws)},profile));
  ws.folders.push({id:'props',name:'Props',assetIds:[1],public:false,createdAt:1,updatedAt:1});
  assert.throws(() => validateWorkspaceRows({...empty,library:JSON.stringify(ws)},profile),/Library folders/);
  const wrong = createEmptyStudioDraft('0x' + 'b'.repeat(40));
  assert.throws(() => validateWorkspaceRows({...empty,compositions:JSON.stringify(wrong)},profile),/scape/);
});

test('new display snapshots carry URL references and exclude inline image bytes', () => {
  const inline = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><path d="M0 0"/></svg>').toString('base64');
  const external = 'https://example.test/thumb.webp';
  const record = curatedSnapshot({id:'42:' + profile + ':contract',chainId:42,contractAddress:profile,
    thumbnailUrl:external,originalImageUrl:inline,imageGroups:[{resourceId:inline,imageUrl:inline,variants:[{url:inline}]}]});
  assert.equal(record.thumbnailUrl,external);
  assert.equal(record.originalImageUrl,null);
  assert.equal(record.imageGroups[0].resourceId,null);
  assert.ok(!JSON.stringify(record).includes('base64'));
});

test('unreadable Writing closes nothing else once it is on the device, and never passes a migration or a backup', () => {
  const rows = { ...empty, writing: JSON.stringify({ documentType: 'inscape-local-writing', version: 99 }) };
  assert.doesNotThrow(() => validateWorkspaceRows(rows, profile, true));
  assert.throws(() => validateWorkspaceRows(rows, profile), /Unsupported Writing record/);
});

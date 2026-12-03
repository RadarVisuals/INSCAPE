import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioDraftStore } from '../../studio/saving/studioDraftStore.js';
import { FIRST_COMPOSITION_ID } from '../../studio/saving/domain/compositionCollection.js';
import { addTextModule, saveTextModule } from '../../studio/text/textSession.js';
import { createProfileDocumentAssetResolver } from '../../publication/domain/profileDocumentAsset.js';
import { OWNER_SYSTEM_WORKFLOW_REVIEW_ASSETS as sources } from '../../studio/editor/editorDevelopmentFixture.js';

test('one Library reference in two Text modules keeps authored text independent across Compositions and reload', () => {
  const profile = `0x${'a'.repeat(40)}`, records = new Map();
  const storage = { getItem: key => records.get(key) ?? null, setItem: (key, value) => records.set(key, value) };
  const store = createStudioDraftStore({ profileAddress: profile, storage });
  const source = createProfileDocumentAssetResolver(sources, { compactContentReference: false })(sources[0].id);
  const originalSource = structuredClone(source);
  const addArticle = () => {
    const id = addTextModule(store.getCompositionScope(), profile);
    const expected = store.getDraft().texts.find(item => item.id === id);
    const article = { ...expected.article, content: { type: 'doc', content: [
      { type: 'artwork', attrs: { asset: source, alt: 'Source artwork', caption: 'Original caption' } },
      { type: 'paragraph', content: [{ type: 'text', text: 'Original paragraph' }] },
    ] } };
    assert.equal(saveTextModule(store.getCompositionScope(), profile, expected, { ...expected, article }), true);
    return store.getDraft().texts.find(item => item.id === id);
  };
  const first = addArticle();
  const secondSpace = store.createComposition('Second source interpretation');
  const second = addArticle();
  const edited = structuredClone(second.article);
  edited.content.content[0].attrs.caption = 'Second caption';
  edited.content.content[1].content[0].text = 'Second paragraph';
  assert.equal(saveTextModule(store.getCompositionScope(), profile, second, { ...second, article: edited }), true);
  edited.content.content[1].content[0].text = 'Caller mutation after save';
  const reopened = createStudioDraftStore({ profileAddress: profile, storage });
  assert.equal(reopened.getCompositionId(), secondSpace);
  const savedSecond = reopened.getDraft().texts[0];
  assert.equal(savedSecond.article.content.content[1].content[0].text, 'Second paragraph');
  assert.equal(savedSecond.article.content.content[0].attrs.asset.stableAssetId,
    first.article.content.content[0].attrs.asset.stableAssetId);
  assert.equal(reopened.switchComposition(FIRST_COMPOSITION_ID), true);
  assert.deepEqual(reopened.getDraft().texts[0], first);
  assert.deepEqual(source, originalSource);
});

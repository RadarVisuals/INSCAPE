import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioDraftStore } from '../../studio/saving/studioDraftStore.js';
import { createCompositionEditorScope } from '../../studio/composition/compositionEditorScope.js';
import { COMPOSITION_LAYOUT_DEFAULTS } from '../../studio/composition/compositionLayoutGenerator.js';
import { CHAPTER_TEMPLATES } from '../../studio/composition/compositionStarters.js';
import { compositionModuleWindow } from '../../studio/composition/compositionEditorDocument.js';
import { compositionPageDocument, compositionChapters } from '../../studio/composition/compositionPages.js';
import { addImageModule } from '../../studio/image/imageModuleSession.js';
import { addTextModule } from '../../studio/text/textSession.js';
import { createCompositionExample } from '../../studio/composition/compositionExample.js';
import { createCanonicalAssetId } from './assetReference.js';
import { createCompositionCollection } from '../../studio/saving/domain/compositionCollection.js';
import { compositionPublicationCandidates, buildCompositionPublication } from './compositionPublication.js';
import { canonicalSerializeProfileDocument } from './profileDocumentSerialization.js';
import { parseProfileDocumentJson, validateProfileDocument } from './profileDocumentValidation.js';
import { compositionDocument, publishedCompositions } from './publishedCompositions.js';
import { publishedCompositionCollection } from '../storage/ownerDraftReconciliation.js';
import { createWritingArticle } from '../../writing/domain/writingCollection.js';
import { assertValidStudioDraft } from '../../studio/saving/domain/studioDraft.js';

// A Profile page of chapters, filled with works and long articles, published
// and read back: by a visitor's pages and by the owner's Studio.
const profile = '0x' + '7'.repeat(40);
const CHAPTERS = 6, PER = 3, WORDS = 8000, DESC = 600, ATTRS = 8;

function artwork(n) {
  const base = createCompositionExample().imageModules[0].artwork;
  const contractAddress = '0x611d3df50a3d930fba0a1f951e9d44bd9d3aea21', tokenId = '0x' + String(n + 1).padStart(64, '0');
  return { ...base, id: 'artwork:w' + n, asset: { ...base.asset, stableAssetId: createCanonicalAssetId({ chainId: 42, contractAddress, tokenId }), tokenId,
    name: 'Work ' + n, description: 'd'.repeat(DESC),
    attributes: Array.from({ length: ATTRS }, (_, i) => ({ key: 'Trait ' + i, value: 'Value ' + i, type: 'string' })),
    media: { ...base.asset.media, url: base.asset.media.url.replace('images-9', 'images-' + n) } } };
}
function longArticle(title) {
  const words = 'the thread bends where the light surfaces and the hand returns to the loom '.split(' ');
  const paragraphs = [title];
  let text = '';
  for (let i = 0; i < WORDS; i++) { text += words[i % words.length] + ' '; if (i % 120 === 119) { paragraphs.push(text.trim()); text = ''; } }
  return { documentType: 'INSCAPEArticle', version: 1, title, font: 'literata',
    content: { type: 'doc', content: paragraphs.map(p => ({ type: 'paragraph', content: [{ type: 'text', text: p }] })) } };
}

test('a house of chapters survives publish -> file -> visitor pages -> Studio restore', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  const root = createStudioDraftStore({ profileAddress: profile, storage }), scope = createCompositionEditorScope(root);
  scope.generateCellLayout({ ...COMPOSITION_LAYOUT_DEFAULTS, columns: 2, rows: 2 }, 7, scope.getGeneration());
  scope.applyStarter('landing', scope.getGeneration());
  const order = ['index', 'explorer', 'collection', 'writing', 'explorer', 'collection'];
  const articles = [longArticle('First long article'), longArticle('Second long article')];
  let work = 0, placedArticles = 0;
  for (let c = 0; c < CHAPTERS; c++) for (let p = 0; p < PER; p++) {
    if (p === 0) scope.editPages('chapter', [scope.getPage(), 'Chapter ' + c], scope.getGeneration());
    else scope.editPages('add', [scope.getPage()], scope.getGeneration());
    const id = order[c % order.length];
    scope.applyStarter(id, scope.getGeneration());
    const template = CHAPTER_TEMPLATES.find(t => t.id === id);
    const cells = scope.getCells();
    cells.forEach((cell, index) => {
      const role = template.cells[index][4];
      const frame = compositionModuleWindow(scope.getComposition(), cell.id);
      const inCell = { ...scope, commitCompletedOperation: (candidate, o) => scope.commitInCell(cell.id, candidate, o) };
      if (['image', 'explore', 'swipe', 'detail'].includes(role)) {
        addImageModule(inCell, profile, { cellId: cell.id, artwork: artwork(role === 'detail' ? work - 1 : work++),
          position: { left: frame.left, top: frame.top }, size: { width: Math.round(frame.width), height: Math.round(frame.height) } });
      }
      if (role === 'text' && (id === 'writing' || id === 'explorer') && placedArticles < 2) {
        addTextModule(inCell, profile, { frame, cellId: cell.id }, { visibility: 'PUBLIC', article: articles[placedArticles++] });
      }
    });
  }
  // The landing: chapter tiles open chapters and a work; the room glows.
  scope.showPage(0);
  const pages = scope.getPages(), chapters = compositionChapters(pages);
  const [, , tile1, tile2] = scope.getCells();
  scope.editBento('cellOpens', [tile1.id, { page: pages[chapters[1].start].id }], scope.getGeneration());
  scope.editBento('cellOpens', [tile2.id, 'work'], scope.getGeneration());
  scope.editBento('settings', [{ room: { glow: true, parallax: true } }], scope.getGeneration());
  scope.editPages('settings', [1, { name: 'Front', transition: 'box', duration: 900 }], scope.getGeneration());

  const full = structuredClone(root.getDraft());
  for (const cell of full.cells) { const texts = cell.members.filter(m => m.startsWith('text:')); if (texts.length) cell.fitText = texts; }
  assert.ok(Array.isArray(full.pages), 'the draft has pages');
  assertValidStudioDraft(full);

  const collection = createCompositionCollection(full);
  const writing = articles.map((article, i) => ({ ...createWritingArticle('2026-12-03T19:20:00.000Z', 'article:a' + i), article }));
  const candidates = compositionPublicationCandidates({ record: collection, assetRecords: [], profile: { name: 'nomad' } });
  const document = buildCompositionPublication({ candidates, selectedIds: [candidates[0].id], includeShared: true, articles: writing, exportedAt: '2026-12-03T19:30:00.000Z' });
  const text = canonicalSerializeProfileDocument(document);
  assert.equal(validateProfileDocument(document).size, new TextEncoder().encode(text).byteLength, 'the size limit measures the file');

  // Each placed article's words are in the file once: its texts name the article.
  const file = JSON.parse(text);
  const placed = file.compositions.flatMap(scape => scape.layers).filter(layer => layer.type === 'text' && layer.article);
  assert.deepEqual(placed.map(layer => layer.article).sort(), ['article:a0', 'article:a1']);
  for (const entry of file.articles) assert.equal(text.split(JSON.stringify(entry.body)).length - 1, 1, entry.title + ' is stored once');

  // Visitor: the file reads back exactly, and every page opens.
  const read = parseProfileDocumentJson(text);
  assert.deepEqual(read, document);
  const entry = publishedCompositions(read)[0], scape = compositionDocument(read, entry);
  assert.deepEqual(scape.pages, full.pages, 'pages, chapter names, placements and opens are published unchanged');
  assert.deepEqual(scape.room, full.room);
  for (const key of ['tile', 'opens', 'details', 'fitText', 'slides', 'swipeLink'])
    assert.deepEqual(scape.cells.map(cell => cell[key]), full.cells.map(cell => cell[key]), key + ' kept on every cell');
  scape.pages.forEach((_, n) => assert.ok(compositionPageDocument(scape, n), 'page ' + n + ' opens for a visitor'));

  // Owner: Studio rebuilt from the publication alone.
  const restored = publishedCompositionCollection(read).compositions[0].content;
  assert.deepEqual(restored.pages, full.pages);
  assert.deepEqual(restored.room, full.room);
  assert.deepEqual(restored.cells, full.cells);
  assert.deepEqual(restored.texts.map(t => t.article), full.texts.map(t => t.article));
  assert.deepEqual(restored.imageModules, full.imageModules);
});

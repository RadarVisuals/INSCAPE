import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioComposition, currentStudioDraft } from '../../studio/saving/domain/studioComposition.js';
import { createEmptyStudioDraft } from '../../studio/saving/domain/studioDraft.js';
import { createCompositionCollection, appendComposition } from '../../studio/saving/domain/compositionCollection.js';
import { createArticle } from '../../studio/text/domain/article.js';
import { compositionPublicationCandidates, buildCompositionPublication } from './compositionPublication.js';
import { canonicalSerializeProfileDocument } from './profileDocumentSerialization.js';
import { parseProfileDocumentJson } from './profileDocumentValidation.js';
import { decodeProfileDocument, encodeProfileDocument } from './profileDocumentFormat.js';
import { createWritingArticle } from '../../writing/domain/writingCollection.js';

const profileAddress = '0x' + '1'.repeat(40);
const CONTRACT = '0x' + '2'.repeat(40);
const asset = (media = 'https://assets.example/work.png') => ({
  stableAssetId: `42:${CONTRACT}:0x01`, network: 'lukso-mainnet', chainId: 42, tokenStandard: 'LSP8', contractAddress: CONTRACT, tokenId: '0x01',
  name: 'Ciliary Loom', description: 'A work', collectionName: 'Human Underneath',
  media: { url: media, width: 1081, height: 1409, type: 'image' }, creators: [], attributes: [],
});

import { DEFAULT_PROFILE_TILE_LAYOUT } from '../../studio/composition/profileTileLayout.js';
import { duplicateCompositionPage } from '../../studio/composition/compositionPages.js';

// A bento scape (cells, a link), a free text, two images of the same NFT, a group and a camera point.

function publication() {
  const draft = createEmptyStudioDraft(profileAddress, { generateId: () => 'first' });
  draft.texts = [{ id: 'text:story', article: createArticle('Linked story'), visibility: 'PUBLIC' }];
  const collection = appendComposition(createCompositionCollection(draft), 'composition:story', 'Story', currentStudioDraft(draft));
  // Two pages: on the second a cell stands further back and the page arrives in a box.
  const bento = duplicateCompositionPage(createStudioComposition('grid'), 0, 'page:two');
  bento.pages[1] = { ...bento.pages[1], name: 'Back room', transition: 'box', duration: 1200,
    placements: bento.pages[1].placements.map((item, index) => index ? item : { ...item, depth: 0.5 }) };
  bento.room = { parallax: true };
  bento.links = [{ id: 'link:story', kind: 'source', source: { profileAddress, compositionId: 'composition:story', moduleId: 'text:story' }, destination: null }];
  bento.cells[0].content = 'link:story';
  bento.cells[1].tile = 'profile';
  bento.cells[1].profileLayout = { ...DEFAULT_PROFILE_TILE_LAYOUT, logo: 'corner', nameSize: 140 };
  bento.cells[0].tile = 'elsewhere';
  Object.assign(bento, { font: 'cormorant', backgroundColor: '#112233', texture: { kind: 'concrete', strength: 0.3 } });
  bento.cells[2].href = 'https://shop.example/prints';
  bento.cells[2].captions = ['Doel, 2021'];
  bento.cells[3].opens = { page: 'page:two' };
  const { version: _version, ...content } = bento;
  const first = collection.compositions[0].content;
  content.texts = first.texts;
  content.canvas.texts = first.canvas.texts;
  content.artworkLayers.push(...first.artworkLayers);
  content.imageModules = ['image:one', 'image:two'].map((id, index) => ({ id, name: 'Loom ' + index, width: 400, height: 300, visibility: 'PUBLIC',
    artwork: { id: 'artwork:' + index, asset: asset(index ? 'https://assets.example/detail.png' : undefined), crop: null, transform: { quarterTurns: 0, mirrorX: false, mirrorY: false } } }));
  content.canvas.imageModules = [{ id: 'image:one', open: true, position: { left: 10, top: 20 } }, { id: 'image:two', open: false, position: { left: 500, top: 20 } }];
  content.artworkLayers.push('image:one', 'image:two');
  content.canvasGroups = [{ id: 'canvas-group:eye', name: 'The eye', visibility: 'PUBLIC', memberIds: ['image:one', 'image:two'] }];
  content.cameraPoints = { startId: 'camera-point:dot', points: [{ id: 'camera-point:dot', name: 'The white dot', view: { left: 10, top: 20, width: 300, height: 200 }, visibility: 'PUBLIC' }], tour: { travel: 2.5, pause: 3 } };
  Object.assign(first, content);
  collection.activeId = collection.compositions[0].id;
  const article = { ...createWritingArticle('2026-12-03T19:20:00.000Z', 'article:bend'), introduction: 'Where does the thread surface?' };
  article.article.title = 'The bend in the thread';
  return buildCompositionPublication({ candidates: compositionPublicationCandidates({ record: collection, assetRecords: [], profile: { name: 'nomad' } }),
    selectedIds: ['composition:main', 'composition:story'], includeShared: true, articles: [article], exportedAt: '2026-12-03T19:30:00.000Z' });
}

test('a publication is written as inscape.profile 1: layers, one canvas object, every NFT once', () => {
  const file = JSON.parse(canonicalSerializeProfileDocument(publication()));
  assert.equal(file.type, 'inscape.profile');
  assert.equal(file.version, 1);
  assert.equal(file.chainId, 42);
  assert.equal(file.profile.cachedIdentity.address, undefined, 'the address is stored once');
  assert.equal(file.assets.length, 1, 'two images of one NFT share one asset entry');
  assert.equal(JSON.stringify(file).match(/"tile":"profile"/gu)?.length, 1, 'the profile card cell is kept');
  assert.equal(JSON.stringify(file).match(/"logo":"corner","logoSize":100,"nameSize":140/gu)?.length, 1, 'the profile tile layout is kept');
  assert.equal(JSON.stringify(file).match(/"tile":"elsewhere"/gu)?.length, 1, 'the Elsewhere cell is kept');
  assert.deepEqual(Object.keys(file.assets[0]).sort(), ['attributes', 'collectionName', 'contract', 'creators', 'description', 'id', 'name', 'standard', 'tokenId']);
  const main = file.compositions.find(item => item.id === 'composition:main');
  assert.equal(main.content, undefined);
  assert.equal(main.artworkLayers, undefined);
  assert.equal(main.canvas.font, 'cormorant', 'the maker\'s font is kept');
  assert.equal(main.canvas.background, '#112233');
  assert.deepEqual(main.canvas.texture, { kind: 'concrete', strength: 0.3 });
  assert.equal(main.layers.filter(layer => layer.cell?.href === 'https://shop.example/prints').length, 1, 'a link tile is kept');
  assert.equal(main.layers.filter(layer => layer.cell?.captions?.[0] === 'Doel, 2021').length, 1, 'a caption is kept');
  const images = main.layers.filter(layer => layer.type === 'image');
  assert.deepEqual(images.map(layer => layer.asset.media.url), ['https://assets.example/work.png', 'https://assets.example/detail.png']);
  assert.deepEqual(images[1].frame, { x: 500, y: 20, width: 400, height: 300 });
  const cell = main.layers.find(layer => layer.cell);
  assert.equal(cell.type, 'shape');
  assert.equal(cell.cell.link.id, 'link:story');
  assert.equal(cell.cell.link.kind, undefined);
  assert.deepEqual(main.canvasGroups[0], { id: 'canvas-group:eye', name: 'The eye', members: ['image:one', 'image:two'] });
  assert.deepEqual(main.cameraPoints.points[0].view, { x: 10, y: 20, width: 300, height: 200 });
  assert.deepEqual(main.cameraPoints.tour, { travel: 2.5, pause: 3 });
  assert.deepEqual(main.canvas.pages[1].name, 'Back room');
  assert.equal(main.canvas.pages[1].placements[0].depth, 0.5);
  assert.deepEqual(main.canvas.room, { parallax: true });
  assert.deepEqual(file.articles[0], { id: 'article:bend', title: 'The bend in the thread', introduction: 'Where does the thread surface?', font: 'literata',
    body: { type: 'doc', content: [{ type: 'paragraph' }] }, createdAt: '2026-12-03T19:20:00.000Z', updatedAt: '2026-12-03T19:20:00.000Z' });
});

test('reading a published file gives back exactly what was published', () => {
  const document = publication();
  const text = canonicalSerializeProfileDocument(document);
  assert.deepEqual(parseProfileDocumentJson(text), document);
  assert.deepEqual(decodeProfileDocument(encodeProfileDocument(document)), document);
});

test('a file written by a newer Inscape opens without the fields this version does not know', () => {
  const document = publication();
  const file = JSON.parse(canonicalSerializeProfileDocument(document));
  const main = file.compositions.find(item => item.id === 'composition:main');
  file.futureSetting = { theme: 'night' };
  main.futureSetting = true;
  main.canvas.sparkle = 'paper';
  main.canvas.frame = { ...main.canvas.frame, glow: 3 };
  main.canvas.bento = { ...main.canvas.bento, rhythm: 'loose' };
  const cellLayer = main.layers.find(layer => layer.cell);
  cellLayer.cell.tilt = 4;
  cellLayer.sparkle = 0.5;
  for (const layer of main.layers.filter(item => item.type !== 'shape')) layer.futureSetting = 1;
  assert.deepEqual(parseProfileDocumentJson(JSON.stringify(file)), document);
});

test('a file is accepted only when every field Inscape knows reads back exactly', () => {
  const file = JSON.parse(canonicalSerializeProfileDocument(publication()));
  const variants = [
    value => { value.version = 11; },
    value => { value.type = 'INSCAPE_PROFILE'; },
    value => { value.assets.push({ ...value.assets[0], id: `42:${CONTRACT}:0x02` }); },
    value => { delete value.compositions[0].layers[0].open; },
    value => { value.compositions[0].layers[0].type = 'video'; },
    value => { value.companions = [{ id: 'companion:one', kind: 'ghost', name: 'Ghost', faces: 'left', asset: null }]; },
  ];
  for (const change of variants) {
    const copy = structuredClone(file);
    change(copy);
    assert.throws(() => parseProfileDocumentJson(JSON.stringify(copy)));
  }
});

test('a small file cannot unfold into a large one while it is read', () => {
  const file = JSON.parse(canonicalSerializeProfileDocument(publication()));
  const main = file.compositions.find(item => item.id === 'composition:main');
  const image = main.layers.find(layer => layer.type === 'image');
  // One work with too many facts is refused before any use copies them.
  const heavy = structuredClone(file);
  heavy.assets[0].attributes = Array.from({ length: 129 }, (_, index) => ({ key: 'k' + index, value: 'v', type: null }));
  assert.throws(() => decodeProfileDocument(heavy), /Invalid entry in assets/);
  // Many uses of a work with many facts stop at the copy budget.
  const many = structuredClone(file);
  many.assets[0].attributes = Array.from({ length: 128 }, (_, index) => ({ key: 'k' + index, value: 'v', type: null }));
  const target = many.compositions.find(item => item.id === 'composition:main');
  target.layers.push(...Array.from({ length: 1000 }, (_, index) => ({ ...structuredClone(image), id: 'image:copy' + index })));
  assert.throws(() => decodeProfileDocument(many), /describes its works too many times/);
});

test('a text that shows a published article names it instead of repeating its words', () => {
  const document = publication();
  const story = document.compositions.find(item => item.id === 'composition:main').content.texts[0];
  story.article.content = structuredClone(document.articles[0].article.content);
  const text = canonicalSerializeProfileDocument(document);
  const layer = JSON.parse(text).compositions.flatMap(scape => scape.layers).find(item => item.id === story.id);
  assert.equal(layer.article, 'article:bend');
  assert.equal(Object.hasOwn(layer, 'body'), false);
  assert.deepEqual(parseProfileDocumentJson(text), document);
});

test('a text cannot name an unknown article or unfold one article too many times', () => {
  const file = encodeProfileDocument(publication());
  const main = file.compositions.find(item => item.id === 'composition:main');
  const story = main.layers.find(layer => layer.type === 'text');
  const unknown = structuredClone(file);
  const lost = unknown.compositions.find(item => item.id === 'composition:main').layers.find(layer => layer.id === story.id);
  delete lost.body;
  lost.article = 'article:missing';
  assert.throws(() => decodeProfileDocument(unknown), /unknown article/);
  const many = structuredClone(file);
  many.articles[0].body = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'w'.repeat(190_000) }] }] };
  const { body: _body, ...named } = { ...story, article: 'article:bend' };
  many.compositions.find(item => item.id === 'composition:main').layers
    .push(...Array.from({ length: 50 }, (_, index) => ({ ...structuredClone(named), id: 'text:copy' + index })));
  assert.throws(() => decodeProfileDocument(many), /repeats its articles too many times/);
});

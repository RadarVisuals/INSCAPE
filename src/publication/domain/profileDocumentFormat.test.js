import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyBrand } from '../../profile/identity/domain/profileBrand.js';
import { createStudioComposition, currentStudioDraft } from '../../studio/saving/domain/studioComposition.js';
import { createEmptyStudioDraft } from '../../studio/saving/domain/studioDraft.js';
import { createCompositionCollection, appendComposition } from '../../studio/saving/domain/compositionCollection.js';
import { createArticle } from '../../studio/text/domain/article.js';
import { compositionPublicationCandidates, buildCompositionPublication, buildWritingPublication } from './compositionPublication.js';
import { canonicalSerializeProfileDocument } from './profileDocumentSerialization.js';
import { parseProfileDocumentJson } from './profileDocumentValidation.js';
import { decodeProfileDocument, encodeProfileDocument } from './profileDocumentFormat.js';
import { createWritingArticle } from '../../writing/domain/writingCollection.js';
import { articleListing } from '../../writing/domain/articleFile.js';

const profileAddress = '0x' + '1'.repeat(40);
const CONTRACT = '0x' + '2'.repeat(40);
const asset = (media = 'https://assets.example/work.png') => ({
  stableAssetId: `42:${CONTRACT}:0x01`, network: 'lukso-mainnet', chainId: 42, tokenStandard: 'LSP8', contractAddress: CONTRACT, tokenId: '0x01',
  name: 'Ciliary Loom', description: 'A work', collectionName: 'Human Underneath',
  media: { url: media, width: 1081, height: 1409, type: 'image' }, creators: [], attributes: [],
});

import { DEFAULT_PROFILE_TILE_LAYOUT } from '../../studio/composition/profileTileLayout.js';

// A bento scape (cells, a link), a free text, two images of the same NFT, a group and a camera point.

function publication() {
  const draft = createEmptyStudioDraft(profileAddress, { generateId: () => 'first' });
  draft.identityPresentation.brand = { ...emptyBrand(), card: { look: 'contours', colour: '#7a2cff' }, colours: 210 };
  draft.texts = [{ id: 'text:story', article: createArticle('Linked story'), visibility: 'PUBLIC' }];
  const collection = appendComposition(createCompositionCollection(draft), 'composition:story', 'Story', currentStudioDraft(draft));
  const bento = createStudioComposition('grid');
  bento.links = [{ id: 'link:story', kind: 'source', source: { profileAddress, compositionId: 'composition:story', moduleId: 'text:story' }, destination: null }];
  bento.cells[0].content = 'link:story';
  bento.cells[1].tile = 'profile';
  bento.cells[1].profileLayout = { ...DEFAULT_PROFILE_TILE_LAYOUT, title: false, founderTempo: 75 };
  bento.cells[0].tile = 'elsewhere';
  Object.assign(bento, { font: 'cormorant', backgroundColor: '#112233', bentoColor: '#445566', texture: { kind: 'concrete', strength: 0.3 } });
  bento.cells[2].href = 'https://shop.example/prints';
  bento.cells[2].captions = ['Doel, 2021'];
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
  content.cameraPoints = { startId: 'camera-point:dot', points: [{ id: 'camera-point:dot', name: 'The white dot', note: 'It was there first.', spot: { left: 40, top: 50 }, view: { left: 10, top: 20, width: 300, height: 200 }, visibility: 'PUBLIC' }], tour: { travel: 2.5, pause: 3 }, color: '#c00d0d' };
  Object.assign(first, content);
  collection.activeId = collection.compositions[0].id;
  const article = { ...createWritingArticle('2026-12-03T19:20:00.000Z', 'article:bend'), introduction: 'Where does the thread surface?' };
  article.article.title = 'The bend in the thread';
  article.article.content.content[0].content = [{ type: 'text', text: 'It bends here.' }];
  const previousDocument = buildCompositionPublication({ candidates: compositionPublicationCandidates({ record: collection, assetRecords: [], profile: { name: 'nomad' } }),
    selectedIds: ['composition:main', 'composition:story'], includeShared: true, exportedAt: '2026-12-03T19:25:00.000Z' });
  return buildWritingPublication({ previousDocument, articles: [articleListing(article)], exportedAt: '2026-12-03T19:30:00.000Z' });
}

test('a publication is written as inscape.profile 1: layers, one canvas object, every NFT once', () => {
  const file = JSON.parse(canonicalSerializeProfileDocument(publication()));
  assert.equal(file.type, 'inscape.profile');
  assert.equal(file.version, 1);
  assert.equal(file.chainId, 42);
  assert.equal(file.profile.cachedIdentity.address, undefined, 'the address is stored once');
  assert.equal(file.assets.length, 1, 'two images of one NFT share one asset entry');
  assert.equal(JSON.stringify(file).match(/"tile":"profile"/gu)?.length, 1, 'the profile card cell is kept');
  const layouts = file.compositions.flatMap(item => item.layers).map(layer => layer.cell?.profileLayout).filter(Boolean);
  assert.deepEqual(layouts, [{ ...DEFAULT_PROFILE_TILE_LAYOUT, title: false, founderTempo: 75 }], 'the profile tile layout is kept');
  assert.deepEqual(file.identityPresentation.brand.card, { look: 'contours', colour: '#7a2cff' }, 'the look of the card is kept');
  assert.equal(JSON.stringify(file).match(/"tile":"elsewhere"/gu)?.length, 1, 'the Elsewhere cell is kept');
  assert.deepEqual(Object.keys(file.assets[0]).sort(), ['attributes', 'collectionName', 'contract', 'creators', 'description', 'id', 'name', 'standard', 'tokenId']);
  const main = file.compositions.find(item => item.id === 'composition:main');
  assert.equal(main.content, undefined);
  assert.equal(main.artworkLayers, undefined);
  assert.equal(main.canvas.font, 'cormorant', 'the maker\'s font is kept');
  assert.equal(main.canvas.background, '#112233');
  assert.equal(main.canvas.bentoBackground, '#445566');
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
  assert.equal(main.cameraPoints.points[0].note, 'It was there first.');
  assert.deepEqual(main.cameraPoints.points[0].spot, { x: 40, y: 50 });
  assert.equal(main.cameraPoints.color, '#c00d0d');
  assert.deepEqual(main.cameraPoints.tour, { travel: 2.5, pause: 3 });
  const { file: where, ...listing } = file.articles[0];
  assert.deepEqual(listing, { id: 'article:bend', title: 'The bend in the thread', introduction: 'Where does the thread surface?',
    opening: [{ text: 'It bends here.' }], createdAt: '2026-12-03T19:20:00.000Z', updatedAt: '2026-12-03T19:20:00.000Z' });
  assert.deepEqual(Object.keys(where), ['url', 'verification'], 'the words stand in a file of their own');
});

test('publishing Writing changes the articles and nothing else that is online', () => {
  const previousDocument = publication();
  const { articles, revision, exportedAt, ...rest } = previousDocument;
  const next = buildWritingPublication({ previousDocument, articles: [], exportedAt: '2026-12-04T10:00:00.000Z' });
  const { revision: nextRevision, exportedAt: _date, ...nextRest } = next;
  assert.deepEqual(nextRest, rest);
  assert.equal(nextRevision, revision + 1);
  assert.throws(() => buildWritingPublication({ previousDocument: null, articles }), /Profile page first/u);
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

test('an article this version cannot read is skipped, and the rest of the profile opens', () => {
  const file = JSON.parse(canonicalSerializeProfileDocument(publication()));
  const [article] = file.articles;
  const older = { id: 'article:older', title: 'Older', introduction: '', font: 'literata', body: { type: 'doc', content: [] },
    createdAt: article.createdAt, updatedAt: article.updatedAt };
  const elsewhere = { ...article, id: 'article:elsewhere', file: { ...article.file, url: 'https://elsewhere.example/article.json' } };
  const document = decodeProfileDocument({ ...file, articles: [older, article, null, elsewhere, article] });
  assert.deepEqual(document.articles, [article]);
  assert.equal(document.compositions.length, 2);
  assert.equal(decodeProfileDocument({ ...file, articles: [older] }).articles, undefined);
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

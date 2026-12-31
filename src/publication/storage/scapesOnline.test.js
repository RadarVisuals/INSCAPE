import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { createStudioDraft } from '../../studio/saving/domain/studioComposition.js';
import { createArticle } from '../../studio/text/domain/article.js';
import { createTextPresentation } from '../domain/canvasLayout.js';
import { appendComposition, createCompositionCollection } from '../../studio/saving/domain/compositionCollection.js';
import { setCompositionCellScape } from '../../studio/composition/scapeTiles.js';
import { createStudioDraftStore } from '../../studio/saving/studioDraftStore.js';
import { buildCompositionPublication, compositionPublicationCandidates } from '../domain/compositionPublication.js';
import { parseProfileDocumentJson } from '../domain/profileDocumentValidation.js';
import { canonicalSerializeProfileDocument } from '../domain/profileDocumentSerialization.js';
import { fingerprint, PROFILE_DETAILS } from '../domain/onlineBasis.js';
import { forgetOnlineBasis } from './onlineBasisStorage.js';
import { openStudioSpace } from './ownerDraftReconciliation.js';
import { takeOnlineVersions } from './takeOnlineVersions.js';
import { compareScapes, rememberComparison, rememberSent } from './scapesOnline.js';

const PROFILE = '0x' + '1'.repeat(40);
const ONE = 'composition:main', TWO = 'composition:two';
const memory = () => {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)), removeItem: key => values.delete(key) };
};

// One browser: its drafts, and what it remembers about the online version.
function computer(start) {
  const own = memory();
  const store = createStudioDraftStore({ profileAddress: PROFILE, storage: own, startEmpty: true });
  const here = work => { globalThis.localStorage = own; return work(); };
  if (start) store.restoreBackup(start, { expectedGeneration: store.getGeneration() });
  const compare = document => here(() => {
    const comparison = compareScapes(store, document);
    rememberComparison(PROFILE, comparison);
    return comparison;
  });
  let clock = Date.parse('2026-12-29T10:00:00Z');
  return { store, compare, here,
    // What it opened is remembered a moment later.
    open: async (id, document) => {
      const opened = here(() => openStudioSpace(store, id, { status: 'RESOLVED', document }));
      await import('./scapesOnline.js');
      await setImmediate();
      return opened;
    },
    take: (ids, document) => here(() => takeOnlineVersions(store, ids, { status: 'RESOLVED', document })),
    say: (id, words) => store.updateSpaceContent(id, draft => ({ ...draft,
      texts: draft.texts.map(text => ({ ...text, article: createArticle(words) })) }), 'Text'),
    words: id => JSON.stringify(store.readComposition(id)?.draft.texts),
    role: about => store.updateProfileWords({ about, tags: [] }),
    // As visitors read it back: through the file, like any other computer.
    publish: (ids, previousDocument = null, includeShared = !previousDocument) => here(() => {
      const candidates = compositionPublicationCandidates({ record: store.getBackupSnapshot(), profile: { name: 'Artist' }, assetRecords: [] });
      const document = buildCompositionPublication({ candidates, selectedIds: ids, previousDocument, includeShared,
        exportedAt: new Date(clock += 60_000 * (1 + (previousDocument?.revision || 0))) });
      if (previousDocument) rememberSent(PROFILE, compareScapes(store, previousDocument), [...ids, ...(includeShared ? [PROFILE_DETAILS] : [])], document);
      return parseProfileDocumentJson(canonicalSerializeProfileDocument(document));
    }) };
}

function twoScapes() {
  const scape = id => {
    const draft = createStudioDraft(PROFILE, 'grid');
    draft.texts.push({ id: `text:${id}`, visibility: 'PUBLIC', article: createArticle(`first words ${id}`) });
    draft.canvas.texts.push(createTextPresentation(`text:${id}`));
    draft.artworkLayers.push(`text:${id}`);
    return draft;
  };
  return appendComposition(createCompositionCollection(scape('one')), TWO, 'Scape 2', scape('two'));
}

beforeEach(() => { globalThis.localStorage = memory(); });

// Two computers that both hold the first publication.
async function sharedStart() {
  const a = computer(twoScapes());
  const first = a.publish([ONE, TWO]);
  assert.deepEqual(a.compare(first).held, {});
  const b = computer();
  assert.equal(await b.open(ONE, first), true);
  assert.equal(await b.open(TWO, first), true);
  assert.deepEqual(b.compare(first).held, {});
  return { a, b, first };
}

test('a scape published elsewhere since is newer online, and one changed here is not', async () => {
  const { a, b, first } = await sharedStart();
  a.say(ONE, 'newer words');
  const second = a.publish([ONE], first);
  assert.deepEqual(a.compare(second).held, {}, 'the computer that published is up to date');
  b.say(TWO, 'changed on b');
  const { held, edited } = b.compare(second);
  assert.deepEqual(held, { [ONE]: 'newer' });
  assert.deepEqual(edited, []);
});

test('taking the online version replaces an untouched scape, and keeps work of your own as a copy', async () => {
  const { a, b, first } = await sharedStart();
  a.say(ONE, 'newer one');
  a.say(TWO, 'newer two');
  const second = a.publish([ONE, TWO], first);
  b.say(TWO, 'words only on b');
  assert.deepEqual(b.compare(second).edited, [TWO]);
  b.take([ONE, TWO], second);
  assert.match(b.words(ONE), /newer one/u);
  assert.match(b.words(TWO), /newer two/u);
  const copies = b.store.listCompositions().filter(item => ![ONE, TWO].includes(item.id));
  assert.deepEqual(copies.map(item => item.name), ['Scape 2 (this device)']);
  assert.match(b.words(copies[0].id), /words only on b/u);
  assert.deepEqual(b.compare(second).held, {});
  b.say(ONE, 'goes on from there');
  assert.deepEqual(b.compare(second).held, {}, 'later changes here are newer again');
});

test('what is private here stays when the online version comes in', async () => {
  const { a, b, first } = await sharedStart();
  b.store.updateSpaceContent(ONE, draft => ({ ...draft,
    texts: [...draft.texts, { id: 'text:secret', visibility: 'PRIVATE', article: createArticle('my secret') }],
    canvas: { ...draft.canvas, texts: [...draft.canvas.texts, createTextPresentation('text:secret')] },
    artworkLayers: [...draft.artworkLayers, 'text:secret'] }), 'Private text');
  a.say(ONE, 'newer one');
  const second = a.publish([ONE], first);
  b.take([ONE], second);
  assert.match(b.words(ONE), /newer one/u);
  assert.match(b.words(ONE), /my secret/u);
});

test('profile details follow the same rule and can be taken over', async () => {
  const { a, b, first } = await sharedStart();
  a.role('New role');
  const second = a.publish([], first, true);
  assert.deepEqual(b.compare(second).held, { [PROFILE_DETAILS]: 'newer' });
  b.take([PROFILE_DETAILS], second);
  assert.match(JSON.stringify(b.store.getSnapshot().identityPresentation), /New role/u);
  assert.match(b.words(ONE), /first words one/u);
  assert.deepEqual(b.compare(second).held, {});
});

test('drafts from before this was remembered are never called older without proof', async () => {
  const { a, b, first } = await sharedStart();
  b.say(ONE, 'changed on b');
  b.here(() => forgetOnlineBasis(PROFILE));
  const { held, edited } = b.compare(first);
  assert.deepEqual(held, { [ONE]: 'unsure' });
  assert.deepEqual(edited, [ONE]);
  a.say(TWO, 'newer two');
  assert.deepEqual(b.compare(a.publish([TWO], first)).held, { [ONE]: 'unsure', [TWO]: 'newer' },
    'the unchanged scape was recognised, so its newer version is too');
});

test('an own publication is recognised after the tab closed, and a held scape stays held', async () => {
  const { a, b, first } = await sharedStart();
  a.say(ONE, 'newer one');
  const second = a.publish([ONE], first);
  b.compare(second);
  b.say(TWO, 'two from b');
  const third = b.publish([TWO], second);
  b.say(TWO, 'and written on');
  assert.deepEqual(b.compare(third).held, { [ONE]: 'newer' });
  assert.match(JSON.stringify(third), /newer one/u);
});

test('a scape opened from online is known at once, also when it is changed right away', async () => {
  const a = computer(twoScapes()), b = computer();
  const first = a.publish([ONE, TWO]);
  const opening = b.open(ONE, first);
  b.say(ONE, 'changed before anything was compared');
  await opening;
  assert.deepEqual(b.compare(first).held, {});
});

test('text as the editor writes it is recognised in what is online', () => {
  const a = computer(twoScapes());
  const paragraph = (attrs, text) => ({ type: 'paragraph', attrs, content: [{ type: 'text', text }] });
  a.store.updateSpaceContent(ONE, draft => ({ ...draft, texts: draft.texts.map(text => ({ ...text,
    article: { ...text.article, content: { type: 'doc', content: [paragraph({}, 'one'), paragraph({ spaceBefore: null, lineHeight: null }, 'two')] } } })) }), 'Text');
  assert.match(a.words(ONE), /"attrs":\{/u);
  const first = a.publish([ONE, TWO]);
  assert.deepEqual(a.compare(first).held, {});
});

test('unreadable memory only makes Inscape ask more', async () => {
  const { b, first } = await sharedStart();
  b.say(ONE, 'changed on b');
  b.here(() => globalThis.localStorage.setItem(`inscape.online-basis.v1:scapes:${PROFILE}`, '{"items":3}'));
  assert.deepEqual(b.compare(first).held, { [ONE]: 'unsure' });
});

test('what a published file rounds, shortens or leaves out is no difference', async () => {
  const picture = 'QmaUwN73deak1Xx7QvekyL4a5B3uQkScxRL9a1KeTCxp5j/one.webp';
  const here = { left: 193.99999999999997, link: null, asset: { stableAssetId: 'x', tokenStandard: 'LSP8', name: 'Old name',
    media: { url: `https://api.universalprofile.cloud/image/${picture}` } } };
  const online = { left: 194, asset: { stableAssetId: 'x', tokenStandard: 'LSP8', name: 'New name',
    media: { url: `https://api.universalprofile.cloud/ipfs/${picture}` } } };
  assert.equal(fingerprint(here), fingerprint(online));
  assert.notEqual(fingerprint(here), fingerprint({ ...online, left: 195 }));
});

test('changed work that was left out of a publication stays as a copy when a newer version is taken', async () => {
  const { a, b, first } = await sharedStart();
  a.say(ONE, 'precious words');
  const second = a.publish([TWO], first);
  a.compare(second);
  b.compare(second);
  b.say(ONE, 'from b');
  const third = b.publish([ONE], second);
  assert.deepEqual(a.compare(third).edited, [ONE]);
  a.take([ONE], third);
  assert.match(a.words(ONE), /from b/u);
  assert.ok(a.store.listCompositions().some(({ id }) => a.words(id).includes('precious words')));
});

test('work that is no longer online does not stay behind in the version that is taken', async () => {
  const { a, b, first } = await sharedStart();
  b.store.updateSpaceContent(ONE, draft => ({ ...draft,
    texts: [{ id: 'text:new', visibility: 'PUBLIC', article: createArticle('new words') }],
    canvas: { ...draft.canvas, texts: [createTextPresentation('text:new')] },
    artworkLayers: [...draft.artworkLayers.filter(id => id !== 'text:one'), 'text:new'] }), 'Other text');
  const second = b.publish([ONE], first);
  a.compare(second);
  a.take([ONE], second);
  assert.deepEqual(a.store.readComposition(ONE).draft.texts.map(text => text.id), ['text:new']);
  assert.deepEqual(a.compare(second).held, {});
});

const PROFILE_SCAPE = compositionId => ({ profileAddress: PROFILE, compositionId });
const changeCells = (computer, change) => computer.store.updateSpaceContent(ONE, change, 'Cells');

test('scape tiles made in another order than they stand are no difference with what is online', () => {
  const a = computer(twoScapes());
  const three = a.store.createComposition('Scape 3');
  const [first, second] = a.store.readComposition(ONE).draft.cells.map(cell => cell.id);
  changeCells(a, draft => setCompositionCellScape(draft, second, PROFILE_SCAPE(TWO)));
  changeCells(a, draft => setCompositionCellScape(draft, first, PROFILE_SCAPE(three)));
  assert.equal(a.store.readComposition(ONE).draft.links.length, 2);
  // After a first publication this device remembers nothing yet.
  const online = a.publish([ONE, TWO, three]);
  a.say(ONE, 'changed after publishing');
  const before = a.compare(online);
  assert.deepEqual(before.held, { [ONE]: 'unsure' }, 'changed work is still told apart');
  a.say(ONE, 'first words one');
  assert.deepEqual(a.compare(online).held, {});
});

test('a tile that shows a scape online takes the place of the work that was in it here', async () => {
  const { a, b, first } = await sharedStart();
  const cell = b.store.readComposition(ONE).draft.cells[0].id;
  const inCell = draft => ({ ...draft, cells: draft.cells.map(item => item.id === cell ? { ...item, members: ['text:one'] } : item) });
  changeCells(a, inCell);
  const withWork = a.publish([ONE], first);
  b.compare(withWork);
  b.take([ONE], withWork);
  assert.deepEqual(b.store.readComposition(ONE).draft.cells[0].members, ['text:one']);
  a.store.updateSpaceContent(ONE, draft => setCompositionCellScape({ ...draft, texts: [],
    canvas: { ...draft.canvas, texts: [] }, artworkLayers: draft.artworkLayers.filter(id => id !== 'text:one'),
    cells: draft.cells.map(item => ({ ...item, members: [] })) }, cell, PROFILE_SCAPE(TWO)), 'Scape tile');
  const withScape = a.publish([ONE], withWork);
  b.compare(withScape);
  b.take([ONE], withScape);
  const taken = b.store.readComposition(ONE).draft;
  assert.ok(taken.cells.find(item => item.id === cell).content);
  assert.deepEqual(taken.texts, []);
});

test('an open place in the grid stays open when the online version is taken', async () => {
  const { a, b, first } = await sharedStart();
  const [{ id: hidden }] = a.store.readComposition(ONE).draft.cells;
  changeCells(a, draft => ({ ...draft, shapes: draft.shapes.map(shape => shape.id === hidden ? { ...shape, visibility: 'PRIVATE' } : shape) }));
  const second = a.publish([ONE], first);
  b.compare(second);
  b.take([ONE], second);
  const frames = store => store.readComposition(ONE).draft.canvas.shapes.filter(shape => shape.id !== hidden);
  assert.deepEqual(frames(b.store), frames(a.store));
  assert.deepEqual(b.compare(second).held, {});
});

test('a note that was removed elsewhere goes, and a private one stays', async () => {
  const point = (id, visibility) => ({ id: `camera-point:${id}`, name: id, view: { left: 0, top: 0, width: 500, height: 400 }, visibility });
  const { a, b, first } = await sharedStart();
  a.store.updateSpaceCameraPoints(ONE, { points: [point('old', 'PUBLIC')], startId: 'camera-point:old' });
  const second = a.publish([ONE], first);
  b.compare(second);
  b.take([ONE], second);
  const { points } = b.store.readComposition(ONE).draft.cameraPoints;
  b.store.updateSpaceCameraPoints(ONE, { points: [...points, point('mine', 'PRIVATE')], startId: 'camera-point:old' });
  a.store.updateSpaceCameraPoints(ONE, { points: [point('new', 'PUBLIC')], startId: null });
  const third = a.publish([ONE], second);
  b.compare(third);
  b.take([ONE], third);
  assert.deepEqual(b.store.readComposition(ONE).draft.cameraPoints.points.map(item => item.name).sort(), ['mine', 'new']);
});

test('private work in a cell that is gone online stays in a copy', async () => {
  const { a, b, first } = await sharedStart();
  const cell = b.store.readComposition(ONE).draft.cells[0].id;
  changeCells(b, draft => ({ ...draft,
    texts: [...draft.texts, { id: 'text:secret', visibility: 'PRIVATE', article: createArticle('my secret') }],
    canvas: { ...draft.canvas, texts: [...draft.canvas.texts, createTextPresentation('text:secret')] },
    artworkLayers: [...draft.artworkLayers, 'text:secret'],
    cells: draft.cells.map(item => item.id === cell ? { ...item, members: ['text:secret'] } : item) }));
  const second = b.publish([ONE], first);
  a.compare(second);
  b.compare(second);
  a.take([ONE], second);
  changeCells(a, draft => ({ ...draft, shapes: draft.shapes.filter(shape => shape.id !== cell),
    canvas: { ...draft.canvas, shapes: draft.canvas.shapes.filter(shape => shape.id !== cell) },
    artworkLayers: draft.artworkLayers.filter(id => id !== cell), cells: draft.cells.filter(item => item.id !== cell) }));
  const third = a.publish([ONE], second);
  assert.deepEqual(b.compare(third).edited, [], 'nothing changed here since the last publication');
  b.take([ONE], third);
  assert.ok(b.store.listCompositions().some(({ id }) => b.words(id).includes('my secret')));
});

test('private work in a cell that shows a scape online stays in a copy', async () => {
  const { a, b, first } = await sharedStart();
  const cell = b.store.readComposition(ONE).draft.cells[0].id;
  changeCells(b, draft => ({ ...draft,
    texts: [...draft.texts, { id: 'text:secret', visibility: 'PRIVATE', article: createArticle('my secret') }],
    canvas: { ...draft.canvas, texts: [...draft.canvas.texts, createTextPresentation('text:secret')] },
    artworkLayers: [...draft.artworkLayers, 'text:secret'],
    cells: draft.cells.map(item => item.id === cell ? { ...item, members: ['text:secret'] } : item) }));
  changeCells(a, draft => setCompositionCellScape(draft, cell, PROFILE_SCAPE(TWO)));
  const second = a.publish([ONE], first);
  b.compare(second);
  b.take([ONE], second);
  const taken = b.store.readComposition(ONE).draft;
  assert.ok(taken.cells.find(item => item.id === cell).content);
  assert.equal(b.words(ONE).includes('my secret'), false);
  assert.ok(b.store.listCompositions().some(({ id }) => id !== ONE && b.words(id).includes('my secret')));
  assert.deepEqual(b.compare(second).held, {});
});

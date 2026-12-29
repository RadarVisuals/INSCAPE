import test from 'node:test';
import assert from 'node:assert/strict';
import { compositionPaintLayout, projectCompositionLayout, solidShape } from './compositionPaintLayout.js';
import { compositionResponsiveLayout, createCompositionEditorDocument, withCompositionModuleWindow } from './compositionEditorDocument.js';
import { createArticle } from '../text/domain/article.js';

test('cell, layer and adjoining paint edges agree at fractional canvas origins and densities', () => {
  const a = { left: 0, top: 0, width: 301.27, height: 168.37 };
  const b = { left: 301.27, top: 0, width: 221.55, height: 168.37 };
  const layout = { gap: 0, windows: { cellA: a, imageA: { ...a }, cellB: b, imageB: { ...b } },
    cells: [{ id: 'cellA', frame: a }, { id: 'cellB', frame: b }] };
  const saved = structuredClone(layout);
  for (const density of [1, 1.25, 1.5, 2]) for (const origin of [{ left: 0, top: .5 }, { left: 13.32, top: 22.47 }]) {
    const result = compositionPaintLayout(layout, density, origin), { cellA, imageA, cellB, imageB } = result.windows;
    assert.deepEqual(imageA, cellA); assert.deepEqual(imageB, cellB);
    assert.ok(Math.abs(cellA.left + cellA.width - cellB.left) < 1e-9);
    for (const rect of [cellA, cellB]) for (const value of [(rect.left + origin.left) * density,
      (rect.top + origin.top) * density, (rect.left + rect.width + origin.left) * density])
      assert.ok(Math.abs(value - Math.round(value)) < 1e-9);
    assert.deepEqual(result.cells.map(cell => cell.frame), [cellA, cellB]);
  }
  assert.deepEqual(layout, saved);
  const gapped = { ...layout, gap: .2, cells: layout.cells.map((cell, index) => ({ ...cell, members: [index ? 'imageB' : 'imageA'] })) };
  assert.deepEqual(compositionPaintLayout(gapped), { ...gapped, seams: {} });
});

test('two touching works outside the cells share one pixel edge, whatever the gap between cells', () => {
  const left = { left: 10.4, top: 7.3, width: 301.27, height: 168.37 };
  const right = { ...left, left: left.left + left.width };
  for (const density of [1, 1.25, 2]) {
    const { windows } = compositionPaintLayout({ gap: 12.5, windows: { left, right }, cells: [] }, density, { left: .3, top: .5 });
    const seam = (windows.right.left + .3) * density;
    assert.ok(Math.abs(windows.left.left + windows.left.width - windows.right.left) < 1e-9);
    assert.ok(Math.abs(seam - Math.round(seam)) < 1e-9);
  }
});

test('images a hairline apart share one edge in both directions, and a real gap stays', () => {
  const windows = { 'image:a': { left: 0, top: 0, width: 600.4, height: 350.2 },
    'image:right': { left: 601, top: 0, width: 600, height: 350 }, 'image:below': { left: 0, top: 351, width: 600, height: 350 },
    'image:apart': { left: 0, top: 705, width: 600, height: 350 } };
  const world = { gap: 0, scale: 1, width: 1201, height: 1055, windows, cells: [] };
  for (const scale of [.37, .6, .83, 1]) for (const density of [1, 1.25, 1.5]) {
    const { windows: painted, seams } = compositionPaintLayout(projectCompositionLayout(world, scale), density);
    const { 'image:a': a, 'image:right': right, 'image:below': below } = painted;
    assert.ok(Math.abs(a.left + a.width - right.left) < 1e-9);
    assert.ok(Math.abs(a.top + a.height - below.top) < 1e-9);
    assert.deepEqual(seams, { 'image:a': { width: true, height: true } });
  }
});

test('images that overlap by less than two painted pixels overlap a little more, and keep their edges', () => {
  const windows = { 'image:a': { left: 0, top: 0, width: 610, height: 400 }, 'image:b': { left: 600, top: 0, width: 600, height: 400 } };
  const world = { gap: 0, scale: 1, width: 1200, height: 400, windows, cells: [] };
  const small = compositionPaintLayout(projectCompositionLayout(world, .1));
  assert.deepEqual(small.seams, { 'image:a': { width: true } });
  assert.equal(small.windows['image:a'].width, 61);
  assert.deepEqual(compositionPaintLayout(world).seams, {});
});

test('a solid shape that touches an image shares its edge and overlaps it', () => {
  const windows = { 'shape:sky': { left: 0, top: 0, width: 1200, height: 649.6 }, 'image:land': { left: 0, top: 650, width: 1200, height: 400 } };
  const world = { gap: 0, scale: 1, width: 1200, height: 1050, windows, cells: [] };
  for (const scale of [.37, .6, .83]) for (const density of [1, 1.25, 1.5]) {
    const painted = compositionPaintLayout(projectCompositionLayout(world, scale), density, undefined, ['shape:sky']);
    const sky = painted.windows['shape:sky'], edge = sky.top + sky.height;
    assert.ok(Math.abs(edge - painted.windows['image:land'].top) < 1e-9);
    assert.ok(Math.abs(edge * density - Math.round(edge * density)) < 1e-9);
    assert.deepEqual(painted.seams, { 'shape:sky': { height: true } });
  }
  assert.ok(solidShape({ color: '#000', opacity: 1 }));
  for (const soft of [{ opacity: .5 }, { blur: 4 }, { kind: 'grid' }, { outline: { width: 2 } }]) assert.ok(!solidShape(soft));
});

test('a work that reaches the edge of a scape ends exactly where the scape does', () => {
  const world = { gap: 12, scale: 1, width: 5131, height: 3934, cells: [], windows: { 'image:a': { left: .9999, top: 0, width: 5130, height: 3933.4 } } };
  for (const scale of [.123, .1784, .37]) for (const density of [1, 1.25, 2]) {
    const { width, height, windows } = compositionPaintLayout(projectCompositionLayout(world, scale), density);
    assert.deepEqual(windows['image:a'], { left: 0, top: 0, width, height });
    assert.ok(Math.abs(height * density - Math.round(height * density)) < 1e-9);
  }
});

test('fitting a preview preserves responsive layout, source text metrics and authored geometry', () => {
  let composition = createCompositionEditorDocument();
  composition.bento = { gap: 0, padding: 0 };
  composition.shapes = ['shape:a', 'shape:b'].map(id => ({ id, color: '#347ca8', opacity: .5 }));
  composition.texts = [{ id: 'text:a', article: createArticle('Preview') }];
  composition.artworkLayers = ['shape:a', 'shape:b', 'text:a'];
  composition.cells = composition.shapes.map((shape, index) => ({ id: shape.id, members: index ? [] : ['text:a'],
    radius: 16, mobile: { columns: 2, height: 200 } }));
  for (const [id, left, top, width, height] of [['shape:a', 0, 0, 720, 900], ['shape:b', 720, 0, 720, 900], ['text:a', 40, 50, 500, 300]])
    composition = withCompositionModuleWindow(composition, id, { left, top, width, height });
  const saved = structuredClone(composition);
  const world = compositionResponsiveLayout(composition, composition.canvas.area.width);
  const before = structuredClone(world);
  for (const scale of [.125, .37, 1, 1.75]) {
    const projected = projectCompositionLayout(world, scale);
    assert.equal(projected.mobile, world.mobile);
    assert.equal(projected.stacked, world.stacked);
    assert.deepEqual(projected.cells.map(cell => cell.id), world.cells.map(cell => cell.id));
    for (const [id, rect] of Object.entries(world.windows)) {
      assert.equal(projected.windows[id].width, rect.width * scale);
      assert.equal(projected.windows[id].height, rect.height * scale);
    }
    for (const density of [1, 1.25, 2]) {
      const painted = compositionPaintLayout(projected, density, { left: 20.25, top: 13.5 });
      assert.equal(painted.mobile, world.mobile);
      assert.equal(painted.stacked, world.stacked);
    }
  }
  assert.deepEqual(world, before);
  assert.deepEqual(composition, saved);
  assert.equal(projectCompositionLayout(world), world);
  const gapped = { ...world, gap: .25 };
  const projected = projectCompositionLayout(gapped, .37);
  assert.equal(projected.gap, .25 * .37);
  assert.deepEqual(compositionPaintLayout(projected, 1.25), { ...projected, seams: {} }, 'positive gutters keep their fractional coverage');
});

test('words on a picture never make it small on a phone, words beside it still get their room', () => {
  const artwork = { asset: { media: { width: 600, height: 600 } }, transform: { quarterTurns: 0, zoom: 1, panX: 0, panY: 0 } };
  const phoneWidth = (image, text) => {
    let value = createCompositionEditorDocument();
    value.bento = { gap: 0, padding: 0 };
    value.shapes = [{ id: 'shape:a', color: '#347ca8', opacity: 1 }];
    value.imageModules = [{ id: 'image:a', artwork }];
    value.texts = [{ id: 'text:a', article: createArticle('Title') }];
    value.artworkLayers = ['shape:a', 'image:a', 'text:a'];
    value.cells = [{ id: 'shape:a', members: ['image:a', 'text:a'], mobile: { columns: 2, height: 200 } }];
    for (const [id, frame] of [['shape:a', { left: 0, top: 0, width: 600, height: 900 }], ['image:a', image], ['text:a', text]])
      value = withCompositionModuleWindow(value, id, frame);
    return compositionResponsiveLayout(value, 390).windows['image:a'].width;
  };
  const picture = { left: 0, top: 150, width: 600, height: 600 };
  assert.ok(phoneWidth(picture, { left: 0, top: 350, width: 600, height: 200 }) > 300);
  const small = { left: 0, top: 150, width: 280, height: 280 };
  assert.ok(phoneWidth(small, { left: 300, top: 150, width: 280, height: 280 }) < 195);
});

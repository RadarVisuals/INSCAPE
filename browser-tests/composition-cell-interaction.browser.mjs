import { addBentoCell, setBentoCellCount } from './fixtures/bento-layout.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { browserExecutable } from '../scripts/browserEnvironment.mjs';
import { openEditorMenu, editorMenu, editorCommand, setEditorSidebarOpen } from './fixtures/editor-menu.mjs';
import { openSharedTool } from './fixtures/shared-tools.mjs';

const origin = process.env.INSCAPE_TEST_ROOT || 'http://127.0.0.1:5217';
const output = process.env.INSCAPE_SCREENSHOT_DIR || '.browser-test-runtime/composition-cell-interaction';
const composition = page => page.evaluate(() => window.nativeCompositionFixture.root.getDraft());
const shape = (page, id) => page.locator(`.shape-instance [data-workbench-view-id="${id}"]`);

for (const width of [1440, 900]) test(`Composition preview restores the editor's mixed artwork and selected layer at ${width}px`, async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(10000);
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === origin) return route.continue();
      const asset = url.hostname === 'raw.githubusercontent.com' && url.pathname.split('/public/')[1];
      return asset ? route.fulfill({ path: 'public/' + asset }) : route.abort();
    });
    await page.goto(`${origin}/browser-tests/composition-layer-order-fixture.html?session=${crypto.randomUUID()}`);
    const layers = await openSharedTool(page, 'Layers');
    const selected = layers.getByRole('button', { name: 'Select White overlay', exact: true });
    await selected.click();
    assert.equal(await selected.getAttribute('aria-pressed'), 'true');
    const play = page.getByRole('button', { name: 'Preview', exact: true });
    const snapshot = () => page.evaluate(() => window.compositionLayerFixture.root.getBackupSnapshot());
    const saved = await snapshot(), editorUrl = page.url();
    const editor = await page.locator('.editor-menu-bar').elementHandle();
    await play.press('Enter');
    const preview = page.getByRole('dialog', { name: 'Composition preview', exact: true });
    const cell = preview.locator('[data-cell-group="shape:cell"]');
    await cell.getByText('Public layered text', { exact: true }).waitFor();
    await cell.locator('[data-layer-id="image:art"]').waitFor();
    await preview.locator('[data-layer-id="shape:overlay"]').waitFor();
    assert.equal(await preview.locator('[data-layer-id="text:private"]').count(), 0);
    assert.equal(await preview.locator('[data-profile-header], .composition-profile, .composition-preview-menu').count(), 0);
    assert.equal(await preview.getByRole('button', { name: 'Page appearance' }).count(), 0);
    assert.equal(await preview.getByRole('slider', { name: 'Preview width' }).count(), 0);
    assert.deepEqual(await snapshot(), saved);
    await page.keyboard.press('Escape');
    await preview.waitFor({ state: 'detached' });
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Preview');
    assert.equal(await editor.evaluate(node => node.isConnected), true);
    assert.equal(await selected.getAttribute('aria-pressed'), 'true');
    assert.equal(page.url(), editorUrl);
    assert.deepEqual(await snapshot(), saved);
  } finally { await browser.close(); }
});

async function setup(viewport = { width: 1440, height: 1000 }) {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  const page = await browser.newPage({ viewport, reducedMotion: 'reduce' }), errors = [];
  page.setDefaultTimeout(10000); page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.route('https://raw.githubusercontent.com/RadarVisuals/INSCAPE/**', route => route.fulfill({ path: 'public/' + new URL(route.request().url()).pathname.split('/public/')[1] }));
  await page.goto(`${origin}/browser-tests/composition-native-editor-fixture.html?session=${crypto.randomUUID()}`);
  await page.getByRole('toolbar', { name: 'Creation tools', exact: true }).waitFor();
  return { browser, page, errors };
}
async function rectangle(page, from = { x: 300, y: 230 }, to = { x: 780, y: 610 }) {
  const before = (await composition(page)).shapes.map(item => item.id);
  await page.locator('main[data-composition-editor]').focus(); await page.keyboard.press('r');
  await page.mouse.move(from.x, from.y); await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 5 }); await page.mouse.up();
  await page.waitForFunction(ids => window.nativeCompositionFixture.root.getDraft().shapes.some(item => !ids.includes(item.id)), before);
  return (await composition(page)).shapes.find(item => !before.includes(item.id)).id;
}
async function cell(page, from, to) {
  const id = await rectangle(page, from, to);
  await shape(page, id).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Turn into cell', exact: true }).click();
  return id;
}
const back = page => page.getByRole('button', { name: 'Back to cells', exact: true });

test('double-click enters an unselected and selected cell, then native inner drawing stays independent', async () => {
  const { browser, page, errors } = await setup();
  try {
    const id = await cell(page), before = (await composition(page)).workbench.shapes[0].window;
    await page.mouse.click(1100, 800);
    await page.mouse.dblclick(540, 420, { delay: 80 }); await back(page).waitFor();
    await page.mouse.click(600, 500); await back(page).waitFor();
    const frame = await shape(page, id).boundingBox();
    const within = (x, y) => ({ x: frame.x + x * frame.width, y: frame.y + y * frame.height });
    const child = await rectangle(page, within(.25, .25), within(.55, .55));
    assert.deepEqual((await composition(page)).cells[0].members, [child]);
    await back(page).click();
    await page.mouse.click(600, 500);
    await page.locator(`[data-editor-cell-surface="${id}"]`).waitFor();
    await page.mouse.dblclick(600, 500, { delay: 80 }); await back(page).waitFor();
    const childBefore = (await composition(page)).workbench.shapes.find(item => item.id === child).window;
    const childBox = await shape(page, child).boundingBox();
    const x = childBox.x + childBox.width / 2, y = childBox.y + childBox.height / 2;
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 40, y + 20, { steps: 5 }); await page.mouse.up();
    await page.waitForFunction(({ id, left }) => window.nativeCompositionFixture.root.getDraft().workbench.shapes.find(item => item.id === id).window.left !== left, { id: child, left: childBefore.left });
    assert.deepEqual((await composition(page)).workbench.shapes.find(item => item.id === id).window, before);
    await page.locator('main[data-composition-editor]').focus(); await page.keyboard.press('Escape');
    await back(page).waitFor({ state: 'detached' });
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('image-covered cells enter on double-click and expose the owning cell settings on right-click', async () => {
  const { browser, page, errors } = await setup();
  try {
    const id = await cell(page);
    await page.evaluate(async id => {
      const { root } = window.nativeCompositionFixture, draft = root.getDraft(), value = draft;
      const { OWNER_SYSTEM_WORKFLOW_REVIEW_ASSETS: assets } = await import('/src/public/ownerSystemWorkflow/ownerSystemWorkflowDevelopmentFixture.js');
      const { createProfileDocumentV9AssetResolver } = await import('/src/profileDocument/domain/profileDocumentV9Asset.js');
      const asset = createProfileDocumentV9AssetResolver(assets)(assets[0].id), frame = value.workbench.shapes.find(item => item.id === id).window;
      value.imageModules = [{ id: 'image:covered-cell', name: 'Cover', width: Math.round(frame.width), height: Math.round(frame.height), visibility: 'PUBLIC',
        artwork: { id: 'artwork:cover', asset, crop: null, transform: { quarterTurns: 0, mirrorX: false, mirrorY: false } } }];
      value.workbench.imageModules = [{ id: 'image:covered-cell', open: true, position: { left: frame.left, top: frame.top } }];
      value.cells[0].members = ['image:covered-cell']; value.artworkLayers = [id, 'image:covered-cell'];
      if (!root.commitCompletedOperation(draft, { expectedGeneration: root.getGeneration() })) throw Error('Invalid image-covered cell sample');
    }, id);
    await page.locator('[data-image-module="image:covered-cell"] .image-module__canvas').waitFor();
    await page.mouse.click(1100, 800); await page.mouse.dblclick(540, 420, { delay: 80 }); await back(page).waitFor();
    assert.equal(await page.locator(`[data-editor-cell="${id}"]`).count(), 1);
    await back(page).click(); await page.mouse.click(1100, 800);
    await page.mouse.click(540, 420, { button: 'right' });
    await page.getByRole('menuitem', { name: 'Bento settings', exact: true }).click();
    await page.getByRole('dialog', { name: 'Bento settings', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Close Bento', exact: true }).click();
    const inspector = await openSharedTool(page, 'Inspector');
    await inspector.getByRole('tab', { name: 'Cell', exact: true }).click();
    await inspector.getByLabel('Cell corner radius (px)', { exact: true }).waitFor();
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('Cell Inspector merges added cells, omits partition controls and saves selected-cell styling', async () => {
  const { browser, page, errors } = await setup();
  try {
    const first = await cell(page);
    const panel = await openSharedTool(page, 'Inspector');
    await panel.getByRole('tab', { name: 'Cell', exact: true }).click();
    const radius = panel.getByLabel('Cell corner radius (px)', { exact: true });
    await radius.fill('32'); await radius.press('Enter');
    assert.equal(await panel.getByRole('button', { name: 'Split cell', exact: true }).count(), 0);
    await page.locator('[data-editor-cell-surface="' + first + '"]').click();
    await addBentoCell(page, 'right', first);
    await page.locator(`[data-editor-cell-surface="${first}"]`).click();
    await openSharedTool(page, 'Inspector');
    await panel.getByRole('tab', { name: 'Cell', exact: true }).click();
    assert.equal((await composition(page)).cells.length, 2);
    assert.equal((await composition(page)).cells[0].id, first);
    await panel.getByRole('button', { name: 'Merge cell', exact: true }).click();
    await page.getByRole('listbox', { name: 'Merge cell', exact: true }).getByRole('option', { name: 'Right', exact: true }).click();
    assert.equal((await composition(page)).cells.length, 1);
    assert.equal((await composition(page)).cells[0].radius, 32);
    await mkdir(output, { recursive: true });
    await page.screenshot({ path: output + '/cell-settings-structure.png', fullPage: true });
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

for (const width of [1440, 900]) test(`Merge below aligns unequal rows with artwork and one Undo at ${width}px`, { timeout: 90000 }, async () => {
  const { browser, page, errors } = await setup({ width, height: 1000 });
  const surface = id => page.locator(`[data-editor-cell-surface="${id}"]`);
  const closeTools = async () => {
    const close = page.locator('.workbench-tool-dock').getByRole('button', { name: /^Close /u });
    while (await close.count()) await close.first().click();
  };
  try {
    if (width === 900) {
      await editorCommand(page, 'Edit', 'Settings'); await page.getByRole('button', { name: 'LIGHT', exact: true }).click();
      await page.getByRole('button', { name: 'Close Settings', exact: true }).click();
    }
    await openEditorMenu(page, 'Bento');
    const panel = page.getByRole('dialog', { name: 'Bento settings', exact: true });
    await panel.getByRole('button', { name: 'New layout', exact: true }).click();
    await setBentoCellCount(panel, 6);
    await panel.getByRole('button', { name: /^(Create Bento|Replace layout)$/u }).click();
    await panel.getByRole('button', { name: 'Close Bento', exact: true }).click();
    await setEditorSidebarOpen(page, false); await closeTools();
    const ids = await page.evaluate(() => {
      const { root } = window.nativeCompositionFixture, draft = root.getDraft(), value = draft;
      const frames = [[24, 24, 1000, 260], [1048, 24, 368, 260], [24, 308, 1080, 340],
        [1128, 308, 288, 340], [24, 672, 920, 204], [968, 672, 448, 204]];
      value.cells.forEach((cell, i) => {
        const [left, top, width, height] = frames[i];
        value.workbench.shapes.find(item => item.id === cell.id).window = { left, top, width, height };
      });
      if (!root.commitCompletedOperation(draft, { expectedGeneration: root.getGeneration() })) throw Error('Could not seed staggered grid');
      return value.cells.map(cell => cell.id);
    });
    await surface(ids[0]).click(); await page.getByRole('button', { name: '+ Image', exact: true }).click();
    const picker = page.locator('.composition-library-window');
    await picker.getByRole('button', { name: 'ABYSSAL STUDY / INSCAPE STUDIES', exact: true }).click();
    await picker.getByRole('button', { name: 'Use selected image', exact: true }).click();
    await picker.waitFor({ state: 'detached' }); await back(page).click(); await closeTools();
    await surface(ids[2]).click(); await page.getByRole('button', { name: '+ Text', exact: true }).click();
    await page.getByRole('textbox', { name: 'Article text', exact: true }).fill('CONTENTS FROM THE LOWER CELL');
    await page.locator('main[data-composition-editor]').focus();
    await page.waitForFunction(() => JSON.stringify(window.nativeCompositionFixture.root.getDraft().texts).includes('CONTENTS FROM THE LOWER CELL'));
    await back(page).click(); await closeTools();
    const before = await composition(page);
    if (width === 1440) { await surface(ids[0]).focus(); await page.keyboard.press('Shift+F10'); }
    else {
      const position = await surface(ids[0]).evaluate(node => {
        const rect = node.getBoundingClientRect();
        for (const x of [.25, .75]) for (const y of [.25, .75]) {
          if (node.contains(document.elementFromPoint(rect.left + rect.width * x, rect.top + rect.height * y)))
            return { x: rect.width * x, y: rect.height * y };
        }
        throw Error('Cell has no exposed context-menu point');
      });
      await surface(ids[0]).click({ button: 'right', position });
    }
    await page.getByRole('menuitem', { name: 'Merge cell', exact: true }).click();
    const merge = page.getByRole('menuitem', { name: 'Below', exact: true });
    assert.ok(await merge.isEnabled());
    await mkdir(output, { recursive: true });
    await page.screenshot({ path: `${output}/unequal-merge-menu-${width}.png` });
    await merge.click();
    const after = await composition(page), frame = id => after.workbench.shapes.find(item => item.id === id).window;
    assert.equal(after.cells.length, 5);
    assert.deepEqual(frame(ids[0]), { left: 24, top: 24, width: 1000, height: 624 });
    assert.deepEqual(frame(ids[3]), { left: 1048, top: 308, width: 368, height: 340 });
    assert.deepEqual(after.cells[0].members, [...before.cells[0].members, ...before.cells[2].members]);
    assert.deepEqual(after.imageModules, before.imageModules);
    await page.screenshot({ path: `${output}/unequal-merge-editor-${width}.png` });
    await editorCommand(page, 'Edit', 'Undo'); assert.deepEqual(await composition(page), before);
    await editorCommand(page, 'Edit', 'Redo'); assert.deepEqual(await composition(page), after);
    await editorCommand(page, 'Canvas', 'Preview');
    const preview = page.getByRole('dialog', { name: 'Composition preview', exact: true });
    await preview.getByText('CONTENTS FROM THE LOWER CELL', { exact: true }).waitFor();
    assert.equal(await preview.locator(`[data-layer-id="${after.imageModules[0].id}"]`).count(), 1);
    await page.screenshot({ path: `${output}/unequal-merge-preview-${width}.png` });
    await preview.getByRole('button', { name: 'Back to editing', exact: true }).click();
    await page.reload(); await page.getByRole('toolbar', { name: 'Creation tools', exact: true }).waitFor();
    // Reload enumerates native windows in record order; artworkLayers owns paint order.
    const comparable = value => ({ ...value, workbench: { ...value.workbench,
      shapes: [...value.workbench.shapes].sort((a, b) => a.id.localeCompare(b.id)) } });
    assert.deepEqual(comparable(await composition(page)), comparable(after));
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});


test('cell movement and resizing use Alt as a bypass with grid snapping on or off', { timeout: 90000 }, async () => {
  const { browser, page, errors } = await setup();
  try {
    const id = await cell(page), original = await composition(page);
    const frame = value => value.workbench.shapes.find(item => item.id === id).window;
    const surface = page.locator(`[data-editor-cell-surface="${id}"]`);
    const scale = await page.locator('main.system-workflow').evaluate(node => Number(node.dataset.workbenchCameraScale));
    const results = {};
    for (const kind of ['move', 'resize']) {
      results[kind] = [];
      for (const [enabled, alt] of [[true, false], [true, true], [false, false], [false, true]]) {
        await openEditorMenu(page, 'Settings');
        await page.getByRole('checkbox', { name: 'Grid snapping', exact: true }).setChecked(enabled);
        await page.getByRole('button', { name: 'Close Settings', exact: true }).click();
        await surface.click();
        const target = kind === 'move' ? surface : page.getByRole('button', { name: 'Resize cell right', exact: true });
        const box = await target.boundingBox(), point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        await page.mouse.move(point.x, point.y); await page.mouse.down();
        if (alt) await page.keyboard.down('Alt');
        await page.mouse.move(point.x + 11, point.y + (kind === 'move' ? 9 : 0));
        assert.deepEqual(await composition(page), original, 'cell gesture preview does not save');
        await page.mouse.up(); if (alt) await page.keyboard.up('Alt');
        const changed = await composition(page), before = frame(original), after = frame(changed);
        assert.equal(await page.evaluate(() => window.nativeCompositionFixture.root.whenCommitted()), true, 'completed cell gesture persists');
        assert.notDeepEqual(after, before, 'the completed gesture changes authored geometry');
        assert.deepEqual(changed.cells, original.cells, 'cell identity and membership are preserved');
        if (alt || !enabled) {
          const expected = kind === 'move'
            ? { ...before, left: Math.round(before.left + 11 / scale), top: Math.round(before.top + 9 / scale) }
            : { ...before, width: Math.round(before.width + 11 / scale) };
          assert.deepEqual(after, expected, 'free adjustment follows the pointer without grid rounding');
        }
        results[kind].push(after);
        await editorCommand(page, 'Edit', 'Undo');
        assert.deepEqual(await composition(page), original, 'one Undo restores the entire cell operation');
        await editorCommand(page, 'Edit', 'Redo');
        assert.deepEqual(await composition(page), changed, 'Redo restores the exact accepted geometry');
        await editorCommand(page, 'Edit', 'Undo');
      }
      const [snapped, enabledAlt, disabled, disabledAlt] = results[kind];
      assert.notDeepEqual(snapped, disabled, `${kind}: normal enabled grid snapping remains active`);
      assert.deepEqual(enabledAlt, disabled, `${kind}: Alt bypasses enabled snapping`);
      assert.deepEqual(disabledAlt, disabled, `${kind}: Alt leaves disabled snapping off`);
    }
    await editorCommand(page, 'Edit', 'Redo');
    const saved = await composition(page);
    assert.equal(await page.evaluate(() => window.nativeCompositionFixture.root.whenCommitted()), true);
    await page.reload(); await page.getByRole('toolbar', { name: 'Creation tools', exact: true }).waitFor();
    assert.deepEqual(await composition(page), saved, 'reload preserves the exact final accepted geometry');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

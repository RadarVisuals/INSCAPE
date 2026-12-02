import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { browserExecutable } from '../scripts/browserEnvironment.mjs';
import { editorOverview, editorMenu, editSelectedWork, openEditorMenu } from './fixtures/editor-menu.mjs';
import { seedPresentation } from './fixtures/overview-artwork.mjs';

const origin = process.env.INSCAPE_TEST_ROOT || 'http://127.0.0.1:5227';
const committed = page => page.evaluate(async () => JSON.stringify(await window.readCommittedDraft()));
const camera = page => page.locator('.composition-explorer-viewport').evaluate(node =>
  [node.dataset.canvasId, node.dataset.cameraScale, node.dataset.cameraX, node.dataset.cameraY]);

async function open(page) {
  page.setDefaultTimeout(15000);
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.goto(`${origin}/browser-tests/workbench-storage-fixture.html?seed=1&shell=1`, { waitUntil: 'domcontentloaded' });
  await editorMenu(page).waitFor();
  await page.locator('aside.text-window').waitFor();
}

// Public Gallery/Studio artwork flights are covered by published-works-editor.
// A local manager is a separate route: its editor has been disposed, so no
// hidden toolbar or retained private editing surface may handle its input.
test('local manager separates private drafts from verified Gallery and keeps keyboard actions scoped', { timeout: 60000 }, async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await open(page);
    await openEditorMenu(page, 'Backup');
    await page.getByRole('button', { name: 'Close Backup', exact: true }).click();
    await seedPresentation(page);
    const manager = page.locator('.workbench-overview');
    await page.locator('.composition-explorer-viewport').waitFor();
    assert.equal(await page.locator('.editor-menu-bar[data-document], aside.text-window, [contenteditable="true"]').count(), 0);
    const saved = await committed(page);
    await page.getByRole('button', { name: 'Open Workbench 1', exact: true }).focus();
    await page.keyboard.press('Control+z'); await page.keyboard.press('Delete'); await page.keyboard.press('Control+k');
    assert.equal(await page.getByRole('textbox', { name: 'Search commands', exact: true }).count(), 0);
    assert.equal(await committed(page), saved, 'manager keyboard input cannot edit the private document');

    const published = page.getByRole('button', { name: 'Published in Gallery', exact: true });
    const drafts = page.getByRole('button', { name: 'Drafts on this device', exact: true });
    assert.equal(await published.getAttribute('aria-description'), '0 works');
    assert.equal(await drafts.getAttribute('aria-description'), '1 drafts');
    await published.click();
    await page.getByText('No published works in Gallery.', { exact: true }).waitFor();
    assert.equal(await published.evaluate(node => node === document.activeElement), true);
    assert.equal(await page.getByRole('button', { name: 'Open Workbench 1', exact: true }).count(), 0);
    await drafts.click();
    await page.getByRole('button', { name: 'Open Workbench 1', exact: true }).waitFor();
    assert.equal(await drafts.evaluate(node => node === document.activeElement), true);

    const actions = page.getByRole('button', { name: 'Actions for Workbench 1', exact: true });
    await actions.click(); await page.getByRole('button', { name: 'Rename', exact: true }).click();
    const name = page.getByRole('textbox', { name: 'Composition name', exact: true });
    await name.fill('Uncommitted name'); await name.press('Escape');
    await actions.locator(':scope:focus').waitFor();
    assert.equal(await committed(page), saved, 'cancelling an inline rename restores focus without saving');

    await page.getByRole('switch', { name: 'Grid view', exact: true }).check();
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      assert.ok(await manager.evaluate(node => node.clientWidth > 100 && node.scrollWidth <= node.clientWidth + 1));
      const header = await page.locator('.workspace-header').boundingBox();
      const bounds = await manager.boundingBox();
      assert.ok(bounds.y >= header.y + header.height, 'manager leaves its visible header unobscured');
    }
    assert.equal(await committed(page), saved, 'collection, layout and viewport changes preserve the exact saved work');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('local manager restores its portrait camera after editing and a failed departure retains the live editor', { timeout: 60000 }, async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1.5, reducedMotion: 'reduce' });
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await open(page); await seedPresentation(page, { portrait: true });
    const viewport = page.locator('.composition-explorer-viewport');
    await viewport.waitFor();
    const target = Number(await viewport.getAttribute('data-camera-scale')) * 1.25;
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await page.waitForFunction(target => Math.abs(Number(document.querySelector('.composition-explorer-viewport')?.dataset.cameraScale) - target) < 1e-9, target);
    await viewport.press('ArrowRight');
    const savedCamera = await camera(page), saved = await committed(page);
    await editSelectedWork(page);
    await page.locator('.image-module__canvas').waitFor();
    assert.equal(await page.locator('.workbench-overview').count(), 0);
    await page.evaluate(() => { window.retainedEditor = document.querySelector('.editor-menu-bar[data-document]'); window.failWorkbenchWrites(true); });
    await editorOverview(page);
    await page.getByRole('button', { name: 'Dismiss notification', exact: true }).waitFor();
    assert.equal(await page.locator('.workbench-overview').count(), 0);
    assert.equal(await page.evaluate(() => window.retainedEditor === document.querySelector('.editor-menu-bar[data-document]')), true);
    assert.equal(await page.locator('.image-module__canvas').isVisible(), true);
    await page.evaluate(() => window.failWorkbenchWrites(false));
    await editorOverview(page);
    await viewport.waitFor();
    assert.equal(await page.locator('.editor-menu-bar[data-document], .image-module__canvas').count(), 0);
    assert.deepEqual(await camera(page), savedCamera);
    assert.equal(await committed(page), saved, 'opening, blocked departure and return preserve authored portrait geometry');
    await editSelectedWork(page);
    await page.locator('.image-module__canvas').waitFor();
    await page.reload();
    await page.locator('.image-module__canvas').waitFor();
    assert.equal(await committed(page), saved, 'reloading the selected draft preserves its exact private content');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

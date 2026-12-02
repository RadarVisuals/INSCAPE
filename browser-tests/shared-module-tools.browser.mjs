import { setEditorSidebarOpen, editorDestination } from './fixtures/editor-menu.mjs';
import { artworkHeader } from './fixtures/artwork-menu.mjs';
import { setWorkbenchZoom } from './fixtures/workbench-zoom.mjs';
import { clickWorkbenchBackground } from './fixtures/workbench-navigation.mjs';
import { sharedToolPanel, sharedToolTab } from './fixtures/shared-tools.mjs';
import { openTextToolSection } from './fixtures/text-tool-sections.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from 'playwright-core';
import { mountTextToolsFixture } from './fixtures/text-tools-fixture.mjs';
const origin = process.env.INSCAPE_TEXT_ROOT || 'http://127.0.0.1:5198';
const settle = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
async function exposeText(page) {
  await setEditorSidebarOpen(page, false);
  for (const name of ['Close Workbench Layers']) {
    const close = page.getByRole('button', { name, exact: true });
    if (await close.count()) { await close.focus(); await close.press('Enter'); }
  }
  const saved = await page.evaluate(() => savedDraft());
  await setWorkbenchZoom(page, 1);
  const pan = await page.locator('main.system-workflow').evaluate(node => ({
    deltaX: Number(node.dataset.workbenchCameraX), deltaY: Number(node.dataset.workbenchCameraY), bubbles: true, cancelable: true,
  }));
  await page.locator('main.system-workflow').dispatchEvent('wheel', pan); await settle(page);
  await page.locator('main.system-workflow').focus();
  await page.mouse.move(800, 950); await page.keyboard.down('Space'); await page.mouse.down();
  await page.mouse.move(896, 1046, { steps: 4 }); await page.mouse.up(); await page.keyboard.up('Space'); await settle(page);
  assert.deepEqual(await page.evaluate(() => savedDraft()), saved, 'camera setup never moves authored modules');
}
async function clearOnCanvas(page) {
  await clickWorkbenchBackground(page); await settle(page);
}

test('one Text tool follows selection, retains its position, scopes edits and preserves unsaved recovery', { timeout: 120000 }, async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1100 } });
    page.setDefaultTimeout(10000);
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await mountTextToolsFixture(page, origin, { textCount: 2 });
    await exposeText(page);
    const tools = sharedToolPanel(page), texts = page.locator('aside.text-window');
    const first = texts.nth(0), second = texts.nth(1);
    const body = module => module.getByRole('textbox', { name: 'Article text', exact: true });
    await body(first).focus(); await tools.waitFor(); assert.equal(await tools.count(), 1);
    await clearOnCanvas(page);
    for (const module of [first, second]) {
      await module.hover();
      assert.equal(await module.locator('.text-window-bounds').evaluate(node => getComputedStyle(node).opacity), '0', 'hover never selects Text');
      assert.equal(await module.locator('.is-se').evaluate(node => getComputedStyle(node, '::after').opacity), '0', 'hover never reveals resize handles');
    }
    await body(first).click();
    assert.equal(await first.locator('.text-window-bounds').evaluate(node => getComputedStyle(node).opacity), '1');
    await openTextToolSection(sharedToolPanel(page), 'Default text style');
    await tools.getByRole('spinbutton', { name: 'Default text size', exact: true }).fill('18');
    const grip = tools.getByLabel('Move Inspector panel', { exact: true }), start = await grip.boundingBox();
    await page.mouse.move(start.x + 80, start.y + 15); await page.mouse.down();
    await page.mouse.move(1240, 90, { steps: 8 }); await page.mouse.up(); await settle(page);
    const beforeSwitch = await tools.boundingBox();
    await body(second).click(); await settle(page);
    assert.equal(await tools.count(), 1);
    assert.match(await sharedToolTab(page, 'Inspector').innerText(), /Article 2/);
    await first.hover();
    assert.equal(await first.locator('.text-window-bounds').evaluate(node => getComputedStyle(node).opacity), '0');
    assert.equal(await second.locator('.text-window-bounds').evaluate(node => getComputedStyle(node).opacity), '1');
    const afterSwitch = await tools.boundingBox();
    assert.equal(afterSwitch.x, beforeSwitch.x); assert.equal(afterSwitch.y, beforeSwitch.y);
    await openTextToolSection(sharedToolPanel(page), 'Default text style');
    assert.equal(await tools.getByRole('spinbutton', { name: 'Default text size', exact: true }).inputValue(), '16');
    await openTextToolSection(sharedToolPanel(page), 'Default text style');
    await tools.getByRole('spinbutton', { name: 'Default text size', exact: true }).fill('22');
    await body(second).fill('Second article stays independent.'); await page.keyboard.press('Control+A');
    await tools.locator('.text-formatting-host').scrollIntoViewIfNeeded();
    await tools.getByRole('button', { name: 'Bold', exact: true }).click();
    assert.equal(await body(second).locator('strong').innerText(), 'Second article stays independent.');
    assert.equal(await body(first).locator('strong').count(), 0);
    const saved = await page.evaluate(() => savedDraft().texts);
    assert.equal(saved[0].article.appearance.fontSize, 18); assert.equal(saved[1].article.appearance.fontSize, 22);

    await body(first).click(); await page.evaluate(() => { window.failSave = true; });
    await body(first).fill('Unsaved first article survives switching.');
    await tools.getByRole('button', { name: 'Retry local save', exact: true }).waitFor();
    await body(second).click(); await settle(page);
    assert.equal(await tools.getByRole('button', { name: 'Retry local save', exact: true }).count(), 0);
    await body(first).click(); await settle(page);
    assert.equal(await body(first).innerText(), 'Unsaved first article survives switching.');
    await page.evaluate(() => { window.failSave = false; });
    await tools.getByRole('button', { name: 'Retry local save', exact: true }).click();
    assert.equal(await tools.getByRole('alert').count(), 0);
    assert.equal((await page.evaluate(() => savedDraft().texts))[1].article.content.content[0].content[0].text, 'Second article stays independent.');

    await tools.getByRole('button', { name: 'Close Inspector', exact: true }).click();
    await body(second).click(); assert.equal(await tools.count(), 0, 'explicitly closed stays closed');
    await artworkHeader(page, await second.getAttribute('data-workbench-view-id')).getByRole('button', { name: 'Open text inspector', exact: true }).click(); await tools.waitFor();
    await body(first).focus();
    const beforePreview = await page.evaluate(() => ({
      draft: window.savedDraft(), camera: ['workbenchCameraScale', 'workbenchCameraX', 'workbenchCameraY'].map(key => document.querySelector('main.system-workflow').dataset[key]),
    }));
    const frameBeforePreview = await first.boundingBox();
    await editorDestination(page, 'Preview');
    const preview = page.getByRole('dialog', { name: 'Composition preview', exact: true }); await preview.waitFor();
    assert.equal(await preview.locator('[contenteditable="true"]').count(), 0, 'Preview reads the composition without authoring controls');
    await preview.getByRole('button', { name: 'Back to editing', exact: true }).click();
    await preview.waitFor({ state: 'detached' }); await tools.waitFor(); await settle(page);
    assert.deepEqual(await first.boundingBox(), frameBeforePreview, 'Preview preserves the Text frame');
    assert.deepEqual(await page.evaluate(() => ({
      draft: window.savedDraft(), camera: ['workbenchCameraScale', 'workbenchCameraX', 'workbenchCameraY'].map(key => document.querySelector('main.system-workflow').dataset[key]),
    })), beforePreview, 'Preview preserves article content and the editor camera');
    await body(second).click();
    await page.waitForFunction(async () => {
      const { loadWorkbenchLayout } = await import('/src/public/ownerSystemWorkflow/workbenchLayoutStorage.js');
      const { editorPreferencesKey } = await import('/src/public/ownerSystemWorkflow/editorPreferencesStore.js');
      const store = window.textFixtureStore, draft = store.getDraft(), profile = store.getProfileAddress();
      const { views } = loadWorkbenchLayout(profile, draft, localStorage, store.getWorkbenchId(), draft.cells);
      const preferences = JSON.parse(localStorage.getItem(editorPreferencesKey(profile)))?.value;
      return views['workbench:tools']?.targetId === draft.texts[1].id && preferences?.textOpen === true;
    });
    await page.screenshot({ path: '.browser-test-runtime/shared-text-tools-wide.png' });
    await page.reload(); await mountTextToolsFixture(page, origin, { textCount: 2 }); await tools.waitFor();
    assert.equal(await tools.count(), 1); assert.match(await sharedToolTab(page, 'Inspector').innerText(), /Article 2/);
    await body(first).focus(); await page.setViewportSize({ width: 390, height: 900 }); await settle(page);
    const narrow = await tools.boundingBox(); assert.ok(narrow.x >= 0 && narrow.x + narrow.width <= 390);
    assert.equal(await tools.getByRole('separator').count(), 0);
    await page.screenshot({ path: '.browser-test-runtime/shared-text-tools-narrow.png' });
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('Image, Text and Shape bounds follow activation rather than hover, including keyboard and touch', { timeout: 60000 }, async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
  try {
    for (const hasTouch of [false, true]) {
      const page = await browser.newPage({ viewport: { width: 1600, height: 1100 }, hasTouch });
      page.setDefaultTimeout(10000);
      const errors = []; page.on('pageerror', error => errors.push(error.message));
      await mountTextToolsFixture(page, origin, { surfaces: true });
      await exposeText(page);
      await page.getByRole('button', { name: 'Close Inspector', exact: true }).click();
      const text = page.locator('aside.text-window'), image = page.locator('.image-module__window'), shape = page.locator('aside.shape-window');
      const visible = async () => ({
        text: await text.locator('.text-window-bounds').evaluate(node => getComputedStyle(node).opacity),
        image: await page.locator('.image-module__bounds').evaluate(node => getComputedStyle(node).opacity),
        shape: await shape.evaluate(node => { const style = getComputedStyle(node); return style.outlineStyle === 'none' ? '0px' : style.outlineWidth; }),
      });
      await clearOnCanvas(page);
      for (const surface of [text, image, shape]) {
        await surface.hover();
        assert.deepEqual(await visible(), { text: '0', image: '0', shape: '0px' });
      }
      await image.click();
      assert.deepEqual(await visible(), { text: '0', image: '1', shape: '0px' });
      await shape.hover(); assert.equal((await visible()).shape, '0px');
      if (hasTouch) { const box = await shape.boundingBox(); await page.touchscreen.tap(box.x + 100, box.y + 100); }
      else await shape.click();
      assert.deepEqual(await visible(), { text: '0', image: '0', shape: '1px' });
      await text.getByRole('textbox', { name: 'Article text', exact: true }).focus();
      assert.deepEqual(await visible(), { text: '1', image: '0', shape: '0px' });
      await image.focus();
      await page.getByRole('separator', { name: 'Resize Image right', exact: true }).focus();
      assert.deepEqual(await visible(), { text: '0', image: '1', shape: '0px' });
      const before = await page.evaluate(() => savedDraft().imageModules[0].width);
      await page.keyboard.press('ArrowRight');
      assert.ok(await page.evaluate(() => savedDraft().imageModules[0].width) > before, 'keyboard resizing still works');
      await clearOnCanvas(page);
      assert.deepEqual(await visible(), { text: '0', image: '0', shape: '0px' });
      assert.deepEqual(errors, []); await page.close();
    }
  } finally { await browser.close(); }
});

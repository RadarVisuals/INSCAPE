import { editorMenu } from './fixtures/editor-menu.mjs';
import { openTextToolSection } from './fixtures/text-tool-sections.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { browserExecutable } from '../scripts/browserEnvironment.mjs';
import { separateLayers, openSharedTool } from './fixtures/shared-tools.mjs';

const origin = process.env.INSCAPE_TEST_ROOT || 'http://127.0.0.1:5217';
let browser;
test.before(async () => {
  browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
});
test.after(async () => { await browser?.close(); });
const button = (page, name) => page.getByRole('button', { name, exact: true });
const metrics = locator => locator.evaluateAll(nodes => nodes.filter(n => n.checkVisibility()).map(n => {
  const r = n.getBoundingClientRect(), s = getComputedStyle(n);
  return { name: n.getAttribute('aria-label') || n.textContent.trim(), width: r.width, height: r.height, font: s.fontSize,
    line: s.lineHeight, border: s.borderBottomStyle, display: s.display, position: s.position, clip: s.clipPath };
}));
async function targets(locator, minimum = 44) {
  const values = await metrics(locator);
  assert.ok(values.length, 'Expected visible controls');
  for (const value of values) assert.ok(value.width >= minimum - .1 && value.height >= minimum - .1, JSON.stringify(value));
  return values;
}
async function colour(page) {
  const rows = await metrics(page.locator('.ds-colour-channels'));
  assert.equal(rows.length, 1);
  assert.deepEqual(await page.locator('.ds-colour-channels input').evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label'))), ['Color hue', 'Color saturation', 'Color lightness']);
  const hints = await metrics(page.locator('.ds-colour-instructions'));
  assert.equal(hints.length, 1); assert.equal(hints[0].position, 'absolute'); assert.equal(hints[0].clip, 'inset(50%)');
  assert.equal(await page.locator('.ds-colour-panel input[type=number]').count(), 3, 'HSL values are editable numeric controls');
  if (await page.evaluate(() => matchMedia('(pointer: coarse), (max-width: 520px)').matches)) {
    await targets(page.locator('.ds-colour-hex-row > .ds-colour-hex, .ds-colour-channels input'));
    for (const field of await metrics(page.locator('.ds-colour-hex input, .ds-colour-channels input'))) assert.equal(field.font, '16px');
  }
}
async function textTargets(page) {
  const panel = await openSharedTool(page, 'Inspector');
  const touch = await page.evaluate(() => matchMedia('(pointer: coarse), (max-width: 520px)').matches);
  const minimum = touch ? 44 : 20, fieldFont = touch ? '16px' : '11px';
  await button(page, 'Bold').scrollIntoViewIfNeeded();
  await targets(panel.locator('.text-toolbar-icons button, .text-selection-number button, .text-selection-font button'), minimum);
  const fields = await metrics(page.locator('.text-controls-body input:not([type=checkbox]):not([type=range]):not([type=color]), .text-controls-body select'));
  for (const field of fields) assert.equal(field.font, fieldFont, JSON.stringify(field));
  for (const summary of await metrics(page.locator('.text-controls-body summary'))) assert.ok(summary.height >= (touch ? 44 : 28), JSON.stringify(summary));
  assert.equal(await panel.locator('.workbench-inspector').evaluate(n => n.scrollWidth > n.clientWidth + 1), false, 'Text inspector must not scroll horizontally');
  for (const name of ['Default text style', 'Title']) await openTextToolSection(panel, name);
  await targets(page.locator('.text-settings .text-selection-number button, .text-title-alignment button, .text-controls-body input[type=color]'), minimum);
  for (const field of await metrics(page.locator('.text-settings input:not([type=checkbox]):not([type=range]):not([type=color]), .text-settings select'))) {
    assert.equal(field.font, fieldFont, JSON.stringify(field)); assert.ok(field.height >= (touch ? 44 : 28), JSON.stringify(field));
  }
  assert.equal(await panel.locator('.workbench-inspector').evaluate(n => n.scrollWidth > n.clientWidth + 1), false, 'Article controls must not scroll horizontally');
}

test('Workbench shares touch Text sizes and intrinsic colour layout', { timeout: 60000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, hasTouch: true, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  try {
    await page.goto(origin + '/browser-tests/workbench-storage-fixture.html');
    await editorMenu(page, 'Canvas').waitFor();
    await page.evaluate(async () => {
      const { layersDraft } = await import('/browser-tests/fixtures/artwork-layers.js');
      await window.seedWorkbenchDraft(layersDraft());
      window.leaveEditor();
    });
    await page.reload(); await separateLayers(page);
    await button(page, 'Select Landscape').click(); await openSharedTool(page, 'Color');
    await page.locator('.ds-colour-channels').scrollIntoViewIfNeeded(); await colour(page);
    await button(page, 'Close Inspector').click();
    await button(page, 'Select Mist').click();
    await openSharedTool(page, 'Inspector');
    await button(page, 'Close Workbench Layers').press('Enter');
    await textTargets(page);
  } finally { await context.close(); }
});

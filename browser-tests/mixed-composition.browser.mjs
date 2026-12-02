import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { browserExecutable } from '../scripts/browserEnvironment.mjs';

const origin = process.env.INSCAPE_TEST_ORIGIN || 'http://127.0.0.1:5173';
const address = '0x' + '1'.repeat(40);

test('published composition text stays in Gallery and is absent from Profile and Writing', { timeout: 60000 }, async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.goto(`${origin}/browser-tests/profile-overview-fixture.html?view=${address}&mixed=1`);
    const open = label => page.getByRole('button', { name: label, exact: true });
    await page.getByRole('heading', { name: 'Nomad', exact: true }).waitFor();
    assert.equal(await open('Open Mixed study').count(), 0);
    const assertMixed = async host => {
      const layout = host.locator('.composition-document-canvas');
      const caption = layout.locator('[data-layer-id="text:free-caption"]');
      await caption.waitFor();
      assert.equal(await caption.count(), 1);
      await caption.getByText('Free caption', { exact: true }).first().waitFor();
      assert.ok(await layout.locator('[data-cell-group]').count() > 0);
      assert.equal(await layout.locator('[data-cell-group] [data-layer-id="text:free-caption"]').count(), 0);
    };
    await open('Gallery').click();
    await page.getByRole('switch', { name: 'Grid view' }).uncheck();
    const index = page.getByRole('navigation', { name: 'Canvases' });
    await index.getByRole('button', { name: 'Open Mixed study' }).waitFor();
    assert.equal(await index.getByRole('button', { name: 'Open Vision' }).count(), 1);
    await index.getByRole('button', { name: 'Open Mixed study' }).click();
    const gallery = page.getByRole('group', { name: 'Mixed study canvas', exact: true });
    await assertMixed(gallery);
    await open('Expand canvas').click();
    await assertMixed(gallery);
    await open('Return to index').click();
    await page.getByRole('switch', { name: 'Grid view' }).check();
    await page.locator('[data-gallery-cycle="0"] [data-card-id="workbench:mixed"] [data-layer-id="text:free-caption"]').waitFor();
    await page.setViewportSize({ width: 900, height: 720 });
    await open('Writing').click();
    const writing = page.locator('.published-writing');
    await writing.getByText('No published writing yet.', { exact: true }).waitFor();
    assert.equal(await writing.getByText('Free caption', { exact: true }).count(), 0);
    assert.equal(await writing.getByText('Mixed study', { exact: true }).count(), 0);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('The shared Studio header resumes the active document from Profile and Writing', { timeout: 45000 }, async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1365, height: 820 }, reducedMotion: 'reduce' });
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const profile = origin + '/browser-tests/profile-overview-fixture.html?view=' + address + '&mixed=1&owner=1';
    const button = name => page.getByRole('button', { name, exact: true });
    await page.goto(profile);
    await button('Studio').click();
    await button('Continue working').click();
    await page.locator('.editor-menu-bar[data-document="workbench:mixed"]').waitFor();
    await page.goto(profile);
    await button('Writing').click();
    const writing = page.locator('.published-writing');
    await writing.getByText('No published writing yet.', { exact: true }).waitFor();
    assert.equal(await writing.getByText('Free caption', { exact: true }).count(), 0);
    await button('Studio').click();
    await button('Continue working').click();
    await page.locator('.editor-menu-bar[data-document="workbench:mixed"]').waitFor();
  } finally { await browser.close(); }
});

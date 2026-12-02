import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { browserExecutable } from '../scripts/browserEnvironment.mjs';
import { interceptPublicationBoundary } from './fixtures/publication-boundary.mjs';

const origin = process.env.INSCAPE_TEST_ORIGIN || 'http://127.0.0.1:5173';
const base = origin + '/browser-tests/profile-overview-fixture.html?view=0x' + '1'.repeat(40) + '&collection=1&owner=1';
const output = process.env.INSCAPE_SCREENSHOT_DIR || '.browser-test-runtime/composition-management';
const savedWorkspace = page => page.evaluate(() => JSON.parse(sessionStorage.getItem('profile-overview-fixture:inscape.system-workflow-draft.v1:0x' + '1'.repeat(40))));
const button = (page, name) => page.getByRole('button', { name, exact: true });
async function scenario(run, width = 1440) {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(10000);
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    const network = await interceptPublicationBoundary(page, origin);
    await run(page, network);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}
async function submitRemoval(sheet) {
  for (const name of ['Prepare removal', 'Upload updated Gallery', 'Confirm removal in wallet']) await button(sheet, name).click();
}

for (const width of [1440, 980]) test(`Profile has no work links and manager counts every publication (${width}px)`, { timeout: 60000 }, () => scenario(async page => {
  await page.goto(base + '&bulk=1&former-profile=1');
  await page.getByRole('heading', { name: 'Nomad', exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: /^Open / }).count(), 0);
  assert.equal(await page.getByRole('heading', { name: 'Compositions' }).count(), 0);
  await page.getByRole('navigation', { name: 'Profile navigation' }).getByRole('button', { name: 'Gallery', exact: true }).click();
  await button(page, 'Open Profile link').waitFor();
  assert.equal(await page.getByRole('navigation', { name: 'Canvases' }).getByRole('button', { name: /^Open / }).count(), 4);
  await page.goto(base + '&bulk=1&former-profile=1&canvas=1');
  await button(page, 'Published in Gallery').click();
  assert.match(await button(page, 'Published in Gallery').innerText(), /4/);
  await button(page, 'Select works').click();
  await page.getByRole('checkbox', { name: 'Select all works', exact: true }).check();
  await page.getByText('4 selected', { exact: true }).waitFor();
  await mkdir(output, { recursive: true });
  await page.screenshot({ path: `${output}/selection-${width}.png` });
  const bounds = await page.getByRole('group', { name: 'Composition collection' }).boundingBox();
  assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width);
  await button(page, 'Start blank…').click();
  const review = page.getByRole('dialog', { name: 'Start blank', exact: true });
  await review.getByText('Then delete 5 local drafts and their edit history from this device.').waitFor();
  await page.screenshot({ path: `${output}/blank-review-${width}.png` });
  await button(review, 'Cancel').click();
  assert.equal((await savedWorkspace(page)).workbenches.length, 5);
}, width));

test('bulk selection spans index pages and grid and removes just the selected works in one publication', { timeout: 60000 }, () => scenario(async (page, network) => {
  await page.goto(base + '&large-gallery=1&canvas=1');
  await button(page, 'Published in Gallery').click();
  await button(page, 'Select works').click();
  await page.getByRole('checkbox', { name: 'Select Vision', exact: true }).check();
  await button(page, 'Next index page').click();
  const second = page.getByRole('checkbox', { name: /^Select Study/ }).first();
  const name = (await second.getAttribute('aria-label')).replace('Select ', '');
  await second.check();
  await page.getByRole('switch', { name: 'Grid view', exact: true }).check();
  await page.getByText('2 selected', { exact: true }).waitFor();
  assert.equal(await page.getByRole('checkbox', { name: `Select ${name}`, exact: true }).isChecked(), true);
  await button(page, 'Remove selected from Gallery').click();
  const review = page.getByRole('dialog', { name: 'Remove from Gallery', exact: true });
  await submitRemoval(review);
  await page.getByLabel('Publication complete').waitFor();
  assert.equal(network.writes, 1);
  const document = JSON.parse(network.bytes);
  assert.equal(document.canvases.length + 1, 16);
  assert.ok(![document.canvas, ...document.canvases].some(entry => ['Vision', name].includes(entry.name)));
  assert.equal((await savedWorkspace(page)).workbenches.length, 19);
}));

test('Start blank clears online works before local drafts, survives reload and can create one fresh work', { timeout: 60000 }, () => scenario(async (page, network) => {
  await page.goto(base + '&bulk=1&former-profile=1&canvas=1');
  const before = (await savedWorkspace(page)).shared;
  await button(page, 'Start blank…').click();
  const review = page.getByRole('dialog', { name: 'Start blank', exact: true });
  await button(review, 'Prepare removal').click();
  await button(review, 'Upload updated Gallery').click();
  await button(review, 'Confirm removal in wallet').waitFor();
  assert.equal((await savedWorkspace(page)).workbenches.length, 5);
  assert.equal(network.writes, 0);
  await button(review, 'Confirm removal in wallet').click();
  await page.getByText('Start blank complete: no published works or local drafts remain.', { exact: true }).waitFor();
  assert.equal(network.writes, 1);
  assert.equal(JSON.parse(network.bytes).canvas, null);
  assert.deepEqual((await savedWorkspace(page)).shared, before);
  await page.reload();
  await page.getByText('No drafts on this device.', { exact: true }).waitFor();
  await button(page, 'Published in Gallery').click();
  await page.getByText('No published works in Gallery.', { exact: true }).waitFor();
  assert.equal(await button(page, 'Start blank…').isDisabled(), true);
  await button(page, 'New composition').click();
  await page.getByLabel('Composition name', { exact: true }).fill('Fresh start');
  await button(page, 'Create composition').click();
  await page.locator('.editor-menu-bar[data-document]').waitFor();
  assert.deepEqual((await savedWorkspace(page)).workbenches.map(item => item.name), ['Fresh start']);
}));

test('local bulk deletion is reviewed, cancelled without writes, and retryable after a failed save', { timeout: 60000 }, () => scenario(async (page, network) => {
  await page.goto(base + '&canvas=1');
  await button(page, 'Select works').click();
  await page.getByRole('checkbox', { name: 'Select all works', exact: true }).check();
  await button(page, 'Delete selected drafts').click();
  const review = page.getByRole('dialog', { name: 'Delete drafts', exact: true });
  await button(review, 'Cancel').click();
  assert.equal((await savedWorkspace(page)).workbenches.length, 3);
  await button(page, 'Delete selected drafts').click();
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) { if (key.includes('system-workflow-draft')) throw Error('Test storage full'); return original.call(this, key, value); };
    window.restoreWrites = () => { Storage.prototype.setItem = original; };
  });
  await button(review, 'Delete selected drafts').click();
  await review.getByRole('alert').waitFor();
  assert.equal((await savedWorkspace(page)).workbenches.length, 3);
  assert.equal(network.writes, 0);
  await page.evaluate(() => window.restoreWrites());
  await button(review, 'Delete selected drafts').click();
  await page.getByText('No drafts on this device.', { exact: true }).waitFor();
  await button(page, 'Published in Gallery').click();
  await button(page, 'Open Vision').waitFor();
}));

test('Start blank does not delete local drafts when the publication changes before confirmation', { timeout: 60000 }, () => scenario(async (page, network) => {
  await page.goto(base + '&bulk=1&canvas=1&changed-publication=1');
  await button(page, 'Start blank…').click();
  const review = page.getByRole('dialog', { name: 'Start blank', exact: true });
  await submitRemoval(review);
  await review.getByText(/Gallery has changed/).waitFor();
  assert.equal(network.writes, 0);
  assert.equal((await savedWorkspace(page)).workbenches.length, 5);
}));

test('an external local write cannot be overwritten by an older deletion review', { timeout: 60000 }, () => scenario(async page => {
  await page.goto(base + '&canvas=1');
  await button(page, 'Select works').click();
  await page.getByRole('checkbox', { name: 'Select all works', exact: true }).check();
  await button(page, 'Delete selected drafts').click();
  await page.evaluate(() => window.__galleryStore.createWorkbench('Later work', { generateId: () => 'later' }));
  const review = page.getByRole('dialog', { name: 'Delete drafts', exact: true });
  await button(review, 'Delete selected drafts').click();
  await review.getByText(/Saved work changed elsewhere/).waitFor();
  assert.equal((await savedWorkspace(page)).workbenches.length, 4);
}));


test('Start blank preserves drafts after wallet rejection and can retry the same removal', { timeout: 60000 }, () => scenario(async (page, network) => {
  await page.goto(base + '&bulk=1&canvas=1');
  await button(page, 'Start blank…').click();
  const review = page.getByRole('dialog', { name: 'Start blank', exact: true });
  await button(review, 'Prepare removal').click(); await button(review, 'Upload updated Gallery').click();
  await button(review, 'Confirm removal in wallet').waitFor();
  await page.evaluate(() => {
    const wallet = window.publicationBoundaryWallet.walletClient;
    const write = wallet.writeContract;
    wallet.writeContract = async () => { throw Object.assign(Error('Rejected in wallet'), { code: 4001 }); };
    window.restoreWallet = () => { wallet.writeContract = write; };
  });
  await button(review, 'Confirm removal in wallet').click();
  await review.getByRole('status').filter({ hasText: /reject/i }).waitFor();
  assert.equal((await savedWorkspace(page)).workbenches.length, 5);
  assert.equal(network.writes, 0);
  await page.evaluate(() => window.restoreWallet());
  await button(review, 'Confirm removal in wallet').click();
  await page.getByText('Start blank complete: no published works or local drafts remain.', { exact: true }).waitFor();
  assert.equal((await savedWorkspace(page)).workbenches.length, 0);
}));

test('Start blank reports a local failure after public removal and retries without another transaction', { timeout: 60000 }, () => scenario(async (page, network) => {
  await page.goto(base + '&bulk=1&canvas=1');
  await button(page, 'Start blank…').click();
  const review = page.getByRole('dialog', { name: 'Start blank', exact: true });
  await button(review, 'Prepare removal').click(); await button(review, 'Upload updated Gallery').click();
  await button(review, 'Confirm removal in wallet').waitFor();
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) { if (key.includes('system-workflow-draft')) throw Error('Test storage full'); return write.call(this, key, value); };
    window.restoreWrites = () => { Storage.prototype.setItem = write; };
  });
  await button(review, 'Confirm removal in wallet').click();
  await review.getByText('Gallery is now empty.', { exact: true }).waitFor();
  await review.getByRole('alert').waitFor();
  assert.equal((await savedWorkspace(page)).workbenches.length, 5);
  assert.equal(network.writes, 1);
  assert.equal(await page.getByText('Start blank complete: no published works or local drafts remain.', { exact: true }).count(), 0);
  await page.evaluate(() => window.restoreWrites());
  await button(review, 'Delete all local drafts').click();
  await page.getByText('Start blank complete: no published works or local drafts remain.', { exact: true }).waitFor();
  assert.equal((await savedWorkspace(page)).workbenches.length, 0);
  assert.equal(network.writes, 1);
}));

test('Start blank checks an unpublished account and clears local works without a wallet transaction', { timeout: 60000 }, () => scenario(async (page, network) => {
  await page.goto(base + '&unpublished=1&canvas=1');
  await button(page, 'Start blank…').click();
  const review = page.getByRole('dialog', { name: 'Start blank', exact: true });
  await button(review, 'Delete all local drafts').click();
  await page.getByText('Start blank complete: no published works or local drafts remain.', { exact: true }).waitFor();
  assert.equal((await savedWorkspace(page)).workbenches.length, 0);
  assert.equal(network.writes, 0); assert.equal(network.uploads, 0);
}));

test('an unverifiable publication is never presented as empty or eligible for Start blank', { timeout: 60000 }, () => scenario(async page => {
  await page.goto(base + '&unverified=1&canvas=1');
  await button(page, 'Start blank…').waitFor();
  assert.equal(await button(page, 'Start blank…').isDisabled(), true);
  await page.getByText(/Could not verify Gallery/).waitFor();
  await button(page, 'Published in Gallery').click();
  assert.equal(await page.getByText('No published works in Gallery.', { exact: true }).count(), 0);
  assert.equal((await savedWorkspace(page)).workbenches.length, 3);
}));

import assert from 'node:assert/strict';
import test from 'node:test';
import { editorDestination, editorMenu } from './fixtures/editor-menu.mjs';
import { chromium } from 'playwright-core';
import { routeOfflineWorkflowReview } from './fixtures/legacy-workflow-artwork.mjs';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const URL = process.env.INSCAPE_SYSTEM_WORKFLOW_URL || 'http://127.0.0.1:5173/development/owner/system-workflow';
const prepare = page => routeOfflineWorkflowReview(page, new globalThis.URL(URL).origin);

test('panel controller phases, dismisses and restores exact trigger focus', { timeout: 60_000 }, async () => {
  const browser = await chromium.launch({ executablePath: EDGE, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
    await prepare(page);
    await page.goto(URL, { waitUntil: 'networkidle' });
    const settingsTrigger = await editorDestination(page, 'Settings');
    await page.getByRole('dialog', { name: 'Settings' }).waitFor();
    await page.keyboard.press('Escape');
    await page.getByRole('dialog', { name: 'Settings' }).waitFor({ state: 'detached' });
    await page.waitForFunction(node => node === document.activeElement, await settingsTrigger.elementHandle());
    assert.equal(await settingsTrigger.evaluate((node) => node === document.activeElement), true);

    await editorDestination(page, 'Settings');
    await page.getByRole('dialog', { name: 'Settings' }).waitFor();
    await page.mouse.click(8, 300);
    await page.getByRole('dialog', { name: 'Settings' }).waitFor({ state: 'detached' });
    assert.equal(await page.locator('main.system-workflow').evaluate(node => node === document.activeElement), true,
      'pointer dismissal preserves the editor focus chosen by the canvas gesture');

    const libraryTrigger = await editorDestination(page, 'Library');
    const library = page.getByRole('region', { name: 'Library workspace' });
    await library.waitFor();
    await page.getByRole('button', { name: 'Close Library', exact: true }).click();
    await library.waitFor({ state: 'detached' });
    const layersTab = page.getByRole('tab', { name: 'Layers', exact: true });
    await page.waitForFunction(node => node === document.activeElement, await layersTab.elementHandle());
    assert.equal(await layersTab.evaluate(node => node === document.activeElement), true,
      'closing Library focuses the surviving tab in its tool group');
    await page.getByRole('button', { name: 'Close Workbench Layers', exact: true }).click();
    await page.waitForFunction(node => node === document.activeElement, await libraryTrigger.elementHandle());
    assert.equal(await libraryTrigger.evaluate((node) => node === document.activeElement), true);

  } finally {
    await browser.close();
  }
});

test('reduced motion keeps lifecycle semantics without transition delay', { timeout: 60_000 }, async () => {
  const browser = await chromium.launch({ executablePath: EDGE, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 720 }, reducedMotion: 'reduce' });
    await prepare(page);
    await page.goto(URL, { waitUntil: 'networkidle' });
    const trigger = editorMenu(page);
    await editorDestination(page, 'Settings');
    const settings = page.getByRole('dialog', { name: 'Settings' });
    await settings.waitFor();
    await settings.getByRole('button', { name: 'Close Settings' }).click();
    await settings.waitFor({ state: 'detached' });
    assert.equal(await trigger.evaluate((node) => node === document.activeElement), true);
  } finally {
    await browser.close();
  }
});

test('normal motion preserves Activity focus continuity without the retired Identity panel', { timeout: 60_000 }, async () => {
  const browser = await chromium.launch({ executablePath: EDGE, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
    await prepare(page);
    await page.goto(URL, { waitUntil: 'networkidle' });

    assert.equal(await page.locator('.system-workflow__profile-card, .identity-module').count(), 0);
    const activityTrigger = await editorDestination(page, 'Activity');
    const drawer = page.locator('.system-workflow__activity-drawer');
    await drawer.waitFor();
    await drawer.getByRole('button', { name: 'Open full activity history' }).click();
    const history = page.locator('.system-workflow__activity-history');
    await history.waitFor();
    await page.keyboard.press('Escape');
    await history.waitFor({ state: 'detached' });
    assert.equal(await drawer.getByRole('button', { name: 'Open full activity history' }).evaluate((node) => node === document.activeElement), true);
    await drawer.getByRole('button', { name: 'Close activity' }).click();
    await drawer.waitFor({ state: 'detached' });
    assert.equal(await activityTrigger.evaluate((node) => node === document.activeElement), true);

  } finally {
    await browser.close();
  }
});

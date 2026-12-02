import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';

const origin = process.env.INSCAPE_SYSTEM_WORKFLOW_ROOT || 'http://127.0.0.1:5174';
test('published composition restores module layout while camera interaction stays session-only', async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
  try {
    const output = process.env.INSCAPE_BROWSER_OUTPUT || '.browser-test-runtime';
    await mkdir(output, { recursive: true });
    for (const width of [1440, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
      const errors = []; page.on('pageerror', error => errors.push(error.message));
      await page.route('**/*', route => {
        const request = route.request();
        if (new URL(request.url()).origin === origin) return route.continue();
        if (request.resourceType() === 'image') return route.fulfill({ status: 200, contentType: 'image/svg+xml',
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><path fill="#602bc3" d="M800 0 1600 900H0Z"/><circle fill="#121313" cx="800" cy="500" r="160"/></svg>' });
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: {} }) });
      });
      await page.goto(`${origin}/browser-tests/fixture.html?workbench=1`, { waitUntil: 'networkidle' });
      const modules = page.locator('[data-workbench-view-id^="image:"]');
      const geometry = () => modules.evaluateAll(nodes => nodes.map(node => {
        const transform = new DOMMatrixReadOnly(node.style.transform);
        return { id: node.dataset.workbenchViewId, left: transform.e, top: transform.f,
          width: Number.parseFloat(node.style.width), height: Number.parseFloat(node.style.height) };
      }));
      const writes = () => page.evaluate(() => window.__visitorStorageOps.filter(({ method }) => ['setItem', 'removeItem', 'clear'].includes(method)));
      const expected = [
        { id: 'image:https', left: 45, top: 90, width: 280, height: 180 },
        { id: 'image:ipfs', left: 375, top: 90, width: 280, height: 180 },
      ];
      await modules.last().waitFor();
      assert.deepEqual(await geometry(), expected);
      assert.equal(await page.locator('.identity-module, [data-visitor-profile-trigger], [aria-label="Display Module"]').count(), 0);
      assert.equal(await page.getByRole('button', { name: 'Edit Identity', exact: true }).count(), 0);
      assert.equal(await page.getByRole('button', { name: 'Layers', exact: true }).count(), 0);
      const zoom = page.getByRole('slider', { name: 'Workbench zoom', exact: true });
      const initialZoom = await zoom.inputValue();
      const initialWidth = (await modules.first().boundingBox()).width;
      await zoom.focus();
      await zoom.press('End');
      await page.waitForFunction(before => document.querySelector('[data-workbench-view-id="image:https"]')?.getBoundingClientRect().width > before, initialWidth);
      assert.notEqual(await zoom.inputValue(), initialZoom, 'visitor zoom visibly changes the session camera');
      assert.deepEqual(await writes(), [], 'visitor camera changes never write owner storage');
      await page.screenshot({ path: `${output}/published-workbench-layout-${width}.png` });
      await page.reload();
      await modules.last().waitFor();
      await zoom.waitFor();
      assert.equal(await zoom.inputValue(), initialZoom, 'reload discards the session camera change');
      assert.deepEqual(await geometry(), expected, 'reload restores the published module layout');
      assert.deepEqual(await writes(), []);
      assert.equal(await page.locator('.identity-module, [data-visitor-profile-trigger], [aria-label="Display Module"]').count(), 0);
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally { await browser.close(); }
});

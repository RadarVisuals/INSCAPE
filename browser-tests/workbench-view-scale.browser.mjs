import { sharedToolPanel } from './fixtures/shared-tools.mjs';
import { resetCameraTestView } from './fixtures/workbench-camera-test.mjs';
import { editorCommand, setEditorSidebarOpen } from './fixtures/editor-menu.mjs';
import { undockWindow } from './fixtures/undock-window.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from 'playwright-core';
import { mkdir, writeFile } from 'node:fs/promises';

const origin = process.env.INSCAPE_TEXT_ROOT || 'http://127.0.0.1:5178';
const output = process.env.INSCAPE_BROWSER_OUTPUT || '.browser-test-runtime';
await mkdir(output, { recursive: true });
const settle = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const closeTo = (actual, expected, message) => assert.ok(Math.abs(actual - expected) <= 1, `${message}: ${actual} vs ${expected}`);
const sameTextLayout = (actual, expected) => {
  assert.equal(actual[0], expected[0], 'logical text width unchanged');
  // Native font rasterization rounds line metrics at the target zoom level.
  assert.ok(Math.abs(actual[1] - expected[1]) <= 2, 'text overflow differs only by font rounding');
};
const closePage = async page => { await page.unrouteAll({ behavior: 'wait' }); await page.close(); };
const closeBrowser = async browser => {
  for (const context of browser.contexts()) for (const page of context.pages()) await page.unrouteAll({ behavior: 'wait' });
  await browser.close();
};
async function closeSelectionTools(page) {
  for (const name of ['Close Inspector']) {
    const close = page.getByRole('button', { name, exact: true });
    if (await close.count()) await close.click();
  }
}

async function mount(page, visitor = false, fractional = false) {
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.route('https://raw.githubusercontent.com/RadarVisuals/INSCAPE/**', async route => {
    const path = new URL(route.request().url()).pathname.split('/public/')[1];
    await route.fulfill({ response: await route.fetch({ url: `${origin}/${path}` }) });
  });
  if (fractional) {
    const png = await page.evaluate(() => {
      const canvas = document.createElement('canvas'); canvas.width = 4636; canvas.height = 2000;
      const context = canvas.getContext('2d'); context.fillStyle = '#2763c5'; context.fillRect(0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/png').split(',')[1];
    });
    await page.route('**/assets/stage/backdrops/backdrop_moonpurple.webp', route => route.fulfill({ contentType: 'image/png', body: Buffer.from(png, 'base64') }));
  }
  await page.route(`${origin}/__view_scale__`, route => route.fulfill({ contentType: 'text/html', body: '<div id="root"></div>' }));
  await page.goto(`${origin}/__view_scale__`);
  // Visitor canvas paint captures its palette when mounted, so install the
  // contrasting fixture surface before mounting, not behind its painted canvas.
  if (fractional) await page.addStyleTag({ content: 'main, .system-workflow__workbench { background: rgb(0,255,0) !important; background-image: none !important; }' });
  await page.evaluate(async ({ visitor, fractional }) => {
    const refresh = (await import('/@react-refresh')).default;
    refresh.injectIntoGlobalHook(window); window.$RefreshReg$ = () => {}; window.$RefreshSig$ = () => type => type;
    window.__vite_plugin_react_preamble_installed__ = true;
    const React = (await import('/@id/react')).default;
    const { createRoot } = (await import('/@id/react-dom/client')).default;
    const fixture = await import('/src/public/ownerSystemWorkflow/ownerSystemWorkflowDevelopmentFixture.js');
    const { createSystemWorkflowDraftStore } = await import('/src/systemWorkflow/systemWorkflowDraftStore.js');
    const { addShape } = await import('/src/shapes/shapeSession.js');
    const { createDefaultWorkbenchPresentation, createTextPresentation } = await import('/src/profileDocument/domain/workbenchPresentation.js');
    const { createArticle } = await import('/src/text/domain/article.js');
    const profileAddress = fixture.OWNER_SYSTEM_WORKFLOW_REVIEW_PROFILE;
    const { hydrateWorkspace } = await import('/src/workspace/profileWorkspace.js');
    await hydrateWorkspace(profileAddress);
    const store = createSystemWorkflowDraftStore({ profileAddress, storage: localStorage });
    if (!store.getDraft().texts?.length) {
      const shapeId = addShape(store, profileAddress);
      const draft = store.getDraft();
      draft.shapes[0].color = '#2763c5';
      const article = createArticle('// ARRIVAL');
      article.content = { type: 'doc', content: Array.from({ length: 4 }, () => ({ type: 'paragraph', content: [{ type: 'text', text: 'I lift my head. A rope of spit pulls the dirt up with me before it snaps. There are no tracks leading to where I woke.' }] })) };
      article.appearance.background = '#101111';
      draft.texts = [{ id: 'text:zoom', visibility: 'PUBLIC', article }];
      draft.workbench = createDefaultWorkbenchPresentation();
      draft.workbench.shapes = [{ id: shapeId, open: true, window: { left: 460, top: 100, width: 800, height: 450 } }];
      draft.workbench.identity.open = false;
      // Keep the authored resize scenario above Text's minimum width even
      // after shrinking to 60%; limit clamping is covered independently.
      draft.workbench.texts = [{ ...createTextPresentation('text:zoom'), window: { left: 100, top: 100, width: 360, height: 450 } }];
      if (fractional) {
        draft.surface = '#00ff00'; draft.backgroundColor = '#00ff00';
        // The fixed editor header must stay above the complete join at 13% zoom.
        draft.workbench.texts[0].window = { left: 100.3, top: 450.7, width: 360.3, height: 450.3 };
        draft.workbench.shapes[0].window = { left: 460.6, top: 450.7, width: 800.4, height: 450.3 };
      }
      if (!store.commitCompletedOperation(draft, { expectedGeneration: store.getGeneration() }) || !await store.whenCommitted()) throw Error('Fixture failed');
      localStorage.setItem(`inscape:workbench:preferences:${profileAddress}`, JSON.stringify({ gridMode: 'NONE', surfaceId: 'graphite', shortcutSnap: false, edgeSnap: true }));
    }
    window.readZoomDraft = () => createSystemWorkflowDraftStore({ profileAddress, storage: localStorage }).getDraft();
    window.whenZoomSaved = () => store.whenCommitted();
    await import('/src/inscapeTokens.css'); await import('/src/public/ownerSystemWorkflow/ownerSystemWorkflow.css'); await import('/src/lattice/rendering/latticeMenuSurface.css');
    const root = createRoot(document.getElementById('root'));
    if (visitor) {
      const { buildProfileDocumentV9 } = await import('/src/profileDocument/domain/profileDocumentV9Builder.js');
      const Visitor = (await import('/src/profileDocument/components/ProfileDocumentV9Visitor.jsx')).default;
      const document = buildProfileDocumentV9({ assetRecords: fixture.OWNER_SYSTEM_WORKFLOW_REVIEW_ASSETS, createdAt: 1, exportedAt: 2,
        profileAddress, profileIdentity: { name: 'Zoom review' }, revision: 1, systemWorkflowDraft: store.getDraft() });
      root.render(React.createElement(Visitor, { document }));
    } else {
      const Runtime = (await import('/src/public/ownerSystemWorkflow/OwnerSystemWorkflowReconciliationBoundary.jsx')).default;
      root.render(React.createElement(Runtime, { profileAddress, requestedWorkId: store.getWorkbenchId(), reviewStorage: localStorage,
        reviewAssets: fixture.OWNER_SYSTEM_WORKFLOW_REVIEW_ASSETS, reviewCategories: [], reviewActivity: [], reviewProfile: { name: 'Zoom review' } }));
    }
  }, { visitor, fractional });
  await page.locator('aside.text-window').waitFor();
  await page.locator('aside.shape-window').waitFor();
  // Canvas paint/resize probes need an unobstructed canvas, including the new
  // default desktop Layers companion. Its own reachability has separate checks.
  if (!visitor && await page.getByRole('button', { name: 'Close Workbench Layers' }).count())
    await page.getByRole('button', { name: 'Close Workbench Layers' }).click();
  if (!visitor) await setEditorSidebarOpen(page, false);
  const navigator = page.locator('.workbench-navigator');
  await undockWindow(page, navigator);
  // Docking retained the tall sidebar frame. Use its actual resize and move
  // controls to leave every artwork probe unobstructed while zoom stays usable.
  const navBox = await navigator.boundingBox(), resize = await navigator.locator('[data-edge="se"]').boundingBox();
  await page.mouse.move(resize.x + resize.width / 2, resize.y + resize.height / 2); await page.mouse.down();
  await page.mouse.move(navBox.x + 210, navBox.y + 180, { steps: 4 }); await page.mouse.up();
  const navGrip = await navigator.getByRole('button', { name: 'Move Navigator window', exact: true }).boundingBox();
  const placed = await navigator.boundingBox();
  await page.mouse.move(navGrip.x + 30, navGrip.y + navGrip.height / 2); await page.mouse.down();
  await page.mouse.move(navGrip.x + 30 + 1100 - placed.x, navGrip.y + navGrip.height / 2 + 720 - placed.y, { steps: 4 }); await page.mouse.up();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  await resetCameraTestView(page);
  if (!visitor) {
    await page.getByLabel('Move Text window', { exact: true }).focus();
    await page.getByRole('button', { name: 'Open text inspector', exact: true }).click();
    await sharedToolPanel(page).waitFor();
  }
}

async function zoomToHalf(page) {
  const board = page.locator('aside.shape-window').first();
  const text = page.locator('aside.text-window').first();
  const beforeBoard = await board.boundingBox(), beforeText = await text.boundingBox();
  const joined = Math.abs(beforeText.x + beforeText.width - beforeBoard.x) < .02 && Math.abs(beforeText.y - beforeBoard.y) < .02;
  for (let i = 0; i < 5; i++) {
    await board.dispatchEvent('wheel', { deltaY: Math.log(2) / .003 / 5, ctrlKey: true, bubbles: true, cancelable: true });
    await settle(page);
    if (joined) {
      const b = await board.boundingBox(), t = await text.boundingBox();
      assert.ok(Math.abs(t.x + t.width - b.x) < .02, 'no subpixel gap between joined windows');
      assert.ok(Math.abs(t.y - b.y) < .02, 'joined top edges share the same pixel');
      if (i === 3) await page.screenshot({ path: `${output}/workbench-seam-67.png`, clip: { x: Math.max(0, Math.floor(b.x) - 20), y: Math.floor(b.y), width: 80, height: Math.floor(Math.min(t.height, b.height)) } });
    }
  }
  const cameraScale = await page.locator('main').first().getAttribute('data-workbench-camera-scale');
  assert.ok(Math.abs(Number(cameraScale) - .5) < 1e-9, 'the Workbench camera reaches 50%, independently of module resizing');
}

async function measure(page) {
  return page.evaluate(() => {
    const rect = node => { const b = node.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; };
    const text = document.querySelector('aside.text-window');
    // Owner keeps the Write editor mounted while Read is active. Measure the
    // visible article, never the hidden editor's zero-size paragraph ranges.
    const paragraph = [...text.querySelectorAll('.text-document p')].find(node => node.getClientRects().length);
    if (!paragraph) throw new Error('The fixture must expose a visible article paragraph');
    const range = document.createRange(); range.selectNodeContents(paragraph);
    return {
      board: rect(document.querySelector('aside.shape-window')), text: rect(text),
      dock: rect(document.querySelector('.editor-menu-bar, .visitor-grid-world__dock')),
      lines: [...range.getClientRects()].map(rectangle => ({ x: rectangle.x, y: rectangle.y, width: rectangle.width, height: rectangle.height })),
      scroll: [text.querySelector('.text-module-scroll').clientWidth, text.querySelector('.text-module-scroll').scrollHeight],
    };
  });
}

test('fractional adjoining windows leave no painted seam while zooming and scrolling', { timeout: 120000 }, async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
  const samples = [];
  try {
    for (const visitor of [false, true]) for (const deviceScaleFactor of [1, 1.25, 2]) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor, reducedMotion: 'reduce' });
      await mount(page, visitor, true);
      if (!visitor) {
        await closeSelectionTools(page);
        await page.mouse.click(1000, 970);
        await page.locator('main').first().focus();
      }
      // The fixture's authored canvas colour exposes even a partially transparent raster gap.
      await page.mouse.move(1400, 900);
      const board = page.locator('aside.shape-window');
      for (let step = 0; step < 8; step++) {
        if (step) await board.dispatchEvent('wheel', { deltaY: 100, ctrlKey: true, bubbles: true, cancelable: true });
        await page.locator('.text-module-scroll').evaluate((node, step) => { node.scrollTop = step; }, step);
        await settle(page);
        const b = await board.boundingBox(), t = await page.locator('aside.text-window').boundingBox();
        const clip = { x: Math.floor(b.x) - 3, y: Math.floor(Math.min(b.y, t.y)) - 3, width: 6,
          height: Math.floor(Math.min(b.height, t.height)) };
        const png = await page.screenshot({ path: `${output}/seam-pixel-probe.png` });
        // The left edge can move under the fixed sidebar at low camera zoom.
        // Keep the contrast point beneath the composition's visible middle.
        const probe = await page.evaluate(({ x, y }) => {
          for (const dy of [12, 45, 80]) for (const dx of [0, 60, -60]) {
            const point = { x: Math.floor(x + dx), y: Math.floor(y + dy) };
            if (document.elementFromPoint(point.x, point.y)?.matches('main.system-workflow, .system-workflow__workbench')) return point;
          }
          throw new Error('The seam fixture must leave a contrasting canvas point unobstructed');
        }, { x: (t.x + b.x + b.width) / 2, y: Math.max(b.y + b.height, t.y + t.height) });
        const hits = await page.evaluate(({ clip, probe }) => {
          const describe = node => ({ tag: node?.tagName, className: node?.className, label: node?.getAttribute('aria-label') });
          const overlay = '[data-system-workflow-overlay], .visitor-grid-world__dock, .workbench-navigator';
          const obstructions = [];
          for (let y = clip.y + 6; y < clip.y + clip.height - 3; y++) for (const x of [clip.x, clip.x + 3, clip.x + 5]) {
            const hit = document.elementFromPoint(x, y);
            if (!hit?.closest('main.system-workflow') || hit.closest(overlay)) obstructions.push({ x, y, hit: describe(hit) });
          }
          const background = document.elementFromPoint(probe.x, probe.y);
          return { obstructions: obstructions.slice(0, 3), probeHit: describe(background),
            emptyCanvas: !!background?.matches('main.system-workflow, .system-workflow__workbench') };
        }, { clip, probe });
        samples.push({ visitor, deviceScaleFactor, step, clip, probe, ...hits });
        await writeFile(`${output}/seam-hit-tests.json`, JSON.stringify(samples, null, 2));
        assert.deepEqual(hits.obstructions, [], 'the full sampled join is clear of fixed interface overlays');
        assert.ok(hits.emptyCanvas, 'the contrast point is on empty canvas');
        const result = await page.evaluate(async ({ png, density, clip, probe }) => {
          const image = new Image(); image.src = `data:image/png;base64,${png}`; await image.decode();
          const canvas = document.createElement('canvas'); canvas.width = Math.floor(clip.width * density); canvas.height = Math.floor(clip.height * density);
          const ctx = canvas.getContext('2d'); ctx.drawImage(image, -Math.round(clip.x * density), -Math.round(clip.y * density));
          const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
          let exposed = 0;
          for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
            const i = (y * canvas.width + x) * 4;
            const green = pixels[i + 1] > pixels[i] + 35 && pixels[i + 1] > pixels[i + 2] + 35;
            if (y > 5 * density && y < canvas.height - 3 * density && green) exposed++;
          }
          // The title strip may occupy the pixels immediately above a join.
          // Prove the contrast on a known empty Workbench point independently.
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(image, -Math.round(probe.x * density), -Math.round(probe.y * density));
          const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
          return { exposed, background: g > r + 35 && g > b + 35 };
        }, { png: png.toString('base64'), density: deviceScaleFactor, clip, probe });
        assert.ok(result.background, 'pixel probe sees the contrasting empty Workbench');
        assert.equal(result.exposed, 0, `no painted gap for ${visitor ? 'Visitor' : 'Owner'} at density ${deviceScaleFactor}, zoom step ${step}`);
      }
      await closePage(page);
    }
  } finally { await closeBrowser(browser); }
});

for (const visitor of [false, true]) test(`${visitor ? 'Visitor' : 'Owner'} separates camera zoom from ${visitor ? 'temporary' : 'authored'} module resize and movement`, { timeout: 120000 }, async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
  try {
    let page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(12000);
    const errors = []; page.on('pageerror', error => { errors.push(error.message); console.error(error.stack); });
    await mount(page, visitor);
    if (!visitor) {
      const tools = sharedToolPanel(page); const before = await tools.boundingBox();
      await zoomToHalf(page);
      assert.deepEqual(await tools.boundingBox(), before, 'Text tools retain their size and position');
      await page.getByRole('slider', { name: 'Workbench zoom', exact: true }).fill('100');
      await resetCameraTestView(page);
      await closeSelectionTools(page);
      await page.mouse.click(1000, 970);
      await page.locator('main').first().focus();
    }
    for (const [name, viewport] of [['wide', { width: 1440, height: 1000 }], ['narrow', { width: 390, height: 844 }]]) {
      await page.setViewportSize(viewport); await page.waitForTimeout(350);
      const before = await measure(page);
      const storage = await page.evaluate(() => JSON.stringify({ ...localStorage }));
      await page.screenshot({ path: `${output}/workbench-scale-${visitor ? 'visitor' : 'owner'}-${name}-100.png` });
      await zoomToHalf(page);
      const after = await measure(page);
      for (const item of ['board', 'text']) for (const key of ['x', 'y', 'width', 'height']) closeTo(after[item][key], before[item][key] / 2, `${item} ${key}`);
      assert.deepEqual(after.dock, before.dock, 'dock unchanged');
      sameTextLayout(after.scroll, before.scroll);
      assert.equal(after.lines.length, before.lines.length, 'same line breaks');
      for (let i = 0; i < after.lines.length; i++) for (const key of ['x', 'y', 'width', 'height']) closeTo(after.lines[i][key], before.lines[i][key] / 2, `text glyph line ${key}`);
      await page.waitForTimeout(200);
      assert.equal(await page.evaluate(() => JSON.stringify({ ...localStorage })), storage, 'zoom writes no content or local layout');
      await page.screenshot({ path: `${output}/workbench-scale-${visitor ? 'visitor' : 'owner'}-${name}-50.png` });
      const host = page.locator('main').first(); await host.focus(); await page.keyboard.press('Control+0'); await settle(page);
      await resetCameraTestView(page);
      assert.deepEqual(await measure(page), before, 'reset restores exact composition');
    }
    // Give proportional resizing its own wide composition. The narrow viewport
    // adapts Display's rendered size; carrying that adaptation into this case
    // would hit Display's minimum width before the requested 60% resize.
    await closePage(page);
    page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(12000);
    page.on('pageerror', error => { errors.push(error.message); console.error(error.stack); });
    await mount(page, visitor);
    if (!visitor) {
      await closeSelectionTools(page);
      await page.mouse.click(1000, 970);
      await page.locator('main').first().focus();
    }
    const board = page.locator('aside.shape-window');
    const original = await measure(page);
    const groupRight = Math.max(original.board.x + original.board.width, original.text.x + original.text.width);
    const groupBottom = Math.max(original.board.y + original.board.height, original.text.y + original.text.height);
    await page.mouse.move(groupRight + 20, groupBottom + 20); await page.mouse.down();
    await page.mouse.move(Math.max(1, Math.min(original.board.x, original.text.x) - 20), Math.max(1, Math.min(original.board.y, original.text.y) - 20), { steps: 5 });
    await page.mouse.up(); await settle(page);
    const selection = page.getByRole('group', { name: '2 selected Workbench modules', exact: true }); await selection.waitFor();
    const group = await selection.boundingBox();
    const draftBeforeResize = await page.evaluate(() => window.readZoomDraft());
    const handle = page.getByRole('button', { name: 'Scale selected modules from se', exact: true });
    const corner = await handle.boundingBox();
    await page.mouse.move(corner.x + 14, corner.y + 14); await page.mouse.down();
    await page.mouse.move(corner.x + 14 - group.width * .4, corner.y + 14 - group.height * .4, { steps: 5 });
    await page.mouse.up(); await settle(page);
    const smaller = await measure(page);
    closeTo(smaller.board.width, original.board.width * .6, 'marquee Display width');
    closeTo(smaller.text.width, original.text.width * .6, 'marquee Text width');
    closeTo(smaller.board.x - smaller.text.x, (original.board.x - original.text.x) * .6, 'marquee relative spacing');
    const draftAfterResize = await page.evaluate(() => window.readZoomDraft());
    assert.ok(smaller.scroll[0] < original.scroll[0], 'Text resize reduces its wrapping area');
    assert.ok(smaller.lines.length > original.lines.length, 'Text reflows into the smaller width');
    if (visitor) {
      assert.deepEqual(draftAfterResize, draftBeforeResize, 'Visitor resizing is temporary');
    } else {
      assert.notDeepEqual(draftAfterResize.workbench, draftBeforeResize.workbench, 'owner resize saves real window geometry');
      assert.deepEqual(draftAfterResize.texts, draftBeforeResize.texts, 'resize leaves article content and appearance unchanged');
      assert.deepEqual(draftAfterResize.shapes, draftBeforeResize.shapes, 'Resizing preserves shape appearance');
    }
    await page.screenshot({ path: `${output}/workbench-marquee-${visitor ? 'visitor' : 'owner'}.png` });
    // Escape rolls back an unfinished resize; a completed gesture remains.
    const nextCorner = await handle.boundingBox();
    await page.mouse.move(nextCorner.x + 14, nextCorner.y + 14); await page.mouse.down(); await page.mouse.move(nextCorner.x - 30, nextCorner.y - 20);
    await page.keyboard.press('Escape'); await page.mouse.up(); await settle(page);
    assert.deepEqual(await measure(page), smaller, 'Escape cancels group resize');
    const savedBeforeMove = await page.evaluate(() => JSON.stringify({ ...localStorage }));
    // The selection owns drags through artwork, text and both title bars.
    // Owner positions persist; Visitor changes remain temporary.
    for (const [module, fraction] of [['board', .5], ['text', .5], ['board', .02], ['text', .02]]) {
      const beforeMove = await measure(page), rectangle = beforeMove[module];
      const x = rectangle.x + rectangle.width / 2, y = rectangle.y + rectangle.height * fraction;
      await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 24, y + 16, { steps: 4 }); await page.mouse.up(); await settle(page);
      const moved = await measure(page);
      for (const item of ['board', 'text']) {
        closeTo(moved[item].x - beforeMove[item].x, 24, `${module} drag moves ${item} x`);
        closeTo(moved[item].y - beforeMove[item].y, 16, `${module} drag moves ${item} y`);
        closeTo(moved[item].width, beforeMove[item].width, 'moving retains width');
      }
      assert.equal(moved.lines.length, beforeMove.lines.length, 'moving retains text wrapping');
    }
    if (visitor) assert.equal(await page.evaluate(() => JSON.stringify({ ...localStorage })), savedBeforeMove, 'Visitor movement cannot save the maker arrangement');
    else {
      const shown = await measure(page);
      // Studio movement saves authored geometry through the current draft.
      // Wait for the exact final positions rather than accepting a preview.
      await page.waitForFunction(({ board, text }) => {
        const layout = window.readZoomDraft().workbench;
        return layout && Math.abs(layout.shapes[0].window.left - board.x) <= 1 && Math.abs(layout.shapes[0].window.top - board.y) <= 1
          && Math.abs(layout.texts[0].window.left - text.x) <= 1 && Math.abs(layout.texts[0].window.top - text.y) <= 1;
      }, shown);
      assert.equal(await page.evaluate(() => window.whenZoomSaved()), true, 'owner geometry completes durable workspace saving');
      assert.notDeepEqual((await page.evaluate(() => window.readZoomDraft())).workbench, draftAfterResize.workbench, 'owner group movement changes authored geometry');
    }
    const draftAfterMove = await page.evaluate(() => window.readZoomDraft());
    assert.deepEqual(visitor ? draftAfterMove : { ...draftAfterMove, workbench: draftAfterResize.workbench },
      draftAfterResize, 'movement preserves authored content outside owner geometry');
    await selection.focus(); const beforeNudge = await measure(page); await page.keyboard.press('Shift+ArrowRight');
    closeTo((await measure(page)).board.x - beforeNudge.board.x, 10, 'keyboard moves group in screen pixels');
    const beforeCancel = await measure(page);
    for (const [dx, dy] of [[2000, 1500], [-2000, -1500]]) {
      await page.mouse.move(beforeCancel.board.x + 50, beforeCancel.board.y + 50); await page.mouse.down();
      await page.mouse.move(beforeCancel.board.x + 50 + dx, beforeCancel.board.y + 50 + dy); await settle(page);
      const edgeModules = await measure(page);
      // The canvas is now a crop, not a movement clamp. Selection chrome can
      // disappear outside it; the full module geometry remains recoverable.
      for (const edge of [edgeModules.board, edgeModules.text])
        assert.ok(edge.x >= -16384 && edge.y >= -16384 && edge.x + edge.width <= 16384 && edge.y + edge.height <= 16384, 'movement stays inside finite editing bounds');
      closeTo(edgeModules.board.x - edgeModules.text.x, beforeCancel.board.x - beforeCancel.text.x, 'boundary retains composition');
      await page.keyboard.press('Escape'); await page.mouse.up(); await settle(page);
    }
    await page.mouse.move(beforeCancel.board.x + 50, beforeCancel.board.y + 50); await page.mouse.down();
    await page.mouse.move(beforeCancel.board.x + 90, beforeCancel.board.y + 80); await page.keyboard.press('Escape'); await page.mouse.up(); await settle(page);
    assert.deepEqual(await measure(page), beforeCancel, 'Escape restores group movement');
    await page.screenshot({ path: `${output}/workbench-group-move-${visitor ? 'visitor' : 'owner'}.png` });
    // Cropping can remove the focused selection surface during cancellation.
    // Explicitly select the restored pair before testing keyboard membership.
    await page.mouse.move(beforeCancel.board.x + beforeCancel.board.width + 20, beforeCancel.board.y + beforeCancel.board.height + 20); await page.mouse.down();
    await page.mouse.move(beforeCancel.text.x - 20, beforeCancel.text.y - 20, { steps: 5 }); await page.mouse.up();
    await selection.waitFor();
    // Focus identifies the intended header when toggling group membership.
    await page.getByLabel('Move Text window', { exact: true }).focus(); await page.keyboard.press('Shift+Enter');
    await page.getByRole('group', { name: '1 selected Workbench modules', exact: true }).waitFor();
    await page.getByLabel('Move Text window', { exact: true }).focus(); await page.keyboard.press('Shift+Enter');
    await selection.waitFor();
    await page.locator('main').first().focus(); await page.keyboard.press('Escape'); await selection.waitFor({ state: 'detached' });
    await page.locator('main').first().focus(); await page.keyboard.press('Control+0'); await page.keyboard.press('Escape'); await settle(page);
    await resetCameraTestView(page);
    // Selecting Text does not change the scope of camera zoom.
    await page.getByLabel('Move Text window', { exact: true }).focus(); await page.keyboard.press('Shift+Enter');
    await page.getByRole('group', { name: '1 selected Workbench modules', exact: true }).waitFor();
    const untouched = await board.boundingBox();
    await page.locator('aside.text-window').dispatchEvent('wheel', { deltaY: 100, ctrlKey: true, bubbles: true, cancelable: true }); await settle(page);
    closeTo((await board.boundingBox()).width, untouched.width * Math.exp(-.3), 'wheel zoom includes unselected modules');
    await page.locator('main').first().focus(); await page.keyboard.press('Control+0'); await page.keyboard.press('Escape');
    await resetCameraTestView(page);
    await zoomToHalf(page);
    // Inactive native headers are hidden. Establish the scaled pair through the
    // canvas, as above; keyboard membership is checked on its active header.
    const halfModules = await measure(page);
    await page.mouse.move(halfModules.board.x + halfModules.board.width + 20, halfModules.board.y + halfModules.board.height + 20); await page.mouse.down();
    await page.mouse.move(halfModules.text.x - 20, halfModules.text.y - 20, { steps: 5 }); await page.mouse.up();
    await selection.waitFor();
    const halfStart = await measure(page);
    await page.mouse.move(halfStart.board.x + 40, halfStart.board.y + 40); await page.mouse.down();
    await page.mouse.move(halfStart.board.x + 60, halfStart.board.y + 50); await page.mouse.up(); await settle(page);
    for (const item of ['board', 'text']) closeTo((await measure(page))[item].x - halfStart[item].x, 20, 'group drag at 50% follows pointer');
    await page.keyboard.press('Escape');
    // Deselecting a shrunk group must not restore the old unscaled drag limits.
    for (const name of ['Move Text window', 'Move Shape window']) {
      const module = name === 'Move Text window' ? 'text' : 'board';
      let start;
      if (visitor) {
        // Published Shapes have no native authoring header. Select the single
        // module through the canvas and move its temporary selection surface.
        const rect = (await measure(page))[module];
        // Stay outside the native corner's generous resize hit target.
        await page.mouse.move(rect.x + rect.width + 30, rect.y + rect.height + 30); await page.mouse.down();
        await page.mouse.move(rect.x - 30, rect.y - 30, { steps: 4 }); await page.mouse.up();
        await page.getByRole('group', { name: '1 selected Workbench modules', exact: true }).waitFor();
        start = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
      } else {
        await page.locator(module === 'text' ? 'aside.text-window' : 'aside.shape-window').click({ position: { x: 50, y: 50 } });
        const moveHeader = page.getByLabel(name, { exact: true });
        await moveHeader.focus(); await settle(page);
        const headerBox = await moveHeader.boundingBox();
        start = { x: headerBox.x + 5, y: headerBox.y + headerBox.height / 2 };
      }
      const beforeFreeMove = await measure(page);
      await page.keyboard.down('Alt'); await page.mouse.move(start.x, start.y); await page.mouse.down();
      await page.mouse.move(start.x + 600, start.y, { steps: 5 }); await page.mouse.up(); await page.keyboard.up('Alt'); await settle(page);
      closeTo((await measure(page))[module].x - beforeFreeMove[module].x, 600, `resized ${module} uses available screen space`);
      await page.locator('main').first().focus(); await page.keyboard.press('Escape');
    }
    const text = page.locator('aside.text-window'), header = page.getByLabel('Move Text window', { exact: true });
    await header.focus(); await settle(page);
    const start = await text.boundingBox(), h = await header.boundingBox();
    await page.keyboard.down('Alt'); await page.mouse.move(h.x + 5, h.y + h.height / 2); await page.mouse.down();
    await page.mouse.move(h.x + 25, h.y + h.height / 2 + 20, { steps: 5 }); await page.mouse.up(); await page.keyboard.up('Alt');
    const moved = await text.boundingBox(); closeTo(moved.x - start.x, 20, 'drag follows pointer x'); closeTo(moved.y - start.y, 20, 'drag follows pointer y');
    if (!visitor) {
      // Enable the shared snapping host for this edge-capture scenario.
      await editorCommand(page, 'View', 'Snap to grid', 'menuitemcheckbox');
      // At 50%, move Text to the Display's visible right edge. Edge snapping
      // operates on screen rectangles, then returns logical window coordinates.
      await header.focus(); await settle(page);
      const b = await page.locator('aside.shape-window').boundingBox();
      const current = await text.boundingBox(), handle = await header.boundingBox();
      const dx = b.x + b.width - current.x + 3, dy = b.y - current.y;
      await page.mouse.move(handle.x + 5, handle.y + handle.height / 2); await page.mouse.down();
      await page.mouse.move(handle.x + 5 + dx, handle.y + handle.height / 2 + dy, { steps: 5 }); await page.mouse.up();
      closeTo((await text.boundingBox()).x, b.x + b.width, 'scaled edge snapping');
    }
    assert.deepEqual(errors, []);
  } finally { await closeBrowser(browser); }
});

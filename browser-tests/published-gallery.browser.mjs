import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { measureGalleryScroll } from './measureGalleryScroll.mjs';
import { observeSvgFirstPaint } from './fixtures/observeSvgFirstPaint.mjs';
import { chromium } from 'playwright-core';
import { browserExecutable } from '../scripts/browserEnvironment.mjs';
import { ARTWORK_DOCUMENT_HEADERS } from '../scripts/artworkDocumentHost.js';
const origin = process.env.INSCAPE_TEST_ORIGIN || 'http://127.0.0.1:5173';
const output = process.env.INSCAPE_BROWSER_OUTPUT || '.browser-test-runtime/published-gallery';
const address = '0x' + '1'.repeat(40);
test('Gallery keeps failed live artwork explicit and retries outside its inert thumbnail', { timeout: 45000 }, async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  let recover = false;
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 900 }, deviceScaleFactor: 2 });
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.route('**/.netlify/functions/artwork-document', route => recover ? route.continue() : route.fulfill({
      headers: ARTWORK_DOCUMENT_HEADERS,
      // Partial paint is not acknowledgement. It must not double-paint the
      // translucent first frame when the complete attempt later times out.
      body: '<html><body style="margin:0;background:rgba(255,0,0,.5)"></body></html>',
    }));
    await page.goto(`${origin}/browser-tests/profile-overview-fixture.html?view=${address}&collection=1&large-gallery=1&canvas=1`, { waitUntil: 'domcontentloaded' });
    await enterGallery(page);
    await page.locator('.gallery-layout-flight').waitFor({ state: 'hidden' });
    // Start the neighboring visual copy through real visibility. Static
    // preparation deliberately never starts an offscreen live document.
    const galleryBounds = await page.locator('.workbench-overview-gallery').boundingBox();
    await page.mouse.move(galleryBounds.x + galleryBounds.width / 2, galleryBounds.y + 10);
    await page.mouse.wheel(-100, 0);
    await page.locator('[data-gallery-cycle="-1"] iframe').first().waitFor({ state: 'attached' });
    const card = page.locator('[data-gallery-cycle="0"] .workbench-overview-card').first();
    await card.locator('[data-svg-first-paint="ready"]').waitFor();
    const preview = card.locator('.workbench-overview-preview');
    const before = await preview.screenshot();
    const retry = card.getByRole('button', { name: 'Retry Source artwork', exact: true });
    await retry.waitFor({ timeout: 20000 });
    assert.equal(await card.locator('iframe').getAttribute('data-svg-paint'), 'failed');
    assert.equal(await card.locator('iframe').evaluate(node => getComputedStyle(node).visibility), 'hidden');
    const after = await preview.screenshot();
    const recoveryBounds = await card.locator('.workbench-overview-artwork-recovery').boundingBox();
    const previewBounds = await preview.boundingBox();
    const clipRadius = await card.evaluate(node => parseFloat(getComputedStyle(node).borderTopLeftRadius));
    const changes = await page.evaluate(async ({ before, after, recovery, preview, radius }) => {
      const read = async base64 => {
        const image = new Image(); image.src = `data:image/png;base64,${base64}`; await image.decode();
        const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
        const context = canvas.getContext('2d'); context.drawImage(image, 0, 0);
        return { width: canvas.width, height: canvas.height, pixels: context.getImageData(0, 0, canvas.width, canvas.height).data };
      };
      const [a, b] = await Promise.all([read(before), read(after)]);
      let artwork = 0, status = 0, outsideClip = 0;
      const insideClip = (x, y) => Math.hypot(Math.max(radius - x, 0, x - preview.width + radius),
        Math.max(radius - y, 0, y - preview.height + radius)) <= radius;
      for (let y = 0; y < a.height; y++) for (let x = 0; x < a.width; x++) {
        const offset = (y * a.width + x) * 4;
        if (a.pixels.subarray(offset, offset + 4).every((value, channel) => value === b.pixels[offset + channel])) continue;
        const screenX = preview.x + (x + .5) * preview.width / a.width, screenY = preview.y + (y + .5) * preview.height / a.height;
        // The rounded clip's partially covered edge reveals the page behind
        // the card. Only pixels wholly inside that real clip belong to its art.
        if (![0, 1].every(dx => [0, 1].every(dy => insideClip((x + dx) * preview.width / a.width, (y + dy) * preview.height / a.height)))) { outsideClip++; continue; }
        if (screenX >= recovery.x && screenX <= recovery.x + recovery.width && screenY >= recovery.y && screenY <= recovery.y + recovery.height) status++;
        else artwork++;
      }
      return { artwork, status, outsideClip };
    }, { before: before.toString('base64'), after: after.toString('base64'), recovery: recoveryBounds, preview: previewBounds, radius: clipRadius });
    assert.equal(changes.artwork, 0, 'An unacknowledged partial document never changes a pixel outside the recovery UI');
    assert.ok(changes.status > 0, 'The failed state visibly adds recovery, rather than hiding behind the static first frame');
    assert.equal(await retry.evaluate(node => Boolean(node.closest('[inert]'))), false, 'Recovery is outside the inert authored canvas');
    assert.ok((await retry.boundingBox()).width > 0);
    await page.locator('[data-gallery-cycle]:not([data-gallery-cycle="0"]) .workbench-overview-artwork-status button').first().waitFor({ state: 'attached' });
    assert.ok(await page.locator('[data-gallery-cycle]:not([data-gallery-cycle="0"]) .workbench-overview-artwork-status button').count() > 0);
    assert.equal(await page.locator('[data-gallery-cycle]:not([data-gallery-cycle="0"]) .workbench-overview-artwork-status button').evaluateAll(nodes => nodes.every(node => node.tabIndex === -1)), true,
      'Visual wrap copies add no duplicate keyboard recovery stops');
    await mkdir(output, { recursive: true });
    await page.screenshot({ path: `${output}/gallery-first-paint-failed.png` });
    recover = true;
    await retry.click();
    await card.locator('iframe[data-svg-paint="ready"]').waitFor();
    await card.locator('[data-svg-first-paint]').waitFor({ state: 'detached' });
    assert.equal(await card.locator('.workbench-overview-card-open').evaluate(node => node === document.activeElement), true, 'Pointer Retry keeps focus on its card');
    const second = page.locator('[data-gallery-cycle="0"] .workbench-overview-card').nth(1);
    const keyboardRetry = second.getByRole('button', { name: 'Retry Source artwork', exact: true });
    await keyboardRetry.focus(); await page.keyboard.press('Enter');
    await second.locator('iframe[data-svg-paint="ready"]').waitFor();
    assert.equal(await second.locator('.workbench-overview-card-open').evaluate(node => node === document.activeElement), true, 'Keyboard Retry restores the same card without opening it');
    assert.equal(await page.locator('.workbench-overview-gallery').count(), 1);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('Profile loads official UP portrait variants at the rendered pixel size on published and unpublished cards', { timeout: 60000 }, async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  try {
    for (const [width, density, unpublished, expected, missing] of [
      [1600, 1, false, 768], [1600, 2, false, 1280], [980, 1, true, 512], [980, 2, true, 1280],
      [1600, 1, false, 1280, 768],
    ]) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: density });
      await page.route('**/fixtures/up-portrait-*.svg', route => {
        const size = Number(route.request().url().match(/portrait-(\d+)/)[1]);
        if (size === missing) return route.fulfill({ status: 404 });
        return route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="100%" height="100%" fill="sienna"/></svg>` });
      });
      await page.goto(`${origin}/browser-tests/profile-overview-fixture.html?view=${address}&collection&up-portrait${unpublished ? '&unpublished' : ''}`);
      const check = size => page.waitForFunction(size => {
        const image = document.querySelector('.visitor-portrait img');
        return image?.complete && image.naturalWidth === size && image.currentSrc.endsWith(`/up-portrait-${size}.svg`);
      }, size);
      await check(expected);
      if (width === 1600 && density === 1 && !missing) {
        await page.setViewportSize({ width: 980, height: 900 });
        await check(512);
      }
      await page.close();
    }
  } finally { await browser.close(); }
});

test('Gallery switches stay centred and both theme changes dissolve the whole view', async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`${origin}/browser-tests/profile-overview-fixture.html?view=${address}&canvas=1&collection=1`);
    const toolbar = page.getByRole('group', { name: 'Gallery controls' });
    const grid = toolbar.getByRole('switch', { name: 'Grid view' });
    const theme = page.getByRole('switch', { name: 'Dark mode' });
    await toolbar.waitFor();
    await page.evaluate(() => document.activeViewTransition?.finished);
    await mkdir(output, { recursive: true });
    const centred = async control => {
      const target = await control.boundingBox(), icon = await control.locator('svg').boundingBox();
      assert.ok(Math.abs((target.x + target.width / 2) - (icon.x + icon.width / 2)) <= .6);
      assert.ok(Math.abs((target.y + target.height / 2) - (icon.y + icon.height / 2)) <= .6);
    };
    for (const [width, dark] of [[1440, false], [980, true]]) {
      await page.setViewportSize({ width, height: 900 });
      await theme.press('Space');
      await page.waitForFunction(() => document.getAnimations().some(a => a.animationName === 'interface-theme-fade'));
      await page.evaluate(() => document.activeViewTransition.finished);
      assert.equal(await theme.isChecked(), dark);
      await grid.setChecked(dark);
      await page.evaluate(() => document.activeViewTransition?.finished);
      await centred(theme.locator('.icon-switch-thumb'));
      await centred(grid.locator('.icon-switch-thumb'));
      for (const button of ['Wrap around', 'Quick view']) await centred(toolbar.getByRole('button', { name: button }));
      const shell = await toolbar.evaluate(node => [getComputedStyle(node).backgroundColor, getComputedStyle(node).borderTopWidth]);
      assert.deepEqual(shell, ['rgba(0, 0, 0, 0)', '0px']);
      await page.locator('.visitor-header').screenshot({ path: `${output}/gallery-controls-${dark ? 'dark' : 'light'}.png` });
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await theme.press('Space');
    assert.equal(await page.locator('html').getAttribute('data-interface-theme'), 'light');
    assert.equal(await page.evaluate(() => Boolean(document.activeViewTransition)), false);
  } finally { await browser.close(); }
});
test('cold Profile keeps its device palette while the light field loads or fails', { timeout: 60000 }, async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  try {
    await mkdir(output, { recursive: true });
    for (const [theme, width, fail] of [['dark', 2067, false], ['dark', 960, true], ['light', 1440, false]]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      await page.emulateMedia({ reducedMotion: fail ? 'reduce' : 'no-preference' });
      await page.addInitScript(theme => {
        window.profileReveals = [];
        const animate = Element.prototype.animate;
        Element.prototype.animate = function (...args) {
          const animation = animate.apply(this, args);
          if (this.matches('.application-interface'))
            window.profileReveals.push({ duration: animation.effect.getTiming().duration,
              opacity: animation.effect.getKeyframes().map(frame => frame.opacity) });
          return animation;
        };
        localStorage.setItem('inscape:interface-theme', theme);
        localStorage.setItem('inscape:interface-palette', 'brass-ink');
      }, theme);
      await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
      let release;
      const field = new Promise(resolve => { release = resolve; });
      await page.route('**/assets/visitor/field-tones.bin', async route => {
        await field;
        if (fail) await route.abort(); else await route.continue();
      });
      try {
        await page.goto(`${origin}/browser-tests/startup-fixture.html?owner=${address}&view=${address}&delay=1`);
        await page.locator('.destination-opening').waitFor();
        const expected = await page.locator('.destination-opening').evaluate(node => getComputedStyle(node).backgroundColor);
        await page.evaluate(address => window.__startup.resolve(address), address);
        await page.locator('.visitor-profile-card').waitFor({ state: 'attached' });
        assert.equal(await page.locator('.application-interface[data-visible] .visitor-profile-card').count(), 0);
        assert.equal(await page.locator('.visitor-light-field[data-ready]').count(), 0);
        const png = await page.screenshot({ path: `${output}/cold-profile-${theme}-${width}.png` });
        const pixel = await page.evaluate(async data => {
          const image = new Image(); image.src = 'data:image/png;base64,' + data; await image.decode();
          const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height;
          const context = canvas.getContext('2d'); context.drawImage(image, 0, 0);
          return [...context.getImageData(20, 400, 1, 1).data].slice(0, 3);
        }, png.toString('base64'));
        const channels = expected.match(/\d+/g).slice(0, 3).map(Number);
        assert.ok(pixel.every((value, index) => Math.abs(value - channels[index]) <= 4),
          `${theme}/${width}: the revealed page retains the loading palette, got ${pixel}, expected ${channels}`);
        release();
        await page.locator('.application-interface[data-visible] .visitor-profile-card').waitFor();
        assert.deepEqual(await page.evaluate(() => window.profileReveals),
          fail ? [] : [{ duration: 200, opacity: ['0', '1'] }]);
        if (!fail) await page.locator('.visitor-light-field[data-ready]').waitFor();
        await page.locator('.visitor-tabs').getByRole('button', { name: 'Gallery', exact: true }).click();
        await page.locator('.workbench-overview').waitFor();
        await page.evaluate(() => document.activeViewTransition?.finished);
        assert.equal(await page.locator('.destination-opening').count(), 0);
      } finally { release(); await page.close(); }
    }
  } finally { await browser.close(); }
});
test('Profile and Gallery keep header controls on the same row', async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  try {
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    await page.goto(`${origin}/browser-tests/profile-overview-fixture.html?view=${address}&collection=1`);
    const header = page.locator('.visitor-header');
    const tab = name => header.getByRole('button', { name, exact: true });
    const positions = () => header.locator('.workspace-brand, .visitor-tabs, .visitor-tools').evaluateAll(nodes =>
      nodes.map(node => {
        const { top, left } = node.getBoundingClientRect();
        return node.matches('.visitor-tabs') ? [top, left] : [top];
      }));
    await tab('Gallery').waitFor();
    for (const width of [1600, 1440, 1251, 1250, 940, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const before = await positions();
      await tab('Gallery').click();
      const toolbar = header.getByRole('group', { name: 'Gallery controls' });
      await toolbar.waitFor();
      assert.deepEqual(await positions(), before, `Header positions at ${width}px`);
      const box = await toolbar.boundingBox();
      const frame = await header.boundingBox();
      assert.ok(box.y >= frame.y && box.y + box.height <= frame.y + frame.height + 1);
      await tab('Profile').click();
      await toolbar.waitFor({ state: 'detached' });
      assert.deepEqual(await positions(), before);
    }
  } finally { await browser.close(); }
});
test('Profile, Gallery and Writing crossfade together with the tab underline', async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  try {
    const page = await browser.newPage();
    await page.addInitScript(() => {
      const start = document.startViewTransition.bind(document);
      document.startViewTransition = options => {
        const transition = start(options);
        window.tabEffects = transition.ready.then(() => document.getAnimations()
          .filter(animation => animation.effect.getKeyframes().some(frame => frame.opacity !== undefined))
          .map(animation => animation.effect.pseudoElement));
        return transition;
      };
    });
    await page.goto(`${origin}/browser-tests/profile-overview-fixture.html?view=${address}&collection=1`);
    for (const motion of ['no-preference', 'reduce']) {
      await page.emulateMedia({ reducedMotion: motion });
      for (const name of ['Gallery', 'Writing', 'Profile', 'Writing', 'Gallery', 'Profile']) {
        await page.locator('.visitor-tabs').getByRole('button', { name, exact: true }).click();
        const effects = await page.evaluate(() => window.tabEffects);
        for (const side of ['old', 'new']) {
          assert.equal(effects.includes(`::view-transition-${side}(visitor-page)`), motion === 'no-preference' && side === 'old');
          assert.equal(effects.includes(`::view-transition-${side}(visitor-header)`), false);
        }
        await page.evaluate(() => document.activeViewTransition?.finished);
      }
    }
  } finally { await browser.close(); }
});
test('public tab backgrounds stay equally bright throughout the dissolve', { timeout: 90000 }, async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  try {
    await mkdir(output, { recursive: true });
    for (const [width, layout, theme, palette] of [[2067, 'grid', 'dark', 'brass-ink'],
      [960, 'list', 'dark', 'brass-ink'], [1440, 'grid', 'light', 'brass-ink'], [1440, 'list', 'dark', 'charcoal']]) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'no-preference' });
      await page.addInitScript(({ theme, palette, layout, address }) => {
        localStorage.setItem('inscape:interface-theme', theme);
        localStorage.setItem('inscape:interface-palette', palette);
        sessionStorage.setItem('inscape.gallery.view.' + address, JSON.stringify({ layout }));
        const start = document.startViewTransition.bind(document);
        document.startViewTransition = options => {
          const transition = start(options);
          window.backgroundReady = transition.ready.then(() => {
            window.backgroundAnimations = document.getAnimations();
            window.backgroundAnimations.forEach(animation => { animation.pause(); animation.currentTime = 0; });
          });
          return transition;
        };
      }, { theme, palette, layout, address });
      await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
      await page.goto(`${origin}/browser-tests/profile-overview-fixture.html?view=${address}&collection=1&owner=1`);
      await page.locator('.visitor-light-field[data-ready]').waitFor();
      await page.locator('.visitor-profile-card').waitFor();
      await page.locator('.destination-opening').waitFor({ state: 'detached' });
      // Hold the intentional slow light movement so this measures the route blend alone.
      await page.evaluate(() => document.documentElement.style.setProperty('--field-speed', '0'));
      const pixels = async name => {
        const png = await page.screenshot({ path: `${output}/tab-field-${width}-${layout}-${theme}-${palette}-${name}.png` });
        return page.evaluate(async data => {
          const image = new Image(); image.src = 'data:image/png;base64,' + data; await image.decode();
          const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height;
          const context = canvas.getContext('2d'); context.drawImage(image, 0, 0);
          // The narrow viewer uses the full width apart from its 8px gutters.
          return [[3, 150], [image.width - 3, 150], [3, image.height - 20]].flatMap(([x, y]) =>
            [...context.getImageData(x, y, 1, 1).data].slice(0, 3));
        }, png.toString('base64'));
      };
      const before = await pixels('before');
      for (const name of ['Gallery', 'Writing', 'Profile']) {
        await page.locator('.visitor-tabs').getByRole('button', { name, exact: true }).click();
        await page.evaluate(() => window.backgroundReady);
        for (const time of [0, 50, 100, 150, 199]) {
          await page.evaluate(time => window.backgroundAnimations.forEach(animation => { animation.currentTime = time; }), time);
          const current = await pixels(`${name}-${time}`);
          assert.ok(current.every((value, index) => Math.abs(value - before[index]) < 4),
            `${width}/${theme}/${layout}/${name}/${time}: the unchanged background must not brighten or darken`);
        }
        await page.evaluate(() => window.backgroundAnimations.forEach(animation => animation.finish()));
        await page.evaluate(() => document.activeViewTransition?.finished);
      }
      await page.close();
    }
  } finally { await browser.close(); }
});
test('identity-only Profile preserves Gallery selection, camera and layout when navigating back', { timeout: 75000 }, async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.goto(`${origin}/browser-tests/profile-overview-fixture.html?view=${address}&collection=1&bulk=1`);
    const button = name => page.getByRole('button', { name, exact: true });
    await page.getByRole('heading', { name: 'Nomad', exact: true }).waitFor();
    await page.locator('main.visitor-profile-card').getByText('Human underneath', { exact: true }).waitFor();
    const profile = page.locator('main.visitor-profile-card');
    assert.ok(await profile.isVisible());
    const checkPortrait = async () => {
      const portrait = page.locator('.visitor-portrait');
      const size = await portrait.locator('img').boundingBox();
      assert.ok(size && size.width > 0 && Math.abs(size.width - size.height) < 1, 'The portrait is square');
      assert.ok(await portrait.evaluate(node => [node, node.querySelector('img')].every(el =>
        getComputedStyle(el).backgroundColor === 'rgba(0, 0, 0, 0)' && getComputedStyle(el).opacity === '1')));
    };
    await checkPortrait();
    const rim = await profile.evaluate(root => {
      const body = root.querySelector('.visitor-profile-body'), card = body.getBoundingClientRect();
      const image = body.querySelector('.visitor-portrait img').getBoundingClientRect();
      const inside = parseFloat(getComputedStyle(body, '::before').left) + 1;
      return [image.left-card.left, image.top-card.top, card.bottom-image.bottom]
        .every(inset => Math.abs(inset-inside) < 1);
    });
    assert.ok(rim, 'The portrait meets the inner stroke on all three exterior edges');
    assert.equal(await button('Profile index').count(), 0);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const background = { clip: { x: 20, y: 125, width: 140, height: 70 } };
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const still = await page.screenshot(background);
    await page.waitForTimeout(250);
    assert.deepEqual(await page.screenshot(background), still, 'Reduced motion holds the grain and lighting still');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await profile.getByText('Underneath', { exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: /^Open / }).count(), 0);
    assert.equal(await page.getByRole('heading', { name: 'Compositions', exact: true }).count(), 0);
    const theme = page.getByRole('switch', { name: 'Dark mode' });
    const dark = await theme.isChecked();
    await theme.press('Space');
    await page.waitForFunction(expected => document.querySelector('[role="switch"][aria-label="Dark mode"]').getAttribute('aria-checked') === String(expected), !dark);
    await button('Gallery').click();
    await page.getByRole('switch', { name: 'Grid view' }).uncheck();
    const workDetails = page.getByRole('complementary', { name: 'Work details' });
    await button('Open Vision').click();
    const description = workDetails.getByText('A study of the figure in shadow.');
    await description.waitFor();
    const descriptionLabel = await workDetails.getByText('Description', { exact: true }).boundingBox();
    const dimensionsLabel = await workDetails.getByText('Dimensions', { exact: true }).boundingBox();
    assert.ok(descriptionLabel.y + descriptionLabel.height < dimensionsLabel.y);
    await button('Open Anatomy').click();
    assert.equal(await workDetails.getByText('Description', { exact: true }).count(), 0);
    const artwork = page.getByRole('group', { name: 'Anatomy canvas' });
    await artwork.waitFor();
    const details = page.getByRole('complementary', { name: 'Work details' });
    await details.getByRole('heading', { name: 'Anatomy', exact: true }).waitFor();
    const [indexBox, canvasBox, detailsBox] = await Promise.all([
      page.getByRole('navigation', { name: 'Canvases', exact: true }).boundingBox(), artwork.boundingBox(), details.boundingBox(),
    ]);
    assert.ok(indexBox.x + indexBox.width <= canvasBox.x && canvasBox.x + canvasBox.width <= detailsBox.x,
      'The public list keeps its index, artwork and matching details in three columns');
    const layoutSwitch = page.getByRole('switch', { name: 'Grid view' });
    const switchBox = await layoutSwitch.boundingBox();
    assert.equal(await layoutSwitch.innerText(), '');
    const toolbar = page.getByRole('group', { name: 'Gallery controls' });
    const toolbarBox = await toolbar.boundingBox();
    assert.ok(Math.abs(toolbarBox.x + toolbarBox.width / 2 - 800) <= 1);
    assert.ok(switchBox.y + switchBox.height <= canvasBox.y);
    assert.ok(await toolbar.getByRole('button', { name: 'Wrap around' }).isDisabled());
    const switchCenter = { x: switchBox.x + switchBox.width / 2, y: switchBox.y + switchBox.height / 2 };
    await page.mouse.click(switchCenter.x, switchCenter.y);
    await page.locator('.workbench-overview-gallery').waitFor();
    assert.ok(await toolbar.getByRole('button', { name: 'Quick view' }).isVisible());
    await layoutSwitch.click();
    assert.equal(await layoutSwitch.isChecked(), false, 'Clicking the grid switch returns to list');
    await artwork.waitFor();
    assert.deepEqual(await layoutSwitch.boundingBox(), switchBox);
    const controls = page.locator('.composition-explorer-controls');
    const picker = await controls.getByRole('navigation', { name: 'Camera points' }).boundingBox();
    assert.ok(picker.y >= canvasBox.y + canvasBox.height && Math.abs(picker.x + picker.width / 2 - canvasBox.x - canvasBox.width / 2) <= 1);
    assert.ok(await controls.locator('button, summary').evaluateAll(items => items.every(item => item.getAttribute('aria-label') && (item.title === 'Fit artwork' ? /^\d+%$/.test(item.innerText.trim()) : !item.innerText.trim()))),
      'Only Fit artwork shows text and every footer action has an accessible name');
    for (const name of ['Zoom out', 'Zoom in', 'Complete canvas', 'Expand canvas']) {
      const icon = controls.getByRole('button', { name, exact: true }).locator('svg');
      const box = await icon.boundingBox();
      assert.equal(box?.width, Number(await icon.getAttribute('width')), `${name} renders at its intended width`);
    }
    const fit = controls.getByTitle('Fit artwork');
    const camera = () => artwork.evaluate(node => [node.dataset.cameraScale, node.dataset.cameraX, node.dataset.cameraY]);
    await fit.click();
    await page.waitForFunction(() => document.querySelector('[aria-label="Complete canvas"]').getAttribute('aria-pressed') === 'true');
    await page.waitForFunction(() => {
      const node = document.querySelector('.composition-explorer-viewport');
      const area = node.querySelector('[data-world-width]');
      const ratio = parseFloat(area.style.height) / parseFloat(area.style.width);
      const width = Number(area.dataset.worldWidth);
      return Math.abs(Number(node.dataset.cameraScale) - Math.min(2, (node.clientWidth - 48) / width, (node.clientHeight - 48) / (width * ratio))) < .00001;
    });
    // The formula tolerance can admit a penultimate animation frame. Capture
    // the complete authored fit before requiring exact return/memory equality.
    await page.waitForFunction(() => {
      const node = document.querySelector('.composition-explorer-viewport');
      const area = window.__overviewDraft.workbench.area;
      const scale = Math.min(2, (node.clientWidth - 48) / area.width, (node.clientHeight - 48) / area.height);
      const expected = [scale, node.clientWidth / 2 - (area.left + area.width / 2) * scale,
        node.clientHeight / 2 - (area.top + area.height / 2) * scale];
      return [node.dataset.cameraScale, node.dataset.cameraX, node.dataset.cameraY]
        .every((value, index) => Number(value) === expected[index]);
    });
    const fittedCamera = await camera();
    for (const activation of ['click', 'Enter', 'Space']) {
      await button('Zoom in').click();
      await artwork.press('ArrowRight');
      assert.notDeepEqual(await camera(), fittedCamera);
      if (activation === 'click') await fit.click();
      else {
        await button('Zoom out').focus();
        await page.keyboard.press('Tab');
        assert.ok(await fit.evaluate(node => node === document.activeElement));
        await page.keyboard.press(activation);
      }
      await page.waitForFunction(expected => {
        const camera = document.querySelector('.composition-explorer-viewport').dataset;
        return [camera.cameraScale, camera.cameraX, camera.cameraY].every((value, i) => value === expected[i]);
      }, fittedCamera);
    }
    await button('Zoom in').click();
    await page.waitForFunction(expected => Math.abs(Number(document.querySelector('.composition-explorer-viewport').dataset.cameraScale) - expected) < 1e-8, Math.min(4, Number(fittedCamera[0]) * 1.25));
    const zoom = await fit.textContent();
    await button('Profile').click();
    await page.getByRole('heading', { name: 'Nomad' }).waitFor();
    await checkPortrait();
    assert.ok(await profile.isVisible());
    await button('Gallery').click();
    await page.getByRole('group', { name: 'Anatomy canvas' }).waitFor();
    assert.equal(await fit.textContent(), zoom);
    await page.getByRole('switch', { name: 'Grid view' }).check();
    await page.locator('.workbench-overview-gallery').waitFor();
    await button('Profile').click();
    await button('Gallery').click();
    await page.locator('.workbench-overview-gallery').waitFor();
    assert.equal(await button('Open Private experiment').count(), 0);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
test('stepped Gallery zoom accumulates around the pointer and reverses from the visible scale', async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
    await page.goto(`${origin}/browser-tests/profile-overview-fixture.html?view=${address}&canvas=1&collection=1`);
    await page.getByRole('switch', { name: 'Grid view' }).uncheck();
    const frame = page.locator('.composition-explorer-viewport[data-camera-scale]');
    const results = await frame.evaluate(async el => {
      const scale = () => Number(el.dataset.cameraScale);
      const box = el.getBoundingClientRect(), x = 123, y = 97;
      const wheel = deltaY => el.dispatchEvent(new WheelEvent('wheel', {
        deltaY, ctrlKey: true, clientX: box.left + x, clientY: box.top + y, cancelable: true
      }));
      const worldX = () => (x - Number(el.dataset.cameraX)) / scale();
      const initial = scale(), anchor = worldX();
      wheel(-100); wheel(-100);
      const immediate = scale();
      await new Promise(resolve => setTimeout(resolve, 240));
      const final = scale(), drift = Math.abs(worldX() - anchor);
      wheel(-100); wheel(100);
      await new Promise(resolve => setTimeout(resolve, 240));
      return { initial, immediate, final, drift, reversed: scale() };
    });
    assert.equal(results.immediate, results.initial);
    assert.ok(Math.abs(results.final - results.initial * Math.exp(.4)) < .00001);
    assert.ok(results.drift < 1);
    assert.ok(Math.abs(results.reversed - results.final * Math.exp(-.2)) < .00001);
  } finally { await browser.close(); }
});
test('tile inspection returns by Escape or backdrop while direct List browsing stays open', async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await page.goto(`${origin}/browser-tests/profile-overview-fixture.html?view=${address}&canvas=1&collection=1`);
    const layout = page.getByRole('switch', { name: 'Grid view' });
    const frame = page.locator('.composition-explorer-viewport');
    await layout.check();
    for (const method of ['Escape', 'background']) {
      const tile = page.locator('.workbench-overview-card-open:visible').first();
      await tile.click();
      await frame.waitFor();
      await frame.click();
      await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
      assert.equal(await layout.isChecked(), false);
      if (method === 'Escape') await page.keyboard.press('Escape');
      else await page.locator('.workbench-overview').click({ position: { x: 3, y: 3 } });
      await page.locator('.workbench-overview-gallery').waitFor();
      assert.ok(await layout.isChecked());
    }
    await layout.uncheck();
    await frame.waitFor();
    await page.keyboard.press('Escape');
    await page.locator('.workbench-overview').click({ position: { x: 3, y: 3 } });
    assert.equal(await layout.isChecked(), false);
  } finally { await browser.close(); }
});
test('Gallery remembers independent rails without moving the zoomed canvas', async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await page.goto(`${origin}/browser-tests/profile-overview-fixture.html?view=${address}&canvas=1&collection=1`);
    const layout = page.getByRole('switch', { name: 'Grid view' });
    const button = name => page.getByRole('button', { name, exact: true });
    await layout.uncheck();
    const frame = page.locator('.composition-explorer-viewport');
    const geometry = () => frame.evaluate(node => {
      const { x, y, width, height } = node.getBoundingClientRect();
      return [x, y, width, height, node.dataset.cameraX, node.dataset.cameraY, node.dataset.cameraScale];
    });
    await button('Zoom in').click();
    const before = await geometry();
    await button('Hide info').locator('.lucide-chevron-left').waitFor();
    await button('Hide index').locator('.lucide-chevron-right').waitFor();
    await button('Hide info').focus();
    await button('Hide info').press('Enter');
    assert.ok(await button('Show info').evaluate(node => node === document.activeElement));
    assert.ok(await page.locator('.visitor-work-details').isHidden());
    assert.deepEqual(await geometry(), before);
    await layout.check();
    assert.equal(await page.locator('.gallery-rail-toggle').count(), 0);
    await layout.uncheck();
    assert.ok(await button('Show info').isVisible());
    assert.ok(await button('Hide index').isVisible());
    await button('Hide index').click();
    await page.reload();
    await layout.uncheck();
    await button('Show index').locator('.lucide-chevron-left').waitFor();
    await button('Show info').locator('.lucide-chevron-right').waitFor();
    assert.ok(await page.locator('.composition-index-sidebar').isHidden());
    await button('Show info').click();
    assert.ok(await page.locator('.visitor-work-details').isVisible());
    assert.ok(await button('Show index').isVisible());
  } finally { await browser.close(); }
});
test('Gallery viewer covers its clamped frame and keeps controls below at the 1100px breakpoint', async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 700 }, reducedMotion: 'reduce' });
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.goto(`${origin}/browser-tests/profile-overview-fixture.html?view=${address}&canvas=1&collection=1&landscape-gallery=1`);
    await page.getByRole('switch', { name: 'Grid view' }).uncheck();
    const frame = page.locator('.composition-explorer-viewport');
    const toolbar = page.getByRole('group', { name: 'Gallery controls' });
    assert.equal(await toolbar.getByRole('slider').count(), 0);
    assert.ok(await toolbar.getByRole('button', { name: 'Quick view' }).isDisabled());
    assert.ok(await toolbar.getByRole('button', { name: 'Wrap around' }).isDisabled());
    for (const [name, expectedRatio] of [['Vision', 4/5], ['Anatomy', 4/3]]) {
      await page.getByRole('button', { name: 'Open ' + name, exact: true }).click();
      await page.getByRole('group', { name: name + ' canvas', exact: true }).waitFor();
      for (const [width, height] of [[1920, 700], [1440, 1100], [1100, 600], [1099, 900], [940, 700], [390, 844]]) {
        await page.setViewportSize({ width, height });
        await page.waitForFunction(() => {
          const node = document.querySelector('.composition-explorer-viewport');
          const art = node.querySelector('[data-world-width]').getBoundingClientRect();
          const frame = node.getBoundingClientRect();
          return art.width >= node.clientWidth - 1 && art.height >= node.clientHeight - 1
            && Math.abs(art.x + art.width / 2 - frame.x - frame.width / 2) <= 1;
        });
        const box = await frame.boundingBox();
        const bounds = await frame.evaluate(node => {
          const rect = node.querySelector('.workbench-overview-canvas').getBoundingClientRect();
          const shape = getComputedStyle(node);
          return { width: rect.width, height: rect.height, shadow: shape.boxShadow, radius: shape.borderRadius, border: shape.borderTopWidth,
            clip: getComputedStyle(node.firstElementChild).clipPath, after: getComputedStyle(node, '::after').content };
        });
        const ratio = Math.max(.8, Math.min(4/3, bounds.width / bounds.height * (width < 1100 ? 1 : 1.15)));
        assert.ok(Math.abs(ratio - expectedRatio) < .005);
        assert.ok(Math.abs(box.width / box.height - ratio) < .005);
        assert.ok(Math.abs(box.x + box.width / 2 - width / 2) <= 1);
        const header = await page.locator('.visitor-header').boundingBox();
        const controls = await page.locator('.composition-explorer-controls').boundingBox();
        if (width < 1100) {
          assert.ok(Math.abs(box.width - (width - 16)) <= 1);
          assert.ok(Math.abs(box.y - header.y - header.height - 32) <= 1);
        } else {
          assert.ok(box.height <= height * .84 + 1);
          assert.ok(Math.abs(box.y + (box.height + controls.height) / 2 - height / 2) <= header.height / 2 + 1);
        }
        assert.ok(bounds.width >= box.width - 3 && bounds.height >= box.height - 3);
        assert.deepEqual([bounds.border, bounds.shadow, bounds.radius, bounds.clip, bounds.after], ['1px', 'none', '12px', 'none', 'none']);
        assert.ok(Math.abs(controls.y - box.y - box.height) <= 1);
      }
    }
    await page.getByRole('button', { name: 'Open Anatomy', exact: true }).click();
    await page.getByRole('switch', { name: 'Grid view' }).check();
    await page.locator('.workbench-overview-gallery').waitFor();
    assert.ok(await page.locator('[data-card-id="workbench:anatomy"]').evaluateAll(cards => cards.some(card => {
      const box = card.getBoundingClientRect(), view = card.closest('.workbench-overview-gallery').getBoundingClientRect();
      return box.left >= view.left - 1 && box.right <= view.right + 1 && box.top >= view.top - 1 && box.bottom <= view.bottom + 1;
    })));
  } finally { await browser.close(); }
});
test('the Gallery frame keeps its theme tint while the artwork travels and after it lands', async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  try {
    await mkdir(output, { recursive: true });
    for (const [width, theme, palette] of [[1440, 'dark', 'brass-ink'], [980, 'light', 'storm-glass']]) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
      await page.addInitScript(({ theme, palette }) => {
        localStorage.setItem('inscape:interface-theme', theme);
        localStorage.setItem('inscape:interface-palette', palette);
      }, { theme, palette });
      await page.goto(`${origin}/browser-tests/profile-overview-fixture.html?view=${address}&canvas=1&collection=1`);
      const frame = page.locator('.composition-explorer-viewport');
      await page.getByRole('button', { name: 'Zoom out', exact: true }).click({ clickCount: 3 });
      const colors = await frame.evaluate(node => {
        const css = getComputedStyle(node), ctx = document.createElement('canvas').getContext('2d');
        const rgb = color => {
          ctx.fillStyle = color; ctx.fillRect(0, 0, 1, 1);
          return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
        };
        return { base: rgb(css.getPropertyValue('--interface-environment')), mat: rgb(css.backgroundColor) };
      });
      assert.ok(colors.mat.every((c, i) => c < colors.base[i] && c > colors.base[i] * .7));
      await enterGallery(page);
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.getByRole('button', { name: 'Open Vision', exact: true }).click();
      await page.waitForFunction(() => {
        const flight = document.querySelector('.owner-canvas-journey[data-direction="list"]');
        if (!flight?.getAnimations().length) return false;
        for (const animation of flight.getAnimations({ subtree: true })) {
          animation.pause(); animation.currentTime = animation.effect.getTiming().duration * .4;
        }
        return true;
      });
      await page.evaluate(() => document.activeViewTransition?.finished);
      assert.equal(await page.locator('.owner-canvas-journey').evaluate(node => getComputedStyle(node).backgroundColor),
        'rgba(0, 0, 0, 0)', 'Only the fixed frame supplies the viewer tint');
      const fixed = await frame.boundingBox();
      for (const phase of ['moving', 'landed']) {
        assert.deepEqual(await frame.boundingBox(), fixed, 'The viewport stays in place through the handoff');
        assert.equal(await frame.locator('.workbench-overview-preview').evaluate(node => getComputedStyle(node).opacity),
          phase === 'moving' ? '0' : '1');
        const png = await page.screenshot({ path: `${output}/static-frame-${theme}-${phase}.png` });
        const pixel = await page.evaluate(async ({ png, x, y }) => {
          const image = new Image(); image.src = 'data:image/png;base64,' + png; await image.decode();
          const ctx = document.createElement('canvas').getContext('2d');
          ctx.drawImage(image, x, y, 1, 1, 0, 0, 1, 1);
          return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
        }, { png: png.toString('base64'), x: Math.floor(fixed.x + fixed.width - 18), y: Math.floor(fixed.y + 18) });
        assert.ok(pixel.every((v, i) => Math.abs(v - colors.mat[i]) <= 1), `${theme}/${phase}: ${pixel} vs ${colors.mat}`);
        if (phase === 'moving') {
          await page.locator('.owner-canvas-journey').evaluate(node => node.getAnimations({ subtree: true }).forEach(a => a.play()));
          await page.locator('.gallery-layout-flight').waitFor({ state: 'detached' });
        }
      }
      await page.close();
    }
  } finally { await browser.close(); }
});

test('a near-square work matches the desktop Gallery frame reference', async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 2048, height: 1086 }, reducedMotion: 'reduce' });
    await page.goto(`${origin}/browser-tests/profile-overview-fixture.html?view=${address}&canvas=1&collection=1&square-work=1`);
    const frame = page.locator('.composition-explorer-viewport');
    await frame.waitFor();
    const box = await frame.boundingBox(), below = await page.locator('.composition-explorer-controls').boundingBox();
    assert.ok(Math.abs(box.width / 2048 - .525) < .01);
    assert.ok(Math.abs(box.height / 1086 - .84) < .01);
    assert.ok(Math.abs(box.x + box.width / 2 - 1024) <= 1);
    assert.ok(Math.abs((box.y + below.y + below.height) / 2 - 543) <= 1);
    assert.deepEqual(await frame.evaluate(node => {
      const css = getComputedStyle(node);
      return [css.borderTopWidth, css.boxShadow, css.paddingTop, getComputedStyle(node, '::after').content];
    }), ['1px', 'none', '0px', 'none']);
  } finally { await browser.close(); }
});

test('Quick view returns to the clicked wrap copy and keeps the grid position', async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.goto(`${origin}/browser-tests/profile-overview-fixture.html?view=${address}&canvas=1&collection=1&large-gallery=1&landscape-gallery=1`);
    const toolbar = page.getByRole('group', { name: 'Gallery controls' });
    const layout = toolbar.getByRole('switch', { name: 'Grid view' }), quick = toolbar.getByRole('button', { name: 'Quick view' });
    assert.equal(await layout.isChecked(), false);
    assert.equal(await toolbar.getByRole('switch').count(), 1);
    await layout.check();
    assert.ok(await layout.isChecked());
    assert.equal(await quick.getAttribute('aria-pressed'), 'false');
    await quick.click();
    const gallery = page.locator('.workbench-overview-gallery');
    let inspected;
    for (const motion of ['no-preference', 'reduce']) {
      await page.emulateMedia({ reducedMotion: motion });
      await gallery.evaluate(host => {
        const cycle = host.querySelector('[data-gallery-cycle="0"]');
        host.scrollLeft = cycle.offsetWidth * 2 - host.clientWidth * .58;
      });
      await page.waitForFunction(() => !!document.querySelector('[data-gallery-cycle="1"]'));
      const target = await gallery.evaluate(host => {
        const bounds = host.getBoundingClientRect();
        const tile = [...host.querySelectorAll('[data-gallery-cycle]:not([data-gallery-cycle="0"]) [data-card-id]')].find(node => {
          const box = node.getBoundingClientRect();
          return box.left > bounds.left && box.right <= bounds.right && box.bottom <= bounds.bottom;
        });
        const box = tile.getBoundingClientRect();
        return { x: box.x, y: box.y, scroll: host.scrollLeft, cycle: tile.parentElement.dataset.galleryCycle, id: tile.dataset.cardId, name: tile.querySelector('.workbench-overview-card-title').textContent };
      });
      inspected = target;
      await page.mouse.click(target.x + 10, target.y + 10);
      const viewer = page.getByRole('dialog', { name: 'View ' + target.name });
      await viewer.waitFor();
      if (motion === 'reduce') {
        const dialog = page.getByRole('dialog'), frame = dialog.locator('.canvas-presentation-surface[data-ready]:not([data-moving])');
        const box = await frame.boundingBox();
        const next = dialog.getByRole('button', { name: /^Next artwork:/ });
        const previous = dialog.getByRole('button', { name: /^Previous artwork:/ });
        const side = await previous.boundingBox();
        assert.ok(side.height < box.height && side.x + side.width < box.x);
        assert.match(await dialog.evaluate(node => getComputedStyle(node, '::backdrop').backdropFilter), /blur/);
        const incomingCanvas = await next.evaluateHandle(button => button.closest('.quick-view-neighbor').querySelector('.workbench-overview-canvas'));
        await next.click();
        assert.notEqual(await dialog.getAttribute('aria-label'), 'View ' + target.name);
        assert.ok(await incomingCanvas.evaluate(canvas => canvas === document.querySelector('dialog .canvas-presentation-surface .workbench-overview-canvas')),
          'The painted neighboring canvas survives promotion to the center');
        await incomingCanvas.dispose();
        const current = await frame.boundingBox();
        const ratio = await dialog.evaluate(node => Number(node.style.getPropertyValue('--canvas-ratio')));
        assert.ok(Math.abs(current.width / current.height - ratio) < .005);
        assert.ok(Math.abs(box.width / box.height - ratio) > .5, 'Portrait and landscape retain distinct frame ratios');
        assert.ok(side.x < 0 && side.x + side.width <= 48);
        assert.equal(await dialog.evaluate(node => getComputedStyle(node).clipPath), 'none');
        const x = current.x + current.width / 2, y = current.y + current.height / 2;
        await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 90, y, { steps: 6 });
        const outgoing = await frame.boundingBox(), incoming = await previous.boundingBox();
        assert.ok(outgoing.width < current.width && outgoing.x > current.x && incoming.width > 0);
        await page.mouse.up();
        await viewer.waitFor();
        await viewer.press('ArrowRight');
        assert.notEqual(await dialog.getAttribute('aria-label'), 'View ' + target.name);
        await dialog.press('Escape');
      } else await viewer.press('Escape');
      if (motion === 'no-preference') {
        const frame = await page.waitForFunction(() => {
          const animated = document.querySelector('dialog[data-closing] [data-moving]')?.getAnimations()[0];
          return animated?.effect.getKeyframes().at(-1);
        });
        const end = await frame.jsonValue();
        assert.ok(Math.abs(parseFloat(end.left) - target.x) < 1 && Math.abs(parseFloat(end.top) - target.y) < 1);
      }
      await viewer.waitFor({ state: 'detached' });
      assert.equal(await gallery.evaluate(host => host.scrollLeft), target.scroll);
      assert.ok(await layout.isChecked());
    }
    await quick.click();
    await page.mouse.click(inspected.x + 10, inspected.y + 10);
    await page.getByRole('group', { name: inspected.name + ' canvas' }).waitFor();
    await layout.check();
    const copy = gallery.locator(`[data-gallery-cycle="${inspected.cycle}"] [data-card-id="${inspected.id}"]`);
    const after = await copy.boundingBox();
    assert.ok(Math.abs(inspected.x - after.x) < 1 && Math.abs(inspected.y - after.y) < 1);
    await page.getByRole('switch', { name: 'Grid view' }).uncheck();
    await page.getByRole('group', { name: inspected.name + ' canvas' }).waitFor();
    await layout.check();
    await copy.waitFor();
    assert.deepEqual(await copy.boundingBox(), after, 'The toolbar round trip returns to its departure tile');
  } finally { await browser.close(); }
});
test('the first List to Grid flight lands while later script requests are held', async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  let release;
  const held = new Promise(resolve => { release = resolve; });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
    await page.addInitScript(address => sessionStorage.setItem('inscape.gallery.view.' + address,
      JSON.stringify({ layout: 'list', selectedId: 'workbench:anatomy' })), address);
    await page.goto(`${origin}/browser-tests/profile-overview-fixture.html?view=${address}&tab=gallery&collection=1&owner=1`);
    await page.locator('.composition-explorer-viewport .workbench-overview-canvas').waitFor();
    await page.route('**/*', async route => {
      if (['script', 'stylesheet'].includes(route.request().resourceType())) await held;
      await route.continue();
    });
    const indexMat = await page.locator('.composition-explorer-viewport > .workbench-overview-preview').evaluate(node => {
      const style = getComputedStyle(node);
      return { background: style.backgroundColor, clip: style.clipPath === 'none' ? 'inset(0px)' : style.clipPath };
    });
    // Exercise a first-mount adjustment after the tile's initial measurement.
    await page.evaluate(() => {
      const observer = new MutationObserver(() => {
        const tile = document.querySelector('[data-card-id][data-layout-flight-target]');
        if (!tile) return;
        observer.disconnect();
        tile.closest('.workbench-overview-grid-host').style.marginTop = '48px';
      });
      observer.observe(document.querySelector('.workbench-overview'), { subtree: true, attributes: true, attributeFilter: ['data-layout-flight-target'] });
    });
    await page.getByRole('switch', { name: 'Grid view' }).check();
    const target = page.locator('.workbench-overview-card[data-layout-flight-target]');
    await target.waitFor({ state: 'attached', timeout: 4000 });
    const id = await target.getAttribute('data-card-id');
    assert.equal(id, 'workbench:anatomy');
    await page.waitForFunction(() => document.querySelector('.gallery-layout-flight .owner-canvas-journey')?.getAnimations().length);
    const landing = await page.locator('.gallery-layout-flight .owner-canvas-journey').evaluate(node => {
      const motion = node.getAnimations()[0];
      const end = motion.effect.getKeyframes().at(-1);
      const reveal = document.querySelector('.workbench-overview-grid-host').getAnimations()[0];
      const mount = node.querySelector('.workbench-overview-preview').getAnimations()[0];
      const [start] = mount.effect.getKeyframes();
      return { mat: { background: start.backgroundColor, clip: start.clipPath },
        mountStart: mount.startTime === motion.startTime,
        frame: [end.left, end.top, end.width, end.height].map(parseFloat),
        synchronized: reveal && reveal.startTime === motion.startTime };
    });
    assert.deepEqual(landing.mat, indexMat, 'The moving frame starts with the visible index mat and inset');
    assert.equal(landing.mountStart, true, 'The mat and canvas share their start time');
    assert.equal(landing.synchronized, true, 'Tiles reveal on the same timeline as the moving work');
    await page.locator('.gallery-layout-flight').waitFor({ state: 'hidden' });
    assert.ok(await page.locator(`[data-card-id="${id}"] .workbench-overview-canvas`).first().isVisible());
    const box = await page.locator(`[data-card-id="${id}"]`).first().boundingBox();
    assert.ok([box.x, box.y, box.width, box.height].every((value, i) => Math.abs(value - landing.frame[i]) < 1),
      'The first flight ends at the settled tile');
  } finally { release(); await browser.close(); }
});
test('a short wrapped gallery centres its rows and paints the full backdrop during a mobile layout switch', { timeout: 45000 }, async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'no-preference' });
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.goto(`${origin}/browser-tests/profile-overview-fixture.html?view=${address}&canvas=1&collection=1&theme=light`);
    const grid = page.getByRole('switch', { name: 'Grid view' });
    await grid.uncheck();
    await page.locator('.composition-explorer-viewport').waitFor();
    await page.locator('.gallery-layout-flight').waitFor({ state: 'hidden' });
    await grid.check();
    await grid.uncheck();
    await page.waitForTimeout(150);
    assert.equal(await grid.isChecked(), false);
    assert.equal(await page.locator('.workbench-overview').getAttribute('data-layout'), 'list');
    await grid.check();
    const cycle = page.locator('[data-gallery-cycle="0"]');
    await cycle.waitFor();
    await page.locator('.gallery-layout-flight').waitFor({ state: 'hidden' });
    assert.equal(await page.locator('[data-gallery-cycle]').count(), 1);
    const margins = await cycle.evaluate(node => {
      const frame = node.getBoundingClientRect();
      const cards = [...node.querySelectorAll('[data-card-id]')].map(card => card.getBoundingClientRect());
      return [Math.min(...cards.map(box => box.top)) - frame.top, frame.bottom - Math.max(...cards.map(box => box.bottom))];
    });
    assert.ok(Math.abs(margins[0] - margins[1]) < 2, 'Empty tracks leave equal room above and below the works');
    await grid.uncheck();
    await page.waitForFunction(() => {
      const animations = document.querySelector('.gallery-layout-flight .owner-canvas-journey')?.getAnimations({ subtree: true });
      if (!animations?.length) return false;
      for (const animation of animations) { animation.pause(); animation.currentTime = 120; }
      return true;
    });
    const png = await page.screenshot();
    const opaque = await page.evaluate(async encoded => {
      const bytes = Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
      const frame = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const context = new OffscreenCanvas(frame.width, frame.height).getContext('2d');
      context.drawImage(frame, 0, 0);
      const { data } = context.getImageData(0, 0, frame.width, frame.height);
      frame.close();
      for (let alpha = 3; alpha < data.length; alpha += 4) if (data[alpha] !== 255) return false;
      return true;
    }, png.toString('base64'));
    assert.ok(opaque, 'The moving artwork leaves the visible background fully painted');
  } finally { await browser.close(); }
});
async function enterGallery(page) {
  await page.getByRole('switch', { name: 'Grid view' }).check();
  assert.ok(await page.getByRole('switch', { name: 'Grid view' }).isChecked());
  await page.locator('.workbench-overview-gallery').waitFor();
}
const waitForVisibleGallerySvgs = page => page.waitForFunction(() => {
  const root = document.querySelector('.workbench-overview-gallery');
  if (!root) return false;
  const bounds = root.getBoundingClientRect();
  const visible = [...root.querySelectorAll('.workbench-overview-card')].filter(card => {
    const box = card.getBoundingClientRect();
    return box.right > bounds.left + 1 && box.left < bounds.right - 1 && box.bottom > bounds.top + 1 && box.top < bounds.bottom - 1;
  });
  return visible.length > 0 && visible.every(card => {
    const hosts = [...card.querySelectorAll('[data-svg-artwork-host]')];
    return hosts.length > 0 && hosts.every(host => host.querySelector('iframe[data-svg-paint="ready"]'));
  });
});

test('published wrap keeps every visible SVG preview painted through wheel and touch transitions', { timeout: 90000 }, async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  try {
    for (const touch of [false, true]) {
      const page = await browser.newPage({ viewport: { width: 390, height: 900 }, hasTouch: touch, deviceScaleFactor: 2 });
      await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
      await page.goto(`${origin}/browser-tests/profile-overview-fixture.html?view=${address}&composition=1&collection=1&large-gallery=1&canvas=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await enterGallery(page);
      await waitForVisibleGallerySvgs(page);
      const frames = await measureGalleryScroll(page, { touch });
      await mkdir(output, { recursive: true });
      await writeFile(`${output}/wrap-${touch ? 'touch' : 'wheel'}-frames.json`, JSON.stringify(frames));
      assert.deepEqual(frames.filter(frame => frame.missing.length), [], 'No blank artwork at any sampled animation frame');
      const cycle = await page.locator('[data-gallery-cycle="0"]').boundingBox();
      for (const direction of [1, -1]) assert.ok(frames.some((frame, i) => i && frame.direction === direction &&
        (frame.scroll - frames[i - 1].scroll) * direction < -cycle.width / 4), `Input crosses a wrap in direction ${direction}`);
      await page.screenshot({ path: `${output}/wrap-${touch ? 'touch' : 'wheel'}-390.png` });
      await page.close();
    }
  } finally { await browser.close(); }
});

test('a capacity Gallery prepares a bounded neighborhood, pauses hidden documents and disposes them on departure', { timeout: 90000 }, async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 700 }, deviceScaleFactor: 2 });
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(observeSvgFirstPaint);
    await page.addInitScript(() => {
      window.galleryArtworkVisibility = null;
      addEventListener('message', event => {
        if (event.source === parent && ['inscape:html-artwork-visibility', 'inscape:artwork-source'].includes(event.data?.type))
          window.galleryArtworkVisibility = event.data.visible;
      });
    });
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.goto(`${origin}/browser-tests/profile-overview-fixture.html?view=${address}&collection=1&large-gallery=1&gallery-count=30&distinct-gallery=1&canvas=1`, { waitUntil: 'domcontentloaded' });
    await enterGallery(page);
    await waitForVisibleGallerySvgs(page);
    await page.evaluate(() => {
      const root = document.querySelector('.workbench-overview-gallery');
      window.galleryResources = { maximumDocuments: 0, maximumWorkIds: 0, sample: true };
      const sample = () => {
        const report = window.galleryResources;
        report.maximumDocuments = Math.max(report.maximumDocuments, root.querySelectorAll('iframe').length);
        report.maximumWorkIds = Math.max(report.maximumWorkIds, new Set([...root.querySelectorAll('.workbench-overview-preview')].map(node => node.closest('[data-card-id]').dataset.cardId)).size);
        const { sources, copies } = window.svgFirstPaintPixels;
        const pixels = nodes => [...nodes].reduce((sum, node) => sum + node.width * node.height, 0);
        report.maximumSourcePixels = Math.max(report.maximumSourcePixels || 0, pixels(sources));
        report.maximumCopyPixels = Math.max(report.maximumCopyPixels || 0, pixels(copies));
        report.maximumSourceCanvases = Math.max(report.maximumSourceCanvases || 0, [...sources].filter(node => node.width && node.height).length);
        report.maximumCopyCanvases = Math.max(report.maximumCopyCanvases || 0, [...copies].filter(node => node.width && node.height).length);
        report.maximumCanvasSide = Math.max(report.maximumCanvasSide || 0, ...[...sources, ...copies].flatMap(node => [node.width, node.height]));
        if (report.sample) requestAnimationFrame(sample);
      };
      sample();
    });
    const frames = await measureGalleryScroll(page);
    await page.waitForFunction(() => [...document.querySelectorAll('.workbench-overview-gallery iframe')].every(frame => frame.dataset.svgPaint === 'ready'));
    const resources = await page.evaluate(() => {
      window.galleryResources.sample = false;
      const root = document.querySelector('.workbench-overview-gallery');
      const contents = [window.__overviewPublication, ...window.__overviewPublication.canvases.map(entry => entry.content)];
      const distinctSourceCount = new Set(contents.flatMap(content => [...(content.imageModules || []), ...(content.composition?.imageModules || [])].map(record => record.artwork.asset.media.url))).size;
      return { ...window.galleryResources, distinctSourceCount, totalWorks: window.__overviewPublication.canvases.length + 1,
        visualCopies: root.querySelectorAll('[data-gallery-cycle]').length };
    });
    assert.equal(resources.totalWorks, 30);
    assert.equal(resources.distinctSourceCount, 30, 'Capacity loading cannot reuse one shared SVG source');
    assert.ok(resources.maximumCanvasSide <= 512, 'Shared and display backing stores are capped');
    assert.ok(resources.maximumSourceCanvases <= resources.maximumWorkIds);
    assert.ok(resources.maximumCopyCanvases <= resources.maximumWorkIds * resources.visualCopies);
    assert.ok(resources.maximumWorkIds > 0 && resources.maximumWorkIds < resources.totalWorks, 'Preparation stays a strict subset of the capacity collection');
    assert.ok(resources.maximumDocuments <= resources.maximumWorkIds * resources.visualCopies, 'Each prepared copy owns at most its one authored SVG');
    resources.visibility = await Promise.all((await page.locator('.workbench-overview-gallery iframe').elementHandles()).map(async handle => {
      const visible = await handle.evaluate(frame => {
        const box = frame.closest('.workbench-overview-card').getBoundingClientRect();
        const bounds = frame.closest('.workbench-overview-gallery').getBoundingClientRect();
        return box.right > bounds.left && box.left < bounds.right && box.bottom > bounds.top && box.top < bounds.bottom;
      });
      const frame = await handle.contentFrame();
      return { visible, playing: await frame.evaluate(() => window.galleryArtworkVisibility) };
    }));
    assert.ok(resources.visibility.some(value => value.visible && value.playing === true), 'Visible artwork receives playback');
    assert.ok(resources.visibility.some(value => !value.visible), 'The check includes retained offscreen copies');
    assert.ok(resources.visibility.filter(value => !value.visible).every(value => value.playing === false), 'Retaining hidden copies does not play them');
    await page.getByRole('navigation', { name: 'Profile navigation' }).getByRole('button', { name: 'Profile', exact: true }).click();
    assert.equal(await page.locator('iframe.artwork-svg-document').count(), 0, 'Leaving Gallery disposes every prepared document');
    resources.documentsAfterDeparture = 0;
    resources.canvasAfterDeparture = await page.evaluate(() => {
      const pixels = nodes => [...nodes].reduce((sum, node) => sum + node.width * node.height, 0);
      return { sources: pixels(window.svgFirstPaintPixels.sources), copies: pixels(window.svgFirstPaintPixels.copies) };
    });
    assert.deepEqual(resources.canvasAfterDeparture, { sources: 0, copies: 0 }, 'Leaving Gallery frees shared and display backing stores');
    resources.frameIntervals = frames.slice(1).map((frame, index) => frame.time - frames[index].time);
    resources.missingFrames = frames.filter(frame => frame.missing.length);
    assert.deepEqual(errors, []);
    await mkdir(output, { recursive: true });
    await writeFile(`${output}/capacity-preparation.json`, JSON.stringify(resources, null, 2));
    assert.deepEqual(resources.missingFrames, [], 'Every visible preview stays painted while the bounded neighborhood changes');
  } finally { await browser.close(); }
});
for (const width of [390, 1440]) test(`published gallery, wrap, shared viewer, metadata and return at ${width}`, { timeout: 90000 }, async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width, height: 900 }, hasTouch: width === 390 });
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.goto(`${origin}/browser-tests/profile-overview-fixture.html?view=${address}&composition=1&collection=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.getByRole('button', { name: 'Gallery', exact: true }).click();
    await enterGallery(page);
    const before = await page.evaluate(() => ({ publication: JSON.stringify(window.__overviewPublication), local: JSON.stringify(window.__galleryStore.getBackupSnapshot()), storage: JSON.stringify({ ...localStorage }) }));
    assert.equal(await page.getByRole('button', { name: 'Open Private experiment', exact: true }).count(), 0);
    assert.equal(await page.getByRole('button', { name: /^(Edit|Crop|New Workbench)/ }).count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Open Vision', exact: true }).count(), 1, 'Only one accessible collection');
    assert.equal(await page.locator('[data-gallery-cycle]').count(), 1, 'A fitting collection appears once');
    await page.locator('.workbench-overview-gallery').evaluate(node => { node.scrollLeft += 1200; });
    const tile = page.getByRole('button', { name: 'Open Anatomy', exact: true });
    await tile.scrollIntoViewIfNeeded();
    if (width === 390) { await tile.tap(); await page.getByRole('article').filter({ has: tile }).getByRole('button', { name: 'View', exact: true }).tap(); }
    else await tile.click();
    await page.getByRole('group', { name: 'Anatomy canvas' }).waitFor();
    await page.getByRole('complementary', { name: 'Work details' }).getByRole('heading', { name: 'Anatomy' }).waitFor();
    assert.equal(await page.getByRole('dialog').count(), 0);
    await mkdir(output, { recursive: true });
    await page.screenshot({ path: `${output}/canvas-${width}.png` });
    await page.getByRole('switch', { name: 'Grid view' }).check();
    await page.locator('.workbench-overview-gallery').waitFor();
    await page.waitForFunction(() => document.querySelectorAll('.workbench-overview-card .image-module__artwork[data-media-state="ready"] image, .workbench-overview-card .navigator-object image, .workbench-overview-card iframe[data-svg-paint="ready"]').length > 0);
    await page.waitForTimeout(750);
    await page.screenshot({ path: `${output}/gallery-${width}.png` });
    assert.ok(await page.locator('.workbench-overview').evaluate(node => node.scrollWidth <= node.clientWidth + 1));
    await page.getByRole('navigation', { name: 'Profile navigation' }).getByRole('button', { name: 'Profile', exact: true }).click();
    await page.getByRole('heading', { name: 'Nomad', exact: true }).waitFor();
    await page.goBack();
    await page.locator('.workbench-overview-gallery').waitFor();
    assert.deepEqual(await page.evaluate(() => ({ publication: JSON.stringify(window.__overviewPublication), local: JSON.stringify(window.__galleryStore.getBackupSnapshot()), storage: JSON.stringify({ ...localStorage }) })), before);
    assert.deepEqual(errors, []);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await enterGallery(page);
    assert.ok(await page.locator('.visitor-publication').evaluate(node => getComputedStyle(node).backgroundColor !== 'rgba(0, 0, 0, 0)'));
  } finally { await browser.close(); }
});
test('publication review defaults to the current canvas and names every explicitly selected addition', { timeout: 90000 }, async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.goto(`${origin}/browser-tests/profile-overview-fixture.html?publish=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    const first = page.getByRole('checkbox', { name: /Vision/ });
    await first.waitFor(); assert.equal(await first.isChecked(), true);
    assert.equal(await page.getByRole('checkbox', { name: /Anatomy/ }).isChecked(), false);
    assert.equal(await page.getByRole('checkbox', { name: /Private experiment/ }).isChecked(), false);
    assert.equal(await page.getByRole('checkbox', { name: /Profile details/ }).isChecked(), true);
    await page.getByRole('checkbox', { name: /Anatomy/ }).check();
    await page.getByRole('button', { name: 'Prepare publication', exact: true }).click();
    await page.getByRole('button', { name: 'Make presentation public', exact: true }).waitFor();
    await page.getByRole('checkbox', { name: /Anatomy/ }).uncheck();
    await page.getByRole('button', { name: 'Prepare publication', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Select all changed compositions', exact: true }).click();
    assert.equal(await page.getByRole('checkbox', { name: /Private experiment/ }).isChecked(), true);
  } finally { await browser.close(); }
});

test('invalid publication replacement requires current consent and invalidates prepared snapshots when withdrawn or rechecked', { timeout: 90000 }, async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.goto(`${origin}/browser-tests/profile-overview-fixture.html?publish=1&invalid-publication=1`, { waitUntil: 'domcontentloaded' });
    const consent = page.getByRole('checkbox', { name: 'Replace the invalid publication with my selected local content', exact: true });
    const prepare = page.getByRole('button', { name: 'Prepare publication', exact: true });
    await consent.waitFor();
    assert.equal(await consent.isChecked(), false);
    assert.equal(await prepare.isDisabled(), true);
    assert.equal(await page.getByRole('checkbox', { name: /Profile details/ }).isChecked(), true);
    assert.equal(await page.getByRole('checkbox', { name: /Profile details/ }).isDisabled(), true);
    assert.equal(await page.getByRole('checkbox', { name: /Private experiment/ }).isChecked(), false);
    const localWork = page.getByRole('checkbox', { name: /Anatomy/ });
    assert.equal(await localWork.isChecked(), false);
    assert.equal(await page.getByRole('checkbox', { name: /Vision/ }).isChecked(), false);
    const before = await page.evaluate(() => JSON.stringify(window.__galleryStore.getBackupSnapshot()));
    await consent.check();
    assert.equal(await prepare.isDisabled(), true);
    await localWork.check();
    await prepare.click();
    await page.getByRole('button', { name: 'Make presentation public', exact: true }).waitFor();
    assert.equal(await page.evaluate(() => JSON.stringify(window.__galleryStore.getBackupSnapshot())), before);
    await consent.uncheck();
    assert.equal(await prepare.isDisabled(), true);
    assert.equal(await page.getByRole('button', { name: 'Make presentation public', exact: true }).count(), 0);
    await consent.check();
    await page.getByRole('button', { name: 'Recheck publication fixture', exact: true }).click();
    assert.equal(await consent.isChecked(), false);
    assert.equal(await prepare.isDisabled(), true);
    await consent.check();
    await page.getByRole('button', { name: 'Network failure fixture', exact: true }).click();
    assert.equal(await consent.count(), 0);
    assert.equal(await prepare.isDisabled(), true);
  } finally { await browser.close(); }
});

test('replacement review cannot publish an unsaved starter composition', async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  try {
    const page = await browser.newPage();
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.goto(origin + '/browser-tests/profile-overview-fixture.html?publish=1&invalid-publication=1&no-saved-compositions=1');
    await page.getByRole('alert').filter({ hasText: 'no saved compositions' }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Prepare publication' }).isDisabled(), true);
    assert.equal(await page.getByRole('checkbox', { name: /Replace the invalid publication/ }).isDisabled(), true);
    assert.equal(await page.getByRole('group', { name: 'Workbench 1' }).count(), 0);
    assert.equal(await page.getByText('Ready to publish your current public presentation.').count(), 0);
    assert.equal(await page.evaluate(() => window.__galleryStore.getRecordState().status), 'absent');
  } finally { await browser.close(); }
});

test('returning to the List inspector clips the artwork above the controls', async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.goto(`${origin}/browser-tests/profile-overview-fixture.html?view=${address}&canvas=1&collection=1&landscape-gallery=1&theme=light`);
    await page.getByRole('switch', { name: 'Grid view' }).uncheck();
    await page.getByRole('button', { name: 'Open Anatomy' }).click();
    await page.getByRole('button', { name: 'Expand canvas' }).click();
    await page.getByRole('button', { name: 'Return to index' }).click();

    const footer = await page.locator('.composition-explorer-controls').boundingBox();
    const x = Math.round(footer.x + footer.width / 2), y = Math.ceil(footer.y + footer.height + 24);
    // A clipped screenshot repaints the clipped region and masks the compositor bug.
    // Sample the same background patch in two full viewport captures instead.
    const sampleBelowFooter = async () => {
      const png = await page.screenshot();
      return page.evaluate(async ({ url, x, y }) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 1;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(image, x, y, 16, 16, 0, 0, 1, 1);
        return Array.from(ctx.getImageData(0, 0, 1, 1).data).slice(0, 3);
      }, { url: `data:image/png;base64,${png.toString('base64')}`, x, y });
    };
    const visible = await sampleBelowFooter();
    await page.addStyleTag({ content: '.composition-explorer-viewport { visibility: hidden; }' });
    const background = await sampleBelowFooter();
    assert.ok(visible.every((value, i) => Math.abs(value - background[i]) < 8),
      `Artwork changed the background below its controls: ${visible} vs ${background}`);
  } finally { await browser.close(); }
});

test('Escape closes the reader utility panel before moving the composition camera back', async () => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  try {
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.goto(origin + '/browser-tests/profile-overview-fixture.html?view=' + address + '&owner=1&module=image%3Astudy');
    const reader = page.locator('.visitor-grid-world');
    await reader.waitFor();
    for (const name of ['Settings', 'Activity']) {
      await page.getByRole('button', { name: 'Inscape menu' }).click();
      await page.getByRole('menuitem', { name, exact: true }).click();
      const panel = page.locator('dialog.public-utility-panel');
      await panel.waitFor();
      assert.equal(await panel.getAttribute('aria-label'), name);
      const camera = () => reader.evaluate(node => [node.dataset.workbenchCameraX, node.dataset.workbenchCameraY, node.dataset.workbenchCameraScale]);
      const original = await camera();
      await page.keyboard.press('Escape');
      await panel.waitFor({ state: 'detached' });
      assert.deepEqual(await camera(), original);
    }
  } finally { await browser.close(); }
});

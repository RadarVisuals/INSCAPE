import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from 'playwright-core';
import { handler } from '../netlify/functions/artwork-document.mjs';
import { mountGridMotionFixture } from './fixtures/grid-motion-fixture.mjs';

const origin = process.env.INSCAPE_SYSTEM_WORKFLOW_ROOT || 'http://127.0.0.1:5173';

test('vector-editor SVG declarations load without fetching DTDs; custom entities and invalid documents remain rejected', { timeout: 60000 }, async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const declaration = '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">';
    const drawing = '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 3000 2500"><path d="M0 0H3000V2500H0Z" fill="#237b93"/></svg>';
    const requests = []; page.on('request', request => requests.push(request.url()));
    await mountGridMotionFixture(page, { origin, count: 1, shapeWidth: 600, seamReview: 'single',
      artwork: { url: 'https://motion.invalid/export.svg', width: 180, height: 150, body: declaration + drawing } });
    const image = page.locator('.image-module__canvas').first();
    await image.locator('.artwork-svg-document').waitFor();
    await image.locator('.artwork-svg-status').waitFor({ state: 'detached' });
    const host = await (await image.locator('iframe').elementHandle()).contentFrame();
    const document = host.childFrames()[0];
    await document.locator('svg').waitFor();
    assert.equal(await document.locator('svg').getAttribute('viewBox'), '0 0 3000 2500');
    assert.equal(await document.locator('path').getAttribute('fill'), '#237b93');
    assert.equal(await document.evaluate(() => window.document.doctype), null);
    assert.deepEqual(await document.evaluate(() => ({ width: innerWidth, height: innerHeight })), { width: 3000, height: 2500 }, 'native SVG layout must not upscale the 180x150 image-decoder default');
    assert.equal(await image.locator('foreignObject').getAttribute('width'), '3000');
    const documents = [
      declaration + drawing,
      declaration.replaceAll('"', "'") + drawing,
      drawing,
      '<!DOCTYPE svg SYSTEM "https://untrusted.invalid/custom.dtd">' + drawing,
      '<!DOCTYPE svg [<!ENTITY custom "expanded">]>' + drawing,
      declaration.replace('>', ' [<!ENTITY custom "expanded">]>') + drawing,
      '<!DOCTYPE html><html/>',
      '<svg xmlns="http://www.w3.org/2000/svg"><broken></svg>',
    ];
    const results = await page.evaluate(async documents => {
      const { readSvgArtwork, svgPreview } = await import('/src/artwork/svgSource.js');
      const values = [];
      for (const text of documents) {
        const url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }));
        try {
          const svg = await readSvgArtwork(url);
          const preview = await (await svgPreview(url)).text();
          values.push({ valid: true, declaration: Boolean(svg.ownerDocument.doctype), preview });
        } catch { values.push({ valid: false }); }
        finally { URL.revokeObjectURL(url); }
      }
      return values;
    }, documents);
    assert.deepEqual(results.map(result => result.valid), [true, true, true, false, false, false, false, false]);
    for (const result of results.filter(result => result.valid)) {
      assert.equal(result.declaration, false);
      assert.match(result.preview, /width="3000" height="2500"/);
    }
    assert.equal(requests.some(url => /\.dtd(?:$|\?)/.test(url)), false);
  } finally { await browser.close(); }
});

test('the deployed artwork host runs SVG scripts with isolated storage, parent and network authority', { timeout: 30000 }, async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', headless: true });
  try {
    const page = await browser.newPage();
    const requests = [];
    page.on('request', request => requests.push(request.url()));
    await page.route(`${origin}/__artwork_isolation__`, route => route.fulfill({ contentType: 'text/html', body: '<main>Workbench</main>' }));
    await page.route(`${origin}/.netlify/functions/artwork-document`, async route => {
      const response = await handler();
      await route.fulfill({ status: response.statusCode, headers: response.headers, body: response.body });
    });
    await page.goto(`${origin}/__artwork_isolation__`);
    await page.evaluate(async () => {
      window.artworkReports = [];
      addEventListener('message', event => { if (event.data?.type === 'artwork-isolation-result') window.artworkReports.push(event.data); });
      const frame = document.createElement('iframe');
      frame.sandbox = 'allow-scripts';
      frame.src = '/.netlify/functions/artwork-document';
      const loaded = new Promise(resolve => frame.addEventListener('load', resolve, { once: true }));
      document.body.append(frame);
      await loaded;
      frame.contentWindow.postMessage({ type: 'inscape:artwork-source', svg: `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100">
        <rect width="160" height="100" fill="purple"/>
        <script><![CDATA[
          (async () => {
            const result = { type: 'artwork-isolation-result', script: true };
            try { top.document.body.dataset.artworkAccess = 'unsafe'; result.parent = true; } catch { result.parent = false; }
            try { localStorage.setItem('artwork-test', 'unsafe'); result.storage = true; } catch { result.storage = false; }
            try { await fetch('https://blocked.inscape.test/should-not-load'); result.network = true; } catch { result.network = false; }
            top.postMessage(result, '*');
          })();
        ]]></script></svg>` }, '*');
    });
    await page.waitForFunction(() => window.artworkReports.length === 1);
    assert.deepEqual(await page.evaluate(() => window.artworkReports[0]), {
      type: 'artwork-isolation-result', script: true, parent: false, storage: false, network: false,
    });
    assert.equal(await page.evaluate(() => document.body.dataset.artworkAccess), undefined);
    assert.equal(requests.some(url => url.startsWith('https://blocked.inscape.test/')), false);
    const host = page.frames().find(frame => frame.url().endsWith('/artwork-document'));
    const artwork = host.childFrames()[0];
    assert.equal(await artwork.locator('rect').getAttribute('fill'), 'purple');
    await Promise.all([
      page.waitForEvent('framedetached', frame => frame === host),
      page.waitForEvent('framedetached', frame => frame === artwork),
      page.locator('iframe').evaluate(frame => frame.remove()),
    ]);
    assert.equal(page.frames().length, 1, 'closing the host disposes the artwork document');
  } finally { await browser.close(); }
});

test('host crop updates preserve the native SVG document and reject stale or untrusted projection messages', { timeout: 30000 }, async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', headless: true });
  try {
    const page = await browser.newPage();
    await page.route(`${origin}/__artwork_projection__`, route => route.fulfill({ contentType: 'text/html', body: '<main>Projection</main>' }));
    await page.route(`${origin}/.netlify/functions/artwork-document`, async route => {
      const response = await handler();
      await route.fulfill({ status: response.statusCode, headers: response.headers, body: response.body });
    });
    await page.goto(`${origin}/__artwork_projection__`);
    const mount = sourceId => page.evaluate(async sourceId => {
      document.querySelector('iframe')?.remove();
      const frame = document.createElement('iframe'); frame.sandbox = 'allow-scripts';
      frame.style.cssText = 'width:271px;height:270px;border:0';
      frame.src = '/.netlify/functions/artwork-document';
      const loaded = new Promise(resolve => frame.addEventListener('load', resolve, { once: true }));
      document.body.append(frame); await loaded;
      frame.contentWindow.postMessage({ type: 'inscape:artwork-source', sourceId,
        projection: { width: 96, height: 64, matrix: [-2.5, 0, 0, 2.5, 271, -.5] },
        svg: '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 96 64"><path fill="#347ca8" opacity=".5" d="M0 0H96V64H0Z"/></svg>' }, '*');
    }, sourceId);
    await mount(7);
    let host = await (await page.locator('iframe').elementHandle()).contentFrame();
    await host.locator('iframe').waitFor();
    let artwork = host.childFrames()[0]; await artwork.locator('path').waitFor();
    const source = artwork.url();
    assert.deepEqual(await artwork.evaluate(() => [innerWidth, innerHeight]), [96, 64]);
    await page.evaluate(() => {
      const target = document.querySelector('iframe').contentWindow;
      for (let i = 0; i < 10; i++) target.postMessage({ type: 'inscape:artwork-projection', sourceId: 7,
        projection: { width: 96, height: 64, matrix: [0, -3, 3, 0, i, 271] } }, '*');
      target.postMessage({ type: 'inscape:artwork-projection', sourceId: 6, projection: null }, '*');
      target.postMessage({ type: 'inscape:artwork-projection', sourceId: 7, projection: { width: 0, height: 64, matrix: [1, 0, 0, 1, 0, 0] } }, '*');
    });
    await host.waitForFunction(() => getComputedStyle(document.querySelector('iframe')).transform === 'matrix(0, -3, 3, 0, 9, 271)');
    await artwork.evaluate(() => parent.postMessage({ type: 'inscape:artwork-projection', sourceId: 7, projection: null }, '*'));
    await host.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await host.locator('iframe').evaluate(node => getComputedStyle(node).transform), 'matrix(0, -3, 3, 0, 9, 271)');
    assert.equal(artwork.url(), source);
    assert.equal(host.childFrames()[0], artwork, 'projection never replaces the live artwork');
    assert.deepEqual(await artwork.evaluate(() => [innerWidth, innerHeight]), [96, 64]);
    await mount(8);
    host = await (await page.locator('iframe').elementHandle()).contentFrame();
    await host.locator('iframe').waitFor(); artwork = host.childFrames()[0]; await artwork.locator('path').waitFor();
    await page.evaluate(() => document.querySelector('iframe').contentWindow.postMessage({ type: 'inscape:artwork-projection', sourceId: 7, projection: null }, '*'));
    await host.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await host.locator('iframe').evaluate(node => getComputedStyle(node).transform), 'matrix(-2.5, 0, 0, 2.5, 271, -0.5)');
    assert.notEqual(artwork.url(), source, 'a replacement source owns a new isolated document');
  } finally { await browser.close(); }
});

test('SVG source reading preserves inline fallback, split UTF-8, document guards and cancellation', { timeout: 30000 }, async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', headless: true });
  try {
    const page = await browser.newPage();
    await page.route(`${origin}/__svg_reader__`, route => route.fulfill({ contentType: 'text/html', body: '<main>SVG reader</main>' }));
    await page.goto(`${origin}/__svg_reader__`);
    const result = await page.evaluate(async () => {
      const { readSvgArtwork } = await import('/src/artwork/svgSource.js');
      const drawing = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><text>café 🖼</text></svg>';
      const inline = 'data:image/svg+xml;base64,' + btoa(String.fromCharCode(...new TextEncoder().encode(drawing)));
      const originalFetch = window.fetch, calls = [];
      let cancelled = 0;
      try {
        window.fetch = (...args) => { calls.push(args[0]); return originalFetch(...args); };
        const direct = (await readSvgArtwork(inline)).querySelector('text').textContent;
        const inlineFetches = calls.length;
        const scripted = drawing.replace('</svg>', '<script>window.readerShouldNotExecute = true;</script></svg>');
        const fallback = await readSvgArtwork('data:image/svg+xml;base64,' + btoa(String.fromCharCode(...new TextEncoder().encode(scripted))));
        const escaped = await readSvgArtwork('data:image/svg+xml,' + encodeURIComponent(drawing));
        const fallbackFetches = calls.length;
        const split = new TextEncoder().encode('\uFEFF' + drawing);
        window.fetch = async () => ({ ok: true, headers: new Headers(), body: { getReader() {
          let index = 0;
          return { read: async () => index === split.length ? { done: true } : { done: false, value: split.slice(index, ++index) },
            cancel: async () => { cancelled++; } };
        } } });
        const network = (await readSvgArtwork('https://artwork.invalid/split.svg')).querySelector('text').textContent;
        const declaration = '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">';
        const results = [];
        for (const text of [declaration + drawing, '<!DOCTYPE svg [<!ENTITY x "expanded">]>' + drawing, '<svg xmlns="wrong"/>']) {
          window.fetch = async () => new Response(text);
          try { results.push({ valid: true, doctype: Boolean((await readSvgArtwork('https://artwork.invalid/document.svg')).ownerDocument.doctype) }); }
          catch { results.push({ valid: false }); }
        }
        window.fetch = async () => ({ ok: true, headers: new Headers(), body: { getReader() {
          return { read: async () => ({ done: false, value: new Uint8Array(8 * 1024 * 1024 + 1) }), cancel: async () => { cancelled++; } };
        } } });
        let tooLarge;
        try { await readSvgArtwork('https://artwork.invalid/large.svg'); } catch (error) { tooLarge = error.message; }
        const aborted = new AbortController(); aborted.abort();
        let abortInline, abortNetwork, earlyFetches = 0;
        window.fetch = () => { earlyFetches++; throw Error('Must not fetch'); };
        try { await readSvgArtwork(inline, aborted.signal); } catch (error) { abortInline = error.name; }
        try { await readSvgArtwork('https://artwork.invalid/aborted.svg', aborted.signal); } catch (error) { abortNetwork = error.name; }
        const duringRead = new AbortController();
        window.fetch = async () => ({ ok: true, headers: new Headers(), body: { getReader() {
          return { read: async () => { duringRead.abort(); return { done: true }; }, cancel: async () => { cancelled++; } };
        } } });
        let abortBody;
        try { await readSvgArtwork('https://artwork.invalid/body.svg', duringRead.signal); } catch (error) { abortBody = error.name; }
        return { direct, inlineFetches, fallbackFetches, fallbackScript: Boolean(fallback.querySelector('script')),
          escaped: escaped.querySelector('text').textContent, network, results, tooLarge, cancelled,
          abortInline, abortNetwork, abortBody, earlyFetches, executed: Boolean(window.readerShouldNotExecute) };
      } finally { window.fetch = originalFetch; }
    });
    assert.deepEqual(result, {
      direct: 'café 🖼', inlineFetches: 0, fallbackFetches: 2, fallbackScript: true, escaped: 'café 🖼', network: 'café 🖼',
      results: [{ valid: true, doctype: false }, { valid: false }, { valid: false }], tooLarge: 'SVG too large', cancelled: 3,
      abortInline: 'AbortError', abortNetwork: 'AbortError', abortBody: 'AbortError', earlyFetches: 0, executed: false,
    });
  } finally { await browser.close(); }
});

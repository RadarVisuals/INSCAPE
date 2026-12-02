import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { preview as vitePreview } from 'vite';
import { chromium } from 'playwright-core';
import { analyzeProductionBuild } from '../scripts/productionBuild.js';
function installTestExtension(restored) {
  if (window !== window.top) return;
  if (restored) {
    localStorage.setItem('inscape-up.recentConnectorId', JSON.stringify('cloud.universalprofile'));
    if (!localStorage.getItem('inscape-up.store')) localStorage.setItem('inscape-up.store', JSON.stringify({ state: { chainId: 42 }, version: 1 }));
  }
  const listeners = new Map();
  const probe = window.__walletProbe = {
    accounts: restored ? ['0x1111111111111111111111111111111111111111'] : [], chainId: '0x2a', connected: null, initializations: [], requests: [], errors: [], transitions: 0,
  };
  const provider = {
    on(event, callback) {
      const callbacks = listeners.get(event) || new Set();
      callbacks.add(callback);
      listeners.set(event, callbacks);
      return provider;
    },
    removeListener(event, callback) { listeners.get(event)?.delete(callback); return provider; },
    async request({ method, params }) {
      probe.requests.push(method);
      if (method === 'eth_requestAccounts') {
        probe.accounts = ['0x1111111111111111111111111111111111111111'];
        return [...probe.accounts];
      }
      if (method === 'eth_accounts') return [...probe.accounts];
      if (method === 'eth_chainId') return probe.chainId;
      if (method === 'wallet_switchEthereumChain') {
        probe.emit('chainChanged', params[0].chainId);
        return null;
      }
      if (method === 'wallet_requestPermissions' || method === 'wallet_getPermissions') {
        return [{ parentCapability: 'eth_accounts' }];
      }
      if (method === 'wallet_revokePermissions') return null;
      throw new Error(`Unexpected test-provider request: ${method}`);
    },
  };
  probe.emit = (event, value) => {
    if (event === 'accountsChanged') probe.accounts = value;
    if (event === 'chainChanged') probe.chainId = value;
    for (const listener of [...(listeners.get(event) || [])]) listener(value);
  };
  window.ethereum = provider;
  window.lukso = provider;
  const announce = () => window.dispatchEvent(new CustomEvent('eip6963:announceProvider', {
    detail: { info: { uuid: 'f18120bb-d7e0-4209-9f79-660d63221cc4', name: 'Universal Profile Test',
      icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>', rdns: 'cloud.universalprofile' }, provider },
  }));
  window.addEventListener('eip6963:requestProvider', announce);
  announce();
}

const root=resolve(import.meta.dirname,'..');
const productionDirectory=resolve(root,process.env.INSCAPE_PRODUCTION_DIR || 'dist');
const output=resolve(process.env.INSCAPE_BROWSER_OUTPUT || '.browser-test-runtime/production-startup');
const preview = options => vitePreview({ configLoader: 'runner', ...options });

test('mobile runtime loads only after explicit choice on desktop and phone, and load failure remains recoverable', { timeout: 30000 }, async () => {
  const report = await analyzeProductionBuild(productionDirectory);
  const graph = JSON.parse(await readFile(resolve(productionDirectory, 'owner-runtime-graph.json'), 'utf8'));
  assert.ok(graph.mobileWalletFiles?.length);
  const mobileFiles = new Set(graph.mobileWalletFiles.map(file => '/' + file));
  const server = await preview({ root, build: { outDir: productionDirectory }, preview: { host: '127.0.0.1', port: 0, open: false } });
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
    for (const phone of [false, true]) {
      const context = await browser.newContext(phone ? {
        viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1',
      } : {});
      try {
        const requests = [];
        await context.route('**/*', route => {
          const url = new URL(route.request().url());
          if (mobileFiles.has(url.pathname)) {
            requests.push(url.pathname);
            return route.abort(); // Exercise download failure without a real wallet relay.
          }
          return url.origin === origin ? route.continue() : route.abort();
        });
        await context.routeWebSocket('**/*', socket => socket.close());
        const page = await context.newPage();
        // Isolate wallet failure handling from the app's generic chunk-reload
        // recovery. Do not preventDefault: Vite must still reject the import.
        await page.addInitScript(() => window.addEventListener('vite:preloadError', event => event.stopImmediatePropagation()));
        await page.goto(origin, { waitUntil: 'networkidle' });
        await page.evaluate(async file => {
          const exports = await import('/' + file);
          const wallet = [exports, ...Object.values(exports)].find(value => typeof value?.acquireStandaloneWalletSession === 'function');
          window.__mobileCheck = { errors: [] };
          const probe = window.__mobileCheck;
          probe.acquisition = wallet.acquireStandaloneWalletSession({
            initializeWallet: async () => true, disposeWallet() {}, beginWalletTransition() {},
            onError(error) { probe.errors.push(String(error)); },
          });
          probe.session = await probe.acquisition.session;
          await probe.session.showSignIn();
        }, report.standaloneWalletEntry.file);
        const modal = page.locator('connect-modal');
        await modal.getByText('Wallet Connect to the UP! App', { exact: true }).waitFor();
        if (!phone) await modal.getByText('Browser Extension', { exact: true }).waitFor();
        assert.equal(await modal.getByText('Continue in the UP! App', { exact: true }).count(), phone ? 1 : 0);
        await mkdir(output, { recursive: true });
        await page.screenshot({ path: resolve(output, `wallet-choice-${phone ? 'phone' : 'desktop'}.png`), animations: 'disabled' });
        await page.waitForLoadState('networkidle');
        assert.deepEqual(requests, [], 'Opening the modal must not preload WalletConnect');
        await modal.getByText('Wallet Connect to the UP! App', { exact: true }).click();
        await page.waitForFunction(() => window.__mobileCheck.errors.length > 0, null, { timeout: 10000 });
        assert.ok(requests.length > 0, 'Choosing mobile must request its provider code');
        // Failed download releases busy state; the choice is available again.
        const busy = await modal.locator('connection-view').evaluate(view => view.isConnecting);
        assert.equal(busy, false);
        await page.evaluate(() => window.__mobileCheck.acquisition.release());
      } finally { await context.close(); }
    }
  } finally { await browser?.close(); await new Promise(resolveClose => server.httpServer.close(resolveClose)); }
});

test('desktop WalletConnect paints the pairing QR and its logo under the production CSP', { timeout: 45000 }, async () => {
  const server = await preview({ root, build: { outDir: productionDirectory }, preview: { host: '127.0.0.1', port: 0 } });
  const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
  const pairing = '8febd0195a6ba006cf99abd9c152dec0724c783281fcc85a8b8a3914717ed177@2'
    + '?relay-protocol=irn&symKey=ac534cf9cd676a42bbe66730b58fc91dd9504256e50678c21e870382e155d350';
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    for (const theme of ['dark', 'light']) {
      const page = await browser.newPage({ colorScheme: theme, reducedMotion: 'reduce' });
      page.setDefaultTimeout(6000);
      await page.addInitScript(mode => {
        localStorage.setItem('inscape:interface-theme', mode);
        window.qrViolations = [];
        document.addEventListener('securitypolicyviolation', event => window.qrViolations.push(event.effectiveDirective));
      }, theme);
      await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
      await page.routeWebSocket('**/*', socket => socket.close());
      const response = await page.goto(origin);
      assert.ok(response.headers()['content-security-policy']);
      await page.getByRole('button', { name: 'Connect profile', exact: true }).click();
      const modal = page.locator('connect-modal'), view = modal.locator('connection-view');
      const choose = view.getByText('Wallet Connect to the UP! App', { exact: true });
      await choose.waitFor();
      // Only the relay/provider is simulated. Exercise the SDK's display_uri
      // handler, deep link conversion, modal navigation and real SVG renderer.
      await view.evaluate(node => {
        const listeners = new Map();
        node.walletConnectConnector.connect = () => new Promise(() => {});
        node.walletConnectConnector.getProvider = async () => ({
          on: (name, listener) => listeners.set(name, listener),
          off: name => listeners.delete(name),
        });
        window.deliverPairing = uri => listeners.get('display_uri')?.(uri);
      });
      await choose.click();
      await page.evaluate(uri => window.deliverPairing(uri), 'wc:' + pairing);
      const qr = modal.locator('lukso-qr-code');
      await qr.locator('.qr-code-container svg image').waitFor({ state: 'attached' });
      assert.equal(await qr.evaluate(node => node.value), 'io.universaleverything.universalprofiles://wallet-connect/' + pairing);
      assert.ok(await qr.locator('svg [id^="clip-path-dot-color-"] > *').count() > 1000, 'The pairing code must have visible modules');
      assert.deepEqual(await page.evaluate(() => window.qrViolations), []);
      await mkdir(output, { recursive: true });
      await qr.screenshot({ path: resolve(output, `wallet-pairing-qr-${theme}.png`) });
      await page.close();
    }
  } finally {
    await browser?.close();
    await new Promise(done => server.httpServer.close(done));
  }
});

test('built mobile SDK preserves one pending pairing, its approval toast and cancellation recovery', { timeout: 30000 }, async () => {
  const report = await analyzeProductionBuild(productionDirectory);
  const server = await preview({ root, build: { outDir: productionDirectory }, preview: { host: '127.0.0.1', port: 0, open: false } });
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
    for (const cancelled of [false, true]) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1' });
      try {
        await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
        await context.routeWebSocket('**/*', socket => socket.close());
        const page = await context.newPage(), errors = [];
        page.setDefaultTimeout(5000);
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(origin, { waitUntil: 'networkidle' });
        await page.evaluate(async file => {
          await import('/' + file);
          const listeners = new Map();
          const probe = window.__mobileSdk = { connects: 0, providers: 0, tabs: 0, closed: 0, events: [], attempts: [] };
          const provider = {
            on(name, callback) { const callbacks = listeners.get(name) || new Set(); callbacks.add(callback); listeners.set(name, callbacks); },
            off(name, callback) { listeners.get(name)?.delete(callback); },
          };
          probe.emit = (name, value) => { for (const callback of [...(listeners.get(name) || [])]) callback(value); };
          probe.listeners = () => [...listeners.values()].reduce((sum, callbacks) => sum + callbacks.size, 0);
          window.open = url => {
            if (!navigator.userActivation.isActive) throw new Error('UP app launch lost user activation');
            if (!url || url === 'about:blank') throw new Error('Must never open a blank tab');
            probe.tabs++; probe.link = url;
            return { close() { probe.closed++; } };
          };
          const view = probe.view = document.createElement('connection-view');
          view.connectors = [{ type: 'mobile', id: 'test-mobile-uid', rdns: 'walletConnect',
            async getProvider() { probe.providers++; return provider; },
            connect() { probe.connects++; return new Promise((resolve, reject) => probe.attempts.push({ resolve, reject })); },
          }];
          for (const name of ['on-connect', 'on-error']) view.addEventListener(name, () => probe.events.push(name));
          document.body.append(view);
          await view.updateComplete;
        }, report.standaloneWalletEntry.file);
        assert.deepEqual(await page.evaluate(() => ({ connects: window.__mobileSdk.connects, providers: window.__mobileSdk.providers })), { connects: 0, providers: 0 });
        await page.locator('connection-view').getByText('Wallet Connect to the UP! App', { exact: true }).click();
        await page.waitForFunction(() => window.__mobileSdk.connects === 1).catch(async error => {
          console.error('Mobile SDK preparation', await page.evaluate(() => ({
            connects: window.__mobileSdk.connects, providers: window.__mobileSdk.providers, events: window.__mobileSdk.events,
            connected: window.__mobileSdk.view.isConnected, mobile: window.__mobileSdk.view.device?.isMobile,
            connecting: window.__mobileSdk.view.isConnecting, tabs: window.__mobileSdk.tabs,
          })), errors);
          throw error;
        });
        const toast = page.locator('[data-up-wc-approval-toast]').locator('[part="toast"]');
        assert.equal(await page.evaluate(() => window.__mobileSdk.tabs), 0, 'Preparing stays in the current page');
        if (cancelled) {
          // Reject before display_uri: waiting for the URI must not hang forever.
          await page.evaluate(() => window.__mobileSdk.attempts[0].reject(new Error('User rejected connection')));
          await page.waitForFunction(() => window.__mobileSdk.events.includes('on-error') && !window.__mobileSdk.view.isConnecting);
          assert.equal(await page.evaluate(() => window.__mobileSdk.tabs), 0);
        } else {
          await page.evaluate(() => {
            window.__mobileSdk.emit('display_uri', 'wc:test-pairing@2?relay-protocol=irn&symKey=test');
          });
          await page.waitForFunction(() => !window.__mobileSdk.view.isConnecting);
          await mkdir(output, { recursive: true });
          await page.screenshot({ path: resolve(output, 'wallet-ready-phone.png'), animations: 'disabled' });
          await page.getByText('Open UP! App', { exact: true }).click();
          await toast.waitFor();
          await mkdir(output, { recursive: true });
          await page.screenshot({ path: resolve(output, 'wallet-pending-approve.png'), animations: 'disabled' });
          await page.evaluate(() => {
            document.dispatchEvent(new Event('visibilitychange'));
            window.dispatchEvent(new Event('pageshow'));
          });
          await page.waitForFunction(() => !!window.__mobileSdk.link);
          assert.equal(await page.evaluate(() => window.__mobileSdk.connects), 1, 'Returning from the app must preserve the same pairing');
          await page.evaluate(() => {
            window.__mobileSdk.emit('connect', {});
            window.__mobileSdk.attempts[0].resolve();
          });
          await page.waitForFunction(() => window.__mobileSdk.events.includes('on-connect') && !window.__mobileSdk.view.isConnecting);
        }
        await toast.waitFor({ state: 'hidden' });
        await page.evaluate(async () => { await window.__mobileSdk.result; window.__mobileSdk.view.remove(); });
        const result = await page.evaluate(() => ({ events: window.__mobileSdk.events, tabs: window.__mobileSdk.tabs, listeners: window.__mobileSdk.listeners() }));
        assert.deepEqual(result.events, [cancelled ? 'on-error' : 'on-connect']);
        assert.equal(result.tabs, cancelled ? 0 : 1);
        assert.equal(result.listeners, 0);
        assert.deepEqual(errors, []);
      } finally { await context.close(); }
    }
  } finally { await browser?.close(); await new Promise(done => server.httpServer.close(done)); }
});

test('built fresh entry stays below 1 MB JS without wallet/owner acquisition; built connector remains importable',{timeout:60000},async()=>{
  const report=await analyzeProductionBuild(productionDirectory);
  const server=await preview({root,build:{outDir:productionDirectory},preview:{host:'127.0.0.1',port:0,open:false}});
  let browser;
  try {
    browser=await chromium.launch({headless:true});
    const origin=`http://127.0.0.1:${server.httpServer.address().port}`;
    const forbidden=new Set([...report.standaloneWalletJavaScript,...report.ownerJavaScript].map(x=>'/'+x.file));
    const rows=[];
    for(const width of [1440,390]) {
      const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
      const requests=[];
      page.on('request',r=>{if(new URL(r.url()).pathname.endsWith('.js')) requests.push(new URL(r.url()).pathname);});
      await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
      await page.goto(origin,{waitUntil:'networkidle'});
      await page.getByRole('button',{name:'Connect profile',exact:true}).waitFor();
      assert.deepEqual(requests.filter(p=>forbidden.has(p)),[]);
      const bytes=await page.evaluate(()=>performance.getEntriesByType('resource')
        .filter(x=>new URL(x.name).pathname.endsWith('.js')).reduce((sum,x)=>sum+x.decodedBodySize,0));
      assert.ok(bytes>0 && bytes<=1_000_000,`Fresh-entry JavaScript ${bytes} exceeds 1 MB`);
      // Preserve the fresh-visit requests before the deliberate connector import.
      rows.push({width,bytes,requests:[...requests]});
      await mkdir(output,{recursive:true});
      await page.screenshot({path:resolve(output,`entry-${width}.png`)});
      // Import only: never initialize a real connector or request wallet access.
      const wallet=report.standaloneWalletEntry;
      assert.ok(wallet);
      assert.equal(await page.evaluate(async file=>{
        const exports=await import('/'+file);
        // Rollup may put the original module namespace in a shared chunk export.
        return [exports,...Object.values(exports)].some(value=>typeof value?.acquireStandaloneWalletSession==='function');
      },wallet.file),true);
      // Check actual built imports as well as the manifest: both read routes
      // must stay usable without evaluating editor or owner Library code.
      const ownerOnly = new Set(report.ownerRuntimeGraph.ownerChunks.map(chunk => '/' + chunk.file));
      for (const name of ['publicAbout', 'publicGallery', 'studioEditing']) {
        const route = report.workspaceRoutes[name];
        assert.ok(route, 'Missing route report: ' + name);
        assert.ok(route.entryFile, 'Missing built route entry: ' + name);
        const start = requests.length;
        assert.equal(await page.evaluate(async file => Object.values(await import('/' + file)).some(value =>
          typeof value === 'function' || value && typeof value.default === 'function'), route.entryFile), true);
        if (name !== 'studioEditing') assert.deepEqual(requests.slice(start).filter(path => ownerOnly.has(path)), []);
      }
      await page.close();
    }
    await writeFile(resolve(output,'results.json'),JSON.stringify(rows,null,2));
  } finally {await browser?.close();await new Promise(r=>server.httpServer.close(r));}
});

test('built wallet connects, restores, follows account and chain changes, and disconnects through the injected UP connector', { timeout: 90000 }, async () => {
  const report = await analyzeProductionBuild(productionDirectory);
  const server = await preview({ root, build: { outDir: productionDirectory }, preview: { host: '127.0.0.1', port: 0, open: false } });
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const rpcCalls = [];
    const graph = JSON.parse(await readFile(resolve(productionDirectory, 'owner-runtime-graph.json'), 'utf8'));
    assert.ok(graph.mobileWalletFiles?.length, 'Build identifies the mobile provider chunks');
    const mobileRequests = [];
    page.on('request', request => {
      if (graph.mobileWalletFiles.some(file => new URL(request.url()).pathname === '/' + file)) mobileRequests.push(request.url());
    });
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    // Real connector code, disposable providers only. External HTTP and WebSocket
    // requests cannot reach a wallet, relay, RPC service or publication endpoint.
    await page.routeWebSocket('**/*', socket => socket.close());
    await page.route('**/*', async route => {
      const request = route.request();
      if (new URL(request.url()).origin === origin) return route.continue();
      if (request.url() === 'https://rpc.mainnet.lukso.network/' || request.url() === 'https://rpc.mainnet.lukso.network') {
        const body = request.postDataJSON();
        const calls = Array.isArray(body) ? body : [body];
        rpcCalls.push(...calls);
        const responses = calls.map(call => ({ jsonrpc: '2.0', id: call.id,
          ...(call.method === 'eth_call' && call.params?.[0]?.data?.startsWith('0x01ffc9a7')
            ? { result: `0x${'0'.repeat(63)}1` }
            : { error: { code: -32601, message: 'Unsupported test RPC request' } }) }));
        return route.fulfill({ contentType: 'application/json', body: JSON.stringify(Array.isArray(body) ? responses : responses[0]) });
      }
      return route.abort();
    });
    await page.addInitScript(installTestExtension, false);
    await page.goto(origin, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Connect profile', exact: true }).waitFor();
    assert.ok(report.standaloneWalletEntry?.file, 'Build must identify the actual wallet entry');
    await page.evaluate(async file => {
      const exports = await import('/' + file);
      const wallet = [exports, ...Object.values(exports)].find(value => typeof value?.acquireStandaloneWalletSession === 'function');
      if (!wallet) throw new Error('Built wallet session export is unavailable');
      const probe = window.__walletProbe;
      probe.acquire = async () => {
        probe.acquisition = wallet.acquireStandaloneWalletSession({
          async initializeWallet({ provider, resolveContextAccounts }) {
            const accounts = await provider.request({ method: 'eth_accounts' });
            const profiles = await resolveContextAccounts({ accounts });
            probe.connected = profiles[0] || null;
            probe.initializations.push(probe.connected);
            return true;
          },
          disposeWallet() { probe.connected = null; },
          beginWalletTransition() { probe.connected = null; probe.transitions += 1; },
          onError(error) { probe.errors.push(String(error?.message || error)); },
        });
        probe.session = await probe.acquisition.session;
      };
      await probe.acquire();
      await probe.session.showSignIn();
    }, report.standaloneWalletEntry.file);
    const modal = page.locator('connect-modal');
    await modal.getByText('Browser Extension', { exact: true }).waitFor();
    await modal.getByText('Wallet Connect to the UP! App', { exact: true }).waitFor();
    await mkdir(output, { recursive: true });
    await page.screenshot({ path: resolve(output, 'wallet-modal-1440.png'), animations: 'disabled' });
    assert.equal(await page.evaluate(() => window.__walletProbe.requests.includes('eth_requestAccounts')), false,
      'Showing the connector UI must not request accounts');
    await modal.getByText('Browser Extension', { exact: true }).click();
    await page.waitForFunction(() => window.__walletProbe.connected === '0x1111111111111111111111111111111111111111', null, { timeout: 10000 }).catch(async error => {
      console.error('Wallet connection diagnostics', await page.evaluate(() => {
        const { requests, errors, connected } = window.__walletProbe;
        return { requests, errors, connected, modal: document.querySelector('connect-modal')?.shadowRoot?.textContent };
      }), { pageErrors, rpcCalls });
      throw error;
    });
    await page.evaluate(() => window.__walletProbe.emit('accountsChanged', ['0x2222222222222222222222222222222222222222']));
    await page.waitForFunction(() => window.__walletProbe.connected === '0x2222222222222222222222222222222222222222');
    await page.evaluate(() => window.__walletProbe.emit('chainChanged', '0x1'));
    await page.waitForFunction(() => window.__walletProbe.connected === null);
    await page.evaluate(() => window.__walletProbe.emit('chainChanged', '0x2a'));
    await page.waitForFunction(() => window.__walletProbe.connected === '0x2222222222222222222222222222222222222222');
    const requestsBeforeRestore = await page.evaluate(() => window.__walletProbe.requests.filter(method => method === 'eth_requestAccounts').length);
    await page.evaluate(() => window.__walletProbe.acquisition.release());
    await page.waitForFunction(() => !document.querySelector('connect-modal') && window.__walletProbe.connected === null);
    await page.evaluate(() => window.__walletProbe.acquire());
    await page.waitForFunction(() => window.__walletProbe.connected === '0x2222222222222222222222222222222222222222');
    assert.equal(await page.evaluate(() => window.__walletProbe.requests.filter(method => method === 'eth_requestAccounts').length), requestsBeforeRestore,
      'Restoring the persisted connector must not prompt for accounts again');
    await page.evaluate(() => window.__walletProbe.session.disconnect());
    await page.waitForFunction(() => window.__walletProbe.connected === null);
    const result = await page.evaluate(() => {
      const probe = window.__walletProbe;
      probe.acquisition.release();
      return { initializations: probe.initializations, requests: probe.requests, errors: probe.errors, transitions: probe.transitions };
    });
    assert.deepEqual(result.errors, []);
    assert.deepEqual(mobileRequests, [], 'Extension connect/restore must never acquire the mobile runtime');
    assert.deepEqual(pageErrors, []);
    // Composition also requests public metadata while the wallet is unopened.
    // Every RPC stays read-only; each simulated profile must be UP-validated.
    assert.ok(rpcCalls.every(call => call.method === 'eth_call'), 'Only read-only RPC calls are allowed');
    for (const address of ['0x1111111111111111111111111111111111111111', '0x2222222222222222222222222222222222222222']) {
      assert.ok(rpcCalls.some(call => call.params?.[0]?.to === address
        && call.params[0].data?.startsWith('0x01ffc9a724871b3d')), `Missing LSP0 supportsInterface validation for ${address}`);
    }
    assert.equal(result.requests.some(method => /sendTransaction|sign|sendRawTransaction/iu.test(method)), false);
    await mkdir(output, { recursive: true });
    await writeFile(resolve(output, 'wallet-session.json'), JSON.stringify({ ...result, rpcCalls: rpcCalls.length,
      scope: 'Compiled connector with a fake EIP-1193 provider and mocked RPC; no real wallet, relay, signing or publication.' }, null, 2));
    await page.close();
  } finally {
    await browser?.close();
    await new Promise(resolveClose => server.httpServer.close(resolveClose));
  }
});

test('Connect profile keeps the installed extension in the active tab and can retry a declined account request', { timeout: 60000 }, async () => {
  const server = await preview({ root, build: { outDir: productionDirectory }, preview: { host: '127.0.0.1', port: 0 } });
  const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    page.setDefaultTimeout(10000);
    await page.addInitScript(installTestExtension, false);
    await page.routeWebSocket('**/*', socket => socket.close());
    await page.route('**/*', route => {
      const request = route.request(), url = new URL(request.url());
      if (url.origin === origin) return route.continue();
      if (url.hostname !== 'rpc.mainnet.lukso.network' || request.method() !== 'POST') return route.abort();
      const body = request.postDataJSON();
      const reply = ({ id, method, params }) => ({ id, jsonrpc: '2.0',
        result: method === 'eth_getCode' ? '0x6000' : method === 'eth_chainId' ? '0x2a'
          : params?.[0]?.data?.startsWith('0x01ffc9a7') ? '0x' + '0'.repeat(63) + '1'
          : '0x' + '0'.repeat(62) + '20' + '0'.repeat(64) });
      return route.fulfill({ json: Array.isArray(body) ? body.map(reply) : reply(body) });
    });
    await page.goto(origin);
    await page.evaluate(() => {
      const probe = window.__walletProbe;
      probe.accountAttempts = 0;
      const request = window.lukso.request.bind(window.lukso);
      window.lukso.request = async (payload) => {
        if (payload.method === 'wallet_requestPermissions') throw Object.assign(new Error('Unsupported'), { code: 4200 });
        if (payload.method === 'eth_requestAccounts') {
          probe.accountAttempts++;
          if (!navigator.userActivation.isActive) throw new Error('Extension needs an active user gesture');
          if (probe.accountAttempts === 1) throw Object.assign(new Error('User rejected the request'), { code: 4001 });
        }
        return request(payload);
      };
    });
    const popups = [];
    page.on('popup', popup => popups.push(popup));
    await page.getByRole('button', { name: 'Connect profile', exact: true }).click();
    const extension = page.locator('connect-modal').getByText('Browser Extension', { exact: true });
    await extension.waitFor();
    const error = page.waitForEvent('console', message => message.text().includes('[standalone-wallet-connect]'));
    await extension.click();
    const message = (await error).text();
    assert.equal(popups.length, 0, 'An installed UP extension should never open a store tab');
    assert.match(message, /reject/i);
    assert.equal(await page.evaluate(() => window.__walletProbe.requests.includes('wallet_switchEthereumChain')), false);
    assert.equal(await page.locator('.visitor-profile-card').count(), 0);
    await page.evaluate(() => window.__walletProbe.chainId = '0x1');
    await extension.click();
    await page.getByText('You have no published work on Inscape yet.', { exact: true }).waitFor();
    await page.locator('.startveil').waitFor({ state: 'detached' });
    assert.equal(await page.evaluate(() => window.__walletProbe.accountAttempts), 2);
    assert.equal(await page.evaluate(() => window.__walletProbe.requests.filter(method => method === 'wallet_switchEthereumChain').length), 1);
  } finally {
    await browser?.close();
    await new Promise(done => server.httpServer.close(done));
  }
});

test('restored production routes wait for the authorized destination and paint its first layout', { timeout: 90000 }, async () => {
  const server = await preview({ root, build: { outDir: productionDirectory }, preview: { host: '127.0.0.1', port: 0 } });
  const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
  const address = '0x' + '1'.repeat(40);
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    await page.addInitScript(installTestExtension, true);
    await page.addInitScript(() => {
      window.unexpectedPaint = [];
      function sample() {
        const url = new URL(location.href);
        if (document.querySelector('.startveil__intro-wordmark, .profile-sign-in, .visitor-profile-card'))
          window.unexpectedPaint.push(url.search);
        requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    });
    await page.routeWebSocket('**/*', socket => socket.close());
    let reached, resume, blocked;
    const empty = '0x' + '0'.repeat(62) + '20' + '0'.repeat(64);
    await page.route('**/*', async route => {
      const request = route.request(), url = new URL(request.url());
      if (url.origin === origin) return route.continue();
      if (url.hostname !== 'rpc.mainnet.lukso.network' || request.method() !== 'POST') return route.abort();
      const rpc = request.postDataJSON(), calls = Array.isArray(rpc) ? rpc : [rpc];
      if (calls.some(call => call.params?.[0]?.data?.startsWith('0x01ffc9a724871b3d'))) {
        reached(); await blocked;
      }
      const responses = calls.map(({ id, method, params }) => ({ id, jsonrpc: '2.0',
        result: method === 'eth_getCode' ? '0x6000' : method === 'eth_chainId' ? '0x2a'
          : params?.[0]?.data?.startsWith('0x01ffc9a7') ? '0x' + '0'.repeat(63) + '1' : empty }));
      return route.fulfill({ json: Array.isArray(rpc) ? responses : responses[0] });
    });
    for (const [query, label, selector] of [
      ['editor=studio', 'Studio', 'main[aria-label="Studio"]'],
      ['editor=studio&work=workbench%3Amain', 'Editor', 'main.system-workflow[data-editor-menu]'],
      ['tab=writing', 'Writing', '.published-writing'],
      ['tab=gallery', 'Gallery', '.published-work-list'],
      ['tab=curation', 'Curation', '.curation-panels'],
      ['canvas=1', 'Manage compositions', '.owner-works'],
    ]) {
      const verifying = new Promise(resolve => { reached = resolve; });
      blocked = new Promise(resolve => { resume = resolve; });
      try {
        await page.goto(origin + '/?view=' + address + '&' + query, { waitUntil: 'domcontentloaded' });
        await verifying;
        await page.locator('.destination-opening').getByText('Opening ' + label + '…').waitFor();
        assert.equal(await page.locator('main.system-workflow, .curation-page, .owner-works, .visitor-profile-card, .startveil').count(), 0);
      } finally { resume(); }
      await page.locator(selector).first().waitFor();
      await page.locator('.destination-opening').waitFor({ state: 'detached' });
      assert.deepEqual(await page.evaluate(() => window.unexpectedPaint), []);
      if (label === 'Editor') {
        // Model a compositor that still owns the outgoing frame when the command runs.
        await page.evaluate(() => {
          const start = document.startViewTransition.bind(document);
          document.startViewTransition = options => start({ ...options, update: async () => {
            await new Promise(resolve => { window.releaseManagerSnapshot = resolve; });
            return options.update();
          } });
        });
        await page.getByRole('button', { name: 'Inscape menu' }).click();
        await page.getByRole('menuitem', { name: 'Manage compositions', exact: true }).click();
        await page.waitForFunction(() => typeof window.releaseManagerSnapshot === 'function');
        try {
          assert.equal(await page.locator(selector).count(), 1);
          assert.equal(await page.locator('.workbench-canvas-content:not([data-suspended])').count(), 1);
          assert.equal(await page.locator('.owner-works').count(), 0);
        } finally { await page.evaluate(() => window.releaseManagerSnapshot()); }
        await page.locator('.owner-works').waitFor();
      }
    }
  } finally {
    await browser?.close();
    await new Promise(resolve => server.httpServer.close(resolve));
  }
});

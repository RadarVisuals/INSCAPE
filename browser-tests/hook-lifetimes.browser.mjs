import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from 'playwright-core';
import { browserExecutable } from '../scripts/browserEnvironment.mjs';

const origin = process.env.INSCAPE_TEST_ORIGIN || 'http://127.0.0.1:5173';
async function mount(page) {
  await page.route(`${origin}/__hook_lifetimes__`, route =>
    route.fulfill({ contentType: 'text/html', body: '<div id="root"></div>' })
  );
  await page.goto(`${origin}/__hook_lifetimes__`);
  await page.evaluate(async () => {
    const refresh = (await import('/@react-refresh')).default;
    refresh.injectIntoGlobalHook(window);
    window.$RefreshReg$ = () => {};
    window.$RefreshSig$ = () => type => type;
    window.__vite_plugin_react_preamble_installed__ = true;
  });
}

test(
  'Text hook preserves failed edits across incoming records and revokes the old session on scope change',
  { timeout: 30000 },
  async () => {
    const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await mount(page);
      const result = await page.evaluate(async () => {
        const React = (await import('/@id/react')).default;
        const { createRoot } = (await import('/@id/react-dom/client')).default;
        const { flushSync } = (await import('/@id/react-dom')).default;
        const { default: useTextEditSession } = await import('/src/text/useTextEditSession.js');
        const profile = '0x' + '1'.repeat(40),
          store = { getProfileAddress: () => profile };
        let broken = false,
          current,
          writes = 0;
        const valueOf = record => record.title;
        const saveRecord = (_store, _scope, _expected, title) => {
          writes++;
          return broken
            ? { saved: false, reason: 'write_failed', message: 'Keep this edit' }
            : { saved: true, record: { title } };
        };
        const root = createRoot(document.getElementById('root'));
        function Host({ id, record }) {
          current = useTextEditSession({ store, scope: { profile, id }, record, valueOf, saveRecord });
          return React.createElement('output', null, current.value);
        }
        const render = (id, title) =>
          flushSync(() =>
            root.render(
              React.createElement(
                React.StrictMode,
                null,
                React.createElement(Host, { id, record: { title } })
              )
            )
          );
        render('text:first', 'Saved');
        const first = current.session;
        render('text:first', 'Incoming accepted record');
        const received = current.value;
        broken = true;
        flushSync(() => current.session.save('Uncommitted text'));
        render('text:first', 'Another accepted record');
        const failed = {
          sameSession: current.session === first,
          value: current.value,
          failed: current.failed,
        };
        render('text:second', 'Second document');
        const second = current.value,
          beforeLate = writes;
        const late = first.save('Must not write');
        const lateWrites = writes - beforeLate;
        broken = false;
        flushSync(() => current.session.save('Second saved'));
        const saved = current.value;
        const active = current.session;
        flushSync(() => root.unmount());
        return { received, failed, second, late, lateWrites, saved, closed: active.save('Closed') };
      });
      assert.deepEqual(result, {
        received: 'Incoming accepted record',
        failed: { sameSession: true, value: 'Uncommitted text', failed: true },
        second: 'Second document',
        late: false,
        lateWrites: 0,
        saved: 'Second saved',
        closed: false,
      });
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  }
);

test(
  'Visitor entry focus follows the current module and cancels pending frames on replacement and unmount',
  { timeout: 30000 },
  async () => {
    const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await mount(page);
      const result = await page.evaluate(async () => {
        const React = (await import('/@id/react')).default;
        const { createRoot } = (await import('/@id/react-dom/client')).default;
        const { flushSync } = (await import('/@id/react-dom')).default;
        const { default: VisitorEntryFocus } =
          await import('/src/profileDocument/components/VisitorEntryFocus.jsx');
        const { WorkbenchView, WorkbenchActions } =
          await import('/src/public/ownerSystemWorkflow/WorkbenchViewContext.js');
        const listeners = new Set(),
          calls = [],
          entries = new Map(),
          frames = new Map();
        const view = {
          entries,
          frames,
          subscribe: fn => {
            listeners.add(fn);
            return () => listeners.delete(fn);
          },
        };
        const actions = {
          focusModules: ids => {
            calls.push(ids);
            return true;
          },
        };
        const root = createRoot(document.getElementById('root'));
        const render = moduleId =>
          flushSync(() =>
            root.render(
              React.createElement(
                WorkbenchView.Provider,
                { value: view },
                React.createElement(
                  WorkbenchActions.Provider,
                  { value: actions },
                  React.createElement(VisitorEntryFocus, { target: { moduleId } })
                )
              )
            )
          );
        const settle = () =>
          new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        render('image:old');
        render('image:current');
        for (const id of ['image:old', 'image:current']) {
          entries.set(id, {});
          frames.set(id, { current: {} });
        }
        listeners.forEach(fn => fn());
        await settle();
        render('image:current');
        await settle();
        const completedSubscriptions = listeners.size;
        render('image:old');
        flushSync(() => root.unmount());
        await settle();
        return { calls, completedSubscriptions, finalSubscriptions: listeners.size };
      });
      assert.deepEqual(result, {
        calls: [['image:current']],
        completedSubscriptions: 0,
        finalSubscriptions: 0,
      });
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  }
);

test(
  'Keeper dialogue loading follows token identity and cancels obsolete requests',
  { timeout: 30000 },
  async () => {
    const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.route('**/src/keeper/loadKeeperDialogue.js*', route =>
        route.fulfill({
          contentType: 'text/javascript',
          body: `
      export const loadKeeperDialogue = (asset, { signal }) => new Promise(resolve => {
        const request = { asset, resolve, aborted: false };
        signal.addEventListener('abort', () => { request.aborted = true; });
        window.dialogueProbe.requests.push(request);
      });`,
        })
      );
      await mount(page);
      await page.evaluate(async () => {
        const React = (await import('/@id/react')).default;
        const { createRoot } = (await import('/@id/react-dom/client')).default;
        const { flushSync } = (await import('/@id/react-dom')).default;
        const { KeeperConversation } = await import('/src/keeper/KeeperConversation.jsx');
        const { WorkbenchView } = await import('/src/public/ownerSystemWorkflow/WorkbenchViewContext.js');
        const root = createRoot(document.getElementById('root'));
        const anchor = { current: document.getElementById('root') };
        const view = { navigationTop: 0 };
        const probe = (window.dialogueProbe = { requests: [] });
        probe.render = tokenId =>
          flushSync(() =>
            root.render(
              React.createElement(
                WorkbenchView.Provider,
                { value: view },
                React.createElement(KeeperConversation, {
                  asset: {
                    stableAssetId: 'stale-caller-id',
                    chainId: 42,
                    tokenStandard: 'LSP8',
                    contractAddress: '0x' + '1'.repeat(40),
                    tokenId,
                  },
                  name: 'Test Keeper',
                  anchor,
                  onClose() {},
                })
              )
            )
          );
        probe.unmount = () => flushSync(() => root.unmount());
        probe.render('token:first');
      });
      await page.waitForFunction(() => dialogueProbe.requests.length === 1);
      await page.evaluate(() => dialogueProbe.render('token:first'));
      await page.evaluate(
        () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      );
      assert.equal(
        await page.evaluate(() => dialogueProbe.requests.length),
        1,
        'new metadata object does not restart the same token request'
      );
      await page.evaluate(() => dialogueProbe.render('token:second'));
      await page.waitForFunction(() => dialogueProbe.requests.length === 2);
      assert.equal(await page.evaluate(() => dialogueProbe.requests[0].aborted), true);
      await page.evaluate(() => {
        const document = text => ({ start: 'start', nodes: { start: { text, choices: [] } } });
        dialogueProbe.requests[0].resolve(document('Obsolete reply'));
        dialogueProbe.requests[1].resolve(document('Current reply'));
      });
      await page.getByText('Current reply', { exact: true }).waitFor();
      assert.equal(await page.getByText('Obsolete reply', { exact: true }).count(), 0);
      await page.evaluate(() => dialogueProbe.render('token:third'));
      await page.waitForFunction(() => dialogueProbe.requests.length === 3);
      await page.evaluate(() => dialogueProbe.unmount());
      assert.equal(await page.evaluate(() => dialogueProbe.requests[2].aborted), true);
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  }
);

test(
  'Activity refreshes names from its subscribed identity cache and releases subscriptions with its owner',
  { timeout: 30000 },
  async () => {
    const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await mount(page);
      await page.evaluate(async () => {
        const React = (await import('/@id/react')).default;
        const { createRoot } = (await import('/@id/react-dom/client')).default;
        const { flushSync } = (await import('/@id/react-dom')).default;
        const { default: useActivity } =
          await import('/src/public/ownerSystemWorkflow/useOwnerSystemWorkflowActivity.js');
        const { useSignalStore } = await import('/src/signals/state/useSignalStore.js');
        const { getProfileIdentityCache } =
          await import('/src/profileIdentity/state/profileIdentityService.js');
        const profile = '0x' + '1'.repeat(40),
          counterparty = '0x' + '2'.repeat(40);
        const cache = getProfileIdentityCache('FIXTURE');
        const identity = name => ({ address: counterparty, name, status: 'RESOLVED' });
        cache.remember(counterparty, identity('Initial identity'), Infinity);
        useSignalStore.getState().setProfileAddress(profile);
        const history = [
          { id: 'activity:one', counterparty, type: 'FOLLOW', timestamp: 1000, sourceMode: 'FIXTURE' },
        ];
        useSignalStore.setState({ history, status: 'ready', sourceMode: 'FIXTURE' });
        const root = createRoot(document.getElementById('root'));
        function Host() {
          const activity = useActivity({ active: true, profileAddress: profile });
          return React.createElement('output', null, activity.entries.map(entry => entry.detail).join(', '));
        }
        flushSync(() => root.render(React.createElement(Host)));
        window.activityProbe = {
          cache,
          counterparty,
          root,
          refresh() {
            cache.remember(counterparty, identity('Resolved identity'), Infinity);
            cache.emit(counterparty);
          },
          sameHistory: () => useSignalStore.getState().history === history,
          stop: () => flushSync(() => root.unmount()),
        };
      });
      await page.getByText('Initial identity', { exact: true }).waitFor();
      await page.evaluate(() => activityProbe.refresh());
      await page.getByText('Resolved identity', { exact: true }).waitFor();
      assert.equal(
        await page.evaluate(() => activityProbe.sameHistory()),
        true,
        'identity notification updates names without replacing the activity history'
      );
      assert.equal(
        await page.evaluate(() => activityProbe.cache.listeners.get(activityProbe.counterparty)?.size),
        1
      );
      await page.evaluate(() => activityProbe.stop());
      assert.equal(
        await page.evaluate(() => activityProbe.cache.listeners.has(activityProbe.counterparty)),
        false
      );
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  }
);

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { usePlainClient } from './erc725ChainClient.js';

test('the installed erc725.js reads the chain through a plain client', async () => {
  const code = await readFile(new URL('../node_modules/@erc725/erc725.js/build/index.mjs', import.meta.url), 'utf8');
  assert.match(usePlainClient(code), /createClient as createPublicClient/u);
  // The client is only ever handed to the wrapper, which calls request or send.
  assert.match(code, /return new ProviderWrapper\(client, gasInfo\)/u);
  const wrapper = code.slice(code.indexOf('var ProviderWrapper = class'), code.indexOf('// src/', code.indexOf('var ProviderWrapper = class')));
  const calls = [...wrapper.matchAll(/this\.provider\.(\w+)/gu)].map(([, name]) => name);
  assert.deepEqual([...new Set(calls)].sort(), ['request', 'send']);
});

test('another erc725.js stops the build', () => {
  assert.throws(() => usePlainClient('import { createPublicClient } from "viem";'), /Review how/u);
});

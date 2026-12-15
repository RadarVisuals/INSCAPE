import assert from 'node:assert/strict';
import test from 'node:test';
import { keccak256, toBytes } from 'viem';
import { readLsp3Profile } from './readLsp3Profile.js';

const json = JSON.stringify({ LSP3Profile: { name: 'RADAR' } });
const pointer = (text, url = 'ipfs://QmProfile') => ({ getData: async key => {
  assert.equal(key, 'LSP3Profile');
  return { value: { url, verification: { method: 'keccak256(utf8)', data: keccak256(toBytes(text)) } } };
} });
const serve = body => async () => new Response(body, { headers: { 'content-type': 'application/json' } });

test('profile metadata is read through the gateway and checked against its stored hash', async () => {
  const read = await readLsp3Profile(pointer(json), { ipfsGateway: 'https://gw.test/ipfs/', fetchImpl: serve(json) });
  assert.deepEqual(read.value, { LSP3Profile: { name: 'RADAR' } });
  await assert.rejects(readLsp3Profile(pointer(json), { ipfsGateway: 'https://gw.test/ipfs/',
    fetchImpl: serve(json.replace('RADAR', 'OTHER')) }), /verification hash/);
});

test('profile metadata larger than any profile needs is not read to the end', async () => {
  const huge = JSON.stringify({ LSP3Profile: { name: 'x'.repeat(600 * 1024) } });
  await assert.rejects(readLsp3Profile(pointer(huge), { ipfsGateway: 'https://gw.test/ipfs/', fetchImpl: serve(huge) }),
    /too large/);
});

test('a profile without metadata, or with an unusable pointer, has none', async () => {
  const none = { getData: async () => ({ value: null }) };
  assert.deepEqual(await readLsp3Profile(none, { fetchImpl: async () => assert.fail('no request') }), { value: null });
  assert.deepEqual(await readLsp3Profile(pointer(json, 'javascript:alert(1)'),
    { fetchImpl: async () => assert.fail('no request') }), { value: null });
});

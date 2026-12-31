import assert from 'node:assert/strict';
import test from 'node:test';
import { ContractFunctionExecutionError, ContractFunctionZeroDataError, stringToHex } from 'viem';
import { elementKey } from './lspMetadataDecoding.js';
import { CREATORS_KEY, readWorkCredits } from './workCredits.js';

const CONTRACT = `0x${'c1'.repeat(20)}`, TOKEN = `0x${'01'.padStart(64, '0')}`;
const FIRST = `0x${'a1'.repeat(20)}`, SECOND = `0x${'a2'.repeat(20)}`;
const NAME_KEY = '0xdeba1e292f8ba88238e10ab3c7f88bd4be4fac56cad5194b6ecceaf653468af1';
const creators = (...addresses) => Object.fromEntries([[CREATORS_KEY, `0x${String(addresses.length).padStart(32, '0')}`],
  ...addresses.map((address, index) => [elementKey(CREATORS_KEY, index), address])]);
const chain = ({ contract = {}, token = {} }) => ({ readContract: async ({ functionName, args }) =>
  (functionName === 'getData' ? contract[args[0]] : token[args[1]]) ?? '0x' });
const addresses = credits => credits.creators.map(creator => creator.address);

test('a work names the creators its contract names', async () => {
  const client = chain({ contract: { [NAME_KEY]: stringToHex('Night Walks'), ...creators(FIRST, SECOND) } });
  const credits = await readWorkCredits(client, { contractAddress: CONTRACT, tokenId: TOKEN });
  assert.equal(credits.contractName, 'Night Walks');
  assert.deepEqual(addresses(credits), [FIRST, SECOND]);
  assert.equal(credits.creators[0].scope, 'contract');
});

test('creators of the token itself go first', async () => {
  const client = chain({ contract: creators(FIRST), token: creators(SECOND) });
  const credits = await readWorkCredits(client, { contractAddress: CONTRACT, tokenId: TOKEN });
  assert.deepEqual(addresses(credits), [SECOND]);
  assert.equal(credits.creators[0].scope, 'tokenId');
  assert.deepEqual(addresses(await readWorkCredits(client, { contractAddress: CONTRACT })), [FIRST]);
});

test('no contract means no creators; an unreachable chain is a failure', async () => {
  const absent = { readContract: async ({ abi, functionName, args }) => {
    throw new ContractFunctionExecutionError(new ContractFunctionZeroDataError({ functionName }), { abi, functionName, args });
  } };
  assert.deepEqual(await readWorkCredits(absent, { contractAddress: CONTRACT }), { contractName: null, creators: [] });
  const offline = { readContract: async () => { throw new Error('offline'); } };
  await assert.rejects(readWorkCredits(offline, { contractAddress: CONTRACT }), /offline/u);
});

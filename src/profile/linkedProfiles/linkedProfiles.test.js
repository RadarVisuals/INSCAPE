import assert from 'node:assert/strict';
import test from 'node:test';
import { ERC725, encodeKeyName } from '@erc725/erc725.js';
import { decodeFunctionData, encodeFunctionResult, parseAbi } from 'viem';
import { addLinkedProfile, confirmedLinks, LINK_STATUS, linkStatuses, removeLinkedProfile } from './linkedProfiles.js';
import {
  decodeLinkedProfileElements, LINKED_PROFILES_ARRAY_KEY, LINKED_PROFILES_LIMIT, LINKED_PROFILES_SCHEMA,
  linkedProfileElementKey, linkedProfileMapKey, linkedProfilesChanges,
} from './linkedProfilesKey.js';
import { swipeOrder } from './confirmedLinks.js';
import { createLinkedProfilesRepository } from './linkedProfilesRepository.js';
import { writeLinkedProfiles } from './linkedProfilesWriter.js';
import { invitationsFor, rememberInvitation } from './linkedProfileInvitations.js';

const BATCH_ABI = parseAbi(['function getDataBatch(bytes32[] keys) view returns (bytes[])']);
const NOMAD = '0x1111111111111111111111111111111111111111';
const HUMAN = '0x2222222222222222222222222222222222222222';
const MUSIC = '0x3333333333333333333333333333333333333333';
const STRANGER = '0x4444444444444444444444444444444444444444';

test('the linked profiles keys follow LSP2 as erc725.js encodes them', () => {
  const erc725 = new ERC725(LINKED_PROFILES_SCHEMA);
  const encoded = erc725.encodeData([{ keyName: 'LinkedProfiles[]', value: [HUMAN, MUSIC] }]);
  assert.equal(encodeKeyName('LinkedProfiles[]'), LINKED_PROFILES_ARRAY_KEY);
  assert.equal(encoded.keys[0], LINKED_PROFILES_ARRAY_KEY);
  assert.equal(encoded.keys[2], linkedProfileElementKey(1));
  assert.equal(encodeKeyName('LinkedProfilesMap:<address>', [HUMAN]), linkedProfileMapKey(HUMAN));
  const { keys, values } = linkedProfilesChanges([], [HUMAN, MUSIC]);
  assert.equal(values[0], encoded.values[0]);
  assert.equal(values[1].toLowerCase(), encoded.values[1].toLowerCase());
  const [map] = erc725.decodeData([{ keyName: 'LinkedProfilesMap:<address>', dynamicKeyParts: [MUSIC], value: values[4] }]);
  assert.deepEqual(map.value, ['0x24871b3d', 1n]);
  assert.equal(keys.length, 5);
});

test('replacing the list clears the elements and Map entries that are gone', () => {
  const { keys, values } = linkedProfilesChanges([HUMAN, MUSIC], [MUSIC]);
  const cleared = keys.filter((_, index) => values[index] === '0x');
  assert.deepEqual(cleared, [linkedProfileElementKey(1), linkedProfileMapKey(HUMAN)]);
});

test('decoding drops the own address, doubles and anything past the limit', () => {
  const many = Array.from({ length: LINKED_PROFILES_LIMIT + 3 }, (_, index) => `0x${String(index + 10).padStart(40, '0')}`);
  assert.deepEqual(decodeLinkedProfileElements([NOMAD, HUMAN, HUMAN, '0x1234'], NOMAD), [HUMAN]);
  assert.equal(decodeLinkedProfileElements(many, NOMAD).length, LINKED_PROFILES_LIMIT);
});

test('a link only counts when both profiles list each other', () => {
  const lists = new Map([[NOMAD, [HUMAN, MUSIC]], [HUMAN, [NOMAD]], [MUSIC, []], [STRANGER, [NOMAD]]]);
  assert.deepEqual(linkStatuses(NOMAD, lists, [STRANGER]), [
    { address: HUMAN, status: LINK_STATUS.LINKED },
    { address: MUSIC, status: LINK_STATUS.WAITING },
    { address: STRANGER, status: LINK_STATUS.INVITED },
  ]);
  assert.deepEqual(confirmedLinks(NOMAD, lists), [HUMAN]);
  // Claiming a profile from one side only never makes it visible.
  assert.deepEqual(confirmedLinks(MUSIC, new Map([[MUSIC, [NOMAD]], [NOMAD, []]])), []);
});

test('adding refuses the own profile, doubles and bad addresses', () => {
  assert.deepEqual(addLinkedProfile([HUMAN], NOMAD, MUSIC.toUpperCase().replace('0X', '0x')), [HUMAN, MUSIC]);
  assert.throws(() => addLinkedProfile([], NOMAD, NOMAD), /signed in with/);
  assert.throws(() => addLinkedProfile([HUMAN], NOMAD, HUMAN), /already/);
  assert.throws(() => addLinkedProfile([], NOMAD, 'nomad'), /not a Universal Profile/);
  assert.deepEqual(removeLinkedProfile([HUMAN, MUSIC], HUMAN), [MUSIC]);
});

// A pretend LUKSO node holding each profile's data keys.
function chain(store) {
  return async (_url, { body }) => {
    const { params: [{ to, data }] } = JSON.parse(body);
    const { args: [keys] } = decodeFunctionData({ abi: BATCH_ABI, data });
    const values = keys.map(key => store[to]?.[key.toLowerCase()] || '0x');
    const result = encodeFunctionResult({ abi: BATCH_ABI, functionName: 'getDataBatch', result: values });
    return { ok: true, json: async () => ({ jsonrpc: '2.0', id: 1, result }) };
  };
}

function holding(lists) {
  const store = {};
  for (const [address, list] of Object.entries(lists)) write(store, address, [], list);
  return store;
}

function write(store, address, previous, next) {
  const { keys, values } = linkedProfilesChanges(previous, next);
  store[address] ||= {};
  keys.forEach((key, index) => { store[address][key.toLowerCase()] = values[index]; });
}

test('the repository checks every link on both profiles', async () => {
  const repository = createLinkedProfilesRepository({ fetchImpl: chain(holding({ [NOMAD]: [HUMAN, MUSIC], [HUMAN]: [NOMAD] })) });
  assert.deepEqual(await repository.resolveConfirmed(NOMAD), [HUMAN]);
  assert.deepEqual(await repository.resolve(MUSIC, { candidates: [NOMAD] }), [{ address: NOMAD, status: LINK_STATUS.INVITED }]);
});

test('writing reports success only once the chain shows the new list', async () => {
  const store = holding({ [NOMAD]: [] });
  const repository = createLinkedProfilesRepository({ fetchImpl: chain(store) });
  const calls = [];
  const wallet = {
    isHostProfileOwner: true, hostProfileAddress: NOMAD,
    walletClient: { account: NOMAD, writeContract: async call => {
      calls.push(call);
      call.args[0].forEach((key, index) => { store[NOMAD][key.toLowerCase()] = call.args[1][index]; });
      return '0xhash';
    } },
    publicClient: { waitForTransactionReceipt: async () => ({ status: 'success' }) },
  };
  const result = await writeLinkedProfiles({ getWallet: () => wallet, repository, profileAddress: NOMAD, change: () => [HUMAN] });
  assert.deepEqual(result.addresses, [HUMAN]);
  assert.equal(calls[0].functionName, 'setDataBatch');
  assert.equal(calls[0].args[0][0], LINKED_PROFILES_ARRAY_KEY);

  // Another computer linked HUMAN meanwhile: linking MUSIC here keeps that link.
  const both = await writeLinkedProfiles({ getWallet: () => wallet, repository, profileAddress: NOMAD,
    change: list => addLinkedProfile(list, NOMAD, MUSIC) });
  assert.deepEqual(both.addresses, [HUMAN, MUSIC]);

  wallet.publicClient.waitForTransactionReceipt = async () => ({ status: 'reverted' });
  await assert.rejects(writeLinkedProfiles({ getWallet: () => wallet, repository, profileAddress: NOMAD, change: () => [MUSIC] }),
    /did not go through/);
  await assert.rejects(writeLinkedProfiles({ getWallet: () => ({ ...wallet, hostProfileAddress: HUMAN }), repository,
    profileAddress: NOMAD, change: () => [MUSIC] }), /Sign in with this profile/);
  // A wallet that changes while the list is read sends nothing.
  const sent = calls.length;
  let current = wallet;
  const switching = { readList: async address => { current = { ...wallet, hostProfileAddress: HUMAN }; return repository.readList(address); } };
  await assert.rejects(writeLinkedProfiles({ getWallet: () => current, repository: switching, profileAddress: NOMAD, change: () => [MUSIC] }),
    /wallet changed/);
  assert.equal(calls.length, sent);
});

test('a failed network read is never taken for an empty list', async () => {
  const failing = async () => ({ ok: true, json: async () => ({ jsonrpc: '2.0', id: 1, error: { code: -32603, message: 'busy' } }) });
  await assert.rejects(createLinkedProfilesRepository({ fetchImpl: failing }).readList(NOMAD), /could not be read/);
  // A contract that cannot hold data keys reverts: it lists nobody.
  const reverting = async () => ({ ok: true, json: async () => ({ jsonrpc: '2.0', id: 1, error: { code: 3, message: 'execution reverted' } }) });
  assert.deepEqual(await createLinkedProfilesRepository({ fetchImpl: reverting }).readList(NOMAD), []);
});

test('a link back counts only when its Map entry was written as one', async () => {
  const store = holding({ [NOMAD]: [HUMAN, MUSIC], [HUMAN]: [] });
  store[HUMAN][linkedProfileMapKey(NOMAD).toLowerCase()] = '0x01';
  store[MUSIC] = { [linkedProfileMapKey(NOMAD).toLowerCase()]: linkedProfilesChanges([], [NOMAD]).values[2] };
  const repository = createLinkedProfilesRepository({ fetchImpl: chain(store) });
  assert.deepEqual(await repository.resolveConfirmed(NOMAD), [MUSIC]);
});

test('invitations are remembered per receiving profile', () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  rememberInvitation(NOMAD, HUMAN, storage);
  rememberInvitation(NOMAD, HUMAN, storage);
  rememberInvitation(MUSIC, HUMAN, storage);
  assert.deepEqual(invitationsFor(HUMAN, storage), [NOMAD, MUSIC]);
  assert.deepEqual(invitationsFor(NOMAD, storage), []);
});

test('swiping on meets every linked profile once, whatever order each lists them in', () => {
  const lists = { a: ['c', 'b', 'd'], b: ['a', 'd', 'c'], c: ['b', 'a', 'd'], d: ['a', 'b', 'c'] };
  const seen = [];
  for (let at = 'c'; !seen.includes(at); at = swipeOrder(at, lists[at])[1]) seen.push(at);
  assert.deepEqual(seen, ['c', 'd', 'a', 'b']);
});

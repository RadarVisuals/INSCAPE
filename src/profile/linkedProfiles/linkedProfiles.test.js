import assert from 'node:assert/strict';
import test from 'node:test';
import { ERC725, encodeKeyName } from '@erc725/erc725.js';
import { addLinkedProfile, confirmedLinks, LINK_STATUS, linkStatuses, removeLinkedProfile } from './linkedProfiles.js';
import {
  decodeLinkedProfiles, encodeLinkedProfiles, LINKED_PROFILES_KEY, LINKED_PROFILES_KEY_NAME,
  LINKED_PROFILES_KEY_SCHEMA, LINKED_PROFILES_LIMIT,
} from './linkedProfilesKey.js';
import { createLinkedProfilesRepository } from './linkedProfilesRepository.js';
import { writeLinkedProfiles } from './linkedProfilesWriter.js';
import { invitationsFor, rememberInvitation } from './linkedProfileInvitations.js';

const NOMAD = '0x1111111111111111111111111111111111111111';
const HUMAN = '0x2222222222222222222222222222222222222222';
const MUSIC = '0x3333333333333333333333333333333333333333';
const STRANGER = '0x4444444444444444444444444444444444444444';

test('the linked profiles key matches the LSP2 encoder and erc725.js reads its value', () => {
  assert.equal(encodeKeyName(LINKED_PROFILES_KEY_NAME), LINKED_PROFILES_KEY);
  const erc725 = new ERC725([LINKED_PROFILES_KEY_SCHEMA]);
  const [decoded] = erc725.decodeData([{ keyName: LINKED_PROFILES_KEY_NAME, value: encodeLinkedProfiles([HUMAN, MUSIC]) }]);
  assert.deepEqual(decoded.value.map(address => address.toLowerCase()), [HUMAN, MUSIC]);
});

test('decoding drops the own address, doubles and anything past the limit', () => {
  const many = Array.from({ length: LINKED_PROFILES_LIMIT + 3 }, (_, index) => `0x${String(index + 10).padStart(40, '0')}`);
  assert.deepEqual(decodeLinkedProfiles(encodeLinkedProfiles([NOMAD, HUMAN, HUMAN]), NOMAD), [HUMAN]);
  assert.equal(decodeLinkedProfiles(encodeLinkedProfiles(many), NOMAD).length, LINKED_PROFILES_LIMIT);
  assert.deepEqual(decodeLinkedProfiles('0x', NOMAD), []);
  assert.deepEqual(decodeLinkedProfiles('0x1234', NOMAD), []);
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

function chain(lists) {
  return async (_url, { body }) => {
    const { params: [{ to }] } = JSON.parse(body);
    const value = lists[to] ? encodeLinkedProfiles(lists[to]) : '0x';
    // getData returns ABI-encoded bytes.
    const length = (value.length - 2) / 2;
    const padded = value.slice(2).padEnd(Math.ceil(length / 32) * 64, '0');
    const result = `0x${(32).toString(16).padStart(64, '0')}${length.toString(16).padStart(64, '0')}${padded}`;
    return { ok: true, json: async () => ({ jsonrpc: '2.0', id: 1, result }) };
  };
}

test('the repository checks every link on both profiles', async () => {
  const repository = createLinkedProfilesRepository({ fetchImpl: chain({ [NOMAD]: [HUMAN, MUSIC], [HUMAN]: [NOMAD] }) });
  assert.deepEqual(await repository.resolveConfirmed(NOMAD), [HUMAN]);
  assert.deepEqual(await repository.resolve(MUSIC, { candidates: [NOMAD] }), [{ address: NOMAD, status: LINK_STATUS.INVITED }]);
});

test('writing reports success only once the chain shows the new list', async () => {
  const lists = { [NOMAD]: [] };
  const repository = createLinkedProfilesRepository({ fetchImpl: chain(lists) });
  const calls = [];
  const wallet = {
    isHostProfileOwner: true, hostProfileAddress: NOMAD,
    walletClient: { account: NOMAD, writeContract: async call => { calls.push(call); lists[NOMAD] = [HUMAN]; return '0xhash'; } },
    publicClient: { waitForTransactionReceipt: async () => ({ status: 'success' }) },
  };
  const result = await writeLinkedProfiles({ wallet, repository, profileAddress: NOMAD, addresses: [HUMAN] });
  assert.deepEqual(result.addresses, [HUMAN]);
  assert.equal(calls[0].args[0], LINKED_PROFILES_KEY);

  wallet.publicClient.waitForTransactionReceipt = async () => ({ status: 'reverted' });
  await assert.rejects(writeLinkedProfiles({ wallet, repository, profileAddress: NOMAD, addresses: [MUSIC] }), /did not go through/);
  await assert.rejects(writeLinkedProfiles({ wallet: { ...wallet, hostProfileAddress: HUMAN }, repository,
    profileAddress: NOMAD, addresses: [MUSIC] }), /Sign in with this profile/);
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

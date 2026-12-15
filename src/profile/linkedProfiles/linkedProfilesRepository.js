import { decodeFunctionResult, encodeFunctionData, parseAbi } from 'viem';
import { LUKSO_RPC_URL, normalizeProfileAddress } from '../../library/config.js';
import { confirmedLinks, linkStatuses } from './linkedProfiles.js';
import {
  decodeLinkedProfileElements, decodeLinkedProfilesLength, isLinkedProfileMapValue, LINKED_PROFILES_ARRAY_KEY,
  LINKED_PROFILES_LIMIT, linkedProfileElementKey, linkedProfileMapKey,
} from './linkedProfilesKey.js';

const storageAbi = parseAbi(['function getDataBatch(bytes32[] keys) view returns (bytes[])']);
const READ_TIMEOUT_MS = 12_000;

async function readValues(address, keys, { rpcUrl, fetchImpl, signal }) {
  const data = encodeFunctionData({ abi: storageAbi, functionName: 'getDataBatch', args: [keys] });
  const timeout = AbortSignal.timeout(READ_TIMEOUT_MS);
  const response = await fetchImpl(rpcUrl, {
    method: 'POST',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: address, data }, 'latest'] }),
  });
  if (!response.ok) throw new Error(`LUKSO RPC responded ${response.status}`);
  const payload = await response.json();
  // No contract at all, or one that cannot hold data keys (its call reverts),
  // lists nobody. Any other error is a failed read, never an empty list:
  // a change written from it would leave old entries behind.
  if (payload.result === '0x' || payload.error?.code === 3) return keys.map(() => '0x');
  if (payload.error || typeof payload.result !== 'string') throw new Error('The LUKSO network could not be read. Try again.');
  return decodeFunctionResult({ abi: storageAbi, functionName: 'getDataBatch', data: payload.result });
}

export function createLinkedProfilesRepository({ rpcUrl = LUKSO_RPC_URL, fetchImpl = globalThis.fetch } = {}) {
  const read = (address, keys, options = {}) => readValues(address, keys, { rpcUrl, fetchImpl, signal: options.signal });

  // The profiles this profile lists, in order, from its LSP2 Array.
  const readList = async (address, options) => {
    const normalized = normalizeProfileAddress(address);
    if (!normalized) throw new TypeError('A valid address is required');
    const [lengthValue] = await read(normalized, [LINKED_PROFILES_ARRAY_KEY], options);
    const length = Math.min(decodeLinkedProfilesLength(lengthValue), LINKED_PROFILES_LIMIT);
    if (!length) return [];
    const keys = Array.from({ length }, (_, index) => linkedProfileElementKey(index));
    return decodeLinkedProfileElements(await read(normalized, keys, options), normalized);
  };

  // Whether `other` lists `own`: one read of its Map entry for `own`.
  const lists = async (other, own, options) => {
    const [value] = await read(other, [linkedProfileMapKey(own)], options);
    return isLinkedProfileMapValue(value);
  };

  // This profile's list, and for every profile it names or that might have
  // invited it, whether that profile names it back.
  const readLists = async (address, candidates, options) => {
    const own = normalizeProfileAddress(address);
    const ownList = await readList(own, options);
    const others = [...new Set([...ownList, ...candidates.map(normalizeProfileAddress).filter(Boolean)])]
      .filter(other => other !== own);
    const answers = await Promise.all(others.map(other => lists(other, own, options).catch(() => false)));
    return new Map([[own, ownList], ...others.map((other, index) => [other, answers[index] ? [own] : []])]);
  };

  return {
    readList,
    async resolve(address, { candidates = [], signal } = {}) {
      const lists = await readLists(address, candidates, { signal });
      return linkStatuses(address, lists, candidates);
    },
    async resolveConfirmed(address, { signal } = {}) {
      const lists = await readLists(address, [], { signal });
      return confirmedLinks(address, lists);
    },
  };
}

export const linkedProfilesRepository = createLinkedProfilesRepository();

import { decodeFunctionResult, encodeFunctionData, parseAbi } from 'viem';
import { LUKSO_RPC_URL, normalizeProfileAddress } from '../../library/config.js';
import { confirmedLinks, linkStatuses } from './linkedProfiles.js';
import { decodeLinkedProfiles, LINKED_PROFILES_KEY } from './linkedProfilesKey.js';

const storageAbi = parseAbi(['function getData(bytes32 key) view returns (bytes)']);
const READ_TIMEOUT_MS = 12_000;

async function readValue(address, { rpcUrl, fetchImpl, signal }) {
  const data = encodeFunctionData({ abi: storageAbi, functionName: 'getData', args: [LINKED_PROFILES_KEY] });
  const timeout = AbortSignal.timeout(READ_TIMEOUT_MS);
  const response = await fetchImpl(rpcUrl, {
    method: 'POST',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: address, data }, 'latest'] }),
  });
  if (!response.ok) throw new Error(`LUKSO RPC responded ${response.status}`);
  const payload = await response.json();
  // A contract without this key, or no contract at all, lists nobody.
  if (payload.error || payload.result === '0x') return '0x';
  return decodeFunctionResult({ abi: storageAbi, functionName: 'getData', data: payload.result });
}

export function createLinkedProfilesRepository({ rpcUrl = LUKSO_RPC_URL, fetchImpl = globalThis.fetch } = {}) {
  const readList = async (address, options = {}) => {
    const normalized = normalizeProfileAddress(address);
    if (!normalized) throw new TypeError('A valid address is required');
    const value = await readValue(normalized, { rpcUrl, fetchImpl, signal: options.signal });
    return decodeLinkedProfiles(value, normalized);
  };

  // Reads this profile's list and the list of every profile it names or that
  // might have invited it, so each link can be checked from both sides.
  const readLists = async (address, candidates, options) => {
    const own = normalizeProfileAddress(address);
    const ownList = await readList(own, options);
    const others = [...new Set([...ownList, ...candidates.map(normalizeProfileAddress).filter(Boolean)])]
      .filter(other => other !== own);
    const lists = await Promise.all(others.map(other => readList(other, options).catch(() => [])));
    return new Map([[own, ownList], ...others.map((other, index) => [other, lists[index]])]);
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

import { decodeFunctionData, encodeFunctionResult, keccak256, multicall3Abi, parseAbi, recoverAddress, toHex } from 'viem';
import { LSP0_ERC165_INTERFACE_ID } from '../../src/library/config.js';

const PROFILE_ABI = parseAbi([
  'function supportsInterface(bytes4 id) view returns (bool)',
  'function getData(bytes32 key) view returns (bytes)',
  'function getDataBatch(bytes32[] keys) view returns (bytes[])',
  'function isValidSignature(bytes32 hash, bytes signature) view returns (bytes4)',
  'function setData(bytes32 key, bytes value) payable',
  'function setDataBatch(bytes32[] keys, bytes[] values) payable',
]);
const ERC165_ID = '0x01ffc9a7';
const ERC725Y_ID = '0x629aa694';
const VALID_SIGNATURE = '0x1626ba7e';

// LUKSO in memory: the profiles, what they store, and the transactions that changed it.
export function createChain() {
  const profiles = new Map();
  const receipts = new Map();
  const unanswered = new Set();
  let block = 100n;

  const profileAt = address => profiles.get(String(address).toLowerCase());

  async function readProfile(profile, data) {
    const { functionName, args } = decodeFunctionData({ abi: PROFILE_ABI, data });
    const answer = result => encodeFunctionResult({ abi: PROFILE_ABI, functionName, result });
    if (functionName === 'supportsInterface') return answer([ERC165_ID, ERC725Y_ID, LSP0_ERC165_INTERFACE_ID].includes(args[0]));
    if (functionName === 'getData') return answer(profile.data.get(args[0]) || '0x');
    if (functionName === 'getDataBatch') return answer(args[0].map(key => profile.data.get(key) || '0x'));
    if (functionName === 'isValidSignature') {
      const signer = await recoverAddress({ hash: args[0], signature: args[1] });
      return answer(signer === profile.controller ? VALID_SIGNATURE : '0xffffffff');
    }
    throw new Error(`${functionName} changes the profile and cannot be read`);
  }

  async function call({ to, data }) {
    const profile = profileAt(to);
    if (profile) return readProfile(profile, data);
    if (data.startsWith('0x82ad56cb')) return callTogether(data);
    unanswered.add(`eth_call ${data.slice(0, 10)}`);
    throw new Error('execution reverted');
  }

  async function callTogether(data) {
    const { args } = decodeFunctionData({ abi: multicall3Abi, data });
    const result = await Promise.all(args[0].map(async ({ target, callData }) => {
      try {
        return { success: true, returnData: await call({ to: target, data: callData }) };
      } catch {
        return { success: false, returnData: '0x' };
      }
    }));
    return encodeFunctionResult({ abi: multicall3Abi, functionName: 'aggregate3', result });
  }

  const methods = {
    eth_chainId: () => '0x2a',
    net_version: () => '42',
    eth_blockNumber: () => toHex(block),
    eth_getCode: ([address]) => (profileAt(address) ? '0x60' : '0x'),
    eth_getTransactionReceipt: ([hash]) => receipts.get(hash) || null,
    eth_call: ([request]) => call(request),
  };

  async function answerOne({ id, method, params = [] }) {
    if (!methods[method]) {
      unanswered.add(method);
      return { jsonrpc: '2.0', id, error: { code: -32601, message: `${method} is not available` } };
    }
    try {
      return { jsonrpc: '2.0', id, result: await methods[method](params) };
    } catch (error) {
      return { jsonrpc: '2.0', id, error: { code: 3, message: error.message } };
    }
  }

  return {
    // Questions this chain has no answer for; useful when a test gets stuck.
    unanswered,
    addProfile({ address, controller, data = {} }) {
      profiles.set(address.toLowerCase(), { controller, data: new Map(Object.entries(data)) });
    },
    stored: (address, key) => profileAt(address)?.data.get(key) || null,
    answer: request => (Array.isArray(request) ? Promise.all(request.map(answerOne)) : answerOne(request)),
    // The profile's own transaction: it writes, and is confirmed at once.
    send({ from, to, data }) {
      const profile = profileAt(to);
      if (!profile || from.toLowerCase() !== to.toLowerCase()) throw new Error('Only a profile may change itself here');
      const { functionName, args } = decodeFunctionData({ abi: PROFILE_ABI, data });
      const changes = functionName === 'setData' ? [args]
        : functionName === 'setDataBatch' ? args[0].map((key, index) => [key, args[1][index]]) : null;
      if (!changes) throw new Error(`Unexpected transaction: ${functionName}`);
      for (const [key, value] of changes) profile.data.set(key, value);
      block += 1n;
      const transactionHash = keccak256(toHex(`transaction ${block}`));
      receipts.set(transactionHash, {
        transactionHash, transactionIndex: '0x0', blockHash: keccak256(toHex(block)), blockNumber: toHex(block),
        from, to, contractAddress: null, cumulativeGasUsed: '0x1', gasUsed: '0x1', effectiveGasPrice: '0x1',
        logs: [], logsBloom: `0x${'0'.repeat(512)}`, status: '0x1', type: '0x2',
      });
      return transactionHash;
    },
  };
}

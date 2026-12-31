import { createClient } from 'viem';
import { getBlockNumber, getLogs, getTransactionReceipt, readContract, waitForTransactionReceipt } from 'viem/actions';

// Viem's public client with only what Inscape asks of the chain. Its own
// createPublicClient brings every action along, signature checks included, and
// every visitor would download those before anything shows.
export function createChainReader({ chain, transport }) {
  return createClient({ chain, transport, key: 'public', name: 'Public Client', type: 'publicClient' })
    .extend(client => ({
      getBlockNumber: parameters => getBlockNumber(client, parameters),
      getLogs: parameters => getLogs(client, parameters),
      getTransactionReceipt: parameters => getTransactionReceipt(client, parameters),
      readContract: parameters => readContract(client, parameters),
      waitForTransactionReceipt: parameters => waitForTransactionReceipt(client, parameters),
    }));
}

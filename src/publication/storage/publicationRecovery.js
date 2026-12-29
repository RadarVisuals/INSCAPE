import { http } from 'viem';
import { lukso } from 'viem/chains';
import { createChainReader } from '../../library/chainReader.js';
import { LUKSO_RPC_URL } from '../../library/config.js';
import { canonicalPublicationHash } from '../domain/profileDocumentPublication.js';
import { createLuksoPublishedProfileRepository, PUBLISHED_PROFILE_STATUS } from './luksoPublishedProfileRepository.js';

// Read-only client; recovery never obtains a wallet/provider or creates a write call.
export function createPublicationRecovery({
  publicClient = createChainReader({ chain: lukso, transport: http(LUKSO_RPC_URL, { timeout: 12_000, retryCount: 0 }) }),
  resolvePublished = createLuksoPublishedProfileRepository().resolve,
} = {}) {
  return async function recover(record) {
    if (!record.transactionHash) return { status: 'UNKNOWN', message: 'The connection was lost while your wallet was open, so it is not clear whether this was published. Check the recent activity in your wallet first.' };
    if (record.status === 'FAILED') return { status: 'FAILED', message: 'This publication was cancelled or replaced in your wallet.' };
    try {
      const receipt = await publicClient.getTransactionReceipt({ hash: record.transactionHash });
      if (receipt?.transactionHash?.toLowerCase() !== record.transactionHash.toLowerCase()) throw new Error('Receipt mismatch');
      if (receipt.status === 'reverted') return { status: 'FAILED', message: 'LUKSO refused this publication. Nothing changed online.' };
      if (receipt.status !== 'success') throw new Error('Receipt unavailable');
      const result = await resolvePublished(record.profileAddress);
      if (result.status === PUBLISHED_PROFILE_STATUS.RESOLVED
        && result.document?.profile?.address === record.profileAddress
        && canonicalPublicationHash(result.document).toLowerCase() === record.artifactHash.toLowerCase()) {
        return { status: 'PUBLISHED', message: 'It went through after all. It is live.', result };
      }
      return { status: 'UNKNOWN', message: 'The transaction is confirmed, but what is online now looks different or could not be loaded. Check again before you publish.' };
    } catch {
      return { status: 'UNKNOWN', message: 'There is no confirmation yet. LUKSO may still be working on it, or the connection is down. Checking again sends nothing new.' };
    }
  };
}

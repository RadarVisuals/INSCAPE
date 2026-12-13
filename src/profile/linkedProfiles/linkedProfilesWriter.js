import { normalizeProfileAddress } from '../../library/config.js';
import { encodeLinkedProfiles, LINKED_PROFILES_KEY } from './linkedProfilesKey.js';

const SET_DATA_ABI = [{
  type: 'function', name: 'setData', stateMutability: 'payable',
  inputs: [{ name: 'dataKey', type: 'bytes32' }, { name: 'dataValue', type: 'bytes' }],
  outputs: [],
}];

const sameList = (left, right) => left.length === right.length
  && left.every((address, index) => address === right[index]);

// Writes the full list to the signed-in profile with one transaction, and only
// reports success once the chain shows exactly that list.
export async function writeLinkedProfiles({ wallet, repository, profileAddress, addresses, onStatus = () => {} }) {
  const address = normalizeProfileAddress(profileAddress);
  const { walletClient, publicClient } = wallet;
  if (!address || !walletClient || !publicClient) throw new Error('Sign in with this profile to change its links.');
  if (!wallet.isHostProfileOwner || normalizeProfileAddress(wallet.hostProfileAddress) !== address) {
    throw new Error('Sign in with this profile to change its links.');
  }
  onStatus('AWAITING_WALLET');
  const hash = await walletClient.writeContract({
    address,
    abi: SET_DATA_ABI,
    functionName: 'setData',
    args: [LINKED_PROFILES_KEY, encodeLinkedProfiles(addresses)],
    account: walletClient.account,
  });
  onStatus('CONFIRMING');
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== 'success') throw new Error('The transaction did not go through. Nothing changed.');
  const written = await repository.readList(address);
  if (!sameList(written, addresses)) throw new Error('The transaction went through, but the profile does not show the new list yet. Check again in a minute.');
  return { transactionHash: hash, addresses: written };
}

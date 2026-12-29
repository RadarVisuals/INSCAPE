import { normalizeProfileAddress } from '../../library/config.js';
import { linkedProfilesChanges } from './linkedProfilesKey.js';

const SET_DATA_BATCH_ABI = [{
  type: 'function', name: 'setDataBatch', stateMutability: 'payable',
  inputs: [{ name: 'dataKeys', type: 'bytes32[]' }, { name: 'dataValues', type: 'bytes[]' }],
  outputs: [],
}];

const sameList = (left, right) => left.length === right.length
  && left.every((address, index) => address === right[index]);

// Changes the list of the signed-in profile with one transaction, and only
// reports success once the chain shows exactly the new list. `change` gets the
// list as it is on the chain: another computer may have changed it meanwhile.
export async function writeLinkedProfiles({ getWallet, repository, profileAddress, change, onStatus = () => {} }) {
  const address = normalizeProfileAddress(profileAddress);
  const signedIn = wallet => Boolean(address && wallet.walletClient && wallet.publicClient && wallet.isHostProfileOwner
    && normalizeProfileAddress(wallet.hostProfileAddress) === address);
  const wallet = getWallet();
  if (!signedIn(wallet)) throw new Error('Sign in with this profile to change its links.');
  const { walletClient, publicClient } = wallet;
  // Start from what the chain holds now, so emptied keys are cleared too.
  const previous = await repository.readList(address);
  // The wallet may have changed while the list was read.
  const now = getWallet();
  if (!signedIn(now) || now.walletClient !== walletClient || now.publicClient !== publicClient) {
    throw new Error('Your wallet changed while the links were read. Nothing was sent. Try again.');
  }
  const addresses = change(previous);
  const { keys, values } = linkedProfilesChanges(previous, addresses);
  onStatus('AWAITING_WALLET');
  const hash = await walletClient.writeContract({
    address,
    abi: SET_DATA_BATCH_ABI,
    functionName: 'setDataBatch',
    args: [keys, values],
    account: walletClient.account,
  });
  onStatus('CONFIRMING');
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== 'success') throw new Error('The transaction did not go through. Nothing changed.');
  const written = await repository.readList(address);
  if (!sameList(written, addresses)) throw new Error('The transaction went through, but the profile does not show the new list yet. Check again in a minute.');
  return { transactionHash: hash, addresses: written };
}

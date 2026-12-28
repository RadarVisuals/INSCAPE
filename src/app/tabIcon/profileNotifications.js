import { keccak256, parseAbiItem, toHex } from 'viem';

// LSP1: a Universal Profile announces what reaches it with this event.
const UNIVERSAL_RECEIVER = parseAbiItem('event UniversalReceiver(address indexed from, uint256 indexed value, bytes32 indexed typeId, bytes receivedData, bytes returnedValue)');

// Only what someone else brings: LYX, a token, an artwork, a new follower. What
// the profile itself sends away announces itself with other types.
export const WELCOME_TYPES = [
  'LSP0ValueReceived',
  'LSP7Tokens_RecipientNotification',
  'LSP8Tokens_RecipientNotification',
  'LSP26FollowerSystem_FollowNotification',
].map(name => keccak256(toHex(name)));

// Nodes behind one address can be a few blocks apart, so every check looks back
// a little. After a long sleep only the last hours count.
const OVERLAP = 5n;
const FURTHEST = 2000n;

const latestOf = (...blocks) => blocks.reduce((latest, block) => (block > latest ? block : latest));

// `check()` tells whether something new reached the profile since the watcher
// was made. The first check only notes where to start.
export function createNotificationWatcher({ client, profile }) {
  const seen = new Set();
  let start = null;
  let checked = null;
  return async function check() {
    const latest = await client.getBlockNumber({ cacheTime: 0 });
    if (start === null) {
      start = latest + 1n;
      checked = latest;
      return false;
    }
    if (latest < start) return false;
    const logs = await client.getLogs({
      address: profile,
      event: UNIVERSAL_RECEIVER,
      args: { typeId: WELCOME_TYPES },
      fromBlock: latestOf(start, checked - OVERLAP, latest - FURTHEST),
      toBlock: latest,
    });
    checked = latestOf(checked, latest);
    const fresh = logs
      .map(log => `${log.transactionHash}:${log.logIndex}`)
      .filter(id => !seen.has(id));
    fresh.forEach(id => seen.add(id));
    return fresh.length > 0;
  };
}

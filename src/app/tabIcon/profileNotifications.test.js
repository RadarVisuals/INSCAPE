import assert from 'node:assert/strict';
import test from 'node:test';
import { createNotificationWatcher } from './profileNotifications.js';

const PROFILE = '0x1111111111111111111111111111111111111111';

function chain(block, logs = []) {
  const asked = [];
  return {
    asked,
    logs,
    set block(value) { block = value; },
    getBlockNumber: async () => block,
    getLogs: async query => {
      asked.push(query);
      return logs.filter(log => log.blockNumber >= query.fromBlock && log.blockNumber <= query.toBlock);
    },
  };
}
const log = (blockNumber, transactionHash) => ({ blockNumber, transactionHash, logIndex: 0 });

test('what arrived before signing in raises no alert, what arrives after does so once', async () => {
  const client = chain(100n, [log(99n, '0xold')]);
  const check = createNotificationWatcher({ client, profile: PROFILE });
  assert.equal(await check(), false);
  client.block = 103n;
  assert.equal(await check(), false);
  client.logs.push(log(104n, '0xnew'));
  client.block = 105n;
  assert.equal(await check(), true);
  client.block = 106n;
  assert.equal(await check(), false);
});

test('a notification that a slower node reports late is still found', async () => {
  const client = chain(100n);
  const check = createNotificationWatcher({ client, profile: PROFILE });
  await check();
  client.block = 104n;
  assert.equal(await check(), false);
  client.logs.push(log(103n, '0xlate'));
  client.block = 105n;
  assert.equal(await check(), true);
});

test('a failed check is repeated over the same blocks, and a long sleep stays bounded', async () => {
  const client = chain(100n);
  const check = createNotificationWatcher({ client, profile: PROFILE });
  await check();
  const read = client.getLogs;
  client.block = 110n;
  client.logs.push(log(102n, '0xoffline'));
  client.getLogs = async () => { throw new Error('offline'); };
  await assert.rejects(check());
  client.getLogs = read;
  client.block = 120n;
  assert.equal(await check(), true);
  client.block = 1_000_000n;
  await check();
  const { fromBlock, toBlock } = client.asked.at(-1);
  assert.equal(toBlock - fromBlock, 2000n);
});

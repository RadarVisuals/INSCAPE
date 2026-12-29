import { blockCid } from '../../src/publication/domain/blockCid.js';

// IPFS in memory: a file is found under the address of its own bytes.
export function createIpfs() {
  const files = new Map();
  return {
    add(bytes, type) {
      const cid = blockCid(new Uint8Array(bytes));
      files.set(cid, { bytes: Buffer.from(bytes), type });
      return cid;
    },
    read: cid => files.get(cid) || null,
  };
}

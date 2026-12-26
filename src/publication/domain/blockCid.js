import { sha256 } from 'viem';

const BLOCK_BYTES = 256 * 1024;
const BASE32 = 'abcdefghijklmnopqrstuvwxyz234567';

// The address IPFS gives a file that fits in one block. A larger file has none
// that can be told in advance.
export function blockCid(bytes) {
  if (bytes.length > BLOCK_BYTES) return null;
  let bits = 0, buffer = 0, cid = 'b';
  for (const byte of [0x01, 0x55, 0x12, 0x20, ...sha256(bytes, 'bytes')]) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) { bits -= 5; cid += BASE32[(buffer >> bits) & 31]; }
    buffer &= (1 << bits) - 1;
  }
  return bits ? cid + BASE32[(buffer << (5 - bits)) & 31] : cid;
}


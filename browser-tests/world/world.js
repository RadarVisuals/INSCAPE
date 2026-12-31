import { encodeDataSourceWithHash } from '@erc725/erc725.js';
import lsp3 from '@erc725/erc725.js/schemas/LSP3ProfileMetadata.json' with { type: 'json' };
import { decodeFunctionResult, encodeFunctionData, keccak256 } from 'viem';
import { createPinProfileDocumentHandler } from '../../netlify/functions/pin-profile-document.mjs';
import { createProfileSignatureVerifier } from '../../netlify/lib/publicationUploadAuth.mjs';
import { memoryQuotaStore, uploadTestPolicy } from '../../scripts/fixtures/publicationUpload.mjs';
import { createChain } from './chain.js';
import { createIndexer } from './indexer.js';
import { createIpfs } from './ipfs.js';
import { plainPicture } from './picture.js';
import { CONTROLLER_ADDRESS, createWallet } from './wallet.js';

export const MAKER = Object.freeze({ address: `0x${'a1'.repeat(20)}`, name: 'Test Maker' });
export const WORKS = Object.freeze([
  { name: 'Red Square', address: `0x${'b1'.repeat(20)}`, colour: [220, 30, 40], width: 600, height: 600 },
  { name: 'Green Wide', address: `0x${'b2'.repeat(20)}`, colour: [20, 170, 80], width: 900, height: 600 },
  { name: 'Blue Tall', address: `0x${'b3'.repeat(20)}`, colour: [30, 70, 220], width: 600, height: 900 },
]);

const LSP3_PROFILE_KEY = lsp3.find(entry => entry.name === 'LSP3Profile').key;

function profileMetadata(ipfs) {
  const bytes = Buffer.from(JSON.stringify({ LSP3Profile: {
    name: MAKER.name, description: 'Makes plain pictures.', tags: [], links: [], profileImage: [], backgroundImage: [],
  } }));
  const uri = `ipfs://${ipfs.add(bytes, 'application/json')}`;
  return encodeDataSourceWithHash({ method: 'keccak256(bytes)', data: keccak256(bytes) }, uri);
}

// Our own upload function as it is, with only Pinata and the network behind it replaced.
function createUploadService({ ipfs, chain }) {
  const readContract = async ({ address, abi, functionName, args }) => {
    const answer = await chain.answer({ id: 1, method: 'eth_call',
      params: [{ to: address, data: encodeFunctionData({ abi, functionName, args }) }] });
    if (answer.error) throw new Error(answer.error.message);
    return decodeFunctionResult({ abi, functionName, data: answer.result });
  };
  const store = memoryQuotaStore();
  return createPinProfileDocumentHandler({
    getJwt: () => 'test-only',
    getPolicy: () => uploadTestPolicy(),
    getQuotaStore: () => store,
    verifySignature: createProfileSignatureVerifier({ client: { getChainId: async () => 42, readContract } }),
    fetchImpl: async (url, { body }) => {
      const file = body.get('file');
      const cid = ipfs.add(Buffer.from(await file.arrayBuffer()), 'application/json');
      return Response.json({ data: { cid } });
    },
  });
}

// Everything around Inscape that is not Inscape: LUKSO, the indexer, IPFS and
// a wallet. Nothing in it reaches the internet, so nothing is ever published.
export function createWorld() {
  const ipfs = createIpfs();
  const chain = createChain();
  const indexer = createIndexer();
  chain.addProfile({ address: MAKER.address, controller: CONTROLLER_ADDRESS,
    data: { [LSP3_PROFILE_KEY]: profileMetadata(ipfs) } });
  for (const { colour, width, height, ...work } of WORKS) {
    const cid = ipfs.add(plainPicture(width, height, colour), 'image/png');
    indexer.addWork({ ...work, width, height, cid, holder: MAKER.address, maker: MAKER.name });
  }
  // What any page asked of its wallet, to see that nothing was signed or sent unasked.
  const walletAsked = [];
  return { ipfs, chain, indexer, walletAsked, uploads: createUploadService({ ipfs, chain }),
    // Every browser has its own extension, which knows Inscape only after signing in there.
    newWallet: () => createWallet({ address: MAKER.address, chain, asked: walletAsked }) };
}

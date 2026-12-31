import { BaseError, getAddress, hexToString } from 'viem';
import { decodeStoredAddress, elementKey } from './lspMetadataDecoding.js';

const NAME_KEY = '0xdeba1e292f8ba88238e10ab3c7f88bd4be4fac56cad5194b6ecceaf653468af1';
export const CREATORS_KEY = '0x114bd03b3a46d48759680d81ebb2b414fda7d030a7105a851867accf1c2352e7';
const MOST_CREATORS = 32;
const ABI = [
  { type: 'function', name: 'getData', stateMutability: 'view',
    inputs: [{ name: 'dataKey', type: 'bytes32' }], outputs: [{ name: 'dataValue', type: 'bytes' }] },
  { type: 'function', name: 'getDataForTokenId', stateMutability: 'view',
    inputs: [{ name: 'tokenId', type: 'bytes32' }, { name: 'dataKey', type: 'bytes32' }],
    outputs: [{ name: 'dataValue', type: 'bytes' }] },
];
const NO_ANSWER = ['ContractFunctionRevertedError', 'ContractFunctionZeroDataError'];

// A contract that holds no such data says so. Any other failure tells nothing.
const saysNothing = error => error instanceof BaseError && Boolean(error.walk(cause => NO_ANSWER.includes(cause.name)));

function creatorCount(value) {
  if (!value || value === '0x' || value.length > 66) return 0;
  return Number(BigInt(value) > BigInt(MOST_CREATORS) ? MOST_CREATORS : BigInt(value));
}

function storedText(value) {
  try { return hexToString(value).trim() || null; } catch { return null; }
}

// Who made a work and what its contract is called, straight from the contract.
// A token that names its own creators goes before its collection.
export async function readWorkCredits(client, { contractAddress, tokenId = null }) {
  const address = getAddress(contractAddress);
  const read = async (functionName, args) => {
    try { return await client.readContract({ address, abi: ABI, functionName, args }); }
    catch (error) { if (saysNothing(error)) return '0x'; throw error; }
  };
  const readCreators = async readKey => {
    const count = creatorCount(await readKey(CREATORS_KEY));
    const values = await Promise.all(Array.from({ length: count }, (_, index) => readKey(elementKey(CREATORS_KEY, index))));
    return [...new Set(values.map(decodeStoredAddress).filter(Boolean))];
  };
  const [name, ofContract, ofToken] = await Promise.all([
    read('getData', [NAME_KEY]),
    readCreators(key => read('getData', [key])),
    tokenId ? readCreators(key => read('getDataForTokenId', [tokenId, key])) : [],
  ]);
  const scope = ofToken.length ? 'tokenId' : 'contract';
  return { contractName: storedText(name),
    creators: (ofToken.length ? ofToken : ofContract).map(creator => ({ address: creator, name: null, source: 'LSP4Creators[]', scope })) };
}

const PACKAGE_FILE = '/node_modules/@erc725/erc725.js/build/index.mjs';
const FULL_CLIENT = 'import { createPublicClient, http, isAddress as isAddress4 } from "viem";';
const PLAIN_CLIENT = 'import { createClient as createPublicClient, http, isAddress as isAddress4 } from "viem";';

// erc725.js makes a client with every public action of viem, and then only calls
// its `request`. A plain client has that too, without the rest of the download.
export function usePlainClient(code) {
  if (code.split('createPublicClient').length !== 3 || !code.includes(FULL_CLIENT)) {
    throw new Error('Review how the installed @erc725/erc725.js reads the chain: its client is not the expected one');
  }
  return code.replace(FULL_CLIENT, PLAIN_CLIENT);
}

export function erc725ChainClientPlugin() {
  return {
    name: 'inscape-erc725-chain-client', apply: 'build', enforce: 'pre',
    transform(code, id) {
      if (!id.replaceAll('\\', '/').endsWith(PACKAGE_FILE)) return null;
      return { code: usePlainClient(code), map: null };
    },
  };
}

import { hexToString } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';

// Anyone can know this key. It belongs to nobody and never holds anything.
const CONTROLLER = privateKeyToAccount(`0x${'1'.repeat(64)}`);
export const CONTROLLER_ADDRESS = CONTROLLER.address;

// The Universal Profile extension: it answers in Node, and says yes to everything.
export function createWallet({ address, chain }) {
  const asked = [];
  let connected = false;
  const methods = {
    eth_requestAccounts: () => {
      connected = true;
      return [address];
    },
    eth_accounts: () => (connected ? [address] : []),
    eth_chainId: () => '0x2a',
    wallet_switchEthereumChain: () => null,
    wallet_requestPermissions: () => [{ parentCapability: 'eth_accounts' }],
    wallet_getPermissions: () => [{ parentCapability: 'eth_accounts' }],
    wallet_revokePermissions: () => {
      connected = false;
      return null;
    },
    personal_sign: ([message]) => CONTROLLER.signMessage({ message: hexToString(message) }),
    eth_sendTransaction: ([transaction]) => chain.send(transaction),
  };
  return {
    // What the page asked, to see that nothing was signed or sent unasked.
    asked,
    async request({ method, params = [] }) {
      asked.push(method);
      if (!methods[method]) return { error: { code: 4200, message: `${method} is not supported` } };
      try {
        return { result: await methods[method](params) };
      } catch (error) {
        return { error: { code: -32000, message: error.message } };
      }
    },
  };
}

// Runs in the page, before Inscape: announces the extension the way a real one does.
export function announceExtension() {
  const listeners = new Map();
  const listen = (event, listener) => {
    listeners.set(event, [...(listeners.get(event) || []), listener]);
  };
  const forget = (event, listener) => {
    listeners.set(event, (listeners.get(event) || []).filter(known => known !== listener));
  };
  const provider = {
    async request(request) {
      const { result, error } = await window.askTestWallet(request);
      if (error) throw Object.assign(new Error(error.message), { code: error.code });
      return result;
    },
    on: listen,
    removeListener: forget,
  };
  const info = {
    uuid: '11111111-1111-4111-8111-111111111111', name: 'Universal Profiles',
    rdns: 'cloud.universalprofile', icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>',
  };
  window.lukso = provider;
  const announce = () => window.dispatchEvent(new CustomEvent('eip6963:announceProvider', {
    detail: Object.freeze({ info, provider }),
  }));
  window.addEventListener('eip6963:requestProvider', announce);
  announce();
}

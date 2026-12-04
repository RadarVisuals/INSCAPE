import { normalizeProfileAddress } from '../../library/config.js';
import { INSCAPE_PROFILE_DOCUMENT_VERSION } from '../domain/constants.js';
import {
  luksoPublishedProfileRepository,
  PUBLISHED_PROFILE_STATUS,
} from '../storage/luksoPublishedProfileRepository.js';

const loadingState = address => ({
  status: PUBLISHED_PROFILE_STATUS.LOADING,
  address,
  document: null,
  errorCode: null,
  busy: true,
});

export class PublishedProfileResolutionStore {
  constructor({ repository = luksoPublishedProfileRepository } = {}) {
    this.repository = repository;
    this.entries = new Map();
    this.lastValid = new Map();
    this.listeners = new Map();
    this.generations = new Map();
    this.active = new Map();
  }
  get(address) {
    const key = normalizeProfileAddress(address);
    if (!key) return null;
    if (!this.entries.has(key)) this.entries.set(key, loadingState(key));
    return this.entries.get(key);
  }
  subscribe(address, listener) {
    const key = normalizeProfileAddress(address);
    if (!key) return () => {};
    const listeners = this.listeners.get(key) || new Set();
    listeners.add(listener);
    this.listeners.set(key, listeners);
    return () => {
      listeners.delete(listener);
      if (!listeners.size) this.listeners.delete(key);
    };
  }
  emit(key) {
    this.listeners.get(key)?.forEach(listener => listener());
  }
  resolve(address) {
    const key = normalizeProfileAddress(address);
    if (!key) throw new TypeError('A valid Universal Profile address is required');
    const active = this.active.get(key);
    if (active && !active.controller.signal.aborted) return active.promise;
    const controller = new AbortController();
    const generation = (this.generations.get(key) || 0) + 1;
    this.generations.set(key, generation);
    const previous = this.entries.get(key);
    const priorDocument =
      this.lastValid.get(key) ||
      (previous &&
      [PUBLISHED_PROFILE_STATUS.RESOLVED, PUBLISHED_PROFILE_STATUS.STALE].includes(previous.status)
        ? previous.document
        : null);
    this.entries.set(
      key,
      priorDocument
        ? {
            status: PUBLISHED_PROFILE_STATUS.STALE,
            address: key,
            document: priorDocument,
            errorCode: null,
            busy: true,
          }
        : loadingState(key)
    );
    this.emit(key);
    const promise = (async () => {
      try {
        const result = await this.repository.resolve(key, { signal: controller.signal });
        if (controller.signal.aborted || generation !== this.generations.get(key)) return this.get(key);
        const next = { ...result, errorCode: result.errorCode || null, busy: false };
        if (next.status === PUBLISHED_PROFILE_STATUS.RESOLVED) this.lastValid.set(key, next.document);
        else if (
          [PUBLISHED_PROFILE_STATUS.INVALID, PUBLISHED_PROFILE_STATUS.UNAVAILABLE].includes(next.status)
        )
          this.lastValid.delete(key);
        this.entries.set(key, next);
        this.emit(key);
        return next;
      } catch (error) {
        if (
          error?.name === 'AbortError' ||
          controller.signal.aborted ||
          generation !== this.generations.get(key)
        )
          return this.get(key);
        const next = priorDocument
          ? {
              status: PUBLISHED_PROFILE_STATUS.STALE,
              address: key,
              document: priorDocument,
              errorCode: error?.code || 'NETWORK_ERROR',
              busy: false,
            }
          : {
              status: PUBLISHED_PROFILE_STATUS.ERROR,
              address: key,
              document: null,
              errorCode: error?.code || 'NETWORK_ERROR',
              busy: false,
            };
        this.entries.set(key, next);
        this.emit(key);
        return next;
      } finally {
        if (this.active.get(key)?.generation === generation) this.active.delete(key);
      }
    })();
    this.active.set(key, { controller, generation, promise });
    return promise;
  }
  acceptConfirmed(address, result) {
    const key = normalizeProfileAddress(address);
    if (
      !key ||
      result?.status !== PUBLISHED_PROFILE_STATUS.RESOLVED ||
      normalizeProfileAddress(result.address) !== key ||
      result.document?.version !== INSCAPE_PROFILE_DOCUMENT_VERSION ||
      normalizeProfileAddress(result.document.profile?.address) !== key ||
      !/^0x[0-9a-f]{64}$/iu.test(result.transactionHash || '')
    )
      return false;
    // The publisher supplies the resolver's schema-validated readback after
    // matching its canonical hash to the submitted artifact. Keep a detached
    // copy and discard any read that started before the receipt.
    const document = structuredClone(result.document);
    this.cancel(key);
    this.lastValid.set(key, document);
    this.entries.set(key, {
      status: result.status,
      address: key,
      document,
      pointer: result.pointer,
      busy: false,
      errorCode: null,
    });
    this.emit(key);
    return true;
  }
  cancel(address) {
    const key = normalizeProfileAddress(address);
    const active = this.active.get(key);
    if (!active) return;
    active.controller.abort();
    this.active.delete(key);
    this.generations.set(key, active.generation + 1);
  }
  clear() {
    for (const active of this.active.values()) active.controller.abort();
    this.active.clear();
    this.generations.clear();
    this.entries.clear();
    this.lastValid.clear();
  }
}

export const publishedProfileResolutionStore = new PublishedProfileResolutionStore();

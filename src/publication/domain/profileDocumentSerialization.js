import { keccak256 } from 'viem';
import { assertValidProfileDocument } from './profileDocumentValidation.js';
import { canonicalProfileFile } from './profileDocumentFormat.js';

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalize(value[key])]));
}

// The exact bytes of the published file (inscape.profile, see profileDocumentFormat.js).
export function canonicalSerializeProfileDocument(document) {
  return JSON.stringify(canonicalProfileFile(assertValidProfileDocument(document)));
}

export function formatProfileDocumentJson(document) {
  return JSON.stringify(canonicalProfileFile(assertValidProfileDocument(document)), null, 2);
}

export function profileDocumentHashInput(document) {
  return new TextEncoder().encode(canonicalSerializeProfileDocument(document));
}

export function isCanonicalProfileDocumentBytes(document, bytes) {
  if (!(bytes instanceof Uint8Array)) return false;
  const canonicalBytes = profileDocumentHashInput(document);
  if (canonicalBytes.byteLength !== bytes.byteLength) return false;
  return canonicalBytes.every((byte, index) => byte === bytes[index]);
}

export function profileDocumentCanonicalHash(document) {
  return keccak256(profileDocumentHashInput(document));
}

export function profileDocumentContentFingerprint(document) {
  const value = assertValidProfileDocument(document);
  const { revision: _revision, createdAt: _createdAt, exportedAt: _exportedAt, ...content } = value;
  return JSON.stringify(canonicalize(content));
}

export function profileDocumentReconciliationFingerprint(document) {
  const value = structuredClone(assertValidProfileDocument(document));
  value.profile.cachedIdentity = { address: value.profile.address };
  const { revision: _revision, createdAt: _createdAt, exportedAt: _exportedAt, ...content } = value;
  return JSON.stringify(canonicalize(content));
}

export function createProfileDocumentFilename(document) {
  const value = assertValidProfileDocument(document);
  const name = value.profile.cachedIdentity.name || 'profile';
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/gu, '-').replace(/^-|-$/gu, '').slice(0, 40)
    || value.profile.address.slice(2, 10);
  return `inscape-${slug}-profile.json`;
}

import { authenticContent as authentic } from './contentVerification.js';

export const ONCHAIN_DATA_URI_LIMITS = Object.freeze({
  jsonBytes: 384 * 1024,
  svgBytes: 288 * 1024,
  svgUriCharacters: 384 * 1024,
});

const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u;
const SVG_FORBIDDEN_MARKUP = /<!DOCTYPE|<!ENTITY|<script\b|<foreignObject\b|<iframe\b|<object\b|<embed\b|<audio\b|<video\b/iu;
const SVG_EVENT_HANDLER = /\son[a-z][a-z0-9_-]*\s*=/iu;
const SVG_EXTERNAL_REFERENCE = /(?:href|src)\s*=\s*["']\s*(?:https?:|\/\/|data:|javascript:)/iu;
const SVG_EXTERNAL_CSS = /(?:@import|url\s*\(\s*["']?\s*(?:https?:|\/\/|data:|javascript:))/iu;

function decodeBase64(value, maximumBytes) {
  if (!value || value.length % 4 !== 0 || !BASE64.test(value)) return null;
  const expectedBytes = value.length / 4 * 3
    - (value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0);
  if (expectedBytes <= 0 || expectedBytes > maximumBytes) return null;
  try {
    const binary = globalThis.atob(value);
    if (binary.length !== expectedBytes) return null;
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  } catch {
    return null;
  }
}

function decodeUtf8(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { return null; }
}

export function decodeVerifiedOnchainJsonDataUri(value, verification) {
  if (typeof value !== 'string' || value.length > ONCHAIN_DATA_URI_LIMITS.jsonBytes * 3) return null;
  const match = /^data:application\/json(?:;charset=utf-8)?,(.*)$/isu.exec(value);
  if (!match) return null;
  try {
    const json = decodeURIComponent(match[1]);
    const bytes = new TextEncoder().encode(json);
    if (bytes.byteLength === 0 || bytes.byteLength > ONCHAIN_DATA_URI_LIMITS.jsonBytes
      || !authentic(bytes, verification)) return null;
    const document = JSON.parse(json);
    return document && typeof document === 'object' && !Array.isArray(document) ? document : null;
  } catch {
    return null;
  }
}

// Generative on-chain works (Burnt Pix, for example) carry SVG data URIs of a
// few hundred kilobytes. The Library checks the same URI on every render, from
// several places; decoding and scanning it each time froze the page for
// seconds. The unverified check depends only on the string, so remember it.
const UNVERIFIED_CHECKS_KEPT = 256;
const unverifiedChecks = new Map();

export function inspectOnchainSvgDataUri(value, verification = null) {
  if (verification) return inspectSvgDataUri(value, verification);
  if (typeof value !== 'string') return null;
  if (unverifiedChecks.has(value)) {
    const known = unverifiedChecks.get(value);
    unverifiedChecks.delete(value);
    unverifiedChecks.set(value, known);
    return known;
  }
  const result = inspectSvgDataUri(value, null);
  unverifiedChecks.set(value, result);
  if (unverifiedChecks.size > UNVERIFIED_CHECKS_KEPT) unverifiedChecks.delete(unverifiedChecks.keys().next().value);
  return result;
}

function inspectSvgDataUri(value, verification) {
  if (typeof value !== 'string' || value.length > ONCHAIN_DATA_URI_LIMITS.svgUriCharacters) return null;
  const match = /^data:image\/svg\+xml;base64,([A-Za-z0-9+/=]+)$/u.exec(value);
  if (!match) return null;
  const bytes = decodeBase64(match[1], ONCHAIN_DATA_URI_LIMITS.svgBytes);
  if (!bytes || verification && !authentic(bytes, verification)) return null;
  const svg = decodeUtf8(bytes);
  if (!svg || !/^\s*<svg\b/iu.test(svg)
    || !/\sxmlns\s*=\s*["']http:\/\/www\.w3\.org\/2000\/svg["']/iu.test(svg)
    || SVG_FORBIDDEN_MARKUP.test(svg)
    || SVG_EVENT_HANDLER.test(svg)
    || SVG_EXTERNAL_REFERENCE.test(svg)
    || SVG_EXTERNAL_CSS.test(svg)) return null;
  return { bytes, svg, url: value };
}

export function resolveVerifiedOnchainSvgDataUri(value, verification) {
  return verification ? inspectOnchainSvgDataUri(value, verification)?.url || null : null;
}

// Checking a large on-chain SVG means decoding and scanning megabytes, and the
// Library asks about the same few works on every redraw: remember the answers.
const safeAnswers = new Map();
export function isSafeOnchainSvgDataUri(value) {
  if (safeAnswers.has(value)) return safeAnswers.get(value);
  const safe = Boolean(inspectOnchainSvgDataUri(value));
  safeAnswers.set(value, safe);
  if (safeAnswers.size > 256) safeAnswers.delete(safeAnswers.keys().next().value);
  return safe;
}

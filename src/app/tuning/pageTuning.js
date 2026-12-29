import { useSyncExternalStore } from 'react';

// Live settings for trying the Gallery's page transition and the depth of bento
// tiles. An experiment: a floating panel changes them (see PageTuningPanel).
export const PAGE_TUNING_KEY = 'inscape.pageTuning';

export const PAGE_TUNING_FIELDS = {
  mode: { options: ['box', 'slide', 'fade'], initial: 'box' },
  duration: { min: 400, max: 2000, step: 10, initial: 800 },
  depth: { min: 0.35, max: 0.9, step: 0.01, initial: 0.58 },
  boxVisibility: { options: ['during', 'always', 'never'], initial: 'during' },
  tileDepth: { options: ['flat', 'raised', 'sunken'], initial: 'flat' },
  tileStrength: { min: 0.3, max: 1.6, step: 0.05, initial: 1 },
};

export const DEFAULT_PAGE_TUNING = Object.freeze(Object.fromEntries(
  Object.entries(PAGE_TUNING_FIELDS).map(([key, field]) => [key, field.initial])));

// Anything unknown or out of range falls back to the nearest allowed value.
export function normalizePageTuning(value) {
  const source = value && typeof value === 'object' ? value : {};
  return Object.fromEntries(Object.entries(PAGE_TUNING_FIELDS).map(([key, field]) => {
    const raw = source[key];
    if (field.options) return [key, field.options.includes(raw) ? raw : field.initial];
    const number = Number(raw);
    return [key, raw === null || raw === undefined || raw === '' || !Number.isFinite(number)
      ? field.initial : Math.min(field.max, Math.max(field.min, number))];
  }));
}

function storage() {
  try { return globalThis.localStorage || null; } catch { return null; }
}

function read() {
  try { return normalizePageTuning(JSON.parse(storage()?.getItem(PAGE_TUNING_KEY) || 'null')); }
  catch { return { ...DEFAULT_PAGE_TUNING }; }
}

let state = read();
const listeners = new Set();

// Tile depth is drawn by CSS from two values on the document root.
function applyToDocument(tuning) {
  const root = globalThis.document?.documentElement;
  if (!root) return;
  if (tuning.tileDepth === 'flat') delete root.dataset.tileDepth;
  else root.dataset.tileDepth = tuning.tileDepth;
  root.style.setProperty('--tile-k', String(tuning.tileStrength));
}
applyToDocument(state);

export function getPageTuning() { return state; }

export function setPageTuning(patch) {
  state = normalizePageTuning({ ...state, ...patch });
  try { storage()?.setItem(PAGE_TUNING_KEY, JSON.stringify(state)); } catch { /* private mode */ }
  applyToDocument(state);
  listeners.forEach(listener => listener());
}

export function resetPageTuning() { setPageTuning(DEFAULT_PAGE_TUNING); }

export function subscribePageTuning(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function usePageTuning() {
  return useSyncExternalStore(subscribePageTuning, getPageTuning, getPageTuning);
}

// The panel is for development, or for anyone who opens a page with ?tune.
export function pageTuningEnabled() {
  if (import.meta.env?.DEV) return true;
  try { return new URLSearchParams(globalThis.location?.search || '').has('tune'); } catch { return false; }
}

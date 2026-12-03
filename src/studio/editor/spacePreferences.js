import {
  SYSTEM_WORKFLOW_GUIDE_MODES,
} from '../saving/domain/studioDraft.js';
import { createLocalPreferencesStore } from './localPreferencesStore.js';

export const DEFAULT_SPACE_PREFERENCES = Object.freeze({
  chromeNoise: true,
  compositionLocked: false,
  canvasColor: null,
  gridColor: null,
  gridSpacing: 24,
  gridMode: 'LINES',
  shortcutSnap: true,
  edgeSnap: true,
  moduleGap: 0,
  galleryCardSize: 2,
});

export const spacePreferencesStorageKey = (profileAddress) =>
  `inscape:space:preferences:${String(profileAddress || 'anonymous').toLowerCase()}`;

export const spaceGridColorPreview = mode => mode === 'light' ? '#bab8b0' : '#3d3d3c';

const validHexColor = (value) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

export function normalizeSpacePreferences(value) {
  const source = value && typeof value === 'object' ? value : {};
  return Object.freeze({
    galleryCardSize: [1, 2, 3].includes(source.galleryCardSize) ? source.galleryCardSize : 2,
    edgeSnap: typeof source.edgeSnap === 'boolean' ? source.edgeSnap : true,
    moduleGap: Number.isFinite(source.moduleGap) && source.moduleGap >= 0 && source.moduleGap <= 128 ? source.moduleGap : 0,
    chromeNoise: typeof source.chromeNoise === 'boolean' ? source.chromeNoise : true,
    compositionLocked: typeof source.compositionLocked === 'boolean' ? source.compositionLocked : false,
    gridSpacing: Number.isFinite(source.gridSpacing) && source.gridSpacing >= 8 && source.gridSpacing <= 512 ? source.gridSpacing : 24,
    canvasColor: validHexColor(source.canvasColor) ? source.canvasColor.toLowerCase() : null,
    gridColor: validHexColor(source.gridColor) ? source.gridColor.toLowerCase() : null,
    gridMode: SYSTEM_WORKFLOW_GUIDE_MODES.includes(source.gridMode) ? source.gridMode : DEFAULT_SPACE_PREFERENCES.gridMode,
    shortcutSnap: typeof source.shortcutSnap === 'boolean' ? source.shortcutSnap : DEFAULT_SPACE_PREFERENCES.shortcutSnap,
  });
}

export function loadSpacePreferences(profileAddress, storage = globalThis.localStorage, fresh = false) {
  const stored = storage.getItem(spacePreferencesStorageKey(profileAddress));
  return stored === null ? normalizeSpacePreferences(fresh ? { gridMode: 'NONE' } : null)
    : decodeSpacePreferences(stored);
}

export function saveSpacePreferences(profileAddress, preferences, storage = globalThis.localStorage) {
  const normalized = normalizeSpacePreferences(preferences);
  storage.setItem(spacePreferencesStorageKey(profileAddress), JSON.stringify(normalized));
  return normalized;
}

function decodeSpacePreferences(serialized) {
  const value = JSON.parse(serialized);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Invalid preferences');
  return normalizeSpacePreferences(value);
}

export function createSpacePreferencesStore({ profile, storage, fresh, canSave }) {
  const record = createLocalPreferencesStore({
    key: spacePreferencesStorageKey(profile), storage, canSave, delay: 0,
    label: 'Space', initializeMissing: true,
    initial: normalizeSpacePreferences(fresh ? { gridMode: 'NONE' } : null),
    decode: serialized => decodeSpacePreferences(serialized),
  });
  return { ...record, update: change => record.update(current =>
    normalizeSpacePreferences(typeof change === 'function' ? change(current) : change)) };
}

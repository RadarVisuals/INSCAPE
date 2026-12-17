import { normalizeProfileAddress } from '../config.js';
import { createStableAssetId } from '../domain/normalizeProfileAsset.js';

const CACHE_VERSION = 2;
const CACHE_KEY_PREFIX = 'inscape.library-assets.v2:';
// Works a profile created, so they also show at once after a reload.
const CREATIONS_KEY_PREFIX = 'inscape.library-creations.v1:';
const MAX_CACHE_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_CACHED_ASSETS = 1000;

export function libraryAssetCacheKey(profileAddress, prefix = CACHE_KEY_PREFIX) {
  const profile = normalizeProfileAddress(profileAddress);
  if (!profile) throw new TypeError('A valid profile address is required');
  return `${prefix}${profile}`;
}

function normalizeCachedAsset(asset, profileAddress, owned = true) {
  const contractAddress = normalizeProfileAddress(asset?.contractAddress);
  const ownerAddress = normalizeProfileAddress(asset?.ownerAddress);
  if (!contractAddress || owned && ownerAddress !== profileAddress || !asset?.fieldProvenance
    || typeof asset.fieldProvenance !== 'object' || Array.isArray(asset.fieldProvenance)) return null;
  let id;
  try { id = createStableAssetId({ chainId: asset?.chainId, contractAddress, tokenId: asset?.tokenId }); }
  catch { return null; }
  if (id !== asset?.id || typeof asset?.imageUrl !== 'string' || !/^https?:\/\//u.test(asset.imageUrl)) return null;
  return owned ? { ...asset, id, contractAddress, ownerAddress } : { ...asset, id, contractAddress };
}

export function loadLibraryAssetCache(storage, profileAddress, now = Date.now(), { prefix = CACHE_KEY_PREFIX, owned = true } = {}) {
  const profile = normalizeProfileAddress(profileAddress);
  if (!storage?.getItem || !profile) return [];
  try {
    const cached = JSON.parse(storage.getItem(libraryAssetCacheKey(profile, prefix)) || 'null');
    if (cached?.version !== CACHE_VERSION || cached.profileAddress !== profile
      || !Number.isFinite(cached.updatedAt) || now - cached.updatedAt > MAX_CACHE_AGE_MS
      || !Array.isArray(cached.assets)) return [];
    return cached.assets.slice(0, MAX_CACHED_ASSETS).map((asset) => normalizeCachedAsset(asset, profile, owned)).filter(Boolean);
  } catch { return []; }
}

export function saveLibraryAssetCache(storage, profileAddress, assets, now = Date.now(), { prefix = CACHE_KEY_PREFIX, owned = true } = {}) {
  const profile = normalizeProfileAddress(profileAddress);
  if (!storage?.setItem || !profile) return false;
  try {
    const normalized = (Array.isArray(assets) ? assets : []).slice(0, MAX_CACHED_ASSETS)
      .map((asset) => normalizeCachedAsset(asset, profile, owned)).filter(Boolean);
    storage.setItem(libraryAssetCacheKey(profile, prefix), JSON.stringify({ version: CACHE_VERSION,
      profileAddress: profile, updatedAt: now, assets: normalized }));
    return true;
  } catch { return false; }
}

const creations = { prefix: CREATIONS_KEY_PREFIX, owned: false };
export const loadCreationsCache = (storage, profileAddress, now = Date.now()) =>
  loadLibraryAssetCache(storage, profileAddress, now, creations);
export const saveCreationsCache = (storage, profileAddress, assets, now = Date.now()) =>
  saveLibraryAssetCache(storage, profileAddress, assets, now, creations);

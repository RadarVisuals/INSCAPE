import { refreshLibraryTokenMetadata } from './refreshLibraryTokenMetadata.js';

const fields = ['name', 'description', 'imageUrl', 'thumbnailUrl', 'originalImageUrl',
  'imageWidth', 'imageHeight', 'mediaFileType', 'imageGroups', 'attributes', 'metadataStatus', 'rawMetadata'];
export function mergeAssetMetadata(assets, updates) {
  const byId = new Map(updates.map(asset => [asset.id, asset]));
  return assets.map(asset => {
    const update = byId.get(asset.id);
    if (!update) return asset;
    return { ...asset, ...Object.fromEntries(fields.filter(key => key in update).map(key => [key, update[key]])),
      fieldProvenance: { ...asset.fieldProvenance, ...Object.fromEntries(['name', 'description', 'images', 'attributes']
        .filter(key => update.fieldProvenance?.[key]).map(key => [key, update.fieldProvenance[key]])) } };
  });
}

// Indexer discovery can finish after a direct token read, or run again when
// Library reopens. Keep that resolved media until another direct read replaces
// it; inventory membership, holding evidence and other indexed fields stay new.
export function retainResolvedTokenMedia(incoming, retained) {
  const direct = asset => asset?.fieldProvenance?.images?.scope === 'tokenId'
    && asset.fieldProvenance.images.source?.includes('(DIRECT LUKSO RPC)');
  const byId = new Map(retained.filter(direct).map(asset => [asset.id, asset]));
  return incoming.map(asset => {
    const known = byId.get(asset.id);
    if (!known || direct(asset)) return asset;
    return { ...asset, ...Object.fromEntries(['imageUrl', 'thumbnailUrl', 'originalImageUrl',
      'imageWidth', 'imageHeight', 'mediaFileType', 'imageGroups'].filter(key => key in known).map(key => [key, known[key]])),
      fieldProvenance: { ...asset.fieldProvenance, images: known.fieldProvenance.images },
      rawMetadata: { ...asset.rawMetadata, originalImageUrl: known.originalImageUrl } };
  });
}

// One demand list across Owned, Created and collection records. Selected IDs go
// first. Only a small active batch and the current visible cards can be fetched.
export function createLibraryMetadataDemand({ onBatch, onError = () => {}, refresh = refreshLibraryTokenMetadata }) {
  let desired = [], running = false, controller = null, generation = 0;
  // Each token is read once per visit; reading it again every minute kept the
  // Library loading and redrawing for as long as it stayed open.
  const checked = new Set();
  async function pump() {
    if (running) return;
    running = true;
    const run = generation;
    try {
      for (;;) {
        const assets = desired.filter(asset => !checked.has(asset.id)).slice(0, 4);
        if (!assets.length || run !== generation) break;
        controller = new AbortController();
        const signal = controller.signal;
        const active = controller;
        // Works that already show a picture stay as they are; nobody misses anything.
        const report = () => {
          if (assets.some(asset => !asset.imageUrl)) onError('Some works could not be loaded in full. Retry to look for them again.');
        };
        let abort;
        const timer = setTimeout(() => active.abort(), 15000);
        try {
          await Promise.race([(async () => {
            for await (const batch of refresh(assets, { signal })) {
              if (signal.aborted || run !== generation) return;
              onBatch(batch.assets);
              if (batch.failures) report();
            }
          })(), new Promise((_, reject) => {
            abort = () => reject(signal.reason);
            signal.addEventListener('abort', abort, { once: true });
          })]);
        } catch { if (run === generation) report(); }
        finally { clearTimeout(timer); signal.removeEventListener('abort', abort); }
        if (run !== generation) break;
        for (const asset of assets) checked.add(asset.id);
      }
    } finally { running = false; controller = null; if (run !== generation && desired.length) void pump(); }
  }
  return {
    set(assets) {
      desired = [...new Map(assets.filter(asset => asset?.standard === 'LSP8' && asset.tokenId).map(asset => [asset.id, asset])).values()];
      void pump();
    },
    cancel() { desired = []; generation++; checked.clear(); controller?.abort(); },
    retry() { checked.clear(); void pump(); },
  };
}

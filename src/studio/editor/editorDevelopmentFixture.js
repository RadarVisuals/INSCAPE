import { buildProfileDocumentAsset } from '../../publication/domain/profileDocumentAsset.js';
import { createDefaultCanvasLayout } from '../../publication/domain/canvasLayout.js';
import { createEmptyStudioDraft } from '../saving/domain/studioDraft.js';
import { studioDraftKey } from '../saving/studioDraftStore.js';

export const STUDIO_REVIEW_PROFILE = '0x1111111111111111111111111111111111111111';

const REVISION = '226945490a3598b99ddb654f0b15c230348f866e';
const RAW_ROOT = `https://raw.githubusercontent.com/RadarVisuals/INSCAPE/${REVISION}/public`;

export const fixtureAsset = ({ token, name, source, width, height, collectionName = 'INSCAPE STUDIES', owned = false, created = false, attributes = [] }) => {
  const url = /^(?:https:|data:)/u.test(source) ? source : `${RAW_ROOT}${source}`;
  const contractAddress = `0x${String(token).repeat(40)}`;
  const tokenId = `0x0${token}`;
  const id = `42:${contractAddress}:${tokenId}`;
  return Object.freeze({
    id,
    stableAssetId: id,
    chainId: 42,
    contractAddress,
    tokenId,
    standard: 'LSP8',
    name,
    title: name,
    description: 'System Workflow parity review fixture',
    collectionName,
    collection: collectionName,
    imageUrl: url,
    thumbnailUrl: url,
    originalImageUrl: url,
    src: source,
    previewSrc: source,
    imageWidth: width,
    imageHeight: height,
    width,
    height,
    mediaType: 'image',
    placeable: true,
    owned,
    created,
    creators: [{ address: STUDIO_REVIEW_PROFILE, name: 'RADAR VISUALS' }],
    fieldProvenance: { creators: { source: 'LUKSO INDEXER / LSP4 CREATORS', scope: 'tokenId' } },
    attributes,
  });
};

// An on-chain pixel grid in the shape Burnt Pix writes: 64 by 64 squares, each
// a <use> of one rounded square. Made here, so the Studio can be tried with
// heavy SVG art and Burnt Pix traits without a wallet.
const hex = value => Math.round(Math.max(0, Math.min(255, value))).toString(16).padStart(2, '0');
function pixelGrid(seed) {
  const cells = [];
  for (let y = 1; y <= 64; y++) for (let x = 1; x <= 64; x++) {
    const wave = Math.sin(x / (5 + seed) + Math.cos(y / (7 - seed / 2)) * 2.2 + seed) * Math.cos((x - y) / 13);
    const glow = Math.max(0, wave) ** 1.6;
    // Like a lightly refined Burnt Pix, dark squares are left out.
    if (glow < 0.04) continue;
    const fill = `#${hex(40 + glow * (180 + seed * 20))}${hex(12 + glow * (40 * (seed % 2)))}${hex(30 + glow * (150 - seed * 25))}`;
    cells.push(`<use href="#p" x="${x * 16}" y="${y * 16}" fill="${fill}"/>`);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" version="1.1" viewBox="0 0 1025 1025"><rect x="0" y="0" width="1025" height="1025" rx="3" fill="#202020"/><rect id="p" x="-15" y="-15" width="15" height="15" rx="2"/>${cells.join('')}</svg>`;
  return `data:image/svg+xml;base64,${globalThis.btoa(svg)}`;
}
const burntPix = (token, seed, iterations, gas, fees, tips) => fixtureAsset({ token, name: `BURNT PIX ${seed}`,
  source: pixelGrid(seed), width: 768, height: 768, collectionName: 'BURNT PIX', owned: true,
  attributes: [{ key: 'Iterations', type: 'number', value: iterations }, { key: 'GasUsed', type: 'string', value: gas },
    { key: 'FeesBurnt', type: 'string', value: fees }, { key: 'TipsPaid', type: 'string', value: tips }] });

export const STUDIO_REVIEW_ASSETS = Object.freeze([
  fixtureAsset({ token: 1, name: 'ABYSSAL STUDY', source: '/assets/actors/abyssal_eye/full.webp', width: 2000, height: 2000, owned: true, created: true }),
  fixtureAsset({ token: 2, name: 'SKULL REAPER', source: '/assets/actors/skull_reaper/full.webp', width: 2000, height: 2000, owned: true, created: true }),
  fixtureAsset({ token: 3, name: 'MOUNTAIN SIGNAL I', source: '/assets/stage/mountains/mountain_01.webp', width: 2000, height: 2000, owned: true }),
  fixtureAsset({ token: 4, name: 'MOUNTAIN SIGNAL II', source: '/assets/stage/mountains/mountain_02.webp', width: 2000, height: 2000, owned: true }),
  fixtureAsset({ token: 5, name: 'DIGITAL MEMBRANE', source: '/assets/stage/patterns/digitalblob_top.webp', width: 2000, height: 2000, created: true }),
  fixtureAsset({ token: 6, name: 'ZEBRA FIELD', source: '/assets/stage/patterns/zebra_top.webp', width: 1024, height: 1024, created: true }),
  fixtureAsset({ token: 7, name: 'MOON PURPLE', source: '/assets/stage/backdrops/backdrop_moonpurple.webp', width: 4636, height: 2000, collectionName: 'CHROMATIC FIELDS', owned: true, created: true }),
  burntPix(8, 1, 420000, '5.07B', '515.00mLYX', '107.27µLYX'),
  burntPix(9, 2, 41493769, '498.21B', '50.66LYX', '10.55mLYX'),
  burntPix('a', 3, 2870, '34.61M', '3.52mLYX', '0.73µLYX'),
]);

export const STUDIO_REVIEW_CATEGORIES = Object.freeze([
  { id: 'portfolio', name: 'PORTFOLIO', public: true, assetIds: [STUDIO_REVIEW_ASSETS[0].id, STUDIO_REVIEW_ASSETS[1].id, STUDIO_REVIEW_ASSETS[6].id] },
  { id: 'field-notes', name: 'FIELD NOTES', public: false, assetIds: [STUDIO_REVIEW_ASSETS[2].id, STUDIO_REVIEW_ASSETS[3].id] },
]);

export const STUDIO_REVIEW_ACTIVITY = Object.freeze([
  { id: 'activity-1', type: 'ASSET_RECEIVED', title: 'ASSET RECEIVED', counterparty: 'SIGNAL ARCHIVE', timestamp: '2M', read: false },
  { id: 'activity-2', type: 'NEW_FOLLOWER', title: 'NEW FOLLOWER', counterparty: 'SURFACE UNIT', timestamp: '18M', read: false },
  { id: 'activity-3', type: 'LYX_RECEIVED', title: 'LYX RECEIVED', counterparty: '0.42 LYX', timestamp: '1H', read: true },
  { id: 'activity-4', type: 'ASSET_SENT', title: 'ASSET SENT', counterparty: 'CHROMATIC OFFICE', timestamp: '3H', read: true },
  { id: 'activity-5', type: 'PROFILE_FOLLOWED', title: 'PROFILE FOLLOWED', counterparty: 'SIGNAL ARCHIVE', timestamp: '1D', read: true },
  { id: 'activity-6', type: 'ASSET_PUBLISHED', title: 'ASSET PUBLISHED', counterparty: 'ABYSSAL STUDY', timestamp: '2D', read: true },
  { id: 'activity-7', type: 'LYX_SENT', title: 'LYX SENT', counterparty: '0.18 LYX', timestamp: '4D', read: true },
  { id: 'activity-8', type: 'PROFILE_UNFOLLOWED', title: 'PROFILE UNFOLLOWED', counterparty: 'ARCHIVE NULL', timestamp: '1W', read: true },
]);

export function createEditorReviewStorage() {
  const draft = createEmptyStudioDraft(STUDIO_REVIEW_PROFILE, { generateId: () => 'home' });
  draft.imageModules = [0, 3].map(index => {
    const asset = STUDIO_REVIEW_ASSETS[index];
    return { id: 'image:review-' + index, name: asset.name, width: 160, height: 160, visibility: 'PUBLIC',
      artwork: { id: 'artwork:review-' + index, asset: buildProfileDocumentAsset(asset, asset.id), crop: null,
        transform: { quarterTurns: 0, mirrorX: false, mirrorY: false } } };
  });
  draft.canvas = { ...createDefaultCanvasLayout(), imageModules: draft.imageModules.map(({ id }, index) =>
    ({ id, open: true, position: { left: 240 + index * 200, top: 160 } })) };
  const values = new Map([[studioDraftKey(STUDIO_REVIEW_PROFILE), JSON.stringify(draft)]]);
  let writeCount = 0;
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { writeCount += 1; values.set(key, String(value)); globalThis.dispatchEvent?.(new CustomEvent('inscape:review-storage-write', { detail: { writeCount, key } })); },
    removeItem: (key) => values.delete(key),
    getWriteCount: () => writeCount,
  };
}

import { isRecord as record, hasExactKeys as exactKeys } from '../../app/recordValidation.js';
import { canonicalize } from './canonicalize.js';
import { loadableMedia, loadableMediaUrl, publishedAttributes, publishedListing, publishedMedia, publishedMediaUrl, publishedRichText,
  readableListing, readableRichText } from './publishedMedia.js';
import { readableListings } from '../../writing/domain/articleFile.js';
import { ARTICLE_TYPE } from '../../studio/text/domain/article.js';
import { isLivePictureUrl, keptMedia } from './livePicture.js';
import { INSCAPE_PROFILE_DOCUMENT_TYPE, INSCAPE_PROFILE_DOCUMENT_VERSION, PROFILE_DOCUMENT_NETWORK } from './constants.js';

// The published file (`inscape.profile`, version 1) and the app's working form
// of a publication are different shapes. Inscape works with the flat records
// the editor uses (plan + content per module, assets inline); the file stores
// every module once as a layer and every NFT once in `assets`.
//
//   encodeProfileDocument(working) -> file
//   decodeProfileDocument(file)    -> working
//
// decode only rearranges; validation runs on the working form. The file does
// not have to be byte for byte what this version writes: the hash on LUKSO
// already proves nobody altered it, and an owner must never lose their page
// because Inscape now writes a field differently. Fields this version does not
// know in a scape, a layer or a cell are skipped.

export class ProfileDocumentFormatError extends Error {
  constructor(message) { super(message); this.name = 'ProfileDocumentFormatError'; }
}
const fail = message => { throw new ProfileDocumentFormatError(message); };
const has = (value, key) => Object.hasOwn(value, key);
const clone = value => structuredClone(value);
const requires = (value, keys) => record(value) && keys.every(key => has(value, key));
const pick = (value, keys) => Object.fromEntries(keys.filter(key => has(value, key)).map(key => [key, clone(value[key])]));
// Dragging leaves rounding noise such as 0.9999999999979536; a thousandth of a pixel is plenty.
const pixels = value => Number.isFinite(value) ? Math.round(value * 1000) / 1000 || 0 : value;
const point = value => ({ x: pixels(value.left), y: pixels(value.top) });
const position = value => ({ left: pixels(value.x), top: pixels(value.y) });
const rect = value => ({ ...point(value), width: pixels(value.width), height: pixels(value.height) });
const frame = value => ({ ...position(value), width: pixels(value.width), height: pixels(value.height) });
const list = (value, label) => Array.isArray(value) ? value : fail(`${label} must be a list.`);
const object = (value, label) => record(value) ? value : fail(`${label} must be an object.`);

// ---------------------------------------------------------------- assets ---
// An NFT's facts are stored once; each use names the NFT and the picture it uses.
const ASSET_FACTS = ['name', 'description', 'collectionName', 'creators', 'attributes'];

function assetFacts(asset) {
  return { id: asset.stableAssetId, standard: asset.tokenStandard, contract: asset.contractAddress, tokenId: asset.tokenId,
    ...pick(asset, ASSET_FACTS), attributes: publishedAttributes(asset.attributes) };
}
function createAssetRegistry() {
  const byId = new Map(), live = new Set();
  return {
    reference(asset) {
      if (asset === null) return null;
      const facts = assetFacts(asset);
      const known = byId.get(facts.id);
      if (!known) byId.set(facts.id, facts);
      else if (JSON.stringify(known) !== JSON.stringify(facts)) fail(`"${facts.name || 'A work'}" is described in two different ways in this scape.`);
      const media = clone(keptMedia(asset));
      if (isLivePictureUrl(media?.url)) live.add(facts.id);
      return { id: facts.id, media: publishedMedia(media) };
    },
    // The traits of a work that keeps changing are read with its picture. The
    // file leaves them out, so a refinement is not a change to publish.
    list: () => [...byId.values()].map(facts => live.has(facts.id) ? { ...facts, attributes: [] } : facts),
  };
}
// Every use of a work receives its own copy of the work's facts, so a small
// file could unfold into a very large one. The per-work limits the validator
// applies later hold here already, and the copies have a budget far above any
// real Gallery (a thousand uses of works with a hundred facts each).
const COPIED_FACTS_BUDGET = 100_000;
function assetResolver(assets) {
  const byId = new Map();
  for (const entry of list(assets, 'assets')) {
    if (!exactKeys(entry, ['id', 'standard', 'contract', 'tokenId', ...ASSET_FACTS]) || typeof entry.id !== 'string' || byId.has(entry.id)
      || !Array.isArray(entry.creators) || entry.creators.length > 32
      || !Array.isArray(entry.attributes) || entry.attributes.length > 128) fail('Invalid entry in assets.');
    byId.set(entry.id, entry);
  }
  const used = new Set();
  let copied = 0;
  return {
    resolve(reference) {
      if (reference === null) return null;
      if (!exactKeys(reference, ['id', 'media']) || !byId.has(reference.id)) fail('An asset reference points to an unknown work.');
      const facts = byId.get(reference.id);
      copied += 1 + facts.creators.length + facts.attributes.length;
      if (copied > COPIED_FACTS_BUDGET) fail('This publication describes its works too many times.');
      used.add(reference.id);
      return { stableAssetId: facts.id, network: PROFILE_DOCUMENT_NETWORK.name, chainId: PROFILE_DOCUMENT_NETWORK.chainId,
        tokenStandard: facts.standard, contractAddress: facts.contract, tokenId: facts.tokenId,
        name: facts.name, description: facts.description, collectionName: facts.collectionName,
        media: loadableMedia(clone(reference.media)), creators: clone(facts.creators),
        attributes: publishedAttributes(clone(facts.attributes)) };
    },
    unused: () => [...byId.keys()].filter(id => !used.has(id)),
  };
}

// ---------------------------------------------------------------- canvas ---
function encodeCanvas(content) {
  const canvas = {};
  if (content.canvas.area) {
    const { left = 0, top = 0, width, height } = content.canvas.area;
    Object.assign(canvas, { x: left, y: top, width, height });
  }
  if (has(content, 'backgroundColor')) canvas.background = content.backgroundColor;
  if (has(content, 'bentoColor')) canvas.bentoBackground = content.bentoColor;
  if (has(content, 'font')) canvas.font = content.font;
  if (has(content, 'texture')) canvas.texture = clone(content.texture);
  const border = { ...(has(content, 'showFrame') && { visible: content.showFrame }), ...(has(content, 'frameColor') && { color: content.frameColor }),
    ...(has(content, 'frameOpacity') && { opacity: content.frameOpacity }), ...(has(content, 'frameRadius') && { radius: content.frameRadius }) };
  if (Object.keys(border).length) canvas.frame = border;
  if (has(content, 'innerLines')) canvas.innerLines = clone(content.innerLines);
  const bento = { ...(content.bento && clone(content.bento)), ...(has(content, 'stackOrder') && { stackOrder: content.stackOrder }),
    ...(content.arrangement && { arrangement: clone(content.arrangement.groups) }) };
  if (Object.keys(bento).length) canvas.bento = bento;
  return canvas;
}
function decodeCanvas(canvas, content) {
  object(canvas, 'canvas');
  if (has(canvas, 'width')) content.canvas.area = { left: canvas.x, top: canvas.y, width: canvas.width, height: canvas.height };
  if (has(canvas, 'background')) content.backgroundColor = canvas.background;
  if (has(canvas, 'bentoBackground')) content.bentoColor = canvas.bentoBackground;
  if (has(canvas, 'font')) content.font = canvas.font;
  if (has(canvas, 'texture')) content.texture = clone(canvas.texture);
  if (canvas.frame) {
    object(canvas.frame, 'canvas.frame');
    if (has(canvas.frame, 'visible')) content.showFrame = canvas.frame.visible;
    if (has(canvas.frame, 'color')) content.frameColor = canvas.frame.color;
    if (has(canvas.frame, 'opacity')) content.frameOpacity = canvas.frame.opacity;
    if (has(canvas.frame, 'radius')) content.frameRadius = canvas.frame.radius;
  }
  if (has(canvas, 'innerLines')) content.innerLines = clone(canvas.innerLines);
  if (canvas.bento) {
    const { stackOrder, arrangement } = object(canvas.bento, 'canvas.bento'), spacing = pick(canvas.bento, ['gap', 'padding']);
    if (Object.keys(spacing).length) content.bento = clone(spacing);
    if (stackOrder !== undefined) content.stackOrder = stackOrder;
    if (arrangement !== undefined) content.arrangement = { groups: clone(arrangement) };
  }
}

// ----------------------------------------------------------------- cells ---
const CELL_KEYS = ['radius', 'contentLayout', 'lockedMembers', 'slides', 'swipeLink', 'swipeDirection', 'memberAnchors', 'clipContent', 'grainOverContent', 'fitText', 'singleLine',
  'tile', 'profileLayout', 'picture', 'details', 'strips', 'href', 'captions', 'scapeView', 'scapeColor', 'scapeWork'];

function encodeCell(cell, index, links) {
  const link = has(cell, 'content') ? cell.content === null ? null : links.find(item => item.id === cell.content) : undefined;
  if (link === undefined && has(cell, 'content')) fail('A cell links to a missing link.');
  const { placements, ...mobile } = cell.mobile;
  return { members: clone(cell.members), ...pick(cell, CELL_KEYS),
    ...(link !== undefined && { link: link && { id: link.id, source: clone(link.source), destination: clone(link.destination) } }),
    mobile: { order: index, ...clone(mobile), ...(placements && { placements: placements.map(item => ({ id: item.id, frame: rect(item.frame) })) }) } };
}
function decodeCell(id, cell, links) {
  object(cell, 'cell');
  const { members, link, mobile } = cell, rest = pick(cell, CELL_KEYS);
  const { order, placements, ...phone } = object(mobile, 'cell.mobile');
  if (!Number.isInteger(order)) fail('A cell needs a mobile order.');
  if (link) {
    if (!exactKeys(link, ['id', 'source', 'destination'])) fail('Invalid link in a cell.');
    if (!links.some(item => item.id === link.id)) links.push({ id: link.id, kind: 'source', source: clone(link.source), destination: clone(link.destination) });
  }
  return { order, cell: { id, members: clone(members), mobile: { ...clone(phone), ...(placements && { placements: list(placements, 'placements').map(item => ({ id: item.id, frame: frame(item.frame) })) }) },
    ...clone(rest), ...(link !== undefined && { content: link ? link.id : null }) } };
}

// ---------------------------------------------------------------- layers ---
const SHAPE_KEYS = ['name', 'color', 'opacity', 'grain', 'outline', 'blur', 'grid', 'texture'];
function encodeLayer(id, content, assets, links) {
  const find = key => content[key].find(item => item.id === id);
  const placement = key => content.canvas[key]?.find(item => item.id === id) || fail(`Layer ${id} has no place on the canvas.`);
  const text = find('texts');
  if (text) {
    const placed = placement('texts');
    const { title, font, content: body, appearance } = text.article;
    // `frame` is the place of a layer in the file, so the text's own frame switch is `framed`.
    const style = appearance && (({ frame: framed, ...rest }) => ({ ...clone(rest), ...(has(appearance, 'frame') && { framed }) }))(appearance);
    return { id, type: 'text', open: placed.open, frame: rect(placed.frame),
      title, font, body: publishedRichText(clone(body)), ...(style && { style }) };
  }
  const image = find('imageModules');
  if (image) {
    const placed = placement('imageModules');
    return { id, type: 'image', open: placed.open, frame: { ...point(placed.position), width: image.width, height: image.height }, name: image.name,
      asset: image.artwork && assets.reference(image.artwork.asset),
      ...(image.artwork && { artworkId: image.artwork.id, crop: clone(image.artwork.crop), transform: clone(image.artwork.transform) }) };
  }
  const shape = find('shapes');
  if (shape) {
    const placed = placement('shapes');
    const { id: _id, kind = 'rectangle', ...appearance } = shape;
    const index = content.cells.findIndex(cell => cell.id === id);
    return { id, type: 'shape', open: placed.open, frame: rect(placed.frame), shape: kind, ...clone(appearance),
      ...(index >= 0 && { cell: encodeCell(content.cells[index], index, links) }) };
  }
  return fail(`Layer ${id} does not exist.`);
}
function decodeLayer(layer, content, assets, cells, links) {
  object(layer, 'layer');
  const { id, type, open, frame: box } = layer;
  if (typeof id !== 'string') fail('A layer needs an id.');
  if (type === 'text') {
    if (!requires(layer, ['id', 'type', 'open', 'frame', 'title', 'font', 'body'])) fail(`Missing field in text ${id}.`);
    const appearance = layer.style && (({ framed, ...rest }) => ({ ...clone(rest), ...(has(layer.style, 'framed') && { frame: framed }) }))(object(layer.style, 'style'));
    content.texts.push({ id, article: { documentType: ARTICLE_TYPE, version: 1, title: layer.title, font: layer.font,
      content: readableRichText(clone(layer.body)), ...(appearance && { appearance }) } });
    content.canvas.texts.push({ id, open, frame: frame(box) });
  } else if (type === 'image') {
    if (!requires(layer, ['id', 'type', 'open', 'frame', 'name', 'asset'])) fail(`Missing field in image ${id}.`);
    const asset = assets.resolve(layer.asset);
    content.imageModules.push({ id, name: layer.name, width: box.width, height: box.height,
      artwork: asset && { id: layer.artworkId, asset, crop: clone(layer.crop ?? null), transform: clone(layer.transform) } });
    content.canvas.imageModules.push({ id, open, position: position(box) });
  } else if (type === 'shape') {
    const { shape: kind, cell } = layer, appearance = pick(layer, SHAPE_KEYS);
    content.shapes.push({ id, ...clone(appearance), ...(kind !== 'rectangle' && { kind }) });
    content.canvas.shapes.push({ id, open, frame: frame(box) });
    if (cell) cells.push(decodeCell(id, cell, links));
  } else fail(`Unknown layer type ${String(type)}.`);
}

// ---------------------------------------------------------- compositions ---
function encodeComposition(entry, assets) {
  const content = entry.content;
  const links = content.links || [];
  const layers = content.artworkLayers.map(id => encodeLayer(id, content, assets, links));
  return {
    id: entry.id, name: entry.name, introduction: entry.introduction, thumbnailCrop: clone(entry.thumbnailCrop),
    canvas: encodeCanvas(content), layers,
    ...(content.canvas.companions && { companions: content.canvas.companions.map(item => ({ id: item.id, ...point(item.position) })) }),
    ...(content.canvasGroups && { canvasGroups: content.canvasGroups.map(group => ({ id: group.id, name: group.name, members: clone(group.memberIds),
      ...(group.position && point(group.position)) })) }),
    ...(content.cameraPoints && { cameraPoints: { startId: content.cameraPoints.startId, points: content.cameraPoints.points.map(item => ({
      id: item.id, name: item.name, view: rect(item.view), ...pick(item, ['note']), ...(item.spot && { spot: point(item.spot) }),
      ...(item.follow && { follow: { groupId: item.follow.groupId, anchorId: item.follow.anchorId, origin: point(item.follow.origin) } }) })),
      ...(content.cameraPoints.tour && { tour: { travel: content.cameraPoints.tour.travel, pause: content.cameraPoints.tour.pause } }), ...pick(content.cameraPoints, ['color']) } }),
  };
}
function decodeComposition(scape, assets) {
  object(scape, 'composition');
  if (!requires(scape, ['id', 'name', 'introduction', 'thumbnailCrop', 'canvas', 'layers'])) fail('Missing field in a scape.');
  const content = { canvas: { texts: [], imageModules: [], shapes: [] }, texts: [], imageModules: [], shapes: [] };
  decodeCanvas(scape.canvas, content);
  const cells = [], links = [];
  for (const layer of list(scape.layers, 'layers')) decodeLayer(layer, content, assets, cells, links);
  content.artworkLayers = scape.layers.map(layer => layer.id);
  content.cells = cells.sort((a, b) => a.order - b.order).map(item => item.cell);
  if (links.length) content.links = links;
  if (scape.companions) content.canvas.companions = list(scape.companions, 'companions').map(item => ({ id: item.id, position: position(item) }));
  if (scape.canvasGroups) content.canvasGroups = list(scape.canvasGroups, 'canvasGroups').map(group => ({ id: group.id, name: group.name, visibility: 'PUBLIC',
    memberIds: clone(group.members), ...(has(group, 'x') && { position: position(group) }) }));
  if (scape.cameraPoints) content.cameraPoints = { points: list(scape.cameraPoints.points, 'camera points').map(item => ({ id: item.id, name: item.name, view: frame(item.view), ...pick(item, ['note']), ...(item.spot && { spot: position(item.spot) }),
    ...(item.follow && { follow: { groupId: item.follow.groupId, anchorId: item.follow.anchorId, origin: position(item.follow.origin) } }) })),
  startId: scape.cameraPoints.startId,
  ...(scape.cameraPoints.tour && { tour: { travel: scape.cameraPoints.tour.travel, pause: scape.cameraPoints.tour.pause } }), ...pick(scape.cameraPoints, ['color']) };
  return { id: scape.id, name: scape.name, introduction: scape.introduction, thumbnailCrop: clone(scape.thumbnailCrop), content };
}

// -------------------------------------------------------------- identity ---
function brandWith(brand, convert) {
  if (!record(brand)) return brand;
  return { ...brand, logo: convert(brand.logo), wordmark: convert(brand.wordmark),
    elsewhere: Array.isArray(brand.elsewhere)
      ? brand.elsewhere.map(item => record(item) ? { ...item, image: convert(item.image) } : item) : brand.elsewhere };
}
const identityWith = (identity, avatar, convert) => ({ ...clone(identity), avatar,
  ...(has(identity, 'brand') && { brand: brandWith(clone(identity.brand), convert) }) });
const cachedIdentityWith = (cached, convert) => ({ ...clone(cached), ...(has(cached, 'avatarUrl') && { avatarUrl: convert(cached.avatarUrl) }) });

// -------------------------------------------------------------- document ---
export function encodeProfileDocument(document) {
  const assets = createAssetRegistry();
  const identity = document.identityPresentation;
  const avatar = { mode: identity.avatar.mode, asset: assets.reference(identity.avatar.asset), shape: identity.avatar.shape };
  const companions = document.companions?.map(item => ({ id: item.id, kind: 'keeper', ...pick(item, ['name', 'faces', 'size', 'movement', 'swim']),
    asset: assets.reference(item.asset) }));
  const compositions = document.compositions.map(entry => encodeComposition(entry, assets));
  const { address: _address, ...cachedIdentity } = document.profile.cachedIdentity;
  return {
    type: INSCAPE_PROFILE_DOCUMENT_TYPE, version: INSCAPE_PROFILE_DOCUMENT_VERSION, revision: document.revision,
    createdAt: document.createdAt, publishedAt: document.exportedAt, chainId: document.network.chainId,
    profile: { address: document.profile.address, cachedIdentity: cachedIdentityWith(cachedIdentity, publishedMediaUrl) },
    identityPresentation: identityWith(identity, avatar, publishedMedia),
    assets: assets.list(),
    ...(companions && { companions }),
    compositions,
    ...(document.articles && { articles: document.articles.map(publishedListing) }),
  };
}

export function decodeProfileDocument(file) {
  object(file, 'The publication');
  if (file.type !== INSCAPE_PROFILE_DOCUMENT_TYPE) fail('This is not an Inscape profile.');
  if (file.version !== INSCAPE_PROFILE_DOCUMENT_VERSION) fail(`Unsupported Inscape profile version: ${String(file.version)}. Publish again from Studio.`);
  if (!requires(file, ['type', 'version', 'revision', 'createdAt', 'publishedAt', 'chainId', 'profile', 'identityPresentation', 'assets', 'compositions']))
    fail('The publication is missing fields.');
  if (file.chainId !== PROFILE_DOCUMENT_NETWORK.chainId) fail('Only LUKSO mainnet (42) is supported.');
  const address = object(file.profile, 'profile').address;
  const assets = assetResolver(file.assets);
  const identity = object(file.identityPresentation, 'identityPresentation');
  const articles = readableListings(list(file.articles ?? [], 'articles').map(readableListing));
  const document = {
    documentType: INSCAPE_PROFILE_DOCUMENT_TYPE, version: INSCAPE_PROFILE_DOCUMENT_VERSION, documentId: `profile:${address}`,
    revision: file.revision, createdAt: file.createdAt, exportedAt: file.publishedAt, network: { ...PROFILE_DOCUMENT_NETWORK },
    profile: { address, cachedIdentity: { address, ...cachedIdentityWith(object(file.profile.cachedIdentity, 'cachedIdentity'), loadableMediaUrl) } },
    identityPresentation: identityWith(identity, { ...clone(object(identity.avatar, 'avatar')), asset: assets.resolve(identity.avatar.asset ?? null) }, loadableMedia),
    ...(file.companions && { companions: list(file.companions, 'companions').map(({ kind, asset, ...item }) => {
      if (kind !== 'keeper') fail(`Unknown companion kind ${String(kind)}.`);
      return { ...clone(item), asset: assets.resolve(asset ?? null) };
    }) }),
    compositions: list(file.compositions, 'compositions').map(scape => decodeComposition(scape, assets)),
    ...(articles.length && { articles: clone(articles) }),
  };
  if (assets.unused().length) fail('The publication lists works that it does not use.');
  return document;
}

export const canonicalProfileFile = document => canonicalize(encodeProfileDocument(document));

// Inscape builds publications in the form a file reads back as. Anything the
// file does not keep (the order of links, a gateway URL) is settled before
// publishing, so a fresh build and the published copy compare equal.
export const normalizeProfileDocument = document => decodeProfileDocument(encodeProfileDocument(document));

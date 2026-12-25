import { normalizeProfileAddress } from '../../library/config.js';
import { resolveOwnerAuthoringEnabled } from '../publicAccess.js';

// The one answer to "which public section is showing" for a public destination.
export function publicSection(destination) {
  return destination.writing ? 'Writing' : destination.canvas ? 'Gallery' : 'Profile';
}

function profileIntent(value) {
  if (value?.editor === 'studio') {
    if (!value.workId) return { editor: 'studio', ...(value.newComposition === true && { newComposition: true }) };
    return profileIntent({ editor: 'canvas', workId: value.workId });
  }
  if (value?.editor === 'canvas') {
    return /^composition:[A-Za-z0-9_-]{1,80}$/u.test(value.workId)
      ? { editor: 'canvas', workId: value.workId } : { gallery: true };
  }
  if (value?.curation) return { curation: true };
  if (value?.studioWriting || value?.writing) return { [value.studioWriting ? 'studioWriting' : 'writing']: true,
    ...(/^article:[A-Za-z0-9_-]{1,80}$/u.test(value.articleId) && { articleId: value.articleId }) };
  if (/^composition:[A-Za-z0-9_-]{1,80}$/u.test(value?.scape) && !value.gallery && !value.canvas) return { scape: value.scape };
  const moduleId = value?.target?.moduleId;
  return {
    ...(value?.gallery === true ? { gallery: true } : {}),
    ...(value?.canvas === true ? { canvas: true } : {}),
    ...(/^(text|image):./u.test(moduleId) ? { target: { moduleId: moduleId.slice(0, 160) } } : {}),
  };
}

// Route intent is independent of permission. A profile URL can render either
// its public publication or its authorized Space; the URL grants no rights.
export function readApplicationRoute(locationLike) {
  const params = new URLSearchParams(locationLike?.search || '');
  const address = normalizeProfileAddress(params.get('view'));
  const gallery = params.get('tab') === 'gallery';
  return address ? { kind: 'profile', address, ...profileIntent({ editor: params.get('editor'), workId: params.get('work'),
    newComposition: params.get('new') === '1', curation: params.get('tab') === 'curation',
    studioWriting: params.get('tab') === 'studio-writing', articleId: params.get('article'), writing: params.get('tab') === 'writing', gallery, canvas: params.get('canvas') === '1',
    scape: params.get('scape'), target: { moduleId: params.get('module') } }) }
    : { kind: 'home' };
}

export function applicationRouteUrl(locationLike, route) {
  const url = new URL(locationLike.href);
  for (const key of ['view', 'profile', 'canvas', 'module', 'grid', 'editor', 'work', 'tab', 'new', 'article', 'scape']) url.searchParams.delete(key);
  if (route.kind === 'profile') {
    url.searchParams.set('view', route.address);
    const intent = profileIntent(route);
    if (intent.editor) url.searchParams.set('editor', 'studio');
    if (intent.curation) url.searchParams.set('tab', 'curation');
    if (intent.studioWriting) url.searchParams.set('tab', 'studio-writing');
    if (intent.articleId) url.searchParams.set('article', intent.articleId);
    if (intent.writing) url.searchParams.set('tab', 'writing');
    if (intent.scape) url.searchParams.set('scape', intent.scape);
    if (intent.newComposition) url.searchParams.set('new', '1');
    if (intent.workId) url.searchParams.set('work', intent.workId);
    if (intent.gallery) url.searchParams.set('tab', 'gallery');
    else if (intent.canvas) url.searchParams.set('canvas', '1');
    if (intent.target) url.searchParams.set('module', intent.target.moduleId);
  }
  return url.pathname + url.search + url.hash;
}

export function resolveApplicationDestination(route, authority) {
  const connected = normalizeProfileAddress(authority.profileAddress);
  const settled = authority.status === 'complete';
  if (route.kind === 'home' && !settled) return {
    kind: 'pending', address: null,
  };
  const address = route.kind === 'profile' ? normalizeProfileAddress(route.address)
    : normalizeProfileAddress(authority.signedInAddress) || connected;
  if (!address) return { kind: 'entry', address: null };
  const intent = profileIntent(route);
  // A returning session also restores the account strip and its saved Gallery layout.
  if (!settled && authority.restoringSession) return { kind: 'pending', address };
  if (!Object.keys(intent).length || intent.scape) return { kind: 'public', address, ...intent };
  // The explicit address may start its public read while the wallet reconnects.
  // Wait before choosing an owner surface or restoring its Gallery preferences.
  if (!settled && !intent.target && (intent.editor || intent.curation || intent.studioWriting || intent.canvas || intent.gallery))
    return { kind: 'pending', address };
  if (intent.writing) return { kind: 'public', address, ...intent };
  const works = intent.canvas && !intent.target;
  if (intent.gallery) return { kind: 'public', address, canvas: true, ...(intent.target && { target: intent.target }) };
  const ownerSurface = !intent.target;
  const owner = ownerSurface && settled && resolveOwnerAuthoringEnabled({
    ownershipVerified: authority.ownershipVerified, verifiedOwnerProfileAddress: connected,
    workspaceProfileAddress: connected, viewedProfileAddress: address,
  });
  if (intent.curation) return owner ? { kind: 'curation', address } : { kind: 'public', address };
  if (intent.studioWriting) return owner ? { kind: 'studio-writing', address, ...(intent.articleId && { articleId: intent.articleId }) }
    : { kind: 'public', address, writing: true };
  if (intent.editor === 'canvas') return owner ? { kind: 'studio', address, worksEditorId: intent.workId }
    : { kind: 'public', address, canvas: true };
  if (intent.editor === 'studio') return owner ? { kind: 'studio', address, ...(intent.newComposition && { newComposition: true }) }
    : { kind: 'public', address };
  return { kind: owner ? 'studio' : 'public', address,
    ...(works ? { canvas: true } : intent) };
}

// This is a return destination, never an authoring capability. Keep the origin
// when switching documents in Studio.
export function studioOrigin(previous, address, saved) {
  if (previous?.kind === 'home') return 'Profile';
  if (previous?.kind !== 'profile' || previous.address !== address) return 'Gallery';
  if (previous.editor && !previous.workId) return 'Studio';
  if (previous.editor) return saved || 'Gallery';
  if (previous.canvas) return 'Scapes';
  return previous.gallery || previous.canvas || previous.writing ? 'Gallery' : 'Profile';
}

export function disconnectRoute(route, destination, signedInAddress) {
  const ownProfile = destination.kind === 'public' && destination.address === normalizeProfileAddress(signedInAddress);
  if (route.kind === 'home' || ownProfile || ['studio', 'curation', 'studio-writing'].includes(destination.kind)) {
    return { kind: 'home' };
  }
  return route;
}

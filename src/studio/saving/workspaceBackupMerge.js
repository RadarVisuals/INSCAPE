import { createCompositionCollection, isCompositionCollection, assertValidCompositionCollection } from './domain/compositionCollection.js';
import { separateCompositionPages } from '../composition/compositionPages.js';
import { normalizeWorkspace } from '../../library/storage/libraryWorkspaceStorage.js';
import { assertValidWriting, MAX_ARTICLES } from '../../writing/domain/writingCollection.js';

export function equivalent(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && equivalent(a[key], b[key]));
}
function classify(stats, label, local, incoming) {
  const kind = local === undefined ? 'new' : equivalent(local, incoming) ? 'identical' : 'conflicts';
  stats[kind].push(label);
}
const union = (a = [], b = []) => [...new Set([...a, ...b])];
export const assetIds = library => union(library?.curatedAssetIds, library?.folders.flatMap(folder => folder.assetIds));
const collection = draft => isCompositionCollection(draft) ? assertValidCompositionCollection(draft) : createCompositionCollection(draft);

export function visitCanvasReferences(compositions, visit) {
  const surfaces = compositions.compositions.map(({ content }) => content);
  for (const surface of surfaces) for (const link of surface?.links || []) {
    for (const ref of [link.destination, link.source, link.controller, ...Object.values(link.sources || {})])
      if (ref?.profileAddress === compositions.profileAddress && ref.compositionId) visit(ref);
  }
}

// Only the Profile page has pages. A copy of it is an ordinary scape, so each
// page comes in as a scape of its own; the first one keeps the id and the
// others go last. `textHomes` tells which scape a text went to.
function separatePages(source, isCopied, stem, textHomes) {
  const later = [];
  const compositions = source.compositions.map((item, index) => {
    if (!item.content.pages || !isCopied(item)) return item;
    const [first, ...others] = separateCompositionPages(item.content);
    others.forEach((content, at) => {
      const id = `${stem}-${index}-page-${at + 2}`, suffix = `, page ${at + 2}`;
      for (const text of content.texts) textHomes.set(text.id, { from: item.id, to: id });
      later.push({ id, name: item.name.slice(0, 64 - suffix.length).trimEnd() + suffix, content });
    });
    return { ...item, content: first };
  });
  return { ...source, compositions: [...compositions, ...later] };
}

// A seemingly identical canvas may link to an imported conflict. Copy that
// dependent canvas too, so its local links never change destination.
function chooseCopyIds(source, localById, ids, copyLabel, importKey) {
  const stems = new Map();
  let previousCount;
  do {
    previousCount = ids.size;
    for (const [index, item] of source.compositions.entries()) {
      if (!localById.has(item.id) || ids.has(item.id)) continue;
      let copy = !equivalent(localById.get(item.id), item);
      visitCanvasReferences({ ...source, compositions: [item] }, ref => { if (ids.has(ref.compositionId)) copy = true; });
      if (copy) {
        const stem = importKey ? 'composition:' + copyLabel + '-' + importKey + '-' + index : 'composition:' + crypto.randomUUID();
        stems.set(item.id, stem); ids.set(item.id, stem);
      }
    }
  } while (ids.size !== previousCount);
  return stems;
}

function mergeWorks(local, incoming, stats, ids, copyLabel, importKey, textHomes) {
  if (!incoming) return local ? collection(local) : null;
  let source = collection(incoming);
  const target = local && collection(local);
  if (!target) {
    stats.new.push(...source.compositions.map(item => item.name));
    return source;
  }
  const localById = new Map(target.compositions.map(item => [item.id, item]));
  const suffix = ' (' + copyLabel + ')';
  const copyOf = item => {
    const copy = structuredClone(item);
    if (ids.has(item.id)) {
      copy.id = ids.get(item.id);
      copy.name = item.name.slice(0, 64 - suffix.length).trimEnd() + suffix;
    }
    visitCanvasReferences({ ...source, compositions: [copy] }, ref => { ref.compositionId = ids.get(ref.compositionId) ?? ref.compositionId; });
    return copy;
  };
  let stems = chooseCopyIds(source, localById, ids, copyLabel, importKey);
  if (source.compositions.some(item => item.content.pages && ids.has(item.id))) {
    source = separatePages(source, item => ids.has(item.id), 'composition:' + copyLabel + '-' + (importKey || crypto.randomUUID()), textHomes);
    ids.clear();
    stems = chooseCopyIds(source, localById, ids, copyLabel, importKey);
  }
  const sourceIds = new Set(source.compositions.map(item => item.id));
  // The same backup reuses an identical recovered copy. An edited copy keeps
  // its identity; incoming links follow the next available copy instead.
  let reassigned;
  do {
    reassigned = false;
    for (const item of source.compositions) {
      if (!ids.has(item.id)) continue;
      const stem = stems.get(item.id);
      let id = ids.get(item.id), suffix = Number(id.slice(stem.length + 1)) || 1;
      while (sourceIds.has(id) || localById.has(id) && !equivalent(localById.get(id), copyOf(item))) {
        id = stem + '-' + (++suffix);
        ids.set(item.id, id);
        reassigned = true;
      }
    }
  } while (reassigned);
  const added = [], shared = {};
  for (const [key, value] of Object.entries(source.shared)) {
    if (!Object.hasOwn(target.shared, key)) shared[key] = structuredClone(value);
    else if (!equivalent(target.shared[key], value)) stats.conflicts.push('Shared Studio ' + key + ' (local kept)');
  }
  for (const item of source.compositions) {
    if (localById.has(item.id) && !ids.has(item.id)) { stats.identical.push(item.name); continue; }
    const copy = copyOf(item);
    if (localById.has(copy.id)) { stats.identical.push(copy.name); continue; }
    if (ids.has(item.id)) stats.conflicts.push(item.name + ' (imported as ' + copy.name + ')');
    else stats.new.push(item.name);
    added.push(copy);
  }
  Object.assign(target.shared, shared);
  target.compositions.push(...added);
  if (target.activeId === null && added.length) target.activeId = ids.get(source.activeId) ?? source.activeId;
  return target;
}

function mergeLibrary(local, incoming, stats) {
  if (!incoming) return local;
  const profile = incoming.profileAddress;
  for (const section of incoming.categoryOrganization.sections)
    classify(stats, 'Section ' + section.name, local?.categoryOrganization.sections.find(item => item.id === section.id), section);
  for (const id of incoming.favorites) classify(stats, 'Favorite ' + id, local?.favorites.includes(id) || undefined, true);
  for (const [label, items, existing] of [
    ['Canvas object', incoming.canvas.objects, local?.canvas.objects],
    ['Table placement', incoming.tables.placements, local?.tables.placements],
  ]) for (const item of items) classify(stats, label + ' ' + item.id, existing?.find(other => other.id === item.id), item);
  if (local) {
    const localSelections = new Map(), incomingSelections = new Map();
    for (const [list, map] of [[local.curatedImageSelections, localSelections], [incoming.curatedImageSelections, incomingSelections]]) {
      for (const { assetId, url } of list || []) map.set(assetId, [...(map.get(assetId) || []), url]);
    }
    const localIds = new Set(assetIds(local));
    for (const id of assetIds(incoming)) if (localIds.has(id) && !equivalent(localSelections.get(id), incomingSelections.get(id)))
      stats.conflicts.push('Image selection for ' + id + ' (local kept)');
  }
  const existingIds = new Set(assetIds(local)), all = assetIds(incoming);
  const snapshots = { ...incoming.curatedSnapshots, ...local?.curatedSnapshots };
  for (const id of all) {
    const existing = local?.curatedSnapshots?.[id], next = incoming.curatedSnapshots?.[id];
    const bucket = !existingIds.has(id) || (!existing && next) ? 'new' : existing && next && !equivalent(existing, next) ? 'conflicts' : 'identical';
    stats[bucket].push(next?.name || id);
  }
  if (local && equivalent(local, incoming)) {
    stats.identical.push(...incoming.folders.map(folder => folder.name));
    return local;
  }
  const folders = structuredClone(local?.folders || []);
  const existingFolders = new Set(folders.map(folder => folder.id));
  for (const item of incoming.folders) {
    const current = folders.find(folder => folder.id === item.id);
    if (!current) { folders.push(structuredClone(item)); stats.new.push(item.name); continue; }
    if (equivalent(current, item)) { stats.identical.push(item.name); continue; }
    stats.conflicts.push(item.name + ' (local folder settings kept)');
    const original = new Set(current.assetIds);
    current.assetIds = union(current.assetIds, item.assetIds);
    const extra = item.imageSelections?.filter(selection => !original.has(selection.assetId)) || [];
    if (extra.length) current.imageSelections = [...(current.imageSelections || []), ...extra];
  }
  if (!local) return incoming;
  const org = structuredClone(local.categoryOrganization);
  for (const section of incoming.categoryOrganization.sections) {
    const current = org.sections.find(item => item.id === section.id);
    const additions = section.categoryIds.filter(id => !existingFolders.has(id));
    if (current) current.categoryIds = union(current.categoryIds, additions);
    else org.sections.push({ ...section, categoryIds: additions });
  }
  org.rootCategoryIds = union(org.rootCategoryIds, incoming.categoryOrganization.rootCategoryIds.filter(id => !existingFolders.has(id)));
  const append = (a, b, order) => [...a, ...b.filter(item => !a.some(localItem => localItem.id === item.id))
    .map((item, i) => ({ ...item, [order]: a.length + i }))];
  const result = { ...local, favorites: union(local.favorites, incoming.favorites), folders, categoryOrganization: org,
    curatedAssetIds: union(local.curatedAssetIds, incoming.curatedAssetIds?.filter(id => !existingIds.has(id))), curatedSnapshots: snapshots,
    curatedImageSelections: [...(local.curatedImageSelections || []), ...(incoming.curatedImageSelections || []).filter(item => !existingIds.has(item.assetId))],
    canvas: { ...local.canvas, objects: append(local.canvas.objects, incoming.canvas.objects, 'presentationOrder') },
    tables: { placements: append(local.tables.placements, incoming.tables.placements, 'layer') } };
  return normalizeWorkspace(result, profile);
}

// Articles merge by id. A different article under a known id keeps the local
// one and arrives as a separate copy, so no writing is ever overwritten.
function mergeWriting(local, incoming, stats, importKey) {
  if (!incoming) return local ?? null;
  if (!local) {
    stats.new.push(...incoming.articles.map(entry => entry.article.title || 'Untitled article'));
    return incoming;
  }
  const articles = [...local.articles];
  for (const entry of incoming.articles) {
    const label = 'Article ' + (entry.article.title || 'Untitled');
    const current = articles.find(item => item.id === entry.id);
    classify(stats, label, current, entry);
    if (!current) articles.push(entry);
    else if (!equivalent(current, entry)) {
      const id = (entry.id + '-' + (importKey || 'copy').slice(0, 12)).slice(0, 88);
      if (!articles.some(item => item.id === id)) articles.push({ ...entry, id });
    }
  }
  if (articles.length > MAX_ARTICLES) throw Error(`This restore needs ${articles.length} articles. Writing can hold ${MAX_ARTICLES}. Your workspace has not been changed.`);
  return assertValidWriting({ ...local, articles });
}

export function mergeBackup(local, incoming, copyLabel = 'imported', importKey) {
  const stats = { new: [], identical: [], conflicts: [] }, ids = new Map(), textHomes = new Map();
  const compositions = mergeWorks(local.compositions, incoming.compositions, stats, ids, copyLabel, importKey, textHomes);
  const library = mergeLibrary(local.library, incoming.library, stats);
  const contexts = new Map(structuredClone(local.textRecovery || []));
  for (const [context, entries] of incoming.textRecovery || []) {
    const [profile, id] = context.split('/');
    for (const entry of entries) {
      const home = textHomes.get(entry.scope.id), source = home?.from === id ? home.to : id;
      const dest = profile + '/' + (ids.get(source) ?? source);
      const merged = contexts.get(dest) || [];
      const current = merged.find(item => equivalent(item.scope, entry.scope));
      classify(stats, 'Pending text ' + entry.scope.id, current, entry);
      contexts.set(dest, current ? merged : [...merged, entry]);
    }
  }
  const writing = mergeWriting(local.writing, incoming.writing, stats, importKey);
  return { workspace: { library, compositions, textRecovery: contexts.size ? [...contexts] : null, writing }, stats };
}

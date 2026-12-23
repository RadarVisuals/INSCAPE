import { ARTWORK_KEYS } from '../saving/domain/artworkLayers.js';
import { compositionPageDocument, compositionPageOf, mergeCompositionPage } from './compositionPages.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// The editor works on one page of a scape at a time. This wraps the saved
// scope, so everything above it reads and writes that page as if it were a
// whole scape, while the store keeps all pages together. A scape without
// pages passes straight through.
export function createCompositionPageScope(base) {
  let page = { id: null, index: 0 }, cache = null;
  const listeners = new Set();
  const full = () => base.getSnapshot();
  const indexIn = value => {
    if (!value?.pages) return 0;
    const index = value.pages.findIndex(item => item.id === page.id);
    return index >= 0 ? index : Math.min(page.index, value.pages.length - 1);
  };
  const viewOf = value => {
    if (!value?.pages) return value;
    const index = indexIn(value);
    if (cache?.full !== value || cache.index !== index) cache = { full: value, index, view: compositionPageDocument(value, index) };
    return cache.view;
  };
  const merged = (value, candidate) => mergeCompositionPage(value, indexIn(value), candidate);
  // A canvas from the editor holds the layout of this page only.
  const fullCanvas = (canvas, value = full()) =>
    canvas && value?.pages ? merged(value, { ...viewOf(value), canvas }).canvas : canvas;
  const translated = (options, value) => options?.historyPresentation
    ? { ...options, historyPresentation: fullCanvas(options.historyPresentation, value) } : options;
  const withFullCanvas = method => (value, options) =>
    method(value, options?.canvas ? { ...options, canvas: fullCanvas(options.canvas) } : options);
  const setPage = index => {
    if (index === indexIn(full()) && page.id === (full()?.pages?.[index]?.id ?? null)) return;
    page = { id: full()?.pages?.[index]?.id ?? null, index };
    cache = null;
    listeners.forEach(listener => listener());
  };
  // Undo and Redo show the page they changed.
  const travel = direction => () => {
    const before = full();
    if (!base[direction]()) return false;
    setPage(changedPage(before, full(), indexIn(full())));
    return true;
  };
  return Object.freeze({
    ...base,
    getSnapshot: () => viewOf(full()),
    getDraft: () => structuredClone(viewOf(full())),
    subscribe(listener) {
      listeners.add(listener);
      const stop = base.subscribe(listener);
      return () => { listeners.delete(listener); stop(); };
    },
    commitCompletedOperation: (candidate, options) =>
      base.commitCompletedOperation(merged(full(), candidate), translated(options, full())),
    retryCompletedOperation: (make, options) => base.retryCompletedOperation(recovered => {
      const candidate = make(structuredClone(viewOf(recovered)));
      return candidate && merged(recovered, candidate);
    }, translated(options, full())),
    undo: travel('undo'),
    redo: travel('redo'),
    getBackupSnapshot: candidate => base.getBackupSnapshot(candidate && merged(full(), candidate)),
    createComposition: withFullCanvas(base.createComposition),
    switchComposition: withFullCanvas(base.switchComposition),
    renameComposition: withFullCanvas(base.renameComposition),
    leaveSpace: withFullCanvas(base.leaveSpace),
    getFullSnapshot: full,
    // The whole scape with this page as the editor has it now.
    getFullDraft: draft => merged(full(), draft),
    commitFullOperation: base.commitCompletedOperation,
    getPage: () => indexIn(full()),
    setPage,
  });
}

function changedPage(before, after, current) {
  if (!after.pages) return 0;
  const added = after.pages.findIndex(item => !before.pages?.some(old => old.id === item.id));
  if (added >= 0 && before.pages) return added;
  const changed = new Set();
  const compare = read => {
    const old = new Map((read(before) || []).map(item => [item.id, item]));
    for (const item of read(after) || []) if (!same(old.get(item.id), item)) changed.add(compositionPageOf(after, item.id));
  };
  for (const key of ARTWORK_KEYS) {
    compare(value => value[key]);
    compare(value => value.canvas[key]);
  }
  compare(value => value.cells);
  return !changed.size || changed.has(current) ? current : Math.min(...changed);
}

import { publishedCompositionEntries } from '../../src/profileDocument/domain/publishedCanvases.js';
import { publishedPresentationSnapshot } from '../../src/presentation/presentationSources.js';

export function spaceLayout(document) {
  const snapshot = publishedPresentationSnapshot(document);
  const entries = publishedCompositionEntries(document);
  const matches = entries.filter(item => /kuka|kooka/i.test(item.name));
  const series = matches.length ? matches : entries.slice(0, Math.ceil(entries.length / 2));
  const other = entries.filter(item => !series.includes(item));
  const folders = [
    { id: 'kukabura', name: 'Kukabura', defaultView: 'list', itemIds: series.map(item => item.id) },
    { id: 'works', name: 'Other works', defaultView: 'grid', itemIds: other.map(item => item.id) },
  ];
  const byId = new Map(snapshot.entries.map(entry => [entry.id, entry]));
  if (document.reception) byId.set('reception', {
    id: 'reception', name: 'Bento', draft: { profileAddress: snapshot.profileAddress, grids: [], composition: document.reception },
  });
  const texts = [...byId.values()].flatMap(({ draft }) => (draft.composition || draft).texts || []);
  const article = texts.flatMap(text => [text.article, ...(text.sceneLink?.passages || []).map(passage => passage.article)]).find(Boolean);
  return { entries, byId, folders, snapshot, article, featured: byId.get((other[0] || series[0])?.id) };
}

export function folderSession(address, folder) {
  const key = 'inscape.space-test.folder.' + address + '.' + folder.id;
  let saved = {};
  try { saved = JSON.parse(sessionStorage.getItem(key)) || {}; } catch { /* Storage can be disabled. */ }
  const memory = { cameras: new Map(), scroll: saved.scroll || {} };
  const settings = { wrap: false, quickView: true, viewportSize: 65, cardSize: 2,
    ...saved.settings, layout: ['list', 'grid'].includes(saved.settings?.layout) ? saved.settings.layout : folder.defaultView };
  function persist() {
    try { sessionStorage.setItem(key, JSON.stringify({ settings, scroll: memory.scroll })); }
    catch { /* In-memory browsing remains available. */ }
  }
  return { memory, settings, persist };
}

// Restoring a publication: published records become public, local records the
// publication does not have stay as private drafts. Records keep the order they
// have locally; records that exist only in the publication come after them.
export function restoreModuleRecords(published = [], local = []) {
  const byId = new Map(published.map(item => [item.id, item]));
  const restored = local.map(item => byId.has(item.id)
    ? { ...byId.get(item.id), visibility: 'PUBLIC' } : { ...item, visibility: 'PRIVATE' });
  const known = new Set(local.map(item => item.id));
  const added = published.filter(item => !known.has(item.id)).map(item => ({ ...item, visibility: 'PUBLIC' }));
  return structuredClone([...restored, ...added]);
}

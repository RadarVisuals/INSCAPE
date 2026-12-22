import { artworkLayers, ARTWORK_KEYS } from './artworkLayers.js';

// For a few days in December 2026 a scape could have several pages. A scape
// saved on this device with pages still opens: it keeps its first page.
export function firstPageOnly(content) {
  if (!Array.isArray(content.pages)) return content;
  const { pages, ...rest } = content, listed = new Set(pages[0].layers);
  const cells = content.cells.filter(cell => listed.has(cell.id));
  const ids = new Set([...listed, ...cells.flatMap(cell => cell.members)]);
  const mine = items => items.filter(item => ids.has(item.id));
  const layers = artworkLayers(content).flatMap(layer => {
    if (typeof layer === 'string') return ids.has(layer) ? [layer] : [];
    const children = layer.children.filter(id => ids.has(id));
    return children.length ? [{ ...layer, children }] : [];
  });
  const first = { ...rest, cells, canvas: { ...content.canvas }, artworkLayers: layers };
  for (const key of ARTWORK_KEYS) {
    if (content[key]) first[key] = mine(content[key]);
    if (content.canvas[key]) first.canvas[key] = mine(content.canvas[key]);
  }
  if (content.canvas.lockedLayerIds) first.canvas.lockedLayerIds = content.canvas.lockedLayerIds.filter(id => ids.has(id));
  if (content.canvasGroups) first.canvasGroups = content.canvasGroups.map(group =>
    ({ ...group, memberIds: group.memberIds.filter(id => ids.has(id)) })).filter(group => group.memberIds.length);
  if (content.arrangement) first.arrangement = { groups: content.arrangement.groups.filter(group => group.members.every(id => ids.has(id))) };
  if (content.links) first.links = content.links.filter(link => cells.some(cell => cell.content === link.id));
  return first;
}

// @ts-check
/** Native input may originate at a text node; only elements can be inspected. */
/** @param {EventTarget | null} target @returns {Element | null} */
export function spaceEventElement(target) {
  return target && 'closest' in target && 'matches' in target ? /** @type {Element} */ (target) : null;
}

/** A DOM attribute is a target only while its validated window is registered. */
/** @param {ReadonlyMap<import('../../types/studio.js').WindowId, HTMLElement>} entries @param {string | null | undefined} id
 * @returns {id is import('../../types/studio.js').WindowId} */
export function isRegisteredCompositionId(entries, id) {
  /** @type {ReadonlyMap<string, HTMLElement>} */ const lookup = entries;
  return typeof id === 'string' && lookup.has(id);
}
/** @param {ReadonlyMap<import('../../types/studio.js').WindowId, HTMLElement>} entries @param {string | null | undefined} id
 * @returns {import('../../types/studio.js').WindowId | null} */
export function registeredSpaceId(entries, id) {
  return isRegisteredCompositionId(entries, id) ? id : null;
}
/** @param {import('../../types/studio.js').ArtworkLayer} layer
 * @returns {layer is import('../../types/studio.js').ArtworkLayerGroup} */
export function isArtworkLayerGroup(layer) {
  return typeof layer !== 'string';
}
/** @param {string} key @returns {key is import('../../types/studio.js').ArrowKey} */
export function isSpaceArrowKey(key) {
  return ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].includes(key);
}

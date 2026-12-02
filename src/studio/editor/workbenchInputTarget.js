// @ts-check
/** Native input may originate at a text node; only elements can be inspected. */
/** @param {EventTarget | null} target @returns {Element | null} */
export function workbenchEventElement(target) {
  return target && 'closest' in target && 'matches' in target ? /** @type {Element} */ (target) : null;
}

/** A DOM attribute is a target only while its validated window is registered. */
/** @param {ReadonlyMap<import('../../types/workbench.js').WindowId, HTMLElement>} entries @param {string | null | undefined} id
 * @returns {id is import('../../types/workbench.js').WindowId} */
export function isRegisteredWorkbenchId(entries, id) {
  /** @type {ReadonlyMap<string, HTMLElement>} */ const lookup = entries;
  return typeof id === 'string' && lookup.has(id);
}
/** @param {ReadonlyMap<import('../../types/workbench.js').WindowId, HTMLElement>} entries @param {string | null | undefined} id
 * @returns {import('../../types/workbench.js').WindowId | null} */
export function registeredWorkbenchId(entries, id) {
  return isRegisteredWorkbenchId(entries, id) ? id : null;
}
/** @param {import('../../types/workbench.js').ArtworkLayer} layer
 * @returns {layer is import('../../types/workbench.js').ArtworkLayerGroup} */
export function isArtworkLayerGroup(layer) {
  return typeof layer !== 'string';
}
/** @param {string} key @returns {key is import('../../types/workbench.js').ArrowKey} */
export function isWorkbenchArrowKey(key) {
  return ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].includes(key);
}

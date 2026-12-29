import { textWindowRecovery } from '../../text/textEditRecovery.js';
import { normalizeWorkspace } from '../../../library/storage/libraryWorkspaceStorage.js';
import { readCompositionRecord } from '../readCompositionRecord.js';
import { normalizeProfileAddress } from '../../../library/config.js';
import { readWriting } from '../../../writing/domain/writingCollection.js';

export { pendingProfileText } from '../../text/textEditRecovery.js';

export function validateWorkspaceRows(rows, profile, verified = false) {
  if (rows.library !== null) {
    const source = JSON.parse(rows.library);
    const normalized = normalizeWorkspace(source, profile);
    // The normal reader tolerates malformed members. Never promote a migration
    // which would silently hide authored data in that reader.
    for (const field of ['folders', 'favorites', 'curatedAssetIds', 'curatedImageSelections', 'curatedSnapshots', 'categoryOrganization']) {
      if (source[field] !== undefined && !preserves(source[field], normalized[field] ?? {}))
        throw Error('Invalid saved Library ' + field + '.');
    }
  }
  // Once migrated, the Space owns its corrupt-record and backup restore UI.
  if (!verified && rows.compositions !== null) {
    const address = normalizeProfileAddress(profile);
    if (!address || readCompositionRecord(rows.compositions, address).state.status !== 'valid') throw Error('Invalid saved scape or article draft.');
  }
  // The same goes for Writing: one unreadable article never closes the scapes.
  if (!verified && rows.writing != null) readWriting(rows.writing, profile);
  if (rows.textRecovery !== null) {
    const stored = JSON.parse(rows.textRecovery);
    if (!Array.isArray(stored)) throw Error('Invalid text recovery record.');
    const contexts = textWindowRecovery(stored, profile) || [];
    if (contexts.some(pair => !Array.isArray(pair) || pair.length !== 2
      || typeof pair[0] !== 'string' || !pair[0].startsWith(profile + '/') || !Array.isArray(pair[1])
      || pair[1].some(entry => entry?.scope?.profile !== profile || !entry.scope.id
        || !entry.expected || !Object.hasOwn(entry, 'value') || typeof entry.failure?.message !== 'string'))) throw Error('Invalid text recovery record.');
  }
}
// Older valid rows may omit defaults that the current reader supplies.
function preserves(source, normalized) {
  if (source === normalized) return true;
  if (!source || !normalized || typeof source !== 'object' || typeof normalized !== 'object') return false;
  if (Array.isArray(source) !== Array.isArray(normalized) || Array.isArray(source) && source.length !== normalized.length) return false;
  return Object.keys(source).every(key => Object.hasOwn(normalized, key) && preserves(source[key], normalized[key]));
}

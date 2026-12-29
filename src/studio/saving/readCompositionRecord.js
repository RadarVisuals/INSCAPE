// @ts-check
import { keccak256, stringToHex } from 'viem';
import { currentStudioDraft } from './domain/studioComposition.js';
import { FIRST_COMPOSITION_ID, createCompositionCollection, isCompositionCollection, assertValidCompositionCollection,
  projectCompositionDraft, replaceCompositionDraft } from './domain/compositionCollection.js';
import { validateStudioDraft } from './domain/studioDraft.js';

/** @typedef {import('../../types/studio.js').WorkflowDraft} WorkflowDraft */
/** @typedef {import('../../types/studio.js').CompositionCollection} CompositionCollection */
/** @typedef {import('../../types/studio.js').CompositionId} CompositionId */
/** @typedef {import('../../types/studio.js').RecordState} RecordState */
/** @typedef {{draft: WorkflowDraft | null, record?: CompositionCollection, raw?: string | null, state: RecordState}} LoadedDraft */

export const STUDIO_RECORD_STATUS = Object.freeze({
  ABSENT: 'absent',
  VALID: 'valid',
  CORRUPT: 'corrupt',
  UNAVAILABLE: 'unavailable',
});

/** @param {unknown} candidate @param {string} profileAddress @returns {{value: WorkflowDraft | null, errors: {path: string, code: string, message?: string}[]}} */
export function validateStoredDraft(candidate, profileAddress) {
  const validation = validateStudioDraft(candidate);
  if (!validation.valid) return validation;
  return validation.value.profileAddress === profileAddress ? validation : {
    value: null, errors: [{ path: 'profileAddress', code: 'profile_mismatch' }],
  };
}

// Settings the editor no longer has: the grid background, the single profile
// card and the text layout options. A saved scape drops them, so it still opens.
const RETIRED_TEXT_STYLE = ['columns', 'columnGap', 'writingDirection', 'transform'];
const RETIRED_TILES = { profileCard: 'profile', elsewhere: 'elsewhere' };
function dropRetiredFields(content) {
  if (!content || typeof content !== 'object') return;
  delete content.surface; delete content.surfaceOpacity;
  const tiles = new Set();
  for (const cell of Array.isArray(content.cells) ? content.cells : []) {
    if (!cell || typeof cell !== 'object') continue;
    for (const [key, tile] of Object.entries(RETIRED_TILES)) if (cell[key] === true) { delete cell[key]; cell.tile ??= tile; }
    if (cell.pictureShape === 'round') cell.picture ??= { shape: 'round', zoom: 100, x: 50, y: 32 };
    delete cell.pictureShape;
    // An older editor could copy a profile tile. The first cell keeps it; a
    // copy becomes an ordinary cell the maker can delete.
    if (tiles.has(cell.tile)) { delete cell.tile; delete cell.profileLayout; delete cell.picture; }
    else if (cell.tile) tiles.add(cell.tile);
  }
  for (const text of Array.isArray(content.texts) ? content.texts : []) {
    delete text.pagination;
    const style = text.article?.appearance;
    if (style) RETIRED_TEXT_STYLE.forEach(key => delete style[key]);
    if (Array.isArray(text.article?.content?.content))
      text.article.content.content = text.article.content.content.filter(block => block?.type !== 'pageBreak');
  }
  for (const frame of Array.isArray(content.canvas?.texts) ? content.canvas.texts : []) delete frame.frames;
}

/**
 * What any older version of the editor saved, on the device or in a backup file,
 * in the form this version reads. The caller still has to validate it.
 * @param {any} saved
 */
export function withoutRetiredFields(saved) {
  const current = structuredClone(saved);
  if (isCompositionCollection(current)) {
    if (Array.isArray(current.compositions)) current.compositions.forEach(item => dropRetiredFields(item?.content));
    return current;
  }
  dropRetiredFields(current);
  // The Identity card once had a subtitle.
  const card = current?.identityPresentation?.card;
  if (card?.version === 1 && typeof card.subtitle === 'string' && card.subtitle.length <= 160) delete card.subtitle;
  return current;
}

/** @param {any} saved @returns {CompositionCollection} */
export function currentCollection(saved) {
  const current = withoutRetiredFields(saved);
  return isCompositionCollection(current) ? assertValidCompositionCollection(current) : createCompositionCollection(current);
}

/**
 * Decode one saved record. Only the local editor can supply a matching layout
 * for older flat drafts. Backups carry their own authored geometry.
 * @param {string} raw
 * @param {string} profile normalized profile address
 * @param {(draft: WorkflowDraft, id: CompositionId) => unknown} [readLayout]
 * @returns {LoadedDraft}
 */
export function readCompositionRecord(raw, profile, readLayout) {
  /** @param {WorkflowDraft} draft @param {CompositionId} id */
  const adopt = (draft, id) => {
    const layout = !Array.isArray(draft.cells) ? readLayout?.(draft, id) : undefined;
    return currentStudioDraft(draft, layout);
  };
  let reason = 'invalid_json';
  /** @type {RecordState['issues']} */ let issues = [];
  try {
    const candidate = withoutRetiredFields(JSON.parse(raw));
    reason = 'validation_failed';
    if (isCompositionCollection(candidate)) {
      let record = assertValidCompositionCollection(candidate);
      for (const item of record.compositions) record = replaceCompositionDraft(record, item.id, adopt(projectCompositionDraft(candidate, item.id), item.id));
      record = assertValidCompositionCollection(record);
      if (record.profileAddress !== profile) throw new Error('Profile mismatch');
      return { raw, record, draft: record.activeId === null ? null : projectCompositionDraft(record),
        state: Object.freeze({ status: STUDIO_RECORD_STATUS.VALID }) };
    }
    const validation = validateStoredDraft(adopt(candidate, FIRST_COMPOSITION_ID), profile);
    const draft = validation.value;
    issues = validation.errors.slice(0, 5).map(({ path, code, message }) => ({ path, code, message }));
    if (draft) return {
      raw,
      draft,
      state: Object.freeze({ status: STUDIO_RECORD_STATUS.VALID }),
    };
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'STUDIO_LAYOUT_UNAVAILABLE') return { raw, draft: null,
      state: Object.freeze({ status: STUDIO_RECORD_STATUS.UNAVAILABLE, reason: 'layout_read_failed', issues: [{ path: 'canvas', code: error.code, message: error.message }] }) };
    if (error instanceof Error && 'code' in error && error.code === 'STUDIO_DOCUMENT_CONFLICT') issues = [{ path: '$', code: error.code, message: error.message }];
    // Corruption is represented below without exposing the stored bytes.
  }
  return {
    raw,
    draft: null,
    state: Object.freeze({
      status: STUDIO_RECORD_STATUS.CORRUPT,
      reason,
      issues,
      fingerprint: keccak256(stringToHex(String(raw))),
    }),
  };
}

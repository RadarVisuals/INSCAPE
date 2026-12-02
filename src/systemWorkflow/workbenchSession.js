import { assertValidSystemWorkflowDraft } from './domain/systemWorkflowDraft.js';

const failure = (code, message) => Object.assign(new Error(message), { code });

// Saving the host layout does not edit the composition or shared profile content.
export function createWorkbenchSession({ store }) {
  const profile = store.getProfileAddress();
  function transact(makeCandidate, options = {}) {
    if (store.getProfileAddress() !== profile) throw failure('SYSTEM_WORKFLOW_OPERATION_STALE', 'This profile is no longer active.');
    const generation = store.getGeneration();
    const candidate = makeCandidate(store.getDraft());
    if (candidate === null) return false;
    const document = assertValidSystemWorkflowDraft(candidate);
    if (!store.commitCompletedOperation(document, { ...options, expectedGeneration: generation })) {
      throw failure('SYSTEM_WORKFLOW_OPERATION_STALE', 'The change could not be saved. Storage may be unavailable or the draft changed in another tab.');
    }
    return true;
  }
  return Object.freeze({
    saveWorkbench(workbench) {
      return transact(draft => ({ ...draft, workbench: structuredClone(workbench) }), { recordHistory: false });
    },
  });
}

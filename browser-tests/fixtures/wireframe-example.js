import { acquireProfileEditor } from '../../src/systemWorkflow/profileEditorLease.js';
import { createSystemWorkflowDraftStore } from '../../src/systemWorkflow/systemWorkflowDraftStore.js';
import { hydrateWorkspace, confirmWorkspaceSaved } from '../../src/workspace/profileWorkspace.js';
import { addShape } from '../../src/shapes/shapeSession.js';

// Only the demo creates these local works. A real host already has the selected work ID.
export async function prepareExampleWorks(profile, workB) {
  await hydrateWorkspace(profile);
  const lease = acquireProfileEditor(profile);
  try {
    if (await lease.ready !== 'editing') throw new Error('Close the other example editor and try again.');
    const store = createSystemWorkflowDraftStore({ profileAddress: profile, storage: localStorage, requireEditor: true });
    if (store.readWorkbench(workB)) return;
    if (store.getRecordState().status !== 'absent') throw new Error('This example workspace already contains different works.');
    if (!store.createWorkbench('Work B', { layout: 'canvas', generateId: () => workB.slice('workbench:'.length) }))
      throw new Error('Could not create the example work.');
    addShape(store.getWorkbenchScope(), profile, { position: { left: 80, top: 80 }, size: { width: 220, height: 140 } });
    if (!store.switchWorkbench('workbench:main') || !(await confirmWorkspaceSaved(profile)))
      throw new Error('Could not save the example works.');
  } finally {
    lease.stop();
  }
}

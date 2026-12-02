// Compile only: exercise the extracted input and transform exports themselves.
import { attachWorkbenchSelectionInput } from '../src/public/ownerSystemWorkflow/workbenchSelectionInput.js';
import { createWorkbenchTransformCommands } from '../src/public/ownerSystemWorkflow/workbenchTransformCommands.js';
import { registeredWorkbenchId } from '../src/public/ownerSystemWorkflow/workbenchInputTarget.js';
import { createWorkbenchGestures } from '../src/public/ownerSystemWorkflow/workbenchGestures.js';
import type {
  GestureResizeInput,
  GestureMoveInput,
  SelectionInputView,
  SelectionSnapshot,
  TransformCommandView,
  WorkbenchGestureInput,
  WorkbenchSelectionInput,
  WorkbenchSelectionInputCommands,
  WorkbenchTransformCommandInput,
  WindowId,
} from '../src/contracts/workbench.js';

declare const input: WorkbenchSelectionInput;
declare const transformInput: WorkbenchTransformCommandInput;
declare const view: TransformCommandView;
declare const inputView: SelectionInputView;
declare const pointer: PointerEvent;
declare const keyboard: KeyboardEvent;
declare const resize: GestureResizeInput;
declare const move: GestureMoveInput;
declare const gestureInput: WorkbenchGestureInput<SelectionSnapshot>;
declare const rawId: string;
const commands = createWorkbenchTransformCommands(transformInput);
const release = attachWorkbenchSelectionInput(input);
const gestures = createWorkbenchGestures(gestureInput);
gestures.beginMove(pointer, { ...move, focusTarget: input.host });
commands.beginDuplicate(pointer);
commands.beginMove(pointer, ['shape:one']);
commands.moveByKey(keyboard, view, ['text-frame:one'], 8);
commands.beginResize(pointer, 'se');
commands.resizeByKey(keyboard, 'nw');
release();
const id: WindowId | null = registeredWorkbenchId(view.entries, rawId);
if (id) commands.beginMove(pointer, [id]);
// Pointer-up always supplies the final event; ordinary resize commits may ignore it.
gestures.beginResize(pointer, { ...resize, commit: () => true });
gestures.beginResize(pointer, { ...resize, commit: finalPointer => finalPointer.clientX >= 0 });
// The routing adapter supplies the writer-bearing view only inside the command boundary.
const routed: WorkbenchSelectionInputCommands = {
  ...input.readCommands(),
  moveByKey: (event, ids, step) => commands.moveByKey(event, transformInput.readView(), ids, step),
};
attachWorkbenchSelectionInput({ ...input, readCommands: () => routed, readView: () => viewAsInput() });
function viewAsInput(): SelectionInputView {
  return inputView;
}

type IsUnchecked<T> = 0 extends 1 & T ? true : false;
const commandsChecked: IsUnchecked<typeof commands> = false;
const releaseChecked: IsUnchecked<typeof release> = false;
const identityChecked: IsUnchecked<typeof id> = false;

// @ts-expect-error Input routing never receives authored mutation methods.
input.readView().store?.commitCompletedOperation(input.readView().content);
// @ts-expect-error Input cells expose selection intent, not the scoped writer.
input.readCells()?.store;
// @ts-expect-error The input view cannot substitute for a command's authored ports.
commands.moveByKey(keyboard, inputView, ['shape:one'], 8);
// @ts-expect-error A navigation command cannot replace current transform geometry.
createWorkbenchTransformCommands({ ...transformInput, readView: () => inputView });
// @ts-expect-error A workbench identity is not a selectable window.
commands.beginMove(pointer, ['workbench:other']);
// @ts-expect-error DOM attributes require registry validation before becoming IDs.
commands.beginMove(pointer, [rawId]);
// @ts-expect-error Keyboard movement accepts a numeric step.
commands.moveByKey(keyboard, view, ['shape:one'], '8');
// @ts-expect-error A pointer event carries the duplicate source target and position.
commands.beginDuplicate(keyboard);
// @ts-expect-error Selection resize has corners, not edges.
commands.beginResize(pointer, 'n');
// @ts-expect-error Keyboard resizing needs a keyboard event.
commands.resizeByKey(pointer, 'se');
// @ts-expect-error User-facing errors are strings.
createWorkbenchTransformCommands({ ...transformInput, reportError: (message: number) => {} });
// @ts-expect-error Visual preview is a frame or cancellation.
transformInput.previewMarquee(true);
// @ts-expect-error The command resolver cannot return an absent mounted view.
createWorkbenchTransformCommands({ ...transformInput, readView: () => null });
// @ts-expect-error Input attachment requires the actual canvas host.
attachWorkbenchSelectionInput({ ...input, host: null });
// @ts-expect-error Selection focus must report whether navigation accepted the request.
attachWorkbenchSelectionInput({ ...input, focusModules: () => 'accepted' });
// @ts-expect-error Input commands cannot receive or forward a writer-bearing view argument.
input.readCommands().moveByKey(keyboard, view, ['shape:one'], 8);
const cells = transformInput.readCells()!;
const asyncCells = { ...cells, store: { ...cells.store, duplicateLayers: async () => ['shape:copy'] } };
// @ts-expect-error Duplication completes synchronously before selection changes.
createWorkbenchTransformCommands({ ...transformInput, readCells: () => asyncCells });
// @ts-expect-error The engine always passes a final pointer, never a keyboard event.
gestures.beginResize(pointer, { ...resize, commit: (finalPointer: KeyboardEvent) => true });
// @ts-expect-error The engine cannot await a resize commit.
gestures.beginResize(pointer, { ...resize, commit: async () => true });
// @ts-expect-error A resize adapter can rely on the final pointer argument being present.
resize.commit();
// @ts-expect-error Caller must handle a DOM identity that is no longer registered.
const missingId: WindowId = registeredWorkbenchId(view.entries, rawId);
// @ts-expect-error Identity refinement requires a registry whose keys are validated window IDs.
registeredWorkbenchId(new Map<string, HTMLElement>(), rawId);
// @ts-expect-error Input release has no gesture or commit arguments.
release(pointer);

void [commandsChecked, releaseChecked, identityChecked];

// @ts-expect-error Keyboard focus ownership requires a live element port, never a DOM ID string.
gestures.beginMove(pointer, { ...move, focusTarget: 'image:one' });

export function clearEditorDocumentSelection() {
  const selection = globalThis.getSelection?.();
  if (selection?.rangeCount) selection.removeAllRanges();
}

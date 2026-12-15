import { EditorState } from '@tiptap/pm/state';

// Text that arrives from outside the editor (the Studio's own undo, another
// tab, a restored backup) becomes the editor's new starting point. Its local
// undo history describes the text that was replaced, so it is dropped: undoing
// it would bring that text back as a new edit and wipe the Studio's redo.
export function replaceEditorText(editor, content) {
  if (editor.state.doc.eq(editor.schema.nodeFromJSON(content))) return;
  editor.commands.setContent(content, { emitUpdate: false });
  const { doc, plugins, selection } = editor.state;
  editor.view.updateState(EditorState.create({ doc, plugins, selection }));
}

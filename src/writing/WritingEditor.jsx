import { useEffect, useRef } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import { articleExtensions } from '../studio/text/articleExtensions.js';
import { pastePlainText } from '../studio/text/plainTextPaste.js';
import { replaceEditorText } from '../studio/text/replaceEditorText.js';

// The body of an article. Formatting comes from the keyboard (Ctrl+B, Ctrl+I,
// "## " for a heading, "> " for a quote, "- " for a list) and a few quiet buttons.
export default function WritingEditor({ content, onChange, onEditor, label = 'Article text', holdText = false }) {
  const latest = useRef(onChange);
  latest.current = onChange;
  const editor = useEditor({
    extensions: articleExtensions,
    content,
    editorProps: {
      attributes: { class: 'writing-body', 'aria-label': label, role: 'textbox', 'aria-multiline': 'true' },
      handlePaste: pastePlainText,
    },
    onUpdate: ({ editor: current }) => latest.current(current.getJSON()),
  });
  useEffect(() => {
    onEditor?.(editor);
    return () => onEditor?.(null);
  }, [editor, onEditor]);
  // Another tab or a restored backup can change the stored text underneath.
  // Text that could not be saved yet is never replaced by the stored one.
  useEffect(() => {
    if (!editor || editor.isDestroyed || holdText) return;
    replaceEditorText(editor, content);
  }, [editor, content, holdText]);
  if (!editor) return <p role="status">Opening the page…</p>;
  return <div className="writing-body-host">
    <EditorContent editor={editor} />
    {editor.isEmpty && <span className="writing-placeholder" aria-hidden="true">Start writing…</span>}
  </div>;
}

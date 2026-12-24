import { useEffect, useRef } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import { pastePlainText } from '../studio/text/plainTextPaste.js';
import { replaceEditorText } from '../studio/text/replaceEditorText.js';
import { writingExtensions } from './writingExtensions.js';
import { cleanPastedHtml } from './writingPaste.js';

// Text with formatting goes on to the editor, cleaned; plain text keeps its
// lines. A copied picture holds no words and must not wipe a selection;
// a work copied within Writing does come along.
function pasteWriting(view, event) {
  const html = event.clipboardData?.getData('text/html');
  if (!html) return pastePlainText(view, event);
  const holder = document.createElement('template');
  holder.innerHTML = cleanPastedHtml(html);
  if (holder.content.textContent.trim() || holder.content.querySelector('hr, figure')) return false;
  event.preventDefault();
  return true;
}

// The body of an article. Formatting comes from the keyboard (Ctrl+B, Ctrl+I,
// "## " for a heading, "> " for a quote, "- " for a list) and a few quiet buttons.
export default function WritingEditor({ content, onChange, onEditor, label = 'Article text', holdText = false }) {
  const latest = useRef(onChange);
  latest.current = onChange;
  const editor = useEditor({
    extensions: writingExtensions,
    content,
    editorProps: {
      attributes: { class: 'writing-body', 'aria-label': label, role: 'textbox', 'aria-multiline': 'true' },
      handlePaste: pasteWriting,
      transformPastedHTML: cleanPastedHtml,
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

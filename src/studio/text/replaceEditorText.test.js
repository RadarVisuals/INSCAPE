import test from 'node:test';
import assert from 'node:assert/strict';
import { Editor } from '@tiptap/core';
import { history, undoDepth } from '@tiptap/pm/history';
import { articleExtensions } from './articleExtensions.js';
import { replaceEditorText } from './replaceEditorText.js';

const doc = text => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });

test('text replaced from outside the editor cannot be undone back inside it', t => {
  const editor = new Editor({ element: null, extensions: articleExtensions, content: doc('A') });
  editor.registerPlugin(history());
  t.after(() => editor.destroy());
  editor.view.dispatch(editor.state.tr.insertText('B', 2));
  assert.equal(editor.getText(), 'AB');
  assert.equal(undoDepth(editor.state), 1);
  // The Studio's undo puts back A.
  replaceEditorText(editor, doc('A'));
  assert.equal(editor.getText(), 'A');
  assert.equal(undoDepth(editor.state), 0);
  assert.equal(editor.commands.undo(), false);
  assert.equal(editor.getText(), 'A');
  // Typing afterwards is undoable as usual.
  editor.view.dispatch(editor.state.tr.insertText('C', 2));
  assert.equal(editor.commands.undo(), true);
  assert.equal(editor.getText(), 'A');
});

test('text that already matches leaves the history alone', t => {
  const editor = new Editor({ element: null, extensions: articleExtensions, content: doc('A') });
  editor.registerPlugin(history());
  t.after(() => editor.destroy());
  editor.view.dispatch(editor.state.tr.insertText('B', 2));
  replaceEditorText(editor, doc('AB'));
  assert.equal(undoDepth(editor.state), 1);
});

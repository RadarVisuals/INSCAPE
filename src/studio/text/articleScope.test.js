import assert from 'node:assert/strict';
import test from 'node:test';
import { CommandManager, commands as coreCommands, getSchema } from '@tiptap/core';
import { Color } from '@tiptap/extension-text-style/color';
import { FontFamily } from '@tiptap/extension-text-style/font-family';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import { articleExtensions } from './articleExtensions.js';
import { chainInScope, editorScope, scopeHasMark } from './articleScope.js';
import { ArticleTextStyle, ArticleTypography, selectedTypography } from './articleTypography.js';

const extensions = [...articleExtensions, ArticleTextStyle, FontFamily, Color, ArticleTypography];
const schema = getSchema(extensions);
const paragraph = value => ({ type: 'paragraph', content: value ? [{ type: 'text', text: value }] : [] });

// The part of a Tiptap editor its commands use, without a page to draw on.
function editorWith(content, from, to = from) {
  const doc = schema.nodeFromJSON({ type: 'doc', content });
  const selection = TextSelection.create(doc, from, to);
  const editor = { schema, state: EditorState.create({ schema, doc, selection }) };
  const commands = { ...coreCommands };
  for (const extension of extensions) {
    const { name, options, config } = extension;
    Object.assign(commands, config.addCommands?.call({ name, options, editor, type: schema.marks[name] }));
  }
  editor.extensionManager = { commands };
  return editor;
}
function apply(editor, step) {
  const { tr } = editor.state;
  const chain = new CommandManager({ editor, state: editor.state }).createChain(tr);
  chainInScope(chain, editor.state, step).run();
  editor.state = editor.state.apply(tr);
}
function sizes(editor) {
  const found = [];
  editor.state.doc.descendants(node => {
    if (node.isText) found.push([node.text, node.marks.find(mark => mark.type.name === 'textStyle')?.attrs.fontSize ?? null]);
  });
  return found;
}

test('with only a caret a size applies to the whole text and the caret stays', () => {
  const editor = editorWith([paragraph('First'), paragraph('Second')], 3);
  apply(editor, chain => chain.setArticleTypography('fontSize', 40));
  assert.deepEqual(sizes(editor), [['First', 40], ['Second', 40]]);
  assert.equal(editor.state.selection.from, 3);
  assert.equal(editor.state.selection.empty, true);
  assert.deepEqual(selectedTypography(editor, 'fontSize'), { value: 40, mixed: false, hasOverride: true });
});

test('selected words keep the change to themselves', () => {
  const editor = editorWith([paragraph('First'), paragraph('Second')], 1, 6);
  apply(editor, chain => chain.setArticleTypography('fontSize', 40).toggleBold());
  assert.deepEqual(sizes(editor), [['First', 40], ['Second', null]]);
  assert.equal(scopeHasMark(editor, 'bold'), true);
  editor.state = editor.state.apply(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 2)));
  assert.equal(scopeHasMark(editor, 'bold'), false);
  assert.equal(selectedTypography(editor, 'fontSize').mixed, true);
});

test('an empty text keeps the choice for what is typed next', () => {
  const editor = editorWith([paragraph('')], 1);
  assert.equal(editorScope(editor).empty, true);
  apply(editor, chain => chain.setArticleTypography('fontSize', 40));
  assert.equal(selectedTypography(editor, 'fontSize').value, 40);
  assert.equal(editor.state.storedMarks.length, 1);
});

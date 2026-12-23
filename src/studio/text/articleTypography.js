import { CommandManager, Extension } from '@tiptap/core';
import { TextStyle } from '@tiptap/extension-text-style/text-style';
import { closeHistory } from '@tiptap/pm/history';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { articleScope, chainInScope, eachScopeMarks, editorScope } from './articleScope.js';
import { ARTICLE_FONTS, textAppearance, validArticleFontSize, validArticleTracking } from './domain/article.js';

const properties = {
  fontSize: { css: 'font-size', unit: 'px', valid: validArticleFontSize },
  letterSpacing: { css: 'letter-spacing', unit: 'em', valid: validArticleTracking },
};

// The stock cleanup treats numeric zero as empty. Tracking 0 is an explicit
// value, so all typography commands use this null-aware cleanup instead.
export const ArticleTextStyle = TextStyle.extend({
  addCommands() {
    return { ...this.parent?.(), removeEmptyTextStyle: () => ({ tr }) => {
      const { from, to, empty, $from } = tr.selection;
      const hasStyle = marks => marks.some(mark => mark.type === this.type && Object.values(mark.attrs).some(value => value != null && value !== ''));
      if (empty) {
        if (!hasStyle(tr.storedMarks || $from.marks())) tr.removeStoredMark(this.type);
      } else tr.doc.nodesBetween(from, to, (node, pos) => {
        if (node.isInline && !hasStyle(node.marks)) tr.removeMark(Math.max(pos, from), Math.min(pos + node.nodeSize, to), this.type);
      });
      return true;
    } };
  },
});

// Font browsing only decorates the view. The document and its history retain the authored marks.
const fontPreviewKey = new PluginKey('articleFontPreview');

export function activeArticleFontPreview(editor) {
  return editor && !editor.isDestroyed ? fontPreviewKey.getState(editor.state) : null;
}

// Measure the same marks that choosing this face would write, on a detached transaction.
export function articleContentWithFont(editor, family) {
  const tr = editor.state.tr;
  const chain = new CommandManager({ editor, state: editor.state }).createChain(tr);
  chainInScope(chain, editor.state, current => current.setFontFamily(family)).run();
  return tr.doc.toJSON();
}

export function previewArticleFont(editor, family) {
  if (!editor || editor.isDestroyed) return;
  const { state } = editor;
  const next = editor.isEditable && !editorScope(editor).empty ? family : null;
  if (fontPreviewKey.getState(state) !== next) {
    editor.view.dispatch(state.tr.setMeta(fontPreviewKey, next).setMeta('addToHistory', false));
  }
}

export const ArticleTypography = Extension.create({
  name: 'articleTypography',
  addProseMirrorPlugins() {
    return [new Plugin({
      key: fontPreviewKey,
      state: {
        init: () => null,
        apply(tr, previous) {
          if (tr.docChanged || tr.selectionSet) return null;
          const family = tr.getMeta(fontPreviewKey);
          return family === undefined ? previous : family;
        },
      },
      props: {
        decorations(state) {
          const family = fontPreviewKey.getState(state);
          if (!family) return null;
          const { from, to } = articleScope(state.doc, state.selection);
          return DecorationSet.create(state.doc, [
            Decoration.inline(from, to, { style: `font-family: "${family}"` }),
          ]);
        },
      },
    })];
  },
  addGlobalAttributes() {
    return [{ types: ['textStyle'], attributes: Object.fromEntries(Object.entries(properties).map(([name, property]) => [name, {
      default: null,
      parseHTML: element => {
        const raw = element.style.getPropertyValue(property.css);
        const value = raw.endsWith(property.unit) ? Number(raw.slice(0, -property.unit.length)) : NaN;
        return property.valid(value) ? value : null;
      },
      renderHTML: attrs => attrs[name] == null ? {} : { style: `${property.css}: ${attrs[name]}${property.unit}` },
    }])) }];
  },
  addCommands() {
    return { setArticleTypography: (name, value) => ({ chain, tr }) => {
      const property = properties[name];
      if (!property || value !== null && !property.valid(value)) return false;
      closeHistory(tr);
      return chain().setMark('textStyle', { [name]: value }).removeEmptyTextStyle().run();
    } };
  },
});

const textStyleOf = marks => marks.find(mark => mark.type.name === 'textStyle')?.attrs;

export function selectedTypography(editor, name) {
  const values = new Set();
  eachScopeMarks(editor, marks => values.add(textStyleOf(marks)?.[name] ?? null));
  return { value: values.size === 1 ? [...values][0] : null, mixed: values.size > 1,
    hasOverride: [...values].some(value => value != null) };
}

export function selectedCharacterStyle(editor) {
  const values = new Set();
  eachScopeMarks(editor, marks => {
    const names = ['bold', 'italic'].filter(name => marks.some(mark => mark.type.name === name));
    values.add(names.join('-') || 'regular');
  });
  return values.size > 1 ? '' : [...values][0] || 'regular';
}

// Derive the displayed font from the same article/heading defaults as the
// renderer. A mixed selection must not pretend that its first font applies to all.
export function selectedFont(editor, article) {
  const base = ARTICLE_FONTS.find(font => font.id === article.font).family;
  const styles = textAppearance(article).textStyles;
  const fonts = new Set(), defaults = new Set();
  let hasOverride = false;
  eachScopeMarks(editor, (marks, parent) => {
    const fallback = (parent.type.name === 'heading' && styles?.[`h${parent.attrs.level}`]?.fontFamily) || base;
    const explicit = textStyleOf(marks)?.fontFamily;
    fonts.add(explicit || fallback); defaults.add(fallback); hasOverride ||= Boolean(explicit);
  });
  const defaultFont = defaults.size === 1 && ARTICLE_FONTS.find(font => font.family === [...defaults][0]);
  return { value: fonts.size > 1 ? '' : [...fonts][0] || base, hasOverride,
    resetLabel: defaultFont ? `Use default font (${defaultFont.label})` : 'Use default fonts' };
}

// A mixed selection cannot be restored by applying one numeric value. Retain
// its original marks only for the lifetime of the numeric field interaction.
export function captureArticleTypography(editor) {
  const { from, to, empty } = editorScope(editor), { selection } = editor.state;
  const type = editor.schema.marks.textStyle;
  const stored = empty ? (editor.state.storedMarks || editor.state.selection.$from.marks()).find(mark => mark.type === type) : null;
  const ranges = [];
  if (!empty) editor.state.doc.nodesBetween(from, to, (node, position) => {
    if (node.isText) ranges.push({ from: Math.max(from, position), to: Math.min(to, position + node.nodeSize), mark: node.marks.find(mark => mark.type === type) });
  });
  return () => {
    if (editor.isDestroyed || !editor.state.selection.eq(selection)) return;
    const tr = closeHistory(editor.state.tr);
    if (empty) { tr.removeStoredMark(type); if (stored) tr.addStoredMark(stored); }
    for (const range of ranges) { tr.removeMark(range.from, range.to, type); if (range.mark) tr.addMark(range.from, range.to, range.mark); }
    editor.view.dispatch(tr);
  };
}

import { COLOUR_PREVIEW } from './articleColourGesture.js';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { EditorSelectMenu } from '../editor/EditorWorkspaceControls.jsx';
import { EditorContent, useEditor, NodeViewWrapper, ReactNodeViewRenderer } from '@tiptap/react';
import { Node } from '@tiptap/core';
import { pastePlainText } from './plainTextPaste.js';
import { replaceEditorText } from './replaceEditorText.js';
import { articleExtensions } from './articleExtensions.js';
import { FontFamily } from '@tiptap/extension-text-style/font-family';
import { Color } from '@tiptap/extension-text-style/color';
import { ARTICLE_FONTS, ARTICLE_FONT_SIZE, ARTICLE_TRACKING, ARTICLE_BLOCK_SPACING, ARTICLE_LINE_HEIGHT, textAppearance, textContentStyle, textTitleStyle } from './domain/article.js';
import { ArticleArtwork } from './ArticleView.jsx';
import { ArticleAlignment } from './articleAlignment.js';
import { ArticleSpacing, articleLineToSeparate, selectedBlockSpacing, captureArticleSpacing } from './articleSpacing.js';
import { ArticleTextStyle, ArticleTypography, activeArticleFontPreview, articleContentWithFont, previewArticleFont, selectedFont, selectedTypography, selectedCharacterStyle, captureArticleTypography } from './articleTypography.js';
import { editorScope, formatScope, scopeHasMark } from './articleScope.js';
import TextLinkTool from './TextLinkTool.jsx';
import TextTypographyInput, { TitleTypographyInput } from './TextTypographyInput.jsx';
import EditorToolbarPopover from '../editor/EditorToolbarPopover.jsx';
import { insertArticleArtwork, moveArticleArtwork } from './articleArtworkEditing.js';
import { Bold, Italic, MoveHorizontal, Underline, Strikethrough, Quote, List, ListOrdered, Undo2 as Undo, Redo2 as Redo, AlignLeft, AlignCenter, AlignRight, AlignJustify, X } from 'lucide-react';
const formattingIcons = { Bold, Italic, Underline, Strikethrough, Quote, Bullets: List, Numbered: ListOrdered, Undo, Redo, 'Align left': AlignLeft, 'Align center': AlignCenter, 'Align right': AlignRight };

function ArtworkEditor({ node }) {
  return <NodeViewWrapper contentEditable={false} data-drag-handle="" className="text-artwork-editor">
    <ArticleArtwork attrs={node.attrs} />
  </NodeViewWrapper>;
}
const Artwork = Node.create({ name: 'artwork', group: 'block', atom: true, draggable: true,
  addCommands: () => ({ insertArticleArtwork }),
  addAttributes: () => ({ asset: { default: null }, alt: { default: '' }, caption: { default: '' } }),
  parseHTML: () => [], renderHTML: () => ['figure', { 'data-inscape-artwork': '' }],
  addNodeView: () => ReactNodeViewRenderer(ArtworkEditor),
});
export default function ArticleEditor({ article, onChange, onEditor, disabled, controlsHost, quickToolsHost, quickColor, onFitFontPreview, sharedColour = false, containerOwned = false, titlePlaceholder = true }) {
  const latest = useRef({ article, onChange }); latest.current = { article, onChange };
  const fontRequest = useRef(0), linkButton = useRef(null);
  const [focusedPart, setFocusedPart] = useState(null);
  const [, rerender] = useState(0);
  const editor = useEditor({
    extensions: [...articleExtensions, ArticleTextStyle, FontFamily, Color, Artwork, ArticleAlignment, ArticleSpacing, ArticleTypography],
    content: article.content, editable: !disabled,
    editorProps: { attributes: { class: 'text-document text-document-body text-editor-content', 'aria-label': 'Article text', role: 'textbox', 'aria-multiline': 'true',
      spellcheck: 'false', autocorrect: 'off', autocapitalize: 'off' },
      handlePaste: pastePlainText },
    onUpdate: ({ editor: current, transaction }) => { if (!transaction.getMeta(COLOUR_PREVIEW)) latest.current.onChange({ ...latest.current.article, content: current.getJSON() }); },
    onSelectionUpdate: () => rerender(n => n + 1), onTransaction: () => rerender(n => n + 1),
  });
  useLayoutEffect(() => () => { fontRequest.current += 1; }, [editor, quickToolsHost, disabled, focusedPart]);
  useEffect(() => { onEditor?.(editor?.isDestroyed ? null : editor); return () => onEditor?.(null); }, [editor, onEditor]);
  // Read/Write and suspension change interaction, not authored content. Tiptap's
  // default update event would otherwise save (and clear recovery) on reopening.
  useEffect(() => { if (editor && !editor.isDestroyed) editor.setEditable(!disabled, false); }, [editor, disabled]);
  useEffect(() => {
    if (editor && !editor.isDestroyed) replaceEditorText(editor, article.content);
  }, [editor, article.content]);
  const previewFont = useCallback(family => previewArticleFont(editor, family), [editor]);
  const previewFamily = activeArticleFontPreview(editor);
  useEffect(() => {
    if (!previewFamily || !onFitFontPreview) return;
    let cancelled = false;
    const fit = () => {
      if (cancelled || activeArticleFontPreview(editor) !== previewFamily) return;
      onFitFontPreview({ ...latest.current.article, content: articleContentWithFont(editor, previewFamily) });
    };
    const fonts = editor.view.dom.ownerDocument.fonts;
    // Measure outside React's commit, once the candidate's glyphs are available.
    Promise.resolve(fonts?.load(`16px "${previewFamily}"`)).then(fit, fit);
    return () => { cancelled = true; onFitFontPreview(null); };
  }, [editor, previewFamily, onFitFontPreview]);
  if (!editor || editor.isDestroyed) return <p role="status">Opening editor…</p>;
  const alignmentActive = value => editor.isActive({ textAlign: value }) || value === 'left' && editor.isActive({ textAlign: null });
  const justification = ['justify-left', 'justify-center', 'justify-right', 'justify-all'].find(alignmentActive) || '';
  const command = (name, action, active = false, className = 'workflow-tactile-control workflow-tactile-control--quiet') => {
    const Icon = formattingIcons[name];
    return <button className={className} type="button" key={name} aria-label={name} title={name} aria-pressed={['Undo', 'Redo'].includes(name) ? undefined : active}
      disabled={disabled || name === 'Undo' && !editor.can().undo() || name === 'Redo' && !editor.can().redo()}
      onMouseDown={e => e.preventDefault()} onClick={action}><Icon /></button>;
  };
  const appearance = textAppearance(article);
  const scope = editorScope(editor);
  const openLinkWithKey = event => {
    if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== 'k') return;
    event.preventDefault();
    linkButton.current?.click();
  };
  const setTypography = (name, value) => formatScope(editor, chain => chain.setArticleTypography(name, value), { focus: false });
  const font = selectedFont(editor, article);
  const characterStyle = selectedCharacterStyle(editor);
  function chooseFont(family) {
    const request = ++fontRequest.current;
    const apply = () => formatScope(editor, chain => chain.setFontFamily(family));
    const fonts = editor.view.dom.ownerDocument.fonts;
    const face = `16px "${family}"`;
    if (!quickToolsHost || !fonts || fonts.check(face)) return apply();

    // Grid fits the frame in the same edit. Measure the chosen face on its first use.
    const { doc, selection, storedMarks } = editor.state;
    const applyIfCurrent = () => {
      if (request !== fontRequest.current || editor.isDestroyed || !editor.isEditable) return;
      const current = editor.state;
      if (doc === current.doc && selection.eq(current.selection) && storedMarks === current.storedMarks) apply();
    };
    fonts.load(face).then(applyIfCurrent, applyIfCurrent);
  }
  const fontMenu = compact => <EditorSelectMenu flat compact aboveToolbar={compact} palette="editor" className={compact ? "editor-object-toolbar-button bento-text-font" : "workflow-tactile-control"} label={compact ? "Text font" : "Text font"} disabled={disabled} value={font.value}
    options={[...(!font.value ? [{ value: '', label: 'Mixed fonts', disabled: true }] : []), ...ARTICLE_FONTS.map(font => ({
      value: font.family, label: font.label, sampleFont: compact && scope.empty ? font.family : undefined,
    }))]}
    onPreview={compact ? previewFont : undefined} onChange={chooseFont} />;
  const sizeField = compact => <TextTypographyInput key={`size:${editor.state.selection.from}:${editor.state.selection.to}`} label="Size" compact={compact} accessibleLabel={compact ? "Font size" : "Text size"}
    {...selectedTypography(editor, 'fontSize')} limits={ARTICLE_FONT_SIZE} disabled={disabled}
    placeholder={String(appearance.fontSize)}
    onStart={() => captureArticleTypography(editor)}
    onChange={value => setTypography('fontSize', value)} onReturn={() => editor.commands.focus()}
    resetLabel="Use default text size" />;
  const trackingField = <TextTypographyInput key={`tracking:${editor.state.selection.from}:${editor.state.selection.to}`} label="Tracking" accessibleLabel="Text tracking"
    {...selectedTypography(editor, 'letterSpacing')} limits={ARTICLE_TRACKING} disabled={disabled}
    onStart={() => captureArticleTypography(editor)}
    onChange={value => setTypography('letterSpacing', value)} onReturn={() => editor.commands.focus()}
    resetLabel="Use default letter spacing" />;
  const lineHeightField = <TextTypographyInput key={`lineHeight:${editor.state.selection.from}:${editor.state.selection.to}`} label="Line height" accessibleLabel="Paragraph line spacing"
    {...selectedBlockSpacing(editor, 'lineHeight')} limits={ARTICLE_LINE_HEIGHT}
    disabled={disabled || !selectedBlockSpacing(editor, 'lineHeight').available}
    onStart={() => captureArticleSpacing(editor, 'lineHeight')}
    onChange={value => editor.commands.setArticleSpacing('lineHeight', value)} onReturn={() => editor.commands.focus()}
    resetLabel="Use default paragraph line spacing" />;
  const emphasis = className => <>
    {command('Bold', () => formatScope(editor, chain => chain.toggleBold()), scopeHasMark(editor, 'bold'), className)}
    {command('Italic', () => formatScope(editor, chain => chain.toggleItalic()), scopeHasMark(editor, 'italic'), className)}
  </>;
  const alignmentOptions = ['left', 'center', 'right'];
  const alignmentButtons = alignmentOptions.map(value => command(`Align ${value}`, () => editor.chain().focus().setArticleAlignment(value).run(), alignmentActive(value)));
  const AlignmentIcon = justification ? AlignJustify : alignmentActive('center') ? AlignCenter : alignmentActive('right') ? AlignRight : AlignLeft;
  const editingTitle = Boolean(article.title && (focusedPart === 'title' || (!focusedPart && editor.isEmpty)));
  return <>
    {quickToolsHost && !disabled && createPortal(<>
      {editingTitle ? <TitleTypographyInput {...{ article, onChange, disabled }} compact /> : <>
        {fontMenu(true)}{sizeField(true)}{emphasis('editor-object-toolbar-button')}
        {command('Underline', () => formatScope(editor, chain => chain.toggleUnderline()), scopeHasMark(editor, 'underline'), 'editor-object-toolbar-button')}
        <TextLinkTool editor={editor} triggerRef={linkButton} />
      </>}
      {!editingTitle && <EditorToolbarPopover label="Paragraph alignment" panelClassName="text-alignment-picker" trigger={<AlignmentIcon aria-hidden="true" />}>
        <div className="text-alignment-options">{[...alignmentOptions, 'justify-left'].map((value, index) => {
          const Icon = [AlignLeft, AlignCenter, AlignRight, AlignJustify][index];
          const label = value === 'justify-left' ? 'Justify' : `Align ${value}`;
          return <button key={value} type="button" className="editor-object-toolbar-button" aria-label={label} title={label}
            aria-pressed={value === 'justify-left' ? Boolean(justification) : alignmentActive(value)}
            onMouseDown={event => event.preventDefault()} onClick={event => {
              event.currentTarget.closest('[popover]').hidePopover();
              editor.chain().focus().setArticleAlignment(value).run();
            }}><Icon /></button>;
        })}</div>
      </EditorToolbarPopover>}
      {quickColor(editingTitle ? 'title' : 'body')}
      <EditorToolbarPopover label="Text spacing" trigger={<MoveHorizontal aria-hidden="true" />}>
        <strong>Spacing</strong><div className="bento-text-spacing">
          {editingTitle ? <TitleTypographyInput {...{ article, onChange, disabled }} tracking /> : <>{trackingField}{lineHeightField}</>}
        </div>
      </EditorToolbarPopover>
    </>, quickToolsHost)}
    {controlsHost && createPortal(<>
    <div className="text-toolbar" role="toolbar" aria-label="Text formatting">
      <span className="text-formatting-scope" title={scope.whole ? 'Select words to change only those.' : undefined}>
        {scope.whole ? 'Whole text' : scope.empty ? 'What you type next' : 'Selected words'}</span>
      <section className="text-tool-group" aria-label="Character formatting">
      <div className="text-selection-font">
        <div className="text-format-field"><span>Font</span>
          {fontMenu(false)}
        </div>
        <button className="workflow-tactile-control workflow-tactile-control--quiet" type="button" aria-label={font.resetLabel} title={font.resetLabel}
          disabled={disabled || !font.hasOverride} onMouseDown={event => event.preventDefault()}
          onClick={() => { fontRequest.current += 1; formatScope(editor, chain => chain.unsetFontFamily()); }}><X /></button>
      </div>
      <div className="text-format-field"><span>Style</span><EditorSelectMenu flat compact palette="editor" className="workflow-tactile-control" label="Text style" disabled={disabled} value={characterStyle}
        options={[...(!characterStyle ? [{ value: '', label: 'Mixed styles', disabled: true }] : []), { value: 'regular', label: 'Regular' }, { value: 'bold', label: 'Bold' }, { value: 'italic', label: 'Italic' }, { value: 'bold-italic', label: 'Bold italic' }]}
        onChange={value => {
          formatScope(editor, chain => {
            const weight = value.includes('bold') ? chain.setBold() : chain.unsetBold();
            return value.includes('italic') ? weight.setItalic() : weight.unsetItalic();
          });
        }} /></div>
      <div className="text-selection-size" role="group" aria-label="Text typography">
        {sizeField(false)}
      </div>
      {trackingField}
      <div className="text-toolbar-icons text-character-marks">
      {emphasis()}
      {command('Underline', () => formatScope(editor, chain => chain.toggleUnderline()), scopeHasMark(editor, 'underline'))}
      {command('Strikethrough', () => formatScope(editor, chain => chain.toggleStrike()), scopeHasMark(editor, 'strike'))}
      </div>
      </section>
      <section className="text-tool-group" aria-label="Paragraph formatting"><h3>Paragraph</h3>
      {lineHeightField}
      <div className="text-paragraph-alignment">
        <div className="text-toolbar-icons">{alignmentButtons}</div>
        <EditorSelectMenu flat compact palette="editor" className="workflow-tactile-control" label="Paragraph justification" disabled={disabled} value={justification}
          options={[{ value: '', label: 'Justify: off' }, { value: 'justify-left', label: 'Justify Left' }, { value: 'justify-center', label: 'Justify Center' }, { value: 'justify-right', label: 'Justify Right' }, { value: 'justify-all', label: 'Justify All' }]}
          onChange={value => editor.chain().focus().setArticleAlignment(value || 'left').run()} />
      </div>
      </section>
      <details className="text-inspector-section text-more-tools"><summary>More text tools</summary>
      <div className="text-toolbar-row text-block-row">
        <select aria-label="Paragraph style" disabled={disabled} value={editor.isActive('heading') ? editor.getAttributes('heading').level : 'paragraph'}
          onChange={e => e.target.value === 'paragraph' ? editor.chain().focus().setParagraph().run() : editor.chain().focus().setHeading({ level: Number(e.target.value) }).run()}>
          <option value="paragraph">Paragraph</option>{[1, 2, 3].map(n => <option key={n} value={n}>Heading {n}</option>)}
        </select>
        {!sharedColour && <div className="text-selection-colour">
          <label>Color<input aria-label="Text color" type="color" disabled={disabled}
            value={editor.getAttributes('textStyle').color || appearance.color}
            onChange={event => formatScope(editor, chain => chain.setColor(event.target.value))} /></label>
          <button className="workflow-tactile-control" type="button" aria-label="Use document text color" title="Use document text color" disabled={disabled || !editor.getAttributes('textStyle').color}
            onMouseDown={event => event.preventDefault()} onClick={() => formatScope(editor, chain => chain.unsetColor())}><X /></button>
        </div>}
      </div>
      <div className="text-toolbar-icons text-paragraph-marks">
        {command('Quote', () => editor.chain().focus().toggleBlockquote().run(), editor.isActive('blockquote'))}
        {command('Bullets', () => editor.chain().focus().toggleBulletList().run(), editor.isActive('bulletList'))}
        {command('Numbered', () => editor.chain().focus().toggleOrderedList().run(), editor.isActive('orderedList'))}
      </div>
      <div role="group" aria-label="Paragraph spacing">
        {articleLineToSeparate(editor.state.selection) && <div className="text-paragraph-line">
          <p>This line shares a paragraph.</p>
          <button className="workflow-tactile-control" type="button" disabled={disabled} onMouseDown={event => event.preventDefault()}
            onClick={() => editor.chain().focus().separateArticleLine().run()}>Separate this line</button>
        </div>}
        {['Before', 'After'].map(side => {
          const name = `space${side}`, spacing = selectedBlockSpacing(editor, name);
          return <TextTypographyInput key={`${name}:${editor.state.selection.from}:${editor.state.selection.to}`}
            label={`Paragraph ${side.toLowerCase()} (px)`} accessibleLabel={`Paragraph space ${side.toLowerCase()}`}
            {...spacing} limits={ARTICLE_BLOCK_SPACING} disabled={disabled || !spacing.available} placeholder="Automatic"
            onStart={() => captureArticleSpacing(editor, name)}
            onChange={value => editor.commands.setArticleSpacing(name, value)} onReturn={() => editor.commands.focus()}
            resetLabel={`Use automatic paragraph space ${side.toLowerCase()}`} />;
        })}
      </div>
      <div className="text-toolbar-icons">
        {command('Undo', () => editor.chain().focus().undo().run())}{command('Redo', () => editor.chain().focus().redo().run())}
      </div>
      </details>
    </div>
    {editor.isActive('artwork') && <section className="text-inline-form" aria-label="Selected artwork">
      {[-1, 1].map(direction => <button className="workflow-tactile-control" type="button" key={direction}
        disabled={disabled || !editor.can().command(moveArticleArtwork(direction))}
        onMouseDown={event => event.preventDefault()}
        onClick={() => { editor.commands.command(moveArticleArtwork(direction)); editor.commands.focus(); }}>
        Move artwork {direction < 0 ? 'up' : 'down'}
      </button>)}
      <label>Caption<input value={editor.getAttributes('artwork').caption} maxLength={2000} disabled={disabled} onChange={e => editor.commands.updateAttributes('artwork', { caption: e.target.value })} /></label>
      <label>Alternative text<input value={editor.getAttributes('artwork').alt} maxLength={1000} disabled={disabled} onChange={e => editor.commands.updateAttributes('artwork', { alt: e.target.value })} /></label>
      <button className="workflow-tactile-control" type="button" disabled={disabled} onClick={() => editor.chain().focus().deleteSelection().run()}>Remove artwork</button>
    </section>}
    </>, controlsHost)}
    <div className={`text-editor-page${appearance.compact ? ' text-document--compact' : ''}`} style={textContentStyle(article, { containerOwned })}
      onFocusCapture={event => { if (quickToolsHost) setFocusedPart(event.target.matches('.text-document-title') ? 'title' : 'body'); }}
      data-title-only={(!titlePlaceholder && Boolean(article.title) && editor.isEmpty) || undefined}>
      {(article.title || !disabled) && <textarea className="text-document-title" aria-label="Article title" placeholder="Title" rows={1}
        data-empty-optional-title={(!titlePlaceholder && !article.title) || undefined}
        spellCheck={false} autoCorrect="off" autoCapitalize="off" maxLength={160} disabled={disabled}
        style={textTitleStyle(article)} value={article.title}
        onChange={event => latest.current.onChange({ ...latest.current.article, title: event.target.value.replace(/[\r\n]+/g, ' ') })}
        onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); editor.commands.focus('start'); } }} />}
      <div className={`text-editor-body${!disabled && editor.isEmpty ? ' text-editor-body--empty' : ''}`}>
        <EditorContent editor={editor} onKeyDown={openLinkWithKey} />
        {!disabled && editor.isEmpty && <span className="text-editor-placeholder" aria-hidden="true">{titlePlaceholder ? 'Start writing…' : 'Type text…'}</span>}
      </div>
    </div>
  </>;
}

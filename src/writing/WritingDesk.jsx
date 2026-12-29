import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Bold, FilePlus2, Heading, ImagePlus, Italic, List, Quote } from 'lucide-react';
import useLibraryPicker from '../studio/useLibraryPicker.jsx';
import { ARTICLE_MAX_BYTES } from '../studio/text/domain/article.js';
import { useWorkspaceSaveLabel, useWorkspaceStatus } from '../studio/saving/workspace/WorkspaceBoundary.jsx';
import { changeArticle, INTRODUCTION_MAX_LENGTH } from './domain/writingCollection.js';
import WritingBook from './WritingBook.jsx';
import WritingEditor from './WritingEditor.jsx';
import WritingArtworkTools from './WritingArtworkTools.jsx';
import WritingLink from './WritingLink.jsx';
import { placeArtwork, selectedArtwork, startNewPage } from './writingExtensions.js';

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

const bytesOf = value => new TextEncoder().encode(JSON.stringify(value)).length;

function FormattingButton({ label, icon: Icon, active, onRun }) {
  return <button type="button" className="writing-format" aria-label={label} title={label} aria-pressed={active}
    onMouseDown={event => event.preventDefault()} onClick={onRun}><Icon size={16} aria-hidden="true" /></button>;
}

// Whether the last words are kept. It stands in the bar, off the page.
function SaveState({ profileAddress, message }) {
  const saving = useWorkspaceStatus(profileAddress)?.status === 'saving';
  const label = useWorkspaceSaveLabel(profileAddress, 'Saved');
  if (message) return <p className="writing-save" role="alert">{message}</p>;
  return <p className="writing-save" role="status" data-saving={saving || undefined}
    title="Your articles are kept in this browser. A backup takes them along.">{saving ? 'Saving…' : label}</p>;
}

// The desk: write on, and the words fall into pages.
export default function WritingDesk({ profileAddress, entry, update, onClose, state, useOnline, onPublish }) {
  const [editor, setEditor] = useState(null);
  const [, refresh] = useState(0);
  const [error, setError] = useState('');
  // Text the page holds but could not save. It stays on the page, and in the
  // message, until it saves; leaving without it takes a second press.
  const [unsavedBody, setUnsavedBody] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const title = useRef(null);

  const save = useCallback(change => {
    try {
      update(writing => {
        const current = writing.articles.find(item => item.id === entry.id);
        if (!current) throw new Error('This article no longer exists.');
        return changeArticle(writing, entry.id, change(current));
      });
      setError('');
      return true;
    } catch (cause) {
      setError(cause.message.includes('192 KiB') ? 'This article is too long to save. Split it into two articles.' : cause.message);
      return false;
    }
  }, [update, entry.id]);

  const saveContent = useCallback(content => {
    const saved = save(current => ({ article: { ...current.article, content } }));
    setUnsavedBody(!saved);
    if (saved) setLeaving(false);
  }, [save]);
  const unsavedMessage = leaving ? 'The newest text is not saved. Press Writing again to leave without it.'
    : 'This article is too long to save. Split it into two articles.';
  const message = unsavedBody ? unsavedMessage : error;

  const picker = useLibraryPicker({ profileAddress, side: 'right', onError: setError });
  const pickArtwork = () => picker.open('Choose a work for your article', asset => {
    const attrs = { asset, alt: asset.name, caption: '', layout: null };
    // Only its address and facts come along, but a long article can be full.
    if (bytesOf(editor.getJSON()) + bytesOf(attrs) > ARTICLE_MAX_BYTES - 4096) {
      throw new Error('This work is too large to fit in this article.');
    }
    editor.view.focus();
    placeArtwork(editor.state, editor.view.dispatch, attrs);
    setError('');
  });

  // Buttons show the formatting under the cursor, so follow the selection.
  useEffect(() => {
    if (!editor) return;
    const follow = () => refresh(value => value + 1);
    editor.on('selectionUpdate', follow);
    editor.on('transaction', follow);
    return () => { editor.off('selectionUpdate', follow); editor.off('transaction', follow); };
  }, [editor]);

  // A new article starts at its title. The parent mounts one desk per article.
  const startsUntitled = useRef(!entry.article.title);
  useEffect(() => { if (startsUntitled.current) title.current?.focus(); }, []);

  const run = command => () => command(editor.chain().focus()).run();
  const formatting = editor && [
    { label: 'Bold', icon: Bold, active: editor.isActive('bold'), onRun: run(chain => chain.toggleBold()) },
    { label: 'Italic', icon: Italic, active: editor.isActive('italic'), onRun: run(chain => chain.toggleItalic()) },
    { label: 'Heading', icon: Heading, active: editor.isActive('heading'), onRun: run(chain => chain.toggleHeading({ level: 2 })) },
    { label: 'Quote', icon: Quote, active: editor.isActive('blockquote'), onRun: run(chain => chain.toggleBlockquote()) },
    { label: 'List', icon: List, active: editor.isActive('bulletList'), onRun: run(chain => chain.toggleBulletList()) },
  ];

  const back = <button type="button" className="writing-back" onClick={() => {
      if (unsavedBody && !leaving) setLeaving(true);
      else onClose();
    }}><ArrowLeft size={16} aria-hidden="true" />Writing</button>;
  const artwork = editor && selectedArtwork(editor.state);
  const tools = <>
    {artwork ? <WritingArtworkTools key={editor.state.selection.from} editor={editor} artwork={artwork} /> :
    <div className="writing-formats" role="toolbar" aria-label="Formatting">
      {formatting?.map(button => <FormattingButton key={button.label} {...button} />)}
      {editor && <WritingLink editor={editor} />}
      {editor && <button type="button" className="writing-format" aria-label="Work from your Library" title="Work from your Library"
        onMouseDown={event => event.preventDefault()} onClick={pickArtwork}><ImagePlus size={16} aria-hidden="true" /></button>}
      {editor && <button type="button" className="writing-format" aria-label="New page" title="New page (Ctrl+Enter)"
        onMouseDown={event => event.preventDefault()} onClick={() => {
          startNewPage(editor.state, editor.view.dispatch);
          editor.view.focus();
        }}><FilePlus2 size={16} aria-hidden="true" /></button>}
    </div>}
    <SaveState profileAddress={profileAddress} message={message} />
  </>;

  const end = <>
    <button type="button" className="writing-publish" disabled={unsavedBody || state === 'online'}
      onClick={onPublish}>{state === 'online' ? 'Published' : 'Publish'}</button>
    {state === 'changed' && <p>Visitors still see the earlier version.</p>}
    {state === 'newer' && <p>There is a newer version online, published from another browser or computer.</p>}
    {state === 'unsure' && <p>This differs from what is online.</p>}
    {useOnline}
  </>;

  return <div className="writing-desk">
    <WritingBook editor={editor} entry={entry} back={back} tools={tools} end={end}>
      <time className="writing-date" dateTime={entry.createdAt}>{dateFormat.format(new Date(entry.createdAt))}</time>
      <textarea ref={title} className="writing-title" rows={1} maxLength={160} placeholder="Title" aria-label="Title"
        value={entry.article.title} spellCheck
        onChange={event => {
          const value = event.target.value.replace(/[\r\n]+/gu, ' ');
          save(current => ({ article: { ...current.article, title: value } }));
        }}
        onKeyDown={event => {
          if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
          event.preventDefault();
          event.currentTarget.nextElementSibling?.focus();
        }} />
      <textarea className="writing-introduction" rows={1} maxLength={INTRODUCTION_MAX_LENGTH}
        placeholder="A few lines that invite the reader in" aria-label="Introduction"
        value={entry.introduction} spellCheck
        onChange={event => {
          const introduction = event.target.value.replace(/[\r\n]+/gu, ' ');
          save(() => ({ introduction }));
        }}
        onKeyDown={event => {
          if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
          event.preventDefault();
          // Focus at once, so the next letter already lands in the text.
          editor?.view.focus();
          editor?.commands.focus('start');
        }} />
      <WritingEditor key={entry.id} content={entry.article.content} onChange={saveContent} onEditor={setEditor}
        holdText={unsavedBody} />
    </WritingBook>
    {picker.element}
  </div>;
}

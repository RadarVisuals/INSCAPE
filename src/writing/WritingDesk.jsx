import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Bold, Heading, Italic, List, Quote } from 'lucide-react';
import { useWorkspaceSaveLabel } from '../studio/saving/workspace/WorkspaceBoundary.jsx';
import { changeArticle, INTRODUCTION_MAX_LENGTH } from './domain/writingCollection.js';
import WritingEditor from './WritingEditor.jsx';

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

function FormattingButton({ label, icon: Icon, active, onRun }) {
  return <button type="button" className="writing-format" aria-label={label} title={label} aria-pressed={active}
    onMouseDown={event => event.preventDefault()} onClick={onRun}><Icon size={16} aria-hidden="true" /></button>;
}

// The page you write on: big, quiet and without a frame around it.
export default function WritingDesk({ profileAddress, entry, update, onClose }) {
  const [editor, setEditor] = useState(null);
  const [, refresh] = useState(0);
  const [error, setError] = useState('');
  // Text the page holds but could not save. It stays on the page, and in the
  // message, until it saves; leaving without it takes a second press.
  const [unsavedBody, setUnsavedBody] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const saveLabel = useWorkspaceSaveLabel(profileAddress, 'Saved in this browser');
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

  return <div className="writing-desk">
    <header className="writing-desk-bar">
      <button type="button" className="writing-back" onClick={() => {
        if (unsavedBody && !leaving) setLeaving(true);
        else onClose();
      }}><ArrowLeft size={16} aria-hidden="true" />Writing</button>
      <div className="writing-formats" role="toolbar" aria-label="Formatting">
        {formatting?.map(button => <FormattingButton key={button.label} {...button} />)}
      </div>
      <p className="writing-save" role={message ? 'alert' : 'status'}>{message || saveLabel}</p>
    </header>
    <article className="writing-leaf" aria-label="Article">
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
          editor?.commands.focus('start');
        }} />
      <WritingEditor key={entry.id} content={entry.article.content} onChange={saveContent} onEditor={setEditor}
        holdText={unsavedBody} />
    </article>
  </div>;
}

import { useState } from 'react';
import { Link } from 'lucide-react';
import EditorToolbarPopover from '../editor/EditorToolbarPopover.jsx';
import { editorScope, formatScope } from './articleScope.js';
import { articleLinkFrom } from './domain/article.js';

const closePopover = event => event.currentTarget.closest('[popover]').hidePopover();

function LinkForm({ editor }) {
  const current = editor.getAttributes('link').href || '';
  const [address, setAddress] = useState(current), [error, setError] = useState('');
  const change = apply => {
    // The caret inside a link means that link, not the whole text.
    if (current) return apply(editor.chain().focus().extendMarkRange('link')).run();
    return formatScope(editor, apply);
  };
  const submit = event => {
    event.preventDefault();
    const href = articleLinkFrom(address);
    if (!href) return setError('Type a web address, such as example.com, or an email address.');
    closePopover(event);
    change(chain => chain.setLink({ href }));
  };
  const remove = event => {
    closePopover(event);
    change(chain => chain.unsetLink());
  };
  return <form className="text-link-form" noValidate onSubmit={submit}>
    <strong>{!current && editorScope(editor).whole ? 'Link the whole text' : 'Link'}</strong>
    <input autoFocus aria-label="Link address" placeholder="example.com" value={address} maxLength={2048}
      onChange={event => { setAddress(event.target.value); setError(''); }} />
    {error && <p role="alert">{error}</p>}
    <div className="text-link-actions">
      {current && <button className="workflow-tactile-control" type="button" onClick={remove}>Remove link</button>}
      <button className="workflow-tactile-control" type="submit">Apply link</button>
    </div>
  </form>;
}

export default function TextLinkTool({ editor, triggerRef }) {
  return <EditorToolbarPopover label="Link" triggerRef={triggerRef} disabled={editorScope(editor).empty}
    className={editor.isActive('link') ? 'text-link-active' : ''} trigger={<Link aria-hidden="true" />}>
    <LinkForm editor={editor} />
  </EditorToolbarPopover>;
}

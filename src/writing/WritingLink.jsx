import { useState } from 'react';
import { Link } from 'lucide-react';
import { safeArticleLink } from '../studio/text/domain/article.js';

const fullAddress = value => {
  const address = value.trim();
  if (/^[a-z][a-z\d+.-]*:/iu.test(address)) return address;
  return /^[^\s@/]+@[^\s@/]+$/u.test(address) ? 'mailto:' + address : 'https://' + address;
};

// A link on the selected words, or on the link the cursor stands in.
export default function WritingLink({ editor }) {
  const [address, setAddress] = useState(null);
  const [error, setError] = useState('');
  const active = editor.isActive('link');
  const close = () => { setAddress(null); setError(''); };

  const apply = event => {
    event.preventDefault();
    const href = address.trim() && fullAddress(address);
    // A refused address leaves the cursor in the field, never in the article.
    if (href && !safeArticleLink(href)) { setError('Use a web address (https) or an email address.'); return; }
    const words = editor.chain().focus().extendMarkRange('link');
    (href ? words.setLink({ href }) : words.unsetLink()).run();
    close();
  };

  return <div className="writing-link" onKeyDown={event => {
    if (event.key !== 'Escape' || address === null) return;
    event.stopPropagation();
    close();
    editor.commands.focus();
  }}>
    <button type="button" className="writing-format" aria-label="Link" aria-pressed={active} aria-expanded={address !== null}
      title={active || !editor.state.selection.empty ? 'Link' : 'Select words to link them'}
      disabled={address === null && !active && editor.state.selection.empty}
      onMouseDown={event => event.preventDefault()}
      onClick={() => address === null ? setAddress(editor.getAttributes('link').href || '') : close()}>
      <Link size={16} aria-hidden="true" /></button>
    {address !== null && <form onSubmit={apply}>
      <input autoFocus aria-label="Web address" placeholder="Web address" value={address} maxLength={2048}
        onChange={event => { setAddress(event.target.value); setError(''); }} />
      <button type="submit">{active && !address.trim() ? 'Remove' : 'Link'}</button>
      {error && <p role="alert">{error}</p>}
    </form>}
  </div>;
}

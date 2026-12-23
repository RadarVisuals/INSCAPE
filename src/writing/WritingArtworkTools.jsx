import { useState } from 'react';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { moveArticleArtwork } from '../studio/text/articleArtworkEditing.js';
import { changeArtwork } from './writingExtensions.js';

const LAYOUTS = [{ value: null, label: 'In the text' }, { value: 'page', label: 'Full page' }];

// These take the place of the text tools while a work is selected.
export default function WritingArtworkTools({ editor, artwork }) {
  const [caption, setCaption] = useState(artwork.attrs.caption);
  const change = values => changeArtwork(editor.state, editor.view.dispatch, values);
  const move = direction => {
    moveArticleArtwork(direction)({ state: editor.state, dispatch: editor.view.dispatch });
    editor.view.focus();
  };
  const action = (label, Icon, run, disabled) => <button type="button" className="writing-format" aria-label={label} title={label}
    disabled={disabled} onMouseDown={event => event.preventDefault()} onClick={run}><Icon size={16} aria-hidden="true" /></button>;
  const index = editor.state.selection.$from.index();

  return <div className="writing-formats writing-artwork-tools" role="toolbar" aria-label="Work">
    {LAYOUTS.map(({ value, label }) => <button key={label} type="button" className="writing-artwork-choice"
      aria-pressed={(artwork.attrs.layout || null) === value} onMouseDown={event => event.preventDefault()}
      onClick={() => { change({ layout: value }); editor.view.focus(); }}>{label}</button>)}
    <input aria-label="Caption" placeholder="Caption" value={caption} maxLength={2000} onChange={event => {
      setCaption(event.target.value);
      change({ caption: event.target.value });
    }} />
    {action('Move up', ArrowUp, () => move(-1), index === 0)}
    {action('Move down', ArrowDown, () => move(1), index >= editor.state.doc.childCount - 1)}
    {action('Remove', Trash2, () => editor.chain().focus().deleteSelection().run())}
  </div>;
}

import { useContext, useState } from 'react';
import { CreatePage } from './createPageContext.js';
import { useEditorCells } from '../composition/EditorCellsContext.jsx';
import { otherScapes } from '../composition/scapeTiles.js';
import { nextScapeName } from '../saving/domain/compositionCollection.js';
import './scapeShelf.css';

// Our own messages are plain errors. Anything else is a fault in the code, which
// says nothing to the maker.
function reasonFor(failure) {
  if (failure.constructor === Error) return failure.message;
  console.error(failure);
  return 'The page could not be made. Reload Inscape and try again.';
}

// A page that starts with a work is named after its collection, or else after
// that work, as long as no other scape has that name.
function proposedName(names, artwork) {
  const { collectionName, name } = artwork?.asset || {};
  // A cut in the middle of an emoji would leave half of it.
  const title = (collectionName || name || '').slice(0, 64).replace(/[\uD800-\uDBFF]$/u, '').trim();
  return title && !names.includes(title) ? title : nextScapeName(names);
}

// Asks for the name of the new page. Without `onCancel` its host offers the way out.
export function NewPageForm({ cellId, artwork, onCancel }) {
  const createPage = useContext(CreatePage), { store } = useEditorCells();
  const names = otherScapes(store).map(scape => scape.name);
  const [name, setName] = useState(() => proposedName(names, artwork)), [error, setError] = useState('');
  const submit = event => {
    event.preventDefault();
    if (names.includes(name.trim())) { setError('You already have a scape with this name.'); return; }
    try { createPage(cellId, name, artwork); } catch (failure) { setError(reasonFor(failure)); }
  };
  return <form className="new-page-form" onSubmit={submit}>
    <label>Name, visitors see it on the tile
      <input autoFocus value={name} maxLength={64} required onFocus={event => event.target.select()} onChange={event => { setName(event.target.value); setError(''); }} /></label>
    <div><button type="submit">Create and open</button>{onCancel && <button type="button" onClick={onCancel}>Cancel</button>}</div>
    {error && <p role="alert">{error}</p>}
  </form>;
}

// While choosing the page behind a tile, the maker can also start a new one.
export default function NewPage({ cellId }) {
  const createPage = useContext(CreatePage), [naming, setNaming] = useState(false);
  if (!createPage) return null;
  if (naming) return <NewPageForm cellId={cellId} onCancel={() => setNaming(false)} />;
  return <button type="button" className="new-page" onClick={() => setNaming(true)}>+ New scape</button>;
}

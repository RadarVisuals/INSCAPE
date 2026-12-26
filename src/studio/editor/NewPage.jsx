import { createContext, useContext, useState } from 'react';
import { useEditorCells } from '../composition/EditorCellsContext.jsx';
import { otherScapes } from '../composition/scapeTiles.js';
import { nextScapeName } from '../saving/domain/compositionCollection.js';
import './scapeShelf.css';

// How the editor makes a new scape as a page behind a cell of the Profile page,
// and opens it: (cellId, name, artwork) => void. With an artwork the page starts
// with that work, which its tile then shows.
export const CreatePage = createContext(null);

// A page that starts with a work is named after its collection, or else after
// that work, as long as no other scape has that name.
function proposedName(names, artwork) {
  const { collectionName, name } = artwork?.asset || {};
  const title = (collectionName || name || '').slice(0, 64).trim();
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
    try { createPage(cellId, name, artwork); } catch (failure) { setError(failure.message); }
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

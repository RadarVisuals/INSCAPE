import { createContext, useContext, useState } from 'react';
import { nextScapeName } from '../saving/domain/compositionCollection.js';

// How the editor makes a new scape as a page behind a cell of the Profile page,
// and opens it: (cellId, name) => void.
export const CreatePage = createContext(null);

// While choosing the page behind a tile, the maker can also start a new one.
export default function NewPage({ cellId, names }) {
  const createPage = useContext(CreatePage);
  const [name, setName] = useState(null), [error, setError] = useState('');
  if (!createPage) return null;
  if (name === null) return <button type="button" className="new-page" onClick={() => setName(nextScapeName(names))}>+ New scape</button>;
  const submit = event => {
    event.preventDefault();
    if (names.includes(name.trim())) { setError('You already have a scape with this name.'); return; }
    try { createPage(cellId, name); } catch (failure) { setError(failure.message); }
  };
  return <form className="new-page-form" onSubmit={submit}>
    <label>Name, visitors see it on the tile
      <input autoFocus value={name} maxLength={64} required onFocus={event => event.target.select()} onChange={event => { setName(event.target.value); setError(''); }} /></label>
    <div><button type="submit">Create and open</button><button type="button" onClick={() => setName(null)}>Cancel</button></div>
    {error && <p role="alert">{error}</p>}
  </form>;
}

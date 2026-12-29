import { useState, useRef, useEffect } from 'react';
import { MAX_COMPOSITION_INTRODUCTION } from './saving/domain/compositionCollection.js';

export default function CompositionDetailsForm({ selected, onSave, onCancel }) {
  const [name, setName] = useState(selected.name);
  const [introduction, setIntroduction] = useState(selected.introduction);
  const [error, setError] = useState('');
  const input = useRef(null);
  // The name is selected, so typing replaces it.
  useEffect(() => { input.current?.focus(); input.current?.select(); }, []);
  return <form className="composition-overview-form" onKeyDown={event => {
    if (event.key === 'Escape') { event.preventDefault(); onCancel(); }
  }} onSubmit={event => {
    event.preventDefault();
    setError('');
    try { onSave({ name: name.trim(), introduction: introduction.trim() }); }
    catch (failure) { setError(failure.message); }
  }}>
    <h2>Rename and describe</h2>
    <label>Name<input ref={input} value={name} onChange={event => setName(event.target.value)} required maxLength={64} /></label>
    <label>Description <span>optional</span><textarea value={introduction} onChange={event => setIntroduction(event.target.value)} maxLength={MAX_COMPOSITION_INTRODUCTION} rows={4} />
      <small>{introduction.length} / {MAX_COMPOSITION_INTRODUCTION}</small></label>
    {error && <p role="alert">{error}</p>}
    <div className="composition-overview-actions"><button className="composition-overview-primary" type="submit">Save</button><button type="button" onClick={onCancel}>Cancel</button></div>
  </form>;
}

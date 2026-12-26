import { useState, useRef, useEffect } from 'react';
import CompositionStartTemplate, { isForProfilePage } from '../ui/CompositionStartTemplate.jsx';
import { MAX_COMPOSITION_INTRODUCTION } from './saving/domain/compositionCollection.js';

export default function CompositionDetailsForm({ selected, onSave, onProfilePage, hasProfilePage, onCancel, creating, defaultName = '' }) {
  const [start, setStart] = useState('empty');
  const [place, setPlace] = useState(null);
  const forProfilePage = creating && isForProfilePage(start, place);
  const [name, setName] = useState(creating ? defaultName : selected.name);
  const [introduction, setIntroduction] = useState(creating ? '' : selected.introduction);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  // The suggested name is selected, so typing replaces it.
  useEffect(() => { input.current?.focus(); input.current?.select(); }, []);
  // While it waits, the pressed button keeps the focus: a disabled one would lose
  // it, and Escape with it.
  return <form className="composition-overview-form" onKeyDown={event => {
    if (event.key === 'Escape') { event.preventDefault(); onCancel(); }
  }} onSubmit={async event => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (forProfilePage) await onProfilePage();
      else await onSave(creating ? { name: name.trim(), start } : { name: name.trim(), introduction: introduction.trim() });
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }}>
    <h2>{creating ? 'New scape' : 'Rename and describe'}</h2>
    <label>Name<input ref={input} value={name} onChange={event => setName(event.target.value)} required maxLength={64} disabled={forProfilePage} /></label>
    {creating && <CompositionStartTemplate value={start} onChange={setStart} place={place} onPlace={setPlace} hasProfilePage={hasProfilePage} />}
    {!creating && <label>Description <span>optional</span><textarea value={introduction} onChange={event => setIntroduction(event.target.value)} maxLength={MAX_COMPOSITION_INTRODUCTION} rows={4} />
      <small>{introduction.length} / {MAX_COMPOSITION_INTRODUCTION}</small></label>}
    {error && <p role="alert">{error}</p>}
    <div className="composition-overview-actions"><button className="composition-overview-primary" type="submit" aria-disabled={busy || undefined}>{busy ? 'One moment…' : forProfilePage ? 'Open Profile page' : creating ? 'Create scape' : 'Save'}</button><button type="button" onClick={onCancel}>Cancel</button></div>
  </form>;
}

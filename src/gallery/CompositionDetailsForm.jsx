import { useState, useRef, useEffect } from 'react';
import CompositionStartLayout from '../ui/CompositionStartLayout.jsx';
import CompositionStartSize from '../ui/CompositionStartSize.jsx';
import { CANVAS_START_SIZES } from '../studio/saving/domain/canvasArea.js';
import { MAX_COMPOSITION_INTRODUCTION } from '../studio/saving/domain/compositionCollection.js';

export default function CompositionDetailsForm({ selected, onSave, onCancel, creating }) {
  const [layout, setLayout] = useState('canvas');
  const [size, setSize] = useState(() => ({ ...CANVAS_START_SIZES.landscape }));
  const [name, setName] = useState(creating ? '' : selected.name);
  const [introduction, setIntroduction] = useState(creating ? '' : selected.introduction);
  const [error, setError] = useState('');
  const input = useRef(null);
  useEffect(() => { input.current?.focus(); }, []);
  return <form className="composition-overview-form" onKeyDown={event => {
    if (event.key === 'Escape') { event.preventDefault(); onCancel(); }
  }} onSubmit={event => {
    event.preventDefault();
    try { onSave(creating ? { name: name.trim(), layout, size } : { name: name.trim(), introduction: introduction.trim() }); } catch (failure) { setError(failure.message); }
  }}>
    <h2>{creating ? 'New scape' : 'Rename and describe'}</h2>
    <label>Name<input ref={input} value={name} onChange={event => setName(event.target.value)} required maxLength={64} /></label>
    {creating && <CompositionStartSize value={size} onChange={setSize} />}
    {creating && <CompositionStartLayout value={layout} onChange={setLayout} />}
    {!creating && <label>Description <span>optional</span><textarea value={introduction} onChange={event => setIntroduction(event.target.value)} maxLength={MAX_COMPOSITION_INTRODUCTION} rows={4} />
      <small>{introduction.length} / {MAX_COMPOSITION_INTRODUCTION}</small></label>}
    {error && <p role="alert">{error}</p>}
    <div className="composition-overview-actions"><button className="composition-overview-primary" type="submit">{creating ? 'Create scape' : 'Save'}</button><button type="button" onClick={onCancel}>Cancel</button></div>
  </form>;
}

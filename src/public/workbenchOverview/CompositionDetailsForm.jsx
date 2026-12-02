import { useState, useRef, useEffect } from 'react';
import CompositionStartLayout from '../../ui/CompositionStartLayout.jsx';
import { MAX_WORKBENCH_INTRODUCTION } from '../../systemWorkflow/domain/workbenchCollection.js';

export default function CompositionDetailsForm({ selected, onSave, onCancel, creating }) {
  const [layout, setLayout] = useState('canvas');
  const [name, setName] = useState(creating ? '' : selected.name);
  const [introduction, setIntroduction] = useState(creating ? '' : selected.introduction);
  const [error, setError] = useState('');
  const input = useRef(null);
  useEffect(() => { input.current?.focus(); }, []);
  return <form className="workbench-overview-form" onKeyDown={event => {
    if (event.key === 'Escape') { event.preventDefault(); onCancel(); }
  }} onSubmit={event => {
    event.preventDefault();
    try { onSave(creating ? { name: name.trim(), layout } : { name: name.trim(), introduction: introduction.trim() }); } catch (failure) { setError(failure.message); }
  }}>
    <h2>{creating ? 'New composition' : 'Edit details'}</h2>
    <label>Composition name<input ref={input} value={name} onChange={event => setName(event.target.value)} required maxLength={64} /></label>
    {creating && <CompositionStartLayout value={layout} onChange={setLayout} />}
    {!creating && <label>Introduction <span>optional</span><textarea value={introduction} onChange={event => setIntroduction(event.target.value)} maxLength={MAX_WORKBENCH_INTRODUCTION} rows={4} />
      <small>{introduction.length} / {MAX_WORKBENCH_INTRODUCTION}</small></label>}
    {error && <p role="alert">{error}</p>}
    <div className="workbench-overview-actions"><button className="workbench-overview-primary" type="submit">{creating ? 'Create composition' : 'Save details'}</button><button type="button" onClick={onCancel}>Cancel</button></div>
  </form>;
}

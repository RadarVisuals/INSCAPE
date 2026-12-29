import { useEffect, useRef, useState } from 'react';
import { PAGE_TUNING_FIELDS, resetPageTuning, setPageTuning, usePageTuning } from './pageTuning.js';
import './pageTuning.css';

const LABELS = {
  mode: 'Transition', duration: 'Duration', depth: 'Depth', boxVisibility: 'Box',
  tileDepth: 'Tiles', tileStrength: 'Tile strength',
};
const format = (key, value) => key === 'duration' ? `${Math.round(value)} ms`
  : key === 'depth' ? value.toFixed(2) : key === 'tileStrength' ? value.toFixed(2) : String(value);

// A small floating panel to try the transition and tile settings live.
// Shift+T hides and shows it; drag it by its title.
export default function PageTuningPanel() {
  const tuning = usePageTuning();
  const [shown, setShown] = useState(true);
  const [position, setPosition] = useState(null);
  const [copied, setCopied] = useState(false);
  const panel = useRef(null);
  useEffect(() => {
    const toggle = event => {
      if (!event.shiftKey || event.key.toLowerCase() !== 't' || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.target.closest?.('input:not([type="range"]), textarea, select, [contenteditable="true"]')) return;
      setShown(current => !current);
    };
    window.addEventListener('keydown', toggle);
    return () => window.removeEventListener('keydown', toggle);
  }, []);
  if (!shown) return null;
  const startDrag = event => {
    if (event.button !== 0 || event.target.closest('button')) return;
    const rect = panel.current.getBoundingClientRect();
    const dx = event.clientX - rect.left, dy = event.clientY - rect.top;
    event.currentTarget.setPointerCapture(event.pointerId);
    const move = moving => setPosition({
      left: Math.min(window.innerWidth - 40, Math.max(0, moving.clientX - dx)),
      top: Math.min(window.innerHeight - 30, Math.max(0, moving.clientY - dy)),
    });
    const target = event.currentTarget;
    const end = () => { target.removeEventListener('pointermove', move); target.removeEventListener('pointerup', end); target.removeEventListener('pointercancel', end); };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', end);
    target.addEventListener('pointercancel', end);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(JSON.stringify(tuning, null, 2)); setCopied(true); setTimeout(() => setCopied(false), 1200); }
    catch { window.prompt('Copy the values', JSON.stringify(tuning)); }
  };
  return <aside ref={panel} className="page-tuning" aria-label="Page tuning"
    style={position ? { left: position.left, top: position.top, right: 'auto', bottom: 'auto' } : undefined}>
    <header className="page-tuning-title" onPointerDown={startDrag}>
      <span>Tuning</span>
      <button type="button" aria-label="Hide (Shift+T)" title="Hide (Shift+T)" onClick={() => setShown(false)}>×</button>
    </header>
    {Object.entries(PAGE_TUNING_FIELDS).map(([key, field]) => <div key={key} className="page-tuning-row">
      <span className="page-tuning-label">{LABELS[key]}{!field.options && <output>{format(key, tuning[key])}</output>}</span>
      {field.options
        ? <div className="page-tuning-segments" role="group" aria-label={LABELS[key]}>
          {field.options.map(option => <button key={option} type="button" aria-pressed={tuning[key] === option}
            onClick={() => setPageTuning({ [key]: option })}>{option}</button>)}
        </div>
        : <input type="range" aria-label={LABELS[key]} min={field.min} max={field.max} step={field.step} value={tuning[key]}
          onChange={event => setPageTuning({ [key]: Number(event.target.value) })} />}
    </div>)}
    <footer className="page-tuning-actions">
      <button type="button" onClick={copy}>{copied ? 'Copied' : 'Copy values'}</button>
      <button type="button" onClick={resetPageTuning}>Reset</button>
    </footer>
  </aside>;
}

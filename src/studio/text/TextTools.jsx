import { useLayoutEffect, useRef } from 'react';
import ModuleSurfaceControls from '../editor/ModuleSurfaceControls.jsx';
import { ChevronLeft } from 'lucide-react';
import { textAppearance } from './domain/article.js';
import './text.css';

// Text in a scape is short: the character controls come from the editor
// (controlsRef), and the box itself only has placement and a background.
// Long writing has its own room, Writing.
export function TextToolsContent({ targetId, sharedColour = false, frameLayout = false, available = true, article, onChange, controlsRef, disabled, publication, footer, recoveryPending = false, transform, color, position, information, onBackToCell, onEditText }) {
  const recovery = useRef(null);
  useLayoutEffect(() => { if (recoveryPending) recovery.current?.scrollIntoView({ block: 'nearest' }); }, [recoveryPending, footer]);
  const appearance = textAppearance(article);
  const changeAppearance = patch => onChange({ ...article, appearance: { ...appearance, ...patch } });
  return <div className="space-text-inspector text-tools-content" data-text-inspector data-space-inspection-target={targetId}>
    <div className="text-controls-body">
      {onEditText && <button className="workflow-tactile-control text-edit-action" type="button" disabled={disabled || recoveryPending || !available} onClick={onEditText}>Edit text</button>}
      <div className="text-formatting-host" ref={controlsRef} />
      <details className="text-inspector-section">
        <summary>Box</summary>
        <div className="text-settings text-settings--appearance">
          {frameLayout && <label>Vertical alignment<select aria-label="Text vertical alignment" disabled={disabled} value={appearance.verticalAlign || 'top'}
            onChange={event => changeAppearance({ verticalAlign: event.target.value })}>
            <option value="top">Top</option><option value="center">Center</option><option value="bottom">Bottom</option>
          </select></label>}
          {!sharedColour && <><label>Background<select aria-label="Text background" disabled={disabled} value={appearance.background === null ? 'none' : 'colour'} onChange={e => changeAppearance({ background: e.target.value === 'none' ? null : '#101111' })}><option value="none">None</option><option value="colour">Colour</option></select></label>
          {appearance.background !== null && <>
            <label>Background colour<input aria-label="Text background colour" type="color" disabled={disabled} value={appearance.background} onChange={e => changeAppearance({ background: e.target.value })} /></label>
            <label className="text-settings-wide">Opacity <output>{Math.round(appearance.opacity * 100)}%</output><input aria-label="Text background opacity" type="range" min={0} max={1} step={.01} disabled={disabled} value={appearance.opacity} onChange={e => changeAppearance({ opacity: Number(e.target.value) })} /></label>
          </>}
          </>}
          <ModuleSurfaceControls value={appearance.edges} onChange={edges => changeAppearance({ edges })} frame={appearance.frame} onFrameChange={frame => changeAppearance({ frame })} disabled={disabled} />
        </div>
      </details>
      {position}
      {transform}
      {color}
      {information}
      {publication && <div className="text-inspector-publication">{publication}</div>}
      {onBackToCell && <button className="workflow-tactile-control text-back-to-cell" type="button" onClick={onBackToCell}><ChevronLeft />Back to cell</button>}
    </div>
    {footer && <footer ref={recovery} className="text-tools-footer">{footer}</footer>}
  </div>;
}

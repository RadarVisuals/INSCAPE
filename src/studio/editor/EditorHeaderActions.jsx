import { CircleAlert, Play } from 'lucide-react';
import { StudioHeaderTools } from '../../app/menus/WorkspaceHeader.jsx';

// Save state, the way back to all scapes, and Preview. Publishing happens in
// the Studio overview, where all scapes are together.
export default function EditorHeaderActions({ saveState, publicationState, dirty, onPreview, onScapes, blocked }) {
  const scapes = <button type="button" className="studio-header-label" aria-current="page" disabled={blocked || !onScapes}
    title="All scapes" onClick={onScapes}>Studio</button>;
  const saveFailed = saveState === 'Changes need attention';
  return <div className="editor-header-actions">
    <div role="status" aria-label={saveState} className="editor-save-status" data-dirty={dirty || undefined}>
      <span>{saveFailed && <CircleAlert aria-hidden="true" />}{saveState}</span>
      <span title="Where a published version of this scape is visible">{publicationState}</span>
    </div>
    <StudioHeaderTools studioMenu={scapes}>
      <button type="button" aria-label="Preview" title="Preview" disabled={blocked} onClick={event => onPreview(event.currentTarget)}><Play aria-hidden="true" /></button>
    </StudioHeaderTools>
  </div>;
}

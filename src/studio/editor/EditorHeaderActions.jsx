import { CircleAlert, LayoutGrid, Play, Upload } from 'lucide-react';
import { StudioHeaderTools } from '../../app/menus/WorkspaceHeader.jsx';

// Save state, the way back to all scapes, Publish and Preview. Publish opens
// the Studio overview with its publish dialog, where all scapes are together.
export default function EditorHeaderActions({ saveState, publicationState, dirty, onPreview, onScapes, onPublish, blocked }) {
  const scapes = onScapes && <button type="button" className="editor-scapes-button" disabled={blocked}
    title="Back to all your scapes" onClick={onScapes}>
    <LayoutGrid aria-hidden="true" /><span>All scapes</span>
  </button>;
  const saveFailed = saveState === 'Changes need attention';
  return <div className="editor-header-actions">
    <div role="status" aria-label={saveState || undefined} className="editor-save-status"
      title={saveState && !saveFailed ? 'Only on this computer. Make a backup to move it.' : undefined} data-dirty={dirty || undefined}>
      <span>{saveFailed && <CircleAlert aria-hidden="true" />}{saveState}</span>
      {publicationState === 'Published in Gallery' && <span>{publicationState}</span>}
    </div>
    <StudioHeaderTools studioMenu={scapes || <span hidden />}>
      {onPublish && <button type="button" className="editor-publish-button" disabled={blocked}
        title="Publish your scapes" onClick={onPublish}>
        <Upload aria-hidden="true" /><span>Publish</span>
      </button>}
      <button type="button" aria-label="Preview" title="Preview" disabled={blocked}
        onClick={event => onPreview(event.currentTarget)}><Play aria-hidden="true" /></button>
    </StudioHeaderTools>
  </div>;
}

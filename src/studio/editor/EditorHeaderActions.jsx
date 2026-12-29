import { CircleAlert, Play, Upload } from 'lucide-react';
import { NEWER_ONLINE } from './spacePublicationState.js';
import { StudioHeaderTools } from '../../app/menus/WorkspaceHeader.jsx';

// Save state, Publish and Preview. Publish opens
// the Studio overview with its publish dialog, where all scapes are together.
export default function EditorHeaderActions({ saveState, publicationState, dirty, onPreview, onPublish, blocked }) {
  const saveFailed = saveState === 'Changes need attention';
  return <div className="editor-header-actions">
    <div role="status" aria-label={saveState || undefined} className="editor-save-status"
      title={saveState && !saveFailed ? 'Only on this computer. Make a backup to move it.' : undefined} data-dirty={dirty || undefined}>
      <span>{saveFailed && <CircleAlert aria-hidden="true" />}{saveState}</span>
      {publicationState === 'Published in Gallery' && <span>{publicationState}</span>}
      {publicationState === NEWER_ONLINE && <span title="Published from another browser or computer. Go to Studio to use it.">{publicationState}</span>}
    </div>
    <StudioHeaderTools>
      {onPublish && <button type="button" className="editor-publish-button" disabled={blocked}
        title="Publish your scapes" onClick={onPublish}>
        <Upload aria-hidden="true" /><span>Publish</span>
      </button>}
      <button type="button" aria-label="Preview" title="Preview" disabled={blocked}
        onClick={event => onPreview(event.currentTarget)}><Play aria-hidden="true" /></button>
    </StudioHeaderTools>
  </div>;
}

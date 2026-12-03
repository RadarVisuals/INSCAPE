import { useMemo } from 'react';
import { FIRST_COMPOSITION_ID } from '../saving/domain/compositionCollection.js';
import EditorShell from '../EditorShell.jsx';
import {
  createEditorReviewStorage,
  OWNER_SYSTEM_WORKFLOW_REVIEW_ACTIVITY,
  OWNER_SYSTEM_WORKFLOW_REVIEW_ASSETS,
  OWNER_SYSTEM_WORKFLOW_REVIEW_CATEGORIES,
  OWNER_SYSTEM_WORKFLOW_REVIEW_PROFILE,
} from './editorDevelopmentFixture.js';

export default function EditorDevelopmentEntrance() {
  const storage = useMemo(createEditorReviewStorage, []);
  return <EditorShell ownerAuthoringEnabled workspaceProfileAddress={OWNER_SYSTEM_WORKFLOW_REVIEW_PROFILE} viewedProfileAddress={OWNER_SYSTEM_WORKFLOW_REVIEW_PROFILE}
    requestedWorkId={FIRST_COMPOSITION_ID} reviewStorage={storage} reviewAssets={OWNER_SYSTEM_WORKFLOW_REVIEW_ASSETS} reviewCategories={OWNER_SYSTEM_WORKFLOW_REVIEW_CATEGORIES}
    reviewActivity={OWNER_SYSTEM_WORKFLOW_REVIEW_ACTIVITY}
    publishedResolution={{ status: 'UNAVAILABLE' }}
    reviewProfile={{
      name: 'RADAR VISUALS',
      avatarUrl: null,
      description: 'A visual research practice tracing signal, memory and synthetic terrain across LUKSO.',
      tags: ['SYSTEMS', 'IMAGE', 'FIELD NOTES'],
      links: [
        { id: 'studio', label: 'STUDIO INDEX', url: 'https://example.com/studio' },
        { id: 'archive', label: 'FIELD ARCHIVE', url: 'https://example.com/archive' },
      ],
    }} />;
}

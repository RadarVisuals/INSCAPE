import { useMemo, useState } from 'react';
import { FIRST_COMPOSITION_ID } from '../saving/domain/compositionCollection.js';
import EditorShell from '../EditorShell.jsx';
import {
  createEditorReviewStorage,
  STUDIO_REVIEW_ACTIVITY,
  STUDIO_REVIEW_ASSETS,
  STUDIO_REVIEW_CATEGORIES,
  STUDIO_REVIEW_PROFILE,
} from './editorDevelopmentFixture.js';

export default function EditorDevelopmentEntrance() {
  const storage = useMemo(createEditorReviewStorage, []);
  // The overview and its publish dialog, as the application route opens them.
  const [workId, setWorkId] = useState(FIRST_COMPOSITION_ID), [publish, setPublish] = useState(false);
  const openOverview = ({ review = false } = {}) => { setPublish(review); setWorkId(null); };
  return <EditorShell ownerAuthoringEnabled workspaceProfileAddress={STUDIO_REVIEW_PROFILE} viewedProfileAddress={STUDIO_REVIEW_PROFILE}
    requestedWorkId={workId} reviewStorage={storage}
    onManageCompositions={() => openOverview()} onPublishScapes={() => openOverview({ review: true })}
    initialPublicationReview={publish} onPublicationReviewOpened={() => setPublish(false)}
    onEditorDocumentChange={setWorkId} reviewAssets={STUDIO_REVIEW_ASSETS} reviewCategories={STUDIO_REVIEW_CATEGORIES}
    reviewActivity={STUDIO_REVIEW_ACTIVITY}
    publishedResolution={{ status: 'UNAVAILABLE', address: STUDIO_REVIEW_PROFILE }}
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

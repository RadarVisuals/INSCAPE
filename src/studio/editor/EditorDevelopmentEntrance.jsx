import { useEffect, useMemo, useState } from 'react';
import { luksoCreationsRepository } from '../../library/creations/data/luksoCreationsRepository.js';
import { FIRST_COMPOSITION_ID, LANDING_ID } from '../saving/domain/compositionCollection.js';
import EditorShell from '../EditorShell.jsx';
import {
  createEditorReviewStorage,
  STUDIO_REVIEW_ACTIVITY,
  STUDIO_REVIEW_ASSETS,
  STUDIO_REVIEW_CATEGORIES,
  STUDIO_REVIEW_PROFILE,
} from './editorDevelopmentFixture.js';
import { seedDevelopmentHouse } from './editorDevelopmentHouse.js';

const search = new URLSearchParams(location.search);
const demo = search.get('demo') === 'house', owner = search.get('profile');

// With &profile=0x… the review works are that profile's own creations, read
// from the public LUKSO indexer as any visitor of the profile would.
export default function EditorDevelopmentEntrance() {
  const [assets, setAssets] = useState(owner ? null : STUDIO_REVIEW_ASSETS);
  useEffect(() => {
    if (!owner) return;
    (async () => {
      const found = [];
      for await (const page of luksoCreationsRepository.loadCreations(owner)) {
        found.push(...page.assets.filter(asset => asset.imageUrl && asset.mediaType !== 'animation'));
        if (found.length >= 12) break;
      }
      setAssets(found.length ? found : STUDIO_REVIEW_ASSETS);
    })().catch(() => setAssets(STUDIO_REVIEW_ASSETS));
  }, []);
  return assets ? <Entrance assets={assets} /> : <div className="mode-loading">Reading the works of {owner}…</div>;
}

function Entrance({ assets }) {
  const storage = useMemo(() => {
    const value = createEditorReviewStorage();
    if (demo) seedDevelopmentHouse(value, STUDIO_REVIEW_PROFILE, assets);
    return value;
  }, [assets]);
  // The overview and its publish dialog, as the application route opens them.
  const [workId, setWorkId] = useState(demo ? LANDING_ID : FIRST_COMPOSITION_ID), [publish, setPublish] = useState(false);
  const openOverview = ({ review = false } = {}) => { setPublish(review); setWorkId(null); };
  return <EditorShell ownerAuthoringEnabled workspaceProfileAddress={STUDIO_REVIEW_PROFILE} viewedProfileAddress={STUDIO_REVIEW_PROFILE}
    requestedWorkId={workId} reviewStorage={storage}
    onManageCompositions={() => openOverview()} onPublishScapes={() => openOverview({ review: true })}
    initialPublicationReview={publish} onPublicationReviewOpened={() => setPublish(false)}
    onEditorDocumentChange={setWorkId} reviewAssets={assets} reviewCategories={STUDIO_REVIEW_CATEGORIES}
    reviewActivity={STUDIO_REVIEW_ACTIVITY}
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

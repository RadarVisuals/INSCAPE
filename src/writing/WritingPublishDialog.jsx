import { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { PublicationDelivery } from '../studio/editor/EditorPublicationRack.jsx';
import { assertPublicationBaselineCurrent, buildWritingPublication, resolvePublicationBaseline } from '../publication/domain/compositionPublication.js';
import { publishedProfileResolutionStore } from '../publication/state/publishedProfileResolutionStore.js';
import { articlesWith, articlesWithout } from './domain/articlePublication.js';
import '../profile/publicUtilityPanel.css';

// Puts one article online, or takes it offline. Everything else on the profile
// stays as it is online.
export default function WritingPublishDialog({ entry, takeOffline = false, profileAddress, resolution,
  getWalletPublicationContext, onPublicationConfirmed, onClose,
  readLatest = address => publishedProfileResolutionStore.repository.resolve(address) }) {
  const dialog = useRef(null);
  useLayoutEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  const baseline = useMemo(() => {
    try { return { document: resolvePublicationBaseline(resolution, profileAddress) }; }
    catch (error) { return { document: null, error: error.message }; }
  }, [resolution, profileAddress]);
  const previous = baseline.document;
  const buildSnapshot = useCallback((exportedAt = previous?.exportedAt || new Date(0)) => {
    if (baseline.error) throw new Error(baseline.error);
    const published = previous?.articles || [];
    return buildWritingPublication({ previousDocument: previous, exportedAt,
      articles: takeOffline ? articlesWithout(published, entry.id) : articlesWith(published, entry) });
  }, [baseline.error, previous, entry, takeOffline]);
  const verifyBaseline = useCallback(async () => {
    try { assertPublicationBaselineCurrent(await readLatest(profileAddress), previous, profileAddress); }
    catch (error) {
      publishedProfileResolutionStore.resolve(profileAddress).catch(() => {});
      throw error;
    }
  }, [readLatest, profileAddress, previous]);
  const title = entry.article.title || 'Untitled article';
  return <dialog ref={dialog} className="public-utility-panel studio__token-scope" data-workflow-material="tactile"
    data-workflow-finish="flat" aria-label={takeOffline ? 'Take offline' : 'Publish'}
    onCancel={event => { /* The panel closes itself, only while nothing is on its way. */ event.preventDefault(); }}>
    <PublicationDelivery profileAddress={profileAddress} buildSnapshot={buildSnapshot} verifyBaseline={verifyBaseline}
      removalTitle={takeOffline ? 'Take offline' : undefined} startLabel={takeOffline ? 'Take offline' : 'Publish article'}
      getWalletPublicationContext={getWalletPublicationContext} onClose={onClose}
      onPublished={result => {
        onClose();
        const online = result.document.articles?.some(item => item.id === entry.id);
        onPublicationConfirmed?.(result, { destination: 'writing',
          ...(online ? { articleId: entry.id } : { removedTitles: [title] }) });
      }}>
      {() => <section className="studio-window-section">
        <p className="studio-window-lead">{takeOffline ? `“${title}” leaves your Writing.` : `“${title}” appears in your Writing.`}</p>
        <p className="studio-window-hint">{takeOffline ? 'The article stays in this browser.'
          : 'Everyone can read it, with the works in it. Changes to your scapes and profile do not go along.'}</p>
      </section>}
    </PublicationDelivery>
  </dialog>;
}

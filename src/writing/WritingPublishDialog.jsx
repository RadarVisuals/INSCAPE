import { useCallback, useMemo } from 'react';
import useHeldDialog from '../ui/useHeldDialog.js';
import { PublicationDelivery } from '../studio/editor/EditorPublicationRack.jsx';
import { assertPublicationBaselineCurrent, buildWritingPublication, resolvePublicationBaseline } from '../publication/domain/compositionPublication.js';
import { publishedProfileResolutionStore } from '../publication/state/publishedProfileResolutionStore.js';
import { useReadAgain } from '../publication/state/useReadAgain.js';
import { articleFile, articleListing } from './domain/articleFile.js';
import { basisWithSent, publicationId } from '../publication/domain/onlineBasis.js';
import { saveOnlineBasis } from '../publication/storage/onlineBasisStorage.js';
import { loadArticle } from './loadArticle.js';
import { articlesWith, articlesWithout } from './domain/articlePublication.js';
import { bodyIsEmpty } from './domain/writingCollection.js';
import '../profile/publicUtilityPanel.css';

const OLDER_WARNINGS = {
  newer: 'There is a newer version online, published from another browser or computer. Publishing replaces it with this one.',
  unsure: 'This differs from what is online, and Inscape cannot tell which one is newer. Publishing replaces what is online.',
};

// Puts one article online, or takes it offline. Everything else on the profile
// stays as it is online.
export default function WritingPublishDialog({ entry, state, comparison, takeOffline = false, profileAddress, resolution,
  getWalletPublicationContext, onPublicationConfirmed, onClose,
  readLatest = address => publishedProfileResolutionStore.repository.resolve(address) }) {
  const dialog = useHeldDialog();
  const baseline = useMemo(() => {
    try { return { document: resolvePublicationBaseline(resolution, profileAddress) }; }
    catch (error) { return { document: null, error: error.message }; }
  }, [resolution, profileAddress]);
  useReadAgain(resolution, profileAddress);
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
  const articleText = useMemo(() => takeOffline ? null : articleFile(entry).text, [entry, takeOffline]);
  // Nothing goes on LUKSO before the article can be read where it says it is.
  const verifyArticle = useCallback(async signal => {
    if (takeOffline) return;
    try { await loadArticle(articleListing(entry), { signal }); }
    catch { throw Object.assign(new Error('The article cannot be read yet.'), { code: 'UPLOAD_ARTICLE_UNREADABLE' }); }
  }, [entry, takeOffline]);
  // Before the wallet opens: the tab can close before LUKSO confirms.
  const rememberSending = useCallback(snapshot => {
    if (comparison.basis) saveOnlineBasis('writing', profileAddress,
      basisWithSent(comparison.basis, comparison.items, [entry.id], publicationId(snapshot)));
  }, [comparison, profileAddress, entry.id]);
  const title = entry.article.title || 'Untitled article';
  return <dialog ref={dialog} className="public-utility-panel studio__token-scope" data-workflow-material="tactile"
    data-workflow-finish="flat" aria-label={takeOffline ? 'Take offline' : 'Publish'}>
    <PublicationDelivery profileAddress={profileAddress} buildSnapshot={buildSnapshot} verifyBaseline={verifyBaseline} onSending={rememberSending}
      articleText={articleText} verifyArticle={verifyArticle}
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
        {!takeOffline && OLDER_WARNINGS[state] && <p role="alert">{OLDER_WARNINGS[state]}</p>}
        {!takeOffline && bodyIsEmpty(entry) && <p>This article has no text yet.</p>}
      </section>}
    </PublicationDelivery>
  </dialog>;
}

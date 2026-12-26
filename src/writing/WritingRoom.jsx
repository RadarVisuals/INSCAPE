import { lazy, Suspense, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useStartupDestinationReady } from '../signIn/StartupDestinationContext.jsx';
import WorkspaceBoundary from '../studio/saving/workspace/WorkspaceBoundary.jsx';
import PublicWorkspaceHeader from '../profile/PublicWorkspaceHeader.jsx';
import { useSmallScreen } from '../studio/editor/StudioSmallScreen.jsx';
import { StudioSmallScreenNotice } from '../studio/StudioOnComputer.jsx';
import StudioRoom from '../studio/StudioRoom.jsx';
import StudioRooms from '../studio/StudioRooms.jsx';
import { overviewRoomOpeners } from '../studio/studioRoom.js';
import VisitorLightField from '../profile/VisitorLightField.jsx';
import { addArticle, articleIsEmpty, articlesByRecentChange, createWritingArticle, removeArticle } from './domain/writingCollection.js';
import { useWriting } from './writingStore.js';
import ArticleCard from './ArticleCard.jsx';
import { articleSummary } from './domain/articleFile.js';
import { loadArticle } from './loadArticle.js';
import { articleState } from './domain/articlePublication.js';
import WritingDesk from './WritingDesk.jsx';
import '../profile/visitorProfile.css';
import '../studio/studioScapes.css';
import './writing.css';

const WritingPublishDialog = lazy(() => import('./WritingPublishDialog.jsx'));

const STATE_NOTES = { online: 'Published', changed: 'Published, changed since' };

function ArticleLeaf({ entry, state, onOpen, onRemove, onTakeOffline }) {
  const [confirming, setConfirming] = useState(false);
  const title = entry.article.title || 'Untitled article';
  return <li className="writing-card">
    <ArticleCard summary={articleSummary(entry)} onOpen={onOpen} />
    <div className="writing-card-actions" data-confirming={confirming || undefined}>
      {confirming ? <>
        <span>{state === 'local' ? 'Delete this article?' : 'Visitors can read this.'}</span>
        {state === 'local' ? <button type="button" className="writing-card-delete" onClick={onRemove}>Delete</button>
          : <button type="button" onClick={() => { setConfirming(false); onTakeOffline(); }}>Take offline</button>}
        <button type="button" onClick={() => setConfirming(false)}>Keep</button>
      </> : <>{STATE_NOTES[state] && <span>{STATE_NOTES[state]}</span>}<button type="button" aria-label={'Delete ' + title} title="Delete" onClick={() => setConfirming(true)}>
        <Trash2 size={15} aria-hidden="true" />
      </button></>}
    </div>
  </li>;
}

export default function WritingRoom(props) {
  return <WorkspaceBoundary profile={props.profileAddress}><WritingWorkspace {...props} /></WorkspaceBoundary>;
}

function WritingWorkspace({ profileAddress, articleId, onOpenArticle, destinations, account, onDisconnect,
  publishedResolution, getWalletPublicationContext, onPublicationConfirmed }) {
  useStartupDestinationReady();
  const small = useSmallScreen();
  const { writing, error, update } = useWriting(profileAddress);
  const [actionError, setActionError] = useState('');
  const [publishing, setPublishing] = useState(null);
  const [fetching, setFetching] = useState(false);
  const published = publishedResolution?.document?.articles || [];
  const elsewhere = writing ? published.filter(item => !writing.articles.some(entry => entry.id === item.id)) : [];
  const open = writing?.articles.find(entry => entry.id === articleId) || null;

  const subject = publishing && writing?.articles.find(entry => entry.id === publishing.id);

  const act = action => {
    try { setActionError(''); return action(); }
    catch (cause) { setActionError(cause.message); return null; }
  };
  const create = () => act(() => {
    const entry = createWritingArticle();
    update(current => addArticle(current, entry));
    onOpenArticle(entry.id);
  });
  const bringHere = async () => {
    setFetching(true);
    try {
      const entries = await Promise.all(elsewhere.map(item => loadArticle(item)));
      act(() => update(current => entries.reduce(addArticle, current)));
    } catch { setActionError('Your published articles could not be loaded. Try again.'); }
    setFetching(false);
  };
  // An article you opened and left empty is not kept.
  const close = () => {
    if (open && articleIsEmpty(open)) act(() => update(current => removeArticle(current, open.id)));
    onOpenArticle(null);
  };

  return <div className="visitor-publication writing-room studio__token-scope">
    <VisitorLightField />
    <PublicWorkspaceHeader model={{ address: profileAddress }} account={account} current="Studio"
      onProfile={destinations.Profile} onWorks={destinations.Gallery} onWriting={destinations.Writing}
      ownerDestinations={destinations} onDisconnect={onDisconnect} />
    {open ? <WritingDesk key={open.id} profileAddress={profileAddress} entry={open} update={update} onClose={close}
      state={articleState(open, published)} onPublish={() => setPublishing({ id: open.id })} />
      : <>
        <StudioRooms current="writing" {...overviewRoomOpeners(destinations.Studio)} onLibrary={destinations.Curation} />
        <StudioRoom className="writing-overview">
          <h1 className="studio-visually-hidden">Writing</h1>
          {small && <StudioSmallScreenNotice />}
          {(error || actionError) && <p role="alert" className="visitor-notice">{error || actionError}</p>}
          {articleId && writing && !open && <p role="status" className="visitor-notice">That article is no longer here.</p>}
          {writing && <>
            <div className="studio-scapes-bar writing-bar">
              <p>{writing.articles.length ? `${writing.articles.length} ${writing.articles.length === 1 ? 'article' : 'articles'} in this browser.` : 'Nothing written yet.'}</p>
              {!small && <button type="button" className="studio-accent-button writing-new" onClick={create}>
                <Plus size={16} aria-hidden="true" />New article</button>}
            </div>
            {writing.articles.length > 0 && <ul className="writing-cards">
              {articlesByRecentChange(writing).map(entry => <ArticleLeaf key={entry.id} entry={entry} state={articleState(entry, published)}
                onTakeOffline={() => setPublishing({ id: entry.id, takeOffline: true })}
                onOpen={() => onOpenArticle(entry.id)}
                onRemove={() => act(() => update(current => removeArticle(current, entry.id)))} />)}
            </ul>}
            {elsewhere.length > 0 && <p className="writing-elsewhere">
              {elsewhere.length === 1 ? 'One published article is not in this browser.' : `${elsewhere.length} published articles are not in this browser.`}
              <button type="button" className="studio-quiet-button" disabled={fetching} onClick={bringHere}>{fetching ? 'Loading…' : `Bring ${elsewhere.length === 1 ? 'it' : 'them'} here`}</button>
            </p>}
          </>}
        </StudioRoom>
      </>}
    {subject && <Suspense fallback={null}><WritingPublishDialog entry={subject} takeOffline={publishing.takeOffline}
      profileAddress={profileAddress} resolution={publishedResolution} getWalletPublicationContext={getWalletPublicationContext}
      onPublicationConfirmed={onPublicationConfirmed} onClose={() => setPublishing(null)} /></Suspense>}
  </div>;
}

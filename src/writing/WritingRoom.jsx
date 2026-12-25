import { useState } from 'react';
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
import { addArticle, articleIsEmpty, articlesByRecentChange, createWritingArticle, firstArtwork, removeArticle } from './domain/writingCollection.js';
import { useWriting } from './writingStore.js';
import { resolvePublishedAssetUrl } from '../publication/domain/publishedAssetUrl.js';
import WritingDesk from './WritingDesk.jsx';
import '../profile/visitorProfile.css';
import '../studio/studioScapes.css';
import './writing.css';

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

const wordsOf = node => node.type === 'text' ? node.text : (node.content || []).map(wordsOf).join(node.type === 'listItem' ? ' ' : '');

// The first blocks of the body, for the miniature page in the overview.
function opening(entry) {
  const blocks = [];
  let length = 0;
  for (const node of entry.article.content.content || []) {
    const text = wordsOf(node).trim();
    if (!text) continue;
    blocks.push({ heading: node.type === 'heading', text });
    length += text.length;
    if (length > 420) break;
  }
  return blocks;
}

function ArticleLeaf({ entry, onOpen, onRemove }) {
  const [confirming, setConfirming] = useState(false);
  const title = entry.article.title || 'Untitled article';
  const cover = firstArtwork(entry);
  return <li className="writing-card">
    <button type="button" className="writing-card-page" onClick={onOpen} aria-label={'Open ' + title}>
      {cover && <img className="writing-card-cover" src={resolvePublishedAssetUrl(cover.attrs.asset.media.url)} alt="" loading="lazy" />}
      <time dateTime={entry.updatedAt}>{dateFormat.format(new Date(entry.updatedAt))}</time>
      <strong>{title}</strong>
      {entry.introduction && <span className="writing-card-introduction">{entry.introduction}</span>}
      <span className="writing-card-opening">
        {opening(entry).map((block, index) => <span key={index} data-heading={block.heading || undefined}>{block.text}</span>)}
      </span>
    </button>
    <div className="writing-card-actions">
      {confirming ? <>
        <span>Delete this article?</span>
        <button type="button" className="writing-card-delete" onClick={onRemove}>Delete</button>
        <button type="button" onClick={() => setConfirming(false)}>Keep</button>
      </> : <button type="button" aria-label={'Delete ' + title} title="Delete" onClick={() => setConfirming(true)}>
        <Trash2 size={15} aria-hidden="true" />
      </button>}
    </div>
  </li>;
}

export default function WritingRoom(props) {
  return <WorkspaceBoundary profile={props.profileAddress}><WritingWorkspace {...props} /></WorkspaceBoundary>;
}

function WritingWorkspace({ profileAddress, articleId, onOpenArticle, destinations, account, onDisconnect }) {
  useStartupDestinationReady();
  const small = useSmallScreen();
  const { writing, error, update } = useWriting(profileAddress);
  const [actionError, setActionError] = useState('');
  const open = writing?.articles.find(entry => entry.id === articleId) || null;

  const act = action => {
    try { setActionError(''); return action(); }
    catch (cause) { setActionError(cause.message); return null; }
  };
  const create = () => act(() => {
    const entry = createWritingArticle();
    update(current => addArticle(current, entry));
    onOpenArticle(entry.id);
  });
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
    {open ? <WritingDesk key={open.id} profileAddress={profileAddress} entry={open} update={update} onClose={close} />
      : <>
        <StudioRooms current="writing" {...overviewRoomOpeners(destinations.Studio)} onLibrary={destinations.Curation} />
        <StudioRoom className="writing-overview">
          <h1 className="studio-visually-hidden">Writing</h1>
          {small && <StudioSmallScreenNotice />}
          {(error || actionError) && <p role="alert" className="visitor-notice">{error || actionError}</p>}
          {articleId && writing && !open && <p role="status" className="visitor-notice">That article is no longer here.</p>}
          {writing && <>
            <div className="studio-scapes-bar writing-bar">
              <p>{writing.articles.length ? `${writing.articles.length} ${writing.articles.length === 1 ? 'article' : 'articles'} in this browser.` : 'Nothing written yet.'} Articles can’t be published yet.</p>
              {!small && <button type="button" className="studio-accent-button writing-new" onClick={create}>
                <Plus size={16} aria-hidden="true" />New article</button>}
            </div>
            {writing.articles.length > 0 && <ul className="writing-cards">
              {articlesByRecentChange(writing).map(entry => <ArticleLeaf key={entry.id} entry={entry}
                onOpen={() => onOpenArticle(entry.id)}
                onRemove={() => act(() => update(current => removeArticle(current, entry.id)))} />)}
            </ul>}
          </>}
        </StudioRoom>
      </>}
  </div>;
}

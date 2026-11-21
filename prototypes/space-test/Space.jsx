import { createRoot } from 'react-dom/client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, X } from 'lucide-react';
import '../../src/index.css';
import '../../src/interfaceTheme.js';
import '../../src/profileDocument/components/visitorProfile.css';
import { normalizeProfileAddress } from '../../src/library/config.js';
import { usePublishedProfile } from '../../src/profileDocument/state/usePublishedProfile.js';
import { useProfileIdentity } from '../../src/profileIdentity/state/useProfileIdentity.js';
import { createPublishedIdentityRackViewModel } from '../../src/profileDocument/components/publishedIdentityRackViewModel.js';
import { VisitorPortrait } from '../../src/profileDocument/components/VisitorProfile.jsx';
import WorkspaceSwitcher from '../../src/public/menus/WorkspaceSwitcher.jsx';
import WorkbenchOverviewPreview from '../../src/public/workbenchOverview/WorkbenchOverviewPreview.jsx';
import { workbenchOverviewModel } from '../../src/public/workbenchOverview/workbenchOverviewModel.js';
import useCanvasViewport from '../../src/public/workbenchOverview/useCanvasViewport.js';
import CompositionSources from '../../src/public/workbenchOverview/CompositionSources.jsx';
import CanvasPresentation from '../../src/public/workbenchOverview/CanvasPresentation.jsx';
import ArticleView from '../../src/text/ArticleView.jsx';
import Folder from './Folder.jsx';
import ProfileCard, { publicationStatus } from './ProfileCard.jsx';
import { folderSession, spaceLayout } from './layout.js';
import './space.css';

const nomad = '0x001048331cd14cef40dd5da644a738e7324fe691';
const area = { left: 0, top: 0, width: 1110, height: 540 };
function Preview({ work }) {
  const model = useMemo(() => work && workbenchOverviewModel(work.draft), [work]);
  return model && <WorkbenchOverviewPreview name={work.name} model={model} thumbnail sidePreview />;
}
function Tile({ label, type, className, onOpen, children }) {
  return <button className={'space-tile ' + className} onClick={onOpen}>
    <span className="space-art" aria-hidden="true" inert="">{children}</span>
    <strong>{label}</strong><small>{type}</small>
  </button>;
}
function Space({ address }) {
  const [result, retry] = usePublishedProfile(address);
  const identity = useProfileIdentity(address);
  const publication = result.document;
  const space = useMemo(() => publication && spaceLayout(publication), [publication]);
  const persona = useMemo(() => createPublishedIdentityRackViewModel({ document: publication, identity }) || {
    address, profile: { displayName: identity?.name || address.slice(0, 8), avatarUrl: identity?.avatarUrl, description: identity?.description },
    officialProfile: identity, links: identity?.links || [], status: { metadata: identity?.status },
  }, [publication, identity, address]);
  const [card, setCard] = useState(true), [folderId, setFolderId] = useState(null);
  const [article, setArticle] = useState(false), [inspect, setInspect] = useState(null);
  const [lastFolder, setLastFolder] = useState(null);
  const host = useRef(null), pill = useRef(null), memory = useRef(null), origin = useRef(null);
  const articleClose = useRef(null), folderTrigger = useRef(null);
  const sessions = useMemo(() => new Map(space?.folders.map(f => [f.id, folderSession(address, f)]) || []), [address, space]);
  const folder = space?.folders.find(f => f.id === lastFolder);
  const camera = useCanvasViewport({ hostRef: host, area, destinations: [], memory, disabled: card || !!folderId || article || !!inspect });
  const position = camera.camera;
  const rootInert = card || folderId || article || inspect;
  function closeCard() { setCard(false); requestAnimationFrame(() => pill.current?.focus()); }
  function home() {
    setFolderId(null); setArticle(false); setInspect(null);
    requestAnimationFrame(() => (folderTrigger.current || host.current)?.focus({ preventScroll: true }));
  }
  function closeArticle() { setArticle(false); requestAnimationFrame(() => origin.current?.focus()); }
  useLayoutEffect(() => { if (article) articleClose.current?.focus(); }, [article]);
  useEffect(() => {
    function escape(event) {
      if (event.key !== 'Escape') return;
      if (card) { event.preventDefault(); closeCard(); }
      else if (article) { event.preventDefault(); closeArticle(); }
    }
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [card, article]);
  return <div className="space-app">
    <nav className="space-nav" aria-label="Space navigation" inert={card || article || inspect ? '' : undefined}>
      <WorkspaceSwitcher label="inscape" current={folderId ? folder?.name : 'Space'} destinations={{
        Space: home, Profile: () => setCard(true),
      }} />
      <div className="space-pill">
        <button ref={pill} aria-label="Open profile card" onClick={() => setCard(true)}>
          <VisitorPortrait src={persona.profile.avatarUrl} className="space-avatar" /></button>
        <button onClick={folderId ? home : () => setCard(true)}>{persona.profile.displayName}</button>
        {folderId && <span>/　{folder?.name}</span>}
      </div>
    </nav>
    <div className="space-scene" data-dim={card}>
      <main ref={host} className="space-surface" data-away={!!folderId} inert={rootInert ? '' : undefined}
        tabIndex={0} aria-label="Profile space" onKeyDown={camera.onKeyDown}>
        {space && position ? <div className="space-world" data-workbench-pan-surface=""
          style={{ transform: 'translate3d(' + position.offset.x + 'px,' + position.offset.y + 'px,0) scale(' + position.scale + ')' }}>
          {space.folders.map((f, i) => <Tile key={f.id} className={'space-stack stack-' + i} label={f.name}
            type={f.itemIds.length + (f.itemIds.length === 1 ? ' work' : ' works')}
            onOpen={event => { folderTrigger.current = event.currentTarget; setLastFolder(f.id); setFolderId(f.id);
              requestAnimationFrame(() => document.querySelector('.space-folder .space-view select')?.focus({ preventScroll: true })); }}>
            {[2, 1, 0].map(index => <span key={index} className="folio-sheet"><Preview work={space.byId.get(f.itemIds[index])} /></span>)}
          </Tile>)}
          {space.featured && <Tile className="space-featured" label={space.featured.name} type="Canvas"
            onOpen={event => { origin.current = event.currentTarget; setInspect(space.featured); }}><Preview work={space.featured} /></Tile>}
          {space.article && <Tile className="space-writing" label={space.article.title || 'Untitled article'} type="Article"
            onOpen={event => { origin.current = event.currentTarget; setArticle(true); }}><BookOpen size={26} strokeWidth={1} /></Tile>}
        </div> : !card && <div className="space-status" role="status">{publicationStatus(result)} {!result.busy && <button onClick={retry}>Retry</button>}</div>}
      </main>
      {folder && <div className="space-folder-layer" data-open={!!folderId} inert={!folderId || card ? '' : undefined}>
        <Folder key={folder.id} folder={folder} space={space} persona={persona} session={sessions.get(folder.id)} />
      </div>}
    </div>
    {space && <div className="space-reader" data-open={article} inert={article ? undefined : ''} onClick={e => { if (e.target === e.currentTarget) closeArticle(); }}>
      {space.article && <section role="dialog" aria-modal="true" aria-label="Article reader">
        <button ref={articleClose} aria-label="Close article" onClick={closeArticle}><X size={17} /></button>
        {article && <ArticleView article={space.article} />}
      </section>}
    </div>}
    {inspect && <CompositionSources snapshot={space.snapshot} profile={persona}><CanvasPresentation selected={inspect}
      model={workbenchOverviewModel(inspect.draft)} origin={origin.current.querySelector('.space-art')} onClose={() => {
        setInspect(null); requestAnimationFrame(() => origin.current?.focus()); }} /></CompositionSources>}
    <ProfileCard address={address} persona={persona} result={result} open={card} onClose={closeCard} pill={pill} retry={retry} />
  </div>;
}

const address = normalizeProfileAddress(new URLSearchParams(location.search).get('view') ?? nomad);
createRoot(document.getElementById('root')).render(address ? <Space address={address} /> : <p>Invalid Universal Profile address.</p>);

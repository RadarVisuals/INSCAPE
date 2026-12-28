import { useStartupDestinationReady } from '../signIn/StartupDestinationContext.jsx';
import WorkspaceBoundary from '../studio/saving/workspace/WorkspaceBoundary.jsx';
import { saveMissingSnapshots } from './curatedSnapshots.js';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import ToolPanel from '../ui/ToolPanel.jsx';
import LibraryWorkspace from '../studio/editor/EditorLibraryWorkspace.jsx';
import PublicWorkspaceHeader from '../profile/PublicWorkspaceHeader.jsx';
import { useSmallScreen } from '../studio/editor/StudioSmallScreen.jsx';
import StudioOnComputer from '../studio/StudioOnComputer.jsx';
import StudioBreadcrumb from '../studio/StudioBreadcrumb.jsx';
import { overviewRoomOpeners } from '../studio/studioRoom.js';
import VisitorLightField from '../profile/VisitorLightField.jsx';
import '../profile/visitorProfile.css';
import useProfileSource from './useProfileSource.js';
import { useLibraryStore } from './state/useLibraryStore.js';
import { createLibraryCategoryCommands } from './useLibraryBrowser.js';
import { ungroupedAssetIds } from './browser/ownedCollectionGroups.js';
import { createLibraryPagePreferences } from './libraryPagePreferences.js';
import { curatedDisplayAssets, withLivePreview } from './curationStore.js';
import '../studio/editor/editor.css';
import './curation.css';

// Adding more works than this at once is asked first.
const MANY_WORKS = 50;

function LibraryPane({ role, boundsRef, active, onActivate, data, commands }) {
  const title = role === 'source' ? 'On your profile' : 'In your library';
  const [frame, setFrame] = useState(() => {
    const stacked = innerWidth < 720;
    if (stacked) {
      const height = Math.floor((innerHeight - 90) / 2);
      return { width: innerWidth - 24, height, left: 12, top: role === 'source' ? 10 : height + 22 };
    }
    const gap = 20;
    const total = Math.min(innerWidth - 40, Math.max(780, Math.round(innerWidth * 0.62)));
    const sourceWidth = Math.round((total - gap) * 0.45);
    const height = Math.round((innerHeight - 44) * 0.68);
    const left = Math.round((innerWidth - total) / 2);
    return { width: role === 'source' ? sourceWidth : total - gap - sourceWidth, height,
      left: role === 'source' ? left : left + sourceWidth + gap, top: Math.round((innerHeight - 44 - height) / 2) };
  });
  const [preferences] = useState(() => createLibraryPagePreferences({ role, profile: data.ownerContext, storage: globalThis.localStorage }));
  return <ToolPanel title={title} label={title} frame={frame} onFrameChange={setFrame} boundsRef={boundsRef}
    minimumWidth={230} minimumHeight={160} active={active} onActivate={onActivate} chrome="flat"
    className="curation-library" data-curation-pane={role} data-workflow-material="tactile" data-workflow-finish="flat" data-workflow-palette="editor">
    {renderHeader => <>{renderHeader()}<LibraryWorkspace embedded previewRecords={null} resizable={false} phase="open" label={title + ' assets'}
      preferenceStore={preferences} data={data} categoryCommands={commands} /></>}
  </ToolPanel>;
}

// The Library shares the Studio's room: same field, same header, same rooms.
function LibraryRoom({ profileAddress, destinations, account, onDisconnect, children }) {
  useStartupDestinationReady();
  return <div className="curation-page visitor-publication studio__token-scope">
    <VisitorLightField />
    <PublicWorkspaceHeader model={{ address: profileAddress }} account={account} current="Studio"
      onProfile={destinations.Profile} onWorks={destinations.Gallery} onWriting={destinations.Writing}
      ownerDestinations={destinations} onDisconnect={onDisconnect} />
    <StudioBreadcrumb current="library" onStart={overviewRoomOpeners(destinations.Studio)?.onStart} />
    {children}
  </div>;
}

// Picking works means dragging between two panels, which needs a larger screen.
export default function CurationPage(props) {
  const small = useSmallScreen();
  if (small) return <LibraryRoom {...props}>
    <main className="curation-on-computer"><StudioOnComputer /></main>
  </LibraryRoom>;
  return <WorkspaceBoundary profile={props.profileAddress}><CurationWorkspace {...props} /></WorkspaceBoundary>;
}

function CurationWorkspace(props) {
  const { profileAddress } = props;
  const bounds = useRef(null);
  const [active, setActive] = useState('source');
  useLayoutEffect(() => { useLibraryStore.getState().setProfileAddress(profileAddress); }, [profileAddress]);
  const persistenceError = useLibraryStore(state => state.profileAddress === profileAddress.toLowerCase() ? state.persistenceError : null);
  const { data: profileSource, records, change, workspace, ids, images, missing } = useProfileSource(profileAddress);
  useEffect(() => {
    const state = useLibraryStore.getState();
    if (!missing.length || state.workspace !== workspace || state.persistenceError) return;
    const next = saveMissingSnapshots(workspace, missing, records);
    if (next !== workspace) state.replaceWorkspace(next);
  }, [missing, records, workspace]);
  const commands = useMemo(() => {
    const base = createLibraryCategoryCommands(profileAddress);
    return { ...base,
      setCategoryAssets: (folder, items, value) => base.setCategoryAssets(folder, items, value, ids),
      setCategoryImage: (folder, id, url, value) => base.setCategoryImage(folder, id, url, value, ids),
    };
  }, [profileAddress, ids]);
  const [manyWorks, setManyWorks] = useState(null);
  const add = (selected, folder, url) => {
    const items = ungroupedAssetIds(profileSource.assets, selected);
    if (items.length <= MANY_WORKS) return change('add', items, folder, url);
    setManyWorks({ count: items.length, cancel: () => setManyWorks(null), confirm: () => {
      setManyWorks(null);
      return change('add', items, folder, url);
    } });
    return true;
  };
  const source = { ...profileSource, onCurationAction: add, manyWorks };
  const assets = useMemo(() => workspace
    ? curatedDisplayAssets(workspace, ids).map(asset => withLivePreview(asset, records)) : [],
  [workspace, ids, records]);
  const destination = { ownerContext: profileAddress, favorites: workspace?.favorites || [],
    assets, categories: workspace?.folders || [], categoryOrganization: workspace?.categoryOrganization,
    status: workspace ? 'ready' : 'loading', workspaceReady: Boolean(workspace), persistenceError,
    curationRole: 'destination', curatedCount: ids.length,
    curatedImages: images, onCurationAction: (items, folder, url, urls) => change('remove', items, null, url, urls), onReorder: (items, before) => change('reorder', items, before) };
  return <LibraryRoom {...props}>
    <main ref={bounds} className="curation-panels">
      <LibraryPane role="source" boundsRef={bounds} data={source} active={active === 'source'} onActivate={() => setActive('source')} />
      <LibraryPane role="destination" boundsRef={bounds} data={destination} commands={commands} active={active === 'destination'} onActivate={() => setActive('destination')} />
    </main>
  </LibraryRoom>;
}

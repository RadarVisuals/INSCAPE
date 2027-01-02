import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { libraryPreviewUrl } from '../library/data/libraryImagePreview.js';
import { useStartupDestinationReady } from '../signIn/StartupDestinationContext.jsx';
import CompositionSources from '../gallery/CompositionSources.jsx';
import NativeComposition from '../gallery/NativeComposition.jsx';
import { TilePictures } from '../studio/image/fittingPicture.js';
import { ProfileCardModel } from './ProfileCardContent.jsx';
import { PageDoors, pageDoors } from './doors.js';
import FolderMenu from './FolderMenu.jsx';
import { withoutMenu } from '../studio/composition/folderPage.js';
import { compositionBentoSettings } from '../studio/composition/compositionBento.js';
import { profilePageView } from '../studio/composition/profilePage.js';
import { restTabIconAs } from '../app/tabIcon/tabIcon.js';
import { useInterfaceTheme } from '../app/theme/interfaceTheme.js';

// The maker's logo is the browser tab icon while their Profile page is open.
function useLogoFavicon(logo) {
  const url = logo ? libraryPreviewUrl(logo.url, 64) : null;
  useEffect(() => {
    if (!url) return undefined;
    restTabIconAs(url);
    return () => restTabIconAs(null);
  }, [url]);
}

const scroller = root => root.closest('.studio-visitor-scroll, .visitor-publication');

// The page behind a door starts at its top. Back on the Profile page the visitor
// is at the door they came from, as they left it. Returns what notes that place
// before a visitor goes through a door.
function useArrival(root, scapeId) {
  const left = useRef(0), arrived = useRef(scapeId);
  // A page measures its room first and has its tiles right after that.
  const [laidOut, setLaidOut] = useState(scapeId);
  useLayoutEffect(() => setLaidOut(scapeId), [scapeId]);
  useLayoutEffect(() => {
    const from = arrived.current;
    if (from === laidOut) return;
    arrived.current = laidOut;
    scroller(root.current).scrollTo(0, laidOut ? 0 : left.current);
    const door = !laidOut && root.current.querySelector(`[data-goes-to="${CSS.escape(from)}"]`);
    // Focus also brings a door into view that was not when the visitor left.
    if (door) door.focus();
    else root.current.focus({ preventScroll: true });
  }, [root, laidOut]);
  return useCallback(() => { if (!arrived.current) left.current = scroller(root.current).scrollTop; }, [root]);
}

// The Profile page (`entry`) or, with `scapeId`, the page behind one of its doors.
export default function VisitorLanding({ snapshot, entry: landing, profile = null, scapeId = null, onOpenDoor }) {
  useStartupDestinationReady(true);
  useLogoFavicon(profile?.brand?.logo);
  const root = useRef(null);
  const doors = useMemo(() => pageDoors(landing.draft, snapshot.entries), [landing, snapshot]);
  const door = doors.find(item => item.id === scapeId) || null;
  const entry = door ? snapshot.entries.find(item => item.id === door.id) : landing;
  const leave = useArrival(root, door?.id || null);
  const draft = useMemo(() => door ? withoutMenu(entry.draft, { check: false }) : entry.draft, [door, entry]);
  const pages = useMemo(() => ({ doors, current: door?.id || null,
    open: onOpenDoor && (id => { leave(); onOpenDoor(id); }) }), [doors, door, onOpenDoor, leave]);
  const area = draft.canvas?.area, { padding } = compositionBentoSettings(draft);
  const aspect = area?.width > 0 && area?.height > 0 ? area.width / area.height : undefined;
  const { mode } = useInterfaceTheme();
  const page = useMemo(() => profilePageView(draft, mode), [draft, mode]);
  // A page without a margin takes the full width of a phone.
  const bleed = padding === 0;
  return <main ref={root} tabIndex={-1} data-bleed={bleed || undefined} data-published-focus-fallback className="visitor-landing" aria-label={entry.name}
    data-page={snapshot.profileAddress} data-scape={door?.id} data-lead={door?.work?.id}
    style={aspect && { '--landing-aspect': aspect, '--landing-inset': padding / area.width, '--landing-full': `${area.width}px` }}>
    {door && <FolderMenu address={snapshot.profileAddress} model={profile} doors={doors} current={door.id} onOpen={pages.open} />}
    <ProfileCardModel.Provider value={profile}><PageDoors.Provider value={pages}>
      <CompositionSources key={entry.id} snapshot={snapshot} artist={profile?.profile?.displayName}>
        <TilePictures>
          <NativeComposition composition={page} interactive fit showing={door?.work?.id} />
        </TilePictures>
      </CompositionSources>
    </PageDoors.Provider></ProfileCardModel.Provider>
  </main>;
}

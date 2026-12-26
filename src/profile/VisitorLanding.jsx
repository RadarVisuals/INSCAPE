import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { libraryPreviewUrl } from '../library/data/libraryImagePreview.js';
import { useStartupDestinationReady } from '../signIn/StartupDestinationContext.jsx';
import CompositionSources from '../gallery/CompositionSources.jsx';
import NativeComposition from '../gallery/NativeComposition.jsx';
import { ProfileCardModel } from './ProfileCardContent.jsx';
import { cardLayoutOf, PageDoors, pageDoors } from './doors.js';
import { compositionBentoSettings } from '../studio/composition/compositionBento.js';
import { profilePageView } from '../studio/composition/profilePage.js';
import { useInterfaceTheme } from '../app/theme/interfaceTheme.js';

const INSCAPE_FAVICON = '/assets/brand/inscape-logo-outer-white-ring.svg';

// The maker's logo is the browser tab icon while their Profile page is open.
function useLogoFavicon(logo) {
  const url = logo ? libraryPreviewUrl(logo.url, 64) : null;
  useEffect(() => {
    const icon = document.querySelector('link[rel="icon"]');
    if (!url || !icon) return undefined;
    icon.setAttribute('href', url);
    icon.removeAttribute('type');
    return () => {
      icon.setAttribute('href', INSCAPE_FAVICON);
      icon.setAttribute('type', 'image/svg+xml');
    };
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
  const pages = useMemo(() => ({ doors, cardLayout: cardLayoutOf(landing.draft), current: door?.id || null,
    open: onOpenDoor && (id => { leave(); onOpenDoor(id); }) }), [landing, doors, door, onOpenDoor, leave]);
  const area = entry.draft.canvas?.area;
  const aspect = area?.width > 0 && area?.height > 0 ? area.width / area.height : undefined;
  const { mode } = useInterfaceTheme();
  const page = useMemo(() => profilePageView(entry.draft, mode), [entry.draft, mode]);
  // A page without a margin takes the full width of a phone.
  const bleed = compositionBentoSettings(entry.draft).padding === 0;
  return <main ref={root} tabIndex={-1} data-bleed={bleed || undefined} data-published-focus-fallback className="visitor-landing" aria-label={entry.name}
    data-page={snapshot.profileAddress} data-scape={door?.id} data-lead={door?.work?.id}
    style={aspect && { '--landing-aspect': aspect }}>
    <ProfileCardModel.Provider value={profile}><PageDoors.Provider value={pages}>
      <CompositionSources key={entry.id} snapshot={snapshot} artist={profile?.profile?.displayName}>
        <NativeComposition composition={page} interactive fit showing={door?.work?.id} />
      </CompositionSources>
    </PageDoors.Provider></ProfileCardModel.Provider>
  </main>;
}

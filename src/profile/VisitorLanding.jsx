import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { libraryPreviewUrl } from '../library/data/libraryImagePreview.js';
import { useStartupDestinationReady } from '../signIn/StartupDestinationContext.jsx';
import CompositionSources from '../gallery/CompositionSources.jsx';
import NativeComposition from '../gallery/NativeComposition.jsx';
import { ProfileCardModel } from './ProfileCardContent.jsx';
import { PageDoors, pageDoors } from './doors.js';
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

// Another page of the profile starts at its top, and has the keyboard.
function useArrival(root, page) {
  const shown = useRef(page);
  useLayoutEffect(() => {
    if (shown.current === page) return;
    shown.current = page;
    root.current.focus({ preventScroll: true });
    root.current.closest('.studio-visitor-scroll, .visitor-publication')?.scrollTo(0, 0);
  }, [root, page]);
}

// The Profile page (`entry`) or, with `scapeId`, the page behind one of its doors.
export default function VisitorLanding({ snapshot, entry: landing, profile = null, scapeId = null, onOpenDoor }) {
  useStartupDestinationReady(true);
  useLogoFavicon(profile?.brand?.logo);
  const root = useRef(null);
  const doors = useMemo(() => pageDoors(landing.draft, snapshot.entries), [landing, snapshot]);
  const door = doors.find(item => item.id === scapeId) || null;
  const entry = door ? snapshot.entries.find(item => item.id === door.id) : landing;
  const pages = useMemo(() => ({ doors, current: door?.id || null, open: onOpenDoor }), [doors, door, onOpenDoor]);
  useArrival(root, entry.id);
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
        <NativeComposition composition={page} interactive fit />
      </CompositionSources>
    </PageDoors.Provider></ProfileCardModel.Provider>
  </main>;
}

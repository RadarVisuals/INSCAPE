import { lazy, Suspense, useEffect } from 'react';
import { libraryPreviewUrl } from '../library/data/libraryImagePreview.js';
import { useStartupDestinationReady } from '../signIn/StartupDestinationContext.jsx';
import CompositionSources from '../gallery/CompositionSources.jsx';
import NativeComposition from '../gallery/NativeComposition.jsx';
import { ProfileCardModel } from './ProfileCardContent.jsx';
import PageTexture from '../studio/composition/PageTexture.jsx';
import { compositionBentoSettings } from '../studio/composition/compositionBento.js';

// The room and its motion load only for a scape of cells.
const ScapeRoom = lazy(() => import('./ScapeRoom.jsx'));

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

// `linked`: each chapter has its own address (the visitor's page, not the Studio's preview).
export default function VisitorLanding({ snapshot, entry, profile = null, linked = false, arrive = 0 }) {
  useStartupDestinationReady(true);
  useLogoFavicon(profile?.brand?.logo);
  const area = entry.draft.canvas?.area;
  const aspect = area?.width > 0 && area?.height > 0 ? area.width / area.height : undefined;
  // The maker's page colour covers the Inscape field under the header.
  const background = entry.draft.backgroundColor;
  const style = { ...(aspect && { '--landing-aspect': aspect }), ...(background && { background }) };
  // Without a margin the page has no frame of page colour around it.
  const bleed = compositionBentoSettings(entry.draft).padding === 0;
  // A bento scape opens as a room of pages.
  const room = entry.draft.cells?.length > 0;
  return <main tabIndex={-1} data-bleed={bleed || undefined} data-room={room || undefined} data-published-focus-fallback className="visitor-landing" aria-label={entry.name} style={style}>
    <ProfileCardModel.Provider value={profile}>
      <CompositionSources snapshot={snapshot}>
        {room ? <Suspense fallback={null}><ScapeRoom composition={entry.draft} linked={linked} arrive={arrive} /></Suspense> : <NativeComposition composition={entry.draft} interactive fit />}
      </CompositionSources>
    </ProfileCardModel.Provider>
    <PageTexture texture={entry.draft.texture} />
  </main>;
}

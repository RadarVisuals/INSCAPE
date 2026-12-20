import { useEffect, useMemo } from 'react';
import { libraryPreviewUrl } from '../library/data/libraryImagePreview.js';
import { useStartupDestinationReady } from '../signIn/StartupDestinationContext.jsx';
import CompositionSources from '../gallery/CompositionSources.jsx';
import NativeComposition from '../gallery/NativeComposition.jsx';
import { useScapePages, ScapePageNavigation } from '../gallery/ScapePages.jsx';
import { compositionPageDocument, compositionPages } from '../studio/composition/compositionPages.js';
import useMediaQuery from '../ui/useMediaQuery.js';
import { ProfileCardModel } from './ProfileCardContent.jsx';
import PageTexture from '../studio/composition/PageTexture.jsx';
import { compositionBentoSettings } from '../studio/composition/compositionBento.js';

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

// Upright or sideways, so turning a phone keeps the page, and a work that is
// open full screen stays open.
const PHONE = '(max-width: 640px), (orientation: landscape) and (max-height: 500px) and (pointer: coarse)';

// On a phone the pages of a scape follow each other down the screen.
function StackedPages({ scape }) {
  const pages = useMemo(() => compositionPages(scape).map((page, index) => ({ id: page.id, page: compositionPageDocument(scape, index) })), [scape]);
  return pages.map(({ id, page }) => <NativeComposition key={id} composition={page} interactive fit />);
}

export default function VisitorLanding({ snapshot, entry, profile = null }) {
  useStartupDestinationReady(true);
  useLogoFavicon(profile?.brand?.logo);
  const stacked = useMediaQuery(PHONE);
  const pages = useScapePages(entry.draft, { keyboard: !stacked }), paged = pages.count > 1;
  const area = entry.draft.canvas?.area;
  const aspect = area?.width > 0 && area?.height > 0 ? area.width / area.height : undefined;
  // The maker's page colour covers the Inscape field under the header.
  const background = entry.draft.backgroundColor;
  const style = { ...(aspect && { '--landing-aspect': aspect }), ...(background && { background }) };
  // Without a margin the page has no frame of page colour around it.
  const bleed = compositionBentoSettings(entry.draft).padding === 0;
  return <main tabIndex={-1} data-bleed={bleed || undefined} data-pages={!paged ? undefined : stacked ? 'stacked' : 'turning'} data-published-focus-fallback className="visitor-landing" aria-label={entry.name} style={style}>
    <ProfileCardModel.Provider value={profile}>
      <CompositionSources snapshot={snapshot}>
        {paged && stacked ? <StackedPages scape={entry.draft} /> : <div key={pages.index} className={paged ? 'visitor-landing-page scape-page-arrives' : 'visitor-landing-page'}>
          <NativeComposition composition={pages.page} interactive fit /></div>}
      </CompositionSources>
    </ProfileCardModel.Provider>
    <PageTexture texture={entry.draft.texture} />
    {!stacked && <ScapePageNavigation pages={pages} background={background} />}
  </main>;
}

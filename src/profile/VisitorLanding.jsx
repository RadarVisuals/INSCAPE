import { useEffect, useMemo } from 'react';
import { libraryPreviewUrl } from '../library/data/libraryImagePreview.js';
import { useStartupDestinationReady } from '../signIn/StartupDestinationContext.jsx';
import CompositionSources from '../gallery/CompositionSources.jsx';
import NativeComposition from '../gallery/NativeComposition.jsx';
import StackedPages from '../gallery/pages/StackedPages.jsx';
import TurningPages from '../gallery/pages/TurningPages.jsx';
import useMediaQuery from '../ui/useMediaQuery.js';
import { ProfileCardModel } from './ProfileCardContent.jsx';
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

// Upright or sideways, so turning a phone keeps the page, and a work that is
// open full screen stays open.
const PHONE = '(max-width: 640px), (orientation: landscape) and (max-height: 500px) and (pointer: coarse)';

// The page a visitor was on, per profile, until the site is loaded again.
const visitedPages = new Map();

export default function VisitorLanding({ snapshot, entry, profile = null, pageMemory = visitedPages }) {
  useStartupDestinationReady(true);
  useLogoFavicon(profile?.brand?.logo);
  const area = entry.draft.canvas?.area;
  const aspect = area?.width > 0 && area?.height > 0 ? area.width / area.height : undefined;
  const { mode } = useInterfaceTheme();
  const paged = Boolean(entry.draft.pages), phone = useMediaQuery(PHONE);
  const page = useMemo(() => paged ? null : profilePageView(entry.draft, mode), [paged, entry.draft, mode]);
  const Pages = phone ? StackedPages : TurningPages;
  // A page without a margin takes the full width of a phone.
  const bleed = compositionBentoSettings(entry.draft).padding === 0;
  return <main tabIndex={-1} data-bleed={bleed || undefined} data-pages={paged ? phone ? 'stacked' : 'turning' : undefined} data-published-focus-fallback className="visitor-landing" aria-label={entry.name} style={aspect && { '--landing-aspect': aspect }}>
    <ProfileCardModel.Provider value={profile}>
      <CompositionSources snapshot={snapshot} artist={profile?.profile?.displayName}>
        {paged ? <Pages key={entry.draft.pages.map(item => item.id).join()} scape={entry.draft} mode={mode} address={snapshot.profileAddress} memory={pageMemory} />
          : <NativeComposition composition={page} interactive fit />}
      </CompositionSources>
    </ProfileCardModel.Provider>
  </main>;
}

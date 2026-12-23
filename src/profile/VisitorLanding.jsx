import { useEffect, useMemo } from 'react';
import { libraryPreviewUrl } from '../library/data/libraryImagePreview.js';
import { useStartupDestinationReady } from '../signIn/StartupDestinationContext.jsx';
import CompositionSources from '../gallery/CompositionSources.jsx';
import NativeComposition from '../gallery/NativeComposition.jsx';
import { ProfileCardModel } from './ProfileCardContent.jsx';
import PageTexture from '../studio/composition/PageTexture.jsx';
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

export default function VisitorLanding({ snapshot, entry, profile = null }) {
  useStartupDestinationReady(true);
  useLogoFavicon(profile?.brand?.logo);
  const area = entry.draft.canvas?.area;
  const aspect = area?.width > 0 && area?.height > 0 ? area.width / area.height : undefined;
  const { mode } = useInterfaceTheme();
  const page = useMemo(() => profilePageView(entry.draft, mode), [entry.draft, mode]);
  // A page without a margin takes the full width of a phone.
  const bleed = compositionBentoSettings(entry.draft).padding === 0;
  return <main tabIndex={-1} data-bleed={bleed || undefined} data-published-focus-fallback className="visitor-landing" aria-label={entry.name} style={aspect && { '--landing-aspect': aspect }}>
    <ProfileCardModel.Provider value={profile}>
      <CompositionSources snapshot={snapshot} artist={profile?.profile?.displayName} texture={entry.draft.texture}>
        <NativeComposition composition={page} interactive fit />
      </CompositionSources>
    </ProfileCardModel.Provider>
    <PageTexture texture={entry.draft.texture} />
  </main>;
}

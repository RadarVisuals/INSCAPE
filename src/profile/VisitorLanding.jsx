import { useEffect } from 'react';
import { libraryPreviewUrl } from '../library/data/libraryImagePreview.js';
import { useStartupDestinationReady } from '../signIn/StartupDestinationContext.jsx';
import CompositionSources from '../gallery/CompositionSources.jsx';
import NativeComposition from '../gallery/NativeComposition.jsx';
import { ProfileCardModel } from './ProfileCardContent.jsx';
import PageTexture from '../studio/composition/PageTexture.jsx';
import { compositionBentoSettings } from '../studio/composition/compositionBento.js';

// The maker's logo is the browser tab icon while their Profile page is open.
function useLogoFavicon(logo) {
  const url = logo ? libraryPreviewUrl(logo.url, 64) : null;
  useEffect(() => {
    const icon = document.querySelector('link[rel="icon"]');
    if (!url || !icon) return undefined;
    const before = { href: icon.getAttribute('href'), type: icon.getAttribute('type') };
    icon.setAttribute('href', url);
    icon.removeAttribute('type');
    return () => {
      icon.setAttribute('href', before.href);
      if (before.type) icon.setAttribute('type', before.type);
    };
  }, [url]);
}

export default function VisitorLanding({ snapshot, entry, profile = null, interactive = true }) {
  useStartupDestinationReady(true);
  useLogoFavicon(profile?.brand?.logo);
  const area = entry.draft.canvas?.area;
  const aspect = area?.width > 0 && area?.height > 0 ? area.width / area.height : undefined;
  // The maker's page colour covers the Inscape field under the header.
  const background = entry.draft.backgroundColor;
  const style = { ...(aspect && { '--landing-aspect': aspect }), ...(background && { background }) };
  // Without a margin the page runs edge to edge: a full-width work has no frame.
  const bleed = compositionBentoSettings(entry.draft).padding === 0;
  return <main tabIndex={-1} data-bleed={bleed || undefined} data-published-focus-fallback className="visitor-landing" aria-label={entry.name} style={style}>
    <ProfileCardModel.Provider value={profile}>
      <CompositionSources snapshot={snapshot}>
        <NativeComposition composition={entry.draft} interactive={interactive} fit />
      </CompositionSources>
    </ProfileCardModel.Provider>
    <PageTexture texture={entry.draft.texture} />
  </main>;
}

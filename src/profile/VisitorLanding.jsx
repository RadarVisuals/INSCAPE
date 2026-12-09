import { useStartupDestinationReady } from '../signIn/StartupDestinationContext.jsx';
import CompositionSources from '../gallery/CompositionSources.jsx';
import NativeComposition from '../gallery/NativeComposition.jsx';
import { ProfileCardModel } from './ProfileCardContent.jsx';
import PageTexture from '../studio/composition/PageTexture.jsx';
import { compositionBentoSettings } from '../studio/composition/compositionBento.js';

export default function VisitorLanding({ snapshot, entry, profile = null }) {
  useStartupDestinationReady(true);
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
        <NativeComposition composition={entry.draft} interactive fit />
      </CompositionSources>
    </ProfileCardModel.Provider>
    <PageTexture texture={entry.draft.texture} />
  </main>;
}

import { useStartupDestinationReady } from '../signIn/StartupDestinationContext.jsx';
import CompositionSources from '../gallery/CompositionSources.jsx';
import NativeComposition from '../gallery/NativeComposition.jsx';
import { ProfileCardModel } from './ProfileCardContent.jsx';

export default function VisitorLanding({ snapshot, entry, profile = null }) {
  useStartupDestinationReady(true);
  const area = entry.draft.canvas?.area;
  const aspect = area?.width > 0 && area?.height > 0 ? area.width / area.height : undefined;
  // The maker's page colour covers the Inscape field under the header.
  const background = entry.draft.backgroundColor;
  const style = { ...(aspect && { '--landing-aspect': aspect }), ...(background && { background }) };
  return <main tabIndex={-1} data-published-focus-fallback className="visitor-landing" aria-label={entry.name} style={style}>
    <ProfileCardModel.Provider value={profile}>
      <CompositionSources snapshot={snapshot}>
        <NativeComposition composition={entry.draft} interactive fit />
      </CompositionSources>
    </ProfileCardModel.Provider>
  </main>;
}

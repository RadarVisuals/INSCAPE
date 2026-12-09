import { useStartupDestinationReady } from '../signIn/StartupDestinationContext.jsx';
import CompositionSources from '../gallery/CompositionSources.jsx';
import NativeComposition from '../gallery/NativeComposition.jsx';
import { ProfileCardModel } from './ProfileCardContent.jsx';

export default function VisitorLanding({ snapshot, entry, profile = null }) {
  useStartupDestinationReady(true);
  return <main tabIndex={-1} data-published-focus-fallback className="visitor-landing" aria-label={entry.name}>
    <ProfileCardModel.Provider value={profile}>
      <CompositionSources snapshot={snapshot}>
        <NativeComposition composition={entry.draft} interactive />
      </CompositionSources>
    </ProfileCardModel.Provider>
  </main>;
}

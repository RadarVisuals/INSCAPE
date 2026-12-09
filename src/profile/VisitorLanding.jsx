import { useStartupDestinationReady } from '../signIn/StartupDestinationContext.jsx';
import CompositionSources from '../gallery/CompositionSources.jsx';
import NativeComposition from '../gallery/NativeComposition.jsx';

export default function VisitorLanding({ snapshot, entry }) {
  useStartupDestinationReady(true);
  return <main tabIndex={-1} data-published-focus-fallback className="visitor-landing" aria-label={entry.name}>
    <CompositionSources snapshot={snapshot}>
      <NativeComposition composition={entry.draft} interactive />
    </CompositionSources>
  </main>;
}

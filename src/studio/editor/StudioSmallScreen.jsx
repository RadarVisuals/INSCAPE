import { useEffect, useState } from 'react';
import { StartupDestinationReady } from '../../signIn/StartupDestinationContext.jsx';

// Phones and small tablets; a desktop window zoomed to 200 % keeps the editor.
const SMALL_SCREEN = '(max-width: 899px) and (pointer: coarse), (max-width: 599px)';

export function useSmallScreen() {
  const [small, setSmall] = useState(() => globalThis.matchMedia?.(SMALL_SCREEN).matches === true);
  useEffect(() => {
    const media = globalThis.matchMedia?.(SMALL_SCREEN);
    if (!media) return;
    const change = () => setSmall(media.matches);
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);
  return small;
}

// The editor needs room for the page and its panels. On a phone the maker
// still reaches their profile and the overview of their scapes.
export default function StudioSmallScreen({ onOpenProfile, onOpenCompositionOverview }) {
  return <main className="published-profile-status" data-published-focus-fallback tabIndex={-1}>
    <StartupDestinationReady />
    <section className="published-profile-status__card">
      <header><h1>Studio works on a larger screen</h1></header>
      <div className="published-profile-status__body">
        <p>Open Studio on a computer or tablet in landscape to edit this scape. Your drafts are saved on this device.</p>
        {onOpenProfile && <button type="button" className="published-profile-retry" onClick={onOpenProfile}>
          View your profile</button>}
        {onOpenCompositionOverview && <button type="button" className="published-profile-retry"
          onClick={onOpenCompositionOverview}>All scapes</button>}
      </div>
    </section>
  </main>;
}

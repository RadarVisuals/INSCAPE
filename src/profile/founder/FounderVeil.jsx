import { useId, useSyncExternalStore } from 'react';
import ProfileAvatar from '../ProfileAvatar.jsx';
import { inscapeAvatarUrl } from '../ProfileCardContent.jsx';

const still = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const watchMotion = change => {
  const query = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  query?.addEventListener('change', change);
  return () => query?.removeEventListener('change', change);
};

// Under the founder's card: their Inscape profile picture, blurred out of
// recognition and slowly warping like something seen through water. It
// leans a little toward the pointer. It moves, so no picture a maker puts
// behind a card can pass for it.
export default function FounderVeil({ model, identity }) {
  const id = useId().replace(/:/g, '');
  const reduced = useSyncExternalStore(watchMotion, still, () => false);
  const url = inscapeAvatarUrl(model) || (identity?.status === 'RESOLVED' ? identity.avatarUrl : null) || model.officialProfile.avatarUrl;
  if (!url) return null;
  return <div className="founder-veil" aria-hidden="true">
    <svg className="founder-veil-filter" width="0" height="0">
      <filter id={`founder-veil-${id}`} x="-20%" y="-20%" width="140%" height="140%">
        <feTurbulence type="fractalNoise" baseFrequency="0.018" numOctaves="2" seed="7" result="water">
          {!reduced && <animate attributeName="baseFrequency" dur="22s" values="0.014;0.022;0.016;0.014" repeatCount="indefinite" />}
        </feTurbulence>
        <feDisplacementMap in="SourceGraphic" in2="water" scale="34" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
    <div className="founder-veil-picture" style={{ filter: `url(#founder-veil-${id}) grayscale(1) contrast(1.25) blur(8px)` }}>
      <ProfileAvatar url={url} />
    </div>
  </div>;
}

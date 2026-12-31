import { useStartupDestinationReady } from '../signIn/StartupDestinationContext.jsx';
import { UserRound } from 'lucide-react';
import ProfileAvatar from './ProfileAvatar.jsx';
import PersonaAvatars from './linkedProfiles/PersonaAvatars.jsx';
import { useLinkedPersonas } from './linkedProfiles/LinkedProfiles.jsx';
import ProfileCardContent from './ProfileCardContent.jsx';
import './publishedCompositions.css';

export function VisitorPortrait({ src, name = '', className }) {
  return <span className={className}>
    <ProfileAvatar url={src} alt={name} fallback={<UserRound aria-hidden="true" />} />
  </span>;
}

// `notice` is a line above the card, where it is in view on every screen.
export default function VisitorProfile({ model, identity, notice, backgroundReady = true }) {
  const identityPending = identity?.status === 'IDLE' || identity?.status === 'LOADING';
  const linked = useLinkedPersonas(model.address);
  useStartupDestinationReady(!identityPending && backgroundReady);
  return <main tabIndex={-1} data-published-focus-fallback className="visitor-profile-card" aria-labelledby="visitor-name">
    {notice && <p className="visitor-notice">{notice}</p>}
    <div className="visitor-profile-stage">
      <ProfileCardContent model={model} identity={identity} headingId="visitor-name" />
      {linked && <PersonaAvatars others={linked.personas.slice(1)} onVisit={linked.visit} />}
    </div>
  </main>;
}

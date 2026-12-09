import { useState } from 'react';
import { useStartupDestinationReady } from '../signIn/StartupDestinationContext.jsx';
import { UserRound } from 'lucide-react';
import LibraryArtworkImage from '../artwork/LibraryArtworkImage.jsx';
import ProfileCardContent from './ProfileCardContent.jsx';
import './publishedCompositions.css';

export function VisitorPortrait({ src, name = '', className }) {
  const [failedSource, setFailedSource] = useState(null);
  return <span className={className}>
    {src && src !== failedSource ? <LibraryArtworkImage src={src} alt={name} onError={() => setFailedSource(src)} />
      : <UserRound aria-hidden="true" />}
  </span>;
}

export default function VisitorProfile({ model, identity, backgroundReady = true }) {
  const identityPending = identity?.status === 'IDLE' || identity?.status === 'LOADING';
  useStartupDestinationReady(!identityPending && backgroundReady);
  return <main tabIndex={-1} data-published-focus-fallback className="visitor-profile-card" aria-labelledby="visitor-name">
    <div className="visitor-profile-stage">
      <ProfileCardContent model={model} identity={identity} headingId="visitor-name" />
    </div>
  </main>;
}

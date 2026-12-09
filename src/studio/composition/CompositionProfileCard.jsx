import { useState } from 'react';
import { Link2, UserRound } from 'lucide-react';
import { useProfileIdentity } from '../../profile/identity/state/useProfileIdentity.js';
import LibraryArtworkImage from '../../artwork/LibraryArtworkImage.jsx';
import './compositionProfileCard.css';

// The artist's own Universal Profile as one bento tile. It reads the live
// profile, so the Studio and the published scape always show the same card.
export default function CompositionProfileCard({ address, interactive = true }) {
  const identity = useProfileIdentity(address);
  const [failed, setFailed] = useState(null);
  const name = identity?.name || (address ? `${address.slice(0, 6)}…${address.slice(-4)}` : 'Profile');
  const portrait = identity?.avatarUrl;
  const statement = (identity?.description || '').split(/\n\s*\n/u).map(p => p.trim()).find(Boolean);
  const links = interactive ? identity?.links || [] : [];
  return <div className="composition-profile-card"><div className="composition-profile-body">
    <span className="composition-profile-portrait">
      {portrait && portrait !== failed ? <LibraryArtworkImage src={portrait} alt="" onError={() => setFailed(portrait)} />
        : <UserRound aria-hidden="true" />}
    </span>
    <div className="composition-profile-copy">
      <h2>{name}</h2>
      {statement && <p>{statement}</p>}
      {identity?.tags?.length > 0 && <ul aria-label="Disciplines">{identity.tags.map(tag => <li key={tag}>{tag}</li>)}</ul>}
      {links.length > 0 && <nav aria-label="Profile links">{links.map(link =>
        <a key={link.id} href={link.url} target="_blank" rel="noreferrer"><Link2 aria-hidden="true" />{link.label}</a>)}</nav>}
    </div>
  </div></div>;
}

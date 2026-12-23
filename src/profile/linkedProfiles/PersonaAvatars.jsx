import { useState } from 'react';
import { UserRound } from 'lucide-react';
import ProfileAvatar from '../ProfileAvatar.jsx';
import { usePersona } from './usePersona.js';
import './personaAvatars.css';

// More pictures than this would crowd a card; the rest are on its back.
const SHOWN = 3;

function PersonaAvatar({ address, onVisit, onPoint }) {
  const { name, avatarUrl, avatarCandidates } = usePersona(address);
  const point = () => onPoint(address);
  const leave = () => onPoint(null);
  return <button type="button" className="persona-avatar" aria-label={`Go to ${name}`}
    onClick={() => onVisit(address)} onPointerEnter={point} onPointerLeave={leave} onFocus={point} onBlur={leave}>
    <span><ProfileAvatar candidates={avatarCandidates} url={avatarUrl} alt=""
      fallback={<UserRound size={13} aria-hidden="true" />} /></span>
  </button>;
}

function PersonaName({ address }) {
  return <span className="persona-avatars-name"> {usePersona(address).name}</span>;
}

// "Also" and the pictures of the maker's other profiles. Pointing at one
// names it, except on a touch screen, which has no pointing. `onMore` opens
// the list with all of them, when there is one.
export default function PersonaAvatars({ others, onVisit, onMore }) {
  const [pointed, setPointed] = useState(null);
  const shown = onMore && others.length > SHOWN ? others.slice(0, SHOWN) : others;
  const more = others.length - shown.length;
  return <nav className="persona-avatars" aria-label="This maker's other profiles">
    <span className="persona-avatars-label" aria-hidden="true">Also{pointed && <PersonaName address={pointed} />}</span>
    {shown.map(address => <PersonaAvatar key={address} address={address} onVisit={onVisit} onPoint={setPointed} />)}
    {more > 0 && <button type="button" className="persona-avatars-more" aria-label={`Show ${more} more`}
      onClick={onMore}>+{more}</button>}
  </nav>;
}

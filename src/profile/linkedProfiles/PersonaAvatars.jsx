import { useState } from 'react';
import { UserRound } from 'lucide-react';
import ProfileAvatar from '../ProfileAvatar.jsx';
import { usePersona } from './usePersona.js';
import './personaAvatars.css';

// More pictures than this would crowd a card; the rest are on its back.
const SHOWN = 3;

function PersonaAvatar({ address, onVisit, onPoint }) {
  const { name, avatarUrl, avatarCandidates } = usePersona(address);
  const picture = <span><ProfileAvatar candidates={avatarCandidates} url={avatarUrl} alt=""
    fallback={<UserRound size={13} aria-hidden="true" />} /></span>;
  if (!onVisit) return <span className="persona-avatar">{picture}</span>;
  const point = () => onPoint(address);
  const leave = () => onPoint(null);
  return <button type="button" className="persona-avatar" aria-label={`Go to ${name}, by the same maker`}
    onClick={() => onVisit(address)} onPointerEnter={point} onPointerLeave={leave} onFocus={point} onBlur={leave}>
    {picture}</button>;
}

function PersonaName({ address }) {
  return <span className="persona-avatars-name" aria-hidden="true">{usePersona(address).name}</span>;
}

// The pictures of the maker's other profiles. Pointing at one names it,
// except on a touch screen, which has no pointing. `onMore` opens the list
// with all of them, when there is one. Without `onVisit` they only show, as
// in the Studio.
export default function PersonaAvatars({ others, onVisit, onMore }) {
  const [pointed, setPointed] = useState(null);
  const shown = (onMore || !onVisit) && others.length > SHOWN ? others.slice(0, SHOWN) : others;
  const more = others.length - shown.length;
  const Group = onVisit ? 'nav' : 'span';
  return <Group className="persona-avatars" aria-label={onVisit && "This maker's other profiles"}>
    {pointed && <PersonaName address={pointed} />}
    {shown.map(address => <PersonaAvatar key={address} address={address} onVisit={onVisit} onPoint={setPointed} />)}
    {more > 0 && (onVisit
      ? <button type="button" className="persona-avatars-more" aria-label={`Show ${more} more`} onClick={onMore}>+{more}</button>
      : <span className="persona-avatars-more">+{more}</span>)}
  </Group>;
}
